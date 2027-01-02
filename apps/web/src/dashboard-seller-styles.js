export const sellerStyles=`
#view .ss{display:grid;gap:1.5rem;max-width:68rem;margin-inline:auto;color:var(--color-bk-ink);overflow-wrap:anywhere}
#view .ss *{min-width:0;box-sizing:border-box}
#view .ss .bk-card{display:grid;gap:1rem;background:var(--color-bk-surface);border:1px solid var(--color-bk-line);border-radius:var(--radius-bk-control,8px);padding:clamp(1rem,2vw,1.5rem)}
#view .ss .ss-hero{grid-template-columns:minmax(0,1fr) auto;align-items:center}
#view .ss :is(h2,h3,p,ul,ol,form){margin:0}
#view .ss h2{font-size:1.125rem;line-height:1.5}
#view .ss h3{font-size:1rem;line-height:1.5}
#view .ss .ss-hero h2{font-size:1.375rem;margin:.25rem 0}
#view .ss .ss-label,#view .ss .ss-note,#view .ss small{color:var(--color-bk-muted);font-size:.875rem;line-height:1.55;max-width:66ch}
#view .ss :is(.ss-strip,.ss-row,nav,form[method=get]){display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
#view .ss .ss-strip{grid-column:1/-1;border-top:1px solid var(--color-bk-line);padding-top:1rem;gap:.75rem 2rem}
#view .ss .ss-row{justify-content:space-between}
#view .ss form[method=get]{align-items:end;max-width:100%}
#view .ss :is(a,button,summary,.ss-confirm,select){min-height:44px;height:auto;white-space:normal;max-width:100%;cursor:pointer}
#view .ss :is(summary,.ss-confirm,nav a,.bk-button){display:inline-flex;align-items:center;gap:.5rem;padding:.625rem .875rem}
#view .ss summary{display:list-item;text-decoration:underline}
#view .ss a:not(.bk-button),#view .ss summary{color:var(--bk-action)}
#view .ss a[aria-current],#view .ss a:not(.bk-button):hover,#view .ss .ss-badge{background:var(--bk-selection-bg,var(--action-soft));color:var(--bk-selection-ink,var(--bk-action));border-radius:.5rem}
#view .ss a[aria-current]{font-weight:600;box-shadow:inset 0 -3px currentColor}
#view .ss .ss-badge{padding:.25rem .625rem}
#view .ss :focus-visible{outline:3px solid var(--bk-focus);outline-offset:3px}
#view .ss :is(ul,ol){list-style:none;padding:0}
#view .ss li{padding:.875rem 0;border-top:1px solid var(--color-bk-line)}
#view .ss .ss-chat{display:grid;gap:1.5rem;grid-template-columns:minmax(0,2fr) minmax(0,3fr)}
#view .ss .ss-chat :is(form,section),#view .ss form label{display:grid;gap:.75rem;align-content:start}
#view .ss .ss-chat section{align-self:start}
#view .ss .ss-chat li a{display:block;padding:.75rem}
#view .ss .ss-chat section:first-child ul{max-height:55dvh;overflow:auto;padding:.5rem}
#view .ss .ss-text{white-space:pre-wrap;margin-block:.5rem}
#view .ss form .ss-confirm{display:flex;padding-inline:0}
#view .ss .ss-confirm input{flex:none;width:1.25rem;height:1.25rem}
#view .ss textarea{height:auto;min-height:7rem;width:100%;resize:vertical}
#view .ss [id]{scroll-margin-top:6rem}
@media(max-width:54rem){
 #view .ss :is(.ss-chat,.ss-hero.bk-card){grid-template-columns:minmax(0,1fr)}
 #view .ss .ss-chat section:first-child ul{max-height:30dvh}
 #view .ss :is(textarea,select){font-size:1rem}
}
`;
