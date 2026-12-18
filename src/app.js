// ---------- ENGINE (prototype: data lives in this browser's localStorage; no server yet)
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const en=s=>String(s||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
const now=()=>new Date().toLocaleDateString('fa-IR')+' '+new Date().toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'});
const KEY='np-db';
// R4 API is injected only in the dedicated server build.
const R4=location.protocol!=='file:'&&window.NOVACO_API==='/api'?window.NOVACO_API:null;
// R1: tools/build.py writes two files. novaco-portal-demo.html keeps TEST_MODE=true (tests, sample data, «پر کردن نمونه»);
// novaco-portal.html is the release build with TEST_MODE=false: no fixed OTP, no admin hint, no sample codes or sample fill.
const TEST_MODE=true;
const FILL_BTN=TEST_MODE?'<button class="gh" data-a="fill">'+'پر کردن نمونه</button>':'';
const SVCS=['call','kbp','fore','fb','tax','need','inv','plans'];
const SHARED=new Set(['co_name','nat_id','reg_no','eco_code','legal_type','capital','reg_date','reg_province','reg_city','hq_province','hq_city','address','postal','phone','email','website','rd_name','rd_mob','rd_mail','liaison_name','liaison_role','liaison_mob','liaison_mail','ceo_name','ceo_mob','name','name_en','nid','mob','mail','org','faculty']);
const REG_ALIAS={name:'co_name',mob:'rd_mob',mail:'rd_mail',mob2:'liaison_mob'};
const REG_REV={co_name:'name',rd_mob:'mob',rd_mail:'mail',liaison_mob:'mob2'};
function seed(){return{seq:100,users:[],experts:[],cases:[],opps:[],plans:[],staff:[],blobs:{},
 subs:(TEST_MODE?[['شرکت تابعه نمونه ۱ (پتروشیمی)','1001','1234'],['شرکت تابعه نمونه ۲ (فولاد)','1002','1234'],['شرکت تابعه نمونه ۳ (معدن)','1003','1234'],['شرکت تابعه نمونه ۴ (پالایش)','1004','1234']]:[]).map(a=>({name:a[0],code:a[1],pw:a[2],uid:null,used:0})),
 calls:!TEST_MODE?[]:[{id:'cl1',title:'کاهش مصرف انرژی در کوره‌های صنعتی',code:'RFP-1405-01',who:'هر دو',dl:'۱۴۰۵/۱۰/۳۰',desc:'طراحی و پیاده‌سازی راهکار کاهش ۱۵٪ مصرف گاز کوره‌های پیش‌گرم. (نمونه)'},{id:'cl2',title:'بومی‌سازی سنسور فشار صنعتی',code:'RFP-1405-02',who:'فقط شرکت‌ها',dl:'۱۴۰۵/۱۱/۱۵',desc:'ساخت نمونه سنسور فشار تا ۱۰۰ بار با دقت ۰٫۲٪. (نمونه)'}]}}
function dbDefaults(db) {
 return Object.assign({staff:[], blobs:{}, experts:[], cases:[], plans:[], opps:[], inbox:{}, sms:[], chats:{}}, db);
}
function storedDB() {
 if(R4)return {raw:null,db:dbDefaults(seed())};
 for (const key of [KEY, KEY+'-bak']) {
  try {
   const raw = localStorage.getItem(key);
   const db = JSON.parse(raw);
   if (db && Array.isArray(db.users)) return {raw, db:dbDefaults(db)};
  } catch (error) {}
 }
 return {raw:null, db:dbDefaults(seed())};
}
let {raw:dbRaw, db:DB} = storedDB();
let dbBase = structuredClone(DB);
const dbChannel = !R4 && typeof BroadcastChannel === 'function' ? new BroadcastChannel(KEY) : null;
const equalDB = (a,b) => JSON.stringify(a) === JSON.stringify(b);
function recordKey(x) {
 return x && typeof x === 'object' && (x.id || x.code);
}
function mergeDB(base, local, remote) {
 if (equalDB(base, local)) return remote;
 if (equalDB(base, remote) || equalDB(local, remote)) return local;
 if (Array.isArray(local) && Array.isArray(remote)) {
  const prior = Array.isArray(base) ? base : [];
  if ([...prior, ...local, ...remote].every(recordKey)) {
   const maps = [prior, local, remote].map(rows => new Map(rows.map(row => [recordKey(row), row])));
   return [...new Set(maps.flatMap(m => [...m.keys()]))].map(key =>
    mergeDB(...maps.map(m => m.get(key)))).filter(Boolean);
  }
  if ([local, remote].every(rows => equalDB(rows.slice(0, prior.length), prior))) {
   return [...prior, ...remote.slice(prior.length), ...local.slice(prior.length)];
  }
 }
 if (local && remote && Object.getPrototypeOf(local) === Object.prototype &&
     Object.getPrototypeOf(remote) === Object.prototype) {
  const before = base || {};
  return Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(local), ...Object.keys(remote)])]
   .map(key => [key, mergeDB(before[key], local[key], remote[key])]).filter(([,v]) => v !== undefined));
 }
 return local;
}
function save(force) {
 if(R4){r4Schedule();return}
 const disk = storedDB();
 if (!force) {
  // Preserve records missing from an older writer unless it explicitly deleted them.
  for (const kind of ['experts','cases','users','plans']) {
   const present = new Set(DB[kind].map(row => row.id));
   const deleted = new Set([...(DB.gone?.[kind] || []), ...(disk.db.gone?.[kind] || [])]);
   DB[kind] = DB[kind].filter(row => !deleted.has(row.id)).concat(
    dbBase[kind].filter(row => !present.has(row.id) && !deleted.has(row.id))
   );
  }
 }
 const next = !force && disk.raw !== dbRaw ? mergeDB(dbBase, DB, disk.db) : DB;
 if (!force) next.seq = Math.max(next.seq, disk.db.seq || 0);
 if (!force) for (const [kind, deleted] of Object.entries(next.gone || {})) {
  if (Array.isArray(next[kind])) next[kind] = next[kind].filter(row => !deleted.includes(row.id));
 }
 try {
  const raw = JSON.stringify(next);
  if (raw !== disk.raw) localStorage.setItem(KEY, raw);
  Object.assign(DB, next);
  dbRaw = raw;
  dbBase = JSON.parse(raw);
  if (raw !== disk.raw) {
   try { localStorage.setItem(KEY+'-bak', raw); } catch (error) {}
   dbChannel?.postMessage('saved');
  }
 } catch (error) {
  toast('ذخیره انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.');
 }
}
const id = prefix => prefix + (++DB.seq) + '-' + Math.random().toString(36).slice(2, 10);

// Callers save once after recording domain changes and any notifications.
// G16 (voice 15): Novaco chooses which events send an SMS, to whom (CEO and/or R&D manager), and how often scores go out.
const SMS_EVENTS=[['start','ثبت درخواست جدید'],['task','نوبت اقدام شرکت در یک خدمت'],['meet','تعیین زمان جلسه'],['accept','پذیرش یا تأیید (مثلاً پذیرش پروپوزال)'],['reject','رد درخواست'],['done','پایان موفق پرونده'],['account','ثبت‌نام و تأیید حساب']];
const SMS_PERIODS=[['monthly','ماهانه'],['quarterly','فصلی (سه‌ماهه)'],['off','ارسال نشود']];
function smsCfg(){
 const c=DB.smsCfg ||= {};
 c.events ||= {start:true,task:false,meet:true,accept:true,reject:true,done:true,account:true};
 c.to ||= {ceo:true,rd:true};
 c.period ||= 'monthly';
 return c;
}
function sendSms(uid, title, text, {caseId, mobile, key} = {}) {
 const account = DB.users.find(u => u.id === uid);
 const specialist = DB.experts.find(x => x.id === uid);
 const to = smsCfg().to;
 const ceoRow = (account?.s2d?.ceo || []).slice(0, 1).flat().filter(value => /^(?:09|\+98)\d{9}$/.test(en(value)));
 const numbers = mobile ? [mobile].flat() : [
  ...(to.ceo ? [repoGet(account, 'ceo_mob'), ...ceoRow] : []),
  ...(to.rd ? [repoGet(account, 'rd_mob'), repoGet(account, 'mob')] : []),
  specialist?.d?.mob
 ].filter(Boolean);
 const message = {id:key || id('sms'), uid, title, text, caseId, mobiles:[...new Set(numbers)], at:now()};
 DB.sms ||= [];
 if (!DB.sms.some(entry => entry.id === message.id)) DB.sms.push(message);
 return message;
}

function inboxFromSms(sms) {
 if (!sms.uid) return;
 const inbox=DB.inbox[sms.uid] ||= [];
 const key='msg-'+sms.id;
 if(!inbox.some(m=>m.id===key)) inbox.unshift({...sms,id:key,created:Date.now(),read:false});
}
// Every notice reaches the inbox. An SMS goes out only for company/faculty accounts and only for events Novaco enabled.
function notify(uid, title, txt, caseId, ev) {
 if(R4)return;
 if (!uid) return;
 const smsOk = ev && smsCfg().events[ev] && DB.users.some(u => u.id === uid);
 inboxFromSms(smsOk ? sendSms(uid, title, txt, {caseId}) : {id:id('n'), uid, title, text:txt, caseId, at:now()});
}

// ZIP32 with stored entries, CRC-32 and the UTF-8 flag in both headers.
function zipFiles(files) {
 const encoder = new TextEncoder();
 const entries = [], directory = [];
 const names = new Set();
 let offset = 0, centralSize = 0;
 if (files.length > 65535) throw new RangeError('ZIP32 entry count');
 for (const file of files) {
  const name = encoder.encode(file.name);
  if (!name.length || name.length > 65535 || names.has(file.name) ||
      /[\\:\x00-\x1f]/.test(file.name) || file.name.split('/').some(part => !part || part === '.' || part === '..')) {
   throw new RangeError('Invalid or duplicate ZIP path');
  }
  names.add(file.name);
  const bytes = typeof file.data === 'string' ? encoder.encode(file.data) : new Uint8Array(
   ArrayBuffer.isView(file.data)
    ? file.data.buffer.slice(file.data.byteOffset, file.data.byteOffset + file.data.byteLength)
    : file.data
  );
  let crc = 0xffffffff;
  for (const byte of bytes) {
   crc ^= byte;
   for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(4, 20, true);
  local.setUint16(6, 0x800, true);
  local.setUint16(12, 0x21, true);
  local.setUint32(14, crc, true);
  local.setUint32(18, bytes.length, true);
  local.setUint32(22, bytes.length, true);
  local.setUint16(26, name.length, true);
  const central = new DataView(new ArrayBuffer(46));
  central.setUint32(0, 0x02014b50, true);
  central.setUint16(4, 20, true);
  central.setUint16(6, 20, true);
  new Uint8Array(central.buffer).set(new Uint8Array(local.buffer, 6, 24), 8);
  central.setUint32(42, offset, true);
  entries.push(local.buffer, name, bytes);
  directory.push(central.buffer, name);
  offset += 30 + name.length + bytes.length;
  centralSize += 46 + name.length;
  if (offset + centralSize + 22 > 0xffffffff) throw new RangeError('ZIP32 size');
 }
 const end = new DataView(new ArrayBuffer(22));
 end.setUint32(0, 0x06054b50, true);
 end.setUint16(8, files.length, true);
 end.setUint16(10, files.length, true);
 end.setUint32(12, centralSize, true);
 end.setUint32(16, offset, true);
 return new Blob([...entries, ...directory, end.buffer], {type:'application/zip'});
}

let S={v:'home'};let ME=null;try{if(!R4)ME=sessionStorage.getItem('np-me')}catch(e){}
const setMe=v=>{ME=v;if(R4)return;try{v?sessionStorage.setItem('np-me',v):sessionStorage.removeItem('np-me')}catch(e){}};
const U=()=>DB.users.find(u=>u.id===ME);const EX=()=>DB.experts.find(x=>x.id===ME);
const ST=()=>ME&&String(ME).startsWith('s:')?DB.staff.find(x=>x.id===String(ME).slice(2)):null;
const routeStates = new Map();
let routeNumber = Number(history.state?.n) || 0;
let routeSession = history.state?.novaco || Math.random().toString(36).slice(2);
const safeRouteKeys = ['v','c','p','si','t','qsvc','u','kind','thread','role'];
function routeSnapshot(state) {
 return Object.fromEntries(safeRouteKeys.filter(key=>Object.hasOwn(state,key)).map(key=>[key,state[key]]));
}
function restoreRoute(state) {
 if (state?.novaco!==routeSession || state.me!==ME) return {v:defaultRoute()};
 return routeStates.get(state.n)?.screen || state.screen || {v:defaultRoute()};
}
function rememberRoute(replace) {
 const previous = history.state;
 const n = replace && previous?.novaco === routeSession ? previous.n : ++routeNumber;
 routeStates.set(n, {screen:S, me:ME});
 history[replace ? 'replaceState' : 'pushState'](
  {novaco:routeSession, n, screen:routeSnapshot(S), me:ME,
   depth:previous?.novaco===routeSession ? (previous.depth||0)+(replace?0:1) : 0},
  '', '#' + S.v
 );
}
function go(v,o) {
 clearTimeout(_t);
 const next = Object.assign({v}, o || {});
 const changed = !equalDB(S, next) || routeStates.get(history.state?.n)?.me !== ME;
 S = next;
 render();
 if (changed) rememberRoute(false);
 scrollTo(0,0);
}
function goBack() {
 const state = history.state;
 if (state?.novaco === routeSession && state.depth > 0) return history.back();
 go(defaultRoute());
}
addEventListener('popstate', event => {
 clearTimeout(_t);
  // Back must never drop a signed-in person out of their account: an entry from before sign-in (or from another session) lands on their home and is re-pushed.
  const stale=!!ME&&(!event.state||event.state.novaco!==routeSession||event.state.me!==ME);
  S = stale?{v:defaultRoute()}:restoreRoute(event.state);
  if(stale)rememberRoute(false);
 render();
 scrollTo(0,0);
});
function currentStepSignature() {
 if (S.v === 'case' || S.v === 'acase') return DB.cases.find(c => c.id === S.c)?.cur || '';
 if (S.v === 'exp') return DB.cases.filter(c => c.team?.includes(ME)).map(c => [c.id, c.cur, !!c.xs?.[c.cur]?.[ME]]).join('|');
 return '';
}
function changedControl(field) {
 if (field.type==='file') return field.files.length>0;
 if (field.type==='checkbox'||field.type==='radio') return field.checked!==field.defaultChecked;
 if (field.tagName==='SELECT') {
  const options = [...field.options];
  return field.value !== (options.find(o => o.defaultSelected)?.value ?? options[0]?.value);
 }
 return field.value !== field.defaultValue;
}
function syncPlatform(disk) {
 if(R4&&!disk)return;
 disk ||= storedDB();
 if (disk.raw === dbRaw) return;
 const oldStep = currentStepSignature();
 const from = S.v;
 const main = $('#app main');
 const controls = main ? [...main.querySelectorAll('input, textarea, select')] : [];
 const forms = main ? [...main.querySelectorAll('.frm')] : [];
 const dirtyForms = forms.map(form => form.contains(document.activeElement) ||
  [...form.querySelectorAll('input,textarea,select')].some(changedControl) ||
  !!form.querySelector('.fm-list li'));
 const tableScroll = forms.map(form => [...form.querySelectorAll('.tw')].map(box => box.scrollLeft));
 const active = document.activeElement;
 const dialogOpen = !!main?.querySelector('dialog[open]');
 DB = mergeDB(dbBase, DB, disk.db);
 dbRaw = disk.raw;
 dbBase = structuredClone(disk.db);
 const matches = oldStep === currentStepSignature();
 const details = [...document.querySelectorAll('#app details')].map(el => el.open);
 const at = scrollY;
 render();
 if (matches && S.v === from) {
  const newForms = $$('#app main .frm');
  const preserved = new Set();
  if (newForms.length===forms.length) newForms.forEach((form,i) => {
   const previous = forms[i];
   if (form.dataset.f!==previous.dataset.f) return;
   if (!dirtyForms[i] && form.querySelectorAll('tr').length===previous.querySelectorAll('tr').length) return;
   preserved.add(previous);
   form.replaceWith(previous);
   previous.querySelectorAll('.tw').forEach((box,n) => {box.scrollLeft = tableScroll[i]?.[n] || 0});
  });
  const updated = [...document.querySelectorAll('#app main input, #app main textarea, #app main select')];
  if (updated.length === controls.length) updated.forEach((field, i) => {
   const previous = controls[i];
   if (preserved.has(previous.closest('.frm'))) {
    if (previous===active) previous.focus({preventScroll:true});
    return;
   }
   if (field.tagName !== previous.tagName || field.type !== previous.type ||
       field.id !== previous.id || field.name !== previous.name ||
       !equalDB(field.dataset.k, previous.dataset.k)) return;
   if (field.type === 'file') {
    if (previous.files.length || previous.dataset.bid || previous.dataset.fn) {
     field.replaceWith(previous);
     const label = previous.parentNode.querySelector('em');
     if (label && previous.dataset.fn) label.textContent = previous.dataset.fn;
    }
   } else if (field.type === 'checkbox' || field.type === 'radio') {
    if (previous.checked !== previous.defaultChecked || previous === active) field.checked = previous.checked;
   } else {
    const original = previous.tagName === 'SELECT'
     ? [...previous.options].find(option => option.defaultSelected)?.value ?? previous.options[0]?.value
     : previous.defaultValue;
    if (previous.value !== original || previous === active) {
     field.value = previous.value;
    }
   }
   if (previous === active) {
    const target = field.isConnected ? field : previous;
    target.focus({preventScroll:true});
    if (previous.selectionStart != null) target.setSelectionRange(previous.selectionStart, previous.selectionEnd);
   }
  });
  document.querySelectorAll('#app details').forEach((el,i) => {if (i < details.length) el.open=details[i]});
  $$('.frm').forEach(box => {bindCities(box);showIf(box);prog(box);bindSelFull(box)});
  refreshCommitment();
  if (dialogOpen) {const d=$('#terms-dialog');d?.showModal();if(d)d.scrollTop=0}
  scrollTo(0,at);
 }
 toast('به‌روزرسانی شد');
}
addEventListener('storage', event => {if (event.key === KEY || event.key === null) syncPlatform()});
if (dbChannel) dbChannel.onmessage = ()=>syncPlatform();
if(!R4)setInterval(() => {syncPlatform(); logPeriodicScores()}, 3000);
function toast(t){r4ToastSound(String(t));const d=document.createElement('div');d.className='toast';d.textContent=t;const T=$('#toasts');T.appendChild(d);while(T.children.length>2)T.firstChild.remove();setTimeout(()=>d.remove(),3200)}

const LV=[[0,'ستاره نوپا'],[80,'ستاره درخشان'],[200,'صورت فلکی'],[400,'کهکشان']];
function lvl(p){let i=0;LV.forEach((l,k)=>{if(p>=l[0])i=k});const nx=LV[i+1];return{n:LV[i][1],i,pct:nx?Math.round((p-LV[i][0])/(nx[0]-LV[i][0])*100):100,nx}}
function pts(u,n,why){if(!u)return;const b=lvl(u.pts||0).i;u.pts=(u.pts||0)+n;(u.plog=u.plog||[]).push({n,why,at:new Date().toISOString()});if(u.plog.length>200)u.plog.shift();toast('+'+fa(n)+' امتیاز، '+why);if(lvl(u.pts).i>b)setTimeout(()=>toast('سطح جدید: '+lvl(u.pts).n),600)}

function g2j(gy,gm,gd){const g_d_n=[0,31,59,90,120,151,181,212,243,273,304,334];let jy=gy<=1600?0:979;gy-=gy<=1600?621:1600;const gy2=gm>2?gy+1:gy;let days=365*gy+Math.floor((gy2+3)/4)-Math.floor((gy2+99)/100)+Math.floor((gy2+399)/400)-80+gd+g_d_n[gm-1];jy+=33*Math.floor(days/12053);days%=12053;jy+=4*Math.floor(days/1461);days%=1461;if(days>365){jy+=Math.floor((days-1)/365);days=(days-1)%365}const jm=days<186?1+Math.floor(days/31):7+Math.floor((days-186)/30);const jd=1+(days<186?days%31:(days-186)%30);return[jy,jm,jd]}
function j2g(jy,jm,jd){let gy=jy<=979?621:1600;jy-=jy<=979?0:979;let days=365*jy+Math.floor(jy/33)*8+Math.floor((jy%33+3)/4)+78+jd+(jm<7?(jm-1)*31:(jm-7)*30+186);gy+=400*Math.floor(days/146097);days%=146097;if(days>36524){gy+=100*Math.floor(--days/36524);days%=36524;if(days>=365)days++}gy+=4*Math.floor(days/1461);days%=1461;if(days>365){gy+=Math.floor((days-1)/365);days=(days-1)%365}let gd=days+1;const sal=[0,31,((gy%4===0&&gy%100!==0)||gy%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];let gm=1;for(;gm<=12&&gd>sal[gm];gm++)gd-=sal[gm];return[gy,gm,gd]}
function jLen(jy,jm){if(jm<=6)return 31;if(jm<=11)return 30;const r=(jy-979)%33;return [1,5,9,13,17,22,26,30].includes(r)?30:29}
const JMON=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const JW=['ش','ی','د','س','چ','پ','ج'];
function pad2(n){n=String(n);return n.length<2?'0'+n:n}
function groupRial(s){return fmtMoney(s)}
// Round 3 shared form and file helpers.
function parseMoney(value){
 const normalized=en(String(value??'')).trim();
 return /^\d+(?:[/,٬]\d{3})*$/.test(normalized)?normalized.replace(/[/,٬]/g,''):'';
}
function fmtMoney(value){
 const raw=en(String(value??'')).replace(/[/,٬]/g,'');
 return /^\d+$/.test(raw)?fa(raw.replace(/\B(?=(\d{3})+(?!\d))/g,'/')):'';
}
function downloadBlob(name,blob){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function dlText(name,mime,text){downloadBlob(name,new Blob([text],{type:mime}))}
function spreadsheetCell(value){
 const str=String(value??'');
 // Prevent formula execution when opening applicant data in a spreadsheet.
 return '"'+(/^[\s]*[=+\-@]/.test(str)?"'":'')+str.replaceAll('"','""')+'"';
}
function csvText(rows){return '\uFEFF'+rows.map(row=>row.map(spreadsheetCell).join(',')).join('\r\n')}
function exportCsv(rows,name){dlText(name,'text/csv;charset=utf-8',csvText(rows))}
function formRows(fid,values){
 const rows=[];
 fields(fid).forEach((f,i)=>{
  const [label,type,opts]=f,key=fkey(fid,i,f),value=values[key];
  if(type==='h'||type==='pw'||type==='nda')return;
  if(type==='tb'){
   rows.push([label,...splitCols(opts.c).map(col=>colMeta(col).label)]);
   (value||[]).forEach((row,n)=>{if(row?.some(Boolean))rows.push([opts.rl?.split('|')[n]||n+1,...row.map(cell=>blobOf(cell)?.n??cell)])});
  }else rows.push([label,blobOf(value)?.n??(Array.isArray(value)?value.map(x=>blobOf(x)?.n??x).join('، '):value)]);
 });
 return rows;
}
function proposalWord(values={}){
 const doc=new DOMParser().parseFromString(proposalDocument(values),'text/html');
 const para=(text,bold=false,size=22)=>'<w:p><w:pPr><w:bidi/><w:spacing w:after="90"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Tahoma" w:hAnsi="Tahoma" w:cs="Tahoma"/>'+(bold?'<w:b/><w:bCs/>':'')+'<w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/><w:rtl/><w:lang w:bidi="fa-IR"/></w:rPr><w:t xml:space="preserve">'+esc(text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,''))+'</w:t></w:r></w:p>';
 let body='';
 for(const node of doc.body.children){
  if(node.tagName!=='TABLE'){
   for(const child of node.childNodes){
    if(child.nodeName==='BR')body+=para('');
    else body+=para(child.textContent,child.nodeName==='B'||node.tagName!=='P',node.tagName==='P'?22:28);
   }
   continue;
  }
  const count=node.rows[0].cells.length,wide=count>12;
  const widths=wide?[950,2450,...Array(24).fill(490)]:Array(count).fill(Math.floor(15160/count));
  body+='<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="15160" w:type="dxa"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="8297A8"/>').join('')+'</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>';
  for(const row of node.rows){
   const head=row.rowIndex===0;
   body+='<w:tr><w:trPr>'+(head?'<w:tblHeader/>':'')+'<w:trHeight w:val="420"/></w:trPr>'+Array.from(row.cells,(c,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+widths[i]+'" w:type="dxa"/>'+(head?'<w:shd w:fill="E2EDF5"/>':'')+'</w:tcPr>'+para(c.textContent,head,wide?16:20)+'</w:tc>').join('')+'</w:tr>';
  }
  body+='</w:tbl>';
 }
 return zipFiles([
  {name:'[Content_Types].xml',data:'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'},
  {name:'_rels/.rels',data:'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'},
  {name:'word/document.xml',data:'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="800" w:bottom="800" w:right="800" w:left="800" w:header="300" w:footer="300" w:gutter="0"/></w:sectPr></w:body></w:document>'}
 ]).slice(0,undefined,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
function proposalDocument(values={}){
 const row=cells=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
 const content=FORMS.proposal.s.map(([heading,note,fs])=>{
  const rendered=fs.map(f=>{
   const [label,type,o,,key]=f,value=values[key];
   if(type!=='tb')return '<p><b>'+esc(label)+'</b><br>'+esc(value||'').replace(/\n/g,'<br>')+'</p>';
   const cols=splitCols(o.c).map(colMeta),labels=o.rl?.split('|')||[];
   return '<table>'+row(['',...cols.map(c=>esc(fa(c.label)))])+Array.from({length:labels.length||o.r},(_,i)=>
    row([esc(labels[i]||''),...cols.map((c,j)=>c.type==='ck'?(value?.[i]?.[j]?'☑':'☐'):esc(c.type==='rl'?fmtMoney(value?.[i]?.[j]):value?.[i]?.[j]))])).join('')+'</table>';
  }).join('');
  return '<h2>'+esc(heading)+'</h2>'+(note?'<p>'+esc(note)+'</p>':'')+rendered;
 }).join('');
 return printDocument(FORMS.proposal.t,content);
}
function printDocument(title,html){
 return '<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><title>'+esc(title)+'</title><style>body{font-family:Tahoma,sans-serif;margin:2em}table{width:100%;border-collapse:collapse;table-layout:fixed}td{border:1px solid #888;padding:4px;overflow-wrap:anywhere}p{min-height:2em}h2{font-size:1.15em}</style><h1>'+esc(title)+'</h1>'+html+'</html>';
}
function currentCase(){return DB.cases.find(c=>c.id===S.c)}
function callInfoForm(c){return DB.users.find(u=>u.id===c.uid)?.role==='fac'?'pinfo':'tcq'}
function firstFile(vals){return Object.values(vals||{}).find(v=>blobOf(v))}
function submittedFile(c,sid){return firstFile(c.d[sid])}
function proposalMode(c){return S.pm?S.pm==='form':c.proposalDraftMode==='proposal'||c.dr?.c6?.proposalMode==='proposal'||!!(c.dr?.c6?.proposal_title&&!c.dr?.c6?.prop_0)}
function activeProposalDraft(c,fid){
 const legacy=c.dr?.c6;
 return c.proposalDrafts?.[fid]||(legacy&&(legacy.proposalMode===fid||(!legacy.proposalMode&&(fid==='proposal'?legacy.proposal_title:legacy.prop_0)))?legacy:null);
}
function correctionHTML(c){
 const rows=c.d.c12?.call_corrections||[];
 return rows.some(r=>r?.[0])?'<h4>لیست اصلاحات لازم</h4><ol>'+rows.filter(r=>r?.[0]).map(r=>'<li>'+esc(r[0])+'</li>').join('')+'</ol>':'';
}
function refreshCommitment(){const box=$('.act .frm[data-f=tx7]'),note=$('#commitment-text');if(box&&note)note.textContent=commitmentText(box)}
function commitmentText(box){
 const v=readF(box);
 return 'اینجانب '+(v.ceo_name||'…')+'، مدیرعامل شرکت '+(v.co_name||'…')+' به شناسه ملی '+(v.nat_id||'…')+'، درخواست استفاده از اعتبار مالیاتی پروژه تحقیق و توسعه را ارائه می‌کنم و متعهد می‌شوم اطلاعات و مدارک مربوط را به‌درستی ارائه کنم.';
}
function escFileLink(v,label){
 const b=blobOf(v);
 if(!b)return '<span class="muted">'+esc(label)+' موجود نیست</span>';
 return '<a download="'+esc(b.n)+'" href="'+esc(b.url||DEMO_URL)+'">'+esc(label)+'</a>';
}
function caseNotice(c){
 if(c.svc==='call'){
  if(c.cur==='xrej'||c.cur==='c11r')return CALL_REJECTION;
  if(c.cur==='cres')return CALL_RESERVE;
  if(['c11a','c12','c13','c14'].includes(c.cur))return CALL_CONDITIONAL;
 }
 return '';
}
function caseApplicantIds(c){return [...new Set([c.uid,c.svc==='fb'?c.fbCounterparty:null].filter(Boolean))]}
function fbParticipant(c,uid){return !!uid&&caseApplicantIds(c).includes(uid)}
function fbInviteHTML(c){
 if(c.svc!=='fb'||c.cur==='f0'||c.uid!==ME||c.fbCounterparty)return '';
 const companies=(R4?DB.directory||[]:DB.users).filter(u=>u.id!==c.uid&&['sub','kb'].includes(u.role));
 return '<div class="fld"><label>حساب طرف مقابل (کارفرما یا پیمانکار)</label><select id="fb-counterpart"><option value="">انتخاب کنید</option>'+
 companies.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.name)+'</option>').join('')+'</select><button class="gh" data-a="fbInvite">ثبت طرف مقابل</button></div>';
}
const r3Encoder=new TextEncoder(),r3Decoder=new TextDecoder();
function bytes64(v){return Uint8Array.from(atob(v),c=>c.charCodeAt(0))}
function to64(v){return btoa(Array.from(new Uint8Array(v),b=>String.fromCharCode(b)).join(''))}
async function credentialKey(secret,salt){
 const base=await crypto.subtle.importKey('raw',r3Encoder.encode(secret),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function sealEtebar(c,v){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await credentialKey(v.etebar_secret,salt);
 const value=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:r3Encoder.encode(c.id)},key,r3Encoder.encode(JSON.stringify({username:v.etebar_user,password:v.etebar_pw})));
 return {salt:to64(salt),iv:to64(iv),value:to64(value)};
}
async function openEtebar(c,secret){
 const record=c.etebarCipher,key=await credentialKey(secret,bytes64(record.salt));
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes64(record.iv),additionalData:r3Encoder.encode(c.id)},key,bytes64(record.value));
 return JSON.parse(r3Decoder.decode(bytes));
}
function csvImport(source){
 const txt=source.replace(/^\uFEFF/,''),delimiter=txt.split(/\r?\n/,1)[0].includes(';')&&!txt.split(/\r?\n/,1)[0].includes(',')?';':',';
 const rows=[];let row=[],value='',quoted=false;
 for(let i=0;i<txt.length;i++){
  const ch=txt[i];
  if(ch==='"'){if(quoted&&txt[i+1]==='"'){value+='"';i++}else quoted=!quoted}
  else if(!quoted&&ch===delimiter){row.push(value);value=''}
  else if(!quoted&&(ch==='\n'||ch==='\r')){if(ch==='\r'&&txt[i+1]==='\n')i++;row.push(value);rows.push(row);row=[];value=''}
  else value+=ch;
 }
 if(quoted)throw Error('CSV');
 if(row.length||value)rows.push([...row,value]);
 return rows;
}
async function workbookRows(file){
 if(!/\.xlsx$/i.test(file.name))return csvImport(await file.text());
 if(file.size>5*1024*1024)throw Error('Workbook size');
 const buf=await file.arrayBuffer(),bytes=new Uint8Array(buf),v=new DataView(buf);
 let end=buf.byteLength-22;
 while(end>=Math.max(0,buf.byteLength-65557)&&v.getUint32(end,true)!==0x06054b50)end--;
 if(end<0||v.getUint32(end,true)!==0x06054b50)throw Error('XLSX');
 let p=v.getUint32(end+16,true);const entries=new Map();
 for(let i=0,count=v.getUint16(end+10,true);i<count;i++){
  if(v.getUint32(p,true)!==0x02014b50)throw Error('Workbook directory');
  const n=v.getUint16(p+28,true),size=v.getUint32(p+20,true),limit=v.getUint32(p+24,true);
  const name=r3Decoder.decode(bytes.subarray(p+46,p+46+n));
  entries.set(name,{size,limit,method:v.getUint16(p+10,true),at:v.getUint32(p+42,true)});
  p+=46+n+v.getUint16(p+30,true)+v.getUint16(p+32,true);
 }
 const xml=async(name)=>{
  const e=entries.get(name);if(!e)return null;
  if(e.limit>4*1024*1024||![0,8].includes(e.method))throw Error('XLSX XML');
  const start=e.at+30+v.getUint16(e.at+26,true)+v.getUint16(e.at+28,true),raw=bytes.subarray(start,start+e.size);
  let text;
  if(e.method){
   const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   const decoder=new TextDecoder();let size=0;text='';
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4*1024*1024){await reader.cancel();throw Error('XLSX XML')}text+=decoder.decode(value,{stream:true})}
   text+=decoder.decode();
  }else text=r3Decoder.decode(raw);
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.querySelector('parsererror'))throw Error('XML');
  return doc;
 };
 const tags=(doc,tag)=>Array.from(doc?.getElementsByTagNameNS('*',tag)||[]);
 const workbook=await xml('xl/workbook.xml'),sheetId=tags(workbook,'sheet')[0]?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
 const rel=tags(await xml('xl/_rels/workbook.xml.rels'),'Relationship').find(r=>r.getAttribute('Id')===sheetId);
 const target=rel?.getAttribute('Target')||'worksheets/sheet1.xml';
 const sheet=await xml(target.startsWith('/')?target.slice(1):'xl/'+target);
 const strings=tags(await xml('xl/sharedStrings.xml'),'si').map(s=>tags(s,'t').map(t=>t.textContent).join(''));
 return tags(sheet,'row').slice(0,201).map(row=>{
  const cells=[];
  tags(row,'c').forEach(cell=>{
   const chars=(cell.getAttribute('r')||'').match(/^[A-Z]+/)?.[0];
   const i=chars?[...chars].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1:cells.length;
   if(i>=32)return;
   const val=tags(cell,'v')[0]?.textContent||'',type=cell.getAttribute('t');
   cells[i]=type==='s'?strings[+val]||'':type==='inlineStr'?tags(cell,'t').map(n=>n.textContent).join(''):val;
  });return cells;
 });
}


