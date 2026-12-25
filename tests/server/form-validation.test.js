'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const { chromium } = require('playwright');
const { splitCols, cleanS2, FORMS, verifyForm, verifyNumericAnswers } = require('../../server/policy');
const {createApp}=require('../../server');
const {addAccount,passwordHash}=require('../../server/auth');

const matches = code => error => error.message === code;

test('submitted numeric fields accept localized digits and reject malformed values', () => {
  const company = { role: 'kb' };
  assert.throws(() => cleanS2(null, company, { nat_id: '۱۰۱الف', postal: '۱۲۳۴۵۶۷۸۹۰' }), matches('invalid_company_id'));
  assert.throws(() => cleanS2(null, company, { nat_id: '۱۰۱۰۱۲۳۴۵۶۷', postal: '12' }), matches('invalid_postal_code'));
  assert.equal(cleanS2(null, company, { nat_id: '۱۰۱۰۱۲۳۴۵۶۷', postal: '١٢٣٤٥٦٧٨٩٠' }).postal, '١٢٣٤٥٦٧٨٩٠');
  assert.throws(() => verifyNumericAnswers('proposal', { proposal_team: [['abc', 'همکار']] }), matches('invalid_number'));
  assert.doesNotThrow(() => verifyNumericAnswers('proposal', { proposal_team: [['۱', 'همکار']] }));
  assert.throws(() => verifyNumericAnswers('pfac', { postal: '۱۲۳' }), matches('invalid_postal_code'));

  // An incomplete draft can still be saved and corrected before submission.
  assert.doesNotThrow(() => verifyForm('proposal', { proposal_team: [['abc']] }, true));
});

function validAffidavitForm() {
  const file = 'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const answers = Object.fromEntries(FORMS.kbsup.s.flatMap(s=>s[2]).filter(f=>f[1]!=='h'&&(!f[5]||f[5]==='kb_account=دارد')).map(f=>{
    const [label,type,options,flags,key]=f;
    const defaults={f:file,fm:[file],tb:type==='tb'?Array.from({length:options.rl?options.rl.split('|').length:1},()=>splitCols(options.c).map(()=>'۱')):[],nda:'1',y:'خیر',s:String(options).split('|')[0],d:'۱۴۰۵/۰۱/۱۲'};
    return [key,defaults[type]||'1234567890'];
  }));
  return {...answers,nat_id:'10101234567',kb_registration_completed_on:'۱۴۰۵/۰۱/۱۲',affidavit_signed_on:'1405/1/12',reg_date:'۱۳۹۰/۰۳/۰۱'};
}

test('new affidavit submissions require matching valid Jalali dates while drafts remain editable', () => {
  const correct = validAffidavitForm();
  assert.doesNotThrow(()=>verifyForm('kbsup',correct));
  const wrong = {...correct,affidavit_signed_on:'۱۴۰۵/۰۱/۱۳'};
  assert.throws(()=>verifyForm('kbsup',wrong),matches('affidavit_date_mismatch'));
  assert.throws(()=>verifyForm('kbsup',{...correct,affidavit_signed_on:'۱۴۰۵/۰۸/۳۱'}),matches('invalid_affidavit_date'));
  assert.throws(()=>verifyForm('kbsup',{...correct,kb_registration_completed_on:''}),matches('required_form_field'));
  const {kb_registration_completed_on,affidavit_signed_on,affidavit,affidavit_ack,...noAccount}=correct;
  assert.doesNotThrow(()=>verifyForm('kbsup',{...noAccount,kb_account:'ندارد'}));
  assert.throws(()=>verifyForm('kbsup',{...noAccount,kb_account:'ندارد',product_imgs:[]}),matches('required_form_field'));
  assert.doesNotThrow(()=>verifyForm('kbsup',wrong,true));
});

