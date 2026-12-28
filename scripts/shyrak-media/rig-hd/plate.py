"""The forest without the recorded flame and without the blurred scraps of the old screen controls.
   python3 -I plate.py  → masks and a static patch for every frame"""
import cv2, numpy as np, glob
import os
W0 = os.environ.get('RIG_WORK', 'rig-work')   # layers in o1/, frames in f/, results in out/
D = os.path.join(W0,'f/')
fs = np.stack([cv2.imread(p) for p in sorted(glob.glob(D + '*.png'))])
H, W = fs.shape[1:3]
med = np.median(fs, 0).astype(np.uint8); mx = fs.max(0)
y, x = np.mgrid[0:H, 0:W]
lum = cv2.cvtColor(mx, cv2.COLOR_BGR2GRAY)
flame = ((lum > 150) & (x > 385) & (x < 725) & (y > 250) & (y < 684)).astype(np.uint8)
flame = cv2.morphologyEx(flame, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(flame); flame = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
ys, xs = np.where(flame); print('flame box', xs.min(), xs.max(), ys.min(), ys.max())
flame = cv2.dilate(flame, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (37, 37)))
hud = np.zeros((H, W), np.uint8)
for a, b, c, d in ((0, 0, 530, 262), (500, 22, 1040, 186), (1380, 0, 1920, 330), (1240, 720, 1860, 1010)): hud[b:d, a:c] = 1
# fill the holes with the light around them, near first, then far: fog has no edges
s = 6
def hole_fill(mask, sig):
    img = cv2.resize(med, (W // s, H // s), interpolation=cv2.INTER_AREA).astype(np.float32)
    w = (cv2.resize(mask, (W // s, H // s), interpolation=cv2.INTER_NEAREST) == 0).astype(np.float32)
    out = np.zeros_like(img); have = np.zeros_like(w)
    for g in sig:
        k = cv2.GaussianBlur(w, (0, 0), g); est = cv2.GaussianBlur(img * w[..., None], (0, 0), g) / np.maximum(k, 1e-6)[..., None]
        take = np.clip(k * 6, 0, 1) * (1 - have)
        out += est * take[..., None]; have += take
    out /= np.maximum(have, 1e-6)[..., None]
    out = cv2.GaussianBlur(out, (0, 0), 5)
    return cv2.resize(out, (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)
both = np.maximum(flame, hud)
f1, f2 = hole_fill(both, (3, 6, 12, 24, 48)), hole_fill(both, (9, 18, 36, 60))
near = cv2.GaussianBlur(flame.astype(np.float32), (0, 0), 20)[..., None]
fill = f1 * near + f2 * (1 - near)
soft_f = np.clip(cv2.GaussianBlur(cv2.dilate(flame, np.ones((9, 9), np.uint8)).astype(np.float32), (0, 0), 9) * 1.25, 0, 1)
grown = cv2.dilate(hud, np.ones((41, 41), np.uint8)).astype(np.float32)
soft_h = np.clip(cv2.GaussianBlur(grown, (0, 0), 24) * 1.15, 0, 1)
soft_h *= np.clip((330 - y) / 90, 0, 1) if False else 1
soft = np.maximum(soft_f, soft_h)
# the night deepens to the top, so the crown of the forest has no seams
sky = 1 - .55 * np.clip((300 - y) / 300, 0, 1) ** 1.3
np.savez_compressed(D + 'plate.npz', fill=fill, soft=soft, sky=sky.astype(np.float32))
one = med.astype(np.float32); out = (one * (1 - soft[..., None]) + fill * soft[..., None]) * sky[..., None]
cv2.imwrite(D + 'plate.png', out.astype(np.uint8)); cv2.imwrite(D + 'plate-b.jpg', np.clip(out * 1.6, 0, 255).astype(np.uint8))
