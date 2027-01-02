// Kontrak bersama API publik BeresKonten: pagination cursor, batas limit,
// dan bentuk error yang sama untuk semua endpoint /v1. Modul domain tetap
// memeriksa kepemilikan datanya sendiri; file ini hanya kontrak transport.

export function contractError(message, code, status = 400) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  return err;
}

export function parseLimit(value, { fallback = 20, max = 100 } = {}) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) {
    throw contractError(`limit harus bilangan bulat 1-${max}`, 'invalid_limit');
  }
  return n;
}

// Cursor buram untuk pagination berbasis (created_at, id). Klien tidak boleh
// mengarang isi cursor; server memvalidasi bentuknya sebelum dipakai query.
export function encodeCursor({ created_at, id }) {
  const raw = JSON.stringify({ c: String(created_at), i: String(id) });
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCursor(value) {
  if (!value) return null;
  if (typeof value !== 'string' || value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw contractError('cursor tidak valid', 'invalid_cursor');
  }
  let parsed;
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/')
      + '='.repeat((4 - (value.length % 4)) % 4);
    parsed = JSON.parse(atob(padded));
  } catch {
    throw contractError('cursor tidak valid', 'invalid_cursor');
  }
  if (!parsed || typeof parsed.c !== 'string' || typeof parsed.i !== 'string'
      || Number.isNaN(Date.parse(parsed.c)) || !parsed.i || parsed.i.length > 128) {
    throw contractError('cursor tidak valid', 'invalid_cursor');
  }
  return { created_at: parsed.c, id: parsed.i };
}

export function pageResult(rows, limit, serialize) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    data: page.map(serialize),
    next_cursor: hasMore && last ? encodeCursor(last) : null,
  };
}
