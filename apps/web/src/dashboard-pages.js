import { nextQueueSlot, listPostingTimes } from '../../api/src/profile-prefs.js';
import { listIdeas, createIdea, createIdeaColumn, moveIdea, updateIdea, deleteIdea, ideaToPost } from '../../api/src/ideas.js';
import { calendarPosts, importPostsCsv } from '../../api/src/calendar.js';
import { listLinks, createLink, updateLink, deleteLink, linkStats } from '../../api/src/links.js';
import { listAutomations, createAutomation, updateAutomation, deleteAutomation, listAutomationRuns } from '../../api/src/automations.js';
import { dashboardHomeHtml } from './dashboard-home.js';

export const pages = new Map([
  ['/dashboard','overview'], ['/dashboard/compose','compose'], ['/dashboard/queue','queue'],
  ['/dashboard/calendar','calendar'], ['/dashboard/ideas','ideas'], ['/dashboard/links','links'],
  ['/dashboard/inbox','inbox'], ['/dashboard/stats','stats']
]);

// HTML form bindings only. Ownership and validation stay in the domain modules.
export async function dashboardPage(env, request, url, model, csrfGuard) {
  const page = pages.get(url.pathname);
  const uid = model.user.id;
  const q = url.searchParams;
  const ws = q.get('workspace_id') || undefined;
  const data = { ...model, page, ok: q.has('ok'), month: q.get('month') };
  let status = 200;
  try {
    if (request.method === 'POST') {
      if (!await csrfGuard(env, request, url)) return new Response('Permintaan ditolak.', {status:403});
      const form = await request.formData();
      const field = key => String(form.get(key) || '');
      const scope = { workspace_id: field('workspace_id') || undefined };
      const id = field('id');
      switch (page + '/' + field('action')) {
        case 'ideas/column': await createIdeaColumn(env, uid, {...scope,name:field('name')}); break;
        case 'ideas/add': await createIdea(env, uid, {...scope,text:field('text'),column_id:field('column_id')}); break;
        case 'ideas/edit':
          await updateIdea(env, uid, id, {...scope, text:field('text'), column_id:field('column_id')});
          break;
        case 'ideas/delete':
          await deleteIdea(env, uid, id, scope.workspace_id);
          break;
        case 'ideas/draft':
          await ideaToPost(env, uid, id, {...scope, text:field('text'),
            destination_ids:form.getAll('destination_ids').map(String).filter(Boolean)});
          break;
        case 'ideas/move': await moveIdea(env, uid, id, {...scope,column_id:field('column_id')}); break;
        case 'links/create':
        case 'links/update': {
          const input = {...scope, url:field('url').trim(), title:field('title').trim(), slug:field('slug').trim()};
          const editing = field('action') === 'update';
          data.linkForm = {...input, id:editing ? id : ''};
          const saved = editing ? await updateLink(env,uid,id,input,url.origin)
            : await createLink(env,uid,input,url.origin);
          url.searchParams.set('saved',saved.id);
          break;
        }
        case 'links/delete':
          await deleteLink(env,uid,id,scope.workspace_id);
          url.searchParams.delete('saved');
          url.searchParams.delete('link');
          break;
        case 'inbox/create': await createAutomation(env, uid, {...scope,
          name:field('name')||undefined, platform:field('platform')||'instagram',
          destination_id:field('destination_id')||null, keyword:field('keyword'),
          match_type:field('match_type')||'contains', dm_text:field('dm_text')||field('reply'),
          link_url:field('link_url')||null, public_reply_text:field('public_reply_text')||null,
          post_id:field('post_id')||null, enabled:field('enabled') !== '0'}); break;
        case 'inbox/update': await updateAutomation(env, uid, id, {...scope,
          name:field('name'), platform:field('platform')||undefined,
          destination_id:field('destination_id')||null, keyword:field('keyword')||undefined,
          match_type:field('match_type')||undefined, dm_text:field('dm_text')||field('reply')||undefined,
          link_url:field('link_url')||null, public_reply_text:field('public_reply_text')||null,
          post_id:field('post_id')||null}); break;
        case 'inbox/delete': await deleteAutomation(env, uid, id, scope.workspace_id); break;
        case 'inbox/toggle': await updateAutomation(env, uid, id, {...scope,enabled:field('enabled') === '1'}); break;
        case 'calendar/import': {
          const file = form.get('csv');
          if (!file?.size || !file.text) return new Response('Pilih berkas CSV.', {status:400});
          const result = await importPostsCsv(env, uid, {csv:await file.text(),workspace_id:ws});
          url.searchParams.set('created',result.created);
          url.searchParams.set('failed',result.failed);
          url.searchParams.set('rows',result.rows.filter(r=>r.status==='failed').slice(0,20).map(r=>r.row).join(','));
          break;
        }
        default: return new Response('Aksi tidak tersedia.', {status:405});
      }
      if (page === 'links') {
        url.searchParams.set('result',field('action'));
        if (scope.workspace_id) url.searchParams.set('workspace_id',scope.workspace_id);
      }
      if (page === 'ideas') {
        url.searchParams.set('result',field('action'));
        if (scope.workspace_id) url.searchParams.set('workspace_id',scope.workspace_id);
      }
      url.searchParams.set('ok','1');
      return Response.redirect(url.href,303);
    }
    if (page === 'ideas') {
      data.board = await listIdeas(env,uid,ws);
      data.ideaResult = q.get('result');
    }
    if (page === 'compose' && data.destinations?.length) {
      try {
        data.slot = await nextQueueSlot(env, uid, ws || 'main');
      } catch (err) {
        data.queueMessage = err.code === 'no_posting_times' ? 'Belum ada jam posting di workspace ini.' :
          err.code === 'queue_full' ? 'Semua slot dalam 60 hari ke depan sudah terisi.' :
          'Slot antrean belum dapat dimuat. Muat ulang halaman atau pilih waktu sendiri.';
      }
      data.times = await listPostingTimes(env, uid, ws || 'main').catch(() => null);
    }
    if (page === 'stats') {
      // Use the full session-scoped period, never the first paginated queue page.
      const days = [7,14,30,90].includes(Number(q.get('days'))) ? Number(q.get('days')) : 30;
      const today = new Date(Date.now()+7*3600000).toISOString().slice(0,10);
      const end = Date.parse(today+'T00:00:00+07:00') + 86400000;
      const from = new Date(end-days*86400000).toISOString();
      const to = new Date(end).toISOString();
      data.statsFilter = {days, platform:q.get('platform') || '', account:q.get('account') || '', ws,
        start:new Date(end-days*86400000+7*3600000).toISOString().slice(0,10), today};
      data.statsPosts = (await calendarPosts(env,{ownerUserId:uid,workspace_id:ws,from,to,timezone:'Asia/Jakarta'})).data;
    }
    if (page === 'links') {
      data.linkResult = q.get('result');
      data.savedLink = q.get('saved');
      data.links = await listLinks(env,uid,ws,url.origin);
      if (q.get('link')) data.detail = await linkStats(env,uid,q.get('link'),{workspace_id:ws,origin:url.origin,days:30});
    }
    if (page === 'inbox') {
      data.rules = await listAutomations(env,uid,ws);
      data.runs = await listAutomationRuns(env,uid,{workspace_id:data.rules.workspace_id,limit:50});
      data.automationAccounts = (model.destinations||[]).filter(d=>['instagram','facebook','tiktok'].includes(d.platform));
    }
    if (page === 'calendar') {
      if (!/^\d{4}-(0[1-9]|1[012])$/.test(data.month)) data.month = new Date(Date.now()+7*3600000).toISOString().slice(0,7);
      data.calendar = await calendarPosts(env,{ownerUserId:uid,workspace_id:ws,date:data.month+'-01',view:'month'});
      if (q.has('created')) data.report = {created:Number(q.get('created')),failed:Number(q.get('failed')),rows:q.get('rows')};
    }
  } catch (err) {
    status = err.status >= 400 && err.status < 500 ? err.status : 500;
    data.error = status === 500 ? 'Permintaan gagal. Muat ulang halaman dan coba lagi.' : err.message;
  }
  return new Response(dashboardHomeHtml(data),{status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'private, no-store'}});
}
