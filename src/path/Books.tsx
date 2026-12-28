/** The shelf: an even grid of tales, three plain tabs, a search line. Every card has one button. */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Camera, Check, FileText, LockKeyhole, PencilLine, Play, Search, Sparkles, Trash2, X } from "lucide-react";
import { useLocation, useSearch } from "wouter";
import { BookGuideDialog } from "@/components/BookGuideDialog";
import { BookJacket } from "@/components/BookJacket";
import { IllustrationAgeProvider } from "@/components/IllustrationAge";
import { ReaderUnavailable, useReader } from "@/components/ChildShell";
import { ReadModeChooser } from "@/components/MyBooks";
import { OwnTaleDialog } from "@/components/OwnTaleDialog";
import { CloseButton, RoomSheet } from "@/components/RoomControls";
import { useToast } from "@/components/Toast";
import { useAuth } from "@/hooks/useAuth";
import { useShelfBooks } from "@/hooks/useShelfBooks";
import { readerIllustrationBand } from "@/lib/ageIllustrations";
import { LIBRARY_COPY } from "@/lib/childCopy";
import { deleteCustomBook, renameCustomBook } from "@/lib/firestore";
import { startedCopies } from "@/lib/libraryDedupe";
import { isOwnBook } from "@/lib/myBooks";
import { myBooksCopy } from "@/lib/myBooksCopy";
import { expandInto } from "@/lib/motion";
import { AGE_BANDS, BAND_LABEL, PICK_BLOCK_MESSAGE, bandForAge, bandForBook, pickBlockReason, readerAge, type AgeBand } from "@/lib/readingLevel";
import { topicForBook } from "@/lib/shelfTopics";
import { installStarterLibrary, starterTalesShown } from "@/lib/starterLibrary";
import type { Book } from "@/lib/types";
import { gifts, loadWardrobe } from "@/shyrak/flameGifts";
import { levelFor, xpFor } from "@/shyrak/progress";
import { wornSkin } from "@/shyrak/state";
import { LanguagePills, Opening, PlaceTop, RoundBookser, usePath } from "./parts";
import { MenuWithTour } from "./Tour";
import "./places.css";

type Tab = "tales" | "science" | "mine";
interface Entry { book: Book; band: AgeBand; block: ReturnType<typeof pickBlockReason>; science: boolean; own: boolean; open: number; done: boolean }

/** «Ё» is typed as «е», Kazakh letters may come from a Russian keyboard: a child's search still finds the tale. */
const FOLD: Record<string, string> = { ё: "е", ә: "а", ғ: "г", қ: "к", ң: "н", ө: "о", ұ: "у", ү: "у", һ: "х", і: "и" };
const plain = (text: string) => text.toLocaleLowerCase().replace(/[ёәғқңөұүһі]/g, letter => FOLD[letter]).replace(/[^\p{L}\p{N} ]/gu, "").trim();

export default function BooksPage() {
  const search = useSearch();
  const profileId = new URLSearchParams(search).get("profile") ?? "";
  return <Shelf key={profileId} profileId={profileId} />;
}

