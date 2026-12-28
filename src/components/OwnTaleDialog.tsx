/**
 * OwnTaleDialog — «Своя сказка» / «Мои книги»: a child or a parent adds a book in three steps.
 *
 *  1. Text: photos of the pages (camera or gallery, read on the server by books/ocr, each page's
 *     text editable), a file (PDF / EPUB / FB2 / DOCX / TXT; a scanned PDF asks for the same permission
 *     as photos and goes their way; a long book is offered in parts), paste or Wikisource; title;
 *     language detected from the letters; the copyright checkbox.
 *  2. Pages: cleaned and split for the age band (talePrep.ts), band shown and changeable, pages
 *     swiped and edited inline.
 *  3. Cover: an illustrated BookJacket, or the first page photo only by explicit choice.
 *
 * iOS reads page photos on device. On the website the family authorizes Bookser's
 * local OCR for this draft. Photos are kept in memory during review.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowDown, ArrowUp, BookOpen, Camera, Check, ChevronLeft, ChevronRight, FileUp, ImagePlus, ScanText, Search, ShieldCheck, SpellCheck, Trash2, Type } from "lucide-react";
import { BookJacket } from "./BookJacket";
import { iconLabel } from "./BookserIcon";
import { CloseButton, RoomSheet } from "./RoomControls";
import { useGuidePreferences } from "./GuidePreferences";
import { useToast } from "./Toast";
import { ParentGate } from "./ParentGate";
import { ParentAction } from "./ParentAction";
import { useParentAccess } from "./ParentAccess";
import { importFile, pdfPagePictures, ACCEPTED_FILE_TYPES } from "@/lib/fileImport";
import { photoMime } from "@/lib/pagePhotos";
import { cleanWikiText, fetchOnlineText, searchOnline, type FoundBook } from "@/lib/bookSources";
import { MAX_TOTAL_WORDS, MIN_TOTAL_WORDS, saveOwnTale } from "@/lib/firestore";
import { LocalDataError } from "@/lib/localData";
import { deviceBooksCopy } from "@/lib/devicePage";
import { onDeviceBooks, MAX_PHOTO_FILE, MAX_PHOTO_PAGES, ownTaleServer as hasBookService, readPagePhoto, shrinkPhoto, toWebp } from "@/lib/ownTale";
import { isIOSApp } from "@/lib/platform";
import { reviewPermits, reviewSession } from "@/lib/reviewSession";
import { myBooksCopy } from "@/lib/myBooksCopy";
import { ownTaleCopy } from "@/lib/ownTaleCopy";
import { AGE_BANDS, BAND_LABEL, type AgeBand } from "@/lib/readingLevel";
import { bookParts, cleanTaleText, countWords, detectLanguage, joinPages, joinScans, MAX_PAGES, paginateForBand, prepareTale } from "@/lib/talePrep";
import { LANGUAGES, type Language } from "@/lib/types";
import { taleProblem } from "../../server/taleSafety.mjs";

const EMOJI_CHOICES = ["📖", "🦊", "🐻", "🚀", "🌟", "🐉", "🏰", "🌊", "🦁", "🎨"];


type Step = "text" | "pages" | "cover";
type Source = "photo" | "text" | "file" | "wiki";
/** One page photo: shrunk in the browser, then read on the server; the text stays editable. */
type Shot = { id: string; image: string; state: "waiting" | "reading" | "done" | "empty" | "failed" | "unsafe"; text: string; mature: boolean; language: Language | null };
/** A book file bigger than this is not a children's book (a 300-page EPUB is ~2 MB; a picture book in PDF is heavier). */
const MAX_FILE_MB = 30, MAX_PDF_MB = 100;
/** A PDF of page pictures waits here for the parent's permission, or for the choice of pages when it is long. */
type Scan = { file: File; pages?: string[]; total: number; from: number; go?: boolean };
type Note = { tone: "good" | "bad" | "info"; text: string } | null;

/** `onCreated` gets the new book's id, so the host can open its «Как будем читать?» chooser at once. */
interface Props { uid: string; open: boolean; start?: "photo" | "file"; onClose: () => void; onCreated: (bookId: string) => void }

export function OwnTaleDialog(props: Props) {
  // No draft, picker or network operation exists before this family's PIN.
  return props.open ? <ParentAction key={props.uid} purpose="upload" onCancel={props.onClose}>
    {approved => <OwnTaleSheet {...props} approved={approved} />}
  </ParentAction> : null;
}

const importNotice = {
  ru: {
    title: "Добавить книгу по фото или скану",
    body: "С вашего разрешения сервер Bookser распознает текст на страницах. Снимки не передаются сторонним сервисам. Снимайте только страницы книги без лиц и личных данных.",
    allow: "Разрешаю для этой книги",
    scanTitle: "В этом PDF вместо текста картинки страниц",
    scanBody: "С вашего разрешения сервер Bookser распознает на них текст. Страницы не передаются сторонним сервисам.",
    scanAllow: "Разрешаю, распознать текст",
    search: "Поисковый запрос получит Викитека.",
    review: "Перед сохранением проверьте текст и убедитесь, что он подходит ребёнку.",
    manual: "Введите пропущенный текст или удалите страницу.",
  },
  kk: {
    title: "Кітапты фотосуреттен немесе сканнан қосу",
    body: "Рұқсатыңызбен Bookser сервері беттердегі мәтінді таниды. Фотосуреттер басқа қызметтерге жіберілмейді. Кадрға адамның беті немесе жеке деректер түспесін.",
    allow: "Осы кітапқа ғана рұқсат беремін",
    scanTitle: "Бұл PDF-те мәтін емес, беттердің суреті тұр",
    scanBody: "Рұқсатыңызбен Bookser сервері олардағы мәтінді таниды. Беттер басқа қызметтерге жіберілмейді.",
    scanAllow: "Рұқсат беремін, мәтінді тану",
    search: "Іздеу сұрауы Уикидереккөзге жіберіледі.",
    review: "Сақтамас бұрын мәтінді тексеріп, оның балаға лайық екеніне көз жеткізіңіз.",
    manual: "Жетіспейтін мәтінді енгізіңіз немесе бетті алып тастаңыз.",
  },
  en: {
    title: "Add a book from photos or scans",
    body: "With your permission, Bookser’s server reads the text on each page. Images are never sent to outside services. Keep faces and personal details out of the frame.",
    allow: "I allow this for this book only",
    scanTitle: "This PDF has pictures of pages, not text",
    scanBody: "With your permission, Bookser’s server reads the text on them. Pages are never sent to outside services.",
    scanAllow: "I allow it, read the text",
    search: "Your search goes to Wikisource.",
    review: "Check the text for mistakes and make sure it is suitable for your child before saving.",
    manual: "Enter the missing text or remove the page.",
  },
};

