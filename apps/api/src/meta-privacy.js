// Privacy callbacks are authenticated by the provider, not a login cookie.
// Neither the signed payload nor the provider ID is kept in the receipt.
const bytes = new TextEncoder();
const headers = {
  'cache-control':'private, no-store', 'referrer-policy':'no-referrer',
  'x-robots-tag':'noindex, nofollow', 'x-content-type-options':'nosniff',
};
const result = (data,status=200) => Response.json(data,{status,headers});
const reject = () => result({error:'invalid_signed_request'},400);
const receiptTTL = 30*86400;
const statusPath = '/auth/meta/deletion-status';
const callback = /^\/auth\/(meta|threads)\/(deauthorize|data-deletion)$/;
const hex = buffer => Array.from(new Uint8Array(buffer),n=>n.toString(16).padStart(2,'0')).join('');

function decode(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error();
  const raw=value.replaceAll('-','+').replaceAll('_','/');
  const binary=atob(raw);
  if (btoa(binary).replace(/=+$/,'')!==raw) throw new Error();
  return Uint8Array.from(binary,c=>c.charCodeAt(0));
}

export function providerId(value) {
  if (typeof value!=='string' && !Number.isSafeInteger(value)) return null;
  return /^[1-9]\d{0,31}$/.test(String(value)) ? String(value) : null;
}

async function verify(request,secret,appId,platform,now) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded') return;
  const raw=await request.text();
  if (raw.length>16384) return;
  const fields=new URLSearchParams(raw).getAll('signed_request');
  if (fields.length!==1) return;
  const parts=fields[0].split('.');
  if (parts.length!==2 || parts[0].length!==43) return;
  const [sig,body]=parts;
  const key=await crypto.subtle.importKey('raw',bytes.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if (!await crypto.subtle.verify('HMAC',key,decode(sig),bytes.encode(body))) return;
  const p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decode(body)));
  const subject=providerId(p.user_id);
  if (!subject || p.algorithm!=='HMAC-SHA256' || (p.app_id!=null && String(p.app_id)!==String(appId))) return;
  if (!Number.isSafeInteger(p.issued_at) || p.issued_at<now-86400 || p.issued_at>now+300) return;
  if (p.expires!=null && (!Number.isSafeInteger(p.expires) || (p.expires!==0 && p.expires<=now))) return;
  // Both actions have the same cleanup policy. Replaying across paths cannot delete a new grant.
  const fingerprint=hex(await crypto.subtle.digest('SHA-256',bytes.encode(platform+':'+sig)));
  return {subject,fingerprint,cutoff:new Date((p.issued_at+1)*1000).toISOString()};
}

