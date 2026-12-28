/** The parents' page: the plan, the week, the rewards waiting for an answer, and everything else under plain names. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BookOpen, Camera, ChevronDown, Gift, Globe, History, LineChart, Minus, PencilLine, Plus, Smartphone, SpellCheck, Trash2, UserRound } from "lucide-react";
import { useLocation, useSearch } from "wouter";
import { BookserIcon, iconLabel } from "@/components/BookserIcon";
import { DeleteAccountCard } from "@/components/DeleteAccountCard";
import { FamilyReadingReport, SessionDetail } from "@/components/FamilyReadingReport";
import { useFamilyReaders } from "@/components/FamilyReaders";
import { GuideSettingsButton } from "@/components/GuidePreferences";
import { useParentAccess } from "@/components/ParentAccess";
import { ParentGate } from "@/components/ParentGate";
import { PhoneticReport } from "@/components/PhoneticReport";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { SubscriptionCard } from "@/components/SubscriptionCard";
import { TiynExplainer } from "@/components/TiynExplainer";
import { useToast } from "@/components/Toast";
import { useAuth } from "@/hooks/useAuth";
import { CREDITS_PATH } from "@/lib/bookCredits";
import { durationText, unitCount, WEEKDAYS } from "@/lib/childCopy";
import {
  addReward, approveRewardRequest, createProfile, declineRewardRequest, deleteReward, getPendingRequests, getRewards, saveParentAccess, updateReader, updateReward, watchReadingSessions,
} from "@/lib/firestore";
import { ACCEPTED_IMAGE_TYPES, compressImage } from "@/lib/imageCompress";
import { useInstall } from "@/lib/install";
import { PRIVACY_URL, SUPPORT_URL, TERMS_URL } from "@/lib/legal";
import { forgetBiometric } from "@/lib/parentBiometric";
import { FAMILY_PRIZES, PARENT_COPY, prizeTitle } from "@/lib/parentDashboardCopy";
import { hashPin } from "@/lib/parentGate";
import { ageText } from "@/lib/profileCopy";
import { readingReport, reportDay } from "@/lib/readingReport";
import type { ParentReward, ReadingSession, RewardRequest } from "@/lib/types";
import { Coin } from "@/shyrak/ui";
import { ChildForm, CodeStep } from "./Setup";
import { ProCard } from "./ProCard";
import { Providers } from "./SignIn";
import { Back, Opening, Split, usePath } from "./parts";
import type { ChildDraft } from "./state";

export default function ParentsPage({ subscribed = false }: { subscribed?: boolean }) {
  const { user } = useAuth();
  const { unlocked } = useParentAccess();
  const [, navigate] = useLocation();
  if (!user) return null;
  // Everything here is behind the code: a child with the phone must not give themselves a reward.
  if (!unlocked) return <><Opening /><ParentGate purpose="dashboard" onCancel={() => navigate("/profiles")} /></>;
  return <Area subscribed={subscribed} />;
}

type View = "add" | "edit" | "code" | "plan";

function Area({ subscribed }: { subscribed: boolean }) {
  const auth = useAuth();
  const user = auth.user!, uid = user.uid;
  const { language, t } = usePath();
  const c = PARENT_COPY[language];
  const parent = useParentAccess();
  const toast = useToast();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(useSearch());
  const { profiles: family, suggested } = useFamilyReaders();
  const profiles = family ?? [];
  const profile = profiles.find(p => p.id === params.get("profile")) ?? profiles[0];
  const [wide] = useState(() => matchMedia("(min-width: 900px)").matches);
  const [open, setOpen] = useState<string | null>(wide ? "report" : null);
  const [sessions, setSessions] = useState<{ of: string; rows: ReadingSession[]; failed?: boolean } | null>(null);
  const [requests, setRequests] = useState<RewardRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<ChildDraft>({ name: "", age: 7 });
  const [leaving, setLeaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const { way, install } = useInstall();
  const own = profile?.id ?? "";
  /** Online games of the reading arena. The switch answers at once, the family's list follows a moment later. */
  const [arena, setArena] = useState<Record<string, boolean>>({});
  const online = arena[own] ?? !!profile?.arenaOnline;

  useEffect(() => {
    if (!own) return;
    let active = true;
    const stop = watchReadingSessions(uid, own, rows => { if (active) setSessions({ of: own, rows }); }, () => { if (active) setSessions({ of: own, rows: [], failed: true }); });
    return () => { active = false; stop(); };
  }, [uid, own, retry]);
  const loadRequests = () => getPendingRequests(uid).then(setRequests).catch(() => {});
  useEffect(() => { void loadRequests(); }, [uid]);

  /* A second screen (a child, a code, the plan) is a step in the browser's history, so the phone's own «Назад» works too.
     The address keeps its path: the parent's visit is not over and the code is not asked again. */
  const pushed = useRef(false);
  const view = params.get("view") as View | null;
  const at = (id = own) => "/dashboard" + (id ? "?profile=" + encodeURIComponent(id) : "");
  const show = (next: View) => { setError(""); pushed.current = true; navigate(at() + (own ? "&" : "?") + "view=" + next); };
  const close = () => { if (pushed.current) { pushed.current = false; history.back(); } else navigate(at(), { replace: true }); };
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError("");
    try { await work(); } catch { setError(t.offline); } finally { setBusy(false); }
  };

  if (!family) return <Opening />;
  if (view === "add" || (view === "edit" && profile)) return <Split label="wy-kid" stage="wide" back={close}>
    <h1 id="wy-kid">{view === "add" ? t.child.title : t.child.edit}</h1>
    <ChildForm value={draft} others={profiles.filter(p => view === "add" || p.id !== own)} action={t.save} error={error} busy={busy} onChange={next => { setDraft(next); setError(""); }}
      onDone={() => void run(async () => {
        const reader = { name: draft.name.trim(), age: draft.age };
        if (view === "add") {
          const id = await createProfile(uid, { ...reader, avatar: suggested, defaultLanguage: language });
          pushed.current = false;
          navigate(at(id), { replace: true });
        } else { await updateReader(uid, own, reader); close(); }
        toast({ icon: "✅", title: t.parent.saved });
      })} />
  </Split>;
  if (view === "code") return <Split label="wy-setup" stage="wide" center back={close}>
    <CodeStep title={t.code.fresh} hint={t.code.freshHint} note={user.isAnonymous ? undefined : t.code.forget} error={error} busy={busy}
      onCode={pin => void run(async () => {
        const pinHash = await hashPin(pin, uid);
        await saveParentAccess(uid, pinHash);
        forgetBiometric(uid);
        parent.setAccess({ pinHash, recovery: parent.access?.recovery ?? null });
        close();
        toast({ icon: "🔒", title: t.parent.codeSaved });
      })} />
  </Split>;
  if (view === "plan") return <main className="wy wy-parents" lang={language}>
    <header className="wy-top"><Back onClick={close} /><h1 className="wy-middle">{t.parent.plan}</h1></header>
    <div className="wy-plan"><SubscriptionCard uid={uid} /></div>
  </main>;

  const rows = sessions?.of === own ? sessions.rows : null, now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => { const day = new Date(now); day.setDate(day.getDate() - 6 + i); return day; });
  const week = rows && readingReport(rows, reportDay(days[0]), reportDay(now));
  const minutes = rows ? days.map(day => { const { ms } = readingReport(rows, reportDay(day), reportDay(day)); return ms ? Math.max(1, Math.round(ms / 60000)) : 0; }) : [];
  const most = Math.max(10, ...minutes), sum = minutes.reduce((a, b) => a + b, 0);
  const hard = Object.entries(profile?.hardWords ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([word]) => word);
  const number = (n: number) => n.toLocaleString(language);
  const answer = (request: RewardRequest, yes: boolean) => run(async () => {
    if (yes) {
      const result = await approveRewardRequest(uid, request);
      toast(result.ok ? { icon: "🎁", title: t.parent.allowed, description: prizeTitle(request, language) } : { icon: "🪙", title: result.reason === "not_enough" ? c.low : c.done });
    } else { await declineRewardRequest(uid, request.id); toast({ icon: "✅", title: t.parent.declined }); }
    await loadRequests();
  });
  const section = (id: string, Icon: typeof Gift, title: string, body: ReactNode) => <section className="wy-fold" data-open={open === id || undefined}>
    <h2><button type="button" aria-expanded={open === id} aria-controls={"wy-fold-" + id} onClick={() => setOpen(now => now === id ? null : id)}>
      <Icon size={23} strokeWidth={2.2} aria-hidden="true" /><span>{title}</span><ChevronDown size={22} strokeWidth={2.4} aria-hidden="true" /></button></h2>
    {open === id && <div id={"wy-fold-" + id} className="wy-fold-body">{body}</div>}
  </section>;

  return <main className="wy wy-parents" lang={language}>
    <header className="wy-top"><Back onClick={() => navigate("/profiles")} /><h1 className="wy-middle">{t.parent.title}</h1><div className="wy-settings"><GuideSettingsButton /></div></header>
    <div className="wy-cols">
      <div>
        <div className="wy-kids" role="group" aria-label={c.readers}>
          {profiles.map(p => <button key={p.id} type="button" aria-pressed={p.id === own} onClick={() => navigate(at(p.id), { replace: true })}>
            <i className="wy-face" aria-hidden="true"><ProfileAvatar profileId={p.id} value={p.avatar} size={36} language={language} /></i><span>{p.name}</span></button>)}
          <button type="button" className="wy-kid-add" aria-label={t.parent.add} title={t.parent.add} onClick={() => { setDraft({ name: "", age: 7 }); show("add"); }}><Plus size={24} strokeWidth={2.6} aria-hidden="true" /></button>
        </div>
        <ProCard language={language} subscribed={subscribed} onOpen={() => show("plan")} />
        {requests.map(request => <article key={request.id} className="wy-ask">
          <p>{request.rewardPhoto ? <img src={request.rewardPhoto} alt="" /> : <BookserIcon value={request.rewardEmoji} size={40} fallback="gift" />}
            <strong>{request.profileName}: {prizeTitle(request, language)}</strong><span><Coin size={24} />{number(request.price)}</span></p>
          <div className="wy-pair">
            <button type="button" className="wy-plain" disabled={busy} onClick={() => void answer(request, false)}>{t.parent.notNow}</button>
            <button type="button" className="wy-gold" disabled={busy} onClick={() => void answer(request, true)}>{t.parent.allow}</button>
          </div>
        </article>)}
        {profile && <section className="wy-week" aria-labelledby="wy-week">
          <h2 id="wy-week">{t.parent.week}<small>{profile.name}, {ageText(profile.age, language)}</small></h2>
          {sessions?.failed && sessions.of === own ? <p className="wy-soft">{c.failed} <button type="button" className="wy-link" onClick={() => setRetry(n => n + 1)}>{c.retry}</button></p>
            : <>
              <dl>{([[sum, t.parent.minutes(sum)], [week?.words ?? 0, t.parent.words(week?.words ?? 0)], [week?.books ?? 0, t.parent.tales(week?.books ?? 0)]] as const).map(([n, name], i) =>
                <div key={i}><dt>{name}</dt><dd>{week ? number(n) : "…"}</dd></div>)}</dl>
              <ol aria-label={t.parent.week}>{days.map((day, i) => <li key={i} aria-label={`${WEEKDAYS[language][day.getDay()]}: ${minutes[i] ?? 0} ${t.parent.minutes(minutes[i] ?? 0)}`}>
                <b aria-hidden="true">{minutes[i] || ""}</b><i aria-hidden="true" style={{ height: `${(minutes[i] ?? 0) / most * 100}%` }} /><span aria-hidden="true">{WEEKDAYS[language][day.getDay()]}</span></li>)}</ol>
              {week && !week.sessions && <p className="wy-soft">{t.parent.quiet}</p>}
            </>}
        </section>}
        {error && <p className="wy-error" role="alert">{error}</p>}
      </div>
      <div>
        <div className="wy-folds">
          {profile && section("report", LineChart, t.parent.report, rows ? <div className="wy-report"><FamilyReadingReport key={own} sessions={rows} practice={profile.lastPractice} /><PhoneticReport key={"p" + own} profile={profile} sessions={rows} /></div> : <p className="wy-soft">{c.loading}</p>)}
          {profile && section("hard", SpellCheck, t.parent.hard, hard.length ? <ul className="wy-words">{hard.map(word => <li key={word}>{word}</li>)}</ul> : <p className="wy-soft">{t.parent.hardNone}</p>)}
          {section("prizes", Gift, t.parent.prizes, <><Prices uid={uid} /><TiynExplainer /></>)}
          {profile && section("history", History, t.parent.history, !rows?.length ? <p className="wy-soft">{c.noSessions}</p>
            : <ul className="wy-history">{rows.map(s => <li key={s.id}>
              <BookserIcon value={s.completed ? "star" : "⏳"} size={28} /><div><strong lang={s.language}>{s.bookTitle}</strong>
                <small>{new Date(s.updatedAt).toLocaleDateString(language)} · {unitCount(language, "words", s.wordsRead)}{s.durationMs >= 1000 ? " · " + durationText(language, s.durationMs) : ""}{s.wpm ? ` · ${s.wpm} ${c.pace}` : ""}</small><SessionDetail session={s} /></div></li>)}</ul>)}
          {section("account", UserRound, t.parent.account, <div className="wy-account">
            {profile && <button type="button" className="wy-plain" onClick={() => { setDraft({ name: profile.name, age: profile.age }); show("edit"); }}><PencilLine size={19} aria-hidden="true" />{t.parent.kid(profile.name)}</button>}
            {profile && <button type="button" role="switch" aria-checked={online} className="wy-plain wy-switch" disabled={busy} onClick={() => void run(async () => {
              await updateReader(uid, own, { arenaOnline: !online }); setArena(now => ({ ...now, [own]: !online }));
            })}><Globe size={19} aria-hidden="true" /><span>{t.parent.arena}<small>{t.parent.arenaHint}</small></span><i aria-hidden="true" /></button>}
            <button type="button" className="wy-plain" onClick={() => show("code")}>{t.parent.newCode}</button>
            {user.isAnonymous ? <><p className="wy-soft">{t.parent.signInHint}</p><Providers auth={auth} guestProfile={own} />{auth.error && <p className="wy-error" role="alert">{auth.error}</p>}</>
              : leaving ? <div className="wy-pair" role="group" aria-label={t.parent.sureOut}><button type="button" className="wy-plain" onClick={() => setLeaving(false)}>{c.cancel}</button>
                <button type="button" className="wy-gold" disabled={busy} onClick={() => void run(async () => { parent.lock(); await auth.logout(); navigate("/start", { replace: true }); })}>{t.parent.sureOut}</button></div>
                : <button type="button" className="wy-plain" onClick={() => setLeaving(true)}>{t.parent.out}</button>}
            <DeleteAccountCard user={user} />
          </div>)}
          {way && section("install", Smartphone, t.parent.install, <div className="wy-account"><p className="wy-soft">{way === "ios" ? t.parent.installIos : t.parent.installHint}</p>
            {way === "prompt" && <button type="button" className="wy-gold" onClick={() => void install()}>{t.parent.installGo}</button>}</div>)}
        </div>
        <nav className="wy-legal" aria-label={c.legal}>
          <a href={SUPPORT_URL} target="_blank" rel="noreferrer">{t.parent.help}</a>
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer">{c.privacy}</a>
          <a href={TERMS_URL} target="_blank" rel="noreferrer">{c.terms}</a>
          <a href={CREDITS_PATH} onClick={event => { event.preventDefault(); navigate(CREDITS_PATH); }}><BookOpen size={16} aria-hidden="true" />{c.credits}</a>
        </nav>
      </div>
    </div>
  </main>;
}

