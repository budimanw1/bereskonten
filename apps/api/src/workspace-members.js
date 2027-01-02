import { reconcileInvitations } from './referral-ledger.js';
// Backend anggota & undangan workspace BeresKonten.
// Pemilik workspace (workspaces.user_id) satu-satunya yang boleh mengundang,
// mencabut undangan, dan mengeluarkan anggota. Token undangan acak 32 byte,
// yang disimpan hanya hash SHA-256, berlaku 7 hari, sekali pakai.
// Email undangan dikirim lewat Resend bila RESEND_API_KEY + EMAIL_FROM ada;
// bila belum, tautan undangan dikembalikan untuk dibagikan manual.
import { ensureWorkspaceSchema, ensureMainWorkspace } from './workspaces.js';
import { sendInviteEmail as sendInviteTemplate } from './email-provider.js';

export const MEMBER_ROLES = ['owner', 'admin', 'member'];
const INVITE_DAYS = 7;

const nowIso = () => new Date().toISOString();
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
export const normalizeEmail = (v) => String(v || '').trim().toLowerCase();
export const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254;

function fail(status, code, message) {
  const err = new Error(message);
  err.status = status; err.code = code;
  return err;
}

async function tokenHash(token) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}

export async function ensureMemberSchema(env) {
  await ensureWorkspaceSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS workspace_members (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL,
    UNIQUE(workspace_id, user_id)
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ws_members_user ON workspace_members(user_id)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ws_members_ws ON workspace_members(workspace_id)').run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS workspace_invites (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    invited_by TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    accepted_at TEXT,
    accepted_by TEXT
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ws_invites_ws ON workspace_invites(workspace_id, status)').run();
  // Satu undangan pending per workspace+email. Gagal dibuat bila data lama
  // punya duplikat pending; batch cabut+insert di bawah tetap atomik.
  await env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_ws_invites_one_pending
    ON workspace_invites(workspace_id, email) WHERE status = 'pending'`).run().catch(() => {});
}

// Baris owner selalu ada untuk workspace milik user ini.
export async function ensureOwnerMember(env, workspace, user) {
  await ensureMemberSchema(env);
  await env.DB.prepare(
    `INSERT INTO workspace_members (id, workspace_id, user_id, email, role, created_at)
     VALUES (?, ?, ?, ?, 'owner', ?)
     ON CONFLICT(workspace_id, user_id) DO UPDATE SET role = 'owner', email = excluded.email`
  ).bind(crypto.randomUUID(), workspace.id, user.id, normalizeEmail(user.email), nowIso()).run();
}

async function ownedWorkspace(env, userId, workspaceId) {
  await ensureMemberSchema(env);
  let ws;
  if (workspaceId) {
    ws = await env.DB.prepare('SELECT * FROM workspaces WHERE id = ?').bind(workspaceId).first();
    if (!ws) throw fail(404, 'workspace_not_found', 'Workspace tidak ditemukan');
    if (ws.user_id !== userId) throw fail(403, 'not_workspace_owner', 'Hanya pemilik workspace yang bisa mengelola anggota');
  } else {
    ws = await ensureMainWorkspace(env, userId);
  }
  return ws;
}

async function memberWorkspace(env, userId, workspaceId) {
  await ensureMemberSchema(env);
  if (!workspaceId) {
    const ws = await ensureMainWorkspace(env, userId);
    return { ws, role: 'owner' };
  }
  const ws = await env.DB.prepare('SELECT * FROM workspaces WHERE id = ?').bind(workspaceId).first();
  if (!ws) throw fail(404, 'workspace_not_found', 'Workspace tidak ditemukan');
  if (ws.user_id === userId) return { ws, role: 'owner' };
  const m = await env.DB.prepare(
    'SELECT role FROM workspace_members WHERE workspace_id = ? AND user_id = ?'
  ).bind(workspaceId, userId).first();
  if (!m) throw fail(403, 'not_workspace_member', 'Kamu bukan anggota workspace ini');
  return { ws, role: m.role };
}

export async function listMembers(env, user, workspaceId) {
  const { ws, role } = await memberWorkspace(env, user.id, workspaceId);
  if (role === 'owner') await ensureOwnerMember(env, ws, user);
  const { results: members } = await env.DB.prepare(
    `SELECT m.id, m.user_id, m.email, m.role, m.created_at, u.name
       FROM workspace_members m LEFT JOIN users u ON u.id = m.user_id
      WHERE m.workspace_id = ?
      ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, m.created_at`
  ).bind(ws.id).all();
  let invites = [];
  if (role === 'owner' || role === 'admin') {
    await env.DB.prepare(
      "UPDATE workspace_invites SET status = 'expired' WHERE workspace_id = ? AND status = 'pending' AND expires_at < ?"
    ).bind(ws.id, nowIso()).run();
    const rows = await env.DB.prepare(
      `SELECT id, email, role, status, expires_at, created_at FROM workspace_invites
        WHERE workspace_id = ? AND status = 'pending' ORDER BY created_at DESC`
    ).bind(ws.id).all();
    invites = rows.results;
  }
  return {
    workspace: { id: ws.id, name: ws.name },
    your_role: role,
    members: members.map((m) => ({
      id: m.id, user_id: m.user_id, name: m.name || null, email: m.email,
      role: m.role, joined_at: m.created_at,
    })),
    pending_invites: invites,
  };
}

async function sendInviteEmail(env, origin, email, workspaceName, inviterName, link) {
  const result = await sendInviteTemplate(env, {
    to: email, link, workspaceName, inviterName, email, expiresDays: INVITE_DAYS,
  });
  return result.ok;
}

export async function inviteMember(env, user, { workspaceId, email, role, origin } = {}) {
  const { ws, role: actorRole } = await memberWorkspace(env, user.id, workspaceId);
  if (!['owner', 'admin'].includes(actorRole)) throw fail(403, 'forbidden', 'Hanya owner/admin yang bisa mengundang anggota');
  if (actorRole === 'owner') await ensureOwnerMember(env, ws, user);
  const cleanEmail = normalizeEmail(email);
  if (!validEmail(cleanEmail)) throw fail(400, 'invalid_email', 'Email undangan tidak valid');
  const cleanRole = String(role || 'member').trim().toLowerCase();
  if (!['admin', 'member'].includes(cleanRole)) {
    throw fail(400, 'invalid_role', 'Peran undangan harus admin atau member');
  }
  if (actorRole === 'admin' && cleanRole !== 'member') {
    throw fail(403, 'forbidden', 'Admin hanya bisa mengundang member; undang admin harus oleh owner');
  }
  if (cleanEmail === normalizeEmail(user.email)) {
    throw fail(400, 'already_owner', 'Email itu milikmu sendiri sebagai pemilik workspace');
  }
  const existing = await env.DB.prepare(
    'SELECT id FROM workspace_members WHERE workspace_id = ? AND email = ?'
  ).bind(ws.id, cleanEmail).first();
  if (existing) throw fail(409, 'already_member', 'Email itu sudah jadi anggota workspace ini');
  if (actorRole === 'admin') {
    const pendingAdmin = await env.DB.prepare(
      "SELECT id FROM workspace_invites WHERE workspace_id = ? AND email = ? AND status = 'pending' AND role != 'member'"
    ).bind(ws.id, cleanEmail).first();
    if (pendingAdmin) throw fail(403, 'forbidden', 'Admin tidak bisa mengganti undangan admin dari owner');
  }
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const invite = {
    id: crypto.randomUUID(), workspace_id: ws.id, email: cleanEmail, role: cleanRole,
    status: 'pending',
    expires_at: new Date(Date.now() + INVITE_DAYS * 86400000).toISOString(),
    created_at: nowIso(),
  };
  // Cabut pending lama + insert baru dalam satu batch atomik: undangan
  // bersamaan untuk email yang sama tidak meninggalkan dua pending.
  const revokeOld = env.DB.prepare(
    "UPDATE workspace_invites SET status = 'revoked' WHERE workspace_id = ? AND email = ? AND status = 'pending'"
  ).bind(ws.id, cleanEmail);
  const insertNew = env.DB.prepare(
    `INSERT INTO workspace_invites (id, workspace_id, email, role, token_hash, status, invited_by, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
  ).bind(invite.id, ws.id, cleanEmail, cleanRole, await tokenHash(token), user.id, invite.expires_at, invite.created_at);
  if (typeof env.DB.batch === 'function') await env.DB.batch([revokeOld, insertNew]);
  else { await revokeOld.run(); await insertNew.run(); }
  const link = `${origin}/invite#token=${token}`;
  const emailSent = await sendInviteEmail(env, origin, cleanEmail, ws.name, user.name, link);
  return {
    ...invite, workspace_name: ws.name, invite_link: link, email_sent: emailSent,
    note: emailSent
      ? 'Undangan terkirim lewat email. Tautan juga bisa dibagikan manual.'
      : 'Email undangan belum terkirim karena pengirim email belum terkonfigurasi. Bagikan tautan undangan ini manual ke orangnya.',
  };
}

export async function revokeInvite(env, user, workspaceId, inviteId) {
  const { ws, role } = await memberWorkspace(env, user.id, workspaceId);
  if (!['owner', 'admin'].includes(role)) throw fail(403, 'forbidden', 'Hanya owner/admin yang bisa mencabut undangan');
  const res = await env.DB.prepare(
    role === 'admin'
      ? "UPDATE workspace_invites SET status = 'revoked' WHERE id = ? AND workspace_id = ? AND status = 'pending' AND role = 'member'"
      : "UPDATE workspace_invites SET status = 'revoked' WHERE id = ? AND workspace_id = ? AND status = 'pending'"
  ).bind(inviteId, ws.id).run();
  if (!res.meta || res.meta.changes === 0) throw fail(404, 'invite_not_found', 'Undangan pending tidak ditemukan');
  return { ok: true, revoked_invite_id: inviteId };
}

export async function removeMember(env, user, workspaceId, memberId) {
  const { ws, role } = await memberWorkspace(env, user.id, workspaceId);
  if (!['owner', 'admin'].includes(role)) throw fail(403, 'forbidden', 'Hanya owner/admin yang bisa mengeluarkan anggota');
  const m = await env.DB.prepare(
    'SELECT * FROM workspace_members WHERE id = ? AND workspace_id = ?'
  ).bind(memberId, ws.id).first();
  if (!m) throw fail(404, 'member_not_found', 'Anggota tidak ditemukan');
  if (m.role === 'owner' || m.user_id === ws.user_id) {
    throw fail(400, 'cannot_remove_owner', 'Pemilik workspace tidak bisa dikeluarkan');
  }
  if (role === 'admin' && m.role !== 'member') {
    throw fail(403, 'forbidden', 'Admin hanya bisa mengeluarkan member; mengeluarkan admin harus oleh owner');
  }
  const removed = await env.DB.prepare(
    role === 'admin'
      ? "DELETE FROM workspace_members WHERE id = ? AND workspace_id = ? AND user_id != ? AND role = 'member'"
      : 'DELETE FROM workspace_members WHERE id = ? AND workspace_id = ? AND user_id != ?'
  ).bind(memberId, ws.id, ws.user_id).run();
  if ((removed?.meta?.changes ?? 0) !== 1) throw fail(409, 'member_changed', 'Anggota berubah, muat ulang daftar anggota');
  if (m.user_id) {
    await env.DB.prepare(
      "UPDATE workspace_invites SET status = 'revoked' WHERE workspace_id = ? AND invited_by = ? AND status = 'pending'"
    ).bind(ws.id, m.user_id).run().catch(() => {});
  }
  return { ok: true, removed_member_id: memberId, email: m.email };
}

export async function acceptInvite(env, user, token) {
  await ensureMemberSchema(env);
  if (!token || typeof token !== 'string' || token.length < 20) {
    throw fail(400, 'invalid_token', 'Tautan undangan tidak valid');
  }
  const invite = await env.DB.prepare(
    'SELECT * FROM workspace_invites WHERE token_hash = ?'
  ).bind(await tokenHash(token)).first();
  if (!invite) throw fail(404, 'invite_not_found', 'Undangan tidak ditemukan atau tautannya salah');
  if (invite.status === 'accepted') throw fail(409, 'invite_used', 'Undangan ini sudah dipakai');
  if (invite.status === 'revoked') throw fail(410, 'invite_revoked', 'Undangan ini sudah dicabut pemilik workspace');
  if (invite.status !== 'pending' || invite.expires_at < nowIso()) {
    await env.DB.prepare("UPDATE workspace_invites SET status = 'expired' WHERE id = ? AND status = 'pending'").bind(invite.id).run();
    throw fail(410, 'invite_expired', 'Undangan ini sudah kedaluwarsa. Minta undangan baru ke pemilik workspace');
  }
  if (normalizeEmail(user.email) !== invite.email) {
    throw fail(403, 'email_mismatch', 'Akun ini tidak sesuai. Gunakan alamat email yang menerima undangan.');
  }
  if (!['admin', 'member'].includes(invite.role)) throw fail(400, 'invalid_role', 'Peran undangan tidak valid');
  const ws = await env.DB.prepare('SELECT * FROM workspaces WHERE id = ?').bind(invite.workspace_id).first();
  if (!ws) throw fail(404, 'workspace_not_found', 'Workspace undangan sudah tidak ada');
  if (invite.invited_by && invite.invited_by !== ws.user_id) {
    const inviter = await env.DB.prepare(
      "SELECT role FROM workspace_members WHERE workspace_id = ? AND user_id = ?"
    ).bind(ws.id, invite.invited_by).first();
    if (!inviter || !['owner', 'admin'].includes(inviter.role)) {
      throw fail(410, 'invite_revoked', 'Pengundang tidak lagi berwenang di workspace ini');
    }
  }
  // Klaim undangan dulu secara atomik; accept bersamaan hanya satu menang.
  const claim = await env.DB.prepare(
    `UPDATE workspace_invites SET status = 'accepted', accepted_at = ?, accepted_by = ?
      WHERE id = ? AND status = 'pending' AND expires_at >= ? AND email = ?`
  ).bind(nowIso(), user.id, invite.id, nowIso(), invite.email).run();
  if ((claim?.meta?.changes ?? 0) !== 1) throw fail(409, 'invite_used', 'Undangan ini sudah dipakai atau dicabut');
  try {
    await env.DB.prepare(
      `INSERT INTO workspace_members (id, workspace_id, user_id, email, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(workspace_id, user_id) DO UPDATE SET
         role = CASE WHEN workspace_members.role = 'owner' OR (workspace_members.role = 'admin' AND excluded.role = 'member')
                     THEN workspace_members.role ELSE excluded.role END,
         email = excluded.email`
    ).bind(crypto.randomUUID(), ws.id, user.id, invite.email, invite.role, nowIso()).run();
  } catch (e) {
    await env.DB.prepare(
      "UPDATE workspace_invites SET status = 'pending', accepted_at = NULL, accepted_by = NULL WHERE id = ? AND status = 'accepted' AND accepted_by = ?"
    ).bind(invite.id, user.id).run().catch(() => {});
    throw e;
  }
  // Reconcile again on read if bookkeeping was unavailable. Never undo a successful membership.
  await reconcileInvitations(env.DB,invite.invited_by,invite.id).catch(()=>{});
  return { ok: true, workspace: { id: ws.id, name: ws.name }, role: invite.role };
}

// Workspace yang bisa diakses user: miliknya + yang dia jadi anggota.
export async function accessibleWorkspaces(env, user) {
  await ensureMemberSchema(env);
  await ensureMainWorkspace(env, user.id);
  const { results } = await env.DB.prepare(
    `SELECT w.id, w.name, w.is_default,
            CASE WHEN w.user_id = ? THEN 'owner' ELSE m.role END AS role
       FROM workspaces w
       LEFT JOIN workspace_members m ON m.workspace_id = w.id AND m.user_id = ?
      WHERE w.user_id = ? OR m.id IS NOT NULL
      ORDER BY w.is_default DESC, w.created_at`
  ).bind(user.id, user.id, user.id).all();
  return results;
}
