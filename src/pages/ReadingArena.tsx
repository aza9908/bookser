import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearch, Redirect } from "wouter";
import {
  ArrowLeft, ArrowRight, Award, BookOpen, Check, ChevronDown, ChevronRight, Clock3, Copy, Gauge, Globe, KeyRound,
  LockKeyhole, MessageCircle, ShieldCheck, Smartphone, Star, TabletSmartphone, UsersRound,
} from "lucide-react";
import { ChildSkeleton } from "@/components/ChildShell";
import { useFamilyReaders } from "@/components/FamilyReaders";
import { ParentGate } from "@/components/ParentGate";
import { shyrakShell } from "@/lib/shell";
import { PageBar, RoundBookser } from "@/path/parts";
import { wornSkin } from "@/shyrak/state";
import { useAuth } from "@/hooks/useAuth";
import { updateReader } from "@/lib/firestore";
import { useGuidePreferences } from "@/hooks/useGuidePreferences";
import type { Language } from "@/lib/types";
import fox from "@/assets/companions/fox.webp";
import owl from "@/assets/companions/owl.webp";
import Round from "@/arena/Round";
import OnlineGame, { type Outcome, type Rival } from "@/arena/OnlineGame";
import { paceForAge } from "@/arena/online";
import { Prize } from "@/arena/Prize";
import { arenaCopy, type ArenaCopy } from "@/arena/arenaCopy";
import { passages, type RoundScore } from "@/arena/passages";
import { canJoin, chooseStory, InviteTooLate, MatchClosed, standings, type Result, type Room, type Seat } from "@/arena/match";
import { connect, send, watch, tidyCode, validCode, type Ticket } from "@/arena/invite";
import "@/arena/arena.css";

const portraits = [fox, owl];
const icons = [BookOpen, Gauge, MessageCircle];

export default function ReadingArena() {
  const profile = new URLSearchParams(useSearch()).get("profile");
  const { user } = useAuth();
  const { profiles } = useFamilyReaders();
  const { language } = useGuidePreferences();
  const [, navigate] = useLocation();
  if (!profiles) return <ChildSkeleton cards={2} />;
  const child = profiles.find(p => p.id === profile);
  if (!profile || !child) return <Redirect to="/profiles" />;
  const pace = child.totalMs > 60_000 && child.totalWords > 60 ? Math.max(20, Math.min(160, child.totalWords / (child.totalMs / 60_000))) : paceForAge(child.age);
  return <MatchPage key={profile + language} language={language} pace={pace} skin={wornSkin(profile)} allowed={!!child.arenaOnline}
    allow={async () => { if (user) await updateReader(user.uid, profile, { arenaOnline: true }); }}
    back={() => navigate("/library?profile=" + encodeURIComponent(profile), { replace: true })} />;
}

type Mode = "lobby" | "ask" | "net" | "one" | "first" | "pass" | "second" | "pair" | "online" | "scores" | "late" | "closed";

