/** Shared pieces of the clear path: «Назад», the two-part screen, the code pad, the menu of three places. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, BookOpen, Delete, Gift, House } from "lucide-react";
import { Link } from "wouter";
import { useGuidePreferences } from "@/hooks/useGuidePreferences";
import { LANGUAGES } from "@/lib/types";
import type { ShyraqMood } from "@/lib/shyraqMotion";
import type { SubscribeVoiceLevel } from "@/hooks/useGuideVoice";
import { Bookser } from "@/shyrak/Bookser";
import { SHYRAK_ASSETS, saveSceneData } from "@/shyrak/assets";
import { Coin } from "@/shyrak/ui";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { PATH_COPY } from "./copy";
import "@/shyrak/bookser.css";
import "./path.css";
import "./parents.css";

export function usePath() {
  const { language } = useGuidePreferences();
  return { language, t: PATH_COPY[language] };
}

export function Back({ onClick, label, disabled }: { onClick: () => void; label?: string; disabled?: boolean }) {
  const { t } = usePath();
  return <button type="button" className="wy-back" disabled={disabled} onClick={onClick}><i aria-hidden="true"><ArrowLeft size={22} strokeWidth={3} /></i>{label ?? t.back}</button>;
}

/** The top of a side page (the arena, the sources): «Назад» in its usual place, the name of the page, one more control. */
export function PageBar({ title, back, children }: { title: string; back: () => void; children?: ReactNode }) {
  const { language } = usePath();
  return <header className="wy-bar" lang={language}><Back onClick={back} /><h1>{title}</h1><div>{children}</div></header>;
}

const SHORT = { ru: "Рус", kk: "Қаз", en: "Eng" } as const;
export function LanguagePills({ onChange }: { onChange?: () => void }) {
  const { language, setLanguage } = useGuidePreferences();
  return <div className="wy-lang" role="group" aria-label={PATH_COPY[language].language}>
    {LANGUAGES.map(({ value, label }) => <button key={value} type="button" lang={value} aria-label={label} aria-pressed={value === language}
      onClick={() => { setLanguage(value); onChange?.(); }}>{SHORT[value]}</button>)}
  </div>;
}

/** The night forest with the live Bookser: his eyes follow the finger, a touch makes him laugh. */
export function Night({ mood = "hello", skin, celebrate, voice, children }: {
  mood?: ShyraqMood; skin?: string; celebrate?: number | string | null; voice?: { subscribeVoiceLevel: SubscribeVoiceLevel; playing: boolean }; children?: ReactNode;
}) {
  const { poster, posterSet } = SHYRAK_ASSETS.forest;
  return <div className="wy-stage">
    <img className="wy-forest" alt="" src={poster} srcSet={saveSceneData() ? undefined : posterSet} sizes="(orientation: portrait) 190vw, 110vw" decoding="async" />
    <span className="wy-star"><Bookser mood={mood} skin={skin} celebrate={celebrate} readingLight={.5} subscribeVoiceLevel={voice?.subscribeVoiceLevel} playing={voice?.playing} /></span>
    {children}
  </div>;
}

/**
 * One screen, one thing to do. `stage`: the forest is a part of the picture on every screen ("always"),
 * or stands beside the page only where there is room for both ("wide": iPad on its side, Mac).
 */
export function Split({ stage = "always", scene, back, top, center, label, children }: {
  stage?: "always" | "wide"; scene?: ReactNode; back?: () => void; top?: ReactNode; center?: boolean; label: string; children: ReactNode;
}) {
  const { language } = usePath();
  useEffect(() => { window.scrollTo(0, 0); }, []);
  return <main className="wy wy-split" data-stage={stage} lang={language} aria-labelledby={label}>
    <header className="wy-top">{back ? <Back onClick={back} /> : <span />}{top}</header>
    {scene ?? <Night />}
    <section className="wy-panel"><div className="wy-body" data-center={center || undefined}>{children}</div></section>
  </main>;
}

/** While the family opens. Quiet at first, so a fast start never flashes; a way out if it takes too long. */
export function Opening({ failed = false, onRetry }: { failed?: boolean; onRetry?: () => void }) {
  const { language, t } = usePath();
  const [shown, setShown] = useState(false), [slow, setSlow] = useState(false);
  useEffect(() => {
    const a = window.setTimeout(() => setShown(true), 450), b = window.setTimeout(() => setSlow(true), 10000);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
  }, []);
  return <main className="wy wy-opening" lang={language} role="status" aria-label={t.wait}>
    {(shown || failed) && <><span className="wy-small-star"><Bookser mood="hello" /></span><p>{failed ? t.offline : t.wait}</p></>}
    {(failed || slow) && <button type="button" className="wy-gold" onClick={onRetry ?? (() => window.location.reload())}>{t.retry}</button>}
  </main>;
}