async function purge(db,platform,{subject,fingerprint,cutoff},now) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS meta_privacy_receipts(
    fingerprint TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL)`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_meta_privacy_expiry ON meta_privacy_receipts(expires)').run();
  const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(r=>r.name));
  const code=crypto.randomUUID().replaceAll('-','');
  const batch=[
    db.prepare('DELETE FROM meta_privacy_receipts WHERE expires<=?').bind(now),
    db.prepare('INSERT OR IGNORE INTO meta_privacy_receipts(fingerprint,code,expires) VALUES(?,?,?)')
      .bind(fingerprint,code,now+receiptTTL),
  ];
  // Each DELETE must see this attempt's fresh code. D1 batch rolls back the receipt
  // and all child deletes on any schema/storage error, even during concurrent retries.
  const connections=`SELECT c.id FROM connections c WHERE c.platform=? AND c.open_id=?
    AND julianday(c.created_at)<julianday(?)`;
  const allowed=platform==='meta'?"'facebook','instagram'":"'threads'";
  // A Page and IG destination can share a grant even after one moves
  // to a second workspace belonging to the same owner.
  const workspace=tables.has('workspaces')
    ? '(d.workspace_id IS owner.workspace_id OR EXISTS(SELECT 1 FROM workspaces w WHERE w.id=d.workspace_id AND w.user_id=owner.user_id))'
    : 'd.workspace_id IS owner.workspace_id';
  const targets=`SELECT d.id FROM destinations d JOIN connections owner ON owner.id=d.connection_id
    WHERE d.connection_id IN (${connections}) AND d.platform IN (${allowed})
    AND d.user_id=owner.user_id AND ${workspace}`;
  function remove(table,condition) {
    if (!tables.has(table)) return;
    batch.push(db.prepare(`DELETE FROM ${table} WHERE (${condition})
      AND EXISTS(SELECT 1 FROM meta_privacy_receipts WHERE code=?)`).bind(platform,subject,cutoff,code));
  }
  if (tables.has('connections')) {
    const cols=(await db.prepare('PRAGMA table_info(connections)').all()).results;
    if (cols.some(c=>c.name==='open_id')) {
      if (tables.has('destinations')) {
        const linked=`destination_id IN (${targets})`;
        if (tables.has('engagement_conversations')) {
          remove('engagement_messages',`conversation_id IN (SELECT id FROM engagement_conversations WHERE ${linked})`);
        }
        for (const table of ['engagement_messages','engagement_conversations','engagement_comments']) remove(table,linked);
        if (tables.has('automations')) {
          remove('automation_runs',`automation_id IN (SELECT id FROM automations WHERE ${linked})`);
          remove('automations',linked);
        }
        for (const table of ['insight_history','insight_latest','thread_mention_state'])
          remove(table,`json_extract(CASE WHEN json_valid(subject) THEN subject END,'$[2]') IN (${targets})`);
        // Inbound events predate workspace attribution. Only erase an exclusive asset.
        if (platform==='meta') remove('inbox_events',`EXISTS(SELECT 1 FROM destinations a
          WHERE a.id IN (${targets}) AND a.chat_id=inbox_events.account_id
          AND a.platform=CASE WHEN inbox_events.platform='page' THEN 'facebook' ELSE inbox_events.platform END
          AND NOT EXISTS(SELECT 1 FROM destinations b WHERE b.platform=a.platform
            AND b.chat_id=a.chat_id AND b.id<>a.id))`);
        remove('deliveries',linked);
        remove('destinations',`id IN (${targets})`);
      }
      remove('connections',`id IN (${connections})`);
    }
  }
  batch.push(db.prepare('SELECT code FROM meta_privacy_receipts WHERE fingerprint=?').bind(fingerprint));
  const responses=await db.batch(batch);
  return responses.at(-1).results[0].code;
}

async function status(db,url,now) {
  const codes=url.searchParams.getAll('code');
  const found=codes.length===1 && /^[a-f0-9]{32}$/.test(codes[0]) &&
    await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='meta_privacy_receipts'").first() &&
    await db.prepare('SELECT 1 FROM meta_privacy_receipts WHERE code=? AND expires>?').bind(codes[0],now).first();
  const heading=found?'Permintaan diproses':'Status tidak tersedia';
  const detail=found?'Penghapusan data lokal yang dapat dicocokkan telah selesai. Untuk koneksi lama atau aset bersama, hubungi pengelola jika perlu pemeriksaan lebih lanjut.':
    'Periksa tautan konfirmasi. Status tersedia selama 30 hari.';
  return new Response(`<!doctype html><html lang="id"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>${heading} · BeresKonten</title>
    <style>html{color-scheme:light dark}main{font:1rem/1.6 system-ui;max-width:38rem;margin:10vh auto;padding:1rem}a{display:inline-block;padding:.8rem 0}</style>
    <main><strong>BeresKonten</strong><h1>${heading}</h1><p>${detail}</p>
    <a href="/privacy#kontak">Kebijakan privasi dan kontak</a></main></html>`,
    {status:found?200:404,headers:{...headers,'content-type':'text/html; charset=utf-8'}});
}

export async function metaPrivacy(request,env,path) {
  const match=callback.exec(path);
  if (!match && path!==statusPath) return null;
  if (request.method!==(match?'POST':'GET')) return result({error:'method_not_allowed'},405);
  const now=Math.floor(Date.now()/1000);
  try {
    if (!match) return await status(env.DB,new URL(request.url),now);
    const [,platform,action]=match;
    const secret=platform==='meta'?env.META_APP_SECRET:env.THREADS_APP_SECRET;
    const appId=platform==='meta'?(env.META_APP_ID || '1602644126258566'):(env.THREADS_APP_ID || '1014777031485905');
    if (typeof secret!=='string' || !secret.trim()) return result({error:'callback_unavailable'},503);
    const verified=await verify(request,secret,appId,platform,now).catch(()=>null);
    if (!verified) return reject();
    const code=await purge(env.DB,platform,verified,now);
    if (action==='deauthorize') return result({success:true});
    return result({url:'https://bereskonten.pages.dev'+statusPath+'?code='+code,confirmation_code:code});
  } catch { return result({error:'callback_unavailable'},503); }
}
