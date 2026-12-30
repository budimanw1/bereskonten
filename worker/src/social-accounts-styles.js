export const socialStyles = `
.social #view .social-content{
  --mut:var(--color-bk-muted);--navy:var(--color-bk-navy);--border:var(--color-bk-line);
  display:grid;grid-template-columns:minmax(0,1fr);gap:var(--spacing-bk-lg);min-width:0;
}
.social #view :is(h2,h3,p,ul,form){margin:0}
.social #view .plan{display:flex;flex-wrap:wrap;gap:0 var(--spacing-bk-md);align-items:center}
.social #view .social-content a:not(.bk-button,.connect-row){color:var(--color-bk-action);display:inline-flex;align-items:center;font-weight:500}
.social #view .social-panel{container:accounts / inline-size;padding:0;overflow:hidden;min-width:0}
.social #view #linked{padding:var(--spacing-bk-card);font-size:var(--text-bk-section);line-height:var(--text-bk-section--line-height)}
.social-list{padding:0;list-style:none}
.social-account,.social-columns{
  display:grid;align-items:center;gap:var(--spacing-bk-md);padding:var(--spacing-bk-lg) var(--spacing-bk-card);
  grid-template-columns:2.75rem minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) 5.5rem;
  border-top:1px solid var(--color-bk-line);
}
.social-columns{background:var(--color-bk-page);color:var(--color-bk-muted);font-size:var(--text-bk-note);font-weight:500;padding-block:var(--spacing-bk-md)}
.social-columns span:first-child{grid-column:span 2}
.social-columns span:last-child{text-align:right}
.social-avatar{position:relative;display:grid;place-items:center;width:2.5rem;height:2.5rem;border-radius:50%;background:var(--color-bk-navy);color:white;font-weight:600}
.social-avatar img{border-radius:50%;width:100%;height:100%;object-fit:cover}
.social-platform{position:absolute;bottom:-4px;right:-4px;display:grid;place-items:center;background:white;color:var(--color-bk-ink);border-radius:50%;padding:2px}
.social-platform svg{width:1rem;height:1rem}
.social-main{display:grid;min-width:0;gap:var(--spacing-bk-xs)}
.social-main small,.social-date{font-size:var(--text-bk-note);color:var(--color-bk-muted)}
.social-main strong{font-weight:600}
.date-prefix{display:none}
.social-account .state{justify-self:start;padding:4px 8px;border-radius:var(--radius-bk-control);font-size:var(--text-bk-badge);font-weight:500;color:var(--color-bk-muted);background:var(--color-bk-page)}
.social-account .state.active{background:color-mix(in srgb,var(--color-bk-success) 9%,white);color:var(--color-bk-success)}
.social #view .disconnect{justify-self:end;display:block}
.social #view .disconnect button{background:transparent;color:var(--color-bk-muted);font:inherit;border:0;padding:4px;cursor:pointer;min-height:var(--target)}
.social #view .disconnect button:hover{color:var(--color-bk-danger);text-decoration:underline}
.social .account-pages{display:flex;align-items:center;flex-wrap:wrap;justify-content:center;gap:12px;padding:16px;border-top:1px solid var(--border)}
.social #view .empty{text-align:center;padding:var(--spacing-bk-section);background:var(--color-bk-page)}
.social #view .empty p{margin-bottom:16px}
.social #view .connect-trigger{color:white;background:var(--color-bk-action);font-weight:500;border:0;min-height:var(--control);border-radius:var(--radius-bk-control);padding:8px 16px}
.social #view .connect-trigger:hover{background:var(--color-bk-hover)}
@container accounts (width < 48rem){
  .social-columns{display:none}
  .social-account{grid-template-columns:2.75rem minmax(0,1fr) auto;gap:4px 12px;padding:16px}
  .social-avatar{grid-row:1/3;align-self:start}
  .social-main,.social-network,.social-date{grid-column:2}
  .social-network{color:var(--color-bk-muted);font-size:var(--text-bk-note)}
  .date-prefix{display:inline}
  .social-account .state{grid-column:3;grid-row:1;justify-self:end}
  .social #view .disconnect{grid-column:3;grid-row:2/4}
}
@container accounts (width < 28rem){
  .social-account{grid-template-columns:2.75rem minmax(0,1fr) auto;gap:4px 8px}
  .social-main,.social-network{grid-column:2/4}
  .social-date{grid-column:1/-1;margin-top:8px}
  .social-account .state{grid-row:4;grid-column:1/3;justify-self:start}
  .social #view .disconnect{grid-row:4;grid-column:3}
}
html:has(#connect-dialog[open],#connect-link-dialog[open]){overflow:hidden}
#connect-dialog,#connect-link-dialog{position:fixed;inset:0;margin:auto;width:min(var(--spacing-bk-dialog),calc(100% - 32px));max-height:90dvh;overflow-y:auto;overscroll-behavior:contain;padding:0;border-radius:var(--radius-bk-card);color:var(--navy);background:white}
#connect-dialog::backdrop,#connect-link-dialog::backdrop{background:rgba(10,20,40,.56)}
.connect-inner{padding:20px 24px 24px}
.connect-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.social #view #connect-title,.social #view #connect-link-title{margin:0;font-size:var(--type-section)}
#connect-close,#connect-link-close{width:44px;min-height:44px}
#connect-close:hover,#connect-link-close:hover{background:var(--color-bk-page)}
.social #view #connect-dialog .connect-row{font:inherit;background:none;border:0;cursor:pointer;display:flex;width:100%;align-items:center;gap:12px;padding:12px 8px;min-height:64px;text-decoration:none;color:var(--navy);border-radius:8px;text-align:left}
.connect-row[href]:hover,button.connect-row:hover,#connect-dialog .connect-row:focus-visible{background:var(--color-bk-page)}
.connect-row>svg:first-child{width:24px;height:24px}
.connect-row>span:first-of-type{flex:1;min-width:0;overflow-wrap:anywhere}
.connect-row strong,.connect-row small{display:block}
.connect-row strong{font-weight:600}
.connect-row small,.connect-row>svg:last-child,.connect-progress{color:var(--mut)}
.connect-row[aria-disabled=true]{cursor:not-allowed;background:#f6f7fa}
.connect-row[aria-disabled=true] svg{filter:grayscale(1)}
.connect-row[aria-busy=true]{cursor:progress}
.connect-progress:empty,.connect-progress:not(:empty)+svg{display:none}
.connect-progress{font-size:var(--type-note);max-width:40%;overflow-wrap:anywhere}
.social #view #connect-note{margin-top:16px;font-size:var(--type-note);line-height:var(--line-body);color:var(--mut)}
.social #view #connect-error,.social #view .quota{padding:12px;margin-bottom:12px;border-radius:8px;overflow-wrap:anywhere}
.social #view .quota{background:#f6f7fa}
@media(max-width:639.98px){
 #connect-dialog,#connect-link-dialog{inset:auto 0 0;width:100%;max-width:none;max-height:90dvh;margin:0;border-radius:var(--radius-bk-card) var(--radius-bk-card) 0 0}
 .connect-inner{padding:12px 16px calc(20px + env(safe-area-inset-bottom))}
 .social #view #connect-dialog .connect-row{gap:8px}
 .social #view .connect-trigger{padding-inline:12px}
}
.social #view .connect-link-card{max-width:100%;box-sizing:border-box}
.social #view .connect-link-row{margin-top:12px;border-top:1px solid var(--border);border-radius:0 0 8px 8px}
.social #view .connect-link-row>svg:first-child{color:var(--color-bk-action)}
.social #view .connect-link-card h2{display:flex;align-items:center;gap:8px}
.social #view .connect-link-card h2 svg{width:20px;height:20px;color:var(--color-bk-action)}
.social #view .connect-link-card>p{color:var(--mut);font-size:var(--type-note);line-height:var(--line-body);max-width:72ch}
.social #view .connect-link-form{margin-top:20px}
.social #view .connect-link-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:end}
.social #view .connect-link-grid label{display:grid;gap:8px;min-width:0;font-weight:500}
.social #view .connect-link-grid :is(input,select){width:100%;min-width:0;box-sizing:border-box;min-height:44px;padding:8px 12px;border:1px solid var(--border);border-radius:6px;background:white;color:var(--navy);font:inherit}
.social #view .connect-link-grid fieldset{border:0;padding:0;margin:0;min-width:0}
.social #view .connect-link-grid legend{font-weight:500;margin-bottom:8px;padding:0}
.social #view .connect-link-grid .choices{display:flex;flex-wrap:wrap;gap:8px}
.social #view .connect-link-grid label.choice{display:flex;align-items:center;gap:8px;min-height:44px;padding:8px 12px;border:1px solid var(--border);border-radius:8px;background:white;cursor:pointer}
.social #view .connect-link-grid label.choice:has(input:checked){border-color:var(--color-bk-action);background:#fdf2f6}
.social #view .connect-link-grid .choice input{width:18px;height:18px;min-height:0;padding:0;accent-color:var(--color-bk-action)}
.social #view .connect-link-grid .actions{display:flex}.social #view .connect-link-grid .primary{width:100%}
.social #view .connect-link-grid .primary{background:var(--color-bk-action);color:white;border:0;border-radius:8px;padding:10px 18px;min-height:44px;font:inherit;font-weight:600;cursor:pointer}
.social #view .connect-link-card h3{margin-top:24px}
.social #view .connect-link-card .account-list{list-style:none;padding:0;margin:8px 0 0}
.social #view .connect-link-card .account-list li{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 0;border-top:1px solid var(--border)}
.social #view .connect-link-card .account-list span{color:var(--mut);font-size:var(--type-note)}
.social #view .connect-link-card .account-list form{margin-left:auto}


.social #view :is(.feedback,#social-busy,#link-busy,#connect-error,.quota){padding:12px 16px;border-radius:var(--radius-bk-card);background:var(--color-bk-page)}
.social #view .feedback[role=status]{color:var(--color-bk-success)}
.social #view [role=alert]{color:var(--color-bk-danger)}
.social #view [hidden]{display:none}
.social #view .connect-heading{position:sticky;top:0;z-index:1;background:var(--color-bk-surface);padding-block:4px}
.social #view .connect-heading h2{line-height:var(--text-bk-section--line-height)}
.social #view .connect-heading button,.social #view .connect-row svg{flex:none}
.social #view .connect-row small{font-size:var(--text-bk-note);line-height:var(--text-bk-note--line-height)}
.social #view #connect-dialog .connect-row:is(:hover,:focus-visible){background:var(--color-bk-page)}
.social #view #connect-dialog #connect-link-open{margin-top:16px;border:1px solid var(--color-bk-line);background:var(--color-bk-page);border-radius:var(--radius-bk-card)}
.social #view #connect-dialog #connect-link-open:hover{border-color:var(--color-bk-action)}
.social #view #connect-dialog .connect-row[aria-disabled=true]{cursor:not-allowed;color:var(--mut)}
.social #view .link-result{display:grid;gap:12px;padding:16px;margin-top:16px;background:var(--color-bk-page);border-radius:var(--radius-bk-card)}
.social #view .link-result label{display:grid;gap:8px;min-width:0}
.social #view .link-result button,.social #view .connect-link-form .bk-button--primary{width:100%;background:var(--color-bk-action);color:white;border:none;border-radius:var(--radius-bk-control);cursor:pointer}
.social #view .connect-link-card :is(.bk-input,select){font-size:var(--field-size);border-color:var(--color-bk-control);min-height:var(--target)}
.social #view .connect-link-grid .choice{flex:1 1 auto}
.social #view .connect-link-grid .choice input{flex:none}
.social #view .connect-link-card form[aria-busy=true]{opacity:.7}
.social #view .connect-link-card .account-list li>*{min-width:0;overflow-wrap:anywhere}
.social #view .bk-modal :focus-visible{scroll-margin-block:5rem 1rem}
@media(width < 40rem){
  .social #view .settings-title .connect-trigger{width:100%}
  .social #view .connect-inner{padding-top:4px}
}
`;