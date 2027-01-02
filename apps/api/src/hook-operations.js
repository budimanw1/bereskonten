import { isEncryptedToken } from '../../../packages/shared/src/security.js';
import { hookEvents, canSend } from './hook-subscriptions.js';
import { claimLimit, day, queueLimit, refusal, retention } from './hook-policy.js';

const validId = value => typeof value==='string' && /^[a-f0-9]{32}$/.test(value);
const latest = `FROM hook_jobs j LEFT JOIN hook_attempts a
  ON a.job_id=j.id AND a.user_id=j.user_id AND a.attempt=j.claims
  LEFT JOIN hook_subscriptions s ON s.hook_id=j.hook_id AND s.user_id=j.user_id
  LEFT JOIN webhooks w ON w.id=j.hook_id AND w.user_id=j.user_id`;
const eligible = `j.state='failed' AND j.claims=1 AND j.lease IS NULL AND j.lease_until IS NULL
  AND j.occurred_at>? AND j.occurred_at<=? AND j.revision=s.revision
  AND ${refusal} AND a.hook_id=j.hook_id AND a.event=j.event
  AND NOT EXISTS (SELECT 1 FROM hook_attempts other WHERE other.job_id=j.id AND other.attempt<>1)
  AND EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(s.events) THEN s.events ELSE '[]' END)
    WHERE type='text' AND (value=j.event OR j.event='webhook.test'))
  AND (j.event IN ('account.connected','webhook.test') OR EXISTS (SELECT 1 FROM posts p WHERE p.id=j.post_id AND p.user_id=j.user_id))
  AND EXISTS (SELECT 1 FROM users u WHERE u.id=j.user_id AND COALESCE(u.status,'')!='disabled')`;

const windowAt = now => [new Date(now-day).toISOString(),new Date(now).toISOString()];
const ready = (env,row) => (Object.hasOwn(hookEvents,row.event) || row.event==='webhook.test') &&
  canSend(env,row.url) && isEncryptedToken(row.signing_key);

export async function queueSnapshot(env,owner,cursor='') {
  const now=Date.now(), since=new Date(now-retention).toISOString();
  const counts={pending:0,retrying:0,sending:0,failed:0,blocked:0,unknown:0};
  const summary=await env.DB.prepare(`SELECT CASE WHEN state='queued' THEN
    CASE WHEN claims>0 THEN 'retrying' ELSE 'pending' END ELSE state END AS bucket,
    count(*) AS total,min(CASE WHEN state='queued' THEN due END) AS earliest
    FROM hook_jobs WHERE user_id=? AND occurred_at>=?
      AND state IN ('queued','sending','failed','blocked','unknown') GROUP BY bucket`)
    .bind(owner,since).all();
  let earliest=null;
  for (const row of summary.results) {
    counts[row.bucket]=row.total;
    if (row.earliest!=null && (earliest==null || row.earliest<earliest)) earliest=row.earliest;
  }
  const base={counts,earliest,claimLimit,asOf:now};
  if (!(counts.failed+counts.blocked+counts.unknown)) return {...base,issues:[],next:null};
  const rows=await env.DB.prepare(`SELECT j.id,j.event,j.hook_id,j.occurred_at,j.claims,j.state,
    a.outcome,a.http_status, w.url,s.signing_key, (${eligible}) AS eligible
    ${latest} WHERE j.user_id=? AND j.occurred_at>=? AND j.state IN ('failed','blocked','unknown')
    AND (?='' OR j.rowid<(SELECT rowid FROM hook_jobs WHERE id=? AND user_id=?))
    ORDER BY j.rowid DESC LIMIT 11`)
    .bind(...windowAt(now),owner,since,cursor,cursor,owner).all();
  // The recovery cap counts every queued job, not only the 30-day
  // window shown above; match requeue() so the button never promises
  // a recovery the server will refuse for capacity.
  const queued=await env.DB.prepare(
    "SELECT count(*) AS total FROM hook_jobs WHERE user_id=? AND state='queued'").bind(owner).first();
  const issues=rows.results.slice(0,10).map(row=>({
    id:row.id,event:row.event,hook_id:row.hook_id,occurred_at:row.occurred_at,
    state:row.state,claims:row.claims,outcome:row.outcome,http_status:row.http_status,
    recoverable:!!row.eligible && ready(env,row) && (queued?.total||0)<queueLimit
  }));
  return {...base,issues,next:rows.results.length>10?issues[9].id:null};
}

// The UI submits only the immutable event ID and operator acknowledgement.
// No direct fetch, new event, lease override, counter reset or recipient override.
export async function requeue(env,owner,input) {
  const denied=()=>Response.json({error:'recovery_unavailable'},{status:409});
  if (!owner || !validId(input?.id) || input.confirmed!==true) return denied();
  const db=env.DB;
  const row=await db.prepare(`SELECT j.hook_id,j.event,j.revision,w.url,s.signing_key ${latest}
    WHERE j.id=? AND j.user_id=? AND ${eligible}`).bind(input.id,owner,...windowAt(Date.now())).first();
  if (!row || (input.hookId !== undefined && input.hookId !== row.hook_id) || !ready(env,row)) return denied();
  const now=Date.now();
  const changed=await db.prepare(`UPDATE hook_jobs SET state='queued',due=?
    WHERE id=? AND user_id=? AND state='failed' AND claims=1 AND revision=?
      AND (SELECT count(*) FROM hook_jobs WHERE user_id=? AND state='queued')<?
      AND EXISTS (SELECT 1 ${latest}
        WHERE j.id=hook_jobs.id AND j.user_id=hook_jobs.user_id AND w.url=? AND s.signing_key=?
        AND j.event=? AND ${eligible})`)
    .bind(now,input.id,owner,row.revision,owner,queueLimit,row.url,row.signing_key,row.event,...windowAt(now)).run();
  return changed.meta?.changes===1 ? Response.json({ok:true}) : denied();
}
