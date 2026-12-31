// Dashboard and settings share a shell but only the preferences form has the saved theme.
// Apply the last confirmed value before paint, scoped to this user on this browser.
export const settingsThemeScript = `
(() => {
  const id = document.currentScript.dataset.user;
  const key = id && 'bk.settings.theme.' + id;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference;
  try { if (key) preference = localStorage.getItem(key); } catch {}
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
    try { if (key) preference = localStorage.getItem(key); } catch {}
    apply();
  }
  window.addEventListener('storage',event=>{ if (key && event.key===key) sync(); });
  window.addEventListener('pageshow',event=>{ if (event.persisted) sync(); });
  apply();
})();`;

export const settingsThemeStyles = `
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
  --bk-action:#ffabce;--bk-danger:var(--color-bk-danger);--bk-success:var(--color-bk-success);
  color:var(--navy);background:var(--color-bk-page)
}
html[data-settings-theme=dark] #konten #view{
  --color-bk-selected:#9dbce9;--bk-selection-bg:#50253f;--bk-selection-ink:#ffd7e7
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
html[data-settings-theme=dark] #konten #view :is(.bk-button--primary,.primary,.connect-trigger):not(:disabled){color:white;border:1px solid #f388b1}
html[data-settings-theme=dark] #konten #view button:disabled{background:var(--color-bk-page);color:var(--mut);border-color:var(--border);opacity:1}
html[data-settings-theme=dark] #konten #view :is(.account-list [data-confirm] button,.disconnect button,[data-delete],[data-task=delete]){color:var(--bk-danger)}
html[data-settings-theme=dark] #konten #view :is(.bk-destructive,.pf-final,#bi-void):not(:disabled){background:#a52332;color:white;border:1px solid var(--bk-danger)}
html[data-settings-theme=dark] #konten :focus-visible{outline:3px solid #8dcaff!important;outline-offset:3px!important}
`;
