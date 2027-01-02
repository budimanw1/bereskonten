import { analyticsOperations } from './analytics-contract.js';
import { platformFailure } from './analytics-platforms.js';
import { syncAccount, mentionState, AnalyticsError } from './analytics-state.js';
import { decodeCursor, pageResult, parseLimit } from './api-contract.js';
import { canWorkspaceRole } from '../../../packages/shared/src/backend-hardening.js';

const reject = (code,message,status=400) => { throw new AnalyticsError(message,code,status); };
const missing = () => reject('not_found','Data tidak ditemukan dalam workspace ini.',404);
const badCursor = () => reject('invalid_cursor','Cursor tidak valid untuk halaman ini.');
const identity = d => ({ account_id:d.id,destination_id:d.id,platform:d.platform,workspace_id:d.workspace_id ?? null });

function scoped(user,spaces,workspace,permission) {
  const ids = spaces.filter(w => canWorkspaceRole(w.role,permission)).map(w => w.id);
  if (workspace) {
    if (!ids.includes(workspace)) missing();
    return { sql:alias => alias+'.workspace_id=?', args:[workspace] };
  }
  return {
    sql:a => `((${a}.workspace_id IS NULL AND ${a}.user_id=?) OR ${a}.workspace_id IN (SELECT value FROM json_each(?)))`,
    args:[user,JSON.stringify(ids)],
  };
}

async function summary(db,scope) {
  const count = (table,alias) => db.prepare('SELECT COUNT(*) AS n FROM '+table+' '+alias+' WHERE '+scope.sql(alias)).bind(...scope.args).first();
  const { results } = await db.prepare(`SELECT dl.status,COALESCE(d.platform,'unknown') AS platform,COUNT(*) AS n
    FROM deliveries dl JOIN posts p ON p.id=dl.post_id
    LEFT JOIN destinations d ON d.id=dl.destination_id AND ${scope.sql('d')}
    WHERE ${scope.sql('p')} GROUP BY dl.status,COALESCE(d.platform,'unknown')`)
    .bind(...scope.args,...scope.args).all();
  const status = Object.create(null), platform = Object.create(null);
  for (const row of results) {
    status[row.status] = (status[row.status] || 0) + row.n;
    const item = platform[row.platform] ??= { total:0,published:0 };
    item.total += row.n;
    if (row.status === 'published') item.published += row.n;
  }
  return { destinations:(await count('destinations','d')).n,posts:(await count('posts','p')).n,
    deliveries_by_status:status,deliveries_by_platform:platform };
}

function graphCursor(value,subject) {
  if (!value) return;
  if (value.length > 4096) badCursor();
  try {
    const [scope,after] = JSON.parse(atob(value));
    if (scope === subject && typeof after === 'string' && after.length && after.length <= 2048) return after;
  } catch {}
  badCursor();
}

async function liveFeed(db,user,d,op,q,id,provider) {
  const kind = op.fields.q ? 'search' : op.path.includes('mentions') ? 'mentions' : 'feed';
  if (d.platform !== 'threads') reject('platform_unsupported','Pilih akun Threads.',422);
  if (q.status && !['open','ignored','replied'].includes(q.status)) reject('invalid_status','Status mention tidak valid.');
  if (id && kind === 'mentions') return { ...identity(d), ...await mentionState(db,user,d,{ id,status:q.status }) };
  const params = { limit:parseLimit(q.limit,{ fallback:25 }) };
  if (kind === 'search') {
    if (typeof q.q !== 'string' || !q.q.trim() || q.q.length > 100) reject('invalid_query','Isi q dengan 1–100 karakter.');
    params.q = q.q.trim();
    params.search_type = (q.search_type ?? 'top').toUpperCase();
    params.search_mode = (q.search_mode ?? 'keyword').toUpperCase();
    if (!['TOP','RECENT'].includes(params.search_type) || !['KEYWORD','TAG'].includes(params.search_mode)) {
      reject('invalid_search','Pilih top/recent dan keyword/tag.');
    }
    if (q.media_type) {
      params.media_type = q.media_type.toUpperCase();
      if (!['TEXT','IMAGE','VIDEO'].includes(params.media_type)) reject('invalid_search','media_type harus text, image, atau video.');
    }
    if (q.author_username) {
      const author = q.author_username.replace(/^@/, '');
      if (!/^[A-Za-z0-9._]{1,64}$/.test(author)) reject('invalid_search','author_username tidak valid.');
      params.author_username = author;
    }
    for (const key of ['since','until']) {
      if (!q[key]) continue;
      const seconds = /^\d+$/.test(q[key]) ? Number(q[key])
        : Math.floor(Date.parse(q[key]) / 1000);
      if (!Number.isFinite(seconds) || seconds <= 0) reject('invalid_search',key + ' wajib Unix detik atau tanggal ISO.');
      params[key] = seconds;
    }
    if (params.since && params.until && params.since >= params.until) {
      reject('invalid_search','since harus sebelum until.');
    }
  }
  const subject = JSON.stringify([user,d.workspace_id,d.id,kind,q.status,params.q,params.search_type,params.search_mode,params.media_type,params.author_username,params.since,params.until]);
  if (q.cursor) params.after = graphCursor(q.cursor,subject);
  const page = await remote(() => provider.feed(d,kind,params));
  const data = kind === 'mentions' ? await mentionState(db,user,d,{ items:page.data,status:q.status }) : page.data;
  const after = page.after;
  const next = typeof after === 'string' && after.length && after.length <= 2048 && after !== params.after
    ? btoa(JSON.stringify([subject,after])) : null;
  return { ...identity(d),source:'threads',data,next_cursor:next };
}

