// Round 5 — full end-to-end walks (roles, services, reload, permissions, phone).
// Called from e2e.js with shared helpers. // TEST-ONLY shortcuts stay as documented in the report.
module.exports=async function runRound5(H){
 const {p,A,crash,out,loginUser,adminIn,newCase,drive,jump,otp,s2save,ids,res}=H;
 const paths=[];
 const mark=(name,steps,result,issues)=>{paths.push({name,steps,result,issues:issues||''});if(result!=='ok')crash('r5 '+name+': '+(issues||result))};

 async function reloadOk(label,fn){
  const before=await fn();
  await p.reload();
  const after=await fn();
  if(JSON.stringify(before)!==JSON.stringify(after))crash(label+' persist '+JSON.stringify({before,after}));
  return after;
 }

 // --- 1) Hand-typed subsidiary registration (1002) + sample mix ---
 await out();
 await A('[data-r=sub]');
 await p.fill('#sq','شرکت تابعه نمونه ۲ (فولاد)');
 await p.fill('#sc','1002');await p.fill('#sp','1234');
 await A('[data-a=sublogin]');
 await A('[data-a=fill]');
 await p.fill('[data-k=user]','sub2');
 await p.fill('[data-k=rd_name]','مدیر تحقیق فولاد'); // hand
 await p.fill('[data-k=liaison_name]','رابط فولاد'); // hand
 await A('[data-a=regsend]');
 await otp(false);
 await A('[data-a=fill]');
 await p.fill('[data-k=capital]','9876543'); // hand money
 await p.evaluate(()=>{document.querySelectorAll('[data-k=reg_city],[data-k=hq_city]').forEach(s=>{if(s&&s.options.length>1&&!s.value)s.selectedIndex=1})});
 await A('[data-a=s2save]');
 if(await p.evaluate(()=>S.v)==='s2gate')crash('sub2 s2');
 ids.sub2=await p.evaluate(()=>U().id);
 const handCap=await p.evaluate(id=>String(((DB.users.find(u=>u.id===id).repo||{}).capital||{}).v||'').replace(/,/g,''),ids.sub2);
 if(!handCap.includes('9876543'))crash('hand capital '+handCap);
 await reloadOk('sub2-user',()=>p.evaluate(id=>{const u=DB.users.find(x=>x.id===id);return{user:u.user,name:u.name,s2:u.s2,pts:u.pts}},ids.sub2));
 mark('sub2 hand+sample registration','sub login → regc hand names → OTP → regs2 hand capital → dash','ok');
 await out();

 // --- 2) CEO + manager + expert staff permissions ---
 await adminIn();
 await A('[data-a=atab][data-t=staff]');
 await p.fill('#sfname','مدیرعامل اهداف');await p.fill('#sfuser','ceo1');await p.fill('#sfpw','staff123');
 await p.selectOption('#sfkind','ceo');
 await A('[data-a=staffadd]');
 await p.fill('#sfname','مدیر اعتبار');await p.fill('#sfuser','mgr1');await p.fill('#sfpw','staff123');
 await p.selectOption('#sfkind','unit');
 await p.selectOption('[data-svc=tax]','manager');
 await A('[data-a=staffadd]');
 await p.fill('#sfname','کارشناس اعتبار');await p.fill('#sfuser','expTax');await p.fill('#sfpw','staff123');
 await p.selectOption('#sfkind','unit');
 await p.selectOption('[data-svc=tax]','expert');
 await A('[data-a=staffadd]');
 await out();

 await loginUser('ceo1','staff123');
 const ceoPerm=await p.evaluate(()=>({see:canSee('tax')&&canSee('inv')&&canSee('need'),edit:canEdit('tax')||canEdit('inv'),kind:ST().kind}));
 if(!ceoPerm.see||ceoPerm.edit||ceoPerm.kind!=='ceo')crash('ceo perm '+JSON.stringify(ceoPerm));
 mark('CEO staff','login → canSee all, cannot edit','ok');
 await out();

 await loginUser('mgr1','staff123');
 const mgrPerm=await p.evaluate(()=>({seeTax:canSee('tax'),editTax:canEdit('tax'),seeNeed:canSee('need'),guard:(()=>{const t=[];const old=toast;toast=m=>t.push(m);guard('tax');toast=old;return t.join('|')})()}));
 if(!mgrPerm.seeTax||mgrPerm.editTax||mgrPerm.seeNeed||!mgrPerm.guard.includes('فقط مشاهده'))crash('mgr perm '+JSON.stringify(mgrPerm));
 mark('manager staff (tax)','see tax only, guard blocks edit','ok');
 await out();

 await loginUser('expTax','staff123');
 const expPerm=await p.evaluate(()=>({see:canSee('tax'),edit:canEdit('tax'),seeFb:canSee('fb')}));
 if(!expPerm.see||!expPerm.edit||expPerm.seeFb)crash('expert tax perm '+JSON.stringify(expPerm));
 mark('expert staff (tax)','edit tax, no other services','ok');
 await out();

 // --- 3) Role ACCESS: nkb no calls; fac only call; kb no kbp ---
 await loginUser('nkb1');
 const nkbA=await p.evaluate(()=>({calls:!!document.querySelector('[data-a=calls]'),kbp:!!document.querySelector('[data-a=start][data-s=kbp]'),fb:!!document.querySelector('[data-a=start][data-s=fb]'),access:ACCESS.nkb.slice()}));
 if(nkbA.calls||nkbA.fb||!nkbA.kbp||nkbA.access.includes('call'))crash('nkb access '+JSON.stringify(nkbA));
 mark('nkb ACCESS','no calls/fb; has kbp','ok');
 await out();
 await loginUser('fac1');
 const facA=await p.evaluate(()=>({tax:!!document.querySelector('[data-a=start][data-s=tax]'),calls:!!document.querySelector('[data-a=calls]'),access:ACCESS.fac.slice()}));
 if(facA.tax||!facA.calls||facA.access.join()!=='call')crash('fac access '+JSON.stringify(facA));
 mark('faculty ACCESS','calls only','ok');
 await out();
 await loginUser('kb1');
 const kbA=await p.evaluate(()=>({kbp:!!document.querySelector('[data-a=start][data-s=kbp]'),call:!!document.querySelector('[data-a=calls]'),plans:!!document.querySelector('[data-a=start][data-s=plans]')}));
 if(kbA.kbp||!kbA.call||!kbA.plans)crash('kb access '+JSON.stringify(kbA));
 mark('kb ACCESS','calls+plans, no kbp','ok');
 await out();

 // --- 4) Service branches (foresight / first-batch / tax reject loop) ---
 await adminIn();
 const foreProd=await newCase(ids.sub,'fore');
 const fpEnd=await drive(foreProd,{choose:{o0:1}});
 if(fpEnd!=='xok')crash('fore-prod '+fpEnd);
 mark('foresight production branch','o0→o_prod → xok','ok');

 const foreInv=await newCase(ids.sub,'fore');
 const fiEnd=await drive(foreInv,{choose:{o0:2}});
 if(fiEnd!=='xok')crash('fore-inv '+fiEnd);
 mark('foresight investment branch','o0→o_inv → xok','ok');

 const fbM2=await newCase(ids.kb,'fb');
 const m2End=await drive(fbM2,{choose:{f0:1}});
 if(m2End!=='xok')crash('fb-m2 '+m2End);
 mark('first-batch M2 (contractor)','f0 option1 → xok','ok');

 const fbM3=await newCase(ids.kb,'fb');
 const m3End=await drive(fbM3,{choose:{f0:2}});
 if(m3End!=='xok')crash('fb-m3 '+m3End);
 mark('first-batch M3 (both known)','f0 option2 → xok','ok');

 const fbM4=await newCase(ids.sub,'fb');
 const m4End=await drive(fbM4,{choose:{f0:0,m1b:1}});
 if(m4End!=='xok')crash('fb-m4 '+m4End);
 mark('first-batch M4 (not first-batch)','f0 client + m1b reject → M4 → xok','ok');

 // tax: rejection loop on commitment letter
 const taxRej=await newCase(ids.sub,'tax');
 await jump(taxRej,'t6b');
 await p.evaluate(c=>go('acase',{c}),taxRej);
 await A('[data-a=adec][data-i="1"]'); // رد
 let cur=await p.evaluate(cid=>DB.cases.find(x=>x.id===cid).cur,taxRej);
 if(cur!=='t6rej')crash('tax rej step '+cur);
 await A('.act [data-a=fill]');await A('[data-a=afrm]');
 cur=await p.evaluate(cid=>DB.cases.find(x=>x.id===cid).cur,taxRej);
 if(cur!=='t6')crash('tax rej back '+cur);
 mark('tax commitment reject loop','t6b رد → t6rej → t6','ok');

 // kbp chat already covered by happy path; re-check chat classes on a short jump
 const chatC=await newCase(ids.sub,'kbp');
 await jump(chatC,'k9');
 await p.evaluate(c=>go('acase',{c}),chatC);
 await H.asUser(chatC,async()=>{await p.fill('#chatt','سند اصلاحی');await A('[data-a=chatsend]')});
 await p.fill('#chatt','دریافت شد');await A('[data-a=chatsend]');
 if((await p.$$eval('.msg.u,.msg.n',ns=>ns.length))<2)crash('chat loop msgs');
 await A('[data-a=adec][data-i="0"]');
 mark('kbp chat ticket loop','k9 user+novaco messages → end option','ok');

 // --- 5) Reload persistence after multi-service state ---
 const snap=await p.evaluate(()=>({
  users:DB.users.length,experts:DB.experts.filter(x=>x.ok).length,cases:DB.cases.length,plans:DB.plans.length,calls:DB.calls.length,
  pts:(DB.users.find(u=>u.user==='sub1')||{}).pts|0,blobs:Object.keys(DB.blobs||{}).length
 }));
 await p.reload();
 const snap2=await p.evaluate(()=>({
  users:DB.users.length,experts:DB.experts.filter(x=>x.ok).length,cases:DB.cases.length,plans:DB.plans.length,calls:DB.calls.length,
  pts:(DB.users.find(u=>u.user==='sub1')||{}).pts|0,blobs:Object.keys(DB.blobs||{}).length
 }));
 if(JSON.stringify(snap)!==JSON.stringify(snap2))crash('global persist '+JSON.stringify({snap,snap2}));
 mark('localStorage persist after reload','users/experts/cases/plans/calls/points/blobs','ok');

 // widget values kept on case after reload
 const wCid=await newCase(ids.sub,'need');
 await jump(wCid,'n1');
 await out();await loginUser('sub1');
 await p.evaluate(c=>go('case',{c}),wCid);
 await A('.act [data-a=fill]');
 await p.evaluate(()=>{
  const md=document.querySelector('[data-cal]');if(md)md.value='۱۴۰۵/۰۷/۱۵';
  document.querySelectorAll('.tr input').forEach((s,n)=>{s.value=n?'09:30':'08:30'});
  const money=document.querySelector('.money');if(money){money.value='1,000,000';money.dispatchEvent(new Event('input',{bubbles:true}))}
 });
 await A('[data-a=ufrm]');
 const saved=await p.evaluate(cid=>{const d=(DB.cases.find(c=>c.id===cid).d||{}).n1||{};return d},wCid);
 await p.reload(); // sessionStorage keeps ME; no re-login
 if(!(await p.$('[data-a=out]')))crash('session lost after reload');
 const kept=await p.evaluate(cid=>(DB.cases.find(c=>c.id===cid).d||{}).n1||{},wCid);
 if(JSON.stringify(saved)!==JSON.stringify(kept))crash('widget persist '+JSON.stringify({saved,kept}));
 mark('widget values persist (form n1)','cal/tr/money/sample after reload','ok');
 await out();await adminIn();

 // downloads still present
 const dl=await p.evaluate(()=>Object.keys(DB.blobs||{}).length>0&&document.body.innerHTML.includes('دانلود')||Object.keys(DB.blobs||{}).length>0);
 if(!dl)crash('downloads missing');
 mark('downloads','blobs exist after walks','ok');

 // --- 6) Phone viewport: registration-ish + one service ---
 await p.setViewportSize({width:390,height:800});
 await out();await loginUser('sub2');
 const phoneDash=await p.evaluate(()=>{
  const m=document.querySelector('.who-mini');
  return {v:S.v,mini:!!document.querySelector('header .account-menu summary')?.textContent.trim(),ox:document.documentElement.scrollWidth-document.documentElement.clientWidth};
 });
 if(phoneDash.v!=='dash'||!phoneDash.mini||phoneDash.ox>8)crash('phone dash '+JSON.stringify(phoneDash));
 const phCid=await newCase(ids.sub2,'fore');
 await p.evaluate(c=>go('case',{c}),phCid);
 await A('[data-a=udec][data-i="0"]');
 await A('.act [data-a=fill]');
 await A('[data-a=ufrm]');
 const phoneForm=await p.evaluate(()=>({v:S.v,cur:DB.cases.find(c=>c.id===S.c).cur,ox:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
 if(phoneForm.ox>8)crash('phone overflow '+phoneForm.ox);
 await out();await adminIn();
 const phEnd=await drive(phCid);
 if(phEnd!=='xok')crash('phone fore '+phEnd);
 await p.setViewportSize({width:1280,height:900});
 mark('phone 390px','dash who-mini + foresight EPC to xok','ok');

 // --- 7) Supervisor still read-only after new cases ---
 await out();await loginUser('sup1','staff123');
 const sup2=await p.evaluate(()=>({ado:!!document.querySelector('[data-a=ado]'),body:document.body.innerText.includes('ناظر اهداف')}));
 if(sup2.ado||!sup2.body)crash('sup after r5 '+JSON.stringify(sup2));
 mark('Ahdaf supervisor','read-only dashboard, no ado','ok');
 await out(); // leave logged out for e2e branch walk adminIn

 res.r5={paths,count:paths.length};
 return paths;
};
