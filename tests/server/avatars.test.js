'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
require('../auto-review');
const {createApp}=require('../../server'),{addAccount,passwordHash}=require('../../server/auth');

const seg=(mark,body)=>{const b=Buffer.alloc(4);b[0]=0xff;b[1]=mark;b.writeUInt16BE(body.length+2,2);return Buffer.concat([b,body])};
// The smallest JPEG shape the server reads: size header, picture data, end marker.
const jpeg=({w=384,h=384,extra=[],tail=Buffer.alloc(0)}={})=>Buffer.concat([Buffer.from([0xff,0xd8]),seg(0xe0,Buffer.from('JFIF\0')),...extra,
 seg(0xc0,Buffer.from([8,h>>8,h&255,w>>8,w&255,1,1,0x11,0])),seg(0xda,Buffer.from([1,1,0,0,63,0])),Buffer.from([1,2,3,0xff,0xd9]),tail]);
const form=(data,name='a.jpg')=>({headers:{'content-type':'multipart/form-data; boundary=v4'},
 payload:Buffer.concat([Buffer.from('--v4\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: image/jpeg\r\n\r\n'),data,Buffer.from('\r\n--v4--\r\n')])});

const boot=async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'avatars-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false}),hash=await passwordHash('face-fixture');
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const add=(id,kind,role,name,data)=>addAccount(app.db,{id,username:id,kind,role,name,passwordHash:hash,data});
 add('admin','admin','admin','نواکو',{});
 const reg=n=>({name:n,mob:'09120000001',mob2:'09120000002'});
 for(const [id,n] of [['co','شرکت یک'],['two','شرکت دو']])add(id,'user','sub',n,{s2:1,ast:'ok',pts:50,plog:[],prof:{done:1},reg:reg(n)});
 add('fac','user','fac','عضو هیئت علمی',{fst:'ok',s2:1,pts:20,plog:[],prof:{},reg:reg('عضو هیئت علمی')});
 add('exp','staff','unit','کارشناس',{perm:{kbp:'expert'}});add('sup','staff','support','پشتیبان',{});add('ceo','staff','ceo','مدیرعامل',{});add('x1','expert','expert','متخصص',{ok:1});
 const send=(method,url,cookie,rest={})=>app.inject({method,url,...rest,headers:{'x-novaco':'1',...(cookie?{cookie}:{}),...rest.headers}});
 const login=async u=>(await send('POST','/api/login','',{payload:{username:u,password:'face-fixture'}})).headers['set-cookie'].split(';')[0];
 const state=async cookie=>(await send('GET','/api/state',cookie)).json().state;
 return {app,send,login,state};
};

test('every kind of account can set, see and remove its own picture',async t=>{
 const {send,login,state}=await boot(t);
 for(const [id,list] of [['co','users'],['fac','users'],['exp','staff'],['sup','staff'],['ceo','staff'],['x1','experts'],['admin','']]){
  const cookie=await login(id),face=s=>list?s[list].find(x=>x.id===id).av:s.adminAv||undefined;
  assert.equal(face(await state(cookie)),undefined,id);
  const saved=await send('POST','/api/avatar',cookie,form(jpeg()));
  assert.equal(saved.statusCode,200,id+saved.body);
  const key=face(await state(cookie));assert.equal(key,saved.json().av,id);
  const read=await send('GET','/api/avatar/'+key,cookie);
  assert.equal(read.statusCode,200);assert.equal(read.headers['content-type'],'image/jpeg');assert.match(read.headers['cache-control'],/private.*immutable/);
  assert.equal((await send('DELETE','/api/avatar',cookie)).statusCode,200);
  assert.equal(face(await state(cookie)),undefined,id);
  assert.equal((await send('GET','/api/avatar/'+key,cookie)).statusCode,404);
 }
});

test('only small JPEG pictures are kept, without metadata, and only for people who may set them',async t=>{
 const {app,send,login,state}=await boot(t),co=await login('co'),two=await login('two'),admin=await login('admin'),exp=await login('exp');
 const gps=Buffer.from('Exif\0\0GPS-PLACE'),note=Buffer.from('MY-COMMENT');
 const saved=await send('POST','/api/avatar',co,form(jpeg({extra:[seg(0xe1,gps),seg(0xfe,note)],tail:Buffer.from('<script>x</script>')})));
 assert.equal(saved.statusCode,200);
 const kept=app.db.prepare("SELECT data FROM avatars WHERE account_id='co'").pluck().get();
 for(const word of ['GPS-PLACE','MY-COMMENT','script'])assert.equal(kept.includes(word),false,word);
 assert.deepEqual(kept,jpeg());
 for(const bad of [Buffer.from('<svg onload=alert(1)>'),Buffer.from('89504e470d0a1a0a','hex'),jpeg({w:5000}),jpeg({h:0}),jpeg().subarray(0,30)])
  assert.equal((await send('POST','/api/avatar',co,form(bad))).statusCode,415);
 assert.equal((await send('POST','/api/avatar',co,form(Buffer.concat([jpeg(),Buffer.alloc(400*1024)])))).statusCode,413);
 assert.equal((await send('POST','/api/avatar','',form(jpeg()))).statusCode,401);
 assert.equal((await send('GET','/api/avatar/'+saved.json().av)).statusCode,401);
 for(const c of [two,exp]){
  assert.equal((await send('POST','/api/avatar?for=co',c,form(jpeg()))).statusCode,403);
  assert.equal((await send('DELETE','/api/avatar?for=co',c)).statusCode,403);
 }
 // Another company never learns the key.
 assert.equal(JSON.stringify(await state(two)).includes(saved.json().av),false);
 // The browser cannot write a key as if it were its own record.
 const version=(await state(co)).users[0].version;
 await send('PATCH','/api/records',co,{payload:{records:[{collection:'users',id:'co',version,data:{av:'f'.repeat(32)}}]}});
 assert.equal((await state(co)).users[0].av,saved.json().av);
 assert.equal((await send('POST','/api/avatar?for=exp',admin,form(jpeg()))).statusCode,200);
 assert.match((await state(exp)).staff.find(x=>x.id==='exp').av,/^[a-f0-9]{32}$/);
 assert.equal((await send('DELETE','/api/avatar?for=co',admin)).statusCode,200);
 assert.equal((await send('POST','/api/avatar?for=nobody',admin,form(jpeg()))).statusCode,404);
 // Removing an account removes its picture.
 app.db.prepare("DELETE FROM sessions WHERE account_id='exp'").run();app.db.prepare("UPDATE audit_log SET account_id=NULL WHERE account_id='exp'").run();
 app.db.prepare("DELETE FROM accounts WHERE id='exp'").run();
 assert.equal(app.db.prepare('SELECT COUNT(*) FROM avatars').pluck().get(),0);
});

