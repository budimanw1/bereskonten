import * as destinationsDB from '../db/destinations.js';
import * as postsDB from '../db/posts.js';
import * as deliveriesDB from '../db/deliveries.js';
import { now } from '../utils/time.js';
import { AUTOMATIC_PLATFORMS } from './platforms.js';
import { sendToPlatform } from './publish.js';
import { refreshPostStatus } from './posts.js';

const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];

async function attemptDelivery(env, delivery) {
  const post = await postsDB.get(env.DB, delivery.post_id);
  const destination = await destinationsDB.get(env.DB, delivery.destination_id);
  if (!post || !destination) return;
  const update = (fields) => {
    const keys = Object.keys(fields);
    return deliveriesDB.update(env.DB, keys, fields, delivery);
  };
  if (post.expires_at && Date.now() > Date.parse(post.expires_at)) {
    await update({ status: 'expired', error: 'Promo sudah kedaluwarsa sebelum tayang' });
    return refreshPostStatus(env, post.id);
  }
  if (!AUTOMATIC_PLATFORMS.includes(destination.platform)) {
    await update({ status: 'action_required', error: null });
    return refreshPostStatus(env, post.id);
  }
  const attempts = delivery.attempts + 1;
  await update({ status: 'sending', attempts });
  try {
    const variants = JSON.parse(post.caption_variants || '{}');
    const text = variants[destination.id] || post.text;
    const result = await sendToPlatform(env, destination, post, text);
    await update({ status: 'published', error: null, provider_message_id: result.provider_message_id, published_at: now() });
  } catch (err) {
    if (err.code === 'unknown') await update({ status: 'unknown', error: err.message });
    else if (err.code === 'needs_reauth') await update({ status: 'needs_reauth', error: err.message });
    else if (attempts < MAX_RETRIES) {
      const delay = err.retryAfter ? err.retryAfter * 1000 : RETRY_DELAYS_MS[attempts - 1] || 600_000;
      await update({ status: 'retry_wait', error: err.message, next_attempt_at: new Date(Date.now() + delay).toISOString() });
    } else await update({ status: 'failed', error: err.message });
  }
  return refreshPostStatus(env, post.id);
}

export async function runDueDeliveries(env) {
  const ts = now();
  const { results } = await deliveriesDB.due(env.DB, ts);
  for (const delivery of results) await attemptDelivery(env, delivery);
  return results.length;
}
