import { queueLimit, recovered } from './hook-policy.js';
import { encryptTokenValue, isEncryptedToken } from '../../../packages/shared/src/security.js';
import { validatePublicHttpsUrl } from './http-security.js';
import { ensurePostSchema } from './calendar.js';

export const hookEvents = Object.freeze({
  'post.scheduled':'Dijadwalkan',
  'post.published':'Tayang',
  'post.partially_published':'Tayang sebagian',
  'post.failed':'Gagal',
  'post.action_required':'Perlu tindakan',
  'post.cancelled':'Dibatalkan'
});

export function approvedTarget(env, address) {
  const url = validatePublicHttpsUrl(address, 'webhook');
  // Exact operator-approved HTTPS origins only. Never follow redirects or accept IP literals.
  const origins = String(env.WEBHOOK_ALLOWED_ORIGINS || '').split(',').map(x=>x.trim());
  if (url.hash || url.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
      !origins.includes(url.origin) || /bk_[a-f0-9]{48}/i.test(decodeURIComponent(url.href))) throw new Error('blocked');
  return url.href;
}

export function canSend(env, address) {
  try {
    approvedTarget(env,address);
    const raw=String(env.TOKEN_ENCRYPTION_KEY||'').trim().replace(/\s+/g,'').replace(/-/g,'+').replace(/_/g,'/');
    return atob(raw+'='.repeat((4-raw.length%4)%4)).length===32;
  } catch { return false; }
}

export const signingContext = (owner,id) => ({context:'webhook:v1:'+owner+':'+id});

export async function ensureOutbox(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS hook_subscriptions (
      hook_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, events TEXT NOT NULL, signing_key TEXT NOT NULL,
      revision TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS hook_owner ON hook_subscriptions(user_id)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS hook_jobs (
      id TEXT PRIMARY KEY, hook_id TEXT NOT NULL, user_id TEXT NOT NULL, revision TEXT NOT NULL,
      event TEXT NOT NULL, post_id TEXT NOT NULL, occurred_at TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'queued', due INTEGER NOT NULL, claims INTEGER NOT NULL DEFAULT 0,
      lease TEXT, lease_until INTEGER)`),
    db.prepare('CREATE INDEX IF NOT EXISTS hook_operations ON hook_jobs(user_id,state,occurred_at)'),
    db.prepare('CREATE INDEX IF NOT EXISTS hook_due ON hook_jobs(state,due)'),
    db.prepare('CREATE INDEX IF NOT EXISTS hook_endpoint ON hook_jobs(hook_id,state)'),
    db.prepare('CREATE INDEX IF NOT EXISTS hook_post_owner ON hook_jobs(user_id,post_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS hook_age ON hook_jobs(occurred_at)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS hook_attempts (
      job_id TEXT NOT NULL, user_id TEXT NOT NULL, hook_id TEXT NOT NULL, event TEXT NOT NULL,
      attempt INTEGER NOT NULL, started_at TEXT NOT NULL, finished_at TEXT NOT NULL,
      http_status INTEGER, outcome TEXT NOT NULL, PRIMARY KEY(job_id,attempt))`),
    db.prepare('CREATE INDEX IF NOT EXISTS hook_recent ON hook_attempts(user_id,finished_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS hook_retention ON hook_attempts(finished_at)'),
    // Rekonfigurasi tidak lagi membatalkan semua antrean: saveEvents
    // memindahkan job queued yang event-nya masih dilanggani ke revision
    // baru dan hanya membatalkan yang event-nya dicabut. Trigger lama
    // dari versi sebelumnya dibuang di sini (migrasi definisi).
    db.prepare('DROP TRIGGER IF EXISTS hook_reconfigured'),
    db.prepare('DROP TRIGGER IF EXISTS hook_cleanup'),
    db.prepare(`CREATE TRIGGER hook_cleanup AFTER DELETE ON webhooks BEGIN
      DELETE FROM hook_subscriptions WHERE hook_id=OLD.id AND user_id=OLD.user_id;
      UPDATE hook_jobs SET state='cancelled' WHERE hook_id=OLD.id AND state IN ('queued','sending');
    END`)
  ]);
}

