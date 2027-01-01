import { minute } from './heartbeat.js';
import { claimLimit } from './hook-policy.js';

// Only a terminal hold. No request can supply a URL, recipient, claim token or replacement status.
export const automationAge=30*minute;
export const backlogAge=30*minute;
export const deliveryLimit=3;
const iso=n=>new Date(n).toISOString();
const sources={
  deliveries:{table:'deliveries',stamp:'claim_expires_at',attempts:'coalesce(attempts,0)',
    predicate:"status='sending' AND claim_expires_at IS NOT NULL AND claim_expires_at<=?",
    cutoff:iso,hold:"status='unknown',claim_expires_at=NULL,claim_token=NULL,error='Periksa hasil di platform sebelum tindakan lain'"},
  hooks:{table:'hook_jobs',stamp:'lease_until',attempts:'claims',
    predicate:"state='sending' AND lease_until IS NOT NULL AND lease_until<=?",
    cutoff:n=>n,hold:"state='unknown',lease=NULL,lease_until=NULL"},
  automation:{table:'automation_runs',stamp:'created_at',attempts:'NULL',
    predicate:"status='processing' AND created_at<=?",cutoff:n=>iso(n-automationAge),
    hold:"status='unknown',error='Periksa hasil di kotak masuk sebelum tindakan lain'"}
};
export const sourcesList=Object.keys(sources);
const encoder=new TextEncoder();
async function reference(kind,row) {
  const digest=await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify([kind,row.id,row.stamp,row.attempts])));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

async function candidates(db,kind,now) {
  const s=sources[kind];
  const rows=await db.prepare(`SELECT id,${s.stamp} AS stamp,${s.attempts} AS attempts
    FROM ${s.table} WHERE ${s.predicate} ORDER BY ${s.stamp},id LIMIT 5`).bind(s.cutoff(now)).all();
  return Promise.all(rows.results.map(async row=>({...row,ref:await reference(kind,row)})));
}
export async function inspectQueue(db,kind,now) {
  const s=sources[kind];
  const [total,rows]=await Promise.all([
    db.prepare(`SELECT count(*) AS n FROM ${s.table} WHERE ${s.predicate}`).bind(s.cutoff(now)).first(),
    candidates(db,kind,now)
  ]);
  return {kind,total:total.n,items:rows.map(({ref,stamp,attempts})=>{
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
export function holdRequestAllowed(request,authMethod,origin) {
  return authMethod==='session' && request.method==='POST' && !!origin && origin!=='null' &&
    request.headers.get('origin')===origin && request.headers.get('x-bk-action')==='quarantine' &&
    /^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'');
}

export function validHold(input) {
  return input?.confirm==='quarantine' && typeof input.kind==='string' && Object.hasOwn(sources,input.kind) && typeof input.ref==='string' && /^[a-f0-9]{64}$/.test(input.ref);
}

// Caller must pass the authenticated actor after role, origin, CSRF and rate checks.
// D1 batch serializes the audit insert and transition under identical predicates.
export async function quarantine(db,actor,input,now=Date.now()) {
  if (!actor || !validHold(input)) return false;
  const kind=input.kind, s=sources[kind];
  const row=(await candidates(db,kind,now)).find(item=>item.ref===input.ref);
  if (!row) return false;
  const condition=`id=? AND ${s.predicate} AND ${s.stamp}=? AND ${s.attempts} IS ?`;
  const args=[row.id,s.cutoff(now),row.stamp,row.attempts];
  const id=crypto.randomUUID();
  const result=await db.batch([
    db.prepare(`INSERT INTO admin_audit_logs(id,actor_user_id,action,auth_method,target_type,target_id,reason,created_at)
      SELECT ?,?,'admin.operations.quarantine','session',?,?,'Batas proses terlewati, hasil belum pasti',?
      FROM ${s.table} WHERE ${condition}`).bind(id,actor,kind,input.ref,iso(now),...args),
    db.prepare(`UPDATE ${s.table} SET ${s.hold} WHERE ${condition}
      AND EXISTS(SELECT 1 FROM admin_audit_logs WHERE id=?)`).bind(...args,id)
  ]);
  return result[1].meta?.changes===1;
}
