import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  parseArgs as parseBackupArgs, buildExportCommand, runBackup, sha256File,
} from '../scripts/backup-d1.mjs';
import {
  parseArgs as parseRestoreArgs, buildImportCommand, verifyBackupFile,
  inspectSqlDump, runRestore,
} from '../scripts/restore-d1.mjs';

// Seluruh tes lokal: wrangler diganti fake spawn, database tujuan adalah
// file SQLite di folder temp. Tidak ada akses produksi/jaringan.

const FIXTURE_SQL = [
  'PRAGMA foreign_keys=OFF;',
  'BEGIN TRANSACTION;',
  'CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL);',
  "INSERT INTO users VALUES ('u1', 'budi@example.com');",
  "INSERT INTO users VALUES ('u2', 'o''brien@example.com');",
  'CREATE TABLE posts (id TEXT PRIMARY KEY, title TEXT);',
  "INSERT INTO posts VALUES ('p1', 'Halo; dunia');",
  'COMMIT;',
  '',
].join('\n');

async function tempDir(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'bereskonten-backup-test-'));
  t.after(async () => {
    const { rm } = await import('node:fs/promises');
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

const silent = () => {};
const argValue = (args, prefix) => args.find((a) => a.startsWith(prefix))?.slice(prefix.length);

// Fake wrangler sinkron: export menulis fixture, execute menjalankan
// SQL file ke SQLite temp yang ditunjuk pengujian.
import { writeFileSync, readFileSync } from 'node:fs';
function fakeWranglerSync(opts = {}) {
  const { exportSql = FIXTURE_SQL, exportStatus = 0, importDbPath = null, calls = [] } = opts;
  return (bin, args) => {
    calls.push([bin, ...args]);
    if (args.includes('export')) {
      const out = argValue(args, '--output=');
      writeFileSync(out, exportStatus === 0 ? exportSql : 'SETENGAH');
      return { status: exportStatus };
    }
    if (args.includes('execute')) {
      const sql = readFileSync(argValue(args, '--file='), 'utf8');
      const db = new DatabaseSync(importDbPath);
      try { db.exec(sql); } finally { db.close(); }
      return { status: 0 };
    }
    return { status: 1 };
  };
}

async function makeBackup(t, { database = 'bereskonten-db' } = {}) {
  const dir = await tempDir(t);
  const output = path.join(dir, `${database}-20261231T000000Z.sql`);
  const opts = parseBackupArgs([
    `--database=${database}`, `--output=${output}`, '--local', '--wrangler-bin=wrangler',
  ]);
  const calls = [];
  const result = await runBackup(opts, { spawn: fakeWranglerSync({ calls }), log: silent });
  return { dir, output, result, calls };
}

// ------------------------------------------------------------------ backup

test('parseArgs backup: default remote, validasi nama & nilai kosong', () => {
  const opts = parseBackupArgs([]);
  assert.equal(opts.scope, 'remote');
  assert.equal(opts.database, 'bereskonten-db');
  assert.ok(opts.output.endsWith('.sql'));
  assert.throws(() => parseBackupArgs(['--database=jahat;rm']), /tidak valid/);
  assert.throws(() => parseBackupArgs(['--output=']), /tidak boleh kosong/);
  assert.throws(() => parseBackupArgs(['--output=/tmp/bukan-sql.txt']), /berakhiran .sql/);
  assert.throws(() => parseBackupArgs(['--wrangler-bin=']), /tidak boleh kosong/);
  assert.throws(() => parseBackupArgs(['--aneh']), /tidak dikenal/);
});

test('buildExportCommand tanpa shell, scope eksplisit', () => {
  const opts = parseBackupArgs(['--local', '--output=/tmp/x.sql', '--wrangler-bin=wrangler']);
  const cmd = buildExportCommand(opts);
  assert.equal(cmd.bin, 'wrangler');
  assert.deepEqual(cmd.args.slice(0, 4), ['d1', 'export', 'bereskonten-db', '--local']);
});

test('backup lokal: file + sidecar + manifest, izin 0600, checksum cocok', async (t) => {
  const { output, result } = await makeBackup(t);
  assert.equal(result.ok, true);
  assert.equal(result.format_version, 1);
  assert.equal(await readFile(output, 'utf8'), FIXTURE_SQL);
  assert.equal(result.sha256, await sha256File(output));
  const sidecar = await readFile(`${output}.sha256`, 'utf8');
  assert.ok(sidecar.startsWith(`${result.sha256}  `));
  const manifest = JSON.parse(await readFile(`${output}.manifest.json`, 'utf8'));
  assert.equal(manifest.database, 'bereskonten-db');
  assert.equal(manifest.bytes, Buffer.byteLength(FIXTURE_SQL));
  if (process.platform !== 'win32') {
    for (const file of [output, `${output}.sha256`, `${output}.manifest.json`]) {
      assert.equal((await stat(file)).mode & 0o777, 0o600, file);
    }
  }
});

test('backup dry-run tidak menjalankan spawn dan tidak menulis file', async (t) => {
  const dir = await tempDir(t);
  const output = path.join(dir, 'x.sql');
  const opts = parseBackupArgs([`--output=${output}`, '--dry-run']);
  let spawned = false;
  const out = await runBackup(opts, { spawn: () => { spawned = true; return { status: 0 }; }, log: silent });
  assert.equal(out.dryRun, true);
  assert.equal(spawned, false);
  assert.equal(existsSync(output), false);
});

test('backup menolak menimpa tanpa --force; gagal export menjaga backup lama', async (t) => {
  const { output } = await makeBackup(t);
  const opts = parseBackupArgs([`--output=${output}`, '--local', '--wrangler-bin=wrangler']);
  await assert.rejects(runBackup(opts, { spawn: fakeWranglerSync(), log: silent }), /sudah ada/);

  // Dengan --force tapi export gagal: backup lama + sidecar utuh,
  // tidak ada file tmp tertinggal.
  const failing = parseBackupArgs([`--output=${output}`, '--local', '--force', '--wrangler-bin=wrangler']);
  await assert.rejects(
    runBackup(failing, { spawn: fakeWranglerSync({ exportStatus: 1 }), log: silent }),
    /export gagal/,
  );
  assert.equal(await readFile(output, 'utf8'), FIXTURE_SQL);
  const leftovers = (await readdir(path.dirname(output))).filter((f) => f.includes('.tmp-'));
  assert.deepEqual(leftovers, []);
});

test('backup export kosong ditolak dan tidak meninggalkan file', async (t) => {
  const dir = await tempDir(t);
  const output = path.join(dir, 'kosong.sql');
  const opts = parseBackupArgs([`--output=${output}`, '--local', '--wrangler-bin=wrangler']);
  await assert.rejects(
    runBackup(opts, { spawn: fakeWranglerSync({ exportSql: '' }), log: silent }),
    /kosong/,
  );
  assert.equal(existsSync(output), false);
});

// ----------------------------------------------------------------- restore

test('parseArgs restore: default lokal, validasi nilai kosong', () => {
  const opts = parseRestoreArgs(['--file=/tmp/x.sql']);
  assert.equal(opts.scope, 'local');
  assert.throws(() => parseRestoreArgs(['--file=']), /tidak boleh kosong/);
  assert.throws(() => parseRestoreArgs(['--sha256=abc']), /64 karakter hex/);
  assert.throws(() => parseRestoreArgs(['--database=jahat;rm']), /tidak valid/);
  const cmd = buildImportCommand({ ...opts, wranglerBin: 'wrangler' });
  assert.deepEqual(cmd.args.slice(0, 4), ['d1', 'execute', 'bereskonten-db', '--local']);
});

test('inspectSqlDump mengenali dump dan menolak biner', async (t) => {
  const { output, dir } = await makeBackup(t);
  const info = await inspectSqlDump(output);
  assert.equal(info.binary, false);
  assert.equal(info.recognized, true);
  assert.deepEqual(info.tables_in_head, ['users', 'posts']);

  const binPath = path.join(dir, 'biner.sql');
  await writeFile(binPath, Buffer.from([0x50, 0x00, 0x4b, 0x03]));
  assert.equal((await inspectSqlDump(binPath)).binary, true);
});

test('restore dry-run memverifikasi checksum tanpa spawn', async (t) => {
  const { output } = await makeBackup(t);
  const opts = parseRestoreArgs([`--file=${output}`, '--dry-run']);
  let spawned = false;
  const out = await runRestore(opts, {
    spawn: () => { spawned = true; return { status: 0 }; }, log: silent, isTTY: false,
  });
  assert.equal(out.dryRun, true);
  assert.equal(out.checksum_verified, true);
  assert.equal(out.manifest_database, 'bereskonten-db');
  assert.deepEqual(out.tables_in_head, ['users', 'posts']);
  assert.equal(spawned, false);
});

test('restore lokal end-to-end: SQL fixture masuk ke SQLite temp', async (t) => {
  const { output, dir } = await makeBackup(t);
  const importDbPath = path.join(dir, 'restored.sqlite');
  const opts = parseRestoreArgs([
    `--file=${output}`, '--database=bereskonten-db', '--local',
    '--confirm-restore=bereskonten-db', '--non-interactive', '--wrangler-bin=wrangler',
  ]);
  const calls = [];
  const out = await runRestore(opts, {
    spawn: fakeWranglerSync({ importDbPath, calls }), log: silent, isTTY: false,
  });
  assert.equal(out.ok, true);
  assert.equal(calls.length, 1);
  const db = new DatabaseSync(importDbPath, { readOnly: true });
  try {
    const users = db.prepare('SELECT email FROM users ORDER BY id').all().map((r) => r.email);
    assert.deepEqual(users, ['budi@example.com', "o'brien@example.com"]);
    assert.equal(db.prepare('SELECT title FROM posts').get().title, 'Halo; dunia');
  } finally { db.close(); }
});

test('restore menolak tanpa confirm / non-interaktif, spawn tidak jalan', async (t) => {
  const { output } = await makeBackup(t);
  let spawned = false;
  const spawn = () => { spawned = true; return { status: 0 }; };

  const noConfirm = parseRestoreArgs([`--file=${output}`, '--non-interactive']);
  await assert.rejects(
    runRestore(noConfirm, { spawn, log: silent, isTTY: false }),
    (e) => e.exitCode === 2 && /confirm-restore/.test(e.message),
  );

  const wrongConfirm = parseRestoreArgs([
    `--file=${output}`, '--confirm-restore=database-lain', '--non-interactive',
  ]);
  await assert.rejects(
    runRestore(wrongConfirm, { spawn, log: silent, isTTY: false }),
    (e) => e.exitCode === 2,
  );

  const noNonInteractive = parseRestoreArgs([
    `--file=${output}`, '--confirm-restore=bereskonten-db',
  ]);
  await assert.rejects(
    runRestore(noNonInteractive, { spawn, log: silent, isTTY: false }),
    (e) => e.exitCode === 2 && /non-interactive/.test(e.message),
  );
  assert.equal(spawned, false);
});

test('restore menolak file rusak: checksum, manifest, biner, bukan SQL', async (t) => {
  const { output, dir } = await makeBackup(t);

  // Isi diubah setelah backup -> checksum tidak cocok.
  await writeFile(output, `${FIXTURE_SQL}-- disusupi\n`);
  await assert.rejects(
    verifyBackupFile(parseRestoreArgs([`--file=${output}`])),
    /Checksum tidak cocok/,
  );

  // Tanpa sidecar/manifest -> ditolak kecuali eksplisit.
  const orphan = path.join(dir, 'orphan.sql');
  await writeFile(orphan, FIXTURE_SQL);
  await assert.rejects(
    verifyBackupFile(parseRestoreArgs([`--file=${orphan}`])),
    /Checksum tidak ditemukan/,
  );
  const allowed = await verifyBackupFile(parseRestoreArgs([
    `--file=${orphan}`, '--allow-missing-checksum',
  ]));
  assert.equal(allowed.checksumSources.length, 0);

  // Halaman error HTML dengan checksum yang "benar" tetap ditolak.
  const html = path.join(dir, 'error.sql');
  await writeFile(html, '<html><body>502 Bad Gateway</body></html>');
  await writeFile(`${html}.sha256`, `${await sha256File(html)}  error.sql\n`);
  await assert.rejects(
    verifyBackupFile(parseRestoreArgs([`--file=${html}`])),
    /tidak tampak seperti dump SQL/,
  );

  // Manifest ukuran tidak cocok -> ditolak walau checksum file cocok.
  const tampered = path.join(dir, 'tampered.sql');
  await writeFile(tampered, FIXTURE_SQL);
  const sha = await sha256File(tampered);
  await writeFile(`${tampered}.sha256`, `${sha}  tampered.sql\n`);
  await writeFile(`${tampered}.manifest.json`, JSON.stringify({
    database: 'bereskonten-db', file: 'tampered.sql', bytes: 999999, sha256: sha,
  }));
  await assert.rejects(
    verifyBackupFile(parseRestoreArgs([`--file=${tampered}`])),
    /tidak cocok dengan manifest/,
  );
});

test('restore ke database lain butuh --allow-database-mismatch', async (t) => {
  const { output } = await makeBackup(t);
  await assert.rejects(
    verifyBackupFile(parseRestoreArgs([`--file=${output}`, '--database=bereskonten-db-restore'])),
    /allow-database-mismatch/,
  );
  const ok = await verifyBackupFile(parseRestoreArgs([
    `--file=${output}`, '--database=bereskonten-db-restore', '--allow-database-mismatch',
  ]));
  assert.equal(ok.manifest.database, 'bereskonten-db');
});

test('restore remote: backup pra-restore dibuat dulu; kosong = batal', async (t) => {
  const { output, dir } = await makeBackup(t);
  const importDbPath = path.join(dir, 'remote-restored.sqlite');
  const preDir = path.join(dir, 'pre');
  const opts = parseRestoreArgs([
    `--file=${output}`, '--database=bereskonten-db', '--remote',
    '--confirm-restore=bereskonten-db', '--non-interactive',
    `--pre-backup-dir=${preDir}`, '--wrangler-bin=wrangler',
  ]);
  const calls = [];
  const out = await runRestore(opts, {
    spawn: fakeWranglerSync({ importDbPath, calls }), log: silent, isTTY: false,
  });
  assert.equal(out.ok, true);
  assert.ok(out.pre_backup && existsSync(out.pre_backup));
  assert.ok(existsSync(`${out.pre_backup}.sha256`));
  assert.ok(existsSync(`${out.pre_backup}.manifest.json`));
  // Urutan: export pra-restore dulu, baru execute import.
  assert.ok(calls[0].includes('export'));
  assert.ok(calls[1].includes('execute'));

  // Pra-backup kosong -> import tidak pernah dijalankan.
  const calls2 = [];
  await assert.rejects(
    runRestore(opts, {
      spawn: fakeWranglerSync({ exportSql: '', importDbPath, calls: calls2 }),
      log: silent, isTTY: false,
    }),
    /pra-restore kosong/,
  );
  assert.equal(calls2.some((c) => c.includes('execute')), false);
});
