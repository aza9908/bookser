// A PDF as a book: lines and paragraphs from coordinates, what is not the story left out, long books in parts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pdfText } from "../src/lib/pdfText.ts";
import { bookParts, countWords, joinScans, MAX_PAGES, prepareTale } from "../src/lib/talePrep.ts";

const view = [1, 0, 0, -1, 0, 600];
/** Lines as pdf.js gives them: [text, x, y from the top, size]. A letter is half its size wide. */
const page = (...lines) => ({ view, runs: lines.map(([str, x = 40, y, size = 12]) => ({ str, transform: [size, 0, 0, size, x, 600 - y], width: str.length * size * .5, hasEOL: true })) });
const read = (...pages) => pdfText(pages).text.split("\n\n");

test("PDF: a new speaker, an indent and a gap begin a paragraph, a wrapped line does not", () => {
  assert.deepEqual(read(page(
    ["Идёт дорогой зайчик да плачет. Ему навстречу", 58, 80], ["большая добрая собака и спрашивает зайчика:", 40, 96], ["— О чём, зайчик, плачешь?", 58, 112],
    ["— Как же мне не плакать? Выгнала меня лиса, —", 58, 128], ["ответил зайчик и показал на свой лубяной дом.", 40, 144], ["Подошли они к избушке. Собака громко залаяла.", 58, 160],
  )), ["Идёт дорогой зайчик да плачет. Ему навстречу большая добрая собака и спрашивает зайчика:", "— О чём, зайчик, плачешь?",
    "— Как же мне не плакать? Выгнала меня лиса, — ответил зайчик и показал на свой лубяной дом.", "Подошли они к избушке. Собака громко залаяла."]);
  assert.deepEqual(read(page(["Жил-был кот. Он очень любил свежее молоко и", 40, 80], ["тёплую печку.", 40, 96], ["Однажды кот пошёл гулять в далёкий лес и там", 40, 124], ["встретил лису.", 40, 140])),
    ["Жил-был кот. Он очень любил свежее молоко и тёплую печку.", "Однажды кот пошёл гулять в далёкий лес и там встретил лису."]);
});

test("PDF: page numbers, running heads, site stamps and a browser's own lines are not the story", () => {
  const body = i => [["Страница рассказа номер " + ["один", "два", "три", "четыре"][i] + ". Она заканчивается точкой.", 40, 80 + i]];
  const pages = [0, 1, 2, 3].map(i => page(["Дед Мороз и лето", 120, 30, 9], ...body(i), ["www.skazki.kz", 200, 560, 8], [String(i + 5), 200, 580, 9]));
  assert.deepEqual(read(...pages), ["один", "два", "три", "четыре"].map(n => `Страница рассказа номер ${n}. Она заканчивается точкой.`));
  assert.deepEqual(read(page(["28.12.2026, 23:40 Теремок", 40, 20, 8], ["Стоит в поле теремок.", 40, 80], ["https://skazki.kz/teremok 1/2", 40, 580, 8])), ["Стоит в поле теремок."]);
  // Refrains of a tale stay, wherever they stand.
  assert.deepEqual(read(...[0, 1, 2].map(() => page(["— Кто в тереме живёт?", 40, 80]))), Array(3).fill("— Кто в тереме живёт?"));
});

test("PDF: a sentence and a word cut by the turn of a page or a column are whole again", () => {
  const long = "Жили-были старик со старухой у самого синего моря,", rest = "и ловил старик рыбу неводом, а старуха пряла свою пряжу.";
  assert.deepEqual(read(page([long, 40, 80]), page(["и ловил старик рыбу неводом, а старуха пря-", 40, 80], ["ла свою пряжу.", 40, 96])), [`${long} ${rest}`]);
  const columns = page(["Однажды весной маленький ёжик вышел из", 40, 80], ["домика и увидел на тропинке большое", 40, 96], ["красное яблоко. Он", 360, 80], ["обрадовался и покатил его домой.", 360, 96]);
  assert.deepEqual(read(columns), ["Однажды весной маленький ёжик вышел из домика и увидел на тропинке большое красное яблоко. Он обрадовался и покатил его домой."]);
});

test("PDF: hyphens of the language stay, hyphens of the printer go", () => {
  const joined = (a, b, more = "") => read(page([a, 40, 80], [b + more, 40, 96]))[0];
  assert.equal(joined("Зайчик никогда не плакал при-", "шёл домой."), "Зайчик никогда не плакал пришёл домой.");
  assert.equal(joined("Постучался в тёмное окошко кто-", "то большой."), "Постучался в тёмное окошко кто-то большой.");
  assert.equal(joined("Высоко над лесом сияло солнце из-", "за тучи."), "Высоко над лесом сияло солнце из-за тучи.");
  assert.equal(joined("Долго ли, коротко ли, а жили-", "были дед да баба. ", "Хорошо жили. Весёлые были."), "Долго ли, коротко ли, а жили-были дед да баба. Хорошо жили. Весёлые были.");
});

