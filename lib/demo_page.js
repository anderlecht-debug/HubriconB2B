/**
 * The demo's two windows (docs/build/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07,
 * Hubris as their forward-deployed engineer), as HTML strings, so hubricon.com/demo (assets/demo-app.js) and the
 * tests draw the same thing:
 *
 *   orderOnDay(order, now)    the sample's last order and delivery, moved on by whole weeks to the week the demo runs
 *   demoStage(pos, ctx)       what the prospect sees at a screen: the cover (their business isn't a template), their
 *                             own words about the systems they run on, what an FDE is, template software against
 *                             Hubricon, what Hubris builds around them one thing at a time (their ordering page, the
 *                             notes it wrote in their name), their morning once it runs, the price, when they pay,
 *                             and setup
 *   presenterStrip(pos, ctx)  Hagen's window, which he does not share: the steps with the current one marked, the
 *                             minutes left, the line to say, who the demo is for, and the discovery fields
 *   leftSay(pos, startedAt)   the minutes left in a step, as the strip says them
 *   hindsightStage(pos, ctx)  a screen beside the slides, not one of them (the hindsight test, docs/build/FDE.md): the
 *                             sample's file cut back 90 days, who the rules named then, and what each did after. Hagen
 *                             puts it on the shared window from the presenter when a prospect asks how Hubris knows;
 *                             the next arrow key takes it off. It never changes a slide or the slides' count
 *
 * ctx: { view (lib/meet.js personalise of assets/demo-henderson.json), answers, figures (lib/demo.js figuresFor),
 *        who (the prospect), width, height, phone, now (the day, for the order's dates), left, saved, canSave (a booked Meet whose answers the Forest
 *        keeps), askWho (no booked Meet: the presenter asks who the demo is for) }
 * Nothing here reads a row of anyone's file: the figures are the totals and finds a site booking or a drop on the
 * Meet's file link kept, or the sample's, and every screen that shows the sample's says so.
 */
import { BEATS, BUILT, DISCOVERY, KINDS_OF, PROSPECT, STEPS, demoTree, findsOf, payLink, sayFor, scriptVars } from "./demo.js";
import { messageFor, subjectFor } from "./notes.js";
import { FEE_CENTS, MONTH_DECIDED_DAY } from "./forest.js";
import { COHORT_KINDS } from "./rules.js";
// the days each move is checked over on the owner's invoices: lib/agent.js MEASURE_AFTER_DAYS (lib/demo.test.mjs holds them together)
export const CHECKED_DAYS = 30;
import { ownerPage } from "./owner_page.js";
import { SAYS as HINDSIGHT_SAYS, daySaid } from "./hindsight_words.js";
import { orderScreen, money as orderMoney } from "./order_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
// a dollar figure in the blue, its own commas and not a sentence's: "$1,000," blues "$1,000"
const money = (s) => esc(s).replace(/(\$\d{1,3}(?:,\d{3})*)/g, '<span class="ow-money">$1</span>');
const two = (n) => String(n).padStart(2, "0");

/** The line under every price: data/offer.json's charge_line, from the same figures (scripts/build-pages.test.mjs). */
export const CHARGE_LINE = `${usd(FEE_CENTS)} today starts it. After that, ${usd(FEE_CENTS)} only for a month that's brought you ${usd(FEE_CENTS)} in sales or savings. Cancel online.`;
/** The home page's promise, said the same way here (the founder's risk reversal, 2026-12-12: no money back, a month unproven is not paid). */
export const PROMISE = `Your first ${usd(FEE_CENTS)} starts it. After that, you only pay in a month we've brought you ${usd(FEE_CENTS)} in sales or savings.`;

const said = (s) => String(s ?? "").trim().replace(/[.!]+$/, "");
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const whoOf = (ctx) => ctx.who?.business ?? ctx.view.sample?.business ?? ctx.view.business;
const sampleTag = (v) => `<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA${v.sample?.city ? ` · ${esc(v.sample.city)}` : ""}</p>`;
// the screens that show the sample's page, notes or morning; the cover, discovery, the FDE, the template, the price, when
// they pay and the close show their own words, the idea and the terms, so they carry no tag
const SAMPLED = new Set(["foundation", "attack", "defense", "proof", "ai", "morning"]);
const DAY = 86400000;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (iso) => { const d = new Date(`${iso}T12:00:00Z`); return `${WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`; };
const plusDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** The sample's last order and delivery, moved on by whole weeks so the delivery is still ahead on the day the demo runs. */
export function orderOnDay(order, now = Date.now()) {
  if (!order?.delivery?.date) return order;
  const ahead = Date.parse(`${order.delivery.date}T12:00:00Z`) - now;
  const weeks = ahead > 0 ? 0 : Math.ceil(-ahead / (7 * DAY));
  const date = plusDays(order.delivery.date, weeks * 7);
  return { ...order, delivery: { ...order.delivery, date, words: shortDay(date) },
    last: order.last ? { ...order.last, when: plusDays(order.last.when, weeks * 7) } : order.last };
}

// ── The slideshow layer (Hagen, 2026-12-12: "use human-like design elements instead ... also go as a slideshow and
// actually explain things to them and make it easy for me to be like, this is what this does, this is what that does").
// Every screen sits in a deck: the chapters along the top, the current one underlined by hand, and the slide's number.
// The screens that show a thing Hubris builds carry numbered marker pins on it, and beside it the same numbers say what
// each part does, in a line Hagen can read out. The marker yellow (--mark) is the pointing, never money: blue stays money.
const CHAPTER = { frame: "Hello", discovery: "Your systems", fde: "An FDE", template: "No template", offer: "Built for you",
  outcome: "Your morning", price: "The price", guarantee: "When you pay", close: "Start" };
// a pen line, drawn once under the chapter on screen; and a hand-drawn arrow toward the thing being explained
const SCRIBBLE = '<svg class="dm-scribble" viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M3 7.5c14-3.5 30-4.6 47-3.2 15 1.2 26 3.4 43 2.6 9-.4 16-1.6 24-3.4"/></svg>';
const ARROW = '<svg class="dm-arrow" viewBox="0 0 96 56" aria-hidden="true"><path pathLength="1" d="M4 46c10-22 30-36 56-36 11 0 20 3 28 8"/><path pathLength="1" d="M76 8.5l12.5 9.5-14 5"/></svg>';
const CIRCLE = '<svg class="dm-circle" viewBox="0 0 120 70" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M70 6C38 2 8 14 6 34c-2 20 26 31 58 30 30-1 52-13 50-31C112 15 88 5 58 7"/></svg>';

/** The deck along the top of every screen: who it's for, the chapters with the current one underlined, and the slide's number. */
function deckTop(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const ch = STEPS.map((s, i) => {
    const state = i < b.step ? "seen" : i === b.step ? "here" : "ahead";
    // the chapter with more than one slide shows them as numbers under it, the ones seen filled
    const sub = s.beats.length > 1 ? `<span class="dm-deck-sub" aria-hidden="true">${s.beats.map((_, j) => {
      const on = i < b.step || (i === b.step && j <= b.beat);
      return `<i${on ? ` class="is-on${i === b.step && j === b.beat ? " is-at" : ""}"` : ""}>${j + 1}</i>`;
    }).join("")}</span>` : "";
    return `<li class="is-${state}"${state === "here" ? ' aria-current="step"' : ""}><span class="dm-deck-t">${esc(CHAPTER[s.key] ?? s.title)}${state === "here" ? SCRIBBLE : ""}</span>${sub}</li>`;
  }).join("");
  return `<header class="dm-deck"><p class="dm-deck-for"><svg class="dm-deck-mark" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="5"/><path d="M22.5 18h6.5v11h6V18h6.5v28H35V35.5h-6V46h-6.5z" fill="currentColor"/></svg><span>For ${esc(whoOf(ctx))}</span></p>`
    + `<ol class="dm-deck-ch" aria-label="The demo">${ch}</ol><p class="dm-deck-n"><b>${two(pos + 1)}</b><span>/ ${two(BEATS.length)}</span></p></header>`;
}

/** A marker pin, numbered, drawn on the edge of what it points at. */
const pinOf = (n, at = "l") => `<i class="dm-pin is-${at}" style="--n:${n}" aria-hidden="true">${n}</i>`;
/**
 * A pin put in a screen's HTML where `needle` is ("|" marks the spot inside it; else just after it), or null when the
 * screen doesn't have it. The element it lands in holds it (assets/demo.css: anything with a pin as a child).
 */
function pinIn(html, needle, n, at) {
  const [a, b = ""] = needle.split("|");
  const i = html.indexOf(a + b);
  if (i < 0) return null;
  return html.slice(0, i + a.length) + pinOf(n, at) + html.slice(i + a.length);
}
/** A screen with its guide's pins put in, and the guide cut to the parts the screen has, numbered in the same order. */
function pinned(html, guide = []) {
  const shown = [];
  for (const g of guide) {
    const next = pinIn(html, g.at[0], shown.length + 1, g.at[1]);
    if (next == null) continue;
    html = next;
    shown.push(g);
  }
  return { html, guide: shown };
}
/** The guide beside a screen: each number, what that part is, and what it does, in one line Hagen can say. */
const guideList = (guide, { arrow = false } = {}) => (guide.length ? `<div class="dm-guide-w">${arrow ? ARROW : ""}<p class="dm-guide-k">What you're looking at</p>`
  + `<ol class="dm-guide">${guide.map((g, i) => `<li style="--n:${i + 1}"><i class="dm-pin is-list" aria-hidden="true">${i + 1}</i><p><b>${esc(g.t)}</b> ${money(g.w)}</p></li>`).join("")}</ol></div>` : "");
