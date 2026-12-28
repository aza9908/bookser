/** A handful of coins flies from the sum to the wallet. Transform and opacity only, gone in about a second. */
const COIN = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><circle cx="16" cy="16" r="14.5" fill="#f2c14e" stroke="#7a4a10" stroke-width="1.6"/><circle cx="16" cy="16" r="10" fill="none" stroke="#c88a26" stroke-width="1.4"/><path d="M16 10.500v11M10.500 16h11" stroke="#9a5f12" stroke-width="2.600" stroke-linecap="round"/><path d="M8 11a10 10 0 0 1 8-5" stroke="#fff3b0" stroke-width="2.200" stroke-linecap="round" fill="none"/></svg>`;

export function coinRain(from: Element | null, to: Element | null, amount: number): () => void {
  if (!from || !to || amount <= 0 || typeof from.animate !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.className = "wy-rain";
  document.body.append(layer);
  const count = Math.min(12, Math.max(5, Math.round(amount / 8)));
  let last: Animation | undefined;
  for (let i = 0; i < count; i++) {
    const coin = document.createElement("span");
    coin.innerHTML = COIN;
    const x = a.left + a.width * (.18 + .64 * Math.random()) - 14, y = a.top + a.height * .4 - 14;
    const dx = b.left + b.width / 2 - 14 - x, dy = b.top + b.height * .4 - 14 - y, side = 34 - Math.random() * 68;
    coin.style.transform = `translate(${x}px, ${y}px)`;
    layer.append(coin);
    last = coin.animate([
      { transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 0 },
      { transform: `translate(${x + side}px, ${y - 34}px) scale(1.16)`, opacity: 1, offset: .3 },
      { transform: `translate(${x + dx}px, ${y + dy}px) scale(.8)`, opacity: 1, offset: .93 },
      { transform: `translate(${x + dx}px, ${y + dy}px) scale(.4)`, opacity: 0 },
    ], { duration: 680, delay: i * 48, easing: "cubic-bezier(.4, .1, .5, 1)", fill: "both" });
  }
  const clear = () => layer.remove();
  if (last) last.onfinish = clear;
  const timer = window.setTimeout(clear, 2500);
  return () => { window.clearTimeout(timer); clear(); };
}
