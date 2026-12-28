/** Where the coins go: Bookser's flames, heroes, and the real rewards the parents promised. One card, one button, one more tap to be sure. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight, Gift, Layers, Medal, Swords, Trophy } from "lucide-react";
import { useLocation, useSearch } from "wouter";
import { AvatarPortrait } from "@/components/AvatarPortrait";
import { BookserIcon } from "@/components/BookserIcon";
import { CardCollection } from "@/components/CardCollection";
import { ReaderUnavailable, useReader } from "@/components/ChildShell";
import { CompanionPicker } from "@/components/CompanionPicker";
import { useFamilyReaders } from "@/components/FamilyReaders";
import { Leaderboard } from "@/components/Leaderboard";
import { useToast } from "@/components/Toast";
import { useAuth } from "@/hooks/useAuth";
import { AVATARS, RARITY_LABEL, fromAvatarValue, isAvatarId, toAvatarValue } from "@/lib/avatars";
import { getPendingRequests, getRewards, purchaseAvatar, requestReward, setProfileAvatar } from "@/lib/firestore";
import { successFeedback } from "@/lib/haptics";
import { prizeTitle } from "@/lib/parentDashboardCopy";
import { playEffect } from "@/lib/tapSound";
import type { ChildProfile, ParentReward } from "@/lib/types";
import { useGuidePreferences } from "@/hooks/useGuidePreferences";
import { SHYRAK_COPY } from "@/shyrak/copy";
import { SKINS, SKIN_PREFIX, type SkinId } from "@/shyrak/drawShyrak";
import { FlamePortrait } from "@/shyrak/FlamePortrait";
import { FlameWardrobe } from "@/shyrak/FlameWardrobe";
import { gifts, loadWardrobe, saveWardrobe, wearable, type Outfit } from "@/shyrak/flameGifts";
import { levelFor, xpFor } from "@/shyrak/progress";
import { saveWornSkin, wornSkin } from "@/shyrak/state";
import { Coin } from "@/shyrak/ui";
import { nextGoal } from "./goal";
import { Opening, PlaceTop, RoundBookser, usePath } from "./parts";
import { MenuWithTour } from "./Tour";
import "./places.css";

type Tab = "skins" | "heroes" | "family";

export default function RewardsPage() {
  const profileId = new URLSearchParams(useSearch()).get("profile") ?? "";
  return <Prizes key={profileId} profileId={profileId} />;
}

function Prizes({ profileId }: { profileId: string }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const { language, t } = usePath();
  const { effects } = useGuidePreferences();
  const toast = useToast();
  const { profile, unavailable, setProfile } = useReader(profileId);
  const { portrait, otherAnimals } = useFamilyReaders();
  const [tab, setTab] = useState<Tab>("skins");
  const [skin, setSkin] = useState(() => wornSkin(profileId));
  const [cheer, setCheer] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  const [closet, setCloset] = useState(false);
  const [wardrobe, setWardrobe] = useState(() => loadWardrobe(profileId, 99));
  const [sheet, setSheet] = useState<"cards" | "rating" | null>(null);
  useEffect(() => { if (!sure) return; const timer = window.setTimeout(() => setSure(null), 4000); return () => window.clearTimeout(timer); }, [sure]);
  const owned = useMemo(() => new Set(["classic", ...(profile?.unlockedAvatars ?? [])]), [profile?.unlockedAvatars]);
  if (unavailable) return <ReaderUnavailable />;
  if (!user || !profile) return <Opening />;
  const uid = user.uid, coins = profile.coins ?? 0, c = SHYRAK_COPY[language], q = "?profile=" + encodeURIComponent(profile.id);
  const level = levelFor(xpFor(profile)), outfit = wearable(wardrobe.outfit, level.level), fresh = gifts.some(g => g.level > wardrobe.seen && g.level <= level.level);
  const worn = portrait(profile.id, profile.avatar), goal = nextGoal(profile, language), left = goal ? Math.max(0, goal.price - coins) : 0;
  const party = (title: string, description?: string) => { setCheer(n => n + 1); successFeedback(); if (effects) playEffect("coins"); toast({ icon: "🎉", title, description }); };

  /** Buying asks once more on the button itself; the shop's own transaction takes the coins only once. */
  const buy = async (id: string, price: number, done: () => void) => {
    if (busy) return;
    if (sure !== id) { setSure(id); return; }
    setSure(null); setBusy(id);
    try {
      const result = await purchaseAvatar(uid, profile.id, id, price);
      if (result.ok || result.reason === "already_owned") {
        setProfile(now => now && { ...now, coins: result.coinsLeft ?? now.coins, unlockedAvatars: Array.from(new Set([...(now.unlockedAvatars ?? []), id])) });
        done();
      } else if (result.reason === "not_enough") toast({ icon: "🪙", title: t.prizes.few, description: t.prizes.fewHint });
      else toast({ icon: "⚠️", title: t.offline });
    } catch { toast({ icon: "⚠️", title: t.offline }); } finally { setBusy(null); }
  };
  const wear = (id: SkinId) => { saveWornSkin(profile.id, id); setSkin(id); setCheer(n => n + 1); };
  const take = async (value: string, name?: string) => {
    const before = profile.avatar;
    setProfile(now => now && { ...now, avatar: value });
    try { await setProfileAvatar(uid, profile.id, value); if (name) toast({ icon: "✨", title: t.prizes.hero(name) }); }
    catch { setProfile(now => now && { ...now, avatar: before }); toast({ icon: "⚠️", title: t.offline }); }
  };
  const ware = (key: string, o: { name: string; note?: string; price: number; art: ReactNode; dark?: boolean; on: boolean; have: boolean; words: [on: string, use: string]; use: () => void; done: () => void }) => {
    const need = Math.max(0, o.price - coins);
    return <li key={key} className="wy-card wy-ware" data-on={o.on || undefined}>
      <span className="wy-ware-art" data-dark={o.dark || undefined}>{o.art}</span>
      <strong>{o.name}</strong>
      {o.note && <small>{o.note}</small>}
      {o.on ? <span className="wy-state">{o.words[0]}</span>
        : o.have ? <button type="button" className="wy-plain" disabled={!!busy} onClick={o.use}>{o.words[1]}</button>
        : need ? <span className="wy-state wy-need">{t.prizes.left} <Coin size={20} /> {need}</span>
        : <button type="button" className="wy-gold" data-sure={sure === key || undefined} disabled={busy === key} aria-label={`${o.name}. ${t.coins(o.price)}`} onClick={() => void buy(key, o.price, o.done)}>{sure === key ? t.prizes.sure : <><Coin size={22} />{o.price}</>}</button>}
    </li>;
  };
  const heroes = AVATARS.filter(a => !a.tournamentOnly || owned.has(a.id)).sort((a, b) => Number(owned.has(b.id)) - Number(owned.has(a.id)) || a.price - b.price);

  return <main className="wy wy-place wy-rewards" lang={language}>
    <PlaceTop back={() => navigate("/home" + q)} profile={profile} coins={coins} onWho={() => navigate("/profiles?from=" + encodeURIComponent(profile.id))} />
    <div className="wy-page">
      <h1>{t.prizes.title}</h1>
      <div className="wy-row">
        <span className="wy-row-star"><RoundBookser skin={skin} mood="cheerful" celebrate={cheer} /></span>
        {goal && <button type="button" className="wy-goal" onClick={() => setTab(goal.skin ? "skins" : "heroes")}>
          <span className="wy-goal-art" data-dark={goal.skin ? "" : undefined}>{goal.skin ? <FlamePortrait skin={goal.skin} /> : goal.hero && <AvatarPortrait def={goal.hero} size={66} language={language} />}</span>
          <span><strong>{goal.name}</strong><span className="wy-meter" aria-hidden="true"><i style={{ width: Math.min(100, Math.round(coins / goal.price * 100)) + "%" }} /></span>
            <small>{left ? <>{t.prizes.left} <Coin size={18} /> {left}</> : t.prizes.ready}</small></span>
        </button>}
      </div>
      <div className="wy-tabs" role="tablist" aria-label={t.prizes.title}>
        {([["skins", t.prizes.skins], ["heroes", t.prizes.heroes], ["family", t.prizes.family]] as const).map(([id, name]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setSure(null); }}>{name}</button>)}
      </div>
      {tab === "skins" && <>
        <button type="button" className="wy-line" onClick={() => setCloset(true)}><i><Gift size={23} aria-hidden="true" /></i><span><b>{fresh ? t.prizes.fresh : t.prizes.gifts}</b><small>{t.prizes.giftsHint} · {c.level(level.level)}</small></span>{fresh && <i className="wy-dot" aria-hidden="true" />}<ChevronRight size={22} aria-hidden="true" /></button>
        <ul className="wy-grid wy-five">{SKINS.map(s => ware(s.id === "classic" ? "classic" : SKIN_PREFIX + s.id, { name: c.skins[s.id], price: s.price, art: <FlamePortrait skin={s.id} />, dark: true, on: skin === s.id,
          have: s.id === "classic" || owned.has(SKIN_PREFIX + s.id), words: [t.prizes.on, t.prizes.wear], use: () => wear(s.id), done: () => { wear(s.id); party(t.prizes.bought, c.skins[s.id]); } }))}</ul>
      </>}
      {tab === "heroes" && <>
        <section className="wy-friends" aria-label={t.prizes.animals}><h2>{t.prizes.animals}</h2>
          <CompanionPicker value={worn} taken={otherAnimals(profile.id)} language={language} disabled={!!busy} onSelect={value => void take(value)} /></section>
        <ul className="wy-grid">{heroes.map(hero => { const name = hero.name[language] ?? hero.name.ru; return ware(hero.id, { name, note: RARITY_LABEL[hero.rarity][language], price: hero.price, art: <AvatarPortrait def={hero} size={124} language={language} />,
          on: isAvatarId(worn) && fromAvatarValue(worn) === hero.id, have: owned.has(hero.id), words: [t.prizes.withMe, t.prizes.pick], use: () => void take(toAvatarValue(hero.id), name),
          done: () => { void take(toAvatarValue(hero.id)); party(t.prizes.hero(name)); } }); })}</ul>
      </>}
      {tab === "family" && <Family uid={uid} profile={profile} guest={user.isAnonymous} />}
      <section className="wy-extra" aria-labelledby="wy-extra"><h2 id="wy-extra">{t.prizes.more}</h2>
        {([[Medal, t.prizes.success, () => navigate("/progress" + q + "&from=rewards")], [Swords, t.prizes.arena, () => navigate("/arena" + q)], [Trophy, t.prizes.rating, () => setSheet("rating")], [Layers, t.prizes.cards, () => setSheet("cards")]] as const).map(([Icon, name, go]) =>
          <button key={name} type="button" className="wy-line" onClick={go}><i><Icon size={22} aria-hidden="true" /></i><span><b>{name}</b></span><ChevronRight size={22} aria-hidden="true" /></button>)}
      </section>
    </div>
    <MenuWithTour place="rewards" profileId={profile.id} skin={skin} fresh={fresh} />
    {closet && <FlameWardrobe level={level} language={language} skin={skin} outfit={outfit} seen={wardrobe.seen}
      onApply={(chosen: Outfit) => { saveWardrobe(profile.id, level.level, chosen); setWardrobe({ outfit: chosen, seen: level.level }); setCloset(false); }}
      onClose={() => { saveWardrobe(profile.id, level.level, outfit); setWardrobe({ outfit, seen: level.level }); setCloset(false); }} />}
    <CardCollection open={sheet === "cards"} owned={profile.cards ?? []} language={language} onClose={() => setSheet(null)} />
    <Leaderboard open={sheet === "rating"} currentProfileId={profile.id} onClose={() => setSheet(null)} />
  </main>;
}

