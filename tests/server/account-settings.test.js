'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {recipients,verifiedMobile}=require('../../server/sms');
const {verifyNumericAnswers,FORMS,SV}=require('../../server/policy');
const password='settings-pass-1',cfg={to:{ceo:true}};

test('mobile change needs the code sent to the new number; SMS and sessions are user controlled',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'settings-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 addAccount(app.db,{id:'co',username:'co',kind:'user',role:'sub',name:'شرکت',passwordHash:await passwordHash(password),data:{s2:1,vmob:'09120000001',reg:{name:'شرکت',mob:'09120000009',mob2:'09120000001'}}});
 const call=(url,payload,cookie,method='POST')=>app.inject({method,url:'/api'+url,headers:{'x-novaco':'1',...(cookie?{cookie}:{})},payload});
 const login=async()=>(await call('/login',{username:'co',password})).headers['set-cookie'].split(';')[0];
 const row=()=>app.db.prepare("SELECT * FROM accounts WHERE id='co'").get();
 const a=await login(),b=await login();
 assert.equal((await call('/account/mobile/code',{mobile:'0912'},a)).json().error,'invalid_mobile');
 assert.equal((await call('/account/mobile/code',{mobile:'09120000001'},a)).json().error,'same_mobile');
 assert.equal((await call('/account/mobile/code',{mobile:'09120000002'})).statusCode,401);
 const sent=await call('/account/mobile/code',{mobile:'09120000002'},a);
 assert.equal(sent.statusCode,200,sent.body);
 const code=sent.json().mockCode;
 assert.equal((await call('/account/mobile',{mobile:'09120000002',code:code==='11111'?'22222':'11111'},a)).statusCode,403);
 assert.equal((await call('/account/mobile',{mobile:'09120000003',code},a)).statusCode,403);
 assert.equal(verifiedMobile(row()),'09120000001');
 assert.equal((await call('/account/mobile',{mobile:'09120000002',code},a)).statusCode,200);
 assert.equal(verifiedMobile(row()),'09120000002');
 assert.equal((await call('/account/mobile',{mobile:'09120000002',code},a)).statusCode,403);
 // An ordinary profile edit cannot replace the verified number.
 const edit=data=>call('/records',{collection:'users',id:'co',version:row().version,data},a,'PATCH');
 const kept=await edit({reg:{name:'شرکت',mob:'09120000009',mob2:'09129999999'}});
 assert.equal(kept.statusCode,200,kept.body);
 assert.equal(verifiedMobile(row()),'09120000002');
 assert.deepEqual(recipients(app.db,row(),cfg),['09120000002']);
 assert.equal((await edit({smsOff:1})).statusCode,200);
 assert.deepEqual(recipients(app.db,row(),cfg),[]);
 assert.equal(verifiedMobile(row()),'09120000002');
 assert.equal((await edit({smsOff:'yes'})).statusCode>=400,true);
 assert.equal((await call('/logout-others',{},a)).json().closed,1);
 const users=async cookie=>{const r=await app.inject({url:'/api/state',headers:{cookie}});const body=r.json();return (body.state||body).users.length};
 assert.equal(await users(b),0);
 assert.equal(await users(a),1);
});
test('company ID has 11 digits and percentages stay within 0–100',()=>{
 assert.throws(()=>verifyNumericAnswers('regs2',{nat_id:'1'}),e=>e.error==='invalid_company_id'||/invalid_company_id/.test(e.message+e.code));
 assert.doesNotThrow(()=>verifyNumericAnswers('regs2',{nat_id:'۱۰۱۰۱۲۳۴۵۶۷'}));
 const [fid,field,col]=Object.entries(FORMS).flatMap(([fid,f])=>f.s.flatMap(s=>s[2]).filter(x=>x[1]==='tb'&&/درصد سهام::n/.test(x[2].c)).map(x=>[fid,x,x[2].c.split('|').findIndex(c=>/^درصد سهام/.test(c))]))[0];
 const rows=v=>{const row=[];row[col]=v;return {[field[4]]:[Array.from({length:col+1},(_,i)=>row[i]||'')]}};
 assert.throws(()=>verifyNumericAnswers(fid,rows('140')));
 assert.doesNotThrow(()=>verifyNumericAnswers(fid,rows('40')));
});
test('every workflow step belongs to a road-map phase',()=>{
 const vm=require('node:vm'),src=n=>require('node:fs').readFileSync(path.join(__dirname,'../../src',n),'utf8');
 const {ROAD,ROAD_FB,ROAD_FB_M4,roadMap}=vm.runInNewContext(src('forms.js')+src('flows.js')+';({ROAD,ROAD_FB,ROAD_FB_M4,roadMap})',{Date});
 for(const [k,svc] of Object.entries(SV)){
  const ids=(k==='fb'?[...ROAD_FB.m1,...ROAD_FB.m2,...ROAD_FB.m3,ROAD_FB_M4]:ROAD[k]).flatMap(p=>[...p[2]]);
  for(const s of svc.st)if(s.k!=='end')assert.ok(ids.includes(s.id),k+'.'+s.id);
 }
 const m=roadMap({svc:'tax',cur:'t16',vis:['t14','t16']});
 assert.equal(m.n,7);assert.equal(m.steps[1].state,'cur');
 assert.equal(roadMap({svc:'tax',cur:'xok',vis:['t14','xok']}).steps.every(s=>s.state==='done'),true);
});
