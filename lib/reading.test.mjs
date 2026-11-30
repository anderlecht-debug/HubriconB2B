import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { analyseStatement, readStatement } from "./bank.js";
import { applyWords, audit, buildReading, checkWords, sentences, wholeMonths } from "./reading.js";
import { renderReading } from "./reading_page.js";
import { recordAnswer, showReading } from "./reading_api.js";
import { blackBox } from "./black_box.js";
import { exampleHtml } from "../scripts/build-reading-example.mjs";

const read = (f) => readStatement(readFileSync(new URL(`../scripts/fixtures/bank/${f}`, import.meta.url), "utf8"));
const JULY = new Date("2026-07-01T12:00:00Z");
const chase = () => { const r = read("MADE-UP-chase-checking.csv"); return buildReading({ read: r, analysis: analyseStatement(r), today: JULY, owner: "Ray" }); };

test("the reading of the made-up A/C shop: one move this week, from his own lines, worth what the lines show", () => {
  const s = chase();
  assert.equal(s.statement.lines, 340);
  assert.equal(s.statement.months, 6);
  // the top move is the bill that went up the most a year, with every one of its charges under it
  assert.equal(s.top.title, "Lone Star Fleet Ins went from $612 to $668 a month in April.");
  assert.deepEqual(s.top.worth, { cents: 67200, text: "$672 a year", note: "if it stays there" });
  assert.match(s.top.move, /^Call Lone Star Fleet Ins\. Ask what changed: the price, or what the bill covers\./);
  assert.equal(s.top.lines.length, 6);
  assert.equal(s.top.lines.find((r) => r.mark).date, "2026-04-05", "the charge where it went up is marked");
  assert.ok(s.top.lines.every((r) => !/\d{6,}/.test(r.words)), "long numbers masked in every row");
});

test("May: short by what moved out, his savings left out, and the next three-payday month from his own paydays", () => {
  const short = chase().shows.find((f) => f.kind === "short");
  assert.equal(short.title, "May came up $7,458 short.");
  assert.equal(short.body, "May had three Gusto paydays, your biggest month at Acme HVAC Supply ($8,547) and your slowest deposits.");
  assert.match(short.ahead, /^The next month with three paydays is October 2026, if Gusto keeps paying every 2 weeks\./);
  assert.equal(short.move, "Put $4,120 aside before October.");
  assert.ok(short.why.some((t) => /savings is left out/.test(t)));
});

test("card deposits: what came in through Square and Stripe, and that their fee is on their own statements, never a rate", () => {
  const c = chase().shows.find((f) => f.kind === "cards");
  assert.equal(c.body, "$145,895 came in through Square and Stripe: $88 of every $100. They pay out after taking their fee from each payment, so that fee is on their own statements.");
  assert.doesNotMatch(JSON.stringify(c), /%\s*rate|overpay|hidden/i);
});

test("what the file cannot carry is held for Hagen, never said to the owner as an absence", () => {
  const s = chase();
  assert.deepEqual(s.held.map((h) => h.kind), ["season", "cushion", "card-rate", "price"]);
  const page = renderReading(s, { token: "x".repeat(32) });
  for (const h of s.held) assert.ok(!page.includes(h.why), `"${h.why}" stays off his page`);
  assert.doesNotMatch(page, /can't see|cannot see|we don't have|no data/i);
});

test("whole months only: a file that starts mid-month never compares its part months", () => {
  const r = readStatement("Date,Description,Amount\n2026-01-15,DEPOSIT,100.00\n2026-02-01,DEPOSIT,100.00\n2026-02-27,X,-5.00\n2026-03-10,DEPOSIT,100.00\n");
  assert.deepEqual(wholeMonths(r), ["2026-02"]);
});

