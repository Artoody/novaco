'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {decode}=require('../../server/db');

test('mock registration sends exactly one SMS for each role and does not queue verification email',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-mock-'));
 const app=await createApp({directory,env:{SMS_PROVIDER:'mock'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const post=(route,payload)=>app.inject({method:'POST',url:'/api/'+route,payload,headers:{'x-novaco':'1'}});
 const contacts={name:'شرکت ماک',mob:'09120000011',mob2:'09120000012',mail:'rd@example.org',liaison_mail:'liaison@example.org'};
 for(const [role,mobile] of [['kb',contacts.mob2],['nkb',contacts.mob2],['sub',contacts.mob2],['fac',contacts.mob]]){
  const otp=await post('otp',{role,contacts,password:'mock-password-1'});
  assert.equal(otp.statusCode,200,otp.body);
  assert.equal(otp.json().codes.length,1);
  assert.equal(otp.json().mockEmail,undefined);
  const sms=app.db.prepare("SELECT status,data FROM sms_log WHERE kind='otp'").all().at(-1);
  assert.equal(sms.status,'mock');
  assert.deepEqual(decode(sms.data).mobiles,[mobile]);
 }
 assert.equal(app.db.prepare('SELECT COUNT(*) FROM email_log').pluck().get(),0);
});

test('password reset issues a setup code and never returns a temporary password',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-setup-'));
 const app=await createApp({directory,env:{SMS_PROVIDER:'mock',ADMIN_SETUP_TOKEN:'setup-token-more-than-24-chars'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const write=(url,payload,cookie)=>app.inject({method:'POST',url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
 const setup=await write('/api/login',{username:'admin',password:'admin-password-1',setupToken:'setup-token-more-than-24-chars'});
 assert.equal(setup.statusCode,200,setup.body);
 const admin=setup.headers['set-cookie'].split(';')[0];
 const {passwordHash,addAccount}=require('../../server/auth');
 addAccount(app.db,{id:'user-1',kind:'user',role:'kb',username:'reset-user',name:'Reset',passwordHash:await passwordHash('old-password-1'),data:{vmob:'09120000021',reg:{mob2:'09120000021',liaison_mail:'reset@example.org'}}});
 const reset=await write('/api/password/reset',{id:'user-1'},admin);
 assert.equal(reset.statusCode,200,reset.body);
 assert.equal(reset.json().temporaryPassword,undefined);
 assert.match(reset.json().mockCode,/^\d{5}$/);
 assert.equal(app.db.prepare('SELECT COUNT(*) FROM email_log').pluck().get(),0);
 const done=await write('/api/password/setup',{username:'reset-user',code:reset.json().mockCode,password:'new-password-1'});
 assert.equal(done.statusCode,200,done.body);
 assert.equal((await write('/api/login',{username:'reset-user',password:'new-password-1'})).statusCode,200);
});

test('public mock delivery never discloses a forgot-password code or replaces an existing code',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-public-reset-'));
 const app=await createApp({directory,env:{SMS_PROVIDER:'mock',NOVACO_PUBLIC_SITE:'1',SEED_DEMO:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const binding=JSON.stringify(['setup','u-demo-sub']);
 app.db.prepare('INSERT INTO otp(id,binding,code_hash,expiry) VALUES (?,?,?,?)')
  .run('existing-setup',binding,'existing-hash',Date.now()+60_000);
 for(const username of ['demo-company','missing-user']){
  const response=await app.inject({method:'POST',url:'/api/password/forgot',
   headers:{'x-novaco':'1'},payload:{username}});
  assert.equal(response.statusCode,200,response.body);
  assert.deepEqual(response.json(),{ok:true,delivery:'assisted'});
 }
 assert.equal(app.db.prepare('SELECT code_hash FROM otp WHERE binding=?').pluck().get(binding),'existing-hash');
});
