# -*- coding: utf-8 -*-
"""Extract xlsx + dump portal field labels for round 2g."""
from pathlib import Path
import json, subprocess, os
ROOT = Path(__file__).resolve().parents[1]
TMP = Path(os.environ['TEMP']) / 'novaco-r2g'
TMP.mkdir(exist_ok=True)
EU = ROOT / 'docs' / 'client-files' / 'earlier-uploads'
out = []

try:
    import openpyxl
    for name in ['S3-subsidiary-registration-stage1-stage2.xlsx','S4-faculty-registration-fields.xlsx']:
        p = EU / name
        wb = openpyxl.load_workbook(p, data_only=True)
        out.append(f'\n==== {name} ====')
        for sn in wb.sheetnames:
            ws = wb[sn]
            out.append(f'-- {sn} --')
            for row in ws.iter_rows(max_row=80, max_col=12, values_only=True):
                if any(c is not None and str(c).strip() for c in row):
                    out.append(' | '.join('' if c is None else str(c).strip() for c in row))
except Exception as e:
    out.append('xlsx fail '+repr(e))

js = r"""
const fs=require('fs');
const F=new Function(fs.readFileSync('src/forms.js','utf8')+'return FORMS;')();
const dump=[];
for(const [id,form] of Object.entries(F)){
  dump.push({id,t:form.t,secs:(form.s||[]).map(sec=>({h:sec[0],note:sec[1],
    fields:(sec[2]||[]).map(f=>({l:f[0],ty:f[1],opt:typeof f[2]==='string'?f[2]:(f[2]&&f[2].c)||'',flags:f[3]||'',k:f[4]||''}))}))});
}
process.stdout.write(JSON.stringify(dump,null,0));
"""
raw = subprocess.check_output(['node','-e',js], cwd=str(ROOT))
Path(TMP/'portal_forms.json').write_bytes(raw)
Path(TMP/'xlsx.txt').write_text('\n'.join(out), encoding='utf-8')
print('ok json', len(raw), 'xlsx lines', len(out))
