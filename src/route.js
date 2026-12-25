/* ---------- Sky route: every service has its own path across the night sky ----------
   Stars are the phases from roadMap(). The lit line moves while the form is filled; it only ever counts
   required answers, so it never claims more progress than there is. Admin screens keep the plain stepper. */
const ROUTES={ // y: 0 low … 1 high, t: 0 start … 1 goal
 call:{y:t=>.5+.38*Math.sin(t*7.6),goal:'قرارداد'},
 kbp:{y:t=>.08+.72*t+.13*Math.sin(t*10.5),goal:'دانش‌بنیان شدید'},
 tax:{kind:'step',y:t=>.04+.92*t,goal:'اعتبار اعمال شد'},
 need:{y:t=>.52+.42*Math.cos(t*6.283),goal:'RFP آماده است'},
 fore:{y:t=>.1+.82*Math.sin(Math.PI*(.06+.84*t)),goal:'سند در دست شما'},
 fb:{kind:'line',y:(t,i)=>i%2?.78:.2,goal:'قرارداد ساخت'},
 inv:{y:t=>.06+.88*Math.pow(t,2.1),goal:'سرمایه‌گذاری شد'},
 plans:{y:t=>.2+.6*t*t*(3-2*t),goal:'در فروشگاه'},
 preq:{y:t=>.3+.4*t,goal:'ارتباط برقرار شد'},
 fbr:{y:t=>.7-.4*t,goal:'هماهنگ شد'},
 me:{y:t=>.12+.62*t+.1*Math.sin(t*8),goal:''},
 reg:{y:t=>.46+.3*Math.sin(t*9.4+1),goal:''},
 reg2:{y:t=>.8-.56*Math.sin(Math.PI*(.1+.8*t)),goal:''}
};
const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c1.2 7.2 4.8 10.8 12 12-7.2 1.2-10.8 4.8-12 12-1.2-7.2-4.8-10.8-12-12C7.2 10.8 10.8 7.2 12 0Z"/></svg>';
function routePts(key,n){const r=ROUTES[key]||ROUTES.me,v=Array.from({length:n},(_,i)=>r.y(n>1?i/(n-1):0,i)),lo=Math.min(...v),hi=Math.max(...v);return v.map((y,i)=>({x:1000*(1-(i+.5)/n),y:hi>lo?88-76*(y-lo)/(hi-lo):50}))}
function routeD(key,pts){const k=(ROUTES[key]||{}).kind;
 return pts.map((p,i)=>{if(!i)return 'M'+p.x.toFixed(1)+' '+p.y.toFixed(1);const q=pts[i-1],m=((p.x+q.x)/2).toFixed(1),e=p.x.toFixed(1)+' '+p.y.toFixed(1);
  return k==='step'?'H'+m+'V'+p.y.toFixed(1)+'H'+p.x.toFixed(1):k==='line'?'L'+e:'C'+m+' '+q.y.toFixed(1)+' '+m+' '+p.y.toFixed(1)+' '+e}).join('')}
function routeLines(key,pts){const d=routeD(key,pts),s='<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"';return s+' class="sk-base"><path d="'+d+'"/></svg>'+s+' class="sk-lit"><path d="'+d+'"/></svg>'}
/* Small picture of a route for lists: lit up to the current phase. */
function miniRoute(key,m){const n=m.n+1,pts=routePts(key,n),at=m.done?n-1:Math.min(m.at,n-1),clip=(m.done?0:pts[at].x/10).toFixed(2);
 return '<span class="sk-mini" aria-hidden="true" style="--clip:'+clip+'%">'+routeLines(key,pts)+pts.map((p,i)=>'<i class="'+(m.done||i<at?'on':i===at&&m.started!==false?'cur':'')+'" style="left:'+(p.x/10).toFixed(2)+'%;top:'+p.y.toFixed(1)+'%"></i>').join('')+'</span>'}
