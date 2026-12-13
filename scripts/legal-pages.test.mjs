// The terms and the privacy policy say what the card plan does, and carry nothing meant for the founder.
//
// The red team's rows on launch/v2 (29 Nov 2026): R28, the review notes at the top of both pages
// were public in the page source; R29, the terms gave no limit on the wait for the first call; R7
// and R8, the pages graded a price on customers who said no. Hagen's decisions of the same day: the
// privacy policy names Anthropic as a provider and says what it reads, names in bank and invoice
// lines are kept and disclosed, and bank and invoice files are deleted 30 days after cancelling.
// The review notes live in docs/offer/legal-review.md, which is never deployed (.vercelignore /docs).
// Task 10e (docs/build/SPEC.md section 14, 2026-12-04): the pages move to distributors. The card plan
// (since 2026-12-12, the founder: "one offer everywhere") charges the first $1,000 the day the client
// signs and keeps it, and charges a month after it $1,000 only once the moves Hubris made in that month
// prove $1,000 once graded (each over the 30 days after it), by day 75 after it began; three kinds of dollars count toward it (four
// until 2026-12-12, when hours saved on the ordering page left with ordering, Hagen: "Get rid of the whole ordering thing"), the buyers
// who order through the page are the distributor's data held for the distributor, and email sent on a
// client's behalf carries the client's postal address and an unsubscribe link.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const decode = (s) => s.replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");
const words = (s) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
const terms = read("terms.html");
const privacy = read("privacy.html");

test("neither page carries a note for the founder: its only comments are the build's markers", () => {
  for (const [name, page] of [["terms.html", terms], ["privacy.html", privacy]]) {
    for (const [, body] of page.matchAll(/<!--([\s\S]*?)-->/g)) {
      assert.match(body.trim(), /^\/?build:[a-z-]+$/, `${name} has a comment a visitor can read: ${body.trim().slice(0, 60)}`);
    }
    assert.doesNotMatch(page, /FOUNDER REVIEW|[Aa]ttorney|[Ll]egal advice/, `${name}: review notes belong in docs/offer/legal-review.md`);
  }
  assert.ok(read(".vercelignore").split("\n").includes("/docs"), "docs/ is never deployed");
});

test("the terms charge $1,000 at signing, then a month only once its moves prove $1,000, as the engine does", () => {
  const t = words(terms);
  assert.ok(words(privacy).includes("the first $1,000 the day you sign, then $1,000 for a month only once the moves made in it have proven $1,000 in sales or savings on your own numbers."));
  for (const page of [t, words(privacy)]) {
    assert.doesNotMatch(page, /\d+ days of checkout|first sealed call is delivered|14-day/, "the old 14-day rule is gone");
    assert.doesNotMatch(page, /nothing is charged that day|No money-back guarantee|Until then the card is never charged/,
      "the card saved at $0 is gone: the first month is charged at signing");
  }
  // the founder, 2026-12-12 ("one offer everywhere"): the money back of 6 December is gone from the card plan
  const card = words(terms.slice(terms.indexOf('<div class="panel">'), terms.indexOf("Managed Profit: only for")))
    + words(terms.slice(terms.indexOf('<h2 id="card-plan">')));
  assert.doesNotMatch(card.replace(/[^.]*Managed Profit[^.]*\./g, ""), /refunded in full, automatically|back in full|money back|\$1,000 back|day 75 at the latest|before \$1,000 is proven/i,
    "the card plan promises no refund");
  // the charge, in what happens, whatever Stripe does underneath (the founder, 2026-12-12)
  for (const clause of [
    "$1,000 to start, by card, charged the day you sign.",
    "After that, you only pay in a month Hubris has brought you $1,000 in sales or savings.",
    "The first $1,000 is charged the day you sign",
    "and your card is saved for the charges after it.",
    "It pays for your first month and starts the plan, and it is not refunded, except where the law requires it.",
    "Each month runs 30 days, the first from the day you sign.",
    "Each move Hubris makes is graded on your own numbers over the 30 days after it goes out (a price, over the 6 weeks after it).",
    "the card is charged $1,000 for that month on the day it is proven.",
    "A month whose moves don't prove $1,000 by day 75 after it began is not charged, ever. You do not have to ask.",
    "A call that lost money or could not be measured adds nothing. Delivering a call charges nothing.",
    "When you cancel, nothing more is ever charged, a month in progress or one not yet decided included, and your saved card is removed.",
    "If a charge fails, it is tried again over the following days, and you are emailed. If it still fails, the plan ends and nothing more is charged.",
  ]) assert.ok(t.includes(clause), `the terms no longer say "${clause}"`);
});

