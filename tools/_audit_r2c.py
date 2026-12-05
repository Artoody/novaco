# -*- coding: utf-8 -*-
"""Round 2c: extract source texts + render key PDF pages for audit."""
import os, sys, zipfile, shutil, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(os.environ.get('TEMP', '/tmp')) / 'novaco-r2c'
OUT = TMP / 'extract.txt'
PDF_DIR = TMP / 'pdf-pages'
ZIP_DIR = TMP / 'tax-zip'
EU = ROOT / 'docs' / 'client-files' / 'earlier-uploads'
PAGES = ROOT / 'docs' / '_pdf-pages' / 'r2c'  # may be gitignored parent

lines = []

def log(s=''):
    lines.append(s)

# ——— list zip with utf-8 names ———
log('==== TAX ZIP CONTENTS ====')
if ZIP_DIR.exists():
    for p in sorted(ZIP_DIR.rglob('*')):
        if p.is_file():
            rel = p.relative_to(ZIP_DIR)
            log(f'{rel}  ({p.suffix}, {p.stat().st_size})')
else:
    log('ZIP_DIR missing')

# ——— try pypdf / pdfminer / pdftotext ———
def extract_pdf(path: Path, max_pages=30):
    text = ''
    try:
        from pypdf import PdfReader
        r = PdfReader(str(path))
        for i, page in enumerate(r.pages[:max_pages]):
            t = page.extract_text() or ''
            text += f'\n--- PAGE {i+1} ---\n{t}'
        return text, len(r.pages)
    except Exception as e1:
        try:
            import pdfplumber
            with pdfplumber.open(str(path)) as pdf:
                for i, page in enumerate(pdf.pages[:max_pages]):
                    t = page.extract_text() or ''
                    text += f'\n--- PAGE {i+1} ---\n{t}'
                return text, len(pdf.pages)
        except Exception as e2:
            # pdftotext
            try:
                r = subprocess.run(['pdftotext', '-layout', str(path), '-'], capture_output=True, text=True, encoding='utf-8', errors='replace')
                return r.stdout, -1
            except Exception as e3:
                return f'[extract fail: {e1!r} / {e2!r} / {e3!r}]', 0

def render_pdf(path: Path, out_prefix: Path, dpi=110):
    out_prefix.parent.mkdir(parents=True, exist_ok=True)
    # try pdftoppm
    try:
        subprocess.run(['pdftoppm', '-r', str(dpi), '-png', str(path), str(out_prefix)], check=True, capture_output=True)
        return list(out_prefix.parent.glob(out_prefix.name + '*.png'))
    except Exception:
        pass
    # try pymupdf
    try:
        import fitz
        doc = fitz.open(str(path))
        paths = []
        for i, page in enumerate(doc):
            pix = page.get_pixmap(dpi=dpi)
            fp = Path(str(out_prefix) + f'-{i+1}.png')
            pix.save(str(fp))
            paths.append(fp)
        return paths
    except Exception as e:
        log(f'[render fail {path.name}: {e!r}]')
        return []

pdfs = [
    'tax-credit-flow.pdf',
    'tax-credit-forms.pdf',
    'S12-flow-subsidiary-needs-assessment.pdf',
    'call-flow.pdf',
    'S11-flow-call-and-proposal.pdf',
    'profile-form-individual.pdf',
    'profile-form-company.pdf',
    'investment-questionnaire.pdf',
]
# also expert account PDF in client-files root
expert = list((ROOT / 'docs' / 'client-files').glob('*متخصصن*'))
expert += list((ROOT / 'docs' / 'client-files').glob('*نیازسنجی*'))

log('\n==== PDF TEXT EXTRACTS ====')
PDF_DIR.mkdir(parents=True, exist_ok=True)
for name in pdfs:
    p = EU / name
    if not p.exists():
        log(f'MISSING {name}')
        continue
    text, npages = extract_pdf(p)
    log(f'\n######## {name} ({npages} pages) ########')
    log(text[:12000] if len(text) > 12000 else text)
    imgs = render_pdf(p, PDF_DIR / p.stem)
    log(f'[rendered {len(imgs)} images → {PDF_DIR}]')

