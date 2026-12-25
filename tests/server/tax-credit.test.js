'use strict';
const assert=require('node:assert/strict');
const {test,before,after}=require('node:test');
const fs=require('node:fs/promises');
const fsSync=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const zlib=require('node:zlib');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');
const {decode}=require('../../server/db');

const password='unit-test-password-r4';
const secret='fictional-portal-pass';
const setupToken='test-setup-token-more-than-24-letters';
let dir,app,assetDir;
const cookies={};
const write=(method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
const state=async cookie=>(await app.inject({url:'/api/state',headers:{cookie}})).json().state;
const patch=(cookie,collection,id,version,data)=>write('PATCH','/api/records',{collection,id,version,data},cookie);
const session=async username=>{
 const response=await write('POST','/api/login',{username,password});
 assert.equal(response.statusCode,200,response.body);
 return response.headers['set-cookie'].split(';')[0];
};
const readyPrep=()=>({branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['پژوهشگر','کارشناس']],goods:[['کالا','شرح']],equipment:[['تجهیز','شرح']]});
const cipher=()=>({salt:Buffer.alloc(16,1).toString('base64'),iv:Buffer.alloc(12,2).toString('base64'),value:Buffer.alloc(32,3).toString('base64')});
const pending='در انتظار فهرست رسمی';
const tech='سخت‌افزارهای برق و الکترونیک، تجهیزات پزشکی، لیزر و فوتونیک';
const industry='صنایع الکترونیک و نیمه‌رساناها';
const baseForm=exec=>({
 tx_title:'پروژه آزمون',tx_exec:exec,tx_year:'1405',tx_tech:tech,tx_sub:'الکترونیک',tx_priority:'اولویت آزمون',tx_ind:industry,
 tx_tech_name:'مدیر فنی',tx_tech_phone:'09120000000',tx_ptype:'محصول جدید',
 tx_goal:'تولید محصول جدید یا ارتقاء محصولات موجود',tx_reg_type:'ساخت و تولید نمونه اولیه',
 tx_problem:'مسئله',tx_output:'خروجی',tx_commerc:'تجاری',tx_national:'ملی',tx_tech_acts:'اقدام',tx_challenges:'چالش',
 tx_innov_co:'نوآوری شرکت',tx_innov_ir:'نوآوری کشور'
});
const internalForm=()=>({...baseForm('پروژه داخلی شرکت'),tx_goal:'تولید محصول جدید یا ارتقاء محصولات موجود',tx_reg_type:'ساخت و تولید نمونه اولیه',tx_wbs:[['1','فعالیت','100','خود شرکت','1405/01/01','1405/06/01','3','4','مطالعاتی']],tx_scale:'مطالعاتی',tx_trl_s:'3',tx_start:'1405/01/01',tx_trl_e:'4',tx_end:'1405/06/01',tx_cbs:[['اجاره فضا','اجاره آزمایشگاه','1','1000','0','1000']]});
async function idCard(cookie){
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const response=await upload(cookie,'card.png','image/png',png);
 assert.equal(response.statusCode,201,response.body);
 return response.json().id;
}
async function upload(cookie,name,mime,buffer){
 const boundary='tax-file';
 const payload=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: '+mime+'\r\n\r\n'),buffer,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 return app.inject({method:'POST',url:'/api/files',headers:{'x-novaco':'1',cookie,'content-type':'multipart/form-data; boundary='+boundary},payload});
}
async function schematic(cookie){
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const response=await upload(cookie,'schematic.png','image/png',png);
 assert.equal(response.statusCode,201,response.body);
 return [response.json().id];
}
function buildZip(files){
 const locals=[],cds=[]; let offset=0;
 for(const file of files){
  const data=Buffer.from(file.text), comp=zlib.deflateRawSync(data), name=Buffer.from(file.name), crc=zlib.crc32(data);
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50,0); local.writeUInt16LE(20,4); local.writeUInt16LE(8,8);
  local.writeUInt32LE(crc,14); local.writeUInt32LE(comp.length,18); local.writeUInt32LE(data.length,22); local.writeUInt16LE(name.length,26);
  locals.push(Buffer.concat([local,name,comp]));
  const cd=Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50,0); cd.writeUInt16LE(20,4); cd.writeUInt16LE(20,6); cd.writeUInt16LE(8,10);
  cd.writeUInt32LE(crc,16); cd.writeUInt32LE(comp.length,20); cd.writeUInt32LE(data.length,24); cd.writeUInt16LE(name.length,28); cd.writeUInt32LE(offset,42);
  cds.push(Buffer.concat([cd,name]));
  offset+=locals.at(-1).length;
 }
 const central=Buffer.concat(cds), eocd=Buffer.alloc(22);
 eocd.writeUInt32LE(0x06054b50,0); eocd.writeUInt16LE(files.length,8); eocd.writeUInt16LE(files.length,10);
 eocd.writeUInt32LE(central.length,12); eocd.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,central,eocd]);
}
function workbook(){
 return buildZip([
  {name:'[Content_Types].xml',text:'<?xml version="1.0"?><Types><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>'},
  {name:'xl/workbook.xml',text:'<?xml version="1.0"?><workbook><sheets><sheet name="OutSource"/></sheets></workbook>'},
  {name:'xl/worksheets/sheet1.xml',text:'<?xml version="1.0"?><worksheet><sheetData/></worksheet>'}
 ]);
}
function fixture(id,owner,cur,data){
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id,'tax',owner,cur,JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:[cur],...data}),new Date().toISOString(),new Date().toISOString());
 app.db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run(id,owner);
}

