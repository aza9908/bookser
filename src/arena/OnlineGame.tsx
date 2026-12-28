/**
 * One online game: the story is there at once, the opponent's seat fills while the child gets ready or reads.
 * The other reader is live if somebody plays now, otherwise a recent result of another reader, otherwise Bookser.
 * A lost connection or an opponent who left changes the lane above the story, never the child's own round.
 */
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Flag, RotateCcw } from "lucide-react";
import { RoundBookser } from "@/path/parts";
import type { Language } from "@/lib/types";
import fox from "@/assets/companions/fox.webp";
import owl from "@/assets/companions/owl.webp";
import PlainRound from "./Round";
import type { ArenaCopy } from "./arenaCopy";
import type { Result, Seat } from "./match";
import { beatMs, bookserScore, clearOther, clearOwn, hold, leave, replay, report, seek, settle, watchOther, type Game, type Play } from "./online";
import { passages, type RoundScore } from "./passages";

const portraits = [fox, owl];
const Round = memo(PlainRound);
export type Rival = "live" | "past" | "bookser";
export interface Outcome { scores: Result; seat: Seat; rival: Rival; story: number }

/** How long the empty seat is shown as «ищем»; how long an opponent may stay silent; how long a taken seat waits for its guest. */
const SEARCH_MS = 9_000, SILENT_MS = 25_000, GUEST_MS = 12_000;
const MINE = "bookser.arena.online";
const mine = (): string[] => { try { const list = JSON.parse(localStorage.getItem(MINE) ?? "[]"); return Array.isArray(list) ? list.filter(x => typeof x === "string") : []; } catch { return []; } };
/** The game is over for this reader: the result stays in the hall, and the last one who needs a document clears it away. */
async function wrapUp(game: Game, own: RoundScore, other: Play | null, live: boolean, left: boolean) {
  const { id, empty } = await settle(game, own);
  keep(id);
  if (live) { await clearOther(game); if (other?.alone) await clearOwn(game); }
  else if (left || (!other && (empty || game.seat === 1))) await clearOwn(game);
  // Somebody who has just sat down, or is still reading, needs this result.
  else await report(game, { words: storyWords(game), parts: 3, score: own, alone: true });
}
const storyWords = ({ lang, story }: Game) => passages[lang][story].text.split(/\s+/u).length;
const keep = (id: string) => { try { localStorage.setItem(MINE, JSON.stringify([...mine(), id].slice(-60))); } catch { /* This visit only. */ } };

