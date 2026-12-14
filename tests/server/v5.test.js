'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');

test('a company sees calls only after Novaco approves its primary information',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'v5-calls-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const password='v5-local-fixture',hash=await passwordHash(password);
 addAccount(app.db,{id:'pend',username:'pend',kind:'user',role:'kb',name:'منتظر',status:'pending',passwordHash:hash,data:{s2:1,ast:'wait'}});
 addAccount(app.db,{id:'okc',username:'okc',kind:'user',role:'kb',name:'تأییدشده',passwordHash:hash,data:{s2:1,ast:'ok'}});
 app.db.prepare('INSERT INTO calls(id,data) VALUES (?,?)').run('c1',JSON.stringify({title:'فراخوان',who:'هر دو',code:'QA',desc:'شرح',dl:'1405/11/11'}));
 const calls=async user=>{
  const login=await app.inject({method:'POST',url:'/api/login',headers:{'x-novaco':'1'},payload:{username:user,password}});
  assert.equal(login.statusCode,200,login.body);
  const state=await app.inject({method:'GET',url:'/api/state',headers:{cookie:login.headers['set-cookie'].split(';')[0]}});
  return state.json().state.calls.length;
 };
 assert.equal(await calls('pend'),0);
 assert.equal(await calls('okc'),1);
});

test('a rejected company can resubmit its information for review',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'v5-resubmit-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const password='v5-local-fixture',hash=await passwordHash(password);
 addAccount(app.db,{id:'rejc',username:'rejc',kind:'user',role:'kb',name:'ردشده',status:'rejected',passwordHash:hash,data:{s2:1,s2d:{nat_id:'1'},ast:'rej'}});
 const login=await app.inject({method:'POST',url:'/api/login',headers:{'x-novaco':'1'},payload:{username:'rejc',password}});
 const cookie=login.headers['set-cookie'].split(';')[0];
 const me=(await app.inject({method:'GET',url:'/api/state',headers:{cookie}})).json().state.users.find(u=>u.id==='rejc');
 const send=await app.inject({method:'PATCH',url:'/api/records',headers:{cookie,'x-novaco':'1'},payload:{records:[{collection:'users',id:'rejc',version:me.version,data:{ast:'wait'}}]}});
 assert.equal(send.statusCode,200,send.body);
 assert.equal(JSON.parse(app.db.prepare('SELECT data FROM accounts WHERE id=?').pluck().get('rejc')).ast,'wait');
});
