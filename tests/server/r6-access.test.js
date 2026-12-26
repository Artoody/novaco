'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {decode}=require('../../server/db');

const password='r6-access-fixture';
const write=(app,method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const session=async(app,username)=>{
 const response=await write(app,'POST','/api/login',{username,password});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const state=async(app,cookie)=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
const patch=(app,cookie,collection,id,version,data)=>write(app,'PATCH','/api/records',{collection,id,version,data},cookie);
async function upload(app,cookie,name,mime,bytes){
 const boundary='r6-file';
 const payload=Buffer.concat([
  Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),
  bytes,Buffer.from('\r\n--'+boundary+'--\r\n')
 ]);
 const response=await app.inject({method:'POST',url:'/api/files',headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
 return response;
}

test('unlimited service requests except one active kbp, reminder flags, foresight once, and s2 file errors',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'r6-access-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password);
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{}});
 addAccount(app.db,{id:'sub1',username:'sub1',kind:'user',role:'sub',name:'تابعه',passwordHash:hash,
  data:{s2:1,reg:{name:'تابعه',mob:'09120000001'},mand:{fore:1,inv:1,kbp:1,tax:1}}});
 const cookie=await session(app,'sub1');
 const start=async(id,svc,cur)=>patch(app,cookie,'cases',id,0,{uid:'sub1',svc,cur});
 assert.equal((await start('inv-1','inv','i1')).statusCode,200);
 assert.equal((await start('kbp-1','kbp','k2')).statusCode,200);
 const tax=await start('tax-1','tax','t14');
 assert.equal(tax.statusCode,403);
 assert.equal(tax.json().error,'tax_onboarding_required');
 assert.equal((await start('need-1','need','n1')).statusCode,200);
 assert.equal((await start('inv-2','inv','i1')).statusCode,200);
 assert.equal((await start('inv-3','inv','i1')).statusCode,200);
 const secondKbp=await start('kbp-2','kbp','k2');
 assert.equal(secondKbp.statusCode,409);
 assert.equal(secondKbp.json().error,'duplicate_kbp');
 const firstFore=await start('fore-1','fore','o0');
 assert.equal(firstFore.statusCode,200,firstFore.body);
 const secondFore=await start('fore-2','fore','o0');
 assert.equal(secondFore.statusCode,409);
 assert.equal(secondFore.json().error,'duplicate_foresight');
 const open=await state(app,cookie);
 assert.equal(open.cases.filter(c=>c.svc==='inv').length,3);
 assert.equal(open.cases.filter(c=>c.svc==='kbp').length,1);

 addAccount(app.db,{id:'sub2',username:'sub2',kind:'user',role:'sub',name:'تابعه۲',passwordHash:hash,data:{reg:{name:'تابعه۲'}}});
 const saver=await session(app,'sub2');
 const jpg=await upload(app,saver,'sheet.jpg','image/jpeg',Buffer.from([0xff,0xd8,0xff,0xd9,0x00,0x01]));
 assert.equal(jpg.statusCode,201,jpg.body);
 const pdf=await upload(app,saver,'sheet.pdf','application/pdf',Buffer.from('%PDF-1.0\nfinancial'));
 const zip=await upload(app,saver,'sheet.zip','application/zip',Buffer.from('PK\u0003\u0004minimal'));
 assert.equal(pdf.statusCode,201,pdf.body);
 const me=(await state(app,saver)).users.find(u=>u.id==='sub2');
 const firstEight=extra=>({
  nat_id:'10101234567',reg_no:'123',eco_code:'411',legal_type:'سهامی خاص',capital:'1000',reg_date:'1400/01/01',
  reg_province:'تهران',reg_city:'تهران',hq_province:'تهران',hq_city:'تهران',address:'نشانی',postal:'1234567890',phone:'02188776655',ind_place:'کارگاه تهران',settle_type:'مالک',
  ceo:[['مدیر','0012345678','1400/01/01','کارشناسی','09121234567','a@co.ir']],
  board:[['عضو','0012345678','عضو','کارشناسی','09121234567']],
  rd_staff:[['نیرو','0012345678','برق','کارشناسی','کارشناس','09121234567']],
  tech_need:'خیر',ind4:'خیر',act_model:['سایر'],act_portfolio:[['محصول','مشتری','چرخه','سایت']],
  ...extra
 });
 const bad=await patch(app,saver,'users','sub2',me.version,{s2:1,s2d:firstEight({eco_reg:'خیر',eco_reg_why:'دلیل',fin_y1:jpg.json().id,fin_y2:pdf.json().id})});
 assert.equal(bad.statusCode,415);
 assert.equal(bad.json().error,'financial_pdf_or_zip');
 const missing=await patch(app,saver,'users','sub2',me.version,{s2:1,s2d:firstEight({fin_y1:pdf.json().id,fin_y2:pdf.json().id})});
 assert.equal(missing.statusCode,400);
 assert.equal(missing.json().error,'missing_answer');
});

