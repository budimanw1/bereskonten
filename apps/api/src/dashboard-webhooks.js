import { queueSnapshot, requeue } from './hook-operations.js';
import { ensureOutbox, saveEvents, hookEvents, deliveryHistory, canSend } from './hook-subscriptions.js';
import { validatePublicHttpsUrl, trustedOrigin } from './http-security.js';
import { removeWebhook } from './remove-webhook.js';

// Existing REST/MCP writes use the same table. Capture actual changes, never the URL or payload.
export const MAX_WEBHOOKS_PER_USER = 20;
const schemaReady = new WeakMap();
export async function ensureHookSchema(db) {
  if (!schemaReady.has(db)) schemaReady.set(db, ensureHookSchemaOnce(db).catch((e) => { schemaReady.delete(db); throw e; }));
  return schemaReady.get(db);
}
async function ensureHookSchemaOnce(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS webhooks (id TEXT PRIMARY KEY, url TEXT, created_at TEXT, user_id TEXT)').run();
  const fields = await db.prepare('PRAGMA table_info(webhooks)').all();
  if (!fields.results.some(field => field.name === 'user_id')) {
    try { await db.prepare('ALTER TABLE webhooks ADD COLUMN user_id TEXT').run(); }
    catch (error) { if (!/duplicate column/i.test(error.message)) throw error; }
  }
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS webhook_activity (
      seq INTEGER PRIMARY KEY, user_id TEXT NOT NULL, hook_id TEXT NOT NULL,
      action TEXT NOT NULL, occurred_at TEXT NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS webhook_activity_owner ON webhook_activity(user_id,seq DESC)'),
    ...[['INSERT','NEW','registered'],['DELETE','OLD','revoked']].map(([operation,row,action]) =>
      db.prepare(`CREATE TRIGGER IF NOT EXISTS hook_${action} AFTER ${operation} ON webhooks
        WHEN ${row}.user_id IS NOT NULL
        BEGIN
          INSERT INTO webhook_activity(user_id,hook_id,action,occurred_at)
            VALUES(${row}.user_id,${row}.id,'${action}',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
          DELETE FROM webhook_activity WHERE user_id=${row}.user_id AND seq < (
            SELECT seq FROM webhook_activity WHERE user_id=${row}.user_id ORDER BY seq DESC LIMIT 1 OFFSET 49
          );
        END`))
  ]);
  await ensureOutbox(db);
}

export function maskedHost(value) {
  try {
    const host = new URL(value).hostname;
    return 'https://' + host.slice(0,1) + '•••.' + host.split('.').pop().slice(-4) + '/…';
  } catch { return 'Alamat disamarkan'; }
}

export async function dashboardHooks(env, request, user) {
  const reply = (data,status=200) => Response.json(data,{status});
  if (!user?.id) return reply({error:'unauthorized'},401);
  const db = env.DB;
  if (request.method === 'GET') {
    await ensureHookSchema(db);
    const cursor=new URL(request.url).searchParams.get('before');
    if (cursor && !/^[a-f0-9]{32}$/.test(cursor)) return reply({error:'invalid_cursor'},400);
    const operations=await queueSnapshot(env,user.id,cursor||'');
    if (cursor) return reply({operations});
    const [hooks,history] = await db.batch([
      db.prepare(`SELECT w.id,w.url,w.created_at,s.events,s.revision, CASE WHEN length(s.signing_key)>0 THEN 1 ELSE 0 END AS has_key
        FROM webhooks w LEFT JOIN hook_subscriptions s ON w.id=s.hook_id AND w.user_id=s.user_id
        WHERE w.user_id=? ORDER BY w.created_at DESC,w.id LIMIT 100`).bind(user.id),
      db.prepare('SELECT hook_id,action,occurred_at FROM webhook_activity WHERE user_id=? ORDER BY seq DESC LIMIT 50').bind(user.id)
    ]);
    return reply({
      data:hooks.results.map(({id,url,created_at,events,revision,has_key})=>({
        id,host:maskedHost(url),created_at,hasKey:!!has_key,
        events:(()=>{try{const v=JSON.parse(events||'[]');return Array.isArray(v)?v.filter(e=>Object.hasOwn(hookEvents,e)):[];}catch{return[];}})(),
        revision:revision||'',ready:canSend(env,url)
      })),
      operations,choices:hookEvents,history:history.results,attempts:await deliveryHistory(db,user.id)
    });
  }
  if (request.method !== 'POST') return reply({error:'method_not_allowed'},405);
  // The global dashboard POST CSRF + rate limit gate also runs before this handler.
  if (request.headers.get('origin') !== trustedOrigin(request,new URL(request.url)) ||
      request.headers.get('x-bk-action') !== 'webhook' ||
      !/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) {
    return reply({error:'csrf_failed'},403);
  }
  const body = await request.json().catch(()=>null);
  if (body?.action === 'requeue') {
    await ensureHookSchema(db);
    return requeue(env,user.id,body);
  }
  if (body?.action === 'events') {
    await ensureHookSchema(db);
    return saveEvents(env,user.id,body);
  }
  if (body?.action === 'remove' && typeof body.id === 'string' && body.id.length <= 128 && !body.id.includes('/')) {
    await ensureHookSchema(db);
    return reply(await removeWebhook(db,user.id,body.id));
  }
  if (body?.action !== 'add' || typeof body.url !== 'string' || body.url.length > 2048) return reply({error:'invalid_request'},400);
  let target;
  try { target = validatePublicHttpsUrl(body.url); }
  catch { return reply({error:'invalid_url'},400); }
  if (target.hash || /bk_[a-f0-9]{48}/i.test(body.url)) return reply({error:'invalid_url'},400);
  await ensureHookSchema(db);
  const id = crypto.randomUUID();
  const result = await db.prepare(`INSERT INTO webhooks(id,url,user_id,created_at)
    SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM webhooks WHERE user_id=? AND url=?)
      AND (SELECT COUNT(*) FROM webhooks WHERE user_id=?) < ?`)
    .bind(id,target.href,user.id,new Date().toISOString(),user.id,target.href,user.id,MAX_WEBHOOKS_PER_USER).run();
  if (!result.meta?.changes) {
    const existing = await db.prepare('SELECT id FROM webhooks WHERE user_id=? AND url=?').bind(user.id,target.href).first();
    return reply({error:existing ? 'already_exists' : 'webhook_limit_reached'},409);
  }
  return reply({id},201);
}
