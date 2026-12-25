const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

module.exports = async function runR3(browser) {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const stats = {};
  const root = path.join(__dirname, '..', 'dist', 'novaco-portal-demo.html');
  await page.goto(pathToFileURL(root).href);
  await page.evaluate(() => {
    DB.users.push(
      { id: 'r3co', user: 'r3co', name: 'شرکت آزمون', role: 'kb', s2: 1, ast: 'ok', prof: { done: 1 }, repo: { ceo_name: { v: 'مدیر ثبت‌شده' }, nat_id: { v: '12345678901' } } },
      { id: 'r3fac', user: 'r3fac', name: 'استاد آزمون', role: 'fac', fst: 'ok', prof: { done: 1 }, repo: {} },
      { id: 'r3sub', user: 'r3sub', name: 'تابعه آزمون', role: 'sub', repo: {} },
      { id: 'r3other', user: 'r3other', name: 'پیمانکار آزمون', role: 'sub', s2: 1, prof: { done: 1 }, repo: {} },
    );
    save();
  });
  const state = () => page.evaluate(() => currentCase()?.cur);
  const act = name => page.locator('.act [data-a="'+name+'"]').first();
  const field = key => page.locator('.act [data-k="'+key+'"]').first();
  const option = (action, i = 0) => page.locator('.act [data-a="'+action+'"][data-i="'+i+'"]');
  async function goto(id, user, view = user === 'admin' ? 'acase' : 'case') {
    await page.evaluate(({ id, user, view }) => { setMe(user); go(view, { c: id }); }, { id, user, view });
  }
  async function create(svc, uid, step, extra = {}) {
    return page.evaluate(({ svc, uid, step, extra }) => {
      const c = caseNew(uid, svc, extra);
      if (step) { c.cur = step; c.vis.push(step); save(); }
      return c.id;
    }, { svc, uid, step, extra });
  }
  async function submit(action, to) {
    await act(action).click();
    await page.waitForFunction(to => currentCase()?.cur === to, to);
  }
  async function download(button) {
    const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
    const bytes = await readFile(await file.path());
    return { name: file.suggestedFilename(), bytes };
  }
  async function upload(locator, name, content, mimeType = 'application/pdf') {
    await locator.setInputFiles({ name, mimeType, buffer: Buffer.from(content) });
    await page.waitForFunction(name => Array.from(document.querySelectorAll('input[type=file]')).some(x => x.dataset.fn === name), name);
  }
  async function adminForm(to) {
    await act('fill').click();
    await submit('afrm', to);
  }
  try {
    // Calls P001–P017 and P022.
    const call=await create('call','r3co',null,{ call:'cl1' });
    await goto(call,'r3co');
    await act('fill').click();
    const csv=await download(act('callCsv'));
    assert.ok(csv.name.endsWith('.csv')||csv.name==='download'); // some headless Chromium builds report non-ASCII download names as 'download'
    assert.deepEqual([...csv.bytes.subarray(0,3)],[239,187,191]);
    assert.match(csv.bytes.toString(),/عنوان پروژه/);
    await upload(page.locator('#call-workbook'),'project.csv','header\r\nsample','text/csv');
    await submit('ufrm','c6');
    assert.equal(await page.locator('.act [data-fk=prop_1]').count(),0);
    const template=await download(act('proposalTemplate'));
    assert.equal(template.bytes.readUInt32LE(0),0x04034b50);
    assert.deepEqual(template.bytes, await readFile(path.join(__dirname,'..','src','proposal-form.docx')));
    assert.equal(template.bytes.includes(Buffer.from('Tahoma')), false);
    await act('proposalMode').click();
    await field('proposal_title').fill('پروپوزال آزمون');
    const summary=field('proposal_summary');
    await summary.fill('نمونه '.repeat(501));
    await act('ufrm').click();
    await page.locator('.act [data-fk=proposal_summary].bad').waitFor();
    assert.equal(await state(),'c6');
    await summary.fill('خلاصه کوتاه');
    assert.equal(await page.locator('[data-fk=proposal_wbs] input[type=checkbox]').count(),144);
    await page.locator('[data-fk=proposal_wbs] input[type=checkbox]').first().check();
    await page.locator('[data-fk=proposal_outputs] input[type=checkbox]').nth(0).check();
    await page.locator('[data-fk=proposal_outputs] input[type=checkbox]').nth(1).check();
    await act('proposalMode').click();
    await act('proposalMode').click();
    assert.equal(await field('proposal_title').inputValue(),'پروپوزال آزمون');
    await act('ufrm').click();
    await page.locator('.act .bad').first().waitFor();
    assert.equal(await state(),'c6');
    await act('fill').click();
    await field('proposal_title').fill('پروپوزال آزمون');
    await submit('ufrm','c9');
    await goto(call,'admin');
    assert.equal(await page.locator('.act #anote').count(),0);
    assert.equal((await download(act('caseProposal'))).bytes.toString().includes('پروپوزال آزمون'),true);
    await page.locator('[data-a=routeback]').first().click(); // G11: the shared top/bottom back bar
    await page.waitForFunction(()=>S.v==='admin');
    await page.locator('[data-a=qtab][data-s=call]').click();
    assert.equal(await page.locator('[data-a=acase][data-c="'+call+'"]').count(),1);
    await page.locator('[data-t=calls]').click();
    const zip=await download(page.locator('[data-a=callzip][data-i=cl1]'));
    assert.equal(zip.bytes.readUInt32LE(0),0x04034b50);
    assert.match(zip.bytes.toString(),/project\.csv/);
    assert.match(zip.bytes.toString(),/پروپوزال\.html/);
    assert.match(zip.bytes.toString(),/پروپوزال آزمون/);
    await goto(call,'admin');
    await submit('ado','c10');
    await option('adec',1).click();
    await submit('ado','c12');
    await page.locator('[data-fk=call_corrections] input').first().fill('اصلاح اول');
    await page.locator('[data-fk=call_corrections] [data-a=addrow]').click();
    await page.locator('[data-fk=call_corrections] input').nth(1).fill('اصلاح دوم');
    await submit('afrm','c13');
    assert.equal(await act('ufrm').count(),0);
    await goto(call,'r3co');
    assert.match(await page.locator('.act').innerText(),/اصلاح دوم/);
    assert.equal(await page.locator('.act textarea').count(),0);
    await act('fill').click();
    await submit('ufrm','c14');
    await goto(call,'admin');
    await option('adec').click();
    assert.equal(await state(),'c15b');
    const reserve=await create('call','r3fac','cres',{call:'cl1'});
    await goto(reserve,'r3fac');
    assert.match(await page.locator('main').innerText(),/به صورت رزرو پذیرفته شده است/);
    await goto(reserve,'admin');
    await option('adec',2).click();
    assert.equal(await state(),'c12');
    const rejected=await create('call','r3co','c10',{call:'cl2'});
    await goto(rejected,'admin');
    await option('adec',3).click();
    await submit('ado','xrej');
    await goto(rejected,'r3co');
    assert.match(await page.locator('.act').innerText(),/متاسفانه پروپوزال ارائه شده توسط شما پذیرفته نشده است/);
    assert.equal(await page.evaluate(()=>currentCase().log.filter(l=>l.notice).length),1);
    const rejection=await page.evaluate(id=>{
      const text='متاسفانه پروپوزال ارائه شده توسط شما پذیرفته نشده است.';
      return [DB.inbox.r3co,DB.sms].map(list=>list.filter(n=>n.uid==='r3co'&&n.caseId===id&&n.text===text).length);
    },rejected);
    assert.deepEqual(rejection,[1,1]);
    await goto(null,'r3co','inbox');
    assert.match(await page.locator('main').innerText(),/متاسفانه پروپوزال ارائه شده توسط شما پذیرفته نشده است/);

    const finished=await create('call','r3co','c19',{call:'cl1'});
    await goto(finished,'admin');
    assert.equal(await act('ufrm').count(),0);
    await goto(finished,'r3co');
    await act('fill').click();
    await submit('ufrm','c20');
    await page.locator('.act input[type=file]').setInputFiles({name:'services.pdf',mimeType:'application/pdf',buffer:Buffer.from('services')});
    await page.waitForFunction(()=>document.querySelector('.act input[type=file]').dataset.fn==='services.pdf');
    await submit('ufrm','c21');
    await goto(finished,'admin');
    await option('adec').click();
    await upload(page.locator('.act input[type=file]'),'signed.pdf','signed contract');
    await submit('afrm','xok');
    assert.equal((await download(page.getByRole('link',{name:'دانلود قرارداد نهایی امضاشده',exact:true}))).bytes.toString(),'signed contract');
    await goto(finished,'r3co');
    assert.equal((await download(page.getByRole('link',{name:'دانلود قرارداد نهایی امضاشده',exact:true}))).bytes.toString(),'signed contract');
    stats.calls='P001–P017, P022';

    // Faculty P018–P021 and calendar/time P023–P024.
    const faculty=await create('call','r3fac',null,{call:'cl1'});
    await goto(faculty,'r3fac');
    const table=page.locator('.act table').first();
    for(const text of ['کارفرما/صنعت','ناظر صنعتی پروژه','شماره تماس ناظر صنعتی'])assert.match(await table.innerText(),new RegExp(text));
    await table.locator('[data-cal]').first().click();
    await page.locator('.cal [data-a=caltoday]').click();
    assert.match(await table.locator('[data-cal]').first().inputValue(),/[/]/);
    const interview=await create('call','r3fac','c16',{call:'cl1'});
    await goto(interview,'admin');
    await page.locator('#md').click();
    await page.locator('.cal [data-a=caltoday]').click();
    await page.locator('.act [data-part=from]').fill('09:00');
    await page.locator('.act [data-part=to]').fill('09:30');
    await page.locator('#mp').fill('اتاق جلسه');
    await page.locator('#anote').fill('یادداشت اختصاصی جلسه');
    await act('mset').click();
    assert.equal(await page.evaluate(()=>currentCase().meet.c16.tm),'09:00-09:30');
    await goto(interview,'r3fac');
    assert.match(await page.locator('.act').innerText(),/یادداشت اختصاصی جلسه/);
    stats.faculty='P018–P021, P023–P024';

    // Tax P025–P048.
    const tax=await create('tax','r3co','t2');
    await goto(tax,'r3co');
    assert.doesNotMatch(await page.locator('main').innerText(),/مسیر را سامانه تعیین می‌کند/);
    await act('fill').click();
    await submit('ufrm','t6');
    assert.equal(await field('nat_id').inputValue(),'12345678901');
    assert.equal(await field('ceo_name').inputValue(),'مدیر ثبت‌شده');
    assert.match(await page.locator('#commitment-text').innerText(),/مدیر ثبت‌شده/);
    assert.match((await download(act('printCommitment'))).bytes.toString(),/شرکت آزمون/);
    await act('fill').click();
    await upload(page.locator('.act input[type=file]'),'commitment.pdf','signed undertaking');
    await page.locator('.act input[type=checkbox]').first().check();
    await submit('ufrm','t6b');
    await goto(tax,'admin');
    assert.equal((await download(page.getByRole('link',{name:'دانلود فایل تعهدنامه امضا شده',exact:true}))).bytes.toString(),'signed undertaking');
    await option('adec').click();
    await adminForm('t7');
    const route=await create('tax','r3co','t11');
    await goto(route,'r3co');
    await option('udec').click();
    await field('etebar_user').fill('etebar-user-test');
    await field('etebar_pw').fill('etebar-password-test');
    await field('etebar_secret').fill('separate-password-test');
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>localStorage.getItem(KEY).includes('etebar-password-test')),false);
    await submit('ufrm','t13');
    const info=await page.evaluate(()=>({cipher:currentCase().etebarCipher,raw:localStorage.getItem(KEY)}));
    assert(info.cipher.value);
    for(const word of ['etebar-user-test','etebar-password-test','separate-password-test'])assert(!info.raw.includes(word));
    await act('fill').click();
    await page.locator('.act [data-k=tx_init_projects] input.money').first().fill('25000000000');
    assert.equal(await page.locator('.act [data-k=tx_init_projects] input.money').first().inputValue(),'۲۵/۰۰۰/۰۰۰/۰۰۰');
    await submit('ufrm','t12');
    await goto(route,'admin');
    page.once('dialog',d=>d.accept('separate-password-test'));
    await act('revealEtebar').click();
    await page.waitForFunction(()=>document.querySelector('#etebar-reveal').textContent.includes('etebar-user-test'));
    assert.equal(await page.evaluate(()=>currentCase().etebarAudit.length),1);
    await submit('ado','t17');
    assert.equal(await page.evaluate(()=>currentCase().vis.includes('t13')),true);
    const alternate=await create('tax','r3co','t16');
    await goto(alternate,'admin');
    await option('adec').click();
    assert.equal(await state(),'t13');
    const explanation=await create('tax','r3co','t19b');
    await goto(explanation,'admin');
    await option('adec').click();
    await goto(explanation,'r3co');
    assert.match(await page.locator('.act h3').innerText(),/فرم شماره ۹/);
    await act('fill').click();
    await submit('ufrm','t20');
    const importer=await create('tax','r3co','t14');
    await goto(importer,'r3co');
    await page.locator('.act [data-k=tx_exec]').selectOption('کل یا بخش عمده توسط شرکت دانش‌بنیان/فناور انجام می‌شود.');
    assert.equal(await page.locator('.act [data-fk=tx_ext_list]').isHidden(),true);
    assert.equal(await page.locator('.act [data-fk=tx_wbs]').isHidden(),true);
    assert.equal(await page.locator('.act [data-fk=ext_xlsx]').isVisible(),true);
    assert.equal(await page.locator('.act [data-k^=ext_tech_],.act [data-k^=ext_cli_]').count(),6);
    assert.equal(await page.locator('.act [data-fk=ext_xlsx] input').getAttribute('accept'),'.xlsx');
    const guide=page.locator('.act [data-asset="trl-guide.pdf"][data-download-only]');
    assert.equal(await guide.count(),1);
    assert.equal(await page.locator('.act details.trl').count(),0);
    assert.equal(await guide.evaluate(trl=>!!(trl.compareDocumentPosition(document.querySelector('.act [data-fk=tx_wbs]'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
    const expense=await create('tax','r3co','t24');
    await goto(expense,'r3co');
    assert.match(await page.locator('.act details.depr').innerText(),/نزولی به درصد/);
    assert.equal(await page.locator('.act details.depr tbody tr').count(),8);
    await act('fill').click();
    const body=page.locator('.act [data-fk=txc_0]');
    await body.locator('[data-a=addrow]').click();
    await body.locator('[data-a=addrow]').click();
    await body.locator('[data-a=rmrow]').nth(2).click();
    assert.equal(await body.locator('table tr').count(),3);
    await body.locator('input[data-r="1"][data-c="0"]').fill('هزینه دوم');
    await body.locator('input[data-r="1"][data-c="1"]').fill('2000000');
    await body.locator('input[data-r="1"][data-c="2"]').click();
    await page.locator('.cal [data-a=caltoday]').click();
    await act('ufrm').click();
    await body.locator('.er').filter({hasText:'ردیف'}).waitFor();
    await upload(body.locator('input[data-r="1"][type=file]'),'invoice.pdf','second invoice');
    await submit('ufrm','t26');
    await goto(expense,'admin');
    await option('adec').click();
    assert.match(await page.locator('.act').innerText(),/مبلغ نهایی اعتبار تخصیص یافته/);
    await adminForm('t29');
    await act('fill').click();
    await submit('afrm','t30');
    assert.equal(await page.locator('.act .fld').count(),3);
    await adminForm('xok');
    await goto(expense,'r3co');
    assert.equal(await page.getByRole('link',{name:'دانلود گواهی اعتبار مالیاتی',exact:true}).count(),1);
    stats.tax='P025–P048';

    // Needs, investment and B6.
    const needs=await create('need','r3co','n5b');
    await goto(needs,'admin');
    await submit('skipMeet','n8');
    assert(await page.evaluate(()=>SV.need.st.some(s=>s.id==='nVisitFirst')&&!SV.need.st.some(s=>['n11b','n17b'].includes(s.id))));
    assert(await page.evaluate(()=>fields('xneed').length===1&&fields('xrfp').length===1));
    await goto(null,'r3sub','dash');
    await page.locator('[data-k=reg_province]').selectOption('تهران');
    await page.locator('[data-k=reg_city]').selectOption('@manual');
    await page.locator('[data-fk=reg_city] [data-city-text]').fill('شهر خارج از فهرست');
    assert.equal(await page.evaluate(()=>readF(document.querySelector('.frm')).reg_city),'شهر خارج از فهرست');
    await page.locator('[data-a=start][data-s=inv]').click();
    assert.equal(await state(),'i1');
    const investment=await page.evaluate(()=>currentCase().id);
    await goto(null,'r3sub','dash');
    await page.locator('[data-a=start][data-s=inv]').click();
    assert.notEqual(await page.evaluate(()=>currentCase().id),investment);
    assert.equal(await page.evaluate(()=>DB.cases.filter(c=>c.uid==='r3sub'&&c.svc==='inv').length),2);
    await goto(null,'r3co','dash');
    assert.equal(await page.locator('[data-a=start][data-s=inv]').count(),0);
    const fb=await create('fb','r3co','m3a');
    await goto(fb,'r3co');
    await page.locator('#fb-counterpart').selectOption('r3other');
    await page.locator('[data-a=fbInvite]').click();
    await goto(null,'r3other','requests');
    await page.locator('main [data-a=case][data-c="'+fb+'"]').click();
    assert.equal(await state(),'m3a');
    assert(await page.evaluate(id=>DB.inbox.r3other.some(n=>n.caseId===id),fb));
    await act('fill').click();
    await submit('ufrm','m3b');
    assert.equal(await page.evaluate(()=>currentCase().form3SubmittedBy),'r3other');
    assert.equal(await page.evaluate(()=>rankedSubs().find(row=>row.u.id==='r3other')?.score),11);
    assert(await page.evaluate(id=>DB.inbox.admin.some(n=>n.caseId===id&&n.text.includes('گام جدید')),fb));

    await goto(fb,'r3co');
    assert.match(await page.locator('main').innerText(),/فرم ۳ ارسال‌شده/);
    assert.equal(await act('ufrm').count(),0);
    const exchange=await create('fb','r3co','m3f');
    await goto(exchange,'admin');
    await upload(page.locator('.act input[type=file]'),'blank-eval.pdf','official blank');
    await submit('afrm','m3g');
    await goto(exchange,'r3co');
    assert.equal((await download(page.getByRole('link',{name:'دانلود فرم ارزیابی خام معاونت علمی',exact:true}))).bytes.toString(),'official blank');
    await upload(page.locator('.act input[type=file]'),'filled-eval.pdf','filled');
    await submit('ufrm','m3h');
    const proposalLayout=await create('call','r3fac','c6',{call:'cl1'});
    const expenseLayout=await create('tax','r3co','t24');
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:900});
      const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      await goto(null,'r3other','requests');
      assert(await noOverflow(),'shared first-batch history at '+width);
      await goto(expense,'r3co');
      assert(await noOverflow(),'tax certificate at '+width);
      await goto(call,'admin');
      assert(await noOverflow(),'calls workflow at '+width);
      await goto(proposalLayout,'r3fac');
      if(await act('proposalMode').innerText()==='تکمیل فرم در پلتفرم')await act('proposalMode').click();
      assert.equal(await page.locator('[data-fk=proposal_wbs] input[type=checkbox]').count(),144);
      assert(await noOverflow(),'wide proposal WBS at '+width);
      await goto(expenseLayout,'r3co');
      assert(await noOverflow(),'expense input table at '+width);
    }
    assert.equal(errors.length,0,errors.join('\n'));
    stats.other='P049–P055, B4, B6';
    return stats;
  } finally {
    await context.close();
  }
};

