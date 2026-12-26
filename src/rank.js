/* ---------- Ranking: a season of the Jalali year, open to everyone ----------
   Data comes from rankBoard() in flows.js: names and points only. */
const RANK_WHO={all:'همه<i> شرکت‌ها</i>',sub:'تابعه اهداف',kb:'دانش‌بنیان<i> و فناور</i>'};
const rankName=x=>x.n||'شرکت بدون نام';
const STAR5=n=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c1.2 7.2 4.8 10.8 12 12-7.2 1.2-10.8 4.8-12 12-1.2-7.2-4.8-10.8-12-12C7.2 10.8 10.8 7.2 12 0Z"/></svg><b>'+fa(n)+'</b>';
function rankPeriod(rows){return S.rk||(rows.some(x=>x.s)?'s':'a')}
function rankRows(period,who){const rows=board().rows;return ranked(who&&who!=='all'?rows.filter(x=>who==='sub'?x.r==='sub':x.r!=='sub'):rows,period||rankPeriod(rows))}
function seasonLabel(){const s=board().season;return s?s.name+' '+fa(s.year):''}
function rankMove(x){return !x.move?'':'<span class="rk-mv '+(x.move>0?'up':'down')+'">'+fa(Math.abs(x.move))+' پله '+(x.move>0?'بالاتر':'پایین‌تر')+'</span>'}
// A long name breaks between words; inside a word only at a half-space.
const podName=n=>n.split(' ').map(w=>'<span>'+esc(w).replace(/\u200c/g,'\u200c<wbr>')+'</span>').join(' ');
function podium(rows){
 const top=rows.filter(x=>x.place&&x.place<=3).slice(0,3);if(!top.length)return '';
 const tied=rows.filter(x=>x.place===top.at(-1).place).length-top.filter(x=>x.place===top.at(-1).place).length;
 // Listed in rank order for readers and phones; on wide screens CSS puts the first one in the middle.
 return '<ol class="rk-pod n'+top.length+'">'+top.map((x,i)=>'<li class="p'+x.place+' i'+i+(x.me?' me':'')+'"><span class="rk-star">'+STAR5(x.place)+'</span><strong>'+podName(rankName(x))+(x.me?' <em>شما</em>':'')+'</strong><small>'+lvl(x.a).n+(tied&&i===top.length-1?'، همراه '+fa(tied)+' شرکت دیگر':'')+'</small><b class="rk-pt">'+fa(x.score)+' امتیاز</b></li>').join('')+'</ol>';
}
function rankRow(x,max){
 return '<li class="rk-r'+(x.me?' me':'')+'"><span class="rk-n">'+(x.place?fa(x.place):'')+'</span><span class="rk-t"><strong>'+esc(rankName(x))+(x.me?' <em>شما</em>':'')+(x.h?' <em class="off">نام پنهان</em>':'')+'</strong><small>'+lvl(x.a).n+(x.d?'، '+fa(x.d)+' مسیر کامل‌شده':'')+'</small></span>'+rankMove(x)+
  '<span class="rk-s"><b>'+fa(x.score)+' امتیاز</b><i aria-hidden="true"><i style="inline-size:'+(max?Math.max(2,Math.round(x.score/max*100)):0)+'%"></i></i></span></li>';
}
function rankGap(rows){ // what the viewer needs for the next place
 const me=rows.find(x=>x.me);if(!me)return '';
 if(!me.place)return 'هنوز در این بازه امتیازی ندارید. با ارسال یک فرم وارد جدول می‌شوید.';
 const above=rows.filter(x=>x.score>me.score).at(-1);
 return above?fa(above.score-me.score+1)+' امتیاز تا بالاتر از '+(above.n?'«'+esc(above.n)+'»':'رتبه '+fa(above.place)):'در صدر جدول هستید.';
}
/* What points bring. The investment rules live in invShort() and invQueueOrder(). */
function pointPerks(u){
 const inv=!u||ACCESS[u.role]?.includes('inv');
 return '<div class="card rk-perk"><h3>امتیاز بیشتر چه مزیتی دارد؟</h3><dl>'+(!inv?'':'<div><dt>باز شدن سرمایه‌گذاری</dt><dd>درخواست سرمایه‌گذاری با '+fa(INV_POINTS)+' امتیاز، یعنی سطح «ستاره درخشان»، برای شرکت‌های تابعه باز می‌شود.</dd></div>'+
  '<div><dt>شانس بیشتر در سرمایه‌گذاری</dt><dd>بین درخواست‌ها، شرکتی که امتیاز بیشتری دارد زودتر بررسی می‌شود و احتمال پذیرش آن بیشتر است.</dd></div>')+
  '<div><dt>معرفی در صفحه اصلی</dt><dd>سه شرکت اول جدول، در صفحه اصلی پلتفرم معرفی می‌شوند.</dd></div></dl>'+(!inv?'':'<p class="note">ملاک، امتیاز کل شرکت است، نه امتیاز فصل. امتیاز به‌تنهایی پذیرش را قطعی نمی‌کند و خود طرح هم ارزیابی می‌شود.</p>')+'</div>';
}
/* Investment requests in the staff queue: Novaco's turn first, then more points, then the longer wait.
   Other services keep their own places in the list. */
