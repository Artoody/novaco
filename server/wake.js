'use strict';
const {encode,decode} = require('./db');
// Accounts that were switched off until a date come back on their own.
function restore(db,row){
  const {off,...data}=decode(row.data);
  const status=['active','pending','rejected'].includes(off?.prev)?off.prev:'active';
  db.prepare('UPDATE accounts SET status=?,data=?,version=version+1 WHERE id=?').run(status,encode(data),row.id);
}
function wakeAccounts(db,now){
  const due=db.prepare("SELECT * FROM accounts WHERE status='disabled' AND json_extract(data,'$.off.until') IS NOT NULL").all()
    .filter(row=>Date.parse(decode(row.data).off.until)<=now);
  for(const row of due)restore(db,row);
  return due.map(row=>row.id);
}
module.exports={wakeAccounts,restore};
