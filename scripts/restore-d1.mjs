#!/usr/bin/env node
// Restore D1 BeresKonten dari file hasil scripts/backup-d1.mjs, lewat
// `wrangler d1 execute <database> --file=<backup.sql>` (import SQL).
//
// PERINGATAN: import menjalankan seluruh SQL di file ke database tujuan.
// File export memuat CREATE TABLE + INSERT, jadi tujuan yang sehat adalah
// database BARU/kosong (mis. bereskonten-db-restore) yang lalu diverifikasi
// sebelum dipakai menggantikan produksi. Mengimpor ke database yang sudah
// berisi tabel yang sama akan gagal/bertabrakan di tengah jalan.
//
// Guard berlapis, semuanya wajib sebelum import benar-benar berjalan:
//   1. Checksum SHA-256 file harus cocok dengan sidecar <file>.sha256
//      (atau --sha256=<hex>); tanpa checksum skrip menolak kecuali
//      --allow-missing-checksum diberikan eksplisit.
//   2. --confirm-restore=<nama-database> harus sama persis dengan --database.
//   3. Di terminal interaktif operator harus mengetik "RESTORE <database>".
//      Di non-interaktif (CI/script) wajib tambahan --non-interactive.
//   4. Untuk --remote, database tujuan di-export dulu sebagai backup
//      pra-restore (kecuali --skip-pre-backup diberikan eksplisit).
// Tanpa guard lengkap skrip hanya mencetak rencana lalu berhenti (exit 2).
// --dry-run memverifikasi checksum + mencetak rencana tanpa menjalankan
// wrangler sama sekali.
//
// Contoh:
//   node scripts/restore-d1.mjs --file=backups/d1/bereskonten-db-....sql --dry-run
//   node scripts/restore-d1.mjs --file=...sql --database=bereskonten-db-restore \
//     --remote --confirm-restore=bereskonten-db-restore
//
// Lihat docs/backend-operations.md untuk prosedur lengkap.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { chmod, mkdir, open, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_DATABASE = 'bereskonten-db';

const USAGE = `Pemakaian: node scripts/restore-d1.mjs --file=<backup.sql> [opsi]

  --file=<file>            File .sql hasil backup-d1.mjs (wajib)
  --database=<nama>        Database D1 tujuan (default: $BERESKONTEN_D1_DATABASE
                           atau "${DEFAULT_DATABASE}"). Dianjurkan database
                           baru/kosong, bukan produksi yang sedang jalan.
  --local                  Import ke database lokal wrangler dev (default)
  --remote                 Import ke database remote/produksi
  --confirm-restore=<db>   Wajib untuk import sungguhan; harus sama persis
                           dengan --database
  --non-interactive        Lewati ketik-konfirmasi (hanya untuk CI/script,
                           tetap wajib --confirm-restore)
  --sha256=<hex>           Checksum yang diharapkan (selain/peneganti sidecar)
  --allow-missing-checksum Izinkan jalan tanpa sidecar/--sha256 (tidak dianjurkan)
  --allow-database-mismatch Izinkan manifest backup berasal dari database lain
  --allow-unrecognized-sql Izinkan file yang awalnya tidak tampak seperti
                           dump SQL D1 (tetap wajib checksum cocok)
  --skip-pre-backup        Lewati export pra-restore untuk --remote (berisiko)
  --pre-backup-dir=<dir>   Folder backup pra-restore (default: backups/d1)
  --config=<file>          wrangler.toml (default: worker/wrangler.toml bila ada)
  --wrangler-bin=<b>       Binary wrangler (default: $WRANGLER_BIN atau "npx")
  --dry-run                Verifikasi checksum + cetak rencana, jangan import
  --help                   Bantuan ini
`;

function nonEmpty(arg, flag) {
  const value = arg.slice(flag.length + 1);
  if (!value.trim()) throw new Error(`${flag}= tidak boleh kosong.`);
  return value;
}

