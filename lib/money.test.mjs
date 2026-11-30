import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { moneyOnTable, readCustomers, readTyped, RULES, smsLink, mailLink, textFor } from "./money.js";

const file = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const YEAR = "scripts/fixtures/money/MADE-UP-jobber-like-year.csv";
const DEC1 = new Date("2026-12-01T12:00:00Z");

test("the made-up shop's year: who owes it, largest first, with each invoice and how old it is", () => {
  const read = readCustomers(file(YEAR));
  assert.deepEqual(read.columns, { customer: "Client name", date: "Issued date", total: "Total", owed: "Balance", status: "Status" });
  assert.deepEqual(read.notes, ["2 void, draft or declined invoices are left out."], "the void and the draft never count as owed");
  const m = moneyOnTable(read, { today: DEC1 });
  assert.equal(m.owed.length, 7);
  assert.equal(m.owedCents, 119300);
  assert.deepEqual(m.owed[0], { customer: "Made-up Customer 44", cents: 22000, oldest: "2026-03-06", days: 270,
    invoices: [{ line: m.owed[0].invoices[0].line, date: "2026-03-06", job: "Thermostat install", cents: 22000 }] });
  assert.deepEqual(m.owed.slice(0, 3).map((o) => o.oldest), ["2026-03-06", "2026-05-13", "2026-10-18"], "equal amounts: the oldest first");
  assert.ok(m.owed.some((o) => o.customer === "Made-up Customer 27" && o.cents === 12000), "a part-paid invoice counts what is left");
  assert.ok(m.owed.every((o, i) => i === 0 || m.owed[i - 1].cents >= o.cents), "largest first");
});

test("regulars who stopped coming: past one and a half times their own gap, with a year at their pace", () => {
  const m = moneyOnTable(readCustomers(file(YEAR)), { today: DEC1 });
  assert.deepEqual(m.quiet.map((q) => [q.customer, q.visits, q.last]), [
    ["Made-up Customer 14", 3, "2026-05-16"], ["Made-up Customer 12", 3, "2026-06-11"], ["Made-up Customer 10", 3, "2026-06-12"]]);
  for (const q of m.quiet) {
    assert.ok(q.since >= 1.5 * q.every && q.since >= 45, q.customer);
    assert.equal(q.yearCents, Math.round((q.perVisit * 365) / q.every));
  }
  assert.equal(m.quietCents, m.quiet.reduce((s, q) => s + q.yearCents, 0));
  // read a month after the file ends, the regulars still coming are never on the list
  assert.ok(!m.quiet.some((q) => /Customer 0[1-9]$/.test(q.customer)));
  assert.equal(RULES.quiet, m.rules.quiet);
});

test("every invoicing export reads: payments and credits skipped, paid invoices owe nothing", () => {
  for (const f of readdirSync(new URL("../scripts/fixtures/invoices/", import.meta.url)).filter((x) => x.endsWith(".csv"))) {
    const read = readCustomers(file(`scripts/fixtures/invoices/${f}`));
    assert.ok(read.rows.length >= 100, f);
    assert.equal(moneyOnTable(read, { today: new Date("2026-07-01T12:00:00Z") }).owedCents, 0, `${f}: all paid`);
    assert.ok(read.rows.every((r) => r.cents > 0), `${f}: no payment line read as an invoice`);
  }
  assert.throws(() => readCustomers("Date,Description,Amount\n2026-01-01,DEPOSIT,10.00\n"), /customer, a date and an amount/);
});

test("names and amounts typed on the call are money owed today", () => {
  const t = readTyped("Johnson 450\nLinda Ortiz $640 tune-up\nMrs. Patel, 1,200.50, roof leak\n\nnot a line", new Date("2026-12-01T12:00:00Z"));
  assert.deepEqual(t.rows.map((r) => [r.customer, r.cents, r.job, r.date]), [
    ["Johnson", 45000, null, "2026-12-01"], ["Linda Ortiz", 64000, "tune-up", "2026-12-01"], ["Mrs. Patel", 120050, "roof leak", "2026-12-01"]]);
  const m = moneyOnTable(t, { today: new Date("2026-12-01T12:00:00Z") });
  assert.equal(m.owedCents, 229050);
  assert.throws(() => readTyped("hello"), /Type one person a line/);
});

test("the texts: his voice, polite, the amount and the job; never a fee, a threat or a final notice", () => {
  const m = moneyOnTable(readCustomers(file(YEAR)), { today: DEC1 });
  const owe = textFor("owed", m.owed[0], { name: "Ray", business: "Ray's Air", payLink: "https://square.link/u/x" });
  assert.equal(owe, "Hi Made-up Customer 44, it's Ray from Ray's Air. Just a reminder about the $220 for the thermostat install on March 6. You can pay here: https://square.link/u/x Thank you!");
  assert.match(textFor("owed", { customer: "Linda Ortiz", cents: 64050, invoices: [] }, {}), /^Hi Linda, it's me\. Just a reminder about the \$640\.50\. Let me know the easiest way for you to pay\. Thank you!$/);
  const back = textFor("quiet", m.quiet[0], { name: "Ray" });
  assert.equal(back, "Hi Made-up Customer 14, it's Ray. It's been a while since your last maintenance visit in May. Want me to get you on the schedule? Just reply here.");
  for (const t of [owe, back, ...m.owed.map((o) => textFor("owed", o, {})), ...m.quiet.map((q) => textFor("quiet", q, {}))]) {
    assert.doesNotMatch(t, /late fee|final notice|collections?|legal|lawyer|overdue|past due|interest|penalt/i, t);
  }
  assert.match(smsLink(owe), /^sms:\?&body=Hi%20Made-up%20Customer%2044/);
  assert.match(mailLink(owe), /^mailto:\?subject=A%20quick%20note&body=Hi%20/);
});

test("/money reads on his phone and sends nothing: no request but the made-up example, the example labelled", () => {
  const page = file("money.html"), js = file("assets/money.js");
  assert.match(page, /<script type="module" src="\/assets\/money\.js"><\/script>/);
  assert.match(page, /Nothing in it is sent anywhere/);
  assert.deepEqual([...js.matchAll(/fetch\(([^)]*)\)/g)].map(([, a]) => a), ['"/assets/examples/MADE-UP-shop-invoices.csv"'], "the only request is the example file");
  assert.doesNotMatch(js, /XMLHttpRequest|sendBeacon|navigator\.sendBeacon|WebSocket/);
  assert.match(js, /An invented example|label/);
  assert.match(page, /<span class="label label-box">An invented example<\/span>/);
  assert.equal(file("assets/examples/MADE-UP-shop-invoices.csv"), file(YEAR), "the served example is the tested file");
  assert.doesNotMatch(page, /target="_blank"/);
});
