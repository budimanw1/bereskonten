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
import { fetchPublicHttps, validatePublicHttpsUrl } from './http-security.js';

export const LINKEDIN_MEMBER_SCOPES = 'openid profile w_member_social';
export const LINKEDIN_ORG_SCOPES = 'w_organization_social r_organization_social r_organization_admin w_organization_social_feed r_organization_social_feed';
export const LINKEDIN_TEXT_LIMIT = 3000;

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

// Status jujur: konfigurasi app, scope yang DIMINTA, dan scope yang
// tercatat diberikan (grant) dibedakan. Kuota posting tidak dibuka API
// resmi untuk app ini, jadi null — bukan angka karangan.
export async function linkedinPublishingLimit(env, destination, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId, 'LinkedIn');
  const author = destination?.chat_id || null;
  const organization = Boolean(author?.startsWith('urn:li:organization:'));
  let granted = null;
  if (destination?.connection_id || ownerUserId || destination?.user_id) {
    const row = destination?.connection_id
      ? await env.DB.prepare("SELECT scope FROM connections WHERE id=? AND platform='linkedin'").bind(destination.connection_id).first().catch(() => null)
      : await env.DB.prepare("SELECT scope FROM connections WHERE platform='linkedin' AND user_id=? ORDER BY created_at DESC LIMIT 1").bind(ownerUserId || destination.user_id).first().catch(() => null);
    granted = row ? grantList(row.scope) : null;
  }
  const required = organization ? 'w_organization_social' : 'w_member_social';
  return {
    platform: 'linkedin',
    account_id: destination?.id || null,
    author,
    kind: organization ? 'organization' : 'person',
    configured: linkedinConfigured(env),
    organization_enabled: env.LINKEDIN_ENABLE_ORG === '1' || grantList(env.LINKEDIN_SCOPES).some((x) => x.includes('organization')),
    requested_scopes: grantList(linkedinScopes(env)),
    granted_scopes: granted,
    required_scope: required,
    // Grant kosong/tidak tercatat = unknown, bukan izin.
    publishing_access: !linkedinConfigured(env) ? 'not_configured'
      : granted?.length ? (granted.includes(required) ? 'check' : 'reconnect') : 'unknown',
    text_limit: LINKEDIN_TEXT_LIMIT,
    visibility_options: organization ? ['PUBLIC'] : ['PUBLIC', 'CONNECTIONS'],
    content_types: ['text', 'image', 'multi_image', 'video', 'article', 'link'],
    quota: null,
    quota_note: 'LinkedIn tidak membuka sisa kuota posting untuk app ini lewat API resmi; batas aplikasi berlaku di sisi LinkedIn.',
    comments: organization
      ? { available: 'organization', required_scopes: ['w_organization_social_feed', 'r_organization_social_feed'], note: 'Komentar organisasi butuh Community Management API dan peran Page; penolakan LinkedIn diteruskan apa adanya.' }
      : { available: false, note: 'Komentar profil pribadi tidak diaktifkan di BeresKonten; jalur resmi yang didukung adalah komentar organisasi (Page).' },
    audience: organization
      ? { available: 'organization_statistics', note: 'Statistik follower/share Page lewat Community Management API.' }
      : { available: false, note: 'LinkedIn tidak membuka API analytics/audiens organik untuk profil pribadi.' },
  };
}

async function fetchMediaBytes(mediaUrl, { maxBytes, label }) {
  const media = await fetchPublicHttps(mediaUrl, { timeoutMs: 60000 });
  if (!media.ok) throw err(`${label} media_url tidak bisa diambil: HTTP ${media.status}`, 'invalid', 400);
  const declared = Number(media.headers.get('content-length')) || 0;
  if (declared > maxBytes) throw err(`${label} media_url melebihi ${Math.round(maxBytes / 1048576)} MB`, 'invalid', 400);
  const ctype = (media.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const chunks = []; let total = 0;
  if (media.body?.getReader) {
    const reader = media.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel().catch(() => {}); throw err(`${label} media_url melebihi ${Math.round(maxBytes / 1048576)} MB`, 'invalid', 400); }
      chunks.push(value); }
  } else { const buf = new Uint8Array(await media.arrayBuffer()); total = buf.byteLength; chunks.push(buf); }
  if (total > maxBytes) throw err(`${label} media_url melebihi ${Math.round(maxBytes / 1048576)} MB`, 'invalid', 400);
  const bytes = new Uint8Array(total); let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.byteLength; }
  return { bytes, contentType: media.headers.get('content-type') || null, ctype };
}

