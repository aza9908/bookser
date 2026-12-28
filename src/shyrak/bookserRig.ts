/**
 * Bookser's 2.5D rig: the owner's front-facing «Классика» picture (Market, screenshot 05) brought to life.
 * Layers from scripts/shyrak-media/rig-hd/: the same drawing at 1920 px with a clean outline and deep
 * fire colours, in the five flames of the Market (the body, the two pupils, the mouth, the real spark).
 *
 * He STANDS (owner, 2026-12-18): his position and size are fixed to the pixel in every mood; no hop,
 * breathing scale, squash or lean (test/bookserStill.browser.mjs checks the body box over 10 s). Per frame
 * (canvas 2D, no dependencies):
 *  1. the face: body, pupils drifting inside their eye whites, a blink (cream upper and lower lids meeting at
 *     a lash line in his eye-ring colour, eased 90/50/130 ms; every 4-7 s while he speaks), the mouth opening
 *     from its upper lip with the voice envelope;
 *  2. the flame: the face is drawn in horizontal strips, the top ones shifted a few pixels by a slow wave
 *     (the body below the eyes never moves);
 *  3. the conversational palette and reading light blend over the same fixed silhouette.
 * Frame rate is capped (30 fps, 20 for small sizes); the caller stops it off-screen and while the mic listens.
 */
import geo from "./bookserRig.json";
import { isNativeApp } from "@/lib/platform";
import type { FlameFrame } from "@/lib/flameResponse";
import type { ShyraqMood } from "@/lib/shyraqMotion";
import { createExpression, expressionEyes, type BookserFrame, type ExpressionInput } from "./bookserExpression";
import { createGaze, pupilOffset, type GazeMood } from "./bookserGaze";
import type { VoiceShape } from "@/lib/guideArticulation";
import { mouthPose, stepPose, QUIET_MOUTH, REST_MOUTH, type MouthPose } from "./bookserMouth";
import type { SkinId } from "./drawShyrak";

/** Without a viseme (a level only): a plain open vowel scaled by loudness. */
const LOUDNESS: VoiceShape = { round: 0.1, wide: 0.5, opening: 0.85, seal: 0 };

export type RigMood = GazeMood;
export interface RigHandle {
  lookAt(x: number, y: number): void;
  setExpression(input: ExpressionInput): void;
  setMood(m: RigMood): void;
  setLevel(v: number, shape?: VoiceShape, tone?: ShyraqMood): void;
  /** A joyful flare with sparks; he stays where he stands. */
  celebrate(): void;
  /** A touch: he laughs with his eyes and the flame flares under the finger. */
  poke(): void;
  start(): void; stop(): void; destroy(): void;
  /** Draw one frame at a given time (ms) with a fixed step: deterministic tests and captures. Resolves once the layers are in. */
  renderAt(now: number, dt?: number): Promise<void>;
}

/** Per-mood targets; every frame blends them by weights that ease toward the current mood (~300 ms). */
const MOODS: RigMood[] = ["idle", "speaking", "happy", "thinking", "sleepy"];
const LOOK: Record<RigMood, { mouth: number; sway: number; speed: number }> = {
  idle: { mouth: 1, sway: 0.032, speed: 0.72 },
  speaking: { mouth: 0.8, sway: 0.006, speed: 0.8 },
  happy: { mouth: 1.1, sway: 0.037, speed: 0.95 },
  thinking: { mouth: 0.6, sway: 0.006, speed: 0.8 },
  sleepy: { mouth: 0.4, sway: 0.005, speed: 0.6 },
};

