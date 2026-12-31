// Adapter pengiriman email transaksional BeresKonten (Workers + Node >= 20).
//
// Modul murni tanpa import dan tanpa UI: pemanggil (email-auth.js,
// account-security.js, workspace-members.js, atau handler lain) yang
// memasangnya. Modul ini TIDAK mengirim apa pun saat di-import, dan tidak
// pernah mengklaim terkirim bila provider belum terkonfigurasi.
//
// Provider yang didukung:
//   resend       (utama)  RESEND_API_KEY + EMAIL_FROM
//   mailchannels (opsional, hanya bila dipilih eksplisit)
//                         MAILCHANNELS_API_KEY + EMAIL_FROM
//                         (+ opsional trio DKIM di bawah)
//   webhook      (opsional) EMAIL_WEBHOOK_URL (+ EMAIL_WEBHOOK_SECRET)
//                         POST JSON ke layanan email milik sendiri; penerima
//                         webhook yang benar-benar mengirim emailnya.
//
// Pemilihan provider:
//   EMAIL_PROVIDER=resend|mailchannels|webhook|none  -> pilihan eksplisit.
//   EMAIL_PROVIDER kosong / "auto" -> resend bila terkonfigurasi, selain itu
//   webhook bila EMAIL_WEBHOOK_URL terpasang, selain itu tidak terkonfigurasi.
//   MailChannels tidak pernah dipilih otomatis hanya karena EMAIL_FROM ada,
//   supaya perilaku lama (email belum aktif) tidak berubah diam-diam.
//
// Secret env (jangan pernah ditulis di repo / log / respons status):
//   RESEND_API_KEY, MAILCHANNELS_API_KEY, MAILCHANNELS_DKIM_PRIVATE_KEY,
//   EMAIL_WEBHOOK_SECRET.
// Konfigurasi non-secret: EMAIL_FROM ("Nama <email@domain>" atau email saja),
//   EMAIL_PROVIDER, EMAIL_WEBHOOK_URL, MAILCHANNELS_DKIM_DOMAIN,
//   MAILCHANNELS_DKIM_SELECTOR.
//
// Hasil sendEmail selalu objek terstruktur dan tidak melempar untuk kegagalan
// provider/input, supaya pemanggil bisa jujur ke user:
//   { ok: true,  provider, id, status, attempts }
//   { ok: false, provider, code, status?, attempts, retryable, message }
// Body error mentah dari provider tidak diteruskan (bisa memuat echo input);
// yang diteruskan hanya status HTTP dan kode generik.

export const EMAIL_PROVIDERS = ['resend', 'brevo', 'mailchannels', 'webhook'];

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const MAILCHANNELS_ENDPOINT = 'https://api.mailchannels.net/tx/v1/send';
const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

const DEFAULT_TIMEOUT_MS = 8000;
const MAX_TIMEOUT_MS = 30000;
const DEFAULT_MAX_ATTEMPTS = 3; // 1 percobaan + maks. 2 retry
const MAX_ATTEMPTS = 3;
const MAX_RETRY_DELAY_MS = 5000;
const MAX_SUBJECT_LENGTH = 300;
const MAX_RECIPIENTS = 10;

const has = (env, name) => typeof env?.[name] === 'string' && env[name].trim() !== '';
const clamp = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback;
};

// ------------------------------------------------------------------- alamat

// Terima "email@domain", "Nama <email@domain>", atau { email, name }.
// Mengembalikan { email, name } ternormalisasi, atau null bila tidak valid
// (termasuk percobaan header injection lewat CR/LF).
export function parseEmailAddress(input) {
  if (input && typeof input === 'object') {
    const email = String(input.email || '').trim().toLowerCase();
    const name = String(input.name || '').trim();
    if (/[\r\n<>]/.test(name)) return null;
    return validEmail(email) ? { email, name } : null;
  }
  const raw = String(input || '').trim();
  if (!raw || /[\r\n]/.test(raw)) return null;
  const angled = raw.match(/^(.*?)<\s*([^<>\s]+)\s*>$/);
  if (angled) {
    const name = angled[1].trim().replace(/^"|"$/g, '');
    const email = angled[2].trim().toLowerCase();
    if (/[<>]/.test(name)) return null;
    return validEmail(email) ? { email, name } : null;
  }
  const email = raw.toLowerCase();
  return validEmail(email) ? { email, name: '' } : null;
}

