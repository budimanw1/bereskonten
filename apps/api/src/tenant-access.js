import { canWorkspaceRole } from '../../../packages/shared/src/backend-hardening.js';

// Only server-resolved roles. A workspace ID alone is not proof of privilege.
export function resourceAllowed(actor,spaces,row,permission) {
  if (!actor || !row || !permission) return false;
  if (!row.workspace_id) return row.user_id===actor;
  const role=spaces.find(w=>w.id===row.workspace_id)?.role;
  return canWorkspaceRole(role,permission);
}

export function sellerAllowed(actor,spaces,row,permission) {
  return resourceAllowed(actor,spaces,row,'accounts:connect') &&
    resourceAllowed(actor,spaces,row,permission);
}

export function tenantConflict() {
  return Object.assign(new Error('Akun sudah terhubung. Lepas koneksi lama sebelum menyambungkan kembali.'),
    {status:409,code:'tenant_conflict'});
}

async function digest(state) {
  const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(state));
  return Array.from(new Uint8Array(raw),v=>v.toString(16).padStart(2,'0')).join('');
}

// Opaque random capability, bound server-side to the initiating user and workspace.
// No operator key or OAuth credential is put in the redirect.
export async function beginSellerState(db,actor,workspace) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shopee_oauth_states(
    digest TEXT PRIMARY KEY,actor TEXT NOT NULL,workspace TEXT NOT NULL,expires INTEGER NOT NULL)`).run();
  const now=Date.now();
  await db.prepare('DELETE FROM shopee_oauth_states WHERE expires<=?').bind(now).run();
  const nonce=crypto.randomUUID()+crypto.randomUUID();
  await db.prepare('INSERT INTO shopee_oauth_states VALUES (?,?,?,?)')
    .bind(await digest(nonce),actor,workspace,now+600000).run();
  return nonce;
}

export async function consumeSellerState(db,request,actor) {
  const q=new URL(request.url).searchParams;
  const state=q.get('state');
  if (request.method!=='GET' || !actor || q.getAll('state').length!==1 ||
      !/^[a-f0-9-]{72}$/.test(state||'') || q.has('workspace_id')) return null;
  const cookies=(request.headers.get('cookie')||'').split(';').map(s=>s.trim())
    .filter(s=>s.startsWith('bk_shopee_state='));
  if (cookies.length!==1 || cookies[0]!=='bk_shopee_state='+state) return null;
  const row=await db.prepare(`DELETE FROM shopee_oauth_states
    WHERE digest=? AND actor=? AND expires>? RETURNING workspace`)
    .bind(await digest(state),actor,Date.now()).first();
  return row?.workspace || null;
}
