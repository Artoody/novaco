# -*- coding: utf-8 -*-
"""List shared keys that appear in more than one form (expected for repository)."""
from pathlib import Path
import re, collections
text = Path('src/forms.js').read_text(encoding='utf-8')
# crude: find form blocks formId:{t:
forms = re.findall(r"\n([a-z][a-z0-9_]*):\{t:", text)
# extract keys: ,'key'] or ,'key',"showIf
key_re = re.compile(r",'([a-z][a-z0-9_]*)'(?:,\"[^\"]*\")?\]")
# Better parse per form section
parts = re.split(r"\n(?=[a-z][a-z0-9_]*:\{t:)", text)
by_key = collections.defaultdict(list)
for part in parts:
    m = re.match(r"([a-z][a-z0-9_]*):\{t:", part)
    if not m:
        continue
    fid = m.group(1)
    # field tuples end with ,'key'] or ,'key',"show"]
    for km in re.finditer(r"\['(?:[^'\\]|\\.)*','(?:[^'\\]|\\.)*',(?:\{[^}]*\}|'(?:[^'\\]|\\.)*'),'(?:[^'\\]|\\.)*','([a-z][a-z0-9_]*)'", part):
        by_key[km.group(1)].append(fid)
# also simpler: ,'key']
for part in parts:
    m = re.match(r"([a-z][a-z0-9_]*):\{t:", part)
    if not m:
        continue
    fid = m.group(1)
    for km in re.finditer(r",'([a-z][a-z0-9_]*)'(?:,\"[^\"]*\")?\]", part):
        k = km.group(1)
        if k in ('w', 'b', 'wb', 'bw') or len(k) < 2:
            continue
        if fid not in by_key[k]:
            by_key[k].append(fid)

lines = ['# Shared-key audit (forms.js)', 'Keys used in 2+ forms (prefill expected):', '']
multi = {k: v for k, v in sorted(by_key.items()) if len(set(v)) >= 2}
for k, v in multi.items():
    lines.append(f'- `{k}`: {", ".join(sorted(set(v)))}')
lines.append('')
lines.append(f'Total multi-form keys: {len(multi)}')
# potential duplicates that look like same concept different keys
lines.append('')
lines.append('## Possible alias / duplicate concepts (manual)')
aliases = [
    ('co_name vs name', ['co_name', 'name']),
    ('email vs mail vs mail2 vs rd_mail', ['email', 'mail', 'mail2', 'rd_mail', 'liaison_mail']),
    ('mob vs rd_mob vs liaison_mob vs ceo_mob', ['mob', 'rd_mob', 'liaison_mob', 'ceo_mob', 'mob2']),
    ('phone vs tech_phone', ['phone', 'tech_phone', 'rep_phone']),
]
for title, keys in aliases:
    present = {k: by_key.get(k, []) for k in keys if k in by_key}
    lines.append(f'- {title}: ' + ', '.join(f'{k}→{v}' for k, v in present.items()))

Path('docs/_r2c_shared_keys.txt').write_text('\n'.join(lines), encoding='utf-8')
print('multi', len(multi))