/** A headline with one phrase of it marked, as a marker pen would: the point of the slide. */
const marked = (h, phrase) => (phrase && h.includes(phrase) ? esc(h).replace(esc(phrase), `<mark class="dm-mark">${esc(phrase)}</mark>`) : esc(h));

// ── 1. Frame: their name on the sample tree, the owner app as a client sees it ──
function treeBeat(view, ctx) {
  const page = ownerPage({ ...view, tree: demoTree(view.tree, ctx.answers) }, { room: "home", width: ctx.width, height: ctx.height, phone: ctx.phone })
    // what this screen is, over the greeting; and the app's own words made plain for someone who has never seen it
    .replace('<h1 class="ow-greeting">', '<p class="ow-tag dm-open-cap">YOUR MORNING, ONCE HUBRIS IS BUILT</p><h1 class="ow-greeting">')
    .replace(/(\d+) moves? waits? for your yes/, (m, n) => `${n} draft${n === "1" ? "" : "s"} wait${n === "1" ? "s" : ""} for your yes`);
  // the slide: the app with its parts pinned, and beside it what each one does
  const { html, guide } = pinned(page, GUIDE.app(view, ctx));
  return `<div class="dm-open"><div class="dm-app">${html}</div>${guide.length ? `<aside class="dm-open-guide"><p class="dm-kick-t">The app you open each morning</p>${guideList(guide)}</aside>` : ""}</div>`;
}

// ── 1. The cover: the idea the whole demo is about, in one line, and what the call will cover ──
// a template drawn as the same box six times, and a business drawn as its own shape with what's built fitted inside it
export const COVER_FIG = '<svg class="dm-cover-svg" viewBox="0 0 520 190" role="img" aria-label="The same template six times, against one shape built to fit">'
  + [0, 1, 2].flatMap((c) => [0, 1].map((r) => `<rect x="${12 + c * 62}" y="${30 + r * 62}" width="48" height="48" rx="6" class="is-tpl"/><path d="M${22 + c * 62} ${46 + r * 62}h28M${22 + c * 62} ${56 + r * 62}h20M${22 + c * 62} ${66 + r * 62}h24" class="is-tpl-l"/>`)).join("")
  + '<path pathLength="1" class="is-arrow" d="M214 96c22-14 44-16 66-4"/><path pathLength="1" class="is-arrow" d="M268 80l14 12-16 7"/>'
  + '<path class="is-biz" d="M318 34c26-14 58 6 84-6 22-10 46-4 58 16 10 18-6 30 4 48 12 22 2 46-22 54-24 8-40-8-66 2-26 10-52 4-62-18-8-18 6-30-2-50-6-16-12-36 6-46z"/>'
  + '<path class="is-fit" d="M330 46c22-10 50 6 72-4 18-8 38-2 48 14 8 14-6 26 4 42 10 18 2 36-18 42-20 6-34-6-56 2-22 8-42 2-50-14-6-14 6-24-2-40-6-14-10-30 2-42z"/>'
  + '<text x="105" y="176" class="is-k">The same template, for everyone</text><text x="398" y="186" class="is-k">Yours, built around you</text></svg>';
function coverBeat(view, ctx) {
  const plan = ["Your systems, in your words", "What an FDE is", "What we'd build around you", "The price, and when you pay"];
  return `<section class="dm-cover" aria-labelledby="dm-cover-h"><div class="dm-cover-copy"><p class="ow-tag">HUBRICON · FOR ${esc(whoOf(ctx).toUpperCase())}</p>`
    + `<h1 class="dm-cover-h" id="dm-cover-h">Your business isn&#39;t a template.<span>So we don&#39;t hand you one.</span></h1>`
    + `<p class="dm-cover-sub">Hubricon is your forward-deployed engineer. We mold ourselves to how you run, and you get the <mark class="dm-mark">creative freedom</mark> to build what your current systems leave out.</p></div>`
    + `<div class="dm-cover-side"><figure class="dm-cover-fig">${COVER_FIG}</figure>`
    + `<div class="dm-cover-plan"><p class="dm-guide-k">On this call</p><ol>${plan.map((t, i) => `<li><span class="dm-n">${i + 1}</span>${esc(t)}</li>`).join("")}</ol></div></div></section>`;
}

// ── 2. Discovery: their own words, on the screen as Hagen types them ──
const shownAnswer = (d, v) => {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (d.kind === "usd" && /^[\d,.]+$/.test(s)) return `$${Number(s.replace(/,/g, "")).toLocaleString("en-US")}`;
  if (d.kind === "hours" && /^[\d.]+$/.test(s)) return `${s} hour${s === "1" ? "" : "s"} a day`;
  // a sentence they said, ended like one: four words or more, and no stop of its own
  return d.kind === "text" && s.split(/\s+/).length >= 4 && /[\p{L}\d]$/u.test(s) ? `${s}.` : s;
};
// the board's cards, one per subject: what they run on with its price, how orders come in, where it makes them work its
// way, what they still do by hand, what they'd have built, their accounts with what one is worth, who takes the orders
const CARDS = [["tool", "toolMonthly"], ["how"], ["bend"], ["gaps"], ["wish"], ["accounts", "worth"], ["who", "hours"]];
const byKey = new Map(DISCOVERY.map((d) => [d.key, d]));
// each card: its subject, what they said in it, and under that the question still to ask; the next card to ask is marked,
// and the ones after it wait, quieter, so the board reads as the talk's order and never as a form
function listenBeat(view, ctx) {
  const said = (k) => { const s = shownAnswer(byKey.get(k), ctx.answers?.[k]); return s && k === "toolMonthly" ? `${s} a month` : s; };
  const next = CARDS.findIndex((keys) => keys.some((k) => !said(k)));
  const items = CARDS.map((keys, i) => {
    const ask = keys.find((k) => !said(k));
    const state = !ask ? " is-said" : i === next ? " is-next" : i > next ? " is-later" : "";
    return `<div class="dm-said-i${state}" data-said="${keys[0]}"><dt>${esc(byKey.get(keys[0]).label)}</dt>`
      + keys.map(said).filter(Boolean).map((s) => `<dd>${money(s)}</dd>`).join("")
      + (ask ? `<dd class="dm-said-q">${esc(byKey.get(ask).q)}</dd>` : "") + `</div>`;
  }).join("");
  return `<section class="dm-board" aria-labelledby="dm-board-h"><p class="ow-tag">DISCOVERY · ${esc(whoOf(ctx).toUpperCase())}</p>`
    + `<h1 class="dm-h" id="dm-board-h">Your systems, and the gaps they leave, in your words.</h1><dl class="dm-said">${items}</dl></section>`;
}

// ── 3. What an FDE is, on one page (the founder, 2026-12-12: "We are the FDE. Explain what an FDE is to them on one page") ──
// one product drawn out to many customers, against many things drawn in to one customer
const ONE_TO_MANY = '<svg class="dm-fde-svg" viewBox="0 0 220 90" aria-hidden="true"><rect x="8" y="33" width="34" height="24" rx="4" class="is-one"/>'
  + [0, 1, 2, 3, 4].map((i) => `<path d="M44 45L${150} ${9 + i * 18}" class="is-line"/><circle cx="160" cy="${9 + i * 18}" r="7" class="is-dot"/><circle cx="184" cy="${9 + i * 18}" r="7" class="is-dot"/><circle cx="208" cy="${9 + i * 18}" r="7" class="is-dot"/>`).join("") + "</svg>";
const MANY_TO_ONE = '<svg class="dm-fde-svg" viewBox="0 0 220 90" aria-hidden="true">'
  + [0, 1, 2, 3, 4].map((i) => `<rect x="${8 + (i % 2) * 22}" y="${4 + i * 17}" width="${30 + (i * 7) % 20}" height="12" rx="3" class="is-part"/><path d="M${44 + (i * 7) % 20} ${10 + i * 17}L166 45" class="is-line"/>`).join("")
  + '<circle cx="186" cy="45" r="24" class="is-you"/><text x="186" y="50" class="is-you-t">You</text></svg>';
