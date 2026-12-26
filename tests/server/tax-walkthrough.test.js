'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
require('../auto-review');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');

const password='tax-walkthrough-fixture';
const write=(app,method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const session=async(app,username)=>{
 const response=await write(app,'POST','/api/login',{username,password});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const state=async(app,cookie)=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
const patch=(app,cookie,collection,id,version,data)=>write(app,'PATCH','/api/records',{collection,id,version,data},cookie);
const now=()=>new Date().toISOString();
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const tech='سخت‌افزارهای برق و الکترونیک، تجهیزات پزشکی، لیزر و فوتونیک';
async function safeListen(app){
 for(const port of [18280,18281,18282,18283,18284,18285,18286,18287]){
  try{return await app.listen({host:'127.0.0.1',port})}catch(error){if(error.code!=='EADDRINUSE')throw error}
 }
 throw new Error('no free loopback port');
}
async function upload(app,cookie,name,mime,buffer,caseId){
 const boundary='walk-file';
 const payload=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),buffer,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 return app.inject({method:'POST',url:'/api/files'+(caseId?'?caseId='+encodeURIComponent(caseId):''),headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
}
function insertCase(db,id,owner,cur,data={}){
 db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,'tax',owner,cur,JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:[cur],...data}),now(),now());
 db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner);
}
const readyPrep=()=>({branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['پژوهشگر','ایرانی','0012345678','برق','کارشناسی','کارشناس','الکترونیک','12']],goods:[['کالا','شرح']],equipment:[['تجهیز','1','مشخصات','آزمایشگاه']]});
const internalForm=imgs=>({
 tx_title:'پروژه بازبینی',tx_exec:'کل یا بخش عمده توسط خود شرکت انجام می‌شود.',tx_year:'1405',tx_tech:tech,tx_sub:'الکترونیک',tx_priority:'اولویت آزمون',tx_ind:'صنایع الکترونیک و نیمه‌رساناها',
 tx_tech_name:'مدیر فنی',tx_tech_phone:'09120000000',tx_ptype:'محصول جدید',
 tx_goal:'تولید محصول جدید یا ارتقاء محصولات موجود',tx_reg_type:'ساخت و تولید نمونه اولیه',
 tx_problem:'مسئله',tx_output:'خروجی',tx_commerc:'تجاری',tx_national:'ملی',tx_tech_acts:'اقدام',tx_challenges:'چالش',
 tx_innov_co:'نوآوری شرکت',tx_innov_ir:'نوآوری کشور',tx_imgs:imgs,tx_id_card:imgs&&imgs[0],
 tx_wbs:[['1','فعالیت','100','خود شرکت','1405/01/01','1405/06/01','3','4','مطالعاتی']],tx_scale:'مطالعاتی',tx_trl_s:'3',tx_start:'1405/01',tx_trl_e:'4',tx_end:'1405/06',
 tx_cbs:[['اجاره فضا','اجاره آزمایشگاه','1','1000','0','1000']]
});

async function accounts(app){
 const hash=await passwordHash(password);
 const terms={termsAt:now(),termsVersion:'r3-demo-1'};
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{},...terms});
 addAccount(app.db,{id:'fresh',username:'fresh',kind:'user',role:'sub',name:'شرکت تعهد',passwordHash:hash,data:{s2:1,reg:{name:'شرکت تعهد',mob:'09120000021'},s2d:{nat_id:'10101234567',ceo:[['مدیر تعهد','0012345678']]}},...terms});
 addAccount(app.db,{id:'ready',username:'ready',kind:'user',role:'sub',name:'شرکت آماده',passwordHash:hash,data:{s2:1,reg:{name:'شرکت آماده'},taxPrep:readyPrep()},...terms});
 addAccount(app.db,{id:'other',username:'other',kind:'user',role:'sub',name:'شرکت دیگر',passwordHash:hash,data:{s2:1,reg:{name:'شرکت دیگر'},taxPrep:readyPrep()},...terms});
 addAccount(app.db,{id:'taxstaff',username:'taxstaff',kind:'staff',role:'unit',name:'کارشناس اعتبار',passwordHash:hash,data:{perm:{tax:'expert'}},...terms});
}

