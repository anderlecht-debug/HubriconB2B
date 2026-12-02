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

/**
 * The page texted to an owner on the call: /money as it stands (lib/money.js). The link that carries a
 * typed list of who owes him is built on /money itself ("Text them this list"), from the names typed
 * there; this log holds his words, not that list, so it sends the page.
 */
export const MONEY_LINK = "https://hubricon.com/money";
export const MONEY_TEXT = `From our call: open ${MONEY_LINK} and load the invoices file your app makes. It shows who owes you and who stopped coming, each with a text already written for you to send. Hagen, Hubricon`;
/** Messages opened to the lead's number with the text written: the sms: form lib/money.js smsLink uses. */
export const smsHref = (s, body = MONEY_TEXT) => `sms:${phoneKey(s) ?? ""}?&body=${encodeURIComponent(body)}`;

/**
 * Which number the /money text goes to: the cell the owner gave on the call when it is a 10-digit number, else the
 * list's number. `which` says so on the page, so Hagen sees where the text will land before he taps.
 */
export function textTarget(cellTyped, listPhone) {
  const typed = String(cellTyped ?? "").trim();
  const c = phoneKey(typed);
  if (c) return { href: smsHref(c), which: `his cell, ${phoneShown(c)}`, used: "cell" };
  const l = phoneKey(listPhone);
  return { href: smsHref(listPhone), which: (typed ? "the list number, because the cell typed is not 10 digits: " : "the list number: ") + (l ? phoneShown(l) : "none"), used: "list" };
}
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

/** The dials in a log: every entry that is not an after-call step (`kind: "step"`). */
export const dialsOf = (log) => log.filter((e) => e.kind !== "step");

/**
 * Where one lead stands, from its dials in time order:
 *   - closed: a bad number, a card saved, or the owner reached with no callback set;
 *   - callback: the latest call that set a callback time, the owner's or a gatekeeper's ("he is in
 *     at 2"), with no owner reached after it. Due once its time has passed, never within
 *     RETRY_GAP_MS of the last ring, and cold (closed) after CALLBACK_TRIES rings with no answer;
 *   - fresh: never dialled; again: rang out or hit a gatekeeper, at most MAX_TRIES, RETRY_GAP_MS apart;
 *     resting: waiting out the gap, or out of tries.
 * The dials are folded one by one (foldDial) into a small state, so a lead whose old rings were
 * cleared starts from its summary (`from`, see archive) and ends exactly where its whole history would.
 */
export function leadState(es, t, from = null) {
  return stateOf(es.reduce(foldDial, from ?? {}), t);
}

/**
 * One dial folded into a lead's state: n dials, l the last one's time (ms), x a bad number or a card
 * (closed for good), d an owner reached, and the latest callback c (set by a gatekeeper: g) with s the
 * calls since it and a an owner reached after it.
 */
export function foldDial(S, e) {
  const o = { ...S, n: (S.n ?? 0) + 1, l: Date.parse(e.at) };
  const owner = RANK[e.stage] >= 1;
  if (e.stage === "bad_number" || e.stage === "card") o.x = 1;
  if (e.callback) { o.c = e.callback; o.g = e.stage === "gatekeeper" ? 1 : 0; o.s = 0; o.a = 0; }
  else if (o.c) { o.s = (o.s ?? 0) + 1; if (owner) o.a = 1; }
  if (owner) o.d = 1;
  return o;
}

function stateOf(S, t) {
  if (!S.n && !S.x && !S.d && !S.c) return { state: "fresh" };
  if (S.x) return { state: "closed" };
  const rested = t - (S.l ?? 0) >= RETRY_GAP_MS;
  if (S.c && !S.a) {
    if ((S.s ?? 0) >= CALLBACK_TRIES) return { state: "closed" };
    const cb = Date.parse(S.c);
    return { state: "callback", cb, ready: cb <= t && (!S.s || rested), callback: S.c, gatekeeper: !!S.g };
  }
  if (S.d) return { state: "closed" };
  return (S.n ?? 0) < MAX_TRIES && rested ? { state: "again", tries: S.n, lastAt: S.l } : { state: "resting" };
}

/**
 * A folded state cut to what can still change where the lead stands, once every dial in it is more
 * than RETRY_GAP_MS old (archive folds only dials 30 days old): { x } closed for good; { d } not
 * dialled again unless a later call sets a callback (owner reached, out of tries, or a callback gone
 * cold); { c, g, s } a callback still open; { n, l } rang n times (l orders the retries).
 */
