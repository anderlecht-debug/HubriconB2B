// What a kept list brought, on the Record (lib/agent.js steps 6d and 7, lib/own_proof.js): the agent seals what each
// list of costs or prices shows, one call for a list and a month, sends nothing, and grades the call from the owner's
// own files once the month is over. A graded call is what the month's line and the charge already count
// (lib/owner_month.js, engine golive.month_proof), so these tests end on the fields those two read. Every business,
// account and figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyBundle } from "../assets/verify.js";
import { OWN_MOVES, runAgent } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { readOwn } from "./own.js";
import { BUILT, READ_AFTER_DAYS, builtSoFar, sealedRows } from "./own_proof.js";
import { PROVEN_CENTS, monthProof } from "./owner_month.js";
import { ownerView } from "./owner.js";
import { ownerPage } from "./owner_page.js";

const DAY = 86400000, D0 = Date.UTC(2026, 5, 1);   // day 0 is 2026-06-01
const d = (n) => new Date(D0 + n * DAY).toISOString().slice(0, 10);
const noon = (n) => `${d(n)}T12:00:00.000Z`;
let n = 1, b = 1;
const inv = (who, day, code, qty, unitCents) => ({ line: ++n, who, when: d(day), what: `Item ${code}`, code, qty, unitCents, cents: qty * unitCents, invoice: `${who}-${day}` });
const bill = (supplier, day, code, qty, unitCents) => ({ line: ++b, supplier, when: d(day), what: `Item ${code}`, code, qty, unitCents, cents: qty * unitCents, credit: false });
const OTHERS = ["Oak", "Pine", "Quay", "Reed"];
// item X went from $10 to $11 before day 0. Ames was left on $10, and pays $11 from day 20. Brill was left on $10 too:
// it had not bought since day -50, so it first shows on the list after its order of day 12, and it pays $11 from day 40.
const ROWS = [
  ...OTHERS.flatMap((who) => [[-60, 1000], [-30, 1100], [-3, 1100], [10, 1100], [25, 1100], [38, 1100], [50, 1100], [65, 1100], [80, 1100], [95, 1100]].map(([day, unit]) => inv(who, day, "X", 10, unit))),
  ...[[-60, 1000], [-40, 1000], [-20, 1000], [-2, 1000], [20, 1100], [45, 1100], [70, 1100]].map(([day, unit]) => inv("Ames", day, "X", 100, unit)),
  ...[[-50, 1000], [12, 1000], [40, 1100], [72, 1100]].map(([day, unit]) => inv("Brill", day, "X", 100, unit)),
  // an account that buys something else every day, so an export reaches the day before it was made
  ...Array.from({ length: 130 }, (_, i) => inv("Daily", i - 29, "D", 1, 100)),
];
// Northgate's item X went from $7.00 to $7.70 before day 0, came back to $7.35 on day 35 and to $6.50 on day 65
const BILLS = [bill("Northgate", -70, "X", 100, 700), bill("Northgate", -35, "X", 100, 770), bill("Northgate", -5, "X", 100, 770), bill("Northgate", 35, "X", 100, 735), bill("Northgate", 65, "X", 100, 650)];
const make = (raw) => { const r = readOwn({ asked: "test", every: "monday", ...raw }, { rows: ROWS }); assert.ok(r.own, r.say); return { ...r.own, made_at: noon(-1) }; };
const COSTS = make({ name: "Suppliers that went up", reading: "supplier_rises" });
const PRICES = make({ name: "On an old price", query: { table: "prices", where: [{ field: "current", op: "=", value: true }, { field: "from", op: "<", value: d(-30) }, { field: "to", op: ">=", value: d(-30) }], group_by: ["account"], measures: [{ op: "count" }] } });
const QUIET = make({ name: "Quiet", measure: "days_since_order", op: "over", value: 30 });
const KEPT = [COSTS, PRICES, QUIET];
// the first $1,000 was charged at noon on day -30: month 2 is days 0 to 29, month 3 days 30 to 59, month 4 days 60 to 89
const STARTED = noon(-30);

