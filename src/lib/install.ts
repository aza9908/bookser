/**
 * «Иконка на экран»: Chrome and Samsung Internet hand over their install prompt once, early, so it is caught here
 * and kept for the one row in the parent area. Safari on iPhone has no such prompt: there the row explains the two taps.
 */
import { useSyncExternalStore } from "react";
import { isNativeApp } from "./platform";

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
let waiting: InstallEvent | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(listener => listener());

if (typeof window !== "undefined" && !isNativeApp) {
  window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); waiting = event as InstallEvent; tell(); });
  window.addEventListener("appinstalled", () => { waiting = null; tell(); });
}
const standalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const iosSafari = () => (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && !/crios|fxios|edgios/i.test(navigator.userAgent);

/** "prompt": one button does it. "ios": two taps in Safari. null: installed already, or this browser cannot. */
export function useInstall(): { way: "prompt" | "ios" | null; install: () => Promise<void> } {
  const event = useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => waiting, () => null);
  const way = isNativeApp || standalone() ? null : event ? "prompt" : iosSafari() ? "ios" : null;
  return { way, install: async () => { if (!event) return; await event.prompt(); await event.userChoice; waiting = null; tell(); } };
}
