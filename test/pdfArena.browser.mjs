// A book from a PDF (text, then a scan) and one online game of the reading arena on two devices.
// Run after the local-data build: node test/pdfArena.browser.mjs [chromium|webkit]. The scan needs Tesseract (rus) or BOOKSER_TESSERACT_BIN.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { start, base } from "./fixtures/localApp.mjs";

const engine = process.argv[2] ?? "chromium", scan = process.env.SCAN !== "0";
const plain = text => text.replace(/[.,!?«»:;…—]/g, " ").replace(/\s+/g, " ").trim();
const app = await start({ engine, withOlderReader: true });
const devices = [];
async function device(profile, width, height) {
  const d = await app.open({ width, height, touch: width < 1100, scale: 1, reducedMotion: "no-preference", prefs: { language: "ru", effects: false, spoken: false } });
  await d.page.addInitScript(id => {
    localStorage.setItem("bookser.path.tour." + id, "1"); localStorage.setItem("bookser.shyrak.intro", "narrated-1");
  }, profile);
  let n = 0; const headers = { "Access-Control-Allow-Origin": base, "Access-Control-Allow-Headers": "authorization,content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Credentials": "true" };
  await d.context.route("https://bookser.airl.kz/api/speech/transcribe", route => route.request().method() === "OPTIONS" ? route.fulfill({ status: 204, headers }) : route.fulfill({ json: { transcript: "Мира нашла котёнка, фраза " + ++n }, headers }));
  d.page.setDefaultTimeout(25000); devices.push(d);
  return d;
}
const code = async page => { await page.locator(".wy-keys").last().waitFor(); for (const digit of "2580") await page.locator(".wy-keys").last().locator("button", { hasText: digit }).first().click(); await page.waitForTimeout(700); const later = page.locator(".wy-gate .wy-link").last(); if (await page.locator(".wy-gate").count() && await later.count()) await later.click(); };

async function pdf() {
  const { page, context, errors } = await device("kid", 390, 844);
  await page.goto(base + "/library?profile=kid"); await page.locator(".wy-tabs [role=tab]").nth(2).click();
  const add = async (file, name) => {
    await page.locator(".add-file").click(); await code(page); await page.locator(".tale-file input").setInputFiles({ name, mimeType: "application/pdf", buffer: await readFile(new URL("./fixtures/pdf/" + file, import.meta.url)) });
    await page.locator("#tale-text, .tale-ask, .tale-note[data-tone=bad]").first().waitFor({ timeout: 60000 });
    if (await page.locator(".tale-ask").count()) {
      await page.getByRole("button", { name: "Разрешаю, распознать текст" }).click();
      await page.waitForFunction(() => document.querySelector(".tale-photo-list li[data-state=done]") && !document.querySelector(".tale-photo-list li:is([data-state=reading],[data-state=waiting])"), null, { timeout: 90000 });
      await page.locator(".tale-photos .tale-actions .btn-primary").click();
    }
    await page.locator("#tale-text").waitFor(); const text = await page.locator("#tale-text").inputValue(), title = await page.locator("#tale-title").inputValue();
    await page.locator(".tale-rights").click(); await page.getByRole("button", { name: "Дальше: страницы" }).click(); await page.locator(".tale-page").first().waitFor();
    await page.getByRole("button", { name: "Дальше: обложка" }).click(); await page.locator(".tale-cover-stage").waitFor(); await page.getByRole("button", { name: "Добавить в библиотеку" }).click(); await page.waitForTimeout(900);
    if (await page.locator(".wy-keys").count()) { await code(page); await page.waitForTimeout(900); }
    await page.keyboard.press("Escape"); await page.locator(".wy-card strong", { hasText: title }).first().waitFor();
    return { text, title };
  };
  const book = await add("text.pdf", "Заюшкина избушка.pdf");
  assert.equal(book.title, "Заюшкина избушка"); assert.match(book.text, /Жили-были|лис/); assert.ok(book.text.split("\n\n").length > 5, "paragraphs");
  if (scan) { const pages = await add("scan.pdf", "Старый скан.pdf"); assert.equal(pages.title, "Старый скан"); assert.match(pages.text, /зай|лис|изб/i); }
  assert.deepEqual(errors.filter(e => !/ERR_|40[34]|503|Failed to load resource|WebSocket|access control/i.test(e)), []); await context.close(); devices.pop();
}

