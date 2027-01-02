import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { buildOpenApi, API_OPERATIONS } from '../apps/api/src/openapi.js';
import { encodeCursor, decodeCursor, parseLimit } from '../apps/api/src/api-contract.js';
import {
  listProfiles, createProfile, getProfileWorkspace,
  updateProfileWorkspace, deleteProfileWorkspace,
} from '../apps/api/src/workspaces.js';
import {
  createConnectLink, listRedirectOrigins, createRedirectOrigin,
  deleteRedirectOrigin, getConnectSettings, updateConnectSettings,
  connectRedirectUrl, normalizeRedirectOrigin,
} from '../apps/api/src/connect-links.js';
import { permissionForRoute } from '../apps/api/src/route-permissions.js';

function makeEnv(extra = {}) {
  const db = new DatabaseSync(':memory:');
  const DB = {
    prepare(sql) {
      return {
        _b: [], bind(...a) { this._b = a; return this; },
        async run() { const i = db.prepare(sql).run(...this._b.map((v) => v ?? null)); return { success: true, meta: { changes: Number(i.changes) } }; },
        async first() { return db.prepare(sql).get(...this._b.map((v) => v ?? null)) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this._b.map((v) => v ?? null)) }; },
      };
    },
    async batch(sts) {
      const out = []; db.exec('BEGIN');
      try { for (const s of sts) out.push(await s.run()); db.exec('COMMIT'); }
      catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
      return out;
    },
  };
  return { DB, _db: db, ...extra };
}

