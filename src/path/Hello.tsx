/**
 * The phone is in the child's hands now: pick a friend, read three words aloud, open the first tale.
 * The cursor never runs by itself: the words light up only after the reader's voice (or a finger, when there
 * is no microphone), through the same reading engine as every page.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Mic, Pause } from "lucide-react";
import { useLocation, useSearch } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useGuidePreferences } from "@/hooks/useGuidePreferences";
import { useGuideVoice } from "@/hooks/useGuideVoice";
import { useSpeechReader } from "@/hooks/useSpeechReader";
import { useFamilyReaders } from "@/components/FamilyReaders";
import { companions } from "@/lib/companions";
import { getBooks, getProfile, setProfileAvatar } from "@/lib/firestore";
import { pickFirstBook, writeFirstRun } from "@/lib/firstRun";
import { successFeedback } from "@/lib/haptics";
import { coachLine } from "@/lib/shyraqLines";
import { SPEECH_SERVICE_ENABLED } from "@/lib/speechService";
import { SPEECH_LANG_TAGS, type ChildProfile } from "@/lib/types";
import { Coin } from "@/shyrak/ui";
import { Night, RoundBookser, Split, usePath } from "./parts";

export default function HelloPage() {
  const params = new URLSearchParams(useSearch());
  const id = params.get("profile") ?? "";
  const { user } = useAuth();
  const { t } = usePath();
  const [, navigate] = useLocation();
  const { profiles } = useFamilyReaders();
  const [loaded, setLoaded] = useState<ChildProfile | null>();
  useEffect(() => {
    if (!user || !id) { setLoaded(null); return; }
    let active = true;
    getProfile(user.uid, id).then(p => { if (active) setLoaded(p); }, () => { if (active) setLoaded(undefined); });
    return () => { active = false; };
  }, [user, id]);
  const profile = profiles?.find(p => p.id === id) ?? loaded;
  useEffect(() => { if (loaded === null && profiles && !profiles.some(p => p.id === id)) navigate("/profiles", { replace: true }); }, [loaded, profiles, id, navigate]);
  if (!user || !profile) return <Split label="wy-hello"><h1 id="wy-hello" role="status">{t.wait}</h1></Split>;
  const query = "profile=" + encodeURIComponent(profile.id);
  return params.get("step") === "read"
    ? <Phrase uid={user.uid} profile={profile} back={() => navigate(user.isAnonymous ? "/start?" + query : "/hello?" + query)} />
    : <Pal uid={user.uid} profile={profile} back={() => navigate("/profiles")} next={() => navigate("/hello?step=read&" + query)} />;
}

/** «Алия, теперь ты!» Bookser asks aloud who will read along; one friend is already chosen. */
function Pal({ uid, profile, back, next }: { uid: string; profile: ChildProfile; back: () => void; next: () => void }) {
  const { language, t } = usePath();
  const { spoken } = useGuidePreferences();
  const { portrait, otherAnimals } = useFamilyReaders();
  const taken = otherAnimals(profile.id);
  const [choice, setChoice] = useState<string | null>(null);
  const mine = choice ?? portrait(profile.id, profile.avatar);
  const [cheer, setCheer] = useState(0);
  const voice = useGuideVoice();
  const { speak, stop } = voice;
  useEffect(() => {
    if (spoken) void speak([coachLine(language, t.hello.lead, "welcome")], { automatic: true }).catch(() => {});
    return stop;
  }, [language, spoken, speak, stop, t]);
  const go = () => {
    stop();
    if (mine !== profile.avatar) void setProfileAvatar(uid, profile.id, mine).catch(() => {});
    next();
  };
  const free = companions.filter(pal => !taken.has(pal.value) || pal.value === mine);
  // The chosen friend stands first the first time, so the row starts with an answer.
  const [order] = useState(() => [...free].sort((a, b) => Number(b.value === mine) - Number(a.value === mine)).slice(0, 8).map(pal => pal.value));
  return <Split label="wy-hello" back={back} center scene={<Night mood="cheerful" celebrate={cheer} voice={voice} />}>
    <h1 id="wy-hello">{t.hello.title(profile.name)}</h1>
    <p className="wy-soft">{t.hello.lead}</p>
    <div className="wy-pals" role="group" aria-label={t.hello.lead}>{order.map(value => {
      const pal = companions.find(p => p.value === value)!;
      return <button key={value} type="button" aria-label={pal.name[language]} title={pal.name[language]} aria-pressed={value === mine}
        onClick={() => { setChoice(value); setCheer(n => n + 1); }}><img src={pal.image} alt="" width={96} height={96} /></button>;
    })}</div>
    <div className="wy-foot"><button type="button" className="wy-big wy-call" onClick={go}>{t.hello.go}<ChevronRight size={26} strokeWidth={3} aria-hidden="true" /></button></div>
  </Split>;
}

