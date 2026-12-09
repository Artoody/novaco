// Dark/light contrast audit: NODE_PATH=$(npm root -g) node tests/darkaudit.js dark  (run after npm run build; lists light-on-light/dark-on-dark text and light boxes)
const {chromium}=require('playwright');
const FN=`(()=>{
const lum=c=>{const m=c.match(/[\\d.]+/g).map(Number);if(m.length>3&&m[3]===0)return null;const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return {l:.2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2]),a:m.length>3?m[3]:1,m}};
const bgOf=el=>{let e=el;let layers=[];while(e&&e.nodeType===1){const c=getComputedStyle(e);const bi=c.backgroundImage;if(bi&&bi!=='none'&&!/^url/.test(bi)&&!/gradient/.test(bi)===false){}
 const b=lum(c.backgroundColor);if(b&&b.a>0.6)return b.l;if(bi&&bi.includes('gradient')){const g=bi.match(/rgba?\\([^)]+\\)/g);if(g){const ls=g.map(lum).filter(Boolean);return ls.reduce((s,x)=>s+x.l,0)/ls.length}}
 e=e.parentElement}return .02};
const out=[];const seen=new Set();
document.querySelectorAll('body *').forEach(el=>{
 if(!el.childNodes.length)return;const own=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());if(!own)return;
 const cs=getComputedStyle(el);if(cs.visibility==='hidden'||cs.display==='none'||+cs.opacity===0)return;const r=el.getBoundingClientRect();if(r.width<2||r.height<2)return;
 const t=lum(cs.color);if(!t)return;const bl=bgOf(el);const L1=Math.max(t.l,bl)+.05,L2=Math.min(t.l,bl)+.05;const cr=L1/L2;
 if(cr<3.2){const k=el.tagName+'.'+el.className+'|'+Math.round(cr*10);if(seen.has(k))return;seen.add(k);out.push(el.tagName.toLowerCase()+'.'+String(el.className).split(' ').join('.')+' cr='+cr.toFixed(1)+' bg='+bl.toFixed(2)+' "'+el.textContent.trim().slice(0,24)+'"')}
});
// light panels in dark: big boxes with bg lum>.6
document.querySelectorAll('body *').forEach(el=>{const r=el.getBoundingClientRect();if(r.width<120||r.height<30)return;const cs=getComputedStyle(el);const b=lum(cs.backgroundColor);if(b&&b.a>.5&&b.l>.55){const k='BOX'+el.tagName+'.'+el.className;if(seen.has(k))return;seen.add(k);out.push('LIGHTBOX '+el.tagName.toLowerCase()+'.'+String(el.className).split(' ').join('.')+' '+Math.round(r.width)+'x'+Math.round(r.height))}});
return out})()`;
(async()=>{const b=await chromium.launch();const theme=process.argv[2]||'dark';
const ctx=await b.newContext({viewport:{width:1280,height:800},colorScheme:theme});const p=await ctx.newPage();
await p.goto('file:///home/claude/novaco/dist/novaco-portal-demo.html');await p.waitForTimeout(1500);
const rep=async(n)=>{await p.waitForTimeout(700);const r=await p.evaluate(FN);console.log('== '+n+' ('+r.length+')');r.slice(0,40).forEach(x=>console.log('  '+x))};
await rep('home');
for(const r of ['sub','kb','nkb','fac']){await p.evaluate(()=>go('home'));await p.waitForTimeout(300);
 const ok=await p.evaluate(r=>{const e=document.querySelector('[data-r="'+r+'"]');if(e){e.click();return 1}return 0},r);await rep('role '+r+' '+ok);}
await p.evaluate(()=>go('login'));await rep('login');
await p.evaluate(()=>go('flow'));await rep('flow');

p.on('dialog',d=>d.accept('admin'));
await p.evaluate(()=>{setMe('admin');go('admin')});await rep('admin');
const n=await p.evaluate(()=>document.querySelectorAll('.tabs button').length);
for(let i=0;i<n;i++){await p.evaluate(i=>document.querySelectorAll('.tabs button')[i]?.click(),i);await rep('admin tab '+i)}
for(let i=0;i<3;i++){const ok=await p.evaluate(i=>{const c=document.querySelectorAll('[data-a=ocase],[data-a=acase],.qrow')[i];if(c){c.click();return 1}return 0},i);if(ok){await rep('case '+i);await p.evaluate(()=>go('admin'))}}
await p.evaluate(()=>{const u={id:'ua',role:'sub',name:'شرکت نمونه',user:'demoa',pw:'x',reg:{name:'شرکت نمونه',mob:'09120000000'},s2:1,prof:{done:1,s2:1},pts:130,plog:[],ast:'ok'};if(!DB.users.find(x=>x.id==='ua'))DB.users.push(u);caseNew('ua','tax');caseNew('ua','fore');save&&save()});
for(const who of ['admin','ua'])for(let k=0;k<2;k++){await p.evaluate(([w,k])=>{setMe(w);const cs=DB.cases.filter(c=>c.uid==='ua'||c.u==='ua'||true);const c=cs[cs.length-1-k];go('case',{c:c.id})},[who,k]);await rep('case view '+who+' '+k)}
for(const v of ['dash','points','calls','plist','prof','sup']){await p.evaluate(v=>{try{go(v)}catch(e){}},v);await rep('view '+v)}
await b.close()})();
