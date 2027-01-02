// Shared by REST discovery, OpenAPI and MCP. No provider credentials in tool arguments.
const id = { type:'string', minLength:1, maxLength:128 };
const page = { cursor:{ type:'string', maxLength:4096 }, limit:{ type:'integer', minimum:1, maximum:100 } };
const date = { type:'string', format:'date-time', description:'Waktu publikasi ISO 8601 dengan zona waktu' };
const metricsPage = { ...page, limit:{ ...page.limit, maximum:5 } };
const choice = (...values) => ({ type:'string', enum:values });
const status = choice('open','ignored','replied');
const search = {
  q:{ type:'string', minLength:1, maxLength:100 },
  search_mode:choice('keyword','tag'), search_type:choice('top','recent'), limit:page.limit,
  media_type:choice('text','image','video'),
  author_username:{ type:'string', minLength:1, maxLength:64 },
  since:{ type:'string', description:'Unix detik atau tanggal ISO' },
  until:{ type:'string', description:'Unix detik atau tanggal ISO' },
};
const feed = { account_id:id, destination_id:id, ...page };
const routes = [
  ['get','/v1/accounts/{id}/insights','getAccountInsights','account_insights','Insight akun dari platform'],
  ['get','/v1/accounts/{id}/post-insights','listPostInsights','list_post_insights','Performa delivery terbit per akun',{ ...metricsPage, from:date, to:date }],
  ['get','/v1/posts/{id}/insights','getPostInsights','post_insights','Insight per tujuan post BeresKonten',{ ...metricsPage, account_id:id }],
  ['get','/v1/accounts/{id}/audience','getAccountAudience','account_audience','Audiens/demografi pengikut yang tersedia; LinkedIn Page/Pinterest memberi ringkasan resmi tanpa demografi karangan',{ breakdown:choice('country','city','age','gender') }],
  ['get','/v1/insights/summary','getInsightsSummary','insights_summary','Ringkasan lokal atau insight langsung per account_ids (maksimal 5)',{ account_ids:{ type:'string', description:'ID akun dipisahkan koma' } }],
  ['post','/v1/insights/sync','syncInsights','sync_insights','Sinkronkan metrik akun sekarang, tanpa penerbitan',{ account_id:id },['account_id']],
  ['get','/v1/insights/sync','getInsightSync','get_insight_sync','Status sinkronisasi terakhir akun',{ account_id:id },['account_id']],
  ['get','/v1/insights/status','getInsightStatus',null,'Alias status sinkronisasi',{ account_id:id },['account_id']],
  ['get','/v1/feed','getFeed','list_feed','Post Threads milik akun terhubung',feed],
  ['get','/v1/accounts/{id}/threads/search','searchThreads','search_threads','Cari post publik Threads dengan izin pencarian',search,['q']],
  ['get','/v1/feed/search','searchFeed',null,'Cari post publik melalui akun Threads',{ account_id:id, ...search },['account_id','q']],
  ['get','/v1/mentions','listMentions','list_mentions','Mention Threads langsung, filter status lokal per halaman',{ ...feed, status }],
  ['patch','/v1/mentions/{id}','updateMention','update_mention_status','Ubah penanda lokal mention tanpa membalas',{ account_id:id, status },['account_id','status']],
];

export const analyticsOperations = routes.map(([method,path,operationId,name,summary,fields={},required=[]]) => ({
  method,path,operationId,name,summary,fields:{ workspace_id:id,...fields },required,
  tag:/feed|mentions|threads/.test(path) ? 'Feed' : 'Insights',
  pattern:new RegExp('^' + path.replace('{id}','([^/]+)') + '$'),
}));

export const analyticsTools = analyticsOperations.filter(op => op.name).map(op => ({
  name:op.name, description:op.summary, inputSchema:{
    type:'object', properties:{ ...(op.path.includes('{id}') ? { id } : {}), ...op.fields },
    required:op.path.includes('{id}') ? ['id',...op.required] : op.required,
  },
}));

export function analyticsRoute(name,args) {
  const op = analyticsOperations.find(item => item.name && item.name === name);
  if (!op) return null;
  if (op.path.includes('{id}') && (typeof args.id !== 'string' || !args.id || /^(?:\.|\.\.)$|[/\\]/.test(args.id))) return null;
  return [op.method.toUpperCase(), op.path.replace('{id}',encodeURIComponent(args.id || ''))];
}

export function describeAnalytics(op,entry) {
  if (!op.fields) return;
  const read = op.method === 'get';
  entry['x-api-key-scope'] = read ? 'read' : 'write';
  if (read) {
    for (const [name,schema] of Object.entries(op.fields)) {
      entry.parameters.push({ name, in:'query', required:op.required.includes(name), schema });
    }
  } else {
    entry.requestBody = { required:true, content:{ 'application/json':{
      schema:{ type:'object', properties:op.fields, required:op.required },
    } } };
  }
  const properties = { account_id:id, platform:{ type:'string' }, status:{ type:'string' } };
  if (op.operationId === 'getInsightsSummary') Object.assign(properties,{
    destinations:{ type:'integer' }, posts:{ type:'integer' }, deliveries_by_platform:{ type:'object' },
    deliveries_by_status:{ type:'object' }, data:{ type:'array',items:{ type:'object' } },
  });
  if (['getAccountInsights','getAccountAudience'].includes(op.operationId)) {
    properties.insights = { type:['object','array','null'] };
    properties.error_code = { type:'string' };
  }
  if (op.fields.cursor || op.fields.q) Object.assign(properties,{
    data:{ type:'array', items:{ type:'object' } }, next_cursor:{ type:['string','null'] },
  });
  if (['listPostInsights','getPostInsights'].includes(op.operationId)) {
    properties.data.items.properties = {
      delivery_id:id, post_id:id, account_id:id, platform:{ type:'string' },
      published_at:{ type:['string','null'] }, status:{ type:'string' },
      insights:{ type:['array','object','null'] },
      error:{ type:'object',properties:{ code:{ type:'string' },message:{ type:'string' } } },
    };
  }
  if (op.path.startsWith('/v1/insights/') && op.fields.account_id) Object.assign(properties,{
    status:choice('never_run','running','interrupted','completed','failed'),
    started_at:{ type:['string','null'] }, finished_at:{ type:['string','null'] },
    result:{ type:['object','array','null'] }, error_code:{ type:['string','null'] },
  });
  entry.responses[200].content['application/json'].schema = { type:'object', properties };
  entry.responses[502] = { description:'Platform gagal atau respons tidak valid' };
  entry.responses[503] = { description:'Penyimpanan sementara tidak tersedia' };
}
