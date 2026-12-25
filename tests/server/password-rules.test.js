'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');

const contacts={name:'شرکت مرز',mob:'09120001001',mob2:'09120001002',mail:'rd@example.org',liaison_mail:'liaison@example.org'};
const bytes=value=>Buffer.byteLength(value,'utf8');

test('password length and UTF-8 byte limits are enforced before an OTP is stored',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-pw-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const post=(route,payload)=>app.inject({method:'POST',url:'/api/'+route,payload,headers:{'x-novaco':'1'}});
 const otpCount=()=>app.db.prepare('SELECT count(*) FROM otp').pluck().get();
 const send=password=>post('otp',{role:'kb',contacts,password});

 assert.equal(bytes('پ'.repeat(36)),72);
 assert.equal(bytes('پ'.repeat(36)+'a'),73);

 for(const password of ['1234567','پاسور۱', 'a'.repeat(73), 'پ'.repeat(36)+'a']){
  const refused=await send(password);
  assert.equal(refused.statusCode,400,password+' '+refused.body);
  assert.equal(refused.json().error,'invalid_password');
  assert.equal(otpCount(),0);
 }
 for(const password of ['12345678','a'.repeat(72),'پ'.repeat(36)]){
  const accepted=await send(password);
  assert.equal(accepted.statusCode,200,password+' '+accepted.body);
  assert.equal(accepted.json().codes.length,1);
 }
 assert.equal(otpCount(),1);

 const short=await post('register',{username:'short-pw',password:'1234567',role:'kb',termsAccepted:true,profile:contacts,codes:['00000'],challenge:'missing',captcha:'0'});
 assert.equal(short.statusCode,400);
 assert.equal(short.json().error,'invalid_password');
});

test('password change rejects 7 characters and 73 UTF-8 bytes and accepts the matching limits',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-pw-change-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const current='change-current-1';
 addAccount(app.db,{id:'changer',username:'changer',kind:'user',role:'kb',name:'changer',passwordHash:await passwordHash(current),data:{}});
 const login=await app.inject({method:'POST',url:'/api/login',payload:{username:'changer',password:current},headers:{'x-novaco':'1'}});
 assert.equal(login.statusCode,200,login.body);
 const cookie=login.headers['set-cookie'].split(';')[0];
 const change=password=>app.inject({method:'POST',url:'/api/password/change',payload:{current,password},headers:{'x-novaco':'1',cookie}});
 for(const password of ['1234567','a'.repeat(73),'پ'.repeat(36)+'a']){
  const refused=await change(password);
  assert.equal(refused.statusCode,400,refused.body);
  assert.equal(refused.json().error,'invalid_password');
 }
 const accepted=await change('پ'.repeat(36));
 assert.equal(accepted.statusCode,200,accepted.body);
});
