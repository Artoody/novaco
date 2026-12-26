'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
require('../auto-review');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {verifyForm,FORMS}=require('../../server/policy');

const password='meetings-fb-fore-fixture';
const write=(app,method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const session=async(app,username)=>{
 const response=await write(app,'POST','/api/login',{username,password});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const state=async(app,cookie)=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
const patch=(app,cookie,collection,id,version,data)=>write(app,'PATCH','/api/records',{collection,id,version,data},cookie);
async function upload(app,cookie,name,mime,bytes,caseId){
 const boundary='meet-fb-file';
 const payload=Buffer.concat([
  Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),
  bytes,Buffer.from('\r\n--'+boundary+'--\r\n')
 ]);
 return app.inject({method:'POST',url:'/api/files'+(caseId?'?caseId='+caseId:''),headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
}
async function safeListen(app){
 for(const port of [18190,18191,18192,18193,18194,18195]){
  try{return await app.listen({host:'127.0.0.1',port})}catch(error){if(error.code!=='EADDRINUSE')throw error}
 }
 throw new Error('no free loopback port');
}
function insertCase(db,id,svc,owner,cur,data={}){
 const now=new Date().toISOString();
 db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,svc,owner,cur,JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:[cur],...data}),now,now);
 db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner);
}
const labels=fid=>FORMS[fid].s.flatMap(section=>section[2]).map(field=>field[0]);
const keys=fid=>FORMS[fid].s.flatMap(section=>section[2]).map((field,index)=>field[4]||fid+'_'+index);
const fb1={
 co_name:'کارفرما',legal_type:'سهامی خاص',activity:'نفت',address:'تهران',email:'a@example.org',
 ceo_name:'مدیر',tech_name:'فنی',tech_role:'کارشناس',tech_phone:'09120000000',
 prod_name:'حسگر',prod_domain:'پایش',prod_use:'کاربرد',qty:'1',deliver_by:'1405/01/01',
 deliver_place:'سایت',price_est:'1000',funding:'داخلی',
 fb1_18:'فنی',fb1_19:'عملکرد',fb1_20:'استاندارد'
};
const pdf=Buffer.from('%PDF-1.0\nforesight deliverable');
const zip=Buffer.from('PK\u0003\u0004questionnaire-zip');

async function accounts(app){
 const hash=await passwordHash(password);
 const terms={termsAt:new Date().toISOString(),termsVersion:'r3-demo-1'};
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{},...terms});
 addAccount(app.db,{id:'co',username:'co',kind:'user',role:'sub',name:'شرکت جلسه',passwordHash:hash,data:{s2:1,reg:{name:'شرکت جلسه',mob:'09120000011'}},...terms});
 addAccount(app.db,{id:'kbco',username:'kbco',kind:'user',role:'kb',name:'پیمانکار دانش',passwordHash:hash,data:{s2:1,ast:'ok',reg:{name:'پیمانکار دانش',mob:'09120000012'}},...terms});
 addAccount(app.db,{id:'other',username:'other',kind:'user',role:'sub',name:'شرکت دیگر',passwordHash:hash,data:{s2:1,reg:{name:'شرکت دیگر'}},...terms});
 addAccount(app.db,{id:'fbstaff',username:'fbstaff',kind:'staff',role:'unit',name:'کارشناس بار اول',passwordHash:hash,data:{perm:{fb:'expert'}},...terms});
 addAccount(app.db,{id:'forestaff',username:'forestaff',kind:'staff',role:'unit',name:'کارشناس آینده',passwordHash:hash,data:{perm:{fore:'expert'}},...terms});
 addAccount(app.db,{id:'support',username:'support',kind:'support',role:'support',name:'پشتیبان',passwordHash:hash,data:{},...terms});
}

