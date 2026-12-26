// ---------- ENGINE (prototype: data lives in this browser's localStorage; no server yet)
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fa=n=>String(n).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const en=s=>String(s||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
const pwBytes=value=>new TextEncoder().encode(String(value??'')).length;
function pwProblem(value){const text=String(value??'');if(text.length<8)return 'حداقل ۸ نویسه';if(pwBytes(text)>72)return 'حداکثر ۷۲ بایت';return ''}
const PW_RULE='رمز باید حداقل ۸ نویسه باشد. ترکیب حروف انگلیسی و عدد بهتر است';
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
 scrollTo({top:0,left:0,behavior:'instant'}); // a smooth scroll is cut short when data arrives halfway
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
 scrollTo({top:0,left:0,behavior:'instant'});
});
let renderStepSig='';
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
function syncPlatform(disk, opts) {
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
  scrollTo({top:at,left:0,behavior:'instant'});
  // Focus can scroll an RTL table toward the caret. Put the captured offset back after that.
  const placeScroll = () => $$('#app main .frm').forEach((form, i) => {
   if (form.dataset.f !== forms[i]?.dataset.f) return;
   form.querySelectorAll('.tw').forEach((box, n) => {
    const left = tableScroll[i]?.[n];
    if (left != null) box.scrollLeft = left;
   });
  });
  placeScroll();
  requestAnimationFrame(() => requestAnimationFrame(placeScroll));
 } else if (!matches && ['case','acase','exp'].includes(S.v)) scrollTo({top:0,left:0,behavior:'instant'});
 if (!opts?.silent) toast('به‌روزرسانی شد');
}
addEventListener('storage', event => {if (event.key === KEY || event.key === null) syncPlatform()});
if (dbChannel) dbChannel.onmessage = ()=>syncPlatform();
if(!R4)setInterval(() => {syncPlatform(); logPeriodicScores()}, 3000);
function toast(t){r4ToastSound(String(t));const d=document.createElement('div');d.className='toast';d.textContent=t;const T=$('#toasts');T.appendChild(d);while(T.children.length>2)T.firstChild.remove();setTimeout(()=>d.remove(),3200)}
function clearToasts(){const t=$('#toasts');if(t)t.replaceChildren()}

const LV=[[0,'ستاره نوپا'],[80,'ستاره درخشان'],[200,'صورت فلکی'],[400,'کهکشان']];
function lvl(p){let i=0;LV.forEach((l,k)=>{if(p>=l[0])i=k});const nx=LV[i+1];return{n:LV[i][1],i,pct:nx?Math.round((p-LV[i][0])/(nx[0]-LV[i][0])*100):100,nx}}
// The hosted version awards points on the server; r4Install announces them when they arrive.
function pts(u,n,why,once){if(R4||!u||once&&(u.plog||[]).some(p=>p.why===why))return;const b=lvl(u.pts||0).i;u.pts=(u.pts||0)+n;(u.plog=u.plog||[]).push({n,why,at:new Date().toISOString()});if(u.plog.length>200)u.plog.shift();if(u.id===ME)cheerPoints(b,n,why)}
function cheerPoints(levelBefore,n,why){toast(fa(n)+' امتیاز گرفتید، '+why);const u=U();if(u&&lvl(u.pts||0).i>levelBefore)setTimeout(()=>{toast('سطح جدید: '+lvl(U()?.pts||0).n+(ACCESS[u.role]?.includes('inv')&&levelBefore===0?'. درخواست سرمایه‌گذاری برای شما باز شد.':''));sfx('step-complete',.35)},900)}

