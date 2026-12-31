export const calendarStyles = `
#view .bk-calendar{width:100%;min-width:0;container:calendar / inline-size;--gap-cal:var(--spacing-bk-lg)}
.bk-calendar [hidden]{display:none!important}
.bk-calendar svg{width:var(--spacing-bk-icon);height:var(--spacing-bk-icon);flex:none}
.bk-calendar :is(.cal-head,.cal-switch){display:flex;flex-wrap:wrap;align-items:center;gap:var(--spacing-bk-sm)}
.bk-calendar .cal-head{justify-content:space-between}
.bk-calendar .cal-switch{padding:var(--spacing-bk-xs);background:var(--color-bk-surface);border:1px solid var(--color-bk-line);border-radius:var(--radius-bk-card)}
.bk-calendar :is(.cal-switch button,.cal-day){background:transparent;color:var(--color-bk-ink);font:inherit;font-weight:500;min-height:var(--target);border:none;border-radius:var(--radius-bk-control);cursor:pointer}
.bk-calendar .cal-switch button{padding:var(--spacing-bk-sm) var(--gap-cal);flex:auto}
.bk-calendar :is(.cal-switch button,.cal-day):hover{background:var(--color-bk-page)}
.bk-calendar .cal-switch [aria-pressed=true],.bk-calendar .cal-cell [aria-current=date]{color:var(--color-bk-surface);background:var(--color-bk-navy)}
.bk-calendar .cal-panel{padding:0;overflow:hidden}
.cal-tools{padding:var(--spacing-bk-card);display:grid;gap:var(--gap-cal)}
.cal-filters{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) auto;align-items:end;gap:var(--spacing-bk-md)}
.bk-calendar .bk-input{min-width:0;width:100%;font-size:var(--field-size)}
#cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:1px;background:var(--color-bk-line);border-top:1px solid var(--color-bk-line)}
#cal-grid>b{text-align:center;background:var(--color-bk-page);padding-block:var(--spacing-bk-sm);color:var(--color-bk-muted);font-weight:500;font-size:var(--text-bk-note)}
.cal-cell{min-height:9rem;background:var(--color-bk-surface);padding:var(--spacing-bk-xs);display:flex;flex-direction:column;align-items:stretch;gap:var(--spacing-bk-xs)}
.cal-cell:first-of-type{grid-column-start:var(--offset)}
.cal-cell .cal-day{align-self:start;min-width:var(--target)}
#cal-grid a{font-size:var(--text-bk-note);font-weight:500;line-height:var(--text-bk-note--line-height);min-height:var(--target);padding:var(--spacing-bk-sm);text-decoration:none;display:block;color:var(--color-bk-action);border-radius:var(--radius-bk-control)}
#cal-grid .cal-chip{color:var(--color-bk-ink);background:var(--color-bk-page);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-height:3.5rem}
#cal-grid a:hover{text-decoration:underline}
#cal-grid :focus-visible{outline-offset:-3px!important}
#cal-agenda{display:grid;gap:var(--gap-cal)}
.cal-group{border-top:1px solid var(--color-bk-line);padding-top:var(--spacing-bk-sm);scroll-margin-top:var(--gap-cal)}
.cal-group:target{border-color:var(--color-bk-action)}
.bk-calendar .cal-group .cal-day{font-weight:600;text-align:left;padding:0}
.cal-group article{padding:var(--spacing-bk-md);border-left:3px solid var(--color-bk-selected);background:var(--color-bk-page);margin-top:var(--spacing-bk-sm);border-radius:var(--radius-bk-control)}
.cal-group article p{margin:var(--spacing-bk-xs) 0 0;white-space:pre-wrap}
.bk-calendar dialog .cal-head{margin-bottom:var(--gap-cal)}
.bk-calendar dialog .bk-stack{gap:var(--gap-cal)}
.bk-calendar summary{cursor:pointer;min-height:var(--target);color:var(--color-bk-action)}
.bk-calendar dialog code{white-space:normal;overflow-wrap:anywhere}
html:has(.bk-calendar dialog[open]){overflow:hidden}
@container calendar (width < 52rem){
  #cal-grid .cal-chip{display:none}
  #cal-grid .cal-cell{min-height:5.75rem;align-items:center;padding:0;gap:0}
  #cal-grid .cal-day,#cal-grid .cal-jump{width:100%;min-width:0;padding:0;display:grid;place-items:center;text-align:center}
  #cal-grid .cal-jump{font-size:var(--text-bk-badge);line-height:var(--text-bk-badge--line-height)}
}
@container calendar (width < 36rem){
  .bk-calendar .cal-tools{padding:var(--spacing-bk-md)}
  .cal-filters{grid-template-columns:minmax(0,1fr)}
  .bk-calendar .cal-head .bk-row{gap:var(--spacing-bk-sm);width:100%}
  .bk-calendar .cal-head .bk-row>*{flex:auto}
  .bk-calendar .cal-switch{width:100%}
  #cal-grid>b{font-size:var(--text-bk-badge)}
}
#cal-grid{overflow-x:auto;overscroll-behavior-inline:contain;scroll-padding:.5rem}
#cal-grid :focus-visible{outline-offset:-3px!important}
@container calendar (width < 21rem){
  #cal-grid{grid-template-columns:repeat(7,minmax(2.75rem,1fr))}
  #cal-grid>b{padding-inline:0}
  #cal-grid .cal-cell{min-width:0}
}
`;
