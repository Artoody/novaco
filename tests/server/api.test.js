'use strict';
const assert=require('node:assert/strict');
const {test,before,after}=require('node:test');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {decode}=require('../../server/db');
const {backup}=require('../../server/db');

const password='unit-test-password-r4';
const resetPassword='reset-replacement-r4';
const setupToken='test-setup-token-more-than-24-letters';
let dir,app,clock=Date.now();
const cookies={};
const write=(method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const state=async cookie=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
const patch=(cookie,collection,id,version,data)=>write('PATCH','/api/records',{collection,id,version,data},cookie);
const account=(id,kind,role,data={})=>({id,username:id,kind,role,name:id,data});
const session=async (username,passwordValue=password)=>{
 const response=await write('POST','/api/login',{username,password:passwordValue});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const fixtureCase=(id,svc,owner,cur,data={})=>{
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,svc,owner,cur,JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:[cur],...data}),new Date().toISOString(),new Date().toISOString());
 app.db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner);
};
before(async()=>{
 dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-api-'));
 app=await createApp({directory:dir,env:{DEMO_OTP:'1',ADMIN_SETUP_TOKEN:setupToken},clock:()=>clock,jobs:false});
 const hash=await passwordHash(password);
 for(const row of [
  account('company','user','sub',{s2:1,reg:{name:'company',mob:'09123456789'}}),
  account('other','user','kb',{s2:1,ast:'ok'}),account('tax','staff','unit',{perm:{tax:'expert'}}),
  account('need','staff','unit',{perm:{need:'expert'}}),
  account('manager','staff','unit',{perm:{tax:'manager'}}),account('observer','staff','unit',{perm:{tax:'observer'}}),
  account('sup','staff','sup'),account('ceo','staff','ceo'),account('support','support','support'),
  account('specialist','expert','expert'),account('unassigned','expert','expert')
 ]) addAccount(app.db,{...row,passwordHash:hash,termsAt:new Date().toISOString(),termsVersion:'r3-demo-1'});
 for(const user of ['company','other','tax','need','manager','observer','sup','ceo','support','specialist','unassigned'])
  cookies[user]=await session(user);
 fixtureCase('need-case','need','company','n8');
 fixtureCase('tax-case','tax','company','t5');
 fixtureCase('private-case','inv','company','i1x',{d:{i1x:{invx_track:'STAFF-PRIVATE'}}});
 fixtureCase('linked-case','fb','company','m3a');
 app.db.prepare("INSERT INTO case_participants VALUES('need-case','specialist','team')").run();
 app.db.prepare("INSERT INTO case_participants VALUES('linked-case','other','party')").run();
});
after(async()=>{if(app)await app.close();if(dir)await fs.rm(dir,{recursive:true,force:true})});