async function uploadLinkedinVideo(env, token, ownerUrn, mediaUrl) {
  const { bytes, ctype } = await fetchMediaBytes(mediaUrl, { maxBytes: 200 * 1024 * 1024, label: 'Video' });
  if (ctype && !ctype.startsWith('video/') && ctype !== 'application/octet-stream') {
    throw err('media_url bukan video', 'invalid', 400);
  }
  if (!bytes.byteLength) throw err('Video media_url kosong', 'invalid', 400);
  const { data } = await linkedinFetch(env, token, 'rest/videos?action=initializeUpload', {
    method: 'POST',
    body: JSON.stringify({ initializeUploadRequest: {
      owner: ownerUrn, fileSizeBytes: bytes.byteLength, uploadCaptions: false, uploadThumbnail: false,
    } }),
  });
  const videoUrn = data.value?.video;
  const instructions = data.value?.uploadInstructions || [];
  if (!videoUrn || !instructions.length) throw err('LinkedIn tidak memberi instruksi unggah video', 'failed', 502);
  const partIds = [];
  for (const ins of instructions) {
    const first = Number(ins.firstByte) || 0;
    const last = Number(ins.lastByte);
    const slice = bytes.subarray(first, Number.isFinite(last) ? last + 1 : undefined);
    const put = await fetch(ins.uploadUrl, {
      method: 'PUT',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/octet-stream' },
      body: slice,
    });
    if (!put.ok) throw err('Unggah bagian video ke LinkedIn gagal HTTP ' + put.status, 'failed', put.status);
    const etag = put.headers.get('etag') || put.headers.get('ETag');
    if (!etag) throw err('LinkedIn tidak memberi ETag bagian video; finalisasi tidak bisa dilakukan', 'failed', 502);
    partIds.push(String(etag).replace(/^"|"$/g, ''));
  }
  await linkedinFetch(env, token, 'rest/videos?action=finalizeUpload', {
    method: 'POST',
    body: JSON.stringify({ finalizeUploadRequest: {
      video: videoUrn, uploadToken: data.value?.uploadToken || '', uploadedPartIds: partIds,
    } }),
  });
  // Poll terbatas status pemrosesan; bila belum AVAILABLE, post tetap
  // dicoba hanya bila LinkedIn menyatakan siap — selain itu gagal jujur
  // agar delivery tidak mengarang keberhasilan.
  for (let i = 0; i < 10; i++) {
    const { data: status } = await linkedinFetch(env, token, 'rest/videos/' + encodeURIComponent(videoUrn));
    if (status.status === 'AVAILABLE') return videoUrn;
    if (status.status === 'PROCESSING_FAILED') throw err('Pemrosesan video LinkedIn gagal' + (status.processingFailureReason ? ': ' + status.processingFailureReason : ''), 'failed', 502);
    if (i < 9) await new Promise((r) => setTimeout(r, 2000));
  }
  throw err('Video LinkedIn masih diproses dan belum AVAILABLE; coba lagi nanti', 'failed', 502);
}

function isVideoMedia(item, options) {
  return options?.media_type === 'video' || item?.type === 'video'
    || /\.(mp4|mov|m4v)(?:\?|$)/i.test(item?.url || '');
}

