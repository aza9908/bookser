/** One screen, one button: a parent signs in with Google, Apple or Telegram, or tries Bookser as a guest. */
import { useEffect, useRef, useState } from "react";
import { AppleMark, GoogleMark, TelegramMark } from "@/components/ProviderButtons";
import type { useAuth } from "@/hooks/useAuth";
import { useAppleSignIn } from "@/hooks/useAppleSignIn";
import { prepareWebSignIn } from "@/lib/firebase";
import { keepGuest, packGuest } from "@/lib/guestReader";
import { prepareTelegram, providerOrder, TELEGRAM_BOT_ID } from "@/lib/parentSignIn";
import { isNativeApp } from "@/lib/platform";
import { PROFILE_COPY } from "@/lib/profileCopy";
import { Coin } from "@/shyrak/ui";
import { LanguagePills, Night, Split, usePath } from "./parts";

type Auth = ReturnType<typeof useAuth>;

/** The provider buttons. A guest's coins are read first, so that signing in can never leave them behind. */
export function Providers({ auth, guestProfile }: { auth: Auth; guestProfile?: string }) {
  const { language } = usePath();
  const apple = useAppleSignIn();
  const { user, login } = auth;
  const guest = user?.isAnonymous ? user.uid : null;
  const [packed, setPacked] = useState(!guest);
  useEffect(() => { prepareWebSignIn(); }, []);
  useEffect(() => {
    if (!guest) { setPacked(true); return; }
    let active = true, timer = 0;
    const read = () => void packGuest(guest, guestProfile).then(reader => {
      if (!active) return;
      keepGuest(reader);
      setPacked(true);
    }, () => { if (active) timer = window.setTimeout(read, 2000); });
    read();
    return () => { active = false; window.clearTimeout(timer); };
  }, [guest, guestProfile]);
  const providerBusy = ("providerBusy" in auth ? auth.providerBusy : auth.loading || auth.busy) || !packed;
  const telegramBusy = auth.loading || auth.busy || !packed;
  const names = PROFILE_COPY[language];
  return <>
    {providerOrder(apple).map(provider => <button key={provider} type="button" className="wy-plain" data-provider={provider} disabled={providerBusy}
      onClick={() => void login(provider)}>{provider === "apple" ? <AppleMark /> : <GoogleMark />}{names[provider]}</button>)}
    {!isNativeApp && TELEGRAM_BOT_ID > 0 && <button type="button" className="wy-plain" data-provider="telegram" disabled={telegramBusy}
      onFocus={prepareTelegram} onPointerEnter={prepareTelegram} onPointerDown={prepareTelegram} onClick={() => void login("telegram")}>
      <TelegramMark />{{ ru: "Войти через Telegram", kk: "Telegram арқылы кіру", en: "Sign in with Telegram" }[language]}
    </button>}
  </>;
}

/**
 * `reason`: "start" is the front door, "parents" is a guest who opened the parent area,
 * "coins" is the one offer to keep a guest's coins after the first tale.
 */
export function SignIn({ auth, reason = "start", guestProfile, coins = 0, onBack, onGuest }: {
  auth: Auth; reason?: "start" | "parents" | "coins"; guestProfile?: string; coins?: number; onBack?: () => void; onGuest: () => void;
}) {
  const { t } = usePath();
  const busy = auth.loading || auth.busy;
  const title = useRef<HTMLHeadingElement>(null);
  const [head, hint] = reason === "coins" ? [t.save1.title, t.save1.hint] : reason === "parents" ? [t.signIn.parents, t.signIn.parentsHint] : [t.signIn.title, t.signIn.hint];
  return <Split label="wy-sign-in" back={onBack} top={<div className="wy-right"><LanguagePills /></div>} center={reason === "coins"}
    scene={<Night mood={reason === "coins" ? "celebrate" : "hello"} />}>
    {reason === "coins" && coins > 0 && <p className="wy-sum" aria-label={t.coins(coins)}><Coin size={52} />{coins}</p>}
    <h1 id="wy-sign-in" ref={title}>{head}</h1>
    <p className="wy-soft">{hint}</p>
    <Providers auth={auth} guestProfile={guestProfile} />
    {auth.error && <p className="wy-error" role="alert">{auth.error}</p>}
    <button type="button" className="wy-link" disabled={busy} onClick={onGuest}>{reason === "coins" ? t.later : reason === "parents" ? t.back : t.signIn.guest}</button>
    {"signingIn" in auth && auth.signingIn && <p className="wy-sr" role="status">{t.wait}</p>}
  </Split>;
}
