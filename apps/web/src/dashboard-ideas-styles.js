export const ideasStyles = `
#view .ideas-ui{
  container:ideas / inline-size;
  min-width:0;width:100%;--pad:var(--spacing-bk-lg);
}
.ideas-ui [hidden]{display:none!important}
.ideas-ui svg{width:var(--spacing-bk-icon);height:var(--spacing-bk-icon);flex:none}
.ideas-ui :is(p,ul,form,h2){margin:0;padding:0}
.ideas-ui :is(.idea-head,.idea-meta,.idea-actions,.idea-notice,.idea-tools,.idea-choice){
  display:flex;align-items:center;gap:var(--spacing-bk-sm);flex-wrap:wrap;
}
.ideas-ui .idea-tools{align-items:end;gap:var(--spacing-bk-md)}
.ideas-ui .idea-tools label{flex:1 1 12rem}
.ideas-ui .idea-tools label:first-child{flex:2 1 14rem}
.ideas-ui .idea-tools #idea-total{line-height:var(--target);margin-right:auto}
.ideas-ui .bk-field{font-weight:var(--font-weight-bk-medium)}
#view .ideas-ui .bk-input{font-size:var(--field-size);min-width:0;max-width:100%;width:100%;font-weight:400}
.ideas-ui .idea-board{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--pad);align-items:start}
.ideas-ui .idea-column{
  min-width:0;min-height:14rem;padding:var(--spacing-bk-md);
  background:color-mix(in srgb,var(--color-bk-line) 55%,var(--color-bk-page));
  border:1px solid var(--color-bk-line);border-radius:var(--radius-bk-card);
}
.ideas-ui .idea-column.drop-target{outline:2px dashed var(--color-bk-action);outline-offset:-3px}
.ideas-ui .idea-head{margin-bottom:var(--spacing-bk-md);flex-wrap:nowrap}
.ideas-ui .idea-head h2{min-width:0;font-size:var(--text-bk-section);line-height:var(--text-bk-section--line-height)}
.ideas-ui .idea-head button{margin-left:auto;flex:none;min-width:var(--target);padding:var(--spacing-bk-sm)}
.ideas-ui .idea-column .idea-head:before{
  content:'';width:.625rem;height:.625rem;flex:none;border-radius:50%;background:var(--color-bk-selected);
}
.ideas-ui .idea-column:nth-child(2) .idea-head:before{background:var(--color-bk-action)}
.ideas-ui .idea-column:nth-child(3) .idea-head:before{background:var(--color-bk-success)}
.ideas-ui :is(.idea-count,.idea-meta){font-size:var(--text-bk-badge);line-height:var(--text-bk-badge--line-height);font-weight:500;color:var(--color-bk-muted)}
.ideas-ui .idea-count{background:var(--color-bk-surface);padding:var(--spacing-bk-xs) var(--spacing-bk-sm);border-radius:var(--radius-bk-control)}
.ideas-ui ul{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--spacing-bk-md);list-style:none}
.ideas-ui .idea-board.one-column{grid-template-columns:minmax(0,1fr)}
.ideas-ui .one-column ul{grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));align-items:start}
.ideas-ui .idea-item{display:grid;gap:var(--spacing-bk-md);padding:var(--pad);align-content:start}
.ideas-ui .idea-item[draggable=true]{cursor:grab}
.ideas-ui .idea-meta{justify-content:space-between}
.ideas-ui small{font-size:inherit}
.ideas-ui .idea-text{white-space:pre-wrap;overflow-wrap:anywhere;max-height:14rem;overflow:auto;cursor:text}
.ideas-ui .idea-item .idea-actions{border-top:1px solid var(--color-bk-line);padding-top:var(--spacing-bk-xs);gap:var(--spacing-bk-xs)}
.ideas-ui .idea-item .idea-actions button{flex:1 1 auto;padding-inline:var(--spacing-bk-xs);border-color:transparent}
.ideas-ui [data-task=delete]{color:var(--color-bk-danger)}
.ideas-ui .idea-convert{color:var(--color-bk-action);border-color:var(--color-bk-line)}
.ideas-ui .idea-empty{text-align:center;padding:var(--spacing-bk-section) var(--spacing-bk-sm);border:1px dashed var(--color-bk-control);border-radius:var(--radius-bk-control)}
.ideas-ui .idea-linked,.ideas-ui .idea-notice{color:var(--color-bk-success)}
.ideas-ui .idea-notice{background:var(--color-bk-surface);border-radius:var(--radius-bk-card);padding:var(--spacing-bk-md)}
.ideas-ui .idea-notice a{color:var(--color-bk-action);display:inline-flex;align-items:center;min-height:var(--target)}
html:has(#idea-dialog[open]){overflow:hidden}
#idea-form{gap:var(--pad)}
#idea-form fieldset{min-width:0;margin:0;padding:var(--spacing-bk-md);border:1px solid var(--color-bk-line);border-radius:var(--radius-bk-control)}
#idea-form .idea-choice{min-height:var(--target);cursor:pointer}
#idea-form .idea-choice input{width:var(--spacing-bk-icon);height:var(--spacing-bk-icon);accent-color:var(--color-bk-action)}
#idea-form .idea-actions{justify-content:flex-end}
@container ideas (width < 56rem){
  .ideas-ui .idea-board{grid-template-columns:minmax(0,1fr)}
  .ideas-ui .idea-column{min-height:0}
  .ideas-ui ul{grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));align-items:start}
}
@container ideas (width < 32rem){
  .ideas-ui .idea-tools label{flex-basis:100%}
  .ideas-ui .idea-tools #idea-total{flex-basis:100%;line-height:var(--text-bk-body--line-height)}
  .ideas-ui .idea-tools button{flex:1 1 auto}
  .ideas-ui .idea-column{padding:var(--spacing-bk-sm)}
}
`;
