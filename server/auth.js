'use strict';
const {createHash,createHmac,randomBytes,randomInt,timingSafeEqual} = require('node:crypto');
const bcrypt = require('bcryptjs');
const {check,clean,iso,encode,decode,id,object} = require('./db');
const {mobile,enqueue,mockDelivery,verifiedMobile} = require('./sms');
const {wakeAccounts} = require('./wake');

const TWELVE_HOURS = 12 * 60 * 60 * 1000;
const FIVE_MINUTES = 5 * 60 * 1000;
const COOKIE = 'novaco_session';
const hash = value => createHash('sha256').update(value).digest('hex');
const dummy = '$2b$12$B41MjTFiRPbIi0VmXhhJqeF8hAJd4aeTuEBeS3cEqovWSX3yVOI8G';
const equal = (a,b) => typeof a==='string' && typeof b==='string' && timingSafeEqual(Buffer.from(hash(a),'hex'),Buffer.from(hash(b),'hex'));
const username = value => typeof value==='string' ? value.trim().normalize('NFKC').toLowerCase() : '';
function goodText(value, max) {return typeof value === 'string' && value.trim().length > 0 && value.length <= max}
function validPassword(value) {
  check(typeof value==='string' && value.length>=8 && !bcrypt.truncates(value),400,'invalid_password');
}
const passwordHash = async password => {validPassword(password);return bcrypt.hash(password,12)};
const browserId = row => row.kind==='admin' ? 'admin' : ['staff','support'].includes(row.kind) ? 's:'+row.id : row.id;
function getAccount(db,uid) {return db.prepare('SELECT * FROM accounts WHERE id=?').get(uid)}
function addAccount(db,row) {
  db.prepare(`INSERT INTO accounts
    (id,kind,role,username,password_hash,name,status,terms_version,terms_at,created_at,data,force_change)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(row.id,row.kind,row.role,row.username,row.passwordHash,row.name,
    row.status || 'active',row.termsVersion || null,row.termsAt || null,iso(),encode(row.data || {}),row.forceChange?1:0);
}
function audit(db,request,action) {
  db.prepare('INSERT INTO audit_log(account_id, action, at, ip) VALUES(?,?,?,?)').run(request.account?.id || null,action,iso(),request.ip);
}
function rate(db,key,now,window,limit) {
  const count = db.prepare(`INSERT INTO login_limits VALUES(?,?,1)
     ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN since<=? THEN 1 ELSE count+1 END,
     since=CASE WHEN since<=? THEN excluded.since ELSE since END RETURNING count`).pluck()
    .get(hash(key),now,now-window,now-window);
  check(count<=limit,429,'rate_limited');
}
function sessionToken(request) {
  const match=String(request.headers.cookie || '').match(/(?:^|;\s*)novaco_session=([a-f0-9]{64})(?:;|$)/);
  return match && hash(match[1]);
}
function accountForSession(db,token,now) {
  if (!token) return null;
  return db.prepare(`SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.account_id
      WHERE s.token_hash=? AND s.idle_until>? AND a.status<>'disabled'`).get(token,now) || null;
}
function identity(account) {
  return account ? {id:browserId(account),kind:account.kind,role:account.role,name:account.name,
    forceChange:!!account.force_change} : null;
}
function auth(app, {db,env,clock,transport,broadcast}) {
  const otpSecret=randomBytes(32);
  const otpHash=(challenge,code) => createHmac('sha256',otpSecret).update(challenge+':'+code).digest('hex');
  const cookie = (value,age) => COOKIE+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
  function authenticate(request,reply,account) {
    const token=randomBytes(32).toString('hex');
    db.transaction(()=>{
      if(request.session)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(request.session);
      db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash(token),account.id,clock()+TWELVE_HOURS);
    })();
    reply.header('set-cookie',cookie(token,TWELVE_HOURS/1000));
    return {account:identity(account)};
  }
  const subsidiary=code=>db.prepare('SELECT * FROM sub_codes WHERE code=? COLLATE NOCASE AND archived=0').get(code);
  // Sign-in name to account: the username, or the company code of a subsidiary.
  const accountNamed=candidate=>db.prepare('SELECT * FROM accounts WHERE username=?').get(candidate)||getAccount(db,subsidiary(candidate)?.used_by||'');
  app.decorateRequest('account',null);
  app.decorateRequest('session',null);
  app.addHook('onRequest',(request,reply,done)=>{
    if(!request.url.startsWith('/api/'))return done();
    reply.header('cache-control','no-store');
    if(!['GET','HEAD'].includes(request.method)) {
      check(request.headers['x-novaco']==='1',403,'csrf');
      check(request.headers['sec-fetch-site']!=='cross-site',403,'csrf');
    }
    const token=sessionToken(request);
    request.session=token || null;
    request.account=accountForSession(db,token,clock());
    if(request.account) {
      db.prepare('UPDATE sessions SET idle_until=? WHERE token_hash=?').run(clock()+TWELVE_HOURS,token);
      // Refresh browser expiry using the same token while the server keeps only its hash.
      const raw=String(request.headers.cookie).match(/(?:^|;\s*)novaco_session=([a-f0-9]{64})/)[1];
      reply.header('set-cookie',cookie(raw,TWELVE_HOURS/1000));
    }
    done();
  });
  app.get('/api/me',async request=>({account:identity(request.account)}));
  app.get('/api/setup',async()=>({initialized:!!getAccount(db,'admin')}));
  app.post('/api/login',async(request,reply)=>{
    const candidate=username(request.body?.username);
    const password=request.body?.password;
    check(candidate.length>0&&candidate.length<=100&&typeof password==='string'&&Buffer.byteLength(password)<=72,400,'invalid_login');
    rate(db,'login:'+request.ip+':'+candidate,clock(),60000,5);
    rate(db,'login-ip:'+request.ip,clock(),60000,30);
    let account=db.prepare('SELECT * FROM accounts WHERE username=?').get(candidate);
    if(candidate==='admin'&&!account&&request.body?.setupToken) {
      check(env.ADMIN_SETUP_TOKEN && env.ADMIN_SETUP_TOKEN.length>=24 && equal(request.body.setupToken,env.ADMIN_SETUP_TOKEN),403,'setup_denied');
      const hashed=await passwordHash(password);
      db.transaction(()=>{
        check(!getAccount(db,'admin'),409,'already_initialized');
        addAccount(db,{id:'admin',kind:'admin',role:'admin',username:'admin',name:'نواکو',passwordHash:hashed});
      })();
      account=getAccount(db,'admin');
    } else {
      // A subsidiary signs in with its company code, also when the account was made with another username.
      const sub=account?null:subsidiary(candidate);
      if(sub?.used_by)account=getAccount(db,sub.used_by);
      if(account?.status==='disabled'&&wakeAccounts(db,clock()).includes(account.id))account=getAccount(db,account.id);
      const match=await bcrypt.compare(password,account?.password_hash || sub?.password_hash || dummy);
      // First visit: the page goes straight on to registration with the same code.
      check(!(match&&!account&&sub),409,'subsidiary_not_registered');
      const current=account&&getAccount(db,account.id);
      check(match&&current&&current.password_hash===account.password_hash&&current.version===account.version,401,'invalid_login');
      // Companies and experts are told that the account is off; a former employee only sees a failed login.
      const told=['user','expert'].includes(current.kind);
      check(current.status!=='disabled',told?403:401,told?'account_disabled':'invalid_login');
      account=current;
    }
    audit(db,{...request,ip:request.ip,account},'login');
    return authenticate(request,reply,account);
  });
  app.post('/api/logout',async (request,reply)=>{
    if(request.session)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(request.session);
    reply.header('set-cookie',cookie('',0));
    return {ok:true};
  });
  app.post('/api/password/change',async (request,reply)=>{
    const a=required(request,true);
    rate(db,'password:'+a.id,clock(),60000,5);
    const old=request.body?.current, next=request.body?.password;
    check(typeof old==='string' && !bcrypt.truncates(old) && await bcrypt.compare(old,a.password_hash),403,'invalid_password');
    const hashed=await passwordHash(next);
    db.transaction(()=>{
      check(db.prepare('UPDATE accounts SET password_hash=?,force_change=0,version=version+1 WHERE id=? AND password_hash=? AND status<>\'disabled\'')
        .run(hashed,a.id,a.password_hash).changes,409,'password_changed');
      db.prepare('DELETE FROM sessions WHERE account_id=?').run(a.id);
    })();
    audit(db,request,'password.change');
    return authenticate(request,reply,getAccount(db,a.id));
  });
  app.post('/api/password/reset',async request=>{
    const a=required(request);
    check(a.kind==='admin',403);
    const target=getAccount(db,request.body?.id);
    check(target && target.id!=='admin' && target.status!=='disabled',404,'account_missing');
    const setupCode=String(randomInt(10000,100000));
    const hashed=await passwordHash(randomBytes(18).toString('base64url'));
    const mobileTo=verifiedMobile(target);
    const mock=mockDelivery(env,transport);
    check(mock||mobileTo,409,'reset_mobile_unavailable');
    if(!mock)try{await transport.otp([mobileTo],setupCode)}catch{check(false,502,'otp_delivery_failed')}
    db.transaction(()=>{
      check(db.prepare("UPDATE accounts SET password_hash=?,force_change=1,version=version+1 WHERE id=? AND status<>'disabled'")
        .run(hashed,target.id).changes,404,'account_missing');
      db.prepare('DELETE FROM sessions WHERE account_id=?').run(target.id);
      db.prepare('DELETE FROM otp WHERE binding=?').run(encode(['setup',target.id]));
      db.prepare('INSERT INTO otp(id,binding,code_hash,expiry) VALUES (?,?,?,?)')
        .run(id('otp'),encode(['setup',target.id]),otpHash('setup:'+target.id,setupCode),clock()+FIVE_MINUTES);
    })();
    if(mobileTo)enqueue(db,{uid:target.id,kind:'setup',title:'کد تنظیم رمز',text:'کد تنظیم رمز حساب',mobiles:[mobileTo],status:mock?'mock':'sent'});
    audit(db,request,'password.reset');
    broadcast([{collection:'accounts',id:target.id}]);
    return {setup:true,...(mock?{mockCode:setupCode}:{})};
  });
  app.post('/api/password/setup',async (request,reply)=>{
    const candidate=username(request.body?.username);
    const code=String(request.body?.code||'');
    const next=request.body?.password;
    rate(db,'setup:'+request.ip+':'+candidate,clock(),60000,8);
    const account=accountNamed(candidate);
    const row=account&&db.prepare('SELECT * FROM otp WHERE binding=?').get(encode(['setup',account.id]));
    check(account&&account.status!=='disabled'&&row&&row.expiry>clock()&&row.attempts<5,403,'otp_invalid');
    if(!equal(row.code_hash,otpHash('setup:'+account.id,code))){
      db.prepare('UPDATE otp SET attempts=attempts+1 WHERE id=?').run(row.id);
      check(false,403,'otp_invalid');
    }
    const hashed=await passwordHash(next);
    db.transaction(()=>{
      check(db.prepare('DELETE FROM otp WHERE id=? AND expiry>? AND attempts<5').run(row.id,clock()).changes,403,'otp_invalid');
      check(db.prepare("UPDATE accounts SET password_hash=?,force_change=0,version=version+1 WHERE id=? AND status<>'disabled'")
        .run(hashed,account.id).changes,404,'account_missing');
      db.prepare('DELETE FROM sessions WHERE account_id=?').run(account.id);
    })();
    audit(db,{...request,ip:request.ip,account},'password.setup');
    return authenticate(request,reply,getAccount(db,account.id));
  });
  app.post('/api/password/forgot',async request=>{
    const candidate=username(request.body?.username);
    rate(db,'forgot:'+request.ip+':'+candidate,clock(),60000,5);
    const account=candidate&&accountNamed(candidate);
    const mock=mockDelivery(env,transport);
    if(mock&&env.NOVACO_PUBLIC_SITE==='1')return {ok:true,delivery:'assisted'};
    const delivery=mock?'demo':'sms', mobileTo=verifiedMobile(account||{});
    if(!account||account.status==='disabled'||(!mock&&!mobileTo))return {ok:true,delivery};
    const setupCode=String(randomInt(10000,100000));
    if(!mock)try{await transport.otp([mobileTo],setupCode)}catch{
      request.log.warn('Password recovery SMS delivery failed');
      return {ok:true,delivery};
    }
    db.prepare('DELETE FROM otp WHERE binding=?').run(encode(['setup',account.id]));
    db.prepare('INSERT INTO otp(id,binding,code_hash,expiry) VALUES (?,?,?,?)')
      .run(id('otp'),encode(['setup',account.id]),otpHash('setup:'+account.id,setupCode),clock()+FIVE_MINUTES);
    if(mobileTo)enqueue(db,{uid:account.id,kind:'setup',title:'کد تنظیم رمز',text:'کد تنظیم رمز حساب',mobiles:[mobileTo],status:mock?'mock':'sent'});
    return {ok:true,delivery,...(mock?{mockCode:setupCode}:{})};
  });
  app.post('/api/subs/verify',async request=>{
    rate(db,'verify-sub:'+request.ip,clock(),60000,5);
    const {code,password}=request.body || {};
    const row=typeof code==='string'&&db.prepare('SELECT * FROM sub_codes WHERE code=? AND archived=0').get(code);
    const good=typeof password==='string' && !bcrypt.truncates(password) && await bcrypt.compare(password,row?.password_hash || dummy);
    check(good && row && !row.used_by,403,'invalid_subsidiary');
    return {name:row.name,ceoMob:row.ceo_mob||undefined,rdMob:row.rd_mob||undefined};
  });
  // Settings: change the verified mobile. The code goes to the new number; nothing changes until it is confirmed.
  const mobileKey=a=>a.role==='fac'?'mob':'mob2';
  const local=value=>String(value||'').replace(/^\+98/,'0');
  app.post('/api/account/mobile/code',async request=>{
    const a=required(request),target=request.body?.mobile,demo=mockDelivery(env,transport);
    check(a.kind==='user',403,'forbidden');
    check(mobile(target),400,'invalid_mobile');
    check(local(target)!==local(decode(a.data).vmob),409,'same_mobile');
    rate(db,'mobile-code:'+a.id,clock(),FIVE_MINUTES,3);
    rate(db,'otp-target:'+local(target),clock(),FIVE_MINUTES,3);
    check(demo||transport.name==='kavenegar',503,'otp_provider_unavailable');
    const code=String(randomInt(10000,100000));
    if(!demo)try{await transport.otp([target],code)}catch{check(false,502,'otp_delivery_failed')}
    db.prepare("DELETE FROM otp WHERE json_extract(binding,'$[0]')='mobile' AND json_extract(binding,'$[1]')=?").run(a.id);
    db.prepare('INSERT INTO otp(id,binding,code_hash,expiry) VALUES (?,?,?,?)')
      .run(id('otp'),encode(['mobile',a.id,local(target)]),otpHash('mobile:'+a.id,code),clock()+FIVE_MINUTES);
    enqueue(db,{uid:a.id,kind:'otp',title:'کد تأیید شماره',text:'درخواست تغییر شماره همراه',mobiles:[target],status:demo?'mock':'sent'});
    return {ok:true,...(demo?{mockCode:code}:{})};
  });
  app.post('/api/account/mobile',async request=>{
    const a=required(request),target=local(request.body?.mobile);
    check(a.kind==='user',403,'forbidden');
    const row=db.prepare('SELECT * FROM otp WHERE binding=?').get(encode(['mobile',a.id,target]));
    check(row&&row.expiry>clock()&&row.attempts<3,403,'otp_invalid');
    if(!equal(row.code_hash,otpHash('mobile:'+a.id,String(request.body?.code||'')))){
      db.prepare('UPDATE otp SET attempts=attempts+1 WHERE id=?').run(row.id);
      check(false,403,'otp_invalid');
    }
    db.transaction(()=>{
      check(db.prepare('DELETE FROM otp WHERE id=? AND attempts<3').run(row.id).changes,403,'otp_invalid');
      const fresh=getAccount(db,a.id),data=decode(fresh.data),key=mobileKey(fresh);
      data.vmob=target;data.reg={...(data.reg||{}),[key]:target};
      if(key==='mob2'&&data.s2d&&Object.hasOwn(data.s2d,'liaison_mob'))data.s2d.liaison_mob=target;
      db.prepare('UPDATE accounts SET data=?,version=version+1 WHERE id=?').run(encode(data),a.id);
      const put=db.prepare('INSERT OR REPLACE INTO profile_values VALUES (?,?,?,?,?)');
      for(const k of key==='mob2'?['mob2','liaison_mob']:['mob'])put.run(a.id,k,encode(target),'تنظیمات حساب',iso());
    })();
    audit(db,request,'mobile.change');
    broadcast([{collection:'accounts',id:a.id}]);
    return {ok:true};
  });
  app.post('/api/logout-others',async request=>{
    const a=required(request);
    const closed=db.prepare('DELETE FROM sessions WHERE account_id=? AND token_hash<>?').run(a.id,request.session).changes;
    audit(db,request,'logout.others');
    return {ok:true,closed};
  });
  function destinations(role,p) {
    check(['fac','kb','nkb','sub'].includes(role)&&object(p),400,'invalid_registration');
    const email=x=>goodText(x,254)&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(x);
    if(role==='fac'){check(mobile(p.mob)&&email(p.mail),400,'invalid_registration');return [p.mob]}
    // Company registration: one SMS code to the liaison's mobile only (v5 client decision).
    check(mobile(p.mob2),400,'invalid_registration');
    return [p.mob2];
  }
  app.post('/api/otp',async request=>{
    const {role,contacts}=request.body||{};
    const targets=destinations(role,contacts), demo=mockDelivery(env,transport);
    if(request.body?.password!==undefined)validPassword(request.body.password);
    rate(db,'otp-ip:'+request.ip,clock(),FIVE_MINUTES,12);
    for(const target of new Set(targets.map(x=>x.toLowerCase().replace(/^\+98/,'0'))))
      rate(db,'otp-target:'+target,clock(),FIVE_MINUTES,3);
    check(demo||transport.name==='kavenegar',503,'otp_provider_unavailable');
    const challenge=id('otp'),codes=[];
    while(codes.length<targets.length){
      const code=String(randomInt(10000,100000));
      if(!codes.includes(code))codes.push(code);
    }
    const x=randomInt(11,60),y=randomInt(2,30);
    if(!demo)try {
      for(const [i,target] of targets.entries()){
        check(mobile(target),502,'otp_delivery_failed');
        await transport.otp([target],codes[i]);
      }
    } catch {check(false,502,'otp_delivery_failed')}
    db.prepare('DELETE FROM otp WHERE binding=?').run(encode([role,...targets]));
    db.prepare('INSERT INTO otp(id,binding,code_hash,expiry) VALUES (?,?,?,?)')
      .run(challenge,encode([role,...targets]),otpHash(challenge,encode([...codes,String(x+y)])),clock()+FIVE_MINUTES);
    enqueue(db,{kind:'otp',title:'کد تأیید ثبت‌نام',text:'درخواست کد تأیید ثبت‌نام',mobiles:targets.filter(mobile),status:demo?'mock':'sent'});
    return {challenge,captcha:[x,y],...(demo?{codes,mock:true}:{})};
  });
  function consumeCodes(b,role,profile){
    const row=db.prepare('SELECT * FROM otp WHERE id=?').get(typeof b.challenge==='string'?b.challenge:'');
    if(!row||row.binding!==encode([role,...destinations(role,profile)])||row.expiry<=clock()||row.attempts>=3)return false;
    const inputs=[...(Array.isArray(b.codes)?b.codes:[]),b.captcha];
    if(!equal(row.code_hash,otpHash(row.id,encode(inputs)))){
      db.prepare('UPDATE otp SET attempts=attempts+1 WHERE id=?').run(row.id);
      return false;
    }
    db.prepare('DELETE FROM otp WHERE id=?').run(row.id);
    return true;
  }
  app.post('/api/faculty/correct',async request=>{
    const actor=required(request),b=request.body||{};
    check(actor.role==='fac'&&actor.kind==='user'&&actor.status==='rejected');
    const reg=clean(b.reg),profile=clean(b.profile);
    check(object(reg)&&object(profile)&&!('pw' in reg)&&!('user' in reg)&&goodText(reg.name,200),400,'invalid_registration');
    const {verifyForm}=require('./policy');
    verifyForm('regf',{...reg,user:actor.username,pw:'unchanged'});
    verifyForm('pfac',profile);
    check(db.prepare('SELECT 1 FROM files WHERE id=? AND owner_id=? AND case_id IS NULL').get(profile.fac_doc,actor.id),403,'invalid_file_reference');
    const data=decode(actor.data);
    const ok=db.transaction(()=>{
      if(reg.mob!==data.vmob&&!consumeCodes(b,'fac',reg))return false;
      data.reg=reg;if(reg.mob!==data.vmob)data.vmob=reg.mob;data.prof={done:1,s1:1,s2:1,d:profile};
      data.fst='wait';delete data.fnote;
      check(db.prepare("UPDATE accounts SET status='pending',name=?,data=?,version=version+1 WHERE id=? AND version=? AND status='rejected'")
        .run(reg.name,encode(data),actor.id,b.version).changes,409,'stale_record');
      const put=db.prepare('INSERT OR REPLACE INTO profile_values VALUES (?,?,?,?,?)');
      for(const [k,v] of Object.entries({...reg,...profile}))put.run(actor.id,k,encode(v),'اصلاح پروفایل',iso());
      return true;
    })();
    check(ok,403,'otp_invalid');
    audit(db,request,'faculty.correct');
    broadcast([{collection:'accounts',id:actor.id}]);
    return {ok:true};
  });
  app.post('/api/register',async (request,reply)=>{
    rate(db,'register:'+request.ip,clock(),60000,12);
    const b=request.body || {};
    const reg=clean(b.profile);
    // A subsidiary keeps its company code as the username and only chooses a new password.
    const user=username(b.role==='sub'?b.subCode:b.username);
    check(object(reg) && user && user!=='admin' && user.length<=100 && ['sub','kb','nkb','fac'].includes(b.role) &&
      goodText(reg.name,200) && mobile(reg.mob) && b.termsAccepted===true,400,'invalid_registration');
    validPassword(b.password);
    const row=db.prepare('SELECT * FROM otp WHERE id=?').get(typeof b.challenge==='string'?b.challenge:'');
    check(row && row.binding===encode([b.role,...destinations(b.role,reg)]) && row.expiry>clock() && row.attempts<3,403,'otp_invalid');
    const hashed=await passwordHash(b.password);
    let sub;
    if(b.role==='sub') {
      sub=typeof b.subCode==='string'&&db.prepare('SELECT * FROM sub_codes WHERE code=? AND archived=0').get(b.subCode);
      check(sub&&!sub.used_by&&reg.name===sub.name&&typeof b.subPassword==='string'&&
        !bcrypt.truncates(b.subPassword)&&await bcrypt.compare(b.subPassword,sub.password_hash),403,'invalid_subsidiary');
      check(b.password!==b.subPassword,400,'password_unchanged');
      delete reg.user;delete reg.ceo_mob;
      // The numbers Novaco entered for this company win over anything the browser sends.
      if(sub.rd_mob)reg.mob=sub.rd_mob;
      require('./policy').verifyRegistration(reg);
      if(sub.ceo_mob)reg.ceo_mob=sub.ceo_mob;
    }
    const newId=id('u');
    const attempt=db.transaction(()=>{
      if(!consumeCodes(b,b.role,reg))return false;
      check(!db.prepare('SELECT 1 FROM accounts WHERE username=?').get(user)&&(b.role==='sub'||!subsidiary(user)),409,'username_taken');
      addAccount(db,{id:newId,kind:'user',role:b.role,username:user,passwordHash:hashed,name:reg.name,
        termsAt:iso(),termsVersion:b.role==='fac'?'v4-fac':'v4-company',status:b.role==='fac'?'pending':'active',data:{reg,vmob:b.role==='fac'?reg.mob:reg.mob2,pts:20,plog:[{n:20,why:'ثبت‌نام',at:iso()}],prof:{},...(sub&&(sub.need_fore||sub.need_inv||sub.need_kbp||sub.need_tax)?{mand:{fore:sub.need_fore?1:0,inv:sub.need_inv?1:0,kbp:sub.need_kbp?1:0,tax:sub.need_tax?1:0}}:{})}});
      if(sub)check(db.prepare('UPDATE sub_codes SET used_by=?,version=version+1 WHERE code=? AND used_by IS NULL AND archived=0 AND version=?').run(newId,sub.code,sub.version).changes,409,'code_used');
      const aliases={name:'co_name',mob:'rd_mob',mail:'rd_mail',mob2:'liaison_mob'};
      const put=db.prepare('INSERT OR REPLACE INTO profile_values VALUES (?,?,?,?,?)');
      for(const [key,value] of Object.entries(reg)) {
        if(value==null||key==='user')continue;
        put.run(newId,key,encode(value),'ثبت‌نام',iso());
        if(b.role!=='fac'&&aliases[key])put.run(newId,aliases[key],encode(value),'ثبت‌نام',iso());
      }
      return true;
    })();
    check(attempt,403,'otp_invalid');
    const a=getAccount(db,newId);
    audit(db,{...request,ip:request.ip,account:a},'register');
    const cfg=require('./sms').config(db);
    const verified=b.role==='fac'?reg.mob:reg.mob2;
    if(cfg.events.account)enqueue(db,{uid:newId,kind:'account',title:'ثبت‌نام',text:'حساب شما ایجاد شد.',mobiles:[verified]});
    broadcast([{collection:'accounts',id:newId}]);
    return authenticate(request,reply,a);
  });
}
function required(request,allowChange=false) {
  check(request.account,401,'unauthenticated');
  check(allowChange||!request.account.force_change,403,'password_change_required');
  return request.account;
}
module.exports = {auth,required,browserId,getAccount,addAccount,accountForSession,identity,passwordHash,username,audit,goodText,rate};