async function signin(page,url,user){
 await page.goto(url);
 await page.locator('header [data-a=login]').click();
 await page.fill('#lu',user);
 await page.fill('#lp',password);
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>ME);
}

test('W02 reviewer can open the signed commitment before approval',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'tax-walk-commit-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 const owner=await session(app,'fresh');
 const staff=await session(app,'taxstaff');
 const other=await session(app,'other');
 const pdf=await upload(app,owner,'signed.pdf','application/pdf',Buffer.from('%PDF-1.0\nsigned'));
 assert.equal(pdf.statusCode,201,pdf.body);
 const fileId=pdf.json().id;
 let version=(await state(app,owner)).users.find(u=>u.id==='fresh').version;
 assert.equal((await patch(app,owner,'users','fresh',version,{taxPrep:{branch:'none',commitmentFile:fileId}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/files/'+fileId,headers:{cookie:staff}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/files/'+fileId,headers:{cookie:other}})).statusCode,403);

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const staffPage=await browser.newPage({viewport:{width:1280,height:900}});
 await signin(staffPage,url,'taxstaff');
 await staffPage.waitForSelector('[data-tax=commitment-row][data-u=fresh]');
 const link=staffPage.locator('[data-tax=commitment-row][data-u=fresh] a[download]');
 await link.waitFor();
 assert.match(await link.innerText(),/signed\.pdf/);
 const href=await link.getAttribute('href');
 assert.equal((await staffPage.request.get(new URL(href,url).href)).status(),200);
 staffPage.on('dialog',dialog=>dialog.accept('مهر ناخوانا'));
 await staffPage.locator('[data-a=taxdecide][data-k=rejected][data-u=fresh]').click();
 await staffPage.waitForFunction(()=>!document.querySelector('[data-tax=commitment-row][data-u=fresh]'));
 assert.equal((await state(app,owner)).users.find(u=>u.id==='fresh').taxPrep.commitmentStatus,'rejected');
 assert.equal((await state(app,owner)).users.find(u=>u.id==='fresh').taxPrep.commitmentReason,'مهر ناخوانا');
});

