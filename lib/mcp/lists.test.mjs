// The connector's writes, through POST /mcp with the fake database of lib/mcp/fixtures.mjs (docs/build/FDE.md, "The
// connector's building blocks (2026-12-12)"; docs/build/TOGETHER.md): try_list against keep_list (a try leaves nothing, and what is
// proposed is on only after the owner's yes in the app), drop_list, draft and ask_for_a_part. Client A holds Henderson Supply's made-up files, client B an invented distributor whose every name
// carries MARKER_B. One client's lists, drafts and words never reach another. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, MARKER_B, fakeDb } from "./fixtures.mjs";
import { ownView } from "../own.js";
import { SURE as APP_SURE } from "../ai_build.js";
import { RECIPES } from "../tool_recipes.js";
import { EXAMPLE } from "./build.js";
import { SURE } from "./lists.js";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";

const NOW = () => new Date("2026-11-30T18:00:00Z");
let n = 0;
async function ask(name, args = {}, { key = KEY_A, db = fakeDb() } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: (err) => { throw err; } });
  const r = (await res.json()).result;
  return { text: r?.content?.[0]?.text ?? "", data: r?.structuredContent ?? null, isError: Boolean(r?.isError) };
}
const writes = (db, name) => db.calls.filter((c) => c.name === name);
/** Whatever an assistant asks, no call of its own writes the owner's lists. */
const wroteLists = (db) => db.calls.filter((c) => /^mcp_own/.test(c.name)).length;
const waiting = (db) => db.proposals.filter((p) => p.status === "waiting");
/** Proposed, then the owner's yes in the app. */
async function on(args, how = {}) {
  const r = await ask("keep_list", args, how);
  assert.equal(r.isError, false, r.text);
  for (const a of await how.db.says(true, how)) assert.equal(a.say, undefined, a.say);
  return r;
}
const OIL = { name: "Fryer oil watch", asked: "Every Monday, show me anyone who buys fryer oil and hasn't in two weeks", measure: "days_since_item", op: "over", value: 14, item: "fryer oil", every: "monday" };
const BIG = { name: "Big October", asked: "Who spent over $5,000 in October?", every: "friday",
  query: { table: "orders", where: [{ field: "date", op: ">=", value: "2026-10-01" }, { field: "date", op: "<=", value: "2026-10-31" }], group_by: ["account"], measures: [{ op: "sum", field: "total_usd" }] },
  line: { field: "sum_total_usd", op: "over", value: 5000 } };

// ============================================ the goal: a gap in the owner's words, one call --
const SAID = [
  ["I keep a spreadsheet of who hasn't ordered lately", "recipe", { recipe: "gone_quiet" }, /customers more than 7 days past their own usual gap/],
  ["I chase late invoices by phone on Fridays", "recipe", { recipe: "late_invoices", every: "friday" }, /^Every Friday: open invoices past their due day/],
  ["Which suppliers went up on me, and on what?", "recipe", { recipe: "supplier_rises" }, /items whose cost on your supplier bills rose/],
  ["Tell me when a kitchen stops buying fryer oil", "recipe", { recipe: "item_lapsed", inputs: { item: "FRY35", days: 14 } }, /customers that bought Fryer oil, 35 lb jug more than once/],
  ["Which customers have never bought salsa?", "measure", { measure: "item_fit_pct", item: "SAL04" }, /have never bought Salsa/],
  ["Who hasn't ordered in 60 days?", "measure", { measure: "days_since_order", op: "over", value: 60 }, /accounts with no order in over 60 days/],
  ["Who are my twenty biggest accounts this quarter, and is each one up or down?", "recipe", { recipe: "biggest" }, /your 20 biggest customers/],
];
test("a gap in the owner's own words and nothing else builds the right list, in one call; the pieces it answers keep the very same one", async () => {
  for (const [asked, kind, pieces, said] of SAID) {
    const db = fakeDb(), tried = await ask("try_list", { asked }, { db });
    assert.equal(tried.isError, false, `${asked}: ${tried.text}`);
    assert.equal(tried.data.kind, kind, asked);
    assert.match(tried.data.said, said);
    for (const [k, v] of Object.entries(pieces)) assert.deepEqual(tried.data.pieces[k], v, `${asked}: ${k}`);
    assert.equal(tried.data.pieces.asked, asked, "kept in the owner's words");
    assert.equal(tried.data.pieces.name, tried.data.name, "named by itself");
    assert.ok(tried.text.endsWith(JSON.stringify(tried.data.pieces)), "a text-only assistant gets the pieces too");
    assert.equal(tried.data.sure, undefined, `${asked}: heard, so nothing to ask`);
    assert.equal(waiting(db).length, 0, "a try leaves nothing");
    const kept = await ask("keep_list", tried.data.pieces, { db });
    assert.equal(kept.isError, false, kept.text);
    for (const k of ["name", "said", "kind", "shows", "today", "count"]) assert.deepEqual(kept.data[k], tried.data[k], `${asked}: ${k}`);
    assert.deepEqual([kept.data.kept, kept.data.waiting, (await ask("describe", {}, { db })).data.lists], [false, true, []], "not on until the owner says so");
    assert.match((await db.says(true))[0].said, /^Turned on: /);
    const list = (await ask("describe", {}, { db })).data.lists;
    assert.deepEqual(list, [{ name: tried.data.name, kind, said: tried.data.said, asked }]);
    const own = db.owns.get([...db.owns.keys()][0]);
    assert.equal(ownView(own, { rows: [] }, "2026-11-30", { today: "2026-12-04" }).due.length + ownView(own, { rows: [] }, "2026-11-30", { today: "2026-12-04" }).later.length, 1, "Today reads it");
    assert.equal((await ask("drop_list", { name: tried.data.name }, { db })).isError, false);
    assert.equal((await ask("describe", {}, { db })).data.lists.length, 1, "still on");
    assert.match((await db.says(true))[0].said, /^Taken out: /);
    assert.deepEqual((await ask("describe", {}, { db })).data.lists, []);
    assert.equal(wroteLists(db), 0);
  }
});