export function MatchPage({ language, back, pace = 60, skin, allowed = false, allow }: {
  language: Language; back: () => void; pace?: number; skin?: string; allowed?: boolean; allow?: () => Promise<void>;
}) {
  const c = arenaCopy[language];
  const [mode, setMode] = useState<Mode>("lobby");
  const [story, setStory] = useState(-1);
  const [first, setFirst] = useState<RoundScore | null>(null);
  const [scores, setScores] = useState<Result | null>(null);
  const [joining, setJoining] = useState(false);
  const [input, setInput] = useState("");
  const [pin, setPin] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [session, setSession] = useState<{ticket: Ticket; room: Room} | null>(null);
  const request = useRef(0);
  const creating = useRef(false);
  const match = useRef<Ticket | null>(null);
  /** Online games: allowed by a parent once for this child, then one tap. Every game is a new mount. */
  const [free, setFree] = useState(allowed);
  const [game, setGame] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const active = ["first","pass","second","online","net"].includes(mode);
  const cancel = () => {
    request.current++;
    creating.current = false;
    const ticket = match.current;
    match.current = null;
    if (ticket) void send(ticket, { type: "leave" }).catch(() => {});
  };
  useEffect(() => () => cancel(), []);
  useEffect(() => { window.scrollTo(0, 0); }, [mode]);
  const lobby = () => {
    cancel();
    setMode("lobby"); setFirst(null); setScores(null); setInput(""); setSession(null); setOutcome(null);
    setError(""); setPin(false); setPending(false); setJoining(false);
  };
  const freshInvite = () => {
    // Return to the regular parent prompt. No code is created on this tap.
    match.current = null;
    lobby();
    setMode("pair"); setPin(true);
  };
  const exit = () => {
    if (active && !window.confirm(c.closing + " " + (mode === "net" ? c.onlineLeave : c.closeHint))) return;
    if (mode === "lobby") back(); else lobby();
  };
  const playOnline = () => {
    setScores(null); setGame(n => n + 1); setMode("net");
  };
  const finishOnline = useCallback((result: Outcome) => {
    setOutcome(result); setScores(result.scores); setMode("scores");
  }, []);
  const start = () => {
    setScores(null); setFirst(null);
    setStory(chooseStory(language, story)); setMode("first");
  };
  const finish = (result: Result) => {
    match.current = null;
    setScores(result); setMode("scores");
  };
  const pair = async () => {
    if (creating.current) return;
    setPin(false); setError(""); setPending(true);
    creating.current = true;
    const token = ++request.current;
    try {
      const game = await connect(language, joining ? tidyCode(input) : undefined);
      if (token !== request.current) {
        void send(game.ticket, { type: "leave" }).catch(() => {});
        return;
      }
      match.current = game.ticket;
      setInput(""); setSession(game); setMode("online");
    } catch (e) {
      if (token === request.current) {
        if (e instanceof InviteTooLate) { setInput(""); setMode("late"); }
        else setError(e instanceof MatchClosed ? c.wrong : c.lost);
      }
    } finally {
      if (token === request.current) { creating.current = false; setPending(false); }
    }
  };
  const head = mode === "scores" ? c.score : c.title;
  return <main className="reading-arena" lang={language}>
    <div className="ra-wrap">
      {shyrakShell ? <PageBar title={head} back={exit} /> : <header className="ra-header">
        <button onClick={exit} aria-label={c.back}><ArrowLeft /></button>
        <h1>{head}</h1>
      </header>}
      {mode === "lobby" && <>
        <section className="ra-cover">
          <div className="ra-team">
            <span><img src={fox} alt=""/><b>{c.players[0]}</b></span>
            <Prize/>
            <span><img src={owl} alt=""/><b>{c.players[1]}</b></span>
          </div>
          <h2>{c.play}</h2><p>{c.intro}</p>
          <div className="ra-skills">{icons.map((Icon, i) => <span key={i}><Icon/>{c.skill[i]}</span>)}</div>
        </section>
        <div className="ra-options">
          <button onClick={() => { if (free || allowed) playOnline(); else setMode("ask"); }}><Globe/><span><b>{c.online}</b><small>{c.onlineHint}</small></span><ChevronRight/></button>
          <button onClick={() => setMode("one")}><Smartphone/><span><b>{c.one}</b><small>{c.oneHint}</small></span><ChevronRight/></button>
          <button onClick={() => setMode("pair")}><TabletSmartphone/><span><b>{c.two}</b><small>{c.twoHint}</small></span><ChevronRight/></button>
        </div>
        <details className="ra-help"><summary><Star size={17} fill="currentColor"/>{c.more}<ChevronDown size={18}/></summary><p>{c.rule}</p><p>{c.detail}</p></details>
      </>}
      {mode === "ask" && <section className="ra-card">
        <Globe className="ra-symbol" /><h2>{c.online}</h2>
        <p>{c.onlineNotice}</p>
        <div className="ra-notice"><ShieldCheck aria-hidden="true" size={20}/><p>{c.onlineSafe}</p></div>
        <button className="ra-primary" onClick={() => setPin(true)}><LockKeyhole/>{c.onlineAllow}</button>
        {pin && <ParentGate purpose="online" onCancel={() => setPin(false)} onUnlocked={() => {
          setPin(false); setFree(true); playOnline();
          // The permission of this visit counts even if it could not be saved: it will be asked for again.
          void allow?.().catch(() => {});
        }} />}
      </section>}
      {mode === "net" && <OnlineGame key={game} language={language} c={c} pace={pace} previous={outcome?.story ?? -1} skin={skin} finish={finishOnline} />}
      {mode === "one" && <section className="ra-card">
        <UsersRound className="ra-symbol" /><h2>{c.together}</h2>
        <p>{c.localNotice}</p><Privacy c={c} />
        <button className="ra-primary" onClick={start}>{c.start}<ArrowRight /></button>
      </section>}
      {mode === "pass" && <section className="ra-card"><img className="ra-portrait" src={owl} alt=""/>
        <h2>{c.second}</h2><p>{c.pass}</p>
        <button className="ra-primary" onClick={() => setMode("second")}>{c.start}<ArrowRight/></button></section>}
      {(mode === "first" || mode === "second") && <>
        <Player c={c} seat={mode === "first" ? 0 : 1} />
        <Round key={mode} language={language} passage={passages[language][story]}
          onDone={score => { if (mode === "first") { setFirst(score); setMode("pass"); } else if (first) finish([first, score]); }}/>
      </>}
      {mode === "pair" && <section className="ra-card">
        <ShieldCheck className="ra-symbol"/><h2>{c.adults}</h2>
        <p>{c.inviteNotice} {c.language}</p><Privacy c={c}/>
        {joining && <label className="ra-input">{c.code}
          <input value={input} placeholder={c.paste} maxLength={48} autoComplete="off" autoCapitalize="none"
            spellCheck={false} autoCorrect="off" disabled={pending}
            onChange={e => { setInput(e.target.value); setError(""); }}/></label>}
        {error && <p role="alert">{error}</p>}
        <button className="ra-primary" disabled={pending || (joining && !validCode(tidyCode(input)))} onClick={() => setPin(true)}>
          <LockKeyhole/>{pending ? c.busy : joining ? c.connect : c.invite}</button>
        <button className="ra-secondary" disabled={pending} onClick={() => {setJoining(v => !v); setError("");}}>
          {joining ? <UsersRound/> : <KeyRound/>}{joining ? c.invite : c.join}</button>
        {pin && <ParentGate purpose="arena" onCancel={() => setPin(false)} onUnlocked={() => void pair()} />}
      </section>}
      {mode === "online" && session && <Online {...session} c={c} finish={finish} freshInvite={freshInvite}
        closed={() => { cancel(); setSession(null); setMode("closed"); }}/> }
      {(mode === "closed" || mode === "late") && <section className="ra-card">
        <Clock3 className="ra-symbol" aria-hidden/>
        <p role="alert">{mode === "late" ? c.tooLate : c.ended}</p>
        <button onClick={freshInvite} className="ra-primary ra-renew"><KeyRound/>{c.newCode}</button>
        <button onClick={lobby} className="ra-secondary">{c.lobby}</button>
      </section>}
      {mode === "scores" && scores && <Results scores={scores} seat={outcome?.seat ?? session?.ticket.seat} c={c} rival={outcome?.rival} skin={skin}
        replay={outcome ? playOnline : session ? lobby : start} back={back}/>}
    </div>
  </main>;
}