/* nodes: {t,note,state,act}. id keeps the last position so a new phase is travelled to, not just shown. */
function skyRoute(o){const n=o.nodes.length,pts=routePts(o.key,n),cur=o.nodes.findIndex(x=>x.state==='cur'||x.state==='stop');
 return '<nav class="rm sky'+(o.cls?' '+o.cls:'')+'" data-sky="'+esc(o.id)+'" data-key="'+o.key+'" data-mode="'+(o.mode||'')+'" data-turn="'+(o.turn||'')+'"'+(o.attr||'')+' aria-label="'+esc(o.label)+'"><canvas data-stars aria-hidden="true"></canvas>'+
  '<div class="rm-h"><h3>'+esc(o.title)+'</h3><span class="rm-c">'+esc(o.count||'')+'</span>'+(o.chip||'')+'</div>'+
  '<p class="rm-now"><b>'+esc(o.nodes[cur]?.t||'')+'</b></p><p class="sk-live" aria-live="polite">'+esc(o.live||'')+'</p>'+
  '<div class="sk-stage" style="--n:'+n+'"><div class="sk-sky">'+routeLines(o.key,pts)+'<span class="sk-head" aria-hidden="true"></span></div><ol>'+
  o.nodes.map((s,i)=>'<li class="'+s.state+(s.goal?' goal':'')+'" style="--x:'+(pts[i].x/10).toFixed(2)+'%;--y:'+pts[i].y.toFixed(1)+'px"'+(i===cur?' aria-current="step"':'')+'><i aria-hidden="true">'+(s.state==='done'||s.goal?STAR:fa(i+1))+'</i><div>'+(s.act&&s.state!=='done'?'<button type="button" class="rm-go"'+s.act+'>'+esc(s.t)+'</button>':'<b>'+esc(s.t)+'</b>')+'<small>'+esc(s.note||'')+'</small></div></li>').join('')+'</ol></div>'+
  '<button type="button" class="rm-more" data-a="rmtoggle" aria-expanded="false">دیدن همه گام‌ها</button></nav>';
}
const SKY_AT={}; // last drawn head per route, for this visit
function skyHead(nav,seg,f,arrived){
 const path=nav.querySelector('.sk-lit path'),lit=nav.querySelector('.sk-lit'),head=nav.querySelector('.sk-head'),pts=routePts(nav.dataset.key,nav._n||nav.querySelectorAll('li').length);
 if(!path||!path.getTotalLength)return;
 const last=pts.length-1,total=path.getTotalLength(),find=x=>{let a=0,b=total;for(let i=0;i<22;i++){const m=(a+b)/2;if(path.getPointAtLength(m).x>x)a=m;else b=m}return (a+b)/2};
 const from=find(pts[Math.min(seg,last)].x),to=find(pts[Math.min(seg+1,last)].x),pt=path.getPointAtLength(from+(to-from)*f);
 const put=p=>{lit.style.clipPath='inset(-30px -30px -30px '+(p.x/10).toFixed(2)+'%)';head.style.left=(p.x/10).toFixed(2)+'%';head.style.top=p.y.toFixed(1)+'%'};
 const id=nav.dataset.sky,old=SKY_AT[id],now={x:pt.x,y:pt.y,seg};
 if(nav._sky){put(now)}
 else{nav.classList.add('still');put(old||now);nav._sky=1;
  if(old&&(old.x!==now.x)){nav.getBoundingClientRect();requestAnimationFrame(()=>{nav.classList.remove('still');put(now);if(arrived&&old.seg<seg){nav.classList.add('arrive');sfx('step-complete',.3)}})}
  else requestAnimationFrame(()=>nav.classList.remove('still'))}
 nav.querySelectorAll('.sk-sub').forEach(s=>{if(s.style.left)return;const q=path.getPointAtLength(from+(to-from)*(+s.dataset.f));s.style.left=(q.x/10).toFixed(2)+'%';s.style.top=q.y.toFixed(1)+'%'});
 SKY_AT[id]=now;
}
/* Position on the way to the next star. It stops short of it: only submitting reaches the star. */
function legF(ok,n){return ok&&n?.2+.6*ok/n:0}
/* Required answers per section of a form. The company-info form counts only the page that is open. */
function formState(box){
 const v=readF(box),filled=d=>{const x=v[d.dataset.fk];if(d.dataset.ty==='tb'&&Array.isArray(x)){const need=(d.querySelector('table')?.dataset.requiredCells||'').split(',').filter(Boolean),rows=x.filter(r=>Array.isArray(r)&&r.some(Boolean));return rows.length>0&&rows.every(r=>need.every(i=>r[i]))}return Array.isArray(x)?x.some(r=>Array.isArray(r)?r.some(Boolean):!!r):!!x};
 const part=list=>({ok:list.filter(filled).length,n:list.length});
 const need=[...box.querySelectorAll('.fld[data-req="1"]')].filter(d=>!d.hidden);
 const secs=[...box.querySelectorAll('fieldset[data-sec]')].map(fs=>({i:+fs.dataset.sec,...part(need.filter(d=>fs.contains(d)))}));
 const paged=box.closest('.s2pages'),later=paged&&paged.classList.contains('later'),open=paged?secs.filter(s=>(s.i>=S2_INITIAL)===later):secs;
 return {...(paged?{ok:open.reduce((n,s)=>n+s.ok,0),n:open.reduce((n,s)=>n+s.n,0)}:part(need)),secs,open};
}
function secName(box,i){const a=box.querySelector('.sec-nav a[data-sec="'+i+'"]');return a?a.textContent.trim():''}
/* Called from prog() on every change of a form. */
function skyForm(box,st){
 const before=box._done;box._done=new Set(st.secs.filter(s=>s.n&&s.ok===s.n).map(s=>s.i));
 const fresh=before?[...box._done].filter(i=>!before.has(i)):[];
 const nav=box.querySelector('.sec-nav');
 if(nav){st.secs.forEach(s=>{const a=nav.querySelector('a[data-sec="'+s.i+'"]');if(!a)return;a.classList.toggle('todo',s.n>0&&s.ok<s.n);a.classList.toggle('full',s.n>0&&s.ok===s.n);if(fresh.includes(s.i)){a.classList.remove('pop');void a.offsetWidth;a.classList.add('pop')}})}
 const bar=box.querySelector('.fp .bar2'),marks=st.open.filter(s=>s.n);
 if(bar){let sum=0;const html=marks.length>1?marks.map(s=>{sum+=s.n;return '<span class="fp-s" data-i="'+s.i+'" style="inset-inline-start:'+(sum/st.n*100).toFixed(1)+'%"></span>'}).join(''):'';if(bar._m!==html){bar._m=html;bar.querySelectorAll('.fp-s').forEach(x=>x.remove());bar.insertAdjacentHTML('beforeend',html)}bar.querySelectorAll('.fp-s').forEach(x=>x.classList.toggle('on',box._done.has(+x.dataset.i)))}
 if(fresh.length)sfx('date-pick',.35);
 document.querySelectorAll('.sky[data-mode]').forEach(sky=>{
  const live=sky.querySelector('.sk-live'),note=fresh.length&&secName(box,fresh[0])?'. بخش «'+secName(box,fresh[0])+'» کامل شد.':'';
  if(sky.dataset.mode==='form'&&box.closest('.act')){
   const seg=[...sky.querySelectorAll('li')].findIndex(li=>li.classList.contains('cur'));if(seg<0)return;
   const stage=sky.querySelector('.sk-sky'),many=st.secs.filter(s=>s.n);
   if(many.length>1&&!stage.querySelector('.sk-sub'))many.forEach((s,k)=>stage.insertAdjacentHTML('beforeend','<span class="sk-sub" data-i="'+s.i+'" data-f="'+(.2+.6*(k+.5)/many.length).toFixed(3)+'"></span>'));
   stage.querySelectorAll('.sk-sub').forEach(x=>x.classList.toggle('on',box._done.has(+x.dataset.i)));
   skyHead(sky,seg,legF(st.ok,st.n),true);
   const next=sky.querySelectorAll('li')[seg+1]?.querySelector('b,button')?.textContent||'گام بعد';
   const text=st.ok<st.n?fa(st.n-st.ok)+' مورد لازم تا «'+next+'»'+note:'همه موارد لازم پر شد. فرم آماده ارسال است.';
   if(live.textContent!==text)live.textContent=text;
  }
  if(sky.dataset.mode==='secs'&&!box.closest('.act')){
   const a=+sky.dataset.from,b=+sky.dataset.upto,list=st.secs.filter(s=>s.i>=a&&s.i<b),full=s=>!s.n||s.ok===s.n,lis=[...sky.querySelectorAll('li')];
   let first=list.findIndex(s=>!full(s));const all=first<0;if(all)first=list.length;
   list.forEach((s,k)=>{const li=lis[k];if(!li)return;const state=full(s)?'done':k===first?'cur':'next';if(!li.classList.contains(state)){li.classList.remove('done','cur','next');li.classList.add(state);li.querySelector('i').innerHTML=state==='done'?STAR:fa(k+1)}
    if(before&&fresh.includes(s.i)){li.classList.add('lit')}
    const sm=li.querySelector('small'),tx=full(s)?'کامل':fa(s.ok)+' از '+fa(s.n);if(sm.textContent!==tx)sm.textContent=tx});
   const nm=sky.querySelector('.rm-now b'),nt=lis[first]?.querySelector('b,button')?.textContent||'';if(nm&&nm.textContent!==nt)nm.textContent=nt;
   lis.at(-1).classList.toggle('done',all);lis.at(-1).classList.toggle('next',!all);
   const s=list[first];skyHead(sky,first,s?legF(s.ok,s.n):0,false);
   const left=list.reduce((x,y)=>x+y.n-y.ok,0),text=all?'همه بخش‌ها کامل شد. اطلاعات را ذخیره کنید.':fa(left)+' مورد لازم مانده است'+note;
   if(live.textContent!==text)live.textContent=text;
   sky.querySelector('.rm-c').textContent=fa(list.filter(full).length)+' از '+fa(list.length)+' بخش';
  }
 });
 skyStrip(box,st);
}
/* Small tracker that travels with the person while a long form is open: the same route as the big map,
   the current phase or section, and what is left. It rests while the big map itself is on screen. */
