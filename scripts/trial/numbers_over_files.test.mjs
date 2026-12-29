// The same column over several files (docs/build/TOGETHER.md). "Ref" with a customer's number in it is there once in each week's
// file, so each file alone reads well, and taken for the invoice's number each one would take the last one's place. Invented
// companies send a file a week; what they are owed and what they bought is set beside the truth after every file, the question
// is asked once, and the answer holds for good, mends what was read before it, and can be changed. Said to have no number, sales
// are taken only as the whole set (lib/whole_set.js), so from then on these owners send every week so far in one file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "../../lib/ontology.js";
import { appOf } from "./serve.mjs";

const AT = "http://127.0.0.1:9", WHO = ["Ash Mill", "Bay Cab", "Cole Fab", "Dell Works"];
const later = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const csv = (head, rows) => [head, ...rows].map((r) => r.join(",")).join("\n");

async function company() {
  const app = await appOf({ fresh: true, today: "2026-06-15" }), cookie = (await app.fetch(new Request(`${AT}/`))).headers.get("set-cookie").split(";")[0];
  const call = async (method, q, body) => { const r = await app.fetch(new Request(`${AT}/api/owner${q}`, { method, headers: { cookie, origin: AT, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
  const asked = [], away = [];
  /** Sent as the page sends it, each question answered: which heading is the number, or null for none of them. whole: every sale
   *  so far in one file, sent once this one is turned away for having no numbers. */
  const send = async (name, text, own = null, whole = null) => {
    let r = await call("POST", "", { file: { name, text } });
    for (let n = 0; !r.data.moved && n < 5; n++) {
      const { pick } = r.data, key = Object.keys(pick?.also ?? {})[0];
      if (r.data.away && whole) { away.push(name); text = whole; r = await call("POST", "", { file: { name, text } }); continue; }
      if (pick?.set) { r = await call("POST", "", { file: { name, text, picks: { ...pick.picks, set: pick.set.yes } } }); continue; }
      asked.push({ name, say: r.data.say, pick });
      r = await call("POST", "", { file: { name, text, picks: { ...pick?.picks, ...(pick?.numbers ? { numbers: "yes", ...(own ? { [key]: own } : {}) } : {}), ...Object.fromEntries((pick?.fixes ?? []).map((f) => [`fix_${f.line}`, "no"])) } } });
    }
    assert.equal(r.status, 200, `${name}: ${r.data.say}`);
    return r.data;
  };
  return { app, asked, away, send, post: (b) => call("POST", "", b), get: (q) => call("GET", q), inputs: () => app.store.inputs(app.id) };
}

const SALES = ["Customer", "Invoice Date", "Due Date", "Paid Date", "Product", "Qty", "Unit Price", "Amount"];
/** A week of sales: each customer buys once, the first two weeks are paid. what(k, i) is what stands under the heading. */
const week = (k, what) => WHO.map((who, i) => { const day = later("2026-04-06", k * 7 + i), qty = k + i + 2; return { who, usd: qty * 10, paid: k < 2, row: [who, day, later(day, 30), k < 2 ? later(day, 5) : "", "Bolt", qty, 10, qty * 10, what(k, i)] }; });
const owedOf = (inputs) => ontologyOf(inputs).things("customer").reduce((t, c) => t + (c.open_usd ?? 0), 0);

for (const [heading, called, what] of [["Ref", "their customer number", (k, i) => `C-10${i}`], ["No", "the job, four weeks long", (k, i) => `J-24${i}`], ["Doc No", "a blanket order of the customer's", (k, i) => `4500${i}1`]]) {
  test(`invoices with ${called} under ${heading}, a file a week: money owed is right after each file, and it is asked once`, async () => {
    const co = await company(), sent = [];
    for (let k = 0; k < 5; k++) {
      const w = week(k, what);
      sent.push(...w);
      await co.send(`week-${k}.csv`, csv([...SALES, heading], w.map((x) => x.row)), null, csv([...SALES, heading], sent.map((x) => x.row)));
      const is = await co.inputs();
      assert.equal(is.rows.length, sent.length, `week ${k}: every line kept`);
      assert.equal(is.rows.reduce((t, r) => t + r.cents, 0) / 100, sent.reduce((t, x) => t + x.usd, 0), `week ${k}: what was sold`);
      assert.equal(owedOf(is), sent.filter((x) => !x.paid).reduce((t, x) => t + x.usd, 0), `week ${k}: what is owed`);
    }
    assert.equal(co.asked.length, 1, "asked once, for good");
    assert.match(co.asked[0].say, new RegExp(`under ${heading}, ${what(0, 0)} stands on more than one day, counting what you sent before`));
    assert.deepEqual(co.away, ["week-1.csv", "week-2.csv", "week-3.csv", "week-4.csv"], "one week with no number is never put beside the others");
    assert.ok((await co.inputs()).rows.every((r) => r.invoice == null), "the answer is put to the first file's lines too");
  });
}

test("bills with the supplier's number for you, or your order's, a file a week: what was bought is right after each file", async () => {
  for (const [heading, nos] of [["Ref", ["AC-88", "AC-91"]], ["Vendor Ref", ["AC-88", "AC-91"]], ["Reference", ["PO 4500", "PO 4511"]]]) {
    const co = await company();
    await co.send("sales.csv", csv([...SALES, "Invoice No"], week(3, (k, i) => 1000 + i).map((x) => x.row)));
    let usd = 0, lines = 0;
    for (let k = 0; k < 4; k++) {
      const rows = ["Norden Steel", "Hale Paint"].map((who, i) => [who, later("2026-05-04", k * 7 + i), `RM-${i}`, "Raw", k + 1, 20, (k + 1) * 20, nos[i]]);
      usd += rows.reduce((t, r) => t + r[6], 0); lines += rows.length;
      await co.send(`bills-${k}.csv`, csv(["Supplier", "Bill Date", "Item Code", "Description", "Qty", "Unit Cost", "Amount", heading], rows));
      const { bills } = await co.inputs();
      assert.deepEqual([bills.length, bills.reduce((t, r) => t + r.cents, 0) / 100], [lines, usd], `${heading}, file ${k}`);
    }
    assert.equal(co.asked.length, 1, heading);
  }
});

test("purchase orders with an account number under Ref: asked at the second file, and never taken for the order again", async () => {
  const co = await company();
  await co.send("sales.csv", csv([...SALES, "Invoice No"], week(3, (k, i) => 1000 + i).map((x) => x.row)));
  const file = (k) => csv(["Supplier", "Order Date", "Item Code", "Item", "Qty", "Received Date", "Ref"], [["Norden Steel", later("2026-05-04", k * 7), "RM-1", "Raw", 10 + k, "", "AC-88"], ["Hale Paint", later("2026-05-05", k * 7), "RM-2", "Paint", 5, "", "AC-91"]]);
  for (let k = 0; k < 3; k++) await co.send(`orders-${k}.csv`, file(k));
  assert.equal(co.asked.length, 1);
  assert.match(co.asked[0].say, /Ref for the order number/);
  assert.ok((await co.inputs()).pos.every((r) => r.po == null));
});

test("once it is said to be the invoice number, a credit note or an invoice over two days never brings the question back", async () => {
  for (const heading of ["Num", "Ref"]) {
    const co = await company(), sent = [];
    for (let k = 0; k < 6; k++) {
      const w = week(k, (a, i) => 1000 + a * 10 + i), x = w[0].row, y = w[1].row;
      // the first two weeks are plain: the first credit note comes in the third
      if (k > 1) w.push({ who: x[0], usd: -10, paid: false, row: [x[0], later(x[1], 3), "", "", "Bolt", -1, 10, -10, x[8]] }, { who: y[0], usd: 10, paid: false, row: [y[0], later(y[1], 1), y[2], y[3], "Clip", 1, 10, 10, y[8]] });
      sent.push(...w);
      await co.send(`week-${k}.csv`, csv([...SALES, heading], w.map((r) => r.row)), heading);
      const is = await co.inputs();
      assert.equal(is.rows.reduce((t, r) => t + r.cents, 0) / 100, sent.reduce((t, r) => t + r.usd, 0), `${heading}, week ${k}`);
      assert.ok(is.rows.every((r) => r.invoice), `${heading}, week ${k}: read by its number`);
    }
    assert.equal(co.asked.length, 1, heading);
    // and the number does its work: the same invoice at another figure replaces the old one
    const w = week(5, (a, i) => 1000 + a * 10 + i), fixed = [...w[2].row];
    fixed[5] = 1; fixed[7] = 10;
    const had = (await co.inputs()).rows.length;
    // a file that ends before theirs do is asked about once, with both figures, before it changes one
    const late = { name: "fixed.csv", text: csv([...SALES, heading], [fixed]) }, r = await co.post({ file: late });
    assert.deepEqual([r.status, r.data.pick.back.lines.length, /\$[\d.]+ becomes \$10\.00/.test(r.data.pick.back.lines[0]), r.data.pick.fixes], [422, 1, true, undefined]);
    assert.equal((await co.post({ file: { ...late, picks: { back: "yes" } } })).status, 200);
    assert.equal((await co.inputs()).rows.length, had);
    assert.equal(co.asked.length, 1);
  }
});

test("the answer is changed where the file's columns are shown, and the lines already here follow it both ways", async () => {
  const co = await company(), numbered = async () => (await co.inputs()).rows.filter((r) => r.invoice).length;
  await co.send("a.csv", csv([...SALES, "Ref"], week(2, (k, i) => 2000 + i).map((x) => x.row)));
  assert.equal(await numbered(), 4);
  const page = async () => (await co.get(`?business=${encodeURIComponent("moved=latest")}`)).data.html;
  assert.match(await page(), /Ref is read as the invoice number.*data-number-is="no" data-kind="invoices" data-heading="Ref"/s);
  // it stands under the file's name, in sight with every row below still closed
  assert.ok((await page()).indexOf("data-number-is") < (await page()).indexOf("<details"), "the way to change it is inside a closed row");
  const no = await co.post({ number: { kind: "invoices", heading: "Ref", is: false } });
  assert.equal(no.status, 200);
  assert.match(no.data.said, /4 lines you had are read without one/);
  assert.equal(await numbered(), 0);
  assert.match(await page(), /Ref isn(?:'|&#39;)t the invoice number, as you said.*data-number-is="yes"/s);
  const two = [2, 3].flatMap((k) => week(k, (_k, i) => 2000 + i).map((x) => x.row));
  await co.send("b.csv", csv([...SALES, "Ref"], two.slice(4)), null, csv([...SALES, "Ref"], two));
  assert.equal(co.asked.length, 0, "answered already");
  assert.equal(await numbered(), 0);
  assert.equal((await co.post({ number: { kind: "invoices", heading: "ref", is: true } })).status, 200);
  assert.equal(await numbered(), 8, "what stood under it was kept, so it comes back");
  assert.equal((await co.post({ number: { kind: "statement", heading: "Ref", is: true } })).status, 400);
});

test("a clear heading beside it is the number, whatever was said of the other", async () => {
  const co = await company();
  await co.post({ number: { kind: "invoices", heading: "Ref", is: true } });
  await co.send("a.csv", csv([...SALES, "Ref", "Invoice No"], week(2, (k, i) => 2000 + i).map((x, i) => [...x.row, `INV-${i}`])));
  assert.deepEqual((await co.inputs()).rows.map((r) => r.invoice), ["INV-0", "INV-1", "INV-2", "INV-3"]);
});

test("CASH under a clear heading is no number, and numbers that start again each year are two orders, not one", async () => {
  for (const heading of ["Invoice No", "Num"]) {
    const co = await company(), file = (rows) => csv([...SALES, heading], rows), own = heading === "Num" ? heading : null;
    // a cash sale each week, to the same name, beside an invoice with a number
    for (let k = 0; k < 3; k++) await co.send(`cash-${k}.csv`, file([["Cash sale", later("2026-05-04", k * 7), "", "", "Bolt", 1, 10, 10, "CASH"], ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => ["Bay Cab", later("2026-05-05", k * 7), "2026-06-30", "", `Part ${i}`, 1, 10, 10, 500 + k])]), own);
    assert.equal((await co.inputs()).rows.filter((r) => r.who === "Cash sale").length, 3, heading);
    // 101 and 102 of 2025, paid; then 101 and 102 of 2026, open, to the same customers
    const year = await company();
    await year.send("2025.csv", file([["Ash Mill", "2025-01-04", "2025-02-04", "2025-02-01", "Bolt", 1, 100, 100, 101], ["Bay Cab", "2025-01-05", "2025-02-05", "2025-02-01", "Bolt", 1, 100, 100, 102]]), own);
    await year.send("2026.csv", file([["Ash Mill", "2026-01-04", "2026-02-04", "", "Bolt", 2, 100, 200, 101], ["Bay Cab", "2026-01-05", "2026-02-05", "", "Bolt", 3, 100, 300, 102]]), own);
    const is = await year.inputs(), ont = ontologyOf(is);
    assert.deepEqual([is.rows.length, owedOf(is), ont.things("order").map((o) => o.order).sort()], [4, 500, ["101", "101, 2025-01-04", "102", "102, 2025-01-05"]], heading);
    // a credit on the first one, eight months on, is on it and no order of its own
    await year.send("credit.csv", file([["Ash Mill", "2025-09-20", "", "", "Bolt", -1, 40, -40, 101]]), own);
    assert.equal(ontologyOf(await year.inputs()).things("order").length, 4);
  }
});

const CLEAR = ["Customer", "Invoice No", "Invoice Date", "Due Date", "Paid Date", "Product", "Qty", "Unit Price", "Amount"];
const bill = (who, no, day, what, qty, paid = "") => [who, no, day, later(day, 30), paid, what, qty, 10, qty * 10];
const total = (is) => is.rows.reduce((t, r) => t + r.cents, 0) / 100;

test("two columns that both come back: neither is chosen for them, the answer holds for both, and every week is right", async () => {
  const co = await company(), sent = [];
  for (let k = 0; k < 5; k++) {
    const w = week(k, (_k, i) => `C-10${i}`).map((x, i) => ({ ...x, row: [...x.row, `88${i}1`] }));
    sent.push(...w);
    await co.send(`week-${k}.csv`, csv([...SALES, "Ref", "No"], w.map((x) => x.row)), null, csv([...SALES, "Ref", "No"], sent.map((x) => x.row)));
    const is = await co.inputs();
    assert.deepEqual([is.rows.length, owedOf(is)], [sent.length, sent.filter((x) => !x.paid).reduce((t, x) => t + x.usd, 0)], `week ${k}`);
  }
  assert.equal(co.asked.length, 1, "asked once, of both");
  const { pick } = co.asked[0];
  assert.deepEqual([pick.also, pick.headings, pick.not.map((n) => n.heading), pick.examples.No], [{ invoice: "" }, ["Ref", "No"], ["Ref", "No"], ["8801", "8811", "8821"]]);
  assert.equal(pick.does, "Lines with a number you already have take the old line's place.");
});

test("the one column that holds over every file is chosen for them beside the one that doesn't", async () => {
  const co = await company();
  for (let k = 0; k < 2; k++) await co.send(`week-${k}.csv`, csv([...SALES, "Ref", "Number"], week(k, (_k, i) => `C-10${i}`).map((x, i) => [...x.row, `INV-${k * 10 + i + 700}`])), "Number");
  assert.deepEqual(co.asked.map((a) => a.pick.also), [{ invoice: "Number" }]);
  assert.deepEqual((await co.inputs()).rows.map((r) => r.invoice).slice(0, 5), ["INV-700", "INV-701", "INV-702", "INV-703", "INV-710"], "the first file's lines are read by it too");
});

test("a column wrongly said to be the number loses nothing: lines are asked about, and taking the answer back brings back all of it, dates paid too", async () => {
  const co = await company(), sent = [];
  for (let k = 0; k < 4; k++) {
    const w = week(k, (_k, i) => `C-10${i}`), text = csv([...SALES, "Ref"], w.map((x) => x.row));
    sent.push(...w);
    // the owner presses the wrong answer to everything: it is the number, and each line is the old one put right
    let r = await co.post({ file: { name: `week-${k}.csv`, text } });
    for (let n = 0; !r.data.moved && n < 4; n++) r = await co.post({ file: { name: `week-${k}.csv`, text, picks: { ...r.data.pick.picks, ...(r.data.pick.numbers ? { numbers: "yes", invoice: "Ref" } : {}), ...Object.fromEntries((r.data.pick.fixes ?? []).map((f) => [`fix_${f.line}`, "yes"])) } } });
    assert.equal(r.status, 200);
  }
  assert.equal((await co.inputs()).rows.length, 4, "as they said it: four invoices");
  const said = (await co.post({ number: { kind: "invoices", heading: "Ref", is: false } })).data.said;
  assert.match(said, /12 lines whose places were taken are back/);
  const is = await co.inputs(), truth = sent.reduce((t, x) => t + x.usd, 0);
  assert.deepEqual([is.rows.length, total(is), owedOf(is)], [16, truth, sent.filter((x) => !x.paid).reduce((t, x) => t + x.usd, 0)]);
  // and the other way again, as often as they like
  await co.post({ number: { kind: "invoices", heading: "Ref", is: true } });
  assert.equal((await co.inputs()).rows.length, 4);
  await co.post({ number: { kind: "invoices", heading: "Ref", is: false } });
  assert.deepEqual([(await co.inputs()).rows.length, total(await co.inputs())], [16, truth]);
});

test("an invoice under its own number again: the same day or within the week it is put right, farther off they are asked", async () => {
  for (const [away, asks] of [[0, 0], [7, 0], [8, 1], [56, 1], [190, 1]]) for (const same of [true, false]) {
    const co = await company(), day = later("2025-10-06", away);
    await co.send("a.csv", csv(CLEAR, [bill("Ash Mill", 101, "2025-10-04", "Bolt", 2), bill("Dell Works", 102, "2025-10-06", "Pin", 5), bill("Bay Cab", 103, "2025-10-08", "Nut", 3)]));
    const text = csv(CLEAR, [bill("Ash Mill", 201, later(day, 1), "Bolt", 4), bill("Dell Works", 102, day, "Pin", 3), bill("Bay Cab", 203, later(day, 2), "Nut", 6)]);
    const r = await co.post({ file: { name: "b.csv", text } }), fixes = r.data.pick?.fixes ?? [];
    assert.equal(fixes.length, asks, `${away} days`);
    if (asks) {
      assert.match(fixes[0].said, /^Dell Works, Pin, 102: you had \$50\.00 on Oct 6, 2025\. This file says \$30\.00 on .* Same one, or two\?$/);
      assert.equal((await co.post({ file: { name: "b.csv", text, picks: { [`fix_${fixes[0].line}`]: same ? "yes" : "no" } } })).status, 200);
    }
    const is = await co.inputs(), dell = is.rows.filter((x) => x.who === "Dell Works");
    assert.deepEqual(dell.map((x) => [x.cents, x.over?.row.cents]), asks && !same ? [[5000, undefined], [3000, undefined]] : [[3000, 5000]], `${away} days, ${same}`);
  }
});

test("last week's last invoice at the top of this week's file at another figure is asked about: put right, or its second line where the export was cut", async () => {
  const co = await company(), next = { name: "b.csv", text: csv(CLEAR, [bill("Dell Works", 103, "2026-05-08", "Pin", 3), bill("Bay Cab", 104, "2026-05-11", "Bolt", 4)]) };
  await co.send("a.csv", csv(CLEAR, [bill("Ash Mill", 101, "2026-05-04", "Bolt", 2), bill("Dell Works", 103, "2026-05-08", "Pin", 5)]));
  const asked = await co.post({ file: next });
  assert.deepEqual([asked.status, asked.data.pick.fixes.length, total(await co.inputs())], [422, 1, 70]);
  assert.equal((await co.post({ file: { ...next, picks: { fix_2: "no" } } })).status, 200);
  assert.equal(total(await co.inputs()), 140, "the invoice's second line: both count");
  await co.post({ take_out: { kind: "invoices" } });
  assert.equal((await co.post({ file: { ...next, picks: { fix_2: "yes" } } })).status, 200);
  assert.equal(total(await co.inputs()), 90, "put right: the old line is kept beside it");
  // the wrong file taken out again: the old figure is back
  await co.post({ take_out: { kind: "invoices" } });
  assert.deepEqual([total(await co.inputs()), (await co.inputs()).rows.some((r) => r.over)], [70, false]);
});

test("an invoice billed over two days, one of them paid, still owes the other", async () => {
  const co = await company();
  await co.send("a.csv", csv(CLEAR, [bill("Ash Mill", 101, "2026-05-04", "Bolt", 2, "2026-05-10"), bill("Bay Cab", 102, "2026-05-06", "Nut", 1, "2026-05-10"), bill("Bay Cab", 102, "2026-05-06", "Pin", 1)]));
  await co.send("b.csv", csv(CLEAR, [bill("Ash Mill", 101, "2026-05-12", "Nut", 4), bill("Bay Cab", 105, "2026-05-13", "Pin", 1, "2026-05-14")]));
  assert.equal(owedOf(await co.inputs()), 40);
});

test("one export read by one column a week and by another the next is one export: a week in both files counts once", async () => {
  // under No, a job four weeks long: alone each week holds, two weeks in one file don't, and Doc is read instead
  const co = await company(), what = (k, i) => `J-24${i},,INV-${1000 + k * 10 + i}`.split(",,"), one = (k) => week(k, () => "").map((x, i) => ({ ...x, row: [...x.row.slice(0, 8), ...what(k, i)] }));
  const head = [...SALES, "No", "Doc"], first = one(0), next = one(1);
  await co.send("week-0.csv", csv(head, first.map((x) => x.row)));
  assert.equal((await co.inputs()).rows[0].invoice, "J-240");
  await co.send("weeks-0-1.csv", csv(head, [...first, ...next].map((x) => x.row)));
  const { rows } = await co.inputs();
  assert.equal(co.asked.length, 0);
  assert.equal(rows.length, 8, "the first week is counted once");
  assert.ok(rows.every((r) => /^INV-/.test(r.invoice)), "every line is read by the column that holds");
});

test("and where neither column holds over the files, they are asked, and a week in both files still counts once", async () => {
  // under No, a job two weeks long, so weeks 1 and 2 are read by it; under Doc, numbers that start again every other week
  const co = await company(), head = [...SALES, "No", "Doc"];
  const one = (k) => week(k, () => "").map((x, i) => ({ ...x, row: [...x.row.slice(0, 8), `J-2${4 + Math.floor(k / 2)}${i}`, 500 + (k % 2) * 10 + i] })), [a, b, c] = [one(0), one(1), one(2)];
  await co.send("weeks-1-2.csv", csv(head, [...b, ...c].map((x) => x.row)));
  const all = [...a, ...b, ...c];
  await co.send("weeks-0-1.csv", csv(head, [...a, ...b].map((x) => x.row)), null, csv(head, all.map((x) => x.row)));
  const is = await co.inputs();
  assert.ok(co.asked.length, "a number that comes back is asked about");
  assert.equal(is.rows.length, 12, "the week in both files is counted once");
  assert.equal(total(is), all.reduce((t, x) => t + x.usd, 0));
});

test("a file read by a weaker column than the lines before it is read by theirs, with no question, and its page says so", async () => {
  // the last week of a job sent alone: No holds in that file, and not beside the weeks before, where Doc does
  const co = await company(), head = [...SALES, "No", "Doc"], one = (k) => week(k, () => "").map((x, i) => ({ ...x, row: [...x.row.slice(0, 8), `J-24${i}`, `INV-${1000 + k * 10 + i}`] }));
  await co.send("weeks-0-1.csv", csv(head, [...one(0), ...one(1)].map((x) => x.row)));
  await co.send("week-1.csv", csv(head, one(1).map((x) => x.row)));
  const { rows } = await co.inputs();
  assert.deepEqual([co.asked.length, rows.length], [0, 8]);
  assert.ok(rows.every((r) => /^INV-/.test(r.invoice)));
  const { html } = (await co.get(`?business=${encodeURIComponent("moved=latest")}`)).data;
  assert.match(html, /Doc is read as the invoice number/);
  assert.doesNotMatch(html, /No is read as the invoice number/);
});