function repoSet(u,k,v,from){if(!u||!k||v==null||v==='')return;u.repo=u.repo||{};u.repo[k]={v,from:from||'',at:now()}}
function repoGet(u,k){if(!u||!u.repo||!k)return;if(u.repo[k]&&u.repo[k].v!==''&&u.repo[k].v!=null)return u.repo[k].v;const a=REG_REV[k];if(a&&u.repo[a])return u.repo[a].v}
function remember(u,vals,from,alias){if(!u||!vals)return;for(const k of Object.keys(vals)){if(k==='pw'||k==='user')continue;const x=vals[k];if(x==null||x===''||(Array.isArray(x)&&!x.length))continue;repoSet(u,k,x,from);if(alias&&u.role!=='fac'&&REG_ALIAS[k])repoSet(u,REG_ALIAS[k],x,from)}}
function putBlob(name,url){DB.blobs=DB.blobs||{};const i=id('b');DB.blobs[i]={n:name,url:url||''};return i}
function blobOf(v){if(!v)return null;if(typeof v==='object'&&v.n)return v;if(typeof v==='string'&&DB.blobs&&DB.blobs[v])return DB.blobs[v];return null}
function fileA(v){const b=blobOf(v);if(!b||!b.n)return'';const href=b.url||('data:text/plain;charset=utf-8,'+encodeURIComponent('فایل نمایشی: '+b.n));return '<a download="'+esc(b.n)+'" href="'+esc(href)+'">دانلود '+esc(b.n)+'</a>'}
const DEMO_URL='data:text/plain;charset=utf-8,'+encodeURIComponent('novaco-demo');

function staffPerm(svc){if(ME==='admin')return 'expert';const s=ST();if(!s)return '';if(s.kind==='support')return '';if(s.kind==='ceo')return 'manager';if(s.kind==='sup')return 'observer';return (s.perm||{})[svc==='preq'?'plans':svc]||''}
function canSee(svc){const p=staffPerm(svc);return p==='expert'||p==='manager'||p==='observer'}
function canEdit(svc){return staffPerm(svc)==='expert'}
function canEditCase(c){return canEdit(c.svc)&&(!R4||ME==='admin'||!c.staffAssignment||c.staffAssignment.staffId===ST()?.id)}
function guard(svc){const c=currentCase();if(S.v==='acase'&&c?.svc===svc?canEditCase(c):canEdit(svc))return true;toast('دسترسی شما فقط مشاهده است');return false}

function fields(fid){return FORMS[fid].s.flatMap(s=>s[2])}
function fkey(fid,i,f){return f[4]||fid+'_'+i}
function isStaffForm(fid){const f=FORMS[fid];return !!(fid==='invx'||(f&&(f.staff||f.staffOnly||f.x)))}
function isStaffStep(s){return !!(s&&(s.staff||s.priv||(s.f&&isStaffForm(s.f))))}
function isStaffKey(k){return /^invx_/.test(String(k||''))}
function invxStatus(c){if(!c||!SV[c.svc])return '';const s=SVt(c).st.find(x=>x.f==='invx');return (s&&c.d&&c.d[s.id]&&c.d[s.id].invx_status)||''}
function pubStepTitle(c){const s=stepOf(c);if(!s)return '';const notice=caseNotice(c);if(notice)return notice;if(isStaffStep(s))return invxStatus(c)||'در حال بررسی توسط نواکو';return s.t}
function statusChip(c){const st=invxStatus(c);return st?'<p class="chip">وضعیت: '+esc(st)+'</p>':''}
function nextEvalRound(c){let mx=0;if(c&&c.d)for(const id of Object.keys(c.d)){const n=+en(String((c.d[id]&&c.d[id].eval_round)||''));if(n>mx)mx=n}return String(mx+1)}
function selHint(v){return '<small class="sel-full">'+esc(v||'')+'</small>'}
function valEmpty(x,ty){return Array.isArray(x)?(ty==='tb'?!x.some(r=>r&&r.some&&r.some(Boolean)):!x.length):!String(x==null?'':x).trim()}
let _labMap=null;
function buildLabMap(){const m={};for(const fid of Object.keys(FORMS||{})){let i=0;for(const f of fields(fid)){const k=fkey(fid,i++,f);if(f[1]==='h')continue;if(k&&f[0]&&!m[k])m[k]=String(f[0]).replace(/\s+/g,' ').trim()}}return m}
function keyLabel(k){if(!_labMap)_labMap=buildLabMap();return(_labMap&&_labMap[k])||k}
function multiFileItems(arr,ro){return arr.map((x,n)=>{const b=blobOf(x);return '<li><span><b>'+esc(b?b.n:x)+'</b> '+fileA(b||x)+'</span>'+(ro?'':'<button type="button" class="fm-x" data-a="fmrm" data-i="'+n+'">×</button>')+'</li>'}).join('')}
// Company profile form: values already entered at registration are carried over (founders, managers, contacts).
function pcomFallback(u,k){
 const s2=u?.s2d||{},ceo=s2.ceo?.[0],board=(s2.board||[]).filter(r=>Array.isArray(r)&&r.some(Boolean));
 if(k==='co_name')return u?.name;
 if(k==='email')return u?.reg?.mail;
 if(k==='phone')return s2.phone;
 if(k==='managers'&&ceo&&ceo.some(Boolean))return [[ceo[0]||'','مدیرعامل',ceo[2]||'','','',ceo[5]||'','']];
 if(k==='founders'){const rows=[ceo,...board].filter(r=>Array.isArray(r)&&r.some(Boolean)).map(r=>[r[0]||'',r[1]||'',r[2]||'',r[r.length-1]&&/^[\d۰-۹]{8,}$/.test(String(r[r.length-1]))?r[r.length-1]:'']);return rows.length?rows:undefined}
}
function formHTML(fid,vals,stage,ctx){
 ctx=ctx||{};vals=vals||{};const u=ctx.user,lock=!!ctx.lock;let i=0;const secs=[];
 const sections=fid==='regs2'&&u&&u.role!=='sub'?FORMS[fid].s.slice(0,5):FORMS[fid].s;
 for(const [st,note,fs] of sections){let inner='',todo=0;
  for(const f of fs){const k=fkey(fid,i++,f),[l,ty,o,fl='']=f,sh=f[5];
   if(ctx.identityOnly&&['pw','user'].includes(k))continue;
   if(stage===1&&String(fl).includes('b'))continue;if(stage===2&&!String(fl).includes('b'))continue;
   let v=vals[k];const sensitive=fid==='txHandoff';
    const fallback=fid==='tx7'?({co_name:u?.name,nat_id:u?.s2d?.nat_id||u?.reg?.nat_id,ceo_name:u?.s2d?.ceo?.[0]?.[0]||u?.reg?.ceo_name})[k]:fid==='pcom'?pcomFallback(u,k):undefined;
    const repoValue=sensitive?undefined:repoGet(u,k)??fallback;
    const fromRepo=u&&(v==null||v==='')&&repoValue!=null&&repoValue!=='';
    if(fromRepo)v=repoValue;
   const autoRound=fid==='tx5'&&k==='eval_round';
   if(autoRound&&(v==null||v===''))v=nextEvalRound(ctx.case);
   const force=(ctx.lockKeys||[]).includes(k)||autoRound;
   const prefilledCommitment=fid==='tx7'&&['co_name','ceo_name','nat_id'].includes(k)&&!!repoValue;
    const ro=k!=='pw'&&(force||prefilledCommitment||(lock&&fromRepo&&SHARED.has(k)));
   const req=String(fl).includes('*'),w=String(fl).includes('w')||ty==='ta'||ty==='tb'||ty==='h'||ty==='nda'||ty==='r'||ty==='c'||ty==='tr'||ty==='fm';
   if(req&&ty!=='h'&&valEmpty(v,ty))todo++;
   let c='';const nm='data-k="'+k+'"';const dis=ro?' disabled':'';const rd=ro?' readonly':'';
   if(ty==='h'){let note=l;if(note.indexOf('[نام شرکت]')>=0){const nm=(u&&(repoGet(u,'co_name')||repoGet(u,'name')))||'';if(nm)note=note.split('[نام شرکت]').join(nm)}inner+='<p class="note w"'+(sh?' data-sh="'+esc(sh)+'"':'')+'>'+esc(note)+'</p>';continue}
   if(ty==='ta')c='<textarea '+nm+rd+(o?.words?' data-words="'+o.words+'"':'')+' rows="3">'+esc(v)+'</textarea>'+(o?.words?'<small class="word-count" aria-live="polite"></small>':'');
   else if(ty==='s'){let opts=o||'';if(typeof DEP_OPTS!=='undefined'&&DEP_OPTS[k]){const pv=(vals&&vals[DEP_OPTS[k]])||(u&&repoGet(u,DEP_OPTS[k]))||'';const list=(pv&&typeof IR_CITY!=='undefined'&&IR_CITY[pv])||(typeof CITIES_ALL!=='undefined'?CITIES_ALL.split('|'):[]);opts=list.join('|')}c='<select '+nm+dis+(DEP_OPTS[k]?' data-city-value="'+esc(v||'')+'"':'')+'><option value="">انتخاب کنید</option>'+String(opts).split('|').filter(Boolean).map(x=>'<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select>'+selHint(v)}
   else if(ty==='r'||ty==='y')c='<div class="opts">'+(o||YN).split('|').map(x=>'<label class="opt"><input type="radio" name="'+k+'" '+nm+' value="'+esc(x)+'"'+(x===v?' checked':'')+dis+'> '+esc(x)+'</label>').join('')+'</div>';
   else if(ty==='c')c='<div class="opts">'+(o||'').split('|').map(x=>'<label class="opt"><input type="checkbox" '+nm+' value="'+esc(x)+'"'+((v||[]).includes(x)?' checked':'')+dis+'> '+esc(x)+'</label>').join('')+'</div>';
   else if(ty==='nda')c='<label class="opt"><input type="checkbox" '+nm+' value="1"'+(v?' checked':'')+dis+'> '+esc(l)+'</label>';
   else if(ty==='f'){const b=blobOf(v);c='<label class="file"><input type="file" '+nm+(k==='fin_y1'||k==='fin_y2'?' accept=".pdf,.zip"':'')+' data-fn="'+esc(b?b.n:'')+'" data-bid="'+esc(typeof v==='string'&&DB.blobs&&DB.blobs[v]?v:'')+'"'+dis+'><b>انتخاب فایل</b><em>'+(b?esc(b.n):'فایلی انتخاب نشده')+'</em></label>'+(b?fileA(b):'')+(b&&!ro?'<button class="gh" type="button" data-a="rmfile">حذف فایل</button>':'')}
   else if(ty==='fm'){const arr=Array.isArray(v)?v:[];c='<div class="fm"'+(ro?' data-ro="1"':'')+'><label class="file"><input type="file" multiple '+nm+dis+'><b>افزودن فایل</b><em>چند فایل</em></label><ul class="fm-list" data-files="'+esc(encodeURIComponent(JSON.stringify(arr)))+'">'+multiFileItems(arr,ro)+'</ul></div>'}
   else if(ty==='d')c='<input '+nm+(ro?' disabled':' data-cal="1"')+' readonly value="'+esc(v||'')+'" placeholder="انتخاب از تقویم">';
   else if(ty==='rl')c='<input class="money" dir="ltr" '+nm+' inputmode="numeric" '+rd+' value="'+esc(fmtMoney(v))+'" placeholder="۰">';
   else if(ty==='tr'){const p=parseTR(v);c=trHTML(p,ro)}
   else if(ty==='tb'){
     c=tbHTML(k,o,v,ro);
     // TODO-CLIENT: confirm the external-executor workbook headings and expected sheet.
     if(fid==='tx3'&&k==='tx_ext_list'&&!ro)c='<label class="file"><input type="file" data-import-executors accept=".csv,.xlsx"><b>بارگذاری اطلاعات از اکسل</b><em>CSV یا XLSX</em></label>'+c;
    }
   else c='<input '+nm+' type="'+(ty==='pw'?'password':ty==='e'?'email':'text')+'" value="'+esc(v)+'"'+rd+(ty==='m'?' inputmode="numeric" placeholder="۰۹۱۲۱۲۳۴۵۶۷" dir="ltr"':ty==='nid'?' inputmode="numeric" placeholder="کد ۱۰ رقمی" dir="ltr"':ty==='e'?' dir="ltr" placeholder="name@'+(o==='ac'?'university.ac.ir':'company.ir')+'"':ty==='n'?' inputmode="numeric"':'')+'>';
   inner+='<div class="fld'+(w?' w':'')+(String(fl).includes('b')?' blue':'')+(ro?' ro':'')+'" data-fk="'+k+'" data-ty="'+ty+'" data-req="'+(req?1:'')+'"'+(sh?' data-sh="'+esc(sh)+'"':'')+'>'+(ty==='nda'?'':'<label>'+esc(l)+(req?' <i>*</i>':'')+'</label>')+c+(ro?'<small class="ro-hint">پر شده از پروفایل</small>':'')+(prefilledCommitment?'<button class="gh" type="button" data-a="editCommitment">ویرایش</button>':'')+'<small class="er"></small></div>'}
  if(inner)secs.push({st:st||('بخش '+fa(secs.length+1)),note,inner,todo})}
 let h='<div class="frm" data-f="'+fid+'"><div class="fp"><div class="bar2"><i></i></div><small></small></div>';
 if(secs.length>=3)h+='<nav class="sec-nav" aria-label="بخش‌ها"><span class="sec-lab">بخش '+fa(1)+' از '+fa(secs.length)+'</span>'+secs.map((s,n)=>'<a href="#sec-'+fid+'-'+n+'" data-sec="'+n+'" class="'+(n===0?'on':'')+(s.todo?' todo':'')+'">'+esc(s.st)+'</a>').join('')+'</nav>';
 secs.forEach((s,n)=>{h+='<fieldset id="sec-'+fid+'-'+n+'" data-sec="'+n+'">'+(s.st?'<legend>'+esc(s.st)+'</legend>':'')+(s.note?'<p class="note">'+esc(s.note)+'</p>':'')+'<div class="g">'+s.inner+'</div></fieldset>'});
 return h+'</div>'}
function parseTR(v){const m=en(v||'').match(/(\d{1,2}):(\d{2})(?:\s*(?:تا|[-–])\s*(\d{1,2}):(\d{2}))?/);return m?{fh:pad2(m[1]),fm:m[2],th:m[3]?pad2(m[3]):'',tm:m[4]||''}:{fh:'',fm:'',th:'',tm:''}}
function trHTML(p,ro){
 const input=(key,label,h,m)=>'<label>'+label+' <input dir="ltr" type="text" inputmode="numeric" data-time="1" data-part="'+key+'" value="'+(h&&m?h+':'+m:'')+'" placeholder="--:--" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" autocomplete="off" aria-label="ساعت '+label+'"'+(ro?' disabled':'')+'></label>';
 return '<div class="tr">'+input('from','از',p.fh,p.fm)+input('to','تا',p.th,p.tm)+'</div>';
}
function isFileCol(name){return /فایل|رزومه|پیوست/.test(name||'')}
function isYnCol(name){return /بله\/خیر|صادرات/.test(name||'')}
function splitCols(spec){const out=[];const re=/([^|]*)::s=([\s\S]*?)(?=\|[^|]*::|$)|([^|]+)/g;let m,s=String(spec||'');while((m=re.exec(s))){if(m[1]!=null&&m[1]!=='')out.push(m[1]+'::s='+m[2]);else if(m[3])out.push(m[3]);if(re.lastIndex<s.length&&s[re.lastIndex]==='|')re.lastIndex++}return out.filter(Boolean)}
function colMeta(raw){const s=String(raw||'');let m=s.match(/^([\s\S]*?)::s=([\s\S]*)$/);if(m)return{label:m[1],type:'s',opts:m[2].split('|').filter(Boolean),raw:s};m=s.match(/^([\s\S]*?)::(f|d|n|rl|ck|yn|t|ta)$/);if(m)return{label:m[1],type:m[2],opts:[],raw:s};if(isFileCol(s))return{label:s,type:'f',opts:[],raw:s};if(isYnCol(s))return{label:s,type:'yn',opts:[],raw:s};return{label:s,type:'t',opts:[],raw:s}}
function cellInner(k,r,ci,meta,cell,ro){const dis=ro?' disabled':'',rd=ro?' readonly':'',attr=' data-k="'+k+'" data-r="'+r+'" data-c="'+ci+'"';
 if(meta.type==='f'){const b=blobOf(cell);return '<label class="file"><input type="file"'+attr+' data-fn="'+esc(b?b.n:'')+'" data-bid="'+esc(typeof cell==='string'&&DB.blobs&&DB.blobs[cell]?cell:'')+'"'+dis+'><b>فایل</b><em>'+(b?esc(b.n):'انتخاب')+'</em></label>'+(b?fileA(b):'')+(b&&!ro?'<button class="gh" type="button" data-a="rmfile">حذف فایل</button>':'')}
 if(meta.type==='ta')return '<textarea rows="4"'+attr+rd+'>'+esc(cell||'')+'</textarea>';
 if(meta.type==='yn'||meta.type==='s'){const opts=meta.type==='yn'?['بله','خیر']:meta.opts;const v=cell||'';return '<select'+attr+dis+'><option value=""></option>'+opts.map(x=>'<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select>'+selHint(v)}
 if(meta.type==='d')return '<input'+attr+(ro?' disabled':' data-cal="1"')+' readonly value="'+esc(cell||'')+'">';
 if(meta.type==='rl')return '<input class="money" dir="ltr"'+attr+' inputmode="numeric" value="'+esc(fmtMoney(cell))+'"'+rd+'>';
 if(meta.type==='ck')return '<input type="checkbox"'+attr+' aria-label="'+esc(fa(meta.label))+'"'+(cell?' checked':'')+dis+'>';
 if(meta.type==='n')return '<input'+attr+' inputmode="numeric" value="'+esc(cell||'')+'"'+rd+'>';
 return '<input'+attr+' value="'+esc(cell||'')+'"'+rd+'>'}
function tableRow(k,cols,r,v,label,repeat,ro){
 return '<tr><td class="rl" data-label="ردیف">'+esc(label||fa(r+1))+'</td>'+cols.map((x,ci)=>'<td data-label="'+esc(fa(x.label))+'">'+cellInner(k,r,ci,x,v?.[ci],ro)+'</td>').join('')+
  (repeat&&!ro?'<td><button class="gh" type="button" data-a="rmrow" aria-label="حذف ردیف">حذف</button></td>':'')+'</tr>';
}
function tbHTML(k,o,v,ro){
 const cols=splitCols(o.c||'').map(colMeta),rl=o.rl?.split('|');
 const n=rl?rl.length:o.fixed?(o.r||1):Math.max(o.r||1,Array.isArray(v)?v.length:0);
 let html='<div class="tw"><table data-k="'+k+'"'+(o.repeat?' data-repeat="1"':'')+' data-required-cells="'+(o.requiredCells||[]).join(',')+'"><tr><th data-label="ردیف">'+(rl?'':'#')+'</th>'+cols.map(x=>'<th data-spec="'+esc(x.raw)+'">'+esc(fa(x.label))+'</th>').join('')+(o.repeat&&!ro?'<th></th>':'')+'</tr>';
 for(let r=0;r<n;r++)html+=tableRow(k,cols,r,v?.[r],rl?.[r],o.repeat,ro);
 return html+'</table></div>'+(ro||o.fixed||rl?'':'<button type="button" class="gh" data-a="addrow">اضافه کردن ردیف</button>');
}
function addTableRow(table,values){
 const k=table.dataset.k,r=table.rows.length-1,cols=[...table.querySelectorAll('th[data-spec]')].map(th=>colMeta(th.dataset.spec));
 table.tBodies[0].insertAdjacentHTML('beforeend',tableRow(k,cols,r,values,'',!!table.dataset.repeat,false));
}
function wordCount(v){return String(v||'').trim().split(/\s+/).filter(Boolean).length}
function paintWordCounts(box){
 box.querySelectorAll('textarea[data-words]').forEach(node=>{node.nextElementSibling.textContent=fa(wordCount(node.value))+' / '+fa(node.dataset.words)+' کلمه'});
}
function readTR(box){
 const from=box.querySelector('[data-part=from]')?.value,to=box.querySelector('[data-part=to]')?.value;
 return from&&to?from+'-'+to:'';
}
function readF(box){const v={};
 box.querySelectorAll('.fld').forEach(d=>{const k=d.dataset.fk,ty=d.dataset.ty;
  if(ty==='tb'){const a=[];d.querySelectorAll('table tr').forEach(tr=>{if(tr.rowIndex===0)return;const r=tr.rowIndex-1;tr.querySelectorAll('input,select,textarea').forEach(i=>{if(i.dataset.c==null||i.dataset.c==='')return;const ci=+i.dataset.c;(a[r]=a[r]||[])[ci]=i.type==='file'?(i.dataset.bid||i.dataset.fn||''):i.type==='checkbox'?(i.checked?'1':''):i.classList.contains('money')?(parseMoney(i.value)||i.value.trim()):i.value.trim()})});v[k]=a}
  else if(ty==='r'||ty==='y'){const c=d.querySelector('input:checked');v[k]=c?c.value:''}
  else if(ty==='c')v[k]=[...d.querySelectorAll('input:checked')].map(i=>i.value);
  else if(ty==='nda')v[k]=d.querySelector('input').checked?'1':'';
  else if(ty==='f'){const i=d.querySelector('input[type=file]');v[k]=i?(i.dataset.bid||i.dataset.fn||''):''}
  else if(ty==='fm'){try{v[k]=JSON.parse(decodeURIComponent(d.querySelector('.fm-list').dataset.files||'')||'[]')}catch(e){v[k]=[]}}
  else if(ty==='tr')v[k]=readTR(d);
   else if(ty==='rl'){const raw=d.querySelector('input').value;v[k]=parseMoney(raw)||raw.trim()}
  else if(d.querySelector('[data-city-text]')){const input=d.querySelector('[data-city-text]');v[k]=input.hidden?d.querySelector('select').value:input.value.trim()}
   else v[k]=(d.querySelector('input,textarea,select')||{}).value||''});
 return v}
function showIf(box){box.querySelectorAll('[data-sh]').forEach(d=>{const [k,val]=d.dataset.sh.split('=');const c=box.querySelector('.fld[data-fk="'+k+'"]');let cur='';if(c){const x=c.querySelector('input:checked')||c.querySelector('select');cur=x?x.value:''}d.hidden=cur!==val})}
function fieldLab(d){const t=((d.querySelector('label')||{}).textContent||d.dataset.fk||'').replace(/\s*\*+\s*$/,'').replace(/\s+/g,' ').trim();return t||d.dataset.fk||'فیلد'}
function check(box,firstPage=false){const v=readF(box);let bad=0;
 box.querySelectorAll('.fld').forEach(d=>{if(firstPage&&Number(d.closest('fieldset')?.dataset.sec)>=5)return;const k=d.dataset.fk,ty=d.dataset.ty,x=v[k];let m='';
  const lab=fieldLab(d);
  if(!d.hidden){const empty=Array.isArray(x)?(ty==='tb'?!x.some(r=>r&&r.some(Boolean)):!x.length):!String(x||'').trim();
   if(ty==='tr'&&d.querySelector('input[data-time]:valid')&&[...d.querySelectorAll('input[data-time]')].some(i=>i.value)&&!x)m='«'+lab+'»: هر دو ساعت لازم است';
    else if(d.dataset.req&&empty)m='«'+lab+'» لازم است';
   else if(x&&ty==='m'&&!/^09\d{9}$/.test(en(x)))m='«'+lab+'»: شماره همراه ۱۱ رقمی با ۰۹';
   else if(x&&ty==='nid'&&!/^\d{10}$/.test(en(x)))m='«'+lab+'»: کد ملی ۱۰ رقمی';
   else if(x&&ty==='e'&&!/^\S+@\S+\.\S+$/.test(x))m='«'+lab+'»: ایمیل معتبر نیست';
   else if(x&&ty==='e'&&d.closest('[data-f=regf]')&&!/\.ac\.ir$/i.test(x))m='«'+lab+'»: ایمیل باید از دامنه دانشگاه (ac.ir) باشد';
   else if(x&&ty==='pw'&&k==='etebar_secret'&&x.length<12)m='رمز ارسال باید حداقل ۱۲ نویسه باشد';
    else if(x&&ty==='pw'&&k!=='etebar_pw'&&x.length<6)m='«'+lab+'»: حداقل ۶ نویسه';
   else if(x&&ty==='rl'&&!parseMoney(x))m='«'+lab+'»: فقط رقم';
    else if(ty==='ta'&&d.querySelector('[data-words]')&&wordCount(x)>+d.querySelector('[data-words]').dataset.words)m='«'+lab+'»: حداکثر '+fa(d.querySelector('[data-words]').dataset.words)+' کلمه';
    else if(ty==='tb'){
     const table=d.querySelector('table');
     const needed=table.dataset.requiredCells.split(',').filter(Boolean).map(Number);
     const badRow=x.findIndex(row=>row?.some(Boolean)&&needed.some(i=>!row[i]||(colMeta(table.rows[0].cells[i+1].dataset.spec).type==='f'&&!blobOf(row[i]))));
     if(badRow>=0)m='«'+lab+'»: ردیف '+fa(badRow+1)+' را کامل کنید';
     else if(x.some(row=>row?.some((v,i)=>v&&colMeta(table.rows[0].cells[i+1].dataset.spec).type==='rl'&&!parseMoney(v))))m='«'+lab+'»: مبلغ باید عدد باشد';
    }
   else if(x&&ty==='tr'&&(!parseTR(x).th||x.slice(0,5)>=x.slice(6)))m='«'+lab+'»: بازه ساعت را کامل کنید'}
  const er=d.querySelector('.er');if(er)er.textContent=m;d.classList.toggle('bad',!!m);if(m)bad++});
 if(bad){const f=box.querySelector('.bad');if(f){if(box.closest('.s2pages'))s2Page(Number(f.closest('fieldset')?.dataset.sec)>=5);f.scrollIntoView({block:'center',behavior:'smooth'});const c=f.querySelector('input:not([type=hidden]):not([type=file]),textarea,select');if(c)try{c.focus({preventScroll:true})}catch(e){try{c.focus()}catch(x){}}}toast(fa(bad)+' مورد نیاز به اصلاح دارد')}
 return bad?null:v}
function bindCities(box){
 if(!box||typeof DEP_OPTS==='undefined')return;
 for(const [key,provinceKey] of Object.entries(DEP_OPTS)){
  const fld=box.querySelector('.fld[data-fk="'+key+'"]'),city=fld?.querySelector('select');
  const province=box.querySelector('.fld[data-fk="'+provinceKey+'"] select');
  if(!city||!province)continue;
  const list=Object.hasOwn(IR_CITY,province.value)?IR_CITY[province.value]:null;
  const old=fld.dataset.province;
  if(!fld.querySelector('[data-city-text]'))city.insertAdjacentHTML('afterend','<input data-city-text aria-label="نام شهر" type="text" placeholder="نام شهر را وارد کنید">');
  const input=fld.querySelector('[data-city-text]');
  const manualOnly=!!province.value&&!list?.length;
  if(old!==province.value){
   const initial=old===undefined?(city.value||city.dataset.cityValue||''):'';
   const options=list||CITIES_ALL.split('|');
   city.innerHTML='<option value="">انتخاب کنید</option>'+options.map(x=>'<option>'+esc(x)+'</option>').join('')+
    (province.value&&!manualOnly?'<option value="@manual">سایر — ورود دستی</option>':'');
   const manual=manualOnly||(initial&&!options.includes(initial)&&!!province.value);
   city.value=manual&&!manualOnly?'@manual':initial;
   input.value=manual?initial:'';
   fld.dataset.province=province.value;
   if(!initial)delete fld.dataset.done;
  }
  city.hidden=manualOnly;
  input.hidden=!manualOnly&&city.value!=='@manual';
  input.readOnly=city.disabled;
 }
}
function sample(box){showIf(box);sample1(box);bindCities(box);showIf(box);sample1(box)}
function sample1(box){box.querySelectorAll('.fld').forEach(d=>{if(d.hidden||d.dataset.done||d.classList.contains('ro'))return;d.dataset.done=1;const ty=d.dataset.ty;
 if(ty==='tb'){d.querySelectorAll('tr').forEach(tr=>{if(tr.rowIndex!==1)return;tr.querySelectorAll('input,select,textarea').forEach(i=>{if(i.type==='file'){const b=putBlob('نمونه.pdf',DEMO_URL);i.dataset.fn='نمونه.pdf';i.dataset.bid=b;const em=i.parentNode.querySelector('em');if(em)em.textContent='نمونه.pdf'}else if(i.type==='checkbox'){i.checked=true}else if(i.tagName==='SELECT'){if(!i.value&&i.options.length>1)i.selectedIndex=1}else if(i.dataset.cal){if(!i.value)i.value=fa('1405')+'/'+fa('09')+'/'+fa('01')}else if(i.getAttribute('inputmode')==='numeric'){if(!i.value)i.value='1'}else if(!i.value)i.value='نمونه'})})}
 else if(ty==='r'||ty==='y'){const i=d.querySelector('input');if(i)i.checked=true}
 else if(ty==='c'||ty==='nda'){const i=d.querySelector('input');if(i)i.checked=true}
 else if(ty==='f'){const i=d.querySelector('input');const b=putBlob('نمونه.pdf',DEMO_URL);i.dataset.fn='نمونه.pdf';i.dataset.bid=b;d.querySelector('em').textContent='نمونه.pdf'}
 else if(ty==='fm'){const ul=d.querySelector('.fm-list');const b=putBlob('نمونه.pdf',DEMO_URL);ul.dataset.files=encodeURIComponent(JSON.stringify([b]));ul.innerHTML='<li><span><b>نمونه.pdf</b></span><button type="button" class="fm-x" data-a="fmrm" data-i="0">×</button></li>'}
 else if(ty==='s'){const manual=d.querySelector('[data-city-text]:not([hidden])');if(manual){if(!manual.value)manual.value='نمونه';return}const s=d.querySelector('select');if(!s||s.options.length<2){delete d.dataset.done;return}if(s.selectedIndex<1)s.selectedIndex=1}
 else if(ty==='d'){const i=d.querySelector('input');if(i&&!i.value)i.value=fa('1405')+'/'+fa('09')+'/'+fa('01')}
 else if(ty==='rl'){const i=d.querySelector('input');if(i&&!i.value)i.value=fmtMoney('1000000')}
 else if(ty==='tr'){d.querySelectorAll('input[data-time]').forEach((i,n)=>{i.value=n?'11:00':'10:00'})}
 else{const i=d.querySelector('input,textarea');if(!i||i.value)return;i.value={m:'09120000000',nid:'0012345678',e:/ac/.test(i.placeholder||'')?'test@ut.ac.ir':'test@co.ir',n:'1000000',pw:d.dataset.fk==='etebar_secret'?'test-only-secret-1405':'demo1234',ta:'متن نمونه برای نمایش روند.'}[ty]||'نمونه'}});showIf(box)}
document.addEventListener('change',async e=>{const t=e.target;
 if(t.id==='staff-edit-role'){$('#staff-edit-unit').hidden=t.value!=='unit';return}
 if(t.matches('[data-import-executors]')){
  const file=t.files?.[0],table=t.closest('.fld')?.querySelector('table');
  if(!file||!table)return;
  try{
   const imported=(await workbookRows(file)).filter(row=>row.some(v=>String(v||'').trim()));
   if(!table.isConnected)return;
   if(/نام\s*مجری|executor/i.test(imported[0]?.[0]||''))imported.shift();
   if(!imported.length)return toast('ردیف قابل ورود پیدا نشد');
   const blank=[...table.rows].slice(1).filter(row=>[...row.querySelectorAll('input,select,textarea')].every(i=>!i.value));
   imported.forEach((v,n)=>{
    const row=blank[n];
    if(row)[...row.querySelectorAll('input,select,textarea')].forEach((input,i)=>{input.value=v[i]??''});
    else addTableRow(table,v);
   });
   autosave();toast('اطلاعات مجریان وارد شد');
  }catch{toast('خواندن فایل Excel یا CSV ممکن نبود')}
  return;
 }
 if(R4&&t.type==='file'){await r4PickFile(t);return}
 if(t.type==='file'&&!t.multiple){const f=t.files&&t.files[0];if(f){const owner=currentCase()?.id;const r=new FileReader();r.onload=()=>{if(!t.isConnected||(owner&&currentCase()?.id!==owner))return;const bid=putBlob(f.name,r.result);t.dataset.fn=f.name;t.dataset.bid=bid;const em=t.parentNode.querySelector('em');if(em)em.textContent=f.name;if(t.id==='call-workbook'){const c=currentCase();if(c&&c.uid===ME&&c.cur==='c5')c.callWorkbook=bid}save()};r.readAsDataURL(f)}else{t.dataset.fn='';t.dataset.bid=''}}
 if(t.type==='file'&&t.multiple){
  const ul=t.closest('.fm')?.querySelector('.fm-list'),files=[...t.files];
  if(!ul||!files.length)return;
  try{
   const uploads=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve({name:file.name,url:String(reader.result)});
    reader.onerror=reject;reader.readAsDataURL(file);
   })));
   if(!ul.isConnected)return;
   const arr=JSON.parse(decodeURIComponent(ul.dataset.files||'')||'[]');
   arr.push(...uploads.map(file=>putBlob(file.name,file.url)));
   ul.dataset.files=encodeURIComponent(JSON.stringify(arr));
   ul.innerHTML=multiFileItems(arr,false);
   t.value='';save();autosave();
  }catch{toast('خواندن پرونده‌های پیوست ممکن نبود')}
 }
 const b=t.closest('.frm');if(b){bindCities(b);showIf(b)}});
