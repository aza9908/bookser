/**
 * iPhone 6s, 7 and the first SE stay on iOS 15; this file, the first import of main.tsx, gives them what the app
 * cannot open without. Newer browsers are left alone.
 *
 * Lookbehind (Safari 16.4): one such expression anywhere in the bundle, and the whole app is a blank page. The build
 * writes these literals as `new RegExp("…")`, and here that constructor takes the nearest expression those phones
 * know. For .test() the answers are the same: «not after a letter» is «at the start or after something else».
 */
export function withoutLookbehind(source: string): string {
  let out = "";
  for (let i = 0; i < source.length;) {
    if (source[i] === "\\") { out += source.slice(i, i + 2); i += 2; continue; }
    const not = source.startsWith("(?<!", i);
    if (!not && !source.startsWith("(?<=", i)) { out += source[i++]; continue; }
    let end = i + 4, set = false;
    for (let depth = 1; end < source.length && depth; end++) {
      const ch = source[end];
      if (ch === "\\") end++;
      else if (set) set = ch !== "]";
      else if (ch === "[") set = true;
      else if (ch === "(") depth++;
      else if (ch === ")") depth--;
    }
    const inside = source.slice(i + 4, end - 1);
    out += not ? `(?:^|[^${/^\[[^^]/.test(inside) ? inside.slice(1, -1) : inside}])` : `(?:${inside})`;
    i = end;
  }
  return out;
}

/** The constructor for a browser without lookbehind. */
export function patchedRegExp(Native: RegExpConstructor): RegExpConstructor {
  const make = <T>(args: unknown[], build: (args: unknown[]) => T): T => {
    try { return build(args); } catch (error) {
      if (typeof args[0] !== "string" || !args[0].includes("(?<")) throw error;
      return build([withoutLookbehind(args[0]), ...args.slice(1)]);
    }
  };
  return new Proxy(Native, {
    construct: (target, args, self) => make(args, a => Reflect.construct(target, a, self) as RegExp),
    apply: (target, self, args) => make(args, a => Reflect.apply(target, self, a) as RegExp),
  });
}

function hasLookbehind() {
  try { return new RegExp("(?<!a)b").test("b"); } catch { return false; }
}
if (!hasLookbehind()) globalThis.RegExp = patchedRegExp(RegExp);

// Small things of iOS 15.4 and, for the time limit of a request, 16.0.
const fill = (on: object | undefined, name: string, value: unknown) => {
  if (on && !(name in on)) Object.defineProperty(on, name, { value, configurable: true, writable: true });
};
function at(this: ArrayLike<unknown>, index: number) { const i = Math.trunc(index) || 0; return this[i < 0 ? this.length + i : i]; }
fill(Array.prototype, "at", at);
fill(String.prototype, "at", at);
fill(Object, "hasOwn", (object: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(object, key));
fill(globalThis.crypto, "randomUUID", () => {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte, i) => (i === 6 ? byte & 15 | 64 : i === 8 ? byte & 63 | 128 : byte).toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
});
fill(globalThis.AbortSignal, "timeout", (ms: number) => {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  return stop.signal;
});