test("a price is graded on what invoices show, on both pages", () => {
  for (const [name, page] of [["terms.html", terms], ["privacy.html", privacy]]) {
    const w = words(page);
    // (Managed Profit's month runs from "the day you said yes": that yes is the client's own)
    assert.doesNotMatch(w, /customers said yes|of them said yes|accepted or paid/i, `${name}: an invoice exists only for a job that was done`);
    // R8: the window it compares, and that the season is in it; on the products the move repriced, in units bought
    assert.ok(w.includes("the price paid and the units bought in the 6 weeks after it goes out against the 6 weeks before it, with the season not taken out"), name);
  }
});

test("/your-data says what the privacy policy says about the files, AI processing and deletion (R24, N2)", () => {
  const yd = words(read("your-data.html")), p = words(privacy);
  // the same facts, in each page's words
  for (const [mine, theirs] of [
    ["we keep three things from each line: its date, its description and its amount", "we keep three things from each line: its date, its description and its amount"],
    ["masks every run of six or more digits to its last four", "masks every run of six or more digits in each description to its last four"],
    ["The rewrite is what reaches us; your original file stays on your computer.", "The rewrite is what reaches us; your original file stays on your computer."],
    ["a working copy of its lines sits on the founder's own computer with that call's notes, in a folder kept out of our code repository", "a working copy of them sits on the founder's own computer with that call's notes, in a folder kept out of our code repository"],
    ["Anthropic's Claude helps prepare your calls. It reads the dates, descriptions and amounts in the files you send", "Claude reads the dates, descriptions and amounts in the files you send"],
    ["The founder reviews every call before it is sent to you.", "The founder reviews every call before it is sent to you."],
    ["Bank statements and invoicing exports, and the founder's working copy of their lines, are deleted 30 days after you cancel, or at once if you ask.", "Bank statements and invoicing exports are deleted 30 days after you cancel, or at once if you ask"],
    ["An upload link sent when you check out on the card plan lasts a year; any other upload link expires after ninety days.", "A link sent when you check out on the card plan lasts a year; any other upload link expires after ninety days."],
  ]) {
    assert.ok(yd.includes(mine), `/your-data: "${mine}"`);
    assert.ok(p.includes(theirs), `/privacy: "${theirs}"`);
  }
  // what the privacy policy no longer says, /your-data does not say either
  assert.doesNotMatch(yd, /never sent to an AI provider|Raw reports to an AI provider|One database, one file store, and one person/i);
  assert.doesNotMatch(read("your-data.html"), /<span class="chip">Scheduling<\/span>/, "nothing is sent to a scheduler since 28 November 2026");
});

test("the list of grade kinds the terms point to holds every kind the engine writes (R9)", () => {
  // engine/src/hubricon_engine/grades.py KINDS is the one list; the Record prints its words
  const py = read("engine/src/hubricon_engine/grades.py");
  const kinds = [...py.match(/^KINDS: dict\[str, str\] = \{([\s\S]*?)^\}/m)[1].matchAll(/"[a-z_]+": "([a-z ]+)"/g)].map((m) => m[1]);
  assert.deepEqual(kinds, ["direct", "price realised", "forecast check", "isolated", "attributable", "unmeasurable"]);
  const block = words(read("scripts/blocks/attribution.html"));
  for (const kind of kinds) {
    const title = kind.charAt(0).toUpperCase() + kind.slice(1);
    assert.ok(block.includes(`${title}.`), `the attribution block names "${title}"`);
    assert.ok(words(terms).includes(`${title}.`), `the terms name "${title}"`);
  }
  // what each of the referee's two kinds measures, in grades.py's words
  assert.ok(block.includes("in the 6 weeks after the change against the 6 weeks before"));
  assert.ok(block.includes("The season is not taken out"));
  assert.ok(block.includes("Your own later numbers, set beside the sealed range"));
});

