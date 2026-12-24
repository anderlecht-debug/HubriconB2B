// Work on a list (lib/work.js, lib/work_page.js; docs/build/WORK.md): who has each row, its state, due day and note, asked
// the way a person's browser asks it, through /api/owner, and closed by the files themselves. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROLES, mayAsk, seatOf } from "./access.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { checkKind } from "./ontology.js";
import { handleOwner } from "./owner_route.js";
import { MAX_LOG, MAX_NOTE, MAX_WORK, OWNER_ID, boardOf, release, settle, workAnswer, workToday } from "./work.js";
import { lineSaid, todayCard, workParts } from "./work_page.js";

const A = "11111111-1111-4111-8111-111111111111", NOW = new Date("2026-11-30T18:00:00Z"), TODAY = "2026-11-30", MADE = "2026-11-01T09:00:00.000Z";
const day = (n) => new Date(Date.UTC(2026, 10, 27 + n)).toISOString().slice(0, 10);
/** Six invoices: 101 to 104 are past due, 105 is not due, 106 is paid. */
const line = (no, who, when, cents, paid = null) => ({ line: +no, who, invoice: no, when, what: "Steel plate", code: "SP-2", qty: 1, unitCents: cents, cents, due: new Date(Date.parse(when) + 30 * 86400000).toISOString().slice(0, 10), paid });
const ROWS = [line("101", "Harlow Machine", day(-80), 71337), line("102", "Harlow Machine", day(-70), 41011), line("103", "Zeller Tool", day(-60), 12345), line("104", "Zeller Tool", day(-50), 99999), line("105", "Zeller Tool", day(0), 5000), line("106", "Harlow Machine", day(-90), 7000, day(-60))];
const pay = (no) => ROWS.map((r) => (r.invoice === no ? { ...r, paid: day(-1) } : r));
const LATE = { id: "o1", name: "Late invoices", asked: "Who owes me?", recipe: "late_invoices", inputs: {}, every: "day", made_at: MADE };
const COST = { id: "o2", name: "What we pay", asked: "What do steel plates cost us?", every: "day", made_at: "2026-11-02T09:00:00.000Z", tool: { of: "supplier_bill", name: "What we pay", where: [], filters: [], blocks: [{ id: "rows", block: "table", show: ["amount_usd"], sort: [{ by: "amount_usd", dir: "desc" }], limit: 20 }] } };
const SETUP = { business: "Marlow Fabrication", steps: { opened_at: "2026-10-01T00:00:00Z" } };
const BILLS = [{ line: 2, supplier: "Corvid Steel", bill: "B1", when: day(-20), what: "Steel plate", code: "SP-2", qty: 5, unitCents: 43219, cents: 216095 }];
const world = (more = {}) => ({ rows: ROWS, bills: BILLS, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: SETUP, own: [LATE, COST], ...more });

const SEAT = Object.fromEntries(["owner", "manager", "sales", "office", "warehouse"].map((role) => [role, seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices })]));
const PEOPLE = ["office", "sales", "warehouse"].map((role) => ({ id: `p-${role}`, name: `${role} person`, role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }));
const ME = { id: OWNER_ID, name: "Ada" };
const as = (role) => ({ me: role === "owner" ? ME : { id: `p-${role}`, name: `${role} person` }, seat: SEAT[role], today: TODAY, people: ["owner", "manager"].includes(role) ? PEOPLE : null });
let tick = 0;
const stamp = () => new Date(Date.parse("2026-11-30T18:00:00Z") + ++tick * 1000).toISOString();
/** An invoice's key on the map: who it is to, and its number. */
const K = (no) => `${["103", "104", "105"].includes(no) ? "zeller tool" : "harlow machine"}|${no}`;
const row = (inputs, no, role = "owner") => boardOf(inputs, "Late invoices", as(role)).row("order", K(no));
/** One change by one person, on the business as it stands: the business after, or the refusal. */
function change(inputs, role, nos, set, more = {}) {
  const r = workAnswer(inputs, { list: "Late invoices", rows: nos.map((no) => ({ kind: "order", key: K(no), at: row(inputs, no)?.at ?? "" })), set, ...more }, { at: stamp(), ...as(role) });
  return r.say ? r : { ...r, inputs: { ...inputs, setup: r.setup } };
}