test('calls and call files stay hidden until company information is approved',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'r6-calls-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password);
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{}});
 addAccount(app.db,{id:'waitkb',username:'waitkb',kind:'user',role:'kb',name:'منتظر',status:'active',passwordHash:hash,data:{s2:1,ast:'wait'}});
 addAccount(app.db,{id:'okkb',username:'okkb',kind:'user',role:'kb',name:'تأیید',passwordHash:hash,data:{s2:1,ast:'ok'}});
 addAccount(app.db,{id:'fac1',username:'fac1',kind:'user',role:'fac',name:'استاد',status:'pending',passwordHash:hash,data:{reg:{name:'استاد'}}});
 const admin=await session(app,'admin');
 const poster=await upload(app,admin,'poster.pdf','application/pdf',Buffer.from('%PDF-1.0\nposter'));
 assert.equal(poster.statusCode,201,poster.body);
 const created=await patch(app,admin,'calls','c-r6',0,{title:'فراخوان',code:'R6-1',who:'هر دو',dl:'1405/11/11',desc:'شرح',poster:poster.json().id});
 assert.equal(created.statusCode,200,created.body);
 const view=async username=>{
  const cookie=await session(app,username);
  const snap=await state(app,cookie);
  const file=await app.inject({url:'/api/files/'+poster.json().id,headers:{cookie}});
  return {calls:snap.calls.length,file:file.statusCode,blobs:Object.keys(snap.blobs||{})};
 };
 const waiting=await view('waitkb');
 assert.equal(waiting.calls,0);
 assert.equal(waiting.file,403);
 assert.equal(waiting.blobs.includes(poster.json().id),false);
 const approved=await view('okkb');
 assert.equal(approved.calls,1);
 assert.equal(approved.file,200);
 const faculty=await view('fac1');
 assert.equal(faculty.calls,1);
 assert.equal(faculty.file,200);
});

test('subsidiary codes store knowledge-based and tax reminder flags',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'r6-flags-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password);
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{}});
 const admin=await session(app,'admin');
 const made=await write(app,'POST','/api/subs',{name:'شرکت پرچم',code:'8801',password:'sub-pass-88',ceoMob:'09121110001',rdMob:'09121110002',fore:false,inv:true,kbp:true,tax:true},admin);
 assert.equal(made.statusCode,200,made.body);
 const listed=(await state(app,admin)).subs.find(s=>s.code==='8801');
 assert.equal(listed.kbp,true);
 assert.equal(listed.tax,true);
 assert.equal(listed.inv,true);
 const profile={name:'شرکت پرچم',rd_name:'مدیر',mob:'09121111111',mail:'rd@example.org',liaison_name:'رابط',liaison_role:'رابط',mob2:'09121111112',liaison_mail:'l@example.org',sub_kb:'خیر',sub_act:'EPC'};
 const otp=await write(app,'POST','/api/otp',{role:'sub',contacts:profile});
 assert.equal(otp.statusCode,200,otp.body);
 const challenge=otp.json();
 const registered=await write(app,'POST','/api/register',{
  username:'flag-sub',password,profile,role:'sub',codes:challenge.codes,captcha:String(challenge.captcha[0]+challenge.captcha[1]),
  challenge:challenge.challenge,termsAccepted:true,subCode:'8801',subPassword:'sub-pass-88'
 });
 assert.equal(registered.statusCode,200,registered.body);
 const uid=registered.json().account.id;
 const mand=decode(app.db.prepare('SELECT data FROM accounts WHERE id=?').pluck().get(uid)).mand;
 assert.deepEqual(mand,{fore:0,inv:1,kbp:1,tax:1});
});
