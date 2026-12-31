#!/usr/bin/env node
// Backup D1 BeresKonten lewat `wrangler d1 export` + checksum SHA-256.
//
// Contoh:
//   node scripts/backup-d1.mjs --dry-run
//   node scripts/backup-d1.mjs                       # remote, database default
//   node scripts/backup-d1.mjs --database=bereskonten-db --out-dir=backups/d1
//   node scripts/backup-d1.mjs --local               # database lokal wrangler dev
//
// Hasil: <database>-<timestamp-utc>.sql + .sql.sha256 + .sql.manifest.json
// di out-dir (default backups/d1, relatif terhadap root repo). File .sql
// berisi SELURUH data (termasuk hash token/sesi): perlakukan sebagai rahasia,
// jangan commit, simpan terenkripsi di luar repo. Lihat
// docs/backend-operations.md untuk retensi dan prosedur restore.
//
// Catatan Cloudflare: export yang berjalan memblokir request database lain,
// jadi jalankan saat trafik rendah. Export tidak mendukung virtual table.
//
// Skrip ini hanya membaca (export). Restore ada di scripts/restore-d1.mjs
// dan tidak pernah dijalankan dari sini.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { chmod, mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_DATABASE = 'bereskonten-db';

const USAGE = `Pemakaian: node scripts/backup-d1.mjs [opsi]

  --database=<nama>   Nama database D1 (default: $BERESKONTEN_D1_DATABASE
                      atau "${DEFAULT_DATABASE}")
  --out-dir=<dir>     Folder hasil (default: backups/d1 di root repo)
  --output=<file>     File .sql tujuan eksplisit (mengabaikan --out-dir)
  --remote            Export database remote/produksi (default)
  --local             Export database lokal wrangler dev
  --config=<file>     wrangler.toml (default: worker/wrangler.toml bila ada)
  --wrangler-bin=<b>  Binary wrangler (default: $WRANGLER_BIN atau "npx",
                      yang berarti menjalankan "npx wrangler ...")
  --force             Timpa file tujuan yang sudah ada
  --dry-run           Cetak rencana perintah saja, jangan menjalankan apa pun
  --help              Bantuan ini
`;

export function parseArgs(argv) {
  const opts = {
    database: process.env.BERESKONTEN_D1_DATABASE || DEFAULT_DATABASE,
    outDir: path.join(REPO_ROOT, 'backups', 'd1'),
    output: null,
    scope: 'remote',
    config: null,
    wranglerBin: process.env.WRANGLER_BIN || 'npx',
    force: false,
    dryRun: false,
    help: false,
  };
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--remote') opts.scope = 'remote';
    else if (arg === '--local') opts.scope = 'local';
    else if (arg === '--force') opts.force = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg.startsWith('--database=')) opts.database = arg.slice('--database='.length);
    else if (arg.startsWith('--out-dir=')) opts.outDir = path.resolve(arg.slice('--out-dir='.length));
    else if (arg.startsWith('--output=')) opts.output = path.resolve(arg.slice('--output='.length));
    else if (arg.startsWith('--config=')) opts.config = path.resolve(arg.slice('--config='.length));
    else if (arg.startsWith('--wrangler-bin=')) opts.wranglerBin = arg.slice('--wrangler-bin='.length);
    else throw new Error(`Opsi tidak dikenal: ${arg}\n\n${USAGE}`);
  }
  // Nama database masuk sebagai argumen CLI: batasi karakternya supaya tidak
  // bisa menyusupkan flag wrangler lain.
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(opts.database)) {
    throw new Error(`Nama database tidak valid: ${opts.database}`);
  }
  if (!opts.config) {
    const fallback = path.join(REPO_ROOT, 'worker', 'wrangler.toml');
    if (existsSync(fallback)) opts.config = fallback;
  }
  if (!opts.output) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, 'Z');
    opts.output = path.join(opts.outDir, `${opts.database}-${stamp}.sql`);
  }
  return opts;
}

export function buildExportCommand(opts) {
  const args = [
    ...(opts.wranglerBin === 'npx' ? ['wrangler'] : []),
    'd1', 'export', opts.database,
    opts.scope === 'remote' ? '--remote' : '--local',
    `--output=${opts.output}`,
    ...(opts.config ? [`--config=${opts.config}`] : []),
  ];
  return { bin: opts.wranglerBin, args };
}

export async function sha256File(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function runBackup(opts, { spawn = spawnSync, log = console.log } = {}) {
  const command = buildExportCommand(opts);
  const plan = {
    database: opts.database,
    scope: opts.scope,
    output: opts.output,
    command: [command.bin, ...command.args].join(' '),
  };
  if (opts.dryRun) {
    log(JSON.stringify({ dry_run: true, ...plan }, null, 2));
    return { dryRun: true, ...plan };
  }

  const sidecars = [`${opts.output}.sha256`, `${opts.output}.manifest.json`];
  if (!opts.force && [opts.output, ...sidecars].some((file) => existsSync(file))) {
    throw new Error(`File tujuan sudah ada (pakai --force untuk menimpa): ${opts.output}`);
  }

  await mkdir(path.dirname(opts.output), { recursive: true });
  log(`Export D1 "${opts.database}" (${opts.scope}) -> ${opts.output}`);
  log('Export yang berjalan memblokir request database lain; tunggu sampai selesai.');
  // Tanpa shell: argumen tidak diinterpretasikan ulang.
  const result = spawn(command.bin, command.args, { stdio: 'inherit', cwd: REPO_ROOT });
  if (result.error) throw new Error(`Gagal menjalankan wrangler: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`wrangler d1 export gagal (exit ${result.status}).`);

  const info = await stat(opts.output).catch(() => null);
  if (!info || info.size === 0) {
    throw new Error(`Export selesai tapi file hasil kosong/tidak ada: ${opts.output}`);
  }
  const sha256 = await sha256File(opts.output);
  const manifest = {
    tool: 'wrangler d1 export',
    database: opts.database,
    scope: opts.scope,
    created_at: new Date().toISOString(),
    file: path.basename(opts.output),
    bytes: info.size,
    sha256,
  };
  await writeFile(sidecars[0], `${sha256}  ${path.basename(opts.output)}\n`, { mode: 0o600 });
  await writeFile(sidecars[1], `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  await chmod(opts.output, 0o600).catch(() => {}); // best effort (mis. Windows)
  log(JSON.stringify({ ok: true, ...manifest, output: opts.output }, null, 2));
  log('Simpan file .sql + .sha256 + .manifest.json bersama, terenkripsi, di luar repo.');
  return { ok: true, ...manifest, output: opts.output };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  await runBackup(opts);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`backup-d1: ${err.message}`);
    process.exitCode = 1;
  });
}