export function compactState(S) {
  if (S.x) return { x: 1 };
  if (S.c && !S.a) return (S.s ?? 0) >= CALLBACK_TRIES ? { d: 1 } : { c: S.c, ...(S.g ? { g: 1 } : {}), ...(S.s ? { s: S.s } : {}) };
  if (S.d || (S.n ?? 0) >= MAX_TRIES) return { d: 1 };
  return { n: S.n, l: S.l };
}

/** A lead's dials in time order, leaving out those already folded into a clearing's summary (before `through`). */
const byKey = (log, through = null) => {
  const by = new Map();
  const from = through ? Date.parse(through) : -Infinity;
  for (const e of dialsOf(log)) {
    if (Date.parse(e.at) < from) continue;
    if (!by.has(e.key)) by.set(e.key, []);
    by.get(e.key).push(e);
  }
  for (const es of by.values()) es.sort((a, b) => (a.at < b.at ? -1 : 1));
  return by;
};
const stateFor = (by, cleared, key, t) => leadState(by.get(key) ?? [], t, cleared?.leads?.[key] ?? null);

/** Who to dial next: callbacks due (earliest first), then leads never dialled in list order, then retries, fewest tries first. */
export function queue(leads, log, now = new Date(), cleared = null) {
  const by = byKey(log, cleared?.through);
  const t = now.getTime();
  const due = [], fresh = [], again = [];
  for (const l of leads) {
    const s = stateFor(by, cleared, l.key, t);
    if (s.state === "fresh") fresh.push(l);
    else if (s.state === "callback" && s.ready) due.push([s.cb, l]);
    else if (s.state === "again") again.push([s.tries, s.lastAt, l]);
  }
  due.sort((a, b) => a[0] - b[0]);
  again.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [...due.map((x) => x[1]), ...fresh, ...again.map((x) => x[2])];
}

/** The callbacks set for `day` (local YYYY-MM-DD) or before, not yet answered or gone cold, by time. */
export function callbacksBy(leads, log, day, cleared = null) {
  const by = byKey(log, cleared?.through);
  const [y, m, d] = day.split("-").map(Number);
  const end = new Date(y, m - 1, d, 23, 59, 59).getTime();
  return leads.map((l) => [l, stateFor(by, cleared, l.key, end)])
    .filter(([, s]) => s.state === "callback" && s.cb <= end)
    .map(([l, s]) => ({ lead: l, at: s.callback, gatekeeper: s.gatekeeper }))
    .sort((a, b) => (a.at < b.at ? -1 : 1));
}

// ------------------------------------------------------- after the call --
/**
 * After the call: the steps between a yes on the phone and the PMF bar (docs/loop/SCORECARD.md: 3
 * clients renewed past their first month at full price), each logged by hand with one tap as a step
 * entry { kind: "step", step, result: "yes" | "no" | "later", who?, words?, client? } in the same
 * log. A step entry is never a dial: dialsOf() leaves it out of the queue and the funnel.
 *   - `who`: a yes on "sent" or "money" counts only with a name (graham-first-customers: "Only use,
 *     data shared, or money counts"; "I looked at it" is a no);
 *   - `words`: the owner's words on a no, the input for what to build next;
 *   - `client`: what joins this owner to the clients table later (his email on /start).
 * A card saved on the call is the dial stage "card"; "saved" is a card saved after the call.
 */
