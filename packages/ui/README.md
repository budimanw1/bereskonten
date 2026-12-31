# @bereskonten/ui

Komponen bersama, token, ikon, tipografi dan style berada di `src/`.
`src/index.js` mengekspor shell Dashboard dan Pengaturan dari `src/shell.js`,
termasuk `shellPage`, `appFrame`, `shellClient` dan `shellStyles`.

Shell memakai `social-accounts-styles.js` dan `connect-button.js` tanpa
mengimpor view dari aplikasi. Sumber tema berada di `design-system/`.
Generator `build:shell` menulis `src/shell-theme.generated.js`.
Path lama di `worker/src/` hanya meneruskan ekspor.
