import { fetchInvoiceRow, ensureBillingVoucherSchema, VOUCHER_MIN_PAYABLE_BASE_IDR } from './billing-vouchers.js';
import { qrisListenerConfigured, QRIS_UNIQUE_CODE_MIN, QRIS_UNIQUE_CODE_MAX } from './qris-payments.js';

// Only a provisioned merchant image. Never construct a payment payload from listener receipts.
// Format PNG divalidasi penuh (chunk + CRC + IHDR/IDAT/IEND), tetapi isi QR
// tetap tanggung jawab verifikasi operator saat provisioning: aplikasi
// tidak mengklaim gambar ini pasti milik merchant listener.
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(bytes, start, end) {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const BIT_DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };

export function validPngBase64(png) {
  if (typeof png !== 'string' || png.length < 60 || png.length > 32768) return false;
  let bin;
  try { bin = atob(png); } catch { return false; }
  if (btoa(bin) !== png) return false;
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || signature.some((b, i) => bytes[i] !== b)) return false;
  const view = new DataView(bytes.buffer);
  let offset = 8, seenIhdr = false, seenIdat = false, seenIend = false;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) return false;
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
    if (!/^[A-Za-z]{4}$/.test(type) || offset + 12 + length > bytes.length) return false;
    if (crc32(bytes, offset + 4, offset + 8 + length) !== view.getUint32(offset + 8 + length)) return false;
    if (!seenIhdr && type !== 'IHDR') return false;
    if (type === 'IHDR') {
      if (seenIhdr || length !== 13) return false;
      const w = view.getUint32(offset + 8), h = view.getUint32(offset + 12);
      const depth = bytes[offset + 16], colour = bytes[offset + 17];
      if (!w || !h || w > 4096 || h > 4096) return false;
      if (!BIT_DEPTHS[colour]?.includes(depth)) return false;
      if (bytes[offset + 18] !== 0 || bytes[offset + 19] !== 0 || bytes[offset + 20] > 1) return false;
      seenIhdr = true;
    } else if (type === 'IDAT') {
      if (!seenIhdr || seenIend) return false;
      seenIdat = true;
    } else if (type === 'IEND') {
      if (!seenIdat || length !== 0 || offset + 12 !== bytes.length) return false;
      seenIend = true;
    }
    offset += 12 + length;
  }
  return seenIhdr && seenIdat && seenIend;
}

export function merchantConfig(env) {
  const merchant = String(env.QRIS_MERCHANT_DISPLAY_NAME || '').trim();
  const png = String(env.QRIS_MERCHANT_QR_PNG_BASE64 || '').trim();
  if (!merchant || merchant.length > 120 ||
      /[\x00-\x1f\x7f\u200e\u200f\u2028\u2029\u202a-\u202e\u2060\u2066-\u2069\ufeff]/.test(merchant) ||
      !validPngBase64(png)) return null;
  return { merchant, src: 'data:image/png;base64,' + png };
}

export function payable(row, now) {
  const expires = Date.parse(row?.expires_at);
  return row?.status === 'pending' && row.currency === 'IDR' && expires > now &&
    expires <= now + 7 * 86400000 &&
    Number.isSafeInteger(row.unique_code) && row.unique_code >= QRIS_UNIQUE_CODE_MIN &&
    row.unique_code <= QRIS_UNIQUE_CODE_MAX && Number.isSafeInteger(row.base_amount_idr) &&
    row.base_amount_idr >= VOUCHER_MIN_PAYABLE_BASE_IDR &&
    Number.isSafeInteger(row.amount_idr) && row.amount_idr > 0 &&
    row.amount_idr === row.base_amount_idr + row.unique_code;
}

export async function merchantQr(env, owner, id) {
  const unavailable = (status) => Response.json(
    { error: { code: 'qr_unavailable' } },
    { status, headers: { 'Cache-Control': 'private, no-store' } });
  const config = merchantConfig(env);
  if (!config || !owner || !id || !qrisListenerConfigured(env)) return unavailable(404);
  try {
    await ensureBillingVoucherSchema(env);
    const row = await fetchInvoiceRow(env, owner, id);
    if (!payable(row, Date.now())) return unavailable(404);
    return Response.json({ data: { ...config, id: row.id, amount_idr: row.amount_idr, expires_at: row.expires_at } },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch { return unavailable(503); }
}
