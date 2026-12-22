// lib/own_watch.js: who is new on a kept list and who left, from the hourly pass to Today. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore } from "./agent_store.js";
import { morningPushes, newOnLists } from "./owner_mornings.js";
import { ownCard } from "./owner_page.js";
import { NEVER_SAY, ownerView } from "./owner.js";
import { keptResult, readOwn } from "./own.js";
import { keepVersion, putBack } from "./argo.js";
import { MAX_NAMES, lookAt, newsOf } from "./own_watch.js";
import { MAX_ROWS } from "./model.js";
import { businessKey } from "./importer.js";

const row = (line, who, when) => ({ line, who, when, what: "Flour 50 lb", code: "FLR50", qty: 1, unitCents: 2500, cents: 2500, invoice: String(1000 + line) });
// Ann last ordered Nov 2, Bo Nov 20, Cy Nov 24; Dee orders on the day the file reaches, so it says how far the file goes
const OLD = [row(2, "Ann's Diner", "2026-11-02"), row(3, "Bo's Grill", "2026-11-20"), row(4, "Cy's Cafe", "2026-11-24")];
const to = (...more) => [...OLD, ...more];
const TUE = to(row(5, "Dee's Deli", "2026-12-01"));
const THU = to(row(5, "Dee's Deli", "2026-12-01"), row(6, "Ann's Diner", "2026-12-09"), row(7, "Dee's Deli", "2026-12-09"));   // Ann came back; Bo and Cy past 14 days
const made = (raw) => ({ ...readOwn({ name: "Gone quiet", asked: "Who hasn't ordered in two weeks?", measure: "days_since_order", op: "over", value: 14, every: "day", ...raw }, { rows: OLD }).own, made_at: "2026-11-30T15:00:00Z" });
const LIST = made();
const look = (rows, asOf, today, last, own = [LIST]) => lookAt(own, { rows }, asOf, { today, last });

test("the first look is what the list found; the next says who came on and who left, and an unchanged one says nothing", () => {
  const one = look(TUE, "2026-12-01", "2026-12-02", null);
  assert.deepEqual([one.moved, one.news], [true, []]);
  assert.deepEqual(one.look.lists["Gone quiet"].on, Object.fromEntries([[businessKey("Ann's Diner"), ["Ann's Diner", null]]]));
  const same = look(TUE, "2026-12-01", "2026-12-03", one.look);
  assert.deepEqual([same.moved, same.news], [false, []]);
  const two = look(THU, "2026-12-09", "2026-12-10", one.look);
  assert.deepEqual(two.news, [{ name: "Gone quiet", total: 2, came: ["Bo's Grill", "Cy's Cafe"], left: ["Ann's Diner"] }]);
  assert.deepEqual(Object.values(two.look.lists["Gone quiet"].on), [["Bo's Grill", "2026-12-10"], ["Cy's Cafe", "2026-12-10"]]);
  // one that left days ago and is back is not news a second time
  const back = look(TUE, "2026-12-01", "2026-12-11", two.look);
  assert.deepEqual(back.news[0].came, []);
});

test("news is told for a week, and never for a list before its first look, changed, or kept again", () => {
  const last = look(THU, "2026-12-09", "2026-12-10", look(TUE, "2026-12-01", "2026-12-02", null).look).look;
  const r = { rows: [{ who: "Bo's Grill" }, { who: "Cy's Cafe" }], total: 2, needs: null }, inputs = { rows: THU };
  const on = (o, today, l = last) => { const w = newsOf(o, r, inputs, { today, last: l }); return w && { came: r.rows.map((x) => x.who).filter(w.isNew), left: w.left }; };
  assert.deepEqual(on(LIST, "2026-12-16"), { came: ["Bo's Grill", "Cy's Cafe"], left: ["Ann's Diner"] });
  assert.deepEqual(on(LIST, "2026-12-17"), { came: [], left: [] });
  assert.equal(on(LIST, "2026-12-10", null), null);
  assert.equal(on(made({ value: 10 }), "2026-12-10"), null);
  assert.equal(on({ ...LIST, made_at: "2026-12-10T15:00:00Z" }, "2026-12-10"), null);
});