export function validEmail(email) {
  return typeof email === 'string'
    && email.length <= 254
    && /^[^\s@<>()[\]\\.,;:"']+@[^\s@<>()[\]\\.,;:"']+\.[^\s@<>()[\]\\.,;:"']+$/.test(email);
}

const formatAddress = ({ email, name }) => (name ? `${name} <${email}>` : email);

// ------------------------------------------------------------------- status

function providerReadiness(env) {
  const from = parseEmailAddress(env?.EMAIL_FROM);
  const dkimParts = ['MAILCHANNELS_DKIM_DOMAIN', 'MAILCHANNELS_DKIM_SELECTOR', 'MAILCHANNELS_DKIM_PRIVATE_KEY']
    .filter((name) => has(env, name));
  const webhookUrl = parseWebhookUrl(env?.EMAIL_WEBHOOK_URL);
  return {
    resend: {
      configured: has(env, 'RESEND_API_KEY') && Boolean(from),
      missing: [
        ...(has(env, 'RESEND_API_KEY') ? [] : ['RESEND_API_KEY']),
        ...(from ? [] : ['EMAIL_FROM']),
      ],
    },
    brevo: {
      configured: has(env, 'BREVO_API_KEY') && Boolean(from),
      missing: [
        ...(has(env, 'BREVO_API_KEY') ? [] : ['BREVO_API_KEY']),
        ...(from ? [] : ['EMAIL_FROM']),
      ],
    },
    mailchannels: {
      configured: has(env, 'MAILCHANNELS_API_KEY') && Boolean(from)
        && (dkimParts.length === 0 || dkimParts.length === 3),
      missing: [
        ...(has(env, 'MAILCHANNELS_API_KEY') ? [] : ['MAILCHANNELS_API_KEY']),
        ...(from ? [] : ['EMAIL_FROM']),
        // Trio DKIM opsional, tapi bila satu terpasang ketiganya wajib.
        ...(dkimParts.length === 0 || dkimParts.length === 3
          ? []
          : ['MAILCHANNELS_DKIM_DOMAIN', 'MAILCHANNELS_DKIM_SELECTOR', 'MAILCHANNELS_DKIM_PRIVATE_KEY']
            .filter((name) => !has(env, name))),
      ],
    },
    webhook: {
      configured: Boolean(webhookUrl),
      missing: webhookUrl ? [] : ['EMAIL_WEBHOOK_URL'],
      // Secret webhook dianjurkan, tapi ketiadaannya bukan "missing" yang
      // memblokir; penerima webhook wajib menolak request tanpa secret bila
      // secret dipasang di sisi penerima.
      secret_configured: has(env, 'EMAIL_WEBHOOK_SECRET'),
    },
  };
}

function selectedProvider(env, readiness) {
  const choice = String(env?.EMAIL_PROVIDER || '').trim().toLowerCase();
  if (choice === 'none' || choice === 'off' || choice === 'disabled') return null;
  if (EMAIL_PROVIDERS.includes(choice)) return choice;
  if (choice && choice !== 'auto') return null; // pilihan tak dikenal: jangan menebak
  if (readiness.resend.configured) return 'resend';
  if (readiness.brevo.configured) return 'brevo';
  if (readiness.webhook.configured) return 'webhook';
  return null;
}

// Status aman untuk ditampilkan di endpoint admin/health: hanya boolean,
// nama provider, dan NAMA env yang kurang — tidak pernah nilai secret,
// alamat pengirim, atau URL webhook.
export function emailProviderStatus(env = {}) {
  const readiness = providerReadiness(env);
  const provider = selectedProvider(env, readiness);
  const choice = String(env?.EMAIL_PROVIDER || '').trim().toLowerCase();
  return {
    configured: Boolean(provider && readiness[provider].configured),
    provider,
    selection: EMAIL_PROVIDERS.includes(choice) || choice === 'none' ? 'explicit' : 'auto',
    from_configured: Boolean(parseEmailAddress(env?.EMAIL_FROM)),
    missing: provider ? readiness[provider].missing : readiness.resend.missing,
    providers: readiness,
  };
}

// ------------------------------------------------------------------ webhook

function parseWebhookUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let url;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.username || url.password) return null; // kredensial jangan di URL
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
  return url;
}