test("a row's work is given, marked and noted, and its history says who did what", () => {
  assert.deepEqual(["101", "102", "103", "104", "105", "106"].filter((no) => row(world(), no)), ["101", "102", "103", "104"]);
  let r = change(world(), "owner", ["101", "102"], { who: "p-office", due: "2026-12-05" });
  assert.equal(r.said, "2 rows: given to office person.");
  assert.deepEqual(r.log, { what: "work_set", detail: { list: "Late invoices", rows: [{ kind: "order", key: K("101") }, { kind: "order", key: K("102") }], who: "p-office", state: undefined, due: "2026-12-05", noted: false } });
  r = change(r.inputs, "office", ["101"], { state: "waiting", note: "Promised for Friday" });
  assert.equal(r.said, "Harlow Machine · 101: kept. Marked waiting.");
  assert.ok(!JSON.stringify(r.log).includes("Promised"), "the log never carries a note's words");
  const seen = row(r.inputs, "101");
  assert.deepEqual([seen.name, seen.state, seen.due, seen.note], ["office person", "waiting", "2026-12-05", "Promised for Friday"]);
  assert.deepEqual(seen.log.map(lineSaid), ["office person marked it waiting and wrote “Promised for Friday”.", "You gave it to office person and set it due Dec 5."]);
  assert.equal(change(r.inputs, "office", ["101"], { state: "waiting" }).say, "Nothing changed: it already says that.");
  for (let i = 0; i < MAX_LOG + 5; i++) r = change(r.inputs, "office", ["101"], { state: i % 2 ? "waiting" : "todo" });
  assert.equal(r.inputs.setup.work.find((e) => e.key === K("101")).log.length, MAX_LOG);
});

test("what is still open is counted and added up from the list's own dollars, on today's files", () => {
  const all = (71337 + 41011 + 12345 + 99999) / 100;
  let b = boardOf(world(), "late INVOICES", as("owner"));
  assert.deepEqual([b.open, b.done, b.column, b.usd], [4, 0, "left_usd", all]);
  const r = change(change(world(), "owner", ["101", "103"], { who: "p-office" }).inputs, "office", ["103"], { state: "done" });
  b = boardOf(r.inputs, "Late invoices", as("owner"));
  assert.deepEqual([b.open, b.done, b.usd], [3, 1, Math.round(all * 100 - 12345) / 100]);
  assert.deepEqual(b.by.map((p) => [p.name, p.n]), [["office person", 1], [null, 2]]);
  assert.match(workParts(b).top(), /<b>3<\/b> still open, left to pay <b>\$2,123<\/b>, 1 marked done\./);
  // paid since: neither counted nor added
  b = boardOf({ ...r.inputs, rows: pay("104") }, "Late invoices", as("owner"));
  assert.deepEqual([b.open, b.usd], [2, (71337 + 41011) / 100]);
});

test("a price or a cost of one thing is never added up as what is open", () => {
  const list = (show, sort) => ({ ...COST, name: "Items", tool: { of: "item", name: "Items", where: [], filters: [], blocks: [{ id: "rows", block: "table", show, sort: [{ by: sort, dir: "desc" }], limit: 20 }] } });
  const b = boardOf(world({ own: [list(["last_cost_usd"], "last_cost_usd")] }), "Items", as("owner"));
  assert.ok(b.open > 0);
  assert.equal(b.usd, undefined);
});

