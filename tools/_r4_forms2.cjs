const fs=require('fs');
const formsCode=fs.readFileSync('src/forms.js','utf8');
const preamble=formsCode.slice(0, formsCode.indexOf('const FORMS='));
const CONSTS=(new Function(preamble+'\nreturn {YN,LEGAL,DEGREE,DEGREE_FAC,PROV,CITIES_ALL,TRL_FB};'))();
const FORMS=(new Function(formsCode+'\nreturn FORMS;'))();

function isH(f){return f&&f[1]==='h';}
function flat(f){
  const L=[];
  for(const s of f.s) for(const x of s[2]||[]) L.push(JSON.stringify([x[0],x[1],x[4]||'',x[5]||'']));
  return L;
}
function realN(sec){return (sec[2]||[]).filter(f=>!isH(f)).length;}

function splitByHeading(fields, re){
  const groups=[];
  let cur=null, pending=[];
  for(const f of fields){
    if(isH(f) && re.test(f[0])){
      if(cur) groups.push(cur);
      else if(pending.length){ /* intro helps merge into first heading */ }
      cur={title:f[0], fields: cur? [f] : [...pending, f]};
      if(!cur.fields.includes(f) || pending.length){
        // already handled
      }
      pending=[];
    }else if(!cur){
      pending.push(f);
    }else{
      cur.fields.push(f);
    }
  }
  if(cur) groups.push(cur);
  else if(pending.length) groups.push({title:'سؤالات تکمیلی', fields:pending});
  return groups;
}

function foresight(id){
  const f=FORMS[id];
  const before=flat(f);
  const out=[];
  out.push([f.s[0][0], 'پیش از پاسخ این نکات را بخوانید تا اطلاعات تکراری نفرستید.', f.s[0][2]]);
  // docs: keep order — intro helps + first half uploads | second half | trailing notes
  const docs=f.s[1][2];
  let i=0;
  const head=[];
  while(i<docs.length && isH(docs[i])) head.push(docs[i++]);
  const uploads=[];
  while(i<docs.length && docs[i][1]==='fm') uploads.push(docs[i++]);
  const tail=docs.slice(i);
  const mid=Math.ceil(uploads.length/2)||1;
  out.push(['اسناد راهبردی، مالی و پروژه‌ها','آخرین نسخه موجود را بارگذاری کنید؛ سند جدید نسازید.',[...head, ...uploads.slice(0,mid)]]);
  out.push(['اسناد فنی، ایمنی و فناوری','اگر سندی ندارید خالی بگذارید.',uploads.slice(mid)]);
  if(tail.length) out.push(['نکات ارسال اسناد','درباره محرمانگی، نسخه معتبر و اطلاعات حساس.',tail]);

  const qFields=f.s[2][2];
  const groups=[];
  let cur=null, intro=[];
  const dig='[۰-۹0-9]+';
  const headRe=new RegExp('^[۲2][\\-‑–—]'+dig+'[\\-‑–—]\\s*');
  const headTest=/^[۲2][\-‑–—]/;
  for(const fld of qFields){
    if(isH(fld) && headTest.test(fld[0])){
      if(cur) groups.push(cur);
      const title=fld[0].replace(headRe,'').trim()||fld[0];
      cur={title, fields:[...intro, fld]};
      intro=[];
    }else if(!cur){
      intro.push(fld);
    }else{
      cur.fields.push(fld);
    }
  }
  if(cur) groups.push(cur);
  else if(intro.length) groups.push({title:'سؤالات تکمیلی', fields:intro});
  for(const g of groups){
    out.push([g.title, 'فقط چیزی را بنویسید که در اسناد نیست یا به نظر کارشناسی شما نیاز دارد.', g.fields]);
  }
  for(let j=3;j<f.s.length;j++){
    const sec=f.s[j];
    let title=String(sec[0]).replace(/^بخش\s*سوم[\-‑–—]\s*/,'').trim();
    out.push([title, sec[1]||'برای هماهنگی بعدی با شرکت استفاده می‌شود.', sec[2]]);
  }
  f.s=out;
  const after=flat(f);
  if(before.join('\n')!==after.join('\n')){
    console.error('FIELD DRIFT', id, 'before', before.length, 'after', after.length);
    for(let k=0;k<Math.max(before.length,after.length);k++){
      if(before[k]!==after[k]){console.error('at',k,'\n',before[k],'\n',after[k]);break;}
    }
    process.exit(1);
  }
  console.log('ok foresight', id, 'sections', f.s.length);
}

