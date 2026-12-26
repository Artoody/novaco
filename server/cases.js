'use strict';
const {check,object,encode,decode,id,iso,award} = require('./db');
const {getAccount} = require('./auth');
const policy = require('./policy');
const {fixedPhones,applyFixed} = require('./phones');
const {SV,canRead,canPerform,canWorkCase,caseAssignment,stepOf,canonicalStep,verifyForm,defaultTarget,privateStep,CALL_REJECTION,CALL_CONDITIONAL,CALL_RESERVE} = policy;
function callNotice(svc,cur){
  if(svc!=='call')return '';
  if(cur==='xrej'||cur==='c11r')return CALL_REJECTION;
  if(cur==='cres')return CALL_RESERVE;
  if(['c11a','c12','c13','c14'].includes(cur))return CALL_CONDITIONAL;
  return '';
}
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
  delete result.decisionUndo;
  if(canWorkCase(db,actor,row)){const back=stepsBack(row,result);if(back.length)result.backTo=back.map(step=>({id:step,t:stepOf(row.svc,step).t,...(reasonIsShared(row,step)?{shared:1}:{})}))}
  if(!policy.canSeeService(actor,row.svc)) {
    const hidePrivate = obj => Object.fromEntries(Object.entries(obj || {}).filter(([step])=>!privateStep(row.svc,step)));
    result.d=hidePrivate(result.d);
    result.meet=hidePrivate(result.meet);
    result.log=result.log.filter(l=>!l.internal&&!privateStep(row.svc,l.s));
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
  else {
    // The company sees who is handling the request, by name only.
    const handler=!policy.specialist(actor)&&caseAssignment(db,row.id);
    if(handler) result.handler=getAccount(db,handler.staff_id).name;
  }
  if(!canWorkCase(db,actor,row)||row.svc!=='tax'||row.cur!=='t12')delete result.etebarCipher;
  delete result.etebarAudit;
  delete result.ptsBy;
  delete result.won;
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
  const notice=callNotice(row.svc,row.cur);
  const publicTitle=notice|| (privateStep(row.svc,row.cur)?'در حال بررسی توسط نواکو':next.t);
  if(!previous||event) for(const uid of recipientsOf(db,row)) {
    inbox(db,uid,{title,caseId:row.id,text:notice||[privateStep(row.svc,previous?.id)?'':text,publicTitle].filter(Boolean).join('، '),event});
  }
  if(next.a==='n')for(const a of staffAssigned(db,row))inbox(db,a.id,{title,text:next.t,caseId:row.id});
  if(next.a==='x')for(const uid of data.team || [])inbox(db,uid,{title,text:next.t,caseId:row.id});
}
function insertCase(db,a,record) {
  const {data, id:caseId}=record;
  check(policy.validId(caseId) && object(data) && Object.hasOwn(SV,data.svc));
  const deny = policy.startBlock(a, data.svc);
  check(!deny, 403, deny);
  const svc=data.svc;
  let cur=SV[svc].st[0].id;
  if(svc==='tax'){check(taxReadyAccount(db,a),403,'tax_onboarding_required');cur='t14'}
  if(svc==='inv'){
    const {pts,mand}=decode(a.data);
    check(!policy.invShort(pts,mand),403,'investment_locked');
  }
  if(svc==='fore')check(!db.prepare("SELECT 1 FROM cases WHERE owner_id=? AND svc='fore'").get(a.id),409,'duplicate_foresight');
  if(svc==='kbp')check(!db.prepare("SELECT 1 FROM cases WHERE owner_id=? AND svc='kbp' AND cur NOT IN ('xok','xrej')").get(a.id),409,'duplicate_kbp');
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
    const f=db.prepare('SELECT owner_id,case_id,mime FROM files WHERE id=?').get(fileId);
    check(f && (f.owner_id===a.id || f.case_id===row.id) && (!f.case_id||f.case_id===row.id));
    if(payload?.affidavit===fileId)check(f.mime==='application/pdf',415,'unsupported_file');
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
function appendLog(db,row,a,step,text,file,internal=false) {
  const entry={s:step.id,st:step.t,who:policy.canEditService(a,row.svc)?'نواکو — '+a.name:a.name,txt:text,file,at:iso(),...(internal?{internal:true}:{})};
  db.prepare(`INSERT INTO case_log SELECT ?,COALESCE(MAX(seq),0)+1,?,?,?,?
    FROM case_log WHERE case_id=?`).run(row.id,step.id,a.id,entry.at,encode(entry),row.id);
}
// Steps Novaco can return a request to: where it just came from, then every step it passed before this one.
function stepsBack(row,data) {
  const seen=(data.vis||[]).filter(step=>stepOf(row.svc,step)&&stepOf(row.svc,step).k!=='end');
  const first=seen.indexOf(row.cur), last=data.vis?.at(-1)===row.cur?data.vis.at(-2):undefined;
  const before=(first<0?seen:seen.slice(0,first)).reverse();
  if(row.svc==='plans'&&row.cur==='xok')return []; // the product is already in the shop
  return [...new Set([...(seen.includes(last)?[last]:[]),...before])].filter(step=>step!==row.cur);
}
// The applicant reads the reason only when the applicant has to do something about it.
const reasonIsShared=(row,to)=>stepOf(row.svc,to).a!=='n'&&!privateStep(row.svc,to)&&!privateStep(row.svc,row.cur);
function stepBack(db,a,row,{version,to,reason}) {
  check(row&&!a.force_change&&canWorkCase(db,a,row),403,'forbidden');
  check(row.version===version,409,'stale_record');
  check(typeof reason==='string'&&reason.trim()&&reason.length<=1000,400,'undo_reason_required');
  const data=decode(row.data);
  check(stepsBack(row,data).includes(to),409,'step_back_unavailable');
  if(row.svc==='kbp'&&stepOf(row.svc,row.cur)?.k==='end')
    check(!db.prepare("SELECT 1 FROM cases WHERE owner_id=? AND svc='kbp' AND id<>? AND cur NOT IN ('xok','xrej')").get(row.owner_id,row.id),409,'duplicate_kbp');
  const target=stepOf(row.svc,to), current=stepOf(row.svc,row.cur), undo=data.decisionUndo, order=SV[row.svc].st;
  if(undo?.version===row.version&&undo.from===to&&undo.expertSubmissions)Object.assign(data.xs ||= {},undo.expertSubmissions);
  delete data.decisionUndo;
  // Experts send their form again for the steps that will be repeated.
  for(const item of order.slice(order.indexOf(target)))if(data.xs?.[item.id])delete data.xs[item.id];
  // The applicant finds the earlier answers in the form and corrects only what is wrong.
  if(target.a==='u'&&target.k==='form'&&!target.eitherParty&&target.f!=='txHandoff'&&data.d?.[to]&&!data.dr?.[to])(data.dr ||= {})[to]=data.d[to];
  (data.vis ||= [row.cur]).push(to);
  const hidden=!reasonIsShared(row,to), text='برگشت به مرحله «'+target.t+'». دلیل: '+reason.trim();
  appendLog(db,row,a,target,text,null,hidden);
  db.prepare('UPDATE cases SET cur=?,data=?,updated_at=?,version=version+1 WHERE id=?').run(to,encode(data),iso(),row.id);
  notifyCase(db,{...row,cur:to},{...data,team:[]},current,hidden?'پرونده برای بررسی دوباره به مرحله قبل برگشت':'پرونده به مرحله قبل برگشت. دلیل: '+reason.trim(),'status');
}
function updateCase(db,a,row,record) {
  check(canRead(db,a,row));
  check(row.version===record.version,409,'stale_record');
  const incoming=record.data, base=viewCase(db,row,a), data=decode(row.data);
  const canonical=canonicalStep(row.svc,row.cur);
  const step=stepOf(row.svc,canonical);
  const delta=Object.fromEntries(Object.entries(incoming).filter(([key,value])=>!same(value,base[key])));
  const keys=Object.keys(delta).filter(key=>key!=='version');
  if(!keys.length)return;
  check(step,409,'unknown_step');
  // The client rewrites a retired id in memory and includes that rewrite in the next save.
  // Persist the canonical id without a new log, notification, or change to stored answers.
  if(canonical!==row.cur&&delta.cur===canonical&&keys.every(key=>key==='cur')) {
    db.prepare('UPDATE cases SET cur=?,updated_at=?,version=version+1 WHERE id=?').run(canonical,iso(),row.id);
    return;
  }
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
  const moving=typeof delta.cur==='string'&&delta.cur!==canonical;
  const foreRetype=row.svc==='fore'&&a.id===row.owner_id&&['o_epc','o_prod','o_inv'].includes(canonical)&&delta.cur==='o0';
  if(foreRetype){
    check(!data.d?.[canonical],403,'questionnaire_locked');
    check(keys.every(k=>['cur','vis','dr','log'].includes(k)));
    if(delta.dr){
      const changed=diffMap(base.dr,delta.dr,[canonical]);
      if(changed[canonical]){
        verifyForm(step.f,changed[canonical],true);
        bindFiles(db,a,row,changed[canonical]);
        (data.dr ||= {})[canonical]=changed[canonical];
      }
    }
    (data.vis ||= [row.cur]).push('o0');
    appendLog(db,row,a,step,'تغییر نوع پرسشنامه');
    db.prepare('UPDATE cases SET cur=?,data=?,updated_at=?,version=version+1 WHERE id=?').run('o0',encode(data),iso(),row.id);
    return;
  }
  const readiness=policy.specialist(a)&&base.team.includes(a.id)&&step.k==='meet'&&keys.every(k=>['ready','log'].includes(k));
  const reveal=keys.every(k=>k==='etebarAudit')&&row.svc==='tax'&&row.cur==='t12'&&canWorkCase(db,a,row)&&!!data.etebarCipher;
  const chat=step.k==='chat'&&policy.user(a)&&a.id===row.owner_id&&!moving&&keys.every(k=>k==='thread');
  const orderNote=row.svc==='preq'&&a.id===row.owner_id&&!base.log.length&&keys.every(k=>k==='log');
  const taxExtra=row.svc==='tax'&&a.id===row.owner_id&&!moving&&keys.length>0&&keys.every(k=>['taxAlloc2','taxReconsider'].includes(k));
  check(canPerform(db,a,row,step)||readiness||reveal||chat||orderNote||taxExtra);
  check(keys.every(k=>['cur','vis','log','d','dr','xs','ready','meet','thread','team','link','form3SubmittedBy','etebarCipher','etebarAudit','callWorkbook','proposalDrafts','proposalDraftMode','taxAlloc2','taxReconsider'].includes(k)));
  delete data.decisionUndo;
  const last=Array.isArray(delta.log)?delta.log.slice(base.log.length).find(l=>l?.s===step.id):null;
  let form, actionText, attachment, next=row.cur, event;
  if(delta.d) {
    check(step.k==='form'&&step.a!=='x'&&moving&&step.f!=='txHandoff');
    const changed=diffMap(base.d,delta.d,[step.id]);
    if(Object.hasOwn(changed,step.id)) {
      form=changed[step.id];
      if(step.f==='tx3'){
        const previous=data.d?.[step.id];
        form=normalizeTx3(form);
        const prior=fileIds(previous), kept=fileIds(form);
        const dropped=[...prior].filter(id=>!kept.has(id));
        if(dropped.length)data.taxHistory=[...new Set([...(data.taxHistory||[]),...dropped])];
        if(previous?.tx_ext_list)data.taxSheetSnapshot=previous.tx_ext_list;
        changed[step.id]=form;
      }
      if(step.f==='kbsup'&&object(form))form=policy.applicableKbAccountAnswers(form);
      if(step.f==='tx7'&&object(form))form=policy.lockTx7Identity(applicant,form);
      const skip=tx3SkipRequired(step.f,data.d?.[step.id],form);
      verifyForm(formId(row,step,form,applicant),form,false,skip);
      if(step.f==='tx3'&&taxOutsourcedExec(form.tx_exec))taxXlsx(db,form.ext_xlsx);
      bindFiles(db,a,row,form);
      if(step.f==='tx3')taxImages(db,form);
      if(a.id===row.owner_id)applyFixed(fixedPhones(db,a.id),{forms:[form]});
      (data.d ||= {})[step.id]=form;
    }
  }
  if(delta.dr) {
    check(step.a==='u'&&step.k==='form'&&step.f!=='txHandoff'&&!step.eitherParty);
    const changed=diffMap(base.dr,delta.dr,[step.id]);
    if(changed[step.id]) {
      let draft=step.f==='tx3'?normalizeTx3(changed[step.id]):changed[step.id];
      if(step.f==='kbsup'&&object(draft))draft=policy.applicableKbAccountAnswers(draft);
      verifyForm(formId(row,step,draft,applicant),draft,true);
      bindFiles(db,a,row,draft);
      if(a.id===row.owner_id)applyFixed(fixedPhones(db,a.id),{forms:[draft]});
      (data.dr ||= {})[step.id]=draft;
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
    if(meet.mode!=null)check(['online','inperson'].includes(meet.mode),400,'invalid_meeting');
    if(meet.mode==='online'){
      let href='';
      try{const url=new URL(String(meet.pl||''));href=['http:','https:'].includes(url.protocol)?url.href:''}catch{}
      check(href,400,'invalid_meeting_url');
    }
    if(meet.mode==='inperson')check(typeof meet.pl==='string'&&meet.pl.trim(),400,'invalid_meeting');
    db.prepare('INSERT OR REPLACE INTO meetings VALUES(?,?,?)').run(row.id,step.id,encode(selected(meet,['d','tm','pl','note','mode'])));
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
  if(delta.taxAlloc2){
    check(row.svc==='tax'&&a.id===row.owner_id);
    verifyForm('txAlloc2',delta.taxAlloc2);bindFiles(db,a,row,delta.taxAlloc2);data.taxAlloc2=delta.taxAlloc2;
    actionText=actionText||'تخصیص دوم ثبت شد';
  }
  if(delta.taxReconsider){
    check(row.svc==='tax'&&a.id===row.owner_id);
    // Appeal only after a recorded rejection, once per case.
    check(data.d?.t20?.tx5_result==='عدم تایید'&&!data.taxReconsider&&stepOf('tax',row.cur)?.k!=='end',403,'appeal_not_eligible');
    verifyForm('txReconsider',delta.taxReconsider);bindFiles(db,a,row,delta.taxReconsider);data.taxReconsider=delta.taxReconsider;
    actionText=actionText||'درخواست تجدید نظر ثبت شد';
    for(const staff of staffAssigned(db,row))inbox(db,staff.id,{title:SV.tax.t,text:'درخواست تجدید نظر ثبت شد',caseId:row.id});
  }
  if(reveal)actionText='اطلاعات رمزگذاری‌شده مشاهده شد';
  if(orderNote)actionText='درخواست ثبت شد';
  // A specialist submit can stay on the same step, or the server can advance it.
  // Keep the uploaded file on the history entry in both cases so the applicant can download it.
  if(step.a==='x'&&last?.file&&fileIds(last.file).size===1){bindFiles(db,a,row,last.file);attachment=last.file}
  if(moving) {
    if(step.k==='form'&&step.a!=='x'&&step.f!=='txHandoff'&&!form){
      const submitted=incoming.d?.[step.id] || data.d?.[step.id];
      if(object(submitted)){
        form=step.f==='tx3'?normalizeTx3({...submitted}):submitted;
        if(step.f==='kbsup')form=policy.applicableKbAccountAnswers(form);
        if(step.f==='tx7'&&object(form))form=policy.lockTx7Identity(applicant,form);
        const skip=tx3SkipRequired(step.f,data.d?.[step.id],form);
        verifyForm(formId(row,step,form,applicant),form,false,skip);
        if(step.f==='tx3'&&taxOutsourcedExec(form.tx_exec))taxXlsx(db,form.ext_xlsx);
        bindFiles(db,a,row,form);
        if(step.f==='tx3')taxImages(db,form);
        if(!same(form,data.d?.[step.id]))(data.d ||= {})[step.id]=form;
      }
    }
    const targets=step.o?.map(option=>option[1]) || [defaultTarget({...row,...data},step,form),step.skip,step.rej].filter(Boolean);
    check(targets.includes(delta.cur)&&stepOf(row.svc,delta.cur));
    if(step.k==='form'&&step.a!=='x')check(step.f==='txHandoff'?!!delta.etebarCipher:!!form,400,'form_required');
    if(step.rej&&delta.cur===step.rej)check(typeof last?.txt==='string'&&last.txt.trim(),400,'reason_required');
    else if(step.k==='meet'&&delta.cur!==step.skip)check(base.meet[step.id]||delta.meet);
    if(step.k==='team')check(delta.team?.length);
    if(step.a==='x')check(delta.xs&&base.team.every(uid=>data.xs?.[step.id]?.[uid]));
    if(step.eitherParty)data.form3SubmittedBy=a.id;
    if(step.a!=='x'&&last?.file&&fileIds(last.file).size===1){bindFiles(db,a,row,last.file);attachment=last.file}
    const label=step.o?.find(option=>option[1]===delta.cur)?.[0];
    const note=step.a==='n'&&typeof last?.txt==='string'?last.txt.slice(0,3000):'';
    actionText=note || label || actionText || (step.k==='form'?'فرم ارسال شد':step.t);
    next=delta.cur;
    const order=SV[row.svc].st;
    const from=order.findIndex(item=>item.id===canonical), to=order.findIndex(item=>item.id===next);
    const expertSubmissions={};
    if(from>=0&&to>=0&&to<from&&data.xs) {
      for(const item of order.slice(to, from)) {
        if(data.xs[item.id])expertSubmissions[item.id]=data.xs[item.id];
        delete data.xs[item.id];
      }
    }
    if(step.a==='n'&&label&&!(row.svc==='plans'&&next==='xok'))
      data.decisionUndo={from:step.id,to:next,label,expertSubmissions,version:row.version+1};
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
  // Points: once per company for the first form it sends in a request, and once when the request succeeds.
  // data.pts also tells the mandatory-first gate that the applicant really submitted.
  const give=(uid,n,why)=>{
    const acc=getAccount(db,uid);if(acc?.kind!=='user')return;
    const d=decode(acc.data);award(d,n,why);
    db.prepare('UPDATE accounts SET data=? WHERE id=?').run(encode(d),uid);
  };
  const rewarded=data.ptsBy||(data.pts?[row.owner_id]:[]);
  if(moving&&step.a==='u'&&a.kind==='user'&&!rewarded.includes(a.id)) {
    give(a.id,policy.POINTS.submit,'ارسال درخواست '+SV[row.svc].t);
    data.ptsBy=[...rewarded,a.id];if(a.id===row.owner_id)data.pts=1;
  }
  if(moving&&next==='xok'&&!data.won) {
    data.won=1;
    for(const uid of recipientsOf(db,row))give(uid,policy.POINTS.finish,'پایان موفق '+SV[row.svc].t);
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
function filledRows(rows){
  return Array.isArray(rows)&&rows.some(row=>Array.isArray(row)&&row.some(cell=>String(cell||'').trim()));
}
function recognizedOnboarding(db,accountId){
  let handoff=false, accepted=false;
  for(const row of db.prepare("SELECT data FROM cases WHERE owner_id=? AND svc='tax'").all(accountId)){
    const data=decode(row.data);
    if(data.etebarCipher)handoff=true;
    if(Array.isArray(data.vis)&&data.vis.includes('t6ok'))accepted=true;
  }
  return handoff?'handoff':accepted?'commitment':'';
}
function taxReadyAccount(db,account){
  const data=decode(account.data)||{};
  const t=data.taxPrep||{};
  const known=recognizedOnboarding(db,account.id);
  if(t.profileDone!==1||!filledRows(t.personnel)||!filledRows(t.goods)||!filledRows(t.equipment))return false;
  if(t.branch==='has')return t.handoff===1&&(caseCipher(data.taxCipher)||known==='handoff');
  if(t.branch==='none')return t.commitmentStatus==='accepted'&&typeof t.commitmentFile==='string';
  return known==='handoff'||known==='commitment';
}
function taxOutsourcedExec(v){return v==='برون‌سپاری شده / مجری بیرونی'||v==='کل یا بخش عمده توسط شرکت دانش‌بنیان/فناور انجام می‌شود.'||v==='کل یا بخش عمده توسط یک دانشگاه یا مرکز پژوهشی انجام می‌شود.'}
function normalizeTx3(form){
  const next={...form};
  const internal=next.tx_exec==='پروژه داخلی شرکت'||next.tx_exec==='کل یا بخش عمده توسط خود شرکت انجام می‌شود.';
  const out=next.tx_exec==='برون‌سپاری شده / مجری بیرونی'||next.tx_exec==='کل یا بخش عمده توسط شرکت دانش‌بنیان/فناور انجام می‌شود.'||next.tx_exec==='کل یا بخش عمده توسط یک دانشگاه یا مرکز پژوهشی انجام می‌شود.';
  const drop=(internal?['ext_xlsx','ext_docs','ext_tech_name','ext_tech_mob','ext_tech_mail','ext_cli_name','ext_cli_mob','ext_cli_mail','tx_ext_list']:
    out?['tx_wbs','tx_scale','tx_trl_s','tx_start','tx_trl_e','tx_end','tx_cbs','tx_modules','tx_it_domain','tx_ext_list']:['tx_ext_list']).concat(['tx_cost_docs']);
  for(const key of drop)delete next[key];
  policy.applyCbsTotals(next);
  return next;
}
function taxXlsx(db,fileId){
  const file=db.prepare('SELECT name,mime FROM files WHERE id=?').get(fileId);
  check(file&&/\.xlsx$/i.test(file.name)&&String(file.mime).includes('spreadsheet'),415,'unsupported_file');
}
const TAX_IMAGE_MIME=new Set(['image/png','image/jpeg','image/webp']);
function taxImages(db,form){
  const ids=[];
  if(typeof form?.tx_id_card==='string'&&form.tx_id_card)ids.push(form.tx_id_card);
  if(Array.isArray(form?.tx_imgs))ids.push(...form.tx_imgs);
  for(const id of ids){
    if(!/^file-[a-f0-9-]{36}$/.test(id))continue;
    const file=db.prepare('SELECT mime FROM files WHERE id=?').get(id);
    check(file&&TAX_IMAGE_MIME.has(file.mime),415,'unsupported_file');
  }
}
function tx3SkipRequired(fid,previous,form){
  if(fid!=='tx3'||!form)return [];
  if(!policy.taxProductCardRequired(form))return ['tx_id_card'];
  if(previous&&!previous.tx_id_card&&!form.tx_id_card)return ['tx_id_card'];
  return [];
}
module.exports = {getCase,viewCase,insertCase,updateCase,stepBack,same,fileIds,inbox,recipientsOf,taxReadyAccount,recognizedOnboarding,caseCipher};
