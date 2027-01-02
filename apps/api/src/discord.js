// Backend Discord: OAuth2 bot invite (scope bot identify guilds) dengan
// permission least-privilege, token user tersimpan terenkripsi, operasi
// guild/channel/message memakai bot token aplikasi dari env. Tanpa
// DISCORD_CLIENT_ID/DISCORD_CLIENT_SECRET/DISCORD_BOT_TOKEN statusnya
// "belum dikonfigurasi" dan tidak ada URL OAuth karangan.
//
// guild_id dari callback OAuth hanya petunjuk; hubungan bot-guild dan izin
// channel selalu diverifikasi memakai bot token. Membaca isi pesan untuk
// engagement/automation dapat membutuhkan Message Content privileged
// intent; tanpa itu content pesan orang lain bisa kosong dan dinyatakan
// apa adanya. Discord tidak menyediakan analytics view guild umum.
import { decryptToken, encryptTokenValue } from '../../../packages/shared/src/security.js';
import { fetchPublicHttps } from './http-security.js';

export const DISCORD_SCOPES = 'bot identify guilds';
// Least-privilege: View Channel, Send Messages, Embed Links, Attach Files,
// Read Message History, Add Reactions, Create Public Threads,
// Send Messages in Threads. Tanpa Administrator / Mention Everyone.
export const DISCORD_PERMISSIONS = (
  (1n << 10n) | (1n << 11n) | (1n << 14n) | (1n << 15n) | (1n << 16n)
  | (1n << 6n) | (1n << 35n) | (1n << 38n)
).toString();
const PERM = {
  VIEW_CHANNEL: 1n << 10n, SEND_MESSAGES: 1n << 11n, EMBED_LINKS: 1n << 14n,
  ATTACH_FILES: 1n << 15n, READ_MESSAGE_HISTORY: 1n << 16n,
  CREATE_PUBLIC_THREADS: 1n << 35n, SEND_MESSAGES_IN_THREADS: 1n << 38n,
  ADMINISTRATOR: 1n << 3n,
};
export const DISCORD_CHANNEL_TYPES = { 0: 'text', 5: 'announcement', 11: 'public_thread', 12: 'private_thread', 15: 'forum', 16: 'media' };