document.addEventListener('input',e=>{if(e.target.id==='snm'&&invMandatory(e.target.value)){const c=$('#sinv');if(c)c.checked=true}if(e.target.classList&&e.target.classList.contains('money')){if(/[^\d/,٬]/.test(en(e.target.value)))return;const v=fmtMoney(e.target.value);if(e.target.value!==v)e.target.value=v}});

const SVt=c=>SV[c.svc];
function stepOf(c){if(!c||!SV[c.svc])return null;const legacy={call:{c15:'c15b'},need:{n11b:'n12',n17b:'xok'},tax:{t1:'t2'}};const mapped=legacy[c.svc]?.[c.cur];if(mapped)c.cur=mapped;const st=SV[c.svc].st;let s=st.find(x=>x.id===c.cur);if(!s){const back=(c.vis||[]).slice().reverse().find(i=>st.some(x=>x.id===i));c.cur=back||st[0].id;s=st.find(x=>x.id===c.cur)}return s}
function caseNew(uid,svc,x){const c=Object.assign({id:id('c'),uid,svc,cur:SV[svc].st[0].id,vis:[SV[svc].st[0].id],log:[],d:{},meet:{},xs:{},team:[],thread:{},at:now()},x||{});DB.cases.push(c);notifyNext(c);save();return c}
function nextOf(c,s){if(!s)return null;if(c.svc==='tax'&&s.id==='t13'&&c.etebarCipher)return 't12';if(s.next)return s.next;const a=SVt(c).st,i=a.indexOf(s);return a[i+1]&&a[i+1].id}
function publishPlan(c){const u=DB.users.find(x=>x.id===c.uid),d=c.d.p1||{};if(DB.plans.some(p=>p.cid===c.id))return;DB.plans.push({id:id('p'),cid:c.id,uid:c.uid,co:u&&u.name,t:d.title||'طرح',d})}
function adv(c,to,who,txt,extra){const s=stepOf(c);to=to||nextOf(c,s);if(!to){toast('گام بعدی تعریف نشده');return}c.log.push(Object.assign({s:s.id,st:s.t,who,txt:txt||'',at:now()},extra||{}));c.cur=to;c.vis.push(to);const n=stepOf(c);
 if(c.svc==='call'&&['c11r','xrej'].includes(to)&&!c.log.some(l=>l.notice==='call-rejection')){
  c.log.push({s:s.id,st:s.t,who:novacoName(),txt:CALL_REJECTION,at:now(),notice:'call-rejection'});
 }
 if(c.svc==='fb'&&s.id==='m3a')c.form3SubmittedBy=ME;
 if(n&&n.k==='end'&&c.svc==='plans'&&to==='xok')publishPlan(c);notifyNext(c,txt,s);save()}
function fdt(t){t=String(t==null?'':t);if(!/^\d{4}-\d\d-\d\dT/.test(t))return t;const d=new Date(t);if(isNaN(d))return t;try{return d.toLocaleString('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'})}catch(e){return t}}
function caseTitle(c){const x=SVt(c).t;if(c.call){const cl=DB.calls.find(k=>k.id===c.call);return x+' — '+(cl?cl.title:'')}if(c.plan){const p=DB.plans.find(k=>k.id===c.plan);return x+' — '+(p?p.t:'')}let extra='';for(const k of Object.keys(c.d||{})){const f=c.d[k];if(f&&(f.title||f.prod_name||f.nd1_0)){extra=f.title||f.prod_name||f.nd1_0;break}}return x+(extra?' — '+extra:'')}
const userForm=c=>Object.keys(c.d||{}).some(k=>{const s=SVt(c).st.find(x=>x.id===k);return s&&s.a==='u'&&s.k==='form'});
function invGate(){return {ok:true}}
const ACT={u:'شما',n:'نواکو',x:'تیم متخصصین','-':''};
function meetTxt(m){if(!m)return '';return '📅 '+esc(m.d)+'، ساعت '+esc(fa(String(m.tm||'').replace(/^(\d\d:\d\d)-(\d\d:\d\d)$/,'$1 تا $2')))+(m.pl?'، '+esc(m.pl):'')+(m.note?' — '+esc(m.note):'')}
function summ(fid,v){if(!FORMS[fid]||!v)return '';let i=0,o=[];for(const f of fields(fid)){const k=fkey(fid,i++,f),x=v[k];if(x==null||x===''||(Array.isArray(x)&&!x.length)||f[1]==='nda'||f[1]==='pw')continue;let show;if(f[1]==='f'|| (typeof x==='string'&&DB.blobs&&DB.blobs[x]))show=fileA(x);else if(f[1]==='fm')show=(x||[]).map(fileA).join(' ');else if(Array.isArray(x))show=esc(x.filter(r=>r&&r.some&&r.some(Boolean)).map(r=>r.map(c=>blobOf(c)?blobOf(c).n:c).filter(Boolean).join('، ')).join(' | '));else show=esc(x);o.push(esc(f[0])+' : '+show)}return o.join('، ')}
function tlItem(c,s,st,admin){const logs=(c.log||[]).filter(l=>l.s===s.id);const hid=!admin&&s.noview&&c.d[s.id];const showRes=!hid&&s.a==='n'&&c.d[s.id]&&s.f&&(admin||!isStaffStep(s));
 return '<li class="'+st+'"><div class="th"><b>'+esc(s.t)+'</b>'+(s.a!=='-'?'<span class="who '+s.a+'">'+esc(stepActors(c,s))+'</span>':'')+'</div>'+(c.meet&&c.meet[s.id]?'<div class="mt">'+meetTxt(c.meet[s.id])+'</div>':'')+(showRes?'<div class="res">'+summ(s.f,c.d[s.id])+'</div>':'')+(hid?'<div class="res"><small>پرسشنامه ثبت شد و فقط برای کارشناسان نواکو قابل مشاهده است.</small></div>':'')+logs.map(l=>'<div class="lg"><time>'+esc(fdt(l.at))+'</time><span>'+esc(l.who)+(l.txt?' : '+esc(l.txt):'')+(l.file?'، '+fileA(l.file):'')+'</span></div>').join('')+'</li>'}
function timeline(c,admin){const cur=c.cur;const done=[],live=[],later=[];
 for(const s of SVt(c).st){if(s.k==='end'&&s.id!==cur)continue;
  if(!admin&&isStaffStep(s)&&(s.priv||!['kbp','tax','fb'].includes(c.svc)||!(c.log||[]).some(l=>l.s===s.id&&(l.txt||l.file))))continue;
  const st=s.id===cur?(s.k==='end'?'end':'cur'):(c.vis||[]).includes(s.id)?'done':'';
  const li=tlItem(c,s,st,admin);
  if(st==='done')done.push(li);else if(st==='cur'||st==='end')live.push(li);else later.push(li)}
 let h='';
 if(done.length)h+='<details class="tl-done"'+(admin?' open':'')+'><summary>مراحل انجام‌شده ('+fa(done.length)+')</summary><ol class="tl">'+done.join('')+'</ol></details>';
 h+='<ol class="tl tl-live">'+live.join('')+(later[0]||'')+'</ol>';
 if(later.length>1)h+='<details class="tl-later"><summary>مراحل بعدی ('+fa(later.length-1)+')</summary><ol class="tl">'+later.slice(1).join('')+'</ol></details>';
 return h}
function nextHint(c,done){const s=done||stepOf(c);if(s&&s.nx)return s.nx;if(!s||s.k==='end')return 'پرونده شما به پایان رسید.';if(s.a==='n')return 'درخواست شما برای بررسی نزد کارشناس نواکو است.';if(s.a==='u')return 'گام بعدی با شماست: '+s.t;if(s.a==='x')return 'در انتظار اقدام تیم متخصصین است.';return 'گام بعدی: '+s.t}
function confirmSave(extra){toast('ذخیره شد. '+(extra||'اطلاعات شما ثبت شد.'))}

function needProfile(u){return u.role==='fac'?'pfac':'pcom'}
function whoMini(name){return name?'<b class="who-mini">'+esc(name)+'</b>':''}

const TERMS_VERSION = 'r3-demo-1';
const REG_TERMS=["اینجانب به نمایندگی از شرکت ثبت‌نام‌کننده، با مطالعه و آگاهی از شرایط استفاده از پلتفرم نوآوری اهداف، موارد زیر را پذیرفته و متعهد به رعایت آن‌ها می‌شوم:\n1) کلیه اطلاعات و داده‌هایی که از سوی شرکت اینجانب در پلتفرم ثبت یا بارگذاری می‌شوند، نزد متولی پلتفرم محرمانه تلقی خواهند شد. همچنین، متعهد می‌شوم اطلاعات، اسناد و جزئیات مربوط به پروژه‌ها و سایر شرکت‌هایی را که از طریق این پلتفرم به آن‌ها دسترسی پیدا می‌کنم، محرمانه نگه داشته و از هرگونه افشاء، انتشار یا انتقال آن‌ها به اشخاص غیرمجاز خودداری نمایم.\n2) متعهد می‌شوم کلیه اطلاعات، اسناد و داده‌هایی را که از سوی شرکت در پلتفرم ثبت یا بارگذاری می‌شوند، به‌صورت صحیح، معتبر و به‌روز ارائه نموده و در صورت هرگونه تغییر، نسبت به اصلاح و به‌روزرسانی آن‌ها اقدام نمایم.\n3) متعهد می‌شوم مهلت‌های زمانی (Deadline) تعیین‌شده برای انجام فعالیت‌ها، ارائه اطلاعات، پاسخگویی و پیگیری اقدامات مختلف در پلتفرم را رعایت نمایم. مسئولیت هرگونه تأخیر یا عدم انجام اقدامات در مهلت مقرر و پیامدهای ناشی از آن بر عهده شرکت خواهد بود.\n4) تأیید می‌نمایم فرد معرفی‌شده به‌عنوان رابط شرکت در پلتفرم، فردی در دسترس و پاسخگو بوده و به اطلاعات، اسناد و داده‌های کلیدی موردنیاز برای انجام فعالیت‌ها و پیگیری درخواست‌های مرتبط با پلتفرم دسترسی کافی داشته باشد. همچنین، متعهد می‌شوم در صورت تغییر فرد رابط، اطلاعات وی را در اسرع وقت در پلتفرم به‌روزرسانی نمایم.\n5) ارزیابی عملکرد، رتبه‌بندی و اولویت‌بندی سرمایه‌گذاری (ویژه شرکت‌های تابعه گروه سرمایه‌گذاری اهداف)\nآگاه هستم که کلیه فعالیت‌ها، اقدامات، درخواست‌های ثبت‌شده، فرم‌های تکمیل‌شده، میزان مشارکت و نحوه پاسخگویی شرکت در پلتفرم، به‌صورت مستمر پایش و ارزیابی شده و نتایج آن در قالب گزارش‌های ماهانه و دوره‌ای به اطلاع مدیران عامل، مدیران تحقیق و توسعه شرکت‌ها و مدیران ذی‌ربط گروه سرمایه‌گذاری اهداف خواهد رسید.\nهمچنین، آگاه هستم که مشارکت فعال، تکمیل صحیح و به‌موقع فرم‌ها، پیگیری مؤثر درخواست‌ها و انجام تعهدات تعیین‌شده، موجب افزایش امتیاز و ارتقای جایگاه شرکت در نظام رتبه‌بندی تحقیق، توسعه و نوآوری گروه سرمایه‌گذاری اهداف خواهد شد.\nامتیازات و جایگاه شرکت در این نظام رتبه‌بندی، از جمله مبانی تعیین اولویت شرکت‌ها و پروژه‌های پیشنهادی آن‌ها برای سرمایه‌گذاری، تخصیص منابع، تأمین مالی و بهره‌مندی از ظرفیت‌ها و حمایت‌های فناورانه گروه خواهد بود. همچنین، نتایج حاصل از این ارزیابی به‌عنوان گزارش عملکرد شرکت و یکی از شاخص‌های ارزیابی عملکرد مدیران عامل شرکت‌های تابعه در حوزه تحقیق، توسعه و نوآوری مورد استفاده قرار خواهد گرفت.\n6) متعهد می‌شوم از پلتفرم صرفاً در چارچوب اهداف و کارکردهای تعریف‌شده آن استفاده نموده و از هرگونه استفاده غیرمجاز، مخرب یا مغایر با منافع و حقوق سایر شرکت‌ها خودداری نمایم.\n7) رعایت فرآیند به‌همرسانی فناورانه و عدم دور زدن متولی پلتفرم (Non-Circumvention):\nمتعهد می‌شوم در تمامی مواردی که شناسایی، معرفی، ایجاد ارتباط یا فراهم‌سازی فرصت همکاری با شرکت‌های دانش‌بنیان، فناور، استارتاپ‌ها، مراکز علمی و پژوهشی، سرمایه‌گذاران و سایر فعالان اکوسیستم نوآوری، از طریق پلتفرم یا با تسهیل‌گری شرکت نواکو صورت می‌پذیرد، فرآیندهای تعیین‌شده برای همرسانی فناورانه را رعایت نمایم.\nبر این اساس، متعهد می‌شوم از هرگونه اقدام مستقیم یا غیرمستقیم، از طریق شرکت‌های وابسته، نمایندگان یا اشخاص ثالث، به‌منظور حذف نقش متولی پلتفرم یا دور زدن فرآیند همرسانی، از جمله انجام مذاکرات، انعقاد تفاهم‌نامه یا قرارداد، خرید محصولات و خدمات فناورانه، انتقال فناوری، اجرای پروژه‌های مشترک و سرمایه‌گذاری در فرصت‌های معرفی‌شده، بدون اطلاع و هماهنگی قبلی شرکت نواکو خودداری نمایم.\nهمچنین، متعهد می‌شوم روند مذاکرات، توافقات و نتایج همکاری‌های ناشی از همرسانی را در پلتفرم ثبت نموده و حقوق مادی و معنوی و تعهدات قراردادی متولی پلتفرم را حسب مورد و مطابق توافقات مربوطه رعایت نمایم.\nدر صورت وجود سابقه همکاری مستقل و مستند با طرف معرفی‌شده در خصوص همان موضوع، شرکت موظف است مراتب را به همراه مستندات مربوطه به متولی پلتفرم اعلام نماید.\n\n\nبا تأیید این موارد، پذیرش خود را نسبت به کلیه قوانین و مقررات فوق اعلام نموده و متعهد به رعایت آن‌ها در فرآیند ثبت‌نام و استفاده از پلتفرم می‌باشم.", "اینجانب با مطالعه و آگاهی از شرایط استفاده از پلتفرم نوآوری اهداف، موارد زیر را پذیرفته و متعهد به رعایت آن‌ها می‌شوم:\n1) کلیه اطلاعات و داده‌هایی که از سوی اینجانب در پلتفرم ثبت یا بارگذاری می‌شوند، نزد متولی پلتفرم محرمانه تلقی خواهند شد. همچنین، متعهد می‌شوم اطلاعات، اسناد و جزئیات مربوط به پروژه‌ها و سایر شرکت‌هایی را که از طریق این پلتفرم به آن‌ها دسترسی پیدا می‌کنم، محرمانه نگه داشته و از هرگونه افشاء، انتشار یا انتقال آن‌ها به اشخاص غیرمجاز خودداری نمایم.\n2) متعهد می‌شوم کلیه اطلاعاتی که در پلتفرم ثبت یا بارگذاری می‌شوند، به‌صورت صحیح، معتبر و به‌روز ارائه نموده و در صورت هرگونه تغییر، نسبت به اصلاح و به‌روزرسانی آن‌ها اقدام نمایم.\n3) متعهد می‌شوم مهلت‌های زمانی (Deadline) تعیین‌شده برای انجام فعالیت‌ها، ارائه اطلاعات، پاسخگویی و پیگیری اقدامات مختلف در پلتفرم را رعایت نمایم. مسئولیت هرگونه تأخیر یا عدم انجام اقدامات در مهلت مقرر و پیامدهای ناشی از آن بر عهده اینجانب خواهد بود.\n4) متعهد می‌شوم از پلتفرم صرفاً در چارچوب اهداف و کارکردهای تعریف‌شده آن استفاده نموده و از هرگونه استفاده غیرمجاز، مخرب یا مغایر با منافع و حقوق سایر شرکت‌ها خودداری نمایم.\n6) رعایت فرآیند به‌همرسانی فناورانه و عدم دور زدن متولی پلتفرم (Non-Circumvention):\nمتعهد می‌شوم در تمامی مواردی که شناسایی، معرفی، ایجاد ارتباط یا فراهم‌سازی فرصت همکاری با شرکت‌های دانش‌بنیان، فناور، استارتاپ‌ها، مراکز علمی و پژوهشی، سرمایه‌گذاران و سایر فعالان اکوسیستم نوآوری، از طریق پلتفرم یا با تسهیل‌گری شرکت نواکو صورت می‌پذیرد، فرآیندهای تعیین‌شده برای همرسانی فناورانه را رعایت نمایم.\nبر این اساس، متعهد می‌شوم از هرگونه اقدام مستقیم یا غیرمستقیم، از طریق شرکت‌های وابسته، نمایندگان یا اشخاص ثالث، به‌منظور حذف نقش متولی پلتفرم یا دور زدن فرآیند همرسانی، از جمله انجام مذاکرات، انعقاد تفاهم‌نامه یا قرارداد، خرید محصولات و خدمات فناورانه، انتقال فناوری، اجرای پروژه‌های مشترک و سرمایه‌گذاری در فرصت‌های معرفی‌شده، بدون اطلاع و هماهنگی قبلی شرکت نواکو خودداری نمایم.\nهمچنین، متعهد می‌شوم روند مذاکرات، توافقات و نتایج همکاری‌های ناشی از همرسانی را در پلتفرم ثبت نموده و حقوق مادی و معنوی و تعهدات قراردادی متولی پلتفرم را حسب مورد و مطابق توافقات مربوطه رعایت نمایم.\n\nبا تأیید این موارد، پذیرش خود را نسبت به کلیه قوانین و مقررات فوق اعلام نموده و متعهد به رعایت آن‌ها در فرآیند ثبت‌نام و استفاده از پلتفرم می‌باشم."];
const TERMS_TEXT = 'اطلاعات ثبت‌شده باید صحیح و به‌روز باشد. مسئولیت استفاده از حساب کاربری با صاحب حساب است. محرمانگی: تمام اطلاعاتی که در پلتفرم مشاهده می‌کنید، از جمله فراخوان‌ها، نیازها، پروژه‌ها، پیشنهادها، پرونده‌ها و پیوست‌ها، محرمانه است. بدون مجوز کتبی، این اطلاعات را منتشر نکنید و در اختیار اشخاص دیگر قرار ندهید.';
function termsPanel() {
 return '<div class="card terms-panel"><button type="button" class="gh" data-a="termsopen">مطالعه قوانین و مقررات</button>'+
  '<label class="opt"><input id="terms-accept" type="checkbox" required'+(S.termsSeen?'':' disabled')+
  (S.termsChecked?' checked':'')+'> قوانین و مقررات را می‌پذیرم</label>'+
  '<dialog id="terms-dialog" aria-labelledby="terms-title"><h2 id="terms-title" tabindex="-1">قوانین و مقررات</h2><p>'+
  (S.v==='reg'?esc(REG_TERMS[S.role==='fac'?1:0]).split('\n').join('</p><p>'):TERMS_TEXT)+'</p><button class="cta" data-a="termsread">متن را خواندم</button></dialog></div>';
}
const termsAccepted = () => S.termsSeen && $('#terms-accept')?.checked;
const termsReceipt = () => ({version:S.v==='reg'?(S.role==='fac'?'v4-fac':'v4-company'):TERMS_VERSION, acceptedAt:new Date().toISOString()});
function V_terms() {
 return '<section class="box"><h2>فعال‌سازی حساب متخصص</h2>'+termsPanel()+
  '<button class="cta" data-a="termsactivate">فعال‌سازی</button></section>';
}

const account = () => U() || EX() || ST();
const isSupport = () => ST()?.kind === 'support';
const canRank = () => U()?.role === 'sub' || ME === 'admin' || ['ceo','sup'].includes(ST()?.kind);
function defaultRoute() {
 if (ME === 'admin') return 'admin';
 if (isSupport()) return 'support';
 if (ST()) return ST().kind === 'sup' ? 'sup' : 'admin';
 if (EX()) return EX().termsPending ? 'terms' : 'exp';
 return U() ? 'dash' : 'home';
}
function inboxItems() {return Object.hasOwn(DB.inbox, ME) ? DB.inbox[ME] : []}
// R4: the header item for the page on screen is the only one that looks selected.
function navOn(v){return S.v===v?' on" aria-current="page':''}
function platformHeader() {
 if (EX()?.termsPending) return '';
 if (!ME) return '<button class="nl sup-btn'+navOn('support')+'" data-a="support" aria-label="تماس با پشتیبانی نواکو">'+ic('headset',20)+'<span>پشتیبانی</span></button>';
 const count = inboxItems().filter(m => !m.read).length;
 return '<button class="nl'+navOn('inbox')+'" data-a="inbox" aria-label="صندوق پیام">'+ic('bell',20)+'<span class="lb">صندوق پیام</span>'+
  (count ? ' <span class="platform-badge">'+fa(count)+'</span>' : '')+'</button>'+
  (isSupport() ? '' : '<button class="nl sup-btn'+navOn('support')+'" data-a="support">'+ic('headset',20)+'<span>تماس با پشتیبانی نواکو</span></button>')+
  '<details class="account-menu"><summary><span class="av" aria-hidden="true">'+esc(([...(account()?.name||'ن')][0]||'ن'))+'</span><span class="nm">'+esc(account()?.name || 'حساب نواکو')+'</span>'+ic('caret-down',16)+'</summary><div>'+
  '<button class="nl" data-a="account">'+ic('user-circle',20)+'<span>پروفایل</span></button>'+
  (account() ? '<button class="nl" data-a="accountedit">'+ic('pencil',20)+'<span>ویرایش اطلاعات</span></button><button class="nl" data-a="password">'+ic('gear-six',20)+'<span>تغییر رمز عبور</span></button>' : ME==='admin' ? '<button class="nl" data-a="password">'+ic('gear-six',20)+'<span>تغییر رمز عبور</span></button>' : '')+
  (isSupport()?'':'<button class="nl" data-a="requests">'+ic('list-checks',20)+'<span>سوابق درخواست‌ها</span></button>')+
  '<button class="nl" data-a="inbox">'+ic('bell',20)+'<span>صندوق پیام</span></button>'+
  (canRank()?'<button class="nl" data-a="rank">'+ic('certificate',20)+'<span>رتبه‌بندی شرکت‌های تابعه</span></button>':'')+
  soundButton()+'<hr><button class="nl danger" data-a="out">'+ic('sign-out',20)+'<span>خروج از حساب</span></button></div></details>';
}
function V_inbox() {
 const all=inboxItems().slice(),unread=all.filter(n=>!n.read).length;
 const f=S.ibf||'all',ord=S.ibs||'new';
 const list=all.filter(n=>f==='all'||(f==='new'?!n.read:!!n.read)).sort((a,b)=>ord==='old'?(a.created||0)-(b.created||0):(b.created||0)-(a.created||0));
 const tab=(k,t,n)=>'<button class="'+(f===k?'on':'')+'" data-a="ibf" data-f="'+k+'">'+t+' ('+fa(n)+')</button>';
 return '<section class="dash inbox"><div class="ib-h"><h2>صندوق پیام</h2><div class="ib-tools"><button class="gh sm" data-a="ibs" data-o="'+(ord==='old'?'new':'old')+'">'+(ord==='old'?'قدیمی‌ترین ابتدا':'جدیدترین ابتدا')+'</button>'+(unread?'<button class="gh sm" data-a="readall">خواندن همه</button>':'')+'</div></div>'+
  '<nav class="tabs seg" aria-label="فیلتر پیام‌ها">'+tab('new','خوانده‌نشده',unread)+tab('read','خوانده‌شده',all.length-unread)+tab('all','همه',all.length)+'</nav><div class="ib-list">'+
  (list.map(n=>
   '<article class="msgc'+(n.read?'':' unread')+'"><div class="mb"><div class="mt1"><strong>'+esc(n.title)+'</strong>'+(n.read?'':'<span class="nw">جدید</span>')+'</div><p>'+esc(n.text)+'</p><time>'+esc(fdt(n.at))+'</time></div>'+
   '<div class="bar">'+(caseLink(DB.cases.find(c=>c.id===n.caseId))||(n.threadId?'<button class="gh sm" data-a="supportthread" data-i="'+esc(n.threadId)+'">گفت‌وگو</button>':''))+'<button class="gh sm" data-a="readmsg" data-i="'+esc(n.id)+'">'+(n.read?'نخوانده':'خوانده شد')+'</button></div></article>'
  ).join('')||'<p class="muted">'+(f==='new'?'پیام خوانده‌نشده‌ای ندارید.':f==='read'?'پیام خوانده‌شده‌ای ندارید.':'پیامی ندارید.')+'</p>')+'</div></section>';
}
function caseLink(c) {
 if (!c) return '';
 const action = fbParticipant(c,U()?.id) ? 'case' : canSee(c.svc) ? 'acase' :
  (EX() && c.team?.includes(ME)) ? 'expcase' : '';
 return action ? '<button class="gh sm" data-a="'+action+'" data-c="'+esc(c.id)+'">پرونده</button>' : '';
}
function V_requests() {
 const rows = DB.cases.filter(c => SV[c.svc] && (fbParticipant(c,U()?.id) ||
  (EX() && c.team?.includes(ME)) || (ST()?.kind === 'sup' && canSee(c.svc)) ||
  (!!ME && !U() && !EX() && canSee(c.svc))));
 return '<section class="dash"><h2>سوابق درخواست‌ها</h2><div class="list">'+
  (rows.slice().reverse().map(c => {
   const s = stepOf(c);
   const last = [...(c.log || [])].reverse().find(l => !isStaffStep(SVt(c).st.find(x => x.id === l.s)));
   const status = s.k !== 'end' ? 'در جریان' : s.id === 'xrej' ? 'رد شده' : 'پایان‌یافته';
   return '<article class="row"><div><strong>'+esc(caseTitle(c))+'</strong><p>'+
    esc(status+'، '+fdt(c.at)+'، '+pubStepTitle(c))+'</p>'+(last?.st ? '<small>آخرین اقدام: '+esc(last.st)+'</small>' : '')+'</div>'+
    caseLink(c)+'</article>';
  }).join('') || '<p class="muted">درخواستی ثبت نشده است.</p>')+'</div></section>';
}

