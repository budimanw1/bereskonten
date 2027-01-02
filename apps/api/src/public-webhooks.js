import { ensureHookSchema, maskedHost, MAX_WEBHOOKS_PER_USER } from './dashboard-webhooks.js';
import { approvedTarget, canSend, hookEvents, prepareCapture, signingContext } from './hook-subscriptions.js';
import { encryptTokenValue, isEncryptedToken } from '../../../packages/shared/src/security.js';
import { requeue } from './hook-operations.js';
import { queueLimit, recovered } from './hook-policy.js';
import { removeWebhook } from './remove-webhook.js';
import { getProfileWorkspace } from './workspaces.js';
import { decodeCursor, parseLimit, pageResult } from './api-contract.js';

const reply = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const fail = (status,code,message) => reply({error:{ code,message }},status);
const missing = () => fail(404,'not_found','Webhook tidak ditemukan.');
const conflict = () => fail(409,'webhook_conflict','Periksa revisi, URL yang sudah terdaftar, dan batas webhook.');
const denied = () => fail(403,'target_not_approved','Gunakan origin HTTPS publik yang disetujui operator.');
const hex = bytes => Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
async function digest(values) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(values)))));
}
const select = `SELECT w.id,w.created_at,w.url,s.revision,s.signing_key,s.events,b.profile_id,b.paused
  FROM webhooks w LEFT JOIN hook_subscriptions s ON s.hook_id=w.id AND s.user_id=w.user_id
  LEFT JOIN hook_bindings b ON b.hook_id=w.id AND b.user_id=w.user_id WHERE w.user_id=?`;
function eventsOf(value) {
  try {
    const events = JSON.parse(value);
    if (Array.isArray(events)) return events.filter(e=>Object.hasOwn(hookEvents,e));
  } catch {}
  return [];
}
function view(row) {
  const events = eventsOf(row.events);
  return { id:row.id, host:maskedHost(row.url), created_at:row.created_at, profile_id:row.profile_id ?? null,
    events:events.length ? events : eventsOf(row.paused), active:events.length>0,
    revision:row.revision || '', has_secret:!!row.signing_key };
}

