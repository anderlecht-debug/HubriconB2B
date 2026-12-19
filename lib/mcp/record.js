/**
 * The Record: a client's own calls, one call in full, and the seal check, which the connector's my_record folds into one
 * answer (myRecord, at the end).
 *
 * Everything here is shaped from what two database functions return for one key and nothing else
 * (migration 20261130000001_mcp_connector.sql): mcp_record (the client's calls past draft, the
 * Seal's entries for them, the public head) and mcp_global (the public chain's leaves from the
 * client's first entry). Neither takes a client id: the key's hash finds the client inside the
 * database, so no answer here can hold another client's rows.
 *
 * The seal check builds the same file a Record export holds (engine seal.bundle) and runs the
 * same verifier hubricon.com/verify and `node verify-record.mjs` run (assets/verify.js carries its core),
 * so the client's AI checks a seal exactly the way anyone else can.
 */
import { readFileSync } from "node:fs";
// assets/verify.js, not scripts/verify-record.mjs: scripts/ is never deployed (.vercelignore), and
// scripts/verify-record.test.mjs holds the two copies of the core byte for byte.
import { verifyBundle, short, FORMAT, GENESIS } from "../../assets/verify.js";
import { ToolError } from "./protocol.js";
import { day, join, table, usd as roundUsd } from "./report.js";