export const STEPS = [
  { id: "texted", label: "Texted the /money link", ask: "Text him the /money link while he is on the line." },
  { id: "sent", label: "Sent a text from /money", ask: "Who did you text from that list?", needsWho: true, hint: "the customer he named" },
  { id: "money", label: "Money in or a booking", ask: "Did any of them pay or book? Who, and how much or what day?", needsWho: true, hint: "who, and the $ or the job day" },
  { id: "saved", label: "Card saved", ask: "Did his card save on /start?", hint: "his email on /start", field: "client" },
  { id: "live", label: "Charged at go-live", ask: "Go live for him, then check Stripe: did the first charge clear?", hint: "his email on /start", field: "client" },
  { id: "renewed", label: "Renewed past month one", ask: "In Stripe: did his second month clear at full price?" },
];
const STEP_IDS = new Set(STEPS.map((s) => s.id));
/** Whether he sent a text is asked the day after the link [inference: the first-customers agent's advice, paraphrased: an owner who has not used it by the next day mostly never does]. */
export const SENT_CHECK_DAYS = 1;
/** Money in or a booking is asked 14 days after the link (docs/offer/MONEY.md: "within 14 days", a pass mark it labels an inference). */
export const MONEY_WINDOW_DAYS = 14;
/** Go live for him a week after the card [inference: the first-customers agent], inside the deadline. */
export const GOLIVE_BY_DAYS = 7;
/** A saved card with no go-live this many days after checkout is never charged (lib/checkout.js GOLIVE_DEADLINE_DAYS; a test holds the two equal). */
export const GOLIVE_DEADLINE_DAYS = 14;
/** "Couldn't reach him" this many times on one step ends it as not reached [inference: the first-customers agent]. */
export const LATER_MAX = 3;
/** The PMF bar: owners renewed past month one at full price (docs/loop/SCORECARD.md; pmf_scoreboard() pmf_bar_renewed). */
export const PMF_BAR = 3;

/** One after-call step, as the page logs it. */
export function stepEntry(lead, step, result, now = new Date(), extra = {}) {
  if (!STEP_IDS.has(step)) throw new Error(`Not a step: ${step}`);
  if (!["yes", "no", "later"].includes(result)) throw new Error(`Not a result: ${result}`);
  const id = `${now.getTime().toString(36)}-${lead.key}-${step}-${Math.random().toString(36).slice(2, 7)}`;
  return { id, kind: "step", at: now.toISOString(), day: localDay(now), hour: now.getHours(), key: lead.key, name: lead.name, step, result, ...extra };
}

/** A calendar day `n` days on, and the same day a month on (Jan 31 -> Feb 28), on YYYY-MM-DD strings. */
const isoUTC = (d) => d.toISOString().slice(0, 10);
export const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return isoUTC(d); };
export function addMonth(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return isoUTC(new Date(Date.UTC(y, m, Math.min(d, last))));
}
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const stepOf = (id) => STEPS.find((x) => x.id === id);

/**
 * Every owner past the call, from the log: for each step the latest yes or no (a later answer
 * corrects an earlier one) and how often he could not be reached since; the day his card was saved
 * (on the call or after); and the next step with its due day:
 *   texted -> sent: the day after the link; sent -> money: 14 days after the link; money yes -> saved:
 *   that day; card saved -> live: 7 days on (deadline day 14); live -> renewed: a month on.
 * A no ends the chain (a card saved later still opens go-live); LATER_MAX "couldn't reach him" end it
 * as not reached. A yes on "sent" or "money" with no name counts as a no.
 */
export function owners(log) {
  const by = new Map();
  const get = (k, name) => { if (!by.has(k)) by.set(k, { key: k, name, steps: {}, cardDay: null }); return by.get(k); };
  for (const e of log.slice().sort((a, b) => (a.at < b.at ? -1 : 1))) {
    if (e.kind === "step") {
      if (!STEP_IDS.has(e.step)) continue;
      const o = get(e.key, e.name);
      const s = o.steps[e.step] ?? (o.steps[e.step] = { result: null, day: null, laters: 0, lastLater: null });
      if (e.result === "later") { s.laters++; s.lastLater = e.day; continue; }
      const named = !stepOf(e.step).needsWho || !!String(e.who ?? "").trim();
      s.result = e.result === "yes" && !named ? "no" : e.result;
      s.day = e.day; s.laters = 0; s.lastLater = null;
      for (const f of ["who", "words", "client"]) s[f] = e[f] || undefined;
      // the latest card answer decides: a "no" after a yes takes the card back
      if (e.step === "saved") o.cardDay = s.result === "yes" ? o.cardDay || e.day : null;
    } else if (e.stage === "card") {
      const o = get(e.key, e.name);
      if (!o.cardDay) o.cardDay = e.day ?? localDay(new Date(e.at));
    }
  }
  for (const o of by.values()) o.next = nextStep(o);
  return [...by.values()];
}

