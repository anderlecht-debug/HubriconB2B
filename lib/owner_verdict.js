/**
 * The Verdict (docs/history/SPEC.md section 10.5, task 7e): the sealed Record, drawn as a cross-section
 * of the trunk, one ring a month, each sealed call its rosette on its month's ring; the same calls as
 * a plain list; each call's certificate; and the Record to download with its own checker.
 *
 *   verdictView({ calls, record, now, timeZone }) -> {
 *     line, pending,   "6 calls. 4 landed. 2 missed. $4,576 proven since September 2026."
 *     lists,           what the lists the owner keeps brought (the calls of kind "built", lib/own_proof.js): how many
 *                      monthly readings, how many counted something, the dollars; null when no list is sealed
 *     rings,           one a month, oldest first: { month, tag, calls: [{ id, fingerprint, state }] }
 *     list,            newest first: the call, its range, what it made, its grade, Landed or Missed
 *     certs            one a call: the words, when sealed, the fingerprint, the lines, how it is known
 *   }
 *   recordExport(record, { generatedAt, checker }) -> the .zip bytes: record-seal.json, the checker,
 *                    and how to run it (the same three files the engine's export carries)
 *
 * Pure: no clock but `now`, no storage, no network. Every figure comes from the calls and the Record.
 */
import { FORMAT, GENESIS } from "../assets/verify.js";

const DAY = 86400000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const dollars = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const range = ([lo, hi]) => (Math.round(lo) === Math.round(hi) ? dollars(lo) : `${dollars(lo)} to ${dollars(hi)}`);
const said = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;

/** The grade in words, the same words /verify and the terms use (lib/mcp/grades.golden.json). */
export const GRADE_WORDS = { direct: "Direct", attributable: "Attributable", price_realised: "Price realised", isolated: "Isolated", none: "Unmeasurable" };
/** One sentence on how the dollars are known, by grade, before the grader's own sentence. */
export const HOW = {
  direct: "The money moved on your own bank statement or invoices, and it is counted as it stands.",
  attributable: "Counted from the orders that came after the call, less what the account would have ordered anyway.",
  price_realised: "Counted line by line from the prices your invoices show since the call, against the prices before it.",
  isolated: "Counted on the one line the move named, against its own level before the change.",
  none: "It cannot be separated from everything else, so it counts nothing.",
};
/** How a kept list's dollars are known, by what it reads (lib/own_proof.js), before the reading's own sentence. */
export const HOW_BUILT = {
  cost: "Counted on your supplier bills: the cost under what it had gone up to when this list first showed it, times what you bought, and never under what the item cost before the rise.",
  price: "Counted on your invoices: what an account paid above its old price since this list first showed it, past what your other accounts' prices rose over the same days, and no more than it was behind them. Half of that is counted, because a higher price loses some units and one account's orders cannot show how many.",
};
/** A kept list's call, in words: nothing is sent, so it is never "called" or "out". */
const BUILT_SAID = { landed: "Counted", missed: "Nothing counted", out: "Being read", due: "Being read" };

/** A call that is not graded yet, in words. */
const WAITING = { coming_up: "Coming up", needs_yes: "Waiting for your yes", called: "Called", out: "Being measured", due: "Being measured", stopped: "Stopped by you", held_back: "Held back on purpose, to compare" };

/** The time a call was sealed, as the owner reads a clock: "Oct 2, 2026, 9:00 AM". */
function sealedWhen(iso, timeZone = "America/Chicago") {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  } catch { return said(iso); }
}

