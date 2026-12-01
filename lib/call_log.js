/**
 * The call log: Hagen's dials, logged where they happen, and the evening funnel the loop steers by
 * (docs/loop/SCORECARD.md, "The call log": "This is how PMF is measured").
 *
 * Pure functions only. The page (scripts/call-log.mjs writes it to leads/call-log.html, which is
 * gitignored and never served) inlines this file, keeps the log in the browser's localStorage and
 * exports and imports it as CSV. Nothing here sends anything anywhere.
 *
 *   readList(text)             a call list CSV -> { leads, nameCol, phoneCol, columns, skipped }
 *   phoneKey(s) / telHref(s)   the 10-digit number a lead is known by / a tel: link
 *   openerFor(isoDay)          the opener of the day: A on 2026-12-01, then B, C, A... (MONEY.md)
 *   queue(leads, log, now)     who to dial next: callbacks due, then never dialled, then retries
 *   funnel(log, opts)          the evening view, counted per owner, never per dial
 *   toCsv(log, leads) / fromCsv(text) / merge(a, b)   the log out, back in, and two logs as one
 *
 * What is counted is what the owner did (graham-first-customers never counts a compliment as
 * validation: "Only use, data shared, or money counts."): reached, heard the opener, named an
 * amount or a person, opened the link on the call, saved a card. A call is logged at the furthest
 * stage it reached; whether the owner named an amount or a person is its own fact, never implied
 * by a later stage.
 */

// ------------------------------------------------------------------ CSV in --
/**
 * Text -> rows of cells: quoted fields (a quote opens one only at the start of a field, so a stray
 * inch mark in "24" duct" is text), doubled quotes, line breaks inside quotes, CRLF, a BOM, a
 * "sep=;" first line, and , ; or tab.
 */
