// Online games of the reading arena on the real store: two readers find each other, nobody waits for a closed page,
// a lost opponent leaves a result, nothing personal and nothing superfluous stays behind.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transform } from "esbuild";
import { openDatabase, createStore, RequestError } from "../server/store.mjs";
import * as match from "../src/arena/match.ts";
import * as stories from "../src/arena/passages.ts";

const compile = file => transform(readFileSync(new URL("../src/" + file + ".ts", import.meta.url), "utf8"), { loader: "ts", format: "cjs" }).then(result => result.code);
const storeCode = await compile("lib/bookserStore"), onlineCode = await compile("arena/online");
const first = { accuracy: 96, wpm: 84, retell: 33 }, second = { accuracy: 88, wpm: 72, retell: 67 };
const words = game => stories.passages[game.lang][game.story].text.split(/\s+/u).length;
const plain = value => JSON.parse(JSON.stringify(value));

function arena(t) {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const store = createStore(db);
  const docs = () => store.collection("observer", { path: "matches" }), hall = (lang = "ru") => store.document("observer", "matchQueue/online1_" + lang).data;
  const put = (path, data) => store.commit("observer", [], [{ kind: "set", path, data }]);
  function device(uid, skew = 0) {
    const state = { conflicts: 0, offline: false };
    const adapter = { LOCAL_DATA: true, LocalDataError: RequestError, async localRequest(route, request, signal) {
      assert.equal(route, "store");
      signal?.throwIfAborted();
      if (state.offline) throw new Error("offline");
      if (request.kind === "read") return store.document(uid, request.path);
      assert.equal(request.kind, "commit");
      try { store.commit(uid, request.reads, request.writes); } catch (error) { if (error.status === 409) state.conflicts++; throw error; }
    } };
    let poll;
    const window = { setTimeout: (fn, ms) => ms < 1000 ? setTimeout(fn, 0) : (poll = fn), clearTimeout: id => { if (poll === id) poll = undefined; } };
    class Clock extends Date { static now() { return Date.now() + skew; } }
    const load = (code, imports) => { const module = { exports: {} }; runInNewContext(code, { module, require: id => imports[id], window, document: { hidden: false }, Date: Clock, AbortController, crypto, btoa, atob, Math }); return module.exports; };
    const storage = load(storeCode, { "./localData": adapter, "./firebase": {}, "firebase/firestore": {} });
    const online = load(onlineCode, { "./match": match, "./passages": stories, "@/lib/bookserStore": storage });
    /** The other reader's document at the next look. */
    const look = game => new Promise(resolve => { const stop = online.watchOther(game, play => { setTimeout(() => stop(), 0); resolve(play && plain(play)); }, () => resolve("failed")); });
    return { ...online, look, state };
  }
  return { a: device("family-a"), b: device("family-b"), c: device("family-c"), device, docs, hall, put, uid: ["family-a", "family-b", "family-c"] };
}

test("online • two families find each other, follow each other and get the same result; nothing stays behind", async t => {
  const { a, b, docs, hall } = arena(t);
  const host = await a.seek("ru", -1, [], 60);
  assert.equal(host.seat, 0);
  assert.equal(await a.look(host), null, "the seat is empty");
  const guest = await b.seek("ru", -1, [], 60);
  assert.deepEqual([guest.seat, guest.room, guest.story], [1, host.room, host.story]);
  assert.equal(hall().open, null, "the seat is taken");
  assert.equal(docs().length, 2, "one document for each reader");
  assert.deepEqual(await a.look(host), { words: 0, parts: 0, score: null, alone: false });
  assert.equal(await a.hold(host), false, "the host learns that somebody came");
  await b.report(guest, { words: 7, parts: 0, score: null });
  assert.equal((await a.look(host)).words, 7);
  await a.report(host, { words: words(host), parts: 3, score: first });
  await b.report(guest, { words: words(guest), parts: 3, score: second });
  assert.deepEqual((await b.look(guest)).score, first);
  assert.deepEqual((await a.look(host)).score, second);
  // Written by the app, read by strangers: numbers and random ids, nothing else.
  const everything = JSON.stringify([docs(), hall()]);
  for (const secret of ["family-a", "family-b", "Мира", "котён"]) assert.ok(!everything.includes(secret));
  for (const { data } of docs()) assert.deepEqual(Object.keys(data).filter(key => key !== "at" && key !== "alone").sort(), ["parts", "score", "words"]);
  const [x, y] = await Promise.all([a.settle(host, first), b.settle(guest, second)]);
  await Promise.all([a.clearOther(host), b.clearOther(guest)]);
  assert.deepEqual(docs(), []);
  assert.deepEqual([x.empty, y.empty], [false, false]);
  assert.deepEqual(hall().past.map(p => p.id).sort(), [x.id, y.id].sort());
});

