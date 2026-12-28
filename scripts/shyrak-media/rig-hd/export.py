import cv2, numpy as np, os, json
from PIL import Image
W0 = os.environ.get('RIG_WORK', 'rig-work')   # layers in o1/, frames in f/, results in out/
D=os.path.join(W0,'o1/'); O=os.path.join(W0,'out/rig/')
SK=['classic','moon','emerald','amethyst','gold']
def fit(p,w,h):
    im=cv2.imread(D+p+'.png',-1).astype(np.float32); im[...,:3]*=im[...,3:]/255
    im=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA); a=im[...,3:]
    im[...,:3]=np.where(a>0,im[...,:3]*255/np.maximum(a,1e-3),0); return np.clip(im,0,255).round().astype(np.uint8)
def save(im,path,q):
    os.makedirs(os.path.dirname(path),exist_ok=True); Image.fromarray(np.dstack([im[...,2::-1],im[...,3]]),'RGBA').save(path,quality=q,method=6,exact=False)
def still(skin):
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'compose.py')).read().split('row=[]')[0],globals()); return face(skin)
tot=0
for s in SK:
    b=still(s); cv2.imwrite(D+'still-'+s+'.png',np.clip(b,0,255).round().astype(np.uint8))
    sub='' if s=='classic' else s+'/'
    for dirn,(w,h),q in (('',(1528,1920),90),('s/',(382,480),88)):
        k=h/1280
        save(fit('body-'+s,w,h),O+dirn+sub+'body.webp',q); save(fit('still-'+s,w,h),O+dirn+sub+'still.webp',q)
        for n,(pw,ph) in (('pupil-l',(67,96)),('pupil-r',(58,96))): save(fit(n+'-'+s,round(pw*k),round(ph*k)),O+dirn+sub+n+'.webp',92)
        if s=='classic': save(fit('mouth',round(222*k),round(132*k)),O+dirn+'mouth.webp',92)
