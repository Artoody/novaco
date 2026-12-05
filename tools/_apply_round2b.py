# -*- coding: utf-8 -*-
"""Apply Agent 1 round2b patches to forms.js / flows.js / doc.html / .gitignore"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
forms_path = ROOT / 'src' / 'forms.js'
flows_path = ROOT / 'src' / 'flows.js'
doc_path = ROOT / 'src' / 'doc.html'
gitignore = ROOT / '.gitignore'
frag_path = ROOT / 'docs' / '_round2b-fragment.js'

IR = {
'آذربایجان شرقی':['تبریز','مراغه','مرند','میانه','اهر'],
'آذربایجان غربی':['ارومیه','خوی','مهاباد','بوکان','میاندوآب'],
'اردبیل':['اردبیل','پارس‌آباد','مشگین‌شهر','خلخال'],
'اصفهان':['اصفهان','کاشان','خمینی‌شهر','نجف‌آباد','شاهین‌شهر'],
'البرز':['کرج','فردیس','نظرآباد','ساوجبلاغ'],
'ایلام':['ایلام','دهلران','ایوان','آبدانان'],
'بوشهر':['بوشهر','برازجان','کنگان','عسلویه','جم'],
'تهران':['تهران','اسلامشهر','شهریار','قدس','ملارد','پاکدشت','ری'],
'چهارمحال و بختیاری':['شهرکرد','بروجن','فارسان','لردگان'],
'خراسان جنوبی':['بیرجند','قائن','فردوس','طبس'],
'خراسان رضوی':['مشهد','نیشابور','سبزوار','تربت‌حیدریه','قوچان'],
'خراسان شمالی':['بجنورد','شیروان','اسفراین'],
'خوزستان':['اهواز','آبادان','دزفول','ماهشهر','خرمشهر','اندیمشک'],
'زنجان':['زنجان','ابهر','خرمدره'],
'سمنان':['سمنان','شاهرود','دامغان','گرمسار'],
'سیستان و بلوچستان':['زاهدان','چابهار','ایرانشهر','زابل'],
'فارس':['شیراز','مرودشت','جهرم','فسا','کازرون','لار'],
'قزوین':['قزوین','تاکستان','الوند'],
'قم':['قم'],
'کردستان':['سنندج','سقز','بانه','مریوان'],
'کرمان':['کرمان','رفسنجان','جیرفت','سیرجان','بم'],
'کرمانشاه':['کرمانشاه','اسلام‌آباد غرب','سنقر'],
'کهگیلویه و بویراحمد':['یاسوج','دوگنبدان','دهدشت'],
'گلستان':['گرگان','گنبد کاووس','بندر ترکمن','علی‌آباد'],
'گیلان':['رشت','بندرانزلی','لاهیجان','لنگرود','تالش'],
'لرستان':['خرم‌آباد','بروجرد','دورود','الیگودرز'],
'مازندران':['ساری','بابل','آمل','قائم‌شهر','چالوس','تنکابن'],
'مرکزی':['اراک','ساوه','خمین','محلات'],
'هرمزگان':['بندرعباس','میناب','قشم','کیش','بندر لنگه'],
'همدان':['همدان','ملایر','نهاوند','تویسرکان'],
'یزد':['یزد','میبد','اردکان','بافق'],
}

def esc(s):
    return s.replace('\\', '\\\\').replace("'", "\\'")

flat = sorted({c for vv in IR.values() for c in vv})
prov = '|'.join(IR.keys())
cities_all = '|'.join(esc(c) for c in flat)

ir_lines = ['const IR_CITY={']
for k, v in IR.items():
    ir_lines.append(" '%s':[%s]," % (esc(k), ','.join("'%s'" % esc(c) for c in v)))
ir_lines.append('};')
ir_block = '\n'.join(ir_lines) + "\nconst CITIES_ALL='%s';\n" % cities_all
ir_block += "const DEP_OPTS={reg_city:'reg_province',hq_city:'hq_province',use_city:'use_province'}; // Agent 2: city options = IR_CITY[value of controlling key]; until then use CITIES_ALL\n"

# rebuild FO forms from fragment if present, else from gen logic in same file
frag = frag_path.read_text(encoding='utf-8')
# fragment starts with IR_CITY — strip that, keep fo_* only
idx = frag.find('fo_epc:')
if idx < 0:
    raise SystemExit('fo_epc missing in fragment')
fo_block = frag[idx:].rstrip() + '\n'
# ensure commas between fo_* object literals
for name in ('fo_epc', 'fo_prod', 'fo_inv'):
    # close of object before next form or end: "}\n\nfo_" or final "}"
    pass
import re as _re
fo_block = _re.sub(r'\n\}\n\n(fo_)', r'\n},\n\n\1', fo_block)
if not fo_block.rstrip().endswith(','):
    fo_block = fo_block.rstrip() + ',\n'

# —— regs2 (registration step 2; was kbsup)
regs2 = r"""// —— A1/A2 registration step 2 (Agent 2: point s2gate at regs2, not kbsup) — اصلاحات ثبت نام شرکتهای تابعه.pdf الف–ن
regs2:{t:'ثبت‌نام — مرحله ۲: اطلاعات شرکت',s:[
 ['اطلاعات ثبتی شرکت',null,[
  ['شناسه ملی','t','','*','nat_id'],['شماره ثبت','t','','*','reg_no'],['کد اقتصادی','t','','*','eco_code'],
  ['نوع حقوقی','s',LEGAL,'*','legal_type'],['سرمایه ثبتی (ریال)','rl','','*','capital'],['تاریخ ثبت','d','','*','reg_date'],
  ['استان محل ثبت','s',PROV,'*','reg_province'],['شهر محل ثبت','s',CITIES_ALL,'*','reg_city'], // dep→reg_province via DEP_OPTS
  ['استان دفتر مرکزی','s',PROV,'*','hq_province'],['شهر دفتر مرکزی','s',CITIES_ALL,'*','hq_city'], // dep→hq_province
  ['آدرس دفتر مرکزی','ta','','*w','address'],
  ['کد پستی دفتر مرکزی','t','','*','postal'],['تلفن دفتر مرکزی','t','','*','phone'],['وب‌سایت','t','','','website'],['نوع استقرار','s','مالک|استیجاری','*','settle_type']]],
 ['مدیرعامل','قبل از هیئت مدیره؛ مدرک تحصیلی از فهرست.',[['مدیرعامل','tb',{c:'نام و نام خانوادگی|ملیت|کد ملی یا شماره گذرنامه|تاریخ تولد|مدرک تحصیلی|شماره همراه|ایمیل',r:1},'*w','ceo']]],
 ['اعضای هیئت مدیره','مدرک تحصیلی: '+DEGREE,[['اعضا','tb',{c:'نام و نام خانوادگی|ملیت|کد ملی|نوع عضویت|مدرک تحصیلی|شماره همراه',r:3},'*w','board']]],
 ['نفرات تحقیق و توسعه','رشته تحصیلی و آخرین مدرک تحصیلی؛ مدرک از فهرست: '+DEGREE,[['نفرات','tb',{c:'نام و نام خانوادگی|کد ملی|ملیت|رشته تحصیلی|آخرین مدرک تحصیلی|سمت|شماره همراه',r:3},'*w','rd_staff']]]]},
