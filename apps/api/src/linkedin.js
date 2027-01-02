import { grantList, requestedScopes } from './platform-permissions.js';
// Backend LinkedIn: OAuth 2.0 (OpenID Connect + Share on LinkedIn),
// posting teks/gambar ke profil, dan Page perusahaan bila Community
// Management API disetujui. Tanpa app LinkedIn Developer yang terkonfigurasi
// (LINKEDIN_CLIENT_ID/LINKEDIN_CLIENT_SECRET di secret Worker) semua alur
// berhenti dengan pesan jujur, tidak ada data contoh.
//
// Scope bawaan hanya yang self-serve: openid profile w_member_social.
// Scope organisasi (w_organization_social, r_organization_social,
// r_organization_admin) hanya diminta bila LINKEDIN_ENABLE_ORG=1, karena
// meminta scope yang belum disetujui LinkedIn menggagalkan seluruh OAuth.
//
// Token di tabel connections tersimpan terenkripsi (callback OAuth di
// index.js memakai encryptTokenValue dari packages/shared), jadi modul ini
// wajib mendekripsi sebelum memakai dan mengenkripsi ulang hasil refresh,
// sama seperti pinterest.js. Lookup tanpa connection_id dibatasi pemilik
// (ownerUserId) agar token tidak bocor antar-user; koneksi legacy tanpa
// user_id hanya untuk pemanggil tanpa pemilik (master/legacy).
import { decryptToken, encryptTokenValue } from '../../../packages/shared/src/security.js';
import { fetchPublicHttps } from './http-security.js';

export const LINKEDIN_MEMBER_SCOPES = 'openid profile w_member_social';
export const LINKEDIN_ORG_SCOPES = 'w_organization_social r_organization_social r_organization_admin';

