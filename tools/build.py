#!/usr/bin/env python3
"""Build dist/novaco-portal.html from src/. Run from anywhere: python3 tools/build.py"""
import os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd=lambda f:open(os.path.join(R,'src',f),encoding='utf-8').read()
t=rd('shell.html')
for k,f in [('FONTS','fonts.css'),('FORMS','forms.js'),('FLOWS','flows.js'),('DOC','doc.html'),('APP','app.js')]:
    s=rd(f)
    if k=='DOC': s=s.replace('`','\\`').replace('${','\\${')
    t=t.replace('%%'+k+'%%',s)
assert '%%' not in t,'unreplaced placeholder'
os.makedirs(os.path.join(R,'dist'),exist_ok=True)
open(os.path.join(R,'dist','novaco-portal.html'),'w',encoding='utf-8',newline='\n').write(t)
print('built dist/novaco-portal.html',len(t),'bytes')