foresight('fo_epc');
foresight('fo_prod');
foresight('fo_inv');

function assertSame(id, mut){
  const before=flat(FORMS[id]);
  mut(FORMS[id]);
  const after=flat(FORMS[id]);
  if(before.join('\n')!==after.join('\n')){
    console.error('FIELD DRIFT', id, before.length, after.length);
    process.exit(1);
  }
  console.log('ok', id, 'sections', FORMS[id].s.length, 'maxReal', Math.max(...FORMS[id].s.map(realN)));
}

assertSame('regs2', f=>{
  const fields=f.s[0][2];
  f.s=[
    ['شناسه و نوع حقوقی شرکت','مطابق روزنامه رسمی و مدارک ثبتی پر کنید.',fields.slice(0,6)],
    ['محل ثبت و دفتر مرکزی','آدرس، کد پستی و راه‌های تماس دفتر مرکزی.',fields.slice(6)],
    ['مدیرعامل شرکت','ابتدا مدیرعامل را وارد کنید؛ مدرک را از فهرست انتخاب کنید.',f.s[1][2]],
    ['اعضای هیئت مدیره','مدرک تحصیلی را از فهرست انتخاب کنید.',f.s[2][2]],
    ['افراد واحد تحقیق و توسعه','رشته تحصیلی و آخرین مدرک را وارد کنید.',f.s[3][2]]
  ];
});

assertSame('pfac', f=>{
  f.s=[
    ['نشانی و اطلاعات تماس تکمیلی','موارد ستاره‌دار لازم است؛ بقیه اختیاری‌اند.',f.s[0][2]],
    ['سوابق تحصیلی','برای هر مقطع یک ردیف؛ در صورت نیاز ردیف اضافه کنید.',f.s[1][2]],
    ['سوابق شغلی و اجرایی','سوابق کاری مرتبط را ردیف‌به‌ردیف وارد کنید.',f.s[2][2]],
    ['سوابق پژوهشی (تعداد)','تعداد فعالیت‌ها را با عدد بنویسید.',f.s[3][2]],
    ['مدرک اثبات عضویت هیئت علمی',f.s[4][1]||'یکی از مدارک معتبر را بارگذاری کنید.',f.s[4][2]]
  ];
});

assertSame('kbmain', f=>{
  f.s=[['فهرست کالاها و خدمات دانش‌بنیان','هر محصول یا خدمت یک ردیف است. اگر چند مورد دارید ردیف اضافه کنید.',f.s[0][2]]];
});

assertSame('kbsup', f=>{
  const g=f.s[0][2];
  const r=f.s.slice(1);
  f.s=[
    ['هویت و ثبت شرکت','اگر قبلاً وارد کرده‌اید ممکن است از قبل پر شده باشد.',g.slice(0,7)],
    ['محل ثبت، وبگاه و رابط شرکت','رابط، پاسخ‌گوی پیگیری‌های بعدی است.',g.slice(7)],
    [r[0][0], r[0][1]||'همه محل‌های استقرار را ثبت کنید.', r[0][2]],
    [r[1][0], r[1][1]||'۱۰۰٪ سهام باید پوشش داده شود.', r[1][2]],
    ['فهرست کارکنان','نام، کد ملی و مدرک هر نفر را وارد کنید.', r[2][2]],
    [r[3][0], 'مشخصات مدیر منابع انسانی برای هماهنگی.', r[3][2]],
    [r[4][0], 'تعداد نیروها را بر اساس مدرک وارد کنید.', r[4][2]],
    ['اطلاعات مالی و تأمین اجتماعی','مدیر مالی و کدهای کارگاه را وارد کنید.', r[5][2]],
    [r[6][0], r[6][1]||'فایل‌های لازم را بارگذاری کنید.', r[6][2]]
  ];
});

