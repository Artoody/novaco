const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.goto('file://'+__dirname+'/../dist/novaco-portal.html');
await p.click('[data-a=flow]');await p.waitForTimeout(300);await p.pdf({path:'/mnt/user-data/outputs/novaco-flow.pdf',format:'A4',margin:{top:'14mm',bottom:'14mm',left:'12mm',right:'12mm'},printBackground:true});await b.close()})();
