/**
 * Test doubles for lib/mcp: a fake database that answers the
 * functions of migration 20261130000001_mcp_connector.sql for the keys it was given, the
 * distributor's files of 20261204000010_mcp_hubris.sql (client A holds Henderson Supply's made-up
 * files, scripts/fixtures/henderson/; client B an invented distributor whose every name carries
 * MARKER_B), and the three stores the connector writes: the owner's lists (20261212000001), drafts
 * and asks for a part (20261212000002). Every company and figure here is made up.
 */
import { assemble } from "../agent_store.js";
import { asksList } from "../ai_draft.js";
import { proposalAnswer } from "../owner_business.js";
import { readFileSync } from "node:fs";
import { hashKey } from "./keys.js";
import { importInvoices } from "../importer.js";
import { importBills } from "../bill_import.js";
import { importPurchaseOrders, importStockSheet } from "../stock.js";

const clone = (v) => JSON.parse(JSON.stringify(v));

export const KEY_A = "hbr_mcp_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
export const KEY_B = "hbr_mcp_BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
export const KEY_GONE = "hbr_mcp_CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC";
export const MARKER_B = "ZEBRA-MARKER-ONLY-IN-CLIENT-B";

const henderson = (p) => readFileSync(new URL(`../../scripts/fixtures/henderson/MADE-UP-henderson-${p}`, import.meta.url), "utf8");
/**
 * The orders Joe's Diner placed on Henderson's ordering page, each its usual order (the lines of its last
 * invoice): one placed Nov 26 and delivered Nov 30, one placed Nov 30 for Dec 3. mcp_hubris still hands them
 * over; the connector reads none of them since 2026-12-12 (ordering is not sold), and the tests hold that.
 */
export function ordersA(rows = importInvoices(henderson("invoice-lines.csv")).rows) {
  const joe = rows.filter((r) => r.who === "Joe's Diner");
  const last = joe.filter((r) => r.invoice === joe.at(-1).invoice);
  const lines = last.map((r) => ({ item: r.code, name: r.what, qty: r.qty, cents: r.unitCents }));
  const total = lines.reduce((s, l) => s + l.qty * l.cents, 0);
  return [
    { id: "o-1", number: 1001, client_id: A_ID, account: "Joe's Diner", date: "2026-11-26", delivery: "2026-11-30", note: "", lines, total, placed_at: "2026-11-26T15:00:00Z" },
    { id: "o-2", number: 1002, client_id: A_ID, account: "Joe's Diner", date: "2026-11-30", delivery: "2026-12-03", note: "back door please", lines, total, placed_at: "2026-11-30T16:30:00Z" },
  ];
}
let hubrisAOnce = null;
/** mcp_hubris for client A: Henderson Supply's setup, invoices and bills, and two page orders. */
export function hubrisA() {
  hubrisAOnce ??= (() => {
    const setup = JSON.parse(henderson("setup.json"));
    const rows = importInvoices(henderson("invoice-lines.csv")).rows;
    const bills = importBills(henderson("supplier-bills.csv")).rows;
    const files = { invoices: "henderson-invoices.csv", bills: "henderson-bills.csv" };
    return {
      client_id: A_ID,
      inputs: [
        { kind: "bills", name: files.bills, rows: bills, updated_at: "2026-11-30T08:00:00Z" },
        { kind: "stock_count", name: "henderson-stock-count.csv", rows: importStockSheet(henderson("stock-count.csv")).rows, updated_at: "2026-11-30T08:00:00Z" },
        { kind: "purchase_orders", name: "henderson-purchase-orders.csv", rows: importPurchaseOrders(henderson("purchase-orders.csv")).rows, updated_at: "2026-11-30T08:00:00Z" },
        { kind: "invoices", name: files.invoices, rows, updated_at: "2026-11-30T08:00:00Z" },
        { kind: "setup", name: null, rows: setup, updated_at: "2026-11-30T08:00:00Z" },
      ],
      orders: ordersA(rows),
    };
  })();
  return clone(hubrisAOnce);
}

/** mcp_hubris for client B: an invented distributor; its business, accounts and products all carry MARKER_B. */
export function hubrisB() {
  const rows = [];
  let line = 2;
  const weekly = (who, from, to) => {
    for (let d = from; d <= to; d += 7 * 86400000) {
      const when = new Date(d).toISOString().slice(0, 10);
      rows.push({ line, who, when, what: `${MARKER_B} flour`, code: "ZB-1", qty: 10, unitCents: 1500, cents: 15000, invoice: `B-${line++}` });
    }
  };
  // the Grill ordered every week to Oct 12, then nothing; the Deli still orders every week, to Nov 30
  weekly(`${MARKER_B} Grill`, Date.UTC(2026, 5, 1), Date.UTC(2026, 9, 12));
  weekly(`${MARKER_B} Deli`, Date.UTC(2026, 5, 1), Date.UTC(2026, 10, 30));
  rows.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
  return { client_id: B_ID, inputs: [{ kind: "invoices", name: `${MARKER_B}.csv`, rows, updated_at: "2026-11-30T08:00:00Z" },
    { kind: "setup", name: null, rows: { business: `${MARKER_B} Wholesale` }, updated_at: "2026-11-30T08:00:00Z" }], orders: [] };
}

const A_ID = "a1a1a1a1-0000-4000-8000-000000000001";
const B_ID = "b2b2b2b2-0000-4000-8000-000000000002";
/**
 * A database that knows three keys: A (live), B (live, another client) and GONE (revoked).
 * says(yes): the owner's answer in the app to every list that waits, kept as the app keeps it (lib/owner_business.js proposalAnswer).
 * Records every call it was asked, so a test can say what was and was not sent. Client A holds
 * Henderson's files; client B the invented distributor's. setup: what client A has told Hubris beside its own setup.
 */
