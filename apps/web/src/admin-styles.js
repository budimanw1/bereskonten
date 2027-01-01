import { navyTokens } from '../../../packages/ui/src/settings-theme.js';
export const adminStyles = `
${navyTokens}
body.bk-ui{
  --color-bk-action:var(--action-fill);--color-bk-hover:var(--action-hover);
  --color-bk-accent:var(--action-light);--bk-link:var(--bk-ink);--bk-focus:var(--bk-ink);
  margin:0;background:var(--color-bk-page);font-variant-numeric:tabular-nums;
  display:grid;grid-template-columns:15.5rem minmax(0,1fr);min-height:100dvh;
  --gap:var(--spacing-bk-lg);--line:var(--color-bk-line)
}
.skip{position:fixed;top:-10rem;z-index:9;padding:1rem;background:var(--bk-paper)}
.skip:focus{top:.25rem;left:.25rem}
#sidebar{width:100%;padding:1rem}
#sidebar .bk-group{margin:1.25rem .75rem .375rem}
#sidebar .bk-group:first-child{margin-top:.25rem}
.brand,.between,.bk-row{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap}
.brand{font-weight:600;font-size:1.125rem;padding:.25rem .5rem}
#sidebar footer{border-top:1px solid var(--color-bk-muted);padding-top:.75rem}
#toggle{display:none;border:1px solid var(--color-bk-muted);background:transparent;color:white;font:inherit}
button,select,summary{cursor:pointer}
button:disabled{cursor:default}
main{
  width:100%;max-width:90rem;margin-inline:auto;min-width:0;
  padding:clamp(1rem,3vw,2.5rem);container:content / inline-size
}
.between{justify-content:space-between}
.between>*,.bk-row>*,.stack>*,.metrics>*,.split>*,.filters>*{min-width:0;max-width:100%}
p{margin:0}
#notice{margin-top:.75rem;color:var(--color-bk-muted);font-size:var(--text-bk-note)}
#filters:not(:empty),#output{margin-top:1.25rem}
.stack,.metrics,.pair,.filters,.split{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--gap)}
.metrics{grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr))}
.metrics b{display:block;margin-top:.5rem;font:600 var(--text-bk-page)/1.35 var(--font-bk-ui)}
.metrics b+p{margin-top:.25rem}
.metrics .bk-card:first-child{border-top:3px solid var(--color-bk-action)}
.bk-card .metrics .bk-card,.inset{background:var(--color-bk-page);border:0;border-radius:var(--radius-bk-card);padding:1rem}
.bk-card .metrics b{font-size:1.25rem}
.stack>a,.stack>button{justify-self:start}
.stack>a{text-decoration:none}
.split,.pair{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
.filters{grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr));align-items:end}
.filters .bk-row{grid-column:span 2}
.filters .bk-input{width:100%;min-width:0}
.bar{display:grid;gap:.375rem}
progress{width:100%;height:.5rem;accent-color:var(--color-bk-navy);border:0;overflow:hidden;border-radius:1rem;background:var(--line)}
progress::-webkit-progress-bar{background:var(--line)}
progress::-webkit-progress-value{background:var(--color-bk-selected)}
progress::-moz-progress-bar{background:var(--color-bk-selected)}
.scroll{min-width:0;overflow-x:auto;container:results / inline-size}
.bk-table :is(th,td){white-space:normal;vertical-align:middle;overflow-wrap:anywhere}
.bk-table tbody tr:last-child td{border-bottom:0}
.bk-table tbody tr:hover,.bk-table tbody tr:focus-within{background:var(--color-bk-page)}
.bk-table td:has(button){width:6rem}
.bk-table td:first-child{max-width:17rem}
.bk-table td .bk-help{margin-top:.25rem}
.pill{display:inline-block;font-size:var(--text-bk-badge);font-weight:500;padding:.25rem .625rem;border-radius:1rem;background:var(--color-bk-page)}
.good{color:var(--color-bk-success);background:#e4f6ed}
.bad{color:var(--color-bk-danger);background:#ffedf1}
button.danger{color:var(--color-bk-danger);border-color:currentColor}
button.critical{color:white;background:var(--color-bk-danger)}
dialog#detail{width:min(47rem,calc(100% - 2rem));max-height:90dvh;overflow:auto;overscroll-behavior:contain;margin:auto;color:var(--color-bk-ink)}
dialog:not([open]){display:none}
dialog::backdrop{background:rgb(20 33 61 / .55)}
html:has(dialog[open]){overflow:hidden}
#detail>.between{position:sticky;top:calc(-1 * var(--spacing-bk-card));z-index:1;padding-block:1rem;background:var(--bk-paper);border-bottom:1px solid var(--line);margin-bottom:1rem}
#detail :is(button,input,select,textarea){scroll-margin-top:6rem}
textarea.bk-input{height:auto;min-height:6rem;resize:vertical}
[hidden]{display:none!important}
@container content (width < 40rem){
  .split,.filters{grid-template-columns:minmax(0,1fr)}
  .filters .bk-row{grid-column:1}
  .metrics{grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));gap:.75rem}
  .metrics b{font-size:1.125rem}
  .bk-card{padding:1rem}
}
@container results (width < 37rem){
  .bk-table,.bk-table :is(tbody,tr){display:block}
  .bk-table thead{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
  .bk-table tbody tr{padding-block:.75rem;border-top:1px solid var(--line)}
  .bk-table tbody td,.bk-table td:first-child,.bk-table td:has(button){
    display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:.5rem;align-items:center;
    padding:.375rem 0;border:0;width:100%;max-width:none;justify-items:start
  }
  .bk-table td::before{content:attr(data-label);color:var(--color-bk-muted);font-size:var(--text-bk-note)}
}
@media(max-width:60rem){
  body.bk-ui{display:block}
  #sidebar{position:static;height:auto;max-height:85dvh;gap:0;padding:.75rem 1rem}
  #sidebar header{display:flex;justify-content:space-between;flex-wrap:wrap;align-items:center}
  #sidebar:not(.open) :is(nav,footer){display:none}
  #sidebar.open nav{margin-block:.75rem}
  #toggle{display:flex}
}
@media(max-width:35rem){
  .pair{grid-template-columns:minmax(0,1fr)}
  #detail .bk-row button,#panel .between button{width:100%}
  dialog#detail{padding:1rem;width:calc(100% - 1rem);max-height:96dvh}
  #detail>.between{top:-1rem}
  .brand{font-size:1rem;padding:0}
}
#sidebar{overflow-y:auto;overscroll-behavior:contain}
#sidebar nav{min-height:0;overflow-y:auto;scroll-padding-block:.5rem}
#sidebar :focus-visible{outline:3px solid white;outline-offset:-3px}
#content :focus-visible,#detail :focus-visible{outline:3px solid var(--color-bk-focus);outline-offset:2px}
#content .scroll:focus-visible,#detail .scroll:focus-visible{outline-offset:-3px}
#detail .bk-input{min-width:0;width:100%}
#detail button.critical:hover{background:#801526;color:white}
#panel [role=status]:empty{display:none}
@media(max-width:60rem){
  #sidebar.open{max-height:90dvh}
  #sidebar.open nav{max-height:55dvh}
}
@media(max-height:32rem){#detail>.between{position:static}}
@container results (width < 22rem){
  .bk-table tbody tr td,.bk-table tbody tr td:first-child,.bk-table tbody tr td:has(button){
    grid-template-columns:minmax(0,1fr);gap:.125rem
  }
}
body.bk-ui{
  --color-bk-page:var(--bk-page);--color-bk-ink:var(--bk-ink);--color-bk-line:var(--bk-line);
  --color-bk-muted:var(--bk-muted);--color-bk-control:var(--bk-control);--color-bk-focus:var(--bk-focus);
  --color-bk-success:var(--bk-success);--color-bk-danger:var(--bk-danger);
  color:var(--bk-ink);overflow-wrap:anywhere
}
#content,#detail{
  --color-bk-surface:var(--bk-paper);--color-bk-selected:var(--bk-link);
  --color-bk-navy:var(--bk-ink)
}
#sidebar{--bk-paper:#14213d;--bk-focus:white}
#sidebar .bk-nav{min-height:2.75rem}
body.bk-ui .skip{color:var(--bk-link)}
body.bk-ui .good{color:#09553b}
body.bk-ui .bad{color:#901936}
body.bk-ui :is(.bk-button--primary,button.critical){color:white}
body.bk-ui button.critical{background:#a3213b}
body.bk-ui .bk-input{color:var(--bk-ink);background:var(--bk-paper)}
body.bk-ui .bk-button{white-space:normal;min-height:2.75rem;overflow-wrap:anywhere}
body.bk-ui :is(.scroll,.bk-table td):focus-visible{outline-offset:-3px!important}
progress::-webkit-progress-bar{background:var(--bk-line)}
@media(pointer:coarse),(max-width:48rem){body.bk-ui .bk-input{font-size:1rem;min-height:2.75rem}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
.ops-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1rem}
.ops-grid .stack,.ops-list.stack{gap:.5rem;min-width:0}
.ops-list.stack{list-style:none;padding:0}
.ops-list.stack li{padding-block:.75rem;border-block-start:1px solid var(--bk-line);overflow-wrap:anywhere}
.ops-list.stack li,.ops-list.stack li>*{min-inline-size:0;max-inline-size:100%;overflow-wrap:anywhere}
#content .ops-list :is(button,[tabindex]):focus-visible{outline:3px solid var(--bk-focus);outline-offset:2px}
@media(max-width:36rem){#content .ops-list.stack button{width:100%}}
.ops-list.stack button{justify-self:start;white-space:normal;max-width:100%}
.ops-list [tabindex],#notice{scroll-margin-block:6rem}
#notice:focus-visible{outline:3px solid var(--bk-focus);outline-offset:2px}
#content .ops-list button{min-block-size:max(44px,2.75rem);min-inline-size:44px;line-height:1.5}
#content .metrics :is(b,p){overflow-wrap:anywhere;white-space:normal}
@media(forced-colors:active){#content :is(button,[tabindex]):focus-visible{outline:3px solid Highlight}}
.ops-list{margin:0;padding-inline-start:1.4rem;display:grid;gap:.5rem}
#output,#notice,#title,#sidebar .bk-nav{overflow-wrap:anywhere}
#sidebar .bk-nav,#content .bk-button{min-width:44px;min-height:max(44px,2.75rem);height:auto;white-space:normal}
#content :is(a,button,[tabindex]){scroll-margin-block:6rem}
#content:focus-visible,#content #output:focus-visible{outline:3px solid var(--bk-focus);outline-offset:-3px}
`;