// what an FDE does, in three steps: the demo's slide and the home page's #fde say them from here (scripts/pages-v2.mjs)
export const FDE_STEPS = [
  ["Moves in.", "Reads your invoices: your accounts, your items, your prices, who buys what and when."],
  ["Finds the gaps.", "Where your systems make you work their way, or leave you doing it by hand."],
  ["Builds what fills them.", "Around you, not a template. And you can ask for more any time."],
];
// where the role comes from, said beside it wherever it is named
export const FDE_SOURCE = "The role comes from Palantir, where an FDE works on \u201cone customer, many capabilities.\u201d";
function fdeBeat() {
  const steps = FDE_STEPS;
  return `<section class="dm-fde" aria-labelledby="dm-fde-h"><p class="ow-tag">WHAT&#39;S AN FDE?</p>`
    + `<h1 class="dm-h" id="dm-fde-h">A forward-deployed engineer works inside <mark class="dm-mark">your</mark> business, and builds around it.</h1>`
    + `<div class="dm-fde-vs"><div class="dm-fde-col"><p class="ow-tag">A SOFTWARE COMPANY&#39;S ENGINEER</p>${ONE_TO_MANY}<p class="dm-fde-big">One product, for thousands of customers.</p><p class="dm-small">You learn its screens, and fit your business to them.</p></div>`
    + `<div class="dm-fde-col is-you"><p class="ow-tag">YOUR FDE</p>${MANY_TO_ONE}<p class="dm-fde-big">One customer, you. Whatever you need.</p><p class="dm-small">It learns how you run, and fits itself to you.</p></div></div>`
    + `<ol class="dm-fde-steps">${steps.map(([t, w], i) => `<li><span class="dm-n">${i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}</ol>`
    + `<p class="dm-fde-end"><b>Hubricon is your FDE.</b> Hubris, our engine, does the building. <span class="dm-src">${esc(FDE_SOURCE)}</span></p></section>`;
}

// ── 4. Template software against Hubricon, and the gaps they named (the founder, 2026-12-12: "how we beat out our
// competitors by molding ourselves to their business instead of giving them a template. And we allow them the creative
// freedom, literally say that, to get their systems built"). The slide names no one (docs/build/COMPETITORS.md); the
// others' builders are triggers and actions, on a higher tier, as their own pages say ──
// the home page's #fde sets the same rows side by side (scripts/pages-v2.mjs)
export const VERSUS = [
  ["The same screens for every customer.", "Built from your own invoices: your accounts, your items, your prices."],
  ["You change how you work to fit it.", "It changes to fit how you work."],
  ["Need more? A builder of triggers and actions, often on a higher plan.", `Need more? Say it in your own words. It's in the ${usd(FEE_CENTS)}.`],
  ["The gaps stay yours to work around.", "The gaps are what we build."],
];
function templateBeat(view, ctx) {
  const a = ctx.answers ?? {};
  const theirs = ["bend", "gaps", "wish"].map((k) => [byKey.get(k).label, said(a[k])]).filter(([, t]) => t);
  const rows = VERSUS.map(([t, u], i) => `<div class="dm-tpl-row" style="--i:${i}"><p class="is-them">${esc(t)}</p><p class="is-us">${esc(u)}</p></div>`).join("");
  const gaps = theirs.length ? `<div class="dm-tpl-gaps"><p class="ow-tag">YOUR GAPS, IN YOUR WORDS</p><ul>${theirs.map(([k, t]) => `<li><span>${esc(k)}</span><q>${esc(t)}</q></li>`).join("")}</ul></div>` : "";
  return `<section class="dm-tpl" aria-labelledby="dm-tpl-h"><p class="ow-tag">A TEMPLATE, OR BUILT AROUND YOU</p>`
    + `<h1 class="dm-h" id="dm-tpl-h">${marked("Other software hands you a template. Hubricon molds itself to your business.", "molds itself to your business")}</h1>`
    + `<div class="dm-tpl-grid"><div class="dm-tpl-row is-head"><p class="is-them">Template software</p><p class="is-us">Hubricon</p></div>${rows}</div>`
    + gaps
    + `<p class="dm-tpl-free"><mark class="dm-mark">Creative freedom.</mark> ${theirs.length ? "Those gaps are yours to have built, your way." : "Whatever your current systems leave out, you choose what gets built."}</p></section>`;
}

// ── 3. What Hubris builds: one thing per screen, built for them, and the thing itself beside it ──

const LABEL = { slipping: "SLIPPING", lapsed: "GONE QUIET", stale_price: "ON OLD PRICES", slow_payer: "PAYS LATE" };
// the owner app's Yes and No (lib/owner_page.js), drawn, with what a yes does beside them; nothing to click here
const yesNo = (line = "Your yes sends it from your email.") => `<div class="dm-yes"><div class="ow-row" aria-hidden="true"><span class="ow-yes">Yes</span><span class="ow-save">Not now</span></div>${line ? `<p class="dm-yes-k">${esc(line)}</p>` : ""}</div>`;
const WAITING_YES = "Waiting for your yes";
const fromOf = (f) => (f?.own ? "IN THE FILE YOU SENT" : "IN THE SAMPLE FILE · AN\u00a0INVENTED\u00a0EXAMPLE");

/**
 * A note Hubris wrote, as the account will read it: what it is and to whom, waiting for the owner's yes (the app's own
 * word, lib/owner_verdict.js); its story in one line with the money first, drawn where its sentence gives the days; the
 * words, signed with their name; and the app's Yes and No, said as what a yes does.
 */
function noteCard(x, c, { src = "", solo = false, yesLine } = {}) {
  const words = messageFor(x, { business: whoOf(c), owner: c.who?.first });
  if (!words) return "";
  // with its story drawn or said in one line, the sentence it is read from is not said twice
  const story = STORY[x.kind]?.(x) || `<p class="dm-note-why">${money(x.detail ?? "")}</p>`;
  const quote = `<blockquote class="dm-note-w">${money(words)}</blockquote>`;
  // on its own, the note is drawn as the email the account opens: who it's from, to, its subject (lib/outreach.js's)
  const from = [c.who?.first, whoOf(c)].filter(Boolean).join(", ");
  const mail = solo ? `<div class="dm-mail"><dl class="dm-mail-h"><div><dt>From</dt><dd>${esc(from)}</dd></div><div><dt>To</dt><dd>${esc(x.who)}</dd></div>`
    + `<div><dt>Subject</dt><dd>${esc(subjectFor(x, whoOf(c)))}</dd></div></dl>${quote}</div>` : quote;
  return `<article class="dm-note${solo ? " dm-acct" : ""}"><div class="dm-note-top"><p class="ow-tag">${esc(String(x.who).toUpperCase())} · ${esc(LABEL[x.kind] ?? "")}</p><p class="dm-rec-st">${WAITING_YES}</p></div>`
    + story + mail + yesNo(yesLine)
    + (src ? `<p class="dm-note-src">${esc(src)}</p>` : "") + `</article>`;
}
/**
 * A late payer, drawn from its find's own sentence ("pays in 57 days on 30-day terms. That ties up about $3,356"): the
 * invoice, the day it was due, and the days past it in the blue (the leak). Nothing when the sentence doesn't say both.
 */
function latePay(x) {
  const s = x.detail ?? "";
  const m = /pays in (about )?(\d+) days on (\d+)-day terms/.exec(s);
  const paid = Number(m?.[2]), terms = Number(m?.[3]);
  if (!(paid > terms && terms > 0)) return "";
  const tied = /about (\$[\d,]+)\.?$/.exec(s)?.[1];
  const W = 560, H = 40, y = 20, pad = 10;
  const at = (d) => Math.round((pad + (d / paid) * (W - 2 * pad)) * 10) / 10;
  const about = m[1] ? "About " : "";
  const pct = (d) => Math.round((at(d) / W) * 1000) / 10;
  return `<figure class="dm-rh"><p class="dm-rh-big">${lateLine(x)}</p><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${x.who}: due in ${terms} days, paid in ${paid}`)}">`
    + `<line x1="${at(0)}" y1="${y}" x2="${at(terms)}" y2="${y}" stroke="currentColor" stroke-width="1.5" opacity="0.35"/>`
    + `<g class="money"><line x1="${at(terms)}" y1="${y}" x2="${at(paid)}" y2="${y}" stroke="currentColor" stroke-width="3"/></g>`
    + `<circle cx="${at(0)}" cy="${y}" r="6" fill="currentColor"/><circle cx="${at(paid)}" cy="${y}" r="6" fill="currentColor"/>`
    + `<line x1="${at(terms)}" y1="6" x2="${at(terms)}" y2="34" stroke="currentColor" stroke-width="1.5"/></svg>`
    // each point named where it sits on the line: where the invoice went out, when it was due, when it usually comes in
    + `<figcaption class="dm-rh-at"><span style="left:${pct(0)}%">Invoiced</span><span style="left:${pct(terms)}%">Due, day ${terms}</span>`
    + `<span style="left:${pct(paid)}%">Paid, ${about ? "about " : ""}day ${paid}</span></figcaption></figure>`;
}
/** A late payer's story in one line, the money first: its days past terms in the blue, and what that ties up. */
function lateLine(x) {
  const s = x.detail ?? "";
  const m = /pays in (about )?(\d+) days on (\d+)-day terms/.exec(s);
  const tied = /about (\$[\d,]+)\.?$/.exec(s)?.[1];
  if (!m) return money(s);
  return `It usually pays <span class="money">${m[1] ? "about " : ""}${Number(m[2]) - Number(m[3])} days late</span>${tied ? `: about ${money(tied)} tied up` : ""}.`;
}
const ONE_LINE = { slow_payer: lateLine };
/**
 * A second note on the screen, folded to one row: whose it is, its story in one line, and "Show the note", which opens
 * the whole card in place. One story leads the screen; the other is a tap away.
 */
const foldCard = (x, c) => `<details class="dm-fold"><summary><span class="ow-tag">${esc(String(x.who).toUpperCase())} · ${esc(LABEL[x.kind] ?? "")}</span>`
  + `<span class="dm-fold-w">${(ONE_LINE[x.kind] ?? ((y) => money(y.detail ?? "")))(x)}</span><span class="dm-fold-go">Show the note Hubris wrote</span></summary>${noteCard(x, c)}</details>`;
/**
 * An account left on last year's prices, said money first, from its find's own sentence ("... still pays last year's
 * prices while your other accounts pay more: about $235 a month"), in one large line: the gap, in the blue (the leak).
 */
