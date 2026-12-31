// Dashboard and settings share a shell but only the preferences form has the saved theme.
// Apply the last confirmed value before paint, scoped to this user on this browser.
export const settingsThemeScript = `
(() => {
  const id = document.currentScript.dataset.user;
  // Clear the brief loop guard once the authenticated shell actually renders.
  try { if (id) sessionStorage.removeItem('bk.auth.redirectAt'); } catch {}
  const key = id && 'bk.settings.theme.' + id;
  const accentKey = id && 'bk.settings.accent.' + id;
  const accents = ['Navy','Pink','Ungu','Oranye','Monokrom'];
  function accent(value) {
    document.documentElement.dataset.accent = accents.includes(value) ? value : 'Navy';
  }
  document.addEventListener('bk-settings-accent',event=>{
    if (!accents.includes(event.detail)) return;
    accent(event.detail);
    try { if (accentKey) localStorage.setItem(accentKey,event.detail); } catch {}
  });
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference;
  function apply() {
    try {
      if(key) localStorage.setItem('bk.public.theme',preference==='Gelap'?'dark':preference==='Terang'?'light':'system');
    } catch {}
    const dark = preference === 'Gelap' || (preference !== 'Terang' && system.matches);
    document.documentElement.dataset.settingsTheme = dark ? 'dark' : 'light';
  }
  document.addEventListener('bk-settings-theme', event => {
    if (!['Gelap', 'Terang', 'Sistem', 'Ikuti mode'].includes(event.detail)) return;
    preference = event.detail;
    apply();
    try { if (key) localStorage.setItem(key, preference); } catch {}
  });
  system.addEventListener('change', apply);
  function sync() {
    try {
      if (key) preference = localStorage.getItem(key);
      accent(accentKey && localStorage.getItem(accentKey));
    } catch { accent('Navy'); }
    apply();
  }
  window.addEventListener('storage',event=>{ if (key && (!event.key || event.key===key || event.key===accentKey)) sync(); });
  window.addEventListener('pageshow',event=>{ if (event.persisted) sync(); });
  sync();
})();`;

// Authenticated surfaces share the same Navy ramp, even without a profile form.
export const navyTokens = `
:root{--action-fill:#1c2c50;--action-hover:#304973;--action-soft:#e7eef9;--action-light:#b7d4ff}
`;

