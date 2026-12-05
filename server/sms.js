'use strict';
const {encode,decode,id,iso} = require('./db');

const defaults = {events:{start:true,task:true,meet:true,accept:true,reject:true,done:true,account:true},
  to:{ceo:true,rd:true}, period:'monthly'};
const mobile = value => typeof value === 'string' && /^(?:09\d{9}|\+989\d{9})$/.test(value);
const config = db => decode(db.prepare("SELECT data FROM settings WHERE id='sms'").pluck().get() || encode(defaults));
function enqueue(db,{uid=null,kind,title,text,mobiles=[],key,status='queued'}) {
  const smsId=key || id('sms');
  db.prepare('INSERT OR IGNORE INTO sms_log VALUES (?,?,?,?,?,?)')
    .run(smsId,uid,kind,encode({id:smsId,uid,title,text,mobiles:[...new Set(mobiles.filter(mobile))],at:iso()}),status,iso());
}
function recipients(db,account,cfg) {
  const repo = Object.fromEntries(db.prepare('SELECT key,value FROM profile_values WHERE account_id=?')
    .all(account.id).map(row=>[row.key,JSON.parse(row.value)]));
  const reg=decode(account.data).reg || {};
  const data=decode(account.data);
  const ceo=data.s2d?.ceo?.[0]?.find(mobile);
  return [cfg.to.ceo && (repo.ceo_mob || ceo),cfg.to.rd && (repo.rd_mob || repo.mob || reg.mob)].filter(mobile);
}
function provider(env) {
  const name = env.SMS_PROVIDER || 'log';
  if (!['log','kavenegar'].includes(name)) throw Error('Unsupported SMS_PROVIDER');
  if (name==='kavenegar' && !(env.SMS_API_KEY && env.SMS_OTP_TEMPLATE)) throw Error('SMS configuration is incomplete');
  async function send(endpoint,body) {
    const url='https://api.kavenegar.com/v1/'+encodeURIComponent(env.SMS_API_KEY)+'/'+endpoint+'.json';
    const response=await fetch(url,{method:'POST',body:new URLSearchParams(body),signal:AbortSignal.timeout(10000)});
    if (!response.ok || (await response.json()).return?.status!==200) throw Error('SMS provider rejected delivery');
  }
  return {
    name,
    async otp(numbers,code) {
      if (name==='log') return;
      for(const receptor of numbers)await send('verify/lookup',{receptor,token:code,template:env.SMS_OTP_TEMPLATE});
    },
    async event({mobiles,text}) {
      if(name==='log' || !mobiles.length)return;
      await send('sms/send',{receptor:mobiles.join(','),message:text,...(env.SMS_SENDER?{sender:env.SMS_SENDER}:{})});
    }
  };
}
module.exports = {defaults,config,enqueue,recipients,mobile,provider};
