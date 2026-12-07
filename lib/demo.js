/**
 * The demo (docs/build/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07: "I want the
 * demo to be more offer related, and showing them the grand slam"): the order of a 20-minute Google Meet, and
 * what each screen puts on the window Hagen shares. Pure: hubricon.com/demo (assets/demo-app.js) draws both of its
 * windows from it, and lib/forest_route.js checks the answers it stores.
 *
 *   STEPS                       the seven steps, their minutes, and the screens (beats) each one has
 *   BEATS                       every screen in order, one per arrow key: { step, beat, shows }
 *   DISCOVERY                   the discovery fields Hagen types into, each with the question it answers
 *   PROSPECT                    who the demo is for, typed in the presenter when no booked Meet says it
 *   replaceMonthly(a)           cents a month the ordering tool and the hours typing orders cost, or null
 *   stackOf(a, f)               the offer, piece by piece, each with what it is worth a year, and the whole of it
 *   greyRootOf(a) / demoTree    the grey root their tool grows into beside the sample tree
 *   figuresFor(demo, sample)    the prospect's own file figures (a site booking, or a drop on the Meet's file link), else the sample's
 *   rangeSay(r) / waitingSay(f) a yearly range and the cost of waiting, as the screen says them
 *   answersOf(a) / readAnswers  the answers as the Forest's learning room keeps them, and as sent, checked
 *   sayFor(pos, a, f, who)      the line Hagen says at a screen: lib/demo_script.js, filled in
 */

import { FEE_CENTS, FIRST_PROVEN_CENTS, MONEY_BACK_DAYS, MONEY_BACK_LAST_DAY } from "./forest.js";
import { SCRIPT } from "./demo_script.js";

// The assumption behind the hours: what an hour of someone typing orders costs, and a month's working days.
// Hagen can change the hourly figure on the call; the presenter says both.
export const WAGE_USD = 20;
export const WORK_DAYS = 22;

export const STEPS = [
  { key: "frame", title: "Frame", minutes: 1, beats: ["open"] },
  { key: "discovery", title: "Discovery", minutes: 5, beats: ["listen"] },
  { key: "offer", title: "The offer", minutes: 7, beats: ["foundation", "attack", "defense", "proof", "ai"] },
  { key: "price", title: "The price", minutes: 2, beats: ["price"] },
  { key: "guarantee", title: "The money back", minutes: 2, beats: ["guarantee"] },
  { key: "waiting", title: "The cost of waiting", minutes: null, beats: ["waiting"] },
  { key: "close", title: "The close", minutes: 3, beats: ["setup"] },
];
export const BEATS = STEPS.flatMap((s, step) => s.beats.map((shows, beat) => ({ step, beat, shows })));
const OFFER = STEPS.find((s) => s.key === "offer").beats;

/** Move by one beat, never past either end. */
export const move = (pos, by) => Math.max(0, Math.min(BEATS.length - 1, (Number.isInteger(pos) ? pos : 0) + by));

export const DISCOVERY = [
  { key: "accounts", q: "How many active accounts do you have?", label: "Active accounts", kind: "count" },
  { key: "worth", q: "What's a good account worth to you in a year?", label: "A good account, a year", kind: "usd" },
  { key: "lost", q: "When did you last lose one without noticing?", label: "Last lost one without noticing", kind: "text" },
  { key: "how", q: "How do your restaurants place orders today?", label: "How orders come in", kind: "text" },
  { key: "working", q: "How's that working for you?", label: "How that's working", kind: "text" },
  { key: "costing", q: "What's that costing you each month?", label: "What it costs a month", kind: "text" },
  { key: "tool", q: "What do you pay for the tools you use?", label: "Ordering tool", kind: "text" },
  { key: "toolMonthly", q: "And what does that tool cost a month?", label: "Its cost a month", kind: "usd" },
  { key: "who", q: "Who takes the orders, and how long does that take each day?", label: "Who takes orders", kind: "text" },
  { key: "hours", q: "How many hours a day does that take?", label: "Hours a day", kind: "hours" },
  { key: "wage", q: "What does an hour of their time cost you?", label: "Their hour", kind: "usd" },
];
const QUESTIONS = new Map(DISCOVERY.map((d) => [d.q, d]));

/** Who the demo is for, when no booked Meet says it: typed in the presenter, or given in /demo's address. */
export const PROSPECT = [
  { key: "business", label: "Their business", max: 80 },
  { key: "first", label: "Their first name", max: 40 },
  { key: "city", label: "Their city", max: 40 },
];
/** The prospect as typed or sent: each field trimmed, cut to its length, and left out when empty. */
export function prospectOf(raw = {}) {
  const out = {};
  for (const p of PROSPECT) {
    const v = typeof raw?.[p.key] === "string" ? raw[p.key].replace(/\s+/g, " ").trim().slice(0, p.max) : "";
    if (v) out[p.key] = v;
  }
  return out;
}

