// Sales with no invoice numbers are taken all at once, on one press, or not added (lib/whole_set.js, docs/build/ONTOLOGY.md, "A file
// with no numbers"). Invented companies, the signed-in product, no model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "../../lib/ontology.js";
import { sinceLast } from "../../lib/since_last.js";
import { mixedFiles, setOf } from "../../lib/whole_set.js";
import { appOf } from "./serve.mjs";

const AT = "http://127.0.0.1:9", TODAY = "2026-06-15";
const HEAD = "Customer,Invoice Date,Paid Date,Product,Qty,Unit Price,Amount", NUMBERS = `Invoice No,${HEAD}`;
const line = (who, day, what, qty, paid = "") => `${who},2026-${day},${paid && `2026-${paid}`},${what},${qty},10,${qty * 10}`;
const csv = (rows, head = HEAD) => [head, ...rows].join("\n"), numbered = (rows, from = 100) => csv(rows.map((r, i) => `${from + i},${r}`), NUMBERS);
async function company() {
  const app = await appOf({ fresh: true, today: TODAY }), cookie = (await app.fetch(new Request(`${AT}/`))).headers.get("set-cookie").split(";")[0];
  const call = async (method, q, body) => { const r = await app.fetch(new Request(`${AT}/api/owner${q}`, { method, headers: { cookie, origin: AT, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
  const inputs = () => app.store.inputs(app.id), file = (name, text, picks) => call("POST", "", { file: { name, text, ...(picks ? { picks } : {}) } });
  return { app, inputs, file, since: async () => { const i = await inputs(), ont = ontologyOf(i); return sinceLast({ inputs: i, setup: i.setup, ont, now: new Date(`${TODAY}T12:00:00Z`) }); }, post: (body) => call("POST", "", body), waiting: async () => (await call("GET", "")).data.view.waiting ?? null, view: async () => (await call("GET", "")).data.view, page: async (q) => (await call("GET", `?business=${encodeURIComponent(q)}`)).data.html,
    use: async (name, text) => { const q = await file(name, text); return file(name, text, { ...q.data.pick.picks, set: q.data.pick.set.yes }); },
    lines: async () => (await inputs()).rows.map((r) => `${r.who} ${r.when.slice(5)} ${r.what} ${r.cents / 100}${r.paid ? " paid" : ""}${r.invoice ? ` #${r.invoice}` : ""}`),
    owes: async () => ontologyOf(await inputs()).things("customer").reduce((t, c) => t + (c.open_usd ?? 0), 0) };
}
const OLD = [line("Ash Mill", "02-02", "Bolt", 10), line("Bay Cab", "02-05", "Nut", 7), line("Cole Fab", "02-11", "Pin", 5), line("Dell Works", "02-20", "Nut", 9), line("Ash Mill", "02-27", "Nut", 3)], FEB = csv(OLD);
// as they stand now: Bay Cab's moved to the 9th at another figure, Cole Fab's is gone, Dell Works has a new one, and March began
const NEW = [line("Ash Mill", "02-02", "Bolt", 10), line("Bay Cab", "02-09", "Nut", 8), line("Dell Works", "02-20", "Nut", 9), line("Dell Works", "02-23", "Bolt", 2), line("Ash Mill", "02-27", "Nut", 3), line("Ash Mill", "03-02", "Pin", 6)], NOW = csv(NEW);
const NOW_LINES = ["Ash Mill 02-02 Bolt 100", "Bay Cab 02-09 Nut 80", "Dell Works 02-20 Nut 90", "Dell Works 02-23 Bolt 20", "Ash Mill 02-27 Nut 30", "Ash Mill 03-02 Pin 60"];
const WEEK = csv([line("Bay Cab", "03-04", "Bolt", 1), line("Dell Works", "03-06", "Nut", 8)]);

test("the whole set is asked about, with what goes in, what goes out and what is not in it, and one press puts it in place", async () => {
  const co = await company();
  assert.equal((await co.file("feb.csv", FEB)).status, 200, "the first file is added with no question");
  const had = await co.lines(), q = await co.file("all.csv", NOW);
  assert.equal(q.status, 422);
  assert.equal(q.data.say, "all.csv: This file has no invoice numbers, so Hubris can't match it to the sales you already sent. Use it in place of all of them?");
  assert.deepEqual(q.data.pick.set.lines, ["6 sales go in, and the 5 you have now go out.", "You have 2 that are not in the file as you have them: Bay Cab, $70.00 on Feb 5, 2026; Cole Fab, $50.00 on Feb 11, 2026.", "Taking the file out again brings everything back."]);
  assert.deepEqual(await co.lines(), had, "nothing changes before the press");
  assert.match((await co.waiting()).line, /waiting on one answer/);
  const r = await co.file("all.csv", NOW, { set: q.data.pick.set.yes });
  assert.equal(r.status, 200);
  assert.deepEqual(await co.lines(), NOW_LINES);
  assert.equal(await co.waiting(), null);
  assert.match(r.data.read.notes[0], /^It took the place of the sales you sent before: 6 sales now, where you had 5\./);
  const page = await co.page("moved=last");
  for (const x of [/Cole Fab/, /\$50\.00/, /\$70\.00/, /\$80\.00/]) assert.match(page, x);
  // Today never calls a sale put right a new order: only what is dated after everything held is new
  const since = await co.since();
  assert.deepEqual(since.rows.slice(0, 2).map((x) => x.say), ["Every sale you sent before was replaced: 5 out, 6 in", "1 new order, $60, on Mar 2"]);
  // one press to undo, and every line is as it was
  assert.equal((await co.post({ take_out: { kind: "invoices" } })).status, 200);
  assert.deepEqual(await co.lines(), had);
  // a yes is remembered of nothing: it is asked again
  assert.ok((await co.file("all.csv", NOW)).data.pick.set);
  assert.ok((await co.file("all.csv", NOW, { set: "yes" })).data.pick.set, "and a yes to another state of the sales is no yes to this one");
});

test("anything else with no numbers is not added, whether it is next to the days held or on them, and both ways and days are said", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const had = await co.lines(), week = await co.file("week.csv", WEEK), some = await co.file("some.csv", csv(OLD.slice(1, 3)));
  assert.deepEqual([week.status, week.data.pick, week.data.away], [422, undefined, { from: "2026-02-02", to: TODAY }]);
  assert.equal(week.data.say, "week.csv wasn't added, and nothing changed. It has no invoice numbers, so Hubris can't tell which of its sales you already have. Send every sale from Feb 2, 2026 to Jun 15, 2026 in one file. With the invoice number column in it, you can send only the new ones after that.");
  assert.deepEqual([some.status, some.data.away], [422, { from: "2026-02-02", to: TODAY }]);
  assert.deepEqual(await co.lines(), had);
  const w = await co.waiting();
  assert.deepEqual([w.line, w.help, w.press, w.out], ["some.csv and week.csv weren't added.", "They have no invoice numbers, so Hubris can't tell which of its sales you already have. Send every sale from Feb 2, 2026 to Jun 15, 2026 in one file. With the invoice number column in it, you can send only the new ones after that.", "Send that export", "Let it go"].map((x) => x.replace("of its sales", "of their sales")));
  assert.equal((await co.use("all.csv", csv([...NEW, ...WEEK.split("\n").slice(1)]))).status, 200);
  assert.equal(await co.waiting(), null, "every sale is in, so nothing waits");
  assert.equal((await co.lines()).length, 8);
});

test("the same file again changes nothing, and is not asked about", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const had = await co.lines(), r = await co.file("feb.csv", FEB);
  assert.equal(r.status, 200);
  assert.deepEqual(await co.lines(), had);
});

test("sales held with numbers and a file without: the number column, or the whole set", async () => {
  const co = await company();
  await co.file("feb.csv", numbered(OLD));
  const r = await co.file("week.csv", WEEK);
  assert.equal(r.data.say, "week.csv wasn't added, and nothing changed. It has no invoice numbers, so Hubris can't tell which of its sales you already have. Export it again with the invoice number column in it, or send every sale from Feb 2, 2026 to Jun 15, 2026 in one file.");
  assert.equal((await co.file("week.csv", numbered(WEEK.split("\n").slice(1), 105))).status, 200, "with the column it joins as any file with numbers does");
  assert.equal(await co.waiting(), null);
  assert.equal((await co.lines()).length, 7);
  await co.post({ take_out: { kind: "invoices" } });
  assert.equal((await co.use("all.csv", NOW)).status, 200);
  assert.deepEqual(await co.lines(), NOW_LINES, "no number of the old set is left on a line of the new one");
  await co.post({ take_out: { kind: "invoices" } });
  assert.deepEqual((await co.lines())[0], "Ash Mill 02-02 Bolt 100 #100");
});

test("sales held without numbers and a file with them: the whole set, or not added, and after it files join by their numbers", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const r = await co.file("week.csv", numbered(WEEK.split("\n").slice(1), 106));
  assert.equal(r.data.say, "week.csv wasn't added, and nothing changed. The sales you already sent have no invoice numbers, so Hubris can't tell which of these you have. Send every sale from Feb 2, 2026 to Jun 15, 2026 in one file, with the invoice numbers in it. After that you can send only the new ones.");
  const q = await co.file("all.csv", numbered(NEW));
  assert.match(q.data.say, /^all\.csv: The sales you already sent have no invoice numbers, so Hubris can't match this file to them\. Use it in place of all of them\?$/);
  await co.file("all.csv", numbered(NEW), { set: q.data.pick.set.yes });
  assert.deepEqual(await co.lines(), NOW_LINES.map((x, i) => `${x} #${100 + i}`));
  // the last one put right, and a new one: joined line by line, nothing asked
  assert.equal((await co.file("next.csv", numbered([NEW[4], line("Ash Mill", "03-02", "Pin", 4), line("Bay Cab", "03-04", "Bolt", 1)], 104))).status, 200);
  assert.deepEqual((await co.lines()).slice(-2), ["Ash Mill 03-02 Pin 40 #105", "Bay Cab 03-04 Bolt 10 #106"]);
  assert.equal((await co.inputs()).files.invoices, "all.csv and 1 newer file");
});

test("a whole export can start later than what is held, where the first sale moved: told once, the same file is then asked about", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const moved = csv([line("Ash Mill", "02-04", "Bolt", 10), ...NEW.slice(1)]), r = await co.file("all.csv", moved);
  assert.match(r.data.say, / If this file is every sale already, drop it in again\.$/);
  const q = await co.file("all.csv", moved);
  assert.ok(q.data.pick.set.lines.includes("This file runs from Feb 4, 2026 to Mar 2, 2026. What you have runs from Feb 2, 2026 to Feb 27, 2026."));
  assert.equal((await co.file("all.csv", moved, { set: q.data.pick.set.yes })).status, 200);
  assert.equal((await co.lines())[0], "Ash Mill 02-04 Bolt 100");
  assert.equal(await co.waiting(), null);
  // one week of a longer time is never every sale, however often it comes
  await co.file("week.csv", WEEK);
  assert.equal((await co.file("week.csv", WEEK)).data.pick, undefined);
});

test("what is known paid stays where the file has no paid days, and is taken as the file has it where it does", async () => {
  const co = await company(), paid = [line("Ash Mill", "02-02", "Bolt", 10, "02-20"), ...OLD.slice(1)];
  await co.file("feb.csv", csv(paid));
  assert.equal(await co.owes(), 240);
  await co.use("no paid.csv", NOW);
  assert.equal(await co.owes(), 280, "Ash Mill's first is still paid");
  const now = csv([line("Ash Mill", "02-02", "Bolt", 10), line("Bay Cab", "02-09", "Nut", 8, "03-01"), ...NEW.slice(2)]), q = await co.file("paid.csv", now);
  assert.ok(q.data.pick.set.lines.includes("1 sale you have as paid is not paid in this file."), JSON.stringify(q.data.pick));
  await co.file("paid.csv", now, { set: q.data.pick.set.yes });
  assert.equal(await co.owes(), 300);
});

test("what the owner added stays on every sale the file still has, and what can't is named before the press", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const key = (kind, is) => async () => ontologyOf(await co.inputs()).things(kind).find(is)?._key;
  const bay = key("customer", (c) => c._title === "Bay Cab"), nut = key("order_line", (l) => l.account === "Dell Works" && l.date === "2026-02-20"), pin = key("order_line", (l) => l.account === "Cole Fab");
  const [b, n, p, cole] = [await bay(), await nut(), await pin(), await key("customer", (c) => c._title === "Cole Fab")()];
  const { setup } = await co.inputs();
  await co.app.store.putInput(co.app.id, "setup", { rows: { ...setup, edits: [{ kind: "customer", key: b, property: "kind", value: "Dealers", day: "2026-06-01" }, { kind: "customer", key: cole, property: "kind", value: "Dealers", day: "2026-06-01" }],
    work: [{ list: "Follow up", kind: "order_line", key: n, state: "todo", at: "2026-06-01T12:00:00.000Z" }, { list: "Follow up", kind: "order_line", key: p, state: "todo", at: "2026-06-01T12:00:00.000Z" }] }, at: "2026-06-01T12:00:00.000Z" });
  const q = await co.file("all.csv", NOW), said = q.data.pick.set.lines.find((x) => /What you added/.test(x));
  assert.match(said, /^What you added to these no longer shows, since they go: /);
  assert.match(said, /Cole Fab/);
  assert.doesNotMatch(said, /Dell Works|Bay Cab/);
  await co.file("all.csv", NOW, { set: q.data.pick.set.yes });
  assert.equal(await nut(), n, "a line the file still has keeps its place");
  assert.equal(ontologyOf(await co.inputs()).get("customer", "Bay Cab").kind, "Dealers");
  await co.post({ take_out: { kind: "invoices" } });
  assert.equal(ontologyOf(await co.inputs()).get("customer", "Cole Fab").kind, "Dealers", "and taking the file out brings the rest back");
  assert.equal(await pin(), p);
});

test("a column said not to be the number after files joined by it: the total is said to be off, and what to send", async () => {
  const co = await company(), ref = (rows, from) => csv(rows.map((r, i) => `${from + i},${r}`), `Ref,${HEAD}`), a = ref(OLD, 100), b = ref(WEEK.split("\n").slice(1), 105);
  const yes = async (name, text) => { const q = await co.file(name, text); return q.status === 200 ? q : co.file(name, text, { ...q.data.pick.picks, numbers: "yes", invoice: "Ref" }); };
  assert.equal((await yes("feb.csv", a)).status, 200);
  assert.equal((await yes("week.csv", b)).status, 200);
  assert.equal(await co.waiting(), null);
  const r = await co.post({ number: { kind: "invoices", heading: "Ref", is: false } });
  assert.match(r.data.said, /Your sales came in 2 files with no invoice numbers, so one changed since may be counted twice\.$/);
  const w = await co.waiting();
  assert.deepEqual([w.line, w.help, w.files], ["Your sales came in 2 files with no invoice numbers.", "One changed since may be counted twice. Send every sale from Feb 2, 2026 to Jun 15, 2026 in one file. With the invoice number column in it, you can send only the new ones after that.", []]);
  assert.match(w.reach, /counted twice/);
});

test("the column said not to be the number with a file that isn't added: the lines it had joined count again, and that is said", async () => {
  const co = await company(), job = (no, ...x) => `${line(...x)},${no}`, file = (...rows) => csv(rows, `${HEAD},No`);
  // the job under No: three returns with a new job each time, then a second delivery of J-6 on its first day, then J-6 again a week later
  await co.file("feb.csv", file(job("J-1", "Ash Mill", "02-02", "Bolt", 10), job("J-2", "Ash Mill", "02-09", "Bolt", 4), job("J-3", "Bay Cab", "02-10", "Nut", 7), job("J-4", "Bay Cab", "02-17", "Nut", 2), job("J-5", "Ash Mill", "02-18", "Pin", 3), job("J-6", "Cole Fab", "02-24", "Nut", 5)));
  const mar = file(job("J-6", "Cole Fab", "02-24", "Nut", 8), job("J-7", "Bay Cab", "03-03", "Nut", 6)), m = await co.file("mar.csv", mar);
  assert.equal((await co.file("mar.csv", mar, { ...m.data.pick.picks, ...Object.fromEntries(m.data.pick.fixes.map((f) => [`fix_${f.line}`, "yes"])) })).status, 200);
  assert.equal((await co.lines()).length, 7, "taken for one invoice put right");
  const late = file(job("J-6", "Cole Fab", "03-10", "Nut", 9)), q = await co.file("late.csv", late);
  assert.match(q.data.say, /J-6 stands on more than one day/);
  const r = await co.file("late.csv", late, { ...q.data.pick.picks, numbers: "yes" });
  assert.equal(r.status, 422);
  assert.match(r.data.say, /^late\.csv wasn't added\. .* Both count again: .*Cole Fab.*\$50\.00 and \$80\.00\. Your sales came in 2 files with no invoice numbers, so one changed since may be counted twice\.$/);
  assert.deepEqual((await co.lines()).filter((l) => /Cole/.test(l)), ["Cole Fab 02-24 Nut 50", "Cole Fab 02-24 Nut 80"]);
  assert.ok((await co.waiting()).line);
});

test("which files are taken whole: by their numbers and their days only", () => {
  const rows = (days, no) => days.map((d, i) => ({ who: "A", when: d, what: "x", cents: 100, line: i + 2, ...(no ? { invoice: String(i) } : {}) })), had = rows(["2026-02-01", "2026-02-10", "2026-02-20"]);
  assert.equal(setOf(had.map((r, i) => ({ ...r, invoice: `${i}` })), rows(["2026-02-05"], true)), null, "numbers in both: joined line by line");
  assert.equal(setOf(null, rows(["2026-02-05"])), null, "the first file");
  assert.equal(setOf(had, rows(["2026-02-01", "2026-02-20"])).ask, true);
  assert.ok(setOf(had, rows(["2026-02-01", "2026-02-19"])).away);
  assert.deepEqual(setOf(had, rows(["2026-01-05"])).away, { from: "2026-01-05", to: "2026-02-20" }, "days before the first held are asked for too");
  assert.equal(setOf(null, rows(["2026-02-05"]), { beside: true }).beside, true, "a connection's sales can't be replaced by a file");
  assert.equal(mixedFiles(had), 0);
});

test("a number column whose heading suggests nothing, picked by the owner or taught by its layout, still joins the files after it", async () => {
  const co = await company(), ref = (rows, from) => csv(rows.map((r, i) => `${from + i},${r}`), "Inv ref,Purchaser,Day billed,Paid Date,Goods sold,Pcs,Ea,Ext"), feb = ref(OLD, 100), week = ref(WEEK.split("\n").slice(1), 105);
  const q = await co.file("feb.csv", feb);
  assert.equal((await co.file("feb.csv", feb, { ...q.data.pick.suggest, ...q.data.pick.also, who: "Purchaser", when: "Day billed", what: "Goods sold", cents: "Ext", invoice: "Inv ref" })).status, 200);
  assert.deepEqual((await co.lines()).slice(0, 1), ["Ash Mill 02-02 Bolt 100 #100"]);
  let r = await co.file("week.csv", week);
  assert.equal(r.data.pick?.set ?? r.data.away, undefined, "it has numbers, so it is never told it has none");
  if (r.data.pick?.numbers) r = await co.file("week.csv", week, { ...r.data.pick.picks, numbers: "yes", invoice: "Inv ref" });
  assert.equal(r.status, 200);
  assert.deepEqual((await co.lines()).slice(-2), ["Bay Cab 03-04 Bolt 10 #105", "Dell Works 03-06 Nut 80 #106"]);
  assert.equal((await co.file("feb.csv", feb)).status, 200, "and the first one again changes nothing");
  assert.equal((await co.lines()).length, 7);
});

test("one sale typed for next year is not a day a whole export has to run to", async () => {
  const co = await company();
  await co.file("feb.csv", csv([...OLD, line("Cole Fab", "03-01", "Pin", 1).replace("2026-03-01", "2027-03-01")]));
  assert.ok((await co.file("all.csv", NOW)).data.pick.set.lines.some((x) => /Cole Fab, \$10\.00 on Mar 1, 2027/.test(x)), "asked about, and the one that goes is named");
});