// Posting teks/gambar/video/article/link ke profil/Page tujuan (chat_id = URN penulis).
// ownerUserId opsional (route API); tanpa itu token dibatasi pemilik
// destination agar destination tanpa connection_id tidak memakai token
// koneksi LinkedIn terakhir milik user lain.
export async function linkedinPost(env, destination, post, text, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId, 'LinkedIn');
  const author = destination?.chat_id;
  if (!author || !author.startsWith('urn:li:')) throw err('Tujuan LinkedIn belum sinkron (URN penulis kosong), hubungkan lalu sinkronkan dulu', 'needs_reauth', 401);
  const commentary = String(text || '');
  if (commentary.length > LINKEDIN_TEXT_LIMIT) {
    throw err(`Teks LinkedIn maksimal ${LINKEDIN_TEXT_LIMIT} karakter; pendekkan atau buat caption khusus`, 'invalid', 400);
  }
  const options = post.options || {};
  const organization = author.startsWith('urn:li:organization:');
  const visibility = String(options.visibility || 'PUBLIC').toUpperCase();
  if (!['PUBLIC', 'CONNECTIONS'].includes(visibility)) throw err('visibility LinkedIn harus PUBLIC atau CONNECTIONS', 'invalid', 400);
  if (organization && visibility !== 'PUBLIC') throw err('Post Page LinkedIn hanya visibility PUBLIC', 'invalid', 400);
  const linkRaw = options.link_url || post.link_url || post.link || null;
  const link = linkRaw ? validatePublicHttpsUrl(linkRaw, 'link_url').toString() : null;
  const media = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
  const wantsArticle = options.media_type === 'article' || options.media_type === 'link' || (link && !media.length);
  if (wantsArticle && !link) throw err('Article/link LinkedIn butuh link_url HTTPS publik', 'invalid', 400);
  if (link && media.length && options.media_type !== 'article' && options.media_type !== 'link') {
    throw err('Pilih salah satu: media atau article/link LinkedIn dalam satu post', 'invalid', 400);
  }
  if (media.length > 1 && media.some((m) => isVideoMedia(m, options))) {
    throw err('Video LinkedIn memakai satu file; multi-media hanya untuk gambar', 'invalid', 400);
  }
  const token = await linkedinToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const body = {
    author,
    commentary,
    visibility,
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };
  if (wantsArticle) {
    const article = { source: link };
    const title = String(options.title || post.title || '').trim();
    if (title) article.title = title.slice(0, 400);
    const description = String(options.description || '').trim();
    if (description) article.description = description.slice(0, 1000);
    const thumbUrl = options.cover_image_url || media[0]?.url || null;
    if (thumbUrl) article.thumbnail = await uploadLinkedinImage(env, token, author, thumbUrl);
    body.content = { article };
  } else if (media.length > 1) {
    const images = [];
    for (const item of media) {
      images.push({ id: await uploadLinkedinImage(env, token, author, item.url),
        altText: String(item.alt_text || options.alt_text || post.alt_text || post.title || '').slice(0, 4086) });
    }
    body.content = { multiImage: { images } };
  } else if (media.length === 1 && isVideoMedia(media[0], options)) {
    const videoUrn = await uploadLinkedinVideo(env, token, author, media[0].url);
    body.content = { media: { id: videoUrn,
      ...(options.title || post.title ? { title: String(options.title || post.title).slice(0, 400) } : {}),
      altText: String(media[0].alt_text || options.alt_text || post.alt_text || '').slice(0, 4086) } };
  } else if (media.length === 1) {
    const imageUrn = await uploadLinkedinImage(env, token, author, media[0].url);
    body.content = { media: { id: imageUrn, altText: String(media[0].alt_text || options.alt_text || post.alt_text || post.title || '').slice(0, 4086) } };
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
  return (data.elements || []).map((p) => normalizeLinkedinPost(p));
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


export function normalizeLinkedinPost(p) {
  const content = p?.content || null;
  const mediaId = content?.media?.id || null;
  const article = content?.article || null;
  const images = content?.multiImage?.images || null;
  return {
    id: p?.id, author: p?.author || null, text: p?.commentary || null,
    title: article?.title || content?.media?.title || null,
    description: article?.description || p?.commentary || null,
    created_at: p?.createdAt ? new Date(p.createdAt).toISOString() : null,
    lifecycle_state: p?.lifecycleState || null, visibility: p?.visibility || null,
    link: article?.source || null,
    share_url: null, // Posts API tidak mengembalikan permalink; tidak dikarang.
    media_type: mediaId ? (String(mediaId).includes(':video:') ? 'video' : 'image')
      : images ? 'multi_image' : article ? 'article' : 'text',
    media: {
      type: mediaId ? (String(mediaId).includes(':video:') ? 'video' : 'image')
        : images ? 'multi_image' : article ? 'article' : null,
      id: mediaId,
      alt_text: content?.media?.altText || null,
      images: images ? images.map((i) => ({ id: i.id || null, alt_text: i.altText || null })) : null,
      article: article ? { source: article.source || null, title: article.title || null,
        description: article.description || null, thumbnail: article.thumbnail || null } : null,
      // URN media bukan URL file; URL asli tidak dikarang.
      url: null, cover_image_url: null, original_media_available: false,
    },
    media_url: null,
    content,
  };
}

export async function linkedinPostById(env, destination, postId, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId, 'LinkedIn');
  if (!postId) throw err('post_id LinkedIn wajib diisi', 'invalid', 400);
  const token = await linkedinToken(env, destination?.connection_id, ownerUserId || destination?.user_id || null);
  const { data } = await linkedinFetch(env, token, 'rest/posts/' + encodeURIComponent(postId));
  const post = normalizeLinkedinPost(data);
  if (destination?.chat_id && post.author && post.author !== destination.chat_id) {
    throw err('Post LinkedIn ini bukan milik tujuan tersebut', 'forbidden', 403);
  }
  return post;
}

function assertOrganization(destination, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId, 'LinkedIn');
  const author = destination?.chat_id;
  if (!author?.startsWith('urn:li:organization:')) {
    throw err('Komentar/audiens organisasi LinkedIn hanya untuk tujuan Page (urn:li:organization), bukan profil pribadi', 'platform_not_supported', 422);
  }
  return author;
}