test('F03 keeps legacy Form 1 makers and requires them on contractor steps',async t=>{
 assert.equal(labels('fb1').includes('سازندگان اصلی خارجی و مدل محصول مرجع'),false);
 assert.equal(keys('fb1').includes('fb1_21'),false);
 assert.equal(keys('fb1').filter(key=>/^fb1_/.test(key)).join(','),'fb1_18,fb1_19,fb1_20,fb1_22,fb1_23,fb1_24,fb1_25,fb1_26');
 assert.equal(keys('fb2').at(-1),'fb_makers');
 assert.equal(keys('fb2').includes('fb2_27'),true);
 assert.equal(labels('fb3').includes('سازندگان اصلی خارجی و مدل محصول مرجع'),true);
 assert.equal(keys('fbeval1').join(','),'fbeval_0,fb_makers,fbeval_1');
 assert.doesNotThrow(()=>verifyForm('fb1',{...fb1,fb1_21:'مدل قدیمی'},true));
 assert.throws(()=>verifyForm('fb2',{fb_makers:''}),/empty_form/);
 assert.throws(()=>verifyForm('fbeval1',{fbeval_0:'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}),/required_form_field/);
 assert.doesNotThrow(()=>verifyForm('fbeval',{fbeval_0:'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}));

 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-f03-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 insertCase(app.db,'fb-old','fb','co','m1b',{d:{m1a:{...fb1,fb1_21:'زیمنس مدل قدیم'}},vis:['f0','m1a','m1b']});
 insertCase(app.db,'fb-m2','fb','kbco','m2a',{vis:['f0','m2a']});
 insertCase(app.db,'fb-m3','fb','co','m3a',{vis:['f0','m3a']});
 insertCase(app.db,'fb-m1k','fb','co','m1k',{vis:['f0','m1a','m1k']});
 app.db.prepare("INSERT INTO case_participants VALUES('fb-m1k','kbco','party')").run();

 const owner=await session(app,'co');
 const contractor=await session(app,'kbco');
 const stored=(await state(app,owner)).cases.find(c=>c.id==='fb-old');
 assert.equal(stored.d.m1a.fb1_21,'زیمنس مدل قدیم');
 assert.equal(stored.d.m1a.fb1_18,'فنی');

 let version=(await state(app,owner)).cases.find(c=>c.id==='fb-m3').version;
 const missingJoint=await patch(app,owner,'cases','fb-m3',version,{cur:'m3b',d:{m3a:{
  co_name:'کارفرما',legal_type:'سهامی خاص',activity:'نفت',address:'تهران',email:'a@example.org',ceo_name:'مدیر',
  tech_name:'فنی',tech_role:'کارشناس',tech_phone:'09120000000',contractor_name:'پیمانکار',nat_id:'10101234567',
  reg_no:'1',kb_cert:'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',fb3_13:'نشانی',phone:'02188776655',fb3_15:'b@example.org',
  fb3_16:'مدیر پیمانکار',rep_phone:'09120000001',prod_name:'حسگر',prod_domain:'پایش',
  prod_use:'کاربرد',qty:'1',fb3_21:'سایت',deliver_by:'1405/01/01',fb3_23:'عملکرد',fb3_24:'استاندارد',
  fb3_25:'دلیل',fb3_26:'انتخاب',fb3_27:'برآورد',contract_amount:'1000',funding:'داخلی',fb3_30:'پرداخت',
  fb3_31:[['مرحله','شرح','1405/01/01']],fb3_32:'تست',fb3_33:'خدمات',fb3_34:'عمق'
 }}});
 assert.equal(missingJoint.statusCode,400,missingJoint.body);

 const cert=await upload(app,contractor,'cert.pdf','application/pdf',pdf,'fb-m2');
 assert.equal(cert.statusCode,201,cert.body);
 const fb2={
  co_name:'پیمانکار دانش',nat_id:'10101234567',reg_no:'1',kb_cert:cert.json().id,address:'تهران',phone:'02188776655',
  email:'kb@example.org',ceo_name:'مدیر',rep_phone:'09120000012',prod_name:'حسگر',prod_domain:'پایش',
  fb2_12:'شرح',prod_use:'کاربرد',fb2_14:'نفت',dev_status:'در حال تولید',trl:'صنعتی',fb2_17:'دانش',
  fb2_18:'فنی',fb2_19:'عملکرد',fb2_20:'استاندارد',fb2_21:'سابقه',fb2_22:'تجهیزات',fb2_23:'10',
  fb2_24:'1000',fb2_25:'یک ماه',fb2_26:'40'
 };
 version=(await state(app,contractor)).cases.find(c=>c.id==='fb-m2').version;
 const missingContractor=await patch(app,contractor,'cases','fb-m2',version,{cur:'m2b',d:{m2a:fb2}});
 assert.equal(missingContractor.statusCode,400,missingContractor.body);
 const savedContractor=await patch(app,contractor,'cases','fb-m2',version,{cur:'m2b',d:{m2a:{...fb2,fb_makers:'زیمنس مدل نو'}}});
 assert.equal(savedContractor.statusCode,200,savedContractor.body);

 const start=await patch(app,owner,'cases','fb-new',0,{uid:'co',svc:'fb',cur:'f0'});
 assert.equal(start.statusCode,200,start.body);
 version=(await state(app,owner)).cases.find(c=>c.id==='fb-new').version;
 const choose=await patch(app,owner,'cases','fb-new',version,{cur:'m1a',vis:['f0','m1a']});
 assert.equal(choose.statusCode,200,choose.body);
 version=(await state(app,owner)).cases.find(c=>c.id==='fb-new').version;
 const submitted=await patch(app,owner,'cases','fb-new',version,{cur:'m1b',d:{m1a:fb1}});
 assert.equal(submitted.statusCode,200,submitted.body);
 assert.equal((await state(app,owner)).cases.find(c=>c.id==='fb-new').d.m1a.fb1_18,'فنی');
 assert.equal((await state(app,owner)).cases.find(c=>c.id==='fb-new').d.m1a.fb1_21,undefined);

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(url);
 await page.locator('header [data-a=login]').click();
 await page.fill('#lu','co');
 await page.fill('#lp',password);
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>ME==='co');
 await page.evaluate(()=>go('case',{c:'fb-old'}));
 await page.waitForFunction(()=>currentCase()?.id==='fb-old');
 assert.match(await page.locator('body').innerText(),/زیمنس مدل قدیم/);
 await page.evaluate(()=>go('case',{c:'fb-new'}));
 await page.waitForFunction(()=>currentCase()?.id==='fb-new');
 assert.equal(await page.locator('body').innerText().then(text=>text.includes('سازندگان اصلی خارجی و مدل محصول مرجع')),false);
 await page.evaluate(()=>go('case',{c:'fb-m3'}));
 await page.waitForFunction(()=>currentCase()?.id==='fb-m3');
 assert.equal(await page.locator('.act [data-k=fb_makers]').count(),1);
});

test('P01 changes questionnaire type on the same case before submit',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-p01-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 const owner=await session(app,'co');
 const other=await session(app,'other');
 const start=await patch(app,owner,'cases','fore-1',0,{uid:'co',svc:'fore',cur:'o0'});
 assert.equal(start.statusCode,200,start.body);
 let version=(await state(app,owner)).cases.find(c=>c.id==='fore-1').version;
 assert.equal((await patch(app,owner,'cases','fore-1',version,{cur:'o_epc',vis:['o0','o_epc']})).statusCode,200);
 version=(await state(app,owner)).cases.find(c=>c.id==='fore-1').version;
 const drafted=await patch(app,owner,'cases','fore-1',version,{dr:{o_epc:{epc_q1:'پیش‌نویس EPC'}}});
 assert.equal(drafted.statusCode,200,drafted.body);
 version=(await state(app,owner)).cases.find(c=>c.id==='fore-1').version;
 const stale=await patch(app,owner,'cases','fore-1',version-1,{cur:'o0',vis:['o0','o_epc','o0']});
 assert.equal(stale.statusCode,409);
 const stolen=await patch(app,other,'cases','fore-1',version,{cur:'o0'});
 assert.equal(stolen.statusCode,403);
 const changed=await patch(app,owner,'cases','fore-1',version,{cur:'o0',vis:['o0','o_epc','o0'],dr:{o_epc:{epc_q1:'پیش‌نویس EPC'}}});
 assert.equal(changed.statusCode,200,changed.body);
 const after=(await state(app,owner)).cases.find(c=>c.id==='fore-1');
 assert.equal(after.cur,'o0');
 assert.equal(after.dr.o_epc.epc_q1,'پیش‌نویس EPC');
 assert.equal((await state(app,owner)).cases.filter(c=>c.svc==='fore').length,1);
 const again=await patch(app,owner,'cases','fore-2',0,{uid:'co',svc:'fore',cur:'o0'});
 assert.equal(again.statusCode,409);

 version=after.version;
 assert.equal((await patch(app,owner,'cases','fore-1',version,{cur:'o_prod',vis:[...after.vis,'o_prod']})).statusCode,200);
 version=(await state(app,owner)).cases.find(c=>c.id==='fore-1').version;
 const qFile=await upload(app,owner,'docs.zip','application/zip',zip,'fore-1');
 assert.equal(qFile.statusCode,201,qFile.body);
 const submitted=await patch(app,owner,'cases','fore-1',version,{cur:'o2',d:{o_prod:{prod_d1:[qFile.json().id]}}});
 assert.equal(submitted.statusCode,200,submitted.body);
 version=(await state(app,owner)).cases.find(c=>c.id==='fore-1').version;
 const locked=await patch(app,owner,'cases','fore-1',version,{cur:'o0'});
 assert.equal(locked.statusCode,403);
 assert.equal((await state(app,owner)).cases.find(c=>c.id==='fore-1').cur,'o2');

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close()});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(url);
 await page.locator('header [data-a=login]').click();
 await page.fill('#lu','other');
 await page.fill('#lp',password);
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>ME==='other');
 await page.evaluate(()=>{const c=caseNew('other','fore');go('case',{c:c.id})});
 await page.locator('[data-a=udec][data-i="0"]').click();
 await page.waitForFunction(()=>currentCase()?.cur==='o_epc');
 await page.locator('.act [data-fk=epc_q1] textarea').fill('پیش‌نویس قابل بازگشت');
 await page.locator('[data-a=foreType]').click();
 await page.waitForFunction(()=>currentCase()?.cur==='o0');
 assert.equal(await page.evaluate(()=>currentCase().dr.o_epc.epc_q1),'پیش‌نویس قابل بازگشت');
 await page.locator('[data-a=udec][data-i="0"]').click();
 await page.waitForFunction(()=>currentCase()?.cur==='o_epc');
 assert.equal(await page.locator('.act [data-fk=epc_q1] textarea').inputValue(),'پیش‌نویس قابل بازگشت');
 assert.equal(await page.locator('[data-a=foreType]').count(),1);
});

test('P04 opens a case-linked correction ticket after foresight delivery',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-p04-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 await accounts(app);
 const owner=await session(app,'co');
 const other=await session(app,'other');
 const staff=await session(app,'forestaff');
 const admin=await session(app,'admin');
 const support=await session(app,'support');
 assert.equal((await patch(app,owner,'cases','fore-done',0,{uid:'co',svc:'fore',cur:'o0'})).statusCode,200);
 let version=(await state(app,owner)).cases.find(c=>c.id==='fore-done').version;
 assert.equal((await patch(app,owner,'cases','fore-done',version,{cur:'o_epc',vis:['o0','o_epc']})).statusCode,200);
 version=(await state(app,owner)).cases.find(c=>c.id==='fore-done').version;
 const qFile=await upload(app,owner,'docs.zip','application/zip',zip,'fore-done');
 assert.equal((await patch(app,owner,'cases','fore-done',version,{cur:'o2',d:{o_epc:{epc_q1:'پاسخ',epc_d1:[qFile.json().id]}}})).statusCode,200);
 app.db.prepare('UPDATE cases SET cur=?, data=?, version=version+1 WHERE id=?').run(
  'o4',
  JSON.stringify({...JSON.parse(app.db.prepare('SELECT data FROM cases WHERE id=?').get('fore-done').data), vis:['o0','o_epc','o2','o4']}),
  'fore-done'
 );
 version=app.db.prepare('SELECT version FROM cases WHERE id=?').get('fore-done').version;
 const deliverable=await upload(app,staff,'roadmap.pdf','application/pdf',pdf,'fore-done');
 assert.equal(deliverable.statusCode,201,deliverable.body);
 const fid=deliverable.json().id;
 assert.equal((await patch(app,staff,'cases','fore-done',version,{cur:'xok',d:{o4:{rep_0:fid}}})).statusCode,200);

 const send=(cookie,id)=>app.inject({method:'POST',url:'/api/tickets',payload:{id,kind:'question',title:'اصلاح سند',caseId:'fore-done',text:'لطفاً سند را اصلاح کنید'},headers:{'x-novaco':'1',cookie}});
 assert.equal((await send(other,'chat-stolen')).statusCode,403);
 const ticket=await send(owner,'chat-fix');
 assert.equal(ticket.statusCode,200,ticket.body);
 const companyChat=(await state(app,owner)).chats['chat-fix'];
 assert.equal(companyChat.caseId,'fore-done');
 assert.equal((await state(app,admin)).chats['chat-fix'].caseId,'fore-done');
 assert.equal((await state(app,support)).chats['chat-fix'].caseId,'fore-done');
 assert.equal((await state(app,other)).chats['chat-fix'],undefined);
 const done=(await state(app,owner)).cases.find(c=>c.id==='fore-done');
 assert.equal(done.cur,'xok');
 assert.equal(done.d.o4.rep_0,fid);
 assert.equal((await app.inject({url:'/api/files/'+fid,headers:{cookie:owner}})).statusCode,200);
 assert.equal((await state(app,admin)).chats['chat-fix'].unread,1);
 assert.equal((await state(app,support)).chats['chat-fix'].link.svc,'fore');
});

