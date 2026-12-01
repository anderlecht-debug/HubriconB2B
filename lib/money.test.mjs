import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { greeting, mergeReads, moneyOnTable, ONE_VISIT_DAYS, QUOTE_DAYS, QUOTE_RULE, QUOTES_ONLY, readCustomers, cleanFrom, readShare, readTyped, RULES, shareHash, shareText, smsLink, mailLink, textFor } from "./money.js";

const file = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const YEAR = "scripts/fixtures/money/MADE-UP-jobber-like-year.csv";
const QUOTES = "scripts/fixtures/money/MADE-UP-shop-quotes.csv";
const DEC1 = new Date("2026-12-01T12:00:00Z");
const csv = (head, rows) => `${head}\n${rows.join("\n")}\n`;
const table = (text, today = DEC1) => moneyOnTable(readCustomers(text), { today });

test("the made-up shop's year: who owes it past due, largest first, each with its invoice and how long past due", () => {
  const read = readCustomers(file(YEAR));
  assert.equal(read.columns.customer, "Client name");
  assert.equal(read.columns.owed, "Balance");
  assert.equal(read.owedKnown, true);
  assert.deepEqual(read.notes, ["2 void, draft or declined invoices are left out."], "the void and the draft never count as owed");
  const m = moneyOnTable(read, { today: DEC1 });
  assert.equal(m.owed.length, 7);
  assert.equal(m.owedCents, 119300);
  assert.deepEqual([m.owed[0].customer, m.owed[0].cents, m.owed[0].due, m.owed[0].days], ["Made-up Customer 44", 22000, "2026-03-20", 256]);
  assert.deepEqual(m.owed.slice(0, 3).map((o) => o.oldest), ["2026-03-06", "2026-05-13", "2026-10-18"], "equal amounts: the oldest first");
  assert.ok(m.owed.some((o) => o.customer === "Made-up Customer 27" && o.cents === 12000), "a part-paid invoice counts what is left");
});

test("regulars who stopped coming: counted to the file's end, past their own gaps, a year never more than they were billed", () => {
  const m = moneyOnTable(readCustomers(file(YEAR)), { today: DEC1 });
  assert.deepEqual(m.quiet.map((q) => [q.customer, q.visits, q.last]), [
    ["Made-up Customer 14", 3, "2026-05-16"], ["Made-up Customer 10", 3, "2026-06-12"], ["Made-up Customer 12", 3, "2026-06-11"]]);
  for (const q of m.quiet) assert.equal(q.yearCents, 44700, `${q.customer}: three $149 visits in the year, not a year at a guessed pace`);
  assert.equal(m.fileEnd, "2026-11-25", "the last invoice that billed anyone; the draft after it is left out");
  // read two years later, nobody new goes quiet: the count is to the file's end, never to today
  assert.deepEqual(moneyOnTable(readCustomers(file(YEAR)), { today: new Date("2028-12-01T12:00:00Z") }).quiet.map((q) => q.customer), m.quiet.map((q) => q.customer));
  assert.equal(RULES.quiet, m.rules.quiet);
});

test("red team: a job billed in parts is one visit; a winter break he took before is not quiet", () => {
  // a roofer's deposit, progress bill and final, a week apart, then nothing: one $15,000 job, not a weekly customer
  const roof = csv("Customer,Date,Total,Balance", ["Smith Roofing Job,2026-01-05,5000.00,0", "Smith Roofing Job,2026-01-12,5000.00,0", "Smith Roofing Job,2026-01-19,5000.00,0", "Other,2026-11-20,100.00,0"]);
  assert.deepEqual(table(roof).quiet, []);
  // a weekly lawn customer who stops each winter: a gap he has gone before is not him leaving
  const lawn = [];
  for (const y of ["2025", "2026"]) for (let w = 0; w < 30; w++) lawn.push(`Lee,${new Date(Date.UTC(+y, 2, 1 + 7 * w)).toISOString().slice(0, 10)},45.00,0`);
  lawn.push("Other,2026-12-20,100.00,0");
  assert.deepEqual(table(csv("Customer,Date,Total,Balance", lawn), new Date("2027-01-05")).quiet, []);
});

