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

const password='meetings-tax-kb-fixture';
const write=(app,method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const session=async(app,username)=>{
 const response=await write(app,'POST','/api/login',{username,password});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const state=async(app,cookie)=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
const patch=(app,cookie,collection,id,version,data)=>write(app,'PATCH','/api/records',{collection,id,version,data},cookie);
const now=()=>new Date().toISOString();
async function safeListen(app){
 for(const port of [18180,18181,18182,18183,18184,18185]){
  try{return await app.listen({host:'127.0.0.1',port})}catch(error){if(error.code!=='EADDRINUSE')throw error}
 }
 throw new Error('no free loopback port');
}
function insertCase(db,id,svc,owner,cur,data={}){
 db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,svc,owner,cur,JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:[cur],...data}),now(),now());
 db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner);
}
async function accounts(app){
 const hash=await passwordHash(password);
 const terms={termsAt:now(),termsVersion:'r3-demo-1'};
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{},...terms});
 addAccount(app.db,{id:'co',username:'co',kind:'user',role:'sub',name:'شرکت جلسه',passwordHash:hash,data:{
  s2:1,reg:{name:'شرکت جلسه',mob:'09120000011'},
  taxPrep:{branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['پژوهشگر','کارشناس']],goods:[['کالا','شرح']],equipment:[['تجهیز','شرح']]}
 },...terms});
 addAccount(app.db,{id:'other',username:'other',kind:'user',role:'sub',name:'شرکت دیگر',passwordHash:hash,data:{s2:1,reg:{name:'شرکت دیگر'}},...terms});
 addAccount(app.db,{id:'kbstaff',username:'kbstaff',kind:'staff',role:'unit',name:'کارشناس دانش بنیان',passwordHash:hash,data:{perm:{kbp:'expert'}},...terms});
 addAccount(app.db,{id:'taxstaff',username:'taxstaff',kind:'staff',role:'unit',name:'کارشناس اعتبار',passwordHash:hash,data:{perm:{tax:'expert'}},...terms});
}

test('T03 tax list maps stored columns and keeps missing evaluator empty',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-tax-list-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 insertCase(app.db,'tax-live','tax','co','t16',{d:{t14:{
  tx_title:'پروژه فهرست',tx_year:'1405',tx_call:'فراخوان نمونه',tx_tech:'فناوری اطلاعات و ارتباطات و نرم‌افزارهای رایانه‌ای'
 }}});
 insertCase(app.db,'tax-edit','tax','co','t24',{d:{t14:{tx_title:'پروژه اصلاح',tx_year:'1404',tx_tech:'ماشین‌آلات و تجهیزات پیشرفته'}}});
 const cookie=await session(app,'co');
 const rows=(await state(app,cookie)).cases.filter(c=>c.svc==='tax');
 assert.equal(rows.length,2);
 const live=rows.find(c=>c.id==='tax-live');
 assert.equal(live.d.t14.tx_year,'1405');
 assert.equal(live.d.t14.tx_tech,'فناوری اطلاعات و ارتباطات و نرم‌افزارهای رایانه‌ای');
 assert.equal(live.taxBroker,undefined);
 assert.equal(live.staffAssignment,undefined);

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(url);
 await page.locator('header [data-a=login]').click();
 await page.fill('#lu','co');
 await page.fill('#lp',password);
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>ME==='co');
 await page.evaluate(()=>go('taxlist'));
 await page.waitForSelector('[data-tax=list]');
 const headers=await page.locator('[data-tax=list] thead th').allTextContents();
 for(const name of ['شناسه','سال درخواست اعتبار مالیاتی','وضعیت درخواست','حوزه های فناوری','کارگزار ارزیابی','پروژه','تخصیص اول','تخصیص دوم','درصد پیشرفت فرم'])
  assert.ok(headers.includes(name),name+' missing from '+headers.join('|'));
 const liveRow=page.locator('[data-tax-row][data-c=tax-live]');
 assert.match(await liveRow.innerText(),/tax-live/);
 assert.match(await liveRow.locator('td[data-label="کارگزار ارزیابی"]').innerText(),/ثبت نشده/);
 assert.match(await liveRow.locator('td[data-label="حوزه های فناوری"]').innerText(),/فناوری اطلاعات/);
 await page.fill('#taxq','tax-edit');
 await page.waitForFunction(()=>document.querySelector('[data-tax-row][data-c=tax-live]')?.hidden);
 assert.equal(await page.locator('[data-tax-row][data-c=tax-edit]').isHidden(),false);
 await page.fill('#taxq','');
 await page.selectOption('#taxst','ویرایش اطلاعات توسط شرکت');
 await page.locator('#taxst').dispatchEvent('input');
 await page.waitForFunction(()=>document.querySelector('[data-tax-row][data-c=tax-edit]')&&!document.querySelector('[data-tax-row][data-c=tax-edit]').hidden);
 assert.equal(await page.locator('[data-tax-row][data-c=tax-live]').isHidden(),true);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
 await page.locator('[data-tax-row][data-c=tax-edit] td[data-label="پروژه"] [data-a=case]').click();
 await page.waitForFunction(()=>S.v==='case'&&currentCase()?.id==='tax-edit');
});

