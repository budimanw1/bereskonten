import { minute } from './heartbeat.js';
import { claimLimit } from './hook-policy.js';

// Only a terminal hold. No request can supply a URL, recipient, claim token or replacement status.
export const automationAge=30*minute;
export const backlogAge=30*minute;
export const deliveryLimit=3;
const iso=n=>new Date(n).toISOString();
// Recheck role and account state inside the same D1 transaction as the mutation.
const authorized="EXISTS(SELECT 1 FROM users WHERE id=? AND is_admin=1 AND status='active')";
const sources={
  deliveries:{table:'deliveries',identity:'json_array(post_id,destination_id)',stamp:'claim_expires_at',attempts:'coalesce(attempts,0)',
    predicate:"status='sending' AND claim_expires_at IS NOT NULL AND claim_expires_at<=?",
    cutoff:iso,hold:"status='unknown',claim_expires_at=NULL,claim_token=NULL,error='Periksa hasil di platform sebelum tindakan lain'"},
  hooks:{table:'hook_jobs',identity:'json_array(user_id,hook_id,event)',stamp:'lease_until',attempts:'claims',
    predicate:"state='sending' AND lease_until IS NOT NULL AND lease_until<=?",
    cutoff:n=>n,hold:"state='unknown',lease=NULL,lease_until=NULL"},
  automation:{table:'automation_runs',identity:'automation_id',stamp:'created_at',attempts:'NULL',
    predicate:"status='processing' AND created_at<=?",cutoff:n=>iso(n-automationAge),
    hold:"status='unknown',error='Periksa hasil di kotak masuk sebelum tindakan lain'"}
};
export const sourcesList=Object.keys(sources);
const encoder=new TextEncoder();
async function reference(kind,row) {
  const digest=await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify([kind,row.id,row.stamp,row.attempts,row.identity])));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

async function candidates(db,kind,now) {
  const s=sources[kind];
  const rows=await db.prepare(`SELECT id,${s.identity} AS identity,${s.stamp} AS stamp,${s.attempts} AS attempts
    FROM ${s.table} WHERE ${s.predicate} ORDER BY ${s.stamp},id LIMIT 5`).bind(s.cutoff(now)).all();
  return Promise.all(rows.results.map(async row=>({...row,ref:await reference(kind,row)})));
}
export async function expiredCount(db,kind,now) {
  const s=sources[kind];
  const row=await db.prepare(`SELECT count(*) AS n FROM ${s.table} WHERE ${s.predicate}`).bind(s.cutoff(now)).first();
  if (!Number.isSafeInteger(row?.n) || row.n<0) throw Error('count_unavailable');
  return row.n;
}
export async function inspectQueue(db,kind,now) {
  const [total,rows]=await Promise.all([expiredCount(db,kind,now),candidates(db,kind,now)]);
  return {kind,total,items:rows.map(({ref,stamp,attempts})=>{
    const ms=kind==='hooks'?Number(stamp):Date.parse(stamp);
    return {ref,at:Number.isFinite(ms)?iso(ms):null,attempts};
  })};
}

export async function overdueQueues(db,now) {
  const read=async(sql,...args)=>{
    try { return (await db.prepare(sql).bind(...args).first()).n; } catch { return null; }
  };
  const old=now-backlogAge;
  const [publishing,webhooks]=await Promise.all([
    read(`SELECT count(*) n FROM deliveries WHERE
      (status='scheduled' AND (scheduled_at<=? OR attempts>=?)) OR
      (status='retry_wait' AND (next_attempt_at<=? OR attempts>=?))`,iso(old),deliveryLimit,iso(old),deliveryLimit),
    read(`SELECT count(*) n FROM hook_jobs WHERE state='queued' AND (due<=? OR claims>=?)`,old,claimLimit)
  ]);
  return {publishing,webhooks};
}

// requireSuperAdmin handles the account, role and CSRF guard before this check.
export function holdRequestAllowed(request,authMethod,origin,action='quarantine') {
  return authMethod==='session' && request.method==='POST' && !!origin && origin!=='null' &&
    request.headers.get('origin')===origin && request.headers.get('x-bk-action')===action &&
    /^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'');
}

export function validHold(input,action='quarantine') {
  return input?.confirm===action && typeof input.kind==='string' && Object.hasOwn(sources,input.kind) && typeof input.ref==='string' && /^[a-f0-9]{64}$/.test(input.ref);
}

