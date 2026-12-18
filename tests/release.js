// R1: the release build (dist/novaco-portal.html) must carry no test shortcuts.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { readFileSync } = require('node:fs');

module.exports = async function runRelease(browser) {
  const file = path.join(__dirname, '..', 'dist', 'novaco-portal.html');
  const html = readFileSync(file, 'utf8');
  assert.equal(html.includes('const TEST_MODE=false;'), true, 'release flag');
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const dialogs = [];
  page.on('dialog', d => { const v = dialogs.shift(); v === undefined ? d.dismiss() : d.accept(v); });
  await page.goto(pathToFileURL(file).href);
  const r = {};

  // No sample subsidiary codes or sample calls; no «پر کردن نمونه» anywhere.
  r.seed = await page.evaluate(() => ({ subs: DB.subs.length, calls: DB.calls.length }));
  assert.deepEqual(r.seed, { subs: 0, calls: 0 });

  // Registration: the OTP is random and shown in the demo-SMS box; 1234 is refused.
  await page.click('[data-r=kb]');
  assert.equal(await page.locator('[data-a=fill]').count(), 0, 'no sample-fill button');
  await page.evaluate(() => sample($('.frm')));
  await page.fill('[data-k=user]', 'release-kb');
  await page.click('[data-a=termsopen]'); await page.click('[data-a=termsread]'); await page.check('#terms-accept');
  await page.click('[data-a=regsend]');
  await page.waitForFunction(() => S.v === 'otp');
  const body = await page.locator('main').innerText();
  assert.equal(/۱۲۳۴|1234/.test(body), false, 'no fixed OTP hint');
  const codes = await page.evaluate(() => ({ ...OTP_CODES }));
  for (const id of ['o1', 'o2', 'o3', 'o4']) if (await page.locator('#' + id).count()) await page.fill('#' + id, '1234');
  await page.fill('#oc', (await page.textContent('.cap')).trim());
  await page.click('[data-a=otpok]');
  assert.equal(await page.evaluate(() => S.v), 'otp', '1234 must be refused');
  for (const id of ['o1', 'o2', 'o3', 'o4']) if (await page.locator('#' + id).count()) await page.fill('#' + id, codes[id]);
  await page.click('[data-a=otpok]');
  await page.waitForFunction(() => S.v !== 'otp');
  r.registered = await page.evaluate(() => !!DB.users.find(u => u.user === 'release-kb'));
  assert.equal(r.registered, true);

  // Admin: no «admin» password; the first login sets a password, stored only as a hash.
  await page.evaluate(() => { setMe(null); go('home'); });
  dialogs.push('admin');
  await page.locator('[data-a=adminlogin]').first().click();
  await page.waitForTimeout(150);
  assert.notEqual(await page.evaluate(() => ME), 'admin', 'short password refused');
  dialogs.push('novaco-1405-pass', 'novaco-1405-pass');
  await page.locator('[data-a=adminlogin]').first().click();
  await page.waitForFunction(() => ME === 'admin');
  r.hash = await page.evaluate(() => /^[0-9a-f]{64}$/.test(DB.adminHash) && !JSON.stringify(DB).includes('novaco-1405-pass'));
  assert.equal(r.hash, true);
  assert.equal(await page.locator('[data-a=reset]').count(), 0, 'no demo-data reset in release');
  await page.evaluate(() => { setMe(null); go('home'); });
  dialogs.push('admin');
  await page.locator('[data-a=adminlogin]').first().click();
  await page.waitForTimeout(150);
  assert.notEqual(await page.evaluate(() => ME), 'admin', '«admin» is not a password in release');
  dialogs.push('novaco-1405-pass');
  await page.locator('[data-a=adminlogin]').first().click();
  await page.waitForFunction(() => ME === 'admin');

  assert.deepEqual(errors, []);
  await page.context().close();
  return r;
};
