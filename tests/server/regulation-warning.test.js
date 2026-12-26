'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FORMS,cleanS2}=require('../../server/policy');

const sentence='حتما در دو هفته آتی در اولین جلسه هییت مدیره شرکت محترم، آیین نامه تصویب گردد. در غیر این صورت، مراتب به هلدینگ اهداف بازتاب داده میشود.';

test('choosing خیر for the board regulation shows the exact client sentence and asks for the reason',()=>{
 const fields=FORMS.regs2.s.flatMap(section=>section[2]);
 const note=fields.find(field=>field[4]==='eco_reg_note');
 assert.ok(note);
 assert.equal(note[0],sentence);
 assert.equal(note[1],'h');
 assert.equal(note[5],'eco_reg=خیر');
 const why=fields.find(field=>field[4]==='eco_reg_why');
 assert.match(why[3],/\*/);
 assert.equal(why[5],'eco_reg=خیر');
});

test('saved company answers keep an earlier regulation reason without requiring it',()=>{
 const db={prepare(){return {get(){return {mime:'application/pdf',owner_id:'sub1'}}}}};
 const saved=cleanS2(db,{id:'sub1',role:'sub'},{
  nat_id:'10101234567',reg_no:'123',eco_code:'411',legal_type:'سهامی خاص',capital:'1000',reg_date:'1400/01/01',
  reg_province:'تهران',reg_city:'تهران',hq_province:'تهران',hq_city:'تهران',address:'نشانی',postal:'1234567890',phone:'02188776655',ind_place:'کارگاه تهران',settle_type:'مالک',
  ceo:[['مدیر','0012345678','1400/01/01','کارشناسی','09121234567','a@co.ir']],
  board:[['عضو','0012345678','عضو','کارشناسی','09121234567']],
  rd_staff:[['نیرو','0012345678','برق','کارشناسی','کارشناس','09121234567']],
  eco_reg:'خیر',eco_reg_why:'دلیل قبلی',tech_need:'خیر',ind4:'خیر',
  fin_y1:'file-11111111-1111-4111-8111-111111111111',
  fin_y2:'file-22222222-2222-4222-8222-222222222222',
  cbs_wbs:'file-33333333-3333-4333-8333-333333333333',
  act_model:['خدمات صنعتی و میدانی'],
  act_portfolio:[['محصول','مشتری','چرخه','سایت'],['','','','']]
 });
 assert.equal(saved.eco_reg,'خیر');
 assert.equal(saved.eco_reg_why,'دلیل قبلی');
});
