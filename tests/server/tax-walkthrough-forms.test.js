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

const password='tax-forms-fixture';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const tech='سخت‌افزارهای برق و الکترونیک، تجهیزات پزشکی، لیزر و فوتونیک';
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
 for(const port of [18480,18481,18482,18483,18484,18485]){
  try{return await app.listen({host:'127.0.0.1',port})}catch(error){if(error.code!=='EADDRINUSE')throw error}
 }
 throw new Error('no free loopback port');
}
async function upload(app,cookie,name,mime,buffer,caseId){
 const boundary='forms-file';
 const payload=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),buffer,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 return app.inject({method:'POST',url:'/api/files'+(caseId?'?caseId='+encodeURIComponent(caseId):''),headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
}
function insertCase(db,id,owner,cur,data={}){
 db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,'tax',owner,cur,JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:[cur],...data}),now(),now());
 db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner);
}
const readyPrep=personnel=>({branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel,goods:[['کالا','شرح']],equipment:[['تجهیز','1','مشخصات','آزمایشگاه']]});
const project=imgs=>({
 tx_title:'پروژه فرم',tx_exec:'کل یا بخش عمده توسط خود شرکت انجام می‌شود.',tx_year:'1405',tx_tech:tech,tx_sub:'الکترونیک',tx_priority:'اولویت آزمون',tx_ind:'صنایع الکترونیک و نیمه‌رساناها',
 tx_tech_name:'مدیر فنی',tx_tech_phone:'09120000000',tx_ptype:'محصول جدید',
 tx_goal:'تولید محصول جدید یا ارتقاء محصولات موجود',tx_reg_type:'ساخت و تولید نمونه اولیه',
 tx_problem:'مسئله',tx_output:'خروجی',tx_commerc:'تجاری',tx_national:'ملی',tx_tech_acts:'اقدام',tx_challenges:'چالش',
 tx_innov_co:'نوآوری شرکت',tx_innov_ir:'نوآوری کشور',tx_imgs:imgs,tx_id_card:imgs[0],
 tx_wbs:[['1','فعالیت','100','خود شرکت','1405/01/01','1405/06/01','3','4','مطالعاتی']],tx_scale:'مطالعاتی',tx_trl_s:'3',tx_start:'1405/01',tx_trl_e:'4',tx_end:'1405/06',
 tx_cbs:[['اجاره فضا','اجاره آزمایشگاه','۲','۱۰۰۰','0','2500']]
});

