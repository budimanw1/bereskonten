// Run once per invocation on a separate scheduler with a private persistent volume.
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { transition } from './watch-policy.mjs';

function destination(raw) {
  const url=new URL(raw);
  if (url.protocol!=='https:' || url.username || url.password || url.hash) throw Error();
  return url;
}

async function probe(origin,secret,kind,stamp) {
  const cron=kind==='cron';
  const headers={Accept:'application/json'};
  if (cron) {
    const signature=createHmac('sha256',secret).update('GET /health/cron '+stamp).digest('hex');
    headers.Authorization='BK-Probe '+stamp+'.'+signature;
  }
  try {
    const res=await fetch(new URL(cron?'/health/cron':'/health',origin),
      {headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
    if (res.status!==200 || !res.headers.get('content-type')?.includes('application/json')) {
      await res.body?.cancel();
      return 'unavailable';
    }
    const data=await res.json();
    if (!cron) return data?.service==='bereskonten' && data.ok===true?'ok':'unavailable';
    if (data?.sample!==String(stamp)) return 'unavailable';
    return data.state==='current'?'ok':['late','degraded'].includes(data.state)?data.state:'unavailable';
  } catch { return 'unavailable'; }
}

async function observe(db,origin,secret,sink,kind) {
  const now=Date.now();
  const state=await probe(origin,secret,kind,now);
  // Reserve notification before IO. Overlapping runners on this host share one slot.
  db.exec('BEGIN IMMEDIATE');
  const raw=db.prepare('SELECT value FROM signals WHERE kind=?').get(kind);
  const next=transition(raw?JSON.parse(raw.value):null,state,now);
  if (next) db.prepare('INSERT OR REPLACE INTO signals(kind,value) VALUES (?,?)').run(kind,JSON.stringify(next));
  db.exec('COMMIT');
  if (!next) return;
  console.info(kind,state);
  if (next.active || (next.pending && !next.event)) process.exitCode=Math.max(process.exitCode||0,1);
  if (!next.event) return;
  const event='watch_'+kind+'_'+next.event;
  try {
    const res=await fetch(sink,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
      headers:{'Content-Type':'application/json','Idempotency-Key':event+'-'+now},
      body:JSON.stringify({service:'bereskonten',event,state,observed_at:new Date(now).toISOString()})});
    await res.body?.cancel();
    if (!res.ok) throw Error();
    db.prepare('UPDATE signals SET value=? WHERE kind=? AND value=?')
      .run(JSON.stringify({...next,pending:false}),kind,JSON.stringify(next));
  } catch { console.error(kind,'notification_unconfirmed'); process.exitCode=2; }
}

async function main() {
  const {WATCH_ORIGIN,WATCH_WEBHOOK_URL,WATCH_DB,CRON_PROBE_SECRET}=process.env;
  const origin=destination(WATCH_ORIGIN), sink=destination(WATCH_WEBHOOK_URL);
  if (origin.pathname!=='/' || origin.search || origin.origin===sink.origin ||
      !isAbsolute(WATCH_DB) || !(CRON_PROBE_SECRET?.length>=32)) throw Error();
  process.umask(0o077);
  const db=new DatabaseSync(WATCH_DB);
  try {
    db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS signals(kind TEXT PRIMARY KEY,value TEXT NOT NULL)');
    for (const kind of ['service','cron']) await observe(db,origin,CRON_PROBE_SECRET,sink,kind);
  } finally { db.close(); }
}
main().catch(()=>{console.error('watch_configuration_or_storage_unavailable');process.exitCode=2;});
