// A file of supplier bills with no numbers is a picture of its days (lib/file_picture.js, docs/build/ONTOLOGY.md, "A file with no numbers"):
// asked once whether it holds every bill of them, and the answer remembered. And what a file would put back is answered line by line,
// and a payment known is never undone unasked. Invented companies, the signed-in product, no model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "../../lib/ontology.js";
import { appOf } from "./serve.mjs";

const AT = "http://127.0.0.1:9", HEAD = "Customer,Invoice Date,Paid Date,Product,Qty,Unit Price,Amount";
const csv = (rows, head = HEAD) => [head, ...rows].join("\n"), line = (who, day, what, qty, paid = "") => `${who},2026-${day},${paid && `2026-${paid}`},${what},${qty},10,${qty * 10}`;
const BILLS = "Supplier,Bill Date,Item,Qty,Unit Cost,Amount", bought = (who, day, what, qty) => `${who},2026-${day},${what},${qty},10,${qty * 10}`, bills = (rows) => csv(rows, BILLS);
/** Suppliers are kept in capitals. */
const titled = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
async function company() {
  const app = await appOf({ fresh: true, today: "2026-06-15" }), cookie = (await app.fetch(new Request(`${AT}/`))).headers.get("set-cookie").split(";")[0];
  const call = async (method, q, body) => { const r = await app.fetch(new Request(`${AT}/api/owner${q}`, { method, headers: { cookie, origin: AT, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
  const inputs = () => app.store.inputs(app.id);
  return { inputs, view: async () => (await call("GET", "")).data.view, post: (body) => call("POST", "", body), file: (name, text, picks) => call("POST", "", { file: { name, text, ...(picks ? { picks } : {}) } }), page: async (q) => (await call("GET", `?business=${encodeURIComponent(q)}`)).data.html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " "),
    lines: async () => (await inputs()).rows.map((r) => `${r.who} ${r.when.slice(5)} ${r.what} ${r.cents / 100}${r.paid ? " paid" : ""}`),
    bought: async () => (await inputs()).bills.map((r) => `${titled(r.supplier)} ${r.when.slice(5)} ${r.what} ${r.cents / 100}`),
    passed: () => app.store.logs.filter((l) => l.what === "file_passed").at(-1).detail,
    owes: async () => ontologyOf(await inputs()).things("customer").reduce((t, c) => t + (c.open_usd ?? 0), 0) };
}
const FEB = bills([bought("Ash Mill", "02-02", "Bolt", 10), bought("Bay Cab", "02-05", "Nut", 7), bought("Cole Fab", "02-11", "Pin", 5), bought("Dell Works", "02-20", "Nut", 9), bought("Ash Mill", "02-27", "Nut", 3)]);
// the same days as they stand now: Bay Cab's moved to the 9th at another figure, Cole Fab's is gone, and Dell Works has a new one
const NOW = bills([bought("Ash Mill", "02-02", "Bolt", 10), bought("Bay Cab", "02-09", "Nut", 8), bought("Dell Works", "02-20", "Nut", 9), bought("Dell Works", "02-23", "Bolt", 2), bought("Ash Mill", "02-27", "Nut", 3), bought("Ash Mill", "03-02", "Pin", 6)]);

test("a file with no numbers is asked about once: yes takes the place of its days, and what went and came is listed by supplier", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const asked = await co.file("feb again.csv", NOW);
  assert.equal(asked.status, 422);
  assert.match(asked.data.say, /^feb again\.csv: Does this file hold every bill from Feb 2, 2026 to Mar 2, 2026\?/);
  assert.deepEqual([asked.data.pick.whole.from, asked.data.pick.whole.to, asked.data.pick.fixes], ["2026-02-02", "2026-03-02", undefined]);
  assert.equal((await co.bought()).length, 5, "nothing of it is kept before the answer");
  assert.equal((await co.file("feb again.csv", NOW, { whole: "yes" })).status, 200);
  assert.deepEqual(await co.bought(), ["Ash Mill 02-02 Bolt 100", "Bay Cab 02-09 Nut 80", "Dell Works 02-20 Nut 90", "Dell Works 02-23 Bolt 20", "Ash Mill 02-27 Nut 30", "Ash Mill 03-02 Pin 60"]);
  const page = await co.page("moved=last");
  for (const said of [/Cole Fab/, /\$50\.00/, /\$70\.00/, /\$80\.00/]) assert.match(page, said);
  // the wrong answer is taken back with the file: every line is here again
  assert.equal((await co.post({ take_out: { kind: "bills" } })).status, 200);
  assert.equal((await co.bought()).length, 5);
});

/** The days after it: Ash Mill's last bill of February a day on at another figure, and Dell Works with the same item two weeks later. */
const MAR = bills([bought("Ash Mill", "02-28", "Nut", 4), bought("Bay Cab", "03-04", "Bolt", 1), bought("Dell Works", "03-06", "Nut", 8)]);
const waits = (r) => (r.data.read.pairs?.list ?? []).map((p) => [titled(p.who), ...p.lines.map((l) => `${l.what} ${l.was.day.slice(5)} ${l.was.cents / 100} > ${l.now.day.slice(5)} ${l.now.cents / 100}`)]);
const say = (co, id, is) => co.post({ one_bill: { id, is, today: "2026-06-15" } }), said = (co, r, is) => say(co, r.data.read.pairs.list[0].id, is);

test("a file that holds only some bills of days they have is not added: nothing changes, it says what to export, and that file settles it", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const had = await co.bought(), r = await co.file("some.csv", NOW, { whole: "no" });
  assert.deepEqual([r.status, r.data.pick], [422, undefined]);
  assert.equal(r.data.say, "some.csv: Without bill numbers, we can't tell a new bill from a changed one, so this file wasn't added and nothing changed. Export every bill from Feb 2, 2026 to Mar 2, 2026 and drop it in, or include the bill number column.");
  assert.deepEqual(await co.bought(), had);
  const today = async () => (await co.view()).waiting;
  assert.deepEqual([(await today()).line, (await today()).help], ["some.csv wasn't added.", "Without bill numbers, we can't tell a new bill from a changed one. Export every bill from Feb 2 to Mar 2 and drop it in."]);
  // a no is not remembered: the whole of those days, laid out alike, is asked about again
  const all = await co.file("all of it.csv", NOW.replace("Bolt,10,10,100", "Bolt,11,10,110"));
  assert.ok(all.data.pick?.whole);
  assert.equal((await co.file("all of it.csv", NOW.replace("Bolt,10,10,100", "Bolt,11,10,110"), { whole: "yes" })).status, 200);
  assert.equal(await today() ?? null, null, "it covers those days");
  await co.file("some.csv", FEB, { whole: "no" });
  assert.equal((await co.post({ wait: { out: (await today()).files.map((f) => f.id) } })).data.view.waiting ?? null, null, "or they let it go");
});

test("a file of days they have nothing on is added with no question, and a bill that may have moved into it is asked about there", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const r = await co.file("mar.csv", MAR);
  assert.equal(r.status, 200);
  assert.equal((await co.bought()).length, 8);
  assert.deepEqual(waits(r), [["Ash Mill", "Nut 02-27 30 > 02-28 40"]]);
  assert.match(r.data.read.pairs.html, /you had \$30\.00 on Feb 27, 2026, and mar\.csv has \$40\.00 on Feb 28, 2026/);
  assert.doesNotMatch(r.data.read.pairs.html, /Dell Works/, "one that is as likely the next order is not asked about");
});

test("the question stays on that supplier's page until it is answered, one press and one to undo, and one as likely the next order is named there quietly", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const r = await co.file("mar.csv", MAR), inputs = await co.inputs(), at = (who) => `thing=supplier&key=${encodeURIComponent(ontologyOf(inputs).things("supplier").find((c) => titled(c._title) === who)._key)}`;
  const on = async (q) => /This may be one bill, counted twice\./.test(await co.page(q)), mill = at("Ash Mill"), spent = async () => (await co.inputs()).bills.reduce((t, b) => t + b.cents, 0);
  assert.deepEqual([await on(mill), await on(at("Bay Cab")), await on("moved=last")], [true, false, true]);
  const before = await spent(), one = await said(co, r, "one");
  assert.equal(one.status, 200);
  assert.match(one.data.said, /^One bill: Ash Mill, \$40\.00 on Feb 28, 2026\. \$30\.00 on Feb 27, 2026 no longer counts\.$/);
  assert.deepEqual([await spent(), await on(mill)], [before - 3000, false]);
  assert.equal((await said(co, r, "two")).status, 409, "answered already");
  assert.equal((await said(co, r, "undo")).status, 200);
  assert.deepEqual([await spent(), await on(mill)], [before, true]);
  const LINE = /Mar 6, \$80\.00 came with no bill number\. If it's the Feb 20 bill of \$90\.00 changed, it's counted twice\./, dell = at("Dell Works");
  assert.deepEqual([LINE.test(await co.page(dell)), LINE.test(await co.page("moved=last"))], [true, false]);
  const [p] = (await co.inputs()).setup.bill_pairs.ask.filter((x) => x.quiet);
  assert.equal((await say(co, p.id, "two")).status, 200);
  assert.doesNotMatch(await co.page(dell), LINE);
});

