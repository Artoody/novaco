'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { createApp } = require('../../server');
const {addAccount, passwordHash} = require('../../server/auth');

const password = 'staff-fixture-password';
let sharedHash;

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'novaco-staff-assignment-'));
  const app = await createApp({directory:dir,jobs:false,env:{SMS_PROVIDER:'log'}});
  t.after(async()=>{await app.close();await fs.rm(dir,{recursive:true,force:true})});
  sharedHash ||= passwordHash(password);
  const hash = await sharedHash;
  for (const [id,kind,role,data={}] of [
    ['admin','admin','admin'], ['manager','staff','unit',{perm:{tax:'manager'}}],
    ['other-manager','staff','unit',{perm:{tax:'manager'}}],
    ['worker-one','staff','unit',{perm:{tax:'expert'}}], ['worker-two','staff','unit',{perm:{tax:'expert'}}],
    ['outside','staff','unit',{perm:{tax:'expert'}}], ['observer','staff','unit',{perm:{tax:'observer'}}],
    ['ceo','staff','ceo'], ['support','support','support'],
    ['company-x','user','sub',{s2:1,pts:0}], ['company-y','user','sub',{s2:1,pts:0}]
  ]) addAccount(app.db,{id,kind,role,username:id,passwordHash:hash,name:id,data});
  const now='2026-12-13T10:00:00.000Z';
  for (const [id,owner,cur] of [['case-x','company-x','t6b'], ['case-y','company-y','t6b'], ['closed','company-x','xok']]) {
    app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,'tax',owner,cur,
      JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:[cur]}),now,now);
    app.db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner);
  }
  app.db.prepare('INSERT INTO case_log VALUES(?,?,?,?,?,?)')
    .run('case-x',1,'t6b','worker-one',now,JSON.stringify({s:'t6b',who:'worker-one',txt:'historical review',at:now}));
  app.db.prepare('INSERT INTO chats(id,account_id,topic) VALUES(?,?,?)').run('history-chat','company-x','general');
  app.db.prepare('INSERT INTO chat_messages(id,chat_id,account_id,text,at) VALUES(?,?,?,?,?)').run('history-note','history-chat','support','historical reply',now);
  return app;
}
function api(app,cookie,method,url,payload) {
  return app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
}
async function login(app,username) {
  const response=await api(app,null,'POST','/api/login',{username,password});
  assert.equal(response.statusCode,200,response.body);
  return response.headers['set-cookie'].split(';')[0];
}
function state(app,cookie) {
  return api(app,cookie,'GET','/api/state').then(r=>r.json().state);
}
function edit(app,cookie,id,body={}) {
  return api(app,cookie,'PATCH','/api/staff/'+id,{name:id,username:id,role:'unit',perm:{tax:'expert'},
    managerId:'manager',version:1,...body});
}
function assign(app,cookie,id,staffId,version=1) {
  return api(app,cookie,'PATCH','/api/cases/'+id+'/assignment',{staffId,version});
}
function advance(app,cookie,id,version) {
  return api(app,cookie,'PATCH','/api/records',{collection:'cases',id,version,data:{cur:'t6ok'}});
}

test('staff edits require admin and permission changes take effect after session revocation',async t=>{
  const app=await fixture(t);
  const [admin,manager,worker,company]=await Promise.all(
    ['admin','manager','worker-one','company-x'].map(name=>login(app,name)));
  assert.equal((await edit(app,manager,'worker-one')).statusCode,403);
  assert.equal((await edit(app,worker,'worker-one')).statusCode,403);
  assert.equal((await edit(app,company,'worker-one')).statusCode,403);
  assert.equal((await edit(app,null,'worker-one')).statusCode,401);
  assert.equal((await edit(app,admin,'company-x')).statusCode,404);
  assert.equal((await edit(app,admin,'admin')).statusCode,404);
  assert.equal((await edit(app,admin,'worker-one',{role:'admin'})).statusCode,400);
  assert.equal((await edit(app,admin,'worker-one',{username:'company-x'})).statusCode,409);
  assert.equal((await edit(app,admin,'worker-one',{managerId:'ceo'})).statusCode,400);

  const changed=await edit(app,admin,'worker-one',{name:'کارشناس جدید',username:'updated-worker',perm:{need:'observer'},managerId:null});
  assert.equal(changed.statusCode,200,changed.body);
  const row=changed.json().state.staff.find(s=>s.id==='worker-one');
  assert.equal(row.name,'کارشناس جدید');
  assert.equal(row.user,'updated-worker');
  assert.deepEqual(row.perm,{need:'observer'});
  assert.equal((await api(app,worker,'GET','/api/me')).json().account,null);
  assert.equal((await api(app,null,'POST','/api/login',{username:'worker-one',password})).statusCode,401);
  const newWorker=await login(app,'updated-worker');
  assert.equal((await state(app,newWorker)).cases.length,0);
  assert.equal((await advance(app,newWorker,'case-x',1)).statusCode,403);
  assert.equal((await edit(app,admin,'worker-one')).statusCode,409);

  assert.equal((await edit(app,admin,'worker-one',{username:'updated-worker',role:'support',
    managerId:null,perm:{},version:2})).statusCode,200);
  assert.equal((await api(app,newWorker,'GET','/api/me')).json().account,null);
  const support=await login(app,'updated-worker');
  assert.equal((await api(app,support,'GET','/api/me')).json().account.kind,'support');
  assert.equal((await state(app,support)).cases.length,0);
});

