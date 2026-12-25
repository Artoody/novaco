'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');

const password='tax-shots-fixture';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const tech='سخت‌افزارهای برق و الکترونیک، تجهیزات پزشکی، لیزر و فوتونیک';
const shots=path.join(__dirname,'..','..','reports','tax-walkthrough-shots');
const write=(app,method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const session=async(app,username)=>{
 const response=await write(app,'POST','/api/login',{username,password});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const now=()=>new Date().toISOString();
async function safeListen(app){
 for(const port of [18580,18581,18582,18583,18584,18585]){
  try{return await app.listen({host:'127.0.0.1',port})}catch(error){if(error.code!=='EADDRINUSE')throw error}
 }
 throw new Error('no free loopback port');
}
async function upload(app,cookie,name,mime,buffer,caseId){
 const boundary='shots-file';
 const payload=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),buffer,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 return app.inject({method:'POST',url:'/api/files'+(caseId?'?caseId='+encodeURIComponent(caseId):''),headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
}
function insertCase(db,id,owner,cur,data={}){
 db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,'tax',owner,cur,JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:[cur],...data}),now(),now());
 db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner);
}
const readyPrep=()=>({branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['پژوهشگر','ایرانی','0012345678','برق','کارشناسی','کارشناس','12']],goods:[['کالا','شرح']],equipment:[['تجهیز','1','مشخصات','آزمایشگاه']]});
const project=imgs=>({
 tx_title:'پروژه تصویر',tx_exec:'کل یا بخش عمده توسط خود شرکت انجام می‌شود.',tx_year:'1405',tx_tech:tech,tx_sub:'الکترونیک',tx_priority:'اولویت آزمون',tx_ind:'صنایع الکترونیک و نیمه‌رساناها',
 tx_tech_name:'مدیر فنی',tx_tech_phone:'09120000000',tx_ptype:'محصول جدید',
 tx_goal:'تولید محصول جدید یا ارتقاء محصولات موجود',tx_reg_type:'ساخت و تولید نمونه اولیه',
 tx_problem:'مسئله',tx_output:'خروجی',tx_commerc:'تجاری',tx_national:'ملی',tx_tech_acts:'اقدام',tx_challenges:'چالش',
 tx_innov_co:'نوآوری شرکت',tx_innov_ir:'نوآوری کشور',tx_imgs:imgs,tx_id_card:imgs[0],
 tx_wbs:[['1','فعالیت','100','خود شرکت','1405/01/01','1405/06/01','3','4','مطالعاتی']],tx_scale:'مطالعاتی',tx_trl_s:'3',tx_start:'1405/01',tx_trl_e:'4',tx_end:'1405/06',
 tx_cbs:[['اجاره فضا','اجاره آزمایشگاه','2','1000','0','2000']]
});

async function signin(page,url,user){
 await page.goto(url);
 await page.locator('header [data-a=login]').click();
 await page.fill('#lu',user); await page.fill('#lp',password);
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>ME);
}
async function shot(page,name){
 await page.screenshot({path:path.join(shots,name),fullPage:true});
}
async function quietEdit(page,locator,value){
 await locator.scrollIntoViewIfNeeded();
 await locator.focus();
 const before=await page.evaluate(()=>scrollY);
 if(await locator.evaluate(el=>el.tagName==='SELECT'))await locator.selectOption(value);
 else await locator.fill(value);
 await page.waitForTimeout(250);
 assert.ok(Math.abs((await page.evaluate(()=>scrollY))-before)<4);
 assert.equal(await locator.evaluate(el=>el===document.activeElement),true);
}