// Komentar organisasi resmi (Community Management API socialActions).
// Membaca butuh r_organization_social_feed, menulis w_organization_social_feed
// (scope lama w/r_organization_social diterima LinkedIn pada sebagian app);
// penolakan diteruskan, tidak ada jalur scraping.
export async function linkedinOrganizationComments(env, destination, postId, { limit = 25, ownerUserId } = {}) {
  const author = assertOrganization(destination, ownerUserId);
  if (!postId) throw err('post_id LinkedIn wajib diisi untuk membaca komentar', 'invalid', 400);
  const token = await linkedinToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const q = new URLSearchParams({ count: String(Math.min(Math.max(Number(limit) || 25, 1), 100)) });
  const { data } = await linkedinFetch(env, token,
    'rest/socialActions/' + encodeURIComponent(postId) + '/comments?' + q);
  return {
    platform: 'linkedin', account_id: destination.id, author, platform_post_id: postId,
    required_scopes: ['r_organization_social_feed'],
    data: (data.elements || []).map((c) => ({
      id: c.id || c['$URN'] || null,
      actor: c.actor || null,
      text: c.message?.text ?? null,
      object: c.object || postId,
      parent_comment: c.parentComment || null,
      created_at: c.created?.time ? new Date(c.created.time).toISOString() : null,
      like_count: c.likesSummary?.totalLikes ?? null,
      reply_count: c.commentsSummary?.totalFirstLevelComments ?? null,
    })),
  };
}

export async function linkedinOrganizationComment(env, destination, { postId, text, parentCommentId = null, ownerUserId } = {}) {
  const author = assertOrganization(destination, ownerUserId);
  if (!postId) throw err('post_id LinkedIn wajib diisi untuk berkomentar', 'invalid', 400);
  const message = String(text || '').trim();
  if (!message) throw err('text komentar LinkedIn wajib diisi', 'invalid', 400);
  if (message.length > LINKEDIN_TEXT_LIMIT) throw err(`Komentar LinkedIn maksimal ${LINKEDIN_TEXT_LIMIT} karakter`, 'invalid', 400);
  const token = await linkedinToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const body = { actor: author, object: postId, message: { text: message } };
  if (parentCommentId) body.parentComment = parentCommentId;
  const { data, headers } = await linkedinFetch(env, token,
    'rest/socialActions/' + encodeURIComponent(postId) + '/comments',
    { method: 'POST', body: JSON.stringify(body) });
  const id = headers.get('x-restli-id') || data.id || null;
  if (!id) throw err('LinkedIn menerima komentar tanpa id balasan', 'failed', 502);
  return { platform: 'linkedin', account_id: destination.id, author,
    platform_post_id: postId, comment_id: id, required_scopes: ['w_organization_social_feed'] };
}

// Audiens: Page = statistik follower + share resmi; profil pribadi =
// tidak tersedia (jujur), tanpa demografi karangan.
export async function linkedinAudience(env, destination, ownerUserId) {
  assertDestinationOwner(destination, ownerUserId, 'LinkedIn');
  const author = destination?.chat_id;
  if (!author) throw err('Tujuan LinkedIn belum sinkron', 'needs_reauth', 401);
  if (!author.startsWith('urn:li:organization:')) {
    return { platform: 'linkedin', account_id: destination.id, author, available: false,
      demographics_available: false, follower_count: null,
      note: 'LinkedIn tidak membuka API audiens/analytics organik untuk profil pribadi.' };
  }
  const token = await linkedinToken(env, destination.connection_id, ownerUserId || destination.user_id || null);
  const q = new URLSearchParams({ q: 'organizationalEntity', organizationalEntity: author });
  const followers = await linkedinFetch(env, token, 'rest/organizationalEntityFollowerStatistics?' + q);
  const shares = await linkedinFetch(env, token, 'rest/organizationalEntityShareStatistics?' + q)
    .catch((e) => ({ data: { elements: [] }, error: e }));
  const followerElements = followers.data.elements || [];
  const total = followerElements[0]?.totalFollowerCount
    ?? followerElements[0]?.followerCounts?.organicFollowerCount ?? null;
  return {
    platform: 'linkedin', account_id: destination.id, author, available: true,
    demographics_available: false,
    follower_count: total,
    follower_statistics: followerElements,
    share_statistics: shares.data.elements || [],
    ...(shares.error ? { share_statistics_error: shares.error.message } : {}),
    note: 'Statistik resmi Page; demografi follower tidak dibuka endpoint ini, jadi tidak dikarang.',
  };
}
