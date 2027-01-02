// A request is not a grant. Missing scope data stays unknown even after OAuth.
export const reconnectMessage='Akses platform perlu diperbarui. Buka Akun sosial dan hubungkan ulang akun yang sama.';
export function grantList(value) {
  if (Array.isArray(value)) value=value.filter(s=>typeof s==='string').join(' ');
  return typeof value==='string'?[...new Set(value.split(/[,\s]+/).filter(Boolean))]:[];
}
export function requestedScopes(override,allowed,separator=' ',required='') {
  const supported=grantList(allowed);
  if (!override) return supported.join(separator);
  const filtered=grantList(override).filter(key=>supported.includes(key));
  if (!filtered.length || grantList(required).some(key=>!filtered.includes(key))) throw Object.assign(new Error('Konfigurasi izin platform tidak sesuai.'),{status:503});
  return filtered.join(separator);
}
export function expiryMs(value) {
  if (!value) return null;
  const n=Number(value);
  const ms=Number.isFinite(n)?(n>1e12?n:n*1000):Date.parse(value);
  return Number.isFinite(new Date(ms).getTime())?ms:null;
}
export function publishingAccess(destination,conn,now=Date.now()) {
  // Telegram: izin bot per chat divalidasi live (getChatMember); destination
  // lama tanpa koneksi memakai bot operator, aksesnya 'unknown' sampai kirim.
  if (destination.platform==='telegram') return conn?'check':(destination.connection_id?'reconnect':'unknown');
  if (!conn) return destination.connection_id?'reconnect':'unknown';
  const expiry=expiryMs(conn.expires_at);
  const refreshable=!!conn.refresh_token && ['youtube','linkedin','pinterest','tiktok','x','discord'].includes(destination.platform);
  if (expiry!==null && expiry<=now && !refreshable) return 'reconnect';
  if (conn.has_token===0 && !refreshable) return 'reconnect';
  const scopes=grantList(conn.scope);
  const required={
    tiktok:'video.publish',threads:'threads_content_publish',pinterest:'pins:write',
    linkedin:String(destination.chat_id||'').startsWith('urn:li:organization:')?'w_organization_social':'w_member_social',
    youtube:'https://www.googleapis.com/auth/youtube.upload',
    x:'tweet.write',discord:'bot'
  }[destination.platform];
  if (!required || !scopes.length) return 'unknown';
  if (destination.platform==='youtube' && scopes.some(item=>['https://www.googleapis.com/auth/youtube','https://www.googleapis.com/auth/youtube.force-ssl'].includes(item))) return 'check';
  if (!scopes.includes(required)) return 'reconnect';
  // Legacy rows can contain requested scopes. Only the provider can confirm live access.
  return 'check';
}
export async function guardPublishing(db,dest) {
  const platform=['facebook','instagram'].includes(dest.platform)?'meta':dest.platform;
  const cols='platform,user_id,workspace_id,scope,expires_at,length(refresh_token)>0 AS refresh_token,coalesce(length(access_token),0)>0 AS has_token';
  const row=dest.connection_id
    ? await db.prepare(`SELECT ${cols} FROM connections WHERE id=?`).bind(dest.connection_id).first()
    : dest.user_id ? await db.prepare(`SELECT ${cols} FROM connections WHERE platform=? AND user_id=? ORDER BY created_at DESC LIMIT 1`).bind(platform,dest.user_id).first() : null;
  if (!row) {
    // Telegram lama tanpa connection_id memakai bot operator global;
    // dispatcher yang menolak jujur bila token operator belum dipasang.
    if (dest.platform==='telegram' && !dest.connection_id) return;
    if (dest.connection_id || dest.user_id) throw Object.assign(new Error(reconnectMessage),{code:'needs_reauth',status:403});
    return;
  }
  if (row.platform!==platform || (dest.user_id && row.user_id && row.user_id!==dest.user_id) ||
      (dest.workspace_id && row.workspace_id && row.workspace_id!==dest.workspace_id))
    throw Object.assign(new Error(reconnectMessage),{code:'needs_reauth',status:403});
  if (publishingAccess(dest,row)==='reconnect') throw Object.assign(new Error(reconnectMessage),{code:'needs_reauth',status:403});
}
