'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { decode, object, check } = require('./db');
const load = name => fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const { SV, ACCESS, invShort, FORMS, TAX_CATALOG, CALL_REJECTION, CALL_CONDITIONAL, CALL_RESERVE, numericFormError, splitCols, wbsError, cbsRowTotal, TAX_IT, TAX_INTERNAL, affidavitDateError, applicableKbAccountAnswers, POINTS, rankBoard, ranked, tableRule, tableGap, hasAnswer } = vm.runInNewContext(load('forms.js')+'\n'+load('flows.js')+'\n({SV,ACCESS,invShort,FORMS,TAX_CATALOG,CALL_REJECTION,CALL_CONDITIONAL,CALL_RESERVE,numericFormError,splitCols,wbsError,cbsRowTotal,TAX_IT,TAX_INTERNAL,affidavitDateError,applicableKbAccountAnswers,POINTS,rankBoard,ranked,tableRule,tableGap,hasAnswer})',
  {Date}, {filename:'portal-workflows',timeout:1000});
const stepOf = (svc, id) => SV[svc]?.st.find(step => step.id === id);
// Retired ids the client already rewrites. Only map a target that exists in the current flow.
const LEGACY_STEPS = {need:{n11b:'n12', n17b:'xok'}, call:{c15:'c15b'}, tax:{t1:'t2', t13:'t17'}};
function canonicalStep(svc, id) {
  const alias = LEGACY_STEPS[svc]?.[id];
  return alias && stepOf(svc, alias) ? alias : id;
}
const user = a => a?.kind === 'user';
const admin = a => a?.kind === 'admin';
const specialist = a => a?.kind === 'expert';
const support = a => a?.kind === 'support';
const supervisory = a => a?.kind === 'staff' && ['ceo','sup'].includes(a.role);
const permission = (a, svc) => a?.status === 'disabled' ? undefined : admin(a) ? 'expert' : supervisory(a) ? 'observer' :
  a?.kind === 'staff' ? decode(a.data).perm?.[svc === 'preq' ? 'plans' : svc] : undefined;