export function parseCsv(text) {
  let clean = String(text ?? "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  let d = null;
  const sep = /^sep=(.)\n/i.exec(clean);
  if (sep) { d = sep[1]; clean = clean.slice(sep[0].length); }
  if (!d) {
    const first = clean.split("\n").find((l) => l.trim()) ?? "";
    d = [",", ";", "\t"].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  }
  const out = [];
  let row = [], cur = "", q = false, fieldStart = true;
  const push = () => { row.push(cur.trim()); cur = ""; fieldStart = true; };
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (q) {
      if (ch === '"') { if (clean[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
    } else if (ch === '"' && fieldStart && !cur.trim()) { q = true; cur = ""; fieldStart = false; }
    else if (ch === d) push();
    else if (ch === "\n") { push(); if (row.some((c) => c !== "")) out.push(row); row = []; }
    else { cur += ch; if (ch !== " ") fieldStart = false; }
  }
  push();
  if (row.some((c) => c !== "")) out.push(row);
  return out;
}

const words = (h) => ` ${String(h ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
const PHONE_WORD = / (phone|phones|tel|telephone|mobile|cell|cellphone|number|ph) /;
// a fax, a license, an account or an invoice number is never the number to dial
const NOT_PHONE = / (fax|license|licence|account|acct|invoice|zip|id|permit|tax|ein) /;
// the whole header, first: "Business Name" wins over "Business County"
const NAME_HEADERS = new Set(["name", "business name", "company name", "company", "business", "dba", "dba name", "licensee", "licensee name", "license holder", "owner name", "owner", "contact name", "legal name", "shop", "shop name"]);
const NAME_WORD = / (name|business|company|dba|licensee) /;
const NOT_NAME = / (county|type|email|e mail|address|city|state|zip|number|license|date|status|phone|website|url|class|expiration) /;

/** The 10-digit US number in a cell: the first run of 10 digits (11 with a leading 1), an extension left off. */
export function phoneKey(s) {
  const str = String(s ?? "");
  // a number Excel turned into 2.14555E+09 has lost its digits: never guessed at
  if (/\d\.\d+e\+?\d+/i.test(str)) return null;
  // an extension, written x12, x 12, ext. 12, Ext: 12 or #12, stuck to the number or not
  const head = str.split(/\s*(?:(?<=[\d\s)])x|\bext\.?|\bextension|#)\s*:?\s*\d+/i)[0];
  // the first number in the cell, when it holds two, split by a slash, a semicolon, a bar, a comma or "or"
  const runs = head.split(/[/;|,]|\bor\b/i).map((p) => p.replace(/\D/g, ""));
  for (let d of runs) {
    if (d.length === 11 && d[0] === "1") d = d.slice(1);
    if (d.length === 10) return d;
  }
  return null;
}

/** A tel: link a phone dials as is: +1 and the 10 digits. */
export const telHref = (s) => { const k = phoneKey(s); return k ? `tel:+1${k}` : null; };

/** "(AAA) BBB-CCCC" from any way the number was written. */
export const phoneShown = (s) => { const k = phoneKey(s); return k ? `(${k.slice(0, 3)}) ${k.slice(3, 6)}-${k.slice(6)}` : String(s ?? ""); };

/**
 * A call list, whatever its columns are called: the first row is the header. The phone column is
 * the one, among those named like a phone (whole words: "Cancelled" is not "cell"), where most rows
 * hold a number; with none so named, the column whose values are numbers. A row whose phone cell is
 * empty takes the next phone-named column's number. Every other column stays with the lead so it
 * stays in view. A row with no 10-digit number is counted, not dialled; the same number twice is one
 * lead (the first row wins). A list that yields no lead at all is refused, naming the column used.
 */
export function readList(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error("The list needs a header row and at least one lead.");
  const head = rows[0];
  const body = rows.slice(1);
  const hits = (i) => body.filter((r) => phoneKey(r[i])).length;
  let phoneCols = head.map((h, i) => (PHONE_WORD.test(words(h)) && !NOT_PHONE.test(words(h)) ? i : -1)).filter((i) => i >= 0).sort((a, b) => hits(b) - hits(a));
  if (!phoneCols.length || !hits(phoneCols[0])) {
    const byValue = head.map((_, i) => i).filter((i) => hits(i) >= Math.max(1, Math.min(body.length, 40) * 0.6)).sort((a, b) => hits(b) - hits(a));
    if (byValue.length) phoneCols = byValue;
  }
  if (!phoneCols.length) throw new Error(`No phone column found. The columns: ${head.join(", ")}.`);
  const phoneCol = phoneCols[0];
  let nameCol = head.findIndex((h, i) => !phoneCols.includes(i) && NAME_HEADERS.has(words(h).trim()));
  if (nameCol < 0) nameCol = head.findIndex((h, i) => !phoneCols.includes(i) && NAME_WORD.test(words(h)) && !NOT_NAME.test(words(h)));
  if (nameCol < 0) nameCol = head.findIndex((_, i) => !phoneCols.includes(i));
  const leads = [];
  const seen = new Set();
  let skipped = 0;
  for (const r of body) {
    const col = phoneCols.find((i) => phoneKey(r[i])) ?? phoneCol;
    const key = phoneKey(r[col]);
    if (!key) { skipped++; continue; }
    if (seen.has(key)) continue;
    seen.add(key);
    const extra = {};
    head.forEach((h, i) => { if (i !== col && i !== nameCol && r[i]) extra[h || `column ${i + 1}`] = r[i]; });
    leads.push({ key, name: r[nameCol] || phoneShown(r[col]), phone: r[col], extra });
  }
  if (!leads.length) throw new Error(`No row of the list has a 10-digit number in "${head[phoneCol]}". The columns: ${head.join(", ")}.`);
  return { leads, nameCol: head[nameCol], phoneCol: head[phoneCol], columns: head, skipped };
}

// ------------------------------------------------------------ the outcomes --
/**
 * One per dial: the furthest stage the call reached. The first three end the call without the
 * owner; the rest are the owner's own acts, in order. Whether the owner named an amount or a person is
 * kept apart (`named`), since a link opened is not an amount named.
 */
export const STAGES = [
  { id: "no_answer", label: "No answer", owner: false },
  { id: "gatekeeper", label: "Not the owner", owner: false },
  { id: "bad_number", label: "Bad number", owner: false },
  { id: "reached", label: "Owner: no, or hung up", owner: true, rank: 1 },
  { id: "heard", label: "Heard the opener", owner: true, rank: 2 },
  { id: "opened", label: "Opened /money or /start on the call", owner: true, rank: 3 },
  { id: "card", label: "Card saved", owner: true, rank: 4 },
];
const RANK = Object.fromEntries(STAGES.map((s) => [s.id, s.rank ?? 0]));
export const REASONS = ["No one owes me", "Already handled", "Too busy", "Price", "Who are you"];
export const CARD_TOOLS = ["Square", "QuickBooks", "Jobber", "Housecall Pro", "ServiceTitan", "Cash or check", "Other"];
export const OPENERS = { A: "How much do customers owe you that's more than 30 days late?", B: "Name a customer who used to come back and hasn't this year.", C: "When did you last raise your prices, and when did your supply house last raise on you?" };
/** How long a lead that rang out waits before it is dialled again. */
export const RETRY_GAP_MS = 2 * 3600 * 1000;
/** Tries without the owner (no answer, not the owner) before a lead rests; a lead with a callback never rests. */
export const MAX_TRIES = 3;
/** Rings without an answer after an owner asked for a callback, before that callback has gone cold. */
export const CALLBACK_TRIES = 6;

const dayNo = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86400000);
const OPENER_START = dayNo("2026-12-01");
/** The opener of the day: A on 2026-12-01 (MONEY.md: "Tomorrow, open each call with opener A"), then B, C, A... */
export function openerFor(isoDay) {
  return ["A", "B", "C"][(((dayNo(isoDay) - OPENER_START) % 3) + 3) % 3];
}

/** The local calendar day of a moment, as YYYY-MM-DD. */
export const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Whether the owner named an amount or a person on this call: its own fact, set by tap or by an amount. */
export const namedOn = (e) => e.named === true || (Number(e.amount) > 0);

/** "3,500", "$3.5k", "3.5 k", "2 grand" -> 3500; else undefined. */
export function parseAmount(s) {
  const m = /^\s*\$?\s*([\d,]*\.?\d+)\s*(k|grand|thousand)?\s*$/i.exec(String(s ?? ""));
  if (!m) return undefined;
  const v = parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : undefined;
}

/** One dial, as the page logs it: an id, the time, the local day and hour, the lead, the stage and whatever was added. */
export function entry(lead, stage, now = new Date(), extra = {}) {
  if (!Object.hasOwn(RANK, stage)) throw new Error(`Not a stage: ${stage}`);
  const id = `${now.getTime().toString(36)}-${lead.key}-${Math.random().toString(36).slice(2, 7)}`;
  return { id, at: now.toISOString(), day: localDay(now), hour: now.getHours(), key: lead.key, name: lead.name, stage, ...extra };
}

/**
 * Who to dial next. A lead's state comes from its latest call with the owner, if any:
 *   - closed: a bad number, a card saved, or the owner reached with no callback set;
 *   - a callback: due once its time has passed, retried until the owner is reached (or, after
 *     CALLBACK_TRIES rings with no answer, it has gone cold), never within RETRY_GAP_MS of the last ring;
 *   - otherwise: never dialled first, in list order; then rang out or hit a gatekeeper, fewest tries
 *     first, at most MAX_TRIES, each at least RETRY_GAP_MS after the last.
 */
export function queue(leads, log, now = new Date()) {
  const by = new Map();
  for (const e of log) { if (!by.has(e.key)) by.set(e.key, []); by.get(e.key).push(e); }
  const t = now.getTime();
  const due = [], fresh = [], again = [];
  for (const l of leads) {
    const es = (by.get(l.key) ?? []).slice().sort((a, b) => (a.at < b.at ? -1 : 1));
    if (!es.length) { fresh.push(l); continue; }
    if (es.some((e) => e.stage === "bad_number" || e.stage === "card")) continue;
    const ownerIdx = es.map((e) => RANK[e.stage] >= 1).lastIndexOf(true);
    const owner = ownerIdx >= 0 ? es[ownerIdx] : null;
    const since = es.slice(ownerIdx + 1);
    const lastAt = Date.parse(es[es.length - 1].at);
    const rested = t - lastAt >= RETRY_GAP_MS;
    if (owner && !owner.callback) continue;
    if (owner && owner.callback) {
      const cb = Date.parse(owner.callback);
      // a callback never answered rests after CALLBACK_TRIES rings: it has gone cold
      if (cb <= t && (!since.length || rested) && since.length < CALLBACK_TRIES) due.push([cb, l]);
      continue;
    }
    if (since.length < MAX_TRIES && rested) again.push([since.length, lastAt, l]);
  }
  due.sort((a, b) => a[0] - b[0]);
  again.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [...due.map((x) => x[1]), ...fresh, ...again.map((x) => x[2])];
}

// ----------------------------------------------------------- the evening --
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
/** Below this many owners reached, no step is named as the biggest drop: too few to read. */
export const DROP_MIN_OWNERS = 10;
/**
 * Below this many owners who heard an opener, its rate is shown as too few to judge against the bar
 * [inference: the first-customers agent's proposal of 30 owners per opener, not in MONEY.md].
 */
export const OPENER_MIN = 30;

/**
 * The evening view over the log (or the calls on and after `from`, a local YYYY-MM-DD), counted per
 * owner, never per dial: an owner called twice is one owner, at the furthest the calls got.
 *   - dials, and owners reached with the answer rate (dials that reached an owner);
 *   - the owner steps: reached, heard the opener, opened the link on the call, card saved, each with
 *     its rate from the step before, and the biggest drop among them once DROP_MIN_OWNERS are reached;
 *   - named: owners who named an amount or a person, of those who heard an opener;
 *   - each opener on the owners who first heard it, against MONEY.md's bar: at least 1 in 3 name one;
 *   - the pivot (all calls only): of the first 100 owners reached, how many named more than $2,000
 *     owed; under 20 when the 100 are in, the list moves (MONEY.md);
 *   - reasons for no and card tools, per owner (the latest given); owners reached by hour; the owners' words.
 */
export function funnel(log, { from = null } = {}) {
  // an owner who named an amount or a person heard the opener, whatever stage the call was logged at
  const rk = (e) => Math.max(RANK[e.stage] ?? 0, (RANK[e.stage] ?? 0) >= 1 && namedOn(e) ? 2 : 0);
  const es = (from ? log.filter((e) => (e.day ?? e.at.slice(0, 10)) >= from) : log).slice().sort((a, b) => (a.at < b.at ? -1 : 1));
  const owners = new Map();
  for (const e of es) if (rk(e) >= 1) { if (!owners.has(e.key)) owners.set(e.key, []); owners.get(e.key).push(e); }
  const top = (xs) => Math.max(...xs.map((e) => rk(e)));
  const os = [...owners.values()];
  const count = (r) => os.filter((xs) => top(xs) >= r).length;
  const reachedDials = es.filter((e) => rk(e) >= 1).length;
  const steps = [
    { id: "reached", label: "Owner reached", n: os.length },
    { id: "heard", label: "Heard the opener", n: count(2) },
    { id: "opened", label: "Opened /money or /start on the call", n: count(3) },
    { id: "card", label: "Card saved", n: count(4) },
  ];
  steps.forEach((s, i) => { s.rate = i ? pct(s.n, steps[i - 1].n) : null; });
  const drop = os.length >= DROP_MIN_OWNERS
    ? steps.slice(1).filter((s, i) => steps[i].n > 0).sort((a, b) => a.rate - b.rate)[0] ?? null : null;
  const heardOwners = os.filter((xs) => top(xs) >= 2);
  const named = heardOwners.filter((xs) => xs.some(namedOn)).length;
  const openers = ["A", "B", "C"].map((o) => {
    // each owner counts once, under the opener of the first call on which they heard one
    const theirs = heardOwners.filter((xs) => xs.find((e) => rk(e) >= 2).opener === o);
    const n = theirs.filter((xs) => namedOn(xs.find((e) => rk(e) >= 2))).length;
    return { opener: o, heard: theirs.length, named: n, rate: pct(n, theirs.length), bar: 33.3, enough: theirs.length >= OPENER_MIN };
  });
  let pivot = null;
  if (!from) {
    // MONEY.md's rule as written: of the first 100 owners reached. Beside it, how many of them were asked what
    // they are owed (opener A), since an owner who hung up first, or heard B or C, was never asked
    const first100 = os.slice().sort((a, b) => (a[0].at < b[0].at ? -1 : 1)).slice(0, 100);
    const over = first100.filter((xs) => Math.max(0, ...xs.map((e) => Number(e.amount) || 0)) > 2000).length;
    const askedA = first100.filter((xs) => xs.some((e) => rk(e) >= 2 && e.opener === "A")).length;
    const done = first100.length === 100;
    pivot = { reached: first100.length, of: 100, named_over_2000: over, bar: 20, asked_a: askedA, done, verdict: done ? (over < 20 ? "move the list" : "keep the list") : null };
  }
  const latest = (field) => os.map((xs) => [...xs].reverse().find((e) => e[field])?.[field]).filter(Boolean);
  const tally = (xs) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n }));
  const byHour = Array.from({ length: 24 }, (_, h) => {
    const d = es.filter((e) => e.hour === h);
    return { hour: h, dials: d.length, reached: d.filter((e) => rk(e) >= 1).length };
  }).filter((h) => h.dials);
  byHour.forEach((h) => { h.rate = pct(h.reached, h.dials); });
  const said = es.filter((e) => e.words && e.words.trim())
    .map((e) => ({ name: e.name, at: e.at, stage: e.stage, words: e.words.trim(), money: /\$\s?\d|\d\s?(dollars|k\b|grand)/i.test(e.words) }))
    .sort((a, b) => Number(b.money) - Number(a.money) || (a.at < b.at ? 1 : -1));
  return {
    dials: es.length, reached_dials: reachedDials, answer_rate: pct(reachedDials, es.length),
    steps, drop, named: { n: named, of: heardOwners.length, rate: pct(named, heardOwners.length) }, openers, pivot,
    reasons: tally(latest("reason")), cards: tally(latest("cardTool")), byHour, words: said,
  };
}

// ------------------------------------------------------------- archiving --
/**
 * What stays in the browser after an export: every call of the last `days` days, and, however old,
 * every call that decides who comes next (a card, a bad number, the last call with the owner and
 * every call after it, a lead's rings when the owner was never reached), so the queue never changes.
 * The rest go: they are in the export, which Import reads back. Returns { keep, dropped }. Two graders filled Edge's storage with made-up calls and measured 45 and 87 days of 300 dials a day:
 * months, not a year, so the clearing is needed.
 */
export function archive(log, now = new Date(), days = 30) {
  const cut = now.getTime() - days * 86400000;
  const by = new Map();
  for (const e of log) { if (!by.has(e.key)) by.set(e.key, []); by.get(e.key).push(e); }
  const keepIds = new Set();
  for (const es of by.values()) {
    const sorted = es.slice().sort((a, b) => (a.at < b.at ? -1 : 1));
    // the calls that decide who comes next always stay, however old: a card or a bad number, and the
    // last call with the owner and every call after it; a lead never reached keeps its few rings
    const ownerIdx = sorted.map((e) => RANK[e.stage] >= 1).lastIndexOf(true);
    for (const [i, e] of sorted.entries()) {
      if (Date.parse(e.at) >= cut || e.stage === "card" || e.stage === "bad_number" || i >= Math.max(0, ownerIdx)) keepIds.add(e.id);
    }
  }
  const keep = log.filter((e) => keepIds.has(e.id));
  return { keep, dropped: log.length - keep.length };
}

// ------------------------------------------------------- CSV out and back --
/** A cell for CSV: quoted when it must be, and a leading = + - @ made text so a spreadsheet never runs it. */
const cell = (v) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const LOG_COLUMNS = ["id", "at", "day", "hour", "key", "name", "phone", "stage", "opener", "named", "amount", "reason", "callback", "cardTool", "words"];

/** The log as CSV, one dial a row, with each lead's phone as the list wrote it. fromCsv reads it back. */
export function toCsv(log, leads = []) {
  const phone = new Map(leads.map((l) => [l.key, l.phone]));
  return [LOG_COLUMNS.join(","), ...log.map((e) => LOG_COLUMNS.map((c) => cell(c === "phone" ? phone.get(e.key) ?? e.key : e[c])).join(","))].join("\n") + "\n";
}

/** An exported log back in: every row with an id, a time, a key and a known stage. */
export function fromCsv(text) {
  const rows = parseCsv(text);
  const head = rows[0] ?? [];
  if (!["id", "at", "key", "stage"].every((c) => head.includes(c))) throw new Error("Not a call log export: it needs the id, at, key and stage columns.");
  const unquote = (s) => (s.startsWith("'") && /^'[=+\-@]/.test(s) ? s.slice(1) : s);
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, unquote(r[i] ?? "")]).filter(([, v]) => v !== "")))
    .filter((e) => e.id && e.at && e.key && Object.hasOwn(RANK, e.stage) && !Number.isNaN(Date.parse(e.at)))
    // a file opened and saved in Excel comes back with TRUE and 12/1/2026: both are read as written
    .map((e) => ({ ...e, hour: e.hour != null ? Number(e.hour) : new Date(e.at).getHours(), named: /^true$/i.test(e.named ?? "") ? true : undefined,
      amount: e.amount != null ? parseAmount(e.amount) : undefined, day: /^\d{4}-\d{2}-\d{2}$/.test(e.day ?? "") ? e.day : localDay(new Date(e.at)) }));
}

/** Two logs as one, each call once by its id, in time order. */
export function merge(a, b) {
  const m = new Map();
  for (const e of [...a, ...b]) if (!m.has(e.id)) m.set(e.id, e);
  return [...m.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
}
