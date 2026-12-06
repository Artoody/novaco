#!/usr/bin/env python3
"""Client landscape photos for the home page and login (sent by the client, docs/images).
Usage: python3 tools/photos.py <folder with 01. Gilan.jpg ...>
Writes src/photos/NN.webp (1600 px), NN-m.webp (900 px) and src/photos/manifest.json with a
64 px placeholder (data URI) per photo, used for instant colour and the dot effect."""
import os,sys,glob,json,base64,io
from PIL import Image,ImageOps
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));OUT=os.path.join(R,'src','photos');os.makedirs(OUT,exist_ok=True)
PLACES={'01':('گیلان','',37.20,49.30),'02':('ماسال','گیلان',37.36,49.13),'03':('آستارا','گیلان',38.43,48.87),'04':('زنجان','',36.67,48.48),
 '05':('شهرکرد','چهارمحال و بختیاری',32.33,50.86),'06':('کرمان','',30.28,57.08),'07':('چالوس','مازندران',36.65,51.42),'08':('اردبیل','',38.25,48.29),
 '09':('تهران','',35.69,51.39),'10':('مازندران','',36.40,52.60),'11':('گلستان','',37.30,55.10),'12':('مشهد','خراسان رضوی',36.30,59.60),
 '13':('توچال','تهران',35.89,51.39),'14':('فیلبند','مازندران',36.03,52.80),'15':('طبس','خراسان جنوبی',33.60,56.92),'16':('اصفهان','',32.65,51.67),
 '17':('مشهد','خراسان رضوی',36.30,59.60),'18':('هشتگرد','البرز',35.96,50.68),'19':('طالقان','البرز',36.17,50.77),'20':('طالقان','البرز',36.17,50.77),
 '21':('تهران','',35.69,51.39),'22':('قشم','هرمزگان',26.95,56.27),'23':('کاشان','اصفهان',33.98,51.43),'24':('اصفهان','',32.65,51.67),'25':('هرمز','هرمزگان',27.06,56.46)}
man=[]
for f in sorted(glob.glob(os.path.join(sys.argv[1],'*.jpg'))):
    n=os.path.basename(f)[:2];im=ImageOps.exif_transpose(Image.open(f)).convert('RGB')
    for w,suf,q in [(1600,'',56),(900,'-m',54)]:
        c=im.copy();c.thumbnail((w,w),Image.LANCZOS);c.save(os.path.join(OUT,n+suf+'.webp'),'WEBP',quality=q,method=6)
    p=im.copy();p.thumbnail((64,64),Image.LANCZOS);b=io.BytesIO();p.save(b,'WEBP',quality=60)
    place,prov,lat,lon=PLACES[n]
    man.append({'id':n,'place':place,'prov':prov,'lat':lat,'lon':lon,'w':im.width,'h':im.height,'ph':'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()})
json.dump(man,open(os.path.join(OUT,'manifest.json'),'w'),ensure_ascii=False,separators=(',',':'))
tot=sum(os.path.getsize(os.path.join(OUT,x)) for x in os.listdir(OUT))
print(len(man),'photos; folder',tot//1024,'KB; 1600px avg',sum(os.path.getsize(os.path.join(OUT,m['id']+'.webp')) for m in man)//len(man)//1024,'KB; 900px avg',sum(os.path.getsize(os.path.join(OUT,m['id']+'-m.webp')) for m in man)//len(man)//1024,'KB; manifest',os.path.getsize(os.path.join(OUT,'manifest.json'))//1024,'KB')
