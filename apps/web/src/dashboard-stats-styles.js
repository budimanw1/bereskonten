export const statsStyles = `
#view .bk-stats {
  container:stats / inline-size;
  width:100%;
  min-width:0;
  font-variant-numeric:tabular-nums;
  overflow-wrap:anywhere;
}
.bk-stats :is(ul,ol,p,h2,dl,dd){margin:0;padding:0;list-style:none}
.bk-stats :is(.st-filters,.st-grid,.st-section li,.st-section,.st-context){
  display:grid;gap:var(--spacing-bk-md);grid-template-columns:minmax(0,1fr)
}
.bk-stats .st-context{gap:var(--spacing-bk-xs)}
.bk-stats .st-filters{
  align-items:end;
  grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) minmax(0,1fr) auto auto;
}
.bk-stats :is(.bk-field,.bk-input,.st-section li>*,.st-account>*){min-width:0;max-width:100%}
.bk-stats .bk-input{width:100%;text-overflow:ellipsis}
.bk-stats .st-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
.bk-stats dt{font-size:var(--text-bk-note);color:var(--color-bk-muted)}
.bk-stats dd{
  margin-top:var(--spacing-bk-sm);
  font-size:var(--text-bk-page);line-height:1.35;
  font-weight:var(--font-weight-bk-semibold);color:var(--color-bk-navy)
}
.bk-stats .st-section li{
  grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);
  align-items:center;
  padding-block:var(--spacing-bk-lg);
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
@container stats (max-width:55rem){
  .bk-stats .st-filters,.bk-stats .st-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .bk-stats .st-filters label:nth-of-type(3){grid-column:1/-1}
}
@container stats (max-width:37rem){
  .bk-stats .st-filters label{grid-column:1/-1}
  .bk-stats .st-section li{grid-template-columns:minmax(0,1fr)}
  .bk-stats .st-grid .bk-card{padding:var(--spacing-bk-md)}
  .bk-stats .st-native .bk-button{width:100%}
}
@container stats (max-width:20rem){
  .bk-stats .st-filters,.bk-stats .st-grid{grid-template-columns:minmax(0,1fr)}
}
`;