function stalePrice(x) {
  const amt = /about (\$[\d,]+) a month/.exec(x.detail ?? "")?.[1];
  if (!amt) return "";
  return `<figure class="dm-rh"><p class="dm-rh-big">${esc(x.who)} is still on last year&#39;s prices: about ${money(amt)} a month left on the table.</p></figure>`;
}
const STORY = { slipping: rhythm, lapsed: rhythm, slow_payer: latePay, stale_price: stalePrice };
/** What "anyway" is, where the measure has one (lib/agent.js measure): a win-back counts above the account's own history. */
const COMEBACK = () => "\u201cOn its own\u201d: how often a quiet account came back without a note, read from your own invoices.";
const ANYWAY = { slipping: COMEBACK, lapsed: COMEBACK };
const UNIT = {
  Attributable: (c) => `more in orders from ${esc(c.account)} than they would have ordered anyway`,
  "Price realised": (c) => `more on ${esc(c.account)}&#39;s invoices`,
  Isolated: () => "on the one line it names",
  Direct: () => "on your statement or invoices",
};
/**
 * An account's usual rhythm and the silence since, drawn from its find's own sentence ("orders every 9 days ... Its last
 * order came 18 days ago"): its last orders at its usual gap, the one that was due and didn't come, and the days since,
 * in the blue (the leak). Nothing when the sentence doesn't say both.
 */
function rhythm(x) {
  const s = x.detail ?? "";
  const every = Number(/every (\d+) days/.exec(s)?.[1]), quiet = Number(/(\d+) days ago/.exec(s)?.[1]);
  if (!(every > 0 && quiet > every)) return "";
  const each = /about (\$[\d,]+)/.exec(s)?.[1];
  const W = 560, H = 40, y = 20, pad = 10, n = 5, from = -(quiet + n * every);
  const at = (d) => Math.round((pad + ((d - from) / -from) * (W - 2 * pad)) * 10) / 10;
  const orders = Array.from({ length: n + 1 }, (_, i) => -quiet - (n - i) * every);
  return `<figure class="dm-rh"><p class="dm-rh-big"><span class="money">${quiet} days quiet.</span> It usually orders ${each ? `about ${money(each)} ` : ""}every ${every} days.</p><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${x.who}: an order every ${every} days, then ${quiet} days without one`)}">`
    + `<line x1="${at(orders[0])}" y1="${y}" x2="${at(-quiet)}" y2="${y}" stroke="currentColor" stroke-width="1" opacity="0.35"/>`
    + `<g class="money"><line x1="${at(-quiet)}" y1="${y}" x2="${at(0)}" y2="${y}" stroke="currentColor" stroke-width="3"/></g>`
    + orders.map((d) => `<circle cx="${at(d)}" cy="${y}" r="6" fill="currentColor"/>`).join("")
    + `<circle class="dm-rh-due" cx="${at(-quiet + every)}" cy="${y}" r="7" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"/>`
    + `<line x1="${at(0)}" y1="6" x2="${at(0)}" y2="34" stroke="currentColor" stroke-width="1.5"/></svg>`
    + `<figcaption><span>● An order</span><span>○ The one that didn't come</span><span class="money">━ Days quiet</span></figcaption></figure>`;
}
/**
 * What the invented example made, in round figures: the middle of its range, so it lands and counts in full. What it
 * counts is the rule's own arithmetic (lib/calls.js): nothing under the low end, else what it made, never above the high.
 */
function exampleMade(lo, hi) {
  const m = Math.max(100, Math.round((lo + hi) / 2 / 100) * 100);
  return m >= lo && m <= hi ? m : 0;
}
const BY_LINE = "Written by Hubris, in your name. It goes out from your own email address, inside the rules you set.";
const notesOf = (finds, c, { by = true } = {}) => `<div class="dm-notes"><p class="ow-tag">${fromOf(c.figures)}</p>`
  + (by ? `<p class="dm-small">${BY_LINE}</p>` : "") + `${finds.map((x) => noteCard(x, c)).join("")}</div>`;

// what each slide's pins point at, said for the prospect: [the place in the screen's HTML, the side the pin sits on]
const daysOf = (x) => ({ every: /every (\d+) days/.exec(x?.detail ?? "")?.[1], quiet: /(\d+) days ago/.exec(x?.detail ?? "")?.[1] });
const GUIDE = {
  // the owner app's parts, when a screen falls back to it (the ordering page has no order to show)
  app: () => [
    { t: "What needs you today.", w: "One line, first thing: who's late, and what's waiting for you.", at: ['<p class="ow-line" data-live>', "l"] },
    { t: "What it should earn.", w: "Written down before it goes out, so it can be checked later.", at: ['<p class="ow-move-exp">', "l"] },
    { t: "A note, written in your name.", w: "Hubris drafted it from your invoices. It waits for you.", at: ['<div class="ow-move-note">', "l"] },
    { t: "Your yes.", w: "This one waits for you: tap Yes and it goes, tap Not now and it doesn't.", at: ['<div class="ow-row">', "l"] },
  ],
  foundation: (v) => {
    const acct = v.demo?.order?.account ?? "Your customer";
    return [
      { t: "Their own page.", w: `${acct} opens a page with your name on it. Its last order is already filled in.`, at: ['<div class="dm-phone-body">', "ph1"] },
      { t: "Something they'd also buy.", w: "It offers what places like theirs order and they don't.", at: ['<div class="dm-phone-body">', "ph2"] },
      { t: "One tap.", w: "They tap Repeat last order. No call, no text, nothing to type.", at: ['<div class="dm-phone-body">', "ph3"] },
      { t: "Ready to pick.", w: "It lands in your orders typed and priced. Nobody on your side types it in.", at: ['<div class="dm-arrive">', "l"] },
    ];
  },
  attack: (v, c) => {
    const x = findsOf(c.figures, KINDS_OF.attack, 1)[0], d = daysOf(x);
    return [
      { t: "Caught while it's slipping.", w: x && d.every && d.quiet ? `${x.who} usually orders every ${d.every} days. It's been ${d.quiet}.` : "Hubris sees an account go quiet, from your own invoices.", at: ['<figure class="dm-rh">', "l"] },
      { t: "The note, already written.", w: "In your name, to go from your own email.", at: ['<div class="dm-mail">', "l"] },
      { t: "This one waits for your yes.", w: "Tap Yes and it goes from your email. Tap Not now and it doesn't.", at: ['<div class="dm-yes">', "l"] },
    ];
  },
  defense: (v, c) => {
    const sp = findsOf(c.figures, ["stale_price"], 1)[0], sl = findsOf(c.figures, ["slow_payer"], 1)[0];
    const gap = /about (\$[\d,]+) a month/.exec(sp?.detail ?? "")?.[1];
    const m = /pays in (about )?(\d+) days on (\d+)-day terms/.exec(sl?.detail ?? "");
    return [
      { t: "Money left on the table.", w: sp && gap ? `${sp.who} still pays last year's prices: about ${gap} a month.` : "Accounts still on last year's prices, from your own invoices.", at: ['<figure class="dm-rh">', "l"] },
      { t: "This year's prices, said politely.", w: "The note is written. It goes when you say yes.", at: ['<div class="dm-mail">', "l"] },
      { t: "Late invoices, chased too.", w: sl && m && Number(m[2]) > Number(m[3]) ? `${sl.who} usually pays ${m[1] ? "about " : ""}${Number(m[2]) - Number(m[3])} days late. Its note is one tap away.` : "The slow payers get a polite note too.", at: ['<details class="dm-fold">', "l"] },
    ];
  },
  proof: () => [
    { t: "Written down first.", w: "Before a note goes out, Hubris writes down what it should earn.", at: ['<dl class="dm-rec-dl"><div>', "l"] },
    { t: `Counted ${CHECKED_DAYS} days later.`, w: "On your own invoices and bills, against what would have happened with no move.", at: [`<div>|<dt>2 · Counted`, "l"] },
    { t: `Held against your ${usd(FEE_CENTS)}.`, w: "So you see whether that month brought you your fee in sales or savings.", at: [`<div>|<dt>3 · Against`, "l"] },
  ],
  ai: () => [
    { t: "Ask in your own words.", w: "Say what you want watched, the way you'd tell a person.", at: ['<p class="dm-chat-you">', "r"] },
    { t: "Built on your invoices.", w: "Hubris tries it right away and shows who it catches today.", at: ['<div class="dm-chat-ai">', "l"] },
    { t: "On your Today from then on.", w: "It shows up on its day. Change it or drop it any time.", at: ['<p class="dm-chat-tool">|Saved in Hubricon', "l"] },
    { t: "Whatever your business needs.", w: "Spending that drops, slow payers, one product: it's up to you.", at: ['<div class="dm-own-more">', "l"] },
  ],
};

