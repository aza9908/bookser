/**
 * Online games in the reading arena: an opponent is found by itself, both read the same story.
 *
 * Nobody can be recognised or spoken to. A hall document per language holds one open seat and a few recent
 * results; a game holds one tiny document per reader. All of it is numbers and random ids: no name, age,
 * family, voice or word of a retelling, and whatever another client writes is checked before use.
 * Each reader writes only their own document, so a slow phone never blocks the other one, and a lost
 * opponent never stops the game: a recent result of another reader, or Bookser himself, takes the seat.
 */
import { db, deleteDoc, doc, getDoc, onSnapshot, runTransaction, serverTimestamp, setDoc } from "@/lib/bookserStore";
import type { Language } from "@/lib/types";
import { chooseStory, validScore, type Seat } from "./match";
import { passages, type RoundScore } from "./passages";

/** A result another reader left in the hall: there is always somebody to play against. */
export interface Past extends RoundScore { id: string; story: number }
/** How far a reader has come: words of the story, phrases of the retelling, the result at the end. `alone`: they are not waiting for the other result. */
export interface Play { words: number; parts: number; score: RoundScore | null; alone?: boolean }
export interface Game { lang: Language; room: string; seat: Seat; story: number; past: Past | null }
interface Hall { open: { room: string; story: number; at: number } | null; past: Past[] }

/** The open seat is renewed every `beatMs`; one nobody has renewed for `seatMs` belongs to a closed page. */
export const beatMs = 5_000, seatMs = 16_000;
/** Recent results kept per story. */
const KEPT = 6;

