/**
 * The demo (docs/history/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07, Hubris as their
 * forward-deployed engineer; on his word of 2026-12-18 as a takeover pitch for owners who are skeptical of AI; and the
 * same day as the owner's own workspace, in the look of an enterprise workspace, built from the gaps they name and never
 * from a sample company, docs/history/DECISIONS.md): the order of a 20-minute Google Meet, and what each screen puts on
 * the window the presenter shares. The order: their workspace, empty; what they run on and the gaps they name, in their
 * words; keep what you have; what Hubris checks once it reads their records; one gap of theirs, built their way; what an
 * engineer is; why they can trust it; what it is worth to them; the close. Any closer runs it, inbound or outbound: the
 * words are in lib/demo_script.js, with the answers to what skeptics say at each screen. No figure is added up or
 * multiplied. Pure: hubricon.com/demo (assets/demo-app.js) draws both of its windows from it, and lib/forest_route.js
 * checks the answers it stores.
 *
 *   STEPS                       the nine steps, their minutes, and the screens (beats) each one has
 *   BEATS                       every screen in order, one per arrow key: { step, beat, shows }
 *   DISCOVERY                   the discovery fields the presenter types into, each with the question it answers
 *   PROSPECT                    who the demo is for, typed in the presenter when no booked Meet says it
 *   BUILT                       what Hubris builds for them, the four things it builds
 *   findsOf(f, kinds)           the file's finds of those kinds
 *   greyRootOf(a) / demoTree    the grey root their tool grows into beside the sample tree
 *   figuresFor(demo, sample, made)  the prospect's own file figures (a site booking, or a drop on the Meet's file link), else
 *                               the sample's, which only the hindsight screen beside the slides shows
 *   answersOf(a) / readAnswers  the answers as the Forest's learning room keeps them, and as sent, checked
 *   scriptVars / sayFor         the line the presenter says at a screen: lib/demo_script.js, filled in
 *   heardFor                    what skeptics say at a screen, and the answer to each (lib/demo_script.js HEARD)
 */

import { HEARD, SCRIPT } from "./demo_script.js";

export const STEPS = [
  { key: "frame", title: "Frame", minutes: 1, beats: ["open"] },
  // the founder, 2026-12-18: "talk about what they currently have, if they have it for a takeover pitch, give them the
  // reason why ours is better, and then give them an incentive, and then they transition inside"
  { key: "discovery", title: "What they have today", minutes: 4, beats: ["listen"] },
  { key: "takeover", title: "Keep what you have", minutes: 2, beats: ["takeover"] },
  // the founder, 2026-12-20: "the demo is going to have to be a look into the black box for the customer. It's going
  // to be them seeing the ontology"; and "really harp on that": they say what they want, it is built on their map, and
  // every business Hubris reads makes it better for the next ("how our alpha helps them with their alpha")
  { key: "map", title: "Your business, mapped", minutes: 2, beats: ["map"] },
  // the founder, 2026-12-18: "Our offer is about them giving us the gaps and us finding the gaps by tying in and being
  // the foundation of their company. So if we just give them a template ... we are doing exactly what the offer fights
  // against." So: what Hubris checks once it reads their records, then one gap they named, built their way
  { key: "offer", title: "Where the money slips", minutes: 4, beats: ["checks", "built"] },
  // the founder, 2026-12-12: "We are the FDE. Explain what an FDE is to them on one page."
  { key: "fde", title: "What an FDE is", minutes: 1, beats: ["fde"] },
  { key: "trust", title: "Why you can trust it", minutes: 2, beats: ["trust"] },
  // no price on any screen (Hagen, 2026-12-21): the rep says it out loud at the close, and the checkout page is the
  // first place it is written. Before it, the value built up until the price is a steal: "Keep building and building and
  // building value until $2,500 a month seems like a steal. And I actually do want it to be a steal." (2026-12-21)
  { key: "worth", title: "What it's worth to you", minutes: 2, beats: ["worth"] },
  { key: "close", title: "The close", minutes: 2, beats: ["setup"] },
];
export const BEATS = STEPS.flatMap((s, step) => s.beats.map((shows, beat) => ({ step, beat, shows })));

/**
 * What a visitor wrote when they applied on /book, set where the discovery asks for it: what they do by hand is the
 * answer to "What do you still do by hand ...", and what they pay for is the answer to "What do you run the business
 * on today?". Nothing typed on the call is ever overwritten, and an answer longer than the discovery keeps is cut at
 * a word so it still saves (readAnswers).
 */
export function withApplied(answers = {}, applied = null) {
  if (!applied || typeof applied !== "object") return answers;
  const out = { ...answers };
  const fit = (v) => { const t = String(v).trim().replace(/\s+/g, " "); return t.length <= 300 ? t : `${t.slice(0, 297).replace(/\s+\S*$/, "")}...`; };
  const put = (key, v) => { if (typeof v === "string" && v.trim() && !String(out[key] ?? "").trim()) out[key] = fit(v); };
  put("gaps", applied.pain);
  put("tool", applied.software);
  return out;
}

/** Move by one beat, never past either end. */
export const move = (pos, by) => Math.max(0, Math.min(BEATS.length - 1, (Number.isInteger(pos) ? pos : 0) + by));

