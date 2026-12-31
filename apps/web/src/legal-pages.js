// Halaman Syarat Layanan & Kebijakan Privasi BeresKonten.
// Isi ditulis jujur sesuai layanan saat ini; jangan klaim fitur/harga/kepatuhan
// yang belum tentu. Perbarui tanggal berlaku bila isi berubah berarti.
import { readingStyles, publicHeader, publicFooter, readingClient } from './public-views.js';

const EFFECTIVE = '30 Desember 2026';
const PRIVACY_EFFECTIVE = '31 Desember 2026';

function legalPage({ title, intro, sections, effective = EFFECTIVE }) {
  const toc = sections.map(([id, heading]) => `<li><a href="#${id}">${heading}</a></li>`).join('');
  const other = title === 'Syarat Layanan' ? '<a href="/privacy">Kebijakan Privasi</a>' : '<a href="/terms">Syarat Layanan</a>';
  const body = sections.map(([id, heading, html]) => `<section id="${id}" tabindex="-1" aria-labelledby="title-${id}"><h2 id="title-${id}">${heading}</h2>${html}</section>`).join('');
  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | BeresKonten</title><link rel="icon" href="/favicon.ico">
<meta name="description" content="${title} BeresKonten. Konten tayang, urusan beres.">
<style>${readingStyles}</style></head>
<body>${publicHeader()}
<div class="reading">
  <aside class="doc-list">
    <details open><summary>Daftar isi</summary>
      <nav aria-label="Daftar isi"><h2>Daftar isi</h2><ol>${toc}</ol></nav>
    </details>
  </aside>
  <main id="utama" tabindex="-1">
    <p class="eyebrow">BeresKonten / Dokumen layanan</p>
    <h1>${title}</h1>
    <p class="effective">Berlaku sejak ${effective}</p>
    <p class="intro">${intro}</p>
    ${body}
    <nav class="page-tools" aria-label="Navigasi dokumen"><a href="#utama">Kembali ke atas</a>${other}<a href="/docs">Panduan</a></nav>
  </main>
</div>
${publicFooter}
<script>${readingClient}</script></body></html>`;
}

export function termsPage() {
  return legalPage({
    title: 'Syarat Layanan',
    intro: 'Ketentuan ini mengatur pemakaian BeresKonten, layanan untuk membuat, menjadwalkan, dan menerbitkan konten ke platform yang kamu hubungkan. Dengan membuat akun atau memakai layanan ini, kamu menyetujui ketentuan di bawah.',
    sections: [
      ['layanan', '1. Layanan kami', `<p>BeresKonten membantumu mengelola konten dari satu dashboard: menghubungkan akun platform, membuat dan menjadwalkan post, melihat status terbit, dan menghubungkan asisten AI lewat API/MCP. Fitur tiap platform mengikuti izin dan aturan resmi platform tersebut, jadi sebagian fitur bisa belum tersedia, berubah, atau dibatasi oleh platformnya.</p>`],
      ['akun', '2. Akun kamu', `<ul>
        <li>Kamu bisa masuk dengan akun Google atau email dan kata sandi. Jaga kerahasiaan kata sandi dan API key kamu; aktivitas dari akunmu adalah tanggung jawabmu.</li>
        <li>Berikan data yang benar dan perbarui bila berubah. Satu akun BeresKonten dapat menghubungkan banyak akun platform.</li>
        <li>Kami dapat membatasi atau menutup akun yang dipakai melanggar ketentuan ini atau aturan platform.</li></ul>`],
      ['trial', '3. Trial dan paket berbayar', `<p>Akun baru mendapat <b>Pro Trial 14 hari</b> tanpa kartu kredit. Paket dan harga berbayar <b>belum final</b> dan belum kami tagihkan; bila nanti berbayar, harga dan cara bayar akan kami tampilkan jelas sebelum kamu membayar, dan tidak ada tagihan otomatis dari trial ini.</p>`],
      ['platform', '4. Koneksi platform pihak ketiga', `<p>Menghubungkan Instagram, Facebook, Threads, TikTok, YouTube, LinkedIn, X, Pinterest, Telegram, Discord, atau platform lain berarti kamu memberi izin kepada BeresKonten untuk bertindak atas namamu sebatas izin yang kamu setujui di platform itu, misalnya menerbitkan post yang kamu jadwalkan. Kamu dapat mencabut izin kapan saja dari pengaturan platform terkait atau dengan menghapus koneksi di BeresKonten. Kami tidak meminta kata sandi akun media sosialmu.</p>`],
      ['konten', '5. Konten dan tanggung jawabmu', `<ul>
        <li>Konten yang kamu buat, unggah, dan jadwalkan tetap milikmu. Kamu memberi kami izin sebatas yang diperlukan untuk menyimpan, memproses, dan menerbitkannya ke tujuan yang kamu pilih.</li>
        <li>Kamu bertanggung jawab memastikan kamu berhak atas konten itu, isinya benar, dan tidak melanggar hak orang lain.</li>
        <li>Tinjau konten sebelum tayang, termasuk konten yang dibantu AI. Keputusan menerbitkan tetap di tanganmu.</li></ul>`],
      ['larangan', '6. Yang dilarang', `<ul>
        <li>Spam, konten menyesatkan, penipuan, atau aktivitas yang melanggar aturan platform tujuan.</li>
        <li>Menghubungkan akun yang bukan milikmu atau tanpa izin pemiliknya.</li>
        <li>Menyalahgunakan API/MCP, misalnya membanjiri layanan, mengakali batas pemakaian, atau mengakses data pengguna lain.</li>
        <li>Konten yang melanggar hukum yang berlaku bagimu.</li></ul>
        <p>Pelanggaran dapat berakibat pembatasan fitur, penghentian koneksi, atau penutupan akun.</p>`],
      ['api', '7. API dan MCP', `<p>API dan MCP disediakan untuk mengotomatiskan pekerjaanmu sendiri atau klien yang kamu kelola dengan izin. API key bersifat rahasia; pemakaian lewat key kamu dianggap pemakaianmu. Kami dapat menerapkan batas laju dan mengubah endpoint dengan pemberitahuan wajar di dokumentasi atau dashboard.</p>`],
      ['ketersediaan', '8. Ketersediaan layanan', `<p>Layanan masih terus dikembangkan dan disediakan apa adanya. Kami berusaha menjaga jadwal terbit berjalan, tetapi tidak menjamin layanan selalu tersedia tanpa gangguan; gangguan dapat berasal dari kami, platform tujuan, atau jaringan. Periksa status post pentingmu dan siapkan rencana cadangan untuk konten yang sangat menentukan waktu.</p>`],
      ['hapus', '9. Menghapus akun dan data', `<p>Kamu dapat meminta penghapusan akun dan data terkait melalui pengaturan akun bila tersedia, atau menghubungi kami lewat kanal resmi yang tercantum di dashboard. Setelah akun dihapus, koneksi platform dan jadwal yang belum tayang berhenti. Sebagian catatan teknis dapat tersimpan sementara untuk keamanan dan penyelesaian masalah, lalu dihapus.</p>`],
      ['perubahan', '10. Perubahan ketentuan', `<p>Ketentuan ini dapat kami perbarui mengikuti perkembangan layanan. Versi terbaru selalu tampil di halaman ini beserta tanggal berlakunya; perubahan penting akan kami sampaikan lewat dashboard atau email akun bila memungkinkan.</p>`],
      ['kontak', '11. Kontak', `<p>Pertanyaan tentang ketentuan ini dapat disampaikan melalui kanal resmi BeresKonten yang tercantum di dashboard setelah kamu masuk.</p>`],
    ],
  });
}

export function privacyPage() {
  return legalPage({
    effective: PRIVACY_EFFECTIVE,
    title: 'Kebijakan Privasi',
    intro: 'Halaman ini menjelaskan data apa yang BeresKonten simpan, untuk apa dipakai, dan pilihan yang kamu punya. Kami hanya memakai data yang diperlukan untuk menjalankan layanan penjadwalan dan penerbitan kontenmu.',
    sections: [
      ['data', '1. Data yang kami simpan', `<ul>
        <li><b>Profil akun:</b> nama, email, foto profil bila masuk dengan Google, tipe akun, dan status trial.</li>
        <li><b>Kata sandi</b> untuk akun email disimpan sebagai hash, bukan teks asli. Kami tidak dapat membaca kata sandimu.</li>
        <li><b>Koneksi platform:</b> token akses dan data akun yang kamu hubungkan, sebatas izin yang kamu setujui, agar post dapat diterbitkan atas namamu.</li>
        <li><b>Konten dan jadwal:</b> isi post, media yang kamu tautkan/unggah, tujuan, jadwal, dan status terbit.</li>
        <li><b>Catatan teknis:</b> log pemakaian API/MCP, hasil pengiriman, dan catatan kesalahan untuk keamanan dan perbaikan layanan.</li></ul>`],
      ['tujuan', '2. Untuk apa data dipakai', `<ul>
        <li>Membuat dan mengamankan akunmu, termasuk konfirmasi email dan sesi masuk.</li>
        <li>Menerbitkan dan menjadwalkan konten ke platform yang kamu hubungkan dan kamu pilih.</li>
        <li>Menampilkan statistik, status post, komentar, dan pesan yang kamu minta dari platform terkait.</li>
        <li>Mencegah penyalahgunaan dan memperbaiki gangguan.</li></ul>
        <p>Kami tidak menjual data pribadimu dan tidak memakai kontenmu untuk iklan pihak lain.</p>`],
      ['berbagi', '3. Berbagi dengan pihak lain', `<p>Data hanya dikirim ke platform tujuan yang kamu hubungkan, sebatas yang diperlukan untuk menerbitkan atau membaca data yang kamu minta, serta ke penyedia infrastruktur yang menjalankan layanan ini, misalnya penyedia hosting/database dan pengiriman email. Masing-masing platform dan penyedia punya kebijakan privasinya sendiri.</p>`],
      ['google-youtube', '4. Data Google dan YouTube — Limited Use', `<p>Bila kamu menghubungkan akun Google atau channel YouTube, BeresKonten hanya memakai data Google/YouTube untuk menyediakan dan meningkatkan fitur yang kamu minta, misalnya masuk dengan Google, menampilkan channel, mengunggah dan menjadwalkan video, serta membaca komentar dan statistik channel. Penggunaan dan pemindahan informasi yang diterima dari Google API oleh BeresKonten mematuhi <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer" target="_blank">Google API Services User Data Policy</a>, termasuk persyaratan Limited Use. Kami tidak menjual data Google/YouTube, tidak memakainya untuk iklan, dan tidak mengizinkan manusia membaca data tersebut kecuali dengan persetujuanmu, untuk keamanan, atau bila diwajibkan hukum. Kamu dapat mencabut akses kapan saja di <a href="https://myaccount.google.com/permissions" rel="noopener noreferrer" target="_blank">izin akun Google</a>.</p>`],
      ['keamanan', '5. Keamanan', `<p>Akses ke data dibatasi pada sistem dan orang yang memerlukannya untuk menjalankan layanan. Kata sandi disimpan sebagai hash dengan salt. Token akses platform yang baru disimpan atau diperbarui dienkripsi saat tersimpan (AES-256-GCM) dengan kunci terpisah dari database, dan token tidak kami tampilkan di dashboard. Token lama dari sebelum enkripsi ini aktif dapat masih berformat lama sampai koneksinya diperbarui atau dihubungkan ulang. Meski begitu, tidak ada sistem yang sepenuhnya bebas risiko; jaga kata sandi dan API key kamu, dan cabut koneksi yang tidak lagi kamu pakai.</p>`],
      ['hak', '6. Pilihan dan hakmu', `<ul>
        <li>Melihat dan memperbarui profil dari pengaturan akun.</li>
        <li>Mencabut koneksi platform kapan saja, dari BeresKonten atau pengaturan platform terkait.</li>
        <li>Meminta salinan, perbaikan, atau penghapusan data akunmu melalui kanal resmi yang tercantum di dashboard.</li>
        <li>Berhenti memakai layanan dan menghapus akun; jadwal yang belum tayang akan berhenti.</li></ul>`],
      ['simpan', '7. Berapa lama data disimpan', `<p>Data akun, koneksi, dan konten disimpan selama akunmu aktif agar layanan dapat berjalan. Setelah akun dihapus, data terkait dihapus dari sistem aktif; sebagian catatan teknis dapat tersimpan sementara untuk keamanan dan penyelesaian masalah, lalu dihapus. Pendaftaran email yang belum terkonfirmasi kedaluwarsa dalam 48 jam.</p>`],
      ['anak', '8. Pengguna di bawah umur', `<p>BeresKonten ditujukan untuk kreator, usaha, dan pengelola konten. Bila kamu belum dewasa menurut hukum yang berlaku bagimu, pakai layanan ini dengan izin dan pendampingan orang tua atau wali.</p>`],
      ['perubahan', '9. Perubahan kebijakan', `<p>Kebijakan ini dapat kami perbarui mengikuti perkembangan layanan. Versi terbaru selalu tampil di halaman ini beserta tanggal berlakunya; perubahan penting akan kami sampaikan lewat dashboard atau email akun bila memungkinkan.</p>`],
      ['kontak', '10. Kontak', `<p>Pertanyaan atau permintaan terkait data dapat disampaikan melalui kanal resmi BeresKonten yang tercantum di dashboard setelah kamu masuk.</p>`],
    ],
  });
}