function Player({ c, seat }: { c: ArenaCopy; seat: Seat }) {
  return <div className="ra-player"><img alt="" src={portraits[seat]} /><span>{c.yourTurn} · {c.players[seat]}</span></div>;
}
function Privacy({ c }: { c: ArenaCopy }) {
  return <div className="ra-notice"><ShieldCheck aria-hidden="true" size={20}/><p>{c.privacy}</p></div>;
}

function Online({ ticket, room: initial, c, finish, closed, freshInvite }: {
  ticket: Ticket; room: Room; c: ArenaCopy; finish: (r: Result) => void; closed: () => void; freshInvite: () => void;
}) {
  const [room, setRoom] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [score, setScore] = useState<RoundScore | null>(null);
  const [connection, setConnection] = useState(0);
  const [offline, setOffline] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const live = useRef(false);
  const callbacks = useRef({ finish, closed });
  callbacks.current = { finish, closed };
  const close = () => {
    if (!live.current) return;
    live.current = false;
    callbacks.current.closed();
  };
  const handle = (next: Room) => {
    if (!live.current) return;
    setOffline(false);
    if (next.scores[ticket.seat]) setSendFailed(false);
    if (next.seats[0] !== initial.seats[0] || next.story !== initial.story || next.lang !== initial.lang ||
      next.until !== initial.until || next.until <= Date.now()) { close(); return; }
    const [a,b] = next.scores;
    if (a && b) {
      live.current = false;
      callbacks.current.finish([a,b]);
      void send(ticket, { type: "seen" }).catch(error => {
        if (!(error instanceof MatchClosed)) window.setTimeout(() => {
          void send(ticket, { type: "seen" }).catch(() => {});
        }, 1500);
      });
      return;
    }
    setRoom(previous => previous.seats[1] && !next.seats[1] || previous.scores.some((s,i) => s && !next.scores[i]) ? previous : next);
  };
  useEffect(() => {
    live.current = true;
    const stop = watch(ticket, handle, closedRoom => {
      if (!live.current) return;
      if (closedRoom) close();
      else setOffline(true);
    });
    const check = () => { if (Date.now() >= initial.until) close(); };
    const end = window.setTimeout(close, Math.max(0, initial.until - Date.now()));
    document.addEventListener("visibilitychange", check);
    return () => {
      live.current = false; window.clearTimeout(end); stop();
      document.removeEventListener("visibilitychange", check);
    };
  }, [ticket, initial, connection]);
  const submit = async (value: RoundScore) => {
    setScore(value); setSaving(true); setSendFailed(false);
    try {
      const next = await send(ticket, { type: "score", score: value });
      if (next) handle(next);
    } catch(e) {
      if (live.current) {
        if (e instanceof MatchClosed) close();
        else setSendFailed(true);
      }
    } finally { if (live.current) setSaving(false); }
  };
  const renew = async () => {
    if (saving || !live.current) return;
    setSaving(true);
    try {
      const active = await send(ticket, { type: "retire" });
      if (!live.current) return;
      if (active) handle(active);
      else { live.current = false; freshInvite(); }
    } catch (error) {
      if (error instanceof MatchClosed) close();
      else if (live.current) setOffline(true);
    } finally { if (live.current) setSaving(false); }
  };
  return <>
    {(offline || sendFailed) && <div role="alert" className="ra-notice">{c.lost}
      <button type="button" className="ra-secondary" disabled={saving} onClick={() => {
        setOffline(false); setConnection(n => n+1);
        if (score && !room.scores[ticket.seat]) void submit(score);
      }}>{c.retry}</button></div>}
    <RoomClock room={room} ticket={ticket} c={c} saving={saving} renew={renew}/>
    {!room.seats[1] ? null : score && !room.scores[ticket.seat] ? (saving && <p role="status">{c.sending}</p>)
    : room.scores[ticket.seat] ? <section className="ra-card" role="status">
      <Check className="ra-symbol"/><h2>{c.saved}</h2>
      {!offline && <p>{c.waitScore}</p>}
    </section> : <>
      <Player c={c} seat={ticket.seat}/>
      <div lang={room.lang}><Round language={room.lang} passage={passages[room.lang][room.story]} onDone={value => void submit(value)}/></div>
    </>}
  </>;
}

