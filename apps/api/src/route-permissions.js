// Pemetaan route -> izin workspace. Dipakai gerbang pusat di index.js;
// modul domain tetap memeriksa kepemilikan datanya sendiri.
export function permissionForRoute(method, path) {
  const m = String(method || 'GET').toUpperCase();
  const write = m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS';
  if (/^\/v1\/(?:facebook|instagram|threads)\/(?:comments?|replies|reply)(?:\/|$)/.test(path))
    return write ? 'inbox:send' : 'inbox:read';
  if (/^\/v1\/shopee-seller\/shops\/[^/]+(?:\/|$)/.test(path)) {
    if (/\/chat\//.test(path)) return write ? 'inbox:send' : 'inbox:read';
    if (/\/payment\//.test(path)) return 'billing:manage';
    if (m==='DELETE' && /^\/v1\/shopee-seller\/shops\/[^/]+$/.test(path)) return 'accounts:disconnect';
    if (path.endsWith('/refresh')) return 'accounts:connect';
    return 'workspace:update';
  }
  if (/^\/v1\/mentions(?:\/|$)/.test(path)) return write ? 'inbox:send' : 'accounts:read';
  if (/^\/v1\/(?:insights|feed)(?:\/|$)/.test(path)) return write ? 'workspace:update' : 'accounts:read';
  if (/^\/v1\/(?:platform-posts|tiktok\/creators\/lookup)$/.test(path)) return 'accounts:read';
  if (/^\/v1\/billing\//.test(path) || path === '/dashboard/billing') return 'billing:manage';
  if (/^\/v1\/api-keys/.test(path) || path.startsWith('/dashboard/api-key')) return write ? 'api_keys:manage' : 'workspace:read';
  if (/\/members|\/invites/.test(path) || path === '/dashboard/members') {
    return write ? 'members:invite' : 'members:read';
  }
  if (/^\/v1\/profiles\/[^/]+\/connect-links$/.test(path)) return 'accounts:connect';
  if (/^\/v1\/profiles/.test(path)) return write ? 'workspace:update' : 'workspace:read';
  if (/^\/v1\/connect-links/.test(path) || path.includes('/connect-link')) {
    return write ? 'accounts:connect' : 'accounts:read';
  }
  if (/^\/v1\/replies\//.test(path) || /^\/v1\/accounts\/[^/]+\/contacts\//.test(path)) return 'inbox:read';
  if (/^\/v1\/accounts\/[^/]+\/tiktok(?:-business)?\/comments(?:\/|$)/.test(path)) return write ? 'inbox:send' : 'inbox:read';
  if (/^\/v1\/accounts\/[^/]+\/tiktok-business(?:\/|$)/.test(path))
    return m==='DELETE' ? 'accounts:disconnect' : 'accounts:connect';
  if (/^\/v1\/accounts/.test(path) || /^\/v1\/destinations/.test(path) || path === '/dashboard/accounts' || path === '/dashboard/accounts/disconnect') {
    if (!write) return 'accounts:read';
    return m === 'DELETE' || path.includes('disconnect') ? 'accounts:disconnect' : 'accounts:connect';
  }
  if (/^\/v1\/linkedin\/comments$/.test(path)) return write ? 'inbox:send' : 'inbox:read';
  if (/^\/v1\/(linkedin|pinterest)(\/|$)/.test(path) && path !== '/v1/pinterest/affiliate-pins') return write ? 'accounts:connect' : 'accounts:read';
  if (/^\/v1\/(?:x|telegram|discord)\/reply$/.test(path)) return 'inbox:send';
  if (/^\/v1\/(?:x|telegram|discord)(\/|$)/.test(path)) return write ? 'posts:publish' : 'accounts:read';
  if (/^\/v1\/(inbox|comments)(\/|$)/.test(path)) return write ? 'inbox:send' : 'inbox:read';
  if (/^\/v1\/automations/.test(path) || path === '/dashboard/inbox') {
    return write ? 'automations:manage' : 'workspace:read';
  }
  if (/^\/v1\/ideas/.test(path) || /^\/v1\/idea-columns/.test(path) || path === '/dashboard/ideas') {
    return write ? 'ideas:manage' : 'workspace:read';
  }
  if (/^\/v1\/links/.test(path) || path === '/dashboard/links') {
    return write ? 'links:manage' : 'workspace:read';
  }
  if (/^\/v1\/media/.test(path)) return write ? 'media:manage' : 'workspace:read';
  if (/^\/v1\/shopee-seller\//.test(path)) return write ? 'workspace:update' : 'accounts:read';
  if (/^\/v1\/shopee\//.test(path)) return write ? 'links:manage' : 'workspace:read';
  if (/^\/v1\/posts/.test(path) || /^\/v1\/deliveries/.test(path) || path === '/v1/pinterest/affiliate-pins') {
    if (!write) return 'posts:read';
    if (m === 'DELETE' || /\/remove$/.test(path)) return 'posts:delete';
    if (/\/(publish-now|schedule|cancel|retry|mark-done)$/.test(path) || path === '/v1/posts/cancel-scheduled') return 'posts:publish';
    if (m === 'PATCH') return 'posts:update';
    return 'posts:create';
  }
  if (/^\/v1\/workspaces/.test(path) || path === '/dashboard/workspaces') {
    return write ? 'workspace:update' : 'workspace:read';
  }
  if (path === '/dashboard/settings' || path.startsWith('/dashboard/settings/')) {
    return write ? 'workspace:update' : 'workspace:read';
  }
  return null;
}

export const RESOURCE_TABLES = [
  [/^\/dashboard\/accounts\/disconnect$/, 'destinations'],
  [/^\/v1\/posts\/(?!counts$|cancel-scheduled$|import-csv$)([^/]+)/, 'posts'],
  [/^\/v1\/destinations\/([^/]+)/, 'destinations'],
  [/^\/v1\/accounts\/([^/]+)\/contacts\//, 'destinations'],
  [/^\/v1\/accounts\/([^/]+)/, 'destinations'],
  [/^\/v1\/ideas\/(?!board$)([^/]+)/, 'ideas'],
  [/^\/v1\/links\/([^/]+)/, 'links'],
  [/^\/v1\/automations\/(?!run$|status$|runs$|test$|subscribe-webhook$)([^/]+)/, 'automations'],
  // Segmen reserved media (usage/bulk-delete/uploads/upload/from-url)
  // bukan id aset; id hanya untuk /v1/media/{id} dan subpath-nya.
  [/^\/v1\/media\/(?!usage$|bulk-delete$|uploads$|upload$|from-url$)([^/]+)/, 'media_assets'],
  [/^\/v1\/shopee-seller\/shops\/([^/]+)/, 'shopee_seller_shops'],
  [/^\/v1\/shopee\/products\/([^/]+)/, 'affiliate_products'],
  [/^\/v1\/comments\/(?!counts$|sync$|resolve$|resolve-all$|reply$)([^/]+)/, 'engagement_comments'],
  [/^\/v1\/inbox\/conversations\/(?!resolve$)([^/]+)/, 'engagement_conversations'],
  [/^\/v1\/(?:inbox|comments|automations)(?:\/|$)/, 'destinations'],
];