/** A store whose files are the rows dated before `day`, as an export made that morning would hold them. */
async function fileOf(store, day, own = KEPT) {
  await store.putInput("c1", "invoices", { name: "MADE-UP-invoices.csv", rows: ROWS.filter((r) => r.when < d(day)), at: noon(day) });
  await store.putInput("c1", "bills", { name: "MADE-UP-bills.csv", rows: BILLS.filter((r) => r.when < d(day)), at: noon(day) });
  await store.putInput("c1", "own", { name: "Your own", rows: own, at: noon(day) });
}
const start = () => memoryStore({ clients: { c1: { setup: { business: "Made-up Supply" }, contact: { business: "Made-up Supply", started_at: STARTED } } } });
const run = async (store, day, own) => { await fileOf(store, day, own); return runAgent({ store, clientId: "c1", trigger: "file", now: new Date(`${d(day)}T15:00:00Z`) }); };
const built = async (store) => (await store.calls("c1")).filter((c) => c.kind === BUILT).sort((a, b) => (a.issued_at < b.issued_at ? -1 : a.issued_at > b.issued_at ? 1 : a.evidence.list < b.evidence.list ? -1 : 1));
const said = (c) => [c.evidence.list, c.evidence.window.from, c.state, c.credited_cents ?? null];

test("a kept list of costs or prices is sealed the day it first shows a row: one call for a list and a month, nothing sent", async () => {
  assert.equal(OWN_MOVES, false, "the engineer makes no move of its own");
  const store = start();
  const first = await run(store, 0);
  assert.equal(first.built.length, 2, "the list of costs and the list of prices; the list of quiet accounts cannot be read, so it has no call");
  assert.deepEqual(first.sealed, first.built, "and nothing else is sealed");
  assert.deepEqual(first.called, []);
  const calls = await built(store);
  assert.deepEqual(calls.map((c) => [c.evidence.list, c.evidence.reads, c.grade, c.state, c.band, c.expected_impact_usd]), [
    ["On an old price", "more_per_sale", "direct", "out", null, null],
    ["Suppliers that went up", "spent_less", "direct", "out", null, null],
  ]);
  assert.deepEqual(calls.map((c) => c.evidence.window), [{ from: d(0), to: d(30) }, { from: d(0), to: d(30) }], "month 2 of the months that run from the charge at signing");
  assert.deepEqual(calls[0].evidence.rows, [{ who: "Ames", day: d(0) }]);
  assert.deepEqual(calls[1].evidence.rows, [{ who: "Northgate · Item X", supplier: "Northgate", item: "X", floorCents: 700, day: d(0) }]);
  assert.match(calls[0].action_text, /^Count what your list "On an old price" brought from Jun 1 to Jun 30: more taken in on what a customer already buys, on your own files, after the list showed it\.$/);
  // sealed before anything is read: the Record holds a called entry for each, and it checks out
  const record = await store.record("c1");
  assert.deepEqual(record.entries.map((e) => e.entry), ["called", "called"]);
  assert.equal(verifyBundle(record).status, "ok");
  assert.deepEqual(store.outbox.filter((e) => e.type === "send" || e.type === "push"), [], "nothing is sent to anyone, and nothing is pushed");
  // the next run the same day, and the next week, seal nothing more
  assert.deepEqual((await run(store, 0)).sealed, []);
  assert.deepEqual((await run(store, 7)).sealed, []);
});

test("a row that first shows in the middle of a month is sealed that day, in a call of its own", async () => {
  const store = start();
  await run(store, 0);
  const later = await run(store, 14);
  assert.equal(later.built.length, 1);
  const calls = await built(store), brill = calls.at(-1);
  assert.deepEqual([brill.evidence.list, brill.evidence.window, brill.evidence.rows], ["On an old price", { from: d(0), to: d(30) }, [{ who: "Brill", day: d(14) }]]);
  assert.deepEqual(sealedRows(calls).map((r) => [r.list, r.who, r.day]).sort(), [["On an old price", "Ames", d(0)], ["On an old price", "Brill", d(14)], ["Suppliers that went up", "Northgate · Item X", d(0)]]);
});