test("two bills are kept, and never asked about again, whichever file brings them", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  assert.equal((await said(co, await co.file("mar.csv", MAR), "two")).status, 200);
  for (const [name, text] of [["mar again.csv", MAR], ["feb again.csv", FEB]]) { const x = await co.file(name, text); assert.deepEqual([x.status, waits(x)], [200, []]); }
  assert.equal((await co.bought()).length, 8);
});

test("a bill they said is one stays one when the newer file comes again, and the older one is asked about", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  await said(co, await co.file("mar.csv", MAR), "one");
  const had = await co.bought();
  for (const [name, text] of [["mar again.csv", MAR], ["feb again.csv", FEB]]) { const x = await co.file(name, text); assert.equal(x.status, 200, name); assert.deepEqual(await co.bought(), had); }
});

test("a yes is remembered, and asked again where it would take a line out", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  await co.file("feb again.csv", NOW, { whole: "yes" });
  const same = NOW.replace("02-23,Bolt,2,10,20", "02-23,Bolt,3,10,30");
  assert.equal((await co.file("feb third.csv", same)).status, 200, "one figure put right is not asked about");
  assert.ok((await co.bought()).includes("Dell Works 02-23 Bolt 30"));
  const part = await co.file("one supplier.csv", bills([bought("Ash Mill", "02-02", "Bolt", 10), bought("Ash Mill", "03-02", "Pin", 6)]));
  assert.ok(part.status === 422 && part.data.pick.whole, "a file of one supplier is asked about again");
});

test("where a file has no numbers and a bill outside its days looks like the same one, that bill stays and is asked about", async () => {
  const co = await company();
  await co.file("feb.csv", FEB);
  const r = await co.file("late feb.csv", bills([bought("Dell Works", "02-20", "Nut", 9), bought("Cole Fab", "02-13", "Pin", 6), bought("Ash Mill", "02-27", "Nut", 3)]), { whole: "yes" });
  assert.equal(r.status, 200);
  assert.ok((await co.bought()).includes("Cole Fab 02-11 Pin 50"));
  assert.deepEqual(waits(r), [["Cole Fab", "Pin 02-11 50 > 02-13 60"]]);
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
  await co.file("two.csv", bills([bought("Bay Cab", "02-01", "Nut", 1), bought("Bay Cab", "02-28", "Nut", 2)]));
  assert.match(await co.page("moved=last"), /2 files wait on your answer, and nothing in them is counted yet: one\.csv and two\.csv\./);
});
