import * as accountsDB from '../db/accounts.js';
import * as settingsDB from '../db/settings.js';
import * as insightsDB from '../db/insights.js';
import { now } from '../utils/time.js';
import { sha256 } from '../utils/hash.js';
import { json, fail } from '../utils/response.js';
import { PLATFORMS } from '../services/platforms.js';
import { postRoutes } from './posts.js';
import { deliveryRoutes } from './deliveries.js';
import { destinationRoutes } from './destinations.js';

const ENDPOINTS = [
  'GET /health', 'GET /v1/openapi.json', 'GET /v1/me', 'GET /v1/accounts',
  'GET /v1/destinations', 'POST /v1/destinations', 'GET /v1/destinations/{id}', 'DELETE /v1/destinations/{id}', 'POST /v1/destinations/{id}/test',
  'GET /v1/posts', 'POST /v1/posts', 'GET /v1/posts/{id}', 'PATCH /v1/posts/{id}', 'DELETE /v1/posts/{id}',
  'POST /v1/posts/{id}/schedule', 'POST /v1/posts/{id}/publish-now', 'POST /v1/posts/{id}/cancel',
  'GET /v1/deliveries', 'POST /v1/deliveries/{id}/retry', 'POST /v1/deliveries/{id}/mark-done',
  'GET /v1/insights/summary',
];

export async function apiRoutes(context) {
  const { path, method, env, request } = context;
  if (path === '/health') return json({ ok: true, service: 'bereskonten', version: '0.1.0' });
  if (path === '/v1/openapi.json') return json({ openapi: '3.1.0', info: { title: 'BeresKonten API', version: '0.1.0' }, endpoints: ENDPOINTS });
  if (env.BERESKONTEN_API_KEY && request.headers.get('authorization') !== `Bearer ${env.BERESKONTEN_API_KEY}`) {
    await settingsDB.ensureKeys(env.DB);
    const presented = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
    const digest = await sha256(presented);
    const found = presented ? await settingsDB.findKey(env.DB, digest) : null;
    if (!found) return fail(401, 'unauthorized', 'Header Authorization: Bearer <api_key> wajib dan harus benar');
  }
  const body = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));

  if (path === '/v1/me' && method === 'GET') return json({ name: 'BeresKonten', timezone: 'Asia/Jakarta', platforms: PLATFORMS });

  if (path === '/v1/accounts' && method === 'GET') {
    await accountsDB.ensureApiConnections(env.DB);
    const { results } = await accountsDB.listAccounts(env.DB);
    return json({ data: results });
  }

  const response = await destinationRoutes(context, body)
    ?? await postRoutes(context, body)
    ?? await deliveryRoutes(context);
  if (response) return response;

  if (path === '/v1/insights/summary' && method === 'GET') {
    const { results: byStatusRows } = await insightsDB.byStatus(env.DB);
    const { results: byPlatformRows } = await insightsDB.byPlatform(env.DB);
    const counts = await insightsDB.totals(env.DB);
    return json({
      destinations: counts.destinations,
      posts: counts.posts,
      deliveries_by_status: Object.fromEntries(byStatusRows.map((r) => [r.status, r.n])),
      deliveries_by_platform: Object.fromEntries(byPlatformRows.map((r) => [r.platform, { total: r.total, published: r.published }])),
    });
  }

  return fail(404, 'not_found', `Endpoint ${method} ${path} tidak ada`);
}