const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const num = (v) => {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== "string") return null;
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v.trim() && Number.isFinite(n) && n >= 0 ? n : null;
};
const words = (s) => (typeof s === "string" && s.trim() ? s.trim().replace(/\s+/g, " ") : null);
const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const hoursSaid = (h) => `${Number.isInteger(h) && h <= 10 ? SMALL[h] : String(h)} hour${h === 1 ? "" : "s"}`;
// an estimate is a range, rounded down (section 4): every figure the stack adds up is cut to the whole $100 below
const down100 = (cents) => Math.floor(cents / 10000) * 10000;

/** Cents a month: the tool's own price plus the hours a day at the hourly figure over a month's working days. */
export function replaceMonthly(a = {}) {
  const tool = num(a.toolMonthly), hours = num(a.hours), wage = num(a.wage) ?? WAGE_USD;
  if (!tool && !hours) return null;
  const cents = Math.round((tool ?? 0) * 100 + (hours ?? 0) * wage * WORK_DAYS * 100);
  return hours ? Math.round(cents / 10000) * 10000 : cents;   // with hours it is an estimate: to the nearest $100
}

/** The grey root the prospect's tool grows into, labelled as The Wiring labels one: "FRESHO · $499/MO". */
export function greyRootOf(a = {}) {
  const tool = words(a.tool), price = num(a.toolMonthly);
  if (!tool || !price) return null;
  return { key: `tool:${tool.slice(0, 40)}`, label: `${tool.slice(0, 40).toUpperCase()} · $${Math.round(price).toLocaleString("en-US")}/MO`, monthly: Math.round(price) };
}

/** The sample tree with the prospect's tool as its grey root, or none until Hagen has typed it. */
export function demoTree(tree, a = {}) {
  const root = greyRootOf(a);
  return { ...tree, grey: root ? [root] : [] };
}

/**
 * The figures the offer and the cost of waiting show: the prospect's own, kept from the file they dropped when
 * they booked from the site or on the Meet's own file link Hagen texted (lib/book.js keptOf, lib/meet_token.js),
 * or else the sample's, which the SAMPLE DATA tag and every row's source line cover.
 */
export function figuresFor(demo = {}, sample = null) {
  const f = demo?.figures;
  if (f && Number.isInteger(f.low) && Number.isInteger(f.high)) return { ...f, own: true };
  return sample ? { ...sample, own: false } : null;
}

/** "$28,000 to $61,000 a year" */
export const rangeSay = (r) => (r ? (r.low === r.high ? `${usd(r.low)} a year` : `${usd(r.low)} to ${usd(r.high)} a year`) : null);

/** The cost of waiting (section 5), in lib/firstrun.js's own words. */
export const waitingSay = (f) => (f?.waitingWeeklyCents ? `Each week these accounts stay quiet, about ${usd(f.waitingWeeklyCents)} in orders doesn't come back.` : null);

// the finds each piece of the offer is worth, by kind (lib/book.js KINDS)
export const KINDS_OF = { attack: ["slipping", "lapsed"], defense: ["stale_price", "slow_payer"] };

/**
 * The offer as a stack, the way the demo builds it one screen at a time: each piece with its line and, where a
 * figure stands behind it, what it is worth a year. The Foundation's is what they told Hagen (their tool and the
 * hours typing orders); attack's and defense's are the finds in their file, or in the sample's; the proof and
 * their own AI come with it and carry no figure. A file keeps its top finds only (lib/book.js keptOf), so what
 * its total holds beyond them is one more row, "More in the file". worth adds up exactly the rows shown.
 */
