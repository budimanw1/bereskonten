// Anti penyalahgunaan Pro Trial: satu trial per identitas email/Google,
// email sekali pakai tidak mendapat trial, dan satu IP dibatasi jumlah
// trial dalam 30 hari. Yang disimpan hanya hash SHA-256, bukan email/IP
// mentah. Akun tetap bisa dibuat; yang ditahan hanya trial-nya.
export const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com', 'guerrillamail.com', 'mailinator.com', 'tempmail.com',
  'temp-mail.org', 'throwawaymail.com', 'yopmail.com', 'sharklasers.com',
  'getnada.com', 'dispostable.com', 'fakeinbox.com', 'maildrop.cc',
]);

export function normalizeTrialEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const [localRaw, domainRaw] = clean.split('@');
  if (!localRaw || !domainRaw) return clean;
  let local = localRaw.split('+')[0];
  let domain = domainRaw;
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  return `${local}@${domain}`;
}

export const isDisposableEmail = (email) =>
  DISPOSABLE_EMAIL_DOMAINS.has(String(email || '').trim().toLowerCase().split('@')[1] || '');

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function ensureTrialClaimSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS trial_claims (
    claim_key TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_trial_claims_kind_created ON trial_claims(kind, created_at)').run();
}

export function requestIp(request) {
  return request?.headers?.get('cf-connecting-ip')
    || String(request?.headers?.get('x-forwarded-for') || '').split(',')[0].trim()
    || null;
}

// Kembalikan tanggal akhir trial atau null. Klaim dicatat hanya bila trial
// diberikan, sehingga user yang ditolak karena IP bisa mencoba lagi nanti.
export async function claimTrial(env, { userId, email, googleSub = null, ip = null, days = 14, now = Date.now() } = {}) {
  if (!userId || !email || isDisposableEmail(email)) return null;
  await ensureTrialClaimSchema(env);
  const identityKeys = [
    `email:${await sha256(normalizeTrialEmail(email))}`,
    ...(googleSub ? [`google:${await sha256(String(googleSub))}`] : []),
  ];
  for (const key of identityKeys) {
    const existing = await env.DB.prepare('SELECT user_id FROM trial_claims WHERE claim_key = ?')
      .bind(key).first().catch(() => null);
    if (existing && existing.user_id !== userId) return null;
  }
  let ipKey = null;
  if (ip) {
    ipKey = `ip:${await sha256(String(ip))}`;
    const since = new Date(now - 30 * 86400000).toISOString();
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM trial_claims WHERE kind = 'ip' AND claim_key = ? AND created_at >= ?"
    ).bind(ipKey, since).first().catch(() => ({ n: 0 }));
    // IP key unik per user di bawah; hitung baris ip-user terkait prefix.
    const rows = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM trial_claims WHERE kind = 'ip' AND claim_key LIKE ? AND created_at >= ?"
    ).bind(`${ipKey}:%`, since).first().catch(() => row);
    if (Number(rows?.n || 0) >= 3) return null;
  }
  const createdAt = new Date(now).toISOString();
  for (const key of identityKeys) {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO trial_claims (claim_key, user_id, kind, created_at) VALUES (?, ?, ?, ?)'
    ).bind(key, userId, key.split(':')[0], createdAt).run();
  }
  if (ipKey) {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO trial_claims (claim_key, user_id, kind, created_at) VALUES (?, ?, ?, ?)'
    ).bind(`${ipKey}:${userId}`, userId, 'ip', createdAt).run();
  }
  return new Date(now + days * 86400000).toISOString();
}
