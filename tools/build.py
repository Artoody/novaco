#!/usr/bin/env python3
"""Build the portal from src/. Run from anywhere: python3 tools/build.py

Writes a release, a demo and an API-enabled release:
  dist/novaco-portal.html       release build: TEST_MODE=false (no fixed OTP, no admin hint, no sample codes/data, no «پر کردن نمونه»)
  dist/novaco-portal-demo.html  demo/test build: TEST_MODE=true (used by npm test and for walkthroughs with sample data)
  dist/novaco-portal-api.html   release using the same-origin /api server
"""
import os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rd=lambda f:open(os.path.join(R,'src',f),encoding='utf-8').read()
import base64,json
t=rd('shell.html')
for k,f in [('FONTS','fonts.css'),('THEME','theme.css'),('FORMS','forms.js'),('FLOWS','flows.js'),('DOC','doc.html'),('R4UI','r4ui.js'),('UNIVERSE','universe.js'),('APP','app.js')]:
    s=rd(f)
    if k=='DOC': s=s.replace('`','\\`').replace('${','\\${')
    t=t.replace('%%'+k+'%%',s)
# media: small webp images and mp3 interface sounds from src/media, embedded as data URIs
MD=os.path.join(R,'src','media');media={}
for f in sorted(os.listdir(MD)):
    n,ext=os.path.splitext(f);mime={'.webp':'image/webp','.mp3':'audio/mpeg'}.get(ext)
    if not mime: continue
    media[('snd:' if ext=='.mp3' else '')+n]='data:'+mime+';base64,'+base64.b64encode(open(os.path.join(MD,f),'rb').read()).decode()
t=t.replace('%%MEDIA%%','const MEDIA='+json.dumps(media,separators=(',',':'))+';').replace('%%ICON%%',media.get('logo',''))
# client photos (manifest with tiny placeholders inline, full images as files) and the Iran outline
t=t.replace('%%PHOTOS%%','const PHOTOS='+open(os.path.join(R,'src','photos','manifest.json'),encoding='utf-8').read()+';const IRAN='+open(os.path.join(MD,'iran.json')).read()+';')
assert '%%' not in t,'unreplaced placeholder'
import shutil
os.makedirs(os.path.join(R,'dist','media','photos'),exist_ok=True)
shutil.copy(os.path.join(R,'src','vendor','three.min.js'),os.path.join(R,'dist','media','three.min.js'))
for f in os.listdir(os.path.join(R,'src','photos')):
    if f.endswith('.webp'):shutil.copy(os.path.join(R,'src','photos',f),os.path.join(R,'dist','media','photos',f))
FLAG='const TEST_MODE=true;'
assert t.count(FLAG)==1,'TEST_MODE flag missing'
release=t.replace(FLAG,'const TEST_MODE=false;')
os.makedirs(os.path.join(R,'dist'),exist_ok=True)
api=release.replace('<script>', '<script>\nwindow.NOVACO_API="/api";', 1)
for name,html in [('novaco-portal.html',release),('novaco-portal-demo.html',t),('novaco-portal-api.html',api)]:
    open(os.path.join(R,'dist',name),'w',encoding='utf-8',newline='\n').write(html)
    print('built dist/'+name,len(html),'bytes')