test("red team: line items count an invoice's balance once; part paid, credits and unapplied payments net", () => {
  // a line-item export repeats the balance on each line
  const lines = csv("Invoice #,Customer,Date,Item,Line Total,Balance Due", ["1001,Ann Lee,2026-01-05,Parts,300.00,500.00", "1001,Ann Lee,2026-01-05,Labor,200.00,500.00"]);
  assert.equal(table(lines).owedCents, 50000);
  // a part-paid invoice with no balance column: total less what was paid
  assert.equal(table(csv("Invoice Date,Customer Name,Amount Requested,Amount Paid,Status", ["2026-01-05,Bo Diaz,4500.00,4000.00,Partially paid"])).owedCents, 50000);
  // an A/R list with an unapplied payment and a credit: netted per customer
  const ar = csv("Date,Transaction type,Num,Name,Due date,Amount,Open balance", [
    "2026-01-05,Invoice,1,Cy Ray,2026-02-04,850.00,850.00", "2026-02-10,Payment,,Cy Ray,,-100.00,-100.00",
    "2026-01-07,Invoice,2,Di Fox,2026-02-06,200.00,200.00", "2026-01-20,Credit Memo,,Di Fox,,-200.00,-200.00"]);
  assert.deepEqual(table(ar).owed.map((o) => [o.customer, o.cents]), [["Cy Ray", 75000]], "QuickBooks' own total; Di Fox nets to $0");
});

test("red team: a reminder only past the due date; a file that cannot say what is owed says so", () => {
  const terms = csv("Customer,Invoice Date,Due Date,Total,Balance", ["Ann,2026-11-30,2026-12-30,800.00,800.00", "Bo,2026-10-01,2026-10-31,300.00,300.00"]);
  const m = table(terms);
  assert.deepEqual(m.owed.map((o) => o.customer), ["Bo"]);
  assert.deepEqual(m.notDue.map((o) => [o.customer, o.cents, o.due]), [["Ann", 80000, "2026-12-30"]], "billed yesterday on net-30: listed, never texted");
  // no due date: due 30 days after it was billed
  assert.deepEqual(table(csv("Customer,Date,Total,Balance", ["Ann,2026-11-20,100.00,100.00", "Bo,2026-10-20,100.00,100.00"])).owed.map((o) => o.customer), ["Bo"]);
  // the repo's ServiceTitan and Housecall shapes carry no balance and no unpaid status
  for (const f of ["MADE-UP-servicetitan-like-invoices.csv", "MADE-UP-housecall-like-jobs.csv"]) assert.equal(readCustomers(file(`scripts/fixtures/invoices/${f}`)).owedKnown, false, f);
  for (const f of ["MADE-UP-jobber-like-invoices.csv", "MADE-UP-square-like-invoices.csv", "MADE-UP-quickbooks-like-invoice-list.csv"]) assert.equal(readCustomers(file(`scripts/fixtures/invoices/${f}`)).owedKnown, true, f);
});

test("every invoicing export reads; a job-kind Type column is kept, an Outstanding balance column is read", () => {
  for (const f of readdirSync(new URL("../scripts/fixtures/invoices/", import.meta.url)).filter((x) => x.endsWith(".csv"))) {
    const read = readCustomers(file(`scripts/fixtures/invoices/${f}`));
    assert.ok(read.rows.length >= 100, f);
    assert.equal(moneyOnTable(read, { today: new Date("2026-07-01T12:00:00Z") }).owedCents, 0, `${f}: all paid`);
  }
  assert.equal(readCustomers(csv("Customer,Date,Type,Total,Balance", ["Ann,2026-01-05,Repair,200.00,200.00", "Bo,2026-01-06,Install,900.00,0"])).rows.length, 2);
  assert.equal(table(csv("Customer,Date,Total,Outstanding balance", ["Ann,2026-01-05,200.00,150.00"])).owedCents, 15000);
  assert.throws(() => readCustomers("Date,Description,Amount\n2026-01-01,DEPOSIT,10.00\n"), /customer, a date and an amount/);
});

