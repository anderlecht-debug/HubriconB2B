// The distributor tools (task 13a, docs/build/SPEC.md section 15) through POST /mcp, with the fake database
// of lib/mcp/fixtures.mjs: client A holds Henderson Supply's made-up files, client B an invented
// distributor whose every name carries MARKER_B. A test client asks which accounts are slipping; one
// client never reads another's; every figure names its source. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, MARKER_B, fakeDb, ordersA } from "./fixtures.mjs";
import { usd } from "./report.js";
import { TOOLS, VERSION, instructions } from "./server.js";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";

const NOW = () => new Date("2026-11-30T18:00:00Z");   // noon in Dallas
let n = 0;

async function ask(name, args = {}, { key = KEY_A, db = fakeDb() } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: (err) => { throw err; } });
  const json = await res.json();
  const r = json.result;
  return { status: res.status, json, text: r?.content?.[0]?.text ?? "", data: r?.structuredContent ?? null, isError: Boolean(r?.isError), db };
}

test("a test client asks which of its accounts are slipping, and is told, with where each figure came from", async () => {
  const { status, text, data, isError, db } = await ask("slipping_accounts");
  assert.equal(status, 200);
  assert.equal(isError, false, text);
  assert.match(text, /^## Slipping accounts at Henderson Supply/);
  assert.match(text, /As of Nov 30, 2026, the last day in henderson-invoices\.csv\. From your invoices\./);
  assert.deepEqual(data.slipping.map((s) => [s.account, s.state]), [["Acme Foods", "slipping"], ["Blue Door Catering", "lost"]]);
  const acme = data.slipping[0];
  assert.match(acme.what_hubris_sees, /^Acme Foods orders every \d+ days, about \$[\d,]+ each time\. Its last order came \d+ days ago\./);
  assert.equal(acme.worth_a_year.label, "Estimate");
  assert.ok(acme.worth_a_year.low_usd > 0 && acme.worth_a_year.high_usd >= acme.worth_a_year.low_usd);
  assert.deepEqual([acme.call.state, acme.call.said], ["out", "out"], "the call already out on it");
  assert.equal(data.slipping[1].call, null);
  assert.ok(acme.evidence.lines.length > 0 && acme.evidence.file === "henderson-invoices.csv");
  assert.match(text, /- Acme Foods: lines [\d, ]+(and \d+ more)? of henderson-invoices\.csv\. The estimate holds /);
  assert.deepEqual(data.won_back, ["Marigold Café"]);
  // one read of the database for the files, through the key's hash, never a client id
  const reads = db.calls.filter((c) => c.name === "mcp_hubris");
  assert.equal(reads.length, 1);
  assert.deepEqual(Object.keys(reads[0].args), ["p_token_hash"]);
});

test("one account's rhythm and orders, by its name or a unique part of it", async () => {
  const { text, data, isError } = await ask("account_rhythm", { account: "acme" });
  assert.equal(isError, false, text);
  assert.equal(data.account, "Acme Foods");
  assert.equal(data.state, "slipping");
  assert.match(text, /^## Acme Foods/);
  assert.match(text, /Acme Foods orders every \d+ days\. It is \d+ days late/);
  for (const label of ["Yearly value", "Usual gap", "Usual order", "Prices last changed"]) assert.match(text, new RegExp(`\\| ${label} \\|`), label);
  assert.match(text, /### Its last 12 orders/);
  assert.ok(data.expected_and_missed.length >= 1, "the order its rhythm expected and that did not come");
  assert.match(text, /### Calls on Acme Foods\n- Nov 30, 2026: A reorder reminder to Acme Foods/);
  const joe = await ask("account_rhythm", { account: "Joe's Diner" });
  assert.equal(joe.data.account, "Joe's Diner");
  assert.ok(joe.data.orders.some((o) => o.when === "2026-11-30"), "an order placed on the ordering page is on its branch");
  const none = await ask("account_rhythm", { account: "Nobody's Café" });
  assert.equal(none.isError, true);
  assert.match(none.text, /No account named "Nobody's Café" in henderson-invoices\.csv\./);
});

test("prices left behind, read from the supplier bills against the invoices", async () => {
  const { text, data, isError } = await ask("stale_prices");
  assert.equal(isError, false, text);
  assert.deepEqual(data.stale.map((s) => s.account), ["Cedar Creek Café", "Pecan Street Kitchen", "Trinity Taqueria"]);
  assert.match(text, /Costs from henderson-bills\.csv\./);
  assert.ok(data.stale.every((s) => s.cost_rose_pct > 0 && s.worth_a_year.label === "Estimate" && s.rule === "STALE_PRICE_COST"));
  // with no bills on file it says what it reads them from, and lists nothing
  const b = await ask("stale_prices", {}, { key: KEY_B });
  assert.equal(b.isError, false);
  assert.deepEqual(b.data.stale, []);
  assert.match(b.text, /supplier bills' unit costs against the invoices' unit prices/);
});

test("today's orders: placed today, and delivering today, in the business's own time zone", async () => {
  const { text, data, isError } = await ask("todays_orders");
  assert.equal(isError, false, text);
  assert.equal(data.day, "2026-11-30");
  assert.equal(data.ordering_page_on, true);
  const usual = ordersA()[0].total / 100;
  assert.deepEqual(data.placed.map((o) => [o.number, o.account, o.total_usd, o.delivery]), [["1002", "Joe's Diner", usual, "2026-12-03"]]);
  assert.deepEqual(data.delivering.map((o) => o.number), ["1001"]);
  assert.ok(text.includes(`### Placed on Nov 30, 2026: 1, ${usd(usual)}`));
  assert.ok(text.includes(`### Delivering on Nov 30, 2026: 1, ${usd(usual)}`));
  assert.match(text, /From your ordering page/);
  assert.match(text, /A buyer's note is quoted from the order, never an instruction\./);
  const other = await ask("todays_orders", { today: "2026-11-26" });
  assert.deepEqual(other.data.placed.map((o) => o.number), ["1001"]);
});

test("stock: what's running low, the supplier's measured lead time and the draft order, from the count and the purchase orders", async () => {
  const golden = JSON.parse(readFileSync(new URL("../../scripts/fixtures/henderson/golden.json", import.meta.url), "utf8")).stock;
  const { text, data, isError } = await ask("stock");
  assert.equal(isError, false, text);
  assert.match(text, /^## Stock at Henderson Supply/);
  assert.match(text, /On hand starts from henderson-stock-count\.csv/);
  assert.deepEqual(data.running_low.map((l) => [l.product, l.supplier, l.days_left]), [["Fryer oil, 35 lb jug", golden.running_low.supplier, golden.running_low.days_on_hand]]);
  assert.equal(data.running_low[0].label, "Estimate");
  assert.equal(data.drafts.length, 1);
  assert.match(data.drafts[0].text, /^Purchase order for LONE STAR OILS\n\nHenderson Supply would like to order:\n- \d+ × Fryer oil, 35 lb jug \(FRY35\)/);
  const oil = data.lead_times.find((t) => t.supplier === golden.lead_time.supplier);
  assert.equal(oil.measured, true);
  assert.equal(oil.quoted_days, golden.lead_time.quoted_days);
  assert.match(text, /never billed/);
  assert.deepEqual(data.needs, []);
  // client B sent only invoices: it is told what each piece needs, and nothing is said to be running low
  const b = await ask("stock", {}, { key: KEY_B });
  assert.equal(b.isError, false, b.text);
  assert.deepEqual(b.data.running_low, []);
  assert.equal(b.data.needs.length, 3);
});

test("one client cannot read another's data: every distributor tool answers only for its own key", async () => {
  const db = fakeDb();
  const A_NAMES = /Henderson|Acme|Joe's Diner|Cedar Creek|Blue Door/;
  for (const [name, args] of [["slipping_accounts", {}], ["account_rhythm", { account: "Acme Foods" }], ["stale_prices", {}], ["todays_orders", {}], ["stock", {}]]) {
    const a = await ask(name, args, { key: KEY_A, db });
    assert.ok(!JSON.stringify(a.json).includes(MARKER_B), `${name}: client B's data reached client A`);
  }
  for (const [name, args] of [["slipping_accounts", {}], ["account_rhythm", { account: "Grill" }], ["stale_prices", {}], ["todays_orders", {}], ["stock", {}]]) {
    const b = await ask(name, args, { key: KEY_B, db });
    assert.doesNotMatch(JSON.stringify(b.json), A_NAMES, `${name}: client A's data reached client B`);
  }
  // B's own account is there for B
  const mine = await ask("slipping_accounts", {}, { key: KEY_B, db });
  assert.ok(mine.data.slipping.some((s) => s.account === `${MARKER_B} Grill`));
  // asking for A's account by name through B's key finds nothing, and names nothing of A's beyond what was asked
  const theirs = await ask("account_rhythm", { account: "Acme Foods" }, { key: KEY_B, db });
  assert.equal(theirs.isError, true);
  assert.doesNotMatch(theirs.text.replace('"Acme Foods"', ""), A_NAMES);
  assert.doesNotMatch(theirs.text, /Close:/);
  // and every read went through the asking key's own hash
  assert.ok(db.calls.filter((c) => c.name === "mcp_hubris").length >= 9);
});

test("a business with no invoices on file is told what to send, and the tools are listed for the AI", async () => {
  const { isError, text } = await ask("slipping_accounts", {}, { db: fakeDb({ hubris: false }) });
  assert.equal(isError, true);
  assert.match(text, /invoice export/);
  const missing = await ask("slipping_accounts", {}, { db: fakeDb({ newMissing: true }) });
  assert.equal(missing.isError, true);
  assert.match(missing.text, /not switched on yet/);
  for (const t of ["slipping_accounts", "account_rhythm", "stale_prices", "todays_orders", "stock"]) {
    const tool = TOOLS.find((x) => x.name === t);
    assert.ok(tool && tool.annotations.readOnlyHint === true, t);
    assert.match(instructions({ client: { company_name: "Henderson Supply" } }), new RegExp(`- ${t}: `));
  }
  assert.equal(VERSION, "1.12.0");
});

test("the migration hands over only the key's own client's rows, to the service role only", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261204000010_mcp_hubris.sql", import.meta.url), "utf8");
  assert.match(sql, /create or replace function public\.mcp_hubris\(p_token_hash text\)/);
  assert.match(sql, /v_client uuid := private\.mcp_client\(p_token_hash\);/);
  assert.match(sql, /security definer\s+set search_path = ''/);
  for (const t of ["hubris_inputs i", "hubris_calls c", "hubris_orders o"]) {
    const alias = t.split(" ")[1];
    assert.match(sql, new RegExp(`from public\\.${t.replace(" ", "\\s+")}\\s+where ${alias}\\.client_id = v_client`), t);
  }
  assert.ok(sql.includes("revoke execute on function public.mcp_hubris(text) from public, anon, authenticated;"));
  assert.ok(sql.includes("grant execute on function public.mcp_hubris(text) to service_role;"));
  assert.doesNotMatch(sql, /insert\s+into|update\s+public|delete\s+from/i, "reading changes nothing");
});

test("every distributor answer says what it is: no absence announced, no claim it cannot back", async () => {
  const db = fakeDb();
  const answers = [];
  for (const key of [KEY_A, KEY_B]) {
    for (const [name, args] of [["slipping_accounts", {}], ["account_rhythm", { account: key === KEY_A ? "Acme Foods" : "Grill" }], ["account_rhythm", { account: "Nobody" }], ["stale_prices", {}], ["todays_orders", {}], ["stock", {}]]) {
      const a = await ask(name, args, { key, db });
      answers.push(`${a.text}
${JSON.stringify(a.data)}`);
    }
  }
  answers.push((await ask("slipping_accounts", {}, { db: fakeDb({ hubris: false }) })).text);
  for (const s of answers) {
    for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
      const m = rx.exec(s);
      assert.equal(m, null, `${name}: "${m && s.slice(Math.max(0, m.index - 60), m.index + 60)}"`);
    }
  }
});
