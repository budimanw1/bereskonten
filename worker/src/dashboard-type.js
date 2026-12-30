/* Dashboard type scale. Keep the browser's preferred root size. */
export const dashboardType = `
html:root{
  --dashboard-root:100%;
  font-size:100%;
  --type-page:1.5rem;--line-page:2rem;
  --type-section:1rem;--line-section:1.5rem;
  --type-body:.875rem;--line-body:1.25rem;
  --type-note:.8125rem;--type-badge:.75rem;--line-badge:1rem;
  --type-input:var(--type-body);--control:40px;--menu-icon:1.125rem;
  --card-pad:20px;--section-space:24px;
}
@media(max-width:820px),(any-pointer:coarse){html:root{--type-input:var(--type-section);--control:44px}}
body{--gap:var(--section-space);font-size:var(--type-body);line-height:var(--line-body);font-weight:400}
#view :is(h1,.stat strong,.price){font-size:var(--type-page);line-height:var(--line-page);font-weight:600;letter-spacing:normal}
:is(#view,#popup) :is(h2,h3),#side .brand,#side .brand b{font-size:var(--type-section);line-height:var(--line-section);font-weight:600}
#view :is(p,li,td,th,code,.title),#popup p{line-height:var(--line-body)}
#view :is(label,.field,th),#popup :is(label,.field){font-weight:500}
:is(#view,#popup,#side,header) :is(button,a:not(.brand),summary),body .float{font-size:var(--type-body);line-height:var(--line-body);font-weight:500}
#side .nav,#side .settings-nav .nav{font-size:var(--type-body);line-height:var(--line-body);font-weight:400;min-height:var(--control);padding-block:8px;gap:8px}
#side .nav.on,#side .settings-nav .nav.on{font-weight:600}
#side :is(.nav,.primary) svg{width:var(--menu-icon);height:var(--menu-icon)}
#view :is(small,.meta,.muted,.network,.heading p,.preview-msg,.day-note,.subtle p),#side .side-info,#popup small{font-size:var(--type-note);line-height:var(--line-body);font-weight:400}
#side .group,#side .settings-nav .group,#view :is(.tag,.state,.badge),header kbd{font-size:var(--type-badge);line-height:var(--line-badge);font-weight:500;text-transform:none;letter-spacing:normal}
#side .group,#side .settings-nav .group{margin:16px 12px 4px}
:is(#view,#popup) :is(input,select,textarea){font-size:var(--type-input)!important;line-height:var(--line-body);font-weight:400;max-width:100%}
body :is(button:not(.stat,.history-post,.asset-row),input:not([type=radio],[type=checkbox],[type=hidden]),select,a.primary,.nav,.actions a,.tabs a),#side>.primary,#view :is(button:not(.stat),a.primary,.platforms a,.date-link,.tiny),#popup .primary{
  min-height:var(--control)!important;height:auto;padding-block:8px;box-sizing:border-box
}
#view .cal .day{height:auto;min-width:0;width:100%;max-width:var(--control);padding:0;line-height:var(--line-body)}
#view .cal .day,#view .week small{white-space:normal;overflow-wrap:anywhere}
#view .stat,#view .boxt,#view .block,#view .platforms article{padding:var(--card-pad)}
#view .heading{margin-bottom:var(--section-space)}
#view .account-content,#view .cols{gap:var(--section-space)}
.social #view section{margin-top:var(--section-space)}
#view :is(.row,.between,.boxt),#popup .row{gap:8px}
#view :is(.stat .row,.boxt,.actions,.lineup),header{flex-wrap:wrap}
header{height:auto;min-height:64px;padding-block:8px;gap:12px}
#side .brand{height:auto;min-height:64px;padding-block:8px}
#side .brand b,#side .nav span,#view :is(h1,h2,h3,label,.stat strong),#popup label{overflow-wrap:anywhere;min-width:0}
#side .brand b{line-height:var(--line-section)}
#view .stat strong{max-width:100%}
#view .stats{grid-template-columns:repeat(4,minmax(0,1fr))}
@media(max-width:65em){#view .stats{grid-template-columns:repeat(2,minmax(0,1fr))}#view .cols,.account-content .split{grid-template-columns:minmax(0,1fr)}}
@media(max-width:22em){#view .stats{grid-template-columns:minmax(0,1fr)}}
@media(max-width:1050px){#side .brand{padding-right:44px}#side #nav-close{top:10px}}
#side a.nav:not(.on){font-weight:400}
#side a.nav.on{font-weight:600}
#view .account-content :is(input,select){padding-inline:12px}
#view .account-content label,.account-content .times>*{min-width:0}
#view .account-content code{font-size:var(--type-body)}
#view .account-content :is(.preview-msg,.subtle p),.social #view article p,.social #view .empty p{font-size:var(--type-note);line-height:var(--line-body)}
#view :is(.primary,.actions button,.tabs a),#side>.primary,.social #view article a{font-size:var(--type-body);font-weight:500;line-height:var(--line-body)}
#view .stat{font-weight:400}
#view .account-content .times{gap:16px}
@media(max-width:1050px){
  body header a.workspace .cut,body.account-page header a.workspace .cut{max-width:none;white-space:normal;overflow-wrap:anywhere}
  header a.workspace{min-width:0;max-width:100%}
  header{gap:8px}
  #side .brand{gap:4px;padding-left:0}
  #side .brand b{font-size:var(--type-body)}
  #side .back-dashboard{padding-inline:4px}
  #view .account-content input[type=time]{padding-inline:4px}
  #view .account-content input[name=email]{padding-inline:4px}
}
`;