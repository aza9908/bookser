/** Three taps through the menu, once per reader: this is home, here are the tales, these are the rewards. */
import { useState } from "react";
import { createPortal } from "react-dom";
import { Pointer } from "lucide-react";
import { Bookser } from "@/shyrak/Bookser";
import { Menu, type Place, usePath } from "./parts";
import { finishTour, needsTour } from "./state";

const STEP: Record<Place, { index: number; next: Place }> = { home: { index: 0, next: "books" }, books: { index: 1, next: "rewards" }, rewards: { index: 2, next: "home" } };

/** The menu of a place, with the tour over it while a new reader has not walked through it yet. */
export function MenuWithTour({ place, profileId, skin, onReselect, fresh }: { place: Place; profileId: string; skin?: string; onReselect?: () => void; fresh?: boolean }) {
  const { language, t } = usePath();
  const [open, setOpen] = useState(() => needsTour(profileId));
  const { index, next } = STEP[place];
  const [head, text] = t.tour[index];
  const end = () => { finishTour(profileId); setOpen(false); };
  return <>
    <Menu current={place} profileId={profileId} lead={open ? next : undefined} fresh={fresh} onReselect={onReselect}
      onLead={() => { if (next === "home") finishTour(profileId); }} />
    {open && createPortal(<div className="wy-over" role="dialog" aria-modal="true" aria-labelledby="wy-tour" lang={language} data-to={next}>
      <div className="wy-tour">
        <span className="wy-tour-star"><Bookser mood="cheerful" skin={skin} /></span>
        <div className="wy-tour-dots" aria-hidden="true">{t.tour.map((_, i) => <i key={i} data-on={i <= index || undefined} />)}</div>
        <h2 id="wy-tour">{head}</h2>
        <p>{text}</p>
        <button type="button" className="wy-link" onClick={end}>{t.skip}</button>
      </div>
      <span className="wy-hand" aria-hidden="true"><Pointer size={56} strokeWidth={1.6} fill="#fff" color="#3a2414" /></span>
    </div>, document.body)}
  </>;
}
