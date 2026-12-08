'use strict';
const {createHash,createHmac,randomBytes,randomInt,timingSafeEqual} = require('node:crypto');
const bcrypt = require('bcryptjs');
const {check,clean,iso,encode,decode,id,object} = require('./db');
const {mobile,enqueue} = require('./sms');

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
      WHERE s.token_hash=? AND s.idle_until>?`).get(token,now) || null;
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
      const match=await bcrypt.compare(password,account?.password_hash || dummy);
      check(match&&account,401,'invalid_login');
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
      check(db.prepare('UPDATE accounts SET password_hash=?,force_change=0,version=version+1 WHERE id=? AND password_hash=?')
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
    check(target && target.id!=='admin',404,'account_missing');
    const temporaryPassword=randomBytes(18).toString('base64url');
    const hashed=await passwordHash(temporaryPassword);
    db.transaction(()=>{
      db.prepare('UPDATE accounts SET password_hash=?,force_change=1,version=version+1 WHERE id=?').run(hashed,target.id);
      db.prepare('DELETE FROM sessions WHERE account_id=?').run(target.id);
    })();
    audit(db,request,'password.reset');
    broadcast([{collection:'accounts',id:target.id}]);
    return {temporaryPassword};
  });
  app.post('/api/subs/verify',async request=>{
    rate(db,'verify-sub:'+request.ip,clock(),60000,5);
    const {code,password}=request.body || {};
    const row=typeof code==='string'&&db.prepare('SELECT * FROM sub_codes WHERE code=?').get(code);
    const good=typeof password==='string' && !bcrypt.truncates(password) && await bcrypt.compare(password,row?.password_hash || dummy);
    check(good && row && !row.used_by,403,'invalid_subsidiary');
    return {name:row.name};
  });
  app.post('/api/otp',async request=>{
    const {mobile:target}=request.body || {};
    check(mobile(target),400,'invalid_mobile');
    rate(db,'otp-ip:'+request.ip,clock(),FIVE_MINUTES,12);
    rate(db,'otp-target:'+target,clock(),FIVE_MINUTES,3);
    check(transport.name!=='log'||env.DEMO_OTP==='1',503,'otp_provider_unavailable');
    const challenge=id('otp'), code=String(randomInt(10000,100000));
    db.prepare('INSERT INTO otp(id,binding,code_hash,expiry) VALUES (?,?,?,?)')
      .run(challenge,target,otpHash(challenge,code),clock()+FIVE_MINUTES);
    try {await transport.otp([target],code)}
    catch {db.prepare('DELETE FROM otp WHERE id=?').run(challenge);check(false,502,'otp_delivery_failed')}
    enqueue(db,{kind:'otp',title:'کد تأیید ثبت‌نام',text:'درخواست کد تأیید ثبت‌نام',mobiles:[target],status:'sent'});
    return {challenge,...(env.DEMO_OTP==='1'?{code}:{})};
  });
  app.post('/api/register',async (request,reply)=>{
    rate(db,'register:'+request.ip,clock(),60000,12);
    const b=request.body || {};
    const reg=clean(b.profile);
    const user=username(b.username);
    check(object(reg) && user && user!=='admin' && user.length<=100 && ['sub','kb','nkb','fac'].includes(b.role) &&
      goodText(reg.name,200) && mobile(reg.mob) && b.termsAccepted===true,400,'invalid_registration');
    const row=db.prepare('SELECT * FROM otp WHERE id=?').get(typeof b.challenge==='string'?b.challenge:'');
    check(row && row.binding===reg.mob && row.expiry>clock() && row.attempts<3,403,'otp_invalid');
    const hashed=await passwordHash(b.password);
    let sub;
    if(b.role==='sub') {
      sub=typeof b.subCode==='string'&&db.prepare('SELECT * FROM sub_codes WHERE code=?').get(b.subCode);
      check(sub&&!sub.used_by&&reg.name===sub.name&&typeof b.subPassword==='string'&&
        !bcrypt.truncates(b.subPassword)&&await bcrypt.compare(b.subPassword,sub.password_hash),403,'invalid_subsidiary');
    }
    const newId=id('u');
    const attempt=db.transaction(()=>{
      const latest=db.prepare('SELECT * FROM otp WHERE id=?').get(row.id);
      if(!latest||latest.expiry<=clock()||latest.attempts>=3)return false;
      if(!equal(latest.code_hash,otpHash(row.id,typeof b.code==='string'?b.code:''))) {
        db.prepare('UPDATE otp SET attempts=attempts+1 WHERE id=?').run(row.id);
        return false;
      }
      check(!db.prepare('SELECT 1 FROM accounts WHERE username=?').get(user),409,'username_taken');
      addAccount(db,{id:newId,kind:'user',role:b.role,username:user,passwordHash:hashed,name:reg.name,
        termsAt:iso(),termsVersion:'r3-demo-1',status:b.role==='fac'?'pending':'active',data:{reg,vmob:reg.mob,pts:20,plog:[{n:20,why:'ثبت‌نام',at:iso()}],prof:{},...(sub&&(sub.need_fore||sub.need_inv)?{mand:{fore:sub.need_fore?1:0,inv:sub.need_inv?1:0}}:{})}});
      if(sub)check(db.prepare('UPDATE sub_codes SET used_by=? WHERE code=? AND used_by IS NULL').run(newId,sub.code).changes,409,'code_used');
      const aliases={name:'co_name',mob:'rd_mob',mail:'rd_mail',mob2:'liaison_mob'};
      const put=db.prepare('INSERT OR REPLACE INTO profile_values VALUES (?,?,?,?,?)');
      for(const [key,value] of Object.entries(reg)) {
        if(value==null||key==='user')continue;
        put.run(newId,key,encode(value),'ثبت‌نام',iso());
        if(b.role!=='fac'&&aliases[key])put.run(newId,aliases[key],encode(value),'ثبت‌نام',iso());
      }
      db.prepare('DELETE FROM otp WHERE id=?').run(row.id);
      return true;
    })();
    check(attempt,403,'otp_invalid');
    const a=getAccount(db,newId);
    audit(db,{...request,ip:request.ip,account:a},'register');
    const cfg=require('./sms').config(db);
    if(cfg.events.account)enqueue(db,{uid:newId,kind:'account',title:'ثبت‌نام',text:'حساب شما ایجاد شد.',mobiles:[reg.mob]});
    broadcast([{collection:'accounts',id:newId}]);
    return authenticate(request,reply,a);
  });
}
function required(request,allowChange=false) {
  check(request.account,401,'unauthenticated');
  check(allowChange||!request.account.force_change,403,'password_change_required');
  return request.account;
}
module.exports = {auth,required,browserId,getAccount,addAccount,accountForSession,identity,passwordHash,username,audit,goodText};