test("the guard: wording may use only the numbers the code wrote, never a banned word or a season on 6 months", () => {
  const s = chase();
  assert.deepEqual(audit(s), [], "every sentence the code wrote passes");
  assert.deepEqual(checkWords("Lone Star raised you $56 a month in April.", s), [], "$56.00 said in whole dollars is the same figure");
  assert.match(checkWords("That is $9,999 a year.", s)[0], /"\$9,999" is not a number the reading computed/);
  assert.match(checkWords("You lost money in May.", s)[0], /"lost" is a word the page never uses/);
  assert.match(checkWords("Our AI read it.", s)[0], /"AI"/);
  assert.match(checkWords("Your slow season starts in May.", s)[0], /a season/);
  assert.match(checkWords("Seventeen bills went up.", s)[0], /"seventeen"/);
  assert.match(checkWords("Eleven bills went up.", s)[0], /"eleven"/);
  // laid over the code's sentences: kept only when it passes, the code's sentence stays otherwise
  const { snap, refused } = applyWords(s, { "short-month": { title: "May came up $7,458 short." }, [s.top.id]: { title: "It's $9,999 a year." } }, "Hagen");
  assert.equal(snap.shows.find((f) => f.id === "short-month").title, "May came up $7,458 short.");
  assert.equal(snap.top.title, s.top.title, "the refused wording never reaches the page");
  assert.equal(refused.length, 1);
  assert.deepEqual(snap.worded.map((w) => [w.id, w.key, w.by]), [["short-month", "title", "Hagen"]]);
  assert.deepEqual(audit(snap), []);
});

