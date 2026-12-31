import { publicBoot, publicTheme, connectionClient } from './public-theme.js';
// Shared primitives for server-rendered views. Cloudflare Pages embeds the same tokens in its static document.
export const tokens = `
:root{
  --bk-navy:#1c2c50;--bk-pink:#ec4380;--bk-ink:#172747;--bk-muted:#47566e;
  --bk-page:#f6f8fc;--bk-paper:#fff;--bk-line:#e1e6ef;--bk-control:#74829a;
  --bk-action:#b81c58;--bk-hover:#971548;--bk-tint:#fff0f6;--bk-focus:#175ac2;
  --bk-success:#096547;--bk-danger:#ab243f;--bk-radius:16px;--bk-field:10px;
  --bk-font:system-ui,-apple-system,"Segoe UI",sans-serif;
  --bk-space:clamp(1rem,2vw,1.5rem);--bk-shadow:0 3px 12px #1c2c5006;
}
`;

export const accessibility = `
[hidden]{display:none!important}
:where(input,textarea,select,button){font:inherit}
:where(button,a,input,select,textarea,summary,[tabindex]){scroll-margin-block:1rem}
:where(input,textarea)::placeholder{color:#53617b;opacity:1}
:where(p,li,h1,h2,h3,code,label){overflow-wrap:anywhere}
:focus-visible{outline:3px solid var(--bk-focus)!important;outline-offset:3px;box-shadow:0 0 0 3px white!important}
:where(#side,.on-dark,.brand-panel) :focus-visible{outline-color:#ffaccb!important;box-shadow:0 0 0 3px var(--bk-navy)!important}
button:disabled,fieldset:disabled{cursor:not-allowed}
:where(button,a,label,summary){touch-action:manipulation}
.sr-only{position:absolute;inline-size:1px;block-size:1px;clip-path:inset(50%);white-space:nowrap;overflow:hidden}
@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{scroll-behavior:auto!important;transition:none!important;animation:none!important}
}
@media(forced-colors:active){
  :focus-visible{outline:3px solid Highlight!important}
  :is(button,.btn,.primary,.stat,input,select,textarea,.tag){border:1px solid ButtonText!important}
  [aria-current],[aria-pressed=true],.day.today{outline:2px solid Highlight;outline-offset:-2px}
}
`;

// Standalone public views share the same action and surface palette as the app.
export const publicPalette = `
:root{
  --bk-action:#a3164f;--bk-hover:#82113f;--bk-ink:#14213d;--bk-navy:#14213d;
  --bk-muted:#4a5568;--bk-page:#f6f7fa;--bk-line:#e2e6ed;--bk-radius:8px;--bk-field:6px
}
`;

export function escapeUI(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
}

export const publicBrand = `<script>${publicBoot}</script><a class="bk-brand" href="/" aria-label="BeresKonten, beranda"><img src="/bereskonten-app.png" width="38" height="38" alt=""><b>Beres<span>Konten</span></b></a><script>${connectionClient}</script>`;

export const wordmarkStyles = `
${publicTheme}
.bk-brand{display:inline-flex;align-items:center;gap:.55rem;font-size:1.35rem;letter-spacing:-.045em;line-height:1.2;text-decoration:none;color:var(--bk-ink)}
.bk-brand img{border-radius:11px;width:38px;height:38px}
.bk-brand span{color:var(--bk-link)}
.page>main.panel{overflow-wrap:anywhere;border-radius:var(--bk-radius);color:var(--bk-ink);background:var(--bk-paper)}
.page>main.panel strong{color:inherit}
.page>main.panel .button{min-height:3rem;max-width:100%;text-align:center;border-radius:var(--bk-field)}
.page>main.panel a[href^="/connect/"]{background:#a3164f}
.page>main.panel a[href^="/connect/"]:hover{background:#82113f}
.page>main.panel .button[aria-busy=true]{cursor:progress;outline:2px dashed currentColor;outline-offset:-5px}
.page>main.panel :is(#connection-scope,.connection-note:not(:empty),[role=alert]){margin-block:1rem;padding:.875rem;background:var(--bk-page);border-inline-start:4px solid var(--bk-control);color:var(--bk-ink)}
.page>main.panel [role=alert]{border-color:var(--bk-danger)}
.page>main.panel .connection-note:empty{margin:0}
.page>main.panel>ul{list-style:none;padding:0}
.page>main.panel>ul li{padding:.75rem;border-bottom:1px solid var(--bk-line)}
@media(max-width:36rem){
  .page>main.panel{padding:1.25rem}
  .page>main.panel .button{width:100%;padding-inline:.75rem}
}
`;
