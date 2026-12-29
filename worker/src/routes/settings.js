import * as settingsDB from '../db/settings.js';
import { sha256 } from '../utils/hash.js';
import { profilePage } from '../views/pages/settings/profile.js';
import { newKeyPage, keyListPage } from '../views/pages/settings/api-key.js';
import settingsNav from '../views/components/settings-nav.html';
import { settingsSection } from '../views/pages/settings/sections.js';

export async function settingsRoutes({ path, method, request, env }) {
  if (path === '/dashboard/api-key') {
    await settingsDB.ensureKeys(env.DB);
    if (method === 'POST') {
      const form = await request.formData();
      const key = 'bk_' + [...crypto.getRandomValues(new Uint8Array(24))].map(b=>b.toString(16).padStart(2,'0')).join('');
      const digest = await sha256(key);
      await settingsDB.insertKey(env.DB, form.get('name') || 'API key', digest);
      return newKeyPage(key);
    }
    const { results } = await settingsDB.listKeys(env.DB);
    return keyListPage(results);
  }

  if (path === '/dashboard/settings') {
    await settingsDB.ensureSettings(env.DB);
    if (method === 'POST') {
      const form = await request.formData();
      const data = Object.fromEntries([...form.entries()]);
      await settingsDB.saveSettings(env.DB, data);
      return new Response(null, { status: 302, headers: { location: '/dashboard/settings?ok=1' } });
    }
    const row = await settingsDB.getSettings(env.DB);
    const v = row ? JSON.parse(row.data) : {};
    return profilePage(settingsNav, v);
  }
  return settingsSection(path, settingsNav);
}
