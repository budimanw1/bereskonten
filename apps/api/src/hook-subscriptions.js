import { ensureConnectLinkSchema } from './connect-links.js';
import { ensureAccountSchema } from './accounts.js';
import { queueLimit, recovered } from './hook-policy.js';
import { encryptTokenValue, isEncryptedToken, tokenEncryptionKeyValid } from '../../../packages/shared/src/security.js';
import { validatePublicHttpsUrl } from './http-security.js';
import { ensurePostSchema } from './calendar.js';

export const hookEvents = Object.freeze({
  'account.connected':'Akun tersambung',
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
  if (url.hash || url.port || /[\\\x00-\x20]/.test(address) || url.hostname.includes('..') ||
      url.hostname.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
      !origins.includes(url.origin) || /bk_[a-f0-9]{48}/i.test(decodeURIComponent(url.href))) throw new Error('blocked');
  return url.href;
}

export function canSend(env, address) {
  try {
    approvedTarget(env,address);
    return tokenEncryptionKeyValid(env);
  } catch { return false; }
}

export const signingContext = (owner,id) => ({context:'webhook:v1:'+owner+':'+id});

export async function ensureOutbox(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS hook_registration (
      user_id TEXT NOT NULL, key_hash TEXT NOT NULL, request_hash TEXT NOT NULL, hook_id TEXT NOT NULL,
      PRIMARY KEY(user_id,key_hash))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hook_bindings (
      hook_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, profile_id TEXT, paused TEXT)`),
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
      DELETE FROM hook_registration WHERE user_id=OLD.user_id AND hook_id=OLD.id;
      DELETE FROM hook_bindings WHERE hook_id=OLD.id AND user_id=OLD.user_id;
      DELETE FROM hook_subscriptions WHERE hook_id=OLD.id AND user_id=OLD.user_id;
      UPDATE hook_jobs SET state='cancelled' WHERE hook_id=OLD.id AND state IN ('queued','sending');
    END`)
  ]);
  const cols = await db.prepare('PRAGMA table_info(hook_jobs)').all();
  if (!cols.results.some(c => c.name === 'resource_json')) {
    await db.prepare('ALTER TABLE hook_jobs ADD COLUMN resource_json TEXT').run()
      .catch(e => { if (!/duplicate column/i.test(e.message)) throw e; });
  }
}

export async function prepareCapture(env,events) {
  const db=env.DB;
  await ensurePostSchema(env);
  if (events.includes('account.connected')) {
    await ensureAccountSchema(env);
    await ensureConnectLinkSchema(env);
  }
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
        FROM hook_subscriptions s LEFT JOIN hook_bindings b ON b.hook_id=s.hook_id
       WHERE (b.profile_id IS NULL OR b.profile_id=NEW.workspace_id) AND s.user_id=NEW.user_id AND s.signing_key!=''
         AND EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(s.events) THEN s.events ELSE '[]' END)
           WHERE type='text' AND value='post.'||NEW.status)
         AND (SELECT COUNT(*) FROM hook_jobs q WHERE q.user_id=s.user_id AND q.state='queued')<${queueLimit};
    END`);
  // Emit only for a destination actually bound to an owned OAuth connection.
  // A plain metadata refresh (same connection id) is not a new connection.
  const connected = (name,operation,condition,source) => db.prepare(`CREATE TRIGGER hook_account_${name}
    AFTER ${operation} WHEN ${condition}
    BEGIN
      INSERT INTO hook_jobs(id,hook_id,user_id,revision,event,post_id,resource_json,occurred_at,due)
      SELECT lower(hex(randomblob(16))),s.hook_id,s.user_id,s.revision,'account.connected','',
        json_object('account_id',d.id,'profile_id',d.workspace_id,'platform',d.platform),
        strftime('%Y-%m-%dT%H:%M:%fZ','now'),CAST(strftime('%s','now') AS INTEGER)*1000
      FROM destinations d JOIN connections c ON c.id=d.connection_id AND c.user_id=d.user_id
      JOIN hook_subscriptions s ON s.user_id=d.user_id
      LEFT JOIN hook_bindings b ON b.hook_id=s.hook_id
      WHERE (${source}) AND length(c.access_token)>0 AND s.signing_key!=''
        AND (c.workspace_id IS NULL OR c.workspace_id=d.workspace_id)
        AND (b.profile_id IS NULL OR b.profile_id=d.workspace_id)
        AND EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(s.events) THEN s.events ELSE '[]' END)
          WHERE value='account.connected' AND type='text')
        AND (SELECT COUNT(*) FROM hook_jobs q WHERE q.user_id=s.user_id AND q.state='queued')<${queueLimit};
    END`);
  const direct = 'd.id=NEW.id AND c.connect_link_id IS NULL';
  await db.batch([
    ...(events.includes('account.connected') ? [
      db.prepare('DROP TRIGGER IF EXISTS hook_account_insert'),
      db.prepare('DROP TRIGGER IF EXISTS hook_account_reconnect'),
      db.prepare('DROP TRIGGER IF EXISTS hook_account_completed'),
      connected('insert','INSERT ON destinations','NEW.connection_id IS NOT NULL',direct),
      connected('reconnect','UPDATE OF connection_id ON destinations','OLD.connection_id IS NOT NEW.connection_id',direct),
      connected('completed','UPDATE OF status ON connect_link_attempts',
        "OLD.status='completing' AND NEW.status='completed'",
        `c.connect_link_id=NEW.connect_link_id AND c.updated_at>=NEW.created_at AND d.updated_at>=NEW.created_at
         AND EXISTS(SELECT 1 FROM connect_links l WHERE l.id=NEW.connect_link_id
            AND l.active_attempt_id=NEW.id AND l.owner_user_id=d.user_id AND l.workspace_id=d.workspace_id)`)
    ] : []),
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
    await prepareCapture(env,events);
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
