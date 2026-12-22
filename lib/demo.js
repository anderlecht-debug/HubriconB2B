/**
 * The demo (docs/history/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07, Hubris as their
 * forward-deployed engineer; on his word of 2026-12-18 as a takeover pitch for owners who are skeptical of AI; and the
 * same day as the owner's own workspace, in the look of an enterprise workspace, built from the gaps they name and never
 * from a sample company, docs/history/DECISIONS.md): the order of a 20-minute Google Meet, and what each screen puts on
 * the window the presenter shares. The order: their workspace, empty; what they run on and the gaps they name, in their
 * words; keep what you have; then the value in three acts (Hagen, 2026-12-21): their business mapped into the ontology,
 * and one kind of thing in it opened; what they asked for, built on that map; every business making Hubris better; then
 * what an engineer is; why they can trust it; everything they get; the close. Any closer runs it, inbound or outbound: the
 * words are in lib/demo_script.js, with the answers to what skeptics say at each screen. No figure is added up or
 * multiplied. Pure: hubricon.com/demo (assets/demo-app.js) draws both of its windows from it, and lib/admin_route.js
 * checks the answers it stores.
 *
 *   STEPS                       the ten steps, their minutes, and the screens (beats) each one has
 *   BEATS                       every screen in order, one per arrow key: { step, beat, shows }
 *   DISCOVERY                   the discovery fields the presenter types into, each with the question it answers
 *   PROSPECT                    who the demo is for, typed in the presenter when no booked Meet says it
 *   figuresFor(demo)            the prospect's own file's counts (a site booking, or a drop on the Meet's file link), or none
 *   answersOf(a) / readAnswers  the answers as the private page's demos room keeps them, and as sent, checked
 *   scriptVars / sayFor         the line the presenter says at a screen: lib/demo_script.js, filled in
 *   heardFor                    what skeptics say at a screen, and the answer to each (lib/demo_script.js HEARD)
 */

import { HEARD, SCRIPT } from "./demo_script.js";

export const STEPS = [
  { key: "frame", title: "Frame", minutes: 1, beats: ["open"] },
  // the founder, 2026-12-18: "talk about what they currently have, if they have it for a takeover pitch, give them the
  // reason why ours is better, and then give them an incentive, and then they transition inside"
  { key: "discovery", title: "What they have today", minutes: 3, beats: ["listen"] },
  { key: "takeover", title: "Keep what you have", minutes: 1, beats: ["takeover"] },
  // the value, built the way the reference builds it, in three acts (Hagen, 2026-12-21, rejecting every dollar finding
  // and leak list as the old offer): first their own business, mapped into the ontology ("a look into the black box for
  // the customer. It's going to be them seeing the ontology", 2026-12-20); then they say what they want and see it built
  // on that map, by our engineers or through the connector to their own AI app; then the flywheel, every client makes
  // Hubris better ("how our alpha helps them with their alpha")
  { key: "map", title: "Your business, mapped", minutes: 3, beats: ["map", "object"] },
  { key: "build", title: "Built for what you ask", minutes: 3, beats: ["built"] },
  { key: "better", title: "Every business makes it better", minutes: 2, beats: ["better"] },
  // the founder, 2026-12-12: "We are the FDE. Explain what an FDE is to them on one page."
  { key: "fde", title: "What an FDE is", minutes: 1, beats: ["fde"] },
  { key: "trust", title: "Why you can trust it", minutes: 1, beats: ["trust"] },
  // no price on any screen (Hagen, 2026-12-21): the rep says it out loud at the close, and the checkout page is the
  // first place it is written. Before it, everything they get, one thing a screen, stacked up until the price is a steal:
  // "Keep building and building and building value until $2,500 a month seems like a steal. And I actually do want it
  // to be a steal."; "our options for the demo aren't options. They're just what they're going to get no matter what."
  { key: "gets", title: "What you get", minutes: 3, beats: ["gets", "gets", "gets", "gets", "gets", "gets"] },
  { key: "close", title: "The close", minutes: 2, beats: ["setup"] },
];
/**
 * Everything they get, one a screen of the "What you get" step, in the order the rep stacks them (Hagen, 2026-12-21, the
 * close he learned at Vivint: walk through everything, one thing at a time, each with what it does; none is an option,
 * they get all of it). Each line true today: the map (lib/ontology.js), the engineer and our team, what they ask for
 * built on it, their own AI app through the connector (lib/mcp/), what every business teaches it (lib/layouts.js,
 * lib/tool_recipes.js), and their data (terms.html, your-data.html).
 */