const BASE = "/shyrak/bookser/rig/";
/** Two renditions of the same layers: full (1920 px) and small (480 px) for avatars up to ~150 px. */
export type RigSize = "full" | "small";
const DIR: Record<RigSize, string> = { full: BASE, small: BASE + "s/" };
/** The web keeps files for a day; a new edition of the pictures needs a new address. Capacitor reads literal names. */
const EDITION = isNativeApp ? "" : "?v=hd1";
const skinDir = (skin: SkinId) => skin === "classic" ? "" : skin + "/";
type Layers = { body: HTMLImageElement; pupilL: HTMLImageElement; pupilR: HTMLImageElement; mouth: HTMLImageElement; spark: HTMLImageElement };
const layers: Record<string, Promise<Layers> | undefined> = {};
const load = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image(); img.decoding = "async"; img.onload = () => resolve(img); img.onerror = reject; img.src = url + ".webp" + EDITION;
});
export function loadRig(size: RigSize = "full", skin: SkinId = "classic") {
  const key = size + skin, own = DIR[size] + skinDir(skin);
  const pending = layers[key] ??= Promise.all([load(own + "body"), load(own + "pupil-l"), load(own + "pupil-r"), load(DIR[size] + "mouth"), load(DIR[size] + "spark")])
    .then(([body, pupilL, pupilR, mouth, spark]) => ({ body, pupilL, pupilR, mouth, spark }));
  pending.catch(() => { delete layers[key]; });
  return pending;
}
export const rigStill = (skin: SkinId = "classic") => BASE + skinDir(skin) + "still.webp" + EDITION;
export const rigStillSet = (skin: SkinId = "classic") =>
  `${BASE}s/${skinDir(skin)}still.webp${EDITION} ${Math.round(geo.width * 0.375)}w, ${rigStill(skin)} ${Math.round(geo.width * LAYER)}w`;
export const RIG_W = geo.width, RIG_H = geo.height;
/** The full layers carry this many pixels per unit of the geometry. */
export const LAYER = 1.5;
/** Margin around the rig in the canvas (glow, sway, sparks), as a fraction of the rig height. */
export const RIG_PAD = 0.12;

type Rgb = [number, number, number];
/** What the renderer paints itself, in each flame's own colours: the lids, the lash line, his glow and the edge on light pages. */
const PAINT: Record<SkinId, { lid: [Rgb, Rgb]; lash: Rgb; glow: string; rim: string }> = {
  classic: { lid: [[244, 126, 36], [255, 194, 102]], lash: [148, 52, 10], glow: "#ff9a33", rim: "#8a4514" },
  moon: { lid: [[84, 118, 228], [174, 199, 255]], lash: [26, 48, 140], glow: "#7fa6ff", rim: "#2c3f86" },
  emerald: { lid: [[44, 186, 112], [148, 239, 189]], lash: [6, 88, 48], glow: "#4fe0a0", rim: "#0b5a38" },
  amethyst: { lid: [[158, 84, 233], [225, 178, 252]], lash: [74, 22, 140], glow: "#b98aff", rim: "#4a2384" },
  gold: { lid: [[234, 150, 34], [255, 214, 112]], lash: [138, 72, 6], glow: "#ffc94a", rim: "#8a5a10" },
};

/** Render at Retina density without enlarging the 1920-pixel body.
 * An even face width keeps both offscreen blits centred on whole pixels. */
export function rigPixels(height: number, dpr: number) {
  const ratio = Math.min(dpr || 1, 3, RIG_H * LAYER * (1 + 2 * RIG_PAD) / Math.max(1, height));
  const canvasHeight = Math.max(32, Math.round(height * ratio));
  const scale = Math.min(LAYER, canvasHeight / (1 + 2 * RIG_PAD) / RIG_H);
  const faceHeight = Math.ceil(RIG_H * scale);
  const faceWidth = Math.ceil(RIG_W * scale / 2) * 2;
  const variant: RigSize = faceHeight <= RIG_H * .375 ? "small" : "full";
  return { ratio, canvasHeight, scale, faceHeight, faceWidth, variant };
}

