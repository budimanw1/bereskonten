import { reviewCounts, expiredCount, reviewList, inspectQueue, overdueQueues, sourcesList } from './incident-recovery.js';
import { taskNames as tasks, beginPulse, endPulse, pulses } from './heartbeat.js';
import { mediaStorageStatus } from './media-storage.js';
import { emailProviderStatus } from './email-provider.js';
import { hasTokenEncryptionKey } from '../../../packages/shared/src/security.js';
import { maybeSendErrorAlert, notifyIncident, alertWindow, alertConfig, observabilityStatus, observeScheduled, logEvent } from './observability.js';
import { day, retention, queueLimit } from './hook-policy.js';
import { recordError } from '../../../packages/shared/src/backend-hardening.js';

// Never forward rejected values, provider responses, task return values or user input.
// A persistent cron fault runs every minute; record at most one D1 row per
// task+code per 5 minutes so error_logs cannot flood (console log still
// fires every run, and 12 rows/hour can still cross the default alert
// threshold of 10 per hour).
async function recordCronOnce(env, entry) {
  try {
    const since = new Date(Date.now() - 5 * 60000).toISOString();
    const recent = await env.DB.prepare(
      `SELECT 1 AS seen FROM error_logs WHERE route = ? AND code = ? AND created_at >= ? LIMIT 1`,
    ).bind(entry.route, entry.code, since).first();
    if (recent) return null;
  } catch { /* table may not exist yet; recordError creates it */ }
  return recordError(env, entry);
}
export function monitorTask(name,work,env,{rethrow=false,sink=console}={}) {
  if (!tasks.includes(name)) throw new Error('Unknown task');
  return observeScheduled(name,async()=>{
    const token=await beginPulse(env.DB,name).catch(()=>null);
    let result;
    try { result=await work(); }
    catch {
      await endPulse(env.DB,token,'failure').catch(()=>{});
      throw Object.assign(new Error('Tugas terjadwal gagal'),{code:'scheduled_failure'}); }
    const partial = result?.partial===true || (name==='poll' && result?.errors?.length>0) ||
      (name==='hooks' && result?.rejected>0) ||
      (name==='alerts' && ['evaluation_failed','state_failed','webhook_rejected','webhook_failed'].includes(result?.skipped));
    await endPulse(env.DB,token,partial?'partial':'success').catch(()=>{});
    if (partial) {
      const route='cron:'+name;
      logEvent(env,{route,level:'warn',event:'scheduled_partial'},{sink});
      // No fabricated HTTP status. Do not feed a notification failure back into 5xx alerts.
      if (observabilityStatus(env).d1_error_recording) {
        await recordCronOnce(env,{route,method:'CRON',code:'scheduled_partial',message:'Sebagian pekerjaan perlu diperiksa'});
      }
    }
    return result;
  },env,{rethrow,sink,record:recordCronOnce});
}

const iso = value => new Date(value).toISOString();
// Fixed aggregate projections only. Absent or unreadable modules are not empty queues.
async function read(db,sql,...values) {
  try {
    const stmt=db.prepare(sql);
    const row=await (values.length?stmt.bind(...values):stmt).first();
    if (!row) return null;
    return Object.fromEntries(Object.entries(row).map(([key,value])=>{
      if (key.endsWith('_at')) return [key,typeof value==='string' && Number.isFinite(Date.parse(value))?iso(value):null];
      return [key,Number.isSafeInteger(value) && value>=0?value:null];
    }));
  } catch { return null; }
}

