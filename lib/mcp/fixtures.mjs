/**
 * Test doubles for lib/mcp: a Record built from the engine's own golden export
 * (scripts/record-seal.golden.json, written by engine/scripts/seal_golden.py), so the seal check
 * is tested against exactly what the Python seal writes, and a fake database that answers the
 * four functions of migration 20261130000001_mcp_connector.sql for the keys it was given, and the
 * distributor's files of 20261204000010_mcp_hubris.sql: client A holds Henderson Supply's made-up
 * files (scripts/fixtures/henderson/), client B an invented distributor whose every name carries MARKER_B.
 * Every company, call and figure here is made up.
 */
import { readFileSync } from "node:fs";
import { hashKey } from "./keys.js";
import * as bank from "../bank.js";
import * as start from "../start.js";
import { buildReading } from "../reading.js";
import { fingerprint } from "../reading_api.js";
import { importBills, importInvoices } from "../importer.js";
import { importPurchaseOrders, importStockSheet } from "../stock.js";
import { findAll } from "../agent.js";
import { callFromFind } from "../calls.js";

const golden = JSON.parse(readFileSync(new URL("../../scripts/record-seal.golden.json", import.meta.url), "utf8"));
const clone = (v) => JSON.parse(JSON.stringify(v));

export const KEY_A = "hbr_mcp_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
export const KEY_B = "hbr_mcp_BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
export const KEY_GONE = "hbr_mcp_CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC";
export const MARKER_B = "ZEBRA-MARKER-ONLY-IN-CLIENT-B";

/** A referee call on top of the golden three: open, not sealed, graded on invoices. */
export const REFEREE_CALL = {
  id: "e0000004-0000-4000-8000-000000000004",
  status: "issued", kind: "referee_price", module: "pricing", channel: "any",
  action_text: "Raise the tune-up from $89 to $99.",
  expected_impact_usd: 1050,
  evidence: {
    referee: 1, move_kind: "price", per: "month", delta_p5: 900, delta_p95: 1200,
    grade: { kind: "price_realised", on: "what customers paid for tune-ups, and how many you did, on your invoices", by: "2027-01-17" },
    rests_on: [{ file: "price_list", lines: [2], says: "Tune-up, $89, 120 a month" }],
  },
  issued_at: "2026-11-30T15:00:00Z", notified_at: "2026-11-30T15:00:05Z",
  measured_impact_usd: null, measured_at: null, attribution: null, measurement_notes: null,
  created_at: "2026-11-30T14:59:00Z",
};

/** mcp_record's answer for the made-up client of the golden export. */
export function recordA() {
  const e = golden.export;
  const docs = Object.fromEntries(e.entries.filter((x) => x.entry === "called").map((x) => [x.document.directive_id, x.document]));
  const ev = (id) => ({ ...e.evidence[id].before, ...(e.evidence[id].after == null ? {} : { after: e.evidence[id].after }) });
  const d1 = "d0000001-0000-4000-8000-000000000001", d2 = "d0000002-0000-4000-8000-000000000002", d3 = "d0000003-0000-4000-8000-000000000003";
  const calls = [
    { id: d1, status: "done", kind: docs[d1].kind, module: docs[d1].module, channel: "amazon", action_text: docs[d1].action_text,
      expected_impact_usd: 412.37, evidence: ev(d1), issued_at: docs[d1].issued_at, notified_at: docs[d1].issued_at,
      measured_impact_usd: 350, measured_at: "2026-10-27T15:30:00.5Z", attribution: "direct", measurement_notes: "Recorded by hand as direct.", created_at: "2026-09-28T11:00:00Z" },
    { id: d2, status: "closed", kind: docs[d2].kind, module: docs[d2].module, channel: "amazon", action_text: docs[d2].action_text,
      expected_impact_usd: 1290, evidence: ev(d2), issued_at: docs[d2].issued_at, notified_at: docs[d2].issued_at,
      measured_impact_usd: null, measured_at: "2026-10-26T00:00:00Z", attribution: "none", measurement_notes: null, created_at: "2026-09-28T11:00:00Z" },
    { id: d3, status: "issued", kind: docs[d3].kind, module: docs[d3].module, channel: "amazon", action_text: docs[d3].action_text,
      expected_impact_usd: null, evidence: ev(d3), issued_at: docs[d3].issued_at, notified_at: null,
      measured_impact_usd: null, measured_at: null, attribution: null, measurement_notes: null, created_at: "2026-09-28T11:00:00Z" },
    clone(REFEREE_CALL),
  ];
  const seals = e.entries.map((x) => ({ ...clone(x), directive_id: x.document.directive_id, sealed_at: x.document.sealed_at }));
  return clone({
    client: { company_name: "Made-Up Goods (test)", status: "active" },
    calls, seals,
    public_head: { head: e.global.head, entries: e.global.entries, last_sealed_at: e.global.last_sealed_at },
  });
}

