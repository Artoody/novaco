'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server'),{addAccount,passwordHash}=require('../../server/auth');
const boot=async(t,closers=[])=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'sub-create-')),app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false}),hash=await passwordHash('create-pass');
 t.after(async()=>{for(const close of closers)await close();await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const add=(id,kind,role,data={})=>addAccount(app.db,{id,username:id,kind,role,name:id,passwordHash:hash,data});
 add('admin','admin','admin');add('maker','staff','unit',{perm:{kbp:'expert'},subs:1});add('plain','staff','unit',{perm:{kbp:'expert'}});add('ceo','staff','ceo');add('sup','support','support');add('co','user','sub',{reg:{},s2:1});
 for(const [code,name] of [['NV-007','الف'],['NV-009','ب'],['X1','ج']])app.db.prepare('INSERT INTO sub_codes(code,name,password_hash) VALUES(?,?,?)').run(code,name,hash);
 const send=(method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
 const enter=(username,password)=>send('POST','/api/login',{username,password});
 const cookies={};for(const u of ['admin','maker','plain','ceo','sup','co'])cookies[u]=(await enter(u,'create-pass')).headers['set-cookie'].split(';')[0];
 return {app,send,enter,cookies};
};
test('the administrator and chosen experts register a company and receive its code and first password once',async t=>{
 const {app,send,enter,cookies}=await boot(t),make=(u,body)=>send('POST','/api/subs',{ceoMob:'09121110001',rdMob:'۰۹۱۲۱۱۱۰۰۰۲',...body},cookies[u]);
 for(const u of ['plain','ceo','sup','co'])assert.equal((await make(u,{name:'شرکت نو'})).statusCode,403,u);
 const first=(await make('admin',{name:' شرکت نو ',tax:true})).json();
 assert.equal(first.created.code,'NV-010');assert.equal(first.created.name,'شرکت نو');assert.match(first.created.password,/^[a-z2-9]{5}-[a-z2-9]{5}$/);
 assert.equal(first.state.subs.find(s=>s.code==='NV-010').tax,true);assert.equal(JSON.stringify(first.state).includes(first.created.password),false);
 assert.equal((await make('admin',{name:'شرکت نو'})).json().error,'sub_name_exists');
 const second=(await make('maker',{name:'شرکت کارشناس'})).json();
 assert.equal(second.created.code,'NV-011');assert.ok(second.state.subs.some(s=>s.code==='NV-010'));assert.equal((await send('GET','/api/state',undefined,cookies.plain)).json().state.subs.length,0);
 // The new company signs in with what it was given and goes on to registration.
 assert.equal((await enter('nv-011',second.created.password)).json().error,'subsidiary_not_registered');
 // A lost password is replaced, and the old one stops working.
 const row=second.state.subs.find(s=>s.code==='NV-011'),again=(u,version=row.version)=>send('POST','/api/subs/password',{code:'NV-011',version},cookies[u]);
 assert.equal((await again('plain')).statusCode,403);assert.equal((await again('maker',99)).statusCode,409);
 const fresh=(await again('maker')).json().created;assert.notEqual(fresh.password,second.created.password);
 assert.equal((await enter('NV-011',second.created.password)).json().error,'invalid_login');assert.equal((await enter('NV-011',fresh.password)).json().error,'subsidiary_not_registered');
 app.db.prepare("UPDATE sub_codes SET used_by='co' WHERE code='NV-011'").run();
 assert.equal((await again('admin',row.version+1)).json().error,'code_used');
 // Editing and removing companies stays with the administrator.
 assert.equal((await send('POST','/api/subs/update',{code:'NV-010',version:1,archive:true},cookies.maker)).statusCode,403);
 // The administrator gives and takes this permission in the staff editor.
 const staff=(await send('GET','/api/state',undefined,cookies.admin)).json().state.staff,edit=(id,change)=>{const s=staff.find(x=>x.id===id);return send('PATCH','/api/staff/'+id,{name:s.name,username:s.user,role:'unit',perm:s.perm,managerId:null,version:s.version,...change},cookies.admin)};
 assert.equal((await edit('plain',{subs:true})).statusCode,200);assert.equal((await make('plain',{name:'شرکت سوم'})).statusCode,200);
 assert.equal((await edit('maker',{subs:false})).statusCode,200);assert.equal((await make('maker',{name:'شرکت چهارم'})).statusCode,403);
});
test('the page builds the code, shows it once and lets the expert copy it',{timeout:90000},async t=>{
 let browser;const {app}=await boot(t,[async()=>browser?.close()]);
 const url=(await app.listen({port:0,host:'127.0.0.1'})).replace('127.0.0.1','localhost');
 browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 const context=await browser.newContext({viewport:{width:390,height:844},permissions:['clipboard-read','clipboard-write']}),p=await context.newPage(),errors=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url);await p.locator('[data-a=login]:visible').first().click();await p.fill('#lu','maker');await p.fill('#lp','create-pass');await p.click('[data-a=dologin]');await p.waitForFunction(()=>ME);
 await p.evaluate(()=>go('admin',{t:'subs'}));
 await p.click('[data-a=newsub]');assert.equal(await p.locator('dialog[open]').count(),0); // the name is needed
 await p.fill('#snm','شرکت صفحه');await p.click('[data-a=newsub]');assert.equal(await p.locator('dialog[open]').count(),0);
 await p.fill('#sceo','09121110001');await p.fill('#srd','09121110002');await p.click('[data-a=newsub]');
 const shown=await p.locator('dialog[open] .cred').innerText();assert.match(shown,/NV-010/);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await p.click('dialog[open] [data-copy]');await p.waitForFunction(()=>document.querySelector('[data-copy]').textContent==='کپی شد');
 const text=await p.evaluate(()=>navigator.clipboard.readText());assert.match(text,/NV-010/);assert.match(text,/http:\/\/localhost/);assert.ok(shown.includes(/رمز اولیه: (\S+)/.exec(text)[1]));
 await p.click('dialog[open] [data-x]');
 await p.locator('[data-a=subpass][data-code="NV-010"]').click();await p.click('dialog[open] [data-ok]');await p.locator('dialog[open] .cred').waitFor();
 assert.equal(await p.locator('[data-a=editSub],[data-a=archiveSub]').count(),0);
 assert.deepEqual(errors,[]);
});

test('the company cannot change the CEO and R&D mobile numbers Novaco entered; the administrator can',async t=>{
 const {app,send,enter,cookies}=await boot(t);
 for(const bad of [{ceoMob:''},{rdMob:'0912'}])assert.equal((await send('POST','/api/subs',{name:'ش',ceoMob:'09121110001',rdMob:'09121110002',...bad},cookies.admin)).json().error,'invalid_mobile');
 const {created}=(await send('POST','/api/subs',{name:'شرکت شماره',ceoMob:'09121110001',rdMob:'09121110002'},cookies.maker)).json();
 const phones=(u,body)=>send('POST','/api/subs/phones',{code:created.code,...body},cookies[u]);
 assert.equal((await phones('plain',{version:1,ceoMob:'09121110003',rdMob:'09121110002'})).statusCode,403);
 assert.equal((await phones('maker',{version:1,ceoMob:'09121110003',rdMob:'09121110002'})).statusCode,200); // a typing mistake, before registration
 assert.deepEqual((await send('POST','/api/subs/verify',{code:created.code,password:created.password})).json(),{name:'شرکت شماره',ceoMob:'09121110003',rdMob:'09121110002'});
 const profile={name:'شرکت شماره',rd_name:'مدیر',mob:'09129999999',ceo_mob:'09129999998',mail:'rd@example.org',liaison_name:'رابط',liaison_role:'رابط',mob2:'09121111112',liaison_mail:'l@example.org',sub_kb:'خیر',sub_act:'تولیدی'};
 const c=(await send('POST','/api/otp',{role:'sub',contacts:profile})).json();
 const done=await send('POST','/api/register',{password:'own-pass-123',profile,role:'sub',codes:c.codes,captcha:String(c.captcha[0]+c.captcha[1]),challenge:c.challenge,termsAccepted:true,subCode:created.code,subPassword:created.password});
 assert.equal(done.statusCode,200);const co=done.headers['set-cookie'].split(';')[0];
 const own=async()=>{const s=(await send('GET','/api/state',undefined,co)).json().state;return s.users[0]};
 let u=await own();
 assert.equal(u.reg.mob,'09121110002');assert.equal(u.repo.rd_mob.v,'09121110002');assert.equal(u.repo.ceo_mob.v,'09121110003');assert.deepEqual(u.fixed,{ceo_mob:'09121110003',rd_mob:'09121110002'});
 // Saving other numbers through the account does nothing to them.
 const ceo=[['نام','0012345678','1360/01/01','دکتری','09120000000','c@example.org']];
 assert.equal((await send('PATCH','/api/records',{records:[{collection:'users',id:u.id,version:u.version,data:{reg:{...u.reg,mob:'09120000000',rd_mob:'09120000000'},s2dr:{ceo,_d:1},repo:{rd_mob:{v:'09120000000'},ceo_mob:{v:'09120000000'},ceo:{v:ceo}}}}]},co)).statusCode,200);
 u=await own();
 assert.equal(u.reg.mob,'09121110002');assert.equal(u.s2dr.ceo[0][4],'09121110003');assert.equal(u.repo.rd_mob.v,'09121110002');assert.equal(u.repo.ceo_mob.v,'09121110003');assert.equal(u.repo.ceo.v[0][4],'09121110003');assert.equal(u.s2dr.ceo[0][5],'c@example.org');
 // After registration only the administrator changes them, and the company is told.
 const version=app.db.prepare('SELECT version FROM sub_codes WHERE code=?').pluck().get(created.code),next={version,ceoMob:'09121110005',rdMob:'09121110006'};
 assert.equal((await phones('maker',next)).statusCode,403);assert.equal((await phones('co',next)).statusCode,403);assert.equal((await phones('admin',next)).statusCode,200);
 u=await own();
 assert.equal(u.reg.mob,'09121110006');assert.equal(u.s2dr.ceo[0][4],'09121110005');assert.equal(u.repo.ceo.v[0][4],'09121110005');
 const inbox=(await send('GET','/api/state',undefined,co)).json().state.inbox[u.id];assert.ok(inbox.some(n=>n.title==='تغییر شماره همراه'));
 assert.equal((await enter(created.code,'own-pass-123')).statusCode,200);
});

test('locked numbers in the page, the page top after a move, and the newest request first',{timeout:120000},async t=>{
 let browser;const {app}=await boot(t,[async()=>browser?.close()]),db=app.db;
 db.prepare("UPDATE sub_codes SET used_by='co',ceo_mob='09121110003',rd_mob='09121110004' WHERE code='X1'").run();
 db.prepare("INSERT INTO sub_codes(code,name,password_hash,ceo_mob,rd_mob) SELECT 'NV-020','شرکت تازه',password_hash,'09121110005','09121110006' FROM sub_codes WHERE code='X1'").run();
 const day=n=>new Date(Date.now()-n*864e5).toISOString();
 for(const [id,cur,n] of [['old','k5',9],['mid','k4',1],['new','k5',2]]){db.prepare("INSERT INTO cases(id,owner_id,svc,cur,data,created_at,updated_at) VALUES(?,'co','kbp',?,?,?,?)").run(id,cur,JSON.stringify({vis:[cur],d:{},dr:{},xs:{},thread:{},ready:{}}),day(n),day(n));db.prepare("INSERT INTO case_participants VALUES(?,'co','owner')").run(id)}
 const url=(await app.listen({port:0,host:'127.0.0.1'})).replace('127.0.0.1','localhost');
 browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 const errors=[],open=async(u,pw='create-pass')=>{const p=await browser.newPage({viewport:{width:1280,height:800}});p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.locator('[data-a=login]:visible').first().click();await p.fill('#lu',u);await p.fill('#lp',pw);await p.click('[data-a=dologin]');return p};
 // First visit: the R&D number is filled in and closed, the CEO number is shown.
 const fresh=await open('NV-020');await fresh.locator('[data-k=mob]').waitFor();
 assert.equal(await fresh.locator('[data-k=mob]').inputValue(),'09121110006');assert.equal(await fresh.locator('[data-k=mob]').evaluate(e=>e.readOnly),true);assert.match(await fresh.locator('main').innerText(),/۰۹۱۲۱۱۱۰۰۰۵/);
 const co=await open('co');await co.waitForFunction(()=>ME==='co');
 await co.evaluate(()=>go('accountedit'));
 for(const [k,v] of [['ceo_mob','09121110003'],['rd_mob','09121110004']]){assert.equal(await co.inputValue('#edit-'+k),v);assert.equal(await co.locator('#edit-'+k).evaluate(e=>e.readOnly),true)}
 await co.click('[data-a=phoneticket]');assert.match(await co.inputValue('#tk-title'),/تغییر شماره همراه/);
 await co.evaluate(()=>go('s2gate',{s2extra:1}));
 // The move itself lands at the top; data that arrives right after must not hold the page halfway.
 assert.equal(await co.evaluate(()=>{scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});const from=scrollY;go('dash');return from>0&&scrollY===0}),true);
 const admin=await open('admin');await admin.waitForFunction(()=>ME==='admin');
 assert.deepEqual(await admin.locator('.qrow').evaluateAll(rows=>rows.map(r=>r.dataset.c)),['new','old','mid']);
 await admin.evaluate(()=>go('admin',{t:'users'}));await admin.locator('details.mn summary').first().click();await admin.locator('[data-a=subphones]').first().click();
 await admin.fill('#ph-ceo','09121110033');await admin.click('dialog[open] [data-ok]');await admin.waitForFunction(()=>!document.querySelector('dialog[open]'));
 await co.waitForFunction(()=>DB.users[0].fixed?.ceo_mob==='09121110033');
 assert.deepEqual(errors,[]);
});