test("the privacy policy names Anthropic, says what it reads, and when bank and invoice files are deleted", () => {
  const p = words(privacy);
  assert.match(privacy, /<tr><td>Anthropic<\/td><td>Preparing your calls from the dates, descriptions and amounts in the files you send/);
  assert.match(privacy, /<h2 id="ai">3\. AI processing<\/h2>/);
  assert.doesNotMatch(p, /never sent to an AI provider/i, "Hagen, 29 Nov 2026: allow it, and say so");
  assert.ok(p.includes("The founder reviews every call before it is sent to you."));
  assert.ok(p.includes("Descriptions are stored as they appear in your file, names included."));
  assert.ok(p.includes("We use them only to match payees and jobs"));
  assert.ok(p.includes("Bank statements and invoicing exports are deleted 30 days after you cancel, or at once if you ask"));
  assert.ok(p.includes("The rewrite is what reaches us; your original file stays on your computer."));
  assert.ok(words(terms).includes("Your bank statements and invoicing exports are deleted 30 days after you cancel, or at once if you ask."));
});

test("the terms say what counts toward a month's $1,000, each kind graded by the Record's rules (task 10e)", () => {
  const t = words(terms);
  assert.match(terms, /<h3 id="card-counts">What counts toward a month's \$1,000<\/h3>/);
  // the founder, 2026-12-13: every dollar that counts is a sale or a saving, never profit, and the terms say which
  assert.ok(t.includes("What the moves Hubris made in a month have brought you in sales or savings decides whether that month is charged."));
  assert.ok(t.includes("None of it is profit after your costs: a sale counts as the sale."));
  // every kind lib/agent.js measure grades, each named sale or saving
  for (const [kind, what] of [["A tool you no longer pay for", "a saving"], ["A supplier's rise caught, or a rebate claimed", "a saving"],
    ["A drop that costs less", "a saving, or a fee you now charge"], ["A slow payer paying sooner", "a saving"],
    ["A price brought back in line", "sales"], ["An account won back, or an item bought again", "sales"], ["A product offered to an account", "sales"]]) {
    assert.ok(t.includes(`${kind} (${what}).`), `the terms no longer count "${kind}" as ${what}`);
  }
  // hours saved on the ordering page left with ordering (Hagen, 2026-12-12), and the engine counts them toward no month
  assert.ok(!/Hours saved|order entry|taking an order by hand/i.test(t), "hours saved on order entry count toward no month");
  assert.doesNotMatch(read("engine/src/hubricon_engine/golive.py"), /hours_saved\(/, "and the engine bills none");
  // the red team's four (2026-12-13), each as the code keeps it (lib/agent.js measure, lib/attack.js cautiousRate)
  assert.ok(t.includes("less what it might have bought anyway: how often, in your own past invoices, an account started buying a product most of your accounts buy with no note, times what accounts like it spend on it in a month."), "a cross-sell above its baseline");
  assert.ok(t.includes("Each rate and share above is taken at the top of its 90% range, so one read from only a few cases is taken high, and less is credited, never more: two times in your files that both ended with no order read as 57% of a usual month coming anyway, not 0%."), "the cautious end, said exactly");
  // the estimation scientist's cohort (2026-12-13): a month's notes of a kind together, never one by one, never below nothing
  assert.ok(t.includes("The notes of one kind made in a month (reminders, win-backs, notes about an item, offers) are counted together, never one by one"), "counted together");
  assert.ok(t.includes("a month of notes that did nothing is credited nothing nineteen times in twenty."));
  assert.ok(t.includes("A note to an account that is only late on its usual order is called with no dollar range, because most late orders come anyway, and counts at most that account's usual 30 days."), "a reminder has no range");
  assert.ok(t.includes("One line on your invoices counts toward one move only, the oldest, whatever kinds of move both are"), "once, across kinds");
  assert.ok(t.includes("On the products the move repriced, and no others: over the 6 weeks after it goes out, the new price less the price paid before, times the units bought, less the units that went away against the 6 weeks before, at the old price."), "a price on its own products, lost orders against it");
  // the held-back twin (Hagen, 2026-12-13: "Build it"), in plain words, with the house rule that turns it off
  assert.match(terms, /<h3 id="card-held-back">The accounts held back<\/h3>/);
  assert.ok(t.includes("about one in four of the accounts Hubris would write to"));
  assert.ok(t.includes("no note of any kind goes to it for 30 days, so you only pay for what beats them."));
  assert.ok(t.includes("the draw and every account held back are written on your Record"));
  assert.ok(t.includes("Once at least five accounts of a kind have been held back and measured, a win of that kind counts only above what they ordered with no note, taken at the cautious end."));
  assert.ok(t.includes("say so and we turn holding back off as one of your house rules."));
  assert.ok(t.includes("The fee is never a percentage of your revenue, of what a move makes or saves, or of your buyers' orders."));
  // a month's moves decide that month, by day 75 after it began; not proven by then, it is free
  assert.ok(t.includes("A move counts toward the month it goes out in, and only that month. It is graded over the 30 days after it goes out (a price, over the 6 weeks after it), so a month is decided once its moves are graded, and by day 75 after it began at the latest: proven by then, it is charged $1,000; not proven by then, it is free, and what its moves brought in or saved stays on your Record."));
});

test("the buyers who order through the page are the distributor's data, held for the distributor, on all three pages", () => {
  const t = words(terms), p = words(privacy), yd = words(read("your-data.html"));
  assert.ok(t.includes("Your buyers' names, contacts and orders are your data. We hold them for you, to run the ordering page and your moves, and use them for nothing else."));
  assert.ok(p.includes("Your buyers' names, contacts and orders are your data. We hold them as your service provider, to run the ordering page and your moves, and use them for nothing else"));
  assert.ok(yd.includes("Your buyers' names, contacts and orders are your data. We hold them for you"));
  for (const [name, w] of [["terms", t], ["privacy", p], ["your-data", yd]]) {
    assert.match(w, /never contact your buyers for ourselves/, `${name}: Hubricon never contacts a client's buyers for itself`);
  }
  // what a distributor's invoice export gives up, said plainly: the customer is kept, because Hubris needs it
  assert.match(privacy, /<h3 id="invoices">Distributors: your invoice export, bills and statement<\/h3>/);
  assert.ok(p.includes("From an invoice export we keep, for each line, the customer it was sold to, the product, the amount and the date"));
  assert.ok(yd.includes("From a distributor's invoice export we keep, for each line, the customer it was sold to, the product, the amount and the date"));
});

test("email sent on a client's behalf carries their postal address and an unsubscribe link, and the software sends no texts", () => {
  const t = words(terms), p = words(privacy), yd = words(read("your-data.html"));
  assert.ok(t.includes("Every such email carries your business's postal address and an unsubscribe link, and a buyer who unsubscribes gets no more of them."));
  assert.ok(p.includes("Every such email carries your business's postal address and an unsubscribe link."));
  assert.ok(yd.includes("carries your business's postal address and an unsubscribe link"));
  assert.ok(t.includes("Hubricon's software sends no text messages."));
  assert.ok(p.includes("Hubricon's software sends no text messages"));
  // the house rules' limit, as lib/outreach.js holds it
  assert.ok(t.includes("at most one message to any one buyer a week unless you set fewer, and never to your top accounts without a heads-up to you first"));
  assert.ok(p.includes("at most once a week to any one buyer unless you set fewer, and never to your top accounts without a heads-up to you first"));
});

test("leaving: the ordering links run 30 days, the tree waits 90, and the terms and the privacy policy agree", () => {
  const t = words(terms), p = words(privacy), yd = words(read("your-data.html"));
  assert.ok(t.includes("Your buyers' ordering links keep working for 30 days, then show your own phone number. Your tree stays as it was for 90 days"));
  assert.ok(p.includes("keep working for 30 days after you cancel, then show your own phone number instead of the page"));
  assert.ok(yd.includes("your buyers' ordering links keep working for 30 days, then show your own phone number"));
  for (const w of [p, yd]) assert.ok(w.includes("stay as they were for 90 days"));
  assert.ok(t.includes("Pause or cancel any time, online, under Your plan in your app, in two clicks, with no call"));
});
