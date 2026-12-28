/** The book scrolls between the toolbar and the reading controls. All commands,
 * guide feedback and credit still come from ReadingPage, as in the classic reader. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Ellipsis, Square, Volume2, X } from "lucide-react";
import "./shyrak.css";
import "./reader.css";
import "./art.css";
import { useGuidePreferences } from "@/components/GuidePreferences";
import { ReaderMore } from "./ReaderMore";
import { revealWord } from "@/lib/readerViewport";
import { useDarkAppearance, setDarkAppearance } from "@/components/ThemeToggle";
import "./light.css";
import type { ReaderCopy } from "@/lib/readerCopy";
import type { Book, ChildProfile, Language } from "@/lib/types";
import { SHYRAK_COPY } from "./copy";
import { SHYRAK_ASSETS } from "./assets";
import { CoinMedallion, FlameIcon } from "./ui";
import { Back } from "@/path/parts";
import { PATH_COPY } from "@/path/copy";
import "@/path/reader.css";

export interface ReaderEls {
  mission: ReactNode; surface: ReactNode; gloss: ReactNode; scene: ReactNode; guide: ReactNode;
  rewards: ReactNode; pageNav: ReactNode; status: ReactNode; go: ReactNode; pause: ReactNode; tools: ReactNode;
}

export interface ShyrakReaderProps {
  els: ReaderEls;
  book: Book; profile: ChildProfile; page: number; coins: number; percent: number;
  finished: boolean; listening: boolean; starting: boolean;
  ui: ReaderCopy; guideLanguage: Language;
  fontSize: number; adjustType: (delta: number) => void;
  back: () => void; talk?: () => void; listen?: () => void; stopListening: () => void; narrating: boolean; restart?: () => void; prev: () => void; next: () => void; pageReady: boolean;
  showSource?: () => void;
  readingLight?: number;
}

export function ShyrakReaderLayout(p: ShyrakReaderProps) {
  const prefs = useGuidePreferences();
  const dark = useDarkAppearance();
  const c = SHYRAK_COPY[p.guideLanguage] ?? SHYRAK_COPY.ru;
  const [more, setMore] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  // The page scrolls as a whole on phones, the text column on wide screens.
  useLayoutEffect(() => {
    if (pageRef.current) pageRef.current.scrollTop = 0;
    if (textRef.current) textRef.current.scrollTop = 0;
    setMore(false);
  }, [p.book.id, p.page]);
  // Measure the free book area after safe insets, controls and translated prompts.
  // This also works in iOS WebViews without dynamic viewport units or subgrid.
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page || p.finished) return;
    let frame = 0;
    const fit = () => {
      const height = page.clientHeight;
      if (!height) return;
      page.style.setProperty("--book-space", height + "px");
      page.style.setProperty("--line-space", Math.ceil(p.fontSize * 1.75) + "px");
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const current = page.querySelector<HTMLElement>(".reading-canvas .word-narrated")
          ?? page.querySelector<HTMLElement>(".reading-canvas .word-current");
        if (current) revealWord(current);
      });
    };
    fit();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(page);
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [p.book.id, p.page, p.finished, p.fontSize]);
  const closeMore = () => {
    setMore(false);
    toggleRef.current?.focus({ preventScroll: true });
  };
  // «Ещё» closes when reading starts and on a tap outside it.
  useEffect(() => { if (p.listening) setMore(false); }, [p.listening]);
  useEffect(() => {
    if (!more) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !moreRef.current?.contains(target) && !(target as Element).closest?.("[role=dialog], .room-sheet")) setMore(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      closeMore();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [more]);

  const last = p.page === p.book.pages.length - 1;

  const light = Math.max(0, Math.min(1, p.readingLight ?? 0));
  const touch = useRef<{ x: number; y: number } | null>(null);
  const nextLabel = last ? p.ui.finish : p.pageReady ? p.ui.next : p.ui.unchecked;
  return <div className="sh-reader-frame" data-starting={p.starting || undefined}>
    <header className="sh-hud sh-reader-hud" lang={p.guideLanguage}>
      <Back onClick={p.back} />
      <div className="sh-reader-title">
        <h1 lang={p.book.language} title={p.book.title}>{p.book.title}</h1>
        <span className="reader-page-caption" aria-live="polite">{c.pageOf(p.page + 1, p.book.pages.length)}</span>
      </div>
      <CoinMedallion coins={p.coins} label={c.coins(p.coins)} language={p.guideLanguage} />
      <div role="progressbar" aria-label={p.ui.progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent}
        aria-valuetext={p.ui.progressText(p.percent, p.page + 1, p.book.pages.length)} className="sh-reader-progress">
        <i style={{ transform: `scaleX(${Math.max(0, Math.min(100, p.percent)) / 100})` }} />
      </div>
    </header>

    <main className="reader-page sh-reader-page" id="reader-passage" tabIndex={-1} ref={pageRef}
      onTouchStart={event => {
        const t = event.touches[0];
        touch.current = t && event.touches.length === 1 && !(event.target as Element).closest("button:not(.word-play), a, [role=dialog]")
          ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchCancel={() => { touch.current = null; }}
      onTouchEnd={event => {
        const start = touch.current, t = event.changedTouches[0];
        touch.current = null;
        if (!start || !t || p.listening || p.starting || p.finished) return;
        const dx = t.clientX - start.x, dy = t.clientY - start.y;
        if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * .6) return;
        if (dx < 0) p.next(); else if (p.page > 0) p.prev();
      }}>
      <div className="sh-reader-scene sh-reader-caption">
        {!p.els.scene && <img className="sh-reader-fallback" src={SHYRAK_ASSETS.forest.poster} srcSet={SHYRAK_ASSETS.forest.posterSet} sizes="100vw" alt="" decoding="async" />}
        {p.els.scene}
        {!p.finished && <nav className="sh-page-turns wy-turns" aria-label={p.ui.pages}>
        <button type="button" className="sh-edge sh-edge-prev" disabled={p.page === 0} aria-label={p.ui.prev} title={p.ui.prev} onClick={p.prev}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <button type="button" className="sh-edge sh-edge-next" data-ready={p.pageReady || undefined}
          aria-label={nextLabel} title={nextLabel} onClick={p.next}>
          <ChevronRight size={24} aria-hidden="true" />
        </button>
      </nav>}
        {p.els.rewards}
      </div>
      <div className="sh-reader-text" ref={textRef}>
        {p.els.mission}
        {p.els.surface}
        {p.els.gloss}
      </div>
    </main>

    {!p.finished && <footer className="reader-controls sh-reader-dock" aria-label={p.ui.controls} data-stay-visible={p.listening}>
      <div className="sh-reader-feedback">
        <div className="sh-reader-guide">
          <span className="sh-guide-light" style={{ filter: `drop-shadow(0 0 ${2 + 8 * light}px rgba(255,170,38,${.25 + .7 * light}))` }}>
            <FlameIcon />
          </span>
          {p.els.guide}
        </div>
        <div className="sh-reader-status">{p.els.status}</div>
      </div>
      <div className="sh-reader-actions">
        <div className="sh-more" ref={moreRef}>
          <button type="button" ref={toggleRef} className="sh-more-toggle" aria-expanded={more} aria-controls="sh-more-menu" onClick={() => setMore(open => !open)}>
            {more ? <X size={22} aria-hidden="true" /> : <Ellipsis size={22} aria-hidden="true" />}{c.more}
          </button>
          <ReaderMore open={more} close={closeMore} language={p.guideLanguage} ui={p.ui}
            title={p.book.title} bookLanguage={p.book.language} fontSize={p.fontSize} adjustType={p.adjustType}
            tools={!p.listening && p.els.tools} restart={p.restart} dark={dark} toggleTheme={() => setDarkAppearance(!dark)}
            read={() => { setMore(false); pageRef.current?.focus({ preventScroll: true }); }}
            talk={p.talk && (() => { setMore(false); p.talk?.(); })} spoken={prefs.spoken}
            toggleVoice={() => prefs.setSpoken(!prefs.spoken)} showSource={p.showSource} />
        </div>
        <div className="sh-reader-mic">
          {p.listening ? <div className="reader-live-actions">{p.els.pause}</div> : <div className="reader-command-group">{p.els.go}</div>}
        </div>
        <button type="button" className="sh-more-toggle wy-listen" disabled={!p.listen && !p.narrating} aria-pressed={p.narrating}
          onClick={() => { setMore(false); if (p.narrating) p.stopListening(); else p.listen?.(); }}>
          {p.narrating ? <Square size={20} fill="currentColor" aria-hidden="true" /> : <Volume2 size={22} aria-hidden="true" />}{p.narrating ? PATH_COPY[p.guideLanguage].page.stop : PATH_COPY[p.guideLanguage].page.listen}
        </button>
      </div>
    </footer>}

  </div>;
}
