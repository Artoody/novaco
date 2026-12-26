'use strict';
// Client rules of 25 Dec 2026: official branches, WBS levels, machinery-only depreciation, Form 2 removed.
const test=require('node:test');
const assert=require('node:assert/strict');
const {verifyForm,FORMS,TAX_CATALOG,SV,canonicalStep,applyCbsTotals}=require('../../server/policy');
const MACHINE='ماشین‌آلات و تجهیزات آزمایشگاهی';
const IT='فناوری اطلاعات و ارتباطات و نرم‌افزارهای رایانه‌ای';
const file='file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const main=(level,share)=>[level,'فعالیت',share,'خود شرکت','1405/01/01','1405/06/01','3','4','مطالعاتی'];
const part=(level,share)=>[level,'زیرفعالیت',share,'خرید خدمت'];
const form=(over={})=>({tx_title:'پروژه',tx_exec:'کل یا بخش عمده توسط خود شرکت انجام می‌شود.',tx_year:'1405',
 tx_tech:'مواد پیشرفته شیمیایی و پلیمری',tx_sub:'پلیمر',tx_ind:'صنایع الکترونیک و نیمه‌رساناها',tx_tech_name:'مدیر',tx_tech_phone:'09120000000',
 tx_ptype:'محصول جدید',tx_goal:'تولید محصول جدید یا ارتقاء محصولات موجود',tx_reg_type:'ساخت و تولید نمونه اولیه',
 tx_problem:'الف',tx_output:'ب',tx_commerc:'پ',tx_imgs:[file],tx_id_card:file,tx_innov_co:'ت',tx_innov_ir:'ث',tx_national:'ج',tx_tech_acts:'چ',tx_challenges:'ح',
 tx_wbs:[main('1','100')],tx_scale:'مطالعاتی',tx_trl_s:'3',tx_start:'1405/01',tx_trl_e:'4',tx_end:'1405/06',
 tx_cbs:[['نیروی انسانی','پژوهشگر','3','1000']],...over});
const ok=over=>assert.doesNotThrow(()=>verifyForm('tx3',form(over)));
const bad=over=>assert.throws(()=>verifyForm('tx3',form(over)));

test('official list: 7 branches, 53 sub-branches, sub must belong to its branch',()=>{
 assert.equal(Object.keys(TAX_CATALOG).length,7);
 assert.equal(Object.values(TAX_CATALOG).flat().length,53);
 ok();bad({tx_sub:'GIS'});bad({tx_sub:''});
});
test('WBS levels: whole rows full, sub-rows three cells, TRL 1–9, shares add up',()=>{
 ok({tx_wbs:[main('1','60'),part('1.1','20'),part('1.2','40'),main('2','40')]});
 ok({tx_wbs:[main('۱','۱۰۰')]});
 bad({tx_wbs:[part('1','100')]});
 bad({tx_wbs:[main('1','100'),['1.1','','100','خرید']]});
 bad({tx_wbs:[main('1','100'),part('1.1','50')]});
 bad({tx_wbs:[main('1','100'),part('2.1','10')]});
 bad({tx_wbs:[main('1','50'),main('1','50')]});
 bad({tx_wbs:[main('21','100')]});
 for(const trl of ['0','10','3.5']){const row=main('1','100');row[6]=trl;bad({tx_wbs:[row]})}
});
test('depreciation applies to machinery only: count × unit × rate ÷ 12',()=>{
 const rows=applyCbsTotals({tx_cbs:[[MACHINE,'دستگاه','6','1000000000','10'],['نیروی انسانی','پژوهشگر','3','1000','50'],[MACHINE,'دستگاه','6','1000','','','999']]}).tx_cbs;
 assert.equal(rows[0][6],'50000000');assert.equal(rows[1][6],'3000');assert.equal(rows[2][6],'');
 ok({tx_cbs:[[MACHINE,'دستگاه','6','1000000','12']]});
 bad({tx_cbs:[[MACHINE,'دستگاه','6','1000000','']]});bad({tx_cbs:[[MACHINE,'دستگاه','6','1000000','120']]});
});
test('modules are required for the IT branch only',()=>{
 bad({tx_tech:IT,tx_sub:'GIS'});ok({tx_tech:IT,tx_sub:'GIS',tx_modules:[['ماژول','100','مشخصات','پیچیدگی','نوآوری','داخلی','پایلوت','3','1','1405','5','6','1405','4']]});bad({tx_tech:IT,tx_sub:'GIS',tx_modules:[['ماژول']]});
});
test('Form 2 is gone from tax credit and Novaco issues the certificate',()=>{
 assert.equal(SV.tax.st.some(s=>s.id==='t13'),false);
 assert.equal(canonicalStep('tax','t13'),'t17');
 for(const s of SV.tax.st)for(const target of [s.next,...(s.o||[]).map(o=>o[1])].filter(Boolean))assert.ok(SV.tax.st.some(x=>x.id===target),s.id+'→'+target);
 assert.equal(SV.tax.st.find(s=>s.id==='t29').a,'n');
 assert.throws(()=>verifyForm('txcert',{txcert_0:'1',txcert_1:'1405/01/01',txcert_2:'0',txcert_3:file}));
 assert.doesNotThrow(()=>verifyForm('txcert',{txcert_0:'14050012',txcert_1:'1405/01/01',txcert_2:'5000000',txcert_3:file}));
});
