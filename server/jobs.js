'use strict';
const {backup,decode} = require('./db');
const {config,enqueue,recipients} = require('./sms');
const {displayRank} = require('./records');
const {getAccount} = require('./auth');
const {wakeAccounts} = require('./wake');

const persian=text=>text.replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
function scoreKey(date,period) {
  const format=new Intl.DateTimeFormat('en-u-ca-persian',{year:'numeric',month:'numeric',timeZone:'Asia/Tehran'});
  const parts=Object.fromEntries(format.formatToParts(date).map(part=>[part.type,part.value]));
  return parts.year+'-'+(period==='quarterly'?'q'+Math.ceil(+parts.month/3):parts.month);
}
function scores(db,date){
  const cfg=config(db);
  if(cfg.period==='off')return;
  const period=scoreKey(date,cfg.period);
  for(const [{u,score},index] of displayRank(db).map((row,i)=>[row,i])) {
    const a=getAccount(db,u.id);
    enqueue(db,{uid:a.id,kind:'score',key:'score-'+period+'-'+a.id,title:'گزارش امتیاز شرکت تابعه',
      text:persian('رتبه '+(index+1)+'، '+score+' امتیاز'),mobiles:recipients(db,a,cfg)});
  }
}
function jobs(app,{db,directory,transport,clock,enabled,broadcast}) {
  if(!enabled)return;
  let running=false,lastDay='',closed=false,work;
  const run=()=>{
    if(running||closed)return;
    running=true;
    work=(async()=>{
      const date=new Date(clock()),day=date.toISOString().slice(0,10);
      db.prepare('DELETE FROM sessions WHERE idle_until<=?').run(clock());
      db.prepare('DELETE FROM otp WHERE expiry<=?').run(clock());
      const awake=wakeAccounts(db,clock());
      if(awake.length)broadcast(awake.map(id=>({collection:'accounts',id})));
      db.prepare('DELETE FROM login_limits WHERE since<?').run(clock()-86400000);
      if(day!==lastDay) {
        scores(db,date);
        await backup(db,directory,date);
        lastDay=day;
        broadcast([{collection:'settings',id:'sms'}]);
      }
      const pending=db.prepare("SELECT id,data FROM sms_log WHERE status='queued' ORDER BY created_at LIMIT 50").all();
      for(const row of pending) {
        try {
          await transport.event(decode(row.data));
          db.prepare("UPDATE sms_log SET status='sent' WHERE id=?").run(row.id);
        } catch {db.prepare("UPDATE sms_log SET status='failed' WHERE id=?").run(row.id)}
      }
    })().catch(()=>app.log.error('Scheduled maintenance failed')).finally(()=>{running=false});
  };
  const timer=setInterval(run,10000).unref();
  app.addHook('onListen',async()=>{run()});
  app.addHook('onClose',async()=>{closed=true;clearInterval(timer);await work});
}
module.exports={jobs,scores,scoreKey};
