/**
 * Seal, act, grade (docs/history/SPEC.md sections 7 and 7.5): a find becomes a call, sealed on the
 * Record before anything is done about it, and graded later on the client's own files. The sealed
 * documents are the engine's own (engine/src/hubricon_engine/seal.py called_document and
 * measured_document), field for field, hashed and chained with the verifier's core
 * (assets/verify.js), so a Record built here passes the same check /verify and `node
 * scripts/verify-record.mjs` run.
 *
 *   callFromFind(find, { clientId, directiveId, issuedAt })  -> a directive: what is promised
 *   sealCalled(record, directive, sealedAt)                   -> record with the called entry
 *   grade(directive, measuredCents, { previous })            -> { creditedCents, landed, why }
 *   sealMeasured(record, directive, outcome, measuredAt)      -> record with the measured entry
 *   advance(state, next)                                      -> the next state, or an error
 *
 * Pure apart from the hashing: no DOM, no storage, no network.
 */
import { FORMAT, GENESIS, digest, leafOf, link } from "../assets/verify.js";

export const VERSION = 1; // seal.py VERSION
export const AT_ISSUE = "at_issue", AT_MEASUREMENT = "at_measurement";

/** Dollars as a fixed two-decimal string, rounded half away from zero (seal.py money). */
export function money(usd) {
  if (usd == null) return null;
  const n = Number(usd);
  if (!Number.isFinite(n) || typeof usd === "boolean") throw new Error(`${usd} is not an amount`);
  const c = Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-9);
  const s = (Math.abs(c) / 100).toFixed(2);
  return c < 0 ? `-${s}` : s;
}
/** A timestamp as UTC to the microsecond, Z-suffixed (seal.py stamp). */
export const stamp = (v) => (v == null ? null : new Date(v).toISOString().replace(/\.(\d{3})Z$/, ".$1000Z"));

/** The states a call moves through, and the only ways forward (section 7, "The life of a call"). */
export const STATES = {
  coming_up: ["called", "stopped"],
  needs_yes: ["called", "stopped"],
  called: ["out"],
  out: ["due"],
  due: ["landed", "missed"],
  landed: [], missed: [], stopped: [],
  // held back by the draw (lib/agent.js HOLD_BACK): sealed, sent nothing, measured, credited nothing
  held_back: [],
};
export function advance(state, next) {
  if (!(STATES[state] ?? []).includes(next)) throw new Error(`A call cannot go from ${state} to ${next}.`);
  return next;
}

/**
 * A find becomes a call: the move, and the dollars it should earn in its first thirty days, as a
 * range (a twelfth of the find's yearly range), with the middle as the expected figure.
 */
export function callFromFind(find, { clientId, directiveId, issuedAt, mandate = "house_rules" }) {
  // a find's worth is a year of it, so a call expects a twelfth in its 30 days; a one-off (a rebate's
  // credit, owed once) is expected whole, or grade() would cap a $924 credit at $77
  const per = find.once ? 1 : 12;
  const low = Math.floor(find.worth.low / per) / 100, high = Math.floor(find.worth.high / per) / 100;
  return {
    id: String(directiveId), client_id: String(clientId), channel: "hubris", module: find.kind, kind: find.kind,
    action_text: find.move, expected_impact_usd: Math.round(((low + high) / 2) * 100) / 100, band: [low, high],
    mandate, issued_at: issuedAt, grade: find.grade, band: [low, high], dedupe_key: `${find.kind}:${find.who}`,
    // the evidence as the engine keeps it: the range as delta_p5 and delta_p95, the account as a target field
    evidence: { rule: find.rule, file: find.evidence.file, lines: find.evidence.lines, account: find.who, delta_p5: low, delta_p95: high },
  };
}

/** seal.py TARGET_FIELDS: the subject a move acts on, as the evidence names it. */
export const TARGET_FIELDS = ["sku", "asin", "campaign_name", "scope", "item_id", "metric", "supplier", "family", "skus", "claim_keys", "brand_terms", "account"];
/** The evidence as it stood before the move: everything but what was added after (seal.py promise_evidence). */
const before = (ev) => Object.fromEntries(Object.entries(ev ?? {}).filter(([k]) => k !== "after"));
const band = (d) => (d.evidence?.delta_p5 == null || d.evidence?.delta_p95 == null ? null : [Number(d.evidence.delta_p5), Number(d.evidence.delta_p95)]);

