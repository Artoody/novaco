// Round 8 — nextHint uses step.nx; drop #np-r7 injection; phone chrome from shell.html
module.exports=async function runRound8(H){
 const {p,A,crash,out,loginUser,adminIn,newCase,jump,ids,res}=H;
 const paths=[];
 const mark=(name,steps,result,issues)=>{paths.push({name,steps,result,issues:issues||''});if(result!=='ok')crash('r8 '+name+': '+(issues||result))};

 // --- injection gone ---
 const inj=await p.evaluate(()=>({r3:!!document.getElementById('np-r3'),r7:!!document.getElementById('np-r7')}));
 if(inj.r3||inj.r7)crash('injected styles still present '+JSON.stringify(inj));
 mark('no #np-r3/#np-r7','shell owns chrome CSS','ok');

 // --- nextHint unit + live submit ---
 const unit=await p.evaluate(()=>{
  const withNx=nextHint(null,{id:'t',a:'u',k:'form',t:'x',nx:'جمله آزمایشی اختصاصی nx'});
  const noNxN=nextHint(null,{id:'t',a:'n',k:'do',t:'اقدام'});
  const noNxU=nextHint(null,{id:'t',a:'u',k:'form',t:'فرم تست'});
  const end=nextHint(null,{id:'xok',a:'-',k:'end',t:'پایان'});
  return{withNx,noNxN,noNxU,end};
 });
 if(unit.withNx!=='جمله آزمایشی اختصاصی nx')crash('nx prefer '+unit.withNx);
 if(unit.noNxN!=='درخواست شما برای بررسی نزد کارشناس نواکو است.')crash('fallback n '+unit.noNxN);
 if(!/گام بعدی با شماست/.test(unit.noNxU))crash('fallback u '+unit.noNxU);
 if(!/پایان/.test(unit.end))crash('fallback end '+unit.end);
 mark('nextHint unit','nx wins; actor fallbacks without nx','ok');

 await out();await adminIn();
 const uid=ids.sub||await p.evaluate(()=>(DB.users.find(u=>u.role==='sub')||{}).id);
 const user=await p.evaluate(id=>DB.users.find(u=>u.id===id).user,uid);

 // live: need.n1 has nx from Agent 1
 const nxExpected=await p.evaluate(()=>{const s=SV.need.st.find(x=>x.id==='n1');return s&&s.nx});
 if(!nxExpected)crash('need.n1 missing nx');
 const cid=await newCase(uid,'need');
 await jump(cid,'n1');
 await out();await loginUser(user);
 await p.evaluate(c=>go('case',{c}),cid);
 await A('.act [data-a=fill]');
 await A('[data-a=ufrm]');
 const toastNx=await p.evaluate(()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | '));
 if(!toastNx.includes('ذخیره شد')||!toastNx.includes(nxExpected))crash('live nx toast '+toastNx+' expected '+nxExpected);
 mark('submit shows step.nx','need.n1 → toast includes nx','ok');

 // live without nx: strip nx on a fresh form step, expect fallback
 const cid2=await newCase(uid,'need');
 await jump(cid2,'n1');
 await p.evaluate(()=>{const s=SV.need.st.find(x=>x.id==='n1');s._nxKeep=s.nx;delete s.nx});
 await p.evaluate(c=>go('case',{c}),cid2);
 await A('.act [data-a=fill]');
 await A('[data-a=ufrm]');
 const toastFb=await p.evaluate(()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | '));
 await p.evaluate(()=>{const s=SV.need.st.find(x=>x.id==='n1');if(s._nxKeep){s.nx=s._nxKeep;delete s._nxKeep}});
 if(!toastFb.includes('ذخیره شد'))crash('fallback toast missing save '+toastFb);
 if(toastFb.includes(nxExpected))crash('fallback still showed nx '+toastFb);
 if(!/بررسی نزد کارشناس نواکو|گام بعدی/.test(toastFb))crash('fallback sentence missing '+toastFb);
 mark('submit without nx','fallback actor sentence','ok');

 // --- phone 390: shell chrome ---
 await p.setViewportSize({width:390,height:800});
 await out();await loginUser(user);
 const phone=await p.evaluate(()=>{
  const mini=document.querySelector('.who-mini');
  const cs=mini&&getComputedStyle(mini);
  return{v:S.v,mini:!!mini,miniDisplay:cs&&cs.display,ox:document.documentElement.scrollWidth-document.documentElement.clientWidth};
 });
 if(phone.v!=='dash'||!phone.mini||phone.miniDisplay==='none'||phone.ox>8)crash('phone who-mini '+JSON.stringify(phone));

 // sec-nav on long form
 const tax=await newCase(uid,'tax');
 await jump(tax,'t14');
 await p.evaluate(c=>go('case',{c}),tax);
 const sec=await p.evaluate(()=>{
  const nav=document.querySelector('nav.sec-nav');
  const a=nav&&nav.querySelector('a');
  const cs=nav&&getComputedStyle(nav);
  return{has:!!nav,sticky:cs&&cs.position,aH:a&&a.getBoundingClientRect().height,ox:document.documentElement.scrollWidth-document.documentElement.clientWidth};
 });
 if(!sec.has||sec.sticky!=='sticky'||(sec.aH||0)<40||sec.ox>12)crash('phone sec-nav '+JSON.stringify(sec));

 // chip if inv case available — synthesize
 await p.evaluate(()=>{
  const c={id:'cchip',uid:U().id,svc:'inv',cur:'i1x',vis:['i1','i1x'],d:{i1x:{invx_status:'در حال بررسی اولیه'}},log:[],meet:{},xs:{},team:[],thread:{},at:'x'};
  DB.cases.push(c);S={v:'case',c:c.id};render();
 });
 const chip=await p.evaluate(()=>{
  const el=document.querySelector('.chip');
  const cs=el&&getComputedStyle(el);
  return{has:!!el,display:cs&&cs.display,fs:cs&&parseFloat(cs.fontSize)};
 });
 if(!chip.has||chip.display==='none'||chip.fs<14)crash('phone chip '+JSON.stringify(chip));

 // sel-full under a select
 const sel=await p.evaluate(()=>{
  const html=formHTML('regs2',{legal_type:'سهامی خاص'},null,{});
  const box=document.createElement('div');box.id='r8-sel';box.innerHTML=html;document.body.appendChild(box);
  bindSelFull(box);
  const sm=box.querySelector('.sel-full');
  const cs=sm&&getComputedStyle(sm);
  const out={has:!!sm,display:cs&&cs.display,fs:cs&&parseFloat(cs.fontSize)};
  box.remove();
  return out;
 });
 if(!sel.has||sel.display==='none'||sel.fs<15)crash('phone sel-full '+JSON.stringify(sel));

 // flow-g collapsed
 await p.evaluate(()=>go('flow'));
 const flow=await p.evaluate(()=>{
  const g=document.querySelector('.flow-g');
  const body=g&&g.querySelector('.flow-body');
  const cs=body&&getComputedStyle(body);
  return{has:!!g,hidden:cs&&cs.display==='none',ox:document.documentElement.scrollWidth-document.documentElement.clientWidth};
 });
 if(!flow.has||!flow.hidden||flow.ox>12)crash('phone flow-g '+JSON.stringify(flow));

 // tl-done
 const fb=await newCase(uid,'fb');
 await jump(fb,'m1d');
 await p.evaluate(c=>{const cs=DB.cases.find(x=>x.id===c);cs.vis=['f0','m1a','m1b','m1c','m1d'];save()},fb);
 await out();await loginUser(user);
 await p.evaluate(c=>go('case',{c}),fb);
 const tl=await p.evaluate(()=>{
  const d=document.querySelector('details.tl-done');
  const sum=d&&d.querySelector('summary');
  return{has:!!d,open:!!(d&&d.open),sumH:sum&&sum.getBoundingClientRect().height,ox:document.documentElement.scrollWidth-document.documentElement.clientWidth};
 });
 if(!tl.has||tl.open||(tl.sumH||0)<40||tl.ox>12)crash('phone tl-done '+JSON.stringify(tl));
 mark('phone 390 chrome','who-mini chip sel-full sec-nav flow-g tl-done','ok');

 await p.setViewportSize({width:1280,height:900});
 await out();
 res.r8={paths,count:paths.length};
 return paths;
};