export async function operationsSnapshot(env,now=Date.now()) {
  const db=env.DB, at=iso(now), since=iso(now-day), policy=alertConfig(env);
  const [database,deliveries,hooks,automation,errors,cron,slot]=await Promise.all([
    read(db,'SELECT 1 AS ok'),
    read(db,`SELECT
      count(*) FILTER (WHERE status='scheduled') AS pending,
      count(*) FILTER (WHERE status='retry_wait') AS retrying,
      count(*) FILTER (WHERE status='sending') AS sending,
      count(*) FILTER (WHERE status='sending' AND claim_expires_at<=?) AS expired,
      count(*) FILTER (WHERE (status='scheduled' AND scheduled_at<=?) OR (status='retry_wait' AND next_attempt_at<=?)) AS due,
      count(*) FILTER (WHERE status='action_required') AS manual,
      count(*) FILTER (WHERE status='needs_reauth') AS reconnect,
      count(*) FILTER (WHERE status='failed') AS failed,
      count(*) FILTER (WHERE status='unknown') AS uncertain
      FROM deliveries WHERE status IN ('scheduled','retry_wait','sending','action_required','needs_reauth','failed','unknown')`,at,at,at),
    read(db,`SELECT
      count(*) FILTER (WHERE state='queued' AND claims=0) AS pending,
      count(*) FILTER (WHERE state='queued' AND claims>0) AS retrying,
      count(*) FILTER (WHERE state='queued' AND due<=?) AS due,
      count(*) FILTER (WHERE state='sending') AS sending,
      count(*) FILTER (WHERE state='sending' AND lease_until<=?) AS expired,
      count(*) FILTER (WHERE state='failed') AS failed,
      count(*) FILTER (WHERE state='blocked') AS blocked,
      count(*) FILTER (WHERE state='unknown') AS uncertain,
      count(*) FILTER (WHERE state='unknown' AND occurred_at<=?) AS near_expiry
      FROM hook_jobs WHERE occurred_at>=? AND state IN ('queued','sending','failed','blocked','unknown')`,now,now,iso(now-retention+day),iso(now-retention)),
    read(db,`SELECT count(*) FILTER (WHERE status='processing') AS processing,
      count(*) FILTER (WHERE status='unknown') AS uncertain,
      count(*) FILTER (WHERE status='failed' AND created_at>=?) AS failed,
      count(*) FILTER (WHERE status='sent' AND created_at>=?) AS sent,
      max(created_at) AS latest_at FROM automation_runs`,since,since),
    alertWindow(env,now,policy).catch(()=>null),
    read(db,`SELECT ${tasks.map(name=>`count(*) FILTER (WHERE route='cron:${name}') AS "${name}"`).join(',')}
      FROM error_logs WHERE method='CRON' AND code IN ('scheduled_failure','scheduled_partial') AND created_at>=?`,since),
    read(db,'SELECT last_alert_at FROM error_alert_state WHERE id=1')
  ]);
  const configured={
    email:!!emailProviderStatus(env).configured,
    media:!!mediaStorageStatus(env).configured,
    encryption:!!hasTokenEncryptionKey(env),
    meta:!!env.META_WEBHOOK_VERIFY_TOKEN
  };
  const queues=await Promise.all(sourcesList.map(kind=>inspectQueue(db,kind,now).catch(()=>({kind,total:null,items:[]}))));
  const reviews=await reviewList(db).catch(()=>null);
  const [audit,decisions,pressure]=await Promise.all([
    read(db,'SELECT count(*) n FROM admin_audit_logs WHERE created_at>=? AND created_at<=?',since,at),
    read(db,'SELECT count(*) n FROM operations_reviews'),
    read(db,`SELECT count(*) n FROM (SELECT user_id FROM hook_jobs WHERE state='queued'
      GROUP BY user_id HAVING count(*)>=?)`,queueLimit)
  ]);
  const pending=reviews?.map(({kind,count})=>({kind,count}))??null;
  const capacity={audit24:audit?.n??null,reviews:decisions?.n??null,atLimit:pressure?.n??null,queueLimit,pending};
  return {queues,capacity,reviews,overdue:await overdueQueues(db,now),generated_at:at,heartbeats:await pulses(db,now),configured,database:database?.ok===1,deliveries,hooks,automation,cron,
    alerts:{...policy,recording:observabilityStatus(env).d1_error_recording,
      count:errors?.count??null,latest_at:errors?.latest_at??null,last_slot_at:slot?.last_alert_at??null,
      triggered:errors?.alert??null}};
}

export async function evaluateOperations(env) {
  const now=Date.now();
  const results=[await maybeSendErrorAlert(env,{now})];
  const policy=alertConfig(env);
  const beats=await pulses(env.DB,now);
  const checks=sourcesList.map(async kind=>{
    return {kind,count:await expiredCount(env.DB,kind,now)};
  });
  if (beats) {
    const failed=beats.filter(b=>b.lastFailed || ['stuck','overdue','failure','partial'].includes(b.state));
    if (failed.length || beats.every(b=>b.state!=='never' && b.success!=null)) {
      checks.push(Promise.resolve({kind:'cron',count:failed.length}));
    }
  }
  checks.push((async()=>{
    const reviews=await reviewCounts(env.DB);
    const count=reviews.reduce((n,r)=>n+(r.count??0),0);
    // A partial lower bound may open an incident but never resolve it.
    if (!count && reviews.some(r=>r.count==null)) throw new Error('reviews_unavailable');
    return {kind:'reconcile',count,partial:reviews.some(r=>r.count==null)};
  })());
  const reports=await Promise.allSettled(checks);
  const available=reports.filter(r=>r.status==='fulfilled').map(r=>r.value);
  results.push(...await Promise.all(available.map(({kind,count,partial})=>notifyIncident(env,kind,
    {alert:count>0,count,partial,threshold:1,cooldown_minutes:policy.cooldown_minutes,
      webhook_configured:policy.webhook_configured},{now}))));
  return {partial:!beats || reports.some(r=>r.status==='rejected') || results.some(r=>['evaluation_failed','state_failed','webhook_rejected','webhook_failed'].includes(r.skipped))};
}
