# -*- coding: utf-8 -*-
"""Extract R&D questionnaire structure from tax zip Word."""
from pathlib import Path
from docx import Document
import os

zip_root = Path(os.environ['TEMP']) / 'novaco-r2c' / 'tax-zip'
docs = list(zip_root.rglob('*تحقیق*توسعه*.docx'))
docs += list(zip_root.rglob('*پرسشنامه_پروژه*.docx'))
out = []
for p in docs:
    out.append('FILE ' + str(p.relative_to(zip_root)))
    doc = Document(str(p))
    for i, para in enumerate(doc.paragraphs):
        t = para.text.strip()
        if t:
            out.append(f'P{i}: {t}')
    for ti, table in enumerate(doc.tables):
        out.append(f'--- TABLE {ti} {len(table.rows)}x{len(table.columns)} ---')
        for ri, row in enumerate(table.rows):
            cells = [c.text.strip().replace('\n', ' | ')[:100] for c in row.cells]
            # dedupe merged repeats
            uniq = []
            for c in cells:
                if not uniq or uniq[-1] != c:
                    uniq.append(c)
            out.append(f'T{ti}R{ri}: ' + ' || '.join(uniq))
Path('docs/_r2c_tx3_word.txt').write_text('\n'.join(out), encoding='utf-8')
print('paras', sum(1 for x in out if x.startswith('P')), 'tables noted')
