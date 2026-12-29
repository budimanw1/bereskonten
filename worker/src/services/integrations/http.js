export function platformError(message, status) {
  const err = new Error(message);
  err.code = status === 401 || status === 403 ? 'needs_reauth' : 'failed';
  return err;
}

export async function graphCall(url, token, payload) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    const err = new Error(`Platform tidak terjangkau: ${e.message}`);
    err.code = 'unknown';
    throw err;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || (body.error && body.error.code && body.error.code !== 'ok')) throw platformError(`${body.error?.code || ''} ${body.error?.message || `HTTP ${res.status}`}`.trim(), res.status);
  return body;
}

export function requireToken(env, names, label) {
  for (const name of names) if (env[name]) return env[name];
  const err = new Error(`${label} belum disambungkan (${names.join(' / ')} belum diset)`);
  err.code = 'needs_reauth';
  throw err;
}
