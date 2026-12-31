// Normalize only the view model. Keep IDs and provider records intact.
function readable(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return /^@?[?？\uFFFD\s]*$/u.test(text) ? '' : text;
}

export function displayAccount(account) {
  if (!account || account.platform !== 'instagram') return account;
  let meta = account.metadata;
  if (typeof meta === 'string') {
    try { meta = JSON.parse(meta); } catch { meta = null; }
  }
  const username = readable(account.username) || readable(meta?.username) || readable(account.handle);
  const name = readable(account.name) || readable(meta?.name) || readable(account.display_name);
  const fallback = name.toLowerCase() === 'instagram' && username;
  return { ...account, name: fallback ? '' : name, username };
}