async function remote(load) {
  try { return await load(); }
  catch (e) {
    const [status,code,message] = platformFailure(e);
    reject(code,message,status);
  }
}

async function perItem(d,load) {
  try { return { ...identity(d),...await load() }; }
  catch (error) {
    const [,code,message] = platformFailure(error);
    return { ...identity(d),insights:null,error:{ code,message } };
  }
}

async function deliveries(db,scope,postId,accountId,q,provider) {
  const limit = parseLimit(q.limit,{ fallback:5,max:5 });
  const after = decodeCursor(q.cursor);
  if (postId) {
    const post = await db.prepare('SELECT id FROM posts p WHERE id=? AND '+scope.sql('p')).bind(postId,...scope.args).first();
    if (!post) missing();
  }
  const where = [scope.sql('p'),scope.sql('d')];
  const args = [...scope.args,...scope.args];
  if (accountId) { where.push('dl.destination_id=?'); args.push(accountId); }
  if (postId) { where.push('dl.post_id=?'); args.push(postId); }
  else {
    where.push("dl.status='published'");
    for (const [key,operator] of [['from','>='],['to','<']]) {
      if (!q[key]) continue;
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(q[key]) ||
          !Number.isFinite(Date.parse(q[key]))) reject('invalid_range','Gunakan waktu ISO 8601 dengan zona waktu.');
      where.push('julianday(dl.published_at)'+operator+'julianday(?)');
      args.push(new Date(q[key]).toISOString());
    }
    if (q.from && q.to && Date.parse(q.from) >= Date.parse(q.to)) reject('invalid_range','from harus sebelum to.');
  }
  if (after) {
    where.push('(dl.created_at,dl.id)<(?,?)');
    args.push(after.created_at,after.id);
  }
  const { results } = await db.prepare(`SELECT dl.id,dl.created_at,dl.status,dl.published_at,dl.post_id,
    dl.provider_message_id,d.id AS destination_id,d.workspace_id,d.user_id,d.connection_id,d.platform,d.chat_id
    FROM deliveries dl JOIN posts p ON dl.post_id=p.id JOIN destinations d ON d.id=dl.destination_id
    WHERE ${where.join(' AND ')} ORDER BY dl.created_at DESC,dl.id DESC LIMIT ?`)
    .bind(...args,limit+1).all();
  const page = pageResult(results,limit,r => r);
  const data = [];
  for (const row of page.data) {
    const { id,created_at,status,published_at,post_id,provider_message_id,destination_id,...destination } = row;
    const d = { ...destination,id:destination_id };
    const metrics = await perItem(d,async () => {
      if (status !== 'published' || !provider_message_id) return {
        insights:null,error:{ code:'missing_receipt',message:'Belum ada bukti publikasi yang dapat dibaca.' },
      };
      return provider.metrics(d,{ post:provider_message_id });
    });
    data.push({ delivery_id:id,post_id,status,published_at,...metrics });
  }
  return { data,next_cursor:page.next_cursor };
}

export function matchAnalytics(method,path) {
  return analyticsOperations.find(op => op.method === method.toLowerCase() && op.pattern.test(path));
}

