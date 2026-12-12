'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sqlite = require('better-sqlite3');
const crypto = require('node:crypto');

const iso = () => new Date().toISOString();
const encode = JSON.stringify;
const decode = value => JSON.parse(value || '{}');
const id = prefix => prefix + '-' + crypto.randomUUID();

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.statusCode = status;
  }
}
function check(condition, status = 403, code = 'forbidden') {
  if (!condition) throw new HttpError(status, code);
}
function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function clean(value, depth = 0) {
  check(depth < 28, 400, 'invalid_record');
  if (Array.isArray(value)) return value.map(item => clean(item, depth + 1));
  if (object(value)) {
    return Object.fromEntries(Object.entries(value).filter(([key]) =>
      !/^(?:pw|password|password_hash|secret|passphrase|etebar(?:_user|_pw|_secret)|__proto__|constructor|prototype)$/i.test(key))
      .map(([key, item]) => [key, clean(item, depth + 1)]));
  }
  check(typeof value !== 'string' || !/^data:/i.test(value), 400, 'upload_files_separately');
  return value;
}
function open(dataDir) {
  fs.mkdirSync(dataDir, {recursive: true});
  for (const dir of ['files','backups']) fs.mkdirSync(path.join(dataDir, dir), {recursive: true});
  const db = new sqlite(path.join(dataDir,'novaco.db'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)');
  const directory = path.join(__dirname,'migrations');
  for (const name of fs.readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) {
    db.transaction(() => {
      if (db.prepare('SELECT 1 FROM migrations WHERE name=?').get(name)) return;
      db.exec(fs.readFileSync(path.join(directory,name),'utf8'));
      db.prepare('INSERT INTO migrations VALUES (?)').run(name);
    })();
  }
  return db;
}
async function backup(db, directory, date = new Date()) {
  const name = 'novaco-' + date.toISOString().slice(0,10).replace(/-/g,'') + '.db';
  const root = path.join(directory,'backups');
  const target = path.join(root,name);
  if (!fs.existsSync(target)) {
    const temporary = target + '.tmp';
    await db.backup(temporary);
    fs.renameSync(temporary,target);
  }
  const oldest = new Date(date.getTime()-13*86400000).toISOString().slice(0,10).replace(/-/g,'');
  fs.readdirSync(root).filter(name => /^novaco-\d{8}\.db$/.test(name)&&name.slice(7,15)<oldest)
    .forEach(name => fs.unlinkSync(path.join(root,name)));
}
// Points are server-owned: a ledger kept inside the account data (pts total + plog list).
function award(data,n,why) {
  data.pts=(data.pts||0)+n;
  (data.plog ||= []).push({n,why,at:iso()});
  if(data.plog.length>200)data.plog.shift();
}
module.exports = {award, open, backup, check, HttpError, object, clean, iso, encode, decode, id};
