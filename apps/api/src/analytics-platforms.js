import { grantList } from './platform-permissions.js';

const unavailable = (code = 'platform_unsupported') => { throw Object.assign(new Error(code), { code }); };
const graph = 'https://graph.facebook.com/v21.0/';
const fields = 'id,username,text,permalink,timestamp';
const metric = {
  threads: ['views,likes,replies,reposts,quotes,followers_count','views,likes,replies,reposts,quotes,shares'],
  instagram: ['reach,profile_views,accounts_engaged,total_interactions','reach,saved,likes,comments,shares,total_interactions'],
};

// Redact upstream transport details. In particular, never forward paging.next or error messages.
export function platformFailure(error) {
  const code = error?.code;
  if (code === 'platform_unsupported') return [422,code,'Metrik ini belum tersedia untuk jenis akun tersebut.'];
  if (code === 'data_unavailable') return [422,code,'Platform belum menyediakan data ini.'];
  if (code === 'rate_limited' || error?.status === 429) return [429,'platform_rate_limited','Batas platform tercapai. Coba lagi nanti.'];
  if (['needs_reauth','missing_permission','forbidden'].includes(code) || [401,403].includes(error?.status)) {
    return [403,'platform_permission_required','Periksa izin aplikasi dan persetujuan platform, lalu hubungkan ulang akun.'];
  }
  return [502,'platform_unavailable','Data platform tidak dapat dibaca. Periksa izin dan coba lagi nanti.'];
}

function checkGrant(conn, name) {
  const scopes = grantList(conn.scope);
  // Legacy tokens can lack grant metadata. A successful official read is authoritative.
  if (scopes.length && !scopes.includes(name)) unavailable('missing_permission');
}

function checked(context,d) {
  if (context.destination?.id !== d.id) unavailable('forbidden');
  return context;
}

function counts(post) {
  return {
    likes:post.likes?.summary?.total_count ?? null,
    comments:post.comments?.summary?.total_count ?? null,
    shares:post.shares?.count ?? null,
  };
}

