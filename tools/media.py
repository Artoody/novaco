#!/usr/bin/env python3
"""Regenerate the small web media embedded in the portal build (src/media/).

Sources: assets/r4 (PR #2 images), the client logo, and the ElevenLabs takes.
Usage: python3 tools/media.py <client-logo.png> <sounds-dir>
The outputs are committed; the build only reads src/media/.
"""
import os, sys, subprocess, glob, json
from PIL import Image
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT=os.path.join(R,'src','media'); os.makedirs(OUT,exist_ok=True)
A=os.path.join(R,'assets','r4')
def img(src,name,w,q=80,h=None):
    im=Image.open(src); im=im.convert('RGBA' if im.mode in ('RGBA','LA','P') else 'RGB')
    if h: # cover-crop to w x h
        r=max(w/im.width,h/im.height); im=im.resize((round(im.width*r),round(im.height*r)),Image.LANCZOS)
        x=(im.width-w)//2; y=(im.height-h)//2; im=im.crop((x,y,x+w,y+h))
    else:
        im.thumbnail((w,w*4),Image.LANCZOS)
    im.save(os.path.join(OUT,name+'.webp'),'WEBP',quality=q,method=6)
logo,sounds=sys.argv[1],sys.argv[2]
img(logo,'logo',176,90)
for f in glob.glob(A+'/icons/svc-*.png'): img(f,os.path.basename(f)[:-4],208,82)
for f in glob.glob(A+'/roles/role-*.png'): img(f,os.path.basename(f)[:-4],240,82)
for f in glob.glob(A+'/states/*.png'): img(f,os.path.basename(f)[:-4],360,80)
for n in ['01-petrochem','03-copper','04-power','06-cleanroom','07-port','09-pharma']:
    img(A+'/photos/photo-'+n+'.jpg','photo-'+n,1200,58,800)
# sounds: name -> (source glob, seconds)
S={'ui-tap-1':('A_very_soft_single_g_#4*',.32),'ui-tap-2':('A_very_soft_single_g_#1*',.32),'ui-tap-3':('A_very_soft_single_g_#3*',.32),
   'ui-toggle-1':('Gentle_soft_click_of_#2-17965132*',.35),'ui-toggle-2':('Gentle_soft_click_of_#1*',.35),
   'ui-hover-star':('Faint_airy_glass_shi_#2*',.6),'form-success':('Calm_two-note_rising_#4*',1.1),'form-error':('Soft_low_two-note_de_#3*',.7),
   'inbox-new':('A_soft_single_drople_#1*',1.0),'step-complete':('Gentle_water_ripple__#3*',1.1),'case-complete':('Three_soft_ascending_#1*',2.2),
   'universe-open':('Deep_soft_whoosh_lik_#3*',1.5),'universe-close':('Soft_reverse_whoosh__#4*',1.2),'page-transition':('Very_subtle_soft_air_#1*',.5),
   'date-pick-1':('Soft_wooden-glass_ti_#4*',.35),'date-pick-2':('Soft_wooden-glass_ti_#1-1796513887879*',.35),
   'upload-done':('Light_soft_whoosh_la_#1*',.8),'login-success':('Warm_welcoming_soft__#3*',1.4),'logout':('Soft_descending_sing_#3*',.8)}
for name,(pat,sec) in S.items():
    src=sorted(glob.glob(os.path.join(sounds,pat)))
    if not src: print('missing',name); continue
    fade=max(.05,sec*.35)
    af=f"silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:{sec},afade=t=in:d=0.005,afade=t=out:st={sec-fade:.3f}:d={fade:.3f},loudnorm=I=-22:TP=-3:LRA=7,aresample=44100"
    subprocess.run(['ffmpeg','-v','error','-y','-i',src[0],'-af',af,'-ac','1','-b:a','56k',os.path.join(OUT,name+'.mp3')],check=True)
print('\n'.join(f'{f} {os.path.getsize(os.path.join(OUT,f))}' for f in sorted(os.listdir(OUT))))
print('total',sum(os.path.getsize(os.path.join(OUT,f)) for f in os.listdir(OUT)))