export function linkedinScopes(env) {
  if (env.LINKEDIN_SCOPES) return requestedScopes(env.LINKEDIN_SCOPES,LINKEDIN_MEMBER_SCOPES+' '+LINKEDIN_ORG_SCOPES,' ',LINKEDIN_MEMBER_SCOPES);
  return env.LINKEDIN_ENABLE_ORG === '1'
    ? LINKEDIN_MEMBER_SCOPES + ' ' + LINKEDIN_ORG_SCOPES
    : LINKEDIN_MEMBER_SCOPES;
}
export function linkedinConfigured(env) {
  return Boolean(env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET);
}
function apiVersion(env) { return env.LINKEDIN_API_VERSION || '202611'; }
function err(message, code = 'failed', status = 502) {
  return Object.assign(new Error(message), { code, status });
}
export function linkedinAuthUrl(env, redirect, state) {
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: env.LINKEDIN_CLIENT_ID,
    redirect_uri: redirect,
    state,
    scope: linkedinScopes(env),
  });
  return 'https://www.linkedin.com/oauth/v2/authorization?' + q;
}
export async function linkedinExchangeCode(env, code, redirect) {
  const res = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: env.LINKEDIN_CLIENT_ID,
      client_secret: env.LINKEDIN_CLIENT_SECRET,
      redirect_uri: redirect,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) {
    throw err('LinkedIn menolak otorisasi. Periksa izin dan hubungkan ulang.', 'needs_reauth', 401);
  }
  return data;
}
async function linkedinFetch(env, token, path, init = {}) {
  const res = await fetch('https://api.linkedin.com/' + path, {
    ...init,
    headers: {
      authorization: 'Bearer ' + token,
      'Linkedin-Version': apiVersion(env),
      'X-Restli-Protocol-Version': '2.0.0',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw err('LinkedIn menolak permintaan. Periksa peran dan izin akun.',res.status===401 || res.status===403?'needs_reauth':'failed',res.status);
  }
  return { data, headers: res.headers };
}
export async function linkedinProfile(env, token) {
  const { data } = await linkedinFetch(env, token, 'v2/userinfo');
  if (!data.sub) throw err('Profil LinkedIn tidak memberi id anggota (scope openid/profile belum disetujui?)', 'needs_reauth', 401);
  return data;
}
async function linkedinOrganizations(env, token) {
  // Hanya berhasil dengan scope organisasi Community Management API.
  const { data } = await linkedinFetch(env, token,
    'rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&role=CONTENT_ADMIN&role=DIRECT_SPONSORED_CONTENT_POSTER&state=APPROVED&count=50');
  const orgs = [];
  for (const el of data.elements || []) {
    const urn = el.organization || el['organization~']?.id && ('urn:li:organization:' + el['organization~'].id);
    const id = String(urn || '').split(':').pop();
    if (!id) continue;
    let name = 'LinkedIn Page ' + id, vanity = null, logo = null;
    try {
      const detail = (await linkedinFetch(env, token, 'rest/organizations/' + encodeURIComponent(id))).data;
      name = detail.localizedName || detail.name?.localized?.en_US || name;
      vanity = detail.vanityName || null;
      logo = detail.logoV2?.['original~']?.elements?.[0]?.identifiers?.[0]?.identifier || null;
    } catch (e) { /* nama cadangan tetap dipakai */ }
    orgs.push({ id, urn: 'urn:li:organization:' + id, name, vanity, logo, role: el.role || null });
    if (orgs.length >= 20) break;
  }
  return orgs;
}
// Sinkronkan profil (+ Page bila scope organisasi ada) jadi destination.
// upsertDestination disuntik dari index.js agar kepemilikan/workspace sama.
export async function syncLinkedinDestinations(env, upsertDestination, opts = {}) {
  const token = opts.accessToken || await linkedinToken(env, opts.connectionId, opts.ownerUserId);
  const me = await linkedinProfile(env, token);
  const saved = [await upsertDestination(env, {
    platform: 'linkedin',
    name: me.name || 'LinkedIn',
    chat_id: 'urn:li:person:' + me.sub,
    username: null,
    metadata: {
      kind: 'person', given_name: me.given_name || null, family_name: me.family_name || null,
      picture_url: me.picture || null, locale: me.locale?.language || null,
    },
  }, opts)];
  let orgNote = null;
  let granted=opts.scope;
  if (granted==null) {
    const row=opts.connectionId
      ? await env.DB.prepare("SELECT scope FROM connections WHERE id=? AND platform='linkedin'").bind(opts.connectionId).first().catch(()=>null)
      : opts.ownerUserId ? await env.DB.prepare("SELECT scope FROM connections WHERE platform='linkedin' AND user_id=? ORDER BY created_at DESC LIMIT 1").bind(opts.ownerUserId).first().catch(()=>null) : null;
    granted=row?.scope;
  }
  if (grantList(granted).includes('w_organization_social')) {
    try {
      for (const org of await linkedinOrganizations(env, token)) {
        saved.push(await upsertDestination(env, {
          platform: 'linkedin', name: org.name, chat_id: org.urn,
          username: org.vanity, metadata: { kind: 'organization', role: org.role, picture_url: org.logo },
        }, opts));
      }
    } catch (e) { orgNote = 'Page LinkedIn belum bisa dibaca: ' + e.message; }
  }
  return { destinations: saved, profile: me, organization_note: orgNote };
}
export async function linkedinConnection(env, connectionId, ownerUserId) {
  // Token tidak bocor antar-user: tanpa connection_id eksplisit hanya
  // koneksi milik pemilik yang dipakai (sejalan pinterestConnection).
  const row = connectionId
    ? await env.DB.prepare("SELECT * FROM connections WHERE id = ? AND platform = 'linkedin'").bind(connectionId).first().catch(() => null)
    : ownerUserId
      ? await env.DB.prepare("SELECT * FROM connections WHERE platform = 'linkedin' AND user_id = ? ORDER BY created_at DESC LIMIT 1").bind(ownerUserId).first().catch(() => null)
      : null; // tanpa pemilik tidak ada fallback koneksi global
  if (row && ownerUserId && row.user_id !== ownerUserId) {
    throw err('Koneksi LinkedIn ini belum terikat akunmu. Hubungkan ulang.', 'needs_reauth', 403);
  }
  if (!row?.access_token && !row?.refresh_token) {
    throw err('LinkedIn belum terhubung. Buka /auth/linkedin/start dulu.', 'needs_reauth', 401);
  }
  return {
    ...row,
    access_token: row.access_token ? await decryptToken(env, row.access_token) : null,
    refresh_token: row.refresh_token ? await decryptToken(env, row.refresh_token) : null,
  };
}
// Destination milik user lain ditolak sebelum token/API disentuh, bila
// pemanggil memberi ownerUserId (route API). Jalur delivery terjadwal
// tidak memberi ownerUserId: kepemilikan sudah dicek saat post dibuat,
// dan token dibatasi pemilik destination di bawah.
function assertDestinationOwner(destination, ownerUserId, platformLabel) {
  if (ownerUserId && destination?.user_id && destination.user_id !== ownerUserId) {
    throw err(`Destination ${platformLabel} ini milik user lain`, 'forbidden', 403);
  }
}
export async function linkedinToken(env, connectionId, ownerUserId) {
  const row = await linkedinConnection(env, connectionId, ownerUserId);
  const exp = Number(row.expires_at) || Date.parse(row.expires_at) || 0;
  if (row.access_token && exp > Date.now() + 60000) return row.access_token;
  // Refresh token programatik hanya untuk partner yang disetujui LinkedIn;
  // tanpa itu anggota harus menghubungkan ulang (token akses ~60 hari).
  if (!row.refresh_token) throw err('Token LinkedIn kedaluwarsa, hubungkan ulang di /auth/linkedin/start', 'needs_reauth', 401);
  if (!linkedinConfigured(env)) throw err('LINKEDIN_CLIENT_ID/LINKEDIN_CLIENT_SECRET belum dikonfigurasi di Worker', 'needs_reauth', 401);
  const res = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token', refresh_token: row.refresh_token,
      client_id: env.LINKEDIN_CLIENT_ID, client_secret: env.LINKEDIN_CLIENT_SECRET,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) throw err('Perbarui akses LinkedIn melalui Akun sosial.', 'needs_reauth',401);
  await env.DB.prepare('UPDATE connections SET access_token = ?, refresh_token = ?, scope=coalesce(?,scope), expires_at = ?, updated_at = ? WHERE id = ?')
    .bind(
      await encryptTokenValue(env, data.access_token),
      await encryptTokenValue(env, data.refresh_token || row.refresh_token),
      grantList(data.scope).join(' ')||row.scope||null, Date.now() + (data.expires_in || 5184000) * 1000, new Date().toISOString(), row.id).run().catch(() => {});
  return data.access_token;
}
async function uploadLinkedinImage(env, token, ownerUrn, mediaUrl) {
  const media = await fetchPublicHttps(mediaUrl, { timeoutMs: 30000 });
  if (!media.ok) throw err('Gambar media_url tidak bisa diambil: HTTP ' + media.status, 'invalid', 400);
  const declared = Number(media.headers.get('content-length')) || 0;
  if (declared > 20 * 1024 * 1024) throw err('Gambar media_url melebihi 20 MB', 'invalid', 400);
  const ctype = (media.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (ctype && !ctype.startsWith('image/')) throw err('media_url bukan gambar', 'invalid', 400);
  const chunks = []; let total = 0;
  if (media.body?.getReader) {
    const reader = media.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break;
      total += value.byteLength;
      if (total > 20 * 1024 * 1024) { await reader.cancel().catch(()=>{}); throw err('Gambar media_url melebihi 20 MB', 'invalid', 400); }
      chunks.push(value); }
  } else { const buf = new Uint8Array(await media.arrayBuffer()); total = buf.byteLength; chunks.push(buf); }
  if (total > 20 * 1024 * 1024) throw err('Gambar media_url melebihi 20 MB', 'invalid', 400);
  const bytes = new Uint8Array(total); let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.byteLength; }
  const { data } = await linkedinFetch(env, token, 'rest/images?action=initializeUpload', {
    method: 'POST',
    body: JSON.stringify({ initializeUploadRequest: { owner: ownerUrn } }),
  });
  const uploadUrl = data.value?.uploadUrl;
  const imageUrn = data.value?.image;
  if (!uploadUrl || !imageUrn) throw err('LinkedIn tidak memberi URL unggah gambar', 'failed', 502);
  const put = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { authorization: 'Bearer ' + token, 'content-type': media.headers.get('content-type') || 'image/jpeg' },
    body: bytes,
  });
  if (!put.ok) throw err('Unggah gambar ke LinkedIn gagal HTTP ' + put.status, 'failed', put.status);
  return imageUrn;
}
// Posting teks atau satu gambar ke profil/Page tujuan (chat_id = URN penulis).
// ownerUserId opsional (route API); tanpa itu token dibatasi pemilik
// destination agar destination tanpa connection_id tidak memakai token
// koneksi LinkedIn terakhir milik user lain.
export async function linkedinPost(env, destination, post, text, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId, 'LinkedIn');
  const author = destination?.chat_id;
  if (!author || !author.startsWith('urn:li:')) throw err('Tujuan LinkedIn belum sinkron (URN penulis kosong), hubungkan lalu sinkronkan dulu', 'needs_reauth', 401);
  const token = await linkedinToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const body = {
    author,
    commentary: String(text || '').slice(0, 3000),
    visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };
  const media = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
  if (media.length > 1) {
    const images = [];
    for (const item of media) {
      images.push({ id: await uploadLinkedinImage(env, token, author, item.url),
        altText: String(item.alt_text || post.options?.alt_text || post.title || '').slice(0, 4086) });
    }
    body.content = { multiImage: { images } };
  } else if (media.length === 1) {
    const imageUrn = await uploadLinkedinImage(env, token, author, media[0].url);
    body.content = { media: { id: imageUrn, altText: String(media[0].alt_text || post.options?.alt_text || post.title || '').slice(0, 4086) } };
  }
  const { headers } = await linkedinFetch(env, token, 'rest/posts', { method: 'POST', body: JSON.stringify(body) });
  const id = headers.get('x-restli-id');
  if (!id) throw err('LinkedIn menerima postingan tanpa id balasan', 'failed', 502);
  return { provider_message_id: id };
}
// Daftar postingan penulis. Membaca postingan anggota butuh r_member_social
// (tertutup/terbatas) dan Page butuh r_organization_social; penolakan
// LinkedIn diteruskan apa adanya.
export async function linkedinPosts(env, destination, limit = 25, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId, 'LinkedIn');
  const author = destination?.chat_id;
  if (!author) throw err('Tujuan LinkedIn belum sinkron', 'needs_reauth', 401);
  const token = await linkedinToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const q = new URLSearchParams({ q: 'author', author, count: String(Math.min(limit, 100)), sortBy: 'LAST_MODIFIED' });
  const { data } = await linkedinFetch(env, token, 'rest/posts?' + q);
  return (data.elements || []).map((p) => ({
    id: p.id, author: p.author, text: p.commentary || null,
    created_at: p.createdAt ? new Date(p.createdAt).toISOString() : null,
    lifecycle_state: p.lifecycleState || null, visibility: p.visibility || null,
    content: p.content || null,
  }));
}
// Insights sejauh API resmi: statistik Page (Community Management API) atau
// ringkasan suka/komentar satu postingan. Profil pribadi tidak punya API
// analytics organik terbuka, jadi dinyatakan apa adanya.
export async function linkedinInsights(env, destination, postId, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId, 'LinkedIn');
  const author = destination?.chat_id;
  if (!author) throw err('Tujuan LinkedIn belum sinkron', 'needs_reauth', 401);
  const token = await linkedinToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  if (postId) {
    const { data } = await linkedinFetch(env, token, 'rest/socialActions/' + encodeURIComponent(postId));
    return {
      platform: 'linkedin', post_id: postId,
      likes: data.likesSummary?.totalLikes ?? null,
      comments: data.commentsSummary?.totalFirstLevelComments ?? null,
      raw: data,
    };
  }
  if (author.startsWith('urn:li:organization:')) {
    const q = new URLSearchParams({ q: 'organizationalEntity', organizationalEntity: author });
    const { data } = await linkedinFetch(env, token, 'rest/organizationalEntityShareStatistics?' + q);
    return { platform: 'linkedin', author, statistics: data.elements || [] };
  }
  return {
    platform: 'linkedin', author, available: false,
    note: 'LinkedIn tidak membuka API analytics organik untuk profil pribadi. Beri post_id untuk ringkasan suka/komentar satu postingan, atau pakai tujuan Page (butuh Community Management API) untuk statistik Page.',
  };
}
