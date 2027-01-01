// No screen says the old offer (docs/foundation/COMPANY.md, "Not the offer"): what to order, price sheets, reports on their
// invoices, ready-made tools or lists, notes to win a customer back, rebates, price alerts, savings. Every screen is drawn for the
// owner and for each of their people, on invented shops: one that already has lists and software on, and one with only its files.
// Read: Today with each row open, Build, Your business and every link from it, what prints, what downloads, the answers to a
// search, the introduction, Settings, the morning's alerts and the email each becomes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FOUND } from "./old_findings.mjs";
import { guideFor } from "../../lib/mcp/build_guide.js";
import { PROMPTS, TOOLS, instructions } from "../../lib/mcp/server.js";
import { CARDS_WITH_SOFTWARE, SOFTWARE_TOOLS } from "../../lib/mcp/software.js";
import { TABLES } from "../../lib/model.js";
import { COMPANIES } from "./companies.mjs";
import { GAPS } from "./gaps.mjs";
import { appOf } from "./serve.mjs";
import { hands } from "./telltale_hands.mjs";

export const OLD = [
  /what to order|how many to order|\border (?:it|them)? ?again\b|\bre-?order|this week's orders|make (?:a |the )?purchase orders?|worth ordering|order to send each/i,
  /price sheet|print your new prices|price alert/i,
  /(?:each|the|this|last) month came to|four.week report|monthly report|put the lists you pick|report on your invoices/i,
  /build a tool|new tool\b|ready to turn on|ready for you to|recipe|ready-made|from a template|start with one of these|examples to start from|build it with/i,
  /win(?:ning)? (?:them|him|her|it|customers?|accounts?) back|win-?back|your usual ready|let me take another look|haven't seen an order for/i,
  /\brebates?\b|overcharg|overbilled|\bsaved? you\b|you (?:could|would|can|will|'ll) save|savings|money (?:we )?(?:found|recovered)|so a win\b|hours (?:saved|back)/i,
];
/** The page's own words: tags off, and what a person hears or sees in a box or a tip kept. */
const plain = (h) => h.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/\b(?:title|aria-label|placeholder|alt)="([^"]*)"/g, ">\n$1\n<").replace(/<[^>]*>/g, "\n").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
/** What is the shop's own: an item on its supplier's bill, and what was typed in the search. */
const THEIRS = /volume rebate \d{4}Q\d|^REBATE$|what should I order|“rebate”/gi;

const FROM = ["", "tab=connects", "piece=new", "piece=all", "help=1", "came=1", "thing=stock", "thing=item", "thing=supplier", "q=what should I order", "q=what is running low", "q=who owes me", "q=rebate"];
async function wordsOf(setup, stock, { from = FROM, llm = false } = {}) {
  const app = await appOf({ key: "ashgrove", day: 12, ...setup }), lines = new Map(), ways = new Set(), broke = [];
  const read = (way, said) => { for (const l of plain(String(said ?? "")).split("\n").map((x) => x.replace(/\s+/g, " ").trim())) if (l && !lines.has(l)) lines.set(l, way); };
  if (stock) {
    const had = await app.store.inputs(app.id), end = had.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), items = [...new Map(had.bills.filter((b) => b.code && b.cents > 0).map((b) => [b.code, b])).values()];
    await app.store.putInput(app.id, "stock_count", { name: "count.csv", at: `${end}T12:00:00Z`, rows: items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, supplier: b.supplier, onHand: 1 + i * 3, counted: end, casePack: null, minOrder: null, quotedLead: null })) });
  }
  const h = hands(app, read, { ways, broke });
  for (const [who, door, most] of [["the owner", "/", stock ? 110 : 40], ["a manager", "/as/manager", stock ? 45 : 14], ["sales", "/as/sales", 24], ["office", "/as/office", 24], ["the warehouse", "/as/warehouse", 24]]) { const p = await h.signedIn(who, door); await p.today(); await p.crawl(from, most); }
  if (llm) {
    const use = await h.connect(await h.signedIn("the owner", "/")), tell = async (tool, args = {}) => { const r = await use(tool, args); assert.ok(r.ok, `${tool}: ${r.says}`); };
    await tell("map"); await tell("describe"); for (const t of Object.keys(TABLES)) { await tell("describe", { table: t }); await tell("query", { table: t, limit: 5 }); }
    for (const kind of ["customer", "item", "supplier", "order", "price", "supplier_bill"]) await tell("objects", { kind });
    await tell("readings", { which: ["gaps"] }); await tell("readings", { which: ["stock"] }); await tell("recall", { question: "Who are my biggest customers?" });
  }
  if (stock) { await h.lookOn("2026-06-15"); await h.goesOut(new Date("2026-06-22T16:00:00Z")); }
  return { lines, ways, broke };
}
/** The first gap of the invented owners, in their own words, and the choice on the form where somebody says what is wrong with a bill. */
const TYPED = [...Object.values(COMPANIES).flatMap((c) => Object.values(c.heard)), ...Object.values(GAPS).flat().map((g) => g.said)];
const found = (lines, words = OLD) => [...lines].flatMap(([l, way]) => { const said = l === "Billed twice" && /thing=(?:supplier|customer)&key/.test(way) ? "" : TYPED.reduce((t, x) => t.replaceAll(x, ""), l).replace(THEIRS, ""), hit = words.map((r) => said.match(r)?.[0]).find(Boolean); return hit ? [`${way}: “${hit}” in “${l.slice(0, 200)}”`] : []; });

