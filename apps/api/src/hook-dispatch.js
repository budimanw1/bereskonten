import { decryptToken, isEncryptedToken } from '../../../packages/shared/src/security.js';
import { approvedTarget, hookEvents, signingContext } from './hook-subscriptions.js';
import { delays, day, retention, recovered, refusal } from './hook-policy.js';

const encoder = new TextEncoder();

export function nextAttempt(number,status) {
  const retry = status===429;
  return retry ? delays[number-1] ?? null : null;
}

async function sign(secret,time,body) {
  const key = await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mac = await crypto.subtle.sign('HMAC',key,encoder.encode(time+'.'+body));
  return 'v1='+Array.from(new Uint8Array(mac),n=>n.toString(16).padStart(2,'0')).join('');
}

// Kondisi sementara (akun nonaktif, origin belum disetujui operator,
// kunci enkripsi belum tersedia/salah, secret gagal dekripsi) tidak
// membunuh job: klaim dikembalikan dan job dicoba lagi 5 menit kemudian,
// paling lama 24 jam sejak peristiwa. Hanya event tak dikenal atau
// format secret rusak yang terminal 'blocked'.
async function deferOrBlock(db,id,lease,occurredAt) {
  const fresh = Date.parse(occurredAt||'') > Date.now()-day;
  await db.prepare(fresh
    ? `UPDATE hook_jobs SET state='queued',due=?,claims=MAX(claims-1,0),lease=NULL,lease_until=NULL
       WHERE id=? AND lease=? AND state='sending'`
    : `UPDATE hook_jobs SET state='blocked',lease=NULL,lease_until=NULL
       WHERE id=? AND lease=? AND state='sending'`)
    .bind(...(fresh?[Date.now()+300000,id,lease]:[id,lease])).run();
}

export function deliveryData(row) {
  if (row.event === 'webhook.test') return { test:true };
  if (row.event === 'account.connected') {
    try {
      const { account_id, profile_id, platform } = JSON.parse(row.resource_json);
      if (account_id && platform) return { account_id, profile_id, platform };
    } catch {}
    return null;
  }
  return row.post_id ? { post_id:row.post_id } : null;
}

