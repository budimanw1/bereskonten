import billing from './billing.html';
import affiliate from './affiliate.html';
import accounts from './accounts.html';
import workspaces from './workspaces.html';
import members from './members.html';
import integrations from './integrations.html';
import mcp from './mcp.html';
import { compose } from '../../../utils/render.js';
import { page } from '../../layouts/page.js';

const colours = ['Default','Biru','Hijau','Kuning','Merah','Ungu','Pink','Cyan']
  .map(c => `<label><input type="radio" name="colour"> ${c}</label>`).join(' ');
const events = ['Post terbit','Post gagal','Post terjadwal','Post dihapus','Akun terhubung','Akun terputus','Akun perlu hubung ulang']
  .map(e => `<label><input type="checkbox"> ${e}</label><br>`).join('');

const sections = new Map([
  ['/dashboard/billing', ['Langganan', billing]],
  ['/dashboard/affiliate', ['Afiliasi', affiliate]],
  ['/dashboard/accounts', ['Akun', accounts]],
  ['/dashboard/workspaces', ['Workspace', compose(workspaces, { colours })]],
  ['/dashboard/members', ['Anggota', members]],
  ['/dashboard/integrations', ['Integrasi', compose(integrations, { events })]],
  ['/dashboard/mcp', ['Hubungkan BeresKonten ke AI', mcp]],
]);

export function settingsSection(path, nav) {
  const section = sections.get(path);
  if (section) return page(section[0], nav + section[1]);
}
