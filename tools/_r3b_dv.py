# -*- coding: utf-8 -*-
import zipfile, io
from openpyxl import load_workbook
from pathlib import Path
root = Path(r"C:\work\novaco-cursor")
z = zipfile.ZipFile(root / "docs/client-files/earlier-uploads/tax-credit-forms-drive.zip")
name = [n for n in z.namelist() if n.endswith(".xlsx")][0]
wb = load_workbook(io.BytesIO(z.read(name)), data_only=False)
lines = [name]
for ws in wb.worksheets:
    dvs = ws.data_validations.dataValidation if ws.data_validations else []
    lines.append(f"\n## {ws.title} validations={len(dvs)}")
    for dv in dvs:
        lines.append(f"type={dv.type} formula1={dv.formula1} sqref={dv.sqref} allow_blank={dv.allow_blank}")
        # header of first cell
        if dv.sqref:
            cells = list(dv.sqref.ranges) if hasattr(dv.sqref, "ranges") else [dv.sqref]
            lines.append("  ranges " + str(dv.sqref))
ws = wb["OutSource"]
lines.append("\n## cell grid rows 1-12 cols A-G")
for r in range(1, 13):
    vals = []
    for col in "ABCDEFG":
        v = ws[f"{col}{r}"].value
        vals.append(f"{col}{r}=" + (str(v).replace("\n"," ")[:80] if v is not None else ""))
    lines.append(" | ".join(vals))
lines.append("\n## lists")
for rng in ["G1:G2","G30:G31","G38:G40","G43:G44","G48:G57","F48:F80","D37:F37","K6:K9"]:
    lines.append("-- "+rng)
    if ":" not in rng:
        continue
    a,b = rng.split(":")
    # only single column
    col = "".join(ch for ch in a if ch.isalpha())
    r1 = int("".join(ch for ch in a if ch.isdigit()))
    r2 = int("".join(ch for ch in b if ch.isdigit()))
    if rng == "D37:F37":
        lines.append(" | ".join(str(ws.cell(37,c).value or "") for c in range(4,7)))
        continue
    for r in range(r1, r2+1):
        lines.append(str(ws[f"{col}{r}"].value or ""))
# cost and module headers
ci = wb["CostItems"]
lines.append("\n## CostItems K6:K9 and D5")
for r in range(4, 10):
    lines.append(f"D{r}={ci[f'D{r}'].value} K{r}={ci[f'K{r}'].value}")
mf = wb["ModuleFlow"]
lines.append("\n## ModuleFlow V1:V24 and row4")
for r in range(1, 25):
    lines.append(f"V{r}={mf[f'V{r}'].value}")
lines.append("J4="+str(mf["J4"].value)+" R4="+str(mf["R4"].value))
(root / "docs/_src-text/tcq-dv.txt").write_text("\n".join(str(x) for x in lines), encoding="utf-8")
print("wrote", len(lines))
