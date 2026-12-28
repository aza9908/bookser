"""Bookser's rig at twice the pixels: the same drawing, clean edges, deep fire colours.
   python3 -I master.py RIG_DIR OUT_DIR"""
import sys, os, json, numpy as np, cv2
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
K = 2
rd = lambda n: cv2.imread(os.path.join(src, n + ".webp"), cv2.IMREAD_UNCHANGED)
body = rd("body"); H, W = body.shape[:2]; HH, WW = H * K, W * K
rgb, al = body[..., :3], body[..., 3].astype(np.float32) / 255
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# 1. his outline: solid pixels only. The half-transparent leftovers of the old card go.
need = np.where(yy < 150, .45, .86)
solid = (al > need).astype(np.uint8)
solid[:36] = 0
E = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
opened = cv2.morphologyEx(solid, cv2.MORPH_OPEN, E(15))
spot = np.zeros_like(solid); spot[330:375, 672:705] = 1          # the stray spark stuck to his side
solid = np.where(spot > 0, opened, solid).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(solid)
solid = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
ff = solid.copy(); cv2.floodFill(ff, np.zeros((H + 2, W + 2), np.uint8), (0, 0), 1); solid |= (ff == 0).astype(np.uint8)
cnt = max(cv2.findContours(cv2.GaussianBlur(solid * 255, (0, 0), 1.0).__gt__(127).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)[:, 0].astype(np.float64)
# even steps along the outline, then smooth: strongly on the long curves, barely at the tips
d = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[cnt, cnt[:1]], axis=0).T))]
N = int(d[-1]); s = np.arange(N) * d[-1] / N
p = np.c_[np.interp(s, d, np.r_[cnt[:, 0], cnt[0, 0]]), np.interp(s, d, np.r_[cnt[:, 1], cnt[0, 1]])]
def sm(a, sig):
    r = int(sig * 4); k = np.exp(-.5 * (np.arange(-r, r + 1) / sig) ** 2); k /= k.sum()
    return np.c_[[np.convolve(np.r_[a[-r:, i], a[:, i], a[:r, i]], k, "valid") for i in (0, 1)]].T
a5 = sm(p, 5); t1 = np.roll(a5, -9, 0) - a5; t0 = a5 - np.roll(a5, 9, 0)
turn = np.abs(np.arctan2(t0[:, 0] * t1[:, 1] - t0[:, 1] * t1[:, 0], (t0 * t1).sum(1)))
w = np.clip((turn - .35) / .7, 0, 1); r = 20; w = np.max(np.stack([np.roll(w, i) for i in range(-r, r + 1)]), 0)
w = np.convolve(np.r_[w[-30:], w, w[:30]], np.ones(61) / 61, "valid")[:, None]
line = sm(p, 9) * (1 - w) + sm(p, 2.2) * w
big = np.zeros((HH * 2, WW * 2), np.uint8)
cv2.fillPoly(big, [np.round((line + .5) * K * 2 * 256).astype(np.int32)], 255, cv2.LINE_AA, 8)
alpha = cv2.resize(big, (WW, HH), interpolation=cv2.INTER_AREA)
inside = (alpha > 127).astype(np.uint8)
depth = cv2.distanceTransform(inside, cv2.DIST_L2, 5) / K          # px of the old picture, from his edge

# 2. his own shading: colours bled past the old soft edge, the upscaler's grid removed, edges tightened
core = cv2.erode((al > .97).astype(np.uint8), E(7))
idx = cv2.distanceTransformWithLabels(1 - core, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]
ys, xs = np.where(core > 0); lut = np.zeros((idx.max() + 1, 2), np.int32); lut[idx[ys, xs]] = np.c_[ys, xs]
near = lut[idx]; base = rgb[near[..., 0], near[..., 1]]
base = np.where(core[..., None] > 0, base, cv2.GaussianBlur(base, (0, 0), 2.5))
up = cv2.resize(base, (WW, HH), interpolation=cv2.INTER_CUBIC)
for _ in range(3): up = cv2.bilateralFilter(up, 15, 14, 7)
def warp_sharp(im, amount=2.2, rounds=2):
    for _ in range(rounds):
        g = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
        e = sum(np.hypot(cv2.Sobel(g[..., c], cv2.CV_32F, 1, 0), cv2.Sobel(g[..., c], cv2.CV_32F, 0, 1)) for c in range(3))
        e = cv2.GaussianBlur(np.minimum(e, 160) / 160, (0, 0), 3.2)
        gx, gy = cv2.Sobel(e, cv2.CV_32F, 1, 0, scale=1 / 8), cv2.Sobel(e, cv2.CV_32F, 0, 1, scale=1 / 8)
        y, x = np.mgrid[0:im.shape[0], 0:im.shape[1]].astype(np.float32)
        k = amount * 16
        im = cv2.remap(im, x - np.clip(gx * k, -2.5, 2.5), y - np.clip(gy * k, -2.5, 2.5), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return im
up = warp_sharp(up)
np.savez_compressed(os.path.join(out, "stage.npz"), up=up, alpha=alpha, depth=depth.astype(np.float32))
cv2.imwrite(os.path.join(out, "stage.png"), np.dstack([up, alpha]))
