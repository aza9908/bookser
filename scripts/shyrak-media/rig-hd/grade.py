import sys, os, numpy as np, cv2
out = sys.argv[1]
z = np.load(os.path.join(out, "stage.npz")); up, alpha, depth = z["up"].astype(np.float32), z["alpha"], z["depth"]
HH, WW = alpha.shape; K = 2
y, x = np.mgrid[0:HH, 0:WW].astype(np.float32); X, Y = x / K, y / K
B, G, R = up[..., 0], up[..., 1], up[..., 2]
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

def eyes():
    """The two whites as the renderer clips them (bookserRig.ts eyeContour)."""
    def bez(pts, steps=60):
        P = [np.array(pts[0], float)]; cur = P[0]
        for a, b, c in pts[1:]:
            a, b, c = map(lambda q: np.array(q, float), (a, b, c)); t = np.linspace(0, 1, steps)[1:, None]
            P.append((1-t)**3*cur + 3*(1-t)**2*t*a + 3*(1-t)*t*t*b + t**3*c); cur = c
        return np.vstack([p.reshape(-1, 2) for p in P])
    L = bez([(483,673), ((537,671),(565,747),(562,810)), ((560,879),(494,957),(430,938)), ((379,926),(361,884),(364,829)), ((367,762),(429,673),(483,673))])
    r = bez([(721,668), ((807,685),(863,888),(783,934)), ((729,956),(675,852),(678,755)), ((680,696),(696,665),(721,668))])
    ms = []
    for c in (L, r):
        m = np.zeros((HH * 2, WW * 2), np.uint8); cv2.fillPoly(m, [np.round(c * K * 2 * 256).astype(np.int32)], 255, cv2.LINE_AA, 8)
        ms.append(cv2.resize(m, (WW, HH), interpolation=cv2.INTER_AREA).astype(np.float32) / 255)
    return ms

FLAME = {
 "classic": [(0,(255,250,232)),(.10,(255,244,206)),(.20,(255,234,166)),(.34,(255,213,108)),(.50,(255,178,58)),(.65,(254,143,32)),(.80,(243,107,18)),(1.0,(216,74,10))],
 "moon": [(0,(250,252,255)),(.10,(235,242,255)),(.20,(208,223,255)),(.34,(168,196,255)),(.50,(122,162,253)),(.65,(84,128,243)),(.80,(52,94,222)),(1.0,(30,60,180))],
 "emerald": [(0,(250,255,250)),(.10,(228,255,238)),(.20,(188,250,216)),(.34,(128,240,180)),(.50,(66,220,140)),(.65,(26,194,110)),(.80,(10,160,88)),(1.0,(4,118,66))],
 "amethyst": [(0,(255,250,255)),(.10,(249,235,255)),(.20,(234,209,255)),(.34,(214,170,255)),(.50,(188,128,251)),(.65,(158,92,242)),(.80,(126,62,224)),(1.0,(94,34,184))],
 "gold": [(0,(255,253,234)),(.10,(255,248,200)),(.20,(255,238,146)),(.34,(255,221,90)),(.50,(252,194,44)),(.65,(240,163,24)),(.80,(218,128,12)),(1.0,(178,92,6))],
}
FACE = {
 "classic": [(0,(255,250,232)),(.20,(255,235,172)),(.36,(255,205,112)),(.50,(255,172,72)),(.65,(253,143,46)),(.80,(244,116,26)),(1.0,(226,88,14))],
 "moon": [(0,(250,252,255)),(.20,(213,226,255)),(.36,(174,197,252)),(.50,(140,168,246)),(.65,(110,142,238)),(.80,(70,106,222)),(1.0,(44,76,194))],
 "emerald": [(0,(250,255,250)),(.20,(192,250,218)),(.36,(140,240,186)),(.50,(100,226,158)),(.65,(68,208,134)),(.80,(28,172,98)),(1.0,(12,138,76))],
 "amethyst": [(0,(255,250,255)),(.20,(240,214,255)),(.36,(240,180,250)),(.50,(232,148,244)),(.65,(212,122,240)),(.80,(148,74,230)),(1.0,(112,44,202))],
 "gold": [(0,(255,253,234)),(.20,(255,238,152)),(.36,(255,214,100)),(.50,(253,188,62)),(.65,(244,160,40)),(.80,(222,128,18)),(1.0,(190,96,10))],
}
BASE = {"classic": (208, 230, 255), "moon": (170, 240, 255), "emerald": (196, 255, 244), "amethyst": (194, 222, 255), "gold": (255, 252, 226)}
EDGE = {"classic": (104, 160, 248), "moon": (60, 190, 250), "emerald": (50, 214, 196), "amethyst": (112, 142, 255), "gold": (252, 196, 70)}
def ramp(o, table):
    ks = [k for k, _ in table]; cs = np.array([c for _, c in table], np.float32)
    return np.dstack([np.interp(o, ks, cs[:, i]) for i in (2, 1, 0)]).astype(np.float32)