test("a list is set beside its own last day; one that needs a file, or is too long to hold whole, keeps what it held", () => {
  const friday = made({ every: "friday" });
  const one = look(TUE, "2026-12-01", "2026-12-04", null, [friday]);
  const thursday = look(THU, "2026-12-09", "2026-12-10", one.look, [friday]);
  assert.deepEqual([thursday.moved, thursday.look.lists], [false, one.look.lists]);
  assert.equal(look(THU, "2026-12-09", "2026-12-11", one.look, [friday]).news[0].came.length, 2);
  const stock = made({ name: "Low", measure: "days_of_stock", op: "under", value: 10 });
  assert.deepEqual(look(TUE, "2026-12-01", "2026-12-02", null, [stock]).look.lists, {}, "no stock count yet");
  // a query hands back at most MAX_ROWS rows: at that length a name could come and go with nothing changed
  assert.ok(MAX_NAMES < MAX_ROWS);
  const many = Array.from({ length: MAX_ROWS + 5 }, (_, i) => row(i + 10, `Shop ${i}`, "2026-12-01"));
  const q = { ...readOwn({ name: "Orders", asked: "Every customer", query: { table: "accounts", fields: ["account"] } }, { rows: many }).own };
  assert.deepEqual(look(many, "2026-12-01", "2026-12-02", null, [q]).look.lists, {});
  // the same with a line that leaves few on it: the cut comes before the line, so the few are not the whole of it
  const lined = readOwn({ name: "Big", asked: "Who spends a lot?", query: { table: "accounts", fields: ["account", "spend_usd"] }, line: { field: "spend_usd", op: "over", value: 100 } }, { rows: many }).own;
  assert.deepEqual(look(many, "2026-12-01", "2026-12-02", null, [lined]).look.lists, {});
});

test("a changed spelling is not somebody new, for a customer or an item, and a list by any name is held", () => {
  const spelt = TUE.map((r) => (r.who === "Ann's Diner" ? { ...r, who: "ANNS DINER LLC" } : r));
  const odd = made({ name: "__proto__" });
  const one = look(TUE, "2026-12-01", "2026-12-02", null, [LIST, odd]);
  const two = look(spelt, "2026-12-01", "2026-12-03", JSON.parse(JSON.stringify(one.look)), [LIST, odd]);
  assert.deepEqual([two.moved, two.news], [false, []]);
  const items = { ...readOwn({ name: "Items", asked: "What sells?", query: { table: "invoice_lines", group_by: ["item"], measures: [{ op: "count" }] } }, { rows: TUE }).own };
  assert.ok(items.query, "the list reads");
  const was = look(TUE, "2026-12-01", "2026-12-02", null, [items]);
  assert.equal(Object.keys(was.look.lists.Items.on).length, 1);
  assert.deepEqual(look(TUE.map((r) => ({ ...r, what: "Flour, 50 lb bag" })), "2026-12-01", "2026-12-03", was.look, [items]).news, []);
});

const at = "2026-11-30T15:00:00Z";
const client = (rows, own = [LIST]) => ({ setup: { business: "Trial Supply", steps: { opened_at: at } }, invoices: { name: "a.csv", rows, at }, own: { name: "Your own", rows: own, at }, contact: { email: "owner@invented.example", business: "Trial Supply" } });
const AM = (d) => new Date(`2026-12-${d}T14:00:00Z`);   // 8:00 where the owner is

