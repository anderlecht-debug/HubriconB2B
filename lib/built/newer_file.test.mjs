// A newer file of a list their software keeps (lib/built/newer_file.js), over the real route: said on the map, on the list and in the software, with the press that shows it
// line by line there, and never called the older list. A tree surgeon, a piano tuner, a tile shop and a dog groomer: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../../scripts/trial/kept_shop.mjs";
import { madeParams, madeScreen } from "./page.js";

const T = (means) => ({ type: "text", means }), D = (means) => ({ type: "date", means }), Y = (means) => ({ type: "yes/no", means });
const rest = () => new Promise((r) => setTimeout(r, 15)), lines = (html) => [...html.matchAll(/<p class="ow-reach">.*?<\/p>/g)].map((m) => wordsOf(m[0].replace(/<\/?a\b[^>]*>/g, ""))), links = (html) => [...html.matchAll(/<p class="ow-reach">.*?<\/p>/g)].map((m) => m[0]).join("");
const WHO = ["Ash Mill", "Bay Dairy", "Cy Farms", "Dell Inn"];
/** n lines of one list, with what some of them say instead: { [line]: { [column]: words } }. */
const sheet = (heads, first, row, n, over = {}) => [heads.join(","), ...Array.from({ length: n }, (_, i) => heads.map((h, c) => over[i + 1]?.[h] ?? (c ? row(i)[c - 1] : `${first}-${i + 1}`)).join(","))].join("\n");
const piece = (name, id, one, many, sheet_, properties) => ({ name, adds: [{ id, name: one, plural: many, means: `one ${one.toLowerCase()}`, key: Object.keys(sheet_)[0], sheet: sheet_, properties }] });

const TREES = (day, n, over) => sheet(["Ref", "Date", "Customer", "Tree", "Done"], "T", (i) => [day(-20 + i), WHO[i % 4], ["Oak", "Elm"][i % 2], i < 4 ? "Yes" : "No"], n, over);
const CLIMB = piece("Climb book", "climb", "Climb", "Climbs", { ref: "Ref", on: "Date", who: "Customer", tree: "Tree", done: "Done" }, { ref: T("its number"), on: D("the day"), who: T("who for"), tree: T("which tree"), done: Y("it is done") });

test("a newer file of a list their software keeps is said where it came in, by how much of it isn't there yet, and one press brings it in and one takes it out", async () => {
  const s = await keptShop((day) => ({ "Tree work.csv": TREES(day, 6) })), kind = await s.kindOf("Tree work.csv"), pid = await s.build(CLIMB), plural = (await s.setup()).kinds[kind].plural;
  assert.deepEqual(lines(await s.screen("")), [`Kept in your software now: ${plural} in Climb book.`]);
  // twice as many lines as before: it is that software's list all the same
  await rest(); await s.drop({ "Tree work.csv": TREES(s.day, 12, { 2: { Tree: "Ash" } }) }, "manager");
  const SAID = /^Tree work\.csv came in \w+ \d+, \d{4} from Sam\. 6 new lines and 1 changed one aren't in Climb book yet\. See it and bring it in$/;
  const map = await s.screen(""), list = await s.screen(`thing=${kind}`); assert.equal(lines(map).length, 2); assert.match(lines(map)[1], SAID); assert.equal(lines(list).length, 1); assert.match(lines(list)[0], SAID); assert.doesNotMatch(wordsOf(map + list + await s.screen("q=Ash%20Mill")), /older list/);
  // the press opens the software on that very file
  const to = madeParams(new URLSearchParams(/href="#business\?([^"]*bring=[^"]*)"/.exec(links(map))[1].replace(/&amp;/g, "&"))); assert.deepEqual(to, { piece: pid, bring: `climb/${kind}` }); assert.match(madeScreen(to), new RegExp(`data-made-bring="climb/${kind}"`)); assert.doesNotMatch(madeScreen(madeParams(new URLSearchParams({ piece: "p1", bring: 'x"><b>/y' }))), /bring/);
  const open = await s.made({ do: "open", piece: pid }); assert.deepEqual(open.sheet.newer.map(({ at, ...x }) => x), [{ list: kind, kind: "climb", file: "Tree work.csv", by: "Sam" }]);
  const ask = { piece: pid, n: 1, list: kind, kind: "climb" }, { look } = await s.made({ do: "sheet", ...ask }); assert.deepEqual([look.add.length, look.change.length], [6, 1]); assert.equal((await s.rows("climb")).length, 6, "nothing is kept by looking");
  const kept = await s.made({ do: "sheet_keep", ...ask, seal: look.seal }); assert.equal((await s.rows("climb")).length, 12); assert.equal((await s.rows("climb")).find((e) => e.name === "T-2").row.tree, "Ash");
  assert.deepEqual(lines(await s.screen("")), [`Kept in your software now: ${plural} in Climb book.`]); assert.deepEqual((await s.made({ do: "open", piece: pid })).sheet.newer, []);
  await s.made({ do: "sheet_out", piece: pid, n: 1, save: kept.save }); assert.equal((await s.rows("climb")).length, 6); assert.match(lines(await s.screen(""))[1], SAID);
});

