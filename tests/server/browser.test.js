'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server');

test('two isolated browser contexts submit, review and receive a decision within five seconds',async(t)=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-browser-'));
 const app=await createApp({directory:dir,env:{SEED_DEMO:'1'},jobs:false});
 const url=await app.listen({host:'localhost',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const [a,b]=await Promise.all([browser.newContext(),browser.newContext()]);
 const customer=await a.newPage(), expert=await b.newPage();
 const errors=[];
 for(const page of [customer,expert]){
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(5000);
 }
 const click=(page,action,attrs='')=>page.locator('[data-a='+action+']'+attrs).first().click();
 const signin=async (page,user)=>{
  await page.goto(url);
  await click(page,'login');
  await page.fill('#lu',user);await page.fill('#lp','novaco-demo-2026');
  await click(page,'dologin');
 };
 await Promise.all([signin(customer,'demo-company'),signin(expert,'demo-tax')]);
 await customer.waitForFunction(()=>S.v==='dash');
 await expert.waitForFunction(()=>S.v==='admin');
 await click(customer,'start','[data-s=tax]');
 await customer.waitForFunction(()=>currentCase()?.cur==='t2' && !r4Saving);
 await customer.locator('[data-fk=aw] input[value="بله"]').check();
 await customer.locator('[data-fk=rd] input[value="بله"]').check();
 await click(customer,'ufrm');
 await customer.waitForFunction(()=>currentCase()?.cur==='t6'&&!r4Saving);
 assert.equal(await customer.locator('[data-k=co_name]').inputValue(),'شرکت نمونه');
 await customer.fill('[data-k=nat_id]','0012345678');
 await customer.fill('[data-k=ceo_name]','مدیر آزمون');
 await customer.locator('.act .fld[data-ty=nda] input').check();
 const upload=customer.locator('.act input[type=file]');
 await upload.setInputFiles({name:'commitment.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.0\ncommitment')});
 await customer.waitForFunction(()=>!!document.querySelector('.act input[type=file]')?.dataset.bid);
 await click(customer,'ufrm');
 const cid=await customer.evaluate(()=>currentCase()?.id);
 await expert.waitForFunction(id=>DB.cases.some(c=>c.id===id&&c.cur==='t6b'&&c.d.t6),cid,{timeout:5000});
 await expert.locator('[data-a=acase][data-c="'+cid+'"]').waitFor({timeout:5000});
 await click(expert,'acase','[data-c="'+cid+'"]');
 assert.ok(await expert.waitForFunction(id=>currentCase()?.id===id,cid,{timeout:5000}));
 await click(customer,'inbox');
 const decision=expert.locator('[data-a=adec][data-i="0"]');
 await decision.click();
 await customer.locator('article').filter({hasText:'تأیید، ثبت تاریخ ایجاد اکانت'}).first().waitFor({timeout:5000});
 assert.deepEqual(errors,[]);
 assert.equal(await customer.evaluate(()=>localStorage.getItem('np-db')),null);
 assert.equal(await expert.evaluate(()=>localStorage.getItem('np-db')),null);
});

