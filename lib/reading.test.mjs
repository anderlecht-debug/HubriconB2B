import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { analyseStatement, readStatement } from "./bank.js";
import { applyWords, audit, buildReading, checkWords, cleanName, sentences, wholeMonths } from "./reading.js";
import { resolveTokenFor } from "./token.js";
import { renderReading } from "./reading_page.js";
import { fingerprint, recordAnswer, showReading } from "./reading_api.js";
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

test("May: more went out than came in, his own moves left out, and the next three-payday month from his own paydays", () => {
  const short = chase().shows.find((f) => f.kind === "short");
  // never "short": the balance never went below zero that month (red team, row 1)
  assert.equal(short.title, "In May, $7,458 more went out than came in.");
  assert.equal(short.body, "May had three Gusto paydays, your biggest month at Acme HVAC Supply ($8,547) and your slowest deposits.");
  assert.match(short.ahead, /^The next month with three paydays is October 2026, if Gusto keeps paying every 2 weeks\./);
  assert.equal(short.move, "Put $4,120 aside before October.");
  assert.ok(short.why.some((t) => /your own accounts is left out/.test(t)));
  for (const t of [short.title, short.body, short.ahead, short.move, ...short.why]) assert.doesNotMatch(t, /\bshort\b/);
  // read on Oct 20, October is under way: the next one is April (red team, row 6)
  const r = read("MADE-UP-chase-checking.csv");
  const oct = buildReading({ read: r, analysis: analyseStatement(r), today: new Date("2026-10-20T12:00:00Z") });
  assert.equal([oct.top, ...oct.shows].find((f) => f.kind === "short").move, "Put $4,120 aside before April.");
});

test("card deposits: what came in through Square and Stripe, and that their fee is on their own statements, never a rate", () => {
  const c = chase().shows.find((f) => f.kind === "cards");
  assert.equal(c.title, "Most of your money comes in through Square and Stripe.");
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

test("the guard: each finding's wording may use only that finding's own figures and dates; no promise, no charge, no claim about who read it", () => {
  const s = chase();
  const top = s.top.id;
  const no = (w, id = top) => checkWords(w, s, id);
  assert.deepEqual(audit(s), [], "every sentence the code wrote passes");
  assert.deepEqual(no("Lone Star raised you $56 a month in April."), [], "$56.00 said in whole dollars is the same figure");
  assert.match(no("That is $9,999 a year.")[0], /"\$9,999" is not a number this finding computed/);
  assert.match(no("It went up $8,547.")[0], /"\$8,547"/, "a real figure from another finding is not this one's");
  assert.match(no("On April 9 it went up.")[0], /"April 9" is not a date this finding shows/, "a day is a date, never a figure");
  // the red team's sentences (30 Nov 2026): every one refused
  for (const w of ["Hagen read every line of your statement himself.", "Hubricon is not a computer program.", "You are losing money.",
    "They overcharge you.", "That is 9 percent.", "A third of it.", "Your bill doubled.", "Your bill tripled.", "You will get it back.",
    "This saves you money.", "Our AI read it.", "Seventeen bills went up.", "You lost money in May."]) {
    assert.ok(no(w).length, `refused: ${w}`);
  }
  assert.match(no("Your slow season starts in May.", "short-month").join(), /a season/);
  // laid over the code's sentences: kept only when it passes on its own finding; the code's sentence stays otherwise
  const { snap, refused } = applyWords(s, { "short-month": { title: "May: $7,458 more went out than came in." }, [top]: { title: "It's $9,999 a year." }, nope: { title: "x" } }, "Hagen");
  assert.equal(snap.shows.find((f) => f.id === "short-month").title, "May: $7,458 more went out than came in.");
  assert.equal(snap.top.title, s.top.title, "the refused wording never reaches the page");
  assert.deepEqual(refused.map((r) => r.id), ["nope", top]);
  assert.deepEqual(snap.worded.map((w) => [w.id, w.key, w.by]), [["short-month", "title", "Hagen"]]);
  assert.deepEqual(audit(snap), [], "a kept wording never widens what its finding may say");
  assert.deepEqual(snap.top.figures, s.top.figures);
});

test("red team rows 4, 5, 7, 8 and 18: a card statement is refused; payroll, the swing and payee names say only what is so", () => {
  assert.throws(() => { const r = read("MADE-UP-capital-one-card.csv"); buildReading({ read: r, analysis: analyseStatement(r), today: JULY }); }, /card statement/);
  const s = chase();
  const all = [s.top, ...s.shows, ...s.more];
  const pay = all.find((f) => f.kind === "payroll");
  assert.equal(pay.body, "$4,120 every 2 weeks, the same each payday.");
  assert.deepEqual(pay.why, ["Each payday is the same in a slow month as a busy one."]);
  const swing = all.find((f) => f.kind === "swing");
  assert.equal(swing.math[0], "$33,875.50 − $21,286.49 = $12,589.01.", "cents first, then rounded");
  assert.equal(swing.title, "Your best month brought in $12,589 more than your slowest.");
  assert.match(swing.why[0], /^Over the same months, money out ran from \$[\d,]+ to \$[\d,]+ a month\.$/);
  assert.equal(all.find((f) => f.kind === "supply").why[0], "Only Gusto got more of your money.");
  for (const f of ["MADE-UP-credit-union-checking.csv", "MADE-UP-wells-fargo-checking.csv"]) {
    const r = read(f);
    const x = buildReading({ read: r, analysis: analyseStatement(r), today: JULY });
    assert.match(x.top.move, /^Call Lone Star Fleet Ins\. /, `${f}: ${x.top.move}`);
  }
  assert.equal(cleanName("Lone Star Fleet Ins Ins Prem"), "Lone Star Fleet Ins");
});

test("his page: the move at the top, two buttons, three depths, every row with its line; the example is labelled and inert", () => {
  const s = chase();
  const page = renderReading(s, { token: "t".repeat(32) });
  assert.match(page, /<h1>Ray, here's what your bank statement shows\.<\/h1>/);
  assert.match(page, /<p class="worth">\$672 a year<\/p>/);
  assert.match(page, /<form class="rd-btns" method="post" action="\/api\/reading">/);
  assert.match(page, /name="answer" value="yes">I'll do it<\/button>/);
  assert.equal((page.match(/<summary>Why we say this<\/summary>/g) ?? []).length, 1 + s.shows.length + s.more.length);
  assert.match(page, /<summary>Line 158 of your statement<\/summary>/, "date and amount first, the bank's words one tap down");
  assert.doesNotMatch(page, /None in this statement|Expected, not a bill|Checked by Hagen/);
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
  const { snap } = applyWords(chase(), { "short-month": { title: "May: $7,458 more went out than came in." } }, "Hagen");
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
  const tokens = { [hash("A".repeat(32))]: { client_id: "client-a", purpose: "reading" }, [hash("B".repeat(32))]: { client_id: "client-b", purpose: "reading" }, [hash("U".repeat(32))]: { client_id: "client-a", purpose: "upload" } };
  const readings = [{ id: "r-a", client_id: "client-a", snapshot: A, sha256: fingerprint(A), approved_at: "2026-07-01" },
    { id: "r-b", client_id: "client-b", snapshot: B, sha256: fingerprint(B), approved_at: "2026-07-01" }];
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
  assert.match(await (await showReading(db, "A".repeat(32))).text(), /Hagen has it\. Send him your next statement and he'll check it\./);
  // before its migration, a reading link never falls back to the old resolver, which knows upload links only
  const old = { rpc: async (fn) => (fn === "validate_token_for" ? { data: null, error: { code: "PGRST202" } } : { data: [{ client_id: "client-a" }], error: null }) };
  assert.equal(await resolveTokenFor(old, "A".repeat(32), "reading"), null);
  assert.deepEqual(await resolveTokenFor(old, "A".repeat(32), "upload"), { client_id: "client-a" });
});

test("a reading is never served when its sentences fail the guard, its row changed after publishing, or a finding was never sealed", async () => {
  const serve = async (row) => {
    const db = fakeDb();
    db.from = ((orig) => (t) => (t === "readings" ? { select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [row], error: null }) }) }) }) } : orig(t)))(db.from);
    return (await showReading(db, "A".repeat(32))).status;
  };
  const bad = chase();
  bad.top.title = "You lost $9,999.";
  assert.equal(await serve({ id: "r", snapshot: bad, sha256: fingerprint(bad) }), 503, "a banned word and a number no finding computed");
  const good = chase();
  assert.equal(await serve({ id: "r", snapshot: good, sha256: fingerprint(good) }), 200);
  // keys reordered (as the database stores jsonb) keep the fingerprint; a changed word does not (red team, N5)
  const flip = (v) => (Array.isArray(v) ? v.map(flip) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).reverse().map((k) => [k, flip(v[k])])) : v);
  const reordered = flip(good);
  assert.equal(fingerprint(reordered), fingerprint(good));
  const edited = structuredClone(good);
  edited.top.move = "Call Lone Star Fleet Ins.";
  assert.equal(await serve({ id: "r", snapshot: edited, sha256: fingerprint(good) }), 503, "edited after it was published");
  const unsealed = structuredClone(good);
  delete unsealed.top.figures;
  assert.equal(await serve({ id: "r", snapshot: unsealed, sha256: fingerprint(unsealed) }), 503, "figures are never re-derived from the text");
});

