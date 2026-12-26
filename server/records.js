'use strict';
const {check,clean,object,encode,decode,id,iso,award} = require('./db');
const {required,browserId,getAccount,addAccount,passwordHash,username,audit,goodText} = require('./auth');
const {SV,ACCESS,user,admin,specialist,support,supervisory,canRead,canSeeService,canEditService,canAddSubs,validId,verifyNumericAnswers,POINTS,rankBoard} = require('./policy');
const {getCase,viewCase,insertCase,updateCase,stepBack,same,inbox,fileIds,caseCipher,recognizedOnboarding} = require('./cases');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {randomInt} = crypto;
const TAX_ASSETS=['commitment-letter-band-b.docx','outsourced-project-questionnaire.xlsx','trl-guide.pdf','depreciation-table.pdf','regulation-band-b.pdf','guideline-band-b.pdf','tax-support-rules.pdf'];
const {VERSIONS,activeVersions,currentVersion,TAX_REG_TYPES}=require('./tax-rules');
function canReadTaxAsset(a){
  if(!a)return false;
  if(admin(a)||canSeeService(a,'tax'))return true;
  return !!(user(a)&&ACCESS[a.role]?.includes('tax'));
}
const COMMITMENT_EXT=/^(pdf|doc|docx|xls|xlsx|png|jpg|jpeg|webp)$/i;
function publicPrep(prep){
  if(!object(prep))return undefined;
  const {branch,handoff,commitmentStatus,commitmentFile,commitmentReason,profileDone,personnel,goods,equipment,reveals}=prep;
  return {branch,handoff:handoff?1:0,commitmentStatus,commitmentFile,commitmentReason,profileDone,personnel,goods,equipment,reveals:Array.isArray(reveals)?reveals:[]};
}
const sms = require('./sms');
const {staffRoutes,managerId} = require('./staff');
const {avatarKey} = require('./avatars');
const {ticketRoutes,viewChat,threadsFor,findChat,canChat,desk,team} = require('./tickets');
const {accountRoutes} = require('./accounts');
const {readPhones,fixedPhones,fixedKeys,applyFixed,ceoRows,updateAccountPhones} = require('./phones');

