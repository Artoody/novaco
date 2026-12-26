'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const fsSync=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const zlib=require('node:zlib');
const {chromium}=require('playwright');
require('../auto-review');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');

const password='journey-password-r4';
const pending='در انتظار فهرست رسمی';
const shots=path.join(__dirname,'..','..','reports','tax-credit-shots');

function buildZip(files){
 const locals=[],cds=[]; let offset=0;
 for(const file of files){
  const data=Buffer.from(file.text), comp=zlib.deflateRawSync(data), name=Buffer.from(file.name), crc=zlib.crc32(data);
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50,0); local.writeUInt16LE(20,4); local.writeUInt16LE(8,8);
  local.writeUInt32LE(crc,14); local.writeUInt32LE(comp.length,18); local.writeUInt32LE(data.length,22); local.writeUInt16LE(name.length,26);
  locals.push(Buffer.concat([local,name,comp]));
  const cd=Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50,0); cd.writeUInt16LE(20,4); cd.writeUInt16LE(20,6); cd.writeUInt16LE(8,10);
  cd.writeUInt32LE(crc,16); cd.writeUInt32LE(comp.length,20); cd.writeUInt32LE(data.length,24); cd.writeUInt16LE(name.length,28); cd.writeUInt32LE(offset,42);
  cds.push(Buffer.concat([cd,name]));
  offset+=locals.at(-1).length;
 }
 const central=Buffer.concat(cds), eocd=Buffer.alloc(22);
 eocd.writeUInt32LE(0x06054b50,0); eocd.writeUInt16LE(files.length,8); eocd.writeUInt16LE(files.length,10);
 eocd.writeUInt32LE(central.length,12); eocd.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,central,eocd]);
}
function workbook(){
 return buildZip([
  {name:'[Content_Types].xml',text:'<?xml version="1.0"?><Types><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>'},
  {name:'xl/workbook.xml',text:'<?xml version="1.0"?><workbook><sheets><sheet name="OutSource"/></sheets></workbook>'},
  {name:'xl/worksheets/sheet1.xml',text:'<?xml version="1.0"?><worksheet><sheetData/></worksheet>'}
 ]);
}