test("a thing that leaves the list closes by itself, and opens again with its history when it is back", () => {
  let inputs = change(change(world(), "owner", ["101"], { who: "p-office", due: "2026-12-05" }).inputs, "office", ["101"], { state: "waiting", note: "Promised for Friday" }).inputs;
  const paid = { ...inputs, rows: pay("101") }, s = settle(paid, { at: "2026-12-01T15:00:00.000Z" });
  assert.deepEqual([s.closed.map((e) => e.key), s.reopened, s.moved], [[K("101")], [], true]);
  assert.equal(row(paid, "101"), null);
  const after = boardOf(paid, "Late invoices", { ...as("owner"), today: "2026-12-01" });
  assert.deepEqual(after.closed.map((c) => [c.title, c.name, c.off.to]), [["Harlow Machine · 101", "office person", day(0)]]);
  assert.match(workParts(after).after, /Harlow Machine · 101<\/a>, .*no longer on this list, on files to Nov 27\. office person had it/);
  const mine = workToday(paid, as("office"));
  assert.deepEqual([mine.mine.total, mine.closed.map((c) => c.title)], [0, ["Harlow Machine · 101"]]);
  assert.match(todayCard(mine), /Nothing is left that was yours\..*closed by itself on/s);
  // settled once, and once only
  inputs = { ...paid, setup: { ...paid.setup, work: s.work } };
  assert.equal(settle(inputs, { at: "2026-12-01T16:00:00.000Z" }).moved, false);
  // the payment was a mistake: it is back, with whoever had it, to do, and all that happened to it
  const back = settle({ ...inputs, rows: ROWS }, { at: "2026-12-02T15:00:00.000Z" });
  const e = back.work.find((x) => x.key === K("101"));
  assert.deepEqual([back.reopened.length, e.who, e.state, e.note, e.due, e.off, e.log.length], [1, "p-office", "todo", "Promised for Friday", "2026-12-05", undefined, 4]);
  assert.equal(settle({ ...inputs, rows: ROWS }, { at: "2026-12-09T15:00:00.000Z" }).work.find((x) => x.key === K("101")).due, undefined, "a day that has passed is not due again");
  assert.equal(lineSaid({ by: "files", did: e.log.at(-1).did }), "Opened again: back on the list, on files to Nov 27.");
});

test("work is not closed on a list that can't be worked out, was taken off, or is short of a file", () => {
  const inputs = change(world(), "owner", ["101"], { who: "p-office" }).inputs;
  for (const own of [[], [{ ...LATE, recipe: "no_such_recipe" }]]) assert.equal(settle({ ...inputs, own }).moved, false);
  assert.equal(settle({ ...inputs, rows: [] }).moved, false);
  assert.equal(workToday({ ...inputs, own: [] }, as("office")), null);
  // put back under its name, it has its work again
  assert.equal(row({ ...inputs, own: [{ ...LATE, made_at: "2026-11-29T09:00:00.000Z" }] }, "101").who, "p-office");
});

test("a list renamed keeps its work", () => {
  const inputs = change(world(), "owner", ["101"], { who: "p-office" }).inputs, own = [{ ...LATE, name: "Chase these" }, COST];
  assert.equal(boardOf({ ...inputs, own }, "Chase these", as("owner")).row("order", K("101")).who, "p-office");
  assert.equal(settle({ ...inputs, own }).work[0].list, "Chase these");
  // two lists kept in the same moment: which one it was can't be told, so neither takes it
  const twins = [{ ...LATE, name: "One" }, { ...COST, name: "Two", made_at: MADE }];
  assert.equal(settle({ ...inputs, own: twins }).work[0].list, "Late invoices");
});

