// Lapisan aksesibilitas bersama BeresKonten (WCAG 2.2 AA, AAA bila masuk akal).
// Ditempel terakhir di blok <style> halaman dashboard/auth/landing agar
// mengoreksi warna turunan brand tanpa mengubah navy #1C2C50 / pink #EC4380
// sebagai warna identitas (logo besar, aksen dekoratif).
// Kontras terukur: putih di #b81c58 = 6,28:1; #bc215b di putih = 5,99:1;
// #47566e di putih = 7,44:1 (AAA); navy di putih = 13,77:1.
import { tokens, accessibility } from './ui-system.js';

export const A11Y_CSS = `
${tokens}
${accessibility}
:root{--bk-pink-text:#bc215b;--bk-pink-btn:var(--bk-action);--bk-pink-btn-hover:#a81c52;--bk-muted:#47566e;--bk-border-strong:var(--bk-control)}
html{font-size:var(--dashboard-root,16px);-webkit-text-size-adjust:100%}
body{font-size:var(--type-body,1rem);line-height:1.6;overflow-wrap:anywhere}
p,li,td,th,label{overflow-wrap:break-word}
.muted,.tagline,.sub,.trial,small,dt{color:var(--bk-muted)}
.legal,.legal a{color:var(--bk-muted)}
aside h4{color:var(--bk-muted)}
a{color:var(--bk-pink-text);text-underline-offset:3px}
aside a,header a,footer a{color:#273650}
.btn,button.btn,button[type=submit]{background:var(--bk-pink-btn);color:#fff;min-height:44px}
.btn:hover,button.btn:hover,button[type=submit]:hover{background:var(--bk-pink-btn-hover)}
.btn.ghost{background:#fff0f6;color:var(--bk-pink-text)}
.btn.ghost:hover{background:#ffe3ef;color:#a81c52}
.plus{background:var(--bk-pink-btn)!important;color:#fff!important}
input,select,textarea{min-height:44px;font-size:var(--type-input,1rem);border-color:var(--bk-border-strong)!important;color:#1C2C50;background:#fff}
input[type=radio],input[type=checkbox]{min-height:24px;width:24px;height:24px;accent-color:var(--bk-pink-btn)}
label{min-height:44px}
aside a,.google,.google-btn,.links a,.back{display:flex;align-items:center;min-height:44px}
.links a,.back{display:inline-flex;padding:0 6px}
:focus{outline:revert}
:focus-visible{outline:3px solid var(--bk-pink-btn);outline-offset:2px;box-shadow:0 0 0 5px #fff;border-radius:6px}
.health,.done{color:#0b5c3a}
.bar i{background:var(--bk-pink-btn)}
img{max-width:100%;height:auto}
table{display:block;overflow-x:auto}
.skip{position:absolute;left:-9999px;top:0;background:#1C2C50;color:#fff;padding:12px 18px;z-index:100;border-radius:0 0 12px 0}
.skip:focus{left:0;color:#fff}
@media(max-width:820px){main{padding:20px 16px 110px}h1{font-size:var(--type-page,26px)}.checklist{right:12px;left:12px;width:auto}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
@media(prefers-contrast:more){:root{--bk-muted:#33415c;--bk-border-strong:#5b6b82}.card,aside,table{border-color:#5b6b82}}
`;
