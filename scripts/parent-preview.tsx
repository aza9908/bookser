import { useEffect, useRef, useState } from "react";
import { BookOpen, ChartNoAxesColumn, CircleCheck, Headphones, Moon, Sun, Trophy, X } from "lucide-react";
import { ParentHome } from "@/components/ParentHome";
import { PARENT_COPY } from "@/lib/parentDashboardCopy";
import { SUBSCRIPTION_COPY } from "@/lib/subscriptionCopy";
import { CLASS_ENTRY } from "@/lib/classEntry";
import type { Language } from "@/lib/types";

const labels = {
  ru: { theme:"Сменить тему", close:"Закрыть", student:"Вход в класс",
    demo:"Предпросмотр кабинета. Покупки и действия с аккаунтом доступны только в приложении.",
    price:"2 990 ₸ в месяц", note:"Пример цены для Казахстана. Точную стоимость покажет App Store перед покупкой.",
    credits:"Сведения о книгах и лицензиях доступны в разделе «Источники и лицензии» в приложении." },
  kk: { theme:"Тақырыпты ауыстыру", close:"Жабу", student:"Сыныпқа кіру",
    demo:"Бұл кабинеттің үлгісі. Сатып алу және аккаунтты басқару тек қолданбада қолжетімді.",
    price:"Айына 2 990 ₸", note:"Қазақстанға арналған баға үлгісі. Сатып алу алдында App Store нақты бағасын көрсетеді.",
    credits:"Кітаптар мен лицензиялар туралы мәліметті қолданбадағы «Дереккөздер мен лицензиялар» бөлімінен табасыз." },
  en: { theme:"Change theme", close:"Close", student:"Join a class",
    demo:"Parent dashboard preview. Purchases and account actions are only available in the app.",
    price:"₸2,990 per month", note:"Example price for Kazakhstan. The App Store shows your local price before purchase.",
    credits:"See Sources and licences in the app for book credits and licensing information." },
};

export function ParentPreview({language, setLanguage, icon}: {
  language:Language; setLanguage:(language:Language)=>void; icon:string;
}) {
  const [night, setNight] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const [panel, setPanel] = useState<"pro"|"school"|"credits"|null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const c = labels[language], p = PARENT_COPY[language], s = SUBSCRIPTION_COPY[language];
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = p.dashboard + " · Bookser";
  }, [language, p.dashboard]);
  useEffect(() => { if (panel && !dialog.current?.open) dialog.current?.showModal(); }, [panel]);
  return <div className={night ? "dark" : ""}>
    <ParentHome language={language} setLanguage={setLanguage} guest icon={icon}
      theme={<button type="button" className="theme-switch" aria-label={c.theme} onClick={() => setNight(!night)}>
        {night ? <Sun size={19} /> : <Moon size={19} />}</button>}
      onDetails={() => setPanel("pro")} onClassroom={() => setPanel("school")}
      onRead={() => location.assign("/onboarding/?lang=" + language + "#guide")}
      credits={<button type="button" onClick={() => setPanel("credits")}>{p.credits}</button>}
      account={<small className="bp-preview-note">{c.demo}</small>} />
    <dialog className="bp-preview-dialog" ref={dialog} aria-labelledby="bp-details" lang={language}
        onClose={() => setPanel(null)} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <section>
        <button type="button" aria-label={c.close} onClick={() => dialog.current?.close()}><X size={21} /></button>
        <h2 id="bp-details">{panel === "pro" ? "Bookser Pro" : panel === "school" ? c.student : p.credits}</h2>
        {panel === "pro" ? <>
          {([[BookOpen, s.books, s.booksText], [Headphones, s.voice, s.voiceText],
            [Trophy, s.rewards, s.rewardsText], [ChartNoAxesColumn, s.report, s.reportText]] as const).map(([Icon, title, body]) =>
            <div key={String(title)}><Icon size={21} aria-hidden /><div><strong>{String(title)}</strong><p>{String(body)}</p></div></div>)}
          <footer><CircleCheck size={20} aria-hidden />{c.price}</footer>
          <small>{c.note}</small>
        </> : <p>{panel === "school" ? CLASS_ENTRY[language].pick : c.credits}</p>}
      </section>
    </dialog>
  </div>;
}
