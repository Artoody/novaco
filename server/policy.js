'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { decode, object, check } = require('./db');
const load = name => fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const { SV, ACCESS, FORMS } = vm.runInNewContext(load('forms.js')+'\n'+load('flows.js')+'\n({SV,ACCESS,FORMS})',
  {Date}, {filename:'portal-workflows',timeout:1000});
const stepOf = (svc, id) => SV[svc]?.st.find(step => step.id === id);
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
function canStart(a,svc) {
  if (!user(a) || a.force_change || a.status === 'rejected') return false;
  const profile = decode(a.data);
  if (svc === 'call' && !profile.prof?.done) return false;
  if (svc === 'inv' && a.role === 'sub') return true;
  if (a.status !== 'active' || (a.role !== 'fac' && !profile.s2)) return false;
  if (['kb','nkb'].includes(a.role) && profile.ast !== 'ok') return false;
  return ACCESS[a.role]?.includes(svc) || (svc === 'preq' && a.role === 'sub') ||
    (svc === 'fbr' && ['kb','sub'].includes(a.role));
}
function validId(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9:_-]{0,100}$/i.test(value);
}
function fieldKey(fid,f,i) {
  return f[4] || fid + '_' + i;
}
function verifyForm(fid, values, partial = false) {
  check(object(values),400,'invalid_form');
  const form = FORMS[fid];
  check(form,400,'invalid_form');
  const fields = form.s.flatMap(s=>s[2]);
  const keys = new Map(fields.map((f,i)=>[fieldKey(fid,f,i),f]));
  for (const [key,value] of Object.entries(values)) {
    const field=keys.get(key);
    check(field,403,'invalid_form_field');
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
  }
  if (partial) return;
  for (const [key,f] of keys) {
    if (!String(f[3] || '').includes('*') || f[1] === 'h') continue;
    if (f[5]) {
      const index = f[5].indexOf('=');
      if (values[f[5].slice(0,index)] !== f[5].slice(index+1)) continue;
    }
    const value = values[key];
    check(Array.isArray(value) ? value.flat(Infinity).some(Boolean) : !!String(value ?? '').trim(),400,'required_form_field');
  }
}
function defaultTarget(c,step,form) {
  if (step.auto) return step.auto(form);
  if (c.svc === 'tax' && step.id === 't13' && c.etebarCipher) return 't12';
  const all = SV[c.svc].st;
  return step.next || all[all.indexOf(step)+1]?.id;
}
function privateStep(svc,id) {
  const step = stepOf(svc,id);
  return !!(step && (step.staff || step.priv || step.f==='invx' || step.f==='txHandoff' || FORMS[step.f]?.staffOnly));
}
// Server-side completion check for the company-information form (regs2): drops answers that the
// conditional rules hide, requires the conditional follow-ups, and accepts only PDF/ZIP financial files.
function cleanS2(db, a, d) {
  const form = FORMS.regs2, out = {...d};
  const fields = form.s.flatMap(s=>s[2]);
  if(a.role!=='sub'){
    const common=new Set(form.s.slice(0,5).flatMap(s=>s[2]).map((f,i)=>fieldKey('regs2',f,i)));
    return Object.fromEntries(Object.entries(out).filter(([k])=>common.has(k)));
  }
  const val = k => (Array.isArray(out[k]) ? out[k].length : String(out[k] ?? '').trim());
  for (const [i,f] of fields.entries()) {
    const k = fieldKey('regs2',f,i), sh = f[5];
    if (!sh || !k) continue;
    const [pk,pv] = sh.split('=');
    if (out[pk] !== pv) { delete out[k]; continue; }
    if (String(f[3]||'').includes('*') && f[1] !== 'h') check(val(k),400,'missing_conditional_answer');
  }
  for (const k of ['eco_reg','tech_need','ind4']) check(val(k),400,'missing_answer');
  for (const k of ['fin_y1','fin_y2','cbs_wbs']) {
    check(val(k),400,'missing_file');
    const f = db.prepare('SELECT mime,owner_id FROM files WHERE id=?').get(out[k]);
    check(f && f.owner_id === a.id,403,'invalid_file_reference');
    if (k !== 'cbs_wbs') check(['application/pdf','application/zip'].includes(f.mime),415,'financial_pdf_or_zip');
  }
  return out;
}
module.exports = {cleanS2,SV,ACCESS,FORMS,stepOf,user,admin,specialist,support,supervisory,canSeeService,canEditService,permission,caseAssignment,canWorkCase,
  canRead,canPerform,canStart,validId,verifyForm,defaultTarget,privateStep};