/** A sealed figure exactly: whole dollars as $1,050, anything else to the cent ($690.50). A Record never rounds. */
export function usd(v) {
  if (v == null || !Number.isFinite(Number(v))) return roundUsd(v);
  const x = Number(v);
  if (Number.isInteger(x)) return roundUsd(x);
  return `${x < 0 ? "−" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const GOLDEN = JSON.parse(readFileSync(new URL("./grades.golden.json", import.meta.url), "utf8"));
export const GRADES = Object.fromEntries(GOLDEN.kinds.map((k) => [k.key, k]));
export const gradeWord = (key) => GRADES[key]?.word ?? (key ? String(key).replace(/_/g, " ") : "unrecorded");

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const isoDay = (ts) => (ts ? String(ts).slice(0, 10) : null);
const MOVE_KIND = { price: "what you charge", cost: "what you pay", other: "other" };

/** A call's band: the called entry's band_usd when sealed (sealed: true), else the band its row carries (sealed: false). */
function bandOf(d, called) {
  const b = called?.document?.band_usd;
  if (b && num(b.p5) != null && num(b.p95) != null) return { low: num(b.p5), high: num(b.p95), sealed: true };
  const ev = d.evidence ?? {};
  if (num(ev.delta_p5) != null && num(ev.delta_p95) != null) return { low: num(ev.delta_p5), high: num(ev.delta_p95), sealed: false };
  return null;
}

/** One call as the client's AI reads it. */
export function shapeCall(d, entries, today) {
  const mine = entries.filter((e) => String(e.directive_id) === String(d.id));
  const called = mine.find((e) => e.entry === "called") ?? null;
  const measured = mine.filter((e) => e.entry === "measured");
  const ev = d.evidence ?? {};
  const grade = ev.grade && typeof ev.grade === "object" ? ev.grade : null;
  const band = bandOf(d, called);
  const per = ev.per === "month" || ev.per === "once" ? ev.per : null;
  const measuredUsd = d.measured_at ? num(d.measured_impact_usd) : null;

  let status, standing;
  if (d.status === "declined") { status = "not made"; standing = "You declined it."; }
  else if (d.status === "lapsed") { status = "not made"; standing = "Nobody answered it, so it was not made."; }
  else if (measuredUsd != null) {
    status = "graded";
    const where = band ? (measuredUsd < band.low ? "below" : measuredUsd > band.high ? "above" : "inside") : null;
    standing = `Graded ${d.attribution ? `${gradeWord(d.attribution)} ` : ""}on ${day(d.measured_at)}: ${usd(measuredUsd)}${per === "month" ? " a month" : ""}`
      + (where ? `, ${where} its ${band.sealed ? "sealed range" : "range (not sealed)"} of ${usd(band.low)} to ${usd(band.high)}.` : ".")
      + (d.attribution ? "" : " What kind of grade it is was not recorded.");
  } else if (d.status === "closed") { status = "closed"; standing = "Closed without a grade: it could not be measured apart from everything else, so nothing was counted."; }
  else {
    status = "open";
    const by = grade?.by ?? null;
    standing = by
      ? (by < today ? `Its grade was due by ${day(by)} and is not recorded yet.` : `Called. Its grade is due by ${day(by)}.`)
      : "Called. Not graded yet.";
  }
  const where = measuredUsd != null && band ? (measuredUsd < band.low ? "below" : measuredUsd > band.high ? "above" : "inside") : null;

  return {
    ref: String(d.id).slice(0, 8),
    id: d.id,
    seal: called ? short(called.leaf) : null,
    move: d.action_text,
    about: MOVE_KIND[ev.move_kind] ?? (d.module ? String(d.module) : null),
    expected_usd: num(d.expected_impact_usd),
    range: band ? { low_usd: band.low, high_usd: band.high, sealed: band.sealed } : null,
    per,
    called_on: isoDay(d.issued_at),
    reached_you_on: isoDay(d.notified_at),
    graded_how: grade ? { kind: gradeWord(grade.kind), means: GRADES[grade.kind]?.means ?? null, on: grade.on ?? null, due_by: grade.by ?? null } : null,
    status,
    standing,
    grade: measuredUsd != null ? {
      usd: measuredUsd, on: isoDay(d.measured_at), kind: gradeWord(d.attribution), against_range: where, notes: d.measurement_notes ?? null,
    } : null,
    rests_on: Array.isArray(ev.rests_on) ? ev.rests_on.map((r) => ({ file: r.file ?? null, lines: r.lines ?? null, says: r.says ?? null })) : [],
    sealed: called ? {
      seal: short(called.leaf), leaf: called.leaf, entry: called.seq, at: called.sealed_at ?? called.document?.sealed_at ?? null,
      when: called.document?.sealed === "late" ? "sealed late: after the call was issued" : "sealed when the call was issued",
      grades_sealed: measured.length,
    } : null,
  };
}

/** The Record from mcp_record's answer: { company, calls, summary, seals }. */
export function shapeRecord(payload, today) {
  if (!payload || typeof payload !== "object") throw new Error("mcp_record returned nothing");
  const entries = (payload.seals ?? []).slice().sort((a, b) => a.seq - b.seq);
  const calls = (payload.calls ?? []).map((d) => shapeCall(d, entries, today));
  const by = (s) => calls.filter((c) => c.status === s);
  const graded = by("graded");
  // a grade is added up only when it says what kind of grade it is and what period it covers: an
  // older grade without both is shown on its own row and never summed into a total
  const addable = (c) => c.per && c.grade.kind !== "unrecorded";
  const sum = (per) => graded.filter((c) => addable(c) && c.per === per).reduce((a, c) => a + c.grade.usd, 0);
  const open = by("open").filter((c) => c.graded_how?.due_by).sort((a, b) => (a.graded_how.due_by < b.graded_how.due_by ? -1 : 1));
  return {
    company: payload.client?.company_name ?? null,
    calls,
    summary: {
      calls: calls.length,
      open: by("open").length,
      graded: graded.length,
      not_made: by("not made").length,
      closed: by("closed").length,
      // only against a range that was sealed: a range written down but never sealed proves nothing
      graded_against_sealed_range: {
        inside: graded.filter((c) => c.range?.sealed && c.grade.against_range === "inside").length,
        above: graded.filter((c) => c.range?.sealed && c.grade.against_range === "above").length,
        below: graded.filter((c) => c.range?.sealed && c.grade.against_range === "below").length,
      },
      graded_usd_a_month: sum("month"),
      graded_usd_once: sum("once"),
      graded_not_added: graded.filter((c) => !addable(c)).length,
      next_grade_due: open.length ? { ref: open[0].ref, move: open[0].move, by: open[0].graded_how.due_by } : null,
      open_without_a_grading_day: by("open").filter((c) => !c.graded_how?.due_by).length,
    },
    seals: {
      entries: entries.length,
      head: entries.length ? entries[entries.length - 1].head : GENESIS,
      public_head: payload.public_head?.head ?? null,
      public_entries: payload.public_head?.entries ?? null,
    },
    entries,
    rows: payload.calls ?? [],
  };
}

/** The one call a reference names: its first characters, or its seal. */
export function findCall(record, ref) {
  const r = String(ref ?? "").trim().toLowerCase().replace(/^#/, "");
  if (r.length < 4) throw new ToolError("Name the call by the first 4 or more characters of its reference or its seal, as my_record lists them.");
  const hits = record.calls.filter((c) => String(c.id).toLowerCase().startsWith(r) || (c.sealed && c.sealed.leaf.startsWith(r)));
  if (hits.length === 1) return hits[0];
  if (!hits.length) {
    throw new ToolError(`No call on this Record starts with ${JSON.stringify(r)}. ${record.calls.length ? `The calls are: ${record.calls.map((c) => `${c.ref} (${c.move})`).join("; ")}.` : "The Record holds no calls yet."}`);
  }
  throw new ToolError(`${hits.length} calls start with ${JSON.stringify(r)}: ${hits.map((c) => `${c.ref} (${c.move})`).join("; ")}. Give more characters.`);
}

const rangeText = (c) => (c.range ? `${usd(c.range.low_usd)} to ${usd(c.range.high_usd)}${c.per === "month" ? " a month" : c.per === "once" ? ", once" : ""}${c.range.sealed ? "" : " (not sealed)"}` : "—");
const expectedText = (c) => (c.expected_usd == null ? "—" : `${usd(c.expected_usd)}${c.per === "month" ? " a month" : c.per === "once" ? ", once" : ""}`);

// ==================================================================== my_record --
export function myRecordAnswer(record) {
  const s = record.summary;
  const who = record.company ? `${record.company}'s Record` : "Your Record";
  if (!record.calls.length) {
    return {
      text: join(`## ${who}`, "It holds no calls yet. Each call is written here with its expected dollars and range before the move, sealed, then graded on your own numbers."),
      data: { company: record.company, summary: s, calls: [], seals: record.seals },
    };
  }
  const head = [
    `${s.calls} call${s.calls === 1 ? "" : "s"}: ${s.open} open, ${s.graded} graded${s.closed ? `, ${s.closed} closed without a grade` : ""}${s.not_made ? `, ${s.not_made} not made` : ""}.`,
    (() => { const g = s.graded_against_sealed_range; const n = g.inside + g.above + g.below; return n ? `Graded against their sealed ranges: ${g.inside} inside, ${g.above} above, ${g.below} below.` : ""; })(),
    s.graded_usd_a_month ? `Graded calls that pay each month measured ${usd(s.graded_usd_a_month)} a month together, misses counted at what they earned.` : "",
    s.graded_usd_once ? `Graded one-off calls measured ${usd(s.graded_usd_once)} together.` : "",
    s.graded_not_added ? `${s.graded_not_added} graded call${s.graded_not_added === 1 ? " carries" : "s carry"} no recorded kind of grade or period, so ${s.graded_not_added === 1 ? "it is" : "they are"} shown on ${s.graded_not_added === 1 ? "its" : "their"} own row and not added into any total.` : "",
    s.next_grade_due ? `Next grade due: ${s.next_grade_due.move} (${s.next_grade_due.ref}), by ${day(s.next_grade_due.by)}.` : "",
    s.open_without_a_grading_day ? `${s.open_without_a_grading_day} open call${s.open_without_a_grading_day === 1 ? " has" : "s have"} no grading day set.` : "",
  ].filter(Boolean).join(" ");
  const rows = record.calls.map((c) => [c.ref, c.move, expectedText(c), rangeText(c), c.status === "graded" ? `graded ${usd(c.grade.usd)}, ${c.grade.against_range ?? "no range"}` : c.status === "open" && c.graded_how?.due_by ? `open, due ${day(c.graded_how.due_by)}` : c.status, c.seal ?? "not sealed"]);
  const text = join(
    `## ${who}`,
    head,
    table(["Ref", "The move", "Expected", "Range", "Where it stands", "Seal"], rows),
    record.seals.entries
      ? `The Seal: ${record.seals.entries} entr${record.seals.entries === 1 ? "y" : "ies"} on this Record, chained to the public head Hubricon publishes. my_record with a call opens it in full; the seal check follows.`
      : "None of these calls is on the Seal yet. my_record with a call opens it in full.",
  );
  return { text, data: { company: record.company, summary: s, calls: record.calls, seals: record.seals } };
}

