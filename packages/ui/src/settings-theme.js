// Settings subpages share a shell but only the preferences form has the saved theme.
// Apply the last confirmed value before paint, scoped to this user on this browser.
export const settingsThemeScript = `
(() => {
  const id = document.currentScript.dataset.user;
  const key = id && 'bk.settings.theme.' + id;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference;
  try { if (key) preference = localStorage.getItem(key); } catch {}
  function apply() {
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
  apply();
})();`;

export const settingsThemeStyles = `
html[data-settings-theme=dark] body.settings-frame{
  --navy:#f3f6fc;--mut:#beccde;--border:#40526b;
  background:#10192a;color:var(--navy)
}
html[data-settings-theme=dark] #konten{
  color-scheme:dark;
  --color-bk-ink:var(--navy);--color-bk-navy:var(--navy);
  --color-bk-muted:var(--mut);--color-bk-line:var(--border);
  --color-bk-page:#10192a;--color-bk-surface:#19283e;--color-bk-control:#7d91ad;
  --color-bk-success:#81e7bf;--color-bk-danger:#ffa6b9;
  --bk-action:#ffabce;--bk-danger:var(--color-bk-danger);--bk-success:var(--color-bk-success);
  color:var(--navy);background:var(--color-bk-page)
}
html[data-settings-theme=dark] #konten #view{
  --bk-selection-bg:#50253f;--bk-selection-ink:#ffd7e7
}
html[data-settings-theme=dark] #view .account-content{
  --bk-page:var(--color-bk-page);--bk-muted:var(--mut);--bk-line:var(--border);
  --bk-ink:var(--navy);--bk-navy:var(--navy);--bk-tint:var(--bk-selection-bg)
}
html[data-settings-theme=dark] #konten :is(.block,.bk-card,dialog,label.choice,.bk-shellbar,#toggle){
  background:var(--color-bk-surface);color:var(--navy);border-color:var(--border)
}
html[data-settings-theme=dark] #konten #view :is(input:not([type=checkbox],[type=radio]),select,textarea,.bk-button:not(.bk-button--primary),button:where(:not(.bk-button,.primary,.connect-trigger,.connect-row,.pf-final,#bi-void,.link-result button))){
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
html[data-settings-theme=dark] #konten .social-avatar{background:#32496b}
html[data-settings-theme=dark] #konten .state.active{background:#103c36}
html[data-settings-theme=dark] #konten :focus-visible{outline:3px solid #8dcaff!important;outline-offset:3px!important}
`;
