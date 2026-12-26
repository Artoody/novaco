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
import base64,json,gzip,hashlib,re
from pathlib import Path
t=rd('shell.html')
for k,f in [('FONTS','fonts.css'),('THEME','theme.css'),('FORMS','forms.js'),('FLOWS','flows.js'),('DOC','doc.html'),('R4UI','r4ui.js'),('UNIVERSE','universe.js'),('ROUTE','route.js'),('RANK','rank.js'),('DIALOGS','dialogs.js'),('TICKETS','tickets.js'),('APP','app.js')]:
    s=rd(f)
    if k=='DOC': s=s.replace('`','\\`').replace('${','\\${')
    if k=='APP':
        proposal=base64.b64encode(open(os.path.join(R,'src','proposal-form.docx'),'rb').read()).decode()
        s="const PROPOSAL_DOCX_B64='"+proposal+"';\n"+s
    t=t.replace('%%'+k+'%%',s)
# media: small webp images and mp3 interface sounds from src/media.
# The standalone builds (release, demo) must work from file://, so everything is embedded as data URIs.
# The API build is served by the server, which also serves /media/ui/*: sounds (off by default) and the
# empty/success illustrations are fetched only when they are first used, so the page itself stays lighter.
MD=os.path.join(R,'src','media');media={};media_api={}

for f in sorted(os.listdir(MD)):
    n,ext=os.path.splitext(f);mime={'.webp':'image/webp','.mp3':'audio/mpeg','.svg':'image/svg+xml'}.get(ext)
    if not mime: continue
    key=('snd:' if ext=='.mp3' else '')+n
    uri='data:'+mime+';base64,'+base64.b64encode(open(os.path.join(MD,f),'rb').read()).decode()
    media[key]=uri
    media_api[key]='/media/ui/'+f
mj=lambda m:'const MEDIA='+json.dumps(m,separators=(',',':'))+';'
# client photos (manifest with tiny placeholders inline, full images as files) and the Iran outline
t=t.replace('%%ICON%%',media.get('logo',''))
t=t.replace('%%PHOTOS%%','const PHOTOS='+open(os.path.join(R,'src','photos','manifest.json'),encoding='utf-8').read()+';const IRAN='+open(os.path.join(MD,'iran.json')).read()+';')
assert t.count('%%MEDIA%%')==1 and t.replace('%%MEDIA%%','').count('%%')==0,'unreplaced placeholder'
import shutil
os.makedirs(os.path.join(R,'dist','media','photos'),exist_ok=True)
shutil.copy(os.path.join(R,'src','vendor','three.min.js'),os.path.join(R,'dist','media','three.min.js'))
for f in os.listdir(os.path.join(R,'src','photos')):
    if f.endswith('.webp'):shutil.copy(os.path.join(R,'src','photos',f),os.path.join(R,'dist','media','photos',f))
os.makedirs(os.path.join(R,'dist','media','ui'),exist_ok=True)
for f in os.listdir(MD):
    n,ext=os.path.splitext(f)
    if ext in('.mp3','.webp','.svg'):shutil.copy(os.path.join(MD,f),os.path.join(R,'dist','media','ui',f))
FLAG='const TEST_MODE=true;'
assert t.count(FLAG)==1,'TEST_MODE flag missing'
demo=t.replace('%%MEDIA%%',mj(media))
release=demo.replace(FLAG,'const TEST_MODE=false;')
os.makedirs(os.path.join(R,'dist'),exist_ok=True)
api=t.replace(FLAG,'const TEST_MODE=false;').replace('%%MEDIA%%',mj(media_api)).replace('<script>', '<script>\nwindow.NOVACO_API="/api";', 1)
# Only the hosted build uses external assets. Cache by content, including font changes.
bundle=Path(R)/'dist/media/bundle'
bundle.mkdir(exist_ok=True)
def asset(data,ext):
    name=hashlib.sha256(data).hexdigest()[:24]+'.'+ext
    (bundle/name).write_bytes(data)
    if ext in ('css','js'):
        (bundle/(name+'.gz')).write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
    return '/media/bundle/'+name

api=api.replace(media['logo'],media_api['logo'])
css=api.split('<style>',1)[1].split('</style>',1)[0]
styles=re.sub(r'data:font/woff2;base64,([A-Za-z0-9+/=]+)',lambda m:asset(base64.b64decode(m[1]),'woff2'),css)
script=api.split('<script>',1)[1].split('</script>',1)[0]
api=api.replace('<style>'+css+'</style>',f'<link rel="stylesheet" href="{asset(styles.encode(),"css")}">')
api=api.replace('<script>'+script+'</script>',f'<script defer src="{asset(script.encode(),"js")}"></script>')
for name,html in [('novaco-portal.html',release),('novaco-portal-demo.html',demo),('novaco-portal-api.html',api)]:
    open(os.path.join(R,'dist',name),'w',encoding='utf-8',newline='\n').write(html)
    print('built dist/'+name,len(html),'bytes')
