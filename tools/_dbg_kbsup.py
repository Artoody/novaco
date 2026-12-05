# -*- coding: utf-8 -*-
from pathlib import Path
import re
text = Path('src/forms.js').read_text(encoding='utf-8')
i = text.find('kbsup:')
Path('docs/_dbg.txt').write_text(
    'idx=%s\n' % i + repr(text[i:i+200]) + '\n---\n' +
    repr(text[text.find('rd_staff'):text.find('rd_staff')+40]) + '\n',
    encoding='utf-8')
# try find end pattern
m = re.search(r"kbsup:\{t:'[^']*',s:\[", text)
Path('docs/_dbg.txt').write_text(
    Path('docs/_dbg.txt').read_text(encoding='utf-8') + 'm_start=' + str(bool(m)) + '\n',
    encoding='utf-8')
# locate block end: after rd_staff']]]}},
j = text.find("'rd_staff'")
Path('docs/_dbg.txt').write_text(
    Path('docs/_dbg.txt').read_text(encoding='utf-8') +
    'rd_staff_idx=%s\n' % j + repr(text[j:j+30]) + '\n',
    encoding='utf-8')
