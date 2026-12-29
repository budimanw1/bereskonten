import { page } from '../../layouts/page.js';

export function newKeyPage(key) {
  return page('API key baru', `<p>Simpan sekarang, key ini hanya ditampilkan sekali:</p><p><code>${key}</code></p><p>Pakai sebagai header <code>Authorization: Bearer ${key}</code> untuk REST API dan MCP di /mcp.</p><p><a href="/dashboard/api-key">Kembali</a></p>`);
}

export function keyListPage(results) {
  return page('API key', `<form method="post"><label>Nama key <input name="name" value="Muse"></label> <button>Buat API key</button></form><h2>Key yang ada</h2><ul>${results.map(r=>`<li>${r.name} — ${r.created_at}</li>`).join('') || '<li>Belum ada</li>'}</ul><p><a href="/dashboard">Dashboard</a></p>`);
}
