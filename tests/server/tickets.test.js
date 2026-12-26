'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server'),{addAccount,passwordHash}=require('../../server/auth');

const boot=async(t,closers=[])=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'tickets-')),app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false}),hash=await passwordHash('ticket-pass');
 t.after(async()=>{for(const close of closers)await close();await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const add=(id,kind,role,name,data={})=>addAccount(app.db,{id,username:id,kind,role,name,passwordHash:hash,data});
 add('admin','admin','admin','نواکو');add('sup','support','support','پشتیبان');
 add('exp','staff','unit','کارشناس یک',{perm:{kbp:'expert'}});add('exp2','staff','unit','کارشناس دو',{perm:{tax:'expert'}});add('desk','staff','unit','میزدار',{perm:{},desk:1});add('ceo','staff','ceo','مدیرعامل');
 for(const [id,n] of [['co','شرکت یک'],['two','شرکت دو']])add(id,'user','sub',n,{s2:1,pts:50,plog:[],prof:{done:1},reg:{name:n,mob:'09120000001',mob2:'09120000002'}});
 const at=new Date().toISOString();
 app.db.prepare("INSERT INTO cases(id,owner_id,svc,cur,data,created_at,updated_at) VALUES('k-1','co','kbp','k5',?,?,?)")
  .run(JSON.stringify({vis:['k2','k2b','k4','k5'],d:{k4:{kb_products:[['پمپ','','شرح','فنی','ساخت','100','خیر']]}},dr:{},xs:{},thread:{},ready:{}}),at,at);
 app.db.prepare("INSERT INTO case_participants VALUES('k-1','co','owner')").run();
 const send=(method,url,payload,cookie,headers={})=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{}),...headers}});
 const login=async u=>(await send('POST','/api/login',{username:u,password:'ticket-pass'})).headers['set-cookie'].split(';')[0];
 const state=async cookie=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
 const cookies={};for(const u of ['admin','sup','exp','exp2','desk','ceo','co','two'])cookies[u]=await login(u);
 const post=(path,body,u)=>send('POST','/api/tickets'+path,body,cookies[u]);
 const upload=(u,name='note.pdf')=>send('POST','/api/files',Buffer.concat([Buffer.from('--v\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4 x\r\n--v--\r\n')]),cookies[u],{'content-type':'multipart/form-data; boundary=v'});
 return {app,send,state,cookies,post,upload,see:async u=>(await state(cookies[u])).chats};
};
test('a ticket goes from the company to the desk, to an expert and back, and each person is notified separately',async t=>{
 const {app,post,see,state,cookies,upload,send}=await boot(t);
 assert.equal((await post('',{id:'t-1',kind:'back',title:'برگشت',caseId:'k-1',text:'شماره اشتباه است'},'co')).statusCode,200);
 assert.equal((await post('',{id:'t-x',kind:'back',title:'برگشت',caseId:'k-1',text:'پرونده دیگری'},'two')).statusCode,403);
 assert.equal((await post('',{id:'t-y',kind:'question',title:'x',text:'y'},'admin')).statusCode,403);
 assert.equal((await post('',{id:'t-z',kind:'question',title:'',text:'y'},'co')).statusCode,400);
 let mine=(await see('co'))['t-1'];
 assert.equal(mine.no,1);assert.equal(mine.status,'open');assert.equal(mine.link.svc,'kbp');assert.equal(mine.unread,0);assert.equal(mine.handle,undefined);
 for(const u of ['admin','sup','desk'])assert.equal((await see(u))['t-1'].unread,1,u);
 for(const u of ['exp','exp2','two','ceo'])assert.equal((await see(u))['t-1'],undefined,u);
 // Only the desk and the responsible expert may handle it.
 for(const u of ['exp','two','ceo'])assert.equal((await post('/t-1/messages',{text:'x'},u)).statusCode,404,u);
 assert.equal((await post('/t-1/assign',{to:'exp'},'co')).statusCode,403);
 assert.equal((await post('/t-1/assign',{to:'two'},'desk')).statusCode,400);
 assert.equal((await post('/t-1/assign',{to:'ceo'},'desk')).statusCode,400);
 assert.equal((await post('/t-1/assign',{to:'exp',note:'محرمانه: با شرکت تماس بگیرید'},'desk')).statusCode,200);
 const expert=(await see('exp'))['t-1'];
 assert.equal(expert.unread,2);assert.equal(expert.handle,true);assert.ok(expert.messages.some(m=>m.kind==='note'));
 assert.equal((await state(cookies.exp)).ticketTeam.some(p=>p.uid==='exp2'),true);
 mine=(await see('co'))['t-1'];
 assert.equal(JSON.stringify(mine).includes('محرمانه'),false);assert.equal(mine.assignee.name,'کارشناس یک');
 assert.equal((await see('admin'))['t-1'].unread,0); // the expert answers now, so the desk is not notified
 // A file travels with its message; a file in a note stays inside Novaco.
 const file=(await upload('exp')).json().id,secret=(await upload('exp')).json().id;
 assert.equal((await post('/t-1/messages',{text:'پاسخ',file},'exp')).statusCode,200);
 assert.equal((await post('/t-1/messages',{text:'',file:secret,note:true},'exp')).statusCode,200);
 assert.equal((await post('/t-1/messages',{text:'x',file},'exp')).statusCode,403);
 const get=(id,u)=>app.inject({url:'/api/files/'+id,headers:{cookie:cookies[u]}});
 assert.equal((await get(file,'co')).statusCode,200);assert.equal((await get(secret,'co')).statusCode,403);assert.equal((await get(secret,'sup')).statusCode,200);assert.equal((await get(file,'two')).statusCode,403);
 mine=(await see('co'))['t-1'];
 assert.equal(mine.status,'waiting');assert.equal(mine.unread,1);assert.equal(mine.messages.at(-1).file.id,file);
 assert.equal((await post('/t-1/messages',{text:'یادداشت',note:true},'co')).statusCode,403);
 assert.equal((await post('/t-1/read',{},'co')).statusCode,200);assert.equal((await see('co'))['t-1'].unread,0);
 // Close, write again: open again.
 assert.equal((await post('/t-1/messages',{text:'انجام شد',done:true},'exp')).statusCode,200);assert.equal((await see('co'))['t-1'].status,'done');
 assert.equal((await post('/t-1/messages',{text:'هنوز نه'},'co')).statusCode,200);assert.equal((await see('exp'))['t-1'].status,'open');assert.equal((await see('exp'))['t-1'].unread,1);
 assert.equal((await post('/t-1/status',{status:'done'},'co')).statusCode,200);assert.equal((await see('sup'))['t-1'].status,'done');
 // The earlier expert loses the ticket when it moves on; experts can open tickets of their own.
 assert.equal((await post('/t-1/assign',{to:'exp2'},'exp')).statusCode,200);assert.equal((await see('exp'))['t-1'],undefined);assert.ok((await see('exp2'))['t-1']);
 assert.equal((await post('',{id:'t-2',kind:'back',title:'برگشت مرحله',caseId:'k-1',text:'تأیید اشتباهی'},'exp')).statusCode,200);assert.equal((await see('admin'))['t-2'].from.name,'کارشناس یک');
 assert.equal((await post('',{id:'t-3',kind:'back',title:'برگشت مرحله',caseId:'k-1',text:'x'},'exp2')).statusCode,403);
 // Nothing from tickets lands in the message box.
 for(const u of ['co','admin','exp'])assert.equal(JSON.stringify((await state(cookies[u])).inbox).includes('threadId'),false);
 assert.equal((await send('PATCH','/api/records',{records:[{collection:'chats',id:'t-1',version:1,data:{status:'open'}}]},cookies.co)).statusCode,403);
});
test('the administrator and the expert of a service return a request to an earlier step; the earlier answers stay in the form',async t=>{
 const {app,send,state,cookies}=await boot(t);
 const row=()=>app.db.prepare("SELECT * FROM cases WHERE id='k-1'").get(),back=(u,body)=>send('POST','/api/cases/k-1/step-back',{version:row().version,to:'k4',reason:'محصول اشتباه است',...body},cookies[u]);
 assert.deepEqual((await state(cookies.admin)).cases[0].backTo.map(s=>s.id),['k4','k2b','k2']);
 assert.deepEqual((await state(cookies.exp)).cases[0].backTo.map(s=>s.id),['k4','k2b','k2']);
 for(const u of ['co','ceo'])assert.equal((await state(cookies[u])).cases[0].backTo,undefined,u);
 for(const u of ['co','two','exp2','desk','sup','ceo'])assert.equal((await back(u)).statusCode,403,u);
 assert.equal((await back('admin',{to:'k9'})).statusCode,409);assert.equal((await back('admin',{to:'k5'})).statusCode,409);
 assert.equal((await back('admin')).statusCode,200);
 const data=JSON.parse(row().data);assert.equal(row().cur,'k4');assert.equal(data.dr.k4.kb_products[0][0],'پمپ');assert.equal(data.vis.at(-1),'k4');
 const company=await state(cookies.co);assert.equal(company.cases[0].dr.k4.kb_products[0][0],'پمپ');assert.ok(company.inbox.co.some(n=>n.text.includes('محصول اشتباه است')));
 assert.ok(company.cases[0].log.some(l=>l.txt.includes('برگشت به مرحله')));
 assert.equal((await back('exp',{to:'k2',reason:'جلسه دوباره'})).statusCode,200);assert.equal(row().cur,'k2');
 // A request that was given to one expert is returned only by that expert or the administrator.
 app.db.prepare("UPDATE accounts SET data=? WHERE id='exp2'").run(JSON.stringify({perm:{kbp:'expert'}}));
 app.db.prepare("INSERT INTO case_staff_assignments(case_id,staff_id,manager_id) VALUES('k-1','exp2','ceo')").run();
 app.db.prepare("UPDATE cases SET cur='k5',version=version+1").run();
 assert.equal((await back('exp')).statusCode,403);assert.equal((await back('exp2')).statusCode,200);
});
test('company and administrator talk in the browser; the form is shown once more before it is sent',{timeout:120000},async t=>{
 let browser;const {app}=await boot(t,[async()=>browser?.close()]);
 const url=(await app.listen({port:0,host:'127.0.0.1'})).replace('127.0.0.1','localhost');
 browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 const errors=[],open=async(u,viewport)=>{const p=await browser.newPage({viewport});p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.locator('[data-a=login]:visible').first().click();await p.fill('#lu',u);await p.fill('#lp','ticket-pass');await p.click('[data-a=dologin]');await p.waitForFunction(()=>ME);return p};
 const co=await open('co',{width:390,height:844}),admin=await open('admin',{width:1280,height:850});
 await co.evaluate(()=>go('case',{c:'k-1'}));
 await co.locator('.tk-case [data-a=tknew][data-k=back]').click();
 assert.equal(await co.locator('[name=tk-case]:checked').inputValue(),'k-1');
 await co.click('[data-a=tkcreate]');assert.equal(await co.locator('.tk-t').count(),0); // the text is needed
 await co.fill('#tk-text','محصول را اشتباه وارد کردیم');await co.click('[data-a=tkcreate]');await co.waitForSelector('.tk-t');
 await admin.locator('.sup-btn .platform-badge:not([hidden])').waitFor();
 await admin.locator('.sup-btn').click();await admin.locator('.tk-r').first().click();
 await admin.locator('.tk-kb [data-a=stepback]').click();await admin.fill('#sb-why','طبق درخواست شما');await admin.click('.dlg [data-ok]');
 await admin.waitForFunction(()=>document.querySelector('#support-message')?.value.includes('برگشت'));
 await admin.locator('#support-message').press('Enter');
 await co.locator('.tk-b:not(.me)').filter({hasText:'برگشت'}).waitFor();
 assert.equal(await co.evaluate(()=>tkUnread()),0); // it is open, so it counts as read
 // A half-written message survives an incoming one.
 await co.fill('#support-message','ممنون، الان');
 await admin.fill('#support-message','اگر سؤالی بود بنویسید');await admin.locator('#support-message').press('Enter');
 await co.locator('.tk-b:not(.me)').filter({hasText:'اگر سؤالی بود'}).waitFor();
 assert.equal(await co.inputValue('#support-message'),'ممنون، الان');
 // The returned form: the summary opens, "edit" goes back to the form, "send" sends it.
 await co.evaluate(()=>go('case',{c:'k-1'}));
 assert.equal(await co.locator('[data-k=kb_products][data-r="0"][data-c="0"]').inputValue(),'پمپ');
 await co.locator('.act [data-a=ufrm]').click();
 assert.equal(app.db.prepare("SELECT cur FROM cases").pluck().get(),'k4');
 assert.match(await co.locator('dialog.sheet').innerText(),/پمپ/);
 await co.locator('dialog.sheet [data-go]').first().click();assert.equal(await co.locator('dialog[open]').count(),0);
 await co.locator('.act [data-a=ufrm]').click();await co.locator('dialog.sheet [data-ok]').click();
 for(let i=0;i<40&&app.db.prepare('SELECT cur FROM cases').pluck().get()==='k4';i++)await co.waitForTimeout(100);
 assert.equal(app.db.prepare('SELECT cur FROM cases').pluck().get(),'k4b');
 assert.deepEqual(errors,[]);
});