function nextStep(o) {
  const r = (id) => o.steps[id]?.result;
  const day = (id) => o.steps[id]?.day;
  let step, due, deadline = null;
  if (r("renewed")) return null;
  if (r("live") === "yes") { step = "renewed"; due = addMonth(day("live")); }
  else if (r("live") === "no") return null;
  else if (o.cardDay) { step = "live"; due = addDays(o.cardDay, GOLIVE_BY_DAYS); deadline = addDays(o.cardDay, GOLIVE_DEADLINE_DAYS); }
  else if (r("saved") === "no") return null;
  else if (r("money") === "yes") { step = "saved"; due = day("money"); }
  else if (r("money") === "no") return null;
  else if (r("sent") === "yes") { step = "money"; due = addDays(day("texted") ?? day("sent"), MONEY_WINDOW_DAYS); }
  else if (r("sent") === "no") return null;
  else if (r("texted") === "yes") { step = "sent"; due = addDays(day("texted"), SENT_CHECK_DAYS); }
  else return null;
  const s = o.steps[step];
  if (s && s.laters >= LATER_MAX) return { step, notReached: true };
  if (s && s.lastLater) { const after = addDays(s.lastLater, 1); if (after > due) due = after; }
  return { step, due, deadline };
}

/** The after-call checks due on `day` or before: the oldest due first, then the closest to money. */
export function dueBy(log, day) {
  const order = ["renewed", "live", "saved", "money", "sent", "texted"];
  return owners(log).filter((o) => o.next && !o.next.notReached && o.next.due <= day)
    .map((o) => ({ ...o.next, key: o.key, name: o.name, late: daysBetween(o.next.due, day), pastDeadline: !!o.next.deadline && o.next.deadline < day }))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : order.indexOf(a.step) - order.indexOf(b.step)));
}

/**
 * The PMF line and the owners at each step, counted only from what was logged, never projected:
 * owners reached (from the dials), then each step's yes (named where a name is needed; a card saved
 * on the call or after), the checks still open and the owners whose chain ended as not reached.
 */
export function pmf(log) {
  const reached = new Set(dialsOf(log).filter((e) => (RANK[e.stage] ?? 0) >= 1).map((e) => e.key)).size;
  const os = owners(log);
  // a paid step counts only on the one before it: no go-live without a card, no renewal without a go-live,
  // no money from /money without a named text
  const before = { live: (o) => !!o.cardDay, renewed: (o) => !!o.cardDay && o.steps.live?.result === "yes", money: (o) => o.steps.sent?.result === "yes" };
  const yes = (id) => os.filter((o) => o.steps[id]?.result === "yes" && (!before[id] || before[id](o))).length;
  const steps = [
    { id: "reached", label: "Owner reached", n: reached, group: "On the call" },
    { id: "texted", label: "Texted the /money link", n: yes("texted"), group: "On the call" },
    { id: "sent", label: "Sent a text from /money, named", n: yes("sent"), group: "Used it" },
    { id: "money", label: "Money in or a booking, named", n: yes("money"), group: "Used it" },
    { id: "card", label: "Card saved", n: os.filter((o) => o.cardDay).length, group: "Paid us" },
    { id: "live", label: "Charged at go-live", n: yes("live"), group: "Paid us" },
    { id: "renewed", label: "Renewed past month one", n: yes("renewed"), group: "Paid us" },
  ];
  return { renewed: yes("renewed"), bar: PMF_BAR, steps, open: os.filter((o) => o.next && !o.next.notReached).length, notReached: os.filter((o) => o.next?.notReached).length };
}

/**
 * What the list says about a lead beyond its name: who to ask for (a licence holder, owner or contact
 * column), where (a city, else a county) and why it is on the list (a "why this one" column).
 */
