// What one file did on its way through (lib/passage.js, lib/watched.js, docs/build/TOGETHER.md): only what the code that did it
// said, and to each person only what is theirs to see. On an invented company, end to end: scripts/trial/together.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { stagesIn } from "../assets/together.js";
import { olderCount, lastPassed, leftSaid, passagesOf, seenPassage, startPassage } from "./passage.js";
import { passing, secs, stagesOf } from "./passage_page.js";
import { streamed, wantsToWatch } from "./watched.js";

const quiet = async (work) => { const was = console.error; console.error = () => {}; try { return await work(); } finally { console.error = was; } };

test("the time said for each stage is the time that stage took, and none of the telling", async () => {
  let t = 0;
  const p = startPassage({ name: "MADE-UP.csv", clock: () => t, tell: async () => { t += 500; } });
  await p.start(); t += 40;
  await p.read({ kind: "bills", rows: [{}, {}], read: { saw: 5, left: 3, headings: ["Date"] } }); t += 7;
  await p.beside({ rows: [{}, {}], did: { added: 2, changed: 0, here: 0, stay: 0 } }, []);
  assert.deepEqual([p.record().read.ms, p.record().beside.ms], [40, 7]);
  assert.deepEqual(p.record().read.left, ["3 lines with no supplier, date or amount were left out."]);
  assert.deepEqual([secs(40), secs(1840), secs(null)], ["under 0.1 s", "1.8 s", ""]);
  assert.deepEqual(leftSaid({ kind: "bills", notes: [], read: {} }), []);
});

test("a kept line that comes back with its words in another order is the same line", async () => {
  const p = startPassage({ name: "MADE-UP-2.csv" });
  await p.read({ kind: "stock_count", rows: [{ code: "A", what: "Pail", qty: 3, line: 9, at: undefined }] });
  await p.beside({ rows: [{ code: "A", what: "Pail", qty: 3, line: 9, at: undefined }] }, [{ line: 2, qty: 3, code: "A", what: "Pail", at: null }], "MADE-UP.csv");
  const { added, here, gone, first, was } = p.record().beside;
  assert.deepEqual({ added, here, gone, first, was }, { added: 0, here: 1, gone: 0, first: false, was: "MADE-UP.csv" });
});

test("a weekly count is set beside the last one item by item, and a purchase order that came in is the one it was", async () => {
  const beside = async (kind, rows, had) => { const p = startPassage({ name: "MADE-UP-2.csv" }); await p.read({ kind, rows }); await p.beside({ rows }, had, "MADE-UP.csv"); const { added, changed, here, gone } = p.record().beside; return [added, changed, here, gone]; };
  const counts = (day, ...on) => on.map((n, i) => ({ line: i + 2, code: `X-${i}`, what: `Dowel ${i}`, onHand: n, counted: day })), a = counts("2026-06-01", 10, 11, 12, 13, 14), b = counts("2026-06-08", 10, 99, 12, 13);
  assert.deepEqual(await beside("stock_count", b, a), [0, 1, 3, 1]);
  assert.deepEqual(await beside("stock_count", [...b].reverse(), b), [0, 0, 4, 0]);
  // one item on two lines, a shelf each: one of them changed
  const twice = (n) => [10, n].map((x) => ({ code: "X-1", what: "Dowel", onHand: x, counted: "2026-06-01" }));
  assert.deepEqual(await beside("stock_count", twice(7), twice(5)), [0, 1, 1, 0]);
  const po = (no, item, received = null) => ({ po: no, supplier: "Made-Up Lumber", code: item, what: item, qty: 5, ordered: "2026-06-01", received });
  assert.deepEqual(await beside("purchase_orders", [po("1", "A", "2026-06-09"), po("3", "B")], [po("1", "A"), po("2", "B")]), [1, 1, 0, 1]);
  assert.deepEqual([olderCount("stock_count", a, b), olderCount("stock_count", b, a), olderCount("stock_count", b, b), olderCount("stock_count", a, null), olderCount("invoices", a, b)], [{ day: "2026-06-01", inUse: "2026-06-08" }, null, null, null, null]);
});

test("a stage that can't be said costs nobody their file", async () => quiet(async () => {
  const p = startPassage({ name: "MADE-UP.csv" });
  await p.read({ kind: "invoices", rows: [{ line: 2, who: "Made-Up One" }], notes: [], read: {} });
  await p.laid(null);
  await p.today([], { today: { gaps: "junk" } });
  assert.deepEqual([p.record().read.lines, p.record().map, p.record().today], [1, null, null]);
}));

test("a stage not reached yet is named and waits: nothing is said of it", () => {
  const rows = stagesOf({ name: "MADE-UP.csv", kind: "invoices", read: { lines: 3, saw: 3, cols: [], left: [], ms: 1 } });
  assert.ok(rows[0].line && rows.slice(1).every((r) => r.line == null));
  const one = { name: "x", kind: "invoices", first: true, today: { gaps: [["1", "A <a href='x'>b</a>", null, ["customer", "k"], [], null]], gone: [], ms: 1 } };
  assert.match(passing(one, { done: "t" }), /<a [^>]*href="#business\?moved=t"/);
  assert.doesNotMatch(passing(one, { done: "t", open: false }), /<a\b/, "with nowhere to go, nothing to press");
  assert.ok(passing({ name: "<b>x</b>" }).includes("&lt;b&gt;x"));
});