test('API browser journey follows both onboarding branches through staff review',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-journey-'));
 const assetDir=path.join(dir,'tax-assets');
 await fs.mkdir(assetDir);
 await fs.writeFile(path.join(assetDir,'depreciation-table.pdf'),Buffer.from('\x89PNG\r\n\x1a\nsynthetic-table'));
 await fs.writeFile(path.join(assetDir,'trl-guide.pdf'),Buffer.from('%PDF-1.0\nsynthetic TRL guide'));
 const app=await createApp({directory:dir,env:{TAX_ASSETS_DIR:assetDir},jobs:false});
 const hash=await passwordHash(password);
 const now=new Date().toISOString();
 const ready={branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['پژوهشگر','کارشناس']],goods:[['کالا','شرح']],equipment:[['تجهیز','شرح']]};
 for(const row of [
  {id:'hasco',kind:'user',role:'sub',username:'hasco',name:'شرکت حساب‌دار',passwordHash:hash,data:{s2:1},termsAt:now,termsVersion:'r3-demo-1'},
  {id:'noneco',kind:'user',role:'sub',username:'noneco',name:'شرکت بدون حساب',passwordHash:hash,data:{s2:1},termsAt:now,termsVersion:'r3-demo-1'},
  {id:'oldco',kind:'user',role:'sub',username:'oldco',name:'شرکت قدیمی',passwordHash:hash,data:{s2:1,taxPrep:ready},termsAt:now,termsVersion:'r3-demo-1'},
  {id:'taxstaff',kind:'staff',role:'unit',username:'taxstaff',name:'کارشناس اعتبار',passwordHash:hash,data:{perm:{tax:'expert'}},termsAt:now,termsVersion:'r3-demo-1'}
 ]) addAccount(app.db,row);
 const stamp=now;
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('hist-t6','tax','oldco','t6',JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:['t2','t6']}),stamp,stamp);
 app.db.prepare("INSERT INTO case_participants VALUES('hist-t6','oldco','owner')").run();
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('hist-file','tax','oldco','t14',JSON.stringify({d:{t14:{tx_title:'قدیمی',tx_docs:['file-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb']}},dr:{},xs:{},thread:{},ready:{},vis:['t14']}),stamp,stamp);
 app.db.prepare("INSERT INTO case_participants VALUES('hist-file','oldco','owner')").run();
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('hist-cost','tax','oldco','t24',JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:['t24']}),stamp,stamp);
 app.db.prepare("INSERT INTO case_participants VALUES('hist-cost','oldco','owner')").run();
 app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)').run('file-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','oldco','hist-file','old-questionnaire.pdf','application/pdf',12,'oldhash','oldhash');
 fsSync.mkdirSync(path.join(dir,'files'),{recursive:true});
 fsSync.writeFileSync(path.join(dir,'files','oldhash'),Buffer.from('%PDF-1.0\nold'));
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 fsSync.mkdirSync(shots,{recursive:true});
 const errors=[];
 const open=async viewport=>{
  const context=await browser.newContext({viewport,acceptDownloads:true});
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror',error=>errors.push(error.message));
  return {context,page};
 };
 const signin=async (page,user)=>{
  await page.goto(url);
  await page.locator('[data-a=login]').first().click();
  await page.fill('#lu',user); await page.fill('#lp',password);
  await page.locator('[data-a=dologin]').click();
  await page.waitForFunction(()=>S.v==='dash'||S.v==='admin');
 };
 const fillProfile=async page=>{
  await page.waitForSelector('[data-tax=profile]');
  const people=page.locator('.frm[data-f=txprof] [data-k=tx_people] tr').nth(1);
  await people.locator('input,select').nth(0).fill('پژوهشگر آزمون');
  await people.locator('input,select').nth(1).fill('ایرانی');
  await people.locator('input,select').nth(2).fill('0012345678');
  await people.locator('input,select').nth(3).fill('برق');
  await people.locator('select').selectOption({index:1});
  await people.locator('input,select').nth(5).fill('کارشناس');
  await people.locator('input,select').nth(6).fill('12');
  const goods=page.locator('.frm[data-f=txprof] [data-k=tx_goods] tr').nth(1);
  await goods.locator('input,select,textarea').nth(0).fill('کالای آزمون');
  await goods.locator('select').selectOption({index:1});
  for(const i of [2,3,4])await goods.locator('input,select,textarea').nth(i).fill('آزمون');
  const equip=page.locator('.frm[data-f=txprof] [data-k=tx_equip] tr').nth(1);
  await equip.locator('input,select,textarea').nth(0).fill('تجهیز آزمون');
  await equip.locator('input,select,textarea').nth(1).fill('1');
  await equip.locator('textarea').fill('مشخصات آزمون');
  await equip.locator('select').selectOption({index:1});
  await page.locator('[data-a=taxprofile]').click();
  await page.waitForSelector('[data-tax=list]');
 };
 const fillProject=async (page,exec)=>{
  await page.waitForSelector('.act [data-k=tx_title]');
  assert.equal(await page.evaluate(()=>currentCase()?.cur),'t14');
  assert.ok(await page.locator('.act [data-fk=tx_imgs] input').count());
  const guide=page.locator('.act [data-asset="trl-guide.pdf"]');
  assert.equal(await guide.count(),1);
  assert.equal(await page.locator('.act .tax-sec > summary > span[aria-hidden=true]').count()>0,true);
  assert.equal(await page.locator('.frm[data-f=tx7]').count(),0);
  await page.fill('.act [data-k=tx_title]','پروژه آزمون');
  await page.selectOption('.act [data-k=tx_exec]',exec);
  // The guide opens the project breakdown, which only exists for work the company does itself.
  if(await page.locator('.act [data-k=tx_scale]').first().isVisible()){
   const guideLink=guide.getByRole('link',{name:'دانلود راهنمای TRL'});
   await guideLink.waitFor();
   assert.equal((await page.request.get(new URL(await guideLink.getAttribute('href'),url).href)).status(),200);
  }
  await page.fill('.act [data-k=tx_year]','1405');
  await page.selectOption('.act [data-k=tx_tech]','سخت‌افزارهای برق و الکترونیک، تجهیزات پزشکی، لیزر و فوتونیک');
  await page.selectOption('.act [data-k=tx_sub]','الکترونیک');
  await page.fill('.act [data-k=tx_priority]','اولویت آزمون');
  await page.selectOption('.act [data-k=tx_ind]','صنایع الکترونیک و نیمه‌رساناها');
  await page.fill('.act [data-k=tx_tech_name]','مدیر فنی');
  await page.fill('.act [data-k=tx_tech_phone]','09120000000');
  await page.selectOption('.act [data-k=tx_ptype]','محصول جدید');
  await page.selectOption('.act [data-k=tx_goal]','تولید محصول جدید یا ارتقاء محصولات موجود');
  await page.selectOption('.act [data-k=tx_reg_type]','ساخت و تولید نمونه اولیه');
  await page.fill('.act [data-k=tx_problem]','مسئله');
  const output=page.locator('.act [data-k=tx_output]');
  await output.scrollIntoViewIfNeeded();
  await output.focus();
  // Smooth scrolling from the focus call must finish before the position is recorded.
  await page.evaluate(async()=>{let last;do{last=scrollY;await new Promise(r=>setTimeout(r,150))}while(scrollY!==last)});
  const before=await output.evaluate(input=>{window.qaTaxEditor=input;return scrollY});
  const caseId=await page.evaluate(()=>currentCase().id);
  await staffBox.page.evaluate(()=>{window.qaDraftEvents=[];r4Stream.addEventListener('records',e=>window.qaDraftEvents.push(...JSON.parse(e.data)),{once:false})});
  await output.fill('خروجی');
  await page.waitForFunction(()=>dbBase.cases.find(c=>c.id===currentCase().id)?.dr.t14?.tx_output==='خروجی'&&!r4Saving);
  assert.equal(await output.evaluate(input=>input===window.qaTaxEditor&&input===document.activeElement),true);
  assert.ok(Math.abs((await page.evaluate(()=>scrollY))-before)<4);
  assert.equal(await staffBox.page.evaluate(id=>window.qaDraftEvents.some(event=>event.id===id||event.collection==='draft'),caseId),false);
  await page.fill('.act [data-k=tx_commerc]','تجاری');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  await page.locator('.act [data-fk=tx_imgs] input[type=file]').setInputFiles({name:'schematic.png',mimeType:'image/png',buffer:png});
  await page.locator('.act [data-fk=tx_imgs] .fm-list li').waitFor();
  await page.locator('.act [data-fk=tx_id_card] input[type=file]').setInputFiles({name:'card.png',mimeType:'image/png',buffer:png});
  await page.waitForFunction(()=>!!document.querySelector('.act [data-fk=tx_id_card] input')?.dataset.bid);
  await page.fill('.act [data-k=tx_innov_co]','نوآوری شرکت');
  await page.fill('.act [data-k=tx_innov_ir]','نوآوری کشور');
  await page.fill('.act [data-k=tx_national]','ملی');
  await page.fill('.act [data-k=tx_tech_acts]','اقدام');
  await page.fill('.act [data-k=tx_challenges]','چالش');
  if(exec==='کل یا بخش عمده توسط خود شرکت انجام می‌شود.'){
   await page.locator('.act [data-fk=tx_wbs]').waitFor();
   await page.locator('.act select[data-k=tx_wbs][data-c="0"]').first().selectOption('1');
   await page.locator('.act input[data-k=tx_wbs][data-c="1"]').first().fill('فعالیت');
   await page.locator('.act input[data-k=tx_wbs][data-c="2"]').first().fill('100');
   await page.locator('.act input[data-k=tx_wbs][data-c="3"]').first().fill('خود شرکت');
   await page.locator('.act input[data-k=tx_wbs][data-cal]').nth(0).evaluate(el=>{el.value='1405/01/01'});
   await page.locator('.act input[data-k=tx_wbs][data-cal]').nth(1).evaluate(el=>{el.value='1405/06/01'});
   await page.locator('.act select[data-k=tx_wbs][data-c="6"]').first().selectOption('3');
   await page.locator('.act select[data-k=tx_wbs][data-c="7"]').first().selectOption('4');
   await page.locator('.act select[data-k=tx_wbs][data-c="8"]').first().selectOption('مطالعاتی');
   await page.locator('.act [data-k=tx_scale][value="مطالعاتی"]').check();
   await page.selectOption('.act [data-k=tx_trl_s]','3');
   await page.locator('.act [data-k=tx_start]').click();
   await page.locator('[data-a=calday][data-d="1"]').first().click();
   assert.match(await page.locator('.act [data-k=tx_start]').inputValue(),/^[۰-۹]{4}\/[۰-۹]{2}\/۰۱$/);
   await page.selectOption('.act [data-k=tx_trl_e]','4');
   await page.locator('.act [data-k=tx_end]').click();
   await page.locator('[data-a=calday][data-d="1"]').first().click();
   assert.match(await page.locator('.act [data-k=tx_end]').inputValue(),/^[۰-۹]{4}\/[۰-۹]{2}\/۰۱$/);
   const costs=page.locator('.act [data-fk=tx_cbs] tr').nth(1).locator('input,select');
   await costs.nth(0).selectOption('ماشین‌آلات و تجهیزات آزمایشگاهی');
   await costs.nth(2).fill('6');await costs.nth(3).fill('1000000000');
   assert.equal(await costs.nth(6).inputValue(),'');
   await costs.nth(4).fill('10');
   assert.equal((await costs.nth(6).inputValue()).replace(/[^۰-۹]/g,''),'۵۰۰۰۰۰۰۰');
   await costs.nth(0).selectOption('اجاره فضا');
   assert.equal(await costs.nth(4).isDisabled(),true);
   for(const [index,value] of [[1,'اجاره آزمایشگاه'],[2,'1'],[3,'1000'],[5,'1500']])
    await costs.nth(index).fill(value);
   const claimed=costs.nth(5),base=costs.nth(6);
   assert.equal(await claimed.evaluate(el=>el.readOnly),false);
   assert.equal(await base.evaluate(el=>el.readOnly),true);
   await base.waitFor();
   assert.match(await base.inputValue(),/۱.?۰۰۰|1000/);
   assert.match(await claimed.inputValue(),/۱.?۵۰۰|1500/);
  }else{
   await page.locator('.act [data-k=ext_tech_name]').waitFor();
   await page.fill('.act [data-k=ext_tech_name]','مجری');
   await page.fill('.act [data-k=ext_tech_mob]','09120000000');
   await page.fill('.act [data-k=ext_tech_mail]','tech@example.org');
   await page.fill('.act [data-k=ext_cli_name]','رابط');
   await page.fill('.act [data-k=ext_cli_mob]','09120000001');
   await page.fill('.act [data-k=ext_cli_mail]','cli@example.org');
   await page.locator('.act [data-fk=ext_xlsx] input').setInputFiles({name:'workbook.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:workbook()});
   await page.waitForFunction(()=>!!document.querySelector('.act [data-fk=ext_xlsx] input')?.dataset.bid);
  }
  await page.locator('.act [data-a=ufrm]').click();
  await page.waitForFunction(()=>currentCase()?.cur==='t16'&&!r4Saving);
  return page.evaluate(()=>currentCase().id);
 };
 const decide=async (staff,id)=>{
  await staff.goto(url);
  await staff.locator('[data-a=acase][data-c="'+id+'"]').waitFor();
  await staff.locator('[data-a=acase][data-c="'+id+'"]').click();
  await staff.waitForFunction(id=>currentCase()?.id===id,id);
  await staff.locator('[data-a=adec][data-i="0"]').click();
  await staff.waitForFunction(id=>DB.cases.find(c=>c.id===id)?.cur==='t17'&&!r4Saving,id);
 };

 const desktop=await open({width:1280,height:900});
 const staffBox=await open({width:1280,height:900});
 await signin(desktop.page,'hasco');
 await signin(staffBox.page,'taxstaff');
 await desktop.page.locator('[data-a=start][data-s=tax]').click();
 await desktop.page.waitForSelector('[data-tax=onboard]');
 await desktop.page.locator('[data-a=taxbranch][data-k=has]').click();
 await desktop.page.fill('[data-k=etebar_user]','fictional-user');
 await desktop.page.fill('[data-k=etebar_pw]','fictional-portal-pass');
 await desktop.page.fill('[data-k=etebar_secret]','separate-secret-12');
 await desktop.page.locator('[data-a=taxseal]').click();
 await fillProfile(desktop.page);
 assert.equal((await desktop.page.locator('[data-tax=list]').innerText()).includes('۱۴۰۵'),false);
 await desktop.page.locator('[data-a=taxnew]').click();
 const internalId=await fillProject(desktop.page,'کل یا بخش عمده توسط خود شرکت انجام می‌شود.');
 await staffBox.page.locator('[data-a=acase][data-c="'+internalId+'"]').click();
 await staffBox.page.waitForFunction(id=>currentCase()?.id===id,internalId);
 await staffBox.page.locator('[data-a=adec][data-i="1"]').click();
 await desktop.page.waitForFunction(id=>DB.cases.find(c=>c.id===id)?.cur==='t14'&&!r4Saving,internalId);
 await desktop.page.locator('.act [data-a=ufrm]').click();
 await desktop.page.waitForFunction(id=>DB.cases.find(c=>c.id===id)?.cur==='t16'&&!r4Saving,internalId);
 await desktop.page.reload();
 await staffBox.page.reload();
 await desktop.page.waitForFunction(id=>currentCase()?.id===id&&currentCase()?.cur==='t16',internalId);
 await staffBox.page.waitForFunction(id=>DB.cases.find(c=>c.id===id)?.cur==='t16',internalId);
 assert.equal(app.db.prepare('SELECT cur FROM cases WHERE id=?').get(internalId).cur,'t16');
 if(!(await staffBox.page.locator('[data-a=adec][data-i="1"]').count())){
  await staffBox.page.locator('[data-a=acase][data-c="'+internalId+'"]').click();
  await staffBox.page.waitForFunction(id=>currentCase()?.id===id,internalId);
 }
 await staffBox.page.locator('[data-a=adec][data-i="1"]').click();
 await desktop.page.waitForFunction(id=>DB.cases.find(c=>c.id===id)?.cur==='t14'&&!r4Saving,internalId);
 const keptTitle=await desktop.page.inputValue('.act [data-k=tx_title]');
 await desktop.page.evaluate(()=>{
  const select=document.querySelector('.act [data-k=tx_tech]');
  const option=document.createElement('option');
  option.value='فناوری ساختگی'; option.textContent='فناوری ساختگی';
  select.appendChild(option); select.value='فناوری ساختگی';
 });
 await desktop.page.locator('.act [data-a=ufrm]').click();
 await desktop.page.waitForFunction(()=>document.body.innerText.includes('گزینه انتخاب‌شده در فهرست مجاز نیست')&&currentCase()?.cur==='t14'&&!r4Saving);
 assert.equal(app.db.prepare('SELECT cur FROM cases WHERE id=?').get(internalId).cur,'t14');
 assert.equal(await desktop.page.inputValue('.act [data-k=tx_title]'),keptTitle);
 await desktop.page.selectOption('.act [data-k=tx_tech]','سخت‌افزارهای برق و الکترونیک، تجهیزات پزشکی، لیزر و فوتونیک');
 await desktop.page.selectOption('.act [data-k=tx_sub]','الکترونیک');
 await desktop.page.selectOption('.act [data-k=tx_ind]','صنایع الکترونیک و نیمه‌رساناها');
 await desktop.page.fill('.act [data-k=tx_title]',keptTitle+' اصلاح');
 await desktop.page.waitForTimeout(700);
 await desktop.page.waitForFunction(()=>!r4Saving);
 await desktop.page.locator('.act [data-a=ufrm]').click();
 await desktop.page.waitForFunction(id=>DB.cases.find(c=>c.id===id)?.cur==='t16'&&!r4Saving,internalId);
 await staffBox.page.reload();
 await decide(staffBox.page,internalId);
 await desktop.page.waitForFunction(id=>DB.cases.find(c=>c.id===id)?.cur==='t17',internalId);

 const phone=await open({width:390,height:844});
 await signin(phone.page,'noneco');
 await phone.page.locator('[data-a=start][data-s=tax]').click();
 await phone.page.waitForSelector('[data-tax=onboard]');
 await phone.page.locator('[data-a=taxbranch][data-k=none]').click();
 await phone.page.waitForSelector('.frm[data-f=tx7]');
 if(!(await phone.page.inputValue('[data-k=co_name]'))) await phone.page.fill('[data-k=co_name]','شرکت بدون حساب');
 await phone.page.fill('[data-k=nat_id]','10101234567');
 await phone.page.fill('[data-k=ceo_name]','مدیر آزمون');
 await phone.page.fill('[data-k=ceo_nid]','0012345678');
 await phone.page.locator('.frm[data-f=tx7] input[type=checkbox]').check();
 await phone.page.locator('.frm[data-f=tx7] input[type=file]').setInputFiles({name:'signed.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.0\nsigned')});
 await phone.page.waitForFunction(()=>!!document.querySelector('.frm[data-f=tx7] input[type=file]')?.dataset.bid);
 await phone.page.locator('[data-a=taxcommit]').click();
 await phone.page.waitForFunction(()=>U()?.taxPrep?.commitmentStatus==='submitted');
 await staffBox.page.locator('[data-a=admin]').first().click().catch(()=>{});
 await staffBox.page.goto(url);
 await staffBox.page.waitForFunction(()=>S.v==='admin');
 await staffBox.page.locator('[data-a=taxdecide][data-k=accepted][data-u=noneco]').click();
 await phone.page.waitForFunction(()=>U()?.taxPrep?.commitmentStatus==='accepted');
 await phone.page.locator('.brand[data-a=dash]').click();
 await phone.page.locator('[data-a=start][data-s=tax]').click();
 await fillProfile(phone.page);
 await phone.page.locator('[data-a=taxnew]').click();
 const outId=await fillProject(phone.page,'کل یا بخش عمده توسط شرکت دانش‌بنیان/فناور انجام می‌شود.');
 await staffBox.page.goto(url);
 await staffBox.page.waitForFunction(()=>S.v==='admin');
 await decide(staffBox.page,outId);
 await phone.page.waitForFunction(id=>DB.cases.find(c=>c.id===id)?.cur==='t17',outId);

 const legacy=await open({width:390,height:844});
 await signin(legacy.page,'oldco');
 await legacy.page.locator('[data-a=start][data-s=tax]').click();
 await legacy.page.waitForSelector('[data-tax=list]');
 await legacy.page.locator('[data-a=case][data-c=hist-t6]').click();
 await legacy.page.waitForFunction(()=>currentCase()?.id==='hist-t6'&&currentCase()?.cur==='t6');
 await legacy.page.locator('.brand[data-a=dash]').click();
 await legacy.page.locator('[data-a=start][data-s=tax]').click();
 await legacy.page.locator('[data-a=case][data-c=hist-file]').click();
 await legacy.page.waitForFunction(()=>currentCase()?.id==='hist-file'&&currentCase()?.cur==='t14');
 assert.match(await legacy.page.locator('body').innerText(),/old-questionnaire\.pdf/);
 await legacy.page.locator('.brand[data-a=dash]').click();
 await legacy.page.locator('[data-a=start][data-s=tax]').click();
 await legacy.page.locator('[data-tax-row][data-c=hist-cost] td[data-label="پروژه"] [data-a=case]').click();
 await legacy.page.waitForSelector('details.depr');
 await legacy.page.waitForFunction(()=>!document.querySelector('.toast'));
 await legacy.page.screenshot({path:path.join(shots,'costs-390.png'),fullPage:true});
 assert.match(await legacy.page.locator('details.depr').innerText(),/معمولاً ۱۰ درصد/);
 const download=legacy.page.locator('[data-asset="depreciation-table.pdf"] a');
 await download.waitFor();
 const [file]=await Promise.all([legacy.page.waitForEvent('download'),download.click()]);
 assert.equal(file.suggestedFilename(),'depreciation-table.pdf');
 assert.equal(app.db.prepare("SELECT cur FROM cases WHERE id='hist-t6'").get().cur,'t6');
 assert.equal(app.db.prepare("SELECT cur FROM cases WHERE id='hist-file'").get().cur,'t14');
 assert.deepEqual(errors,[]);
 await desktop.context.close(); await staffBox.context.close(); await phone.context.close(); await legacy.context.close();
});
