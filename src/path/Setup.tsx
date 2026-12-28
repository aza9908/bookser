/**
 * A new family in two short steps, both for the parent: who will read, and a code only the parent knows.
 * Then the phone goes to the child (Hello.tsx). A guest skips both and starts reading at once.
 */
import { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { useLocation, useSearch } from "wouter";
import type { useAuth } from "@/hooks/useAuth";
import { chooseLocalFamily } from "@/hooks/useLocalAuth";
import { useFamilyReaders } from "@/components/FamilyReaders";
import { useParentAccess } from "@/components/ParentAccess";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { createProfile, saveParentAccess } from "@/lib/firestore";
import { adoptGuest, giveGuest, keepGuest, waitingGuest } from "@/lib/guestReader";
import { hashPin, isValidPin } from "@/lib/parentGate";
import { gateCopy } from "@/lib/parentCopy";
import { isIOSApp } from "@/lib/platform";
import { ageText } from "@/lib/profileCopy";
import { BAND_LABEL, READER_AGES, bandForAge } from "@/lib/readingLevel";
import type { ChildProfile, Language } from "@/lib/types";
import { Coin } from "@/shyrak/ui";
import { ArrowRight } from "lucide-react";
import { CodePad, LanguagePills, Night, Split, Steps, usePath } from "./parts";
import { readDraft, saveDraft, type ChildDraft } from "./state";

const GUEST_NAME: Record<Language, string> = { ru: "Читатель", kk: "Оқырман", en: "Reader" };

/** Name and age. Also the parent's «Добавить ребёнка» and «Имя и возраст». */
export function ChildForm({ value, others, action, error, busy, onChange, onDone }: {
  value: ChildDraft; others: Pick<ChildProfile, "name">[]; action: string; error?: string; busy?: boolean;
  onChange: (draft: ChildDraft) => void; onDone: () => void;
}) {
  const { language, t } = usePath();
  const name = value.name.trim();
  const taken = !!name && others.some(p => p.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase());
  const [asked, setAsked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const problem = taken ? t.child.taken : asked && !name ? t.child.noName : "";
  const submit = () => {
    setAsked(true);
    if (!name || taken) { input.current?.focus(); return; }
    if (!busy) onDone();
  };
  return <form className="wy-form" noValidate onSubmit={event => { event.preventDefault(); submit(); }}>
    <div className="wy-field">
      <label htmlFor="wy-name">{t.child.name}</label>
      <input ref={input} id="wy-name" className="wy-input" value={value.name} maxLength={40} autoComplete="off" autoCapitalize="words" enterKeyHint="done" spellCheck={false}
        aria-invalid={!!problem} aria-describedby={problem ? "wy-name-problem" : undefined} onChange={event => onChange({ ...value, name: event.target.value })} />
      {problem && <p id="wy-name-problem" className="wy-error" role="alert">{problem}</p>}
    </div>
    <fieldset className="wy-field"><legend>{t.child.age}</legend>
      <div className="wy-ages" style={{ marginTop: 8 }}>{READER_AGES.map(age => <button key={age} type="button" aria-pressed={age === value.age} aria-label={ageText(age, language)}
        onClick={() => { input.current?.blur(); onChange({ ...value, age }); }}>{age}</button>)}</div>
    </fieldset>
    <p className="wy-soft" aria-live="polite">{t.child.fit(BAND_LABEL[bandForAge(value.age)][language])}</p>
    {error && <p className="wy-error" role="alert">{error}</p>}
    <div className="wy-foot"><button type="submit" className="wy-gold" disabled={busy}>{busy ? t.wait : action}</button></div>
  </form>;
}

/** Four digits the parent sees while typing them, so once is enough. */
export function CodeStep({ title, hint, note, error, busy, onCode }: {
  title: string; hint: string; note?: string; error?: string; busy?: boolean; onCode: (pin: string) => void;
}) {
  const { language, t } = usePath();
  const [pin, setPin] = useState("");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => { if (error) setPin(""); }, [error]);
  const press = (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 4 && isValidPin(next)) timer.current = window.setTimeout(() => onCode(next), 750);
  };
  return <>
    <span className="wy-lock" aria-hidden="true"><Lock size={27} strokeWidth={2.3} /></span>
    <h1 id="wy-setup">{title}</h1>
    <p className="wy-soft">{hint}</p>
    <p className="wy-sr" role="status">{pin.length} / 4</p>
    <CodePad open value={pin} disabled={busy} digits={gateCopy[language].digits} erase={gateCopy[language].erase}
      onDigit={press} onErase={() => { window.clearTimeout(timer.current); setPin(value => value.slice(0, -1)); }} />
    {error && <p className="wy-error" role="alert">{error}</p>}
    {note && <div className="wy-foot"><p className="wy-soft">{busy ? t.code.saving : note}</p></div>}
  </>;
}