// Subscribe explicitly. Legacy registrations do not start sending on upgrade.
export async function saveEvents(env, owner, input) {
  const db = env.DB;
  const reject = (error,status=400)=>Response.json({error},{status});
  if (!Array.isArray(input.events) || input.events.length>Object.keys(hookEvents).length ||
      !input.events.every(e=>typeof e==='string' && Object.hasOwn(hookEvents,e)) ||
      typeof input.id!=='string' || typeof input.revision!=='string') return reject('invalid_events');
  const events = Object.keys(hookEvents).filter(key=>input.events.includes(key));
  const row = await db.prepare(`SELECT w.url,s.revision,s.signing_key FROM webhooks w
    LEFT JOIN hook_subscriptions s ON s.hook_id=w.id AND s.user_id=w.user_id
    WHERE w.id=? AND w.user_id=?`).bind(input.id,owner).first();
  if (!row) return reject('not_found',404);
  if ((row.revision || '')!==input.revision) return reject('stale',409);
  // Unsubscribe tidak menghancurkan secret: subscribe lagi bisa memakai
  // kunci yang sama tanpa memasukkan ulang.
  let key = row.signing_key || '';
  if (events.length) {
    if (!canSend(env,row.url)) return reject('target_not_approved',403);
    if (input.secret) {
      if (typeof input.secret!=='string' || !/^[a-f0-9]{64}$/.test(input.secret)) return reject('invalid_signing_key');
      try { key = await encryptTokenValue(env,input.secret,signingContext(owner,input.id)); }
      catch { return reject('signing_key_unavailable',503); }
    }
    if (!key || !isEncryptedToken(key)) return reject('signing_key_required');
    await ensurePostSchema(env);
    // CSV imports insert scheduled posts directly. Other paths transition from draft.
    // Definisi trigger dibuat ulang setiap aktivasi (dalam satu batch
    // atomik) supaya database lama tidak mempertahankan definisi usang.
    // json_valid/json_type menjaga events korup tidak memblokir update
    // status post; cap queued per user mencegah banjir antrean global.
    const capture = (name, operation, condition) => db.prepare(`CREATE TRIGGER hook_post_${name}
      AFTER ${operation} ON posts WHEN NEW.user_id IS NOT NULL AND (${condition})
      BEGIN
        INSERT INTO hook_jobs(id,hook_id,user_id,revision,event,post_id,occurred_at,due)
        SELECT lower(hex(randomblob(16))),s.hook_id,s.user_id,s.revision,'post.'||NEW.status,NEW.id,
               strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(strftime('%s','now') AS INTEGER)*1000
          FROM hook_subscriptions s
         WHERE s.user_id=NEW.user_id AND s.signing_key!=''
           AND json_valid(s.events) AND json_type(s.events)='array'
           AND EXISTS (SELECT 1 FROM json_each(s.events) WHERE value='post.'||NEW.status)
           AND (SELECT COUNT(*) FROM hook_jobs q WHERE q.user_id=s.user_id AND q.state='queued')<${queueLimit};
      END`);
    await db.batch([
      db.prepare('DROP TRIGGER IF EXISTS hook_post_transition'),
      capture('transition','UPDATE OF status','OLD.status IS NOT NEW.status'),
      db.prepare('DROP TRIGGER IF EXISTS hook_post_created'),
      capture('created','INSERT',"NEW.status='scheduled'"),
      db.prepare('DROP TRIGGER IF EXISTS hook_post_removed'),
      db.prepare(`CREATE TRIGGER hook_post_removed AFTER DELETE ON posts BEGIN
        UPDATE hook_jobs SET state='cancelled' WHERE user_id=OLD.user_id AND post_id=OLD.id AND state IN ('queued','sending');
      END`)
    ]);
  }
  const revision = crypto.randomUUID();
  const marks = events.map(()=>'?').join(',');
  // Satu batch: upsert CAS revision, lalu pindahkan job queued yang
  // event-nya masih dilanggani ke revision baru dan batalkan sisanya.
  // Kedua update job bersyarat revision baru benar-benar tersimpan,
  // jadi penyimpanan yang kalah balapan (stale) tidak menyentuh antrean.
  const results = await db.batch([
    db.prepare(`INSERT INTO hook_subscriptions(hook_id,user_id,events,signing_key,revision,updated_at)
      SELECT id,user_id,?,?,?,? FROM webhooks WHERE id=? AND user_id=? AND url=?
      ON CONFLICT(hook_id) DO UPDATE SET events=excluded.events,signing_key=excluded.signing_key,
        revision=excluded.revision,updated_at=excluded.updated_at
      WHERE hook_subscriptions.user_id=excluded.user_id AND hook_subscriptions.revision=?`)
      .bind(JSON.stringify(events),key,revision,new Date().toISOString(),input.id,owner,row.url,input.revision),
    db.prepare(`UPDATE hook_jobs SET state='cancelled',lease=NULL,lease_until=NULL
      WHERE hook_id=? AND user_id=? AND state IN ('queued','sending') AND ${recovered}
        AND EXISTS (SELECT 1 FROM hook_subscriptions s WHERE s.hook_id=? AND s.revision=?)`)
      .bind(input.id,owner,input.id,revision),
    db.prepare(`UPDATE hook_jobs SET revision=?
      WHERE hook_id=? AND user_id=? AND state='queued' ${events.length?`AND event IN (${marks})`:'AND 0'}
        AND EXISTS (SELECT 1 FROM hook_subscriptions s WHERE s.hook_id=? AND s.revision=?)`)
      .bind(revision,input.id,owner,...events,input.id,revision),
    db.prepare(`UPDATE hook_jobs SET state='cancelled'
      WHERE hook_id=? AND user_id=? AND state='queued' ${events.length?`AND event NOT IN (${marks})`:''}
        AND EXISTS (SELECT 1 FROM hook_subscriptions s WHERE s.hook_id=? AND s.revision=?)`)
      .bind(input.id,owner,...events,input.id,revision)
  ]);
  if (results[0].meta?.changes!==1) return reject('stale',409);
  return Response.json({ok:true,events,revision});
}

export async function deliveryHistory(db,owner) {
  const result = await db.prepare(`SELECT a.job_id,a.hook_id,a.event,a.attempt,a.started_at,a.finished_at,
    a.http_status,a.outcome,j.state,j.claims,j.due FROM hook_attempts a LEFT JOIN hook_jobs j
      ON j.id=a.job_id AND j.user_id=a.user_id
    WHERE a.user_id=? ORDER BY a.finished_at DESC,a.job_id,a.attempt DESC LIMIT 50`).bind(owner).all();
  return result.results;
}
