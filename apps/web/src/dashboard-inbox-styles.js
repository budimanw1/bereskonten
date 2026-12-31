// Scoped to the Inbox shell. Layout responds to the content area, including a collapsed rail.
export const inboxStyles = `
#view .bk-inbox {
  container:inbox / inline-size;
  width:100%; min-width:0;
  --ib-gap:var(--spacing-bk-lg);
  --ib-pad:var(--spacing-bk-card);
  --ib-line:1px solid var(--color-bk-line);
}
.bk-inbox .ib-guide summary { cursor:pointer; color:var(--color-bk-action); min-height:var(--target); padding-block:var(--spacing-bk-sm); }
.bk-inbox .ib-guide p { color:var(--color-bk-muted); margin-block:var(--spacing-bk-sm); }
.bk-inbox [hidden] { display:none!important; }
.bk-inbox :is(ul,ol,dl,dt,dd,p,h2,h3,form) { margin:0; padding:0; list-style:none; }
.bk-inbox :is(svg,.ib-icon) { width:var(--spacing-bk-icon); height:var(--spacing-bk-icon); flex:none; }
.bk-inbox :is(strong,h2,h3) { font-weight:var(--font-weight-bk-semibold); }
.bk-inbox :is(.ib-between,.ib-actions,.ib-info,.ib-identity>div,dt) {
  display:flex; align-items:center; flex-wrap:wrap; gap:var(--spacing-bk-sm);
}
.bk-inbox .ib-between { justify-content:space-between; gap:var(--ib-gap); }
.bk-inbox .ib-between>div { flex:1 1 20rem; }
.bk-inbox .ib-between .bk-help { margin-top:var(--spacing-bk-xs); }
.bk-inbox .ib-info {
  gap:var(--spacing-bk-md); padding:var(--ib-gap); align-items:flex-start;
  border:var(--ib-line); border-radius:var(--radius-bk-card);
  background:var(--color-bk-surface); color:var(--color-bk-ink);
}
.bk-inbox .ib-info>div { flex:1; min-width:0; }
.bk-inbox :is(.ib-info p,small,dt,.ib-columns) {
  display:block; font-size:var(--text-bk-note); line-height:var(--text-bk-note--line-height); color:var(--color-bk-muted);
}
.bk-inbox .ib-metrics { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:var(--ib-gap); }
.bk-inbox .ib-metrics dt { display:flex; font-weight:var(--font-weight-bk-medium); }
.bk-inbox dd {
  margin-top:var(--spacing-bk-sm); font-weight:var(--font-weight-bk-semibold);
  font-size:var(--text-bk-page); line-height:var(--text-bk-page--line-height); font-variant-numeric:tabular-nums;
}
.bk-inbox .ib-panel { padding:0; min-width:0; }
.bk-inbox :is(.ib-pad,.ib-rule,.ib-run,.ib-columns,.ib-empty) { padding:var(--ib-pad); }
.bk-inbox .ib-filters { display:flex; flex-wrap:wrap; gap:var(--spacing-bk-md); padding-top:0; }
.bk-inbox .ib-filters label { flex:1 1 10rem; }
.bk-inbox .ib-filters label:first-child { flex:2 1 15rem; }
.bk-inbox .bk-field { font-weight:var(--font-weight-bk-medium); align-content:start; }
#view .bk-inbox .bk-input {
  min-width:0; width:100%; font-size:var(--field-size); font-weight:var(--font-weight-bk-regular);
  line-height:var(--text-bk-body--line-height); min-height:var(--target);
}
.bk-inbox textarea { resize:vertical; }
.bk-inbox :is(.ib-columns,.ib-rule,.ib-run) {
  display:grid; grid-template-columns: minmax(0,1.45fr) minmax(0,1fr) minmax(0,.95fr) minmax(0,1fr);
  gap:var(--ib-gap); border-top:var(--ib-line); align-items:start;
}
.bk-inbox .ib-columns { background:var(--color-bk-page); padding-block:var(--spacing-bk-md); font-weight:500; }
.bk-inbox .ib-identity>div { flex-wrap:nowrap; }
.bk-inbox .ib-identity strong { min-width:0; }
.bk-inbox :is(.ib-rule,.ib-run) small { margin-top:var(--spacing-bk-xs); }
.bk-inbox .ib-run { grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr); }
.bk-inbox .ib-run summary { display:flex; align-items:center; min-height:var(--target); color:var(--color-bk-action); cursor:pointer; }
.bk-inbox .ib-rule .ib-actions { grid-column:1/-1; }
.bk-inbox .ib-actions [data-delete] { margin-inline-start:auto; color:var(--color-bk-danger); }
.bk-inbox .ib-keyword, .bk-inbox .ib-badge {
  display:inline-block; padding:var(--spacing-bk-xs) var(--spacing-bk-sm);
  font-size:var(--text-bk-badge); line-height:var(--text-bk-badge--line-height);
  font-weight:var(--font-weight-bk-medium); border-radius:var(--radius-bk-control);
  background:var(--color-bk-page); max-width:100%;
}
.bk-inbox .ib-badge.good { color:var(--color-bk-success); background:color-mix(in srgb,var(--color-bk-success) 9%,var(--color-bk-surface)); }
.bk-inbox .ib-badge.bad { color:var(--color-bk-danger); background:color-mix(in srgb,var(--color-bk-danger) 8%,var(--color-bk-surface)); }
.bk-inbox .ib-empty { text-align:center; border-top:var(--ib-line); color:var(--color-bk-muted); }
.bk-inbox .ib-empty button { margin:var(--spacing-bk-sm); }
.bk-inbox .bk-button { font-size:var(--text-bk-body); line-height:var(--text-bk-body--line-height); }
.bk-inbox form[aria-busy=true] button { cursor:progress; }
html:has(.bk-inbox dialog[open]) { overflow:hidden; }
.bk-inbox dialog { overscroll-behavior:contain; scroll-padding:5rem 0 var(--ib-gap); }
#ib-editor { width:min(42rem,calc(100% - 2rem)); padding:0; }
#ib-editor .ib-modal-head {
  position:sticky; top:0; z-index:1; padding:var(--spacing-bk-md) var(--ib-pad);
  background:var(--color-bk-surface); border-bottom:var(--ib-line); flex-wrap:nowrap;
}
#ib-editor .ib-modal-head button { flex:none; }
#ib-form { padding:var(--ib-pad); padding-bottom:calc(var(--ib-pad) + env(safe-area-inset-bottom)); }
#ib-form .ib-section { display:grid; gap:var(--spacing-bk-md); grid-template-columns:minmax(0,1fr); min-width:0; }
#ib-form .ib-section+.ib-section { border-top:var(--ib-line); padding-top:var(--ib-gap); }
#ib-form .ib-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr)); gap:var(--spacing-bk-md); }
#ib-form .ib-save { justify-content:flex-end; }
#ib-sandbox { padding:var(--ib-gap); background:var(--color-bk-page); border-radius:var(--radius-bk-card); }
#ib-preview:empty { display:none; }
#ib-preview p { white-space:pre-wrap; overflow-wrap:anywhere; padding:var(--spacing-bk-md); background:var(--color-bk-surface); border-radius:var(--radius-bk-control); }
#ib-preview small { margin-block:var(--spacing-bk-sm); }
@container inbox (width < 48rem) {
  .bk-inbox .ib-columns { display:none; }
  .bk-inbox :is(.ib-metrics,.ib-rule,.ib-run) { grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--spacing-bk-md); }
  .bk-inbox .ib-run>div:last-child { grid-column:1/-1; }
  .bk-inbox .ib-rule>div:not(.ib-actions)::before { display:block; color:var(--color-bk-muted); font-size:var(--text-bk-badge); margin-bottom:var(--spacing-bk-xs); }
  .bk-inbox .ib-rule>div:nth-child(2)::before { content:'Kata kunci'; }
}
@container inbox (width < 32rem) {
  .bk-inbox :is(.ib-pad,.ib-rule,.ib-run,.ib-empty,.ib-metrics>.bk-card) { padding:var(--spacing-bk-md); }
  .bk-inbox .ib-run { grid-template-columns:minmax(0,1fr); }
  .bk-inbox .ib-rule .ib-identity { grid-column:1/-1; }
  .bk-inbox .ib-totals { grid-column:1/-1; }
  .bk-inbox .ib-rule .ib-actions { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,8rem),1fr)); }
  .bk-inbox .ib-actions :is(form button,[data-delete]), #ib-new { width:100%; }
  .bk-inbox .ib-metrics { grid-template-columns:repeat(auto-fit,minmax(min(100%,8rem),1fr)); }
}
@media (width < 40rem) {
  #ib-editor { width:100%; max-width:100%; }
  #ib-form .ib-save button { flex:auto; }
}
#ib-clear-runs{margin:.5rem var(--ib-pad)}
@media(max-height:30rem){#ib-editor .ib-modal-head{position:static}}
`;