/** Real rewards: the child asks, a parent says yes in their own area, and only then the coins go. */
function Family({ uid, profile, guest }: { uid: string; profile: ChildProfile; guest: boolean }) {
  const { language, t } = usePath();
  const toast = useToast();
  const [list, setList] = useState<ParentReward[] | null>(null);
  const [asked, setAsked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    void Promise.all([getRewards(uid), getPendingRequests(uid)]).then(([rewards, requests]) => {
      if (!alive.current) return;
      setList(rewards.filter(r => r.active).sort((a, b) => a.price - b.price));
      setAsked(new Set(requests.filter(r => r.profileId === profile.id).map(r => r.rewardId)));
    }).catch(() => { if (alive.current) setList([]); });
    return () => { alive.current = false; };
  }, [uid, profile.id]);
  const ask = async (reward: ParentReward) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await requestReward(uid, profile, reward);
      if (result.ok) { setAsked(now => new Set(now).add(reward.id)); toast({ icon: "✨", title: t.prizes.asked, description: prizeTitle(reward, language) }); }
      else if (result.reason === "not_enough") toast({ icon: "🪙", title: t.prizes.few, description: t.prizes.fewHint });
    } catch { toast({ icon: "⚠️", title: t.offline }); } finally { setBusy(false); }
  };
  if (!list) return <ul className="wy-grid" aria-hidden="true">{[0, 1, 2].map(i => <li key={i} className="wy-card wy-ghost"><i /><b /></li>)}</ul>;
  if (!list.length) return <div className="wy-empty" role="status"><RoundBookser mood="curious" /><h2>{guest ? t.prizes.needParent : t.prizes.noFamily}</h2><p>{t.prizes.noFamilyHint}</p></div>;
  return <ul className="wy-grid">{list.map(reward => {
    const need = Math.max(0, reward.price - (profile.coins ?? 0));
    return <li key={reward.id} className="wy-card wy-ware" data-on={asked.has(reward.id) || undefined}>
      <span className="wy-ware-art">{reward.photo ? <img src={reward.photo} alt="" /> : <BookserIcon value={reward.emoji} size={92} fallback="gift" />}</span>
      <strong>{prizeTitle(reward, language)}</strong>
      <small><Coin size={18} /> {reward.price}</small>
      {asked.has(reward.id) ? <span className="wy-state">{t.prizes.waiting}</span>
        : need ? <span className="wy-state wy-need">{t.prizes.left} <Coin size={20} /> {need}</span>
        : <button type="button" className="wy-gold" disabled={busy} onClick={() => void ask(reward)}>{t.prizes.ask}</button>}
    </li>;
  })}</ul>;
}