test('walkthrough screenshots, scroll, and separate-lane smoke',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'tax-shots-'));
 const assetDir=path.join(directory,'tax-assets');
 await fs.mkdir(assetDir);
 await fs.writeFile(path.join(assetDir,'depreciation-table.pdf'),png);
 await fs.writeFile(path.join(assetDir,'trl-guide.pdf'),Buffer.from('%PDF-1.0\ntrl'));
 const app=await createApp({directory,env:{TAX_ASSETS_DIR:assetDir},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password);
 const terms={termsAt:now(),termsVersion:'r3-demo-1'};
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{},...terms});
 addAccount(app.db,{id:'fresh',username:'freshco',kind:'user',role:'sub',name:'شرکت تعهد',passwordHash:hash,data:{s2:1,reg:{name:'شرکت تعهد'},s2d:{nat_id:'10101234567',ceo:[['مدیر تعهد','0012345678']]}},...terms});
 addAccount(app.db,{id:'commit',username:'commitco',kind:'user',role:'sub',name:'شرکت هویت',passwordHash:hash,data:{s2:1,reg:{name:'شرکت هویت'},s2d:{nat_id:'10101234567',ceo:[['مدیر هویت','0012345678']]}},...terms});
 addAccount(app.db,{id:'ready',username:'readyco',kind:'user',role:'sub',name:'شرکت آماده',passwordHash:hash,data:{s2:1,mand:{inv:1},s2d:{nat_id:'10101234567',ceo:[['مدیر آماده','0012345678']],eco_reg:'خیر',tech_need:'خیر',ind4:'خیر'},taxPrep:readyPrep()},...terms});
 addAccount(app.db,{id:'imported',username:'importco',kind:'user',role:'sub',name:'شرکت واردشده',passwordHash:hash,data:{s2:1,reg:{name:'شرکت واردشده'},s2d:{nat_id:'10101234567',eco_reg:'خیر',tech_need:'خیر',ind4:'خیر'}},...terms});
 addAccount(app.db,{id:'taxstaff',username:'taxstaff',kind:'staff',role:'unit',name:'کارشناس اعتبار',passwordHash:hash,data:{perm:{tax:'expert'}},...terms});
 const owner=await session(app,'freshco');
 const ready=await session(app,'readyco');
 const pdf=await upload(app,owner,'signed.pdf','application/pdf',Buffer.from('%PDF-1.0\nsigned'));
 assert.equal(pdf.statusCode,201,pdf.body);
 const version=(await app.inject({url:'/api/state',headers:{cookie:owner}})).json().state.users.find(u=>u.id==='fresh').version;
 assert.equal((await write(app,'PATCH','/api/records',{collection:'users',id:'fresh',version,data:{taxPrep:{branch:'none',commitmentFile:pdf.json().id}}},owner)).statusCode,200);
 insertCase(app.db,'tax-draft','ready','t14');
 insertCase(app.db,'tax-sent','ready','t14');
 const image=await upload(app,ready,'schematic.png','image/png',png,'tax-sent');
 assert.equal(image.statusCode,201,image.body);
 assert.equal((await write(app,'PATCH','/api/records',{collection:'cases',id:'tax-sent',version:1,data:{cur:'t16',d:{t14:project([image.json().id])}}},ready)).statusCode,200);
 insertCase(app.db,'tax-pass','ready','t23',{vis:['t14','t16','t13','t17','t18','t20','t22','t23'],d:{t14:project([image.json().id]),t20:{eval_round:'1',tx5_result:'تایید',tx5_3:'مثبت'}}});
 insertCase(app.db,'tax-cost','ready','t24',{vis:['t24'],d:{t14:project([image.json().id])}});

 await fs.mkdir(shots,{recursive:true});
 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const findings={w06:[],w20:[]};
 const staff=await browser.newPage({viewport:{width:1280,height:900}});
 const commit=await browser.newPage({viewport:{width:1280,height:900}});
 const readyPage=await browser.newPage({viewport:{width:1280,height:900}});
 const admin=await browser.newPage({viewport:{width:1280,height:900}});
 await signin(staff,url,'taxstaff');
 await signin(commit,url,'commitco');
 await signin(readyPage,url,'readyco');
 await signin(admin,url,'admin');

 for(const [width,height,tag] of [[1280,900,'1280'],[390,844,'390']]){
  await staff.setViewportSize({width,height});
  await staff.evaluate(()=>go('taxonboard'));
  await staff.waitForSelector('[data-tax=commitment-row]');
  await shot(staff,`commitment-queue-${tag}.png`);

  await commit.setViewportSize({width,height});
  await commit.evaluate(()=>go('taxonboard'));
  if(await commit.locator('[data-a=taxbranch][data-k=none]').count())await commit.locator('[data-a=taxbranch][data-k=none]').click();
  await commit.waitForSelector('.frm[data-f=tx7]');
  assert.equal(await commit.locator('[data-k=co_name]').evaluate(el=>el.readOnly||el.disabled),true);
  await shot(commit,`locked-identity-${tag}.png`);

  await readyPage.setViewportSize({width,height});
  await readyPage.evaluate(()=>go('case',{c:'tax-draft'}));
  await readyPage.waitForSelector('nav.sec-nav');
  await shot(readyPage,`project-nav-${tag}.png`);
  await quietEdit(readyPage,readyPage.locator('.act [data-k=tx_title]'),'عنوان اسکرول '+tag);
  findings.w06.push({viewport:tag,field:'tx_title',ok:true});
  await quietEdit(readyPage,readyPage.locator('.act [data-k=tx_year]'),'1405');
  findings.w06.push({viewport:tag,field:'tx_year',ok:true});
  await readyPage.selectOption('.act [data-k=tx_exec]','کل یا بخش عمده توسط خود شرکت انجام می‌شود.');
  await readyPage.locator('.act [data-fk=tx_cbs]').waitFor();
  await quietEdit(readyPage,readyPage.locator('.act [data-fk=tx_cbs] [data-c="2"]'),'2');
  findings.w06.push({viewport:tag,field:'tx_cbs-qty',ok:true});
  await shot(readyPage,`cost-table-${tag}.png`);

  await staff.evaluate(()=>go('acase',{c:'tax-sent'}));
  await staff.waitForFunction(()=>currentCase()?.id==='tax-sent');
  await staff.waitForSelector('details.submitted-sheet');
  await shot(staff,`submitted-forms-${tag}.png`);

  await readyPage.evaluate(()=>go('case',{c:'tax-pass'}));
  await readyPage.waitForFunction(()=>currentCase()?.id==='tax-pass');
  assert.equal(await readyPage.locator('[data-tax=reconsider]').count(),0);
  await shot(readyPage,`approved-no-appeal-${tag}.png`);

  await admin.setViewportSize({width,height});
  await admin.evaluate(()=>go('dsheet',{u:'imported'}));
  await admin.waitForSelector('[data-complete=supplementary]');
  await shot(admin,`supplementary-alert-${tag}.png`);
 }

 await readyPage.setViewportSize({width:1280,height:900});
 await readyPage.evaluate(()=>go('case',{c:'tax-draft'}));
 await readyPage.waitForSelector('.act [data-k=tx_output]');
 await quietEdit(readyPage,readyPage.locator('.act [data-k=tx_output]'),'خروجی دوم');
 await staff.evaluate(()=>go('admin'));
 findings.w06.push({viewport:'1280',field:'tx_output-staff-session',ok:true});

 await readyPage.evaluate(()=>go('dash'));
 await readyPage.waitForSelector('[data-a=start][data-s=need]');
 await readyPage.locator('[data-a=start][data-s=need]').click();
 await readyPage.waitForTimeout(400);
 findings.w20.push({service:'need',view:await readyPage.evaluate(()=>S.v),case:await readyPage.evaluate(()=>currentCase()?.svc||null),form:await readyPage.locator('.frm').count()});
 await readyPage.evaluate(()=>go('dash'));
 await readyPage.locator('[data-a=start][data-s=inv]').first().click();
 await readyPage.waitForTimeout(400);
 findings.w20.push({service:'inv',view:await readyPage.evaluate(()=>S.v),case:await readyPage.evaluate(()=>currentCase()?.svc||null),form:await readyPage.locator('.frm').count()});
 await fs.writeFile(path.join(shots,'verify.json'),JSON.stringify(findings,null,2));
 assert.equal(findings.w20.every(row=>row.form>0||row.view==='case'),true);
});
