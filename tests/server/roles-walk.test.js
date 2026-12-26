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

async function fill(page,values){
 for(const [key,value] of Object.entries(values))await page.fill('[data-k='+key+']',value);
}
async function acceptTerms(page){
 await page.locator('[data-a=termsopen]').first().click();
 await page.locator('[data-a=termsread]').click();
 await page.check('#terms-accept');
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
async function finishOtp(page){
 await page.waitForSelector('#o1');
 const {codes,answer}=await page.evaluate(()=>({codes:S.demoCodes,answer:String(S.captcha[0]+S.captcha[1])}));
 assert.equal(codes.length,1);
 await page.fill('#o1',codes[0]);
 await page.fill('#oc',answer);
 await page.locator('[data-a=otpok]').click();
}

test('signup for each role, then main admin and tax expert can open their desks',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-roles-'));
 const app=await createApp({directory:dir,env:{SMS_PROVIDER:'mock',ADMIN_SETUP_TOKEN:'setup-token-more-than-24-chars'},jobs:false});
 const hash=await passwordHash('staff-password-1');
 addAccount(app.db,{id:'admin',kind:'admin',role:'admin',username:'admin',name:'نواکو',passwordHash:hash});
 addAccount(app.db,{id:'tax-expert',kind:'staff',role:'unit',username:'tax-expert',name:'کارشناس اعتبار',passwordHash:hash,data:{perm:{tax:'expert'}}});
 app.db.prepare('INSERT INTO sub_codes(code,name,password_hash,need_fore,need_inv) VALUES(?,?,?,?,?)').run('8801','شرکت تابعه آزمون',await passwordHash('sub-pass-1'),0,0);
 const url=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const page=await browser.newPage({viewport:{width:1280,height:850}});
 page.setDefaultTimeout(12000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const open=async()=>{await page.goto(url);await page.waitForSelector('[data-a=pick], [data-a=login]')};

 await open();
 await page.locator('[data-r=kb]').first().click();
 await fill(page,{name:'دانش بنیان آزمون',rd_name:'مدیر تحقیق',mob:'09121110001',mail:'rd-kb@example.org',liaison_name:'رابط دانش',liaison_role:'رابط',mob2:'09121110002',liaison_mail:'kb@example.org',user:'kb-walk',pw:'walk-password-1'});
 await acceptTerms(page);
 await page.locator('[data-a=regsend]').click();
 await page.locator('.demo-sms').waitFor();
 assert.match(await page.locator('.demo-sms').innerText(),/پیامک نمایشی/);
 assert.doesNotMatch(await page.locator('.demo-sms').innerText(),/ایمیل/);
 await finishOtp(page);
 await page.waitForSelector('[data-f=regs2]');

 await logout(page);
 await open();
 await page.locator('[data-r=nkb]').first().click();
 await fill(page,{name:'غیر دانش بنیان آزمون',rd_name:'مدیر تحقیق',mob:'09121110003',mail:'rd-nkb@example.org',liaison_name:'رابط غیر',liaison_role:'رابط',mob2:'09121110004',liaison_mail:'nkb@example.org',user:'nkb-walk',pw:'walk-password-1'});
 await acceptTerms(page);
 await page.locator('[data-a=regsend]').click();
 await finishOtp(page);
 await page.waitForSelector('[data-f=regs2]');

 await logout(page);
 await open();
 await page.locator('[data-r=fac]').first().click();
 await fill(page,{name:'استاد آزمون',name_en:'Faculty Walk',nid:'0012345678',org:'دانشگاه آزمون',faculty:'فنی',field:'برق',major:'قدرت',mob:'09121110005',mail:'fac@uni.ac.ir',user:'fac-walk',pw:'walk-password-1'});
 await page.locator('[data-k=pos][value="هیئت علمی"]').check();
 await page.waitForSelector('[data-k=rank]:not([hidden])');
 await page.selectOption('[data-k=rank]',{index:1});
 await acceptTerms(page);
 await page.locator('[data-a=regsend]').click();
 await finishOtp(page);
 await page.waitForFunction(()=>['wait','prof','dash'].includes(S.v));

 await logout(page);
 await open();
 await page.locator('[data-r=sub]').first().click();
 await page.fill('#sc','8801');
 await page.fill('#sp','sub-pass-1');
 await page.locator('[data-a=sublogin]').click();
 await page.waitForSelector('[data-k=user]');
 assert.equal(await page.inputValue('[data-k=user]'),'8801');
 await page.locator('[data-k=sub_kb][value="بله"]').check();
 await page.fill('[data-k=sub_kb_items]','پمپ گریز از مرکز');
 await page.locator('[data-k=sub_act][value="تولیدی"]').check();
 await fill(page,{rd_name:'مدیر تحقیق',mob:'09121110006',mail:'rd-sub@example.org',liaison_name:'رابط تابعه',liaison_role:'رابط',mob2:'09121110007',liaison_mail:'sub@example.org',pw:'walk-password-1'});
 await acceptTerms(page);
 await page.locator('[data-a=regsend]').click();
 await finishOtp(page);
 await page.waitForFunction(()=>['s2gate','dash','case'].includes(S.v));

 await logout(page);
 await open();
 await page.locator('[data-a=login]').first().click();
 await page.fill('#lu','admin');
 await page.fill('#lp','staff-password-1');
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>S.v==='admin');
 assert.match(await page.locator('body').innerText(),/تأیید کاربران|کارتابل/);
 await page.locator('[data-a=atab][data-t=users]').click();
 assert.match(await page.locator('body').innerText(),/دانش بنیان آزمون/);
 await page.locator('[data-a=atab][data-t=staff]').click();
 assert.match(await page.locator('body').innerText(),/کارشناس اعتبار/);

 await logout(page);
 await open();
 await page.locator('[data-a=login]').first().click();
 await page.fill('#lu','tax-expert');
 await page.fill('#lp','staff-password-1');
 await page.locator('[data-a=dologin]').click();
 await page.waitForFunction(()=>S.v==='admin');
 assert.match(await page.locator('body').innerText(),/کارتابل/);
 await page.locator('[data-a=atab][data-t=staff]').click();
 assert.equal(await page.locator('#sfname').count(),0);
 assert.deepEqual(errors,[]);
});