/** Bookser in his round window (phones): the forest beside the page takes over on wide screens. */
export function RoundBookser({ mood = "hello", skin, celebrate }: { mood?: ShyraqMood; skin?: string; celebrate?: number | string | null }) {
  return <span className="wy-small-star"><Bookser mood={mood} skin={skin} celebrate={celebrate} /></span>;
}

export function Steps({ at, of }: { at: number; of: number }) {
  const { t } = usePath();
  if (of < 2) return null;
  return <div className="wy-steps" role="img" aria-label={t.child.step(at, of)}>
    {Array.from({ length: of }, (_, i) => <i key={i} data-on={i < at || undefined} />)}<span aria-hidden="true">{t.child.step(at, of)}</span>
  </div>;
}

/** Four digits. `open` shows them: a parent sees the code they are making up, so it is typed once. */
export function CodePad({ value, open = false, error = false, disabled = false, digits, erase, onDigit, onErase }: {
  value: string; open?: boolean; error?: boolean; disabled?: boolean; digits: string; erase: string; onDigit: (digit: string) => void; onErase: () => void;
}) {
  // A real keyboard (Mac, iPad with keys) types the code too.
  const act = useRef({ onDigit, onErase, disabled });
  act.current = { onDigit, onErase, disabled };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || act.current.disabled) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select")) return;
      if (/^\d$/.test(event.key)) { event.preventDefault(); act.current.onDigit(event.key); }
      else if (event.key === "Backspace") { event.preventDefault(); act.current.onErase(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return <>
    <div className="wy-dots" aria-hidden="true" data-open={open || undefined} data-error={error || undefined} data-full={value.length === 4 || undefined}>
      {[0, 1, 2, 3].map(i => <i key={i} data-on={i < value.length || undefined}>{open ? value[i] ?? "" : ""}</i>)}
    </div>
    <div className="wy-keys" role="group" aria-label={digits}>
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(d => <button key={d} type="button" disabled={disabled} onClick={() => onDigit(d)}>{d}</button>)}
      <span />
      <button type="button" disabled={disabled} onClick={() => onDigit("0")}>0</button>
      <button type="button" disabled={disabled || !value} aria-label={erase} onClick={onErase}><Delete size={25} strokeWidth={2.2} aria-hidden="true" /></button>
    </div>
  </>;
}

export function Coins({ n }: { n: number }) {
  const { language, t } = usePath();
  return <span className="wy-coins" role="img" aria-label={t.coins(n)}><Coin size={26} /><b aria-hidden="true">{n.toLocaleString(language)}</b></span>;
}

export type Place = "home" | "books" | "rewards";
export const PLACE_PATH: Record<Place, string> = { home: "/home", books: "/library", rewards: "/heroes" };
/** Three places a child can go. On phones and iPad the menu is under the thumb, on a Mac at the top. */
export function Menu({ current, profileId, lead, fresh, onLead, onReselect }: {
  current: Place; profileId: string; lead?: Place; fresh?: boolean; onLead?: () => void; onReselect?: () => void;
}) {
  const { language, t } = usePath();
  const query = "?profile=" + encodeURIComponent(profileId);
  return <nav className="wy-menu" lang={language} aria-label={t.menu} data-lead={lead}>
    {([["home", House, t.home], ["books", BookOpen, t.books], ["rewards", Gift, t.rewards]] as const).map(([id, Icon, name]) =>
      <Link key={id} href={PLACE_PATH[id] + query} data-tab={id} data-lead={lead === id || undefined} aria-current={current === id ? "page" : undefined}
        tabIndex={lead && lead !== id ? -1 : undefined}
        onClick={event => {
          if (lead) { if (lead === id) onLead?.(); else event.preventDefault(); return; }
          if (current === id) { event.preventDefault(); onReselect?.(); window.scrollTo({ top: 0, behavior: "smooth" }); }
        }}>
        <Icon size={25} strokeWidth={2.3} aria-hidden="true" /><span>{name}</span>{id === "rewards" && fresh && <i className="wy-dot" aria-hidden="true" />}
      </Link>)}
  </nav>;
}

/** The top of a menu page: «Назад», who is reading, the wallet. On a Mac the logo leads home and the menu sits between. */
export function PlaceTop({ back, profile, coins, onWho, children }: {
  back: () => void; profile: { id: string; name: string; avatar: string }; coins: number; onWho: () => void; children?: ReactNode;
}) {
  const { language, t } = usePath();
  return <header className="wy-top wy-place-top">
    <Back onClick={back} />
    <Link className="wy-logo" href={"/home?profile=" + encodeURIComponent(profile.id)}><img src="/icon-180.png" alt="" width={36} height={36} />Bookser</Link>
    <div className="wy-right">
      {children}
      <button type="button" className="wy-name" aria-label={`${profile.name}. ${t.fire.who}`} title={t.fire.who} onClick={onWho}>
        <i className="wy-face" aria-hidden="true"><ProfileAvatar profileId={profile.id} value={profile.avatar} size={40} language={language} /></i><span>{profile.name}</span>
      </button>
      <Coins n={coins} />
    </div>
  </header>;
}
