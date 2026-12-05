const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();p.on('dialog',d=>d.accept('admin'));
await p.goto('file://'+__dirname+'/../dist/novaco-portal.html');const A=async s=>{await p.click(s);await p.waitForTimeout(80)};
await A('[data-r=sub]');await p.fill('#sq','شرکت تابعه نمونه ۱ (پتروشیمی)');await p.fill('#sc','1001');await p.fill('#sp','1234');await A('[data-a=sublogin]');
await p.screenshot({path:__dirname+'/../reports/d1.png'});
for(const s of [1,2]){await A('[data-a=prof][data-s="'+s+'"]');if(s==2)await p.screenshot({path:__dirname+'/../reports/d2.png'});await A('[data-a=fill]');await A('[data-a=profsave]')}
await A('[data-a=start][data-s=tax]');await A('[data-a=uvid]');await A('.act [data-a=fill]');await p.evaluate(()=>{document.querySelectorAll('[data-k=rd]')[1].checked=true});await A('[data-a=ufrm]');
const lock=await p.$$eval('.svc.lock',e=>e.length);await A('[data-a=out]');
await A('[data-a=adminlogin]');await A('[data-a=acase]');await p.fill('#md','۱۴۰۵/۰۹/۱۰');await p.fill('#mt','۱۰:۰۰ تا ۱۱:۰۰');await p.fill('#mp','دفتر نواکو');await A('[data-a=mset]');
await p.screenshot({path:__dirname+'/../reports/d3.png'});await A('[data-a=out]');
await A('[data-r=sub]');await p.fill('#sq','شرکت تابعه نمونه ۱ (پتروشیمی)');await p.fill('#sc','1001');await p.fill('#sp','1234');await A('[data-a=sublogin]');
const lock2=await p.$$eval('.svc.lock',e=>e.length);await p.screenshot({path:__dirname+'/../reports/d4.png',fullPage:true});await A('[data-a=case]');await p.screenshot({path:__dirname+'/../reports/d5.png'});
console.log(lock,lock2);await b.close()})();