const VISUAL = {
  foundation(v, c) {
    const order = orderOnDay(v.demo?.order, c.now);
    if (!order) return treeBeat(v, c);
    // three lines of the last order, so the order, its total and the suggestion all fit the phone's window
    const last = order.last;
    // and the owner's side of the same tap, the point of the screen: the whole order as it lands, every line typed, the
    // total priced, and that every order on the page lands so
    const lands = last?.lines?.length ? `<div class="dm-arrive"><p class="dm-arrive-k">${esc(order.account)} taps Repeat. In your orders:</p>`
      + `<p class="dm-arrive-h">Typed and priced. Ready to pick.</p>`
      + `<ul class="dm-arrive-l">${last.lines.map((l) => `<li><span>${esc(String(l.qty))}</span><span>${esc(l.name)}</span></li>`).join("")}</ul>`
      + `<p class="dm-arrive-t"><span>${esc(order.account)}</span><span class="ow-money">${orderMoney(last.total)}</span></p>`
      + `<p class="dm-arrive-n">${arriveLine(v, c)}</p></div>` : "";
    // the suggestion drawn inside the order, between its arrival day and its button, as one card reads on a phone (the
    // real page keeps it under the order)
    const screen = orderScreen(order, { items: {} }, { rows: 3 });
    const sug = screen.match(/<p class="or-suggest">[\s\S]*?<\/p>/)?.[0];
    const go = '<button type="button" class="or-go" data-repeat>';
    const drawn = sug && screen.includes(go) ? screen.replace(sug, "").replace(go, sug + go) : screen;
    // whose screen it is, over it, as the order's own side says where it lands
    const whose = `<p class="ow-tag dm-phone-k">WHAT ${esc(String(order.account ?? "YOUR CUSTOMER").toUpperCase())} SEES</p>`;
    return `<figure class="dm-phone">${whose}<div class="dm-phone-body"><div class="dm-phone-screen"><div class="or">${drawn}</div></div></div>${lands}</figure>`;
  },
  attack(v, c) {
    const f = c.figures;
    const mine = findsOf(f, KINDS_OF.attack, 2);
    if (f?.own && mine.length) return notesOf(mine, c);
    // the sample: the slipping account, its usual rhythm and the silence since, and the note Hubris wrote to it
    return mine[0] ? noteCard(mine[0], c, { src: fromOf(f), solo: true }) : "";
  },
  defense(v, c) {
    // the account on old prices leads, its note open; the late payer is folded under it, a row that opens in place
    const [lead, ...more] = [...findsOf(c.figures, ["stale_price"], 1), ...findsOf(c.figures, ["slow_payer"], 1)];
    return lead ? `<div class="dm-notes is-lead">${noteCard(lead, c, { solo: true, src: fromOf(c.figures) })}${more.map((x) => foldCard(x, c)).join("")}</div>` : "";
  },
  proof(v) {
    // one entry of the Record as the owner reads it: the first move waiting for their yes (the one the first screen
    // shows), sealed before it goes out with its range; then how it is graded, by the low end of that range (lib/calls.js:
    // landed when what it measured reaches the range's low end); its seal beside it, the blue thread drawn on as what
    // landing looks like, and said so
    const certs = v.verdict?.certs ?? [];
    // worked through: an entry with a range that is graded on its own. A reminder to a late account has no range, and a
    // come-back note is counted with its month's notes of the kind, never alone (lib/agent.js COHORT_KINDS, 2026-12-13); a
    // price is graded over 6 weeks, not the 30 days this entry names
    const alone = (x) => x.fingerprint && /\$[\d,]+/.test(x.called ?? "") && !COHORT_KINDS.includes(x.kind) && x.kind !== "stale_price";
    const cert = certs.find((x) => alone(x) && x.state === "needs_yes") ?? certs.find(alone)
      ?? certs.find((x) => x.fingerprint && x.state === "needs_yes") ?? certs.find((x) => x.fingerprint) ?? null;
    if (!cert) return "";
    const [low, high] = (cert.called ?? "").match(/\$[\d,]+/g) ?? [];
    // one entry, as a row of the Record reads: its state, the words, what Hubris expects; then how it is checked, in
    // two plain lines (it counts once the low end of its range shows up); its seal as a line of text, never a picture
    // the entry still waits (the sample's calls all do: nothing is said to have landed); its path worked once, in round
    // figures: written down before it goes out, read on the invoices 30 days after, and what of it counts toward the
    // first month, by the Record's own rule
    const num = (s) => Number(String(s ?? "").replace(/[$,]/g, ""));
    const made = low && high ? exampleMade(num(low), num(high)) : 0;
    const $made = `$${made.toLocaleString("en-US")}`;
    const fee = esc(usd(FEE_CENTS));
    // a supplier's rise is counted on the supplier's bills (lib/agent.js measure, price_creep)
    const unit = cert.kind === "price_creep" ? "less on your supplier&#39;s bills than the raised price" : (UNIT[cert.grade] ?? UNIT.Direct)(cert);
    // its path on one scale, from $0: the forecast locked before it's sent (a band, in the blue wash), the owner's $1,000
    // (an ink tick), and what the invoices show on day 30 after a yes (the blue, filled to it, inside the band); then what
    // of it counts toward the $1,000 (lib/calls.js: inside the range, all of it), and how "anyway" is counted
    // one flat track from $0 to the estimate's top: the estimate a band in the blue wash, the owner's $1,000 an ink tick,
    // and day 30 a blue line inside the band
    const lo = num(low), hi = num(high), feeUsd = FEE_CENTS / 100, top = Math.max(hi, feeUsd);
    const pc = (n) => Math.round((n / top) * 1000) / 10;
    const bar = `<div class="dm-scale-bar" role="img" aria-label="${esc(`Day ${CHECKED_DAYS}: ${$made}, inside the estimate of ${low} to ${high}, ${made >= feeUsd ? "past" : "short of"} the ${usd(FEE_CENTS)}`)}">`
      + `<i class="dm-scale-band" style="left:${pc(lo)}%;right:${Math.round((100 - pc(hi)) * 10) / 10}%"></i>`
      + `<i class="dm-scale-fee" style="left:${pc(feeUsd)}%"></i><span class="dm-scale-feek" style="left:${pc(feeUsd)}%">${fee}</span>`
      + `<i class="dm-scale-at" style="left:${pc(made)}%"></i>`
      + `<span class="dm-scale-end is-0">$0</span><span class="dm-scale-end is-hi">${esc(usd(top * 100))}</span></div>`
      + `<ul class="dm-scale-key"><li><i class="is-at" aria-hidden="true"></i><span>${money($made)}: counted on day ${CHECKED_DAYS}</span></li><li><i class="is-band" aria-hidden="true"></i>${esc(low)} to ${esc(high)}: the estimate, written first</li><li><i class="is-fee" aria-hidden="true"></i>${fee}: your first month</li></ul>`;
    // said once, plainly: the extra in orders, over what the account would have placed with no note
    const orders = cert.grade === "Attributable" && cert.account;
    const est = `${money(low)} to ${money(high)}${orders ? " more in orders" : ""}`;
    const got = orders ? `${money($made)} more than ${esc(cert.account)} would have ordered on its own` : `${money($made)} ${unit}`;
    const steps = cert.called && made
      ? `<p class="dm-rec-if">${esc(cert.words)} If you say yes:</p>`
        // the forecast and the result, each on its own labelled row, so neither is read as the other
        + `<dl class="dm-rec-dl"><div><dt>1 · Estimate, written before it goes out</dt><dd>${est}</dd></div>`
        + `<div><dt>2 · Counted on day ${CHECKED_DAYS}</dt><dd>${got}</dd>${ANYWAY[cert.kind] ? `<p class="dm-rec-seal">${ANYWAY[cert.kind](cert)}</p>` : ""}</div>`
        + `<div><dt>3 · Against your ${fee}</dt><dd>${made >= feeUsd ? `Covered: this one entry, ${money($made)}, is more than your ${fee}.` : `This one entry, ${money($made)}, toward your ${fee}: a month adds up all its moves.`}</dd>`
        + `<div class="dm-rec-fig">${bar}</div></div></dl>`
      : low ? `<p class="dm-rec-w">${esc(cert.words)}</p><p class="dm-rec-l">It counts once your invoices show ${esc(low)} or more of it.</p>` : `<p class="dm-rec-w">${esc(cert.words)}</p>`;
    return `<figure class="dm-record"><div class="dm-rec-card"><div class="dm-rec-top"><p class="ow-tag">YOUR RECORD · ONE ENTRY</p>`
      + (cert.verdict && !steps.startsWith('<p class="dm-rec-if">') ? `<p class="dm-rec-st">${esc(cert.verdict)}</p>` : "") + `</div>` + steps
      + `<p class="dm-rec-k dm-rec-src">AN INVENTED EXAMPLE</p></div></figure>`;
  },
  ai(v) {
    // the owner's own (docs/build/OWN.md, task 18b): one ask in the owner's words, tried on the sample's files and saved,
    // as an assistant with Hubricon connected does it through try_list and keep_list; then two more anyone could ask. Every row and
    // count is lib/own.js's, worked out on the sample when its screens were made (scripts/demo-view.mjs ownAsks)
    const [first, ...more] = v.demo?.own ?? [];
    if (!first) return "";
    // each row as the assistant says it back, short: who, and the days since (its sentence, in full, is on Today)
    const rows = first.rows.map((r) => `<li><b>${esc(r.who)}</b>, none in <span class="money">${r.value} days</span></li>`).join("");
    const many = first.total === 1 ? "one" : first.total <= 10 ? ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][first.total] : String(first.total);
    const chat = `<div class="dm-win"><p class="dm-win-bar" aria-hidden="true"><i></i><i></i><i></i><span>Your assistant, with Hubricon connected</span></p>`
      + `<div class="dm-chat"><p class="dm-chat-you">${esc(first.asked)}</p>`
      + `<p class="dm-chat-tool">Tried it on your invoices in Hubricon</p>`
      + `<div class="dm-chat-ai"><p class="dm-own-said">${esc(first.said)}</p><p>Today that's ${many}:</p><ul>${rows}</ul><p>Want me to save it?</p></div>`
      + `<p class="dm-chat-you">Yes, save it.</p>`
      + `<p class="dm-chat-tool">Saved in Hubricon</p>`
      + `<div class="dm-chat-ai"><p>Done. It's on your Today every ${esc(first.every)}.</p></div></div></div>`;
    const also = more.length ? `<div class="dm-own-more"><p class="ow-tag">OR WHATEVER YOUR BUSINESS NEEDS</p><ul>`
      + more.map((m) => `<li><q>${esc(m.asked)}</q><span>${m.total ? `${m.total} today` : "None today"}</span></li>`).join("") + `</ul></div>` : "";
    return `<section class="dm-llm dm-own" aria-label="In Claude or ChatGPT"><p class="ow-tag">IF YOU USE CLAUDE OR CHATGPT</p>` + chat + also
      + `<p class="dm-src">On the sample file · An invented example</p></section>`;
  },
};