const id = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replace(/\+/g, "-").replace(/\//g, "_");
const isId = (value: unknown): value is string => typeof value === "string" && /^[\w-]{16}$/.test(value);
const upTo = (value: unknown, max: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;
const time = (value: unknown) => typeof value === "number" ? value : (value as { toMillis?: () => number } | null)?.toMillis?.() ?? NaN;
const hallRef = (lang: Language) => doc(db, "matchQueue", "online1_" + lang);
const seatRef = (room: string, seat: Seat) => doc(db, "matches", `online1_${room}_${seat}`);

/** Anything may stand in a shared document: only sound numbers for a story we have are taken from it. */
export function checkHall(data: unknown, lang: Language): Hall {
  const { open, past } = (data ?? {}) as { open?: Hall["open"]; past?: Past[] };
  const story = (n: unknown): n is number => upTo(n, passages[lang].length - 1);
  return {
    open: open && isId(open.room) && story(open.story) && Number.isFinite(time(open.at)) ? { room: open.room, story: open.story, at: time(open.at) } : null,
    past: (Array.isArray(past) ? past : []).filter(p => p && isId(p.id) && story(p.story) && validScore(p))
      .map(({ id, story, accuracy, wpm, retell }) => ({ id, story, accuracy, wpm, retell })).slice(-KEPT * passages[lang].length),
  };
}
export function checkPlay(data: unknown, game: Pick<Game, "lang" | "story">): Play | null {
  const play = data as Play | undefined, words = passages[game.lang][game.story].text.split(/\s+/u).length;
  if (!play || !upTo(play.words, words) || !upTo(play.parts, 3) || (play.score !== null && !validScore(play.score))) return null;
  return { words: play.words, parts: play.parts, score: play.score && { accuracy: play.score.accuracy, wpm: play.score.wpm, retell: play.score.retell }, alone: play.alone === true };
}

/** Clocks of two phones differ by minutes. The store's own clock tells whether a seat is still warm. */
let drift: number | null = null;
const now = () => Date.now() + (drift ?? 0);
const warm = (open: Hall["open"]): open is NonNullable<Hall["open"]> => !!open && Math.abs(now() - open.at) < seatMs;

export const report = (game: Pick<Game, "room" | "seat">, play: Play) => setDoc(seatRef(game.room, game.seat), { ...play, at: serverTimestamp() });

/**
 * Takes the open seat, or opens one. `mine` are results left from this device, so a child never plays against
 * themselves; `pace` picks an equal among the recent results, `previous` keeps the story from repeating.
 */
export async function seek(lang: Language, previous: number, mine: readonly string[], pace: number): Promise<Game> {
  const own = { room: id(), seat: 0 as Seat }, idle: Play = { words: 0, parts: 0, score: null };
  const asked = Date.now();
  await report(own, idle);
  const answered = Date.now();
  if (drift === null) {
    const at = time((await getDoc(seatRef(own.room, 0))).get("at"));
    if (Number.isFinite(at)) drift = at - (asked + answered) / 2;
  }
  const game = await runTransaction(db, async (tx): Promise<Game> => {
    const hall = checkHall((await tx.get(hallRef(lang))).data(), lang);
    const others = hall.past.filter(p => !mine.includes(p.id));
    const equal = (story: number) => others.filter(p => p.story === story).sort((a, b) => Math.abs(a.wpm - pace) - Math.abs(b.wpm - pace))[0] ?? null;
    if (warm(hall.open)) {
      const { room, story } = hall.open;
      tx.set(hallRef(lang), { ...hall, open: null });
      return { lang, room, seat: 1, story, past: equal(story) };
    }
    // A story somebody has read already, if there is one besides the last.
    const read = [...new Set(others.map(p => p.story))].filter(story => story !== previous);
    const story = read.length ? read[Math.floor(Math.random() * read.length)] : chooseStory(lang, previous);
    tx.set(hallRef(lang), { ...hall, open: { room: own.room, story, at: serverTimestamp() } });
    return { lang, ...own, story, past: equal(story) };
  }).catch(error => { void deleteDoc(seatRef(own.room, 0)).catch(() => {}); throw error; });
  if (game.seat === 1) {
    void deleteDoc(seatRef(own.room, 0)).catch(() => {});
    await report(game, idle);
  }
  return game;
}

/** Keeps the open seat warm. False: somebody has taken it. `again` offers it once more if the guest never came. */
export function hold(game: Game, again = false): Promise<boolean> {
  return runTransaction(db, async tx => {
    const hall = checkHall((await tx.get(hallRef(game.lang))).data(), game.lang);
    if (hall.open?.room !== game.room && (!again || warm(hall.open))) return false;
    tx.set(hallRef(game.lang), { ...hall, open: { room: game.room, story: game.story, at: serverTimestamp() } });
    return true;
  });
}
/** Closes the open seat. False: somebody has just taken it. */
export function release(game: Game): Promise<boolean> {
  return runTransaction(db, async tx => {
    const hall = checkHall((await tx.get(hallRef(game.lang))).data(), game.lang);
    if (hall.open?.room !== game.room) return false;
    tx.set(hallRef(game.lang), { ...hall, open: null });
    return true;
  });
}

/** The other reader's progress, or null while the seat is empty or after they left. */
export function watchOther(game: Game, update: (play: Play | null) => void, failed: () => void) {
  return onSnapshot(seatRef(game.room, game.seat ? 0 : 1), snapshot => update(checkPlay(snapshot.data(), game)), failed);
}
/** The one who has read a result clears it away: nobody needs it any more. */
export const clearOther = (game: Game) => deleteDoc(seatRef(game.room, game.seat ? 0 : 1));

/** Leaves this result in the hall for the next reader and closes the seat. `empty`: nobody has ever sat down on it. */
export async function settle(game: Game, { accuracy, wpm, retell }: RoundScore): Promise<{ id: string; empty: boolean }> {
  const mine: Past = { id: id(), story: game.story, accuracy, wpm, retell };
  const empty = await runTransaction(db, async tx => {
    const hall = checkHall((await tx.get(hallRef(game.lang))).data(), game.lang), own = hall.open?.room === game.room;
    const same = hall.past.filter(p => p.story === mine.story).slice(1 - KEPT);
    tx.set(hallRef(game.lang), { open: own ? null : hall.open, past: [...hall.past.filter(p => p.story !== mine.story), ...same, mine] });
    return own;
  });
  return { id: mine.id, empty };
}
export const clearOwn = (game: Game) => deleteDoc(seatRef(game.room, game.seat));
export async function leave(game: Game) {
  if (game.seat === 0) await release(game).catch(() => {});
  await clearOwn(game);
}

/** Bookser reads about as fast as the child, sometimes better, sometimes worse. */
export function bookserScore(pace: number): RoundScore {
  return { accuracy: 86 + Math.floor(Math.random() * 11), wpm: Math.max(18, Math.min(180, Math.round(pace * (.82 + Math.random() * .3)))), retell: [33, 67, 67, 100][Math.floor(Math.random() * 4)] };
}
/** Words a minute at this age, until the child's own pace is known. */
export const paceForAge = (age: number) => age <= 7 ? 38 : age <= 9 ? 62 : age <= 11 ? 88 : 108;
/** Where a result that is already known would be by now: a steady reading, then the retelling. */
export function replay(score: RoundScore, words: number, elapsedMs: number): Play {
  const read = Math.min(words, Math.floor(score.wpm * elapsedMs / 60_000)), told = elapsedMs - words / Math.max(1, score.wpm) * 60_000;
  const parts = Math.max(0, Math.min(3, Math.floor(told / 9_000)));
  return { words: read, parts, score: parts === 3 ? score : null };
}