test("his page: the move at the top, two buttons, three depths, every row with its line; the example is labelled and inert", () => {
  const s = chase();
  const page = renderReading(s, { token: "t".repeat(32) });
  assert.match(page, /<h1>Ray, here's what your bank statement shows\.<\/h1>/);
  assert.match(page, /<p class="worth">\$672 a year<\/p>/);
  assert.match(page, /<form class="rd-btns" method="post" action="\/api\/reading">/);
  assert.match(page, /name="answer" value="yes">I'll do it<\/button>/);
  assert.equal((page.match(/<summary>Why we say this<\/summary>/g) ?? []).length, 1 + s.shows.length + s.more.length);
  assert.match(page, /Line 158: /);
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
  assert.doesNotMatch(page, /target="_blank"/, "nothing opens in a new tab");
  assert.doesNotMatch(page.match(/<title>[^<]*<\/title>/)[0], /\$/, "no figure in the title a link preview shows");
  const ex = exampleHtml();
  assert.match(ex, /<span class="label label-box">An invented example<\/span>/);
  assert.match(ex, /<button class="yes" type="button" disabled>/);
  assert.doesNotMatch(ex, /<form|<script>/, "the example posts nothing and runs nothing");
  // what a page says is escaped: a payee's own words can never become markup
  const evil = { ...s, top: { ...s.top, title: `<img src=x onerror=alert(1)>` } };
  assert.doesNotMatch(renderReading(evil, { token: "t".repeat(32) }), /<img src=x/);
});

test("the invented example on the site is what the code writes today", () => {
  assert.equal(readFileSync(new URL("../reading-example.html", import.meta.url), "utf8"), exampleHtml(), "run: node scripts/build-reading-example.mjs");
});

test("Hagen's black box: every finding's rule, every sentence's author, what was held and why, and the guard", () => {
  const { snap } = applyWords(chase(), { "short-month": { title: "May came up $7,458 short." } }, "Hagen");
  const box = blackBox(snap, { sha: "abc123" });
  assert.match(box, /<span class="ok">Passes\.<\/span>/);
  assert.match(box, /Hagen, checked by the guard/);
  const esc = (x) => x.replace(/'/g, "&#39;");
  for (const h of snap.held) assert.ok(box.includes(esc(h.why)), h.why);
  for (const f of [snap.top, ...snap.shows, ...snap.more]) assert.ok(box.includes(f.id), f.id);
  assert.match(box, /<code>abc123<\/code>/);
  assert.equal((box.match(/<tr><td><code>/g) ?? []).length, sentences(snap).length, "one row per sentence");
});

// ------------------------------------------------------------------ the link --
/** A database with two clients, each with a reading; tokens hashed as lib/token.js hashes them. */
function fakeDb() {
  const hash = (t) => createHash("sha256").update(t).digest("hex");
  const A = chase();
  const B = { ...chase(), owner: "Bo", top: { ...A.top, id: "rose-b", title: "MARKER-B went from $612 to $668 a month in April." } };
  B.figures = A.figures;
  const tokens = { [hash("A".repeat(32))]: { client_id: "client-a", purpose: "reading" }, [hash("B".repeat(32))]: { client_id: "client-b", purpose: "reading" }, [hash("U".repeat(32))]: { client_id: "client-a", purpose: "upload" } };
  const readings = [{ id: "r-a", client_id: "client-a", snapshot: A, approved_at: "2026-07-01" }, { id: "r-b", client_id: "client-b", snapshot: B, approved_at: "2026-07-01" }];
  const events = [];
  return {
    events,
    rpc: async (fn, args) => {
      const t = tokens[args.p_token_hash];
      if (fn === "validate_token_for") return { data: t && t.purpose === args.p_purpose ? [{ client_id: t.client_id, company_name: "x" }] : [], error: null };
      return { data: null, error: { code: "PGRST202" } };
    },
    from: (table) => {
      const q = { filters: [], table };
      const api = {
        select: () => api, order: () => api, limit: () => api, in: (k, v) => { q.filters.push((r) => v.includes(r[k])); return api; },
        eq: (k, v) => { q.filters.push((r) => r[k] === v); return api; },
        insert: async (row) => { events.push(row); return { error: null }; },
        then: (res) => res({ data: (table === "readings" ? readings : events).filter((r) => q.filters.every((f) => f(r))), error: null }),
      };
      return api;
    },
  };
}

test("the link opens only its own client's reading, only as a reading link, and records what he does", async () => {
  const db = fakeDb();
  const a = await (await showReading(db, "A".repeat(32))).text();
  assert.match(a, /Ray, here's what/);
  assert.ok(!a.includes("MARKER-B"), "client A's page never shows client B's reading");
  assert.match(await (await showReading(db, "B".repeat(32))).text(), /MARKER-B/);
  assert.equal((await showReading(db, "U".repeat(32))).status, 404, "an upload link never opens a reading");
  assert.equal((await showReading(db, "nope".repeat(8))).status, 404);
  const res = await showReading(db, "A".repeat(32));
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  // his answers: a known move only; the page then says Hagen has it
  const top = chase().top.id;
  assert.equal((await recordAnswer(db, "A".repeat(32), { finding: top, answer: "yes" })).status, 303);
  assert.equal((await recordAnswer(db, "A".repeat(32), { finding: "rose-b", answer: "yes" })).status, 400, "B's move is not on A's page");
  assert.equal((await recordAnswer(db, "A".repeat(32), { answer: "opened" })).status, 204);
  assert.equal((await recordAnswer(db, "A".repeat(32), { finding: top, answer: "maybe" })).status, 400);
  assert.deepEqual(db.events.map((e) => [e.client_id, e.kind, e.finding]), [["client-a", "yes", top], ["client-a", "opened", null]]);
  assert.match(await (await showReading(db, "A".repeat(32))).text(), /Hagen has it\. Your next statement checks it\./);
});

test("a reading whose sentences fail the guard is never served", async () => {
  const db = fakeDb();
  const bad = chase();
  bad.top.title = "You lost $9,999.";
  db.from = ((orig) => (t) => (t === "readings" ? { select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [{ id: "r", snapshot: bad }], error: null }) }) }) }) } : orig(t)))(db.from);
  assert.equal((await showReading(db, "A".repeat(32))).status, 503);
});
