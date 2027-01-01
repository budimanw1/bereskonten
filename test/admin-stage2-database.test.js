import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  ensureAdminSchema, recordAdminAudit, ADMIN_STAGE2_MIGRATION_ID,
} from '../apps/api/src/admin.js';

function makeEnv() {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _binds: [],
        bind(...args) { this._binds = args; return this; },
        async run() {
          const info = db.prepare(sql).run(...this._binds.map((v) => v ?? null));
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async first() { return db.prepare(sql).get(...this._binds.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._binds.map((v) => v ?? null)) }; },
      };
    },
    async batch(statements) {
      const out = [];
      db.exec('BEGIN');
      try { for (const st of statements) out.push(await st.run()); db.exec('COMMIT'); }
      catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
      return out;
    },
  };
  return { DB, _db: db };
}

const columns = (db, table) =>
  db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
const indexes = (db) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all().map((r) => r.name);

// Bentuk DB lama sebelum tahap 2: users tanpa status, audit tanpa
// target/before/after/reason, sudah ada data.
function seedOldDb(env) {
  env._db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, name TEXT, provider TEXT,
      plan TEXT, plan_expires_at TEXT, trial_ends_at TEXT, is_admin INTEGER DEFAULT 0,
      created_at TEXT);
    CREATE TABLE admin_audit_logs (id TEXT PRIMARY KEY, actor_user_id TEXT,
      actor_email TEXT, action TEXT NOT NULL, auth_method TEXT, detail TEXT,
      created_at TEXT NOT NULL);
    INSERT INTO users VALUES ('u1','a@example.test','A','email','pro',NULL,NULL,1,'2026-12-01T00:00:00.000Z');
    INSERT INTO users VALUES ('u2','b@example.test','B','google',NULL,NULL,'2027-01-05T00:00:00.000Z',0,'2026-12-20T00:00:00.000Z');
    INSERT INTO admin_audit_logs VALUES ('log1','u1','a@example.test','admin.summary.view','session',NULL,'2026-12-31T00:00:00.000Z');
  `);
}

test('migrasi tahap 2 di DB lama: kolom, backfill aktif, index, data lama utuh', async () => {
  const env = makeEnv();
  seedOldDb(env);
  await ensureAdminSchema(env);
  await ensureAdminSchema(env); // idempoten, tidak meledak di jalan kedua

  assert.ok(columns(env._db, 'users').includes('status'));
  assert.ok(columns(env._db, 'users').includes('disabled_at'));
  for (const col of ['target_type', 'target_id', 'before_value', 'after_value', 'reason']) {
    assert.ok(columns(env._db, 'admin_audit_logs').includes(col), col);
  }
  const users = env._db.prepare('SELECT id, status, disabled_at FROM users ORDER BY id').all();
  assert.deepEqual(users.map((u) => [u.id, u.status, u.disabled_at]),
    [['u1', 'active', null], ['u2', 'active', null]]);
  const old = env._db.prepare('SELECT * FROM admin_audit_logs WHERE id = ?').get('log1');
  assert.equal(old.action, 'admin.summary.view');
  assert.equal(old.target_id, null);
  for (const idx of ['idx_users_email_lower', 'idx_users_name_lower', 'idx_users_plan',
    'idx_users_status', 'idx_users_created_at', 'idx_users_trial_ends_at',
    'idx_admin_audit_target', 'idx_admin_audit_actor']) {
    assert.ok(indexes(env._db).includes(idx), idx);
  }
  const mig = env._db.prepare('SELECT id FROM admin_migrations WHERE id = ?')
    .get(ADMIN_STAGE2_MIGRATION_ID);
  assert.ok(mig);
});

test('audit tahap 2: target, sebelum/sesudah, alasan tercatat; secret dibuang', async () => {
  const env = makeEnv();
  seedOldDb(env);
  const row = await recordAdminAudit(env, {
    actor: { id: 'u1', email: 'A@Example.Test' },
    action: 'admin.user.disable',
    authMethod: 'session',
    targetType: 'user',
    targetId: 'u2',
    before: { status: 'active', password_hash: 'jangan-masuk', nested: { access_token: 'x' } },
    after: { status: 'disabled' },
    reason: 'spam berulang',
    now: Date.parse('2026-12-31T12:00:00.000Z'),
  });
  assert.equal(row.target_type, 'user');
  assert.equal(row.target_id, 'u2');
  assert.equal(row.reason, 'spam berulang');
  assert.deepEqual(JSON.parse(row.before_value), { status: 'active', nested: {} });
  assert.deepEqual(JSON.parse(row.after_value), { status: 'disabled' });
  const saved = env._db.prepare('SELECT * FROM admin_audit_logs WHERE id = ?').get(row.id);
  assert.equal(saved.actor_email, 'a@example.test');
  assert.equal(JSON.stringify(saved).includes('jangan-masuk'), false);
});

test('rollback tahap 2: kolom/index lepas, data inti tetap, catatan migrasi hilang', async () => {
  const env = makeEnv();
  seedOldDb(env);
  await ensureAdminSchema(env);
  env._db.prepare("UPDATE users SET status = 'disabled' WHERE id = 'u2'").run();
  const rollback = readFileSync(
    new URL('../worker/migrations/2026-12-31-admin-stage2-database.rollback.sql', import.meta.url),
    'utf8');
  env._db.exec(rollback);

  assert.equal(columns(env._db, 'users').includes('status'), false);
  assert.equal(columns(env._db, 'users').includes('disabled_at'), false);
  for (const col of ['target_type', 'target_id', 'before_value', 'after_value', 'reason']) {
    assert.equal(columns(env._db, 'admin_audit_logs').includes(col), false, col);
  }
  for (const idx of ['idx_users_email_lower', 'idx_users_status', 'idx_admin_audit_target']) {
    assert.equal(indexes(env._db).includes(idx), false, idx);
  }
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM users').get().n, 2);
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM admin_audit_logs').get().n, 1);
  assert.equal(env._db.prepare('SELECT COUNT(*) n FROM admin_migrations WHERE id = ?')
    .get(ADMIN_STAGE2_MIGRATION_ID).n, 0);
});

test('DB minimal users(id,email): migrasi tetap jalan, status bawaan aktif', async () => {
  const env = makeEnv();
  env._db.exec("CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT); INSERT INTO users VALUES ('u1','a@example.test')");
  await ensureAdminSchema(env);
  const u = env._db.prepare('SELECT status FROM users WHERE id = ?').get('u1');
  assert.equal(u.status, 'active');
});
