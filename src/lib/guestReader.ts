/**
 * A guest's reading goes with them into the parent's account.
 *
 * The data server keeps a guest and an account as two separate families and never merges them, so the app
 * copies the reader itself through the ordinary store: everything is read while the guest session is still
 * open, and written once the parent has signed in. The guest family is not touched, so nothing can be lost
 * half-way. Kept in memory and, for sign-ins that leave the page, in sessionStorage.
 */
import { collection, db, doc, getDoc, getDocs, increment, query, serverTimestamp, where, writeBatch } from "./bookserStore";
import type { ChildProfile, Language } from "./types";

type Data = Record<string, unknown>;
export interface GuestReader {
  from: string;
  profileId: string;
  at: number;
  coins: number;
  profile: Data;
  /** Documents under the reader: finished and open sessions, badges, bookmarks. */
  nested: { path: string; data: Data }[];
  /** Books the guest added from photos or a file. */
  books: { id: string; data: Data }[];
}

const KEY = "bookser.path.guest";
const FRESH_MS = 24 * 60 * 60 * 1000;
let pending: GuestReader | null = null;

/** Read the guest's reader (the given one, or the one who has read the most). Null: nothing to keep yet. */
export async function packGuest(uid: string, profileId?: string): Promise<GuestReader | null> {
  const profiles = (await getDocs(collection(db, "users", uid, "profiles"))).docs
    .map(snap => ({ id: snap.id, data: snap.data() as Data & Partial<ChildProfile> }));
  const chosen = profiles.find(p => p.id === profileId)
    ?? [...profiles].sort((a, b) => (b.data.totalWords ?? 0) - (a.data.totalWords ?? 0))[0];
  if (!chosen) return null;
  const nested: GuestReader["nested"] = [];
  for (const name of ["sessions", "achievements", "openBooks"]) {
    const rows = await getDocs(collection(db, "users", uid, "profiles", chosen.id, name));
    for (const row of rows.docs.slice(0, 70)) nested.push({ path: name + "/" + row.id, data: row.data() });
  }
  const own = await getDocs(query(collection(db, "books"), where("ownerId", "==", uid)));
  const books = own.docs.filter(row => row.get("isCustom") === true).slice(0, 12).map(row => ({ id: row.id, data: row.data() }));
  return { from: uid, profileId: chosen.id, at: Date.now(), coins: Math.max(0, Number(chosen.data.coins) || 0), profile: chosen.data, nested, books };
}

export function keepGuest(guest: GuestReader | null) {
  pending = guest;
  try {
    if (guest) sessionStorage.setItem(KEY, JSON.stringify(guest)); else sessionStorage.removeItem(KEY);
  } catch { /* Too large for a private window: this page still remembers it. */ }
}

/** The reader waiting to move into this account, if the parent has just signed in from a guest. */
export function waitingGuest(uid: string): GuestReader | null {
  if (!pending) {
    try { pending = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { pending = null; }
  }
  if (!pending || pending.from === uid || !(Date.now() - pending.at < FRESH_MS)) return null;
  return pending;
}

/** Small per-reader choices of this device (worn flame, seen gifts, the menu tour) follow the reader. */
function carryDeviceState(from: string, to: string) {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.endsWith("." + from) || key.includes("." + from + ".")) {
        const next = key.replace(from, to), value = localStorage.getItem(key);
        if (value !== null && localStorage.getItem(next) === null) localStorage.setItem(next, value);
      }
    }
  } catch { /* Private window. */ }
}

/** Books keep their place in every note about them: a new id replaces the old one everywhere. */
function withNewBookIds(guest: GuestReader): GuestReader {
  let text = JSON.stringify(guest);
  for (const book of guest.books) text = text.split(book.id).join(crypto.randomUUID());
  return JSON.parse(text) as GuestReader;
}

export type NewReader = { name: string; age: number; avatar: string; defaultLanguage: Language };

/** The guest becomes a child of this account: same coins, tales and bookmarks, with a name and an age. */
export async function adoptGuest(uid: string, guest: GuestReader, reader: NewReader): Promise<string> {
  const copy = withNewBookIds(guest);
  const target = doc(collection(db, "users", uid, "profiles"));
  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid), { updatedAt: serverTimestamp() }, { merge: true });
  batch.set(target, { ...copy.profile, ...reader, createdAt: Date.now() });
  for (const row of copy.nested) batch.set(doc(target, ...row.path.split("/")), row.data);
  for (const book of copy.books) batch.set(doc(db, "books", book.id), { ...book.data, ownerId: uid });
  await batch.commit();
  carryDeviceState(guest.profileId, target.id);
  keepGuest(null);
  return target.id;
}

/** The coins and the reading of a guest go to a child who is already in the account. */
export async function giveGuest(uid: string, guest: GuestReader, profileId: string): Promise<void> {
  const copy = withNewBookIds(guest);
  const target = doc(db, "users", uid, "profiles", profileId);
  const number = (key: string) => Math.max(0, Number(copy.profile[key]) || 0);
  const existing = (await getDoc(target)).data() as ChildProfile | undefined;
  const batch = writeBatch(db);
  batch.update(target, {
    coins: increment(guest.coins), totalWords: increment(number("totalWords")), totalMs: increment(number("totalMs")),
    booksCompleted: increment(number("booksCompleted")),
    bookCompletions: { ...(copy.profile.bookCompletions as Data | undefined), ...existing?.bookCompletions },
    pagesAwarded: { ...(copy.profile.pagesAwarded as Data | undefined), ...existing?.pagesAwarded },
    paidReadingWords: { ...(copy.profile.paidReadingWords as Data | undefined), ...existing?.paidReadingWords },
  });
  for (const row of copy.nested) if (row.path.startsWith("sessions/")) batch.set(doc(target, ...row.path.split("/")), row.data);
  for (const book of copy.books) batch.set(doc(db, "books", book.id), { ...book.data, ownerId: uid });
  await batch.commit();
  keepGuest(null);
}
