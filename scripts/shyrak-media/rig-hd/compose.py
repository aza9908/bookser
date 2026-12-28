import cv2,numpy as np,sys
import os
W0 = os.environ.get('RIG_WORK', 'rig-work')   # layers in o1/, frames in f/, results in out/
D=os.path.join(W0,'o1/')
def face(skin):
    b=cv2.imread(D+f'body-{skin}.png',-1).astype(np.float32)
    def put(n,cx,cy,k=1.0):
        p=cv2.imread(D+n+'.png',-1).astype(np.float32); h,w=p.shape[:2]
        if k!=1: p=cv2.resize(p,None,fx=k,fy=k,interpolation=cv2.INTER_LINEAR); h,w=p.shape[:2]
        x,y=int(cx-w/2),int(cy-h/2); a=p[...,3:]/255; r=b[y:y+h,x:x+w]; r[...,:3]=r[...,:3]*(1-a)+p[...,:3]*a
    for side,(x,y) in (('l',(505,840)),('r',(735,838))):
        put(f'pupil-{side}-{skin}',x*2,y*2,1.12)
        cv2.circle(b,(int((x-10)*2*16),int((y-19)*2*16)),int(11*2*16),(255,255,255,255),-1,cv2.LINE_AA,4)
        cv2.circle(b,(int((x+9)*2*16),int((y+20)*2*16)),int(4.6*2*16),(255,246,232,255),-1,cv2.LINE_AA,4)
    put('mouth',(488+111)*2,(958+66)*2)
    return b
row=[]
for skin in sys.argv[1:]:
    b=cv2.resize(face(skin),(509,640),interpolation=cv2.INTER_AREA); a=b[...,3:]/255
    for bg in ((11,16,23),(218,236,247)): row.append((b[...,:3]*a+np.array(bg,np.float32)*(1-a)).astype(np.uint8))
cv2.imwrite(D+'skins.png',np.vstack([np.hstack(row[0::2]),np.hstack(row[1::2])]))
