'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
require('../auto-review');
const {createApp}=require('../../server');

test('the admin panel lists and answers company tickets even without a separate support account',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-admin-tickets-'));
 const setupToken='test-setup-token-more-than-24-chars';
 const app=await createApp({directory,env:{SEED_DEMO:'1',ADMIN_SETUP_TOKEN:setupToken},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 app.db.prepare("UPDATE accounts SET status='disabled' WHERE kind='support'").run();
 app.db.prepare("INSERT INTO chats(id,account_id,topic) VALUES ('old-ticket','u-demo-sub','general')").run();
 app.db.prepare("INSERT INTO chat_messages(id,chat_id,account_id,text,at) VALUES ('old-message','old-ticket','u-demo-sub','پیام قدیمی',?)").run(new Date().toISOString());
 const admin=await app.inject({method:'POST',url:'/api/login',headers:{'x-novaco':'1'},payload:{username:'admin',password:'admin-password-1',setupToken}});
 assert.equal(admin.statusCode,200,admin.body);
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 try {
  const company=await browser.newPage({viewport:{width:390,height:844}});
  const desk=await browser.newPage({viewport:{width:1280,height:850}});
  const cookie=admin.headers['set-cookie'].split(';')[0];
  await desk.context().addCookies([{name:'novaco_session',value:cookie.split('=')[1],url}]);
  await desk.goto(url);
  await desk.locator('[data-a=atab][data-t=support]').click();
  await desk.locator('[data-a=supportthread][data-i=old-ticket]').click();
  await desk.locator('.tk-log').getByText('پیام قدیمی',{exact:false}).waitFor();
  await company.goto(url);
  await company.locator('header [data-a=login]').first().click();
  await company.locator('#lu').fill('demo-company');
  await company.locator('#lp').fill('novaco-demo-2026');
  await company.locator('[data-a=dologin]').click();
  await company.waitForFunction(()=>r4Identity?.id==='u-demo-sub');
  await company.locator('.account-menu summary').click();
  await company.locator('.account-menu [data-a=support]').click();
  await company.locator('[data-a=tknew]').first().click();
  await company.locator('.tk-kind label').filter({hasText:'سؤال دارم'}).click();
  await company.locator('#tk-title').fill('اصلاح پرونده آینده‌پژوهی');
  await company.locator('#tk-text').fill('درخواست آزمایشی اصلاح پرونده');
  await company.locator('[data-a=tkcreate]').click();
  const thread=desk.locator('[data-a=supportthread]').filter({hasText:'آینده‌پژوهی'});
  await thread.locator('.tk-n').waitFor();
  await thread.click();
  await desk.getByText('درخواست آزمایشی اصلاح پرونده',{exact:false}).last().waitFor();
  await desk.locator('#support-message').fill('پاسخ آزمایشی ادمین');
  await desk.locator('.tk-send').click();
  await company.locator('.tk-b:not(.me)').filter({hasText:'پاسخ آزمایشی ادمین'}).waitFor();
  await desk.reload();
  await desk.locator('[data-a=tktab][data-t=wt]').click();
  await desk.locator('[data-a=supportthread]').filter({hasText:'آینده‌پژوهی'}).click();
  await desk.locator('.tk-b.me').filter({hasText:'پاسخ آزمایشی ادمین'}).waitFor();
  assert.equal(app.db.prepare("SELECT COUNT(*) FROM inbox WHERE account_id='u-demo-sub' AND json_extract(data,'$.threadId') IS NOT NULL").pluck().get(),0);
 } finally {await browser.close()}
});

test('foresight history hides unused questionnaire branches and shows no future steps after delivery',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-fore-history-'));
 const app=await createApp({directory,env:{SEED_DEMO:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const now=new Date().toISOString();
 const data={vis:['o0','o_epc','o2'],d:{o_epc:{epc_q1:'پاسخ آزمایشی'}},dr:{},xs:{}};
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('fore-history','fore','u-demo-sub','o2',JSON.stringify(data),now,now);
 app.db.prepare("INSERT INTO case_participants VALUES('fore-history','u-demo-sub','owner')").run();
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(url);
  await page.locator('header [data-a=login]').first().click();
  await page.locator('#lu').fill('demo-company');
  await page.locator('#lp').fill('novaco-demo-2026');
  await page.locator('[data-a=dologin]').click();
  const openCase=async()=>{
   await page.waitForFunction(()=>DB.cases.some(c=>c.id==='fore-history'));
   await page.evaluate(()=>go('case',{c:'fore-history'}));
  };
  await openCase();
  const history=page.locator('.case aside');
  assert.match(await history.textContent(),/پرسشنامه آینده‌پژوهی برای شرکت‌های EPC/);
  assert.doesNotMatch(await history.textContent(),/پرسشنامه آینده‌پژوهی برای شرکت (تولیدی|سرمایه‌گذاری)/);
  assert.match(await history.locator('.tl-live').textContent(),/جلسه تکمیلی/);
  data.vis.push('o2b','o3','o4','xok');
  app.db.prepare("UPDATE cases SET cur='xok',data=?,version=version+1 WHERE id='fore-history'").run(JSON.stringify(data));
  await page.reload();
  await openCase();
  assert.match(await history.locator('.tl-live').textContent(),/نتیجه تحویل شد/);
  assert.equal(await history.locator('.tl-live > li').count(),1);
  assert.equal(await history.locator('.tl-later').count(),0);
  assert.match(await history.locator('.tl-done').textContent(),/پرسشنامه آینده‌پژوهی برای شرکت‌های EPC/);
 } finally {await browser.close()}
});

test('mark all read persists 93 unread messages from a 145-message inbox and leaves the other account alone',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-inbox-'));
 const setupToken='test-setup-token-more-than-24-chars';
 const app=await createApp({directory,env:{SEED_DEMO:'1',ADMIN_SETUP_TOKEN:setupToken},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const admin=await app.inject({method:'POST',url:'/api/login',headers:{'x-novaco':'1'},payload:{username:'admin',password:'admin-password-1',setupToken}});
 assert.equal(admin.statusCode,200,admin.body);
 const insert=app.db.prepare('INSERT INTO inbox(id,account_id,data,read) VALUES (?,?,?,?)');
 for(let i=0;i<145;i++){
  const id='qa-msg-'+i;
  insert.run(id,'admin',JSON.stringify({id,title:'پیام آزمایشی',text:'پیام صندوق',at:new Date().toISOString()}),i<93?0:1);
 }
 insert.run('qa-other','u-demo-sub',JSON.stringify({id:'qa-other'}),0);
 const cookie=admin.headers['set-cookie'].split(';')[0];
 const oversized=await app.inject({method:'PATCH',url:'/api/records',headers:{cookie,'x-novaco':'1'},payload:{
  records:Array.from({length:93},(_,i)=>({collection:'inbox',id:'qa-msg-'+i,version:1,data:{read:true}}))
 }});
 assert.equal(oversized.statusCode,400);
 assert.equal(oversized.json().error,'invalid_batch');
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.context().addCookies([{name:'novaco_session',value:cookie.split('=')[1],url}]);
  await page.goto(url);
  await page.locator('header [data-a=inbox]').first().click();
  await page.waitForFunction(()=>inboxItems().filter(m=>!m.read).length===93);
  const response=page.waitForResponse(res=>res.url().endsWith('/api/inbox/read-all'));
  await page.getByRole('button',{name:'خواندن همه',exact:true}).click();
  assert.equal((await response).status(),200);
  await page.waitForFunction(()=>inboxItems().length===145&&inboxItems().every(m=>m.read));
  await page.reload();
  await page.waitForFunction(()=>inboxItems().length===145&&inboxItems().every(m=>m.read));
  assert.equal(app.db.prepare("SELECT read FROM inbox WHERE id='qa-other'").pluck().get(),0);
  const retry=await app.inject({method:'POST',url:'/api/inbox/read-all',headers:{cookie,'x-novaco':'1'},payload:{}});
  assert.equal(retry.statusCode,200,retry.body);
  assert.equal(app.db.prepare("SELECT version FROM inbox WHERE id='qa-msg-0'").pluck().get(),2);
  assert.equal(app.db.prepare("SELECT version FROM inbox WHERE id='qa-msg-144'").pluck().get(),1);
 } finally {await browser.close()}
});

test('public demo recovery explains assisted delivery and accepts a code issued by the administrator',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-browser-recovery-'));
 const setupToken='test-setup-token-more-than-24-chars';
 const app=await createApp({directory,env:{SEED_DEMO:'1',SMS_PROVIDER:'log',NOVACO_PUBLIC_SITE:'1',ADMIN_SETUP_TOKEN:setupToken},jobs:false});
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const click=action=>page.locator('[data-a='+action+']').first().click();
 await page.goto(url);
 await click('login');
 await click('forgot');
 await page.locator('#fu').fill('demo-company');
 await page.route('**/api/password/forgot',route=>route.abort('failed'),{times:1});
 await click('forgotsend');
 await page.getByText('ارتباط با سامانه برقرار نشد. اتصال را بررسی و دوباره تلاش کنید.',{exact:true}).waitFor();
 assert.equal(await page.locator('#fu').inputValue(),'demo-company');
 await page.route('**/api/password/forgot',route=>route.fulfill({status:502,contentType:'text/html',body:'<p>Gateway unavailable</p>'}),{times:1});
 await click('forgotsend');
 await page.getByText(/سامانه نتوانست درخواست را پردازش کند/).waitFor();
 await click('forgotsend');
 await page.getByText(/ارسال پیامک بازیابی در این نسخه فعال نیست/).waitFor();
 assert.equal(await page.locator('.demo-sms').count(),0);
 const admin=await app.inject({method:'POST',url:'/api/login',headers:{'x-novaco':'1'},payload:{username:'admin',password:'admin-password-1',setupToken}});
 assert.equal(admin.statusCode,200,admin.body);
 const reset=await app.inject({method:'POST',url:'/api/password/reset',headers:{'x-novaco':'1',cookie:admin.headers['set-cookie'].split(';')[0]},payload:{id:'u-demo-sub'}});
 assert.equal(reset.statusCode,200,reset.body);
 await page.locator('#fc').fill(reset.json().mockCode);
 await page.locator('#fp').fill('new-browser-password-42');
 await click('forgotok');
 await page.waitForFunction(()=>r4Identity?.id==='u-demo-sub');
});

test('two isolated browser contexts submit, review and receive a decision within five seconds',async(t)=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-browser-'));
 const app=await createApp({directory:dir,env:{SEED_DEMO:'1'},jobs:false});
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('tax-legacy','tax','u-demo-sub','t6',JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:['t2','t6']}),new Date().toISOString(),new Date().toISOString());
 app.db.prepare("INSERT INTO case_participants VALUES('tax-legacy','u-demo-sub','owner')").run();
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const [a,b]=await Promise.all([browser.newContext(),browser.newContext()]);
 const customer=await a.newPage(), expert=await b.newPage();
 const errors=[];
 for(const page of [customer,expert]){
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(15000);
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
 await customer.waitForFunction(()=>S.v==='taxlist');
 await click(customer,'taxnew');
 await customer.waitForFunction(()=>currentCase()?.cur==='t14' && !r4Saving);
 assert.equal(await customer.locator('.act [data-k=tx_title]').count(),1);
 assert.equal(await customer.locator('.frm[data-f=tx7]').count(),0);
 await customer.locator('.brand[data-a=dash]').click();
 await click(customer,'start','[data-s=tax]');
 await customer.locator('[data-a=case][data-c=tax-legacy]').click();
 await customer.waitForFunction(()=>currentCase()?.id==='tax-legacy' && currentCase()?.cur==='t6' && !r4Saving);
 assert.equal(await customer.locator('[data-k=co_name]').inputValue(),'شرکت نمونه');
 await customer.fill('[data-k=nat_id]','10101234567');
 await customer.fill('[data-k=ceo_name]','مدیر آزمون');
 await customer.fill('[data-k=ceo_nid]','0012345678');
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
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(7500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const click=action=>page.locator('[data-a='+action+']').first().click();
 await page.goto(url);
 await page.locator('[data-r=kb]').first().click();
 const mobile=page.locator('input[data-k=mob2]');
 assert.equal(await mobile.inputValue(),'');
 await mobile.focus();
 const colors=await mobile.evaluate(input=>({
  example:getComputedStyle(input,'::placeholder').color,
  value:getComputedStyle(input).color
 }));
 assert.equal(colors.example,'rgb(101, 112, 137)');
 assert.notEqual(colors.example,colors.value);
 await mobile.fill('09123455556');
 assert.equal(await mobile.evaluate(input=>input.matches(':placeholder-shown')),false);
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
 const url=await app.listen({host:'127.0.0.1',port:0});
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
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const {addAccount,passwordHash}=require('../../server/auth');
 const reg={name:'نمونه',name_en:'Faculty',nid:'1111111111',org:'University',faculty:'Engineering',field:'test',major:'test',pos:'هیئت علمی',rank:'استاد تمام',mob:'09128888999',mail:'new@uni.ac.ir'};
 const password='test-faculty-local';
 const proof='file-22222222-1111-4444-3333-555555555555';
 const profile={postal:'1122334455',address:'test',edu:[['کارشناسی','فیزیک','تهران','ایران','تهران','۱۳۹۰','','']],research_counts:Array.from({length:8},()=>['0']),fac_doc:proof};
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

test('administrator navigation and invitation creation, conflict, edit and archive work through the browser',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-roster-'));
 const app=await createApp({directory:dir,env:{SEED_SAMPLE_SUBS:'Test|V4QA|invitation-fixture|0|0'},jobs:false});
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const {addAccount,passwordHash}=require('../../server/auth');
 const password='local-admin-fixture';
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'Admin',passwordHash:await passwordHash(password),data:{}});
 const p=await browser.newPage({viewport:{width:1280,height:850}});
 p.setDefaultTimeout(7500);
 p.on('dialog',d=>d.accept());
 const errors=[];
 p.on('pageerror',error=>errors.push(error.message));
 const click=a=>p.locator('[data-a='+a+']').first().click();
 await p.goto(url);await click('login');await p.fill('#lu','admin');await p.fill('#lp',password);await click('dologin');
 for(const [action,view] of [['inbox','inbox'],['support','support'],['flow','flow']]){
  await p.locator('header [data-a='+action+']').first().click();
  await p.waitForFunction(expected=>S.v===expected,view);
  await click('admin');
  await p.waitForFunction(()=>S.v==='admin');
 }
 for(const tab of ['q','all','calls','subs','ex','users','staff','sms']){
  await p.locator('[data-a=atab][data-t='+tab+']').click();
  await p.waitForFunction(t=>t==='sms'?S.v==='sms':S.v==='admin'&&(S.t||'q')===t,tab);
  if(tab==='sms')await click('admin');
 }
 await p.locator('[data-a=atab][data-t=subs]').click();
 const submit=()=>{
  const response=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/subs');
  return click('newsub').then(()=>response);
 };
 await p.fill('#snm','شرکت آزمایشی کد تکراری');
 await p.fill('#sceo','09121110001');await p.fill('#srd','09121110002');
 await p.locator('.own-code').evaluate(d=>{d.open=true});
 await p.fill('#scd','V4QA');
 await p.fill('#spw','another-local-invite');
 await p.check('#skbp');
 const duplicate=await submit();
 assert.equal(duplicate.status(),409);
 assert.equal((await duplicate.json()).error,'code_exists');
 await p.locator('#sub-code-error').filter({hasText:'این کد قبلاً ثبت شده است'}).waitFor();
 assert.equal(await p.locator('#snm').inputValue(),'شرکت آزمایشی کد تکراری');
 assert.equal(await p.locator('#spw').getAttribute('type'),'password');
 assert.equal(await p.locator('#spw').inputValue(),'another-local-invite');
 assert.equal(await p.locator('#skbp').isChecked(),true);
 assert.equal(await p.evaluate(()=>document.activeElement?.id),'scd');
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
 await p.setViewportSize({width:390,height:844});
 await p.fill('#snm','شرکت آزمایشی تازه');
 await p.fill('#sceo','09121110001');await p.fill('#srd','09121110002');
 await p.locator('.own-code').evaluate(d=>{d.open=true});
 await p.fill('#scd','V4QA');
 await p.fill('#spw','another-local-invite');
 await p.check('#skbp');
 assert.equal((await submit()).status(),409);
 await p.locator('#sub-code-error').filter({hasText:'این کد قبلاً ثبت شده است'}).waitFor();
 await p.fill('#scd','V4NEW');
 assert.equal(await p.locator('#sub-code-error').textContent(),'');
 assert.equal((await submit()).status(),200);
 await p.waitForFunction(()=>DB.subs.some(s=>s.code==='V4NEW'&&s.kbp));
 assert.deepEqual(errors,[]);
});

test('an approved company reads the call description, poster and RFP and is asked for its profile before applying',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-call-'));
 const app=await createApp({directory:dir,env:{},jobs:false});
 const url=await app.listen({host:'127.0.0.1',port:0});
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
