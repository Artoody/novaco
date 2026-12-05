# -*- coding: utf-8 -*-
"""Parse tb column headers with Agent 2 splitter rules; write audit table."""
from pathlib import Path
import re, json

# Evaluate forms.js constants + FORMS via node for accurate strings
import subprocess
js = r"""
const fs=require('fs');
const src=fs.readFileSync('src/forms.js','utf8');
const g=new Function(src+'return {FORMS,DEGREE,DEGREE_FAC};')();
const out=[];
for(const [fid,form] of Object.entries(g.FORMS)){
  for(const sec of form.s||[]){
    for(const fld of (sec[2]||[])){
      if(fld[1]!=='tb') continue;
      const spec=fld[2]||{};
      out.push({form:fid,key:fld[4]||'',label:fld[0],c:spec.c||'',rl:spec.rl||''});
    }
  }
}
process.stdout.write(JSON.stringify(out));
"""
raw = subprocess.check_output(['node', '-e', js], cwd=str(Path(__file__).resolve().parents[1]))
tables = json.loads(raw.decode('utf-8'))

TYPE_RE = re.compile(r'::(s|f|d|n|yn|t)(?:=|$)')

def parse_cols(header: str):
    """Agent 2 rule: ::s= options continue until next segment containing ::."""
    if not header:
        return []
    parts = header.split('|')
    cols = []
    i = 0
    while i < len(parts):
        p = parts[i]
        m = re.search(r'::(s|f|d|n|yn|t)(=.*)?$', p)
        # type may appear mid-string after label: label::s=opt  OR label::s= first then more opts
        if '::s=' in p:
            label, _, rest = p.partition('::s=')
            opts = [rest] if rest != '' else []
            i += 1
            while i < len(parts) and '::' not in parts[i]:
                opts.append(parts[i])
                i += 1
            cols.append({'label': label, 'type': 's', 'opts': opts, 'raw': p})
            continue
        tm = re.search(r'^(.*?)::(f|d|n|yn|t)$', p)
        if tm:
            cols.append({'label': tm.group(1), 'type': tm.group(2), 'opts': None, 'raw': p})
            i += 1
            continue
        # untyped
        cols.append({'label': p, 'type': None, 'opts': None, 'raw': p})
        i += 1
    return cols

lines = ['# TB column scan (Agent 2 splitter)', '']
problems = []
for t in tables:
    cols = parse_cols(t['c'])
    labels = [c['label'] for c in cols]
    # intended: if any ::s= was used, after the select every col should have a type until end... 
    # check swallowed: option equals a later intended title pattern
    # problem: untyped column appears AFTER a select in the raw header (naive split by | then look)
    after_s = False
    for c in cols:
        if c['type'] == 's':
            after_s = True
            # options should not equal common column titles that follow
            for o in (c['opts'] or []):
                if o in ('رشته', 'دانشگاه', 'کشور', 'شهر', 'شماره همراه', 'ایمیل', 'سمت', 'رشته تحصیلی', 'نوع همکاری', 'رایانامه', 'کد پستی', 'مقیاس', 'مرحله', 'خروجی نهایی'):
                    problems.append(f"{t['form']}/{t['key']}: select opts swallowed '{o}'")
            continue
        if after_s and c['type'] is None:
            problems.append(f"{t['form']}/{t['key']}: untyped '{c['label']}' after ::s=")
        if c['type'] is not None:
            pass  # typed col after s is fine; after_s can stay True but untyped still bad
    # also: any option string equals a column label in same table
    all_labels = set(labels)
    for c in cols:
        if c['type'] == 's':
            for o in (c['opts'] or []):
                if o in all_labels and o != c['label']:
                    problems.append(f"{t['form']}/{t['key']}: option '{o}' equals column title")

    lines.append(f"## {t['form']} / `{t['key'] or '(no key)'}` — {t['label']}")
    lines.append(f"- raw `c`: `{t['c']}`")
    lines.append(f"- parsed count: **{len(cols)}**")
    for j, c in enumerate(cols, 1):
        if c['type'] == 's':
            lines.append(f"  {j}. `{c['label']}` ::s opts={c['opts']}")
        elif c['type']:
            lines.append(f"  {j}. `{c['label']}` ::{c['type']}")
        else:
            lines.append(f"  {j}. `{c['label']}` (plain)")
    lines.append('')

lines.append('## Problems')
if problems:
    lines.extend(f'- {p}' for p in problems)
else:
    lines.append('- none')

out = Path('docs/_tb_scan_r2f.md')
out.write_text('\n'.join(lines), encoding='utf-8')
Path('docs/_tb_scan_r2f_problems.txt').write_text('\n'.join(problems) or 'none', encoding='utf-8')
print('tables', len(tables), 'problems', len(problems))
