'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');

test('non-demo registration routes one liaison SMS for companies and SMS plus email for faculty, keeps codes private and rejects incomplete delivery',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'v4-mail-'));
 const env={SMS_PROVIDER:'kavenegar',SMS_API_KEY:'mock',SMS_OTP_TEMPLATE:'mock',OTP_EMAIL_URL:'https://example.invalid/send',OTP_EMAIL_TOKEN:'mock'};
 const app=await createApp({directory,env,jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const messages=[];
 let rejected=false;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url===env.OTP_EMAIL_URL){
   assert.equal(options.headers.Authorization,'Bearer mock');
   messages.push(JSON.parse(options.body));
   return {ok:!rejected};
  }
  assert.equal(new URL(url).hostname,'api.kavenegar.com');
  messages.push({to:options.body.get('receptor'),code:options.body.get('token')});
  return {ok:true,json:async()=>({return:{status:200}})};
 });
 const contacts={mob:'09120000001',mob2:'09120000002',mail:'rd@example.org',liaison_mail:'contact@example.org'};
 const post=(route,payload)=>app.inject({method:'POST',url:'/api/'+route,payload,headers:{'x-novaco':'1'}});
 const send=()=>post('otp',{role:'kb',contacts});
 const first=await send();
 assert.equal(first.statusCode,200);
 assert.deepEqual(messages.map(x=>x.to),[contacts.mob2]);
 assert.equal(messages.length,1);
 assert.deepEqual(Object.keys(first.json()).sort(),['captcha','challenge']);
 const second=await send();
 assert.equal(second.statusCode,200);
 assert.equal(app.db.prepare('SELECT count(*) FROM otp WHERE id=?').pluck().get(first.json().challenge),0);
 rejected=true;
 const email=await post('otp',{role:'fac',contacts:{mob:contacts.mob,mail:contacts.mail}});
 assert.equal(email.statusCode,502);
 assert.equal(messages.at(-1).contact,'faculty');
 rejected=false;
 assert.equal(app.db.prepare('SELECT count(*) FROM otp').pluck().get(),1);
 const {challenge,captcha}=second.json();
 const created=await post('register',{username:'verified',password:'v4-local-example',role:'kb',termsAccepted:true,profile:{...contacts,name:'Example'},codes:messages.slice(1,2).map(x=>x.code),challenge,captcha:String(captcha[0]+captcha[1])});
 assert.equal(created.statusCode,200,created.body);
 assert.equal(app.db.prepare('SELECT count(*) FROM otp').pluck().get(),0);
});
