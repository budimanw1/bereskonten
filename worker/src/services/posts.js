import * as postsDB from '../db/posts.js';
import * as deliveriesDB from '../db/deliveries.js';

export async function refreshPostStatus(env, postId) {
  const { results } = await deliveriesDB.statuses(env.DB, postId);
  if (!results.length) return;
  let status;
  if (results.every((d) => d.status === 'published')) status = 'published';
  else if (results.some((d) => d.status === 'published')) status = 'partially_published';
  else if (results.every((d) => ['failed', 'expired', 'cancelled', 'needs_reauth', 'unknown'].includes(d.status))) status = 'failed';
  else if (results.some((d) => d.status === 'action_required')) status = 'action_required';
  if (status) await postsDB.updateStatus(env.DB, status, postId);
}

export async function schedulePost(env, post, scheduledAt) {
  for (const destinationId of JSON.parse(post.destination_ids)) {
    const existing = await deliveriesDB.active(env.DB, post, destinationId);
    if (existing) continue;
    await deliveriesDB.insert(env.DB, post, destinationId, scheduledAt);
  }
  await postsDB.setSchedule(env.DB, scheduledAt, post);
  return postsDB.get(env.DB, post.id);
}
