import { platformFailure } from './analytics-platforms.js';

export class AnalyticsError extends Error {
  constructor(message,code,status = 400) {
    super(message);
    this.name = 'AnalyticsError';
    this.code = code;
    this.status = status;
  }
}

// Scope follows the current actor, workspace and actual destination, even after a move.
const key = (user,d) => JSON.stringify([user,d.workspace_id,d.id,d.platform,d.chat_id]);
const leaseMs = 120000;

async function ensureInsightHistory(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS insight_history (
    id TEXT PRIMARY KEY, subject TEXT NOT NULL, run_id TEXT NOT NULL UNIQUE,
    captured_at INTEGER NOT NULL, result TEXT NOT NULL)`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_insight_history_subject_time ON insight_history(subject,captured_at DESC)').run();
}

function numericLeaves(value,prefix='',out={}) {
  if (!value || typeof value !== 'object') return out;
  for (const [name,item] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${name}` : name;
    if (typeof item === 'number' && Number.isFinite(item)) out[path] = item;
    else if (item && typeof item === 'object' && !Array.isArray(item)) numericLeaves(item,path,out);
  }
  return out;
}

export async function insightHistory(db,user,d,{ limit = 90 } = {}) {
  await ensureInsightHistory(db);
  const subject = key(user,d);
  const bounded = Math.min(Math.max(Number(limit) || 90,1),365);
  const { results } = await db.prepare(`SELECT captured_at,result FROM insight_history
    WHERE subject=? ORDER BY captured_at DESC LIMIT ?`).bind(subject,bounded).all();
  const snapshots = results.map(row => ({
    captured_at:new Date(row.captured_at).toISOString(), result:JSON.parse(row.result),
  })).reverse();
  const first = numericLeaves(snapshots[0]?.result);
  const last = numericLeaves(snapshots.at(-1)?.result);
  const delta = {};
  for (const [name,value] of Object.entries(last)) {
    if (typeof first[name] === 'number') delta[name] = value - first[name];
  }
  return { snapshots, delta, retention_days:400, sample_snapshots:snapshots.length };
}

export async function syncAccount(db,user,d,start,read,now = Date.now) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS insight_latest (
    subject TEXT PRIMARY KEY, run_id TEXT NOT NULL, started_at INTEGER NOT NULL,
    finished_at INTEGER, result TEXT, error_code TEXT)`).run();
  await ensureInsightHistory(db);
  const subject = key(user,d);
  if (!start) {
    const row = await db.prepare('SELECT * FROM insight_latest WHERE subject=?').bind(subject).first();
    return {
      status:!row ? 'never_run' : row.finished_at == null ?
        (row.started_at + leaseMs <= now() ? 'interrupted' : 'running') : row.error_code ? 'failed' : 'completed',
      started_at:row ? new Date(row.started_at).toISOString() : null,
      finished_at:row?.finished_at != null ? new Date(row.finished_at).toISOString() : null,
      result:row?.result ? JSON.parse(row.result) : null, error_code:row?.error_code ?? null,
      history:await insightHistory(db,user,d),
    };
  }
  const run = crypto.randomUUID();
  const at = now();
  const claimed = await db.prepare(`INSERT INTO insight_latest(subject,run_id,started_at) VALUES(?,?,?)
    ON CONFLICT(subject) DO UPDATE SET run_id=excluded.run_id,started_at=excluded.started_at,
      finished_at=NULL,result=NULL,error_code=NULL
    WHERE insight_latest.finished_at IS NOT NULL OR insight_latest.started_at<=?`)
    .bind(subject,run,at,at-leaseMs).run();
  if (claimed.meta?.changes !== 1) throw new AnalyticsError('Sinkronisasi masih berlangsung.','sync_busy',409);
  let failure = null, result = null;
  try { result = await read(d); }
  catch (error) { failure = platformFailure(error); }
  const finished = now();
  const written = await db.prepare(`UPDATE insight_latest SET finished_at=?,result=?,error_code=?
    WHERE subject=? AND run_id=? AND finished_at IS NULL`)
    .bind(finished,result ? JSON.stringify(result) : null,failure?.[1] ?? null,subject,run).run();
  if (written.meta?.changes !== 1) throw new AnalyticsError('Hasil telah digantikan proses baru.','sync_superseded',409);
  if (!failure && result) {
    await db.prepare(`INSERT OR IGNORE INTO insight_history(id,subject,run_id,captured_at,result)
      VALUES(?,?,?,?,?)`).bind(crypto.randomUUID(),subject,run,finished,JSON.stringify(result)).run();
    await db.prepare('DELETE FROM insight_history WHERE subject=? AND captured_at<?')
      .bind(subject,finished-400*86400000).run();
  }
  if (failure) throw new AnalyticsError(failure[2],failure[1],failure[0]);
  return { status:'completed', started_at:new Date(at).toISOString(), finished_at:new Date(finished).toISOString(), result, error_code:null,
    history:await insightHistory(db,user,d) };
}

// Keep IDs and local triage only. No third-party text, profile, media or token is persisted.
export async function mentionState(db,user,d,{ items,id,status }) {
  const subject = key(user,d);
  await db.prepare(`CREATE TABLE IF NOT EXISTS thread_mention_state (
    subject TEXT NOT NULL, mention_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open',
    PRIMARY KEY(subject,mention_id))`).run();
  if (id) {
    if (!['open','ignored','replied'].includes(status)) throw new AnalyticsError('Status mention tidak valid.','invalid_status');
    const updated = await db.prepare('UPDATE thread_mention_state SET status=? WHERE subject=? AND mention_id=?')
      .bind(status,subject,id).run();
    if (updated.meta?.changes !== 1) throw new AnalyticsError('Mention belum terbaca pada akun ini.','not_found',404);
    return { id,status,local_only:true };
  }
  const ids = JSON.stringify(items.map(item => String(item.id)));
  await db.prepare(`INSERT OR IGNORE INTO thread_mention_state(subject,mention_id)
    SELECT ?,value FROM json_each(?)`).bind(subject,ids).run();
  const { results } = await db.prepare(`SELECT mention_id,status FROM thread_mention_state
    WHERE subject=? AND mention_id IN (SELECT value FROM json_each(?))`).bind(subject,ids).all();
  const states = new Map(results.map(r => [r.mention_id,r.status]));
  return items.map(item => ({ ...item,status:states.get(String(item.id)) })).filter(item => !status || item.status === status);
}