test("a business's own kinds are worked on like any other", () => {
  const { id: kindId, spec } = checkKind({ name: "Press", plural: "Presses", means: "Each press on the floor.", properties: { press: { type: "text", means: "its name" }, state: { type: "text", means: "running or down", choices: ["running", "down"] } } }).kind;
  const setup = (state) => ({ ...SETUP, kinds: { [kindId]: spec }, entered: { [kindId]: [{ press: "P-1", state }, { press: "P-2", state: "down" }] } });
  const own = [{ id: "k1", name: "Down", asked: "Which presses are down?", every: "day", made_at: MADE, tool: { of: kindId, name: "Down", where: [{ property: "state", op: "=", value: "down" }], filters: [], blocks: [{ id: "rows", block: "table", show: ["state"], sort: [{ by: "press", dir: "asc" }], limit: 20 }] } }];
  const inputs = world({ setup: setup("down"), own }), b = boardOf(inputs, "Down", as("owner"));
  assert.deepEqual([b.open, b.usd], [2, undefined]);
  const r = workAnswer(inputs, { list: "Down", rows: [{ kind: kindId, key: "p-1", at: "" }], set: { who: "p-warehouse", note: "Belt ordered" } }, { at: stamp(), ...as("owner") });
  assert.equal(r.said, "P-1: given to warehouse person.");
  assert.equal(workToday({ ...inputs, setup: r.setup }, as("warehouse")).mine.rows[0].note, "Belt ordered");
  assert.equal(settle({ ...inputs, setup: { ...setup("running"), work: r.setup.work } }).closed.length, 1);
});

test("who may do what: the owner and a manager give, others take, and nobody moves another's", () => {
  const given = change(world(), "owner", ["101"], { who: "p-sales" }).inputs;
  assert.match(change(given, "office", ["101"], { state: "done" }).say, /^sales person has Harlow Machine · 101\./);
  assert.match(change(given, "office", ["102"], { who: "p-sales" }).say, /gives these out/);
  assert.equal(change(given, "manager", ["101"], { who: "p-office" }).said, "Harlow Machine · 101: given to office person.");
  const took = change(given, "office", ["102"], { state: "waiting" });
  assert.equal(took.said, "Harlow Machine · 102: yours now. Marked waiting.");
  assert.equal(row(took.inputs, "102").who, "p-office");
  assert.equal(change(took.inputs, "office", ["102"], { who: "" }).said, "Harlow Machine · 102: with nobody now.");
  assert.equal(change(given, "owner", ["102"], { who: "me" }).said, "Harlow Machine · 102: yours now.");
  assert.match(change(given, "owner", ["102"], { who: "p-gone" }).say, /any more/);
  // the parts a person may not use are not drawn for them
  const parts = workParts(boardOf(given, "Late invoices", as("office")));
  assert.doesNotMatch(parts.tick("order", K("101")), /checkbox/);
  assert.match(parts.tick("order", K("102")), /checkbox/);
  assert.doesNotMatch(parts.panel("order", K("101")), /<form/);
  assert.doesNotMatch(parts.around(""), /p-sales|warehouse person/);
});

test("work follows what a role may see: no list, no dollar and no figure in a note that is hidden from it", () => {
  const inputs = world(), pays = { list: "What we pay", rows: [{ kind: "supplier_bill", key: "line 2", at: "" }], set: { who: "p-office" } };
  assert.ok(boardOf(inputs, "What we pay", as("owner")).row("supplier_bill", "line 2"), "the owner opens it");
  assert.equal(boardOf(inputs, "What we pay", as("office")), null);
  assert.match(workAnswer(inputs, { ...pays, set: { state: "done" } }, { at: stamp(), ...as("office") }).say, /hidden for your role/);
  assert.equal(workAnswer(inputs, { ...pays, list: "No such list" }, { at: stamp(), ...as("office") }).say, workAnswer(inputs, pays, { at: stamp(), ...as("office") }).say, "a hidden list and a missing one read the same");
  // the warehouse sees no price: not on the list, nor on its Today
  const given = change(inputs, "owner", ["101"], { who: "p-warehouse" }).inputs, b = boardOf(given, "Late invoices", as("warehouse"));
  assert.equal(b.usd, undefined);
  assert.doesNotMatch(todayCard(workToday(given, as("warehouse"))) + workParts(b).top(), /\$/);
  // a note with a figure stays behind when the row moves to someone a figure is hidden from
  const noted = change(inputs, "owner", ["101"], { who: "me", note: "They owe $713.37" }).inputs, moved = change(noted, "owner", ["101"], { who: "p-warehouse" });
  assert.match(moved.said, /stayed behind/);
  assert.doesNotMatch(JSON.stringify(row(moved.inputs, "101", "warehouse")), /713/);
  assert.match(JSON.stringify(row(moved.inputs, "101")), /713/, "the owner's own history keeps it");
  // and a note is not read by someone who has nothing to do with the row
  assert.equal(row(noted, "101", "office").note, "");
});

