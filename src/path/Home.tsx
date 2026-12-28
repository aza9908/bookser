/** Home: Bookser by the fire, the tale that waits, one big button. Everything else is one tap away in the menu. */
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Mic } from "lucide-react";
import { useLocation, useSearch } from "wouter";
import "@/shyrak/shyrak.css";
import "@/shyrak/art.css";
import { BookJacket } from "@/components/BookJacket";
import { IllustrationAgeProvider } from "@/components/IllustrationAge";
import { ReaderUnavailable, useReader } from "@/components/ChildShell";
import { ReadModeChooser } from "@/components/MyBooks";
import { useToast } from "@/components/Toast";
import { useShyraqChat } from "@/components/ShyraqChat";
import { useAuth } from "@/hooks/useAuth";
import { useGuideVoice } from "@/hooks/useGuideVoice";
import { useShelfBooks } from "@/hooks/useShelfBooks";
import { readerIllustrationBand } from "@/lib/ageIllustrations";
import { LIBRARY_COPY } from "@/lib/childCopy";
import { dailyGoalMinutes, dayKey, liveStreak, readingPath, readToday } from "@/lib/childHome";
import { startedCopies } from "@/lib/libraryDedupe";
import { isOwnBook } from "@/lib/myBooks";
import { PICK_BLOCK_MESSAGE } from "@/lib/readingLevel";
import type { Book } from "@/lib/types";
import { SHYRAK_ASSETS } from "@/shyrak/assets";
import { FlameFinery } from "@/shyrak/FlameFinery";
import { gifts, loadWardrobe, wearable } from "@/shyrak/flameGifts";
import { ForestScene } from "@/shyrak/ForestScene";
import { saveSoundWanted, setFire, soundWanted } from "@/shyrak/fireSound";
import { levelFor, readingLight, xpFor } from "@/shyrak/progress";
import { ShyrakSprite } from "@/shyrak/ShyrakSprite";
import { wornSkin } from "@/shyrak/state";
import { FlameIcon, Hourglass, RoundButton } from "@/shyrak/ui";
import { Opening, PlaceTop, usePath } from "./parts";
import { MenuWithTour } from "./Tour";
import "./places.css";

export default function HomePage() {
  const profileId = new URLSearchParams(useSearch()).get("profile") ?? "";
  return <Fire key={profileId} profileId={profileId} />;
}