// ==================================================================== one call --
export function getCallAnswer(c) {
  const text = join(
    `## The call ${c.ref}${c.seal ? ` · seal ${c.seal}` : ""}`,
    `**${c.move}**`,
    [
      `- **Expected:** ${expectedText(c)}${c.range ? `, in a ${c.range.sealed ? "sealed range" : "range"} of ${rangeText(c)}` : ""}.`,
      c.about ? `- **About:** ${c.about}.` : "",
      c.called_on ? `- **Called:** ${day(c.called_on)}${c.reached_you_on ? `; it reached you ${day(c.reached_you_on)}` : ""}.` : "",
      c.graded_how ? `- **How it is graded:** ${c.graded_how.kind}${c.graded_how.on ? `, on ${c.graded_how.on}` : ""}${c.graded_how.due_by ? `, due by ${day(c.graded_how.due_by)}` : ""}. (${c.graded_how.kind}: ${c.graded_how.means})` : "",
      `- **Where it stands:** ${c.standing}`,
      c.grade?.notes ? `- **The grade's note:** ${c.grade.notes}` : "",
    ].filter(Boolean).join("\n"),
    c.rests_on.length ? ["### What it rests on, from your own files", c.rests_on.map((r, i) => `${i + 1}. ${r.file ?? "a file"}${r.lines?.length ? `, line${r.lines.length === 1 ? "" : "s"} ${r.lines.join(", ")}` : ""}: ${r.says ?? ""}`).join("\n")].join("\n\n") : "",
    c.sealed ? `### Its seal\n\nEntry ${c.sealed.entry} on your Record, ${c.sealed.when}${c.sealed.at ? ` (${day(c.sealed.at)})` : ""}. Seal ${c.sealed.seal}; the full leaf is ${c.sealed.leaf}. ${c.sealed.grades_sealed ? `Its grade is sealed too (${c.sealed.grades_sealed} entr${c.sealed.grades_sealed === 1 ? "y" : "ies"}).` : ""} The seal check below recomputes it.`
      : "### Its seal\n\nThis call is not on the Seal.",
    "The move is yours to make, or to leave. Hubricon changes nothing in your accounts.",
  );
  return { text, data: c };
}