function g2j(gy,gm,gd){const g_d_n=[0,31,59,90,120,151,181,212,243,273,304,334];let jy=gy<=1600?0:979;gy-=gy<=1600?621:1600;const gy2=gm>2?gy+1:gy;let days=365*gy+Math.floor((gy2+3)/4)-Math.floor((gy2+99)/100)+Math.floor((gy2+399)/400)-80+gd+g_d_n[gm-1];jy+=33*Math.floor(days/12053);days%=12053;jy+=4*Math.floor(days/1461);days%=1461;if(days>365){jy+=Math.floor((days-1)/365);days=(days-1)%365}const jm=days<186?1+Math.floor(days/31):7+Math.floor((days-186)/30);const jd=1+(days<186?days%31:(days-186)%30);return[jy,jm,jd]}
function j2g(jy,jm,jd){let gy=jy<=979?621:1600;jy-=jy<=979?0:979;let days=365*jy+Math.floor(jy/33)*8+Math.floor((jy%33+3)/4)+78+jd+(jm<7?(jm-1)*31:(jm-7)*30+186);gy+=400*Math.floor(days/146097);days%=146097;if(days>36524){gy+=100*Math.floor(--days/36524);days%=36524;if(days>=365)days++}gy+=4*Math.floor(days/1461);days%=1461;if(days>365){gy+=Math.floor((days-1)/365);days=(days-1)%365}let gd=days+1;const sal=[0,31,((gy%4===0&&gy%100!==0)||gy%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];let gm=1;for(;gm<=12&&gd>sal[gm];gm++)gd-=sal[gm];return[gy,gm,gd]}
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
function proposalBytes(){
 const bin=atob(PROPOSAL_DOCX_B64),bytes=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
 return bytes;
}
function proposalBlob(bytes){
 return new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function proposalXml(text){
 return String(text??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
}
function proposalRun(text){
 return String(text??'').split(/\n/).map((line,i)=>(i?'<w:r><w:br/></w:r>':'')+'<w:r><w:rPr><w:rFonts w:cs="B Nazanin" w:hint="cs"/><w:rtl/><w:lang w:bidi="fa-IR"/></w:rPr><w:t xml:space="preserve">'+proposalXml(line)+'</w:t></w:r>').join('');
}
function proposalCellText(tc){
 return [...tc.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(m=>m[1]).join('');
}
function proposalPut(tc,text,append){
 const value=String(text??'').trim();
 if(!value)return tc;
 const run=proposalRun(append&&proposalCellText(tc)?' '+value:value);
 return tc.replace('</w:p>',run+'</w:p>');
}
function proposalChecks(tc,flags){
 let n=0;
 return tc.replace(/<w:sdt>[\s\S]*?<\/w:sdt>/g,sdt=>{
  if(!flags[n++])return sdt;
  return sdt.replace('w14:checked w14:val="0"','w14:checked w14:val="1"').replace('<w:t>☐</w:t>','<w:t>☒</w:t>');
 });
}
function proposalTables(xml){
 return [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map(m=>m[0]);
}
function proposalRows(tbl){
 return [...tbl.matchAll(/<w:tr[\s\S]*?<\/w:tr>/g)].map(m=>m[0]);
}
function proposalCells(row){
 return [...row.matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map(m=>m[0]);
}
function proposalJoin(parts,source,pattern){
 let i=0;
 return source.replace(pattern,()=>parts[i++]);
}
async function inflateRaw(bytes){
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function readProposalParts(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let eocd=bytes.length-22;
 while(eocd>=0&&view.getUint32(eocd,true)!==0x06054b50)eocd--;
 if(eocd<0)throw new Error('proposal_zip');
 const count=view.getUint16(eocd+10,true),start=view.getUint32(eocd+16,true),parts=[];
 let offset=start;
 for(let n=0;n<count;n++){
  if(view.getUint32(offset,true)!==0x02014b50)throw new Error('proposal_zip');
  const method=view.getUint16(offset+10,true),compressed=view.getUint32(offset+20,true),nameLen=view.getUint16(offset+28,true),extraLen=view.getUint16(offset+30,true),commentLen=view.getUint16(offset+32,true),local=view.getUint32(offset+42,true);
  const name=new TextDecoder().decode(bytes.subarray(offset+46,offset+46+nameLen));
  const localName=view.getUint16(local+26,true),localExtra=view.getUint16(local+28,true),data=bytes.subarray(local+30+localName+localExtra,local+30+localName+localExtra+compressed);
  const raw=method===0?data:method===8?await inflateRaw(data):null;
  if(!raw)throw new Error('proposal_zip');
  parts.push({name,data:raw});
  offset+=46+nameLen+extraLen+commentLen;
 }
 return parts;
}
function fillProposalXml(xml,values){
 const tables=proposalTables(xml);
 const money=v=>v==null||v===''?'':(fmtMoney(v)||String(v));
 const write=(tbl,rowIndex,cellIndex,text,append)=>{
  const rows=proposalRows(tbl),cells=proposalCells(rows[rowIndex]);
  cells[cellIndex]=proposalPut(cells[cellIndex],text,append);
  rows[rowIndex]=proposalJoin(cells,rows[rowIndex],/<w:tc>[\s\S]*?<\/w:tc>/g);
  return proposalJoin(rows,tbl,/<w:tr[\s\S]*?<\/w:tr>/g);
 };
 const writeChecks=(tbl,rowIndex,cellIndex,flags)=>{
  const rows=proposalRows(tbl),cells=proposalCells(rows[rowIndex]);
  cells[cellIndex]=proposalChecks(cells[cellIndex],flags);
  rows[rowIndex]=proposalJoin(cells,rows[rowIndex],/<w:tc>[\s\S]*?<\/w:tc>/g);
  return proposalJoin(rows,tbl,/<w:tr[\s\S]*?<\/w:tr>/g);
 };
 let next=tables.slice();
 next[0]=write(next[0],1,0,values.proposal_title);
 next[1]=write(next[1],1,0,values.proposal_summary);
 next[1]=write(next[1],2,1,money(values.proposal_cost));
 next[1]=write(next[1],2,3,values.proposal_duration);
 (values.proposal_wbs||[]).forEach((row,i)=>{
  next[2]=write(next[2],i+1,0,row?.[0],true);
  for(let m=0;m<24;m++)if(row?.[m+1])next[2]=write(next[2],i+1,m+1,'☒');
 });
 (values.proposal_team||[]).forEach((row,i)=>{(row||[]).forEach((cell,j)=>{next[3]=write(next[3],i+2,j,cell)})});
 (values.proposal_outputs||[]).forEach((row,i)=>{
  next[4]=write(next[4],i+2,0,row?.[0],true);
  next[4]=writeChecks(next[4],i+2,1,[row?.[1],row?.[2]]);
 });
 (values.proposal_history||[]).forEach((row,i)=>{
  next[5]=write(next[5],i+2,0,row?.[0]);
  next[5]=write(next[5],i+2,1,row?.[1]);
  next[5]=write(next[5],i+2,2,money(row?.[2]));
 });
 (values.proposal_tax||[]).forEach((row,i)=>{
  next[6]=write(next[6],i+2,0,row?.[0]);
  next[6]=write(next[6],i+2,1,row?.[1]);
  next[6]=write(next[6],i+2,2,money(row?.[2]));
 });
 if(values.proposal_innovation1)next[7]=write(next[7],1,0,values.proposal_innovation1,true);
 if(values.proposal_innovation2){
  const rows=proposalRows(next[7]),cells=proposalCells(rows[1]);
  const paras=[...cells[0].matchAll(/<w:p[\s\S]*?<\/w:p>/g)].map(m=>m[0]);
  if(paras[1])paras[1]=paras[1].replace('</w:p>',proposalRun(' '+values.proposal_innovation2)+'</w:p>');
  cells[0]=proposalJoin(paras,cells[0],/<w:p[\s\S]*?<\/w:p>/g);
  rows[1]=proposalJoin(cells,rows[1],/<w:tc>[\s\S]*?<\/w:tc>/g);
  next[7]=proposalJoin(rows,next[7],/<w:tr[\s\S]*?<\/w:tr>/g);
 }
 (values.proposal_cbs||[]).forEach((row,i)=>{
  next[8]=write(next[8],i+1,0,row?.[0],true);
  next[8]=write(next[8],i+1,1,money(row?.[1]));
  next[8]=write(next[8],i+1,2,row?.[2]);
 });
 return proposalJoin(next,xml,/<w:tbl>[\s\S]*?<\/w:tbl>/g);
}
async function proposalWord(values){
 const template=proposalBytes();
 if(!values?.proposal_title)return proposalBlob(template);
 const parts=await readProposalParts(template);
 const document=parts.find(part=>part.name==='word/document.xml');
 const xml=fillProposalXml(new TextDecoder().decode(document.data),values);
 document.data=new TextEncoder().encode(xml);
 return proposalBlob(new Uint8Array(await zipFiles(parts.map(part=>({name:part.name,data:part.data}))).arrayBuffer()));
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
 return 'باسمه تعالی\nاینجانب '+(v.ceo_name||'…')+' به شماره ملی '+(v.ceo_nid||'…')+' مدیرعامل شرکت '+(v.co_name||'…')+' تأیید می‌نمایم که:\nکلیه اطلاعات ارایه شده در سامانه اعتبار مالیاتی (etebar14) کاملاً دقیق و بدون هرگونه خلاف واقع و کتمان حقیقت ارائه شده است.\nپروژه‌های پیشنهادی، با اطلاع کامل از مصادیق غیرقابل قبول اعتبار مالیاتی (جدول پیوست) ارسال شده‌است.\nکلیه اطلاعات، اسناد و مدارک مورد نیاز برای ارزیابی طرح پیشنهادی، در طی مراحل مختلف ارزیابی و در بازه‌های زمانی تعیین شده توسط نمایندگان شرکت در اختیار دبیرخانه اعتبار مالیاتی و کارگزاران ارزیابی معرفی شده توسط دبیرخانه، قرار داده شده و در صورت نیاز به بازدید حضوری از محل پروژه، همکاری لازم به منظور بازدید تیم ارزیابی انجام خواهد شد.\nاسناد و مدارکی که توسط شرکت حسب مورد در طی فرایند ارزیابی ارائه می‌گردد، فاقد موارد خلاف واقع بوده و هیچ‌گونه خدشه‌ای به آنها وارد نشده است.\nپروژه‌های پیشنهادی، مرتبط با پروژه تحقیق و توسعه‌ای است که پیش از این توسط شرکت انجام نشده‌است.\nطرح عنوان شده در پرسشنامه، طرح پیشنهادی خود شرکت بوده و به سفارش کارفرما انجام نمی‌شود.\nپس از ارائه این پرسشنامه، هرگونه تغییر اساسی در پروژه‌های مصوب، به عنوان مثال انصراف از انجام پروژه تحقیق و توسعه، تغییرات نفرات کلیدی، هزینه‌های اعلام شده، تغییر ماهیت پروژه و یا موارد دیگر حداکثر ظرف مدت ۱۵ روز کاری به اطلاع معاونت علمی فناوری و اقتصاد دانش‌بنیان ریاست جمهوری می‌رسد.\nبدیهی است که درصورت اثبات خلاف مندرجات فوق، به تشخیص معاونت علمی و فناوری ریاست جمهوری شرکت از حمایت‌های مالیاتی در نظر گرفته شده محروم خواهدشد و حق هرگونه اعتراض درخصوص احقاق حقوق مکتسب و تشخیص و تعیین تخلف و مجازات را از خویش سلب می‌نمایم.';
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
function keyLabel(k){if(!_labMap)_labMap=buildLabMap();return(_labMap&&_labMap[k])||({cbs_wbs:'CBS و WBS پروژه‌ها',ind_place:'آدرس محل صنعتی / دفتر صنعتی'}[k]||k)}
function multiFileItems(arr,ro){return arr.map((x,n)=>{const b=blobOf(x);return '<li><span><b>'+esc(b?b.n:x)+'</b> '+fileA(b||x)+'</span>'+(ro?'':'<button type="button" class="fm-x" data-a="fmrm" data-i="'+n+'">×</button>')+'</li>'}).join('')}
// Company profile form: values already entered at registration are carried over (founders, managers, contacts).
function pcomFallback(u,k){
 const s2=u?.s2d||{},ceo=s2.ceo?.[0],board=(s2.board||[]).filter(r=>Array.isArray(r)&&r.some(Boolean));
 if(k==='co_name')return u?.name;
 if(k==='email')return u?.reg?.mail;
 if(k==='phone')return s2.phone;
 if(k==='managers'&&ceo&&ceo.some(Boolean)){const row=dropNationality('ceo',[ceo])[0];return [[row[0]||'','مدیرعامل',row[1]||'','','',row[4]||'','']];}
 if(k==='founders'){const rows=[ceo,...board].filter(r=>Array.isArray(r)&&r.some(Boolean)).map(r=>{const ceoRow=dropNationality(r===ceo?'ceo':'board',[r])[0];return [ceoRow[0]||'',ceoRow[1]||'',ceoRow.slice(4).find(x=>/^[\d۰-۹]{8,}$/.test(String(x||'')))||'']});return rows.length?rows:undefined}
}
function tx2Fallback(u,k){
 if(!u)return;
 const name=repoGet(u,'liaison_name')||u.reg?.liaison_name||'';
 const role=repoGet(u,'liaison_role')||u.reg?.liaison_role||'';
 if(k==='co_name')return u.name;
 if(k==='tx_liaison')return [name,role].filter(Boolean).join('، ')||undefined;
 if(k==='tx_liaison_mob')return repoGet(u,'liaison_mob')||repoGet(u,'mob2')||u.reg?.mob2||undefined;
 if(k==='tx_liaison_mail')return repoGet(u,'liaison_mail')||u.reg?.liaison_mail||undefined;
}
function taxSecTitle(st){return {'عنوان و نحوه اجرای پروژه':'عنوان','فناوری، صنعت هدف و مدیر فنی':'فناوری','نوع پروژه، مسئله و خروجی‌ها':'مسئله','تصاویر و شماتیک محصول':'تصاویر','نوآوری، فناوری و آثار ملی':'نوآوری','شکست پروژه (WBS)':'شکست کار','اقلام هزینه‌کرد پروژه':'هزینه','ماژول‌ها و مراحل (الزامی برای فناوری اطلاعات)':'ماژول','وضعیت مجری بیرونی':'مجری','رابط‌های فنی مجری و کارفرما':'رابط','فایل‌های مجری بیرونی':'فایل مجری'}[st]||st}
function paintCbsTotal(tr){
 if(!tr)return;
 const cell=i=>tr.querySelector('[data-c="'+i+'"]'),rate=cell(4),total=cell(6);
 if(rate&&!cell(0)?.disabled){const off=cell(0)?.value!==TAX_MACHINE;rate.disabled=off;if(off)rate.value='';rate.placeholder=off?'ندارد':'معمولاً ۱۰'}
 if(total){const n=cbsRowTotal([0,1,2,3,4].map(i=>i===3?parseMoney(cell(3)?.value)||'':cell(i)?.value||''));total.value=n?fmtMoney(n):''}
}
const wbsMessages={level:'سطح شکست را از فهرست انتخاب کنید',duplicate:'سطح شکست تکراری است',main:'همه ستون‌ها لازم است',sub:'عنوان، درصد ارزش هزینه و شیوه تامین/تولید لازم است',trl:'S-TRL و E-TRL باید عددی از ۱ تا ۹ باشد',share:'درصد باید بین ۰ و ۱۰۰ باشد',parent:'ردیف اصلی این زیرردیف ثبت نشده است',parts:'جمع درصد زیرردیف‌ها باید با درصد ردیف اصلی برابر باشد',sum:'جمع درصد ردیف‌های اصلی باید ۱۰۰ باشد'};
// Sub-domain options follow the chosen domain; the page is not re-rendered.
function bindTech(box){
 const tech=box.querySelector('select[data-k=tx_tech]'),sel=box.querySelector('select[data-k=tx_sub]');
 if(tech&&sel&&sel.dataset.tech!==tech.value){
  const list=TAX_TREE[tech.value]||[],keep=list.includes(sel.value)?sel.value:'';
  sel.innerHTML='<option value="">'+(list.length?'انتخاب کنید':'ابتدا شاخه را انتخاب کنید')+'</option>'+list.map(x=>'<option>'+esc(x)+'</option>').join('');
  sel.value=keep;sel.dataset.tech=tech.value;if(!tech.disabled)sel.disabled=!list.length;
 }
 box.querySelectorAll('table[data-k=tx_cbs] tr').forEach(tr=>{if(tr.rowIndex)paintCbsTotal(tr)});
}
function taxProcessOnly(v){return v?.tx_ptype==='بهبود فرایند تولید'||v?.tx_goal==='بهبود فرایند تولید'}
function migrateTx2(vals,k,v){
 if(v!=null&&v!=='')return v;
 if(k==='tx_init_projects'&&(vals.tx2_0||vals.tx2_1||vals.tx2_2))return [[vals.tx2_0||'نمونه',vals.tx2_0||'نمونه','امکان‌سنجی','1','1',vals.tx2_2||'',vals.tx2_1||'']];
 return v;
}
const TCQ_OLD={tcq_title:'tcq_0',tcq_reg_place:'tcq_23',tcq_settle:'tcq_24',park:'tcq_25',tcq_kb:'tcq_26',tcq_kb_type:'tcq_27',ceo_mob:'tcq_29',tcq_tech_name:'tcq_31',tcq_tech_mob:'tcq_32',tcq_catalog:'tcq_34',tcq_proj_type:'tcq_36',tcq_proj_title:'tcq_37'};
function migrateTcq(vals,k,v){
 if(v!=null&&v!=='')return v;
 const old=TCQ_OLD[k];
 if(old&&vals&&vals[old]!=null&&vals[old]!=='')return vals[old];
 return v;
}
function managerRow(u,role){
 const rows=(u?.prof?.d?.managers)||[];
 return rows.find(r=>Array.isArray(r)&&String(r[1]||'').includes(role))||null;
}
function tcqFallback(u,k,vals){
 if(!u)return;
 const s2=u.s2d||{},prof=u.prof?.d||{},ceo=dropNationality('ceo',s2.ceo||[])[0]||[];
 const tech=managerRow(u,'مدیر فنی');
 if(k==='tcq_reg_place'){const place=[repoGet(u,'reg_province')||s2.reg_province,repoGet(u,'reg_city')||s2.reg_city].filter(Boolean).join('، ');return place||undefined}
 if(k==='tcq_settle'){const loc=prof.loc||repoGet(u,'loc');return loc==='داخل پارک'?'مستقر در پارک':loc==='خارج از پارک'?'مستقر در خارج پارک':undefined}
 if(k==='park')return prof.park||repoGet(u,'park')||undefined;
 if(k==='tcq_kb')return u.role==='kb'?'دانش بنیان است':u.role==='nkb'?'دانش بنیان نیست':undefined;
 if(k==='ceo_nid'){const nid=ceo[1]||managerRow(u,'مدیرعامل')?.[2]||'';return /^\d{10}$/.test(en(nid))?nid:undefined}
 if(k==='ceo_mob')return repoGet(u,'ceo_mob')||ceo[4]||managerRow(u,'مدیرعامل')?.[5]||undefined;
 if(k==='tcq_tech_name')return tech?.[0]||undefined;
 if(k==='tcq_tech_mob')return tech?.[5]||undefined;
 if(k==='tech_nid')return tech?.[2]||undefined;
 if(k==='tcq_proj_title')return (vals&& (vals.tcq_title||vals.tcq_0))||undefined;
}
function dropNationality(key,rows){
 if(!Array.isArray(rows))return rows;
 const spec={founders:[4,1],ceo:[7,1],board:[6,1],rd_staff:[7,2]}[key];
 if(!spec)return rows;
 return rows.map(r=>Array.isArray(r)&&r.length===spec[0]?r.filter((_,i)=>i!==spec[1]):r);
}
function formHTML(fid,vals,stage,ctx){
 ctx=ctx||{};vals=vals||{};const u=ctx.user,lock=!!ctx.lock;let i=0;const secs=[];
 const sections=fid==='regs2'&&u&&u.role!=='sub'?FORMS[fid].s.slice(0,5):FORMS[fid].s;
 for(const [st,note,fs] of sections){let inner='',todo=0;
  for(const f of fs){const k=fkey(fid,i++,f),[l,ty,o,fl='']=f,sh=f[5];
   if(ctx.identityOnly&&['pw','user'].includes(k))continue;
   if(stage===1&&String(fl).includes('b'))continue;if(stage===2&&!String(fl).includes('b'))continue;
   let v=vals[k];if(ty==='tb')v=dropNationality(k,v);
    if(k==='ind_places'&&!taxRowsFilled(v||[])){const old=vals.ind_place||u?.s2d?.ind_place;if(old)v=[['محل صنعتی',old]]}
   if(k==='tx_people')v=migrateTaxPeople(v);if(fid==='tx2')v=migrateTx2(vals,k,v);if(fid==='tcq')v=migrateTcq(vals,k,v);const sensitive=fid==='txHandoff';
    const ceoNidRaw=(dropNationality('ceo',u?.s2d?.ceo||[])[0]||[])[1]||managerRow(u,'مدیرعامل')?.[2]||'';
    const fallback=fid==='tx7'?({co_name:u?.name,nat_id:u?.s2d?.nat_id||u?.reg?.nat_id,ceo_name:u?.s2d?.ceo?.[0]?.[0]||u?.reg?.ceo_name,ceo_nid:/^\d{10}$/.test(en(ceoNidRaw))?ceoNidRaw:undefined})[k]:fid==='tx2'?tx2Fallback(u,k):fid==='pcom'?pcomFallback(u,k):fid==='tcq'?tcqFallback(u,k,vals):undefined;
    const stored=sensitive||ty==='f'||ty==='fm'||k==='kb_registration_completed_on'||k==='affidavit_signed_on'?undefined:repoGet(u,k);
    const repoValue=stored??fallback;
    const fromRepo=u&&(v==null||v==='')&&repoValue!=null&&repoValue!=='';
    if(fromRepo)v=repoValue;
    if(k==='kb_products'&&u&&!taxRowsFilled(v||[]))v=kbFromTax(u)||v;
   const autoRound=fid==='tx5'&&k==='eval_round';
   if(autoRound&&(v==null||v===''))v=nextEvalRound(ctx.case);
   const fixed=fixedPhone(u,k);if(fixed)v=fixed;
   const force=!!fixed||(ctx.lockKeys||[]).includes(k)||autoRound;
   const prefilledCommitment=fid==='tx7'&&['co_name','ceo_name','nat_id','ceo_nid'].includes(k)&&!!repoValue;
    const ro=k!=='pw'&&(force||prefilledCommitment||(lock&&fromRepo&&SHARED.has(k)));
   const req=String(fl).includes('*')&&!(prefilledCommitment&&ro),w=String(fl).includes('w')||ty==='ta'||ty==='tb'||ty==='h'||ty==='nda'||ty==='r'||ty==='c'||ty==='tr'||ty==='fm';
   if(req&&ty!=='h'&&valEmpty(v,ty))todo++;
   let c='';const nm='data-k="'+k+'"';const dis=ro?' disabled':'';const rd=ro?' readonly':'';
   if(ty==='h'){let note=l;if(note.indexOf('[نام شرکت]')>=0){const nm=(u&&(repoGet(u,'co_name')||repoGet(u,'name')))||'';if(nm)note=note.split('[نام شرکت]').join(nm)}
    if(k==='tx_depr_ref'){inner+=taxDepreciation();continue}
    if(k==='tx_trl_ref'){inner+=taxAssetSlot('trl-guide.pdf','دانلود راهنمای TRL',true);continue}
    inner+='<p class="note w"'+(sh?' data-sh="'+esc(sh)+'"':'')+'>'+esc(note)+'</p>';continue}
   if(ty==='ta')c='<textarea '+nm+rd+(o?.words?' data-words="'+o.words+'"':'')+' rows="3">'+esc(v)+'</textarea>'+(o?.words?'<small class="word-count" aria-live="polite"></small>':'');
   else if(ty==='s'){let opts=o||'';if(typeof DEP_OPTS!=='undefined'&&DEP_OPTS[k]){const pv=(vals&&vals[DEP_OPTS[k]])||(u&&repoGet(u,DEP_OPTS[k]))||'';const list=(pv&&typeof IR_CITY!=='undefined'&&Object.hasOwn(IR_CITY,pv)?IR_CITY[pv]:null);opts=(list||[]).join('|');if(!pv)c='<select '+nm+' disabled data-city-value="'+esc(v||'')+'"><option value="">ابتدا استان را انتخاب کنید</option></select>'+selHint(v);else c='<select '+nm+dis+' data-city-value="'+esc(v||'')+'"><option value="">انتخاب کنید</option>'+String(opts).split('|').filter(Boolean).map(x=>'<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>').join('')+(list&&list.length?'<option value="@manual">سایر — ورود دستی</option>':'')+'</select>'+selHint(v)}else c='<select '+nm+dis+'><option value="">انتخاب کنید</option>'+String(opts).split('|').filter(Boolean).map(x=>'<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select>'+selHint(v)}
   else if(ty==='r'||ty==='y')c='<div class="opts">'+(o||YN).split('|').map(x=>'<label class="opt"><input type="radio" name="'+k+'" '+nm+' value="'+esc(x)+'"'+(x===v?' checked':'')+dis+'> '+esc(x)+'</label>').join('')+'</div>';
   else if(ty==='c')c='<div class="opts">'+(o||'').split('|').map(x=>'<label class="opt"><input type="checkbox" '+nm+' value="'+esc(x)+'"'+((v||[]).includes(x)?' checked':'')+dis+'> '+esc(x)+'</label>').join('')+'</div>';
   else if(ty==='nda')c='<label class="opt"><input type="checkbox" '+nm+' value="1"'+(v?' checked':'')+dis+'> '+esc(l)+'</label>';
   else if(ty==='f'){const b=blobOf(v);c='<label class="file"><input type="file" '+nm+fileAccept(k,l)+' data-fn="'+esc(b?b.n:'')+'" data-bid="'+esc(typeof v==='string'&&DB.blobs&&DB.blobs[v]?v:'')+'"'+dis+'><b>انتخاب فایل</b><em>'+(b?esc(b.n):'فایلی انتخاب نشده')+'</em></label>'+(b?fileA(b):'')+(b&&!ro?'<button class="gh" type="button" data-a="rmfile">حذف فایل</button>':'')}
   else if(ty==='fm'){const arr=Array.isArray(v)?v:[];c='<div class="fm"'+(ro?' data-ro="1"':'')+'><label class="file"><input type="file" multiple '+nm+fileAccept(k,l)+dis+'><b>افزودن فایل</b><em>چند فایل</em></label><ul class="fm-list" data-files="'+esc(encodeURIComponent(JSON.stringify(arr)))+'">'+multiFileItems(arr,ro)+'</ul></div>'}
   else if(ty==='d')c='<input '+nm+(ro?' disabled':o?.monthOnly?' data-cal="month"':' data-cal="1"')+' readonly value="'+esc(v||'')+'" placeholder="'+(o?.monthOnly?'انتخاب ماه و سال':'انتخاب از تقویم')+'">';
   else if(ty==='rl')c='<input class="money" dir="ltr" '+nm+' inputmode="numeric" '+rd+' value="'+esc(fmtMoney(v))+'" placeholder="۰">';
   else if(ty==='tr'){const p=parseTR(v);c=trHTML(p,ro)}
   else if(ty==='tb'){
     c=tbHTML(k,o,v,ro);
     // TODO-CLIENT: confirm the external-executor workbook headings and expected sheet.
     if(fid==='tx3'&&k==='tx_ext_list'&&!ro)c='<label class="file"><input type="file" data-import-executors accept=".csv,.xlsx"><b>بارگذاری اطلاعات از اکسل</b><em>CSV یا XLSX</em></label>'+c;
    }
   else c='<input '+nm+' type="'+(ty==='pw'?'password':ty==='e'?'email':'text')+'" value="'+esc(v)+'"'+rd+(ty==='pw'?' autocomplete="new-password"':'')+(ty==='m'?' inputmode="numeric" placeholder="۰۹۱۲۱۲۳۴۵۶۷" dir="ltr"':ty==='nid'?' inputmode="numeric" placeholder="کد ۱۰ رقمی" dir="ltr"':ty==='e'?' dir="ltr" placeholder="name@'+(o==='ac'?'university.ac.ir':'company.ir')+'"':k==='postal'||/(^|_)nat_id$/.test(k)?' inputmode="numeric" dir="ltr"':ty==='n'?' inputmode="numeric"':'')+'>';
   inner+='<div class="fld'+(w?' w':'')+(String(fl).includes('b')?' blue':'')+(ro?' ro':'')+'" data-fk="'+k+'" data-ty="'+ty+'" data-req="'+(req?1:'')+'"'+(sh?' data-sh="'+esc(sh)+'"':'')+'>'+(ty==='nda'?'':'<label>'+esc(l)+(req?' <i>*</i>':'')+'</label>')+c+(ro?'<small class="ro-hint">'+(k==='user'?'با همین کد وارد حساب می‌شوید':force&&k==='name'?'نام شرکت در فهرست نواکو':'پر شده از پروفایل')+'</small>':'')+'<small class="er"></small></div>'}
  if(inner)secs.push({st:st||('بخش '+fa(secs.length+1)),note,inner,todo})}
 if(secs.length===1&&/^بخش /.test(secs[0].st))secs[0].st='';
 let h='<div class="frm" data-f="'+fid+'"><div class="fp"><div class="bar2"><i></i></div><small></small></div>';
 if(secs.length>=3)h+='<nav class="sec-nav" aria-label="بخش‌ها"><span class="sec-lab">بخش '+fa(1)+' از '+fa(secs.length)+'</span>'+secs.map((s,n)=>'<a href="#sec-'+fid+'-'+n+'" data-sec="'+n+'" class="'+(n===0?'on':'')+(s.todo?' todo':'')+'" title="'+esc(s.st)+'">'+esc(fid==='tx3'?taxSecTitle(s.st):s.st)+'</a>').join('')+'</nav>';
 secs.forEach((s,n)=>{const body=(s.note?'<p class="note">'+esc(s.note)+'</p>':'')+'<div class="g">'+s.inner+'</div>';h+='<fieldset id="sec-'+fid+'-'+n+'" data-sec="'+n+'">'+(fid==='tx3'&&s.st?'<details class="tax-sec" open><summary>'+esc(s.st)+'<span aria-hidden="true">'+ic('caret-down',18)+'</span></summary>'+body+'</details>':(s.st?'<legend>'+esc(s.st)+'</legend>':'')+body)+'</fieldset>'});
 return h+'</div>'}
function parseTR(v){const m=en(v||'').match(/(\d{1,2}):(\d{2})(?:\s*(?:تا|[-–])\s*(\d{1,2}):(\d{2}))?/);return m?{fh:pad2(m[1]),fm:m[2],th:m[3]?pad2(m[3]):'',tm:m[4]||''}:{fh:'',fm:'',th:'',tm:''}}
function trHTML(p,ro){
 const input=(key,label,h,m)=>'<label>'+label+' <input dir="ltr" type="text" inputmode="numeric" data-time="1" data-part="'+key+'" value="'+(h&&m?h+':'+m:'')+'" placeholder="--:--" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" autocomplete="off" aria-label="ساعت '+label+'"'+(ro?' disabled':'')+'></label>';
 return '<div class="tr t2">'+input('from','از',p.fh,p.fm)+input('to','تا',p.th,p.tm)+'</div>';
}
function isFileCol(name){return /فایل|رزومه|پیوست/.test(name||'')}
function isYnCol(name){return /بله\/خیر|صادرات/.test(name||'')}
function fileAccept(key,label) {
 const images='.png,.jpg,.jpeg,.webp';
 const specific={ext_xlsx:'.xlsx',affidavit:'.pdf',fin_y1:'.pdf,.zip',fin_y2:'.pdf,.zip',eco_reg_file:'.pdf,.png,.jpg,.jpeg,.webp',product_imgs:images,tx_imgs:images,tx_id_card:images};
 if(specific[key])return ' accept="'+specific[key]+'"';
 const formats=[
  [/\bPDF\b|پی[‌ ]?دی[‌ ]?اف/i,'.pdf'],
  [/\bWord\b|(?:^|[^\p{L}])ورد(?!\p{L})/iu,'.doc,.docx'],[/\bExcel\b|اکسل/i,'.xls,.xlsx'],
  [/\bCSV\b/i,'.csv'],[/\bZIP\b|زیپ/i,'.zip'],
  [/\bDOCX\b/i,'.docx'],[/\bXLSX\b/i,'.xlsx'],
  [/\bPNG\b/i,'.png'],[/\bJPE?G\b/i,'.jpg,.jpeg'],[/\bWEBP\b/i,'.webp'],
  [/تصویر|عکس/,images],
 ];
 const accept=[...new Set(formats.filter(([pattern])=>pattern.test(label)).flatMap(([,extensions])=>extensions.split(',')))].join(',');
 return accept?' accept="'+accept+'"':'';
}
function colMeta(raw){const s=String(raw||'');let m=s.match(/^([\s\S]*?)::s=([\s\S]*)$/);if(m)return{label:m[1],type:'s',opts:m[2].split('|').filter(Boolean),raw:s};m=s.match(/^([\s\S]*?)::(f|d|n|rl|ck|yn|t|ta)$/);if(m)return{label:m[1],type:m[2],opts:[],raw:s};if(isFileCol(s))return{label:s,type:'f',opts:[],raw:s};if(isYnCol(s))return{label:s,type:'yn',opts:[],raw:s};return{label:s,type:'t',opts:[],raw:s}}
// Numbers Novaco entered for a subsidiary: shown everywhere, changed only by Novaco.
function fixedPhone(u,k){return u?.role==='sub'&&['mob','rd_mob','ceo_mob'].includes(k)?u.fixed?.[k==='mob'?'rd_mob':k]||'':''}
function fixedNote(){return U()?.fixed?'<p class="note">'+(U().fixed.ceo_mob&&U().fixed.rd_mob?'شماره همراه مدیرعامل و مدیر تحقیق و توسعه':U().fixed.ceo_mob?'شماره همراه مدیرعامل':'شماره همراه مدیر تحقیق و توسعه')+' را نواکو ثبت کرده است. برای تغییر، تیکت بفرستید. <button type="button" class="lnk" data-a="phoneticket">درخواست تغییر شماره</button></p>':''}
function cellInner(k,r,ci,meta,cell,ro){
 if(k==='ceo'&&r===0&&meta.label.startsWith('شماره همراه')&&fixedPhone(U(),'ceo_mob')){cell=fixedPhone(U(),'ceo_mob');ro=true}
 const dis=ro?' disabled':'',rd=ro?' readonly':'',attr=' data-k="'+k+'" data-r="'+r+'" data-c="'+ci+'"';
 if(meta.type==='f'){const b=blobOf(cell);return '<label class="file"><input type="file"'+attr+fileAccept('',meta.label)+' data-fn="'+esc(b?b.n:'')+'" data-bid="'+esc(typeof cell==='string'&&DB.blobs&&DB.blobs[cell]?cell:'')+'"'+dis+'><b>فایل</b><em>'+(b?esc(b.n):'انتخاب')+'</em></label>'+(b?fileA(b):'')+(b&&!ro?'<button class="gh" type="button" data-a="rmfile">حذف فایل</button>':'')}
 if(meta.type==='ta')return '<textarea rows="4"'+attr+rd+'>'+esc(cell||'')+'</textarea>';
 if(meta.type==='yn'||meta.type==='s'){const opts=meta.type==='yn'?['بله','خیر']:meta.opts;const v=cell||'';return '<select'+attr+dis+'><option value=""></option>'+opts.map(x=>'<option value="'+esc(x)+'"'+(x===v?' selected':'')+'>'+esc(/^[\d.]+$/.test(x)?fa(x):x)+'</option>').join('')+'</select>'+selHint(v)}
 if(meta.type==='d')return '<input'+attr+(ro?' disabled':' data-cal="1"')+' readonly value="'+esc(cell||'')+'">';
 if(meta.type==='rl')return '<input class="money" dir="ltr"'+attr+' inputmode="numeric" value="'+esc(fmtMoney(cell))+'"'+(k==='tx_cbs'&&ci===6?' readonly data-derived="1"':'')+rd+'>';
 if(meta.type==='ck')return '<input type="checkbox"'+attr+' aria-label="'+esc(fa(meta.label))+'"'+(cell?' checked':'')+dis+'>';
 if(meta.type==='n')return '<input'+attr+' inputmode="numeric" value="'+esc(cell||'')+'"'+rd+'>';
 return '<input'+attr+' value="'+esc(cell||'')+'"'+rd+'>'}
function tableRow(k,cols,r,v,label,repeat,ro){
 return '<tr><td class="rl" data-label="ردیف">'+esc(label||fa(r+1))+'</td>'+cols.map((x,ci)=>'<td data-label="'+esc(fa(x.label))+'">'+cellInner(k,r,ci,x,v?.[ci],ro)+'</td>').join('')+
  (repeat&&!ro?'<td><button class="gh" type="button" data-a="rmrow" aria-label="حذف ردیف">حذف</button></td>':'')+'</tr>';
}
function tbHTML(k,o,v,ro){
 const cols=splitCols(o.c||'').map(colMeta),rl=o.rl?.split('|');
 const n=rl?rl.length:o.fixed?(o.r||1):Math.max(o.cards?0:o.r||1,Array.isArray(v)?v.length:0);
 let html='<div class="tw'+(o.cards?' cards':'')+'"><table data-k="'+k+'"'+(o.cards?' data-cards="'+esc(o.cards)+'"':'')+(o.repeat?' data-repeat="1"':'')+' data-rule="'+esc(JSON.stringify(tableRule(k,o)))+'"><tr><th data-label="ردیف">'+(rl?'':'#')+'</th>'+cols.map(x=>'<th data-spec="'+esc(x.raw)+'">'+esc(fa(x.label))+'</th>').join('')+(o.repeat&&!ro?'<th></th>':'')+'</tr>';
 for(let r=0;r<n;r++){let row=v?.[r];if(k==='tx_cbs'&&Array.isArray(row)&&!row[6]){row=row.slice();row[6]=cbsRowTotal(row)}html+=tableRow(k,cols,r,row,rl?.[r]||(o.cards?o.cards+' '+fa(r+1):''),o.repeat,ro)}
 return html+'</table></div>'+(!ro&&tableRule(k,o).none?'<small class="tb-none">اگر موردی ندارید، در ستون اول ردیف ۱ بنویسید «ندارد».</small>':'')+(ro||o.fixed||rl?'':'<button type="button" class="gh" data-a="addrow">'+(o.add?ic('plus',18)+esc(o.add):'اضافه کردن ردیف')+'</button>');
}
function addTableRow(table,values){
 const k=table.dataset.k,r=table.rows.length-1,cols=[...table.querySelectorAll('th[data-spec]')].map(th=>colMeta(th.dataset.spec));
 table.tBodies[0].insertAdjacentHTML('beforeend',tableRow(k,cols,r,values,table.dataset.cards?table.dataset.cards+' '+fa(r+1):'',!!table.dataset.repeat,false));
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
  if(ty==='tb'){const a=[];d.querySelectorAll('table tr').forEach(tr=>{if(tr.rowIndex===0)return;const r=tr.rowIndex-1;tr.querySelectorAll('input,select,textarea').forEach(i=>{if(i.dataset.c==null||i.dataset.c==='')return;const ci=+i.dataset.c;(a[r]=a[r]||[])[ci]=i.type==='file'?(i.dataset.bid||i.dataset.fn||''):i.type==='checkbox'?(i.checked?'1':''):i.classList.contains('money')?(parseMoney(i.value)||i.value.trim()):i.value.trim()})});if(k==='tx_cbs')a.forEach(row=>{if(!row)return;row[6]=cbsRowTotal(row)});v[k]=a}
  else if(ty==='r'||ty==='y'){const c=d.querySelector('input:checked');v[k]=c?c.value:''}
  else if(ty==='c')v[k]=[...d.querySelectorAll('input:checked')].map(i=>i.value);
  else if(ty==='nda')v[k]=d.querySelector('input').checked?'1':'';
  else if(ty==='f'){const i=d.querySelector('input[type=file]');v[k]=i?(i.dataset.bid||i.dataset.fn||''):''}
  else if(ty==='fm'){try{v[k]=JSON.parse(decodeURIComponent(d.querySelector('.fm-list').dataset.files||'')||'[]')}catch(e){v[k]=[]}}
  else if(ty==='tr')v[k]=readTR(d);
   else if(ty==='rl'){const raw=d.querySelector('input').value;v[k]=parseMoney(raw)||raw.trim()}
  else if(d.querySelector('[data-city-text]')){const input=d.querySelector('[data-city-text]');v[k]=input.hidden?d.querySelector('select').value:input.value.trim()}
   else v[k]=(d.querySelector('input,textarea,select')||{}).value||''});
 return box.dataset.f==='kbsup'?applicableKbAccountAnswers(v):v}
function showMatch(cur,val){return String(val||'').split('|').includes(cur)}
function showIf(box){box.querySelectorAll('[data-sh]').forEach(d=>{const raw=d.dataset.sh||'',eq=raw.indexOf('='),k=raw.slice(0,eq),val=raw.slice(eq+1);const c=box.querySelector('.fld[data-fk="'+k+'"]');let cur='';if(c){const x=c.querySelector('input:checked')||c.querySelector('select');cur=x?x.value:''}d.hidden=!showMatch(cur,val)});const card=box.querySelector('.fld[data-fk=tx_id_card]');if(card){const ptype=box.querySelector('[data-k=tx_ptype]')?.value||'',goal=box.querySelector('[data-k=tx_goal]')?.value||'';if(taxProcessOnly({tx_ptype:ptype,tx_goal:goal}))card.hidden=true}box.querySelectorAll('fieldset').forEach(fs=>{const bits=[...fs.querySelectorAll('.fld,details.trl')];if(bits.length)fs.hidden=bits.every(el=>el.hidden)})}
function fieldLab(d){const t=((d.querySelector('label')||{}).textContent||d.dataset.fk||'').replace(/\s*\*+\s*$/,'').replace(/\s+/g,' ').trim();return t||d.dataset.fk||'فیلد'}
const numericMessages={invalid_company_id:'شناسه ملی شرکت باید ۱۱ رقم باشد',invalid_percent:'درصد باید بین ۰ و ۱۰۰ باشد',invalid_postal_code:'کد پستی باید ۱۰ رقمی باشد',invalid_number:'مقدار عددی معتبر وارد کنید'};
const affidavitDateMessages={
 invalid_affidavit_date:'برای تاریخ تکمیل ثبت‌نام و تاریخ تنظیم اقرارنامه یک تاریخ شمسی معتبر انتخاب کنید.',
 affidavit_date_mismatch:'تاریخ تنظیم اقرارنامه باید برابر با تاریخ تکمیل ثبت‌نام در سامانه daneshbonyan.ir باشد.'
};
const S2_INITIAL=8;
let tableError='';
function check(box,firstPage=false){const v=readF(box);let bad=0;
 const affidavitError=box.dataset.f==='kbsup'&&v.kb_account==='دارد'?affidavitDateError(v.kb_registration_completed_on,v.affidavit_signed_on):'';
 const initialOnly=firstPage||(box.dataset.f==='regs2'&&U()?.role==='sub');
 box.querySelectorAll('.fld').forEach(d=>{if(initialOnly&&Number(d.closest('fieldset')?.dataset.sec)>=S2_INITIAL)return;const k=d.dataset.fk,ty=d.dataset.ty,x=v[k];let m='';
  const lab=fieldLab(d),numericError=ty==='tb'?'':numericFormError(k,ty,x);
  if(!d.hidden){const empty=Array.isArray(x)?(ty==='tb'?!x.some(r=>r&&r.some(Boolean)):!x.length):!String(x||'').trim();
   if(ty==='tr'&&d.querySelector('input[data-time]:valid')&&[...d.querySelectorAll('input[data-time]')].some(i=>i.value)&&!x)m='«'+lab+'»: هر دو ساعت لازم است';
    else if(d.dataset.req&&empty)m='«'+lab+'» لازم است';
   else if(k==='affidavit_signed_on'&&affidavitError)m=affidavitDateMessages[affidavitError];
   else if(numericError)m='«'+lab+'»: '+numericMessages[numericError];
   else if(x&&ty==='m'&&!/^09\d{9}$/.test(en(x)))m='«'+lab+'»: شماره همراه ۱۱ رقمی با ۰۹';
   else if(x&&ty==='nid'&&!/^\d{10}$/.test(en(x)))m='«'+lab+'»: کد ملی ۱۰ رقمی';
   else if(x&&ty==='e'&&!/^\S+@\S+\.\S+$/.test(x))m='«'+lab+'»: ایمیل معتبر نیست';
   else if(x&&ty==='e'&&d.closest('[data-f=regf]')&&!/\.ac\.ir$/i.test(x))m='«'+lab+'»: ایمیل باید از دامنه دانشگاه (ac.ir) باشد';
   else if(k==='tx_reg_type'&&x){const goal=v.tx_goal,ok=goal==='بهبود فرایند تولید'?['طراحی مهندسی','ارتقاء فناوری']:['ساخت و تولید نمونه اولیه','واحد آزمایشی در مقیاس آزمایشگاهی، پایلوت یا نیمه‌صنعتی','طراحی مهندسی','تولید آزمایشی در مقیاس صنعتی','کارآزمایی بالینی','توسعه نرم‌افزار در حوزه فناوری اطلاعات'];if(!ok.includes(x))m='«'+lab+'»: این نوع با هدف انتخاب‌شده هم‌خوان نیست'}
   else if(x&&ty==='pw'&&k==='etebar_secret'&&x.length<12)m='رمز ارسال باید حداقل ۱۲ نویسه باشد';
    else if(x&&ty==='pw'&&k!=='etebar_pw'&&k!=='etebar_secret'&&pwProblem(x))m='«'+lab+'»: '+pwProblem(x);
   else if(box.dataset.f==='txcert'&&k==='txcert_0'&&x.trim().length<3)m='«'+lab+'»: شماره کامل گواهی را وارد کنید';
   else if(box.dataset.f==='txcert'&&k==='txcert_2'&&!(Number(parseMoney(x))>0))m='«'+lab+'»: مبلغ باید بیشتر از صفر باشد';
   else if(x&&ty==='rl'&&!parseMoney(x))m='«'+lab+'»: فقط رقم';
    else if(ty==='ta'&&d.querySelector('[data-words]')&&wordCount(x)>+d.querySelector('[data-words]').dataset.words)m='«'+lab+'»: حداکثر '+fa(d.querySelector('[data-words]').dataset.words)+' کلمه';
    else if(ty==='tb'){
     const table=d.querySelector('table');
     const rule=JSON.parse(table.dataset.rule),head=i=>table.rows[0].cells[i+1],isFile=i=>colMeta(head(i).dataset.spec).type==='f';
     const gap=tableGap(rule,x.map(row=>row?.map((v,i)=>v&&isFile(i)&&!blobOf(v)?'':v)));
     table.querySelectorAll('.miss').forEach(c=>c.classList.remove('miss'));
     if(gap){
      const tr=table.rows[gap.r+1],name=tr?.cells[0].textContent.trim(),labelled=name&&!/^[\d۰-۹]+$/.test(name);
      gap.c.forEach(c=>tr?.cells[c+1]?.classList.add('miss'));
      m='«'+lab+'»: '+(labelled?'«'+name+'»':'ردیف '+fa(gap.r+1))+' کامل نیست. '+gap.c.slice(0,3).map(c=>head(c).textContent.trim()).join('، ')+(gap.c.length>3?' و '+fa(gap.c.length-3)+' مورد دیگر':'')+' را پر کنید';
     }
     else if(x.some(row=>row?.some((v,i)=>v&&colMeta(table.rows[0].cells[i+1].dataset.spec).type==='rl'&&!parseMoney(v))))m='«'+lab+'»: مبلغ باید عدد باشد';
     else if(x.some(row=>row?.some((v,i)=>{const cm=colMeta(table.rows[0].cells[i+1].dataset.spec);return tableError=numericFormError('',cm.type,v,cm.label)})))m='«'+lab+'»: '+numericMessages[tableError];
     else if(k==='tx_wbs'){const e=wbsError(x);if(e)m='«'+lab+'»: ردیف '+fa(e.i+1)+'، '+wbsMessages[e.code]}
     else if(k==='tx_modules'&&v.tx_tech===TAX_IT&&empty)m='«'+lab+'» برای حوزه فناوری اطلاعات لازم است';
     else if(k==='tx_cbs'){const i=x.findIndex(row=>row?.some(Boolean)&&!cbsRowTotal(row));if(i>=0)m='«'+lab+'»: ردیف '+fa(i+1)+'، '+(x[i][0]===TAX_MACHINE?'نرخ استهلاک (بین ۰ و ۱۰۰ درصد) لازم است':'میزان و مبلغ را کامل کنید')}
    }
   else if(x&&ty==='f'&&k==='ext_xlsx'&&!/\.xlsx$/i.test((blobOf(x)||{}).n||''))m='«'+lab+'»: فقط فایل xlsx'
   else if(x&&ty==='f'&&k==='affidavit'&&!/\.pdf$/i.test((blobOf(x)||{}).n||''))m='«'+lab+'»: فقط فایل PDF'
   else if(x&&ty==='f'&&k==='eco_reg_file'&&!/\.(pdf|png|jpe?g|webp)$/i.test((blobOf(x)||{}).n||''))m='«'+lab+'»: فقط PDF یا تصویر'
   else if(x&&ty==='tr'&&(!parseTR(x).th||x.slice(0,5)>=x.slice(6)))m='«'+lab+'»: بازه ساعت را کامل کنید'}
  const er=d.querySelector('.er');if(er)er.textContent=m;d.classList.toggle('bad',!!m);if(m)bad++});
 const alert=box.querySelector('.form-alert'),blank=!bad&&box.querySelector('.fld:not([data-ty=h])')&&!hasAnswer(v);
 if(blank)bad=1;
 if(bad){let note=alert;if(!note){note=document.createElement('p');note.className='form-alert';note.setAttribute('role','alert');box.prepend(note)}note.textContent=blank?'هنوز به هیچ سؤالی پاسخ نداده‌اید.':fa(bad)+' مورد نیاز به اصلاح دارد';if(blank)note.scrollIntoView({block:'center',behavior:'smooth'});const f=box.querySelector('.bad');if(f){if(box.closest('.s2pages'))s2Page(Number(f.closest('fieldset')?.dataset.sec)>=S2_INITIAL);f.scrollIntoView({block:'start',behavior:'smooth'});const gapCell=f.querySelector('td.miss'),c=(gapCell||f).querySelector('input:not([type=hidden]):not([type=file]),textarea,select');if(gapCell)setTimeout(()=>gapCell.scrollIntoView({block:'center',inline:'center',behavior:R4_REDUCED?'auto':'smooth'}),60);if(c)try{c.focus({preventScroll:true})}catch(e){try{c.focus()}catch(x){}}}}
 else if(alert)alert.remove();
 return bad?null:v}
function bindCities(box){
 if(box)bindTech(box);
 if(!box||typeof DEP_OPTS==='undefined')return;
 for(const [key,provinceKey] of Object.entries(DEP_OPTS)){
  const fld=box.querySelector('.fld[data-fk="'+key+'"]'),city=fld?.querySelector('select');
  const province=box.querySelector('.fld[data-fk="'+provinceKey+'"] select');
  if(!city||!province)continue;
  const list=Object.hasOwn(IR_CITY,province.value)?IR_CITY[province.value]:null;
  const old=fld.dataset.province;
  if(!fld.querySelector('[data-city-text]'))city.insertAdjacentHTML('afterend','<input data-city-text aria-label="نام شهر" type="text" placeholder="نام شهر را وارد کنید">');
  const input=fld.querySelector('[data-city-text]');
  if(!province.value){
   const options=CITIES_ALL.split('|');
   city.innerHTML='<option value="">ابتدا استان را انتخاب کنید</option>'+options.map(x=>'<option>'+esc(x)+'</option>').join('');
   city.value='';
   city.disabled=true;
   input.value='';
   input.hidden=true;
   fld.dataset.province='';
   continue;
  }
  city.disabled=!!fld.closest('.frm')?.querySelector('.fld[data-fk="'+provinceKey+'"] select')?.disabled;
  const manualOnly=!!province.value&&!list?.length;
  if(old!==province.value){
   const initial=old===undefined||old===''?(city.value||city.dataset.cityValue||''):'';
   const options=list||[];
   city.innerHTML='<option value="">انتخاب کنید</option>'+options.map(x=>'<option>'+esc(x)+'</option>').join('')+
    (province.value&&!manualOnly?'<option value="@manual">سایر — ورود دستی</option>':'');
   const keep=initial&&(manualOnly||options.includes(initial)||!!province.value&&!options.length);
   const manual=manualOnly||(keep&&initial&&!options.includes(initial));
   city.value=manual&&!manualOnly?'@manual':(keep?initial:'');
   input.value=manual?initial:'';
   fld.dataset.province=province.value;
   if(!keep)delete fld.dataset.done;
  }
  city.hidden=manualOnly;
  input.hidden=!manualOnly&&city.value!=='@manual';
  input.readOnly=city.disabled;
 }
}
function sample(box){showIf(box);sample1(box);bindCities(box);showIf(box);sample1(box)}
function sample1(box){box.querySelectorAll('.fld').forEach(d=>{if(d.hidden||d.dataset.done||d.classList.contains('ro'))return;d.dataset.done=1;const ty=d.dataset.ty;
 if(ty==='tb'){d.querySelectorAll('tr').forEach(tr=>{const rule=JSON.parse(tr.closest('table').dataset.rule);if(tr.rowIndex!==1&&tr.rowIndex>Math.max(rule.all,rule.col)&&![...tr.querySelectorAll('input,select,textarea')].some(i=>i.type==='checkbox'?i.checked:i.type==='file'?i.dataset.bid:i.value))return;tr.querySelectorAll('input,select,textarea').forEach(i=>{if(rule.col&&i.dataset.c!=='0')return;const head=(i.closest('table')?.rows[0]?.cells[i.closest('td')?.cellIndex]||{}).textContent||'';if(i.type==='file'){const b=putBlob('نمونه.pdf',DEMO_URL);i.dataset.fn='نمونه.pdf';i.dataset.bid=b;const em=i.parentNode.querySelector('em');if(em)em.textContent='نمونه.pdf'}else if(i.type==='checkbox'){i.checked=true}else if(i.tagName==='SELECT'){if(!i.value&&i.options.length>1)i.selectedIndex=1}else if(i.dataset.cal){if(!i.value)i.value=fa('1405')+'/'+fa('09')+'/'+fa('01')}else if(i.getAttribute('inputmode')==='numeric'){if(!i.value)i.value=d.dataset.fk==='tx_wbs'&&i.closest('td')===tr.cells[3]?'100':/TRL/.test(head)?'3':'1'}else if(!i.value)i.value=d.dataset.fk==='tx_wbs'&&i.closest('td')===tr.cells[1]?'1.0':/کد ملی/.test(head)?'0012345678':'نمونه'})})}
 else if(ty==='r'||ty==='y'){const i=d.querySelector('input');if(i)i.checked=true}
 else if(ty==='c'||ty==='nda'){const i=d.querySelector('input');if(i)i.checked=true}
 else if(ty==='f'){const i=d.querySelector('input');const b=putBlob('نمونه.pdf',DEMO_URL);i.dataset.fn='نمونه.pdf';i.dataset.bid=b;d.querySelector('em').textContent='نمونه.pdf'}
 else if(ty==='fm'){const ul=d.querySelector('.fm-list');const b=putBlob('نمونه.pdf',DEMO_URL);ul.dataset.files=encodeURIComponent(JSON.stringify([b]));ul.innerHTML='<li><span><b>نمونه.pdf</b></span><button type="button" class="fm-x" data-a="fmrm" data-i="0">×</button></li>'}
 else if(ty==='s'){const manual=d.querySelector('[data-city-text]:not([hidden])');if(manual){if(!manual.value)manual.value='نمونه';return}const s=d.querySelector('select');if(!s||s.options.length<2){delete d.dataset.done;return}if(s.selectedIndex<1)s.selectedIndex=1}
 else if(ty==='d'){const i=d.querySelector('input');if(i&&!i.value)i.value=fa('1405')+'/'+fa('09')+'/'+fa('01')}
 else if(ty==='rl'){const i=d.querySelector('input');if(i&&!i.value)i.value=fmtMoney('1000000')}
 else if(ty==='tr'){d.querySelectorAll('input[data-time]').forEach((i,n)=>{i.value=n?'11:00':'10:00'})}
 else{const i=d.querySelector('input,textarea');if(!i||i.value)return;const k=d.dataset.fk;i.value=k==='postal'?'1234567890':/(^|_)nat_id$/.test(k)?'10101234567':{m:'09120000000',nid:'0012345678',e:/ac/.test(i.placeholder||'')?'test@ut.ac.ir':'test@co.ir',n:'1000000',pw:k==='etebar_secret'?'test-only-secret-1405':'demo1234',ta:'متن نمونه برای نمایش روند.'}[ty]||'نمونه'}});showIf(box)}
document.addEventListener('change',async e=>{const t=e.target;
 if(t.id==='taxst'){filterTax();return}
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
 if(t.type==='file'&&!t.multiple){const f=t.files&&t.files[0];if(f){const owner=currentCase()?.id;const r=new FileReader();r.onload=()=>{if(!t.isConnected||(owner&&currentCase()?.id!==owner))return;const bid=putBlob(f.name,r.result);t.dataset.fn=f.name;t.dataset.bid=bid;const em=t.parentNode.querySelector('em');if(em)em.textContent=f.name;ensureRmFile(t);if(t.id==='call-workbook'){const c=currentCase();if(c&&c.uid===ME&&c.cur==='c5')c.callWorkbook=bid}save()};r.readAsDataURL(f)}else{t.dataset.fn='';t.dataset.bid=''}}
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
document.addEventListener('change',e=>{if(e.target.id==='mmode'){const online=e.target.value==='online';document.querySelectorAll('[data-meet]').forEach(el=>{el.hidden=el.dataset.meet!==(online?'online':'inperson')})}});
document.addEventListener('input',e=>{if(e.target.matches?.('[data-find],[data-find-st]')){filterFound();return}if(e.target.id==='subq'){filterSubs();return}if(e.target.id==='taxq'||e.target.id==='taxst'){filterTax();return}if(e.target.id==='snm'&&invMandatory(e.target.value)){const c=$('#sinv');if(c)c.checked=true}if(e.target.classList&&e.target.classList.contains('money')){if(/[^\d/,٬]/.test(en(e.target.value)))return;const v=fmtMoney(e.target.value);if(e.target.value!==v)e.target.value=v}if(e.target.dataset&&e.target.dataset.k==='tx_cbs'&&['0','2','3','4'].includes(e.target.dataset.c))paintCbsTotal(e.target.closest('tr'))});

const SVt=c=>SV[c.svc];
function stepOf(c){if(!c||!SV[c.svc])return null;const legacy={call:{c15:'c15b'},need:{n11b:'n12',n17b:'xok'},tax:{t1:'t2',t13:'t17'}};const mapped=legacy[c.svc]?.[c.cur];if(mapped)c.cur=mapped;const st=SV[c.svc].st;let s=st.find(x=>x.id===c.cur);if(!s){const back=(c.vis||[]).slice().reverse().find(i=>st.some(x=>x.id===i));c.cur=back||st[0].id;s=st.find(x=>x.id===c.cur)}return s}
function caseNew(uid,svc,x){const start=svc==='tax'&&taxReady(DB.users.find(u=>u.id===uid))?'t14':SV[svc].st[0].id;const c=Object.assign({id:id('c'),uid,svc,cur:start,vis:[start],log:[],d:{},meet:{},xs:{},team:[],thread:{},at:now()},x||{});DB.cases.push(c);notifyNext(c);save();return c}
function nextOf(c,s){if(!s)return null;if(s.next)return s.next;const a=SVt(c).st,i=a.indexOf(s);return a[i+1]&&a[i+1].id}
function publishPlan(c){const u=DB.users.find(x=>x.id===c.uid),d=c.d.p1||{};if(DB.plans.some(p=>p.cid===c.id))return;DB.plans.push({id:id('p'),cid:c.id,uid:c.uid,co:u&&u.name,t:d.title||'طرح',d})}
function adv(c,to,who,txt,extra){const won=c.won;advance(c,to,who,txt,extra);if(!R4&&c.cur==='xok'&&!won){c.won=1;for(const id of caseApplicantIds(c))pts(DB.users.find(u=>u.id===id),POINTS.finish,'پایان موفق '+SV[c.svc].t);save()}}
function advance(c,to,who,txt,extra){const s=stepOf(c);to=to||nextOf(c,s);if(!to){toast('گام بعدی تعریف نشده');return}c.log.push(Object.assign({s:s.id,st:s.t,who,txt:txt||'',at:now()},extra||{}));c.cur=to;c.vis.push(to);const n=stepOf(c);
 if(c.svc==='call'&&['c11r','xrej'].includes(to)&&!c.log.some(l=>l.notice==='call-rejection')){
  c.log.push({s:s.id,st:s.t,who:novacoName(),txt:CALL_REJECTION,at:now(),notice:'call-rejection'});
 }
 if(c.svc==='fb'&&s.id==='m3a')c.form3SubmittedBy=ME;
 if(n&&n.k==='end'&&c.svc==='plans'&&to==='xok')publishPlan(c);notifyNext(c,txt,s);save()}
function fdt(t){t=String(t==null?'':t);if(!/^\d{4}-\d\d-\d\dT/.test(t))return t;const d=new Date(t);if(isNaN(d))return t;try{return d.toLocaleString('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'})}catch(e){return t}}
function caseTitle(c){const x=SVt(c).t;if(c.call){const cl=DB.calls.find(k=>k.id===c.call);return x+' — '+(cl?cl.title:'')}if(c.plan){const p=DB.plans.find(k=>k.id===c.plan);return x+' — '+(p?p.t:'')}let extra='';for(const k of Object.keys(c.d||{})){const f=c.d[k];if(f&&(f.title||f.prod_name||f.nd1_0)){extra=f.title||f.prod_name||f.nd1_0;break}}return x+(extra?' — '+extra:'')}
const userForm=c=>Object.keys(c.d||{}).some(k=>{const s=SVt(c).st.find(x=>x.id===k);return s&&s.a==='u'&&s.k==='form'});
function invGate(u=U()){const left=u?invShort(u.pts,u.mand):0;return {ok:!left,left,text:left?'سرمایه‌گذاری با '+fa(INV_POINTS)+' امتیاز باز می‌شود. '+fa(left)+' امتیاز دیگر لازم دارید.':''}}
const ACT={u:'شما',n:'نواکو',x:'تیم متخصصین','-':''};
function meetUrl(v){try{const u=new URL(String(v||'').trim());return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}}
function meetPlain(m){if(!m)return '';return esc(fa(m.d))+'، ساعت '+esc(fa(String(m.tm||'').replace(/^(\d\d:\d\d)-(\d\d:\d\d)$/,'$1 تا $2')))+(m.mode==='online'?'، آنلاین':m.mode==='inperson'?'، حضوری':'')+(m.pl?'، '+esc(m.pl):'')+(m.note?' — '+esc(m.note):'')}
function meetTxt(m){if(!m)return '';const href=meetUrl(m.pl);const place=href?'<a href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(m.pl)+'</a>':(m.pl?esc(m.pl):'');return esc(fa(m.d))+'، ساعت '+esc(fa(String(m.tm||'').replace(/^(\d\d:\d\d)-(\d\d:\d\d)$/,'$1 تا $2')))+(m.mode==='online'?'، آنلاین':m.mode==='inperson'?'، حضوری':'')+(place?'، '+place:'')+(m.note?' — '+esc(m.note):'')}
function fbLegacyMakers(fid,v){return fid==='fb1'&&v&&v.fb1_21?String(v.fb1_21):''}
function summ(fid,v){if(!FORMS[fid]||!v)return '';let i=0,o=[];for(const f of fields(fid)){const k=fkey(fid,i++,f),x=v[k];if(x==null||x===''||(Array.isArray(x)&&!x.length)||f[1]==='nda'||f[1]==='pw')continue;let show;if(f[1]==='f'|| (typeof x==='string'&&DB.blobs&&DB.blobs[x]))show=fileA(x);else if(f[1]==='fm')show=(x||[]).map(fileA).join(' ');else if(Array.isArray(x))show=esc(x.filter(r=>r&&r.some&&r.some(Boolean)).map(r=>r.map(c=>blobOf(c)?blobOf(c).n:c).filter(Boolean).join('، ')).join(' | '));else show=esc(x);o.push(esc(f[0])+' : '+show)}const legacy=fbLegacyMakers(fid,v);if(legacy)o.push('سازندگان اصلی خارجی و مدل محصول مرجع : '+esc(legacy));return o.join('، ')}
function submittedSheet(fid,values,title,open){if(!FORMS[fid]||!values)return '';const body=reviewedFields(fid,values);return body?'<details class="submitted-sheet"'+(open?' open':'')+'><summary>'+esc(title)+'</summary><dl class="dsheet">'+body+'</dl></details>':''}
function foreQuestStep(c){return (SVt(c).st||[]).find(s=>['o_epc','o_prod','o_inv'].includes(s.id)&&c.d[s.id])}
function caseSubmittedViews(c){let h='';
 if(c.svc==='fore'){
  if(c.d.o4)h+='<section class="submitted-sheet"><h3>سند آینده‌پژوهی و نقشه راه</h3><p>'+escFileLink(submittedFile(c,'o4'),'دانلود سند آینده‌پژوهی و نقشه راه')+'</p></section>';
  const q=foreQuestStep(c);if(q)h+=submittedSheet(q.f,c.d[q.id],'پرسشنامه ارسال‌شده',true)}
 if(c.svc==='kbp'&&c.d.k4)h+=submittedSheet('kbmain',c.d.k4,'فرم ۱ ارسال‌شده',true);
 if(c.svc==='kbp'&&c.d.k7)h+=submittedSheet('kbsup',c.d.k7,'فرم ۲ ارسال‌شده',true);
 if(c.svc==='fb'&&c.d.m1a)h+=submittedSheet('fb1',c.d.m1a,'فرم ۱ ارسال‌شده',true);
 if(c.svc==='fb'&&c.d.m2a)h+=submittedSheet('fb2',c.d.m2a,'فرم ۲ ارسال‌شده',true);
 if(c.svc==='fb'&&c.d.m3a)h+=submittedSheet('fb3',c.d.m3a,'فرم ۳ ارسال‌شده',true);
 if(c.svc==='tax')h+=taxSubmittedHTML(c);
 return h}
function tlItem(c,s,st,admin){const logs=(c.log||[]).filter(l=>l.s===s.id);const hid=!admin&&s.noview&&c.d[s.id];const showRes=!hid&&s.a==='n'&&c.d[s.id]&&s.f&&(admin||!isStaffStep(s));
 const ownQuest=c.svc==='fore'&&['o_epc','o_prod','o_inv'].includes(s.id)&&c.d[s.id]&&!hid;
 return '<li class="'+st+'"><div class="th"><b>'+esc(s.t)+'</b>'+(s.a!=='-'?'<span class="who '+s.a+'">'+esc(stepActors(c,s))+'</span>':'')+'</div>'+(c.meet&&c.meet[s.id]?'<div class="mt">'+meetTxt(c.meet[s.id])+'</div>':'')+(ownQuest?'<details class="res"><summary>مشاهده پرسشنامه ارسال‌شده</summary><dl class="dsheet">'+reviewedFields(s.f,c.d[s.id])+'</dl></details>':'')+(showRes?'<div class="res">'+summ(s.f,c.d[s.id])+'</div>':'')+(hid?'<div class="res"><small>پرسشنامه ثبت شد و فقط برای کارشناسان نواکو قابل مشاهده است.</small></div>':'')+logs.map(l=>'<div class="lg"><time>'+esc(fdt(l.at))+'</time><span>'+esc(l.who)+(l.txt?' : '+esc(l.txt):'')+(l.file?'، '+fileA(l.file):'')+'</span></div>').join('')+'</li>'}
function fbBranchSteps(c){
 if(c.svc!=='fb')return null;
 const pick=(c.d&&c.d.f0&& (c.d.f0.fid_0||c.d.f0.fb_role||Object.values(c.d.f0)[0]))||'';
 const seen=new Set([...(c.vis||[]),c.cur]);
 const prefix=[...seen].some(id=>String(id).startsWith('m1'))?'m1':[...seen].some(id=>String(id).startsWith('m2'))?'m2':[...seen].some(id=>String(id).startsWith('m3'))?'m3':'';
 const role=prefix||(/کارفرما:/.test(pick)?'m1':/پیمانکار:/.test(pick)?'m2':/کارفرما و پیمانکار/.test(pick)?'m3':'');
 if(!role)return null;
 return id=>id==='f0'||id==='xok'||id==='xrej'||String(id).startsWith(role)||String(id).startsWith('m4');
}
function turnOf(c){const s=stepOf(c);if(!s||s.k==='end')return '';if(isStaffStep(s)||s.a==='n')return 'n';return s.a}
function roadHTML(c,admin){
 const m=roadMap(c);if(!m.n)return '';
 const turn=turnOf(c),mine=turn==='u'&&!admin,step=Math.min(m.at+1,m.n);
 const chip=m.done?'<span class="rm-turn ok">تکمیل شد</span>':m.stop?'<span class="rm-turn stop">پایان بدون تأیید</span>':'<span class="rm-turn '+(mine?'me':'')+'">'+(turn==='u'?(admin?'نوبت شرکت':'نوبت شما'):turn==='x'?'نوبت متخصصین':'نوبت نواکو')+'</span>';
 const now=m.done||m.stop?'':m.steps[m.at].t;
 if(!admin)return caseSky(c,m,turn,chip);
 return '<nav class="rm" aria-label="نقشه راه پرونده"><div class="rm-h"><h3>نقشه راه</h3><span class="rm-c">'+(m.done?'همه گام‌ها انجام شد':'گام '+fa(step)+' از '+fa(m.n))+'</span>'+chip+'</div>'+
  (now?'<p class="rm-now"><b>'+esc(now)+'</b>'+(m.steps[m.at+1]?'<span>گام بعد: '+esc(m.steps[m.at+1].t)+'</span>':'')+'</p>':'')+
  '<ol style="--n:'+m.n+'">'+m.steps.map((s,i)=>'<li class="'+s.state+' '+s.who+'"'+(s.state==='cur'?' aria-current="step"':'')+'><i aria-hidden="true">'+(s.state==='done'?ic('check',16):fa(i+1))+'</i><div><b>'+esc(s.t)+'</b><small>'+({done:'انجام شد',stop:'متوقف شد',cur:'در حال انجام'}[s.state]||(s.who==='u'?(admin?'با شرکت':'با شما'):'با نواکو'))+'</small></div></li>').join('')+'</ol>'+
  '<button type="button" class="rm-more" data-a="rmtoggle" aria-expanded="false">دیدن همه گام‌ها</button></nav>';
}
function caseSky(c,m,turn,chip){
 const s=stepOf(c),nodes=m.steps.map(x=>({t:x.t,state:x.state,note:{done:'انجام شد',stop:'متوقف شد',cur:'در حال انجام'}[x.state]||(x.who==='u'?'با شما':'با نواکو')}));
 nodes.push({t:(ROUTES[c.svc]||ROUTES.me).goal,goal:1,state:m.done?'done':'next',note:m.done?'رسیدید':'مقصد'});
 const live=m.done?'این مسیر کامل شد و در «آسمان شما» روشن می‌ماند.':m.stop?'این درخواست در همین گام پایان یافت.':turn==='u'?(s.k==='form'?'':'یک انتخاب تا گام بعد'):turn==='x'?'متخصصین در حال کار هستند. فعلاً کاری لازم نیست.':'نواکو در حال انجام این گام است. فعلاً کاری لازم نیست.';
 return skyRoute({id:c.id,key:c.svc,nodes,mode:turn==='u'&&s.k==='form'?'form':'',turn,cls:m.done?'won':m.stop?'halt':'',title:'مسیر '+SV[c.svc].t.replace(/^مسیر /,'').replace(/ \(.*\)$/,''),count:m.done?'همه گام‌ها انجام شد':'گام '+fa(Math.min(m.at+1,m.n))+' از '+fa(m.n),chip,live,label:'نقشه راه پرونده'});
}
const S2_SHORT=['هویت شرکت','نشانی','مدیرعامل','هیئت مدیره','تحقیق و توسعه','پرسش‌های ثبت‌نام','مدارک مالی','مدل فعالیت'];
function s2Sky(u){
 const all=FORMS.regs2.s.slice(0,u.role==='sub'?undefined:5),later=!!(S.second||S.s2extra);
 const part=(a,b,key,goal,title,hide)=>{const nodes=all.slice(a,b).map((s,k)=>({t:a===0?S2_SHORT[k]||s[0]:s[0],state:k?'next':'cur',note:'',act:' data-a="secgo" data-i="'+(a+k)+'"'}));nodes.push({t:goal,goal:1,state:'next',note:'مقصد'});
  return skyRoute({id:'s2:'+u.id+':'+a,key,nodes,mode:'secs',title,cls:'sk-s2',attr:' data-from="'+a+'" data-upto="'+Math.min(b,all.length)+'"'+(hide?' hidden':''),label:title})};
 return part(0,S2_INITIAL,'reg','خدمات باز می‌شود','مسیر اطلاعات شرکت',later)+(all.length>S2_INITIAL?part(S2_INITIAL,all.length,'reg2','۲۰ امتیاز','مسیر اطلاعات تکمیلی',!later):'');
}
function routeOf(k,u){
 const list=DB.cases.filter(c=>c.svc===k&&fbParticipant(c,u.id)),done=list.find(c=>c.cur==='xok'),open=list.filter(c=>!['xok','xrej'].includes(c.cur)).at(-1),c=done||open;
 if(c)return {c,m:roadMap(c)};
 const m=roadMap({svc:k,cur:'',vis:[]});return {m:{...m,at:0,started:false}};
}
function mySkyHTML(u){
 const keys=ACCESS[u.role].filter(k=>SV[k]&&!(k==='call'&&u.role==='nkb')),rows=keys.map(k=>({k,...routeOf(k,u)})),won=rows.filter(x=>x.m.done).length;
 return '<section class="sky my-sky"><canvas data-stars aria-hidden="true"></canvas><div class="rm-h"><h3>آسمان شما</h3><span class="rm-c">'+fa(won)+' از '+fa(rows.length)+' مسیر کامل شده</span></div><div class="sk-grid">'+rows.map(({k,c,m})=>'<button type="button" class="sk-tile'+(m.done?' won':c?'':' idle')+'" data-a="rmgo" '+(c?'data-to="case" data-c="'+esc(c.id)+'"':'data-to="'+(k==='call'?'calls':k==='plans'&&u.role==='sub'?'plist':'start')+'" data-s="'+k+'"')+'>'+miniRoute(k,m)+'<b>'+esc(SV[k].t.replace(/ \(.*\)$/,''))+'</b><small>'+(m.done?'کامل شد':c?'گام '+fa(Math.min(m.at+1,m.n))+' از '+fa(m.n):'شروع نشده')+'</small></button>').join('')+'</div></section>';
}
// Dashboard: where the account stands overall, and which open request needs the user now.
function journey(u){
 const mine=DB.cases.filter(c=>fbParticipant(c,u.id)&&SV[c.svc]);
 const svc=(k,go)=>{const list=mine.filter(c=>c.svc===k),ok=list.some(c=>c.cur==='xok'),open=list.filter(c=>!['xok','xrej'].includes(c.cur)).at(-1);
  if(open){const m=roadMap(open);return {t:SV[k].t,state:ok?'done':'cur',note:'گام '+fa(Math.min(m.at+1,m.n))+' از '+fa(m.n),act:' data-a="rmgo" data-to="case" data-c="'+esc(open.id)+'"'}}
  return {t:SV[k].t,state:ok?'done':'next',note:ok?'تکمیل شد':go||'شروع نشده',act:' data-a="rmgo" data-to="start" data-s="'+k+'"'}};
 const steps=[{t:'ثبت‌نام',state:'done',note:'انجام شد'}];
 if(u.role==='fac'){steps.push({t:'تکمیل پروفایل',state:u.prof?.done?'done':'cur',note:u.prof?.done?'انجام شد':'نوبت شما',act:' data-a="rmgo" data-to="prof"'});steps.push({t:'فراخوان‌ها',state:mine.some(c=>c.svc==='call')?'cur':'next',note:mine.some(c=>c.svc==='call')?'در جریان':'شروع نشده',act:' data-a="rmgo" data-to="calls"'});return steps}
 steps.push({t:'اطلاعات شرکت',state:u.s2?'done':'cur',note:u.s2?'انجام شد':'نوبت شما'});
 if(u.role!=='sub')steps.push({t:'تأیید نواکو',state:u.ast==='ok'?'done':'cur',note:u.ast==='ok'?'انجام شد':'در حال بررسی'});
 if(ACCESS[u.role].includes('kbp'))steps.push(svc('kbp'));
 if(u.role==='kb')steps.push({t:'فراخوان‌ها',state:mine.some(c=>c.svc==='call')?'cur':'next',note:mine.some(c=>c.svc==='call')?'در جریان':'شروع نشده',act:' data-a="rmgo" data-to="calls"'});
 steps.push(svc('tax'));
 if(ACCESS[u.role].includes('inv'))steps.push(svc('inv',invGate(u).ok?'':'با '+fa(INV_POINTS)+' امتیاز'));
 return steps;
}
function journeyHTML(u){
 const steps=journey(u),left=steps.filter(s=>s.state!=='done').length;
 const first=steps.findIndex(s=>s.state==='cur'),at=first<0?steps.findIndex(s=>s.state!=='done'):first,now=steps[at];
 return skyRoute({id:'me:'+u.id,key:'me',nodes:steps.map((s,i)=>({...s,state:s.state==='done'?'done':i===at?'cur':'next'})),cls:'jr'+(left?'':' won'),title:'نقشه راه شما',count:left?fa(steps.length-left)+' از '+fa(steps.length)+' گام انجام شده':'همه گام‌ها انجام شد',live:now?'گام فعلی: '+now.t+(now.note?'، '+now.note:''):'همه گام‌های اصلی را پشت سر گذاشته‌اید.',label:'نقشه راه شما'});
}
function openWork(u){return DB.cases.filter(c=>fbParticipant(c,u.id)&&SV[c.svc]&&stepOf(c)&&stepOf(c).k!=='end').map(c=>({c,me:turnOf(c)==='u',m:roadMap(c)})).sort((a,b)=>b.me-a.me)}
const OPEN_SHOWN=6;
function openWorkHTML(u){
 const open=openWork(u);
 if(!open.length)return '';
 const shown=open.slice(0,OPEN_SHOWN);
 return '<section class="ow"><div class="sech"><h2>درخواست‌های باز</h2><span>'+(open.some(x=>x.me)?fa(open.filter(x=>x.me).length)+' مورد نوبت شماست':'منتظر نواکو')+'</span></div><div class="ow-l">'+shown.map(({c,me,m})=>'<button class="ow-i" data-a="case" data-c="'+esc(c.id)+'"><span class="ow-t"><b>'+esc(caseTitle(c))+'</b><small>'+esc(pubStepTitle(c))+'</small></span>'+miniRoute(c.svc,m)+'<span class="rm-turn '+(me?'me':'')+'">'+(me?'نوبت شما':'نوبت نواکو')+'</span></button>').join('')+'</div>'+(open.length>shown.length?'<button class="gh" data-a="requests">همه درخواست‌ها ('+fa(open.length)+')</button>':'')+'</section>';
}
function timeline(c,admin){const cur=c.cur;const done=[],live=[],later=[];
 const steps=SVt(c).st;
 const visited=new Set(c.vis||[]);
 const ended=steps.some(s=>s.id===cur&&s.k==='end');
 const foreBranches=c.svc==='fore'?steps.find(s=>s.id==='o0')?.o?.map(([,id])=>id)||[]:[];
 const choseForeBranch=cur!=='o0'&&foreBranches.some(id=>id===cur||visited.has(id));
 const keep=fbBranchSteps(c);
 const newStart=c.svc==='tax'?steps.findIndex(s=>s.id==='t14'):-1,skipOld=newStart>0&&(cur==='t14'||visited.has('t14'))&&!visited.has('t2');
 for(const s of steps){if(s.id!==cur&&!visited.has(s.id)){
   if(ended||(keep&&!keep(s.id))||(choseForeBranch&&foreBranches.includes(s.id)))continue;
  }
  if(s.k==='end'&&s.id!==cur)continue;
  if(s.id!==cur&&!visited.has(s.id)){
   // Projects that start at the electronic form never pass the older onboarding steps.
   if(s.legacy||(skipOld&&steps.indexOf(s)<newStart))continue;
   // Applicants see only their own upcoming steps; Novaco's internal steps stay in the admin view.
   if(!admin&&s.a!=='u'&&!(EX()&&s.a==='x'))continue;
  }
  if(!admin&&isStaffStep(s)&&(s.priv||!['kbp','tax','fb'].includes(c.svc)||!(c.log||[]).some(l=>l.s===s.id&&(l.txt||l.file))))continue;
  const st=s.id===cur?(s.k==='end'?'end':'cur'):visited.has(s.id)?'done':'';
  const li=tlItem(c,s,st,admin);
  if(st==='done')done.push(li);else if(st==='cur'||st==='end')live.push(li);else later.push(li)}
 let h='';
 if(done.length)h+='<details class="tl-done"'+(admin?' open':'')+'><summary>مراحل انجام‌شده ('+fa(done.length)+')</summary><ol class="tl">'+done.join('')+'</ol></details>';
 h+='<ol class="tl tl-live">'+live.join('')+(later[0]||'')+'</ol>';
 if(later.length>1)h+='<details class="tl-later"><summary>'+(admin?'مراحل بعدی':'گام‌های بعدی شما')+' ('+fa(later.length-1)+')</summary><p class="note">ممکن است بر حسب درخواست و اطلاعات شما، بعضی مراحل شامل حال شما نباشد</p><ol class="tl">'+later.slice(1).join('')+'</ol></details>';
 return h}
function nextHint(c,done){const s=done||stepOf(c);if(s&&s.nx)return s.nx;if(!s||s.k==='end')return 'پرونده شما به پایان رسید.';if(s.a==='n')return 'درخواست شما برای بررسی نزد کارشناس نواکو است.';if(s.a==='u')return 'گام بعدی با شماست: '+s.t;if(s.a==='x')return 'در انتظار اقدام تیم متخصصین است.';return 'گام بعدی: '+s.t}
function confirmSave(extra){toast('ذخیره شد. '+(extra||'اطلاعات شما ثبت شد.'))}

function needProfile(u){return u.role==='fac'?'pfac':'pcom'}
function whoMini(name){return name?'<b class="who-mini">'+esc(name)+'</b>':''}

const TERMS_VERSION = 'r3-demo-1';
const REG_TERMS=["اینجانب به نمایندگی از شرکت ثبت‌نام‌کننده، با مطالعه و آگاهی از شرایط استفاده از پلتفرم جامع مدیریت نوآوری اهداف، موارد زیر را پذیرفته و متعهد به رعایت آن‌ها می‌شوم:\n1) کلیه اطلاعات و داده‌هایی که از سوی شرکت اینجانب در پلتفرم ثبت یا بارگذاری می‌شوند، نزد متولی پلتفرم محرمانه تلقی خواهند شد. همچنین، متعهد می‌شوم اطلاعات، اسناد و جزئیات مربوط به پروژه‌ها و سایر شرکت‌هایی را که از طریق این پلتفرم به آن‌ها دسترسی پیدا می‌کنم، محرمانه نگه داشته و از هرگونه افشاء، انتشار یا انتقال آن‌ها به اشخاص غیرمجاز خودداری نمایم.\n2) متعهد می‌شوم کلیه اطلاعات، اسناد و داده‌هایی را که از سوی شرکت در پلتفرم ثبت یا بارگذاری می‌شوند، به‌صورت صحیح، معتبر و به‌روز ارائه نموده و در صورت هرگونه تغییر، نسبت به اصلاح و به‌روزرسانی آن‌ها اقدام نمایم.\n3) متعهد می‌شوم مهلت‌های زمانی (Deadline) تعیین‌شده برای انجام فعالیت‌ها، ارائه اطلاعات، پاسخگویی و پیگیری اقدامات مختلف در پلتفرم را رعایت نمایم. مسئولیت هرگونه تأخیر یا عدم انجام اقدامات در مهلت مقرر و پیامدهای ناشی از آن بر عهده شرکت خواهد بود.\n4) تأیید می‌نمایم فرد معرفی‌شده به‌عنوان رابط شرکت در پلتفرم، فردی در دسترس و پاسخگو بوده و به اطلاعات، اسناد و داده‌های کلیدی موردنیاز برای انجام فعالیت‌ها و پیگیری درخواست‌های مرتبط با پلتفرم دسترسی کافی داشته باشد. همچنین، متعهد می‌شوم در صورت تغییر فرد رابط، اطلاعات وی را در اسرع وقت در پلتفرم به‌روزرسانی نمایم.\n5) ارزیابی عملکرد، رتبه‌بندی و اولویت‌بندی سرمایه‌گذاری (ویژه شرکت‌های تابعه گروه سرمایه‌گذاری اهداف)\nآگاه هستم که کلیه فعالیت‌ها، اقدامات، درخواست‌های ثبت‌شده، فرم‌های تکمیل‌شده، میزان مشارکت و نحوه پاسخگویی شرکت در پلتفرم، به‌صورت مستمر پایش و ارزیابی شده و نتایج آن در قالب گزارش‌های ماهانه و دوره‌ای به اطلاع مدیران عامل، مدیران تحقیق و توسعه شرکت‌ها و مدیران ذی‌ربط گروه سرمایه‌گذاری اهداف خواهد رسید.\nهمچنین، آگاه هستم که مشارکت فعال، تکمیل صحیح و به‌موقع فرم‌ها، پیگیری مؤثر درخواست‌ها و انجام تعهدات تعیین‌شده، موجب افزایش امتیاز و ارتقای جایگاه شرکت در نظام رتبه‌بندی تحقیق، توسعه و نوآوری گروه سرمایه‌گذاری اهداف خواهد شد.\nامتیازات و جایگاه شرکت در این نظام رتبه‌بندی، از جمله مبانی تعیین اولویت شرکت‌ها و پروژه‌های پیشنهادی آن‌ها برای سرمایه‌گذاری، تخصیص منابع، تأمین مالی و بهره‌مندی از ظرفیت‌ها و حمایت‌های فناورانه گروه خواهد بود. همچنین، نتایج حاصل از این ارزیابی به‌عنوان گزارش عملکرد شرکت و یکی از شاخص‌های ارزیابی عملکرد مدیران عامل شرکت‌های تابعه در حوزه تحقیق، توسعه و نوآوری مورد استفاده قرار خواهد گرفت.\n6) متعهد می‌شوم از پلتفرم صرفاً در چارچوب اهداف و کارکردهای تعریف‌شده آن استفاده نموده و از هرگونه استفاده غیرمجاز، مخرب یا مغایر با منافع و حقوق سایر شرکت‌ها خودداری نمایم.\n7) رعایت فرآیند به‌همرسانی فناورانه و عدم دور زدن متولی پلتفرم (Non-Circumvention):\nمتعهد می‌شوم در تمامی مواردی که شناسایی، معرفی، ایجاد ارتباط یا فراهم‌سازی فرصت همکاری با شرکت‌های دانش‌بنیان، فناور، استارتاپ‌ها، مراکز علمی و پژوهشی، سرمایه‌گذاران و سایر فعالان اکوسیستم نوآوری، از طریق پلتفرم یا با تسهیل‌گری شرکت نواکو صورت می‌پذیرد، فرآیندهای تعیین‌شده برای همرسانی فناورانه را رعایت نمایم.\nبر این اساس، متعهد می‌شوم از هرگونه اقدام مستقیم یا غیرمستقیم، از طریق شرکت‌های وابسته، نمایندگان یا اشخاص ثالث، به‌منظور حذف نقش متولی پلتفرم یا دور زدن فرآیند همرسانی، از جمله انجام مذاکرات، انعقاد تفاهم‌نامه یا قرارداد، خرید محصولات و خدمات فناورانه، انتقال فناوری، اجرای پروژه‌های مشترک و سرمایه‌گذاری در فرصت‌های معرفی‌شده، بدون اطلاع و هماهنگی قبلی شرکت نواکو خودداری نمایم.\nهمچنین، متعهد می‌شوم روند مذاکرات، توافقات و نتایج همکاری‌های ناشی از همرسانی را در پلتفرم ثبت نموده و حقوق مادی و معنوی و تعهدات قراردادی متولی پلتفرم را حسب مورد و مطابق توافقات مربوطه رعایت نمایم.\nدر صورت وجود سابقه همکاری مستقل و مستند با طرف معرفی‌شده در خصوص همان موضوع، شرکت موظف است مراتب را به همراه مستندات مربوطه به متولی پلتفرم اعلام نماید.\n\n\nبا تأیید این موارد، پذیرش خود را نسبت به کلیه قوانین و مقررات فوق اعلام نموده و متعهد به رعایت آن‌ها در فرآیند ثبت‌نام و استفاده از پلتفرم می‌باشم.", "اینجانب با مطالعه و آگاهی از شرایط استفاده از پلتفرم جامع مدیریت نوآوری اهداف، موارد زیر را پذیرفته و متعهد به رعایت آن‌ها می‌شوم:\n1) کلیه اطلاعات و داده‌هایی که از سوی اینجانب در پلتفرم ثبت یا بارگذاری می‌شوند، نزد متولی پلتفرم محرمانه تلقی خواهند شد. همچنین، متعهد می‌شوم اطلاعات، اسناد و جزئیات مربوط به پروژه‌ها و سایر شرکت‌هایی را که از طریق این پلتفرم به آن‌ها دسترسی پیدا می‌کنم، محرمانه نگه داشته و از هرگونه افشاء، انتشار یا انتقال آن‌ها به اشخاص غیرمجاز خودداری نمایم.\n2) متعهد می‌شوم کلیه اطلاعاتی که در پلتفرم ثبت یا بارگذاری می‌شوند، به‌صورت صحیح، معتبر و به‌روز ارائه نموده و در صورت هرگونه تغییر، نسبت به اصلاح و به‌روزرسانی آن‌ها اقدام نمایم.\n3) متعهد می‌شوم مهلت‌های زمانی (Deadline) تعیین‌شده برای انجام فعالیت‌ها، ارائه اطلاعات، پاسخگویی و پیگیری اقدامات مختلف در پلتفرم را رعایت نمایم. مسئولیت هرگونه تأخیر یا عدم انجام اقدامات در مهلت مقرر و پیامدهای ناشی از آن بر عهده اینجانب خواهد بود.\n4) متعهد می‌شوم از پلتفرم صرفاً در چارچوب اهداف و کارکردهای تعریف‌شده آن استفاده نموده و از هرگونه استفاده غیرمجاز، مخرب یا مغایر با منافع و حقوق سایر شرکت‌ها خودداری نمایم.\n6) رعایت فرآیند به‌همرسانی فناورانه و عدم دور زدن متولی پلتفرم (Non-Circumvention):\nمتعهد می‌شوم در تمامی مواردی که شناسایی، معرفی، ایجاد ارتباط یا فراهم‌سازی فرصت همکاری با شرکت‌های دانش‌بنیان، فناور، استارتاپ‌ها، مراکز علمی و پژوهشی، سرمایه‌گذاران و سایر فعالان اکوسیستم نوآوری، از طریق پلتفرم یا با تسهیل‌گری شرکت نواکو صورت می‌پذیرد، فرآیندهای تعیین‌شده برای همرسانی فناورانه را رعایت نمایم.\nبر این اساس، متعهد می‌شوم از هرگونه اقدام مستقیم یا غیرمستقیم، از طریق شرکت‌های وابسته، نمایندگان یا اشخاص ثالث، به‌منظور حذف نقش متولی پلتفرم یا دور زدن فرآیند همرسانی، از جمله انجام مذاکرات، انعقاد تفاهم‌نامه یا قرارداد، خرید محصولات و خدمات فناورانه، انتقال فناوری، اجرای پروژه‌های مشترک و سرمایه‌گذاری در فرصت‌های معرفی‌شده، بدون اطلاع و هماهنگی قبلی شرکت نواکو خودداری نمایم.\nهمچنین، متعهد می‌شوم روند مذاکرات، توافقات و نتایج همکاری‌های ناشی از همرسانی را در پلتفرم ثبت نموده و حقوق مادی و معنوی و تعهدات قراردادی متولی پلتفرم را حسب مورد و مطابق توافقات مربوطه رعایت نمایم.\n\nبا تأیید این موارد، پذیرش خود را نسبت به کلیه قوانین و مقررات فوق اعلام نموده و متعهد به رعایت آن‌ها در فرآیند ثبت‌نام و استفاده از پلتفرم می‌باشم."];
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
/* ---------- profile picture ----------
   The server keeps a small square JPEG per account and gives its random key as `av`. The page file without a server
   keeps the picture itself in the record. Without a picture the circle shows the first letter of the name. */
const avURL=k=>!k?'':/^data:image\/jpeg;base64,/.test(k)?k:R4&&/^[a-f0-9]{32}$/.test(k)?R4+'/avatar/'+k:'';
const myFace=()=>account()||{name:'نواکو',av:DB.adminAv};
function avHTML(x,cls=''){const u=avURL(x?.av);return '<span class="av'+(cls?' '+cls:'')+'" aria-hidden="true"><b>'+esc([...String(x?.name||'ن').trim()][0]||'ن')+'</b>'+(u?'<img src="'+esc(u)+'" alt="" decoding="async">':'')+'</span>'}
let avQuiet=0,avDraft=''; // avDraft: chosen while signing up, sent right after the account exists
// head: the lines beside the picture; the account card puts the name and role there.
function avPicker(x,{who='',draft=false,head=''}={}){
 const face=draft?{name:x?.name||'',av:avDraft}:x;
 return '<div class="avp" data-avp'+(who?' data-who="'+esc(who)+'"':'')+(draft?' data-draft':'')+'>'+avHTML(face,'xl')+'<div>'+(head||'<b>تصویر پروفایل'+(draft?' (اختیاری)':'')+'</b><small>لوگوی شرکت یا عکس شخصی</small>')+'<div class="avp-b">'+avButtons(face)+'</div></div></div>';
}
function avButtons(face){const has=!!avURL(face?.av);return '<label class="gh sm"><input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" data-avf>'+(has?'تغییر تصویر':'انتخاب تصویر')+'</label>'+(has?'<button type="button" class="gh sm" data-a="avdel" aria-label="حذف تصویر">حذف</button>':'')}
async function avSave(url,who){ // url '' removes the picture
 const self=!who||who===ME,query=self?'':'?for='+encodeURIComponent(who);
 if(R4){
  avQuiet=Date.now()+4000; // the server also tells this browser about its own change; that needs no second notice
  if(url){const body=new FormData();body.append('file',new Blob([Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/jpeg'}),'avatar.jpg');await r4Request('/avatar'+query,{method:'POST',body})}
  else await r4Request('/avatar'+query,{method:'DELETE'});
  await r4Refresh({silent:true});
 }else{
  const x=self?account():[...DB.users,...DB.staff,...DB.experts].find(a=>a.id===who);
  if(x)x.av=url;else DB.adminAv=url;
  save();
 }
}
/* Crop dialog: drag to move, slide to zoom. Zoomed out, the whole picture fits on white, so a wide logo is not cut. */
function avCrop(file){return new Promise(done=>{
 const img=new Image(),src=URL.createObjectURL(file);
 img.onerror=()=>{URL.revokeObjectURL(src);toast('این تصویر باز نشد. فایل JPG، PNG یا WebP انتخاب کنید.');done('')};
 img.onload=()=>{
  const V=560,OUT=384,W=img.naturalWidth,H=img.naturalHeight,fit=V/Math.max(W,H),cover=V/Math.min(W,H),max=cover*4;
  let z=cover,x=(V-W*z)/2,y=(V-H*z)/2,drag=null,out='';
  const d=document.createElement('dialog');d.className='avd';d.setAttribute('aria-labelledby','avd-t');
  d.innerHTML='<h2 id="avd-t">تنظیم تصویر</h2><div class="avd-s"><canvas width="'+V+'" height="'+V+'" tabindex="0" role="img" aria-label="پیش‌نمایش تصویر. با کلیدهای جهت جابه‌جا کنید."></canvas></div><label class="avd-z"><span>بزرگ‌نمایی</span><input type="range" min="0" max="100" step="1"></label><div class="bar"><button type="button" class="cta" data-ok>ذخیره تصویر</button><button type="button" class="gh" data-no>انصراف</button></div>';
  document.body.appendChild(d);
  const cv=d.querySelector('canvas'),g=cv.getContext('2d'),range=d.querySelector('input');
  const toV=()=>Math.round(Math.log(z/fit)/Math.log(max/fit)*100),axis=(p,size)=>size<=V?(V-size)/2:Math.min(0,Math.max(V-size,p));
  const paint=(c,k)=>{c.fillStyle='#fff';c.fillRect(0,0,V*k,V*k);c.imageSmoothingQuality='high';c.drawImage(img,x*k,y*k,W*z*k,H*z*k)};
  const draw=()=>{x=axis(x,W*z);y=axis(y,H*z);paint(g,1)};
  const zoom=n=>{n=Math.min(max,Math.max(fit,n));x=V/2-(V/2-x)*n/z;y=V/2-(V/2-y)*n/z;z=n;range.value=toV();draw()};
  range.value=toV();draw();
  range.addEventListener('input',()=>zoom(fit*Math.pow(max/fit,range.value/100)));
  const pts=new Map();
  cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY])});
  cv.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const k=V/cv.clientWidth,o=[...pts].find(([i])=>i!==e.pointerId)?.[1];
   if(o){const a=Math.hypot(p[0]-o[0],p[1]-o[1]),b=Math.hypot(e.clientX-o[0],e.clientY-o[1]);if(a>0)zoom(z*b/a)}else{x+=(e.clientX-p[0])*k;y+=(e.clientY-p[1])*k;draw()}
   pts.set(e.pointerId,[e.clientX,e.clientY])});
  for(const t of ['pointerup','pointercancel'])cv.addEventListener(t,e=>pts.delete(e.pointerId));
  cv.addEventListener('wheel',e=>{e.preventDefault();zoom(z*Math.exp(-e.deltaY/400))},{passive:false});
  cv.addEventListener('keydown',e=>{const m={ArrowLeft:[-14,0],ArrowRight:[14,0],ArrowUp:[0,-14],ArrowDown:[0,14]}[e.key];if(m){e.preventDefault();x+=m[0];y+=m[1];draw()}});
  d.addEventListener('click',e=>{if(e.target.closest('[data-no]'))d.close();if(e.target.closest('[data-ok]')){const c=document.createElement('canvas');c.width=c.height=OUT;paint(c.getContext('2d'),OUT/V);out=c.toDataURL('image/jpeg',.88);d.close()}e.stopPropagation()});
  d.addEventListener('close',()=>{URL.revokeObjectURL(src);d.remove();done(out)});
  d.showModal();
 };
 img.src=src;
})}
async function avApply(box,url){
 const who=box.dataset.who||'',draft=box.hasAttribute('data-draft');
 if(draft)avDraft=url;
 else try{await avSave(url,who)}catch(error){return R4?r4Error(error):toast('تصویر ذخیره نشد.')}
 const x=draft?{name:$('[data-k=name]')?.value||'',av:url}:who&&who!==ME?[...DB.users,...DB.staff,...DB.experts].find(a=>a.id===who):myFace();
 // Only the pictures change: a form that is open beside the picker keeps what was typed.
 const swap=(e,f)=>{e.outerHTML=avHTML(f,[...e.classList].filter(c=>c!=='av').join(' '))};
 const open=document.querySelector('[data-avp]'+(who?'[data-who="'+CSS.escape(who)+'"]':'')); // the page may have been redrawn while saving
 if(open){swap(open.querySelector('.av'),x);open.querySelector('.avp-b').innerHTML=avButtons(x);open.querySelector('[data-avf]').focus({preventScroll:true})}
 if(!draft&&(!who||who===ME))document.querySelectorAll('.account-menu .av').forEach(e=>swap(e,x));
 if(!draft)toast(url?'تصویر پروفایل ذخیره شد':'تصویر پروفایل حذف شد');
}
document.addEventListener('change',async e=>{
 const t=e.target;if(!t.matches?.('[data-avf]'))return;e.stopImmediatePropagation();
 const f=t.files?.[0],box=t.closest('[data-avp]');t.value='';if(!f||!box)return;
 if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>20*1024*1024)return toast('فایل JPG، PNG یا WebP تا ۲۰ مگابایت انتخاب کنید.');
 const url=await avCrop(f);if(url)avApply(box,url);
},true);
const isSupport = () => ST()?.kind === 'support';
const canRank = () => true; // everyone, signed in or not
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
 const count = inboxItems().filter(m => !m.read).length, tkn=tkUnread();
 return '<button class="nl'+navOn('inbox')+'" data-a="inbox" aria-label="صندوق پیام">'+ic('bell',20)+'<span class="lb">صندوق پیام</span>'+
  (count ? ' <span class="platform-badge">'+fa(count)+'</span>' : '')+'</button>'+
  '<button class="nl sup-btn'+(tkn?' has':'')+navOn('support')+'" data-a="support">'+ic('headset',20)+'<span>'+(U()||EX()?'پشتیبانی':'تیکت‌ها')+'</span><b class="platform-badge" data-tkn'+(tkn?'':' hidden')+' aria-label="تیکت با پیام تازه">'+fa(tkn)+'</b></button>'+
  '<details class="account-menu"><summary aria-label="'+esc('منوی حساب، '+(account()?.name||'نواکو'))+'">'+avHTML(myFace())+'<span class="nm">'+esc(account()?.name || 'حساب نواکو')+'</span>'+ic('caret-down',16)+'</summary><div>'+
  '<button class="am-me" data-a="account">'+avHTML(myFace(),'lg')+'<span><b>'+esc(account()?.name||'نواکو')+'</b><small>'+esc(roleName())+(U()?'، '+fa(U().pts||0)+' امتیاز':'')+'</small></span></button>'+
  '<button class="nl" data-a="account">'+ic('user-circle',20)+'<span>پروفایل</span></button>'+
  (U()?'<button class="nl" data-a="home">'+ic('buildings',20)+'<span>خدمات نواکو</span></button>':'')+
  (account() ? '<button class="nl" data-a="accountedit">'+ic('pencil',20)+'<span>ویرایش اطلاعات</span></button><button class="nl" data-a="password">'+ic('gear-six',20)+'<span>تغییر رمز عبور</span></button>' : ME==='admin' ? '<button class="nl" data-a="password">'+ic('gear-six',20)+'<span>تغییر رمز عبور</span></button>' : '')+
  (isSupport()?'':'<button class="nl" data-a="requests">'+ic('list-checks',20)+'<span>سوابق درخواست‌ها</span></button>')+
  '<button class="nl" data-a="inbox">'+ic('bell',20)+'<span>صندوق پیام</span></button>'+
  (canRank()?'<button class="nl" data-a="rank">'+ic('certificate',20)+'<span>رتبه‌بندی</span></button>':'')+
  '<button class="nl ph" data-a="flow">'+ic('list-checks',20)+'<span>نقشه فرایندها</span></button><button class="nl ph" data-a="uni">'+ic('planet',20)+'<span>جهان نواکو</span></button>'+
  '<button class="nl ph" data-a="support">'+ic('headset',20)+'<span>'+(U()||EX()?'پشتیبانی':'تیکت‌ها')+'</span>'+(tkn?'<b class="tk-n">'+fa(tkn)+'</b>':'')+'</button>'+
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

function submitted(c) {
 return userForm(c) || !!c.log?.length || stepOf(c)?.id !== SVt(c).st[0].id;
}
// Subsidiaries by total points, for the periodic SMS of the demo build. The hosted build sends it from the server.
function rankedSubs() {
 return DB.users.filter(u => u.role === 'sub').map(u => ({u, score:u.pts||0}))
  .sort((a,b) => b.score-a.score || a.u.name.localeCompare(b.u.name, 'fa') || a.u.id.localeCompare(b.u.id));
}
function board() {
 if (R4) return DB.board || {season:null, rows:[]};
 return rankBoard(DB.users.filter(u => u.role!=='fac' && (u.role==='sub' || u.ast==='ok')).map(u => ({id:u.id, name:u.name, role:u.role, pts:u.pts, plog:u.plog, hide:!!u.rankHide,
  done:new Set(DB.cases.filter(c => c.cur==='xok' && c.uid===u.id).map(c => c.svc)).size})), Date.now(), ME, ME==='admin' || ['ceo','sup'].includes(ST()?.kind));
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
  (R4?'':'<p class="note">نسخه نمایشی: پیامک‌ها فقط در این گزارش ثبت می‌شوند. برای ارسال واقعی، سامانه پیامک باید به سرور وصل شود.</p>')+'</section>';
 return '<section class="dash"><h2>گزارش پیامک‌ها</h2>'+settings+
  '<div class="list">'+(DB.sms.slice().reverse().map(m => {
   const recipient = DB.users.find(u => u.id === m.uid) || DB.experts.find(x => x.id === m.uid) ||
    DB.staff.find(s => 's:'+s.id === m.uid);
   return '<article class="row"><div><strong>'+esc(m.title)+'</strong><p>'+esc(/^رتبه \d/.test(m.text)?fa(m.text):m.text)+'</p></div><small>'+
    esc([recipient?.name, ...(m.mobiles || []).map(fa), fdt(m.at)].filter(Boolean).join('، '))+'</small></article>';
  }).join('') || '<p class="muted">گزارشی نیست.</p>')+'</div></section>';
}

// TODO-CLIENT: confirm the public support channels and replace the placeholders.
// TODO-CLIENT: fill in the real contacts. Empty rows are not shown; messages on this page always work.
const SUPPORT_CONTACT = {phone:'', email:'', bale:'', whatsapp:''};
function mobileOf(u){return u.role==='fac'?u.reg?.mob:u.reg?.mob2}
function mobileVerified(u){const m=mobileOf(u);return !!m&&(u.vmob?en(u.vmob)===en(m):!R4)}
function setRow(label,value,action,extra){return '<div class="set-r"><div><small>'+esc(label)+'</small><strong>'+value+'</strong>'+(extra||'')+'</div>'+(action||'')+'</div>'}
function setBtn(act,label,attrs){return '<button type="button" class="gh sm" data-a="'+act+'"'+(attrs||'')+'>'+esc(label)+'</button>'}
function setCard(title,body,cls){return '<section class="set-c '+(cls||'')+'"><h3>'+title+'</h3>'+body+'</section>'}
function roleName(){const u=account();return u?.role?ROLES[u.role]:EX()?'متخصص':ST()?'کارکنان نواکو':'مدیر نواکو'}
function V_account() {
 const u = account(), me = U(), nm = u?.name || 'نواکو';
 const role = roleName();
 const val=(key)=>esc(fa(accountValue(u,key)||''))||'<em>ثبت نشده</em>';
 let cards='';
 if(me){
  const fac=me.role==='fac',items=fac?[[!!me.prof?.done,'پروفایل علمی','prof','تکمیل']]:[[!!me.s2,'اطلاعات شرکت','accountedit','ویرایش']];
  if(me.role==='sub')items.push([s2ExtraDone(me),'اطلاعات تکمیلی (۲۰ امتیاز)','s2extra','تکمیل']);
  const m=mobileOf(me);items.push([mobileVerified(me),'شماره همراه تأییدشده','mobile','تأیید']);
  const left=items.filter(x=>!x[0]).length;
  cards+=setCard('وضعیت حساب','<ul class="set-k">'+items.map(([ok,t,act,label])=>'<li class="'+(ok?'ok':'')+'"><i aria-hidden="true">'+(ok?ic('check',16):'')+'</i><span>'+esc(t)+'</span>'+(ok?'<small>انجام شد</small>':setBtn(act,label))+'</li>').join('')+'</ul><p class="note">'+(left?fa(left)+' مورد باقی مانده است.':'حساب شما کامل است.')+'</p>');
 }
 cards+=setCard('ورود و امنیت',
  (u?.user?setRow('نام کاربری','<bdi>'+esc(u.user)+'</bdi>'):'')+
  (isSupport()?'':setRow('رمز عبور','••••••••',setBtn('password','تغییر رمز عبور')))+
  (R4?setRow('دستگاه‌های دیگر','اگر جای دیگری وارد شده‌اید، از آنجا خارج شوید',setBtn('logoutothers','خروج از دستگاه‌های دیگر')):'')+
  '<div class="set-f">'+setBtn('out','خروج از حساب')+'</div>');
 if(me){
  const fac=me.role==='fac',m=mobileOf(me);
  cards+=setCard('راه‌های تماس',
   setRow(fac?'شماره همراه شما':'شماره همراه رابط',m?'<bdi>'+esc(fa(m))+'</bdi>':'<em>ثبت نشده</em>',setBtn('mobile','تغییر شماره'),'<span class="set-b '+(mobileVerified(me)?'ok':'')+'">'+(mobileVerified(me)?'تأیید شده، کد و پیامک به این شماره می‌رسد':'تأیید نشده، پیامک ارسال نمی‌شود')+'</span>')+
   (fac?setRow('ایمیل دانشگاهی','<bdi>'+val('mail')+'</bdi>'):setRow('رابط شرکت',val('liaison_name'))+setRow('ایمیل رابط','<bdi>'+val('liaison_mail')+'</bdi>')+setRow('مدیر تحقیق و توسعه',val('rd_name'))+setRow('مدیرعامل',val('ceo_name'))+setRow('نشانی',val('address')))+
   '<div class="set-f">'+setBtn('accountedit','ویرایش اطلاعات')+'</div>');
 }
 cards+=setCard('اعلان‌ها و صدا',
  (me?'<label class="set-t"><span><b>پیامک مراحل پرونده</b><small>کد ورود و بازیابی رمز همیشه ارسال می‌شود.</small></span><input type="checkbox" role="switch" data-smspref '+(me.smsOff?'':'checked')+'></label>':'')+
  (me&&me.role!=='fac'?'<label class="set-t"><span><b>نمایش نام شرکت در رتبه‌بندی</b><small>اگر خاموش باشد، دیگران به‌جای نام شما «شرکت بدون نام» می‌بینند.</small></span><input type="checkbox" role="switch" data-rankpref '+(me.rankHide?'':'checked')+'></label>':'')+
  '<div class="set-t"><span><b>صدای سایت</b><small>برای همین مرورگر ذخیره می‌شود.</small></span><input type="checkbox" role="switch" aria-label="صدای سایت" data-sndpref '+(SND.on?'checked':'')+'></div>');
 if(u)cards+=setCard('میانبرها','<div class="set-l">'+(isSupport()?'':setBtn('requests','سوابق درخواست‌ها'))+(me?setBtn('points','امتیاز و سطح')+(ACCESS[me.role]?.includes('need')?setBtn('svc','نیازسنجی',' data-s="need"'):'')+setBtn('support','پشتیبانی نواکو'):'')+'</div>');
 return '<section class="dash prof"><h2>حساب و تنظیمات</h2><div class="pcard2">'+avPicker(myFace(),{head:'<strong>'+esc(nm)+'</strong><span class="pr">'+esc(role)+'</span>'})+
  (me ? '<div class="pu"><small>سطح</small><b>'+esc(lvl(me.pts||0).n)+'، '+fa(me.pts||0)+' امتیاز</b></div>' : '')+'</div><div class="set-g">'+cards+'</div>'+
  (me ? '<details class="psec set-all"><summary>همه اطلاعات ثبت‌شده</summary><div>'+dumpUser(u,true,true)+'</div></details>' : '')+'</section>';
}
function V_mobile(){
 const u=U();if(!u)return '';
 return '<section class="box set-m"><h2>تغییر شماره همراه</h2><p class="note">'+(u.role==='fac'?'':'این شماره برای رابط شرکت است. ')+'کد تأیید به شماره جدید پیامک می‌شود و تا تأیید آن، شماره فعلی باقی می‌ماند.</p>'+
  (S.num?mockDeliveryBox()+'<p>کد ارسال‌شده به <bdi>'+esc(fa(S.num))+'</bdi> را وارد کنید.</p><div class="fld"><label for="mob-code">کد تأیید</label><input id="mob-code" dir="ltr" inputmode="numeric" autocomplete="one-time-code" maxlength="5"></div><div class="bar"><button class="cta" data-a="mobilesave">تأیید شماره</button><button class="gh" data-a="mobile">تغییر شماره واردشده</button></div>'
  :'<div class="fld"><label for="mob-new">شماره همراه جدید</label><input id="mob-new" dir="ltr" inputmode="numeric" autocomplete="tel" placeholder="09xxxxxxxxx" maxlength="11"></div><div class="bar"><button class="cta" data-a="mobilesend">ارسال کد تأیید</button><button class="gh" data-a="account">انصراف</button></div>')+'</section>';
}
const accountFields = [
 ['co_name','نام شرکت'],['reg_no','شماره ثبت'],['address','نشانی'],['phone','تلفن شرکت'],
 ['rd_name','نام مدیر تحقیق و توسعه'],['rd_mob','همراه مدیر تحقیق و توسعه'],['rd_mail','ایمیل مدیر تحقیق و توسعه'],
 ['ceo_name','نام مدیرعامل'],['ceo_mob','همراه مدیرعامل'],['liaison_name','نام رابط'],['liaison_role','سمت رابط'],
 ['liaison_mob','همراه رابط'],['liaison_mail','ایمیل رابط']
];
function ensureRmFile(input){const box=input&&(input.closest('td')||input.closest('.fld'));if(!box||box.querySelector('[data-a=rmfile]'))return;const b=document.createElement('button');b.className='gh';b.type='button';b.dataset.a='rmfile';b.textContent='حذف فایل';box.appendChild(b)}
function ceoColumn(key) {
 const label = key==='ceo_mob' ? 'همراه' : 'نام و نام خانوادگی';
 return splitCols(fields('regs2').find(f=>f[4]==='ceo')[2].c).findIndex(c=>c.includes(label));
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
 return '<section class="box"><h2>ویرایش اطلاعات</h2>'+avPicker(myFace())+'<div class="g">'+
  editableFields(u).filter(([key])=>key!==(u.role==='fac'?'mob':'liaison_mob')).map(([key,label]) =>
   '<div class="fld"><label for="edit-'+key+'">'+label+'</label><input id="edit-'+key+'" data-edit="'+key+'" value="'+
   esc(fixedPhone(U(),key)||accountValue(u,key))+'"'+(fixedPhone(U(),key)?' readonly':'')+'></div>'
  ).join('')+'</div>'+fixedNote()+(U()?.role==='sub'?formHTML('regact',u.reg||{},null,{user:u}):'')+(U()?'<p class="note">'+(u.role==='fac'?'شماره همراه':'شماره همراه رابط')+' فقط با کد تأیید عوض می‌شود. <button type="button" class="lnk" data-a="mobile">تغییر شماره</button></p>':'')+'<div class="bar"><button class="cta" data-a="accountsave">ذخیره اطلاعات</button><button class="gh" data-a="account">انصراف</button></div></section>';
}
function V_password() {
 return '<section class="box"><h2>تغییر رمز عبور</h2><p class="note">'+PW_RULE+'.</p><div class="g">'+
  [['current','رمز فعلی','current-password'],['new','رمز جدید','new-password'],['confirm','تکرار رمز جدید','new-password']].map(([key,label,auto]) =>
   '<div class="fld"><label for="pw-'+key+'">'+label+'</label><input id="pw-'+key+'" type="password" dir="ltr" autocomplete="'+auto+'"></div>'
  ).join('')+'</div><div class="bar"><button class="cta" data-a="passwordsave">ذخیره رمز</button><button class="gh" data-a="account">انصراف</button></div></section>';
}
function credentialAccount() {
 return ({users:DB.users, experts:DB.experts, staff:DB.staff})[S.kind]?.find(u => u.id === S.u);
}
function V_credentials() {
 const u = credentialAccount();
 if (!u) return '<section class="box"><p>حساب پیدا نشد.</p></section>';
 if(R4)return '<section class="box"><h2>اطلاعات ورود، '+esc(u.name)+'</h2><p>نام کاربری: <bdi>'+esc(u.user)+'</bdi></p><p class="note">رمز تازه فرستاده نمی‌شود. کد تنظیم رمز به‌صورت نمایشی صادر می‌شود.</p>'+(S.mockCode?'<div class="demo-sms">کد نمایشی: <b dir="ltr">'+fa(S.mockCode)+'</b></div>':'')+'<button class="cta" data-a="credentialreset">صدور کد تنظیم رمز</button></section>';
 // TEST-ONLY: Password inspection is a local demo request. Production uses password hashes and reset only.
 return '<section class="box"><h2>اطلاعات ورود، '+esc(u.name)+'</h2><p class="note">ویژه نسخه نمایشی</p>'+
  '<dl class="dsheet"><div><dt>نام کاربری</dt><dd><bdi>'+esc(u.user)+'</bdi></dd></div>'+
  '<div><dt>رمز فعلی</dt><dd><bdi>'+esc(u.pw)+'</bdi></dd></div></dl>'+
  '<p class="note">'+PW_RULE+'.</p><div class="fld"><label for="reset-password">رمز جدید</label><input id="reset-password" type="password" dir="ltr" autocomplete="new-password"></div>'+
  '<button class="cta" data-a="credentialreset">تنظیم رمز جدید</button></section>';
}
function setPassword(u, password) {
 u.pw = password;
 if (u.reg && Object.hasOwn(u.reg,'pw')) u.reg.pw = password;
 if (u.d && Object.hasOwn(u.d,'pw')) u.d.pw = password;
}

// Theme: saved choice, else the system setting. Wrapped in try/catch because storage can be blocked.
try{const mv=(new URLSearchParams(location.search).get('map')||localStorage.getItem('nv-map')||'a').slice(0,1);document.documentElement.dataset.map=/[abc]/.test(mv)?mv:'a';if(new URLSearchParams(location.search).get('map'))localStorage.setItem('nv-map',mv)}catch(e){document.documentElement.dataset.map='a'}
function themeNow(){return 'light'}
function applyTheme(){document.documentElement.dataset.theme='light';const m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content','#FBFCFE')}
applyTheme(themeNow());
function themeBtn(){return ''}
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
  const panel='<div class="m-menu" id="mmenu" inert><i class="mm-ind" aria-hidden="true"></i>'+mi('flow','list-checks','نقشه فرایندها')+mi('uni','planet','جهان نواکو')+mi('rank','certificate','رتبه‌بندی')+mi('support','headset','پشتیبانی')+'</div>';
  return '<header class="pub"><b class="brand" data-a="home">'+bsw('نواکو')+'</b><nav>'+uni+'<button class="nl uni-btn'+navOn('rank')+'" data-a="rank">'+ic('certificate',20)+'<span>رتبه‌بندی</span></button>'+flow+extras+''+((S.v==='reg'||S.v==='otp')?'<button class="nl out" data-a="home">انصراف</button>':'<button class="nl login-pill" data-a="login">'+ic('sign-in',18)+'ورود / ثبت‌نام</button>')+menu+'</nav>'+panel+'</header>';
 }
 if(0) return '<header class="pub"><b class="brand" data-a="home">'+bsw('نواکو')+'</b><nav>'+uni+flow+extras+''+((S.v==='reg'||S.v==='otp')?'<button class="nl out" data-a="home">انصراف</button>':'<button class="nl login-pill" data-a="login">'+ic('sign-in',18)+'ورود</button>')+'</nav></header>';
 if(isSupport()) return '<header><b class="brand" data-a="support">'+bsw('نواکو')+' <small>پشتیبان</small></b><nav>'+out+extras+'</nav></header>';
 if(ME==='admin'||s) return '<header><b class="brand" data-a="'+defaultRoute()+'">'+bsw('نواکو')+' <small>'+
  (s?(s.kind==='sup'?'ناظر اهداف':s.kind==='ceo'?'مدیرعامل':'کارشناس'):'پنل کارشناس')+'</small></b><nav>'+flow+out+extras+'</nav>'+whoMini(s?.name)+'</header>';
 if(x) return '<header><b class="brand">'+bsw('نواکو')+' <small>متخصص</small></b><nav><span class="who-me">'+esc(x.name)+'</span>'+
  (x.termsPending?'':flow)+out+extras+'</nav>'+whoMini(x.name)+'</header>';
 const l=lvl(u.pts||0);
 return '<header><b class="brand" data-a="dash">'+bsw('نواکو')+'</b><nav><button class="pts" type="button" data-a="points" aria-label="امتیاز و سطح"><i></i>'+
  '<span>'+fa(u.pts||0)+'<span class="lvn">، '+l.n+'</span></span></button><span class="who-me">'+esc(u.name)+'<small>'+ROLES[u.role]+
  '</small></span>'+out+extras+'</nav>'+whoMini(u.name)+'</header>';
}
function ring(p,a,b){const C=326.7;return '<div class="ring"><svg viewBox="0 0 120 120"><circle class="rb" cx="60" cy="60" r="52"/><circle class="rf" cx="60" cy="60" r="52" stroke-dasharray="'+C+'" stroke-dashoffset="'+(C*(1-p/100)).toFixed(1)+'"/></svg><div><b>'+fa(p)+'٪</b><small>'+a+'</small>'+(b?'<em>'+b+'</em>':'')+'</div></div>'}
function V_home(){const R=[['sub','شرکت تابعه اهداف','ورود با کد و رمز اختصاصی نواکو'],['kb','شرکت دانش‌بنیان','فراخوان‌ها، تولید بار اول، اعتبار مالیاتی'],['nkb','شرکت غیر دانش‌بنیان','مسیر دانش‌بنیان شدن و اعتبار مالیاتی'],['fac','عضو هیئت علمی','شرکت در فراخوان‌های پژوهشی']];
 const svcWho=k=>Object.keys(ACCESS).filter(r=>ACCESS[r].includes(k)).map(r=>ROLES[r]);
 const svcSteps=k=>SV[k].st.filter(x=>!isStaffStep(x)&&x.k!=='end'&&x.a!=='-').filter((x,i,a)=>a.findIndex(y=>y.t===x.t)===i);
 const AL={u:['شما','u'],n:['نواکو','n'],x:['متخصصین','x']};
 const svc=SVCS.filter(k=>SV[k]).map(k=>{const st=svcSteps(k),mine=st.filter(x=>x.a==='u').length;return '<details class="r4-svc"><summary>'+mimg(SVC_IMG[k]||'svc-knowledge','','')+'<span class="sm"><b>'+SV[k].t+'</b><span>'+(SV[k].d||'')+'</span></span><i class="chev" aria-hidden="true"></i></summary>'+
  '<div class="sb"><div class="sw"><small>مناسب برای</small>'+svcWho(k).map(r=>'<span class="chip">'+r+'</span>').join('')+'</div>'+
  '<div class="ss"><small>'+(k==='fb'?'مراحل کار؛ بسته به نقش شما (کارفرما، پیمانکار یا هر دو) فقط بخشی از مسیر برای شما نمایش داده می‌شود':'مراحل کار ('+fa(st.length)+' گام، '+fa(mine)+' گام با شما)')+'</small><ol>'+st.slice(0,k==='fb'?3:8).map(x=>'<li><span class="al '+x.a+'">'+((AL[x.a]||[''])[0])+'</span><span class="tt">'+esc(x.t)+'</span></li>').join('')+(k!=='fb'&&st.length>8?'<li class="more">و '+fa(st.length-8)+' گام دیگر…</li>':'')+'</ol></div>'+
  '<button class="cta sm" data-a="svc" data-s="'+k+'">'+(ME?'شروع این خدمت':'ورود و شروع این خدمت')+'</button></div></details>'}).join('');
 return '<section class="land r4-home">'+(ME?intentNote():'')+
  heroHTML()+
  '<div id="roles"><div class="r4-sec-h"><h2 tabindex="-1">ثبت‌نام بر اساس نقش شما</h2><span>نقش خود را انتخاب کنید</span></div><div class="roles">'+R.map((r,i)=>'<button data-a="pick" data-r="'+r[0]+'">'+mimg(ROLE_IMG[r[0]],'rimg','')+'<span class="num">'+fa('0'+(i+1))+'</span><b>'+r[1]+'</b><span>'+r[2]+'</span><i class="arr" aria-hidden="true">←</i></button>').join('')+'</div></div>'+
  homeGains()+
  '<div class="r4-band"><canvas data-stars aria-hidden="true"></canvas><div><h2>جهان نواکو: <b>همه‌ی شرکت‌ها و پیوندهایشان</b></h2><p>ساختار گروه سرمایه‌گذاری اهداف را مثل یک کهکشان ببینید: هر ستاره یک شرکت است و خط‌ها، رابطه‌ی مالکیت.</p>'+
  '<div class="stats"><span><b>'+fa(139)+'</b>شرکت در ساختار گروه</span><span><b>'+fa(7)+'</b>سطح مالکیت</span><span><b>'+fa(SVCS.length)+'</b>خدمت نواکو</span></div></div><button class="cta" data-a="uni">'+ic('planet',20)+'دیدن جهان نواکو</button></div>'+
  homeRank()+
  '<div><div class="r4-sec-h"><h2>خدمات نواکو</h2><span>'+fa(SVCS.length)+' خدمت</span></div><div class="r4-svc-list">'+svc+'</div></div>'+
  '</section>'+homeFooter()}
// R4 footer: quiet brand, plain text links in two groups, the sound switch and the year. No pills.
function homeFooter(){const d=new Date(),jy=g2j(d.getFullYear(),d.getMonth()+1,d.getDate())[0];
 return '<footer class="r4-foot"><div class="ft-in"><div class="ft-brand"><div class="ft-logos"><img loading="lazy" class="nvfull" src="'+media('logofull')+'" alt="نواکو"><i aria-hidden="true"></i><img class="ahd" src="'+media('ahdaf')+'" alt="اهداف"></div><div><b>پلتفرم جامع مدیریت نوآوری اهداف</b><p>بازوی نوآوری هلدینگ اهداف. از ثبت درخواست تا نتیجه، هر مرحله را همین‌جا دنبال کنید.</p></div></div>'+
  '<nav class="ft-col" aria-label="حساب کاربری"><h3>حساب کاربری</h3>'+(ME?'<button data-a="dash">میز کار</button>':'<button data-a="login">حساب دارم، ورود</button><button data-a="adminlogin">ورود کارشناس نواکو</button>')+'</nav>'+
  '<nav class="ft-col" aria-label="راهنما"><h3>راهنما</h3><button data-a="flow">نقشه فرایندها</button><button data-a="uni">جهان نواکو</button><button data-a="support">پشتیبانی</button></nav></div>'+
  '<div class="ft-base"><span>© '+fa(jy)+' نواکو، هلدینگ اهداف</span>'+soundButton()+'</div></footer>'}

function holdingNames(){const out=[];(function w(n,d){if(d>0&&n[2]!=='g'&&!out.includes(n[0]))out.push(n[0]);(n[3]||[]).forEach(k=>w(k,d+1))})(UNI_TREE,0);return out}
function V_sub(){return '<section class="box"><h2>ورود شرکت تابعه اهداف</h2><p class="note">برای بار اول، کد و رمزی را که از نواکو گرفته‌اید وارد کنید. کد شرکت همیشه نام کاربری شما می‌ماند و فقط رمز را عوض می‌کنید.</p><div class="g"><div class="fld w cbx"><label for="sq">جستجوی نام شرکت</label><input id="sq" list="subl" autocomplete="off" placeholder="مثلاً: پتروشیمی"><datalist id="subl">'+[...new Set([...holdingNames(),...DB.subs.map(s=>s.name)])].map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist></div><div class="fld"><label for="sc">کد شرکت</label><input id="sc" dir="ltr"></div><div class="fld"><label for="sp">رمز شرکت</label><input id="sp" type="password" dir="ltr"></div></div>'+(TEST_MODE?'<p class="note">نمایشی: کد و رمز شرکت را کارشناس نواکو می‌سازد (مثلاً ۱۰۰۱ / ۱۲۳۴).</p>':'<p class="note">کد و رمز را ندارید؟ از کارشناس نواکو بگیرید.</p>')+'<div class="bar"><button class="cta" data-a="sublogin">ادامه</button><button class="gh" data-a="login">قبلاً ثبت‌نام کرده‌ایم</button></div></section>'}
// What was typed in the registration form stays until the account is made, also after going back and forth. It lives in memory only.
const REGD={};
const regKey=()=>S.role+':'+(S.vals?.user||'');
function regKeep(){const f=S.v==='reg'&&$('main .frm');if(f)REGD[regKey()]={...readF(f),terms:!!(S.termsSeen&&$('#terms-accept')?.checked)}}
document.addEventListener('input',regKeep);document.addEventListener('change',regKeep);
function regForm(){return S.role==='fac'?'regf':S.role==='sub'?'regsub':'regc'}
const subStart=(name,code,rdMob)=>({role:'sub',vals:{name,user:code,...(rdMob?{mob:rdMob}:{})},lockKeys:['name','user',...(rdMob?['mob']:[])]});
function subPhoneNote(){
 const x=R4?r4Subsidiary:DB.subs.find(s=>s.code===S.subCode);if(!x?.ceoMob&&!x?.rdMob)return '';
 return '<p class="note">'+(x.ceoMob?'شماره همراه مدیرعامل: <bdi dir="ltr">'+esc(fa(x.ceoMob))+'</bdi>. ':'')+(x.rdMob?'شماره همراه مدیر تحقیق و توسعه: <bdi dir="ltr">'+esc(fa(x.rdMob))+'</bdi>. ':'')+'این شماره‌ها را نواکو ثبت کرده است و در فرم تغییر نمی‌کند. اگر درست نیست، به کارشناس نواکو خبر دهید.</p>';
}
function V_reg(){
 const fid=regForm(),lock=S.lockKeys||[],{terms,...typed}=REGD[regKey()]||{},vals={...(S.vals||{}),...typed};
 for(const k of lock)if(S.vals?.[k])vals[k]=S.vals[k];
 if(terms)S.termsSeen=S.termsChecked=true;
 return '<section class="box"><h2>'+FORMS[fid].t+(S.role==='kb'||S.role==='nkb'?' ('+ROLES[S.role]+')':'')+'</h2><p class="note">'+PW_RULE+'.</p>'+(S.role==='sub'?subPhoneNote():'')+avPicker({name:vals.name||''},{draft:true})+formHTML(fid,vals,null,{lockKeys:lock})+termsPanel()+'<div class="bar"><button class="cta" data-a="regsend">ادامه و دریافت کد تأیید</button>'+FILL_BTN+'</div></section>'}
// R1 release: no SMS gateway yet, so the codes are shown in a clearly labelled demo-SMS box instead of a fixed 1234.
const OTP_CODES={};
function otpDemoBox(rows){return '<div class="demo-sms"><p class="note">پیامک نمایشی: تا اتصال سامانه پیامک، کد ارسالی اینجا نمایش داده می‌شود.</p>'+rows.map(r=>'<div>'+r[1]+': <b dir="ltr">'+fa(OTP_CODES[r[0]]||'')+'</b></div>').join('')+'</div>'}
function mockDeliveryBox(){if(!S.demoCodes?.length)return '';return '<div class="demo-sms"><p class="note">ارسال پیامک فعلاً نمایشی است.</p>'+S.demoCodes.map((code,i)=>'<div>پیامک نمایشی '+fa(i+1)+': <b dir="ltr">'+fa(code)+'</b></div>').join('')+'</div>'}
async function sha256Hex(text){const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function adminLoginRelease(){
 if(!DB.adminHash){
  const a=prompt('اولین ورود ادمین نواکو: یک رمز با حداقل ۸ نویسه تعیین کنید');if(a===null)return;
  if(pwProblem(a))return toast(PW_RULE);
  const b=prompt('رمز را دوباره وارد کنید');if(b!==a)return toast('دو رمز یکسان نیستند');
  DB.adminHash=await sha256Hex('novaco-admin:'+a);save();setMe('admin');return go('admin');
 }
 const p=prompt('رمز ادمین نواکو');if(p===null)return;
 if(await sha256Hex('novaco-admin:'+p)===DB.adminHash){setMe('admin');go('admin')}else toast('رمز اشتباه است');
}
async function sendCodes(values){
 const {mob,mob2,mail,liaison_mail}=values;
 const {challenge,codes,captcha}=await r4Request('/otp',{method:'POST',body:{role:S.role,password:values.pw,contacts:{mob:en(mob),mob2:mob2&&en(mob2),mail,liaison_mail}}});
 go('otp',{role:S.role,vals:values,challenge,demoCodes:codes,captcha,lockKeys:S.lockKeys});
}
function V_otp(){
 const num=S.role==='fac'?S.vals?.mob:S.vals?.mob2;
 const rows=[['o1',(S.role==='fac'?'کد پیامک‌شده به شماره همراه':'کد پیامک‌شده به شماره همراه رابط')+(num?' (<bdi dir="ltr">'+esc(fa(en(num)))+'</bdi>)':'')]];
 if(R4)return '<section class="box"><h2>تأیید ثبت‌نام</h2><p>کد را تا پنج دقیقه وارد کنید.</p>'+mockDeliveryBox()+'<div class="g">'+
  rows.map(([id,label],i)=>'<div class="fld"><label for="'+id+'">'+label+'</label><input id="'+id+'" inputmode="numeric" dir="ltr" maxlength="5">'+(S.demoCodes?'<small>کد نمایشی: '+fa(S.demoCodes[i])+'</small>':'')+'</div>').join('')+
  '<div class="fld"><label for="oc">کپچا، حاصل جمع <b dir="ltr">'+S.captcha.map(fa).join(' + ')+'</b></label><input id="oc" inputmode="numeric" dir="ltr"></div></div><div class="bar"><button class="cta" data-a="otpok">تأیید و ساخت حساب</button><button class="gh" data-a="resendCodes">ارسال مجدد کدها</button><button class="gh" data-a="editContacts">اصلاح اطلاعات</button></div></section>';
 return '<section class="box"><h2>تأیید</h2>'+(TEST_MODE?'<p class="note">نمایشی: کد ۱۲۳۴ است (پیامک واقعی پس از اتصال سامانه).</p>':otpDemoBox(rows))+'<div class="g">'+rows.map(r=>'<div class="fld"><label>'+r[1]+'</label><input id="'+r[0]+'" dir="ltr"></div>').join('')+'<div class="fld"><label>کپچا: <b class="cap">'+S.cap+'</b></label><input id="oc" dir="ltr"></div></div><button class="cta" data-a="otpok">تأیید و ساخت حساب</button></section>'}
function V_login(){
 const intent=readIntent();
 const hint=intent?'<p class="note" data-intent="'+esc(intent.k)+'">پس از ورود، «'+esc(SV[intent.k].t)+'» باز می‌شود.</p>':'';
 return '<section class="r4-login2" data-pd-box><canvas data-pd data-melt=".66" role="img" aria-label="عکسی از ایران که پایینش به دریایی از نقطه‌های نور می‌رسد"></canvas><figcaption class="pd-cap" aria-live="polite"></figcaption>'+
  '<form class="r4-hz" autocomplete="on" novalidate><div class="hz-head"><h2>'+(S.staff?'ورود کارشناسان نواکو':'ورود به نواکو')+'</h2>'+hint+'<p class="r4-type" aria-live="polite"></p></div>'+
  '<div class="hz-row"><div class="ff"><input id="lu" name="username" dir="ltr" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder=" "><label for="lu">نام کاربری</label></div>'+
  '<div class="ff pw"><input id="lp" name="password" type="password" dir="ltr" autocomplete="current-password" placeholder=" "><label for="lp">رمز عبور</label><button type="button" class="eye" data-a="pwtoggle" aria-label="نمایش رمز" aria-pressed="false">'+ic('eye',22)+'</button></div>'+
  '<button class="cta" type="submit" data-a="dologin">'+ic('sign-in',20)+'ورود</button></div>'+
  (S.staff?'<div class="r4-alt"><span>شرکت یا عضو هیئت علمی هستید؟</span><button type="button" data-a="login">ورود متقاضیان</button></div></form></section>':'<div class="r4-alt"><span>حساب ندارید؟</span><button type="button" data-a="roles">ثبت‌نام بر اساس نقش</button><button type="button" data-a="pick" data-r="sub">ورود شرکت تابعه با کد</button><button type="button" data-a="forgot">رمز را فراموش کرده‌ام</button></div></form></section>')}
function V_forgot(){
 const note=S.forgotDelivery==='assisted'
  ?'ارسال پیامک بازیابی در این نسخه فعال نیست. از پشتیبانی نواکو کد تنظیم رمز بگیرید و همین‌جا وارد کنید.'
  :S.forgotDelivery==='sms'
   ?'اگر شمارهٔ همراه تأییدشده برای حساب ثبت شده باشد، کد بازیابی برای همان شماره ارسال می‌شود. در صورت دریافت نکردن کد با پشتیبانی نواکو تماس بگیرید.'
   :'نام کاربری را وارد کنید. برای بازیابی رمز از کد یک‌بارمصرف استفاده می‌شود.';
 return '<section class="box"><h2>تنظیم دوباره رمز</h2><p class="note" role="status">'+note+'</p>'+
  (S.mockCode?'<div class="demo-sms"><p class="note">کد نمایشی تنظیم رمز</p><b dir="ltr">'+fa(S.mockCode)+'</b></div>':'')+
  '<div class="fld"><label for="fu">نام کاربری</label><input id="fu" dir="ltr" value="'+esc(S.forgotUser||'')+'"></div>'+
  (S.forgotSent?'<div class="fld"><label for="fc">کد یک‌بارمصرف</label><input id="fc" dir="ltr" inputmode="numeric"></div><div class="fld"><label for="fp">رمز جدید</label><input id="fp" type="password" dir="ltr" autocomplete="new-password"></div>':'')+
  '<div class="bar">'+(S.forgotSent?'<button class="cta" data-a="forgotok">ثبت رمز جدید</button>':'<button class="cta" data-a="forgotsend">دریافت کد</button>')+'<button class="gh" data-a="login">بازگشت به ورود</button></div></section>'}

// Companies whose investment request is mandatory (client list, Dec 2026); picking one in the sub-code form ticks the flag.
const INV_MANDATORY=["توربو کمپرسور نفت (OTC)", "توربین‌های صنعتی غدیر یزد (GITCO)", "ریخته‌گری دقیق پارس (PIC)", "طراحی مهندسی کمپرسور نفت آسیا (OTEC)", "ساختمانی و نصب توربو کمپرسور نفت (OTCC)", "توربو کمپرسور تک خاورمیانه (توربوتک)", "تجهیزات توربو کمپرسور نفت (OTCE)", "پالایش نفت جی", "پتروپالایش کنگان", "توسعه پتروشیمی کنگان", "پتروشیمی نگین مهستان کنگان", "پتروشیمی سروش مهستان عسلویه", "پتروشیمی آلای مهستان", "پتروشیمی نخل آسماری", "مهندسی و ساختمان صنایع نفت", "عملیات اکتشاف نفت (OEOC)", "طراحی و مهندسی صنایع انرژی (EIED)", "طراحی و ساختمان نفت (ODCC)", "فراسکوی عسلویه", "مهندسی و توسعه سروک آذر", "مهندسی و ساختمانی صبا نفت", "صنایع تجهیزات نفت", "فناوری تجهیزات سرچاهی (WETCO)", "گسترش شیرسازی تهران سوفا", "توس پیوند", "طراحی و مهندسی پارس پنگان", "توسعه صنایع انرژی اهداف", "سرمایه گذاری صنعت نفت", "سوخت‌رسانی و خدمات فرودگاهی اوج", "توسعه و تجهیز پترو ایرانیان", "سوخت رسان پترو ایرانیان پاک", "کنترل گاز اکباتان", "سرمایه‌گذاری نفت قشم", "نفت سپاهان"];
const invNorm=t=>String(t||'').replace(/^شرکت\s+/,'').replace(/[\u200c\s]+/g,' ').trim();
function invMandatory(n){const k=invNorm(n);return !!k&&INV_MANDATORY.some(x=>invNorm(x)===k)}
function mandLeft(u){const m=u&&u.mand;if(!m)return [];return [m.fore&&'fore',m.inv&&'inv',m.kbp&&'kbp',m.tax&&'tax'].filter(Boolean).filter(k=>SV[k]&&!DB.cases.some(c=>c.uid===u.id&&c.svc===k&&c.cur!==SV[k].st[0].id))}
function pdfOrZipFile(v){const b=blobOf(v),name=String(b&&b.n||'').toLowerCase(),mime=String(b&&b.mime||'').toLowerCase(),url=String(b&&b.url||'');return /\.(pdf|zip)$/.test(name)||mime==='application/pdf'||mime==='application/zip'||mime==='application/x-zip-compressed'||/^data:application\/(pdf|zip)/.test(url)}
function callsReady(u){if(!u)return false;if(u.role==='fac')return true;if(u.role==='kb')return u.ast==='ok';if(u.role==='nkb')return false;return !!u.s2}
// Return path for a public service card. Only an allowlisted service id is kept, never a free-form URL.
const INTENT_KEY='np-svc';
function knownSvc(k){return typeof k==='string'&&SVCS.includes(k)&&!!SV[k]}
function readIntent(){
 try{
  const raw=sessionStorage.getItem(INTENT_KEY);
  if(!raw)return null;
  const row=JSON.parse(raw);
  if(!row||!knownSvc(row.k)||(row.uid!==undefined&&typeof row.uid!=='string')){sessionStorage.removeItem(INTENT_KEY);return null}
  return {k:row.k,uid:row.uid||''};
 }catch(e){try{sessionStorage.removeItem(INTENT_KEY)}catch(x){}return null}
}
function writeIntent(k){
 if(!knownSvc(k)){clearIntent();return}
 const prev=readIntent(),uid=U()?.id||'';
 if(prev?.uid&&uid&&prev.uid!==uid){clearIntent();return}
 try{sessionStorage.setItem(INTENT_KEY,JSON.stringify({k,uid:uid||prev?.uid||''}))}catch(e){}
}
function clearIntent(){try{sessionStorage.removeItem(INTENT_KEY)}catch(e){}}
function svcHold(u,k){
 if(!u||!knownSvc(k))return {keep:false,text:'مقصد خدمات نامعتبر است'};
 if(!ACCESS[u.role]?.includes(k))return {keep:false,text:'این خدمت برای نقش «'+(ROLES[u.role]||'حساب شما')+'» در دسترس نیست'};
 if((u.role==='kb'||u.role==='nkb')&&u.ast==='wait')return {keep:true,text:'ثبت «'+SV[k].t+'» پس از تأیید اطلاعات اولیه شرکت توسط نواکو انجام می‌شود'};
 if((u.role==='kb'||u.role==='nkb')&&u.ast==='rej')return {keep:true,text:'اطلاعات اولیه شرکت تأیید نشده است. پس از اصلاح و ارسال دوباره می‌توانید «'+SV[k].t+'» را شروع کنید'};
 if(u.role!=='fac'&&!u.s2&&!(k==='inv'&&u.role==='sub'))return {keep:true,gate:'s2',text:'ابتدا اطلاعات شرکت را ذخیره کنید تا «'+SV[k].t+'» باز شود'};
 return null;
}
function intentNote(){
 const intent=readIntent(),u=U();
 if(!intent||!u||(intent.uid&&intent.uid!==u.id))return '';
 const hold=svcHold(u,intent.k);
 return hold?.text?'<p class="note" data-intent-note="'+esc(intent.k)+'">'+esc(hold.text)+'</p>':'';
}
function bindIntentAccount(){
 const intent=readIntent();
 if(!intent)return;
 const u=U();
 if(!u){clearIntent();toast('«'+SV[intent.k].t+'» برای این حساب در دسترس نیست');return}
 if(intent.uid&&intent.uid!==u.id){clearIntent();return}
 if(!intent.uid)try{sessionStorage.setItem(INTENT_KEY,JSON.stringify({k:intent.k,uid:u.id}))}catch(e){}
}
function settleIntent(){
 const intent=readIntent(),u=U();
 if(!intent||!u)return;
 if(intent.uid&&intent.uid!==u.id){clearIntent();return}
 const hold=svcHold(u,intent.k);
 if(hold&&!hold.keep){clearIntent();if(hold.text)toast(hold.text)}
}
function openIntended(){
 const intent=readIntent(),u=U();
 if(!intent||!u)return;
 if(intent.uid&&intent.uid!==u.id){clearIntent();return}
 const hold=svcHold(u,intent.k);
 if(hold){
  if(!hold.keep){clearIntent();if(hold.text)toast(hold.text);return}
  if(hold.text)toast(hold.text);
  if(hold.gate==='s2'&&S.v!=='s2gate')go('s2gate');
  return;
 }
 const k=intent.k;
 clearIntent();
 if(k==='call')return go('calls');
 if(k==='plans'&&u.role==='sub')return go('plist');
 A.start({dataset:{s:k}});
}
function queueIntent(){
 const intent=readIntent(),u=U();
 if(!intent||!u||(intent.uid&&intent.uid!==u.id)||svcHold(u,intent.k))return;
 if(S.v!=='dash'&&S.v!=='home')return;
 if(queueIntent.armed)return;
 queueIntent.armed=true;
 setTimeout(()=>{queueIntent.armed=false;if(readIntent())openIntended()},0);
}
function V_points(){const u=U();if(!u)return '';const p=u.pts||0,l=lvl(p),log=(u.plog||[]).slice().reverse();
 const ladder=LV.map((x,i)=>'<li class="'+(i<l.i?'done':i===l.i?'now':'')+'"><span class="lk" aria-hidden="true">'+(i<l.i?ic('check',16):fa(i+1))+'</span><div><b>'+x[1]+'</b><small>'+(x[0]?'از '+fa(x[0])+' امتیاز':'شروع مسیر')+(x[0]===INV_POINTS&&ACCESS[u.role]?.includes('inv')?'<br>باز شدن سرمایه‌گذاری':'')+'</small></div></li>').join('');
 const next=l.nx?'<div class="pt-next"><b>قدم بعدی</b><p>'+fa(l.nx[0]-p)+' امتیاز تا «'+l.nx[1]+'». هر فرم تکمیل‌شده و هر درخواست ثبت‌شده امتیاز دارد.</p></div>':'<div class="pt-next"><b>بالاترین سطح</b><p>به آخرین سطح رسیده‌اید. از اینجا به بعد، هر فعالیت در تاریخچه ثبت می‌شود.</p></div>';
 return '<section class="dash pt-page"><h2>امتیاز و سطح</h2><div class="pt-hero">'+ring(l.pct,'سطح «'+l.n+'»',fa(p)+' امتیاز')+next+'</div>'+rankStrip(u)+(u.role==='fac'?'':pointPerks(u))+mySkyHTML(u)+
  '<div class="card"><h3>مسیر سطح‌ها</h3><ol class="pt-ladder">'+ladder+'</ol></div>'+
  '<div class="card"><h3>تاریخچه امتیاز</h3>'+(log.length?'<ul class="pt-log">'+log.map(r=>'<li><span>'+esc(r.why||'')+'<small>'+esc(fdt(r.at))+'</small></span><b dir="ltr">+'+fa(r.n)+'</b></li>').join('')+'</ul>':'<p class="muted">هنوز امتیازی ثبت نشده. با تکمیل اطلاعات شرکت و ثبت اولین درخواست شروع می‌شود.</p>')+'</div></section>'}
function taxRows(rows){return Array.isArray(rows)&&rows.some(r=>Array.isArray(r)&&r.some(x=>String(x||'').trim()))}
function taxReady(u){
 const t=u&&u.taxPrep;if(!t||!t.profileDone)return false;
 if(!taxRows(t.personnel)||!taxRows(t.goods)||!taxRows(t.equipment))return false;
 if(u.taxRecognized)return true;
 if(t.branch==='has')return !!t.handoff;
 return t.branch==='none'&&t.commitmentStatus==='accepted';
}
function taxBranchDone(u){if(u&&u.taxRecognized)return true;const t=u&&u.taxPrep;return !!t&&(t.branch==='has'?!!t.handoff:t.commitmentStatus==='accepted'||t.commitmentStatus==='submitted')}
function taxMeta(c){let found={};for(const form of Object.values(c&&c.d||{})){if(form&&typeof form==='object')found={...found,...form}}return found}
function taxDomain(c){const v=taxMeta(c).tx_tech;return v&&v!==TAX_PENDING?v:''}
function taxYearLabel(c){const v=taxMeta(c).tx_year||c&&c.callYear||'';return v&&v!==TAX_PENDING?String(v):''}
function taxStatus(c){
 const id=c&&c.cur;
 if(id==='xrej')return 'رد شده';
 if(id==='t14'&&!(c.vis||[]).includes('t16'))return 'در حال تکمیل فرم';
 if(['t27','t29','t30','xok'].includes(id))return 'اعلام نتیجه ارزیابی هزینه کرد';
 if(['t20','t22','t23'].includes(id))return 'اعلام نتیجه ارزیابی درخواست';
 if(['t8fix','t19c','t24'].includes(id)||(id==='t14'&&(c.vis||[]).includes('t16')))return 'ویرایش اطلاعات توسط شرکت';
 return '';
}
function taxStatusClass(label){return {'رد شده':'tax-rej','اعلام نتیجه ارزیابی هزینه کرد':'tax-cost','اعلام نتیجه ارزیابی درخواست':'tax-eval','ویرایش اطلاعات توسط شرکت':'tax-edit'}[label]||'tax-run'}
function taxInternal(v){return v==='پروژه داخلی شرکت'||v===TAX_EXEC_SELF}
function taxOutsourced(v){return v==='برون‌سپاری شده / مجری بیرونی'||v===TAX_EXEC_KB||v===TAX_EXEC_UNI}
function taxAssetSlot(name,label,short=false){return '<p class="pending'+(short?' w':'')+'" data-asset="'+esc(name)+'" data-label="'+esc(label)+'"'+(short?' data-download-only':'')+'><b>'+esc(label)+'</b>'+ (short?'، فایل در دسترس نیست.':' فایل رسمی <bdi dir="ltr">'+esc(name)+'</bdi> هنوز در سامانه نیست. تا رسیدن همان فایل، دانلود فعال نمی‌شود.')+'</p>'}
function taxAssets(){return '<div class="tax-assets"><p class="note">نسخه قواعد فعال: الحاقیه ۱۴۰۴/۰۶/۱۷ روی دستورالعمل ۱۴۰۳/۱۱/۰۸. قواعد با تاریخ اعتبار نسخه‌بندی شده‌اند.</p>'+taxAssetSlot('outsourced-project-questionnaire.xlsx','پرسشنامه مجری بیرونی')+taxAssetSlot('depreciation-table.pdf','جدول نرخ استهلاک تجهیزات')+taxAssetSlot('regulation-band-b.pdf','آیین‌نامه بند ب')+taxAssetSlot('guideline-band-b.pdf','دستورالعمل اجرایی بند ب')+taxAssetSlot('tax-support-rules.pdf','قوانین حمایت‌های مالیاتی، شامل الحاقیه ۱۴۰۴/۰۶/۱۷')+'</div>'}
function taxDepreciation(){return '<details class="depr" open><summary>نرخ استهلاک تجهیزات</summary><p class="note">نرخ استهلاک را شرکت تعیین می‌کند و معمولاً ۱۰ درصد است. نرخ هر دارایی در جدول رسمی ماده ۱۵۱ آمده است.</p>'+taxAssetSlot('depreciation-table.pdf','جدول کامل استهلاک')+'</details>'}
function taxWalkFiles(value,ids){
 if(typeof value==='string'&&(blobOf(value)||/^file-/.test(value)))ids.push(value);
 else if(Array.isArray(value))value.forEach(item=>taxWalkFiles(item,ids));
 else if(value&&typeof value==='object')Object.values(value).forEach(item=>taxWalkFiles(item,ids));
}
function taxSubmittedHTML(c){
 if(!c||c.svc!=='tax')return '';
 let h='';
 if(c.d&&c.d.t14)h+=submittedSheet('tx3',c.d.t14,'فرم ۳/۴ ارسال‌شده',true);
 if(c.d&&c.d.t13)h+=submittedSheet('tx2',c.d.t13,'فرم ۲ ارسال‌شده',true);
 const ids=[];
 taxWalkFiles(c.d&&c.d.t14,ids);taxWalkFiles(c.d&&c.d.t13,ids);taxWalkFiles(c.d&&c.d.t6,ids);taxWalkFiles(c.d&&c.d.t15,ids);
 const uniq=[...new Set(ids)].filter(id=>blobOf(id));
 if(uniq.length)h+='<div class="note" data-tax="submitted-files"><b>پیوست‌های ارسال‌شده</b><p>این فایل‌ها فقط برای مشاهده‌اند و پیش‌نویس جاری نیستند.</p>'+uniq.map(id=>'<span>'+fileA(id)+'</span>').join(' ')+'</div>';
 return h;
}
function taxHistoryHTML(c){
 const ids=[];
 taxWalkFiles(c&&c.taxHistory,ids);taxWalkFiles(c&&c.d&&c.d.t15,ids);
 const d=c&&c.d&&c.d.t14;if(d)taxWalkFiles([d.tx_docs,d.ext_docs,d.tx_ext_list],ids);
 const uniq=[...new Set(ids)];if(!uniq.length)return '';
 return '<details class="tax-history"><summary>پیوست‌های قبلی</summary><p>این فایل‌ها از پرونده‌های قبلی مانده‌اند و فقط برای مشاهده‌اند.</p>'+uniq.map(id=>'<span>'+fileA(id)+'</span>').join(' ')+'</details>';
}
function stripTaxForm(v){
 if(!v)return v;
 const internal=taxInternal(v.tx_exec), out=taxOutsourced(v.tx_exec);
 const drop=(internal?['ext_xlsx','ext_docs','ext_tech_name','ext_tech_mob','ext_tech_mail','ext_cli_name','ext_cli_mob','ext_cli_mail','tx_ext_list']:out?['tx_wbs','tx_scale','tx_trl_s','tx_start','tx_trl_e','tx_end','tx_cbs','tx_modules','tx_it_domain','tx_ext_list']:['tx_ext_list']).concat(['tx_cost_docs']);
 drop.forEach(k=>delete v[k]);return v;
}
function keepTaxHistory(c,before,after){
 const ids=value=>{const out=[];const walk=v=>{if(typeof v==='string'&&(blobOf(v)||/^file-/.test(v)))out.push(v);else if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')Object.values(v).forEach(walk)};walk(value);return out};
 const gone=ids(before).filter(id=>!ids(after).includes(id));
 if(gone.length)c.taxHistory=[...new Set([...(c.taxHistory||[]),...gone])];
}
async function sealAccount(accountId,v){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await credentialKey(v.etebar_secret,salt);
 const value=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:r3Encoder.encode('tax:'+accountId)},key,r3Encoder.encode(JSON.stringify({username:v.etebar_user,password:v.etebar_pw})));
 return {salt:to64(salt),iv:to64(iv),value:to64(value)};
}
async function openAccount(accountId,record,secret){
 const key=await credentialKey(secret,bytes64(record.salt));
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes64(record.iv),additionalData:r3Encoder.encode('tax:'+accountId)},key,bytes64(record.value));
 return JSON.parse(r3Decoder.decode(bytes));
}
function V_taxonboard(){
 const u=U();if(!u)return '';
 const t=u.taxPrep||{};
 if(taxReady(u))return V_taxlist();
 if(taxBranchDone(u)&&!(t.profileDone))return V_taxprofile();
 let body='';
 if(!t.branch)body='<p>آیا شرکت در سامانه اعتبار، tcr.daneshbonyan.ir، حساب دارد؟</p><div class="bar"><button class="cta" data-a="taxbranch" data-k="has">بله، حساب دارم</button><button class="gh" data-a="taxbranch" data-k="none">خیر، حساب ندارم</button></div>';
 else if(t.branch==='has'&&!t.handoff)body='<p class="note">رمز عبور خارج از پرونده ذخیره نمی‌شود. رمز ارسال را جدا از رمز سامانه انتخاب کنید.</p>'+formHTML('txHandoff',{},null,{user:u})+'<div class="bar"><button class="cta" data-a="taxseal">ثبت اطلاعات ورود</button>'+FILL_BTN+'</div>';
 else if(t.branch==='none'&&t.commitmentStatus==='submitted')body='<p class="pending" role="status">تعهدنامه ارسال شد و در انتظار تأیید نواکو است.</p><button class="cta" data-a="taxprofilego">ادامه پروفایل شرکت</button>';
 else if(t.branch==='none')body=taxAssetSlot('commitment-letter-band-b.docx','تعهدنامه بند ب')+'<p class="note">اگر اکانت سامانه اعتبار ندارید، این تعهدنامه را روی سربرگ شرکت، با امضا و مهر مدیرعامل تکمیل و در همین بخش آپلود کنید (ایجاد اکانت توسط معاونت حدود ۳ روز زمان می‌برد).</p>'+(t.commitmentStatus==='rejected'?'<p class="er">تعهدنامه رد شد'+(t.commitmentReason?' — '+esc(t.commitmentReason):'')+'</p>':'')+formHTML('tx7',{},null,{user:u})+'<div class="bar"><button class="cta" data-a="taxcommit">ارسال تعهدنامه</button>'+FILL_BTN+'</div>';
 else body='<button class="cta" data-a="taxprofilego">تکمیل پروفایل شرکت</button>';
 return '<section class="box" data-tax="onboard"><h2>حساب سامانه اعتبار</h2>'+body+taxCommitmentQueue()+'</section>';
}
function V_taxprofile(){
 const u=U();if(!u||!taxBranchDone(u))return V_taxonboard();
 const t=u.taxPrep||{};
 const draft=taxProfileDraft(u);
 return '<section class="box" data-tax="profile"><h2>پروفایل اعتبار مالیاتی</h2>'+formHTML('txprof',draft,null,{user:u})+'<div class="bar"><button class="cta" data-a="taxprofile">ذخیره پروفایل</button>'+FILL_BTN+'</div></section>';
}
function migrateTaxPeople(rows){return (rows||[]).map(r=>{
 if(!Array.isArray(r))return r;
 if(r.length===2)return [r[0]||'','','','','',r[1]||'',''];
 if(r.length>=8)return [r[0]||'',r[1]||'',r[2]||'',r[3]||'',r[4]||'',r[5]||'',r[7]||''];
 return r;
})}
// Products entered for the tax profile open Form 1 of the knowledge-based path, so nobody types them twice.
function kbFromTax(u){const rows=migrateTaxGoods(u.taxPrep?.goods).filter(r=>Array.isArray(r)&&r[0]).map(r=>[r[0],'',r[2]||'',r[3]||'','','','']);return rows.length?rows:null}
function migrateTaxGoods(rows){return (rows||[]).map(r=>Array.isArray(r)&&r.length===2?[r[0]||'','',r[1]||'','','']:r)}
function migrateTaxEquip(rows){return (rows||[]).map(r=>Array.isArray(r)&&r.length===2?[r[0]||'','',r[1]||'', '']:r)}
function taxRowsFilled(rows){return Array.isArray(rows)&&rows.some(r=>Array.isArray(r)&&r.some(Boolean))}
function taxCol(row,labels,want){if(!Array.isArray(row))return '';const i=labels.findIndex(l=>want.test(l));return i>=0?String(row[i]||''):''}
function taxProfileDraft(u){
 const t=u.taxPrep||{};
 const people=migrateTaxPeople(t.personnel),goods=migrateTaxGoods(t.goods),equip=migrateTaxEquip(t.equipment);
 if(!taxRowsFilled(people)){
  const staff=dropNationality('rd_staff',u.s2d?.rd_staff||repoGet(u,'rd_staff')||[]);
  const labels=['نام و نام خانوادگی','کد ملی','رشته تحصیلی','آخرین مدرک تحصیلی','سمت','شماره همراه'];
  const filled=(staff||[]).filter(r=>Array.isArray(r)&&r.some(Boolean)).map(r=>[taxCol(r,labels,/نام/), '', taxCol(r,labels,/کد ملی/), taxCol(r,labels,/رشته/), taxCol(r,labels,/مدرک/), taxCol(r,labels,/سمت/), '']);
  if(filled.length)people.splice(0,people.length,...filled);
 }
 if(!taxRowsFilled(goods)){
  const kb=u.prof?.d?.kb_products||repoGet(u,'kb_products')||[];
  const port=u.s2d?.act_portfolio||repoGet(u,'act_portfolio')||[];
  const kbLabels=['نام کالا/خدمات دانش‌بنیان','نام‌های تجاری','شرح محصول و کاربرد','مشخصات فنی','پیچیدگی فنی محصول ناشی از چیست؟','میزان درآمد','صادرات'];
  const portLabels=['محصول / خدمت','نوع مشتری یا دریافت‌کننده','مراحل اصلی چرخه عمر','دارایی‌ها یا سایت‌های اصلی مرتبط'];
  const fromKb=(kb||[]).filter(r=>Array.isArray(r)&&r.some(Boolean)).map(r=>[taxCol(r,kbLabels,/نام کالا/), '', taxCol(r,kbLabels,/شرح محصول/), taxCol(r,kbLabels,/مشخصات فنی/), '']);
  const fromPort=(port||[]).filter(r=>Array.isArray(r)&&r.some(Boolean)).map(r=>[taxCol(r,portLabels,/محصول/), '', taxCol(r,portLabels,/مشتری/), '', '']);
  const filled=fromKb.length?fromKb:fromPort;
  if(filled.length)goods.splice(0,goods.length,...filled);
 }
 return {tx_people:people,tx_goods:goods,tx_equip:equip};
}
function taxCallLabel(c){const v=taxMeta(c).tx_call||c&&c.callName||'';return v?String(v):''}
function taxBroker(c){const stored=c&&(c.taxBroker||taxMeta(c).tx_broker);return stored&&stored!==TAX_PENDING?String(stored):''}
function taxProgress(c){
 const form=c&&c.d&&(c.d.t14||c.d.t13||c.d.t8def)||{};
 const keys=Object.keys(form);if(!keys.length)return 0;
 const filled=keys.filter(k=>{const v=form[k];return Array.isArray(v)?v.flat(Infinity).some(Boolean):!!String(v??'').trim()}).length;
 return Math.round(filled*100/keys.length);
}
function taxAllocCell(c,which){
 const ready=which===1?['t23','t24','t26','t27','t29','t30','xok'].includes(c.cur)||(c.vis||[]).includes('t23'):!!c.taxAlloc2||['t27','t29','t30','xok'].includes(c.cur)||(c.vis||[]).includes('t27');
 return ready?'<button class="lnk" data-a="case" data-c="'+esc(c.id)+'">'+(which===2&&c.taxAlloc2?'مشاهده':'ورود')+'</button>':'<span class="muted">—</span>';
}
function taxAllocOpen(c){return (c.vis||[]).includes('t23')||['t24','t26','t27','t29','t30','xok'].includes(c.cur)}
function taxEvalResult(c){const v=c&&c.d&&c.d.t20;return v?(v.tx5_result||v.tx5_2||''):''}
function taxEvalOpen(c){return c.d?.t20?.tx5_result==='عدم تایید'&&stepOf(c)?.k!=='end'}
function taxExtraForms(c,admin){
 if(!c||c.svc!=='tax')return '';
 let h='';
 if(taxAllocOpen(c)){
  if(!admin&&fbParticipant(c,ME)&&!c.taxAlloc2)h+='<div class="act" data-tax="alloc2"><h3>تخصیص دوم</h3>'+formHTML('txAlloc2',{},null,{user:U()})+'<div class="bar"><button class="cta" data-a="taxalloc2">ارسال تخصیص دوم</button>'+FILL_BTN+'</div></div>';
  else if(c.taxAlloc2)h+=submittedSheet('txAlloc2',c.taxAlloc2,'تخصیص دوم ارسال‌شده',true);
 }
 if(!admin&&fbParticipant(c,ME)&&!c.taxReconsider&&taxEvalOpen(c))h+='<div class="act" data-tax="reconsider"><h3>درخواست تجدید نظر</h3>'+formHTML('txReconsider',{},null,{user:U()})+'<div class="bar"><button class="cta" data-a="taxreconsider">ارسال درخواست تجدید نظر</button>'+FILL_BTN+'</div></div>';
 else if(c.taxReconsider)h+=submittedSheet('txReconsider',c.taxReconsider,'درخواست تجدید نظر',true);
 return h;
}
function V_taxlist(){
 const u=U();if(!u)return '';
 if(!taxReady(u))return V_taxonboard();
 const rows=DB.cases.filter(c=>c.svc==='tax'&&(fbParticipant(c,u.id)||canSee('tax')));
 const body=rows.map(c=>{const st=taxStatus(c), year=taxYearLabel(c), call=taxCallLabel(c), title=taxMeta(c).tx_title||caseTitle(c);
  const broker=taxBroker(c), domain=taxDomain(c);
  return '<tr data-tax-row data-status="'+esc(st)+'" data-c="'+esc(c.id)+'"><td data-label="شناسه"><bdi dir="ltr">'+esc(c.id)+'</bdi></td><td data-label="سال درخواست اعتبار مالیاتی">'+(year?esc(year):'<span class="muted">ثبت نشده</span>')+'</td><td data-label="فراخوان">'+(call?esc(call):'<span class="muted">ثبت نشده</span>')+'</td><td data-label="پروژه"><button class="lnk" data-a="case" data-c="'+esc(c.id)+'">'+esc(title)+'</button></td><td data-label="حوزه های فناوری">'+(domain?esc(domain):'<span class="muted">ثبت نشده</span>')+'</td><td data-label="کارگزار ارزیابی">'+(broker?esc(broker):'<span class="muted">ثبت نشده</span>')+'</td><td data-label="تخصیص اول">'+taxAllocCell(c,1)+'</td><td data-label="تخصیص دوم">'+taxAllocCell(c,2)+'</td><td data-label="درصد پیشرفت فرم">'+fa(taxProgress(c))+'٪</td><td data-label="وضعیت درخواست"><span class="bdg '+taxStatusClass(st)+'">'+esc(st||'در جریان بررسی')+'</span></td></tr>'}).join('');
 const addCall=canEdit('tax')||ME==='admin'?'<button class="gh" data-a="taxaddcall">افزودن فراخوان</button>':'';
 return '<section class="box wide" data-tax="list"><h2>اعتبار مالیاتی</h2><div class="tax-tools"><label>جستجو <input id="taxq" type="search" placeholder="شناسه، سال، فراخوان یا پروژه"></label><label>وضعیت <select id="taxst"><option value="">همه</option><option>رد شده</option><option>اعلام نتیجه ارزیابی هزینه کرد</option><option>اعلام نتیجه ارزیابی درخواست</option><option>ویرایش اطلاعات توسط شرکت</option><option>در حال تکمیل فرم</option><option>در جریان بررسی</option></select></label><button class="cta" data-a="taxnew">افزودن درخواست جدید</button>'+addCall+'</div><div class="tax-scroll"><table class="tax-table"><thead><tr><th>شناسه</th><th>سال درخواست اعتبار مالیاتی</th><th>فراخوان</th><th>پروژه</th><th>حوزه های فناوری</th><th>کارگزار ارزیابی</th><th>تخصیص اول</th><th>تخصیص دوم</th><th>درصد پیشرفت فرم</th><th>وضعیت درخواست</th></tr></thead><tbody>'+(body||'')+'</tbody></table></div><p id="taxempty" class="muted"'+(rows.length?' hidden':'')+'>پرونده‌ای برای نمایش نیست.</p></section>';
}
function taxCommitmentQueue(){
 if(ME!=='admin'&&!canEdit('tax'))return '';
 const pending=DB.users.filter(u=>u.taxPrep&&u.taxPrep.commitmentStatus==='submitted'&&u.taxPrep.branch==='none');
 const sealed=ME==='admin'?DB.users.filter(u=>u.taxPrep&&u.taxPrep.branch==='has'&&u.taxPrep.handoff):[];
 if(!pending.length&&!sealed.length)return '';
 return '<div class="card"><h3>بررسی حساب سامانه اعتبار</h3>'+pending.map(u=>{const file=u.taxPrep&&u.taxPrep.commitmentFile;const link=fileA(file)||'<span class="muted">فایل تعهدنامه موجود نیست</span>';return '<div class="row" data-tax="commitment-row" data-u="'+esc(u.id)+'"><span>'+esc(u.name)+'</span><span class="tax-commit-file">'+link+'</span><span class="bar"><button class="cta sm" data-a="taxdecide" data-k="accepted" data-u="'+esc(u.id)+'">تأیید تعهدنامه</button><button class="gh sm" data-a="taxdecide" data-k="rejected" data-u="'+esc(u.id)+'">رد</button></span></div>'}).join('')+
  sealed.map(u=>'<div class="row"><span>'+esc(u.name)+'</span><button class="gh sm" data-a="taxreveal" data-u="'+esc(u.id)+'">نمایش اطلاعات ورود</button><div id="tax-reveal-'+esc(u.id)+'"></div></div>').join('')+'</div>';
}
function filterTax(){
 const q=($('#taxq')&&$('#taxq').value||'').trim(), st=$('#taxst')&&$('#taxst').value||'';
 let n=0;document.querySelectorAll('[data-tax-row]').forEach(tr=>{const text=tr.textContent||'', status=tr.dataset.status||'در جریان بررسی';tr.hidden=!!(q&&!text.includes(q))||!!(st&&status!==st);if(!tr.hidden)n++});
 const empty=$('#taxempty');if(empty){empty.hidden=n!==0;if(!n)empty.textContent='موردی با این جستجو پیدا نشد.'}
}
function V_dash(){const u=U(),l=lvl(u.pts||0),p=u.prof||{};
 const pct=p.done||p.s2?100:0;
 const meets=DB.cases.filter(c=>fbParticipant(c,u.id)&&c.meet&&c.meet[c.cur]).map(c=>'<li>'+meetTxt(c.meet[c.cur])+' — '+esc(stepOf(c).t)+' <button class="lnk" data-a="case" data-c="'+c.id+'">پرونده</button></li>');
 const ml=mandLeft(u);
 let h=intentNote()+(ml.length?'<div class="gate" role="status"><b>یادآوری درخواست‌ها</b><p>برای شرکت شما ثبت این درخواست‌ها در نظر گرفته شده است. سایر خدمات همچنان در دسترس هستند.</p><div class="gate-b">'+ml.map(k=>'<button class="cta sm" data-a="start" data-s="'+k+'">'+esc(SV[k].t)+'</button>').join('')+'</div></div>':'')+'<section class="dash"><div class="welcome"><div class="wt"><p class="eyebrow">'+ROLES[u.role]+'</p><h1>سلام، '+esc(u.name)+'</h1><p class="lead">'+(l.nx?'تا سطح «'+l.nx[1]+'» '+fa(l.nx[0]-(u.pts||0))+' امتیاز فاصله دارید. با هر فرم، یک قدم نزدیک‌تر.':'به بالاترین سطح رسیده‌اید.')+'</p><div class="prof">';
 if(u.role==='fac')h+=(!p.done?'<button class="cta" data-a="prof">تکمیل پروفایل</button>':'<button class="gh" data-a="prof">تکمیل پروفایل</button>');
 h+='</div></div><div class="rings">'+ring(l.pct,'سطح «'+l.n+'»',fa(u.pts||0)+' امتیاز')+ring(pct,'پروفایل',u.role==='fac'?(p.done?'کامل':'شروع نشده'):(u.s2?'ثبت شده':'در ثبت‌نام'))+'</div></div>';
 h+=journeyHTML(u)+rankStrip(u)+openWorkHTML(u);
 const uni='<div class="uni-card"><canvas data-stars aria-hidden="true"></canvas><div><h3>جهان نواکو</h3><p>جایگاه شرکت‌ها در ساختار گروه اهداف و پیوندهایشان را مثل یک کهکشان ببینید.</p></div><button class="cta" data-a="uni">'+ic('planet',20)+'باز کردن جهان</button></div>';
 if(meets.length)h+='<div class="card meets"><h3>قرارهای پیش‌رو</h3><ul class="ml">'+meets.join('')+'</ul></div>';
 if(u.role==='sub'&&u.s2)h+='<div class="card s2x"><h3>اطلاعات تکمیلی</h3><p class="note">'+(s2ExtraDone(u)?'اطلاعات تکمیلی تکمیل شده است.':'اختیاری است و ۲۰ امتیاز دارد.')+'</p><button class="gh" data-a="s2extra">تکمیل اطلاعات تکمیلی</button></div>';
 h+='<div class="sech"><h2>خدمات شما</h2><span>'+fa(ACCESS[u.role].length)+' خدمت</span></div><div class="svcs">';
 const listed=new Set(openWork(u).slice(0,OPEN_SHOWN).map(x=>x.c.id));
 for(const k of ACCESS[u.role]){const sv=SV[k],my=DB.cases.filter(c=>fbParticipant(c,u.id)&&c.svc===k);const open=my.filter(c=>stepOf(c)&&(stepOf(c).k!=='end'||(k==='call'&&caseNotice(c))));
  let st='',btn='';
  if(k==='call'){if(u.role==='nkb')continue;const n=DB.calls.filter(cl=>callFor(cl,u)).length;st=fa(n)+' فراخوان باز';btn='<button class="cta" data-a="calls">مشاهده فراخوان‌ها</button>'}
  else if(k==='plans'&&u.role==='kb')btn='<button class="cta" data-a="start" data-s="plans">افزودن محصول / خدمت</button> <button class="gh" data-a="myshop">فروشگاه من</button>';
  else if(k==='plans'&&u.role==='sub'){st=fa(DB.plans.length)+' محصول/خدمت';btn='<button class="cta" data-a="plist">ورود به فروشگاه</button>'}
  else if(k==='fb')btn='<button class="cta" data-a="start" data-s="fb">'+(my.length?'درخواست جدید':'شروع درخواست')+'</button>';
  else if(k==='tax')btn='<button class="cta" data-a="start" data-s="tax">پرونده‌های اعتبار مالیاتی</button>';
  else if(k==='fore'&&my.length)btn='<button class="cta" data-a="case" data-c="'+esc(my[0].id)+'">مشاهده درخواست</button>';
  else if(k==='need'&&open.length)btn='<button class="cta" data-a="start" data-s="need">ادامه درخواست</button><button class="gh" data-a="neednew">درخواست جدید</button>';
  else if(k==='kbp'){const active=my.filter(c=>!['xok','xrej'].includes(c.cur)).sort((a,b)=>String(a.at||'').localeCompare(String(b.at||''))||String(a.id).localeCompare(String(b.id)));btn=active.length?'<button class="cta" data-a="case" data-c="'+esc(active[0].id)+'">ادامه پرونده فعال</button>':'<button class="cta" data-a="start" data-s="kbp">'+(my.length?'درخواست جدید':'شروع')+'</button>'}
  else if(k==='inv'&&!invGate(u).ok)btn=invLock(u);
  else btn='<button class="cta" data-a="start" data-s="'+k+'">'+(my.length?'درخواست جدید':'شروع')+'</button>';
  h+='<div class="svc">'+mimg(SVC_IMG[k],'ico','')+'<b>'+sv.t+'</b><p>'+(sv.d||'')+'</p>'+(st?'<small>'+st+'</small>':'')+my.filter(c=>!listed.has(c.id)).map(c=>'<button class="row" data-a="case" data-c="'+c.id+'"><span>'+esc(caseTitle(c))+'</span><em>'+esc(pubStepTitle(c))+'</em></button>').join('')+btn+'</div>'}
 h+='</div>'+uni;const oth=DB.cases.filter(c=>fbParticipant(c,u.id)&&SV[c.svc]&&SV[c.svc].hide);
 if(oth.length)h+='<h3>سایر پرونده‌ها</h3><div class="svcs"><div class="svc">'+oth.map(c=>'<button class="row" data-a="case" data-c="'+c.id+'"><span>'+esc(caseTitle(c))+'</span><em>'+esc(pubStepTitle(c))+'</em></button>').join('')+'</div></div>';
 return h+'</section>'}
function callFor(cl,u){if(!callsReady(u)||u.role==='nkb')return false;return cl.who==='هر دو'||(cl.who==='فقط شرکت‌ها'&&u.role!=='fac')||(cl.who==='فقط اعضای هیئت علمی'&&u.role==='fac')}
// The locked card says how far the company is, and where points come from.
function invLock(u){const g=invGate(u),p=u.pts||0;return '<div class="inv-lock" data-inv-lock><p>'+esc(g.text)+'</p><i role="progressbar" aria-label="امتیاز تا باز شدن سرمایه‌گذاری" aria-valuemin="0" aria-valuemax="'+INV_POINTS+'" aria-valuenow="'+p+'"><i style="inline-size:'+Math.min(100,Math.round(p/INV_POINTS*100))+'%"></i></i><small>'+fa(p)+' از '+fa(INV_POINTS)+' امتیاز</small></div><button class="gh" data-a="points">راه‌های گرفتن امتیاز</button>'}
/* What a company gains. Sources: Production Leap Act 1401 art. 11(b) and its bylaw art. 3; Knowledge-based Companies Act 1389 art. 3. */
function homeGains(){return '<div class="gains"><div class="r4-sec-h"><h2>برای شرکت شما چه دارد؟</h2></div><dl>'+
 '<div><dt>اعتبار مالیاتی</dt><dd>هزینه‌ای که برای تحقیق و توسعه می‌کنید، از مالیات شرکت کم می‌شود.<ul><li>به اندازه هزینه پروژه‌های تأییدشده، اعتبار مالیاتی می‌گیرید.</li><li>اگر امسال از آن استفاده نکنید، به سال‌های بعد منتقل می‌شود.</li></ul><small>بند «ب» ماده ۱۱ قانون جهش تولید دانش‌بنیان</small></dd></div>'+
 '<div><dt>دانش‌بنیان شدن</dt><dd>با تأیید دانش‌بنیان، شرکت می‌تواند از حمایت‌های قانونی استفاده کند.<ul><li>معافیت‌های مالیاتی و گمرکی</li><li>تسهیلات کم‌بهره یا بدون بهره برای تولید و عرضه</li></ul><small>ماده ۳ قانون حمایت از شرکت‌های دانش‌بنیان. میزان حمایت به نوع شرکت و ضوابط روز بستگی دارد.</small></dd></div></dl></div>'}
function V_calls(){const u=U();
 if(!callsReady(u))return '<section class="box"><h2>فراخوان‌ها</h2><p>فراخوان‌ها پس از تأیید اطلاعات اولیه شرکت نمایش داده می‌شوند.</p></section>';
 if(S.complete&&u.role==='kb'&&!(u.prof&&u.prof.done))return '<section class="box"><h2>'+FORMS.pcom.t+'</h2><p class="note">این فرم داخل بخش فراخوان تکمیل می‌شود.</p><p class="pending">فایل خام اکسل اعتبار ۱۴ هنوز از سوی کارفرما نرسیده است. پس از دریافت، دانلود همین‌جا فعال می‌شود.</p>'+formHTML('pcom',(u.prof&&u.prof.d)||{},null,{user:u,lock:true})+'<div class="bar"><button class="cta" data-a="callprof">ذخیره و ادامه</button>'+FILL_BTN+'</div></section>';
 const calls=DB.calls.filter(cl=>callFor(cl,u)).sort((a,b)=>Number(b.id===S.selected)-Number(a.id===S.selected));
 return '<section class="dash"><h2>فراخوان‌ها</h2>'+(u.role==='kb'&&!u.s2?'<button class="gh" data-a="returnRegistration">بازگشت به تکمیل ثبت‌نام</button>':'')+'<div class="svcs">'+(calls.length?calls.map(cl=>{const c=DB.cases.find(x=>x.uid===u.id&&x.call===cl.id);return '<div class="svc"><b>'+esc(cl.title)+'</b><small>'+esc(fa(cl.code))+'، مهلت '+esc(fa(cl.dl))+'، '+esc(cl.who)+'</small><details class="call-more"><summary>مشاهده شرح و RFP</summary><p>'+esc(cl.desc)+'</p><div class="call-files">'+(cl.poster?fileA(cl.poster).replace('دانلود','شرح فراخوان:'):'')+(cl.rfp?fileA(cl.rfp).replace('دانلود','RFP:'):'')+'</div></details>'+(c?'<button class="row" data-a="case" data-c="'+c.id+'"><span>پرونده من</span><em>'+esc(stepOf(c).t)+'</em></button>':'<button class="cta" data-a="apply" data-c="'+cl.id+'">اعلام آمادگی و ثبت‌نام</button>')+'</div>'}).join(''):'<p class="muted">در حال حاضر فراخوانی برای شما نیست.</p>')+'</div></section>'}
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
 if(s.k==='end')return '<div class="act end"><b>'+esc(s.t)+'</b></div>'+(!admin?statusChip(c):'')+taxExtraForms(c,admin);
 if(!admin){
  const notice=caseNotice(c);
  h+=statusChip(c)+(notice?'<p class="note">'+esc(notice)+'</p>':'');
  if(c.svc==='fb'){
   h+=fbInviteHTML(c);
   if(c.form3SubmittedBy&&s.id!=='m3a')h+='<details><summary>فرم ۳ ارسال‌شده</summary><div class="res">'+summ('fb3',c.d.m3a)+'</div></details>';
  }
 }
 if(c.team&&c.team.length)h+='<div class="note">تیم متخصصین: '+c.team.map(x=>{const e=DB.experts.find(y=>y.id===x);return e?esc(e.name):''}).filter(Boolean).join('، ')+(c.link?'، <a href="'+esc(c.link)+'" target="_blank" rel="noopener">لینک گروه</a>':'')+'</div>';
 if(!admin&&isStaffStep(s))return h+'<div class="act wait"><b>در حال بررسی توسط نواکو</b><p class="muted">نتیجه داخلی برای متقاضی نمایش داده نمی‌شود.</p></div>'+taxExtraForms(c,admin);
 if(s.k==='chat')return h+chatBox(c,s,admin)+taxExtraForms(c,admin);
 if(s.k==='form'&&s.a==='u'){
  const ownerCanSubmit=c.svc!=='fb'||s.eitherParty||!c.fbCounterparty||!['m1k','m2m','m3g'].includes(s.id)||ME===(s.id==='m1k'?c.fbCounterparty:c.uid)||(s.id==='m3g'&&ME===c.fbCounterparty);
  if(!admin&&!ownerCanSubmit)return h+'<div class="act wait">در انتظار تکمیل فرم توسط پیمانکار</div>';
  const fid=s.f==='@call'?callInfoForm(c):s.id==='c6'&&proposalMode(c)?'proposal':s.f;
  if(admin)return h+'<div class="act"><h3>'+esc(s.t)+'</h3><p class="note">این فرم فقط برای متقاضی نمایش داده می‌شود.</p><div class="res">'+(c.d[s.id]?summ(fid,c.d[s.id]):'هنوز ارسال نشده')+'</div></div>'+taxExtraForms(c,admin);
  let controls='';
  if(fid==='tcq')controls='<button class="gh" data-a="callCsv">دانلود فایل اکسل (CSV)</button><label class="file"><input type="file" id="call-workbook" accept=".csv,.xlsx" '+(c.callWorkbook?'data-bid="'+esc(c.callWorkbook)+'"':'')+'><b>بارگذاری فایل تکمیل‌شده (اختیاری)</b><em>'+esc(blobOf(c.callWorkbook)?.n||'فایلی انتخاب نشده')+'</em></label>';
  if(s.id==='c6')controls='<button class="gh" data-a="proposalTemplate">دانلود فرم پروپوزال</button><button class="gh" data-a="proposalMode">'+(fid==='proposal'?'بارگذاری فایل پروپوزال':'تکمیل فرم در پلتفرم')+'</button>';
  if(s.id==='c13')controls=correctionHTML(c);
  if(s.id==='c19')controls='<p>'+escFileLink(c.log.findLast(l=>l.s==='c18'&&l.file)?.file,'دانلود پیش‌نویس قرارداد')+'</p>';
  if(fid==='tx7')controls='<div class="note"><p id="commitment-text"></p><button class="gh" data-a="printCommitment">چاپ / دانلود متن تعهدنامه</button></div>';
  if(c.svc==='tax')controls+=taxHistoryHTML(c)+(fid==='tx3'?taxAssets():'');
  if(s.id==='t19c')controls='<div class="note">'+(c.thread?.t19b||[]).filter(m=>m.by==='n').map(m=>'<p>'+esc(m.t)+' '+fileA(m.file)+'</p>').join('')+'</div>';
  if(c.svc==='fb'&&(fid==='fbeval'||fid==='fbeval1')){const previous={m1k:'m1j',m2m:'m2l',m3g:'m3f'}[s.id];controls='<p>'+escFileLink(submittedFile(c,previous),'دانلود فرم ارزیابی خام معاونت علمی')+'</p>'}
  const pending=(c.dr||{})[s.id];
  let draft=fid==='txHandoff'?null:s.id==='c6'?activeProposalDraft(c,fid):(pending&&Object.keys(pending).length?pending:c.d[s.id])||(fid==='kbsup'&&u?u.s2d:null);
  if(['fb2','fb3','fbeval1'].includes(fid)&&!(draft&&draft.fb_makers)&&c.d?.m1a?.fb1_21)draft={...(draft||{}),fb_makers:c.d.m1a.fb1_21};
  const retype=c.svc==='fore'&&['o_epc','o_prod','o_inv'].includes(s.id)&&!c.d[s.id]?'<button class="gh" data-a="foreType">تغییر نوع پرسشنامه</button>':'';
  return h+'<div class="act"><h3>'+esc(s.t)+'</h3>'+controls+formHTML(fid,draft,null,{user:s.eitherParty?null:u,lock:true})+'<div class="bar"><button class="cta" data-a="ufrm" data-f="'+fid+'">ارسال</button>'+retype+FILL_BTN+'</div></div>'+taxExtraForms(c,admin)
 }
 if(s.a==='u'&&!admin){if(s.k==='dec')return h+'<div class="act"><h3>'+esc(s.t)+'</h3><div class="bar">'+s.o.map((o,i)=>'<button class="'+(i?'gh':'cta')+'" data-a="udec" data-i="'+i+'">'+esc(o[0])+'</button>').join('')+'</div></div>'+taxExtraForms(c,admin);
  if(s.k==='video')return h+'<div class="act"><h3>'+esc(s.t)+'</h3><div class="video">▶ ویدیوی کوتاه آموزش اعتبار مالیاتی</div><button class="cta" data-a="uvid">دیدم، ادامه</button></div>'+taxExtraForms(c,admin)}
 if(s.a==='u'&&admin&&(s.k==='dec'||s.k==='video')){const lab='<p class="note">اقدام با کاربر است. برای نمایش می‌توانید به‌جای او انجام دهید:</p>';
  if(s.k==='dec')return h+'<div class="act">'+lab+'<h3>'+esc(s.t)+'</h3><div class="bar">'+s.o.map((o,i)=>'<button class="'+(i?'gh':'cta')+'" data-a="udec" data-i="'+i+'">'+esc(o[0])+'</button>').join('')+'</div></div>';
  return h+'<div class="act">'+lab+'<button class="cta" data-a="uvid">دیدم، ادامه</button></div>'}
 if(admin)return h+adminAct(c,s)+taxExtraForms(c,admin);
 if(s.a==='x')return h+'<div class="act wait"><b>در حال انجام توسط تیم متخصصین:</b> '+esc(s.t)+'</div>'+taxExtraForms(c,admin);
 return h+'<div class="act wait"><b>'+(c.svc==='call'&&c.d?.c6?(s.a==='u'?'در دست بررسی توسط شرکت':'در دست بررسی توسط نواکو'):'نوبت نواکو')+':</b> '+esc(s.t)+(c.handler?'<p class="note">کارشناس پرونده: '+esc(c.handler)+'</p>':'')+(c.meet&&c.meet[s.id]?'<div class="mt big">'+meetTxt(c.meet[s.id])+'</div>':s.k==='meet'?'<div class="muted">زمان جلسه به‌زودی روی همین صفحه اعلام می‌شود.</div>':'')+'</div>'+taxExtraForms(c,admin)}
function caseDownloads(c,admin){
 const links=[];
 if(c.svc==='tax'&&!admin&&c.d.t29)links.push(escFileLink(submittedFile(c,'t29'),'دانلود گواهی اعتبار مالیاتی'));
 if(c.svc==='call'&&c.d.c22)links.push(escFileLink(submittedFile(c,'c22'),'دانلود قرارداد نهایی امضاشده'));
 if(c.svc==='call'&&admin&&c.d.c19)links.push(escFileLink(submittedFile(c,'c19'),'دانلود قرارداد تکمیل‌شده'));
 if(c.svc==='fb')for(const [id,title] of [['m1tk','دانلود مجوز ترک تشریفات'],['m2tk','دانلود مجوز ترک تشریفات'],['m3tk','دانلود مجوز ترک تشریفات'],['m1q','دانلود قرارداد نهایی امضاشده'],['m2s','دانلود قرارداد نهایی امضاشده'],['m3m','دانلود قرارداد نهایی امضاشده'],['m4e','دانلود قرارداد نهایی امضاشده']]){
  if(c.d[id])links.push(escFileLink(submittedFile(c,id),title));
 }
 if(c.svc==='fore'&&c.d.o4)links.push(escFileLink(submittedFile(c,'o4'),'دانلود سند آینده‌پژوهی و نقشه راه'));
 const fix=!admin&&c.svc==='fore'&&c.cur==='xok'&&c.d.o4?'<p class="note"><button class="gh" data-a="foreFix">درخواست اصلاح</button></p>':'';
 return (links.length?'<p class="note">'+links.join('، ')+'</p>':'')+fix;
}
function reviewedFields(fid,values){
 if(fid==='kbsup')values=applicableKbAccountAnswers(values);
 return fields(fid).map((field,index)=>{
  const key=fkey(fid,index,field),value=values?.[key];
  if(value==null||value===''||field[1]==='pw'||field[1]==='h')return '';
  const shown=field[1]==='fm'&&Array.isArray(value)?value.map(fileA).join(' '):field[1]==='tb'&&Array.isArray(value)?tbView(field,value):dsheetVal(value);
  return '<div><dt>'+esc(field[0])+'</dt><dd>'+shown+'</dd></div>';
 }).join('')+(fbLegacyMakers(fid,values)?'<div><dt>سازندگان اصلی خارجی و مدل محصول مرجع</dt><dd>'+esc(fbLegacyMakers(fid,values))+'</dd></div>':'');
}
function V_case(admin){const c=currentCase();if(!c||(admin?!canSee(c.svc):!fbParticipant(c,ME)))return '<section class="box"><p>پرونده پیدا نشد.</p></section>';const u=DB.users.find(x=>x.id===c.uid);
 const back=admin?stepBackButton(c):'';
 return '<section class="case'+(admin?'':' own')+'"><div class="ch">'+(admin&&u?avHTML(u,'lg'):'')+'<div><h2>'+esc(caseTitle(c))+'</h2><small>'+(u?esc(u.name)+'، '+ROLES[u.role]+'، ':'')+'شروع '+esc(fdt(c.at))+(admin&&c.svc==='inv'&&u?'، '+fa(u.pts||0)+' امتیاز، سطح «'+lvl(u.pts||0).n+'»':'')+'</small></div></div>'+roadHTML(c,admin)+'<div class="cg"><div>'+(admin?staffAssignmentCard(c):'')+(admin&&ST()?.kind==='sup'?'<p class="note">'+esc(pubStepTitle(c))+'</p>':actionBox(c,admin))+(back?'<div class="bar sb-bar">'+back+'</div>':'')+caseSubmittedViews(c)+(admin&&c.svc==='plans'&&c.d?.p1?'<h3>اطلاعات ارسالی محصول / خدمت</h3><dl class="dsheet">'+reviewedFields('pl1',c.d.p1)+'</dl>':'')+caseDownloads(c,admin)+(admin&&c.cur!=='c9'?callCaseDownloads(c):'')+'</div><aside><h3>'+(admin?'مراحل و سوابق':'سوابق پرونده')+'</h3>'+timeline(c,!!admin)+tkForCase(c)+'</aside></div></section>'}
function s2Page(second){
 const section=$('.s2pages');
 if(!section)return;
 S.second=second;
 section.classList.toggle('later',second);
 document.querySelectorAll('.sk-s2').forEach(n=>{n.hidden=(Number(n.dataset.from)>0)!==second});
 prog($('.frm'));
 section.querySelectorAll('fieldset[data-sec],a[data-sec]').forEach(el=>{
  el.style.display=(Number(el.dataset.sec)>=S2_INITIAL)===second?'':'none';
 });
 document.dispatchEvent(new Event('scroll'));
 section.scrollIntoView({block:'start'});
}
function s2ExtraDone(u){if(u?.s2x)return true;const d=u?.s2d||{};return FORMS.regs2.s.slice(S2_INITIAL).every(sec=>sec[2].every(f=>{if(!String(f[3]||'').includes('*')||f[1]==='h')return true;if(f[5]){const [pk,pv]=f[5].split('=');if(!String(pv).split('|').includes(d[pk]))return true}const v=d[f[4]];return Array.isArray(v)?v.flat(Infinity).some(Boolean):!!String(v??'').trim()}))}
function V_s2gate(){const u=U(),extra=!!S.s2extra;return s2Sky(u)+'<section class="box '+(u.role==='sub'?(S.second||extra?'s2pages later':'s2pages'):'')+'"><h2>'+(extra?'اطلاعات تکمیلی':'اطلاعات شرکت')+'</h2>'+intentNote()+'<p class="note">'+(extra?'این بخش اختیاری است و دسترسی به خدمات را تغییر نمی‌دهد. با تکمیل آن ۲۰ امتیاز می‌گیرید.':'هشت بخش اول برای شروع خدمات لازم است. اطلاعات تکمیلی بعداً قابل تکمیل است.')+'</p>'+(extra?'':fixedNote())+formHTML('regs2',S.draft||(u.s2dr&&(u.s2dr._d||!u.s2)?{...(u.s2d||{}),...u.s2dr}:u.s2d)||{},null,{user:u,lock:true})+'<div class="bar">'+(u.role==='sub'&&!extra?'<button class="cta" data-a="s2next">بعدی</button><button class="gh" data-a="s2prev">قبلی</button>':'')+'<button class="cta" data-a="s2save">'+(extra?'ذخیره اطلاعات تکمیلی':'ذخیره و ادامه')+'</button>'+FILL_BTN+''+(u.role==='sub'&&!extra&&invGate(u).ok?'<button class="gh" data-a="start" data-s="inv">درخواست سرمایه‌گذاری</button>':'')+(extra?'<button class="gh" data-a="dash">بازگشت</button>':'<button class="gh" data-a="out">خروج</button>')+'</div></section>'}
function V_wait(){const u=U();const rej=u&&(u.role==='fac'?u.fst==='rej':u.ast==='rej');const rn=rej&&(u.role==='fac'?u.fnote:u.anote);if(rej)return '<section class="box"><h2>حساب شما تأیید نشد</h2>'+intentNote()+'<p>کارشناس نواکو ثبت‌نام شما را تأیید نکرد.'+(rn?' دلیل: '+esc(rn):'')+' برای پیگیری با پشتیبانی نواکو تماس بگیرید.</p><div class="res">'+dumpUser(u)+'</div>'+(u.role==='fac'?'<button class="cta" data-a="prof">اصلاح اطلاعات و ارسال مجدد</button>':'')+'<button class="gh" data-a="out">خروج</button></section>';return '<section class="box"><h2>در انتظار تأیید نواکو</h2>'+intentNote()+'<p>اطلاعات شما ثبت شد. پس از تأیید کارشناس نواکو به خدمات دسترسی پیدا می‌کنید.</p><div class="res">'+dumpUser(u)+'</div>'+(u.role==='fac'?'<button class="gh" data-a="calls">مشاهده فراخوان‌ها</button>':'')+'<button class="gh" data-a="out">خروج</button></section>'}
function dsheetVal(x){const b=blobOf(x);if(b)return fileA(b);if(Array.isArray(x))return esc(JSON.stringify(x).slice(0,180));return esc(fa(String(x==null?'':x)))}
function tbFieldFor(key){for(const fid of Object.keys(FORMS)){const f=fields(fid).find(x=>x[4]===key&&x[1]==='tb');if(f)return f}return null}
function tbView(field,value){
 const opts=field[2],labels=opts.rl?.split('|'),cols=splitCols(opts.c).map(colMeta);
 if(field[4]==='tx_people')value=migrateTaxPeople(value);
 const rows=value.map((r,i)=>[r,i]).filter(([r])=>Array.isArray(r)&&r.some(c=>c!=null&&c!==''));
 if(!rows.length)return '<span class="muted">—</span>';
 return '<div class="tw"><table class="vt"><thead><tr>'+(labels?'<th>عنوان</th>':'')+cols.map(c=>'<th>'+esc(fa(c.label))+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(([r,i])=>'<tr>'+(labels?'<th>'+esc(labels[i]||'')+'</th>':'')+cols.map((c,n)=>'<td data-label="'+esc(fa(c.label))+'">'+dsheetVal(r[n])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function profileValue(key,value){
 const field=Array.isArray(value)?tbFieldFor(key):null;
 return field?tbView(field,value):dsheetVal(value);
}
function dumpUser(u,fold,bare){if(!u)return '';const own=u.role==='fac'?{}:{name:'نام شرکت',mob:'شماره همراه مدیر تحقیق و توسعه',mail:'ایمیل مدیر تحقیق و توسعه'};let h=u.user&&!bare?'<dl class="dsheet"><div><dt>نام کاربری</dt><dd><bdi>'+esc(u.user)+'</bdi></dd></div></dl>':'';const blocks=[['ثبت‌نام',u.reg],['اطلاعات شرکت',u.s2d],['پروفایل',(u.prof||{}).d],['مخزن',u.repo&&Object.fromEntries(Object.entries(u.repo).map(([k,o])=>[k,o.v]))]];
 const latest={};for(const [,v] of blocks){if(!v)continue;for(const [k,x] of Object.entries(v)){if(x!=null&&x!=='')latest[k]=x}}
 const seen=new Set();
 for(const [t,v] of blocks){if(!v)continue;const rows=Object.entries(v).filter(([k,x])=>x!=null&&x!==''&&k!=='pw'&&!isStaffKey(k)&&!seen.has(k));if(!rows.length)continue;rows.forEach(([k])=>seen.add(k));h+=(fold?'<details class="psec" open><summary>'+t+'</summary>':'<h3>'+t+'</h3>')+'<dl class="dsheet">'+rows.map(([k])=>'<div><dt>'+esc(own[k]||keyLabel(k))+'</dt><dd>'+profileValue(k,latest[k])+'</dd></div>').join('')+'</dl>'+(fold?'</details>':'')}return h||'<p class="muted">فیلدی نیست.</p>'}
function repoFieldValue(u,k){
 if(k==='user')return u.user;
 const stored=repoGet(u,k);
 if(stored!=null&&stored!=='')return stored;
 if(u.s2d&&u.s2d[k]!=null&&u.s2d[k]!=='')return u.s2d[k];
 if(u.reg){const raw=u.reg[REG_REV[k]||k];if(raw!=null&&raw!=='')return raw}
 return u.prof?.d?.[k];
}
function fieldApplies(f,vals){
 if(!f[5])return true;
 const eq=f[5].indexOf('='),parent=f[5].slice(0,eq),want=f[5].slice(eq+1);
 return String(want).split('|').includes(String(vals?.[parent]??''));
}
function incompleteRepo(u){
 const miss=[],extra=[];
 const push=(bucket,from,k,lab)=>bucket.push({from,k,lab});
 const scanFields=(fid,list,vals,from,bucket,indexStart)=>{
  let i=indexStart||0;
  for(const f of list){
   const k=fkey(fid,i++,f);
   if(f[1]==='h'||f[1]==='pw'||k==='user'||k==='pw'||(k==='nda'&&(from==='ثبت‌نام'))||!String(f[3]||'').includes('*'))continue;
   if(!fieldApplies(f,vals||{}))continue;
   if(valEmpty(repoFieldValue(u,k),f[1]))push(bucket,from,k,f[0]);
  }
 };
 const regId=u.role==='fac'?'regf':u.role==='sub'?'regsub':'regc';
 if(u.reg)scanFields(regId,fields(regId),u.reg,'ثبت‌نام',miss,0);
 if(u.s2d||u.s2){
  const sections=u.role==='sub'?FORMS.regs2.s:FORMS.regs2.s.slice(0,5);
  let i=0;
  sections.forEach((sec,si)=>{
   const bucket=u.role==='sub'&&si>=S2_INITIAL?extra:miss;
   scanFields('regs2',sec[2],u.s2d||{},si>=S2_INITIAL?'اطلاعات تکمیلی':'اطلاعات شرکت',bucket,i);
   i+=sec[2].length;
  });
 }
 if(u.prof&&u.prof.d)scanFields(needProfile(u),fields(needProfile(u)),u.prof.d,'پروفایل',miss,0);
 return {miss,extra};
}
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
 const done=incompleteRepo(u),miss=done.miss,extra=done.extra;let h='<section class="dash">'+(ME==='admin'&&u.av?avPicker(u,{who:u.id,head:'<h2>مشخصات '+esc(u.name)+'</h2>'}):'<div class="av-h">'+avHTML(u,'lg')+'<h2>مشخصات '+esc(u.name)+'</h2></div>')+'<div class="bar sheet-bar"><button class="gh" data-a="exportSheet">دانلود اکسل</button><button class="gh" data-a="printSheet">چاپ / ذخیره PDF</button>'+accountMenu(u)+'</div>'+(u.off?'<p class="note">'+esc(offText(u))+(u.off.reason?'. دلیل: '+esc(u.off.reason):'')+'</p>':'');
 h+='<dl class="dsheet"><div><dt>نام کاربری</dt><dd><bdi>'+esc(u.user||'')+'</bdi></dd></div></dl>';
 const gkeys=Object.keys(groups);if(!gkeys.length&&!miss.length&&!extra.length)h+='<p class="muted">هنوز فیلدی در مخزن نیست.</p>';
 for(const g of gkeys){h+='<h3>'+esc(g)+'</h3><dl class="dsheet">'+groups[g].map(([k,o])=>{const b=blobOf(o.v);return '<div><dt>'+esc(keyLabel(k))+'</dt><dd>'+(b?fileA(b):(Array.isArray(o.v)?profileValue(k,o.v):esc(fa(String(o.v==null?'':o.v)))))+'</dd></div>'}).join('')+'</dl>'}
 if(miss.length){h+='<h3>تکمیل‌نشده</h3><dl class="dsheet dsheet-miss">'+miss.map(m=>'<div><dt>'+esc(m.lab||keyLabel(m.k))+'</dt><dd><span class="miss">تکمیل نشده</span> <small>'+esc(m.from)+'</small></dd></div>').join('')+'</dl>'}
 if(extra.length){h+='<div class="note" data-complete="supplementary" role="status">اطلاعات تکمیلی هنوز کامل نیست. این بخش اختیاری است و مانع استفاده از خدمات نمی‌شود.</div><h3>اطلاعات تکمیلی</h3><dl class="dsheet dsheet-miss">'+extra.map(m=>'<div><dt>'+esc(m.lab||keyLabel(m.k))+'</dt><dd><span class="miss">تکمیل نشده</span> <small>'+esc(m.from)+'</small></dd></div>').join('')+'</dl>'}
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
  h+='<div class="g"><div class="fld"><label>نوع جلسه</label><select id="mmode"><option value="inperson"'+(m.mode!=='online'?' selected':'')+'>حضوری</option><option value="online"'+(m.mode==='online'?' selected':'')+'>آنلاین</option></select></div><div class="fld"><label>تاریخ</label><input id="md" data-cal="1" readonly value="'+esc(m.d||'')+'" placeholder="انتخاب از تقویم"></div><div class="fld w"><label>ساعت</label>'+trHTML(parseTR(m.tm),false)+'</div><div class="fld w" data-meet="inperson"'+(m.mode==='online'?' hidden':'')+'><label>محل جلسه</label><input id="mp" value="'+esc(m.mode==='online'?'':(m.pl||''))+'"></div><div class="fld w" data-meet="online"'+(m.mode==='online'?'':' hidden')+'><label>لینک جلسه آنلاین</label><input id="mlink" dir="ltr" value="'+esc(m.mode==='online'?(m.pl||''):'')+'" placeholder="https://"></div>'+note+'</div><div class="bar"><button class="cta" data-a="mset">ثبت زمان جلسه</button>'+(s.skip&&canEditCase(c)?'<button class="gh" data-a="skipMeet">جلسه لازم نیست</button>':'')+(s.rej&&canEditCase(c)?'<button class="gh bad" data-a="rejMeet">رد درخواست</button>':'')+(m.d?'<button class="cta" data-a="ado">جلسه برگزار شد ←</button>':'')+'</div>'}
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
  if(c.d?.c6?.proposal_title){
   files.push({name:root+'پروپوزال.html',data:proposalDocument(c.d.c6)});
   files.push({name:root+'پروپوزال.docx',data:new Uint8Array(await (await proposalWord(c.d.c6)).arrayBuffer())});
  }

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

function deskSwitch(id,on){return '<label class="set-t"><span><b>میز تیکت</b><small>همه تیکت‌ها را می‌بیند، پاسخ می‌دهد و به کارشناسان ارجاع می‌دهد.</small></span><input type="checkbox" role="switch" id="'+id+'"'+(on?' checked':'')+'></label>'}
function subsSwitch(id,on){return '<label class="set-t"><span><b>ثبت شرکت تابعه</b><small>شرکت جدید ثبت می‌کند و کد ورود و رمز اولیه می‌سازد.</small></span><input type="checkbox" role="switch" id="'+id+'"'+(on?' checked':'')+'></label>'}
function staffEditor(staff) {
 const roles=[['unit','کارمند واحد'],['ceo','مدیرعامل (مشاهده همه)'],
  ['sup','ناظر اهداف (فقط مشاهده)'],['support',ROLES.support]];
 const levels=[['','ندارد'],['expert','کارشناس (ویرایش)'],['manager','مدیر (مشاهده و ارجاع)'],['observer','ناظر (مشاهده)']];
 const choices=(rows,selected)=>rows.map(([value,label])=>'<option value="'+esc(value)+'"'+
  (selected===value?' selected':'')+'>'+esc(label)+'</option>').join('');
 const managers=DB.staff.filter(s=>s.id!==staff.id&&s.kind==='unit'&&!s.disabled&&
  Object.values(s.perm||{}).includes('manager')).map(s=>[s.id,s.name]);
 const services=[...new Set([...SVCS,...Object.keys(staff.perm||{})])].filter(s=>Object.hasOwn(SV,s));
 return '<section class="card"><h3>ویرایش حساب کارکنان</h3>'+avPicker(staff,{who:staff.id})+'<div class="g">'+
  '<div class="fld"><label for="staff-edit-name">نام</label><input id="staff-edit-name" maxlength="200" value="'+esc(staff.name)+'"></div>'+
  '<div class="fld"><label for="staff-edit-user">نام کاربری</label><input id="staff-edit-user" maxlength="100" dir="ltr" value="'+esc(staff.user)+'"></div>'+
  '<div class="fld"><label for="staff-edit-role">نقش</label><select id="staff-edit-role">'+choices(roles,staff.kind)+'</select></div></div>'+
  '<div id="staff-edit-unit"'+(staff.kind==='unit'?'':' hidden')+'><div class="g">'+
  '<div class="fld"><label for="staff-edit-manager">مدیر مستقیم</label><select id="staff-edit-manager">'+
  choices([['','بدون مدیر مستقیم'],...managers],staff.managerId||'')+'</select></div>'+
  services.map(s=>'<div class="fld"><label for="staff-perm-'+esc(s)+'">'+esc(SV[s].t)+'</label>'+
   '<select id="staff-perm-'+esc(s)+'" data-staff-perm="'+esc(s)+'">'+choices(levels,staff.perm?.[s]||'')+'</select></div>').join('')+
  '</div>'+deskSwitch('staff-edit-desk',staff.desk===1)+subsSwitch('staff-edit-subs',staff.subs===1)+'</div><div class="bar"><button class="cta" data-a="staffsave" data-u="'+esc(staff.id)+'">ذخیره تغییرات</button>'+
  '<button class="gh" data-a="atab" data-t="staff">انصراف</button></div></section>';
}

// Requests that wait for Novaco come first, the most recent one on top.
function newestFirst(list){
 const ours=c=>stepOf(c)?.a==='u'?0:1,since=c=>Date.parse(c.log?.at(-1)?.at||c.at)||0,place=new Map(list.map((c,i)=>[c,i]));
 return list.slice().sort((a,b)=>ours(b)-ours(a)||since(b)-since(a)||place.get(b)-place.get(a));
}
function queueCases(){return DB.cases.filter(c=>{
 if(R4&&canEdit(c.svc)&&!canEditCase(c))return false;
 const s=stepOf(c);return s&&canSee(c.svc)&&(c.call ? callSubmitted(c) : s.k!=='end')
})}
function credentialButton(u,kind){return ME==='admin'?'<button class="gh sm" data-a="credentials" data-kind="'+kind+'" data-u="'+esc(u.id)+'">اطلاعات ورود</button>':''}
// Instant filter for the staff lists. Digits match in both scripts.
function filterFound(){
 const box=$('[data-found]'),q=$('[data-find]');if(!box||!q)return;
 S.find=q.value;const st=$('[data-find-st]');S.findSt=st?st.value:'';
 const words=en(q.value).trim().toLowerCase().split(/\s+/).filter(Boolean),rows=[...box.children].filter(r=>r.matches('.row'));let n=0;
 for(const r of rows){const text=en(r.textContent).toLowerCase(),ok=words.every(w=>text.includes(w))&&(!S.findSt||r.classList.contains(S.findSt));r.hidden=!ok;if(ok)n++}
 const out=$('.find-n');if(out)out.textContent=words.length||S.findSt?(n?fa(n)+' مورد':'موردی پیدا نشد'):'';
}
function filterSubs(){
 const q=($('#subq')&&$('#subq').value||'').trim();
 S.subq=q;
 document.querySelectorAll('#sublist .card').forEach(card=>{card.hidden=!!(q&&!(card.textContent||'').includes(q)&&!(card.textContent||'').includes(fa(q))&&!(card.textContent||'').toLowerCase().includes(en(q).toLowerCase()))});
}
function subPhoneLine(s){return '<p class="sub-ph">'+[['مدیرعامل',s.ceoMob],['مدیر تحقیق و توسعه',s.rdMob]].map(([t,n])=>'<span>'+t+': '+(n?'<bdi dir="ltr">'+esc(fa(n))+'</bdi>':'<em>شماره ثبت نشده</em>')+'</span>').join('')+'</p>'}
function subPassword(s,inside){const b=(ME==='admin'||!s.used?'<button class="gh" data-a="subphones" data-code="'+esc(s.code)+'">شماره‌های همراه</button>':'')+(R4&&!s.used?'<button class="gh" data-a="subpass" data-code="'+esc(s.code)+'">رمز تازه</button>':'');return b&&!inside?'<div class="bar">'+b+'</div>':b}
function subRow(s){
 const edit=ME==='admin'&&S.editSub===s.code;
 const code=esc(s.code);
 return '<div class="card"><div class="row"><span>'+esc(s.name)+'</span><em>کد <bdi dir="ltr">'+esc(fa(s.code))+'</bdi>'+(s.used?'، ثبت‌نام کرده':'، هنوز ثبت‌نام نکرده')+(s.fore?'، آینده‌پژوهی الزامی':'')+(s.inv?'، سرمایه‌گذاری الزامی':'')+(s.kbp?'، دانش‌بنیان الزامی':'')+(s.tax?'، اعتبار مالیاتی الزامی':'')+'</em></div>'+subPhoneLine(s)+
 (ME!=='admin'?(canAddSubs()?subPassword(s):''):edit?'<div class="g"><label class="fld">نام شرکت<input id="subName" value="'+esc(s.name)+'"></label>'+
 (s.used?'<p>برای تغییر رمز حساب ثبت‌شده به مدیریت کاربران بروید.</p>':'<label class="fld">تعیین رمز جدید شرکت (خالی یعنی بدون تغییر)<input id="subPassword" type="password" autocomplete="new-password"></label>')+
 '<label class="opt"><input type="checkbox" id="subFore" '+(s.fore?'checked':'')+'>آینده‌پژوهی الزامی</label><label class="opt"><input type="checkbox" id="subInv" '+(s.inv?'checked':'')+'>سرمایه‌گذاری الزامی</label><label class="opt"><input type="checkbox" id="subKbp" '+(s.kbp?'checked':'')+'>دانش‌بنیان شدن الزامی</label><label class="opt"><input type="checkbox" id="subTax" '+(s.tax?'checked':'')+'>اعتبار مالیاتی الزامی</label></div><div class="bar"><button class="cta" data-a="saveSub" data-code="'+code+'">ذخیره</button><button class="gh" data-a="editSub">انصراف</button></div>':
 '<div class="bar">'+subPassword(s,1)+'<button class="gh" data-a="editSub" data-code="'+code+'">ویرایش'+(s.used?'':' و تعیین رمز')+'</button><button class="gh" data-a="archiveSub" data-code="'+code+'">حذف از فهرست</button></div>')+'</div>';
}
const subCodeExistsMessage='این کد قبلاً ثبت شده است. کد دیگری وارد کنید.';
const ERR_SUB_PHONES='شماره همراه مدیرعامل و مدیر تحقیق و توسعه را ۱۱ رقمی و با ۰۹ وارد کنید';
const ERR_SUB_NAME='برای این شرکت قبلاً کد ساخته شده است. آن را در فهرست پایین پیدا کنید.';
function showSubCodeConflict(input){
 const field=input.closest('.fld');
 field.classList.add('bad');
 field.querySelector('.er').textContent=subCodeExistsMessage;
 input.focus();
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
function V_admin(){const t=S.t||'q';const tabs=[['q','کارتابل'],['all','همه پرونده‌ها'],['calls','فراخوان‌ها'],['subs','شرکت‌های تابعه'],['ex','متخصصین'],['users','کاربران'],['staff','کارکنان']];if(ME==='admin')tabs.push(['sms','پیامک‌ها'],['support','تیکت‌ها']);
 let h='<section class="dash"><nav class="tabs">'+tabs.map(x=>'<button class="'+(x[0]===t?'on':'')+'" data-a="atab" data-t="'+x[0]+'">'+x[1]+'</button>').join('')+(ME==='admin'&&TEST_MODE?'<button class="gh" data-a="reset">بازنشانی داده‌های نمایشی</button>':'')+'</nav>';
 const ACTB={n:['اقدام با نواکو','act'],u:['منتظر شرکت','wt'],x:['منتظر متخصص','wt'],'-':['','wt']};
 const waited=c=>{const s=stepOf(c),t=Date.parse(c.log?.at(-1)?.at||c.at),d=s?.k==='end'||!t?0:Math.floor((Date.now()-t)/864e5);return d>0?'<span class="bdg wd'+(d>=7&&s.a==='n'?' late':'')+'">'+fa(d)+' روز در این گام</span>':''};
 const finder=(label,filter)=>'<div class="find"><input type="search" data-find aria-label="'+label+'" placeholder="'+label+'" value="'+esc(S.find||'')+'">'+(filter?'<select data-find-st aria-label="وضعیت">'+[['','همه وضعیت‌ها'],['act','اقدام با نواکو'],['wt','منتظر دیگران']].map(([v,t])=>'<option value="'+v+'"'+((S.findSt||'')===v?' selected':'')+'>'+t+'</option>').join('')+'</select>':'')+'<span class="find-n" aria-live="polite"></span></div>';
 const row=(c,o)=>{const u=DB.users.find(x=>x.id===c.uid),s=stepOf(c),turn=o?.turn?.get(c.id);if(!s)return '';const ab=ACTB[s.a]||ACTB['-'];return '<button class="row qrow '+ab[1]+'" data-a="acase" data-c="'+c.id+'"><span class="qt"><b>'+esc(caseTitle(c))+'</b><small>'+esc(u&&u.name)+(o?.turn&&c.svc==='inv'?'، '+fa(o.pts(c))+' امتیاز':'')+(c.staffAssignment?'، کارشناس: '+esc(c.staffAssignment.staffName):'')+'</small></span><span class="qs"><span class="qb">'+(turn?'<span class="bdg trn">اولویت '+fa(turn)+'</span>':'')+(ab[0]?'<span class="bdg '+ab[1]+'">'+ab[0]+'</span>':'')+waited(c)+'</span><em class="'+s.a+'">'+(s.a==='-'?'':esc(stepActors(c,s))+'، ')+esc(s.t)+(c.meet&&c.meet[s.id]?'، '+meetPlain(c.meet[s.id]):'')+'</em></span></button>'};
 if(t==='q'){h+=taxCommitmentQueue();const fw=DB.users.filter(u=>(u.role==='fac'&&u.fst==='wait')||((u.role==='kb'||u.role==='nkb')&&u.ast==='wait'));
  if(fw.length&&ME==='admin')h+='<details class="apv" open><summary><h3>تأیید کاربران</h3><span class="cnt">'+fa(fw.length)+' در انتظار</span></summary><div class="apv-list">'+fw.map(u=>'<details class="apv-i'+(fw.length<=3?'" open="':'')+'"><summary><span class="nm">'+esc(u.name)+'</span><span class="rl">'+ROLES[u.role]+'</span><span class="st">در انتظار بررسی</span></summary><div class="apv-b"><div class="res">'+dumpUser(u)+'</div><div class="apv-bar" data-u="'+u.id+'"><button class="cta sm" data-a="uask" data-k="userok" data-u="'+u.id+'">تأیید</button><button class="gh sm bad" data-a="uask" data-k="userno" data-u="'+u.id+'">رد</button></div></div></details>').join('')+'</div></details>';
  
  const order=invQueueOrder(newestFirst(queueCases())),q=order.list;
  const current=S.qsvc||'all';
  const services=['all',...Object.keys(SV).filter(canSee)];
  h+='<h3>کارتابل ('+fa(q.length)+')</h3><nav class="tabs" aria-label="خدمات کارتابل">'+services.map(k=>
   '<button class="'+(current===k?'on':'')+'" data-a="qtab" data-s="'+k+'">'+'<span class="tl">'+(k==='all'?'همه خدمات':SV[k].t)+'</span><b class="tc">'+fa(q.filter(c=>k==='all'||c.svc===k).length)+'</b></button>').join('')+'</nav>'+finder('جستجوی شرکت، خدمت یا گام',true)+(current==='inv'&&order.turn.size>1?'<p class="note">اولویت با شرکتی است که امتیاز بیشتری دارد. در امتیاز برابر، درخواستی که بیشتر منتظر مانده جلوتر است.</p>':'')+'<div class="list" data-found>'+
   (q.filter(c=>current==='all'||c.svc===current).map(c=>row(c,order)).join('')||'<p class="muted">کاری در صف نیست.</p>')+'</div>'}
 if(t==='all')h+=finder('جستجوی شرکت، خدمت یا گام',true)+'<div class="list" data-found>'+(DB.cases.filter(c=>canSee(c.svc)).slice().reverse().map(c=>row(c)).join('')||'<p class="muted">پرونده‌ای نیست.</p>')+'</div>';
 if(t==='calls'&&canSee('call'))h+='<div class="list">'+DB.calls.map(c=>'<div class="row urow"><span>'+esc(c.title)+'، '+esc(fa(c.code))+'</span><em>'+esc(c.who)+'، مهلت '+esc(fa(c.dl))+'، '+fa(DB.cases.filter(x=>x.call===c.id&&callSubmitted(x)).length)+' متقاضی</em><button class="gh" data-a="callzip" data-i="'+esc(c.id)+'">دانلود همه (ZIP)</button></div>').join('')+'</div>'+(canEdit('call')?'<div class="card"><h3>تعریف فراخوان جدید</h3>'+formHTML('call')+'<div class="bar"><button class="cta" data-a="newcall">انتشار فراخوان</button>'+FILL_BTN+'</div></div>':'');
 if(t==='subs')h+=(canAddSubs()?subCreateCard():'')+'<div class="fld"><label for="subq">جستجوی نام یا کد شرکت</label><input id="subq" type="search" value="'+esc(S.subq||'')+'"></div><div class="list" id="sublist">'+DB.subs.slice().reverse().map(subRow).join('')+'</div>';
 if(t==='ex')h+='<div class="list">'+(DB.experts.map(x=>'<div class="row">'+avHTML(x)+'<span>'+esc(x.name)+'</span><em>'+(x.off?'<b class="offb">'+esc(offText(x))+'</b>':x.ok?'فعال':'در انتظار')+'</em>'+(x.off?'':credentialButton(x,'experts'))+accountMenu(x)+'</div>').join('')||'<p class="muted">متخصصی نیست.</p>')+'</div>'+(ME==='admin'?'<div class="card"><h3>'+FORMS.exf.t+'</h3><p class="note">نام کاربری و رمز را به متخصص بدهید. ثبت‌نام عمومی متخصص حذف شده است.</p>'+formHTML('exf')+'<div class="bar"><button class="cta" data-a="expmake">ساخت حساب</button>'+FILL_BTN+'</div></div>':'');
 if(t==='users')h+=finder('جستجوی نام یا نام کاربری')+'<div class="list" data-found>'+(DB.users.slice().sort((a,b)=>!!a.off-!!b.off).map(u=>'<div class="row urow'+(u.off?' off':'')+'">'+avHTML(u)+'<span>'+esc(u.name)+'، '+ROLES[u.role]+(u.user?'، ':'')+(u.user?'<bdi>'+esc(u.user)+'</bdi>':'')+'</span><em>'+(u.off?'<b class="offb">'+esc(offText(u))+'</b>':fa(u.pts||0)+' امتیاز')+'</em><button class="gh sm" data-a="dsheet" data-u="'+u.id+'">مشخصات</button>'+(u.off?'':credentialButton(u,'users'))+accountMenu(u)+'</div>').join('')||'<p class="muted">کاربری نیست.</p>')+'</div>';
 if(t==='staff'&&ME==='admin'){h+='<div class="staff"><table><tr><th>نام</th><th>نقش</th><th>دسترسی</th></tr>'+DB.staff.map(s=>'<tr><td data-label="نام"><span class="av-n">'+avHTML(s)+'<span>'+esc(s.name)+(s.disabled?'، غیرفعال':'')+'</span></span></td><td data-label="نقش">'+esc(s.kind==='sup'?'ناظر اهداف':s.kind==='ceo'?'مدیرعامل':s.kind==='support'?ROLES.support:'کارشناس')+'</td><td data-label="دسترسی">'+SVCS.map(k=>{const p=(s.perm||{})[k];return p?'<span class="lvl '+(p==='expert'?'exp':p==='manager'?'mgr':'obs')+'">'+SV[k].t+'، '+({expert:'کارشناس',manager:'مدیر',observer:'ناظر'}[p]||esc(p))+'</span> ':''}).join('')+(s.desk===1?'<span class="lvl exp">میز تیکت</span> ':'')+(s.subs===1?'<span class="lvl exp">ثبت شرکت تابعه</span> ':'')+(s.disabled?(R4?' <button class="gh sm" data-a="staffreturn" data-u="'+esc(s.id)+'">فعال کردن</button>':''):credentialButton(s,'staff')+(R4?
   ' <button class="gh sm" data-a="staffedit" data-u="'+esc(s.id)+'">ویرایش</button>'+
   ' <button class="gh sm bad" data-a="staffremove" data-u="'+esc(s.id)+'">غیرفعال کردن</button>':''))+'</td></tr>').join('')+'</table></div>';
  const selected=R4&&DB.staff.find(s=>!s.disabled&&s.id===S.staffEdit);
  if(selected)h+=staffEditor(selected);
  h+='<div class="card"><h3>حساب جدید کارکنان</h3><div class="g"><div class="fld"><label>نام</label><input id="sfname"></div><div class="fld"><label>نام کاربری</label><input id="sfuser" dir="ltr"></div><div class="fld"><label>رمز</label><input id="sfpw" dir="ltr" type="password" autocomplete="new-password"></div><div class="fld"><label>نوع</label><select id="sfkind"><option value="unit">کارشناس واحد</option><option value="ceo">مدیرعامل (مشاهده همه)</option><option value="sup">ناظر اهداف (فقط مشاهده)</option><option value="support">'+ROLES.support+'</option></select></div></div><div class="g">'+SVCS.map(k=>'<div class="fld"><label>'+SV[k].t+'</label><select data-svc="'+k+'"><option value="">ندارد</option><option value="expert">کارشناس (ویرایش)</option><option value="manager">مدیر (مشاهده)</option><option value="observer">ناظر</option></select></div>').join('')+'</div>'+deskSwitch('sfdesk',false)+subsSwitch('sfsubs',false)+'<div class="bar"><button class="cta" data-a="staffadd">ساخت حساب</button></div></div>'}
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
function V_flow(){return '<section class="flow"><div class="ch"><h1>راهنمای استفاده و فرایندها</h1></div>'+wrapFlowDoc(FLOWDOC)+'</section>'}

let CAL=null;
function openCal(inp){CAL={inp};pkOpenDate(inp)}
function paintCal(){if(PK.kind==='date')pkPaintDate()}
function closeCal(){if(PK.el)pkClose(true);CAL=null}

function prog(box){paintWordCounts(box);const st=formState(box),p=st.n?Math.round(st.ok/st.n*100):100,e=box.querySelector('.fp');if(e){e.querySelector('i').style.width=p+'%';e.querySelector('small').textContent=st.n?(st.ok===st.n?'همه موارد لازم پر شد':fa(st.ok)+' از '+fa(st.n)+' مورد لازم')+(keepsDraft()?'، ذخیره خودکار':''):keepsDraft()?'ذخیره خودکار':''}skyForm(box,st)}
let _t;document.addEventListener('input',()=>{clearTimeout(_t);_t=setTimeout(autosave,400)});
document.addEventListener('change',()=>{clearTimeout(_t);_t=setTimeout(autosave,50)});
document.addEventListener('change',e=>{if(e.target.matches?.('[data-sndpref]')&&e.target.checked!==SND.on)return soundToggle();if(e.target.matches?.('[data-rankpref]')){const u=U();if(!u)return;u.rankHide=e.target.checked?0:1;save();return toast(u.rankHide?'نام شرکت در رتبه‌بندی پنهان شد':'نام شرکت در رتبه‌بندی نمایش داده می‌شود')}
 if(!e.target.matches?.('[data-smspref]'))return;const u=U();if(!u)return;u.smsOff=e.target.checked?0:1;save();toast(u.smsOff?'پیامک مراحل پرونده خاموش شد':'پیامک مراحل پرونده روشن شد')});
function clearChangedError(e){const d=e.target&&e.target.closest&&e.target.closest('.fld.bad');if(!d)return;d.classList.remove('bad');const er=d.querySelector('.er');if(er)er.textContent=''}
document.addEventListener('input',clearChangedError);
document.addEventListener('change',clearChangedError);
function keepsDraft(){return ['case','prof','s2gate'].includes(S.v)}
function autosave(){$$('.frm').forEach(prog);refreshCommitment();const u=U();
 if(S.v==='case'){const c=DB.cases.find(x=>x.id===S.c),b=$('.act .frm');if(c&&b&&stepOf(c).a==='u'&&b.dataset.f!=='txHandoff'&&b.dataset.f!=='fb3'){c.dr=c.dr||{};if(c.cur==='c6'){c.proposalDrafts=c.proposalDrafts||{};c.proposalDrafts[b.dataset.f]=readF(b);c.proposalDraftMode=b.dataset.f}else {const draft=readF(b);if(b.dataset.f==='tx3')stripTaxForm(draft);c.dr[c.cur]=draft}if(c.cur==='c5'&&$('#call-workbook')?.dataset.bid)c.callWorkbook=$('#call-workbook').dataset.bid;save()}}
 else if(S.v==='prof'&&u&&u.fst!=='rej'&&$('.frm')){u.prof=u.prof||{};u.prof.dr=readF($('.frm'));save()}
 else if(S.v==='s2gate'&&u&&$('.frm')){u.s2dr={...readF($('.frm')),_d:1};save()}}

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
 rank:()=>go('rank'),
 rankper:e=>{S.rk=e.dataset.v;S.rall=0;rankKeep()},
 rankwho:e=>{S.rf=e.dataset.v;S.rall=0;rankKeep()},
 rankall:()=>{S.rall=1;rankKeep()},
 sms:()=>{if(ME==='admin')go('sms')},
 smssave:()=>{if(ME!=='admin')return;const cfg=smsCfg();$$('[data-sms]').forEach(el=>{const [g,k]=el.dataset.sms.split(':');if(g==='ev')cfg.events[k]=el.checked;else if(g==='to')cfg.to[k]=el.checked;else if(g==='period')cfg.period=el.value});save();toast('تنظیمات پیامک ذخیره شد');render()},
 smsscorenow:()=>{if(ME!=='admin')return;const n=logPeriodicScores(new Date(),true);toast(n?fa(n)+' پیامک امتیاز ثبت شد':'شرکت تابعه‌ای برای ارسال نیست');render()},
 requests:()=>{if(ME)go('requests')},
 account:()=>{if(ME)go('account')},
 points:()=>{if(U())go('points')},
 accountedit:()=>{if(account())go('accountedit')},
 mobile:()=>go('mobile'),
 mobilesend:()=>{const num=en($('#mob-new')?.value||'').trim(),u=U();if(!/^09\d{9}$/.test(num))return toast('شماره همراه ۱۱ رقمی با ۰۹');if(num===en(mobileOf(u)||'')&&mobileVerified(u))return toast('این شماره همین حالا ثبت است');const code=String(10000+Math.floor(Math.random()*89999));go('mobile',{num,code,demoCodes:[code]})},
 mobilesave:()=>{const u=U();if(!u||en($('#mob-code')?.value||'').trim()!==S.code)return toast('کد تأیید درست نیست');u.reg=u.reg||{};u.reg[u.role==='fac'?'mob':'mob2']=S.num;u.vmob=S.num;for(const k of u.role==='fac'?['mob']:['mob2','liaison_mob'])repoSet(u,k,S.num,'تنظیمات حساب');save();go('account');toast('شماره همراه تأیید و ذخیره شد')},
 rmgo:e=>A[e.dataset.to]?.(e),
 avdel:e=>{const box=e.closest('[data-avp]');if(box)avApply(box,'')},
 secgo:e=>{const f=document.getElementById('sec-regs2-'+e.dataset.i);if(f)f.scrollIntoView({behavior:R4_REDUCED?'auto':'smooth',block:'start'})},
 skytop:()=>{const t=document.querySelector('.sky[data-sky]:not([hidden])')||$('.frm');if(t)t.scrollIntoView({behavior:R4_REDUCED?'auto':'smooth',block:'start'})},
 rmtoggle:e=>{const n=e.closest('.rm'),on=n.classList.toggle('open');e.setAttribute('aria-expanded',on);e.textContent=on?'بستن گام‌ها':'دیدن همه گام‌ها'},
 accountsave:()=>{
  const u=account();
  if(!u)return;
  const values=Object.fromEntries($$('[data-edit]').map(el=>[el.dataset.edit,el.value.trim()]));
  const name=values.name || values.co_name;
  if(!name)return toast('نام لازم است');
  const act=U()?.role==='sub'?check($('.frm[data-f=regact]')):{};if(!act)return;
  for(const [key,value] of Object.entries(values)){
   if(/mob$/.test(key)&&value&&!/^09\d{9}$/.test(en(value)))return toast('شماره همراه ۱۱ رقمی با ۰۹');
   if(/mail$/.test(key)&&value&&!/^\S+@\S+\.\S+$/.test(value))return toast('ایمیل معتبر نیست');
  }
  u.name=name;
  if (U()) {
   u.reg ||= {};
   u.reg.name=name;
   repoSet(u,'name',name,'ویرایش حساب');
   Object.assign(u.reg,act);remember(u,act,'ویرایش حساب',false);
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
  if(pwProblem(password)||password!==$('#pw-confirm').value)return toast(password!==$('#pw-confirm').value?'رمز جدید و تکرار آن باید یکسان باشند':PW_RULE);
  setPassword(u,password);save();go('account');toast('رمز تغییر کرد');
 },
 credentials:e=>{if(ME==='admin')go('credentials',{kind:e.dataset.kind,u:e.dataset.u})},
 credentialreset:()=>{
  if(ME!=='admin')return;
  const u=credentialAccount(), password=$('#reset-password')?.value;
  if(!u||!password||pwProblem(password))return toast(PW_RULE);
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

 roles:()=>{clearIntent();go('home');const box=$('#roles');if(box){box.scrollIntoView({block:'start',behavior:'instant'});box.querySelector('h2').focus({preventScroll:true})}},
 home:()=>{if(['login','reg','otp','sub'].includes(S.v))clearIntent();go('home')},login:()=>{clearIntent();go('login')},flow:()=>go('flow',{prev:S.v}),back:()=>{const s=ST();if(s&&s.kind==='sup')return go('sup');if(ME==='admin'||s)return go('admin');go(U()?'dash':'home')},
 svc:e=>{const k=e.dataset.s;if(!knownSvc(k)){clearIntent();return toast('مقصد خدمات نامعتبر است')}if(!U()){writeIntent(k);return go('login')}writeIntent(k);openIntended()},
 taxbranch:e=>{const u=U();if(!u)return;const t=u.taxPrep||{};if(t.handoff||t.commitmentStatus==='accepted'||t.commitmentStatus==='submitted')return toast('این مرحله قبلاً ثبت شده است');u.taxPrep={...t,branch:e.dataset.k==='has'?'has':'none'};save();render()},
 taxprofilego:()=>go('taxprofile'),
 taxseal:async e=>{
  const u=U(),box=$('.frm[data-f=txHandoff]'),v=box&&check(box);if(!u||!v)return;
  e.disabled=true;
  try{
   if(v.etebar_secret===v.etebar_pw)throw Error('distinct');
   const cipher=await sealAccount(u.id,v);
   u.taxPrep=u.taxPrep||{};u.taxPrep.branch='has';u.taxPrep.handoff=1;u.taxCipher=cipher;
   save();box.querySelectorAll('input').forEach(i=>{i.value=''});go(u.taxPrep.profileDone?'taxlist':'taxprofile');
  }catch{toast('ثبت امن انجام نشد. رمز ارسال باید جدا و حداقل ۱۲ نویسه باشد.')}
  finally{e.disabled=false}
 },
 taxcommit:()=>{
  const u=U(),box=$('.frm[data-f=tx7]'),v=box&&check(box);if(!u||!v)return;
  const file=Object.values(v).find(x=>typeof x==='string'&&blobOf(x));
  if(!file)return toast('فایل امضاشده را بارگذاری کنید');
  u.taxPrep=u.taxPrep||{};u.taxPrep.branch='none';u.taxPrep.commitmentFile=file;u.taxPrep.commitmentStatus='submitted';u.taxPrep.commitmentReason='';
  notify('admin','تعهدنامه اعتبار مالیاتی',u.name+' تعهدنامه را فرستاد.');save();toast('تعهدنامه برای بررسی نواکو ارسال شد');render();
 },
 taxprofile:()=>{
  const u=U(),v=check($('.frm[data-f=txprof]'));if(!u||!v)return;
  if(!taxRows(v.tx_people)||!taxRows(v.tx_goods)||!taxRows(v.tx_equip))return toast('هر سه بخش را با حداقل یک ردیف پر کنید');
  u.taxPrep=Object.assign(u.taxPrep||{},{personnel:v.tx_people,goods:v.tx_goods,equipment:v.tx_equip,profileDone:1});
  save();toast('پروفایل ذخیره شد');go(taxReady(u)?'taxlist':'taxonboard');
 },
 taxnew:()=>{const u=U();if(!taxReady(u))return go('taxonboard');const c=caseNew(u.id,'tax');go('case',{c:c.id})},
 taxalloc2:()=>{const c=currentCase(),box=$('.frm[data-f=txAlloc2]'),v=box&&check(box);if(!c||!v||!fbParticipant(c,ME)||!taxAllocOpen(c))return;c.taxAlloc2=v;save();toast('تخصیص دوم ثبت شد');render()},
 taxreconsider:()=>{const c=currentCase(),box=$('.frm[data-f=txReconsider]'),v=box&&check(box);if(!c||!v||!fbParticipant(c,ME)||c.taxReconsider||!taxEvalOpen(c))return;c.taxReconsider=v;save();toast('درخواست تجدید نظر ثبت شد');render()},
 taxdecide:async e=>{
  if(ME!=='admin'&&!canEdit('tax'))return;
  const u=DB.users.find(x=>x.id===e.dataset.u);if(!u||!u.taxPrep||u.taxPrep.commitmentStatus!=='submitted')return;
  const reason=e.dataset.k==='rejected'?(prompt('دلیل رد تعهدنامه')||'').trim():'';
  if(e.dataset.k==='rejected'&&!reason)return toast('دلیل رد را بنویسید');
  const status=e.dataset.k==='accepted'?'accepted':'rejected';
  if(R4){
   try{await r4Request('/tax/commitment',{method:'POST',body:{accountId:u.id,status,reason,version:u.version}});await r4Refresh();render()}
   catch(error){r4Error(error)}
   return;
  }
  u.taxPrep.commitmentStatus=status;u.taxPrep.commitmentReason=reason;
  notify(u.id,'تعهدنامه اعتبار مالیاتی',status==='accepted'?'تعهدنامه پذیرفته شد.':'تعهدنامه رد شد. '+reason);save();render();
 },
 taxreveal:async e=>{
  if(ME!=='admin')return;
  const u=DB.users.find(x=>x.id===e.dataset.u);if(!u)return;
  if(!R4&&!u.taxCipher)return toast('اطلاعات رمزگذاری‌شده در این نشست نیست');
  const secret=prompt('رمز ارسال را وارد کنید');if(!secret)return;
  try{
   let cipher=u.taxCipher;
   if(R4){cipher=(await r4Request('/tax/reveal',{method:'POST',body:{accountId:u.id}})).cipher}
   else {u.taxPrep.reveals=u.taxPrep.reveals||[];u.taxPrep.reveals.push({at:now(),by:ME});save()}
   const v=await openAccount(u.id,cipher,secret);
   if(R4)await r4Refresh();
   const target=$('#tax-reveal-'+u.id);
   if(target){target.textContent='نام کاربری: '+v.username+'، رمز عبور: '+v.password;setTimeout(()=>{target.textContent=''},20000)}
  }catch{toast('رمز ارسال درست نیست')}
 },
 adminlogin:()=>TEST_MODE?(()=>{const p=prompt('رمز کارشناس نواکو (نمایشی: admin)');if(p==='admin'){setMe('admin');go('admin')}else if(p!==null)toast('رمز اشتباه است')})():adminLoginRelease(),
 pick:e=>{clearIntent();const r=e.dataset.r;r==='sub'?go('sub'):go('reg',{role:r})},
 fill:e=>{if(!TEST_MODE)return;const r=e.closest('[data-c]')||e.closest('.act')||e.closest('.card')||e.closest('section');const f=r&&r.querySelector('.frm');if(f){sample(f);bindSelFull(f);refreshCommitment()}},
 regsend:()=>{const v=check($('.frm'));if(!v)return;if(!termsAccepted())return toast('قوانین و مقررات را مطالعه و بپذیرید');regKeep();if(DB.users.some(u=>u.user===v.user)||DB.experts.some(x=>x.user===v.user)||DB.staff.some(s=>s.user===v.user))return toast('این نام کاربری قبلاً ثبت شده');S.vals=v;S.termsChecked=true; const terms=termsReceipt();if(!TEST_MODE)OTP_CODES.o1=String(10000+Math.floor(Math.random()*90000));const otpSms=sendSms(null,'کد تأیید ثبت‌نام',TEST_MODE?'کد تأیید نسخه نمایشی':'کد تأیید ارسال شد',{mobile:S.role==='fac'?[v.mob]:[v.mob2].filter(Boolean)});save();go('otp',{role:S.role,vals:v,terms,otpSms:otpSms.id,cap:String(Math.floor(10000+Math.random()*89999)),subCode:S.subCode,lockKeys:S.lockKeys})},
 otpok:()=>{if(en($('#o1').value)!==(TEST_MODE?'1234':OTP_CODES.o1))return toast(TEST_MODE?'کد تأیید اشتباه است (نمایشی: ۱۲۳۴)':'کد تأیید اشتباه است');if(en($('#oc').value)!==String(S.cap))return toast('کپچا اشتباه است');
  const v=S.vals;if(!S.terms)return go('reg',{role:S.role,vals:v,subCode:S.subCode,lockKeys:S.lockKeys});if(DB.users.some(u=>u.user===v.user)||DB.experts.some(x=>x.user===v.user)||DB.staff.some(s=>s.user===v.user))return toast('این نام کاربری قبلاً ثبت شده');if(S.subCode&&DB.subs.find(s=>s.code===S.subCode)?.used)return toast('این کد یک‌بارمصرف قبلاً استفاده شده است');const u={id:id('u'),role:S.role,name:v.name,user:v.user,pw:v.pw,reg:v,vmob:S.role==='fac'?v.mob:v.mob2,pts:0,prof:{},repo:{},terms:S.terms};if(avDraft){u.av=avDraft;avDraft=''}for(const k of Object.keys(REGD))delete REGD[k];DB.users.push(u);remember(u,v,'ثبت‌نام',true);setMe(u.id);pts(u,20,'ثبت‌نام');
  if(S.subCode){const s=DB.subs.find(x=>x.code===S.subCode);if(s){s.used=1;s.uid=u.id;if(s.ceoMob||s.rdMob){u.fixed={...(s.ceoMob?{ceo_mob:s.ceoMob}:{}),...(s.rdMob?{rd_mob:s.rdMob}:{})};if(s.ceoMob){u.reg.ceo_mob=s.ceoMob;repoSet(u,'ceo_mob',s.ceoMob,'ثبت نواکو')}}if(s.fore||s.inv||s.kbp||s.tax)u.mand={fore:s.fore?1:0,inv:s.inv?1:0,kbp:s.kbp?1:0,tax:s.tax?1:0}}}const otpSms=DB.sms.find(m=>m.id===S.otpSms);if(otpSms){otpSms.uid=u.id;inboxFromSms(otpSms)}notify(u.id,'ثبت‌نام','حساب شما ساخته شد.',undefined,'account');save();go('dash')},
 sublogin:()=>{const s=DB.subs.find(x=>x.name===$('#sq').value.trim());if(!s)return toast(holdingNames().includes($('#sq').value.trim())?'برای این شرکت هنوز کد ورود صادر نشده؛ با کارشناس نواکو تماس بگیرید':'شرکت پیدا نشد؛ از فهرست انتخاب کنید');if(en($('#sc').value)!==s.code||en($('#sp').value)!==s.pw)return toast('کد یا رمز شرکت اشتباه است');if(s.used)return toast('این کد یک‌بارمصرف است و قبلاً استفاده شده. با همین کد و رمز خودتان وارد شوید.');go('reg',{...subStart(s.name,s.code,s.rdMob),subCode:s.code})},
 forgot:()=>go('forgot',{forgotSent:0,mockCode:''}),
 forgotsend:()=>{const user=$('#fu').value.trim();if(!user)return toast('نام کاربری را وارد کنید');const code=String(10000+Math.floor(Math.random()*90000));OTP_CODES.reset=code;go('forgot',{forgotUser:user,forgotSent:1,mockCode:code})},
 forgotok:()=>{const u=DB.users.find(x=>x.user===S.forgotUser)||DB.staff.find(x=>x.user===S.forgotUser)||DB.experts.find(x=>x.user===S.forgotUser);if(!u||en($('#fc').value)!==OTP_CODES.reset)return toast('کد تأیید اشتباه است');const password=$('#fp').value;if(pwProblem(password))return toast(PW_RULE);u.pw=password;save();go('login');toast('رمز تغییر کرد')},
 dologin:()=>{const a=$('#lu').value.trim(),b=$('#lp').value;const u=DB.users.find(x=>x.user===a&&x.pw===b);if(u){setMe(u.id);bindIntentAccount();return go('dash')}const x=DB.experts.find(y=>y.user===a&&y.pw===b);if(x){setMe(x.id);bindIntentAccount();return go(x.termsPending?'terms':'exp')}const s=DB.staff.find(y=>y.user===a&&y.pw===b);if(s){setMe('s:'+s.id);bindIntentAccount();return go(defaultRoute())}toast('نام کاربری یا رمز اشتباه است')},
 theme:()=>{try{localStorage.removeItem('nv-theme')}catch(e){}applyTheme();render()},out:()=>{clearIntent();sfx('logout',.4);routeStates.clear();routeSession=Math.random().toString(36).slice(2);setMe(null);go('home')},dash:()=>go('dash'),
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
   if(reg.mob!==u.vmob){
    const panel=$('#correctCodes'),binding=JSON.stringify([reg.mob]);
    if(panel.dataset.binding!==binding){
     const result=await r4Request('/otp',{method:'POST',body:{role:'fac',contacts:{mob:reg.mob,mail:reg.mail}}});
     panel.dataset.binding=binding;panel.dataset.challenge=result.challenge;
     panel.innerHTML=['کد پیامک','کپچا '+result.captcha.join(' + ')].map((label,i)=>'<label class="fld">'+label+' '+esc(result.codes?.[i]||'')+'<input inputmode="numeric" id="cor'+i+'"></label>').join('')+'<button class="gh" data-a="retryCorrection">ارسال مجدد</button>';
     return $('#cor0').focus();
    }
    Object.assign(body,{challenge:panel.dataset.challenge,codes:[en($('#cor0').value)],captcha:en($('#cor1').value)});
   }
   await r4Request('/faculty/correct',{method:'POST',body});
   await r4Refresh();go('wait');
  }catch(error){r4Error(error)}finally{e.disabled=false}
 },
 retryCorrection:()=>{delete $('#correctCodes').dataset.binding;$('.cta[data-a=correctFaculty]').click()},
 profsave:()=>{const u=U(),v=check($('.frm'));if(!v)return;u.prof=u.prof||{};u.prof.d=v;u.prof.done=1;u.prof.s1=1;u.prof.s2=1;remember(u,v,'پروفایل',false);if(u.role==='fac'){u.fst='wait';notify('admin','بررسی ثبت‌نام',u.name);pts(u,POINTS.info,'تکمیل پروفایل',true);save();confirmSave('درخواست شما برای بررسی نزد کارشناس نواکو است');return go('wait')}pts(u,POINTS.info,'تکمیل پروفایل',true);save();confirmSave('پروفایل شما به‌روز شد');go('dash')},
 callprof:()=>{const u=U(),v=check($('.frm'));if(!v)return;u.prof=u.prof||{};u.prof.d=Object.assign(u.prof.d||{},v);u.prof.done=1;u.prof.s2=1;remember(u,v,'پروفایل فراخوان',false);save();confirmSave('اکنون می‌توانید در فراخوان‌ها اعلام آمادگی کنید');go('calls',{selected:S.selected})},
 neednew:()=>A.start({dataset:{s:'need',new:'1'}}),
 start:e=>{const u=U(),k=e.dataset.s;if(!u||!ACCESS[u.role]?.includes(k))return toast('این خدمت برای حساب شما در دسترس نیست');if((u.role==='kb'||u.role==='nkb')&&(u.ast==='wait'||u.ast==='rej'))return toast(u.ast==='wait'?'ثبت درخواست پس از تأیید اطلاعات اولیه شرکت توسط نواکو امکان‌پذیر است':'اطلاعات اولیه شرکت تأیید نشده است. پس از اصلاح و ارسال دوباره می‌توانید درخواست ثبت کنید');if(k==='inv'&&!invGate(u).ok)return toast(invGate(u).text);if(k==='tax'){if(!taxBranchDone(u))return go('taxonboard');if(!(u.taxPrep&&u.taxPrep.profileDone))return go('taxprofile');return go(taxReady(u)?'taxlist':'taxonboard')}
 if(k==='fore'||(k==='need'&&!e.dataset.new)){
  const existing=DB.cases.find(c=>c.uid===u.id&&c.svc===k&&(k==='fore'||stepOf(c)?.k!=='end'));
  if(existing)return go('case',{c:existing.id});
 }
 if(k==='kbp'){
  const active=DB.cases.filter(c=>c.uid===u.id&&c.svc==='kbp'&&!['xok','xrej'].includes(c.cur)).sort((a,b)=>String(a.at||'').localeCompare(String(b.at||''))||String(a.id).localeCompare(String(b.id)));
  if(active.length)return go('case',{c:active[0].id});
 }const c=caseNew(u.id,k);go('case',{c:c.id})},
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
   if(fid==='tx3'){keepTaxHistory(c,c.d[s.id],v);stripTaxForm(v)}
   c.d[s.id]=v;
   if(s.id==='c5'&&$('#call-workbook')?.dataset.bid)c.callWorkbook=$('#call-workbook').dataset.bid;
   if(s.id!=='c6'&&fid!=='fb3')remember(actor,v,FORMS[fid]?.t||s.t,false);
   const big=['kbmain','tcq','pfac','pcom','inv','fo1','fo_epc','fo_prod','fo_inv','regs2','kbsup','tx3'].includes(fid);
   if(!R4&&!(c.ptsBy||[]).includes(actor.id)){(c.ptsBy=c.ptsBy||[]).push(actor.id);pts(actor,POINTS.submit,'ارسال درخواست '+SV[c.svc].t)}
   const file=firstFile(v);
   adv(c,s.auto?s.auto(v):null,actor.name,'فرم ارسال شد',{file:file||''});
   if(R4){
    const token={id:c.id,from:s.id,fid,values:structuredClone(v)};
    r4FormAttempt=token;
    const pendingSave=r4Saving;
    if(pendingSave)pendingSave.then(()=>{
     if(r4FormAttempt!==token)return;
     r4FormAttempt=null;
     confirmSave(nextHint(DB.cases.find(x=>x.id===token.id)||c,s));
    });
   }else confirmSave(nextHint(c,s));
   render();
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
 udec:e=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c),o=s.o[+e.dataset.i];const u=DB.users.find(x=>x.id===c.uid);if(!fbParticipant(c,ME)&&!guard(c.svc))return;adv(c,o[1],!fbParticipant(c,ME)?novacoName()+' (به‌جای کاربر)':U()?.name||'',o[0]);render()},
 foreType:()=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c);if(!c||c.svc!=='fore'||!['o_epc','o_prod','o_inv'].includes(c.cur)||c.d[c.cur]||ME!==c.uid)return;const box=$('.act .frm');if(box){c.dr=c.dr||{};c.dr[c.cur]=readF(box)}adv(c,'o0',U()?.name||'','تغییر نوع پرسشنامه');render()},
 foreFix:()=>{const c=currentCase();if(!c||c.svc!=='fore'||c.cur!=='xok'||!c.d?.o4||ME!==c.uid)return;go('support',{compose:1,kind2:'question',caseId:c.id})},
 uvid:()=>{const c=DB.cases.find(x=>x.id===S.c),u=DB.users.find(x=>x.id===c.uid);if(!fbParticipant(c,ME)&&!guard(c.svc))return;adv(c,null,!fbParticipant(c,ME)?novacoName()+' (به‌جای کاربر)':U()?.name||'','ویدیو دیده شد');render()},
 chatsend:()=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c);const t=$('#chatt').value.trim();const f=$('#chatf');const file=f&&f.dataset.bid?f.dataset.bid:(f&&f.dataset.fn)||'';if(!t&&!file)return toast('متن یا فایل لازم است');c.thread=c.thread||{};c.thread[s.id]=c.thread[s.id]||[];const by=(ME==='admin'||ST())?'n':'u';if(by==='n'?!guard(c.svc):!fbParticipant(c,ME))return;c.thread[s.id].push({by,t,at:now(),file:file||''});if(by==='n')caseApplicantIds(c).forEach(uid=>notify(uid,caseTitle(c),t||'پیوست جدید',c.id));else ['admin',...DB.staff.filter(x=>x.perm?.[c.svc]==='expert').map(x=>'s:'+x.id)].forEach(uid=>notify(uid,caseTitle(c),t||'پیوست جدید',c.id));save();render()},
 admin:()=>go('admin',{t:S.t}),atab:e=>e.dataset.t==='sms'?A.sms():e.dataset.t==='support'?A.support():go('admin',{t:e.dataset.t}),acase:e=>go('acase',{c:e.dataset.c,t:S.t,qsvc:S.qsvc}),expcase:e=>go('exp',{c:e.dataset.c}),
 mset:()=>{const c=DB.cases.find(x=>x.id===S.c),s=stepOf(c);if(!guard(c.svc))return;const d=$('#md').value.trim();const tm=readTR(document.querySelector('.act')||document);if(!d)return toast('تاریخ را از تقویم انتخاب کنید');if(!tm)return toast('بازه ساعت را کامل کنید');if(tm.slice(0,5)>=tm.slice(6))return toast('ساعت پایان باید بعد از ساعت آغاز باشد');const mode=$('#mmode')?.value==='online'?'online':'inperson';const pl=mode==='online'?($('#mlink')?.value.trim()||''):($('#mp')?.value.trim()||'');if(mode==='online'&&!meetUrl(pl))return toast('لینک جلسه آنلاین باید نشانی معتبر http یا https باشد');if(mode==='inperson'&&!pl)return toast('محل جلسه حضوری را وارد کنید');const note=$('#anote')?$('#anote').value.trim():'';c.meet[s.id]={d,tm,pl,note,mode};c.log.push({s:s.id,who:novacoName(),txt:'زمان جلسه: '+d+' '+tm+(note?' — '+note:''),at:now()});new Set([...caseApplicantIds(c),...(c.team||[])]).forEach(uid=>notify(uid,caseTitle(c),'زمان جلسه: '+d+'، '+tm,c.id,'meet'));save();toast('زمان و توضیح جلسه برای شرکت نمایش داده می‌شود');render()},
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
 newsub:()=>{if(!canAddSubs())return;
  const n=$('#snm').value.trim(),c=en($('#scd').value).trim()||String(Math.max(1000,...DB.subs.map(s=>+s.code||0))+1),p=en($('#spw').value)||Array.from({length:10},()=>'abcdefghjkmnpqrstuvwxyz23456789'[Math.random()*31|0]).join('');
  if(!n){$('#snm').focus();return toast('نام شرکت را بنویسید')}
  if(DB.subs.some(s=>s.name===n))return toast(ERR_SUB_NAME);
  if(DB.subs.some(s=>s.code===c)){showSubCodeConflict($('#scd'));return toast(subCodeExistsMessage)}
  const ceoMob=en($('#sceo').value).trim(),rdMob=en($('#srd').value).trim();if(![ceoMob,rdMob].every(x=>/^09\d{9}$/.test(x)))return toast(ERR_SUB_PHONES);
  DB.subs.push({name:n,code:c,ceoMob,rdMob,pw:p,uid:null,used:0,fore:!!$('#sfore')?.checked,inv:!!$('#sinv')?.checked,kbp:!!$('#skbp')?.checked,tax:!!$('#stax')?.checked});save();render();openSubCode({name:n,code:c,password:p})},
 subphones:e=>{const s=DB.subs.find(x=>e.dataset.u?x.uid===e.dataset.u:x.code===e.dataset.code);if(s)openSubPhones(s)},
 phoneticket:()=>{A.tknew({dataset:{k:'question'}});$('#tk-title').value='تغییر شماره همراه مدیرعامل یا مدیر تحقیق و توسعه';$('#tk-text').focus()},
 subpass:e=>{const s=DB.subs.find(x=>x.code===e.dataset.code);if(s)openSubPassword(s)},
 s2next:()=>{if(check($('.frm'),true))s2Page(true)},
 s2prev:()=>s2Page(false),
 s2save:()=>{const u=U(),v=check($('.frm'));if(!v)return;const rest=S.s2extra?formState($('.frm')):null,left=rest?rest.n-rest.ok:0;if(u.role==='sub'){for(const k of ['fin_y1','fin_y2']){if(!pdfOrZipFile(v[k])){const d=$('.fld[data-fk="'+k+'"]');if(d){d.classList.add('bad');const er=d.querySelector('.er');if(er)er.textContent='فایل باید PDF یا ZIP باشد'}return toast('فایل باید PDF یا ZIP باشد')}}if(v.eco_reg==='بله'&&v.eco_reg_file&&!/\.(pdf|png|jpe?g|webp)$/i.test((blobOf(v.eco_reg_file)||{}).n||''))return toast('فایل آیین‌نامه باید PDF یا تصویر باشد')}S.draft=v;u.s2d={...(u.s2d||{}),...v};delete u.s2d._d;if(taxRowsFilled(v.ind_places||[]))delete u.s2d.ind_place;u.s2dr={};u.s2=1;u.s2x=s2ExtraDone({s2d:u.s2d})?1:0;u.prof=u.prof||{};u.prof.s2=1;remember(u,u.s2d,'اطلاعات شرکت',false);pts(u,POINTS.info,'اطلاعات شرکت',true);if(u.s2x&&!(u.plog||[]).some(p=>p.why==='تکمیل اطلاعات تکمیلی'))pts(u,20,'تکمیل اطلاعات تکمیلی');if(u.role==='kb'||u.role==='nkb'){u.ast='wait';notify('admin','بررسی ثبت‌نام',u.name);save();confirmSave('درخواست شما برای بررسی نزد کارشناس نواکو است');return go('wait')}save();confirmSave(S.s2extra?(left?'ذخیره شد. '+fa(left)+' مورد لازم مانده است. ۲۰ امتیاز پس از تکمیل همه موارد ثبت می‌شود.':'اطلاعات تکمیلی کامل شد.'):'اکنون می‌توانید خدمات داشبورد را شروع کنید');go('dash')},
 s2extra:()=>go('s2gate',{s2extra:1,second:1,draft:U()?.s2d||{}}),
 userok:e=>{if(ME!=='admin')return;const u=DB.users.find(x=>x.id===e.dataset.u);if(!u)return;if(u.role==='fac')u.fst='ok';else u.ast='ok';notify(u.id,'نتیجه بررسی ثبت‌نام','حساب شما تأیید شد.',undefined,'account');save();toast('تأیید شد');render()},
 uask:e=>{if(ME!=='admin')return;const id=e.dataset.u,k=e.dataset.k,bar=e.closest('.apv-bar');if(!bar)return;const ok=k==='userok';bar.classList.add('ask');bar.innerHTML='<p class="q">'+(ok?'آیا از تأیید این کاربر مطمئن هستید؟':'آیا از رد این کاربر مطمئن هستید؟')+'</p>'+(ok?'':'<textarea class="rn" rows="2" placeholder="دلیل رد (اختیاری؛ برای کاربر ارسال می‌شود)"></textarea>')+'<div class="btns"><button class="'+(ok?'cta':'cta bad')+' sm" data-a="'+k+'" data-u="'+esc(id)+'">'+(ok?'بله، تأیید شود':'بله، رد شود')+'</button><button class="gh sm" data-a="uback" data-u="'+esc(id)+'">انصراف</button></div>'},
 uback:e=>{const bar=e.closest('.apv-bar');if(!bar)return;const id=e.dataset.u;bar.classList.remove('ask');bar.innerHTML='<button class="cta sm" data-a="uask" data-k="userok" data-u="'+esc(id)+'">تأیید</button><button class="gh sm bad" data-a="uask" data-k="userno" data-u="'+esc(id)+'">رد</button>'},
 userno:e=>{if(ME!=='admin')return;const u=DB.users.find(x=>x.id===e.dataset.u);if(!u)return;const note=(e.closest('.apv-bar')?.querySelector('.rn')?.value||'').trim();if(u.role==='fac'){u.fst='rej';u.fnote=note}else{u.ast='rej';u.anote=note}notify(u.id,'نتیجه بررسی ثبت‌نام','حساب شما تأیید نشد.'+(note?' '+note:''),undefined,'account');save();render()},
 dsheet:e=>go('dsheet',{u:e.dataset.u,t:S.t}),
 staffadd:()=>{if(ME!=='admin')return;const name=$('#sfname').value.trim(),user=$('#sfuser').value.trim(),pw=$('#sfpw').value.trim(),kind=$('#sfkind').value;if(!name||!user||!pw)return toast('نام، نام کاربری و رمز لازم است');if(pwProblem(pw))return toast(PW_RULE);if(DB.staff.some(s=>s.user===user)||DB.users.some(u=>u.user===user)||DB.experts.some(x=>x.user===user))return toast('نام کاربری تکراری است');const perm={};if(kind==='unit')$$('[data-svc]').forEach(s=>{if(s.value)perm[s.dataset.svc]=s.value});DB.staff.push({id:id('s'),name,user,pw,kind,perm});save();toast('حساب ساخته شد');render()},
 xready:e=>{const c=DB.cases.find(x=>x.id===e.dataset.c);c.ready=c.ready||{};c.ready[EX().id]=1;c.log.push({s:c.cur,who:EX().name,txt:'آمادگی برای جلسه اعلام شد',at:now()});save();render()},
  addrow:e=>{const table=e.closest('.fld').querySelector('table');addTableRow(table);bindSelFull(table);if(table.dataset.cards)table.rows[table.rows.length-1].querySelector('input')?.focus();autosave()},
  rmfile:e=>{const box=e.closest('td')||e.closest('.fld');const i=box&&box.querySelector('input[type=file]');if(!i)return;i.value='';i.dataset.fn='';i.dataset.bid='';const em=i.parentNode.querySelector('em');if(em)em.textContent=i.closest('td')?'انتخاب':'فایلی انتخاب نشده';box.querySelectorAll('a').forEach(x=>x.remove());e.remove();save();autosave()},
 taxaddcall:()=>{if(!(canEdit('tax')||ME==='admin'))return;const year=prompt('سال فراخوان');const name=prompt('نام فراخوان');if(!year||!name)return;DB.taxCalls=DB.taxCalls||[];DB.taxCalls.push({year:year.trim(),name:name.trim(),at:now()});save();toast('فراخوان ثبت شد');render()},
  rmrow:e=>{const table=e.closest('table');if(table.rows.length>2||table.dataset.cards){e.closest('tr').remove();[...table.rows].slice(1).forEach((row,n)=>{row.cells[0].textContent=(table.dataset.cards?table.dataset.cards+' ':'')+fa(n+1);row.querySelectorAll('[data-r]').forEach(input=>input.dataset.r=n)});autosave()}},
  callCsv:()=>exportCsv(formRows('tcq',readF($('.act .frm'))),'اطلاعات-پروژه.csv'), // TODO-CLIENT: original Vice-Presidency workbook.
  callInfo:()=>{const c=currentCase();if(c&&canSee('call'))exportCsv(formRows(callInfoForm(c),c.d.c5||{}),'اطلاعات-پروژه.csv')},
  proposalTemplate:async()=>downloadBlob('فرم پروپوزال.docx',await proposalWord()),
  caseProposal:async()=>{const c=currentCase();if(c&&canSee('call'))downloadBlob('پروپوزال.docx',await proposalWord(c.d.c6))},
  proposalMode:()=>{const c=currentCase();autosave();S.pm=proposalMode(c)?'upload':'form';c.proposalDraftMode=S.pm==='form'?'proposal':'prop';save();render()},
  printCommitment:()=>{const box=$('.act .frm');if(box)dlText('تعهدنامه.html','text/html;charset=utf-8',printDocument('تعهدنامه شرکت','<p>'+esc(commitmentText(box))+'</p>'))},
  skipMeet:()=>{const c=currentCase(),s=stepOf(c);if(s?.skip&&guard(c.svc)){adv(c,s.skip,novacoName(),'جلسه لازم نیست');render()}},
  rejMeet:()=>{const c=currentCase(),s=stepOf(c),why=($('#anote')?.value||'').trim();if(!s?.rej||!guard(c.svc))return;if(!why){$('#anote')?.focus();return toast('دلیل رد را در کادر یادداشت بنویسید')}adv(c,s.rej,novacoName(),why);render();toast('درخواست رد شد')},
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
let r4Identity=null, r4Stream=null, r4Queued=false, r4Saving=null, r4FormAttempt=null;
let r4Session=0;
const r4Message={
 ...numericMessages,
 ...affidavitDateMessages,
 code_exists:subCodeExistsMessage, sub_name_exists:ERR_SUB_NAME,
 invalid_request:'درخواست معتبر نیست. اطلاعات واردشده را بررسی کنید.',
 invalid_batch:'تعداد تغییرات در یک درخواست بیش از حد مجاز است.',
 unknown_step:'مرحلهٔ فعلی پرونده معتبر نیست. آخرین نسخه بارگیری شد.',
 decision_undo_unavailable:'پس از آن تصمیم، پرونده تغییر کرده یا تصمیم قابل بازگردانی نیست.',
 reason_required:'دلیل رد را وارد کنید.',
 undo_reason_required:'دلیل بازگردانی را وارد کنید.',
 reset_mobile_unavailable:'برای این حساب شمارهٔ همراه تأییدشده در دسترس نیست.',
 network_error:'ارتباط با سامانه برقرار نشد. اتصال را بررسی و دوباره تلاش کنید.',
 server_error:'سامانه نتوانست درخواست را پردازش کند. دوباره تلاش کنید. اگر خطا تکرار شد، زمان و نام صفحه را به پشتیبانی اعلام کنید.',
 invalid_login:'نام کاربری یا رمز اشتباه است', otp_invalid:'کد تأیید یا کپچا اشتباه است یا مهلت به پایان رسیده است',
 rate_limited:'تعداد تلاش زیاد است. کمی صبر کنید.', stale_record:'پرونده در جای دیگری تغییر کرده است. آخرین نسخه بارگیری شد.',
 setup_denied:'کد راه‌اندازی معتبر نیست', invalid_password:'رمز را بررسی کنید. رمز باید حداقل ۸ نویسه و حداکثر ۷۲ بایت باشد.',
 invalid_subsidiary:'کد یا رمز شرکت معتبر نیست', otp_delivery_failed:'ارسال کد انجام نشد. دوباره تلاش کنید.', otp_provider_unavailable:'ارسال کد تأیید هنوز فعال نیست',
 unsupported_file:'قالب فایل پشتیبانی نمی‌شود', username_taken:'این نام کاربری قبلاً ثبت شده',
 duplicate_foresight:'برای آینده‌پژوهی قبلاً درخواست ثبت شده است. هر شرکت فقط یک‌بار می‌تواند درخواست ثبت کند.', questionnaire_locked:'پس از ارسال پرسشنامه نمی‌توان نوع آن را تغییر داد.', duplicate_kbp:'برای دانش‌بنیان شدن یک پرونده فعال دارید. همان پرونده را ادامه دهید.', invalid_meeting:'زمان یا محل جلسه کامل نیست.', invalid_meeting_url:'لینک جلسه آنلاین باید نشانی معتبر http یا https باشد.', tax_onboarding_required:'پیش از پروژه جدید، حساب سامانه اعتبار و پروفایل شرکت باید کامل شود.', forbidden:'این اقدام در مرحله فعلی مجاز نیست. اگر اطلاعات اولیه شرکت هنوز تأیید نشده، پس از تأیید نواکو دوباره تلاش کنید.',
 unauthenticated:'نشست شما منقضی شده است. دوباره وارد شوید.',
 file_too_large:'حجم فایل بیش از حد مجاز است.',
 account_disabled:'این حساب غیرفعال شده است. برای فعال شدن با نواکو تماس بگیرید.', password_unchanged:'رمزی متفاوت با رمز دریافتی از نواکو انتخاب کنید.',
 account_shared:'این حساب در پرونده یا سفارش شرکت دیگری هم نقش دارد و حذف نمی‌شود. می‌توانید آن را غیرفعال کنید.', delete_not_confirmed:'نام واردشده با نام حساب یکی نیست.',
 step_back_unavailable:'این پرونده به آن مرحله برنمی‌گردد. صفحه را تازه کنید.', ticket_missing:'این تیکت دیگر در دسترس شما نیست.', message_required:'پیام را بنویسید یا فایلی پیوست کنید.', invalid_assignee:'این همکار را نمی‌توان مسئول تیکت کرد.', invalid_ticket:'عنوان و موضوع تیکت را کامل کنید.',
 upload_quota_exceeded:'سهمیه بارگذاری این حساب پر شده است.',
 file_required:'فایلی انتخاب نشده است.',
 avatar_invalid:'این تصویر ذخیره نشد. تصویر دیگری انتخاب کنید.', empty_form:'هنوز به هیچ سؤالی پاسخ نداده‌اید.', incomplete_table_row:'یکی از ردیف‌های جدول نیمه‌کاره است. همه ستون‌های لازم آن ردیف را پر کنید.', appeal_not_eligible:'درخواست تجدید نظر فقط پس از ثبت نتیجه «عدم تایید» و یک‌بار ممکن است.', invalid_mobile:'شماره همراه ۱۱ رقمی با ۰۹ وارد کنید', same_mobile:'این شماره همین حالا ثبت است', investment_locked:'سرمایه‌گذاری بعد از تکمیل و ارسال «اعتبار مالیاتی» و «مسیر دانش‌بنیان شدن» باز می‌شود.', identity_locked:'هویت شرکت از حساب کاربری خوانده می‌شود و قابل جایگزینی نیست.', form_required:'ارسال انجام نشد. پاسخ‌های این مرحله کامل نیست و پرونده در همان مرحله مانده است.', required_form_field:'فیلدهای الزامی را تکمیل کنید', invalid_option:'گزینه انتخاب‌شده در فهرست مجاز نیست',
 missing_answer:'یکی از پاسخ‌های الزامی اطلاعات شرکت خالی است.', missing_conditional_answer:'پاسخ وابسته به سؤال قبلی را کامل کنید.', missing_file:'یکی از فایل‌های الزامی بارگذاری نشده است.', financial_pdf_or_zip:'فایل باید PDF یا ZIP باشد',
 service_unavailable:'این خدمت برای حساب شما در دسترس نیست', approval_required:'ثبت درخواست پس از تأیید اطلاعات اولیه شرکت توسط نواکو امکان‌پذیر است', profile_required:'ابتدا اطلاعات شرکت را تکمیل کنید'
};
async function r4Request(route,{method='GET',body}={}){
 const multipart=body instanceof FormData;
 const headers=method==='GET'?{}:{'X-Novaco':'1',...(multipart||body===undefined?{}:{'Content-Type':'application/json'})};
 let response;
 busyStart();
 try {
  response=await fetch(R4+route,{method,headers,cache:'no-store',credentials:'same-origin',
   body:body===undefined?undefined:multipart?body:JSON.stringify(body)});
 } catch {throw Error('network_error')} finally {busyEnd()}
 const value=await response.json().catch(()=>null);
 if(!response.ok||!value)throw Object.assign(Error(value?.error||'server_error'),{status:response.status});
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
 for(const collection of ['cases','users','staff','experts','calls','plans','inbox','settings']){
  const old=new Map(r4Rows(base,collection).map(row=>[row.id,row]));
  for(const row of r4Rows(current,collection)){
   const before=old.get(row.id);
   if(!before&&['plans','inbox','users','staff','experts'].includes(collection))continue;
   const data=Object.fromEntries(Object.entries(row).filter(([key,value])=>!['version','id','av','faces','pts','plog','mand','vmob','ptsBy','won','handler'].includes(key)&&!['backTo','off','unread','fixed'].includes(key)&&!equalDB(before?.[key],value)));
   if(collection==='users'&&before&&before.id!==ME) {
    for(const key of Object.keys(data))if(!['ast','fst','anote','fnote'].includes(key))delete data[key];
   }
   if(collection==='experts'&&before?.id!==ME)continue;
   if(collection==='cases'&&before&&data.cur&&data.cur!==before.cur&&!Object.hasOwn(data,'d')&&row.d){
    const step=SV[row.svc]?.st.find(item=>item.id===before.cur);
    if(step&&step.k==='form'&&step.a==='u'&&step.f!=='txHandoff')data.d=row.d;
   }
   if(Object.keys(data).length)changes.push({collection,id:row.id,version:before?.version||0,data});
   old.delete(row.id);
  }
  if(collection==='plans')for(const [id,row] of old)changes.push({collection,id,version:row.version,data:{deleted:true}});
 }
 return changes;
}
function r4Install(state,options={}){
 const before=U()?.pts,level=before==null?0:lvl(before).i,who=ME;
 r4Merge(state,options);
 const u=U();
 if(before!=null&&u&&ME===who&&(u.pts||0)>before)cheerPoints(level,u.pts-before,(u.plog||[]).at(-1)?.why||'فعالیت شما');
}
function r4Merge(state,{replace=false,quiet=false,base,draft=false,silent=false}={}){
 state.seq=Math.max(DB.seq||100,state.seq||100);
 if(replace||quiet){
  DB=state;dbBase=structuredClone(state);dbRaw=JSON.stringify(state);
  return;
 }
 if(draft&&base){
  DB=mergeDB(base,DB,state);
  dbBase=structuredClone(state);dbRaw=JSON.stringify(state);
  return;
 }
 if(base)dbBase=base;
 // base is the snapshot this browser just saved. Do not toast that echo.
 syncPlatform({db:state,raw:JSON.stringify(state)},{silent:silent||!!base});
}
async function r4Refresh({silent=false}={}){
 if(r4Saving||r4Queued)return;
 const generation=r4Session;
 try{
  const {account:identity}=await r4Request('/me');
  const {state}=await r4Request('/state');
  if(generation!==r4Session||r4Saving||r4Queued)return;
  if(r4Identity && !identity){r4Stream?.close();r4Identity=null;setMe(null);r4Install(state,{replace:true});go('login');return}
  r4Install(state,{silent});
 }catch(error){if(error.message!=='network_error')r4Error(error)} // a dropped background refresh retries by itself; only a person's own action reports a lost connection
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
   const draft=records.every(({collection,id,data})=>{
    const keys=Object.keys(data);
    if(collection==='cases')return keys.every(key=>['dr','proposalDrafts','proposalDraftMode','callWorkbook'].includes(key));
    if(collection!=='users')return false;
    const {dr:oldDraft,...before}=dbBase.users.find(row=>row.id===id)?.prof||{};
    const {dr:newDraft,...after}=data.prof||{};
    return keys.every(key=>key==='s2dr'||key==='prof'&&newDraft&&equalDB(before,after));
   });
   try{
    const {state}=await r4Request('/records',{method:'PATCH',body:{records}});
    if(generation!==r4Session)return;
    r4Install(state,{base:snapshot,draft});
   }catch(error){
    if(generation!==r4Session)return;
    r4Error(error);
    if(error.status===409||error.status===403||error.status===400||error.status===415){
     const attempt=r4FormAttempt;
     r4FormAttempt=null;
     const companyDraft=S.draft||(S.v==='s2gate'&&$('.frm')?readF($('.frm')):null);
     const {state}=await r4Request('/state');
     if(generation!==r4Session)return;
     r4Queued=false;
     if(draft){r4Install(state,{silent:true});return}
     r4Install(state,{replace:true});
     if(attempt){
      const row=DB.cases.find(item=>item.id===attempt.id);
      if(row&&row.cur===attempt.from){
       const values=structuredClone(attempt.values);
       if(attempt.fid==='tx3')stripTaxForm(values);
       row.dr=row.dr||{};
       row.dr[row.cur]=values;
       S.v='case';S.c=row.id;
      }
     }
     if(companyDraft){S.v='s2gate';S.draft=companyDraft}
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
function r4LiveFileInput(t,key,fk){
 if(t&&t.isConnected)return t;
 if(fk){
  const box=document.querySelector('[data-fk="'+fk+'"]');
  const input=box&&box.querySelector('input[type=file]');
  if(input)return input;
 }
 if(key)return document.querySelector('input[type=file][data-k="'+key+'"]');
 if(t&&t.id)return document.getElementById(t.id);
 return null;
}
async function r4PickFile(t){
 const list=[...t.files],c=currentCase();
 const screen=S.v;
 const caseId=c?.id||(screen==='exp'?t.closest('[data-c]')?.dataset.c:undefined);
 const step=c?.cur;
 const key=t.dataset.k;
 const fk=t.closest('[data-fk]')?.dataset.fk;
 if(!list.length){t.dataset.fn='';t.dataset.bid='';return}
 const submit=[...t.closest('.act,.box,.card')?.querySelectorAll('button.cta')||[]].filter(b=>!b.disabled);
 submit.forEach(b=>b.disabled=true);
 try{
  const bids=await Promise.all(list.map(f=>r4Upload(f,caseId)));
  const live=currentCase();
  if(S.v!==screen||(caseId&&live&&live.id!==caseId))return;
  if(caseId&&step&&live&&live.cur!==step){toast(r4Message.forbidden);return}
  const input=r4LiveFileInput(t,key,fk);
  if(!input)return;
  if(input.multiple){
   const ul=input.closest('.fm')?.querySelector('.fm-list');
   if(!ul)return;
   const arr=JSON.parse(decodeURIComponent(ul.dataset.files||'')||'[]').concat(bids);
   ul.dataset.files=encodeURIComponent(JSON.stringify(arr));ul.innerHTML=multiFileItems(arr,false);input.value='';
  }else{
   input.dataset.fn=list[0].name;input.dataset.bid=bids[0];
   const label=input.parentNode.querySelector('em');if(label)label.textContent=list[0].name;
   ensureRmFile(input);
   if(input.id==='call-workbook'&&live?.cur==='c5')live.callWorkbook=bids[0];
  }
  autosave();
 }catch(error){r4Error(error)}finally{submit.forEach(b=>b.disabled=false)}
}
async function r4SessionStart(identity,{restore=false}={}){
 const generation=++r4Session;
 r4Stream?.close();
 const {state}=await r4Request('/state');
 if(generation!==r4Session)return;
 clearToasts();
 r4Identity=identity;
 setMe(identity?.id||null);
 try{identity?localStorage.setItem('np-in','1'):localStorage.removeItem('np-in')}catch(e){}
 r4Queued=false;
 r4Install(state,{replace:true});
 if(identity)bindIntentAccount();
 if(restore){
  const next=restoreRoute(history.state);
  // Public home uses static service definitions. Keep its active slideshow and focus.
  const keepHome=!identity&&S.v==='home'&&next.v==='home'&&document.querySelector('.r4-home');
  S=next;
  if(!keepHome)render();else homeRankFill();
  rememberRoute(true);
 }
 else go(identity?.forceChange?'password':defaultRoute());
 if(identity&&!identity.forceChange){
  r4Stream=new EventSource(R4+'/events');
  r4Stream.addEventListener('records',event=>{
   if(generation===r4Session)r4Refresh({silent:JSON.parse(event.data).every(item=>['draft','chats'].includes(item.collection)||item.collection==='accounts'&&Date.now()<avQuiet)});
  });
  r4Stream.onopen=()=>{if(generation===r4Session)r4Refresh()};
  r4Stream.onerror=()=>{if(generation===r4Session)r4Refresh()};
 }
}
async function r4Login(username,password,setupToken){
 let account;
 try{({account}=await r4Request('/login',{method:'POST',body:{username,password,setupToken}}))}
 catch(error){
  // A subsidiary that signs in for the first time with its company code goes straight on to registration.
  if(error.message!=='subsidiary_not_registered')throw error;
  const code=en(username),{name,ceoMob,rdMob}=await r4Request('/subs/verify',{method:'POST',body:{code,password}});
  r4Subsidiary={code,password,ceoMob,rdMob};toast('خوش آمدید. ثبت‌نام شرکت را کامل کنید.');
  return go('reg',subStart(name,code,rdMob));
 }
 const main=$('#app main');if(main)main.innerHTML=skeletonHTML(account.kind==='user'?'cards':'list');
 try{await r4SessionStart(account)}catch(error){render();throw error}
}
async function r4AdminLogin(){
 const setup=await r4Request('/setup');
 const setupToken=setup.initialized?undefined:prompt('کد راه‌اندازی را وارد کنید');
 if(!setup.initialized&&!setupToken)return;
 if(setup.initialized)return go('login',{staff:1});
 const password=prompt('رمز حساب ادمین را تعیین کنید');
 if(!password)return;
 if(pwProblem(password))return toast(PW_RULE);
 if(prompt('رمز را دوباره وارد کنید')!==password)return toast('دو رمز یکسان نیستند');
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
  readall:async()=>{
   if(r4Saving)await r4Saving;
   const {state}=await r4Request('/inbox/read-all',{method:'POST',body:{}});
   r4Install(state);
  },
  adminlogin:r4AdminLogin,
  dologin:()=>r4Login($('#lu').value,$('#lp').value),
  forgot:()=>go('forgot',{forgotSent:0,mockCode:''}),
  forgotsend:async()=>{
   const user=$('#fu').value.trim();
   if(!user)return toast('نام کاربری را وارد کنید');
   const result=await r4Request('/password/forgot',{method:'POST',body:{username:user}});
   go('forgot',{forgotUser:user,forgotSent:1,forgotDelivery:result.delivery,mockCode:result.mockCode||''});
  },
  forgotok:async()=>{
   const user=$('#fu').value.trim(),code=en($('#fc').value.trim());
   if(!user||!/^\d{5}$/.test(code))return toast('نام کاربری و کد پنج‌رقمی را وارد کنید');
   const password=$('#fp').value;
   if(pwProblem(password))return toast(PW_RULE);
   const {account}=await r4Request('/password/setup',{method:'POST',body:{username:user,code,password}});
   await r4SessionStart(account);toast('رمز تغییر کرد');
  },
  out:async()=>{
   clearIntent();
   if(r4Saving)await r4Saving;
   await r4Request('/logout',{method:'POST',body:{}});
   routeStates.clear();r4Subsidiary=null;
   await r4SessionStart(null);
  },
  sublogin:async()=>{
   const code=en($('#sc').value),password=en($('#sp').value);
   const {name,ceoMob,rdMob}=await r4Request('/subs/verify',{method:'POST',body:{code,password}});
   r4Subsidiary={code,password,ceoMob,rdMob};
   go('reg',subStart(name,code,rdMob));
  },
  regsend:async()=>{
   const values=check($('.frm'));
   if(!values)return;
   if(!termsAccepted())return toast('قوانین و مقررات را مطالعه و بپذیرید');
   if(S.role==='sub'&&values.pw===r4Subsidiary?.password)return toast(r4Message.password_unchanged);
   regKeep();
   await sendCodes(values);
  },
  resendCodes:()=>sendCodes(S.vals),
  editContacts:()=>go('reg',{role:S.role,vals:S.vals,lockKeys:S.lockKeys}),
  otpok:async()=>{
   const values=S.vals;
   const {pw,user,...profile}=values;
   const {account}=await r4Request('/register',{method:'POST',body:{username:user,password:pw,profile:{...profile,mob:en(profile.mob),mob2:profile.mob2&&en(profile.mob2)},
    role:S.role,codes:[en($('#o1').value)],captcha:en($('#oc').value),challenge:S.challenge,termsAccepted:true,
    subCode:S.role==='sub'?r4Subsidiary?.code:undefined,subPassword:S.role==='sub'?r4Subsidiary?.password:undefined}});
   r4Subsidiary=null;routeStates.clear();for(const k of Object.keys(REGD))delete REGD[k];
   const face=avDraft;avDraft='';
   await r4SessionStart(account);
   // The account exists now, so a picture that did not arrive only needs another try from the profile page.
   if(face)try{await avSave(face);render()}catch(error){toast('حساب ساخته شد، ولی تصویر ذخیره نشد. آن را از «حساب و تنظیمات» بگذارید.')}
  },
  mobilesend:async()=>{
   const num=en($('#mob-new')?.value||'').trim();
   if(!/^09\d{9}$/.test(num))return toast('شماره همراه ۱۱ رقمی با ۰۹');
   const {mockCode}=await r4Request('/account/mobile/code',{method:'POST',body:{mobile:num}});
   go('mobile',{num,demoCodes:mockCode?[mockCode]:[]});
  },
  mobilesave:async()=>{
   await r4Request('/account/mobile',{method:'POST',body:{mobile:S.num,code:en($('#mob-code')?.value||'').trim()}});
   await r4Refresh();go('account');toast('شماره همراه تأیید و ذخیره شد');
  },
  logoutothers:async()=>{
   const {closed}=await r4Request('/logout-others',{method:'POST',body:{}});
   toast(closed?'از '+fa(closed)+' دستگاه دیگر خارج شدید':'دستگاه دیگری وارد حساب شما نیست');
  },
  passwordsave:async()=>{
   const password=$('#pw-new').value;
   if(pwProblem(password))return toast(PW_RULE);
   if(password!==$('#pw-confirm').value)return toast('دو رمز یکسان نیستند');
   const {account}=await r4Request('/password/change',{method:'POST',body:{current:$('#pw-current').value,password}});
   await r4SessionStart(account);toast('رمز تغییر کرد');
  },
  credentialreset:async()=>{
   const account=credentialAccount();
   if(!account)return;
   const result=await r4Request('/password/reset',{method:'POST',body:{id:account.id}});
   go('credentials',{kind:S.kind,u:S.u,mockCode:result.mockCode||''});
   toast(result.mockCode?'کد تنظیم رمز به‌صورت نمایشی صادر شد':'کد تنظیم رمز ارسال شد');
  },
  newsub:async()=>{
   const code=$('#scd');
   const body={name:$('#snm').value.trim(),code:en(code.value).trim(),password:en($('#spw').value),
    fore:!!$('#sfore')?.checked,inv:!!$('#sinv')?.checked,kbp:!!$('#skbp')?.checked,tax:!!$('#stax')?.checked};
   if(!body.name){$('#snm').focus();return toast('نام شرکت را بنویسید')}
   const wrong=[$('#sceo'),$('#srd')].find(i=>!/^09\d{9}$/.test(en(i.value).trim()));
   if(wrong){wrong.focus();return toast(ERR_SUB_PHONES)}
   body.ceoMob=en($('#sceo').value).trim();body.rdMob=en($('#srd').value).trim();
   let made;
   try{made=await r4Request('/subs',{method:'POST',body})}
   catch(error){
    if(error.message==='code_exists'&&code.isConnected&&en(code.value)===body.code)showSubCodeConflict(code);
    throw error;
   }
   r4Install(made.state,{replace:true});render();openSubCode(made.created);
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
    role,perm,desk:role==='unit'&&!!$('#staff-edit-desk')?.checked,subs:role==='unit'&&!!$('#staff-edit-subs')?.checked,managerId:role==='unit'?$('#staff-edit-manager').value||null:null
   }});
   r4Install(state,{replace:true});go('admin',{t:'staff'});toast('تغییرات حساب ذخیره شد');
  },
  staffremove:async e=>{
   const staff=DB.staff.find(s=>s.id===e.dataset.u&&!s.disabled);
   if(!staff||!confirm('حساب '+staff.name+' غیرفعال شود؟ سوابق آن حفظ می‌شود.'))return;
   const {state}=await r4Request('/staff/'+encodeURIComponent(staff.id)+'/deactivate',{method:'POST',body:{version:staff.version}});
   r4Install(state,{replace:true});go('admin',{t:'staff'});toast('حساب کارکنان غیرفعال شد');
  },
  staffreturn:async e=>{
   const staff=DB.staff.find(s=>s.id===e.dataset.u&&s.disabled);
   if(!staff)return;
   const {state}=await r4Request('/staff/'+encodeURIComponent(staff.id)+'/activate',{method:'POST',body:{version:staff.version}});
   r4Install(state,{replace:true});render();toast('حساب '+staff.name+' فعال شد. دسترسی‌های قبلی را دارد.');
  },
  caseStaffAssign:()=>r4AssignCase($('#case-staff-assignee')?.value),
  caseStaffRelease:()=>r4AssignCase(null),
  staffadd:async()=>{
   const role=$('#sfkind').value;
   const perm=Object.fromEntries($$('[data-svc]').filter(x=>x.value).map(x=>[x.dataset.svc,x.value]));
   if(pwProblem($('#sfpw').value))return toast(PW_RULE);
   const {state}=await r4Request('/accounts',{method:'POST',body:{id:id('s'),kind:role==='support'?'support':'staff',role,
    name:$('#sfname').value.trim(),username:$('#sfuser').value.trim(),password:$('#sfpw').value,perm,desk:role==='unit'&&!!$('#sfdesk')?.checked,subs:role==='unit'&&!!$('#sfsubs')?.checked}});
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
 catch(error){render();r4Error(error)}
}
// Leaving while a save is still on its way asks first.
if(R4)addEventListener('beforeunload',e=>{if(r4Saving||r4Queued)e.preventDefault()});
function rankKeep(){const y=scrollY;render();scrollTo({top:y,left:0,behavior:'instant'})}

Object.assign(A,TK_ACTIONS);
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
  if(b.dataset.held)return;
  if(REVIEW[b.dataset.a]&&!b.dataset.seen){
   const box=reviewBox(b,b.dataset.a);
   if(box){
    const v=check(box);if(!v||b.dataset.a==='regsend'&&!termsAccepted()){if(v)toast('قوانین و مقررات را مطالعه و بپذیرید');return}
    const label=b.textContent;
    reviewForm(box,v,REVIEW[b.dataset.a][1]).then(ok=>{if(!ok)return;
     // The page may have been refreshed while the summary was open: use the same button as it is now.
     const now=b.isConnected?b:$$('[data-a="'+b.dataset.a+'"]').find(x=>x.textContent===label);
     if(now){now.dataset.seen=1;now.click();delete now.dataset.seen}});
    return;
   }
  }
  const ret=f(b);
  holdButton(b,ret&&typeof ret.then==='function'?ret:R4&&r4Saving&&b.matches('.cta')?r4Saving:null)}});

function bindSelFull(root){(root||document).querySelectorAll('select[data-k]').forEach(s=>{
  let sm=s.parentNode.querySelector('.sel-full');if(!sm){sm=document.createElement('small');sm.className='sel-full';s.insertAdjacentElement('afterend',sm)}
  const upd=()=>{sm.textContent=s.value||''};upd();
  if(!s.dataset.selBound){s.dataset.selBound=1;s.addEventListener('change',upd)}
})}
function bindSecNav(box){const nav=box&&box.querySelector('.sec-nav');if(!nav||nav.dataset.bound)return;nav.dataset.bound=1;
 const fid=box.dataset.f,links=[...nav.querySelectorAll('a[data-sec]')],lab=nav.querySelector('.sec-lab');
 const secs=links.map(a=>box.querySelector('#sec-'+fid+'-'+a.dataset.sec));
 const upd=()=>{let cur=Math.max(0,secs.findIndex(el=>el?.getClientRects().length));secs.forEach((el,n)=>{if(el?.getClientRects().length){const t=el.getBoundingClientRect().top;if(t<140)cur=n}});links.forEach((a,n)=>a.classList.toggle('on',n===cur));const paged=!!box.closest('.s2pages'),shown=secs.map((el,n)=>!paged||el?.getClientRects().length?n:-1).filter(n=>n>=0);if(lab)lab.textContent='بخش '+fa(Math.max(0,shown.indexOf(cur))+1)+' از '+fa(shown.length||secs.length)};
 nav.addEventListener('click',e=>{const a=e.target.closest('a[href^="#sec-"]');if(!a)return;e.preventDefault();const t=document.getElementById(a.getAttribute('href').slice(1));if(t)t.scrollIntoView({behavior:'smooth',block:'start'})});
 document.addEventListener('scroll',upd,{passive:true});upd()}
const platformViews = {
 support:V_support, inbox:V_inbox, requests:V_requests, rank:V_rank, sms:V_sms, terms:V_terms,
 account:V_account, mobile:V_mobile, accountedit:V_accountedit, password:V_password, credentials:V_credentials
};
const sharedViews = ['inbox','support','requests','account','mobile','accountedit','password','rank','points'];
function render(){
 if(R4&&r4Identity?.forceChange){$('#app').innerHTML='<main>'+V_password()+'<button class="gh" data-a="out">خروج</button></main>';return}
 const u=U(), st=ST(), expert=EX();
 if (ME && ME!=='admin' && !u && !st && !expert) setMe(null);
 const shared = !!ME && sharedViews.includes(S.v) &&
  (!isSupport() || ['support','inbox','account','accountedit','password','rank'].includes(S.v));
 if (expert?.termsPending && S.v!=='terms') S={v:'terms'};
 else if (!ME && !['home','login','sub','reg','otp','flow','support','forgot','rank'].includes(S.v)) S={v:'home'};
 else if (isSupport() && !shared) S={v:'support'};
 else if (ME==='admin' && !shared && !['admin','acase','flow','dsheet','credentials','sms'].includes(S.v)) S={v:'admin'};
 else if (st?.kind==='sup' && !shared && !['flow','sup','acase'].includes(S.v)) S={v:'sup'};
 else if (st && !isSupport() && st.kind!=='sup' && !shared && !['admin','acase','flow','dsheet'].includes(S.v)) S={v:'admin'};
 else if (expert && !shared && !['flow','exp','terms'].includes(S.v)) S={v:'exp'};
 else if(u && !shared){
  if (!['dash','home','case','calls','plist','myshop','pdp','order','orders','pedit','prof','flow','s2gate','wait','taxonboard','taxprofile','taxlist'].includes(S.v)) S={v:'dash'};
  if(S.v!=='flow'){
   if(u.role==='fac'&&(u.fst==='wait'||u.fst==='rej')&&!(u.fst==='rej'&&S.v==='prof')&&!(u.fst==='wait'&&S.v==='calls')) S={v:'wait'};
   else if((u.role==='kb'||u.role==='nkb')&&(u.ast==='wait'||u.ast==='rej')) S={v:'wait'};
   else if(u.role!=='fac'&&!u.s2&&!(u.role==='sub'&&S.v==='case'&&currentCase()?.svc==='inv'&&invGate().ok)) S=S.v==='s2gate'?S:{v:'s2gate'};
   else if(S.v==='wait'||(S.v==='s2gate'&&!S.s2extra)) S={v:'dash'};
  }
 }
 if (S.v==='accountedit'||S.v==='password') if (!account()) S={v:'account'};
 if (S.v==='terms'&&!expert?.termsPending) S={v:defaultRoute()};
 if (S.v==='otp'&&!S.vals) S={v:'home'};
 const stepSig=currentStepSignature();
 const stepChanged=stepSig!==renderStepSig;
 renderStepSig=stepSig;
 settleIntent();
 const v={home:V_home,sub:V_sub,reg:V_reg,otp:V_otp,login:V_login,forgot:V_forgot,dash:V_dash,points:V_points,calls:V_calls,plist:V_plist,myshop:V_myshop,pdp:V_pdp,order:V_order,orders:V_orders,pedit:V_pedit,prof:V_prof,case:()=>V_case(false),admin:V_admin,acase:()=>V_case(true),exp:V_exp,flow:V_flow,s2gate:V_s2gate,wait:V_wait,dsheet:V_dsheet,sup:V_sup,taxonboard:V_taxonboard,taxprofile:V_taxprofile,taxlist:V_taxlist,...platformViews}[S.v]||V_home;
 // G11 (R4): one floating «بازگشت» glued to the screen edge, always in reach on every inner page; none on a role's
 // own home screen. It lives outside #app (see edgeUpdate in r4ui.js) so it can slide in and out smoothly.
 $('#app').innerHTML=header()+'<main>'+v()+'</main>';
 $$('.frm').forEach(b=>{bindCities(b);showIf(b);prog(b);bindSelFull(b);bindSecNav(b)});
 if($('#subq'))filterSubs();
 filterFound();
 refreshCommitment();
 r4After();
 if(stepChanged&&['case','acase','exp'].includes(S.v))scrollTo({top:0,left:0,behavior:'instant'});
 queueIntent();
 taxAssetRefresh();
}
async function taxAssetRefresh(){
 if(!R4||!document.querySelector('[data-asset]'))return;
 try{
  const {items}=await r4Request('/tax/assets');
  for(const item of items||[]){
   const slot=document.querySelector('[data-asset="'+item.name+'"]');
   if(!slot||item.status!=='present')continue;
   const title=slot.dataset.label||(slot.querySelector('b')||{}).textContent||item.name;
   slot.dataset.label=title;
   slot.classList.remove('pending');
    const url=esc(R4+'/tax/assets/'+encodeURIComponent(item.name));
    slot.innerHTML=slot.hasAttribute('data-download-only')?'<a href="'+url+'">'+esc(title)+'</a>':'<b>'+esc(title)+'</b> <a href="'+url+'">دانلود</a>';
  }
 }catch(error){}
}
S=restoreRoute(history.state);
// A returning visitor with an open session waits on the outline of the page, not on the public home page.
let waiting=false;try{waiting=!!R4&&localStorage.getItem('np-in')==='1'}catch(e){}
if(waiting)$('#app').innerHTML='<main>'+skeletonHTML('cards')+'</main>';else render();
if(R4)r4Boot();else rememberRoute(true);
