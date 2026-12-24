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
  return { inputs, view: async () => (await call("GET", "")).data.view, post: (body) => call("POST", "", body), file: (name, text, picks) => call("POST", "", { file: { name, text, ...(picks ? { picks } : {}) } }), page: async (q) => (await call("GET", `?business=${encodeURIComponent(q)}`)).data.html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " "),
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

/** The days after it: Ash Mill's last sale of February a day on at another figure, and Dell Works with the same item two weeks later. */
const MAR = csv([line("Ash Mill", "02-28", "Nut", 4), line("Bay Cab", "03-04", "Bolt", 1), line("Dell Works", "03-06", "Nut", 8)]);
const waits = (r) => (r.data.read.sales?.pairs ?? []).map((p) => [p.who, ...p.lines.map((l) => `${l.what} ${l.was.day.slice(5)} ${l.was.cents / 100} > ${l.now.day.slice(5)} ${l.now.cents / 100}`)]);
const say = (co, id, is) => co.post({ sale: { kind: "invoices", id, is, today: "2026-06-15" } }), said = (co, r, is) => say(co, r.data.read.sales.pairs[0].id, is);

test("a file that holds only some sales of days they have is not added: nothing changes, it says what to export, and that file settles it", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const had = await co.lines(), r = await co.file("some.csv", NOW, { whole: "no" });
  assert.deepEqual([r.status, r.data.pick], [422, undefined]);
  assert.equal(r.data.say, "some.csv: Without invoice numbers, we can't tell a new sale from a changed one, so this file wasn't added and nothing changed. Export every sale from Feb 2, 2026 to Mar 2, 2026 and drop it in, or include the invoice number column.");
  assert.deepEqual(await co.lines(), had);
  const today = async () => (await co.view()).waiting;
  assert.deepEqual([(await today()).line, (await today()).help], ["some.csv wasn't added.", "Without invoice numbers, we can't tell a new sale from a changed one. Export every sale from Feb 2 to Mar 2 and drop it in."]);
  // a no is not remembered: the whole of those days, laid out alike, is asked about again
  const all = await co.file("all of it.csv", NOW.replace("Bolt,10,10,100", "Bolt,11,10,110"));
  assert.ok(all.data.pick?.whole);
  assert.equal((await co.file("all of it.csv", NOW.replace("Bolt,10,10,100", "Bolt,11,10,110"), { whole: "yes" })).status, 200);
  assert.equal(await today() ?? null, null, "it covers those days");
  await co.file("some.csv", FEB, { whole: "no" });
  assert.equal((await co.post({ wait: { out: (await today()).files.map((f) => f.id) } })).data.view.waiting ?? null, null, "or they let it go");
});

test("a file of days they have nothing on is added with no question, and a sale that may have moved into it is asked about there", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const r = await co.file("mar.csv", MAR);
  assert.equal(r.status, 200);
  assert.equal((await co.lines()).length, 8);
  assert.deepEqual(waits(r), [["Ash Mill", "Nut 02-27 30 > 02-28 40"]]);
  assert.match(r.data.read.sales.html, /you had \$30\.00 on Feb 27, 2026, and mar\.csv has \$40\.00 on Feb 28, 2026/);
  assert.doesNotMatch(r.data.read.sales.html, /Dell Works/, "one that is as likely the next order is not asked about");
});

test("the question stays on that customer's page and in who owes me money until it is answered: one press, and one to undo", async () => {
  const co = await company();
  const paid = (text) => text.replace("2026-02-02,,", "2026-02-02,2026-02-09,");   // one paid, so there is a statement to print
  await co.file("feb.csv", paid(FEB));
  const r = await co.file("mar.csv", MAR), asks = "q=who owes me money", inputs = await co.inputs(), at = (who) => `thing=customer&key=${encodeURIComponent(ontologyOf(inputs).things("customer").find((c) => c._title === who)._key)}`;
  const on = async (q) => /This may be one sale, counted twice\./.test(await co.page(q)), mill = at("Ash Mill");
  assert.deepEqual([await on(mill), await on(`${mill}&doc=statement`), await on(at("Bay Cab")), await on("moved=last")], [true, true, false, true]);
  assert.match(await co.page(asks), /1 sale may be counted twice, for Ash Mill, so the total may be too high/);
  const before = await co.owes(), one = await said(co, r, "one");
  assert.equal(one.status, 200);
  assert.match(one.data.said, /^One sale: Ash Mill, \$40\.00 on Feb 28, 2026\. \$30\.00 on Feb 27, 2026 no longer counts\.$/);
  assert.equal(await co.owes(), before - 30);
  assert.equal(await on(mill), false);
  assert.doesNotMatch(await co.page(asks), /counted twice/);
  assert.equal((await said(co, r, "two")).status, 409, "answered already");
  assert.equal((await said(co, r, "undo")).status, 200);
  assert.deepEqual([await co.owes(), await on(mill)], [before, true]);
});

test("a sale as likely the next order is named quietly on that customer's page and beside their statement, and nowhere else", async () => {
  const co = await company();
  const paid = (text) => text.replace("2026-02-02,,", "2026-02-02,2026-02-09,");
  await co.file("feb.csv", paid(FEB));
  await co.file("mar.csv", MAR);
  const LINE = /Mar 6, \$80\.00 came with no invoice number\. If it's the Feb 20 sale of \$90\.00 changed, it's counted twice\./, inputs = await co.inputs(), at = `thing=customer&key=${encodeURIComponent(ontologyOf(inputs).things("customer").find((c) => c._title === "Dell Works")._key)}`;
  for (const [q, there] of [[at, true], [`${at}&doc=statement`, true], ["moved=last", false], ["", false]]) assert.equal(LINE.test(await co.page(q)), there, q || "Your business");
  const owes = await co.page("q=who owes me money");
  assert.match(owes, /Dell Works maybe twice/);
  assert.match(owes, /Bay Cab \$/, "and no mark on one with nothing to ask");
  const [p] = inputs.setup.sales.invoices.ask.filter((x) => x.quiet);
  // a file with both of them, or their press, and it goes
  assert.equal((await say(co, p.id, "two")).status, 200);
  assert.doesNotMatch(await co.page(at), LINE);
  const other = await company();
  await other.file("feb.csv", FEB);
  await other.file("mar.csv", MAR);
  await other.file("both.csv", csv([...FEB.split("\n").slice(1), ...MAR.split("\n").slice(1)]));
  assert.deepEqual((await other.inputs()).setup.sales.invoices.ask, [], "the file has each of them, so they are two");
});

test("two sales are kept, and never asked about again, whichever file brings them", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  assert.equal((await said(co, await co.file("mar.csv", MAR), "two")).status, 200);
  for (const [name, text] of [["mar again.csv", MAR], ["feb again.csv", FEB]]) { const x = await co.file(name, text); assert.deepEqual([x.status, waits(x)], [200, []]); }
  assert.equal((await co.lines()).length, 8);
});

test("a sale they said is one stays one when the newer file comes again, and the older one is asked about", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  await said(co, await co.file("mar.csv", MAR), "one");
  const had = await co.lines();
  for (const [name, text] of [["mar again.csv", MAR], ["feb again.csv", FEB]]) { const x = await co.file(name, text); assert.equal(x.status, 200, name); assert.deepEqual(await co.lines(), had); }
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
