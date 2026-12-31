export const statsStyles = `
#view .bk-stats {
  container:stats / inline-size;
  width:100%;
  min-width:0;
  font-variant-numeric:tabular-nums;
  overflow-wrap:anywhere;
}
.bk-stats :is(ul,ol,p,h2,dl,dd){margin:0;padding:0;list-style:none}
/* Keep the shared single-column fallback weaker than each responsive layout. */
.bk-stats :where(.st-filters,.st-grid,.st-section li,.st-section,.st-context){
  display:grid;gap:var(--spacing-bk-md);grid-template-columns:minmax(0,1fr)
}
.bk-stats .st-comparison{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--spacing-bk-lg);align-items:start}
.bk-stats :is(.st-section,.st-section>*,.st-grid>*){min-width:0;align-content:start}
.bk-stats .st-section>.bk-button{justify-self:start}
.bk-stats .st-section>.bk-help{max-width:68ch}
.bk-stats .st-native .bk-row{max-width:36rem}
.bk-stats .st-grid>div{display:grid;grid-template-columns:minmax(0,1fr);gap:.25rem;align-content:start}
.bk-stats .st-grid>div.bk-card{padding:var(--spacing-bk-lg)}
.bk-stats .st-section :is(ul,ol){min-width:0}
.bk-stats .st-account>div,.bk-stats .st-delivery b{overflow-wrap:anywhere}
.bk-stats .st-response{min-width:0;overflow-wrap:anywhere}
.bk-stats .st-native .bk-row>*{min-width:0;max-width:100%}
.bk-stats .st-response .st-grid>div{padding:.75rem;border-inline-start:3px solid var(--bk-action);background:var(--color-bk-page)}
.bk-stats .st-response .st-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,11rem),1fr))}
.bk-stats .st-context{gap:var(--spacing-bk-xs)}
#view .bk-stats .st-filters{
  display:grid;align-items:end;margin:0;min-width:0;
  grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) minmax(0,1fr) auto;
}
.bk-stats :is(.bk-field,.bk-input,.st-section li>*,.st-account>*){min-width:0;max-width:100%}
#view .bk-stats .st-filters .bk-field{display:grid;grid-template-columns:minmax(0,1fr);gap:.375rem;margin:0}
#view .bk-stats .st-actions{display:flex;gap:.5rem;flex-wrap:wrap;justify-content:end}
#view .bk-stats .st-filters :is(.bk-button,.bk-input){min-height:var(--target,2.75rem);margin:0}
.bk-stats .bk-input{width:100%;text-overflow:ellipsis}
.bk-stats .st-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
.bk-stats dt{font-size:var(--text-bk-note);color:var(--color-bk-muted)}
.bk-stats dd{
  margin-top:0;
  font-size:var(--text-bk-page);line-height:1.35;
  font-weight:var(--font-weight-bk-semibold);color:var(--color-bk-navy)
}
.bk-stats .st-section li{
  grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);
  align-items:center;
  padding-block:var(--spacing-bk-md);
  border-top:1px solid var(--color-bk-line)
}
.bk-stats .st-section li:last-child{padding-bottom:0}
.bk-stats :is(.st-account,.st-result,.st-delivery){
  display:flex;align-items:center;gap:var(--spacing-bk-sm)
}
.bk-stats .st-account svg{flex:none;width:1.5rem;height:1.5rem}
.bk-stats :is(a:not(.bk-button),summary){
  color:var(--color-bk-action);font-weight:var(--font-weight-bk-medium);cursor:pointer
}
.bk-stats :is(a:not(.bk-button),summary):hover{text-decoration:underline}
.bk-stats summary{min-height:var(--target);padding-block:.75rem}
.bk-stats :is(.st-result,.st-delivery){flex-wrap:wrap;font-size:var(--text-bk-note)}
.bk-stats .st-delivery{justify-content:space-between}
.bk-stats .st-delivery+.st-delivery{margin-top:var(--spacing-bk-sm)}
.bk-stats .st-delivery b{font-weight:var(--font-weight-bk-medium);color:var(--color-bk-muted)}
.bk-stats .st-bar{
  display:flex;background:var(--color-bk-line);height:.375rem;
  border-radius:var(--radius-bk-control);overflow:hidden;margin-top:var(--spacing-bk-sm)
}
.bk-stats .st-bar i{background:var(--color-bk-success)}
.bk-stats .st-bar b{background:var(--color-bk-danger)}
.bk-stats .st-caption{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin-bottom:.25rem}
.bk-stats .st-native .bk-row{align-items:end;flex-wrap:wrap;margin-block:var(--spacing-bk-md)}
.bk-stats .st-native .bk-field{flex:1 1 15rem}
.bk-stats .st-response .st-grid{margin-top:var(--spacing-bk-lg)}
@container stats (min-width:56rem){
  .bk-stats .st-comparison{grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)}
  .bk-stats .st-comparison li{grid-template-columns:minmax(0,1fr);gap:.5rem}
  .bk-stats .st-result{justify-content:flex-start}
}
@container stats (max-width:58rem){
  #view .bk-stats .st-filters{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) minmax(0,1fr)}
  .bk-stats .st-actions{grid-column:1/-1}
  .bk-stats .st-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container stats (max-width:39rem){
  #view .bk-stats .st-filters{grid-template-columns:minmax(0,1fr)}
  .bk-stats .st-actions .bk-button{flex:1 1 8rem}
  .bk-stats .st-section li{grid-template-columns:minmax(0,1fr)}
  .bk-stats .st-grid>div.bk-card{padding:var(--spacing-bk-md)}
  .bk-stats .st-native .bk-button{width:100%}
}
@container stats (max-width:20rem){
  .bk-stats .st-filters,.bk-stats .st-grid{grid-template-columns:minmax(0,1fr)}
}
`;
