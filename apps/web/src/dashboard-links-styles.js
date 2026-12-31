export const linksStyles = `
#view .sl-ui {
  container:shortlinks / inline-size;
  min-width:0; width:100%; --pad:var(--spacing-bk-card);
}
.sl-ui [hidden]{display:none!important}
.sl-ui :is(ul,p,h2,form){padding:0;margin:0;list-style:none}
.sl-ui :is(.sl-row,.sl-actions,.sl-count){display:flex;align-items:center;gap:var(--spacing-bk-sm);flex-wrap:wrap}
.sl-ui .sl-row{justify-content:space-between;gap:var(--spacing-bk-md)}
.sl-ui :is(.sl-row,.sl-item)>*{min-width:0}
.sl-ui svg{width:var(--spacing-bk-icon);height:var(--spacing-bk-icon);flex:none}
.sl-ui :is(a:not(.bk-button),summary){display:inline-flex;align-items:center;gap:var(--spacing-bk-xs);color:var(--color-bk-action);min-height:var(--target);text-decoration:none;cursor:pointer;font-weight:var(--font-weight-bk-medium)}
.sl-ui :is(a:not(.bk-button),summary):hover{text-decoration:underline}
.sl-ui .sl-panel{padding:0}
.sl-ui .sl-panel>.sl-row,.sl-ui .sl-item,.sl-ui .sl-empty{padding:var(--pad)}
.sl-ui .sl-item{border-top:1px solid var(--color-bk-line);display:grid;align-items:center;gap:var(--spacing-bk-lg);grid-template-columns:minmax(0,1fr) minmax(7rem,.3fr) auto}
.sl-ui .sl-item:has([aria-current=true]){box-shadow:inset 3px 0 var(--color-bk-action)}
.sl-ui .sl-name{display:grid;justify-items:start;grid-template-columns:minmax(0,1fr)}
.sl-ui .sl-name a{overflow-wrap:anywhere;max-width:100%}
.sl-ui .sl-count{align-items:baseline;gap:var(--spacing-bk-xs)}
.sl-ui .sl-count a{flex-basis:100%}
.sl-ui strong{font-weight:var(--font-weight-bk-semibold);font-variant-numeric:tabular-nums}
.sl-ui .sl-actions{justify-content:end;max-width:21rem}
.sl-ui [data-delete]{color:var(--color-bk-danger)}
.sl-ui [role=status]:empty{display:none}
.sl-ui small[role=status]{display:block;flex-basis:100%}
.sl-ui .sl-empty{text-align:center}
#view .sl-ui .bk-input{font-size:var(--field-size);min-width:0;width:100%}
#view .sl-ui #sl-search{max-width:20rem}
.sl-ui .sl-stats{display:grid;gap:var(--spacing-bk-md);grid-template-columns:minmax(0,1fr)}
.sl-ui .sl-stats strong{font-size:var(--text-bk-page);line-height:var(--text-bk-page--line-height)}
.sl-ui .sl-chart{display:flex;height:8rem;gap:1%;border-bottom:1px solid var(--color-bk-line)}
.sl-ui .sl-chart span{flex:1;display:flex;align-items:end}
.sl-ui .sl-chart i{width:100%;background:var(--color-bk-selected);border-radius:var(--spacing-bk-xs) var(--spacing-bk-xs) 0 0}
.sl-ui .sl-days{display:grid;gap:var(--spacing-bk-sm);grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr))}
.sl-ui .sl-days>div{display:flex;justify-content:space-between;gap:var(--spacing-bk-xs);flex-wrap:wrap;background:var(--color-bk-page);padding:var(--spacing-bk-sm)}
.sl-ui dialog form{gap:var(--spacing-bk-lg)}
.sl-ui dialog .sl-actions{max-width:none}
.sl-ui #sl-preview{padding:var(--spacing-bk-md);border-radius:var(--radius-bk-control);background:var(--color-bk-page);overflow-wrap:anywhere}
html:has(.sl-ui dialog[open]){overflow:hidden}
@container shortlinks (width < 52rem){
  .sl-ui .sl-item{grid-template-columns:minmax(0,1fr) minmax(7rem,.3fr);align-items:start}
  .sl-ui .sl-item .sl-actions{grid-column:1/-1;max-width:none;justify-content:start}
}
@container shortlinks (width < 32rem){
  .sl-ui .sl-item{grid-template-columns:minmax(0,1fr);gap:var(--spacing-bk-sm)}
  .sl-ui .sl-count{align-items:center}
  .sl-ui .sl-count a{margin-left:auto;flex-basis:auto}
  .sl-ui .sl-actions button{flex:1 1 auto}
  .sl-ui #sl-new,#view .sl-ui #sl-search{width:100%;max-width:none}
  .sl-ui .sl-panel>.sl-row,.sl-ui .sl-item{padding:var(--spacing-bk-lg)}
}
`;
