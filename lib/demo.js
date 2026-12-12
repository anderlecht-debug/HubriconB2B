/**
 * The demo (docs/build/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07: "Take the FDE
 * approach and have hubris be the FDE: Show them the actual value instead of letters and numbers: Give them their
 * dream outcome"): the order of a 20-minute Google Meet, and what each screen puts on the window Hagen shares. Hubris
 * works as their forward-deployed engineer: each screen of the offer is a thing it built for them (their ordering
 * page, the notes it wrote in their name), then their morning once it runs. No figure is added up or multiplied.
 * Pure: hubricon.com/demo (assets/demo-app.js) draws both of its windows from it, and lib/forest_route.js checks the
 * answers it stores.
 *
 *   STEPS                       the eight steps, their minutes, and the screens (beats) each one has
 *   BEATS                       every screen in order, one per arrow key: { step, beat, shows }
 *   DISCOVERY                   the discovery fields Hagen types into, each with the question it answers
 *   PROSPECT                    who the demo is for, typed in the presenter when no booked Meet says it
 *   BUILT                       what Hubris builds for them, one piece per screen of the offer
 *   findsOf(f, kinds)           the file's finds of those kinds (their own file's, else the sample's)
 *   greyRootOf(a) / demoTree    the grey root their tool grows into beside the sample tree
 *   figuresFor(demo, sample, made)  the prospect's own file figures (a site booking, or a drop on the Meet's file link), else
 *                               the sample's, with what the sample business is (made.is; a distributor unless it says)
 *   answersOf(a) / readAnswers  the answers as the Forest's learning room keeps them, and as sent, checked
 *   scriptVars / sayFor         the line Hagen says at a screen: lib/demo_script.js, filled in
 */

import { FEE_CENTS, FIRST_PROVEN_CENTS, MONEY_BACK_DAYS, MONEY_BACK_LAST_DAY } from "./forest.js";
import { SCRIPT } from "./demo_script.js";

export const STEPS = [
  { key: "frame", title: "Frame", minutes: 1, beats: ["open"] },
  { key: "discovery", title: "Discovery", minutes: 5, beats: ["listen"] },
  // the end result first (Peter Cohan, Great Demo!: "Do the Last Thing First"), then how: 2026-12-12
  { key: "outcome", title: "Your morning", minutes: 1, beats: ["morning"] },
  // the ordering page, then the prospect types an order in the Meet's chat and watches it typed up (live)
  { key: "offer", title: "What Hubris builds", minutes: 6, beats: ["foundation", "live", "attack", "defense", "proof", "ai"] },
  { key: "price", title: "The price", minutes: 2, beats: ["price"] },
  // the founder's own risk reversal (2026-12-12): the first $1,000 starts it, then only a month that made them $1,000 is paid
  { key: "guarantee", title: "Only when it pays", minutes: 2, beats: ["guarantee"] },
  { key: "waiting", title: "The cost of waiting", minutes: null, beats: ["waiting"] },
  { key: "close", title: "The close", minutes: 3, beats: ["setup"] },
];
export const BEATS = STEPS.flatMap((s, step) => s.beats.map((shows, beat) => ({ step, beat, shows })));

/** Move by one beat, never past either end. */
export const move = (pos, by) => Math.max(0, Math.min(BEATS.length - 1, (Number.isInteger(pos) ? pos : 0) + by));