export function fakeDb({ missing = false, status = "active", newMissing = false, hubris = true, failHubris = false, setup = null } = {}) {
  const clients = {
    [hashKey(KEY_A)]: { client_id: A_ID, company_name: "Made-Up Goods (test)", status, key_id: "k-a",
      hubris: hubris ? hubrisA : () => ({ client_id: A_ID, inputs: [], orders: [] }) },
    [hashKey(KEY_B)]: { client_id: B_ID, company_name: "Other Client (test)", status: "active", key_id: "k-b", hubris: hubrisB },
  };
  const calls = [];
  // each client's own lists as the app keeps them: no function here writes them for an assistant, as none does since 2026-12-22. The
  // drafts and asks for a part mcp_draft and mcp_part_ask keep (20261212000002_connector_parts.sql)
  const owns = new Map();
  // when each client's lists were last saved, by any hand: a test that sets owns itself is a save too
  const saves = new Map(), setOwn = owns.set.bind(owns);
  owns.set = (id, list) => { saves.set(id, (saves.get(id) ?? 0) + 1); return setOwn(id, list); };
  const savedAt = (id) => (owns.has(id) ? new Date(Date.UTC(2026, 11, 1, 10) + saves.get(id)).toISOString() : null);
  const drafts = [], told = new Map();   // told: what the app put in a client's setup with each answer
  const asks = [];
  // the changes waiting for the owner's yes, as mcp_change_propose keeps them (20261221000002_connector_proposals.sql)
  const proposals = [];
  const today = (list, c) => list.filter((x) => x.client_id === c.client_id).length;
  const db = {
    calls, owns, drafts, asks, proposals,
    async says(yes, { key = KEY_A, at = "2026-12-01T10:00:00.000Z" } = {}) {
      const c = clients[hashKey(key)], out = [];
      for (const p of proposals.filter((x) => x.client_id === c.client_id && x.status === "waiting" && asksList(x))) {
        const { data } = await db.rpc("mcp_hubris", { p_token_hash: hashKey(key) }), inputs = assemble(Object.fromEntries(data.inputs.map((r) => [r.kind, r])), []);
        const r = proposalAnswer(inputs, p, yes, { day: at.slice(0, 10), at });
        out.push(r);
        if (r.say) continue;
        if (r.own) owns.set(c.client_id, structuredClone(r.own));
        told.set(c.client_id, { ai_answers: r.setup.ai_answers, ai_refused: r.setup.ai_refused });
        p.status = r.status;
      }
      return out;
    },
    async rpc(name, args) {
      calls.push({ name, args });
      const notFound = { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
      if (missing) return notFound;
      const c = clients[args.p_token_hash];
      if (name === "mcp_auth") return { data: c ? [{ client_id: c.client_id, company_name: c.company_name, status: c.status, key_id: c.key_id }] : [], error: null };
      if (newMissing) return notFound;
      if (name === "mcp_hubris") {
        if (!c) return { data: null, error: null };
        if (failHubris) return { data: null, error: { message: "connection reset" } };
        const held = c.hubris();
        const more = { ...(c.client_id === A_ID ? setup : {}), ...told.get(c.client_id) };
        const h = Object.keys(more).length ? { ...held, inputs: held.inputs.map((i) => (i.kind === "setup" ? { ...i, rows: { ...i.rows, ...more } } : i)) } : held;
        return { data: owns.has(c.client_id) ? { ...h, inputs: [...h.inputs, { kind: "own", name: "Your own", rows: owns.get(c.client_id), updated_at: savedAt(c.client_id) }] } : h, error: null };
      }
      if (name === "mcp_draft") {
        if (!c) return { data: null, error: null };
        if (today(drafts, c) >= 30) return { data: { refused: "daily_cap", cap: 30 }, error: null };
        const row = { id: `d${String(drafts.length + 1).padStart(7, "0")}-0000-4000-8000-000000000000`, client_id: c.client_id, kind: args.p_kind, draft: structuredClone(args.p_draft), status: "waiting" };
        drafts.push(row);
        return { data: { id: row.id, status: row.status, created_at: "2026-12-12T10:00:00Z" }, error: null };
      }
      if (name === "mcp_change_propose") {
        if (!c) return { data: null, error: null };
        const id4 = (p) => JSON.stringify([p.action, p.target.kind, p.target.key, p.args]);
        const mine = proposals.filter((p) => p.client_id === c.client_id);
        const same = mine.find((p) => ["waiting", "refused"].includes(p.status) && id4(p.change) === id4(args.p_change));
        if (same) return { data: same.status === "waiting" ? { id: same.id, status: "waiting", already: true } : { refused: "said_no" }, error: null };
        if (mine.filter((p) => p.status === "waiting").length >= 20) return { data: { refused: "full", cap: 20 }, error: null };
        const row = { id: `e${String(proposals.length + 1).padStart(7, "0")}-0000-4000-8000-000000000000`, client_id: c.client_id, change: structuredClone(args.p_change), status: "waiting" };
        proposals.push(row);
        return { data: { id: row.id, status: "waiting", created_at: "2026-12-21T10:00:00Z" }, error: null };
      }
      if (name === "mcp_part_ask") {
        if (!c) return { data: null, error: null };
        if (today(asks, c) >= 20) return { data: { refused: "daily_cap", cap: 20 }, error: null };
        const row = { id: `a${String(asks.length + 1).padStart(7, "0")}-0000-4000-8000-000000000000`, client_id: c.client_id, words: args.p_words, tried: args.p_tried };
        asks.push(row);
        return { data: { id: row.id, created_at: "2026-12-12T10:00:00Z" }, error: null };
      }
      return notFound;
    },
  };
  return db;
}

export const ENV = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-role" };
