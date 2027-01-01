import { fetchInvoiceRow } from './billing-vouchers.js';
import { qrisListenerConfigured, QRIS_UNIQUE_CODE_MIN, QRIS_UNIQUE_CODE_MAX } from './qris-payments.js';

// Only a provisioned merchant image. Never construct a payment payload from listener receipts.
export function merchantConfig(env) {
  const merchant=String(env.QRIS_MERCHANT_DISPLAY_NAME || '').trim();
  const png=String(env.QRIS_MERCHANT_QR_PNG_BASE64 || '').trim();
  if (!merchant || merchant.length>120 || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(merchant) ||
      png.length<60 || png.length>32768 || !png.startsWith('iVBORw0KGgoAAAANSUhEUg')) return null;
  try {
    const bytes=atob(png);
    if (btoa(bytes)!==png || bytes.slice(-8)!=='IEND\xaeB\x60\x82') return null;
    const view=new DataView(Uint8Array.from(bytes.slice(16,24),c=>c.charCodeAt(0)).buffer);
    const w=view.getUint32(0), h=view.getUint32(4);
    if (!w || !h || w>4096 || h>4096) return null;
    return {merchant,src:'data:image/png;base64,'+png};
  } catch { return null; }
}

export function payable(row,now) {
  return row?.status==='pending' && row.currency==='IDR' && Date.parse(row.expires_at)>now &&
    Number.isSafeInteger(row.unique_code) && row.unique_code>=QRIS_UNIQUE_CODE_MIN &&
    row.unique_code<=QRIS_UNIQUE_CODE_MAX && Number.isSafeInteger(row.base_amount_idr) &&
    row.base_amount_idr>=0 && Number.isSafeInteger(row.amount_idr) && row.amount_idr>0 &&
    row.amount_idr===row.base_amount_idr+row.unique_code;
}

export async function merchantQr(env,owner,id) {
  const unavailable=status=>Response.json({error:{code:'qr_unavailable'}},{status});
  const config=merchantConfig(env);
  if (!config || !owner || !id || !qrisListenerConfigured(env)) return unavailable(404);
  try {
    const row=await fetchInvoiceRow(env,owner,id);
    if (!payable(row,Date.now())) return unavailable(404);
    return Response.json({data:{...config,id:row.id,amount_idr:row.amount_idr,expires_at:row.expires_at}},
      {headers:{'Cache-Control':'private, no-store'}});
  } catch { return unavailable(503); }
}
