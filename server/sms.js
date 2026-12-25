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
function mockDelivery(env,transport) {
  return env.DEMO_OTP==='1' || env.MOCK_DELIVERY==='1' || !transport || ['log','mock'].includes(transport.name);
}
function verifiedMobile(account) {
  const data=decode(account.data||'{}');
  const reg=data.reg||{};
  const verified=data.vmob;
  if(!mobile(verified))return '';
  if(account.role==='fac')return verified===reg.mob?verified:'';
  if(['kb','nkb','sub'].includes(account.role))return mobile(reg.mob2)&&verified===reg.mob2?verified:'';
  return '';
}
function recipients(db,account,cfg) {
  // Only the OTP-verified registration number (set server-side) is a delivery address.
  // A legacy company vmob that still holds the unverified R&D number is not treated as verified.
  // Profile fields such as CEO/R&D numbers are user-editable and never used for delivery.
  const verified=verifiedMobile(account);
  // Account setting: status messages off. Sign-in and recovery codes never use this list.
  if(decode(account.data||'{}').smsOff===1)return [];
  return (cfg.to.ceo||cfg.to.rd)&&verified?[verified]:[];
}
function provider(env) {
  const name = env.SMS_PROVIDER || 'mock';
  if (!['log','mock','kavenegar'].includes(name)) throw Error('Unsupported SMS_PROVIDER');
  if (name==='kavenegar' && !(env.SMS_API_KEY && env.SMS_OTP_TEMPLATE)) throw Error('SMS configuration is incomplete');
  async function send(endpoint,body) {
    const url='https://api.kavenegar.com/v1/'+encodeURIComponent(env.SMS_API_KEY)+'/'+endpoint+'.json';
    const response=await fetch(url,{method:'POST',body:new URLSearchParams(body),signal:AbortSignal.timeout(10000)});
    if (!response.ok || (await response.json()).return?.status!==200) throw Error('SMS provider rejected delivery');
  }
  return {
    name,
    async otp(numbers,code) {
      if (name==='log' || name==='mock') return;
      for(const receptor of numbers)await send('verify/lookup',{receptor,token:code,template:env.SMS_OTP_TEMPLATE});
    },
    async event({mobiles,text}) {
      if(name==='log' || name==='mock' || !mobiles.length)return;
      await send('sms/send',{receptor:mobiles.join(','),message:text,...(env.SMS_SENDER?{sender:env.SMS_SENDER}:{})});
    }
  };
}
module.exports = {defaults,config,enqueue,recipients,verifiedMobile,mobile,mockDelivery,provider};
