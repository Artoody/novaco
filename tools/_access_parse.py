# -*- coding: utf-8 -*-
import openpyxl
from pathlib import Path
wb = openpyxl.load_workbook(Path('docs/client-files/earlier-uploads/S2-access-matrix-roles-x-services.xlsx'))
ws = wb.active
out = []
headers = [ws.cell(1, c).value for c in range(1, 11)]
out.append('HEADERS: ' + repr(headers))
svc_map = {
    'فراخوان': 'call',
    'دانش‌بنیانی': 'kbp',
    'آینده‌پژوهی': 'fore',
    'تولید بار اول': 'fb',
    'اعتبار مالیاتی': 'tax',
    'سرمایه‌گذاری': 'inv',
    'نیازسنجی': 'need',
    'طرح‌های شرکت‌های فناور': 'plans',
}
for r in range(2, 6):
    role = ws.cell(r, 2).value
    access_keys = []
    details = []
    for c in range(3, 11):
        cell = ws.cell(r, c)
        h = headers[c - 1]
        f = cell.fill
        solid = bool(f and f.patternType == 'solid')
        val = cell.value
        has = solid or (val is not None and str(val).strip() != '')
        details.append(f'{h}: has={has} val={val!r} pattern={f.patternType if f else None}')
        if has and h in svc_map:
            access_keys.append(svc_map[h])
        elif has:
            access_keys.append('?' + str(h))
    out.append(f'ROLE {role!r} => {access_keys}')
    out.append('  ' + '\n  '.join(details))
Path('docs/_r2c_access_detail.txt').write_text('\n'.join(out), encoding='utf-8')
print('wrote detail')
