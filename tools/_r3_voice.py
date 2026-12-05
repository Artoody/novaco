# -*- coding: utf-8 -*-
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
p = Path("docs/request.docx")
z = zipfile.ZipFile(p)
root = ET.fromstring(z.read("word/document.xml"))
ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
paras = []
for para in root.iter(ns + "p"):
    bits = []
    for t in para.iter(ns + "t"):
        bits.append(t.text or "")
    line = "".join(bits).strip()
    if line:
        paras.append(line)
out = Path("docs/_voice.txt")
out.write_text("\n".join(paras), encoding="utf-8")
print("paras", len(paras), "chars", sum(len(x) for x in paras))