async function accounts(app){
 const hash=await passwordHash(password);
 const terms={termsAt:now(),termsVersion:'r3-demo-1'};
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{},...terms});
 addAccount(app.db,{id:'commit',username:'commitco',kind:'user',role:'sub',name:'شرکت تازه',passwordHash:hash,data:{s2:1,reg:{name:'شرکت تازه'},s2d:{nat_id:'10101234567',ceo:[['مدیر تازه','0012345678']]}},...terms});
 addAccount(app.db,{id:'blank',username:'blankco',kind:'user',role:'sub',name:'شرکت خالی',passwordHash:hash,data:{s2:1,reg:{name:'شرکت خالی'},s2d:{nat_id:'10101234567',ceo:[['مدیر خالی','0012345678']],rd_staff:[['پژوهشگر ثبت','0012345678','برق','کارشناسی','کارشناس','09120000022']],act_portfolio:[['محصول ثبت','مشتری','چرخه','سایت']]},taxPrep:{branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment'}},...terms});
 addAccount(app.db,{id:'fresh',username:'freshco',kind:'user',role:'sub',name:'شرکت تازه',passwordHash:hash,data:{s2:1,reg:{name:'شرکت تازه',liaison_name:'رابط ثبت',liaison_role:'کارشناس',mob2:'09120000021',liaison_mail:'liaison@example.org'},s2d:{nat_id:'10101234567',ceo:[['مدیر تازه','0012345678']]},taxPrep:{branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['پژوهشگر ثبت','ایرانی','0012345678','برق','کارشناسی','کارشناس','12']],goods:[['محصول ثبت','شرح']],equipment:[['تجهیز','1','مشخصات','آزمایشگاه']]}},...terms});
 addAccount(app.db,{id:'ready',username:'readyco',kind:'user',role:'sub',name:'شرکت آماده',passwordHash:hash,data:{s2:1,s2d:{nat_id:'10101234567',ceo:[['مدیر آماده','0012345678']]},taxPrep:readyPrep([['پژوهشگر','ایرانی','0012345678','برق','کارشناسی','کارشناس','الکترونیک','18']])},...terms});
 addAccount(app.db,{id:'legacy',username:'legacyco',kind:'user',role:'sub',name:'شرکت قدیمی',passwordHash:hash,data:{s2:1,taxPrep:{branch:'has',handoff:1,profileDone:1,personnel:[['قدیمی','سمت']],goods:[['کالا','شرح']],equipment:[['تجهیز','شرح']]}},...terms});
 addAccount(app.db,{id:'imported',username:'importco',kind:'user',role:'sub',name:'شرکت واردشده',passwordHash:hash,data:{s2:1,reg:{name:'شرکت واردشده'},s2d:{nat_id:'10101234567',eco_reg:'خیر',tech_need:'خیر',ind4:'خیر'}},...terms});
 addAccount(app.db,{id:'taxstaff',username:'taxstaff',kind:'staff',role:'unit',name:'کارشناس اعتبار',passwordHash:hash,data:{perm:{tax:'expert'}},...terms});
}

test('W01 W03 W04 W07 W10 W14 W21 tax form and completion rules',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'tax-forms-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 insertCase(app.db,'tax-new','ready','t14');
 insertCase(app.db,'tax-draft','ready','t14');
 insertCase(app.db,'tax-tx2','fresh','t8fix');
 insertCase(app.db,'tax-legacy','legacy','t14',{d:{t14:{...project(['file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']),tx_id_card:undefined,tx_cbs:[['اجاره فضا','اجاره آزمایشگاه','1','1000','0','1500']]}}});
 insertCase(app.db,'tax-process','ready','t14');
 insertCase(app.db,'tax-pdf','ready','t14');
 app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)').run('file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','legacy','tax-legacy','old.png','image/png',12,'oldpng','oldpng');
 await fs.mkdir(path.join(directory,'files'),{recursive:true});
 await fs.writeFile(path.join(directory,'files','oldpng'),png);

 const owner=await session(app,'readyco');
 const fresh=await session(app,'freshco');
 const admin=await session(app,'admin');
 const image=await upload(app,owner,'schematic.png','image/png',png,'tax-new');
 assert.equal(image.statusCode,201,image.body);
 const img=image.json().id;
 const missingCard=await patch(app,owner,'cases','tax-new',1,{cur:'t16',d:{t14:{...project([img]),tx_id_card:''}}});
 assert.equal(missingCard.statusCode,400);
 assert.equal(missingCard.json().error,'required_form_field');
 const pdf=await upload(app,owner,'card.pdf','application/pdf',Buffer.from('%PDF-1.0\ncard'),'tax-pdf');
 assert.equal(pdf.statusCode,201,pdf.body);
 const pdfSchematic=await upload(app,owner,'schematic.png','image/png',png,'tax-pdf');
 assert.equal(pdfSchematic.statusCode,201,pdfSchematic.body);
 const badCard=await patch(app,owner,'cases','tax-pdf',1,{cur:'t16',d:{t14:{...project([pdfSchematic.json().id]),tx_id_card:pdf.json().id}}});
 assert.equal(badCard.statusCode,415,badCard.body);
 assert.equal(badCard.json().error,'unsupported_file');
 const processImage=await upload(app,owner,'process.png','image/png',png,'tax-process');
 assert.equal(processImage.statusCode,201,processImage.body);
 const processForm={...project([processImage.json().id]),tx_ptype:'بهبود فرایند تولید',tx_goal:'بهبود فرایند تولید',tx_reg_type:'طراحی مهندسی',tx_id_card:''};
 const processSent=await patch(app,owner,'cases','tax-process',1,{cur:'t16',d:{t14:processForm}});
 assert.equal(processSent.statusCode,200,processSent.body);
 assert.equal((await state(app,owner)).cases.find(c=>c.id==='tax-process').d.t14.tx_id_card,'');
 const sent=await patch(app,owner,'cases','tax-new',1,{cur:'t16',d:{t14:project([img])}});
 assert.equal(sent.statusCode,200,sent.body);
 const saved=(await state(app,owner)).cases.find(c=>c.id==='tax-new').d.t14;
 assert.equal(saved.tx_cbs[0][5],'2500');
 assert.equal(saved.tx_cbs[0][6],'2000');
 assert.equal(saved.tx_id_card,img);

 const hist=await session(app,'legacyco');
 const historic=(await state(app,hist)).cases.find(c=>c.id==='tax-legacy');
 assert.equal(historic.d.t14.tx_cbs[0][5],'1500');
 assert.equal(historic.d.t14.tx_title,'پروژه فرم');
 const unchanged=await patch(app,hist,'cases','tax-legacy',1,{cur:'t16'});
 assert.equal(unchanged.statusCode,200,unchanged.body);
 const resubmitted=(await state(app,hist)).cases.find(c=>c.id==='tax-legacy').d.t14;
 assert.equal(resubmitted.tx_cbs[0][5],'1500');
 assert.equal(resubmitted.tx_cbs[0][6],'1000');
 assert.equal(resubmitted.tx_id_card,undefined);

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(url);
 await page.locator('header [data-a=login]').click();
 await page.fill('#lu','commitco'); await page.fill('#lp',password);
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>ME==='commit');
 await page.evaluate(()=>go('taxonboard'));
 await page.locator('[data-a=taxbranch][data-k=none]').click();
 await page.waitForSelector('.frm[data-f=tx7]');
 assert.equal(await page.locator('[data-a=editCommitment]').count(),0);
 assert.equal(await page.locator('.frm[data-f=tx7] [data-fk=co_name] i').count(),0);
 assert.equal(await page.inputValue('[data-k=co_name]'),'شرکت تازه');
 assert.equal(await page.locator('[data-k=co_name]').evaluate(el=>el.readOnly||el.disabled),true);

 const blankPage=await browser.newPage({viewport:{width:1280,height:900}});
 await blankPage.goto(url);
 await blankPage.locator('header [data-a=login]').click();
 await blankPage.fill('#lu','blankco'); await blankPage.fill('#lp',password);
 await blankPage.locator('[data-a=dologin]').click();
 await blankPage.waitForFunction(()=>ME==='blank');
 await blankPage.evaluate(()=>go('taxprofile'));
 await blankPage.waitForSelector('[data-tax=profile]');
 assert.equal(await blankPage.locator('.frm[data-f=txprof]').innerText().then(text=>text.includes('حدود تخصص')),false);
 assert.equal(await blankPage.inputValue('[data-k=tx_people][data-r="0"][data-c="0"]'),'پژوهشگر ثبت');
 assert.equal(await blankPage.inputValue('[data-k=tx_people][data-r="0"][data-c="2"]'),'0012345678');
 assert.equal(await blankPage.inputValue('[data-k=tx_goods][data-r="0"][data-c="0"]'),'محصول ثبت');

 const readyPage=await browser.newPage({viewport:{width:1280,height:900}});
 await readyPage.goto(url);
 await readyPage.locator('header [data-a=login]').click();
 await readyPage.fill('#lu','readyco'); await readyPage.fill('#lp',password);
 await readyPage.locator('[data-a=dologin]').click();
 await readyPage.waitForFunction(()=>ME==='ready');
 await readyPage.evaluate(()=>go('taxprofile'));
 await readyPage.waitForSelector('[data-tax=profile]');
 assert.equal(await readyPage.inputValue('[data-k=tx_people][data-r="0"][data-c="6"]'),'18');
 await readyPage.reload();
 await readyPage.waitForFunction(()=>ME==='ready');
 await readyPage.evaluate(()=>go('taxprofile'));
 await readyPage.waitForSelector('[data-tax=profile]');
 assert.equal(await readyPage.inputValue('[data-k=tx_people][data-r="0"][data-c="6"]'),'18');

 const legacyPage=await browser.newPage({viewport:{width:390,height:844}});
 await legacyPage.goto(url);
 await legacyPage.locator('header [data-a=login]').click();
 await legacyPage.fill('#lu','legacyco'); await legacyPage.fill('#lp',password);
 await legacyPage.locator('[data-a=dologin]').click();
 await legacyPage.waitForFunction(()=>ME==='legacy');
 await legacyPage.evaluate(()=>go('taxprofile'));
 await legacyPage.waitForSelector('[data-tax=profile]');
 assert.equal(await legacyPage.inputValue('[data-k=tx_people][data-r="0"][data-c="0"]'),'قدیمی');
 assert.equal(await legacyPage.inputValue('[data-k=tx_people][data-r="0"][data-c="5"]'),'سمت');

 await readyPage.evaluate(()=>go('case',{c:'tax-draft'}));
 await readyPage.waitForFunction(()=>currentCase()?.id==='tax-draft');
 await readyPage.waitForSelector('.act [data-k=tx_title]');
 assert.equal(await readyPage.locator('.act [data-asset="commitment-letter-band-b.docx"]').count(),0);
 assert.ok(await readyPage.locator('nav.sec-nav a[title]').count());
 assert.equal(await readyPage.locator('.act [data-fk=tx_id_card] input').count(),1);
 assert.equal(await readyPage.locator('.act [data-asset="trl-guide.pdf"]').count(),1);

 const hold=await browser.newPage({viewport:{width:390,height:844}});
 await hold.goto(url);
 await hold.locator('header [data-a=login]').click();
 await hold.fill('#lu','freshco'); await hold.fill('#lp',password);
 await hold.locator('[data-a=dologin]').click();
 await hold.waitForFunction(()=>ME==='fresh');
 await hold.evaluate(()=>go('case',{c:'tax-tx2'}));
 await hold.waitForSelector('.frm[data-f=tx2]');
 assert.equal(await hold.locator('[data-fk=tx_holding]').getAttribute('data-req'),'');
 assert.match(await hold.inputValue('[data-k=tx_liaison]'),/رابط ثبت/);

 const adminPage=await browser.newPage({viewport:{width:1280,height:900}});
 await adminPage.goto(url);
 await adminPage.locator('header [data-a=login]').click();
 await adminPage.fill('#lu','admin'); await adminPage.fill('#lp',password);
 await adminPage.locator('[data-a=dologin]').click();
 await adminPage.waitForFunction(()=>ME==='admin');
 await adminPage.evaluate(()=>go('dsheet',{u:'imported'}));
 await adminPage.waitForSelector('.dash h2');
 assert.match(await adminPage.locator('.dash').innerText(),/importco/);
 assert.equal(await adminPage.locator('.dash').innerText().then(text=>text.includes('فایل آیین‌نامه مصوب')),false);
 assert.ok(await adminPage.locator('[data-complete=supplementary]').count());
});
