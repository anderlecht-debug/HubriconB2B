/**
 * Demo mode (docs/build/SPEC.md section 14.4, task 10d): the order of a 20-minute Google Meet, and what each
 * step puts on the screen Hagen shares. Pure: the Forest's demo window and its presenter window both read it
 * (assets/forest-app.js), and lib/forest_route.js checks the answers it stores.
 *
 *   STEPS                       the six steps, their minutes, and the beats the reveal splits into
 *   BEATS                       every screen in order, one per arrow key: { step, beat, shows }
 *   DISCOVERY                   the discovery fields Hagen types into, each with the question it answers
 *   replaceMonthly(a)           cents a month the ordering tool and the hours typing orders cost, or null
 *   replaceSay(a)               the line Hagen says at the reveal's first beat, or null
 *   replaceShown(a)             what the shared screen shows: "About $1,800 a month we replace"
 *   greyRootOf(a)               the grey root their tool grows into beside the tree, or null
 *   demoTree(tree, a)           the sample tree with the prospect's tool as its one grey root
 *   figuresFor(demo, sample)    the prospect's own file figures (a site booking, or a drop on the Meet's file link), else the sample's
 *   rangeSay(f) / waitingSay(f) the stacked range and the cost of waiting, as the screen says them
 *   answersOf(a)                the answers as the Forest's learning room keeps them: [{ question, answer }]
 *   readAnswers(list)           answers as sent, checked; null when they are not answers to these questions
 *   sayFor(pos, a, f)           the next line to say at a beat
 */

import { FEE_CENTS, FIRST_PROVEN_CENTS, MONEY_BACK_DAYS } from "./forest.js";

// The assumption behind the hours: what an hour of someone typing orders costs, and a month's working days.
// Hagen can change the hourly figure on the call; the presenter strip says both.
export const WAGE_USD = 20;
export const WORK_DAYS = 22;

export const STEPS = [
  { key: "frame", title: "Frame", minutes: 2, beats: ["tree"] },
  { key: "discovery", title: "Discovery", minutes: 5, beats: ["listen"] },
  { key: "reveal", title: "The reveal", minutes: 7, beats: ["replace", "found", "llm"] },
  { key: "waiting", title: "The cost of waiting", minutes: null, beats: ["waiting"] },
  { key: "proof", title: "Proof and money back", minutes: 3, beats: ["rosette"] },
  { key: "close", title: "The close", minutes: 3, beats: ["setup"] },
];
export const BEATS = STEPS.flatMap((s, step) => s.beats.map((shows, beat) => ({ step, beat, shows })));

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

/** Cents a month: the tool's own price plus the hours a day at the hourly figure over a month's working days. */
export function replaceMonthly(a = {}) {
  const tool = num(a.toolMonthly), hours = num(a.hours), wage = num(a.wage) ?? WAGE_USD;
  if (!tool && !hours) return null;
  const cents = Math.round((tool ?? 0) * 100 + (hours ?? 0) * wage * WORK_DAYS * 100);
  return hours ? Math.round(cents / 10000) * 10000 : cents;   // with hours it is an estimate: to the nearest $100
}

/** "You pay $499 for Fresho and someone spends three hours a day typing orders. That's about $1,800 a month we replace." */
export function replaceSay(a = {}) {
  const m = replaceMonthly(a);
  if (m == null) return null;
  const tool = words(a.tool), price = num(a.toolMonthly), hours = num(a.hours);
  const who = words(a.who) && words(a.who).split(" ").length <= 3 ? words(a.who) : "someone";
  const paid = price ? `You pay ${usd(price * 100)}${tool ? ` for ${tool}` : " for it"}` : null;
  const typing = hours ? `${paid ? who : who[0].toUpperCase() + who.slice(1)} spends ${hoursSaid(hours)} a day typing orders` : null;
  return `${[paid, typing].filter(Boolean).join(" and ")}. That's ${hours ? "about " : ""}${usd(m)} a month we replace.`;
}

/** The shared screen's line, in the blue: "About $1,800 a month we replace". */
export function replaceShown(a = {}) {
  const m = replaceMonthly(a);
  return m == null ? null : `${num(a.hours) ? "About " : ""}${usd(m)} a month we replace`;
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
 * The figures the reveal and the cost of waiting show: the prospect's own, kept from the file they dropped
 * when they booked from the site or on the Meet's own file link Hagen texted (lib/book.js keptOf, lib/meet_token.js),
 * or else the sample's, which the SAMPLE DATA tag covers.
 */
export function figuresFor(demo = {}, sample = null) {
  const f = demo?.figures;
  if (f && Number.isInteger(f.low) && Number.isInteger(f.high)) return { ...f, own: true };
  return sample ? { ...sample, own: false } : null;
}

/** "$28,000 to $61,000 a year" */
export const rangeSay = (f) => (f ? `${usd(f.low)} to ${usd(f.high)} a year` : null);

/** The cost of waiting (section 5), in lib/firstrun.js's own words. */
export const waitingSay = (f) => (f?.waitingWeeklyCents ? `Each week these accounts stay quiet, about ${usd(f.waitingWeeklyCents)} in orders doesn't come back.` : null);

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

const LINES = {
  tree: () => "I ask a few questions, show you what Hubris found, and at the end you tell me yes or no.",
  listen: (a) => DISCOVERY.find((d) => d.kind !== "usd" && !words(a[d.key] == null ? null : String(a[d.key])))?.q ?? "Anything else I should know before I show you?",
  replace: (a) => replaceSay(a) ?? "Type the tool, its cost and the hours a day first: this line is made from them.",
  // with no file from them the range is the sample's, an invented example: the line says so and asks for theirs,
  // so the sample's figure is never said as the prospect's own (the honesty rules cover what Hagen says aloud)
  found: (a, f) => (!f ? "And that's the bonus: the accounts slipping, and the money left on the table."
    : f.own ? `And that's the bonus. From the file you sent: ${rangeSay(f)} in accounts slipping and money left on the table.`
    : `And that's the bonus. This one is the sample's, an invented distributor: ${rangeSay(f)} in accounts slipping and money left on the table. Drop your export on the link I sent and we'll see yours.`),
  // task 13 shipped "Connect your LLM" in The Wiring, so a client holds their own key once set up: the spec's
  // line (section 14.4), in the present tense
  llm: () => "And if you or your team use AI, it can build anything you want on top of this.",
  waiting: (a, f) => waitingSay(f) ?? "Every week an account stays quiet, its orders don't come back.",
  // the money back (the founder, 2026-12-06): the first month is charged at signing, and refunded in full if
  // the calls of the first MONEY_BACK_DAYS don't prove $1,000 on their own numbers once graded
  rosette: () => `Every call is sealed before it goes out, and graded on your own invoices over the 30 days after it. If the calls of our first ${MONEY_BACK_DAYS} days don't make you ${usd(FIRST_PROVEN_CENTS)}, you get your ${usd(FEE_CENTS)} back. Leave any time, and take everything with you.`,
  setup: () => `Let's set it up now. It's ${usd(FEE_CENTS)} a month. The first ${usd(FEE_CENTS)} is charged today. If the moves Hubris makes in your first ${MONEY_BACK_DAYS} days don't prove ${usd(FIRST_PROVEN_CENTS)} on your own numbers, you get the ${usd(FEE_CENTS)} back, automatically. You don't have to ask.`,
};
/** The next line to say at a beat. */
export const sayFor = (pos, a = {}, f = null) => LINES[BEATS[pos]?.shows ?? "tree"](a, f);
