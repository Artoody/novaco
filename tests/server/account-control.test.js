'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),fsSync=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createApp}=require('../../server'),{addAccount,passwordHash}=require('../../server/auth');
const boot=async t=>{
 let now=Date.now();
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'account-control-')),app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false,clock:()=>now}),hash=await passwordHash('control-pass');
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const add=(id,kind,role,name,data={},status)=>addAccount(app.db,{id,username:id,kind,role,name,passwordHash:hash,data,status});
 add('admin','admin','admin','نواکو');add('exp','staff','unit','کارشناس',{perm:{fb:'expert'}});
 for(const [id,n] of [['co','شرکت یک'],['two','شرکت دو']])add(id,'user','sub',n,{s2:1,pts:50,plog:[],prof:{done:1},reg:{name:n,mob:'09120000001',mob2:'09120000002'}});
 add('kb','user','kb','در انتظار',{s2:1,ast:'wait',reg:{name:'در انتظار'}},'pending');
 const send=(method,url,payload,cookie,headers={})=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{}),...headers}});
 const enter=(username,password='control-pass')=>send('POST','/api/login',{username,password});
 const login=async(u,p)=>(await enter(u,p)).headers['set-cookie'].split(';')[0];
 const state=async cookie=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
 return {app,directory,send,enter,login,state,skip:ms=>{now+=ms},hash};
};
test('a company can be switched off for a while: no sign-in, no ranking, and it returns by itself',async t=>{
 const {app,send,enter,login,state,skip}=await boot(t),admin=await login('admin'),co=await login('co'),exp=await login('exp');
 const user=async id=>(await state(admin)).users.find(u=>u.id===id),act=async(id,action,body,c=admin)=>send('POST','/api/accounts/'+id+'/'+action,{version:(await user(id))?.version,...body},c);
 for(const c of [co,exp])assert.equal((await act('two','disable',{},c)).statusCode,403);
 assert.equal((await act('co','disable',{days:5})).statusCode,400);
 assert.equal((await act('co','disable',{days:7,reason:'مدارک ناقص'})).statusCode,200);
 assert.equal((await send('GET','/api/me',undefined,co)).json().account,null);
 const refused=await enter('co');assert.equal(refused.statusCode,403);assert.equal(refused.json().error,'account_disabled');
 assert.equal((await enter('co','wrong-pass')).json().error,'invalid_login'); // a stranger learns nothing
 assert.equal((await user('co')).off.reason,'مدارک ناقص');assert.equal((await state(admin)).board.rows.some(r=>r.n==='شرکت یک'),false);
 skip(6*864e5);assert.equal((await enter('co')).statusCode,403);
 skip(1.1*864e5);assert.equal((await enter('co')).statusCode,200);
 const fresh=await login('admin'),again=(await state(fresh)).users.find(u=>u.id==='co');assert.equal(again.off,undefined);
 // Without a date it stays off until someone switches it on, and the earlier status returns.
 const kb=(await state(fresh)).users.find(u=>u.id==='kb');
 assert.equal((await send('POST','/api/accounts/kb/disable',{version:kb.version,days:null},fresh)).statusCode,200);
 const off=(await state(fresh)).users.find(u=>u.id==='kb');
 assert.equal((await send('POST','/api/accounts/kb/enable',{version:off.version},fresh)).statusCode,200);
 assert.equal(app.db.prepare("SELECT status FROM accounts WHERE id='kb'").pluck().get(),'pending');
 assert.equal((await send('POST','/api/accounts/exp/disable',{version:1},fresh)).statusCode,404);
});
test('deleting a company removes its data and files, frees its code, and never touches another company',async t=>{
 const {app,directory,send,login,state,hash}=await boot(t),admin=await login('admin'),co=await login('co'),two=await login('two'),at=new Date().toISOString(),db=app.db;
 db.prepare("INSERT INTO sub_codes(code,name,password_hash,used_by) VALUES('8801','شرکت یک',?,'co')").run(hash);
 const file=(c,text)=>send('POST','/api/files',Buffer.from('--v\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4 '+text+'\r\n--v--\r\n'),c,{'content-type':'multipart/form-data; boundary=v'});
 const own=(await file(co,'own')).json().id,shared=(await file(co,'same')).json().id;await file(two,'same');
 const paths=id=>db.prepare('SELECT path FROM files WHERE id=?').pluck().get(id),ownPath=path.join(directory,'files',paths(own)),sharedPath=path.join(directory,'files',paths(shared));
 const add=(id,owner,svc,cur)=>{db.prepare('INSERT INTO cases(id,owner_id,svc,cur,data,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,owner,svc,cur,'{"vis":[],"d":{},"xs":{}}',at,at);db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner)};
 add('k-1','co','kbp','k4');add('k-2','two','fb','f1');
 db.prepare("INSERT INTO case_log VALUES('k-1',1,'k4','exp',?,'{}')").run(at);
 await send('POST','/api/tickets',{id:'t-1',kind:'question',title:'سؤال',caseId:'k-1',text:'متن',file:own},co);
 const remove=async(confirm,c=admin)=>send('POST','/api/accounts/co/delete',{version:(await state(admin)).users.find(u=>u.id==='co')?.version,confirm},c);
 assert.equal((await remove('شرکت یک',co)).statusCode,403);assert.equal((await remove('شرکت')).json().error,'delete_not_confirmed');
 // Part of another company's request: refuse, because that request would lose its history.
 db.prepare("INSERT INTO case_participants VALUES('k-2','co','party')").run();
 assert.equal((await remove('شرکت یک')).json().error,'account_shared');db.prepare("DELETE FROM case_participants WHERE case_id='k-2' AND account_id='co'").run();
 assert.equal((await remove('شرکت یک')).statusCode,200);
 for(const [table,where] of [['accounts',"id='co'"],['cases',"owner_id='co'"],['chats',"account_id='co'"],['files',"owner_id='co'"],['case_log',"case_id='k-1'"],['sessions',"account_id='co'"]])assert.equal(db.prepare('SELECT count(*) FROM '+table+' WHERE '+where).pluck().get(),0,table);
 assert.equal(db.prepare("SELECT used_by FROM sub_codes WHERE code='8801'").pluck().get(),null);
 assert.equal(fsSync.existsSync(ownPath),false);assert.equal(fsSync.existsSync(sharedPath),true); // the same bytes are still used by the other company
 assert.equal((await state(two)).cases.length,1);assert.deepEqual(db.pragma('foreign_key_check'),[]);
});
test('a subsidiary keeps its code as username, only the password changes, and the early questions are required',async t=>{
 const {app,send,enter,login,state,hash}=await boot(t),admin=await login('admin');
 assert.equal((await send('POST','/api/subs',{name:'x',code:'CO',password:'first-pass-1',ceoMob:'09121110001',rdMob:'09121110002'},admin)).json().error,'code_exists'); // taken as a username
 assert.equal((await send('POST','/api/subs',{name:'پتروشیمی آزمون',code:'NV-77',password:'first-pass-1',ceoMob:'09121110001',rdMob:'09121110002'},admin)).statusCode,200);
 assert.equal((await enter('nv-77','first-pass-1')).json().error,'subsidiary_not_registered');assert.equal((await enter('nv-77','other-pass')).json().error,'invalid_login');
 const profile={name:'پتروشیمی آزمون',rd_name:'مدیر',mob:'09121111111',mail:'rd@example.org',liaison_name:'رابط',liaison_role:'رابط',mob2:'09121111112',liaison_mail:'l@example.org',sub_kb:'بله',sub_kb_items:'پمپ',sub_act:'سایر',sub_act_d:'بازرگانی'};
 const register=async(change={},password='own-pass-123')=>{
  app.db.prepare('DELETE FROM login_limits').run();
  const c=(await send('POST','/api/otp',{role:'sub',contacts:profile})).json();
  return send('POST','/api/register',{username:'something-else',password,profile:{...profile,...change},role:'sub',codes:c.codes,captcha:String(c.captcha[0]+c.captcha[1]),challenge:c.challenge,termsAccepted:true,subCode:'NV-77',subPassword:'first-pass-1'});
 };
 for(const missing of [{sub_kb:''},{sub_kb_items:' '},{sub_act:''},{sub_act_d:''}])assert.equal((await register(missing)).statusCode,400,JSON.stringify(missing));
 assert.equal((await register({sub_act:'چیز دیگر'})).json().error,'invalid_form_value');
 assert.equal((await register({},'first-pass-1')).json().error,'password_unchanged');
 assert.equal((await register({sub_kb:'خیر'})).statusCode,200);
 const row=app.db.prepare("SELECT username,data FROM accounts WHERE name='پتروشیمی آزمون'").get();
 assert.equal(row.username,'nv-77');assert.equal(JSON.parse(row.data).reg.sub_kb_items,undefined);
 assert.equal((await enter('NV-77','own-pass-123')).statusCode,200);assert.notEqual((await enter('NV-77','first-pass-1')).statusCode,200);
 // An account made before this rule keeps its username and can also use the code.
 app.db.prepare("INSERT INTO sub_codes(code,name,password_hash,used_by) VALUES('8802','شرکت دو',?,'two')").run(hash);
 assert.equal((await enter('8802')).statusCode,200);assert.equal((await enter('two')).statusCode,200);
 assert.equal((await state(admin)).subs.find(s=>s.code==='NV-77').used,true);
});