// ------------------------------------------------------------------ payload

function normalizeMessage(env, message) {
  const from = parseEmailAddress(message?.from || env?.EMAIL_FROM);
  const rawTo = Array.isArray(message?.to) ? message.to : [message?.to];
  const to = rawTo.filter((v) => v !== undefined && v !== null && v !== '').map(parseEmailAddress);
  const subject = String(message?.subject || '').trim();
  const text = typeof message?.text === 'string' ? message.text : '';
  const html = typeof message?.html === 'string' ? message.html : '';
  const replyTo = message?.replyTo || message?.reply_to
    ? parseEmailAddress(message.replyTo || message.reply_to)
    : null;

  if (!from) return { error: 'Alamat pengirim (EMAIL_FROM) belum valid.' };
  if (!to.length || to.length > MAX_RECIPIENTS || to.some((v) => !v)) {
    return { error: 'Alamat penerima tidak valid.' };
  }
  if (!subject || subject.length > MAX_SUBJECT_LENGTH || /[\r\n]/.test(subject)) {
    return { error: 'Subjek email tidak valid.' };
  }
  if (!text && !html) return { error: 'Isi email kosong.' };
  if ((message?.replyTo || message?.reply_to) && !replyTo) {
    return { error: 'Alamat reply-to tidak valid.' };
  }

  const headers = {};
  for (const [name, value] of Object.entries(message?.headers || {})) {
    // Header kustom dibatasi: nama token HTTP, nilai satu baris, dan tidak
    // boleh menimpa header yang diatur provider/adapter.
    if (!/^[A-Za-z0-9-]+$/.test(name) || /[\r\n]/.test(String(value))) continue;
    if (/^(from|to|subject|reply-to|content-type|authorization|x-api-key|idempotency-key)$/i.test(name)) continue;
    headers[name] = String(value).slice(0, 500);
  }

  const tags = (Array.isArray(message?.tags) ? message.tags : [])
    .map((tag) => (typeof tag === 'string' ? { name: 'tag', value: tag } : tag))
    .filter((tag) => tag && /^[A-Za-z0-9_-]{1,64}$/.test(String(tag.name || ''))
      && /^[A-Za-z0-9_-]{1,64}$/.test(String(tag.value || '')))
    .slice(0, 10)
    .map((tag) => ({ name: String(tag.name), value: String(tag.value) }));

  return { from, to, subject, text, html, replyTo, headers, tags };
}

