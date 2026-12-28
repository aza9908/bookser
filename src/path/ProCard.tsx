/** The golden Bookser Pro card: the same card as in the iPhone app, at the top of the parents' page. */
import { ArrowRight, Check, Crown } from "lucide-react";
import { Bookser } from "@/shyrak/Bookser";
import book from "@/assets/objects/book.webp";
import type { Language } from "@/lib/types";
import "./proCard.css";

const copy = {
  ru: { plan: "Семейная подписка", active: "Подписка активна", benefits: "Все сказки на трёх языках и отчёты о чтении ребёнка", details: "Подробнее", manage: "Моя подписка" },
  kk: { plan: "Отбасылық жазылым", active: "Жазылым белсенді", benefits: "Үш тілдегі барлық ертегі мен балаңыздың оқу есебі", details: "Толығырақ", manage: "Жазылымым" },
  en: { plan: "Family plan", active: "Subscription active", benefits: "All stories in three languages and reports on your child’s reading", details: "Learn more", manage: "My plan" },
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

export function ProCard({ language, onOpen, subscribed = false }: {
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
