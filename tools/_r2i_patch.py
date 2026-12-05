from pathlib import Path
p = Path("src/forms.js")
t = p.read_text(encoding="utf-8")
a = "['کدملی مدیرعامل','nid','','*','',"
b = "['کدملی مدیرعامل','nid','','*','ceo_nid',"
c = "['کد ملی مدیر فنی پروژه','nid','','*','',"
d = "['کد ملی مدیر فنی پروژه','nid','','*','tech_nid',"
if a not in t or c not in t:
    raise SystemExit("targets missing")
t = t.replace(a, b, 1).replace(c, d, 1)
p.write_text(t, encoding="utf-8")
print("tcq keys patched")