test('K02 meeting mode, verified link, old records, and two-session refresh',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-k02-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 insertCase(app.db,'kbp-meet','kbp','co','k2');
 insertCase(app.db,'kbp-old','kbp','other','k2');
 app.db.prepare('INSERT INTO meetings VALUES(?,?,?)').run('kbp-old','k2',JSON.stringify({d:'1404/01/01',tm:'09:00-10:00',pl:'اتاق قدیم',note:'یادداشت قدیمی'}));
 const staff=await session(app,'kbstaff');
 const company=await session(app,'co');
 const other=await session(app,'other');
 let version=(await state(app,staff)).cases.find(c=>c.id==='kbp-meet').version;
 const bad=await patch(app,staff,'cases','kbp-meet',version,{meet:{k2:{d:'1405/09/10',tm:'10:00-11:00',mode:'online',pl:'javascript:alert(1)',note:'نباید ذخیره شود'}}});
 assert.equal(bad.statusCode,400);
 assert.equal(bad.json().error,'invalid_meeting_url');
 const denied=await patch(app,company,'cases','kbp-meet',version,{meet:{k2:{d:'1405/09/10',tm:'10:00-11:00',mode:'inperson',pl:'دفتر'}}});
 assert.equal(denied.statusCode,403);
 version=(await state(app,staff)).cases.find(c=>c.id==='kbp-meet').version;
 const saved=await patch(app,staff,'cases','kbp-meet',version,{meet:{k2:{d:'1405/09/10',tm:'10:00-11:00',mode:'online',pl:'https://meet.example.test/room',note:'لینک عمومی'}}});
 assert.equal(saved.statusCode,200,saved.body);
 const companyMeet=(await state(app,company)).cases.find(c=>c.id==='kbp-meet').meet.k2;
 assert.equal(companyMeet.mode,'online');
 assert.equal(companyMeet.pl,'https://meet.example.test/room');
 assert.equal(companyMeet.note,'لینک عمومی');
 const oldMeet=(await state(app,other)).cases.find(c=>c.id==='kbp-old').meet.k2;
 assert.equal(oldMeet.pl,'اتاق قدیم');
 assert.equal(oldMeet.note,'یادداشت قدیمی');
 assert.equal(oldMeet.mode,undefined);

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const sign=async (page,user,me)=>{
  await page.goto(url);
  await page.locator('header [data-a=login]').click();
  await page.fill('#lu',user);
  await page.fill('#lp',password);
  await page.locator('[data-a=dologin]').click();
  await page.waitForFunction(id=>ME===id,me);
 };
 const reviewer=await browser.newPage({viewport:{width:1280,height:900}});
 const applicant=await browser.newPage({viewport:{width:390,height:844}});
 await sign(reviewer,'kbstaff','s:kbstaff');
 await sign(applicant,'co','co');
 await reviewer.evaluate(()=>go('acase',{c:'kbp-meet'}));
 await applicant.evaluate(()=>go('case',{c:'kbp-meet'}));
 await reviewer.waitForSelector('#mmode');
 await reviewer.selectOption('#mmode','inperson');
 await reviewer.locator('#md').evaluate(el=>{el.value='1405/09/11'});
 await reviewer.locator('.act [data-part=from]').fill('13:00');
 await reviewer.locator('.act [data-part=to]').fill('14:00');
 await reviewer.fill('#mp','سالن جلسات');
 await reviewer.fill('#anote','نتیجه برای شرکت');
 await reviewer.locator('[data-a=mset]').click();
 await reviewer.waitForFunction(()=>currentCase()?.meet?.k2?.pl==='سالن جلسات'&&!r4Saving);
 await applicant.waitForFunction(()=>currentCase()?.meet?.k2?.pl==='سالن جلسات');
 assert.match(await applicant.locator('.mt.big').innerText(),/سالن جلسات/);
 assert.match(await applicant.locator('.mt.big').innerText(),/نتیجه برای شرکت/);
 await applicant.reload();
 await applicant.waitForFunction(()=>ME==='co');
 await applicant.evaluate(()=>go('case',{c:'kbp-meet'}));
 assert.match(await applicant.locator('.mt.big').innerText(),/سالن جلسات/);
 await reviewer.selectOption('#mmode','online');
 await reviewer.fill('#mlink','https://meet.example.test/live');
 await reviewer.locator('[data-a=mset]').click();
 await applicant.waitForFunction(()=>currentCase()?.meet?.k2?.mode==='online');
 const link=applicant.locator('.mt.big a');
 await link.waitFor();
 assert.equal(await link.getAttribute('href'),'https://meet.example.test/live');
});

