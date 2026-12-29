import { fail } from './utils/response.js';
import { settingsRoutes } from './routes/settings.js';
import { apiRoutes } from './routes/api.js';
import { authRoutes } from './routes/auth.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { assetRoutes } from './routes/assets.js';
import { siteRoutes } from './routes/site.js';
import { mcpRoutes } from './routes/mcp.js';

// The API-key check belongs to the final fallback. Public pages, OAuth,
// dashboard session handling and MCP retain their own access rules.
const routes = [
  siteRoutes, authRoutes, dashboardRoutes, assetRoutes, mcpRoutes, settingsRoutes,
];

export async function routeRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  const method = request.method;
  const context = { request, env, url, path, method };
  try {
    for (const route of routes) {
      const response = await route(context);
      if (response) return response;
    }
    return await apiRoutes(context);
  } catch (err) {
    return fail(500, 'internal_error', err.message);
  }
}