function skyStrip(box,st){
 if(ST()||ME==='admin'||!st.n)return;
 const big=document.querySelector('.sky[data-sky]:not([hidden])'),own=big&&(big.dataset.mode==='secs'?!box.closest('.act'):!!box.closest('.act'));
 const secs=st.open.filter(s=>s.n);let key,states,name,count,seg,f,id;
 if(own){
  const lis=[...big.querySelectorAll('li')];states=lis.map(li=>li.classList.contains('done')?'on':li.classList.contains('cur')?'cur':'');
  seg=states.indexOf('cur');if(seg<0)seg=lis.length-1;
  key=big.dataset.key;id=big.dataset.sky;name=lis[seg].querySelector('b,button').textContent;
  if(big.dataset.mode==='secs'){const s=st.open[seg];count='بخش '+fa(Math.min(seg+1,st.open.length))+' از '+fa(st.open.length);f=s?legF(s.ok,s.n):0}
  else{count='گام '+fa(seg+1)+' از '+fa(lis.length-1);f=legF(st.ok,st.n)}
 }else{
  if(secs.length<3)return;
  const first=secs.findIndex(s=>s.ok<s.n);seg=first<0?secs.length:first;key='reg';id=box.dataset.f;
  states=[...secs.map((s,k)=>s.ok===s.n?'on':k===seg?'cur':''),first<0?'on':''];
  name=first<0?'همه بخش‌ها کامل شد':secName(box,secs[seg].i)||'بخش '+fa(seg+1);count='بخش '+fa(Math.min(seg+1,secs.length))+' از '+fa(secs.length);f=first<0?0:legF(secs[seg].ok,secs[seg].n);
 }
 let el=box.querySelector(':scope>.sk-strip');
 if(!el||el._id!==id||el._n!==states.length){
  el?.remove();const pts=routePts(key,states.length);
  box.insertAdjacentHTML('beforeend','<button type="button" class="sk-strip" data-a="skytop"><span class="sr-only">رفتن به نقشه راه. </span><span class="ss-t"><small></small><b></b></span><span class="ss-r" aria-hidden="true">'+routeLines(key,pts)+pts.map(p=>'<i style="left:'+(p.x/10).toFixed(2)+'%;top:'+p.y.toFixed(1)+'%"></i>').join('')+'<span class="sk-head"></span></span><span class="ss-n"></span><span class="ss-p" aria-hidden="true"></span></button>');
  el=box.querySelector(':scope>.sk-strip');el._id=id;el._n=states.length;el.dataset.key=key;el.dataset.sky='strip:'+id;
  el._big=null;
 }
 if(big&&own&&el._big!==big&&window.IntersectionObserver){el._big=big;{const io=new IntersectionObserver(es=>{if(!el.isConnected)return io.disconnect();if(el._big!==big)return io.disconnect();el.classList.toggle('rest',es.at(-1).isIntersecting)},{threshold:.35});io.observe(big)}
 }
 const put=(sel,t)=>{const e=el.querySelector(sel);if(e.textContent!==t)e.textContent=t};
 put('small',count);put('b',name);put('.ss-n',st.ok<st.n?fa(st.n-st.ok)+' مورد مانده':own&&big.dataset.mode==='form'?'آماده ارسال':'کامل شد');
 el.classList.toggle('full',st.ok===st.n);el.style.setProperty('--p',(st.ok/st.n).toFixed(3));
 el.querySelectorAll('.ss-r>i').forEach((x,i)=>{if(x.className!==states[i])x.className=states[i]});
 skyHead(el,seg,f,false);
}
/* Routes without an open form: place the head on the current star. */
function skyMount(){document.querySelectorAll('.sky[data-sky]').forEach(nav=>{if(nav._sky)return;const lis=[...nav.querySelectorAll('li')];let seg=lis.findIndex(li=>li.classList.contains('cur')||li.classList.contains('stop'));if(seg<0)seg=lis.length-1;skyHead(nav,seg,0,true)})}
