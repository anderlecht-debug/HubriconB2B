// A workbook is as many lists as it has tabs that differ, and software that keeps one of them keeps that one (lib/built/held.js), over the real route: what is said on the
// map, under What's missing, on the lists and in search, and what is offered when the workbook is sent again. A brush maker: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../../scripts/trial/kept_shop.mjs";
import { copiesOf, listOf } from "./held.js";

const T = (means) => ({ type: "text", means }), D = (means) => ({ type: "date", means }), rest = () => new Promise((r) => setTimeout(r, 15));
const WHO = ["Ash Mill", "Bay Dairy", "Cy Farms"], FILE = "Brush work.xlsx";
const BENCH = (day, n = 6, want = 3) => `Ticket,Buyer,Bristle,Handle,Want by\n${Array.from({ length: n }, (_, i) => `B-${i + 20},${WHO[i % 3]},${["Hog", "Tampico"][i % 2]},Beech,${day(i + want)}`).join("\n")}\n`;
const PACKED = (day, n = 4) => `Ticket,Buyer,Cartons,Carrier,Left on\n${Array.from({ length: n }, (_, i) => `B-${i + 10},${WHO[i % 3]},${i + 2},Orr Freight,${day(i - 9)}`).join("\n")}\n`;
const BOOK = (day, a, b, want) => ({ "On the bench": BENCH(day, a, want), "Packed in June": PACKED(day, b) });
const bench = { id: "brush", name: "Brush job", plural: "Brush jobs", means: "one ticket being made", key: "ticket", sheet: { ticket: "Ticket", who: "Buyer", bristle: "Bristle", handle: "Handle", want: "Want by" }, properties: { ticket: T("its number"), who: T("who for"), bristle: T("the bristle"), handle: T("the handle"), want: D("the day wanted") } };
const packed = { id: "parcel", name: "Parcel", plural: "Parcels", means: "one ticket packed", key: "ticket", sheet: { ticket: "Ticket", who: "Buyer", cartons: "Cartons", carrier: "Carrier", left: "Left on" }, properties: { ticket: T("its number"), who: T("who for"), cartons: { type: "number", unit: "cartons", means: "how many" }, carrier: T("who takes it"), left: D("the day it left") } };
const ONE = { name: "Bench book", adds: [bench] }, TWO = { name: "Bench book", adds: [bench, packed] };
const said = (html) => [...html.matchAll(/<p class="ow-reach">.*?<\/p>/g)].map((m) => wordsOf(m[0].replace(/<\/?a\b[^>]*>/g, "")));
const missing = (html) => [...new Set([...wordsOf(html).matchAll(/(On the bench|Packed in|Rooms?) (?:is|are) tracked by hand/g)].map((m) => m[1]))].sort();
const shop = async (files) => { const s = await keptShop(files); return { ...s, on: await s.kindOf(FILE, "B-20"), off: await s.kindOf(FILE, "B-10"), map: () => s.screen("") }; };

test("software that keeps one tab of a workbook leaves the list on its other tab where it was: on the map, under What's missing, on its own page and in search", async () => {
  const s = await shop((day) => ({ [FILE]: BOOK(day) })); assert.notEqual(s.on, s.off); assert.deepEqual(missing(await s.map()), ["On the bench", "Packed in"]);
  await s.build(ONE); assert.equal((await s.rows("brush")).length, 6);
  const map = await s.map(); assert.deepEqual(missing(map), ["Packed in"]); assert.deepEqual(said(map), ["Kept in your software now: On the bench in Bench book."]);
  assert.match(said(await s.screen(`thing=${s.on}`)).join(), /Bench book keeps these now/); assert.deepEqual(said(await s.screen(`thing=${s.off}`)), []);
  assert.doesNotMatch(wordsOf(await s.screen("q=B-12")), /Bench book|older list/); assert.doesNotMatch(wordsOf(await s.screen("q=packed+in")), /older list/);
});

