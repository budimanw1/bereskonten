import * as deliveriesDB from '../db/deliveries.js';
import { json, fail } from '../utils/response.js';
import { refreshPostStatus } from '../services/posts.js';
import { runDueDeliveries } from '../services/scheduler.js';

export async function deliveryRoutes({ path, method, env, url }) {
  if (path === '/v1/deliveries' && method === 'GET') {
    const postId = url.searchParams.get('post_id');
    const status = url.searchParams.get('status');
    const { results } = await deliveriesDB.list(env.DB, postId, status);
    return json({ data: results });
  }
  const deliveryMatch = path.match(/^\/v1\/deliveries\/([^/]+)\/(retry|mark-done)$/);
  if (deliveryMatch && method === 'POST') {
    const delivery = await deliveriesDB.get(env.DB, deliveryMatch[1]);
    if (!delivery) return fail(404, 'not_found', 'Delivery tidak ditemukan');
    if (deliveryMatch[2] === 'mark-done') {
      if (delivery.status !== 'action_required') return fail(409, 'not_action_required', 'Hanya delivery manual yang menunggu tindakan yang bisa ditandai selesai');
      await deliveriesDB.markDone(env.DB, delivery);
      await refreshPostStatus(env, delivery.post_id);
      const fresh = await deliveriesDB.get(env.DB, delivery.id);
      return json(fresh);
    }
    if (!['failed', 'needs_reauth'].includes(delivery.status)) {
      return fail(409, 'not_retryable', 'Hanya delivery gagal yang aman dicoba lagi; status unknown harus dicek manual dulu agar tidak dobel');
    }
    await deliveriesDB.retry(env.DB, delivery);
    await runDueDeliveries(env);
    const fresh = await deliveriesDB.get(env.DB, delivery.id);
    return json(fresh);
  }
}
