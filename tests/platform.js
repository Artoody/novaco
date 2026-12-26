
const assert = require('node:assert/strict');

module.exports = async function runPlatform(browser, url, res, errors) {
 const context = await browser.newContext({viewport:{width:1280,height:900}, acceptDownloads:true});
 const page = await context.newPage();
 const peer = await context.newPage();
 const passed = {};
 const observe = p=>p.on('pageerror', e=>errors.push('Round 3: '+e.message));
 observe(page);
 observe(peer);
 const click = (p, action, attrs='') => p.locator('[data-a='+action+']'+attrs).first().click();
 const nav = (p, action) => p.locator('header [data-a='+action+']').first().click();
 const view = (p, v) => p.waitForFunction(v=>S.v===v,v);
 const menu = async (p, action) => {
  await p.locator('.account-menu summary').click();
  await p.locator('.account-menu [data-a='+action+']').click();
 };
 const login = async (p,user,password='demo1234') => {
  await nav(p,'login');
  await p.fill('#lu',user);
  await p.fill('#lp',password);
  await click(p,'dologin');
 };
 const accept = async p => {
  await click(p,'termsopen');
  const text=await p.locator('#terms-dialog').innerText();
  if(await p.evaluate(()=>S.v==='reg')){
   assert.match(text,/محرمانه.*پروژه‌ها/s);
   assert.match(text,/Non-Circumvention/);
   assert.equal(text.includes('اولویت‌بندی سرمایه‌گذاری'),await p.evaluate(()=>S.role!=='fac'));
  }else assert.match(text,/محرمانگی.*فراخوان‌ها.*پروژه‌ها/);
  await click(p,'termsread');
  await p.check('#terms-accept');
 };
 const overflow = async p => assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const readZip = async dl => {
  const blocks = [];
  for await (const chunk of await dl.createReadStream()) blocks.push(chunk);
  const buffer = Buffer.concat(blocks);
  const entries = new Map();
  let endOfData = 0;
  while (buffer.readUInt32LE(endOfData)===0x04034b50) {
   const i=endOfData;
   assert.equal(buffer.readUInt16LE(i+6),0x800);
   assert.equal(buffer.readUInt16LE(i+8),0);
   const length=buffer.readUInt32LE(i+18);
   const nameLength=buffer.readUInt16LE(i+26);
   const start=i+30+nameLength+buffer.readUInt16LE(i+28);
   const content=buffer.subarray(start,start+length);
   let crc=0xffffffff;
   for (const byte of content) {
    crc^=byte;
    for(let bit=0;bit<8;bit++)crc=(crc>>>1)^(crc&1?0xedb88320:0);
   }
   assert.equal((crc^0xffffffff)>>>0,buffer.readUInt32LE(i+14));
   entries.set(buffer.toString('utf8',i+30,i+30+nameLength),content);
   endOfData=start+length;
  }
  let central=endOfData;
  for(const entry of entries.keys()){
   assert.equal(buffer.readUInt32LE(central),0x02014b50);
   assert.equal(buffer.readUInt16LE(central+8),0x800);
   const nameLength=buffer.readUInt16LE(central+28);
   assert.equal(buffer.toString('utf8',central+46,central+46+nameLength),entry);
   assert.equal(buffer.readUInt32LE(buffer.readUInt32LE(central+42)),0x04034b50);
   central+=46+nameLength;
  }
  assert.equal(buffer.readUInt32LE(central),0x06054b50);
  assert.equal(buffer.readUInt16LE(central+10),entries.size);
  assert.equal(buffer.readUInt32LE(central+16),endOfData);
  assert.equal(central+22,buffer.length);
  return entries;
 };
 try {
  await page.goto(url);
  await page.evaluate(()=>{
   DB.users.push(
    {id:'r3-sub',name:'شرکت آزمون',role:'sub',user:'r3-sub',pw:'demo1234',s2:1,pts:20,prof:{done:1},repo:{}},
    {id:'r3-sub2',name:'شرکت دوم',role:'sub',user:'r3-sub2',pw:'demo1234',s2:1,pts:20,prof:{done:1},repo:{}}
   );
   DB.staff.push({id:'r3-agent',name:'مریم کارشناس',user:'r3-agent',pw:'demo1234',kind:'unit',perm:{need:'expert'}});
   save();
  });
  await peer.goto(url);
  await peer.evaluate(()=>{setMe('admin');go('admin')});
  await login(page,'r3-sub');
  await view(page,'dash');
  await overflow(page);
  await click(page,'start','[data-s=need]');
  const id = await page.evaluate(()=>S.c);
  await page.locator('.act .fld [data-k]').first().fill('عنوان بدون ذخیره');
  await page.evaluate(()=>{
   addEventListener('storage',e=>e.stopImmediatePropagation(),{capture:true,once:true});
  });
  await peer.evaluate(()=>{
   notify('r3-sub','پیام آزمون','به‌روزرسانی تب دیگر');
   save();
  });
  await page.getByText('به‌روزرسانی شد',{exact:true}).first().waitFor();
  assert.equal(await page.locator('.act .fld [data-k]').first().inputValue(),'عنوان بدون ذخیره');
  await page.waitForTimeout(700); // the demo build keeps both tabs in localStorage; let this tab's autosave settle first
  await peer.evaluate(()=>{notify('r3-sub','رویداد ذخیره','همگام‌سازی');save()});
  await page.waitForFunction(()=>inboxItems().some(m=>m.title==='رویداد ذخیره'));
  // Simulate a storage notification missed by this tab and wait for the polling fallback.
  await page.evaluate(()=>{
   const data=JSON.parse(localStorage.getItem('np-db'));
   data.inbox['r3-sub'].push({id:'poll-test',title:'آزمون دوره‌ای',text:'بدون رویداد',read:false});
   localStorage.setItem('np-db',JSON.stringify(data));
  });
  await page.waitForFunction(()=>inboxItems().some(m=>m.id==='poll-test'));
  passed.A2='ok';

  await nav(page,'inbox');
  await view(page,'inbox');
  assert.equal(await page.locator('.route-back [data-a=routeback]').count(),1); // R4: one floating back button on the screen edge
  await page.goBack();
  await view(page,'case');
  await page.goForward();
  await view(page,'inbox');
  await click(page,'routeback');
  await view(page,'case');
  await page.goForward();
  await view(page,'inbox');
  await page.reload();
  await view(page,'inbox');
  await page.goBack();
  await view(page,'case');
  await page.goForward();
  await view(page,'inbox');
  passed.A3='ok';

  const item=page.locator('article').filter({hasText:'پیام آزمون'});
  await item.locator('[data-a=readmsg]').click();
  await page.waitForFunction(()=>inboxItems().find(n=>n.title==='پیام آزمون')?.read===true);
  await item.locator('[data-a=readmsg]').click();
  assert.equal(await page.evaluate(()=>inboxItems().find(n=>n.title==='پیام آزمون').read),false);
  assert.equal(await page.evaluate(()=>DB.inbox['r3-sub2']?.some(n=>n.title==='پیام آزمون')||false),false);
  passed.A1='ok';

  await peer.evaluate(cid=>{
   const c=DB.cases.find(c=>c.id===cid);
   const step=stepOf(c);
   c.d[step.id]={nd1_0:'آزمون'};
   adv(c,null,'شرکت آزمون','فرم ارسال شد');
   setMe('s:r3-agent');
   go('acase',{c:cid});
  },id);
  await page.waitForFunction(cid=>DB.cases.find(c=>c.id===cid).log.length===1,id);
  await page.goBack();
  await view(page,'case');
  assert.match(await page.locator('.tl').allTextContents().then(x=>x.join(' ')),/شرکت آزمون|مریم کارشناس/);
  assert.match(await peer.locator('.who.n').first().innerText(),/نواکو — مریم کارشناس/);
  await peer.evaluate(cid=>{
   const c=DB.cases.find(c=>c.id===cid);
   adv(c,'xok',novacoName(),'پذیرش نهایی');
   render();
  },id);
  await page.waitForFunction(()=>inboxItems().some(m=>m.text.includes('پذیرش نهایی')));
  passed.A4='ok';

  await menu(page,'rank');
  assert.match(await page.locator(':is(.rk-pod,.platform-list) li').first().innerText(),/شرکت آزمون[\s\S]*۲۰ امتیاز/);
  await peer.evaluate(()=>{
   const c=caseNew('r3-sub2','need');
   c.d.n1={nd1_0:'درخواست'};
   adv(c,'xok','مریم','پایان');
  });
  await page.waitForFunction(()=>[...document.querySelectorAll(':is(.rk-pod,.platform-list) li')].some(row=>row.textContent.includes('شرکت دوم') && row.textContent.includes('۲۰ امتیاز')));
  await page.setViewportSize({width:390,height:800});
  await overflow(page);
  await page.setViewportSize({width:1280,height:900});
  passed.A5='ok';

  await menu(page,'requests');
  const request = page.locator('article').filter({hasText:'نیازسنجی'}).first();
  assert.match(await request.innerText(),/پایان‌یافته/);
  await request.locator('[data-a=case]').click();
  await view(page,'case');
  passed.A9='ok';

  await menu(page,'accountedit');
  await page.fill('#edit-co_name','شرکت آزمون به‌روز');
  await page.fill('#edit-address','نشانی تازه');
  // Companies registered before these questions existed answer them with the next change.
  await page.check('[data-fk=sub_kb] input[value="خیر"]');
  await page.check('[data-fk=sub_act] input[value="تولیدی"]');
  await click(page,'accountsave');
  await view(page,'account');
  assert.match(await page.locator('main').innerText(),/نشانی تازه/);
  await menu(page,'password');
  await page.fill('#pw-current','demo1234');
  await page.fill('#pw-new','changed1234');
  await page.fill('#pw-confirm','changed1234');
  await click(page,'passwordsave');
  await menu(page,'out');
  await login(page,'r3-sub','changed1234');
  await view(page,'dash');

  await peer.evaluate(()=>{setMe('admin');go('admin',{t:'staff'})});
  await peer.fill('#sfname','پشتیبان آزمون');
  await peer.fill('#sfuser','r3-help');
  await peer.fill('#sfpw','demo1234');
  await peer.selectOption('#sfkind','support');
  await click(peer,'staffadd');
  await click(peer,'atab','[data-t=users]');
  await click(peer,'credentials','[data-u=r3-sub]');
  assert.match(await peer.locator('main').innerText(),/changed1234/);
  await peer.fill('#reset-password','reset1234');
  await click(peer,'credentialreset');
  await menu(page,'out');
  await login(page,'r3-sub','reset1234');
  await view(page,'dash');
  passed.A8='ok';

  await nav(page,'support');
  await click(page,'tknew');
  await page.locator('.tk-kind label',{hasText:'سؤال دارم'}).click();
  await page.fill('#tk-title','نیازسنجی');
  await page.fill('#tk-text','پیگیری نیازسنجی');
  await click(page,'tkcreate');
  await page.waitForSelector('.tk-t');
  await menu(peer,'out');
  await login(peer,'r3-help');
  await view(peer,'support');
  assert.equal(await peer.locator('[data-a=atab]').count(),0);
  await peer.locator('.tk-r').first().click();
  assert.match(await peer.locator('.tk-t').innerText(),/پیگیری نیازسنجی/);
  await peer.fill('#support-message','پاسخ پشتیبان');
  await peer.click('.tk-send');
  await page.locator('.tk-t').getByText('پاسخ پشتیبان',{exact:false}).first().waitFor();
  await page.setViewportSize({width:390,height:800});
  await overflow(page);
  await page.setViewportSize({width:1280,height:900});
  passed.A7='ok';

  await menu(page,'out');
  await click(page,'pick','[data-r=kb]');
  await click(page,'fill');
  await page.fill('[data-k=user]','r3-registered');
  await click(page,'regsend');
  await view(page,'reg');
  assert.equal(await page.locator('#terms-accept').isDisabled(),true);
  await accept(page);
  await click(page,'regsend');
  await view(page,'otp');
  for(const key of ['o1','o2','o3','o4'])if(await page.locator('#'+key).count())await page.fill('#'+key,'1234');
  await page.fill('#oc',await page.locator('.cap').innerText());
  await click(page,'otpok');
  await view(page,'s2gate');
  assert.ok(await page.evaluate(()=>Number.isFinite(Date.parse(U().terms.acceptedAt))));
  assert.equal(await page.locator('#terms-accept').count(),0);
  passed.A6='ok';

  await peer.evaluate(()=>{setMe('admin');go('admin')});
  await peer.waitForFunction(()=>DB.sms.some(s=>s.title==='ثبت‌نام'));
  // G16: one score SMS per subsidiary per Jalali month (default), or per quarter when Novaco chooses it.
  const periodic=await peer.evaluate(()=>{
   const before=DB.sms.length;
   logPeriodicScores(new Date(2032,0,5));logPeriodicScores(new Date(2032,0,12));
   const monthly=DB.sms.filter(s=>s.id.startsWith('score-1410-10-')).map(s=>s.id).sort();
   smsCfg().period='quarterly';
   logPeriodicScores(new Date(2032,0,5));logPeriodicScores(new Date(2032,1,5));
   const quarterly=DB.sms.filter(s=>s.id.startsWith('score-1410-Q4-')).length;
   smsCfg().period='off';const off=logPeriodicScores(new Date(2032,5,5));
   smsCfg().period='monthly';save();
   return {monthly,quarterly,off,text:DB.sms.find(s=>s.id==='score-1410-10-r3-sub').text};
  });
  assert.deepEqual(periodic.monthly,['score-1410-10-r3-sub','score-1410-10-r3-sub2']);
  assert.equal(periodic.quarterly,2);
  assert.equal(periodic.off,0);
  assert.match(periodic.text,/امتیاز شرکت شما.*رتبه/);
  await click(peer,'atab','[data-t=sms]');
  assert.match(await peer.locator('main').innerText(),/کد تأیید ثبت‌نام/);
  assert.match(await peer.locator('main').innerText(),/پذیرش نهایی/);
  assert.match(await peer.locator('main').innerText(),/گزارش ماهانه امتیاز و رتبه/);
  assert.match(await peer.locator('main').innerText(),/تنظیمات پیامک/);
  passed.A10='ok';

  const companies=await peer.evaluate(()=>{
   const users=[];
   for(let i=0;i<4;i++){
    const u={id:'r3-call-'+i,name:'شرکت فراخوان '+fa(i+1),role:'kb',user:'r3-call-'+i,
     pw:'demo1234',s2:1,ast:'ok',pts:20,prof:{done:1},repo:{},reg:{pw:'demo1234'}};
    DB.users.push(u);
    users.push(u.id);
   }
   save();
   return users;
  });
  const submitted=[];
  for(const [i,user] of companies.entries()){
   await page.waitForFunction(uid=>DB.users.some(u=>u.id===uid),user);
   await page.evaluate(uid=>{setMe(uid);go('calls')},user);
   await click(page,'apply','[data-c=cl1]');
   if(i===3)continue;
   await click(page,'fill');
   await click(page,'ufrm');
   await page.locator('.act .frm[data-f=prop]').waitFor();
   const file=page.locator('.act input[type=file]');
   await file.setInputFiles({name:'پروپوزال '+i+'.txt',mimeType:'text/plain',buffer:Buffer.from([97,0,98])});
   await page.waitForFunction(()=>!!document.querySelector('.act input[type=file]')?.dataset.bid);
   await click(page,'ufrm');
   const cid=await page.evaluate(()=>S.c);
   await page.waitForFunction(id=>DB.cases.find(c=>c.id===id).cur==='c9',cid);
   submitted.push(cid);
  }
  await peer.waitForFunction(ids=>ids.every(id=>DB.cases.find(c=>c.id===id)?.cur==='c9'),submitted);
  for(const [i,cid] of submitted.slice(1).entries()){
   await peer.evaluate(id=>go('acase',{c:id}),cid);
   await click(peer,'ado');
   await click(peer,'adec','[data-i="'+(i===0?2:3)+'"]');
   if(i===1)await click(peer,'ado');
  }
  await peer.evaluate(()=>go('admin',{t:'q'}));
  await click(peer,'qtab','[data-s=call]');
  assert.deepEqual(await peer.locator('[data-a=acase]').evaluateAll(rows=>rows.map(r=>r.dataset.c)).then(a=>a.sort()),submitted.slice().sort());
  await click(peer,'acase','[data-c="'+submitted[0]+'"]');
  assert.ok((await peer.locator('a[download]').allTextContents()).some(label=>label.includes('پروپوزال')));
  await click(peer,'routeback');
  await view(peer,'admin');
  await click(peer,'atab','[data-t=calls]');
  const downloaded=peer.waitForEvent('download');
  await click(peer,'callzip','[data-i=cl1]');
  const entries=await readZip(await downloaded);
  assert.equal([...entries.keys()].filter(name=>name.endsWith('/مشخصات.txt')).length,3);
  for(const cid of submitted){
   assert.match(entries.get(cid+'/مشخصات.txt').toString('utf8'),/شرکت فراخوان/);
   assert.doesNotMatch(entries.get(cid+'/مشخصات.txt').toString('utf8'),/reset1234|demo1234/);
   assert.ok([...entries].some(([name,data])=>name.startsWith(cid+'/')&&name.includes('پروپوزال')&&data.equals(Buffer.from([97,0,98]))));
  }
  for(const width of [390,1280]){
   await peer.setViewportSize({width,height:800});await overflow(peer);
  }
  passed.A11='ok';
  const contracts=await peer.evaluate(()=>{
   notify('r3-sub','قرارداد تابع','آزمون','c-test','accept');
   notify('r3-sub','بدون پیامک','آزمون','c-quiet');
   const blob=zipFiles([{name:'داده.txt',data:new Uint8Array([0,2,255])}]);
   return {
    notice:DB.inbox['r3-sub'].find(x=>x.caseId==='c-test')?.read===false,
    sms:DB.sms.some(x=>x.caseId==='c-test')&&!DB.sms.some(x=>x.caseId==='c-quiet')&&DB.inbox['r3-sub'].some(x=>x.caseId==='c-quiet'), zip:blob.type==='application/zip' && blob.size>3
   };
  });
  assert.deepEqual(contracts,{notice:true,sms:true,zip:true});
  passed.A12='ok';
  res.platform=passed;
 } finally {
  await context.close();
 }
};
