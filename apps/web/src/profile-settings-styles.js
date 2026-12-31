export const profileStyles = `
#pf {
  container:profile / inline-size;
  display:grid;grid-template-columns:minmax(0,1fr);gap:var(--section-space);
  width:100%;min-width:0;align-items:start;overflow-wrap:anywhere
}
#pf :is(.pf-main,section,nav,.pf-list,form,.pf-grid){
  display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:var(--spacing-bk-lg,1rem)
}
#pf .pf-main{gap:var(--section-space)}
#pf section{scroll-margin-block-start:5.5rem}
#pf :is(section,nav,dialog){padding:var(--card-pad)}
#pf :is(.pf-row,.pf-person,.pf-choice,nav a,.pf-next,h2){
  display:flex;align-items:center;gap:.75rem;min-width:0
}
#pf .pf-row,#pf .pf-next{justify-content:space-between;flex-wrap:wrap}
#pf .pf-row>*{min-width:0;max-width:100%}
#pf .pf-person>span{
  display:grid;place-items:center;flex:none;width:2.75rem;aspect-ratio:1;border-radius:50%;
  background:var(--color-bk-selected);color:var(--color-bk-action);font-weight:600;font-size:var(--type-section)
}
#pf svg{width:var(--menu-icon);height:var(--menu-icon);flex:none}
#pf :is(h2,p,fieldset){margin:0}
#pf legend{font-weight:400;color:var(--mut);margin-bottom:.75rem}
#pf .pf-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
#pf .pf-choice{
  border:1px solid var(--border);border-radius:var(--radius-bk-control,6px);
  padding:.75rem;min-height:2.75rem;cursor:pointer;align-content:center
}
#pf .pf-choice:hover{border-color:var(--mut)}
#pf .pf-choice:has(:checked){background:var(--color-bk-selected);border-color:var(--color-bk-action)}
#pf .pf-choice small{display:block;margin-top:.25rem}
#pf .pf-choice input:not([type=hidden]){
  padding:0;margin:0;width:1.125rem;min-height:0;height:1.125rem;flex:none;accent-color:var(--bk-action)
}
#pf .bk-input{font-size:var(--type-input);min-width:0;max-width:100%;text-overflow:ellipsis}
#pf .bk-button{white-space:normal;min-height:var(--control);max-width:100%;text-decoration:none}
#pf .bk-button--primary:not(:disabled){background:var(--color-bk-action);color:var(--color-bk-surface,#fff)}
#pf .bk-button--primary:hover:not(:disabled){background:var(--bk-hover)}
#pf :is(a,button,summary,input,select,section,[tabindex]):focus-visible{
  outline:3px solid var(--bk-focus,#175ac2)!important;outline-offset:3px!important
}
#pf nav{gap:.5rem}
#pf nav div{display:flex;flex-wrap:wrap;gap:.25rem}
#pf nav a{
  padding:.5rem .75rem;color:var(--navy);text-decoration:none;border-radius:var(--radius-bk-control,6px);
  min-height:2.75rem
}
#pf nav a:hover{background:var(--color-bk-page)}
#pf nav [aria-current]{background:var(--color-bk-selected);color:var(--bk-action);font-weight:600}
#pf nav [aria-current]::before{content:"";background:currentColor;width:.2rem;align-self:stretch;border-radius:1rem}
#pf .pf-line{border-top:1px solid var(--border);padding-top:1rem}
#pf .pf-next{padding:1rem;background:var(--color-bk-page);border-radius:var(--radius-bk-control,6px)}
#pf .pf-slot{display:grid;grid-template-columns:minmax(8rem,.65fr) minmax(0,1fr) auto;align-items:end;gap:.75rem}
#pf [data-count]{font-size:var(--type-note);color:var(--mut)}
#pf .pf-actions{justify-content:flex-end}
#pf .pf-actions p{margin-right:auto;flex:1 1 10rem}
#pf :is([role=status],[role=alert],.pf-list):empty{display:none}
#pf :is(.pf-good,[data-state=ok]){color:var(--bk-success,var(--color-bk-success,#096547));font-weight:500}
#pf .pf-good:not(p){background:var(--color-bk-page);padding:.375rem .75rem;border-radius:var(--radius-bk-control,6px)}
#pf :is([role=alert],[data-state=error],.pf-remove,#pf-hapus-akun){color:var(--bk-danger,var(--color-bk-danger,#ab243f))}
#pf .pf-remove{border-color:currentColor}
#pf .pf-final{background:var(--bk-danger,var(--color-bk-danger,#ab243f));border-color:var(--bk-danger,var(--color-bk-danger,#ab243f));color:white}
#pf .pf-final:hover{filter:brightness(.9)}
#pf dialog{
  position:fixed;inset:0;margin:auto;width:min(30rem,calc(100% - 2rem));max-height:90dvh;overflow:auto;
  background:var(--color-bk-surface,#fff);color:var(--navy)
}
#pf dialog:not([open]){display:none}
#pf dialog::backdrop{background:rgb(20 33 61 / .55)}
html:has(#pf dialog[open]){overflow:hidden}
@container profile (min-width:54rem){
  #pf nav{
    grid-column:2;grid-row:1;width:13rem;position:sticky;top:5rem;
    max-height:calc(100dvh - 6rem);overflow:auto
  }
  #pf nav div{display:grid;grid-template-columns:minmax(0,1fr)}
  #pf .pf-main{grid-column:1;grid-row:1}
  #pf .pf-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container profile (max-width:32rem){
  #pf :is(section,nav,dialog){padding:1rem}
  #pf nav div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,8rem),1fr))}
  #pf nav a{padding:.5rem}
  #pf .pf-slot{grid-template-columns:minmax(0,1fr) auto;border-top:1px solid var(--border);padding-top:.75rem}
  #pf .pf-slot label:nth-child(2){grid-column:1/-1;grid-row:2}
  #pf .pf-actions .bk-button,#pf dialog button{width:100%}
  #pf .bk-input{font-size:1rem}
}
@media (any-pointer:coarse){#pf .bk-button{min-height:2.75rem}}
@media (max-height:30rem){#pf nav{position:static;max-height:none}}
`;
