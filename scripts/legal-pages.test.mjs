// The terms and the privacy policy say what the card plan does, and carry nothing meant for the founder.
//
// The red team's rows on launch/v2 (29 Nov 2026): R28, the review notes at the top of both pages
// were public in the page source; R29, the terms gave no limit on the wait for the first call; R7
// and R8, the pages graded a price on customers who said no. Hagen's decisions of the same day: the
// privacy policy names Anthropic as a provider and says what it reads, names in bank and invoice
// lines are kept and disclosed, and bank and invoice files are deleted 30 days after cancelling.
// The review notes live in docs/offer/legal-review.md, which is never deployed (.vercelignore /docs).
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GOLIVE_DEADLINE_DAYS } from "../lib/checkout.js";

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

test("the terms give the wait for the first call in the checkout's own days", () => {
  const t = words(terms);
  assert.ok(t.includes(`If no sealed call reaches you within ${GOLIVE_DEADLINE_DAYS} days of checkout, nothing is ever charged and the plan ends.`));
  assert.ok(words(privacy).includes(`within ${GOLIVE_DEADLINE_DAYS} days of checkout, the card is never charged`));
  for (const day of t.matchAll(/(\d+) days of checkout/g)) assert.equal(Number(day[1]), GOLIVE_DEADLINE_DAYS);
  // the charge, in what happens, whatever Stripe does underneath
  for (const clause of [
    "Your card is saved at checkout, and nothing is charged that day.",
    "The first $1,000 is charged on the day your first sealed call is delivered to you.",
    "If you cancel before your first sealed call is delivered, nothing is charged.",
    "the next charge stops: the month already paid for runs to its end",
    "If a charge fails, it is tried again over the following days, and you are emailed. If it still fails, the plan ends and nothing more is charged.",
  ]) assert.ok(t.includes(clause), `the terms no longer say "${clause}"`);
});

test("a price is graded on what invoices show, on both pages", () => {
  for (const [name, page] of [["terms.html", terms], ["privacy.html", privacy]]) {
    const w = words(page);
    // (Managed Profit's month runs from "the day you said yes": that yes is the client's own)
    assert.doesNotMatch(w, /customers said yes|of them said yes|accepted or paid/i, `${name}: an invoice exists only for a job that was done`);
    assert.ok(w.includes("the price paid and the number of jobs done, before the raise and after it"), name);
  }
  // the card plan names no kind of grade the terms' own list does not hold
  assert.doesNotMatch(words(terms), /price realised|forecast check/i);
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
