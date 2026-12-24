// How the reader does on thirty sheets as shops lay them out (./sheet_messy.sheets.mjs), against what is true of each: read right with no help, never a
// wrong value without a word, and every line that is really there within reach.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { keptBy, mapFor } from "./kept.js";
import { checkManifest } from "./manifest.js";
import { headingsOf, lookAt, oddOf, placesOf, shapeText } from "./sheet.js";
import { SHEETS, UNSEEN, csv } from "./sheet_messy.sheets.mjs";
import { dayAfter, settingsIn } from "./sheet_parts.js";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), SEAT = seatOf({ role: "owner" });
const { map: MAP } = await mapFor(keptBy(), { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) });
const manifestOf = (kind, roles = []) => { const c = checkManifest({ name: "Kept", does: "Keeps them.", adds: [kind], changes: [{ kind: kind.id, may: ["add", "edit"], roles }], open_to: roles, checks: [] }, { map: MAP }); assert.deepEqual(c.say ?? [], [], kind.id); return c.manifest; };
export const lookOf = (s, more = {}) => lookAt({ places: placesOf(s.sheets), map: MAP, seat: SEAT, manifest: manifestOf(s.kind), entries: [], saves: [], today: "2026-06-05", ...more });
const line = (row) => JSON.stringify(Object.entries(row).filter(([, v]) => v != null && v !== "").sort(([a], [b]) => (a < b ? -1 : 1))), of = (rows) => rows.map(line).sort();
const got = (l) => (l.say || l.asks ? [] : [...l.add, ...l.maybe.filter((m) => m.on)].map((x) => x.row));
/** Everything a look says, as one text. */
const words = (l) => JSON.stringify([l.say, l.notes, l.left, l.settings, l.remarks, l.blank, l.half]);

const score = (xs) => xs.map((s) => { const l = lookOf(s), have = of(got(l)), want = of(s.want); return { s, l, right: JSON.stringify(have) === JSON.stringify(want) && (!s.needs || s.needs.test(words(l))), wrong: have.filter((x) => !want.includes(x)), have, want }; }), scored = score(SHEETS);

test("at least 24 of the 30 are read right with no help, in at least 8 layouts", (t) => {
  const right = scored.filter((x) => x.right); t.diagnostic(`${right.length} of ${scored.length} read right with no help`);
  for (const x of [...scored, ...score(UNSEEN)]) if (!x.right) t.diagnostic(`not: ${x.s.layout}, ${x.s.id}: ${x.l.say ?? (x.l.asks ? "asks" : `${x.have.length} of ${x.want.length}, ${x.wrong.length} not true`)}`);
  assert.equal(SHEETS.length, 30); assert.ok(new Set(SHEETS.map((s) => s.layout)).size >= 8); assert.ok(right.length >= 24, `${right.length}`);
});

test("the twelve that were written after the reader are read right too", () => assert.deepEqual(score(UNSEEN).filter((x) => !x.right).map((x) => x.s.id), []));

test("where the reader needs the person, one answer of theirs makes it right, and until then nothing false stands there unsaid", () => {
  for (const x of scored.filter((y) => !y.right)) {
    assert.ok(x.s.help, `${x.s.id} has no answer`); const l = lookOf(x.s, x.s.help); assert.deepEqual(of(got(l)), x.want, x.s.id);
    // short of it: whatever is missing is an empty box, and each such line is named
    const l0 = x.l, rows = [...l0.add, ...l0.maybe]; assert.equal(rows.length, x.s.want.length);
    rows.forEach((r, i) => { for (const [p, v] of Object.entries(x.s.want[i])) { if (r.row[p] === v) continue; assert.equal(r.row[p] ?? null, null, `${x.s.id}: ${p}`); assert.ok(l0.blank.some((b) => b.line === r.line && b.p === p), `${x.s.id}: line ${r.line} says nothing of its ${p}`); } });
  }
});