test('secure bootstrap, login, CSRF, cookie policy and IP + username rate limit',async()=>{
 const denied=await write('POST','/api/login',{username:'admin',password,setupToken:'wrong'});
 assert.equal(denied.statusCode,403);
 const boot=await write('POST','/api/login',{username:'admin',password,setupToken});
 assert.equal(boot.statusCode,200,boot.body);
 assert.match(boot.headers['set-cookie'],/HttpOnly; Secure; SameSite=Lax; Max-Age=43200/);
 cookies.admin=boot.headers['set-cookie'].split(';')[0];
 const noCsrf=await app.inject({method:'POST',url:'/api/logout',headers:{cookie:cookies.admin},payload:{}});
 assert.equal(noCsrf.statusCode,403);
 for(let i=0;i<5;i++)assert.equal((await write('POST','/api/login',{username:'wrong',password})).statusCode,401);
 assert.equal((await write('POST','/api/login',{username:'wrong',password})).statusCode,429);
 assert.equal((await app.inject({url:'/health'})).json().db,'ok');
});
test('role-specific projections keep other profiles and internal case fields private',async()=>{
 const own=await state(cookies.company);
 assert.ok(own.cases.some(c=>c.id==='tax-case'));
 assert.equal(own.users.find(u=>u.id==='other')?.repo,undefined);
 assert.ok(!JSON.stringify(own).includes('STAFF-PRIVATE'));
 const other=await state(cookies.other);
 assert.deepEqual(other.cases.map(c=>c.id),['linked-case']);
 assert.deepEqual((await state(cookies.tax)).cases.map(c=>c.id),['tax-case']);
 assert.deepEqual((await state(cookies.need)).cases.map(c=>c.id),['need-case']);
 for(const user of ['manager','observer'])assert.deepEqual((await state(cookies[user])).cases.map(c=>c.id),['tax-case']);
 for(const user of ['ceo','sup'])assert.equal((await state(cookies[user])).cases.length,4);
 assert.equal((await state(cookies.support)).cases.length,0);
 assert.deepEqual((await state(cookies.specialist)).cases.map(c=>c.id),['need-case']);
 assert.equal((await state(cookies.unassigned)).cases.length,0);
});
for(const [scenario,reason,suffix] of [
 ['given','  مدرک <b>خوانا</b> لازم است  ',' دلیل: مدرک <b>خوانا</b> لازم است'],
 ['empty','','']
]) test(`registration rejection with ${scenario} reason delivers the correct user notice`,async()=>{
 const hash=await passwordHash(password);
 for(const [role,statusKey,noteKey] of [['kb','ast','anote'],['fac','fst','fnote']]){
  const uid=`reject-${role}-${scenario}`;
  addAccount(app.db,{...account(uid,'user',role,{[statusKey]:'wait'}),status:'pending',passwordHash:hash});
  const rejected=await patch(cookies.admin,'users',uid,1,{[statusKey]:'rej',[noteKey]:reason});
  assert.equal(rejected.statusCode,200,rejected.body);
  const own=await state(await session(uid));
  assert.equal(own.users.find(u=>u.id===uid)[noteKey],reason);
  const [notice]=own.inbox[uid];
  assert.equal(notice.title,'نتیجه بررسی ثبت‌نام');
  assert.equal(notice.text,'حساب شما تأیید نشد.'+suffix);
  const sms=decode(app.db.prepare('SELECT data FROM sms_log WHERE account_id=?').pluck().get(uid));
  assert.equal(sms.text,'حساب شما تأیید نشد.');
 }
});
test('case writes enforce current step, participants, staff permission and optimistic concurrency',async()=>{
 const move={cur:'t6',vis:['t5','t6']};
 for(const user of ['ceo','sup','manager','observer','tax','need','other','specialist','support'])
  assert.equal((await patch(cookies[user],'cases','tax-case',1,move)).statusCode,403,user);
 assert.equal((await patch(cookies.company,'cases','tax-case',1,{cur:'xok'})).statusCode,403);
 const ok=await patch(cookies.company,'cases','tax-case',1,move);
 assert.equal(ok.statusCode,200,ok.body);
 assert.equal((await patch(cookies.company,'cases','tax-case',1,move)).statusCode,409);
 assert.equal((await patch(cookies.company,'cases','tax-case',2,{cur:'t7',d:{t5:{}}})).statusCode!==200,true);
 const owner=await state(cookies.company);
 assert.ok(owner.inbox.company.length);
 assert.ok(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action LIKE '%denied'").get().n>=10);
 const link=(await state(cookies.other)).cases[0];
 assert.equal(link.fbCounterparty,'other');
 assert.equal((await patch(cookies.other,'cases','linked-case',1,{team:['specialist']})).statusCode,403);
});
test('file uploads restrict format and owner, and authorized downloads return exact bytes',async()=>{
 const pdf=Buffer.from('%PDF-1.0\nmock attachment');
 const boundary='novaco-file-test';
 const payload=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="proposal.pdf"\r\nContent-Type: application/pdf\r\n\r\n'),pdf,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 const response=await app.inject({method:'POST',url:'/api/files?caseId=tax-case',headers:{'x-novaco':'1',cookie:cookies.company,'content-type':'multipart/form-data; boundary='+boundary},payload});
 assert.equal(response.statusCode,201,response.body);
 const href=response.json().file.url;
 for(const actor of ['company','tax','manager','observer','sup','ceo']){
  const read=await app.inject({url:href,headers:{cookie:cookies[actor]}});
  assert.equal(read.statusCode,200,actor);assert.deepEqual(read.rawPayload,pdf);
 }
 for(const actor of ['need','support','other','specialist'])
  assert.equal((await app.inject({url:href,headers:{cookie:cookies[actor]}})).statusCode,403,actor);
 assert.equal((await app.inject({method:'POST',url:'/api/files?caseId=tax-case',headers:{'x-novaco':'1',cookie:cookies.company,'content-type':'multipart/form-data; boundary='+boundary},payload:Buffer.from(payload.toString().replace('proposal.pdf','proposal.exe'))})).statusCode,415);
});
test('OTP fails after three attempts and after expiry, registration stores only a hash',async()=>{
 const enroll={username:'new-user',password,profile:{name:'New Company',mob:'09124444444',mob2:'09124444445',mail:'rd@example.org',liaison_mail:'l@example.org'},role:'kb',termsAccepted:true};
 const begin=async()=>{const r=await write('POST','/api/otp',{role:enroll.role,contacts:enroll.profile});assert.equal(r.statusCode,200,r.body);const b=r.json();assert.equal(b.codes.length,1);return {...b,code:b.codes[0],captcha:String(b.captcha[0]+b.captcha[1])}};
 const first=await begin();
 assert.match(first.code,/^\d{5}$/);
 for(let i=0;i<3;i++)assert.equal((await write('POST','/api/register',{...enroll,...first,codes:['00000',...first.codes.slice(1)]})).statusCode,403);
 assert.equal((await write('POST','/api/register',{...enroll,...first})).statusCode,403);
 const expired=await begin();
 clock+=300001;
 assert.equal((await write('POST','/api/register',{...enroll,...expired})).statusCode,403);
 const fresh=await begin();
 for(const invalid of [{codes:[]},{captcha:'0'},{profile:{...enroll.profile,mob2:'09125555555'}}])
  assert.equal((await write('POST','/api/register',{...enroll,...fresh,...invalid})).statusCode,403);
 const created=await write('POST','/api/register',{...enroll,...fresh});
 assert.equal(created.statusCode,200,created.body);
 assert.ok(!created.body.includes(password));
 assert.ok(!JSON.stringify((await state(cookies.admin)).sms).includes(fresh.code));
 const row=app.db.prepare("SELECT * FROM accounts WHERE username='new-user'").get();
 assert.match(row.password_hash,/^\$2[ab]\$12\$/);
 assert.match(row.terms_at,/T/);
});
test('reset is one-time, forces a change, and secrets are absent from stored data and response projections',async()=>{
 const requested=await write('POST','/api/password/reset',{id:'other'},cookies.admin);
 assert.equal(requested.statusCode,200,requested.body);
 assert.equal(requested.json().temporaryPassword,undefined);
 const setupCode=requested.json().mockCode;
 assert.match(String(setupCode),/^\d{5}$/);
 assert.equal((await write('POST','/api/login',{username:'other',password:password})).statusCode,401);
 const setup=await write('POST','/api/password/setup',{username:'other',code:setupCode,password:resetPassword});
 assert.equal(setup.statusCode,200,setup.body);
 const token=setup.headers['set-cookie'].split(';')[0];
 assert.equal((await app.inject({url:'/api/me',headers:{cookie:token}})).json().account.forceChange,false);
 const newCookie=await session('other',resetPassword);
 assert.equal((await app.inject({url:'/api/me',headers:{cookie:newCookie}})).json().account.forceChange,false);
 const text=JSON.stringify(await state(cookies.admin));
 const log=JSON.stringify(app.db.prepare('SELECT * FROM audit_log').all());
 const files=await Promise.all(['novaco.db','novaco.db-wal'].map(file=>fs.readFile(path.join(dir,file),'utf8')));
 for(const secret of [password,resetPassword,setupToken]) {
  for(const sample of [text,log,...files])assert.ok(!sample.includes(secret));
 }
});
test('support conversations, SMS policy and online SQLite backup',async()=>{
 const send=(path,body,cookie)=>write('POST','/api/tickets'+path,body,cookie);
 assert.equal((await send('',{id:'chat-case',kind:'question',title:'Tax papers',topic:'tax',text:'Question'},cookies.company)).statusCode,200);
 const support=(await state(cookies.support)).chats['chat-case'];
 assert.equal(support.messages[0].by,'company');
 const administrator=await state(cookies.admin);
 assert.deepEqual(administrator.chats['chat-case'],support);
 assert.equal(support.unread,1);
 assert.equal(administrator.inbox.admin.some(n=>n.threadId==='chat-case'),false); // tickets have their own badge
 assert.equal((await state(cookies.tax)).chats['chat-case'],undefined);
 assert.equal((await state(cookies.other)).chats['chat-case'],undefined);
 assert.equal((await send('/chat-case/messages',{text:'x'},cookies.tax)).statusCode,404);
 assert.equal((await send('/chat-case/messages',{text:'Reply'},cookies.support)).statusCode,200);
 assert.equal((await state(cookies.company)).chats['chat-case'].messages.length,2);
 const settings={version:0,settings:{events:{start:false},period:'quarterly'}};
 assert.equal((await write('PATCH','/api/sms/settings',settings,cookies.support)).statusCode,403);
 assert.equal((await write('PATCH','/api/sms/settings',settings,cookies.admin)).statusCode,200);
 assert.equal((await write('PATCH','/api/sms/settings',settings,cookies.admin)).statusCode,409);
 const {scores}=require('../../server/jobs');
 scores(app.db,new Date(clock));scores(app.db,new Date(clock));
 assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM sms_log WHERE kind='score'").get().n,1);
 await backup(app.db,dir,new Date(clock));
 const names=await fs.readdir(path.join(dir,'backups'));
 assert.ok(names.some(name=>/^novaco-\d{8}\.db$/.test(name)));
});

test('subsidiary editing and archival require an administrator and preserve the linked account',async()=>{
 const code='v4-test-1',name='Test subsidiary',body={code,name,password,ceoMob:'09121110001',rdMob:'09121110002'};
 assert.equal((await write('POST','/api/subs',body,cookies.admin)).statusCode,200);
 const edit={code,name:'Renamed',version:1,fore:true,inv:false,password:'replacement-password'};
 const update=(data,cookie=cookies.admin)=>write('POST','/api/subs/update',data,cookie);
 assert.equal((await update(edit,cookies.tax)).statusCode,403);
 assert.equal((await update(edit)).statusCode,200);
 assert.equal((await update(edit)).statusCode,409);
 app.db.prepare('UPDATE sub_codes SET used_by=? WHERE code=?').run('company',code);
 assert.equal((await update({...edit,password:'',version:2,inv:true})).statusCode,200);
 const current=(await state(cookies.company)).users.find(u=>u.id==='company');
 assert.equal(current.name,'Renamed');assert.equal(current.mand.inv,1);
 assert.equal((await update({code,version:3,archive:true})).statusCode,200);
 assert.ok(!(await state(cookies.admin)).subs.some(s=>s.code===code));
 assert.ok((await state(cookies.company)).users.some(u=>u.id==='company'));
});

test('published files are available to the matching audience without exposing private attachments',async()=>{
 const upload=async(cookie,caseId='')=>{
  const payload=Buffer.from('--v4\r\nContent-Disposition: form-data; name="file"; filename="v4.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.0\nfixture\r\n--v4--\r\n');
  const response=await app.inject({method:'POST',url:'/api/files'+caseId,headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary=v4'},payload});
  assert.equal(response.statusCode,201,response.body);
  return response.json().id;
 };
 const poster=await upload(cookies.admin),rfp=await upload(cookies.admin);
 const call={title:'v4',code:'V4',who:'فقط شرکت‌ها',poster,rfp,desc:'test',dl:'1405/11/11'};
 const created=await patch(cookies.admin,'calls','v4-call',0,call);
 assert.equal(created.statusCode,200,created.body);
 const freshCookie=await session('other',resetPassword);
 const kb=await state(freshCookie);
 assert.equal(kb.calls.find(c=>c.id==='v4-call').rfp,rfp);
 assert.ok(kb.blobs[poster]&&kb.blobs[rfp]);
 assert.ok(!(await state(cookies.support)).blobs[rfp]);
 fixtureCase('v4-shop','plans','other','p1');
 const media=await upload(freshCookie),privateFile=await upload(freshCookie);
 const plan={id:'p-v4',uid:'other',d:{media:[media]}};
 app.db.prepare('INSERT INTO plans(id,case_id,owner_id,data) VALUES(?,?,?,?)').run(plan.id,'v4-shop','other',JSON.stringify(plan));
 const sub=await state(cookies.company);
 assert.ok(sub.blobs[media]);assert.ok(!sub.blobs[privateFile]);
 assert.equal((await app.inject({url:sub.blobs[media].url,headers:{cookie:cookies.company}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/files/'+privateFile,headers:{cookie:cookies.company}})).statusCode,403);
});
test('rejected faculty can correct an email without a new code, and a changed mobile needs one SMS code',async()=>{
 const reg={name:'Faculty',name_en:'Faculty',nid:'1111111111',org:'University',faculty:'Engineering',field:'test',major:'test',pos:'هیئت علمی',rank:'استاد',mob:'09128888999',mail:'new@uni.ac.ir'};
 addAccount(app.db,{...account('v4-fac','user','fac',{reg:{...reg,mail:'old@uni.ac.ir'},vmob:reg.mob,fst:'rej'}),status:'rejected',passwordHash:await passwordHash(password)});
 const cookie=await session('v4-fac');
 const id='file-11111111-2222-3333-4444-555555555555';
 app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)').run(id,'v4-fac',null,'proof.pdf','application/pdf',10,'fixture','fixture');
 const profile={postal:'1122334455',address:'test',edu:[['کارشناسی','فیزیک','تهران','ایران','تهران','۱۳۹۰','','']],research_counts:Array.from({length:8},()=>['0']),fac_doc:id};
 const version=(await state(cookie)).users.find(u=>u.id==='v4-fac').version;
 const correct=(body,proof={})=>write('POST','/api/faculty/correct',{version,profile,...proof,...body},cookie);
 const emailed=await correct({reg});
 assert.equal(emailed.statusCode,200,emailed.body);
 const updated=(await state(cookie)).users.find(u=>u.id==='v4-fac');
 assert.equal(updated.fst,'wait');assert.equal(updated.reg.mail,reg.mail);assert.equal(updated.vmob,reg.mob);
});
test('rejected faculty must verify a changed mobile with one SMS code',async()=>{
 const reg={name:'Faculty',name_en:'Faculty',nid:'1111111111',org:'University',faculty:'Engineering',field:'test',major:'test',pos:'هیئت علمی',rank:'استاد',mob:'09128888001',mail:'fac@uni.ac.ir'};
 addAccount(app.db,{...account('v4-fac-mob','user','fac',{reg,vmob:reg.mob,fst:'rej'}),status:'rejected',passwordHash:await passwordHash(password)});
 const cookie=await session('v4-fac-mob');
 const id='file-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
 app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)').run(id,'v4-fac-mob',null,'proof.pdf','application/pdf',10,'fixture','fixture');
 const profile={postal:'1122334455',address:'test',edu:[['کارشناسی','فیزیک','تهران','ایران','تهران','۱۳۹۰','','']],research_counts:Array.from({length:8},()=>['0']),fac_doc:id};
 const version=(await state(cookie)).users.find(u=>u.id==='v4-fac-mob').version;
 const next={...reg,mob:'09128888002'};
 const correct=proof=>write('POST','/api/faculty/correct',{version,reg:next,profile,...proof},cookie);
 assert.equal((await correct({})).statusCode,403);
 const proof=(await write('POST','/api/otp',{contacts:next,role:'fac'})).json();
 assert.equal(proof.codes.length,1);
 proof.captcha=String(proof.captcha[0]+proof.captcha[1]);
 const result=await correct(proof);
 assert.equal(result.statusCode,200,result.body);
 const updated=(await state(cookie)).users.find(u=>u.id==='v4-fac-mob');
 assert.equal(updated.vmob,next.mob);assert.equal(updated.reg.mob,next.mob);
});
