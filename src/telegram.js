// Adapter Telegram Bot API. Bot harus jadi admin channel dengan izin posting.
export function createTelegramAdapter({ token, base = 'https://api.telegram.org', fetchImpl = fetch } = {}) {
  async function call(method, payload) {
    if (!token) {
      const err = new Error('TELEGRAM_BOT_TOKEN belum diset');
      err.code = 'needs_reauth';
      throw err;
    }
    let res;
    try {
      res = await fetchImpl(`${base}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (e) {
      // Jaringan putus: hasil tidak diketahui, jangan kirim ulang membabi buta.
      const err = new Error(`Telegram tidak terjangkau: ${e.message}`);
      err.code = 'unknown';
      throw err;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.ok === false) {
      const err = new Error(body.description || `Telegram HTTP ${res.status}`);
      err.code = res.status === 401 || res.status === 403 ? 'needs_reauth' : 'failed';
      err.retryAfter = body.parameters?.retry_after || null;
      throw err;
    }
    return body.result;
  }
  return {
    async send(destination, post) {
      const text = post.caption_variants?.[destination.id] || post.text;
      if (post.media_url) {
        const result = await call('sendPhoto', { chat_id: destination.chat_id, photo: post.media_url, caption: text.slice(0, 900) });
        return { provider_message_id: String(result.message_id) };
      }
      const result = await call('sendMessage', { chat_id: destination.chat_id, text: text.slice(0, 3500) });
      return { provider_message_id: String(result.message_id) };
    },
    async test(destination) {
      const result = await call('sendMessage', { chat_id: destination.chat_id, text: 'BeresKonten tersambung. Konten tayang, urusan beres.' });
      return { provider_message_id: String(result.message_id) };
    },
  };
}