function buildRequest(env, provider, msg, idempotencyKey) {
  if (provider === 'resend') {
    return {
      url: RESEND_ENDPOINT,
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        'content-type': 'application/json',
        // Kunci yang sama dipakai ulang antar-retry: Resend mengembalikan
        // respons asli tanpa mengirim ulang (berlaku 24 jam di sisi Resend).
        'idempotency-key': idempotencyKey,
      },
      body: {
        from: formatAddress(msg.from),
        to: msg.to.map(formatAddress),
        subject: msg.subject,
        ...(msg.text ? { text: msg.text } : {}),
        ...(msg.html ? { html: msg.html } : {}),
        ...(msg.replyTo ? { reply_to: formatAddress(msg.replyTo) } : {}),
        ...(Object.keys(msg.headers).length ? { headers: msg.headers } : {}),
        ...(msg.tags.length ? { tags: msg.tags } : {}),
      },
    };
  }
  if (provider === 'brevo') {
    return {
      url: BREVO_ENDPOINT,
      headers: {
        'api-key': env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: {
        sender: { email: msg.from.email, ...(msg.from.name ? { name: msg.from.name } : {}) },
        to: msg.to.map(({ email, name }) => ({ email, ...(name ? { name } : {}) })),
        subject: msg.subject,
        ...(msg.text ? { textContent: msg.text } : {}),
        ...(msg.html ? { htmlContent: msg.html } : {}),
        ...(msg.replyTo ? { replyTo: { email: msg.replyTo.email, ...(msg.replyTo.name ? { name: msg.replyTo.name } : {}) } } : {}),
        ...(Object.keys(msg.headers).length ? { headers: msg.headers } : {}),
        ...(msg.tags.length ? { tags: msg.tags.map((t) => t.value) } : {}),
      },
    };
  }
  if (provider === 'mailchannels') {
    const dkim = has(env, 'MAILCHANNELS_DKIM_DOMAIN')
      && has(env, 'MAILCHANNELS_DKIM_SELECTOR')
      && has(env, 'MAILCHANNELS_DKIM_PRIVATE_KEY')
      ? {
        dkim_domain: env.MAILCHANNELS_DKIM_DOMAIN.trim(),
        dkim_selector: env.MAILCHANNELS_DKIM_SELECTOR.trim(),
        dkim_private_key: env.MAILCHANNELS_DKIM_PRIVATE_KEY.trim(),
      }
      : {};
    return {
      url: MAILCHANNELS_ENDPOINT,
      headers: {
        'x-api-key': env.MAILCHANNELS_API_KEY,
        'content-type': 'application/json',
      },
      body: {
        personalizations: [{
          to: msg.to.map(({ email, name }) => ({ email, ...(name ? { name } : {}) })),
          ...(Object.keys(msg.headers).length ? { headers: msg.headers } : {}),
        }],
        from: { email: msg.from.email, ...(msg.from.name ? { name: msg.from.name } : {}) },
        subject: msg.subject,
        content: [
          ...(msg.text ? [{ type: 'text/plain', value: msg.text }] : []),
          ...(msg.html ? [{ type: 'text/html', value: msg.html }] : []),
        ],
        ...(msg.replyTo
          ? { reply_to: { email: msg.replyTo.email, ...(msg.replyTo.name ? { name: msg.replyTo.name } : {}) } }
          : {}),
        ...dkim,
      },
    };
  }
  // webhook generik: kontrak JSON untuk layanan email milik sendiri.
  // Penerima WAJIB memeriksa Bearer secret (bila dipasang) dan men-dedupe
  // berdasarkan idempotency_key, karena retry dapat mengirim payload sama.
  return {
    url: parseWebhookUrl(env.EMAIL_WEBHOOK_URL).toString(),
    headers: {
      'content-type': 'application/json',
      'idempotency-key': idempotencyKey,
      ...(has(env, 'EMAIL_WEBHOOK_SECRET')
        ? { authorization: `Bearer ${env.EMAIL_WEBHOOK_SECRET}` }
        : {}),
    },
    body: {
      type: 'email.send',
      idempotency_key: idempotencyKey,
      from: formatAddress(msg.from),
      to: msg.to.map(formatAddress),
      subject: msg.subject,
      ...(msg.text ? { text: msg.text } : {}),
      ...(msg.html ? { html: msg.html } : {}),
      ...(msg.replyTo ? { reply_to: formatAddress(msg.replyTo) } : {}),
      ...(Object.keys(msg.headers).length ? { headers: msg.headers } : {}),
      ...(msg.tags.length ? { tags: msg.tags } : {}),
    },
  };
}

// --------------------------------------------------------------------- kirim

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function retryDelayMs(attempt, response, random) {
  const retryAfter = Number(response?.headers?.get?.('retry-after'));
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(MAX_RETRY_DELAY_MS, retryAfter * 1000);
  }
  const base = Math.min(MAX_RETRY_DELAY_MS, 250 * 2 ** (attempt - 1));
  return Math.round(base * (0.5 + random() * 0.5)); // jitter 50–100% dari base
}

async function readProviderId(response) {
  try {
    const data = await response.clone().json();
    const id = data?.id || data?.message_id || data?.messageId || data?.messageIds?.[0] || null;
    return typeof id === 'string' && id.length <= 200 ? id : null;
  } catch {
    return null;
  }
}

