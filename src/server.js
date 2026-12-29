import { createApp } from './app.js';

const port = Number(process.env.PORT || 3210);
const dataFile = process.env.BERESKONTEN_DATA_FILE || './data/db.json';
const { server, runDueDeliveries } = createApp({ dataFile });

if (!process.env.BERESKONTEN_API_KEY) {
  console.warn('PERINGATAN: BERESKONTEN_API_KEY belum diset, API terbuka tanpa kunci. Set sebelum dipakai orang lain.');
}
if (!process.env.TELEGRAM_BOT_TOKEN) {
  console.warn('PERINGATAN: TELEGRAM_BOT_TOKEN belum diset, pengiriman Telegram akan gagal needs_reauth.');
}

setInterval(() => { runDueDeliveries().catch((e) => console.error('scheduler', e.message)); }, 5000);
server.listen(port, () => console.log(`BeresKonten jalan di http://localhost:${port}`));