export const DISCOVERY = [
  { key: "accounts", q: "How many active accounts do you have?", label: "Active accounts", kind: "count" },
  { key: "worth", q: "What's a good account worth to you in a year?", label: "A good account, a year", kind: "usd" },
  { key: "lost", q: "When did you last lose one without noticing?", label: "Last lost one without noticing", kind: "text" },
  { key: "how", q: "How do your customers place orders today?", label: "How orders come in", kind: "text" },
  { key: "working", q: "How's that working for you?", label: "How that's working", kind: "text" },
  { key: "costing", q: "What's that costing you each month?", label: "What that costs you a month", kind: "text" },
  { key: "tool", q: "What do you pay for the tools you use?", label: "Ordering tool", kind: "text" },
  { key: "toolMonthly", q: "And what does that tool cost a month?", label: "The tool, a month", kind: "usd" },
  { key: "who", q: "Who takes the orders, and how long does that take each day?", label: "Who takes orders", kind: "text" },
  { key: "hours", q: "How many hours a day does that take?", label: "Hours a day", kind: "hours" },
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
export function figuresFor(demo = {}, sample = null, made = null) {
  const f = demo?.figures;
  if (f && Number.isInteger(f.low) && Number.isInteger(f.high)) return { ...f, own: true };
  return sample ? { ...sample, own: false, is: made?.is ?? "distributor" } : null;
}

// the finds each piece of the offer acts on, by kind (lib/book.js KINDS)
export const KINDS_OF = { attack: ["slipping", "lapsed"], defense: ["stale_price", "slow_payer"] };

/** The file's finds of these kinds, biggest first as the file keeps them, at most n. */
export const findsOf = (f, kinds, n = 3) => (f?.finds ?? []).filter((x) => kinds.includes(x.kind)).slice(0, n);

/** What Hubris builds for them, one piece per screen of the offer: what it is, and what it does for their day. */
export const BUILT = [
  { key: "foundation", n: 1, title: "Your ordering page", line: "Your customers reorder from their phone in two taps. Nobody types an order again." },
  { key: "attack", n: 2, title: "Your win-back notes", line: "The account that's slipping hears from you before it's gone." },
  { key: "defense", n: 3, title: "Your prices and payments", line: "Last year's prices brought up to date, and late invoices chased, politely." },
  { key: "proof", n: 4, title: "Your Record", line: "Every note and new price, and what it earned you, checked on your own invoices." },
  { key: "ai", n: 5, title: "Your AI", line: "Ask Claude or ChatGPT about your accounts, and it answers from your own invoices." },
];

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

/** Who takes the orders, said back to them: "me and Maria" is "you and Maria", "me" is "you". */
const whoSaid = (s) => {
  const m = /^(?:me|myself|i)(?:\s*(?:,|&|and)\s*(.+))?$/i.exec(s);
  return m ? (m[1] ? `you and ${m[1]}` : "you") : /^(?:we|us)$/i.test(s) ? "you" : s;
};
/** The {braces} the script can use, from what Hagen typed, the file's finds and who the demo is for. */
export function scriptVars(a = {}, f = null, who = {}) {
  const hours = num(a.hours), price = num(a.toolMonthly), name = words(a.who);
  const pick = (kinds) => findsOf(f, kinds, 1)[0]?.who ?? null;
  return {
    first: who.first ?? null, business: who.business ?? null,
    tool: words(a.tool), toolCost: price ? usd(price * 100) : null, hours: hours != null ? hoursSaid(hours) : null,
    who: name && name.split(" ").length <= 3 ? whoSaid(name) : null,
    many: Boolean(name && name.split(" ").length <= 3 && / and |&|,|^(?:me|myself|i|we|us)$/i.test(name)),
    account: pick(KINDS_OF.attack), priced: pick(["stale_price"]), late: pick(["slow_payer"]),
    source: f ? (f.own ? "the file you sent" : `the sample, an invented ${f.is ?? "distributor"}`) : null,
    fee: usd(FEE_CENTS), proven: usd(FIRST_PROVEN_CENTS), days: MONEY_BACK_DAYS, lastDay: MONEY_BACK_LAST_DAY,
  };
}

/** The next line to say at a screen. */
export function sayFor(pos, a = {}, f = null, who = {}) {
  const shows = BEATS[pos]?.shows ?? "open";
  if (shows === "listen") {
    // the first question nobody has typed an answer to
    return DISCOVERY.find((d) => !words(a[d.key] == null ? null : String(a[d.key])))?.q ?? SCRIPT.listenDone;
  }
  return fill(SCRIPT[shows], scriptVars(a, f, who)) ?? "";
}