export function analyticsProviders(env, userId, deps) {
  const { threadsConnection, connectionToken, instagramContext, facebookContext, youtubeContext,
    thGet, igGet, ytGet, graphGetFallback, graphGet, linkedinInsights, pinterestInsights, linkedinAudience, pinterestAudience,
    xInsights, telegramInsights, discordInsights } = deps;
  const enc = encodeURIComponent;
  async function threads(d, scope) {
    if (!d.connection_id || !d.chat_id) unavailable('needs_reauth');
    const conn = await threadsConnection(env,d.connection_id,userId,d);
    if (conn.open_id && String(conn.open_id) !== String(d.chat_id)) unavailable('needs_reauth');
    checkGrant(conn,scope);
    return conn.access_token;
  }

  async function feed(d, kind, params) {
    if (d.platform !== 'threads') unavailable();
    const scope = { search:'threads_keyword_search', mentions:'threads_manage_mentions', feed:'threads_basic' }[kind];
    const token = await threads(d,scope);
    const path = kind === 'search' ? 'keyword_search' : enc(d.chat_id) + (kind === 'mentions' ? '/mentions' : '/threads');
    const selection = kind === 'mentions' ? fields + ',media_type,permalink' : fields + ',media_type,media_url,owner,shortcode,thumbnail_url,children,is_quote_post,topic_tag,link_attachment_url,has_replies,hide_status,reply_audience,poll_attachment,alt_text,is_reply,root_post,replied_to,quoted_post,reposted_post';
    const raw = await thGet(path + '?' + new URLSearchParams({ ...params, fields:selection }),token);
    if (!Array.isArray(raw.data)) unavailable('data_unavailable');
    const data = raw.data.filter(row => row?.id).map(row => {
      const item = {};
      for (const key of selection.split(',')) {
        if (key === 'children' && row.children?.data) item.children = { data:row.children.data.map(child => ({ id:child.id,media_type:child.media_type ?? null,media_url:child.media_url ?? null,thumbnail_url:child.thumbnail_url ?? null })) };
        else if (key !== 'children' && Object.hasOwn(row,key)) item[key] = row[key];
      }
      return item;
    });
    return { data, after:raw.paging?.next ? raw.paging.cursors?.after : null };
  }

  async function metrics(d, { post, breakdown, breakdownExplicit = false, detail = false } = {}) {
    const platform = d.platform;
    if (!['instagram','threads','youtube','linkedin','pinterest','facebook','tiktok','x','telegram','discord'].includes(platform)) unavailable();
    if (!d.chat_id || (platform !== 'telegram' && !d.connection_id)) unavailable('needs_reauth');
    if (breakdown && ['linkedin','pinterest'].includes(platform)) {
      if (breakdownExplicit) unavailable();
      const audience = platform === 'linkedin' ? await linkedinAudience(env,d,userId) : await pinterestAudience(env,d,{ ownerUserId:userId });
      return { insights:audience, audience, demographics_available:false, breakdown_available:false };
    }
    if (breakdown && !['threads','instagram','youtube','facebook'].includes(platform)) unavailable();
    if (platform === 'threads' || platform === 'instagram') {
      const th = platform === 'threads';
      const token = th ? await threads(d,'threads_manage_insights') :
        checked(await instagramContext(env,d.id,userId),d).token;
      const get = th ? thGet : igGet;
      let postMetric = metric[platform][post ? 1 : 0];
      if (!th && post && !breakdown) {
        const kind = await get(enc(post) + '?fields=media_type,media_product_type',token).catch(() => null);
        const product = String(kind?.media_product_type || '').toUpperCase();
        if (product === 'STORY') postMetric = 'views,reach,replies,shares,total_interactions';
        else if (product === 'REELS') postMetric = 'views,reach,likes,comments,shares,saved,total_interactions,ig_reels_avg_watch_time';
        else if (kind) postMetric = 'views,reach,saved,likes,comments,shares,total_interactions';
      }
      const params = new URLSearchParams({ metric:postMetric });
      if (!th && !post) {
        params.set('period',breakdown ? 'lifetime' : 'day');
        params.set('metric_type','total_value');
      }
      if (breakdown) {
        params.set('metric','follower_demographics');
        params.set('breakdown',breakdown);
      }
      const path = enc(post || d.chat_id) + (th && !post ? '/threads_insights?' : '/insights?');
      const profile = detail ? await get(th ? 'me?fields=id,username,name,threads_profile_picture_url,threads_biography'
        : enc(d.chat_id) + '?fields=id,username,name,profile_picture_url,biography,website,followers_count,follows_count,media_count',token).catch(() => null) : null;
      try {
        const { data } = await get(path + params,token);
        if (!Array.isArray(data) || !data.length) unavailable('data_unavailable');
        if (breakdown && !data.some(row => row.total_value?.breakdowns?.some(b => b.results?.length)
            || row.values?.some(v => v.value != null && Object.keys(v.value).length))) unavailable('data_unavailable');
        return { insights:data, ...(detail && { profile, insights_error:null }) };
      } catch (error) {
        if (!profile) throw error;
        return { profile, insights:null, insights_error:platformFailure(error)[2], error_code:platformFailure(error)[1] };
      }
    }
    if (platform === 'youtube') {
      const { token } = checked(await youtubeContext(env,d.id,userId),d);
      if (post) {
        const video = (await ytGet('videos?part=snippet,statistics&id=' + enc(post), token)).items?.[0];
        if (!video?.statistics || video.snippet?.channelId !== d.chat_id) unavailable('data_unavailable');
        return { insights:video.statistics };
      }
      const dimension = { age:'ageGroup', gender:'gender', country:'country' }[breakdown];
      if (breakdown && !dimension) unavailable();
      const end = new Date().toISOString().slice(0,10);
      const start = new Date(Date.now()-27*86400000).toISOString().slice(0,10);
      const q = new URLSearchParams({ ids:'channel==MINE', startDate:start, endDate:end,
        metrics:dimension === 'country' ? 'views,estimatedMinutesWatched,averageViewDuration' : dimension ? 'viewerPercentage' : 'views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,comments,shares',
        dimensions:dimension || 'day', sort:dimension === 'country' ? '-views' : dimension || 'day', ...(dimension === 'country' ? { maxResults:'25' } : {}) });
      const channel = detail ? (await ytGet('channels?part=snippet,statistics,contentDetails,status&mine=true',token).catch(() => null))?.items?.[0] : null;
      try {
        const data = await graphGet('https://youtubeanalytics.googleapis.com/v2/reports?' + q,token);
        if (!data.rows?.length) unavailable('data_unavailable');
        return { insights:data.rows, column_headers:data.columnHeaders, start_date:start, end_date:end,
          ...(detail && { channel, insights_error:null }) };
      } catch (error) {
        if (!channel) throw error;
        return { channel, insights:null, insights_error:platformFailure(error)[2], error_code:platformFailure(error)[1] };
      }
    }
    if (platform === 'tiktok') {
      const token = await connectionToken(env,'tiktok',{ connectionId:d.connection_id,ownerUserId:userId,destination:d });
      if (!token) unavailable('needs_reauth');
      const tiktok = async (path,options = {}) => {
        const response = await fetch('https://open.tiktokapis.com'+path,{
          ...options,headers:{ authorization:'Bearer '+token,...(options.body ? { 'content-type':'application/json' } : {}) },
          redirect:'error',signal:AbortSignal.timeout(10000),
        });
        const result = await response.json().catch(() => null);
        if (response.status === 429 || result?.error?.code === 'rate_limit_exceeded') unavailable('rate_limited');
        if ([401,403].includes(response.status) || ['access_token_invalid','scope_not_authorized'].includes(result?.error?.code)) unavailable('needs_reauth');
        if (!response.ok || result?.error?.code !== 'ok') unavailable('unknown');
        return result;
      };
      if (post) {
        // Delivery menyimpan publish_id, bukan ID video. Petakan lewat status
        // resmi TikTok dulu; jangan pernah memakai publish_id sebagai video_id.
        const status = await tiktok('/v2/post/publish/status/fetch/',{
          method:'POST',body:JSON.stringify({ publish_id:String(post) }),
        });
        const mapped = status.data?.publicaly_available_post_id || status.data?.publicly_available_post_id || status.data?.post_id;
        const videoId = String(Array.isArray(mapped) ? mapped[0] || '' : mapped || '');
        if (!videoId) unavailable('data_unavailable');
        const query = await tiktok('/v2/video/query/?fields=id,title,create_time,share_url,video_description,duration,like_count,comment_count,share_count,view_count',{
          method:'POST',body:JSON.stringify({ filters:{ video_ids:[videoId] } }),
        });
        const video = query.data?.videos?.find(row => String(row?.id) === videoId);
        if (!video) unavailable('data_unavailable');
        const insights = {};
        for (const key of ['view_count','like_count','comment_count','share_count']) {
          if (Number.isFinite(video[key])) insights[key] = video[key];
        }
        if (!Object.keys(insights).length) unavailable('data_unavailable');
        return { insights,platform_post_id:videoId,
          post:{ id:videoId,title:video.title ?? null,share_url:video.share_url ?? null,create_time:video.create_time ?? null } };
      }
      const result = await tiktok('/v2/user/info/?fields=open_id,follower_count,following_count,likes_count,video_count');
      const account = result.data?.user;
      if (account?.open_id !== d.chat_id) unavailable('data_unavailable');
      const insights = {};
      for (const key of ['follower_count','following_count','likes_count','video_count']) {
        if (Number.isFinite(account[key])) insights[key] = account[key];
      }
      if (!Object.keys(insights).length) unavailable('data_unavailable');
      return { insights };
    }
    if (platform === 'linkedin') {
      const data = await linkedinInsights(env,d,post,userId);
      if (data.available === false) unavailable();
      if (post ? data.likes == null && data.comments == null : !data.statistics?.length) unavailable('data_unavailable');
      return { insights:post ? { likes:data.likes, comments:data.comments } : data.statistics };
    }
    if (platform === 'x') {
      if (!xInsights) unavailable();
      const data = await xInsights(env,d,{ postId:post || null },userId);
      if (post) {
        const m = data.post?.public_metrics;
        if (!m) unavailable('data_unavailable');
        return { insights:m, note:data.note || null };
      }
      const insights = { ...(data.profile?.public_metrics || {}), recent_totals:data.recent_totals,
        recent_posts_count:data.recent_posts_count, impression_coverage:data.impression_coverage };
      if (!Object.keys(data.profile?.public_metrics || {}).length && !data.recent_posts_count) unavailable('data_unavailable');
      return { insights, note:data.note || null };
    }
    if (platform === 'telegram') {
      // Bot API tidak menyediakan view/insight post; hanya member count
      // resmi + delivery lokal. Post tunggal dinyatakan tidak tersedia.
      if (post) unavailable('data_unavailable');
      if (!telegramInsights) unavailable();
      const data = await telegramInsights(env,d,userId);
      return { insights:{ member_count:data.member_count, local_deliveries:data.local_deliveries,
        views_available:false }, note:data.note };
    }
    if (platform === 'discord') {
      if (!discordInsights) unavailable();
      const data = await discordInsights(env,d,userId);
      if (post) {
        const msg = (data.recent_messages || []).find((m) => String(m.id) === String(post));
        if (!msg) unavailable('data_unavailable');
        return { insights:{ reactions:msg.reactions, views_available:false }, note:data.note };
      }
      return { insights:{ guild:data.guild, recent_reaction_total:data.recent_reaction_total,
        views_available:false }, note:data.note };
    }
    if (platform === 'pinterest') {
      const { analytics, start_date, end_date } = await pinterestInsights(env,d,{ pin_id:post, ownerUserId:userId });
      if (!analytics || !Object.keys(analytics).length) unavailable('data_unavailable');
      return { insights:analytics, start_date, end_date };
    }
    const { pageId, token, metaToken } = checked(await facebookContext(env,d.id,userId),d);
    const fb = path => graphGetFallback(graph + enc(post || pageId) + path,token,metaToken);
    if (breakdown) {
      // Meta menghapus demografi umur/gender Fanspage; negara/kota
      // follower adalah yang masih dibuka resmi.
      const name = { country:'page_follows_country', city:'page_follows_city' }[breakdown];
      if (!name) unavailable();
      const { data } = await fb(`/insights?metric=${name}&period=lifetime`);
      if (!data?.length || !data.some(row => row.values?.some(v => v.value && Object.keys(v.value).length))) {
        unavailable('data_unavailable');
      }
      return { insights:data };
    }
    const engagement = 'shares,likes.limit(0).summary(true),comments.limit(0).summary(true)';
    if (post) {
      const insights = counts(await fb('?fields=' + engagement));
      if (Object.values(insights).every(v => v == null)) unavailable('data_unavailable');
      return { insights };
    }
    const extra = {};
    if (detail) {
      extra.page = await fb('?fields=id,name,username,about,description,category,category_list,link,website,phone,emails,location{city,country},followers_count,fan_count,talking_about_count,were_here_count,overall_star_rating,rating_count,picture{url},cover{source},is_published,verification_status').catch(() => null);
      const posts = (await fb('/published_posts?fields=id,message,created_time,permalink_url,' + engagement + '&limit=25').catch(() => null))?.data;
      extra.posts = posts?.map(p => ({ id:p.id, message:p.message, created_time:p.created_time, permalink_url:p.permalink_url, ...counts(p) })) ?? null;
      extra.totals = posts ? { posts:posts.length } : null;
      if (posts) for (const key of ['likes','comments','shares']) {
        extra.totals[key] = extra.posts.every(p => typeof p[key] === 'number') ? extra.posts.reduce((sum,p) => sum+p[key],0) : null;
      }
    }
    try {
      const { data } = await fb('/insights?metric=page_media_view,page_post_engagements,page_views_total,page_follows&period=day');
      if (!data?.length) unavailable('data_unavailable');
      return { insights:data, ...(detail && { ...extra, page_insights:data, page_insights_error:null }) };
    } catch (error) {
      if (!extra.page && !extra.posts) throw error;
      return { ...extra, page_insights:null, page_insights_error:platformFailure(error)[2], error_code:platformFailure(error)[1] };
    }
  }
  return { metrics, feed };
}
