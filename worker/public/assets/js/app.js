const $=id=>document.getElementById(id), all=s=>Array.from(document.querySelectorAll(s))
const el=(name,text)=>{const n=document.createElement(name);n.textContent=text;return n}
const menu=$('menu'), post=$('post'), modal=$('buat'), filter=$('filter')
const demo=post.getAttribute('action').startsWith('{')
