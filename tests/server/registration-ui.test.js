'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server'),{addAccount,passwordHash}=require('../../server/auth');
test('home slides, the role link on the login page, and answers that survive going back',{timeout:150000},async t=>{
 let browser;const directory=await fs.mkdtemp(path.join(os.tmpdir(),'registration-ui-')),app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await browser?.close();await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const hash=await passwordHash('given-pass-1');
 app.db.prepare("INSERT INTO sub_codes(code,name,password_hash) VALUES('5511','شرکت آزمون',?)").run(hash);
 const at=(await app.listen({port:0,host:'127.0.0.1'})).replace('127.0.0.1','localhost');
 browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(at);
 await page.locator('.hero [data-hs="stop"]').click();
 assert.equal(await page.locator('.hs-i').count(),9);
 for(const n of [1,8]){await page.locator('.hero [data-hs="'+n+'"]').click();assert.equal(await page.locator('.hs-i.on').count(),1);assert.equal(await page.locator('.hs-i').nth(n).evaluate(e=>e.inert),false)}
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('[data-a=login]:visible').first().click();
 await page.locator('.r4-alt [data-a=roles]').click();
 await page.waitForFunction(()=>{const r=document.querySelector('#roles').getBoundingClientRect();return r.top>=0&&r.top<innerHeight/2});
 // First visit with the code: the login form itself leads to the registration form.
 await page.locator('[data-a=login]:visible').first().click();
 await page.fill('#lu','5511');await page.fill('#lp','given-pass-1');await page.click('[data-a=dologin]');
 await page.locator('[data-k=user]').waitFor();
 assert.equal(await page.inputValue('[data-k=user]'),'5511');assert.equal(await page.locator('[data-k=user]').evaluate(e=>e.readOnly),true);
 await page.check('[data-fk=sub_kb] input[value="بله"]');await page.fill('[data-k=sub_kb_items]','پمپ');
 await page.fill('[data-k=rd_name]','نام مدیر');
 await page.evaluate(()=>go('login'));await page.goBack();
 await page.locator('[data-k=rd_name]').waitFor();
 assert.equal(await page.inputValue('[data-k=rd_name]'),'نام مدیر');assert.equal(await page.inputValue('[data-k=sub_kb_items]'),'پمپ');
 // Company form: several addresses and projects, and the reason when the regulation is not approved.
 addAccount(app.db,{id:'co',username:'co',kind:'user',role:'sub',name:'شرکت',passwordHash:hash,data:{s2:0,s2d:{},pts:20,plog:[],prof:{},reg:{name:'شرکت'}}});
 const two=await browser.newPage({viewport:{width:1280,height:900}});two.setDefaultTimeout(12000);two.on('pageerror',e=>errors.push(e.message));
 await two.goto(at);await two.locator('[data-a=login]:visible').first().click();await two.fill('#lu','co');await two.fill('#lp','given-pass-1');await two.click('[data-a=dologin]');await two.waitForFunction(()=>ME==='co');
 await two.evaluate(()=>go('s2gate'));
 const table=await two.evaluate(()=>Object.values(FORMS.regs2.s).flatMap(s=>s[2]).filter(f=>['ind_places','rd_projects','eco_reg_why'].includes(f[4])).map(f=>[f[4],f[3]]));
 assert.deepEqual(table.map(x=>x[0]).sort(),['eco_reg_why','ind_places','rd_projects']);
 for(const [k,flags] of table)assert.equal(flags.includes('*'),k==='eco_reg_why',k);
 assert.deepEqual(errors,[]);
});
