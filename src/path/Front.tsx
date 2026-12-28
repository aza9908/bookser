/** The site's front page: what Bookser is, one button to start (the same one at the top and at the end), answers for parents. */
import { useEffect } from "react";
import { ArrowRight, Play } from "lucide-react";
import { useLocation } from "wouter";
import { LandingHero, LandingMore } from "@/components/LandingHero";
import { AppleMark } from "@/components/ProviderButtons";
import { bookserOrigin, transferLink } from "@/lib/appAddress";
import { prepareWebSignIn } from "@/lib/firebase";
import { LANDING } from "@/lib/landingCopy";
import { PRIVACY_URL, SUPPORT_URL, TERMS_URL } from "@/lib/legal";
import { PARENT_COPY } from "@/lib/parentDashboardCopy";
import { PROFILE_COPY } from "@/lib/profileCopy";
import type { Language } from "@/lib/types";
import { SHYRAK_ASSETS } from "@/shyrak/assets";
import { Bookser } from "@/shyrak/Bookser";
import { LanguagePills, usePath } from "./parts";
import "./front.css";

const copy: Record<Language, { enter: string; features: string; faq: string; how: string; steps: string[]; story: string; last: string }> = {
  ru: { enter: "Войти", features: "Возможности", faq: "Вопросы", how: "Три простых шага", steps: ["Родитель входит одной кнопкой", "Ребёнок читает сказку вслух", "В конце сказки приходят монеты"], story: "История Bookser", last: "Первая сказка уже ждёт" },
  kk: { enter: "Кіру", features: "Мүмкіндіктер", faq: "Сұрақтар", how: "Үш оңай қадам", steps: ["Ата-ана бір батырмамен кіреді", "Бала ертегіні дауыстап оқиды", "Ертегі соңында монета келеді"], story: "Bookser хикаясы", last: "Алғашқы ертегі күтіп тұр" },
  en: { enter: "Sign in", features: "Features", faq: "Questions", how: "Three easy steps", steps: ["A parent signs in with one button", "Your child reads a story aloud", "Coins arrive at the end of the story"], story: "Bookser’s story", last: "The first story is waiting" },
};

export default function Front({ replay }: { replay: () => void }) {
  const { language, t } = usePath();
  const [, navigate] = useLocation();
  const c = copy[language], page = LANDING[language], legal = PARENT_COPY[language];
  const start = () => navigate("/start");
  useEffect(() => { prepareWebSignIn(); }, []);
  const go = <button type="button" className="world-primary landing-cta" onClick={start}>{page.cta}<ArrowRight size={22} strokeWidth={2.6} aria-hidden="true" /></button>;
  return <div className="world-shell welcome-shell guide-welcome wy-front" lang={language}>
    <header className="wy-front-top">
      <a className="wy-front-logo" href="/" onClick={event => { event.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}><img src="/icon-180.png" alt="" width={38} height={38} />Bookser</a>
      <nav aria-label={t.menu}><a href="#landing-features">{c.features}</a><a href="#landing-faq">{c.faq}</a></nav>
      <LanguagePills />
      <button type="button" className="wy-front-enter" onClick={start}>{c.enter}</button>
    </header>
    <LandingHero language={language} onStart={start} appleMark={<AppleMark />} />
    <main className="wy-front-how" aria-labelledby="welcome-title">
      <figure><span className="wy-front-star" aria-hidden="true"><img alt="" src={SHYRAK_ASSETS.forest.poster} loading="lazy" decoding="async" /><Bookser mood="hello" /></span><figcaption>{page.meet}</figcaption></figure>
      <section>
        <h1 id="welcome-title">{c.how}</h1>
        <ol>{c.steps.map((step, i) => <li key={step}><b aria-hidden="true">{i + 1}</b>{step}</li>)}</ol>
        {go}
        <button type="button" className="wy-front-story" onClick={replay}><Play size={18} fill="currentColor" aria-hidden="true" />{c.story}</button>
      </section>
    </main>
    <LandingMore language={language} />
    <section className="wy-front-last"><h2>{c.last}</h2>{go}</section>
    <footer className="wy-front-foot">
      <a href={SUPPORT_URL} target="_blank" rel="noreferrer">{legal.support}</a>
      <a href={PRIVACY_URL} target="_blank" rel="noreferrer">{legal.privacy}</a>
      <a href={TERMS_URL} target="_blank" rel="noreferrer">{legal.terms}</a>
      {window.location.origin === bookserOrigin && <a href={transferLink("/")}>{PROFILE_COPY[language].transfer}</a>}
    </footer>
    <span className="sr-only" data-reading-room-edition>Bookser</span>
  </div>;
}
