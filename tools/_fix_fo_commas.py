# -*- coding: utf-8 -*-
from pathlib import Path
p = Path('src/forms.js')
t = p.read_text(encoding='utf-8')
t2 = t.replace(']}\n\nfo_prod:', ']},\n\nfo_prod:', 1)
t2 = t2.replace(']}\n\nfo_inv:', ']},\n\nfo_inv:', 1)
p.write_text(t2, encoding='utf-8')
print('changed', t != t2)