test('OpenAPI 3.1 valid: paths, operationId unik, auth dan error bersama', () => {
  const spec = buildOpenApi('https://bereskonten.pages.dev');
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(spec.paths['/v1/profiles'].get);
  assert.ok(spec.paths['/v1/profiles'].post);
  assert.ok(spec.paths['/v1/profiles/{id}/connect-links'].post);
  assert.ok(spec.paths['/v1/connect/redirect-origins'].post);
  assert.ok(spec.paths['/v1/connect/settings'].patch);
  assert.ok(spec.paths['/v1/accounts/{id}'].get);
  assert.equal(spec.components.securitySchemes.bearerAuth.scheme, 'bearer');
  assert.ok(spec.components.schemas.Error);
  const ids = API_OPERATIONS.map((o) => o.operationId);
  assert.equal(new Set(ids).size, ids.length);
  const keys = API_OPERATIONS.map((o) => `${o.method} ${o.path}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(spec.paths['/v1/openapi.json'].get.security, undefined);
  assert.deepEqual(spec.paths['/v1/profiles'].get.security, [{ bearerAuth: [] }]);
});

test('cursor kontrak buram dan limit divalidasi', () => {
  const cursor = encodeCursor({ created_at: '2027-01-02T00:00:00.000Z', id: 'abc' });
  assert.deepEqual(decodeCursor(cursor), { created_at: '2027-01-02T00:00:00.000Z', id: 'abc' });
  assert.throws(() => decodeCursor('bukan cursor!'), /cursor tidak valid/);
  assert.throws(() => decodeCursor(Buffer.from('{"c":"x","i":"y"}').toString('base64url')), /cursor tidak valid/);
  assert.equal(parseLimit(null), 20);
  assert.throws(() => parseLimit('0'), /limit/);
  assert.throws(() => parseLimit('101'), /limit/);
});

test('profile CRUD owner-only, external_id idempoten dan konflik terdeteksi', async () => {
  const env = makeEnv();
  const first = await createProfile(env, 'owner-a', { name: 'Klien Satu', external_id: 'klien-1' });
  assert.equal(first.created, true);
  assert.equal(first.profile.external_id, 'klien-1');
  const again = await createProfile(env, 'owner-a', { name: 'Nama Lain', external_id: 'klien-1' });
  assert.equal(again.created, false);
  assert.equal(again.profile.id, first.profile.id);
  assert.equal(again.profile.name, 'Klien Satu');

  const byExternal = await getProfileWorkspace(env, 'owner-a', 'klien-1');
  assert.equal(byExternal.id, first.profile.id);
  await assert.rejects(() => getProfileWorkspace(env, 'owner-b', 'klien-1'), /tidak ditemukan/);
  await assert.rejects(() => getProfileWorkspace(env, 'owner-b', first.profile.id), /tidak ditemukan/);

  const second = await createProfile(env, 'owner-a', { name: 'Klien Dua', external_id: 'klien-2' });
  await assert.rejects(
    () => updateProfileWorkspace(env, 'owner-a', second.profile.id, { external_id: 'klien-1' }),
    (e) => e.code === 'external_id_conflict' && e.status === 409);
  const renamed = await updateProfileWorkspace(env, 'owner-a', 'klien-2', { name: 'Klien Dua Baru', external_id: null });
  assert.equal(renamed.name, 'Klien Dua Baru');
  assert.equal(renamed.external_id, null);

  const page1 = await listProfiles(env, 'owner-a', { limit: 2 });
  assert.equal(page1.data.length, 2);
  assert.ok(page1.next_cursor);
  const page2 = await listProfiles(env, 'owner-a', { limit: 2, cursor: page1.next_cursor });
  assert.equal(page2.data.length, 1);
  const filtered = await listProfiles(env, 'owner-a', { external_id: 'klien-1' });
  assert.deepEqual(filtered.data.map((p) => p.id), [first.profile.id]);
});

test('hapus profile: default dan yang berisi data ditolak, kosong terhapus', async () => {
  const env = makeEnv();
  const { profile } = await createProfile(env, 'owner-a', { name: 'Sementara' });
  const listed = await listProfiles(env, 'owner-a', {});
  const main = listed.data.find((p) => p.is_default);
  await assert.rejects(() => deleteProfileWorkspace(env, 'owner-a', main.id),
    (e) => e.code === 'profile_is_default');
  env._db.exec(`CREATE TABLE destinations (id TEXT PRIMARY KEY, user_id TEXT, workspace_id TEXT);
    INSERT INTO destinations VALUES ('d1','owner-a','${profile.id}');`);
  await assert.rejects(() => deleteProfileWorkspace(env, 'owner-a', profile.id),
    (e) => e.code === 'profile_not_empty');
  env._db.exec("DELETE FROM destinations WHERE id = 'd1';");
  const deleted = await deleteProfileWorkspace(env, 'owner-a', profile.id);
  assert.equal(deleted.deleted, true);
  await assert.rejects(() => getProfileWorkspace(env, 'owner-a', profile.id), /tidak ditemukan/);
});

test('redirect origin: validasi, idempoten, batas, dan isolasi pemilik', async () => {
  const env = makeEnv();
  assert.equal(normalizeRedirectOrigin('https://app.contoh.id/'), 'https://app.contoh.id');
  assert.equal(normalizeRedirectOrigin('http://localhost:3000'), 'http://localhost:3000');
  assert.throws(() => normalizeRedirectOrigin('http://app.contoh.id'), /https/);
  assert.throws(() => normalizeRedirectOrigin('https://app.contoh.id/path'), /tanpa path/);
  assert.throws(() => normalizeRedirectOrigin('https://user:pass@app.contoh.id'), /scheme/);
  assert.throws(() => normalizeRedirectOrigin('https://192.168.1.10'), /IP/);

  const created = await createRedirectOrigin(env, 'owner-a', { origin: 'https://app.contoh.id' });
  assert.equal(created.created, true);
  const again = await createRedirectOrigin(env, 'owner-a', { origin: 'https://app.contoh.id/' });
  assert.equal(again.created, false);
  assert.equal(again.origin.id, created.origin.id);
  assert.equal((await listRedirectOrigins(env, 'owner-b')).length, 0);
  await assert.rejects(() => deleteRedirectOrigin(env, 'owner-b', created.origin.id), /tidak ditemukan/);
  await deleteRedirectOrigin(env, 'owner-a', created.origin.id);
  assert.equal((await listRedirectOrigins(env, 'owner-a')).length, 0);
});

test('connect-link redirect hanya ke origin terdaftar dan state kembali utuh', async () => {
  const env = makeEnv();
  const { profile } = await createProfile(env, 'owner-a', { name: 'Klien Redirect' });
  await assert.rejects(
    () => createConnectLink(env, 'owner-a', {
      platform: 'threads', workspace_id: profile.id,
      redirect_url: 'https://jahat.contoh.id/callback', state: 'abc',
    }, 'https://bereskonten.pages.dev'),
    (e) => e.code === 'redirect_origin_not_allowed' && e.status === 422);

  await createRedirectOrigin(env, 'owner-a', { origin: 'https://app.contoh.id' });
  const link = await createConnectLink(env, 'owner-a', {
    platform: 'threads', workspace_id: profile.id, single_use: true, expires_minutes: 30,
    redirect_url: 'https://app.contoh.id/callback?dari=app', state: 'state-klien-1',
  }, 'https://bereskonten.pages.dev');
  assert.match(link.connect_url, /^https:\/\/bereskonten\.pages\.dev\/connect\/[a-f0-9]+$/);
  assert.ok(Date.parse(link.expires_at) <= Date.now() + 31 * 60000);

  const ctx = {
    ownerUserId: 'owner-a', workspaceId: profile.id, platform: 'threads',
    redirectUrl: link.redirect_url, state: 'state-klien-1',
  };
  const back = new URL(await connectRedirectUrl(env, ctx, {
    platform: 'threads', destinations: [{ id: 'dest-1' }],
  }));
  assert.equal(back.origin, 'https://app.contoh.id');
  assert.equal(back.searchParams.get('state'), 'state-klien-1');
  assert.equal(back.searchParams.get('status'), 'connected');
  assert.equal(back.searchParams.get('profile_id'), profile.id);
  assert.equal(back.searchParams.get('account_ids'), 'dest-1');

  const [origin] = await listRedirectOrigins(env, 'owner-a');
  await deleteRedirectOrigin(env, 'owner-a', origin.id);
  assert.equal(await connectRedirectUrl(env, ctx, { platform: 'threads' }), null);
});

test('connect settings brand_name tersimpan per pemilik dan bisa dikosongkan', async () => {
  const env = makeEnv();
  assert.equal((await getConnectSettings(env, 'owner-a')).brand_name, null);
  const saved = await updateConnectSettings(env, 'owner-a', { brand_name: '  Agensi   Contoh ' });
  assert.equal(saved.brand_name, 'Agensi Contoh');
  assert.equal((await getConnectSettings(env, 'owner-b')).brand_name, null);
  const cleared = await updateConnectSettings(env, 'owner-a', { brand_name: null });
  assert.equal(cleared.brand_name, null);
});

test('izin route profile/connect/comments terpetakan', () => {
  assert.equal(permissionForRoute('GET', '/v1/profiles'), 'workspace:read');
  assert.equal(permissionForRoute('POST', '/v1/profiles/abc/connect-links'), 'accounts:connect');
  assert.equal(permissionForRoute('PATCH', '/v1/profiles/abc'), 'workspace:update');
  assert.equal(permissionForRoute('GET', '/v1/comments/123'), 'inbox:read');
  assert.equal(permissionForRoute('POST', '/v1/comments/123/hide'), 'inbox:send');
  assert.equal(permissionForRoute('GET', '/v1/inbox/conversations'), 'inbox:read');
});