"""

# —— kbmain Form 1 = product table (kb-form-1.docx)
kbmain = r"""// —— E Form 1 (kb-form-1.docx) — محصول/خدمت؛ چند محصول با ردیف‌های جدول
kbmain:{t:'فرم ۱ — کالا / خدمات دانش‌بنیان',s:[
 ['کالا / خدمات','اگر بیش از یک محصول یا خدمت دارید، برای هر کدام یک ردیف اضافه کنید (دکمه اضافه کردن ردیف — موتور).',[
  ['محصولات و خدمات','tb',{c:'نام کالا/خدمات دانش‌بنیان|نام‌های تجاری|شرح محصول و کاربرد|مشخصات فنی (کمّی، بدون جملات کلی)|پیچیدگی فنی محصول ناشی از چیست؟|میزان درآمد (ریال) از فروش کالا، دانش فنی و خدمات بر اساس آخرین اظهارنامه|صادرات در سال مالی گذشته (بله/خیر)',r:2},'*w','kb_products']]]]},
"""

# —— kbsup Form 2 = company details (kb-form-2.docx); shared keys prefilled by repository
kbsup = r"""// —— E Form 2 (kb-form-2.docx) — مشخصات شرکت؛ کلیدهای مشترک از مخزن پر می‌شوند
kbsup:{t:'فرم ۲ — مشخصات شرکت (اطلاعات تکمیلی)',s:[
 ['مشخصات کلی','فیلدهای دارای کلید مشترک در صورت وجود در مخزن از پیش پر می‌شوند.',[
  ['شناسه ملی شرکت','t','','*','nat_id'],['نام شرکت','t','','*','co_name'],['پست الکترونیک','e','','*','email'],
  ['شماره تلفن همراه مدیرعامل','m','','*','ceo_mob'],['کد ملی مالک تلفن همراه','nid','','*','ceo_mob_nid'],['تاریخ تولد مالک تلفن همراه','d','','*','ceo_mob_dob'],
  ['اکانت در سامانه دانش‌بنیان','s','دارد|ندارد','*','kb_account'],
  ['نوع حقوقی','s',LEGAL,'*','legal_type'],['شماره ثبت شرکت','t','','*','reg_no'],['تاریخ ثبت شرکت','d','','*','reg_date'],
  ['استان محل ثبت','s',PROV,'*','reg_province'],['شهر محل ثبت','s',CITIES_ALL,'*','reg_city'],
  ['وبگاه','t','','','website'],['رایانامه','e','','','mail2'],
  ['نام رابط شرکت','t','','*','liaison_name'],['شماره همراه رابط شرکت','m','','*','liaison_mob']]],
 ['محل استقرار','لازم است تمامی محل‌های استقرار شرکت شامل دفاتر، کارگاه‌ها، آزمایشگاه‌ها و … ثبت شوند.',[
  ['محل‌ها','tb',{c:'نوع محل|محل استقرار|استان|شهر|شماره تماس|نوع مالکیت|نوع محل استقرار|تاریخ شروع|تاریخ پایان|کد پستی',r:3},'*w','locations']]],
 ['سهامداران','۱) لازم است شرکت ۱۰۰ درصد سهامداران خود را اعلام کند. ۲) سهامداران با کمتر از ۵٪ سهام را می‌توانید به‌صورت «مجموع سهام‌های کمتر از ۵ درصد» وارد کنید.',[
  ['سهامداران','tb',{c:'نوع سهامدار|نام سهامدار|کد/شناسه ملی/فراگیر|ملیت|درصد سهام',r:3},'*w','shareholders']]],
 ['کارکنان شرکت',null,[
  ['کارکنان','tb',{c:'نام|نام خانوادگی|کد ملی|سمت|شماره موبایل|مدرک تحصیلی|رشته تحصیلی|نوع همکاری|رایانامه',r:3},'*w','staff']]],
 ['مشخصات مدیر منابع انسانی شرکت',null,[
  ['نام و نام خانوادگی','t','','*','hr_name'],['کد ملی','nid','','*','hr_nid'],['شماره تلفن همراه','m','','*','hr_mob']]],
 ['منابع انسانی موجود',null,[
  ['منابع انسانی','tb',{c:'تعداد پرسنل تمام وقت|تعداد پرسنل نیمه وقت',rl:'دکتری|کارشناسی ارشد|کارشناسی|کاردانی|دیپلم و زیر دیپلم'},'*w','hr_counts']]],
 ['اطلاعات مالی',null,[
  ['نام و نام خانوادگی مدیر مالی','t','','*','fin_name'],['کد ملی مدیر مالی','nid','','*','fin_nid'],['شماره همراه مدیر مالی','m','','*','fin_mob'],
  ['آیا شرکت تاکنون اظهارنامه مالیاتی خود را به سازمان امور مالیاتی ارائه داده است؟','y',YN,'*','tax_decl'],
  ['پایان سال مالی — ماه','t','','','fy_month'],['پایان سال مالی — روز','t','','','fy_day'],['کد اقتصادی','t','','','eco_code'],
  ['کد کارگاه‌های شرکت در تأمین اجتماعی','tb',{c:'کد کارگاه',r:3},'w','ss_workshops'],
  ['شعب تأمین اجتماعی شرکت','تمام شعبی که از آن‌ها فهرست بیمه رد می‌شود.',[['شعب','tb',{c:'شعبه',r:5},'w','ss_branches']]]]],
 ['پیوست‌ها',null,[
  ['آخرین اظهارنامه مالیاتی ارائه‌شده (دارای کد رهگیری)','f','','*','tax_return'],
  ['تصاویر کالا / خدمت','fm','','*','product_imgs'],
  ['اقرارنامه (فایل Word جداگانه ارسال می‌گردد)','f','','*','affidavit'],
  ['لیست سهامداران لایه دوم','f','','','shareholders_l2']]]]},