export const GETS = [
  { key: "map", title: "Your business, mapped.", does: "Every customer, item, order, price, payment and supplier, connected the way you really work.",
    points: ["Built from the files you already have.", "Every value points back to the line it came from.", "Kept up with every file you send."] },
  { key: "engineer", title: "An engineer inside your business.", does: "Hubris works inside your business every day, with our team behind it.",
    points: ["It learns how you run, and fits itself to you.", "Our team runs your calls and answers when you write.", "One customer: you."] },
  { key: "built", title: "Built for what you ask.", does: "Say what you want in your own words, and it's built on your map.",
    points: ["No menu of features to pick from.", "Yours to keep, change or take out.", "Anything new, any time, with no add-ons."] },
  { key: "ai", title: "The AI app you already use, connected.", does: "Ask it about your business in plain words. It reads your map.",
    points: ["Answers from your own files.", "It asks you before anything changes.", "Or never touch AI yourself at all."] },
  { key: "better", title: "Better every month.", does: "Every business Hubris reads makes it better, and you get every improvement.",
    points: ["Your files read with fewer questions.", "What's built for others, ready to build for you.", "What it learns, never anyone's data."] },
  { key: "yours", title: "Your data stays yours.", does: "Never sold, and no other business ever sees it.",
    points: ["Take all of it with you, any day.", "Deleted when you ask.", "Locked up, for you and our team."] },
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
/**
 * The talk an address opens. An address that names a prospect is that prospect's demo: one kept on this device for
 * anyone else starts over, so no prospect is ever shown another's words. The same address again (a reload, the
 * presenter's window) keeps its place, its answers and any name corrected since. from: the address the talk was opened by.
 */
export function talkFor(talk, address, now) {
  const one = (w) => PROSPECT.map((p) => String(w?.[p.key] ?? "").toLowerCase()).join("|");
  if (!Object.keys(address ?? {}).length) return talk;
  if (talk.from && one(talk.from) === one(address)) return talk;
  return { pos: 0, startedAt: now, answers: {}, who: { ...address }, saved: "", from: { ...address } };
}

export const move = (pos, by) => Math.max(0, Math.min(BEATS.length - 1, (Number.isInteger(pos) ? pos : 0) + by));

// the talk's order, as a door-to-door survey of what they have: what they run on, what it leaves them doing by hand and
// where it bends them, what they've heard about AI (asked out loud so the trust screen answers their own worry), then
// what they'd have built if it were built just for them. No question about money slipping: that was the old offer
// (Hagen, 2026-12-21). bend, gaps and wish keep their words: setup's proposals read them (lib/own_propose.js HEARD)
export const DISCOVERY = [
  { key: "tool", q: "What do you run the business on today?", label: "What you run on", kind: "text" },
  { key: "toolMonthly", q: "And what does that cost a month?", label: "What it costs a month", kind: "usd" },
  { key: "gaps", q: "What do you still do by hand, or in a spreadsheet, because it can't?", label: "What you still do by hand", kind: "text" },
  { key: "bend", q: "Where does it make you work its way instead of yours?", label: "Where it makes you work its way", kind: "text" },
  { key: "ai", q: "What have you heard about AI? What would worry you about it?", label: "What worries you about AI", kind: "text" },
  { key: "wish", q: "If it were built just for your business, what would it do?", label: "If it were built for you", kind: "text" },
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
 * opens that preview). A closer's price code goes on the end (/pay/<slug>/<code>). Without a business it is the bare hubricon.com/pay.
 */
export function paySlug(business) {
  return String(business ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/, "");
}
/** A price code as typed in the presenter: its letters and digits, lowercase, six at most (lib/checkout.js PRICE_CODE). */
export const codeOf = (raw) => String(raw ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6);
export function payLink(who = {}, base = "https://hubricon.com", code = "") {
  const slug = paySlug(prospectOf(who).business), c = codeOf(code);
  return `${String(base).replace(/\/+$/, "")}/pay${slug ? `/${slug}` : ""}${c ? (slug ? `/${c}` : `?code=${c}`) : ""}`;
}

const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const num = (v) => {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== "string") return null;
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v.trim() && Number.isFinite(n) && n >= 0 ? n : null;
};
const words = (s) => (typeof s === "string" && s.trim() ? s.trim().replace(/\s+/g, " ") : null);
/**
 * The figures the map shows: the prospect's own, kept from the file they dropped when they booked from the site or on
 * the Meet's own file link Hagen texted (lib/book.js keptOf, lib/meet_token.js), and only when they carry the map's
 * counts. Counts only: no dollar finding is kept or shown (Hagen, 2026-12-21). No file, no figures: a sample's never
 * stand in for theirs.
 */
export function figuresFor(demo = {}) {
  const f = demo?.figures;
  return f && Number.isInteger(f.map?.customer) ? { ...f, own: true } : null;
}

/** What the learning room keeps: each answer beside its question, the empty ones left out. */
export function answersOf(a = {}) {
  return DISCOVERY.map((d) => ({ question: d.q, answer: words(a[d.key] == null ? null : String(a[d.key]))?.slice(0, 300) ?? null }))
    .filter((x) => x.answer);
}

/** Answers as sent to the private page: only these questions, each answered once, in words of at most 300 characters. */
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
  const quote = (k) => words(a[k])?.replace(/[.!?]+$/, "") ?? null;
  const m = f?.own && f.map?.customer ? f.map : null;
  return {
    first: who.first ?? null, business: who.business ?? null,
    tool: words(a.tool), toolCost: price ? usd(price * 100) : null,
    source: m ? "the file you sent" : null,
    // the map's counts, only from their own file: the demo shows no sample company (the founder, 2026-12-18)
    customers: m ? count(m.customer) : null, items: m?.item ? count(m.item) : null, orders: m?.order ? count(m.order) : null,
    gap: quote("gaps"), wish: quote("wish"), worry: quote("ai"),
  };
}

/** The next line to say at a screen. */
export function sayFor(pos, a = {}, f = null, who = {}) {
  const shows = BEATS[pos]?.shows ?? "open";
  if (shows === "listen") {
    // the first question nobody has typed an answer to
    return DISCOVERY.find((d) => !words(a[d.key] == null ? null : String(a[d.key])))?.q ?? SCRIPT.listenDone;
  }
  // a step of several screens of one kind (what you get) has a line for each
  const line = Array.isArray(SCRIPT[shows]) ? SCRIPT[shows][BEATS[pos].beat] : SCRIPT[shows];
  return fill(line, scriptVars(a, f, who)) ?? "";
}

/** What skeptics say at a screen, and the answer to each, for the presenter: [] where the script has none. */
export function heardFor(pos, a = {}, f = null, who = {}) {
  const vars = scriptVars(a, f, who);
  return (HEARD[BEATS[pos]?.shows ?? "open"] ?? []).map(([they, us]) => [they, fill(us, vars)]).filter(([, us]) => us);
}
