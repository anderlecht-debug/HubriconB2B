// What one file did on its way through (lib/passage.js, lib/watched.js, docs/build/TOGETHER.md): only what the code that did it
// said, and to each person only what is theirs to see. On an invented company, end to end: scripts/trial/together.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { stagesIn } from "../assets/together.js";
import { newestCounts, olderCount, lastPassed, leftSaid, passagesOf, seenPassage, startPassage } from "./passage.js";
import { movedScreen, passing, secs, stagesOf } from "./passage_page.js";
import { streamed, wantsToWatch } from "./watched.js";
import { ontologyOf } from "./ontology.js";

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

test("a count with older and newer days in it is judged item by item, each by its own day", () => {
  const n = (code, onHand, counted, line) => ({ line, code, what: `Dowel ${code}`, onHand, counted }), used = [n("X-0", 7, "2026-06-12", 2), n("X-1", 2, "2026-06-12", 3)];
  const got = newestCounts("stock_count", [n("X-0", 9, "2026-06-14", 2), n("X-1", 30, "2026-06-02", 3), n("X-2", 5, "2026-06-02", 4)], used, "MADE-UP-tuesday.csv");
  assert.deepEqual([got.kept, got.rows.map((r) => [r.code, r.onHand, r.counted, r.from ?? null])], [1, [["X-0", 9, "2026-06-14", null], ["X-2", 5, "2026-06-02", null], ["X-1", 2, "2026-06-12", { file: "MADE-UP-tuesday.csv", line: 3 }]]]);
  assert.equal(new Set(got.rows.map((r) => r.line)).size, 3, "no two lines share a number");
  const all = [n("X-0", 9, "2026-06-12", 2)];
  assert.deepEqual([newestCounts("stock_count", all, used), newestCounts("bills", all, used), newestCounts("stock_count", all, null)], [{ rows: all, kept: 0 }, { rows: all, kept: 0 }, { rows: all, kept: 0 }]);
});

test("a column nobody reads is named once, and nothing is said of what may have changed in it", async () => {
  const told = async (heads, beside) => { const p = startPassage({ name: "MADE-UP.csv" }); await p.read({ kind: "stock_count", rows: [{ code: "A" }], read: { headings: heads } }); await p.beside(...beside); return stagesOf(p.record()).slice(0, 2).map((s) => `${s.line} ${s.more}`); };
  const same = [{ rows: [{ code: "A" }] }, [{ code: "A" }], "MADE-UP-before.csv"], read = [["code", "Item Code"], ["onHand", "On Hand"]];
  const [r, b] = await told([...read, ["", "Location"], ["", "Bin"], ["", "Bin"]], same);
  assert.match(r, /^1 line read, by 2 of its 4 columns\./);
  assert.equal(r.split("Location").length, 2, "once");
  assert.match(r, /Not read: Location and Bin\. Nothing here uses those columns, so a change in them is not seen\./);
  assert.doesNotMatch(r, /Nothing in it was left out/);
  assert.match(b, /every line is as it was, in the columns that are read\. /);
  assert.match(b, /A stock count is how things stood on its day/);
  const [r2, b2] = await told(read, same);
  assert.match(r2, /by 2 columns\. .*Nothing in it was left out\./);
  assert.match(b2, /every line is as it was\. /);
});

test("what changed in a file and moved nothing on the map is not called nothing", () => {
  const rec = { kind: "stock_count", read: { lines: 2, saw: 2, cols: [], left: [], unread: [] }, beside: { changed: 2, added: 0 }, map: { kinds: [{ kind: "stock", called: ["Stock", "Stock"], now: 2, news: 0, touched: 0, names: [] }], links: [] } };
  assert.match(stagesOf(rec).find((s) => s.key === "map").line, /^What changed in the file is kept with its lines, and moved nothing your map shows\.$/);
  assert.match(stagesOf({ ...rec, beside: { changed: 0, added: 0 } }).find((s) => s.key === "map").line, /^Nothing on it moved\.$/);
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
  const rec = { kind: "invoices", read: { left: ["1 line for $40.00 left out", "2 lines with no date"] }, joined: { n: 5, names: [["customer", "A", "B"], ["supplier", "C", "D"]] }, today: { gaps: [["hand:x"]] },
    map: { kinds: [{ kind: "customer" }, { kind: "price" }], links: [["customer", "price", 1, ""]] },
    lists: { of: 2, rows: [{ name: "Theirs", reads: ["customer", "price"], names: [["customer:a", "A"], ["price:b", "B"]], gone: [["supplier:c", "C"]] }, { name: "Not theirs", reads: [], names: [] }] } };
  const sales = { full: false, prices: true, costs: false }, s = seenPassage(rec, { ont, seat: sales, listed: (n) => n === "Theirs" });
  assert.deepEqual([s.read.left, s.joined.n, s.map.kinds.length, s.map.links.length, s.lists.of, s.today], [["2 lines with no date"], 1, 1, 0, 1, null]);
  assert.deepEqual([s.lists.rows[0].names, s.lists.rows[0].gone, s.lists.rows[0].reads], [[["customer:a", "A"]], [], ["customer"]]);
  assert.equal(seenPassage({ ...rec, kind: "bills" }, { ont, seat: sales }), null);
  assert.equal(seenPassage(rec, { ont, seat: { ...sales, prices: false } }), null);
  assert.deepEqual(seenPassage(rec, { ont, seat: { full: true, prices: true, costs: true } }), { ...rec, today: { ...rec.today, gone: [] } });
  // a file read before 2026-12-31 kept what was found in it then: that is shown to nobody now (docs/build/GAPS.md)
  assert.deepEqual(seenPassage({ ...rec, today: { gaps: [["quiet.a", "A has gone quiet"], ["hand:x"]] } }, { ont, seat: { full: true, prices: true, costs: true } }).today, { gaps: [["hand:x"]], gone: [] });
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
    lists: { of: 0, rows: [], ms: 1 }, today: { gaps: [["hand:a", "Skids are tracked by hand on MADE-UP.csv", false, ["customer", "x"], [], null]], gone: [], ms: 1 }, ...over });
  const lit = (r) => /<li><(?:a|div) class="bw-n[^"]*is-moved[^"]*"[^>]*>(?:(?!<\/li>).)*What(?:'|&#39;)s missing/s.test(passing(r, { done: "t" }));
  const newer = rec(); newer.today.gaps[0][2] = true;
  assert.deepEqual([lit(rec()), lit(newer), lit(rec({ first: true }))], [false, true, true]);
  assert.match(passing(newer, { done: "t" }), /1 on Today, 1 new/);
  const was = rec({ first: true }); was.today.gaps = [["quiet.a", "Made-Up One has gone quiet", true, ["customer", "x"], [], null]];
  const shown = seenPassage(was, { ont: { kinds: {}, hides: () => false }, seat: { full: true, prices: true, costs: true } });
  assert.equal(lit(shown), false); assert.doesNotMatch(passing(shown, { done: "t" }), /gone quiet/);
});

