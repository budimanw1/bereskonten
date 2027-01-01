// Minute intervals aligned to the UTC cron trigger in worker/wrangler.toml.
// This registry drives BOTH invocation and overdue detection.
export const cadence=Object.freeze({
  deliveries:1,hooks:1,idempotency:60,invoices:1,tokens:1,logs:1,poll:5,alerts:5
});
export const taskNames=Object.keys(cadence);
export const minute=60000;
export const dueTasks=at=>taskNames.filter(name=>new Date(at).getUTCMinutes()%cadence[name]===0);
export const stuckAfter=name=>Math.max(15,2*cadence[name])*minute;
const initialized=new WeakMap();
async function schema(db) {
  if (!initialized.has(db)) initialized.set(db,db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cron_pulse(
      task TEXT PRIMARY KEY,started INTEGER NOT NULL,run TEXT NOT NULL,
      success INTEGER,failure INTEGER,duration INTEGER,result TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cron_running(
      run TEXT PRIMARY KEY,task TEXT NOT NULL,started INTEGER NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS running_age ON cron_running(started)')
  ]).catch(e=>{initialized.delete(db);throw e;}));
  await initialized.get(db);
}

export async function beginPulse(db,name,started=Date.now()) {
  if (!db?.batch || !Object.hasOwn(cadence,name)) return null;
  await schema(db);
  const run=crypto.randomUUID();
  const writes=[
    db.prepare(`INSERT INTO cron_pulse(task,started,run) VALUES (?,?,?)
      ON CONFLICT(task) DO UPDATE SET started=excluded.started,run=excluded.run,result=NULL
        WHERE excluded.started>=cron_pulse.started`).bind(name,started,run),
    db.prepare('INSERT INTO cron_running(run,task,started) VALUES (?,?,?)').bind(run,name,started)
  ];
  if (name==='idempotency') writes.push(db.prepare('DELETE FROM cron_running WHERE started<?').bind(started-86400000));
  await db.batch(writes);
  return {name,started,run};
}

export async function endPulse(db,token,result,now=Date.now()) {
  if (!token) return;
  const {name,started,run}=token;
  const column=result==='success'?'success':'failure';
  await db.batch([
    db.prepare(`UPDATE cron_pulse SET ${column}=max(coalesce(${column},0),?),
      result=CASE WHEN run=? THEN ? ELSE result END,
      duration=CASE WHEN run=? THEN ? ELSE duration END WHERE task=?`)
      .bind(now,run,result,run,Math.max(0,now-started),name),
    db.prepare('DELETE FROM cron_running WHERE run=?').bind(run)
  ]);
}

export function pulseState(name,row,now) {
  const interval=cadence[name]*minute;
  if (!row) return {name,minutes:cadence[name],state:'never'};
  // Allow one missed tick plus one minute of scheduling jitter.
  const overdue=now>=(Math.floor(row.started/interval)+2)*interval+minute;
  const stuck=row.oldest!=null && now-row.oldest>=stuckAfter(name);
  const lastFailed=row.failure!=null && (row.success==null || row.failure>row.success);
  const state=stuck?'stuck':overdue?'overdue':row.result||'running';
  return {name,minutes:cadence[name],state,overdue,stuck,lastFailed,started:row.started,
    success:row.success,failure:row.failure,duration:row.duration,oldest:row.oldest};
}

export async function pulses(db,now) {
  try {
    const rows=await db.prepare(`SELECT p.task,p.started,p.success,p.failure,p.duration,p.result,
      min(r.started) AS oldest FROM cron_pulse p LEFT JOIN cron_running r ON r.task=p.task GROUP BY p.task`).all();
    return taskNames.map(name=>pulseState(name,rows.results.find(r=>r.task===name),now));
  } catch { return null; }
}
