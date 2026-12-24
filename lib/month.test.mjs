// What a month came to (lib/month.js, lib/month_page.js; docs/build/MONTH.md): an invented business run through November
// on several files, asked the way a browser asks, its page set beside counts made here by hand. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROLES, seatOf } from "./access.js";
import { runAgent } from "./agent.js";
import { memoryStore, supabaseStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { handleOwner } from "./owner_route.js";
import { MAX_FOLLOWED, changesSince, emptyState, monthBy, monthCard, monthFrom, readMonth, replay } from "./month.js";
import { monthCardHtml, monthScreen } from "./month_page.js";

const A = "11111111-1111-4111-8111-111111111111";
const line = (no, who, when, due, cents, more = {}) => ({ line: +String(no).replace(/\D/g, "") * 10 + (more.n ?? 0), who, invoice: String(no), when, due, what: more.what ?? "Steel plate", code: more.code ?? "SP-2", qty: 1, unitCents: cents, cents });
/**
 * Late when November begins: 101 to 107. 108 falls due on the 10th. 104 carries a credit, so it is $900.00. CM9 is a
 * credit on its own, of $40.
 */
const ROWS = [
  line(101, "Harlow Machine", "2026-09-10", "2026-10-10", 71337), line(102, "Harlow Machine", "2026-09-12", "2026-10-12", 41011),
  line(103, "Zeller Tool", "2026-09-14", "2026-10-14", 12345), line(104, "Zeller Tool", "2026-09-15", "2026-10-15", 99999), line(104, "Zeller Tool", "2026-09-15", "2026-10-15", -9999, { n: 1, what: "Credit, plate cut short", code: "CR" }),
  line(105, "Zeller Tool", "2026-09-16", "2026-10-16", 150000), line(106, "Marsh Pumps", "2026-09-17", "2026-10-17", 64000), line(107, "Marsh Pumps", "2026-09-18", "2026-10-18", 5000),
  line(108, "Marsh Pumps", "2026-10-11", "2026-11-10", 30000), { ...line(9, "Harlow Machine", "2026-09-20", "2026-10-20", -4000), invoice: "CM9" },
  line(119, "Harlow Machine", "2026-10-30", "2027-01-30", 1000)];
const LATE = { id: "o1", name: "Late invoices", asked: "Who owes me?", recipe: "late_invoices", inputs: {}, every: "day", made_at: "2026-10-05T09:00:00.000Z" };
const BIG = { id: "o2", name: "Big and open", asked: "What is open over 500?", every: "day", made_at: "2026-10-06T09:00:00.000Z", tool: { of: "order", name: "Big and open", where: [{ property: "open", op: "=", value: true }, { property: "total_usd", op: ">", value: 500 }], filters: [], blocks: [{ id: "rows", block: "table", show: ["account", "total_usd"], sort: [{ by: "total_usd", dir: "desc" }], limit: 20 }] } };
const PEOPLE = ["manager", "office", "warehouse"].map((role) => ({ id: `p-${role}`, client_id: A, user_id: role, email: `${role}@marlow.example`, name: `${role} person`, role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, added_at: "2026-10-01T00:00:00Z", removed_at: null }));
const receivables = (rows) => ["Invoice No,Invoice Date,Due Date,Amount,Paid Date,Open Balance", ...rows].join("\n");
/** What the customers owe, as their accounting says it: every invoice, with the day it was paid or what is left. */
const DUE = { 101: ["2026-10-10", "713.37"], 102: ["2026-10-12", "410.11"], 103: ["2026-10-14", "123.45"], 104: ["2026-10-15", "900.00"], 105: ["2026-10-16", "1500.00"], 106: ["2026-10-17", "640.00"], 107: ["2026-10-18", "50.00"], 108: ["2026-11-10", "300.00"], CM9: ["2026-10-20", "-40.00"] };
const owed = (paid = {}, left = {}) => receivables(Object.entries(DUE).map(([no, [due, amount]]) => [no, "2026-09-10", due, amount, paid[no] ?? "", paid[no] ? "0" : left[no] ?? amount].join(",")));

function rig(setup = {}, { own = [LATE, BIG], rows = ROWS } = {}) {
  const store = memoryStore({ clients: { [A]: { setup: { business: "Marlow Fabrication", steps: { opened_at: "2026-10-01T00:00:00Z", map_at: "x" }, time_zone: "America/Chicago", ...setup }, invoices: { name: "sales.csv", rows, at: "2026-10-31T12:00:00Z" }, own: { name: "Your own", rows: own, at: "2026-10-06T09:00:00Z" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow Fabrication", contact_name: "Ada Marlow" }], client_users: [{ client_id: A, user_id: "ua" }], business_people: PEOPLE, access_log: [] },
    { users: [{ id: "ua", email: "ada@marlow.example" }], sessions: Object.fromEntries(["ua", ...PEOPLE.map((p) => p.role)].map((id) => [`tok-${id}`, { id, email: id === "ua" ? "ada@marlow.example" : `${id}@marlow.example` }])) });
  const ask = async (now, who, body = null, query = "") => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => new Date(now) });
    return { status: r.status, body: await r.json() };
  };
  const pass = (now) => runAgent({ store, clientId: A, now: new Date(now) });
  const send = async (now, name, text) => { const r = await ask(now, "ua", { file: { name, text } }); assert.equal(r.status, 200, r.body.say); return r.body; };
  const work = async (now, who, list, nos, set) => {
    const { setup: s } = await store.inputs(A), key = (no) => `${ROWS.find((r) => r.invoice === no).who.toLowerCase()}|${no.toLowerCase()}`;
    const r = await ask(now, who, { work: { list, rows: nos.map((no) => ({ kind: "order", key: key(no), at: s.work?.find((e) => e.list === list && e.key === key(no))?.at ?? "" })), set, today: true } });
    assert.equal(r.status, 200, r.body.say);
  };
  const month = async (now, m, who = "ua") => (await ask(now, who, null, `?business=${encodeURIComponent(`month=${m}`)}`)).body.html;
  const read = async (now, m) => readMonth({ store, db, clientId: A, inputs: await store.inputs(A), month: m, now: new Date(now) });
  return { store, db, ask, pass, send, work, month, read };
}
const nos = (rows) => rows.map((r) => r.title.split(" ").at(-1)).sort();
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");

/** November, file by file. What is true of it is written beside each step. */
async function november() {
  const r = rig();
  await r.send("2026-11-01T14:00:00Z", "owed-1.csv", owed());                         // late: 101 to 107. Big and open: 101, 104, 105, 106
  await r.work("2026-11-02T15:00:00Z", "ua", "Late invoices", ["101", "102", "103"], { who: "p-office" });
  await r.work("2026-11-02T15:10:00Z", "office", "Late invoices", ["102"], { state: "done" });
  await r.work("2026-11-02T15:20:00Z", "office", "Late invoices", ["104"], { state: "waiting" });   // took it by marking it
  await r.send("2026-11-09T15:00:00Z", "owed-2.csv", owed({ 101: "2026-11-05", 106: "2026-11-06" }, { 105: "500.00" }));   // 105 is paid in part
  await r.work("2026-11-10T15:00:00Z", "ua", "Late invoices", ["103"], { state: "done" });
  // a sale on the 18th, and the plate credited in full on 107: 108 is late now
  await r.send("2026-11-19T15:00:00Z", "sales-2.csv", ["Invoice No,Invoice Date,Customer,Product Code,Product,Qty,Unit Price,Line Amount,Due Date", "120,2026-11-18,Harlow Machine,SP-2,Steel plate,1,10.00,10.00,2027-02-18", "107,2026-09-18,Marsh Pumps,CR,Credit in full,1,-50.00,-50.00,2026-10-18"].join("\n"));
  // 103 and 108 are paid, and 106 was marked paid by mistake: it is open again
  await r.send("2026-11-25T15:00:00Z", "owed-3.csv", owed({ 101: "2026-11-05", 103: "2026-11-21", 108: "2026-11-24" }, { 105: "500.00", 107: "0" }));
  await r.pass("2026-11-30T20:00:00Z");
  return r;
}
const FIRST = "2026-12-01T16:00:00Z";

test("November's figures are the ones counted by hand", async () => {
  const r = await november(), m = await r.read(FIRST, "2026-11");
  // paid and still so at the month's end: 101 on both lists, 103, 108. 106 came back, 107 was credited, 105 is paid in part
  assert.deepEqual([nos(m.money.paid), m.money.paidUsd], [["101", "103", "108"], (71337 + 12345 + 30000) / 100]);
  assert.deepEqual([nos(m.money.back), m.money.backUsd, m.money.back[0].state], [["106"], 640, "open"]);
  assert.deepEqual(nos(m.money.credited), ["107"]);
  assert.deepEqual(m.money.lists, ["Big and open", "Late invoices"]);
  // still open: 102, 104 less its credit, 105 at its full amount, and 106. The credit on its own reads as settled in what the customers owe, so it is on no list
  assert.deepEqual([nos(m.owing.rows), m.owing.n, m.owing.credits, m.owing.twice], [["102", "104", "105", "106"], 4, 0, true]);
  assert.equal(m.owing.usd, (41011 + 90000 + 150000 + 64000) / 100);
  const [big, late] = m.lists;
  assert.deepEqual([nos(late.began), nos(late.came), nos(late.left), nos(late.still)], [["101", "102", "103", "104", "105", "106", "107"], ["108"], ["101", "103", "107", "108"], ["102", "104", "105", "106"]]);
  assert.equal(late.began.length + late.came.length - late.left.length, late.still.length);
  assert.deepEqual([nos(big.began), nos(big.left), nos(big.still), big.usd], [["101", "104", "105", "106"], ["101"], ["104", "105", "106"], (90000 + 150000 + 64000) / 100]);
  // worked: 101 to 104 were somebody's; 102 and 103 were marked done; 101 and 103 closed, 103 in both counts
  assert.deepEqual([nos(m.work.given), nos(m.work.done), nos(m.work.closed), m.work.both], [["101", "102", "103", "104"], ["102", "103"], ["101", "103"], 1]);
  assert.deepEqual(m.work.people.map((p) => [p.name, p.had.length, p.done.length]), [["office person", 4, 1], ["The owner", 0, 1]]);
  assert.deepEqual(m.files.map((f) => [f.day, f.kind, f.name, f.lines]), [["2026-11-01", "What customers owe", "owed-1.csv", 9], ["2026-11-09", "What customers owe", "owed-2.csv", 9], ["2026-11-19", "Invoices", "sales-2.csv", 2], ["2026-11-25", "What customers owe", "owed-3.csv", 9]]);
  assert.equal(m.to, "2026-11-18");
});

test("a month that is over says the same for good, and the next one starts where it ended", async () => {
  const r = await november(), before = await r.month(FIRST, "2026-11");
  // paid in November, by a file that came in December, before any pass that day: December's, and nobody's twice
  await r.send("2026-12-02T15:00:00Z", "owed-4.csv", owed({ 101: "2026-11-05", 102: "2026-11-28", 103: "2026-11-21", 108: "2026-11-24" }, { 105: "500.00", 107: "0" }));
  assert.equal(await r.month("2026-12-03T15:00:00Z", "2026-11"), before);
  const dec = await r.read("2026-12-03T15:00:00Z", "2026-12");
  assert.deepEqual([nos(dec.money.paid), dec.money.paidUsd], [["102"], 410.11]);
  assert.deepEqual([nos(dec.lists[1].began), nos(dec.lists[1].left)], [["102", "104", "105", "106"], ["102"]]);
  assert.equal(dec.lists[1].since, null);
  assert.deepEqual([dec.over, dec.earlier, dec.later], [false, "2026-11", null]);
  // one paid last month and open again in this one is said in this one
  await r.send("2026-12-05T15:00:00Z", "owed-5.csv", owed({ 101: "2026-11-05", 102: "2026-11-28", 108: "2026-11-24" }, { 105: "500.00", 107: "0" }));
  const again = await r.read("2026-12-06T15:00:00Z", "2026-12");
  assert.deepEqual([nos(again.money.back), again.money.backUsd, nos(again.money.paid)], [["103"], 123.45, ["102"]]);
  // and paid, open, then paid again is one invoice paid
  await r.send("2026-12-08T15:00:00Z", "owed-6.csv", owed({ 101: "2026-11-05", 102: "2026-11-28", 103: "2026-12-07", 108: "2026-11-24" }, { 105: "500.00", 107: "0" }));
  assert.deepEqual(nos((await r.read("2026-12-09T15:00:00Z", "2026-12")).money.paid), ["102", "103"]);
});

test("a credit on its own is taken off what is owed, and is never an invoice paid", async () => {
  // on a list of everything open: a credit still open is never late (lib/ontology.js), so Late invoices leaves it out
  const OPEN = { ...BIG, name: "All open", asked: "What is open?", tool: { ...BIG.tool, name: "All open", where: [{ property: "open", op: "=", value: true }] } };
  const r = rig({}, { own: [OPEN], rows: [...ROWS, { ...line(90, "Harlow Machine", "2026-08-01", "2026-08-31", 700), paid: "2026-08-30" }] });
  await r.pass("2026-11-02T14:00:00Z");
  let m = await r.read(FIRST, "2026-11");
  assert.deepEqual([m.owing.n, m.owing.credits, m.owing.usd], [9, 1, (71337 + 41011 + 12345 + 90000 + 150000 + 64000 + 5000 + 30000 + 1000 - 4000) / 100]);
  assert.match(words(monthScreen(m)), /Invoices still open on these lists: 9 , \$4,607 , after 1 credit/);
  await r.store.putInput(A, "invoices", { name: "sales.csv", rows: ROWS.map((x) => (["CM9", "101"].includes(x.invoice) ? { ...x, paid: "2026-11-03" } : x)), at: "2026-11-04T00:00:00Z" });
  await r.pass("2026-11-04T14:00:00Z");
  m = await r.read(FIRST, "2026-11");
  assert.deepEqual([nos(m.money.paid), m.money.paidUsd, nos(m.money.credited)], [["101"], 713.37, []]);
});

test("a pass that finds nothing new writes nothing", async () => {
  const r = await november(), kept = () => r.store.logs.filter((l) => l.what === "month_rows").length, was = kept();
  await r.pass("2026-11-30T21:00:00Z"); await r.pass("2026-11-30T22:00:00Z");
  assert.equal(kept(), was);
  // the new month's first line carries where the last one ended, once
  await r.pass("2026-12-01T12:00:00Z"); await r.pass("2026-12-01T13:00:00Z");
  assert.equal(kept(), was + 1);
});

test("the month begins and ends on the business's own days", async () => {
  const r = rig({}, { own: [LATE] });
  await r.send("2026-11-01T04:30:00Z", "owed-1.csv", owed());   // 11:30 at night on 31 October in Chicago
  assert.equal(r.store.logs.find((l) => l.what === "month_rows").detail.month, "2026-10");
  await r.pass("2026-11-01T06:00:00Z");
  assert.deepEqual((await r.read(FIRST, "2026-10")).files.map((f) => f.day), ["2026-10-31"]);
  assert.deepEqual((await r.read(FIRST, "2026-11")).files, []);
});

test("a list renamed keeps its count, one changed begins again, and one taken out is not counted as settled", async () => {
  const r = rig();
  await r.send("2026-11-02T14:00:00Z", "owed-1.csv", owed());
  const own = (rows, at) => r.store.putInput(A, "own", { name: "Your own", rows, at });
  await own([{ ...LATE, name: "Chase these" }, BIG], "2026-11-03T00:00:00Z"); await r.pass("2026-11-03T01:00:00Z");
  let m = await r.read(FIRST, "2026-11");
  assert.deepEqual(m.lists.map((l) => [l.name, l.began.length, l.came.length, l.left.length]), [["Big and open", 4, 0, 0], ["Chase these", 7, 0, 0]]);
  await own([{ ...LATE, name: "Chase these", inputs: { late_by: 12 } }], "2026-11-04T00:00:00Z"); await r.pass("2026-11-04T01:00:00Z");
  m = await r.read(FIRST, "2026-11");
  assert.deepEqual(m.lists.map((l) => [l.name, l.changed, l.left.length]), [["Chase these", true, 0]]);
  assert.deepEqual([m.money.paid, m.money.back], [[], []]);
  assert.match(words(monthScreen(m)), /counted again from when it was changed/);
});

test("files that never say what was paid leave the money out, and the page says which file would bring it", async () => {
  const all = { ...BIG, name: "Every order", tool: { ...BIG.tool, name: "Every order", where: [] } };
  const r = rig({}, { own: [all], rows: ROWS.map(({ due: _d, ...x }) => x) });
  await r.pass("2026-11-02T14:00:00Z");
  const html = words(await r.month(FIRST, "2026-11"));
  assert.match(html, /Your files don't say which invoices were paid.*Send an invoice export with a paid date column/);
  assert.doesNotMatch(html, /since been paid/);
});

test("nothing is said of days before the record began, and an empty month says so", async () => {
  const r = rig();
  await r.pass("2026-11-20T14:00:00Z");
  const m = await r.read(FIRST, "2026-11");
  assert.equal(m.lists[0].since, "2026-11-20");
  assert.match(words(monthScreen(m)), /Counted from Nov 20, the first day Hubris followed these lists row by row/);
  // eleven days is too short to say a list was never opened
  assert.equal(m.unopened, null);
  assert.equal((await r.read(FIRST, "2024-01")).month, "2026-11");
  assert.match(words(monthScreen(monthFrom({ month: "2026-09", lines: [], inputs: await r.store.inputs(A), now: FIRST }))), /Nothing was recorded in September 2026/);
});

test("a list nobody opened is named, with a tap to take it out, and one somebody opened or worked is not", async () => {
  const third = { ...BIG, name: "Never looked at", made_at: "2026-10-07T09:00:00.000Z" }, fresh = { ...BIG, name: "New on the 25th", made_at: "2026-11-25T09:00:00.000Z" };
  const r = rig({}, { own: [LATE, BIG, third] });
  await r.ask("2026-10-20T15:00:00Z", "ua");
  await r.send("2026-11-01T14:00:00Z", "owed-1.csv", owed());
  await r.work("2026-11-02T15:00:00Z", "ua", "Late invoices", ["101"], { who: "p-office" });
  await r.ask("2026-11-12T15:00:00Z", "manager", null, `?business=${encodeURIComponent("tool=Big and open")}`);
  await r.store.putInput(A, "own", { name: "Your own", rows: [LATE, BIG, third, fresh], at: "2026-11-25T09:00:00Z" }); await r.pass("2026-11-25T10:00:00Z");
  const m = await r.read(FIRST, "2026-11");
  assert.deepEqual([m.unopened.of, m.unopened.lists.map((l) => l.name)], [3, ["Never looked at"]]);
  assert.deepEqual(m.built.map((b) => [b.day, b.by, b.name]), [["2026-11-25", "Your own AI app", "New on the 25th"]]);
  const html = await r.month(FIRST, "2026-11");
  assert.match(html, /data-own-drop="Never looked at"/);
  await r.ask("2026-12-01T17:00:00Z", "ua", { own: { do: "drop", name: "Never looked at" } });
  const after = await r.month("2026-12-01T17:01:00Z", "2026-11");
  assert.doesNotMatch(after, /data-own-drop/);
  assert.match(words(after), /Never looked at .* Taken out since\./);
  // where nobody knows who opened what, nothing is said of it
  r.db.fail["access_log.select"] = "down";
  assert.equal((await r.read(FIRST, "2026-11")).unopened, null);
});

test("what was built is said with whose hand did it", async () => {
  const r = await november();
  await r.ask("2026-11-26T15:00:00Z", "manager", { own: { do: "drop", name: "Big and open" } });
  await r.pass("2026-11-26T16:00:00Z");
  const m = await r.read(FIRST, "2026-11");
  assert.deepEqual(m.built.map((b) => [b.day, b.by, b.words, b.name]), [["2026-11-26", "manager person", "took out the list", "Big and open"]]);
  // what was paid while it was on that list is still counted
  assert.deepEqual(nos(m.money.paid), ["101", "103", "108"]);
});

test("the page is the owner's and a full manager's; anyone else is told it is hidden, and shown no figure", async () => {
  const r = await november();
  assert.equal(await r.month(FIRST, "2026-11", "manager"), await r.month(FIRST, "2026-11"));
  for (const who of ["office", "warehouse"]) {
    const html = await r.month(FIRST, "2026-11", who);
    assert.match(html, /hidden for your role/);
    assert.doesNotMatch(html, /\$\d|Harlow|November/);
  }
  assert.ok(r.db.store.access_log.some((l) => l.role === "manager" && l.what === "month"));
  assert.ok(!r.db.store.access_log.some((l) => l.role === "office" && l.what === "month"));
  for (const odd of ["last", "2026-13", "<script>", "9999-99", "0000-00", "constructor"]) assert.match(await r.month(FIRST, odd), /What (November|December) 2026 came to/);
});

test("Today has the card in the first week of a new month, for whoever may open the page", async () => {
  const r = await november(), card = async (now, who = "ua") => (await r.ask(now, who)).body.view.month ?? null;
  assert.deepEqual(await card(FIRST), { month: "2026-11", href: "#business?month=2026-11", paid: { n: 3, usd: 1136.82 }, closed: 2, done: 2, owing: { n: 4, usd: 3450.11 } });
  assert.match(words(monthCardHtml(await card(FIRST, "manager"))), /What November came to 3 invoices that were on your lists have since been paid, \$1,137\. 2 rows marked done\. 2 rows closed by your files\. 4 invoices still open, \$3,450\./);
  assert.equal(await card(FIRST, "office"), null);
  assert.equal(await card("2026-12-08T16:00:00Z"), null);
  assert.equal(await card("2026-11-28T16:00:00Z"), null);
  assert.equal(await monthCard({ store: rig().store, clientId: A, inputs: await r.store.inputs(A), now: FIRST }), null);
});

test("the page says what happened, how it was counted, and nothing it saved", async () => {
  const r = await november(), html = await r.month(FIRST, "2026-11"), said = words(html);
  assert.match(said, /Invoices that were on Big and open and Late invoices and have since been paid: 3 , \$1,137/);
  assert.match(said, /Files through November 18, 2026/);
  assert.match(said, /Marlow Fabrication/);
  assert.match(said, /One paid in part still counts as open/);
  assert.match(said, /Still open going into December/);
  assert.doesNotMatch(said, /sav(e|ed|ing)s? (you|time|money)|hours|recovered|Hubricon|thanks to|undefined|null|NaN|—|–/i);
  // names are the business's own words, and are never read as a page
  const hard = words(monthScreen({ ...(await r.read(FIRST, "2026-11")), files: [{ day: "2026-11-01", kind: "Invoices", name: "<img src=x>", lines: 1, by: "The owner" }] }, { business: "<b>X" }));
  assert.match(hard, /&lt;img src=x&gt;/);
});

test("a list too long to follow is counted and never written out row by row", () => {
  const rows = Array.from({ length: MAX_FOLLOWED + 1 }, (_, i) => line(1000 + i, `Shop ${i % 40}`, "2026-09-10", "2026-10-10", 1000)).concat({ ...line(1, "Shop 1", "2026-10-30", "2027-01-30", 100), paid: "2026-10-31" });
  const did = changesSince(emptyState(), { rows, files: {}, setup: {}, own: [LATE] });
  assert.deepEqual([did.lists[0].long, did.lists[0].on, did.orders], [MAX_FOLLOWED + 1, undefined, undefined]);
  assert.equal(replay([{ at: "2026-11-02T00:00:00Z", detail: { month: "2026-11", ...did } }]).lists.get("late invoices").long, MAX_FOLLOWED + 1);
});

test("rows given out together are each counted by what changed on them, not by what changed on the first", async () => {
  const r = rig();
  await r.send("2026-11-01T14:00:00Z", "owed-1.csv", owed());
  await r.work("2026-11-02T15:00:00Z", "ua", "Late invoices", ["101"], { state: "done" });
  await r.work("2026-11-02T16:00:00Z", "ua", "Late invoices", ["101", "102"], { state: "done", who: "p-office" });
  const m = await r.read(FIRST, "2026-11");
  assert.deepEqual([nos(m.work.given), nos(m.work.done)], [["101", "102"], ["101", "102"]]);
});

test("months count over a year's end, and a long log is read whole", async () => {
  assert.deepEqual([monthBy("2026-12", 1), monthBy("2026-01", -1), monthBy("2026-01", -13)], ["2027-01", "2025-12", "2024-12"]);
  const logs = Array.from({ length: 2300 }, (_, i) => ({ id: String(i).padStart(5, "0"), client_id: A, at: new Date(Date.parse("2026-11-01T00:00:00Z") + i * 1000).toISOString(), trigger: "owner", what: i % 2 ? "work_set" : "read", detail: { i } }));
  const store = supabaseStore(fakeDb({ hubris_log: [...logs, { ...logs[1], id: "x", client_id: "other" }] }));
  assert.equal((await store.logged(A, { whats: ["work_set", "read"], from: "2026-11-01T00:00:00.000Z", to: "2026-12-01T00:00:00.000Z" })).length, 2300);
  assert.deepEqual((await store.logged(A, { whats: ["work_set"], first: 1 })).map((l) => l.detail.i), [1]);
  assert.equal(seatOf({ role: "owner" }).full, true);
});

test("a row that stayed with another amount is said to have changed, never to have come on, and the month still holds its new amount", async () => {
  const r = rig();
  await r.send("2026-11-01T14:00:00Z", "owed-1.csv", owed());
  const { rows } = await r.store.inputs(A), at = async (xs) => ({ ...(await r.store.inputs(A)), rows: xs }), first = changesSince(emptyState(), await at(rows)), state = () => replay([{ at: "1", detail: first }]);
  const did = changesSince(state(), await at(rows.filter((x) => x.invoice !== "103").map((x) => (x.invoice === "105" ? { ...x, cents: 160000, unitCents: 160000, left: 160000 } : x))));
  const late = did.lists.find((l) => l.name === "Late invoices"), ids = (xs) => (xs ?? []).map((x) => (Array.isArray(x) ? x[0] : x).split("|").at(-1));
  assert.deepEqual([ids(late.on), ids(late.off), ids(late.changed)], [[], ["103"], ["105"]]);
  const held = replay([{ at: "1", detail: first }, { at: "2", detail: did }]).lists.get("late invoices"), old = replay([{ at: "1", detail: first }, { at: "2", detail: { ...did, lists: did.lists.map(({ changed, on, ...l }) => ({ ...l, on: [...on, ...(changed ?? [])] })) } }]).lists.get("late invoices");
  assert.equal([...held.rows].find(([id]) => id.endsWith("105"))[1].usd, 1600);
  assert.deepEqual([[...held.rows], [...held.ever]], [[...old.rows], [...old.ever]], "a line kept before the two were told apart reads the same");
});