assertSame('tx3', f=>{
  const o=f.s.map(s=>[s[0],s[1],s[2].slice()]);
  const s0=o[0][2];
  const upto=k=>{const i=s0.findIndex(x=>x[4]===k);return i>=0?i+1:s0.length;};
  const i1=upto('tx_exec'), i2=upto('tx_tech_email'), i3=upto('tx_commerc');
  const ext=o[5][2];
  f.s=[
    ['عنوان و نحوه اجرای پروژه','عنوان را شفاف بنویسید و فقط یک نوع اجرا را انتخاب کنید.',s0.slice(0,i1)],
    ['فناوری، صنعت هدف و مدیر فنی','دسته فناوری، صنعت هدف و مشخصات مدیر فنی.',s0.slice(i1,i2)],
    ['نوع پروژه، مسئله و خروجی‌ها','مسئله، خروجی قابل تحویل و برنامه تجاری‌سازی.',s0.slice(i2,i3)],
    ['تصاویر و شماتیک محصول','در صورت وجود، تصویر یا شماتیک را بارگذاری کنید.',s0.slice(i3)],
    ['نوآوری، فناوری و آثار ملی','نوآوری نسبت به محصولات خودتان و کشور و اثر ملی.',o[1][2]],
    ['شکست کار و سطح آمادگی فناوری',o[2][1],o[2][2]],
    ['اقلام هزینه‌کرد پروژه',o[3][1],o[3][2]],
    ['ماژول‌ها و مراحل (فقط فناوری اطلاعات)',o[4][1],o[4][2]],
    ['وضعیت مجری بیرونی',o[5][1]||'اگر بخشی از کار بیرون انجام می‌شود این بخش را پر کنید.',ext.slice(0,2)],
    ['رابط‌های فنی مجری و کارفرما','نام و راه‌های تماس رابط‌ها.',ext.slice(2,8)],
    ['فایل‌های مجری بیرونی','پرسشنامه اکسل و مدارک پیوست.',ext.slice(8)],
    ['سایر پیوست‌ها','سایر فایل‌های پشتیبان را اینجا بگذارید.',o[6][2]]
  ];
});

assertSame('tcq', f=>{
  const o=f.s.map(s=>[s[0],s[1],s[2].slice()]);
  const u=o[1][2], c=o[2][2];
  f.s=[
    ['عنوان پروژه و نوع مجری',o[0][1]||'فقط یکی از دو مسیر دانشگاه یا شرکت را پر کنید.',o[0][2]],
    ['مجری دانشگاهی — مشخصات مرکز','فقط اگر نوع مجری همکاری با دانشگاه است.',u.slice(0,4)],
    ['مجری دانشگاهی — فرد مجری و مدارک','نام، مدرک و فایل‌های فرد مجری.',u.slice(4)],
    ['مجری شرکتی — مشخصات شرکت','فقط اگر نوع مجری همکاری با شرکت دانش‌بنیان و فناور است.',c.slice(0,8)],
    ['مجری شرکتی — مدیران و مدارک','مدیرعامل، مدیر فنی و فایل کاتالوگ یا گواهی.',c.slice(8)],
    ['سوابق فنی یا محصولات مجری',o[3][1],o[3][2]],
    ['شرح پروژه پیشنهادی',o[4][1],o[4][2]],
    ['نیروی انسانی کلیدی طرح',o[5][1],o[5][2]],
    ['اقلام هزینه‌کرد طرح',o[6][1],o[6][2]]
  ];
});

assertSame('inv', f=>{
  const o=f.s.map(s=>[s[0],s[1],s[2].slice()]);
  const a=o[1][2];
  const helpFirst=isH(a[0])?1:0;
  const body=a.slice(helpFirst);
  const mid=Math.min(8, Math.ceil(body.length/2));
  const out=[[o[0][0], o[0][1], o[0][2]]];
  const head=helpFirst?[a[0]]: [];
  out.push(['متقاضی و نماینده','نام نماینده و راه‌های تماس برای پیگیری.',[...head, ...body.slice(0,mid)]]);
  out.push(['مجموعه و نوع درخواست','نام مجموعه و جزئیات درخواست.',body.slice(mid)]);
  const rename={
    '۲ — مدیران و اعضای کلیدی':'مدیران و اعضای کلیدی',
    '۳ — شناسنامه پروژه':'شناسنامه پروژه',
    '۴ — راهکار فنی، فناوری و نوآوری':'راهکار فنی، فناوری و نوآوری',
    '۵ — برنامه اجرایی و زمان‌بندی':'برنامه اجرایی و زمان‌بندی',
    '۶ — بازار و تجاری‌سازی':'بازار و تجاری‌سازی',
    '۷ — برآورد مالی و درخواست':'برآورد مالی و درخواست',
    '۸ — مجریان بیرونی و شرکای فنی':'مجریان بیرونی و شرکای فنی',
    '۹ — مجوزها و مالکیت فکری':'مجوزها و مالکیت فکری',
    '۱۰ — ریسک‌ها':'ریسک‌ها',
    '۱۱ — مدارک':'مدارک پیوست',
    '۱۲ — تأیید متقاضی':'تأیید متقاضی'
  };
  for(let i=2;i<o.length;i++){
    const sec=o[i];
    let title=rename[sec[0]]||sec[0].replace(/^[۰-۹0-9]+\s*[—\-–]\s*/,'');
    let help=sec[1]||'اگر موضوعیت ندارد، گزینه یا عبارت «موضوعیت ندارد» را وارد کنید.';
    if(realN(sec)>10){
      const fields=sec[2];
      // split keeping order; prefer ~half
      let cut=Math.ceil(fields.length/2);
      // avoid cutting between help and its field: if fields[cut-1] is h, move cut
      while(cut>1 && isH(fields[cut-1])) cut--;
      out.push([title+' — بخش اول', help, fields.slice(0,cut)]);
      out.push([title+' — بخش دوم', help, fields.slice(cut)]);
    }else out.push([title, help, sec[2]]);
  }
  // manual nicer names for split parts
  f.s=out;
  for(const s of f.s){
    if(s[0]==='شناسنامه پروژه — بخش اول') s[0]='شناسنامه پروژه — عنوان و موضوع';
    if(s[0]==='شناسنامه پروژه — بخش دوم') s[0]='شناسنامه پروژه — وضعیت و زمان';
    if(s[0]==='برآورد مالی و درخواست — بخش اول') s[0]='برآورد مالی و منابع';
    if(s[0]==='برآورد مالی و درخواست — بخش دوم') s[0]='ساختار همکاری و درخواست سرمایه';
  }
});