test("the reader catches the old offer where it stands", () => {
  for (const said of ["What to order", "Print new price sheet", "Print four-week report", "What each month came to", "Build a tool", "I can have your usual ready to go", "so a win reaches you", "Ready to turn on"]) assert.equal(found(new Map([[said, "a screen"]])).length, 1, said);
  assert.deepEqual(found(new Map([["Volume rebate 2025Q2", "their bill"], ["Purchase orders", "a kind"], ["Say when they order", "a form"]])), []);
});

test("a shop with software on it, a stock count and every gap: no screen of anybody's says the old offer", async () => {
  const { lines, ways, broke } = await wordsOf({ lists: true, slips: true, gaps: true, piece: true, papers: true }, true);
  assert.deepEqual(broke, []); assert.ok(ways.size > 80 && lines.size > 2000, `${ways.size} ways, ${lines.size} lines`);
  for (const who of ["the owner", "a manager", "sales", "office", "the warehouse"]) assert.ok([...ways].some((w) => w.startsWith(who)), who);
  assert.deepEqual(found(lines), []);
  // but for the answer to "who owes me", which this test types into the search itself
  assert.deepEqual(found([...lines].filter(([, way]) => way !== "the owner: q"), FOUND), [], "and none of the lists they keep is one of the old findings");
});

test("a shop with only its files in: the same", async () => {
  const { lines, broke } = await wordsOf({}, false);
  assert.deepEqual(broke, []); assert.deepEqual(found(lines), []);
});

// Hagen, 2026-12-31: "You're talking about biggest quiet customer and all that. That is simply not from the offer."
test("the reader catches a finding where it stands", () => {
  for (const said of ["Acme Foods has gone quiet", "1 account gone quiet: Acme Foods", "$420 past due", "Their cost went up 6%", "Trend and next 4 weeks", "At stake", "Try a change first", "Call and ask what changed", "Who owes me money?", "This line looks wrong"]) assert.equal(found(new Map([[said, "a screen"]]), FOUND).length, 1, said);
  assert.deepEqual(found(new Map([["Loaners are tracked by hand on Loaner pumps.xlsx", "a gap"], ["4 past the day under \"Due back\"", "a gap"], ["Not paid yet", "a customer"], ["Last ordered", "a customer"]]), FOUND), []);
});
/** Every sentence the connector tells an LLM before it asks anything: each tool's card and boxes, the rules, and the guide to writing software. */
function toldFirst() {
  const lines = new Map(), walk = (way, x) => { if (typeof x === "string") for (const s of x.split(/\n|(?<=[.;:]) /)) lines.set(s, way); else if (x && typeof x === "object") for (const k of Object.keys(x)) walk(`${way} ${k}`, x[k]); };
  for (const t of [...TOOLS, ...SOFTWARE_TOOLS, ...PROMPTS]) walk(t.name, { title: t.title, description: t.description, inputSchema: t.inputSchema });
  walk("cards", CARDS_WITH_SOFTWARE); for (const software of [false, true]) { walk("the rules", instructions({ client: { company_name: "Ashgrove" } }, { software })); walk("the guide", guideFor(software)); }
  return lines;
}
test("what their LLM is told before it asks anything says what a gap is, and none of the old findings", () => {
  const lines = toldFirst(); assert.ok(lines.size > 200, `${lines.size} lines`);
  assert.deepEqual(found(lines, FOUND), []);
  assert.ok([...lines].some(([l, way]) => way.startsWith("readings") && /by hand/.test(l)) && [...lines].some(([l, way]) => way === "the rules" && /by hand/.test(l)));
});
for (const key of Object.keys(COMPANIES)) for (const [what, setup] of [["only its files in", {}], ["software of its own on", { piece: true, papers: true, proposals: true }]])
  test(`${key}, ${what}: nothing its files would "find" is on a screen of anybody's, or told to their LLM`, async () => {
    const { lines, ways, broke } = await wordsOf({ key, ...setup }, Boolean(setup.piece), { from: ["", "tab=connects", "piece=new", "came=1", "thing=customer", "thing=item", "thing=supplier", "thing=order", "thing=price", "names=1"], llm: true });
    assert.deepEqual(broke, []); assert.ok([...ways].length > 40 && [...lines.values()].some((w) => w.startsWith("their AI: readings")), `${ways.size} ways`);
    assert.deepEqual(found(lines, FOUND), []);
  });
