'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const {createApp}=require('../../server');

test('two isolated browser contexts submit, review and receive a decision within five seconds',async(t)=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-browser-'));
 const app=await createApp({directory:dir,env:{SEED_DEMO:'1'},jobs:false});
 const url=await app.listen({host:'localhost',port:0});
 const browser=await chromium.launch(process.env.NOVACO_TEST_CHROMIUM?{executablePath:process.env.NOVACO_TEST_CHROMIUM}:{});
 t.after(async()=>{await browser.close();await app.close();await fs.rm(dir,{recursive:true,force:true})});
 const [a,b]=await Promise.all([browser.newContext(),browser.newContext()]);
 const customer=await a.newPage(), expert=await b.newPage();
 const errors=[];
 for(const page of [customer,expert]){
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(5000);
 }
 const click=(page,action,attrs='')=>page.locator('[data-a='+action+']'+attrs).first().click();
 const signin=async (page,user)=>{
  await page.goto(url);
  await click(page,'login');
  await page.fill('#lu',user);await page.fill('#lp','novaco-demo-2026');
  await click(page,'dologin');
 };
 await Promise.all([signin(customer,'demo-company'),signin(expert,'demo-tax')]);
 await customer.waitForFunction(()=>S.v==='dash');
 await expert.waitForFunction(()=>S.v==='admin');
 await click(customer,'start','[data-s=tax]');
 await customer.waitForFunction(()=>currentCase()?.cur==='t2' && !r4Saving);
 await customer.locator('[data-fk=aw] input[value="بله"]').check();
 await customer.locator('[data-fk=rd] input[value="بله"]').check();
 await click(customer,'ufrm');
 await customer.waitForFunction(()=>currentCase()?.cur==='t6'&&!r4Saving);
 assert.equal(await customer.locator('[data-k=co_name]').inputValue(),'شرکت نمونه');
 await customer.fill('[data-k=nat_id]','0012345678');
 await customer.fill('[data-k=ceo_name]','مدیر آزمون');
 await customer.locator('.act .fld[data-ty=nda] input').check();
 const upload=customer.locator('.act input[type=file]');
 await upload.setInputFiles({name:'commitment.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.0\ncommitment')});
 await customer.waitForFunction(()=>!!document.querySelector('.act input[type=file]')?.dataset.bid);
 await click(customer,'ufrm');
 const cid=await customer.evaluate(()=>currentCase()?.id);
 await expert.waitForFunction(id=>DB.cases.some(c=>c.id===id&&c.cur==='t6b'&&c.d.t6),cid,{timeout:5000});
 await expert.locator('[data-a=acase][data-c="'+cid+'"]').waitFor({timeout:5000});
 await click(expert,'acase','[data-c="'+cid+'"]');
 assert.ok(await expert.waitForFunction(id=>currentCase()?.id===id,cid,{timeout:5000}));
 await click(customer,'inbox');
 const decision=expert.locator('[data-a=adec][data-i="0"]');
 await decision.click();
 await customer.locator('article').filter({hasText:'تأیید، ثبت تاریخ ایجاد اکانت'}).first().waitFor({timeout:5000});
 assert.deepEqual(errors,[]);
 assert.equal(await customer.evaluate(()=>localStorage.getItem('np-db')),null);
 assert.equal(await expert.evaluate(()=>localStorage.getItem('np-db')),null);
});
