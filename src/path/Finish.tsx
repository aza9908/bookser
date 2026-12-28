/**
 * The end of a tale. It opens on the last word: the picture and the sum of the whole reading. The coins of the earlier
 * pages are in the wallet already, so only the last page and the tale's own bonus fly into it here.
 * Saving goes on behind it; a problem says so here and can be tried again. Talking about the tale is offered
 * after the coins, never before them.
 */
import { useEffect, useRef, useState } from "react";
import { ChevronRight, MessageCircle, Star } from "lucide-react";
import { BookserIcon } from "@/components/BookserIcon";
import { AvatarPortrait } from "@/components/AvatarPortrait";
import type { ChildProfile } from "@/lib/types";
import { Bookser } from "@/shyrak/Bookser";
import { FlamePortrait } from "@/shyrak/FlamePortrait";
import { SHYRAK_COPY } from "@/shyrak/copy";
import { Coin, CoinMedallion } from "@/shyrak/ui";
import "@/shyrak/art.css";
import { coinRain } from "./coinRain";
import { nextGoal } from "./goal";
import { Split, usePath } from "./parts";
import type { ReactNode } from "react";

export interface Finale {
  /** What this reading brought: every page and the bonus for the tale. */
  sum: number;
  /** The tale was read from its first word in this one visit, so the sum is the whole tale's. */
  whole: boolean;
  /** The wallet as the child last saw it, and as it is now. */
  before: number;
  after: number;
  note: "none" | "again" | "cap";
  stars: { got: number; of: number };
  streak: number;
  level: number;
  levelCoins: number;
  badges: { icon: string; title: string }[];
}

export function Finish({ finale, profile, skin, picture, saving, onRetry, onNext, onTalk, onBack }: {
  finale: Finale; profile: ChildProfile; skin?: string; picture: ReactNode;
  saving: "busy" | "done" | "failed"; onRetry: () => void; onNext: () => Promise<unknown> | void; onTalk?: () => void; onBack: () => void;
}) {
  const { language, t } = usePath();
  const c = SHYRAK_COPY[language];
  const pile = useRef<HTMLParagraphElement>(null);
  const [wallet, setWallet] = useState(finale.before);
  const [leaving, setLeaving] = useState(false);
  const total = finale.after;
  const flown = useRef(false);
  useEffect(() => {
    if (flown.current) { setWallet(total); return; }
    flown.current = true;
    let stop = () => {};
    // Two frames for the page to stand, then the coins go at once.
    const timer = window.setTimeout(() => {
      stop = coinRain(pile.current, document.querySelector(".wy-finish [data-coin-target]"), total - finale.before);
      setWallet(total);
    }, 90);
    return () => { window.clearTimeout(timer); stop(); };
  }, [total, finale.before]);
  const goal = nextGoal(profile, language);
  const left = goal ? Math.max(0, goal.price - total) : 0;
  const next = async () => {
    if (leaving) return;
    setLeaving(true);
    await onNext();
  };
  return <div className="wy-finish"><Split label="wy-finish" back={onBack} center
    top={<CoinMedallion coins={wallet} label={c.coins(total)} language={language} />}
    scene={<div className="wy-stage wy-tale">{picture}<span className="wy-guest"><Bookser mood="celebrate" skin={skin} celebrate="finish" /></span></div>}>
    <h1 id="wy-finish">{finale.note === "again" ? t.finish.again : t.finish.title}</h1>
    {finale.sum > 0
      ? <p ref={pile} className="wy-sum" role="status" aria-label={"+" + t.coins(finale.sum) + ", " + (finale.whole ? t.finish.whole : t.finish.part)}>
          <Coin size={54} /><span aria-hidden="true">+{finale.sum}</span><small aria-hidden="true">{finale.whole ? t.finish.whole : t.finish.part}</small></p>
      : <p className="wy-soft" role="status">{finale.note === "cap" ? t.finish.cap : t.finish.noNew}</p>}
    <ul className="wy-chips">
      <li aria-label={`${finale.stars.got} / ${finale.stars.of}`}><Star size={19} fill="#ffb52e" color="#c67a12" aria-hidden="true" />{finale.stars.got} / {finale.stars.of}</li>
      {finale.streak > 1 && <li><span aria-hidden="true">🔥</span>{t.fire.days(finale.streak)}</li>}
      {finale.level > 0 && <li><span aria-hidden="true">⭐</span>{c.level(finale.level)}{finale.levelCoins > 0 && <> +{finale.levelCoins}<Coin size={18} /></>}</li>}
      {finale.badges.map(badge => <li key={badge.title}><BookserIcon value={badge.icon} size={22} />{badge.title}</li>)}
    </ul>
    {goal && <div className="wy-goal">
      <span className="wy-goal-art" data-dark={goal.skin ? "" : undefined}>{goal.skin ? <FlamePortrait skin={goal.skin} /> : goal.hero && <AvatarPortrait def={goal.hero} size={64} language={language} />}</span>
      <div><strong>{goal.name}</strong>
        <span className="wy-meter" aria-hidden="true"><i style={{ width: Math.min(100, Math.round(wallet / goal.price * 100)) + "%" }} /></span>
        <small>{left ? <>{t.prizes.left} <Coin size={18} /> {left}</> : t.prizes.ready}</small></div>
    </div>}
    <div className="wy-foot" style={{ width: "100%" }}>
      {saving === "failed" ? <>
        <p className="wy-error" role="alert">{t.offline}</p>
        <button type="button" className="wy-big" onClick={onRetry}>{t.retry}</button>
      </> : <button type="button" className="wy-big wy-call" disabled={leaving} onClick={() => void next()}>{leaving ? t.wait : t.finish.next}{!leaving && <ChevronRight size={26} strokeWidth={3} aria-hidden="true" />}</button>}
      {onTalk && saving !== "failed" && <button type="button" className="wy-link" disabled={leaving || saving === "busy"} onClick={onTalk}><MessageCircle size={20} aria-hidden="true" />{t.finish.retell}</button>}
    </div>
  </Split></div>;
}
