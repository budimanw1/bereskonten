export const billingStyles = `
#bi{
  container:billing / inline-size;min-width:0;width:100%;overflow-wrap:anywhere;
  font-variant-numeric:tabular-nums;--bi-gap:var(--spacing-bk-lg,1rem)
}
#bi [hidden],#bi :is(p,ul):empty,#bi dialog:not([open]){display:none!important}
#bi :is(h2,h3,p,ul,fieldset,dl,dd,li){margin:0;padding:0}
/* IDs inside :is() used to override every column breakpoint, including plan cards. */
#bi :where(.bi-current,.bi-checkout,.bi-plans,.bi-fields,.bi-box,.bi-plan,dl,#bi-history,#bi-detail,#bi-order,#bi-confirm){
  display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:var(--bi-gap);min-width:0
}
#bi :is(.bi-row,.bi-code){display:flex;align-items:center;gap:.75rem;justify-content:space-between;flex-wrap:wrap}
#bi .bi-row>*{min-width:0;max-width:100%}
#bi .bi-current{grid-template-columns:repeat(2,minmax(0,1fr))}
#bi :is(.bi-current,.bi-fields,.bi-checkout,#bi-list li)>*{min-width:0}
#bi .bi-current>div{display:grid;align-content:start;justify-items:start;gap:.375rem}
#bi .bi-current>div+div{border-inline-start:1px solid var(--border);padding-inline-start:var(--card-pad)}
#bi :is(.bi-current>div>strong,.bi-total){font-size:var(--type-section);line-height:var(--line-section,1.5rem);color:var(--navy)}
#bi a{display:inline-flex;align-items:center;min-height:2.75rem}
#bi :is(.bk-button,.bk-input){min-height:var(--control);max-width:100%}
#bi .bk-input{font-size:var(--type-input)}
#bi .bk-button--primary:not(:disabled){color:white;background:var(--color-bk-action);border-color:var(--color-bk-action)}
#bi .bk-button--primary:hover:not(:disabled){background:var(--bk-hover)}
#bi .bi-plans{grid-template-columns:repeat(4,minmax(0,1fr));gap:.75rem}
#bi .bi-plan{
  padding:.875rem;gap:.375rem;background:var(--color-bk-surface);
  border:1px solid var(--color-bk-line);border-radius:var(--radius-bk-card,8px);cursor:pointer
}
#bi .bi-plan:hover{border-color:var(--mut)}
#bi .bi-plan:has(:checked){background:var(--bk-selection-bg);border-color:var(--color-bk-action);box-shadow:inset 0 0 0 1px var(--color-bk-action)}
#bi .bi-plan :is(strong,b){color:var(--navy);font-size:var(--type-section);font-weight:600}
#bi .bi-plan input{width:1.125rem;min-height:0;height:1.125rem;margin:0;padding:0;accent-color:var(--color-bk-action)}
#bi .bi-checkout{align-items:start;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);padding-top:var(--bi-gap);border-top:1px solid var(--border)}
#bi .bi-checkout .bi-box{gap:.625rem}
#bi .bi-box>p:not([role]){color:var(--mut);font-size:var(--text-bk-note)}
#bi .bi-current a{justify-self:start}
#bi .bi-current [role=status]{overflow-wrap:anywhere;max-width:100%}
#bi .bi-plan .bi-row{flex-wrap:nowrap;align-items:center}
#bi .bi-plan .bi-row input{flex:none}
#bi #bi-history:has(#bi-list:empty){row-gap:.5rem}
#bi #bi-list button{max-width:100%;white-space:normal}
#bi .bi-plan:focus-within{outline:3px solid var(--bk-focus);outline-offset:2px}
#bi .bi-code{margin-block:.5rem;gap:.5rem}
#bi .bi-code input{flex:1 1 10rem;min-width:0}
#bi :where(.bi-box,#bi-confirm){background:var(--color-bk-page);padding:var(--bi-gap);border-radius:var(--radius-bk-card,8px);gap:.75rem}
#bi dl{gap:.5rem}
#bi dl .bi-row{gap:.25rem .75rem}
#bi dt{color:var(--mut)}
#bi dd{text-align:end;margin-inline-start:auto;font-weight:500}
#bi-cost dl>div:last-child{padding-top:.75rem;border-top:1px solid var(--border)}
#bi-cost dl>div:last-child dd{font-weight:600}
#bi #bi-history{scroll-margin-top:5rem}
#bi #bi-list li{
  display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) auto;
  gap:.75rem;align-items:center;padding-block:.875rem;border-top:1px solid var(--border)
}
#bi li small{display:block;margin-top:.25rem}
#bi .bi-status{font-size:var(--type-badge);font-weight:500;justify-self:start;background:var(--color-bk-page);padding:.25rem .625rem;border-radius:1rem}
#bi [data-status=pending]{background:#fff3d7;color:#774400}
#bi [data-status=paid]{background:#e6f6ef;color:#096547}
#bi #bi-more{justify-self:center}
#bi :is([role=alert],#bi-cancel){color:var(--color-bk-danger,#ab243f)}
#bi #bi-void{background:var(--color-bk-danger,#ab243f);color:white}
#bi dialog[open]{
  display:grid;grid-template-columns:minmax(0,1fr);gap:var(--bi-gap);inset:0;position:fixed;margin:auto;
  width:min(32rem,calc(100% - 2rem));max-height:90dvh;overflow:auto;background:var(--color-bk-surface);color:var(--navy)
}
#bi dialog::backdrop{background:rgb(20 33 61 / .55)}
html:has(#bi dialog[open]){overflow:hidden}
#bi #bi-detail .bi-box{text-align:center;justify-items:center;gap:.375rem}
#bi .bi-total{user-select:all}
#bi :focus-visible{outline:3px solid var(--bk-focus,#175ac2)!important;outline-offset:3px!important}
@container billing (max-width:50rem){
  #bi .bi-plans{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container billing (max-width:41rem){
  #bi :is(.bi-current,.bi-checkout){grid-template-columns:minmax(0,1fr)}
  #bi .bi-current>div+div{border-inline-start:0;padding-inline-start:0;padding-block-start:var(--bi-gap);border-top:1px solid var(--border)}
  #bi #bi-list li{grid-template-columns:minmax(0,1fr) auto}
  #bi #bi-list button{justify-self:end}
  #bi .bk-input{font-size:1rem}
}
@container billing (max-width:26rem){
  #bi .bi-plans{grid-template-columns:minmax(0,1fr)}
  #bi .bi-plan{gap:.25rem;padding:.75rem}
  #bi :is(.bi-code,#bi-actions,#bi-confirm) button{width:100%}
  #bi #bi-list li{grid-template-columns:minmax(0,1fr)}
  #bi #bi-list button{justify-self:stretch}
}
#bi .bi-merchant{display:grid;grid-template-columns:minmax(0,1fr);gap:.75rem;overflow-wrap:anywhere}
#bi .bi-merchant img{display:block;width:min(100%,17rem);height:auto;box-sizing:border-box;padding:.75rem;background:white;justify-self:center;filter:none}
#bi .bi-merchant ol{padding-inline-start:1.5rem;margin:0}
#bi dialog :is(button,a){min-height:2.75rem;white-space:normal;overflow-wrap:anywhere}
#bi dialog a{display:inline-flex;align-items:center}
#bi dialog :focus-visible{outline:3px solid var(--color-bk-focus,currentColor);outline-offset:3px}
@media (any-pointer:coarse){#bi :is(.bk-button,.bk-input){min-height:2.75rem}}
`;
