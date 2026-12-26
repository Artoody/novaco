'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');
require('../auto-review');
const {createApp} = require('../../server');
const {addAccount, passwordHash} = require('../../server/auth');

const password = 'needs-local-fixture';
const shots = path.join(__dirname, '../../reports/needs-assessment-shots');

test('needs assessment survives login and keeps the existing gates', async (t) => {
 const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'novaco-need-login-'));
 const app = await createApp({directory: dir, env: {}, jobs: false});
 const url = await app.listen({host: '127.0.0.1', port: 0});
 const hash = await passwordHash(password);
 const add = (id, username, role, data, status = 'active', kind = 'user') => addAccount(app.db, {
  id, username, kind, role, name: data.name, passwordHash: hash, status, data: kind === 'user' ? {pts: 20, ...data} : data
 });
 add('u-inv-01', 'inv-01', 'sub', {name: 'شرکت سرمایه‌گذاری نمونه', s2: 1, prof: {done: 1}, pts: 20});
 add('u-inv-gate', 'inv-gate', 'sub', {name: 'شرکت با سرمایه‌گذاری الزامی', s2: 1, prof: {done: 1}, mand: {inv: 1}});
 add('u-gate-api', 'inv-gate-api', 'sub', {name: 'شرکت درگاه سرویس', s2: 1, prof: {done: 1}, mand: {inv: 1}});
 add('u-fac', 'fac-need', 'fac', {name: 'عضو نمونه', prof: {done: 1}, fst: 'ok'});
 add('u-nos2', 'sub-nos2', 'sub', {name: 'شرکت بدون پرونده', prof: {}});
 add('u-nos2-api', 'sub-nos2-api', 'sub', {name: 'شرکت بدون پرونده سرویس', prof: {}});
 add('u-kb-wait', 'kb-wait', 'kb', {name: 'دانش‌بنیان در انتظار', s2: 1, ast: 'wait', prof: {done: 1}}, 'pending');
 add('u-kb-api', 'kb-api', 'kb', {name: 'دانش‌بنیان سرویس', s2: 1, ast: 'wait', prof: {done: 1}}, 'pending');
 add('u-inv-api', 'inv-api', 'sub', {name: 'شرکت سرویس نیازسنجی', s2: 1, prof: {done: 1}});
 add('s-need', 'need-staff', 'unit', {name: 'کارشناس ناظر', perm: {}}, 'active', 'staff');
 const browser = await chromium.launch(process.env.NOVACO_TEST_CHROMIUM ? {executablePath: process.env.NOVACO_TEST_CHROMIUM} : {});
 t.after(async () => { await browser.close(); await app.close(); await fs.rm(dir, {recursive: true, force: true}); });
 await fs.mkdir(shots, {recursive: true});
 const shot = name => path.join(shots, name);
 const errors = [];
 const page = await browser.newPage({viewport: {width: 1280, height: 900}});
 page.setDefaultTimeout(20000);
 page.on('pageerror', error => errors.push(error.message));
 const needCard = () => page.locator('details.r4-svc').filter({hasText: 'نیازسنجی'}).first();
 const openNeed = async () => {
  const card = needCard();
  await card.locator('summary').click();
  await card.locator('[data-a=svc][data-s=need]').click();
 };
 const sign = async (user, pw = password) => {
  await page.fill('#lu', user);
  await page.fill('#lp', pw);
  await page.locator('[data-a=dologin]').click();
 };
 const logout = async () => {
  await page.locator('.account-menu summary').click();
  await page.locator('.account-menu [data-a=out]').click();
  await page.waitForFunction(() => !ME && S.v === 'home');
 };
 const needCount = () => page.evaluate(() => DB.cases.filter(c => c.svc === 'need' && c.uid === U()?.id).length);

 await page.goto(url);
 await page.locator('details.r4-svc').first().waitFor();
 assert.equal(await page.locator('details.r4-svc [data-a=login]').count(), 0);
 assert.equal(await page.locator('.hc-main[data-a=login]').count(), 1);
 await page.evaluate(() => sessionStorage.setItem('np-svc', '{"k":"https://evil.example"}'));
 await page.reload();
 await page.locator('details.r4-svc').first().waitFor();
 assert.equal(await page.evaluate(() => sessionStorage.getItem('np-svc')), null);
 assert.equal(await page.evaluate(() => location.origin + location.pathname), new URL(url).origin + new URL(url).pathname);

 await page.locator('header [data-a=login]').click();
 await page.waitForSelector('#lu');
 assert.equal(await page.locator('[data-intent]').count(), 0);
 await sign('INV-01');
 await page.waitForFunction(() => S.v === 'dash' && U()?.user === 'inv-01');
 assert.equal(await needCount(), 0);
 await logout();

 await openNeed();
 await page.waitForSelector('[data-intent=need]');
 assert.match(await page.locator('[data-intent=need]').innerText(), /نیازسنجی/);
 await page.fill('#lu', 'INV-01');
 await page.screenshot({path: shot('02-login-intent.png')});
 await sign('INV-01', 'wrong-password-00');
 await page.getByText('نام کاربری یا رمز اشتباه است').first().waitFor();
 assert.equal(await page.locator('[data-intent=need]').count(), 1);
 await page.reload();
 await page.waitForSelector('[data-intent=need]');
 await page.goBack();
 await page.waitForFunction(() => S.v === 'home');
 assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('np-svc')).k), 'need');
 await page.goForward();
 await page.waitForSelector('[data-intent=need]');
 await needCard().scrollIntoViewIfNeeded().catch(() => {});
 await sign('INV-01');
 await page.waitForFunction(() => S.v === 'case' && currentCase()?.svc === 'need' && currentCase()?.cur === 'n1' && currentCase()?.version);
 const caseId = await page.evaluate(() => currentCase().id);
 assert.equal(await needCount(), 1);
 assert.match(await page.locator('main').innerText(), /درخواست \/ تشکیل پرونده نیازسنجی/);
 await page.screenshot({path: shot('03-need-form-desktop.png')});

 await page.locator('header .brand').click();
 await page.waitForFunction(() => S.v === 'dash');
 await page.locator('.svc').filter({hasText: 'نیازسنجی'}).locator('[data-a=start][data-s=need]').click();
 await page.waitForFunction(id => currentCase()?.id === id && currentCase()?.cur === 'n1', caseId);
 assert.equal(await needCount(), 1);

 await page.locator('.account-menu summary').click();
 await page.locator('.account-menu .nl[data-a=account]').click();
 await page.waitForFunction(() => S.v === 'account');
 await page.locator('[data-a=svc][data-s=need]').click();
 await page.waitForFunction(id => currentCase()?.id === id, caseId);
 assert.equal(await needCount(), 1);

 await page.locator('.account-menu summary').click();
 await page.locator('.account-menu [data-a=home]').click();
 await page.waitForFunction(() => S.v === 'home');
 await needCard().scrollIntoViewIfNeeded();
 await page.screenshot({path: shot('01-home-need-desktop.png')});
 await openNeed();
 await page.waitForFunction(id => currentCase()?.id === id && currentCase()?.cur === 'n1', caseId);
 assert.equal(await needCount(), 1);
 await page.goBack();
 await page.waitForFunction(() => S.v === 'home' || S.v === 'dash' || S.v === 'account');
 assert.equal(await needCount(), 1);
 await logout();
 assert.equal(await page.evaluate(() => sessionStorage.getItem('np-svc')), null);

 await page.evaluate(() => sessionStorage.setItem('np-svc', JSON.stringify({k: 'need', uid: 'other-user'})));
 await openNeed();
 await page.waitForSelector('#lu');
 await sign('INV-01');
 await page.waitForFunction(() => S.v === 'dash' && U()?.user === 'inv-01');
 assert.equal(await needCount(), 1);
 assert.equal(await page.evaluate(() => sessionStorage.getItem('np-svc')), null);
 await logout();

 await openNeed();
 await sign('fac-need');
 await page.getByText('این خدمت برای نقش «عضو هیئت علمی» در دسترس نیست').first().waitFor();
 await page.waitForFunction(() => S.v === 'dash' && U()?.role === 'fac');
 assert.equal(app.db.prepare("SELECT COUNT(*) FROM cases WHERE svc='need'").pluck().get(), 1);
 assert.equal(app.db.prepare("SELECT COUNT(*) FROM cases WHERE svc='need' AND owner_id='u-fac'").pluck().get(), 0);
 assert.equal(await page.evaluate(() => sessionStorage.getItem('np-svc')), null);
 await page.screenshot({path: shot('07-faculty-block.png')});
 await logout();

 await openNeed();
 await sign('need-staff');
 await page.getByText('نیازسنجی» برای این حساب در دسترس نیست').first().waitFor();
 await page.waitForFunction(() => S.v === 'admin');
 assert.equal(await page.evaluate(() => sessionStorage.getItem('np-svc')), null);
 await page.locator('.account-menu summary').click();
 await page.locator('.account-menu [data-a=out]').click();
 await page.waitForFunction(() => !ME && S.v === 'home');

 await openNeed();
 await sign('inv-gate');
 await page.waitForFunction(() => S.v === 'case' && currentCase()?.svc === 'need' && currentCase()?.cur === 'n1' && currentCase()?.version);
 assert.equal(await page.evaluate(() => sessionStorage.getItem('np-svc')), null);
 assert.equal(await page.evaluate(() => DB.cases.filter(c => c.uid === U().id && c.svc === 'need').length), 1);
 await page.screenshot({path: shot('06-gate-mandatory.png')});
 await logout();

 await openNeed();
 await sign('sub-nos2');
 await page.waitForFunction(() => S.v === 's2gate' && !!document.querySelector('[data-intent-note=need]'));
 assert.match(await page.locator('[data-intent-note=need]').innerText(), /اطلاعات شرکت/);
 await page.screenshot({path: shot('08-profile-s2.png')});
 const nos2 = JSON.parse(app.db.prepare('SELECT data FROM accounts WHERE id=?').pluck().get('u-nos2'));
 nos2.s2 = 1;
 app.db.prepare('UPDATE accounts SET data=? WHERE id=?').run(JSON.stringify(nos2), 'u-nos2');
 await page.reload();
 await page.waitForFunction(() => S.v === 'case' && currentCase()?.svc === 'need' && currentCase()?.cur === 'n1' && U()?.user === 'sub-nos2');
 await logout();

 await openNeed();
 await sign('kb-wait');
 await page.waitForFunction(() => S.v === 'wait' && !!document.querySelector('[data-intent-note=need]'));
 assert.match(await page.locator('[data-intent-note=need]').innerText(), /تأیید/);
 assert.equal(await page.evaluate(() => DB.cases.filter(c => c.svc === 'need' && c.uid === 'u-kb-wait').length), 0);
 const kb = JSON.parse(app.db.prepare('SELECT data FROM accounts WHERE id=?').pluck().get('u-kb-wait'));
 kb.ast = 'ok';
 app.db.prepare("UPDATE accounts SET status='active', data=? WHERE id=?").run(JSON.stringify(kb), 'u-kb-wait');
 await page.reload();
 await page.waitForFunction(() => S.v === 'case' && currentCase()?.svc === 'need' && currentCase()?.uid === 'u-kb-wait' && currentCase()?.cur === 'n1');
 await logout();

 const mobile = await browser.newPage({viewport: {width: 390, height: 844}});
 mobile.setDefaultTimeout(20000);
 mobile.on('pageerror', error => errors.push('mobile ' + error.message));
 await mobile.goto(url);
 await mobile.locator('details.r4-svc').first().waitFor();
 const card = mobile.locator('details.r4-svc').filter({hasText: 'نیازسنجی'}).first();
 await card.locator('summary').click();
 await mobile.screenshot({path: shot('04-home-mobile.png')});
 await card.locator('[data-a=svc][data-s=need]').click();
 await mobile.waitForSelector('[data-intent=need]');
 await mobile.fill('#lu', 'INV-01');
 await mobile.fill('#lp', password);
 await mobile.locator('[data-a=dologin]').click();
 await mobile.waitForFunction(id => S.v === 'case' && currentCase()?.id === id && currentCase()?.cur === 'n1', caseId);
 assert.equal(await mobile.evaluate(() => DB.cases.filter(c => c.svc === 'need' && c.uid === U().id).length), 1);
 assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
 await mobile.screenshot({path: shot('05-need-mobile.png')});
 await mobile.close();

 const cookieFor = async user => {
  const login = await app.inject({method: 'POST', url: '/api/login', headers: {'x-novaco': '1'}, payload: {username: user, password}});
  assert.equal(login.statusCode, 200, login.body);
  return login.headers['set-cookie'].split(';')[0];
 };
 const postCase = async (user, id, uid) => app.inject({
  method: 'PATCH', url: '/api/records',
  headers: {cookie: await cookieFor(user), 'x-novaco': '1', 'content-type': 'application/json'},
  payload: {records: [{collection: 'cases', id, version: 0, data: {svc: 'need', uid, cur: 'n1'}}]}
 });
 const fac = await postCase('fac-need', 'c-fac-need', 'u-fac');
 assert.equal(fac.statusCode, 403);
 assert.equal(fac.json().error, 'service_unavailable');
 const gated = await postCase('inv-gate-api', 'c-gate-api', 'u-gate-api');
 assert.equal(gated.statusCode, 200, gated.body);
 const bare = await postCase('sub-nos2-api', 'c-nos2-api', 'u-nos2-api');
 assert.equal(bare.statusCode, 403);
 assert.equal(bare.json().error, 'profile_required');
 const waiting = await postCase('kb-api', 'c-kb-api', 'u-kb-api');
 assert.equal(waiting.statusCode, 403);
 assert.equal(waiting.json().error, 'approval_required');
 const ok = await postCase('inv-api', 'c-api-need', 'u-inv-api');
 assert.equal(ok.statusCode, 200, ok.body);
 assert.equal(app.db.prepare("SELECT cur FROM cases WHERE id='c-api-need'").pluck().get(), 'n1');
 assert.deepEqual(errors, []);
});