test("words alone: a name and a day of the owner's are kept; words that pick nothing point to the book; an unsure reading is asked about and never kept by itself", async () => {
  const mine = await ask("try_list", { asked: SAID[0][0], name: "My quiet ones", every: "tuesday" });
  assert.deepEqual([mine.data.name, mine.data.shows, mine.data.pieces.every], ["My quiet ones", "Tuesday", "tuesday"]);
  const none = await ask("try_list", { asked: "My drivers write delivery changes on paper and I retype them every night." });
  assert.equal(none.isError, true);
  assert.match(none.text, /^These words alone do not pick a list\. For the pieces, call map with build true for the recipe book/);
  assert.equal(SURE, APP_SURE, "the same line the app draws");
  // held to the rule the app holds the same words to (lib/covers.js): the nearest list has none of their words in it, so it is no answer
  const far = await ask("try_list", { asked: "Money is tight" });
  assert.equal(far.isError, true);
  assert.match(far.text, /^These words alone do not pick a list\. For the pieces/);
  // one that runs against the words is ruled out, with the part that rules it out
  const against = await ask("try_list", { asked: "who buys fryer oil, and which machine shops never have" });
  assert.equal(against.isError, true);
  assert.match(against.text, /^These words alone do not pick a list: none of ours shows this part: "and which machine shops never have"\. For the pieces/);
  // what was said another way is told back, to be read to the owner
  const meant = await ask("try_list", { asked: "who is behind on their bills" });
  assert.deepEqual([meant.isError, meant.data.took], [false, [{ said: "behind on their bills", as: "invoices past their due day" }]]);
  assert.match(meant.text, /Hubris took "behind on their bills" to mean invoices past their due day\. Say so when you read it back\./);
  // words that mean two lists as readily: both are named, and the question of each makes that one
  const two = await ask("try_list", { asked: "who is slipping" });
  assert.equal(two.isError, true);
  const each = [...two.text.matchAll(/(?:: |or )([A-Z][^("]+) \("[^"]+"\), asked for as "([^"]+)"/g)];
  assert.equal(each.length, 2, two.text);
  for (const [, name, asked] of each) assert.equal((await ask("try_list", { asked })).data.name, name);
  const some = await ask("try_list", { asked: "Who are my biggest customers, and who looks after each?" });
  assert.deepEqual(some.data.left, ["and who looks after each"]);
  assert.match(some.text, /In the owner's words and not in this list: "and who looks after each"\. Tell them so\./);
  const db = fakeDb(), vague = "anything odd with fryer oil prices";
  const low = await ask("try_list", { asked: vague }, { db });
  assert.equal(low.isError, false, low.text);
  assert.ok(low.data.sure < SURE, `${low.data.sure}`);
  assert.match(low.text, new RegExp(`Hubris is not sure it heard this right \\(${low.data.sure} out of 1\\)\\. Ask the owner`));
  const no = await ask("keep_list", { asked: vague }, { db });
  assert.equal(no.isError, true);
  assert.match(no.text, /^Nothing was proposed\. Hubris is not sure/);
  assert.equal(waiting(db).length, 0);
  assert.equal((await ask("keep_list", low.data.pieces, { db })).isError, false, "once the owner says that is it, its pieces propose it");
  assert.equal(waiting(db).length, 1);
});

test("a recipe with its inputs: an item by its name, named by itself; what is wrong is said plainly", async () => {
  const db = fakeDb(), args = { asked: "who dropped the oil", recipe: "item_lapsed", inputs: { item: "fryer oil", days: 20 } };
  const r = await ask("try_list", args, { db });
  assert.equal(r.isError, false, r.text);
  assert.deepEqual(r.data.pieces, { name: "Gone quiet on an item: Fryer oil, 35 lb jug", asked: args.asked, recipe: "item_lapsed", inputs: { item: "FRY35", days: 20 }, every: "day" });
  assert.ok(r.data.today.every((x) => /^Last bought it \d+ days ago, after/.test(x.says)) && r.data.today.length);
  for (const [bad, rx] of [
    [{ recipe: "item_lapsed", inputs: { item: "fryer oil" } }, /^item_lapsed needs days: days since they last bought it\.$/],
    [{ recipe: "item_lapsed", inputs: { item: "caviar", days: 20 } }, /^No item on the invoices matches "caviar"/],
    [{ recipe: "slow_payers", inputs: { days: "soon" } }, /^days is a number\.$/],
    [{ recipe: "slow_payers", inputs: { weeks: 3 } }, /^slow_payers takes days; not weeks\.$/],
    [{ recipe: "running_low", inputs: { materials: "maybe" } }, /^materials is yes or no: only materials\.$/],
    [{ recipe: "vibes" }, /^There is no recipe "vibes"\. The recipes: gone_quiet, .*map with build true/],
    [{ recipe: "constructor" }, /^There is no recipe "constructor"/],
    [{ inputs: { days: 3 } }, /^inputs goes with a recipe/],
  ]) {
    const x = await ask("keep_list", { asked: "x", ...bad }, { db });
    assert.equal(x.isError, true, JSON.stringify(bad));
    assert.match(x.text, rx);
  }
  assert.equal(waiting(db).length, 0);
  assert.equal(wroteLists(db), 0);
  const no = await ask("try_list", { asked: "x", recipe: "running_low", inputs: { materials: "no" } });
  assert.equal(no.data.pieces.inputs.materials, false, "no, as text, is no");
});

test("a tool composed from the map: tried, kept, named in describe as one, and taken away; what the map does not have is refused", async () => {
  const db = fakeDb(), args = { asked: "Who is big this quarter?", tool: EXAMPLE };
  const t = await ask("try_list", args, { db });
  assert.equal(t.isError, false, t.text);
  assert.deepEqual([t.data.name, t.data.kind, t.data.said], ["Big this quarter", "tool", "Every morning: your customers where quarter over $5,000."]);
  assert.ok(t.data.count > 0 && t.data.today.every((r) => r.value > 5000 && r.lines.length));
  assert.match(t.text, /keep_list with the same tool and these pieces: \{"name":"Big this quarter"/);
  const k = await ask("keep_list", { ...t.data.pieces, tool: EXAMPLE }, { db });
  assert.deepEqual([k.data.kind, k.data.today], ["tool", t.data.today]);
  await db.says(true);
  assert.deepEqual((await ask("describe", {}, { db })).data.lists.map((l) => [l.name, l.kind]), [["Big this quarter", "tool"]]);
  assert.match((await ask("drop_list", { name: "big this quarter" }, { db })).text, /^Waiting for the owner's yes: take out Big this quarter \(e\d+\)\. It stays on until they say so/);
  const bad = await ask("try_list", { asked: "x", tool: { ...EXAMPLE, where: [{ property: "colour", op: "=", value: "red" }] } }, { db });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /a customer has no "colour"/);
  const quotes = await ask("try_list", { asked: "x", tool: { name: "Open quotes", of: "quote", blocks: [{ id: "t", block: "table", show: ["quote"] }] } }, { db });
  assert.match(quotes.text, /It needs quotes, added in Your business before it can show anything\.\n/);
});

test("a list named by Hubris never replaces another the owner keeps without a word", async () => {
  const db = fakeDb(), first = { asked: "who takes over 45 days", recipe: "slow_payers", inputs: { days: 45 } }, second = { ...first, inputs: { days: 60 } };
  await on(first, { db });
  assert.match((await ask("try_list", second, { db })).text, /The owner already keeps another list called Paying late: proposing this one asks to replace it/);
  const no = await ask("keep_list", second, { db });
  assert.equal(no.isError, true);
  assert.match(no.text, /^Nothing was proposed: the owner already keeps another list called Paying late/);
  assert.equal((await ask("keep_list", { ...second, name: "Paying late" }, { db })).data.replaces, true, "said by name, it asks to replace it");
  await db.says(true);
  const [now] = db.owns.get([...db.owns.keys()][0]);
  assert.deepEqual([now.inputs.days, now.versions.map((v) => v.inputs.days)], [60, [45]], "and the owner's yes keeps the one before it");
});

// ============================================================ try_list, keep_list --
test("try_list leaves nothing; keep_list proposes the same list, which waits; only the owner's yes puts it on, and describe says so", async () => {
  const db = fakeDb();
  const tried = await ask("try_list", OIL, { db });
  assert.equal(tried.isError, false, tried.text);
  assert.match(tried.text, /^## Tried, not kept: Fryer oil watch/);
  assert.match(tried.text, /Every Monday: accounts that buy Fryer oil, 35 lb jug, with none of it in over 14 days\./);
  assert.deepEqual(tried.data.today.map((r) => r.who), ["Blue Door Catering", "Acme Foods", "Garland Road Tex-Mex"]);
  assert.equal(tried.data.kept, false);
  assert.equal(waiting(db).length, 0, "trying leaves nothing");

  const kept = await ask("keep_list", OIL, { db });
  assert.equal(kept.isError, false, kept.text);
  assert.match(kept.text, /^## Waiting for the owner's yes: Fryer oil watch \(e0000001\)/);
  assert.match(kept.text, /It is not on yet\. Once they turn it on it shows on their Today every Monday/);
  assert.match(kept.text, /#business\?build=ai%3Ae0000001-/, "the page the owner opens it on");
  assert.deepEqual(kept.data.today, tried.data.today, "what was tried is what is proposed");
  const w = writes(db, "mcp_change_propose");
  assert.equal(w.length, 1);
  assert.deepEqual(Object.keys(w[0].args), ["p_token_hash", "p_change"], "through the key's hash, never a client id");
  assert.equal(w[0].args.p_change.args.item.code, "FRY35");
  assert.match((await ask("keep_list", OIL, { db })).text, /^## Already waiting for the owner's yes/, "asked twice, it waits once");
  assert.equal(waiting(db).length, 1);
  assert.match((await ask("describe", {}, { db })).text, /The owner's lists \(0 of 60\)\nNone kept yet\./, "and it is on nothing");
  await db.says(true);
  assert.match((await ask("keep_list", OIL, { db })).text, /^## Already on: Fryer oil watch/, "one they have is not asked for again");
  const d = await ask("describe", {}, { db });
  assert.deepEqual(d.data.lists.map((l) => l.name), ["Fryer oil watch"]);
  assert.match(d.text, /### The owner's lists \(1 of 60\)\n- Fryer oil watch: Every Monday: accounts that buy Fryer oil/);
  assert.match(d.text, /### What the owner said to what you proposed\n- Fryer oil watch \(keep_list, Dec 1, 2026\): turned it on\./);
  assert.equal(wroteLists(db), 0);
});

test("told no, the assistant is told so: the list stays off, describe says it, and the same one is not asked for again", async () => {
  const db = fakeDb();
  await ask("keep_list", OIL, { db });
  assert.match((await db.says(false))[0].said, /^Fryer oil watch stays off\. Your AI will see that you said no\.$/);
  const d = await ask("describe", {}, { db });
  assert.deepEqual([d.data.lists, d.data.answers.map((a) => [a.what, a.name, a.answer])], [[], [["keep_list", "Fryer oil watch", "no"]]]);
  const again = await ask("keep_list", OIL, { db });
  assert.equal(again.isError, true);
  assert.match(again.text, /^Not proposed: the owner said no to this same list/);
  assert.equal((await ask("keep_list", { ...OIL, value: 21 }, { db })).isError, false, "a changed one can be put to them");
  assert.deepEqual((await ask("describe", {}, { key: KEY_B, db })).data.answers, undefined, "and nobody else's assistant hears any of it");
});

test("a list can be any query with a line on one of its number columns, or a reading; it reads back as one sentence and shows on Today", async () => {
  const db = fakeDb();
  const q = await ask("try_list", BIG, { db });
  assert.equal(q.isError, false, q.text);
  assert.equal(q.data.kind, "query");
  assert.match(q.data.said, /^Every Friday: orders, where date on or after 2026-10-01 and date on or before 2026-10-31, by account, with the sum of total over \$5,000\.$/);
  assert.ok(q.data.count >= 1 && q.data.today.every((r) => r.value > 5000), "only rows over the line");
  assert.ok(q.data.today.every((r, i, a) => i === 0 || a[i - 1].value >= r.value), "the furthest over first");
  assert.ok(q.data.today.length <= 10 && q.data.count >= q.data.today.length);
  assert.match(q.data.today[0].says, /^Total: \$[\d,]+\.$/);
  const r = await ask("try_list", { name: "Slipping", asked: "Tell me who's slipping", reading: "slipping" }, { db });
  assert.equal(r.isError, false, r.text);
  assert.equal(r.data.kind, "reading");
  assert.deepEqual(r.data.today.map((x) => x.who), ["Acme Foods"]);
  assert.match(r.data.today[0].says, /^Acme Foods orders every \d+ days/);
  assert.doesNotMatch(r.data.today[0].says, /Worth|a year, an estimate/, "no dollar estimate on a row");
  const lined = await ask("try_list", { name: "Slipping", asked: "Tell me who's slipping", reading: "slipping", line: { field: "worth_high_usd", op: "over", value: 100 } }, { db });
  assert.equal(lined.isError, true, "a reading of accounts has no dollar column to draw a line on");
  // kept, both show on the owner's Today as lib/owner.js builds it (ownView), on their days
  await on(BIG, { db });
  await on({ name: "Slipping", asked: "Tell me who's slipping", reading: "slipping" }, { db });
  const list = db.owns.get([...db.owns.keys()][0]);
  assert.deepEqual(list.map((o) => o.name), ["Big October", "Slipping"]);
  assert.equal(list[0].query.where[0].value, "2026-10-01");
  const h = await ask("describe", {}, { db });
  assert.deepEqual(h.data.lists.map((l) => l.name), ["Big October", "Slipping"]);
  const inputs = { rows: [], own: list };
  assert.equal(ownView(list, inputs, "2026-11-30", { today: "2026-12-04" }).due.length, 2, "a Friday: both are due (one every Friday, one every morning)");
});

test("what an assistant gets wrong in a list is said plainly, and nothing is kept", async () => {
  const db = fakeDb();
  const cases = [
    [{ ...OIL, item: "salsa or chips" }, /No item on the invoices matches "salsa or chips"/],
    [{ ...BIG, line: { field: "account", op: "over", value: 1 } }, /line\.field is one of sum_total_usd/],
    [{ ...BIG, query: { ...BIG.query, table: "secrets" } }, /table is one of accounts, items/],
    [{ ...BIG, query: { ...BIG.query, where: [{ field: "colour", op: "=", value: "red" }] } }, /where\[0\]: "colour" is not a field of orders/],
    [{ ...BIG, query: { ...BIG.query, limit: 5000, where: "date" } }, /where is a list of conditions/],
    [{ ...BIG, query: { ...BIG.query, where: Array.from({ length: 7 }, () => ({ field: "date", op: "not_empty" })) } }, /where takes at most 6 conditions/],
    [{ name: "Both", asked: "x", reading: "slipping", measure: "days_since_order", op: "over", value: 3 }, /A list is one of these: .* This one gives measure and reading: keep one\./],
    [{ name: "None", asked: "x" }, /These words alone do not pick a list\. .*call map with build true for the recipe book.*ask_for_a_part/],
    [{ name: "Loose", asked: "x", op: "over", value: 3 }, /^op goes with a measure: name one, or send only the owner's words in asked/],
    [{ asked: "x", measure: "days_since_order", op: "over", value: 3 }, /Give it a short name/],
    [{ name: "Wrong", asked: "x", reading: "vibes" }, /reading: one of "slipping"/],
  ];
  for (const [args, rx] of cases) {
    const r = await ask("keep_list", args, { db });
    assert.equal(r.isError, true, JSON.stringify(args));
    assert.match(r.text, rx);
  }
  assert.equal(waiting(db).length, 0);
  assert.equal(wroteLists(db), 0);
  const stock = await ask("try_list", { name: "Low", asked: "what runs out soon", measure: "days_of_stock", op: "under", value: 10 });
  assert.deepEqual(stock.data.today.map((r) => r.who), ["Fryer oil, 35 lb jug"]);
  const needs = await ask("try_list", { name: "Low", asked: "what runs out soon", reading: "running_low" }, { key: KEY_B });
  assert.match(needs.text, /It needs a stock count before it can show anything/);
});

test("drop_list asks to take one out by its name; the same name asks to change a list; one client's lists never reach another", async () => {
  const db = fakeDb();
  await on(OIL, { db });
  const changed = await ask("keep_list", { ...OIL, value: 17 }, { db });
  assert.match(changed.text, /It would replace the Fryer oil watch they have, which is kept as the version before\./);
  await db.says(true);
  await on({ name: "Slow payers", asked: "Who takes more than 45 days to pay?", measure: "days_to_pay", op: "over", value: 45 }, { db });
  const dropped = await ask("drop_list", { name: "fryer oil watch" }, { db });
  assert.match(dropped.text, /^Waiting for the owner's yes: take out Fryer oil watch/);
  assert.equal((await ask("describe", {}, { db })).data.lists.length, 2, "on until they say so");
  await db.says(true);
  assert.deepEqual((await ask("describe", {}, { db })).data.lists.map((o) => o.name), ["Slow payers"]);
  const none = await ask("drop_list", { name: "Nope" }, { db });
  assert.equal(none.isError, true);
  assert.match(none.text, /No list is called "Nope"\. Kept: Slow payers\./);
  // B's describe shows none of A's; B dropping A's list's name finds nothing
  const b = await ask("describe", {}, { key: KEY_B, db });
  assert.deepEqual(b.data.lists, []);
  assert.doesNotMatch(JSON.stringify(b), /Slow payers|Henderson|Acme/);
  assert.equal((await ask("drop_list", { name: "Slow payers" }, { key: KEY_B, db })).isError, true);
  await on({ name: "Quiet", asked: "who's quiet", measure: "days_since_order", op: "over", value: 10 }, { key: KEY_B, db });
  assert.ok(!JSON.stringify(await ask("describe", {}, { db })).includes(MARKER_B));
  assert.equal(wroteLists(db), 0);
});

test("at most twenty wait at once, and past the sixty Build holds nothing more is asked for", async () => {
  const db = fakeDb(), watch = (i) => ({ name: `W${i}`, asked: "x", measure: "days_since_order", op: "over", value: 10 + i });
  for (let i = 0; i < 20; i++) assert.equal((await ask("keep_list", watch(i), { db })).isError, false);
  assert.match((await ask("keep_list", watch(20), { db })).text, /^Not proposed: 20 things already wait for the owner's yes\./);
  await db.says(true);
  const id = [...db.owns.keys()][0], own = db.owns.get(id);
  assert.equal(own.length, 20, "each of them on, past the twelve an assistant could once keep");
  db.owns.set(id, [...own, ...Array.from({ length: 40 }, (_, i) => ({ ...own[0], name: `By hand ${i}` }))]);
  assert.match((await ask("keep_list", watch(30), { db })).text, /^Nothing was proposed: .* keeps 60 lists, the most there is room for\./);
});

test("a list this release can't work out survives every yes, and can itself be taken out; a changed list keeps its earlier version", async () => {
  const db = fakeDb();
  await on(OIL, { db });
  const id = [...db.owns.keys()][0];
  const old = { name: "From another release", asked: "Who is fading?", reading: "gone_from_this_release", every: "day", made_at: "2026-11-01T00:00:00Z" };
  db.owns.set(id, [...db.owns.get(id), old]);
  const names = () => db.owns.get(id).map((o) => o.name);
  const d = await ask("describe", {}, { db });
  assert.match(d.text, /The owner's lists \(2 of 60\)[\s\S]*From another release: It can't be worked out as it was kept/, "the owner's AI is told, so it can mend it or ask to take it out");
  assert.deepEqual(d.data.lists.map((l) => Boolean(l.held)), [false, true]);
  await on(BIG, { db });
  assert.deepEqual(names(), ["Fryer oil watch", "From another release", "Big October"], "turning another list on never deletes it");
  assert.deepEqual(db.owns.get(id)[1], old, "and leaves it as it was");
  await ask("drop_list", { name: "Big October" }, { db });
  await db.says(true);
  assert.deepEqual(names(), ["Fryer oil watch", "From another release"], "nor does taking one out");
  assert.match((await ask("keep_list", OIL, { db })).text, /^## Already on: Fryer oil watch/);
  assert.equal(db.owns.get(id)[0].versions, undefined, "the same list asked for again is not a new version");
  await on({ ...OIL, value: 17 }, { db });
  assert.deepEqual(db.owns.get(id)[0].versions.map((v) => v.value), [14]);
  assert.equal((await ask("drop_list", { name: "from another release" }, { db })).isError, false);
  await db.says(true);
  assert.deepEqual(names(), ["Fryer oil watch"]);
  // what no tool of ours would have stored stays as it was too
  db.owns.set(id, [{ asked: "no name", reading: "lapsed" }, ...db.owns.get(id)]);
  await on(BIG, { db });
  assert.deepEqual(db.owns.get(id)[0], { asked: "no name", reading: "lapsed" });
});

// ======================================================================== draft --
test("draft: a note, a price change and an order, each kept for the owner and sent nowhere; every name checked against the owner's files", async () => {
  const db = fakeDb();
  const note = await ask("draft", { kind: "note", to: "acme", words: "Hi, it's Dale at Henderson. We missed your usual order this week: want the same as last time?", asked: "Write Acme a nudge" }, { db });
  assert.equal(note.isError, false, note.text);
  assert.match(note.text, /^## Draft d0000001 kept for the owner: a note to Acme Foods\n\n> Hi, it's Dale at Henderson\./);
  assert.match(note.text, /Nothing is sent from here, or by Hubricon\. It waits on Today in the owner's signed-in app, where they copy it and send it to the buyer themselves, or drop it\./);
  assert.equal(note.data.sent, false);
  const price = await ask("draft", { kind: "price", to: "Joe's Diner", items: [{ item: "salsa", unit_price_usd: 54.5 }] }, { db });
  assert.equal(price.isError, false, price.text);
  assert.deepEqual(price.data.items, [{ code: "SAL04", item: "Salsa, 1 gal, 4 ct", unit_price_usd: 54.5, was_usd: 52.35 }]);
  assert.match(price.text, /\| Salsa, 1 gal, 4 ct \(SAL04\) \| \$52\.35 \| \$54\.50 \|/);
  const order = await ask("draft", { kind: "order", to: "lone star", items: [{ item: "FRY35", qty: 60 }], words: "Usual drop, please." }, { db });
  assert.equal(order.isError, false, order.text);
  assert.equal(order.data.to, "LONE STAR OILS");
  assert.match(order.text, /send it to the supplier themselves/);
  // stored through the key's hash, each as its kind; nothing else was written
  assert.deepEqual(db.drafts.map((d) => [d.kind, d.draft.to]), [["note", "Acme Foods"], ["price", "Joe's Diner"], ["order", "LONE STAR OILS"]]);
  assert.deepEqual(writes(db, "mcp_draft").map((c) => Object.keys(c.args)), [["p_token_hash", "p_kind", "p_draft"], ["p_token_hash", "p_kind", "p_draft"], ["p_token_hash", "p_kind", "p_draft"]]);
  assert.deepEqual(db.calls.map((c) => c.name).filter((x) => !["mcp_auth", "mcp_hubris", "mcp_draft"].includes(x)), []);
});

test("draft: a name the files do not bear out, a note with no words or an order with no quantity is refused, and nothing is kept", async () => {
  const db = fakeDb();
  for (const [args, rx, key] of [
    [{ kind: "note", to: "Nobody's Café", words: "hi" }, /No account on the invoices matches "Nobody's Café"/],
    [{ kind: "note", to: "Acme Foods" }, /A note needs its words/],
    [{ kind: "price", to: "Acme Foods", items: [{ item: "caviar", unit_price_usd: 9 }] }, /No item on the invoices matches "caviar"/],
    [{ kind: "price", to: "Acme Foods", items: [{ item: "salsa" }] }, /unit_price_usd, the new unit price of Salsa/],
    [{ kind: "order", to: "Acme Supplier Co", items: [{ item: "FRY35", qty: 1 }] }, /No supplier in your files matches "Acme Supplier Co"/],
    [{ kind: "order", to: "LONE STAR OILS", items: [{ item: "FRY35" }] }, /qty, how many of Fryer oil/],
    [{ kind: "order", to: "LONE STAR OILS", items: [{ item: "FRY35", qty: 1 }] }, /No supplier in your files matches|order goes to a supplier your files name/, KEY_B],
  ]) {
    const r = await ask("draft", args, { db, ...(key ? { key } : {}) });
    assert.equal(r.isError, true, JSON.stringify(args));
    assert.match(r.text, rx);
  }
  assert.equal(db.drafts.length, 0);
});

test("draft: client B cannot draft to client A's accounts, and 30 a day is the most", async () => {
  const db = fakeDb();
  const b = await ask("draft", { kind: "note", to: "Acme Foods", words: "hello" }, { key: KEY_B, db });
  assert.equal(b.isError, true);
  assert.doesNotMatch(b.text.replace('"Acme Foods"', ""), /Henderson|Acme/);
  for (let i = 0; i < 30; i++) await ask("draft", { kind: "note", to: `${MARKER_B} Deli`, words: `note ${i}` }, { key: KEY_B, db });
  const over = await ask("draft", { kind: "note", to: `${MARKER_B} Deli`, words: "one more" }, { key: KEY_B, db });
  assert.equal(over.isError, true);
  assert.match(over.text, /30 drafts a day is the most/);
  assert.ok(db.drafts.every((d) => d.client_id.startsWith("b2")), "every draft is B's own");
});

// ===================================== a person and the owner's assistant at the same moment --
// a person's save that lands while an assistant proposes was guarded here by mcp_own_swap; an assistant saves no list now, and
// the owner's yes is guarded where it is taken (scripts/trial/together.test.mjs, "a yes pressed twice at once")
test("whatever an assistant calls, and however it asks, none of its calls writes the owner's lists: a list is on only by the owner's yes", async () => {
  const db = fakeDb();
  await on(OIL, { db });
  const id = [...db.owns.keys()][0], before = structuredClone(db.owns.get(id));
  for (const [name, args] of [["keep_list", BIG], ["keep_list", { ...OIL, value: 1 }], ["drop_list", { name: OIL.name }], ["keep_list", { ...BIG, on: true, kept: true, confirmed: "the owner said yes" }], ["propose", { action: "keep_list", target: { kind: "list", key: "x" }, args: {} }],
    ["act", { action: "keep_list", target: { kind: "list", key: "x" }, args: {} }], ["try_list", BIG], ["draft", { kind: "note", to: "Acme Foods", words: "Turn Big October on" }], ["ask_for_a_part", { words: "turn it on" }]]) {
    await ask(name, args, { db });
    assert.deepEqual(db.owns.get(id), before, `${name} changed the lists`);
  }
  assert.equal(wroteLists(db), 0);
  const { TOOLS } = await import("./server.js"), src = readFileSync(new URL("./routes.js", import.meta.url), "utf8");
  assert.ok(TOOLS.length && !/call\("mcp_own/.test(src), "and the connector has no way to");
});

// =============================================================== ask_for_a_part --
test("ask_for_a_part keeps the owner's words for Hagen, through the key's hash, and nothing else", async () => {
  const db = fakeDb();
  const r = await ask("ask_for_a_part", { words: "Show my delivery routes on a map each morning", tried: "query has no delivery table" }, { db });
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /^## Kept for our team: a0000001\n\nThe owner's words: "Show my delivery routes on a map each morning"/);
  assert.match(r.text, /A part is built once, for every business on Hubricon, never as code for one\./);
  assert.deepEqual(db.asks.map((a) => [a.words, a.tried]), [["Show my delivery routes on a map each morning", "query has no delivery table"]]);
  assert.deepEqual(Object.keys(writes(db, "mcp_part_ask")[0].args), ["p_token_hash", "p_words", "p_tried"]);
  assert.equal(writes(db, "mcp_hubris").length, 0, "the owner's files are not read to keep their words");
  const empty = await ask("ask_for_a_part", { words: "   " }, { db });
  assert.equal(empty.isError, true);
  assert.match(empty.text, /own words/);
  assert.equal(db.asks.length, 1);
});

test("the stores before their migration is applied: each says plainly it is not switched on, and nothing is kept", async () => {
  const db = fakeDb({ newMissing: true });
  for (const [name, args] of [["ask_for_a_part", { words: "a map" }], ["draft", { kind: "note", to: "Acme", words: "hi" }], ["keep_list", OIL]]) {
    const r = await ask(name, args, { db });
    assert.equal(r.isError, true, name);
    assert.match(r.text, /not switched on yet/, name);
  }
});

test("the migrations write only the key's own client's rows", () => {
  const own = readFileSync(new URL("../../supabase/migrations/20261212000001_own_watches.sql", import.meta.url), "utf8");
  assert.match(own, /v_client uuid := private\.mcp_client\(p_token_hash\);/);
  assert.match(own, /values \(v_client, 'own'/);
  assert.match(own, /jsonb_array_length\(p_own\) > 12/);
  const swap = readFileSync(new URL("../../supabase/migrations/20261222000004_mcp_own_swap.sql", import.meta.url), "utf8");
  assert.match(swap, /v_client uuid := private\.mcp_client\(p_token_hash\);/);
  assert.match(swap, /where i\.client_id = v_client and i\.kind = 'own' and i\.updated_at = p_was;/);
  assert.match(swap, /security definer\s+set search_path = ''/);
  const parts = readFileSync(new URL("../../supabase/migrations/20261212000002_connector_parts.sql", import.meta.url), "utf8");
  assert.match(parts, /insert into public\.mcp_drafts \(client_id, key_id, kind, draft\)\s+values \(v_client, v_key, p_kind, p_draft\)/);
  assert.match(parts, /insert into public\.mcp_part_asks \(client_id, key_id, words, tried\)\s+values \(v_client, v_key,/);
  assert.match(parts, /security definer\s+set search_path = ''/);
});

test("every answer says what it is", async () => {
  const db = fakeDb();
  const out = [await ask("map", { build: true }, { db }), ...(await Promise.all(SAID.map(([asked]) => ask("try_list", { asked }, { db })))), await ask("try_list", { asked: "x", tool: EXAMPLE }, { db }),
    await ask("try_list", OIL, { db }), await ask("keep_list", BIG, { db }), await ask("describe", {}, { db }), await ask("describe", {}, { key: KEY_B, db }),
    await ask("draft", { kind: "note", to: "acme", words: "Want your usual?" }, { db }), await ask("ask_for_a_part", { words: "a map" }, { db })];
  for (const a of out) {
    const s = `${a.text}\n${JSON.stringify(a.data)}`;
    for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
      const m = rx.exec(s);
      assert.equal(m, null, `${name}: "${m && s.slice(Math.max(0, m.index - 60), m.index + 60)}"`);
    }
  }
});