test("online • two taps at the same moment make one game, a third reader opens the next seat", async t => {
  const { a, b, c, docs } = arena(t);
  const [x, y] = await Promise.all([a.seek("kk", -1, [], 60), b.seek("kk", -1, [], 60)]);
  assert.equal(x.room, y.room);
  assert.deepEqual([x.seat, y.seat].sort(), [0, 1]);
  assert.ok(a.state.conflicts + b.state.conflicts > 0);
  const z = await c.seek("kk", -1, [], 60);
  assert.equal(z.seat, 0);
  assert.notEqual(z.room, x.room);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(docs().length, 3, "the guest's own empty seat is cleared away");
  assert.equal((await b.seek("en", -1, [], 60)).seat, 0, "languages do not mix: the stories must be the same");
});

test("online • nobody is sent to a closed page; a renewed seat stays warm; a guest who never came leaves it free", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { a, b, c, hall } = arena(t);
  const closed = await a.seek("ru", -1, [], 60);
  t.mock.timers.tick(a.seatMs + 1);
  const next = await b.seek("ru", -1, [], 60);
  assert.equal(next.seat, 0);
  assert.notEqual(next.room, closed.room);
  assert.equal(await a.hold(closed), false);
  for (let i = 0; i < 6; i++) { t.mock.timers.tick(b.beatMs); assert.equal(await b.hold(next), true); }
  const guest = await c.seek("ru", -1, [], 60);
  assert.deepEqual([guest.seat, guest.room], [1, next.room]);
  assert.equal(await b.hold(next), false);
  assert.equal(await b.hold(next, true), true, "offered again");
  assert.equal(hall().open.room, next.room);
  // Another reader's warm seat is never taken over.
  assert.equal(await b.release(next), true);
  const other = await a.seek("ru", -1, [], 60);
  assert.equal(await b.hold(next, true), false);
  assert.equal(hall().open.room, other.room);
});

test("online • devices whose clocks differ by ten minutes still meet", async t => {
  const { device } = arena(t);
  const slow = device("family-d", -600_000), fast = device("family-e", 600_000);
  const host = await slow.seek("en", -1, [], 60), guest = await fast.seek("en", -1, [], 60);
  assert.deepEqual([guest.seat, guest.room], [1, host.room]);
});

test("online • with nobody around the opponent is an equal among recent results, never one's own", async t => {
  const { a, b, hall } = arena(t);
  const game = { lang: "ru", room: "A".repeat(16), seat: 0, story: 2, past: null }, ids = [];
  for (const wpm of [30, 60, 90, 120]) ids.push((await b.settle(game, { ...first, wpm })).id);
  const mine = (await a.settle(game, { ...first, wpm: 61 })).id;
  const next = await a.seek("ru", -1, [mine], 61);
  assert.deepEqual([next.story, next.past.id, next.past.wpm], [2, ids[1], 60]);
  await a.leave(next);
  const repeat = await a.seek("ru", 2, [mine], 61);
  assert.notEqual(repeat.story, 2, "a story just read does not come again");
  assert.equal(repeat.past, null);
  for (let i = 0; i < 12; i++) await b.settle(game, first);
  assert.equal(hall().past.length, 6, "a few recent results per story");
});