const smooth = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function createRig(canvas: HTMLCanvasElement, opts: { small?: boolean; skin?: SkinId; onPaint?: () => void } = {}): RigHandle {
  const skin = opts.skin ?? "classic", paint = PAINT[skin];
  let variant: RigSize | undefined;
  const ctx = canvas.getContext("2d")!;
  const face = document.createElement("canvas");
  const fctx = face.getContext("2d")!;
  /** The body once, scaled to this size at high quality: every frame then copies it pixel for pixel. */
  const fitted = document.createElement("canvas");
  const glow = document.createElement("canvas");
  const warp = document.createElement("canvas");
  const rim = document.createElement("canvas");   // a soft warm-brown edge for light pages, where cream on cream fades
  const wctx = warp.getContext("2d")!;
  let L: Layers | undefined;
  let mood: RigMood = "idle";
  let level = 0, levelS = 0;
  let tone: ShyraqMood | undefined, input: ExpressionInput = {};
  const react = createExpression();
  let voiceShape: VoiceShape | undefined;
  const pose: MouthPose = { ...REST_MOUTH }, target: MouthPose = { ...REST_MOUTH };
  const weight: Record<RigMood, number> = { idle: 1, speaking: 0, happy: 0, thinking: 0, sleepy: 0 };
  const blend = (key: keyof typeof LOOK.idle) => MOODS.reduce((sum, m) => sum + weight[m] * LOOK[m][key], 0);
  let swayPhase = 0;   // an integrated phase: changing the rate never jumps
  let raf = 0, running = false, last = 0, lastDraw = 0;
  const t0 = performance.now();
  // state
  const gaze = createGaze();
  let laughing = 0;
  let flare = 0, poked = 0;   // a burst of joy and the laugh under a finger, both fading by themselves
  let painted = false, destroyed = false;
  let blinkAt = performance.now() + rand(1500, 4000), blink = 0, lidRest = 0;
  let scale = 1;

  function size() {
    const r = canvas.getBoundingClientRect();
    const pixels = rigPixels(r.height, window.devicePixelRatio);
    const w = Math.max(32, Math.round(r.width * pixels.ratio));
    const { canvasHeight: h, faceWidth: fw, faceHeight: fh } = pixels;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    pick(pixels.variant);
    scale = pixels.scale;
    if (face.width !== fw || face.height !== fh) {
      face.width = fw; face.height = fh;
      warp.width = fw + 2 * Math.ceil(fw * 0.06); warp.height = fh;
      if (L) { fitBody(); makeGlow(); }
    }
  }
  function fitBody() {
    if (!L) return;
    fitted.width = face.width; fitted.height = face.height;
    const c = fitted.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    // A long way down goes in halves, or thin tips alias.
    let source: CanvasImageSource = L.body, w = L.body.naturalWidth, h = L.body.naturalHeight;
    while (w > face.width * 2.2) {
      const step = document.createElement("canvas");
      step.width = Math.ceil(w / 2); step.height = Math.ceil(h / 2);
      const g = step.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(source, 0, 0, step.width, step.height);
      source = step; w = step.width; h = step.height;
    }
    c.drawImage(source, 0, 0, face.width, face.height);
  }
  function makeGlow() {
    if (!L) return;
    const pad = Math.round(face.height * RIG_PAD * 0.9);
    glow.width = face.width + 2 * pad; glow.height = face.height + 2 * pad;
    const g = glow.getContext("2d")!;
    g.clearRect(0, 0, glow.width, glow.height);
    g.filter = `blur(${Math.max(3, face.height * 0.035)}px)`;
    g.drawImage(L.body, pad, pad, face.width, face.height);
    g.filter = "none";
    g.globalCompositeOperation = "source-in";
    g.fillStyle = paint.glow;
    g.fillRect(0, 0, glow.width, glow.height);
    rim.width = glow.width; rim.height = glow.height;
    const r = rim.getContext("2d")!;
    r.clearRect(0, 0, rim.width, rim.height);
    r.filter = `blur(${Math.max(1.5, face.height * 0.012)}px)`;
    r.drawImage(L.body, pad, pad, face.width, face.height);
    r.filter = "none";
    r.globalCompositeOperation = "source-in";
    r.fillStyle = paint.rim;
    r.fillRect(0, 0, rim.width, rim.height);
  }

  // The whites in the source artwork are asymmetric. Use the same traced
  // contour for shading and eyelids so neither leaves slivers at the rim.
  function eyeContour(right: boolean) {
    if (right) {
      fctx.moveTo(721, 668);
      fctx.bezierCurveTo(807, 685, 863, 888, 783, 934);
      fctx.bezierCurveTo(729, 956, 675, 852, 678, 755);
      fctx.bezierCurveTo(680, 696, 696, 665, 721, 668);
    } else {
      fctx.moveTo(483, 673);
      fctx.bezierCurveTo(537, 671, 565, 747, 562, 810);
      fctx.bezierCurveTo(560, 879, 494, 957, 430, 938);
      fctx.bezierCurveTo(379, 926, 361, 884, 364, 829);
      fctx.bezierCurveTo(367, 762, 429, 673, 483, 673);
    }
    fctx.closePath();
  }

  // Re-light the original pixels with two blend passes. Multiplication
  // keeps the artist's shaded contours. Screen supplies the blue in the
  // cool shadows and the bright gold at the tips. Leave eye whites untouched.
  function tintBody(f: FlameFrame) {
    if (!L || Math.max(f.heat, f.frost, f.joy, f.pride, f.wonder, f.laugh) < .002) return;
    const joy = Math.min(1, f.joy + f.laugh);
    const r = 255 - 168 * f.frost;
    const g = 255 - 132 * f.heat - 133 * f.frost - 25 * f.pride - 23 * joy - 51 * f.wonder;
    const b = 255 - 125 * f.heat - 126 * f.pride - 57 * joy;
    fctx.save();
    fctx.beginPath();
    fctx.rect(0, 0, RIG_W, RIG_H);
    eyeContour(false);
    eyeContour(true);
    fctx.clip("evenodd");
    fctx.globalCompositeOperation = "multiply";
    const fire = fctx.createRadialGradient(550, 1020, 0, 550, 1020, 880);
    const colour = (k: number) => `rgb(${255 - k * (255 - r)},${255 - k * (255 - g)},${255 - k * (255 - b)})`;
    fire.addColorStop(0, colour(.37));
    fire.addColorStop(.54, colour(.84));
    fire.addColorStop(1, colour(1.17));
    fctx.fillStyle = fire;
    fctx.fillRect(0, 0, RIG_W, RIG_H);
    fctx.globalCompositeOperation = "screen";
    fctx.fillStyle = `rgb(${36 * f.wonder},${55 * f.frost + 12 * joy + 36 * f.pride},${167 * f.frost + 124 * f.wonder})`;
    fctx.fillRect(0, 0, RIG_W, RIG_H);
    fctx.restore();
    fctx.globalCompositeOperation = "destination-in";
    fctx.drawImage(L.body, 0, 0, RIG_W, RIG_H);
    fctx.globalCompositeOperation = "source-over";
  }

  /** The heart of the flame breathes light. His outline never moves. */
  function burn(now: number, f: BookserFrame) {
    const beat = .5 + .5 * Math.sin(now / 620) * Math.sin(now / 1370 + 1);
    const heart = fctx.createRadialGradient(520, 960, 30, 520, 900, 560);
    heart.addColorStop(0, `rgba(255,250,226,${.05 + .11 * beat + .22 * flare + .1 * f.light})`);
    heart.addColorStop(1, "rgba(255,250,226,0)");
    fctx.save();
    fctx.beginPath(); fctx.rect(0, 0, RIG_W, RIG_H); eyeContour(false); eyeContour(true); fctx.clip("evenodd");
    fctx.globalCompositeOperation = "source-atop";
    fctx.fillStyle = heart;
    fctx.fillRect(0, 0, RIG_W, RIG_H);
    fctx.restore();
  }

  function drawFace(now: number, dt: number, f: BookserFrame) {
    if (!L) return;
    const s = scale;
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, face.width, face.height);
    fctx.imageSmoothingQuality = "high";
    fctx.drawImage(fitted, 0, 0);
    fctx.setTransform(s, 0, 0, s, 0, 0);
    tintBody(f);
    burn(now, f);
    const expression = expressionEyes(f);
    expression.squint = Math.max(expression.squint, poked);
    expression.upper = Math.max(expression.upper, poked); expression.lower = Math.max(expression.lower, poked);
    const pupil = gaze.advance(mood, dt);
    if (now > blinkAt) { blink = now; blinkAt = now + (mood === "speaking" ? rand(4000, 7000) : Math.random() < .2 ? 260 : rand(2800, 6000)); }
    const b = blink ? now - blink : Infinity;
    // eased: close 90 ms, hold 50, open 130 (5 + 3 + 8 frames at 60 Hz)
    const ease = (u: number) => u * u * (3 - 2 * u);
    const blinkClose = b < 90 ? ease(b / 90) : b < 140 ? 1 : b < 270 ? 1 - ease((b - 140) / 130) : 0;
    lidRest = smooth(lidRest, mood === "sleepy" ? 0.62 + 0.08 * Math.sin(now / 900) : 0, 3, dt);
    const lid = Math.max(blinkClose, lidRest);
    geo.eyes.forEach((e, i) => {
      const img = i === 0 ? L!.pupilL : L!.pupilR;
      fctx.save();
      fctx.beginPath();
      eyeContour(i === 1);
      fctx.clip();
      // Move the pupil centres, not the original inward-looking crop positions.
      const free = 1 - expression.focus;
      const offset = pupilOffset(pupil.x * free, Math.max(-1, Math.min(1, pupil.y * free + expression.gazeY)), i === 1);
      const px = e.cx + e.rx * offset.x, py = e.cy + e.ry * offset.y;
      const w = e.pupil.w * expression.pupil, h = e.pupil.h * expression.pupil;
      fctx.drawImage(img, px - w / 2, py - h / 2, w, h);
      // The camp fire in his eyes: one clear light above, a small warm one below.
      fctx.beginPath();
      fctx.arc(px - w * .13, py - h * .2, w * .155, 0, Math.PI * 2);
      fctx.fillStyle = "#fff";
      fctx.fill();
      fctx.beginPath();
      fctx.arc(px + w * .15, py + h * .2, w * .068, 0, Math.PI * 2);
      fctx.fillStyle = "#fff4e0d9";
      fctx.fill();
      const upper = lid + (1 - lid) * expression.upper;
      const lower = lid + (1 - lid) * expression.lower;
      if (upper > .01 || lower > .01) {
        fctx.translate(e.cx, e.cy);
        fctx.rotate(expression.tilt * (i ? -1 : 1) * (1 - lid));
        fctx.translate(-e.cx, -e.cy);
        // The arcs share one seam as the blink closes. Both lids extend
        // well past the clip, including during the steepest inward tilt.
        const top = e.cy - e.ry * 1.05, bottom = e.cy + e.ry * 1.05;
        // A laugh lifts both lids to one crescent. The cheeks rise
        // a little higher on the louder syllable.
        const { squint } = expression;
        const meet = e.cy + e.ry * (.1 - (.18 + .08 * (f.tickleFace?.beat ?? 0)) * squint);
        const edge = top + upper * (meet - top), low = bottom - lower * (bottom - meet);
        const left = e.cx - e.rx * 2, right = e.cx + e.rx * 2;
        const blinkCurve = e.ry * (.35 + .35 * lid);
        const relax = (1 - squint) ** 2;
        const arch = -.94 * e.ry * (1 - relax);
        const curve = blinkCurve * relax + arch;
        const lift = (blinkCurve * lid - .48 * e.ry * (1 - lid)) * relax + arch;
        // The lids are his own skin, so they follow the mood's palette like the body around them.
        const ice = f.frost, red = f.heat;
        const mixed = ([r, g, b]: Rgb, cold: Rgb) => `rgb(${r + (cold[0] - r) * ice},${g + (cold[1] - g) * ice - 52 * red},${b + (cold[2] - b) * ice - 24 * red})`;
        const shade = fctx.createLinearGradient(0, top, 0, bottom);
        shade.addColorStop(0, mixed(paint.lid[0], [62, 128, 226]));
        shade.addColorStop(.62, mixed(paint.lid[1], [150, 200, 252]));
        shade.addColorStop(1, mixed(paint.lid[0], [62, 128, 226]));
        fctx.fillStyle = shade;
        fctx.beginPath();
        fctx.moveTo(left, edge - curve);
        fctx.quadraticCurveTo(e.cx, edge + curve, right, edge - curve);
        fctx.lineTo(right, top - e.ry);
        fctx.lineTo(left, top - e.ry);
        fctx.fill();
        fctx.beginPath();
        fctx.moveTo(left, low - lift);
        fctx.quadraticCurveTo(e.cx, low + lift, right, low - lift);
        fctx.lineTo(right, bottom + e.ry);
        fctx.lineTo(left, bottom + e.ry);
        fctx.fill();
        const [r, g, bl] = paint.lash;
        fctx.strokeStyle = `rgba(${r - 110 * ice},${g + 10 * ice - 24 * red},${bl + 116 * ice},${Math.min(1, upper * 3)})`;
        fctx.lineWidth = Math.max(2, e.rx * .13 + e.ry * .06 * squint);
        fctx.beginPath();
        fctx.moveTo(left, edge - curve);
        fctx.quadraticCurveTo(e.cx, edge + curve, right, edge - curve);
        fctx.stroke();
      }
      fctx.restore();
    });
    // mouth: lip-sync. While he speaks the pose follows the guide's viseme (letters with timestamps, or the
    // audio's formants), blended over ~65 ms (lips close in ~35 ms; at most ~12 shapes a second); between words it
    // settles into a gentle closed smile; otherwise the mood's resting smile from the picture.
    levelS = smooth(levelS, Math.min(1, level), level > levelS ? 1 / 0.08 : 1 / 0.2, dt);
    const tickle = f.tickleFace?.amount ?? 0;
    const speakingNow = weight.speaking > 0.5 || !!f.reply;
    const grin = speakingNow ? 0 : Math.max(f.tickleFace?.smile ?? 0, poked);
    if (f.reply) mouthPose(f.reply.shape, f.reply.level, target);
    else if (speakingNow && voiceShape && level > 0.035) mouthPose(voiceShape, level, target);
    else if (speakingNow && !voiceShape && level > 0.05) mouthPose(LOUDNESS, level, target);
    else if (speakingNow) { target.height = QUIET_MOUTH.height; target.width = QUIET_MOUTH.width; target.round = 0; }
    else {
      target.height = blend("mouth") * (1 - .24 * f.pride - .23 * f.wonder) + .28 * f.beat;
      target.width = 1 - .33 * f.wonder + .12 * f.pride + .1 * f.joy + .06 * f.laugh;
      target.round = f.wonder;
      if (grin) {
        // Keep the original painted smile. The corners spread first,
        // then the jaw drops in time with each audible chuckle.
        const beat = f.tickleFace?.beat ?? .5 + .5 * Math.sin(now / 62);
        target.height += (.69 + .76 * beat - target.height) * grin;
        target.width += (1.26 + .08 * beat - target.width) * grin;
        target.round *= 1 - grin;
      }
    }
    stepPose(pose, target, dt, speakingNow || grin > 0);
    const m = geo.mouth;
    const w = m.w * pose.width, h = m.h * pose.height, x = m.x + (m.w - w) / 2, y = m.y + 2 - 10 * grin;
    // Let the smile relax between words. Never mask an audible vowel.
    const concern = Math.min(1, f.frost + f.heat) * (1 - tickle) * (speakingNow ? Math.max(0, 1 - levelS * 7) : 1);
    if (concern > .01) {
      fctx.lineCap = "round";
      fctx.strokeStyle = `rgba(97,48,45,${concern})`;
      fctx.lineWidth = 18;
      fctx.beginPath();
      fctx.moveTo(m.x + 36, y + 62);
      fctx.quadraticCurveTo(m.x + m.w / 2, y - 4 + 38 * f.heat, m.x + m.w - 36, y + 62);
      fctx.stroke();
    }
    if (pose.round < 0.98) {
      fctx.globalAlpha = (1 - pose.round) * (1 - concern);
      fctx.drawImage(L.mouth, x, y, w, h);
    }
    if (pose.round > 0.02) {
      // rounded lips (о, у): the same mouth pixels seen through an oval
      fctx.save();
      fctx.globalAlpha = pose.round * (1 - concern);
      fctx.beginPath();
      fctx.ellipse(x + w / 2, y + h * 0.55, w * 0.42, h * 0.5, 0, 0, Math.PI * 2);
      fctx.clip();
      fctx.drawImage(L.mouth, x - w * 0.1, y, w * 1.2, h * 1.05);
      fctx.restore();
    }
    fctx.globalAlpha = 1;
  }

  // Two rising embers made of the real spark. Fade before wrapping.
  function embers(t: number, f: BookserFrame, fw: number, fh: number) {
    if (!L || opts.small) return;
    // A burst: a dozen sparks fly up and out of the tips, once.
    if (flare > .02) for (let i = 0; i < 12; i++) {
      const k = Math.min(1, (1 - flare) * (1.05 + (i % 4) * .12)), side = i % 2 ? 1 : -1, spread = .12 + (i * 37 % 11) / 26;
      const x = fw * side * (spread + .2 * k), y = -fh * (.52 + (i * 53 % 7) / 24 + .36 * k), s = fw * (.05 + (i * 29 % 5) / 60) * (1 - .45 * k);
      ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, k * .92 + .08));
      ctx.drawImage(L.spark, x - s, y - s, s * 2, s * 2);
    }
    const strength = Math.min(1, .3 + f.pride + .7 * f.wonder + .46 * f.laugh + .62 * f.light);
    for (const side of [-1, 1]) {
      const phase = (Math.max(0, t) * .5 + (side < 0 ? .12 : .57)) % 1;
      const peak = Math.sin(Math.PI * phase);
      const x = fw * side * (.4 + .032 * peak), y = fh * (-.6 - .31 * phase);
      const size = fw * (.16 + .07 * peak);
      ctx.globalAlpha = strength * peak;
      ctx.drawImage(L.spark, x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function frame(now: number) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    // whole display frames: at 60 Hz every 2nd (or 3rd for small), never a 2-then-3 stutter
    const minGap = opts.small ? 46 : 29;
    if (now - lastDraw < minGap) return;
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now; lastDraw = now;
    draw(now, dt);
  }

  function draw(now: number, dt: number) {
    if (!L) return;
    size();
    for (const m of MOODS) weight[m] = smooth(weight[m], m === mood ? 1 : 0, 1 / 0.1, dt);   // ~300 ms ease
    const speaking = mood === "speaking";
    flare = Math.max(0, flare - dt / 1.15);
    poked = Math.max(0, poked - dt / .3);
    if (laughing > 0) { laughing -= dt; poked = Math.min(1, poked + dt / .1 + dt / .3); }
    const f = react(input, speaking ? tone : undefined, speaking ? level : 0, dt);
    drawFace(now, dt, f);
    swayPhase += dt * (blend("speed") + f.heat * .36 - f.frost * .24 + f.plume * .26 + f.laugh * .51);
    const t = (now - t0) / 1000;
    const W = canvas.width, H = canvas.height;
    const fw = face.width, fh = face.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // He STANDS (owner): no translation, scale, squash, hop or lean in any mood; position and size are
    // fixed to the pixel. Only the face (blink, mouth), a few pixels of tip sway and the glow move.
    const baseX = Math.round(W / 2), baseY = Math.round(H - fh * RIG_PAD);
    ctx.translate(baseX, baseY);
    // glow behind him
    const pulse = .7 + .08 * Math.sin(t * 1.2) + .04 * Math.sin(t * 3.7) + .06 * levelS + .1 * f.light + .08 * f.energy + .2 * flare;
    const gp = (glow.width - fw) / 2;
    if (!document.documentElement.classList.contains("dark") && !canvas.closest(".shyraq-real")) {
      ctx.globalAlpha = 0.42;
      ctx.drawImage(rim, -fw / 2 - gp, -fh - gp + fh * 0.008);
    }
    ctx.globalAlpha = Math.min(.9, pulse) * (1 - .86 * f.frost - .28 * f.heat);
    ctx.drawImage(glow, -fw / 2 - gp, -fh - gp);
    ctx.globalAlpha = 1;
    // the flame in strips (into an untransformed canvas, so no seams): a wave rising up the flame,
    // stronger toward the tips
    const strip = opts.small ? 3 : 2;
    const still = fh * 0.56;               // below the eyes' tops nothing sways
    const amp = fw * Math.min(.05, blend("sway") * (1 - .48 * f.frost)
      + .014 * f.heat + .016 * f.plume + .012 * f.joy + .017 * f.laugh + .007 * f.light + .014 * flare);
    const margin = (warp.width - fw) / 2;
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.clearRect(0, 0, warp.width, warp.height);
    for (let y = 0; y < fh; y += strip) {
      const h = Math.min(strip, fh - y);
      const k = y < still ? Math.pow((still - y) / still, 1.8) : 0;
      if (k === 0) { wctx.drawImage(face, 0, y, fw, fh - y, margin, y, fw, fh - y); break; }
      const off = fw * k * .009 * f.tilt + amp * k * (Math.sin(swayPhase * 2 * Math.PI * 0.55 + y / fh * 7) * 0.7 + Math.sin(swayPhase * 2 * Math.PI * 1.3 + y / fh * 15) * 0.3);
      wctx.drawImage(face, 0, y, fw, h, margin + off, y, fw, h);
    }
    ctx.drawImage(warp, -fw / 2 - margin, -fh);
    embers(t, f, fw, fh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!painted) { painted = true; opts.onPaint?.(); }
  }

  function pick(want: RigSize) {
    if (want === variant) return;
    variant = want;
    void loadRig(want, skin).then(l => { if (destroyed || variant !== want) return; L = l; size(); fitBody(); makeGlow(); if (!running) draw(performance.now(), 0); }).catch(() => {});
  }
  size();

  return {
    lookAt(x, y) { gaze.target(x, y); },
    setExpression(next) { input = next; },
    setMood(m) { if (m !== "speaking") tone = undefined; mood = m; },
    setLevel(v, shape, delivery) { level = v; voiceShape = shape; tone = delivery; },
    celebrate() { flare = 1; },   // he stands: sparks and light, no hop (owner, 2026-12-18)
    poke() { flare = Math.max(flare, .85); laughing = .8; },
    async renderAt(now, dt = 1 / 60) {
      const ready = await loadRig(variant ?? "full", skin);
      if (!L) { L = ready; size(); fitBody(); makeGlow(); }
      draw(now, dt);
    },
    start() { if (running) return; running = true; last = 0; lastDraw = 0; raf = requestAnimationFrame(frame); },   // dt restarts: no jump on resume
    stop() { running = false; cancelAnimationFrame(raf); },
    destroy() { destroyed = true; running = false; cancelAnimationFrame(raf); },
  };
}
