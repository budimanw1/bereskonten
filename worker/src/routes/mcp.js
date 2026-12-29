import { now } from '../utils/time.js';
import { json } from '../utils/response.js';

export async function mcpRoutes({ path, request, method, url }) {
  if (path === '/mcp' && method === 'POST') {
    const rpc = await request.json().catch(() => ({}));
    const tools = [
      { name: 'me', description: 'Info akun BeresKonten', inputSchema: { type: 'object', properties: {} } },
      { name: 'list_accounts', description: 'Daftar akun sosial terhubung', inputSchema: { type: 'object', properties: {} } },
      { name: 'list_destinations', description: 'Daftar tujuan posting', inputSchema: { type: 'object', properties: {} } },
      { name: 'list_posts', description: 'Daftar post', inputSchema: { type: 'object', properties: {} } },
      { name: 'create_post', description: 'Buat post, jadwalkan dengan scheduled_at ISO', inputSchema: { type: 'object', properties: { text: { type: 'string' }, media_url: { type: 'string' }, scheduled_at: { type: 'string' }, destination_ids: { type: 'array', items: { type: 'string' } } }, required: ['text'] } },
      { name: 'publish_post', description: 'Terbitkan post sekarang', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
      { name: 'insights_summary', description: 'Ringkasan statistik', inputSchema: { type: 'object', properties: {} } },
    ];
    const reply = (result) => json({ jsonrpc: '2.0', id: rpc.id ?? null, result });
    if (rpc.method === 'initialize') return reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'bereskonten', version: '0.1.0' } });
    if (rpc.method === 'notifications/initialized') return new Response(null, { status: 202 });
    if (rpc.method === 'tools/list') return reply({ tools });
    if (rpc.method === 'tools/call') {
      const name = rpc.params?.name; const args = rpc.params?.arguments || {};
      const routes = { me: ['GET','/v1/me'], list_accounts: ['GET','/v1/accounts'], list_destinations: ['GET','/v1/destinations'], list_posts: ['GET','/v1/posts'], create_post: ['POST','/v1/posts'], insights_summary: ['GET','/v1/insights/summary'] };
      let route = routes[name];
      if (name === 'publish_post') route = ['POST', `/v1/posts/${args.id}/publish-now`];
      if (!route) return json({ jsonrpc: '2.0', id: rpc.id ?? null, error: { code: -32602, message: 'tool tidak dikenal' } });
      const inner = await fetch(new URL(route[1], url.origin), { method: route[0], headers: { authorization: request.headers.get('authorization') || '', 'content-type': 'application/json' }, body: route[0] === 'POST' ? JSON.stringify(args) : undefined });
      const data = await inner.text();
      return reply({ content: [{ type: 'text', text: data }], isError: !inner.ok });
    }
    return json({ jsonrpc: '2.0', id: rpc.id ?? null, error: { code: -32601, message: 'method tidak dikenal' } });
  }
}