test("the same workbook again says nothing is new, and a newer one is offered once, for the tab the software keeps", async () => {
  const s = await shop((day) => ({ [FILE]: BOOK(day) })), pid = await s.build(ONE), quiet = ["Kept in your software now: On the bench in Bench book."];
  await rest(); await s.drop({ [FILE]: BOOK(s.day) }); assert.deepEqual(said(await s.map()), quiet);
  // only the other tab has more on it
  await rest(); await s.drop({ [FILE]: BOOK(s.day, 6, 7) }); assert.deepEqual(said(await s.map()), quiet);
  await rest(); await s.drop({ [FILE]: BOOK(s.day, 8, 7) }); const two = said(await s.map()); assert.equal(two.length, 2); assert.match(two[1], /^Brush work\.xlsx came in .*\. 2 new lines aren't in Bench book yet\. See it and bring it in$/);
  const { sheet } = await s.made({ do: "open", piece: pid }); assert.deepEqual(sheet.newer.map((x) => x.list), [s.on]);
  const ask = { piece: pid, n: 1, list: s.on, kind: "brush" }, { look } = await s.made({ do: "sheet", ...ask }); assert.equal(look.add.length, 2); await s.made({ do: "sheet_keep", ...ask, seal: look.seal });
  assert.deepEqual((await s.rows("brush")).map((e) => e.name).sort(), Array.from({ length: 8 }, (_, i) => `B-${i + 20}`)); assert.deepEqual(said(await s.map()), quiet);
});

test("the workbook sent again under another name is the same two lists, and still only the one is kept", async () => {
  const s = await shop((day) => ({ [FILE]: BOOK(day) })); await s.build(ONE); await rest(); await s.drop({ "Brush work (2).xlsx": BOOK(s.day) });
  assert.equal(Object.keys((await s.setup()).kinds).length, 2); assert.deepEqual(missing(await s.map()), ["Packed in"]); assert.deepEqual(said(await s.map()), ["Kept in your software now: On the bench in Bench book."]);
  await rest(); await s.drop({ "Brush work (2).xlsx": BOOK(s.day, 7) }); const two = said(await s.map()); assert.equal(two.length, 2); assert.match(two[1], /^Brush work \(2\)\.xlsx came in .*\. 1 new line isn't in Bench book yet/);
});

test("software that keeps both tabs keeps both, and bringing in the newer lines of one leaves the other's still said", async () => {
  const s = await shop((day) => ({ [FILE]: BOOK(day) })), pid = await s.build(TWO); assert.equal((await s.rows("parcel")).length, 4);
  assert.deepEqual(missing(await s.map()), []); for (const k of [s.on, s.off]) assert.match(said(await s.screen(`thing=${k}`)).join(), /This is the older list\. Bench book keeps these now/);
  await rest(); await s.drop({ [FILE]: BOOK(s.day) }); assert.equal(said(await s.map()).length, 1);
  await rest(); await s.drop({ [FILE]: BOOK(s.day, 8, 7) }); assert.match(said(await s.screen(`thing=${s.on}`))[0], /2 new lines/); assert.match(said(await s.screen(`thing=${s.off}`))[0], /3 new lines/);
  const ask = { piece: pid, n: 1, list: s.on, kind: "brush" }, { look } = await s.made({ do: "sheet", ...ask }); await rest(); await s.made({ do: "sheet_keep", ...ask, seal: look.seal });
  assert.match(said(await s.screen(`thing=${s.on}`))[0], /older list/); assert.match(said(await s.screen(`thing=${s.off}`))[0], /3 new lines/);
});

test("one kind filled from both tabs keeps both, and a workbook's tab brought straight into the software is that tab's list", async () => {
  const s = await shop((day) => ({ [FILE]: BOOK(day) })), pid = await s.build(ONE), tabs = Object.entries(BOOK(s.day)).map(([name, text]) => ({ name, text }));
  const ask = { piece: pid, n: 1, name: FILE, sheets: tabs, which: 1, kind: "brush" }, { look } = await s.made({ do: "sheet", ...ask }); assert.equal(look.add.length, 4); await s.made({ do: "sheet_keep", ...ask, seal: look.seal });
  assert.equal((await s.rows("brush")).length, 10); assert.deepEqual(missing(await s.map()), []); assert.match(said(await s.screen(`thing=${s.off}`)).join(), /Bench book keeps these now/);
  await rest(); await s.drop({ [FILE]: BOOK(s.day) }); assert.equal(said(await s.map()).length, 1);
  // bringing in the newer lines of one tab doesn't pass over the other's
  await rest(); await s.drop({ [FILE]: BOOK(s.day, 8, 7) }); const on = { piece: pid, n: 1, list: s.on, kind: "brush" }, newer = (await s.made({ do: "sheet", ...on })).look; assert.equal(newer.add.length, 2);
  await rest(); await s.made({ do: "sheet_keep", ...on, seal: newer.seal }); assert.match(said(await s.screen(`thing=${s.on}`))[0], /older list/); assert.match(said(await s.screen(`thing=${s.off}`))[0], /3 new lines/);
});

test("where one kind was filled from two tabs, the look at either lists none of the other's lines as gone, and a line really gone from its own is still listed", async () => {
  const s = await shop((day) => ({ [FILE]: BOOK(day) })), pid = await s.build(ONE), tabs = (a, b) => Object.entries(BOOK(s.day, a, b)).map(([name, text]) => ({ name, text })), base = { piece: pid, n: 1, kind: "brush" };
  const see = async (ask) => (await s.made({ do: "sheet", ...base, ...ask })).look, gone = (look) => look.missing.map((x) => x.title).sort(), straight = (which, a, b) => ({ name: FILE, sheets: tabs(a, b), which });
  // the second list comes in from the map, as the first did
  const ask = { list: s.off }, first = await see(ask); assert.equal(first.add.length, 4); assert.deepEqual(gone(first), [], "the bench is not gone from the packed tab"); await s.made({ do: "sheet_keep", ...base, ...ask, seal: first.seal }); assert.equal((await s.rows("brush")).length, 10);
  for (const at of [{ list: s.on }, { list: s.off }, straight(0), straight(1), { name: "Brush work.xlsx", sheets: tabs().slice(0, 1) }]) assert.deepEqual(gone(await see(at)), [], JSON.stringify(at).slice(0, 60));
  assert.deepEqual(gone(await see(straight(0, 4))), ["B-24", "B-25"]); assert.deepEqual(gone(await see(straight(1, 6, 3))), ["B-13"]);
  await s.good({ act: { name: "take_out", kind: s.off, key: "b-12", args: {} } }); assert.deepEqual(gone(await see({ list: s.off })), ["B-12"]); assert.deepEqual(gone(await see({ list: s.on })), []);
  // what was filled before a sheet said which list it was goes by the file, its tab and its headings
  const saves = s.store.saves; s.store.saves = async (...a) => (await saves.apply(s.store, a)).map((x) => (x.sheet?.list ? { ...x, sheet: { ...x.sheet, list: undefined } } : x));
  assert.deepEqual(gone(await see({ list: s.on })), []); assert.deepEqual(gone(await see({ list: s.off })), ["B-12"]); assert.deepEqual(missing(await s.map()), []);
});

test("two tabs with the same headings are one list, kept whole, and no list is taken for kept by the one of its tabs that was brought in", async () => {
  const room = (day, at, n) => `Ticket,Buyer,Bristle,Handle,Want by\n${Array.from({ length: n }, (_, i) => `B-${i + at},${WHO[i % 3]},Hog,Beech,${day(i + 3)}`).join("\n")}\n`, rooms = (day, n = 5) => ({ "North room": room(day, 20, 5), "South room": room(day, 40, n) });
  const s = await keptShop((day) => ({ "Rooms.xlsx": rooms(day) })), kind = await s.kindOf("Rooms.xlsx"); assert.equal(Object.keys((await s.setup()).kinds).length, 1);
  await s.build(ONE); assert.equal((await s.rows("brush")).length, 10); assert.deepEqual(missing(await s.screen("")), []);
  await rest(); await s.drop({ "Rooms.xlsx": rooms(s.day) }); assert.equal(said(await s.screen("")).length, 1); await rest(); await s.drop({ "Rooms.xlsx": rooms(s.day, 12) }); assert.match(said(await s.screen(`thing=${kind}`))[0], /7 new lines/);
  // only the north room's tab, chosen in the software itself
  const t = await keptShop((day) => ({ "Rooms.xlsx": rooms(day) })), pid = await t.build({ name: "Bench book", adds: [{ ...bench, sheet: {} }] }), at = Object.entries(rooms(t.day)).map(([name, text]) => ({ name, text }));
  const picks = { ticket: 0, who: 1, bristle: 2, handle: 3, want: 4 }, ask = { piece: pid, n: 1, name: "Rooms.xlsx", sheets: at, kind: "brush", picks }, first = (await t.made({ do: "sheet", ...ask })).look, which = first.places.findIndex((p) => p === "North room"); assert.ok(which >= 0, first.places.join());
  const { look } = await t.made({ do: "sheet", ...ask, which }); assert.equal(look.add.length, 5, look.asks); await t.made({ do: "sheet_keep", ...ask, which, seal: look.seal });
  assert.deepEqual(missing(await t.screen("")), ["Rooms"]); assert.deepEqual(said(await t.screen("")), []);
});

test("which list a sheet was is told by its tab, or by its headings where a file came in before tabs were kept, and never guessed between two", () => {
  const cols = (...hs) => hs.map((heading) => ({ heading })), files = { a: { files: ["w.xlsx"], cols: cols("ticket", "want by") }, b: { files: ["w.xlsx", "b.csv"], cols: cols("ticket", "left on") } };
  assert.equal(listOf({ name: "w.xlsx", of: "on the bench | ticket | want by" }, files), "a"); assert.equal(listOf({ name: "w.xlsx", of: "packed | ticket | left on" }, files), "b"); assert.equal(listOf({ name: "b.csv" }, files), "b"); assert.equal(listOf({ name: "w.xlsx" }, files), null);
  const same = { a: { ...files.a, tabs: { "w.xlsx": ["north"] } }, b: { files: ["w.xlsx"], cols: files.a.cols, tabs: { "w.xlsx": ["south"] } } }; assert.equal(listOf({ name: "w.xlsx", of: "south | ticket | want by" }, same), "b"); assert.equal(listOf({ name: "w.xlsx", of: " | ticket | want by" }, same), null);
  // the numbers on both tabs are the same ones, and what stands beside them is not: nothing of the second is kept
  const row = (i, x) => ({ _title: `M-${i}`, _key: `m-${i}`, ...x }), ont = { kinds: Object.fromEntries(["a", "b"].map((k) => [k, { own: true, name: "Mill day", plural: "Mill days", keyProp: "ticket", fields: { ticket: {}, belt: {}, who: {}, read: {} } }])), things: (k) => [1, 2, 3, 4].map((i) => row(i, { belt: "A", who: "Dana", read: k === "a" ? i : i + 50 })) };
  const k = { kind: "x", name: "Mill day", plural: "Mill days", piece: "p", names: [1, 2, 3, 4].map((i) => `m-${i}`), from: { "w.xlsx": 4 }, sheets: [{ list: "a", name: "w.xlsx" }], cells: new Map([1, 2, 3, 4].map((i) => [`m-${i}`, new Set(["a", "dana", String(i)])])) };
  assert.deepEqual(copiesOf(ont, [k], { files }).map((c) => [c.kind, c.more]), [["a", 0]]);
});
