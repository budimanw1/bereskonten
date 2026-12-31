// Only /dashboard/queue loads this stylesheet. Width follows the available shell content.
export const queueStyles = `
#view .bk-queue {
  width:100%; min-width:0; container:queue / inline-size;
  --pad:var(--spacing-bk-card);
}
.bk-queue :is(ol,ul,p) { list-style:none; padding:0; margin:0; }
.bk-queue svg { width:var(--spacing-bk-icon); height:var(--spacing-bk-icon); flex:none; }
.bk-queue .q-switch {
  display:flex; flex-wrap:wrap; justify-self:start; max-width:100%;
  gap:var(--spacing-bk-xs); padding:var(--spacing-bk-xs);
  background:var(--color-bk-surface); border:1px solid var(--color-bk-line);
  border-radius:var(--radius-bk-card);
}
#view .bk-queue .q-switch a {
  display:flex; align-items:center; justify-content:center; gap:var(--spacing-bk-sm);
  flex:1 1 auto; min-height:var(--target); padding:var(--spacing-bk-sm) var(--spacing-bk-lg);
  border-radius:var(--radius-bk-control); color:var(--color-bk-muted);
  text-decoration:none; font-weight:var(--font-weight-bk-medium);
}
#view .bk-queue .q-switch a:hover { background:var(--color-bk-page); }
#view .bk-queue .q-switch [aria-current=page] { background:var(--color-bk-navy); color:var(--color-bk-surface); }
.bk-queue .q-switch span, .bk-queue .q-state {
  font-size:var(--text-bk-badge); line-height:var(--text-bk-badge--line-height);
  font-weight:var(--font-weight-bk-medium); border-radius:var(--radius-bk-control);
  font-variant-numeric:tabular-nums; padding:var(--spacing-bk-xs) var(--spacing-bk-sm);
  color:var(--color-bk-ink); background:var(--color-bk-page);
}
.bk-queue .q-switch [aria-current] span { background:var(--color-bk-selected); color:var(--color-bk-surface); }
.bk-queue .q-panel { padding:0; overflow:hidden; }
.bk-queue .q-row {
  display:grid; align-items:start; gap:var(--spacing-bk-lg); padding:var(--pad);
  grid-template-columns:minmax(0, 1.4fr) minmax(0, 1fr) minmax(0,.85fr) minmax(0,.55fr);
}
.bk-queue .q-row>* { min-width:0; overflow-wrap:anywhere; }
.bk-queue .q-head, .bk-queue small, .bk-queue .q-pages span {
  color:var(--color-bk-muted); font-size:var(--text-bk-note); line-height:var(--text-bk-note--line-height);
}
.bk-queue .q-head {
  padding-block:var(--spacing-bk-md); background:var(--color-bk-page);
  font-weight:var(--font-weight-bk-medium); border-bottom:1px solid var(--color-bk-line);
}
.bk-queue .q-row+.q-row, .bk-queue .q-pages { border-top:1px solid var(--color-bk-line); }
.bk-queue .q-content p { white-space:pre-wrap; }
.bk-queue summary { cursor:pointer; min-height:var(--target); }
.bk-queue details:not([open]) .q-less, .bk-queue details[open] :is(.q-preview,.q-more) { display:none; }
.bk-queue summary :is(.q-more,.q-less) { color:var(--color-bk-action); font-weight:var(--font-weight-bk-medium); }
.bk-queue .q-targets ul { display:grid; gap:var(--spacing-bk-md); }
.bk-queue .q-targets li { display:flex; gap:var(--spacing-bk-sm); align-items:start; }
.bk-queue .q-targets li div { min-width:0; }
.bk-queue .q-targets strong { font-weight:var(--font-weight-bk-medium); }
.bk-queue .q-icon { display:grid; place-items:center; padding:var(--spacing-bk-xs); background:var(--color-bk-page); border-radius:var(--radius-bk-control); }
.bk-queue small { display:block; }
.bk-queue .q-state { justify-self:start; }
.bk-queue [data-tone=success] { color:var(--color-bk-success); background:color-mix(in srgb,var(--color-bk-success) 9%,var(--color-bk-surface)); }
.bk-queue [data-tone=danger] { color:var(--color-bk-danger); background:color-mix(in srgb,var(--color-bk-danger) 8%,var(--color-bk-surface)); }
.bk-queue .q-pages, .bk-queue .q-empty { display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:var(--spacing-bk-md); padding:var(--pad); }
.bk-queue .q-empty { flex-direction:column; text-align:center; padding-block:calc(2 * var(--spacing-bk-section)); }
.bk-queue .q-empty svg { width:2rem; height:2rem; color:var(--color-bk-muted); }
@container queue (width < 54rem) {
  .bk-queue .q-head { display:none; }
  .bk-queue .q-row { grid-template-columns:minmax(0,1.2fr) minmax(0,1fr); gap:var(--spacing-bk-md); }
  .bk-queue .q-content { grid-column:1/-1; }
  .bk-queue .q-targets { grid-row:2/4; }
  .bk-queue .q-date, .bk-queue .q-state { grid-column:2; }
}
@container queue (width < 34rem) {
  .bk-queue .q-switch { justify-self:stretch; }
  #view .bk-queue .q-switch a { padding-inline:var(--spacing-bk-sm); gap:var(--spacing-bk-xs); }
  .bk-queue .q-row { padding:var(--spacing-bk-lg); grid-template-columns:minmax(0,1fr) minmax(0,.68fr); }
  .bk-queue .q-targets { grid-column:1/-1; grid-row:2; }
  .bk-queue .q-date { grid-column:1; }
  .bk-queue .q-state { grid-column:2; justify-self:end; align-self:center; }
  .bk-queue .q-pages span { order:-1; width:100%; text-align:center; }
  .bk-queue .q-pages { padding:var(--spacing-bk-md); gap:var(--spacing-bk-sm); }
}
@container queue (width < 23rem){
  #view .q-switch{display:grid;grid-template-columns:minmax(0,1fr)}
  .bk-queue .q-row{grid-template-columns:minmax(0,1fr);padding:1rem}
  .bk-queue .q-state{grid-column:1;justify-self:start}
}
`;
