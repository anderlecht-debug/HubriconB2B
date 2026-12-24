// A file with no invoice numbers is a picture of its days (lib/file_picture.js, docs/build/ONTOLOGY.md, "A file with no numbers"):
// asked once whether it holds every sale of them, and the answer remembered. And what a file would put back is answered line by line,
// and a payment known is never undone unasked. Invented companies, the signed-in product, no model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "../../lib/ontology.js";
import { appOf } from "./serve.mjs";

const AT = "http://127.0.0.1:9", HEAD = "Customer,Invoice Date,Paid Date,Product,Qty,Unit Price,Amount";
const csv = (rows, head = HEAD) => [head, ...rows].join("\n"), line = (who, day, what, qty, paid = "") => `${who},2026-${day},${paid && `2026-${paid}`},${what},${qty},10,${qty * 10}`;
async function company() {
  const app = await appOf({ fresh: true, today: "2026-06-15" }), cookie = (await app.fetch(new Request(`${AT}/`))).headers.get("set-cookie").split(";")[0];
  const call = async (method, q, body) => { const r = await app.fetch(new Request(`${AT}/api/owner${q}`, { method, headers: { cookie, origin: AT, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
  const inputs = () => app.store.inputs(app.id);
  return { inputs, post: (body) => call("POST", "", body), file: (name, text, picks) => call("POST", "", { file: { name, text, ...(picks ? { picks } : {}) } }), page: async (q) => (await call("GET", `?business=${encodeURIComponent(q)}`)).data.html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " "),
    lines: async () => (await inputs()).rows.map((r) => `${r.who} ${r.when.slice(5)} ${r.what} ${r.cents / 100}${r.paid ? " paid" : ""}`),
    passed: () => app.store.logs.filter((l) => l.what === "file_passed").at(-1).detail,
    owes: async () => ontologyOf(await inputs()).things("customer").reduce((t, c) => t + (c.open_usd ?? 0), 0) };
}
const FEB = csv([line("Ash Mill", "02-02", "Bolt", 10), line("Bay Cab", "02-05", "Nut", 7), line("Cole Fab", "02-11", "Pin", 5), line("Dell Works", "02-20", "Nut", 9), line("Ash Mill", "02-27", "Nut", 3)]);
// the same days as they stand now: Bay Cab's moved to the 9th at another figure, Cole Fab's is gone, and Dell Works has a new one
const NOW = csv([line("Ash Mill", "02-02", "Bolt", 10), line("Bay Cab", "02-09", "Nut", 8), line("Dell Works", "02-20", "Nut", 9), line("Dell Works", "02-23", "Bolt", 2), line("Ash Mill", "02-27", "Nut", 3), line("Ash Mill", "03-02", "Pin", 6)]);

test("a file with no numbers is asked about once: yes takes the place of its days, and what went and came is listed by customer", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const asked = await co.file("feb again.csv", NOW);
  assert.equal(asked.status, 422);
  assert.match(asked.data.say, /^feb again\.csv: Does this file hold every sale from Feb 2, 2026 to Mar 2, 2026\?/);
  assert.deepEqual([asked.data.pick.whole.from, asked.data.pick.whole.to, asked.data.pick.fixes], ["2026-02-02", "2026-03-02", undefined]);
  assert.equal((await co.lines()).length, 5, "nothing of it is kept before the answer");
  assert.equal((await co.file("feb again.csv", NOW, { whole: "yes" })).status, 200);
  assert.deepEqual(await co.lines(), ["Ash Mill 02-02 Bolt 100", "Bay Cab 02-09 Nut 80", "Dell Works 02-20 Nut 90", "Dell Works 02-23 Bolt 20", "Ash Mill 02-27 Nut 30", "Ash Mill 03-02 Pin 60"]);
  const page = await co.page("moved=last");
  for (const said of [/Cole Fab/, /\$50\.00/, /\$70\.00/, /\$80\.00/]) assert.match(page, said);
  // the wrong answer is taken back with the file: every line is here again
  assert.equal((await co.post({ take_out: { kind: "invoices" } })).status, 200);
  assert.equal((await co.lines()).length, 5);
});

/** Some sales of those days, Bay Cab's two days on at another figure. */
const SOME = NOW.replace("02-09", "02-07");
const waits = (r) => r.data.read.sales.pairs.map((p) => [p.who, ...p.lines.map((l) => `${l.what} ${l.was.day.slice(5)} ${l.was.cents / 100} > ${l.now.day.slice(5)} ${l.now.cents / 100}`)]);
const said = (co, r, is, n = 0) => co.post({ sale: { kind: "invoices", id: r.data.read.sales.pairs[n].id, is, today: "2026-06-15" } });
test("no adds its lines, and each sale that may be one they had is asked about on the page they are on; the answer is remembered for files laid out alike", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const r = await co.file("some.csv", SOME, { whole: "no" });
  assert.equal(r.status, 200);
  assert.equal((await co.lines()).length, 8);
  assert.deepEqual(waits(r), [["Bay Cab", "Nut 02-05 70 > 02-07 80"]]);
  assert.match(r.data.read.sales.html, /you had \$70\.00 on Feb 5, 2026, and some\.csv has \$80\.00 on Feb 7, 2026/);
  assert.equal((await co.file("more.csv", csv([line("Ash Mill", "02-10", "Bolt", 4), line("Cole Fab", "02-26", "Pin", 1)]))).status, 200, "not asked again");
});

test("the question stays on that customer's page and in who owes me money until it is answered: one press, and one to undo", async () => {
  const co = await company();
  const paid = (text) => text.replace("2026-02-02,,", "2026-02-02,2026-02-09,");   // one paid, so there is a statement to print
  await co.file("feb.csv", paid(FEB));
  const r = await co.file("some.csv", paid(SOME), { whole: "no" }), asks = "q=who owes me money", key = (who) => ontologyOf(inputs).things("customer").find((c) => c._title === who)._key, inputs = await co.inputs(), at = `thing=customer&key=${encodeURIComponent(key("Bay Cab"))}`;
  const on = async (q) => /This may be one sale, counted twice\./.test(await co.page(q));
  assert.deepEqual([await on(at), await on(`${at}&doc=statement`), await on(`thing=customer&key=${encodeURIComponent(key("Ash Mill"))}`), await on("moved=last")], [true, true, false, true]);
  assert.match(await co.page(asks), /1 sale may be counted twice, for Bay Cab, so the total may be too high/);
  const before = await co.owes(), one = await said(co, r, "one");
  assert.equal(one.status, 200);
  assert.match(one.data.said, /^One sale: Bay Cab, \$80\.00 on Feb 7, 2026\. \$70\.00 on Feb 5, 2026 no longer counts\.$/);
  assert.equal(await co.owes(), before - 70);
  assert.equal(await on(at), false);
  assert.doesNotMatch(await co.page(asks), /counted twice/);
  assert.equal((await said(co, r, "two")).status, 409, "answered already");
  assert.equal((await said(co, r, "undo")).status, 200);
  assert.deepEqual([await co.owes(), await on(at)], [before, true]);
});

test("two sales are kept, and never asked about again, whichever file brings them", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const r = await co.file("some.csv", SOME, { whole: "no" });
  assert.equal((await said(co, r, "two")).status, 200);
  assert.equal((await co.lines()).length, 8);
  for (const [name, text] of [["some again.csv", SOME], ["feb again.csv", FEB]]) { const x = await co.file(name, text); assert.deepEqual([x.status, x.data.read.sales?.pairs ?? []], [200, []]); }
  assert.equal((await co.lines()).length, 8);
});

test("a sale they said is one stays one when the old file comes again", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  await said(co, await co.file("some.csv", SOME, { whole: "no" }), "one");
  const had = await co.lines();
  assert.equal((await co.file("feb again.csv", FEB)).status, 200);
  assert.deepEqual(await co.lines(), had);
});

