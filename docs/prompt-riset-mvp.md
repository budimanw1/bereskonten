# Prompt riset MVP BeresKonten untuk ChatGPT

Kamu adalah peneliti produk dan arsitek software senior. Lakukan riset mendalam dan mutakhir untuk MVP **BeresKonten**, aplikasi Indonesia untuk menjadwalkan dan menerbitkan konten ke banyak platform media sosial, membalas komentar/DM, melihat insight, serta menyediakan REST API dan MCP server untuk AI agent.

Tagline: "Konten tayang, urusan beres."
Target awal: kreator affiliate, UMKM, dan social media freelancer Indonesia.
Konteks pemilik: modal sangat terbatas, tidak punya kartu kredit, pembayaran pengguna harus bisa QRIS/e-wallet/transfer, infrastruktur awal harus gratis atau sangat murah, dan produk harus bisa dibangun bertahap oleh tim sangat kecil dibantu AI.

BeresKonten terinspirasi kebutuhan yang dilayani Tebar (tebar.app), tetapi ini produk mandiri: jangan menyalin nama, logo, desain, teks, kode, atau aset Tebar. Gunakan Tebar hanya sebagai pembanding fitur dan harga dari sumber publik.

## Yang harus diriset

1. **Pasar dan kompetitor Indonesia**
   - Bandingkan Tebar, Siar, Ngepost, Sosialin, Kontenflow, Postin, Kontenika, dan kompetitor Indonesia relevan lain yang kamu temukan.
   - Untuk tiap kompetitor: target pengguna, platform yang benar-benar bisa auto-post saat ini, fitur komentar/DM/insight/API/MCP, harga, metode pembayaran, dan kelemahan yang terlihat dari sumber publik.
   - Pisahkan klaim marketing dari kemampuan yang terbukti/didokumentasikan.

2. **Izin dan batas API platform**
   - Untuk Meta (Instagram, Facebook Page, Threads), TikTok, YouTube, LinkedIn, X, Pinterest, Telegram, dan Discord: syarat app review/audit, izin yang dibutuhkan untuk posting, komentar, DM, dan insight, batas pengguna sebelum approval, serta risiko penolakan.
   - Urutkan platform dari yang paling realistis dibuka di MVP sampai yang paling sulit.
   - Jelaskan apa yang tetap bisa dijual/dipakai sebelum approval platform besar turun.

3. **Ruang lingkup MVP**
   - Tentukan MVP terkecil yang benar-benar berguna dan bisa divalidasi berbayar, bukan kloningan 121 endpoint.
   - Bagi fitur menjadi: wajib MVP, fase 2, dan jangan dibangun dulu.
   - Sertakan user flow utama, peran pengguna/workspace, dan kriteria selesai yang bisa dites.

4. **Arsitektur teknis hemat biaya**
   - Usulkan stack konkret yang gratis/murah tanpa kartu kredit untuk awal: frontend, backend/API, database, antrean terjadwal, penyimpanan media, autentikasi, dan hosting.
   - Jelaskan desain penjadwalan yang idempotent, retry, rate limit, webhook, REST API, dan MCP server.
   - Jelaskan penyimpanan token OAuth yang aman, enkripsi, rotasi, audit log, dan pemisahan data antar-workspace.
   - Berikan estimasi biaya bulanan pada 10, 100, dan 1.000 pengguna aktif, dengan asumsi eksplisit.

5. **Model bisnis**
   - Usulkan paket harga Rupiah untuk kreator affiliate, UMKM, dan freelancer/agency kecil.
   - Tentukan batas akun/post/workspace per paket dan biaya variabel terbesar.
   - Berikan strategi validasi 30 hari pertama sebelum membangun semua fitur: landing page, waitlist, wawancara, dan pre-order yang etis tanpa menjanjikan platform yang belum disetujui.

6. **Roadmap dan risiko**
   - Roadmap 30-60-90 hari yang realistis untuk tim sangat kecil dibantu AI.
   - Risiko terbesar: approval platform, token kedaluwarsa, posting gagal, biaya media/bandwidth, keamanan, dan dukungan pengguna.
   - Untuk tiap risiko: mitigasi dan tanda kapan harus pivot atau berhenti.

## Format jawaban

Jawab dalam Bahasa Indonesia. Gunakan sumber publik terbaru dan cantumkan tautan sumber untuk klaim harga, fitur, dan aturan platform. Tandai jelas mana fakta bersumber, mana inferensi, dan mana yang belum terverifikasi.

Susun jawaban sebagai dokumen Markdown siap simpan ke repo dengan struktur:
1. Ringkasan keputusan
2. Tabel kompetitor
3. Tabel izin platform
4. MVP yang direkomendasikan
5. Arsitektur dan estimasi biaya
6. Harga dan validasi
7. Roadmap 30-60-90 hari
8. Risiko dan mitigasi
9. Pertanyaan terbuka yang harus dijawab pemilik
10. Sumber

Di akhir, berikan rekomendasi tegas: platform pertama yang dibuka, fitur pertama yang dibangun, dan hal pertama yang harus divalidasi minggu ini.
