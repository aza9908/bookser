/**
 * pdfText.ts: pieces of text on PDF pages → paragraphs a child can read aloud.
 *
 * A PDF keeps letters at coordinates, not sentences. Positions give lines; lines give paragraphs
 * (a new speaker, an indent, a gap, a line that ends early), verse keeps its lines, page numbers,
 * running heads and site stamps go. A sentence cut by the turn of a page is joined again.
 * Pure (no pdf.js, no DOM), covered by test/pdfText.test.mjs.
 */
import { isPageNumber } from "./talePrep";

/** One run of text as pdf.js hands it over (TextItem). */
export interface PdfRun { str: string; transform: number[]; width: number; hasEOL?: boolean }
interface Line { text: string; x: number; right: number; y: number; size: number }
/** `full`: the last line reached the right edge, so an unfinished sentence goes on overleaf. */
interface Paragraph { text: string; full: boolean; size: number }

const UPPER = /^[«"„“(\[]*\p{Lu}/u;
const SPEECH = /^(?:--|[-–—])\s*[«"„“]?[\p{Lu}…]/u;
/** The end of a sentence, its closing quote or bracket included. */
const STOP = /[.!?…]["»“”')\]]*$/u;
/** The usual step between lines. A quarter from below: talk in short lines has more gaps than steps. */
const usual = (values: number[]) => values.length ? [...values].sort((a, b) => a - b)[values.length >> 2] : 0;
const alike = (a: number, b: number) => Math.max(a, b) <= 1.18 * Math.min(a, b);
const plain = (text: string) => text.replace(/\d+/gu, "").replace(/\s+/gu, " ").trim().toLowerCase();

// ───────────────────────── Letters ─────────────────────────

/** Old Russian PDFs name their letters by Western codes: «Æèëè-áûëè» on paper is «Жили-были». */
function lettersFor(sample: string): (text: string) => string {
  const count = (pattern: RegExp) => sample.match(pattern)?.length ?? 0;
  if (count(/[À-ÿ]/gu) < 12 || count(/[À-ÿ]/gu) < 4 * count(/[A-Za-zЀ-ӿ]/gu)) return text => text;
  return text => text.replace(/[À-ÿ¨¸¹]/gu, ch => ch === "¨" ? "Ё" : ch === "¸" ? "ё" : ch === "¹" ? "№"
    : String.fromCharCode(ch.charCodeAt(0) - 0xc0 + 0x410));
}

// ───────────────────────── Lines ─────────────────────────

/** Lines of one page, top to bottom. `view` is the page's viewport matrix, so turned pages read right. */
function linesOf(runs: PdfRun[], view: number[], letters: (text: string) => string): Line[] {
  const placed = runs.map(run => {
    const [a, b, c, d, e, f] = run.transform, [A, B, C, D, E, F] = view;
    return { text: letters(run.str), end: run.hasEOL, width: run.width, x: A * e + C * f + E, y: B * e + D * f + F,
      size: Math.hypot(A * c + C * d, B * c + D * d), upright: Math.abs(A * a + C * b) >= Math.abs(B * a + D * b) };
  });
  // A stamp along the margin is not the story, unless the whole page is written that way.
  const level = placed.some(run => run.upright && run.text.trim());
  const lines: Line[] = [];
  let line: Line | null = null, longest = 0;
  for (const run of placed) {
    if (level && !run.upright) continue;
    if (run.text) {
      if (line && Math.abs(run.y - line.y) > Math.max(2, .4 * Math.min(run.size, line.size || run.size))) line = null;
      if (!line) { line = { text: "", x: run.x, right: run.x, y: run.y, size: run.size }; longest = 0; lines.push(line); }
      if (run.text.trim()) {
        if (!line.text.trim()) line.x = run.x;
        line.right = Math.max(line.right, run.x + run.width);
        if (run.text.length > longest) { longest = run.text.length; line.size = run.size; }
      }
      // PDF.js emits real and inferred spaces. Adding more between runs splits words at every font change.
      line.text += run.text;
    }
    if (run.end) line = null;
  }
  return inReadingOrder(lines.map(l => ({ ...l, text: l.text.replace(/\s+/gu, " ").trim() })).filter(l => l.text));
}

function inReadingOrder(all: Line[]): Line[] {
  // A big first letter belongs to the line beside its top.
  let lines = all;
  for (const cap of all.filter(l => /^[«"„“]?\p{Lu}$/u.test(l.text))) {
    const next = lines.filter(l => l !== cap && cap.size > 1.6 * l.size && l.x > cap.x && l.x < cap.right + 1.2 * l.size
      && l.y > cap.y - .85 * cap.size && l.y <= cap.y + 2).sort((a, b) => a.y - b.y)[0];
    if (!next) continue;
    lines = lines.filter(l => l !== cap).map(l => l === next ? { ...l, text: cap.text + l.text, x: cap.x } : l);
  }
  // Columns keep the order of the file. In one column the place on the page decides.
  const columns = lines.some((a, i) => lines.some((b, j) => j > i && Math.abs(a.y - b.y) < .5 * a.size && (a.right < b.x || b.right < a.x)));
  return columns ? lines : [...lines].sort((a, b) => a.y - b.y);
}

/** The same short line at the same height on three pages is a running head or a site's stamp; so is the book's title on top of a later page. */
function withoutStamps(pages: Line[][]): Line[][] {
  const key = (l: Line) => plain(l.text) + "@" + Math.round(l.y / 4);
  const seen = new Map<string, number>();
  for (const lines of pages) for (const k of new Set(lines.filter(l => l.text.length <= 70 && !/[.!?…,;:»]$/u.test(l.text)).map(key))) seen.set(k, (seen.get(k) ?? 0) + 1);
  const clean = pages.map(lines => lines.filter((l, i) => !isPageNumber(l.text) && (seen.get(key(l)) ?? 0) < 3
    // What a browser prints around a page: the date and the title above, the address below.
    && !(!i && /^\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s+\d/u.test(l.text)) && !/(?:^|\s)(?:https?:\/\/|file:\/\/|www\.)\S+/iu.test(l.text)));
  const first = clean.findIndex(lines => lines.length), title = first < 0 ? "" : plain(clean[first][0].text);
  return clean.map((lines, i) => i > first && lines.length > 1 && title.length > 2 && plain(lines[0].text) === title ? lines.slice(1) : lines);
}

// ───────────────────────── Paragraphs ─────────────────────────

const capitals = (lines: Line[]) => { const text = lines.map(l => l.text).join(""); return (text.match(/\p{Lu}/gu)?.length ?? 0) > 2 * (text.match(/\p{Ll}/gu)?.length ?? 0); };
/** Every line begins with a capital in the middle of a sentence too. A book in capitals says nothing about it. */
const isVerse = (lines: Line[]) => lines.length >= 4 && !capitals(lines) && lines.filter(l => UPPER.test(l.text) || SPEECH.test(l.text)).length >= .75 * lines.length
  && lines.filter((l, i) => i > 0 && UPPER.test(l.text) && !STOP.test(lines[i - 1].text)).length >= .25 * lines.length;
/** Roughly how much room a word takes, in average letters. */
const room = (text: string) => [...text].reduce((sum, ch) => sum + (/[\s.,:;!?'"«»()іijlfrtI|-]/u.test(ch) ? .55 : /[мшщжюыфМШЩЖЮЫФДmwMW—]/u.test(ch) ? 1.35 : 1), 0);
const gapsOf = (lines: Line[]) => lines.slice(1).map((l, i) => l.y - lines[i].y).filter((gap, i) => gap > 0 && gap < 3 * lines[i].size);

function paragraphsOf(lines: Line[], leading: number, verse: boolean, glue: (a: string, b: string) => string): Paragraph[] {
  if (!lines.length) return [];
  const near = (a: number, b: number) => Math.abs(a - b) < 1.5;
  const left = Math.min(...(lines.filter(l => lines.some(o => o !== l && near(o.x, l.x))).map(l => l.x)), Infinity);
  const edge = Number.isFinite(left) ? left : Math.min(...lines.map(l => l.x)), right = Math.max(...lines.map(l => l.right));
  const middle = (edge + right) / 2, widest = Math.max(...lines.map(l => l.right - l.x));
  const centred = lines.length > 1 && lines.every(l => Math.abs((l.x + l.right) / 2 - middle) < .06 * (right - edge)) && !lines.every(l => near(l.x, edge));
  const own = usual(gapsOf(lines)), lead = own && leading ? Math.min(own, leading) : own || leading;
  const poem = verse || isVerse(lines);
  const full = (l: Line) => lines.length > 3 && (centred ? l.right - l.x : l.right - edge) > .88 * (centred ? widest : right - edge);

  const starts = (previous: Line, l: Line) => {
    const stop = STOP.test(previous.text), fresh = UPPER.test(l.text) || SPEECH.test(l.text) || /^\p{N}/u.test(l.text), gap = l.y - previous.y;
    if (!alike(l.size, previous.size)) return true;
    if (poem) return fresh;
    if (SPEECH.test(l.text) && (stop || /:$/u.test(previous.text))) return true;
    if (gap > 1.45 * lead) return stop || fresh;
    if (!stop || !fresh) return false;
    if (!centred && l.x - edge > .7 * l.size) return true;
    // The next word had room on the line above: the line was ended on purpose.
    const word = room(l.text.split(" ")[0]) * (l.right - l.x) / room(l.text);
    return (centred ? previous.right - previous.x : previous.right - edge) + word < (centred ? widest : right - edge) - .8 * l.size;
  };

  const result: Paragraph[] = [];
  lines.forEach((l, i) => {
    if (!i || starts(lines[i - 1], l)) result.push({ text: l.text, full: full(l), size: l.size });
    else { const last = result[result.length - 1]; last.text = glue(last.text, l.text); last.full = full(l); }
  });
  return result;
}

/**
 * «при-» + «ключение» is one word, «кто-» + «то» keeps its hyphen. The book itself helps to decide:
 * «жили-» + «были» are two words it uses, «жилибыли» is not.
 */
function hyphenGlue(text: string) {
  // Halves of a cut word are no witnesses.
  const words = new Set(text.toLowerCase().replace(/\p{L}+[-‐]\n\p{L}+/gu, " ").match(/\p{L}+(?:-\p{L}+)*/gu) ?? []);
  const PREFIX = /^(?:при|про|пре|пере|под|над|раз|рас|без|бес|вос|воз|вс|вз|из|ис|за|на|до|по|от|об|со|во|не|ни|вы|у|о)$/u;
  const keeps = (a: string, b: string) => words.has(a + "-" + b) || /^(?:то|либо|нибудь|ка|таки)$/u.test(b) || /^ко[ей]$/u.test(a)
    || (a === "по" && /(?:ому|ему|ски|цки|ьи)$/u.test(b)) || (a === "из" && /^(?:за|под)$/u.test(b)) || (a.length > 2 && a === b)
    || (a.length > 2 && b.length > 2 && !PREFIX.test(a) && words.has(a) && words.has(b) && !words.has(a + b));
  return (a: string, b: string) => {
    if (/\u00ad$/u.test(a)) return a.slice(0, -1) + b;
    const cut = /(\p{L}+)[-‐]$/u.exec(a), rest = /^\p{Ll}+/u.exec(b);
    if (!cut || !rest) return a + " " + b;
    return keeps(cut[1].toLowerCase(), rest[0]) ? a + b : a.slice(0, -1) + b;
  };
}

/** Text by page (an empty string where a page is only a picture) and the whole book. */
export function pdfText(source: { runs: PdfRun[]; view: number[] }[]): { pages: string[]; text: string } {
  const letters = lettersFor(source.map(page => page.runs.map(run => run.str).join("")).join("").slice(0, 20000));
  const pages = withoutStamps(source.map(page => linesOf(page.runs, page.view, letters)));
  const all = pages.flat(), verse = isVerse(all), leading = usual(pages.flatMap(gapsOf));
  const glue = hyphenGlue(all.map(l => l.text).join("\n"));
  /** Columns and pages follow one another; a sentence cut between them is one sentence again. */
  const follow = (parts: Paragraph[][]) => {
    const all: Paragraph[] = [];
    for (const part of parts) part.forEach((paragraph, i) => {
      const last = all[all.length - 1];
      if (!i && last && alike(last.size, paragraph.size) && !STOP.test(last.text) && !/[:;»”"]$/u.test(last.text)
        && (/^\p{Ll}/u.test(paragraph.text) || (last.full && !verse && !SPEECH.test(paragraph.text)))) {
        last.text = glue(last.text, paragraph.text); last.full = paragraph.full;
      } else all.push({ ...paragraph });
    });
    return all;
  };
  const parts = pages.map(lines => {
    // A jump up the page is the next column, with edges of its own.
    const columns: Line[][] = [];
    lines.forEach((l, i) => { if (!i || l.y < lines[i - 1].y - .5 * l.size) columns.push([l]); else columns[columns.length - 1].push(l); });
    return follow(columns.map(column => paragraphsOf(column, leading, verse, glue)));
  })
    // A page number or undecodable glyphs alone still need the photo way; one real word is a page.
    .map(page => page.some(p => /\p{L}/u.test(p.text)) ? page : []);
  return { pages: parts.map(page => page.map(p => p.text).join("\n\n")), text: follow(parts).map(p => p.text).join("\n\n") };
}