test("online • leaving frees the seat, the other reader sees it and plays on", async t => {
  const { a, b, docs, hall } = arena(t);
  await a.leave(await a.seek("ru", -1, [], 60));
  assert.deepEqual([docs(), hall().open], [[], null]);
  const host = await a.seek("ru", -1, [], 60), guest = await b.seek("ru", -1, [], 60);
  await b.leave(guest);
  assert.equal(await a.look(host), null);
  await a.report(host, { words: words(host), parts: 3, score: first });
  assert.equal((await a.settle(host, first)).empty, false);
  await a.clearOwn(host);
  assert.deepEqual(docs(), []);
});

test("online • somebody who sits down in the last second still gets the result", async t => {
  const { a, b, docs } = arena(t);
  const host = await a.seek("ru", -1, [], 60);
  await a.report(host, { words: words(host), parts: 3, score: first });
  const guest = await b.seek("ru", -1, [], 60);
  assert.equal((await a.settle(host, first)).empty, false);
  await a.report(host, { words: words(host), parts: 3, score: first, alone: true });
  const seen = await b.look(guest);
  assert.deepEqual([seen.score, seen.alone], [first, true]);
  await b.report(guest, { words: words(guest), parts: 3, score: second });
  await b.settle(guest, second);
  await b.clearOther(guest);
  await b.clearOwn(guest);
  assert.deepEqual(docs(), []);
});

test("online • whatever stands in a shared document, only sound numbers are taken from it", async t => {
  const { a, put, hall } = arena(t);
  const good = { id: "B".repeat(16), story: 1, ...first };
  for (const bad of [null, 7, "x", { open: "x", past: "x" }, { open: { room: "<b>", story: 0, at: 1 }, past: [null, 3, { ...good, id: "<img src=x>" }, { ...good, story: 99 }, { ...good, wpm: 9999 }, { ...good, accuracy: "100" }, { ...good, retell: 50 }, { ...good, name: "Имя" }] }]) {
    const clean = plain(a.checkHall(bad, "ru"));
    assert.equal(clean.open, null);
    assert.ok(clean.past.every(p => JSON.stringify(Object.keys(p)) === '["id","story","accuracy","wpm","retell"]'));
  }
  put("matchQueue/online1_ru", { open: { room: "x", story: -1, at: "now" }, past: [{ nonsense: true }, good] });
  const game = await a.seek("ru", -1, [], 60);
  assert.deepEqual([game.seat, game.past.id], [0, good.id]);
  assert.deepEqual(plain(hall().past), [good]);
  for (const bad of [undefined, null, {}, { words: -1, parts: 0, score: null }, { words: 5, parts: 9, score: null }, { words: 500, parts: 0, score: null }, { words: 5, parts: 0, score: { accuracy: 100, wpm: 999, retell: 100 } }, { words: 5, parts: 0 }]) assert.equal(a.checkPlay(bad, game), null);
});

test("online • Bookser is a fair opponent, a known result runs its lane at its own pace", async t => {
  const { a } = arena(t);
  for (const pace of [10, 38, 62, 108, 400]) for (let i = 0; i < 40; i++) assert.ok(match.validScore(a.bookserScore(pace)));
  assert.deepEqual([6, 9, 11, 14].map(a.paceForAge), [38, 62, 88, 108]);
  const at = seconds => plain(a.replay({ accuracy: 90, wpm: 60, retell: 67 }, 20, seconds * 1000));
  assert.deepEqual([at(0).words, at(10).words, at(20).words, at(300).words], [0, 10, 20, 20]);
  assert.deepEqual([at(19).parts, at(30).parts, at(40).parts, at(48).parts], [0, 1, 2, 3]);
  assert.deepEqual([at(40).score, at(48).score], [null, { accuracy: 90, wpm: 60, retell: 67 }]);
});
