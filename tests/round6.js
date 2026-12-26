// Round 6 — hand-typed runs (no sample-fill), validation, phone, mid-flow reload.
// Never clicks [data-a=fill]. // TEST-ONLY harness
const path=require('path');
const FIX=path.join(__dirname,'fixtures','hand.txt');
const FIXPDF=path.join(__dirname,'fixtures','hand.pdf');

module.exports=async function runRound6(H){
 const {p,A,crash,out,loginUser,adminIn,newCase,drive,jump,asUser,otp,ids,res}=H;
 const paths=[];
 const mark=(name,steps,result,issues)=>{paths.push({name,steps,result,issues:issues||''});if(result!=='ok')crash('r6 '+name+': '+(issues||result))};
 const ox=()=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);

 // Hand-fill every visible required (and empty optional text) field — never sample-fill.
 async function handFill(rootSel){
  const root=rootSel||'.frm';
  if(await p.$(root+' [data-a=fill]')){/* button may exist; we must not click it */}
  const fileInputs=await p.$$(root+' .fld[data-req="1"]:not([hidden]) input[type=file], '+root+' .fld:not([hidden]) input[type=file]');
  for(const inp of fileInputs.slice(0,4)){
   try{
    const fin=await inp.evaluate(el=>['fin_y1','fin_y2','eco_reg_file'].includes(el.closest('.fld')?.dataset.fk));
    await inp.setInputFiles(fin?FIXPDF:FIX);
   }catch(e){}
  }
  await p.waitForTimeout(80);
  await p.evaluate(sel=>{
   const box=document.querySelector(sel);if(!box)throw new Error('no form '+sel);
   const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
   const put=()=>{const b=putBlob('hand-r6.txt','data:text/plain;base64,aGFuZA==');return b};
   const putPdf=()=>{const b=putBlob('hand-r6.pdf','data:application/pdf;base64,JVBERi0xLjAK');return b};
   box.querySelectorAll('.fld').forEach(d=>{
    if(d.hidden||d.classList.contains('ro'))return;
    const ty=d.dataset.ty,req=d.dataset.req==='1';
    if(ty==='tb'){
     d.querySelectorAll('tr').forEach(tr=>{
      if(tr.rowIndex===0)return;
      if((d.dataset.fk==='tx_wbs'||!req)&&tr.rowIndex>1)return; // a started row must be complete
      tr.querySelectorAll('input,select,textarea').forEach((i,ci)=>{
       if(i.disabled||(i.readOnly&&!i.dataset.cal))return;
       const head=(i.closest('table')?.rows[0]?.cells[i.closest('td')?.cellIndex]||{}).textContent||'';
       if(i.type==='file'){const b=put();i.dataset.fn='hand-r6.txt';i.dataset.bid=b;const em=i.parentNode.querySelector('em');if(em)em.textContent='hand-r6.txt'}
       else if(i.tagName==='SELECT'){if(!i.value&&i.options.length>1)i.selectedIndex=1}
       else if(i.dataset.cal){if(!i.value)i.value=fa('1404')+'/'+fa('06')+'/'+fa('15')}
       else if(i.getAttribute('inputmode')==='numeric'){if(!i.value)i.value=d.dataset.fk==='tx_wbs'&&i.closest('td')===tr.cells[3]?'100':/TRL/.test(head)?'3':'12'}
       else if(!i.value)i.value=d.dataset.fk==='tx_wbs'&&i.closest('td')===tr.cells[1]?'1.0':/کد ملی/.test(head)?'0012345678':'نمونه دستی ردیف '+tr.rowIndex;
      });
     });
     return;
    }
    if(!req&&!['d','rl','tr','f','fm','m','nid','e'].includes(ty)){
     // still fill a couple optional textareas for foresight realism
     if(ty==='ta'){const t=d.querySelector('textarea');if(t&&!t.value&&Math.random()<0.15)t.value='پاسخ دستی آینده‌پژوهی برای نمایش روند.';}
     return;
    }
    if(ty==='r'||ty==='y'){const i=d.querySelector('input');if(i&&!d.querySelector('input:checked'))i.checked=true}
    else if(ty==='c'||ty==='nda'){const i=d.querySelector('input');if(i)i.checked=true}
    else if(ty==='f'){const i=d.querySelector('input');const fin=['fin_y1','fin_y2','eco_reg_file'].includes(d.dataset.fk);if(i&&(fin||!(i.dataset.bid||i.dataset.fn))){const b=fin?putPdf():put();i.dataset.fn=fin?'hand-r6.pdf':'hand-r6.txt';i.dataset.bid=b;const em=d.querySelector('em');if(em)em.textContent=i.dataset.fn}}
    else if(ty==='fm'){const ul=d.querySelector('.fm-list');if(ul){let arr=[];try{arr=JSON.parse(decodeURIComponent(ul.dataset.files||'')||'[]')}catch(e){}if(!arr.length){const b=put();ul.dataset.files=encodeURIComponent(JSON.stringify([b]));ul.innerHTML='<li><span><b>hand-r6.txt</b></span></li>'}}}
    else if(ty==='s'){const s=d.querySelector('select'),manual=d.querySelector('[data-city-text]:not([hidden])');if(manual&&!manual.value)manual.value='نمونه دستی شهر';else if(s&&s.selectedIndex<1&&s.options.length>1)s.selectedIndex=1}
    else if(ty==='d'){const i=d.querySelector('input');if(i&&!i.value)i.value=fa('1404')+'/'+fa('07')+'/'+fa('20')}
    else if(ty==='rl'){const i=d.querySelector('input');if(i&&!i.value){i.value='250000000';i.dispatchEvent(new Event('input',{bubbles:true}))}}
    else if(ty==='tr'){d.querySelectorAll('input[data-time]').forEach((x,n)=>{if(!x.value)x.value=n?'10:30':'09:30'})}
    else{
     const i=d.querySelector('input,textarea');if(!i||i.value||i.disabled||i.readOnly)return;
     const k=d.dataset.fk||'';
     if(ty==='m'||/mob|phone|mob2/.test(k))i.value='09121234567';
     else if(ty==='nid'||k==='nid')i.value='0012345678';
     else if(ty==='e'||/mail|email/.test(k))i.value=/ac/.test(i.placeholder||'')?'hand@ut.ac.ir':'hand@co.ir';
     else if(ty==='pw')i.value='demo1234';
     else if(ty==='n')i.value='100';
     else if(ty==='ta')i.value='متن دستی فارسی برای آزمون بدون نمونه.';
     else i.value={user:'handuser',name:'شرکت دستی نواکو',name_en:'Hand Novaco Co',rd_name:'علی رضایی',liaison_name:'سارا محمدی',liaison_role:'رابط',co_name:'شرکت دستی نواکو',nat_id:'10101234567',reg_no:'12345',eco_code:'41111111111',postal:'1234567890',phone:'02188776655',address:'تهران، خیابان ولیعصر، پلاک ۱۲۰',activity:'فناوری اطلاعات',ceo_name:'رضا کریمی',tech_name:'مهندس نوری',tech_role:'کارشناس فنی',tech_phone:'09123334455',prod_name:'سنسور فشار صنعتی',prod_use:'پایش فشار خط لوله',qty:'۵۰ عدد',deliver_place:'انبار مرکزی',funding:'بودجه داخلی',org:'دانشگاه تهران',faculty:'فنی',field:'مهندسی مکانیک',major:'ساخت',father:'محمد'}[k]||('مقدار دستی '+k);
    }
   });
   if(typeof bindCities==='function')bindCities(box);
   if(typeof showIf==='function')showIf(box);
   // second pass for showIf-revealed requireds
   box.querySelectorAll('.fld[data-req="1"]').forEach(d=>{
    if(d.hidden||d.classList.contains('ro'))return;
    const ty=d.dataset.ty;
    if(ty==='s'){const s=d.querySelector('select'),manual=d.querySelector('[data-city-text]:not([hidden])');if(manual&&!manual.value)manual.value='نمونه دستی شهر';else if(s&&s.selectedIndex<1&&s.options.length>1)s.selectedIndex=1}
    else if(ty==='r'||ty==='y'||ty==='nda'){const i=d.querySelector('input');if(i&&!d.querySelector('input:checked'))i.checked=true}
    else if(ty==='t'||ty==='ta'||ty==='m'||ty==='e'||ty==='nid'||ty==='n'||ty==='pw'){const i=d.querySelector('input,textarea');if(i&&!i.value)i.value=ty==='m'?'09129876543':ty==='e'?'x@co.ir':ty==='nid'?'0011223344':ty==='pw'?'demo1234':'تکمیل دستی'}
    else if(ty==='rl'){const i=d.querySelector('input');if(i&&!i.value){i.value='1000000';i.dispatchEvent(new Event('input',{bubbles:true}))}}
    else if(ty==='d'){const i=d.querySelector('input');if(i&&!i.value)i.value=fa('1404')+'/'+fa('08')+'/'+fa('01')}
    else if(ty==='f'){const i=d.querySelector('input');if(i&&!(i.dataset.bid||i.dataset.fn)){const pdf=['fin_y1','fin_y2','eco_reg_file'].includes(d.dataset.fk);const b=pdf?putPdf():put();i.dataset.fn=pdf?'hand-r6.pdf':'hand-r6.txt';i.dataset.bid=b;const em=d.querySelector('em');if(em)em.textContent=i.dataset.fn}}
    else if(ty==='fm'){const ul=d.querySelector('.fm-list');if(ul){let arr=[];try{arr=JSON.parse(decodeURIComponent(ul.dataset.files||'')||'[]')}catch(e){}if(!arr.length){const b=put();ul.dataset.files=encodeURIComponent(JSON.stringify([b]));ul.innerHTML='<li><span><b>hand-r6.txt</b></span></li>'}}}
    else if(ty==='tb'){d.querySelectorAll('tr').forEach(tr=>{if(tr.rowIndex!==1)return;tr.querySelectorAll('input,select').forEach(i=>{if(i.type==='file')return;if(i.tagName==='SELECT'&&!i.value&&i.options.length>1)i.selectedIndex=1;else if(!i.value&&!i.dataset.cal)i.value='دستی'})})}
   });
   box.dispatchEvent(new Event('input',{bubbles:true}));
   box.dispatchEvent(new Event('change',{bubbles:true}));
  },root);
  // Use real calendar widget on first empty date field
  const cal=await p.$(root+' [data-cal]');
  if(cal){
   const v=await cal.inputValue();
   if(!v){
    await cal.click();
    const day=await p.$('.cal [data-a=calday]');
    if(day)await day.click();
   }
  }
 }

 async function handSubmit(btn){
  await handFill('.frm');
  await A(btn);
  const er=await p.evaluate(()=>[...document.querySelectorAll('.er')].map(e=>e.textContent).filter(Boolean));
  if(er.length)crash('hand submit '+btn+' '+er.slice(0,5).join('|'));
 }

 // Pick calendar via widget + time-range + rial on a small form (nd1) when needed
 async function pickWidgets(){
  const cal=await p.$('.frm [data-cal], .act [data-cal], #md');
  if(cal){await cal.click();const d=await p.$('.cal [data-a=calday]');if(d)await d.click()}
  await p.evaluate(()=>{
   document.querySelectorAll('.tr input').forEach((s,n)=>{s.value=n?'11:45':'10:45'});
   const m=document.querySelector('.money');if(m){m.value='987654321';m.dispatchEvent(new Event('input',{bubbles:true}))}
  });
 }

 // --- Validation: empty required one-by-one + invalid values ---
 async function validationSuite(){
  await out();await adminIn();
  // regs2 via a fresh subsidiary that still needs s2 — use sub hand user after partial, or inject
  const uid=await p.evaluate(()=>{
   const u={id:id('u'),role:'sub',name:'شرکت اعتبارسنجی',user:'valsub',pw:'demo1234',reg:{},pts:0,prof:{},repo:{},s2:0};
   DB.users.push(u);save();return u.id;
  });
  await out();await loginUser('valsub');
  if(await p.evaluate(()=>S.v)!=='s2gate')await p.evaluate(()=>go('s2gate'));
  await handFill('.frm');
  const keys=await p.evaluate(()=>[...document.querySelectorAll('.frm .fld[data-req="1"]:not([hidden])')].filter(d=>['t','ta','s','rl','d'].includes(d.dataset.ty)).map(d=>d.dataset.fk).filter(Boolean).slice(0,5));
  if(keys.length<3)crash('regs2 req keys '+keys.join(','));
  for(const k of keys.slice(0,3)){
   const kept=await p.evaluate(key=>{
    const d=document.querySelector('.frm .fld[data-fk="'+key+'"]');
    const snap={};
    document.querySelectorAll('.frm .fld input,.frm .fld textarea,.frm .fld select').forEach(i=>{if(i.dataset.k&&i.dataset.k!==key)snap[i.dataset.k+(i.dataset.r||'')]=i.type==='checkbox'||i.type==='radio'?i.checked:i.value});
    if(d.dataset.ty==='s'){const s=d.querySelector('select');s.selectedIndex=0}
    else if(d.dataset.ty==='rl'||d.dataset.ty==='t'||d.dataset.ty==='ta'||d.dataset.ty==='d'){const i=d.querySelector('input,textarea');if(i)i.value=''}
    else if(d.dataset.ty==='tb'){d.querySelectorAll('input,select').forEach(i=>{if(i.tagName==='SELECT')i.selectedIndex=0;else if(i.type!=='file')i.value=''})}
    else if(d.dataset.ty==='f'||d.dataset.ty==='fm'){/* leave */}
    return snap;
   },k);
   await A('[data-a=s2save]');
   const preserved=await p.evaluate(({key,snap})=>{
    const d=document.querySelector('.frm .fld[data-fk="'+key+'"]');
    let ok=0,tot=0;
    for(const [sk,sv] of Object.entries(snap||{})){
     tot++;
     const i=[...document.querySelectorAll('.frm [data-k]')].find(el=>(el.dataset.k+(el.dataset.r||''))===sk);
     if(!i)continue;
     const cur=i.type==='checkbox'||i.type==='radio'?i.checked:i.value;
     if(String(cur)===String(sv))ok++;
    }
    return{ok,tot,er:(d&&d.querySelector('.er')||{}).textContent||'',lab:fieldLab(d),v:S.v,bad:!!(d&&d.classList.contains('bad'))};
   },{key:k,snap:kept||{}});
   if(preserved.v!=='s2gate')crash('regs2 left s2gate on bad '+k);
   if(!preserved.er.includes('«')||!preserved.er.includes(preserved.lab.split(' ')[0]))crash('regs2 empty err name '+k+' '+preserved.er);
   if(preserved.tot&&preserved.ok<preserved.tot*0.5)crash('regs2 cleared other fields '+k);
   // restore field for next
   await handFill('.frm');
  }
  mark('regs2 required one-by-one','empty each of 3 keys → named error, focus/scroll, values kept','ok');
  // finish s2 so case views are reachable
  await handFill('.frm');
  await A('[data-a=s2save]');
  if(await p.evaluate(()=>S.v)==='s2gate')crash('valsub s2 finish');

  // fb1 validation on a case form
  const fbCid=await newCase(uid,'fb');
  await jump(fbCid,'m1a');
  await out();await loginUser('valsub');
  await p.evaluate(c=>go('case',{c}),fbCid);
  if(await p.evaluate(()=>S.v)!=='case')crash('fb1 not on case '+await p.evaluate(()=>S.v));
  await handFill('.act .frm');
  const fbKeys=await p.evaluate(()=>[...document.querySelectorAll('.act .frm .fld[data-req="1"]:not([hidden])')].filter(d=>['t','ta','s','rl','d','m','e'].includes(d.dataset.ty)).map(d=>d.dataset.fk).filter(Boolean).slice(0,4));
  for(const k of fbKeys.slice(0,3)){
   await p.evaluate(key=>{
    const d=document.querySelector('.act .frm .fld[data-fk="'+key+'"]');if(!d)return;
    const i=d.querySelector('input:not([type=file]),textarea,select');
    if(!i)return;
    if(i.tagName==='SELECT')i.selectedIndex=0;else i.value='';
   },k);
   await A('[data-a=ufrm]');
   const er=await p.evaluate(key=>{const d=document.querySelector('.act .frm .fld[data-fk="'+key+'"]');return{er:(d&&d.querySelector('.er')||{}).textContent||'',lab:fieldLab(d),v:S.v}},k);
   if(er.v!=='case')crash('fb1 advanced on bad '+k);
   if(!er.er.includes(er.lab)&&!er.er.includes('«'))crash('fb1 err name '+k+' '+er.er);
   await handFill('.act .frm');
  }
  mark('fb1 required one-by-one','3 keys empty → named error, stay on case','ok');

  // tx3 — jump user form
  const taxCid=await newCase(uid,'tax');
  await jump(taxCid,'t14');
  await p.evaluate(c=>go('case',{c}),taxCid);
  await handFill('.act .frm');
  // set ext=خیر so conditional requireds don't explode
  await p.evaluate(()=>{const d=document.querySelector('.act .frm .fld[data-fk=ext]');if(d){const no=[...d.querySelectorAll('input')].find(i=>i.value==='خیر');if(no)no.checked=true;showIf(document.querySelector('.act .frm'))}});
  const txKeys=await p.evaluate(()=>[...document.querySelectorAll('.act .frm .fld[data-req="1"]:not([hidden])')].filter(d=>['t','ta','s','rl','d','m','e','r','y'].includes(d.dataset.ty)).map(d=>d.dataset.fk).filter(Boolean).filter(k=>!['tx_wbs','tx_ext_list','ext'].includes(k)).slice(0,5));
  for(const k of txKeys.slice(0,3)){
   await p.evaluate(key=>{
    const d=document.querySelector('.act .frm .fld[data-fk="'+key+'"]');if(!d)return;
    if(d.dataset.ty==='r'||d.dataset.ty==='y'){d.querySelectorAll('input').forEach(i=>i.checked=false)}
    else{const i=d.querySelector('input:not([type=file]),textarea,select');if(!i)return;if(i.tagName==='SELECT')i.selectedIndex=0;else i.value=''}
   },k);
   await A('[data-a=ufrm]');
   const er=await p.evaluate(key=>{const d=document.querySelector('.act .frm .fld[data-fk="'+key+'"]');return{er:(d&&d.querySelector('.er')||{}).textContent||'',lab:fieldLab(d)}},k);
   if(!er.er.includes(er.lab)&&!er.er.includes('«'))crash('tx3 err name '+k+' '+er.er);
   await handFill('.act .frm');
   await p.evaluate(()=>{const d=document.querySelector('.act .frm .fld[data-fk=ext]');if(d){const no=[...d.querySelectorAll('input')].find(i=>i.value==='خیر');if(no)no.checked=true;showIf(document.querySelector('.act .frm'))}});
  }
  mark('tx3 required one-by-one','3 keys empty → named error','ok');

  // invalid values on a small visible form (regs2 again)
  await out();await loginUser('valsub');
  await p.evaluate(()=>{U().s2=0;save();go('s2gate')});
  await handFill('.frm');
  await p.evaluate(()=>{
   const nid=document.querySelector('[data-k=nat_id]');if(nid)nid.value='123'; // wrong length (not nid type but we also test nid field if any)
   const mail=document.querySelector('[data-ty=e] input, .fld[data-ty=e] input');
   // inject email+mobile fields via temporary check on a synthetic box later
  });
  // dedicated invalid probes via check()
  const inv=await p.evaluate(()=>{
   const box=document.createElement('div');box.className='frm';
   box.innerHTML=
    '<div class="fld" data-fk="nid" data-ty="nid" data-req="1"><label>کد ملی</label><input data-k="nid" value="12345"><small class="er"></small></div>'+
    '<div class="fld" data-fk="mail" data-ty="e" data-req="1"><label>ایمیل</label><input data-k="mail" value="badmail"><small class="er"></small></div>'+
    '<div class="fld" data-fk="mob" data-ty="m" data-req="1"><label>همراه</label><input data-k="mob" value="08111111111"><small class="er"></small></div>'+
    '<div class="fld" data-fk="cap" data-ty="rl" data-req="1"><label>سرمایه</label><input class="money" data-k="cap" value="۱۲۳abc"><small class="er"></small></div>';
   document.body.appendChild(box);
   const r=check(box);
   const msgs=[...box.querySelectorAll('.er')].map(e=>e.textContent);
   const focus=box.querySelector('.bad')&&box.querySelector('.bad').contains(document.activeElement);
   box.remove();
   return{r,msgs,focus};
  });
  if(inv.r!==null)crash('invalid should fail');
  if(!inv.msgs.some(m=>/کد ملی|۱۰ رقمی/.test(m)))crash('nid msg '+inv.msgs.join('|'));
  if(!inv.msgs.some(m=>/ایمیل/.test(m)))crash('email msg '+inv.msgs.join('|'));
  if(!inv.msgs.some(m=>/۰۹|همراه/.test(m)))crash('mobile msg '+inv.msgs.join('|'));
  if(!inv.msgs.some(m=>/فقط رقم|سرمایه/.test(m)))crash('rial msg '+inv.msgs.join('|'));
  if(!inv.focus)crash('invalid no focus');
  mark('invalid values','nid length, email @, mobile 09, rial letters','ok');
  await out();await adminIn();
 }

 // --- Hand registrations ---
 async function handRegs(){
  // subsidiary 1003
  await out();
  await A('[data-r=sub]');
  await p.fill('#sq','شرکت تابعه نمونه ۳ (معدن)');
  await p.fill('#sc','1003');await p.fill('#sp','1234');
  await A('[data-a=sublogin]');
  // hand type every regc field (name locked)
  await p.fill('[data-k=rd_name]','کاوه معدنی');
  await p.fill('[data-k=mob]','09121112233');
  await p.fill('[data-k=mail]','kaveh@mine.co.ir');
  await p.fill('[data-k=liaison_name]','لیلا رابط');
  await p.fill('[data-k=liaison_role]','کارشناس هماهنگی');
  await p.fill('[data-k=mob2]','09124445566');
  await p.fill('[data-k=liaison_mail]','leila@mine.co.ir');
  await p.check('[data-fk=sub_kb] input[value="بله"]');
  await p.fill('[data-k=sub_kb_items]','پمپ فرایندی');
  await p.check('[data-fk=sub_act] input[value="سایر"]');
  await p.fill('[data-k=sub_act_d]','بازرگانی مواد معدنی');
  await p.fill('[data-k=pw]','demo1234');
  await A('[data-a=regsend]');
  await otp(false);
  await handFill('.frm');
  // calendar + rial already in handFill; ensure capital via rial widget
  await p.evaluate(()=>{const m=document.querySelector('[data-k=capital]');if(m){m.value='5500000000';m.dispatchEvent(new Event('input',{bubbles:true}))}});
  const cal=await p.$('[data-k=reg_date]');
  if(cal){await cal.click();const d=await p.$('.cal [data-a=calday]');if(d)await d.click()}
  await A('[data-a=s2save]');
  if(await p.evaluate(()=>S.v)==='s2gate')crash('sub3hand s2 '+(await p.evaluate(()=>[...document.querySelectorAll('.er')].map(e=>e.textContent).filter(Boolean).join('|'))));
  ids.sub3=await p.evaluate(()=>U().id);
  mark('subsidiary hand registration','1003 → typed regc → OTP → hand regs2 (cal/rl) → dash','ok');
  await out();

  // knowledge-based
  await A('[data-r=kb]');
  await p.fill('[data-k=name]','شرکت دانش‌بنیان پرتو');
  await p.fill('[data-k=rd_name]','مینا احمدی');
  await p.fill('[data-k=mob]','09125556677');
  await p.fill('[data-k=mail]','mina@parto.ir');
  await p.fill('[data-k=liaison_name]','حسین قاسمی');
  await p.fill('[data-k=liaison_role]','مدیر پروژه');
  await p.fill('[data-k=mob2]','09126667788');
  await p.fill('[data-k=liaison_mail]','hossein@parto.ir');
  await p.fill('[data-k=user]','kb2hand');
  await p.fill('[data-k=pw]','demo1234');
  await A('[data-a=regsend]');
  await otp(false);
  await handFill('.frm');
  await A('[data-a=s2save]');
  if(await p.evaluate(()=>S.v)!=='wait')crash('kb2 wait');
  ids.kb2=await p.evaluate(()=>U().id);
  await out();await adminIn();
  await A('[data-a=uask][data-k=userok][data-u="'+ids.kb2+'"]');await A('[data-a=userok][data-u="'+ids.kb2+'"]');
  mark('knowledge-based hand registration','typed regc → OTP → regs2 → wait → admin approve','ok');
  await out();

  // faculty + profile
  await A('[data-r=fac]');
  await p.fill('[data-k=name]','دکتر نرگس جلالی');
  await p.fill('[data-k=name_en]','Narges Jalali');
  await p.fill('[data-k=nid]','0076543210');
  await p.fill('[data-k=org]','دانشگاه صنعتی شریف');
  await p.fill('[data-k=faculty]','مهندسی برق');
  await p.fill('[data-k=field]','الکترونیک');
  await p.fill('[data-k=major]','مدارهای مجتمع');
  await p.check('input[name=pos][value="هیئت علمی"]');
  await p.selectOption('[data-k=rank]','دانشیار');
  await p.fill('[data-k=mob]','09127778899');
  await p.fill('[data-k=mail]','jalali@sharif.ac.ir');
  await p.fill('[data-k=user]','fac2hand');
  await p.fill('[data-k=pw]','demo1234');
  await A('[data-a=regsend]');
  await otp(true);
  if(await p.evaluate(()=>S.v)!=='dash')crash('fac2 dash');
  await A('[data-a=prof]');
  await handFill('.frm');
  // table add-row + file
  if(await p.$('[data-a=addrow]'))await A('[data-fk=edu] [data-a=addrow]');
  const facFile=await p.$('[data-fk=fac_doc] input[type=file]');
  if(facFile)await facFile.setInputFiles(FIX);
  await A('[data-a=profsave]');
  if(await p.evaluate(()=>S.v)!=='wait')crash('fac2 wait after profile');
  ids.fac2=await p.evaluate(()=>U().id);
  await out();await adminIn();
  await A('[data-a=uask][data-k=userok][data-u="'+ids.fac2+'"]');await A('[data-a=userok][data-u="'+ids.fac2+'"]');
  mark('faculty hand registration + profile','typed regf → OTP → hand pfac (table/file) → approve','ok');
  await out();await adminIn();
 }

 // Drive user form steps with handFill instead of sample
 async function handDrive(cid,opts){
  opts=opts||{};
  await p.evaluate(c=>go('acase',{c}),cid);
  for(let i=0;i<80;i++){
   const s=await p.evaluate(()=>{const c=DB.cases.find(x=>x.id===S.c);const st=stepOf(c);return{id:st.id,a:st.a,k:st.k}});
   if(s.k==='end')return s.id;
   if(opts.stopAt&&s.id===opts.stopAt)return s.id;
   const before=s.id;
   if(opts.choose&&opts.choose[s.id]!=null){
    const idx=opts.choose[s.id];
    if(s.a==='u'&&s.k==='dec')await A('[data-a=udec][data-i="'+idx+'"]');
    else await A('[data-a=adec][data-i="'+idx+'"]');
   }else if(s.k==='chat'){
    await asUser(cid,async()=>{await p.fill('#chatt','پاسخ دستی شرکت');await A('[data-a=chatsend]')});
    await p.fill('#chatt','پیام دستی نواکو');await A('[data-a=chatsend]');
    await A('[data-a=adec][data-i="'+(opts.chat||0)+'"]');
   }else if(s.a==='u'&&s.k==='form'){
    await asUser(cid,async()=>{
     await handFill('.act .frm');
     await pickWidgets();
     if(s.id==='t11b')await p.fill('[data-k=etebar_secret]','test-only-secret-1405');
     await A('[data-a=ufrm]');
     if(s.id==='t11b')await p.waitForFunction(()=>currentCase().cur!=='t11b');
     const er=await p.evaluate(()=>[...document.querySelectorAll('.er')].map(e=>e.textContent).filter(Boolean));
     if(er.length)crash('hand form '+s.id+' '+er.slice(0,4).join('|'));
    });
   }else if(s.a==='u'&&s.k==='dec')await A('[data-a=udec][data-i="0"]');
   else if(s.a==='u')await A('[data-a=uvid]');
   else if(s.k==='meet'){
    await p.evaluate(()=>{
     document.querySelector('#md').value='۱۴۰۵/۰۹/۱۰';
     const set=(k,v)=>{const s=document.querySelector('.act [data-part="'+k+'"]');if(s)s.value=v};
     set('from','10:00');set('to','11:30');
     const place=document.querySelector('#mp');if(place)place.value='دفتر نواکو';
     const n=document.querySelector('#anote');if(n)n.value='جلسه دستی';
    });
    await A('[data-a=mset]');await A('[data-a=ado]');
   }else if(s.k==='do')await A('[data-a=ado]');
   else if(s.k==='dec'||s.k==='review')await A('[data-a=adec][data-i="0"]');
   else if(s.k==='form'){await handFill('.act .frm');await A('[data-a=afrm]')}
   else if(s.k==='team'){await p.check('.tm');await p.fill('#glink','https://ble.ir/join/x');await A('[data-a=ateam]')}
   else if(s.k==='pick')await A('[data-a=ado]');
   else if(s.a==='x'){
    await out();await loginUser('ex1');
    await handFill('[data-c="'+cid+'"] .frm');
    await A('[data-a=xsend][data-c="'+cid+'"]');
    await out();await adminIn();await p.evaluate(c=>go('acase',{c}),cid);
   }else crash('hand stuck '+s.id+' '+s.k);
   const now=await p.evaluate(()=>{const c=DB.cases.find(x=>x.id===S.c);return stepOf(c).id});
   if(now===before)crash('hand no advance '+before);
   if(opts.stopAt&&now===opts.stopAt)return now;
  }
  crash('hand loop');
 }

 async function handServices(){
  await out();await adminIn();
  const uid=ids.sub3||ids.sub;

  // foresight three branches — hand first form then drive rest with handDrive
  for(const [label,idx] of [['EPC',0],['production',1],['investment',2]]){
   const cid=await newCase(uid,'fore');
   const end=await handDrive(cid,{choose:{o0:idx}});
   if(end!=='xok')crash('fore '+label+' '+end);
   mark('foresight '+label+' hand','typed questionnaire (no sample) → xok','ok');
  }

  // first-batch M1 to Table 1 (m1d)
  const m1=await newCase(uid,'fb');
  const m1at=await handDrive(m1,{choose:{f0:0},stopAt:'m1d'});
  if(m1at!=='m1d')crash('fb M1 stop '+m1at);
  mark('first-batch M1 hand to Table 1','f0 client → hand fb1 → … → m1d','ok');

  // M2 contractor
  const m2=await newCase(ids.kb2||ids.kb,'fb');
  const m2end=await handDrive(m2,{choose:{f0:1}});
  if(m2end!=='xok')crash('fb M2 '+m2end);
  mark('first-batch M2 hand','contractor path hand-filled → xok','ok');

  // tax to method choice t8
  const tax=await newCase(uid,'tax');
  const taxAt=await handDrive(tax,{stopAt:'t8'});
  if(taxAt!=='t8')crash('tax method '+taxAt);
  mark('tax credit hand to method choice','hand forms → t8 method dec','ok');

  // call apply (faculty)
  await out();await loginUser('fac2hand');
  await A('[data-a=calls]');
  await A('[data-a=apply]');
  if(await p.evaluate(()=>S.v)!=='case')crash('fac call apply');
  mark('call apply hand','faculty apply opens case','ok');
  await out();await adminIn();

  // investment
  const inv=await newCase(uid,'inv');
  // unlock gate already from prior services for sub3
  const invEnd=await handDrive(inv,{});
  if(invEnd!=='xok'&&invEnd!=='xrej')crash('inv '+invEnd);
  mark('investment hand','hand inv form + invx staff → end','ok');
 }

 async function midFlowReloads(){
  await out();await adminIn();
  const uid=ids.sub3||ids.sub;
  const svcs=['fore','fb','tax'];
  for(const svc of svcs){
   const cid=await newCase(uid,svc);
   const steps=await p.evaluate(s=>SV[s].st.filter(x=>x.k==='form'||x.k==='dec').map(x=>x.id).slice(0,3),svc);
   const n0=await p.evaluate(()=>DB.cases.length);
   for(const step of steps){
    await jump(cid,step);
    await p.evaluate(c=>{const cs=DB.cases.find(x=>x.id===c);cs.dr=cs.dr||{};cs.dr[cs.cur]={hand_mark:'ر۶-'+cs.cur,note:'پیش‌نویس'};save()},cid);
    const before=await p.evaluate(c=>{const cs=DB.cases.find(x=>x.id===c);return{cur:cs.cur,dr:cs.dr&&cs.dr[cs.cur],n:DB.cases.filter(x=>x.id===c).length}},cid);
    await p.reload();
    const after=await p.evaluate(c=>{const cs=DB.cases.find(x=>x.id===c);return{cur:cs.cur,dr:cs.dr&&cs.dr[cs.cur],n:DB.cases.filter(x=>x.id===c).length,all:DB.cases.length}},cid);
    if(after.cur!==before.cur)crash(svc+' reload cur '+JSON.stringify({before,after}));
    if(JSON.stringify(after.dr)!==JSON.stringify(before.dr))crash(svc+' reload draft');
    if(after.n!==1)crash(svc+' duplicate case');
   }
   const n1=await p.evaluate(()=>DB.cases.length);
   if(n1<n0)crash(svc+' cases vanished');
   mark(svc+' mid-flow reload×3','3 steps: cur+draft persist, no duplicate','ok');
  }
  await out();await adminIn();
 }

 async function phoneSuite(){
  await p.setViewportSize({width:390,height:800});
  await out();
  // registration fragment: login existing hand user
  await loginUser('1003');
  if((await ox())>8)crash('phone dash overflow');
  // table form: need n1 or open pfac-like — use need case
  const nid=await newCase(ids.sub3,'need');
  await jump(nid,'n1');
  await p.evaluate(c=>go('case',{c}),nid);
  await handFill('.act .frm');
  await pickWidgets();
  if(await p.$('[data-a=addrow]'))await A('[data-a=addrow]');
  if((await ox())>8)crash('phone table form overflow');
  await A('[data-a=ufrm]');
  mark('phone 390 registration/dash + table form','who usable, add-row, no h-scroll','ok');

  // first-batch M1 to Table 1
  await out();await adminIn();
  const m1=await newCase(ids.sub3,'fb');
  const at=await handDrive(m1,{choose:{f0:0},stopAt:'m1d'});
  if(at!=='m1d')crash('phone m1 '+at);
  if((await ox())>12)crash('phone m1 overflow');
  mark('phone 390 first-batch M1 to Table 1','hand to m1d, usable','ok');

  // chat loop
  const chatC=await newCase(ids.sub3,'kbp');
  await jump(chatC,'k9');
  await p.evaluate(c=>go('acase',{c}),chatC);
  await asUser(chatC,async()=>{
   await p.fill('#chatt','پیام تلفن همراه');
   await A('[data-a=chatsend]');
   if((await ox())>12)crash('phone chat overflow');
  });
  await p.fill('#chatt','پاسخ نواکو موبایل');await A('[data-a=chatsend]');
  await A('[data-a=adec][data-i="0"]');
  mark('phone 390 chat loop','messages + end option, no h-scroll','ok');

  await p.setViewportSize({width:1280,height:900});
  await out();await adminIn();
 }

 // ---- run ----
 await validationSuite();
 await handRegs();
 await handServices();
 await midFlowReloads();
 await phoneSuite();

 res.r6={paths,count:paths.length};
 await out();
 return paths;
};