// sendEmail(env, { to, subject, text, html?, replyTo?, headers?, tags? }, opts?)
// opts: { fetchImpl, timeoutMs, maxAttempts, sleepImpl, randomImpl,
//         idempotencyKey }
// Retry terbatas hanya untuk kegagalan yang mungkin sementara: timeout,
// error jaringan, HTTP 429, dan HTTP 5xx. HTTP 4xx lain tidak di-retry.
// Catatan: retry setelah timeout bisa berarti provider sebenarnya sudah
// menerima email; idempotency key yang sama menahan duplikat di Resend dan
// di penerima webhook yang men-dedupe. MailChannels tidak menjamin itu.
export async function sendEmail(env = {}, message = {}, opts = {}) {
  const status = emailProviderStatus(env);
  if (!status.configured) {
    return {
      ok: false,
      provider: status.provider,
      code: 'email_not_configured',
      attempts: 0,
      retryable: false,
      message: 'Pengiriman email belum aktif (provider belum terkonfigurasi).',
      missing: status.missing,
    };
  }

  const msg = normalizeMessage(env, message);
  if (msg.error) {
    return {
      ok: false,
      provider: status.provider,
      code: 'invalid_message',
      attempts: 0,
      retryable: false,
      message: msg.error,
    };
  }

  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return {
      ok: false, provider: status.provider, code: 'fetch_unavailable',
      attempts: 0, retryable: false, message: 'Fetch tidak tersedia di runtime ini.',
    };
  }
  const timeoutMs = clamp(opts.timeoutMs, 100, MAX_TIMEOUT_MS, DEFAULT_TIMEOUT_MS);
  const maxAttempts = clamp(opts.maxAttempts, 1, MAX_ATTEMPTS, DEFAULT_MAX_ATTEMPTS);
  const sleep = opts.sleepImpl || defaultSleep;
  const random = opts.randomImpl || Math.random;
  const idempotencyKey = String(opts.idempotencyKey || message.idempotencyKey
    || globalThis.crypto?.randomUUID?.() || `bk-${Date.now()}`).slice(0, 256);
  const request = buildRequest(env, status.provider, msg, idempotencyKey);

  let last = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(request.url, {
        method: 'POST',
        headers: request.headers,
        body: JSON.stringify(request.body),
        signal: controller.signal,
      });
      if (response.ok) {
        return {
          ok: true,
          provider: status.provider,
          id: await readProviderId(response),
          status: response.status,
          attempts: attempt,
        };
      }
      const retryable = response.status === 429 || response.status >= 500;
      last = {
        ok: false,
        provider: status.provider,
        code: response.status === 429 ? 'provider_rate_limited' : 'provider_rejected',
        status: response.status,
        attempts: attempt,
        retryable,
        message: `Provider email menolak pengiriman (HTTP ${response.status}).`,
      };
      if (!retryable || attempt === maxAttempts) return last;
      await sleep(retryDelayMs(attempt, response, random));
    } catch (err) {
      const timedOut = controller.signal.aborted || err?.name === 'AbortError';
      last = {
        ok: false,
        provider: status.provider,
        code: timedOut ? 'provider_timeout' : 'provider_unreachable',
        attempts: attempt,
        retryable: true,
        message: timedOut
          ? 'Provider email tidak menjawab dalam batas waktu.'
          : 'Provider email tidak dapat dihubungi.',
      };
      if (attempt === maxAttempts) return last;
      await sleep(retryDelayMs(attempt, null, random));
    } finally {
      clearTimeout(timer);
    }
  }
  return last;
}

// ------------------------------------------------------------------ template

const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

// Tautan di template wajib https (http hanya untuk localhost saat dev),
// karena tautan ini membawa token sekali pakai. Jangan log tautan/token.
function safeLink(link) {
  try {
    const url = new URL(String(link || ''));
    const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
    return url.protocol === 'https:' || (local && url.protocol === 'http:') ? url.toString() : null;
  } catch {
    return null;
  }
}

function template({ subject, greeting, paragraphs, link, buttonLabel, footer }) {
  const safe = safeLink(link);
  if (!safe) throw Object.assign(new Error('Tautan email tidak valid (wajib https).'), { code: 'invalid_link' });
  const text = [
    greeting,
    '',
    ...paragraphs.flatMap((p) => [p, '']),
    safe,
    '',
    footer,
  ].join('\n');
  const html = [
    '<!doctype html><html lang="id"><body style="font-family:system-ui,sans-serif;color:#14213d;line-height:1.6">',
    `<p>${escHtml(greeting)}</p>`,
    ...paragraphs.map((p) => `<p>${escHtml(p)}</p>`),
    `<p><a href="${escHtml(safe)}" style="display:inline-block;background:#a3164f;color:#fff;`
      + `padding:10px 18px;border-radius:8px;text-decoration:none">${escHtml(buttonLabel)}</a></p>`,
    `<p style="font-size:13px;color:#555">Kalau tombol tidak bisa diklik, salin tautan ini:<br>${escHtml(safe)}</p>`,
    `<p style="font-size:13px;color:#555">${escHtml(footer)}</p>`,
    '</body></html>',
  ].join('');
  return { subject, text, html };
}

