export const accountStyles = `
.account-page #view{max-width:1200px;margin-inline:auto}
.account-page .heading p.crumb{margin:0 0 .6rem;font-size:var(--type-note);color:var(--bk-muted)}
.crumb a,.account-content a:not(.primary,.bk-button){color:var(--bk-action);font-weight:650;text-decoration:underline;text-underline-offset:3px}
.account-content,.account-content form,.options-stack{display:grid;gap:1.15rem;min-width:0;grid-template-columns:minmax(0,1fr)}
.account-content .block{border:1px solid var(--bk-line);background:white;border-radius:var(--bk-radius);padding:var(--bk-space);box-shadow:var(--bk-shadow);min-width:0}
.account-content .block>*+*{margin-top:1rem}
.account-content .block h2+p,.account-content h3+p{margin-top:.4rem}
.account-content :is(h2,h3){display:flex;align-items:center;gap:.7rem;line-height:1.35}
.account-content h2 svg{height:2.1rem;width:2.1rem;border-radius:10px;background:var(--bk-tint);color:var(--bk-action);padding:7px}
.account-content h2{font-size:var(--type-section)}
.account-content p,.account-content li{color:var(--bk-muted);line-height:1.6}
.account-content ol{padding-inline-start:1.5rem}
.account-content li+li{margin-top:.5rem}
.account-content ul{padding:0;list-style:none}
.account-content :is(input,select,button){font-size:var(--type-input);min-height:44px}
.account-content input,.account-content select{width:100%;min-width:0;padding:.65rem .8rem;border-radius:var(--bk-field)}
.account-content label{display:grid;gap:.45rem;min-width:0;font-weight:600;font-size:var(--type-body);align-content:start}
.account-content fieldset{border:0;padding:0;min-width:0;margin-inline:0}
.account-content legend{font-weight:700;margin-bottom:.6rem;padding:0}
.account-content :is(.sets,.plans){display:grid;gap:.9rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))}
.account-content .times{grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))}
.account-content .choices{display:flex;flex-wrap:wrap;gap:.5rem}
.account-content label.choice{display:flex;align-items:center;gap:.55rem;border-radius:10px;background:var(--bk-page);border:1px solid var(--bk-line);padding:.55rem .85rem;cursor:pointer;font-weight:500}
.account-content .choice:has(input:checked){border-color:var(--bk-action);background:var(--bk-tint)}
.account-content .choice input{min-height:0;width:1.25rem;height:1.25rem;flex:none;margin:0;padding:0}
.account-content .choice:has(input:disabled){cursor:default}
.account-content .lineup{display:flex;flex-wrap:wrap;align-items:center;gap:1rem;justify-content:space-between}
.account-content .lineup>*{min-width:0}
.account-content .lineup label{flex:1 1 16rem}
.account-content .align-end{align-items:flex-end}
.account-content .split{display:grid;grid-template-columns:minmax(0,3fr) minmax(16rem,2fr);align-items:start;gap:1.15rem}
.account-content .subtle{background:var(--bk-page);border-radius:12px;padding:1rem;overflow-wrap:anywhere}
.account-content .subtle p{font-size:var(--type-note);margin-top:.35rem}
.account-content .price{font-size:var(--type-page);font-weight:750;color:var(--bk-navy);letter-spacing:-.04em}
.account-content .price small{font-weight:500;letter-spacing:0}
.account-content .preview-msg{border-left:3px solid #a35e12;padding:.75rem 1rem;background:#fff6e6;border-radius:6px;color:#754103;font-size:var(--type-note)}
.account-content .danger{border-color:#e8bac3}
.account-content .danger h2{color:var(--bk-danger)}
.account-content .notice{color:var(--bk-success)}
.account-content .account-list li{display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap;border-top:1px solid var(--bk-line);padding:.85rem 0}
.account-list strong{color:var(--bk-ink)}
.account-content .workspace-name{display:grid;gap:.25rem;min-width:0;overflow-wrap:anywhere}
.account-content .account-list :is(span,strong){min-width:0;overflow-wrap:anywhere}
.account-content .account-list [data-confirm] button{border-color:var(--bk-danger);color:var(--bk-danger)}
.account-content .account-list [data-confirm] button:hover{background:var(--bk-tint)}
.account-content .row a[aria-current]{color:var(--bk-ink);font-weight:750;background:var(--bk-tint);padding:.55rem;border-radius:8px}
.account-content summary{cursor:pointer;min-height:44px;padding:.6rem 0;color:var(--bk-action);font-weight:650}
.account-content .notice,.account-content .preview-msg{overflow-wrap:anywhere}
.account-content .account-list li:last-child{padding-bottom:0}
.account-content code,.account-content input[readonly]{background:var(--bk-page);font-family:ui-monospace,monospace;font-size:var(--type-input)}
.account-content .key{display:block;padding:1rem;border-radius:10px;overflow-wrap:anywhere;user-select:all}
.account-content .primary{padding:.7rem 1.2rem;font-size:var(--type-body);min-height:44px}
.account-content button[disabled]{background:#eef1f6;color:#526078;border:1px solid #bdc6d5;opacity:1}
.account-content button[data-copy]{border-color:var(--bk-control)}
.account-content [role=status]:empty{margin:0}
.account-content a:focus-visible{text-decoration-thickness:2px}
.account-content .tabs{display:flex;flex-wrap:wrap;gap:.45rem 1.25rem}
.account-content .tabs a{padding:.3rem 0;font-size:var(--type-body)}
@media(max-width:830px){.account-content .split{grid-template-columns:minmax(0,1fr)}}
@media(max-width:540px){
 .account-page #view{padding-bottom:1.25rem}
 .account-page header .workspace .cut{max-width:4rem}
 .account-page header .workspace>svg{display:none}
 .account-page header a[href="/docs"] svg{display:none}
 .account-content .lineup label,.account-content .choices label{flex-basis:100%}
 .account-content .lineup button,.account-content .primary{width:100%}
}

/* Settings content uses the same type scale, surfaces and spacing as Accounts. */
.settings-frame .account-content{
  --bk-page:#F6F7FA;--bk-line:#E2E6ED;--bk-muted:#4A5568;
  --bk-ink:#14213D;--bk-navy:#14213D;--bk-radius:8px;--bk-shadow:none;
  margin-top:var(--section-space);color:var(--navy);
  font:400 var(--type-body)/var(--line-body) var(--bk-font);
}
.settings-frame .account-content :is(.block,.subtle,.key,.choice,button,input,select,textarea,.primary){border-radius:8px;box-shadow:none}
.settings-frame .account-content .block{background:white;padding:var(--card-pad);min-width:0}
.settings-frame .account-content .block:not(.danger){border:1px solid var(--border)}
.settings-frame .account-content :is(h2,h3){margin:0;gap:8px;letter-spacing:normal;color:var(--navy)}
.settings-frame .account-content .danger h2{color:var(--bk-danger)}
.settings-frame .account-content h2 svg{background:transparent;padding:0;width:var(--menu-icon);height:var(--menu-icon);border-radius:0;color:inherit}
.settings-frame .account-content :is(p,li,ol,ul){margin:0;line-height:var(--line-body);overflow-wrap:anywhere}
.settings-frame .account-content :is(p,small,time,.workspace-name span,.account-list span:not(.with)){font-size:var(--type-note);font-weight:400;color:var(--mut);line-height:var(--line-body)}
.settings-frame .account-content .block>*+*{margin-top:16px}
.settings-frame .account-content :is(h2,h3)+p{margin-top:8px}
.settings-frame .account-content .preview-msg{color:#754103}
.settings-frame .account-content .notice{color:var(--bk-success)}
.settings-frame .account-content .subtle{padding:16px;border:1px solid var(--border)}
.settings-frame .account-content :is(form,.options-stack,.sets,.plans){gap:16px}
.settings-frame .account-content .split{gap:var(--section-space)}
.settings-frame .account-content :is(label,legend){font-size:var(--type-body);font-weight:500;line-height:var(--line-body);gap:8px}
.settings-frame .account-content legend{margin-bottom:8px}
.settings-frame .account-content :is(input,select,textarea){font-family:inherit;color:var(--navy)}
.settings-frame .account-content :is(input:not([type=checkbox],[type=radio]),select,textarea){padding-block:8px;border-radius:6px}
.settings-frame .account-content label.choice{padding:8px 12px;background:white;min-height:var(--control)}
.settings-frame .account-content label.choice:has(input:checked){background:var(--bk-tint);border-color:var(--bk-action)}
.settings-frame .account-content .account-list li{padding:12px 0;gap:12px}
.settings-frame .account-content .account-list li:last-child{padding-bottom:0}
.settings-frame .account-content :is(strong,legend){font-weight:600}
.settings-frame .account-content :is(.row,.lineup,.actions,.with){flex-wrap:wrap;min-width:0;gap:12px}
.settings-frame .account-content .tabs{gap:4px 20px;border-bottom:1px solid var(--border);padding-bottom:8px}
.settings-frame .account-content :is(a:not(.primary,.bk-button),summary){color:var(--bk-action);text-underline-offset:3px;font-weight:500;overflow-wrap:anywhere}
.settings-frame .account-content :is(.tabs a,.lineup a,.options-stack a,.row a){display:inline-flex;align-items:center;min-height:var(--control);max-width:100%}
.settings-frame .account-content :is(button,.primary){padding:8px 16px;max-width:100%;font-family:inherit;white-space:normal}
.settings-frame .account-content .primary:not(:disabled){background:var(--bk-action);color:white;text-decoration:none}
.settings-frame .account-content .primary:not(:disabled):hover{background:var(--bk-hover)}
.settings-frame .account-content .key{white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid var(--border);padding:16px}
.settings-frame .account-content :is(pre,code){min-width:0;max-width:100%;overflow-wrap:anywhere}
.settings-frame .account-content pre{overflow:auto}
@media(max-width:639.98px){
  .settings-frame .account-content .tabs{gap:4px 16px}
  .settings-frame .account-content .account-list form{width:100%}
  .settings-frame .account-content .lineup>*{max-width:100%}
}
`;

export const accountClient = String.raw`
  window.addEventListener('pagehide', () => {
    for (const input of document.querySelectorAll('#invite-link, #connect-link')) {
      input.value = '';
      input.removeAttribute('value');
    }
  });
  document.querySelectorAll('form[data-confirm]').forEach(form => {
    form.addEventListener('submit', event => {
      if (!window.confirm(form.dataset.confirm)) event.preventDefault();
    });
  });
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const target = $(button.dataset.copy);
      const status = $(button.getAttribute('aria-describedby'));
      if (!target || !status || button.hasAttribute('aria-busy')) return;
      button.setAttribute('aria-busy','true');
      status.textContent = 'Menyalin…';
      try {
        await navigator.clipboard.writeText(target.value ?? target.textContent);
        status.textContent = 'Berhasil disalin.';
      } catch {
        if (target.select) { target.focus(); target.select(); }
        else {
          const range = document.createRange();
          range.selectNodeContents(target);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
        status.textContent = 'Teks sudah dipilih. Gunakan perintah Salin di perangkatmu.';
      } finally {
        button.removeAttribute('aria-busy');
      }
    });
  }
`;
