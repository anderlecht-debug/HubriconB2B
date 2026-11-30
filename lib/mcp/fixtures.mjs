/**
 * Test doubles for lib/mcp: a Record built from the engine's own golden export
 * (scripts/record-seal.golden.json, written by engine/scripts/seal_golden.py), so the seal check
 * is tested against exactly what the Python seal writes, and a fake database that answers the
 * four functions of migration 20261130000001_mcp_connector.sql for the keys it was given.
 * Every company, call and figure here is made up.
 */
import { readFileSync } from "node:fs";
import { hashKey } from "./keys.js";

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

/**
 * A database that knows three keys: A (live), B (live, another client) and GONE (revoked).
 * Records every call it was asked, so a test can say what was and was not sent.
 */
export function fakeDb({ missing = false, status = "active", failRecord = false } = {}) {
  const clients = {
    [hashKey(KEY_A)]: { client_id: "a1a1a1a1-0000-4000-8000-000000000001", company_name: "Made-Up Goods (test)", status, key_id: "k-a", record: recordA, global: globalA },
    [hashKey(KEY_B)]: { client_id: "b2b2b2b2-0000-4000-8000-000000000002", company_name: "Other Client (test)", status: "active", key_id: "k-b", record: recordB, global: () => null },
  };
  const calls = [];
  const db = {
    calls,
    async rpc(name, args) {
      calls.push({ name, args });
      if (missing) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
      const c = clients[args.p_token_hash];
      if (name === "mcp_auth") return { data: c ? [{ client_id: c.client_id, company_name: c.company_name, status: c.status, key_id: c.key_id }] : [], error: null };
      if (name === "mcp_record") {
        if (failRecord) return { data: null, error: { message: "connection reset" } };
        return { data: c ? c.record() : null, error: null };
      }
      if (name === "mcp_global") return { data: c ? c.global() : null, error: null };
      return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
    },
  };
  return db;
}

export const ENV = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-role" };