test('W13 submitted tax forms and attachments stay visible to authorized reviewers',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'tax-walk-review-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 insertCase(app.db,'tax-review','ready','t14');
 const owner=await session(app,'ready');
 const staff=await session(app,'taxstaff');
 const other=await session(app,'other');
 const image=await upload(app,owner,'schematic.png','image/png',png,'tax-review');
 assert.equal(image.statusCode,201,image.body);
 const imgId=image.json().id;
 const sent=await patch(app,owner,'cases','tax-review',1,{cur:'t16',d:{t14:internalForm([imgId])}});
 assert.equal(sent.statusCode,200,sent.body);
 assert.equal((await app.inject({url:'/api/files/'+imgId,headers:{cookie:staff}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/files/'+imgId,headers:{cookie:other}})).statusCode,403);
 const staffCase=(await state(app,staff)).cases.find(c=>c.id==='tax-review');
 assert.equal(staffCase.d.t14.tx_title,'پروژه بازبینی');
 assert.equal(staffCase.dr?.t14,undefined);

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const staffBox=await browser.newContext({viewport:{width:1280,height:900}});
 const staffPage=await staffBox.newPage();
 await signin(staffPage,url,'taxstaff');
 await staffPage.locator('[data-a=acase][data-c=tax-review]').click();
 await staffPage.waitForSelector('details.submitted-sheet');
 assert.match(await staffPage.locator('details.submitted-sheet').innerText(),/پروژه بازبینی/);
 const fileLink=staffPage.locator('[data-tax=submitted-files] a[download], details.submitted-sheet a[download]').first();
 await fileLink.waitFor();
 assert.equal((await staffPage.request.get(new URL(await fileLink.getAttribute('href'),url).href)).status(),200);
 assert.equal(await staffPage.locator('.frm[data-f=tx3]').count(),0);

 const ownerBox=await browser.newContext({viewport:{width:390,height:844}});
 const ownerPage=await ownerBox.newPage();
 await signin(ownerPage,url,'ready');
 await ownerPage.evaluate(()=>go('case',{c:'tax-review'}));
 await ownerPage.waitForSelector('details.submitted-sheet');
 assert.match(await ownerPage.locator('details.submitted-sheet').innerText(),/پروژه بازبینی/);

 const otherBox=await browser.newContext({viewport:{width:1280,height:900}});
 const otherPage=await otherBox.newPage();
 await signin(otherPage,url,'other');
 await otherPage.evaluate(()=>go('case',{c:'tax-review'}));
 await otherPage.waitForFunction(()=>document.body.innerText.includes('پرونده پیدا نشد'));

 const version=(await state(app,staff)).cases.find(c=>c.id==='tax-review').version;
 assert.equal((await patch(app,staff,'cases','tax-review',version,{cur:'t17'})).statusCode,200);
 await staffPage.waitForFunction(()=>currentCase()?.cur==='t17');
 assert.match(await staffPage.locator('details.submitted-sheet').innerText(),/پروژه بازبینی/);
});

test('W15 an appeal opens only after a recorded rejection, once per case',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'tax-walk-appeal-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 insertCase(app.db,'tax-pass','ready','t23',{vis:['t14','t16','t13','t17','t18','t20','t22','t23'],d:{t20:{eval_round:'1',tx5_result:'تایید',tx5_3:'مثبت'}}});
 insertCase(app.db,'tax-visit','ready','t22',{vis:['t18','t20','t22'],d:{}});
 insertCase(app.db,'tax-fail','ready','t22',{vis:['t18','t20','t22'],d:{t20:{eval_round:'1',tx5_result:'عدم تایید',tx5_3:'منفی'}}});
 insertCase(app.db,'tax-prelim','ready','t20',{vis:['t18','t20'],d:{t20:{eval_round:'1',tx5_2:'عدم تایید',tx5_3:'منفی'}}});
 insertCase(app.db,'tax-old','ready','xok',{vis:['t20','t22','xok'],d:{t20:{tx5_result:'تایید'}},taxReconsider:{tx_reconsider_why:'اعتراض قبلی'}});
 const owner=await session(app,'ready');
 const other=await session(app,'other');
 const appeal={taxReconsider:{tx_reconsider_why:'دلیل آزمون'}};
 for(const id of ['tax-pass','tax-visit','tax-prelim']){
  const version=(await state(app,owner)).cases.find(c=>c.id===id).version;
  const denied=await patch(app,owner,'cases',id,version,appeal);
  assert.equal(denied.statusCode,403,id+' '+denied.body);
  assert.equal(denied.json().error,'appeal_not_eligible');
  assert.equal((await state(app,owner)).cases.find(c=>c.id===id).taxReconsider,undefined);
 }
 assert.equal((await patch(app,other,'cases','tax-fail',1,appeal)).statusCode,403);
 assert.equal((await state(app,owner)).cases.find(c=>c.id==='tax-old').taxReconsider.tx_reconsider_why,'اعتراض قبلی');

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await signin(page,url,'ready');
 await page.evaluate(()=>go('case',{c:'tax-fail'}));
 await page.fill('[data-tax=reconsider] [data-k=tx_reconsider_why]','دلیل آزمون');
 await page.locator('[data-a=taxreconsider]').click();
 await page.waitForFunction(()=>currentCase()?.taxReconsider&&!r4Saving);
 assert.equal((await state(app,owner)).cases.find(c=>c.id==='tax-fail').taxReconsider.tx_reconsider_why,'دلیل آزمون');
 const again=(await state(app,owner)).cases.find(c=>c.id==='tax-fail').version;
 assert.equal((await patch(app,owner,'cases','tax-fail',again,appeal)).statusCode,403);
 for(const id of ['tax-pass','tax-fail','tax-prelim']){
  await page.evaluate(cid=>go('case',{c:cid}),id);
  await page.waitForFunction(cid=>currentCase()?.id===cid,id);
  assert.equal(await page.locator('[data-tax=reconsider]').count(),0);
 }
 await page.reload();
 await page.waitForFunction(()=>currentCase()?.id==='tax-prelim');
 assert.equal(await page.locator('[data-tax=reconsider]').count(),0);
 await page.evaluate(()=>go('case',{c:'tax-old'}));
 await page.waitForSelector('details.submitted-sheet');
 assert.match(await page.locator('details.submitted-sheet').innerText(),/اعتراض قبلی/);
 assert.equal(await page.locator('[data-tax=reconsider]').count(),0);
});