test("a change on a row someone else changed first is not kept, and says so", () => {
  const inputs = world(), first = change(inputs, "owner", ["101"], { who: "p-office" }).inputs;
  const late = workAnswer(first, { list: "Late invoices", rows: [{ kind: "order", key: K("102"), at: "" }, { kind: "order", key: K("101"), at: "" }], set: { state: "done" } }, { at: stamp(), ...as("owner") });
  assert.equal(late.stale, true);
  assert.match(late.say, /^Harlow Machine · 101 was changed since/);
  const gone = workAnswer({ ...first, rows: pay("102") }, { list: "Late invoices", rows: [{ kind: "order", key: K("102"), at: "" }], set: { state: "done" } }, { at: stamp(), ...as("owner") });
  assert.match(gone.say, /left the list/);
  assert.equal(gone.stale, true);
});

test("a purchase order's work follows the order, not the line of the file it was on", () => {
  const po = (line, no, what) => ({ line, supplier: "Marsh Metals", po: no, what, code: null, qty: 4, ordered: day(-30), received: null });
  const own = [{ id: "p1", name: "Not here yet", asked: "Which orders have not come?", every: "day", made_at: MADE, tool: { of: "purchase_order", name: "Not here yet", where: [], filters: [], blocks: [{ id: "rows", block: "table", show: ["po"], sort: [{ by: "ordered", dir: "asc" }], limit: 20 }] } }];
  const inputs = world({ own, pos: [po(2, "PO-1", "Rod"), po(3, "PO-2", "Primer"), po(4, "PO-3", "Paint")], files: { invoices: "sales.csv", pos: "orders.csv" } });
  const r = workAnswer(inputs, { list: "Not here yet", rows: [{ kind: "purchase_order", key: "line 3", at: "" }], set: { who: "p-office", note: "Marsh said Tuesday" } }, { at: stamp(), ...as("owner") });
  assert.equal(r.say, undefined);
  const next = (pos) => ({ ...inputs, pos, setup: r.setup }), mine = (i) => workToday(i, as("office")).mine.rows.map((x) => [x.title, x.note]);
  // PO-1 came and is not in the next file: every order moves up a line
  assert.deepEqual(mine(next([po(2, "PO-2", "Primer"), po(3, "PO-3", "Paint")])), [["Marsh Metals · PO-2: Primer from Marsh Metals", "Marsh said Tuesday"]].map(([t, x]) => [t.replace("Marsh Metals · ", ""), x]));
  // PO-2 itself is gone: its work closes, and nobody's lands on what took its line
  const gone = next([po(2, "PO-1", "Rod"), po(3, "PO-3", "Paint")]), s = settle(gone);
  assert.equal(s.closed.length, 1);
  assert.equal(boardOf(gone, "Not here yet", as("owner")).row("purchase_order", "line 3").who, null);
  assert.match(workToday(gone, as("office")).closed[0].title, /^PO-2: Primer/);
  // and is found again when it is back, after the closing was kept
  assert.deepEqual(mine({ ...next([po(9, "PO-2", "Primer")]), setup: { ...SETUP, work: s.work } }), [["PO-2: Primer from Marsh Metals", "Marsh said Tuesday"]]);
  // no orders file at all says nothing about any order
  assert.equal(settle(next([])).closed.length, 0);
});

