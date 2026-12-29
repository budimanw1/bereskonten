import { telegramCall } from './integrations/telegram.js';
import { sendMeta } from './integrations/meta.js';
import { sendTikTok } from './integrations/tiktok.js';

export async function sendToPlatform(env, destination, post, text) {
  if (['facebook', 'instagram', 'threads'].includes(destination.platform)) {
    return sendMeta(env, destination, post, text);
  }
  if (destination.platform === 'tiktok') return sendTikTok(env, post, text);
  if (destination.platform === 'telegram') {
    const result = post.media_url
      ? await telegramCall(env, 'sendPhoto', { chat_id: destination.chat_id, photo: post.media_url, caption: text.slice(0, 900) })
      : await telegramCall(env, 'sendMessage', { chat_id: destination.chat_id, text: text.slice(0, 3500) });
    return { provider_message_id: String(result.message_id) };
  }
  const err = new Error(`Platform ${destination.platform} belum otomatis`);
  err.code = 'manual';
  throw err;
}
