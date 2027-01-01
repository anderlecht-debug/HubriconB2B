// No file uses a name it never defines (scripts/fast/names.mjs): a missed import fails here, not on the screen it draws.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { namesMissing } from "./names.mjs";

const missing = (js) => namesMissing(js).map((x) => x.name);

test("a name used and never defined is found, wherever it is used", () => {
  assert.deepEqual(namesMissing('import { a } from "./a.js";\nconst f = (x) => `${a(x)} ${BY_AI}`;'), [{ name: "BY_AI", line: 2 }]);
  assert.deepEqual(missing("export const f = (x) => (x ? gone : { gone: 1, kept });"), ["gone", "kept"]);
  assert.deepEqual(missing("function f() { return lost(/\\/(lost2)/, 'lost3') / 2; } // lost4"), ["lost"]);
});

test("what is defined, however it is, is not", () => {
  assert.deepEqual(missing('import x, { y as z } from "m"; const { a, b: [c], ...d } = x, e = z; for (const [k, v] of e) k(v, a, c, d); try { f(1); } catch (g) { g.h; } function f(i, { j = 1 } = {}) { return i + j; } class K { m(n) { return n; } } export { K as L };'), []);
  assert.deepEqual(missing("const o = { p(q) { return q?.r; }, s: 1 }; const t = async (u, w = o) => u.x / w.y / 2; t(document, (h) => h);"), []);
});

test("every file of the product, and every script", () => {
  const root = new URL("../../", import.meta.url), files = ["lib/", "assets/", "api/", "scripts/"].flatMap((d) => readdirSync(new URL(d, root), { recursive: true }).filter((f) => /\.m?js$/.test(f) && !/\.min\.|vendor|node_modules/.test(f)).map((f) => d + f));
  assert.ok(files.length > 400, `${files.length} files`);
  assert.deepEqual(files.flatMap((f) => { try { return namesMissing(readFileSync(new URL(f, root), "utf8")).map((x) => `${f}:${x.line} ${x.name}`); } catch (e) { return [`${f}: ${e.message}`]; } }), []);
});
