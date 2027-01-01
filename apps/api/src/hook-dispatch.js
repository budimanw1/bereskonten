import { decryptToken, isEncryptedToken } from '../../../packages/shared/src/security.js';
import { approvedTarget, hookEvents, signingContext } from './hook-subscriptions.js';

const encoder = new TextEncoder();
const delays = [60000,300000];

export function nextAttempt(number,status) {
  const retry = status===null || [408,425,429].includes(status) || status>=500;
  return retry ? delays[number-1] ?? null : null;
}

async function sign(secret,time,body) {
  const key = await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mac = await crypto.subtle.sign('HMAC',key,encoder.encode(time+'.'+body));
  return 'v1='+Array.from(new Uint8Array(mac),n=>n.toString(16).padStart(2,'0')).join('');
}

async function deliver(env,id) {
  const db = env.DB;
  const lease = crypto.randomUUID(), now = Date.now();
  const claimed = await db.prepare(`UPDATE hook_jobs SET state='sending',lease=?,lease_until=?,claims=claims+1
    WHERE id=? AND state='queued' AND due<=? AND claims<=?`).bind(lease,now+60000,id,now,delays.length).run();
  if (!claimed.meta?.changes) return;
  const row = await db.prepare(`SELECT j.*,s.signing_key,w.url FROM hook_jobs j
    JOIN hook_subscriptions s ON s.hook_id=j.hook_id AND s.user_id=j.user_id AND s.revision=j.revision
    JOIN webhooks w ON w.id=j.hook_id AND w.user_id=j.user_id
    JOIN users u ON u.id=j.user_id AND COALESCE(u.status,'')!='disabled'
    WHERE j.id=? AND j.lease=? AND j.state='sending'`).bind(id,lease).first();
  let url, secret;
  try {
    if (!row || !Object.hasOwn(hookEvents,row.event) || !isEncryptedToken(row.signing_key)) throw new Error();
    url = approvedTarget(env,row.url);
    secret = await decryptToken(env,row.signing_key,signingContext(row.user_id,row.hook_id));
    if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error();
  } catch {
    await db.prepare("UPDATE hook_jobs SET state='blocked' WHERE id=? AND lease=? AND state='sending'").bind(id,lease).run();
    return;
  }
  const body = JSON.stringify({version:1,id,type:row.event,occurred_at:row.occurred_at,data:{post_id:row.post_id}});
  const time = String(Math.floor(Date.now()/1000));
  const signature = await sign(secret,time,body);
  const active = await db.prepare("SELECT 1 FROM hook_jobs WHERE id=? AND lease=? AND state='sending' AND lease_until>?")
    .bind(id,lease,Date.now()+6000).first();
  if (!active) return;
  const started = new Date().toISOString();
  let status=null, outcome='network_error';
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),5000);
  try {
    const response = await fetch(url,{
      method:'POST',redirect:'manual',signal:controller.signal,cache:'no-store',
      headers:{'Content-Type':'application/json','Idempotency-Key':id,'X-BK-Timestamp':time,'X-BK-Signature':signature},body
    });
    status=response.status;
    outcome=response.ok?'delivered':'http_error';
    response.body?.cancel().catch(()=>{});
  } catch {
    if (controller.signal.aborted) outcome='timeout';
  } finally { clearTimeout(timer); }
  const delay = nextAttempt(row.claims,status);
  const state = outcome==='delivered'?'delivered':delay?'queued':'failed';
  const finished = new Date();
  // A killed Worker can leave an unknown attempt. Never invent a response for that lease.
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO hook_attempts
      (job_id,user_id,hook_id,event,attempt,started_at,finished_at,http_status,outcome)
      SELECT id,user_id,hook_id,event,?,?,?,?,? FROM hook_jobs WHERE id=? AND user_id=?`)
      .bind(row.claims,started,finished.toISOString(),status,outcome,id,row.user_id),
    db.prepare(`UPDATE hook_jobs SET state=?,due=?,lease=NULL,lease_until=NULL
      WHERE id=? AND lease=? AND state='sending'`).bind(state,finished.getTime()+(delay||0),id,lease)
  ]);
}

export async function dispatchHooks(env) {
  const db = env.DB;
  // On installations without any registered endpoints, cron need not create a schema.
  if (!(await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='hook_jobs'").first())) return;
  const now=Date.now(), cutoff=new Date(now-30*86400000).toISOString();
  await db.batch([
    db.prepare(`UPDATE hook_jobs SET state=CASE WHEN claims>? THEN 'unknown' ELSE 'queued' END,lease=NULL
      WHERE state='sending' AND lease_until<=?`).bind(delays.length,now),
    db.prepare('DELETE FROM hook_attempts WHERE rowid IN (SELECT rowid FROM hook_attempts WHERE finished_at<? LIMIT 200)').bind(cutoff),
    db.prepare('DELETE FROM hook_jobs WHERE id IN (SELECT id FROM hook_jobs WHERE occurred_at<? LIMIT 200)').bind(cutoff)
  ]);
  const jobs=await db.prepare(`SELECT id FROM hook_jobs WHERE state='queued' AND due<=? AND occurred_at>=?
    ORDER BY due,id LIMIT 6`).bind(now,cutoff).all();
  for (let i=0;i<jobs.results.length;i+=3) {
    await Promise.allSettled(jobs.results.slice(i,i+3).map(job=>deliver(env,job.id)));
  }
}
