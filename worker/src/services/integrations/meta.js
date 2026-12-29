import { platformError, graphCall, requireToken } from './http.js';

export async function sendMeta(env, destination, post, text) {
  const externalId = destination.chat_id;
  if (destination.platform === 'facebook') {
    const token = requireToken(env, ['META_PAGE_ACCESS_TOKEN', 'META_ACCESS_TOKEN'], 'Fanspage');
    if (!externalId) throw platformError('chat_id Fanspage (Page ID) wajib diisi', 400);
    const result = post.media_url
      ? await graphCall(`https://graph.facebook.com/v21.0/${externalId}/photos`, token, { url: post.media_url, caption: text })
      : await graphCall(`https://graph.facebook.com/v21.0/${externalId}/feed`, token, { message: text });
    return { provider_message_id: String(result.post_id || result.id) };
  }
  if (destination.platform === 'instagram') {
    const token = requireToken(env, ['INSTAGRAM_ACCESS_TOKEN', 'META_ACCESS_TOKEN'], 'Instagram');
    if (!externalId) throw platformError('chat_id Instagram (IG User ID) wajib diisi', 400);
    if (!post.media_url) throw platformError('Instagram butuh media_url (foto/video publik)', 400);
    const container = await graphCall(`https://graph.facebook.com/v21.0/${externalId}/media`, token, { image_url: post.media_url, caption: text });
    const published = await graphCall(`https://graph.facebook.com/v21.0/${externalId}/media_publish`, token, { creation_id: container.id });
    return { provider_message_id: String(published.id) };
  }
  if (destination.platform === 'threads') {
    const token = requireToken(env, ['THREADS_ACCESS_TOKEN'], 'Threads');
    if (!externalId) throw platformError('chat_id Threads (Threads User ID) wajib diisi', 400);
    const container = await graphCall(`https://graph.threads.net/v1.0/${externalId}/threads`, token,
      post.media_url ? { media_type: 'IMAGE', image_url: post.media_url, text } : { media_type: 'TEXT', text });
    const published = await graphCall(`https://graph.threads.net/v1.0/${externalId}/threads_publish`, token, { creation_id: container.id });
    return { provider_message_id: String(published.id) };
  }
}
