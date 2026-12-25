'use strict';
// Decisions from the 20 Dec 2026 team meetings.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {FORMS,invMissing}=require('../../server/policy');
const password='meeting-pass-1';

test('investment opens after tax credit and the knowledge-based path are filled in',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'decisions-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password),now=new Date().toISOString();
 for(const [id,mand] of [['co'],['must',{inv:1}]])addAccount(app.db,{id,username:id,kind:'user',role:'sub',name:id,passwordHash:hash,data:{s2:1,reg:{name:id},...(mand?{mand}:{})}});
 const login=async user=>(await app.inject({method:'POST',url:'/api/login',headers:{'x-novaco':'1'},payload:{username:user,password}})).headers['set-cookie'].split(';')[0];
 const start=async(cookie,uid,id)=>app.inject({method:'PATCH',url:'/api/records',headers:{'x-novaco':'1',cookie},payload:{collection:'cases',id,version:0,data:{uid,svc:'inv',cur:'i1'}}});
 const add=(id,svc,cur,d)=>app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,svc,'co',cur,JSON.stringify({vis:[cur],d}),now,now);
 const co=await login('co');
 const denied=await start(co,'co','inv-a');
 assert.equal(denied.statusCode,403);assert.equal(denied.json().error,'investment_locked');
 add('t','tax','t16',{t14:{tx_title:'پروژه'}});
 assert.equal((await start(co,'co','inv-b')).statusCode,403);
 add('k','kbp','k7b',{k7:{co_name:'شرکت'}});
 const opened=await start(co,'co','inv-c');assert.equal(opened.statusCode,200,opened.body);
 const must=await start(await login('must'),'must','inv-d');assert.equal(must.statusCode,200,must.body);
});
test('a draft does not count, and project dates include the day',()=>{
 assert.deepEqual([...invMissing([{svc:'tax',d:{},dr:{t14:{}}}],null)],['tax','kbp']);
 const dates=FORMS.tx3.s.flatMap(s=>s[2]).filter(f=>['tx_start','tx_end'].includes(f[4]));
 assert.equal(dates.length,2);
 for(const f of dates)assert.ok(!f[2]?.monthOnly);
});
