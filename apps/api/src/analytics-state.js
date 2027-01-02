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

export async function syncAccount(db,user,d,start,read,now = Date.now) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS insight_latest (
    subject TEXT PRIMARY KEY, run_id TEXT NOT NULL, started_at INTEGER NOT NULL,
    finished_at INTEGER, result TEXT, error_code TEXT)`).run();
  const subject = key(user,d);
  if (!start) {
    const row = await db.prepare('SELECT * FROM insight_latest WHERE subject=?').bind(subject).first();
    return {
      status:!row ? 'never_run' : row.finished_at == null ?
        (row.started_at + leaseMs <= now() ? 'interrupted' : 'running') : row.error_code ? 'failed' : 'completed',
      started_at:row ? new Date(row.started_at).toISOString() : null,
      finished_at:row?.finished_at != null ? new Date(row.finished_at).toISOString() : null,
      result:row?.result ? JSON.parse(row.result) : null, error_code:row?.error_code ?? null,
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
  if (failure) throw new AnalyticsError(failure[2],failure[1],failure[0]);
  return { status:'completed', started_at:new Date(at).toISOString(), finished_at:new Date(finished).toISOString(), result, error_code:null };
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
