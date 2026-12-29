import * as destinationsDB from '../db/destinations.js';
import { json, fail } from '../utils/response.js';
import { PLATFORMS, AUTOMATIC_PLATFORMS, publicDestination } from '../services/platforms.js';
import { sendToPlatform } from '../services/publish.js';

export async function destinationRoutes({ path, method, env }, body) {
  if (path === '/v1/destinations' && method === 'GET') {
    const { results } = await destinationsDB.list(env.DB);
    return json({ data: results.map(publicDestination) });
  }
  if (path === '/v1/destinations' && method === 'POST') {
    if (!PLATFORMS.includes(body.platform)) return fail(400, 'invalid_platform', `platform harus salah satu: ${PLATFORMS.join(', ')}`);
    if (!body.name) return fail(400, 'invalid_name', 'name wajib diisi');
    if (body.platform === 'telegram' && !body.chat_id) return fail(400, 'invalid_chat_id', 'chat_id wajib untuk Telegram, mis. @namachannel');
    const id = crypto.randomUUID();
    await destinationsDB.insert(env.DB, id, body);
    const row = await destinationsDB.get(env.DB, id);
    return json(publicDestination(row), 201);
  }
  const destMatch = path.match(/^\/v1\/destinations\/([^/]+)(\/test)?$/);
  if (destMatch) {
    const destination = await destinationsDB.get(env.DB, destMatch[1]);
    if (!destination) return fail(404, 'not_found', 'Destination tidak ditemukan');
    if (destMatch[2] === '/test' && method === 'POST') {
      if (!AUTOMATIC_PLATFORMS.includes(destination.platform)) return fail(400, 'manual_platform', 'Platform ini masih manual, belum bisa tes otomatis');
      try {
        const result = await sendToPlatform(env, destination, { media_url: null, caption_variants: '{}' }, 'BeresKonten tersambung. Konten tayang, urusan beres.');
        return json({ ok: true, provider_message_id: result.provider_message_id });
      } catch (err) {
        return fail(502, err.code || 'failed', err.message);
      }
    }
    if (method === 'GET') return json(publicDestination(destination));
    if (method === 'DELETE') {
      await destinationsDB.remove(env.DB, destination);
      return json({ ok: true });
    }
  }
}