async function configure(env,owner,input,current,requestKey) {
  const db = env.DB;
  const id = current?.id || crypto.randomUUID();
  if (!input || typeof input!=='object' || Array.isArray(input) ||
      !Object.keys(input).length || Object.keys(input).some(k=>!['url','profile_id','active','events','revision'].includes(k))) {
    return fail(400,'invalid_webhook','Gunakan url, profile_id, active, events atau revision.');
  }
  const old = current && view(current);
  if (old && input.revision !== undefined && input.revision !== old.revision) return conflict();
  const url = input.url === undefined ? current?.url : input.url;
  if (typeof url !== 'string' || url.length>2048) return fail(400,'invalid_url','Periksa URL HTTPS.');
  let address;
  try { address = approvedTarget(env,url); }
  catch {
    // Permit disabling a legacy endpoint after its origin has been withdrawn.
    if (!current || input.active !== false || url !== current.url) return denied();
    address = current.url;
  }
  const events = input.events === undefined ? old?.events || [] : input.events;
  if (!Array.isArray(events) || events.length>Object.keys(hookEvents).length ||
      !events.every(e=>typeof e==='string' && Object.hasOwn(hookEvents,e)) ||
      new Set(events).size!==events.length || (input.active!==undefined && typeof input.active!=='boolean')) {
    return fail(400,'invalid_events','Periksa events dan active.');
  }
  const active = input.active ?? (input.events !== undefined ? !!events.length : old?.active || false);
  if (active && !events.length) return fail(400,'events_required','Pilih setidaknya satu peristiwa.');
  let profile = old?.profile_id ?? null;
  if (input.profile_id !== undefined) {
    if (input.profile_id === null) profile = null;
    else {
      if (typeof input.profile_id!=='string' || !input.profile_id.trim()) return missing();
      profile = (await getProfileWorkspace(env,owner,input.profile_id)).id;
    }
  }
  let keyHash, requestHash;
  if (!current && requestKey!==null) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(requestKey)) return fail(400,'invalid_idempotency_key','Periksa Idempotency-Key.');
    keyHash = await digest([owner,requestKey]);
    requestHash = await digest([address,profile,active,[...events].sort()]);
    const previous = await db.prepare('SELECT hook_id,request_hash FROM hook_registration WHERE user_id=? AND key_hash=?')
      .bind(owner,keyHash).first();
    if (previous) {
      if (previous.request_hash!==requestHash) return conflict();
      const registered = await db.prepare(select+' AND w.id=?').bind(owner,previous.hook_id).first();
      return registered ? reply({ ...view(registered),replayed:true }) : conflict();
    }
  }
  const stamp = new Date().toISOString();
  const revision = crypto.randomUUID();
  const changedTarget = current && (current.url!==address || profile!==old.profile_id);
  let key = changedTarget ? '' : current?.signing_key || '';
  let secret;
  if (active) {
    if (!canSend(env,address)) return fail(503,'signing_key_unavailable','Enkripsi webhook belum siap.');
    if (!key) {
      secret = hex(crypto.getRandomValues(new Uint8Array(32)));
      key = await encryptTokenValue(env,secret,signingContext(owner,id));
    }
    if (!isEncryptedToken(key)) return fail(503,'signing_key_unavailable','Kunci tanda tangan belum siap.');
    await prepareCapture(env,events);
  }
  // A new revision is the write fence for every dependent statement in this D1 transaction.
  const statements = [];
  if (!current) {
    statements.push(db.prepare(`INSERT INTO webhooks(id,user_id,url,created_at)
      SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM webhooks WHERE user_id=? AND url=?)
      AND (SELECT COUNT(*) FROM webhooks WHERE user_id=?)<?`)
      .bind(id,owner,address,stamp,owner,address,owner,MAX_WEBHOOKS_PER_USER));
  }
  const saved = JSON.stringify(active ? events : []);
  const paused = active ? null : JSON.stringify(events);
  statements.push(db.prepare(`INSERT INTO hook_subscriptions(hook_id,user_id,events,signing_key,revision,updated_at)
    SELECT id,user_id,?,?,?,? FROM webhooks WHERE id=? AND user_id=? AND url=?
      AND NOT EXISTS(SELECT 1 FROM webhooks WHERE user_id=? AND url=? AND id<>?)
    ON CONFLICT(hook_id) DO UPDATE SET events=excluded.events,signing_key=excluded.signing_key,
      revision=excluded.revision,updated_at=excluded.updated_at
    WHERE hook_subscriptions.user_id=excluded.user_id AND hook_subscriptions.revision=?`)
    .bind(saved,key,revision,stamp,id,owner,current?.url ?? address,owner,address,id,old?.revision || ''));
  const guard = 'EXISTS(SELECT 1 FROM hook_subscriptions WHERE hook_id=? AND user_id=? AND revision=?)';
  const fence = [id,owner,revision];
  statements.push(db.prepare(`INSERT INTO hook_bindings(hook_id,user_id,profile_id,paused)
    SELECT ?,?,?,? WHERE ${guard} ON CONFLICT(hook_id) DO UPDATE SET profile_id=excluded.profile_id,paused=excluded.paused`)
    .bind(id,owner,profile,paused,...fence));
  if (current) {
    statements.push(db.prepare(`UPDATE webhooks SET url=? WHERE id=? AND user_id=? AND ${guard}`)
      .bind(address,id,owner,...fence));
    // Never migrate pending work to a different recipient or profile.
    statements.push(db.prepare(`UPDATE hook_jobs SET state='cancelled',lease=NULL,lease_until=NULL
      WHERE hook_id=? AND user_id=? AND state IN ('queued','sending') AND ${guard}
      AND (?=1 OR ${recovered} OR (event<>'webhook.test' AND event NOT IN (SELECT value FROM json_each(?))))`)
      .bind(id,owner,...fence,changedTarget || !active ? 1 : 0,saved));
    statements.push(db.prepare(`UPDATE hook_jobs SET revision=? WHERE hook_id=? AND user_id=? AND state='queued' AND ${guard}`)
      .bind(revision,id,owner,...fence));
  }
  if (keyHash) statements.push(db.prepare(`INSERT INTO hook_registration(user_id,key_hash,request_hash,hook_id)
    SELECT ?,?,?,? WHERE ${guard}`).bind(owner,keyHash,requestHash,id,...fence));
  const results = await db.batch(statements).catch(e=>{
    if (keyHash && /unique constraint failed: hook_registration/i.test(e.message)) return null;
    throw e;
  });
  if (!results) return conflict();
  if (results[current ? 0 : 1].meta?.changes!==1) return conflict();
  return reply({ id,host:maskedHost(address),active,events,profile_id:profile,revision,created_at:current?.created_at || stamp,has_secret:!!key,
    ...(secret && { secret }) },current ? 200 : 201);
}

async function history(db,owner,hook,q) {
  const limit = parseLimit(q.get('limit'),{fallback:20,max:50});
  const cursor = decodeCursor(q.get('cursor'));
  const rows = await db.prepare(`SELECT id,event,state,claims,occurred_at AS created_at,due FROM hook_jobs
    WHERE user_id=? AND hook_id=? ${cursor?'AND (occurred_at,id)<(?,?)':''}
    ORDER BY occurred_at DESC,id DESC LIMIT ?`)
    .bind(owner,hook,...(cursor?[cursor.created_at,cursor.id]:[]),limit+1).all();
  const page = pageResult(rows.results,limit,r=>({
    id:r.id,event_id:r.id,event:r.event,status:r.state,created_at:r.created_at,
    next_attempt_at:r.state==='queued' ? new Date(r.due).toISOString() : null,attempts:[],
  }));
  const attempts = await db.prepare(`SELECT job_id,attempt,started_at,finished_at,http_status,outcome FROM hook_attempts
    WHERE user_id=? AND hook_id=? AND job_id IN (SELECT value FROM json_each(?)) ORDER BY attempt`)
    .bind(owner,hook,JSON.stringify(page.data.map(r=>r.id))).all();
  const index = new Map(page.data.map(r=>[r.id,r]));
  for (const {job_id,...attempt} of attempts.results) index.get(job_id)?.attempts.push(attempt);
  return reply(page);
}