export default function OnlineGame({ language, c, pace, previous, skin, finish }: {
  language: Language; c: ArenaCopy; pace: number; previous: number; skin?: string; finish: (outcome: Outcome) => void;
}) {
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [other, setOther] = useState<Play | null>(null);
  const [gone, setGone] = useState(false);
  const [searching, setSearching] = useState(true);
  const [me, setMe] = useState({ words: 0, parts: 0 });
  const [score, setScore] = useState<RoundScore | null>(null);
  const [started, setStarted] = useState(0);
  const [bookser] = useState(() => bookserScore(pace));
  const done = useRef(false);
  /** `left`: the opponent closed the game themselves, so nobody will come for this result. */
  const left = useRef(false), seen = useRef(0), sent = useRef({ at: 0, words: 0, parts: 0 }), latest = useRef({ me, score, other });
  latest.current = { me, score, other };

  useEffect(() => {
    let active = true, found: Game | null = null;
    setFailed(false);
    void seek(language, previous, mine(), pace).then(next => {
      if (!active) { void leave(next).catch(() => {}); return; }
      found = next; setGame(next);
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (!found || done.current) return;
      // «Назад» after the round: the opponent still gets the result.
      const { score, other } = latest.current;
      void (score ? wrapUp(found, score, other, false, left.current) : leave(found)).catch(() => {});
    };
  }, [attempt]);

  useEffect(() => {
    if (!game) return;
    let held = Date.now(), taken = 0, busy = false;
    const quiet = window.setTimeout(() => setSearching(false), SEARCH_MS);
    const stop = watchOther(game, play => {
      if (play) { seen.current = Date.now(); left.current = false; setOther(play); setGone(false); setSearching(false); }
      else if (latest.current.other && !latest.current.other.score) { left.current = true; setGone(true); }
    }, () => { /* The next look follows by itself. */ });
    const tick = window.setInterval(() => {
      const now = Date.now(), { me, score, other } = latest.current;
      if (other && !other.score && now - seen.current > SILENT_MS) setGone(true);
      if (document.hidden || done.current) return;
      if (game.seat === 0 && !other && !busy && now - held >= beatMs) {
        held = now; busy = true;
        void hold(game, taken > 0 && now - taken > GUEST_MS).then(kept => { taken = kept ? 0 : taken || now; }).catch(() => {}).finally(() => { busy = false; });
      }
      // The final result is sent by itself, with retries.
      const moved = me.words !== sent.current.words || me.parts !== sent.current.parts;
      if (!score && now - sent.current.at > (moved ? 2_400 : other ? 7_000 : 20_000)) { sent.current = { at: now, ...me }; void report(game, { ...me, score: null }).catch(() => {}); }
    }, 1000);
    return () => { window.clearTimeout(quiet); window.clearInterval(tick); stop(); };
  }, [game]);

  const onStep = useCallback((step: { words: number; parts: number }) => { setMe(step); if (step.words) setStarted(at => at || Date.now()); }, []);
  const onDone = useCallback((result: RoundScore) => setScore(result), []);

  const end = useCallback((rival: Rival, theirs: RoundScore) => {
    const own = latest.current.score;
    if (!game || !own || done.current) return;
    done.current = true;
    void wrapUp(game, own, latest.current.other, rival === "live", left.current).catch(() => { /* Two small numbers stay behind. */ });
    finish({ scores: game.seat ? [theirs, own] : [own, theirs], seat: game.seat, rival, story: game.story });
  }, [game, finish]);

  // The opponent waits for this result, so it is sent until it arrives.
  useEffect(() => {
    if (!game || !score) return;
    let active = true;
    void (async () => {
      for (let i = 0; i < 8 && active && !done.current; i++) {
        try { await report(game, { words: storyWords(game), parts: 3, score }); return; } catch { await new Promise(resolve => setTimeout(resolve, 700 * 2 ** Math.min(i, 4))); }
      }
    })();
    return () => { active = false; };
  }, [game, score]);

  const alone = () => end(game?.past ? "past" : "bookser", game?.past ?? bookser);
  useEffect(() => {
    if (!game || !score) return;
    if (other?.score) end("live", other.score);
    else if (!other || gone) alone();
  }, [game, score, other, gone]);

  if (failed) return <section className="ra-card"><p role="alert">{c.lost}</p>
    <button type="button" className="ra-primary" onClick={() => setAttempt(n => n + 1)}><RotateCcw />{c.retry}</button></section>;
  if (!game) return <><Race c={c} seat={0} note={c.seeking} me={{ words: 0, parts: 0, score: null }} words={1} searching /><section className="ra-card ra-wait" aria-hidden="true"><i /><i /><i /></section></>;

  const passage = passages[game.lang][game.story], words = storyWords(game);
  const live = other && !gone, rival: Rival = other ? "live" : game.past ? "past" : "bookser";
  const note = score ? "" : live ? c.found : gone ? c.leftGame : searching ? c.seeking : rival === "past" ? c.rivalPast : c.rivalBookser;
  return <>
    <Race c={c} seat={game.seat} me={{ ...me, score }} words={words} note={note} searching={searching && !other} away={gone}
      other={other ?? undefined} result={other || searching ? undefined : game.past ?? bookser} started={started}
      bookser={rival === "bookser" && !searching ? <RoundBookser skin={skin} /> : undefined} />
    {score ? <section className="ra-card" role="status"><Check className="ra-symbol" /><h2>{c.saved}</h2><p>{c.waitRival}</p>
        <button type="button" className="ra-secondary" onClick={alone}>{c.skipWait}</button></section>
      : <div lang={game.lang}><Round language={game.lang} passage={passage} onStep={onStep} onDone={onDone} /></div>}
  </>;
}

/** Two lanes to one flag. The story takes most of the way, three phrases of the retelling the rest. */
function Race({ c, seat, me, other, result, words, note, searching, away, started = 0, bookser }: {
  c: ArenaCopy; seat: Seat; me: Play; other?: Play; result?: RoundScore; words: number; note: string; searching?: boolean; away?: boolean; started?: number; bookser?: ReactNode;
}) {
  const [now, setNow] = useState(Date.now);
  const running = !!result && started > 0;
  useEffect(() => { if (!running) return; const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, [running]);
  const them = other ?? (result && started ? replay(result, words, Math.max(0, now - started)) : { words: 0, parts: 0, score: null });
  const lane = (play: Play, who: "you" | "them") => {
    const at = play.score ? 1 : play.words / words * .76 + play.parts / 3 * .22, side = (who === "you" ? seat : seat ? 0 : 1) as Seat;
    const state = who === "them" && searching ? "…" : who === "them" && away ? c.laneAway : play.score ? <Check aria-label={c.laneDone} /> : play.words >= words ? c.laneTells : `${play.words} / ${words}`;
    return <div className="ra-lane" data-who={who} data-away={who === "them" && away || undefined} style={{ "--at": at } as CSSProperties}>
      <b data-widest={c.rival}>{who === "you" ? c.you : searching ? c.rival : bookser ? "Bookser" : c.players[side]}</b>
      <span className="ra-track"><i />{who === "them" && searching ? <em aria-hidden="true">?</em> : who === "them" && bookser ? <span className="ra-runner">{bookser}</span> : <img className="ra-runner" src={portraits[side]} alt="" />}<Flag aria-hidden="true" /></span>
      <small>{state}</small></div>;
  };
  return <section className="ra-race" aria-label={c.online}>{lane(me, "you")}{lane(them, "them")}{note && <p key={note} role="status" data-found={!!other && !away || undefined}>{note}</p>}</section>;
}
