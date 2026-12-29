// One copy of each answer (lib/mcp/protocol.js toolResult): the readable text is the whole answer. An assistant that
// reads only text (Google's Gemini Connected Apps read no structuredContent) must still get every row and figure the
// structured answer holds, each row citing its file lines. This walks every value of each answer's structuredContent
// and finds it in the text, as the text writes it (a dollar figure as $1,234, a day as Nov 30, 2026). Client A holds
// Henderson Supply's made-up files, client B an invented distributor (lib/mcp/fixtures.mjs). Every figure is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { LISTS_BEFORE } from "./lists_before.mjs";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, MARKER_B, fakeDb } from "./fixtures.mjs";
import { day, usd } from "./report.js";
import { CALLS } from "../../scripts/mcp-tokens.mjs";

const NOW = () => new Date("2026-11-30T18:00:00Z");
let n = 0;
async function ask(name, args, { key = KEY_A, db, version = "2025-06-18" }) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": version, authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), more: LISTS_BEFORE, onError: (err) => { throw err; } });
  return (await res.json()).result;
}

/**
 * Keys whose values the text says another way, each for a reason: the query as it was asked (the heading says it in
 * words, `said`); a kind or state the section it sits in already names (a "Slipping accounts" row is slipping); the
 * label "Estimate" (a running-low day's column says it); a rule's internal code; a yes/no the heading says ("Tried,
 * not kept"); a unit the figure carries ($, days).
 */
const SAID_ELSEWHERE = new Set(["query", "kind", "state", "label", "rule", "unit", "shows", "kept", "replaced", "sent", "needs_none"]);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const flat = (s) => String(s).replace(/\|/g, "/").replace(/\s+/g, " ").trim().toLowerCase();

/** The ways the text may write one value. */
function written(v) {
  if (typeof v === "number") {
    const r = Math.round(v), r1 = Math.round(v * 10) / 10;
    return [String(v), v.toLocaleString("en-US"), usd(v), String(r), r.toLocaleString("en-US"), usd(r), String(r1), `${v}%`, `−${Math.abs(v)}`, `−${usd(Math.abs(v)).slice(1)}`];
  }
  const s = String(v);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return [day(s), `${MONTHS[Number(iso[2]) - 1]} ${Number(iso[3])}`, s.slice(0, 10)];
  return [s];
}

/** Every value of `data` the text does not write, as "path: value". */
function unwritten(data, text) {
  const t = flat(text);
  const out = [];
  const walk = (v, path, key) => {
    if (v == null || typeof v === "boolean" || SAID_ELSEWHERE.has(key)) return;
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}[${i}]`, key));
    if (typeof v === "object") return Object.entries(v).forEach(([k, x]) => walk(x, path ? `${path}.${k}` : k, k));
    if (typeof v === "string" && !v.trim()) return;
    if (!written(v).some((w) => t.includes(flat(w)))) out.push(`${path}: ${JSON.stringify(v)}`);
  };
  walk(data, "", "");
  return out;
}

/** The calls of (scripts/mcp-tokens.mjs), and more: every read and write that answers with data. */
const MORE = [
  ["describe", { table: "orders" }],
  ["describe", { table: "stock" }],
  ["query", { table: "invoice_lines", where: [{ field: "item", op: "contains", value: "fryer oil" }, { field: "date", op: ">=", value: "90 days ago" }], group_by: ["account"], measures: [{ op: "count" }, { op: "sum", field: "qty" }], sort: [{ by: "sum_qty", dir: "desc" }] }],
  ["query", { table: "orders", group_by: ["date:month"], measures: [{ op: "sum", field: "total_usd" }, { op: "median", field: "total_usd" }], sort: [{ by: "date:month", dir: "desc" }] }],
  ["query", { table: "stock", where: [{ field: "running_low", op: "=", value: "yes" }] }],
  ["query", { table: "accounts", limit: 200 }],
  ["readings", { which: ["gaps", "stock"] }],
  ["try_list", { name: "Big October", asked: "Who spent over $5,000 in October?", query: { table: "orders", where: [{ field: "date", op: ">=", value: "2026-10-01" }, { field: "date", op: "<=", value: "2026-10-31" }], group_by: ["account"], measures: [{ op: "sum", field: "total_usd" }] }, line: { field: "sum_total_usd", op: "over", value: 5000 } }],
  ["try_list", { name: "Quiet two months", asked: "Who hasn't ordered in 60 days?", measure: "days_since_order", op: "over", value: 60 }],
  ["objects", { kind: "customer", q: "Joes Dinner" }],
  ["try_list", { name: "Slipping", asked: "Tell me who's slipping", reading: "slipping" }],
  ["draft", { kind: "note", to: "acme", words: "Want your usual this week?" }],
  ["draft", { kind: "price", to: "Joe's Diner", items: [{ item: "salsa", unit_price_usd: 54.5 }] }],
  ["draft", { kind: "order", to: "lone star", items: [{ item: "FRY35", qty: 60 }], words: "Usual drop, please." }],
  ["keep_list", { name: "Fryer oil watch", asked: "Every Monday, show me anyone who buys fryer oil and hasn't in two weeks", measure: "days_since_item", item: "FRY35", op: "over", value: 14, every: "monday" }],
  ["drop_list", { name: "Fryer oil watch" }],
];

test("one copy of each answer: one text block, structuredContent only from 2025-06-18, no JSON text block", async () => {
  const db = fakeDb();
  for (const version of ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]) {
    const r = await ask("query", { table: "items" }, { db, version });
    assert.equal(r.content.length, 1, version);
    assert.equal(r.content[0].type, "text");
    assert.doesNotMatch(r.content[0].text, /^\s*[{[]/, `${version}: the text is the readable answer, not JSON`);
    assert.equal(Boolean(r.structuredContent), version >= "2025-06-18", version);
  }
});

test("a text-only reader gets every row and figure the structured answer holds, through every block that answers with data", async () => {
  const db = fakeDb();
  const gaps = [];
  for (const [name, args] of [...CALLS, ...MORE]) {
    if (name === "drop_list") await db.says(true);   // the owner turned on what was proposed, so there is one to ask about
    const r = await ask(name, args, { db });
    assert.equal(r.isError, undefined, `${name}: ${r.content[0].text}`);
    for (const m of unwritten(r.structuredContent, r.content[0].text)) gaps.push(`${name} ${JSON.stringify(args).slice(0, 50)}: ${m}`);
  }
  assert.deepEqual(gaps, [], "the text leaves these out");
  // client B: invoices only, so describe names what is missing; its rows carry B's names
  for (const [name, args] of [["describe", {}], ["describe", { table: "payments" }], ["readings", { which: ["gaps", "stock"] }], ["query", { table: "accounts" }]]) {
    const r = await ask(name, args, { key: KEY_B, db });
    assert.deepEqual(unwritten(r.structuredContent, r.content[0].text), [], `client B ${name}`);
    if (name === "query") assert.match(r.content[0].text, new RegExp(MARKER_B));
  }
});

test("the walk finds what a text leaves out", () => {
  assert.deepEqual(unwritten({ rows: [{ account: "Acme Foods", spend_usd: 20339 }], as_of: "2026-11-30" }, "| Acme Foods | $20,339 | as of Nov 30, 2026"), []);
  assert.deepEqual(unwritten({ rows: [{ account: "Acme Foods", spend_usd: 20339 }, { account: "Joe's Diner", spend_usd: 512 }] }, "| Acme Foods | $20,339 |"), ['rows[1].account: "Joe\'s Diner"', "rows[1].spend_usd: 512"]);
});