function monthsBetween(first, last) {
  const out = [];
  let y = +first.slice(0, 4), m = +first.slice(5, 7);
  while (`${y}-${String(m).padStart(2, "0")}` <= last) {
    out.push({ month: `${y}-${String(m).padStart(2, "0")}`, tag: m === 1 ? String(y) : SHORT[m - 1].toUpperCase() });
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

export function verdictView({ calls = [], record = null, now = new Date(), timeZone } = {}) {
  const entries = record?.entries ?? [];
  const leafOf = (id) => entries.find((e) => e.entry_key === `called:${id}`)?.leaf ?? null;
  // every call on the Record, in the order it was sealed; a call never sealed is not the Verdict's
  const sealed = calls.map((c) => ({ c, leaf: leafOf(c.id) })).filter((x) => x.leaf)
    .sort((a, b) => (a.c.issued_at < b.c.issued_at ? -1 : a.c.issued_at > b.c.issued_at ? 1 : 0));
  const isBuilt = ({ c }) => c.kind === "built";
  const done = ({ c }) => c.state === "landed" || c.state === "missed";
  // the moves Hubris made, and beside them what the owner's kept lists brought: one sentence each, never one tally
  const graded = sealed.filter((x) => done(x) && !isBuilt(x));
  const landed = graded.filter(({ c }) => c.state === "landed");
  const builtAll = sealed.filter(isBuilt), read = builtAll.filter(done), counted = read.filter(({ c }) => c.state === "landed");
  const listCents = counted.reduce((s, { c }) => s + (c.credited_cents ?? 0), 0);
  const lists = !builtAll.length ? null : read.length
    ? { read: read.length, counted: counted.length, money: usd(listCents), lead: "From the lists you keep:", rest: `counted so far. ${counted.length} of ${read.length} monthly reading${read.length === 1 ? "" : "s"} counted something.` }
    : { read: 0, counted: 0, money: null, lead: "From the lists you keep: nothing is read yet. Each list is read once its month is over.", rest: "" };
  const cents = landed.reduce((s, { c }) => s + (c.credited_cents ?? 0), 0);
  const first = sealed[0]?.c.issued_at;
  const n = graded.length;

  const line = !sealed.length ? null : n
    ? { calls: n, landed: landed.length, missed: n - landed.length, money: usd(cents), since: `${MONTHS[+first.slice(5, 7) - 1]} ${first.slice(0, 4)}`,
      text: `${n} call${n === 1 ? "" : "s"}. ${landed.length} landed. ${n - landed.length} missed. ${usd(cents)} proven since ${MONTHS[+first.slice(5, 7) - 1]} ${first.slice(0, 4)}.` }
    : null;
  const waiting = sealed.length - n - read.length;
  const pending = waiting ? `${waiting} more ${waiting === 1 ? "is" : "are"} sealed and not graded yet.` : null;

  const rings = first ? monthsBetween(first.slice(0, 7), now.toISOString().slice(0, 7)) : [];
  for (const r of rings) r.calls = sealed.filter(({ c }) => c.issued_at.slice(0, 7) === r.month).map(({ c, leaf }) => ({ id: c.id, fingerprint: leaf, state: c.state, title: c.action_text }));

  const certs = sealed.map(({ c, leaf }) => {
    if (c.kind === "built") return builtCert(c, leaf, timeZone);
    const band = c.band ?? [c.evidence?.delta_p5 ?? 0, c.evidence?.delta_p95 ?? 0];
    const done = c.state === "landed" || c.state === "missed";
    const measuredOn = c.measured?.at ?? (done ? c.updated_at : null);
    const from = c.out_at ?? c.issued_at;
    const until = new Date(Date.parse(from) + 30 * DAY).toISOString().slice(0, 10);
    return {
      id: c.id, fingerprint: leaf, state: c.state, landed: c.state === "landed",
      account: c.evidence?.account ?? c.find?.who ?? null,
      kind: c.kind ?? null,
      words: c.action_text,
      sealed: sealedWhen(c.issued_at, timeZone),
      called: range(band),
      made: done ? usd(c.credited_cents ?? 0) : null,
      grade: GRADE_WORDS[c.grade] ?? GRADE_WORDS.none,
      verdict: c.state === "landed" ? "Landed" : c.state === "missed" ? "Missed" : WAITING[c.state] ?? "Sealed",
      file: c.evidence?.file ?? null,
      lines: c.evidence?.lines ?? [],
      window: done ? `Graded${measuredOn ? ` on ${said(measuredOn.slice(0, 10))}` : ""}, on your files from ${said(from.slice(0, 10))} to ${said(until)}.`
        : c.state === "stopped" ? "You stopped it before it went out, so it was never graded." : `It is graded on your files from ${said(from.slice(0, 10))} to ${said(until)}.`,
      how: done ? [HOW[c.grade] ?? HOW.none, c.measured?.says].filter(Boolean).join(" ") : null,
    };
  });

  return {
    line, pending, ...(lists ? { lists } : {}),
    rings,
    list: [...certs].reverse(),
    certs,
    download: { label: "Download my Record", note: "This file is yours. It carries its own checker." },
    verify: { label: "Check it yourself", href: "/verify" },
  };
}

/** The certificate of a kept list's month: no range was called, so it says what it reads, which rows, and what each brought. */
function builtCert(c, leaf, timeZone) {
  const done = c.state === "landed" || c.state === "missed", ev = c.evidence ?? {}, w = ev.window ?? {};
  const last = w.to ? new Date(Date.parse(`${w.to}T00:00:00Z`) - DAY).toISOString().slice(0, 10) : null;
  const span = w.from && last ? `from ${said(w.from)} to ${said(last)}` : "over its month";
  const measuredOn = c.measured?.at ?? (done ? c.updated_at : null);
  const rows = (ev.rows ?? []).map((r) => `${r.who} (first shown ${said(r.day)})`);
  return {
    id: c.id, fingerprint: leaf, state: c.state, landed: c.state === "landed", account: null, kind: c.kind, built: true, list: ev.list ?? null,
    words: c.action_text, sealed: sealedWhen(c.issued_at, timeZone), called: null,
    made: done ? usd(c.credited_cents ?? 0) : null,
    grade: GRADE_WORDS[c.grade] ?? GRADE_WORDS.none,
    verdict: BUILT_SAID[c.state] ?? "Sealed",
    file: ev.file ?? null, lines: [],
    rows: rows.length ? `The rows it reads: ${rows.join(", ")}.` : null,
    window: done ? `Read${measuredOn ? ` on ${said(measuredOn.slice(0, 10))}` : ""}, on your files ${span}.` : `It is read on your files ${span}, once they reach a week past the last day.`,
    how: done ? [HOW_BUILT[ev.reads] ?? null, c.measured?.says].filter(Boolean).join(" ") : null,
    parts: done ? (c.measured?.basis?.parts ?? []).map((p) => p.says) : [],
  };
}

// ── the export ──

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip of stored (uncompressed) files: what /verify and verify-record.mjs both read. */
export function zipStored(files, when = new Date()) {
  const enc = new TextEncoder();
  const time = (when.getUTCHours() << 11) | (when.getUTCMinutes() << 5) | (when.getUTCSeconds() >> 1);
  const date = ((when.getUTCFullYear() - 1980) << 9) | ((when.getUTCMonth() + 1) << 5) | when.getUTCDate();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : f.data, crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]]
      .forEach(([at, v, w]) => (w === 4 ? local.setUint32(at, v, true) : local.setUint16(at, v, true)));
    const cd = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, offset, 4]]
      .forEach(([at, v, w]) => (w === 4 ? cd.setUint32(at, v, true) : cd.setUint16(at, v, true)));
    parts.push(new Uint8Array(local.buffer), name, data);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, cdSize, 4], [16, offset, 4], [20, 0, 2]]
    .forEach(([at, v, w]) => (w === 4 ? end.setUint32(at, v, true) : end.setUint16(at, v, true)));
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