export const settingsThemeStyles = `
${navyTokens}
/* One selected accent. Keep action fills distinct from text on dark surfaces. */
:root[data-accent=Pink]{--action-fill:#a3164f;--action-hover:#82113f;--action-soft:#fff0f6;--action-light:#ffb4d1}
:root[data-accent=Ungu]{--action-fill:#5b328c;--action-hover:#43256a;--action-soft:#f1eafa;--action-light:#dcc0ff}
:root[data-accent=Oranye]{--action-fill:#93400c;--action-hover:#723009;--action-soft:#fff0e1;--action-light:#ffc597}
:root[data-accent=Monokrom]{--action-fill:#303946;--action-hover:#17202d;--action-soft:#e9edf2;--action-light:#e1e7ef}
body.settings-frame{
  --color-bk-action:var(--action-fill);--color-bk-hover:var(--action-hover);
  --color-bk-focus:var(--action-fill);--color-bk-accent:var(--action-light);
  --bk-focus:var(--action-fill);--bk-hover:var(--action-hover);--bk-action:var(--action-fill);
  --bk-pink-text:var(--bk-action);--bk-pink-btn:var(--action-fill);--bk-pink-btn-hover:var(--action-hover);
  --bk-tint:var(--action-soft);--accent:var(--action-fill)
}
.settings-frame #side{--color-bk-selected:color-mix(in srgb,var(--action-light) 19%,#14213d)}
.settings-frame #side.bk-sidebar .settings-top .primary{box-shadow:inset 0 0 0 1px var(--action-light)}
.settings-frame #side.bk-sidebar .bk-nav[aria-current=page]{box-shadow:inset 3px 0 var(--action-light)}
.settings-frame #konten :is(input[type=radio],input[type=checkbox]){accent-color:var(--bk-action)}
.settings-frame #konten #view :is(.cal-switch [aria-pressed=true],.cal-day[aria-current=date],.q-switch [aria-current=page]){
  color:white;background:var(--action-fill)
}
.settings-frame #konten .connect-link-grid label.choice:has(:checked){background:var(--bk-selection-bg)}
.settings-frame #konten #view :is(.bk-button--primary,.primary,.connect-trigger):not(:disabled,.bk-destructive,.pf-final,#bi-void):hover{background:var(--action-hover)}
.settings-frame #konten #view :is(.bk-button--primary,.primary,.connect-trigger):focus-visible{box-shadow:0 0 0 2px var(--color-bk-surface)!important}

html[data-settings-theme=dark] body.settings-frame{
  --navy:#f3f6fc;--mut:#beccde;--border:#40526b;
  background:#10192a;color:var(--navy)
}
html[data-settings-theme=dark] #konten{
  color-scheme:dark;
  --color-bk-ink:var(--navy);--ink:var(--navy);--color-bk-navy:var(--navy);
  --color-bk-muted:var(--mut);--color-bk-line:var(--border);
  --color-bk-page:#10192a;--color-bk-surface:#19283e;--color-bk-control:#7d91ad;
  --color-bk-success:#81e7bf;--color-bk-danger:#ffa6b9;
  --bk-action:var(--action-light);--bk-focus:var(--action-light);--color-bk-focus:var(--action-light);
  --bk-pink-text:var(--action-light);--accent:var(--action-light);--bk-danger:var(--color-bk-danger);--bk-success:var(--color-bk-success);
  color:var(--navy);background:var(--color-bk-page)
}
html[data-settings-theme=dark] #konten #view{
  --color-bk-selected:var(--action-light);--bk-selection-bg:color-mix(in srgb,var(--action-light) 15%,#19283e);--bk-selection-ink:var(--action-light)
}
html[data-settings-theme=dark] #view .account-content{
  --bk-page:var(--color-bk-page);--bk-muted:var(--mut);--bk-line:var(--border);
  --bk-ink:var(--navy);--bk-navy:var(--navy);--bk-tint:var(--bk-selection-bg)
}
html[data-settings-theme=dark] #konten :is(.block,.bk-card,dialog,label.choice,.bk-shellbar,#toggle){
  background:var(--color-bk-surface);color:var(--navy);border-color:var(--border)
}
html[data-settings-theme=dark] #konten #view :is(input:not([type=checkbox],[type=radio]),select,textarea,.bk-button:not(.bk-button--primary),button:where(:not(.bk-button,.primary,.connect-trigger,.connect-row,.pf-final,#bi-void,.link-result button,.cal-day,[aria-pressed=true]))){
  background:var(--color-bk-page);color:var(--navy);border-color:var(--color-bk-control)
}
html[data-settings-theme=dark] #konten #view :is(.bk-button:not(.bk-button--primary),button[data-copy]):hover{
  background:#31435d;color:white
}
html[data-settings-theme=dark] #konten #view :is(.primary,.pf-final,#bi-void):not(:disabled){
  color:white;background:var(--color-bk-action)
}
html[data-settings-theme=dark] #konten #view :is(.pf-choice,.bi-plan,label.choice):has(:checked){
  background:var(--bk-selection-bg);border-color:var(--bk-action);box-shadow:none
}
html[data-settings-theme=dark] #konten #view .social-content a:not(.bk-button,.connect-row){color:var(--bk-action)}
html[data-settings-theme=dark] #konten :is(.bk-shellbar a:hover,.connect-link-card h2 svg){
  color:var(--bk-action)
}
html[data-settings-theme=dark] #konten #view .social-platform{color:#14213d}
html[data-settings-theme=dark] #konten #view :is(.connect-row[aria-disabled=true],.quota){background:var(--color-bk-page)}
html[data-settings-theme=dark] #konten #view :is(.bk-help,.bk-heading,.bk-title){overflow-wrap:anywhere}
html[data-settings-theme=dark] #konten #view .bk-button.bk-destructive:hover{background:#801526}
html[data-settings-theme=dark] #konten #view .bk-button.bk-button--primary:disabled{color:var(--mut)}
html[data-settings-theme=dark] #konten #view .bk-button:not(.bk-button--primary):hover{background:#31435d}
html[data-settings-theme=dark] #konten #view :is(.bk-error,.bk-field-error,.cp-warning,#cp-error){color:var(--bk-danger)}
html[data-settings-theme=dark] #konten .social-avatar{background:#32496b}
html[data-settings-theme=dark] #konten .state.active{background:#103c36}
html[data-settings-theme=dark] #konten #view :is(.bk-input,input,textarea)::placeholder{color:var(--mut)}
html[data-settings-theme=dark] #konten #view :is(.cal-day,.cal-switch button):hover{background:#31435d;color:white}
html[data-settings-theme=dark] #konten #view :is(.cal-switch [aria-pressed=true],.cal-day[aria-current=date],.q-switch [aria-current=page],.q-switch [aria-current=page] span){
  color:var(--bk-selection-ink);background:var(--bk-selection-bg);box-shadow:inset 0 0 0 1px var(--bk-action)
}
html[data-settings-theme=dark] #konten #view .q-switch [aria-current=page] span{box-shadow:none}
html[data-settings-theme=dark] #konten #view :is(.ov-link,.idea-convert,.idea-notice a,.q-more,.q-less,.cal-jump,.cal-chip,summary,.st-account a){color:var(--bk-action)}
html[data-settings-theme=dark] #konten #view :is(.cp-target,.cp-options label):has(:checked){border-color:var(--bk-action)}
html[data-settings-theme=dark] #konten #view :is(.bk-button--primary,.primary,.connect-trigger):not(:disabled){color:white;border:1px solid var(--action-light)}
html[data-settings-theme=dark] #konten #view button:disabled{background:var(--color-bk-page);color:var(--mut);border-color:var(--border);opacity:1}
html[data-settings-theme=dark] #konten #view :is(.account-list [data-confirm] button,.disconnect button,[data-delete],[data-task=delete]){color:var(--bk-danger)}
html[data-settings-theme=dark] #konten #view :is(.bk-destructive,.pf-final,#bi-void):not(:disabled){background:#a52332;color:white;border:1px solid var(--bk-danger)}
html[data-settings-theme=dark] #konten #view :is(.bk-ui a:not(.bk-button,.connect-row),.connect-link-row>svg:first-child){color:var(--bk-action)}
html[data-settings-theme=dark] #konten #view :is(.bk-ui a.bk-button--primary,.primary):not(:disabled){color:white}
html[data-settings-theme=dark] #konten #view :is(.bi-plan,.cp-target,.cp-options label,.pf-choice):has(:checked){border-color:var(--bk-action)}
html[data-settings-theme=dark] #konten :focus-visible{outline:3px solid var(--bk-focus)!important;outline-offset:3px!important}
html[data-settings-theme] #konten #view #cal-grid :focus-visible{outline-offset:-3px!important}
html[data-settings-theme] #konten #view #cal-grid .cal-day[aria-current=date]:focus-visible{outline-color:white!important}
@media(forced-colors:active){
  html[data-settings-theme] #konten :focus-visible,
  html[data-settings-theme] #konten #view #cal-grid .cal-day[aria-current=date]:focus-visible{outline-color:Highlight!important}
  #view :is(.cal-anchor,.bi-plan:has(:checked),.pf-choice:has(:checked)){outline:2px solid Highlight;outline-offset:-2px}
}
`;
