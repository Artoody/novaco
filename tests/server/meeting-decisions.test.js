'use strict';
// Decisions from the 20 Dec 2026 team meetings.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {FORMS,invShort}=require('../../server/policy');
const password='meeting-pass-1';

test('investment opens with 80 points, or when Novaco makes it mandatory',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'decisions-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password),now=new Date().toISOString();
 for(const [id,mand] of [['co'],['must',{inv:1}]])addAccount(app.db,{id,username:id,kind:'user',role:'sub',name:id,passwordHash:hash,data:{s2:1,reg:{name:id},...(mand?{mand}:{})}});
 const login=async user=>(await app.inject({method:'POST',url:'/api/login',headers:{'x-novaco':'1'},payload:{username:user,password}})).headers['set-cookie'].split(';')[0];
 const start=async(cookie,uid,id)=>app.inject({method:'PATCH',url:'/api/records',headers:{'x-novaco':'1',cookie},payload:{collection:'cases',id,version:0,data:{uid,svc:'inv',cur:'i1'}}});
 const points=n=>app.db.prepare("UPDATE accounts SET data=json_set(data,'$.pts',?) WHERE id='co'").run(n);
 const co=await login('co');
 points(79);
 const denied=await start(co,'co','inv-a');
 assert.equal(denied.statusCode,403);assert.equal(denied.json().error,'investment_locked');
 points(80);
 const opened=await start(co,'co','inv-c');assert.equal(opened.statusCode,200,opened.body);
 const must=await start(await login('must'),'must','inv-d');assert.equal(must.statusCode,200,must.body);
});
test('points missing for investment, and project dates include the day',()=>{
 assert.deepEqual([invShort(50),invShort(80),invShort(undefined),invShort(0,{inv:1})],[30,0,80,0]);
 const dates=FORMS.tx3.s.flatMap(s=>s[2]).filter(f=>['tx_start','tx_end'].includes(f[4]));
 assert.equal(dates.length,2);
 for(const f of dates)assert.ok(!f[2]?.monthOnly);
});