// the talk's order, as a door-to-door survey of what they have: what they run on, what it leaves them doing by hand,
// then one question per problem research found (training manual, section 3), so they say the problem before we show it;
// what they've heard about AI, asked out loud so the trust screen answers their own worry; then the figures the price
// says back. bend, gaps and wish keep their words: setup's proposals read them (lib/own_propose.js HEARD)
export const DISCOVERY = [
  { key: "tool", q: "What do you run the business on today?", label: "What you run on", kind: "text" },
  { key: "toolMonthly", q: "And what does that cost a month?", label: "What it costs a month", kind: "usd" },
  { key: "gaps", q: "What do you still do by hand, or in a spreadsheet, because it can't?", label: "What you still do by hand", kind: "text" },
  { key: "bend", q: "Where does it make you work its way instead of yours?", label: "Where it makes you work its way", kind: "text" },
  { key: "prices", q: "Your costs went up this year. When did your own prices last move?", label: "When your prices last moved", kind: "text" },
  { key: "quiet", q: "If a regular account stopped ordering, how soon would you notice?", label: "When you'd notice a quiet account", kind: "text" },
  { key: "late", q: "Who chases the invoices that pay late, and when?", label: "Who chases late invoices", kind: "text" },
  { key: "ai", q: "What have you heard about AI? What would worry you about it?", label: "What worries you about AI", kind: "text" },
  { key: "wish", q: "If it were built just for your business, what would it do?", label: "If it were built for you", kind: "text" },
  { key: "accounts", q: "How many active accounts do you have?", label: "Active accounts", kind: "count" },
  { key: "worth", q: "What's a good account worth to you in a year?", label: "A good account, a year", kind: "usd" },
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

/**
 * The pay link Hagen drops in the Meet chat at the close (api/pay.js): hubricon.com/pay/<their business, as a slug>,
 * e.g. hubricon.com/pay/trinity-produce-co. One tap opens Stripe's card page, and the customer it makes carries the
 * business's name. Nothing else rides in the link: no first name, no city (the founder, 2026-12-12: "make it something
 * more professional ... right now it gives my location too"). `base` is the site the demo runs on (a preview's link
 * opens that preview). Without a business it is the bare hubricon.com/pay.
 */
export function paySlug(business) {
  return String(business ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/, "");
}
export function payLink(who = {}, base = "https://hubricon.com") {
  const slug = paySlug(prospectOf(who).business);
  return `${String(base).replace(/\/+$/, "")}/pay${slug ? `/${slug}` : ""}`;
}

const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const num = (v) => {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== "string") return null;
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v.trim() && Number.isFinite(n) && n >= 0 ? n : null;
};
const words = (s) => (typeof s === "string" && s.trim() ? s.trim().replace(/\s+/g, " ") : null);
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

/**
 * What Hubris builds for them, the four things it builds, in the order of the problems research found (the
 * training manual, section 3): their prices against their costs, the accounts going quiet, the gap they named, and the
 * Record that counts it. The ordering page left on 2026-12-12 (docs/build/FDE.md) and left the demo on 2026-12-18.
 */
export const BUILT = [
  { key: "defense", n: 1, title: "Your prices and payments", line: "Every price behind your costs, and every invoice paying late, on a list for you." },
  { key: "attack", n: 2, title: "Your quiet customers", line: "The accounts slipping away, listed while there's time to call." },
  // the owner's own (task 18b, docs/build/OWN.md): ready the first morning from what they said in discovery and what their
  // customers buy, kept with a tap; more asked for in their own words, through their own AI app if they use one; its key
  // stays "ai", the screen it has always been
  { key: "ai", n: 3, title: "Built your way", line: "Your lists are ready the first morning, from what you tell us and what your customers buy. Need more? Ask in your own words." },
  { key: "proof", n: 4, title: "Your results", line: "What Hubris built, and what it brought you, checked on your own invoices." },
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

/** The {braces} the script can use, from what the presenter typed, the file's finds and who the demo is for. */
const count = (n) => Number(n).toLocaleString("en-US");
export function scriptVars(a = {}, f = null, who = {}) {
  const price = num(a.toolMonthly);
  const pick = (kinds) => findsOf(f, kinds, 1)[0]?.who ?? null;
  const quote = (k) => words(a[k])?.replace(/[.!?]+$/, "") ?? null;
  return {
    first: who.first ?? null, business: who.business ?? null,
    tool: words(a.tool), toolCost: price ? usd(price * 100) : null,
    // an account is named only from their own file: the demo shows no sample company (the founder, 2026-12-18)
    account: f?.own ? pick(KINDS_OF.attack) : null, priced: f?.own ? pick(["stale_price"]) : null, late: f?.own ? pick(["slow_payer"]) : null,
    source: f?.own ? "the file you sent" : null,
    // the map's counts, only from their own file
    customers: f?.own && f.map?.customer ? count(f.map.customer) : null, items: f?.own && f.map?.item ? count(f.map.item) : null,
    orders: f?.own && f.map?.order ? count(f.map.order) : null,
    gap: quote("gaps"), worry: quote("ai"),
    // the yearly range their own file was read at (lib/found.js), only from their own file; no price is in the script
    low: f?.own && Number.isInteger(f.low) ? usd(f.low) : null, high: f?.own && Number.isInteger(f.high) ? usd(f.high) : null,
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

/** What skeptics say at a screen, and the answer to each, for the presenter: [] where the script has none. */
export function heardFor(pos, a = {}, f = null, who = {}) {
  const vars = scriptVars(a, f, who);
  return (HEARD[BEATS[pos]?.shows ?? "open"] ?? []).map(([they, us]) => [they, fill(us, vars)]).filter(([, us]) => us);
}
