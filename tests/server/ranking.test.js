'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server'),{addAccount,passwordHash}=require('../../server/auth'),{rankBoard,ranked}=require('../../server/policy');
const NOW=Date.parse('2026-02-10T12:00:00+03:30'),ago=n=>new Date(NOW-n*864e5).toISOString();
test('a season is one Jalali quarter; equal scores share a place; hidden names stay hidden',()=>{
 const b=rankBoard([{id:'a',name:'الف',role:'sub',pts:60,plog:[{n:30,at:ago(20)},{n:10,at:ago(200)}]},{id:'b',name:'ب',role:'kb',pts:90,plog:[{n:30,at:ago(2)}],hide:true},{id:'c',name:'ج',role:'sub',pts:20,plog:[]}],NOW,'a');
 assert.equal(b.season.name,'زمستان');assert.equal(b.season.year,1404);
 assert.equal(JSON.stringify(b).includes('"id"'),false);
 const s=ranked(b.rows,'s');assert.deepEqual([...s.map(x=>x.place)],[1,1,0]);
 assert.equal(b.rows.find(x=>x.r==='kb').n,'');assert.equal(b.rows.find(x=>x.me).n,'الف');
 assert.deepEqual([...ranked(b.rows,'a').map(x=>x.a)],[90,60,20]);
});
const boot=async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ranking-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash('rank-fixture');
 const add=(id,kind,role,name,data,status='active')=>addAccount(app.db,{id,username:id,kind,role,name,passwordHash:hash,data,status});
 const reg=n=>({name:n,mob:'09120000001',mob2:'09120000002'});
 add('co','user','sub','شرکت یک',{s2:1,pts:20,plog:[{n:20,why:'ثبت‌نام',at:new Date().toISOString()}],reg:reg('شرکت یک'),taxPrep:{goods:[['پمپ','x','نفت','۱۰ بار','۱۰ تن']]}});
 add('two','user','sub','شرکت دو',{s2:1,pts:50,plog:[],reg:reg('شرکت دو')});
 add('wait','user','kb','در انتظار تأیید',{s2:1,pts:90,plog:[],reg:reg('در انتظار تأیید')},'pending');
 add('fac','user','fac','عضو هیئت علمی',{pts:70,plog:[],reg:reg('عضو')});
 add('exp','staff','unit','کارشناس',{perm:{kbp:'expert'}});
 const call=(method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
 const login=async u=>(await call('POST','/api/login',{username:u,password:'rank-fixture'})).headers['set-cookie'].split(';')[0];
 const state=async cookie=>(await app.inject({url:'/api/state',headers:cookie?{cookie}:{}})).json().state;
 return {app,call,login,state};
};
test('everyone sees names and points only, and a company can hide its name',async t=>{
 const {call,login,state}=await boot(t);
 const guest=await state();
 assert.deepEqual(guest.board.rows.map(x=>x.n).sort(),['شرکت دو','شرکت یک']);
 assert.equal(guest.users.length,0);assert.equal(/"id"|0912|plog/.test(JSON.stringify(guest.board)),false);
 const co=await login('co'),two=await login('two'),exp=await login('exp');
 for(const c of [co,exp])assert.equal((await state(c)).board.rows.length,2);
 const version=(await state(two)).users[0].version;
 assert.equal((await call('PATCH','/api/records',{records:[{collection:'users',id:'two',version,data:{rankHide:1}}]},two)).statusCode,200);
 assert.equal((await state()).board.rows.some(x=>x.n==='شرکت دو'),false);
 assert.equal((await state(co)).board.rows.some(x=>x.n==='شرکت دو'),false);
 assert.equal((await state(two)).board.rows.find(x=>x.me).n,'شرکت دو');
 // points cannot be written by the browser
 assert.equal((await call('PATCH','/api/records',{records:[{collection:'users',id:'co',version:(await state(co)).users[0].version,data:{pts:999}}]},co)).statusCode>=400,true);
});
test('in the hosted page a form is sent, points arrive once, and typing offline is saved later',{timeout:90000},async t=>{
 const {app}=await boot(t);const at=new Date().toISOString();
 app.db.prepare("INSERT INTO cases(id,owner_id,svc,cur,data,created_at,updated_at) VALUES('k-1','co','kbp','k4',?,?,?)").run(JSON.stringify({vis:['k2','k2b','k4'],d:{},dr:{},xs:{},thread:{},ready:{}}),at,at);
 app.db.prepare("INSERT INTO case_participants VALUES('k-1','co','owner')").run();
 const url=(await app.listen({port:0,host:'127.0.0.1'})).replace('127.0.0.1','localhost'),browser=await chromium.launch();
 t.after(()=>browser.close());
 const page=await (await browser.newContext()).newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('[data-a=login]:visible').first().click();await page.fill('#lu','co');await page.fill('#lp','rank-fixture');await page.click('[data-a=dologin]');
 await page.waitForFunction(()=>ME==='co');await page.evaluate(()=>go('case',{c:'k-1'}));
 const cell=c=>page.locator('.act [data-k=kb_products][data-r="0"][data-c="'+c+'"]');
 assert.equal(await cell(0).inputValue(),'پمپ');
 const draft=()=>JSON.parse(app.db.prepare("SELECT data FROM cases WHERE id='k-1'").pluck().get()).dr?.k4?.kb_products?.[0]?.[4];
 await page.context().setOffline(true);await page.waitForSelector('#net-off');
 await cell(4).fill('طراحی');await page.waitForTimeout(900);assert.equal(draft(),undefined);
 await page.context().setOffline(false);for(let i=0;i<40&&draft()!=='طراحی';i++)await page.waitForTimeout(150);
 assert.equal(draft(),'طراحی');
 await page.locator('.act [data-a=ufrm]').click();assert.equal(app.db.prepare("SELECT cur FROM cases").pluck().get(),'k4');
 await cell(5).fill('1000');await cell(6).selectOption({index:1});
 await page.locator('.act [data-a=ufrm]').dblclick();
 for(let i=0;i<40&&app.db.prepare("SELECT cur FROM cases").pluck().get()!=='k4b';i++)await page.waitForTimeout(150);
 assert.equal(app.db.prepare("SELECT cur FROM cases").pluck().get(),'k4b');
 const data=JSON.parse(app.db.prepare("SELECT data FROM accounts WHERE id='co'").pluck().get());
 assert.equal(data.pts,30);assert.equal(data.plog.filter(p=>p.n===10).length,1);
 await page.evaluate(()=>go('rank'));await page.waitForFunction(()=>document.querySelector('.rk-me')?.innerText.includes('رتبه شما ۱'));
 assert.deepEqual(errors,[]);
});