export function leadFacts(lead) {
  const ks = Object.keys(lead.extra ?? {});
  const find = (re, not = /$^/) => { const k = ks.find((h) => re.test(words(h)) && !not.test(words(h))); return k ? lead.extra[k] : ""; };
  return {
    ask: find(/ (licen[cs]e holder|licensee|owner|contact) /, / (phone|email|e mail|number|type|points|tier) /),
    place: find(/ city /) || find(/ county /),
    why: find(/ why this one /),
  };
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
 * Over all calls, `cleared` (archive) adds the cleared rings back as counts: dials, the answer rate and
 * the hours then equal the whole log's.
 */
export function funnel(log, { from = null, cleared = null } = {}) {
  // an owner who named an amount or a person heard the opener, whatever stage the call was logged at
  const rk = (e) => Math.max(RANK[e.stage] ?? 0, (RANK[e.stage] ?? 0) >= 1 && namedOn(e) ? 2 : 0);
  const inRange = (e) => !from || (e.day ?? e.at.slice(0, 10)) >= from;
  const es = dialsOf(log).filter(inRange).slice().sort((a, b) => (a.at < b.at ? -1 : 1));
  const owners = new Map();
  for (const e of es) if (rk(e) >= 1) { if (!owners.has(e.key)) owners.set(e.key, []); owners.get(e.key).push(e); }
  const top = (xs) => Math.max(...xs.map((e) => rk(e)));
  const os = [...owners.values()];
  const count = (r) => os.filter((xs) => top(xs) >= r).length;
  // the dials before a clearing are its counts; only the dials after it are counted one by one
  const c = !from && cleared?.through ? cleared : null;
  const ds = c ? es.filter((e) => Date.parse(e.at) >= Date.parse(c.through)) : es;
  const dials = ds.length + (c ? c.dials : 0);
  const reachedDials = ds.filter((e) => rk(e) >= 1).length + (c ? c.reached : 0);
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
    const d = ds.filter((e) => e.hour === h);
    const [cd, cr] = c?.hours?.[h] ?? [0, 0];
    return { hour: h, dials: d.length + cd, reached: d.filter((e) => rk(e) >= 1).length + cr };
  }).filter((h) => h.dials);
  byHour.forEach((h) => { h.rate = pct(h.reached, h.dials); });
  // the owners' words: on the calls, and on an after-call no (why it stopped)
  const said = [...es, ...log.filter((e) => e.kind === "step" && inRange(e))].filter((e) => e.words && e.words.trim())
    .map((e) => ({ name: e.name, at: e.at, stage: e.kind === "step" ? `${e.step}: ${e.result}` : e.stage, words: e.words.trim(), money: /\$\s?\d|\d\s?(dollars|k\b|grand)/i.test(e.words) }))
    .sort((a, b) => Number(b.money) - Number(a.money) || (a.at < b.at ? 1 : -1));
  return {
    dials, reached_dials: reachedDials, answer_rate: pct(reachedDials, dials),
    steps, drop, named: { n: named, of: heardOwners.length, rate: pct(named, heardOwners.length) }, openers, pivot,
    reasons: tally(latest("reason")), cards: tally(latest("cardTool")), byHour, words: said,
  };
}

// ------------------------------------------------------------- archiving --
/**
 * The clearing: every ring (no answer, not the owner, bad number) from before local midnight `days`
 * days ago leaves the browser, and what it decided stays as a summary, `cleared`, kept beside the log:
 *   { through, first, dials, reached, hours, leads }
 * through: the cut (ISO); every dial before it is folded in. first: the first day folded. dials and
 * reached: how many dials, and how many reached an owner; hours: the same for each hour, [dials,
 * reached] x 24. leads: each lead's folded state (compactState), so who comes next never changes.
 * Owner calls and after-call steps stay whole, however old: they hold the owner's words, the owner
 * counts, the pivot counter and the PMF line; so does a ring with words or an amount typed on it (an
 * owner call changed to "not the owner" keeps what was typed). Clearing again folds only the dials
 * since the last cut.
 * Returns { keep, cleared, dropped, cutDay }.
 *
 * A dial imported after a clearing with a time before its cut was never folded in and is not counted:
 * the log is kept on one computer, and Import is for bringing back that computer's own export.
 */
export function archive(log, cleared = null, now = new Date(), days = 30) {
  const c = new Date(now); c.setDate(c.getDate() - days); c.setHours(0, 0, 0, 0);
  const cut = c.getTime(), cutDay = localDay(c);
  const prev = cleared ?? { through: null, first: null, dials: 0, reached: 0, hours: Array.from({ length: 24 }, () => [0, 0]), leads: {} };
  const from = prev.through ? Date.parse(prev.through) : -Infinity;
  const next = prev.through && from >= cut ? prev : { ...prev, through: c.toISOString(), hours: prev.hours.map((h) => [...h]), leads: { ...prev.leads } };
  if (next !== prev) {
    const fold = dialsOf(log).filter((e) => { const t = Date.parse(e.at); return t >= from && t < cut; }).sort((a, b) => (a.at < b.at ? -1 : 1));
    const states = new Map();
    for (const e of fold) {
      states.set(e.key, foldDial(states.get(e.key) ?? next.leads[e.key] ?? {}, e));
      const owner = RANK[e.stage] >= 1;
      next.dials++; if (owner) next.reached++;
      const h = Number.isInteger(e.hour) && e.hour >= 0 && e.hour < 24 ? e.hour : new Date(e.at).getHours();
      next.hours[h][0]++; if (owner) next.hours[h][1]++;
      const day = e.day ?? localDay(new Date(e.at));
      if (!next.first || day < next.first) next.first = day;
    }
    for (const [k, S] of states) next.leads[k] = compactState(S);
  }
  const keep = keptBy(log, next);
  return { keep, cleared: next, dropped: log.length - keep.length, cutDay };
}

