# -*- coding: utf-8 -*-
"""Append accepted file types to upload field labels that do not already name a format."""
import re
from pathlib import Path
p = Path("src/forms.js")
t = p.read_text(encoding="utf-8")
hint = " (PDF، Word، Excel یا تصویر)"
# field tuples: ['label','f'  or ['label','fm'
pat = re.compile(r"(\[(?:'[^'\\]*(?:\\.[^'\\]*)*')\s*,\s*'(f|fm)'\s*,)")

def repl(m):
    whole = m.group(1)
    if "PDF" in whole or "Word" in whole or "Excel" in whole or "تصویر" in whole:
        return whole
    # insert hint before the closing quote of the label
    # group is ['....','f',
    return re.sub(r"('\s*,\s*'(?:f|fm)'\s*,)$", hint + r"\1", whole, count=1)

n = 0
def repl_count(m):
    global n
    out = repl(m)
    if out != m.group(1):
        n += 1
    return out

# The regex captures only the prefix through type comma. repl returns that.
new, c = pat.subn(repl, t)
# subn with function that returns replacement of full match
def repl2(m):
    global n
    whole = m.group(0)
    if any(x in whole for x in ("PDF", "Word", "Excel", "تصویر")):
        return whole
    n += 1
    return whole.replace("','f',", hint + "','f',", 1).replace("','fm',", hint + "','fm',", 1)

n = 0
new = pat.sub(repl2, t)
p.write_text(new, encoding="utf-8")
print("patched", n)