test("a month's calls are read once the month is over and the invoices reach a week past it, and each line counts once", async () => {
  const store = start();
  await run(store, 0);
  await run(store, 14);
  // day 31: month 3 has begun. Each list gets its call for month 3, carrying every row sealed so far with its first day
  const flip = await run(store, 31);
  assert.equal(flip.built.length, 2);
  assert.deepEqual(flip.graded, [], "month 2 is over, and its invoices do not reach a week past it yet");
  assert.equal(flip.waiting.length, 3);
  let calls = await built(store);
  assert.deepEqual(calls.filter((c) => c.evidence.window.from === d(30)).map((c) => [c.evidence.list, c.evidence.rows.map((r) => [r.who, r.day])]), [
    ["On an old price", [["Ames", d(0)], ["Brill", d(14)]]],
    ["Suppliers that went up", [["Northgate · Item X", d(0)]]],
  ]);
  // day 37: the invoices reach day 36, a week past month 2's last day
  const read = await run(store, 30 + READ_AFTER_DAYS);
  assert.equal(read.graded.length, 3);
  calls = await built(store);
  assert.deepEqual(calls.filter((c) => c.evidence.window.from === d(0)).map(said), [
    // Ames paid $1 more on a hundred on day 20: $100, counted whole
    ["On an old price", d(0), "landed", 10000],
    // no bill of month 2 was under the $7.70 the cost had gone up to
    ["Suppliers that went up", d(0), "missed", 0],
    // Brill was still on $10 all of month 2
    ["On an old price", d(0), "missed", 0],
  ]);
  const ames = calls[0];
  assert.match(ames.measured.says, /^1 of the 1 row this list had shown brought \$100 from Jun 1 to Jun 30, on your files as they stood on Jul 7\.$/);
  assert.deepEqual(ames.measured.basis.parts.map((p) => [p.who, p.cents, p.paid_cents]), [["Ames", 10000, 10000]]);
  assert.equal(ames.claimed_lines.length, 1);
  // month 3, read on day 67: $35 on the supplier's bill of day 35; Ames's hundred of day 45 and Brill's of day 40, whole
  await run(store, 61);
  await run(store, 60 + READ_AFTER_DAYS);
  calls = await built(store);
  assert.deepEqual(calls.filter((c) => c.evidence.window.from === d(30)).map(said), [["On an old price", d(30), "landed", 20000], ["Suppliers that went up", d(30), "landed", 3500]]);
  // the Record: every call sealed, every reading sealed after it, and it checks out
  const record = await store.record("c1");
  assert.equal(record.entries.filter((e) => e.entry === "called").length, 7);
  assert.equal(record.entries.filter((e) => e.entry === "measured").length, 5);
  assert.equal(verifyBundle(record).status, "ok");
  assert.deepEqual(store.outbox.filter((e) => e.type === "send" || e.type === "push"), []);
  // what the charge reads (engine golive.month_proof): calls made in the month, graded landed, at the cents credited
  const all = await store.calls("c1");
  const month3 = monthProof({ calls: all, startedAt: STARTED, now: new Date(`${d(45)}T15:00:00Z`) });
  assert.equal(month3.k, 3);
  assert.equal(month3.cents, 23500);
  assert.ok(month3.cents < PROVEN_CENTS);
  // the four things the engine reads off a call, on every one read: its state, the day it was made (inside the month
  // it is for), the cents it credited and the day it was graded (engine/tests/test_golive.py holds the other side)
  const graded = all.filter((c) => c.kind === BUILT && c.measured);
  assert.equal(graded.length, 5);
  for (const c of graded) {
    assert.ok(c.state === "landed" || c.state === "missed");
    assert.ok(c.issued_at.slice(0, 10) >= c.evidence.window.from && c.issued_at.slice(0, 10) < c.evidence.window.to, "made inside its own month");
    assert.ok(Number.isInteger(c.credited_cents) && (c.state === "landed") === (c.credited_cents > 0));
    assert.ok(!Number.isNaN(Date.parse(c.measured.at)) && c.measured.at > c.issued_at);
  }
});

test("a list the owner no longer keeps shows nothing new, and what it showed while it was kept is still read", async () => {
  const store = start();
  await run(store, 0);
  // the owner drops the list of prices on day 5; Brill, first on it on day 12, is never sealed
  await run(store, 14, [COSTS, QUIET]);
  await run(store, 31, [COSTS, QUIET]);
  await run(store, 61, [COSTS, QUIET]);
  await run(store, 60 + READ_AFTER_DAYS, [COSTS, QUIET]);
  const calls = await built(store);
  assert.deepEqual(sealedRows(calls).map((r) => r.who).sort(), ["Ames", "Northgate · Item X"]);
  assert.deepEqual(calls.filter((c) => c.evidence.list === "On an old price").map(said), [
    ["On an old price", d(0), "landed", 10000], ["On an old price", d(30), "landed", 10000], ["On an old price", d(60), "out", null]]);
});

