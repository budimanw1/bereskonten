// Public docs shell supplies palette, skip link, sidebar, theme and copy interaction.
export const referenceMarkup=`
<section id="api-ref" aria-labelledby="api-heading">
  <div class="ar-line">
    <h2 id="api-heading">Operasi API</h2>
    <a href="/v1/openapi.json">Buka OpenAPI JSON <span aria-hidden="true">↗</span></a>
  </div>
  <div id="ar-version" class="ar-note"></div>
  <details id="ar-contract" hidden>
    <summary>Akses dan batas penggunaan</summary>
    <p class="ar-note" id="ar-description"></p>
  </details>
  <noscript>Aktifkan JavaScript untuk mencari operasi atau buka spesifikasi JSON di atas.</noscript>
  <div id="ar-interactive" hidden>
    <fieldset id="ar-filters" hidden>
      <legend class="sr-only">Saring operasi API</legend>
      <label>Cari operasi<input id="ar-query" type="search" maxlength="160" placeholder="Nama, path, atau ID operasi" autocomplete="off" spellcheck="false" aria-controls="ar-list"></label>
      <label>Kelompok<select id="ar-group" aria-controls="ar-list"><option value="">Semua kelompok</option></select></label>
      <label>Metode HTTP<select id="ar-method" aria-controls="ar-list"><option value="">Semua metode</option></select></label>
    </fieldset>
    <div class="ar-line">
      <span id="ar-state" role="status" aria-atomic="true" tabindex="-1">Memuat spesifikasi API…</span>
      <button type="button" id="ar-reset" hidden>Atur ulang filter</button>
    </div>
    <div id="ar-message" hidden class="ar-panel">
      <p id="ar-help"></p>
      <button id="ar-retry" type="button">Muat ulang spesifikasi</button>
    </div>
    <ul id="ar-list" aria-label="Daftar operasi" aria-busy="true"></ul>
    <nav id="ar-pager" aria-label="Halaman operasi API" class="ar-line" hidden>
      <button type="button" id="ar-prev">Sebelumnya</button>
      <span id="ar-page"></span>
      <button type="button" id="ar-next">Berikutnya</button>
    </nav>
  </div>
</section>`;