test("a yes is remembered, and asked again where it would take a line out", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  await co.file("feb again.csv", NOW, { whole: "yes" });
  const same = NOW.replace("02-23,,Bolt,2,10,20", "02-23,,Bolt,3,10,30");
  assert.equal((await co.file("feb third.csv", same)).status, 200, "one figure put right is not asked about");
  assert.ok((await co.lines()).includes("Dell Works 02-23 Bolt 30"));
  const part = await co.file("one customer.csv", csv([line("Ash Mill", "02-02", "Bolt", 10), line("Ash Mill", "03-02", "Pin", 6)]));
  assert.ok(part.status === 422 && part.data.pick.whole, "a file of one customer is asked about again");
});

test("where a file has no numbers and a sale outside its days looks like the same one, that sale stays and is asked about", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const r = await co.file("late feb.csv", csv([line("Dell Works", "02-20", "Nut", 9), line("Cole Fab", "02-13", "Pin", 6), line("Ash Mill", "02-27", "Nut", 3)]), { whole: "yes" });
  assert.equal(r.status, 200);
  assert.ok((await co.lines()).includes("Cole Fab 02-11 Pin 50"));
  assert.deepEqual(waits(r), [["Cole Fab", "Pin 02-11 50 > 02-13 60"]]);
});

test("a paid sale is not carried over to another one the newer picture has as unpaid", async () => {
  const co = await company();
  await co.file("a.csv", csv([line("Ash Mill", "03-02", "Bolt", 1), line("Ash Mill", "03-10", "Nut", 11, "03-20"), line("Bay Cab", "03-20", "Pin", 2, "03-25")]));
  await co.file("b.csv", csv([line("Ash Mill", "03-02", "Bolt", 1), line("Ash Mill", "03-14", "Nut", 6), line("Bay Cab", "03-20", "Pin", 2, "03-25")]), { whole: "yes" });
  assert.equal(await co.owes(), 70);
});

