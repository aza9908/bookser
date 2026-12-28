"""The mouth and the pupils, traced from the owner's picture and drawn at the new size."""
import sys, os, numpy as np, cv2
out = sys.argv[1]; K = 2; SS = 4
def bez(p0, *segs, n=80):
    cur = np.array(p0, float); P = [cur[None]]
    for a, b, c in segs:
        a, b, c = (np.array(q, float) for q in (a, b, c)); t = np.linspace(0, 1, n)[1:, None]
        P.append((1-t)**3*cur + 3*(1-t)**2*t*a + 3*(1-t)*t*t*b + t**3*c); cur = c
    return np.vstack(P)
def fill(shape, pts):
    m = np.zeros((shape[0] * SS, shape[1] * SS), np.uint8)
    cv2.fillPoly(m, [np.round(pts * K * SS * 256).astype(np.int32)], 255, cv2.LINE_AA, 8)
    return cv2.resize(m, (shape[1], shape[0]), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
def over(c, m, rgb):
    rgb = np.array(rgb, np.float32); rgb = rgb[None, None] if rgb.ndim == 1 else rgb
    return c * (1 - m[..., None]) + rgb * m[..., None]
def vgrad(h, w, stops):
    y = np.linspace(0, 1, h); ks = [k for k, _ in stops]; cs = np.array([c for _, c in stops], np.float32)
    return np.repeat(np.stack([np.interp(y, ks, cs[:, i]) for i in range(3)], 1)[:, None], w, 1).astype(np.float32)
save = lambda name, c, a: cv2.imwrite(os.path.join(out, name + ".png"), np.dstack([np.clip(c, 0, 255)[..., ::-1], np.clip(a, 0, 1) * 255]).round().astype(np.uint8))

# mouth: rig box x 488, y 958, 222 x 132
w, h = 222, 132; S = (h * K, w * K)
o = np.array([450 - 488, 920 - 958], float)
lip = bez((58, 51), ((108, 62), (178, 72), (248, 71)), ((244, 112), (208, 163), (154, 163)), ((100, 163), (49, 108), (50, 66)), ((50, 56), (52, 50), (58, 51))) + o
c0 = lip.mean(0)
grow = lambda pts, k: pts + (pts - c0) / np.linalg.norm(pts - c0, axis=1, keepdims=True) * k
edge, inner = fill(S, grow(lip, 1.6)), fill(S, grow(lip, -2.6))
c = np.zeros((*S, 3), np.float32) + np.array((206, 74, 12), np.float32)
c = over(c, inner, vgrad(S[0], S[1], [(0, (120, 14, 8)), (.35, (142, 20, 10)), (1, (196, 42, 18))]))
ton = cv2.ellipse2Poly((0, 0), (720, 420), 14, 0, 360, 2).astype(float) / 10 + np.array([118, 143]) + o
tm = cv2.GaussianBlur(fill(S, ton), (0, 0), 1.1) * inner
c = over(c, tm, vgrad(S[0], S[1], [(0, (236, 92, 62)), (.55, (232, 88, 58)), (1, (250, 122, 84))]))
teeth = bez((80, 55), ((92, 80), (128, 92), (170, 91)), ((200, 90), (214, 83), (221, 70)), ((178, 72), (120, 66), (80, 55))) + o
c = over(c, fill(S, teeth) * inner, vgrad(S[0], S[1], [(0, (255, 236, 212)), (.3, (255, 247, 232)), (1, (255, 252, 246))]))
save("mouth", c, edge)

# pupils: deep, with a warm glow at the bottom, in each flame's own colour
GLOW = {"classic": ((58,20,8), (44,14,6), (74,25,9), (138,58,18), (214,112,36)),
        "moon": ((14,22,70), (8,14,52), (18,32,96), (40,78,180), (110,164,255)),
        "emerald": ((4,50,30), (2,36,22), (6,70,42), (14,122,72), (90,226,150)),
        "amethyst": ((46,14,78), (34,8,60), (62,20,104), (110,48,170), (214,134,250)),
        "gold": ((74,38,6), (58,28,4), (94,50,8), (158,94,16), (244,184,60))}
for skin, (rim, a0, a1, a2, a3) in GLOW.items():
    for name, (w, h), (rx, ry), ang in (("pupil-l", (67, 96), (27.4, 41.8), 9), ("pupil-r", (58, 96), (22.6, 41.8), -7)):
        S = (h * K, w * K)
        e = cv2.ellipse2Poly((0, 0), (int(rx * 100), int(ry * 100)), ang, 0, 360, 1).astype(float) / 100 + np.array([w / 2, h / 2])
        a = fill(S, e)
        c = vgrad(S[0], S[1], [(0, a0), (.42, a1), (.72, a2), (.95, a3)])
        lip2 = fill(S, (e - [w / 2, h / 2]) * .86 + [w / 2, h / 2])
        c = over(np.zeros_like(c) + np.array(rim, np.float32), cv2.GaussianBlur(lip2, (0, 0), 2.2), c)
        save(name + "-" + skin, c, a)
