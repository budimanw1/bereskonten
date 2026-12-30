// Inline styles for the Worker’s dashboard route only.
export const dashboardStyles = `
*{box-sizing:border-box}
body{--navy:var(--bk-navy);--pink:var(--bk-pink);--ink:var(--bk-ink);--mut:var(--bk-muted);--border:var(--bk-line);--paper:var(--bk-page);--side:240px;--gap:20px;margin:0;background:var(--paper);font:var(--type-body)/var(--line-body) var(--bk-font);color:var(--ink)}
h1,h2,h3,p{margin:0}
h1{font-size:var(--type-page);line-height:1.2;letter-spacing:-1.2px}
h2{font-size:var(--type-section);letter-spacing:-.55px}
h3{font-size:var(--type-section)}
button,input,textarea,select{font:inherit;color:inherit;border:1px solid var(--border);border-radius:10px;padding:10px 13px;background:white;min-width:0}
button,select{cursor:pointer;font-weight:600;font-size:var(--type-body)}
button,.primary{display:inline-flex;align-items:center;justify-content:center;gap:9px;transition:.16s}
button:hover{background:#f3f5fb;border-color:#ced5e1}
a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid #f78cb4;outline-offset:2px}
button:disabled{opacity:.4;cursor:default}
svg{width:20px;height:20px;flex:none;vertical-align:middle}
small,.muted,.meta{color:var(--mut);font-size:var(--type-note)}
.meta{font-size:var(--type-note)}
b,strong{font-weight:700}
.row,.between,header,.brand,.with{display:flex;align-items:center;gap:10px}
.between{justify-content:space-between}
.row>*{min-width:0}
.plain,.ico{padding:0;border:none;background:none}
.plain:hover{color:#c02a65;background:none}
.ico{width:34px;height:34px;flex-shrink:0;color:var(--mut)}
.ico:hover{background:#eef1f8;color:var(--navy)}
.primary{background:var(--bk-action);color:white;border:0;padding:12px 17px}
.primary:hover{background:var(--bk-hover)}
.rose{color:var(--bk-action)}
.grow{flex:1;min-width:0}
.stack{display:grid;gap:16px;align-content:start;min-width:0}
[hidden]{display:none!important}
aside{background:var(--navy);color:white;width:var(--side);position:fixed;left:0;top:0;bottom:0;display:flex;flex-direction:column;z-index:9;padding:0 16px 16px;overflow:auto;scrollbar-width:thin;scrollbar-color:#3e5076 transparent}
.brand{color:white;height:82px;flex:none;gap:8px;padding:0 9px;font-size:var(--type-section);font-weight:700;letter-spacing:-.85px}
.brand img{height:39px;width:39px;border-radius:12px}
.brand span{color:#ff659b}
aside>.primary{font-size:var(--type-body);min-height:46px;margin:3px 3px 6px}
nav{flex:1}
.group{letter-spacing:1.4px;font-size:var(--type-badge);font-weight:700;color:#a0afcb;text-transform:uppercase;margin:24px 12px 9px}
aside .nav{display:flex;justify-content:flex-start;width:100%;padding:11px 13px;gap:13px;margin:2px 0;background:none;border:0;color:#dce3f1;font-size:var(--type-body);font-weight:400}
aside .nav:hover,aside .nav.on{background:#32456d;color:#fff}
aside .nav.on{font-weight:700}
aside .nav.on svg{color:#ff77ae}
.foot{margin-top:24px;padding-top:12px;border-top:1px solid #ffffff26}
main{margin-left:var(--side)}
header{height:73px;padding:0 clamp(18px,2.5vw,44px);background:white;border-bottom:1px solid var(--border);gap:18px}
.profile,.coffee{display:grid;place-items:center;width:37px;height:37px;border-radius:50%;background:#ffe5f0;color:#ae2056;font-weight:700}
.coffee{border-radius:10px;background:#f5ece3;color:#815237}
.search{background:#f7f8fc;color:var(--bk-muted);width:clamp(180px,23vw,342px);justify-content:start;font-weight:400;height:39px}
.search kbd{margin-left:auto;font-size:var(--type-badge);border:1px solid var(--border);background:white;border-radius:5px;padding:0 5px}
.bell{position:relative;color:var(--ink)}
.bell:after{content:'';position:absolute;right:5px;top:4px;width:7px;height:7px;border:2px solid white;border-radius:100%;background:var(--pink)}
.separator{height:27px;border-left:1px solid var(--border)}
#view{max-width:1660px;margin:auto;padding:28px clamp(18px,2.5vw,44px) 42px}
.heading{margin-bottom:23px}
.heading p{margin-top:6px;color:var(--mut);font-size:var(--type-note)}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:var(--gap)}
.box,.stat{background:white;border:1px solid var(--border);border-radius:16px;box-shadow:0 2px 4px #1e2c5003;min-width:0}
.stat{display:block;position:relative;padding:18px 19px;text-align:left;overflow:hidden;color:#46536c}
.stat:hover,.stat.active{background:white;border-color:var(--accent);box-shadow:0 3px 13px #22385e0d}
.stat strong{font-size:var(--type-page);line-height:1.1;display:block;margin-top:12px;color:var(--ink);letter-spacing:-1.3px}
.stamp{color:var(--accent);background:var(--tint);display:grid;place-items:center;width:35px;height:35px;border-radius:11px}
.spark{width:49%;height:42px;position:absolute;right:15px;bottom:14px}
.cols{display:grid;grid-template-columns:minmax(0,1fr) clamp(292px,25vw,360px);gap:var(--gap);align-items:start}
.boxt{padding:18px 21px}
.tiny{padding:7px 11px;gap:7px;font-size:var(--type-body)}
.tiny svg{width:16px;height:16px}
.tablewrap{overflow:auto}
table{width:100%;border-spacing:0;text-align:left;white-space:nowrap;font-size:var(--type-body)}
td,th{padding:15px 9px;border-bottom:1px solid #edf0f5}
th{padding-top:10px;padding-bottom:10px;color:var(--bk-muted);background:#f8f9fc;font-weight:500;font-size:var(--type-note);border-top:1px solid #edf0f5}
td:first-child,th:first-child{padding-left:21px}
td:last-child,th:last-child{padding-right:15px;text-align:right}
tr:hover td{background:#fbfcff}
td .title{white-space:nowrap;font-size:var(--type-body);display:block;max-width:clamp(134px,14vw,265px);width:100%;text-overflow:ellipsis;overflow:hidden;text-align:left}
.thumb{width:46px;height:46px;object-fit:cover;border-radius:10px;flex:none}
.network{display:flex;align-items:center;gap:5px;color:var(--bk-muted);font-size:var(--type-note);margin-top:4px}
.network svg{width:16px;height:16px}
.tag{border-radius:7px;display:inline-flex;gap:5px;align-items:center;font-size:var(--type-badge);padding:5px 9px;font-weight:700}
.tag:before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}
.s0{background:#eef2ff;color:#354fb9}
.s1{background:#e4f8f0;color:#096547}
.s2{background:#fff4dc;color:#965a07}
.s3{background:#ffebef;color:#ac263e}
.paging{padding:14px 20px;flex-wrap:wrap}
.paging button{width:30px;height:30px;border:1px solid var(--border);border-radius:8px}
.paging .active{color:white;background:var(--navy)}
.cal,.channels{padding:18px 20px}
.cal .ico{width:28px;height:28px}
.cal .row{gap:3px}
.week{display:grid;grid-template-columns:repeat(7,1fr);margin-top:10px;gap:2px 0}
.week>*{text-align:center;font-size:var(--type-body)}
.week>small{padding:5px 0;font-size:var(--type-note)}
.day{position:relative;border:none;display:flex;padding:0;background:none;margin:auto;width:32px;height:34px;font-weight:400;border-radius:10px}
.day.other{color:#606c80}
.day.today{color:#be205c;background:#ffedf5;font-weight:700}
.day.mark{color:white;background:var(--bk-action)}
.dots{display:flex;gap:2px;position:absolute;bottom:2px}
.dots i{width:4px;height:4px;background:#788be5;border-radius:100%}
.calfooter{margin-top:13px;padding-top:13px;border-top:1px solid var(--border)}
.channels .between+.between{margin-top:14px}
.channels .between>.row{font-size:var(--type-body);font-weight:600}
.channels svg{width:23px;height:23px}
.channels .tag{background:none;padding:0;font-weight:400}
.empty{padding:32px;text-align:center;color:var(--mut)}
.pad{padding:22px}
.note{background:#f6f8fc;border-radius:11px;padding:14px}
.wrap{flex-wrap:wrap}
dialog{border:0;padding:0;color:var(--ink);width:min(510px,95vw);border-radius:19px;box-shadow:0 18px 80px #09173340;max-height:92dvh}
dialog::backdrop{background:#0b163366;backdrop-filter:blur(3px)}
dialog.large{width:min(880px,95vw)}
.formgrid{display:grid;grid-template-columns:1.25fr 1fr;gap:22px}
.preview{align-self:start;background:var(--paper);padding:18px;border-radius:14px}
.preview img{display:block;width:100%;aspect-ratio:1;object-fit:cover}
.preview p{font-size:var(--type-body);white-space:pre-wrap;overflow-wrap:anywhere}
.field{display:grid;gap:6px;font-size:var(--type-body);font-weight:600}
.field input,textarea{font-size:var(--type-input);font-weight:400}
textarea{resize:vertical}
.actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.float{display:none}
.reuse{display:block;text-align:left;white-space:pre-wrap}
#filters[hidden]{display:none}
#content{min-width:0}
.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media(min-width:1051px){
body.slim{--side:78px}
.slim aside{padding:0 11px 14px}
.slim aside .nav{justify-content:center}
.slim .nav span,.slim .brand b,.slim .group,.slim aside>.primary span{display:none}
.slim .group+.nav{margin-top:15px}
.slim .brand{padding:0;justify-content:center}
}
@media(max-width:1260px){
body{--side:206px;--gap:15px}
aside{padding-left:11px;padding-right:11px}
.brand{font-size:var(--type-section)}
.stats{gap:12px}
.stat{padding:15px}
.cols{grid-template-columns:minmax(0,1fr) 280px}
#view{padding:23px 21px}
.cal,.channels{padding:16px 14px}
td,th{padding:13px 6px}
td:first-child,th:first-child{padding-left:14px}
td:last-child,th:last-child{padding-right:8px}
td .title{max-width:clamp(113px,12vw,182px)}
.thumb{width:40px;height:40px}
.tag{font-size:var(--type-badge)}
.boxt{padding:16px}
}
@media(max-width:1050px){
body{--side:0px}
aside{width:240px;transform:translateX(-100%)}
.open aside{transform:none}
.float{display:flex;position:fixed;bottom:20px;right:20px;z-index:4;box-shadow:0 7px 18px #b924603d}
#view{padding-bottom:90px}
}
@media(max-width:905px){
.cols{grid-template-columns:1fr}
.rail{grid-template-columns:1fr 1fr}
.title{max-width:25vw}
.heading{margin-bottom:18px}
.stat{padding:13px}
.stats{gap:9px}
.heading h1{font-size:var(--type-page)}
.search{width:200px}
.labelname{display:none}
}
@media(max-width:690px){
header{height:60px;padding:0 14px;gap:8px}
.search{width:36px;background:none;border:none;padding:6px}
.search kbd,.separator,.desk,.paging>.meta{display:none}
.heading{flex-wrap:wrap;gap:12px}
.heading p{font-size:var(--type-note)}
.stats{grid-template-columns:repeat(2,1fr)}
.stat strong{font-size:var(--type-page);margin-top:8px}
.stat .stamp{width:28px;height:28px}
.stat .row{gap:6px}
.spark{height:32px;bottom:9px}
.rail,.formgrid{grid-template-columns:1fr}
#view{padding:20px 12px 85px}
.boxt h2{font-size:var(--type-section)}
.pad{padding:16px}
.paging{justify-content:center}
.paging .row{gap:6px}
table,tbody{display:block}
thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto 30px;grid-template-rows:auto auto;padding:13px 12px;gap:4px;border-top:1px solid var(--border)}
td,td:first-child,td:last-child{padding:0;border:none}
td:first-child{grid-column:1;grid-row:1/3;align-self:center}
td:nth-child(2){grid-column:2;grid-row:2;font-size:var(--type-note);text-align:right}
td:nth-child(2) div{display:inline;font-size:var(--type-note)}
td:nth-child(3){grid-column:2;grid-row:1;text-align:right}
td:last-child{grid-column:3;grid-row:1/3;align-self:center}
.title{max-width:100%;width:100%!important;font-size:var(--type-body)!important}
.thumb{width:38px;height:42px}
.tag{padding:3px 6px;font-size:var(--type-badge)}
.preview img{max-height:210px}
.profile{width:32px;height:32px}
.actions button{padding:10px;font-size:var(--type-body)}
.tablewrap{border-bottom:1px solid var(--border)}
}

/* Native links / controls in the server-rendered version. */
main{padding:0;max-width:none}
a{color:inherit;text-decoration:none}
a.plain,.workspace,.date-link,.stat{font-size:var(--type-note);font-weight:600}
a.primary{font-size:var(--type-body);font-weight:700;border-radius:10px;justify-content:center;align-items:center;gap:8px}
a.ico{display:inline-grid;place-items:center;border-radius:10px}
.workspace{min-width:0;flex-shrink:1}
.labelname{max-width:9rem}
.date-link{padding:10px 14px;background:white;border:1px solid var(--border);border-radius:10px}
.date-link:hover,.search:hover{border-color:#98a7c3}
.side-info{margin:12px;color:#c5d2ef;font-size:var(--type-note)}
.slim .side-info{display:none}
aside .brand,aside .primary{flex-shrink:0}
.notice{padding:12px 16px;background:#e5f7ed;color:#14694b;border-radius:10px;margin-bottom:15px}
.scope{padding:0 20px 15px}
#filters{padding:0 18px 16px}
#filters>*{font-size:var(--type-body);min-height:38px;padding:7px 9px}
#filters :is(input,select){flex:1 1 135px}
.filtered{background:#fff1f7;color:#ae2359}
#post-terakhir,.cal{scroll-margin-top:15px}
.thumb{position:relative;display:grid;place-items:center;background:#f1f4fc;color:#61749c;overflow:hidden}
.thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.network{max-width:clamp(120px,14vw,250px)}
.s4{background:#f0f2f8;color:#526078}
.dots i.s1{background:#15aa7e}
.dots i.s2{background:#d89021}
.dots i.s3{background:#eb526e}
.dots i.s4{background:#71829c}
.day.mark .dots i{background:white}
.channels .row{min-width:0;overflow-wrap:anywhere}
.channels .row>div{min-width:0}
.channels .tag.s1{color:#087450}
.panel,.caption,.reuse,#content{overflow-wrap:anywhere}
.panel h2,#content h2{padding-right:32px}
.panel h2{margin-bottom:8px}
.panel a:not(.primary),#content a:not(.primary){color:#b81c58;text-decoration:underline}
#close{position:absolute;right:11px;top:11px;background:white}
#akun .between:first-child{padding-right:30px}
#akun .between:first-child h2{padding:0}
#preview-account{font-weight:700}
.caption{white-space:pre-wrap}
.bars{height:120px;display:flex;gap:4px;align-items:end;border-bottom:1px solid var(--border)}
.bars i{background:var(--pink);border-radius:4px 4px 0 0;flex:1}
@media(min-width:691px){table{display:table;overflow:visible}}
@media(max-width:1050px){
  #shade{position:fixed;inset:0;z-index:8;width:100%;border:none;background:#101b3766}
  body.open{overflow:hidden}
  body:not(.open) aside{visibility:hidden}
  aside{max-width:86vw}
}
@media(max-width:690px){
  .workspace .cut{max-width:24vw}.workspace,.workspace .coffee{flex-shrink:1}
  .workspace>svg,header a[href="#profil"] svg{display:none}
  .date-link{font-size:var(--type-note);padding:8px}
  .network{max-width:100%}
  .paging>.meta{display:block}
  .paging{justify-content:space-between}
  .formgrid{grid-template-columns:minmax(0,1fr)}
  .field,.field>*{min-width:0;width:100%}
}

/* Secondary states live inside the existing cards and dialog. */
#filter-summary{padding:0 1.15rem .9rem}
#filter-summary button{background:var(--bk-tint);color:var(--bk-action);max-width:100%;white-space:normal;overflow-wrap:anywhere}
.day-note{margin-top:.6rem;font-size:var(--type-note);color:var(--bk-muted);border-top:1px solid var(--bk-line);padding-top:.65rem}
#popup :is(input,select,textarea){min-width:0;width:100%}
#popup .field{min-width:0}
#popup .field :is(select,input){text-overflow:ellipsis}
#popup .link-item .row{align-items:start}
#popup .link-item a{overflow-wrap:anywhere;min-height:32px}
.link-item+.link-item{border-top:1px solid var(--bk-line);padding-top:.85rem}
#popup [role=status]:empty{display:none}
#popup .asset-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:.75rem;align-items:center;text-align:left;padding:1rem;min-width:0}
#popup .asset-row>span:first-of-type{min-width:0;display:grid;gap:.2rem;overflow-wrap:anywhere}
.asset-row>span:last-child{color:var(--bk-action)}
#popup :is(.caption,.history-post span,.reuse){overflow-wrap:anywhere;word-break:normal}
#popup .history-list{display:grid;grid-template-columns:minmax(0,1fr);gap:.65rem}
#popup .history-post{align-items:start;text-align:left;display:grid;justify-content:stretch;justify-items:start;border-inline-start:4px solid var(--bk-success);padding:1rem}
#popup .history-post span{white-space:pre-line;max-width:100%;min-width:0}
#popup .history-post small{font-weight:500}
#popup .activity-values summary{cursor:pointer;padding:.6rem .1rem;min-height:44px;color:var(--bk-action);font-weight:650}
#popup .activity-values dl{margin:.5rem 0}
#popup .activity-values dl>div,.metric-list>div{display:flex;justify-content:space-between;flex-wrap:wrap;gap:.5rem;padding:.45rem;border-bottom:1px solid var(--bk-line)}
#popup dd{margin:0}
#popup :is(.metric-list,.activity-values){font-size:var(--type-body)}
#popup .panel p{margin:0}
#popup .panel h2{padding-right:2.75rem}
#popup .stack,#popup .formgrid>*{min-width:0;overflow-wrap:anywhere}
#popup .panel .row:empty{display:none}
#popup .primary{min-height:44px}
#popup [role=status] textarea{display:block;margin-top:.5rem}
#popup #preview-image{object-fit:contain;background:var(--bk-page)}
@media(max-width:430px){
 #popup .asset-row{grid-template-columns:minmax(0,1fr) auto;padding:.75rem}
 #popup .asset-row svg{display:none}
 #popup .actions{display:grid;grid-template-columns:minmax(0,1fr)}
 #popup .actions button{width:100%;min-height:44px}
}
`;
