import { publicTheme } from './public-theme.js';
import { publicPalette } from './ui-system.js';
// Only auth and welcome documents include this stylesheet.
export const accessStyles = `
${publicPalette}
${publicTheme}
html{font-size:100%}
body{
  --bk-field:.5rem;
  --bk-pink-btn:var(--bk-action);--bk-pink-btn-hover:var(--bk-hover);
  grid-template-columns:minmax(0,1fr)
}
.session-progress{margin:0;padding:1.5rem;text-align:center;color:var(--bk-muted);background:var(--bk-paper)}
body:has(.auth-split){padding:0;background:var(--bk-paper)}
.auth-split{
  width:100%;min-height:100dvh;box-shadow:none;border-radius:0;
  grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr
}
.auth-split .brand-panel{
  display:flex;justify-content:center;padding:1rem 1rem 0;background:var(--bk-paper);
  border-radius:0;gap:0;align-items:center
}
.auth-split .brand-top{color:var(--bk-ink)}
.auth-split .brand-name span{color:var(--bk-link)}
.auth-split .brand-top img{width:2.375rem;height:2.375rem}
.auth-split .brand-panel :is(.pitch,small){display:none}
.auth-split main.card{
  display:flex;flex-direction:column;justify-content:center;
  width:min(100%,25.75rem);justify-self:center;min-width:0;
  border:0;box-shadow:none;border-radius:0;padding:1rem
}
.auth-split main.card>*{min-width:0}
.auth-split .back,:is(.auth-split,.card:has(#wiz)) .legal a{color:var(--bk-muted);font-weight:500}
:is(.auth-split,.card:has(#wiz)) .back{width:fit-content;max-width:100%;padding:0;text-decoration:none;min-height:2.75rem}
:is(.auth-split,.card:has(#wiz)) .back:hover{text-decoration:underline}
:is(.auth-split,.card:has(#wiz)) :is(h1,.sub){text-align:left;text-wrap:balance;overflow-wrap:anywhere}
:is(.auth-split,.card:has(#wiz)) h1{font-size:clamp(1.5rem,4vw,1.75rem);line-height:1.25;font-weight:650}
:is(.auth-split,.card:has(#wiz)) .sub{font-size:.9375rem}
:is(.auth-split,.card:has(#wiz)) :is(.google,.google-btn){margin-top:1.5rem}
:is(.auth-split,.card:has(#wiz)) .divider{margin:1rem 0}
:is(.auth-split,.card:has(#wiz)) :is(.google,.google-btn,.btn,.field input){min-height:3rem;font-size:1rem}
:is(.auth-split,.card:has(#wiz)) :is(.google,.google-btn,.btn){font-size:.9375rem;font-weight:600;overflow-wrap:anywhere}
:is(.auth-split,.card:has(#wiz)) .btn:not(.ghost){background:var(--bk-action);color:white}
:is(.auth-split,.card:has(#wiz)) .btn:not(.ghost):hover{background:var(--bk-hover)}
:is(.auth-split,.card:has(#wiz)) .auth-form{gap:1rem}
:is(.auth-split,.card:has(#wiz)) .field{grid-template-columns:minmax(0,1fr);gap:.375rem}
:is(.auth-split,.card:has(#wiz)) .field label{font-weight:550;line-height:1.4}
:is(.auth-split,.card:has(#wiz)) .secret{display:flex;align-items:center;border:1px solid var(--bk-control);border-radius:var(--bk-field)}
:is(.auth-split,.card:has(#wiz)) .secret input{flex:1;min-width:0;border:0;min-height:calc(3rem - 2px)}
:is(.auth-split,.card:has(#wiz)) #reveal{background:none;color:var(--bk-ink);border:0;padding:.375rem .75rem;font-size:.8125rem;font-weight:600;min-height:2.75rem;cursor:pointer}
:is(.auth-split,.card:has(#wiz)) #reveal:hover{text-decoration:underline}
:is(.auth-split,.card:has(#wiz)) .field-error{color:var(--bk-danger)}
:is(.auth-split,.card:has(#wiz)) .field :is(input[aria-invalid],.secret:has([aria-invalid])){border-color:var(--bk-danger)!important}
:is(.auth-split,.card:has(#wiz)) .banner{margin-top:1rem;color:#82113f;background:#fff0f6;border-color:#efb7c9}
:is(.auth-split,.card:has(#wiz)) .switch{margin-top:.5rem}
:is(.auth-split,.card:has(#wiz)) .switch a{min-height:2.75rem}
:is(.auth-split,.card:has(#wiz)) .legal{font-size:.75rem;margin-top:.5rem;text-wrap:pretty}
:is(.auth-split,.card:has(#wiz)) [aria-busy=true]{cursor:progress}
body:has(#wiz){padding:clamp(.75rem,4vw,2rem);background:var(--bk-page)}
main.card:has(#wiz){width:min(100%,34rem);border-radius:1rem;padding:clamp(1rem,4vw,2rem)}
main.card:has(#wiz) .tagline{display:none}
main.card:has(#wiz) .logo{text-align:left;font-size:1.125rem;margin-bottom:1.25rem}
main.card:has(#wiz) .legal{border-top:1px solid var(--bk-line);padding-top:.875rem;margin-top:1rem}
#wiz{margin-top:1.5rem}
#wiz section{padding:0;border:0}
#wiz section+section{margin-top:1rem}
#wiz button.btn.ghost{background:var(--bk-paper);color:var(--bk-link);border-color:var(--bk-control)}
#wiz button.btn.ghost:hover{background:var(--bk-tint)}
#wiz .google{overflow-wrap:anywhere}
#wiz progress{margin-bottom:.875rem}
#wiz .step-back:hover{text-decoration-thickness:2px}
#wiz [data-step]{scroll-margin-top:1rem}
#wiz h2:focus-visible{outline-offset:4px}
#wiz label input[type=radio]{grid-row:1/span 2;align-self:center;margin:0}
#wiz label b,#wiz label span{grid-column:2;min-width:0;overflow-wrap:anywhere}
#wiz label:has(:checked) b{color:var(--bk-link)}
#wiz [data-step="2"] .google{margin-top:.75rem}
#wiz [data-step="3"] .btn.ghost{margin-top:.625rem}
#wiz :is(.step-back,.google,.btn):focus-visible{outline-offset:3px}
@media(scripting:none){
  #wiz [data-step][hidden]{display:block!important}
  #wiz [data-next],#wiz [data-back],.auth-split .skip{display:none}
}
.password-heading{display:flex;align-items:center;justify-content:space-between;gap:.25rem .75rem;flex-wrap:wrap}
.password-heading .recover{display:inline-flex;align-items:center;min-height:2.75rem;font-size:.8125rem;color:var(--bk-muted);font-weight:500}
.card:not(.auth-split .card) :is(.field,input:not([type=radio]),.auth-form){min-width:0;max-width:100%}
.card .banner{overflow-wrap:anywhere}
.card .switch a,.card .links a{min-height:2.75rem}
@media(max-width:36rem){
  body main.card .field{grid-template-columns:minmax(0,1fr)}
  .card input:not([type=radio]){font-size:1rem}
  #wiz label{padding:.75rem;gap:.25rem .625rem}
  #wiz .btn{min-height:3rem}
}
@media(forced-colors:active){#wiz label:has(:checked){outline:2px solid Highlight}}
#wiz progress{flex:1;min-width:0}
#wiz h2{margin:1.25rem 0 .75rem;font-size:1.125rem;text-wrap:balance}
#wiz p{font-size:.9375rem;color:var(--bk-muted)}
#wiz label{border-radius:.5rem;margin-top:.625rem;padding:1rem;gap:.125rem .875rem;line-height:1.45}
#wiz label:hover{border-color:var(--bk-link)}
#wiz label:has(:checked){box-shadow:inset 0 0 0 1px var(--bk-action)}
#wiz label:has(:focus-visible){outline:3px solid var(--bk-focus);outline-offset:2px}
#wiz label b{font-weight:600;font-size:1rem}
#wiz .btn{margin-top:1.5rem}
#wiz .step-back{color:var(--bk-muted);display:block;margin:.5rem auto 0}
@media(min-width:860px){
  .auth-split{grid-template-columns:minmax(0,2fr) minmax(0,3fr);grid-template-rows:1fr}
  .auth-split .brand-panel{flex-direction:column;align-items:start;justify-content:space-between;
    background:var(--bk-navy);padding:clamp(2rem,4vw,5rem);gap:3rem}
  .auth-split .brand-panel :is(.pitch,small){display:block}
  .auth-split .brand-top{color:white}
  .auth-split .brand-name span{color:#ff9ec3}
  .auth-split main.card{padding-block:4.5rem}
  .auth-split .brand-panel .brand-top:focus-visible{outline-color:white!important}
  .auth-split main.card>.back{position:absolute;top:1rem;left:calc(40% + 1.5rem)}
  .pitch{max-width:28rem}
  .pitch p{font-size:clamp(2rem,3.2vw,2.5rem);font-weight:500;line-height:1.18;letter-spacing:-.035em;text-wrap:balance}
  .pitch span{display:block;margin-top:1.25rem;line-height:1.65;color:#dbe4f5}
  .brand-panel small{color:#c4d2e7;font-size:.8125rem;line-height:1.75}

}
@media(max-height:800px){
  .auth-split main.card{padding-block:.5rem}
  .auth-split main.card>.back{position:static;align-self:start}
  :is(.auth-split,.card:has(#wiz)) .auth-form{gap:.625rem}
  :is(.auth-split,.card:has(#wiz)) .divider{margin:.625rem 0}
  :is(.auth-split,.card:has(#wiz)) :is(.google,.google-btn),:is(.auth-split,.card:has(#wiz)) .legal{margin-top:.5rem}

}
@media(max-width:22rem){
  :is(.auth-split,.card:has(#wiz)) .secret{flex-wrap:wrap}
  :is(.auth-split,.card:has(#wiz)) .secret input{flex-basis:100%}
  :is(.auth-split,.card:has(#wiz)) #reveal{margin-left:auto}
}
body main.card{background:var(--bk-paper);color:var(--bk-ink);overflow-wrap:anywhere}
main.card :is(input,select,.google,.google-btn,.secret){background:var(--bk-paper);color:var(--bk-ink)}
main.card :is(.google,.google-btn):hover{background:var(--bk-page)}
main.card :is(a:not(.btn,.back,.recover,.google,.google-btn),.logo span){color:var(--bk-link)}
main.card .banner.ok{color:#09553b}
body main.card .banner:not(.ok){background:var(--bk-tint);color:var(--bk-ink);border-color:var(--bk-control)}
main.card .banner a:not(.btn){color:inherit;text-decoration:underline}
main.card .field{grid-template-columns:minmax(0,1fr);gap:.375rem}
main.card .field>input:not([type=radio]),main.card .btn{min-height:3rem;font-size:1rem}
main.card .field label{display:flex;flex-wrap:wrap;gap:.25rem .75rem}
main.card :is(.back,.recover){color:var(--bk-muted)}
main.card .caps{color:var(--bk-muted);font-size:.875rem}
main.card #reveal[aria-pressed=true]{text-decoration:underline}
main.card :is(.btn,.google,.google-btn)[aria-busy=true]{cursor:progress;outline:2px dashed currentColor;outline-offset:-5px}
main.card .field input:user-invalid{border-color:var(--bk-danger)!important}
main.card .field-error{font-size:.875rem}
main.card #wiz .step-back{color:var(--bk-link)}
main.card #wiz label:focus-within{outline:3px solid var(--bk-focus);outline-offset:3px}
main.card .links a{display:inline-flex;align-items:center;min-height:2.75rem}
main.card #wiz label:has(:checked){border-color:var(--bk-link);box-shadow:inset 0 0 0 1px var(--bk-link)}
`;