// Keep timer ticks out of the microphone and cursor components. Read wall
// time again on foregrounding instead of counting ticks missed by iOS.
function RoomClock({ room, ticket, c, saving, renew }: {
  room: Room; ticket: Ticket; c: ArenaCopy; saving: boolean; renew: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const update = () => setNow(Date.now());
    const tick = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(tick); document.removeEventListener("visibilitychange", update); };
  }, []);
  const seconds = Math.max(0, Math.ceil((room.until - now) / 1000));
  const clock = <div className="ra-countdown">
    <Clock3 aria-hidden size={18}/><span>{c.timeLeft}</span>
    <b role="timer" aria-label={c.timeLeft}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</b>
  </div>;
  if (room.seats[1]) return clock;
  if (!canJoin(room.until, now)) return <section className="ra-card">
    {clock}
    <p role="status">{c.tooLate}</p>
    <button className="ra-primary ra-renew" disabled={saving} onClick={renew}><KeyRound/>{c.newCode}</button>
  </section>;
  const copy = async () => {
    if (!canJoin(room.until)) { setNow(Date.now()); return; }
    try { await navigator.clipboard.writeText(ticket.code); setNotice(c.copied); }
    catch { setNotice(c.manual); }
  };
  return <section className="ra-card">
    <h2>{c.waiting}</h2>{clock}<p>{c.waitingHint}</p>
    <b lang={room.lang}>{{ru:"Русский", kk:"Қазақша", en:"English"}[room.lang]}</b>
    <label className="ra-input">{c.code}<input readOnly value={ticket.code} onFocus={e => e.target.select()} /></label>
    <button className="ra-primary" onClick={() => void copy()}><Copy/>{c.copy}</button>
    <span role="status">{notice}</span>
  </section>;
}