export function discordConfigured(env) {
  return Boolean(env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET && env.DISCORD_BOT_TOKEN);
}
function err(message, code = 'failed', status = 502) {
  return Object.assign(new Error(message), { code, status });
}
function notConfigured() {
  return err('Discord belum dikonfigurasi: DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, dan DISCORD_BOT_TOKEN belum lengkap di Worker. Buat aplikasi di Discord Developer Portal, aktifkan bot, daftarkan redirect URI /auth/discord/callback, lalu pasang ketiganya sebagai secret.', 'platform_not_configured', 503);
}
export function discordAuthUrl(env, redirect, state) {
  if (!discordConfigured(env)) throw notConfigured();
  const q = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirect,
    scope: DISCORD_SCOPES,
    permissions: DISCORD_PERMISSIONS,
    state,
  });
  return 'https://discord.com/oauth2/authorize?' + q;
}
async function discordTokenRequest(env, params) {
  if (!discordConfigured(env)) throw notConfigured();
  const res = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: 'Basic ' + btoa(env.DISCORD_CLIENT_ID + ':' + env.DISCORD_CLIENT_SECRET),
    },
    body: new URLSearchParams(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw err('Discord menolak otorisasi. Periksa izin aplikasi dan hubungkan ulang.', 'needs_reauth', 401);
  }
  return data;
}
export function discordExchangeCode(env, code, redirect) {
  return discordTokenRequest(env, { grant_type: 'authorization_code', code, redirect_uri: redirect });
}
async function discordFetch(env, auth, path, init = {}) {
  if (!discordConfigured(env)) throw notConfigured();
  const res = await fetch('https://discord.com/api/v10/' + path, {
    ...init,
    headers: {
      authorization: auth,
      ...(init.body && typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 429) {
      const retryAfter = Math.max(1, Math.ceil(Number(data.retry_after) || 5));
      throw Object.assign(err('Discord membatasi laju permintaan (429). Coba lagi setelah ' + retryAfter + ' detik.', 'rate_limited', 429), { retryAfter });
    }
    if (res.status === 401 || res.status === 403) {
      throw err('Discord menolak permintaan: bot belum diundang, permission channel kurang, atau token tidak berlaku. Undang ulang bot dengan izin View Channel + Send Messages.', 'needs_reauth', res.status);
    }
    throw err('Discord menolak permintaan (HTTP ' + res.status + '): ' + (data.message || ''), 'failed', res.status);
  }
  return { data, headers: res.headers };
}
const botAuth = (env) => 'Bot ' + env.DISCORD_BOT_TOKEN;
export async function discordUserProfile(env, userToken) {
  const { data } = await discordFetch(env, 'Bearer ' + userToken, 'users/@me');
  if (!data.id) throw err('Profil Discord tidak memberi id pengguna (scope identify belum disetujui?)', 'needs_reauth', 401);
  return data;
}
export async function discordUserGuilds(env, userToken) {
  const { data } = await discordFetch(env, 'Bearer ' + userToken, 'users/@me/guilds');
  return Array.isArray(data) ? data : [];
}
export async function discordBotGuilds(env) {
  const { data } = await discordFetch(env, botAuth(env), 'users/@me/guilds');
  return Array.isArray(data) ? data : [];
}
// Hitung permission efektif bot di channel: role @everyone + role bot,
// lalu channel overwrites (@everyone, role, member) sesuai aturan Discord.
export function discordChannelPermissions({ guild, roles, botMember, channel }) {
  const roleById = new Map((roles || []).map((r) => [String(r.id), BigInt(r.permissions || '0')]));
  let perms = roleById.get(String(guild.id)) || 0n; // @everyone role id == guild id
  for (const roleId of botMember?.roles || []) perms |= roleById.get(String(roleId)) || 0n;
  if (perms & PERM.ADMINISTRATOR) return (1n << 41n) - 1n;
  const overwrites = channel.permission_overwrites || [];
  const everyone = overwrites.find((o) => o.type === 0 && String(o.id) === String(guild.id));
  if (everyone) perms = (perms & ~BigInt(everyone.deny || '0')) | BigInt(everyone.allow || '0');
  let allow = 0n; let deny = 0n;
  for (const o of overwrites) {
    if (o.type === 0 && (botMember?.roles || []).map(String).includes(String(o.id))) {
      allow |= BigInt(o.allow || '0'); deny |= BigInt(o.deny || '0');
    }
  }
  perms = (perms & ~deny) | allow;
  const memberOw = overwrites.find((o) => o.type === 1 && String(o.id) === String(botMember?.user?.id));
  if (memberOw) perms = (perms & ~BigInt(memberOw.deny || '0')) | BigInt(memberOw.allow || '0');
  return perms;
}
export function discordCanPost(channel, perms) {
  if (!(perms & PERM.VIEW_CHANNEL)) return false;
  if ([15, 16].includes(channel.type)) return Boolean(perms & PERM.CREATE_PUBLIC_THREADS);
  if ([11, 12].includes(channel.type)) return Boolean(perms & PERM.SEND_MESSAGES_IN_THREADS);
  return Boolean(perms & PERM.SEND_MESSAGES);
}
// Verifikasi guild + channel yang benar-benar dapat diposting bot.
// guildIdHint dari callback tidak dipercaya tanpa verifikasi bot token.
export async function discordGuildChannels(env, guildId) {
  const { data: guild } = await discordFetch(env, botAuth(env),
    'guilds/' + encodeURIComponent(guildId) + '?with_counts=true');
  const [{ data: channels }, { data: roles }, { data: botUser }] = await Promise.all([
    discordFetch(env, botAuth(env), 'guilds/' + encodeURIComponent(guildId) + '/channels'),
    discordFetch(env, botAuth(env), 'guilds/' + encodeURIComponent(guildId) + '/roles'),
    discordFetch(env, botAuth(env), 'users/@me'),
  ]);
  const { data: botMember } = await discordFetch(env, botAuth(env),
    'guilds/' + encodeURIComponent(guildId) + '/members/' + encodeURIComponent(botUser.id));
  const postable = [];
  for (const channel of Array.isArray(channels) ? channels : []) {
    if (![0, 5, 15, 16].includes(channel.type)) continue;
    const perms = discordChannelPermissions({ guild, roles, botMember, channel });
    if (!discordCanPost(channel, perms)) continue;
    postable.push({ channel, permissions: perms.toString() });
  }
  return { guild, botUser, channels: postable };
}
export async function syncDiscordDestinations(env, upsertDestination, opts = {}) {
  if (!discordConfigured(env)) throw notConfigured();
  // Guild tujuan: hint callback diverifikasi bot; tanpa hint, irisan guild
  // pengguna (scope guilds) dengan guild yang benar-benar dimasuki bot.
  let guildIds = [];
  if (opts.guildIdHint) guildIds = [String(opts.guildIdHint)];
  else {
    const userToken = opts.accessToken || await discordUserToken(env, opts.connectionId, opts.ownerUserId);
    const [mine, bots] = await Promise.all([discordUserGuilds(env, userToken), discordBotGuilds(env)]);
    const botSet = new Set(bots.map((g) => String(g.id)));
    guildIds = mine.filter((g) => botSet.has(String(g.id))).map((g) => String(g.id));
  }
  if (!guildIds.length) {
    throw err('Bot Discord belum masuk guild mana pun yang kamu kelola. Undang bot ke server (butuh izin Manage Server) lalu sinkronkan lagi.', 'needs_reauth', 403);
  }
  const saved = [];
  const notes = [];
  for (const guildId of guildIds.slice(0, 5)) {
    let verified;
    try { verified = await discordGuildChannels(env, guildId); }
    catch (e) { notes.push('Guild ' + guildId + ' tidak terverifikasi bot: ' + e.message); continue; }
    for (const { channel, permissions } of verified.channels.slice(0, 50)) {
      saved.push(await upsertDestination(env, {
        platform: 'discord',
        name: verified.guild.name + ' #' + channel.name,
        chat_id: String(channel.id),
        username: channel.name,
        metadata: {
          kind: DISCORD_CHANNEL_TYPES[channel.type] || 'channel',
          guild_id: String(verified.guild.id), guild_name: verified.guild.name,
          channel_id: String(channel.id), channel_name: channel.name,
          channel_type: channel.type, topic: channel.topic || null,
          parent_id: channel.parent_id || null,
          permissions,
          requires_thread_name: [15, 16].includes(channel.type),
          available_tags: channel.available_tags || [],
          member_count_approx: verified.guild.approximate_member_count ?? null,
        },
      }, opts));
    }
    if (verified.channels.length > 50) {
      notes.push('Guild ' + verified.guild.name + ' punya ' + verified.channels.length + ' channel yang bisa diposting; 50 pertama disinkronkan agar kuota akun tidak meledak.');
    }
  }
  if (!saved.length) {
    throw err('Tidak ada channel Discord yang dapat diposting bot. Periksa permission View Channel + Send Messages (forum: Create Public Threads) lalu sinkronkan lagi. ' + notes.join(' '), 'needs_reauth', 403);
  }
  return { destinations: saved, notes };
}
export async function discordConnection(env, connectionId, ownerUserId) {
  const row = connectionId
    ? await env.DB.prepare("SELECT * FROM connections WHERE id = ? AND platform = 'discord'").bind(connectionId).first().catch(() => null)
    : ownerUserId
      ? await env.DB.prepare("SELECT * FROM connections WHERE platform = 'discord' AND user_id = ? ORDER BY created_at DESC LIMIT 1").bind(ownerUserId).first().catch(() => null)
      : null;
  if (row && ownerUserId && row.user_id !== ownerUserId) {
    throw err('Koneksi Discord ini belum terikat akunmu. Hubungkan ulang.', 'needs_reauth', 403);
  }
  if (!row?.access_token && !row?.refresh_token) {
    throw err('Discord belum terhubung. Buka /auth/discord/start dulu.', 'needs_reauth', 401);
  }
  return {
    ...row,
    access_token: row.access_token ? await decryptToken(env, row.access_token) : null,
    refresh_token: row.refresh_token ? await decryptToken(env, row.refresh_token) : null,
    _stored_refresh_token: row.refresh_token || null,
  };
}
export async function discordUserToken(env, connectionId, ownerUserId) {
  const row = await discordConnection(env, connectionId, ownerUserId);
  const exp = Number(row.expires_at) || Date.parse(row.expires_at) || 0;
  if (row.access_token && exp > Date.now() + 60000) return row.access_token;
  if (!row.refresh_token) throw err('Token Discord kedaluwarsa, hubungkan ulang di /auth/discord/start', 'needs_reauth', 401);
  const data = await discordTokenRequest(env, { grant_type: 'refresh_token', refresh_token: row.refresh_token });
  await env.DB.prepare(
    'UPDATE connections SET access_token = ?, refresh_token = ?, scope = ?, expires_at = ?, updated_at = ? WHERE id = ? AND refresh_token = ?')
    .bind(
      await encryptTokenValue(env, data.access_token),
      await encryptTokenValue(env, data.refresh_token || row.refresh_token),
      data.scope || row.scope || null,
      Date.now() + (data.expires_in || 604800) * 1000,
      new Date().toISOString(), row.id, row._stored_refresh_token,
    ).run().catch(() => null);
  return data.access_token;
}
function buildEmbed(options) {
  const embed = {};
  if (options.embed_title) embed.title = String(options.embed_title).slice(0, 256);
  if (options.embed_description) embed.description = String(options.embed_description).slice(0, 4096);
  if (options.embed_url) embed.url = options.embed_url;
  if (options.embed_color != null) embed.color = options.embed_color;
  if (options.embed_image_url) embed.image = { url: options.embed_image_url };
  return Object.keys(embed).length ? embed : null;
}
async function fetchAttachment(item, maxBytes) {
  const res = await fetchPublicHttps(item.url, { timeoutMs: 60000 });
  if (!res.ok) throw err('Media tidak bisa diambil: HTTP ' + res.status, 'invalid', 400);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > maxBytes) throw err('Attachment Discord melebihi batas ukuran server (bawaan 25 MB)', 'invalid', 422);
  const name = decodeURIComponent(new URL(item.url).pathname.split('/').pop() || 'media');
  return {
    bytes: buf, name: name.slice(0, 128) || 'media',
    contentType: (res.headers.get('content-type') || 'application/octet-stream').split(';')[0],
    description: item.alt_text ? String(item.alt_text).slice(0, 1024) : undefined,
  };
}
async function discordCreateMessage(env, channelId, { content, embed, attachments = [], replyToId = null, threadName = null, appliedTags = null }) {
  const payload = { allowed_mentions: { parse: [] } };
  if (content) payload.content = content;
  if (embed) payload.embeds = [embed];
  if (replyToId) payload.message_reference = { message_id: String(replyToId), fail_if_not_exists: false };
  if (threadName) payload.thread_name = String(threadName).slice(0, 100);
  if (appliedTags?.length) payload.applied_tags = appliedTags.map(String);
  if (!payload.content && !payload.embeds && !attachments.length) {
    throw err('Post Discord wajib berisi teks, embed, atau media', 'invalid', 422);
  }
  let init;
  if (attachments.length) {
    payload.attachments = attachments.map((a, i) => ({ id: i, filename: a.name, description: a.description }));
    const form = new FormData();
    form.append('payload_json', JSON.stringify(payload));
    attachments.forEach((a, i) => form.append('files[' + i + ']', new Blob([a.bytes], { type: a.contentType }), a.name));
    init = { method: 'POST', body: form };
  } else {
    init = { method: 'POST', body: JSON.stringify(payload) };
  }
  const { data } = await discordFetch(env, botAuth(env),
    'channels/' + encodeURIComponent(channelId) + '/messages', init);
  if (!data.id) throw err('Discord menerima pesan tanpa id balasan', 'failed', 502);
  return data;
}
// Post teks/media/embed/reply/thread. Forum/media channel membuat thread
// post (thread_name wajib); thread_parts membuat thread dari pesan root
// lalu pesan lanjutan di thread itu. Mention tidak pernah diparse bawaan.
export async function discordPost(env, destination, post, text, ownerUserId) {
  if (ownerUserId && destination?.user_id && destination.user_id !== ownerUserId) {
    throw err('Destination Discord ini milik user lain', 'forbidden', 403);
  }
  if (!discordConfigured(env)) throw notConfigured();
  if (!destination?.chat_id) throw err('Tujuan Discord belum sinkron (channel kosong)', 'needs_reauth', 401);
  const options = post.options || {};
  let metadata = {};
  try { metadata = JSON.parse(destination.metadata || '{}'); } catch { metadata = {}; }
  const isForum = [15, 16].includes(metadata.channel_type) || metadata.requires_thread_name;
  const content = String(text || '');
  if (content.length > 2000) throw err('Teks Discord maksimal 2000 karakter', 'invalid', 422);
  const media = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
  if (media.length > 10) throw err('Discord menerima maksimal 10 attachment per pesan', 'invalid', 422);
  const embed = buildEmbed(options);
  const attachments = [];
  let total = 0;
  for (const item of media) {
    const a = await fetchAttachment(item, 25 * 1024 * 1024);
    total += a.bytes.byteLength;
    if (total > 25 * 1024 * 1024) throw err('Total attachment Discord melebihi 25 MB', 'invalid', 422);
    attachments.push(a);
  }
  const threadParts = post.thread_parts || [];
  const root = await discordCreateMessage(env, destination.chat_id, {
    content, embed, attachments,
    replyToId: options.reply_to_id || null,
    threadName: isForum ? (options.thread_name || content.slice(0, 100) || 'Post BeresKonten') : null,
    appliedTags: isForum ? options.applied_tags : null,
  });
  const published = [String(root.id)];
  if (!threadParts.length) {
    return { provider_message_id: String(root.id), channel_id: String(root.channel_id || destination.chat_id) };
  }
  // Thread tujuan lanjutan: forum post sudah thread; channel biasa dibuatkan
  // thread dari pesan root (butuh Create Public Threads).
  let threadChannelId = isForum ? String(root.channel_id) : null;
  if (!threadChannelId) {
    const { data: thread } = await discordFetch(env, botAuth(env),
      'channels/' + encodeURIComponent(destination.chat_id) + '/messages/' + encodeURIComponent(root.id) + '/threads',
      { method: 'POST', body: JSON.stringify({ name: String(options.thread_name || content.slice(0, 100) || 'Thread BeresKonten').slice(0, 100), auto_archive_duration: 1440 }) });
    threadChannelId = String(thread.id);
  }
  for (const part of threadParts) {
    try {
      const partContent = String(part.text || '');
      if (partContent.length > 2000) throw err('Thread part Discord maksimal 2000 karakter', 'invalid', 422);
      const partAttachments = [];
      for (const item of part.media_items || []) partAttachments.push(await fetchAttachment(item, 25 * 1024 * 1024));
      const msg = await discordCreateMessage(env, threadChannelId, { content: partContent, attachments: partAttachments });
      published.push(String(msg.id));
    } catch (e) {
      throw Object.assign(
        err('Thread Discord tayang sebagian: ' + published.length + ' pesan sudah terbit (root ' + root.id + '), lanjutannya gagal: ' + e.message, 'partial_thread', e.status || 502),
        { provider_message_id: String(root.id), published_ids: published, partial: true });
    }
  }
  return { provider_message_id: String(root.id), published_ids: published, thread_channel_id: threadChannelId };
}
export async function discordReply(env, destination, { text, replyToId }, ownerUserId) {
  return discordPost(env, destination,
    { media_items: [], thread_parts: [], options: { reply_to_id: replyToId } }, text, ownerUserId);
}
export async function discordMessages(env, destination, { limit = 25, before = null } = {}, ownerUserId) {
  if (!discordConfigured(env)) throw notConfigured();
  if (!destination?.chat_id) throw err('Tujuan Discord belum sinkron (channel kosong)', 'needs_reauth', 401);
  const q = new URLSearchParams({ limit: String(Math.max(1, Math.min(limit, 100))) });
  if (before) q.set('before', before);
  const { data } = await discordFetch(env, botAuth(env),
    'channels/' + encodeURIComponent(destination.chat_id) + '/messages?' + q);
  return (Array.isArray(data) ? data : []).map((m) => ({
    id: m.id, channel_id: m.channel_id, content: m.content || null,
    content_available: Boolean(m.content),
    author: m.author ? { id: m.author.id, username: m.author.username, bot: Boolean(m.author.bot) } : null,
    timestamp: m.timestamp || null,
    attachments: (m.attachments || []).map((a) => ({ id: a.id, filename: a.filename, url: a.url, size: a.size })),
    embeds: m.embeds || [],
    reactions: (m.reactions || []).map((r) => ({ emoji: r.emoji?.name || null, count: r.count })),
    referenced_message_id: m.referenced_message?.id || m.message_reference?.message_id || null,
  }));
}
export async function discordInsights(env, destination, ownerUserId) {
  if (!discordConfigured(env)) throw notConfigured();
  let metadata = {};
  try { metadata = JSON.parse(destination?.metadata || '{}'); } catch { metadata = {}; }
  let guild = null;
  if (metadata.guild_id) {
    try {
      const { data } = await discordFetch(env, botAuth(env),
        'guilds/' + encodeURIComponent(metadata.guild_id) + '?with_counts=true');
      guild = {
        id: data.id, name: data.name,
        approximate_member_count: data.approximate_member_count ?? null,
        approximate_presence_count: data.approximate_presence_count ?? null,
      };
    } catch { guild = null; }
  }
  const messages = await discordMessages(env, destination, { limit: 25 }, ownerUserId).catch(() => null);
  const reactionTotal = messages
    ? messages.reduce((a, m) => a + m.reactions.reduce((x, r) => x + (Number(r.count) || 0), 0), 0)
    : null;
  return {
    platform: 'discord',
    guild,
    channel_id: destination?.chat_id || null,
    recent_messages: messages,
    recent_reaction_total: reactionTotal,
    views_available: false,
    note: 'Discord tidak menyediakan analytics view guild/channel umum. Yang resmi: jumlah member approximasi guild, pesan channel yang dapat dibaca bot, dan hitungan reaksi. Isi pesan orang lain dapat kosong tanpa Message Content privileged intent.',
  };
}
