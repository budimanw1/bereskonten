// Dependency-free guard for the static Pages boundary and new UI templates.
import { readFile } from 'node:fs/promises';
import { plans } from '../apps/web/src/plan-catalog.js';
import { QRIS_PERIOD_DISCOUNTS, QRIS_UNIQUE_CODE_MIN, QRIS_UNIQUE_CODE_MAX } from '../apps/api/src/qris-payments.js';

const read = path => readFile(new URL('../'+path,import.meta.url),'utf8');
const problems = [];
const html = await read('pages/index.html');
const cards = [...html.matchAll(/<article class="plan"[^>]*>([\s\S]*?)<\/article>/g)].map(match=>match[0]);
if (cards.length !== plans.length) problems.push('Jumlah paket di landing berbeda dari katalog.');
for (const plan of plans) {
  const matches = cards.filter(card=>card.includes(`data-plan="${plan.id}"`));
  if (matches.length !== 1) { problems.push('Paket hilang atau ganda: '+plan.id); continue; }
  const required = [
    `<h3>${plan.name}</h3>`, `<strong>Rp${plan.amount.toLocaleString('id-ID')}</strong>`,
    `>${plan.accounts} akun sosial<`, `>${plan.storage} GB penyimpanan<`,
    ...Object.entries(plan.totals).map(([period,total])=>`data-m${period}="${total}"`)
  ];
  for (const label of required) if (!matches[0].includes(label)) problems.push(plan.id+' perlu '+label);
}
const periods = [...html.matchAll(/name="periode" value="(\d+)" data-discount="(\d+)"/g)];
if (periods.length !== Object.keys(QRIS_PERIOD_DISCOUNTS).length) problems.push('Jumlah periode berbeda.');
for (const [period,discount] of Object.entries(QRIS_PERIOD_DISCOUNTS)) {
  if (!periods.some(([,p,d])=>p===period && Number(d)===discount)) problems.push('Periode tidak sesuai: '+period);
}
if (!html.includes(`Rp${QRIS_UNIQUE_CODE_MIN}–Rp${QRIS_UNIQUE_CODE_MAX}`)) problems.push('Periksa rentang kode unik.');

for (const path of ['apps/web/src/legacy-views.js','apps/web/src/webhook-panel.js','packages/ui/src/auth-card.js']) {
  const source = await read(path);
  if (/#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})\b|(?:rgb|hsl)a?\(/i.test(source)) problems.push(path+' perlu token warna.');
  if (/<[^>\n]+[\s]on(?:click|submit|input|change)=/i.test(source)) problems.push(path+' memakai handler HTML inline.');
  if (/(sessionStorage|localStorage)\.setItem\(/.test(source)) problems.push(path+' tidak boleh menyimpan data akun.');
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
}
