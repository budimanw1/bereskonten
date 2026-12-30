export const pageStyles = `
#side.settings-side .settings-top .primary{display:flex;align-items:center;justify-content:center;gap:8px;min-height:var(--control);margin:8px 0 0;background:#A3164F;color:white;border-radius:6px}
#side.settings-side>.nav{flex-shrink:0}
.settings-frame #view .db{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--section-space);color:#14213D;overflow-wrap:anywhere;width:100%;min-width:0}
.db .db-card,.db article{display:grid;align-content:start;gap:16px;background:white;border:1px solid #E2E6ED;border-radius:8px;padding:var(--card-pad);min-width:0;margin:0}
.db article{gap:8px;padding:12px;background:#F6F7FA}
.db :is(h2,p){margin:0}
.db h2{font-size:var(--type-section);line-height:var(--line-section);font-weight:600}
.db strong{font-size:var(--type-page);line-height:var(--line-page);font-weight:600}
.db .db-muted,.db small{color:#4A5568;font-size:var(--type-note)}
.db .db-grid,.db .db-board{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr))}
.db .db-board{grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));align-items:start}
.db .db-row{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:0}
.db form.db-row{align-items:end}
.db label{display:grid;gap:8px;min-width:0;flex:1 1 160px;font-weight:500}
#view .db :is(input:not([type=hidden]),textarea,select,button,.db-action,summary){border:1px solid #CBD1DE;border-radius:6px;padding:8px 12px;min-height:var(--control);height:auto;max-width:100%;font:inherit;color:inherit;background:white;box-shadow:none}
#view .db :is(input:not([type=hidden]),textarea,select){width:100%;min-width:0;font-size:var(--type-input);font-weight:400}
#view .db :is(button,.db-action,summary){cursor:pointer;font-weight:500;width:fit-content}
#view .db :is(button,.db-action){display:inline-flex;align-items:center;justify-content:center;color:#A3164F;text-decoration:none}
#view .db button{background:#A3164F;color:white;border-color:#A3164F}
#view .db button:hover{background:#81133F}
#view .db .db-action:hover{background:#F6F7FA;text-decoration:underline}
#view .db .db-switch-on{background:#A3164F;border-color:#A3164F;color:white;font-weight:600}
.db :focus-visible{outline:3px solid #245bcc!important;outline-offset:2px}
.db .db-scroll{overflow:auto;min-width:0}
.db table{border-collapse:collapse;width:100%;min-width:560px}
.db :is(th,td){text-align:left;padding:12px;border-bottom:1px solid #E2E6ED;max-width:30rem;white-space:normal}
.db th,.db-month>b{background:#F6F7FA;color:#4A5568;font-weight:500}
.db-month{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));min-width:840px;gap:1px;background:#E2E6ED;border:1px solid #E2E6ED}
.db-month>b,.db-day{padding:8px}
.db-day{min-height:96px;background:white}
.db-day article{margin-top:8px;padding:8px}
.db-series>div{display:grid;align-items:center;gap:12px;grid-template-columns:auto 1fr 3rem;padding:4px 0}
.db-series meter{width:100%;min-width:0}
.db [role=status],.db [role=alert]{padding:16px;border-radius:6px;background:#ECFDF5}
.db [role=alert]{background:#FFF1F2;color:#881337}

.db .db-two{display:grid;gap:16px;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
.db .db-stats{grid-template-columns:repeat(4,minmax(0,1fr))}
@media(max-width:1050px){.db .db-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.db .db-two{grid-template-columns:minmax(0,1fr)}}
@media(max-width:639.98px){.db .db-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.db .db-card{padding:16px}.db .db-row>*{flex:1 1 auto;text-align:center}}
@media(max-width:380px){.db .db-stats{grid-template-columns:minmax(0,1fr)}}
`;
