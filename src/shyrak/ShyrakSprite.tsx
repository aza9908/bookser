/** Bookser in the flame the child has chosen. Every flame is the same live character (Bookser.tsx). */
import type { ShyraqMood } from "@/lib/shyraqMotion";
import { Bookser } from "./Bookser";

export function ShyrakSprite({ skin = "classic", mood = "hello", still = false, size, className, celebrate }: {
  skin?: string; mood?: ShyraqMood; fps?: number; still?: boolean; size?: number; className?: string; celebrate?: number | string | null;
}) {
  return <Bookser skin={skin} mood={mood} still={still} size={size} className={className} celebrate={celebrate} />;
}