test("names and amounts typed on the call: the last amount is what is owed, now; what it can't read, it names", () => {
  const t = readTyped("Johnson 450\nApt 12 Jones 300\n$450 Paul\nLinda Ortiz $640 tune-up\nMrs. Patel, 1,200.50, roof leak\n1.2k Smith\nhello", DEC1);
  assert.deepEqual(t.rows.map((r) => [r.customer, r.cents, r.job]), [
    ["Johnson", 45000, null], ["Apt 12 Jones", 30000, null], ["Paul", 45000, null], ["Linda Ortiz", 64000, "tune-up"], ["Mrs. Patel", 120050, "roof leak"]]);
  assert.deepEqual(t.unread, ["1.2k Smith", "hello"]);
  assert.equal(moneyOnTable(t, { today: DEC1 }).owedCents, 45000 + 30000 + 45000 + 64000 + 120050);
  assert.throws(() => readTyped("hello"), /Type one person a line/);
});

test("the texts: his voice, the right greeting, polite; never a fee, a threat or a final notice", () => {
  assert.deepEqual(["Smith, John", "Mr. and Mrs. Garcia", "ABC", "JOHN SMITH", "Acme Property Management LLC", "linda ortiz", ""].map(greeting),
    ["John", "Mr. and Mrs. Garcia", "there", "John", "there", "Linda", "there"]);
  const m = moneyOnTable(readCustomers(file(YEAR)), { today: DEC1 });
  const owe = textFor("owed", m.owed[0], { name: "Ray", business: "Ray's Air", payLink: "https://square.link/u/x" });
  assert.equal(owe, "Hi Made-up Customer 44, it's Ray from Ray's Air. Just a reminder about the $220 for the thermostat install on March 6. You can pay here: https://square.link/u/x Thank you!");
  assert.equal(textFor("owed", { customer: "Smith, John", cents: 64050, invoices: [] }, {}), "Hi John, it's me. Just a reminder about the $640.50. Let me know the easiest way for you to pay. Thank you!");
  assert.equal(textFor("quiet", m.quiet[0], { name: "Ray" }), "Hi Made-up Customer 14, it's Ray. It's been a while since your last maintenance visit in May. Want me to get you on the schedule? Just reply here.");
  assert.equal(textFor("quiet", { customer: "Ann Lee", last: "2026-01-09", job: null }, {}), "Hi Ann, it's me. It's been a while since we last saw you in January. Want me to get you on the schedule? Just reply here.");
  for (const t of [owe, ...m.owed.map((o) => textFor("owed", o, {})), ...m.quiet.map((q) => textFor("quiet", q, {}))]) {
    assert.doesNotMatch(t, /late fee|final notice|collections?|legal|lawyer|overdue|past due|interest|penalt/i, t);
  }
  assert.match(smsLink(owe), /^sms:\?&body=Hi%20Made-up%20Customer%2044/);
  assert.match(smsLink("hi", "(214) 555-0100"), /^sms:2145550100\?&body=hi$/, "his customer's number, when the file has one");
  assert.match(mailLink(owe), /^mailto:\?subject=A%20quick%20note&body=Hi%20/);
});

test("/money reads on his phone and sends nothing: no request but the made-up example, the example labelled", () => {
  const page = file("money.html"), js = file("assets/money.js");
  assert.match(page, /<script type="module" src="\/assets\/money\.js"><\/script>/);
  assert.match(page, /Nothing in them is sent anywhere/);
  assert.deepEqual([...js.matchAll(/fetch\(([^)]*)\)/g)].map(([, a]) => a), ['"/assets/examples/MADE-UP-shop-invoices.csv"', '"/assets/examples/MADE-UP-shop-quotes.csv"'], "the only requests are the example files");
  assert.doesNotMatch(js, /XMLHttpRequest|sendBeacon|WebSocket/);
  assert.match(page, /<span class="label label-box">An invented example<\/span>/);
  assert.equal(file("assets/examples/MADE-UP-shop-invoices.csv"), file(YEAR), "the served example is the tested file");
  assert.equal(file("assets/examples/MADE-UP-shop-quotes.csv"), file(QUOTES), "the served example quotes are the tested file");
  assert.doesNotMatch(page, /Jobber|QuickBooks|Housecall|ServiceTitan/, "no app named until a real export of it has been read");
  assert.doesNotMatch(js, /brings them back|Opened in Messages/, "no promise of a result; a tap is a tap");
  assert.doesNotMatch(page, /target="_blank"/);
  assert.match(js, /one customer under two spellings shows twice/, "he checks names before he sends");
});