const publicAccount = a => ({id:a.id,name:a.name,role:a.role});
function repo(db,uid) {
  return Object.fromEntries(db.prepare('SELECT * FROM profile_values WHERE account_id=?').all(uid)
    .map(r=>[r.key,{v:JSON.parse(r.value),from:r.source_form,at:r.updated_at}]));
}
function accountView(db,row,actor) {
  const view=accountFields(db,row,actor), av=avatarKey(db,row.id);
  return av?{...view,av}:view;
}
function accountFields(db,row,actor) {
  const full=actor.id===row.id||admin(actor)||supervisory(actor);
  if(!full) {
    if(user(row)) {
      const data=decode(row.data);
      const extra={...(canSeeService(actor,'inv')?{pts:data.pts||0}:{}),
        ...(canEditService(actor,'tax')?{version:row.version,taxPrep:publicPrep(data.taxPrep)}:{})};
      return {...publicAccount(row),...extra};
    }
    if(specialist(row))return {id:row.id,name:row.name,ok:true};
    const manager = managerId(db,row.id);
    return {id:row.id,name:row.name,kind:row.role,perm:decode(row.data).perm,
      ...(manager===actor.id?{managerId:manager}:{})};
  }
  const base={...decode(row.data),...publicAccount(row),user:row.username,version:row.version};
  delete base.taxCipher;
  if(base.taxPrep)base.taxPrep=publicPrep(base.taxPrep);
  const known=user(row)?recognizedOnboarding(db,row.id):'';
  if(known)base.taxRecognized=known;
  if(user(row)) return {...base,...(row.role==='sub'?{fixed:fixedPhones(db,row.id)||undefined}:{}),repo:repo(db,row.id),terms:row.terms_at?{version:row.terms_version,acceptedAt:row.terms_at}:undefined};
  if(specialist(row))return {...base,ok:true,termsPending:!row.terms_at,terms:row.terms_at?{version:row.terms_version,acceptedAt:row.terms_at}:undefined};
  return {...base,kind:row.role,managerId:managerId(db,row.id),disabled:row.status==='disabled'};
}
function accountProfile(a){
  try{return typeof a?.data==='string'?decode(a.data):(a?.data||{})}catch{return {}}
}
function callsReady(a){
  if(!a||a.force_change)return false;
  if(canSeeService(a,'call'))return true;
  if(!user(a)||!ACCESS[a.role]?.includes('call'))return false;
  const profile=accountProfile(a);
  if(a.role==='fac')return true;
  if(a.role==='kb'||a.role==='nkb')return profile.ast==='ok';
  return !!profile.s2;
}
function callVisible(a,call){
  if(canSeeService(a,'call'))return true;
  return callsReady(a)&&(call.who==='هر دو'||call.who===(a.role==='fac'?'فقط اعضای هیئت علمی':'فقط شرکت‌ها'));
}
function downloadable(db,a,file) {
  if(!a)return false;
  // A file sent in a ticket is open to the people of that ticket.
  const sent=!file.case_id&&db.prepare('SELECT c.*,m.kind AS mk FROM chat_messages m JOIN chats c ON c.id=m.chat_id WHERE m.file_id=?').get(file.id);
  if(sent&&canChat(a,sent)&&(sent.mk!=='note'||sent.account_id!==a.id))return true;
  if(support(a))return file.owner_id===a.id&&!file.case_id;
  if(file.owner_id===a.id&&!file.case_id)return true;
  if(!file.case_id && db.prepare("SELECT data FROM calls WHERE json_extract(data,'$.poster')=? OR json_extract(data,'$.rfp')=?")
    .all(file.id,file.id).some(r=>callVisible(a,decode(r.data))))return true;
  if(user(a)&&a.role==='sub'&&a.status==='active'&&db.prepare(
    "SELECT data FROM plans WHERE owner_id=? AND (case_id=? OR ? IS NULL)").all(file.owner_id,file.case_id,file.case_id)
    .some(r=>{const d=decode(r.data).d;return d?.cat===file.id||d?.media?.includes(file.id)}))return true;
  if(!file.case_id) {
    const owner=getAccount(db,file.owner_id);
    const prep=owner&&decode(owner.data).taxPrep;
    if(prep&&prep.commitmentFile===file.id&&(a.id===owner.id||admin(a)||supervisory(a)||canEditService(a,'tax')))return true;
    return user(owner) && (admin(a)||supervisory(a));
  }
  const c=getCase(db,file.case_id);
  if(!canRead(db,a,c))return false;
  if(canSeeService(a,c.svc))return true;
  const visible=viewCase(db,c,a);
  return file.owner_id===a.id || fileIds([visible.d,visible.thread,visible.log,visible.meet,visible.xs,visible.callWorkbook]).has(file.id);
}
// Everyone sees the ranking. It carries names and points only: no ids, no services, no contact details.
function rankingFor(db,a) {
  const won=new Map(db.prepare("SELECT owner_id,COUNT(DISTINCT svc) AS n FROM cases WHERE cur='xok' GROUP BY owner_id").all().map(r=>[r.owner_id,r.n]));
  const accounts=db.prepare("SELECT id,name,role,data FROM accounts WHERE kind='user' AND role IN ('sub','kb','nkb') AND status='active'").all()
    .map(row=>{const d=decode(row.data)||{};return {id:row.id,name:row.name,role:row.role,pts:d.pts,plog:d.plog,done:won.get(row.id),hide:d.rankHide===1}});
  return rankBoard(accounts,Date.now(),a?.id,!!a&&(admin(a)||supervisory(a)));
}
function displayRank(db) {
  return db.prepare("SELECT id,name,data FROM accounts WHERE kind='user' AND role='sub'").all()
    .map(row=>({u:{id:row.id,name:row.name},score:decode(row.data)?.pts||0}))
    .sort((a,b)=>b.score-a.score||a.u.name.localeCompare(b.u.name,'fa')||a.u.id.localeCompare(b.u.id));
}
function projected(db,a) {
  const empty={seq:100,users:[],staff:[],experts:[],cases:[],calls:[],subs:[],plans:[],opps:[],inbox:{},sms:[],chats:{},blobs:{}};
  if(!a) {
    empty.subs=db.prepare('SELECT name FROM sub_codes WHERE archived=0 AND used_by IS NULL ORDER BY name').all();
    empty.board=rankingFor(db);
    return empty;
  }
  if(a.force_change)return empty;
  const cases=db.prepare('SELECT * FROM cases ORDER BY created_at,id').all().filter(c=>canRead(db,a,c));
  const threads=threadsFor(db,a);
  const requesterIds=new Set(threads.map(t=>t.account_id));
  const visibleUsers=new Set(cases.flatMap(c=>[c.owner_id,...db.prepare('SELECT account_id FROM case_participants WHERE case_id=?').pluck().all(c.id)]));
  const adminOrLeader=admin(a)||supervisory(a);
  for(const row of db.prepare('SELECT * FROM accounts ORDER BY created_at,id').all()) {
    if(user(row)) {
      if(row.id===a.id||adminOrLeader||visibleUsers.has(row.id)||requesterIds.has(row.id))empty.users.push(accountView(db,row,a));
    } else if(specialist(row)) {
      if(row.id===a.id||adminOrLeader||visibleUsers.has(row.id)||canEditService(a,'need'))empty.experts.push(accountView(db,row,a));
    } else if(row.kind!=='admin') {
      const inCaseTeam = row.kind==='staff' && !support(a) && cases.some(c=>canSeeService(row,c.svc));
      const directReport = row.kind==='staff' && managerId(db,row.id)===a.id;
      if(admin(a)||row.status!=='disabled'&&(row.id===a.id||adminOrLeader||inCaseTeam||directReport))
        empty.staff.push(accountView(db,row,a));
    }
  }
  if(canEditService(a,'tax')){
    for(const row of db.prepare("SELECT * FROM accounts WHERE kind='user'").all()){
      const prep=decode(row.data).taxPrep;
      if(prep&&(prep.commitmentStatus==='submitted'||prep.handoff===1)&&!empty.users.some(u=>u.id===row.id))
        empty.users.push(accountView(db,row,a));
    }
  }
  if(user(a)&&ACCESS[a.role]?.includes('fb'))empty.directory=db.prepare("SELECT id,name,role FROM accounts WHERE kind='user' AND role IN ('sub','kb') AND status='active'").all();
  empty.cases=cases.map(c=>viewCase(db,c,a));
  if(callsReady(a))
    empty.calls=db.prepare('SELECT * FROM calls').all().map(r=>({...decode(r.data),id:r.id,version:r.version})).filter(c=>callVisible(a,c));
  if(adminOrLeader||canAddSubs(a))empty.subs=db.prepare('SELECT code,name,used_by,version,need_fore,need_inv,need_kbp,need_tax,ceo_mob,rd_mob FROM sub_codes WHERE archived=0').all().map(({used_by,ceo_mob,rd_mob,need_fore,need_inv,need_kbp,need_tax,...r})=>({...r,fore:!!need_fore,inv:!!need_inv,kbp:!!need_kbp,tax:!!need_tax,ceoMob:ceo_mob||'',rdMob:rd_mob||'',uid:used_by,used:!!used_by}));
  if(canSeeService(a,'plans')||(user(a)&&ACCESS[a.role]?.includes('plans')))
    empty.plans=db.prepare('SELECT * FROM plans').all().map(r=>({...decode(r.data),version:r.version}));
  empty.inbox[browserId(a)]=db.prepare('SELECT * FROM inbox WHERE account_id=? ORDER BY rowid DESC').all(a.id)
    .map(r=>({...decode(r.data),read:!!r.read,version:r.version}));
  empty.chats=Object.fromEntries(threads.map(t=>[t.id,viewChat(db,t,a)]));
  if(desk(a)||threads.some(t=>t.assignee===a.id))empty.ticketTeam=team(db,a);
  const allowedFiles=db.prepare('SELECT * FROM files').all().filter(f=>downloadable(db,a,f));
  empty.blobs=Object.fromEntries(allowedFiles.map(f=>[f.id,{n:f.name,url:'/api/files/'+f.id,mime:f.mime}]));
  if(admin(a)) {
    empty.adminAv=avatarKey(db,a.id)||'';
    empty.sms=db.prepare('SELECT data FROM sms_log').all().map(r=>decode(r.data));
    const cfg=db.prepare("SELECT * FROM settings WHERE id='sms'").get();
    empty.smsSettings={...sms.config(db),version:cfg?.version||0};
  }
  empty.board=rankingFor(db,a);
  return empty;
}
function tableOk(rows){
  return Array.isArray(rows)&&rows.length<=40&&rows.every(row=>Array.isArray(row)&&row.length<=8&&row.every(cell=>typeof cell==='string'&&cell.length<=200));
}
function filled(rows){return tableOk(rows)&&rows.some(row=>row.some(cell=>cell.trim()))}
function storeTaxPrep(db,a,current,t){
  check(object(t));
  const out={...(current.taxPrep||{})};
  if(t.branch&&!out.handoff&&out.commitmentStatus!=='accepted'&&out.commitmentStatus!=='submitted'){
    check(['has','none'].includes(t.branch));out.branch=t.branch;
  }
  if(t.commitmentFile){
    check(typeof t.commitmentFile==='string'&&/^file-[a-f0-9-]{36}$/.test(t.commitmentFile));
    const file=db.prepare('SELECT owner_id,case_id FROM files WHERE id=?').get(t.commitmentFile);
    check(file&&file.owner_id===a.id&&!file.case_id,403,'invalid_file_reference');
    const stored=db.prepare('SELECT name FROM files WHERE id=?').get(t.commitmentFile);
    check(COMMITMENT_EXT.test(path.extname(stored.name).slice(1)),415,'unsupported_file');
    const unchanged=out.commitmentFile===t.commitmentFile&&(out.commitmentStatus==='accepted'||out.commitmentStatus==='submitted');
    if(!unchanged){out.branch='none';out.commitmentFile=t.commitmentFile;out.commitmentStatus='submitted';out.commitmentReason=''}
  }
  if(t.profileDone===1){
    const known=recognizedOnboarding(db,a.id);
    const branchReady=(out.branch==='has'&&out.handoff===1)||(out.branch==='none'&&(out.commitmentStatus==='submitted'||out.commitmentStatus==='accepted'))||!!known;
    check(branchReady,403,'tax_onboarding_required');
    check(filled(t.personnel)&&filled(t.goods)&&filled(t.equipment),400,'required_form_field');
    const {FORMS,startedRowError}=require('./policy'),tables=FORMS.txprof.s.flatMap(s=>s[2]);
    for(const [key,rows] of [['tx_people',t.personnel],['tx_goods',t.goods],['tx_equip',t.equipment]])startedRowError(tables.find(f=>f[4]===key),rows);
    out.personnel=t.personnel;out.goods=t.goods;out.equipment=t.equipment;out.profileDone=1;
  }
  current.taxPrep=out;
}
function applyAccount(db,a,record) {
  const row=getAccount(db,record.id);
  check(row&&row.kind===({users:'user',experts:'expert',staff:'staff'})[record.collection] || row&&record.collection==='staff'&&support(row));
  check(!supervisory(a)&&row.version===record.version,supervisory(a)?403:409,'stale_record');
  const current=decode(row.data), next=record.data;
  if(row.id!==a.id) {
    check(admin(a)&&user(row)&&Object.keys(next).every(k=>['ast','fst','anote','fnote'].includes(k)));
    const statusKey=row.role==='fac'?'fst':'ast';
    check(['ok','rej'].includes(next[statusKey])&&current[statusKey]==='wait');
    Object.assign(current,next);
    const status=next[statusKey]==='ok'?'active':'rejected';
    const reason=next[row.role==='fac'?'fnote':'anote'];
    const note=status==='rejected'&&typeof reason==='string'?reason.trim():'';
    const outcome=status==='active'?'حساب شما تأیید شد.':'حساب شما تأیید نشد.';
    const text=outcome+(note?' دلیل: '+note:'');
    db.prepare('UPDATE accounts SET status=?,data=?,version=version+1 WHERE id=?').run(status,encode(current),row.id);
    inbox(db,row.id,{title:'نتیجه بررسی ثبت‌نام',text,event:'account',smsText:outcome});
    return;
  }
  const allowed=user(a)?['name','reg','repo','s2','s2d','s2dr','s2x','prof','ast','fst','taxPrep','taxCipher','smsOff','rankHide']:specialist(a)?['name','terms','termsPending']:['name'];
  check(!support(a) && Object.keys(next).every(k=>allowed.includes(k)));
  const name=next.name??row.name;
  check(goodText(name,200));
  let status=row.status,termsAt=row.terms_at,termsVersion=row.terms_version;
  if(user(a)){
    if(next.smsOff!==undefined){check([0,1].includes(next.smsOff));current.smsOff=next.smsOff}
    if(next.rankHide!==undefined){check([0,1].includes(next.rankHide));current.rankHide=next.rankHide}
    // The verified number changes only through the code flow in auth.js.
    const phoneKey=row.role==='fac'?'mob':'mob2';
    if(object(next.reg)&&current.vmob&&current.reg?.[phoneKey]===current.vmob)next.reg[phoneKey]=current.vmob;
    // The numbers Novaco entered stay as they are, whatever the browser sends.
    const fixed=row.role==='sub'?fixedPhones(db,row.id):null;
    if(fixed)applyFixed(fixed,{reg:object(next.reg)?next.reg:null,forms:[next.s2d,next.s2dr,next.prof?.d].filter(object)});
    if(row.role==='fac'&&row.status==='rejected')check(false,403,'use_correction_form');
    if(object(next.s2d)&&row.role!=='fac'&&(next.s2===1||current.s2===1)){
      if(row.role==='sub'&&current.s2d?.cbs_wbs&&!next.s2d.cbs_wbs)next.s2d={...next.s2d,cbs_wbs:current.s2d.cbs_wbs};
      next.s2d=require('./policy').cleanS2(db,a,next.s2d);
    }
    if(object(next.s2d)&&row.role==='sub'&&(next.s2===1||current.s2===1))next.s2x=require('./policy').supplementaryDone(next.s2d);
    if(object(next.prof?.d)&&!same(next.prof.d,current.prof?.d))
      (next.prof.done?require('./policy').verifyForm:verifyNumericAnswers)(row.role==='fac'?'pfac':'pcom',next.prof.d);
    for(const key of ['reg','s2d','s2dr','prof'])if(Object.hasOwn(next,key)){
      check(object(next[key]));current[key]=next[key];
    }
    if(row.role==='fac'&&current.prof?.done&&!(current.plog||[]).some(p=>p.why==='تکمیل پروفایل'))award(current,POINTS.info,'تکمیل پروفایل');
    if(Object.hasOwn(next,'s2x')){
      const why='تکمیل اطلاعات تکمیلی';
      if(next.s2x&&!current.s2x&&!(current.plog||[]).some(p=>p.why===why))award(current,POINTS.extra,why);
      current.s2x=next.s2x?1:0;
    }
    if(next.s2===1&&object(next.s2d)&&row.role!=='fac'){if(!current.s2)award(current,POINTS.info,'اطلاعات شرکت');current.s2=1}
    if(next.ast!==undefined) {
      check(['kb','nkb'].includes(row.role)&&next.ast==='wait'&&current.s2===1&&(object(next.s2d)||object(current.s2d))&&(!current.ast||['wait','rej'].includes(current.ast)));
      current.ast='wait';status='pending';
    }
    if(next.fst!==undefined) {
      check(row.role==='fac'&&next.fst==='wait'&&object(next.prof?.d));current.fst='wait';status='pending';
    }
    if(next.taxCipher){check(caseCipher(next.taxCipher));current.taxCipher=next.taxCipher;current.taxPrep={...(current.taxPrep||{}),branch:'has',handoff:1}}
    if(next.taxPrep)storeTaxPrep(db,a,current,next.taxPrep);
    if(next.repo) {
      check(object(next.repo)&&Object.keys(next.repo).length<=3000);
      const put=db.prepare('INSERT OR REPLACE INTO profile_values VALUES (?,?,?,?,?)');
      for(const [key,value] of Object.entries(next.repo)) {
        check(validId(key)&&object(value)&&Object.hasOwn(value,'v')&&!/^invx_/.test(key));
        const kept=fixedKeys(fixed)[key]??(key==='ceo'&&fixed?.ceo_mob&&Array.isArray(value.v)?ceoRows(value.v,fixed.ceo_mob):value.v);
        put.run(row.id,key,encode(kept),'پروفایل کاربر',iso());
      }
    }
  } else if(specialist(a)&&next.terms) {
    check(!row.terms_at&&next.terms.version==='r3-demo-1');
    termsAt=iso();termsVersion='r3-demo-1';
  }
  db.prepare('UPDATE accounts SET data=?,name=?,status=?,terms_at=?,terms_version=?,version=version+1 WHERE id=?')
    .run(encode(current),name,status,termsAt,termsVersion,row.id);
}
function updateSettings(db,a,record) {
  check(admin(a)&&record.id==='sms');
  const before=db.prepare("SELECT version FROM settings WHERE id='sms'").get();
  check(record.version===(before?.version||0),409,'stale_record');
  const value=record.data;
  const old=sms.config(db);
  for(const group of ['events','to']) {
    if(!value[group])continue;
    check(object(value[group])&&Object.entries(value[group]).every(([k,v])=>Object.hasOwn(old[group],k)&&typeof v==='boolean'));
    Object.assign(old[group],value[group]);
  }
  if(value.period!==undefined) {
    check(['monthly','quarterly','off'].includes(value.period));old.period=value.period;
  }
  db.prepare("INSERT INTO settings (id,data) VALUES ('sms',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,version=version+1").run(encode(old));
}
function apply(db,a,record) {
  check(object(record)&&validId(record.id)&&Number.isSafeInteger(record.version)&&record.version>=0&&object(record.data),400,'invalid_record');
  const {collection,id:rid,version}=record;
  const data=clean(record.data);
  const entry={collection,id:rid,version,data};
  check(!supervisory(a));
  if(collection==='cases') {
    const row=getCase(db,rid);
    return row?updateCase(db,a,row,entry):insertCase(db,a,entry);
  }
  if(['users','experts','staff'].includes(collection))return applyAccount(db,a,entry);
  if(collection==='inbox') {
    const row=db.prepare('SELECT * FROM inbox WHERE id=? AND account_id=?').get(rid,a.id);
    check(row&&typeof data.read==='boolean'&&Object.keys(data).length===1);check(row.version===version,409,'stale_record');
    db.prepare('UPDATE inbox SET read=?,version=version+1 WHERE id=?').run(data.read?1:0,rid);return;
  }
  if(collection==='calls') {
    check(canEditService(a,'call')&&version===0&&goodText(data.title,300)&&goodText(data.code,150)&&/^[\p{L}\p{N}\-_ ./]{1,60}$/u.test(data.code)&&
      ['هر دو','فقط شرکت‌ها','فقط اعضای هیئت علمی'].includes(data.who));
    check(!db.prepare('SELECT 1 FROM calls WHERE id=?').get(rid),409,'stale_record');
    const {title,code,who,dl,desc,poster,rfp}=data;
    for(const id of [poster,rfp].filter(Boolean))
      check(typeof id==='string'&&db.prepare('SELECT 1 FROM files WHERE id=? AND owner_id=? AND case_id IS NULL').get(id,a.id),403,'invalid_file_reference');
    db.prepare('INSERT INTO calls(id,data) VALUES (?,?)').run(rid,encode({id:rid,title,code,who,dl,desc,poster,rfp}));return;
  }
  if(collection==='plans') {
    const row=db.prepare('SELECT * FROM plans WHERE id=?').get(rid);
    check(row&&(row.owner_id===a.id||admin(a)));check(row.version===version,409,'stale_record');
    if(data.deleted===true)db.prepare('DELETE FROM plans WHERE id=?').run(rid);
    else {
      const current=decode(row.data);
      check(Object.keys(data).every(key=>['d','t'].includes(key)));
      if(data.d){
        require('./policy').verifyForm('pl1',data.d);
        for(const ref of [...data.d.media,data.d.cat].filter(Boolean))
          check(db.prepare('SELECT 1 FROM files WHERE id=? AND owner_id=? AND (case_id IS NULL OR case_id=?)').get(ref,row.owner_id,row.case_id),403,'invalid_file_reference');
      }
      db.prepare('UPDATE plans SET data=?,version=version+1 WHERE id=?').run(encode({...current,...data}),rid);
    }
    return;
  }
  if(collection==='settings')return updateSettings(db,a,entry);
  check(false);
}
function canSeeEvent(db,a,e) {
  if(!a||a.force_change)return false;
  if(e.collection==='draft')return e.id===a.id;
  if(e.collection==='cases')return canRead(db,a,getCase(db,e.id));
  if(e.collection==='chats')return canChat(a,findChat(db,e.id));
  if(e.collection==='calls')return callsReady(a);
  if(e.collection==='plans')return canSeeService(a,'plans')||(user(a)&&ACCESS[a.role]?.includes('plans'));
  if(e.collection==='inbox')return !!db.prepare('SELECT 1 FROM inbox WHERE id=? AND account_id=?').get(e.id,a.id);
  if(e.collection==='inbox-read-all')return e.id===a.id;
  if(e.collection==='subs')return canAddSubs(a);
  if(e.collection==='settings')return admin(a);
  return e.id===a.id||admin(a)||supervisory(a);
}
const codeFree=(db,code)=>!db.prepare('SELECT 1 FROM sub_codes WHERE code=? COLLATE NOCASE').get(code)&&!db.prepare('SELECT 1 FROM accounts WHERE username=?').get(username(code));
// The next code continues the series that most companies already use (same prefix, same number of digits).
function nextSubCode(db){
  const series=new Map();
  for(const code of db.prepare('SELECT code FROM sub_codes').pluck().all()){
    const m=/^(.*?)(\d{1,9})$/.exec(code);if(!m)continue;
    const key=m[1]+'|'+m[2].length, x=series.get(key)||{prefix:m[1],size:m[2].length,count:0,last:0};
    x.count++;x.last=Math.max(x.last,+m[2]);series.set(key,x);
  }
  const best=[...series.values()].sort((a,b)=>b.count-a.count)[0]||{prefix:'',size:4,last:1000};
  for(let n=best.last+1;;n++){const code=best.prefix+String(n).padStart(best.size,'0');if(codeFree(db,code))return code}
}
// No letters or digits that look alike, because people read this aloud and type it.
function newPassword(){
  const set='abcdefghjkmnpqrstuvwxyz23456789', part=()=>Array.from({length:5},()=>set[randomInt(set.length)]).join('');
  return part()+'-'+part();
}
function records(app,{db,directory,clock=Date.now,broadcast,taxAssetsDir}) {
  staffRoutes(app,{db,broadcast,projected});
  ticketRoutes(app,{db,broadcast,projected,clock});
  accountRoutes(app,{db,directory,clock,broadcast,projected});
  const assetRoot=taxAssetsDir||path.join(__dirname,'..','assets');
  app.get('/api/tax/rules',async r=>{
    required(r);
    return {current:currentVersion(),versions:VERSIONS,active:activeVersions(),types:TAX_REG_TYPES};
  });
  app.get('/api/tax/assets',async r=>{
    const a=required(r);
    check(canReadTaxAsset(a),403,'forbidden');
    return {items:TAX_ASSETS.map(name=>{
      const filename=path.join(assetRoot,name);
      if(!fs.existsSync(filename))return {name,status:'pending'};
      const bytes=fs.readFileSync(filename);
      return {name,status:'present',size:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
    })};
  });
  app.get('/api/tax/assets/:name',async (r,reply)=>{
    const a=required(r);
    check(canReadTaxAsset(a),403,'forbidden');
    check(TAX_ASSETS.includes(r.params.name),404,'not_found');
    const filename=path.join(assetRoot,r.params.name);
    check(fs.existsSync(filename),404,'asset_pending');
    return reply.header('content-disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(r.params.name)).send(fs.createReadStream(filename));
  });
  app.post('/api/tax/commitment',async r=>{
    const a=required(r);check(admin(a)||canEditService(a,'tax'));
    const body=r.body||{};
    check(['accepted','rejected'].includes(body.status),400,'invalid_request');
    if(body.status==='rejected')check(goodText(body.reason,500));
    const row=getAccount(db,body.accountId);
    check(user(row)&&row.version===body.version,409,'stale_record');
    const data=decode(row.data);
    check(data.taxPrep&&data.taxPrep.branch==='none'&&data.taxPrep.commitmentStatus==='submitted',403,'forbidden');
    data.taxPrep.commitmentStatus=body.status;
    data.taxPrep.commitmentReason=body.status==='rejected'?String(body.reason).trim():'';
    db.prepare('UPDATE accounts SET data=?,version=version+1 WHERE id=?').run(encode(data),row.id);
    inbox(db,row.id,{title:'تعهدنامه اعتبار مالیاتی',text:body.status==='accepted'?'تعهدنامه پذیرفته شد.':'تعهدنامه رد شد. '+(data.taxPrep.commitmentReason||''),event:'account'});
    audit(db,r,'tax.commitment');
    broadcast([{collection:'accounts',id:row.id}]);
    return {ok:true};
  });
  app.post('/api/tax/reveal',async r=>{
    const a=required(r);check(admin(a));
    const row=getAccount(db,r.body?.accountId);
    check(user(row));
    const data=decode(row.data);
    check(data.taxPrep&&data.taxPrep.handoff===1&&caseCipher(data.taxCipher),403,'forbidden');
    data.taxPrep.reveals=[...(Array.isArray(data.taxPrep.reveals)?data.taxPrep.reveals:[]),{at:iso(),by:a.id}].slice(-50);
    db.prepare('UPDATE accounts SET data=?,version=version+1 WHERE id=?').run(encode(data),row.id);
    audit(db,r,'tax.reveal');
    broadcast([{collection:'accounts',id:row.id}]);
    return {cipher:data.taxCipher};
  });
  app.get('/api/state',async r=>({state:projected(db,r.account)}));
  app.post('/api/inbox/read-all',async r=>{
    const a=required(r);
    const updated=db.prepare('UPDATE inbox SET read=1,version=version+1 WHERE account_id=? AND read=0').run(a.id);
    if(updated.changes){
      audit(db,r,'inbox.read-all');
      broadcast([{collection:'inbox-read-all',id:a.id}]);
    }
    return {state:projected(db,a)};
  });
  app.post('/api/cases/:id/step-back',async r=>{
    const a=required(r), body=r.body||{};
    db.transaction(()=>stepBack(db,a,getCase(db,r.params.id),body))();
    audit(db,r,'cases.step-back');
    broadcast([{collection:'cases',id:r.params.id}]);
    return {state:projected(db,a)};
  });
  app.patch('/api/records',async r=>{
    const a=required(r);
    const changes=r.body?.records || [r.body];
    check(Array.isArray(changes)&&changes.length>0&&changes.length<=40,400,'invalid_batch');
    const events=db.transaction(()=>changes.map(record=>{
      const {collection,id,data}=record||{};
      const keys=Object.keys(data||{});
      let profileDraft=false;
      if(collection==='users'&&id===a.id&&object(data?.prof)){
        const {dr:oldDraft,...before}=decode(getAccount(db,id)?.data).prof||{};
        const {dr:newDraft,...after}=data.prof;
        profileDraft=object(newDraft)&&same(before,after);
      }
      const draft=keys.length>0&&(collection==='cases'&&keys.every(key=>['dr','proposalDrafts','proposalDraftMode','callWorkbook'].includes(key))||
        collection==='users'&&keys.every(key=>key==='s2dr'||key==='prof'&&profileDraft));
      apply(db,a,record);
      return draft?{collection:'draft',id:a.id}:{collection,id};
    }))();
    audit(db,r,'records.patch');
    broadcast(events);
    return {state:projected(db,a)};
  });
  app.get('/api/sms/settings',async r=>{
    check(admin(required(r)));return {settings:sms.config(db)};
  });
  app.post('/api/sms/score',async r=>{
    check(admin(required(r)));require('./jobs').scores(db,new Date());audit(db,r,'sms.score');return {ok:true};
  });
  app.patch('/api/sms/settings',async r=>{
    const a=required(r);
    updateSettings(db,a,{id:'sms',version:r.body?.version,data:clean(r.body?.settings)});
    audit(db,r,'sms.settings');
    return {settings:sms.config(db)};
  });
  app.post('/api/accounts',async r=>{
    const a=required(r);check(admin(a));
    const b=r.body||{}, name=b.name, userName=username(b.username);
    check(validId(b.id)&&goodText(name,200)&&userName&&userName!=='admin'&&userName.length<=100&&
      ['staff','expert','support'].includes(b.kind),400,'invalid_account');
    const role=b.kind==='staff'?b.role:b.kind;
    check(b.kind!=='staff'||['unit','ceo','sup'].includes(role),400,'invalid_role');
    const hashed=await passwordHash(b.password);
    const permissionEntries=Object.entries(b.perm||{});
    check(permissionEntries.every(([k,v])=>Object.hasOwn(SV,k)&&['expert','manager','observer'].includes(v)),400,'invalid_permission');
    const data=b.kind==='expert'?{d:clean(b.profile||{}),sc:[]}:{perm:role==='unit'?Object.fromEntries(permissionEntries):{},...(role==='unit'&&b.desk===true?{desk:1}:{}),...(role==='unit'&&b.subs===true?{subs:1}:{})};
    db.transaction(()=>{
      check(!getAccount(db,b.id)&&!db.prepare('SELECT 1 FROM accounts WHERE username=?').get(userName),409,'username_taken');
      addAccount(db,{id:b.id,kind:b.kind,role,username:userName,passwordHash:hashed,name,data});
    })();
    audit(db,r,'accounts.create');
    broadcast([{collection:'accounts',id:b.id}]);
    return {state:projected(db,a)};
  });
  app.post('/api/subs/update',async r=>{
    const a=required(r);check(admin(a));
    const b=r.body||{};
    check(goodText(b.code,80)&&Number.isInteger(b.version),400,'invalid_subsidiary');
    const hashed=!b.archive&&b.password?await passwordHash(b.password):null;
    db.transaction(()=>{
      const old=db.prepare('SELECT * FROM sub_codes WHERE code=? AND archived=0').get(b.code);
      check(old&&old.version===b.version,409,'stale_record');
      if(b.archive===true){
        db.prepare('UPDATE sub_codes SET archived=1,version=version+1 WHERE code=?').run(b.code);
        return;
      }
      check(goodText(b.name,200)&&typeof b.fore==='boolean'&&typeof b.inv==='boolean'&&!(hashed&&old.used_by),400,'invalid_subsidiary');
      const kbp=typeof b.kbp==='boolean'?b.kbp:!!old.need_kbp, tax=typeof b.tax==='boolean'?b.tax:!!old.need_tax;
      db.prepare('UPDATE sub_codes SET name=?,password_hash=?,need_fore=?,need_inv=?,need_kbp=?,need_tax=?,version=version+1 WHERE code=?')
        .run(b.name,hashed||old.password_hash,+b.fore,+b.inv,+kbp,+tax,b.code);
      if(old.used_by){
        const account=getAccount(db,old.used_by),data=decode(account.data);
        data.mand={fore:+b.fore,inv:+b.inv,kbp:+kbp,tax:+tax};
        data.reg={...data.reg,name:b.name};
        db.prepare('UPDATE accounts SET name=?,data=?,version=version+1 WHERE id=?').run(b.name,encode(data),account.id);
        for(const key of ['name','co_name'])db.prepare('INSERT OR REPLACE INTO profile_values VALUES (?,?,?,?,?)').run(account.id,key,encode(b.name),'ثبت‌نام',iso());
      }
    })();
    audit(db,r,b.archive?'subs.archive':'subs.update');
    broadcast([{collection:'subs',id:b.code}]);
    return {ok:true};
  });
  // The code and the first password are made here when they are not given. The password is shown once and only its hash is kept.
  app.post('/api/subs',async r=>{
    const a=required(r);check(canAddSubs(a),403,'forbidden');
    const b=r.body||{}, name=typeof b.name==='string'?b.name.trim():'', own=b.code!==undefined&&b.code!=='';
    check(goodText(name,200)&&(!own||goodText(b.code,80)),400,'invalid_subsidiary');
    const phones=readPhones(b), password=b.password===undefined||b.password===''?newPassword():b.password, hashed=await passwordHash(password);
    const code=db.transaction(()=>{
      check(!db.prepare('SELECT 1 FROM sub_codes WHERE name=? AND archived=0').get(name),409,'sub_name_exists');
      const code=own?b.code.trim():nextSubCode(db);
      // The code becomes the username of the company, so it must be free as a username too.
      check(codeFree(db,code),409,'code_exists');
      db.prepare('INSERT INTO sub_codes(code,name,password_hash,need_fore,need_inv,need_kbp,need_tax,ceo_mob,rd_mob) VALUES(?,?,?,?,?,?,?,?,?)').run(code,name,hashed,b.fore===true?1:0,b.inv===true?1:0,b.kbp===true?1:0,b.tax===true?1:0,phones.ceo_mob,phones.rd_mob);
      return code;
    })();
    audit(db,r,'subs.create '+code);
    broadcast([{collection:'subs',id:code}]);
    return {state:projected(db,a),created:{name,code,password}};
  });
  // Before registration whoever may add companies corrects the numbers; afterwards only the main admin.
  app.post('/api/subs/phones',async r=>{
    const a=required(r);check(canAddSubs(a),403,'forbidden');
    const b=r.body||{};
    check(goodText(b.code,80)&&Number.isInteger(b.version),400,'invalid_subsidiary');
    const phones=readPhones(b);
    const row=db.transaction(()=>{
      const row=db.prepare('SELECT * FROM sub_codes WHERE code=? AND archived=0').get(b.code);
      check(row&&row.version===b.version,409,'stale_record');
      check(!row.used_by||admin(a),403,'forbidden');
      db.prepare('UPDATE sub_codes SET ceo_mob=?,rd_mob=?,version=version+1 WHERE code=?').run(phones.ceo_mob,phones.rd_mob,row.code);
      if(row.used_by){
        updateAccountPhones(db,getAccount(db,row.used_by),phones);
        inbox(db,row.used_by,{title:'تغییر شماره همراه',text:'نواکو شماره همراه مدیرعامل یا مدیر تحقیق و توسعه شرکت را به‌روز کرد.'});
      }
      return row;
    })();
    audit(db,r,'subs.phones '+row.code);
    broadcast([{collection:'subs',id:row.code},...(row.used_by?[{collection:'accounts',id:row.used_by}]:[])]);
    return {state:projected(db,a)};
  });
  // A lost first password cannot be read again, so a new one replaces it. Only for companies that have not registered yet.
  app.post('/api/subs/password',async r=>{
    const a=required(r);check(canAddSubs(a),403,'forbidden');
    const b=r.body||{}, password=newPassword(), hashed=await passwordHash(password);
    check(goodText(b.code,80)&&Number.isInteger(b.version),400,'invalid_subsidiary');
    const row=db.transaction(()=>{
      const row=db.prepare('SELECT * FROM sub_codes WHERE code=? AND archived=0').get(b.code);
      check(row&&!row.used_by,409,'code_used');check(row.version===b.version,409,'stale_record');
      db.prepare('UPDATE sub_codes SET password_hash=?,version=version+1 WHERE code=?').run(hashed,row.code);
      return row;
    })();
    audit(db,r,'subs.password '+row.code);
    broadcast([{collection:'subs',id:row.code}]);
    return {state:projected(db,a),created:{name:row.name,code:row.code,password}};
  });
}
module.exports={records,projected,downloadable,displayRank,canSeeEvent};
