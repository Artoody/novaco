'use strict';
const {chromium}=require('playwright');
require('./auto-review');
const fs=require('fs');
const path=require('path');
const root=path.join(__dirname,'..');
const out=path.join(root,'reports','agent6-fore-kb-shots');
fs.mkdirSync(out,{recursive:true});

(async()=>{
 const browser=await chromium.launch();
 const page=await (await browser.newContext({viewport:{width:1280,height:900}})).newPage();
 page.setDefaultTimeout(15000);
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e.message||e)));
 page.on('dialog',d=>d.accept('admin'));
 await page.goto('file://'+path.join(root,'dist','novaco-portal-demo.html').replace(/\\/g,'/'));
 const A=sel=>page.locator(sel).first().click();

 const labels=await page.evaluate(()=>{
  const box=document.createElement('div');
  box.innerHTML=formHTML('fb3',{},null,{});
  return {name:box.textContent.includes('نام محصول'),brand:box.textContent.includes('نام تجاری محصول'),domain:box.textContent.includes('حوزه کاربرد'),old:box.textContent.includes('نام فنی محصول'),rep:FORMS.rep.s[0][2].map(f=>f[0])};
 });
 if(!labels.name||!labels.brand||!labels.domain||labels.old||labels.rep.includes('خلاصه')) throw new Error('labels '+JSON.stringify(labels));

 await page.evaluate(()=>{
  const owner={id:'ua',role:'sub',name:'شرکت نمونه',user:'demoa',pw:'x',reg:{name:'شرکت نمونه',mob:'09120000000'},s2:1,prof:{done:1,s2:1},pts:0,plog:[],ast:'ok'};
  const other={id:'ub',role:'kb',name:'شرکت دیگر',user:'demob',pw:'x',reg:{name:'شرکت دیگر',mob:'09120000001'},s2:1,prof:{done:1,s2:1},pts:0,plog:[],ast:'ok'};
  if(!DB.users.find(x=>x.id==='ua'))DB.users.push(owner);
  if(!DB.users.find(x=>x.id==='ub'))DB.users.push(other);
  save();
 });

 await page.evaluate(()=>{setMe('ua');go('dash')});
 const fore=await page.evaluate(()=>caseNew('ua','fore').id);
 await page.evaluate(c=>go('case',{c}),fore);
 await A('[data-a=udec][data-i="0"]');
 await page.waitForFunction(()=>currentCase().cur==='o_epc');
 await A('.act [data-a=fill]');
 await page.locator('.act [data-fk=epc_q1] textarea').fill('پاسخ قابل مشاهده برای شرکت');
 await A('[data-a=ufrm]');
 await page.waitForFunction(()=>currentCase().cur==='o2');
 const own=await page.evaluate(()=>({
  quest:document.body.innerText.includes('پرسشنامه ارسال‌شده'),
  answer:document.body.innerText.includes('پاسخ قابل مشاهده برای شرکت'),
  hidden:document.body.innerText.includes('فقط برای کارشناسان نواکو قابل مشاهده است')
 }));
 if(!own.quest||!own.answer||own.hidden) throw new Error('applicant questionnaire '+JSON.stringify(own));
 await page.screenshot({path:path.join(out,'fore-own-questionnaire-1280.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:path.join(out,'fore-own-questionnaire-390.png'),fullPage:true});
 await page.setViewportSize({width:1280,height:900});

 await page.evaluate(c=>{
  setMe('admin');
  const cs=DB.cases.find(x=>x.id===c);
  cs.cur='o4';cs.vis=[...new Set([...(cs.vis||[]),'o2','o3','o4'])];
  save();go('acase',{c});
 },fore);
 if(await page.locator('.act [data-fk=rep_1]').count()) throw new Error('summary field still present');
 await A('.act [data-a=fill]');
 await A('[data-a=afrm]');
 await page.waitForFunction(c=>DB.cases.find(x=>x.id===c).cur==='xok',fore);

 await page.evaluate(c=>{setMe('ua');go('case',{c})},fore);
 const done=await page.evaluate(()=>({
  file:!![...document.querySelectorAll('a')].find(a=>a.textContent.includes('دانلود سند آینده‌پژوهی و نقشه راه')),
  quest:document.body.innerText.includes('پرسشنامه ارسال‌شده')
 }));
 if(!done.file||!done.quest) throw new Error('deliverable '+JSON.stringify(done));
 await page.screenshot({path:path.join(out,'fore-deliverable-1280.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:path.join(out,'fore-deliverable-390.png'),fullPage:true});
 await page.setViewportSize({width:1280,height:900});

 await page.evaluate(c=>{setMe('ub');go('case',{c})},fore);
 if(!(await page.innerText('body')).includes('پرونده پیدا نشد')) throw new Error('unrelated company opened foresight case');

 const kbp=await page.evaluate(()=>{
  setMe('admin');
  const id=caseNew('ua','kbp').id;
  const cs=DB.cases.find(x=>x.id===id);
  cs.d.k4={kb_products:[['کالای ساختگی','برند ساختگی','شرح محصول ساختگی','مشخصات کمی','پیچیدگی','۱۰۰۰','خیر']]};
  cs.cur='k4b';cs.vis=['k2','k2b','k4','k4b'];
  save();go('acase',{c:id});
  return id;
 });
 const form1=await page.evaluate(()=>({
  sheet:!!document.querySelector('.submitted-sheet table.vt'),
  product:document.body.innerText.includes('کالای ساختگی'),
  title:document.body.innerText.includes('فرم ۱ ارسال‌شده'),
  row:document.querySelector('.submitted-sheet table.vt tbody tr')&&getComputedStyle(document.querySelector('.submitted-sheet table.vt tbody tr')).display
 }));
 if(!form1.sheet||!form1.product||!form1.title||form1.row==='none') throw new Error('form1 '+JSON.stringify(form1));
 await page.screenshot({path:path.join(out,'kbp-form1-review-1280.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:path.join(out,'kbp-form1-review-390.png'),fullPage:true});
 const form1m=await page.evaluate(()=>({
  product:document.body.innerText.includes('کالای ساختگی'),
  row:document.querySelector('.submitted-sheet table.vt tbody tr')&&getComputedStyle(document.querySelector('.submitted-sheet table.vt tbody tr')).display,
  height:document.querySelector('.submitted-sheet table.vt')&&document.querySelector('.submitted-sheet table.vt').getBoundingClientRect().height
 }));
 if(!form1m.product||form1m.row==='none'||!(form1m.height>0)) throw new Error('form1 mobile '+JSON.stringify(form1m));

 if(errors.length) throw new Error(errors.join(' | '));
 console.log(JSON.stringify({ok:true,fore,kbp,shots:out}));
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