test('same-service assignments are independent and require the direct service manager',async t=>{
  const app=await fixture(t);
  const users=Object.fromEntries(await Promise.all(
    ['admin','manager','other-manager','worker-one','worker-two','outside','observer','ceo','company-x','support']
      .map(async name=>[name,await login(app,name)])));
  assert.equal((await edit(app,users.admin,'worker-one')).statusCode,200);
  assert.equal((await edit(app,users.admin,'worker-two')).statusCode,200);
  for (const actor of ['worker-one','observer','ceo','company-x','support'])
    assert.equal((await assign(app,users[actor],'case-x','worker-one')).statusCode,403,actor);
  assert.equal((await assign(app,null,'case-x','worker-one')).statusCode,401);
  assert.equal((await assign(app,users.manager,'closed','worker-one')).statusCode,409);
  assert.equal((await assign(app,users.manager,'case-x','outside')).statusCode,403);
  assert.equal((await assign(app,users.manager,'case-x','manager')).statusCode,403);
  assert.equal((await assign(app,users.manager,'case-x','worker-one')).statusCode,200);
  assert.equal((await assign(app,users.manager,'case-y','worker-two')).statusCode,200);
  assert.equal((await assign(app,users.manager,'case-x','worker-two')).statusCode,409);
  assert.equal((await assign(app,users['other-manager'],'case-x',null,2)).statusCode,403);

  const queue=(await state(app,users.manager)).cases;
  assert.equal(queue.find(c=>c.id==='case-x').staffAssignment.staffId,'worker-one');
  assert.equal(queue.find(c=>c.id==='case-y').staffAssignment.staffId,'worker-two');
  const customer=(await state(app,users['company-x'])).cases.find(c=>c.id==='case-x');
  assert.equal(Object.hasOwn(customer,'staffAssignment'),false);
  assert.equal(customer.handler,(await state(app,users.manager)).cases.find(c=>c.id==='case-x').staffAssignment.staffName);
  assert.equal((await state(app,users['worker-one'])).inbox['s:worker-one'].some(n=>n.caseId==='case-x'),true);
  assert.equal((await advance(app,users.manager,'case-x',2)).statusCode,403);
  assert.equal((await advance(app,users['worker-one'],'case-y',2)).statusCode,403);
  assert.equal((await advance(app,users['worker-two'],'case-x',2)).statusCode,403);
  assert.equal((await advance(app,users['worker-two'],'case-y',2)).statusCode,200);
  assert.equal((await advance(app,users['worker-one'],'case-x',2)).statusCode,200);

  assert.equal((await edit(app,users.admin,'worker-two',{perm:{tax:'observer'},version:2})).statusCode,200);
  const afterChange=(await state(app,users.manager)).cases;
  const returned=afterChange.find(c=>c.id==='case-y');
  assert.equal(returned.staffAssignment,undefined);
  assert.equal((await assign(app,users.manager,'case-y','worker-two',returned.version)).statusCode,403);
  assert.equal(afterChange.find(c=>c.id==='case-x').staffAssignment.staffId,'worker-one');
  assert.equal((await assign(app,users.manager,'case-x',null,3)).statusCode,200);
  assert.equal((await state(app,users.manager)).cases.find(c=>c.id==='case-x').staffAssignment,undefined);
});