export function Setup({ auth }: { auth: ReturnType<typeof useAuth> }) {
  const { language, t } = usePath();
  const [, navigate] = useLocation();
  const search = useSearch();
  const { user } = auth;
  const parent = useParentAccess();
  const { suggested } = useFamilyReaders();
  const [draft, setDraft] = useState(readDraft);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  // On the site a guest starts at once. In the iPhone app a parent has already agreed and set the code, so a family
  // without an account names its reader like any other.
  const guest = !!user?.isAnonymous && !isIOSApp;
  const uid = user?.uid ?? "";
  const waiting = user?.isAnonymous ? null : waitingGuest(uid);
  // A family that already has its code (the app on another phone, a half-finished start) is asked only for the child.
  const needsCode = !user?.isAnonymous && !parent.access?.pinHash;
  const step = needsCode && new URLSearchParams(search).get("step") === "code" && draft.name.trim() ? "code" : "child";
  const change = (next: ChildDraft) => { setDraft(next); saveDraft(next); setError(""); };

  async function create(pin?: string) {
    if (working.current || !uid) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      if (pin) {
        const pinHash = await hashPin(pin, uid);
        await saveParentAccess(uid, pinHash);
        parent.setAccess({ pinHash, recovery: parent.access?.recovery ?? null });
      }
      const reader = { name: guest ? GUEST_NAME[language] : draft.name.trim(), age: guest ? 7 : draft.age, avatar: suggested, defaultLanguage: language };
      const id = waiting ? await adoptGuest(uid, waiting, reader) : await createProfile(uid, reader);
      saveDraft(null);
      const read = waiting ? "/home?profile=" : guest ? "/hello?step=read&profile=" : "/hello?profile=";
      navigate(read + encodeURIComponent(id), { replace: true });
    } catch {
      working.current = false;
      setBusy(false);
      setError(t.offline);
    }
  }
  /** One step back from the first screen: to the guest's own shelf if there was one, else to the sign-in screen. */
  async function leave() {
    const own = "families" in auth ? auth.families.find(family => family.isAnonymous && family.uid !== uid) : undefined;
    try {
      if (own) { await chooseLocalFamily(own.uid); navigate("/profiles", { replace: true }); return; }
      await auth.logout();
      navigate("/start", { replace: true });
    } catch { setError(t.offline); }
  }
  // A guest starts at once: a reader is made in the background and Bookser is already on the screen.
  useEffect(() => { if (guest) void create(); }, [guest, uid]);

  if (guest) return <Split label="wy-setup" back={error ? () => void leave() : undefined}>
    <h1 id="wy-setup" role="status">{error ? t.offline : t.wait}</h1>
    {error && <button type="button" className="wy-gold" onClick={() => void create()}>{t.retry}</button>}
  </Split>;

  const of = needsCode ? 2 : 1;
  if (step === "code") return <Split label="wy-setup" stage="wide" center back={() => navigate("/profiles", { replace: true })} top={<Steps at={2} of={of} />} scene={<Night />}>
    <CodeStep title={t.code.title} hint={t.code.hint} note={t.code.forget} error={error} busy={busy} onCode={pin => void create(pin)} />
  </Split>;
  return <Split label="wy-setup" stage="wide" back={isIOSApp && user?.isAnonymous ? undefined : () => void leave()} top={of > 1 ? <Steps at={1} of={of} /> : <div className="wy-right"><LanguagePills /></div>} scene={<Night />}>
    <h1 id="wy-setup">{t.child.title}</h1>
    <ChildForm value={draft} others={[]} action={t.next} error={error} busy={busy} onChange={change}
      onDone={() => { if (needsCode) navigate("/profiles?step=code"); else void create(); }} />
  </Split>;
}

/** The parent signed in to a family that already has children: whose coins are these? */
export function CoinOwner({ uid, profiles, onDone }: { uid: string; profiles: ChildProfile[]; onDone: () => void }) {
  const { language, t } = usePath();
  const waiting = waitingGuest(uid);
  const { suggested } = useFamilyReaders();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState<ChildDraft | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError("");
    try { await work(); onDone(); } catch { setError(t.offline); setBusy(false); }
  };
  if (!waiting) return null;
  if (adding) return <Split label="wy-owner" stage="wide" back={() => setAdding(null)}>
    <h1 id="wy-owner">{t.child.title}</h1>
    <ChildForm value={adding} others={profiles} action={t.save} error={error} busy={busy} onChange={setAdding}
      onDone={() => void run(() => adoptGuest(uid, waiting, { name: adding.name.trim(), age: adding.age, avatar: suggested, defaultLanguage: language }))} />
  </Split>;
  return <Split label="wy-owner" stage="wide" back={() => { keepGuest(null); onDone(); }} center>
    {waiting.coins > 0 && <p className="wy-sum" aria-label={t.coins(waiting.coins)}><Coin size={50} />{waiting.coins}</p>}
    <h1 id="wy-owner">{t.owner.title}</h1>
    <p className="wy-soft">{t.owner.hint}</p>
    <div className="wy-readers">{profiles.map(p => <button key={p.id} type="button" className="wy-reader" disabled={busy} onClick={() => void run(() => giveGuest(uid, waiting, p.id))}>
      <span className="wy-face" style={{ flex: "none" }}><ProfileAvatar profileId={p.id} value={p.avatar} size={70} language={language} /></span>
      <span><strong>{p.name}</strong><small>{ageText(p.age, language)}</small></span>
      <i className="wy-go" aria-hidden="true"><ArrowRight size={24} strokeWidth={2.8} /></i>
    </button>)}</div>
    {error && <p className="wy-error" role="alert">{error}</p>}
    <button type="button" className="wy-link" disabled={busy} onClick={() => setAdding({ name: "", age: 7 })}>{t.owner.other}</button>
  </Split>;
}
