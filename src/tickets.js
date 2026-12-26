/* ---------- tickets: one conversation for each question, tied to the request it is about ----------
   The hosted build keeps tickets on the server (server/tickets.js). The standalone build keeps the same shape in DB.chats. */
const TK={tab:'',who:'',q:'',draft:{},note:{},pending:{},at:{},last:null,file:{}};
const TK_KIND={back:['می‌خواهم به مرحله قبل برگردم','فرمی را اشتباه فرستاده‌ام یا باید اطلاعاتی را اصلاح کنم','arrow-u-up-right'],question:['سؤال دارم','درباره یک خدمت، مدرک یا مرحله','chat-circle-text'],
 problem:['مشکلی در سایت هست','صفحه‌ای باز نمی‌شود یا فایلی بارگذاری نمی‌شود','prohibit'],other:['موضوع دیگر','هر چیز دیگری که باید نواکو بداند','headset']};
const tkDesk=()=>ME==='admin'||isSupport()||ST()?.desk===1;
const tkCanOpen=()=>!!ME&&!tkDesk()&&!(ST()&&ST().kind!=='unit');
const tkTeam=()=>R4?DB.ticketTeam||[]:[{id:'admin',uid:'admin',name:'نواکو',desk:true,svcs:[]},...DB.staff.filter(s=>['unit','support',undefined].includes(s.kind)).map(s=>({id:'s:'+s.id,uid:s.id,name:s.name,desk:s.kind==='support'||s.desk===1,svcs:Object.keys(s.perm||{})}))];
function tkPerson(uid){
 const x=uid==='admin'?{name:'نواکو'}:DB.users.find(u=>u.id===uid)||DB.experts.find(u=>u.id===uid)||DB.staff.find(s=>'s:'+s.id===uid);
 return x?{id:uid,name:x.name,role:x.role,av:x.av}:{id:uid,name:'کاربر'};
}
// Every screen reads tickets through this view, so both builds and older conversations look the same.
function tkView(t){
 const c=DB.cases.find(x=>x.id===t.caseId),mine=t.uid===ME,messages=(t.messages||[]).filter(m=>m.kind!=='note'||!mine);
 const v={kind:'question',status:'open',...t,from:t.from||tkPerson(t.uid),mine,handle:R4?!!t.handle:!mine&&(tkDesk()||t.assignee?.id===ME),messages};
 v.link=t.link||(c&&SV[c.svc]?{id:c.id,svc:c.svc,step:pubStepTitle(c),end:stepOf(c)?.k==='end'}:undefined);
 if(!R4){
  const seen=t.seen?.[ME]||'';
  v.messages=messages.map(m=>({...m,support:m.uid!==t.uid,me:m.uid===ME}));
  v.unread=t.assignee&&t.assignee.id!==ME&&!mine?0:v.messages.filter(m=>m.uid!==ME&&m.kind!=='event'&&String(m.at)>seen).length;
 }
 v.title=t.title||SV[t.topic]?.t||'گفت‌وگو با پشتیبانی';
 v.updated=t.updated||v.messages.at(-1)?.at||'';
 return v;
}
function tkAll(){return ME?Object.values(DB.chats).filter(t=>R4||t.uid===ME||tkDesk()||t.assignee?.id===ME).map(tkView).sort((a,b)=>String(b.updated).localeCompare(String(a.updated))):[]}
const tkUnread=()=>ME?tkAll().reduce((n,t)=>n+(t.unread?1:0),0):0;
function tkState(t){return t.status==='done'?['بسته شد','done']:t.handle?(t.status==='open'?['نیازمند پاسخ','act']:['منتظر متقاضی','wt']):t.status==='open'?['در حال بررسی','wt']:['پاسخ داده شد','act']}
function tkWhen(at){
 const d=new Date(at);if(isNaN(d))return esc(at||'');
 const day=x=>x.toLocaleDateString('en-CA',{timeZone:'Asia/Tehran'}),days=Math.round((Date.parse(day(new Date()))-Date.parse(day(d)))/864e5);
 return days===0?tkClock(at):days===1?'دیروز':days<7?d.toLocaleDateString('fa-IR',{weekday:'long',timeZone:'Asia/Tehran'}):d.toLocaleDateString('fa-IR',{day:'numeric',month:'long',timeZone:'Asia/Tehran'});
}
function tkClock(at){const d=new Date(at);return isNaN(d)?'':d.toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tehran'})}
function tkDay(at){const d=new Date(at);if(isNaN(d))return '';const w=tkWhen(at);return w===tkClock(at)?'امروز':w==='دیروز'?w:d.toLocaleDateString('fa-IR',{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Tehran'})}

function V_support(){
 if(!ME)return '<section class="box tk-out"><h2>پشتیبانی نواکو</h2><p class="note">سؤال و مشکل شما با تیکت پیگیری می‌شود. پس از ورود، تیکت می‌فرستید و پاسخ را همان‌جا می‌بینید.</p>'+supportContacts()+'<button class="cta" data-a="login">ورود و ارسال تیکت</button></section>';
 const all=tkAll(),open=all.find(t=>t.id===S.thread),desk=tkDesk();
 if(S.compose&&tkCanOpen())return tkCompose();
 return '<section class="dash tk'+(open?' has':'')+'"><div class="tk-h"><div><h2>'+(desk?'تیکت‌ها':'پشتیبانی')+'</h2>'+(desk||all.length?'':'<p>برای هر سؤال یا مشکل یک تیکت بفرستید. پاسخ همین‌جا می‌آید و سابقه‌اش می‌ماند.</p>')+'</div>'+
  (tkCanOpen()?'<button class="cta" data-a="tknew">'+ic('plus',18)+'تیکت جدید</button>':'')+'</div>'+
  (all.length?'<div class="tk-g">'+tkList(all,open)+(open?tkThread(open):'<div class="tk-none">'+mimg('empty-inbox','','')+'<p>یک تیکت را از فهرست باز کنید.</p></div>')+'</div>':
   '<div class="tk-zero">'+mimg('empty-inbox','','')+'<h3>'+(desk?'هنوز تیکتی نرسیده است':'هنوز تیکتی نفرستاده‌اید')+'</h3>'+supportContacts()+(tkCanOpen()?'<div class="bar"><button class="gh" data-a="tknew" data-k="back">درخواست برگشت به مرحله قبل</button><button class="gh" data-a="tknew" data-k="question">پرسیدن سؤال</button></div>':'')+'</div>')+'</section>';
}
function supportContacts(){
 const rows=[['phone','تلفن'],['email','ایمیل'],['bale','پیام‌رسان بله'],['whatsapp','واتس‌اپ']].filter(([k])=>SUPPORT_CONTACT[k]);
 return rows.length?'<dl class="dsheet">'+rows.map(([k,t])=>'<div><dt>'+t+'</dt><dd>'+esc(SUPPORT_CONTACT[k])+'</dd></div>').join('')+'</dl>':'';
}
function tkTabs(all){
 const work=all.some(t=>t.handle)||tkDesk();
 return work?[['act','نیازمند پاسخ',t=>t.status==='open'],['wt','منتظر متقاضی',t=>t.status==='waiting'],['done','بسته‌شده',t=>t.status==='done']]:
  [['live','باز',t=>t.status!=='done'],['done','بسته‌شده',t=>t.status==='done']];
}
function tkMatch(t){
 const q=TK.q.trim(),who=TK.who;
 if(who==='me'&&t.assignee?.id!==ME||who==='none'&&t.assignee||who&&!['me','none'].includes(who)&&t.assignee?.id!==who)return false;
 return !q||[t.title,t.from?.name,fa(t.no||''),String(t.no||''),SV[t.link?.svc||t.topic]?.t].some(x=>cbFold(x||'').t.includes(cbFold(q).t));
}
function tkList(all,open){
 const tabs=tkTabs(all),keep=open&&tabs.find(x=>x[2](open));
 if(!tabs.some(x=>x[0]===TK.tab))TK.tab=(keep||tabs.find(x=>all.some(x[2]))||tabs[0])[0];
 const now=tabs.find(x=>x[0]===TK.tab),rows=all.filter(t=>now[2](t)&&tkMatch(t));
 return '<div class="tk-l"><nav class="tabs seg" aria-label="وضعیت تیکت">'+tabs.map(([k,t,f])=>'<button type="button" class="'+(k===TK.tab?'on':'')+'" data-a="tktab" data-t="'+k+'">'+t+' <b>'+fa(all.filter(f).length)+'</b></button>').join('')+'</nav>'+
  (all.length>5||tkDesk()?'<div class="tk-f"><input type="search" id="tkq" aria-label="جستجوی تیکت" placeholder="جستجو" value="'+esc(TK.q)+'">'+(tkDesk()?'<select id="tkwho" aria-label="مسئول تیکت">'+[['','همه مسئول‌ها'],['none','بدون مسئول'],['me','ارجاع به من'],...tkTeam().filter(p=>p.id!==ME&&all.some(t=>t.assignee?.id===p.id)).map(p=>[p.id,p.name])].map(([v,t])=>'<option value="'+esc(v)+'"'+(TK.who===v?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select>':'')+'</div>':'')+
  '<div class="tk-rows">'+(rows.map(t=>tkRow(t,open)).join('')||'<p class="muted">'+(TK.q||TK.who?'تیکتی با این مشخصات نیست.':now[0]==='act'?'همه تیکت‌ها پاسخ گرفته‌اند.':'اینجا تیکتی نیست.')+'</p>')+'</div></div>';
}
function tkRow(t,open){
 const last=t.messages.filter(m=>m.kind!=='event').at(-1),[label,cls]=tkState(t);
 return '<button type="button" class="tk-r'+(open?.id===t.id?' on':'')+(t.unread?' new':'')+'" data-a="supportthread" data-i="'+esc(t.id)+'"'+(open?.id===t.id?' aria-current="true"':'')+'>'+(t.handle?avHTML(t.from):'')+
  '<span class="tk-m"><span class="tk-1"><b>'+esc(t.title)+'</b><time>'+tkWhen(t.updated)+'</time></span><span class="tk-2">'+esc(t.handle?t.from.name:t.link?SV[t.link.svc].t:'تیکت '+fa(t.no||''))+'</span>'+
  '<span class="tk-3"><span>'+esc(last?(last.me?'شما: ':'')+(last.text||'فایل پیوست'):'')+'</span>'+(t.unread?'<i class="tk-n" aria-label="'+fa(t.unread)+' پیام تازه">'+fa(t.unread)+'</i>':'<em class="'+cls+'">'+label+'</em>')+'</span></span></button>';
}
function tkBubble(t,m,prev,next){
 if(m.kind==='event')return '<p class="tk-e">'+esc(m.text)+'<time>'+tkClock(m.at)+'</time></p>';
 const same=(a,b)=>a&&b&&a.kind!=='event'&&b.kind!=='event'&&a.by===b.by&&!!a.me===!!b.me&&(a.kind||'')===(b.kind||'')&&tkDay(a.at)===tkDay(b.at);
 const first=!same(prev,m),tail=!same(m,next),f=m.file&&(m.file.n?{n:m.file.n,url:R4&&m.file.id?'/api/files/'+m.file.id:blobOf(m.file.id)?.url}:null);
 return '<div class="tk-b'+(m.me?' me':'')+(m.kind==='note'?' note':'')+(first?' first':'')+(tail?' tail':'')+(m.wait?' wait':'')+'">'+(m.me?'':tail?avHTML({name:m.by,av:m.av||t.faces?.[m.id]}):'<i></i>')+
  '<div>'+(first&&!m.me?'<b class="tk-by">'+esc(m.by)+'</b>':'')+(m.kind==='note'&&first?'<span class="tk-lock">'+ic('lock-simple',14)+'یادداشت داخلی</span>':'')+(m.text?'<p dir="auto">'+esc(m.text)+'</p>':'')+(f?'<a class="tk-file" download="'+esc(f.n)+'" href="'+esc(f.url||'#')+'">'+ic('paperclip',18)+'<span>'+esc(f.n)+'</span></a>':'')+'<time>'+(m.wait?'در حال ارسال':tkClock(m.at))+'</time></div></div>';
}
function tkThread(t){
 const list=[...t.messages,...(TK.pending[t.id]||[])],[label,cls]=tkState(t),c=DB.cases.find(x=>x.id===t.caseId),note=!!TK.note[t.id]&&t.handle;
 let day='';
 const log=list.map((m,i)=>{const d=tkDay(m.at),head=d&&d!==day?'<p class="tk-d"><span>'+d+'</span></p>':'';day=d||day;return head+tkBubble(t,m,list[i-1],list[i+1])}).join('');
 const file=TK.file[t.id];
 return '<article class="tk-t" data-t="'+esc(t.id)+'" aria-label="'+esc(t.title)+'"><div class="tk-th"><button type="button" class="tk-back" data-a="tkclose" aria-label="برگشت به فهرست تیکت‌ها">'+ic('caret-right',22)+'</button>'+
   '<div class="tk-ti"><h3>'+esc(t.title)+'</h3><p>'+(t.no?'تیکت '+fa(t.no)+'، ':'')+(t.handle?esc(t.from.name)+(ROLES[t.from.role]?'، '+ROLES[t.from.role]:''):t.assignee?'مسئول پاسخ: '+esc(t.assignee.name):'میز پشتیبانی نواکو')+'</p></div>'+
   '<em class="'+cls+'">'+label+'</em>'+
   '<details class="mn"><summary aria-label="کارهای تیکت">'+ic('dots-three-vertical',22)+'</summary><div>'+(t.handle?'<button type="button" data-a="tkassign">'+ic('user-switch',18)+'ارجاع به کارشناس</button>':'')+(ME==='admin'&&DB.subs.some(s=>s.uid===t.from?.id)?'<button type="button" data-a="subphones" data-u="'+esc(t.from.id)+'">'+ic('pencil',18)+'تغییر شماره‌های همراه</button>':'')+
    (t.status==='done'?'<button type="button" data-a="tkstatus" data-s="open">'+ic('arrow-u-up-right',18)+'باز کردن دوباره</button>':'<button type="button" data-a="tkstatus" data-s="done">'+ic('check-circle',18)+(t.handle?'بستن تیکت':'مشکلم حل شد')+'</button>')+'</div></details></div>'+
  (t.link||t.handle?'<div class="tk-k">'+(t.link?'<div><small>درباره درخواست</small><b>'+esc(SV[t.link.svc].t)+'</b><span>'+esc(t.link.end?'پایان‌یافته':t.link.step)+'</span></div>':'')+(t.handle?'<div><small>مسئول پاسخ</small><b>'+esc(t.assignee?.name||'میز پشتیبانی')+'</b></div>':'')+
   '<span class="tk-kb">'+(t.link?caseLink(c):'')+(c&&t.handle?stepBackButton(c).replace('class="gh"','class="gh sm"').replace('برگرداندن به مرحله قبل','برگرداندن مرحله'):'')+(t.handle?'<button type="button" class="gh sm" data-a="tkassign">'+(t.assignee?'تغییر مسئول':'ارجاع')+'</button>':'')+'</span></div>':'')+
  '<div class="tk-log" tabindex="0" role="log" aria-label="پیام‌های تیکت">'+log+'</div>'+
  '<form class="tk-c'+(note?' note':'')+'">'+(t.handle?'<div class="tk-seg" role="group" aria-label="نوع پیام"><button type="button" data-a="tknote" data-n="" aria-pressed="'+!note+'">پاسخ به متقاضی</button><button type="button" data-a="tknote" data-n="1" aria-pressed="'+note+'">'+ic('lock-simple',15)+'یادداشت داخلی</button></div>':'')+
   (t.status==='done'&&!note?'<p class="tk-cl">این تیکت بسته شده است. اگر پیام تازه بفرستید دوباره باز می‌شود.</p>':'')+
   (file?'<p class="tk-at">'+ic('paperclip',16)+'<span>'+esc(file.n)+'</span><button type="button" data-a="tkunfile" aria-label="حذف پیوست">×</button></p>':'')+
   '<div class="tk-in"><label class="tk-clip" title="پیوست فایل">'+ic('paperclip',22)+'<input type="file" id="tk-file" class="sr-only" aria-label="پیوست فایل"></label><textarea id="support-message" rows="1" maxlength="10000" aria-label="'+(note?'یادداشت داخلی':'پیام')+'" placeholder="'+(note?'فقط همکاران نواکو می‌بینند':'پیام خود را بنویسید')+'">'+esc(TK.draft[t.id]||'')+'</textarea>'+
   '<button type="button" class="tk-send" data-a="supportsend" aria-label="'+(note?'ثبت یادداشت':'ارسال پیام')+'">'+ic('paper-plane-tilt',22)+'</button></div>'+
   (t.handle&&!note&&t.status!=='done'?'<button type="button" class="lnk tk-sd" data-a="supportsend" data-done="1">ارسال پاسخ و بستن تیکت</button>':'')+'</form></article>';
}
/* new ticket: what is it about, which request, then the text */
function tkCases(){return DB.cases.filter(c=>SV[c.svc]&&(U()?fbParticipant(c,ME):EX()?c.team?.includes(ME):canSee(c.svc))).slice().reverse()}
function tkCompose(){
 const kind=S.kind2||'',cases=tkCases(),live=cases.filter(c=>stepOf(c)?.k!=='end'),ended=cases.filter(c=>stepOf(c)?.k==='end'),picked=S.caseId||'';
 const row=c=>'<label><input type="radio" name="tk-case" value="'+esc(c.id)+'"'+(picked===c.id?' checked':'')+'><span><b>'+esc(caseTitle(c))+'</b><small>'+(U()?'':esc(DB.users.find(u=>u.id===c.uid)?.name||'')+'، ')+esc(stepOf(c)?.k==='end'?'پایان‌یافته':'اکنون: '+pubStepTitle(c))+'</small></span></label>';
 const back=kind==='back',ready=!!kind&&(!back||cases.length);
 return '<section class="box tk-new"><h2>تیکت جدید</h2>'+
  '<fieldset class="tk-kind"><legend>درباره چیست؟</legend>'+Object.entries(TK_KIND).map(([k,[t,d,i]])=>'<label><input type="radio" name="tk-kind" value="'+k+'"'+(k===kind?' checked':'')+'><span>'+ic(i,22)+'<b>'+t+'</b><small>'+d+'</small></span></label>').join('')+'</fieldset>'+
  (kind?(back&&!cases.length?'<p class="note">هنوز درخواستی ثبت نکرده‌اید که به مرحله قبل برگردد. موضوع دیگری را انتخاب کنید.</p>':
   (cases.length?'<fieldset class="pickl"><legend>درباره کدام درخواست است؟</legend>'+live.map(row).join('')+(ended.length?'<details'+(ended.some(c=>c.id===picked)||!live.length?' open':'')+'><summary>درخواست‌های پایان‌یافته ('+fa(ended.length)+')</summary>'+ended.map(row).join('')+'</details>':'')+(back?'':'<label><input type="radio" name="tk-case" value=""'+(picked?'':' checked')+'><span><b>به درخواست خاصی مربوط نیست</b></span></label>')+'</fieldset>':'')):'')+
  (ready?'<div class="g">'+(back?'':'<div class="fld w"><label for="tk-title">عنوان <i>*</i></label><input id="tk-title" maxlength="120" value="'+esc(TK.draft.title||'')+'"></div>')+
   '<div class="fld w"><label for="tk-text">'+(back?'چه چیزی باید اصلاح شود؟':'توضیح')+' <i>*</i></label><textarea id="tk-text" rows="5" maxlength="10000">'+esc(TK.draft.text||'')+'</textarea>'+(back?'<small>نواکو درخواست را می‌بیند و پرونده را به مرحله قبل برمی‌گرداند. پاسخ‌های قبلی شما در فرم می‌ماند.</small>':'')+'</div>'+
   '<div class="fld w"><label>پیوست (اختیاری)</label><label class="file"><input type="file" id="tk-new-file" data-fn=""><b>انتخاب فایل</b><em>فایلی انتخاب نشده</em></label></div></div>':'')+
  '<div class="bar">'+(ready?'<button class="cta" data-a="tkcreate">ارسال تیکت</button>':'')+'<button class="gh" data-a="support">انصراف</button></div></section>';
}
/* on a request page: earlier tickets about it, and the way to ask for a step back */
function tkForCase(c){
 const mine=tkAll().filter(t=>t.caseId===c.id),can=tkCanOpen()&&(c.log?.length>0||(c.vis||[]).length>1),self=stepsBackOf(c).length>0,back=mine.find(t=>t.kind==='back'&&t.status!=='done'&&!t.handle);
 if(!mine.length&&!can)return '';
 return '<section class="tk-case"><h3>تیکت‌های این درخواست</h3>'+(mine.length?'<div class="tk-rows">'+mine.slice(0,4).map(t=>tkRow(t)).join('')+'</div>':'<p class="note">'+(U()?'اگر فرمی را اشتباه فرستاده‌اید یا سؤالی دارید، از همین‌جا بنویسید.':self?'تیکتی برای این درخواست نیست.':'برای برگرداندن مرحله به نواکو تیکت بفرستید.')+'</p>')+
  (can?'<div class="bar">'+(back||self?'':'<button type="button" class="gh sm" data-a="tknew" data-k="back" data-c="'+esc(c.id)+'">درخواست برگشت به مرحله قبل</button>')+'<button type="button" class="gh sm" data-a="tknew" data-k="question" data-c="'+esc(c.id)+'">پرسیدن سؤال</button></div>':'')+'</section>';
}

/* ---- actions ---- */
const tkIso=()=>new Date().toISOString();
async function tkPost(path,body){const {state}=await r4Request('/tickets'+path,{method:'POST',body});if(state)r4Install(state,{silent:true})}
function tkLocal(id,change){const t=DB.chats[id];if(!t)return;change(t);t.updated=tkIso();(t.seen=t.seen||{})[ME]=t.updated;save()}
const tkMsg=x=>({id:id('reply'),uid:ME,by:account()?.name||'نواکو',at:tkIso(),...x});
function tkKeep(){
 const m=$('#support-message'),t=$('.tk-t')?.dataset.t;if(m&&t)TK.draft[t]=m.value;
 if($('#tk-title'))TK.draft.title=$('#tk-title').value;if($('#tk-text'))TK.draft.text=$('#tk-text').value;
}
async function tkSend(finish){
 const t=tkAll().find(x=>x.id===$('.tk-t')?.dataset.t),box=$('#support-message');if(!t||!box)return;
 const text=box.value.trim(),file=TK.file[t.id],note=!!TK.note[t.id]&&t.handle;
 if(!text&&!file){box.focus();return toast('پیام را بنویسید یا فایلی پیوست کنید')}
 if(!R4){
  tkLocal(t.id,x=>{x.messages.push(tkMsg({text,...(note?{kind:'note'}:{}),...(file?{file:{id:file.id,n:file.n}}:{})}));if(!note)x.status=t.handle?(finish?'done':'waiting'):'open'});
  TK.draft[t.id]='';delete TK.file[t.id];TK.at[t.id]=null;render();$('#support-message')?.focus();return;
 }
 // The message is on screen at once; if it does not arrive, the text comes back to the box.
 const wait=tkMsg({text,me:true,wait:true,av:myFace()?.av,...(note?{kind:'note'}:{}),...(file?{file:{id:file.id,n:file.n}}:{})});
 (TK.pending[t.id]=TK.pending[t.id]||[]).push(wait);
 TK.draft[t.id]='';delete TK.file[t.id];TK.at[t.id]=null;box.value='';render();$('#support-message')?.focus({preventScroll:true});
 const drop=()=>{TK.pending[t.id]=TK.pending[t.id].filter(m=>m!==wait)};
 try{
  const {state}=await r4Request('/tickets/'+encodeURIComponent(t.id)+'/messages',{method:'POST',body:{text,file:file?.id,note,done:!!finish}});
  drop();r4Install(state,{silent:true});if(S.v==='support')render();
 }catch(error){
  drop();if(!TK.draft[t.id]&&!$('#support-message')?.value)TK.draft[t.id]=text;if(file)TK.file[t.id]=file;if(S.v==='support')render();r4Error(error);
 }
}
function tkOpenAssign(){
 const t=tkAll().find(x=>x.id===S.thread);if(!t?.handle)return;
 const svc=t.link?.svc||t.topic,team=tkTeam().filter(p=>p.id!==t.uid),fit=p=>p.svcs.includes(svc);
 const row=p=>'<label data-n="'+esc(p.name)+'"><input type="radio" name="tk-to" value="'+esc(p.uid)+'"'+(t.assignee?.id===p.id?' checked':'')+'>'+avHTML(p)+'<span><b>'+esc(p.name)+(p.id===ME?' (شما)':'')+'</b><small>'+esc(p.svcs.map(k=>SV[k]?.t).filter(Boolean).join('، ')||(p.desk?'میز پشتیبانی':'کارشناس نواکو'))+'</small></span></label>';
 const a=team.filter(fit),b=team.filter(p=>!fit(p));
 const d=dlg(dlgHead('ارجاع تیکت','مسئول تازه اعلان می‌گیرد و پاسخ متقاضی از این پس به او می‌رسد.')+
  '<div class="dlg-b">'+(team.length>6?'<input type="search" id="tk-pq" aria-label="جستجوی کارشناس" placeholder="نام کارشناس">':'')+'<fieldset class="pickl people"><legend class="sr-only">کارشناس</legend>'+(t.assignee?'<label><input type="radio" name="tk-to" value=""><span><b>برگشت به میز پشتیبانی</b><small>بدون مسئول مشخص</small></span></label>':'')+
  (a.length?'<h3>کارشناسان '+esc(SV[svc].t)+'</h3>'+a.map(row).join(''):'')+(b.length?(a.length?'<h3>دیگر همکاران</h3>':'')+b.map(row).join(''):'')+'</fieldset>'+
  '<div class="fld"><label for="tk-an">یادداشت برای همکار (اختیاری)</label><textarea id="tk-an" rows="2" maxlength="2000"></textarea></div></div>'+
  '<footer class="dlg-f"><button type="button" class="cta" data-ok>ارجاع</button><button type="button" class="gh" data-x>انصراف</button></footer>');
 d.querySelector('#tk-pq')?.addEventListener('input',e=>{const q=cbFold(e.target.value).t;d.querySelectorAll('[data-n]').forEach(l=>{l.hidden=!cbFold(l.dataset.n).t.includes(q)})});
 d.querySelector('[data-ok]').addEventListener('click',e=>{
  const pick=d.querySelector('[name=tk-to]:checked');if(!pick)return toast('یک نفر را انتخاب کنید');
  const to=pick.value||null,note=$('#tk-an').value.trim();
  dlgRun(d,e.currentTarget,async()=>{
   if(R4)await tkPost('/'+encodeURIComponent(t.id)+'/assign',{to,note});
   else{const p=team.find(x=>x.uid===to);tkLocal(t.id,x=>{x.assignee=p?{id:p.id,name:p.name}:undefined;if(note)x.messages.push(tkMsg({kind:'note',text:note}));x.messages.push(tkMsg({kind:'event',text:p?'تیکت به '+p.name+' ارجاع شد':'تیکت به میز پشتیبانی برگشت'}))})}
   if(!DB.chats[t.id]||!tkAll().some(x=>x.id===t.id))go('support');else render();
   toast(to?'تیکت ارجاع شد':'تیکت به میز پشتیبانی برگشت');
  });
 });
}
const TK_ACTIONS={
 support:()=>go('support'),
 supportthread:e=>{tkKeep();TK.at[e.dataset.i]=null;S.v==='support'&&!S.compose?tkSwap(e.dataset.i):go('support',{thread:e.dataset.i})},
 supportsend:e=>tkSend(e?.dataset.done==='1'),
 tkclose:()=>{tkKeep();go('support')},
 tktab:e=>{tkKeep();TK.tab=e.dataset.t;render()},
 tknote:e=>{tkKeep();TK.note[S.thread]=!!e.dataset.n;render();$('#support-message')?.focus()},
 tkunfile:()=>{tkKeep();delete TK.file[S.thread];render()},
 tkassign:()=>tkOpenAssign(),
 tkstatus:async e=>{
  const t=S.thread,status=e.dataset.s;tkKeep();
  if(R4)await tkPost('/'+encodeURIComponent(t)+'/status',{status});
  else tkLocal(t,x=>{x.status=status;x.messages.push(tkMsg({kind:'event',text:status==='done'?'تیکت بسته شد':'تیکت دوباره باز شد'}))});
  render();toast(status==='done'?'تیکت بسته شد':'تیکت دوباره باز شد');
 },
 tknew:e=>{TK.draft.title='';TK.draft.text='';go('support',{compose:1,kind2:e.dataset.k||'',caseId:e.dataset.c||''})},
 tkcreate:async()=>{
  const kind=S.kind2,back=kind==='back',caseId=$('[name=tk-case]:checked')?.value||'',text=$('#tk-text').value.trim(),file=$('#tk-new-file')?.dataset.bid||'';
  if(back&&!caseId){$('[name=tk-case]')?.focus();return toast('درخواستی را که باید برگردد انتخاب کنید')}
  const title=back?'برگشت به مرحله قبل':$('#tk-title').value.trim();
  if(!title){$('#tk-title').focus();return toast('عنوان را بنویسید')}
  if(!text){$('#tk-text').focus();return toast('توضیح را بنویسید')}
  const tid=id('chat'),c=DB.cases.find(x=>x.id===caseId);
  if(R4)await tkPost('',{id:tid,kind,title,text,file:file||undefined,caseId:caseId||undefined});
  else{const at=tkIso();DB.chats[tid]={id:tid,no:Object.keys(DB.chats).length+1,uid:ME,kind,title,topic:c?.svc||'general',status:'open',created:at,updated:at,seen:{[ME]:at},messages:[tkMsg({text,...(file?{file:{id:file,n:blobOf(file)?.n||'فایل'}}:{})})],...(caseId?{caseId}:{})};save()}
  TK.draft.title='';TK.draft.text='';TK.tab='';go('support',{thread:tid});toast('تیکت ارسال شد. پاسخ همین‌جا می‌آید.');
 },
 stepback:e=>openStepBack(e.dataset.c,title=>{
  const t=S.v==='support'&&S.thread;if(!t||TK.draft[t])return;
  TK.draft[t]='پرونده به مرحله «'+title+'» برگشت. لطفاً مورد لازم را اصلاح و دوباره ارسال کنید.';render();
 }),
 accoff:e=>openAccountOff(accountOf(e.dataset.u)),accdel:e=>openAccountDelete(accountOf(e.dataset.u)),
 accon:async e=>{await accountCall(accountOf(e.dataset.u),'enable');toast('حساب فعال شد')},
};
// Another ticket in the same screen: the list stays where it is.
function tkSwap(thread){
 const rows=$('.tk-rows')?.scrollTop||0,y=scrollY;S={v:'support',thread};render();rememberRoute(innerWidth>=900);
 const list=$('.tk-rows');if(list)list.scrollTop=rows;scrollTo({top:innerWidth>=900?y:0,behavior:'instant'});
}
document.addEventListener('change',async e=>{
 const t=e.target;
 if(t.name==='tk-kind'){tkKeep();S={...S,kind2:t.value,caseId:$('[name=tk-case]:checked')?.value||S.caseId||''};render();$('[name=tk-kind]:checked')?.focus({preventScroll:true})}
 else if(t.name==='tk-case')S.caseId=t.value;
 else if(t.id==='tkwho'){tkKeep();TK.who=t.value;render()}
});
// The file goes up as soon as it is chosen, so sending the message is instant.
document.addEventListener('change',async e=>{
 const t=e.target;if(t.id!=='tk-file')return;
 e.stopImmediatePropagation();const f=t.files?.[0],ticket=S.thread;if(!f||!ticket)return;
 tkKeep();
 try{
  const label=t.closest('.tk-clip');label.classList.add('busy');
  const fileId=R4?await r4Upload(f):await new Promise(done=>{const r=new FileReader();r.onload=()=>done(putBlob(f.name,r.result));r.readAsDataURL(f)});
  TK.file[ticket]={id:fileId,n:f.name};tkKeep();
 }catch(error){R4?r4Error(error):toast('فایل پیوست نشد')}
 if(S.v==='support')render();$('#support-message')?.focus();
},true);
document.addEventListener('input',e=>{
 if(e.target.id==='support-message'){tkGrow(e.target);TK.draft[S.thread]=e.target.value}
 else if(e.target.id==='tkq'){const at=e.target.selectionStart;TK.q=e.target.value;tkKeep();render();const q=$('#tkq');q?.focus({preventScroll:true});q?.setSelectionRange(at,at)}
});
document.addEventListener('keydown',e=>{
 if(e.target.id==='support-message'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(hover:hover) and (pointer:fine)').matches){e.preventDefault();tkSend(false)}
});
document.addEventListener('submit',e=>{if(e.target.matches('.tk-c'))e.preventDefault()});
document.addEventListener('scroll',e=>{if(e.target.classList?.contains('tk-log')){const l=e.target;TK.at[S.thread]=l.scrollHeight-l.scrollTop-l.clientHeight<40?null:l.scrollTop}},{capture:true,passive:true});
function tkGrow(box){box.style.blockSize='auto';box.style.blockSize=Math.min(box.scrollHeight+2,168)+'px'}
// After every render: keep the reading place, mark as read, and announce a new answer once.
function tkAfter(){
 const log=$('.tk-log'),t=S.v==='support'&&S.thread&&DB.chats[S.thread]?tkAll().find(x=>x.id===S.thread):null;
 if(log){const at=TK.at[S.thread];log.scrollTop=at==null?log.scrollHeight:at;const box=$('#support-message');if(box)tkGrow(box)}
 if(t?.unread&&!document.hidden)tkRead(t.id);
 const count=ME?tkAll().reduce((n,x)=>n+(x.id===S.thread&&S.v==='support'?0:x.unread||0),0):0,key=ME||'';
 if(TK.last&&TK.last.key===key&&count>TK.last.count){const x=tkAll().find(y=>y.unread&&y.id!==S.thread);if(x){toast('پیام تازه در تیکت «'+x.title+'»');sfx('inbox-new',.45)}}
 TK.last={key,count};
}
function tkRead(id){
 const t=DB.chats[id];if(!t)return;
 if(R4){t.unread=0;if(dbBase?.chats?.[id])dbBase.chats[id].unread=0;r4Request('/tickets/'+encodeURIComponent(id)+'/read',{method:'POST',body:{}}).catch(()=>{})}
 else{(t.seen=t.seen||{})[ME]=tkIso();save()}
 document.querySelectorAll('[data-tkn]').forEach(b=>{const n=tkUnread();b.textContent=fa(n);b.hidden=!n});
 const row=document.querySelector('.tk-r[data-i="'+CSS.escape(id)+'"]'),badge=row?.querySelector('.tk-n'),seen=tkAll().find(x=>x.id===id);
 if(badge&&seen){const [label,cls]=tkState(seen);badge.outerHTML='<em class="'+cls+'">'+label+'</em>';row.classList.remove('new')}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.v==='support'&&S.thread)tkAfter()});
