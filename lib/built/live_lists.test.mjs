// A question about a list that software of theirs keeps now is answered from that software (lib/built/live_lists.js, lib/ask_own.js), over the real route. A pest
// control firm, a glass shop, a saddler and a boat yard: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../../scripts/trial/kept_shop.mjs";
import { askOwn } from "../ask_own.js";
import { liveList, withLive } from "./live_lists.js";

const T = (means) => ({ type: "text", means }), D = (means) => ({ type: "date", means }), Y = (means) => ({ type: "yes/no", means });
const q = (words) => `q=${encodeURIComponent(words)}`;
/** The card that answers, in words, and with its links. */
const card = (html) => /<section class="ws-card ak"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "", said = async (s, words, as) => wordsOf(card(await s.screen(q(words), as)));

const VISITS = (day) => `Ref,Date,Customer,What,Done,Billed\n${["Ash Mill", "Bay Dairy", "Cy Farms", "Ash Mill", "Dell Inn", "Bay Dairy"].map((c, i) => `V-${i + 1},${day(-20 + i)},${c},${["Wasps", "Rats"][i % 2]},${i < 5 ? "Yes" : "No"},${i < 3 ? "Yes" : "No"}`).join("\n")}\n`;
const ROUNDS = { name: "Round book", adds: [{ id: "trip", name: "Trip", plural: "Trips", means: "one visit", key: "ref", sheet: { ref: "Ref", came: "Date", who: "Customer", what: "What", done: "Done", billed: "Billed" }, properties: { ref: T("its number"), came: D("the day"), who: T("who it is for"), what: T("what for"), done: Y("it is done"), billed: Y("it is billed") } }] };

