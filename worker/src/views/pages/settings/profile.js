import profile from './profile.html';
import { page } from '../../layouts/page.js';

export function profilePage(nav, v) {
  const fields = {
    name: v.name || '',
    email: v.email || '',
    morning: v.morning || '06:30',
    midday: v.midday || '12:00',
    afternoon: v.afternoon || '16:00',
    evening: v.evening || '19:30',
    notifications: ['Post gagal', 'Akun perlu hubung ulang', 'Rekap mingguan', 'Post outlier', 'Mulai', 'Pengumuman BeresKonten']
      .map(n => `<label><input type="checkbox" name="notif_${n}" checked> ${n}</label><br>`).join(''),
  };
  return page('Pengaturan', nav + profile.replace(/<!--@(\w+)-->/g, (_, key) => fields[key]));
}