test('a new company picks a picture while signing up; the phone bar reaches both edges and its side controls stay joined',{timeout:120000},async t=>{
 const {app}=await boot(t),url=(await app.listen({port:0,host:'127.0.0.1'})).replace('127.0.0.1','localhost');
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 await page.goto(url);
 const wide=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=300;const g=c.getContext('2d');g.fillStyle='#0a7a5a';g.fillRect(0,0,900,300);return c.toDataURL('image/png').split(',')[1]}),'base64');
 await page.locator('[data-r=kb]').first().click();
 await page.setInputFiles('[data-avf]',{name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('x')});
 assert.equal(await page.locator('.avd').count(),0);
 await page.setInputFiles('[data-avf]',{name:'broken.png',mimeType:'image/png',buffer:Buffer.from('x')});
 await page.locator('.toast').filter({hasText:'باز نشد'}).waitFor();
 for(const [k,v] of Object.entries({name:'شرکت تصویر',rd_name:'مدیر تحقیق',mob:'09121110001',mail:'rd@example.org',liaison_name:'رابط',liaison_role:'رابط',mob2:'09121110002',liaison_mail:'l@example.org',user:'face-co',pw:'walk-password-1'}))await page.fill('[data-k='+k+']',v);
 await page.setInputFiles('[data-avf]',{name:'logo.png',mimeType:'image/png',buffer:wide});
 await page.locator('.avd-z input').fill('0');await page.locator('.avd [data-ok]').click();
 await page.locator('.avp img').waitFor();
 assert.equal(await page.inputValue('[data-k=name]'),'شرکت تصویر'); // the form keeps what was typed
 await page.locator('[data-a=termsopen]').first().click();await page.locator('[data-a=termsread]').click();await page.check('#terms-accept');
 await page.locator('[data-a=regsend]').click();await page.waitForSelector('#o1');
 const {code,answer}=await page.evaluate(()=>({code:S.demoCodes[0],answer:String(S.captcha[0]+S.captcha[1])}));
 await page.fill('#o1',code);await page.fill('#oc',answer);await page.locator('[data-a=otpok]').click();
 await page.waitForFunction(()=>document.querySelector('.account-menu summary .av img')?.naturalWidth===384);
 assert.equal(app.db.prepare("SELECT COUNT(*) FROM avatars v JOIN accounts a ON a.id=v.account_id WHERE a.username='face-co'").pluck().get(),1);
 for(const width of [320,390,700]){
  await page.setViewportSize({width,height:780});
  const bar=await page.evaluate(()=>{const r=document.querySelector('header').getBoundingClientRect();return {l:r.left,r:innerWidth-r.right,t:r.top,h:r.height,fits:document.documentElement.scrollWidth<=innerWidth,radius:getComputedStyle(document.querySelector('header')).borderTopLeftRadius}});
  assert.deepEqual(bar,{l:0,r:0,t:0,h:58,fits:true,radius:'0px'},String(width));
 }
 await page.setViewportSize({width:390,height:780});
 await page.locator('.account-menu summary').click();
 for(const a of ['flow','uni','support','account','out'])assert.equal(await page.locator('.account-menu [data-a='+a+']').first().isVisible(),true,a);
 await page.mouse.click(200,740);assert.equal(await page.locator('.account-menu[open]').count(),0);
 await page.evaluate(()=>{go('account');EDGE.pos.merged=true;dkPlace()});await page.waitForTimeout(900);
 const seam=()=>page.evaluate(()=>{const a=document.querySelector('.dk-bar').getBoundingClientRect(),b=document.querySelector('.eb').getBoundingClientRect();return {gap:b.top-a.bottom,w:a.width-b.width,px:EDGE.dock.style.top}});
 for(const height of [780,700,820]){
  await page.setViewportSize({width:390,height});
  const s=await seam();assert.ok(s.gap<=0&&s.gap>-3,JSON.stringify(s));assert.equal(s.w,0);assert.equal(s.px,''); // no script-made position that could arrive late
 }
 await page.setInputFiles('[data-avf]',{name:'logo.png',mimeType:'image/png',buffer:wide});await page.locator('.avd [data-ok]').click();
 await page.locator('.toast').filter({hasText:'تصویر پروفایل ذخیره شد'}).waitFor();
 await page.locator('[data-a=avdel]').click();await page.waitForFunction(()=>!document.querySelector('.av img'));
 assert.deepEqual(errors,[]);
});