// Caller must pass the authenticated actor after role, origin, CSRF and rate checks.
// D1 batch serializes the audit insert and transition under identical predicates.
export async function quarantine(db,actor,input,now=Date.now()) {
  if (!actor || !validHold(input)) return false;
  const kind=input.kind, s=sources[kind];
  const row=(await candidates(db,kind,now)).find(item=>item.ref===input.ref);
  if (!row) return false;
  const condition=`id=? AND ${s.predicate} AND ${s.stamp}=? AND ${s.attempts} IS ? AND ${s.identity} IS ?`;
  const args=[row.id,s.cutoff(now),row.stamp,row.attempts,row.identity];
  const id=crypto.randomUUID();
  const writes=[
    db.prepare(`INSERT INTO admin_audit_logs(id,actor_user_id,action,auth_method,target_type,target_id,reason,created_at)
      SELECT ?,?,'admin.operations.quarantine','session',?,?,'Batas proses terlewati, hasil belum pasti',?
      FROM ${s.table} WHERE ${condition} AND ${authorized}`).bind(id,actor,kind,input.ref,iso(now),...args,actor),
    db.prepare(`UPDATE ${s.table} SET ${s.hold} WHERE ${condition}
      AND EXISTS(SELECT 1 FROM admin_audit_logs WHERE id=?)`).bind(...args,id)
  ];
  if (kind==='deliveries') writes.push(parentUpdate(db,row.id,id,now));
  const result=await db.batch(writes);
  return result[1].meta?.changes===1;
}


// One correlated UPDATE avoids overwriting newer sibling progress with an old JS snapshot.
export const parentStatus=`CASE
  WHEN EXISTS(SELECT 1 FROM deliveries WHERE post_id=posts.id AND status='unknown') THEN 'action_required'
  WHEN NOT EXISTS(SELECT 1 FROM deliveries WHERE post_id=posts.id AND status IS NOT 'published') THEN 'published'
  WHEN EXISTS(SELECT 1 FROM deliveries WHERE post_id=posts.id AND status IN ('action_required','needs_reauth')) THEN 'action_required'
  WHEN EXISTS(SELECT 1 FROM deliveries WHERE post_id=posts.id AND status IN ('scheduled','retry_wait','sending','publishing')) THEN 'scheduled'
  WHEN EXISTS(SELECT 1 FROM deliveries WHERE post_id=posts.id AND status='published') THEN 'partially_published'
  ELSE 'failed' END`;
function parentUpdate(db,deliveryId,audit,now) {
  return db.prepare(`UPDATE posts SET status=${parentStatus},updated_at=?
    WHERE id=(SELECT post_id FROM deliveries WHERE id=?) AND status!='cancelled'
      AND EXISTS(SELECT 1 FROM admin_audit_logs WHERE id=?)`).bind(iso(now),deliveryId,audit);
}

// These are local records only. Never infer acceptance from a lease, elapsed time or a missing failure.
const reviewSources={
  deliveries:{identity:'json_array(post_id,destination_id,provider_message_id,published_at)',stamp:'updated_at',attempt:'coalesce(attempts,0)',state:'status',
    proof:`attempts>0 AND published_at=updated_at AND published_at IS NOT NULL AND julianday(published_at) IS NOT NULL
      AND julianday(published_at)<=julianday('now','+5 minutes')
      AND coalesce(reported_manually,0)=0
      AND EXISTS(SELECT 1 FROM destinations d WHERE d.id=q.destination_id
        AND d.platform IN ('facebook','instagram','threads','telegram','youtube','linkedin','pinterest'))
      AND trim(coalesce(provider_message_id,'')) NOT IN ('','null','undefined','false','0','NaN')`,
    apply:"status='published',error=NULL"},
  hooks:{identity:'json_array(user_id,hook_id,event)',stamp:'occurred_at',attempt:'coalesce(claims,0)',state:'state',
    proof:`EXISTS(SELECT 1 FROM hook_attempts a WHERE a.job_id=q.id AND a.user_id=q.user_id
      AND a.hook_id=q.hook_id AND a.event=q.event AND a.attempt=q.claims
      AND a.outcome='delivered' AND a.http_status BETWEEN 200 AND 299)`,
    apply:"state='delivered'"},
  automation:{identity:'automation_id',stamp:'created_at',attempt:'0',state:'status',proof:'0'}
};