test("what is counted moves with the software, by the same words, and opens there", async () => {
  const s = await keptShop((day) => ({ "Site visits.csv": VISITS(day) })), kind = await s.kindOf("Site visits.csv"), plural = (await s.setup()).kinds[kind].plural.toLowerCase(), no = `How many ${plural} have no billed?`;
  assert.match(await said(s, no), /^3 /); assert.match(await said(s, no), /From: Site visits\.csv/);
  const pid = await s.build(ROUNDS); assert.match(await said(s, no), /^3 .*From: Round book, as it stands now\. Open Round book/);
  const four = (await s.rows("trip")).find((e) => e.name === "V-4"); await s.made({ do: "save", piece: pid, n: 1, ops: [{ do: "edit", kind: "trip", key: four.key, was: { billed: false }, values: { billed: true } }] });
  const now = card(await s.screen(q(no))); assert.match(wordsOf(now), /^2 /); assert.match(now, new RegExp(`href="#business\\?piece=${pid}(?:&amp;|&)at=trip[^"]+">V-5<`)); assert.doesNotMatch(now, /V-4|thing=/);
  // by the software's own name for them too, and by what stands under a heading
  assert.match(await said(s, "How many trips are for Ash Mill"), /^2 .*Round book/); assert.match(await said(s, `Which ${plural} are finished`), /^5 .*Round book/);
  // a word nobody placed is never answered from the older copy: it says where they are kept, with the way there
  const lost = card(await s.screen(q(`Which ${plural} are urgent`))); assert.match(wordsOf(lost), /can't place “urgent”.*They are kept in Round book now\. Open Round book/); assert.match(lost, new RegExp(`piece=${pid}"`));
});

const GLASS = (day) => `PO,Ordered,Maker,For,Glass,Promised,Came in\n${[["Ash Mill", -9, -12], ["Bay Dairy", -7, ""], ["Cy Farms", -5, ""], ["Dell Inn", 9, ""], ["Ash Mill", -3, ""]].map(([c, due, came], i) => `P-${i + 1},${day(-40 + i)},${["Hale", "Orr"][i % 2]},${c},${6 + i}mm,${day(due)},${came === "" ? "" : day(came)}`).join("\n")}\n`;
const ORDERED = { name: "Glass desk", adds: [{ id: "pane", name: "Pane", plural: "Panes", means: "one line of glass ordered", key: "po", sheet: { po: "PO", ordered: "Ordered", maker: "Maker", who: "For", glass: "Glass", promised: "Promised", came: "Came in" }, properties: { po: T("its number"), ordered: D("when"), maker: T("who makes it"), who: T("who for"), glass: T("what"), promised: D("the day promised"), came: D("the day it came in") } }] };

test("what was ordered and is in is never late, on the sheet or in the software, and a question that would find nothing is not offered", async () => {
  const s = await keptShop((day) => ({ "Glass on order.csv": GLASS(day) })), kind = await s.kindOf("Glass on order.csv"), plural = (await s.setup()).kinds[kind].plural, late = `Which ${plural.toLowerCase()} are late?`;
  assert.match(await said(s, late), /^3 .*P-2.*P-3.*P-5/); assert.doesNotMatch(await said(s, late), /P-1/);
  const offered = async () => [...(await s.screen("")).matchAll(/href="#business\?q=([^"]+)"/g)].map((m) => decodeURIComponent(m[1].replace(/\+/g, " ").replace(/&amp;/g, "&")));
  const pid = await s.build(ORDERED), open = (await s.rows("pane")).filter((e) => ["P-2", "P-3", "P-5"].includes(e.name)); assert.equal(open.length, 3); assert.match(await said(s, late), /^3 .*Glass desk/);
  await s.made({ do: "save", piece: pid, n: 1, ops: open.map((e) => ({ do: "edit", kind: "pane", key: e.key, was: { came: null }, values: { came: s.day(-1) } })) });
  const none = await said(s, late); assert.match(none, /^No .*Glass desk/); assert.doesNotMatch(none, /P-2|P-3/);
  for (const o of await offered()) { const a = await said(s, o); assert.ok(a && !/Glass on order\.csv|can't place/.test(a), `${o}: ${a}`); assert.doesNotMatch(o, /late/); }
});

test("somebody who may not open the software is told it is kept elsewhere, nothing of it, and no count from the older copy", async () => {
  const s = await keptShop((day) => ({ "Site visits.csv": VISITS(day) })), kind = await s.kindOf("Site visits.csv"), plural = (await s.setup()).kinds[kind].plural.toLowerCase(), no = `How many ${plural} have no billed?`; await s.build(ROUNDS);
  for (const as of ["manager", "office"]) { const a = await said(s, no, as); assert.match(a, /are kept in the owner's software now, so the older list on the map isn't counted/, as); assert.doesNotMatch(a, /^3|Round book/, as); assert.doesNotMatch(await s.screen("", as), new RegExp(`q=[^"]*${plural.split(" ")[0]}`), as); }
});

test("a price the team may not see is no heading of theirs there either", async () => {
  const s = await keptShop((day) => ({ "Saddle jobs.csv": `Job,Customer,Due,Price\n${[1, 2, 3, 4].map((i) => `S-${i},Ash Mill,${day(i)},$${i * 100}.00`).join("\n")}\n` })), plural = (await s.setup()).kinds[await s.kindOf("Saddle jobs.csv")].plural.toLowerCase(), over = `Which ${plural} have a price over 250`;
  await s.build({ name: "Bench", adds: [{ id: "bench_job", name: "Bench job", plural: "Bench jobs", means: "one saddle", key: "job", sheet: { job: "Job", who: "Customer", due: "Due", price: "Price" }, properties: { job: T("its number"), who: T("who for"), due: D("the day due"), price: { type: "number", unit: "$", means: "what it is sold for" } } }] }, { open_to: ["warehouse"] });
  assert.match(await said(s, over), /^2 .*S-3.*S-4/); const shut = await said(s, over, "warehouse"); assert.ok(shut); assert.doesNotMatch(shut, /S-3|S-4|\$|^2 /);
});

test("two lists that one piece took in are never counted by either name, and a name of another list is not borrowed", () => {
  const ont = { kinds: { north: { own: true, name: "North slip", plural: "North slips", fields: { slip: { type: "text" } } }, key: { own: true, name: "Key", plural: "Keys", fields: {} } }, things: () => [{ _key: "old" }], hides: () => false };
  const map = withLive(ont, { lists: [{ kind: "north", piece: "p1", name: "Yard", shut: true }] }); assert.deepEqual(map.things("north"), []); assert.equal(map.things("key").length, 1);
  const two = withLive(ont, { lists: [{ kind: "north", piece: "p1", name: "Yard", def: { ...ont.kinds.north, also: ["Keys", "Slips"] }, rows: [] }] }); assert.deepEqual(two.kinds.north.also, ["Slips"]);
  assert.equal(withLive(ont, {}), ont);
  // and it says which lists are one there, and where
  const shut = liveList({ kind: "north", piece: "p1", name: "Yard", shared: true, beside: ["Gone home"] }, { def: ont.kinds.north, kind: {}, entries: [] }), said = askOwn("how many north slips", { ont: withLive(ont, { lists: [shut] }), today: "2026-06-10", times: (t) => ({ left: t, spans: [] }) });
  assert.equal(said.unsure.say, "Your “North slips” list is one list with “Gone home” in Yard now, so I can't count it by itself."); assert.deepEqual(said.unsure.opens, { piece: "p1", name: "Yard" });
});

test("a rule and a saved list made before the software took its list over say that what they read is the older list, with the way to the newest", async () => {
  const s = await keptShop((day) => ({ "Site visits.csv": VISITS(day), "Invoices.csv": `Invoice,Date,Customer,Item,Qty,Price,Amount\n${[1, 2, 3, 4, 5, 6].map((i) => `${100 + i},${day(-i)},Ash Mill,Wasp nest,1,${i * 10}.00,${i * 10}.00`).join("\n")}\n` })), kind = await s.kindOf("Site visits.csv");
  const on = async (form) => s.good({ rule: { do: "keep", form: { about: `k:${kind}`, where: [{ p: "billed", op: "no" }], ...form } } });
  await on({ what: "tell", who: "owner", name: "Not billed" }); await on({ what: "give", who: "owner", name: "Bill these" });
  const inputs = await s.app.store.inputs(s.app.id), rules = inputs.setup.rules, list = inputs.own.find((o) => o.name === rules.find((r) => r.list).list.name);
  const at = [...rules.map((r) => `rule=${r.id}`), `tool=${encodeURIComponent(list.name)}`], note = (html) => /<p class="ow-reach" data-on-older>[\s\S]*?<\/p>/.exec(html)?.[0] ?? "";
  for (const q of at) { const html = await s.screen(q); assert.match(html, /om-back/, q); assert.equal(note(html), "", q); }
  const pid = await s.build(ROUNDS);
  for (const q of at) { const n = note(await s.screen(q)); assert.match(wordsOf(n), /^This (watches|reads) .+ as they came in, which is the older list\. Round book keeps these now, so a change made there doesn't show here\. Open Round book$/, q); assert.match(n, new RegExp(`href="#business\\?piece=${pid}"`), q); }
  // somebody who can't open that software hears nothing of its name
  const theirs = await s.screen(at.at(-1), "manager"); assert.match(wordsOf(note(theirs)), /which is the older list\. The newest is in the owner's software\.$/); assert.doesNotMatch(theirs, /Round book/);
});