test('company Form 2 rejects a mismatched affidavit and advances after reloading the correct dates', async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-affidavit-'));
  const app=await createApp({directory,jobs:false,env:{}});
  t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
  const password='local-affidavit-fixture';
  const uid='affidavit-company';
  addAccount(app.db,{id:uid,username:uid,kind:'user',role:'sub',name:'شرکت نمونه اقرارنامه',
    passwordHash:await passwordHash(password),data:{s2:1,prof:{done:1}}});
  const now=new Date().toISOString();
  app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('affidavit-case','kbp',uid,'k7',
    JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:['k7']}),now,now);
  app.db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run('affidavit-case',uid);
  const form=validAffidavitForm();
  app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)')
    .run(form.affidavit,uid,'affidavit-case','test.pdf','application/pdf',8,'test-hash','test-hash');
  const other='file-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)')
    .run(other,uid,'affidavit-case','test.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',8,'test-other','test-other');
  const login=await app.inject({method:'POST',url:'/api/login',headers:{'x-novaco':'1'},payload:{username:uid,password}});
  assert.equal(login.statusCode,200,login.body);
  const cookie=login.headers['set-cookie'].split(';')[0];
  const submit=payload=>app.inject({method:'PATCH',url:'/api/records',headers:{cookie,'x-novaco':'1'},
    payload:{collection:'cases',id:'affidavit-case',version:1,data:{cur:'k7b',d:{k7:payload}}}});
  const mismatch=await submit({...form,affidavit_signed_on:'1405/01/13'});
  assert.equal(mismatch.statusCode,400);
  assert.equal(mismatch.json().error,'affidavit_date_mismatch');
  const nonPdf=await submit({...form,affidavit:other});
  assert.equal(nonPdf.statusCode,415);
  assert.equal(app.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('affidavit-case'),'k7');
  const correct=await submit(form);
  assert.equal(correct.statusCode,200,correct.body);
  const refreshed=await app.inject({url:'/api/state',headers:{cookie}});
  const saved=refreshed.json().state.cases.find(row=>row.id==='affidavit-case');
  assert.equal(saved.cur,'k7b');
  assert.equal(saved.d.k7.kb_registration_completed_on,'۱۴۰۵/۰۱/۱۲');
  assert.equal(saved.d.k7.affidavit_signed_on,'1405/1/12');
  app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run('no-account-case','kbp',uid,'k7',
    JSON.stringify({d:{},dr:{},xs:{},thread:{},ready:{},vis:['k7']}),now,now);
  app.db.prepare("INSERT INTO case_participants VALUES(?,?,'owner')").run('no-account-case',uid);
  const file='file-cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  app.db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)')
    .run(file,uid,'no-account-case','shared.pdf','application/pdf',8,'test-shared','test-shared');
  const noAccount=Object.fromEntries(Object.entries(form).map(([key,value])=>
    [key,value===form.affidavit?file:Array.isArray(value)&&value[0]===form.affidavit?[file]:value]));
  Object.assign(noAccount,{kb_account:'ندارد',affidavit:other,affidavit_signed_on:'تاریخ قدیمی'});
  const accepted=await app.inject({method:'PATCH',url:'/api/records',headers:{cookie,'x-novaco':'1'},
    payload:{collection:'cases',id:'no-account-case',version:1,data:{cur:'k7b',d:{k7:noAccount}}}});
  assert.equal(accepted.statusCode,200,accepted.body);
  const noAccountSaved=accepted.json().state.cases.find(row=>row.id==='no-account-case').d.k7;
  for(const key of ['kb_registration_completed_on','affidavit_signed_on','affidavit','affidavit_ack'])
    assert.equal(Object.hasOwn(noAccountSaved,key),false);
  assert.deepEqual(noAccountSaved.product_imgs,[file]);
});

test('form UI reports numeric input errors and hints the supported upload formats', async t => {
  const browser = await chromium.launch(process.env.NOVACO_TEST_CHROMIUM
    ? { executablePath: process.env.NOVACO_TEST_CHROMIUM } : {});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.resolve(__dirname, '../../dist/novaco-portal-demo.html')).href);
  const result = await page.evaluate(() => {
    function render(id, values) {
      const host = document.createElement('div');
      host.innerHTML = formHTML(id, values, null, null);
      document.body.append(host);
      const form=host.querySelector('.frm');
      check(form);
      return form;
    }

    const company = render('regs2', { nat_id: '۱۲۳ب', postal: '۱۲' });
    const proposal = render('proposal', { proposal_team: [['abc','نام','رشته','مقطع','سمت']] });
    const kb = render('kbsup', {kb_account:'دارد'});
    showIf(kb);
    kb.querySelector('[data-k=kb_registration_completed_on]').value='۱۴۰۵/۰۱/۱۲';
    kb.querySelector('[data-k=affidavit_signed_on]').value='۱۴۰۵/۰۱/۱۳';
    check(kb);
    const mismatch=kb.querySelector('[data-fk=affidavit_signed_on] .er').textContent;
    kb.querySelector('[data-k=affidavit_signed_on]').value='1405/1/12';
    check(kb);
    const noAccount=render('kbsup',{kb_account:'ندارد',affidavit_signed_on:'۱۴۰۵/۰۱/۱۳'});
    showIf(noAccount);
    return {
      nationalId: company.querySelector('[data-fk=nat_id] .er').textContent,
      postal: company.querySelector('[data-fk=postal] .er').textContent,
      table: proposal.querySelector('[data-fk=proposal_team] .er').textContent,
      finance: company.querySelector('[data-k=fin_y1]').accept,
      affidavit: kb.querySelector('[data-k=affidavit]').accept,
      mismatch,
      corrected:kb.querySelector('[data-fk=affidavit_signed_on] .er').textContent,
      accountHidden:[...noAccount.querySelectorAll('[data-sh="kb_account=دارد"]')].every(element=>element.hidden),
      productsVisible:!noAccount.querySelector('[data-fk=product_imgs]').hidden,
      staleRemoved:!Object.hasOwn(readF(noAccount),'affidavit_signed_on'),
      wordAndPdf: fileAccept('', 'فایل نمونه Word یا PDF'),
      unspecified: fileAccept('', 'فایل مورد نیاز')
    };
  });
  assert.match(result.nationalId, /باید ۱۱ رقم/);
  assert.match(result.postal, /۱۰ رقمی/);
  assert.match(result.table, /مقدار عددی/);
  assert.equal(result.finance, '.pdf,.zip');
  assert.match(result.affidavit, /\.pdf/);
  assert.match(result.mismatch, /daneshbonyan\.ir/);
  assert.equal(result.corrected,'');
  assert.equal(result.accountHidden,true);
  assert.equal(result.productsVisible,true);
  assert.equal(result.staleRemoved,true);
  assert.match(result.wordAndPdf, /\.docx/);
  assert.match(result.wordAndPdf, /\.pdf/);
  assert.equal(result.unspecified, '');
});
