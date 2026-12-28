/**
 * Bookser, the one mascot component of the campfire shell: the owner's front-facing smiling «Классика»
 * (Market picture, screenshot 05), re-mastered at 1920 px and brought to life by the 2.5D rig (bookserRig.ts):
 * flame tips swaying, blinking, eyes that follow a finger anywhere on the screen, a laugh when he is touched
 * and the mouth opening with the guide's voice. The five flames of the Market are the same live character.
 *
 * First paint is the still; the rig's layers load after the first paint and only while he is on screen.
 * He holds still with prefers-reduced-motion, off-screen, and while `paused` (the reader's microphone is
 * listening: the cursor's smoothness comes first).
 */
import { useEffect, useRef, useState } from "react";
import type { ShyraqMood } from "@/lib/shyraqMotion";
import type { SubscribeVoiceLevel } from "@/hooks/useGuideVoice";
import { afterFirstPaint } from "./assets";
import { expressionCue, unitLight, type ExpressionInput } from "./bookserExpression";
import { RIG_H, RIG_PAD, RIG_W, createRig, rigStill, rigStillSet, type RigHandle, type RigMood } from "./bookserRig";
import { skinById } from "./drawShyrak";
import "./bookser.css";

/** Width / height of his box (the rig plus its margin for glow, hop and sparks). */
export const BOOKSER_ASPECT = (RIG_W + 2 * RIG_PAD * RIG_H) / (RIG_H * (1 + 2 * RIG_PAD));

const HAPPY = new Set<string>(["celebrate", "excited", "fire", "cheerful", "proud", "laugh"]);
const THINK = new Set<string>(["think", "curious", "listen", "look", "oops"]);
export function rigMood(mood: ShyraqMood | string | undefined, speaking: boolean): RigMood {
  if (speaking) return "speaking";
  if (mood && HAPPY.has(mood)) return "happy";
  if (mood && THINK.has(mood)) return "thinking";
  if (mood === "sleep") return "sleepy";
  return "idle";
}

const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Bookser({ size, mood = "hello", cue, tickle, conversation, listeningLevel, readingLight, still = false, paused = false, subscribeVoiceLevel, speakingLevel, playing = false, skin: skinName, celebrate, className = "" }: ExpressionInput & {
  /** Rendered width in CSS px; omitted = fills its box. */
  size?: number;
  /** Always the still picture. */
  still?: boolean;
  /** Hold him still (the reader's microphone is listening). */
  paused?: boolean;
  subscribeVoiceLevel?: SubscribeVoiceLevel;
  /** A fixed speaking level 0..1 when there is no voice to subscribe to. */
  speakingLevel?: number;
  playing?: boolean;
  /** Which of the five flames he wears. */
  skin?: string;
  /** Change it to make him flare up with sparks (coins, a finished tale). */
  celebrate?: number | string | null;
  className?: string;
}) {
  const skin = skinById(skinName).id;
  const box = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rig = useRef<RigHandle>();
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [live, setLive] = useState(false);
  const speaking = playing || (speakingLevel ?? 0) > 0.05;
  const motion = rigMood(mood, speaking);
  const [reduce, setReduce] = useState(reducedMotion);
  const animate = !still && ready && !reduce;
  useEffect(() => {
    if (typeof matchMedia === "undefined") return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(media.matches);
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  const small = size !== undefined && size <= 64;

  useEffect(() => afterFirstPaint(() => setReady(true)), []);
  useEffect(() => {
    const element = box.current;
    if (!element || typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const watch = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "80px" });
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!animate || !canvas.current) return;
    const handle = createRig(canvas.current, { small, skin, onPaint: () => setLive(true) });
    rig.current = handle;
    return () => { handle.destroy(); rig.current = undefined; setLive(false); };
  }, [animate, small, skin]);
  // His eyes follow the finger or the mouse wherever it is on the screen, and a touch makes him laugh.
  // Passive listeners: never in the way of a tap or a scroll.
  useEffect(() => {
    const node = box.current;
    if (!node || !live || !visible || paused || small) return;
    let frame = 0, x = 0, y = 0;
    const move = (event: PointerEvent) => {
      x = event.clientX; y = event.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const dx = x - (r.left + r.width * .56), dy = y - (r.top + r.height * .6);
        const reach = Math.max(r.width * .8, 170);
        rig.current?.lookAt(dx / reach, dy / reach);
      });
    };
    const down = (event: PointerEvent) => {
      move(event);
      const r = node.getBoundingClientRect(), px = (event.clientX - r.left) / r.width, py = (event.clientY - r.top) / r.height;
      if (px > .1 && px < .9 && py > .12 && py < .95) rig.current?.poke();
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
    };
  }, [live, visible, paused, small]);
  const light = unitLight(readingLight);
  const expression = expressionCue({ cue, conversation, mood });
  useEffect(() => {
    rig.current?.setExpression({ mood, cue, tickle, conversation, listeningLevel, readingLight: light });
  }, [mood, cue, tickle, conversation, listeningLevel, light, animate, small, skin]);
  const cheered = useRef(celebrate);
  useEffect(() => {
    if (celebrate === cheered.current) return;
    cheered.current = celebrate;
    if (celebrate) rig.current?.celebrate();
  }, [celebrate]);
  const lastMotion = useRef(motion);
  useEffect(() => {
    rig.current?.setMood(motion);
    if (motion === "happy" && lastMotion.current !== "happy" && !speaking) rig.current?.celebrate();
    lastMotion.current = motion;
  }, [motion, animate, small, skin, speaking]);
  useEffect(() => {
    if (!rig.current) return;
    if (visible && !paused && !document.hidden) rig.current.start(); else rig.current.stop();
  }, [visible, paused, animate, small, skin]);
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) rig.current?.stop(); else if (visible && !paused) rig.current?.start(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [visible, paused]);
  useEffect(() => subscribeVoiceLevel?.((level, shape, tone) => {
    rig.current?.setLevel(level, shape, tone);
    box.current?.style.setProperty("--voice-level", level.toFixed(2));
  }), [subscribeVoiceLevel, animate, small, skin]);
  useEffect(() => { if (speakingLevel !== undefined) rig.current?.setLevel(speakingLevel); }, [speakingLevel, animate, small, skin]);

  return <span ref={box} className={"bookser " + className} data-mood={mood} data-motion={motion} data-speaking={speaking || undefined}
    data-live={live || undefined} data-expression={expression} data-skin={skin}
    style={{ width: size, ["--reading-light" as string]: light }} aria-hidden="true">
    <img className="bookser-still" src={rigStill(skin)} srcSet={rigStillSet(skin)} sizes={size ? `${Math.round(size * 0.77)}px` : "(min-width: 700px) 300px, 120px"}
      width={RIG_W} height={RIG_H} alt="" decoding="async" draggable={false} />
    {animate && <canvas ref={canvas} className="bookser-canvas" />}
  </span>;
}