const tidyTitle = (name: string) => name.replace(/_+/g, " ").trim().slice(0, 110);
const newDraftId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);

function OwnTaleSheet({ uid, start, onClose, onCreated, approved }: Props & { approved: () => boolean }) {
  const toast = useToast();
  const { language: ui } = useGuidePreferences();
  const c = ownTaleCopy[ui];
  const m = myBooksCopy[ui];
  const parent = useParentAccess();
  const notice = importNotice[ui];
  // This permission belongs only to the open draft and the PIN just entered.
  // The iOS session check in localRequest remains an independent last guard.
  const [permission, setPermission] = useState<{ approved: () => boolean; session?: symbol } | null>(null);
  const ownTaleServer = hasBookService && permission?.approved === approved &&
    reviewPermits(isIOSApp, "books/ocr", permission.session);
  const scanAvailable = onDeviceBooks || ownTaleServer;
  // Pages can be read once the parent agrees: photos and scans say so where they are needed.
  const canAsk = hasBookService && !ownTaleServer && reviewPermits(isIOSApp, "books/ocr", reviewSession());
  const scanCopy = deviceBooksCopy[ui];
  const canScan = () => approved() && (onDeviceBooks
    ? !!reviewSession()
    : ownTaleServer && reviewPermits(isIOSApp, "books/ocr", permission?.session));
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [ocrBusy, setOcrBusy] = useState<{ at: number; of: number } | null>(null);
  const [photoNote, setPhotoNote] = useState<Note>(null);
  const [photoCover, setPhotoCover] = useState<string | null>(null);
  /** The first page of the book as a picture, with words on it or without: its own cover, if the parent picks it. */
  const [front, setFront] = useState<string | null>(null);
  const [gate, setGate] = useState(false);
  const mature = shots.some(shot => shot.mature);
  const strip = useRef<HTMLDivElement>(null);
  const [draftId] = useState(newDraftId);
  /** Leaving a set of pages stops their reading. */
  const run = useRef(0);

  const [step, setStep] = useState<Step>("text");
  const [selected, setSource] = useState<Source>(start ?? "text");
  const source = selected === "photo" && !scanAvailable && !canAsk ? "text" : selected;
  function allowProcessing() {
    const session = reviewSession();
    if (!hasBookService || !approved() || !reviewPermits(isIOSApp, "books/ocr", session)) return;
    setPermission({ approved, session });
  }
  const [raw, setRaw] = useState("");
  const [title, setTitle] = useState("");
  /** The title taken from a file name: another file replaces it, the parent's own title stays. */
  const filled = useRef("");
  const nameFor = (suggested: string) => title.trim() && title !== filled.current ? title.trim() : tidyTitle(suggested) || title.trim();
  const fillTitle = (name: string) => { if (!title.trim() || title === filled.current) filled.current = name; setTitle(name); };
  const [language, setLanguage] = useState<Language>(ui);
  const [languageAuto, setLanguageAuto] = useState(true);
  const [rights, setRights] = useState(false);
  /** Ticked for a Wikisource text; typing another text takes the tick back. */
  const rightsFromWiki = useRef(false);
  const [note, setNote] = useState<Note>(null);
  const [reading, setReading] = useState(false);
  const [mixedPdf, setMixedPdf] = useState<{ file: File; pages: string[] } | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  /** Where the text on screen was taken from. Then only the check is left: the choice of a source steps aside. */
  const [taken, setTaken] = useState<Source | null>(null);
  /** A book longer than one Bookser book: its parts, and the one being added now. */
  const [parts, setParts] = useState<string[]>([]);
  const [part, setPart] = useState(0);
  /** « (41–80)»: which pages of a long scan these are. */
  const [range, setRange] = useState("");
  /** On the shelf a part of a long book is told from the others by its number. */
  const mark = range + (parts.length > 1 ? m.partTitle(part + 1) : ""), shelfTitle = title.trim() && title.trim().slice(0, 120 - mark.length) + mark;
  const [blocked, setBlocked] = useState(false);

  const [query, setQuery] = useState("");
  const [found, setFound] = useState<FoundBook[] | null>(null);
  const [searching, setSearching] = useState(false);

  const [pages, setPages] = useState<string[]>([]);
  const [band, setBand] = useState<AgeBand>("6-7");
  const [autoBand, setAutoBand] = useState<AgeBand>("6-7");
  const [pageIndex, setPageIndex] = useState(0);

  const [covers, setCovers] = useState<string[]>([]);
  useEffect(() => {
    if (!photoCover) return;
    let active = true;
    void toWebp(photoCover).then(image => {
      if (active) setCovers([image]);
    }).catch(() => {});
    return () => { active = false; };
  }, [photoCover]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [coverEmoji, setCoverEmoji] = useState("📖");
  const [saving, setSaving] = useState(false);

  const top = useRef<HTMLOListElement>(null);
  // A new step starts at the top of the sheet, not where the last one was scrolled to.
  useEffect(() => { top.current?.closest(".room-sheet")?.scrollTo({ top: 0 }); }, [step]);

  const words = useMemo(() => countWords(raw), [raw]);
  /** What is still missing on the first step. The button never lies dead: a press shows the place. */
  const missing = words < MIN_TOTAL_WORDS || words > MAX_TOTAL_WORDS ? "text" : !title.trim() ? "title" : !rights ? "rights" : null;
  const [asked, setAsked] = useState(false);

  // The language follows the letters until the parent picks one.
  useEffect(() => {
    if (!languageAuto) return;
    const detected = detectLanguage(raw.slice(0, 4000));
    if (detected) setLanguage(detected);
  }, [raw, languageAuto]);

  const takeText = (text: string, suggestedTitle: string, message: Note, from: Source) => {
    const split = bookParts(text, MAX_TOTAL_WORDS), name = nameFor(suggestedTitle);
    setMixedPdf(null);
    setParts(split.length > 1 ? split : []);
    setPart(0);
    setRaw(split[0]);
    setLanguageAuto(true);
    setBlocked(false);
    fillTitle(name);
    setNote(message);
    setTaken(from);
    setSource("text");
  };

  /** «Назад» on the first step: from the text to its pages, from there to the choice of a book. */
  const reviewing = !!taken || shots.length > 0;
  function chooseAgain() {
    setNote(null);
    setBlocked(false);
    setAsked(false);
    setMixedPdf(null);
    if (source === "text" && shots.length) { setTaken(null); setSource("photo"); return; }
    run.current++;
    setOcrBusy(null);
    setPhotoNote(null);
    setShots([]);
    setParts([]);
    setRange("");
    setRaw("");
    if (title === filled.current) fillTitle("");
    setSource(taken ?? (start === "file" ? "file" : "photo"));
    setTaken(null);
  }

  /** Another part of the same long book; what was corrected in this one is kept. */
  function takePart(next: number) {
    const kept = parts.map((text, i) => i === part ? raw : text);
    setParts(kept);
    setPart(next);
    setRaw(kept[next]);
    setBlocked(false);
  }

  async function readFiles(files: File[], photos: boolean) {
    if (!approved() || reading || ocrBusy) return;
    const file = files[0];
    if (!file) return;
    setMixedPdf(null);
    setScan(null);
    setFront(null);
    setReading(true);
    setNote(null);
    try {
      if (photos || ((scanAvailable || canAsk) && await photoMime(file))) {
        setSource("photo");
        if (scanAvailable) await addPhotos(files);
        return;
      }
      const limit = /\.pdf$/i.test(file.name.trim()) || /pdf/i.test(file.type) ? MAX_PDF_MB : MAX_FILE_MB;
      if (file.size > limit * 1024 * 1024) { setNote({ tone: "bad", text: m.fileTooBig(limit) }); return; }
      const result = await importFile(file);
      if (!top.current) return;
      const pages = result.pdfPages, pictures = pages?.filter(page => !page).length ?? 0;
      // A site's own page in front of a scan, or a caption here and there, is not the book.
      if (result.noTextLayer || (pictures > 0 && countWords(result.text) < 5 * pictures && (scanAvailable || canAsk))) {
        const next: Scan = { file, pages: result.noTextLayer ? undefined : pages, total: result.pageCount ?? 1, from: 0 };
        if (!scanAvailable && !canAsk) setNote({ tone: "bad", text: c.noTextLayer });
        else if (scanAvailable && next.total <= MAX_PHOTO_PAGES - shots.length) await scannedPdf(next);
        else setScan(next);
        return;
      }
      if (!result.text.trim()) { setNote({ tone: "bad", text: c.fileFailed }); return; }
      const partial = pages && result.pageCount && result.pageCount > pages.length;
      takeText(result.text, result.suggestedTitle, partial
        ? { tone: "info", text: m.pdfPartial(pages.length, result.pageCount!) }
        : { tone: "good", text: c.fileRead(countWords(result.text)) }, "file");
      if (pages) void pdfPagePictures(file, 0, 1, async canvas => { const image = await shrinkPhoto(canvas); if (top.current) setFront(image); }).catch(() => { /* A drawn jacket is always there. */ });
      // A scanned chapter can follow a perfectly readable title page.
      // Let the reader choose whether to send only the missing pages for OCR.
      if (scanAvailable && pages && pictures && !partial && pages.length <= MAX_PHOTO_PAGES - shots.length) {
        setMixedPdf({ file, pages });
      }
    } catch (error) {
      const reason = (error as { name?: string })?.name;
      setNote({ tone: "bad", text: reason === "PasswordException" ? m.pdfLocked
        : reason === "InvalidPDFException" ? m.pdfBroken : c.fileFailed });
    } finally {
      setReading(false);
    }
  }
  async function readSelection(input: HTMLInputElement, photos: boolean) {
    await readFiles(Array.from(input.files ?? []), photos);
    // Keep the iOS picker file alive until every selected page is decoded.
    input.value = "";
  }

  const newShot = (image: string): Shot => ({ id: newDraftId(), image, state: "waiting", text: "", mature: false, language: null });

  /** Camera or gallery pictures, shrunk one by one; past MAX_PHOTO_PAGES the rest is left out. */
  async function addPhotos(files: File[]) {
    setPhotoNote(null);
    const room = MAX_PHOTO_PAGES - shots.length;
    if (files.length > room) setPhotoNote({ tone: "bad", text: m.tooManyPhotos(MAX_PHOTO_PAGES) });
    const added: Shot[] = [];
    for (const file of files.slice(0, Math.max(0, room))) {
      if (!top.current) return;
      if (file.size > MAX_PHOTO_FILE) { setPhotoNote({ tone: "bad", text: m.fileTooBig(MAX_PHOTO_FILE / 1024 / 1024) }); continue; }
      try { added.push(newShot(await shrinkPhoto(file))); } catch { setPhotoNote({ tone: "bad", text: m.photoFailed }); }
    }
    if (added.length) setShots(current => [...current, ...added]);
  }

  /** A PDF of page pictures goes the photo way: its pages rendered, shrunk and read like photos. */
  async function scannedPdf({ file, pages, total, from }: Scan) {
    const added: Shot[] = [];
    const room = MAX_PHOTO_PAGES - shots.length;
    if (room <= 0) { setNote({ tone: "bad", text: m.tooManyPhotos(MAX_PHOTO_PAGES) }); return; }
    await pdfPagePictures(file, from, room, async (canvas, index) => {
      if (!top.current) throw new Error("closed");
      const shot = newShot(await shrinkPhoto(canvas));
      const text = pages?.[index];
      added.push(text ? { ...shot, state: "done", text } : shot);
    });
    if (!top.current) return;
    if (!added.length) { setNote({ tone: "bad", text: c.noTextLayer }); return; }
    setShots(current => [...current, ...added]);
    setSource("photo");
    setMixedPdf(null);
    setNote(null);
    setPhotoNote({ tone: "info", text: m.scanned(added.filter(shot => shot.state === "waiting").length) });
    const name = nameFor(file.name.trim().replace(/\.pdf$/i, ""));
    fillTitle(name);
    setRange(total > room ? ` (${from + 1}–${Math.min(total, from + room)})` : "");
    // Importing a scan should never submit unrelated photos still awaiting confirmation.
    void readShots(added);
  }
  // The same file goes on by itself after the permission: the parent never picks it twice.
  useEffect(() => {
    if (!scan?.go || !scanAvailable) return;
    setScan(null);
    setReading(true);
    void scannedPdf(scan).catch(() => setNote({ tone: "bad", text: c.fileFailed })).finally(() => setReading(false));
  }, [scan, scanAvailable]);

  function moveShot(index: number, by: number) {
    setShots(current => {
      const target = index + by;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  /** Reads the waiting pages one after another, so each page shows its own progress. */
  async function readShots(list = shots) {
    if (ocrBusy || !canScan()) return;
    const mine = ++run.current, going = () => !!top.current && mine === run.current && canScan();
    const todo = list.filter(shot => shot.state === "waiting" || shot.state === "failed");
    let stop: string | null = null;
    for (let i = 0; i < todo.length && !stop && going(); i++) {
      const shot = todo[i];
      setOcrBusy({ at: i + 1, of: todo.length });
      setShots(current => current.map(item => item.id === shot.id ? { ...item, state: "reading" } : item));
      let read = await readPagePhoto(shot.image, draftId, language);
      // The server reads one page at a time for everybody: another family's page or a weak signal is no reason to stop.
      for (let again = 0; again < 4 && read.offline && read.reason === "failed" && !onDeviceBooks && going(); again++) {
        await new Promise(resolve => setTimeout(resolve, 2500));
        read = await readPagePhoto(shot.image, draftId, language);
      }
      if (mine !== run.current) return;
      if (read.offline) stop = read.reason === "language" ? scanCopy.unsupported : read.reason === "limit" ? m.ocrLimit : m.ocrOffline;
      const state: Shot["state"] = read.offline ? "failed" : read.unsafe ? "unsafe" : read.hasText && read.text.trim() ? "done" : "empty";
      setShots(current => current.map(item => item.id === shot.id
        ? { ...item, state, text: state === "done" ? read.text : "", mature: read.mature, language: read.language } : item));
    }
    if (mine !== run.current) return;
    setOcrBusy(null);
    if (stop) setPhotoNote({ tone: "bad", text: stop });
    else setPhotoNote(previous => previous?.tone === "info" ? null : previous);
  }

  /** Pages that give the book no words: pictures, and pages with words we do not show. The button names how many are left out. */
  const wordless = shots.filter(shot => shot.state === "empty" || shot.state === "unsafe" || (shot.state === "done" && !shot.text.trim()));
  /** The read pages become the tale's text, sentences joined over the turn of a page, editable on the next screen. */
  function takeShots() {
    const read = shots.filter(shot => shot.state === "done" && shot.text.trim());
    if (!read.length) { setPhotoNote({ tone: "bad", text: m.noTextAnywhere }); return; }
    const text = joinScans(read.map(shot => shot.text));
    setFront(shots.find(shot => shot.state !== "unsafe")?.image ?? null);
    setShots(read);
    takeText(cleanTaleText(text, detectLanguage(text) ?? language), "", { tone: "good", text: m.photosRead(read.length) }, "photo");
  }

  async function searchWiki() {
    const topic = query.trim();
    if (!approved() || !topic || searching) return;
    setSearching(true);
    setFound(null);
    setNote(null);
    try {
      const results = await searchOnline(topic, language, AbortSignal.timeout(12000));
      setFound(results);
      if (!results.length) setNote({ tone: "info", text: c.wikiNone });
    } catch {
      setNote({ tone: "bad", text: c.wikiFailed });
    } finally {
      setSearching(false);
    }
  }

  async function takeWiki(book: FoundBook) {
    if (!approved()) return;
    setSearching(true);
    try {
      const text = cleanWikiText(await fetchOnlineText(book.title, book.language, AbortSignal.timeout(15000)));
      if (!text) { setNote({ tone: "bad", text: c.wikiNone }); return; }
      setLanguage(book.language);
      setTitle(book.title.replace(/\s*\([^)]*\)\s*$/u, "").slice(0, 120));
      takeText(text, "", { tone: "good", text: c.wikiTaken }, "wiki");
      setLanguageAuto(false);
      setLanguage(book.language);
      setRights(true);
      rightsFromWiki.current = true;
    } catch {
      setNote({ tone: "bad", text: c.wikiFailed });
    } finally {
      setSearching(false);
    }
  }

  function toPages() {
    if (missing) {
      setAsked(true);
      const place = top.current?.parentElement?.querySelector<HTMLElement>(missing === "rights" ? ".tale-rights input" : "#tale-" + missing);
      place?.focus({ preventScroll: true });
      (missing === "rights" ? place?.closest(".tale-rights") : place)?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      return;
    }
    setAsked(false);
    if (taleProblem(title + "\n" + raw)) { setBlocked(true); return; }
    const prepared = prepareTale(raw, { language });
    setPages(prepared.pages);
    setBand(prepared.band);
    setAutoBand(prepared.autoBand);
    setPageIndex(0);
    setBlocked(false);
    setStep("pages");
  }

  function backToText() {
    // Page edits go back into the text, already cleaned.
    setRaw(joinPages(pages));
    setStep("text");
  }

  function changeBand(next: AgeBand) {
    setBand(next);
    setPages(current => paginateForBand(joinPages(current), next));
    setPageIndex(0);
    strip.current?.scrollTo({ left: 0 });
  }

  function editPage(index: number, text: string) {
    setPages(current => current.map((page, i) => i === index ? text : page));
  }

  function goToPage(index: number) {
    const target = Math.max(0, Math.min(pages.length - 1, index));
    const el = strip.current;
    if (el) el.scrollTo({ left: target * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setPageIndex(target);
  }

  function toCover() {
    if (taleProblem(title + "\n" + pages.join("\n"))) { setBlocked(true); return; }
    setBlocked(false);
    setStep("cover");
    // A preview only. Never select a family photo on the parent’s behalf.
    if (photoCover !== front) {
      setChosen(null);
      setCovers([]);
      setPhotoCover(front);
    }
  }

  async function save(unlocked = false) {
    if (!approved() || saving) return;
    if (mature && !unlocked && !parent.unlocked) { setGate(true); return; }
    const clean = pages.map(page => page.trim()).filter(Boolean);
    if (taleProblem(title + "\n" + clean.join("\n"))) { setBlocked(true); return; }
    setSaving(true);
    try {
      const { id, pageCount } = await saveOwnTale(uid, {
        title: shelfTitle, language, pages: clean, band, coverEmoji, coverUrl: chosen === null ? null : covers[chosen] ?? null,
      });
      toast({ icon: "🎉", title: c.saved, description: c.savedDetail(shelfTitle, pageCount) });
      onClose();
      onCreated(id);
    } catch (error) {
      if ((error instanceof LocalDataError && error.code === "unsafe-content") || (error instanceof Error && error.message === "unsafe-content")) setBlocked(true);
      else toast({ icon: "❌", title: c.saveFailed, description: error instanceof Error && error.message.length < 120 ? error.message : c.retry });
    } finally {
      setSaving(false);
    }
  }

  // From «Сканировать книгу» the first step is about photos, not about pasting text.
  const steps: [Step, string][] = [["text", source === "text" || source === "wiki" ? c.sourceText : source === "file" || start === "file" ? c.sourceFile : m.sourcePhoto], ["pages", c.pagesTitle], ["cover", c.coverTitle]];
  const stepIndex = steps.findIndex(([id]) => id === step);
  const tooManyPages = pages.length > MAX_PAGES;
  const jacket = { language, title: shelfTitle, coverEmoji, isCustom: true, coverUrl: chosen === null ? null : covers[chosen] ?? null };

  const languageField = <div className="tale-field">
    <span className="tale-label" id="tale-language">{c.languageLabel}{languageAuto && raw.trim() && <em> · {c.autoDetected}</em>}</span>
    <div className="language-choices" role="group" aria-labelledby="tale-language">
      {LANGUAGES.map(option => <button key={option.value} disabled={reading || !!ocrBusy} type="button" aria-pressed={language === option.value}
        onClick={() => { setLanguage(option.value); setLanguageAuto(false); }}>{option.label}</button>)}
    </div>
  </div>;

  return (
    <RoomSheet returnFocus={start === "file" ? ".add-file" : ".add-book"} title={c.dialog} onClose={onClose} className="own-tale-sheet upload-sheet">
      <div className="sheet-toolbar">
        {step !== "text" || reviewing
          ? <button type="button" className="round-control" aria-label={c.back} title={c.back} disabled={reading} onClick={() => step === "text" ? chooseAgain() : step === "pages" ? backToText() : setStep("pages")}>
              <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
            </button>
          : <span className="tale-mark" aria-hidden="true"><BookOpen size={22} strokeWidth={2.4} /></span>}
        <div className="tale-heading">
          <p className="tale-kicker">{c.kicker}</p>
          <h2 className="font-display font-extrabold text-xl">{c.dialog}</h2>
        </div>
        <CloseButton onClick={onClose} label={c.close} />
      </div>

      <ol className="tale-steps" aria-hidden="true" ref={top}>
        {steps.map(([id, label], i) => <li key={id} data-state={i < stepIndex ? "done" : i === stepIndex ? "current" : "next"}>
          <span>{i < stepIndex ? <Check size={14} strokeWidth={3} /> : i + 1}</span>{label}
        </li>)}
      </ol>

      {mature && onDeviceBooks && <div className="tale-blocked" role="status">
        <ShieldCheck size={24} strokeWidth={2.4} aria-hidden="true" />
        <div><p className="font-display font-extrabold">{m.matureTitle}</p><p>{m.mature}</p></div>
      </div>}
      {gate && <ParentGate purpose="upload" onUnlocked={() => { setGate(false); void save(true); }} onCancel={() => setGate(false)} />}

      {blocked && <div className="tale-blocked" role="alert">
        <ShieldCheck size={24} strokeWidth={2.4} aria-hidden="true" />
        <div><p className="font-display font-extrabold">{c.unsafeTitle}</p><p>{c.unsafe}</p></div>
      </div>}

      {step === "text" && <div className="tale-step">
        {!reviewing && !scan && !(source === "photo" && scanAvailable) && <p className="tale-intro">{source === "photo" ? m.photoLead : source === "file" ? m.fileLead : c.intro}</p>}

        {!reviewing && <div className="language-choices tale-sources" role="group" aria-label={c.sources}>
          {([...(scanAvailable || canAsk ? [["photo", m.sourcePhoto, Camera]] as const : []), ["file", m.sourcePdf, FileUp], ["text", c.sourceText, Type], ["wiki", c.sourceWiki, Search]] as const).map(([id, label, Icon]) =>
            <button key={id} type="button" disabled={reading} aria-pressed={source === id} onClick={() => { setSource(id); setNote(null); }}>
              <Icon size={18} strokeWidth={2.4} aria-hidden="true" />{label}
            </button>)}
        </div>}

        {/* A device must know the language before it reads a page. The server and a file with text show it themselves. */}
        {onDeviceBooks && source !== "text" && source !== "wiki" && <p className="tale-hint">{scanCopy.read}</p>}
        {(source === "wiki" || (onDeviceBooks && source !== "text")) && languageField}

        {source === "photo" && !scanAvailable && <section className="tale-ask" aria-labelledby="tale-ask">
          <h3 id="tale-ask"><ShieldCheck size={24} strokeWidth={2.4} aria-hidden="true" />{notice.title}</h3>
          <p>{notice.body}</p>
          <button type="button" className="btn-primary w-full" disabled={reading || searching} onClick={allowProcessing}>{notice.allow}</button>
        </section>}

        {source === "photo" && scanAvailable && <div className="tale-photos">
          {ocrBusy && <p className="tale-note tale-progress" data-tone="info" role="status" style={{ "--done": (ocrBusy.at - .5) / ocrBusy.of } as CSSProperties}>{m.reading(ocrBusy.at, ocrBusy.of)}</p>}
          {photoNote && !ocrBusy && <p className="tale-note" data-tone={photoNote.tone} role={photoNote.tone === "bad" ? "alert" : "status"}>{photoNote.text}</p>}
          {!ocrBusy && !(reading && shots.length > 0) && <div className="tale-photo-add" data-more={shots.length > 0 || undefined}>
            <button type="button" className={shots.length ? "btn-ghost" : "btn-primary"} disabled={reading || shots.length >= MAX_PHOTO_PAGES} onClick={() => cameraInput.current?.click()}>
              <Camera size={22} strokeWidth={2.4} aria-hidden="true" />{shots.length ? m.morePhotos : m.takePhoto}
            </button>
            <button type="button" className="btn-ghost" disabled={reading || shots.length >= MAX_PHOTO_PAGES} onClick={() => galleryInput.current?.click()}>
              <ImagePlus size={22} strokeWidth={2.4} aria-hidden="true" />{m.pickPhotos}
            </button>
          </div>}
          {!shots.length && <p className="tale-hint">{m.photoIntro}</p>}
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" multiple className="hidden" aria-label={m.takePhoto}
            onChange={event => void readSelection(event.currentTarget, true)} />
          <input ref={galleryInput} type="file" accept="image/*" multiple className="hidden" aria-label={m.pickPhotos}
            onChange={event => void readSelection(event.currentTarget, true)} />
          {reading && <p className="tale-note" data-tone="info" role="status">{c.fileReading}</p>}
          {shots.length > 0 && <ol className="tale-photo-list" aria-label={m.photoTitle}>
            {shots.map((shot, i) => <li key={shot.id} data-state={shot.state}>
              <div className="tale-photo-row">
                <img src={shot.image} alt={m.photoPage(i + 1)} width={56} height={72} />
                <span className="tale-photo-name">{m.photoPage(i + 1)}<small>{{ waiting: m.pageWaiting, reading: m.reading(i + 1, shots.length), done: m.pageDone,
                  empty: m.pageNoText, failed: m.pageFailed, unsafe: m.pageUnsafe }[shot.state]}</small></span>
                <span className="tale-photo-tools">
                  <button type="button" className="round-control" aria-label={m.moveUp(i + 1)} disabled={!!ocrBusy || i === 0} onClick={() => moveShot(i, -1)}><ArrowUp size={18} strokeWidth={2.6} aria-hidden="true" /></button>
                  <button type="button" className="round-control" aria-label={m.moveDown(i + 1)} disabled={!!ocrBusy || i === shots.length - 1} onClick={() => moveShot(i, 1)}><ArrowDown size={18} strokeWidth={2.6} aria-hidden="true" /></button>
                  <button type="button" className="round-control" aria-label={m.removePhoto(i + 1)} disabled={!!ocrBusy} onClick={() => setShots(current => current.filter(item => item.id !== shot.id))}><Trash2 size={18} strokeWidth={2.4} aria-hidden="true" /></button>
                </span>
              </div>
              {(shot.state === "done" || (!onDeviceBooks && (shot.state === "failed" || shot.state === "empty"))) &&
                <textarea placeholder={notice.manual} maxLength={onDeviceBooks ? 30000 : 8000} className="input tale-photo-text" lang={shot.language ?? language} aria-label={m.pageText(i + 1)} value={shot.text}
                onChange={event => { const text = event.target.value; setShots(current => current.map(item => item.id === shot.id ? { ...item, text, state: "done", mature: item.mature || !onDeviceBooks } : item)); }} />}
            </li>)}
          </ol>}
          {!onDeviceBooks && !ocrBusy && shots.some(shot => shot.state === "failed" || shot.state === "empty") &&
            <p className="tale-hint">{notice.manual}</p>}
          {!onDeviceBooks && mature && !ocrBusy && <p className="tale-hint">{notice.review}</p>}
          {/* The one next step stays at the bottom edge, however long the list of pages is. */}
          <div className="tale-actions">
            {!ocrBusy && shots.some(shot => shot.state === "waiting" || shot.state === "failed") && <button type="button" className="btn-primary w-full" disabled={reading} onClick={() => void readShots()}>
              <SpellCheck size={20} strokeWidth={2.4} aria-hidden="true" />{m.readPhotos(shots.filter(shot => shot.state === "waiting" || shot.state === "failed").length)}
            </button>}
            {shots.length > wordless.length && !reading && !ocrBusy && !shots.some(shot => shot.state === "waiting" || (!onDeviceBooks && shot.state === "failed")) &&
              <button type="button" className="btn-primary w-full" onClick={takeShots}>
                {wordless.length ? m.useWithout(wordless.length) : m.useText}<ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
              </button>}
          </div>
        </div>}

        {source === "file" && (scan
          ? <section className="tale-ask" aria-labelledby="tale-scan">
              <h3 id="tale-scan"><ScanText size={24} strokeWidth={2.4} aria-hidden="true" />{notice.scanTitle}</h3>
              {!scanAvailable && <p>{notice.scanBody}</p>}
              {scan.total > MAX_PHOTO_PAGES - shots.length && <div className="tale-parts">
                <p>{m.scanLong(scan.total, MAX_PHOTO_PAGES - shots.length)}</p>
                <div role="group" aria-label={m.partsLabel}>{Array.from({ length: Math.ceil(scan.total / (MAX_PHOTO_PAGES - shots.length)) }, (_, i) => {
                  const room = MAX_PHOTO_PAGES - shots.length, from = i * room;
                  return <button key={i} type="button" aria-pressed={scan.from === from} onClick={() => setScan({ ...scan, from })}>{from + 1}–{Math.min(scan.total, from + room)}</button>;
                })}</div>
              </div>}
              <button type="button" className="btn-primary w-full" disabled={reading} onClick={() => { if (!scanAvailable) allowProcessing(); setScan({ ...scan, go: true }); }}>
                {reading ? c.fileReading : scanAvailable ? m.readScan : notice.scanAllow}</button>
              <button type="button" className="btn-ghost w-full" disabled={reading} onClick={() => setScan(null)}>{m.otherFile}</button>
            </section>
          : <div className="tale-file" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void readFiles(Array.from(event.dataTransfer.files), false); }}>
              <button type="button" className="btn-primary w-full" disabled={reading} onClick={() => fileInput.current?.click()}>
                <FileUp size={24} strokeWidth={2.4} aria-hidden="true" />{reading ? c.fileReading : m.pickPdf}
              </button>
              <p className="tale-hint">{scanAvailable || canAsk ? m.fileHint : c.fileHint}</p>
              {/* Documents only: a phone then opens its files at once, without asking «camera or gallery?». */}
              <input ref={fileInput} type="file" accept={ACCEPTED_FILE_TYPES} className="hidden" aria-label={m.pickPdf}
                onChange={event => void readSelection(event.currentTarget, false)} />
            </div>)}

        {source === "wiki" && <form className="tale-wiki" onSubmit={event => { event.preventDefault(); void searchWiki(); }}>
          <label className="tale-label" htmlFor="tale-wiki">{c.wikiLabel}</label>
          <div className="tale-search">
            <input id="tale-wiki" className="input" value={query} placeholder={c.wikiPlaceholder} maxLength={120} onChange={event => setQuery(event.target.value)} />
            <button type="submit" className="btn-ghost" disabled={searching || !query.trim()}><Search size={18} strokeWidth={2.4} aria-hidden="true" />{searching ? c.wikiSearching : c.wikiSearch}</button>
          </div>
          <p className="tale-hint">{c.wikiHint} {notice.search}</p>
          {!!found?.length && <ul className="tale-found">
            {found.map(book => <li key={book.sourceUrl}>
              <button type="button" disabled={searching} onClick={() => void takeWiki(book)}>
                <strong>{book.title}</strong>{book.snippet && <small>{book.snippet}</small>}
              </button>
            </li>)}
          </ul>}
        </form>}

        {note && <p className="tale-note" data-tone={note.tone} role={note.tone === "bad" ? "alert" : "status"}>{note.text}</p>}

        {source === "text" && <>
          {parts.length > 1 && <div className="tale-parts">
            <p>{m.partsLead(parts.length)}</p>
            <div role="group" aria-label={m.partsLabel}>{parts.map((_, i) =>
              <button key={i} type="button" aria-pressed={part === i} aria-label={m.partName(i + 1)} onClick={() => takePart(i)}>{i + 1}</button>)}</div>
          </div>}

          <div className="tale-field" data-missing={asked && missing === "title" || undefined}>
            <label className="tale-label" htmlFor="tale-title">{c.titleLabel}</label>
            <input id="tale-title" className="input" placeholder={c.titlePlaceholder} value={title} maxLength={120} onChange={event => setTitle(event.target.value)} />
            {mark && shelfTitle && <p className="tale-hint">{m.onShelf(shelfTitle)}</p>}
          </div>

          <div className="tale-field" data-missing={asked && missing === "text" || undefined}>
            {mixedPdf && mixedPdf.pages.length <= MAX_PHOTO_PAGES - shots.length && <button type="button" className="btn-ghost w-full" disabled={reading}
              onClick={() => {
                setReading(true);
                void scannedPdf({ ...mixedPdf, total: mixedPdf.pages.length, from: 0 })
                  .catch(() => setNote({ tone: "bad", text: c.fileFailed }))
                  .finally(() => setReading(false));
              }}>
              {reading ? c.fileReading : m.pdfMissing(mixedPdf.pages.filter(page => !page).length)}
            </button>}
            <label className="tale-label" htmlFor="tale-text">{c.textLabel}</label>
            <textarea id="tale-text" className="input tale-textarea" placeholder={c.textPlaceholder} value={raw} readOnly={reading}
              onChange={event => {
                setMixedPdf(null);
                setRaw(event.target.value);
                setBlocked(false);
                setNote(null);
                if (rightsFromWiki.current) { rightsFromWiki.current = false; setRights(false); }
              }} />
            <p className="tale-hint">
              {c.words(words)}
              {words > 0 && words < MIN_TOTAL_WORDS && ` · ${c.tooShort(MIN_TOTAL_WORDS)}`}
              {words > MAX_TOTAL_WORDS && ` · ${c.tooLong(MAX_TOTAL_WORDS)}`}
            </p>
          </div>

          {languageField}

          <label className="tale-rights" data-missing={asked && missing === "rights" || undefined}>
            <input type="checkbox" checked={rights} aria-describedby={asked && missing === "rights" ? "tale-tick" : undefined} onChange={event => { rightsFromWiki.current = false; setRights(event.target.checked); }} />
            <span className="tale-check" aria-hidden="true"><Check size={18} strokeWidth={3} /></span>
            <span>{shots.some(shot => shot.state === "done") ? m.rightsPhoto : c.rights}</span>
          </label>
          {asked && missing && <p id="tale-tick" className="tale-note" data-tone="bad" role="alert">{missing === "rights" ? c.needRights : missing === "title" ? c.needTitle
            : c.words(words) + ", " + (words > MAX_TOTAL_WORDS ? c.tooLong(MAX_TOTAL_WORDS) : c.tooShort(MIN_TOTAL_WORDS))}</p>}
          <p className="tale-privacy"><ShieldCheck size={18} strokeWidth={2.4} aria-hidden="true" />{c.privacy}</p>

          <div className="tale-actions">
            <button type="button" className="btn-primary w-full" disabled={!raw.trim() || reading} onClick={toPages}>
              {c.next}<ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
        </>}
      </div>}

      {step === "pages" && <div className="tale-step">
        <p className="tale-intro">{c.pagesIntro}</p>

        <div className="tale-band">
          <p className="tale-fits"><BookOpen size={20} strokeWidth={2.4} aria-hidden="true" />{c.fits(band)}</p>
          <div className="tale-band-choices" role="group" aria-label={c.ageLabel}>
            {AGE_BANDS.map(option => <button key={option} type="button" aria-pressed={band === option} onClick={() => changeBand(option)}>
              {BAND_LABEL[option][ui]}{option === autoBand && <small>{c.autoBand}</small>}
            </button>)}
          </div>
        </div>

        {tooManyPages && <p className="tale-note" data-tone="bad" role="alert">{c.tooManyPages(pages.length, MAX_PAGES)}</p>}

        <div className="tale-pager">
          <button type="button" className="round-control" aria-label={c.prevPage} disabled={pageIndex === 0} onClick={() => goToPage(pageIndex - 1)}>
            <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
          </button>
          <p className="tale-page-count" aria-live="polite">{c.pageOf(pageIndex + 1, pages.length)}</p>
          <button type="button" className="round-control" aria-label={c.nextPage} disabled={pageIndex >= pages.length - 1} onClick={() => goToPage(pageIndex + 1)}>
            <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
        <div className="tale-pages" ref={strip} role="group" aria-label={c.pagesTitle}
          onScroll={event => { const el = event.currentTarget; setPageIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}>
          {pages.map((page, i) => <article key={i} className="tale-page" lang={language}>
            <span className="tale-page-number" aria-hidden="true">{i + 1}</span>
            <textarea aria-label={c.pageEdit(i + 1)} value={page} onChange={event => editPage(i, event.target.value)} />
          </article>)}
        </div>

        <div className="tale-actions">
          <button type="button" className="btn-primary w-full" disabled={tooManyPages || !pages.some(page => page.trim())} onClick={toCover}>
            {c.coverNext}<ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
          </button>
        </div>
      </div>}

      {step === "cover" && <div className="tale-step">
        <p className="tale-intro">{covers.length ? scanCopy.cover : c.coverReady}</p>
        <div className="tale-cover-stage">
          <BookJacket book={jacket} sizes="(min-width: 34rem) 30rem, 90vw" />
        </div>

        {covers.length > 0 && <div className="tale-cover-variants" role="group" aria-label={c.coverTitle}>
          {covers.map((src, i) => <button key={i} type="button" aria-pressed={chosen === i} aria-label={m.coverPhoto} onClick={() => setChosen(i)}>
            <img src={src} alt="" width={120} height={80} />
          </button>)}
        </div>}

        <fieldset className="tale-simple">
          <legend className="tale-label">{c.coverSimple}</legend>
          <div className="cover-swatches">
            {EMOJI_CHOICES.map(symbol => <button key={symbol} type="button" onClick={() => { setCoverEmoji(symbol); setChosen(null); }}
              aria-label={iconLabel(symbol)} title={iconLabel(symbol)} aria-pressed={chosen === null && coverEmoji === symbol}>
              <BookJacket book={{ language, title: "", coverEmoji: symbol }} sizes="54px" />
            </button>)}
          </div>
        </fieldset>

        <div className="tale-actions">
          <button type="button" className="btn-primary w-full" disabled={saving} onClick={() => void save()}>
            {saving ? c.saving : <><Check size={20} strokeWidth={2.8} aria-hidden="true" />{c.save}</>}
          </button>
        </div>
      </div>}
    </RoomSheet>
  );
}