test("the month's line shows what the sealed rows have brought so far, before the month's calls are read", async () => {
  const store = start();
  await run(store, 0);
  await run(store, 14);
  await run(store, 31);
  // day 48: Ames paid $11 on day 45 and Brill on day 40, and the other accounts have not bought since, so nothing says
  // yet how far everyone's prices moved: only the supplier's bill is read
  await run(store, 48);
  let calls = await store.calls("c1"), inputs = await store.inputs("c1");
  assert.deepEqual(builtSoFar({ calls, inputs, from: d(30), to: d(60) }).parts.map((p) => [p.who, p.cents]), [["Northgate · Item X", 3500]]);
  await run(store, 52);
  calls = await store.calls("c1"); inputs = await store.inputs("c1");
  const soFar = builtSoFar({ calls, inputs, from: d(30), to: d(60) });
  assert.deepEqual(soFar.parts.map((p) => [p.who, p.cents]).sort(), [["Ames", 10000], ["Brill", 10000], ["Northgate · Item X", 3500]]);
  assert.equal(soFar.cents, 23500);
  const line = monthProof({ calls, startedAt: STARTED, now: new Date(`${d(52)}T15:00:00Z`), built: soFar });
  assert.equal(line.cents, 0, "nothing of month 3 is graded yet");
  assert.equal(line.so_far, 23500);
  assert.equal(line.money, "$235");
  assert.deepEqual(line.line, { money: "$235", rest: " of $1,000 proven this month so far." });
  assert.equal(line.reading, 2, "the two lists' calls for the month, still out");
  assert.match(line.note, /read once more when the month is over\. An account you kept or won back is not counted\.$/);
  assert.deepEqual(line.parts.map((p) => p.money).sort(), ["$100", "$100", "$35"]);
});

test("in the app: the month's line with each row under it, and the Record tab with each list's month in its own words", async () => {
  const store = start();
  for (const day of [0, 14, 31, 30 + READ_AFTER_DAYS, 52]) await run(store, day);
  const now = new Date(`${d(52)}T15:00:00Z`);
  const v = ownerView({ inputs: await store.inputs("c1"), calls: await store.calls("c1"), log: await store.recent("c1"), record: await store.record("c1"),
    owner: { name: "Dale", business: "Made-up Supply", started_at: STARTED }, now });
  const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  // Today: month 3 so far, read off the files as they stand, and what each row brought
  assert.deepEqual([v.month.k, v.month.cents, v.month.so_far, v.month.reading], [3, 0, 23500, 2]);
  const home = ownerPage(v, { room: "home" });
  assert.equal(home.split("data-month-part").length - 1, 3);
  // each part opens to its supplier or customer on the owner's map, where the lines behind it are cited
  assert.equal(home.split("data-month-map").length - 1, 3);
  assert.ok(home.includes('href="#business?thing=supplier&amp;key=northgate"'), home.match(/data-month-part[^]*?<\/p>/)?.[0]);
  assert.ok(text(home).includes("$235 of $1,000 proven this month so far."), text(home).slice(0, 900));
  assert.ok(text(home).includes("It is read off your files as they stand today, and read once more when the month is over. An account you kept or won back is not counted."));
  assert.ok(text(home).includes("Northgate · Item X cost you $35 less than at the cost it had gone up to, on what you bought from Jul 1 to Jul 30."));
  // nothing of it is among the moves: nothing was sent, and nothing waits for a yes
  assert.equal(v.calls.feed.rows, 0);
  assert.deepEqual(v.calls.coming, []);
  // the Record: five calls sealed, three read (month 2's), one of them counted
  assert.deepEqual(v.verdict.lists, { read: 3, counted: 1, money: "$100", lead: "From the lists you keep:", rest: "counted so far. 1 of 3 monthly readings counted something." });
  assert.equal(v.verdict.line, null, "no move of Hubris's own is on it");
  assert.equal(v.verdict.pending, "2 more are sealed and not graded yet.");
  assert.deepEqual(v.verdict.list.map((c) => c.verdict).sort(), ["Being read", "Being read", "Counted", "Nothing counted", "Nothing counted"]);
  const record = text(ownerPage(v, { room: "record" }));
  assert.ok(record.includes("From the lists you keep: $100 counted so far. 1 of 3 monthly readings counted something."), record.slice(0, 900));
  assert.ok(record.includes("EVERYTHING SEALED · 5"));
  assert.ok(record.includes('Count what your list "On an old price" brought from Jun 1 to Jun 30: more taken in on what a customer already buys, on your own files, after the list showed it.'));
  assert.ok(record.includes("The rows it reads: Ames (first shown Jun 1, 2026)."));
  assert.ok(record.includes("Read on Jul 8, 2026, on your files from Jun 1, 2026 to Jun 30, 2026."));
  assert.ok(record.includes("1 of the 1 row this list had shown brought $100 from Jun 1 to Jun 30"));
  assert.ok(record.includes("It is read on your files from Jul 1, 2026 to Jul 30, 2026, once they reach a week past the last day."));
  assert.doesNotMatch(record, /Called \$|CALLED|SENT|low end of its range|30 days after it goes out/, "a list is never called, sent, or held to a range");
});