function Fire({ profileId }: { profileId: string }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const { profile, sessions, unavailable } = useReader(profileId);
  const { language, t } = usePath();
  const toast = useToast();
  const { books: shelf, unavailable: failed } = useShelfBooks(user?.uid, language);
  const books = shelf ?? (failed ? [] : null);
  const editions = useMemo(() => books && sessions ? startedCopies(books, sessions) : books, [books, sessions]);
  const path = useMemo(() => profile && editions && sessions
    ? readingPath({ books: editions, sessions: sessions.filter(s => s.language === language), profile, missionBookId: null }) : null, [editions, sessions, profile, language]);
  const byId = useMemo(() => new Map((books ?? []).flatMap(book => [book, ...(book.copies ?? [])]).map(book => [book.id, book])), [books]);
  const current = path?.find(node => node.state === "current") ?? null;
  const voice = useGuideVoice();
  const chat = useShyraqChat({ language, profileId, readingLight: readingLight(profile?.totalWords), voice, title: current?.reason === "open" ? current.title : undefined });
  const [sound, setSound] = useState(soundWanted);
  const [touched, setTouched] = useState(false);
  const [chooser, setChooser] = useState<Book | null>(null);
  // The fire plays only after a first tap, only here, and never while a microphone may be open.
  const hold = chat.active || voice.playing;
  useEffect(() => { if (touched) void setFire(sound && !hold); }, [touched, sound, hold]);
  useEffect(() => () => { void setFire(false); }, []);
  useEffect(() => {
    const first = () => setTouched(true);
    window.addEventListener("pointerdown", first, { once: true, capture: true });
    window.addEventListener("keydown", first, { once: true, capture: true });
    return () => { window.removeEventListener("pointerdown", first, true); window.removeEventListener("keydown", first, true); };
  }, []);

  if (unavailable) return <ReaderUnavailable />;
  if (!profile || !sessions) return <Opening />;
  const now = new Date(), today = readToday(sessions, dayKey(now)), goal = dailyGoalMinutes(profile.age), streak = liveStreak(profile, now);
  const level = levelFor(xpFor(profile)), skin = wornSkin(profileId), wardrobe = loadWardrobe(profileId, 99);
  const outfit = wearable(wardrobe.outfit, level.level), fresh = gifts.some(g => g.level > wardrobe.seen && g.level <= level.level);
  const book = current ? byId.get(current.bookId) : undefined;
  const session = current ? sessions.find(s => s.bookId === current.bookId && !s.completed && (s.wordsRead > 0 || s.currentPage > 0)) : undefined;
  const page = Math.min(Math.max(0, session?.currentPage ?? 0), Math.max(0, (book?.pages.length ?? 1) - 1));
  const query = "?profile=" + encodeURIComponent(profile.id);
  const read = () => {
    if (!current || !book) { navigate("/library" + query); return; }
    if (isOwnBook(book)) { setChooser(book); return; }
    if (current.block) { toast({ icon: "📘", title: LIBRARY_COPY[language].chooseAge, description: PICK_BLOCK_MESSAGE[current.block][language] }); navigate("/library" + query); return; }
    void setFire(false);
    navigate(`/read/${encodeURIComponent(book.id)}${query}`);
  };
  const allRead = !!current && !session && sessions.some(s => s.bookId === current.bookId && s.completed);
  const toggleSound = () => { setTouched(true); setSound(on => { saveSoundWanted(!on); return !on; }); };
  const who = () => navigate("/profiles?from=" + encodeURIComponent(profile.id));

  return <main className="wy wy-place wy-home" lang={language}>
    <PlaceTop back={who} profile={profile} coins={profile.coins ?? 0} onWho={who} />
    <div className="wy-home-body">
      <section className="wy-scene" aria-label="Bookser">
        <ForestScene readingLight={readingLight(profile.totalWords)} label={t.fire.talk} onMascot={chat.open} media={SHYRAK_ASSETS.forest}
          finery={(outfit.charm || outfit.glow) && <FlameFinery outfit={outfit} />}
          mascot={<ShyrakSprite skin={skin} mood={chat.active ? "listen" : today.minutes >= goal ? "celebrate" : "hello"} />} />
        <div className="wy-scene-tools">
          <RoundButton icon="talk" label={t.fire.talk} onClick={chat.open} />
          <RoundButton icon={sound ? "music" : "music-off"} label={sound ? t.fire.fireOff : t.fire.fireOn} pressed={sound} onClick={toggleSound} />
        </div>
      </section>
      <section className="wy-now">
        <div className="wy-says"><FlameIcon /><span>{session ? t.fire.again : allRead ? t.fire.all : t.fire.fresh}</span></div>
        {path === null ? <span className="wy-wait" role="status" aria-label={t.wait} />
          : current && book ? <button type="button" className="wy-tale-now" onClick={read}>
            <IllustrationAgeProvider value={readerIllustrationBand(profile.age)}><BookJacket book={book} sizes="(min-width: 860px) and (orientation: landscape) 34rem, 11rem" /></IllustrationAgeProvider>
            <span><strong lang={book.language}>{current.title}</strong><small>{session ? t.fire.page(page + 1, book.pages.length) : t.fire.pages(book.pages.length)}</small></span>
          </button> : null}
        <button type="button" className="wy-big wy-call wy-read" onClick={read}>
          {current && book ? <><Mic size={26} strokeWidth={2.4} aria-hidden="true" />{session ? t.fire.more : t.fire.read}</> : <>{t.fire.choose}<ChevronRight size={26} strokeWidth={3} aria-hidden="true" /></>}
        </button>
        <button type="button" className="wy-today" aria-label={`${t.fire.success}. ${t.fire.today}: ${t.fire.minutes(today.minutes, goal)}. ${t.fire.streak}: ${t.fire.days(streak)}`} onClick={() => navigate("/progress" + query)}>
          <span aria-hidden="true"><Hourglass /><span><small>{t.fire.today}</small><b>{t.fire.minutes(Math.min(999, today.minutes), goal)}</b></span></span>
          <span aria-hidden="true"><FlameIcon lit={streak > 0} /><span><small>{t.fire.streak}</small><b>{t.fire.days(streak)}</b></span></span>
        </button>
      </section>
    </div>
    <MenuWithTour place="home" profileId={profile.id} skin={skin} fresh={fresh} />
    {chat.sheet}
    {chooser && <ReadModeChooser book={chooser} profileId={profile.id} closeLabel={t.close} onClose={() => setChooser(null)} />}
  </main>;
}
