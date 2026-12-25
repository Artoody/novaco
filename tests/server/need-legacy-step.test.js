'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {createApp} = require('../../server');
const {addAccount, passwordHash} = require('../../server/auth');
const {SV, canonicalStep} = require('../../server/policy');

const password = 'legacy-step-fixture';

test('retired need steps canonicalize and an unknown tax step does not abort the transaction with a 500', async (t) => {
 const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'novaco-legacy-step-'));
 const app = await createApp({directory: dir, env: {}, jobs: false});
 t.after(async () => { await app.close(); await fs.rm(dir, {recursive: true, force: true}); });
 const hash = await passwordHash(password);
 const add = (id, username, role, data, kind = 'user') => addAccount(app.db, {
  id, username, kind, role, name: data.name, passwordHash: hash, status: 'active',
  data: kind === 'user' ? {s2: 1, pts: 20, prof: {done: 1}, ...data} : data
 });
 add('u-co', 'legacy-co', 'sub', {name: 'شرکت گام قدیمی'});
 add('s-need', 'legacy-staff', 'unit', {name: 'کارشناس نیازسنجی', perm: {need: 'expert', tax: 'expert'}}, 'staff');
 assert.equal(canonicalStep('need', 'n11b'), 'n12');
 assert.equal(canonicalStep('need', 'n17b'), 'xok');
 assert.equal(canonicalStep('need', 'n2'), 'n2');
 assert.equal(canonicalStep('tax', 'xrej'), 'xrej');
 assert.equal(SV.tax.st.some(step => step.id === 'xrej'), false);
 assert.equal(SV.need.st.some(step => step.id === 'n11b' || step.id === 'n17b'), false);

 const now = new Date().toISOString();
 const fileId = 'file-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01';
 const insert = (id, svc, owner, cur, data) => {
  app.db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id, svc, owner, cur, JSON.stringify(data), now, now);
  app.db.prepare('INSERT INTO case_participants VALUES(?,?,?)').run(id, owner, 'owner');
 };
 const log = (id, step, text) => app.db.prepare('INSERT INTO case_log VALUES(?,?,?,?,?,?)').run(
  id, 1, step, 'u-co', now, JSON.stringify({s: step, st: step, who: 'شرکت گام قدیمی', txt: text, at: now}));
 insert('c-flight', 'need', 'u-co', 'n11b', {
  vis: ['n1', 'n11b'], d: {n1: {nd1_0: 'موضوع نگهداری‌شده', brief: fileId}},
  dr: {n1: {nd1_0: 'پیش‌نویس نگهداری‌شده'}}, xs: {}, ready: {}, thread: {}, docs: {brief: fileId}
 });
 insert('c-done', 'need', 'u-co', 'n17b', {
  vis: ['n1', 'n17b'], d: {n1: {nd1_0: 'پرونده تمام‌شده'}}, dr: {}, xs: {}, ready: {}, thread: {}, docs: {}
 });
 insert('c-live', 'need', 'u-co', 'n2', {
  vis: ['n1', 'n2'], d: {n1: {nd1_0: 'پرونده جاری'}}, dr: {}, xs: {}, ready: {}, thread: {}, docs: {}
 });
 insert('c-tax-xrej', 'tax', 'u-co', 'xrej', {
  vis: ['xrej'], d: {t14: {tx_title: 'پروژه ساختگی رد شده'}}, dr: {}, xs: {}, ready: {}, thread: {}, docs: {}
 });
 log('c-flight', 'n11b', 'تاریخچه بازدید حفظ شود');
 log('c-done', 'n17b', 'تاریخچه ارسال نهایی حفظ شود');
 app.db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run(
  fileId, 'u-co', 'c-flight', 'brief.pdf', 'application/pdf', 12, 'abc', 'files/brief.pdf');

 const login = async user => {
  const response = await app.inject({method: 'POST', url: '/api/login', headers: {'x-novaco': '1'}, payload: {username: user, password}});
  assert.equal(response.statusCode, 200, response.body);
  return response.headers['set-cookie'].split(';')[0];
 };
 const patch = (cookie, records) => app.inject({
  method: 'PATCH', url: '/api/records',
  headers: {cookie, 'x-novaco': '1', 'content-type': 'application/json'},
  payload: {records}
 });
 const cur = id => app.db.prepare('SELECT cur,version,data FROM cases WHERE id=?').get(id);
 const logs = id => app.db.prepare('SELECT COUNT(*) AS n FROM case_log WHERE case_id=?').get(id).n;
 const staff = await login('legacy-staff');
 const company = await login('legacy-co');

 const skipped = await patch(staff, [{collection: 'cases', id: 'c-flight', version: 1, data: {cur: 'n13'}}]);
 assert.equal(skipped.statusCode, 403, skipped.body);
 assert.equal(cur('c-flight').cur, 'n11b');
 assert.equal(logs('c-flight'), 1);

 const mixed = await patch(staff, [
  {collection: 'cases', id: 'c-flight', version: 1, data: {cur: 'n12'}},
  {collection: 'cases', id: 'c-done', version: 1, data: {cur: 'xok'}},
  {collection: 'cases', id: 'c-live', version: 1, data: {cur: 'nVisitFirst', vis: ['n1', 'n2', 'nVisitFirst'], log: [{s: 'n2', txt: 'انجام شد', at: now}]}}
 ]);
 assert.equal(mixed.statusCode, 200, mixed.body);
 const flight = cur('c-flight');
 const flightData = JSON.parse(flight.data);
 assert.equal(flight.cur, 'n12');
 assert.equal(flightData.d.n1.nd1_0, 'موضوع نگهداری‌شده');
 assert.equal(flightData.d.n1.brief, fileId);
 assert.equal(flightData.dr.n1.nd1_0, 'پیش‌نویس نگهداری‌شده');
 assert.equal(flightData.docs.brief, fileId);
 assert.equal(logs('c-flight'), 1);
 assert.equal(app.db.prepare('SELECT case_id FROM files WHERE id=?').pluck().get(fileId), 'c-flight');
 const done = cur('c-done');
 assert.equal(done.cur, 'xok');
 assert.equal(JSON.parse(done.data).d.n1.nd1_0, 'پرونده تمام‌شده');
 assert.equal(logs('c-done'), 1);
 assert.equal(cur('c-live').cur, 'nVisitFirst');
 assert.equal(logs('c-live'), 1);

 const reloaded = await app.inject({method: 'GET', url: '/api/state', headers: {cookie: staff}});
 assert.equal(reloaded.statusCode, 200);
 const state = reloaded.json().state;
 assert.equal(state.cases.find(item => item.id === 'c-live').cur, 'nVisitFirst');
 assert.equal(state.cases.find(item => item.id === 'c-flight').cur, 'n12');
 assert.equal(state.cases.find(item => item.id === 'c-done').cur, 'xok');
 assert.equal(state.cases.find(item => item.id === 'c-tax-xrej').cur, 'xrej');

 const unknown = await patch(staff, [
  {collection: 'cases', id: 'c-tax-xrej', version: 1, data: {cur: 't2'}},
  {collection: 'cases', id: 'c-live', version: 2, data: {cur: 'nVisitDone'}}
 ]);
 assert.equal(unknown.statusCode, 409);
 assert.equal(unknown.json().error, 'unknown_step');
 assert.notEqual(unknown.statusCode, 500);
 assert.equal(cur('c-tax-xrej').cur, 'xrej');
 assert.equal(JSON.parse(cur('c-tax-xrej').data).d.t14.tx_title, 'پروژه ساختگی رد شده');
 assert.equal(cur('c-live').cur, 'nVisitFirst');

 const outsider = await patch(company, [{collection: 'cases', id: 'c-tax-xrej', version: 1, data: {cur: 't2'}}]);
 assert.equal(outsider.statusCode, 409);
 assert.equal(outsider.json().error, 'unknown_step');
 assert.equal(cur('c-tax-xrej').cur, 'xrej');
});