test("a list typed on the call travels to the owner's phone inside the link's fragment, and opens as the same list", () => {
  // only the list travels: a sender's name, business or pay link is never carried (red team, 30 Nov 2026)
  const hash = shareHash({ typed: "Johnson 450\nLinda Ortiz $640 tune-up", from: "Ray at Ray Air", name: "Ray", business: "Ray's Air", payLink: "https://square.link.evil.example/x" });
  assert.match(hash, /^#s=[A-Za-z0-9_-]+$/, "after #, which a browser never sends to a server");
  assert.doesNotMatch(Buffer.from(hash.slice(3), "base64url").toString(), /square|evil|Ray's/);
  const back = readShare(hash);
  assert.deepEqual(back, { typed: "Johnson 450\nLinda Ortiz $640 tune-up", from: "Ray at Ray Air" });
  // what is sent is what arrives: the totals match, to the cent
  assert.equal(moneyOnTable(readTyped(back.typed, DEC1), { today: DEC1 }).owedCents, 45000 + 64000);
  // a list too long for one text is refused, never cut ("Jo 4500" must never arrive as "Jo 45")
  const long = Array.from({ length: 80 }, (_, i) => `Customer ${i} 4500`).join("\n");
  assert.throws(() => shareHash({ typed: long }), /too long for one text/);
  // not ours: nothing; ours but cut short on the way: said so
  for (const h of ["", "#x", "#money"]) assert.equal(readShare(h), null, h);
  for (const h of ["#s=", "#s=@@@", `#s=${Buffer.from("not json").toString("base64url")}`, hash.slice(0, 20)]) assert.deepEqual(readShare(h), { broken: true }, h);
  assert.equal(shareText("https://www.hubricon.com/money#s=x", "Hagen at Hubricon"), "Hagen at Hubricon: here's who owes you, with a text ready for each one. Tap a name to send it: https://www.hubricon.com/money#s=x");
  const js = file("assets/money.js"), page = file("money.html");
  assert.match(js, /readShare\(location\.hash\)/);
  assert.doesNotMatch(js, /fetch\([^)]*hash|fetch\([^)]*shared/, "the shared list is never sent anywhere");
  assert.doesNotMatch(js, /shared\.(name|business|payLink)/, "nothing from a link is filled into his own fields");
  assert.match(js, /shareHash\(\{ typed, from: from\(\) \}\)/);
  assert.match(page, /<b id="shared-by">A list typed for you\.<\/b> Check each name and amount before you send\./);
  assert.match(js, /This link arrived cut short/);
});

test("red team, second pass: a later credit nets, a Yes/No Paid column, a phone with an extension, names keep their capitals", () => {
  // A: a credit dated after the debt, with no Type column, still nets it to $0
  assert.deepEqual(table(csv("Customer,Date,Total,Balance", ["Lou Ng,2026-01-05,200.00,200.00", "Lou Ng,2026-02-05,-200.00,-200.00"])).owed, []);
  // B: a Paid column of Yes/No says paid or not; a date in it says nothing; a Paid status is $0 owed
  assert.deepEqual(table(csv("Customer,Date,Total,Paid", ["Ann,2026-01-05,600.00,Yes", "Bo,2026-01-05,300.00,No"])).owed.map((o) => [o.customer, o.cents]), [["Bo", 30000]]);
  assert.equal(table(csv("Customer,Date,Total,Paid,Status", ["Ann,2026-01-05,600.00,2026-01-09,Paid"])).owedCents, 0);
  // C: one US number or none
  assert.equal(smsLink("hi", "214-555-1234 x12"), "sms:?&body=hi");
  assert.equal(smsLink("hi", "214-555-1234 / 972-555-0000"), "sms:?&body=hi");
  assert.equal(smsLink("hi", "+1 (214) 555-1234"), "sms:2145551234?&body=hi");
  // D: names keep their own capitals; a sub-customer is a business
  assert.deepEqual(["McDonald", "DeShawn Lee", "Mary-Jane", "Acme Props:12 Elm St"].map(greeting), ["McDonald", "DeShawn", "Mary-Jane", "there"]);
  // E: a job column of job numbers names no job
  assert.equal(table(csv("Customer,Date,Job,Total,Balance", ["Ann,2026-10-01,#1,450.00,450.00"])).owed[0].invoices[0].job, null);
  // F: a phone number is never the amount; two unmarked numbers mid-line are not guessed at
  const t = readTyped("Johnson 450 214-555-1234\nRoom 101 Smith 75\nfoo 12 bar 30 baz", DEC1);
  assert.deepEqual(t.rows.map((r) => [r.customer, r.cents]), [["Johnson", 45000], ["Room 101 Smith", 7500]]);
  assert.deepEqual(t.unread, ["foo 12 bar 30 baz"]);
  // weekly service stays weekly: each bill a visit; a one-season file says it is under a year
  const lawn = [];
  for (let w = 0; w < 28; w++) lawn.push(`Lee,${new Date(Date.UTC(2026, 2, 1 + 7 * w)).toISOString().slice(0, 10)},45.00,0`);
  lawn.push("Other,2026-12-20,100.00,0");
  const m = table(csv("Customer,Date,Total,Balance", lawn), new Date("2027-01-05T12:00:00Z"));
  assert.deepEqual(m.quiet.map((q) => [q.customer, q.visits, q.every]), [["Lee", 28, 7]]);
  assert.equal(m.underAYear, true);
});

// ------------------------------------------------ quotes that didn't close (WORTH_1000.md, job 1) --
const quotesOf = (text, opts = {}, today = DEC1) => moneyOnTable(readCustomers(text, { needInvoices: false, ...opts }), { today });
/** No quote ever reaches money owed, regulars gone quiet, or an owed text. */
function neverOwed(m, quoteCents) {
  assert.equal(m.owed.length + m.notDue.length + m.quiet.length, 0, "a quote is never money owed, and never a visit");
  for (const o of m.owed) for (const c of quoteCents) assert.ok(!textFor("owed", o).includes(`$${(c / 100).toLocaleString("en-US")}`));
}

test("quotes: an estimates-only export with status Sent, Open or Awaiting response is the quotes list, and nothing on money owed", () => {
  const est = csv("Estimate #,Customer,Date,Title,Total,Status,Expires", [
    "1,Ann Lee,2026-08-14,New 3-ton system,8400.00,Sent,2026-09-14", "2,Bo Diaz,2026-07-01,New heat pump,7100.00,Open,", "3,Cy Ray,2026-09-02,Condenser,4600.00,Awaiting response,"]);
  // the connector and every caller that asks who owes him: told this is a quotes file, never shown a debt
  assert.throws(() => readCustomers(est), (err) => err.message === QUOTES_ONLY);
  const read = readCustomers(est, { needInvoices: false });
  assert.equal(read.quotesOnly, true);
  const m = moneyOnTable(read, { today: DEC1 });
  assert.deepEqual(m.quotes.map((q) => [q.customer, q.top, q.job]), [["Ann Lee", 840000, "New 3-ton system"], ["Bo Diaz", 710000, "New heat pump"], ["Cy Ray", 460000, "Condenser"]], "largest first");
  assert.equal(m.quotesCents, 840000 + 710000 + 460000);
  neverOwed(m, [840000, 710000, 460000]);
  // a Quote # header alone tells it too
  const q2 = csv("Quote #,Customer,Date,Total,Status", ["1,Ann Lee,2026-08-14,8400.00,Sent"]);
  assert.equal(quotesOf(q2).quotes.length, 1);
  // a file with no header to tell: read as invoices, as today, until he says it is his quotes
  const plain = csv("Customer,Date,Total,Status", ["Ann Lee,2026-08-14,8400.00,Sent"]);
  assert.equal(quotesOf(plain).quotes.length, 0);
  const mine = quotesOf(plain, { asQuotes: true });
  assert.deepEqual(mine.quotes.map((q) => q.customer), ["Ann Lee"]);
  neverOwed(mine, [840000]);
});

test("quotes: a Type column of Estimate, with or without invoices beside it, and an Estimate or Quote status inside an invoices export", () => {
  const typeOnly = csv("Customer,Date,Type,Total", ["Ann,2026-09-01,Estimate,7000.00", "Bo,2026-09-02,Estimate,300.00"]);
  assert.throws(() => readCustomers(typeOnly), (err) => err.message === QUOTES_ONLY, "quotes with only a Type column are never read as billed visits");
  const t = quotesOf(typeOnly);
  assert.deepEqual(t.quotes.map((q) => q.customer), ["Ann", "Bo"]);
  neverOwed(t, [700000, 30000]);
  const mixed = csv("Date,Type,Num,Name,Due date,Amount,Open balance", ["2026-09-01,Invoice,1,Cy Ray,2026-10-01,850.00,850.00", "2026-09-05,Estimate,2,Bo Diaz,,7200.00,7200.00"]);
  const mm = quotesOf(mixed);
  assert.deepEqual(mm.owed.map((o) => [o.customer, o.cents]), [["Cy Ray", 85000]]);
  assert.deepEqual(mm.quotes.map((q) => [q.customer, q.top]), [["Bo Diaz", 720000]]);
  const byStatus = csv("Customer,Date,Total,Balance,Status", ["Ann,2026-10-01,450.00,450.00,Sent", "Bo,2026-09-01,7200.00,7200.00,Estimate", "Cy,2026-09-02,300.00,0,Quote"]);
  const ms = quotesOf(byStatus);
  assert.deepEqual(ms.owed.map((o) => o.customer), ["Ann"], "the invoice Sent is owed; the estimate never is");
  assert.deepEqual(ms.quotes.map((q) => q.customer), ["Bo", "Cy"]);
  assert.deepEqual(readCustomers(byStatus).rows.map((r) => r.customer), ["Ann"], "what the connector reads is the invoice alone, as before");
});

test("quotes: closed, refused, drafts and year-old quotes are left off and counted; options are one line at their lowest; a later bill closes one", () => {
  const read = readCustomers(file(QUOTES), { needInvoices: false });
  assert.deepEqual(read.notes, ["Quotes left off: 2 that became a job, 2 declined or archived, 1 draft."]);
  const m = moneyOnTable(read, { today: DEC1 });
  assert.deepEqual(m.quotes.map((q) => [q.customer, q.cents, q.top, q.options]), [
    ["Made-up Customer 66", 1240000, 1240000, 1], ["Made-up Customer 62", 1180000, 1180000, 1], ["Made-up Customer 64", 690000, 980000, 2],
    ["Made-up Customer 70", 890000, 890000, 1], ["Made-up Customer 68", 760000, 760000, 1], ["Made-up Customer 63", 460000, 460000, 1]]);
  assert.equal(m.quotesCents, 1240000 + 1180000 + 690000 + 890000 + 760000 + 460000, "two options count once, at the lower: he closes one of them");
  assert.deepEqual(m.quotesLeft, { closed: 0, old: 1 }, "the quote from Nov 10, 2025 is over a year old");
  // a customer billed after the quote for a quarter of it, or for a system install, likely closed it; a tune-up does not
  const both = mergeReads([readCustomers(csv("Customer,Date,Job,Total,Balance", [
    "Ann,2026-09-20,Deposit,2000.00,0", "Bo,2026-09-20,New system install,900.00,0", "Cy,2026-09-20,Tune-up,149.00,0"])),
  readCustomers(csv("Quote #,Customer,Date,Total,Status", ["1,Ann,2026-09-01,7000.00,Sent", "2,Bo,2026-09-01,7000.00,Sent", "3,Cy,2026-09-01,7000.00,Sent"]), { needInvoices: false })]);
  const b = moneyOnTable(both, { today: DEC1 });
  assert.deepEqual(b.quotes.map((q) => q.customer), ["Cy"]);
  assert.deepEqual(b.quotesLeft, { closed: 2, old: 0 });
  assert.match(QUOTE_RULE, /never money owed/);
  assert.match(QUOTE_RULE, /in the last year .* within three weeks of each other/, "the rule in words, true to the numbers it uses");
  assert.deepEqual([QUOTE_DAYS, ONE_VISIT_DAYS], [365, 21]);
});

test("quotes typed on the call: a line with quote, quoted, estimate or bid on it, or the quotes box, is a quote and never owed", () => {
  const t = readTyped("Johnson 450\nGarcia 7200 quote\nquoted: Lee 6,500 new system\nPatel $9,100 bid", DEC1, { needOwed: false });
  assert.deepEqual(t.rows.map((r) => [r.customer, r.cents]), [["Johnson", 45000]]);
  assert.deepEqual(t.quotes.map((q) => [q.customer, q.cents, q.job]), [["Garcia", 720000, null], ["Lee", 650000, "new system"], ["Patel", 910000, null]]);
  const m = moneyOnTable(t, { today: DEC1 });
  assert.equal(m.owedCents, 45000);
  assert.deepEqual(m.owed.map((o) => o.customer), ["Johnson"]);
  assert.deepEqual(m.quotes.map((q) => q.customer), ["Patel", "Garcia", "Lee"]);
  // the quotes box: every line a quote, no word needed
  assert.deepEqual(readTyped("Garcia 7200\nLee 6500", DEC1, { kind: "quote", needOwed: false }).quotes.map((q) => q.customer), ["Garcia", "Lee"]);
  // asked who owes him, a list of quotes alone is told so, never shown as owed
  assert.throws(() => readTyped("Garcia 7200 quote", DEC1), /a quote is not money owed/);
  assert.throws(() => readTyped("hello", DEC1, { needOwed: false }), /Type one person a line/);
});

test("the quote text: his voice, a check-in with no price, no deadline, no discount", () => {
  const m = moneyOnTable(readCustomers(file(QUOTES), { needInvoices: false }), { today: DEC1 });
  assert.equal(textFor("quote", m.quotes[0], { name: "Ray", business: "Ray's Air" }),
    "Hi Made-up Customer 66, it's Ray from Ray's Air. I wanted to check in on the quote I gave you in July for the new 5-ton system. Any questions I can answer? Just reply here.");
  assert.equal(textFor("quote", m.quotes[2], {}), "Hi Made-up Customer 64, it's me. I wanted to check in on the options I quoted you in June. Any questions I can answer? Just reply here.");
  assert.equal(textFor("quote", { customer: "Bo Diaz", date: "2025-12-20", days: 346, options: 1, job: "Estimate #1042" }, {}),
    "Hi Bo, it's me. I wanted to check in on the quote I gave you in December 2025. Any questions I can answer? Just reply here.", "a reference number is not a job; an old month carries its year");
  const typed = moneyOnTable(readTyped("Garcia 7200 quote", DEC1, { needOwed: false }), { today: DEC1 }).quotes[0];
  assert.equal(textFor("quote", typed, {}), "Hi Garcia, it's me. I wanted to check in on the quote I gave you. Any questions I can answer? Just reply here.");
  for (const q of m.quotes) {
    const t = textFor("quote", q, { name: "Ray", payLink: "https://square.link/u/x" });
    assert.doesNotMatch(t, /\$|\d{3,}|square\.link|expire|deadline|today only|last chance|discount|% off|price (?:goes|is going) up|reminder/i, t);
  }
});

test("the quotes list rides the call link as typed, and the text that carries it says so", () => {
  const typed = "Johnson 450\nGarcia 7200 quote";
  const back = readShare(shareHash({ typed, from: "Hagen at Hubricon" }));
  const m = moneyOnTable(readTyped(back.typed, DEC1, { needOwed: false }), { today: DEC1 });
  assert.deepEqual([m.owedCents, m.quotesCents], [45000, 720000]);
  assert.equal(shareText("https://www.hubricon.com/money#s=x", "Hagen at Hubricon", { quotes: true }),
    "Hagen at Hubricon: here's who owes you and the quotes to check in on, with a text ready for each one. Tap a name to send it: https://www.hubricon.com/money#s=x");
  const js = file("assets/money.js");
  assert.ok(js.includes("(QUOTE_WORD.test(l) ? l : `${l} quote`)"), "a line from the quotes box carries its word into the link");
  assert.match(js, /needOwed: false/);
});

test("red team on the quotes list (1 Dec 2026): a quote's header never turns Sent into owed; a quote's own status words; a job-kind Type stays a job", () => {
  // A: a quotes export that also names an invoice number: Sent is never owed
  const a = readCustomers(csv("Estimate #,Customer,Date,Total,Status,Invoice #", ["1,Ann Lee,2026-08-14,8400.00,Sent,"]), { needInvoices: false });
  assert.equal(a.owedKnown, false);
  assert.deepEqual(moneyOnTable(a, { today: DEC1 }).owed, []);
  // B: no quote-only header, but statuses only a quote carries, and nothing paid: his quotes
  const b = quotesOf(csv("Client name,Created date,Total,Status", ["Ann Lee,2026-08-14,8400.00,Sent", "Cy Ray,2026-09-02,4600.00,Awaiting response", "Di Fox,2026-09-03,6100.00,Approved"]));
  assert.deepEqual(b.quotes.map((q) => q.customer), ["Ann Lee", "Cy Ray"]);
  neverOwed(b, [840000, 460000]);
  // round 2: an invoices file with an Approved line among Overdue ones stays invoices, with or without a due date
  for (const f of [csv("Customer,Date,Total,Status", ["Ann,2026-09-01,450.00,Overdue", "Bo,2026-09-02,300.00,Approved"]), csv("Customer,Date,Due date,Total,Status", ["Ann,2026-09-01,2026-10-01,450.00,Overdue", "Bo,2026-09-02,2026-10-02,300.00,Approved"])]) {
    const r = quotesOf(f);
    assert.deepEqual([r.owed.map((o) => [o.customer, o.cents]), r.quotes.length], [[["Ann", 45000]], 0]);
    assert.doesNotThrow(() => readCustomers(f), "the connector still reads it as invoices");
  }
  // C: a Type column of job kinds, one of them a billed estimate visit: still a billed visit, still owed
  const c = table(csv("Customer,Date,Type,Total,Balance", ["Ann,2026-09-01,Repair,200.00,0", "Bo,2026-09-02,Estimate,89.00,89.00"]));
  assert.deepEqual(c.owed.map((o) => [o.customer, o.cents]), [["Bo", 8900]]);
  assert.deepEqual(c.quotes, []);
  // D: plurals and "est" mark a typed quote too
  const d = readTyped("Garcia 7200 quotes\nSmith 300 est\nLee 6500 estimates\nPatel 9100 bids\nJohnson 450", DEC1, { needOwed: false });
  assert.deepEqual(d.rows.map((r) => r.customer), ["Johnson"]);
  assert.deepEqual(d.quotes.map((q) => q.customer), ["Garcia", "Smith", "Lee", "Patel"]);
  // E: a link that carries quotes alone says so, and never that someone owes him
  assert.equal(shareText("https://www.hubricon.com/money#s=x", "Hagen at Hubricon", { quotes: true, owed: false }),
    "Hagen at Hubricon: here's the quotes to check in on, with a text ready for each one. Tap a name to send it: https://www.hubricon.com/money#s=x");
  // J: a job column of quote numbers names no job
  assert.equal(quotesOf(csv("Quote #,Customer,Date,Job,Total,Status", ["1,Ann,2026-09-01,#1042,7000.00,Sent"])).quotes[0].job, null);
});

test("a link not made from Hagen's call view never says Hagen typed it", () => {
  const js = file("assets/money.js"), page = file("money.html");
  // no name typed: no default signature, and a link that carries none opens as "someone", never as Hagen
  assert.throws(() => shareText("https://www.hubricon.com/money#s=x"), /Type your name first/);
  assert.throws(() => shareText("https://www.hubricon.com/money#s=x", "   "), /Type your name first/);
  assert.deepEqual(readShare(shareHash({ typed: "Johnson 450" })), { typed: "Johnson 450", from: "" });
  // the name is the sender's own, trimmed and capped
  assert.equal(cleanFrom("  Ray \n at   Ray Air "), "Ray at Ray Air");
  assert.equal(cleanFrom("x".repeat(90)).length, 40);
  // the page and script never print "Hagen" on their own: the name is read from the link
  assert.doesNotMatch(page, /Typed by Hagen|Hagen at Hubricon/);
  assert.doesNotMatch(js, /Hagen/);
  assert.match(js, /The text that sent you here is signed \$\{shared\.from\}\./);
  assert.doesNotMatch(js + page, /on your call|on a call/);
  // the share box is hidden until /money#call, so an owner who opens /money never sees Hagen's tool
  assert.match(page, /<details id="share" hidden>/);
  assert.match(js, /location\.hash === "#call"/);
});