test("whoever can't bring it in is told no more than that the software keeps the list, and never that theirs is the older", async () => {
  const s = await keptShop((day) => ({ "Tree work.csv": TREES(day, 6) })), kind = await s.kindOf("Tree work.csv"); await s.build(CLIMB); await rest(); await s.drop({ "Tree work.csv": TREES(s.day, 8) }, "manager");
  for (const as of ["manager", "office"]) { const html = `${await s.screen("", as)}${await s.screen(`thing=${kind}`, as)}`; assert.match(wordsOf(links(html)), /kept in the owner's software now/i, as); assert.doesNotMatch(wordsOf(html), /older list|new lines|bring it in/, as); assert.doesNotMatch(html, /Climb book|piece=/, as); }
});

const PIANOS = (day, n, over) => sheet(["Serial", "Owner", "Make", "Next tuning", "Tuned"], "S", (i) => [WHO[i % 4], ["Ibex", "Rowe"][i % 2], day(10 + i), "No"], n, over);
const TUNE = piece("Tuning desk", "grand", "Instrument", "Instruments", { serial: "Serial", who: "Owner", make: "Make", next: "Next tuning", tuned: "Tuned" }, { serial: T("its number"), who: T("whose"), make: T("who made it"), next: D("the next tuning"), tuned: Y("it is tuned") });

test("a file that says nothing new is passed over in silence, and what was done in the software is neither counted nor overwritten", async () => {
  const s = await keptShop((day) => ({ "Pianos.csv": PIANOS(day, 6) })), pid = await s.build(TUNE), by = async (name) => (await s.rows("grand")).find((e) => e.name === name);
  const edit = async (name, was, values) => s.made({ do: "save", piece: pid, n: 1, ops: [{ do: "edit", kind: "grand", key: (await by(name)).key, was, values }] });
  await edit("S-1", { tuned: false }, { tuned: true }); await rest(); await s.drop({ "Pianos.csv": `${PIANOS(s.day, 6)}\n` }); assert.equal(lines(await s.screen("")).length, 1);
  await rest(); await s.drop({ "Pianos.csv": PIANOS(s.day, 7) }); assert.match(lines(await s.screen(""))[1], /^Pianos\.csv came in \w+ \d+, \d{4}\. 1 new line isn't in Tuning desk yet\./);
  // where both say something new of one line, it is counted, and the look leaves it to them
  await edit("S-2", { make: "Rowe" }, { make: "Rowe and Son" }); await rest(); await s.drop({ "Pianos.csv": PIANOS(s.day, 7, { 2: { Make: "Rowe Ltd" } }) }); assert.match(lines(await s.screen(""))[1], /1 new line and 1 changed one aren't/);
  const [kind] = Object.keys((await s.setup()).kinds), ask = { piece: pid, n: 1, list: kind, kind: "grand" }, { look } = await s.made({ do: "sheet", ...ask }); assert.equal(look.change[0].on, false); await s.made({ do: "sheet_keep", ...ask, seal: look.seal });
  assert.equal((await by("S-2")).row.make, "Rowe and Son"); assert.equal((await by("S-1")).row.tuned, true); assert.equal((await s.rows("grand")).length, 7); assert.equal(lines(await s.screen("")).length, 1, "looked at and left is answered");
});

test("however many pieces keep a list, the map has one line for all of them, and one more for the files that wait", async () => {
  const LISTS = [["Tile racks", "Rack", "R"], ["Tile orders", "Order ref", "O"], ["Sample boards", "Board", "B"], ["Fitters booked", "Booking", "F"], ["Saw blades", "Blade", "W"]];
  const file = ([, head, l], n) => sheet([head, "Place", "Noted", `${head} state`], l, (i) => [`${l} bay ${i}`, `${head} note ${i}`, `${l}${i} ok`], n), files = (n) => Object.fromEntries(LISTS.map((l) => [`${l[0]}.csv`, file(l, n)]));
  const s = await keptShop(files(5)); for (const [i, l] of LISTS.entries()) await s.build(piece(`${l[0]} board`, `shop_${i}`, `Kept ${l[2]}`, `Kept ${l[2]}s`, { ref: l[1], place: "Place", noted: "Noted" }, { ref: T("its number"), place: T("where"), noted: T("a note") }));
  const one = lines(await s.screen("")); assert.equal(one.length, 1); assert.match(one[0], /^Kept in your software now: .* in .* and \d more\.$/); assert.ok(one[0].length < 160, one[0]);
  await rest(); await s.drop(files(6)); const two = lines(await s.screen("")); assert.equal(two.length, 2); assert.match(two[1], /^Newer files that aren't in your software yet: .*\.csv for .* and \d more\.$/); assert.ok(two[1].length < 180, two[1]); assert.match(links(await s.screen("")), /piece=all/);
});
