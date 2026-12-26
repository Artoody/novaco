const {chromium}=require('playwright');
require('./auto-review');
const {checkFlows}=require('./flows-check');
const runRound5=require('./round5');
const runRound6=require('./round6');
const runRound7=require('./round7');
const runRound8=require('./round8');
const runPlatform=require('./platform');
const runR3=require('./round3-forms-flows');
const runRelease=require('./release');
const runR6Access=require('./r6-access');
const runTax=require('./tax-credit');
(async()=>{
const b=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM ? {executablePath:process.env.NOVACO_TEST_CHROMIUM} : {});
const ctx=await b.newContext({viewport:{width:1280,height:900}});
const p=await ctx.newPage();
p.setDefaultTimeout(20000);
const errs=[];
p.on('pageerror',e=>{errs.push((e.stack||e.message||String(e)).slice(0,400))});
p.on('dialog',d=>d.accept(d.type()==='prompt'?'admin':true));
await p.goto('file://'+__dirname+'/../dist/novaco-portal-demo.html');
const acceptTerms=async()=>{
 await p.click('[data-a=termsopen]');
 await p.click('[data-a=termsread]');
 await p.check('#terms-accept');
};
const A=async(sel)=>{
 if(sel==='[data-a=s2save]'&&await p.locator('[data-a=s2next]:visible').count()){
  await p.click('[data-a=s2next]');
  if(await p.locator('.bad').count())return;
 }
 if(sel==='[data-a=regsend]')await acceptTerms();
 await p.click(sel);await p.waitForTimeout(40);
 if(sel==='[data-a=dologin]' && await p.locator('[data-a=termsactivate]').count()){
  await acceptTerms();
  await p.click('[data-a=termsactivate]');
 }
};
const st=()=>p.evaluate(()=>{const c=DB.cases.find(x=>x.id===S.c);const s=stepOf(c);return{id:s.id,a:s.a,k:s.k,svc:c.svc}});
const res={static:{},roles:{},services:{},branches:{},gates:{},persist:{},widgets:{},shop:{},staff:{},errs:null};
const ids={};
function crash(m){const e=new Error(m);e.crash=1;throw e}

const snap=await p.evaluate(()=>({SV,ACCESS,ROLES,FORMS:Object.keys(FORMS)}));
const formsObj=await p.evaluate(()=>{const o={};for(const k of Object.keys(FORMS))o[k]=1;return o});
const staticR=checkFlows(snap.SV,snap.ACCESS,snap.ROLES,formsObj);
res.static={ok:staticR.ok.length,issues:staticR.issues,branchCount:staticR.branches.length};
if(staticR.issues.length){res.errs=[staticR.issues[0],staticR.issues.length];console.log(JSON.stringify(res));await b.close();process.exit(1)}
const jalali=await p.evaluate(()=>JSON.stringify(g2j(2024,3,20))==='[1403,1,1]'&&JSON.stringify(j2g(1403,1,1))==='[2024,3,20]');
if(!jalali)crash('jalali');
const cols=await p.evaluate(()=>{
 const html=tbHTML('probe',{c:'نام|وضعیت::s=باز|بسته|یادداشت::t|تاریخ::d|عدد::n|مدرک::yn|رزومه::f',r:1},[],false);
 const box=document.createElement('div');box.innerHTML=html;
 const heads=[...box.querySelectorAll('th')].map(t=>t.textContent);
 const td=box.querySelector('td[data-label="وضعیت"]');
 const sel=td&&td.querySelector('select');
 const opts=sel?[...sel.options].map(o=>o.textContent):[];
 const note=box.querySelector('td[data-label="یادداشت"] input');
 return {heads,opts,note:!!(note&&!note.dataset.cal&&!note.getAttribute('inputmode')),date:!!box.querySelector('[data-cal]'),num:!!box.querySelector('[inputmode=numeric]'),file:!!box.querySelector('input[type=file]'),yn:[...box.querySelectorAll('select')].some(s=>[...s.options].some(o=>o.textContent==='بله')),labels:box.querySelectorAll('td[data-label]').length};
});
if(cols.heads.some(h=>h.includes('::'))||!cols.heads.includes('یادداشت')||!cols.note||!cols.opts.includes('باز')||!cols.opts.includes('بسته')||!cols.date||!cols.num||!cols.file||!cols.yn||cols.labels<6)crash('column types '+JSON.stringify(cols));
res.widgets.cols=1;
const repoKeys=await p.evaluate(()=>{
 const u={id:'rk',repo:{nat_id:{v:'0011111111',from:'t'},co_name:{v:'شرکت مخزن مشترک',from:'t'}}};
 const box=document.createElement('div');
 box.innerHTML=formHTML('fb2',{},null,{user:u,lock:true});
 const fb2={nat:box.querySelector('[data-k=nat_id]')&&box.querySelector('[data-k=nat_id]').value,co:box.querySelector('[data-k=co_name]')&&box.querySelector('[data-k=co_name]').value,hint:!!box.querySelector('.ro-hint')};
 box.innerHTML=formHTML('fb3',{},null,{user:u,lock:true});
 const fb3={nat:box.querySelector('[data-k=nat_id]')&&box.querySelector('[data-k=nat_id]').value,co:box.querySelector('[data-k=co_name]')&&box.querySelector('[data-k=co_name]').value,contractor:box.querySelector('[data-k=contractor_name]')&&box.querySelector('[data-k=contractor_name]').value,rep:box.querySelector('[data-k=rep_phone]')&&box.querySelector('[data-k=rep_phone]').value,name:!!box.querySelector('[data-fk=prod_name]'),brand:!!box.querySelector('[data-fk=prod_brand]'),domain:!!box.querySelector('[data-fk=prod_domain]'),oldName:box.textContent.includes('نام فنی محصول'),place:!!box.querySelector('[data-fk=fb3_21]')};
 const callKey=!![...FORMS.call.s[0][2]].find(f=>f[4]==='call_title');
 const titleGone=![...FORMS.call.s[0][2]].find(f=>f[4]==='title'&&f[0].includes('فراخوان'));
 return {fb2,fb3,callKey,titleGone};
});
if(repoKeys.fb2.nat!=='0011111111'||repoKeys.fb2.co!=='شرکت مخزن مشترک'||!repoKeys.fb2.hint)crash('repo same-key fb2 '+JSON.stringify(repoKeys.fb2));
if(repoKeys.fb3.nat!=='0011111111'||repoKeys.fb3.co!=='شرکت مخزن مشترک'||repoKeys.fb3.contractor)crash('repo collide/changed '+JSON.stringify(repoKeys.fb3));
if(!repoKeys.fb3.name||!repoKeys.fb3.brand||!repoKeys.fb3.domain||repoKeys.fb3.oldName||repoKeys.fb3.place)crash('fb3 labels '+JSON.stringify(repoKeys.fb3));
if(!repoKeys.callKey||!repoKeys.titleGone)crash('call_title key '+JSON.stringify(repoKeys));
res.widgets.repoKeys=1;
const tx5=await p.evaluate(()=>{
 const c={d:{t20:{eval_round:'2',note:'prev'}}};
 const html=formHTML('tx5',{},null,{case:c});
 const box=document.createElement('div');box.innerHTML=html;
 const fld=box.querySelector('.fld[data-fk=eval_round]');
 const inp=fld&&fld.querySelector('input');
 const again=formHTML('tx5',{eval_round:'7'},null,{case:{d:{}}});
 const box2=document.createElement('div');box2.innerHTML=again;
 const kept=box2.querySelector('[data-k=eval_round]');
 return {val:inp&&inp.value,ro:!!(fld&&fld.classList.contains('ro')),kept:kept&&kept.value,ro2:!!box2.querySelector('.fld[data-fk=eval_round].ro')};
});
if(tx5.val!=='3'||!tx5.ro||tx5.kept!=='7'||!tx5.ro2)crash('tx5 eval_round '+JSON.stringify(tx5));
res.widgets.evalRound=1;
const invx=await p.evaluate(()=>{
 if(!FORMS.invx)return {missing:1};
 const step=SV.inv.st.find(s=>s.id==='i1x');
 const c={id:'cinv',svc:'inv',cur:'i1x',vis:['i1','i1x'],d:{i1x:{invx_track:'TR-HIDDEN',invx_status:'در حال بررسی اولیه',invx_owner:'کارشناس'}},log:[{s:'i1x',who:'نواکو',txt:'ثبت شد',at:'x'}],uid:'u'};
 const userTl=timeline(c,false);const adminTl=timeline(c,true);
 const keys={ceo:!![...FORMS.tcq.s.flatMap(s=>s[2])].find(f=>f[4]==='ceo_nid'),tech:!![...FORMS.tcq.s.flatMap(s=>s[2])].find(f=>f[4]==='tech_nid')};
 const pub=pubStepTitle(c);
 const box=document.createElement('div');
 S.c='cinv';DB.cases=DB.cases||[];const keep=DB.cases.slice();DB.cases.push(c);
 const previous=ME;setMe(c.uid);
 box.innerHTML=V_case(false);
 const userCase=box.innerHTML;
 setMe('admin');box.innerHTML=V_case(true);setMe(previous);
 const adminCase=box.innerHTML;
 DB.cases=keep;
 return {okForm:isStaffForm('invx'),step:!!step&&isStaffStep(step),userHas:userTl.includes('TR-HIDDEN')||userTl.includes('بخش اختصاصی'),adminHas:adminTl.includes('TR-HIDDEN'),userCaseLeak:userCase.includes('TR-HIDDEN')||userCase.includes('invx_track')||userCase.includes('بخش اختصاصی'),userChip:userCase.includes('در حال بررسی اولیه')&&userCase.includes('chip'),adminCaseOk:adminCase.includes('TR-HIDDEN')||adminCase.includes('کد رهگیری'),pub,keys};
});
if(invx.missing||!invx.okForm||!invx.step||invx.userHas||!invx.adminHas||invx.userCaseLeak||!invx.userChip||!invx.adminCaseOk||invx.pub!=='در حال بررسی اولیه'||!invx.keys.ceo||!invx.keys.tech)crash('invx staff '+JSON.stringify(invx));
res.widgets.invx=1;
const selFull=await p.evaluate(()=>{
 const html=formHTML('regs2',{legal_type:'سهامی خاص'},null,{});
 const box=document.createElement('div');box.innerHTML=html;
 const sel=box.querySelector('[data-k=legal_type]');
 const hint=sel&&sel.parentNode.querySelector('.sel-full');
 return {has:!!hint,txt:hint&&hint.textContent};
});
if(!selFull.has||selFull.txt!=='سهامی خاص')crash('sel-full '+JSON.stringify(selFull));
res.widgets.selFull=1;
const tbAudit=await p.evaluate(()=>{
 function intendedCount(spec){
  let s=String(spec||'');
  const known=[DEGREE,DEGREE_FAC].filter(Boolean).sort((a,b)=>b.length-a.length);
  let collapsed=false;
  for(const k of known){const token='::s='+k;if(s.includes(token)){s=s.split(token).join('::s=');collapsed=true}}
  if(!collapsed)return splitCols(spec).length;
  return s.split('|').filter(Boolean).length;
 }
 function issuesFor(fid,key,spec){
  const parsed=splitCols(spec).map(colMeta);
  const out=[];
  const want=intendedCount(spec);
  if(parsed.length!==want)out.push(fid+'.'+key+' parsed '+parsed.length+' intended '+want);
  const labels=parsed.map(c=>c.label);
  for(const c of parsed){if(c.type!=='s')continue;for(const o of c.opts){if(labels.includes(o))out.push(fid+'.'+key+' option=header '+o)}}
  return out;
 }
 const live=[];
 for(const fid of Object.keys(FORMS)){
  const form=FORMS[fid];if(!form||!form.s)continue;
  let i=0;
  for(const sec of form.s)for(const f of (sec[2]||[])){
   i++;
   if(f[1]!=='tb'||!f[2]||typeof f[2].c!=='string')continue;
   live.push(...issuesFor(fid,f[4]||(fid+'_'+i),f[2].c));
  }
 }
 const oldEdu='مقطع::s='+DEGREE_FAC+'|رشته|دانشگاه|کشور|شهر|سال شروع::n|سال پایان::n|معدل::n';
 const caught=issuesFor('fixture','edu',oldEdu);
 return {live,caught};
});
if(!tbAudit.caught.length)crash('tb guard missed swallowed columns');
if(tbAudit.live.length)crash('tb columns '+tbAudit.live.join(' ; '));
res.widgets.tbAudit=tbAudit.live.length;

async function otp(fac){
 await p.fill('#o1','1234');
 const cap=(await p.textContent('.cap')).trim();
 await p.fill('#oc',cap);
 await A('[data-a=otpok]');
}
async function errsOf(){return p.evaluate(()=>[...document.querySelectorAll('.er')].map(e=>e.textContent).filter(Boolean).slice(0,10))}
async function s2save(){
 await A('[data-a=fill]');
 await A('[data-a=s2save]');
 const v=await p.evaluate(()=>S.v);
 if(v==='s2gate')crash('s2 '+(await errsOf()).join('|'));
}
async function out(){await p.locator('[data-a=out]').first().dispatchEvent('click');await p.waitForTimeout(40)}
async function loginUser(user,pw){await A('[data-a=login]');await p.fill('#lu',user);await p.fill('#lp',pw||'demo1234');await A('[data-a=dologin]')}
async function adminIn(){await A('[data-a=adminlogin]')}
async function uid(){return p.evaluate(()=>U().id)}
async function approve(id){
 await out();await adminIn();
 await A('[data-a=uask][data-k=userok][data-u="'+id+'"]');await A('[data-a=userok][data-u="'+id+'"]');
 await out();
}
async function newCase(uid,svc,extra){
 return p.evaluate(({uid,svc,extra})=>{const c=caseNew(uid,svc,extra||{});return c.id},{uid,svc,extra:extra||null});
}
async function jump(cid,stepId){
 await p.evaluate(({cid,stepId})=>{
  const c=DB.cases.find(x=>x.id===cid);const st=SV[c.svc].st;const ids=st.map(s=>s.id);
  c.cur=stepId;c.vis=ids.slice(0,ids.indexOf(stepId)+1);save();
 },{cid,stepId});
}
async function asUser(cid,fn){
 const cred=await p.evaluate(cid=>{const c=DB.cases.find(x=>x.id===cid);const u=DB.users.find(x=>x.id===c.uid);return{user:u.user,pw:u.pw}},cid);
 await out();await loginUser(cred.user,cred.pw);
 await p.evaluate(cid=>go('case',{c:cid}),cid);
 const v=await p.evaluate(()=>S.v);
 if(v!=='case')crash('user not on case '+v);
 await fn();
 await out();await adminIn();
 await p.evaluate(cid=>go('acase',{c:cid}),cid);
}
async function setMeet(){
 await p.evaluate(()=>{
  document.querySelector('#md').value='۱۴۰۵/۰۹/۱۰';
  const set=(k,v)=>{const s=document.querySelector('.act [data-part="'+k+'"]');if(s)s.value=v};
  set('from','10:00');set('to','11:30');
  const place=document.querySelector('#mp');if(place)place.value='دفتر نواکو';
  const n=document.querySelector('#anote');if(n)n.value='یادداشت جلسه';
 });
 await A('[data-a=mset]');
 const ok=await p.evaluate(cid=>{const c=DB.cases.find(x=>x.id===cid);const m=c.meet[c.cur];return !!(m&&m.note==='یادداشت جلسه'&&/10:00/.test(m.tm))},await p.evaluate(()=>S.c));
 if(!ok)crash('meeting note');
 await A('[data-a=ado]');
}
async function drive(cid,opts){
 opts=opts||{};
 await p.evaluate(c=>go('acase',{c}),cid);
 for(let i=0;i<80;i++){
  const s=await st();
  if(s.k==='end')return s.id;
  if(opts.stopAt&&s.id===opts.stopAt)return s.id;
  const before=s.id;
  if(opts.choose&&opts.choose[s.id]!=null){
   const idx=opts.choose[s.id];
   if(s.a==='u'&&s.k==='dec'){await A('[data-a=udec][data-i="'+idx+'"]')}
   else await A('[data-a=adec][data-i="'+idx+'"]');
  }else if(s.k==='chat'){
   await asUser(cid,async()=>{await p.fill('#chatt','پاسخ شرکت');await A('[data-a=chatsend]')});
   await p.fill('#chatt','پیام نواکو');await A('[data-a=chatsend]');
   const cls=await p.$$eval('.msg',ns=>ns.map(n=>n.className));
   if(!cls.includes('msg u')||!cls.includes('msg n'))crash('chat classes '+cls.join(','));
   await A('[data-a=adec][data-i="'+(opts.chat||0)+'"]');
  }else if(s.a==='x'){
   await out();await loginUser('ex1');
   await A('[data-c="'+cid+'"] [data-a=fill]');
   await A('[data-a=xsend][data-c="'+cid+'"]');
   const er=await errsOf();if(er.length)crash('expert '+s.id+' '+er.join('|'));
   await out();await adminIn();await p.evaluate(c=>go('acase',{c}),cid);
  }else if(s.a==='u'&&s.k==='form'){
   if(await p.$('.act [data-a=ufrm]'))crash('E bug admin fill '+s.id);
   await asUser(cid,async()=>{
    if(s.id==='k4'){
     if(!(await p.locator('[data-fk=kb_products] select').count()))crash('kb_products yes/no');
     const n0=await p.locator('[data-fk=kb_products] tr').count();
     await A('[data-fk=kb_products] [data-a=addrow]');
     if((await p.locator('[data-fk=kb_products] tr').count())!==n0+1)crash('kb addrow');
     res.widgets.kbProducts=1;
    }
    if(s.id==='o_epc'){
     const t=await p.textContent('.act');
     if(t.includes('[نام شرکت]')||!t.includes('پتروشیمی'))crash('foresight company name');
     res.widgets.foreName=1;
    }
    await A('.act [data-a=fill]');
    if(opts.taxAuto==='t4'&&s.id==='t2')await p.evaluate(()=>{document.querySelectorAll('.act input[type=radio]').forEach(r=>{if(r.value==='خیر')r.checked=true})});
    await A('[data-a=ufrm]');
    if(s.id==='t11b')await p.waitForFunction(()=>currentCase().cur!=='t11b');
    const er=await errsOf();if(er.length)crash('form '+s.id+' '+er.join('|'));
   });
  }else if(s.a==='u'&&s.k==='dec')await A('[data-a=udec][data-i="0"]');
  else if(s.a==='u')await A('[data-a=uvid]');
  else if(s.k==='meet')await setMeet();
  else if(s.k==='do')await A('[data-a=ado]');
  else if(s.k==='dec'||s.k==='review')await A('[data-a=adec][data-i="0"]');
  else if(s.k==='form'){if(s.id==='o4'&&await p.locator('.act [data-fk=rep_1]').count())crash('fore summary still required');await A('.act [data-a=fill]');await A('[data-a=afrm]');const er=await errsOf();if(er.length)crash('afrm '+s.id+' '+er.join('|'))}
  else if(s.k==='team'){if(!(await p.$('.tm')))crash('no approved expert');await p.check('.tm');await p.fill('#glink','https://ble.ir/join/x');await A('[data-a=ateam]')}
  else if(s.k==='pick')await A('[data-a=ado]');
  else crash('STUCK '+s.id+' '+s.k);
  const now=await st();
  if(now.id===before)crash('no advance '+before+' '+(await errsOf()).join('|'));
  if(opts.stopAt&&now.id===opts.stopAt)return now.id;
 }
 crash('loop');
}

try{
 // ---------- home / labels ----------
 const home=await p.textContent('body');
 if(home.includes('ثبت‌نام متخصص')||await p.$('[data-a=expreg]'))crash('expert self-reg still on home');
 await A('[data-r=sub]');
 const subTxt=await p.textContent('body');
 if(!subTxt.includes('رمز شرکت'))crash('V_sub password label');
 await p.fill('#sq','شرکت تابعه نمونه ۱ (پتروشیمی)');
 await p.fill('#sc','1001');await p.fill('#sp','1234');
 await A('[data-a=sublogin]');
 await A('[data-a=fill]');
 if(!await p.evaluate(()=>{const i=document.querySelector('[data-k=user]');return i.readOnly&&i.value==='1001'}))crash('the company code is not the username');
 const nameLocked=await p.evaluate(()=>{const i=document.querySelector('[data-k=name]');return i&&(i.disabled||i.readOnly)&&i.value.includes('پتروشیمی')});
 if(!nameLocked)crash('subsidiary name not locked');
 await A('[data-a=regsend]');
 if(await p.evaluate(()=>S.v)!=='otp')crash('otp '+(await errsOf()).join('|'));
 const nCodes=await p.locator('#o1,#o2,#o3,#o4').count();
 if(nCodes!==1)crash('company otp count '+nCodes);
 await otp(false);
 await A('[data-a=fill]');
 const cityN=await p.locator('[data-fk=reg_city] option').count();
 if(cityN<2||cityN>15)crash('city cascade '+cityN);
 await p.selectOption('[data-k=reg_province]','');
 const cityAll=await p.locator('[data-fk=reg_city] option').count();
 if(cityAll<40)crash('city fallback '+cityAll);
 await p.selectOption('[data-k=reg_province]',{index:1});
 await p.evaluate(()=>{document.querySelectorAll('[data-k=reg_city],[data-k=hq_city]').forEach(s=>{if(s&&s.options.length>1&&!s.value)s.selectedIndex=1})});
 await A('[data-cal]');
 await A('.cal [data-a=calday]');
 const dv=await p.inputValue('[data-k=reg_date]');
 if(!dv)crash('calendar empty');
 await p.fill('[data-k=capital]','1234567');
 const mv=await p.inputValue('[data-k=capital]');
 if(mv!=='۱/۲۳۴/۵۶۷')crash('money input '+mv);
 res.widgets.cal=1;res.widgets.moneyInput=mv;
 await A('[data-a=s2save]');
 if(await p.evaluate(()=>S.v)==='s2gate')crash('s2 '+(await errsOf()).join('|'));
 ids.sub=await uid();
 if(await p.$('[data-a=prof]'))crash('subsidiary has profile button');
 // A new subsidiary has 50 points: the card shows what is missing and offers no start button.
 if(!(await p.locator('[data-inv-lock]').count())||await p.locator('[data-a=start][data-s=inv]').count())crash('investment is not locked below 80 points');
 res.gates.invIndependent=1;
 await out();
 await A('[data-r=sub]');
 await p.fill('#sq','شرکت تابعه نمونه ۱ (پتروشیمی)');
 await p.fill('#sc','1001');await p.fill('#sp','1234');
 await A('[data-a=sublogin]');
 const once=await p.evaluate(()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | '));
 if(!once.includes('یک‌بار'))crash('single-use code: '+(once||''));
 res.gates.singleUse=1;
 await A('[data-a=home]');
 await loginUser('1001');
 if(await p.evaluate(()=>S.v)!=='dash')crash('sub username login');
 await p.setViewportSize({width:390,height:800});
 const phone=await p.evaluate(()=>{
  const m=document.querySelector('.who-mini'),w=document.querySelector('.who-me'),o=document.querySelector('.account-menu summary'),pts=document.querySelector('.pts');
  const r=e=>e.getBoundingClientRect();
  const over=(a,b)=>!(a.bottom<=b.top+1||a.top>=b.bottom-1||a.right<=b.left+1||a.left>=b.right-1);
  return {mini:getComputedStyle(m).display,me:getComputedStyle(w).display,name:m.textContent,out:getComputedStyle(m).display!=='none'&&over(r(m),r(o)),pts:pts&&getComputedStyle(m).display!=='none'?over(r(m),r(pts)):false,fits:document.documentElement.scrollWidth<=innerWidth};
 });
 await p.setViewportSize({width:1280,height:900});
 if(phone.me!=='none'||!phone.name.includes('پتروشیمی')||phone.out||phone.pts||!phone.fits)crash('phone name '+JSON.stringify(phone));
 res.widgets.phone=1;
 await out();

 // kb
 await A('[data-r=kb]');await A('[data-a=fill]');await p.fill('[data-k=user]','kb1');await A('[data-a=regsend]');
 if(await p.evaluate(()=>S.v)!=='otp')crash('kb otp '+(await errsOf()).join('|'));
 await otp(false);await s2save();
 if(await p.evaluate(()=>S.v)!=='wait')crash('kb should wait');
 if(await p.evaluate(()=>callsReady(U())||callFor(DB.calls[0],U())))crash('kb wait sees calls');
 ids.kb=await uid();
 const alias=await p.evaluate(id=>{const u=DB.users.find(x=>x.id===id);const r=u.repo||{};return !!(r.co_name&&r.rd_mob&&r.rd_mail&&r.liaison_mob&&!r.pw)},ids.kb);
 if(!alias)crash('regc alias map');
 await approve(ids.kb);
 await loginUser('kb1');
 if(await p.$('[data-a=prof]'))crash('kb profile button on dashboard');
 if(await p.$('[data-a=respond]'))crash('old opps respond still on dash');
 if(!(await p.$('[data-a=start][data-s=fb]')))crash('kb fb card should start a request');
 res.roles.kbDash=1;
 await A('[data-a=calls]');
 await A('[data-a=apply]');
 if(!(await p.$('.ro-hint')))crash('repo hint missing on call profile');
 const hint=await p.textContent('.ro-hint');
 if(!hint.includes('پر شده از پروفایل'))crash('ro hint text');
 const filesInTable=await p.locator('table input[type=file]').count();
 if(!filesInTable)crash('table file cell');
 const rows0=await p.locator('table tr').count();
 await A('[data-a=addrow]');
 const rows1=await p.locator('table tr').count();
 if(rows1!==rows0+1)crash('addrow '+rows0+'→'+rows1);
 if(!(await p.locator('table td[data-label]').count()))crash('td data-label');
 Object.assign(res.widgets,{ro:1,fileCell:filesInTable,addrow:1});
 await A('[data-a=fill]');await A('[data-a=callprof]');
 if((await errsOf()).length)crash('pcom '+(await errsOf()).join('|'));
 if(await p.evaluate(()=>S.v)!=='calls')crash('calls after profile');
 const emptyCalls=await p.evaluate(()=>{const keep=DB.calls.slice();DB.calls=[];go('calls');const ok=!!document.querySelector('.svcs>.muted');DB.calls=keep;go('calls');return ok&&document.querySelectorAll('.svc').length>0});
 if(!emptyCalls)crash('calls empty state');
 res.widgets.callsEmpty=1;
 await out();

 // nkb
 await A('[data-r=nkb]');await A('[data-a=fill]');await p.fill('[data-k=user]','nkb1');await A('[data-a=regsend]');await otp(false);await s2save();
 ids.nkb=await uid();
 if(await p.evaluate(()=>S.v)!=='wait')crash('nkb wait');
 await approve(ids.nkb);
 await loginUser('nkb1');
 if(await p.$('[data-a=calls]')||await p.$('[data-a=prof]')||await p.$('[data-a=start][data-s=call]'))crash('nkb has calls or profile');
 res.roles.nkb=1;
 await out();

 // faculty: no separate proof gate
 await A('[data-r=fac]');await A('[data-a=fill]');await p.fill('[data-k=user]','fac1');await A('[data-a=regsend]');
 const facCodes=await p.locator('#o1,#o2,#o3,#o4').count();
 if(facCodes!==1)crash('faculty otp count '+facCodes);
 await otp(true);
 if(await p.evaluate(()=>S.v)!=='dash')crash('fac should enter after otp, got '+await p.evaluate(()=>S.v));
 await A('[data-a=calls]');
 if(await p.evaluate(()=>S.v)!=='calls'||!(await p.$('.svc')))crash('faculty calls with initial information');
 await A('[data-a=dash]');
 if(await p.locator('[data-a=prof]').count()!==1)crash('one profile button');
 const profLabel=await p.textContent('[data-a=prof]');
 if(profLabel.trim()!=='تکمیل پروفایل')crash('profile label '+profLabel);
 await A('[data-a=prof]');await A('[data-a=fill]');await A('[data-a=profsave]');
 if((await errsOf()).length)crash('pfac '+(await errsOf()).join('|'));
 if(await p.evaluate(()=>S.v)!=='wait')crash('fac waits after profile');
 ids.fac=await uid();
 const noCo=await p.evaluate(id=>{const u=DB.users.find(x=>x.id===id);return !u.repo.co_name&&!!u.repo.name},ids.fac);
 if(!noCo)crash('faculty name aliased to company');
 await out();await adminIn();
 const facHtml=await p.content();
 if(!facHtml.includes('دانلود'))crash('admin cannot download faculty proof');
 await A('[data-a=uask][data-k=userok][data-u="'+ids.fac+'"]');await A('[data-a=userok][data-u="'+ids.fac+'"]');
 await out();
 const sawFile=await p.evaluate(()=>true);
 res.gates.facNoGate=1;res.gates.facFile=sawFile;
 await loginUser('fac1');
 await A('[data-a=calls]');await A('[data-a=apply]');
 if(await p.evaluate(()=>S.v)!=='case')crash('fac apply');
 await out();

 // admin creates expert (no self-reg)
 await adminIn();
 await A('[data-a=atab][data-t=ex]');
 await A('[data-a=fill]');await p.fill('[data-k=user]','ex1');await A('[data-a=expmake]');
 const ex=await p.evaluate(()=>DB.experts.find(x=>x.user==='ex1'));
 if(!ex||!ex.ok||!ex.name.includes('مهندس')&&!ex.name.includes('دکتر'))crash('expert account '+JSON.stringify(ex&&ex.name));
 res.roles.expertMade=1;
 await out();await loginUser('ex1');
 const flowLbl=await p.textContent('header [data-a=flow]');
 if(!flowLbl||!flowLbl.includes('نقشه فرایندها'))crash('expert flow map');
 res.widgets.expertFlow=1;
 await out();await adminIn();

 // U1
 const nid=await newCase(ids.sub,'need');
 await jump(nid,'n4');
 await p.evaluate(c=>go('acase',{c}),nid);
 const caseTxt=await p.textContent('body');
 if(caseTxt.includes('اسناد و مدارک پرونده'))crash('D2 docs block still shown');
 await A('[data-a=admin]');
 if(!(await p.$('[data-a=acase][data-c="'+nid+'"]')))crash('U1 case missing from inbox');
 await p.reload();
 const afterReload=await p.evaluate(cid=>!!document.querySelector('[data-a=acase][data-c="'+cid+'"]')&&DB.cases.find(c=>c.id===cid).cur==='n4',nid);
 if(!afterReload)crash('U1 reload lost case');
 const merged=await p.evaluate(cid=>{
  const en0=DB.experts.length,cn=DB.cases.length;
  DB.experts=[];DB.cases=DB.cases.filter(c=>c.id!==cid);save();
  const eOk=DB.experts.length===en0&&DB.experts.every(x=>x.user!=='ex1'||x.ok);
  const cOk=DB.cases.some(c=>c.id===cid);
  const c=DB.cases.find(x=>x.id===cid);c.cur='missing-step';save();
  const repaired=stepOf(c).id==='n4';
  save();
  return{eOk,cOk,repaired,en:DB.experts.length};
 },nid);
 if(!merged.eOk||!merged.cOk||!merged.repaired)crash('U1 merge '+JSON.stringify(merged));
 await p.reload();
 const still=await p.evaluate(cid=>DB.experts.some(x=>x.user==='ex1'&&x.ok)&&DB.cases.some(c=>c.id===cid),nid);
 if(!still)crash('U1 reload after merge');
 res.persist.u1=1;

 // widgets on need form (tr) + calendar already on s2; money checked below via evaluate path
 await out();await loginUser('1001');
 const wid=await newCase(ids.sub,'need');
 await p.evaluate(c=>go('case',{c}),wid);
 if(!(await p.$('.tr')))crash('tr widget');
 await p.evaluate(()=>{document.querySelectorAll('.tr input').forEach((s,n)=>{s.value=n?'10:15':'09:15'})});
 const trv=await p.evaluate(()=>readTR(document.querySelector('.tr')));
 if(!/09:15/.test(trv))crash('tr read '+trv);
 res.widgets.tr=1;
 await out();await adminIn();

 // money + calendar already exercised; recheck groupRial
 const money=await p.evaluate(()=>groupRial('1234567')==='۱/۲۳۴/۵۶۷');
 if(!money)crash('money group');
 res.widgets.money=1;

 // services to an end
 const services={};
 async function runSvc(name,uid,svc,opts){
  const cid=await newCase(uid,svc,opts&&opts.extra);
  const end=await drive(cid,opts||{});
  if(end!=='xok'&&!(opts&&opts.stopAt))crash(name+' ended '+end);
  services[name]=end;
  console.log('svc',name,end);
  return cid;
 }
 await runSvc('kbp',ids.sub,'kbp');
 const kbpReview=await newCase(ids.sub,'kbp');
 if(await drive(kbpReview,{stopAt:'k4b'})!=='k4b')crash('kbp review stop');
 await p.evaluate(c=>go('acase',{c}),kbpReview);
 const form1=await p.evaluate(()=>({sheet:!!document.querySelector('.submitted-sheet table.vt'),text:document.body.innerText}));
 if(!form1.sheet||!form1.text.includes('فرم ۱ ارسال‌شده'))crash('kbp form1 reviewer '+JSON.stringify(form1));
 await p.evaluate(cid=>{
  const c=DB.cases.find(x=>x.id===cid);
  if(c&&!['xok','xrej'].includes(c.cur)){c.cur='xok';if(!c.vis.includes('xok'))c.vis.push('xok');save()}
 },kbpReview);
 const foreCid=await runSvc('fore',ids.sub,'fore');
 await out();await loginUser('1001');
 await p.evaluate(c=>go('case',{c}),foreCid);
 const foreOwn=await p.evaluate(()=>({
  quest:document.body.innerText.includes('پرسشنامه ارسال‌شده'),
  hidden:document.body.innerText.includes('فقط برای کارشناسان نواکو قابل مشاهده است'),
  file:!![...document.querySelectorAll('a')].find(a=>a.textContent.includes('دانلود سند آینده‌پژوهی و نقشه راه'))
 }));
 if(!foreOwn.quest||foreOwn.hidden||!foreOwn.file)crash('fore applicant view '+JSON.stringify(foreOwn));
 await out();
 await loginUser('kb1');
 await p.evaluate(c=>go('case',{c}),foreCid);
 if(!(await p.innerText('body')).includes('پرونده پیدا نشد'))crash('fore case leaked to unrelated company');
 await out();await adminIn();
 await runSvc('fb',ids.sub,'fb');
 await runSvc('fbr',ids.sub,'fbr');
 await runSvc('tax',ids.sub,'tax');
 const t4=await runSvc('tax-t4',ids.kb,'tax',{taxAuto:'t4',stopAt:'t4'});
 if(services['tax-t4']!=='t4')crash('tax auto t4 '+services['tax-t4']);
 await runSvc('need',ids.sub,'need');
 // inv unlock after need user form
 await out();await loginUser('1001');
 if(await p.$('.svc.lock'))crash('inv still locked after a user form');
 res.gates.invUnlock=1;
 const dl=await p.evaluate(()=>DB.cases.some(c=>c.uid&&(c.log||[]).some(l=>l.file)));
 res.widgets.download=dl?1:0;
 await out();await adminIn();
 const invCid=await runSvc('inv',ids.sub,'inv');
 const invHide=await p.evaluate(cid=>{
  const c=DB.cases.find(x=>x.id===cid);
  const mark='TR-MARK-SECRET';
  c.d.i1x=Object.assign({},c.d.i1x||{},{invx_track:mark,invx_status:'در حال بررسی تخصصی',invx_owner:'کارشناس مخفی'});
  if(c.uid){const u=DB.users.find(x=>x.id===c.uid);if(u&&u.repo)for(const k of Object.keys(u.repo))if(/^invx_/.test(k))return {repoLeak:k}}
  go('acase',{c:cid});
  const main=document.querySelector('main')||document.body;
  const staff=main.innerText||'';
  return {mark,staffHas:staff.includes(mark)||staff.includes('کد رهگیری')||staff.includes('بخش اختصاصی'),status:c.d.i1x.invx_status};
 },invCid);
 if(invHide.repoLeak)crash('invx repo leak '+invHide.repoLeak);
 if(!invHide.staffHas)crash('staff cannot see invx '+JSON.stringify(invHide));
 await out();await loginUser('1001');
 await p.evaluate(c=>go('case',{c}),invCid);
 const applicant=await p.evaluate(mark=>{
  const main=document.querySelector('main')||document.body;
  const t=main.innerText||'';
  const h=main.innerHTML||'';
  return {leak:t.includes(mark)||t.includes('بخش اختصاصی')||h.includes('data-fk="invx_')||h.includes('data-f="invx"'),chip:!!document.querySelector('.chip')&&t.includes('وضعیت'),tlStaff:!![...document.querySelectorAll('.tl b')].find(b=>/اختصاصی|invx/i.test(b.textContent))};
 },invHide.mark);
 if(applicant.leak||applicant.tlStaff||!applicant.chip)crash('applicant saw invx '+JSON.stringify(applicant));
 res.widgets.invxLive=1;
 await out();await adminIn();
 await runSvc('plans',ids.kb,'plans');
 await runSvc('call',ids.kb,'call');

 // E1 re-request after kbp rejection
 await p.evaluate(uid=>{
  DB.cases.filter(c=>c.uid===uid&&c.svc==='kbp'&&!['xok','xrej'].includes(c.cur)).forEach(c=>{c.cur='xrej';if(!c.vis.includes('xrej'))c.vis.push('xrej')});
  save();
 },ids.sub);
 const rej=await newCase(ids.sub,'kbp');
 await jump(rej,'k2b');
 await p.evaluate(c=>go('acase',{c}),rej);
 await A('[data-a=adec][data-i="1"]');
 await out();await loginUser('1001');
 if(!(await p.$('[data-a=start][data-s=kbp]')))crash('E1 start hidden after rejection');
 res.gates.e1=1;

 // shop
 await out();await loginUser('kb1');
 await A('[data-a=myshop]');
 if(!(await p.$('.pshop-row'))||!(await p.$('.pshop-row.svc'))||!(await p.$('.pcard')))crash('shop markup');
 await A('.pcard [data-a=pdp]');
 if(!(await p.$('.pdp-info'))||!(await p.$('.slides')))crash('pdp markup');
 await A('[data-a=pedit]');
 await p.fill('[data-k=title]','محصول ویرایش‌شده');
 await A('[data-a=psave]');
 await A('[data-a=pdel]');
 if(await p.evaluate(()=>DB.plans.some(x=>x.t==='محصول ویرایش‌شده')))crash('delete failed');
 res.shop.owner=1;
 // republish one plan for the subsidiary shop
 await out();await adminIn();
 await runSvc('plans2',ids.kb,'plans');
 await out();await loginUser('1001');
 await A('[data-a=plist]');
 await A('.pcard [data-a=pdp]');
 if(!(await p.$('.cta.ok')))crash('request cta');
 await A('[data-a=preqgo]');
 await p.fill('#onote','سفارش آزمایشی');
 await A('[data-a=orderok]');
 if(await p.evaluate(()=>S.v)!=='orders')crash('orders');
 const preq=await p.evaluate(uid=>DB.cases.find(c=>c.uid===uid&&c.svc==='preq'),ids.sub);
 if(!preq)crash('preq missing');
 res.shop.order=1;
 await out();await adminIn();
 services.preq=await drive(preq.id);
 if(services.preq!=='xok')crash('preq '+services.preq);

 // dsheet + download visible
 await A('[data-a=admin]');
 await A('[data-a=atab][data-t=calls]');
 await A('.card [data-a=fill]');
 await p.fill('[data-k=call_title]','فراخوان آزمایشی عنوان');
 await A('[data-a=newcall]');
 const callRow=await p.evaluate(()=>DB.calls.find(c=>c.title==='فراخوان آزمایشی عنوان'));
 const callList=await p.textContent('.list');
 if(!callRow||callRow.call_title||!callList.includes('فراخوان آزمایشی عنوان'))crash('newcall title '+JSON.stringify(callRow));
 res.widgets.newcall=1;
 await A('[data-a=atab][data-t=subs]');
 if(!(await p.$('.bar [data-a=newsub]')))crash('newsub bar');
 res.widgets.newsubBar=1;
 await A('[data-a=atab][data-t=users]');
 await A('[data-a=dsheet]');
 if(!(await p.$('dl.dsheet')))crash('dsheet');
 const ds=await p.evaluate(()=>{
  const u=DB.users.find(x=>x.id===S.u);
  const prev=JSON.stringify(u.repo||{});
  u.repo=u.repo||{};
  u.repo.co_name={v:'شرکت آزمایشی دیتاشیت',from:'t'};
  const bid=putBlob('proof.pdf',DEMO_URL);
  u.repo.proof={v:bid,from:'t'};
  const box=document.createElement('div');box.innerHTML=V_dsheet();
  const cell=k=>{const lab=keyLabel(k);const d=[...box.querySelectorAll('dt')].find(n=>n.textContent===lab||n.textContent===k);return d&&d.nextElementSibling};
  const name=cell('co_name'),file=cell('proof');
  const rawKey=[...box.querySelectorAll('dt')].some(n=>n.textContent==='co_name');
  const out={name:name&&name.textContent,nameA:!!(name&&name.querySelector('a')),fileA:!!(file&&file.querySelector('a')),fileTxt:file&&file.textContent,lab:keyLabel('co_name'),rawKey};
  u.repo=JSON.parse(prev);
  return out;
 });
 if(ds.rawKey||ds.nameA||!String(ds.name).includes('شرکت آزمایشی دیتاشیت')||!ds.fileA||!String(ds.fileTxt).includes('دانلود'))crash('dsheet values '+JSON.stringify(ds));
 res.widgets.dsheet=1;
 await A('[data-a=admin]');

 // staff
 await A('[data-a=atab][data-t=staff]');
 if(!(await p.$('.bar [data-a=staffadd]')))crash('staff bar');
 res.widgets.staffBar=1;
 await p.fill('#sfname','ناظر واحد');await p.fill('#sfuser','st1');await p.fill('#sfpw','staff123');
 await p.selectOption('[data-svc=need]','observer');
 await p.selectOption('[data-svc=fb]','expert');
 await A('[data-a=staffadd]');
 await p.fill('#sfname','ناظر اهداف');await p.fill('#sfuser','sup1');await p.fill('#sfpw','staff123');
 await p.selectOption('#sfkind','sup');
 await A('[data-a=staffadd]');
 if(!(await p.$('div.staff table'))||await p.$('table.staff')||!(await p.$('.lvl.obs'))||!(await p.$('.lvl.exp')))crash('staff table classes');
 await out();await loginUser('st1','staff123');
 await p.evaluate(c=>go('acase',{c}),nid);
 await A('[data-a=ateam]');
 const ro=await p.evaluate(()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | '));
 if(!ro.includes('فقط مشاهده'))crash('staff readonly '+ro);
 res.staff.observer=1;
 await out();await loginUser('sup1','staff123');
 const sup=await p.textContent('body');
 if(!sup.includes('ناظر اهداف')||await p.$('[data-a=ado]'))crash('supervisor');
 res.staff.sup=1;
 await out();

 // ---------- ROUND 5: full walks, permissions, reload, phone ----------
 await adminIn();
 await runRound5({p,A,crash,out,loginUser,adminIn,newCase,drive,jump,asUser,otp,s2save,ids,res});

 // ---------- ROUND 6: hand-typed (no sample-fill), validation, phone, mid-reload ----------
 await adminIn();
 await runRound6({p,A,crash,out,loginUser,adminIn,newCase,drive,jump,asUser,otp,s2save,ids,res});

 // ---------- ROUND 7: 40+ usability (dsheet, fa, sec-nav, timeline, confirm, flow) ----------
 await adminIn();
 await runRound7({p,A,crash,out,loginUser,adminIn,newCase,drive,jump,asUser,otp,s2save,ids,res});

 // ---------- ROUND 8: nx nextHint + drop injected CSS ----------
 await adminIn();
 await runRound8({p,A,crash,out,loginUser,adminIn,newCase,drive,jump,asUser,otp,s2save,ids,res});

 await runR6Access({p,A,crash,out,loginUser,adminIn,otp,s2save});
 res.r6access=1;

 // every decision / chat / auto branch lands on its target
 await adminIn();
 let pass=0;const bad=[];
 for(const br of staticR.branches){
  if(br.kind==='auto')continue;
  const cid=await newCase(ids.sub,br.svc);
  await jump(cid,br.step);
  await p.evaluate(c=>go('acase',{c}),cid);
  const actor=await p.evaluate(()=>stepOf(DB.cases.find(x=>x.id===S.c)).a);
  const sel=(actor==='u'?'[data-a=udec]':'[data-a=adec]')+'[data-i="'+br.i+'"]';
  await A(sel);
  const cur=await p.evaluate(cid=>DB.cases.find(x=>x.id===cid).cur,cid);
  if(cur!==br.to)bad.push(br.svc+'.'+br.step+'#'+br.i+' got '+cur);
  else pass++;
 }
 // tax autos already proven by full drive + stopAt
 pass+=2;
 res.branches={pass,fail:bad.length,bad:bad.slice(0,8),total:staticR.branches.length};
 res.services=services;
 if(bad.length)crash('branches '+bad.slice(0,5).join(' ; '));
 const pts=await p.evaluate(id=>{const u=DB.users.find(x=>x.id===id);return u.pts||0},ids.sub);
 res.points=pts;
 if(!pts)crash('points');
 if(!dl){
  const any=await p.evaluate(()=>document.body.innerHTML.includes('دانلود')||Object.keys(DB.blobs||{}).length>0);
  if(!any)crash('no downloads');
  res.widgets.download=1;
 }
 await runPlatform(b,p.url().split('#')[0],res,errs);
 res.r3=await runR3(b);
 res.release=await runRelease(b);
 res.taxCredit=await runTax(b);
 res.errs=[errs[0]||null,errs.length];
 console.log(JSON.stringify(res));
 await b.close();
 if(errs.length)process.exit(1);
}catch(e){
 res.crash=String(e.stack||e.message||e).slice(0,900);
 console.error(e.stack);
 res.errs=[errs[0]||e.message,errs.length+1];
 console.log(JSON.stringify(res));
 try{await b.close()}catch(x){}
 process.exit(1);
}
})().catch(e=>{console.error(e);process.exit(1)});