test("PDF: verse keeps its lines, a heading and a big first letter stand where they belong", () => {
  assert.deepEqual(read(page(["У лукоморья", 40, 50, 20], ["У лукоморья дуб зелёный;", 40, 80], ["Златая цепь на дубе том:", 40, 96], ["И днём и ночью кот учёный", 40, 112], ["Всё ходит по цепи кругом.", 40, 128])),
    ["У лукоморья", "У лукоморья дуб зелёный;", "Златая цепь на дубе том:", "И днём и ночью кот учёный", "Всё ходит по цепи кругом."]);
  assert.deepEqual(read(page(["Ж", 40, 100, 40], ["или-были в лесу лиса и старый мудрый", 62, 76], ["журавль. Подружились они.", 62, 92])), ["Жили-были в лесу лиса и старый мудрый журавль. Подружились они."]);
});

test("PDF: letters named by Western codes are read as Cyrillic, European accents are left alone", () => {
  const broken = [..."Жили-были лиса да заяц. Ёжик ушёл."].map(ch => ch === "Ё" ? "¨" : ch === "ё" ? "¸" : /[А-я]/.test(ch) ? String.fromCharCode(ch.charCodeAt(0) - 0x410 + 0xc0) : ch).join("");
  assert.deepEqual(read(page([broken, 40, 80])), ["Жили-были лиса да заяц. Ёжик ушёл."]);
  assert.deepEqual(read(page(["Émile went to the café with his fiancée and ate crème brûlée.", 40, 80])), ["Émile went to the café with his fiancée and ate crème brûlée."]);
});

test("PDF: a turned page reads right, a stamp along its margin does not", () => {
  const turned = [0, 1, 1, 0, 0, 0]; // /Rotate 90: the page's x runs down the screen
  const run = (str, x, y) => ({ str, transform: [0, 12, -12, 0, y, x], width: str.length * 6, hasEOL: true });
  assert.deepEqual(pdfText([{ view: turned, runs: [run("Стоит в поле теремок. Бежит", 40, 80), run("мимо мышка-норушка.", 40, 96)] }]).text, "Стоит в поле теремок. Бежит мимо мышка-норушка.");
  assert.deepEqual(pdfText([{ view, runs: [...page(["Бежит мимо мышка.", 40, 80]).runs, { str: "Скачано с сайта", transform: [0, 12, -12, 0, 10, 300], width: 90, hasEOL: true }] }]).text, "Бежит мимо мышка.");
});

test("a long book is cut into even parts between paragraphs; every part fits a Bookser book", () => {
  const sentence = "Весёлый ветер гулял по степи и качал высокую траву."; // 9 words
  const paragraph = i => `Рассказ номер ${i}. ` + Array(6).fill(sentence).join(" ");
  const text = Array.from({ length: 230 }, (_, i) => paragraph(i)).join("\n\n"), parts = bookParts(text, 5000);
  assert.ok(parts.length >= 3);
  assert.equal(parts.join("\n\n"), text, "nothing is lost or repeated");
  const sizes = parts.map(countWords);
  assert.ok(Math.max(...sizes) <= 5000 && Math.min(...sizes) > Math.max(...sizes) * .5, sizes.join());
  for (const part of parts) assert.ok(prepareTale(part).pages.length <= MAX_PAGES);
  assert.deepEqual(bookParts(paragraph(1), 5000), [paragraph(1)]);
  const endless = Array(1300).fill(sentence).join(" ");
  for (const part of bookParts(endless, 5000)) assert.ok(countWords(part) <= 5000 && /\.$/.test(part), "one endless paragraph is cut between sentences");
});

test("photographed pages join as a book: a cut sentence, a cut word, the numbers at the foot", () => {
  assert.equal(joinScans(["Жил-был дед.\n\nОн пошёл в лес и\n12", "13\nнашёл там рукавичку.", "Прибежала мыш-", "ка."]), "Жил-был дед.\n\nОн пошёл в лес и нашёл там рукавичку.\n\nПрибежала мышка.");
  assert.equal(joinScans(["Конец первой.", " ", "вот и вторая."]), "Конец первой.\n\nвот и вторая.");
  // The iPhone gives printed lines only: the heading, the paragraphs and the speakers stay apart, over a page turn too.
  const printed = ["ЗАЮШКИНА ИЗБУШКА\nЖили-были лиса да заяц. У лисы была избушка\nледяная, а у зайца лубяная. Пришла весна-красна,\nу лисы избушка растаяла, а у зайца стоит\nпо-старому.\nВот лиса и попросилась у него переночевать, да\nего из избушки и выгнала. Идёт дорогой\n1",
    "зайчик, плачет. Ему навстречу собака.\n— Тяф, тяф, тяф! Что, зайчик, плачешь?\n— Как мне не плакать? Была у меня избушка\nлубяная, а у лисы ледяная.\n2"];
  assert.deepEqual(prepareTale(joinScans(printed), { language: "ru" }).text.split("\n\n"), ["ЗАЮШКИНА ИЗБУШКА",
    "Жили-были лиса да заяц. У лисы была избушка ледяная, а у зайца лубяная. Пришла весна-красна, у лисы избушка растаяла, а у зайца стоит по-старому.",
    "Вот лиса и попросилась у него переночевать, да его из избушки и выгнала. Идёт дорогой зайчик, плачет. Ему навстречу собака.",
    "— Тяф, тяф, тяф! Что, зайчик, плачешь?", "— Как мне не плакать? Была у меня избушка лубяная, а у лисы ледяная."]);
});