/** The called document, exactly as seal.py writes it. */
export function calledDocument(d, sealedAt, sealed = AT_ISSUE) {
  if (!d.id) throw new Error("a move without an id cannot be sealed");
  if (!d.issued_at) throw new Error("never issued, so nothing was called");
  return {
    v: VERSION, entry: "called", client_id: String(d.client_id), directive_id: String(d.id), channel: d.channel ?? null, module: d.module ?? null,
    kind: d.kind ?? null, target: Object.fromEntries(TARGET_FIELDS.filter((k) => d.evidence?.[k] != null).map((k) => [k, d.evidence[k]])), dedupe_key: d.dedupe_key ?? null, action_text: d.action_text ?? null,
    expected_usd: money(d.expected_impact_usd), band_usd: band(d) ? { p5: money(band(d)[0]), p95: money(band(d)[1]) } : null,
    mandate: d.mandate ?? null, issued_at: stamp(d.issued_at), evidence_sha256: digest(before(d.evidence)), sealed, sealed_at: stamp(sealedAt),
  };
}

export function emptyRecord(clientId) {
  return { format: FORMAT, client_id: String(clientId), entries: [], head: GENESIS, evidence: {} };
}

function append(record, document, entryKey) {
  if (record.entries.some((e) => e.entry_key === entryKey)) throw new Error("sealed twice");
  const leaf = leafOf(document);
  const prev = record.head;
  const head = link(prev, leaf);
  const entry = { seq: record.entries.length + 1, entry: document.entry, entry_key: entryKey, document, leaf, prev_head: prev, head, global_prev_head: prev, global_head: head };
  return { ...record, entries: [...record.entries, entry], head };
}

/** Seal the call before anything is done about it: the Record holds the promise first. */
export function sealCalled(record, d, sealedAt) {
  const next = append(record, calledDocument(d, sealedAt), `called:${d.id}`);
  return { ...next, evidence: { ...next.evidence, [String(d.id)]: { before: before(d.evidence) } } };
}

/**
 * The grading rules (terms.html, the one list in grades.py): never above the promise; nothing under
 * $25; credited once; and it has to last, so a later measurement that finds less credits less. A
 * call landed when it made at least the low end of its range; unmeasurable counts nothing.
 */
export const GRADING = { floorCents: 2500 };
export function grade(d, measuredCents, { previousCreditedCents = 0, measurable = true } = {}) {
  if (!measurable || measuredCents == null) return { creditedCents: 0, landed: false, deltaCents: -previousCreditedCents, why: "unmeasurable: it counts nothing" };
  // a call with no dollar range (a reminder to a late account, lib/agent.js NO_RANGE) counts at most the cap sealed in
  // its evidence, the account's usual 30 days, and lands when anything above $25 is credited
  const ranged = Array.isArray(d.band);
  const promise = ranged ? Math.round(d.band[1] * 100) : Math.max(0, Math.round(d.cap_cents ?? d.evidence?.cap_cents ?? 0));
  let credited = Math.min(Math.max(0, measuredCents), promise);
  if (credited < GRADING.floorCents) credited = 0;
  const landed = ranged ? measuredCents >= Math.round(d.band[0] * 100) && measuredCents > 0 : credited > 0;
  return { creditedCents: credited, landed, deltaCents: credited - previousCreditedCents,
    why: measuredCents > promise ? (ranged ? "credited at the promise, never above it" : "credited at its usual 30 days, never above it")
      : credited === 0 ? "under $25 counts nothing" : "credited as measured" };
}

/** Seal the measurement, answering the called entry; a re-measurement names the one it replaces. */
export function sealMeasured(record, d, { measuredUsd, grade: g, status, after = null }, measuredAt) {
  const called = record.entries.find((e) => e.entry_key === `called:${d.id}`);
  if (!called) throw new Error("graded before it was called: nothing to answer");
  const earlier = [...record.entries].reverse().find((e) => e.entry === "measured" && e.document.directive_id === String(d.id));
  const document = {
    v: VERSION, entry: "measured", client_id: String(d.client_id), directive_id: String(d.id), called_leaf: called.leaf,
    supersedes: earlier ? earlier.leaf : null, measured_usd: money(measuredUsd), grade: g, status, measured_at: stamp(measuredAt),
    after_sha256: after == null ? null : digest(after), sealed: AT_MEASUREMENT, sealed_at: stamp(measuredAt),
  };
  const next = append(record, document, `measured:${d.id}:${document.measured_at}`);
  const ev = next.evidence[String(d.id)] ?? {};
  return { ...next, evidence: { ...next.evidence, [String(d.id)]: after == null ? ev : { ...ev, after } } };
}