async function game() {
  const [a, b] = [await device("kid", 390, 844), await device("ten", 820, 1180)];
  await b.post("store", { kind: "commit", reads: [], writes: [{ kind: "update", path: "users/ux-fixture/profiles/ten", data: { arenaOnline: true } }] });
  const enter = async (d, profile, asks) => { await d.page.goto(base + "/arena?profile=" + profile); await d.page.locator(".ra-options button").first().click(); if (asks) { await d.page.locator(".ra-card .ra-primary").click(); await code(d.page); } await d.page.locator(".ar-round h2").waitFor(); };
  await enter(a, "kid", true); await enter(b, "ten", false);
  for (const d of [a, b]) await d.page.locator(".ra-race > p[data-found]").waitFor();
  const story = d => d.page.locator(".ar-round h2").first().innerText(); assert.equal(await story(a), await story(b), "one story on both");
  const play = async d => { const p = d.page, main = p.locator(".ar-round-main");
    for (let k = 0; k < 16 && !await p.locator(".ar-round-prompt").count(); k++) {
      d.speech.transcript = plain((await p.locator(".karaoke-word:not(.word-verified)").allTextContents()).join(" "));
      if (k && k % 3 === 0 && await main.locator("svg.lucide-pause").count()) { await main.click().catch(() => {}); await p.waitForTimeout(400); }
      if (await main.locator("svg.lucide-mic").count() && !await p.locator(".ar-round-prompt").count()) await main.click().catch(() => {});
      await p.locator(".ar-round-prompt").waitFor({ timeout: 4000 }).catch(() => {});
    }
    d.speech.transcript = ""; await p.locator(".ar-round-prompt").waitFor();
    for (let i = 1; i <= 3; i++) { await main.click(); await main.locator("svg.lucide-square").waitFor(); await p.waitForTimeout(1500); await main.click(); await p.waitForFunction(n => document.querySelector(".ar-round-step span")?.textContent.startsWith(String(n)), i); }
    await main.click(); };
  await Promise.all([play(a), play(b)]);
  const numbers = async d => { await d.page.locator(".ra-results").waitFor({ timeout: 40000 }); return (await d.page.locator(".ra-results td").allInnerTexts()).map(t => t.replace(/\s+/g, " ").trim()).filter(t => /\d/.test(t)); };
  const [left, right] = [await numbers(a), await numbers(b)]; assert.ok(left.length >= 6, "three rows for two readers"); assert.deepEqual(left, right, "the same numbers on both");
  await a.page.waitForTimeout(3500); const rooms = await (await a.post("store", { kind: "query", query: { path: "matches" } })).json(); assert.equal(rooms.length, 0, "nothing is left behind");
  for (const d of [a, b]) assert.deepEqual(d.errors.filter(e => !/ERR_|40[349]|503|Failed to load resource|WebSocket|access control/i.test(e)), []);
}

try { await pdf(); console.log(engine, "PDF: a text file" + (scan ? " and a scan" : "") + " became books on the shelf"); await game(); console.log(engine, "arena: two devices played one online game"); }
catch (error) { for (const [i, d] of devices.entries()) { console.log("device", i, d.page.url(), (await d.page.locator("body").innerText().catch(() => "-")).replace(/\s+/g, " ").slice(0, 500), d.errors.slice(-6)); if (process.env.SHOTS) await d.page.screenshot({ path: `${process.env.SHOTS}/${engine}-${i}.png` }).catch(() => {}); } throw error; }
finally { await Promise.race([app.stop().catch(() => {}), new Promise(done => setTimeout(done, 5000))]); }
process.exit(0);
