// Values that don't belong with the rest of their column (lib/built/sheet_odd.js): found on lists they were planted in, and not raised on ordinary lines.
import test from "node:test";
import assert from "node:assert/strict";
import { oddIn } from "./sheet_odd.js";
import { LATER, LISTS } from "./sheet_odd.sheets.mjs";
import { gridOf, marksFor } from "./sheet_ways.js";
import { placesOf } from "./sheet_tables.js";

const read = (s) => placesOf(s.sheets).filter((p) => !p.one && !p.all).flatMap((p) => { const t = gridOf(p.table) ?? p.table; return oddIn(t, marksFor(t, p.marks)).map((o) => ({ ...o, line: t.from?.get(o.line)?.line ?? o.line })); });
const scored = [...LISTS, ...LATER].map((s) => { const found = read(s), lines = placesOf(s.sheets)[0].table.body.length, hit = s.odd.filter(([l, w]) => found.some((o) => o.line === l && o.words.includes(w))), nothing = [...new Set(found.map((o) => o.line))].filter((l) => !s.odd.some(([k]) => k === l)); return { s, found, lines, hit, nothing }; });
const sum = (f) => scored.reduce((t, x) => t + f(x), 0);

test("what was planted is found, and at most one ordinary line in fifty is raised for nothing", (t) => {
  const planted = sum((x) => x.s.odd.length), hits = sum((x) => x.hit.length), plain = sum((x) => x.lines - x.s.odd.length), nothing = sum((x) => x.nothing.length);
  t.diagnostic(`${hits} of ${planted} odd ones found; ${nothing} of ${plain} ordinary lines raised for nothing`);
  for (const x of scored) { for (const [l, w] of x.s.odd) if (!x.hit.some(([k]) => k === l)) t.diagnostic(`missed: ${x.s.id}, line ${l}, ${w}`); for (const l of x.nothing) t.diagnostic(`for nothing: ${x.s.id}, line ${l}: ${JSON.stringify(x.found.filter((o) => o.line === l).map((o) => [o.words, o.why]))}`); }
  assert.ok(hits >= planted * 0.9, `${hits} of ${planted}`); assert.ok(nothing * 50 <= plain, `${nothing} of ${plain}`);
});

test("one of a column's own choices is never odd in it, however seldom it stands there, and a word that is none of them still is", () => {
  const steps = ["Not started", "Cut", "Pressed", "Shipped"], csv = ["Order,Status", ...Array.from({ length: 60 }, (_, i) => `${100 + i},${i % 9 ? "Shipped" : "Cut"}`), "200,Not started", "201,Not sure??"].join("\n");
  const p = placesOf([{ name: "", text: csv }])[0], odd = (known) => oddIn(p.table, {}, known).map((o) => o.words);
  assert.ok(odd().includes("Not started"), "with nothing known of the column it is asked about"); assert.deepEqual(odd(new Map([[1, new Set(steps.map((x) => x.toLowerCase()))]])), ["Not sure??"]);
});

test("a code with no figure in it is a code among codes, and a word there is still odd", () => {
  const codes = Array.from({ length: 30 }, (_, i) => `PMP-${100 + i}`), read = (...more) => oddIn(placesOf([{ name: "", text: ["Item,Qty", ...[...codes, ...more].map((c, i) => `${c},${i + 1}`)].join("\n") }])[0].table, {}).map((o) => o.words);
  assert.deepEqual(read("FLT-MEDIA"), []);
  assert.deepEqual(read("ask Ray"), ["ask Ray"]);
});