// =============================================================== the seal check --
const promiseEvidence = (ev) => Object.fromEntries(Object.entries(ev ?? {}).filter(([k]) => k !== "after"));
/**
 * Dollars as a two-decimal string, rounded half away from zero on the number's shortest decimal
 * form: what engine seal.money() writes (Decimal(str(value)).quantize(ROUND_HALF_UP)). JavaScript's
 * toFixed rounds the binary value instead, so 2.675 would come out 2.67 where the seal says 2.68.
 */
export function money2(v) {
  const x = num(v);
  if (x == null) return null;
  const text = String(Math.abs(x));
  if (/e/i.test(text)) return (Math.sign(x) * Math.round(Math.abs(x) * 100) / 100).toFixed(2);
  const [whole, frac = ""] = text.split(".");
  let cents = BigInt(whole) * 100n + BigInt((frac + "00").slice(0, 2));
  if ((frac[2] ?? "0") >= "5") cents += 1n;
  if (cents === 0n) return "0.00";
  const out = `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
  return x < 0 ? `-${out}` : out;
}
const fixed2 = money2;

/** The Record as an export's record-seal.json holds it (engine seal.bundle), from the two answers. */
export function bundleOf(record, global, generatedAt = new Date().toISOString()) {
  const rows = record.entries;
  const sealedIds = new Set(rows.map((r) => String(r.directive_id ?? "")).filter(Boolean));
  const evidence = {};
  for (const d of [...record.rows].sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
    if (sealedIds.has(String(d.id))) evidence[String(d.id)] = { before: promiseEvidence(d.evidence), after: (d.evidence ?? {}).after ?? null };
  }
  const keep = ["seq", "global_seq", "entry", "entry_key", "document", "leaf", "prev_head", "head", "global_prev_head", "global_head"];
  return {
    format: FORMAT,
    client_id: rows[0]?.document?.client_id ?? null,
    generated_at: generatedAt,
    status: rows.length ? "sealed" : "empty",
    entries: rows.map((r) => Object.fromEntries(keep.map((k) => [k, r[k] ?? null]))),
    head: rows.length ? rows[rows.length - 1].head : GENESIS,
    evidence,
    global: rows.length && global && Array.isArray(global.leaves) && global.from_seq != null
      ? { head: global.head, entries: global.entries, last_sealed_at: global.last_sealed_at ?? null, from_seq: global.from_seq, leaves: global.leaves }
      : null,
  };
}

/** What the sealed words say against what the Record shows now, for one call. */
function matchesNow(c, record) {
  const d = record.rows.find((r) => String(r.id) === String(c.id));
  const doc = record.entries.find((e) => e.entry === "called" && String(e.directive_id) === String(c.id))?.document;
  if (!d || !doc) return [];
  const out = [];
  out.push({ what: "the move's words", same: doc.action_text === d.action_text });
  out.push({ what: "the expected dollars", same: doc.expected_usd === fixed2(d.expected_impact_usd) });
  const ev = d.evidence ?? {};
  if (doc.band_usd && num(ev.delta_p5) != null && num(ev.delta_p95) != null) {
    out.push({ what: "the range", same: doc.band_usd.p5 === fixed2(ev.delta_p5) && doc.band_usd.p95 === fixed2(ev.delta_p95) });
  }
  return out;
}

const PROBLEM = {
  leaf: "its words no longer hash to its seal", link: "it does not follow the entry before it", head: "its chain head does not add up",
  global_head: "its place in the public chain does not add up", global: "it is not where it claims in the public chain",
  evidence: "the evidence behind it is not what was sealed", evidence_after: "the evidence behind its grade is not what was sealed",
  double_entry: "the grade does not answer its call", supersedes: "a correction does not name what it replaces",
  witness: "a value you held is not in this Record", duplicate: "sealed twice", client: "sealed for another client",
};

/**
 * The sample Record hubricon.com/verify carries, read from the page itself so the two never differ:
 * invented for that page, labelled so wherever it shows (scripts/verify-record.test.mjs holds that).
 */
export function sampleRecord() {
  const html = readFileSync(new URL("../../verify.html", import.meta.url), "utf8");
  const m = /<script type="application\/json" id="sample-record">([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error("verify.html carries no sample Record");
  return JSON.parse(m[1]);
}

/**
 * The seal check run on the sample Record, so the owner's AI can watch a seal hold before his own
 * Record has one, and, with `change_a_figure`, watch it fail when one sealed dollar figure is edited.
 */
export function exampleSealAnswer({ changeAFigure = false } = {}) {
  const b = sampleRecord();
  const label = "An invented example: the sample Record on hubricon.com/verify, invented for that page to show how a check reads. Your own Record is checked by my_record without example.";
  let changed = null;
  if (changeAFigure) {
    const e = b.entries.find((x) => x.document?.entry === "called" && x.document.expected_usd != null);
    changed = { entry: e.seq, was: e.document.expected_usd };
    e.document.expected_usd = (Number(e.document.expected_usd) + 100).toFixed(2);
    changed.now = e.document.expected_usd;
  }
  const v = verifyBundle(b);
  const holds = v.status === "ok";
  const text = join(
    `## The seal check on an invented example: ${holds ? "it holds" : "it does NOT hold"}`,
    label,
    changed ? `One figure was changed before the check, as anyone tampering would: entry ${changed.entry}'s expected dollars, ${usd(Number(changed.was))} → ${usd(Number(changed.now))}.` : "",
    holds
      ? `Checked all ${v.entries} entries: each entry's words hash to its seal, each links to the one before, they sit in the chain across every client that leads to the published head ${String(b.global?.head ?? "").slice(0, 16)}…, and the evidence behind each call hashes to what was sealed.`
      : `What failed:\n${v.problems.map((p) => `- ${p.seq ? `entry ${p.seq}: ` : ""}${PROBLEM[p.check] ?? p.check} (${p.detail})`).join("\n")}`,
    changed ? "So a dollar figure changed after a call was sealed cannot pass against the seal printed in the call's email, or a head you saved: the words no longer hash to that seal, and every head after it moves. Without one of those kept values, a check shows the chain is consistent with itself, which a chain rebuilt from scratch would be too." : "Run it again with change_a_figure to watch one edited dollar figure fail.",
    "Your own calls are checked the same way by my_record, once they are sealed.",
  );
  return { text, data: { example: true, label, status: holds ? "holds" : "broken", entries: v.entries, changed, problems: v.problems } };
}

