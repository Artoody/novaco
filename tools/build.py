#!/usr/bin/env python3
"""Build the portal from src/. Run from anywhere: python3 tools/build.py

Writes two files (R1):
  dist/novaco-portal.html       release build: TEST_MODE=false (no fixed OTP, no admin hint, no sample codes/data, no «پر کردن نمونه»)
  dist/novaco-portal-demo.html  demo/test build: TEST_MODE=true (used by npm test and for walkthroughs with sample data)
"""
import os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd=lambda f:open(os.path.join(R,'src',f),encoding='utf-8').read()
t=rd('shell.html')
for k,f in [('FONTS','fonts.css'),('FORMS','forms.js'),('FLOWS','flows.js'),('DOC','doc.html'),('APP','app.js')]:
    s=rd(f)
    if k=='DOC': s=s.replace('`','\\`').replace('${','\\${')
    t=t.replace('%%'+k+'%%',s)
assert '%%' not in t,'unreplaced placeholder'
FLAG='const TEST_MODE=true;'
assert t.count(FLAG)==1,'TEST_MODE flag missing'
release=t.replace(FLAG,'const TEST_MODE=false;')
os.makedirs(os.path.join(R,'dist'),exist_ok=True)
for name,html in [('novaco-portal.html',release),('novaco-portal-demo.html',t)]:
    open(os.path.join(R,'dist',name),'w',encoding='utf-8',newline='\n').write(html)
    print('built dist/'+name,len(html),'bytes')