assertSame('fb3', f=>{
  const labels=[
    ['اطلاعات کارفرما','مشخصات شرکت کارفرما را وارد کنید.'],
    ['اطلاعات پیمانکار (شرکت دانش‌بنیان)','مشخصات پیمانکار دانش‌بنیان را وارد کنید.'],
    ['اطلاعات محصول','نام، کاربرد و وضعیت محصول را بنویسید.'],
    ['دلایل و توجیه درخواست','چرا این مسیر لازم است را توضیح دهید.'],
    ['اطلاعات قرارداد پیشنهادی','مبالغ و شرایط قرارداد را وارد کنید.']
  ];
  f.s=f.s.map((s,i)=>[labels[i][0], s[1]||labels[i][1], s[2]]);
});

function constName(v){for(const [k,val] of Object.entries(CONSTS)) if(val===v) return k; return null;}
function ser(v){
  if(v===null)return 'null';
  if(typeof v==='string'){const c=constName(v);return c||JSON.stringify(v);}
  if(typeof v==='number'||typeof v==='boolean')return String(v);
  if(Array.isArray(v)) return '['+v.map(ser).join(',')+']';
  if(typeof v==='object') return '{'+Object.keys(v).map(k=>(/^[a-zA-Z_]\w*$/.test(k)?k:JSON.stringify(k))+':'+ser(v[k])).join(',')+'}';
  return String(v);
}

const ids=['fo_epc','fo_prod','fo_inv','regs2','pfac','kbmain','kbsup','tx3','tcq','inv','fb3'].sort((a,b)=>b.length-a.length);
let out=formsCode;
for(const id of ids){
  // word-boundary: avoid matching inv inside fo_inv
  const re=new RegExp('(?:^|[\\n,])('+id+'):\\{');
  const m=out.match(re);
  const start=m? m.index+m[0].indexOf(id) : -1;
  if(start<0){console.error('missing',id);process.exit(1);}
  let i=out.indexOf('{',start), depth=0, end=-1;
  for(let j=i;j<out.length;j++){
    if(out[j]==='{')depth++;
    else if(out[j]==='}'){depth--;if(!depth){end=j;break;}}
  }
  let end2=end+1; if(out[end2]===',')end2++;
  const replacement=id+':{t:'+ser(FORMS[id].t)+',s:'+ser(FORMS[id].s)+'},';
  out=out.slice(0,start)+replacement+out.slice(end2);
}
fs.writeFileSync('src/forms.js',out);

// verify reload
const FORMS2=(new Function(out+'\nreturn FORMS;'))();
const OLD=(new Function(formsCode+'\nreturn FORMS;'))();
for(const id of ids){
  const a=flat(FORMS2[id]).join('\n');
  const b=flat(OLD[id]).join('\n');
  if(a!==b){console.error('reload drift',id);process.exit(1);}
  console.log('reload ok',id,'secs',FORMS2[id].s.length);
}
console.log('ALL OK');
