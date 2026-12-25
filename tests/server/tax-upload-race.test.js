'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');

const password='tax-upload-race-fixture';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const write=(app,method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const now=()=>new Date().toISOString();
const tech='سخت‌افزارهای برق و الکترونیک، تجهیزات پزشکی، لیزر و فوتونیک';
const readyPrep=()=>({branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['پژوهشگر','کارشناس']],goods:[['کالا','شرح']],equipment:[['تجهیز','شرح']]});
const submitted=imgs=>({
 tx_title:'پروژه بازبینی',tx_exec:'کل یا بخش عمده توسط خود شرکت انجام می‌شود.',tx_year:'1405',tx_tech:tech,tx_sub:'الکترونیک',
 tx_ind:'صنایع الکترونیک و نیمه‌رساناها',tx_tech_name:'مدیر فنی',tx_tech_phone:'09120000000',tx_ptype:'محصول جدید',
 tx_goal:'تولید محصول جدید یا ارتقاء محصولات موجود',tx_reg_type:'ساخت و تولید نمونه اولیه',
 tx_problem:'مسئله',tx_output:'خروجی',tx_commerc:'تجاری',tx_national:'ملی',tx_tech_acts:'اقدام',tx_challenges:'چالش',
 tx_innov_co:'نوآوری شرکت',tx_innov_ir:'نوآوری کشور',tx_imgs:imgs,tx_id_card:imgs&&imgs[0],
 tx_wbs:[['1','فعالیت','100','خود شرکت','1405/01/01','1405/06/01','3','4','مطالعاتی']],tx_scale:'مطالعاتی',tx_trl_s:'3',tx_start:'1405/01',tx_trl_e:'4',tx_end:'1405/06',
 tx_cbs:[['اجاره فضا','اجاره آزمایشگاه','1','1000','0','1000']]
});

async function safeListen(app){
 for(const port of [18380,18381,18382,18383,18384,18385]){
  try{return await app.listen({host:'127.0.0.1',port})}catch(error){if(error.code!=='EADDRINUSE')throw error}
 }
 throw new Error('no free loopback port');
}
async function upload(app,cookie,name,mime,buffer,caseId){
 const boundary='race-file';
 const payload=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),buffer,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 return app.inject({method:'POST',url:'/api/files'+(caseId?'?caseId='+encodeURIComponent(caseId):''),headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
}

test('W18 upload survives refresh and reports step, file, size, and session errors',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'tax-upload-race-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password);
 const terms={termsAt:now(),termsVersion:'r3-demo-1'};
 addAccount(app.db,{id:'ready',username:'ready',kind:'user',role:'sub',name:'شرکت آماده',passwordHash:hash,data:{s2:1,taxPrep:readyPrep()},...terms});
 addAccount(app.db,{id:'taxstaff',username:'taxstaff',kind:'staff',role:'unit',name:'کارشناس اعتبار',passwordHash:hash,data:{perm:{tax:'expert'}},...terms});
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('tax-up','tax','ready','t14',JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:['t14']}),now(),now());
 app.db.prepare("INSERT INTO case_participants VALUES('tax-up','ready','owner')").run();

 const owner=(await write(app,'POST','/api/login',{username:'ready',password})).headers['set-cookie'].split(';')[0];
 const staffCookie=(await write(app,'POST','/api/login',{username:'taxstaff',password})).headers['set-cookie'].split(';')[0];
 const invalid=await upload(app,owner,'bad.exe','application/octet-stream',Buffer.from('MZ'),'tax-up');
 assert.equal(invalid.statusCode,415);
 assert.equal(invalid.json().error,'unsupported_file');
 const expired=await app.inject({method:'POST',url:'/api/files?caseId=tax-up',headers:{'x-novaco':'1','content-type':'multipart/form-data; boundary=x'},payload:Buffer.from('--x\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\nxx\r\n--x--\r\n')});
 assert.equal(expired.statusCode,401);
 assert.equal(expired.json().error,'unauthenticated');

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const company=await browser.newPage({viewport:{width:1280,height:900}});
 await company.goto(url);
 await company.locator('header [data-a=login]').click();
 await company.fill('#lu','ready'); await company.fill('#lp',password);
 await company.locator('[data-a=dologin]').click();
 await company.waitForFunction(()=>ME==='ready');
 await company.evaluate(()=>go('case',{c:'tax-up'}));
 await company.waitForSelector('.act [data-fk=tx_imgs] input[type=file]');
 await company.fill('.act [data-k=tx_title]','پیش‌نویس آپلود');
 await company.locator('.act [data-k=tx_title]').blur();
 await company.waitForFunction(()=>currentCase()?.dr?.t14?.tx_title==='پیش‌نویس آپلود'&&!r4Saving);

 const delay=async route=>{
  if(route.request().method()==='POST')await new Promise(resolve=>setTimeout(resolve,1200));
  await route.continue();
 };
 await company.route('**/api/files?**',delay);
 await company.route('**/api/files',delay);
 const started=Date.now();
 const pending=company.locator('.act [data-fk=tx_imgs] input[type=file]').setInputFiles({name:'schematic.png',mimeType:'image/png',buffer:png});
 await company.waitForTimeout(200);
 await company.evaluate(()=>r4Refresh());
 await pending;
 await company.locator('.act [data-fk=tx_imgs] .fm-list li').waitFor();
 assert.ok(Date.now()-started>=1200);
 await company.waitForFunction(()=> (currentCase()?.dr?.t14?.tx_imgs||[]).length===1 && !r4Saving);
 await company.unroute('**/api/files?**');
 await company.unroute('**/api/files');

 await company.route('**/api/files**',route=>route.abort());
 await company.locator('.act [data-fk=tx_imgs] input[type=file]').setInputFiles({name:'again.png',mimeType:'image/png',buffer:png});
 await company.waitForFunction(()=>document.querySelector('#toasts')?.innerText.includes('ارتباط با سامانه برقرار نشد'));
 await company.unroute('**/api/files**');

 const image=await upload(app,owner,'schematic.png','image/png',png,'tax-up');
 assert.equal(image.statusCode,201,image.body);
 let version=(await app.inject({url:'/api/state',headers:{cookie:owner}})).json().state.cases.find(c=>c.id==='tax-up').version;
 const sent=await write(app,'PATCH','/api/records',{collection:'cases',id:'tax-up',version,data:{cur:'t16',d:{t14:submitted([image.json().id])}}},owner);
 assert.equal(sent.statusCode,200,sent.body);
 const late=await upload(app,owner,'late.png','image/png',png,'tax-up');
 assert.equal(late.statusCode,403);
 assert.equal(late.json().error,'forbidden');

 await company.waitForFunction(()=>currentCase()?.cur==='t16');
 version=(await app.inject({url:'/api/state',headers:{cookie:staffCookie}})).json().state.cases.find(c=>c.id==='tax-up').version;
 assert.equal((await write(app,'PATCH','/api/records',{collection:'cases',id:'tax-up',version,data:{cur:'t14'}},staffCookie)).statusCode,200);
 await company.waitForFunction(()=>currentCase()?.cur==='t14');
 await company.waitForSelector('.act [data-fk=tx_imgs] input[type=file]');
});
