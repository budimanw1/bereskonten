// Backend Telegram Bot API resmi. Connect memakai bot token milik pengguna
// sendiri (dibuat lewat BotFather): token membuktikan kepemilikan bot,
// getChat memvalidasi channel/group, getChatMember memvalidasi izin bot.
// Token disimpan terenkripsi di tabel connections dan tidak pernah
// dikembalikan ke UI/API/log. Bot operator global (TELEGRAM_BOT_TOKEN)
// hanya fallback legacy untuk destination lama tanpa connection_id;
// destination baru tidak boleh diklaim hanya karena bot operator kebetulan
// menjadi admin di channel orang lain.
//
// Bot API tidak menyediakan history channel/group umum atau view/insight
// post. History/insights di sini hanya metadata chat resmi, jumlah member,
// dan delivery lokal BeresKonten — dinyatakan apa adanya, tidak dikarang.
import { decryptToken } from '../../../packages/shared/src/security.js';
import { validatePublicHttpsUrl } from './http-security.js';

function err(message, code = 'failed', status = 502) {
  return Object.assign(new Error(message), { code, status });
}
export function telegramOperatorConfigured(env) { return Boolean(env.TELEGRAM_BOT_TOKEN); }
export function telegramStatus(env) {
  return {
    platform: 'telegram',
    configured: true,
    connect_mode: 'own_bot_token',
    operator_bot_configured: telegramOperatorConfigured(env),
    note: 'Hubungkan bot milikmu sendiri dari BotFather. Bot harus admin channel dengan hak post messages, atau anggota group yang boleh mengirim pesan. Bot operator global hanya untuk destination lama.',
  };
}
// Format token BotFather: <bot_id>:<secret>. Validasi longgar, token tidak
// pernah masuk pesan error.
export function validBotTokenFormat(token) {
  return /^\d{5,20}:[A-Za-z0-9_-]{20,}$/.test(String(token || '').trim());
}
// Terima @username, numeric id (termasuk -100... supergroup/channel), dan
// tautan t.me/<username> publik. Tautan invite privat tidak diterima.
export function normalizeTelegramChatId(value) {
  const raw = String(value || '').trim();
  if (/^-?\d+$/.test(raw)) return raw;
  const link = raw.match(/^https?:\/\/(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})\/?$/);
  if (link) return '@' + link[1];
  if (/^@[A-Za-z][A-Za-z0-9_]{3,31}$/.test(raw)) return raw;
  if (/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(raw)) return '@' + raw;
  throw err('chat_id Telegram wajib @username channel/group, id numerik, atau tautan t.me publik', 'invalid_chat_id', 422);
}
export async function telegramCall(token, method, payload = {}) {
  const res = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) {
    const desc = String(data.description || '');
    if (res.status === 429 || data.error_code === 429) {
      const retryAfter = Number(data.parameters?.retry_after) || 5;
      throw Object.assign(
        err('Telegram membatasi laju kirim (429). Coba lagi setelah ' + retryAfter + ' detik.', 'rate_limited', 429),
        { retryAfter });
    }
    if (res.status === 401 || /unauthorized/i.test(desc)) {
      throw err('Token bot Telegram tidak berlaku. Periksa token dari BotFather lalu hubungkan ulang.', 'needs_reauth', 401);
    }
    if (/chat not found/i.test(desc)) {
      throw err('Chat Telegram tidak ditemukan. Pastikan @username/id benar dan bot sudah ditambahkan ke channel/group itu.', 'chat_not_found', 422);
    }
    if (/not enough rights|chat_admin_required|need administrator|bot is not a member|bot was kicked|have no rights/i.test(desc)) {
      throw err('Bot Telegram belum punya izin di chat ini. Jadikan bot admin channel dengan hak post messages, atau anggota group yang boleh mengirim pesan.', 'needs_reauth', 403);
    }
    throw err('Telegram menolak permintaan: ' + (desc || ('HTTP ' + res.status)), 'failed', res.status || 502);
  }
  return data.result;
}
// Validasi token + chat + izin bot. Mengembalikan identitas bot, chat, dan
// status member bot. Private chat ditolak untuk destination channel/group.
export async function telegramValidateBotChat(token, chatIdInput) {
  if (!validBotTokenFormat(token)) {
    throw err('Format token bot Telegram tidak valid. Salin token persis dari BotFather.', 'invalid_bot_token', 422);
  }
  const chatId = normalizeTelegramChatId(chatIdInput);
  const bot = await telegramCall(token, 'getMe');
  const chat = await telegramCall(token, 'getChat', { chat_id: chatId });
  if (!['channel', 'group', 'supergroup'].includes(chat.type)) {
    throw err('Destination Telegram wajib channel atau group, bukan chat pribadi. Bot tidak bisa DM pengguna yang belum memulai bot.', 'invalid_chat_type', 422);
  }
  const member = await telegramCall(token, 'getChatMember', { chat_id: chat.id, user_id: bot.id });
  const status = member.status;
  if (chat.type === 'channel') {
    if (status !== 'administrator' && status !== 'creator') {
      throw err('Bot harus menjadi administrator channel dengan hak post messages sebelum channel bisa dihubungkan.', 'needs_reauth', 403);
    }
    if (status === 'administrator' && member.can_post_messages === false) {
      throw err('Bot adalah admin channel tetapi hak post messages dimatikan. Aktifkan hak itu di pengaturan admin channel.', 'needs_reauth', 403);
    }
  } else if (['left', 'kicked'].includes(status)) {
    throw err('Bot belum menjadi anggota group ini. Tambahkan bot ke group lalu coba lagi.', 'needs_reauth', 403);
  } else if (status === 'restricted' && member.can_send_messages === false) {
    throw err('Bot dibatasi mengirim pesan di group ini. Longgarkan pembatasan bot di pengaturan group.', 'needs_reauth', 403);
  }
  let memberCount = null;
  try { memberCount = await telegramCall(token, 'getChatMemberCount', { chat_id: chat.id }); } catch { memberCount = null; }
  return { bot, chat, member, memberCount };
}
export function telegramDestinationItem({ bot, chat, member, memberCount }) {
  return {
    platform: 'telegram',
    name: chat.title || ('@' + (chat.username || chat.id)),
    chat_id: String(chat.id),
    username: chat.username || null,
    metadata: {
      kind: chat.type,
      title: chat.title || null,
      description: chat.description || null,
      bot_id: bot.id, bot_username: bot.username || null,
      bot_status: member.status,
      can_post_messages: member.can_post_messages ?? null,
      can_send_messages: member.can_send_messages ?? null,
      member_count: memberCount,
      connect_mode: 'own_bot',
    },
  };
}
// Simpan/segarkan koneksi bot pengguna (token terenkripsi) dan destination.
// saveConnection + upsertDestination disuntik dari index.js.
export async function connectTelegramBot(env, { token, chatId, saveConnection, upsertDestination, opts = {} }) {
  const validated = await telegramValidateBotChat(token, chatId);
  const connection = await saveConnection(env, {
    platform: 'telegram',
    accessToken: token,
    scope: 'bot',
    expiresAt: null,
    externalId: String(validated.bot.id),
  }, opts);
  const destination = await upsertDestination(env, telegramDestinationItem(validated), {
    ...opts, connectionId: connection.id,
  });
  return { connection, destination, ...validated };
}
export async function telegramConnection(env, connectionId, ownerUserId) {
  const row = connectionId
    ? await env.DB.prepare("SELECT * FROM connections WHERE id = ? AND platform = 'telegram'").bind(connectionId).first().catch(() => null)
    : ownerUserId
      ? await env.DB.prepare("SELECT * FROM connections WHERE platform = 'telegram' AND user_id = ? ORDER BY created_at DESC LIMIT 1").bind(ownerUserId).first().catch(() => null)
      : null;
  if (row && ownerUserId && row.user_id !== ownerUserId) {
    throw err('Koneksi Telegram ini belum terikat akunmu. Hubungkan ulang.', 'needs_reauth', 403);
  }
  if (!row?.access_token) return null;
  return { ...row, access_token: await decryptToken(env, row.access_token) };
}
// Token untuk destination: koneksi bot milik destination lebih dulu; bot
// operator global hanya bila destination lama tidak punya connection_id.
export async function telegramTokenFor(env, destination, ownerUserId) {
  if (destination?.connection_id) {
    const conn = await telegramConnection(env, destination.connection_id, ownerUserId || destination.user_id || null);
    if (!conn?.access_token) throw err('Koneksi bot Telegram tidak ditemukan. Hubungkan ulang bot dari BotFather.', 'needs_reauth', 401);
    return { token: conn.access_token, mode: 'own_bot' };
  }
  if (env.TELEGRAM_BOT_TOKEN) return { token: env.TELEGRAM_BOT_TOKEN, mode: 'operator_legacy' };
  throw err('Telegram belum terhubung. Hubungkan bot milikmu dari BotFather (channel/group), atau pasang TELEGRAM_BOT_TOKEN untuk destination lama.', 'needs_reauth', 401);
}
function mediaKind(item) {
  const type = String(item.type || '').toLowerCase();
  const url = item.url || '';
  if (type === 'video' || /\.(mp4|mov|webm)(?:\?|$)/i.test(url)) return 'video';
  if (type === 'photo' || type === 'image' || /\.(jpe?g|png|webp)(?:\?|$)/i.test(url)) return 'photo';
  if (type === 'animation' || /\.gif(?:\?|$)/i.test(url)) return 'animation';
  if (type === 'audio' || /\.(mp3|m4a|ogg|wav)(?:\?|$)/i.test(url)) return 'audio';
  return 'document';
}
function commonOptions(options, chatId) {
  const out = { chat_id: chatId };
  if (options.parse_mode) out.parse_mode = options.parse_mode;
  if (options.disable_notification) out.disable_notification = true;
  if (options.protect_content) out.protect_content = true;
  if (options.message_thread_id) out.message_thread_id = options.message_thread_id;
  if (options.reply_to_id) out.reply_parameters = { message_id: Number(options.reply_to_id) };
  return out;
}
// Kirim teks/foto/video/dokumen/album. Caption >1024 tidak dipotong diam-
// diam: ditolak jujur agar pengguna memendekkan atau memisah teks.
export async function telegramPost(env, destination, post, text, ownerUserId) {
  if (ownerUserId && destination?.user_id && destination.user_id !== ownerUserId) {
    throw err('Destination Telegram ini milik user lain', 'forbidden', 403);
  }
  if (!destination?.chat_id) throw err('Tujuan Telegram belum punya chat_id channel/group', 'needs_reauth', 401);
  const { token, mode } = await telegramTokenFor(env, destination, ownerUserId);
  const options = post.options || {};
  const chatId = /^-?\d+$/.test(String(destination.chat_id)) ? Number(destination.chat_id) : destination.chat_id;
  const media = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
  const body = String(text || '');
  const base = commonOptions(options, chatId);
  let result;
  if (!media.length) {
    if (!body) throw err('Post Telegram wajib berisi teks atau media', 'invalid', 422);
    if (body.length > 4096) throw err('Teks Telegram maksimal 4096 karakter', 'invalid', 422);
    result = await telegramCall(token, 'sendMessage', {
      ...base, text: body,
      link_preview_options: { is_disabled: false },
    });
    return { provider_message_id: String(result.message_id), connect_mode: mode };
  }
  if (body.length > 1024) {
    throw err('Caption media Telegram maksimal 1024 karakter; teks saat ini ' + body.length + ' karakter. Pendekkan caption atau kirim teks terpisah tanpa media.', 'invalid', 422);
  }
  if (media.length > 10) throw err('Album Telegram maksimal 10 media per post', 'invalid', 422);
  // URL media tetap divalidasi publik/https sebelum diserahkan ke Telegram.
  for (const item of media) validatePublicHttpsUrl(item.url, 'media_url');
  if (media.length === 1) {
    const kind = mediaKind(media[0]);
    const method = { photo: 'sendPhoto', video: 'sendVideo', animation: 'sendAnimation', audio: 'sendAudio', document: 'sendDocument' }[kind];
    const field = { photo: 'photo', video: 'video', animation: 'animation', audio: 'audio', document: 'document' }[kind];
    result = await telegramCall(token, method, { ...base, [field]: media[0].url, caption: body || undefined });
    return { provider_message_id: String(result.message_id), connect_mode: mode };
  }
  const kinds = media.map(mediaKind);
  const albumKinds = new Set(kinds);
  if ([...albumKinds].some((k) => !['photo', 'video'].includes(k)) && albumKinds.size > 1) {
    throw err('Album Telegram hanya boleh campuran foto/video; dokumen/audio harus sejenis dalam satu album', 'invalid', 422);
  }
  const group = media.map((item, i) => ({
    type: mediaKind(item) === 'document' ? 'document' : mediaKind(item) === 'audio' ? 'audio' : mediaKind(item),
    media: item.url,
    ...(i === 0 && body ? { caption: body, ...(options.parse_mode ? { parse_mode: options.parse_mode } : {}) } : {}),
  }));
  const messages = await telegramCall(token, 'sendMediaGroup', { ...base, media: group });
  const first = Array.isArray(messages) ? messages[0] : messages;
  return {
    provider_message_id: String(first.message_id),
    provider_message_ids: (Array.isArray(messages) ? messages : [messages]).map((m) => String(m.message_id)),
    connect_mode: mode,
  };
}
export async function telegramReply(env, destination, { text, replyToId }, ownerUserId) {
  return telegramPost(env, destination,
    { media_items: [], options: { reply_to_id: replyToId } }, text, ownerUserId);
}
// Status/history/insights sejauh Bot API resmi + delivery lokal.
export async function telegramChatStatus(env, destination, ownerUserId) {
  const { token, mode } = await telegramTokenFor(env, destination, ownerUserId);
  const bot = await telegramCall(token, 'getMe');
  const chat = await telegramCall(token, 'getChat', { chat_id: destination.chat_id });
  let member = null; let memberCount = null;
  try { member = await telegramCall(token, 'getChatMember', { chat_id: chat.id, user_id: bot.id }); } catch { member = null; }
  try { memberCount = await telegramCall(token, 'getChatMemberCount', { chat_id: chat.id }); } catch { memberCount = null; }
  return {
    platform: 'telegram', connect_mode: mode,
    bot: { id: bot.id, username: bot.username || null, name: bot.first_name || null },
    chat: {
      id: String(chat.id), type: chat.type, title: chat.title || null,
      username: chat.username || null, description: chat.description || null,
    },
    bot_member_status: member?.status || null,
    can_post_messages: member?.can_post_messages ?? null,
    member_count: memberCount,
  };
}
export async function telegramHistory(env, destination, ownerUserId, { limit = 25 } = {}) {
  const status = await telegramChatStatus(env, destination, ownerUserId);
  let deliveries = [];
  try {
    const { results } = await env.DB.prepare(
      "SELECT id, post_id, status, provider_message_id, published_at, created_at FROM deliveries WHERE destination_id = ? ORDER BY created_at DESC LIMIT ?")
      .bind(destination.id, Math.min(limit, 100)).all();
    deliveries = results || [];
  } catch { deliveries = []; }
  return {
    ...status,
    platform_history_available: false,
    note: 'Telegram Bot API tidak menyediakan history pesan channel/group umum. Daftar ini hanya delivery lokal BeresKonten untuk destination ini.',
    deliveries,
  };
}
export async function telegramInsights(env, destination, ownerUserId) {
  const status = await telegramChatStatus(env, destination, ownerUserId);
  let local = null;
  try {
    local = await env.DB.prepare(
      "SELECT COUNT(*) total, SUM(CASE WHEN status='published' THEN 1 ELSE 0 END) published FROM deliveries WHERE destination_id = ?")
      .bind(destination.id).first();
  } catch { local = null; }
  return {
    ...status,
    views_available: false,
    note: 'Telegram Bot API tidak menyediakan view/insight post channel/group. Yang resmi hanya metadata chat dan jumlah member di atas; hitungan delivery adalah data lokal BeresKonten.',
    local_deliveries: local ? { total: Number(local.total) || 0, published: Number(local.published) || 0 } : null,
  };
}