test("red team, second pass: staff and bots, short and negative, fifths, a date with a percent, a varying weekly payment", () => {
  const s = chase();
  for (const w of ["Read by Hubricon's staff.", "Hubricon is not a bot.", "They are ripping you off.", "They raised you without asking.",
    "You're short on cash.", "Your account went negative in May.", "Nearly a fifth of it.", "Since Jan 30% more."]) {
    assert.ok(checkWords(w, s, s.top.id).length, `refused: ${w}`);
  }
  // the swing's two months subtract, in cents, to the headline (N4)
  const swing = [...s.shows, ...s.more].find((f) => f.kind === "swing");
  assert.equal(swing.body, "January: $33,875.50. May: $21,286.49.");
  // a payment that repeats at varying amounts says its range (N6); names as a person says them
  const zelle = ["Date,Description,Amount"];
  [39000, 42000, 50000, 41000, 45000, 42000, 40000, 47000].forEach((c, i) => zelle.push(`2026-0${1 + Math.floor(i / 4)}-${String(3 + 7 * (i % 4)).padStart(2, "0")},Zelle Payment To Juan Garcia,-${(c / 100).toFixed(2)}`));
  zelle.push("2026-01-01,DEPOSIT,9000.00", "2026-02-27,DEPOSIT,9000.00");
  const r = readStatement(`${zelle.join("\n")}\n`);
  const z = buildReading({ read: r, analysis: analyseStatement(r), today: JULY });
  const row = z.everything.flatMap((x) => x.rows).find((x) => /Juan Garcia/.test(x.what));
  assert.match(row.amount, /^\$390\.00 to \$500\.00 every week$/);
  for (const sec of chase().everything) for (const x of sec.rows) assert.doesNotMatch(x.what, /Ins Ins|Prem$/);
});