/** How to run the check, beside the Record, in words an accountant can follow. */
export const README = `How to check your Record yourself

Every call Hubris made for your business is sealed. Before anything was done
about it, its promise (what it would do, the dollars it expected, and a
fingerprint of the lines behind it) was hashed and chained onto your Record.
When the call was graded, the result was chained after the promise it
answers. record-seal.json holds every one of those entries, and
verify-record.mjs recomputes all of them. It needs Node.js (version 18 or
later) and nothing else: no account, no network, no Hubricon.

1. Keep this file zipped, or unzip it; either works.
2. In a terminal, in the folder that holds the files, run

       node verify-record.mjs record-seal.json

   or point it at the zip itself:

       node verify-record.mjs <this file>.zip

3. It prints "OK" when every entry matches its seal, the chain is unbroken and
   every grade answers its promise. Otherwise it prints "BROKEN" and names the
   first entry that does not check out.

Or drop this file on hubricon.com/verify, which runs the same check in your
browser and uploads nothing.

Make the check stronger with something only you hold: any earlier copy of this
file you kept. A Record rewritten after you downloaded it no longer contains
the heads your copy holds:

       node verify-record.mjs record-seal.json --head <a head from your copy>

What this does not prove: whoever holds the database could rewrite the whole
chain consistently, and the file alone cannot show that. The copies you keep
can.

Exit codes: 0 intact (or nothing sealed yet), 1 broken, 2 the file could not
be read.
`;

/** The Record as its export holds it: record-seal.json, the checker and how to run it. */
export function recordExport(record, { generatedAt = new Date().toISOString(), checker, clientId = null } = {}) {
  const entries = record?.entries ?? [];
  const seal = {
    format: FORMAT,
    client_id: record?.client_id ?? (clientId == null ? null : String(clientId)),
    generated_at: generatedAt,
    status: entries.length ? "sealed" : "empty",
    entries,
    head: entries.length ? record.head : GENESIS,
    evidence: record?.evidence ?? {},
    global: null,
  };
  const files = [{ name: "record-seal.json", data: JSON.stringify(seal, null, 2) + "\n" }];
  if (checker) files.push({ name: "verify-record.mjs", data: checker });
  files.push({ name: "README.txt", data: README });
  return zipStored(files, new Date(generatedAt));
}