for p in expert:
    if p.suffix.lower() == '.pdf':
        text, npages = extract_pdf(p)
        log(f'\n######## {p.name} ({npages} pages) ########')
        log(text[:8000])
        imgs = render_pdf(p, PDF_DIR / ('expert-' + p.stem[:40]))
        log(f'[rendered {len(imgs)} images]')

# ——— investment docx ———
log('\n==== INVESTMENT DOCX ====')
try:
    from docx import Document
    doc = Document(str(EU / 'investment-questionnaire.docx'))
    for i, para in enumerate(doc.paragraphs):
        if para.text.strip():
            log(f'P{i}: {para.text}')
    for ti, table in enumerate(doc.tables):
        log(f'--- TABLE {ti} {len(table.rows)}x{len(table.columns)} ---')
        for ri, row in enumerate(table.rows[:12]):
            cells = [c.text.strip().replace('\n', ' ') for c in row.cells]
            log(f'T{ti}R{ri}: ' + ' || '.join(cells))
        if len(table.rows) > 12:
            log(f'... ({len(table.rows)} rows total)')
except Exception as e:
    log(f'docx fail: {e!r}')

# ——— access xlsx ———
log('\n==== ACCESS MATRIX XLSX ====')
try:
    import openpyxl
    wb = openpyxl.load_workbook(str(EU / 'S2-access-matrix-roles-x-services.xlsx'), data_only=True)
    for sn in wb.sheetnames:
        ws = wb[sn]
        log(f'-- sheet: {sn} --')
        for row in ws.iter_rows(max_row=40, max_col=20, values_only=True):
            if any(c is not None and str(c).strip() for c in row):
                log(' | '.join('' if c is None else str(c).strip() for c in row))
except Exception as e:
    log(f'xlsx fail: {e!r}')
    # try xlrd / raw zip xml
    try:
        import zipfile as zf
        with zf.ZipFile(EU / 'S2-access-matrix-roles-x-services.xlsx') as z:
            log('xlsx members: ' + ', '.join(z.namelist()[:20]))
    except Exception as e2:
        log(f'zip peek fail: {e2!r}')

# ——— tax zip docx/pdf extracts ———
log('\n==== TAX ZIP FILE EXTRACTS ====')
for p in sorted(ZIP_DIR.rglob('*')) if ZIP_DIR.exists() else []:
    if not p.is_file():
        continue
    if p.suffix.lower() in ('.docx',):
        try:
            from docx import Document
            doc = Document(str(p))
            log(f'\n## DOCX {p.relative_to(ZIP_DIR)} ##')
            for i, para in enumerate(doc.paragraphs[:80]):
                if para.text.strip():
                    log(f'P{i}: {para.text}')
            for ti, table in enumerate(doc.tables[:8]):
                log(f'--- T{ti} ---')
                for ri, row in enumerate(table.rows[:15]):
                    cells = [c.text.strip().replace('\n', ' ')[:80] for c in row.cells]
                    log(f'R{ri}: ' + ' || '.join(cells))
        except Exception as e:
            log(f'docx {p.name}: {e!r}')
    elif p.suffix.lower() == '.pdf':
        text, np = extract_pdf(p, max_pages=8)
        log(f'\n## PDF {p.relative_to(ZIP_DIR)} ({np}p) ##')
        log(text[:5000])
        render_pdf(p, PDF_DIR / ('zip-' + p.stem[:50]))

OUT.write_text('\n'.join(lines), encoding='utf-8')
print('wrote', OUT, 'lines', len(lines))
print('pdf pages', list(PDF_DIR.glob('*.png'))[:5], '... total', len(list(PDF_DIR.glob('*.png'))))