test('investment requests are queued by points, and investment staff see points only where they need them',{timeout:90000},async t=>{
 const {app,login,state}=await boot(t),hash=await passwordHash('rank-fixture'),day=n=>new Date(Date.now()-n*864e5).toISOString();
 for(const [id,name,pts] of [['hi','امتیاز بالا',90],['lo','امتیاز پایین',50],['lo2','امتیاز برابر',50]])addAccount(app.db,{id,username:id,kind:'user',role:'sub',name,passwordHash:hash,data:{s2:1,pts,plog:[],reg:{name}}});
 addAccount(app.db,{id:'invest',username:'invest',kind:'staff',role:'unit',name:'کارشناس سرمایه‌گذاری',passwordHash:hash,data:{perm:{inv:'expert',kbp:'expert'}}});
 const add=(id,owner,svc,cur,age)=>{app.db.prepare('INSERT INTO cases(id,owner_id,svc,cur,data,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,owner,svc,cur,JSON.stringify({vis:[cur],d:{},dr:{},xs:{},thread:{},ready:{},log:[]}),day(age),day(age));app.db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner)};
 add('c-user','hi','inv','i1',20);add('c-new','lo','inv','i1x',2);add('c-kbp','co','kbp','k4',9);add('c-old','lo2','inv','i1x',8);add('c-hi','hi','inv','i1x',1);
 const staff=await state(await login('invest'));assert.equal(staff.users.find(u=>u.id==='hi').pts,90);assert.equal('plog' in staff.users.find(u=>u.id==='hi'),false);
 const other=await state(await login('exp'));assert.equal('pts' in other.users.find(u=>u.id==='co'),false);
 const url=(await app.listen({port:0,host:'127.0.0.1'})).replace('127.0.0.1','localhost'),browser=await chromium.launch();t.after(()=>browser.close());
 const page=await browser.newPage();await page.goto(url);await page.locator('[data-a=login]:visible').first().click();await page.fill('#lu','invest');await page.fill('#lp','rank-fixture');await page.click('[data-a=dologin]');await page.waitForFunction(()=>ME);
 await page.evaluate(()=>go('admin',{t:'q'}));
 const rows=()=>page.locator('.qrow').evaluateAll(l=>l.map(x=>x.dataset.c));
 assert.deepEqual(await rows(),['c-hi','c-kbp','c-old','c-new','c-user']); // the other service keeps its place
 await page.locator('[data-a=qtab][data-s=inv]').click();
 assert.deepEqual(await rows(),['c-hi','c-old','c-new','c-user']);
 assert.deepEqual(await page.locator('.qrow .trn').allInnerTexts(),['اولویت ۱','اولویت ۲','اولویت ۳']);
});