export function stackOf(a = {}, f = null) {
  const m = replaceMonthly(a);
  const finds = f?.finds ?? [];
  const sum = (kinds) => {
    const xs = finds.filter((x) => kinds.includes(x.kind));
    return xs.length ? { low: xs.reduce((s, x) => s + x.low, 0), high: xs.reduce((s, x) => s + x.high, 0) } : null;
  };
  const cut = (r) => (r ? { low: down100(r.low), high: down100(r.high) } : null);
  const att = sum(KINDS_OF.attack), def = sum(KINDS_OF.defense);
  const kept = finds.reduce((s, x) => ({ low: s.low + x.low, high: s.high + x.high }), { low: 0, high: 0 });
  const rest = f && f.low - kept.low >= 100000 ? { low: f.low - kept.low, high: Math.max(f.low - kept.low, f.high - kept.high) } : null;
  const from = f ? (f.own ? "In the file you sent" : "In the sample file · An invented example") : null;
  const rows = [
    { key: "foundation", n: 1, title: "The Foundation", line: "Your customers reorder from their phone in two taps. Nobody types an order again.",
      yearly: m != null ? { low: m * 12, high: m * 12 } : null, monthly: m, estimate: num(a.hours) != null, from: m != null ? "From what you told me" : null },
    { key: "attack", n: 2, title: "Attack", line: "Slipping accounts flagged early, and the quiet ones chased to win them back.", yearly: cut(att), from: att ? from : null },
    { key: "defense", n: 3, title: "Defense", line: "Every price left behind, and every customer paying late.", yearly: cut(def), from: def ? from : null },
    ...(rest ? [{ key: "more", n: null, shows: "defense", title: "More in the file", line: "The rest of what the file shows, past its biggest finds.", yearly: cut(rest), from }] : []),
    { key: "proof", n: 4, title: "The Proof", line: "Every move sealed before it goes out, and graded on your own invoices after.", yearly: null },
    { key: "ai", n: 5, title: "Your AI", line: "Connect Claude, ChatGPT or others, and build anything you want on top.", yearly: null },
  ].map((r) => ({ ...r, shows: r.shows ?? r.key, at: OFFER.indexOf(r.shows ?? r.key) }));
  const priced = rows.filter((r) => r.yearly);
  const worth = priced.length ? { low: priced.reduce((s, r) => s + r.yearly.low, 0), high: priced.reduce((s, r) => s + r.yearly.high, 0) } : null;
  const times = worth ? Math.floor(worth.low / (FEE_CENTS * 12)) : null;
  return { rows, worth, times: times >= 2 ? times : null, own: f ? f.own : null };
}

/** What the learning room keeps: each answer beside its question, the empty ones left out. */
export function answersOf(a = {}) {
  return DISCOVERY.map((d) => ({ question: d.q, answer: words(a[d.key] == null ? null : String(a[d.key]))?.slice(0, 300) ?? null }))
    .filter((x) => x.answer);
}

/** Answers as sent to the Forest: only these questions, each answered once, in words of at most 300 characters. */
export function readAnswers(list) {
  if (!Array.isArray(list) || !list.length || list.length > DISCOVERY.length) return null;
  const seen = new Set();
  const out = [];
  for (const x of list) {
    const answer = words(x?.answer);
    if (!QUESTIONS.has(x?.question) || seen.has(x.question) || !answer || answer.length > 300) return null;
    seen.add(x.question);
    out.push({ question: x.question, answer });
  }
  return out;
}

/** A line of the script with its {braces} filled in; its "missing" version when a figure it names is not there. */
export function fill(line, vars) {
  const pick = typeof line === "string" ? { say: line } : line ?? {};
  const named = (s) => [...String(s ?? "").matchAll(/\{(\w+)\}/g)].map((x) => x[1]);
  const whole = (s) => named(s).every((k) => vars[k] != null && vars[k] !== "");
  const s = whole(pick.say) ? pick.say : pick.missing && whole(pick.missing) ? pick.missing : null;
  return s == null ? null : s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));
}

/** The {braces} the script can use, from what Hagen typed, the figures and who the demo is for. */
export function scriptVars(a = {}, f = null, who = {}) {
  const st = stackOf(a, f), m = replaceMonthly(a), hours = num(a.hours), price = num(a.toolMonthly);
  const row = (k) => st.rows.find((r) => r.key === k)?.yearly ?? null;
  const name = words(a.who);
  return {
    first: who.first ?? null, business: who.business ?? null,
    tool: words(a.tool), toolCost: price ? usd(price * 100) : null, hours: hours != null ? hoursSaid(hours) : null,
    who: name && name.split(" ").length <= 3 ? name : "someone",
    foundation: m != null ? `${hours != null ? "about " : ""}${usd(m)}` : null,
    attack: rangeSay(row("attack")), defense: rangeSay(row("defense")), worth: rangeSay(st.worth), times: st.times,
    source: f ? (f.own ? "the file you sent" : "the sample, an invented distributor") : null,
    waiting: f?.waitingWeeklyCents ? usd(f.waitingWeeklyCents) : null,
    fee: usd(FEE_CENTS), proven: usd(FIRST_PROVEN_CENTS), days: MONEY_BACK_DAYS, lastDay: MONEY_BACK_LAST_DAY,
  };
}

/** The next line to say at a screen. */
export function sayFor(pos, a = {}, f = null, who = {}) {
  const shows = BEATS[pos]?.shows ?? "open";
  if (shows === "listen") {
    // the first question nobody has typed an answer to; the hourly figure has its own default, so it is never asked
    return DISCOVERY.find((d) => d.key !== "wage" && !words(a[d.key] == null ? null : String(a[d.key])))?.q ?? SCRIPT.listenDone;
  }
  return fill(SCRIPT[shows], scriptVars(a, f, who)) ?? "";
}