def orange():
    o = np.clip((R - B) / np.maximum(R, 1), 0, 1)
    # three torn scraps of the old card at his base: take the colour from right above them
    m = np.zeros((HH, WW), np.uint8)
    for poly in ([(126,1088),(160,1088),(214,1150),(206,1168),(120,1118)], [(292,1180),(384,1190),(384,1222),(292,1214)], [(612,1172),(772,1160),(790,1230),(600,1234)], [(838,1130),(880,1080),(912,1060),(905,1085),(850,1140)],
                 [(530,958),(560,962),(662,976),(662,1000),(590,1000),(530,985)]):
        cv2.fillPoly(m, [np.array(poly, np.int32) * K], 1)
    small = cv2.resize((o * 255).astype(np.uint8), (WW // 8, HH // 8), interpolation=cv2.INTER_AREA)
    out = 1 - (alpha > 250).astype(np.uint8)
    sm = cv2.resize(np.maximum(m, out), (WW // 8, HH // 8), interpolation=cv2.INTER_NEAREST)
    f = cv2.inpaint(small, sm, 6, cv2.INPAINT_TELEA)
    f = cv2.GaussianBlur(cv2.resize(f, (WW, HH), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255, (0, 0), 10)
    soft = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 7)
    o = o * (1 - soft) + f * soft
    # his blush is a soft glow, not a patch: blur it, but keep the rings and the whites sharp
    blob = lambda cx, cy, rx, ry: np.exp(-np.clip(((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 - .55, 0, None) * 2.4)
    ring = np.zeros((HH, WW), np.uint8)
    for (cx, cy), (rx, ry), an in (((447, 790), (128, 185), 12), ((752, 775), (98, 172), -10)):
        cv2.ellipse(ring, (int(cx * K), int(cy * K)), (int(rx * K), int(ry * K)), an, 0, 360, 1, -1)
    away = np.clip(cv2.distanceTransform(1 - ring, cv2.DIST_L2, 5) / K / 26, 0, 1)
    cheek = np.maximum(blob(300, 935, 150, 140), blob(850, 940, 95, 140)) * away * smooth(905, 880, X)
    sml = cv2.resize(o, (WW // 4, HH // 4), interpolation=cv2.INTER_AREA)
    calm = cv2.resize(cv2.GaussianBlur(sml, (0, 0), 13), (WW, HH), interpolation=cv2.INTER_CUBIC)
    return o * (1 - cheek) + calm * .84 * cheek

def paint(name="classic"):
    o = orange()
    cool = np.clip((B - R + 22) / 40, 0, 1) * smooth(960, 1170, Y)
    # a flame is hottest inside and burns deeper at its edges and tips
    heart = np.exp(-(((X - 505) / 330) ** 2 + ((Y - 905) / 250) ** 2))
    tip = smooth(560, 60, Y)
    low = smooth(1010, 1210, Y)
    rim = np.exp(-(depth / 21) ** 1.15) * (.46 - .24 * low) + .15 * np.exp(-depth / 90) * (1 - low)
    zone = smooth(585, 625, Y) * smooth(1075, 1040, Y) * smooth(178, 215, X) * smooth(912, 890, X)
    face = zone * smooth(.24, .40, o) * smooth(14, 34, depth)   # rings and cheeks keep their own, softer depth
    q = np.clip(o * 1.06 + rim + .13 * tip - .05 * heart, 0, 1)
    c = ramp(q, FLAME[name]) * (1 - face[..., None]) + ramp(np.clip(o * 1.03, 0, 1), FACE[name]) * face[..., None]
    blue = np.array(BASE[name][::-1], np.float32)
    k = (np.clip(cool, 0, 1) * .66)[..., None]
    c = c * (1 - k * 1.1) + blue * k * 1.1
    # the blue foot of a real flame: a thin cool edge that also draws his base on a light page
    foot = (np.exp(-(depth / 11) ** 1.2) * smooth(1085, 1190, Y) * .85)[..., None]
    return c * (1 - foot) + np.array(EDGE[name][::-1], np.float32) * foot, q


def eye_white(c, rim, skin=(255, 253, 250), shade_rgb=(250, 196, 140)):
    line = np.array(rim[::-1], np.float32)
    for m, top in zip(eyes(), (672, 666)):
        ring = cv2.GaussianBlur(cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))), (0, 0), 1.2)[..., None]
        c = c * (1 - ring) + line * ring                      # one clean line where the white meets the skin
        t = np.clip(1 - (Y - top) / 80, 0, 1) ** 1.6 * .5
        w = np.array(skin[::-1], np.float32) * (1 - t[..., None]) + np.array(shade_rgb[::-1], np.float32) * t[..., None]
        c = c * (1 - m[..., None]) + w * m[..., None]
    return c

if __name__ == "__main__":
    for name in FLAME:
        c, q = paint(name)
        rim = FACE[name][5][1]
        tint = tuple(int(255 * .45 + v * .55) for v in FACE[name][3][1])
        c = eye_white(c, rim, shade_rgb=tint)
        cv2.imwrite(os.path.join(out, "body-" + name + ".png"), np.dstack([np.clip(c, 0, 255), alpha]).round().astype(np.uint8))
