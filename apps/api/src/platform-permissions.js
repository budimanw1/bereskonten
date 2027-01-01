// A request is not a grant. Missing scope data stays unknown even after OAuth.
export const reconnectMessage='Akses platform perlu diperbarui. Buka Akun sosial dan hubungkan ulang akun yang sama.';
export function grantList(value) {
  if (Array.isArray(value)) value=value.filter(s=>typeof s==='string').join(' ');
  return typeof value==='string'?[...new Set(value.split(/[,\s]+/).filter(Boolean))]:[];
}
export function requestedScopes(override,allowed,separator=' ') {
  const supported=grantList(allowed);
  if (!override) return supported.join(separator);
  const filtered=grantList(override).filter(key=>supported.includes(key));
  if (!filtered.length) throw Object.assign(new Error('Konfigurasi izin platform tidak sesuai.'),{status:503});
  return filtered.join(separator);
}
export function expiryMs(value) {
  if (!value) return null;
  const n=Number(value);
  const ms=Number.isFinite(n)?(n>1e12?n:n*1000):Date.parse(value);
  return Number.isFinite(new Date(ms).getTime())?ms:null;
}
export function publishingAccess(destination,conn,now=Date.now()) {
  if (['x','discord'].includes(destination.platform)) return 'manual';
  if (!conn) return destination.connection_id?'reconnect':'unknown';
  const expiry=expiryMs(conn.expires_at);
  const refreshable=!!conn.refresh_token && ['youtube','linkedin','pinterest'].includes(destination.platform);
  if (expiry!==null && expiry<=now && !refreshable) return 'reconnect';
  if (conn.has_token===0 && !refreshable) return 'reconnect';
  const scopes=grantList(conn.scope);
  const required={
    tiktok:'video.publish',threads:'threads_content_publish',pinterest:'pins:write',
    linkedin:String(destination.chat_id||'').startsWith('urn:li:organization:')?'w_organization_social':'w_member_social',
    youtube:'https://www.googleapis.com/auth/youtube.upload'
  }[destination.platform];
  if (!required || !scopes.length) return 'unknown';
  if (destination.platform==='youtube' && scopes.some(item=>['https://www.googleapis.com/auth/youtube','https://www.googleapis.com/auth/youtube.force-ssl'].includes(item))) return 'check';
  if (!scopes.includes(required)) return 'reconnect';
  // Legacy rows can contain requested scopes. Only the provider can confirm live access.
  return 'check';
}
export async function guardPublishing(db,dest) {
  if (!dest.connection_id) return;
  const row=await db.prepare('SELECT scope,expires_at,length(refresh_token)>0 AS refresh_token,coalesce(length(access_token),0)>0 AS has_token FROM connections WHERE id=?')
    .bind(dest.connection_id).first();
  if (publishingAccess(dest,row)==='reconnect') throw Object.assign(new Error(reconnectMessage),{code:'needs_reauth',status:403});
}