function Shelf({ profileId }: { profileId: string }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const search = useSearch();
  const { language, t } = usePath();
  const toast = useToast();
  const { profile, sessions, unavailable } = useReader(profileId);
  const { books, unavailable: failed, reload } = useShelfBooks(user?.uid, language);
  const tabKey = "bookser.path.tab." + profileId;
  const [tab, setTabState] = useState<Tab>(() => { try { const saved = sessionStorage.getItem(tabKey); return saved === "science" || saved === "mine" ? saved : "tales"; } catch { return "tales"; } });
  const setTab = (next: Tab) => { setTabState(next); setWanted(""); try { sessionStorage.setItem(tabKey, next); } catch { /* This visit only. */ } };
  const [wanted, setWanted] = useState("");
  const query = useDeferredValue(plain(wanted));
  const [upload, setUpload] = useState<"photo" | "file" | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [mode, setMode] = useState<{ book: Book; from?: HTMLElement } | null>(null);
  const [manage, setManage] = useState(false);
  const [help, setHelp] = useState(false);

  // «Добавить книгу» from another page opens the same sheet once.
  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get("add") !== "1" || !profile) return;
    params.delete("add");
    setTab("mine"); setUpload("photo");
    navigate("/library?" + params.toString(), { replace: true });
  }, [search, profile, navigate]);
  // A book can be added from another tab or another phone.
  useEffect(() => {
    const back = () => { if (!document.hidden) void reload(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [reload]);
  // The classic starter tales stand on the shelf by themselves: there is no «загрузить» to find and press.
  const stocked = useRef(false);
  useEffect(() => {
    if (!user || !books || stocked.current || starterTalesShown(books, language)) return;
    stocked.current = true;
    const key = "bookser.path.starters." + user.uid;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch { return; }
    void installStarterLibrary(user.uid).then(count => { if (count) void reload(); }).catch(() => { try { localStorage.removeItem(key); } catch { /* Next visit. */ } });
  }, [user, books, language, reload]);

  const entries = useMemo<Entry[] | null>(() => {
    if (!books || !profile || !sessions) return null;
    return startedCopies(books, sessions).map(book => {
      const mine = sessions.filter(s => s.bookId === book.id), going = mine.find(s => !s.completed && (s.wordsRead > 0 || s.currentPage > 0));
      const band = bandForBook(book);
      return { book, band, block: pickBlockReason(readerAge(profile.age), band, profile.lastBookFit), science: topicForBook(book) === "science", own: isOwnBook(book),
        open: going ? going.updatedAt : 0, done: mine.some(s => s.completed) };
    });
  }, [books, profile, sessions]);
  useEffect(() => {
    const entry = added ? entries?.find(e => e.book.id === added) : undefined;
    if (entry) { setAdded(null); setMode({ book: entry.book }); }
  }, [added, entries]);

  if (unavailable) return <ReaderUnavailable />;
  if (!user || !profile) return <Opening />;
  const mineBand = AGE_BANDS.indexOf(bandForAge(readerAge(profile.age)));
  const at = (e: Entry) => AGE_BANDS.indexOf(e.band) - mineBand;
  // New tales first, read ones after them, and the nearest age before a distant one.
  const order = (a: Entry, b: Entry) => Number(a.done) - Number(b.done) || Math.abs(at(a)) - Math.abs(at(b)) || a.book.title.localeCompare(b.book.title, language);
  const list = (entries ?? []).filter(e => tab === "mine" ? e.own : !e.own && e.science === (tab === "science"));
  const found = query ? (entries ?? []).filter(e => plain(e.book.title).includes(query)).sort(order) : null;
  const going = tab === "mine" ? [] : list.filter(e => e.open).sort((a, b) => b.open - a.open), rest = list.filter(e => !going.includes(e));
  const sections: { id: string; title: string; items: Entry[] }[] = found ? [{ id: "found", title: "", items: found }]
    : tab === "mine" ? [{ id: "mine", title: "", items: list.sort((a, b) => b.book.createdAt - a.book.createdAt) }]
    : [{ id: "going", title: t.shelf.started, items: going }, { id: "you", title: t.shelf.forYou, items: rest.filter(e => at(e) === 0).sort(order) },
      { id: "harder", title: t.shelf.harder, items: rest.filter(e => at(e) > 0).sort(order) }, { id: "easier", title: t.shelf.easier, items: rest.filter(e => at(e) < 0).sort(order) }].filter(s => s.items.length);
  const q = "?profile=" + encodeURIComponent(profile.id), who = () => navigate("/profiles?from=" + encodeURIComponent(profile.id));
  const level = levelFor(xpFor(profile)).level, seen = loadWardrobe(profile.id, 99).seen;
  const own = (books ?? []).filter(isOwnBook), my = myBooksCopy[language], c = LIBRARY_COPY[language];

  const open = (entry: Entry, card?: HTMLElement) => {
    if (entry.own) { setMode({ book: entry.book, from: card }); return; }
    if (entry.block) { toast({ icon: "📘", title: c.chooseAge, description: PICK_BLOCK_MESSAGE[entry.block][language] }); return; }
    expandInto(card?.querySelector<HTMLElement>(".book-jacket") ?? card, () => navigate(`/read/${encodeURIComponent(entry.book.id)}${q}`));
  };
  const rename = async (book: Book) => {
    const title = prompt(my.renameLabel, book.title)?.trim();
    if (!title || title === book.title) return;
    try { await renameCustomBook(book.id, title); toast({ icon: "✏️", title: my.renamed }); void reload(); } catch { toast({ icon: "⚠️", title: c.failed, description: c.connection }); }
  };
  const remove = async (book: Book) => {
    if (!confirm(my.confirmDelete(book.title))) return;
    try { await deleteCustomBook(book.id); toast({ icon: "🗑️", title: c.removed }); void reload(); } catch { toast({ icon: "⚠️", title: c.failed, description: c.connection }); }
  };

  return <main className="wy wy-place wy-books" lang={language}>
    <PlaceTop back={() => navigate("/home" + q)} profile={profile} coins={profile.coins ?? 0} onWho={who} />
    <div className="wy-page">
      <h1>{t.shelf.title}</h1>
      <div className="wy-tools"><div className="wy-find">
        <label className="wy-search"><Search size={22} strokeWidth={2.5} aria-hidden="true" />
          <input type="search" value={wanted} placeholder={t.shelf.search} aria-label={t.shelf.search} enterKeyHint="search" autoComplete="off" onChange={event => setWanted(event.target.value)}
            onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
          {wanted && <button type="button" aria-label={t.shelf.clear} onClick={() => setWanted("")}><X size={20} strokeWidth={3} aria-hidden="true" /></button>}
        </label>
        <LanguagePills />
      </div>
      <div className="wy-tabs" role="tablist" aria-label={t.books}>
        {([["tales", t.shelf.tales], ["science", t.shelf.science], ["mine", t.shelf.mine]] as const).map(([id, name]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id && !found} onClick={() => setTab(id)}>{name}</button>)}
      </div></div>
      {failed && !entries && <div className="wy-empty" role="status"><p>{t.offline}</p><button type="button" className="wy-gold" onClick={() => void reload()}>{t.retry}</button></div>}
      {!entries && !failed && <ul className="wy-grid" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <li key={i} className="wy-card wy-ghost"><i /><b /><b /></li>)}</ul>}
      {/* With books of its own on the shelf, a family sees them first: adding one more takes a single row. */}
      {tab === "mine" && !found && entries && <div className="wy-add" data-more={list.length > 0 || undefined}>
        {!list.length && <RoundBookser skin={wornSkin(profile.id)} />}
        <div><h2>{list.length ? t.shelf.more : t.shelf.ownTitle}</h2>{!list.length && <p>{t.shelf.ownHint}</p>}</div>
        <span className="wy-ways">
          <button type="button" className="wy-big add-book" onClick={() => setUpload("photo")}><Camera size={24} strokeWidth={2.4} aria-hidden="true" />{list.length ? t.shelf.photoShort : t.shelf.photo}</button>
          <button type="button" className="wy-big add-file" onClick={() => setUpload("file")}><FileText size={24} strokeWidth={2.4} aria-hidden="true" />{list.length ? "PDF" : t.shelf.pdf}</button>
        </span>
      </div>}
      {found && !found.length && <div className="wy-empty" role="status"><RoundBookser mood="curious" skin={wornSkin(profile.id)} /><h2>{t.shelf.none}</h2><p>{t.shelf.noneHint}</p></div>}
      {entries && !found && tab !== "mine" && !sections.length && <div className="wy-empty" role="status"><h2>{t.shelf.soon}</h2></div>}
      <IllustrationAgeProvider value={readerIllustrationBand(profile.age)}>
        {sections.map(section => <section key={section.id} aria-label={section.title || t.books}>
          {section.title && <h2>{section.title}</h2>}
          <ul className="wy-grid">{section.items.map(entry => <TaleCard key={entry.book.id} entry={entry} onOpen={open} />)}</ul>
        </section>)}
      </IllustrationAgeProvider>
      <div className="wy-more">
        {tab !== "mine" && entries && <button type="button" className="wy-link" onClick={() => setHelp(true)}><Sparkles size={20} aria-hidden="true" />{t.shelf.help}</button>}
        {tab === "mine" && own.length > 0 && <button type="button" className="wy-link own-books" onClick={() => setManage(true)}><LockKeyhole size={18} aria-hidden="true" />{t.shelf.manage}</button>}
      </div>
    </div>
    <MenuWithTour place="books" profileId={profile.id} skin={wornSkin(profile.id)} fresh={gifts.some(g => g.level > seen && g.level <= level)} onReselect={() => setTab("tales")} />

    <OwnTaleDialog uid={user.uid} open={!!upload} start={upload ?? undefined} onClose={() => setUpload(null)} onCreated={id => { setTab("mine"); setAdded(id); void reload(); }} />
    {mode && <ReadModeChooser book={mode.book} profileId={profile.id} from={mode.from} closeLabel={t.close} onClose={() => setMode(null)} />}
    {help && <BookGuideDialog key={language} open uid={user.uid} books={books ?? []} profile={profile} language={language}
      readIds={(sessions ?? []).filter(s => s.completed).map(s => s.bookId)} readTitles={(sessions ?? []).filter(s => s.completed).map(s => s.bookTitle)}
      onClose={() => setHelp(false)} onPick={id => { setHelp(false); navigate(`/read/${encodeURIComponent(id)}${q}`); }}
      onBookAdded={async () => { setHelp(false); await reload(); toast({ icon: "📚", title: c.added }); }} />}
    {manage && <RoomSheet returnFocus=".own-books" title={c.own} onClose={() => setManage(false)} className="own-books-sheet space-y-4">
      <div className="sheet-toolbar"><h2 className="font-display font-extrabold text-xl text-ink dark:text-white">{c.own}</h2><CloseButton label={t.close} onClick={() => setManage(false)} /></div>
      <p className="text-sm text-ink-faint">{c.warning}</p>
      <ul className="own-books-list">{own.map(book => <li key={book.id}>
        <BookJacket book={book} sizes="56px" /><span className="own-book-title">{book.title}<small>{t.shelf.pages(book.pages.length)}</small></span>
        <button className="book-delete" onClick={() => void rename(book)} aria-label={my.rename + ": " + book.title}><PencilLine size={20} strokeWidth={2.2} aria-hidden="true" /></button>
        <button className="book-delete" onClick={() => void remove(book)} aria-label={c.remove + ": " + book.title}><Trash2 size={20} strokeWidth={2.2} aria-hidden="true" /></button>
      </li>)}</ul>
    </RoomSheet>}
  </main>;
}

function TaleCard({ entry, onOpen }: { entry: Entry; onOpen: (entry: Entry, card?: HTMLElement) => void }) {
  const { language, t } = usePath();
  const card = useRef<HTMLLIElement>(null);
  const { book, band, done, open } = entry;
  return <li ref={card} className="wy-card" data-book-id={book.id} data-done={done || undefined}>
    <button type="button" className="wy-card-open" onClick={() => onOpen(entry, card.current ?? undefined)}>
      <span className="wy-cover"><BookJacket book={book} sizes="(min-width: 1100px) 16rem, (min-width: 700px) 30vw, 46vw" />{done && <i className="wy-done" title={t.shelf.done}><Check size={19} strokeWidth={3.4} aria-hidden="true" /></i>}</span>
      <strong lang={book.language}>{book.title}</strong>
      <small><b>{BAND_LABEL[band][language]}</b>{t.shelf.pages(book.pages.length)}</small>
      <span className="wy-act" data-quiet={done && !open || undefined}>{open ? <BookOpen size={19} strokeWidth={2.6} aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}{open ? t.shelf.go : done ? t.shelf.again : t.shelf.read}</span>
    </button>
  </li>;
}
