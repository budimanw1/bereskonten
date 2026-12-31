-- Rollback super admin tahap 2 (database).
-- PERINGATAN:
-- 1. Backup D1 dulu (scripts/backup-d1.mjs). Rollback membuang kolom
--    status/disabled_at users dan kolom target/before/after/reason
--    audit log beserta isinya; data lain tidak disentuh.
-- 2. Jalankan bersama rollback kode ke sebelum tahap 2. Kalau kode
--    tahap 2 masih live, ensureAdminSchema() memasang migrasi lagi
--    otomatis pada request admin berikutnya.
-- Urutan: index dulu, baru kolom (index status/target mengikat kolom).

DROP INDEX IF EXISTS idx_users_email_lower;
DROP INDEX IF EXISTS idx_users_name_lower;
DROP INDEX IF EXISTS idx_users_plan;
DROP INDEX IF EXISTS idx_users_status;
DROP INDEX IF EXISTS idx_users_created_at;
DROP INDEX IF EXISTS idx_users_trial_ends_at;
DROP INDEX IF EXISTS idx_admin_audit_target;
DROP INDEX IF EXISTS idx_admin_audit_actor;

ALTER TABLE users DROP COLUMN disabled_at;
ALTER TABLE users DROP COLUMN status;

ALTER TABLE admin_audit_logs DROP COLUMN reason;
ALTER TABLE admin_audit_logs DROP COLUMN after_value;
ALTER TABLE admin_audit_logs DROP COLUMN before_value;
ALTER TABLE admin_audit_logs DROP COLUMN target_id;
ALTER TABLE admin_audit_logs DROP COLUMN target_type;

DELETE FROM admin_migrations
WHERE id = '2026-12-31-super-admin-stage2-database';