test("the morning pass: one push naming who is new, once, nothing on a quiet morning, and Monday's push is not doubled", async () => {
  const store = memoryStore({ clients: { t: client(TUE) } });
  const pushes = () => store.outbox.filter((e) => e.type === "push" && e.body.kind === "new_on_lists");
  assert.equal((await morningPushes({ store, now: AM("02") })).fresh, 0, "the first look");
  await morningPushes({ store, now: AM("03") });
  assert.equal(store.logs.filter((l) => l.what === "lists_watched").length, 1, "nothing moved, nothing written");
  await store.putInput("t", "invoices", { name: "b.csv", rows: THU, at: "2026-12-09T20:00:00Z" });
  assert.equal(newOnLists({ inputs: await store.inputs("t"), now: new Date("2026-12-10T20:00:00Z"), watched: await store.watched("t") }).push, null, "not in the afternoon");
  assert.equal((await morningPushes({ store, now: AM("10") })).fresh, 1);
  assert.equal((await morningPushes({ store, now: new Date(AM("10").getTime() + 3600000) })).fresh, 0);
  assert.deepEqual(pushes().map((e) => [e.client_id, e.body.title, e.body.body]), [["t", "New on your lists", "Gone quiet: Bo's Grill and Cy's Cafe. From your own files. It is on Today."]]);

  const mon = memoryStore({ clients: { t: client(TUE) } });
  await morningPushes({ store: mon, now: AM("02") });
  await mon.putInput("t", "invoices", { name: "b.csv", rows: THU, at });
  const r = await morningPushes({ store: mon, now: AM("14") });
  assert.deepEqual([r.monday, r.fresh], [1, 0]);
  assert.match(mon.outbox.at(-1).body.body, /^Gone quiet: 2, 2 new: Bo's Grill and Cy's Cafe\./, "Monday's own push names who is new");
  assert.equal((await mon.watched("t")).day, "2026-12-14");
  // no list moved before Monday's push, then a file lands and the next pass that morning finds somebody new
  const later = memoryStore({ clients: { t: client(TUE) } });
  await morningPushes({ store: later, now: AM("02") });
  assert.equal((await morningPushes({ store: later, now: AM("14") })).monday, 1);
  await later.putInput("t", "invoices", { name: "b.csv", rows: THU, at });
  assert.deepEqual(await morningPushes({ store: later, now: new Date(AM("14").getTime() + 3600000) }), { first: 0, monday: 0, fresh: 0, report: 0, failed: [] });
});

test("Today: a file that lands after the morning marks who is new at once, first on the list, and says who left", async () => {
  const store = memoryStore({ clients: { t: client(TUE) } });
  await morningPushes({ store, now: AM("02") });
  await store.putInput("t", "invoices", { name: "b.csv", rows: THU, at });
  const args = async () => ({ inputs: await store.inputs("t"), log: [{ what: "done", at: "2026-12-10T14:00:00Z" }], owner: { name: "Pat" }, now: AM("10") });
  const v = ownerView({ ...(await args()), watched: await store.watched("t") });
  assert.equal(v.line, "Your list Gone quiet has 2 today, 2 new.");
  const html = ownCard(v.own);
  assert.match(html, />Gone quiet<\/a><\/b> · 2, 2 new</);
  assert.match(html, /<span class="ws-state">New<\/span> <a class="ow-named" href="#business\?thing=customer&amp;key=[^"]+"><b>Bo&#39;s Grill<\/b><\/a>/);
  assert.match(html, /No longer on it: Ann&#39;s Diner\./);
  assert.equal(NEVER_SAY.exec(html.replace(/<[^>]+>/g, " ")), null);
  assert.doesNotMatch(html, /[\u2013\u2014]/);
  const before = ownerView(await args());
  assert.equal(before.line, "Your list Gone quiet has 2 today.", "with no look yet, as it was");
  assert.doesNotMatch(ownCard(before.own), />New</);
});

test("a list a release breaks, mends or shows from an earlier version moves nobody on or off it, and one put back starts over (docs/build/ARGO.md)", () => {
  const one = look(TUE, "2026-12-01", "2026-12-02", null);
  const inputs = { rows: THU }, opts = { today: "2026-12-10", last: one.look };
  // held, and recalled to an earlier version: what was held of it stays as it was, and nothing is news
  const broken = { ...LIST, measure: "gone_from_this_release" }, recalled = { ...broken, versions: [LIST] };
  for (const o of [broken, recalled]) {
    const last = { ...one.look, lists: { [o.name]: { ...one.look.lists[o.name], id: look(TUE, "2026-12-01", "2026-12-02", null, [o]).look.lists[o.name]?.id ?? JSON.stringify((({ name: _n, asked: _a, ...x }) => x)(o)) } } };
    const l = look(THU, "2026-12-09", "2026-12-10", last, [o]);
    assert.deepEqual([l.moved, l.news, l.look.lists], [false, [], last.lists]);
    assert.equal(newsOf(o, keptResult(o, inputs, "2026-12-09"), inputs, { ...opts, last }), null);
  }
  // changed through the owner's AI, then put back in Built: each is a fresh look, with nothing told
  const changed = keepVersion([LIST], { ...LIST, value: 5 }, "2026-12-03T15:00:00Z").list;
  const back = putBack(changed, LIST.name, "2026-12-04T15:00:00Z").list;
  for (const own of [changed, back]) assert.deepEqual(look(THU, "2026-12-09", "2026-12-10", one.look, own).news, []);
  assert.equal(back[0].value, LIST.value);
});