"""

# Fix nested structure bug in financial section — ss_branches was wrongly nested
kbsup = r"""// —— E Form 2 (kb-form-2.docx) — مشخصات شرکت؛ کلیدهای مشترک از مخزن پر می‌شوند
kbsup:{t:'فرم ۲ — مشخصات شرکت (اطلاعات تکمیلی)',s:[
 ['مشخصات کلی','فیلدهای دارای کلید مشترک در صورت وجود در مخزن از پیش پر می‌شوند.',[
  ['شناسه ملی شرکت','t','','*','nat_id'],['نام شرکت','t','','*','co_name'],['پست الکترونیک','e','','*','email'],
  ['شماره تلفن همراه مدیرعامل','m','','*','ceo_mob'],['کد ملی مالک تلفن همراه','nid','','*','ceo_mob_nid'],['تاریخ تولد مالک تلفن همراه','d','','*','ceo_mob_dob'],
  ['اکانت در سامانه دانش‌بنیان','s','دارد|ندارد','*','kb_account'],
  ['نوع حقوقی','s',LEGAL,'*','legal_type'],['شماره ثبت شرکت','t','','*','reg_no'],['تاریخ ثبت شرکت','d','','*','reg_date'],
  ['استان محل ثبت','s',PROV,'*','reg_province'],['شهر محل ثبت','s',CITIES_ALL,'*','reg_city'],
  ['وبگاه','t','','','website'],['رایانامه','e','','','mail2'],
  ['نام رابط شرکت','t','','*','liaison_name'],['شماره همراه رابط شرکت','m','','*','liaison_mob']]],
 ['محل استقرار','لازم است تمامی محل‌های استقرار شرکت شامل دفاتر، کارگاه‌ها، آزمایشگاه‌ها و … ثبت شوند.',[
  ['محل‌ها','tb',{c:'نوع محل|محل استقرار|استان|شهر|شماره تماس|نوع مالکیت|نوع محل استقرار|تاریخ شروع|تاریخ پایان|کد پستی',r:3},'*w','locations']]],
 ['سهامداران','۱) لازم است شرکت ۱۰۰ درصد سهامداران خود را اعلام کند. ۲) سهامداران با کمتر از ۵٪ سهام را می‌توانید به‌صورت «مجموع سهام‌های کمتر از ۵ درصد» وارد کنید.',[
  ['سهامداران','tb',{c:'نوع سهامدار|نام سهامدار|کد/شناسه ملی/فراگیر|ملیت|درصد سهام',r:3},'*w','shareholders']]],
 ['کارکنان شرکت',null,[
  ['کارکنان','tb',{c:'نام|نام خانوادگی|کد ملی|سمت|شماره موبایل|مدرک تحصیلی|رشته تحصیلی|نوع همکاری|رایانامه',r:3},'*w','staff']]],
 ['مشخصات مدیر منابع انسانی شرکت',null,[
  ['نام و نام خانوادگی','t','','*','hr_name'],['کد ملی','nid','','*','hr_nid'],['شماره تلفن همراه','m','','*','hr_mob']]],
 ['منابع انسانی موجود',null,[
  ['منابع انسانی','tb',{c:'تعداد پرسنل تمام وقت|تعداد پرسنل نیمه وقت',rl:'دکتری|کارشناسی ارشد|کارشناسی|کاردانی|دیپلم و زیر دیپلم'},'*w','hr_counts']]],
 ['اطلاعات مالی',null,[
  ['نام و نام خانوادگی مدیر مالی','t','','*','fin_name'],['کد ملی مدیر مالی','nid','','*','fin_nid'],['شماره همراه مدیر مالی','m','','*','fin_mob'],
  ['آیا شرکت تاکنون اظهارنامه مالیاتی خود را به سازمان امور مالیاتی ارائه داده است؟','y',YN,'*','tax_decl'],
  ['پایان سال مالی — ماه','t','','','fy_month'],['پایان سال مالی — روز','t','','','fy_day'],['کد اقتصادی','t','','','eco_code'],
  ['کد کارگاه‌های شرکت در تأمین اجتماعی','tb',{c:'کد کارگاه',r:3},'w','ss_workshops'],
  ['شعب تأمین اجتماعی شرکت','tb',{c:'شعبه',r:5},'w','ss_branches']]],
 ['پیوست‌ها','اقرارنامه به‌صورت فایل Word جداگانه ارسال می‌گردد.',[
  ['آخرین اظهارنامه مالیاتی ارائه‌شده (دارای کد رهگیری)','f','','*','tax_return'],
  ['تصاویر کالا / خدمت','fm','','*','product_imgs'],
  ['اقرارنامه','f','','*','affidavit'],
  ['لیست سهامداران لایه دوم','f','','','shareholders_l2']]]]},