/** What stays beside a clearing: every step, owner call and typed-on ring, and every dial from its cut on. */
export function keptBy(log, cleared) {
  const through = cleared?.through ? Date.parse(cleared.through) : -Infinity;
  return log.filter((e) => e.kind === "step" || RANK[e.stage] >= 1 || (e.words && String(e.words).trim()) || e.amount || Date.parse(e.at) >= through);
}

/** Two clearings as one: the later cut has folded in everything the earlier one had. */
export const mergeCleared = (a, b) => (!a ? b ?? null : !b ? a : Date.parse(b.through) > Date.parse(a.through) ? b : a);

// ------------------------------------------------------- CSV out and back --
/** A cell for CSV: quoted when it must be, and a leading = + - @ made text so a spreadsheet never runs it. */
const cell = (v) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const LOG_COLUMNS = ["id", "at", "day", "hour", "key", "name", "phone", "stage", "opener", "named", "amount", "reason", "callback", "cardTool", "words", "cell", "kind", "step", "result", "who", "client", "state"];

/**
 * The log as CSV, one dial or after-call step a row, with each lead's phone as the list wrote it; then
 * the clearing, if any: one "cleared" row (its cut in `at`, its counts in `state`) and one "lead" row a
 * lead (its folded state in `state`), so no cell outgrows a spreadsheet's. readExport reads it all back.
 */
export function toCsv(log, leads = [], cleared = null) {
  const phone = new Map(leads.map((l) => [l.key, l.phone]));
  const rows = [...log];
  if (cleared?.through) {
    const { through, first, dials, reached, hours } = cleared;
    rows.push({ id: "cleared", at: through, kind: "cleared", state: JSON.stringify({ first, dials, reached, hours }) });
    for (const [key, S] of Object.entries(cleared.leads ?? {})) rows.push({ id: `cleared-${key}`, at: through, key, kind: "lead", state: JSON.stringify(S) });
  }
  return [LOG_COLUMNS.join(","), ...rows.map((e) => LOG_COLUMNS.map((c) => cell(c === "phone" ? (e.key ? phone.get(e.key) ?? e.key : "") : e[c])).join(","))].join("\n") + "\n";
}

/** An exported log back in, its calls only (readExport also reads the clearing). */
export const fromCsv = (text) => readExport(text).log;

const STATE_KEYS = { n: "number", l: "number", x: "number", d: "number", g: "number", s: "number", a: "number", c: "string" };
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
/** A lead's folded state from a cell: only the known fields, each of its type; else null. */
function readState(s) {
  const o = json(s);
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const ok = Object.entries(o).every(([k, v]) => STATE_KEYS[k] && typeof v === STATE_KEYS[k] && (k !== "c" || !Number.isNaN(Date.parse(v))));
  return ok && Object.keys(o).length ? o : null;
}

/**
 * An exported log back in: { log, cleared, unread }. The log: every row with an id, a time, a key and
 * a known stage (a step row: a known step and result). The clearing: its "cleared" row and its "lead"
 * rows, or null when the export has none or its counts do not read; unread: it had one that did not read.
 */