export function parseArgs(argv) {
  const opts = {
    file: null,
    database: process.env.BERESKONTEN_D1_DATABASE || DEFAULT_DATABASE,
    // Default lokal: restore ke produksi harus selalu pilihan eksplisit.
    scope: 'local',
    confirmRestore: null,
    nonInteractive: false,
    sha256: null,
    allowMissingChecksum: false,
    allowDatabaseMismatch: false,
    allowUnrecognizedSql: false,
    skipPreBackup: false,
    preBackupDir: path.join(REPO_ROOT, 'backups', 'd1'),
    config: null,
    wranglerBin: process.env.WRANGLER_BIN || 'npx',
    dryRun: false,
    help: false,
  };
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--remote') opts.scope = 'remote';
    else if (arg === '--local') opts.scope = 'local';
    else if (arg === '--non-interactive') opts.nonInteractive = true;
    else if (arg === '--allow-missing-checksum') opts.allowMissingChecksum = true;
    else if (arg === '--allow-database-mismatch') opts.allowDatabaseMismatch = true;
    else if (arg === '--allow-unrecognized-sql') opts.allowUnrecognizedSql = true;
    else if (arg === '--skip-pre-backup') opts.skipPreBackup = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg.startsWith('--file=')) opts.file = path.resolve(nonEmpty(arg, '--file'));
    else if (arg.startsWith('--database=')) opts.database = arg.slice('--database='.length);
    else if (arg.startsWith('--confirm-restore=')) opts.confirmRestore = nonEmpty(arg, '--confirm-restore');
    else if (arg.startsWith('--sha256=')) opts.sha256 = arg.slice('--sha256='.length).toLowerCase();
    else if (arg.startsWith('--pre-backup-dir=')) opts.preBackupDir = path.resolve(nonEmpty(arg, '--pre-backup-dir'));
    else if (arg.startsWith('--config=')) opts.config = path.resolve(nonEmpty(arg, '--config'));
    else if (arg.startsWith('--wrangler-bin=')) opts.wranglerBin = nonEmpty(arg, '--wrangler-bin');
    else throw new Error(`Opsi tidak dikenal: ${arg}\n\n${USAGE}`);
  }
  if (!String(opts.wranglerBin || '').trim()) throw new Error('--wrangler-bin tidak boleh kosong.');
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(opts.database)) {
    throw new Error(`Nama database tidak valid: ${opts.database}`);
  }
  if (opts.sha256 && !/^[0-9a-f]{64}$/.test(opts.sha256)) {
    throw new Error('--sha256 harus 64 karakter hex.');
  }
  if (!opts.config) {
    const fallback = path.join(REPO_ROOT, 'worker', 'wrangler.toml');
    if (existsSync(fallback)) opts.config = fallback;
  }
  return opts;
}

export function buildImportCommand(opts) {
  const args = [
    ...(opts.wranglerBin === 'npx' ? ['wrangler'] : []),
    'd1', 'execute', opts.database,
    opts.scope === 'remote' ? '--remote' : '--local',
    `--file=${opts.file}`,
    ...(opts.config ? [`--config=${opts.config}`] : []),
  ];
  return { bin: opts.wranglerBin, args };
}

function buildPreBackupCommand(opts, output) {
  const args = [
    ...(opts.wranglerBin === 'npx' ? ['wrangler'] : []),
    'd1', 'export', opts.database, '--remote',
    `--output=${output}`,
    ...(opts.config ? [`--config=${opts.config}`] : []),
  ];
  return { bin: opts.wranglerBin, args };
}