"""

fo0 = r"""// —— D foresight: type-only step (also reachable via fore flow dec); keep fo1 alias for fill-score lists
fo0:{t:'انتخاب نوع شرکت برای آینده‌پژوهی',s:[['',null,[['نوع شرکت','r','EPC|تولیدی|سرمایه‌گذاری','*w','fore_type']]]]},
fo1:{t:'پرسشنامه آینده‌پژوهی (legacy alias — use fo_epc / fo_prod / fo_inv)',s:[['',null,[['نوع شرکت','r','EPC|تولیدی|سرمایه‌گذاری','*w','fore_type']]]]},
"""

text = forms_path.read_text(encoding='utf-8')

# 1) Replace PROV const and inject IR_CITY block after it (idempotent)
if 'const IR_CITY=' not in text:
    old_prov_line = None
    for line in text.splitlines():
        if line.startswith('const PROV='):
            old_prov_line = line
            break
    if not old_prov_line:
        raise SystemExit('PROV not found')
    new_prov = "const PROV='%s';\n" % prov + ir_block
    text = text.replace(old_prov_line + '\n', new_prov, 1)
else:
    # refresh PROV line only
    text = re.sub(r"const PROV='[^']*';", "const PROV='%s';" % prov, text, count=1)

# 2) Replace kbsup (registration) with regs2
# Prefer comment-anchored match; fall back to key + rd_staff end marker
m = re.search(r"// —— A1/A2 step-2[\s\S]*?kbsup:\{[\s\S]*?'rd_staff'\]\]\]\]\},", text)
if not m:
    m = re.search(r"\nkbsup:\{[\s\S]*?'rd_staff'\]\]\]\]\},", text)
if not m:
    raise SystemExit('old kbsup (regs) not found')
# keep leading newline from match if present
prefix = '\n' if m.group(0).startswith('\n') or not text[:m.start()].endswith('\n') else ''
start = m.start() + (1 if m.group(0).startswith('\n') else 0)
text = text[:start] + regs2 + text[m.end():]

# 3) Replace kbmain
m = re.search(r"kbmain:\{t:.*?kbfinal:", text, re.S)
if not m:
    raise SystemExit('kbmain not found')
# keep kbfinal start
kbmain_end = text.find("kbup:", m.start())
if kbmain_end < 0:
    raise SystemExit('kbup after kbmain not found')
text = text[:m.start()] + kbmain + kbsup + text[kbmain_end:]

# 4) Replace fo1 block with fo0/fo1 + fo_epc/fo_prod/fo_inv
m = re.search(r"// —— D foresight:.*?fo1docs:", text, re.S)
if not m:
    m = re.search(r"fo1:\{t:.*?fo1docs:", text, re.S)
if not m:
    raise SystemExit('fo1 block not found')
if not fo_block.rstrip().endswith(','):
    fo_block = fo_block.rstrip() + ',\n'
text = text[:m.start()] + fo0 + fo_block + 'fo1docs:' + text[m.end():]

# 5) City fields elsewhere: free text → CITIES_ALL select where keys match
text = text.replace("['شهر محل ثبت','t','','*','reg_city']", "['شهر محل ثبت','s',CITIES_ALL,'*','reg_city']")
text = text.replace("['شهر دفتر مرکزی','t','','*','hq_city']", "['شهر دفتر مرکزی','s',CITIES_ALL,'*','hq_city']")
text = text.replace("['شهر محل کاربرد','t','','*','use_city']", "['شهر محل کاربرد','s',CITIES_ALL,'*','use_city']")

forms_path.write_text(text, encoding='utf-8')
print('forms.js updated', forms_path.stat().st_size)

# —— flows.js fore + kbp titles already ok; update fore
flows = flows_path.read_text(encoding='utf-8')
old_fore = """fore:{t:'آینده‌پژوهی',d:'انتخاب نوع (EPC / تولیدی / سرمایه‌گذاری)، پرسشنامه، جلسه، پژوهش و تحویل. متن کامل پرسشنامه‌های Word سه‌گانه در مخزن موجود نیست.',st:[
 ['o1','u','form','تکمیل پرسشنامه آینده‌پژوهی',{f:'fo1'}],
 ['o2','n','meet','جلسه تکمیلی با نمایندگان شرکت'],
 ['o2b','n','dec','نتیجه جلسه',{o:[['تأیید — ادامه پژوهش','o3'],['رد — بازگشت برای تکمیل/اصلاح مدارک','o1docs']]}],
 ['o1docs','u','form','تکمیل یا اصلاح مدارک',{f:'fo1docs'}],
 ['o1docs2','n','dec','بررسی مدارک اصلاح‌شده',{o:[['تأیید — ادامه','o3'],['نیاز به اصلاح دوباره','o1docs']]}],
 ['o3','n','do','پژوهش و تدوین سند توسط تیم نواکو'],
 ['o4','n','form','تحویل سند آینده‌پژوهی و نقشه راه',{f:'rep'}],
 ['xok','-','end','نتیجه تحویل شد']]},"""

new_fore = """fore:{t:'آینده‌پژوهی',d:'انتخاب نوع شرکت (EPC / تولیدی / سرمایه‌گذاری)، سپس پرسشنامه اختصاصی همان نوع (متن کامل Word)، جلسه، پژوهش و تحویل.',st:[
 ['o0','u','dec','نوع شرکت شما کدام است؟',{o:[['EPC','o_epc'],['تولیدی','o_prod'],['سرمایه‌گذاری','o_inv']]}],
 ['o_epc','u','form','پرسشنامه آینده‌پژوهی — EPC',{f:'fo_epc',next:'o2'}],
 ['o_prod','u','form','پرسشنامه آینده‌پژوهی — تولیدی',{f:'fo_prod',next:'o2'}],
 ['o_inv','u','form','پرسشنامه آینده‌پژوهی — سرمایه‌گذاری',{f:'fo_inv',next:'o2'}],
 ['o2','n','meet','جلسه تکمیلی با نمایندگان شرکت'],
 ['o2b','n','dec','نتیجه جلسه',{o:[['تأیید — ادامه پژوهش','o3'],['رد — بازگشت برای تکمیل/اصلاح مدارک','o1docs']]}],
 ['o1docs','u','form','تکمیل یا اصلاح مدارک',{f:'fo1docs'}],
 ['o1docs2','n','dec','بررسی مدارک اصلاح‌شده',{o:[['تأیید — ادامه','o3'],['نیاز به اصلاح دوباره','o1docs']]}],
 ['o3','n','do','پژوهش و تدوین سند توسط تیم نواکو'],
 ['o4','n','form','تحویل سند آینده‌پژوهی و نقشه راه',{f:'rep'}],
 ['xok','-','end','نتیجه تحویل شد']]},"""

if old_fore not in flows:
    raise SystemExit('fore block not found exactly')
flows = flows.replace(old_fore, new_fore)

# kbp step titles — already say فرم ۱ / فرم ۲; tighten descriptions
flows = flows.replace(
 "['k4','u','form','تکمیل فرم ۱ (فرم اصلی) روی پلتفرم',{f:'kbmain'}]",
 "['k4','u','form','تکمیل فرم ۱ — کالا/خدمات دانش‌بنیان',{f:'kbmain'}]")
flows = flows.replace(
 "['k7','u','form','تکمیل فرم ۲ (اطلاعات تکمیلی) روی پلتفرم',{f:'kbsup'}]",
 "['k7','u','form','تکمیل فرم ۲ — مشخصات شرکت',{f:'kbsup'}]")
flows = flows.replace(
 "kbp:{t:'مسیر دانش‌بنیان شدن',d:'جلسه، فرم ۱ و ۲ روی سایت، ثبت در سامانه معاونت علمی و چرخه تیکت. رد در جلسه اول مانع درخواست بعدی نیست.'",
 "kbp:{t:'مسیر دانش‌بنیان شدن',d:'جلسه، فرم ۱ (محصول/خدمت) و فرم ۲ (مشخصات شرکت) روی سایت، ثبت در سامانه معاونت علمی و چرخه تیکت. رد در جلسه اول مانع درخواست بعدی نیست.'")

flows_path.write_text(flows, encoding='utf-8')
print('flows.js updated')

# —— doc.html foresight + kb bullets
doc = doc_path.read_text(encoding='utf-8')
doc = doc.replace(
 '<li><b>آینده‌پژوهی:</b> انتخاب نوع شرکت، پرسشنامه و مدارک، جلسه؛ در صورت رد جلسه بازگشت برای تکمیل مدارک؛ سپس پژوهش و تحویل سند. (متن کامل سه پرسشنامه Word هنوز به مخزن اضافه نشده.)</li>',
 '<li><b>آینده‌پژوهی:</b> انتخاب نوع شرکت (EPC / تولیدی / سرمایه‌گذاری)، سپس پرسشنامه کامل همان نوع با مقدمه، اسناد، سؤالات و نمایندگان؛ جلسه؛ در صورت رد جلسه بازگشت برای تکمیل مدارک؛ سپس پژوهش و تحویل سند.</li>')
doc = doc.replace(
 '<li><b>مسیر دانش‌بنیان:</b> جلسه (رد مانع درخواست بعدی نیست) → شرکت فرم ۱ را روی سایت پر می‌کند → بررسی نواکو → فرم ۲ روی سایت → بررسی → ورود به سامانه معاونت علمی (با تاریخ) → چرخه تیکت تا نتیجه نهایی تأیید/رد با تاریخ.</li>',
 '<li><b>مسیر دانش‌بنیان:</b> جلسه (رد مانع درخواست بعدی نیست) → فرم ۱ کالا/خدمات دانش‌بنیان (جدول قابل تکرار) → بررسی نواکو → فرم ۲ مشخصات شرکت (از Word، با کلیدهای مشترک مخزن) → بررسی → ورود به سامانه معاونت علمی (با تاریخ) → چرخه تیکت تا نتیجه نهایی تأیید/رد با تاریخ.</li>')
doc = doc.replace(
 '<li>سه پرسشنامه Word آینده‌پژوهی (EPC / تولیدی / سرمایه‌گذاری) در `docs/` نیستند — متن کامل اختصاصی هر نوع را نمی‌توان جایگزین کرد.</li>\n',
 '')
doc_path.write_text(doc, encoding='utf-8')
print('doc.html updated')

# —— gitignore
gi = gitignore.read_text(encoding='utf-8') if gitignore.exists() else ''
if 'docs/_pdf-pages/' not in gi:
    if not gi.endswith('\n'):
        gi += '\n'
    gi += 'docs/_pdf-pages/\n'
    gitignore.write_text(gi, encoding='utf-8')
    print('gitignore updated')
else:
    print('gitignore already has docs/_pdf-pages/')

print('DONE')