const canSeeService = (a,svc) => ['expert','manager','observer'].includes(permission(a,svc));
const canEditService = (a,svc) => permission(a,svc) === 'expert';
const relation = (db,c,a) => a && db.prepare('SELECT relation FROM case_participants WHERE case_id=? AND account_id=?').pluck().get(c.id,a.id);
function canRead(db,a,c) {
  if (!a || !c) return false;
  if (user(a)) return ['owner','party'].includes(relation(db,c,a));
  if (specialist(a)) return c.svc === 'need' && ['expert','team'].includes(relation(db,c,a));
  return canSeeService(a,c.svc);
}
// Registering subsidiaries: the main admin, and experts the admin gave this to.
const canAddSubs = a => admin(a) || a?.kind==='staff' && a.role==='unit' && a.status!=='disabled' && !a.force_change && decode(a.data).subs===1;
function caseAssignment(db, caseId) {
  return db.prepare('SELECT staff_id,manager_id FROM case_staff_assignments WHERE case_id=?').get(caseId);
}
function canWorkCase(db,a,c) {
  if (!canEditService(a,c.svc)) return false;
  const assignment = caseAssignment(db,c.id);
  return !assignment || admin(a) || assignment.staff_id === a.id;
}
function canPerform(db,a,c,step) {
  if (!step || !canRead(db,a,c) || a.force_change) return false;
  if (step.a === 'u') return user(a) && (c.owner_id === a.id || step.eitherParty);
  if (step.a === 'n') return canWorkCase(db,a,c);
  return step.a === 'x' && specialist(a);
}
function startBlock(a, svc) {
  if (!user(a) || a.force_change) return 'forbidden';
  if (a.status === 'rejected') return 'approval_required';
  const profile = decode(a.data);
  if (svc === 'call' && !profile.prof?.done) return 'profile_required';
  if (svc === 'inv' && a.role === 'sub') return '';
  if (a.status !== 'active') return 'approval_required';
  if (a.role !== 'fac' && !profile.s2) return 'profile_required';
  if (['kb','nkb'].includes(a.role) && profile.ast !== 'ok') return 'approval_required';
  if (ACCESS[a.role]?.includes(svc) || (svc === 'preq' && a.role === 'sub') ||
    (svc === 'fbr' && ['kb','sub'].includes(a.role))) return '';
  return 'service_unavailable';
}
function canStart(a, svc) { return !startBlock(a, svc); }
function validId(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9:_-]{0,100}$/i.test(value);
}
function fieldKey(fid,f,i) {
  return f[4] || fid + '_' + i;
}
function verifyNumericField(field, key, value, values) {
  const [,type,options,,,condition]=field;
  if(condition){
    const [parent,choices]=condition.split('=');
    if(!choices.split('|').includes(values[parent]))return;
  }
  if(type==='tb'&&Array.isArray(value)){
    const cols=splitCols(options.c);
    for (const [index,col] of cols.entries()) {
      if(!col.endsWith('::n') || col.includes('::s='))continue;
      for(const row of value){const error=Array.isArray(row)&&numericFormError('','n',row[index],col);check(!error,400,error||'invalid_number')}
    }
    return;
  }
  const error=numericFormError(key,type,value);
  check(!error,400,error);
}
function verifyNumericAnswers(fid, values) {
  FORMS[fid].s.flatMap(s=>s[2]).forEach((field,index)=>{
    const key=fieldKey(fid,field,index);
    if(Object.hasOwn(values,key))verifyNumericField(field,key,values[key],values);
  });
}
function digits(value){
  return String(value??'').trim().replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,/٬]/g,'');
}
function applyCbsTotals(values){
  if(!Array.isArray(values?.tx_cbs))return values;
  values.tx_cbs=values.tx_cbs.map(row=>{
    if(!Array.isArray(row))return row;
    const next=row.slice();
    next[6]=cbsRowTotal(next);
    return next;
  });
  return values;
}
function taxProcessOnly(values){
  return values?.tx_ptype==='بهبود فرایند تولید'||values?.tx_goal==='بهبود فرایند تولید';
}
function taxProductCardRequired(values){
  return !taxProcessOnly(values);
}
function lockTx7Identity(account,form){
  if(!account||!form||typeof form!=='object')return form;
  const data=decode(account.data);
  const ceo=(data.s2d?.ceo||[])[0]||[];
  const locked={
    co_name:account.name||data.reg?.name||'',
    nat_id:data.s2d?.nat_id||data.reg?.nat_id||'',
    ceo_name:ceo[0]||data.reg?.ceo_name||'',
    ceo_nid:/^\d{10}$/.test(String(ceo[1]||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))?String(ceo[1]).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)):''
  };
  for(const [key,value] of Object.entries(locked)){
    if(!value)continue;
    if(form[key]&&String(form[key])!==String(value))check(false,403,'identity_locked');
    form[key]=value;
  }
  return form;
}
function verifyForm(fid, values, partial = false, skipRequired = []) {
  check(object(values),400,'invalid_form');
  if(fid==='kbsup')values=applicableKbAccountAnswers(values);
  if(fid==='tx3')applyCbsTotals(values);
  const form = FORMS[fid];
  check(form,400,'invalid_form');
  const fields = form.s.flatMap(s=>s[2]);
  const keys = new Map(fields.map((f,i)=>[fieldKey(fid,f,i),f]));
  for (const [key,value] of Object.entries(values)) {
    const field=keys.get(key);
    // FORE-1 retired the required «خلاصه» (`rep_1`). Keep historical o4 payloads readable.
    if(!field && fid==='rep' && key==='rep_1') continue;
    // F03 moved «سازندگان اصلی خارجی و مدل محصول مرجع» off employer Form 1. Keep the old stored key readable.
    if(!field && fid==='fb1' && key==='fb1_21') continue;
    if(!field && fid==='fb3' && key==='fb3_21') continue;
    if(!field && fid==='tx2' && /^tx2_\d+$/.test(key)) continue;
    if(!field && fid==='tx7' && /^tx7_\d+$/.test(key)) continue;
    if(!field && fid==='tcq' && /^(tcq_0|tcq_23|tcq_24|tcq_25|tcq_26|tcq_27|tcq_29|tcq_31|tcq_32|tcq_34|tcq_36|tcq_37)$/.test(key)) continue;
    check(field,403,'invalid_form_field');
    if(!partial)verifyNumericField(field,key,value,values);
    const type=field[1];
    if(type==='tb') {
      check(Array.isArray(value)&&value.length<=500&&value.every(row=>Array.isArray(row)&&row.length<=60&&
        row.every(cell=>cell===null||typeof cell==='string')),400,'invalid_table');
      continue;
    }
    const file=entry=>typeof entry==='string'&&/^file-[a-f0-9-]{36}$/.test(entry);
    if(type==='fm') {check(Array.isArray(value)&&value.length<=100&&value.every(file),400,'invalid_file_reference');continue}
    if(type==='c') {check(Array.isArray(value)&&value.every(x=>typeof x==='string'),400,'invalid_form_value');continue}
    check(typeof value==='string',400,'invalid_form_value');
    if(!value)continue;
    if(type==='f')check(file(value),400,'invalid_file_reference');
    if(type==='nda')check(value==='1',400,'invalid_form_value');
    if(type==='y')check(['بله','خیر'].includes(value),400,'invalid_form_value');
    if(type==='r')check(String(field[2]||'بله|خیر').split('|').includes(value),400,'invalid_form_value');
    if(type==='s'&&['tx_exec','tx_tech','tx_sub','tx_ind','tx_ptype','tx_goal','tx_reg_type','kb_account'].includes(key)){
      const opts=String(field[2]||'').split('|');
      const legacy=key==='tx_exec'?['پروژه داخلی شرکت','برون‌سپاری شده / مجری بیرونی']:[];
      check(opts.includes(value)||legacy.includes(value),400,'invalid_option');
    }
    if(key==='tx_exec'&&value==='کل یا بخش عمده توسط مجری به‌جز موارد فوق انجام می‌شود (قابل پذیرش نیست).')
      check(false,400,'invalid_option');
  }
  if(values.tx_sub && !values.tx_tech) check(false,400,'invalid_option');
  if(values.tx_tech && values.tx_sub){
    const children=TAX_CATALOG[values.tx_tech];
    check(Array.isArray(children)&&children.includes(values.tx_sub),400,'invalid_option');
  }
  if (partial) return;
  check(hasAnswer(values),400,'empty_form');
  if(fid==='kbsup'&&values.kb_account==='دارد'){
    const error=affidavitDateError(values.kb_registration_completed_on,values.affidavit_signed_on);
    check(!error,400,error);
  }
  if(values.tx_goal||values.tx_reg_type){
    const {TAX_REG_TYPES}=require('./tax-rules');
    const allowed=TAX_REG_TYPES[values.tx_goal]||[];
    check(allowed.includes(values.tx_reg_type),400,'invalid_option');
  }
  if(Array.isArray(values.tx_wbs)){
    const bad=wbsError(values.tx_wbs);
    check(!bad,400,bad&&['main','sub'].includes(bad.code)?'required_form_field':'invalid_form_value');
  }
  if(fid==='tx3'&&values.tx_tech===TAX_IT&&TAX_INTERNAL.slice(8).split('|').includes(values.tx_exec))
    check((values.tx_modules||[]).flat().some(Boolean),400,'required_form_field');
  if(fid==='txcert'){
    check(String(values.txcert_0||'').trim().length>=3,400,'invalid_form_value');
    check(Number(digits(values.txcert_2))>0,400,'invalid_number');
  }
  if(fid==='tx3'&&Array.isArray(values.tx_cbs)){
    const cost=keys.get('tx_cbs');
    const [parent,choices]=cost[5].split('=');
    if(choices.split('|').includes(values[parent])){
      const rows=values.tx_cbs.filter(row=>row.some(cell=>String(cell??'').trim()));
      check(rows.length>0,400,'required_form_field');
      for(const row of rows){
        check(cost[2].requiredCells.every(i=>String(row[i]??'').trim()),400,'required_form_field');
        check(cbsRowTotal(row),400,String(row[4]??'').trim()?'invalid_number':'required_form_field');
      }
    }
  }
  for (const [key,f] of keys) {
    if (f[1]==='tb'&&!skipRequired.includes(key)&&(!f[5]||String(f[5].slice(f[5].indexOf('=')+1)).split('|').includes(values[f[5].slice(0,f[5].indexOf('='))])))
      startedRowError(f,values[key],key);
    if (!String(f[3] || '').includes('*') || f[1] === 'h') continue;
    if (f[5]) {
      const index = f[5].indexOf('=');
      if (!String(f[5].slice(index+1)).split('|').includes(values[f[5].slice(0,index)])) continue;
    }
    if(skipRequired.includes(key))continue;
    if(fid==='tx3'&&key==='tx_id_card'&&taxProcessOnly(values))continue;
    const value = values[key];
    check(Array.isArray(value) ? value.flat(Infinity).some(Boolean) : !!String(value ?? '').trim(),400,'required_form_field');
  }
}
function defaultTarget(c,step,form) {
  if (step.auto) return step.auto(form);
  const all = SV[c.svc].st;
  return step.next || all[all.indexOf(step)+1]?.id;
}
function privateStep(svc,id) {
  const step = stepOf(svc,id);
  return !!(step && (step.staff || step.priv || step.f==='invx' || step.f==='txHandoff' || FORMS[step.f]?.staffOnly));
}
// Server-side completion check for the company-information form (regs2): drops answers that the
// conditional rules hide, requires the conditional follow-ups, and accepts only PDF/ZIP financial files.
const REGS2_INITIAL = 8;
const REGS2_INITIAL_TITLES = ['شناسه و نوع حقوقی شرکت','محل ثبت و دفتر مرکزی','مدیرعامل شرکت','اعضای هیئت مدیره','افراد واحد تحقیق و توسعه','اطلاعات تکمیلی ثبت‌نام','مدارک مالی و پروژه‌ها','مشخصات سازمان و مدل فعالیت'];
function regs2InitialFields() {
  return FORMS.regs2.s.filter(section => REGS2_INITIAL_TITLES.includes(section[0])).flatMap(section => section[2]);
}
// A started table row must be complete. The rule is shared with the page (tableRule/tableGap in forms.js).
function startedRowError(field, value, key=field[4]) {
  if (field[1] !== 'tb' || !Array.isArray(value)) return;
  check(!tableGap(tableRule(key,field[2]),value), 400, 'incomplete_table_row');
}
function fileOwned(db, a, id) {
  const f = db.prepare('SELECT mime,owner_id FROM files WHERE id=?').get(id);
  check(f && f.owner_id === a.id, 403, 'invalid_file_reference');
  return f;
}
function cleanS2(db, a, d) {
  const form = FORMS.regs2, out = {...d};
  const fields = form.s.flatMap(s=>s[2]);
  if(a.role!=='sub'){
    const common=new Set(form.s.slice(0,5).flatMap(s=>s[2]).map((f,i)=>fieldKey('regs2',f,i)));
    const filtered=Object.fromEntries(Object.entries(out).filter(([k])=>common.has(k)));
    verifyNumericAnswers('regs2',filtered);
    startedRowError(fields.find(f=>f[4]==='ind_places'),filtered.ind_places);
    return filtered;
  }
  const val = k => (Array.isArray(out[k]) ? out[k].length : String(out[k] ?? '').trim());
  for (const [i,f] of fields.entries()) {
    const k = fieldKey('regs2',f,i), sh = f[5];
    if (!sh || !k) continue;
    const [pk,pv] = sh.split('=');
    if (!String(pv).split('|').includes(out[pk])) { delete out[k]; continue; }
    if (String(f[3]||'').includes('*') && f[1] !== 'h') check(val(k),400,'missing_conditional_answer');
  }
  for (const k of ['eco_reg','tech_need','ind4']) check(val(k),400,'missing_answer');
  const initial = regs2InitialFields();
  for (const [i,f] of initial.entries()) {
    const k = f[4] || fieldKey('regs2', f, i);
    if (!String(f[3]||'').includes('*') || f[1]==='h') continue;
    if (f[5]) {
      const [pk,pv] = f[5].split('=');
      if (!String(pv).split('|').includes(out[pk])) continue;
    }
    check(val(k), 400, f[1]==='f' ? 'missing_file' : 'required_form_field');
    startedRowError(f, out[k]);
  }
  verifyNumericAnswers('regs2',out);
  for (const k of ['fin_y1','fin_y2']) {
    check(val(k),400,'missing_file');
    const f = fileOwned(db, a, out[k]);
    check(['application/pdf','application/zip'].includes(f.mime),415,'financial_pdf_or_zip');
  }
  if (out.cbs_wbs) fileOwned(db, a, out.cbs_wbs);
  for (const key of ['ind_places','rd_projects']) startedRowError(fields.find(f=>f[4]===key), out[key]);
  for (const row of Array.isArray(out.rd_projects) ? out.rd_projects : [])
    for (const cell of Array.isArray(row) ? row.slice(3) : []) if (cell) fileOwned(db, a, cell);
  if (out.eco_reg === 'بله') {
    check(val('eco_reg_file'),400,'missing_file');
    const f = fileOwned(db, a, out.eco_reg_file);
    check(['application/pdf','image/jpeg','image/png','image/webp'].includes(f.mime),415,'bylaws_pdf_or_image');
  } else delete out.eco_reg_file;
  return out;
}
// First step of a subsidiary: the answers that the page asks for must really be there.
function verifyRegistration(reg) {
  for (const f of FORMS.regsub.s.flatMap(s=>s[2])) {
    const [label,type,options,flags,key,condition]=f;
    if(['user','pw'].includes(key))continue;
    const value=typeof reg[key]==='string'?reg[key].trim():'';
    if(condition){
      const [parent,want]=condition.split('=');
      if(!want.split('|').includes(reg[parent])){delete reg[key];continue}
    }
    check(value||!String(flags).includes('*'),400,'required_form_field');
    check(value.length<=3000,400,'invalid_registration');
    if(['y','r'].includes(type))check(String(options).split('|').includes(value),400,'invalid_form_value');
  }
}
function supplementaryDone(d) {
  if (!d || typeof d !== 'object') return 0;
  const later = FORMS.regs2.s.filter(section => !REGS2_INITIAL_TITLES.includes(section[0])).flatMap(section => section[2]);
  return later.every(f => {
    if (!String(f[3]||'').includes('*') || f[1]==='h') return true;
    if (f[5]) {
      const [pk,pv] = f[5].split('=');
      if (!String(pv).split('|').includes(d[pk])) return true;
    }
    const value = d[f[4]];
    return Array.isArray(value) ? value.flat(Infinity).some(Boolean)&&(f[1]!=='tb'||!tableGap(tableRule(f[4],f[2]),value)) : !!String(value ?? '').trim();
  }) ? 1 : 0;
}
module.exports = {canAddSubs,verifyRegistration,splitCols,startedRowError,POINTS,rankBoard,ranked,invShort,cleanS2,supplementaryDone,REGS2_INITIAL,REGS2_INITIAL_TITLES,verifyNumericAnswers,applicableKbAccountAnswers,SV,ACCESS,FORMS,TAX_CATALOG,CALL_REJECTION,CALL_CONDITIONAL,CALL_RESERVE,stepOf,canonicalStep,user,admin,specialist,support,supervisory,canSeeService,canEditService,permission,caseAssignment,canWorkCase,
  canRead,canPerform,canStart,startBlock,validId,verifyForm,defaultTarget,privateStep,lockTx7Identity,applyCbsTotals,taxProcessOnly,taxProductCardRequired};
