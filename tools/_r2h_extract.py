# Extract round-2h source texts into docs/_src-text (gitignored).
import os, zipfile, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "_src-text"
OUT.mkdir(parents=True, exist_ok=True)

def write(name, text):
    p = OUT / name
    p.write_text(text, encoding="utf-8")
    print("wrote", name.encode("ascii", "replace").decode(), len(text))

def docx_text(path):
    import zipfile as zf
    from xml.etree import ElementTree as ET
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    z = zf.ZipFile(path)
    xml = z.read("word/document.xml")
    root = ET.fromstring(xml)
    paras = []
    for p in root.iter("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p"):
        bits = []
        for t in p.iter("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t"):
            bits.append(t.text or "")
        line = "".join(bits).strip()
        if line:
            paras.append(line)
    return "\n".join(paras)

def pdf_text(path):
    try:
        import fitz
        doc = fitz.open(path)
        parts = []
        for i, page in enumerate(doc, 1):
            parts.append(f"\n===== PAGE {i} =====\n")
            parts.append(page.get_text("text") or "")
        return "".join(parts)
    except Exception as e:
        return f"PDF_EXTRACT_FAIL {e}\n"

# Word sources
pairs = {
    "fo_epc.txt": ROOT / "docs/client-files/foresight/foresight-epc-final.docx",
    "fo_prod.txt": ROOT / "docs/client-files/foresight/foresight-production-final.docx",
    "fo_inv.txt": ROOT / "docs/client-files/foresight/foresight-investment-final.docx",
    "fo_legacy.txt": ROOT / "docs/client-files/earlier-uploads/foresight-questionnaire.docx",
    "inv.txt": ROOT / "docs/client-files/earlier-uploads/investment-questionnaire.docx",
}
for name, path in pairs.items():
    write(name, f"SOURCE {path.relative_to(ROOT)}\n\n" + docx_text(path))

pdfs = {
    "fb1.txt": ROOT / "docs/client-files/فرمهای تولید بار اول/حالت اول.pdf",
    "fb2.txt": ROOT / "docs/client-files/فرمهای تولید بار اول/حالت دوم.pdf",
    "fb3.txt": ROOT / "docs/client-files/فرمهای تولید بار اول/حالت سوم.pdf",
    "fbt3.txt": ROOT / "docs/client-files/فرمهای تولید بار اول/حالت چهارم - جدول 3.pdf",
    "fbt4.txt": ROOT / "docs/client-files/فرمهای تولید بار اول/حالت چهارم - جدول 4.pdf",
    "tax-forms.txt": ROOT / "docs/client-files/earlier-uploads/tax-credit-forms.pdf",
    "tax-flow.txt": ROOT / "docs/client-files/earlier-uploads/tax-credit-flow.pdf",
    "pinfo.txt": ROOT / "docs/client-files/earlier-uploads/profile-form-individual.pdf",
    "inv-pdf.txt": ROOT / "docs/client-files/earlier-uploads/investment-questionnaire.pdf",
    "call-flow.txt": ROOT / "docs/client-files/earlier-uploads/call-flow.pdf",
    "s11.txt": ROOT / "docs/client-files/earlier-uploads/S11-flow-call-and-proposal.pdf",
    "s12.txt": ROOT / "docs/client-files/earlier-uploads/S12-flow-subsidiary-needs-assessment.pdf",
    "s10.txt": ROOT / "docs/client-files/earlier-uploads/S10-flow-linking-employer-executor-technical-knowledge.pdf",
}
for name, path in pdfs.items():
    write(name, f"SOURCE {path.relative_to(ROOT)}\n" + pdf_text(path))

# unzip tax drive (docx/xlsx/pdf only, text extract)
zpath = ROOT / "docs/client-files/earlier-uploads/tax-credit-forms-drive.zip"
z = zipfile.ZipFile(zpath)
listing = []
taxdir = OUT / "tax-zip"
taxdir.mkdir(exist_ok=True)
for info in z.infolist():
    listing.append(f"{info.file_size}\t{info.filename}")
    low = info.filename.lower()
    if info.is_dir():
        continue
    raw = z.read(info)
    safe = re.sub(r"[^\w.\-]+", "_", Path(info.filename).name)
    if low.endswith(".docx"):
        tmp = taxdir / safe
        tmp.write_bytes(raw)
        try:
            write("taxzip-" + safe + ".txt", f"SOURCE zip:{info.filename}\n\n" + docx_text(tmp))
        except Exception as e:
            write("taxzip-" + safe + ".txt", f"FAIL {e}")
    elif low.endswith(".pdf"):
        tmp = taxdir / safe
        tmp.write_bytes(raw)
        write("taxzip-" + safe + ".txt", f"SOURCE zip:{info.filename}\n" + pdf_text(tmp))
    elif low.endswith((".xlsx", ".xls")):
        listing.append("  (xlsx kept name only)")
write("_taxzip-listing.txt", "\n".join(listing))
print("done", len(listing), "zip entries")