function Phrase({ uid, profile, back }: { uid: string; profile: ChildProfile; back: () => void }) {
  const { language, t } = usePath();
  const [, navigate] = useLocation();
  const words = useMemo(() => t.phrase.text.split(" "), [t]);
  const [at, setAt] = useState(0);
  const [stuck, setStuck] = useState(false);
  const [opening, setOpening] = useState(false);
  const done = at >= words.length;
  const furthest = useRef(0);
  const reach = (index: number) => { if (index > furthest.current) { furthest.current = index; setAt(index); setStuck(false); } };
  const reader = useSpeechReader({
    words, markPage: "bookser-first-phrase", lang: SPEECH_LANG_TAGS[language], serverEnabled: SPEECH_SERVICE_ENABLED,
    onWordsVerified: indices => { reach(Math.max(0, ...indices) + (indices.length ? 1 : 0)); return 0; },
    onPageComplete: () => { reader.pause(); reach(words.length); },
  });
  const { pause, isListening, isStarting, subscribeFocus } = reader;
  useEffect(() => { furthest.current = 0; setAt(0); }, [words]);
  useEffect(() => subscribeFocus(index => reach(Math.min(index, words.length))), [subscribeFocus, words]);
  useEffect(() => { if (done) { pause(); successFeedback(); } }, [done, pause]);
  // The microphone is never left on behind another screen.
  useEffect(() => {
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", pause);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", pause); };
  }, [pause]);
  useEffect(() => {
    if (!isListening || done) return;
    const hint = window.setTimeout(() => setStuck(true), 7000), off = window.setTimeout(pause, 40000);
    return () => { window.clearTimeout(hint); window.clearTimeout(off); };
  }, [isListening, at, done, pause]);

  const query = "?profile=" + encodeURIComponent(profile.id);
  const finish = () => writeFirstRun(localStorage, profile.id, { stage: "done", wallet: true });
  async function openTale() {
    if (opening) return;
    pause();
    setOpening(true);
    const book = await getBooks(uid, language).then(books => pickFirstBook(books, profile.age, language)).catch(() => null);
    finish();
    navigate(book ? `/read/${encodeURIComponent(book.id)}${query}&first=1` : "/library" + query);
  }
  const noMic = !reader.isSupported || (!!reader.speechError && !isListening && !isStarting);
  const hint = done ? t.phrase.done : isStarting ? t.phrase.asking : isListening ? (stuck ? t.phrase.stuck : t.phrase.listening) : noMic ? t.phrase.noMic : t.phrase.tap;
  return <Split label="wy-phrase" stage="wide" back={() => { pause(); back(); }} center scene={<Night mood={done ? "celebrate" : isListening ? "listen" : "hello"} />}>
    <RoundBookser mood={done ? "celebrate" : isListening ? "listen" : "hello"} />
    <div className="wy-say">
      <p id="wy-phrase">{done ? t.phrase.done : t.phrase.say}</p>
      <div className="wy-words" lang={language}>{words.map((word, i) => <button key={i} type="button" data-word={i} data-read={i < at || undefined} data-now={i === at || undefined}
        disabled={done} onClick={() => { reader.seek(i + 1); reach(i + 1); }}>{word}</button>)}</div>
    </div>
    <div className="wy-foot" style={{ gap: 12, width: "100%" }}>
      {done ? <>
        <p className="wy-rule"><Coin size={26} />{t.phrase.rule}</p>
        <button type="button" className="wy-big wy-call" disabled={opening} onClick={() => void openTale()}>{opening ? t.wait : t.phrase.go}{!opening && <ChevronRight size={26} strokeWidth={3} aria-hidden="true" />}</button>
      </> : <>
        {reader.isSupported && <button type="button" className={"wy-mic" + (isListening || isStarting ? "" : " wy-call")} data-live={isListening || undefined} aria-label={isListening || isStarting ? t.phrase.listening : t.phrase.tap}
          aria-pressed={isListening} onClick={() => { if (isListening || isStarting) pause(); else reader.start(); }}>
          {isListening || isStarting ? <Pause size={44} strokeWidth={2.4} aria-hidden="true" /> : <Mic size={48} strokeWidth={2.2} aria-hidden="true" />}
        </button>}
        <p className="wy-hint" role="status">{hint}</p>
        <button type="button" className="wy-link" disabled={opening} onClick={() => void openTale()}>{t.skip}</button>
      </>}
    </div>
  </Split>;
}