test("an invoice keeps its work when its customer's two names are joined", () => {
  const rows = [...ROWS, line("202", "Harlow Machne", day(-75), 2500)], inputs = world({ rows });
  const r = workAnswer(inputs, { list: "Late invoices", rows: [{ kind: "order", key: "harlow machne|202", at: "" }], set: { who: "p-office" } }, { at: stamp(), ...as("owner") });
  assert.equal(r.say, undefined);
  const joined = { ...inputs, setup: { ...r.setup, aliases: { customer: { "harlow machne": "Harlow Machine" } } } }, s = settle(joined);
  assert.deepEqual([s.closed.length, s.work[0].key], [0, "harlow machine|202"]);
  assert.equal(workToday(joined, as("office")).mine.total, 1);
});

test("a note with a figure is not read once that is taken away, and a person's work closed before they left comes back with nobody", () => {
  const r = change(world(), "owner", ["101"], { who: "p-office", note: "They owe $713.37" });
  assert.equal(row(r.inputs, "101", "office").note, "They owe $713.37");
  const now = { ...as("office"), seat: SEAT.warehouse };
  assert.equal(boardOf(r.inputs, "Late invoices", now).row("order", K("101")).note, "");
  assert.doesNotMatch(JSON.stringify(workToday(r.inputs, now)), /713/);
  const closed = settle({ ...r.inputs, rows: pay("101") }).work, left = release(closed, "p-office", { at: stamp(), name: "Ada" });
  assert.deepEqual([left[0].who, left[0].who_name], [null, "office person"]);
  const back = settle({ ...r.inputs, setup: { ...SETUP, work: left } }).work[0];
  assert.deepEqual([back.off, back.who, back.who_name], [undefined, null, null]);
});

test("why a row left is said truly: the files, the list itself, or what was entered by hand", () => {
  const given = change(world(), "owner", ["101"], { who: "p-office" }).inputs;
  const tighter = { ...given, own: [{ ...LATE, changed_at: "2026-11-30T19:00:00.000Z", recipe: undefined, tool: { of: "order", name: "Late invoices", where: [{ property: "account", op: "=", value: "Zeller Tool" }], filters: [], blocks: [{ id: "rows", block: "table", show: ["total_usd"], sort: [{ by: "total_usd", dir: "desc" }], limit: 20 }] } }] };
  const c = settle(tighter).closed[0];
  assert.equal(lineSaid(c.log.at(-1)), "Closed by itself: the list was changed, and this is no longer on it.");
  assert.equal(lineSaid({ by: "files", did: { closed: null } }), "Closed by itself: no longer on the list.");
  // a report by month has a table of everything under it, and is nobody's to finish
  const report = [{ ...COST, name: "By month", tool: { of: "order", name: "By month", where: [], filters: [], blocks: [{ id: "grid", block: "pivot", by: [{ property: "account" }], across: { property: "date", bucket: "month" }, measures: [{ op: "sum", property: "total_usd" }] }, { id: "rows", block: "table", show: ["total_usd"], sort: [{ by: "total_usd", dir: "desc" }], limit: 20 }] } }];
  assert.equal(boardOf(world({ own: report }), "By month", as("owner")), null);
});

test("Today says every line others wrote since, so a note is not lost behind a later tap", () => {
  let i = change(world(), "owner", ["101"], { who: "p-office" }).inputs;
  i = change(i, "office", ["101"], { note: "Paid by check, in the post" }).inputs;
  i = change(i, "office", ["101"], { state: "done" }).inputs;
  assert.match(todayCard(workToday(i, as("owner"))), /office person marked it done\. Before that: office person wrote “Paid by check, in the post”\./);
});

test("what is not a list, a state or a day is refused, and a row sent twice is one row", () => {
  const odd = { toString: 1, valueOf: 1 }, ask = (asked) => workAnswer(world(), { list: "Late invoices", rows: [{ kind: "order", key: K("101"), at: "" }], set: {}, ...asked }, { at: stamp(), ...as("owner") });
  assert.match(ask({ list: odd }).say, /hidden for your role/);
  for (const state of [odd, ["done"], null, "__proto__"]) assert.match(ask({ set: { state } }).say, /to do, waiting or done/);
  assert.match(ask({ set: { due: "2027-02-31" } }).say, /Give the day/);
  const twice = change(change(world(), "owner", ["101"], { who: "me" }).inputs, "owner", ["101", "101"], { state: "waiting" });
  assert.equal(twice.said, "Harlow Machine · 101: kept. Marked waiting.");
});