export function readExport(text) {
  const rows = parseCsv(text);
  const head = rows[0] ?? [];
  if (!["id", "at", "key", "stage"].every((c) => head.includes(c))) throw new Error("Not a call log export: it needs the id, at, key and stage columns.");
  const unquote = (s) => (s.startsWith("'") && /^'[=+\-@]/.test(s) ? s.slice(1) : s);
  const all = rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, unquote(r[i] ?? "")]).filter(([, v]) => v !== "")));
  let cleared = null;
  const top = all.find((e) => e.kind === "cleared" && !Number.isNaN(Date.parse(e.at ?? "")));
  const counts = top && json(top.state);
  const n = (v) => Number.isInteger(v) && v >= 0;
  if (counts && n(counts.dials) && n(counts.reached) && Array.isArray(counts.hours) && counts.hours.length === 24 && counts.hours.every((h) => Array.isArray(h) && h.length === 2 && h.every(n))) {
    const leads = {};
    for (const e of all) if (e.kind === "lead" && e.key && e.at === top.at) { const S = readState(e.state); if (S) leads[e.key] = S; }
    cleared = { through: top.at, first: typeof counts.first === "string" ? counts.first : null, dials: counts.dials, reached: counts.reached, hours: counts.hours, leads };
  }
  const log = all
    .filter((e) => e.id && e.at && e.key && !Number.isNaN(Date.parse(e.at))
      && (e.kind === "step" ? STEP_IDS.has(e.step) && ["yes", "no", "later"].includes(e.result) : e.kind == null && Object.hasOwn(RANK, e.stage)))
    // a file opened and saved in Excel comes back with TRUE and 12/1/2026: both are read as written
    .map((e) => ({ ...e, hour: e.hour != null ? Number(e.hour) : new Date(e.at).getHours(), named: /^true$/i.test(e.named ?? "") ? true : undefined,
      amount: e.amount != null ? parseAmount(e.amount) : undefined, day: /^\d{4}-\d{2}-\d{2}$/.test(e.day ?? "") ? e.day : localDay(new Date(e.at)) }));
  return { log, cleared, unread: all.some((e) => e.kind === "cleared") && !cleared };
}

/** Two logs as one, each call once by its id, in time order. */
export function merge(a, b) {
  const m = new Map();
  for (const e of [...a, ...b]) if (!m.has(e.id)) m.set(e.id, e);
  return [...m.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
}

// ---- where the log lives in the browser's storage
/** The log, under its own key. Every page opened from disk shares one storage, so an older build of the page
 * (built before this key existed) can be open or reopened next to this one: it reads and writes only the old key. */
export const LOG_KEY = "hubricon.calllog.v3";
export const OLD_LOG_KEY = "hubricon.calllog.v2";
/** Left in the old key: not a list and not a log, so an older build of the page reads it as unreadable and writes nothing. */
export const MOVED_NOTE = "moved to hubricon.calllog.v3";
/**
 * Moves a log kept under the old key into the new one, once, without loss, then leaves MOVED_NOTE in the old key.
 * Whatever an older build wrote into the old key since (a list, or `{log}`) is folded in by call id, never over what is
 * already in the new key. Returns "fresh" (nothing to move), "moved", "nospace" (the browser refused the copy: the log is still whole under the old key, nothing is changed), or "unreadable" (the old key holds something that is
 * neither a log nor the note: nothing is touched).
 */
export function migrateLog(storage) {
  let raw;
  try { raw = storage.getItem(OLD_LOG_KEY); } catch { return "unreadable"; }
  let old = [], cleared = null, hadLog = false;
  if (raw !== null && raw !== undefined) {
    let v;
    try { v = JSON.parse(raw); } catch { return "unreadable"; }
    if (v === MOVED_NOTE) hadLog = false;
    else if (Array.isArray(v)) { old = v; hadLog = true; }
    else if (v && Array.isArray(v.log)) { old = v.log; cleared = v.cleared ?? null; hadLog = true; }
    else return "unreadable";
  }
  if (hadLog) {
    let cur = { log: [], cleared: null };
    try {
      const n = storage.getItem(LOG_KEY);
      if (n !== null && n !== undefined) { const p = JSON.parse(n); if (!p || !Array.isArray(p.log)) return "unreadable"; cur = { log: p.log, cleared: p.cleared ?? null }; }
    } catch { return "unreadable"; }
    const seen = new Set(cur.log.map((e) => e.id));
    const merged = [...cur.log, ...old.filter((e) => !seen.has(e.id))];
    const both = mergeCleared(cur.cleared, cleared);
    try {
      storage.setItem(LOG_KEY, JSON.stringify({ v: 3, log: merged, cleared: both }));
      if (JSON.parse(storage.getItem(LOG_KEY)).log.length !== merged.length) return "unreadable";
    } catch { return "nospace"; }
  }
  try { storage.setItem(OLD_LOG_KEY, JSON.stringify(MOVED_NOTE)); } catch { /* the new key is already kept; the note is a guard only */ }
  return hadLog ? "moved" : "fresh";
}
