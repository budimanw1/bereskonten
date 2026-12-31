import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { processComment, automationAccountDisabled } from '../apps/api/src/automations.js';
import { normalizeAccountType, normalizeMode, updateProfile, getProfile } from '../apps/api/src/profile-prefs.js';
import { privacyPage } from '../apps/web/src/legal-pages.js';

function makeEnv() {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _binds: [],
        bind(...args) { this._binds = args; return this; },
        async run() {
          const info = db.prepare(sql).run(...this._binds.map((v) => v ?? null));
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async first() { return db.prepare(sql).get(...this._binds.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._binds.map((v) => v ?? null)) }; },
      };
    },
    async batch(statements) {
      db.exec('BEGIN');
      try { const out = []; for (const st of statements) out.push(await st.run()); db.exec('COMMIT'); return out; }
      catch (err) { db.exec('ROLLBACK'); throw err; }
    },
  };
  return { DB, _db: db };
}

function seed(env) {
  env._db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, picture TEXT,
      provider TEXT, account_type TEXT, mode TEXT, timezone TEXT, preferences_json TEXT,
      password_hash TEXT, email_verified_at TEXT, google_email TEXT,
      google_connected_at TEXT, trial_ends_at TEXT, status TEXT, disabled_at TEXT,
      onboarded_at TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE workspaces (id TEXT PRIMARY KEY, user_id TEXT, name TEXT,
      colour TEXT, timezone TEXT, is_default INTEGER, created_at TEXT);
    CREATE TABLE workspace_members (id TEXT PRIMARY KEY, workspace_id TEXT,
      user_id TEXT, email TEXT, role TEXT, created_at TEXT);
  `);
  const u = env._db.prepare('INSERT INTO users (id,email,name,provider,account_type,mode,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)');
  const now = new Date().toISOString();
  u.run('u-owner', 'owner@example.test', 'Owner', 'email', 'agency', 'creator', 'disabled', now, now);
  u.run('u-member', 'member@example.test', 'Member', 'email', 'freelancer', 'developer', 'active', now, now);
  u.run('u-aktif', 'aktif@example.test', 'Aktif', 'email', 'creator-bisnis', 'creator', 'active', now, now);
  env._db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)')
    .run('w-disabled', 'u-owner', 'Workspace Owner Nonaktif', 'navy', 'Asia/Jakarta', 1, now);
  env._db.prepare('INSERT INTO workspaces VALUES (?,?,?,?,?,?,?)')
    .run('w-aktif', 'u-aktif', 'Workspace Aktif', 'navy', 'Asia/Jakarta', 1, now);
}

test('DM automation ditahan bila pemilik workspace nonaktif, run tidak diklaim', async () => {
  const env = makeEnv(); seed(env);
  const { ensureAutomationSchema } = await import('../apps/api/src/automations.js');
  await ensureAutomationSchema(env);
  const now = new Date().toISOString();
  env._db.prepare(`INSERT INTO automations (id, keyword, reply, user_id, workspace_id, platform, match_type, enabled, created_at, updated_at)
    VALUES ('a1','LINK','Halo','u-member','w-disabled','instagram','word',1,?,?)`).run(now, now);
  assert.equal(await automationAccountDisabled(env, { user_id: 'u-member', workspace_id: 'w-disabled' }), true);
  let sent = 0;
  const outcomes = await processComment(env, {
    id: 'c1', text: 'LINK dong', platform: 'instagram', post_id: 'p1',
    commenter_id: 'fan1', workspace_id: 'w-disabled', created_time: now,
  }, async () => { sent += 1; });
  assert.equal(sent, 0);
  assert.deepEqual(outcomes, [{ automation_id: 'a1', status: 'skipped_account_disabled' }]);
  assert.equal(env._db.prepare('SELECT COUNT(*) AS n FROM automation_runs').get().n, 0);
  // Setelah diaktifkan lagi, komentar yang sama masih bisa diproses.
  env._db.prepare("UPDATE users SET status='active' WHERE id='u-owner'").run();
  const after = await processComment(env, {
    id: 'c1', text: 'LINK dong', platform: 'instagram', post_id: 'p1',
    commenter_id: 'fan1', workspace_id: 'w-disabled', created_time: now,
  }, async () => { sent += 1; });
  assert.equal(sent, 1);
  assert.equal(after[0].status, 'sent');
});

test('tipe akun dan mode dikanonikkan backend, nilai akses ditolak', async () => {
  assert.equal(normalizeAccountType('Creator & Business'), 'creator-bisnis');
  assert.equal(normalizeAccountType('agency'), 'agency');
  assert.equal(normalizeAccountType('admin'), null);
  assert.equal(normalizeAccountType('developer'), null);
  assert.equal(normalizeMode('bisnis'), 'creator');
  assert.equal(normalizeMode('developer'), 'developer');
  assert.equal(normalizeMode('super_admin'), null);
  const env = makeEnv(); seed(env);
  const updated = await updateProfile(env, 'u-aktif', { account_type: 'Freelancer', mode: 'developer' });
  assert.equal(updated.account_type, 'freelancer');
  assert.equal(updated.mode, 'developer');
  await assert.rejects(() => updateProfile(env, 'u-aktif', { account_type: 'admin' }),
    (err) => err.code === 'invalid_account_type');
  await assert.rejects(() => updateProfile(env, 'u-aktif', { mode: 'super_admin' }),
    (err) => err.code === 'invalid_mode');
  assert.equal((await getProfile(env, 'u-aktif')).account_type, 'freelancer');
});

test('privasi menyebut enkripsi token aktif dan batas token lama', () => {
  const html = privacyPage();
  assert.match(html, /AES-256-GCM/);
  assert.match(html, /kunci terpisah dari database/);
  assert.match(html, /berformat lama/);
  assert.match(html, /31 Desember 2026/);
});

test('Wrangler Pinterest: sandbox var tercatat, secret tidak ditulis', () => {
  const toml = readFileSync(new URL('../worker/wrangler.toml', import.meta.url), 'utf8');
  assert.match(toml, /\[vars\][\s\S]*PINTEREST_API_BASE = "https:\/\/api-sandbox\.pinterest\.com\/v5"/);
  assert.doesNotMatch(toml, /PINTEREST_CLIENT_SECRET\s*=/);
  assert.doesNotMatch(toml, /PINTEREST_CLIENT_ID\s*=/);
});