function invQueueOrder(list){
 const pts=c=>DB.users.find(u=>u.id===c.uid)?.pts||0,ours=c=>stepOf(c)?.a==='n',since=c=>Date.parse(c.log?.at(-1)?.at||c.at)||0;
 const inv=list.filter(c=>c.svc==='inv').sort((a,b)=>ours(b)-ours(a)||pts(b)-pts(a)||since(a)-since(b)),turn=new Map(inv.filter(ours).map((c,i)=>[c.id,i+1]));let i=0;
 return {list:list.map(c=>c.svc==='inv'?inv[i++]:c),turn,pts};
}
function V_rank(){
 const b=board(),period=rankPeriod(b.rows),who=S.rf||'all',rows=rankRows(period,who),scored=rows.filter(x=>x.place),me=rows.find(x=>x.me),max=scored[0]?.score||0,rest=scored.slice(3),full=!!S.rall,shown=full?rest:rest.slice(0,20),podiumMe=me&&scored.indexOf(me)>-1&&scored.indexOf(me)<3;
 const tab=(on,a,v,t)=>'<button type="button" class="'+(on?'on':'')+'" aria-pressed="'+on+'" data-a="'+a+'" data-v="'+v+'">'+t+'</button>';
 return '<section class="dash rk"><div class="rk-hero my-sky sky"><canvas data-stars aria-hidden="true"></canvas><div class="rk-h"><div><h2>رتبه‌بندی نواکو</h2><p>'+(period==='s'&&b.season?'فصل '+seasonLabel()+'، '+fa(b.season.left)+' روز تا پایان':'امتیاز از روز اول عضویت')+'</p></div></div>'+
  '<div class="rk-ctl"><div class="rk-tabs" role="group" aria-label="بازه">'+tab(period==='s','rankper','s','این فصل')+tab(period==='a','rankper','a','از ابتدا')+'</div>'+
  '<div class="rk-tabs" role="group" aria-label="گروه شرکت‌ها">'+Object.entries(RANK_WHO).map(([k,t])=>tab(who===k,'rankwho',k,t)).join('')+'</div></div>'+
  (podium(rows)||'<p class="rk-empty">هنوز کسی در این بازه امتیاز نگرفته است. اولین فرم ارسال‌شده، صدر جدول را می‌گیرد.</p>')+'</div>'+
  (me?'<div class="rk-me"><span class="rk-star">'+STAR5(me.place||'؟')+'</span><div><b>'+(me.place?'رتبه شما '+fa(me.place)+' از '+fa(scored.length):'جایگاه شما هنوز خالی است')+'</b><p>'+rankGap(rows)+'</p></div>'+rankMove(me)+'<button class="gh" data-a="points">امتیازهای من</button></div>':'')+
  (rest.length?'<div class="rk-bar"><h3>رتبه‌های بعدی</h3><span>'+fa(scored.length)+' شرکت دارای امتیاز</span></div>':'')+
  (shown.length?'<ol class="rk-l platform-list">'+shown.map(x=>rankRow(x,max)).join('')+(!full&&me?.place&&!podiumMe&&!shown.some(x=>x.me)?'<li class="rk-gap" aria-hidden="true"></li>'+rankRow(me,max):'')+'</ol>':'')+
  (rest.length>shown.length?'<button class="gh" data-a="rankall">دیدن همه '+fa(scored.length)+' شرکت</button>':'')+
  pointPerks()+'<div class="card rk-how"><h3>امتیاز از کجا می‌آید؟</h3><ul>'+[[POINTS.signup,'ثبت‌نام'],[POINTS.info,'تکمیل اطلاعات شرکت'],[POINTS.extra,'اطلاعات تکمیلی (اختیاری)'],[POINTS.submit,'اولین فرم هر درخواست'],[POINTS.finish,'پایان موفق هر مسیر']].map(([n,t])=>'<li><b dir="ltr">+'+fa(n)+'</b><span>'+t+'</span></li>').join('')+'</ul><p class="note">جدول فصل، ابتدای هر فصل از نو شروع می‌شود. امتیاز کل و سطح شما باقی می‌ماند. فقط نام شرکت و امتیاز نمایش داده می‌شود'+(me?' و نام را می‌توانید از تنظیمات پنهان کنید':'')+'.</p></div></section>';
}
/* Compact place on the dashboard and the points page. */
function rankStrip(u){
 if(!u||u.role==='fac')return '';
 const rows=rankRows(),me=rows.find(x=>x.me);if(!me)return '';
 const season=rankPeriod(board().rows)==='s';
 return '<button type="button" class="rk-strip" data-a="rank"><span class="rk-star">'+STAR5(me.place||'؟')+'</span><span class="rk-x"><b>'+(me.place?'رتبه '+fa(me.place)+' از '+fa(rows.filter(x=>x.place).length)+(season?' در فصل '+seasonLabel():''):'جدول '+(season?'فصل '+seasonLabel():'رتبه‌بندی')+' منتظر شماست')+'</b><small>'+rankGap(rows)+'</small></span>'+rankMove(me)+'<span class="rk-go">دیدن رتبه‌بندی</span></button>';
}
/* Showcase on the public home page. */
function homeRank(){return '<div data-homerank>'+homeRankBody()+'</div>'}
function homeRankFill(){const e=document.querySelector('[data-homerank]');if(e&&!e.firstChild){e.innerHTML=homeRankBody();e.querySelectorAll('[data-stars]').forEach(starsMount)}}
function homeRankBody(){
 const rows=rankRows(),scored=rows.filter(x=>x.place);if(scored.length<3)return '';
 const season=rankPeriod(board().rows)==='s';
 return '<div class="rk-home my-sky sky"><canvas data-stars aria-hidden="true"></canvas><div class="rk-h"><div><h2>درخشان‌ترین شرکت‌ها'+(season?'ی فصل '+seasonLabel():'')+'</h2><p>هر فرم و هر مسیر کامل‌شده امتیاز دارد. برای شرکت‌های تابعه، امتیاز کافی درخواست سرمایه‌گذاری را هم باز می‌کند.</p></div><button class="cta" data-a="rank">دیدن رتبه‌بندی</button></div>'+podium(rows)+'</div>';
}