const RANK_FORMULA = 'هر پروندهٔ ارسال‌شده: ۱۰ امتیاز، هر مرحلهٔ ثبت‌شده (یک بار در هر پرونده): ۱ امتیاز، پایان موفق: ۵ امتیاز.';
function submitted(c) {
 return userForm(c) || !!c.log?.length || stepOf(c)?.id !== SVt(c).st[0].id;
}
function rankedSubs() {
 if(R4)return DB.ranking||[];
 return DB.users.filter(u => u.role === 'sub').map(u => {
  const cases = DB.cases.filter(c => fbParticipant(c,u.id) && SV[c.svc] && submitted(c));
  const score = cases.reduce((total,c) => total + 10 +
   new Set((c.log || []).map(l => l.s).filter(Boolean)).size + (c.cur === 'xok' ? 5 : 0), 0);
  return {u, score};
 }).sort((a,b) => b.score-a.score || a.u.name.localeCompare(b.u.name, 'fa') || a.u.id.localeCompare(b.u.id));
}
function V_rank() {
 return '<section class="dash"><h2>رتبه‌بندی شرکت‌های تابعه</h2><p class="note">'+RANK_FORMULA+
  '</p><ol class="list platform-list">'+(rankedSubs().map(({u,score},i) =>
   '<li class="row"><strong>'+fa(i+1)+'، '+esc(u.name)+'</strong><span>'+fa(score)+' امتیاز</span></li>'
  ).join('') || '<li>شرکت تابعه‌ای ثبت نشده است.</li>')+'</ol></section>';
}
// G16: score and rank SMS to subsidiaries, monthly or quarterly by the Jalali calendar (Novaco's setting).
function scorePeriodKey(date = new Date(), period = smsCfg().period) {
 if (period === 'off') return '';
 const [jy, jm] = g2j(date.getFullYear(), date.getMonth()+1, date.getDate());
 return period === 'quarterly' ? jy+'-Q'+(Math.floor((jm-1)/3)+1) : jy+'-'+String(jm).padStart(2,'0');
}
function scoreSmsText(i, score, total) {
 return 'امتیاز شرکت شما در پلتفرم نواکو '+fa(score)+' است و در رتبه '+fa(i+1)+' از '+fa(total)+' شرکت تابعه قرار دارید.';
}
function logPeriodicScores(date = new Date(), force = false) {
 if(R4)return 0;
 if (!ME) return 0;
 const period = smsCfg().period, periodKey = force ? 'now-'+Date.now() : scorePeriodKey(date, period);
 if (!periodKey) return 0;
 const title = force ? 'گزارش امتیاز و رتبه' : period === 'quarterly' ? 'گزارش فصلی امتیاز و رتبه' : 'گزارش ماهانه امتیاز و رتبه';
 const ranked = rankedSubs();
 let sent = 0;
 ranked.forEach(({u,score},i) => {
  const key = 'score-'+periodKey+'-'+u.id;
  if (DB.sms.some(m => m.id === key)) return;
  inboxFromSms(sendSms(u.id, title, scoreSmsText(i, score, ranked.length), {key}));
  sent++;
 });
 if (sent) save();
 return sent;
}
function V_sms() {
 const cfg = smsCfg();
 const box = (name, on, label) => '<label class="chk"><input type="checkbox" data-sms="'+name+'"'+(on?' checked':'')+'> '+label+'</label>';
 const settings = '<section class="box sms-settings"><h3>تنظیمات پیامک</h3>'+
  '<p class="note">برای کدام رویدادها پیامک فرستاده شود (پیام داخل صندوق پیام همیشه ثبت می‌شود):</p>'+
  '<div class="sms-grid">'+SMS_EVENTS.map(([k,l]) => box('ev:'+k, cfg.events[k], l)).join('')+'</div>'+
  '<p class="note">گیرنده‌ها:</p><div class="sms-grid">'+box('to:ceo', cfg.to.ceo, 'مدیرعامل شرکت')+box('to:rd', cfg.to.rd, 'مدیر تحقیق و توسعه')+'</div>'+
  '<label class="fld"><span>پیامک امتیاز و رتبه برای شرکت‌های تابعه</span><select data-sms="period">'+
  SMS_PERIODS.map(([k,l]) => '<option value="'+k+'"'+(cfg.period===k?' selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
  '<div class="btns"><button class="cta" data-a="smssave">ذخیره تنظیمات</button><button class="gh" data-a="smsscorenow">ارسال گزارش امتیاز همین حالا</button></div>'+
  '<p class="note">نسخه نمایشی: پیامک‌ها فقط در این گزارش ثبت می‌شوند. برای ارسال واقعی، سامانه پیامک باید به سرور وصل شود.</p></section>';
 return '<section class="dash"><h2>گزارش پیامک‌ها</h2>'+settings+
  '<div class="list">'+(DB.sms.slice().reverse().map(m => {
   const recipient = DB.users.find(u => u.id === m.uid) || DB.experts.find(x => x.id === m.uid) ||
    DB.staff.find(s => 's:'+s.id === m.uid);
   return '<article class="row"><div><strong>'+esc(m.title)+'</strong><p>'+esc(m.text)+'</p></div><small>'+
    esc([recipient?.name, ...(m.mobiles || []).map(fa), fdt(m.at)].filter(Boolean).join('، '))+'</small></article>';
  }).join('') || '<p class="muted">گزارشی نیست.</p>')+'</div></section>';
}

// TODO-CLIENT: confirm the public support channels and replace the placeholders.
const SUPPORT_CONTACT = {phone:'در دست تکمیل', email:'در دست تکمیل', bale:'در دست تکمیل', whatsapp:'در دست تکمیل'};
function V_support() {
 const threads = ME ? Object.values(DB.chats).filter(t => isSupport() || t.uid === ME) : [];
 const selected = threads.find(t => t.id === S.thread);
 const topics = [['general','عمومی'], ...(ACCESS[U()?.role] || []).map(k => [k,SV[k].t])];
 const topicLabel = key => SV[key]?.t || 'عمومی';
 const threadRows = threads.map(t => {
  const sender = DB.users.find(u => u.id === t.uid) || DB.experts.find(x => x.id === t.uid) ||
   DB.staff.find(s => 's:'+s.id === t.uid);
  const unread = inboxItems().filter(n => n.threadId === t.id && !n.read).length;
  return '<button class="row" data-a="supportthread" data-i="'+esc(t.id)+'"><span>'+esc(topicLabel(t.topic))+
   (isSupport() ? '، '+esc(sender?.name || (t.uid === 'admin' ? 'نواکو' : t.uid)) : '')+
   '</span>'+(unread ? '<strong>'+fa(unread)+' خوانده‌نشده</strong>' : '')+'</button>';
 }).join('');
 const conversation = selected ? '<div class="chat">'+selected.messages.map(m =>
  '<div class="msg '+(m.support?'n':'u')+'">'+esc(m.text)+'<span class="when">'+
  esc(m.by+'، '+fdt(m.at))+'</span></div>').join('')+'</div>' : '';
 const subject = !selected ? '<label for="support-topic">موضوع</label><select id="support-topic">'+
  topics.map(([key,label]) => '<option value="'+key+'">'+esc(label)+'</option>').join('')+'</select>' : '';
 return '<section class="dash"><h2>تماس با پشتیبانی نواکو</h2><dl class="dsheet">'+
  [['phone','تلفن'],['email','ایمیل'],['bale','پیام‌رسان بله'],['whatsapp','واتس‌اپ']].map(([key,title]) =>
   '<div><dt>'+title+'</dt><dd>'+esc(SUPPORT_CONTACT[key])+'</dd></div>').join('')+'</dl>'+
  '<div class="list">'+threadRows+'</div>'+(!ME ? '<button class="cta" data-a="login">ورود برای ارسال پیام</button>' :
   ((!isSupport() || selected) ? '<section class="card platform-compose"><h3>'+
    (selected ? esc(topicLabel(selected.topic)) : 'پیام جدید')+'</h3>'+conversation+
    '<div class="fld">'+subject+'<label for="support-message">پیام</label><textarea id="support-message" rows="3"></textarea></div>'+
    '<button class="cta" data-a="supportsend">ارسال پیام</button>'+
    (selected && !isSupport() ? ' <button class="gh" data-a="support">گفت‌وگوی جدید</button>' : '')+'</section>' :
    '<p class="note">گفت‌وگویی را از فهرست انتخاب کنید.</p>'))+'</section>';
}
function supportNotice(uid, thread, author, text) {
 if(R4)return;
 notify(uid,'پیام پشتیبانی',author+'، '+text);
 const item = DB.inbox[uid][0];
 item.threadId = thread.id;
}
function V_account() {
 const u = account(), nm = u?.name || 'نواکو';
 const role = u?.role ? ROLES[u.role] : (EX() ? 'متخصص' : ST() ? 'کارکنان نواکو' : 'مدیر نواکو');
 return '<section class="dash prof"><h2>پروفایل</h2><div class="pcard2"><span class="av" aria-hidden="true">'+esc(String(nm).trim().charAt(0)||'ن')+'</span><div class="pi"><strong>'+esc(nm)+'</strong><span class="pr">'+esc(role)+'</span></div>'+
  (u?.user ? '<div class="pu"><small>نام کاربری</small><bdi>'+esc(u.user)+'</bdi></div>' : '')+'</div>'+
  (u ? '<div class="pact"><button class="cta sm" data-a="accountedit">'+(typeof ic==='function'?ic('pencil',18):'')+' ویرایش اطلاعات</button><button class="gh sm" data-a="password">تغییر رمز عبور</button>'+(isSupport()?'':'<button class="gh sm" data-a="requests">سوابق درخواست‌ها</button>')+'</div>' : ME==='admin' ? '<div class="pact"><button class="gh sm" data-a="password">تغییر رمز عبور</button></div>' : '')+
  (U() ? dumpUser(u,true) : '')+'</section>';
}
const accountFields = [
 ['co_name','نام شرکت'],['reg_no','شماره ثبت'],['address','نشانی'],['phone','تلفن شرکت'],
 ['rd_name','نام مدیر تحقیق و توسعه'],['rd_mob','همراه مدیر تحقیق و توسعه'],['rd_mail','ایمیل مدیر تحقیق و توسعه'],
 ['ceo_name','نام مدیرعامل'],['ceo_mob','همراه مدیرعامل'],['liaison_name','نام رابط'],['liaison_role','سمت رابط'],
 ['liaison_mob','همراه رابط'],['liaison_mail','ایمیل رابط']
];
function ceoColumn(key) {
 const label = key==='ceo_mob' ? 'همراه' : 'نام و نام خانوادگی';
 return fields('regs2').find(f=>f[4]==='ceo')[2].c.split('|').findIndex(c=>c.includes(label));
}
function accountValue(u,key) {
 return repoGet(u,key) ?? (key==='name'||key==='co_name' ? u.name : u.s2d?.[key] ?? u.prof?.d?.[key] ??
  u.reg?.[REG_REV[key]||key] ?? (key.startsWith('ceo_') ? u.s2d?.ceo?.[0]?.[ceoColumn(key)] : '') ?? '');
}
function editableFields(u) {
 if (!U()) return [['name','نام و نام خانوادگی']];
 if (u.role === 'fac') return [['name','نام و نام خانوادگی'],['mob','شماره همراه'],['mail','ایمیل دانشگاهی'],['address','نشانی']];
 return accountFields;
}
function V_accountedit() {
 const u = account();
 return '<section class="box"><h2>ویرایش اطلاعات</h2><div class="g">'+
  editableFields(u).map(([key,label]) =>
   '<div class="fld"><label for="edit-'+key+'">'+label+'</label><input id="edit-'+key+'" data-edit="'+key+'" value="'+
   esc(accountValue(u,key))+'"></div>'
  ).join('')+'</div><button class="cta" data-a="accountsave">ذخیره اطلاعات</button></section>';
}
function V_password() {
 return '<section class="box"><h2>تغییر رمز عبور</h2><div class="g">'+
  [['current','رمز فعلی'],['new','رمز جدید'],['confirm','تکرار رمز جدید']].map(([key,label]) =>
   '<div class="fld"><label for="pw-'+key+'">'+label+'</label><input id="pw-'+key+'" type="password" dir="ltr"></div>'
  ).join('')+'</div><button class="cta" data-a="passwordsave">ذخیره رمز</button></section>';
}
function credentialAccount() {
 return ({users:DB.users, experts:DB.experts, staff:DB.staff})[S.kind]?.find(u => u.id === S.u);
}
function V_credentials() {
 const u = credentialAccount();
 if (!u) return '<section class="box"><p>حساب پیدا نشد.</p></section>';
 if(R4)return '<section class="box"><h2>اطلاعات ورود، '+esc(u.name)+'</h2><p>نام کاربری: <bdi>'+esc(u.user)+'</bdi></p><button class="cta" data-a="credentialreset">صدور رمز موقت</button></section>';
 // TEST-ONLY: Password inspection is a local demo request. Production uses password hashes and reset only.
 return '<section class="box"><h2>اطلاعات ورود، '+esc(u.name)+'</h2><p class="note">ویژه نسخه نمایشی</p>'+
  '<dl class="dsheet"><div><dt>نام کاربری</dt><dd><bdi>'+esc(u.user)+'</bdi></dd></div>'+
  '<div><dt>رمز فعلی</dt><dd><bdi>'+esc(u.pw)+'</bdi></dd></div></dl>'+
  '<div class="fld"><label for="reset-password">رمز جدید</label><input id="reset-password" type="password" dir="ltr"></div>'+
  '<button class="cta" data-a="credentialreset">تنظیم رمز جدید</button></section>';
}
function setPassword(u, password) {
 u.pw = password;
 if (u.reg && Object.hasOwn(u.reg,'pw')) u.reg.pw = password;
 if (u.d && Object.hasOwn(u.d,'pw')) u.d.pw = password;
}

// Theme: saved choice, else the system setting. Wrapped in try/catch because storage can be blocked.
try{const mv=(new URLSearchParams(location.search).get('map')||localStorage.getItem('nv-map')||'a').slice(0,1);document.documentElement.dataset.map=/[abc]/.test(mv)?mv:'a';if(new URLSearchParams(location.search).get('map'))localStorage.setItem('nv-map',mv)}catch(e){document.documentElement.dataset.map='a'}
function themeNow(){let t='';try{t=localStorage.getItem('nv-theme')||''}catch(e){}if(t==='dark'||t==='light')return t;try{return matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch(e){return 'light'}}
function applyTheme(t){document.documentElement.dataset.theme=t;const m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',t==='dark'?'#0A0E24':'#FBFCFE')}
applyTheme(themeNow());
function themeBtn(){const d=themeNow()==='dark';return '<button class="nl theme-btn" type="button" data-a="theme" aria-label="'+(d?'حالت روشن':'حالت تاریک')+'" title="'+(d?'حالت روشن':'حالت تاریک')+'">'+ic(d?'sun':'moon',20)+'</button>'}
/* phone menu: burger toggles the panel; a sliding indicator follows hover/focus; closes on outside tap, Escape, any choice */
(function(){
 const q=()=>document.querySelector('header.pub'),close=()=>{const h=q();if(!h)return;h.classList.remove('mm-open');const b=h.querySelector('.burger'),m=h.querySelector('.m-menu');if(b)b.setAttribute('aria-expanded','false');if(m)m.inert=true};
 function ind(el){const m=el&&el.closest('.m-menu');if(!m)return;const i=m.querySelector('.mm-ind');if(!i)return;i.style.setProperty('--y',el.offsetTop+'px');i.style.setProperty('--h',el.offsetHeight+'px');i.classList.add('on')}
 document.addEventListener('click',e=>{const t=e.target.closest('[data-mm]');const h=q();if(!h)return;
  if(t){const o=!h.classList.contains('mm-open');h.classList.toggle('mm-open',o);t.setAttribute('aria-expanded',o);const m=h.querySelector('.m-menu');m.inert=!o;if(o){const a=m.querySelector('.mm-i.on')||m.querySelector('.mm-i');requestAnimationFrame(()=>ind(a))}return}
  if(e.target.closest('.m-menu .mm-i'))setTimeout(close,0);else if(!e.target.closest('.m-menu'))close()},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){const h=q();if(h&&h.classList.contains('mm-open')){close();h.querySelector('.burger').focus()}}});
 ['pointerover','focusin'].forEach(ev=>document.addEventListener(ev,e=>{const i=e.target.closest&&e.target.closest('.m-menu .mm-i');if(i)ind(i)}));
 addEventListener('resize',close);
})();
function header(){return header0().replace('</nav>',themeBtn()+'</nav>')}
function header0(){
 const u=U(), x=EX(), s=ST();
 const extras=platformHeader();
 const flow='<button class="nl'+navOn('flow')+'" data-a="flow">نقشه فرایندها</button>';
 const uniOn=typeof UNI!=='undefined'&&UNI.open;
 const uni='<button class="nl uni-btn'+(uniOn?' on" aria-current="true':'')+'" type="button" data-a="uni" aria-label="جهان نواکو">'+ic('planet',20)+'<span>جهان نواکو</span></button>';
 const logo='<img class="logo" src="'+media('logo')+'" alt="">';
 const bsw=(t)=>'<span class="bsw"><span class="bsw-a">'+logo+t+'</span><span class="bsw-b"><img class="ahd" src="'+media('ahdaf')+'" alt="اهداف"></span></span>';
 const out=extras.includes('account-menu')?'':'<button class="nl out" data-a="out">'+ic('sign-out',18)+'خروج</button>';
 if(!ME){
  const mi=(a,i,t)=>'<button type="button" class="mm-i'+(S.v===a?' on" aria-current="page':'')+'" data-a="'+a+'">'+ic(i,20)+'<span>'+t+'</span></button>';
  const menu='<button type="button" class="nl burger" data-mm="toggle" aria-label="منو" aria-expanded="false" aria-controls="mmenu"><span></span><span></span><span></span></button>';
  const panel='<div class="m-menu" id="mmenu" inert><i class="mm-ind" aria-hidden="true"></i>'+mi('flow','list-checks','نقشه فرایندها')+mi('uni','planet','جهان نواکو')+mi('support','headset','پشتیبانی')+'</div>';
  return '<header class="pub"><b class="brand" data-a="home">'+bsw('نواکو')+'</b><nav>'+uni+flow+extras+''+((S.v==='reg'||S.v==='otp')?'<button class="nl out" data-a="home">انصراف</button>':'<button class="nl login-pill" data-a="login">'+ic('sign-in',18)+'ورود / ثبت‌نام</button>')+menu+'</nav>'+panel+'</header>';
 }
 if(0) return '<header class="pub"><b class="brand" data-a="home">'+bsw('نواکو')+'</b><nav>'+uni+flow+extras+''+((S.v==='reg'||S.v==='otp')?'<button class="nl out" data-a="home">انصراف</button>':'<button class="nl login-pill" data-a="login">'+ic('sign-in',18)+'ورود</button>')+'</nav></header>';
 if(isSupport()) return '<header><b class="brand" data-a="support">'+bsw('نواکو')+' <small>پشتیبان</small></b><nav>'+out+extras+'</nav></header>';
 if(ME==='admin'||s) return '<header><b class="brand" data-a="'+defaultRoute()+'">'+bsw('نواکو')+' <small>'+
  (s?(s.kind==='sup'?'ناظر اهداف':s.kind==='ceo'?'مدیرعامل':'کارشناس'):'پنل کارشناس')+'</small></b><nav>'+flow+out+extras+'</nav>'+whoMini(s?.name)+'</header>';
 if(x) return '<header><b class="brand">'+bsw('نواکو')+' <small>متخصص</small></b><nav><span class="who-me">'+esc(x.name)+'</span>'+
  (x.termsPending?'':flow)+out+extras+'</nav>'+whoMini(x.name)+'</header>';
 const l=lvl(u.pts||0);
 return '<header><b class="brand" data-a="dash">'+bsw('نواکو')+'</b><nav><button class="pts" type="button" data-a="points" aria-label="امتیاز و سطح"><i></i>'+
  fa(u.pts||0)+'، '+l.n+'</button><span class="who-me">'+esc(u.name)+'<small>'+ROLES[u.role]+
  '</small></span>'+out+extras+'</nav>'+whoMini(u.name)+'</header>';
}
function ring(p,a,b){const C=326.7;return '<div class="ring"><svg viewBox="0 0 120 120"><circle class="rb" cx="60" cy="60" r="52"/><circle class="rf" cx="60" cy="60" r="52" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-p/100)).toFixed(1)+'"/></svg><div><b>'+fa(p)+'٪</b><small>'+a+'</small>'+(b?'<em>'+b+'</em>':'')+'</div></div>'}
function V_home(){const R=[['sub','شرکت تابعه اهداف','ورود با کد و رمز اختصاصی نواکو'],['kb','شرکت دانش‌بنیان','فراخوان‌ها، تولید بار اول، اعتبار مالیاتی'],['nkb','شرکت غیر دانش‌بنیان','مسیر دانش‌بنیان شدن و اعتبار مالیاتی'],['fac','عضو هیئت علمی','شرکت در فراخوان‌های پژوهشی']];
 const svcWho=k=>Object.keys(ACCESS).filter(r=>ACCESS[r].includes(k)).map(r=>ROLES[r]);
 const svcSteps=k=>SV[k].st.filter(x=>!isStaffStep(x)&&x.k!=='end'&&x.a!=='-').filter((x,i,a)=>a.findIndex(y=>y.t===x.t)===i);
 const AL={u:['شما','u'],n:['نواکو','n'],x:['متخصصین','x']};
 const svc=SVCS.filter(k=>SV[k]).map(k=>{const st=svcSteps(k),mine=st.filter(x=>x.a==='u').length;return '<details class="r4-svc"><summary>'+mimg(SVC_IMG[k]||'svc-knowledge','','')+'<span class="sm"><b>'+SV[k].t+'</b><span>'+(SV[k].d||'')+'</span></span><i class="chev" aria-hidden="true"></i></summary>'+
  '<div class="sb"><div class="sw"><small>مناسب برای</small>'+svcWho(k).map(r=>'<span class="chip">'+r+'</span>').join('')+'</div>'+
  '<div class="ss"><small>'+(k==='fb'?'مراحل کار — بسته به نقش شما (کارفرما، پیمانکار یا هر دو) فقط بخشی از مسیر برای شما نمایش داده می‌شود':'مراحل کار ('+fa(st.length)+' گام، '+fa(mine)+' گام با شما)')+'</small><ol>'+st.slice(0,k==='fb'?3:8).map(x=>'<li><span class="al '+x.a+'">'+((AL[x.a]||[''])[0])+'</span><span class="tt">'+esc(x.t)+'</span></li>').join('')+(k!=='fb'&&st.length>8?'<li class="more">و '+fa(st.length-8)+' گام دیگر…</li>':'')+'</ol></div>'+
  '<button class="cta sm" data-a="login">ورود و شروع این خدمت</button></div></details>'}).join('');
 return '<section class="land r4-home">'+
  '<div class="r4-hero"><div><p class="eyebrow">پلتفرم نوآوری اهداف</p><h1>نوآوری صنعت، <b>در یک مسیر روشن</b></h1><p class="lead">درخواست خدمات نواکو را ثبت کنید و هر مرحله را همین‌جا دنبال کنید.</p>'+
  '<div class="hero-cta"><button class="hc-main" data-a="login"><span>ورود به پلتفرم</span><i>'+ic('arrow-left',20)+'</i></button><button class="hc-alt" data-a="uni">'+ic('planet',20)+'<span>جهان نواکو</span></button></div></div>'+
  '<figure class="r4-journey" data-pd-box><canvas data-pd data-interval="7500" role="img" aria-label="عکس‌هایی از سراسر ایران که پایینشان به دریایی از نقطه‌های نور می‌رسد"></canvas>'+
  '<figcaption class="pd-cap" aria-live="polite"></figcaption><div class="pd-map r4-glass" data-iran></div>'+
  '<div class="pd-ctl"><button type="button" data-pd="prev" aria-label="عکس قبلی">'+ic('caret-right',18)+'</button><button type="button" data-pd="pause" aria-label="توقف" aria-pressed="false">'+ic('pause',18)+'</button><button type="button" data-pd="next" aria-label="عکس بعدی">'+ic('caret-left',18)+'</button></div></figure></div></div>'+
  '<div><div class="r4-sec-h"><h2>ثبت‌نام بر اساس نقش شما</h2><span>نقش خود را انتخاب کنید</span></div><div class="roles">'+R.map((r,i)=>'<button data-a="pick" data-r="'+r[0]+'">'+mimg(ROLE_IMG[r[0]],'rimg','')+'<span class="num">'+fa('0'+(i+1))+'</span><b>'+r[1]+'</b><span>'+r[2]+'</span><i class="arr" aria-hidden="true">←</i></button>').join('')+'</div></div>'+
  '<div class="r4-band"><canvas data-stars aria-hidden="true"></canvas><div><h2>جهان نواکو: <b>همه‌ی شرکت‌ها و پیوندهایشان</b></h2><p>ساختار گروه سرمایه‌گذاری اهداف را مثل یک کهکشان ببینید: هر ستاره یک شرکت است و خط‌ها، رابطه‌ی مالکیت.</p>'+
  '<div class="stats"><span><b>'+fa(139)+'</b>شرکت در ساختار گروه</span><span><b>'+fa(7)+'</b>سطح مالکیت</span><span><b>'+fa(SVCS.length)+'</b>خدمت نواکو</span></div></div><button class="cta" data-a="uni">'+ic('planet',20)+'دیدن جهان نواکو</button></div>'+
  '<div><div class="r4-sec-h"><h2>خدمات نواکو</h2><span>'+fa(SVCS.length)+' خدمت</span></div><div class="r4-svc-list">'+svc+'</div></div>'+
  '</section>'+homeFooter()}
// R4 footer: quiet brand, plain text links in two groups, the sound switch and the year. No pills.
function homeFooter(){const d=new Date(),jy=g2j(d.getFullYear(),d.getMonth()+1,d.getDate())[0];
 return '<footer class="r4-foot"><div class="ft-in"><div class="ft-brand"><div class="ft-logos"><img loading="lazy" class="nvfull" src="'+media('logofull')+'" alt="نواکو"><i aria-hidden="true"></i><img class="ahd" src="'+media('ahdaf')+'" alt="اهداف"></div><div><b>پلتفرم نوآوری اهداف</b><p>بازوی نوآوری هلدینگ اهداف. از ثبت درخواست تا نتیجه، هر مرحله را همین‌جا دنبال کنید.</p></div></div>'+
  '<nav class="ft-col" aria-label="حساب کاربری"><h3>حساب کاربری</h3><button data-a="login">حساب دارم، ورود</button><button data-a="adminlogin">ورود کارشناس نواکو</button></nav>'+
  '<nav class="ft-col" aria-label="راهنما"><h3>راهنما</h3><button data-a="flow">نقشه فرایندها</button><button data-a="uni">جهان نواکو</button><button data-a="support">پشتیبانی</button></nav></div>'+
  '<div class="ft-base"><span>© '+fa(jy)+' نواکو، هلدینگ اهداف</span>'+soundButton()+'</div></footer>'}

function holdingNames(){const out=[];(function w(n,d){if(d>0&&n[2]!=='g'&&!out.includes(n[0]))out.push(n[0]);(n[3]||[]).forEach(k=>w(k,d+1))})(UNI_TREE,0);return out}
function V_sub(){return '<section class="box"><h2>ورود شرکت تابعه اهداف</h2><p class="note">نام شرکت را انتخاب کنید. کد شرکت یک‌بارمصرف است؛ پس از آن نام کاربری و رمز خودتان را می‌سازید.</p><div class="g"><div class="fld w"><label>جستجوی نام شرکت</label><input id="sq" list="subl" placeholder="مثلاً: پتروشیمی"><datalist id="subl">'+[...new Set([...holdingNames(),...DB.subs.map(s=>s.name)])].map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist></div><div class="fld"><label>کد شرکت</label><input id="sc" dir="ltr"></div><div class="fld"><label>رمز شرکت</label><input id="sp" type="password" dir="ltr"></div></div>'+(TEST_MODE?'<p class="note">نمایشی: کد و رمز شرکت را کارشناس نواکو می‌سازد (مثلاً ۱۰۰۱ / ۱۲۳۴).</p>':'<p class="note">کد و رمز شرکت را کارشناس نواکو در اختیار شما می‌گذارد.</p>')+'<button class="cta" data-a="sublogin">ادامه</button> </section>'}
function V_reg(){const fid=S.role==='fac'?'regf':'regc';const lock=S.lockKeys||[];return '<section class="box"><h2>'+FORMS[fid].t+(S.role&&S.role!=='fac'?' ('+ROLES[S.role]+')':'')+'</h2>'+formHTML(fid,S.vals||{},null,{lockKeys:lock})+termsPanel()+'<div class="bar"><button class="cta" data-a="regsend">ادامه و دریافت کد تأیید</button>'+FILL_BTN+'</div></section>'}
// R1 release: no SMS gateway yet, so the codes are shown in a clearly labelled demo-SMS box instead of a fixed 1234.
const OTP_CODES={};
function otpDemoBox(rows){return '<div class="demo-sms"><p class="note">پیامک و ایمیل نمایشی: تا اتصال سامانه پیامک و ایمیل، کدهای ارسالی اینجا نمایش داده می‌شوند.</p>'+rows.map(r=>'<div>'+r[1]+': <b dir="ltr">'+fa(OTP_CODES[r[0]]||'')+'</b></div>').join('')+'</div>'}
async function sha256Hex(text){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function adminLoginRelease(){
 if(!DB.adminHash){
  const a=prompt('اولین ورود ادمین نواکو: یک رمز با حداقل ۸ نویسه تعیین کنید');if(a===null)return;
  if(a.length<8)return toast('رمز باید حداقل ۸ نویسه باشد');
  const b=prompt('رمز را دوباره وارد کنید');if(b!==a)return toast('دو رمز یکسان نیستند');
  DB.adminHash=await sha256Hex('novaco-admin:'+a);save();setMe('admin');return go('admin');
 }
 const p=prompt('رمز ادمین نواکو');if(p===null)return;
 if(await sha256Hex('novaco-admin:'+p)===DB.adminHash){setMe('admin');go('admin')}else toast('رمز اشتباه است');
}
async function sendCodes(values){
 const {mob,mob2,mail,liaison_mail}=values;
 const {challenge,codes,captcha}=await r4Request('/otp',{method:'POST',body:{role:S.role,contacts:{mob:en(mob),mob2:mob2&&en(mob2),mail,liaison_mail}}});
 go('otp',{role:S.role,vals:values,challenge,demoCodes:codes,captcha,lockKeys:S.lockKeys});
}
function V_otp(){
 const fac=S.role==='fac';
 const rows=fac?[['o1','کد پیامک‌شده به شماره همراه'],['o2','کد ارسال‌شده به ایمیل']]:[['o1','کد پیامک‌شده به شماره همراه رابط']];
 if(R4)return '<section class="box"><h2>تأیید ثبت‌نام</h2><p>همه کدها را تا پنج دقیقه وارد کنید.</p><div class="g">'+
  rows.map(([id,label],i)=>'<div class="fld"><label for="'+id+'">'+label+'</label><input id="'+id+'" inputmode="numeric" dir="ltr" maxlength="5">'+(S.demoCodes?'<small>کد نمایشی: '+fa(S.demoCodes[i])+'</small>':'')+'</div>').join('')+
  '<div class="fld"><label for="oc">کپچا، حاصل جمع <b dir="ltr">'+S.captcha.map(fa).join(' + ')+'</b></label><input id="oc" inputmode="numeric" dir="ltr"></div></div><div class="bar"><button class="cta" data-a="otpok">تأیید و ساخت حساب</button><button class="gh" data-a="resendCodes">ارسال مجدد کدها</button><button class="gh" data-a="editContacts">اصلاح اطلاعات</button></div></section>';
 return '<section class="box"><h2>تأیید</h2>'+(TEST_MODE?'<p class="note">نمایشی: همه کدها ۱۲۳۴ است (پیامک و ایمیل واقعی پس از اتصال سامانه).</p>':otpDemoBox(rows))+'<div class="g">'+rows.map(r=>'<div class="fld"><label>'+r[1]+'</label><input id="'+r[0]+'" dir="ltr"></div>').join('')+'<div class="fld"><label>کپچا: <b class="cap">'+S.cap+'</b></label><input id="oc" dir="ltr"></div></div><button class="cta" data-a="otpok">تأیید و ساخت حساب</button></section>'}
function V_login(){
 return '<section class="r4-login2" data-pd-box><canvas data-pd data-melt=".66" role="img" aria-label="عکسی از ایران که پایینش به دریایی از نقطه‌های نور می‌رسد"></canvas><figcaption class="pd-cap" aria-live="polite"></figcaption>'+
  '<form class="r4-hz" autocomplete="on" novalidate><div class="hz-head"><h2>ورود به نواکو</h2><p class="r4-type" aria-live="polite"></p></div>'+
  '<div class="hz-row"><div class="ff"><input id="lu" name="username" dir="ltr" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder=" "><label for="lu">نام کاربری</label></div>'+
  '<div class="ff pw"><input id="lp" name="password" type="password" dir="ltr" autocomplete="current-password" placeholder=" "><label for="lp">رمز عبور</label><button type="button" class="eye" data-a="pwtoggle" aria-label="نمایش رمز" aria-pressed="false">'+ic('eye',22)+'</button></div>'+
  '<button class="cta" type="submit" data-a="dologin">'+ic('sign-in',20)+'ورود</button></div>'+
  '<div class="r4-alt"><span>حساب ندارید؟</span><button type="button" data-a="home">ثبت‌نام بر اساس نقش</button><button type="button" data-a="pick" data-r="sub">ورود شرکت تابعه با کد</button></div></form></section>'}

// Companies whose investment request is mandatory (client list, Dec 2026); picking one in the sub-code form ticks the flag.
const INV_MANDATORY=["توربو کمپرسور نفت (OTC)", "توربین‌های صنعتی غدیر یزد (GITCO)", "ریخته‌گری دقیق پارس (PIC)", "طراحی مهندسی کمپرسور نفت آسیا (OTEC)", "ساختمانی و نصب توربو کمپرسور نفت (OTCC)", "توربو کمپرسور تک خاورمیانه (توربوتک)", "تجهیزات توربو کمپرسور نفت (OTCE)", "پالایش نفت جی", "پتروپالایش کنگان", "توسعه پتروشیمی کنگان", "پتروشیمی نگین مهستان کنگان", "پتروشیمی سروش مهستان عسلویه", "پتروشیمی آلای مهستان", "پتروشیمی نخل آسماری", "مهندسی و ساختمان صنایع نفت", "عملیات اکتشاف نفت (OEOC)", "طراحی و مهندسی صنایع انرژی (EIED)", "طراحی و ساختمان نفت (ODCC)", "فراسکوی عسلویه", "مهندسی و توسعه سروک آذر", "مهندسی و ساختمانی صبا نفت", "صنایع تجهیزات نفت", "فناوری تجهیزات سرچاهی (WETCO)", "گسترش شیرسازی تهران سوفا", "توس پیوند", "طراحی و مهندسی پارس پنگان", "توسعه صنایع انرژی اهداف", "سرمایه گذاری صنعت نفت", "سوخت‌رسانی و خدمات فرودگاهی اوج", "توسعه و تجهیز پترو ایرانیان", "سوخت رسان پترو ایرانیان پاک", "کنترل گاز اکباتان", "سرمایه‌گذاری نفت قشم", "نفت سپاهان"];
const invNorm=t=>String(t||'').replace(/^شرکت\s+/,'').replace(/[\u200c\s]+/g,' ').trim();
function invMandatory(n){const k=invNorm(n);return !!k&&INV_MANDATORY.some(x=>invNorm(x)===k)}
function mandLeft(u){const m=u&&u.mand;if(!m)return [];return [m.fore&&'fore',m.inv&&'inv',m.kbp&&'kbp',m.tax&&'tax'].filter(Boolean).filter(k=>SV[k]&&!DB.cases.some(c=>c.uid===u.id&&c.svc===k&&c.cur!==SV[k].st[0].id))}
function pdfOrZipFile(v){const b=blobOf(v),name=String(b&&b.n||'').toLowerCase(),mime=String(b&&b.mime||'').toLowerCase(),url=String(b&&b.url||'');return /\.(pdf|zip)$/.test(name)||mime==='application/pdf'||mime==='application/zip'||mime==='application/x-zip-compressed'||/^data:application\/(pdf|zip)/.test(url)}
function callsReady(u){if(!u)return false;if(u.role==='fac')return true;if(u.role==='kb')return u.ast==='ok';if(u.role==='nkb')return false;return !!u.s2}
function V_points(){const u=U();if(!u)return '';const p=u.pts||0,l=lvl(p),log=(u.plog||[]).slice().reverse();
 const ladder=LV.map((x,i)=>'<li class="'+(i<l.i?'done':i===l.i?'now':'')+'"><span class="lk" aria-hidden="true">'+(i<l.i?ic('check',16):fa(i+1))+'</span><div><b>'+x[1]+'</b><small>'+(x[0]?'از '+fa(x[0])+' امتیاز':'شروع مسیر')+'</small></div></li>').join('');
 const next=l.nx?'<div class="pt-next"><b>قدم بعدی</b><p>'+fa(l.nx[0]-p)+' امتیاز تا «'+l.nx[1]+'». هر فرم تکمیل‌شده و هر درخواست ثبت‌شده امتیاز دارد.</p></div>':'<div class="pt-next"><b>بالاترین سطح</b><p>به آخرین سطح رسیده‌اید. از اینجا به بعد، هر فعالیت در تاریخچه ثبت می‌شود.</p></div>';
 return '<section class="dash pt-page"><h2>امتیاز و سطح</h2><div class="pt-hero">'+ring(l.pct,'سطح «'+l.n+'»',fa(p)+' امتیاز')+next+'</div>'+
  '<div class="card"><h3>مسیر سطح‌ها</h3><ol class="pt-ladder">'+ladder+'</ol></div>'+
  '<div class="card"><h3>تاریخچه امتیاز</h3>'+(log.length?'<ul class="pt-log">'+log.map(r=>'<li><span>'+esc(r.why||'')+'<small>'+esc(fdt(r.at))+'</small></span><b>+'+fa(r.n)+'</b></li>').join('')+'</ul>':'<p class="muted">هنوز امتیازی ثبت نشده. با تکمیل اطلاعات شرکت و ثبت اولین درخواست شروع می‌شود.</p>')+'</div></section>'}
function V_dash(){const u=U(),l=lvl(u.pts||0),p=u.prof||{};
 const pct=p.done||p.s2?100:0;
 const meets=DB.cases.filter(c=>fbParticipant(c,u.id)&&c.meet&&c.meet[c.cur]).map(c=>'<li>'+meetTxt(c.meet[c.cur])+' — '+esc(stepOf(c).t)+' <button class="lnk" data-a="case" data-c="'+c.id+'">پرونده</button></li>');
 const ml=mandLeft(u);
 let h=(ml.length?'<div class="gate" role="status"><b>یادآوری درخواست‌ها</b><p>برای شرکت شما ثبت این درخواست‌ها در نظر گرفته شده است. سایر خدمات همچنان در دسترس هستند.</p><div class="gate-b">'+ml.map(k=>'<button class="cta sm" data-a="start" data-s="'+k+'">'+esc(SV[k].t)+'</button>').join('')+'</div></div>':'')+'<section class="dash"><div class="welcome"><div class="wt"><p class="eyebrow">'+ROLES[u.role]+'</p><h1>سلام، '+esc(u.name)+'</h1><p class="lead">'+(l.nx?'تا سطح «'+l.nx[1]+'» '+fa(l.nx[0]-u.pts)+' امتیاز فاصله دارید. با هر فرم، یک قدم نزدیک‌تر.':'به بالاترین سطح رسیده‌اید.')+'</p><div class="prof">';
 if(u.role==='fac')h+=(!p.done?'<button class="cta" data-a="prof">تکمیل پروفایل</button>':'<button class="gh" data-a="prof">تکمیل پروفایل</button>');
 h+='</div></div><div class="rings">'+ring(l.pct,'سطح «'+l.n+'»',fa(u.pts||0)+' امتیاز')+ring(pct,'پروفایل',u.role==='fac'?(p.done?'کامل':'شروع نشده'):(u.s2?'ثبت شده':'در ثبت‌نام'))+'</div></div>';
 h+='<div class="uni-card"><canvas data-stars aria-hidden="true"></canvas><div><h3>جهان نواکو</h3><p>جایگاه شرکت‌ها در ساختار گروه اهداف و پیوندهایشان را مثل یک کهکشان ببینید.</p></div><button class="cta" data-a="uni">'+ic('planet',20)+'باز کردن جهان</button></div>';
 if(meets.length)h+='<div class="card meets"><h3>قرارهای پیش‌رو</h3><ul class="ml">'+meets.join('')+'</ul></div>';
 h+='<div class="sech"><h2>خدمات شما</h2><span>'+fa(ACCESS[u.role].length)+' خدمت</span></div><div class="svcs">';
 for(const k of ACCESS[u.role]){const sv=SV[k],my=DB.cases.filter(c=>fbParticipant(c,u.id)&&c.svc===k);const open=my.filter(c=>stepOf(c)&&(stepOf(c).k!=='end'||(k==='call'&&caseNotice(c))));
  let st='',btn='';
  if(k==='call'){if(u.role==='nkb')continue;const n=DB.calls.filter(cl=>callFor(cl,u)).length;st=fa(n)+' فراخوان باز';btn='<button class="cta" data-a="calls">مشاهده فراخوان‌ها</button>'}
  else if(k==='plans'&&u.role==='kb')btn='<button class="cta" data-a="start" data-s="plans">افزودن محصول / خدمت</button> <button class="gh" data-a="myshop">فروشگاه من</button>';
  else if(k==='plans'&&u.role==='sub'){st=fa(DB.plans.length)+' محصول/خدمت';btn='<button class="cta" data-a="plist">ورود به فروشگاه</button>'}
  else if(k==='fb')btn='<button class="cta" data-a="start" data-s="fb">'+(my.length?'درخواست جدید':'شروع درخواست')+'</button>';
  else btn='<button class="cta" data-a="start" data-s="'+k+'">'+(my.length?'درخواست جدید':'شروع')+'</button>';
  h+='<div class="svc">'+mimg(SVC_IMG[k],'ico','')+'<b>'+sv.t+'</b><p>'+(sv.d||'')+'</p>'+(st?'<small>'+st+'</small>':'')+my.map(c=>'<button class="row" data-a="case" data-c="'+c.id+'"><span>'+esc(caseTitle(c))+'</span><em>'+esc(pubStepTitle(c))+'</em></button>').join('')+btn+'</div>'}
 h+='</div>';const oth=DB.cases.filter(c=>fbParticipant(c,u.id)&&SV[c.svc]&&SV[c.svc].hide);
 if(oth.length)h+='<h3>سایر پرونده‌ها</h3><div class="svcs"><div class="svc">'+oth.map(c=>'<button class="row" data-a="case" data-c="'+c.id+'"><span>'+esc(caseTitle(c))+'</span><em>'+esc(pubStepTitle(c))+'</em></button>').join('')+'</div></div>';
 return h+'</section>'}
function callFor(cl,u){if(!callsReady(u)||u.role==='nkb')return false;return cl.who==='هر دو'||(cl.who==='فقط شرکت‌ها'&&u.role!=='fac')||(cl.who==='فقط اعضای هیئت علمی'&&u.role==='fac')}
function V_calls(){const u=U();
 if(!callsReady(u))return '<section class="box"><h2>فراخوان‌ها</h2><p>فراخوان‌ها پس از تأیید اطلاعات اولیه شرکت نمایش داده می‌شوند.</p></section>';
 if(S.complete&&u.role==='kb'&&!(u.prof&&u.prof.done))return '<section class="box"><h2>'+FORMS.pcom.t+'</h2><p class="note">این فرم داخل بخش فراخوان تکمیل می‌شود.</p>'+formHTML('pcom',(u.prof&&u.prof.d)||{},null,{user:u,lock:true})+'<div class="bar"><button class="cta" data-a="callprof">ذخیره و ادامه</button>'+FILL_BTN+'</div></section>';
 const calls=DB.calls.filter(cl=>callFor(cl,u)).sort((a,b)=>Number(b.id===S.selected)-Number(a.id===S.selected));
 return '<section class="dash"><h2>فراخوان‌ها</h2>'+(u.role==='kb'&&!u.s2?'<button class="gh" data-a="returnRegistration">بازگشت به تکمیل ثبت‌نام</button>':'')+'<div class="svcs">'+(calls.length?calls.map(cl=>{const c=DB.cases.find(x=>x.uid===u.id&&x.call===cl.id);return '<div class="svc"><b>'+esc(cl.title)+'</b><small>'+esc(cl.code)+'، مهلت '+esc(cl.dl)+'، '+esc(cl.who)+'</small><details class="call-more"><summary>مشاهده شرح و RFP</summary><p>'+esc(cl.desc)+'</p><div class="call-files">'+(cl.poster?fileA(cl.poster).replace('دانلود','شرح فراخوان:'):'')+(cl.rfp?fileA(cl.rfp).replace('دانلود','RFP:'):'')+'</div></details>'+(c?'<button class="row" data-a="case" data-c="'+c.id+'"><span>پرونده من</span><em>'+esc(stepOf(c).t)+'</em></button>':'<button class="cta" data-a="apply" data-c="'+cl.id+'">اعلام آمادگی و ثبت‌نام</button>')+'</div>'}).join(''):'<p class="muted">در حال حاضر فراخوانی برای شما نیست.</p>')+'</div></section>'}
function mediaList(d){const m=d&&d.media;return Array.isArray(m)?m:[]}
function mediaSrc(x){const b=blobOf(x);if(!b)return '';if(b.url&&(/^data:image|^data:video/.test(b.url)||R4&&/^image\//.test(b.mime||'')))return b.url;return ''}
function pcard(p,own){const d=p.d||{},img=mediaList(d).map(mediaSrc).find(Boolean);
 return '<article class="pcard"><div class="ph">'+(img?'<img alt="" src="'+esc(img)+'">':'<span>تصویر موجود نیست</span>')+'</div><b>'+esc(p.t)+'</b><small>ارائه‌دهنده: '+esc(p.co||'')+'</small><button class="cta" data-a="pdp" data-p="'+p.id+'">جزئیات</button>'+(own?'<button class="gh" data-a="pedit" data-p="'+p.id+'">ویرایش</button><button class="gh" data-a="pdel" data-p="'+p.id+'">حذف</button>':'')+'</article>'}
function shopRows(list,own){const prod=list.filter(p=>(p.d||{}).ptype!=='خدمت'),srv=list.filter(p=>(p.d||{}).ptype==='خدمت');
 const row=(title,cls,arr)=>'<div class="pshop-row '+cls+'"><h3>'+title+'</h3><div class="pshop-track">'+(arr.map(p=>pcard(p,own)).join('')||'<p class="muted">موردی نیست.</p>')+'</div><div class="pshop-nav"><button type="button" data-a="shopscroll" data-dir="p">→</button><button type="button" data-a="shopscroll" data-dir="n">←</button></div></div>';
 return '<div class="pshop">'+row('محصولات','',prod)+row('خدمات','svc',srv)+'</div>'}
function V_myshop(){const u=U(),mine=DB.plans.filter(p=>p.uid===u.id);return '<section class="dash"><h2>فروشگاه من</h2>'+shopRows(mine,true)+'<div class="bar"><button class="cta" data-a="start" data-s="plans">افزودن</button></div></section>'}
function V_plist(){return '<section class="dash"><h2>فروشگاه محصولات و خدمات شرکت‌های فناور</h2>'+shopRows(DB.plans,false)+'<div class="bar"><button class="gh" data-a="orders">سفارش‌های من</button></div></section>'}
function V_pdp(){const p=DB.plans.find(x=>x.id===S.p);if(!p)return '<section class="box"><p>مورد پیدا نشد.</p></section>';const d=p.d||{},media=mediaList(d),i=Math.min(S.si||0,Math.max(media.length-1,0)),cur=media[i],src=cur&&mediaSrc(cur),own=U()&&U().id===p.uid;
 const slide='<div class="slides"><div class="slides-main">'+(src?'<'+( /^data:video/.test(src)?'video controls':'img')+' src="'+esc(src)+'" alt=""></'+( /^data:video/.test(src)?'video':'img')+'>':(cur&&blobOf(cur)?fileA(cur):esc(p.t||'')))+'</div><button type="button" class="prev" data-a="slidenav" data-dir="-1">›</button><button type="button" class="next" data-a="slidenav" data-dir="1">‹</button><div class="slides-dots">'+media.map((_,n)=>'<button type="button" data-a="slide" data-i="'+n+'" class="'+(n===i?'on':'')+'"></button>').join('')+'</div></div>';
 return '<section class="pdp"><div class="pdp-info"><div class="meta"><span>'+esc(d.ptype||'')+'</span><span>'+esc(d.ind||'')+'</span><span>ارائه‌دهنده: '+esc(p.co||'')+'</span></div><h2>'+esc(p.t)+'</h2><p class="desc">'+esc(d.txt||'')+'</p>'+(d.extra?'<p class="desc">'+esc(d.extra)+'</p>':'')+'<div class="bar">'+(d.cat?fileA(d.cat).replace('دانلود','دانلود کاتالوگ'):'')+(own?'<button class="gh" data-a="pedit" data-p="'+p.id+'">ویرایش</button><button class="gh" data-a="pdel" data-p="'+p.id+'">حذف</button>':'<button class="cta ok" data-a="preqgo">ثبت درخواست</button>')+'</div></div>'+slide+'</section>'}
function V_order(){const p=DB.plans.find(x=>x.id===S.p)||{};const d=p.d||{};return '<section class="box"><h2>ثبت درخواست</h2><p>شما در حال ثبت سفارش برای '+esc(p.t||'')+' ('+esc(d.ptype||'محصول')+') از شرکت '+esc(p.co||'')+' هستید.</p>'+(d.cat?'<p>'+fileA(d.cat)+'</p>':'')+'<div class="fld w"><label>توضیحات تکمیلی خود را وارد نمایید</label><textarea id="onote" rows="3"></textarea></div><div class="bar"><button class="cta" data-a="orderok">ثبت نهایی درخواست</button><button class="gh" data-a="pdp" data-p="'+p.id+'">بازگشت به صفحه محصول</button></div><p class="note">پس از ثبت نهایی، درخواست شما توسط کارشناسان نواکو بررسی شده و به زودی با شما تماس گرفته می‌شود.</p></section>'}
function V_orders(){const u=U();const rows=DB.cases.filter(c=>fbParticipant(c,u.id)&&c.svc==='preq');return '<section class="dash"><h2>سفارش‌های من</h2><div class="list">'+(rows.map(c=>{const p=DB.plans.find(x=>x.id===c.plan);return '<button class="row" data-a="case" data-c="'+c.id+'"><span>'+esc(fdt(c.at))+'، '+esc(p?p.t:'')+'</span><em>'+esc(pubStepTitle(c))+'</em></button>'}).join('')||'<p class="muted">سفارشی نیست.</p>')+'</div></section>'}
function V_pedit(){const p=DB.plans.find(x=>x.id===S.p);if(!p)return '';return '<section class="box"><h2>ویرایش</h2>'+formHTML('pl1',p.d||{},null,{user:U(),lock:false})+'<div class="bar"><button class="cta" data-a="psave">ذخیره</button>'+FILL_BTN+'</div></section>'}
function V_prof(){const u=U(),fid=needProfile(u);
 if(u.role==='fac'&&u.fst==='rej')return '<section class="box"><h2>اصلاح اطلاعات</h2><p>'+esc(u.fnote||'')+'</p>'+
  formHTML('regf',u.reg,null,{identityOnly:true})+formHTML('pfac',u.prof?.d,null,{user:u})+
  '<div id="correctCodes"></div><div class="bar"><button class="cta" data-a="correctFaculty">ارسال مجدد برای بررسی</button><button class="gh" data-a="dash">انصراف</button></div></section>';
 return '<section class="box"><h2>تکمیل پروفایل</h2><p class="note">اطلاعات هویتی قبلاً در ثبت‌نام گرفته شده است.</p>'+formHTML(fid,(u.prof||{}).d,null,{user:u,lock:true})+'<div class="bar"><button class="cta" data-a="profsave">ذخیره</button>'+FILL_BTN+'</div></section>'}
function chatBox(c,s,admin){const th=(c.thread&&c.thread[s.id])||[];let h='<div class="act"><h3>'+esc(s.t)+'</h3><div class="chat">'+th.map(m=>'<div class="msg '+(m.by==='n'?'n':'u')+'">'+esc(m.t||'')+(m.file?'<div class="att">'+fileA(m.file)+'</div>':'')+'<span class="when">'+esc(fdt(m.at))+'</span></div>').join('')+'</div><div class="chat-compose"><textarea id="chatt" placeholder="پیام"></textarea><label class="file"><input type="file" id="chatf" data-fn=""><b>پیوست</b><em></em></label><button class="cta" data-a="chatsend">ارسال</button></div>';
 if(admin&&s.o&&canEditCase(c))h+='<div class="bar">'+s.o.map((o,i)=>'<button class="'+(i?'gh':'cta')+'" data-a="adec" data-i="'+i+'">'+esc(o[0])+'</button>').join('')+'</div>';
 else if(admin&&s.o)h+='<p class="note ro">مشاهده گفتگو؛ پایان حلقه فقط برای کارشناس مسئول.</p>';
 return h+'</div>'}
function actionBox(c,admin){const s=stepOf(c),u=DB.users.find(x=>x.id===c.uid);let h='';
 if(!s)return '';
 if(s.k==='end')return '<div class="act end"><b>'+esc(s.t)+'</b></div>'+(!admin?statusChip(c):'');
 if(!admin){
  const notice=caseNotice(c);
  h+=statusChip(c)+(notice?'<p class="note">'+esc(notice)+'</p>':'');
  if(c.svc==='fb'){
   h+=fbInviteHTML(c);
   if(c.form3SubmittedBy&&s.id!=='m3a')h+='<details><summary>فرم ۳ ارسال‌شده</summary><div class="res">'+summ('fb3',c.d.m3a)+'</div></details>';
  }
 }
 if(c.team&&c.team.length)h+='<div class="note">تیم متخصصین: '+c.team.map(x=>{const e=DB.experts.find(y=>y.id===x);return e?esc(e.name):''}).filter(Boolean).join('، ')+(c.link?'، <a href="'+esc(c.link)+'" target="_blank" rel="noopener">لینک گروه</a>':'')+'</div>';
 if(!admin&&isStaffStep(s))return h+'<div class="act wait"><b>در حال بررسی توسط نواکو</b><p class="muted">نتیجه داخلی برای متقاضی نمایش داده نمی‌شود.</p></div>';
 if(s.k==='chat')return h+chatBox(c,s,admin);
 if(s.k==='form'&&s.a==='u'){
  const ownerCanSubmit=c.svc!=='fb'||s.eitherParty||!c.fbCounterparty||!['m1k','m2m','m3g'].includes(s.id)||ME===(s.id==='m1k'?c.fbCounterparty:c.uid)||(s.id==='m3g'&&ME===c.fbCounterparty);
  if(!admin&&!ownerCanSubmit)return h+'<div class="act wait">در انتظار تکمیل فرم توسط پیمانکار</div>';
  const fid=s.f==='@call'?callInfoForm(c):s.id==='c6'&&proposalMode(c)?'proposal':s.f;
  if(admin)return h+'<div class="act"><h3>'+esc(s.t)+'</h3><p class="note">این فرم فقط برای متقاضی نمایش داده می‌شود.</p><div class="res">'+(c.d[s.id]?summ(fid,c.d[s.id]):'هنوز ارسال نشده')+'</div></div>';
  let controls='';
  if(fid==='tcq')controls='<button class="gh" data-a="callCsv">دانلود فایل اکسل (CSV)</button><label class="file"><input type="file" id="call-workbook" accept=".csv,.xlsx" '+(c.callWorkbook?'data-bid="'+esc(c.callWorkbook)+'"':'')+'><b>بارگذاری فایل تکمیل‌شده (اختیاری)</b><em>'+esc(blobOf(c.callWorkbook)?.n||'فایلی انتخاب نشده')+'</em></label>';
  if(s.id==='c6')controls='<button class="gh" data-a="proposalTemplate">دانلود فرم پروپوزال</button><button class="gh" data-a="proposalMode">'+(fid==='proposal'?'بارگذاری فایل پروپوزال':'تکمیل فرم در پلتفرم')+'</button>';
  if(s.id==='c13')controls=correctionHTML(c);
  if(s.id==='c19')controls='<p>'+escFileLink(c.log.findLast(l=>l.s==='c18'&&l.file)?.file,'دانلود پیش‌نویس قرارداد')+'</p>';
  if(fid==='tx7')controls='<div class="note"><p id="commitment-text"></p><button class="gh" data-a="printCommitment">چاپ / دانلود متن تعهدنامه</button></div>';
  if(s.id==='t19c')controls='<div class="note">'+(c.thread?.t19b||[]).filter(m=>m.by==='n').map(m=>'<p>'+esc(m.t)+' '+fileA(m.file)+'</p>').join('')+'</div>';
  if(c.svc==='fb'&&fid==='fbeval'){const previous={m1k:'m1j',m2m:'m2l',m3g:'m3f'}[s.id];controls='<p>'+escFileLink(submittedFile(c,previous),'دانلود فرم ارزیابی خام معاونت علمی')+'</p>'}
  const draft=fid==='txHandoff'?null:s.id==='c6'?activeProposalDraft(c,fid):c.d[s.id]||(c.dr||{})[s.id]||(fid==='kbsup'&&u?u.s2d:null);
  return h+'<div class="act"><h3>'+esc(s.t)+'</h3>'+controls+formHTML(fid,draft,null,{user:s.eitherParty?null:u,lock:true})+'<div class="bar"><button class="cta" data-a="ufrm" data-f="'+fid+'">ارسال</button>'+FILL_BTN+'</div></div>'
 }
 if(s.a==='u'&&!admin){if(s.k==='dec')return h+'<div class="act"><h3>'+esc(s.t)+'</h3><div class="bar">'+s.o.map((o,i)=>'<button class="'+(i?'gh':'cta')+'" data-a="udec" data-i="'+i+'">'+esc(o[0])+'</button>').join('')+'</div></div>';
  if(s.k==='video')return h+'<div class="act"><h3>'+esc(s.t)+'</h3><div class="video">▶ ویدیوی کوتاه آموزش اعتبار مالیاتی</div><button class="cta" data-a="uvid">دیدم، ادامه</button></div>'}
 if(s.a==='u'&&admin&&(s.k==='dec'||s.k==='video')){const lab='<p class="note">اقدام با کاربر است. برای نمایش می‌توانید به‌جای او انجام دهید:</p>';
  if(s.k==='dec')return h+'<div class="act">'+lab+'<h3>'+esc(s.t)+'</h3><div class="bar">'+s.o.map((o,i)=>'<button class="'+(i?'gh':'cta')+'" data-a="udec" data-i="'+i+'">'+esc(o[0])+'</button>').join('')+'</div></div>';
  return h+'<div class="act">'+lab+'<button class="cta" data-a="uvid">دیدم، ادامه</button></div>'}
 if(admin)return h+adminAct(c,s);
 if(s.a==='x')return h+'<div class="act wait"><b>در حال انجام توسط تیم متخصصین:</b> '+esc(s.t)+'</div>';
 return h+'<div class="act wait"><b>'+(c.svc==='call'&&c.d?.c6?'در دست بررسی توسط شرکت':'نوبت نواکو')+':</b> '+esc(s.t)+(c.meet&&c.meet[s.id]?'<div class="mt big">'+meetTxt(c.meet[s.id])+'</div>':s.k==='meet'?'<div class="muted">زمان جلسه به‌زودی روی همین صفحه اعلام می‌شود.</div>':'')+'</div>'}
function caseDownloads(c,admin){
 const links=[];
 if(c.svc==='tax'&&!admin&&c.d.t29)links.push(escFileLink(submittedFile(c,'t29'),'دانلود گواهی اعتبار مالیاتی'));
 if(c.svc==='call'&&c.d.c22)links.push(escFileLink(submittedFile(c,'c22'),'دانلود قرارداد نهایی امضاشده'));
 if(c.svc==='call'&&admin&&c.d.c19)links.push(escFileLink(submittedFile(c,'c19'),'دانلود قرارداد تکمیل‌شده'));
 if(c.svc==='fb')for(const [id,title] of [['m1tk','دانلود مجوز ترک تشریفات'],['m2tk','دانلود مجوز ترک تشریفات'],['m3tk','دانلود مجوز ترک تشریفات'],['m1q','دانلود قرارداد نهایی امضاشده'],['m2s','دانلود قرارداد نهایی امضاشده'],['m3m','دانلود قرارداد نهایی امضاشده'],['m4e','دانلود قرارداد نهایی امضاشده']]){
  if(c.d[id])links.push(escFileLink(submittedFile(c,id),title));
 }
 return links.length?'<p class="note">'+links.join('، ')+'</p>':'';
}
function reviewedFields(fid,values){
 return fields(fid).map((field,index)=>{
  const key=fkey(fid,index,field),value=values?.[key];
  if(value==null||value===''||field[1]==='pw'||field[1]==='h')return '';
  const shown=field[1]==='fm'&&Array.isArray(value)?value.map(fileA).join(' '):field[1]==='tb'&&Array.isArray(value)?tbView(field,value):dsheetVal(value);
  return '<div><dt>'+esc(field[0])+'</dt><dd>'+shown+'</dd></div>';
 }).join('');
}
function V_case(admin){const c=currentCase();if(!c||(admin?!canSee(c.svc):!fbParticipant(c,ME)))return '<section class="box"><p>پرونده پیدا نشد.</p></section>';const u=DB.users.find(x=>x.id===c.uid);
 return '<section class="case"><div class="ch"><div><h2>'+esc(caseTitle(c))+'</h2><small>'+(u?esc(u.name)+'، '+ROLES[u.role]+'، ':'')+'شروع '+esc(fdt(c.at))+'</small></div></div><div class="cg"><div>'+(admin?staffAssignmentCard(c):'')+(admin&&ST()?.kind==='sup'?'<p class="note">'+esc(pubStepTitle(c))+'</p>':actionBox(c,admin))+(admin&&c.svc==='plans'&&c.d?.p1?'<h3>اطلاعات ارسالی محصول / خدمت</h3><dl class="dsheet">'+reviewedFields('pl1',c.d.p1)+'</dl>':'')+caseDownloads(c,admin)+(admin&&c.cur!=='c9'?callCaseDownloads(c):'')+'</div><aside><h3>مراحل و سوابق</h3>'+timeline(c,!!admin)+'</aside></div></section>'}
function s2Page(second){
 const section=$('.s2pages');
 if(!section)return;
 S.second=second;
 section.classList.toggle('later',second);
 section.querySelectorAll('fieldset[data-sec],a[data-sec]').forEach(el=>{
  el.style.display=(Number(el.dataset.sec)>=5)===second?'':'none';
 });
 document.dispatchEvent(new Event('scroll'));
 section.scrollIntoView({block:'start'});
}
function V_s2gate(){const u=U();return '<section class="box '+(u.role==='sub'?(S.second?'s2pages later':'s2pages'):'')+'"><h2>اطلاعات شرکت</h2>'+'<p class="note">این اطلاعات یک‌بار، پیش از ورود به خدمات، ثبت می‌شود.</p>'+formHTML('regs2',S.draft||u.s2d||u.s2dr||{},null,{user:u,lock:true})+'<div class="bar">'+(u.role==='sub'?'<button class="cta" data-a="s2next">بعدی</button><button class="gh" data-a="s2prev">قبلی</button>':'')+'<button class="cta" data-a="s2save">ذخیره و ادامه</button>'+FILL_BTN+''+(u.role==='sub'?'<button class="gh" data-a="start" data-s="inv">درخواست سرمایه‌گذاری</button>':'')+'<button class="gh" data-a="out">خروج</button></div></section>'}
function V_wait(){const u=U();const rej=u&&(u.role==='fac'?u.fst==='rej':u.ast==='rej');const rn=rej&&(u.role==='fac'?u.fnote:u.anote);if(rej)return '<section class="box"><h2>حساب شما تأیید نشد</h2><p>کارشناس نواکو ثبت‌نام شما را تأیید نکرد.'+(rn?' دلیل: '+esc(rn):'')+' برای پیگیری با پشتیبانی نواکو تماس بگیرید.</p><div class="res">'+dumpUser(u)+'</div>'+(u.role==='fac'?'<button class="cta" data-a="prof">اصلاح اطلاعات و ارسال مجدد</button>':'')+'<button class="gh" data-a="out">خروج</button></section>';return '<section class="box"><h2>در انتظار تأیید نواکو</h2><p>اطلاعات شما ثبت شد. پس از تأیید کارشناس نواکو به خدمات دسترسی پیدا می‌کنید.</p><div class="res">'+dumpUser(u)+'</div>'+(u.role==='fac'?'<button class="gh" data-a="calls">مشاهده فراخوان‌ها</button>':'')+'<button class="gh" data-a="out">خروج</button></section>'}
function dsheetVal(x){const b=blobOf(x);if(b)return fileA(b);if(Array.isArray(x))return esc(JSON.stringify(x).slice(0,180));return esc(fa(String(x==null?'':x)))}
function tbFieldFor(key){for(const fid of Object.keys(FORMS)){const f=fields(fid).find(x=>x[4]===key&&x[1]==='tb');if(f)return f}return null}
function tbView(field,value){
 const opts=field[2],labels=opts.rl?.split('|'),cols=splitCols(opts.c).map(colMeta);
 const rows=value.map((r,i)=>[r,i]).filter(([r])=>Array.isArray(r)&&r.some(c=>c!=null&&c!==''));
 if(!rows.length)return '<span class="muted">—</span>';
 return '<div class="tw"><table class="vt"><thead><tr>'+(labels?'<th>عنوان</th>':'')+cols.map(c=>'<th>'+esc(fa(c.label))+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(([r,i])=>'<tr>'+(labels?'<th>'+esc(labels[i]||'')+'</th>':'')+cols.map((c,n)=>'<td data-label="'+esc(fa(c.label))+'">'+dsheetVal(r[n])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function profileValue(key,value){
 const field=Array.isArray(value)?tbFieldFor(key):null;
 return field?tbView(field,value):dsheetVal(value);
}
function dumpUser(u,fold){if(!u)return '';let h='';const blocks=[['ثبت‌نام',u.reg],['اطلاعات شرکت',u.s2d],['پروفایل',(u.prof||{}).d],['مخزن',u.repo&&Object.fromEntries(Object.entries(u.repo).map(([k,o])=>[k,o.v]))]];
 for(const [t,v] of blocks){if(!v)continue;h+=(fold?'<details class="psec" open><summary>'+t+'</summary>':'<h3>'+t+'</h3>')+'<dl class="dsheet">'+Object.entries(v).filter(([k,x])=>x!=null&&x!==''&&k!=='pw'&&!isStaffKey(k)).map(([k,x])=>'<div><dt>'+esc(keyLabel(k))+'</dt><dd>'+profileValue(k,x)+'</dd></div>').join('')+'</dl>'+(fold?'</details>':'')}return h||'<p class="muted">فیلدی نیست.</p>'}
function incompleteRepo(u){const miss=[];const scan=(fid,vals,from)=>{if(!vals&&!u.repo)return;let i=0;for(const f of (fid==='regs2'&&u.role!=='sub'?FORMS.regs2.s.slice(0,5).flatMap(s=>s[2]):fields(fid))){const k=fkey(fid,i++,f);if(f[1]==='h'||f[1]==='pw'||(k==='nda'&&(fid==='regf'||fid==='pcom'))||!String(f[3]||'').includes('*'))continue;const v=repoGet(u,k);if(valEmpty(v,f[1]))miss.push({from,k,lab:f[0]})}};
 if(u.reg)scan(u.role==='fac'?'regf':'regc',u.reg,'ثبت‌نام');
 if(u.s2d)scan('regs2',u.s2d,'اطلاعات شرکت');
 if(u.prof&&u.prof.d)scan(needProfile(u),u.prof.d,'پروفایل');
 return miss}
function exportSheet(){
 if(S.v!=='dsheet'||!$('.dash h2'))return;
 const rows=[['شرکت','بخش','عنوان','مقدار']];
 const name=DB.users.find(u=>u.id===S.u)?.name||'';
 for(const group of document.querySelectorAll('.dash dl.dsheet')){
  for(const entry of group.children){
   const label=entry.querySelector('dt').textContent,value=entry.querySelector('dd').textContent;
   // Excel limits a cell to 32,767 characters. Keep continuation rows labelled.
   for(let i=0;i<Math.max(1,value.length);i+=32000)rows.push([name,group.previousElementSibling.textContent,label,value.slice(i,i+32000)]);
  }
 }
 const xml=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((text,j)=>'<c r="'+'ABCD'[j]+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,''))+'</t></is></c>').join('')+'</row>').join('');
 const ns='http://schemas.openxmlformats.org/',sheet=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships';
 const link=(type,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>';
 const data=zipFiles([
  {name:'[Content_Types].xml',data:'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'},
  {name:'_rels/.rels',data:link('officeDocument','xl/workbook.xml')},
  {name:'xl/_rels/workbook.xml.rels',data:link('worksheet','worksheets/sheet1.xml')},
  {name:'xl/workbook.xml',data:'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="دیتاشیت شرکت" sheetId="1" r:id="rId1"/></sheets></workbook>'},
  {name:'xl/worksheets/sheet1.xml',data:'<worksheet xmlns="'+sheet+'"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><cols><col min="1" max="3" width="32" customWidth="1"/><col min="4" max="4" width="75" customWidth="1"/></cols><sheetData>'+xml+'</sheetData></worksheet>'}
 ]);
 downloadBlob('دیتاشیت شرکت.xlsx',data.slice(0,data.size,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
}
function V_dsheet(){const u=DB.users.find(x=>x.id===S.u);if(!u)return '<section class="box"><p>شرکت پیدا نشد.</p></section>';
 const groups={};for(const [k,o] of Object.entries(u.repo||{})){if(isStaffKey(k)||k==='pw')continue;const g=(o&&o.from)||'سایر';(groups[g]=groups[g]||[]).push([k,o])}
 const miss=incompleteRepo(u);let h='<section class="dash"><h2>دیتاشیت شرکت — '+esc(u.name)+'</h2><button class="gh" data-a="exportSheet">دانلود اکسل</button> <button class="gh" data-a="printSheet">چاپ / ذخیره PDF</button>';
 const gkeys=Object.keys(groups);if(!gkeys.length&&!miss.length)h+='<p class="muted">هنوز فیلدی در مخزن نیست.</p>';
 for(const g of gkeys){h+='<h3>'+esc(g)+'</h3><dl class="dsheet">'+groups[g].map(([k,o])=>{const b=blobOf(o.v);return '<div><dt>'+esc(keyLabel(k))+'</dt><dd>'+(b?fileA(b):(Array.isArray(o.v)?profileValue(k,o.v):esc(fa(String(o.v==null?'':o.v)))))+'</dd></div>'}).join('')+'</dl>'}
 if(miss.length){h+='<h3>تکمیل‌نشده</h3><dl class="dsheet dsheet-miss">'+miss.map(m=>'<div><dt>'+esc(keyLabel(m.k))+'</dt><dd><span class="miss">تکمیل نشده</span> <small>'+esc(m.from)+'</small></dd></div>').join('')+'</dl>'}
 return h+'</section>'}

function adminAct(c,s){
 const note='<div class="fld w"><label>یادداشت / نتیجه (برای شرکت نمایش داده می‌شود)</label><textarea id="anote" rows="2"></textarea></div><div class="fld"><label>پیوست</label><label class="file"><input type="file" id="afile" data-fn=""><b>انتخاب فایل</b><em>فایلی انتخاب نشده</em></label></div>';
 let h='<div class="act adm'+(canEditCase(c)?'':' ro')+'"><h3>اقدام نواکو: '+esc(s.t)+'</h3>'+(canEditCase(c)?'':'<p class="note">دسترسی شما برای این پرونده فقط مشاهده است.</p>');
 if(c.svc==='call'&&s.id==='c9'){
  h+='<p>'+(c.callWorkbook?escFileLink(c.callWorkbook,'دانلود فرم اطلاعات پروژه'):'<button class="gh" data-a="callInfo">دانلود فرم اطلاعات پروژه</button>')+'</p>';
  const prop=submittedFile(c,'c6');
  h+='<p>'+(prop?escFileLink(prop,'دانلود پروپوزال'):c.d.c6?.proposal_title?'<button class="gh" data-a="caseProposal">دانلود پروپوزال</button>':escFileLink(null,'فایل پروپوزال'))+'</p>';
  return h+'<button class="cta" data-a="ado">انجام شد ←</button></div>';
 }
 if(c.svc==='tax'&&s.id==='t6b'&&c.d.t6)h+='<p>'+escFileLink(submittedFile(c,'t6'),'دانلود فایل تعهدنامه امضا شده')+'</p>';
 if(c.svc==='tax'&&s.id==='t12'&&c.etebarCipher&&canEditCase(c))h+='<button class="gh" data-a="revealEtebar">نمایش اطلاعات</button><div id="etebar-reveal"></div>';
 if(c.svc==='fb'&&s.id==='m3b'&&c.d.m3a)h+='<div class="res">'+summ('fb3',c.d.m3a)+'</div>';
 if(s.a==='x'){const got=c.xs[s.id]||{};h+='<p>'+(c.team||[]).map(x=>{const e=DB.experts.find(y=>y.id===x);return (e?esc(e.name):'')+(got[x]?' ✓ ارسال شد':' … در انتظار')}).join('<br>')+'</p><button class="gh" data-a="ado">پیشروی دستی</button></div>';return h}
 if(s.k==='meet'){const m=c.meet[s.id]||{};if(c.team&&c.team.length)h+='<p class="note">آمادگی متخصصین: '+c.team.map(x=>{const e=DB.experts.find(y=>y.id===x);return (e?esc(e.name):'')+((c.ready||{})[x]?' ✓':' …')}).join('، ')+'</p>';
  h+='<div class="g"><div class="fld"><label>تاریخ</label><input id="md" data-cal="1" readonly value="'+esc(m.d||'')+'" placeholder="انتخاب از تقویم"></div><div class="fld w"><label>ساعت</label>'+trHTML(parseTR(m.tm),false)+'</div><div class="fld w"><label>محل / لینک جلسه</label><input id="mp" value="'+esc(m.pl||'')+'"></div>'+note+'</div><div class="bar"><button class="cta" data-a="mset">ثبت زمان جلسه</button>'+(s.skip&&canEditCase(c)?'<button class="gh" data-a="skipMeet">جلسه لازم نیست</button>':'')+(m.d?'<button class="cta" data-a="ado">جلسه برگزار شد ←</button>':'')+'</div>'}
 else if(s.k==='do')h+='<div class="g">'+note+'</div><button class="cta" data-a="ado">انجام شد ←</button>';
 else if(s.k==='dec'||s.k==='review'){if(s.k==='review'){h+='<div class="card">'+['n8','n9'].map(k=>Object.entries(c.xs[k]||{}).map(([x,v])=>{const e=DB.experts.find(y=>y.id===x);return '<div class="xr"><b>'+(e?esc(e.name):'')+'</b> — '+(k==='n8'?'نیازها':'RFP')+': '+fileA(Object.values(v).find(z=>typeof z==='string'&&(DB.blobs[z]||/\./.test(z)))||'')+'</div>'}).join('')).join('')+'<h4>امتیاز و کامنت به متخصصین</h4>'+(c.team||[]).map(x=>{const e=DB.experts.find(y=>y.id===x);return '<div class="g xs" data-x="'+x+'"><div class="fld"><label>'+(e?esc(e.name):'')+' — امتیاز</label><select><option>۵</option><option>۴</option><option>۳</option><option>۲</option><option>۱</option></select></div><div class="fld"><label>کامنت برای متخصص</label><input></div></div>'}).join('')+'</div>'}
  h+='<div class="g">'+note+'</div><div class="bar">'+s.o.map((o,i)=>'<button class="'+(i?'gh':'cta')+'" data-a="adec" data-i="'+i+'">'+esc(o[0])+'</button>').join('')+'</div>'}
 else if(s.k==='form')h+=formHTML(s.f,c.d[s.id],null,{user:DB.users.find(x=>x.id===c.uid),lock:true,case:c})+'<div class="bar"><button class="cta" data-a="afrm" data-f="'+s.f+'">ثبت و ادامه</button>'+FILL_BTN+'</div>';
 else if(s.k==='team'){const ok=DB.experts.filter(x=>x.ok);h+=(ok.length?'<div class="opts">'+ok.map(x=>'<label class="opt"><input type="checkbox" class="tm" value="'+x.id+'"'+((c.team||[]).includes(x.id)?' checked':'')+'> '+esc(x.name)+'</label>').join('')+'</div>':'<p class="warn">هنوز متخصص تأییدشده‌ای نیست. از تب «متخصصین» حساب بسازید.</p>')+'<div class="g"><div class="fld w"><label>لینک گروه پیام‌رسان</label><input id="glink" placeholder="https://ble.ir/join/..."></div>'+note+'</div><button class="cta" data-a="ateam">ثبت تیم و ادامه ←</button>'}
 else if(s.k==='pick')h+='<p class="note">انتخاب مجری در این نسخه از مسیر نقش متقاضی (فرم شروع) انجام می‌شود.</p><button class="gh" data-a="ado">ادامه</button>';
 return h+'</div>'}

function novacoName() {return ST()?.name ? 'نواکو — '+ST().name : 'نواکو'}
function stepActors(c,s) {
 if (s.a==='u') {
  const who=(c.log||[]).filter(l=>l.s===s.id&&l.who?.includes('به‌جای کاربر')).at(-1)?.who;
  const ids=s.eitherParty&&c.form3SubmittedBy?[c.form3SubmittedBy]:s.eitherParty?caseApplicantIds(c):[c.uid];
  return who||ids.map(uid=>DB.users.find(u=>u.id===uid)?.name).filter(Boolean).join('، ')||'متقاضی';
 }
 if (s.a==='x') {
  const submitted = Object.keys(c.xs?.[s.id] || {});
  return (submitted.length && c.cur!==s.id ? submitted : (c.team || []))
   .map(uid => DB.experts.find(x => x.id===uid)?.name).filter(Boolean).join('، ') || ACT.x;
 }
 const acted = (c.log || []).filter(l => l.s===s.id && l.who?.startsWith('نواکو')).at(-1)?.who;
 const assigned = DB.staff.filter(x => x.kind==='unit' && x.perm?.[c.svc==='preq'?'plans':c.svc]==='expert').map(x => x.name);
 return acted || (assigned.length ? 'نواکو — '+assigned.join('، ') : ACT.n);
}
function notifyNext(c, message, previousStep) {
 const next=stepOf(c),title=caseTitle(c);
 if(previousStep){
  const firstRejection=c.svc==='call'&&['c11r','xrej'].includes(c.cur)&&previousStep.id!=='c11r';
  const repeatedRejection=c.svc==='call'&&previousStep.id==='c11r'&&c.cur==='xrej';
  if(!repeatedRejection){
   const outcome=c.svc==='call'&&previousStep.id==='c10'?{c11:'پروپوزال شما پذیرفته شده است.',c11a:CALL_CONDITIONAL,cres:CALL_RESERVE}[c.cur]:'';
   const applicantMessage=firstRejection?CALL_REJECTION:isStaffStep(previousStep)?pubStepTitle(c):
    [...new Set([outcome,message,pubStepTitle(c)].filter(Boolean))].join('، ');
   // G16: classify the change so Novaco's SMS settings can decide whether it is texted.
   const ev=firstRejection||c.cur==='xrej'?'reject':next.k==='end'?'done':outcome||(['dec','review'].includes(previousStep.k)&&/تأیید|پذیر/.test(message||''))?'accept':next.a==='u'?'task':'';
   caseApplicantIds(c).forEach(uid=>notify(uid,title,applicantMessage,c.id,ev));
  }
 }else if(next.a==='u'){
  caseApplicantIds(c).forEach(uid=>notify(uid,title,pubStepTitle(c),c.id,'start'));
 }
 const staff=DB.staff.filter(s=>s.kind==='unit'&&s.perm?.[c.svc==='preq'?'plans':c.svc]==='expert');
 const recipients=next.a==='n'?['admin',...staff.map(s=>'s:'+s.id)]:next.a==='x'?(c.team||[]):[];
 recipients.forEach(uid=>notify(uid,title,'گام جدید: '+next.t,c.id));
}
function callSubmitted(c) {
 if (c.svc!=='call' || !c.call) return false;
 // TODO-CLIENT: queue intake starts at submitted proposal; later corrections and closure retain the application.
 return !!(c.d?.c6 || c.vis?.includes('c9') || c.log?.some(l => l.s==='c6') ||
  !['c5','c6'].includes(stepOf(c)?.id));
}
function callApplicantSteps(c) {
 return SVt(c).st.filter(s=>s.a==='u'&&!isStaffStep(s));
}
function collectAttachments(value,result) {
 const file=blobOf(value);
 if (file) result.add(typeof value==='string'?value:file);
 else if (value && typeof value==='object') Object.values(value).forEach(item=>collectAttachments(item,result));
}
function callCaseDownloads(c) {
 if (!callSubmitted(c)) return '';
 const refs=new Set();
 callApplicantSteps(c).forEach(s=>collectAttachments(c.d?.[s.id],refs));
 collectAttachments(c.callWorkbook,refs);
 if (!refs.size) return '';
 return '<div class="card"><h3>فایل‌های ارسالی متقاضی</h3><ul>'+
  [...refs].map(file=>'<li>'+fileA(file)+'</li>').join('')+'</ul></div>';
}
async function downloadCall(callId) {
 if (!canSee('call')) return;
 const call = DB.calls.find(cl => cl.id===callId);
 if (!call) return;
 const files = [];
 const pending = [];
 const applications = DB.cases.filter(c => c.call===call.id && callSubmitted(c));
 for (const c of applications) {
  const u = DB.users.find(x => x.id===c.uid);
  const root = c.id+'/';
  const collected = new Map();
  function exportValue(value) {
   const attachment = blobOf(value);
   if (attachment) {
    const key = typeof value==='string' ? value : JSON.stringify(attachment);
    if (!collected.has(key)) {
     const safeName = attachment.n.split(/[\\/]/).at(-1).replace(/[:\x00-\x1f<>|?*"]/g,'_') || 'attachment';
     const name = (collected.size+1)+'-'+safeName;
     const data = attachment.url;
     if (data?.startsWith('data:')) {
      const comma = data.indexOf(',');
      if (comma>=0) {
       const body = data.slice(comma+1);
       const bytes = /;base64$/i.test(data.slice(0,comma))
        ? Uint8Array.from(atob(body),ch=>ch.charCodeAt(0)) : decodeURIComponent(body);
       files.push({name:root+name,data:bytes});
      }
     }
     if(R4&&data?.startsWith(R4+'/files/'))pending.push(fetch(data).then(r=>{if(!r.ok)throw Error('file_download_failed');return r.arrayBuffer()}).then(data=>files.push({name:root+name,data})));
     collected.set(key,data?.startsWith('data:')||R4&&data?.startsWith(R4+'/files/') ? name : attachment.n+' (بدون محتوای ذخیره‌شده)');
    }
    return collected.get(key);
   }
   if (Array.isArray(value)) return value.map(exportValue);
   if (value && typeof value==='object') return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !/^(?:pw|user|password|secret|token)$/i.test(key) && !isStaffKey(key))
    .map(([key,item]) => [key,exportValue(item)]));
   return value;
  }
  const stages = {};
  for (const s of callApplicantSteps(c)) {
   if (c.d?.[s.id]) stages[s.t] = Object.entries(c.d[s.id])
    .filter(([key])=>!['pw','password','user','nda'].includes(key))
    .map(([key,v])=>({'فیلد':keyLabel(key),'پاسخ':v}));
  }
  const info = exportValue({
   'نام':u?.name, 'پرونده':c.id, 'فراخوان':call.title, 'تاریخ':c.at,
   'نقش':ROLES[u?.role], 'ثبت‌نام':u?.reg, 'پاسخ‌های پرونده':stages,
   'فایل تکمیل‌شده اطلاعات پروژه':c.callWorkbook,
   'پیوست‌های ثبت‌شده':(c.log||[]).filter(l=>l.file && SVt(c).st.some(s=>s.id===l.s&&s.a==='u')).map(l=>l.file)
  });
  files.push({name:root+'مشخصات.txt',data:JSON.stringify(info,null,2)});
  if(c.d?.c5)files.push({name:root+'اطلاعات-پروژه.csv',data:csvText(formRows(callInfoForm(c),c.d.c5))});
  if(c.d?.c6?.proposal_title)files.push({name:root+'پروپوزال.html',data:proposalDocument(c.d.c6)});

 }
 // TODO-CLIENT: keep individual downloads alongside the bulk download.
 await Promise.all(pending);
 const url = URL.createObjectURL(zipFiles(files));
 const link = document.createElement('a');
 link.href = url;
 link.download = call.id+'.zip';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}


function staffAssignmentCard(c) {
 if(!R4)return '';
 const assignment=c.staffAssignment;
 const current=assignment?'<p class="note">کارشناس پرونده: '+esc(assignment.staffName)+'</p>':'';
 const manager=ST();
 if(manager?.kind!=='unit'||staffPerm(c.svc)!=='manager'||stepOf(c)?.k==='end'||
    (assignment&&assignment.managerId!==manager.id))return current;
 const service=c.svc==='preq'?'plans':c.svc;
 const eligible=DB.staff.filter(s=>s.id!==manager.id&&s.kind==='unit'&&!s.disabled&&
  s.managerId===manager.id&&s.perm?.[service]==='expert');
 const controls=eligible.length?
  '<div class="fld"><label for="case-staff-assignee">کارشناس زیرمجموعه</label><select id="case-staff-assignee"><option value="">انتخاب کنید</option>'+
  eligible.map(s=>'<option value="'+esc(s.id)+'"'+(assignment?.staffId===s.id?' selected':'')+'>'+esc(s.name)+'</option>').join('')+
  '</select></div><button class="cta" data-a="caseStaffAssign">ثبت ارجاع</button>':
  '<p class="note">کارشناس زیرمجموعه با دسترسی ویرایش این خدمت تعریف نشده است.</p>';
 return '<section class="card"><h3>ارجاع پرونده</h3>'+current+controls+
  (assignment?' <button class="gh" data-a="caseStaffRelease">لغو ارجاع</button>':'')+'</section>';
}

function staffEditor(staff) {
 const roles=[['unit','کارمند واحد'],['ceo','مدیرعامل (مشاهده همه)'],
  ['sup','ناظر اهداف (فقط مشاهده)'],['support',ROLES.support]];
 const levels=[['','ندارد'],['expert','کارشناس (ویرایش)'],['manager','مدیر (مشاهده و ارجاع)'],['observer','ناظر (مشاهده)']];
 const choices=(rows,selected)=>rows.map(([value,label])=>'<option value="'+esc(value)+'"'+
  (selected===value?' selected':'')+'>'+esc(label)+'</option>').join('');
 const managers=DB.staff.filter(s=>s.id!==staff.id&&s.kind==='unit'&&!s.disabled&&
  Object.values(s.perm||{}).includes('manager')).map(s=>[s.id,s.name]);
 const services=[...new Set([...SVCS,...Object.keys(staff.perm||{})])].filter(s=>Object.hasOwn(SV,s));
 return '<section class="card"><h3>ویرایش حساب کارکنان</h3><div class="g">'+
  '<div class="fld"><label for="staff-edit-name">نام</label><input id="staff-edit-name" maxlength="200" value="'+esc(staff.name)+'"></div>'+
  '<div class="fld"><label for="staff-edit-user">نام کاربری</label><input id="staff-edit-user" maxlength="100" dir="ltr" value="'+esc(staff.user)+'"></div>'+
  '<div class="fld"><label for="staff-edit-role">نقش</label><select id="staff-edit-role">'+choices(roles,staff.kind)+'</select></div></div>'+
  '<div id="staff-edit-unit"'+(staff.kind==='unit'?'':' hidden')+'><div class="g">'+
  '<div class="fld"><label for="staff-edit-manager">مدیر مستقیم</label><select id="staff-edit-manager">'+
  choices([['','بدون مدیر مستقیم'],...managers],staff.managerId||'')+'</select></div>'+
  services.map(s=>'<div class="fld"><label for="staff-perm-'+esc(s)+'">'+esc(SV[s].t)+'</label>'+
   '<select id="staff-perm-'+esc(s)+'" data-staff-perm="'+esc(s)+'">'+choices(levels,staff.perm?.[s]||'')+'</select></div>').join('')+
  '</div></div><div class="bar"><button class="cta" data-a="staffsave" data-u="'+esc(staff.id)+'">ذخیره تغییرات</button>'+
  '<button class="gh" data-a="atab" data-t="staff">انصراف</button></div></section>';
}

function queueCases(){return DB.cases.filter(c=>{
 if(R4&&canEdit(c.svc)&&!canEditCase(c))return false;
 const s=stepOf(c);return s&&canSee(c.svc)&&(c.call ? callSubmitted(c) : s.k!=='end')
})}
function credentialButton(u,kind){return ME==='admin'?'<button class="gh" data-a="credentials" data-kind="'+kind+'" data-u="'+esc(u.id)+'">اطلاعات ورود</button>':''}
function subRow(s){
 const edit=ME==='admin'&&S.editSub===s.code;
 const code=esc(s.code);
 return '<div class="card"><div class="row"><span>'+esc(s.name)+'</span><em>کد '+esc(fa(s.code))+(s.used?'، مصرف‌شده':'، آزاد')+(s.fore?'، آینده‌پژوهی الزامی':'')+(s.inv?'، سرمایه‌گذاری الزامی':'')+(s.kbp?'، دانش‌بنیان الزامی':'')+(s.tax?'، اعتبار مالیاتی الزامی':'')+'</em></div>'+
 (ME!=='admin'?'':edit?'<div class="g"><label class="fld">نام شرکت<input id="subName" value="'+esc(s.name)+'"></label>'+
 (s.used?'<p>برای تغییر رمز حساب ثبت‌شده به مدیریت کاربران بروید.</p>':'<label class="fld">تعیین رمز جدید شرکت (خالی یعنی بدون تغییر)<input id="subPassword" type="password" autocomplete="new-password"></label>')+
 '<label class="opt"><input type="checkbox" id="subFore" '+(s.fore?'checked':'')+'>آینده‌پژوهی الزامی</label><label class="opt"><input type="checkbox" id="subInv" '+(s.inv?'checked':'')+'>سرمایه‌گذاری الزامی</label><label class="opt"><input type="checkbox" id="subKbp" '+(s.kbp?'checked':'')+'>دانش‌بنیان شدن الزامی</label><label class="opt"><input type="checkbox" id="subTax" '+(s.tax?'checked':'')+'>اعتبار مالیاتی الزامی</label></div><div class="bar"><button class="cta" data-a="saveSub" data-code="'+code+'">ذخیره</button><button class="gh" data-a="editSub">انصراف</button></div>':
 '<div class="bar"><button class="gh" data-a="editSub" data-code="'+code+'">ویرایش'+(s.used?'':' و تعیین رمز')+'</button><button class="gh" data-a="archiveSub" data-code="'+code+'">حذف از فهرست</button></div>')+'</div>';
}
async function updateSub(e,archive){
 if(ME!=='admin')return;
 const sub=DB.subs.find(x=>x.code===e.dataset.code);
 if(!sub)return;
 if(archive&&!confirm('از فهرست حذف شود؟ حساب ثبت‌شده و سوابق آن حفظ می‌شوند.'))return;
 const body={code:sub.code,version:sub.version,archive};
 if(!archive){
  Object.assign(body,{name:$('#subName').value.trim(),password:$('#subPassword')?.value,fore:$('#subFore').checked,inv:$('#subInv').checked,kbp:!!$('#subKbp')?.checked,tax:!!$('#subTax')?.checked});
  if(!body.name)return toast('نام شرکت لازم است');
 }
 if(R4){
  try{await r4Request('/subs/update',{method:'POST',body});await r4Refresh()}
  catch(error){return r4Error(error)}
 }else{
  if(archive)DB.subs=DB.subs.filter(x=>x!==sub);
  else{
   Object.assign(sub,{name:body.name,fore:body.fore,inv:body.inv,kbp:body.kbp,tax:body.tax});
   if(body.password)sub.pw=body.password;
   const u=DB.users.find(x=>x.id===sub.uid);
   if(u){u.name=sub.name;u.mand={fore:+sub.fore,inv:+sub.inv,kbp:+sub.kbp,tax:+sub.tax};u.reg.name=u.name;remember(u,{name:u.name},'ثبت‌نام',true)}
  }
  save();
 }
 go('admin',{t:'subs'});
}
function V_admin(){const t=S.t||'q';const tabs=[['q','کارتابل'],['all','همه پرونده‌ها'],['calls','فراخوان‌ها'],['subs','شرکت‌های تابعه'],['ex','متخصصین'],['users','کاربران'],['staff','کارکنان']];if(ME==='admin')tabs.push(['sms','گزارش پیامک‌ها']);
 let h='<section class="dash"><nav class="tabs">'+tabs.map(x=>'<button class="'+(x[0]===t?'on':'')+'" data-a="atab" data-t="'+x[0]+'">'+x[1]+'</button>').join('')+(ME==='admin'&&TEST_MODE?'<button class="gh" data-a="reset">بازنشانی داده‌های نمایشی</button>':'')+'</nav>';
 const ACTB={n:['اقدام با نواکو','act'],u:['منتظر شرکت','wt'],x:['منتظر متخصص','wt'],'-':['','wt']};
 const row=c=>{const u=DB.users.find(x=>x.id===c.uid),s=stepOf(c);if(!s)return '';const ab=ACTB[s.a]||ACTB['-'];return '<button class="row qrow '+ab[1]+'" data-a="acase" data-c="'+c.id+'"><span class="qt"><b>'+esc(caseTitle(c))+'</b><small>'+esc(u&&u.name)+(c.staffAssignment?'، کارشناس: '+esc(c.staffAssignment.staffName):'')+'</small></span><span class="qs"><span class="bdg '+ab[1]+'">'+ab[0]+'</span><em class="'+s.a+'">'+(s.a==='-'?'':esc(stepActors(c,s))+'، ')+esc(s.t)+(c.meet&&c.meet[s.id]?'، '+meetTxt(c.meet[s.id]):'')+'</em></span></button>'};
 if(t==='q'){const fw=DB.users.filter(u=>(u.role==='fac'&&u.fst==='wait')||((u.role==='kb'||u.role==='nkb')&&u.ast==='wait'));
  if(fw.length&&ME==='admin')h+='<details class="apv" open><summary><h3>تأیید کاربران</h3><span class="cnt">'+fa(fw.length)+' در انتظار</span></summary><div class="apv-list">'+fw.map(u=>'<details class="apv-i'+(fw.length<=3?'" open="':'')+'"><summary><span class="nm">'+esc(u.name)+'</span><span class="rl">'+ROLES[u.role]+'</span><span class="st">در انتظار بررسی</span></summary><div class="apv-b"><div class="res">'+dumpUser(u)+'</div><div class="apv-bar" data-u="'+u.id+'"><button class="cta sm" data-a="uask" data-k="userok" data-u="'+u.id+'">تأیید</button><button class="gh sm bad" data-a="uask" data-k="userno" data-u="'+u.id+'">رد</button></div></div></details>').join('')+'</div></details>';
  
  const q=queueCases();
  const current=S.qsvc||'all';
  const services=['all',...Object.keys(SV).filter(canSee)];
  h+='<h3>کارتابل ('+fa(q.length)+')</h3><nav class="tabs" aria-label="خدمات کارتابل">'+services.map(k=>
   '<button class="'+(current===k?'on':'')+'" data-a="qtab" data-s="'+k+'">'+'<span class="tl">'+(k==='all'?'همه خدمات':SV[k].t)+'</span><b class="tc">'+fa(q.filter(c=>k==='all'||c.svc===k).length)+'</b></button>').join('')+'</nav><div class="list">'+
   (q.filter(c=>current==='all'||c.svc===current).map(row).join('')||'<p class="muted">کاری در صف نیست.</p>')+'</div>'}
 if(t==='all')h+='<div class="list">'+(DB.cases.filter(c=>canSee(c.svc)).slice().reverse().map(row).join('')||'<p class="muted">پرونده‌ای نیست.</p>')+'</div>';
 if(t==='calls'&&canSee('call'))h+='<div class="list">'+DB.calls.map(c=>'<div class="row"><span>'+esc(c.title)+'، '+esc(fa(c.code))+'</span><em>'+esc(c.who)+'، مهلت '+esc(c.dl)+'، '+fa(DB.cases.filter(x=>x.call===c.id&&callSubmitted(x)).length)+' متقاضی</em><button class="gh" data-a="callzip" data-i="'+esc(c.id)+'">دانلود همه (ZIP)</button></div>').join('')+'</div>'+(canEdit('call')?'<div class="card"><h3>تعریف فراخوان جدید</h3>'+formHTML('call')+'<div class="bar"><button class="cta" data-a="newcall">انتشار فراخوان</button>'+FILL_BTN+'</div></div>':'');
 if(t==='subs')h+='<div class="list">'+DB.subs.map(subRow).join('')+'</div>'+(ME==='admin'?'<div class="card"><h3>ساخت کد ورود برای شرکت تابعه</h3><div class="g"><div class="fld"><label>نام شرکت</label><input id="snm" list="subl2" placeholder="از فهرست انتخاب کنید"><datalist id="subl2">'+[...new Set([...holdingNames(),...INV_MANDATORY])].map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist></div><div class="fld"><label>کد</label><input id="scd" dir="ltr"></div><div class="fld"><label>رمز شرکت</label><input id="spw" dir="ltr"></div></div><div class="mandchk"><label><input type="checkbox" id="sfore"> ثبت درخواست آینده‌پژوهی برای این شرکت الزامی است</label><label><input type="checkbox" id="sinv"> ثبت درخواست سرمایه‌گذاری برای این شرکت الزامی است</label><label><input type="checkbox" id="skbp"> ثبت درخواست دانش‌بنیان برای این شرکت الزامی است</label><label><input type="checkbox" id="stax"> ثبت درخواست اعتبار مالیاتی برای این شرکت الزامی است</label></div><div class="bar"><button class="cta" data-a="newsub">ساخت</button></div></div>':'');
 if(t==='ex')h+='<div class="list">'+(DB.experts.map(x=>'<div class="row"><span>'+esc(x.name)+'</span><em>'+(x.ok?'فعال':'در انتظار')+'</em>'+credentialButton(x,'experts')+'</div>').join('')||'<p class="muted">متخصصی نیست.</p>')+'</div>'+(ME==='admin'?'<div class="card"><h3>'+FORMS.exf.t+'</h3><p class="note">نام کاربری و رمز را به متخصص بدهید. ثبت‌نام عمومی متخصص حذف شده است.</p>'+formHTML('exf')+'<div class="bar"><button class="cta" data-a="expmake">ساخت حساب</button>'+FILL_BTN+'</div></div>':'');
 if(t==='users')h+='<div class="list">'+(DB.users.map(u=>'<div class="row"><span>'+esc(u.name)+'، '+ROLES[u.role]+'</span><em>'+fa(u.pts||0)+' امتیاز</em><button class="gh sm" data-a="dsheet" data-u="'+u.id+'">دیتاشیت شرکت</button>'+credentialButton(u,'users')+'</div>').join('')||'<p class="muted">کاربری نیست.</p>')+'</div>';
 if(t==='staff'&&ME==='admin'){h+='<div class="staff"><table><tr><th>نام</th><th>نقش</th><th>دسترسی</th></tr>'+DB.staff.map(s=>'<tr><td data-label="نام">'+esc(s.name)+(s.disabled?'، غیرفعال':'')+'</td><td data-label="نقش">'+esc(s.kind==='sup'?'ناظر اهداف':s.kind==='ceo'?'مدیرعامل':s.kind==='support'?ROLES.support:'کارشناس')+'</td><td data-label="دسترسی">'+SVCS.map(k=>{const p=(s.perm||{})[k];return p?'<span class="lvl '+(p==='expert'?'exp':p==='manager'?'mgr':'obs')+'">'+SV[k].t+' '+esc(p)+'</span> ':''}).join('')+(s.disabled?'':credentialButton(s,'staff')+(R4?
   ' <button class="gh sm" data-a="staffedit" data-u="'+esc(s.id)+'">ویرایش</button>'+
   ' <button class="gh sm bad" data-a="staffremove" data-u="'+esc(s.id)+'">غیرفعال کردن</button>':''))+'</td></tr>').join('')+'</table></div>';
  const selected=R4&&DB.staff.find(s=>!s.disabled&&s.id===S.staffEdit);
  if(selected)h+=staffEditor(selected);
  h+='<div class="card"><h3>حساب جدید کارکنان</h3><div class="g"><div class="fld"><label>نام</label><input id="sfname"></div><div class="fld"><label>نام کاربری</label><input id="sfuser" dir="ltr"></div><div class="fld"><label>رمز</label><input id="sfpw" dir="ltr"></div><div class="fld"><label>نوع</label><select id="sfkind"><option value="unit">کارشناس واحد</option><option value="ceo">مدیرعامل (مشاهده همه)</option><option value="sup">ناظر اهداف (فقط مشاهده)</option><option value="support">'+ROLES.support+'</option></select></div></div><div class="g">'+SVCS.map(k=>'<div class="fld"><label>'+SV[k].t+'</label><select data-svc="'+k+'"><option value="">ندارد</option><option value="expert">کارشناس (ویرایش)</option><option value="manager">مدیر (مشاهده)</option><option value="observer">ناظر</option></select></div>').join('')+'</div><div class="bar"><button class="cta" data-a="staffadd">ساخت حساب</button></div></div>'}
 return h+'</section>'}
function V_sup(){const subs=DB.users.filter(u=>u.role==='sub'||u.role==='kb'||u.role==='nkb');
 let h='<section class="dash"><h2>ناظر اهداف</h2><p class="note">فقط مشاهده؛ هیچ تغییری ثبت نمی‌شود.</p><div class="staff"><table><tr><th>شرکت</th><th>نقش</th><th>دانش‌بنیان شدن</th><th>سرمایه‌گذاری</th><th>تولید بار اول</th><th>سایر درخواست‌ها</th></tr>';
 for(const u of subs){const cs=DB.cases.filter(c=>fbParticipant(c,u.id));const cell=svc=>{const c=cs.filter(x=>x.svc===svc);if(!c.length)return '—';return c.map(x=>esc(stepOf(x).t)).join('، ')};const kb=cs.some(c=>c.svc==='kbp');
  h+='<tr><td data-label="شرکت">'+esc(u.name)+'</td><td data-label="نقش">'+ROLES[u.role]+'</td><td data-label="دانش‌بنیان شدن">'+(u.role==='kb'?'دانش‌بنیان است':kb?cell('kbp'):'درخواست نداده')+'</td><td data-label="سرمایه‌گذاری">'+cell('inv')+'</td><td data-label="تولید بار اول">'+cell('fb')+'</td><td data-label="سایر درخواست‌ها">'+cs.filter(c=>!['kbp','inv','fb'].includes(c.svc)).map(c=>esc(SV[c.svc].t+' : '+stepOf(c).t)).join('، ')+'</td></tr>'}
 return h+'</table></div></section>'}
function V_exp(){const x=EX();if(!x.ok)return '<section class="box"><h2>حساب فعال نیست</h2><p>حساب متخصص را نواکو می‌سازد. اگر رمز دارید از صفحه ورود استفاده کنید.</p></section>';
 const cs=DB.cases.filter(c=>(c.team||[]).includes(x.id)&&(!S.c||S.c===c.id));let h='<section class="dash"><h2>پرونده‌های نیازسنجی من</h2>';
 for(const c of cs){const s=stepOf(c),u=DB.users.find(y=>y.id===c.uid),done=(c.xs[s.id]||{})[x.id];
  h+='<div class="card"><h3>'+esc(caseTitle(c))+'، '+esc(u&&u.name)+'</h3><p>مرحله فعلی: '+esc(s.t)+(c.meet&&c.meet[s.id]?'، '+meetTxt(c.meet[s.id]):'')+'</p>'+(s.k==='meet'&&c.meet&&c.meet[s.id]?((c.ready||{})[x.id]?'<p class="ok">آمادگی شما ثبت شد</p>':'<button class="cta" data-a="xready" data-c="'+c.id+'">اعلام آمادگی برای جلسه</button>'):'')+(s.a==='x'&&!done?'<div data-c="'+c.id+'">'+formHTML(s.f,null,null,{user:u,lock:true})+'<div class="bar"><button class="cta" data-a="xsend" data-c="'+c.id+'">ارسال</button>'+FILL_BTN+'</div></div>':s.a==='x'?'<p class="ok">ارسال شد</p>':'')+'</div>'}
 return h+(cs.length?'':'<p class="muted">هنوز در تیمی قرار نگرفته‌اید.</p>')+'</section>'}
function wrapFlowDoc(html){const parts=String(html||'').split(/(?=<h2\b)/i).filter(Boolean);if(parts.length<2)return html;
 return parts.map((block,i)=>{const m=block.match(/^<h2[^>]*>([\s\S]*?)<\/h2>([\s\S]*)$/i);if(!m)return block;const title=m[1].replace(/<[^>]+>/g,'').trim()||('بخش '+fa(i+1));return '<div class="flow-g" data-flow="'+i+'"><button type="button" class="flow-sum" data-a="flowtog">'+esc(title)+'</button><div class="flow-body">'+m[2]+'</div></div>'}).join('')}
function V_flow(){return '<section class="flow"><div class="ch"><h1>نواکو — نقشه استفاده و فرایندها</h1></div>'+wrapFlowDoc(FLOWDOC)+'</section>'}

let CAL=null;
function openCal(inp){CAL={inp};pkOpenDate(inp)}
function paintCal(){if(PK.kind==='date')pkPaintDate()}
function closeCal(){if(PK.el)pkClose(true);CAL=null}

function prog(box){paintWordCounts(box);const ds=[...box.querySelectorAll('.fld[data-req="1"]')].filter(d=>!d.hidden);const v=readF(box);const ok=ds.filter(d=>{const x=v[d.dataset.fk];return Array.isArray(x)?x.length||x.some(r=>r&&r.some&&r.some(Boolean)):x}).length;const p=ds.length?Math.round(ok/ds.length*100):100;const e=box.querySelector('.fp');if(e){e.querySelector('i').style.width=p+'%';e.querySelector('small').textContent='پیشرفت این فرم: '+fa(p)+'٪، ذخیره خودکار'}}
let _t;document.addEventListener('input',()=>{clearTimeout(_t);_t=setTimeout(autosave,400)});
document.addEventListener('change',()=>{clearTimeout(_t);_t=setTimeout(autosave,50)});
function autosave(){$$('.frm').forEach(prog);refreshCommitment();const u=U();
 if(S.v==='case'){const c=DB.cases.find(x=>x.id===S.c),b=$('.act .frm');if(c&&b&&stepOf(c).a==='u'&&b.dataset.f!=='txHandoff'&&b.dataset.f!=='fb3'){c.dr=c.dr||{};if(c.cur==='c6'){c.proposalDrafts=c.proposalDrafts||{};c.proposalDrafts[b.dataset.f]=readF(b);c.proposalDraftMode=b.dataset.f}else c.dr[c.cur]=readF(b);if(c.cur==='c5'&&$('#call-workbook')?.dataset.bid)c.callWorkbook=$('#call-workbook').dataset.bid;save()}}
 else if(S.v==='prof'&&u&&u.fst!=='rej'&&$('.frm')){u.prof=u.prof||{};u.prof.dr=readF($('.frm'));save()}
 else if(S.v==='s2gate'&&u&&$('.frm')){u.s2dr=readF($('.frm'));save()}}

const A={

 routeback:goBack,
 inbox:()=>{if(ME)go('inbox')},
 ibf:e=>go('inbox',{ibf:e.dataset.f,ibs:S.ibs}),
 ibs:e=>go('inbox',{ibf:S.ibf,ibs:e.dataset.o}),
 readall:()=>{inboxItems().forEach(n=>n.read=true);save();render()},
 readmsg:e=>{
  const message=inboxItems().find(item=>item.id===e.dataset.i);
  if(!message)return;
  message.read=!message.read;save();render();
 },
 rank:()=>{if(canRank())go('rank')},
 sms:()=>{if(ME==='admin')go('sms')},
 smssave:()=>{if(ME!=='admin')return;const cfg=smsCfg();$$('[data-sms]').forEach(el=>{const [g,k]=el.dataset.sms.split(':');if(g==='ev')cfg.events[k]=el.checked;else if(g==='to')cfg.to[k]=el.checked;else if(g==='period')cfg.period=el.value});save();toast('تنظیمات پیامک ذخیره شد');render()},
 smsscorenow:()=>{if(ME!=='admin')return;const n=logPeriodicScores(new Date(),true);toast(n?fa(n)+' پیامک امتیاز ثبت شد':'شرکت تابعه‌ای برای ارسال نیست');render()},
 requests:()=>{if(ME)go('requests')},
 support:()=>go('support'),
 supportthread:e=>{
  const thread=DB.chats[e.dataset.i];
  if(!thread || (!isSupport() && thread.uid!==ME))return;
  inboxItems().filter(n=>n.threadId===thread.id).forEach(n=>{n.read=true});
  save();go('support',{thread:thread.id});
 },
 supportsend:()=>{
  if(!ME)return;
  const text=$('#support-message')?.value.trim();
  if(!text)return toast('متن پیام لازم است');
  let thread=DB.chats[S.thread];
  if(thread && !isSupport() && thread.uid!==ME)return;
  if(!thread){
   if(isSupport())return;
   const topic=$('#support-topic').value;
   if(topic!=='general' && !(ACCESS[U()?.role]||[]).includes(topic))return;
   thread={id:id('chat'),uid:ME,topic,messages:[]};
   DB.chats[thread.id]=thread;
  }
  const author=account()?.name || 'نواکو';
  thread.messages.push({id:id('reply'),by:author,support:isSupport(),text,at:now()});
  const recipients = isSupport() ? [thread.uid] : DB.staff.filter(s=>s.kind==='support').map(s=>'s:'+s.id);
  recipients.forEach(uid=>supportNotice(uid,thread,author,text));
  save();go('support',{thread:thread.id});
 },
 account:()=>{if(ME)go('account')},
 points:()=>{if(U())go('points')},
 accountedit:()=>{if(account())go('accountedit')},
 accountsave:()=>{
  const u=account();
  if(!u)return;
  const values=Object.fromEntries($$('[data-edit]').map(el=>[el.dataset.edit,el.value.trim()]));
  const name=values.name || values.co_name;
  if(!name)return toast('نام لازم است');
  for(const [key,value] of Object.entries(values)){
   if(/mob$/.test(key)&&value&&!/^09\d{9}$/.test(en(value)))return toast('شماره همراه ۱۱ رقمی با ۰۹');
   if(/mail$/.test(key)&&value&&!/^\S+@\S+\.\S+$/.test(value))return toast('ایمیل معتبر نیست');
  }
  u.name=name;
  if (U()) {
   u.reg ||= {};
   u.reg.name=name;
   repoSet(u,'name',name,'ویرایش حساب');
   for(const [key,value] of Object.entries(values)){
    const alias=REG_REV[key];
    if(alias || Object.hasOwn(u.reg,key))u.reg[alias||key]=value;
    for(const data of [u.s2d,u.prof?.d]) if(data && Object.hasOwn(data,key))data[key]=value;
    if(value)repoSet(u,key,value,'ویرایش حساب');
    else if(u.repo)delete u.repo[key];
    if(alias){
     if(value)repoSet(u,alias,value,'ویرایش حساب');
     else if(u.repo)delete u.repo[alias];
    }
   }
   if(u.s2d?.ceo?.[0]){
    const nameColumn=ceoColumn('ceo_name');
    const phoneColumn=ceoColumn('ceo_mob');
    const ceo=u.s2d.ceo[0];
    if(nameColumn>=0)ceo[nameColumn]=values.ceo_name;
    if(phoneColumn>=0)ceo[phoneColumn]=values.ceo_mob;
    repoSet(u,'ceo',u.s2d.ceo,'ویرایش حساب');
   }
  }
  save();go('account');
 },
 password:()=>{if(account()||ME==='admin')go('password')},
 passwordsave:()=>{
  const u=account(), password=$('#pw-new')?.value;
  if(!u)return toast('تغییر رمز مدیر اصلی فقط در نسخه سرور ممکن است');
  if($('#pw-current')?.value!==u.pw)return toast('رمز فعلی درست نیست');
  if(password.length<6||password!==$('#pw-confirm').value)return toast('رمز جدید و تکرار آن باید یکسان و حداقل ۶ نویسه باشند');
  setPassword(u,password);save();go('account');toast('رمز تغییر کرد');
 },
 credentials:e=>{if(ME==='admin')go('credentials',{kind:e.dataset.kind,u:e.dataset.u})},
 credentialreset:()=>{
  if(ME!=='admin')return;
  const u=credentialAccount(), password=$('#reset-password')?.value;
  if(!u||!password||password.length<6)return toast('رمز جدید باید حداقل ۶ نویسه باشد');
  setPassword(u,password);save();render();toast('رمز تغییر کرد');
 },
 termsopen:()=>{const d=$('#terms-dialog');if(!d)return;d.showModal();d.scrollTop=0;$('#terms-title')?.focus({preventScroll:true});requestAnimationFrame(()=>{d.scrollTop=0})},
 termsread:()=>{
  S.termsSeen=true;
  $('#terms-dialog')?.close();
  $('#terms-accept').disabled=false;
  $('#terms-accept').focus();
 },
 termsactivate:()=>{
  const x=EX();
  if(!x?.termsPending||!termsAccepted())return toast('قوانین و مقررات را مطالعه و بپذیرید');
  x.terms=termsReceipt();
  delete x.termsPending;
  notify(x.id,'ثبت‌نام','حساب متخصص فعال شد.',undefined,'account');
  save();go('exp');
 },
 qtab:e=>go('admin',{t:'q',qsvc:e.dataset.s}),
 callzip:async e=>{
  try{await downloadCall(e.dataset.i)}catch(error){toast('ساخت فایل ZIP انجام نشد');console.error(error)}
 },

 home:()=>go('home'),login:()=>go('login'),flow:()=>go('flow',{prev:S.v}),back:()=>{const s=ST();if(s&&s.kind==='sup')return go('sup');if(ME==='admin'||s)return go('admin');go(U()?'dash':'home')},
 adminlogin:()=>TEST_MODE?(()=>{const p=prompt('رمز کارشناس نواکو (نمایشی: admin)');if(p==='admin'){setMe('admin');go('admin')}else if(p!==null)toast('رمز اشتباه است')})():adminLoginRelease(),
 pick:e=>{const r=e.dataset.r;r==='sub'?go('sub'):go('reg',{role:r})},
 fill:e=>{if(!TEST_MODE)return;const r=e.closest('[data-c]')||e.closest('.act')||e.closest('.card')||e.closest('section');const f=r&&r.querySelector('.frm');if(f){sample(f);bindSelFull(f);refreshCommitment()}},
 regsend:()=>{const v=check($('.frm'));if(!v)return;if(!termsAccepted())return toast('قوانین و مقررات را مطالعه و بپذیرید');if(DB.users.some(u=>u.user===v.user)||DB.experts.some(x=>x.user===v.user)||DB.staff.some(s=>s.user===v.user))return toast('این نام کاربری قبلاً ثبت شده');S.vals=v;S.termsChecked=true; const terms=termsReceipt();if(!TEST_MODE)['o1','o2'].forEach(k=>OTP_CODES[k]=String(10000+Math.floor(Math.random()*90000)));const otpSms=sendSms(null,'کد تأیید ثبت‌نام',TEST_MODE?'کد تأیید نسخه نمایشی':'کدهای تأیید ارسال شد',{mobile:S.role==='fac'?[v.mob]:[v.mob2].filter(Boolean)});save();go('otp',{role:S.role,vals:v,terms,otpSms:otpSms.id,cap:String(Math.floor(10000+Math.random()*89999)),subCode:S.subCode,lockKeys:S.lockKeys})},
 otpok:()=>{const ids=S.role==='fac'?['o1','o2']:['o1'];if(ids.some(i=>en($('#'+i).value)!==(TEST_MODE?'1234':OTP_CODES[i])))return toast(TEST_MODE?'کد تأیید اشتباه است (نمایشی: ۱۲۳۴)':'کد تأیید اشتباه است');if(en($('#oc').value)!==String(S.cap))return toast('کپچا اشتباه است');
  const v=S.vals;if(!S.terms)return go('reg',{role:S.role,vals:v,subCode:S.subCode,lockKeys:S.lockKeys});if(DB.users.some(u=>u.user===v.user)||DB.experts.some(x=>x.user===v.user)||DB.staff.some(s=>s.user===v.user))return toast('این نام کاربری قبلاً ثبت شده');if(S.subCode&&DB.subs.find(s=>s.code===S.subCode)?.used)return toast('این کد یک‌بارمصرف قبلاً استفاده شده است');const u={id:id('u'),role:S.role,name:v.name,user:v.user,pw:v.pw,reg:v,pts:0,prof:{},repo:{},terms:S.terms};DB.users.push(u);remember(u,v,'ثبت‌نام',true);setMe(u.id);pts(u,20,'ثبت‌نام');
  if(S.subCode){const s=DB.subs.find(x=>x.code===S.subCode);if(s){s.used=1;s.uid=u.id;if(s.fore||s.inv||s.kbp||s.tax)u.mand={fore:s.fore?1:0,inv:s.inv?1:0,kbp:s.kbp?1:0,tax:s.tax?1:0}}}const otpSms=DB.sms.find(m=>m.id===S.otpSms);if(otpSms){otpSms.uid=u.id;inboxFromSms(otpSms)}notify(u.id,'ثبت‌نام','حساب شما ساخته شد.',undefined,'account');save();go('dash')},
 sublogin:()=>{const s=DB.subs.find(x=>x.name===$('#sq').value.trim());if(!s)return toast(holdingNames().includes($('#sq').value.trim())?'برای این شرکت هنوز کد ورود صادر نشده؛ با کارشناس نواکو تماس بگیرید':'شرکت پیدا نشد؛ از فهرست انتخاب کنید');if(en($('#sc').value)!==s.code||en($('#sp').value)!==s.pw)return toast('کد یا رمز شرکت اشتباه است');if(s.used)return toast('این کد یک‌بارمصرف است و قبلاً استفاده شده. با نام کاربری وارد شوید.');go('reg',{role:'sub',subCode:s.code,vals:{name:s.name},lockKeys:['name']})},
 dologin:()=>{rememberLogin();const a=$('#lu').value.trim(),b=$('#lp').value;const u=DB.users.find(x=>x.user===a&&x.pw===b);if(u){setMe(u.id);return go('dash')}const x=DB.experts.find(y=>y.user===a&&y.pw===b);if(x){setMe(x.id);return go(x.termsPending?'terms':'exp')}const s=DB.staff.find(y=>y.user===a&&y.pw===b);if(s){setMe('s:'+s.id);return go(defaultRoute())}toast('نام کاربری یا رمز اشتباه است')},
 theme:()=>{const t=themeNow()==='dark'?'light':'dark';try{localStorage.setItem('nv-theme',t)}catch(e){}applyTheme(t);render()},out:()=>{sfx('logout',.4);routeStates.clear();routeSession=Math.random().toString(36).slice(2);setMe(null);go('home')},dash:()=>go('dash'),
 prof:()=>go('prof'),
 correctFaculty:async e=>{
  const u=U(),reg=check($('.frm[data-f=regf]')),profile=check($('.frm[data-f=pfac]'));
  if(!reg||!profile||u?.fst!=='rej')return;
  reg.mob=en(reg.mob);
  if(!R4){
   u.reg=reg;u.name=reg.name;u.prof.d=profile;u.fst='wait';delete u.fnote;
   remember(u,{...reg,...profile},'اصلاح پروفایل',false);save();return go('wait');
  }
  e.disabled=true;
  try{
   const body={reg,profile,version:u.version};
   if(reg.mob!==u.vmob||reg.mail!==u.reg.mail){
    const panel=$('#correctCodes'),binding=JSON.stringify([reg.mob,reg.mail]);
    if(panel.dataset.binding!==binding){
     const result=await r4Request('/otp',{method:'POST',body:{role:'fac',contacts:{mob:reg.mob,mail:reg.mail}}});
     panel.dataset.binding=binding;panel.dataset.challenge=result.challenge;
     panel.innerHTML=['کد پیامک','کد ایمیل','کپچا '+result.captcha.join(' + ')].map((label,i)=>'<label class="fld">'+label+' '+esc(result.codes?.[i]||'')+'<input inputmode="numeric" id="cor'+i+'"></label>').join('')+'<button class="gh" data-a="retryCorrection">ارسال مجدد</button>';
     return $('#cor0').focus();
    }
    Object.assign(body,{challenge:panel.dataset.challenge,codes:[en($('#cor0').value),en($('#cor1').value)],captcha:en($('#cor2').value)});
   }
   await r4Request('/faculty/correct',{method:'POST',body});
   await r4Refresh();go('wait');
  }catch(error){r4Error(error)}finally{e.disabled=false}
 },
 retryCorrection:()=>{delete $('#correctCodes').dataset.binding;$('.cta[data-a=correctFaculty]').click()},
 profsave:()=>{const u=U(),v=check($('.frm'));if(!v)return;u.prof=u.prof||{};u.prof.d=v;u.prof.done=1;u.prof.s1=1;u.prof.s2=1;remember(u,v,'پروفایل',false);if(u.role==='fac'){u.fst='wait';notify('admin','بررسی ثبت‌نام',u.name);pts(u,40,'تکمیل پروفایل');save();confirmSave('درخواست شما برای بررسی نزد کارشناس نواکو است');return go('wait')}pts(u,40,'تکمیل پروفایل');save();confirmSave('پروفایل شما به‌روز شد');go('dash')},
 callprof:()=>{const u=U(),v=check($('.frm'));if(!v)return;u.prof=u.prof||{};u.prof.d=Object.assign(u.prof.d||{},v);u.prof.done=1;u.prof.s2=1;remember(u,v,'پروفایل فراخوان',false);save();confirmSave('اکنون می‌توانید در فراخوان‌ها اعلام آمادگی کنید');go('calls',{selected:S.selected})},
 start:e=>{const u=U(),k=e.dataset.s;if(!u||!ACCESS[u.role]?.includes(k))return toast('این خدمت برای حساب شما در دسترس نیست');if((u.role==='kb'||u.role==='nkb')&&(u.ast==='wait'||u.ast==='rej'))return toast(u.ast==='wait'?'ثبت درخواست پس از تأیید اطلاعات اولیه شرکت توسط نواکو امکان‌پذیر است':'اطلاعات اولیه شرکت تأیید نشده است. پس از اصلاح و ارسال دوباره می‌توانید درخواست ثبت کنید');if(k==='fore'&&DB.cases.some(c=>c.uid===u.id&&c.svc==='fore'))return toast('برای آینده‌پژوهی قبلاً درخواست ثبت شده است');const c=caseNew(u.id,k);go('case',{c:c.id})},
 previewCalls:()=>go('calls',{draft:readF($('.frm'))}),
 returnRegistration:()=>go('s2gate',{draft:S.draft}),
 calls:()=>go('calls'),plist:()=>go('plist'),myshop:()=>go('myshop'),orders:()=>go('orders'),
 apply:e=>{const u=U();
  if(u.role==='kb'&&!u.s2)return go('s2gate',{draft:S.draft});
  if(u.role==='kb'&&u.ast==='wait')return toast('پس از تأیید نواکو می‌توانید در فراخوان شرکت کنید');
  if(u.role==='nkb')return toast('شرکت غیر دانش‌بنیان در فراخوان شرکت نمی‌کند');if(u.role==='fac'&&!u.prof?.done)return go('prof');if(u.role==='fac'&&u.fst!=='ok')return toast('پس از تأیید نواکو می‌توانید در فراخوان شرکت کنید');if(u.role==='kb'&&!(u.prof&&u.prof.done))return go('calls',{complete:true,selected:e.dataset.c});const c=caseNew(u.id,'call',{call:e.dataset.c});go('case',{c:c.id})},
 preqgo:()=>go('order',{p:S.p}),
 orderok:()=>{const u=U(),p=DB.plans.find(x=>x.id===S.p);if(!p)return;const note=$('#onote')?$('#onote').value.trim():'';const c=caseNew(u.id,'preq',{plan:p.id,orderNote:note});if(!R4)c.log.push({s:'q1',who:u.name,txt:'درخواست «'+p.t+'»'+(note?' — '+note:''),at:now()});save();toast('درخواست ثبت شد');go('orders')},
 pdp:e=>go('pdp',{p:e.dataset.p||S.p,si:0}),
 pedit:e=>go('pedit',{p:e.dataset.p}),
 psave:()=>{const p=DB.plans.find(x=>x.id===S.p),v=check($('.frm'));if(!p||!v)return;p.d=v;p.t=v.title||p.t;remember(U(),v,'فروشگاه',false);save();confirmSave('محصول در فروشگاه من به‌روز شد');go('myshop')},
 flowtog:e=>{const g=e.closest('.flow-g');if(g)g.classList.toggle('on')},
 pdel:e=>{const p=DB.plans.find(x=>x.id===e.dataset.p);if(!e.dataset.p)return;if(p&&U()&&p.uid!==U().id&&ME!=='admin')return;DB.gone=DB.gone||{};DB.gone.plans=DB.gone.plans||[];DB.gone.plans.push(e.dataset.p);DB.plans=DB.plans.filter(x=>x.id!==e.dataset.p);save();toast('حذف شد');go(U()&&U().role==='kb'?'myshop':'plist')},
 slide:e=>go('pdp',{p:S.p,si:+e.dataset.i}),
 slidenav:e=>{const p=DB.plans.find(x=>x.id===S.p);const n=Math.max(mediaList(p&&p.d).length,1);let i=(S.si||0)+(+e.dataset.dir||1);if(i<0)i=n-1;if(i>=n)i=0;go('pdp',{p:S.p,si:i})},
 shopscroll:e=>{const t=e.closest('.pshop-row').querySelector('.pshop-track');if(t)t.scrollBy({left:(e.dataset.dir==='n'?-1:1)*240})},
 case:e=>go('case',{c:e.dataset.c}),
 ufrm:async e=>{
  const c=currentCase(),s=stepOf(c),box=$('.act .frm');
  if(!s||s.a!=='u'||s.k!=='form'||!fbParticipant(c,ME)||!box)return toast('این فرم را فقط متقاضی پر می‌کند');
  const v=check(box);if(!v)return;
  const fid=box.dataset.f,actor=U();
  const finish=()=>{
   c.d[s.id]=v;
   if(s.id==='c5'&&$('#call-workbook')?.dataset.bid)c.callWorkbook=$('#call-workbook').dataset.bid;
   if(s.id!=='c6'&&fid!=='fb3')remember(actor,v,FORMS[fid]?.t||s.t,false);
   const big=['kbmain','tcq','pfac','pcom','inv','fo1','fo_epc','fo_prod','fo_inv','regs2','kbsup','tx3'].includes(fid);
   pts(actor,big?40:20,'ارسال فرم');
   const file=firstFile(v);
   adv(c,s.auto?s.auto(v):null,actor.name,'فرم ارسال شد',{file:file||''});confirmSave(nextHint(c,s));render();
  };
  if(fid==='txHandoff'){
   // Production needs server-side identity, secure secret delivery, audit and KMS.
   e.disabled=true;
   try{
    if(v.etebar_secret===v.etebar_pw)throw Error('Use a distinct handoff passphrase');
    const cipher=await sealEtebar(c,v);
    const active=currentCase();
    if(ME!==actor.id||active?.id!==c.id||active.cur!==s.id)return;
    active.etebarCipher=cipher;
    delete active.d[s.id];if(active.dr)delete active.dr[s.id];
    adv(active,null,actor.name,'اطلاعات ورود رمزگذاری شد');render();
   }catch{toast('ثبت امن انجام نشد. از رمز ارسال جداگانه و مرورگر سازگار استفاده کنید.')}
   finally{e.disabled=false}
   return;
  }
  if(s.eitherParty&&R4){finish();return} // R4 API checks the version transactionally.
  if(s.eitherParty){
   const submit=()=>{
    const saved=storedDB().db.cases.find(x=>x.id===c.id);
    if(!saved||saved.cur!==s.id||!fbParticipant(saved,ME)){syncPlatform();return toast('فرم در این مرحله قابل ثبت نیست')}
    c.fbCounterparty=saved.fbCounterparty;c.form3SubmittedBy=ME;finish();
   };
   if(navigator.locks){await navigator.locks.request('novaco-fb3-'+c.id,submit);return}
   submit();return;
  }
  finish();
 },
 udec:e=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c),o=s.o[+e.dataset.i];const u=DB.users.find(x=>x.id===c.uid);if(!fbParticipant(c,ME)&&!guard(c.svc))return;adv(c,o[1],!fbParticipant(c,ME)?novacoName()+' (به‌جای کاربر)':U()?.name||'',o[0]);if(fbParticipant(c,ME))pts(U(),10,'پاسخ');render()},
 uvid:()=>{const c=DB.cases.find(x=>x.id===S.c),u=DB.users.find(x=>x.id===c.uid);if(!fbParticipant(c,ME)&&!guard(c.svc))return;adv(c,null,!fbParticipant(c,ME)?novacoName()+' (به‌جای کاربر)':U()?.name||'','ویدیو دیده شد');if(u&&ME===u.id)pts(u,10,'آموزش');render()},
 chatsend:()=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c);const t=$('#chatt').value.trim();const f=$('#chatf');const file=f&&f.dataset.bid?f.dataset.bid:(f&&f.dataset.fn)||'';if(!t&&!file)return toast('متن یا فایل لازم است');c.thread=c.thread||{};c.thread[s.id]=c.thread[s.id]||[];const by=(ME==='admin'||ST())?'n':'u';if(by==='n'?!guard(c.svc):!fbParticipant(c,ME))return;c.thread[s.id].push({by,t,at:now(),file:file||''});if(by==='n')caseApplicantIds(c).forEach(uid=>notify(uid,caseTitle(c),t||'پیوست جدید',c.id));else ['admin',...DB.staff.filter(x=>x.perm?.[c.svc]==='expert').map(x=>'s:'+x.id)].forEach(uid=>notify(uid,caseTitle(c),t||'پیوست جدید',c.id));save();render()},
 admin:()=>go('admin',{t:S.t}),atab:e=>e.dataset.t==='sms'?A.sms():go('admin',{t:e.dataset.t}),acase:e=>go('acase',{c:e.dataset.c,t:S.t,qsvc:S.qsvc}),expcase:e=>go('exp',{c:e.dataset.c}),
 mset:()=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c);if(!guard(c.svc))return;const d=$('#md').value.trim();const tm=readTR(document.querySelector('.act')||document);if(!d)return toast('تاریخ را از تقویم انتخاب کنید');if(!tm)return toast('بازه ساعت را کامل کنید');if(tm.slice(0,5)>=tm.slice(6))return toast('ساعت پایان باید بعد از ساعت آغاز باشد');const note=$('#anote')?$('#anote').value.trim():'';c.meet[s.id]={d,tm,pl:$('#mp')?$('#mp').value.trim():'',note};c.log.push({s:s.id,who:novacoName(),txt:'زمان جلسه: '+d+' '+tm+(note?' — '+note:''),at:now()});new Set([...caseApplicantIds(c),...(c.team||[])]).forEach(uid=>notify(uid,caseTitle(c),'زمان جلسه: '+d+'، '+tm,c.id,'meet'));save();toast('زمان و توضیح جلسه برای شرکت نمایش داده می‌شود');render()},
 ado:()=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c);if(!guard(c.svc))return;const nt=$('#anote')?$('#anote').value.trim():'',fl=$('#afile')&&$('#afile').dataset.bid;adv(c,null,novacoName(),nt||(s.k==='meet'?'جلسه برگزار شد':'انجام شد'),{file:fl||($('#afile')&&$('#afile').dataset.fn)||''});render()},
 adec:e=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c);if(!guard(c.svc))return;const o=s.o[+e.dataset.i];
  if(s.k==='review')$$('.xs[data-x]').forEach(d=>{const x=DB.experts.find(y=>y.id===d.dataset.x);if(x){x.sc=x.sc||[];x.sc.push({s:+en(d.querySelector('select').value)||5,m:d.querySelector('input').value})}});
  adv(c,o[1],novacoName(),o[0]+($('#anote')&&$('#anote').value.trim()?' — '+$('#anote').value.trim():''),{file:$('#afile')&&($('#afile').dataset.bid||$('#afile').dataset.fn)||''});render()},
 afrm:e=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c);if(!guard(c.svc))return;const v=check($('.act .frm'));if(!v)return;c.d[s.id]=v;const u=DB.users.find(x=>x.id===c.uid);if(u&&!isStaffStep(s)&&!isStaffForm(s.f))remember(u,v,'نواکو',false);adv(c,null,novacoName(),'ثبت شد');confirmSave(nextHint(c,s));render()},
 ateam:()=>{const c=DB.cases.find(x=>x.id===S.c);if(!guard(c.svc))return;c.team=$$('.tm:checked').map(i=>i.value);if(!c.team.length)return toast('حداقل یک متخصص انتخاب کنید');c.link=$('#glink').value.trim();adv(c,null,novacoName(),'تیم تشکیل شد: '+c.team.map(x=>{const e=DB.experts.find(y=>y.id===x);return e?e.name:''}).join('، '));render()},
 xsend:e=>{const x=EX(),c=DB.cases.find(y=>y.id===e.dataset.c),s=stepOf(c),box=e.closest('div[data-c]').querySelector('.frm'),v=check(box);if(!v)return;c.xs[s.id]=c.xs[s.id]||{};c.xs[s.id][x.id]=v;const file=Object.values(v).find(z=>typeof z==='string'&&DB.blobs&&DB.blobs[z]);c.log.push({s:s.id,who:x.name,txt:'ارسال شد',at:now(),file:file||''});if(c.team.every(t=>c.xs[s.id][t]))adv(c,null,'تیم متخصصین','همه متخصصین ارسال کردند');save();render()},
 expmake:()=>{if(ME!=='admin')return toast('فقط مدیر اصلی');const v=check($('.frm'));if(!v)return;if(DB.users.some(u=>u.user===v.user)||DB.experts.some(x=>x.user===v.user)||DB.staff.some(s=>s.user===v.user))return toast('این نام کاربری قبلاً ثبت شده');const name=[v.honorific,v.title_prefix,v.name].filter(Boolean).join(' ');DB.experts.push({id:id('x'),name,user:v.user,pw:v.pw,d:v,ok:true,sc:[],termsPending:true});save();toast('حساب متخصص ساخته شد');render()},
 newcall:()=>{if(!canEdit('call'))return guard('call');const v=check($('.frm'));if(!v)return;DB.calls.push({id:id('cl'),title:v.call_title||v.title||'',code:v.code,who:v.who,dl:v.dl,desc:v.desc,poster:v.poster,rfp:v.rfp});save();toast('فراخوان منتشر شد');render()},
 editSub:e=>go('admin',{t:'subs',editSub:e.dataset.code}),
 saveSub:e=>updateSub(e,false),
 archiveSub:e=>updateSub(e,true),
 exportSheet,
 printSheet:()=>window.print(),
 newsub:()=>{if(ME!=='admin')return;const n=$('#snm').value.trim(),c=en($('#scd').value),p=en($('#spw').value);if(!n||!c||!p)return toast('هر سه مورد لازم است');DB.subs.push({name:n,code:c,pw:p,uid:null,used:0,fore:!!$('#sfore')?.checked,inv:!!$('#sinv')?.checked,kbp:!!$('#skbp')?.checked,tax:!!$('#stax')?.checked});save();render()},
 s2next:()=>{if(check($('.frm'),true))s2Page(true)},
 s2prev:()=>s2Page(false),
 s2save:()=>{const u=U(),v=check($('.frm'));if(!v)return;if(u.role==='sub'){for(const k of ['fin_y1','fin_y2']){if(!pdfOrZipFile(v[k])){const d=$('.fld[data-fk="'+k+'"]');if(d){d.classList.add('bad');const er=d.querySelector('.er');if(er)er.textContent='فایل باید PDF یا ZIP باشد'}return toast('فایل باید PDF یا ZIP باشد')}}}S.draft=v;u.s2d=v;u.s2=1;u.prof=u.prof||{};u.prof.s2=1;remember(u,v,'اطلاعات شرکت',false);pts(u,30,'اطلاعات شرکت');if(u.role==='kb'||u.role==='nkb'){u.ast='wait';notify('admin','بررسی ثبت‌نام',u.name);save();confirmSave('درخواست شما برای بررسی نزد کارشناس نواکو است');return go('wait')}save();confirmSave('اکنون می‌توانید خدمات داشبورد را شروع کنید');go('dash')},
 userok:e=>{if(ME!=='admin')return;const u=DB.users.find(x=>x.id===e.dataset.u);if(!u)return;if(u.role==='fac')u.fst='ok';else u.ast='ok';notify(u.id,'نتیجه بررسی ثبت‌نام','حساب شما تأیید شد.',undefined,'account');save();toast('تأیید شد');render()},
 uask:e=>{if(ME!=='admin')return;const id=e.dataset.u,k=e.dataset.k,bar=e.closest('.apv-bar');if(!bar)return;const ok=k==='userok';bar.classList.add('ask');bar.innerHTML='<p class="q">'+(ok?'آیا از تأیید این کاربر مطمئن هستید؟':'آیا از رد این کاربر مطمئن هستید؟')+'</p>'+(ok?'':'<textarea class="rn" rows="2" placeholder="دلیل رد (اختیاری؛ برای کاربر ارسال می‌شود)"></textarea>')+'<div class="btns"><button class="'+(ok?'cta':'cta bad')+' sm" data-a="'+k+'" data-u="'+esc(id)+'">'+(ok?'بله، تأیید شود':'بله، رد شود')+'</button><button class="gh sm" data-a="uback" data-u="'+esc(id)+'">انصراف</button></div>'},
 uback:e=>{const bar=e.closest('.apv-bar');if(!bar)return;const id=e.dataset.u;bar.classList.remove('ask');bar.innerHTML='<button class="cta sm" data-a="uask" data-k="userok" data-u="'+esc(id)+'">تأیید</button><button class="gh sm bad" data-a="uask" data-k="userno" data-u="'+esc(id)+'">رد</button>'},
 userno:e=>{if(ME!=='admin')return;const u=DB.users.find(x=>x.id===e.dataset.u);if(!u)return;const note=(e.closest('.apv-bar')?.querySelector('.rn')?.value||'').trim();if(u.role==='fac'){u.fst='rej';u.fnote=note}else{u.ast='rej';u.anote=note}notify(u.id,'نتیجه بررسی ثبت‌نام','حساب شما تأیید نشد.'+(note?' '+note:''),undefined,'account');save();render()},
 dsheet:e=>go('dsheet',{u:e.dataset.u,t:S.t}),
 staffadd:()=>{if(ME!=='admin')return;const name=$('#sfname').value.trim(),user=$('#sfuser').value.trim(),pw=$('#sfpw').value.trim(),kind=$('#sfkind').value;if(!name||!user||!pw)return toast('نام، نام کاربری و رمز لازم است');if(DB.staff.some(s=>s.user===user)||DB.users.some(u=>u.user===user)||DB.experts.some(x=>x.user===user))return toast('نام کاربری تکراری است');const perm={};if(kind==='unit')$$('[data-svc]').forEach(s=>{if(s.value)perm[s.dataset.svc]=s.value});DB.staff.push({id:id('s'),name,user,pw,kind,perm});save();toast('حساب ساخته شد');render()},
 xready:e=>{const c=DB.cases.find(x=>x.id===e.dataset.c);c.ready=c.ready||{};c.ready[EX().id]=1;c.log.push({s:c.cur,who:EX().name,txt:'آمادگی برای جلسه اعلام شد',at:now()});save();render()},
  addrow:e=>{addTableRow(e.closest('.fld').querySelector('table'));autosave()},
  rmfile:e=>{const box=e.closest('td')||e.closest('.fld');const i=box&&box.querySelector('input[type=file]');if(!i)return;i.value='';i.dataset.fn='';i.dataset.bid='';const em=i.parentNode.querySelector('em');if(em)em.textContent=i.closest('td')?'انتخاب':'فایلی انتخاب نشده';box.querySelectorAll('a').forEach(x=>x.remove());e.remove();save();autosave()},
  rmrow:e=>{const table=e.closest('table');if(table.rows.length>2){e.closest('tr').remove();[...table.rows].slice(1).forEach((row,n)=>{row.cells[0].textContent=fa(n+1);row.querySelectorAll('[data-r]').forEach(input=>input.dataset.r=n)});autosave()}},
  callCsv:()=>exportCsv(formRows('tcq',readF($('.act .frm'))),'اطلاعات-پروژه.csv'), // TODO-CLIENT: original Vice-Presidency workbook.
  callInfo:()=>{const c=currentCase();if(c&&canSee('call'))exportCsv(formRows(callInfoForm(c),c.d.c5||{}),'اطلاعات-پروژه.csv')},
  proposalTemplate:()=>downloadBlob('فرم پروپوزال.docx',proposalWord()),
  caseProposal:()=>{const c=currentCase();if(c&&canSee('call'))downloadBlob('پروپوزال.docx',proposalWord(c.d.c6))},
  proposalMode:()=>{const c=currentCase();autosave();S.pm=proposalMode(c)?'upload':'form';c.proposalDraftMode=S.pm==='form'?'proposal':'prop';save();render()},
  printCommitment:()=>{const box=$('.act .frm');if(box)dlText('تعهدنامه.html','text/html;charset=utf-8',printDocument('تعهدنامه شرکت','<p>'+esc(commitmentText(box))+'</p>'))},
  skipMeet:()=>{const c=currentCase(),s=stepOf(c);if(s?.skip&&guard(c.svc)){adv(c,s.skip,novacoName(),'جلسه لازم نیست');render()}},
  fbInvite:()=>{
   const c=currentCase(),u=(R4?DB.directory||[]:DB.users).find(x=>x.id===$('#fb-counterpart')?.value);
   if(!c||c.uid!==ME||c.svc!=='fb'||c.cur==='f0'||c.fbCounterparty||!u||!['sub','kb'].includes(u.role)||u.id===ME)return;
   c.fbCounterparty=u.id;notify(u.id,caseTitle(c),'به عنوان طرف مقابل به پرونده اضافه شدید.',c.id,'start');save();render();toast('پرونده برای طرف مقابل نیز قابل مشاهده است');
  },
  revealEtebar:async e=>{
   const c=currentCase();
   if(c?.svc!=='tax'||c.cur!=='t12'||!c.etebarCipher||!canEditCase(c))return;
   const secret=prompt('رمز ارسال ارائه‌شده توسط نواکو را وارد کنید');if(!secret)return;
   try{
    const v=await openEtebar(c,secret),target=$('#etebar-reveal');
    if(!target||S.c!==c.id||!canEditCase(currentCase()))return;
    c.etebarAudit=c.etebarAudit||[];c.etebarAudit.push({at:now(),by:ME});
    save();target.textContent='نام کاربری: '+v.username+'، رمز عبور: '+v.password;
    setTimeout(()=>{target.textContent=''},20000);
   }catch{toast('رمز ارسال درست نیست یا اطلاعات قابل خواندن نیست')}
  },
  editCommitment:e=>{const field=e.closest('.fld');field.querySelector('input').readOnly=false;field.classList.remove('ro');e.remove()},
 fmrm:e=>{const ul=e.closest('.fm-list');let arr=[];try{arr=JSON.parse(decodeURIComponent(ul.dataset.files||'')||'[]')}catch(err){arr=[]}arr.splice(+e.dataset.i,1);ul.dataset.files=encodeURIComponent(JSON.stringify(arr));ul.innerHTML=multiFileItems(arr,false);autosave()},
 calprev:()=>{if(PK.kind==='date')pkShift(-1)},
 calnext:()=>{if(PK.kind==='date')pkShift(1)},
 caltoday:()=>{if(PK.kind!=='date')return;const t=pkToday();PK.jy=t[0];PK.jm=t[1];pkDay(t[2]);CAL=null},
 calday:e=>{if(PK.kind!=='date')return;pkDay(+e.dataset.d);CAL=null},
 calclose:()=>{pkClose();CAL=null},
 reset:()=>{if(ME!=='admin'||!TEST_MODE)return;if(confirm('همه داده‌های نمایشی پاک شود؟')){localStorage.removeItem(KEY);localStorage.removeItem(KEY+'-bak');DB=dbDefaults(seed());save(true);render()}},
};
Object.assign(A,R4ACT);

 // R4 API: the browser's DB is a versioned server projection. The demo retains localStorage.
let r4Identity=null, r4Stream=null, r4Queued=false, r4Saving=null;
let r4Session=0;
const r4Message={
 invalid_login:'نام کاربری یا رمز اشتباه است', otp_invalid:'کد تأیید یا کپچا اشتباه است یا مهلت به پایان رسیده است',
 rate_limited:'تعداد تلاش زیاد است. کمی صبر کنید.', stale_record:'پرونده در جای دیگری تغییر کرده است. آخرین نسخه بارگیری شد.',
 setup_denied:'کد راه‌اندازی معتبر نیست', invalid_password:'رمز را بررسی کنید. رمز جدید باید حداقل هشت نویسه باشد.',
 invalid_subsidiary:'کد یا رمز شرکت معتبر نیست', otp_delivery_failed:'ارسال کد انجام نشد. دوباره تلاش کنید.', otp_provider_unavailable:'ارسال کد تأیید هنوز فعال نیست',
 unsupported_file:'قالب فایل پشتیبانی نمی‌شود', username_taken:'این نام کاربری قبلاً ثبت شده',
 duplicate_foresight:'برای آینده‌پژوهی قبلاً درخواست ثبت شده است. هر شرکت فقط یک‌بار می‌تواند درخواست ثبت کند.', forbidden:'این اقدام در مرحله فعلی مجاز نیست. اگر اطلاعات اولیه شرکت هنوز تأیید نشده، پس از تأیید نواکو دوباره تلاش کنید.', required_form_field:'فیلدهای الزامی را تکمیل کنید',
 missing_answer:'یکی از پاسخ‌های الزامی اطلاعات شرکت خالی است.', missing_conditional_answer:'پاسخ وابسته به سؤال قبلی را کامل کنید.', missing_file:'یکی از فایل‌های الزامی بارگذاری نشده است.', financial_pdf_or_zip:'فایل باید PDF یا ZIP باشد'
};
async function r4Request(route,{method='GET',body}={}){
 const multipart=body instanceof FormData;
 const headers=method==='GET'?{}:{'X-Novaco':'1',...(multipart?{}:{'Content-Type':'application/json'})};
 const response=await fetch(R4+route,{method,headers,cache:'no-store',credentials:'same-origin',
  body:body===undefined?undefined:multipart?body:JSON.stringify(body)});
 const value=await response.json();
 if(!response.ok)throw Object.assign(Error(value.error||'server_error'),{status:response.status});
 return value;
}
function r4Error(error){toast(r4Message[error.message] || 'ارتباط با سامانه یا ذخیره اطلاعات انجام نشد.')}
function r4Rows(db,name){
 if(name==='inbox')return db.inbox[ME]||[];
 if(name==='chats')return Object.values(db.chats);
 if(name==='settings')return db.smsSettings?[{id:'sms',...db.smsSettings}]:[];
 return db[name]||[];
}
function r4Changes(base,current){
 const changes=[];
 for(const collection of ['cases','users','staff','experts','calls','plans','chats','inbox','settings']){
  const old=new Map(r4Rows(base,collection).map(row=>[row.id,row]));
  for(const row of r4Rows(current,collection)){
   const before=old.get(row.id);
   if(!before&&['plans','inbox','users','staff','experts'].includes(collection))continue;
   const data=Object.fromEntries(Object.entries(row).filter(([key,value])=>!['version','id','pts','plog','mand','vmob'].includes(key)&&!equalDB(before?.[key],value)));
   if(collection==='users'&&before&&before.id!==ME) {
    for(const key of Object.keys(data))if(!['ast','fst','anote','fnote'].includes(key))delete data[key];
   }
   if(collection==='experts'&&before?.id!==ME)continue;
   if(Object.keys(data).length)changes.push({collection,id:row.id,version:before?.version||0,data});
   old.delete(row.id);
  }
  if(collection==='plans')for(const [id,row] of old)changes.push({collection,id,version:row.version,data:{deleted:true}});
 }
 return changes;
}
function r4Install(state,{replace=false,quiet=false,base}={}){
 state.seq=Math.max(DB.seq||100,state.seq||100);
 if(replace||quiet){
  DB=state;dbBase=structuredClone(state);dbRaw=JSON.stringify(state);
  return;
 }
 if(base)dbBase=base;
 syncPlatform({db:state,raw:JSON.stringify(state)});
}
async function r4Refresh(){
 if(r4Saving||r4Queued)return;
 const generation=r4Session;
 try{
  const {account:identity}=await r4Request('/me');
  const {state}=await r4Request('/state');
  if(generation!==r4Session||r4Saving||r4Queued)return;
  if(r4Identity && !identity){r4Stream?.close();r4Identity=null;setMe(null);r4Install(state,{replace:true});go('login');return}
  r4Install(state);
 }catch(error){r4Error(error)}
}
function r4Schedule(){
 if(!r4Identity||r4Identity.forceChange)return;
 r4Queued=true;
 if(r4Saving)return;
 const generation=r4Session;
 r4Saving=Promise.resolve().then(async()=>{
  while(r4Queued&&generation===r4Session){
   r4Queued=false;
   const snapshot=structuredClone(DB);
   const records=r4Changes(dbBase,snapshot);
   if(!records.length)continue;
   try{
    const {state}=await r4Request('/records',{method:'PATCH',body:{records}});
    if(generation!==r4Session)return;
    r4Install(state,{base:snapshot});
   }catch(error){
    if(generation!==r4Session)return;
    r4Error(error);
    if(error.status===409||error.status===403||error.status===400||error.status===415){
     const draft=S.draft||(S.v==='s2gate'&&$('.frm')?readF($('.frm')):null);
     const {state}=await r4Request('/state');
     if(generation!==r4Session)return;
     r4Queued=false;r4Install(state,{replace:true});
     if(draft){S.v='s2gate';S.draft=draft}
     render();
    }
    return;
   }
  }
 }).catch(r4Error).finally(()=>{
  r4Saving=null;
  if(r4Queued&&generation===r4Session)r4Schedule();
 });
}
async function r4Upload(file,caseId){
 const body=new FormData();
 body.append('file',file,file.name);
 const result=await r4Request('/files'+(caseId?'?caseId='+encodeURIComponent(caseId):''),{method:'POST',body});
 DB.blobs[result.id]=result.file;
 return result.id;
}
async function r4PickFile(t){
 const list=[...t.files],c=currentCase();
 const screen=S.v;
 const caseId=c?.id||(screen==='exp'?t.closest('[data-c]')?.dataset.c:undefined);
 if(!list.length){t.dataset.fn='';t.dataset.bid='';return}
 const submit=[...t.closest('.act,.box,.card')?.querySelectorAll('button.cta')||[]].filter(b=>!b.disabled);
 submit.forEach(b=>b.disabled=true);
 try{
  const bids=await Promise.all(list.map(f=>r4Upload(f,caseId)));
  if(!t.isConnected||S.v!==screen)return;
  if(t.multiple){
   const ul=t.closest('.fm')?.querySelector('.fm-list');
   if(!ul)return;
   const arr=JSON.parse(decodeURIComponent(ul.dataset.files||'')||'[]').concat(bids);
   ul.dataset.files=encodeURIComponent(JSON.stringify(arr));ul.innerHTML=multiFileItems(arr,false);t.value='';
  }else{
   t.dataset.fn=list[0].name;t.dataset.bid=bids[0];
   const label=t.parentNode.querySelector('em');if(label)label.textContent=list[0].name;
   if(t.id==='call-workbook'&&c?.cur==='c5')c.callWorkbook=bids[0];
  }
  autosave();
 }catch(error){r4Error(error)}finally{submit.forEach(b=>b.disabled=false)}
}
async function r4SessionStart(identity,{restore=false}={}){
 const generation=++r4Session;
 r4Stream?.close();
 const {state}=await r4Request('/state');
 if(generation!==r4Session)return;
 r4Identity=identity;
 setMe(identity?.id||null);
 r4Queued=false;
 r4Install(state,{replace:true});
 if(restore){
  const next=restoreRoute(history.state);
  // Public home uses static service definitions. Keep its active slideshow and focus.
  const keepHome=!identity&&S.v==='home'&&next.v==='home'&&document.querySelector('.r4-home');
  S=next;
  if(!keepHome)render();
  rememberRoute(true);
 }
 else go(identity?.forceChange?'password':defaultRoute());
 if(identity&&!identity.forceChange){
  r4Stream=new EventSource(R4+'/events');
  r4Stream.addEventListener('records',()=>{if(generation===r4Session)r4Refresh()});
  r4Stream.onopen=()=>{if(generation===r4Session)r4Refresh()};
  r4Stream.onerror=()=>{if(generation===r4Session)r4Refresh()};
 }
}
async function r4Login(username,password,setupToken){
 const {account}=await r4Request('/login',{method:'POST',body:{username,password,setupToken}});
 await r4SessionStart(account);
}
async function r4AdminLogin(){
 const setup=await r4Request('/setup');
 const setupToken=setup.initialized?undefined:prompt('کد راه‌اندازی را وارد کنید');
 if(!setup.initialized&&!setupToken)return;
 const password=prompt(setup.initialized?'رمز ادمین نواکو':'رمز حساب ادمین را تعیین کنید');
 if(!password)return;
 if(!setup.initialized&&prompt('رمز را دوباره وارد کنید')!==password)return toast('دو رمز یکسان نیستند');
 await r4Login('admin',password,setupToken);
}
let r4Subsidiary=null;
async function r4AssignCase(staffId){
 const c=currentCase();
 if(!c||staffId===undefined||staffId==='')return toast('کارشناس را انتخاب کنید');
 const {state}=await r4Request('/cases/'+encodeURIComponent(c.id)+'/assignment',{method:'PATCH',body:{staffId,version:c.version}});
 r4Install(state,{replace:true});render();toast(staffId?'پرونده ارجاع شد':'ارجاع پرونده لغو شد');
}
function r4WireActions(){
 const handlers={
  adminlogin:r4AdminLogin,
  dologin:()=>{rememberLogin();return r4Login($('#lu').value,$('#lp').value)},
  out:async()=>{
   if(r4Saving)await r4Saving;
   await r4Request('/logout',{method:'POST',body:{}});
   routeStates.clear();r4Subsidiary=null;
   await r4SessionStart(null);
  },
  sublogin:async()=>{
   const code=en($('#sc').value),password=en($('#sp').value);
   const {name}=await r4Request('/subs/verify',{method:'POST',body:{code,password}});
   r4Subsidiary={code,password};
   go('reg',{role:'sub',vals:{name},lockKeys:['name']});
  },
  regsend:async()=>{
   const values=check($('.frm'));
   if(!values)return;
   if(!termsAccepted())return toast('قوانین و مقررات را مطالعه و بپذیرید');
   await sendCodes(values);
  },
  resendCodes:()=>sendCodes(S.vals),
  editContacts:()=>go('reg',{role:S.role,vals:S.vals,lockKeys:S.lockKeys}),
  otpok:async()=>{
   const values=S.vals;
   const {pw,user,...profile}=values;
   const {account}=await r4Request('/register',{method:'POST',body:{username:user,password:pw,profile:{...profile,mob:en(profile.mob),mob2:profile.mob2&&en(profile.mob2)},
    role:S.role,codes:(S.role==='fac'?['o1','o2']:['o1']).map(id=>en($('#'+id).value)),captcha:en($('#oc').value),challenge:S.challenge,termsAccepted:true,
    subCode:S.role==='sub'?r4Subsidiary?.code:undefined,subPassword:S.role==='sub'?r4Subsidiary?.password:undefined}});
   r4Subsidiary=null;routeStates.clear();
   await r4SessionStart(account);
  },
  passwordsave:async()=>{
   const password=$('#pw-new').value;
   if(password!==$('#pw-confirm').value)return toast('دو رمز یکسان نیستند');
   const {account}=await r4Request('/password/change',{method:'POST',body:{current:$('#pw-current').value,password}});
   await r4SessionStart(account);toast('رمز تغییر کرد');
  },
  credentialreset:async()=>{
   const account=credentialAccount();
   if(!account)return;
   const {temporaryPassword}=await r4Request('/password/reset',{method:'POST',body:{id:account.id}});
   prompt('رمز موقت را اکنون کپی کنید. هنگام ورود باید تغییر کند.',temporaryPassword);
  },
  newsub:async()=>{
   await r4Request('/subs',{method:'POST',body:{name:$('#snm').value.trim(),code:en($('#scd').value),password:en($('#spw').value),fore:!!$('#sfore')?.checked,inv:!!$('#sinv')?.checked,kbp:!!$('#skbp')?.checked,tax:!!$('#stax')?.checked}});
   await r4Refresh();render();
  },
  staffedit:e=>{
   const staff=DB.staff.find(s=>s.id===e.dataset.u&&!s.disabled);
   if(!staff)return;
   go('admin',{t:'staff',staffEdit:staff.id,staffEditVersion:staff.version});
   $('#staff-edit-name')?.focus();
  },
  staffsave:async e=>{
   const staff=DB.staff.find(s=>s.id===e.dataset.u&&!s.disabled);
   if(!staff)return;
   const role=$('#staff-edit-role').value;
   const perm=role==='unit'?Object.fromEntries($$('[data-staff-perm]').filter(s=>s.value).map(s=>[s.dataset.staffPerm,s.value])):{};
   const {state}=await r4Request('/staff/'+encodeURIComponent(staff.id),{method:'PATCH',body:{
    version:S.staffEditVersion, name:$('#staff-edit-name').value.trim(), username:$('#staff-edit-user').value.trim(),
    role,perm,managerId:role==='unit'?$('#staff-edit-manager').value||null:null
   }});
   r4Install(state,{replace:true});go('admin',{t:'staff'});toast('تغییرات حساب ذخیره شد');
  },
  staffremove:async e=>{
   const staff=DB.staff.find(s=>s.id===e.dataset.u&&!s.disabled);
   if(!staff||!confirm('حساب '+staff.name+' غیرفعال شود؟ سوابق آن حفظ می‌شود.'))return;
   const {state}=await r4Request('/staff/'+encodeURIComponent(staff.id)+'/deactivate',{method:'POST',body:{version:staff.version}});
   r4Install(state,{replace:true});go('admin',{t:'staff'});toast('حساب کارکنان غیرفعال شد');
  },
  caseStaffAssign:()=>r4AssignCase($('#case-staff-assignee')?.value),
  caseStaffRelease:()=>r4AssignCase(null),
  staffadd:async()=>{
   const role=$('#sfkind').value;
   const perm=Object.fromEntries($$('[data-svc]').filter(x=>x.value).map(x=>[x.dataset.svc,x.value]));
   const {state}=await r4Request('/accounts',{method:'POST',body:{id:id('s'),kind:role==='support'?'support':'staff',role,
    name:$('#sfname').value.trim(),username:$('#sfuser').value.trim(),password:$('#sfpw').value,perm}});
   r4Install(state,{replace:true});render();
  },
  expmake:async()=>{
   const values=check($('.frm'));
   if(!values)return;
   const {user,pw,...profile}=values;
   const {state}=await r4Request('/accounts',{method:'POST',body:{id:id('x'),kind:'expert',username:user,password:pw,profile,
    name:[values.honorific,values.title_prefix,values.name].filter(Boolean).join(' ')}});
   r4Install(state,{replace:true});render();
  },
  smsscorenow:async()=>{await r4Request('/sms/score',{method:'POST',body:{}});await r4Refresh();toast('گزارش امتیاز بررسی شد')}
 };
 for(const [name,handler] of Object.entries(handlers))A[name]=element=>{
  if(element?.disabled)return;
  if(element)element.disabled=true;
  Promise.resolve().then(()=>handler(element)).catch(r4Error).finally(()=>{if(element)element.disabled=false});
 };
}
async function r4Boot(){
 try{const {account}=await r4Request('/me');await r4SessionStart(account,{restore:true})}
 catch(error){r4Error(error)}
}

if(R4)r4WireActions();
document.addEventListener('click',e=>{
 const calInp=e.target.closest('[data-cal]');
 if(calInp&&!calInp.disabled){openCal(calInp);return}
 if(!e.target.closest('.cal,input[data-time]'))closeCal();
 const b=e.target.closest('[data-a]');if(!b)return;const f=A[b.dataset.a];if(f){e.preventDefault();
  if(!R4&&['ufrm','udec','uvid','afrm','adec','ado','ateam','mset','chatsend','xsend','xready'].includes(b.dataset.a)){
   const disk=storedDB();const cid=S.c||b.dataset.c;
   if(disk.raw!==dbRaw&&disk.db.cases.find(c=>c.id===cid)?.cur!==DB.cases.find(c=>c.id===cid)?.cur){syncPlatform();return;}
  }
  f(b)}});

function bindSelFull(root){(root||document).querySelectorAll('select[data-k]').forEach(s=>{
  let sm=s.parentNode.querySelector('.sel-full');if(!sm){sm=document.createElement('small');sm.className='sel-full';s.insertAdjacentElement('afterend',sm)}
  const upd=()=>{sm.textContent=s.value||''};upd();
  if(!s.dataset.selBound){s.dataset.selBound=1;s.addEventListener('change',upd)}
})}
function bindSecNav(box){const nav=box&&box.querySelector('.sec-nav');if(!nav||nav.dataset.bound)return;nav.dataset.bound=1;
 const fid=box.dataset.f,links=[...nav.querySelectorAll('a[data-sec]')],lab=nav.querySelector('.sec-lab');
 const secs=links.map(a=>box.querySelector('#sec-'+fid+'-'+a.dataset.sec));
 const upd=()=>{let cur=Math.max(0,secs.findIndex(el=>el?.getClientRects().length));secs.forEach((el,n)=>{if(el?.getClientRects().length){const t=el.getBoundingClientRect().top;if(t<140)cur=n}});links.forEach((a,n)=>a.classList.toggle('on',n===cur));if(lab)lab.textContent='بخش '+fa(cur+1)+' از '+fa(secs.length)};
 nav.addEventListener('click',e=>{const a=e.target.closest('a[href^="#sec-"]');if(!a)return;e.preventDefault();const t=document.getElementById(a.getAttribute('href').slice(1));if(t)t.scrollIntoView({behavior:'smooth',block:'start'})});
 document.addEventListener('scroll',upd,{passive:true});upd()}
const platformViews = {
 support:V_support, inbox:V_inbox, requests:V_requests, rank:V_rank, sms:V_sms, terms:V_terms,
 account:V_account, accountedit:V_accountedit, password:V_password, credentials:V_credentials
};
const sharedViews = ['inbox','support','requests','account','accountedit','password','rank','points'];
function render(){
 if(R4&&r4Identity?.forceChange){$('#app').innerHTML='<main>'+V_password()+'<button class="gh" data-a="out">خروج</button></main>';return}
 const u=U(), st=ST(), expert=EX();
 if (ME && ME!=='admin' && !u && !st && !expert) setMe(null);
 const shared = !!ME && sharedViews.includes(S.v) &&
  (S.v !== 'rank' || canRank()) && (!isSupport() || ['support','inbox','account','accountedit','password'].includes(S.v));
 if (expert?.termsPending && S.v!=='terms') S={v:'terms'};
 else if (!ME && !['home','login','sub','reg','otp','flow','support'].includes(S.v)) S={v:'home'};
 else if (isSupport() && !shared) S={v:'support'};
 else if (ME==='admin' && !shared && !['admin','acase','flow','dsheet','credentials','sms'].includes(S.v)) S={v:'admin'};
 else if (st?.kind==='sup' && !shared && !['flow','sup','acase'].includes(S.v)) S={v:'sup'};
 else if (st && !isSupport() && st.kind!=='sup' && !shared && !['admin','acase','flow','dsheet'].includes(S.v)) S={v:'admin'};
 else if (expert && !shared && !['flow','exp','terms'].includes(S.v)) S={v:'exp'};
 else if(u && !shared){
  if (!['dash','case','calls','plist','myshop','pdp','order','orders','pedit','prof','flow','s2gate','wait'].includes(S.v)) S={v:'dash'};
  if(S.v!=='flow'){
   if(u.role==='fac'&&(u.fst==='wait'||u.fst==='rej')&&!(u.fst==='rej'&&S.v==='prof')&&!(u.fst==='wait'&&S.v==='calls')) S={v:'wait'};
   else if((u.role==='kb'||u.role==='nkb')&&(u.ast==='wait'||u.ast==='rej')) S={v:'wait'};
   else if(u.role!=='fac'&&!u.s2&&!(u.role==='sub'&&S.v==='case'&&currentCase()?.svc==='inv'&&invGate().ok)) S=S.v==='s2gate'?S:{v:'s2gate'};
   else if(S.v==='wait'||S.v==='s2gate') S={v:'dash'};
  }
 }
 if (S.v==='accountedit'||S.v==='password') if (!account()) S={v:'account'};
 if (S.v==='terms'&&!expert?.termsPending) S={v:defaultRoute()};
 if (S.v==='otp'&&!S.vals) S={v:'home'};
 const v={home:V_home,sub:V_sub,reg:V_reg,otp:V_otp,login:V_login,dash:V_dash,points:V_points,calls:V_calls,plist:V_plist,myshop:V_myshop,pdp:V_pdp,order:V_order,orders:V_orders,pedit:V_pedit,prof:V_prof,case:()=>V_case(false),admin:V_admin,acase:()=>V_case(true),exp:V_exp,flow:V_flow,s2gate:V_s2gate,wait:V_wait,dsheet:V_dsheet,sup:V_sup,...platformViews}[S.v]||V_home;
 // G11 (R4): one floating «بازگشت» glued to the screen edge, always in reach on every inner page; none on a role's
 // own home screen. It lives outside #app (see edgeUpdate in r4ui.js) so it can slide in and out smoothly.
 $('#app').innerHTML=header()+'<main>'+v()+'</main>';
 $$('.frm').forEach(b=>{bindCities(b);showIf(b);prog(b);bindSelFull(b);bindSecNav(b)});
 refreshCommitment();
 r4After();
}
S=restoreRoute(history.state);
render();
if(R4)r4Boot();else rememberRoute(true);