test('company registration verifies one liaison SMS code, captcha, terms and the five-section gate on mobile',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-v4-'));
 const app=await createApp({directory:dir,env:{DEMO_OTP:'1'},jobs:false});
 const url=await app.listen({host:'localhost',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(7500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const click=action=>page.locator('[data-a='+action+']').first().click();
 await page.goto(url);
 await page.locator('[data-r=kb]').first().click();
 for(const [key,value] of Object.entries({name:'شرکت آزمایشی',rd_name:'مدیر نمونه',mob:'09123455555',mail:'rd@example.org',liaison_name:'رابط نمونه',liaison_role:'رابط',mob2:'09123455556',liaison_mail:'contact@example.org',user:'company-v4',pw:'example-password-42'}))
  await page.fill('[data-k='+key+']',value);
 await click('termsopen');
 assert.match(await page.locator('#terms-dialog').innerText(),/اولویت‌بندی سرمایه‌گذاری/);
 await click('termsread');await page.check('#terms-accept');
 await click('regsend');
 await page.waitForSelector('#oc');
 const {codes,answer}=await page.evaluate(()=>({codes:S.demoCodes,answer:String(S.captcha[0]+S.captcha[1])}));
 assert.equal(codes.length,1);
 for(const [i,code] of codes.entries())await page.fill('#o'+(i+1),code);
 await page.fill('#oc',answer);
 await click('otpok');
 await page.waitForSelector('[data-f=regs2]');
 assert.equal(await page.locator('[data-f=regs2] fieldset').count(),5);
 assert.equal(await page.locator('[data-fk=eco_reg]').count(),0);
 await page.fill('[data-k=reg_no]','87654');
 assert.equal(await page.locator('[data-a=previewCalls]').count(),0);
 assert.equal(await page.inputValue('[data-k=reg_no]'),'87654');
 assert.deepEqual(errors,[]);
});

test('published shop photo loads and the buyer can open details and submit a persistent order',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-shop-'));
 const app=await createApp({directory:dir,env:{SEED_DEMO:'1'},jobs:false});
 const url=await app.listen({host:'localhost',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const file='file-22222222-1111-4444-3333-555555555555';
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 await fs.writeFile(path.join(dir,'files','shop.png'),bytes);
 const db=app.db,now=new Date().toISOString();
 const hash=db.prepare('SELECT password_hash FROM accounts WHERE id=?').get('u-demo-sub').password_hash;
 require('../../server/auth').addAccount(db,{id:'supplier',username:'supplier',kind:'user',role:'kb',name:'Supplier',passwordHash:hash,data:{}});
 db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('published','plans','supplier','xok','{}',now,now);
 db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)').run(file,'supplier','published','shop.png','image/png',bytes.length,'sample','shop.png');
 db.prepare('INSERT INTO plans(id,case_id,owner_id,data) VALUES(?,?,?,?)').run('shop-id','published','supplier',JSON.stringify({id:'shop-id',uid:'supplier',t:'نمونه',d:{media:[file]}}));
 const p=await browser.newPage({viewport:{width:1280,height:850}});
 p.setDefaultTimeout(7500);
 const click=a=>p.locator('[data-a='+a+']').first().click();
 await p.goto(url);await click('login');await p.fill('#lu','demo-company');await p.fill('#lp','novaco-demo-2026');
 await click('dologin');await click('plist');
 await p.waitForFunction(()=>document.querySelector('.pcard img')?.naturalWidth===1);
 await click('pdp');await click('preqgo');await p.fill('#onote','تحویل آزمایشی');await click('orderok');
 await p.waitForFunction(()=>DB.cases.some(c=>c.svc==='preq'&&c.version));
 const entry=db.prepare("SELECT data FROM case_log WHERE step='q1'").get();
 assert.match(JSON.parse(entry.data).txt,/تحویل آزمایشی/);
});

test('faculty can edit a returned registration, resubmit and browse calls while waiting',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-return-'));
 const app=await createApp({directory:dir,env:{DEMO_OTP:'1'},jobs:false});
 const url=await app.listen({host:'localhost',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const {addAccount,passwordHash}=require('../../server/auth');
 const reg={name:'نمونه',name_en:'Faculty',nid:'1111111111',org:'University',faculty:'Engineering',field:'test',major:'test',pos:'هیئت علمی',rank:'استاد تمام',mob:'09128888999',mail:'new@uni.ac.ir'};
 const password='test-faculty-local';
 const proof='file-22222222-1111-4444-3333-555555555555';
 const profile={postal:'1122334455',address:'test',edu:[['کارشناسی','فیزیک']],research_counts:[['0']],fac_doc:proof};
 addAccount(app.db,{id:'faculty',username:'faculty',kind:'user',role:'fac',name:reg.name,status:'rejected',passwordHash:await passwordHash(password),data:{reg,vmob:reg.mob,fst:'rej',fnote:'اصلاح نام',prof:{done:1,d:profile}}});
 app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)').run(proof,'faculty',null,'proof.pdf','application/pdf',10,'fixture','fixture');
 app.db.prepare('INSERT INTO calls(id,data) VALUES (?,?)').run('c-test',JSON.stringify({title:'فراخوان آزمایشی',who:'هر دو',code:'QA',desc:'شرح',dl:'1405/11/11'}));
 const p=await browser.newPage({viewport:{width:390,height:844}});
 const failures=[];p.on('response',r=>{if(r.status()>=400)failures.push(r.status())});
 p.setDefaultTimeout(7500);
 const click=a=>p.locator('[data-a='+a+']').first().click();
 await p.goto(url);await click('login');await p.fill('#lu','faculty');await p.fill('#lp',password);await click('dologin');
 await click('prof');
 assert.equal(await p.locator('[data-fk=fac_doc_type]').count(),0);
 await p.fill('[data-k=name]','نام اصلاح شده');
 await p.fill('[data-k=address]','نشانی اصلاح شده');
 p.on('pageerror',e=>failures.push(e.message));
 const sent=p.waitForResponse(r=>r.url().endsWith('/api/faculty/correct'));
 await click('correctFaculty');
 assert.equal(await p.locator('.bad').count(),0);
 const response=await sent;assert.equal(response.status(),200,await response.text());
 await click('calls');await click('apply');
 assert.equal(await p.evaluate(()=>S.v),'calls');
 assert.deepEqual(failures,[]);
 assert.equal(app.db.prepare('SELECT count(*) FROM cases').pluck().get(),0);
 assert.equal(app.db.prepare('SELECT name FROM accounts WHERE id=?').pluck().get('faculty'),'نام اصلاح شده');
});

test('administrator edits an invitation, changes both gates and removes it from the roster',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-roster-'));
 const app=await createApp({directory:dir,env:{SEED_SAMPLE_SUBS:'Test|V4QA|invitation-fixture|0|0'},jobs:false});
 const url=await app.listen({host:'localhost',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const {addAccount,passwordHash}=require('../../server/auth');
 const password='local-admin-fixture';
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'Admin',passwordHash:await passwordHash(password),data:{}});
 const p=await browser.newPage({viewport:{width:1280,height:850}});
 p.setDefaultTimeout(7500);
 p.on('dialog',d=>d.accept());
 const click=a=>p.locator('[data-a='+a+']').first().click();
 await p.goto(url);await click('login');await p.fill('#lu','admin');await p.fill('#lp',password);await click('dologin');
 await p.locator('[data-a=atab][data-t=subs]').click();
 await click('editSub');
 assert.ok(!(await p.locator('main').innerText()).includes('undefined'));
 await p.fill('#subName','شرکت آزمون');
 await p.fill('#subPassword','new-invite-fixture');
 await p.check('#subFore');await p.check('#subInv');
 await click('saveSub');
 await p.waitForFunction(()=>DB.subs.some(s=>s.name==='شرکت آزمون'&&s.inv&&s.fore));
 await click('archiveSub');
 await p.waitForFunction(()=>DB.subs.length===0);
 assert.equal(app.db.prepare('SELECT archived FROM sub_codes WHERE code=?').pluck().get('V4QA'),1);
});

test('an approved company reads the call description, poster and RFP and is asked for its profile before applying',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-call-'));
 const app=await createApp({directory:dir,env:{},jobs:false});
 const url=await app.listen({host:'localhost',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const {addAccount,passwordHash}=require('../../server/auth');
 const password='local-call-fixture',hash=await passwordHash(password);
 for(const [id,kind,role,data] of [['admin','admin','admin',{}],['reader','user','kb',{s2:1,ast:'ok'}]])
  addAccount(app.db,{id,username:id,kind,role,name:id,passwordHash:hash,data});
 const signin=async user=>{
  const p=await browser.newPage({viewport:{width:1280,height:850}});
  p.setDefaultTimeout(7500);
  await p.goto(url);await p.locator('[data-a=login]').first().click();
  await p.fill('#lu',user);await p.fill('#lp',password);await p.click('[data-a=dologin]');
  return p;
 };
 const p=await signin('admin');
 await p.locator('[data-a=atab][data-t=calls]').click();
 await p.fill('[data-k=call_title]','فراخوان آزمایشی');
 await p.fill('[data-k=code]','QA-100');
 await p.selectOption('[data-k=who]','هر دو');
 await p.click('[data-k=dl]');await p.locator('.cal [data-a=calday]').first().click();
 await p.fill('[data-k=desc]','توضیحات');
 for(const k of ['poster','rfp']){
  await p.locator('[data-fk='+k+'] input[type=file]').setInputFiles({name:k+'.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.0\n'+k)});
  await p.waitForFunction(k=>!!document.querySelector('[data-fk='+k+'] input[type=file]').dataset.bid,k);
 }
 await p.click('[data-a=newcall]');
 await p.waitForFunction(()=>DB.calls.some(c=>c.version&&c.poster&&c.rfp));
 const applicant=await signin('reader');
 await applicant.click('[data-a=calls]');
 const files=applicant.locator('.svc a[download]');
 assert.equal(await files.count(),2);
 for(const link of await files.all()){
  const r=await applicant.evaluate(async h=>{const x=await fetch(h);return {s:x.status,t:await x.text()}},await link.getAttribute('href'));
  assert.equal(r.s,200);
  assert.equal(r.t.split('\n')[1]+'.pdf',await link.getAttribute('download'));
 }
 await applicant.click('.call-more summary');
 await applicant.click('[data-a=apply]');
 await applicant.waitForSelector('[data-f=pcom]');
 assert.equal(app.db.prepare('SELECT count(*) FROM cases').pluck().get(),0);
});