/* ---------- Loading and connection states ---------- */
function skeletonHTML(kind){
 const l=(w,h)=>'<span class="skl" style="inline-size:'+w+';block-size:'+h+'"></span>',cards='<div class="skl-g">'+Array.from({length:6},()=>'<div class="skl-c">'+l('56px','56px')+l('60%','18px')+l('90%','12px')+l('100%','44px')+'</div>').join('')+'</div>';
 return '<div class="skl-p" role="status" aria-label="در حال بارگذاری"><div class="skl-w"><div>'+l('120px','14px')+l('320px','38px')+l('240px','16px')+'</div>'+l('132px','132px')+'</div><div class="skl-n"></div>'+(kind==='list'?'<div class="skl-r">'+l('100%','72px').repeat(5)+'</div>':cards)+'</div>';
}
let r4Busy=0,r4BusyTimer=0;
function busyStart(){if(!r4Busy++)r4BusyTimer=setTimeout(()=>document.documentElement.classList.add('net-busy'),350)}
function busyEnd(){r4Busy=Math.max(0,r4Busy-1);if(!r4Busy){clearTimeout(r4BusyTimer);document.documentElement.classList.remove('net-busy')}}
/* A pressed button stays pressed until its request ends, so nothing is sent twice. */
function holdButton(b,job){
 if(!job||typeof job.then!=='function'||!b.matches('.cta,.gh'))return;
 const t=setTimeout(()=>b.classList.add('wait-on'),180);b.setAttribute('aria-busy','true');b.dataset.held='1';
 job.catch(()=>{}).finally(()=>{clearTimeout(t);b.classList.remove('wait-on');b.removeAttribute('aria-busy');delete b.dataset.held});
}
function netBanner(){
 let e=document.getElementById('net-off');
 if(navigator.onLine){if(e){e.remove();toast('اتصال برقرار شد');if(R4&&r4Identity)r4Schedule()}return}
 if(!e){e=document.createElement('div');e.id='net-off';e.setAttribute('role','alert');e.textContent='اینترنت قطع است. صفحه را نبندید؛ پس از اتصال، نوشته‌های شما ذخیره می‌شود.';document.body.appendChild(e)}
}
addEventListener('online',netBanner);addEventListener('offline',netBanner);
const VIEW_TITLE={home:'',login:'ورود',sub:'ورود شرکت تابعه',reg:'ثبت‌نام',otp:'کد تأیید',forgot:'بازیابی رمز',dash:'میز کار',points:'امتیاز و سطح',rank:'رتبه‌بندی',inbox:'صندوق پیام',support:'پشتیبانی',requests:'سوابق درخواست‌ها',account:'حساب و تنظیمات',accountedit:'ویرایش اطلاعات',password:'تغییر رمز',mobile:'تغییر شماره',calls:'فراخوان‌ها',plist:'فروشگاه',myshop:'فروشگاه من',flow:'نقشه فرایندها',s2gate:'اطلاعات شرکت',wait:'در انتظار تأیید',taxlist:'اعتبار مالیاتی',taxonboard:'اعتبار مالیاتی',taxprofile:'پروفایل اعتبار مالیاتی',prof:'پروفایل',admin:'پنل نواکو',sms:'پیامک‌ها',exp:'میز متخصص'};
function viewTitle(){
 const c=['case','acase'].includes(S.v)?currentCase():null,t=c?caseTitle(c):VIEW_TITLE[S.v]||'',n=ME?inboxItems().filter(m=>!m.read).length:0;
 document.title=(n?'('+fa(n)+') ':'')+(t?t+'، نواکو':'پلتفرم جامع مدیریت نوآوری اهداف — نواکو');
}
