-- Super admin tahap 2 (database): status akun nonaktif, audit log
-- diperluas (target, nilai sebelum/sesudah, alasan), index users.
-- Migrasi ini juga dijalankan idempoten oleh ensureAdminSchema() di
-- apps/api/src/admin.js; file ini untuk penerapan manual/audit.
-- Aman untuk data lama: kolom baru nullable/default, baris lama utuh,
-- akun lama tanpa status dianggap 'active'.
-- Rollback: 2026-12-31-admin-stage2-database.rollback.sql

ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN disabled_at TEXT;
UPDATE users SET status = 'active' WHERE status IS NULL OR status = '';

ALTER TABLE admin_audit_logs ADD COLUMN target_type TEXT;
ALTER TABLE admin_audit_logs ADD COLUMN target_id TEXT;
ALTER TABLE admin_audit_logs ADD COLUMN before_value TEXT;
ALTER TABLE admin_audit_logs ADD COLUMN after_value TEXT;
ALTER TABLE admin_audit_logs ADD COLUMN reason TEXT;

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email));
CREATE INDEX IF NOT EXISTS idx_users_name_lower ON users(lower(name));
CREATE INDEX IF NOT EXISTS idx_users_plan ON users(plan);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_trial_ends_at ON users(trial_ends_at);
CREATE INDEX IF NOT EXISTS idx_admin_audit_target
  ON admin_audit_logs(target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_actor
  ON admin_audit_logs(actor_user_id, created_at DESC);

INSERT OR IGNORE INTO admin_migrations (id, applied_at)
VALUES ('2026-12-31-super-admin-stage2-database', datetime('now'));