export function checkSealAnswer(record, global, { call = null, witness = null } = {}) {
  const b = bundleOf(record, global);
  const held = witness ? String(witness).replace(/[\s"'`]/g, "").toLowerCase() : null;
  // a full leaf (my_record prints one for a call) is found among the entries here; the verifier checks a
  // 64-character value against heads and a shorter one against called entries' seals
  const leafHit = held && held.length === 64 ? record.entries.find((e) => e.leaf === held) ?? null : null;
  const witnesses = held && !leafHit ? [held] : [];
  const v = verifyBundle(b, witnesses);
  const heldFound = held ? Boolean(leafHit) || !v.problems.some((p) => p.check === "witness") : null;
  // a value the owner kept and the Record lacks is its own finding, told apart from a Record that
  // does not add up: most often it was copied wrong, and the answer says to check that first
  const chainProblems = v.problems.filter((p) => p.check !== "witness");
  const c = call ? findCall(record, call) : null;
  const theirs = c ? new Set(record.entries.filter((e) => String(e.directive_id) === String(c.id)).map((e) => e.seq)) : null;
  const relevant = chainProblems.filter((p) => !theirs || p.seq == null || theirs.has(p.seq));
  const elsewhere = chainProblems.length - relevant.length;
  const matches = c ? matchesNow(c, record) : [];
  const changed = matches.filter((m) => !m.same);

  if (!record.entries.length) {
    return {
      text: join("## The seal check", "Your Record holds no sealed entries yet, so there is nothing to check.",
        held ? "So the value you kept cannot be in it yet. Check it was copied from a Hubricon email for this business." : ""),
      data: { status: "empty", checked: 0, witness: held ? { value: held, found: false } : null },
    };
  }
  if (c && !c.sealed) {
    return { text: join(`## The seal check: ${c.ref}`, `This call is not on the Seal, so there is no seal to check. The rest of your Record: ${v.status === "ok" ? `${v.entries} entries, every one checks.` : "see my_record without a call."}`), data: { status: "not_sealed", call: c.ref, record_status: v.status } };
  }
  const ok = !relevant.length && !changed.length;
  const ownOnly = ok && !b.global;
  const notFound = ok && held && !heldFound;
  const what = c ? `the call ${c.ref} (seal ${c.seal})` : `all ${v.entries} entries on your Record`;
  const steps = [
    `1. Each entry's words, written as canonical JSON (RFC 8785), hash with SHA-256 to its seal.`,
    `2. Each entry links to the one before it: its head is SHA-256 of the previous head and its own seal, from 64 zeros. That chain has ${v.entries} entries and ends at ${b.head.slice(0, 16)}….`,
    b.global ? `3. Your entries sit where they claim in the chain across every client, and the ${b.global.leaves.length} leaves from your first entry lead to the public head Hubricon publishes: ${b.global.head.slice(0, 16)}… (entry ${b.global.entries}).` : "3. The public chain was not read this time, so this check covers your own chain only. Run it again to include it.",
    `4. The evidence each call was computed from hashes to the digest sealed with it.`,
    ...(matches.length ? [`5. What the call says on your Record now matches what was sealed: ${matches.map((m) => `${m.what} ${m.same ? "match" : "DO NOT match"}`).join(", ")}.`] : []),
    ...(held ? [`${matches.length ? 6 : 5}. The value you kept, ${held.slice(0, 16)}…, ${heldFound ? `is in this Record${leafHit ? ` (the leaf of entry ${leafHit.seq})` : ""}` : "is NOT in this Record"}.`] : []),
  ];
  const text = join(
    `## The seal check: ${notFound ? "your Record holds; the value you kept is not in it" : ownOnly ? "your own chain holds; the public chain was not checked" : ok ? "it holds" : "it does NOT hold"}`,
    ok ? `Checked ${what}: every step below ${ownOnly ? "that could be run " : ""}holds${notFound ? ", but the value you kept is not in this Record" : ""}.` : `Checked ${what}. What failed:\n${[...relevant.map((p) => `- ${p.seq ? `entry ${p.seq}: ` : ""}${PROBLEM[p.check] ?? p.check} (${p.detail})`), ...changed.map((m) => `- ${m.what} on your Record now differ from what was sealed`)].join("\n")}`,
    steps.join("\n"),
    notFound ? "First check the value was copied exactly from a Hubricon email for this business: a seal is the first 12 characters printed there. If it was copied exactly, send it to us by replying to that email: a seal you hold that your Record lacks is the most serious thing this check can show." : "",
    held ? "" : "Without a value you kept, this compares your Record with the head Hubricon serves today. To check against something Hubricon does not hold, pass the seal printed in the call's email, or a head you saved earlier, as witness.",
    elsewhere ? `Elsewhere on your Record, ${elsewhere} other entr${elsewhere === 1 ? "y does" : "ies do"} not check. Run my_record without a call to see ${elsewhere === 1 ? "it" : "them"}.` : "",
    "This is the same verifier hubricon.com/verify runs. To check it without Hubricon in the loop, download your Record from the foot of Today at hubricon.com/app and run `node verify-record.mjs` on it: the file and the script are both in the export.",
    ok ? "" : "Send this to us by replying to any Hubricon email: a seal that does not hold is the most serious thing the Record can show.",
  );
  return {
    text,
    data: {
      status: notFound ? "witness_not_found" : ownOnly ? "holds_own_chain_only" : ok ? "holds" : "broken",
      checked: c ? { call: c.ref, seal: c.seal, entries: [...theirs] } : { entries: v.entries },
      record: { entries: v.entries, called: v.called, measured: v.measured, sealed_late: v.late, head: b.head },
      public_head: b.global ? { head: b.global.head, entries: b.global.entries } : null,
      matches_now: matches,
      problems: relevant,
      problems_elsewhere: elsewhere,
      witness: held ? { value: held, found: heldFound, leaf_of_entry: leafHit?.seq ?? null } : null,
      algorithm: "RFC 8785 canonical JSON, SHA-256 leaves, head = SHA-256(previous head || leaf) from 64 zeros, per client and across all clients",
    },
  };
}

// ==================================================================== my_record --
const HUBRIS_SAID = { coming_up: "coming up", needs_yes: "waiting for the owner's yes", called: "called", out: "out", due: "due to be graded", landed: "graded: landed", missed: "graded: missed", stopped: "stopped", held_back: "held back on purpose, to compare: sent nothing, credited nothing" };

// a call that carries what a list the owner keeps brought (lib/own_proof.js, kind "built"): nothing is sent, so it is never "out"
const LIST_SAID = { out: "being read on the owner's files", due: "being read on the owner's files", landed: "read: counted", missed: "read: nothing counted" };

/** The calls Hubris made on a distributor's accounts (mcp_hubris), where it holds the owner's files; null where it holds none. */
async function hubrisCalls(ctx) {
  if (!ctx.hubris) return null;
  const d = await ctx.hubris().catch((err) => { if (err instanceof ToolError) return null; throw err; });
  const calls = (d?.calls ?? []).filter((c) => c && c.action_text);
  if (!calls.length) return null;
  const rows = calls.slice().sort((a, b) => (a.issued_at < b.issued_at ? 1 : -1)).map((c) => ({
    ref: String(c.id).slice(0, 8), account: c.evidence?.account ?? null, move: c.action_text, state: c.state ?? null, said: (c.kind === "built" ? LIST_SAID[c.state] : null) ?? HUBRIS_SAID[c.state] ?? c.state ?? "called",
    called_on: c.issued_at ? String(c.issued_at).slice(0, 10) : null, range_a_month_usd: Array.isArray(c.band) ? { low: c.band[0], high: c.band[1] } : null }));
  return {
    text: join("### Calls Hubris made on your accounts",
      table(["Ref", "Account", "The move", "Range a month", "Where it stands", "Called"], rows.map((r) => [r.ref, r.account ?? "", r.move, r.range_a_month_usd ? `${usd(r.range_a_month_usd.low)} to ${usd(r.range_a_month_usd.high)}` : "", r.said, day(r.called_on)]))),
    data: rows,
  };
}

/**
 * my_record: every call and its grade, with the seal check folded in. Given a call, that call in full and its seal
 * checked; given a witness (a seal or head the owner kept), checked against it; with example, the check run on the
 * invented sample Record of hubricon.com/verify.
 */
export async function myRecord(ctx, { call = null, witness = null, example = false, change_a_figure: changeAFigure = false } = {}) {
  if (example) return exampleSealAnswer({ changeAFigure: Boolean(changeAFigure) });
  const rec = await ctx.record();
  const seal = checkSealAnswer(rec, rec.entries.length ? await ctx.global() : null, { call, witness });
  if (call) {
    const one = getCallAnswer(findCall(rec, call));
    return { text: join(one.text, seal.text), data: { call: one.data, seal_check: seal.data } };
  }
  const all = myRecordAnswer(rec);
  const hub = await hubrisCalls(ctx);
  return { text: join(all.text, hub?.text, seal.text), data: { ...all.data, hubris_calls: hub?.data ?? [], seal_check: seal.data } };
}
