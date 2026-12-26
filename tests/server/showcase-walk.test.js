'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
require('../auto-review');
const {createApp}=require('../../server');
const {passwordHash,addAccount}=require('../../server/auth');

const password='showcase-password-1';

async function fill(page,values){
 for(const [key,value] of Object.entries(values))await page.fill('[data-k='+key+']',value);
}
async function terms(page){
 await page.locator('[data-a=termsopen]').first().click();
 await page.locator('[data-a=termsread]').click();
 await page.check('#terms-accept');
}
async function otp(page){
 await page.waitForSelector('#o1');
 const {codes,answer}=await page.evaluate(()=>({codes:S.demoCodes,answer:String(S.captcha[0]+S.captcha[1])}));
 assert.equal(codes.length,1);
 await page.fill('#o1',codes[0]);
 await page.fill('#oc',answer);
 await page.locator('[data-a=otpok]').click();
}
async function logout(page){
 const visible=page.locator('button.gh[data-a=out], button.nl.out[data-a=out]');
 if(await visible.count() && await visible.first().isVisible()) await visible.first().click();
 else {
  await page.locator('details.account-menu summary').click();
  await page.locator('details.account-menu [data-a=out]').click();
 }
 await page.waitForFunction(()=>!ME);
}
async function login(page,user){
 await page.goto(page.url().split('/').slice(0,3).join('/'));
 await page.locator('[data-a=login]').first().click();
 await page.fill('#lu',user);
 await page.fill('#lp',password);
 await page.locator('[data-a=dologin]').click();
}

