'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sqlite = require('../../server/node_modules/better-sqlite3');
const {createApp} = require('../../server');
const {addAccount, passwordHash} = require('../../server/auth');
const {canonicalStep, SV} = require('../../server/policy');

const password = 'legacy-call-tax-fixture';
const now = '2026-04-01T08:00:00.000Z';

function caseData(text, fileId) {
  return {
    vis: ['hist'], d: {note: text}, dr: {note: 'پیش‌نویس ' + text},
    xs: {}, ready: {}, thread: {}, docs: {keep: fileId}
  };
}

test('stored c15 and t1 follow the proven migration and a post-migration row still saves', async (t) => {
  assert.equal(canonicalStep('call', 'c15'), 'c15b');
  assert.equal(canonicalStep('tax', 't1'), 't2');
  assert.equal(canonicalStep('tax', 't14'), 't14');
  assert.equal(canonicalStep('tax', 'xrej'), 'xrej');
  assert.equal(SV.call.st.some(step => step.id === 'c15'), false);
  assert.equal(SV.tax.st.some(step => step.id === 't1'), false);
  assert.equal(SV.call.st.some(step => step.id === 'c15b'), true);
  assert.equal(SV.tax.st.some(step => step.id === 't2'), true);

  const hash = await passwordHash(password);
  const oldDir = await fs.mkdtemp(path.join(os.tmpdir(), 'novaco-old-step-'));
  const old = new sqlite(path.join(oldDir, 'novaco.db'));
  old.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)');
  old.exec(await fs.readFile(path.join(__dirname, '../../server/migrations/001-initial.sql'), 'utf8'));
  old.prepare('INSERT INTO migrations VALUES (?)').run('001-initial.sql');
  const account = (id, username, kind, role, name, data) => old.prepare(
    'INSERT INTO accounts(id,kind,role,username,password_hash,name,status,created_at,data) VALUES(?,?,?,?,?,?,?,?,?)'
  ).run(id, kind, role, username, hash, name, 'active', now, JSON.stringify(data));
  account('u-kb', 'legacy-kb', 'user', 'kb', 'شرکت فراخوان قدیمی', {s2: 1, pts: 20, prof: {done: 1}, name: 'شرکت فراخوان قدیمی'});
  account('u-tax', 'legacy-tax', 'user', 'sub', 'شرکت اعتبار قدیمی', {s2: 1, pts: 20, prof: {done: 1}, name: 'شرکت اعتبار قدیمی'});
  account('s-unit', 'legacy-unit', 'staff', 'unit', 'کارشناس واحد', {name: 'کارشناس واحد', perm: {call: 'expert', tax: 'expert', need: 'expert'}});
  const fileId = 'file-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01';
  const insert = (db, id, svc, owner, cur, text) => {
    db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(id, svc, owner, cur, JSON.stringify(caseData(text, fileId)), now, now);
    db.prepare('INSERT INTO case_participants VALUES(?,?,?)').run(id, owner, 'owner');
    db.prepare('INSERT INTO case_log VALUES(?,?,?,?,?,?)').run(id, 1, cur, owner, now, JSON.stringify({s: cur, txt: text, at: now}));
  };
  insert(old, 'c-old-c15', 'call', 'u-kb', 'c15', 'تاریخچه تأیید اصلاحات');
  insert(old, 'c-old-t1', 'tax', 'u-tax', 't1', 'تاریخچه معرفی اعتبار');
  old.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run(fileId, 'u-tax', 'c-old-t1', 'keep.pdf', 'application/pdf', 12, 'abc', 'files/keep.pdf');
  assert.equal(old.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-old-t1'), 't1');
  assert.equal(old.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-old-c15'), 'c15');
  old.close();

  const migrated = await createApp({directory: oldDir, env: {}, jobs: false});
  t.after(async () => { await migrated.close(); await fs.rm(oldDir, {recursive: true, force: true}); });
  assert.equal(migrated.db.prepare("SELECT name FROM migrations WHERE name='002-drop-tax-intro.sql'").pluck().get(), '002-drop-tax-intro.sql');
  assert.equal(migrated.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-old-t1'), 't2');
  assert.equal(migrated.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-old-c15'), 'c15');
  assert.equal(JSON.parse(migrated.db.prepare('SELECT data FROM cases WHERE id=?').pluck().get('c-old-t1')).d.note, 'تاریخچه معرفی اعتبار');
  assert.equal(migrated.db.prepare('SELECT COUNT(*) AS n FROM case_log WHERE case_id=?').pluck().get('c-old-t1'), 1);
  assert.equal(migrated.db.prepare('SELECT case_id FROM files WHERE id=?').pluck().get(fileId), 'c-old-t1');

  const login = async (app, username) => {
    const response = await app.inject({method: 'POST', url: '/api/login', headers: {'x-novaco': '1'}, payload: {username, password}});
    assert.equal(response.statusCode, 200, response.body);
    return response.headers['set-cookie'].split(';')[0];
  };
  const patch = (app, cookie, records) => app.inject({
    method: 'PATCH', url: '/api/records',
    headers: {cookie, 'x-novaco': '1', 'content-type': 'application/json'},
    payload: {records}
  });
  const staffOld = await login(migrated, 'legacy-unit');
  const migratedSave = await patch(migrated, staffOld, [{collection: 'cases', id: 'c-old-c15', version: 1, data: {cur: 'c15b'}}]);
  assert.equal(migratedSave.statusCode, 200, migratedSave.body);
  assert.equal(migrated.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-old-c15'), 'c15b');
  assert.equal(JSON.parse(migrated.db.prepare('SELECT data FROM cases WHERE id=?').pluck().get('c-old-c15')).d.note, 'تاریخچه تأیید اصلاحات');
  assert.equal(migrated.db.prepare('SELECT COUNT(*) AS n FROM case_log WHERE case_id=?').pluck().get('c-old-c15'), 1);
  const migratedReload = await migrated.inject({method: 'GET', url: '/api/state', headers: {cookie: staffOld}});
  assert.equal(migratedReload.json().state.cases.find(item => item.id === 'c-old-c15').cur, 'c15b');
  assert.equal(migratedReload.json().state.cases.find(item => item.id === 'c-old-t1').cur, 't2');

  const liveDir = await fs.mkdtemp(path.join(os.tmpdir(), 'novaco-live-step-'));
  const live = await createApp({directory: liveDir, env: {}, jobs: false});
  t.after(async () => { await live.close(); await fs.rm(liveDir, {recursive: true, force: true}); });
  const add = (id, username, role, data, kind = 'user') => addAccount(live.db, {
    id, username, kind, role, name: data.name, passwordHash: hash, status: 'active',
    data: kind === 'user' ? {s2: 1, pts: 20, prof: {done: 1}, ...data} : data
  });
  add('u-kb', 'legacy-kb', 'kb', {name: 'شرکت فراخوان قدیمی'});
  add('u-tax', 'legacy-tax', 'sub', {name: 'شرکت اعتبار قدیمی'});
  add('u-fac', 'legacy-fac', 'fac', {name: 'عضو هیئت علمی', prof: {done: 1}, fst: 'ok'});
  add('s-unit', 'legacy-unit', 'unit', {name: 'کارشناس واحد', perm: {call: 'expert', tax: 'expert', need: 'expert'}}, 'staff');
  insert(live.db, 'c-late-c15', 'call', 'u-kb', 'c15', 'ردیف پس از مهاجرت فراخوان');
  insert(live.db, 'c-late-t1', 'tax', 'u-tax', 't1', 'ردیف پس از مهاجرت اعتبار');
  insert(live.db, 'c-live-need', 'need', 'u-tax', 'n2', 'پرونده جاری نیازسنجی');
  live.db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run(
    'file-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', 'u-tax', 'c-late-t1', 'late.pdf', 'application/pdf', 12, 'def', 'files/late.pdf'
  );
  assert.equal(live.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-late-t1'), 't1');
  assert.equal(live.db.prepare("SELECT name FROM migrations WHERE name='002-drop-tax-intro.sql'").pluck().get(), '002-drop-tax-intro.sql');

  const staff = await login(live, 'legacy-unit');
  const jump = await patch(live, staff, [{collection: 'cases', id: 'c-late-c15', version: 1, data: {cur: 'c16'}}]);
  assert.equal(jump.statusCode, 403, jump.body);
  assert.equal(live.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-late-c15'), 'c15');

  const mixed = await patch(live, staff, [
    {collection: 'cases', id: 'c-late-c15', version: 1, data: {cur: 'c15b'}},
    {collection: 'cases', id: 'c-late-t1', version: 1, data: {cur: 't2'}},
    {collection: 'cases', id: 'c-live-need', version: 1, data: {cur: 'nVisitFirst', vis: ['n2', 'nVisitFirst'], log: [{s: 'n2', txt: 'انجام شد', at: now}]}}
  ]);
  assert.equal(mixed.statusCode, 200, mixed.body);
  assert.notEqual(mixed.statusCode, 500);
  assert.equal(live.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-late-c15'), 'c15b');
  assert.equal(live.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-late-t1'), 't2');
  assert.equal(live.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-live-need'), 'nVisitFirst');
  const lateTax = JSON.parse(live.db.prepare('SELECT data FROM cases WHERE id=?').pluck().get('c-late-t1'));
  assert.equal(lateTax.d.note, 'ردیف پس از مهاجرت اعتبار');
  assert.equal(lateTax.dr.note, 'پیش‌نویس ردیف پس از مهاجرت اعتبار');
  assert.equal(lateTax.docs.keep, fileId);
  assert.equal(live.db.prepare('SELECT COUNT(*) AS n FROM case_log WHERE case_id=?').pluck().get('c-late-t1'), 1);
  assert.equal(live.db.prepare('SELECT case_id FROM files WHERE id=?').pluck().get('file-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02'), 'c-late-t1');

  const reloaded = await live.inject({method: 'GET', url: '/api/state', headers: {cookie: staff}});
  const state = reloaded.json().state;
  assert.equal(state.cases.find(item => item.id === 'c-late-c15').cur, 'c15b');
  assert.equal(state.cases.find(item => item.id === 'c-late-t1').cur, 't2');
  assert.equal(state.cases.find(item => item.id === 'c-live-need').cur, 'nVisitFirst');

  const faculty = await login(live, 'legacy-fac');
  const hidden = await live.inject({method: 'GET', url: '/api/state', headers: {cookie: faculty}});
  assert.equal(hidden.json().state.cases.some(item => item.id === 'c-late-c15' || item.id === 'c-late-t1'), false);
  const stolen = await live.inject({method: 'GET', url: '/api/files/file-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', headers: {cookie: faculty}});
  assert.equal(stolen.statusCode, 403);

  const unknown = await patch(live, staff, [
    {collection: 'cases', id: 'c-live-need', version: 2, data: {cur: 'nVisitDone'}},
    {collection: 'cases', id: 'c-late-t1', version: 2, data: {cur: 't6'}}
  ]);
  assert.equal(unknown.statusCode, 403, unknown.body);
  assert.equal(live.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-live-need'), 'nVisitFirst');
  assert.equal(live.db.prepare('SELECT cur FROM cases WHERE id=?').pluck().get('c-late-t1'), 't2');
});