export async function sha256File(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

// Periksa awal file: dump D1 yang sah diawali PRAGMA/BEGIN/CREATE/INSERT
// dan berupa teks. Menolak file biner / halaman error HTML yang kebetulan
// punya checksum cocok, sebelum SQL-nya dijalankan ke database tujuan.
export async function inspectSqlDump(file, { headBytes = 256 * 1024 } = {}) {
  const handle = await open(file, 'r');
  try {
    const buffer = Buffer.alloc(headBytes);
    const { bytesRead } = await handle.read(buffer, 0, headBytes, 0);
    const head = buffer.subarray(0, bytesRead);
    const binary = head.includes(0);
    const text = head.toString('utf8');
    const recognized = /\b(CREATE\s+TABLE|INSERT\s+INTO|PRAGMA\s+|BEGIN\s+TRANSACTION)\b/i.test(text);
    const tables = [...text.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["'`\[]?([A-Za-z0-9_]+)/gi)]
      .map((m) => m[1]);
    return { binary, recognized, tables_in_head: [...new Set(tables)] };
  } finally {
    await handle.close();
  }
}

// Verifikasi checksum + manifest. Mengembalikan ringkasan; melempar bila
// file tidak ada/kosong, checksum tidak cocok, atau manifest menunjuk
// database lain tanpa izin eksplisit.
export async function verifyBackupFile(opts) {
  if (!opts.file) throw new Error('--file=<backup.sql> wajib diisi.\n\n' + USAGE);
  const info = await stat(opts.file).catch(() => null);
  if (!info || !info.isFile() || info.size === 0) {
    throw new Error(`File backup tidak ada atau kosong: ${opts.file}`);
  }
  const actual = await sha256File(opts.file);

  const expected = [];
  if (opts.sha256) expected.push({ source: '--sha256', value: opts.sha256 });
  const sidecar = `${opts.file}.sha256`;
  if (existsSync(sidecar)) {
    const text = await readFile(sidecar, 'utf8');
    const match = text.trim().match(/^([0-9a-fA-F]{64})(?:\s+\*?(\S+))?/);
    if (!match) throw new Error(`Sidecar checksum tidak terbaca: ${sidecar}`);
    if (match[2] && path.basename(match[2]) !== path.basename(opts.file)) {
      throw new Error(
        `Sidecar checksum untuk file lain (${match[2]}), bukan ${path.basename(opts.file)}. Restore ditolak.`);
    }
    expected.push({ source: sidecar, value: match[1].toLowerCase() });
  }
  if (!expected.length && !opts.allowMissingChecksum) {
    throw new Error(
      'Checksum tidak ditemukan (sidecar .sha256 / --sha256). '
      + 'Restore ditolak; pakai --allow-missing-checksum hanya bila sumber file benar-benar dipercaya.');
  }
  for (const item of expected) {
    if (item.value !== actual) {
      throw new Error(
        `Checksum tidak cocok menurut ${item.source}.\n  diharapkan: ${item.value}\n  file ini  : ${actual}\n`
        + 'File mungkin rusak/terpotong/tertukar. Restore ditolak.');
    }
  }

  let manifest = null;
  const manifestPath = `${opts.file}.manifest.json`;
  if (existsSync(manifestPath)) {
    try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')); } catch {
      throw new Error(`Manifest tidak terbaca: ${manifestPath}`);
    }
    if (manifest.sha256 && manifest.sha256 !== actual) {
      throw new Error('Checksum di manifest tidak cocok dengan file. Restore ditolak.');
    }
    if (manifest.file && path.basename(String(manifest.file)) !== path.basename(opts.file)) {
      throw new Error(
        `Manifest untuk file lain (${manifest.file}), bukan ${path.basename(opts.file)}. Restore ditolak.`);
    }
    if (manifest.bytes != null && Number(manifest.bytes) !== info.size) {
      throw new Error(
        `Ukuran file (${info.size} byte) tidak cocok dengan manifest (${manifest.bytes} byte). Restore ditolak.`);
    }
    if (manifest.database && manifest.database !== opts.database && !opts.allowDatabaseMismatch) {
      throw new Error(
        `Manifest berasal dari database "${manifest.database}", tujuan restore "${opts.database}". `
        + 'Bila memang disengaja (mis. restore ke database baru), tambahkan --allow-database-mismatch.');
    }
  }
  const sql = await inspectSqlDump(opts.file);
  if (sql.binary) {
    throw new Error('File backup tampak biner (mengandung byte NUL), bukan dump SQL teks. Restore ditolak.');
  }
  if (!sql.recognized && !opts.allowUnrecognizedSql) {
    throw new Error(
      'Awal file tidak tampak seperti dump SQL D1 (tidak ada PRAGMA/CREATE TABLE/INSERT). '
      + 'Restore ditolak; pakai --allow-unrecognized-sql hanya bila formatnya memang disengaja.');
  }
  return {
    bytes: info.size, sha256: actual,
    checksumSources: expected.map((e) => e.source), manifest, sql,
  };
}

async function confirmInteractively(opts, input, output) {
  const expected = `RESTORE ${opts.database}`;
  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(
      `Import akan menjalankan SQL ke database "${opts.database}" (${opts.scope}).\n`
      + `Ketik persis "${expected}" untuk melanjutkan: `);
    return answer.trim() === expected;
  } finally {
    rl.close();
  }
}

export async function runRestore(opts, {
  spawn = spawnSync,
  log = console.log,
  input = process.stdin,
  output = process.stdout,
  isTTY = Boolean(process.stdin.isTTY),
} = {}) {
  const verified = await verifyBackupFile(opts);
  const command = buildImportCommand(opts);
  const plan = {
    database: opts.database,
    scope: opts.scope,
    file: opts.file,
    bytes: verified.bytes,
    sha256: verified.sha256,
    checksum_verified: verified.checksumSources.length > 0,
    manifest_database: verified.manifest?.database || null,
    tables_in_head: verified.sql?.tables_in_head || [],
    command: [command.bin, ...command.args].join(' '),
  };

  if (opts.dryRun) {
    log(JSON.stringify({ dry_run: true, ...plan }, null, 2));
    log('Dry-run: tidak ada perintah wrangler yang dijalankan.');
    return { dryRun: true, ...plan };
  }

  if (opts.confirmRestore !== opts.database) {
    log(JSON.stringify({ ok: false, refused: true, ...plan }, null, 2));
    throw Object.assign(
      new Error(
        'Restore ditolak: tambahkan --confirm-restore=' + opts.database
        + ' (harus sama persis dengan --database) setelah memeriksa rencana di atas.'),
      { exitCode: 2 });
  }
  if (isTTY && !opts.nonInteractive) {
    if (!(await confirmInteractively(opts, input, output))) {
      throw Object.assign(new Error('Konfirmasi tidak cocok. Restore dibatalkan.'), { exitCode: 2 });
    }
  } else if (!opts.nonInteractive) {
    throw Object.assign(
      new Error('Restore non-interaktif ditolak: tambahkan --non-interactive secara eksplisit '
        + '(tetap wajib --confirm-restore).'),
      { exitCode: 2 });
  }

  if (opts.scope === 'remote' && !opts.skipPreBackup) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, 'Z');
    const uniq = Math.random().toString(36).slice(2, 8);
    const preBackup = path.join(opts.preBackupDir, `${opts.database}-pre-restore-${stamp}-${uniq}.sql`);
    await mkdir(opts.preBackupDir, { recursive: true });
    if (existsSync(preBackup)) {
      throw new Error(`File backup pra-restore sudah ada, tidak ditimpa: ${preBackup}`);
    }
    const pre = buildPreBackupCommand(opts, preBackup);
    log(`Backup pra-restore database tujuan -> ${preBackup}`);
    const preResult = spawn(pre.bin, pre.args, { stdio: 'inherit', cwd: REPO_ROOT });
    if (preResult.error || preResult.status !== 0) {
      throw new Error('Backup pra-restore gagal; restore dibatalkan demi keamanan.');
    }
    const preInfo = await stat(preBackup).catch(() => null);
    if (!preInfo || !preInfo.isFile() || preInfo.size === 0) {
      throw new Error('Backup pra-restore kosong/tidak ada; restore dibatalkan demi keamanan.');
    }
    const preSha = await sha256File(preBackup);
    await writeFile(`${preBackup}.sha256`, `${preSha}  ${path.basename(preBackup)}\n`, { mode: 0o600 });
    await writeFile(`${preBackup}.manifest.json`, `${JSON.stringify({
      format_version: 1, tool: 'wrangler d1 export (pre-restore)',
      database: opts.database, scope: opts.scope,
      created_at: new Date().toISOString(), file: path.basename(preBackup),
      bytes: preInfo.size, sha256: preSha,
    }, null, 2)}\n`, { mode: 0o600 });
    for (const file of [preBackup, `${preBackup}.sha256`, `${preBackup}.manifest.json`]) {
      await chmod(file, 0o600).catch(() => {});
    }
    plan.pre_backup = preBackup;
    log(`Backup pra-restore selesai (sha256 ${preSha}).`);
  }

  log(`Import ${opts.file} -> D1 "${opts.database}" (${opts.scope}) ...`);
  const result = spawn(command.bin, command.args, { stdio: 'inherit', cwd: REPO_ROOT });
  if (result.error) throw new Error(`Gagal menjalankan wrangler: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`wrangler d1 execute gagal (exit ${result.status ?? 'null'}`
      + `${result.signal ? `, sinyal ${result.signal}` : ''}). `
      + 'Database tujuan mungkin terisi sebagian; periksa sebelum mencoba lagi, '
      + 'dan pertimbangkan mengulang dari database kosong baru.');
  }
  log(JSON.stringify({ ok: true, ...plan }, null, 2));
  log('Verifikasi hasil restore (jumlah tabel/baris kunci + login uji) sebelum '
    + 'database ini dipakai menggantikan produksi.');
  return { ok: true, ...plan };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  await runRestore(opts);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`restore-d1: ${err.message}`);
    process.exitCode = err.exitCode || 1;
  });
}
