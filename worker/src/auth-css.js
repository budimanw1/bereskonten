// Tata letak satu layar untuk halaman masuk/daftar BeresKonten.
// Ditempel SETELAH A11Y_CSS: mengoreksi padding mobile besar pada main.card
// dan label 44px dari lapisan aksesibilitas, tanpa menurunkan target sentuh
// tombol/input/tautan (tetap >= 44px) dan tanpa overflow:hidden, sehingga
// zoom 200% / teks besar tetap boleh scroll demi aksesibilitas.
export const AUTH_CSS = `
body{min-height:100dvh;padding:clamp(8px,2dvh,24px) 14px}
main.card{width:min(430px,100%);padding:clamp(18px,3.6dvh,34px) clamp(18px,5vw,36px);border-radius:20px}
.logo{font-size:clamp(24px,4dvh,30px);line-height:1.12}
.tagline{font-size:13px;line-height:1.35;margin-top:1px}
h1{font-size:clamp(19px,3dvh,22px);line-height:1.2;margin:clamp(10px,2.2dvh,22px) 0 4px}
.sub{font-size:14px;line-height:1.42}
.banner{margin-top:10px;padding:9px 12px;font-size:13.5px;line-height:1.4}
.google,.google-btn{min-height:44px;margin-top:clamp(12px,2dvh,20px);padding:10px 16px;border-color:#8fa0b8}
.divider{display:flex;align-items:center;gap:10px;margin:10px 0 2px;font-size:13px;color:#47566e}
.divider::before,.divider::after{content:"";flex:1;border-top:1px solid #c3cede}
form.auth-form{display:grid;gap:8px;margin-top:8px;text-align:left}
.field{display:grid;grid-template-columns:92px minmax(0,1fr);align-items:center;column-gap:10px}
.field label{min-height:0;margin:0;font-size:14px;line-height:1.25;font-weight:650}
.field label small{display:block;font-size:12px;font-weight:500;color:#47566e}
.field input{height:44px;min-height:44px;margin:0;padding:9px 12px}
form.auth-form .btn,form.auth-form button[type=submit]{min-height:44px;margin-top:2px;padding:10px 16px}
.trial{margin-top:10px;font-size:13px;line-height:1.42}
.trial.switch a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px}
.auth-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;column-gap:14px;margin-top:2px}
.back{margin-top:0;min-height:44px}
.legal{flex-basis:100%;margin-top:2px;font-size:12px;line-height:1.38}
.links{margin-top:6px}
@media(max-height:700px){
  body{padding:8px 12px}
  main.card{padding:16px 18px;border-radius:18px}
  .logo{font-size:24px}
  h1{font-size:19px;margin-top:8px}
  .sub{font-size:13.5px}
  .google,.google-btn{margin-top:10px}
  .divider{margin:7px 0 0}
  form.auth-form{gap:7px;margin-top:7px}
  .trial{margin-top:7px}
}
@media(max-height:600px){
  .tagline{display:none}
  .banner{padding:7px 10px;font-size:13px}
  body:has(.banner) .sub{display:none}
  body:has(.banner) .back{display:none}
  .field{grid-template-columns:84px minmax(0,1fr)}
}
@media(max-width:360px){
  .field{grid-template-columns:84px minmax(0,1fr);column-gap:8px}
}
/* Dua bagian: kiri brand, kanan form. HP: brand jadi header ringkas. */
.auth-split{width:min(430px,100%);display:grid}
.brand-panel{background:linear-gradient(160deg,#121e39,#1C2C50 60%,#24365f);color:#fff;border-radius:20px 20px 0 0;padding:12px 18px}
.brand-top{display:flex;align-items:center;gap:12px}
.brand-top img{width:44px;height:44px;border-radius:50%;flex:none}
.brand-name{font-size:24px;font-weight:800;letter-spacing:-.6px;line-height:1.1}
.brand-name span{color:#ff9ec0}
.brand-tag{font-size:13px;color:#dbe4f5;line-height:1.35}
.brand-lead,.brand-points,.brand-platforms{display:none}
.auth-split main.card{width:100%;border-radius:0 0 20px 20px}
.auth-split .logo,.auth-split .tagline{display:none}
.auth-split h1{margin-top:2px}
@media(min-width:900px){
  .auth-split{width:min(1060px,100%);grid-template-columns:1.05fr .95fr;align-items:stretch;filter:drop-shadow(0 24px 60px rgba(6,12,30,.45))}
  .brand-panel{border-radius:24px 0 0 24px;padding:clamp(28px,5dvh,48px);display:flex;flex-direction:column;justify-content:center;gap:18px}
  .brand-top img{width:64px;height:64px}
  .brand-name{font-size:34px}
  .brand-tag{font-size:15px}
  .brand-lead{display:block;font-size:clamp(20px,3.4dvh,27px);font-weight:750;line-height:1.3;letter-spacing:-.4px;max-width:18ch}
  .brand-points{display:grid;gap:12px;list-style:none;font-size:15.5px;line-height:1.45;color:#eef2fb}
  .brand-points li{padding-left:30px;position:relative}
  .brand-points li::before{content:"✓";position:absolute;left:0;top:0;width:22px;height:22px;border-radius:50%;background:#b81c58;color:#fff;font-weight:800;font-size:13px;display:grid;place-items:center}
  .brand-platforms{display:flex;flex-wrap:wrap;gap:7px}
  .brand-platforms span{font-size:12.5px;font-weight:650;color:#fff;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:5px 10px}
  .auth-split main.card{border-radius:0 24px 24px 0;box-shadow:none;display:flex;flex-direction:column;justify-content:center;padding:clamp(24px,4.5dvh,42px) clamp(28px,4vw,46px)}
}
@media(max-width:899px){
  .brand-panel{padding:10px 16px}
  .auth-split main.card{padding-top:14px}
}
@media(max-height:600px){
  .brand-panel{padding:8px 14px}
  .brand-top{gap:10px}
  .brand-top img{width:36px;height:36px}
  .brand-name{font-size:20px}
  .brand-tag{font-size:12px}
  .auth-split main.card{padding:12px 16px}
  .banner{margin-top:7px}
}

`;

// Panel brand kiri untuk login/register desktop; di HP jadi header ringkas.
export const AUTH_BRAND_HTML = `
<aside class="brand-panel" aria-label="Tentang BeresKonten">
  <div class="brand-top"><img src="/bereskonten-avatar.png" alt="" width="64" height="64">
  <div><p class="brand-name">Beres<span>Konten</span></p><p class="brand-tag">Konten tayang, urusan beres.</p></div></div>
  <p class="brand-lead">Satu dashboard untuk jadwal, terbit, dan pantau kontenmu.</p>
  <ul class="brand-points">
    <li>Jadwalkan ke 10 platform dari satu tempat</li>
    <li>Hubungkan AI lewat MCP untuk bantu posting</li>
    <li>Pro Trial 14 hari, tanpa kartu kredit</li>
  </ul>
  <p class="brand-platforms" aria-label="Platform yang didukung"><span>Instagram</span><span>Facebook</span><span>Threads</span><span>TikTok</span><span>YouTube</span><span>LinkedIn</span><span>X</span><span>Pinterest</span><span>Telegram</span><span>Discord</span></p>
</aside>`;
