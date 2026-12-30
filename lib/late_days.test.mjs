// How many days late an invoice is said to be: counted to the last day the file that says it is unpaid speaks for, and never to today
// (lib/past_due.js heldTo, lib/receivables_import.js). A print shop and a dairy supplier, made up here.
import assert from "node:assert/strict";
import { test } from "node:test";
import { assemble } from "./agent_store.js";
import { ask } from "./ask.js";
import { gapsOf } from "./map_gaps.js";
import { ontologyOf } from "./ontology.js";
import { dueSaid, lateSaid, owedBy } from "./past_due.js";
import { thingTop } from "./thing_top.js";
import { importReceivables, speaksTo } from "./receivables_import.js";

const D = (n) => new Date(Date.UTC(2026, 2, 2) + n * 86400000).toISOString().slice(0, 10);
const sale = (who, no, n, cents = 50000, more = {}) => ({ line: Number(no) + 1, who, when: D(n), what: "Work", code: "WORK", qty: 1, unitCents: cents, cents, invoice: String(no), ...more });
const csv = (rows, top = []) => [...top, "Invoice Date,Invoice No,Customer,Due Date,Open Balance", ...rows.map(([who, no, n, due, left]) => `${D(n)},${no},${who},${D(due)},${left}`)].join("\n");
const file = (kind, rows, at) => ({ kind, name: `${kind}.csv`, rows, at });
const lateIn = (inputs) => { const ont = ontologyOf(inputs); return Object.fromEntries(ont.things("customer").flatMap((c) => owedBy(ont, c._key).late.map((o) => [o.order, o.days_past_due]))); };

for (const [trade, who, other] of [["a print shop", "Alder Theatre", "Pine Clinic"], ["a dairy supplier", "Corner Bakery", "Hill School"]]) {
  const sales = [sale(who, 101, 0), sale(who, 102, 40), sale(other, 103, 60)];
  const open = [[who, 101, 0, 30, "500.00"], [who, 102, 40, 65, "500.00"], [other, 103, 60, 90, "500.00"]];

  test(`${trade}: an invoice that falls due after the last day in the files is not called late, whatever day it is today`, () => {
    const at = "2026-06-20T09:00:00Z", inputs = { ...assemble({ invoices: file("invoices", sales, at), receivables: file("receivables", importReceivables(csv(open)).rows, at) }), today: D(110) };
    assert.deepEqual(lateIn(inputs), { 101: 30 }, "the files end on day 60: 102 fell due on 65 and 103 on 90");
    const ont = ontologyOf(inputs);
    assert.deepEqual([ont.dueTo, ont.asOf], [D(60), D(60)]);
    assert.match(gapsOf({ inputs, ont, today: D(110) }).find((g) => g.kind === "unpaid").says, /^1 invoice, 30 days past due\. Not paid as of your files, which end May 1\.$/);
    const said = ask("who owes us past due", { inputs, ont, day: D(110) });
    assert.match([said.say].flat().map((p) => p?.t ?? p).join(""), /^\$500 is past due on 1 invoice/); assert.match(said.from, /^receivables\.csv, what was unpaid on May 1, 2026\. Days late are counted to that day\. The invoices are in invoices\.csv, /);
  });

  test(`${trade}: a list of open invoices dated later than the sales is counted to its own day`, () => {
    const at = "2026-06-20T09:00:00Z", list = importReceivables(csv(open, ["Open Invoices", `As of ${D(72)}`])).rows, inputs = { ...assemble({ invoices: file("invoices", sales, at), receivables: file("receivables", list, at) }), today: D(110) };
    assert.deepEqual(lateIn(inputs), { 101: 42, 102: 7 });
    assert.match(dueSaid(ontologyOf(inputs), (d) => d), new RegExp(`^Days late are counted to ${D(72)}, the last day your list of open invoices covers`));
  });

  test(`${trade}: sales that came after the list say nothing of whether what is on it was paid since`, () => {
    // the list was kept while the sales ran to day 60; a newer sales file then ran to day 95
    const list = speaksTo(importReceivables(csv(open.slice(0, 2))).rows, D(60)), newer = [...sales, sale(who, 104, 95, 50000, { from: { file: "newer.csv", line: 2 } })];
    for (const at of ["2026-06-20T10:00:00Z", "2026-07-20T10:00:00Z"]) {
      const inputs = { ...assemble({ invoices: file("invoices", newer, at), receivables: file("receivables", list, "2026-06-20T09:00:00Z") }), today: D(110) }, ont = ontologyOf(inputs);
      assert.deepEqual(lateIn(inputs), { 101: 30 }); assert.deepEqual([ont.dueTo, ont.asOf], [D(60), D(95)]);
      assert.match(gapsOf({ inputs, ont, today: D(110) }).find((g) => g.kind === "unpaid").says, /Not paid as of May 1, the last day on your list of open invoices\.$/);
      // every place that says days late says that day, and the file the money is read from
      const text = (x) => [x.say].flat().map((p) => p?.t ?? p).join("");
      for (const q of ["who owes me money", "who owes us past due"]) assert.match(ask(q, { inputs, ont, day: D(110) }).from, /^receivables\.csv, what was unpaid on May 1, 2026\. Days late are counted to that day\. The invoices are in invoices\.csv, .* up to Jun 5, 2026/);
      assert.match(text(ask("invoice 102", { inputs, ont, day: D(110) })), /It is not paid, due May 6, 2026\. That is as of May 1, 2026, the last day your list of open invoices covers\./);
      assert.match(thingTop(ont, ont, "order", ont.orderByNumber("102")._key), /As of May 1, 2026, the last day your list of open invoices covers\./);
      assert.match(lateSaid(ont, { of: "customer", where: [{ property: "days_past_due" }] }, (d) => d), new RegExp(`counted to ${D(60)}`)); assert.equal(lateSaid(ont, { of: "item" }, (d) => d), null);
    }
  });

  test(`${trade}: one who always pays at 31 days, and whose oldest has waited 25, is past due and not behind`, () => {
    const rows = [], open = (r) => ({ ...r, open: true, left: r.cents });
    for (let n = 0; n <= 126; n += 14) rows.push(sale(who, 200 + n, n, 50000, { due: D(n + 14), paid: D(n + 31) }), sale(other, 400 + n, n, 50000, { due: D(n + 14), paid: D(n + 12) }));
    rows.push(open(sale(who, 390, 140, 50000, { due: D(154) })), open(sale(who, 391, 160, 50000, { due: D(174) })), sale(other, 590, 165, 50000, { due: D(179), paid: D(165) }));
    const read = (more = []) => gapsOf({ inputs: { rows: [...rows, ...more], bills: [], setup: {}, today: D(190) }, today: D(190) }).find((x) => x.kind === "unpaid");
    // alone, and beside an old one with no due day on it: what is past its day is no older than they always take
    for (const g of [read(), read([open(sale(who, 189, 70))])]) {
      assert.equal(g.title, `${who} is past due`);
      assert.match(g.says, /^1 invoice, 11 days past due\. They usually take 31 days to pay, and none of these has waited longer than they have taken before\. By .*, when your files end, the oldest had waited 25 days and wasn't paid\./);
    }
    // left waiting well past what they take, they are behind
    assert.equal(read([open(sale(who, 189, 70, 50000, { due: D(84) }))]).title, `${who} is behind on paying you`);
  });
}
