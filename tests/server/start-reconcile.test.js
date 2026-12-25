'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {createApp} = require('../../server');
const {addAccount, passwordHash} = require('../../server/auth');

const password = 'start-reconcile-fixture';

test('service start allows access with reminders and requires Tax Credit onboarding', async (t) => {
 const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'novaco-start-'));
 const app = await createApp({directory: dir, env: {}, jobs: false});
 t.after(async () => { await app.close(); await fs.rm(dir, {recursive: true, force: true}); });
 const hash = await passwordHash(password);
 const add = (id, username, data) => addAccount(app.db, {
  id, username, kind: 'user', role: 'sub', name: data.name, passwordHash: hash, status: 'active', data: {s2: 1, pts: 20, ...data}
 });
 add('u-remind', 'remind-co', {name: 'شرکت یادآوری', mand: {kbp: 1, tax: 1}});
 add('u-tax-wait', 'tax-wait', {name: 'شرکت ناقص', taxPrep: {branch: 'none', profileDone: 1, personnel: [['']], goods: [['']], equipment: [['']]}});
 add('u-tax-ready', 'tax-ready', {name: 'شرکت آماده', taxPrep: {
  branch: 'none', profileDone: 1, commitmentStatus: 'accepted', commitmentFile: 'file-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  personnel: [['یک']], goods: [['دو']], equipment: [['سه']]
 }});
 const post = async (user, id, uid, svc, cur) => {
  const login = await app.inject({method: 'POST', url: '/api/login', headers: {'x-novaco': '1'}, payload: {username: user, password}});
  assert.equal(login.statusCode, 200, login.body);
  return app.inject({
   method: 'PATCH', url: '/api/records',
   headers: {cookie: login.headers['set-cookie'].split(';')[0], 'x-novaco': '1', 'content-type': 'application/json'},
   payload: {records: [{collection: 'cases', id, version: 0, data: {svc, uid, cur}}]}
  });
 };
 const need = await post('remind-co', 'c-remind-need', 'u-remind', 'need', 'n1');
 assert.equal(need.statusCode, 200, need.body);
 const legacyTax = await post('remind-co', 'c-remind-tax', 'u-remind', 'tax', 't2');
 assert.equal(legacyTax.statusCode, 403);
 assert.equal(legacyTax.json().error, 'tax_onboarding_required');
 const blocked = await post('tax-wait', 'c-tax-wait', 'u-tax-wait', 'tax', 't2');
 assert.equal(blocked.statusCode, 403);
 assert.equal(blocked.json().error, 'tax_onboarding_required');
 const early = await post('tax-ready', 'c-tax-early', 'u-tax-ready', 'tax', 't2');
 assert.equal(early.statusCode, 403);
 const project = await post('tax-ready', 'c-tax-ready', 'u-tax-ready', 'tax', 't14');
 assert.equal(project.statusCode, 200, project.body);
 assert.equal(app.db.prepare("SELECT cur FROM cases WHERE id='c-tax-ready'").pluck().get(), 't14');
});