test('showcase roles can sign up, approve, start, review and return work',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-showcase-'));
 const app=await createApp({directory:dir,env:{SMS_PROVIDER:'mock',ADMIN_SETUP_TOKEN:'showcase-setup-token-24chars'},jobs:false});
 const hash=await passwordHash(password);
 addAccount(app.db,{id:'admin',kind:'admin',role:'admin',username:'admin',name:'مدیر نواکو',passwordHash:hash});
 addAccount(app.db,{id:'tax-expert',kind:'staff',role:'unit',username:'tax-expert',name:'کارشناس اعتبار',passwordHash:hash,data:{perm:{tax:'expert'}}});
 addAccount(app.db,{id:'need-expert',kind:'staff',role:'unit',username:'need-expert',name:'کارشناس نیازسنجی',passwordHash:hash,data:{perm:{need:'expert'}}});
 addAccount(app.db,{id:'support',kind:'support',role:'support',username:'support',name:'پشتیبان',passwordHash:hash});
 addAccount(app.db,{id:'ready-kb',kind:'user',role:'kb',username:'ready-kb',name:'شرکت آماده',passwordHash:hash,status:'active',data:{s2:1,ast:'ok',prof:{done:1},reg:{name:'شرکت آماده',mob2:'09120000031'},vmob:'09120000031',taxPrep:{branch:'none',commitmentStatus:'accepted',commitmentFile:'seed',profileDone:1,personnel:[['پژوهشگر','کارشناس']],goods:[['کالا','شرح']],equipment:[['تجهیز','شرح']]}}});
 addAccount(app.db,{id:'ready-nkb',kind:'user',role:'nkb',username:'ready-nkb',name:'شرکت غیر آماده',passwordHash:hash,status:'active',data:{s2:1,ast:'ok',reg:{name:'شرکت غیر آماده',mob2:'09120000041'},vmob:'09120000041'}});
 addAccount(app.db,{id:'ready-fac',kind:'user',role:'fac',username:'ready-fac',name:'استاد آماده',passwordHash:hash,status:'active',data:{fst:'ok',prof:{done:1},reg:{name:'استاد آماده',mob:'09120000051'},vmob:'09120000051'}});
 addAccount(app.db,{id:'pending-kb',kind:'user',role:'kb',username:'pending-kb',name:'شرکت در انتظار',passwordHash:hash,status:'pending',data:{s2:1,ast:'wait',s2d:{nat_id:'10101234567'},reg:{name:'شرکت در انتظار',mob2:'09120000061'},vmob:'09120000061'}});
 addAccount(app.db,{id:'pending-fac',kind:'user',role:'fac',username:'pending-fac',name:'استاد در انتظار',passwordHash:hash,status:'pending',data:{fst:'wait',prof:{done:1},reg:{name:'استاد در انتظار',mob:'09120000071'},vmob:'09120000071'}});
 app.db.prepare('INSERT INTO sub_codes(code,name,password_hash) VALUES(?,?,?)').run('8802','شرکت تابعه نمایش',await passwordHash('sub-pass-1'));
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const phone=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(15000);
 phone.setDefaultTimeout(15000);
 const errors=[];
 for(const p of [page,phone])p.on('pageerror',error=>errors.push(error.message));
 await page.goto(url);
 const roles=await page.locator('[data-a=pick]').evaluateAll(nodes=>nodes.map(node=>node.dataset.r));
 assert.deepEqual(roles,['sub','kb','nkb','fac']);
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
 assert.ok(overflow<=1);

 await page.locator('[data-r=kb]').first().click();
 await fill(page,{name:'دانش‌بنیان نمایش',rd_name:'مدیر تحقیق',mob:'09121111001',mail:'rd@example.org',liaison_name:'رابط',liaison_role:'رابط',mob2:'09121111002',liaison_mail:'kb@example.org',user:'kb-show',pw:password});
 await terms(page);
 await page.locator('[data-a=regsend]').click();
 assert.match(await page.locator('.demo-sms').innerText(),/پیامک نمایشی/);
 await otp(page);
 await page.waitForSelector('[data-f=regs2]');
 await logout(page);

 await page.locator('[data-r=nkb]').first().click();
 await fill(page,{name:'غیر دانش‌بنیان نمایش',rd_name:'مدیر تحقیق',mob:'09121111003',mail:'rd2@example.org',liaison_name:'رابط',liaison_role:'رابط',mob2:'09121111004',liaison_mail:'nkb@example.org',user:'nkb-show',pw:password});
 await terms(page);
 await page.locator('[data-a=regsend]').click();
 await otp(page);
 await page.waitForSelector('[data-f=regs2]');
 await logout(page);

 await page.locator('[data-r=fac]').first().click();
 await fill(page,{name:'استاد نمایش',name_en:'Faculty Show',nid:'0012345678',org:'دانشگاه',faculty:'فنی',field:'برق',major:'قدرت',mob:'09121111005',mail:'show@uni.ac.ir',user:'fac-show',pw:password});
 await page.locator('[data-k=pos][value="هیئت علمی"]').check();
 await page.waitForSelector('[data-k=rank]');
 await page.selectOption('[data-k=rank]','استادیار');
 await terms(page);
 await page.locator('[data-a=regsend]').click();
 await otp(page);
 await page.waitForFunction(()=>['dash','wait','prof'].includes(S.v));
 await logout(page);

 await page.locator('[data-r=sub]').first().click();
 await page.fill('#sc','8802');
 await page.fill('#sp','sub-pass-1');
 await page.locator('[data-a=sublogin]').click();
 await page.waitForSelector('[data-k=user]');
 await page.locator('[data-k=sub_kb][value="خیر"]').check();await page.locator('[data-k=sub_act][value="تولیدی"]').check();
 await fill(page,{rd_name:'مدیر تحقیق',mob:'09121111006',mail:'sub@example.org',liaison_name:'رابط',liaison_role:'رابط',mob2:'09121111007',liaison_mail:'sub2@example.org',pw:password});
 await terms(page);
 await page.locator('[data-a=regsend]').click();
 await otp(page);
 await page.waitForFunction(()=>['s2gate','dash','case'].includes(S.v));
 if(await page.evaluate(()=>S.v)==='dash')assert.match(await page.locator('[data-inv-lock]').innerText(),/۸۰ امتیاز/);
 await logout(page);

 await login(page,'ready-kb');
 await page.waitForFunction(()=>S.v==='dash');
 const services=await page.locator('[data-a=start]').evaluateAll(nodes=>nodes.map(node=>node.dataset.s));
 assert.ok(services.includes('tax'));
 assert.ok(services.includes('need'));
 assert.ok(!services.includes('kbp'));
 await page.locator('[data-a=start][data-s=tax]').click();
 await page.waitForFunction(()=>S.v==='taxlist'||S.v==='taxonboard'||S.v==='taxprofile');
 assert.equal(await page.evaluate(()=>S.v),'taxlist');
 await page.locator('header [data-a=dash]').click();
 await page.waitForFunction(()=>S.v==='dash');
 await page.locator('[data-a=start][data-s=need]').click();
 await page.waitForSelector('[data-fk="nd1_0"]');
 await fill(page,{nd1_0:'نیاز خط نمایش',nd1_1:'مسئله نشتی در شیفت شب.',liaison_name:'رابط نمایش',liaison_mob:'09120000032'});
 await page.locator('.fld[data-fk="nd1_2"] [data-part=from]').fill('08:00');
 await page.locator('.fld[data-fk="nd1_2"] [data-part=to]').fill('11:30');
 await page.locator('[data-a=ufrm]').click();
 await page.waitForFunction(()=>currentCase()?.cur==='n2');
 const needId=await page.evaluate(()=>currentCase()?.id);
 assert.ok(needId);
 await logout(page);

 await login(page,'need-expert');
 await page.waitForFunction(()=>S.v==='admin');
 await page.locator('[data-a=acase][data-c="'+needId+'"]').click();
 await page.waitForSelector('.act [data-a=ado]');
 await page.locator('.act [data-a=ado]').click();
 await page.waitForFunction(()=>currentCase()?.cur==='nVisitFirst');
 await logout(page);

 await login(page,'ready-kb');
 await page.waitForFunction(()=>S.v==='dash');
 await page.locator('[data-a=case][data-c="'+needId+'"]').click();
 await page.waitForFunction(()=>currentCase()?.cur==='nVisitFirst');
 assert.match(await page.locator('body').innerText(),/بازدید/);
 await logout(page);

 await login(page,'ready-nkb');
 await page.waitForFunction(()=>S.v==='dash');
 assert.equal(await page.locator('[data-a=start][data-s=call]').count(),0);
 assert.ok(await page.locator('[data-a=start][data-s=kbp]').count());
 await logout(page);

 await login(page,'ready-fac');
 await page.waitForFunction(()=>['dash','calls'].includes(S.v));
 await page.locator('[data-a=calls]').first().click();
 await page.waitForFunction(()=>S.v==='calls');
 await logout(page);

 await login(page,'tax-expert');
 await page.waitForFunction(()=>S.v==='admin');
 assert.equal(await page.locator('#sfname').count(),0);
 await logout(page);

 await login(page,'admin');
 await page.waitForFunction(()=>S.v==='admin');
 await page.locator('[data-a=atab][data-t=q]').click();
 assert.match(await page.locator('body').innerText(),/شرکت در انتظار/);
 assert.match(await page.locator('body').innerText(),/استاد در انتظار/);
 await page.locator('[data-a=uask][data-k=userok][data-u=pending-kb]').click();
 await page.locator('[data-a=userok][data-u=pending-kb]').click();
 await page.waitForFunction(()=>DB.users.find(user=>user.id==='pending-kb')?.ast==='ok');
 await page.locator('[data-a=uask][data-k=userok][data-u=pending-fac]').click();
 await page.locator('[data-a=userok][data-u=pending-fac]').click();
 await page.waitForFunction(()=>DB.users.find(user=>user.id==='pending-fac')?.fst==='ok');
 await page.locator('[data-a=atab][data-t=users]').click();
 assert.match(await page.locator('body').innerText(),/دانش‌بنیان نمایش/);
 await page.locator('[data-a=atab][data-t=staff]').click();
 assert.match(await page.locator('body').innerText(),/کارشناس اعتبار/);
 await logout(page);

 await login(page,'pending-kb');
 await page.waitForFunction(()=>S.v==='dash');
 assert.ok(await page.locator('[data-a=start][data-s=need]').count());
 await logout(page);

 await login(page,'pending-fac');
 await page.waitForFunction(()=>['dash','calls'].includes(S.v));
 await page.locator('[data-a=calls]').first().click();
 await page.waitForFunction(()=>S.v==='calls');
 await logout(page);

 await login(page,'support');
 await page.waitForFunction(()=>S.v==='support');
 await logout(page);

 await phone.goto(url);
 const phoneOverflow=await phone.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
 assert.ok(phoneOverflow<=1);
 await phone.locator('[data-a=login]').first().click();
 await phone.fill('#lu','ready-kb');
 await phone.fill('#lp',password);
 await phone.locator('[data-a=dologin]').click();
 await phone.waitForFunction(()=>S.v==='dash');
 assert.ok(await phone.locator('[data-a=start][data-s=tax]').isVisible());
 assert.deepEqual(errors,[]);
});
