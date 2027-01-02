// Halaman Syarat Layanan & Kebijakan Privasi BeresKonten.
// Isi ditulis jujur sesuai layanan saat ini; jangan klaim fitur/harga/kepatuhan
// yang belum tentu. Perbarui tanggal berlaku bila isi berubah berarti.
import { plans } from './plan-catalog.js';
import { readingStyles, publicHeader, publicFooter, readingClient } from './public-views.js';

const EFFECTIVE = '3 Januari 2027';
const PRIVACY_EFFECTIVE = EFFECTIVE;
const contact = `<p>BeresKonten dikelola oleh <b>NAIKIN IMPERA DIGITAL</b>. Kirim pertanyaan, permintaan akses, koreksi atau penghapusan ke <a href="mailto:devnoca@gmail.com">devnoca@gmail.com</a>. Sebutkan platform dan akun terkait. Kami dapat meminta verifikasi kepemilikan. Jangan kirim token, kata sandi, kode masuk, atau isi DM.</p>`;
const billing = `<p>Harga dasar per bulan menurut katalog Langganan: ${plans.map(p=>p.name+' Rp'+p.amount.toLocaleString('id-ID')).join(', ')}. Periksa harga sesuai periode yang dipilih di Langganan. Pembayaran QRIS belum aktif. Jangan mentransfer dana atau memindai kode untuk BeresKonten selama pembayaran belum tersedia. Trial tidak menimbulkan tagihan otomatis.</p>`;
const disconnect = `<p>Di Akun sosial, <b>Putuskan</b> melepas tujuan lokal. Token koneksi dihapus setelah tujuan terakhir dilepas. Jika Facebook dan Instagram memakai satu koneksi, token masih diperlukan oleh tujuan lainnya. Untuk mencabut akses platform, hapus BeresKonten dari pengaturan aplikasi atau integrasi bisnis Facebook, atau pengaturan aplikasi terhubung Threads. Tindakan ini tidak menghapus unggahan di platform.</p>`;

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
      ['trial', '3. Trial dan paket berbayar', billing],
      ['platform', '4. Koneksi platform pihak ketiga', `<p>Hubungkan hanya akun yang boleh kamu kelola. Kami bertindak sesuai izin yang kamu berikan dan aturan setiap platform. Kami tidak meminta kata sandi akun sosial.</p>${disconnect}
        <p>Pastikan kamu berwenang memproses komentar dan pesan langsung (DM). Batasi akses tim dan tujuan webhook. Tinjau kata kunci, penerima, dan teks balasan sebelum mengaktifkan otomasi karena aturan aktif dapat mengirim DM atau balasan publik tanpa konfirmasi tambahan. Jangan mengirim spam. Matikan aturan bila izin berubah.</p>`],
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
      ['hapus', '9. Menghapus akun dan data', `<p>Untuk meminta penghapusan akun, hubungi pengelola di bawah. Untuk data Facebook, Instagram, atau Threads, lihat <a href="/privacy#meta">penghapusan data Meta dan batas retensi</a>. Memutus koneksi berbeda dari menghapus akun BeresKonten.</p>`],
      ['perubahan', '10. Perubahan ketentuan', `<p>Ketentuan ini dapat kami perbarui mengikuti perkembangan layanan. Versi terbaru selalu tampil di halaman ini beserta tanggal berlakunya; perubahan penting akan kami sampaikan lewat dashboard atau email akun bila memungkinkan.</p>`],
      ['kontak', '11. Kontak', contact],
    ],
  });
}

export function privacyPage() {
  return legalPage({
    effective: PRIVACY_EFFECTIVE,
    title: 'Kebijakan Privasi',
    intro: 'Halaman ini menjelaskan data apa yang BeresKonten simpan, untuk apa dipakai, dan pilihan yang kamu punya. Kami hanya memakai data yang diperlukan untuk menjalankan penjadwalan, penerbitan, analitik dan pengelolaan interaksi yang kamu aktifkan.',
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
        <li>Melepas koneksi lokal dan mencabut izin secara terpisah di platform asal.</li>
        <li>Meminta salinan, koreksi atau penghapusan melalui <a href="#kontak">kontak publik pengelola</a>.</li>
        <li>Berhenti memakai layanan dan menghapus akun; jadwal yang belum tayang akan berhenti.</li></ul>`],
      ['simpan', '7. Berapa lama data disimpan', `<p>Profil dan konten tersimpan selama akun aktif. Komentar, DM, riwayat otomasi dan data webhook dapat tetap tersimpan setelah koneksi dilepas, sampai dihapus melalui proses di bawah. Log kesalahan memiliki retensi bawaan 90 hari yang dapat diatur operator. Riwayat insight lama dibersihkan saat sinkronisasi sesuai kebijakan penyimpanan. Pendaftaran email yang belum terkonfirmasi kedaluwarsa dalam 48 jam.</p>`],
      ['meta', 'Data Facebook, Instagram dan Threads', `<p>Sesuai izin, kami memproses ID pengguna aplikasi, Halaman, profil profesional, media, statistik, komentar, identitas pengirim, percakapan, isi DM dan lampiran. Webhook atau sinkronisasi berkala memasok peristiwa untuk Kotak masuk dan pencocokan aturan. Kami menyimpan hasil otomasi untuk memantau pengiriman dan membatasi pengulangan. Webhook keluar mengirim peristiwa pilihan ke penerima yang kamu atur.</p>
        ${disconnect}<p>Ajukan permintaan melalui pengaturan aplikasi di platform atau email pengelola. Saat menerima permintaan penghapusan atau pencabutan yang terverifikasi, kami menghapus koneksi terkait, tujuan sosial, komentar, percakapan, pesan, statistik lokal, aturan khusus tujuan dan riwayat pengiriman yang dapat dicocokkan. Akun BeresKonten, konten yang kamu buat, aturan umum workspace, dan koneksi lain tetap terpisah.</p>
        <p>Untuk permintaan penghapusan melalui Meta, simpan tautan konfirmasi. Status dapat dilihat selama 30 hari. Catatan konfirmasi kedaluwarsa dibersihkan pada permintaan berikutnya. Data lama tanpa ID yang cocok, aset bersama dan salinan yang sudah dikirim ke pihak lain memerlukan pemeriksaan terpisah. Hubungi pengelola untuk menindaklanjuti.</p>`],
      ['pembayaran', 'Paket dan pembayaran', billing],
      ['anak', '8. Pengguna di bawah umur', `<p>BeresKonten ditujukan untuk kreator, usaha, dan pengelola konten. Bila kamu belum dewasa menurut hukum yang berlaku bagimu, pakai layanan ini dengan izin dan pendampingan orang tua atau wali.</p>`],
      ['perubahan', '9. Perubahan kebijakan', `<p>Kebijakan ini dapat kami perbarui mengikuti perkembangan layanan. Versi terbaru selalu tampil di halaman ini beserta tanggal berlakunya; perubahan penting akan kami sampaikan lewat dashboard atau email akun bila memungkinkan.</p>`],
      ['kontak', '10. Kontak', contact],
    ],
  });
}
