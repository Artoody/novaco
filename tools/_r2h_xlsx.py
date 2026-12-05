import zipfile
from pathlib import Path
from openpyxl import load_workbook
import io
root = Path(r"C:\work\novaco-cursor")
z = zipfile.ZipFile(root / "docs/client-files/earlier-uploads/tax-credit-forms-drive.zip")
name = [n for n in z.namelist() if n.endswith(".xlsx")][0]
data = z.read(name)
wb = load_workbook(io.BytesIO(data), data_only=True)
out = [name]
for ws in wb.worksheets:
    out.append(f"\n## SHEET {ws.title} dims={ws.dimensions}")
    for row in ws.iter_rows(max_row=min(ws.max_row or 1, 80), max_col=min(ws.max_column or 1, 12), values_only=True):
        cells = [str(c).strip() if c is not None else "" for c in row]
        if any(cells):
            out.append(" | ".join(cells))
ws = wb["ModuleFlow"]
hdr = []
for r in ws.iter_rows(min_row=1, max_row=10, max_col=30, values_only=True):
    if any(v and "عنوان ماژول" in str(v) for v in r):
        hdr = [str(v).replace("\n"," ") if v else "" for v in r]
        break
(root / "docs/_src-text/tcq-mod-headers.txt").write_text("\n".join(f"{i}\t{v}" for i,v in enumerate(hdr)), encoding="utf-8")
(root / "docs/_src-text/tcq-xlsx.txt").write_text("\n".join(out), encoding="utf-8")
print("rows", len(out), "hdr", len(hdr))