test('K06 one active knowledge-based case, duplicates, return, rejection, and reload',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-k06-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 const company=await session(app,'co');
 const staff=await session(app,'kbstaff');
 const first=await patch(app,company,'cases','kbp-a',0,{uid:'co',svc:'kbp',cur:'k2'});
 assert.equal(first.statusCode,200,first.body);
 const [left,right]=await Promise.all([
  patch(app,company,'cases','kbp-b',0,{uid:'co',svc:'kbp',cur:'k2'}),
  patch(app,company,'cases','kbp-c',0,{uid:'co',svc:'kbp',cur:'k2'})
 ]);
 assert.deepEqual([left.statusCode,right.statusCode].sort(),[409,409]);
 assert.equal((await state(app,company)).cases.filter(c=>c.svc==='kbp'&&!['xok','xrej'].includes(c.cur)).length,1);

 insertCase(app.db,'kbp-old-1','kbp','other','k2');
 insertCase(app.db,'kbp-old-2','kbp','other','k4');
 const other=await session(app,'other');
 const historical=(await state(app,other)).cases.filter(c=>c.svc==='kbp').map(c=>c.id).sort();
 assert.deepEqual(historical,['kbp-old-1','kbp-old-2']);
 const blocked=await patch(app,other,'cases','kbp-old-3',0,{uid:'other',svc:'kbp',cur:'k2'});
 assert.equal(blocked.statusCode,409);

 app.db.prepare('UPDATE cases SET cur=? WHERE id=?').run('k4b','kbp-a');
 let version=(await state(app,staff)).cases.find(c=>c.id==='kbp-a').version;
 const returned=await patch(app,staff,'cases','kbp-a',version,{cur:'k4'});
 assert.equal(returned.statusCode,200,returned.body);
 assert.equal((await patch(app,company,'cases','kbp-d',0,{uid:'co',svc:'kbp',cur:'k2'})).statusCode,409);

 app.db.prepare('UPDATE cases SET cur=? WHERE id=?').run('k2b','kbp-a');
 version=(await state(app,staff)).cases.find(c=>c.id==='kbp-a').version;
 const rejected=await patch(app,staff,'cases','kbp-a',version,{cur:'xrej'});
 assert.equal(rejected.statusCode,200,rejected.body);
 const inbox=(await state(app,company)).inbox.co||[];
 assert.ok(inbox.some(item=>item.caseId==='kbp-a'));
 const again=await patch(app,company,'cases','kbp-e',0,{uid:'co',svc:'kbp',cur:'k2'});
 assert.equal(again.statusCode,200,again.body);
 const reloaded=(await state(app,company)).cases.filter(c=>c.svc==='kbp'&&!['xok','xrej'].includes(c.cur));
 assert.equal(reloaded.length,1);
 assert.equal(reloaded[0].id,'kbp-e');

 app.db.prepare('UPDATE cases SET cur=? WHERE id=?').run('xok','kbp-e');
 const afterSuccess=await patch(app,company,'cases','kbp-f',0,{uid:'co',svc:'kbp',cur:'k2'});
 assert.equal(afterSuccess.statusCode,200,afterSuccess.body);
});