before(async()=>{
 dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-tax-'));
 assetDir=path.join(dir,'tax-assets');
 await fs.mkdir(assetDir);
 await fs.writeFile(path.join(assetDir,'depreciation-table.pdf'),Buffer.from('\x89PNG\r\n\x1a\nsynthetic-table'));
 app=await createApp({directory:dir,env:{ADMIN_SETUP_TOKEN:setupToken,TAX_ASSETS_DIR:assetDir},jobs:false});
 const hash=await passwordHash(password);
 const account=(id,kind,role,data)=>({id,username:id,kind,role,name:id,data,passwordHash:hash,termsAt:new Date().toISOString(),termsVersion:'r3-demo-1'});
 for(const row of [
  account('ready','user','sub',{s2:1,taxPrep:readyPrep()}),
  account('fresh','user','sub',{s2:1}),
  account('rejected','user','sub',{s2:1,taxPrep:{...readyPrep(),commitmentStatus:'rejected',commitmentReason:'ناقص'}}),
  account('partial','user','sub',{s2:1,taxPrep:{branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['یک','سمت']],goods:[],equipment:[['تجهیز','شرح']]}}),
  account('otherco','user','sub',{s2:1,taxPrep:readyPrep()}),
  account('legacy','user','sub',{s2:1}),
  account('known','user','sub',{s2:1,taxPrep:{profileDone:1,personnel:[['یک','سمت']],goods:[['کالا','شرح']],equipment:[['تجهیز','شرح']]}}),
  account('taxstaff','staff','unit',{perm:{tax:'expert'}}),
  account('faculty','user','fac',{fst:'ok'}),
  account('support','support','support',{})
 ]) addAccount(app.db,row);
 for(const user of ['ready','fresh','rejected','partial','otherco','legacy','known','taxstaff','faculty','support']) cookies[user]=await session(user);
 const boot=await write('POST','/api/login',{username:'admin',password,setupToken});
 assert.equal(boot.statusCode,200,boot.body);
 cookies.admin=boot.headers['set-cookie'].split(';')[0];
 fixture('legacy-case','legacy','t14',{d:{t14:{tx_docs:['file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],tx_title:'قدیمی'}}});
 fixture('stage-t6','legacy','t6',{vis:['t2','t6'],d:{t6:{co_name:'پرونده فعال'}}});
 fixture('stage-t15','legacy','t15',{vis:['t14','t15']});
 fixture('known-old','known','t8',{vis:['t2','t6','t6ok','t8']});
 app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)').run('file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','legacy','legacy-case','old-questionnaire.pdf','application/pdf',12,'abc','abc');
 fsSync.writeFileSync(path.join(dir,'files','abc'),Buffer.from('%PDF-1.0\nold'));
});
after(async()=>{if(app)await app.close();if(dir)await fs.rm(dir,{recursive:true,force:true})});

test('new tax projects stay blocked until onboarding and profile are complete',async()=>{
 const create=(cookie,id,uid)=>patch(cookie,'cases',id,0,{svc:'tax',uid,cur:'t14'});
 assert.equal((await create(cookies.fresh,'case-fresh','fresh')).statusCode,403);
 assert.equal((await create(cookies.rejected,'case-rejected','rejected')).statusCode,403);
 assert.equal((await create(cookies.partial,'case-partial','partial')).statusCode,403);
 assert.equal((await create(cookies.ready,'case-other','otherco')).statusCode,403);
 const ok=await create(cookies.ready,'case-ready','ready');
 assert.equal(ok.statusCode,200,ok.body);
 assert.equal((await state(cookies.ready)).cases.find(c=>c.id==='case-ready').cur,'t14');
 const recognized=await create(cookies.known,'case-known','known');
 assert.equal(recognized.statusCode,200,recognized.body);
 assert.equal((await state(cookies.known)).users.find(u=>u.id==='known').taxRecognized,'commitment');
 assert.equal((await state(cookies.known)).cases.find(c=>c.id==='case-known').cur,'t14');
 assert.equal((await state(cookies.known)).cases.find(c=>c.id==='known-old').cur,'t8');
 const legacy=await state(cookies.legacy);
 assert.equal(legacy.cases.find(c=>c.id==='legacy-case').cur,'t14');
 assert.equal(legacy.cases.find(c=>c.id==='stage-t6').cur,'t6');
 assert.equal(legacy.cases.find(c=>c.id==='stage-t15').cur,'t15');
});

test('commitment review, secret handling and role limits stay on the server',async()=>{
 let version=(await state(cookies.fresh)).users.find(u=>u.id==='fresh').version;
 assert.equal((await patch(cookies.fresh,'users','fresh',version,{taxPrep:{profileDone:1,personnel:[['یک','سمت']],goods:[['کالا','شرح']],equipment:[['تجهیز','شرح']]}})).statusCode,403);
 const csv=await upload(cookies.fresh,'notes.csv','text/csv',Buffer.from('a,b'));
 assert.equal(csv.statusCode,201,csv.body);
 assert.equal((await patch(cookies.fresh,'users','fresh',version,{taxPrep:{commitmentFile:csv.json().id}})).statusCode,415);
 const pdf=await upload(cookies.fresh,'letter.pdf','application/pdf',Buffer.from('%PDF-1.0\nletter'));
 assert.equal(pdf.statusCode,201,pdf.body);
 const fileId=pdf.json().id;
 version=(await state(cookies.fresh)).users.find(u=>u.id==='fresh').version;
 const submitted=await patch(cookies.fresh,'users','fresh',version,{taxPrep:{branch:'none',commitmentFile:fileId,commitmentStatus:'accepted',password:secret}});
 assert.equal(submitted.statusCode,200,submitted.body);
 const stored=decode(app.db.prepare("SELECT data FROM accounts WHERE id='fresh'").get().data);
 assert.equal(stored.taxPrep.commitmentStatus,'submitted');
 assert.equal(JSON.stringify(stored).includes(secret),false);
 assert.equal((await write('POST','/api/tax/commitment',{accountId:'fresh',status:'accepted',version:1},cookies.otherco)).statusCode,403);
 const staffView=await state(cookies.taxstaff);
 assert.ok(staffView.users.some(u=>u.id==='fresh'&&u.taxPrep.commitmentStatus==='submitted'));
 version=staffView.users.find(u=>u.id==='fresh').version;
 assert.equal((await write('POST','/api/tax/commitment',{accountId:'fresh',status:'rejected',reason:'مهر ناخوانا',version},cookies.taxstaff)).statusCode,200);
 assert.equal((await state(cookies.fresh)).users.find(u=>u.id==='fresh').taxPrep.commitmentStatus,'rejected');
 version=(await state(cookies.fresh)).users.find(u=>u.id==='fresh').version;
 assert.equal((await patch(cookies.fresh,'users','fresh',version,{taxPrep:{commitmentFile:fileId}})).statusCode,200);
 version=(await state(cookies.taxstaff)).users.find(u=>u.id==='fresh').version;
 assert.equal((await write('POST','/api/tax/commitment',{accountId:'fresh',status:'accepted',version},cookies.taxstaff)).statusCode,200);
 version=(await state(cookies.fresh)).users.find(u=>u.id==='fresh').version;
 const acceptedPrep=(await state(cookies.fresh)).users.find(u=>u.id==='fresh').taxPrep;
 assert.equal((await patch(cookies.fresh,'users','fresh',version,{taxPrep:{...acceptedPrep,profileDone:1,personnel:[['یک','ایرانی','0012345678','مکانیک','دکتری','کارشناس','12']],goods:[['کالا','تجهیزات','نفت','شرح','10']],equipment:[['تجهیز','1','شرح','آزمایشگاه']]}})).statusCode,200);
 assert.equal((await state(cookies.fresh)).users.find(u=>u.id==='fresh').taxPrep.commitmentStatus,'accepted');
 const download=await app.inject({url:'/api/files/'+fileId,headers:{cookie:cookies.taxstaff}});
 assert.equal(download.statusCode,200);
 assert.equal((await app.inject({url:'/api/files/'+fileId,headers:{cookie:cookies.otherco}})).statusCode,403);

 version=(await state(cookies.ready)).users.find(u=>u.id==='ready').version;
 const sealed=await patch(cookies.ready,'users','ready',version,{taxCipher:cipher(),taxPrep:{branch:'has',handoff:1,password:secret}});
 assert.equal(sealed.statusCode,200,sealed.body);
 const own=JSON.stringify(await state(cookies.ready));
 assert.equal(own.includes('taxCipher'),false);
 assert.equal(own.includes(secret),false);
 assert.equal((await write('POST','/api/tax/reveal',{accountId:'ready'},cookies.otherco)).statusCode,403);
 assert.equal((await write('POST','/api/tax/reveal',{accountId:'ready'},cookies.taxstaff)).statusCode,403);
 const revealed=await write('POST','/api/tax/reveal',{accountId:'ready'},cookies.admin);
 assert.equal(revealed.statusCode,200,revealed.body);
 assert.equal(revealed.json().cipher.salt,cipher().salt);
 const after=JSON.stringify(await state(cookies.taxstaff));
 assert.equal(after.includes('taxCipher'),false);
 assert.equal(after.includes(secret),false);
 assert.equal((await state(cookies.ready)).users.find(u=>u.id==='ready').taxPrep.reveals.length,1);
 const audit=app.db.prepare('SELECT action FROM audit_log').all().map(r=>r.action).join(' ');
 assert.equal(audit.includes(secret),false);
 assert.match(audit,/tax\.reveal/);
});

test('project forms accept a real workbook and keep legacy attachments readable',async()=>{
 const renamed=buildZip([{name:'readme.txt',text:'not a workbook'}]);
 assert.equal((await upload(cookies.ready,'sheet.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',renamed)).statusCode,415);
 const book=workbook();
 assert.equal((await upload(cookies.ready,'cut.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',book.subarray(0,40))).statusCode,415);
 assert.equal((await upload(cookies.ready,'sheet.pdf','application/pdf',Buffer.from('%PDF-1.0\nno'))).statusCode,201);
 const uploaded=await upload(cookies.ready,'sheet.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',book);
 assert.equal(uploaded.statusCode,201,uploaded.body);
 const stolen=await upload(cookies.otherco,'other.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',book);
 assert.equal(stolen.statusCode,201,stolen.body);

 fixture('case-internal','ready','t14');
 let version=1;
 const missingSchematic=await patch(cookies.ready,'cases','case-internal',version,{cur:'t16',d:{t14:internalForm()}});
 assert.equal(missingSchematic.json().error,'required_form_field');
 const complete={...internalForm(),tx_imgs:await schematic(cookies.ready),tx_id_card:await idCard(cookies.ready)};
 for(const missing of [{tx_innov_co:''},{tx_innov_ir:''},{tx_cbs:[]},{tx_cbs:[[' ']]},{tx_cbs:[['ماشین‌آلات و تجهیزات آزمایشگاهی','شرح','1','1000','','1000']]}]){
  const response=await patch(cookies.ready,'cases','case-internal',version,{cur:'t16',d:{t14:{...complete,...missing}}});
  assert.equal(response.statusCode,400,response.body);
  assert.equal(response.json().error,'required_form_field');
 }
 const internal=await patch(cookies.ready,'cases','case-internal',version,{cur:'t16',d:{t14:complete}});
 assert.equal(internal.statusCode,200,internal.body);

 fixture('case-out','ready','t14');
 const external={...baseForm('برون‌سپاری شده / مجری بیرونی'),tx_imgs:await schematic(cookies.ready),tx_id_card:await idCard(cookies.ready)};
 const missing=await patch(cookies.ready,'cases','case-out',1,{cur:'t16',d:{t14:{...external,ext_tech_name:'مجری',ext_tech_mob:'09120000000',ext_tech_mail:'tech@example.org',ext_cli_name:'رابط',ext_cli_mob:'09120000001',ext_cli_mail:'cli@example.org',ext_xlsx:stolen.json().id}}});
 assert.equal(missing.statusCode>=400,true);
 const out=await patch(cookies.ready,'cases','case-out',1,{cur:'t16',d:{t14:{...external,ext_tech_name:'مجری',ext_tech_mob:'09120000000',ext_tech_mail:'tech@example.org',ext_cli_name:'رابط',ext_cli_mob:'09120000001',ext_cli_mail:'cli@example.org',ext_xlsx:uploaded.json().id,tx_wbs:[['نباید بماند']]}}});
 assert.equal(out.statusCode,200,out.body);
 const saved=(await state(cookies.ready)).cases.find(c=>c.id==='case-out').d.t14;
 assert.equal(saved.tx_wbs,undefined);
 assert.equal(saved.ext_xlsx,uploaded.json().id);

 fixture('case-legacy-submit','legacy','t14');
 const resumed=await patch(cookies.legacy,'cases','case-legacy-submit',1,{cur:'t16',d:{t14:{...internalForm(),tx_imgs:await schematic(cookies.legacy),tx_id_card:await idCard(cookies.legacy)}}});
 assert.equal(resumed.statusCode,200,resumed.body);
 const old=await app.inject({url:'/api/files/file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',headers:{cookie:cookies.legacy}});
 assert.equal(old.statusCode,200);
 assert.equal((await app.inject({url:'/api/files/file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',headers:{cookie:cookies.taxstaff}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/files/file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',headers:{cookie:cookies.otherco}})).statusCode,403);

 assert.equal((await app.inject({url:'/api/tax/assets'})).statusCode,401);
 const assets=await app.inject({url:'/api/tax/assets',headers:{cookie:cookies.ready}});
 assert.equal(assets.statusCode,200,assets.body);
 const listed=assets.json().items;
 assert.deepEqual(listed.filter(item=>item.name!=='depreciation-table.pdf').map(item=>item.status),['pending','pending','pending','pending','pending','pending']);
 const table=listed.find(item=>item.name==='depreciation-table.pdf');
 assert.equal(table.status,'present');
 const downloaded=await app.inject({url:'/api/tax/assets/depreciation-table.pdf',headers:{cookie:cookies.ready}});
 assert.equal(downloaded.statusCode,200);
 assert.equal(downloaded.rawPayload.toString(),'\x89PNG\r\n\x1a\nsynthetic-table');
 assert.equal(table.sha256,require('node:crypto').createHash('sha256').update(downloaded.rawPayload).digest('hex'));
 assert.equal((await app.inject({url:'/api/tax/assets/trl-guide.pdf',headers:{cookie:cookies.ready}})).statusCode,404);
 assert.notEqual((await app.inject({url:'/api/tax/assets/not-a-listed-file.pdf',headers:{cookie:cookies.ready}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/tax/assets',headers:{cookie:cookies.taxstaff}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/tax/assets/depreciation-table.pdf',headers:{cookie:cookies.taxstaff}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/tax/assets',headers:{cookie:cookies.admin}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/tax/assets',headers:{cookie:cookies.faculty}})).statusCode,403);
 assert.equal((await app.inject({url:'/api/tax/assets/depreciation-table.pdf',headers:{cookie:cookies.faculty}})).statusCode,403);
 assert.equal((await app.inject({url:'/api/tax/assets',headers:{cookie:cookies.support}})).statusCode,403);
 assert.equal((await app.inject({url:'/api/tax/assets/depreciation-table.pdf',headers:{cookie:cookies.support}})).statusCode,403);
 const source=path.join('C:\\Users\\Alireza\\Downloads','جدول نرخ استهلاک تجهیزات.png');
 if(fsSync.existsSync(source))assert.equal(require('node:crypto').createHash('sha256').update(fsSync.readFileSync(source)).digest('hex'),'3103cb28aee059f068d2c41a7cb32d881471718f221d7d8b5c25d81ea013aab8');
 assert.equal((await patch(cookies.ready,'cases','case-bad-option',0,{svc:'tax',uid:'ready',cur:'t14'})).statusCode,200);
 fixture('case-option','ready','t14');
 const bad=await patch(cookies.ready,'cases','case-option',1,{cur:'t16',d:{t14:{...internalForm(),tx_tech:'فناوری ساختگی'}}});
 assert.equal(bad.statusCode,400);
 const orphan=await patch(cookies.ready,'cases','case-option',1,{cur:'t16',d:{t14:{...internalForm(),tx_tech:'',tx_sub:'الکترونیک'}}});
 assert.equal(orphan.statusCode,400);
 const still=await state(cookies.legacy);
 assert.equal(still.cases.find(c=>c.id==='stage-t6').cur,'t6');
 assert.equal(still.cases.find(c=>c.id==='stage-t15').cur,'t15');
 assert.equal(still.cases.find(c=>c.id==='legacy-case').d.t14.tx_title,'قدیمی');
});

test('a returned tax form resubmits unchanged answers and keeps an invalid draft',async()=>{
 fixture('case-resubmit','ready','t14');
 const sent=await patch(cookies.ready,'cases','case-resubmit',1,{cur:'t16',d:{t14:{...internalForm(),tx_imgs:await schematic(cookies.ready),tx_id_card:await idCard(cookies.ready)}}});
 assert.equal(sent.statusCode,200,sent.body);
 const back=await patch(cookies.taxstaff,'cases','case-resubmit',2,{cur:'t14'});
 assert.equal(back.statusCode,200,back.body);
 const unchanged=await patch(cookies.ready,'cases','case-resubmit',3,{cur:'t16'});
 assert.equal(unchanged.statusCode,200,unchanged.body);
 let row=(await state(cookies.taxstaff)).cases.find(c=>c.id==='case-resubmit');
 assert.equal(row.cur,'t16');
 assert.equal(row.d.t14.tx_title,'پروژه آزمون');
 const returned=await patch(cookies.taxstaff,'cases','case-resubmit',row.version,{cur:'t14'});
 assert.equal(returned.statusCode,200,returned.body);
 row=(await state(cookies.ready)).cases.find(c=>c.id==='case-resubmit');
 const edited=await patch(cookies.ready,'cases','case-resubmit',row.version,{cur:'t16',d:{t14:{...row.d.t14,tx_title:'پروژه اصلاح‌شده'}}});
 assert.equal(edited.statusCode,200,edited.body);
 row=(await state(cookies.taxstaff)).cases.find(c=>c.id==='case-resubmit');
 assert.equal(row.cur,'t16');
 assert.equal(row.d.t14.tx_title,'پروژه اصلاح‌شده');
 const again=await patch(cookies.taxstaff,'cases','case-resubmit',row.version,{cur:'t14'});
 assert.equal(again.statusCode,200,again.body);
 row=(await state(cookies.ready)).cases.find(c=>c.id==='case-resubmit');
 const invalid=await patch(cookies.ready,'cases','case-resubmit',row.version,{cur:'t16',d:{t14:{...row.d.t14,tx_title:''}},dr:{t14:{tx_title:''}}});
 assert.equal(invalid.statusCode,400);
 assert.equal(invalid.json().error,'required_form_field');
 const after=(await state(cookies.ready)).cases.find(c=>c.id==='case-resubmit');
 assert.equal(after.cur,'t14');
 assert.equal(after.d.t14.tx_title,'پروژه اصلاح‌شده');
 assert.notEqual(after.dr&&after.dr.t14&&after.dr.t14.tx_title,'');
});

test('a returned legacy commitment resubmits and another case cannot reuse its file',async()=>{
 fixture('commit-a','ready','t6');
 fixture('commit-b','ready','t6');
 const fileA=(await upload(cookies.ready,'a.pdf','application/pdf',Buffer.from('%PDF-1.0\na'))).json().id;
 const fileB=(await upload(cookies.ready,'b.pdf','application/pdf',Buffer.from('%PDF-1.0\nb'))).json().id;
 const form=file=>({co_name:'ready',nat_id:'10101234567',ceo_name:'مدیر',ceo_nid:'0012345678',tx7_4:'1',tx7_5:file});
 const version=async id=>(await state(cookies.ready)).cases.find(c=>c.id===id).version;
 assert.equal((await patch(cookies.ready,'cases','commit-a',await version('commit-a'),{cur:'t6b',d:{t6:{...form(fileA),co_name:'شرکت دیگر'}}})).json().error,'identity_locked');
 assert.equal((await patch(cookies.ready,'cases','commit-a',await version('commit-a'),{cur:'t6b',d:{t6:form(fileA)}})).statusCode,200);
 assert.equal((await patch(cookies.taxstaff,'cases','commit-a',await version('commit-a'),{cur:'t6rej'})).statusCode,200);
 assert.equal((await patch(cookies.taxstaff,'cases','commit-a',await version('commit-a'),{cur:'t6',d:{t6rej:{tx7_rej_reason:'مهر ناخوانا'}}})).statusCode,200);
 assert.equal((await state(cookies.ready)).cases.find(c=>c.id==='commit-a').cur,'t6');
 const retry=await patch(cookies.ready,'cases','commit-a',await version('commit-a'),{cur:'t6b',d:{t6:form(fileA)}});
 assert.equal(retry.statusCode,200,retry.body);
 assert.equal((await state(cookies.taxstaff)).cases.find(c=>c.id==='commit-a').cur,'t6b');
 const reused=await patch(cookies.ready,'cases','commit-b',await version('commit-b'),{cur:'t6b',d:{t6:form(fileA)}});
 assert.equal(reused.statusCode,403);
 assert.equal(reused.json().error,'forbidden');
 assert.equal((await state(cookies.ready)).cases.find(c=>c.id==='commit-b').cur,'t6');
 const own=await patch(cookies.ready,'cases','commit-b',await version('commit-b'),{cur:'t6b',d:{t6:form(fileB)}});
 assert.equal(own.statusCode,200,own.body);
 assert.equal((await state(cookies.ready)).cases.find(c=>c.id==='commit-b').cur,'t6b');
});
