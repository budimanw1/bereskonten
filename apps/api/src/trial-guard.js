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

// Kembalikan tanggal akhir trial atau null. Klaim identitas disisipkan
// dulu lalu kepemilikannya diverifikasi: pendaftaran bersamaan dengan
// email/Google yang sama hanya satu yang menang, yang kalah membersihkan
// klaim barunya dan tidak dapat trial. Klaim IP disisipkan bersyarat
// hitungan 30 hari < 3 dalam satu statement, jadi batas IP tidak bisa
// dilewati balapan. User yang ditolak karena IP tidak mencatat klaim
// identitas, sehingga bisa mencoba lagi nanti.
export async function claimTrial(env, { userId, email, googleSub = null, ip = null, days = 14, now = Date.now() } = {}) {
  if (!userId || !email || isDisposableEmail(email)) return null;
  await ensureTrialClaimSchema(env);
  const identityKeys = [
    `email:${await sha256(normalizeTrialEmail(email))}`,
    ...(googleSub ? [`google:${await sha256(String(googleSub))}`] : []),
  ];
  const createdAt = new Date(now).toISOString();
  let ipClaimKey = null;
  if (ip) {
    const ipKey = `ip:${await sha256(String(ip))}`;
    ipClaimKey = `${ipKey}:${userId}`;
    const since = new Date(now - 30 * 86400000).toISOString();
    const inserted = await env.DB.prepare(
      `INSERT OR IGNORE INTO trial_claims (claim_key, user_id, kind, created_at)
       SELECT ?, ?, 'ip', ?
        WHERE EXISTS (SELECT 1 FROM trial_claims WHERE claim_key = ? AND user_id = ?)
           OR (SELECT COUNT(*) FROM trial_claims
                WHERE kind = 'ip' AND claim_key LIKE ? AND created_at >= ?) < 3`
    ).bind(ipClaimKey, userId, createdAt, ipClaimKey, userId, `${ipKey}:%`, since).run();
    if ((inserted?.meta?.changes ?? 0) !== 1) {
      const own = await env.DB.prepare('SELECT user_id FROM trial_claims WHERE claim_key = ?')
        .bind(ipClaimKey).first().catch(() => null);
      if (!own || own.user_id !== userId) return null;
    }
  }
  const insertedKeys = [];
  for (const key of identityKeys) {
    const res = await env.DB.prepare(
      'INSERT OR IGNORE INTO trial_claims (claim_key, user_id, kind, created_at) VALUES (?, ?, ?, ?)'
    ).bind(key, userId, key.split(':')[0], createdAt).run();
    if ((res?.meta?.changes ?? 0) === 1) insertedKeys.push(key);
  }
  let existingCreatedAt = null;
  for (const key of identityKeys) {
    const row = await env.DB.prepare('SELECT user_id, created_at FROM trial_claims WHERE claim_key = ?')
      .bind(key).first().catch(() => null);
    if (!row || row.user_id !== userId) {
      for (const k of insertedKeys) {
        await env.DB.prepare('DELETE FROM trial_claims WHERE claim_key = ? AND user_id = ?').bind(k, userId).run().catch(() => {});
      }
      if (ipClaimKey) {
        await env.DB.prepare('DELETE FROM trial_claims WHERE claim_key = ? AND user_id = ?').bind(ipClaimKey, userId).run().catch(() => {});
      }
      return null;
    }
    if (!insertedKeys.includes(key)) existingCreatedAt = row.created_at;
  }
  const base = existingCreatedAt ? Date.parse(existingCreatedAt) : now;
  return new Date(base + days * 86400000).toISOString();
}
