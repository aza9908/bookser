import cv2, numpy as np, subprocess as sp
import os
W0 = os.environ.get('RIG_WORK', 'rig-work')   # layers in o1/, frames in f/, results in out/
D=os.path.join(W0,'f/'); SRC=os.environ['FOREST_SRC']
W,H=3840,2092
z=np.load(D+'plate.npz'); fill=cv2.resize(z['fill'],(W,H),interpolation=cv2.INTER_CUBIC); soft=cv2.resize(z['soft'],(W,H),interpolation=cv2.INTER_LINEAR)
fill=np.clip(fill[...,::-1]*257,0,65535); sky=cv2.resize(z['sky'],(W,H),interpolation=cv2.INTER_LINEAR)
rng=np.random.default_rng(5); fill=np.clip(fill+(rng.random(fill.shape,np.float32)-.5)*150,0,65535).astype(np.float32)   # a grain, so the filled night has no bands
rois=[(0,0,1920,400),(1130,600,1920,1046),(350,220,760,740)]
rois=[tuple(v*2 for v in r) for r in rois]; rois=[(a,b,min(c,W),min(d,H)) for a,b,c,d in rois]
soft[800:,2260:] = soft[800:,2260:]
pre=[]
for i,(a,b,c,d) in enumerate(rois):
    s=(soft[b:d,a:c,None]).astype(np.float32); g=sky[b:d,a:c,None] if i==0 else 1; pre.append(((1-s)*g,fill[b:d,a:c]*s*g))
dec=sp.Popen(['ffmpeg','-v','error','-i',SRC,'-f','rawvideo','-pix_fmt','rgb48le','-'],stdout=sp.PIPE,bufsize=W*H*6)
grade="hue=s=1.42,format=yuv420p10le"
enc=sp.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb48le','-s',f'{W}x{H}','-r','30','-i','-','-filter_complex',
 f"[0:v]{grade},split=3[a][b][c];[b]scale=1920:1046:flags=lanczos,format=yuv420p[b1];[c]scale=1280:698:flags=lanczos,format=yuv420p[c1]",
 '-map','[a]','-c:v','libx265','-preset','medium','-crf','21','-pix_fmt','yuv420p10le','-tag:v','hvc1','-x265-params','log-level=error:keyint=60','-movflags','+faststart','scene-forest-2160-hevc.mp4',
 '-map','[b1]','-c:v','libx264','-preset','slow','-crf','19','-profile:v','high','-movflags','+faststart','scene-forest-1080.mp4',
 '-map','[c1]','-c:v','libx264','-preset','slow','-crf','20','-profile:v','high','-level','3.1','-movflags','+faststart','scene-forest-720.mp4'],stdin=sp.PIPE,cwd=os.path.join(W0,'out'))
n=0
while True:
    b=dec.stdout.read(W*H*6)
    if len(b)<W*H*6: break
    f=np.frombuffer(b,np.uint16).reshape(H,W,3).copy()
    for (x0,y0,x1,y1),(s,p) in zip(rois,pre):
        r=f[y0:y1,x0:x1].astype(np.float32); f[y0:y1,x0:x1]=(r*s+p).astype(np.uint16)
    enc.stdin.write(f.tobytes()); n+=1
enc.stdin.close(); enc.wait(); print('frames',n,'exit',enc.returncode)