const ICONS = ["🍦", "🍿", "⚽️", "🎮", "🍕", "🎁", "🧸", "🚲", "📱", "🎨", "🍫", "🎢"];
const step = (price: number, up: boolean) => { const by = price + (up ? 0 : -1) >= 1000 ? 100 : 50; return Math.max(50, Math.min(100000, (up ? Math.floor(price / by) + 1 : Math.ceil(price / by) - 1) * by)); };

/** Real rewards and what they cost: minus and plus, a ready list to tap, or one of the parent's own. */
function Prices({ uid }: { uid: string }) {
  const { language, t } = usePath();
  const c = PARENT_COPY[language];
  const toast = useToast();
  const [list, setList] = useState<ParentReward[] | null>(null);
  const [form, setForm] = useState<{ title: string; price: string; emoji: string; photo: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const saves = useRef(new Map<string, { timer: number; save: () => void }>());
  const file = useRef<HTMLInputElement>(null);
  const load = () => getRewards(uid).then(setList).catch(() => setList(now => now ?? []));
  useEffect(() => { void load(); }, [uid]);
  useEffect(() => { const pending = saves.current; return () => { pending.forEach(({ timer, save }) => { clearTimeout(timer); save(); }); }; }, []);
  useEffect(() => { if (!sure) return; const timer = window.setTimeout(() => setSure(null), 4000); return () => window.clearTimeout(timer); }, [sure]);
  const failed = () => toast({ icon: "⚠️", title: t.offline });
  const price = (reward: ParentReward, up: boolean) => {
    const next = step(reward.price, up);
    setList(now => now && now.map(r => r.id === reward.id ? { ...r, price: next } : r));
    const before = saves.current.get(reward.id);
    if (before) clearTimeout(before.timer);
    const save = () => { saves.current.delete(reward.id); void updateReward(uid, reward.id, { price: next }).catch(failed); };
    saves.current.set(reward.id, { save, timer: window.setTimeout(save, 600) });
  };
  const add = async (reward: { title: string; emoji: string; price: number; photo?: string }) => {
    if (busy) return;
    setBusy(true);
    try { await addReward(uid, reward); setForm(null); await load(); toast({ icon: "🎁", title: c.created }); } catch { failed(); } finally { setBusy(false); }
  };
  const remove = async (reward: ParentReward) => {
    if (sure !== reward.id) { setSure(reward.id); return; }
    setSure(null);
    setList(now => now && now.filter(r => r.id !== reward.id));
    try { await deleteReward(uid, reward.id); } catch { failed(); void load(); }
  };
  const ready = useMemo(() => FAMILY_PRIZES.filter(p => !(list ?? []).some(r => r.emoji === p.emoji && Object.values(p.title).includes(r.title))), [list]);
  if (!list) return <p className="wy-soft">{t.wait}</p>;
  return <div className="wy-prices">
    {!list.length && <p className="wy-soft">{t.parent.noPrizes}</p>}
    {!!list.length && <ul>{list.map(reward => <li key={reward.id}>
      {reward.photo ? <img src={reward.photo} alt="" /> : <BookserIcon value={reward.emoji} size={38} fallback="gift" />}
      <strong>{prizeTitle(reward, language)}</strong>
      <span className="wy-step">
        <button type="button" aria-label={`${t.parent.less}: ${reward.title}`} disabled={reward.price <= 50} onClick={() => price(reward, false)}><Minus size={19} strokeWidth={3} aria-hidden="true" /></button>
        <b aria-live="polite">{reward.price}</b>
        <button type="button" aria-label={`${t.parent.more}: ${reward.title}`} onClick={() => price(reward, true)}><Plus size={19} strokeWidth={3} aria-hidden="true" /></button>
      </span>
      <button type="button" className="wy-trash" data-sure={sure === reward.id || undefined} aria-label={`${t.parent.remove}: ${reward.title}`} onClick={() => void remove(reward)}>{sure === reward.id ? t.prizes.sure : <Trash2 size={20} aria-hidden="true" />}</button>
    </li>)}</ul>}
    {form ? <form className="wy-own" onSubmit={event => { event.preventDefault(); const cost = parseInt(form.price, 10); if (!form.title.trim() || !(cost > 0)) { toast({ icon: "⚠️", title: c.missing }); return; }
      void add({ title: form.title.trim(), emoji: form.emoji, price: cost, ...(form.photo ? { photo: form.photo } : {}) }); }}>
      <label className="wy-field"><span>{t.parent.ownName}</span><input className="wy-input" value={form.title} maxLength={40} autoFocus onChange={event => setForm({ ...form, title: event.target.value })} /></label>
      <label className="wy-field"><span>{t.parent.ownPrice}</span><input className="wy-input" value={form.price} inputMode="numeric" maxLength={6} onChange={event => setForm({ ...form, price: event.target.value.replace(/\D/g, "") })} /></label>
      <div className="wy-icons" role="group" aria-label={t.parent.icon}>
        {ICONS.map(emoji => <button key={emoji} type="button" aria-label={iconLabel(emoji, language)} aria-pressed={!form.photo && form.emoji === emoji} onClick={() => setForm({ ...form, emoji, photo: null })}><BookserIcon value={emoji} size={30} fallback="gift" /></button>)}
        <button type="button" aria-label={t.parent.photo} aria-pressed={!!form.photo} onClick={() => file.current?.click()}>{form.photo ? <img src={form.photo} alt="" /> : <Camera size={24} aria-hidden="true" />}</button>
        <input ref={file} type="file" accept={ACCEPTED_IMAGE_TYPES} hidden onChange={event => { const picked = event.target.files?.[0]; event.target.value = ""; if (picked) void compressImage(picked).then(photo => setForm(now => now && { ...now, photo }), () => toast({ icon: "⚠️", title: c.photoError })); }} />
      </div>
      <div className="wy-pair"><button type="button" className="wy-plain" onClick={() => setForm(null)}>{c.cancel}</button><button type="submit" className="wy-gold" disabled={busy}>{t.parent.addIt}</button></div>
    </form> : <>
      {!!ready.length && <><p className="wy-soft">{t.parent.ready}</p><div className="wy-ready">{ready.map(p => <button key={p.emoji} type="button" className="wy-plain" disabled={busy} onClick={() => void add({ title: p.title[language], emoji: p.emoji, price: p.price })}>
        <BookserIcon value={p.emoji} size={30} fallback="gift" /><span>{p.title[language]}<small><Coin size={17} />{p.price}</small></span><Plus size={20} strokeWidth={2.8} aria-hidden="true" /></button>)}</div></>}
      <button type="button" className="wy-plain" onClick={() => setForm({ title: "", price: "", emoji: "🎁", photo: null })}><Plus size={21} strokeWidth={2.8} aria-hidden="true" />{t.parent.own}</button>
    </>}
  </div>;
}