export const referenceStyles=`
#api-ref{font-size:.9375rem;line-height:1.55;padding-block:1rem 2rem}
#api-ref h2,#api-ref h3,#api-ref h4{margin:0;line-height:1.4}
#api-ref h3{font-size:1.05rem}
#api-ref h4{font-size:.95rem}
#api-ref :is(a,button,summary,select,input){min-height:max(44px,2.75rem)}
#api-ref a{display:inline-flex;align-items:center;gap:.35rem;font-weight:600}
#api-ref :is(button,summary){white-space:normal;overflow-wrap:anywhere}
#api-ref :is(button,select,input){min-width:0;max-width:100%}
#api-ref button:disabled{color:var(--bk-muted);background:var(--bk-page);border-color:var(--bk-line)}
#api-ref :is(select,input){display:block;width:100%;margin-top:.35rem;font:400 1rem/1.4 var(--bk-font);padding:.65rem;border:1px solid var(--bk-control);border-radius:var(--bk-field);color:var(--bk-ink);background:var(--bk-paper)}
#ar-contract summary{padding:.65rem 0;color:var(--bk-link)}
#ar-contract[open]{padding-bottom:.35rem}
#ar-filters{display:grid;grid-template-columns:minmax(0,1.65fr) repeat(2,minmax(0,1fr));gap:.75rem;border:0;min-width:0;padding:0;margin:1.25rem 0 .75rem}
#ar-filters label{min-width:0;font-size:.875rem;font-weight:600}
#api-ref .ar-line{display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;justify-content:space-between}
#api-ref .ar-line>*{min-width:0;max-width:100%}
#api-ref .ar-note,#ar-state,#ar-page{color:var(--bk-muted);font-size:.875rem}
#ar-state{display:flex;align-items:center;min-height:44px}
#ar-reset{color:var(--bk-link);border-color:transparent}
#ar-list{list-style:none;margin:.75rem 0 1rem;padding:0}
#api-ref #ar-list>li{margin:0}
#api-ref .ar-op,.ar-panel{border:1px solid var(--bk-line);border-radius:var(--bk-radius);margin-top:.625rem}
.ar-panel{padding:1rem;background:var(--bk-page)}
#api-ref .ar-op[open]{border-color:var(--bk-control);box-shadow:inset 3px 0 var(--bk-link)}
#api-ref .ar-op>summary{display:grid;grid-template-columns:5.5rem minmax(0,1fr) auto 1rem;gap:.35rem .875rem;align-items:center;list-style:none;padding:1rem;border-radius:var(--bk-radius)}
#api-ref .ar-op>summary::-webkit-details-marker{display:none}
#api-ref .ar-op>summary:hover,#api-ref .ar-op[open]>summary{background:var(--bk-page)}
#api-ref .ar-op>summary::after{content:'';width:.55rem;height:.55rem;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);justify-self:center}
#api-ref .ar-op[open]>summary::after{transform:rotate(225deg)}
.ar-method{align-self:start;display:inline-block;background:var(--bk-navy);color:white;border-radius:var(--bk-field);padding:.3rem .4rem;font:700 .8125rem/1.45 ui-monospace,monospace;text-align:center}
#api-ref .ar-method[data-method=DELETE]{background:var(--bk-action)}
#api-ref .ar-label code{background:transparent;display:block;padding:0;font-weight:650;font-size:.9375rem}
.ar-label span{display:block;font-weight:400;margin-top:.25rem}
.ar-group{font-weight:500;text-align:end;max-width:10rem}
.ar-body{padding:0 clamp(.85rem,3vw,1.4rem) 1rem}
.ar-block{border-top:1px solid var(--bk-line);padding-block:1rem}
#api-ref .ar-block:last-child{padding-bottom:0}
#api-ref .ar-block p{max-width:100%;margin:.4rem 0}
#api-ref .ar-body summary{padding:.65rem 0;color:var(--bk-link);font-weight:600}
#api-ref .ar-body details+details{border-top:1px solid var(--bk-line)}
#api-ref .ar-body dl{margin:.5rem 0}
#api-ref .ar-body dl>div{padding:.625rem 0;border-top:1px solid var(--bk-line)}
#api-ref .ar-body dt{font-weight:600}
#api-ref .ar-body dd{margin:.25rem 0 0;color:var(--bk-muted)}
#api-ref .ar-body pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.875rem}
#api-ref .ar-body pre code{background:transparent}
#api-ref .ar-warning{border-left:3px solid var(--bk-link);padding:.5rem .875rem;background:var(--bk-tint);border-radius:var(--bk-field)}
#api-ref .ar-body .ar-code{padding:.75rem;background:var(--bk-page);border-radius:var(--bk-field)}
#api-ref .ar-body .ar-error{color:var(--bk-danger)}
@media(min-width:921px){.reading{width:min(82rem,100% - 2rem)}}
@media(min-width:921px) and (max-width:1100px),(max-width:46rem){
  #ar-filters{grid-template-columns:repeat(2,minmax(0,1fr))}
  #ar-filters label:first-of-type{grid-column:1/-1}
  #api-ref .ar-op>summary{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 1rem;gap:.6rem;padding:.875rem}
  .ar-method{justify-self:start;max-width:100%}
  .ar-group{grid-column:2;grid-row:1}
  .ar-label{grid-row:2;grid-column:1/-1}
  #api-ref .ar-op>summary::after{grid-area:1/3}
}
@media(max-width:32rem){
  #ar-filters{grid-template-columns:minmax(0,1fr)}
  #ar-pager>*{flex:1 1 8rem}
  #ar-pager #ar-page{flex-basis:100%;order:-1}
}
@media(forced-colors:active){#api-ref .ar-method,#api-ref .ar-op[open]{border:2px solid CanvasText}}
`;