test("a column that was asked about is said under the file's name, once, and never inside a row that is closed", () => {
  const p = startPassage({ name: "MADE-UP.csv" }), choices = [{ heading: "Ref", is: false }], w = { files: [], kinds: [], builds: [], shows: [], wires: [] };
  return p.read({ kind: "invoices", rows: [{ what: "peg" }], read: { headings: ["Ref"] } }).then(() => {
    const drawn = (o) => movedScreen({ files: [], rec: { ...p.record(), at: "2026-05-01T09:00:00Z" }, w, ...o }), html = drawn({ choices });
    assert.equal(html.match(/data-number-said/g).length, 1);
    assert.ok(html.indexOf("MADE-UP.csv") < html.indexOf("data-number-is") && html.indexOf("data-number-is") < html.indexOf("mv-r"));
    assert.doesNotMatch(drawn({}), /data-number-/);
  });
});

test("a file that says old items another way has only its own new lines on the map, and Today is counted whole", async () => {
  const { ontologyOf } = await import("./ontology.js"), row = (line, day, what, code) => ({ line, who: "Ash Mill", when: day, invoice: String(100 + line), what, ...(code ? { code } : {}), qty: 1, cents: 5000 });
  const map = (rows) => ontologyOf({ rows, bills: [], setup: {} }, "2026-06-01"), old = [row(2, "2026-05-01", "BR-10-4"), row(3, "2026-05-02", "BR-10-4"), row(4, "2026-05-03", "BR-12")];
  const now = [...old.map((r) => (r.what === "BR-10-4" ? { ...r, code: "BR-10-4" } : r)), row(9, "2026-05-20", "BR-10-4", "BR-10-4")], p = startPassage({ name: "MADE-UP-2.csv" });
  await p.read({ kind: "invoices", rows: now });
  await p.laid(map(now), () => map(old));
  assert.equal(p.record().map.kinds.find((k) => k.kind === "order_line").news, 1);
  // Today names its first few and counts the rest: what is said of the file says the same number as Today
  const gap = (id, later) => ({ id, title: `Row ${id}`, on: { thing: "customer", key: "k" }, ...(later ? { later } : {}) });
  await p.today([gap("hand:a"), gap("hand:b"), gap("hand:c", true)], { today: { gaps: [["hand:a", "Row a", null, null, [], null]] } }, 18);
  assert.deepEqual([p.record().today.all, p.record().today.gaps.map((g) => g[2])], [18, [false, true, false]]);
  assert.match(JSON.stringify((await import("./passage_page.js")).wayOf(p.record()).shows), /18 on Today, 1 new/);
});

test("a code learned for an item updates the item and not every line it was ever on", async () => {
  const line = (i, what, code) => ({ line: i + 2, who: "Made-Up Dairy", what, ...(code ? { code } : {}), qty: i + 1, cents: 1000, unitCents: 1000, invoice: `${100 + i}`, when: `2026-06-0${i + 1}` });
  // the lines kept before had only the code, as words; putting the new file beside them filled in the code it is
  const was = ontologyOf({ rows: [1, 2, 3, 4].map((i) => line(i, "GK-1")) }), now = ontologyOf({ rows: [...[1, 2, 3, 4].map((i) => line(i, "GK-1", "GK-1")), line(5, "Gasket kit", "GK-1")] });
  const p = startPassage({ name: "MADE-UP.csv" });
  await p.read({ kind: "invoices", rows: [line(5, "Gasket kit", "GK-1")] });
  await p.laid(now, was);
  const of = Object.fromEntries(p.record().map.kinds.map((k) => [k.kind, [k.news, k.touched]]));
  assert.deepEqual(of.order_line, [1, 0], JSON.stringify(of));
  assert.equal(of.item[1], 1, "the item itself is the one that is updated");
});