function offerBeat(view, ctx, shows) {
  const at = BUILT.findIndex((r) => r.key === shows);
  const hd = HEAD[shows](view, ctx);
  // the terms, in ink, on a note stuck beside the slide, on the Record's screen with its lead line, and the last piece's
  const terms = hd.band ? `<p class="dm-terms${hd.bandK ? " dm-lead" : ""}">${hd.bandK ? `<span class="dm-band-k">${esc(hd.bandK)}</span>` : ""}${esc(hd.band)}</p>` : "";
  // the thing itself, its parts pinned; beside it, the piece's number and name, what they said, the point, and the pins said
  const { html, guide } = pinned(VISUAL[shows](view, ctx), GUIDE[shows](view, ctx));
  return `<div class="dm-offer" data-at="${at}"><div class="dm-stack-col">`
    + `<p class="dm-kick"><span class="dm-kick-n">${at + 1}${CIRCLE}</span><span class="dm-kick-t">${esc(BUILT[at].title)}</span><span class="dm-kick-of">${at + 1} of ${BUILT.length} things Hubris builds around you</span></p>`
    + `<div class="dm-side">${hd.was ? `<p class="dm-was">${hd.was}</p>` : ""}<h2 class="dm-side-t">${marked(hd.h, hd.mark)}</h2>${hd.sub ? `<p class="dm-sub">${esc(hd.sub)}</p>` : ""}${hd.src ? `<p class="dm-src">${esc(hd.src)}</p>` : ""}</div>`
    + guideList(guide, { arrow: true }) + `</div>`
    + `<div class="dm-visual" data-visual="${shows}">${html}</div>`
    // Next names where it goes, the last one too (five of five, then the morning); Back beside it, quiet
    + `<div class="dm-go"><button type="button" class="dm-next" data-step-by="1">Next: ${esc(BUILT[at + 1]?.title ?? "Your morning, all five")} <span aria-hidden="true">→</span></button>`
    + `<button type="button" class="dm-back" data-step-by="-1">← Back</button></div>`
    + terms + `</div>`;
}

/** Under the order as it lands: how many a week the file has (the lead-in's count), and that each placed on the page lands so. */
function arriveLine(v, c) {
  const n = ordersAWeek(v);
  return n ? `${c.figures?.own ? "Your file" : "The sample file"} has about <b>${n.toLocaleString("en-US")} orders a week</b>. Each one placed on your page lands like this, with nothing for you to type.`
    : "Every order on your page lands like this.";
}

/** The orders a week in the file, from every account's own orders over its last 12 weeks; 0 when it can't say. */
function ordersAWeek(v) {
  const end = Date.parse(v.tree?.asOf ?? ""), from = end - 84 * DAY;
  if (!(end > 0)) return 0;
  const n = (v.tree?.accounts ?? []).reduce((s, a) => s + (a.orders ?? []).filter((o) => { const t = Date.parse(o.when); return t > from && t <= end; }).length, 0);
  return Math.round(n / 12);
}

// each screen's point, said as its headline: what a template does, struck through, and what Hubris does around them
// instead; where they said it in discovery, their own words lead
const lineOf = (key) => BUILT.find((r) => r.key === key).line;
const HEAD = {
  foundation(v, c) {
    if (!v.demo?.order) return { h: lineOf("foundation") };
    const how = said(c.answers?.how);
    const was = how ? `Today, in your words: \u201c${esc(how)}.\u201d` : "A template: one catalogue, the same for every customer.";
    return { was, h: "Built around you: every customer gets their own page, and every order reaches you typed and priced.", mark: "their own page", src: "An invented example, with your name on it" };
  },
  attack: () => ({ was: "A template: a list of contacts that waits for you to notice.",
    h: "Built around you: Hubris knows each account's rhythm from your invoices, and writes to the one slipping, in your name.", mark: "each account's rhythm" }),
  defense(v, c) {
    // what the file shows, in words: the cards carry the figures (lib/found.js sentences), so none is said twice
    const [a] = findsOf(c.figures, ["stale_price"], 1), [b] = findsOf(c.figures, ["slow_payer"], 1);
    const where = c.figures?.own ? "In the file you sent" : "In the sample file";
    const was = a && b ? esc(`${where}: one account still on last year's prices, and one paying late.`) : "A template: one price list, and one reminder for everyone.";
    return { was, h: "Built around you: each account's prices brought up to date, and every late invoice chased in your words.", mark: "in your words" };
  },
  proof: (v, c) => ({ was: esc(`${c.figures?.own ? "In the file you sent" : "In the sample file"}: one entry, worked through to day ${CHECKED_DAYS}.`),
    h: "Built around you: what every note and price brought you, counted on your own invoices.", mark: "on your own invoices", bandK: "This is how each month is counted.", band: PROMISE }),
  ai(v, c) {
    const gap = said(c.answers?.gaps);
    return { was: gap ? `By hand today: \u201c${esc(gap)}.\u201d` : "A template stops where its settings stop.",
      h: "Creative freedom: name the gap in your own words. Hubris builds it on your invoices.", mark: "Creative freedom",
      bandK: "All five, on these terms.", band: PROMISE };
  },
};

// ── 4. Their morning, once it runs: the dream, in their own names ──
/** The morning's rows, each [its tag, what happened, the button, what it is said as beside it]; those it has nothing for left out. */
function morningRows(view, ctx) {
  const v = scriptVars(ctx.answers, ctx.figures, ctx.who ?? {});
  // the sample's own last order, its account and its total, as the night's order that came in typed
  const order = orderOnDay(view?.demo?.order, ctx.now), total = order?.last?.total;
  // the win-back's own note (its subject, lib/outreach.js's) and the price gap from the find's own sentence
  const wb = findsOf(ctx.figures, KINDS_OF.attack, 1)[0], sp = findsOf(ctx.figures, ["stale_price"], 1)[0];
  const gap = /about (\$[\d,]+) a month/.exec(sp?.detail ?? "")?.[1];
  const mine = view?.demo?.own?.[0];
  const sub = (t) => (t ? `<span class="dm-day-sub">${t}</span>` : "");
  // the order's own first lines, as it landed
  const lines = (order?.last?.lines ?? []).slice(0, 3).map((l) => `<span><b>${esc(String(l.qty))}</b> ${esc(l.name)}</span>`).join("");
  return [
    ["ORDERS", order?.account && total ? `${esc(order.account)} tapped in its order overnight: <span class="ow-money">${esc(orderMoney(total))}</span>, typed and priced.${lines ? `<span class="dm-day-lines">${lines}</span>` : ""}` : esc("Orders came in overnight. Your customers tapped them in, on their phones."), "Ready to pick",
      { t: "Orders, already typed.", w: "Your customers tapped them in overnight, on their own pages." }],
    ["WIN-BACK", esc(v.account ? `${v.account} had gone quiet. Hubris sent them your note.` : "The quiet accounts heard from you before they were gone.") + sub(wb ? `Subject: “${esc(subjectFor(wb, whoOf(ctx)))}”` : ""), "Read the note",
      { t: "A quiet account, written to.", w: "The note you said yes to went out in your name." }],
    ["PRICES", v.priced ? esc(`${v.priced}’s next invoice has this year's prices.`) + sub(gap ? `About ${money(gap)} a month more, from this invoice on.` : "") : null, "See the invoice",
      { t: "This year's prices.", w: "On the next invoice, once you said yes." }],
    ["YOUR TIME", v.who && v.hours ? esc(`${cap(v.who)} ${v.many ? "get" : "gets"} ${v.hours} a day back.`) : null, "See the orders it typed",
      { t: "Hours back.", w: "Nobody types orders in by hand." }],
    // the one they asked for on the fifth screen, as Today shows it on its day (lib/owner_page.js ownCard)
    [mine ? `YOURS · ${esc(mine.every.toUpperCase())}` : "YOURS", mine?.total ? esc(`${mine.name}, the one you asked for: ${mine.total} today.`)
      + sub(esc(mine.rows.map((r) => r.who).join(", ").replace(/, ([^,]*)$/, " and $1") + (mine.total > mine.rows.length ? `, and ${mine.total - mine.rows.length} more` : "") + ".")) : null, "Open it",
      { t: "The one you built.", w: "What you asked for on the fifth slide, on its day." }],
  ].filter(([, t]) => t);
}
GUIDE.morning = (view, ctx) => morningRows(view, ctx).map((r, i) => ({ ...r[3], at: [`<li style="--i:${i}">`, "l"] }));
const morningDay = (view, ctx, items) => `<figure class="dm-today"><p class="dm-today-bar"><span class="dm-today-dots" aria-hidden="true"><i></i><i></i><i></i></span>Today · ${esc(whoOf(ctx))}</p>`
  + `<ol class="dm-day">${items.map(([k, t, go], i) => `<li style="--i:${i}"><p class="dm-day-k"><span class="ow-tag">${k}</span>${go ? `<span class="dm-day-go">${go} ›</span>` : ""}</p><p>${t}</p></li>`).join("")}</ol></figure>`;

