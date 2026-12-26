'use strict';
// Main administrator: switch a registered account off (for a while or until further notice), or delete it with its data.
const fs=require('node:fs');
const path=require('node:path');
const {check,decode,encode,iso}=require('./db');
const {required,getAccount,audit}=require('./auth');
const {admin,user,specialist}=require('./policy');
const {restore}=require('./wake');

function target(db,request){
  check(admin(required(request)));
  const row=getAccount(db,request.params.id);
  check(row&&(user(row)||specialist(row)),404,'account_missing');
  check(row.version===Number(request.body?.version),409,'stale_record');
  return row;
}
// Removes one company or faculty account with everything that belongs to it. Returns stored files that nobody uses any more.
function deleteAccount(db,uid){
  const run=(sql,...values)=>db.prepare(sql).run(...values);
  // Its answers in another company's request are part of that company's file, so such an account can only be switched off.
  check(!db.prepare("SELECT 1 FROM case_participants p JOIN cases c ON c.id=p.case_id WHERE p.account_id=? AND c.owner_id<>?").get(uid,uid)&&
    !db.prepare('SELECT 1 FROM case_log l JOIN cases c ON c.id=l.case_id WHERE l.account_id=? AND c.owner_id<>?').get(uid,uid),409,'account_shared');
  check(!db.prepare('SELECT 1 FROM plans p JOIN orders o ON o.plan_id=p.id WHERE p.owner_id=? AND o.owner_id<>?').get(uid,uid),409,'account_shared');
  const mine='(SELECT id FROM cases WHERE owner_id=?)', chats='(SELECT id FROM chats WHERE account_id=? OR case_id IN '+mine+')';
  const paths=db.prepare('SELECT DISTINCT path FROM files WHERE owner_id=? OR case_id IN '+mine+' OR id IN (SELECT file_id FROM chat_messages WHERE chat_id IN '+chats+')').pluck().all(uid,uid,uid,uid);
  const files=db.prepare('SELECT id FROM files WHERE owner_id=? OR case_id IN '+mine+' OR id IN (SELECT file_id FROM chat_messages WHERE chat_id IN '+chats+')').pluck().all(uid,uid,uid,uid);
  run('DELETE FROM chat_messages WHERE chat_id IN '+chats,uid,uid);
  run('DELETE FROM chats WHERE account_id=? OR case_id IN '+mine,uid,uid);
  for(const table of ['case_staff_assignments','case_participants','case_log','meetings'])run('DELETE FROM '+table+' WHERE case_id IN '+mine,uid);
  run('DELETE FROM orders WHERE owner_id=?',uid);
  run('DELETE FROM plans WHERE owner_id=?',uid);
  run('DELETE FROM inbox WHERE account_id=? OR case_id IN '+mine,uid,uid);
  for(const file of files)run('DELETE FROM files WHERE id=?',file);
  run('DELETE FROM cases WHERE owner_id=?',uid);
  run('UPDATE sub_codes SET used_by=NULL,version=version+1 WHERE used_by=?',uid);
  run('DELETE FROM sms_log WHERE account_id=?',uid);
  run("DELETE FROM otp WHERE json_extract(binding,'$[1]')=?",uid);
  run('DELETE FROM profile_values WHERE account_id=?',uid);
  run('DELETE FROM sessions WHERE account_id=?',uid);
  run('DELETE FROM accounts WHERE id=?',uid);
  return paths.filter(name=>!db.prepare('SELECT 1 FROM files WHERE path=?').get(name));
}
function accountRoutes(app,{db,directory,clock,broadcast,projected}){
  const done=(request,action,uid)=>{
    audit(db,request,action+' '+uid);
    broadcast([{collection:'accounts',id:uid}]);
    return {state:projected(db,request.account)};
  };
  app.post('/api/accounts/:id/disable',async request=>{
    const {days=null,reason=''}=request.body||{};
    check((days===null||[7,30,90].includes(days))&&typeof reason==='string'&&reason.length<=500,400,'invalid_account');
    const row=target(db,request);
    check(row.status!=='disabled',409,'stale_record');
    db.transaction(()=>{
      const off={prev:row.status,at:iso(),reason:reason.trim(),...(days?{until:new Date(clock()+days*864e5).toISOString()}:{})};
      db.prepare("UPDATE accounts SET status='disabled',data=?,version=version+1 WHERE id=?").run(encode({...decode(row.data),off}),row.id);
      db.prepare('DELETE FROM sessions WHERE account_id=?').run(row.id);
    })();
    return done(request,'account.disable',row.id);
  });
  app.post('/api/accounts/:id/enable',async request=>{
    const row=target(db,request);
    check(row.status==='disabled',409,'stale_record');
    restore(db,row);
    return done(request,'account.enable',row.id);
  });
  app.post('/api/accounts/:id/delete',async request=>{
    const row=target(db,request);
    check(user(row),403,'forbidden');
    check(String(request.body?.confirm||'').trim()===row.name,400,'delete_not_confirmed');
    const unused=db.transaction(()=>deleteAccount(db,row.id))();
    for(const name of unused)fs.rmSync(path.join(directory,'files',path.basename(name)),{force:true});
    return done(request,'account.delete',row.id);
  });
}
module.exports={accountRoutes,deleteAccount};