const NUM = `${HEAD},Invoice No`, num = (n, ...x) => `${line(...x)},INV-${n}`;
test("lines an older file would change back are answered one by one, and each answer holds", async () => {
  const co = await company();
  await co.file("new.csv", csv([num(9, "Dell Works", "04-01", "Nut", 2), num(1, "Ash Mill", "04-02", "Bolt", 9), num(2, "Bay Cab", "04-03", "Nut", 8), num(3, "Cole Fab", "04-20", "Pin", 1)], NUM));
  const old = csv([num(9, "Dell Works", "04-01", "Nut", 2), num(1, "Ash Mill", "04-02", "Bolt", 4), num(2, "Bay Cab", "04-03", "Nut", 5)], NUM), asked = await co.file("old.csv", old), { back } = asked.data.pick;
  assert.deepEqual([asked.status, back.keys.length, back.lines.length], [422, 2, 2]);
  assert.match(asked.data.say, /^old\.csv/);
  const picks = Object.fromEntries(back.keys.map((k, i) => [`back_${k}`, back.lines[i].startsWith("Ash Mill") ? "no" : "yes"]));
  assert.equal((await co.file("old.csv", old, picks)).status, 200);
  assert.deepEqual(await co.lines(), ["Dell Works 04-01 Nut 20", "Ash Mill 04-02 Bolt 90", "Bay Cab 04-03 Nut 50", "Cole Fab 04-20 Pin 10"]);
});

test("a balance never goes back over a payment known without asking, whichever file says it", async () => {
  const co = await company(), head = `${NUM},Balance`;
  await co.file("april.csv", csv([`${num(1, "Ash Mill", "04-02", "Bolt", 9, "04-28")},0`, `${num(2, "Bay Cab", "04-03", "Nut", 8)},80`], head));
  assert.equal(await co.owes(), 80);
  const old = csv([`${num(1, "Ash Mill", "04-02", "Bolt", 9)},90`, `${num(2, "Bay Cab", "04-03", "Nut", 8)},80`], head), asked = await co.file("older.csv", old);
  assert.equal(asked.status, 422);
  assert.match(asked.data.pick.back.lines.join(" "), /Ash Mill.*paid.*Apr 28, 2026/);
  assert.equal(await co.owes(), 80);
  assert.equal((await co.file("older.csv", old, { back: "no" })).status, 200);
  assert.equal(await co.owes(), 80);
});

test("the page of what came in says how many files wait, and which", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  await co.file("one.csv", NOW);
  assert.match(await co.page("moved=last"), /One file waits on your answer, and nothing in it is counted yet: one\.csv\./);
  await co.file("two.csv", csv([line("Bay Cab", "02-01", "Nut", 1), line("Bay Cab", "02-28", "Nut", 2)]));
  assert.match(await co.page("moved=last"), /2 files wait on your answer, and nothing in them is counted yet: one\.csv and two\.csv\./);
});
