'use strict';
// Mobile numbers of the CEO and the R&D manager of a subsidiary. Novaco enters them; the company cannot change them.
const {check,encode,decode,iso} = require('./db');
const {mobile} = require('./sms');
const {FORMS,splitCols} = require('./policy');
const local=value=>String(value??'').trim().replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/^\+98/,'0');
const CEO_PHONE=splitCols(FORMS.regs2.s.flatMap(s=>s[2]).find(f=>f[4]==='ceo')[2].c)
  .findIndex(c=>c.startsWith('شماره همراه'));
function readPhones(body){
  const out={ceo_mob:local(body.ceoMob),rd_mob:local(body.rdMob)};
  check(mobile(out.ceo_mob)&&mobile(out.rd_mob),400,'invalid_mobile');
  return out;
}
function fixedPhones(db,uid){
  const row=db.prepare('SELECT ceo_mob,rd_mob FROM sub_codes WHERE used_by=?').get(uid);
  return row&&(row.ceo_mob||row.rd_mob)?{...(row.ceo_mob?{ceo_mob:row.ceo_mob}:{}),...(row.rd_mob?{rd_mob:row.rd_mob}:{})}:null;
}
const fixedKeys=fixed=>fixed?{...(fixed.ceo_mob?{ceo_mob:fixed.ceo_mob}:{}),...(fixed.rd_mob?{rd_mob:fixed.rd_mob,mob:fixed.rd_mob}:{})}:{};
// Puts the fixed numbers into everything an account stores. `forms` are the answer sets that may hold them.
function applyFixed(fixed,{reg,forms=[]}){
  const keys=fixedKeys(fixed);
  if(reg)for(const [key,value] of Object.entries(keys))if(key!=='rd_mob'||Object.hasOwn(reg,key))reg[key]=value;
  for(const form of forms.filter(Boolean)){
    for(const [key,value] of Object.entries(keys))if(Object.hasOwn(form,key))form[key]=value;
    if(keys.ceo_mob&&Array.isArray(form.ceo))form.ceo=ceoRows(form.ceo,keys.ceo_mob);
  }
}
// Old answers have one more column (nationality) before this one.
function ceoRows(rows,phone){return rows.map((row,i)=>{if(i||!Array.isArray(row)||!row.length)return row;const copy=[...row];copy[CEO_PHONE+(row.length===7?1:0)]=phone;return copy})}
// An administrator changes the numbers of a registered company.
function updateAccountPhones(db,account,fixed){
  const data=decode(account.data);
  data.reg ||= {};
  applyFixed(fixed,{reg:data.reg,forms:[data.s2d,data.s2dr,data.prof?.d]});
  db.prepare('UPDATE accounts SET data=?,version=version+1 WHERE id=?').run(encode(data),account.id);
  storePhones(db,account.id,fixed);
}
function storePhones(db,uid,fixed){
  const put=db.prepare('INSERT OR REPLACE INTO profile_values VALUES (?,?,?,?,?)');
  for(const [key,value] of Object.entries(fixedKeys(fixed)))put.run(uid,key,encode(value),'ثبت نواکو',iso());
  const ceo=db.prepare("SELECT value FROM profile_values WHERE account_id=? AND key='ceo'").pluck().get(uid);
  if(ceo&&fixed.ceo_mob){const rows=JSON.parse(ceo);if(Array.isArray(rows))put.run(uid,'ceo',encode(ceoRows(rows,fixed.ceo_mob)),'ثبت نواکو',iso())}
}
module.exports={readPhones,fixedPhones,fixedKeys,applyFixed,ceoRows,updateAccountPhones,storePhones};
