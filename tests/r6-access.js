// Round 6 WP-A — unlimited requests, s2 file errors, call gating, reminder flags.
module.exports=async function runR6Access(H){
 const {p,A,crash,out,loginUser,adminIn,otp,s2save}=H;
 const toast=async()=>p.evaluate(()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | '));

 if(await p.$('[data-a=out]'))await out();
 await loginUser('sub1');
 if(await p.evaluate(()=>S.v)!=='dash')crash('r6 sub dash');
 await A('[data-a=start][data-s=inv]');
 if(await p.evaluate(()=>S.v)!=='case')crash('r6 first inv');
 await A('[data-a=dash]');
 const openInv=await p.evaluate(()=>({
  inv:DB.cases.filter(c=>c.uid===U().id&&c.svc==='inv').length,
  startInv:!!document.querySelector('[data-a=start][data-s=inv]'),
  startKbp:!!document.querySelector('[data-a=start][data-s=kbp]'),
  startTax:!!document.querySelector('[data-a=start][data-s=tax]'),
  startFore:!!document.querySelector('[data-a=start][data-s=fore]'),
  startNeed:!!document.querySelector('[data-a=start][data-s=need]'),
  startFb:!!document.querySelector('[data-a=start][data-s=fb]')
 }));
 if(openInv.inv<1||!openInv.startInv||!openInv.startKbp||!openInv.startTax||!openInv.startFore||!openInv.startNeed||!openInv.startFb)
  crash('r6 locked services '+JSON.stringify(openInv));
 await A('[data-a=start][data-s=inv]');
 await A('[data-a=dash]');
 await A('[data-a=start][data-s=inv]');
 const invN=await p.evaluate(()=>DB.cases.filter(c=>c.uid===U().id&&c.svc==='inv').length);
 if(invN<3)crash('r6 third inv '+invN);
 await A('[data-a=dash]');
 await A('[data-a=start][data-s=kbp]');
 await A('[data-a=dash]');
 const hadFore=await p.evaluate(()=>DB.cases.some(c=>c.uid===U().id&&c.svc==='fore'));
 if(!hadFore){await A('[data-a=start][data-s=fore]');await A('[data-a=dash]')}
 await A('[data-a=start][data-s=fore]');
 const foreToast=await toast();
 if(!foreToast.includes('برای آینده‌پژوهی قبلاً درخواست ثبت شده است'))crash('r6 foresight once '+foreToast);
 await out();

 await adminIn();
 await A('[data-a=atab][data-t=subs]');
 if(!(await p.$('#skbp'))||!(await p.$('#stax')))crash('r6 missing kbp/tax flags');
 await p.fill('#snm','شرکت تابعه آزمون پرچم');
 await p.fill('#scd','1903');await p.fill('#spw','1234');
 await p.check('#sinv');await p.check('#skbp');await p.check('#stax');
 await A('[data-a=newsub]');
 await out();
 await A('[data-r=sub]');
 await p.fill('#sq','شرکت تابعه آزمون پرچم');
 await p.fill('#sc','1903');await p.fill('#sp','1234');
 await A('[data-a=sublogin]');
 if(await p.evaluate(()=>S.v)!=='reg')crash('r6 sublogin '+(await p.evaluate(()=>[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | '))));
 await A('[data-a=fill]');await p.fill('[data-k=user]','subr6');await A('[data-a=regsend]');await otp(false);
 if(await p.evaluate(()=>S.v)!=='s2gate')crash('r6 sub s2 gate');
 await A('[data-a=fill]');
 if(await p.locator('[data-a=s2next]:visible').count())await p.click('[data-a=s2next]');
 await p.evaluate(()=>{
  const i=document.querySelector('[data-fk=fin_y1] input[type=file]');
  const bid=putBlob('photo.jpg','data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=');
  i.dataset.fn='photo.jpg';i.dataset.bid=bid;
  const em=i.parentNode.querySelector('em');if(em)em.textContent='photo.jpg';
 });
 const kept=await p.inputValue('[data-k=nat_id]').catch(()=>'');
 await p.click('[data-a=s2save]');await p.waitForTimeout(40);
 const jpgToast=await toast();
 if(!jpgToast.includes('فایل باید PDF یا ZIP باشد'))crash('r6 jpg toast '+jpgToast);
 if(await p.evaluate(()=>S.v)!=='s2gate')crash('r6 jpg left the form');
 if(kept && (await p.inputValue('[data-k=nat_id]').catch(()=>kept))!==kept)crash('r6 jpg discarded form');
 await p.evaluate(()=>{
  for(const k of ['fin_y1','fin_y2']){
   const i=document.querySelector('[data-fk='+k+'] input[type=file]');
   if(!i)continue;
   const bid=putBlob('sheet.pdf','data:application/pdf;base64,JVBERi0xLjAK');
   i.dataset.fn='sheet.pdf';i.dataset.bid=bid;
   const em=i.parentNode.querySelector('em');if(em)em.textContent='sheet.pdf';
  }
 });
 await s2save();
 if(await p.evaluate(()=>S.v)!=='dash')crash('r6 s2 saved');
 const reminder=await p.evaluate(()=>({
  banner:document.body.innerText.includes('یادآوری درخواست‌ها'),
  locked:document.body.innerText.includes('سایر خدمات قفل است'),
  tax:!!document.querySelector('[data-a=start][data-s=tax]'),
  kbp:!!document.querySelector('[data-a=start][data-s=kbp]')
 }));
 if(!reminder.banner||reminder.locked||!reminder.tax||!reminder.kbp)crash('r6 reminder '+JSON.stringify(reminder));
 await A('[data-a=start][data-s=tax]');
 if(await p.evaluate(()=>S.v)!=='case')crash('r6 tax while inv flag');
 await out();
};
