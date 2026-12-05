// Round 7 — 40+ usability: dsheet labels, fa() lists, sec-nav, timeline, stacked staff, confirm, flow groups.
module.exports=async function runRound7(H){
 const {p,A,crash,out,loginUser,adminIn,newCase,jump,ids,res}=H;
 const paths=[];
 const mark=(name,steps,result,issues)=>{paths.push({name,steps,result,issues:issues||''});if(result!=='ok')crash('r7 '+name+': '+(issues||result))};

 await out();await adminIn();

 // --- 1) Datasheet Persian labels + groups + تکمیل نشده ---
 const uid=ids.sub||await p.evaluate(()=>(DB.users.find(u=>u.role==='sub')||{}).id);
 await A('[data-a=atab][data-t=users]');
 await A('[data-a=dsheet][data-u="'+uid+'"]');
 const ds=await p.evaluate(()=>{
  const dts=[...document.querySelectorAll('.dsheet dt')].map(d=>d.textContent.trim());
  const raw=dts.some(t=>/^(co_name|eco_code|nat_id|reg_no)$/.test(t));
  const persian=dts.some(t=>/شناسه|اقتصادی|شرکت|ملی|ثبت/.test(t));
  const groups=[...document.querySelectorAll('h3')].map(h=>h.textContent);
  const miss=!!document.querySelector('.dsheet-miss .miss,.miss');
  return{raw,persian,groups,miss,dts:dts.slice(0,8),v:S.v};
 });
 if(ds.v!=='dsheet')crash('not dsheet');
 if(ds.raw)crash('raw keys still shown '+ds.dts.join('|'));
 if(!ds.persian)crash('no persian labels '+ds.dts.join('|'));
 if(!ds.groups.length)crash('no dsheet groups');
 mark('datasheet labels + groups','Persian labels, grouped by from, miss marker if any','ok',ds.miss?'has miss':'');

 // --- 2) Admin subs fa() digits ---
 await A('[data-a=admin]');
 await A('[data-a=atab][data-t=subs]');
 const subs=await p.evaluate(()=>{
  const em=[...document.querySelectorAll('.list .row em')].map(e=>e.textContent).join(' | ');
  const latin=/\b1001\b|\b1234\b|\b1002\b/.test(em);
  const persian=/۱۰۰۱|۱۲۳۴|۱۰۰۲|۱۰۰۳/.test(em);
  return{em:em.slice(0,120),latin,persian};
 });
 if(subs.latin)crash('latin digits in subs UI '+subs.em);
 if(!subs.persian)crash('no fa digits in subs '+subs.em);
 mark('admin subs fa()','codes/passwords shown with Persian digits','ok');

 // --- 3) sec-nav on long form (≥3 sections) ---
 await out();await loginUser(await p.evaluate(id=>{const u=DB.users.find(x=>x.id===id);return u.user},uid));
 // open s2 or a long case form — use tax tx3 or foresight; jump need n1 is short; use inv or regs2 via evaluate formHTML
 const sec=await p.evaluate(()=>{
  const html=formHTML('regs2',{},null,{});
  const box=document.createElement('div');box.innerHTML=html;document.body.appendChild(box);
  const nav=box.querySelector('.sec-nav');
  const links=nav?[...nav.querySelectorAll('a')].map(a=>({t:a.textContent,todo:a.classList.contains('todo'),on:a.classList.contains('on')})):null;
  const lab=nav&&(nav.querySelector('.sec-lab')||{}).textContent;
  const n=box.querySelectorAll('fieldset[id^="sec-"]').length;
  box.remove();
  return{has:!!nav,n,lab,links};
 });
 if(!sec.has||sec.n<3)crash('sec-nav missing '+JSON.stringify(sec));
 if(!/بخش/.test(sec.lab||''))crash('sec-lab '+sec.lab);
 if(!sec.links.some(l=>l.on))crash('no on link');
 if(!sec.links.some(l=>l.todo))crash('expected todo on empty regs2');
 mark('sec-nav long form','regs2 ≥3 sections, lab, on + todo','ok');

 // live on case with fo_epc / tx3
 const tax=await newCase(uid,'tax');
 await jump(tax,'t14');
 await p.evaluate(c=>go('case',{c}),tax);
 const liveSec=await p.evaluate(()=>({nav:!!document.querySelector('.act .sec-nav'),lab:(document.querySelector('.sec-lab')||{}).textContent,n:document.querySelectorAll('.act fieldset[id^="sec-"]').length}));
 if(!liveSec.nav||liveSec.n<3)crash('live sec-nav '+JSON.stringify(liveSec));
 mark('sec-nav on case form','tx3 shows بخش‌ها bar','ok');

 // --- 4) Timeline collapse ---
 const fb=await newCase(uid,'fb');
 await jump(fb,'m1d');
 // mark earlier steps visited
 await p.evaluate(c=>{const cs=DB.cases.find(x=>x.id===c);cs.vis=['f0','m1a','m1b','m1c','m1d'];cs.log=[{s:'f0',who:'u',txt:'x',at:'t'},{s:'m1a',who:'u',txt:'x',at:'t'}];save()},fb);
 await p.evaluate(c=>go('case',{c}),fb);
 const tl=await p.evaluate(()=>{
  const done=document.querySelector('.tl-done summary');
  const live=[...document.querySelectorAll('.tl-live li')].map(li=>li.className);
  const open=document.querySelector('.tl-done[open]');
  return{sum:done&&done.textContent,live,collapsed:!open};
 });
 if(!tl.sum||!/مراحل انجام‌شده/.test(tl.sum))crash('tl done summary '+tl.sum);
 if(!tl.collapsed)crash('tl-done should start collapsed for user');
 if(!tl.live.some(c=>c.includes('cur')))crash('no current in live');
 // admin keeps done open so staff results stay readable
 await out();await adminIn();
 await p.evaluate(c=>go('acase',{c}),fb);
 const tlA=await p.evaluate(()=>!!document.querySelector('.tl-done[open]'));
 if(!tlA)crash('admin tl-done should be open');
 mark('timeline collapse','user collapsed done; admin open for history','ok');

 // --- 5) Staff / supervisor data-label ---
 await out();await adminIn();
 await A('[data-a=atab][data-t=staff]');
 const staff=await p.evaluate(()=>{
  const tds=[...document.querySelectorAll('.staff td[data-label]')];
  return{n:tds.length,labels:[...new Set(tds.map(t=>t.dataset.label))]};
 });
 if(staff.n<3||!staff.labels.includes('نام'))crash('staff data-label '+JSON.stringify(staff));
 mark('staff table data-label','td data-label for phone cards','ok');

 await out();
 const hasSup=await p.evaluate(()=>DB.staff.some(s=>s.user==='sup1'));
 if(hasSup){
  await loginUser('sup1','staff123');
  const sup=await p.evaluate(()=>{
   const tds=[...document.querySelectorAll('.staff td[data-label]')];
   return{n:tds.length,labels:[...new Set(tds.map(t=>t.dataset.label))],v:S.v};
  });
  if(sup.v!=='sup'||sup.n<3)crash('sup data-label '+JSON.stringify(sup));
  mark('supervisor table data-label','stacked-ready labels','ok');
  await out();await adminIn();
 }else mark('supervisor table data-label','skipped (no sup1)','ok','no sup1');

 // --- 6) Confirm toast after submit ---
 await out();await loginUser(await p.evaluate(id=>DB.users.find(x=>x.id===id).user,uid));
 const need=await newCase(uid,'need');
 await jump(need,'n1');
 await p.evaluate(c=>go('case',{c}),need);
 await A('.act [data-a=fill]');
 await A('[data-a=ufrm]');
 const conf=await p.evaluate(()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | '));
 if(!/ذخیره شد/.test(conf))crash('no confirm toast '+conf);
 if(!/نواکو|گام|بررسی|متخصص/.test(conf))crash('no next hint '+conf);
 mark('submit confirmation','ذخیره شد + next sentence','ok');

 // --- 7) Process map grouped collapsed ---
 await out();
 await p.evaluate(()=>go('home'));
 await A('[data-a=flow]');
 const flow=await p.evaluate(()=>{
  const gs=[...document.querySelectorAll('.flow-g')];
  const open=gs.filter(g=>g.classList.contains('on')).length;
  const bodies=gs.map(g=>getComputedStyle(g.querySelector('.flow-body')).display);
  return{n:gs.length,open,hidden:bodies.filter(d=>d==='none').length,sums:gs.slice(0,3).map(g=>(g.querySelector('.flow-sum')||{}).textContent)};
 });
 if(flow.n<3)crash('flow groups '+flow.n);
 if(flow.open!==0)crash('flow should start collapsed '+flow.open);
 if(flow.hidden<3)crash('flow bodies visible '+JSON.stringify(flow));
 await A('.flow-g .flow-sum');
 const opened=await p.evaluate(()=>document.querySelector('.flow-g.on')!=null);
 if(!opened)crash('flowtog failed');
 mark('process map groups','collapsed by default, toggle opens','ok');

 // print CSS presence (shell.html — Agent 3 round 4)
 const printOk=await p.evaluate(()=>{
  const css=[...document.styleSheets].map(ss=>{try{return[...ss.cssRules||[]].map(r=>r.cssText).join('\n')}catch(e){return''}}).join('\n');
  return /@media\s+print/i.test(css)&&/\.flow-body/.test(css)&&/display:\s*block/i.test(css);
 });
 if(!printOk)crash('print expand CSS missing from shell');
 mark('process map print CSS','print forces bodies open','ok');

 await p.evaluate(()=>go('home'));
 if(await p.$('[data-a=out]'))await out();
 await adminIn();
 await out(); // leave logged out for following e2e adminIn
 res.r7={paths,count:paths.length};
 return paths;
};
