'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server'),{passwordHash}=require('../../server/auth');

test('the company name list is our own on a computer and stays the keyboard one on a phone',{timeout:60000},async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'company-search-')),app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 let browser;t.after(async()=>{await browser?.close();await app.close();await fs.rm(directory,{recursive:true,force:true})});
 app.db.prepare('INSERT INTO sub_codes(code,name,password_hash,need_fore,need_inv) VALUES(?,?,?,?,?)').run('8801','آتیه بین‌الملل آزمون',await passwordHash('sub-pass-1'),0,0);
 const url=(await app.listen({port:0,host:'127.0.0.1'})).replace('127.0.0.1','localhost');
 browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 const open=async o=>{const p=await (await browser.newContext(o)).newPage();p.setDefaultTimeout(10000);await p.goto(url);await p.waitForFunction(()=>typeof go==='function'&&document.querySelector('header'));await p.evaluate(()=>go('sub'));return p};
 const p=await open({viewport:{width:1280,height:720}}),names=()=>p.locator('.cbx-pop li').allTextContents();
 await p.click('#sq');assert.ok((await names()).length>50);
 const box=await p.evaluate(()=>{const a=document.querySelector('#sq').getBoundingClientRect(),b=document.querySelector('.cbx-pop').getBoundingClientRect();return [a.left-b.left,a.right-b.right,b.bottom<=innerHeight]});
 assert.deepEqual(box,[0,0,true]);
 for(const typed of ['اتيه بین الملل','آزمون آتیه','بينالملل ازمون']){await p.fill('#sq',typed);assert.deepEqual(await names(),['آتیه بین‌الملل آزمون'],typed)}
 await p.keyboard.press('Enter');
 assert.equal(await p.inputValue('#sq'),'آتیه بین‌الملل آزمون');assert.equal(await p.evaluate(()=>document.activeElement.id),'sc');assert.equal(await p.locator('.cbx-pop').count(),0);
 await p.fill('#sq','اتیه بین الملل ازمون');await p.fill('#sc','8801');await p.fill('#sp','sub-pass-1'); // typed in full, never picked
 assert.equal(await p.inputValue('#sq'),'آتیه بین‌الملل آزمون');
 await p.fill('#sq','ککک');await p.getByText('شرکتی با این نام پیدا نشد',{exact:false}).waitFor();
 await p.keyboard.press('Escape');assert.equal(await p.locator('.cbx-pop').count(),0);
 await p.fill('#sq','ازمون');await p.locator('.cbx-pop li').first().click();
 await p.locator('[data-a=sublogin]').click();await p.waitForFunction(()=>S.v==='reg');
 const m=await open({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await m.tap('#sq');
 assert.equal(await m.getAttribute('#sq','list'),'subl');assert.equal(await m.locator('.cbx-pop').count(),0);
});
