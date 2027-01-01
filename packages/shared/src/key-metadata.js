// Use a non-secret record identifier. No secret prefix or verifier is needed in storage.
export function safeKeyName(name) {
  return String(name || 'API key').trim().replace(/bk_[a-z0-9_-]{12,}/gi,'[disamarkan]').slice(0,80) || 'API key';
}

export function maskedKeyId(id) {
  const value = String(id || '');
  return /^[a-f0-9-]{12,}$/i.test(value) ? value.slice(0,8)+'••••' : '••••';
}