test("what can't be kept is refused in words", () => {
  const no = (set, rows = ["101"]) => change(world(), "owner", rows, set).say;
  assert.match(no({ state: "constructor" }), /to do, waiting or done/);
  assert.match(no({ due: "soon" }), /Give the day/);
  assert.match(no({ due: "2026-11-01" }), /has passed/);
  assert.match(no({ note: "x".repeat(MAX_NOTE + 1) }), /under 300/);
  assert.match(no({ state: "done" }, []), /Tick/);
  // what closed longest ago makes room; what is open never does
  const full = Array.from({ length: MAX_WORK }, (_, i) => ({ list: "Taken off", kind: "order", key: `x${i}`, title: "x", who: null, state: "todo", note: "", at: MADE, log: [], ...(i === 7 ? { off: { at: MADE, to: day(0) } } : {}) }));
  const made = change(world({ setup: { ...SETUP, work: full } }), "owner", ["101"], { who: "p-office" });
  assert.equal(made.setup.work.length, MAX_WORK);
  assert.ok(!made.setup.work.some((e) => e.key === "x7"));
  assert.match(change(world({ setup: { ...SETUP, work: full.map(({ off, ...e }) => e) } }), "owner", ["101"], { who: "p-office" }).say, /1,000/);
});

test("someone who leaves leaves their work with nobody", () => {
  const inputs = change(world(), "owner", ["101"], { who: "p-office" }).inputs, work = release(inputs.setup.work, "p-office", { at: stamp(), name: "Ada" });
  assert.equal(work[0].who, null);
  assert.equal(lineSaid({ by: "Ada", did: work[0].log.at(-1).did }), "office person left your people, so nobody has it.");
  assert.equal(release(work, "p-office", { at: stamp() }), null);
});

test("Today: late first, then by day, waiting last; the owner reads who has what and what changed", () => {
  let i = change(world(), "owner", ["101", "102", "103"], { who: "p-office" }).inputs;
  i = change(i, "office", ["101"], { state: "waiting", note: "Friday" }).inputs;
  i = change(i, "office", ["103"], { due: "2026-12-01" }).inputs;
  const t = workToday(i, { ...as("office"), today: "2026-12-04" });
  assert.deepEqual(t.mine.rows.map((r) => [r.key, r.late, r.usd]), [[K("103"), true, 123.45], [K("102"), false, 410.11], [K("101"), false, 713.37]]);
  assert.equal(t.lists.length, 0);
  const o = workToday(i, as("owner"));
  assert.equal(o.mine.total, 0);
  assert.match(todayCard(o), /Your lists, and who is on them\..*office person: 3 \(1 waiting\) · With nobody: 1.*office person marked it waiting and wrote “Friday”/s);
  assert.equal(workToday(world(), as("owner")), null);
  assert.equal(todayCard(null), "");
});

test("words a person typed are drawn as words", () => {
  const i = change(world(), "owner", ["101"], { who: "me", note: '<img src=x onerror="1">' }).inputs, p = workParts(boardOf(i, "Late invoices", as("owner")));
  assert.doesNotMatch(p.cell("order", K("101"), "#x") + p.panel("order", K("101")) + todayCard(workToday(i, as("owner"))), /<img/);
});