export function buildVerifyEmail({ name = '', link, expiresHours = 48 } = {}) {
  return template({
    subject: 'Konfirmasi email BeresKonten kamu',
    greeting: `Halo${name ? ` ${name}` : ''},`,
    paragraphs: [
      `Klik tombol di bawah untuk mengaktifkan akun BeresKonten kamu. Tautan ini berlaku ${expiresHours} jam dan hanya bisa dipakai sekali.`,
    ],
    link,
    buttonLabel: 'Konfirmasi email',
    footer: 'Kalau kamu tidak merasa mendaftar, abaikan email ini.',
  });
}

export function buildResetEmail({ name = '', link, expiresMinutes = 60 } = {}) {
  return template({
    subject: 'Reset kata sandi BeresKonten kamu',
    greeting: `Halo${name ? ` ${name}` : ''},`,
    paragraphs: [
      `Klik tombol di bawah untuk membuat kata sandi baru BeresKonten kamu. Tautan ini berlaku ${expiresMinutes} menit dan hanya bisa dipakai sekali.`,
      'Setelah kata sandi diganti, semua sesi lama kamu akan dicabut.',
    ],
    link,
    buttonLabel: 'Buat kata sandi baru',
    footer: 'Kalau kamu tidak meminta reset ini, abaikan email ini — kata sandimu tidak berubah.',
  });
}

export function buildInviteEmail({
  link, workspaceName = '', inviterName = '', email = '', expiresDays = 7,
} = {}) {
  const workspace = workspaceName || 'workspace BeresKonten';
  return template({
    subject: `Undangan bergabung ke workspace ${workspace} di BeresKonten`,
    greeting: 'Halo,',
    paragraphs: [
      `${inviterName || 'Pemilik workspace'} mengundang kamu bergabung ke workspace "${workspace}" di BeresKonten.`,
      `Buka tautan di bawah, masuk dengan email ${email || 'yang menerima undangan ini'}, lalu terima undangannya. Undangan berlaku ${expiresDays} hari.`,
    ],
    link,
    buttonLabel: 'Terima undangan',
    footer: 'Kalau kamu tidak mengenal pengundangnya, abaikan email ini.',
  });
}

const TEMPLATE_BUILDERS = {
  verify: buildVerifyEmail,
  reset: buildResetEmail,
  invite: buildInviteEmail,
};

export function buildEmailTemplate(kind, vars = {}) {
  const builder = TEMPLATE_BUILDERS[kind];
  if (!builder) {
    throw Object.assign(new Error(`Template email tidak dikenal: ${kind}`), { code: 'unknown_template' });
  }
  return builder(vars);
}

// ------------------------------------------------------------- jalan pintas

async function sendTemplate(env, kind, { to, ...vars } = {}, opts = {}) {
  let built;
  try {
    built = buildEmailTemplate(kind, vars);
  } catch (err) {
    return {
      ok: false,
      provider: emailProviderStatus(env).provider,
      code: err.code || 'invalid_template',
      attempts: 0,
      retryable: false,
      message: err.message,
    };
  }
  return sendEmail(env, { to, ...built, tags: [{ name: 'kind', value: kind }] }, opts);
}

export const sendVerifyEmail = (env, vars, opts) => sendTemplate(env, 'verify', vars, opts);
export const sendResetEmail = (env, vars, opts) => sendTemplate(env, 'reset', vars, opts);
export const sendInviteEmail = (env, vars, opts) => sendTemplate(env, 'invite', vars, opts);

// Bentuk adapter untuk pemanggil yang lebih suka objek daripada fungsi lepas.
export function createEmailProvider(env = {}, defaultOpts = {}) {
  return {
    status: () => emailProviderStatus(env),
    send: (message, opts = {}) => sendEmail(env, message, { ...defaultOpts, ...opts }),
    sendVerify: (vars, opts = {}) => sendVerifyEmail(env, vars, { ...defaultOpts, ...opts }),
    sendReset: (vars, opts = {}) => sendResetEmail(env, vars, { ...defaultOpts, ...opts }),
    sendInvite: (vars, opts = {}) => sendInviteEmail(env, vars, { ...defaultOpts, ...opts }),
  };
}
