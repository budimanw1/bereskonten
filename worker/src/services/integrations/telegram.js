export async function telegramCall(env, method, payload) {
  if (!env.TELEGRAM_BOT_TOKEN) {
    const err = new Error('TELEGRAM_BOT_TOKEN belum diset');
    err.code = 'needs_reauth';
    throw err;
  }
  let res;
  try {
    res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
  } catch (e) {
    const err = new Error(`Telegram tidak terjangkau: ${e.message}`);
    err.code = 'unknown';
    throw err;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) {
    const err = new Error(body.description || `Telegram HTTP ${res.status}`);
    err.code = res.status === 401 || res.status === 403 ? 'needs_reauth' : 'failed';
    err.retryAfter = body.parameters?.retry_after || null;
    throw err;
  }
  return body.result;
}