test("a seat without costs is never shown a supplier bill, and a kind held back takes its names with it", () => {
  const kinds = { customer: {}, supplier: {}, price: {} }, ont = { kinds, hides: (k) => k === "price" || k === "supplier" };
  const rec = { kind: "invoices", read: { left: ["1 line for $40.00 left out", "2 lines with no date"] }, joined: { n: 5, names: [["customer", "A", "B"], ["supplier", "C", "D"]] }, today: { gaps: [["x"]] },
    map: { kinds: [{ kind: "customer" }, { kind: "price" }], links: [["customer", "price", 1, ""]] },
    lists: { of: 2, rows: [{ name: "Theirs", reads: ["customer", "price"], names: [["customer:a", "A"], ["price:b", "B"]], gone: [["supplier:c", "C"]] }, { name: "Not theirs", reads: [], names: [] }] } };
  const sales = { full: false, prices: true, costs: false }, s = seenPassage(rec, { ont, seat: sales, listed: (n) => n === "Theirs" });
  assert.deepEqual([s.read.left, s.joined.n, s.map.kinds.length, s.map.links.length, s.lists.of, s.today], [["2 lines with no date"], 1, 1, 0, 1, null]);
  assert.deepEqual([s.lists.rows[0].names, s.lists.rows[0].gone, s.lists.rows[0].reads], [[["customer:a", "A"]], [], ["customer"]]);
  assert.equal(seenPassage({ ...rec, kind: "bills" }, { ont, seat: sales }), null);
  assert.equal(seenPassage(rec, { ont, seat: { ...sales, prices: false } }), null);
  assert.equal(seenPassage(rec, { ont, seat: { full: true, prices: true, costs: true } }), rec);
});

test("a line of the log another release wrote is left out", () => {
  const log = [{ at: "1", what: "file_passed", detail: { v: 0, read: {} } }, { at: "2", what: "file_passed", detail: { v: 1, kind: "bills", name: "n", read: {} } }, { at: "3", what: "file" }];
  assert.deepEqual(passagesOf(log).map((r) => r.at), ["2"]);
  assert.deepEqual(lastPassed(log), { at: "2", kind: "bills", name: "n" });
  assert.equal(lastPassed([]), null);
});

test("each stage leaves as it is done, the answer is last, and work that breaks still answers", async () => {
  const seen = [], end = await stagesIn(streamed(async (tell) => { await tell({ stage: "read", lines: 2, says: "Café" }); seen.push("working"); await tell({ stage: "map" }); return new Response(JSON.stringify({ ok: 1 }), { status: 200 }); }), (x) => seen.push(x.stage));
  assert.deepEqual([seen, end], [["read", "working", "map"], { status: 200, data: { ok: 1 } }]);
  const broke = await quiet(() => stagesIn(streamed(async () => { throw new Error("x"); })));
  assert.equal(broke.status, 500);
  assert.ok(broke.data.say);
  // a line cut in the middle of a letter is put together again
  const bytes = new TextEncoder().encode('{"stage":"Café"}\n{"done":{"status":200,"body":{}}}'), cut = [];
  await stagesIn(new Response(new ReadableStream({ start(c) { for (const b of bytes) c.enqueue(Uint8Array.of(b)); c.close(); } })), (x) => cut.push(x.stage));
  assert.deepEqual(cut, ["Café"]);
  assert.ok(wantsToWatch(new Request("http://x", { headers: { "x-watch": "1" } })) && !wantsToWatch(new Request("http://x")));
});

test("the page going away stops the telling, not the work", async () => {
  let ended = false;
  const r = streamed(async (tell) => { for (let i = 0; i < 5; i++) await tell({ stage: "read" }); ended = true; return Response.json({}); }), reader = r.body.getReader();
  await reader.read(); await reader.cancel();
  for (let i = 0; i < 100 && !ended; i++) await new Promise((go) => setImmediate(go));
  assert.ok(ended);
});

test("on its way through, what needs them is lit only where this file put something there", () => {
  const rec = (over) => ({ name: "MADE-UP.csv", kind: "invoices", read: { lines: 2, saw: 2, cols: [], left: [], ms: 1 }, map: { kinds: [{ kind: "customer", called: ["customer", "customers"], news: 0, touched: 1, now: 3, names: [] }], links: [], ms: 1 },
    lists: { of: 0, rows: [], ms: 1 }, today: { gaps: [["a", "Made-Up One has gone quiet", false, ["customer", "x"], [], null]], gone: [], ms: 1 }, ...over });
  const lit = (r) => /<li><(?:a|div) class="bw-n[^"]*is-moved[^"]*"[^>]*>(?:(?!<\/li>).)*Needs you/s.test(passing(r, { done: "t" }));
  const newer = rec(); newer.today.gaps[0][2] = true;
  assert.deepEqual([lit(rec()), lit(newer), lit(rec({ first: true }))], [false, true, true]);
  assert.match(passing(newer, { done: "t" }), /1 on Today, 1 new/);
});
