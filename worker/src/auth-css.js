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
`;