async function deliver(env,id) {
  const db = env.DB;
  const lease = crypto.randomUUID(), now = Date.now();
  const claimed = await db.prepare(`UPDATE hook_jobs SET state='sending',lease=?,lease_until=?,claims=claims+1
    WHERE id=? AND state='queued' AND due<=? AND claims<=?`).bind(lease,now+60000,id,now,delays.length).run();
  if (!claimed.meta?.changes) return;
  const job = await db.prepare('SELECT * FROM hook_jobs WHERE id=? AND lease=? AND state=\'sending\'')
    .bind(id,lease).first();
  if (!job) return;
  if (job.event!=='webhook.test' && !Object.hasOwn(hookEvents,job.event)) {
    await db.prepare("UPDATE hook_jobs SET state='blocked',lease=NULL,lease_until=NULL WHERE id=? AND lease=? AND state='sending'")
      .bind(id,lease).run();
    return;
  }
  const row = await db.prepare(`SELECT j.*,s.signing_key,s.events,s.revision AS sub_revision,w.url,
      COALESCE(u.status,'') AS user_status FROM hook_jobs j
    LEFT JOIN hook_subscriptions s ON s.hook_id=j.hook_id AND s.user_id=j.user_id
    LEFT JOIN webhooks w ON w.id=j.hook_id AND w.user_id=j.user_id
    JOIN users u ON u.id=j.user_id
    WHERE j.id=? AND j.lease=? AND j.state='sending'`).bind(id,lease).first();
  if (!row || !row.url || !row.sub_revision) {
    // Webhook/subscription sudah dicabut: tidak ada tujuan yang sah.
    await db.prepare("UPDATE hook_jobs SET state='cancelled',lease=NULL,lease_until=NULL WHERE id=? AND lease=? AND state='sending'")
      .bind(id,lease).run();
    return;
  }
  if (row.sub_revision!==job.revision) {
    // Rekonfigurasi saat job sending: pindahkan ke revision baru bila
    // event masih dilanggani, batalkan bila sudah dicabut.
    let subscribed=false;
    try { const v=JSON.parse(row.events||'[]'); subscribed=Array.isArray(v)&&v.length>0&&(job.event==='webhook.test'||v.includes(job.event)); } catch {}
    await db.prepare(subscribed
      ? `UPDATE hook_jobs SET state='queued',revision=?,due=?,claims=MAX(claims-1,0),lease=NULL,lease_until=NULL
         WHERE id=? AND lease=? AND state='sending'`
      : `UPDATE hook_jobs SET state='cancelled',lease=NULL,lease_until=NULL
         WHERE id=? AND lease=? AND state='sending'`)
      .bind(...(subscribed?[row.sub_revision,Date.now(),id,lease]:[id,lease])).run();
    return;
  }
  if (row.user_status==='disabled' || !isEncryptedToken(row.signing_key)) {
    await deferOrBlock(db,id,lease,job.occurred_at);
    return;
  }
  let url, secret;
  try {
    url = approvedTarget(env,row.url);
    secret = await decryptToken(env,row.signing_key,signingContext(row.user_id,row.hook_id));
  } catch {
    await deferOrBlock(db,id,lease,job.occurred_at);
    return;
  }
  if (!/^[a-f0-9]{64}$/.test(secret)) {
    await db.prepare("UPDATE hook_jobs SET state='blocked',lease=NULL,lease_until=NULL WHERE id=? AND lease=? AND state='sending'")
      .bind(id,lease).run();
    return;
  }
  const data = deliveryData(row);
  if (!data) {
    await db.prepare("UPDATE hook_jobs SET state='blocked',lease=NULL,lease_until=NULL WHERE id=? AND lease=? AND state='sending'")
      .bind(id,lease).run();
    return;
  }
  const body = JSON.stringify({version:1,id,type:row.event,occurred_at:row.occurred_at,data});
  const time = String(Math.floor(Date.now()/1000));
  let signature;
  try { signature = await sign(secret,time,body); }
  catch { await deferOrBlock(db,id,lease,job.occurred_at); return; }
  // Recheck at the send boundary after asynchronous key handling.
  const active = await db.prepare(`SELECT 1 FROM hook_jobs j
    JOIN hook_subscriptions s ON s.hook_id=j.hook_id AND s.user_id=j.user_id AND s.revision=j.revision
    JOIN webhooks w ON w.id=j.hook_id AND w.user_id=j.user_id
    JOIN users u ON u.id=j.user_id AND COALESCE(u.status,'')!='disabled'
    WHERE j.id=? AND j.lease=? AND j.state='sending' AND j.lease_until>?
      AND s.revision=? AND w.url=? AND s.signing_key=?
      AND EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(s.events) THEN s.events ELSE '[]' END)
        WHERE (value=j.event OR j.event='webhook.test') AND type='text')`)
    .bind(id,lease,Date.now()+6000,row.revision,row.url,row.signing_key).first();
  if (!active) {
    // Nothing was sent. Do not burn the claim or strand the job in
    // 'sending' until lease expiry (which can mislabel it 'unknown'):
    // hand the claim back under the current revision, or cancel when
    // the destination/subscription is gone or the event was removed.
    const cur = await db.prepare(`SELECT j.state,s.revision,s.events,s.signing_key,w.url,
        (${recovered.replaceAll('hook_jobs','j')}) AS was_recovered,
        COALESCE(u.status,'') AS user_status FROM hook_jobs j
      LEFT JOIN hook_subscriptions s ON s.hook_id=j.hook_id AND s.user_id=j.user_id
      LEFT JOIN webhooks w ON w.id=j.hook_id AND w.user_id=j.user_id
      LEFT JOIN users u ON u.id=j.user_id
      WHERE j.id=? AND j.lease=?`).bind(id,lease).first();
    if (!cur || cur.state!=='sending') return;
    if (cur.user_status==='disabled') { await deferOrBlock(db,id,lease,job.occurred_at); return; }
    let subscribed=false;
    try { const v=JSON.parse(cur.events||'[]'); subscribed=Array.isArray(v)&&v.length>0&&(job.event==='webhook.test'||v.includes(job.event)); } catch {}
    // A manually recovered job must never migrate to a new revision,
    // destination or key: configuration change cancels it instead.
    const changed = cur.revision!==job.revision || cur.url!==row.url || cur.signing_key!==row.signing_key;
    const migrate = cur.url && cur.revision && subscribed && !(cur.was_recovered && changed);
    await db.prepare(migrate
      ? `UPDATE hook_jobs SET state='queued',revision=?,due=?,claims=MAX(claims-1,0),lease=NULL,lease_until=NULL
         WHERE id=? AND lease=? AND state='sending'`
      : `UPDATE hook_jobs SET state='cancelled',lease=NULL,lease_until=NULL
         WHERE id=? AND lease=? AND state='sending'`)
      .bind(...(migrate ? [cur.revision,Date.now(),id,lease] : [id,lease])).run();
    return;
  }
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
  const ambiguous=status===null || status===408 || status===425 || status>=500;
  const state = outcome==='delivered'?'delivered':ambiguous?'unknown':delay?'queued':'failed';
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
  const now=Date.now(), cutoff=new Date(now-retention).toISOString();
  await db.batch([
    db.prepare("UPDATE hook_jobs SET state='unknown',lease=NULL,lease_until=NULL WHERE state='sending' AND lease_until IS NOT NULL AND lease_until<=?").bind(now),
    // A lost response or interrupted lease must never trigger a second POST.
    db.prepare(`UPDATE hook_jobs SET state='unknown' WHERE state='queued' AND claims>0 AND
      (claims>? OR NOT EXISTS (SELECT 1 FROM hook_attempts a WHERE a.job_id=hook_jobs.id
        AND a.user_id=hook_jobs.user_id AND a.attempt=hook_jobs.claims AND a.outcome='http_error'
        AND (a.http_status=429 OR (${refusal}))))`).bind(delays.length),
    db.prepare('DELETE FROM hook_attempts WHERE rowid IN (SELECT rowid FROM hook_attempts WHERE finished_at<? LIMIT 200)').bind(cutoff),
    db.prepare('DELETE FROM hook_jobs WHERE id IN (SELECT id FROM hook_jobs WHERE occurred_at<? LIMIT 200)').bind(cutoff)
  ]);
  // Round-robin per user supaya satu user tidak memonopoli antrean global.
  const jobs=await db.prepare(`SELECT id FROM (
      SELECT id,due,ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY due,id) AS rn
      FROM hook_jobs WHERE state='queued' AND due<=? AND occurred_at>=?
    ) ORDER BY rn,due,id LIMIT 18`).bind(now,cutoff).all();
  let rejected=0;
  for (let i=0;i<jobs.results.length;i+=6) {
    const outcomes=await Promise.allSettled(jobs.results.slice(i,i+6).map(job=>deliver(env,job.id)));
    rejected+=outcomes.filter(result=>result.status==='rejected').length;
  }
  return {rejected};
}
