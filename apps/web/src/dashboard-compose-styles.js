export const composeStyles = `
#view .cp {
  container:compose / inline-size;
  width:100%;min-width:0;overflow-wrap:anywhere;
  --cp-gap:var(--spacing-bk-lg);
}
.cp .cp-preview{width:100%;min-width:0;color:var(--color-bk-ink)}
.cp :is(.cp-target,.cp-options label):has(:focus-visible){outline:2px solid #245bcc;outline-offset:1px}
.cp [hidden]{display:none!important}
.cp :is(p,h2,ul){margin:0;padding:0}
.cp :is(.cp-layout,.cp-box,.cp-targets,.cp-options,.cp-inset){
  display:grid;grid-template-columns:minmax(0,1fr);gap:var(--cp-gap);align-content:start
}
.cp .cp-layout{gap:var(--spacing-bk-section);align-items:start}
.cp .cp-box{gap:var(--spacing-bk-md);min-width:0}
.cp :is(.cp-between,.cp-target,.cp-options label,.cp-byline){
  display:flex;align-items:center;gap:var(--spacing-bk-sm);min-width:0
}
.cp .cp-between{flex-wrap:wrap;justify-content:space-between}
.cp :is(.cp-count,small){font-size:var(--text-bk-note);color:var(--color-bk-muted)}
.cp .cp-count{
  border-radius:var(--radius-bk-control);padding:.25rem .625rem;
  background:var(--color-bk-page);font-variant-numeric:tabular-nums
}
.cp :is(.cp-targets,.cp-options){
  gap:var(--spacing-bk-sm);grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr))
}
.cp .cp-targets{max-height:16rem;overflow-y:auto;padding:.375rem;margin:-.375rem;scroll-padding:.5rem}
.cp :is(.cp-target,.cp-options label){
  border:1px solid var(--color-bk-line);border-radius:var(--radius-bk-control);
  padding:.625rem .75rem;cursor:pointer;min-height:var(--target);
  background:var(--color-bk-surface);transition:border-color .12s
}
.cp .cp-target span{display:grid;gap:.125rem;min-width:0}
.cp :is(.cp-target strong,.cp-byline){font-weight:var(--font-weight-bk-semibold)}
.cp :is(.cp-target,.cp-options label):hover{border-color:var(--color-bk-muted)}
.cp :is(.cp-target,.cp-options label):has(:checked){
  border-color:var(--color-bk-action);background:var(--bk-selection-bg);color:var(--color-bk-ink)
}
.cp .cp-target:has(:disabled){cursor:not-allowed;color:var(--color-bk-muted)}
#view .cp :is(input[type=radio],input[type=checkbox]){
  width:1.125rem;height:1.125rem;min-height:0;margin:0;flex:none;accent-color:var(--color-bk-action)
}
.cp svg{width:1.375rem;height:1.375rem;flex:none}
#view .cp .bk-input{width:100%;min-width:0;max-width:100%;font-size:var(--field-size);text-overflow:ellipsis}
#view .cp textarea.bk-input{height:auto;min-height:10rem;resize:vertical;padding:.75rem;line-height:1.6}
.cp .bk-field{min-width:0}
.cp .cp-options{grid-template-columns:repeat(auto-fit,minmax(min(100%,8rem),1fr))}
.cp :is(.cp-inset,.cp-paper){
  padding:var(--spacing-bk-lg);border-radius:var(--radius-bk-control);
  background:var(--color-bk-page);gap:var(--spacing-bk-sm)
}
.cp .cp-paper{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--spacing-bk-md)}
.cp .cp-byline{padding-bottom:.75rem;border-bottom:1px solid var(--color-bk-line)}
.cp :is(#cp-copy,#cp-review p){white-space:pre-wrap;overflow-wrap:anywhere}
.cp #cp-copy{max-height:14rem;overflow:auto;line-height:1.6}
.cp :is(#cp-error,.cp-warning){color:var(--color-bk-danger)}
.cp #cp-error{padding:.75rem;border-inline-start:.2rem solid currentColor;background:var(--color-bk-page)}
.cp a:not(.bk-button){color:var(--color-bk-action);text-decoration:underline;text-underline-offset:.15em}
.cp .cp-actions{border-top:1px solid var(--color-bk-line);padding-top:var(--spacing-bk-lg)}
.cp #cp-progress:empty{display:none}
.cp dialog.bk-card{
  margin:auto;position:fixed;inset:0;width:min(30rem,calc(100% - 2rem));max-height:90dvh;
  color:var(--color-bk-ink);overflow:auto;background:var(--color-bk-surface)
}
.cp dialog:not([open]){display:none}
.cp dialog::backdrop{background:rgb(20 33 61 / .55)}
html:has(.cp dialog[open]){overflow:hidden}
.cp #cp-review{list-style:none;max-height:40dvh;overflow:auto}
.cp #cp-review li{padding:.75rem;background:var(--color-bk-page);border-bottom:1px solid var(--color-bk-line)}
.cp #cp-review p{margin-top:.25rem}
#view .cp :focus-visible{outline:3px solid var(--bk-focus,#175ac2)!important;outline-offset:3px}
.cp .cp-tiktok-panel{border:1px solid var(--color-bk-line);border-radius:var(--radius-bk-control);padding:var(--spacing-bk-lg);display:grid;gap:var(--spacing-bk-md)}
.cp .cp-tiktok-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr));gap:var(--spacing-bk-md)}
.cp .cp-check{display:flex;align-items:flex-start;gap:.625rem;min-height:var(--target);padding:.625rem;border:1px solid var(--color-bk-line);border-radius:var(--radius-bk-control)}
.cp .cp-creator{display:flex;align-items:center;gap:.75rem}.cp .cp-creator img{width:3rem;height:3rem;border-radius:50%;object-fit:cover}
@container compose (min-width:53rem){
  .cp .cp-layout{
    grid-template-columns:minmax(0,1.5fr) minmax(20rem,1fr);
    grid-template-areas:"accounts preview" "content preview" "tiktok preview" "plan preview"
  }
  .cp .cp-accounts{grid-area:accounts}
  .cp .cp-content{grid-area:content}
  .cp .cp-tiktok{grid-area:tiktok}
  .cp .cp-plan{grid-area:plan}
  .cp .cp-preview{grid-area:preview;position:sticky;top:4.5rem}
}
@container compose (max-width:32rem){
  .cp .cp-layout{gap:var(--spacing-bk-lg)}
  .cp .cp-actions .bk-button{width:100%}
  .cp .cp-options{grid-template-columns:minmax(0,1fr)}
  #view .cp .bk-input{font-size:1rem}
}
@media (pointer:coarse){
  .cp :is(.cp-target,.cp-options label,.bk-button,.bk-input){min-height:2.75rem}
}
@media (max-height:42rem){.cp .cp-preview{position:static}}
`;
