'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {cleanS2,FORMS,supplementaryDone}=require('../../server/policy');

const password='meetings-onboarding-fixture';
const write=(app,method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const session=async(app,username)=>{
 const response=await write(app,'POST','/api/login',{username,password});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const state=async(app,cookie)=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
const patch=(app,cookie,collection,id,version,data)=>write(app,'PATCH','/api/records',{collection,id,version,data},cookie);
async function upload(app,cookie,name,mime,bytes){
 const boundary='meet-file';
 const payload=Buffer.concat([
  Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),
  bytes,Buffer.from('\r\n--'+boundary+'--\r\n')
 ]);
 return app.inject({method:'POST',url:'/api/files',headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
}
function firstEight(files,extra={}){
 return {
  nat_id:'10101234567',reg_no:'123',eco_code:'411',legal_type:'سهامی خاص',capital:'1000',reg_date:'1400/01/01',
  reg_province:'تهران',reg_city:'تهران',hq_province:'تهران',hq_city:'تهران',address:'نشانی',postal:'1234567890',phone:'02188776655',
  website:'https://example.test',ind_places:[['کارگاه','تهران، جاده مخصوص','','']],settle_type:'مالک',
  ceo:[['مدیر','0012345678','1400/01/01','کارشناسی','09121234567','a@co.ir']],
  board:[['عضو','0012345678','عضو','کارشناسی','09121234567'],['','','','','']],
  rd_staff:[['نیرو','0012345678','برق','کارشناسی','کارشناس','09121234567']],
  eco_reg:'خیر',eco_reg_why:'در دستور جلسه بعد است',tech_need:'خیر',ind4:'خیر',
  fin_y1:files.pdf,fin_y2:files.pdf,
  act_model:['سایر'],
  act_portfolio:[['محصول','مشتری','چرخه','سایت'],['','','','']],
  ...extra
 };
}

test('regs2 keeps the first eight section titles and optional later sections',()=>{
 assert.equal(FORMS.regs2.s.slice(0,8).map(section=>section[0]).join('|'),
  'شناسه و نوع حقوقی شرکت|محل ثبت و دفتر مرکزی|مدیرعامل شرکت|اعضای هیئت مدیره|افراد واحد تحقیق و توسعه|اطلاعات تکمیلی ثبت‌نام|مدارک مالی و پروژه‌ها|مشخصات سازمان و مدل فعالیت');
 const fields=FORMS.regs2.s.flatMap(section=>section[2]);
 assert.equal(fields.some(field=>field[4]==='cbs_wbs'||field[0]==='CBS و WBS پروژه‌ها'),false);
 assert.equal(fields.find(field=>field[4]==='fin_y1')[3],'*');
 assert.equal(fields.find(field=>field[4]==='fin_y2')[3],'*');
 assert.ok(String(fields.find(field=>field[4]==='act_model')[2]).includes('سایر'));
 assert.equal(fields.find(field=>field[4]==='act_portfolio')[2].requiredCells.join(','),'0,1,2,3');
 assert.equal(fields.find(field=>field[4]==='board')[2].requiredCells.join(','),'0,1,2,3,4');
 assert.equal(fields.find(field=>field[4]==='eco_reg_file')[5],'eco_reg=بله');
 assert.ok(fields.some(field=>field[4]==='ind_places'&&!field[3].includes('*')));
 assert.equal(fields.some(field=>field[0]==='شرح محصول و کاربرد'),false);
});

test('subsidiary onboarding accepts the first eight sections and rejects a started incomplete row',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-onboard-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password);
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{}});
 addAccount(app.db,{id:'fresh',username:'fresh',kind:'user',role:'sub',name:'تازه',passwordHash:hash,data:{reg:{name:'تازه'}}});
 addAccount(app.db,{id:'done',username:'done',kind:'user',role:'sub',name:'کامل',passwordHash:hash,data:{
  s2:1,s2x:1,reg:{name:'کامل'},
  s2d:{nat_id:'10101234567',pp_name:'فرایند قدیمی',know_src:[['منبع','سند','مسئول','کاربر','ماهانه']],cbs_wbs:'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}
 }});
 addAccount(app.db,{id:'legacy',username:'legacy',kind:'user',role:'sub',name:'قدیمی',passwordHash:hash,data:{reg:{name:'قدیمی'}}});
 const cookie=await session(app,'fresh');
 const pdf=await upload(app,cookie,'sheet.pdf','application/pdf',Buffer.from('%PDF-1.0\nfinancial'));
 const png=await upload(app,cookie,'bylaw.png','image/png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
 assert.equal(pdf.statusCode,201,pdf.body);
 assert.equal(png.statusCode,201,png.body);
 const files={pdf:pdf.json().id,png:png.json().id};
 let me=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 const incomplete=await patch(app,cookie,'users','fresh',me.version,{s2:1,s2d:firstEight(files,{act_portfolio:[['محصول','','چرخه','سایت']]})});
 assert.equal(incomplete.statusCode,400);
 assert.equal(incomplete.json().error,'incomplete_table_row');
 me=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 const noFin1=firstEight(files); delete noFin1.fin_y1;
 const missingFin1=await patch(app,cookie,'users','fresh',me.version,{s2:1,s2d:noFin1});
 assert.equal(missingFin1.statusCode,400);
 assert.equal(missingFin1.json().error,'missing_file');
 me=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 const noFin2=firstEight(files); delete noFin2.fin_y2;
 const missingFin2=await patch(app,cookie,'users','fresh',me.version,{s2:1,s2d:noFin2});
 assert.equal(missingFin2.statusCode,400);
 assert.equal(missingFin2.json().error,'missing_file');
 me=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 const saved=await patch(app,cookie,'users','fresh',me.version,{s2:1,s2d:firstEight(files,{value_streams:[['ارزش','قابلیت','خروجی','مالک']]})});
 assert.equal(saved.statusCode,200,saved.body);
 assert.equal((await state(app,cookie)).users.find(u=>u.id==='fresh').s2d.cbs_wbs,undefined);
 let user=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 assert.equal(user.s2,1);
 assert.equal(user.s2d.act_model[0],'سایر');
 assert.equal(user.s2d.value_streams[0][0],'ارزش');
 assert.equal(user.s2x,0);
 const start=await patch(app,cookie,'cases','need-fresh',0,{uid:'fresh',svc:'need',cur:'n1'});
 assert.equal(start.statusCode,200,start.body);
 me=user;
 const later=await patch(app,cookie,'users','fresh',me.version,{s2:1,s2d:{...user.s2d,pp_name:'فرایند اصلی',pp_imp:'مهم',pp_vs:'ارزش',pp_cap:'قابلیت'}});
 assert.equal(later.statusCode,200,later.body);
 user=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 assert.equal(user.s2d.nat_id,'10101234567');
 assert.equal(user.s2d.pp_name,'فرایند اصلی');
 assert.equal((await state(app,cookie)).cases.some(c=>c.id==='need-fresh'),true);

 const existing=await session(app,'done');
 const kept=(await state(app,existing)).users.find(u=>u.id==='done');
 assert.equal(kept.s2,1);
 assert.equal(kept.s2d.pp_name,'فرایند قدیمی');
 assert.equal(kept.s2d.cbs_wbs,'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
 const again=await patch(app,existing,'cases','need-done',0,{uid:'done',svc:'need',cur:'n1'});
 assert.equal(again.statusCode,200,again.body);

 const legacy=await session(app,'legacy');
 const legacyPdf=await upload(app,legacy,'legacy.pdf','application/pdf',Buffer.from('%PDF-1.0\nlegacy-financial'));
 const legacyCbs=await upload(app,legacy,'legacy-cbs.pdf','application/pdf',Buffer.from('%PDF-1.0\nlegacy-cbs'));
 assert.equal(legacyPdf.statusCode,201,legacyPdf.body);
 assert.equal(legacyCbs.statusCode,201,legacyCbs.body);
 let legacyUser=(await state(app,legacy)).users.find(u=>u.id==='legacy');
 const firstSave=await patch(app,legacy,'users','legacy',legacyUser.version,{s2:1,s2d:firstEight({pdf:legacyPdf.json().id},{cbs_wbs:legacyCbs.json().id})});
 assert.equal(firstSave.statusCode,200,firstSave.body);
 legacyUser=(await state(app,legacy)).users.find(u=>u.id==='legacy');
 assert.equal(legacyUser.s2d.cbs_wbs,legacyCbs.json().id);
 const revisit=firstEight({pdf:legacyPdf.json().id},{address:'نشانی تازه'});
 assert.equal(Object.hasOwn(revisit,'cbs_wbs'),false);
 const savedAgain=await patch(app,legacy,'users','legacy',legacyUser.version,{s2:1,s2d:revisit});
 assert.equal(savedAgain.statusCode,200,savedAgain.body);
 legacyUser=(await state(app,legacy)).users.find(u=>u.id==='legacy');
 assert.equal(legacyUser.s2d.address,'نشانی تازه');
 assert.equal(legacyUser.s2d.cbs_wbs,legacyCbs.json().id);
 assert.equal((await app.inject({url:'/api/files/'+legacyCbs.json().id,headers:{cookie:legacy}})).statusCode,200);
 const admin=await session(app,'admin');
 const adminUser=(await state(app,admin)).users.find(u=>u.id==='legacy');
 assert.equal(adminUser.s2d.cbs_wbs,legacyCbs.json().id);
 assert.equal((await app.inject({url:'/api/files/'+legacyCbs.json().id,headers:{cookie:admin}})).statusCode,200);
});

test('bylaws evidence is required on yes, hidden on no, and downloadable by the reviewer',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'meet-bylaw-'));
 const app=await createApp({directory,env:{},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash(password);
 addAccount(app.db,{id:'admin',username:'admin',kind:'admin',role:'admin',name:'admin',passwordHash:hash,data:{}});
 addAccount(app.db,{id:'fresh',username:'fresh',kind:'user',role:'sub',name:'تازه',passwordHash:hash,data:{reg:{name:'تازه'}}});
 addAccount(app.db,{id:'other',username:'other',kind:'user',role:'sub',name:'دیگر',passwordHash:hash,data:{s2:1,reg:{name:'دیگر'}}});
 const cookie=await session(app,'fresh');
 const pdf=await upload(app,cookie,'sheet.pdf','application/pdf',Buffer.from('%PDF-1.0\nfinancial'));
 const png=await upload(app,cookie,'bylaw.png','image/png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
 const zip=await upload(app,cookie,'sheet.zip','application/zip',Buffer.from('PK\u0003\u0004minimal'));
 assert.equal(png.statusCode,201,png.body);
 const files={pdf:pdf.json().id,png:png.json().id};
 let me=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 const missing=await patch(app,cookie,'users','fresh',me.version,{s2:1,s2d:firstEight(files,{eco_reg:'بله'})});
 assert.equal(missing.statusCode,400);
 me=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 if(zip.statusCode===201){
  const bad=await patch(app,cookie,'users','fresh',me.version,{s2:1,s2d:firstEight(files,{eco_reg:'بله',eco_reg_file:zip.json().id})});
  assert.equal(bad.statusCode,415);
  me=(await state(app,cookie)).users.find(u=>u.id==='fresh');
 }
 const saved=await patch(app,cookie,'users','fresh',me.version,{s2:1,s2d:firstEight(files,{eco_reg:'بله',eco_reg_file:files.png})});
 assert.equal(saved.statusCode,200,saved.body);
 const admin=await session(app,'admin');
 const download=await app.inject({url:'/api/files/'+files.png,headers:{cookie:admin}});
 assert.equal(download.statusCode,200);
 const stranger=await session(app,'other');
 assert.notEqual((await app.inject({url:'/api/files/'+files.png,headers:{cookie:stranger}})).statusCode,200);
 const db={prepare(){return {get(){return {mime:'application/pdf',owner_id:'sub1'}}}}};
 const hidden=cleanS2(db,{id:'sub1',role:'sub'},firstEight({pdf:'file-11111111-1111-4111-8111-111111111111'},{eco_reg:'خیر',eco_reg_file:'file-22222222-2222-4222-8222-222222222222'}));
 assert.equal(hidden.eco_reg_file,undefined);
 assert.equal(supplementaryDone(hidden),0);
});
