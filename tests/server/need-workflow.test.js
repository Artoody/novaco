'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');
require('../auto-review');
const {createApp} = require('../../server');
const {addAccount, passwordHash} = require('../../server/auth');

const password = 'Qa-' + crypto.randomBytes(9).toString('hex');
const adminPassword = 'Adm-' + crypto.randomBytes(9).toString('hex');
const setupToken = crypto.randomBytes(18).toString('hex');
const shots = path.join(__dirname, '../../reports/need-workflow-shots');

test('needs assessment walk keeps one case through team, return, delivery and a new request', async (t) => {
 t.timeout = 300000;
 const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'novaco-need-walk-'));
 const app = await createApp({directory: dir, env: {ADMIN_SETUP_TOKEN: setupToken, SEED_DEMO: '0'}, jobs: false});
 const url = await app.listen({host: '127.0.0.1', port: 0});
 const hash = await passwordHash(password);
 const add = (id, username, role, data, kind = 'user', status = 'active') => addAccount(app.db, {
  id, username, kind, role, name: data.name, passwordHash: hash, status,
  data: kind === 'user' ? {s2: 1, pts: 20, prof: {done: 1}, ...data} : data
 });
 add('u-flow', 'qa-flow', 'sub', {name: 'شرکت جریان نیازسنجی'});
 add('u-old', 'qa-old', 'sub', {name: 'شرکت گام قدیمی'});
 add('s-work', 'qa-staff', 'unit', {name: 'کارشناس نیازسنجی', perm: {need: 'expert'}}, 'staff');
 add('u-fac', 'qa-fac', 'fac', {name: 'عضو هیئت علمی نمونه', prof: {done: 1}, fst: 'ok'});
 const now = new Date().toISOString();
 const insert = (id, cur, text) => {
  app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id, 'need', 'u-old', cur, JSON.stringify({
   vis: ['n1', cur], d: {n1: {nd1_0: text}}, dr: {n1: {nd1_0: text}}, xs: {}, ready: {}, thread: {}, docs: {}
  }), now, now);
  app.db.prepare('INSERT INTO case_participants VALUES(?,?,?)').run(id, 'u-old', 'owner');
  app.db.prepare('INSERT INTO case_log VALUES(?,?,?,?,?,?)').run(id, 1, cur, 'u-old', now, JSON.stringify({s: cur, txt: text, at: now}));
 };
 insert('c-old-flight', 'n11b', 'تاریخچه گام میانی');
 insert('c-old-done', 'n17b', 'تاریخچه گام پایانی');
 const pdf = path.join(dir, 'sample.pdf');
 await fs.writeFile(pdf, '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
 await fs.mkdir(shots, {recursive: true});
 const browser = await chromium.launch(process.env.NOVACO_TEST_CHROMIUM ? {executablePath: process.env.NOVACO_TEST_CHROMIUM} : {});
 t.after(async () => { await browser.close(); await app.close(); await fs.rm(dir, {recursive: true, force: true}); });
 const errors = [];
 const open = async (width, height) => {
  const context = await browser.newContext({viewport: {width, height}});
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.dismiss());
  await page.goto(url);
  return {context, page};
 };
 const shot = async (page, name) => {
  await page.evaluate(() => document.querySelectorAll('#lp, input[type=password]').forEach(el => { el.value = ''; }));
  await page.waitForTimeout(500);
  await page.screenshot({path: path.join(shots, name)});
 };
 const sign = async (page, user) => {
  await page.locator('header [data-a=login]').click();
  await page.fill('#lu', user);
  await page.fill('#lp', password);
  await page.locator('[data-a=dologin]').click();
  await page.waitForFunction(() => ME && S.v !== 'login');
 };
 const quiet = page => page.waitForFunction(() => !r4Saving && !r4Queued);
 const saved = async page => {
  await quiet(page);
  const toast = await page.locator('#toasts').innerText().catch(() => '');
  assert.doesNotMatch(toast, /انجام نشد|مجاز نیست|تغییر کرده|شناخته نیست/);
  await page.evaluate(() => { const box = document.querySelector('#toasts'); if (box) box.textContent = ''; });
 };
 const cur = page => page.evaluate(() => currentCase() && currentCase().cur);
 const at = async (page, id, step) => {
  await page.waitForFunction(([caseId, stepId]) => DB.cases.find(item => item.id === caseId)?.cur === stepId, [id, step]);
 };
 const show = async (page, id) => {
  await page.waitForFunction(() => ME);
  await page.evaluate(caseId => go(ME === 'admin' || ST() ? 'acase' : 'case', {c: caseId}), id);
  await page.waitForFunction(caseId => currentCase()?.id === caseId, id);
 };
 const fill = async (page, values, root = '') => {
  for (const [key, value] of Object.entries(values)) {
   const field = page.locator(`${root} .fld[data-fk="${key}"] input, ${root} .fld[data-fk="${key}"] textarea, ${root} .fld[data-fk="${key}"] select`).first();
   if (await field.evaluate(el => el.tagName === 'SELECT')) await field.selectOption(value);
   else await field.fill(value);
  }
 };
 const done = async page => { await page.locator('.act [data-a=ado]').click(); await saved(page); };
 let clock = 8;
 const meet = async page => {
  clock += 1;
  await page.locator('#md').evaluate(el => { el.value = '1405/09/28'; });
  await page.locator('.act [data-part=from]').fill(String(clock).padStart(2, '0') + ':00');
  await page.locator('.act [data-part=to]').fill(String(clock + 1).padStart(2, '0') + ':00');
  await page.locator('#mp').fill('دفتر نواکو');
  await page.locator('[data-a=mset]').click();
  await saved(page);
  await done(page);
 };
 const activate = async page => {
  await page.waitForFunction(() => S.v === 'terms');
  await page.locator('[data-a=termsopen]').click();
  await page.locator('[data-a=termsread]').click();
  await page.locator('#terms-accept').check();
  await page.locator('[data-a=termsactivate]').click();
  await page.waitForFunction(() => S.v === 'exp');
 };
 const upload = async (page, caseId, name = 'sample.pdf') => {
  await page.reload();
  await page.waitForFunction(id => (DB.cases.find(item => item.id === id)?.team || []).includes(ME), caseId);
  const box = page.locator(`[data-c="${caseId}"]`);
  await box.locator('input[type=file]').setInputFiles({name, mimeType: 'application/pdf', buffer: await fs.readFile(pdf)});
  await page.waitForFunction(id => document.querySelector(`[data-c="${id}"] input[type=file]`)?.dataset.bid, caseId);
  await box.locator('[data-a=xsend]').click();
  await saved(page);
 };
 const stored = id => JSON.parse(app.db.prepare('SELECT data FROM cases WHERE id=?').pluck().get(id));
 const logs = id => app.db.prepare('SELECT data FROM case_log WHERE case_id=? ORDER BY seq').all(id).map(row => JSON.parse(row.data));

 const company = await open(1280, 900);
 await sign(company.page, 'qa-flow');
 await company.page.locator('[data-a=start][data-s=need]').click();
 await company.page.waitForSelector('[data-fk="nd1_0"]');
 await fill(company.page, {
  nd1_0: 'نیاز خط مونتاژ شیرهای سرچاهی WET-17',
  nd1_1: 'فرایند آزمون فشار و مسئله نشتی در شیفت شب.',
  liaison_name: 'نسترن کاویانی',
  liaison_mob: '09125556677'
 });
 await company.page.locator('.fld[data-fk="nd1_2"] [data-part=from]').fill('08:00');
 await company.page.locator('.fld[data-fk="nd1_2"] [data-part=to]').fill('11:30');
 await company.page.locator('[data-a=ufrm]').click();
 await saved(company.page);
 const caseId = await company.page.evaluate(() => currentCase().id);
 assert.equal(await cur(company.page), 'n2');
 await shot(company.page, 'desktop-submitted-history.png');
 await company.page.locator('header [data-a=inbox]').first().click();
 await company.page.waitForFunction(() => S.v === 'inbox');
 assert.match(await company.page.locator('body').innerText(), /نیازسنجی/);
 await shot(company.page, 'desktop-inbox.png');

 const staff = await open(1280, 900);
 await sign(staff.page, 'qa-staff');
 await staff.page.locator(`[data-a=acase][data-c="${caseId}"]`).click();
 await staff.page.waitForSelector('.act [data-a=ado]');
 await shot(staff.page, 'desktop-staff-history.png');
 await done(staff.page);
 await at(staff.page, caseId, 'nVisitFirst');
 assert.equal(app.db.prepare("SELECT cur FROM cases WHERE id='c-old-flight'").pluck().get(), 'n12');
 assert.equal(app.db.prepare("SELECT cur FROM cases WHERE id='c-old-done'").pluck().get(), 'xok');
 assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM case_log WHERE case_id=?').get('c-old-flight').n, 1);
 await meet(staff.page);
 await at(staff.page, caseId, 'nVisitDone');
 await done(staff.page);
 await at(staff.page, caseId, 'n4');

 const admin = await open(1280, 900);
 admin.page.removeAllListeners('dialog');
 admin.page.on('dialog', async dialog => {
  const message = dialog.message();
  if (message.includes('راه‌اندازی')) await dialog.accept(setupToken);
  else if (message.includes('رمز')) await dialog.accept(adminPassword);
  else await dialog.dismiss();
 });
 await admin.page.locator('[data-a=adminlogin]').click();
 await admin.page.waitForFunction(() => ME === 'admin');
 await admin.page.locator('[data-a=atab][data-t=ex]').click();
 await admin.page.waitForSelector('[data-a=expmake]');
 await shot(admin.page, 'desktop-admin-expert-form.png');
 const makeExpert = async (user, name, mobile) => {
  await fill(admin.page, {
   honorific: 'جناب آقای', title_prefix: 'دکتر', name, mob: mobile, mail: user + '@example.test',
   specialty: 'بازرسی شیرهای صنعتی', degree: 'دکتری', org: 'دانشگاه نمونه', faculty: 'فنی',
   rank: 'استادیار', user, pw: password
  });
  await admin.page.locator('[data-a=expmake]').click();
  await admin.page.waitForFunction(value => DB.experts.some(item => item.user === value), user);
 };
 await makeExpert('spec-one', 'متخصص شماره ۱', '09120001001');
 await makeExpert('spec-two', 'متخصص شماره ۲', '09120001002');
 await makeExpert('spec-out', 'متخصص بدون تیم', '09120001003');
 await shot(admin.page, 'desktop-admin-experts.png');

 await staff.page.reload();
 await show(staff.page, caseId);
 await staff.page.waitForSelector('.tm');
 await staff.page.locator('.opt', {hasText: 'متخصص شماره ۱'}).locator('input').check();
 await staff.page.locator('.opt', {hasText: 'متخصص شماره ۲'}).locator('input').check();
 await staff.page.locator('#glink').fill('https://ble.ir/join/qa-need-02');
 await shot(staff.page, 'desktop-team.png');
 await staff.page.locator('[data-a=ateam]').click();
 await saved(staff.page);
 await at(staff.page, caseId, 'n4b');
 await staff.page.reload();
 await show(staff.page, caseId);
 assert.equal(await cur(staff.page), 'n4b');
 await done(staff.page);
 await at(staff.page, caseId, 'n5');
 await meet(staff.page);
 await at(staff.page, caseId, 'n3');
 await done(staff.page);
 await at(staff.page, caseId, 'n5b');

 const phone = await open(390, 844);
 await sign(phone.page, 'qa-flow');
 await phone.page.locator(`[data-a=case][data-c="${caseId}"]`).click();
 await phone.page.waitForFunction(id => currentCase()?.id === id, caseId);
 assert.match(await phone.page.locator('body').innerText(), /در حال بررسی توسط نواکو/);
 assert.equal(await phone.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
 await shot(phone.page, 'phone-hidden-step.png');

 await meet(staff.page);
 await at(staff.page, caseId, 'n8');
 await shot(staff.page, 'desktop-optional-meeting.png');
 const one = await open(1280, 900);
 const two = await open(1280, 900);
 await sign(one.page, 'spec-one');
 await activate(one.page);
 await sign(two.page, 'spec-two');
 await activate(two.page);
 const outsider = await open(1280, 900);
 await sign(outsider.page, 'spec-out');
 await activate(outsider.page);
 assert.match(await outsider.page.locator('body').innerText(), /هنوز در تیمی قرار نگرفته‌اید/);
 assert.equal(await outsider.page.locator('[data-a=xsend]').count(), 0);
 await shot(outsider.page, 'desktop-unassigned-expert.png');
 await upload(one.page, caseId, 'needs-first-one.pdf');
 await upload(two.page, caseId, 'needs-first-two.pdf');
 await at(staff.page, caseId, 'n9');
 const firstNeedFiles = logs(caseId).filter(item => item.s === 'n8' && item.file).map(item => item.file);
 assert.equal(firstNeedFiles.length, 2);
 await upload(one.page, caseId, 'rfp-draft-one.pdf');
 await upload(two.page, caseId, 'rfp-draft-two.pdf');
 await at(staff.page, caseId, 'n10');
 await staff.page.reload();
 await show(staff.page, caseId);
 await shot(staff.page, 'desktop-review.png');
 await staff.page.locator('[data-a=adec][data-i="1"]').click();
 await saved(staff.page);
 await at(staff.page, caseId, 'n8');
 assert.equal(stored(caseId).xs?.n8, undefined);
 assert.equal(stored(caseId).xs?.n9, undefined);
 assert.equal(firstNeedFiles.every(file => logs(caseId).some(item => item.file === file)), true);
 await staff.page.reload();
 await show(staff.page, caseId);
 // Only the main administrator returns a request to an earlier step; experts ask for it with a ticket.
 const version=await staff.page.evaluate(id=>DB.cases.find(c=>c.id===id).version,caseId);
 const back=(cookie,payload)=>app.inject({method:'POST',url:'/api/cases/'+caseId+'/step-back',payload,headers:{'x-novaco':'1',cookie}});
 const cookieOf=async page=>(await page.context().cookies()).filter(c=>c.name==='novaco_session').map(c=>c.name+'='+c.value).join();
 const adminLogin=await app.inject({method:'POST',url:'/api/login',payload:{username:'admin',password:adminPassword},headers:{'x-novaco':'1'}});
 const boss=adminLogin.headers['set-cookie'].split(';')[0];
 assert.equal((await back(await cookieOf(company.page),{version,to:'n10',reason:'آزمایش'})).statusCode,403);
 assert.equal((await back(await cookieOf(staff.page),{version,to:'n10',reason:'آزمایش'})).statusCode,403);
 assert.equal((await back(boss,{version:version-1,to:'n10',reason:'آزمایش'})).statusCode,409);
 assert.equal((await back(boss,{version,to:'n10',reason:'   '})).statusCode,400);
 assert.equal((await back(boss,{version,to:'n14',reason:'آزمایش'})).statusCode,409);
 assert.equal(await staff.page.locator('[data-a=stepback]').count(),0);
 assert.equal((await back(boss,{version,to:'n10',reason:'دلیل داخلی آزمایش'})).statusCode,200);
 await at(staff.page,caseId,'n10');
 assert.equal(Object.keys(stored(caseId).xs.n8).length,2);
 assert.equal(Object.keys(stored(caseId).xs.n9).length,2);
 assert.ok(logs(caseId).some(item=>item.internal&&item.txt.includes('دلیل داخلی آزمایش')));
 assert.equal((await back(boss,{version,to:'n10',reason:'تکرار'})).statusCode,409);
 const companyState=await (await company.page.request.get(new URL('/api/state',company.page.url()).href)).json();
 assert.doesNotMatch(JSON.stringify(companyState),/دلیل داخلی آزمایش|decisionUndo|backTo/);
 await staff.page.setViewportSize({width:1280,height:900});
 await staff.page.locator('[data-a=adec][data-i="1"]').click();
 await saved(staff.page);
 await at(staff.page,caseId,'n8');
 await staff.page.reload();
 await show(staff.page, caseId);
 assert.match(await staff.page.locator('body').innerText(), /اصلاح توسط متخصصین|فهرست نیازها/);
 await shot(staff.page, 'desktop-specialist-return.png');
 await upload(one.page, caseId, 'needs-revised-one.pdf');
 await upload(two.page, caseId, 'needs-revised-two.pdf');
 await at(staff.page, caseId, 'n9');
 await upload(one.page, caseId, 'rfp-revised-one.pdf');
 await upload(two.page, caseId, 'rfp-revised-two.pdf');
 await at(staff.page, caseId, 'n10');
 await staff.page.reload();
 await show(staff.page, caseId);
 await staff.page.locator('[data-a=adec][data-i="0"]').click();
 await saved(staff.page);
 await at(staff.page, caseId, 'n11');
 assert.equal((await back(boss,{version:stored(caseId).version??app.db.prepare('SELECT version FROM cases WHERE id=?').pluck().get(caseId),to:'n10',reason:'تأیید آزمایشی اشتباه'})).statusCode,200);
 await at(staff.page,caseId,'n10');
 await staff.page.locator('[data-a=adec][data-i="0"]').click();
 await saved(staff.page);
 await at(staff.page,caseId,'n11');
 await done(staff.page);
 await at(staff.page, caseId, 'n12');
 await meet(staff.page);
 await at(staff.page, caseId, 'n13');
 await done(staff.page);
 await at(staff.page, caseId, 'n14');
 await done(staff.page);
 await at(staff.page, caseId, 'n15');
 await company.page.reload();
 await show(company.page, caseId);
 await company.page.locator('[data-a=udec][data-i="1"]').click();
 await saved(company.page);
 await at(company.page, caseId, 'n9');
 assert.equal(stored(caseId).xs?.n9, undefined);
 assert.equal(logs(caseId).some(item => item.txt === 'رد — اصلاح' || item.s === 'n15'), true);
 await shot(company.page, 'desktop-company-return.png');
 await phone.page.reload();
 await show(phone.page, caseId);
 await shot(phone.page, 'phone-company-return.png');
 await upload(one.page, caseId, 'rfp-returned-one.pdf');
 await upload(two.page, caseId, 'rfp-returned-two.pdf');
 await at(staff.page, caseId, 'n10');
 await staff.page.reload();
 await show(staff.page, caseId);
 await staff.page.locator('[data-a=adec][data-i="0"]').click();
 await saved(staff.page);
 for (const step of ['n11', 'n12', 'n13', 'n14', 'n15']) {
  await at(staff.page, caseId, step);
  if (step === 'n12') await meet(staff.page);
  else if (step !== 'n15') await done(staff.page);
 }
 await company.page.reload();
 await show(company.page, caseId);
 await company.page.locator('[data-a=udec][data-i="0"]').click();
 await saved(company.page);
 await at(company.page, caseId, 'n16');
 await upload(one.page, caseId, 'rfp-final-one.pdf');
 await upload(two.page, caseId, 'rfp-final-two.pdf');
 await at(staff.page, caseId, 'n17');
 await staff.page.reload();
 await show(staff.page, caseId);
 await done(staff.page);
 await at(staff.page, caseId, 'xok');
 await company.page.reload();
 await show(company.page, caseId);
 assert.match(await company.page.locator('body').innerText(), /RFPهای نهایی/);
 const history = company.page.locator('summary', {hasText: 'مراحل انجام‌شده'});
 if (await history.count()) await history.first().click();
 await company.page.locator('a[download="rfp-final-one.pdf"]').first().scrollIntoViewIfNeeded();
 assert.equal(await company.page.locator('a[download="rfp-final-one.pdf"]').count() > 0, true);
 assert.equal(await company.page.locator('a[download="rfp-final-two.pdf"]').count() > 0, true);
 assert.match(await company.page.locator('body').innerText(), /نیاز خط مونتاژ شیرهای سرچاهی WET-17/);
 const finalFiles = app.db.prepare("SELECT id, name FROM files WHERE case_id=? AND name IN ('rfp-final-one.pdf','rfp-final-two.pdf')").all(caseId);
 assert.equal(finalFiles.length, 2);
 for (const file of finalFiles) {
  const download = await company.page.request.get(url + '/api/files/' + file.id);
  assert.equal(download.status(), 200);
  assert.match((await download.body()).toString(), /%PDF/);
 }
 await shot(company.page, 'desktop-final.png');
 await company.page.locator('header [data-a=inbox]').first().click();
 await company.page.waitForFunction(() => S.v === 'inbox');
 assert.match(await company.page.locator('body').innerText(), /نیازسنجی/);
 await shot(company.page, 'desktop-delivery-inbox.png');
 await show(company.page, caseId);
 await company.page.locator('[data-a=dash]').first().click();
 await company.page.locator('[data-a=start][data-s=need]').click();
 await company.page.waitForFunction(id => currentCase() && currentCase().id !== id && currentCase().cur === 'n1', caseId);
 const created = await company.page.evaluate(() => currentCase().id);
 assert.notEqual(created, caseId);
 await shot(company.page, 'desktop-new-request.png');
 await phone.page.setViewportSize({width: 390, height: 844});
 await phone.page.reload();
 await show(phone.page, caseId);
 const phoneHistory = phone.page.locator('summary', {hasText: 'مراحل انجام‌شده'});
 if (await phoneHistory.count()) await phoneHistory.first().click();
 await phone.page.locator('a[download="rfp-final-one.pdf"]').first().scrollIntoViewIfNeeded();
 assert.equal(await phone.page.locator('a[download="rfp-final-one.pdf"]').count() > 0, true);
 assert.equal(await phone.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
 await shot(phone.page, 'phone-final.png');
 await company.page.reload();
 await show(company.page, caseId);
 assert.equal(await company.page.evaluate(id => DB.cases.find(item => item.id === id)?.cur, caseId), 'xok');
 assert.equal(app.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get(caseId), 'xok');
 assert.equal(await company.page.locator('a[download="rfp-final-one.pdf"]').count() > 0, true);

 const skipId = 'c-skip-meet';
 app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(skipId, 'need', 'u-flow', 'n5b', JSON.stringify({
  vis: ['n1', 'n5b'], d: {n1: {nd1_0: 'پرونده رد شدن جلسه اختیاری'}}, dr: {}, xs: {}, ready: {}, thread: {}, docs: {}
 }), now, now);
 app.db.prepare('INSERT INTO case_participants VALUES(?,?,?)').run(skipId, 'u-flow', 'owner');
 const team = app.db.prepare("SELECT account_id FROM case_participants WHERE case_id=? AND relation='team'").all(caseId);
 for (const member of team) app.db.prepare('INSERT INTO case_participants VALUES(?,?,?)').run(skipId, member.account_id, 'team');
 await staff.page.reload();
 await show(staff.page, skipId);
 await staff.page.locator('[data-a=skipMeet]').click();
 await saved(staff.page);
 await at(staff.page, skipId, 'n8');
 assert.equal(app.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get(caseId), 'xok');
 await shot(staff.page, 'desktop-optional-skip.png');

 const faculty = await open(1280, 900);
 await sign(faculty.page, 'qa-fac');
 assert.equal(await faculty.page.evaluate(id => DB.cases.some(item => item.id === id), caseId), false);
 await faculty.page.evaluate(id => go('case', {c: id}), caseId);
 assert.doesNotMatch(await faculty.page.locator('#app').innerText(), /WET-17/);
 await shot(faculty.page, 'desktop-faculty-hidden.png');
 assert.deepEqual(errors, []);
 await company.context.close(); await staff.context.close(); await admin.context.close();
 await phone.context.close(); await one.context.close(); await two.context.close();
 await outsider.context.close(); await faculty.context.close();
});
