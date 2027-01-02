import { trustedOrigin } from './http-security.js';
import { listWorkspaces } from './workspaces.js';
import { accessibleWorkspaces } from './workspace-members.js';
import { planForUser } from './accounts.js';
import {
  CONNECT_PLATFORMS, createConnectLink, getConnectSettings, updateConnectSettings,
  listRedirectOrigins, createRedirectOrigin, deleteRedirectOrigin,
} from './connect-links.js';
import { listMedia, mediaUsage, getMedia, updateMedia, bulkDeleteMedia } from './media-storage.js';

const pageSize = 10;
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' },
});
const invalid = (error = 'invalid_input') => reply({ error }, 400);
const secure = value => typeof value === 'string' && /^https:\/\/[^/\\\s]/i.test(value) &&
  !/[\s\\\x00-\x1f]/.test(value);

async function agency(env, userId, body, origin) {
  if (!body) {
    const settings = await getConnectSettings(env, userId);
    const origins = await listRedirectOrigins(env, userId);
    const profiles = (await listWorkspaces(env, userId)).map(({ id, name }) => ({ id, name }));
    const platforms = Object.entries(CONNECT_PLATFORMS).map(([id, { label }]) => ({ id, name: label }));
    return reply({ brand: settings.brand_name, profiles, platforms, origins });
  }
  switch (body.action) {
    case 'brand':
      if (typeof body.brand_name !== 'string') return invalid();
      return reply(await updateConnectSettings(env, userId, { brand_name: body.brand_name.trim() }));
    case 'add':
      if (!secure(body.origin) || !/^https:\/\/[^/?#@]+\/?$/i.test(body.origin)) return invalid('invalid_redirect_origin');
      return reply(await createRedirectOrigin(env, userId, { origin: body.origin }));
    case 'remove':
      if (typeof body.id !== 'string') return invalid();
      return reply(await deleteRedirectOrigin(env, userId, body.id));
    case 'link': {
      const { platform, profile, redirect_url, state } = body;
      if (typeof platform !== 'string' || !Object.hasOwn(CONNECT_PLATFORMS, platform)) return invalid();
      if (typeof profile !== 'string' || !profile.trim()) return invalid();
      if (typeof state !== 'string' || (state && !redirect_url)) return invalid('invalid_state');
      if (typeof redirect_url !== 'string' || (redirect_url && !secure(redirect_url))) return invalid('invalid_redirect_url');
      const workspace = (await listWorkspaces(env, userId)).find(w => w.id === profile);
      if (!workspace) return invalid('workspace_not_found');
      // The service rechecks ownership and the exact redirect origin before minting.
      const link = await createConnectLink(env, userId, {
        platform, workspace_id: workspace.id, label: workspace.name, redirect_url, state,
        single_use: true, expires_minutes: 30,
      }, origin);
      return reply({ url: link.connect_url, expires: link.expires_at }, 201);
    }
    default: return invalid();
  }
}

async function library(env, user, body, url) {
  const userId = user.id;
  const spaces = await accessibleWorkspaces(env, user);
  const context = { userId, workspaceIds: spaces.map(w => w.id) };
  if (!body) {
    const offset = Number(url.searchParams.get('offset'));
    if (!Number.isSafeInteger(offset) || offset < 0) return invalid();
    const { plan } = await planForUser(env, userId);
    const usage = await mediaUsage(env, { userId, plan });
    const page = await listMedia(env, { ...context, offset, limit: pageSize });
    const items = page.items.map(row => ({
      id: row.id, filename: row.filename, source: row.source, size: row.size_bytes,
      type: row.content_type, alt_text: row.alt_text, width: row.width, height: row.height,
      workspace: spaces.find(w => w.id === row.workspace_id)?.name,
      mine: row.user_id === userId, status: row.status,
    }));
    return reply({ usage, items, offset, more: page.has_more, limit: pageSize });
  }
  // Workspace access alone does not enable edits or deletion from this panel.
  const owns = async id => typeof id === 'string' && id.length <= 128 &&
    (await getMedia(env, { ...context, id }))?.user_id === userId;
  if (body.action === 'edit') {
    if (!await owns(body.id)) return reply({ error: 'not_found' }, 404);
    const patch = body.patch;
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) ||
        Object.keys(patch).some(key => !['filename','alt_text','width','height'].includes(key))) return invalid();
    const asset = await updateMedia(env, { ...context, id: body.id, patch });
    return asset ? reply({ metadata: { filename: asset.filename, alt_text: asset.alt_text, width: asset.width, height: asset.height } }) : reply({ error: 'not_found' }, 404);
  }
  if (body.action !== 'delete' || !Array.isArray(body.ids) || !body.ids.length ||
      body.ids.length > 2 || body.ids.some(id => typeof id !== 'string' || !id || id.length > 128 || id !== id.trim())) return invalid();
  const ids = [], results = [];
  for (const id of new Set(body.ids)) {
    if (await owns(id)) ids.push(id);
    else results.push({ id, deleted: false, code: 'not_found' });
  }
  if (ids.length) {
    const batch = await bulkDeleteMedia(env, { ...context, ids });
    for (const { id, deleted, code } of batch.results) results.push({ id, deleted, code });
  }
  return reply({ results });
}

// Called after dashboard CSRF and rate limiting. Never accept identity from the payload.
export async function dashboardAssets(env, request, user, panel) {
  if (!user?.id) return reply({ error: 'unauthorized' }, 401);
  // Reject stale tabs after an account switch. The session remains the sole authority.
  if (request.headers.get('x-bk-actor') !== encodeURIComponent(user.id)) return reply({ error: 'stale_session' }, 409);
  const url = new URL(request.url);
  const origin = trustedOrigin(request, url);
  let body = null;
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== origin || request.headers.get('x-bk-action') !== panel ||
        !/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) {
      return reply({ error: 'csrf_failed' }, 403);
    }
    body = await request.json().catch(() => null);
    if (!body || typeof body.action !== 'string') return invalid();
  } else if (request.method !== 'GET') return reply({ error: 'method_not_allowed' }, 405);
  try {
    return panel === 'agency' ? await agency(env, user.id, body, origin) : await library(env, user, body, url);
  } catch (error) {
    const client = error.status >= 400 && error.status < 500;
    return reply({ error: client ? error.code : 'unavailable' }, client ? error.status : 503);
  }
}