function pendingSql(kind) {
  const {table}=sources[kind];
  const {stamp,attempt,state,proof,identity}=reviewSources[kind];
  const sql=`SELECT q.id,${identity} AS identity,${stamp} AS stamp,${attempt} AS attempts,
    CASE WHEN ${proof} THEN 1 ELSE 0 END AS verified FROM ${table} q WHERE q.${state}='unknown'`;
  const pending=`SELECT x.* FROM (${sql}) x WHERE NOT EXISTS(
    SELECT 1 FROM operations_reviews r WHERE r.kind=? AND r.item=x.id AND r.attempt=x.attempts
      AND r.stamp IS x.stamp AND r.verified=x.verified)`;
  return pending;
}
async function reviews(db,kind) {
  const pending=pendingSql(kind);
  const rows=await db.prepare('SELECT p.*,count(*) OVER () total FROM ('+pending+') p ORDER BY verified DESC,stamp,id LIMIT 5').bind(kind).all();
  return Promise.all(rows.results.map(async row=>({...row,pending,
    ref:await reference('review:'+kind+':'+row.verified,row)})));
}

async function ensureReviewSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS operations_reviews(
    audit TEXT PRIMARY KEY,kind TEXT NOT NULL,item TEXT NOT NULL,attempt INTEGER NOT NULL,
    stamp TEXT,verified INTEGER NOT NULL,UNIQUE(kind,item,attempt,stamp,verified))`).run();
}
// Count all pending cases, independent of the five controls shown per module.
export async function reviewCounts(db) {
  await ensureReviewSchema(db);
  return Promise.all(sourcesList.map(async kind=>{
    try {
      const row=await db.prepare(`SELECT count(*) AS n FROM (${pendingSql(kind)})`).bind(kind).first();
      if (Number.isSafeInteger(row?.n) && row.n>=0) return {kind,count:row.n};
    } catch {}
    return {kind,count:null};
  }));
}
export async function reviewList(db) {
  await ensureReviewSchema(db);
  return Promise.all(sourcesList.map(async kind=>{
    try {
      const rows=await reviews(db,kind);
      return {kind,count:rows[0]?.total??0,items:rows.map(({ref,verified,stamp})=>({ref,verified:!!verified,
        at:Number.isFinite(Date.parse(stamp))?iso(Date.parse(stamp)):null}))};
    } catch { return {kind,items:null,count:null}; }
  }));
}

// Unknown without a receipt stays terminal even when a reviewer closes the investigation.
// A later receipt changes the fingerprint, so it can be considered separately.
export async function reconcile(db,actor,input,now=Date.now()) {
  if (!actor || !validHold(input,'reconcile')) return false;
  await ensureReviewSchema(db);
  const kind=input.kind, source=reviewSources[kind];
  const row=(await reviews(db,kind)).find(r=>r.ref===input.ref);
  if (!row || input.decision!==(row.verified?'accept':'retain')) return false;
  const id=crypto.randomUUID();
  const writes=[
    db.prepare(`INSERT INTO operations_reviews(audit,kind,item,attempt,stamp,verified)
      SELECT ?,?,id,attempts,stamp,verified FROM (${row.pending})
      WHERE id=? AND attempts=? AND stamp IS ? AND verified=? AND identity IS ? AND ${authorized}`)
      .bind(id,kind,kind,row.id,row.attempts,row.stamp,row.verified,row.identity,actor),
    db.prepare(`INSERT INTO admin_audit_logs(id,actor_user_id,action,auth_method,target_type,target_id,reason,created_at)
      SELECT ?,?,'admin.operations.reconcile','session',?,?,?,?
      FROM operations_reviews WHERE audit=?`).bind(id,actor,kind,input.ref,
        row.verified?'Bukti penerimaan tercatat':'Ditinjau tanpa bukti konklusif, tetap ditahan',iso(now),id)
  ];
  if (row.verified && source.apply) writes.push(db.prepare(`UPDATE ${sources[kind].table} SET ${source.apply}
    WHERE id=? AND ${source.state}='unknown' AND EXISTS(SELECT 1 FROM operations_reviews WHERE audit=?)`).bind(row.id,id));
  if (kind==='deliveries') writes.push(parentUpdate(db,row.id,id,now));
  const result=await db.batch(writes);
  return result[0].meta?.changes===1;
}