function morningBeat(view, ctx) {
  const v = scriptVars(ctx.answers, ctx.figures, ctx.who ?? {});
  const biz = whoOf(ctx);
  const { html, guide } = pinned(morningDay(view, ctx, morningRows(view, ctx)), GUIDE.morning(view, ctx));
  return `<section class="dm-morning" aria-labelledby="dm-morning-h"><div class="dm-morning-copy"><p class="ow-tag">YOUR MORNING · ${esc(biz.toUpperCase())}</p>`
    + `<h1 class="dm-h" id="dm-morning-h">${esc(v.first ? `${v.first}, here's your morning.` : "Here's your morning.")}</h1>`
    + `<p class="dm-morning-end">You check one screen with your coffee. <mark class="dm-mark">Hubris did the rest.</mark></p>`
    + guideList(guide)
    + `<p class="dm-src">${ctx.figures?.own ? "From the file you sent" : "On the sample file · An invented example"}</p></div>`
    + html + `</section>`;
}

// what they said a good account is worth a year, by the month: their number over twelve, and nothing more
const yearlyOf = (w) => (/^[\d,.]+$/.test(String(w ?? "").trim()) ? Number(String(w).replace(/,/g, "")) : 0);
const monthlyOf = (w) => (yearlyOf(w) >= 12 ? usd(yearlyOf(w) * 100 / 12) : "");
// ── 5. The price: all of it, for one figure ──
function priceBeat(view, ctx) {
  const list = BUILT.map((r) => `<li><span class="dm-n">${r.n}</span><span class="dm-price-i"><b>${esc(r.title)}</b><span>${esc(r.line)}</span></span></li>`).join("");
  // what they said a good account is worth, and what they pay and spend now, in their own words beside the price:
  // their own figures, nothing added up
  const month = monthlyOf(ctx.answers?.worth);
  // the headline sets their own figure against the price only when theirs is the larger
  const less = yearlyOf(ctx.answers?.worth) / 12 > FEE_CENTS / 100;
  return `<section class="dm-price" aria-labelledby="dm-price-h"><h1 class="dm-h dm-price-h" id="dm-price-h">${less ? marked("All five, for less than one good account pays you.", "less than one good account") : "Everything Hubris builds, for one price."}</h1>`
    + `<div class="dm-price-col"><p class="ow-tag">EVERYTHING HUBRIS BUILDS FOR YOU</p><ul class="dm-price-list">${list}</ul></div>`
    + `<div class="dm-price-col is-fee"><p class="ow-tag">YOUR PRICE</p><p class="dm-price-v"><span class="dm-circled">${money(usd(FEE_CENTS))}${CIRCLE}</span></p><p class="dm-price-u">a month, for all five</p>`
    + `<p class="dm-price-back">${money(PROMISE)} Cancel online.</p>`
    + (month ? `<div class="dm-vs"><p class="ow-tag">YOUR NUMBERS</p><p><span>You said one good account pays you</span><b>${money(month)} a month</b></p>`
      + `<p><span>Hubricon costs</span><b>${money(`${usd(FEE_CENTS)} a month`)}</b></p></div>`
      // their month less the price, said only when theirs is the larger: arithmetic on their own figure, nothing more
      + (less ? `<p class="dm-vs-net">One good account covers Hubricon, with about ${money(usd(yearlyOf(ctx.answers?.worth) * 100 / 12 - FEE_CENTS))} a month over.</p>` : "") : "")
    + `</div></section>`;
}

// ── 6. When they pay (the founder, 2026-12-12: "they don't pay that month unless we do it. We keep working for them no
// matter what ... We don't give them money back ... They will never pay again. If we never made them that money"):
// the first month starts it, and each month after is paid only once it has made them the fee ──
function guaranteeBeat() {
  const fee = usd(FEE_CENTS);
  const stops = [
    ["TODAY", `${fee} starts it`, "It pays for your first month. Your card is saved."],
    ["EVERY MONTH AFTER", "We keep working for you, no matter what", `Notes, prices and orders. Each move is counted on your own invoices, ${CHECKED_DAYS} days after it goes out.`],
  ];
  const ends = [
    [`THAT MONTH BROUGHT YOU ${fee} IN SALES OR SAVINGS`, `You pay ${fee} for it`, "Charged once, the day it's proven."],
    ["IT DIDN'T", "You don't pay for it, ever", `Decided by day ${MONTH_DECIDED_DAY} at the latest. We keep working, and your card isn't charged again until a month brings you ${fee} in sales or savings.`],
  ];
  return `<section class="dm-guarantee" aria-labelledby="dm-g-h"><div class="hb-band dm-promise"><p class="ow-tag">WHEN YOU PAY</p>`
    + `<h1 class="dm-promise-t" id="dm-g-h">${money(PROMISE)}</h1>`
    + `<p class="dm-small"><mark class="dm-mark">We keep working for you no matter what.</mark> Leave any time, and take everything with you.</p></div>`
    + `<div class="dm-g-steps"><ol class="dm-time">${stops.map(([when, what, more], i) => `<li style="--i:${i}"><span class="dm-time-dot" aria-hidden="true"></span><p class="ow-tag">${esc(when)}</p><p class="dm-time-what">${money(what)}</p><p class="dm-small">${money(more)}</p></li>`).join("")}</ol>`
    + `<div class="dm-fork">${ends.map(([when, what, more], i) => `<div style="--i:${stops.length + i}"><p class="ow-tag">${money(when)}</p><p class="dm-time-what">${money(what)}</p><p class="dm-small">${money(more)}</p></div>`).join("")}</div></div></section>`;
}

// ── 8. The close: the button, with their own figure over it, and what happens once it's pressed ──
// setup's panels (lib/owner_page.js setupScreen) as setup marks them: only the invoices are needed at the close, so
// they are the one step shown, with the pages it builds; the bank, the bills and the rules wait for setup itself
const AFTER = [
  ["Your invoices, on this call.", "Drop your invoice export. It's read in seconds."],
  ["Your ordering pages.", "Hubris builds one for every customer from it."],
];
function setupBeat(v, c) {
  const worth = shownAnswer(byKey.get("worth"), c.answers?.worth);
  // the ordering page the first step builds, the sample's own order on it, as a picture (nothing on it is pressed)
  const order = orderOnDay(v?.demo?.order, c.now);
  const last = order?.last;
  const pic = order?.account && last?.lines?.length ? `<figure class="dm-after-pic" inert><figcaption class="dm-src"><span>What ${esc(order.account)} sees</span><span>On the sample file</span><span>An invented example</span></figcaption><div class="dm-after-or"><p class="dm-after-or-k">YOUR LAST ORDER</p>`
    + `<ul>${last.lines.slice(0, 3).map((l) => `<li><span>${esc(l.name)}</span><span>${esc(String(l.qty))}</span></li>`).join("")}</ul>`
    + `<p class="dm-after-or-t"><span>Total</span><span class="ow-money">${esc(orderMoney(last.total))}</span></p><span class="dm-after-or-go">Repeat last order</span></div></figure>` : "";
  return `<section class="dm-close" aria-labelledby="dm-close-h"><div class="dm-close-copy"><p class="ow-tag">LET'S SET IT UP</p>`
    + `<h1 class="dm-h" id="dm-close-h">Welcome, ${esc(whoOf(c)).replace(/\.$/, "")}.</h1>`
    + `<p class="dm-pay-why">Your ordering page is ready the first time you sign in.</p>`
    + `<div class="dm-pay">${worth ? `<p class="dm-pay-worth">One good account is worth ${money(worth)} a year to you.</p>` : ""}<p class="dm-pay-k">On the link I just sent you:</p><span class="dm-pay-btn">Pay ${usd(FEE_CENTS)} and start</span>`
    + `<ul class="dm-terms"><li><b>Today:</b> ${money(usd(FEE_CENTS))}. It starts it, and pays for your first month.</li>`
    + `<li><b>Every month after:</b> ${money(usd(FEE_CENTS))}, only for a month that's brought you ${money(usd(FEE_CENTS))} in sales or savings. We keep working either way.</li>`
    + `<li><b>Cancel online,</b> any time.</li></ul></div></div>`
    + `<div class="dm-after"><p class="ow-tag">WHAT HAPPENS AFTER YOU PRESS</p><p class="dm-after-h">Only your invoices are needed. We do it together, <mark class="dm-mark">on this call</mark>.</p>`
    + `<ol class="dm-close-steps">${AFTER.map(([t, what], i) => `<li><span class="dm-n">${i + 1}</span><div><p><b>${t}</b> ${what}</p>${i === 1 ? pic : ""}</div></li>`).join("")}</ol>`
    + `<p class="dm-after-end">Once your invoices are in, Hubris starts work, inside your rules.</p></div></section>`;
}

const BEAT = {
  open: coverBeat, listen: listenBeat, fde: fdeBeat, template: templateBeat,
  foundation: (v, c) => offerBeat(v, c, "foundation"), attack: (v, c) => offerBeat(v, c, "attack"), defense: (v, c) => offerBeat(v, c, "defense"),
  proof: (v, c) => offerBeat(v, c, "proof"), ai: (v, c) => offerBeat(v, c, "ai"),
  morning: morningBeat, price: priceBeat, guarantee: guaranteeBeat, setup: setupBeat,
};