/** The lines of a sheet that hold anything. */
const filledLines = (s) => s.sheets[0].text.split("\n").flatMap((t, i) => (/[^,\s"]/.test(t) ? [i + 1] : []));
/** The lines of the sheet itself behind a row, whatever one entry is. */
const linesOf_ = (l) => new Set([...l.add, ...l.maybe, ...l.skipped].map((r) => (l.where?.[r.line] ? Number(/line ([\d,]+)/i.exec(l.where[r.line])?.[1]) : r.line)));

test("no line of any of them is out of reach: each is an entry, the headings, or listed with its words, and any of them can be typed in by hand", () => {
  let lists = 0, typed = 0;
  for (const s of [...SHEETS, ...UNSEEN]) {
    const l = lookOf(s), here = linesOf_(l), listed = (n) => l.left.some((x) => n >= x.line && n <= (x.to ?? x.line)) || l.settings.some((x) => x.line === n) || l.tables.some((t) => t.rows?.some((r) => r.line === n)) || l.way === "columns";
    const one = l.tables[l.which].all, heads = one ? l.tables.filter((t) => !t.all).map((t) => t.head) : [l.tables[l.which].head], typeIt = { ...s.want[0], ...(s.want[0][s.kind.key] ? { [s.kind.key]: "ZZ-1" } : {}) }, hand = Object.fromEntries(Object.entries(typeIt).map(([p, v]) => [p, String(v)]));
    for (const n of filledLines(s)) {
      assert.ok(here.has(n) || listed(n), `${s.id}: line ${n} is said nowhere`); if (here.has(n) || heads.includes(n)) continue; lists += 1;   // another line can be said to hold the headings, and what is read as one can be read by itself
      const by = lookOf(s, { which: one ? l.tables.findIndex((t) => t.rows?.some((r) => r.line === n)) : l.which, way: "lines", hand: { [n]: hand } }), row = [...(by.add ?? []), ...(by.maybe ?? []).filter((m) => m.on)].find((r) => r.line === n);
      assert.ok(row, `${s.id}: line ${n} can't be typed in: ${by.say ?? JSON.stringify(by.left.find((x) => x.line === n))}`); assert.equal(line(row.row), line(typeIt), `${s.id}: line ${n}`); typed += 1;
    }
  }
  assert.ok(lists > 60 && typed === lists, `${lists}, ${typed}`);
});

test("what the owner says of a table holds: which line its headings are on, that these are two, that this one reads across", () => {
  const of_ = (id) => SHEETS.find((s) => s.id.startsWith(id)), said = (s, areas, more = {}) => lookOf({ ...s, sheets: [{ ...s.sheets[0], areas }] }, more);
  // the headings on the wrong line, and put right
  const titled = of_("a title in four boxes"), wrong = said(titled, [{ from: 1, to: 5, cols: null, head: 1 }]); assert.notDeepEqual(of(got(wrong)), of(titled.want)); assert.equal(wrong.tables[0].head, 1);
  assert.deepEqual(of(got(said(titled, [{ from: 1, to: 5, cols: null, head: 2 }]))), of(titled.want));
  // two tables read as one, and parted again where they say
  const two = of_("no empty line between"), n = filledLines(two).at(-1), found = lookOf(two).tables.filter((t) => t.area); assert.equal(found.length, 2);
  assert.equal(said(two, [{ from: 1, to: n, cols: null }]).tables.length, 1);
  const parted = said(two, [{ from: 1, to: found[1].area.from - 1, cols: null }, { from: found[1].area.from, to: n, cols: null }], { which: [0, 1] }); assert.deepEqual(of(got(parted)), of(two.want)); assert.equal(parted.tables.length, 2); assert.equal(parted.which, 1);
  // side by side, by its columns
  const beside = of_("jobs, and the presses beside them"), right = lookOf(beside).tables.filter((t) => t.area); assert.equal(right.length, 2); assert.ok(right.every((t) => t.area.cols));
  assert.deepEqual(of(got(said(beside, right.map((t) => t.area), { which: [0, 0] }))), of(beside.want));
  // a grid read a line each, and across again
  const grid = of_("sizes down the side"), flat = said(grid, [{ from: 1, to: 4, cols: null, way: "lines" }]); assert.notDeepEqual(of(got(flat)), of(grid.want)); assert.deepEqual(of(got(said(grid, [{ from: 1, to: 4, cols: null, way: "boxes" }]))), of(grid.want));
  assert.match(lookOf(grid).where[lookOf(grid).add[1].line], /^Line 2, under 50$/);
});

test("a line typed in is only what was typed, and the rest of the sheet is said as before", () => {
  const s = SHEETS.find((x) => x.id.startsWith("stock, and under it")), l = lookOf(s, { hand: { 11: { part: "Z-9", on_hand: "12" } } });
  assert.deepEqual(l.add.at(-1), { ...l.add.at(-1), line: 11, row: { part: "Z-9", on_hand: 12 } }); assert.ok(l.left.some((x) => x.line <= 12 && x.to >= 12)); assert.ok(!l.odd.some((o) => o.line === 11));
});

test("a grid brought in twice is the same the second time", () => {
  const s = SHEETS.find((x) => x.id.startsWith("sizes down the side")), l = lookOf(s), entries = l.add.map((x, i) => ({ kind: s.kind.id, key: String(i + 1), row: { ...x.row, known_as: String(i + 1) } })), again = lookOf(s, { entries });
  assert.deepEqual([again.add.length, again.change.length, again.same], [0, 0, 10]);
});

const OVER = "The heading above each line", names = (text, sheet) => headingsOf({ id: "job", name: "Job", key: "job", sheet, properties: { job: { type: "text" }, customer: { type: "text" } } }, placesOf([{ name: "", text: csv(text) }]));

test("the name above each line can be named wherever one stands: surely, only perhaps, or once over a whole table. Where none does, it is said", () => {
  const sheet = { job: "Job", customer: OVER };
  for (const text of ["Job|Due\nOrchard Signs|\nF-1|6/1/2026\nF-2|6/2/2026\nBell & Sons|\nF-3|6/3/2026\nF-4|6/4/2026\nTidewater|\nF-5|6/5/2026", "Job|Due\nF-1|6/1/2026\nF-2|6/2/2026\nBell and Sons|\nF-3|6/3/2026", "Orchard Signs\nJob|Due\nF-1|6/1/2026\nF-2|6/2/2026"]) assert.deepEqual(names(text, sheet).missing, [], text);
  const none = names("Job|Due\nF-1|6/1/2026\nF-2|6/2/2026", sheet); assert.equal(none.any, true); assert.deepEqual(none.missing, ["customer"]);
});

test("a day with a word before it, and a line of what the work goes by", () => {
  assert.deepEqual([dayAfter("done 2/20"), dayAfter("shipped: 6/11/2026")].map((x) => [x?.word, x?.rest]), [["done", "2/20"], ["shipped", "6/11/2026"]].map(([w, r]) => [w, r]));
  for (const v of ["not yet", "by 2/20", "before 6/1", "2/20", "every 3/1"]) assert.equal(dayAfter(v), null, v);
  assert.deepEqual(settingsIn(["setup $45, smallest order 100"]), [{ label: "setup", value: "$45" }, { label: "smallest order", value: "100" }]);
  for (const cells of [["F-201", "Orchard Signs", "6/12/2026", "40"], ["Hex bolt", "400"], ["Halden Frame Shop"], ["call Dee before you cut this"]]) assert.equal(settingsIn(cells), null, cells.join());
});

test("whoever isn't shown all of the money is told no figure of a line that isn't theirs to read, and the owner is told it as it stands", () => {
  const s = SHEETS.find((x) => x.id.startsWith("a small table of rates")), staff = seatOf({ role: "office", sees_costs: false, sees_prices: true }), own = lookOf(s, { which: 0 }), l = lookOf(s, { which: 0, seat: staff, manifest: manifestOf(s.kind, ["office"]) }), all = (x) => JSON.stringify([x.tables, x.left, x.settings, x.remarks, x.odd]);
  assert.match(all(own), /\$85/); assert.equal(l.say, undefined); assert.doesNotMatch(all(l), /\$85|\$60/); assert.deepEqual(l.settings, []);
});

test("their Claude is told the same tables, what each is, what the work goes by and the odd boxes, and no other line", () => {
  const told = (s) => shapeText([{ id: "f1", name: "Ours.csv", at: "2026-06-05T00:00:00Z", sheets: s.sheets }], MAP), of_ = (id) => SHEETS.find((s) => s.id.startsWith(id));
  assert.match(told(of_("sizes down the side")), /one for each filled box/); assert.doesNotMatch(told(of_("sizes down the side")), /\$12\.00/);
  const two = told(of_("stock, and under it")); assert.match(two, /STOCK ROOM/); assert.match(two, /ON ORDER/); assert.match(two, /"Supplier"/); assert.doesNotMatch(two, /Marlow|Hex bolt/);
  assert.match(told(UNSEEN.find((x) => x.id.startsWith("the settings on top"))), /fill rate/i);
  // drawn by the owner, it is told as they drew it
  const s = of_("a title in four boxes"), as = { ...s, sheets: [{ ...s.sheets[0], areas: [{ from: 1, to: 5, cols: null, head: 0 }] }] }; assert.match(told(s), /"Customer"/); assert.doesNotMatch(told(as), /"Customer"/);
  const odd = { id: "f2", name: "Tools.csv", at: "2026-06-05T00:00:00Z", sheets: [{ name: "", text: csv(`Tool|Hangs at\n${Array.from({ length: 12 }, (_, i) => `T-${10 + i}|${i === 6 ? "gone astray??" : ["bay 1", "bay 2", "rack 4"][i % 3]}`).join("\n")}`) }] };
  assert.deepEqual(oddOf([odd]).map((o) => [o.sheet, o.line, o.heading, o.words]), [["Tools.csv", 8, "Hangs at", "gone astray??"]]);
  const text = shapeText([odd], MAP); assert.match(text, /gone astray\?\?/); assert.match(text, /answers\.json/); assert.doesNotMatch(text, /T-1[0-5]/);
});

test("what is said of a grid, a typed line and a line of settings is true", () => {
  const of_ = (id) => [...SHEETS, ...UNSEEN].find((s) => s.id.startsWith(id)), grid = lookOf(of_("sizes down the side"));
  assert.deepEqual([grid.count.lines, grid.count.boxes, grid.count.rest], [10, 3, ["the headings"]]); assert.doesNotMatch(grid.notes.join(" "), /same size as a line above/);
  // the box drawn over several lines is not the box of the one they typed
  const box = of_("one box for the customer"), l = lookOf(box, { hand: { 3: { job: "ZZ-1", customer: "Marlow", due: "2026-06-12" } } }); assert.deepEqual(l.add.find((x) => x.line === 3).row, { job: "ZZ-1", customer: "Marlow", due: "2026-06-12" });
  // what the work goes by is no name for the table under it, and whoever isn't shown all the money is told none of it
  const set = of_("the settings on top"), own = lookOf(set); assert.equal(own.tables[0].title, null); assert.equal(own.settings.length, 1);
  assert.deepEqual(lookOf(set, { seat: seatOf({ role: "office", sees_costs: false, sees_prices: true }), manifest: manifestOf(set.kind, ["office"]) }).settings, []);
});

test("of the ordinary boxes of all these sheets hardly any is hidden as money, and no figure of money is taken for a count", (t) => {
  let boxes = 0; const hid = [], read = [];
  for (const s of [...SHEETS, ...UNSEEN]) {
    const l = lookOf(s); if (l.asks || l.say) continue; for (const a of [...l.add, ...l.maybe]) boxes += Object.values(a.row).filter((v) => v != null && v !== "").length;
    for (const x of l.cash) if (x.maybe) hid.push([s.id, x.of ?? x.p, x.eg, x.n]); for (const x of l.cash) if (x.count) read.push([x.of ?? x.p, x.eg, x.n]);
  }
  t.diagnostic(`${hid.reduce((n, x) => n + x[3], 0)} of ${boxes} boxes hidden until the owner answers: ${JSON.stringify(hid)}`);
  assert.ok(boxes > 700 && hid.reduce((n, x) => n + x[3], 0) <= boxes * 0.03, JSON.stringify(hid)); assert.ok(read.length > 25);
  assert.deepEqual([...new Set(read.map((x) => x[0]))].filter((h) => !/^(?:Qty|Cavities|On hand|Tons|Length|Weight|Heat|Time|Hours|Gal|Bake|Thickness|Cases)$/.test(h)), []);
});
