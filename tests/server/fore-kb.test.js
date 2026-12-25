'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {verifyForm}=require('../../server/policy');

const password='fore-kb-fixture';
const write=(app,method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const session=async(app,username)=>{
 const response=await write(app,'POST','/api/login',{username,password});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const state=async(app,cookie)=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
const patch=(app,cookie,collection,id,version,data)=>write(app,'PATCH','/api/records',{collection,id,version,data},cookie);
async function upload(app,cookie,name,mime,bytes,caseId){
 const boundary='fore-kb-file';
 const payload=Buffer.concat([
  Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),
  bytes,Buffer.from('\r\n--'+boundary+'--\r\n')
 ]);
 return app.inject({method:'POST',url:'/api/files'+(caseId?'?caseId='+caseId:''),headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
}
const pdf=Buffer.from('%PDF-1.0\nforesight deliverable');
const zip=Buffer.from('PK\u0003\u0004questionnaire-zip');

test('FORE-1/2/3 and KB-19/26: form rules, same-case handoff, and file ownership',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'fore-kb-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password);
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{}});
 addAccount(app.db,{id:'owner',username:'owner',kind:'user',role:'sub',name:'شرکت مالک',passwordHash:hash,
  data:{s2:1,reg:{name:'شرکت مالک',mob:'09120000001'}}});
 addAccount(app.db,{id:'other',username:'other',kind:'user',role:'kb',name:'شرکت دیگر',passwordHash:hash,
  data:{s2:1,ast:'ok',reg:{name:'شرکت دیگر',mob:'09120000002'}}});
 addAccount(app.db,{id:'forestaff',username:'forestaff',kind:'staff',role:'unit',name:'کارشناس آینده',passwordHash:hash,
  data:{perm:{fore:'expert',kbp:'expert',fb:'expert'}}});
 addAccount(app.db,{id:'taxstaff',username:'taxstaff',kind:'staff',role:'unit',name:'کارشناس مالیات',passwordHash:hash,
  data:{perm:{tax:'expert'}}});

 const admin=await session(app,'admin');
 const owner=await session(app,'owner');
 const other=await session(app,'other');
 const staff=await session(app,'forestaff');
 const tax=await session(app,'taxstaff');

 assert.doesNotThrow(()=>verifyForm('rep',{rep_0:'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}));
 assert.doesNotThrow(()=>verifyForm('rep',{rep_0:'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',rep_1:'خلاصه قدیمی'}));
 assert.throws(()=>verifyForm('rep',{rep_1:'فقط خلاصه'}),/required_form_field/);
 assert.throws(()=>verifyForm('rep',{rep_0:'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',unknown:'x'}),/invalid_form_field/);
 assert.doesNotThrow(()=>verifyForm('fb3',{
  co_name:'کارفرما',legal_type:'سهامی خاص',activity:'نفت',address:'تهران',email:'a@example.org',ceo_name:'مدیر',
  tech_name:'فنی',tech_role:'کارشناس',tech_phone:'09120000000',contractor_name:'پیمانکار',nat_id:'10101234567',
  reg_no:'1',kb_cert:'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',fb3_13:'نشانی',phone:'021',fb3_15:'b@example.org',
  fb3_16:'مدیر پیمانکار',rep_phone:'09120000001',prod_name:'حسگر',prod_brand:' برند',prod_domain:'پایش',
  prod_use:'کاربرد',qty:'1',fb3_21:'سایت',deliver_by:'1405/01/01',fb3_23:'عملکرد',fb3_24:'استاندارد',
  fb3_25:'دلیل',fb3_26:'انتخاب',fb3_27:'برآورد',contract_amount:'1000',funding:'داخلی',fb3_30:'پرداخت',
  fb3_31:[['مرحله','شرح','1405/01/01']],fb3_32:'تست',fb3_33:'خدمات',fb3_34:'عمق'
 },true));

 const start=await patch(app,owner,'cases','fore-1',0,{uid:'owner',svc:'fore',cur:'o0'});
 assert.equal(start.statusCode,200,start.body);
 let version=(await state(app,owner)).cases.find(c=>c.id==='fore-1').version;
 const choose=await patch(app,owner,'cases','fore-1',version,{cur:'o_epc',vis:['o0','o_epc']});
 assert.equal(choose.statusCode,200,choose.body);
 version=(await state(app,owner)).cases.find(c=>c.id==='fore-1').version;
 const qFile=await upload(app,owner,'docs.zip','application/zip',zip,'fore-1');
 assert.equal(qFile.statusCode,201,qFile.body);
 const qid=qFile.json().id;
 const submitted=await patch(app,owner,'cases','fore-1',version,{
  cur:'o2',d:{o_epc:{epc_q1:'پاسخ اختصاصی شرکت مالک',epc_d1:[qid]}}
 });
 assert.equal(submitted.statusCode,200,submitted.body);

 const ownerView=(await state(app,owner)).cases.find(c=>c.id==='fore-1');
 assert.equal(ownerView.d.o_epc.epc_q1,'پاسخ اختصاصی شرکت مالک');
 assert.deepEqual(ownerView.d.o_epc.epc_d1,[qid]);
 assert.equal((await state(app,other)).cases.some(c=>c.id==='fore-1'),false);
 assert.equal((await app.inject({url:'/api/files/'+qid,headers:{cookie:owner}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/files/'+qid,headers:{cookie:staff}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/files/'+qid,headers:{cookie:other}})).statusCode,403);
 assert.equal((await app.inject({url:'/api/files/'+qid,headers:{cookie:tax}})).statusCode,403);

 app.db.prepare('UPDATE cases SET cur=?, data=?, version=version+1 WHERE id=?').run(
  'o4',
  JSON.stringify({...JSON.parse(app.db.prepare('SELECT data FROM cases WHERE id=?').get('fore-1').data), vis:['o0','o_epc','o2','o4']}),
  'fore-1'
 );
 version=app.db.prepare('SELECT version FROM cases WHERE id=?').get('fore-1').version;
 const missing=await patch(app,staff,'cases','fore-1',version,{cur:'xok',d:{o4:{rep_1:'بدون فایل'}}});
 assert.equal(missing.statusCode,400,missing.body);
 const deliverable=await upload(app,staff,'roadmap.pdf','application/pdf',pdf,'fore-1');
 assert.equal(deliverable.statusCode,201,deliverable.body);
 const fid=deliverable.json().id;
 const delivered=await patch(app,staff,'cases','fore-1',version,{cur:'xok',d:{o4:{rep_0:fid,rep_1:'خلاصه قدیمی'}}});
 assert.equal(delivered.statusCode,200,delivered.body);
 const done=(await state(app,owner)).cases.find(c=>c.id==='fore-1');
 assert.equal(done.cur,'xok');
 assert.equal(done.d.o4.rep_0,fid);
 assert.equal(done.d.o_epc.epc_q1,'پاسخ اختصاصی شرکت مالک');
 const ownDl=await app.inject({url:'/api/files/'+fid,headers:{cookie:owner}});
 assert.equal(ownDl.statusCode,200);
 assert.deepEqual(ownDl.rawPayload,pdf);
 assert.equal((await app.inject({url:'/api/files/'+fid,headers:{cookie:other}})).statusCode,403);
 assert.equal((await app.inject({url:'/api/files/'+fid,headers:{cookie:tax}})).statusCode,403);
 assert.equal((await app.inject({url:'/api/files/'+fid,headers:{cookie:staff}})).statusCode,200);

 const stolen=await upload(app,other,'other.pdf','application/pdf',pdf);
 assert.equal(stolen.statusCode,201,stolen.body);
 version=app.db.prepare('SELECT version FROM cases WHERE id=?').get('fore-1').version;
 app.db.prepare('UPDATE cases SET cur=? WHERE id=?').run('o4','fore-1');
 const reuse=await patch(app,staff,'cases','fore-1',version,{cur:'xok',d:{o4:{rep_0:stolen.json().id}}});
 assert.equal(reuse.statusCode,403,reuse.body);

 const kbp=await patch(app,owner,'cases','kbp-1',0,{uid:'owner',svc:'kbp',cur:'k2'});
 assert.equal(kbp.statusCode,200,kbp.body);
 app.db.prepare('UPDATE cases SET cur=?, data=? WHERE id=?').run(
  'k4b',
  JSON.stringify({d:{k4:{kb_products:[['کالای آزمون','برند آزمون','شرح محصول','مشخصات','پیچیدگی','1000','خیر']]}},dr:{},xs:{},thread:{},ready:{},vis:['k2','k4','k4b']}),
  'kbp-1'
 );
 const reviewer=(await state(app,staff)).cases.find(c=>c.id==='kbp-1');
 assert.equal(reviewer.d.k4.kb_products[0][0],'کالای آزمون');
 assert.equal((await state(app,other)).cases.some(c=>c.id==='kbp-1'),false);
 assert.equal((await state(app,tax)).cases.some(c=>c.id==='kbp-1'),false);
});
