/** «Кто читает?»: a child taps their own picture; the parents' door stands apart and asks for the code. */
import { useEffect } from "react";
import { ArrowRight, Lock, Play } from "lucide-react";
import { useLocation, useSearch } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { GuideSettingsButton } from "@/components/GuidePreferences";
import { useFamilyReaders } from "@/components/FamilyReaders";
import { useParentAccess } from "@/components/ParentAccess";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { needsFirstRun, onboardingEnabled, readFirstRun } from "@/lib/firstRun";
import { waitingGuest } from "@/lib/guestReader";
import { ageText } from "@/lib/profileCopy";
import type { ChildProfile } from "@/lib/types";
import { wornSkin } from "@/shyrak/state";
import { Night, RoundBookser, Split, usePath } from "./parts";
import { CoinOwner } from "./Setup";
import { useToast } from "@/components/Toast";
import { useState } from "react";
import "./places.css";

export default function WhoPage() {
  const { language, t } = usePath();
  const { user } = useAuth();
  const { profiles } = useFamilyReaders();
  const parent = useParentAccess();
  const toast = useToast();
  const [, navigate] = useLocation();
  const from = new URLSearchParams(useSearch()).get("from");
  const [settled, setSettled] = useState(false);
  // Opening the picker always ends a parent's visit: the phone may already be in a child's hands.
  useEffect(() => { parent.lock(); }, []);
  if (!user || !profiles) return null;
  if (!settled && !user.isAnonymous && waitingGuest(user.uid)) return <CoinOwner uid={user.uid} profiles={profiles}
    onDone={() => { setSettled(true); toast({ icon: "🪙", title: t.owner.done }); }} />;

  const open = (p: ChildProfile) => {
    parent.lock();
    const query = "profile=" + encodeURIComponent(p.id);
    const fresh = needsFirstRun(p, readFirstRun(localStorage, p.id), onboardingEnabled(localStorage));
    navigate((fresh ? "/hello?" : "/home?") + query);
  };
  const toParents = () => {
    parent.lock();
    // A guest has no code to protect anything with yet: signing in gives one, and keeps the reading.
    navigate(user.isAnonymous && !parent.access?.pinHash && onboardingEnabled(localStorage) ? "/start?for=parents" : "/dashboard");
  };
  const last = profiles.find(p => p.id === from);
  const skin = wornSkin((last ?? profiles[0])?.id ?? "");
  return <Split label="wy-who" stage="wide" back={last ? () => navigate("/home?profile=" + encodeURIComponent(last.id)) : undefined}
    top={<div className="wy-right wy-settings"><GuideSettingsButton /></div>} center scene={<Night skin={skin} />}>
    <RoundBookser skin={skin} />
    <h1 id="wy-who">{t.who.title}</h1>
    <div className="wy-readers">{profiles.map(p => <button key={p.id} type="button" className="wy-reader" data-profile={p.id} onClick={() => open(p)}>
      <i className="wy-face" aria-hidden="true"><ProfileAvatar profileId={p.id} value={p.avatar} size={72} language={language} /></i>
      <span><strong>{p.name}</strong><small>{ageText(p.age, language)}</small></span>
      <i className="wy-go" aria-hidden="true"><ArrowRight size={24} strokeWidth={2.8} /></i>
    </button>)}</div>
    <div className="wy-foot" style={{ width: "100%" }}><div className="wy-pair">
      <button type="button" className="wy-plain wy-quiet" onClick={() => navigate("/intro?lang=" + language + "&from=profiles")}><Play size={18} fill="currentColor" aria-hidden="true" />{t.story}</button>
      <button type="button" className="wy-plain wy-quiet" onClick={toParents}><Lock size={19} strokeWidth={2.4} aria-hidden="true" />{t.parents}</button>
    </div></div>
  </Split>;
}
