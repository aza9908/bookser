// The whole way through Bookser, as a family walks it: the front page, one button for the parent, the child, the code,
// the first phrase, a tale read aloud, coins at the end of every page, the walk through the menu, books, rewards, the parents' page.
// Then the ways that go wrong: a guest who wants to keep the coins, a forgotten code, a second child, signing out.
// Run after the local-data build: VITE_BOOKSER_LOCAL_DATA=1 VITE_TELEGRAM_BOT_ID=1 npx vite build && node test/clearPath.browser.mjs
// SHOTS=/dir keeps a picture of every step, SIZES=390x844,820x1180 picks the screens, ENGINE=webkit walks it in Safari's engine.
import assert from "node:assert/strict";
import { start, base } from "./fixtures/localApp.mjs";

const CODE = "2580";
const plain = text => text.replace(/[.,!?«»:;…—]/g, " ").replace(/\s+/g, " ").trim();
const only = process.env.ONLY?.split(",");
const sizes = (process.env.SIZES || "390x844").split(",").map(size => size.split("x").map(Number));
const app = await start({ engine: process.env.ENGINE ?? "chromium" });
let failed = 0;

async function family(size, telegramId, run, name) {
  if (only && !only.includes(name)) return;
  const [width, height] = size;
  const opened = await app.open({ width, height, touch: width < 1100, scale: 1, reducedMotion: "no-preference", signedOut: true, telegramId, dark: process.env.DARK === "1",
    prefs: { language: "ru", effects: true, spoken: false } });
  const { page, context, errors, speech } = opened;
  await page.addInitScript(() => { localStorage.setItem("bookser.shyrak.intro", "narrated-1"); });
  let step = 0;
  const h = {
    ...opened, page,
    shot: async label => { if (process.env.SHOTS) { await page.waitForTimeout(650); await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}-${String(++step).padStart(2, "0")}-${label}.png` }); } },
    see: (selector, text) => (text ? page.locator(selector, { hasText: text }) : page.locator(selector)).first().waitFor({ timeout: 15000 }),
    code: async (code = CODE, root = "") => { for (const digit of code) await page.locator(`${root} .wy-keys button`.trim(), { hasText: digit }).first().click(); },
    purse: async (where = ".sh-reader-hud") => Number((await page.locator(where + " [data-coin-target]").first().getAttribute("aria-label")).replace(/\D/g, "")),
    wallet: async () => Number((await page.locator(".wy-place-top .wy-coins").first().getAttribute("aria-label")).replace(/\D/g, "")),
    path: () => new URL(page.url()).pathname,
    signIn: async () => { await page.locator('[data-provider="telegram"]').click(); },
  };
  /** Reads the open tale to its last word with the mocked recogniser: every page pays on its last word, the finish follows by itself. */
  h.readTale = async () => {
    await page.locator(".karaoke-word").first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    const total = Number((await page.locator(".reader-page-caption").textContent()).match(/из (\d+)/)[1]);
    for (let i = 0; i < total; i++) {
      await page.waitForFunction(n => document.querySelector(".reader-page-caption")?.textContent.includes("стр. " + n + " "), i + 1, { timeout: 15000 });
      const purse = await h.purse();
      const last = i === total - 1, done = last ? page.locator(".wy-finish") : page.locator(".sh-edge-next[data-ready]");
      let ok = false;
      for (let k = 0; k < 12 && !ok; k++) {
        const rest = await page.locator(".sh-reader-page .karaoke-word:not(.word-verified)").allTextContents();
        speech.transcript = plain(rest.join(" "));
        // The mocked voice stamps its words at the start of the audio. After a short word that is the previous word's
        // sound, which never counts, so now and then one word could wait forever: pause and go on, as a child would.
        if (k && k % 4 === 0 && await page.locator(".reader-live").count()) { await page.locator(".sh-reader-mic .reader-go").click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(400); }
        if (!(await page.locator(".reader-live").count())) await page.locator(".sh-reader-mic .reader-go").click({ timeout: 2000 }).catch(() => {});
        ok = await done.waitFor({ state: "visible", timeout: 4000 }).then(() => true, () => false);
      }
      assert.ok(ok, `page ${i + 1} of ${total} was read to the end ` + JSON.stringify(await page.evaluate(() => ({
        page: document.querySelector(".reader-page-caption")?.textContent, live: !!document.querySelector(".reader-live"),
        left: document.querySelectorAll(".sh-reader-page .karaoke-word:not(.word-verified)").length, now: document.querySelector(".word-current")?.textContent,
        dock: document.querySelector(".sh-reader-mic")?.textContent, says: document.querySelector(".sh-reader-says, .reader-hint")?.textContent, sheet: document.querySelector("[role=dialog]")?.textContent?.slice(0, 120),
      }))) + ` windows ${speech.windows}`);
      if (last) continue;
      const paid = await h.purse();
      assert.ok(paid > purse, `page ${i + 1} pays on its last word: ${purse} → ${paid}`);
      if (i === 0) { await page.waitForTimeout(260); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}-page-coins.png` }); }
    }
  };
  /** The sum of the tale, then «Дальше» and the new card, if there is one. Returns the sum. */
  h.takeCoins = async () => {
    await page.waitForTimeout(2300);
    const shown = Number((await page.locator(".wy-sum").textContent()).replace(/\D/g, ""));
    await h.see(".wy-sum small", "За всю сказку"); assert.equal(await h.purse(".wy-finish"), shown, "a new child's wallet is the sum of the tale, nothing is counted twice");
    await h.shot("coins");
    await page.locator(".wy-finish .wy-big").click();
    const card = page.locator(".room-sheet .btn-primary");
    await Promise.race([card.first().waitFor({ timeout: 6000 }).catch(() => {}), page.waitForURL(url => !/\/read\//.test(url.pathname), { timeout: 6000 }).catch(() => {})]);
    if (await card.count()) { await h.shot("card"); await card.first().click(); }
    await page.waitForURL(url => !/\/read\//.test(url.pathname), { timeout: 15000 });
    return shown;
  };
  h.phrase = async () => {
    await page.locator(".wy-mic").waitFor(); await h.shot("phrase");
    for (const word of await page.locator("[data-word]").all()) await word.click();
    await page.locator(".wy-big").waitFor(); await h.shot("phrase-done");
    await page.locator(".wy-big").click();
    await page.waitForURL(/\/read\//, { timeout: 15000 });
  };
  try {
    await run(h);
    const real = errors.filter(e => !/ERR_|403|404|503|Failed to load|Refused to display|access control|WebSocket/.test(e)); // a test address, no live services
    assert.deepEqual(real, [], "no errors on the page");
    console.log(`✓ ${name} ${width}×${height}`);
  } catch (error) {
    failed++;
    console.log(`✗ ${name} ${width}×${height}: ${error.message.split("\n").slice(0, 5).join(" ")} at ${page.url()}`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}-FAILED.png` });
  } finally { await context.close(); }
}

for (const [i, size] of sizes.entries()) {
  // ── A parent and a child, from the front page to a real reward ────────────────────────────────────
  await family(size, 1001 + i, async h => {
    const { page, see, shot } = h;
    await page.goto(base + "/"); await see(".landing-cta"); await shot("front");
    await page.locator(".landing-cta").first().click();
    await see("#wy-sign-in"); await shot("sign-in");
    await h.signIn();
    await see("#wy-name"); assert.equal(await page.locator(".wy-back").count(), 1, "one «Назад» on the child step");
    await page.locator(".wy-gold").click(); await see(".wy-error", "Напишите имя");
    await page.locator("#wy-name").fill("Алия"); await shot("child");
    await page.locator(".wy-gold").click();
    await see(".wy-keys"); await page.locator(".wy-back").click(); await see("#wy-name");
    assert.equal(await page.locator("#wy-name").inputValue(), "Алия", "«Назад» keeps the name");
    await page.locator(".wy-gold").click(); await see(".wy-keys"); await h.code(); await shot("code");
    await see("#wy-hello", "Алия"); await shot("hello");
    await page.locator(".wy-big").click();
    await h.phrase();
    await h.readTale();
    const first = await h.takeCoins();
    assert.ok(first > 0, "the first tale pays");
    assert.equal(h.path(), "/home");
    // The walk through the menu: home → books → rewards → home, once.
    await see(".wy-tour", "Это твой дом"); await shot("tour-1");
    assert.equal(await h.wallet(), first, "the wallet holds exactly what the pages and the finish showed");
    await page.locator('.wy-menu [data-tab="books"]').click(); await see(".wy-tour", "Это все сказки"); await shot("tour-2");
    await page.locator('.wy-menu [data-tab="rewards"]').click(); await see(".wy-tour", "Это твои награды"); await shot("tour-3");
    await page.locator('.wy-menu [data-tab="home"]').click(); await see(".wy-read"); await page.waitForTimeout(500);
    assert.equal(await page.locator(".wy-tour").count(), 0, "the walk is shown once"); await shot("home");
    // Books: search, a tab, back.
    await page.locator('.wy-menu [data-tab="books"]').click(); await see(".wy-card[data-book-id]"); await shot("books");
    await page.locator(".wy-search input").fill("колоб"); await page.waitForTimeout(400);
    assert.equal(await page.locator(".wy-card[data-book-id]").count(), 1, "the search finds «Колобок»"); await shot("search");
    await page.locator(".wy-search input").fill("ывпаывп"); await see(".wy-empty", "Такой сказки пока нет");
    await page.locator(".wy-search button").click();
    await page.locator(".wy-tabs [role=tab]").nth(1).click(); await see(".wy-card[data-book-id]"); await shot("science");
    await page.locator(".wy-tabs [role=tab]").nth(2).click(); await see(".wy-add"); await shot("mine");
    await page.locator(".wy-place-top .wy-back").click(); await see(".wy-read");
    // A flame for the coins: one tap asks, the second pays once.
    await page.locator('.wy-menu [data-tab="rewards"]').click();
    if (first >= 120) {
      const buy = page.locator(".wy-ware .wy-gold").first();
      await buy.click(); await see(".wy-ware .wy-gold[data-sure]"); await shot("sure"); await page.locator(".wy-ware .wy-gold[data-sure]").click();
      await see(".wy-ware[data-on] .wy-state", "Надето"); await page.waitForTimeout(600);
      assert.equal(await h.wallet(), first - 120, "a flame costs its price once"); await shot("bought");
    }
    await page.locator(".wy-tabs [role=tab]").nth(1).click(); await see(".wy-friends"); await shot("heroes");
    await page.locator(".wy-tabs [role=tab]").nth(2).click(); await see(".wy-empty", "Родители пока не добавили награды"); await shot("family-empty");
    // The parents' page is behind the code.
    await page.locator(".wy-name").click(); await see("#wy-who"); await shot("who");
    await page.locator(".wy-quiet").nth(1).click(); await see(".wy-gate .wy-keys");
    await h.code("1111", ".wy-gate"); await see(".wy-gate .wy-error", "Неверный код"); await shot("gate-wrong");
    await h.code(CODE, ".wy-gate"); await see(".wy-parents .wy-week");
    assert.equal(await page.locator(".wy-gate").count(), 0, "a signed-in parent is asked only for the code"); await page.waitForTimeout(900); await shot("parents");
    await page.locator("[aria-controls=wy-fold-prizes]").click(); await page.locator(".wy-ready .wy-plain").first().click();
    await see(".wy-prices li", "Мороженое"); const less = page.locator('.wy-step button').first();
    const coins = first >= 120 ? first - 120 : first;
    for (let price = 400; price > Math.max(50, Math.min(coins, 50)); price -= 50) await less.click();
    assert.equal(await page.locator(".wy-step b").first().textContent(), "50"); await page.waitForTimeout(900); await shot("prices");
    // The child asks for it, the parent allows, and only then the coins go.
    await page.locator(".wy-back").click(); await see("#wy-who"); await page.locator(".wy-reader").first().click(); await see(".wy-read");
    const before = await h.wallet();
    await page.locator('.wy-menu [data-tab="rewards"]').click(); await see(".wy-tabs"); await page.locator(".wy-tabs [role=tab]").nth(2).click(); await see(".wy-ware", "Мороженое"); await shot("family");
    if (before >= 50) {
      await page.locator(".wy-ware .wy-gold").click(); await see(".wy-ware .wy-state", "Ждём ответ"); assert.equal(await h.wallet(), before, "asking costs nothing"); await shot("asked");
      await page.locator(".wy-name").click(); await see("#wy-who"); await page.locator(".wy-quiet").nth(1).click(); await see(".wy-gate"); await h.code(CODE, ".wy-gate");
      await see(".wy-ask", "Мороженое"); await shot("request"); await page.locator(".wy-ask .wy-gold").click(); await page.waitForFunction(() => !document.querySelector(".wy-ask"), null, { timeout: 8000 });
      await page.locator(".wy-back").click(); await see("#wy-who"); await page.locator(".wy-reader").first().click(); await see(".wy-read");
      assert.equal(await h.wallet(), before - 50, "the allowed reward takes its price once");
    }
  }, "parent");

  // ── A family that comes back: a second child, a new code, a forgotten code, signing out and in ────
  await family(size, 2001 + i, async h => {
    const { page, see, shot } = h;
    await page.goto(base + "/start"); await see("#wy-sign-in"); await h.signIn(); await see("#wy-name"); await page.locator("#wy-name").fill("Марат"); await page.locator(".wy-ages button", { hasText: "10" }).click(); await page.locator(".wy-gold").click();
    await see(".wy-keys"); await h.code(); await see("#wy-hello", "Марат");
    // The child closes the app here and comes back later.
    await page.goto(base + "/"); await see("#wy-who"); await page.locator(".wy-quiet").nth(1).click(); await see(".wy-gate"); await h.code(CODE, ".wy-gate"); await see(".wy-kids");
    await page.locator(".wy-kid-add").click(); await see("#wy-name"); await page.locator("#wy-name").fill("марат"); await page.locator(".wy-gold").click(); await see(".wy-error", "Такое имя уже есть"); await shot("same-name");
    await page.locator("#wy-name").fill("Дана"); await page.locator(".wy-gold").click(); await see('.wy-kids button[aria-pressed="true"]', "Дана"); await shot("second-child");
    await page.locator("[aria-controls=wy-fold-account]").click(); await page.locator(".wy-account .wy-plain").first().click(); await see("#wy-name"); assert.equal(await page.locator("#wy-name").inputValue(), "Дана");
    await page.locator(".wy-ages button", { hasText: "8" }).first().click(); await page.locator(".wy-gold").click(); await see(".wy-week small", "8 лет");
    if (await page.locator("[aria-controls=wy-fold-account]").getAttribute("aria-expanded") !== "true") await page.locator("[aria-controls=wy-fold-account]").click();
    await page.locator(".wy-account .wy-plain", { hasText: "Сменить код" }).click(); await see(".wy-keys"); await h.code("4321"); await see(".wy-kids"); await shot("new-code");
    // Forgotten: sign in once more and make a new one.
    await page.locator(".wy-back").click(); await see("#wy-who"); await page.locator(".wy-quiet").nth(1).click(); await see(".wy-gate"); await h.code(CODE, ".wy-gate"); await see(".wy-gate .wy-error");
    await page.locator(".wy-gate .wy-link", { hasText: "Забыли код?" }).click(); await see(".wy-gate .wy-gold"); await shot("forgot");
    await page.locator(".wy-gate .wy-gold").click(); await see(".wy-gate h1", "новый код"); await h.code("7777", ".wy-gate"); await see(".wy-kids"); await shot("after-forgot");
    // Out needs two taps; signing in again finds the same children.
    if (await page.locator("[aria-controls=wy-fold-account]").getAttribute("aria-expanded") !== "true") await page.locator("[aria-controls=wy-fold-account]").click();
    await page.locator(".wy-account .wy-plain", { hasText: "Выйти" }).click(); await page.locator(".wy-account .wy-gold", { hasText: "Точно выйти?" }).click(); await see("#wy-sign-in"); await shot("out");
    await h.signIn(); await see("#wy-who"); assert.equal(await page.locator(".wy-reader").count(), 2, "both children are there again");
    // The wrong code five times: a pause, not a door.
    await page.locator(".wy-quiet").nth(1).click(); await see(".wy-gate"); for (let k = 0; k < 5; k++) { await h.code("0000", ".wy-gate"); await page.waitForTimeout(350); }
    await see(".wy-gate", "Подождите"); await shot("locked"); await page.locator(".wy-gate .wy-back").click(); await see("#wy-who");
  }, "return");

  // ── A guest: straight to reading, then the parent keeps the coins with one button ─────────────────
  await family(size, 3001 + i, async h => {
    const { page, see, shot } = h;
    await page.goto(base + "/start"); await see("#wy-sign-in"); await page.locator(".wy-link").click();
    await h.phrase();
    await h.readTale();
    const first = await h.takeCoins();
    assert.equal(h.path(), "/save", "the offer to keep the coins comes once, after the first tale"); await see("#wy-sign-in", "Сохраним твои монеты?"); await shot("save");
    await page.locator(".wy-link").click(); await see(".wy-tour"); await page.locator(".wy-tour .wy-link").click(); assert.equal(await h.wallet(), first);
    // Later, from the parents' door.
    await page.locator(".wy-name").click(); await see("#wy-who"); await page.locator(".wy-quiet").nth(1).click(); await see("#wy-sign-in", "Сначала войдите"); await shot("parents-first");
    await h.signIn(); await see("#wy-name"); await page.locator("#wy-name").fill("Тимур"); await page.locator(".wy-gold").click(); await see(".wy-keys"); await h.code();
    await see(".wy-read"); assert.equal(await h.wallet(), first, "every coin of the guest came along"); await shot("kept");
    await page.locator('.wy-menu [data-tab="books"]').click(); await see(".wy-card[data-done]"); await shot("kept-books");
  }, "guest");

  // ── A guest whose parent already has a family with children ───────────────────────────────────────
  await family(size, 2001 + i, async h => {
    const { page, see, shot } = h;
    await page.goto(base + "/start"); await see("#wy-sign-in"); await page.locator(".wy-link").click();
    await h.phrase(); await h.readTale(); const first = await h.takeCoins();
    await see("#wy-sign-in", "Сохраним твои монеты?"); await h.signIn();
    await see("#wy-owner"); await shot("whose"); assert.equal(await page.locator(".wy-reader").count(), 2);
    await page.locator(".wy-reader", { hasText: "Дана" }).click(); await see("#wy-who"); await page.locator(".wy-reader", { hasText: "Дана" }).click();
    await page.waitForURL(url => /home|hello/.test(url.pathname)); if (h.path() === "/hello") { await page.goto(page.url().replace("/hello", "/home")); }
    await see(".wy-read"); assert.equal(await h.wallet(), first, "the coins went to the chosen child"); await shot("whose-done");
  }, "whose");
}
await Promise.race([app.stop().catch(() => {}), new Promise(done => setTimeout(done, 5000))]);
if (failed) { console.log(`${failed} paths failed`); process.exit(1); }
console.log("The whole path works.");
