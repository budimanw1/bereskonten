// Pinterest x Shopee Affiliate: validasi dan penyusunan Pin affiliate.
// Modul ini tidak memanggil Pinterest/Shopee dan tidak membuat link affiliate;
// link harus sudah dibuat pemilik akun di Shopee Affiliate.
export const AFFILIATE_DISCLOSURE = '#affiliate — Tautan ini tautan affiliate; saya dapat menerima komisi bila pembelian terjadi melalui tautan tersebut, tanpa biaya tambahan untuk pembeli.';
const SHOPEE_HOSTS = new Set(['shopee.co.id','www.shopee.co.id','s.shopee.co.id','shope.ee','www.shopee.com','shopee.com']);
const FALSE_CLAIMS = [
  /\b(dijamin|garansi)\s+(100%|pasti|berhasil|sembuh|kurus|kaya)\b/i,
  /\b(pasti|100%)\s+(sembuh|kurus|berhasil|untung|kaya|ampuh)\b/i,
  /\b(termurah|terbaik|nomor\s*1|no\.?\s*1)\s+(se[- ]?indonesia|di indonesia|di dunia)\b/i,
  /\btanpa risiko\b/i,
  /\bhasil (pasti|instan)\b/i,
  /\bobat (segala|semua) penyakit\b/i,
];
function fail(message, code='invalid_affiliate_pin') { return Object.assign(new Error(message), {code,status:400}); }
export function validateHttpsUrl(value, field) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw fail(`${field} wajib URL https lengkap`, `invalid_${field}`); }
  if (url.protocol !== 'https:' || url.username || url.password) throw fail(`${field} wajib URL https publik tanpa kredensial`, `invalid_${field}`);
  return url;
}
export function validateShopeeAffiliateUrl(value) {
  const url = validateHttpsUrl(value, 'link_url');
  if (!SHOPEE_HOSTS.has(url.hostname.toLowerCase())) throw fail('link_url wajib tautan Shopee Indonesia atau short link Shopee (shopee.co.id, s.shopee.co.id, shope.ee)', 'invalid_shopee_link');
  if (url.pathname === '/' && !url.search) throw fail('link_url wajib mengarah ke produk/kampanye Shopee, bukan beranda', 'invalid_shopee_link');
  return url.toString();
}
export function hasAffiliateDisclosure(text) {
  return /#affiliate\b|tautan affiliate|link affiliate|komisi (bila|jika|apabila)|sponsored|berbayar/i.test(String(text || ''));
}
export function addAffiliateDisclosure(description) {
  const clean = String(description || '').trim();
  if (hasAffiliateDisclosure(clean)) return clean.slice(0,800);
  const suffix = `\n\n${AFFILIATE_DISCLOSURE}`;
  return (clean.slice(0, Math.max(0,800-suffix.length)).trimEnd() + suffix).slice(0,800);
}
export function assertNoFalseClaims(...parts) {
  const text = parts.filter(Boolean).join('\n');
  if (FALSE_CLAIMS.some((re)=>re.test(text))) throw fail('Judul/deskripsi mengandung klaim absolut yang tidak terverifikasi; tulis manfaat dan batas produk secara jujur', 'unverified_claim');
}
export function buildPinterestAffiliatePin(input={}) {
  const title = String(input.title || '').trim();
  const descriptionInput = String(input.description || input.text || '').trim();
  if (!title) throw fail('title wajib diisi', 'invalid_title');
  if (title.length > 100) throw fail('title maksimal 100 karakter untuk Pin Pinterest', 'invalid_title');
  if (!descriptionInput) throw fail('description wajib diisi', 'invalid_description');
  if (!input.destination_id) throw fail('destination_id board Pinterest wajib diisi', 'invalid_destination');
  const mediaUrl = validateHttpsUrl(input.media_url, 'media_url').toString();
  const linkUrl = validateShopeeAffiliateUrl(input.link_url || input.shopee_url || input.affiliate_url);
  const altText = String(input.alt_text || '').trim();
  if (altText.length > 500) throw fail('alt_text maksimal 500 karakter', 'invalid_alt_text');
  assertNoFalseClaims(title, descriptionInput, altText);
  const description = addAffiliateDisclosure(descriptionInput);
  let scheduledAt = null;
  if (input.scheduled_at && input.scheduled_at !== 'queue') {
    if (Number.isNaN(Date.parse(input.scheduled_at))) throw fail('scheduled_at wajib tanggal ISO atau "queue"', 'invalid_scheduled_at');
    scheduledAt = new Date(input.scheduled_at).toISOString();
  }
  return {
    title, description, text: description, media_url: mediaUrl,
    link_url: linkUrl, alt_text: altText || null,
    destination_id: String(input.destination_id),
    scheduled_at: scheduledAt, queue: input.queue === true || input.scheduled_at === 'queue',
    affiliate: { platform:'shopee', disclosure_added: !hasAffiliateDisclosure(descriptionInput), link_host: new URL(linkUrl).hostname },
  };
}
export async function ensurePinterestPostColumns(env) {
  for (const [column, definition] of [['title','TEXT'],['link_url','TEXT'],['alt_text','TEXT']]) {
    const cols = await env.DB.prepare('PRAGMA table_info(posts)').all().catch(()=>({results:[]}));
    if (!(cols.results||[]).some((c)=>c.name===column)) {
      await env.DB.prepare(`ALTER TABLE posts ADD COLUMN ${column} ${definition}`).run().catch(()=>{});
    }
  }
}