function Results({ scores, c, seat, rival, skin, replay, back }: {
  scores: Result; c: ArenaCopy; seat?: Seat; rival?: Rival; skin?: string; replay: () => void; back: () => void;
}) {
  const { winners, stars, pace } = standings(scores);
  const winner = stars[0] === stars[1] ? null : stars[0] > stars[1] ? 0 : 1;
  // Online the child is simply «Ты»: which animal the seat gave them changes from game to game.
  const names = c.players.map((name, i) => rival && i === seat ? c.you : rival === "bookser" ? "Bookser" : name);
  return <section className="ra-card ra-results">
    <h2><Award aria-hidden="true" />{winner === null ? c.tie : rival ? (winner === seat ? c.youWon : c.theyWon) : c.won + " · " + names[winner]}</h2>
    <div className="ra-podium">{portraits.map((img, i) => <div key={i} data-won={i === winner}>
      {rival === "bookser" && i !== seat ? <RoundBookser skin={skin} /> : <img src={img} alt=""/>}<b>{names[i]}{!rival && seat === i ? " · " + c.you : ""}</b>
      <span><Star size={19} fill="currentColor"/>{stars[i]}</span></div>)}<Prize/></div>
    {(rival === "past" || rival === "bookser") && <p>{rival === "past" ? c.pastNote : c.bookserNote}</p>}
    <table><thead><tr><td/>{names.map(name => <th scope="col" key={name}>{name}</th>)}</tr></thead>
      <tbody>{c.skill.map((label, row) => <tr key={label}><th scope="row">{label}</th>
        {scores.map((s, i) => <td key={i}>{[s.accuracy+"%", <span key="pace">{s.wpm} <small>{c.pace}</small></span>, Math.round(s.retell * 3 / 100)+" / 3"][row]}
          {winners[row] !== null && (winners[row] === 0 || winners[row] === (i === 0 ? 1 : -1)) && <Star fill="currentColor" size={16}/>}</td>)}
      </tr>)}</tbody>
    </table>
    {!pace && <p>{c.noPace}</p>}
    <p>{c.detail}</p>
    <button className="ra-primary" onClick={replay}>{rival ? c.nextGame : seat === undefined ? c.again : c.lobby}<ArrowRight/></button>
    <button className="ra-secondary" onClick={back}><BookOpen/>{c.home}</button>
  </section>;
}