export const globalA = () => clone(golden.export.global);
export const goldenExport = () => clone(golden.export);
export const tampered = () => clone(golden.tampered);

/** A second client, whose words must never reach client A's answers. */
export function recordB() {
  return {
    client: { company_name: "Other Client (test)", status: "active" },
    calls: [{ ...clone(REFEREE_CALL), id: "b0000001-0000-4000-8000-000000000001", action_text: `Cut ${MARKER_B} to the old plan.` }],
    seals: [], public_head: { head: "0".repeat(64), entries: 0, last_sealed_at: null },
  };
}

const henderson = (p) => readFileSync(new URL(`../../scripts/fixtures/henderson/MADE-UP-henderson-${p}`, import.meta.url), "utf8");
/**
 * The orders Joe's Diner placed on Henderson's ordering page, each its usual order (the lines of its last
 * invoice): one placed Nov 26 and delivered Nov 30, one placed Nov 30 for Dec 3.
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
/** mcp_hubris for client A: Henderson Supply's setup, invoices and bills, one call out on Acme Foods, two page orders. */
export function hubrisA() {
  hubrisAOnce ??= (() => {
    const setup = JSON.parse(henderson("setup.json"));
    const rows = importInvoices(henderson("invoice-lines.csv")).rows;
    const bills = importBills(henderson("supplier-bills.csv")).rows;
    const files = { invoices: "henderson-invoices.csv", bills: "henderson-bills.csv" };
    const { finds } = findAll({ rows, bills, setup, files }, "2026-11-30");
    const acme = finds.find((f) => f.who === "Acme Foods" && f.kind === "slipping");
    const call = { ...callFromFind(acme, { clientId: A_ID, directiveId: "h-acme-1", issuedAt: "2026-11-30T14:00:00.000Z" }), state: "out" };
    return {
      client_id: A_ID,
      inputs: [
        { kind: "bills", name: files.bills, rows: bills, updated_at: "2026-11-30T08:00:00Z" },
        { kind: "stock_count", name: "henderson-stock-count.csv", rows: importStockSheet(henderson("stock-count.csv")).rows, updated_at: "2026-11-30T08:00:00Z" },
        { kind: "purchase_orders", name: "henderson-purchase-orders.csv", rows: importPurchaseOrders(henderson("purchase-orders.csv")).rows, updated_at: "2026-11-30T08:00:00Z" },
        { kind: "invoices", name: files.invoices, rows, updated_at: "2026-11-30T08:00:00Z" },
        { kind: "setup", name: null, rows: setup, updated_at: "2026-11-30T08:00:00Z" },
      ],
      calls: [call],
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
    { kind: "setup", name: null, rows: { business: `${MARKER_B} Wholesale` }, updated_at: "2026-11-30T08:00:00Z" }], calls: [], orders: [] };
}

/**
 * A database that knows three keys: A (live), B (live, another client) and GONE (revoked).
 * Records every call it was asked, so a test can say what was and was not sent.
 */
const A_ID = "a1a1a1a1-0000-4000-8000-000000000001";
const B_ID = "b2b2b2b2-0000-4000-8000-000000000002";
const fixture = (p) => readFileSync(new URL(`../../scripts/fixtures/${p}`, import.meta.url), "utf8");

/** The files client A sent through the upload page, as the page stores them: rewritten to three columns. */
export function uploadsA() {
  const statement = bank.rewrite(bank.readStatement(fixture("bank/MADE-UP-chase-checking.csv")));
  const invoices = bank.rewrite(bank.readInvoices(fixture("invoices/MADE-UP-jobber-like-invoices.csv")));
  const prices = start.pricesCsv({ jobs: [{ name: "A/C tune-up", price: "89", perMonth: "120" }, { name: "Capacitor", price: "245", perMonth: "14" }], share: "40" });
  const file = (id, kind, name, text, sent) => ({ id, report_type: kind, original_filename: name, row_count: text.split("\n").length - 2,
    period_start: null, period_end: null, uploaded_at: sent, storage_path: `${A_ID}/${id}/${name}`, text });
  return [
    file("f1000001-0000-4000-8000-000000000001", "bank_statement", "chase-june.csv", statement, "2026-11-30T16:00:00Z"),
    file("f1000002-0000-4000-8000-000000000002", "invoices", "jobber.csv", invoices, "2026-11-30T16:05:00Z"),
    file("f1000003-0000-4000-8000-000000000003", "price_list", "prices.csv", prices, "2026-11-30T16:06:00Z"),
  ];
}

/** Client A's published reading, built by lib/reading.js from the same statement, fingerprinted as the page checks it. */
export function readingA() {
  // made from the copy the upload page keeps, so its line numbers are the uploaded copy's
  const read = bank.readStatement(bank.rewrite(bank.readStatement(fixture("bank/MADE-UP-chase-checking.csv"))));
  const snap = buildReading({ read, analysis: bank.analyseStatement(read), today: new Date("2026-11-30T12:00:00Z"), owner: "Sam", file: "your Chase statement" });
  return { reading: { id: "r0000001", snapshot: snap, sha256: fingerprint(snap), approved_at: "2026-11-30T17:00:00Z" } };
}

/**
 * A database that knows three keys: A (live), B (live, another client) and GONE (revoked).
 * Records every call it was asked, so a test can say what was and was not sent. Client A has files
 * and a reading; client B has neither.
 */
export function fakeDb({ missing = false, status = "active", failRecord = false, newMissing = false, reading = true, uploads = true, hubris = true } = {}) {
  const clients = {
    [hashKey(KEY_A)]: { client_id: A_ID, company_name: "Made-Up Goods (test)", status, key_id: "k-a", record: recordA, global: globalA,
      files: uploads ? uploadsA() : [], reading: reading ? readingA : () => ({ reading: null }),
      hubris: hubris ? hubrisA : () => ({ client_id: A_ID, inputs: [], calls: [], orders: [] }) },
    [hashKey(KEY_B)]: { client_id: B_ID, company_name: "Other Client (test)", status: "active", key_id: "k-b", record: recordB, global: () => null,
      files: [], reading: () => ({ reading: null }), hubris: hubrisB },
  };
  const calls = [];
  const proposals = [];
  // each client's own watches as mcp_own_save keeps them (supabase/migrations/20261212000001_own_watches.sql)
  const owns = new Map();
  const store = new Map(Object.values(clients).flatMap((c) => c.files.map((f) => [f.storage_path, f.text])));
  const db = {
    calls, proposals, owns,
    storage: {
      from(bucket) {
        return {
          async download(path) {
            calls.push({ name: "storage.download", args: { bucket, path } });
            return store.has(path) && bucket === "intake" ? { data: new Blob([store.get(path)]), error: null } : { data: null, error: { message: "Object not found" } };
          },
        };
      },
    },
    async rpc(name, args) {
      calls.push({ name, args });
      const notFound = { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
      if (missing) return notFound;
      const c = clients[args.p_token_hash];
      if (name === "mcp_auth") return { data: c ? [{ client_id: c.client_id, company_name: c.company_name, status: c.status, key_id: c.key_id }] : [], error: null };
      if (name === "mcp_record") {
        if (failRecord) return { data: null, error: { message: "connection reset" } };
        return { data: c ? c.record() : null, error: null };
      }
      if (name === "mcp_global") return { data: c ? c.global() : null, error: null };
      if (newMissing) return notFound;
      if (name === "mcp_uploads") return { data: c ? { client_id: c.client_id, files: c.files.map(({ text, ...f }) => f) } : null, error: null };
      if (name === "mcp_reading") return { data: c ? c.reading() : null, error: null };
      if (name === "mcp_my_proposals") return { data: c ? proposals.filter((p) => p.client_id === c.client_id).slice().reverse().map(({ client_id, ...p }) => p) : null, error: null };
      if (name === "mcp_hubris") {
        if (!c) return { data: null, error: null };
        const h = c.hubris();
        return { data: owns.has(c.client_id) ? { ...h, inputs: [...h.inputs, { kind: "own", name: "Your own", rows: owns.get(c.client_id), updated_at: "2026-12-01T10:00:00Z" }] } : h, error: null };
      }
      if (name === "mcp_own_save") {
        if (!c) return { data: null, error: null };
        if (!Array.isArray(args.p_own) || args.p_own.length > 12) return { data: { refused: "too_many", cap: 12 }, error: null };
        owns.set(c.client_id, structuredClone(args.p_own));
        return { data: { saved: args.p_own.length }, error: null };
      }
      if (name === "mcp_propose") {
        if (!c) return { data: null, error: null };
        if (proposals.filter((p) => p.client_id === c.client_id).length >= 10) return { data: { refused: "daily_cap", cap: 10 }, error: null };
        const row = { id: `p000000${proposals.length + 1}-0000-4000-8000-000000000000`, client_id: c.client_id, move: args.p_move, source: args.p_source,
          status: "waiting", note: null, directive_id: null, created_at: "2026-12-01T10:00:00Z", decided_at: null };
        proposals.push(row);
        return { data: { id: row.id, status: row.status, created_at: row.created_at }, error: null };
      }
      return notFound;
    },
  };
  return db;
}

export const ENV = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-role" };
