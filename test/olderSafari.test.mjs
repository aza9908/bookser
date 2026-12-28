// iPhone 6s, 7 and SE stay on iOS 15: without src/lib/olderSafari.ts the app is a blank page there.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { patchedRegExp, withoutLookbehind } from "../src/lib/olderSafari.ts";

const root = new URL("..", import.meta.url).pathname;
const files = dir => readdirSync(join(root, dir), { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(dir, entry.name)) : /\.(tsx?|mjs)$/.test(entry.name) ? [join(dir, entry.name)] : []);
/** Every expression with a lookbehind in the app and in the modules it shares with the server. */
const written = [...files("src"), ...files("server").filter(f => !f.includes("/test/"))].flatMap(file => {
  const found = [], text = readFileSync(join(root, file), "utf8");
  if (!/\(\?<[=!]/.test(text)) return found;
  const walk = node => {
    if (ts.isRegularExpressionLiteral(node) && /\(\?<[=!]/.test(node.text)) {
      const end = node.text.lastIndexOf("/");
      found.push({ file, line: text.slice(0, node.pos).split("\n").length, source: node.text.slice(1, end), flags: node.text.slice(end + 1), parent: node.parent?.getText?.() ?? "" });
    }
    node.forEachChild(walk);
  };
  walk(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
  return found;
});

test("the main file loads the help for older iPhones before anything else", () => {
  assert.match(readFileSync(join(root, "src/main.tsx"), "utf8"), /^import "\.\/lib\/olderSafari";/);
});

test("lookbehind is replaced by what Safari 15 knows", () => {
  assert.equal(withoutLookbehind(String.raw`(?<!\p{L})кот`), String.raw`(?:^|[^\p{L}])кот`);
  assert.equal(withoutLookbehind(String.raw`(?<=^|[аоу])[её]бан`), "(?:^|[аоу])[её]бан");
  assert.equal(withoutLookbehind(String.raw`(?<![аеи])б[ае]\((?<!\))`), String.raw`(?:^|[^аеи])б[ае]\((?:^|[^\)])`);
  assert.equal(withoutLookbehind(String.raw`(?<name>a)\(?<!b`), String.raw`(?<name>a)\(?<!b`);
});

test("every such expression of the app gives the same answers", () => {
  assert.ok(written.length > 30, "expressions found: " + written.length);
  let compared = 0, matched = 0;
  for (const { file, line, source, flags } of written) {
    const own = new RegExp(source, flags), old = new RegExp(withoutLookbehind(source), flags), where = `${file}:${line}`;
    assert.ok(!/\(\?<[=!]/.test(old.source), where);
    // The words of the expression itself, alone and next to letters, spaces, marks and digits.
    const words = [...new Set(source.replace(/\\p\{L\}\*?|\(\?[:=!<]+|\[\^?[^\]]*\]|\\[wsSbd][*+?]?/gu, " ").split(/[^\p{L}' -]+/u).map(w => w.trim()).filter(Boolean))];
    for (const word of words) for (const before of ["", " ", "а ", "о", "б", "x", "-", "«", "1", "қ"]) for (const after of ["", " ", "а", "!", "s"]) {
      const text = before + word + after; own.lastIndex = old.lastIndex = 0;
      const [a, b] = [own.test(text), old.test(text)]; compared++; if (a) matched++;
      // In the middle of a word one more letter is needed before «ба»: the only place where an older phone may differ.
      if (a !== b && !source.startsWith("^.{2,}")) assert.fail(`${where} «${text}»: ${a} and ${b}`);
    }
  }
  assert.ok(compared > 5000 && matched > 1000, `${compared} compared, ${matched} matched`);
});

test("the stand-in constructor behaves as RegExp and only helps where RegExp refused", () => {
  class Old extends RegExp { constructor(source, flags) { if (/\(\?<[=!]/.test(String(source))) throw new SyntaxError("invalid group specifier name"); super(source, flags); } }
  const Patched = patchedRegExp(Old);
  assert.equal(new Patched("(?<!\\p{L})кот", "u").test("скот"), false);
  assert.equal(new Patched("(?<!\\p{L})кот", "iu").test("Рыжий Кот"), true);
  assert.ok(new Patched("a") instanceof RegExp);
  assert.equal(new Patched(/x/g).flags, "g");
  assert.throws(() => new Patched("("), SyntaxError);
});
