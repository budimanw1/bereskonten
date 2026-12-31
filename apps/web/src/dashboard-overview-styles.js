// Loaded only for /dashboard. Component styles and tokens come from the stage 2 shell.
export const overviewStyles = `
#view .bk-overview {
  container: overview / inline-size;
  width: 100%; min-width: 0;
  --space: var(--spacing-bk-lg);
}
.bk-overview :is(dl,dt,dd,p,ul,ol) { margin: 0; padding: 0; }
.bk-overview svg { flex: none; width: var(--spacing-bk-icon); height: var(--spacing-bk-icon); }
.bk-overview .ov-metrics, .bk-overview .ov-grid {
  display: grid; gap: var(--space); grid-template-columns: minmax(0,1fr);
}
.bk-overview .ov-grid { align-items: start; gap: var(--spacing-bk-section); }
.bk-overview .ov-metric { display: grid; align-content: space-between; gap: var(--spacing-bk-md); }
.bk-overview dt, .bk-overview .ov-link, .bk-overview .ov-warning {
  display: flex; gap: var(--spacing-bk-sm); align-items: center;
  color: var(--color-bk-muted); font-weight: var(--font-weight-bk-medium);
}
.bk-overview dd {
  font-size: var(--text-bk-page); line-height: var(--text-bk-page--line-height);
  font-variant-numeric: tabular-nums; font-weight: var(--font-weight-bk-semibold);
}
.bk-overview .ov-failed :is(dt,dd), .bk-overview .ov-warning { color: var(--color-bk-danger); }
.bk-overview .ov-warning, .bk-overview [role=status], .bk-overview [role=alert] {
  padding: var(--spacing-bk-sm) var(--space); border: 1px solid currentColor;
  border-radius: var(--radius-bk-card); background: var(--color-bk-surface); flex-wrap: wrap;
}
.bk-overview [role=status] { color: var(--color-bk-success); }
.bk-overview [role=alert] { color: var(--color-bk-danger); }
.bk-overview .ov-panel { display: grid; grid-template-columns: minmax(0,1fr); gap: var(--spacing-bk-md); }
.bk-overview .ov-panel > .bk-button { justify-self: start; }
.bk-overview .ov-head, .bk-overview .ov-range {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--spacing-bk-sm);
}
.bk-overview .ov-link {
  display: inline-flex; min-height: var(--target); width: fit-content;
  text-decoration: none; color: var(--color-bk-action); gap: var(--spacing-bk-xs);
}
.bk-overview .ov-link:hover { text-decoration: underline; }
.bk-overview .ov-warning a { margin-left: auto; }
.bk-overview li {
  display: flex; align-items: center; gap: var(--spacing-bk-md);
  padding-block: var(--spacing-bk-md); border-top: 1px solid var(--color-bk-line);
}
.bk-overview li:last-child { padding-bottom: 0; }
.bk-overview li > div { min-width: 0; flex: 1; display: grid; gap: var(--spacing-bk-xs); }
.bk-overview .ov-copy { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.bk-overview :is(b,time) { font-weight: var(--font-weight-bk-semibold); }
.bk-overview .ov-platform, .bk-overview .ov-status {
  background: var(--color-bk-page); border-radius: var(--radius-bk-control);
  padding: var(--spacing-bk-xs) var(--spacing-bk-sm);
}
.bk-overview .ov-platform { display: grid; place-items: center; padding: var(--spacing-bk-sm); }
.bk-overview .ov-status, .bk-overview .ov-range {
  font-size: var(--text-bk-badge); line-height: var(--text-bk-badge--line-height);
  font-weight: var(--font-weight-bk-medium);
}
.bk-overview .ov-status { max-width: 40%; }
.bk-overview .ov-range { color: var(--color-bk-muted); margin-top: var(--spacing-bk-sm); }
.bk-overview .ov-bars { display: flex; gap: 1%; height: 6rem; border-bottom: 1px solid var(--color-bk-line); }
.bk-overview .ov-bars span { flex: 1; display: flex; align-items: end; }
.bk-overview .ov-bars i { width: 100%; background: var(--color-bk-selected); border-radius: var(--spacing-bk-xs) var(--spacing-bk-xs) 0 0; }
@container overview (min-width: 18rem) {
  .bk-overview .ov-metrics { grid-template-columns: repeat(2,minmax(0,1fr)); }
}
@container overview (min-width: 44rem) {
  .bk-overview .ov-metrics { grid-template-columns: repeat(4,minmax(0,1fr)); }
}
@container overview (min-width: 52rem) {
  .bk-overview .ov-grid { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
}
@container overview (max-width: 32rem) {
  .bk-overview .bk-card { padding: var(--space); }
  .bk-overview .ov-metrics { gap: var(--spacing-bk-sm); }
  .bk-overview dt { flex-wrap: wrap; }
  .bk-overview .bk-row .bk-button { flex: 1 1 100%; }
  .bk-overview .ov-warning a { margin-left: 0; }
}
#buat-post{scroll-margin-block-start:5rem}
#buat-post:target{border-color:var(--bk-action);box-shadow:inset 3px 0 var(--bk-action)}
.bk-overview details[open] ul{max-height:16rem;overflow-y:auto;scroll-padding-block:.5rem}
.bk-overview details summary{font-weight:500;color:var(--bk-action)}
`;
