# Changelog BeresKonten

## 31 Desember 2026

- Backend billing voucher dan invoice QRIS: validasi voucher, invoice
  berdiskon nominal unik, daftar, detail, pembatalan, kedaluwarsa otomatis,
  kuota voucher atomik, dan lima tool MCP baru sehingga total 124 tools.
- Monitoring error: request ID, log terstruktur tersanitasi, ringkasan
  error admin, retensi, dan alert ambang opsional.
- Backup dan restore D1 diuji lokal dengan fixture, checksum, dan guard
  restore; produksi tidak disentuh saat pengujian.
- Kepemilikan token platform existing diperketat agar destination hanya
  memakai connection pemilik/workspace yang sah.
- Referral serta platform baru X, Telegram, dan Discord ditunda sesuai
  prioritas pemilik; tidak ada integrasi baru untuk ketiganya pada rilis ini.