async function enqueueTest(env,owner,row,key) {
  if (!key || !/^[A-Za-z0-9_-]{1,128}$/.test(key)) return fail(400,'idempotency_key_required','Kirim Idempotency-Key.');
  if (!view(row).active) return fail(409,'webhook_disabled','Aktifkan endpoint terlebih dahulu.');
  if (!canSend(env,row.url) || !isEncryptedToken(row.signing_key)) return denied();
  const id = (await digest(['webhook.test',owner,row.id,key])).slice(0,32);
  const now = Date.now();
  await env.DB.prepare(`INSERT OR IGNORE INTO hook_jobs(id,hook_id,user_id,revision,event,post_id,occurred_at,due)
    SELECT ?,s.hook_id,s.user_id,s.revision,'webhook.test','',?,? FROM hook_subscriptions s
    WHERE s.hook_id=? AND s.user_id=? AND s.revision=?
      AND (SELECT count(*) FROM hook_jobs WHERE user_id=? AND state='queued')<?`)
    .bind(id,new Date(now).toISOString(),now,row.id,owner,row.revision,owner,queueLimit).run();
  const job = await env.DB.prepare("SELECT id,state,revision FROM hook_jobs WHERE id=? AND user_id=? AND hook_id=? AND event='webhook.test'")
    .bind(id,owner,row.id).first();
  if (!job || job.revision!==row.revision) return conflict();
  return reply({ id,event_id:id,event:'webhook.test',status:job.state },202);
}

export async function webhookApi(env,owner,request,path,input) {
  if (!owner) return fail(403,'owner_key_required','Gunakan kunci milik pengguna.');
  const { method } = request;
  const q = new URL(request.url).searchParams;
  if (q.getAll('profile_id').length>1 || q.getAll('workspace_id').length>1 ||
      (q.has('workspace_id') && q.has('profile_id') && q.get('workspace_id')!==q.get('profile_id'))) return missing();
  const filter = q.get('profile_id') ?? q.get('workspace_id');
  if (filter!==null && !filter.trim()) return missing();
  const match = path.match(/^\/v1\/webhooks(?:\/([^/]+)(?:\/(test|deliveries)(?:\/([a-f0-9]{32})\/resend)?)?)?$/);
  if (!match || (match[3] && match[2]!=='deliveries')) return missing();
  const [,id,action,delivery] = match;
  const db = env.DB;
  try {
    await ensureHookSchema(db);
    if (!id && method==='GET') {
      const limit = parseLimit(q.get('limit'),{ fallback:20 });
      const cursor = decodeCursor(q.get('cursor'));
      const profile = filter;
      const rows = await db.prepare(select+(profile?' AND b.profile_id=?':'')+
        (cursor?' AND (w.created_at,w.id)<(?,?)':'')+' ORDER BY w.created_at DESC,w.id DESC LIMIT ?')
        .bind(owner,...(profile?[profile]:[]),...(cursor?[cursor.created_at,cursor.id]:[]),limit+1).all();
      return reply(pageResult(rows.results,limit,view));
    }
    if (!id && method==='POST') {
      if (filter && input?.profile_id!==filter) return missing();
      return await configure(env,owner,input,null,request.headers.get('idempotency-key'));
    }
    if (filter && id) {
      const bound = await db.prepare('SELECT 1 FROM hook_bindings WHERE hook_id=? AND user_id=? AND profile_id=?')
        .bind(id,owner,filter).first();
      if (!bound || (input?.profile_id!==undefined && input.profile_id!==filter)) return missing();
    }
    if (id && !action && method==='DELETE') return reply(await removeWebhook(db,owner,id));
    const row = id && await db.prepare(select+' AND w.id=?').bind(owner,id).first();
    if (id && !row) return missing();
    if (id && !action && method==='GET') return reply(view(row));
    if (id && !action && method==='PATCH') return await configure(env,owner,input,row);
    if (action==='deliveries' && !delivery && method==='GET') return await history(db,owner,id,q);
    if (action && method==='POST' && (!input || Object.keys(input).length)) {
      return fail(400,'invalid_body','Tujuan, payload, dan ID pengiriman tidak dapat ditimpa.');
    }
    if (action==='test' && method==='POST') return await enqueueTest(env,owner,row,request.headers.get('idempotency-key'));
    if (delivery && method==='POST') {
      const result = await requeue(env,owner,{ id:delivery,hookId:id,confirmed:true });
      return result.ok ? reply({ id:delivery,event_id:delivery,status:'queued' },202)
        : fail(409,'recovery_unavailable','Pengiriman tidak aman untuk diulang atau sudah diproses.');
    }
    return fail(405,'method_not_allowed','Metode tidak tersedia.');
  } catch (e) {
    if (['invalid_cursor','invalid_limit'].includes(e.code)) return fail(400,e.code,e.message);
    if (e.code==='profile_not_found') return missing();
    return fail(503,'webhook_unavailable','Periksa kembali daftar dan riwayat sebelum mengulang.');
  }
}