/** What the prospect sees at a screen; the ones that show the sample under the SAMPLE DATA tag. */
export function demoStage(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const v = ctx.view;
  const step = STEPS[b.step];
  return `<div class="is-viewing is-demo dm-stage" data-shows="${b.shows}" data-step="${step.key}" data-pos="${pos}">${deckTop(pos, ctx)}${SAMPLED.has(b.shows) ? sampleTag(v) : ""}${BEAT[b.shows](v, ctx)}</div>`;
}

/** What the pins on a screen point at, in order, for the presenter to say: [] on a screen with none. */
export function guideOf(pos, ctx) {
  const shows = (BEATS[pos] ?? BEATS[0]).shows, v = ctx.view;
  if (!GUIDE[shows] || shows === "app") return [];
  const raw = shows === "morning" ? morningDay(v, ctx, morningRows(v, ctx)) : VISUAL[shows](v, ctx);
  return pinned(raw, GUIDE[shows](v, ctx)).guide;
}

// ── Beside the slides: hindsight on the sample's file (the hindsight test, 2026-12-13, docs/build/FDE.md). The file as it
// stood 90 days before its last day, the rules run on it, and what the file shows after: who stopped, who came back.
// Worked out once on the sample (scripts/demo-view.mjs, lib/hindsight.js demoHindsight); counts, days and dates only,
// never a dollar. A booked prospect's own file reaches the demo as totals and finds, never rows, so this is always the
// sample's, and says so. ──
export const HINDSIGHT_TAG = "HINDSIGHT ON THE SAMPLE FILE · AN INVENTED EXAMPLE";
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const shortSaid = (iso) => daySaid(iso).replace(/, \d{4}$/, "");
function hindsightBeat(view) {
  const x = view.demo?.hindsight;
  if (!x) return "";
  const days = x.days_after;
  const rows = x.accounts.map((a) => {
    const kind = a.named === "lapsed" ? "lapsed" : `slipping, ${a.named_as.replace(/^slipping: /, "")},`;
    const then = `Named ${kind} on ${shortSaid(x.as_of)}: ${a.quiet_days} days quiet, on a usual ${a.usual_gap_days}.`;
    const after = a.stopped ? `<span class="money">No order by ${esc(shortSaid(x.through))}.</span>`
      : esc(`Ordered again ${a.days_to_next} day${a.days_to_next === 1 ? "" : "s"} later: ${a.orders_after} order${a.orders_after === 1 ? "" : "s"} by ${shortSaid(x.through)}.`);
    return `<li class="${a.stopped ? "is-stopped" : "is-back"}"><p class="dm-hs-who">${esc(a.account)}</p><p class="dm-hs-then">${esc(then)}</p><p class="dm-hs-after">${after}</p></li>`;
  }).join("");
  const more = x.more ? `<p class="dm-small">And ${x.more} more the rules named that day.</p>` : "";
  return `<section class="dm-hs" aria-labelledby="dm-hs-h"><div class="dm-hs-copy"><p class="ow-tag">${HINDSIGHT_TAG}</p>`
    + `<h1 class="dm-h" id="dm-hs-h">${marked(`Cut the file back ${days <= 10 ? NUMBER_WORDS[days] : days} days. The rules name who is slipping. Then the file shows what happened.`, "what happened")}</h1>`
    + `<p class="dm-hs-sum">${esc(x.summary)}</p>`
    + `<p class="dm-small">${esc(HINDSIGHT_SAYS)}</p><p class="dm-src">On the sample file · An invented example</p></div>`
    + (rows ? `<ol class="dm-hs-list">${rows}</ol>${more}` : "") + `</section>`;
}

/** The hindsight screen on the shared window, in the deck of the slide it was opened from, under the SAMPLE DATA tag. */
export function hindsightStage(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  return `<div class="is-viewing is-demo dm-stage" data-shows="hindsight" data-step="${STEPS[b.step].key}" data-pos="${pos}">${deckTop(pos, ctx)}${sampleTag(ctx.view)}${hindsightBeat(ctx.view)}</div>`;
}

const field = (d, v) => {
  const val = v == null ? "" : String(v);
  const kind = d.kind === "text" ? `type="text" maxlength="300"` : `type="text" inputmode="decimal" maxlength="12"`;
  return `<label class="dm-field"><span>${esc(d.label)}</span><input ${kind} name="${d.key}" value="${esc(val)}" data-answer title="${esc(d.q)}"></label>`;
};
const whoField = (p, v) => `<label class="dm-field"><span>${esc(p.label)}</span><input type="text" maxlength="${p.max}" name="${p.key}" value="${esc(v ?? "")}" data-who></label>`;

/**
 * The pay link for the Meet chat (api/pay.js), built from who the demo is for: one tap opens Stripe's card page, and
 * the customer it makes in Stripe carries their business, name and city. On every screen, first on the close's.
 */
function payBlock(pos, ctx) {
  const link = payLink(ctx.who ?? {}, ctx.payBase);
  const close = STEPS[(BEATS[pos] ?? BEATS[0]).step]?.key === "close";
  return `<div class="dm-form dm-paylink${close ? " is-now" : ""}" data-paylink><p class="ow-tag">PAY LINK · FOR THE MEET CHAT</p>`
    + `<p class="dm-small dm-paylink-url" data-paylink-url>${esc(link)}</p>`
    + `<button type="button" data-copy-pay>Copy the pay link</button>`
    + `<p class="dm-small" role="status" aria-live="polite" data-pay-copied></p>`
    + (ctx.who?.business ? "" : `<p class="dm-small">Type their business above first, so Stripe shows it on the customer.</p>`)
    + `</div>`;
}

/** Hagen's window: the steps, the clock, the next line, who it is for, the discovery fields, and the figures' source. */
export function presenterStrip(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const steps = STEPS.map((s, i) => `<li class="dm-step${i === b.step ? " is-here" : ""}${i < b.step ? " is-done" : ""}"${i === b.step ? ' aria-current="step"' : ""}>`
    + `<span class="mono-n">${i + 1}</span>${esc(s.title)}${s.beats.length > 1 && i === b.step ? ` <span class="dm-beat">${b.beat + 1} of ${s.beats.length}</span>` : ""}</li>`).join("");
  const f = ctx.figures;
  const point = guideOf(pos, ctx);
  const source = f ? (f.own ? "Their own file: the accounts on screen are theirs."
    : `No file from them: the accounts on screen are the sample's, an invented ${f.is ?? "distributor"}.`) : "No file yet.";
  return `<aside class="dm-strip" aria-label="Presenter">`
    + `<p class="ow-tag">DEMO · ${esc(whoOf(ctx))}${ctx.view.sample?.city ? ` · ${esc(ctx.view.sample.city)}` : ""}</p>`
    + `<ol class="dm-steps">${steps}</ol>`
    + `<p class="dm-left" data-left>${esc(ctx.left ?? "")}</p>`
    + `<p class="ow-tag">SAY</p><p class="dm-say" data-say>${esc(sayFor(pos, ctx.answers, f, ctx.who ?? {}))}</p>`
    // the screen's pins, in order: what to point at, and the line for each
    + (point.length ? `<p class="ow-tag">POINT TO</p><ol class="dm-point">${point.map((g, i) => `<li><span class="mono-n">${i + 1}</span><span><b>${esc(g.t)}</b> ${esc(g.w)}</span></li>`).join("")}</ol>` : "")
    + `<div class="dm-nav"><button type="button" data-step-by="-1"${pos === 0 ? " disabled" : ""}>← Back</button><button type="button" data-step-by="1"${pos === BEATS.length - 1 ? " disabled" : ""}>Next →</button></div>`
    + (ctx.askWho ? `<form class="dm-form" data-prospect autocomplete="off"><p class="ow-tag">WHO IT'S FOR</p>${PROSPECT.map((p) => whoField(p, ctx.who?.[p.key])).join("")}</form>` : "")
    + payBlock(pos, ctx)
    + (ctx.view.demo?.hindsight ? `<div class="dm-form dm-aside"><p class="ow-tag">IF THEY ASK HOW HUBRIS KNOWS</p>`
      + (ctx.aside === "hindsight" ? `<button type="button" data-aside="">Back to the slide</button>` : `<button type="button" data-aside="hindsight">Show hindsight on the sample file</button>`)
      + `<p class="dm-small">The sample file cut back 90 days, and what happened after. On the shared window until the next arrow key.</p></div>` : "")
    + `<form class="dm-form" data-discovery autocomplete="off"><p class="ow-tag">DISCOVERY</p>${DISCOVERY.map((d) => field(d, ctx.answers?.[d.key])).join("")}`
    + (ctx.canSave ? `<button type="button" data-save-answers>Save the answers</button><p class="dm-small" role="status" aria-live="polite" data-saved>${esc(ctx.saved ?? "")}</p>` : "")
    + `<button type="button" data-clear>Start over</button></form>`
    + `<p class="dm-small">${esc(source)}</p><p class="dm-small dm-keys">→ next · ← back · F full screen, in the demo window</p></aside>`;
}

/** The minutes left in a step, as the strip says them. */
export function leftSay(pos, startedAt, now = Date.now()) {
  const s = STEPS[(BEATS[pos] ?? BEATS[0]).step];
  if (s.minutes == null) return "One line.";
  const ms = s.minutes * 60000 - (now - (startedAt ?? now));
  return ms > 0 ? `${Math.ceil(ms / 60000)} min left` : `${Math.ceil(-ms / 60000) || 1} min over`;
}
