import type { ReactNode } from "react";
import { ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, Crown, GraduationCap, ScrollText } from "lucide-react";
import { Bookser } from "@/shyrak/Bookser";
import book from "@/assets/objects/book.webp";
import { CLASS_ENTRY } from "@/lib/classEntry";
import { shyrakShell } from "@/lib/shell";
import { Back } from "@/path/parts";
import { PARENT_COPY } from "@/lib/parentDashboardCopy";
import { LANGUAGES, type Language } from "@/lib/types";
import "./ParentHome.css";

const copy = {
  ru: {
    plan: "Семейная подписка", active: "Подписка активна",
    benefits: "Все сказки на трёх языках и отчёты о чтении ребёнка",
    details: "Подробнее", manage: "Моя подписка", read: "Вернуться к сказкам", student: "Вход в класс по коду", locale: "Язык",
  },
  kk: {
    plan: "Отбасылық жазылым", active: "Жазылым белсенді",
    benefits: "Үш тілдегі барлық ертегі мен балаңыздың оқу есебі",
    details: "Толығырақ", manage: "Жазылымым", read: "Ертегілерге оралу", student: "Сыныпқа кодпен кіру", locale: "Тіл",
  },
  en: {
    plan: "Family plan", active: "Subscription active",
    benefits: "All stories in three languages and reports on your child’s reading",
    details: "Learn more", manage: "My plan", read: "Back to stories", student: "Join a class with a code", locale: "Language",
  },
};

// Gold-foil landscape behind the same character and book as the introduction.
function Forest() {
  return <svg className="bp-forest" viewBox="0 0 540 240" preserveAspectRatio="none" aria-hidden="true">
    <path fill="#ffedaf" d="M0 214L71 180L123 207L191 165L222 176L299 116L318 127L354 95L416 136L467 110L506 84L540 110V240H0Z"/>
    <path fill="#e29a40" d="M0 204Q56 169 105 191T232 176L288 148L322 157L380 115L402 138L460 161L512 118L540 109V240H0Z"/>
    <path fill="#b76824" d="M0 223Q147 183 241 204Q280 205 340 172T458 183L540 147V240H0Z"/>
    <path fill="#83441d" d="M0 234Q92 216 191 232T350 210Q440 217 540 170V240H0Z"/>
    {[[277,227,26],[296,222,42],[323,220,29],[334,221,66],[351,222,47],[477,216,51],[492,214,81],[512,209,59],[532,207,113]].map(([x,y,h]) =>
      <path key={x} fill="#874619" transform={`translate(${x} ${y}) scale(${h / 100})`}
        d="M0 -100L-13 -65L-6 -69L-20 -42L-11 -46L-28 -16L-5 -21V0H5V-21L28 -16L11 -46L20 -42L6 -69L13 -65Z"/>)}
    <path fill="#6d330e" d="M0 238Q184 221 257 238Q336 196 395 220T540 194V240H0Z"/>
  </svg>;
}

export function BookserProCard({ language, onOpen, subscribed = false }: {
  language: Language; onOpen: () => void; subscribed?: boolean;
}) {
  const c = copy[language];
  return <div className="bp-slot">
    <button type="button" className="bp-card" onClick={onOpen}>
      <Forest />
      <span className="bp-art" aria-hidden="true">
        <span className="bp-orbit" />
        <span className="bp-hero"><Bookser mood="proud" readingLight={.42} /></span>
        <img className="bp-book" alt="" src={book} width="224" height="224" draggable={false} />
        <i /><i /><i /><i />
      </span>
      <span className="bp-copy">
        <span className="bp-label">{subscribed ? <Check size={16} aria-hidden /> : <Crown size={16} aria-hidden />}
          {subscribed ? c.active : c.plan}</span>
        <span className="bp-title" lang="en">Bookser Pro</span>
        <span className="bp-summary">{c.benefits}</span>
        <span className="bp-action">{subscribed ? c.manage : c.details}<ArrowRight size={17} aria-hidden /></span>
      </span>
    </button>
  </div>;
}

type Props = {
  language: Language; setLanguage: (language: Language) => void;
  onDetails: () => void; onRead: () => void; onClassroom?: () => void; guest: boolean;
  theme: ReactNode; credits: ReactNode; account: ReactNode; status?: ReactNode; icon?: string;
};

// The caller owns the parental gate and every privileged action. Mounting this
// view never looks up a product or initiates an App Store transaction.
export function ParentHome({language, setLanguage, onDetails, onRead, onClassroom, guest,
  theme, credits, account, status, icon = "/icon-180.png"}: Props) {
  const c = copy[language];
  return <div className="bp-home" lang={language}>
    <div className="bp-wrap">
      <header className="bp-header">
        {shyrakShell ? <span><Back onClick={onRead} /></span> : <span lang="en"><img src={icon} alt="" width="34" height="34" />Bookser</span>}
        <label>{LANGUAGES.find(l => l.value === language)?.label}<ChevronDown size={15} aria-hidden />
          <select aria-label={c.locale} value={language} onChange={e => setLanguage(e.target.value as Language)}>
            {LANGUAGES.map(l => <option key={l.value} value={l.value} lang={l.value}>{l.label}</option>)}
          </select>
        </label>
        {theme}
      </header>
      <main>
        <h1>{PARENT_COPY[language].dashboard}</h1>
        <BookserProCard language={language} onOpen={onDetails} />
        {status}
        <div className="bp-menu">
          <button type="button" onClick={onRead}><span><BookOpen aria-hidden /></span>{c.read}<ChevronRight aria-hidden /></button>
          {onClassroom && <button type="button" onClick={onClassroom}><span><GraduationCap aria-hidden /></span>
            {guest ? c.student : CLASS_ENTRY[language].teacher}<ChevronRight aria-hidden /></button>}
          <div className="bp-credits"><span><ScrollText aria-hidden /></span>{credits}<ChevronRight aria-hidden /></div>
        </div>
        <div className="bp-account">{account}</div>
      </main>
    </div>
  </div>;
}
