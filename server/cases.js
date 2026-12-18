'use strict';
const {check,object,encode,decode,id,iso,award} = require('./db');
const {getAccount} = require('./auth');
const policy = require('./policy');
const {SV,canRead,canPerform,canWorkCase,caseAssignment,canStart,stepOf,verifyForm,defaultTarget,privateStep} = policy;
const sms = require('./sms');

const getCase = (db,caseId) => db.prepare('SELECT * FROM cases WHERE id=?').get(caseId);
const same = (a,b) => encode(a)===encode(b);
const selected = (value,keys) => Object.fromEntries(keys.filter(key=>Object.hasOwn(value,key)).map(key=>[key,value[key]]));
function viewCase(db,row,actor) {
  const result={...decode(row.data),id:row.id,uid:row.owner_id,svc:row.svc,cur:row.cur,at:row.created_at,version:row.version};
  const participants=db.prepare("SELECT account_id,relation FROM case_participants WHERE case_id=?").all(row.id);
  result.team=participants.filter(p=>p.relation==='team'||p.relation==='expert').map(p=>p.account_id);
  result.fbCounterparty=participants.find(p=>p.relation==='party')?.account_id;
  result.meet=Object.fromEntries(db.prepare('SELECT step,data FROM meetings WHERE case_id=?').all(row.id).map(r=>[r.step,decode(r.data)]));
  result.log=db.prepare('SELECT data FROM case_log WHERE case_id=? ORDER BY seq').all(row.id).map(r=>decode(r.data));
  if(!policy.canSeeService(actor,row.svc)) {
    const hidePrivate = obj => Object.fromEntries(Object.entries(obj || {}).filter(([step])=>!privateStep(row.svc,step)));
    result.d=hidePrivate(result.d);
    result.meet=hidePrivate(result.meet);
    result.log=result.log.filter(l=>!privateStep(row.svc,l.s));
    if(actor.id!==row.owner_id) result.dr={};
    if(policy.specialist(actor)) {
      result.xs=Object.fromEntries(Object.entries(result.xs || {}).map(([step,values])=>[step,{[actor.id]:values[actor.id]}]));
      result.thread={};
    }
  }
  if(policy.canSeeService(actor,row.svc)) {
    const assignment=caseAssignment(db,row.id);
    if(assignment) result.staffAssignment={staffId:assignment.staff_id,managerId:assignment.manager_id,
      staffName:getAccount(db,assignment.staff_id).name};
  }
  if(!canWorkCase(db,actor,row)||row.svc!=='tax'||row.cur!=='t12')delete result.etebarCipher;
  delete result.etebarAudit;
  return result;
}
function inbox(db,uid,{title,text,caseId,threadId,event,smsText=text}) {
  const actor=getAccount(db,uid);
  if(!actor||actor.status==='disabled')return;
  const notice=id('msg');
  db.prepare('INSERT INTO inbox(id,account_id,case_id,data) VALUES (?,?,?,?)')
    .run(notice,uid,caseId || null,encode({id:notice,title,text,caseId,threadId,created:Date.now(),at:iso()}));
  const cfg=sms.config(db);
  if(actor.kind==='user'&&event&&cfg.events[event])sms.enqueue(db,{uid,kind:event,title,text:smsText,mobiles:sms.recipients(db,actor,cfg)});
}
function staffAssigned(db,row) {
  return db.prepare("SELECT * FROM accounts WHERE kind IN ('admin','staff') AND status='active'").all()
    .filter(a=>canWorkCase(db,a,row));
}
function recipientsOf(db,row) {
  return db.prepare("SELECT account_id FROM case_participants WHERE case_id=? AND relation IN ('owner','party')").pluck().all(row.id);
}
function notifyCase(db,row,data,previous,text,event) {
  const next=stepOf(row.svc,row.cur);
  const title=SV[row.svc].t;
  const publicTitle=privateStep(row.svc,row.cur)?'در حال بررسی توسط نواکو':next.t;
  if(!previous||event) for(const uid of recipientsOf(db,row)) {
    inbox(db,uid,{title,caseId:row.id,text:[privateStep(row.svc,previous?.id)?'':text,publicTitle].filter(Boolean).join('، '),event});
  }
  if(next.a==='n')for(const a of staffAssigned(db,row))inbox(db,a.id,{title,text:next.t,caseId:row.id});
  if(next.a==='x')for(const uid of data.team || [])inbox(db,uid,{title,text:next.t,caseId:row.id});
}
// A subsidiary whose invite carries mandatory flags must open those requests first (foresight, investment).
function mandatoryDone(db,a,svc) {
  const m=decode(a.data).mand;
  if(!m)return true;
  const need=[m.fore&&'fore',m.inv&&'inv'].filter(Boolean);
  if(!need.length||need.includes(svc))return true;
  return need.every(s=>db.prepare('SELECT 1 FROM cases WHERE owner_id=? AND svc=? AND cur<>?').get(a.id,s,SV[s].st[0].id));
}
function insertCase(db,a,record) {
  const {data, id:caseId}=record;
  check(policy.validId(caseId) && Object.hasOwn(SV,data.svc) && canStart(a,data.svc));
  check(mandatoryDone(db,a,data.svc),403,'mandatory_first');
  const svc=data.svc, cur=SV[svc].st[0].id;
  if(svc==='fore')check(!db.prepare("SELECT 1 FROM cases WHERE owner_id=? AND svc='fore'").get(a.id),409,'duplicate_foresight');
  check(data.uid===a.id && data.cur===cur && record.version===0);
  const extra={};
  if(svc==='call') {
    const call=db.prepare('SELECT data FROM calls WHERE id=?').get(data.call);
    const audience=decode(call?.data).who;
    check(call && (audience==='هر دو'||(a.role==='fac' ? audience==='فقط اعضای هیئت علمی':audience==='فقط شرکت‌ها')));
    check(!db.prepare("SELECT 1 FROM cases WHERE owner_id=? AND svc='call' AND json_extract(data,'$.call')=?").get(a.id,data.call),409,'duplicate_application');
    extra.call=data.call;
  }
  if(svc==='preq') {
    const plan=db.prepare('SELECT owner_id FROM plans WHERE id=?').get(data.plan);
    check(plan&&plan.owner_id!==a.id);
    extra.plan=data.plan;
  }
  if(svc==='fbr') {
    check(typeof data.opp==='string' && data.opp.length<=100);
    extra.opp=data.opp;
  }
  if(['kbp','inv'].includes(svc))check(!db.prepare("SELECT 1 FROM cases WHERE owner_id=? AND svc=? AND cur NOT IN ('xok','xrej')").get(a.id,svc),409,'duplicate_open_case');
  const body={vis:[cur],d:{},dr:{},xs:{},ready:{},thread:{},docs:{},...extra};
  db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,1)').run(caseId,svc,a.id,cur,encode(body),iso(),iso());
  db.prepare('INSERT INTO case_participants VALUES(?,?,?)').run(caseId,a.id,'owner');
  if(svc==='preq')db.prepare('INSERT INTO orders VALUES(?,?,?)').run(caseId,data.plan,a.id);
  const row=getCase(db,caseId);
  if(svc==='preq'){
    const product=decode(db.prepare('SELECT data FROM plans WHERE id=?').get(data.plan).data);
    const note=typeof data.orderNote==='string'?data.orderNote.trim():'';
    appendLog(db,row,a,stepOf(svc,cur),'درخواست «'+product.t+'»'+(note?' — '+note:''));
  }
  notifyCase(db,row,body,null,'درخواست ثبت شد','start');
}
function diffMap(base,next,allowed) {
  if(next===undefined)return {};
  check(object(next));
  const differences={};
  for(const [key,value] of Object.entries(next)) {
    if(same(value,base?.[key]))continue;
    check(allowed.includes(key));
    differences[key]=value;
  }
  return differences;
}
function fileIds(value,result=new Set()) {
  if(typeof value==='string'&&/^file-[a-f0-9-]{36}$/.test(value))result.add(value);
  else if(value&&typeof value==='object')for(const item of Object.values(value))fileIds(item,result);
  return result;
}
function bindFiles(db,a,row,payload) {
  for(const fileId of fileIds(payload)) {
    const f=db.prepare('SELECT owner_id,case_id FROM files WHERE id=?').get(fileId);
    check(f && (f.owner_id===a.id || f.case_id===row.id) && (!f.case_id||f.case_id===row.id));
    if(!f.case_id)db.prepare('UPDATE files SET case_id=? WHERE id=? AND case_id IS NULL').run(row.id,fileId);
  }
}
function formId(row,step,form,applicant) {
  if(step.f==='@call')return applicant.role==='fac'?'pinfo':'tcq';
  if(row.svc==='call'&&step.id==='c6'&&Object.hasOwn(form || {},'proposal_title'))return 'proposal';
  return step.f;
}
function caseCipher(value) {
  if(!object(value)||Object.keys(value).length!==3)return false;
  const keys=['salt','iv','value'];
  return keys.every(k=>typeof value[k]==='string'&&/^[a-z0-9+/]+={0,2}$/i.test(value[k])&&value[k].length<8192) &&
    Buffer.from(value.salt,'base64').length===16&&Buffer.from(value.iv,'base64').length===12&&Buffer.from(value.value,'base64').length>=17;
}
function appendLog(db,row,a,step,text,file) {
  const entry={s:step.id,st:step.t,who:policy.canEditService(a,row.svc)?'نواکو — '+a.name:a.name,txt:text,file,at:iso()};
  db.prepare(`INSERT INTO case_log SELECT ?,COALESCE(MAX(seq),0)+1,?,?,?,?
    FROM case_log WHERE case_id=?`).run(row.id,step.id,a.id,entry.at,encode(entry),row.id);
}
function updateCase(db,a,row,record) {
  check(canRead(db,a,row));
  check(row.version===record.version,409,'stale_record');
  const incoming=record.data, base=viewCase(db,row,a), data=decode(row.data);
  const step=stepOf(row.svc,row.cur);
  const delta=Object.fromEntries(Object.entries(incoming).filter(([key,value])=>!same(value,base[key])));
  const keys=Object.keys(delta).filter(key=>key!=='version');
  if(!keys.length)return;
  const applicant=getAccount(db,row.owner_id);
  const invites=keys.every(key=>key==='fbCounterparty');
  if(invites) {
    const target=getAccount(db,delta.fbCounterparty);
    check(row.svc==='fb'&&row.cur!=='f0'&&step.k!=='end'&&a.id===row.owner_id&&!base.fbCounterparty&&
      target?.kind==='user'&&target.id!==a.id&&['sub','kb'].includes(target.role));
    db.prepare('INSERT INTO case_participants VALUES(?,?,?)').run(row.id,target.id,'party');
    inbox(db,target.id,{title:SV.fb.t,text:'به عنوان طرف مقابل به پرونده اضافه شدید.',caseId:row.id});
    db.prepare('UPDATE cases SET version=version+1,updated_at=? WHERE id=?').run(iso(),row.id);
    return;
  }
  const moving=typeof delta.cur==='string'&&delta.cur!==row.cur;
  const readiness=policy.specialist(a)&&base.team.includes(a.id)&&step.k==='meet'&&keys.every(k=>['ready','log'].includes(k));
  const reveal=keys.every(k=>k==='etebarAudit')&&row.svc==='tax'&&row.cur==='t12'&&canWorkCase(db,a,row)&&!!data.etebarCipher;
  const chat=step.k==='chat'&&policy.user(a)&&a.id===row.owner_id&&!moving&&keys.every(k=>k==='thread');
  const orderNote=row.svc==='preq'&&a.id===row.owner_id&&!base.log.length&&keys.every(k=>k==='log');
  check(canPerform(db,a,row,step)||readiness||reveal||chat||orderNote);
  check(keys.every(k=>['cur','vis','log','d','dr','xs','ready','meet','thread','team','link','form3SubmittedBy','etebarCipher','etebarAudit','callWorkbook','proposalDrafts','proposalDraftMode'].includes(k)));
  const last=Array.isArray(delta.log)?delta.log.slice(base.log.length).find(l=>l?.s===step.id):null;
  let form, actionText, attachment, next=row.cur, event;
  if(delta.d) {
    check(step.k==='form'&&step.a!=='x'&&moving&&step.f!=='txHandoff');
    const changed=diffMap(base.d,delta.d,[step.id]);
    if(Object.hasOwn(changed,step.id)) {
      form=changed[step.id];
      verifyForm(formId(row,step,form,applicant),form);
      bindFiles(db,a,row,form);
      (data.d ||= {})[step.id]=form;
    }
  }
  if(delta.dr) {
    check(step.a==='u'&&step.k==='form'&&step.f!=='txHandoff'&&!step.eitherParty);
    const changed=diffMap(base.dr,delta.dr,[step.id]);
    if(changed[step.id]) {
      verifyForm(formId(row,step,changed[step.id],applicant),changed[step.id],true);
      bindFiles(db,a,row,changed[step.id]);
      (data.dr ||= {})[step.id]=changed[step.id];
    }
  }
  if(delta.proposalDrafts||delta.proposalDraftMode) {
    check(row.svc==='call'&&row.cur==='c6'&&step.a==='u');
    if(delta.proposalDrafts) {
      check(object(delta.proposalDrafts));
      for(const [fid,draft] of Object.entries(delta.proposalDrafts)) {
        check(['prop','proposal'].includes(fid));verifyForm(fid,draft,true);bindFiles(db,a,row,draft);
      }
      data.proposalDrafts=delta.proposalDrafts;
    }
    if(delta.proposalDraftMode) {
      check(['prop','proposal'].includes(delta.proposalDraftMode));data.proposalDraftMode=delta.proposalDraftMode;
    }
  }
  if(delta.callWorkbook) {
    check(row.svc==='call'&&row.cur==='c5'&&a.id===row.owner_id&&fileIds(delta.callWorkbook).size===1);
    bindFiles(db,a,row,delta.callWorkbook);data.callWorkbook=delta.callWorkbook;
  }
  if(delta.team||delta.link) {
    check(step.k==='team'&&step.a==='n'&&moving&&Array.isArray(delta.team)&&delta.team.length>0&&delta.team.length<101);
    check(delta.team.every(uid=>getAccount(db,uid)?.kind==='expert'));
    db.prepare("DELETE FROM case_participants WHERE case_id=? AND relation IN ('team','expert')").run(row.id);
    const add=db.prepare("INSERT INTO case_participants VALUES(?,?,'team')");
    for(const uid of new Set(delta.team))add.run(row.id,uid);
    if(delta.link) {check(/^https:\/\//.test(delta.link)&&delta.link.length<1000);data.link=delta.link}
  }
  if(delta.xs) {
    check(step.a==='x'&&policy.specialist(a));
    const section=diffMap(base.xs,delta.xs,[step.id])[step.id];
    check(section&&Object.keys(section).length===1&&Object.hasOwn(section,a.id)&&!data.xs?.[step.id]?.[a.id]);
    verifyForm(step.f,section[a.id]);bindFiles(db,a,row,section[a.id]);
    (data.xs ||= {})[step.id]={...data.xs[step.id],[a.id]:section[a.id]};
    actionText='فرم متخصص ارسال شد';
  }
  if(delta.ready) {
    check(readiness && base.meet[step.id]);
    const changes=diffMap(base.ready,delta.ready,[a.id]);
    check(changes[a.id]===1);
    (data.ready ||= {})[a.id]=1;
    actionText='آمادگی برای جلسه اعلام شد';
  }
  if(delta.meet) {
    check(step.k==='meet'&&step.a==='n');
    const meet=diffMap(base.meet,delta.meet,[step.id])[step.id];
    check(object(meet)&&typeof meet.d==='string'&&meet.d.length<30&&/^\d\d:\d\d-\d\d:\d\d$/.test(meet.tm)&&meet.tm.slice(0,5)<meet.tm.slice(6));
    db.prepare('INSERT OR REPLACE INTO meetings VALUES(?,?,?)').run(row.id,step.id,encode(selected(meet,['d','tm','pl','note'])));
    actionText='زمان جلسه ثبت شد';
    event='meet';
  }
  if(delta.thread) {
    check(step.k==='chat'&&!moving);
    const messages=diffMap(base.thread,delta.thread,[step.id])[step.id], existing=data.thread?.[step.id] || [];
    check(Array.isArray(messages)&&messages.length===existing.length+1&&same(messages.slice(0,-1),existing));
    const message=messages.at(-1);
    check(object(message)&&typeof message.t==='string'&&message.t.length<=10000&&(message.t.trim()||fileIds(message.file).size===1));
    bindFiles(db,a,row,message.file);
    (data.thread ||= {})[step.id]=[...existing,{by:policy.user(a)?'u':'n',t:message.t,file:message.file||'',at:iso()}];
    actionText='پیام پرونده ثبت شد';
    const targets=policy.user(a)?staffAssigned(db,row).map(x=>x.id):recipientsOf(db,row);
    for(const uid of targets)inbox(db,uid,{title:SV[row.svc].t,text:actionText,caseId:row.id});
  }
  if(delta.etebarCipher) {
    check(row.svc==='tax'&&step.f==='txHandoff'&&moving&&caseCipher(delta.etebarCipher));
    data.etebarCipher=delta.etebarCipher;
  }
  if(reveal)actionText='اطلاعات رمزگذاری‌شده مشاهده شد';
  if(orderNote)actionText='درخواست ثبت شد';
  if(moving) {
    const targets=step.o?.map(option=>option[1]) || [defaultTarget({...row,...data},step,form),step.skip].filter(Boolean);
    check(targets.includes(delta.cur)&&stepOf(row.svc,delta.cur));
    if(step.k==='form'&&step.a!=='x')check(step.f==='txHandoff'?!!delta.etebarCipher:!!form,400,'form_required');
    if(step.k==='meet'&&delta.cur!==step.skip)check(base.meet[step.id]||delta.meet);
    if(step.k==='team')check(delta.team?.length);
    if(step.a==='x')check(delta.xs&&base.team.every(uid=>data.xs?.[step.id]?.[uid]));
    if(step.eitherParty)data.form3SubmittedBy=a.id;
    if(last?.file&&fileIds(last.file).size===1){bindFiles(db,a,row,last.file);attachment=last.file}
    const label=step.o?.find(option=>option[1]===delta.cur)?.[0];
    const note=step.a==='n'&&typeof last?.txt==='string'?last.txt.slice(0,3000):'';
    actionText=note || label || actionText || (step.k==='form'?'فرم ارسال شد':step.t);
    next=delta.cur;
    (data.vis ||= [row.cur]).push(next);
    if(data.dr) delete data.dr[step.id];
    event=next==='xrej'||next==='c11r'||/^(?:رد|نقص)/.test(label||'')?'reject':next==='xok'?'done':/تأیید|پذیر/.test(label||'')?'accept':stepOf(row.svc,next).a==='u'?'task':'status';
  } else {
    check(keys.some(k=>!['cur','vis','log','form3SubmittedBy'].includes(k))||orderNote);
    if(step.a==='x'&&delta.xs&&base.team.every(uid=>data.xs?.[step.id]?.[uid])) {
      next=defaultTarget(row,step);check(next);
      (data.vis ||= [row.cur]).push(next);event='status';
    }
  }
  if(moving&&row.cur===SV[row.svc].st[0].id&&a.id===row.owner_id&&!data.pts) {
    // points and the mandatory-first gate count a request only once the applicant has actually submitted it
    const acc=getAccount(db,a.id),d=decode(acc.data);award(d,10,'ارسال درخواست '+SV[row.svc].t);data.pts=1;
    db.prepare('UPDATE accounts SET data=? WHERE id=?').run(encode(d),a.id);
  }
  if(actionText)appendLog(db,row,a,step,actionText,attachment);
  db.prepare('UPDATE cases SET cur=?,data=?,updated_at=?,version=version+1 WHERE id=?').run(next,encode(data),iso(),row.id);
  if(row.svc==='plans'&&next==='xok'&&row.cur!==next) {
    const form=data.d?.p1 || {};
    const planId='p-'+row.id;
    db.prepare('INSERT INTO plans(id,case_id,owner_id,data) VALUES (?,?,?,?)').run(planId,row.id,row.owner_id,
      encode({id:planId,cid:row.id,uid:row.owner_id,co:applicant.name,t:form.title||'طرح',d:form}));
  }
  if(event)notifyCase(db,{...row,cur:next},{...data,team:delta.team||base.team},step,actionText,event);
}
module.exports = {getCase,viewCase,insertCase,updateCase,same,fileIds,inbox,recipientsOf};
