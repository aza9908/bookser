/**
 * A handful of coins flies to the wallet from where it was earned: the words of a page just read (one coin from a
 * word, twelve at most), or the sum on the finish screen. Transform and opacity only, gone in about a second.
 */
const COIN = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><circle cx="16" cy="16" r="14.5" fill="#f2c14e" stroke="#7a4a10" stroke-width="1.6"/><circle cx="16" cy="16" r="10" fill="none" stroke="#c88a26" stroke-width="1.4"/><path d="M16 10.500v11M10.500 16h11" stroke="#9a5f12" stroke-width="2.600" stroke-linecap="round"/><path d="M8 11a10 10 0 0 1 8-5" stroke="#fff3b0" stroke-width="2.200" stroke-linecap="round" fill="none"/></svg>`;

export function coinRain(from: Element | Element[] | null, to: Element | null, amount: number): () => void {
  if (!to || amount <= 0 || typeof to.animate !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const places = (Array.isArray(from) ? from : from ? [from] : []).map(el => el.getBoundingClientRect()).filter(box => box.width > 0);
  if (!places.length) return () => {};
  const b = to.getBoundingClientRect(), words = Array.isArray(from);
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.className = "wy-rain";
  document.body.append(layer);
  const count = words ? Math.min(12, places.length, amount) : Math.min(12, Math.max(5, Math.round(amount / 8)));
  let last: Animation | undefined;
  for (let i = 0; i < count; i++) {
    const coin = document.createElement("span");
    coin.innerHTML = COIN;
    // In reading order. A word scrolled out of sight sends its coin from the nearest edge of the page.
    const a = places[Math.floor(i * places.length / count)];
    // As large as the letters it came from: 28 px on a phone, up to 42 on a wide screen.
    const k = words ? Math.max(1, Math.min(1.5, a.height * .62 / 28)) : 1;
    const x = a.left + a.width * (words ? .5 : .18 + .64 * Math.random()) - 14;
    const y = Math.max(b.bottom + 6, Math.min(a.top + a.height * .4 - 14, innerHeight - 150));
    const dx = b.left + b.width / 2 - 14 - x, dy = b.top + b.height * .4 - 14 - y, side = (words ? 12 : 34) * (1 - 2 * Math.random());
    coin.style.transform = `translate(${x}px, ${y}px)`;
    layer.append(coin);
    last = coin.animate([
      { transform: `translate(${x}px, ${y}px) scale(${.3 * k})`, opacity: 0 },
      { transform: `translate(${x + side}px, ${y - 34}px) scale(${1.16 * k})`, opacity: 1, offset: .3 },
      { transform: `translate(${x + dx}px, ${y + dy}px) scale(${.8 * k})`, opacity: 1, offset: .93 },
      { transform: `translate(${x + dx}px, ${y + dy}px) scale(${.4 * k})`, opacity: 0 },
    ], { duration: 680, delay: i * (words ? 36 : 48), easing: "cubic-bezier(.4, .1, .5, 1)", fill: "both" });
  }
  const clear = () => layer.remove();
  if (last) last.onfinish = clear;
  const timer = window.setTimeout(clear, 2500);
  return () => { window.clearTimeout(timer); clear(); };
}