test('corrected documents reach the expert of the case, in the action area and in the history',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-fix-'));
 const app=await createApp({directory,env:{},jobs:false});
 await accounts(app);
 insertCase(app.db,'fore-fix','fore','co','o1docs',{vis:['o0','o_prod','o2','o2b','o1docs']});
 const owner=await session(app,'co'),staff=await session(app,'forestaff'),wrong=await session(app,'fbstaff');
 const file=await upload(app,owner,'corrected.pdf','application/pdf',pdf,'fore-fix');
 assert.equal(file.statusCode,201,file.body);
 const [files,note]=keys('fo1docs');
 const sent=await patch(app,owner,'cases','fore-fix',1,{cur:'o1docs2',vis:['o0','o_prod','o2','o2b','o1docs','o1docs2'],d:{o1docs:{[files]:[file.json().id],[note]:'صفحه دوم اصلاح شد'}}});
 assert.equal(sent.statusCode,200,sent.body);
 assert.equal((await app.inject({url:'/api/files/'+file.json().id,headers:{cookie:staff}})).statusCode,200);
 assert.notEqual((await app.inject({url:'/api/files/'+file.json().id,headers:{cookie:wrong}})).statusCode,200);

 const url=await safeListen(app);
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(url);
 await page.locator('header [data-a=login]').click();
 await page.fill('#lu','forestaff');
 await page.fill('#lp',password);
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>ME);
 await page.evaluate(()=>go('acase',{c:'fore-fix'}));
 const sheet=page.locator('[data-sent=o1docs]');
 await sheet.waitFor();
 assert.match(await sheet.innerText(),/صفحه دوم اصلاح شد/);
 const [download]=await Promise.all([page.waitForEvent('download'),sheet.locator('a[download]').click()]);
 assert.equal(download.suggestedFilename(),'corrected.pdf');
 assert.equal((await fs.readFile(await download.path())).equals(pdf),true);
 await page.locator('aside details.res').filter({hasText:'موارد ارسال‌شده'}).locator('summary').click();
 assert.equal(await page.locator('aside details.res a[download]').isVisible(),true);
 if(process.env.SHOT)await page.screenshot({path:process.env.SHOT});

 // Every form of every service: what the applicant wrote is on the expert's page, except the sealed sign-in form.
 const hidden=await page.evaluate(()=>{
  const missing=[],keep=canSee;ME='admin';
  for(const [svc,flow] of Object.entries(SV))for(const s of flow.st){
   if(s.a!=='u'||s.k!=='form'||s.f==='txHandoff')continue;
   const fid=s.f==='@call'?'tcq':s.f,values={},marks=[];
   fields(fid).forEach((f,i)=>{if(['pw','h'].includes(f[1]))return;const m='MK'+String.fromCharCode(65+(i/26|0),65+i%26)+'Z';marks.push(m);
    values[fkey(fid,i,f)]=f[1]==='f'?{n:m+'.pdf',url:'#'}:f[1]==='fm'?[{n:m+'.pdf',url:'#'}]:f[1]==='tb'?[[m]]:m});
   const at=flow.st.indexOf(s),next=s.next||flow.st[at+1].id;
   DB.cases=DB.cases.filter(x=>x.id!=='probe');
   DB.cases.push({id:'probe',svc,uid:'co',at:now(),cur:next,vis:[s.id,next],d:{[s.id]:values},log:[],meet:{},xs:{},thread:{},team:[]});
   S.c='probe';const html=V_case(true);
   if(marks.some(m=>!html.includes(m)))missing.push(svc+'.'+s.id);
  }
  return missing;
 });
 assert.deepEqual(hidden,[]);
});
