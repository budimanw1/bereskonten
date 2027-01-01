// Run once per invocation on a separate scheduler with a private persistent volume.
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { readFileSync } from 'node:fs';
import { transition, validSnapshot } from './watch-policy.mjs';

function destination(raw) {
  const url=new URL(raw);
  if (url.protocol!=='https:' || url.username || url.password || url.hash) throw Error();
  return url;
}

function credential(name) {
  const directory=process.env.CREDENTIALS_DIRECTORY;
  if (!directory) return process.env[name];
  return readFileSync(directory+'/'+name,'utf8').replace(/\r?\n$/,'');
}

async function boundedJson(res) {
  const reader=res.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let text='',bytes=0;
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) return JSON.parse(text+decoder.decode());
      bytes+=value.byteLength;
      if (bytes>65536) throw Error();
      text+=decoder.decode(value,{stream:true});
    }
  } finally { await reader.cancel().catch(()=>{}); }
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
    const data=await boundedJson(res);
    if (!cron) return data?.service==='bereskonten' && data.ok===true?'ok':'unavailable';
    if (data?.sample!==String(stamp)) return 'unavailable';
    return data.state==='current'?'ok':['late','degraded'].includes(data.state)?data.state:'unavailable';
  } catch { return 'unavailable'; }
}

async function observe(db,origin,secret,sink,kind) {
  const now=Date.now();
  const state=await probe(origin,secret,kind,now);
  // Reserve notification before IO. Overlapping runners on this host share one slot.
  let previous=null,next=null;
  db.exec('BEGIN IMMEDIATE');
  try {
    const raw=db.prepare('SELECT value FROM signals WHERE kind=?').get(kind);
    previous=raw?JSON.parse(raw.value):null;
    if (raw && !validSnapshot(previous)) throw Error('invalid_state');
    next=transition(previous,state,now);
    if (next) db.prepare('INSERT OR REPLACE INTO signals(kind,value) VALUES (?,?)').run(kind,JSON.stringify(next));
    db.exec('COMMIT');
  } catch (e) { try{db.exec('ROLLBACK');}catch{} throw e; }
  if (!next) {
    // A stale/future sample must not look like a normal observation.
    console.error(kind,'watch_sample_not_newer');
    process.exitCode=2;
    return;
  }
  console.info(kind,state);
  if (state!=='ok' || next.active || (next.pending && !next.event)) process.exitCode=Math.max(process.exitCode||0,1);
  if (!next.event) return;
  const event='watch_'+kind+'_'+next.event;
  try {
    const res=await fetch(sink,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
      headers:{'Content-Type':'application/json','Idempotency-Key':event+'-'+(next.id||next.slot)},
      body:JSON.stringify({service:'bereskonten',event,state:next.state,observed_at:new Date(next.at||now).toISOString()})});
    await res.body?.cancel();
    if (!res.ok) throw Error();
    const ack=db.prepare(`UPDATE signals SET value=json_set(value,'$.pending',json('false'))
      WHERE kind=? AND json_extract(value,'$.pending')=1 AND json_extract(value,'$.id')=?`)
      .run(kind,next.id||String(next.slot));
    if (ack.changes!==1) throw Error();
  } catch { console.error(kind,'notification_unconfirmed'); process.exitCode=2; }
}

async function main() {
  const {WATCH_ORIGIN,WATCH_DB}=process.env;
  const WATCH_WEBHOOK_URL=credential('WATCH_WEBHOOK_URL');
  const CRON_PROBE_SECRET=credential('CRON_PROBE_SECRET');
  const origin=destination(WATCH_ORIGIN), sink=destination(WATCH_WEBHOOK_URL);
  if (origin.pathname!=='/' || origin.search || origin.hostname.replace(/\.$/,'')===sink.hostname.replace(/\.$/,'') ||
      !isAbsolute(WATCH_DB) || !(CRON_PROBE_SECRET?.trim().length>=32) || /[\r\n]/.test(CRON_PROBE_SECRET)) throw Error();
  process.umask(0o077);
  const db=new DatabaseSync(WATCH_DB);
  try {
    db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS signals(kind TEXT PRIMARY KEY,value TEXT NOT NULL)');
    for (const kind of ['service','cron']) {
      try { await observe(db,origin,CRON_PROBE_SECRET,sink,kind); }
      catch { console.error(kind,'watch_state_unavailable'); process.exitCode=2; }
    }
  } finally { db.close(); }
}
main().catch(()=>{console.error('watch_configuration_or_storage_unavailable');process.exitCode=2;});
