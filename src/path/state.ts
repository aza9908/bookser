/** Small one-time marks of the path, per device: the menu tour, the offer to save a guest's coins. */
import { onboardingEnabled } from "@/lib/firstRun";

const get = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const put = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* Private window: this visit only. */ } };

const tourKey = (profileId: string) => "bookser.path.tour." + profileId;
/** The three-step walk through the menu, once for every reader of this device. */
export const needsTour = (profileId: string) => !!profileId && onboardingEnabled(globalThis.localStorage) && get(tourKey(profileId)) !== "1";
export const finishTour = (profileId: string) => put(tourKey(profileId), "1");

const saveKey = (uid: string) => "bookser.path.save." + uid;
/** «Сохраним твои монеты?» is asked once, after a guest's first tale. */
export const shouldOfferSave = (uid: string) => onboardingEnabled(globalThis.localStorage) && get(saveKey(uid)) !== "1";
export const saveOffered = (uid: string) => put(saveKey(uid), "1");

/** What the parent has typed so far survives a reload between the two steps. */
const draftKey = "bookser.path.child";
export interface ChildDraft { name: string; age: number }
export function readDraft(): ChildDraft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey) || "null");
    if (saved && typeof saved.name === "string" && Number.isInteger(saved.age)) return { name: saved.name.slice(0, 40), age: saved.age };
  } catch { /* Start clean. */ }
  return { name: "", age: 7 };
}
export function saveDraft(draft: ChildDraft | null) {
  try { if (draft) sessionStorage.setItem(draftKey, JSON.stringify(draft)); else sessionStorage.removeItem(draftKey); } catch { /* Memory is enough. */ }
}