async function execute({ db,user,spaces,provider,op,path,query,body }) {
  if (!user) reject('unauthorized','API key pengguna diperlukan.',401);
  if (!body || typeof body !== 'object' || Array.isArray(body)) reject('invalid_body','Gunakan objek JSON.');
  const q = Object.assign(Object.create(null),Object.fromEntries(query));
  for (const [key,value] of Object.entries(body)) {
    if (key in q && value !== q[key]) reject('conflicting_parameter','Parameter query dan body berbeda.');
    if (['__proto__','constructor','prototype'].includes(key)) reject('invalid_parameter','Parameter tidak valid.');
    q[key] = value;
  }
  for (const key of Object.keys(q)) {
    if (query.getAll(key).length > 1) reject('duplicate_parameter','Parameter ganda tidak diizinkan.');
    if (key === 'id' && op.path.includes('{id}')) continue; // MCP path argument
    if (!Object.hasOwn(op.fields,key)) reject('unsupported_parameter','Parameter belum didukung untuk operasi ini.');
    if (typeof q[key] !== 'string' || !q[key].trim()) reject('invalid_parameter','Parameter harus berupa teks yang terisi.');
  }
  for (const key of op.required) if (!q[key]) reject('missing_parameter',key+' wajib diisi.');
  const encoded = path.match(op.pattern)[1];
  let id;
  try { if (encoded) id = decodeURIComponent(encoded); } catch { missing(); }
  if (id && q.id && id !== q.id) reject('conflicting_parameter','ID berbeda.');
  const workspace = q.workspace_id === 'main' ? spaces.find(w => w.is_default && w.role === 'owner')?.id : q.workspace_id;
  if (q.workspace_id && !workspace) missing();
  const permission = op.method === 'patch' ? 'inbox:send' : op.method === 'post' ? 'workspace:update' : 'accounts:read';
  const scope = scoped(user,spaces,workspace,permission);
  async function account(value,platform) {
    if (!value && !platform) missing();
    if (value && value.length > 128) missing();
    const { results } = await db.prepare(`SELECT d.* FROM destinations d WHERE ${scope.sql('d')} AND
      ${value ? '(d.id=? OR d.chat_id=?)' : 'd.platform=?'} ORDER BY d.id=? DESC,d.created_at,d.id LIMIT 2`)
      .bind(...scope.args,...(value ? [value,value] : [platform]),value || '').all();
    if (!results.length) missing();
    if (value && results[0].id !== value && results.length > 1) reject('ambiguous_account','Gunakan ID akun BeresKonten.',409);
    return results[0];
  }
  if (op.operationId === 'getInsightsSummary') {
    if (!q.account_ids) return summary(db,scope);
    const ids = [...new Set(q.account_ids.split(',').map(s => s.trim()))];
    if (ids.length > 5 || ids.includes('')) reject('invalid_accounts','Pilih 1–5 akun.');
    const accounts = [];
    for (const value of ids) accounts.push(await account(value));
    const data = [];
    for (const d of accounts) data.push(await perItem(d,() => provider.metrics(d)));
    return { data };
  }
  if (op.operationId === 'getPostInsights') {
    const target = q.account_id ? await account(q.account_id) : null;
    return deliveries(db,scope,id,target?.id,q,provider);
  }
  if (q.account_id && q.destination_id && q.account_id !== q.destination_id) reject('ambiguous_account','Pilih satu akun.');
  const target = op.path.startsWith('/v1/accounts/') ? id : q.account_id || q.destination_id;
  const d = op.operationId === 'getAccountInsights' && target === 'facebook'
    ? await account(null,'facebook') : await account(target,'threads');
  if (op.tag === 'Feed') return liveFeed(db,user,d,op,q,id,provider);
  if (op.operationId === 'listPostInsights') return deliveries(db,scope,null,d.id,q,provider);
  if (op.operationId === 'getAccountAudience') {
    const breakdown = q.breakdown || (d.platform === 'youtube' ? 'age' : 'country');
    if (!op.fields.breakdown.enum.includes(breakdown)) reject('invalid_breakdown','Pilih country, city, age atau gender.');
    return { ...identity(d),breakdown,...await remote(() => provider.metrics(d,{ breakdown, breakdownExplicit:Boolean(q.breakdown) })) };
  }
  if (op.operationId === 'getAccountInsights') {
    return { ...identity(d),...await remote(() => provider.metrics(d,{ detail:true })) };
  }
  return { ...identity(d),...await syncAccount(db,user,d,op.method === 'post',provider.metrics) };
}

export async function analyticsRequest(args) {
  try { return await execute(args); }
  catch (error) {
    if (error instanceof AnalyticsError) throw error;
    if (error.code === 'invalid_limit' || error.code === 'invalid_cursor') {
      throw new AnalyticsError(error.message,error.code,400);
    }
    throw new AnalyticsError('Data belum dapat dibaca. Coba lagi nanti.','analytics_unavailable',503);
  }
}