// ── through the route ──
function rig() {
  const store = memoryStore({ clients: { [A]: { setup: SETUP, own: { name: "Your own", rows: [LATE, COST], at: MADE }, invoices: { name: "sales.csv", rows: ROWS, at: "2026-11-28T08:00:00Z" }, bills: { name: "bills.csv", rows: BILLS, at: "2026-11-28T08:00:00Z" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow Fabrication", contact_name: "Ada Marlow" }], client_users: [{ user_id: "ua", client_id: A }],
    business_people: PEOPLE.map((p) => ({ ...p, client_id: A, user_id: p.role, email: `${p.role}@marlow.example`, removed_at: null })) },
  { users: [{ id: "ua", email: "ada@marlow.example" }], sessions: Object.fromEntries(["ua", ...PEOPLE.map((p) => p.role)].map((id) => [`tok-${id}`, { id, email: id === "ua" ? "ada@marlow.example" : `${id}@marlow.example` }])) });
  let clock = NOW.getTime();
  const ask = async (who, body = null, query = "") => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => new Date(clock += 1000) });
    return { status: r.status, body: await r.json() };
  };
  const at = async (no) => (await store.inputs(A)).setup.work?.find((e) => e.key === K(no))?.at ?? "";
  const set = async (who, nos, change, more = {}) => ask(who, { work: { list: "Late invoices", rows: await Promise.all(nos.map(async (no) => ({ kind: "order", key: K(no), at: await at(no) }))), set: change, at: "#business?tool=Late+invoices", ...more } });
  return { store, db, ask, set };
}

test("the owner gives three late invoices to the office; the office marks one waiting; a file with one paid closes it without a tap", async () => {
  const { store, ask, set } = rig();
  const gave = await set("ua", ["101", "102", "103"], { who: "p-office", due: "2026-12-05" });
  assert.equal(gave.status, 200);
  assert.match(gave.body.html, /office person<\/a> <span class="ws-state wo-todo">To do<\/span>/);
  let day = (await ask("office")).body.view;
  assert.equal(day.today.work.mine.total, 3);
  const marked = await set("office", ["101"], { state: "waiting", note: "Promised for Friday" }, { today: true });
  assert.equal(marked.status, 200);
  assert.equal(marked.body.view.today.work.mine.rows.at(-1).note, "Promised for Friday");
  assert.match(JSON.stringify((await ask("ua")).body.view.work.news), /Promised for Friday/);
  await store.putInput(A, "invoices", { name: "sales.csv", rows: pay("101"), at: "2026-12-01T08:00:00Z" });
  await handleArrival({ store, clientId: A, kind: "file", now: new Date("2026-12-01T08:00:05Z") });
  const kept = (await store.inputs(A)).setup.work.find((e) => e.key === K("101"));
  assert.deepEqual([kept.off.to, kept.log.at(-1).by], [ROWS.reduce((m, r) => (r.when > m ? r.when : m), ""), "files"]);
  day = (await ask("office")).body.view;
  assert.deepEqual([day.today.work.mine.total, day.today.work.closed.map((c) => c.title)], [2, ["Harlow Machine · 101"]]);
  // back again: the invoice is open once more, with the office, and says so
  await store.putInput(A, "invoices", { name: "sales.csv", rows: ROWS, at: "2026-12-01T09:00:00Z" });
  await handleArrival({ store, clientId: A, kind: "file", now: new Date("2026-12-01T09:00:05Z") });
  assert.equal((await ask("office")).body.view.today.work.mine.total, 3);
});

test("the route refuses a role's reach, answers a conflict with the screen as it stands, and frees the work of someone removed", async () => {
  const { store, db, ask, set } = rig();
  assert.ok(["sales", "office", "warehouse"].every((r) => mayAsk(SEAT[r], "POST", "https://x/api/owner", { work: {} })));
  await set("ua", ["101"], { who: "p-sales" });
  const no = await set("office", ["101"], { state: "done" });
  assert.equal(no.status, 422);
  const old = await ask("ua", { work: { list: "Late invoices", rows: [{ kind: "order", key: K("101"), at: "" }], set: { state: "done" }, at: "#business?tool=Late+invoices" } });
  assert.equal(old.status, 409);
  assert.match(old.body.html, /sales person/);
  const off = await ask("ua", { people: { do: "remove", id: "p-sales" } });
  assert.equal(off.status, 200, JSON.stringify(off.body));
  assert.ok(db.store.business_people.find((p) => p.id === "p-sales").removed_at);
  assert.equal((await store.inputs(A)).setup.work[0].who, null);
});