test('deactivation revokes sessions and returns work while retaining historical authors',async t=>{
  const app=await fixture(t);
  const [admin,manager,worker,support]=await Promise.all(
    ['admin','manager','worker-one','support'].map(name=>login(app,name)));
  assert.equal((await edit(app,admin,'worker-one')).statusCode,200);
  assert.equal((await assign(app,manager,'case-x','worker-one')).statusCode,200);
  const deactivate=(cookie,id,version)=>api(app,cookie,'POST','/api/staff/'+id+'/deactivate',{version});
  assert.equal((await deactivate(manager,'worker-one',2)).statusCode,403);
  assert.equal((await deactivate(admin,'admin',1)).statusCode,404);
  assert.equal((await deactivate(admin,'worker-one',1)).statusCode,409);
  assert.equal((await deactivate(admin,'worker-one',2)).statusCode,200);
  assert.equal((await deactivate(admin,'support',1)).statusCode,200);
  assert.equal((await api(app,worker,'GET','/api/me')).json().account,null);
  assert.equal((await api(app,support,'GET','/api/me')).json().account,null);
  assert.equal((await api(app,null,'POST','/api/login',{username:'worker-one',password})).statusCode,401);
  assert.equal((await api(app,admin,'POST','/api/password/reset',{id:'worker-one'})).statusCode,404);
  const adminState=await state(app,admin);
  assert.equal(adminState.staff.find(s=>s.id==='worker-one').disabled,true);
  assert.equal(adminState.cases.find(c=>c.id==='case-x').staffAssignment,undefined);
  assert.equal(adminState.cases.find(c=>c.id==='case-x').log[0].txt,'historical review');
  assert.equal(app.db.prepare("SELECT account_id FROM case_log WHERE case_id='case-x'").pluck().get(),'worker-one');
  assert.equal(app.db.prepare("SELECT account_id FROM chat_messages WHERE id='history-note'").pluck().get(),'support');
  assert.equal(app.db.prepare("SELECT COUNT(*) FROM audit_log WHERE action LIKE 'case.staff.return case-x %'").pluck().get(),1);
  // The account can come back: same password, same service permissions.
  const row=adminState.staff.find(x=>x.id==='worker-one'),activate=(cookie,version)=>api(app,cookie,'POST','/api/staff/worker-one/activate',{version});
  assert.equal((await activate(manager,row.version)).statusCode,403);
  assert.equal((await activate(admin,row.version+9)).statusCode,409);
  assert.equal((await activate(admin,row.version)).statusCode,200);
  assert.equal((await activate(admin,row.version+1)).statusCode,404);
  const back=(await state(app,admin)).staff.find(x=>x.id==='worker-one');
  assert.equal(back.disabled,false);assert.deepEqual(back.perm,row.perm);
  assert.equal((await api(app,null,'POST','/api/login',{username:'worker-one',password})).statusCode,200);
});

test('staff portal edits a direct report, assigns two requests, and deactivates an employee',async t=>{
  const app=await fixture(t);
  const address=await app.listen({host:'127.0.0.1',port:0});
  const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
  t.after(async()=>await browser.close());
  const admin=await browser.newPage({viewport:{width:1280,height:850}});
  const manager=await browser.newPage({viewport:{width:390,height:844}});
  const pageErrors=[];
  for(const page of [admin,manager])page.on('pageerror',error=>pageErrors.push(error.message));
  const select=(page,action)=>page.locator('[data-a="'+action+'"]').first();
  const signIn=async(page,user)=>{
    await page.goto(address);
    await select(page,'login').click();
    await page.fill('#lu',user);await page.fill('#lp',password);
    await select(page,'dologin').click();
    await page.waitForFunction(()=>S.v==='admin');
  };
  await signIn(admin,'admin');
  await admin.locator('[data-a="atab"][data-t="staff"]').click();
  for(const id of ['worker-one','worker-two']) {
    await admin.locator('[data-a="staffedit"][data-u="'+id+'"]').click();
    await admin.fill('#staff-edit-name',id==='worker-one'?'کارشناس الف':'کارشناس ب');
    await admin.selectOption('#staff-edit-manager','manager');
    await select(admin,'staffsave').click();
    await admin.waitForFunction(()=>!document.querySelector('#staff-edit-name'));
  }
  await signIn(manager,'manager');
  for(const [cid,worker] of [['case-x','worker-one'],['case-y','worker-two']]) {
    await manager.locator('[data-a="acase"][data-c="'+cid+'"]').click();
    await manager.selectOption('#case-staff-assignee',worker);
    await select(manager,'caseStaffAssign').click();
    await manager.waitForFunction(({cid,worker})=>DB.cases.find(c=>c.id===cid)?.staffAssignment?.staffId===worker,{cid,worker});
    assert.equal(await manager.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await manager.goBack();
    await manager.waitForFunction(()=>S.v==='admin');
  }
  assert.match(await manager.locator('[data-a="acase"][data-c="case-x"]').innerText(),/کارشناس الف/);
  assert.match(await manager.locator('[data-a="acase"][data-c="case-y"]').innerText(),/کارشناس ب/);

  admin.once('dialog',dialog=>dialog.accept());
  await admin.locator('[data-a="staffremove"][data-u="worker-one"]').click();
  await admin.waitForFunction(()=>DB.staff.find(s=>s.id==='worker-one')?.disabled);
  await manager.waitForFunction(()=>!DB.cases.find(c=>c.id==='case-x')?.staffAssignment);
  assert.equal(await manager.evaluate(()=>DB.cases.find(c=>c.id==='case-y').staffAssignment.staffId),'worker-two');
  assert.deepEqual(pageErrors,[]);
});
