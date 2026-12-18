/**
 * The demo's two windows (docs/history/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07,
 * Hubris as their forward-deployed engineer), as HTML strings, so hubricon.com/demo (assets/demo-app.js) and the
 * tests draw the same thing:
 *
 *   demoStage(pos, ctx)       what the prospect sees at a screen, in the order of the takeover pitch (the founder,
 *                             2026-12-18): the cover (the problems, and how the call goes), what they have today in
 *                             their own words, keep what you have and what it leaves undone, who keeps watch (an
 *                             engineer, ours AI), where the money slips and what Hubris built for each (prices, quiet
 *                             customers, the gap they named, results counted on their invoices), why they can trust
 *                             it, their morning once it runs, the price, when they pay (the incentive), and setup.
 *                             Every word plain, as an owner says it: no tech talk (the founder, 2026-12-18)
 *   presenterStrip(pos, ctx)  the presenter's window, not shared: the steps with the current one marked, the minutes
 *                             left, the line to say, what skeptics say here and the answer, who the demo is for, and
 *                             the discovery fields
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
import { BEATS, BUILT, DISCOVERY, KINDS_OF, PROSPECT, STEPS, findsOf, heardFor, payLink, sayFor, scriptVars } from "./demo.js";
import { messageFor, subjectFor } from "./notes.js";
import { FEE_CENTS, MONTH_DECIDED_DAY } from "./forest.js";
import { COHORT_KINDS } from "./rules.js";
// the days each move is checked over on the owner's invoices: lib/agent.js MEASURE_AFTER_DAYS (lib/demo.test.mjs holds them together)
export const CHECKED_DAYS = 30;
import { SAYS as HINDSIGHT_SAYS, daySaid } from "./hindsight_words.js";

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
const whoOf = (ctx) => ctx.who?.business ?? ctx.view.sample?.business ?? ctx.view.business;
const sampleTag = (v) => `<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA${v.sample?.city ? ` · ${esc(v.sample.city)}` : ""}</p>`;
// the screens that show the sample's notes or morning; the cover, discovery, keep what you have, the engineer, trust, the
// price, when they pay and the close show their own words, the idea and the terms, so they carry no tag
const SAMPLED = new Set(["defense", "attack", "proof", "ai", "morning"]);
// ── The slideshow layer (Hagen, 2026-12-12: "use human-like design elements instead ... also go as a slideshow and
// actually explain things to them and make it easy for me to be like, this is what this does, this is what that does").
// Every screen sits in a deck: the chapters along the top, the current one underlined by hand, and the slide's number.
// The screens that show a thing Hubris builds carry numbered marker pins on it, and beside it the same numbers say what
// each part does, in a line Hagen can read out. The marker yellow (--mark) is the pointing, never money: blue stays money.
const CHAPTER = { frame: "Hello", discovery: "What you have", takeover: "Keep it", fde: "Who keeps watch", offer: "Where money slips",
  trust: "Trust", outcome: "Your morning", price: "The price", guarantee: "When you pay", close: "Start" };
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

// ── 1. The cover: the problems they already feel, in plain words, and how the call goes (the founder, 2026-12-18: lead
// with what research and his calls found, not with features) ──
function coverBeat(view, ctx) {
  const plan = ["What you run on today", "Where money slips through", "Why you can trust it, and check it", "The price, and your yes or no"];
  return `<section class="dm-cover" aria-labelledby="dm-cover-h"><div class="dm-cover-copy"><p class="ow-tag">HUBRICON · FOR ${esc(whoOf(ctx).toUpperCase())}</p>`
    + `<h1 class="dm-cover-h" id="dm-cover-h">Costs went up. Orders slowed.<span>Who&#39;s keeping watch?</span></h1>`
    + `<p class="dm-cover-sub">Twenty minutes on what you run today, and where it leaves money on the table. You <mark class="dm-mark">keep everything you have</mark>, and at the end you tell us yes or no.</p></div>`
    + `<div class="dm-cover-side"><div class="dm-cover-plan"><p class="dm-guide-k">On this call</p><ol>${plan.map((t, i) => `<li><span class="dm-n">${i + 1}</span>${esc(t)}</li>`).join("")}</ol></div></div></section>`;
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
// the board's cards, one per subject, in the talk's order: what they run on with its price, what they still do by hand,
// where it makes them work its way, their prices, a quiet customer, late invoices, what worries them about AI, what
// they'd have built, their accounts with what one is worth
const CARDS = [["tool", "toolMonthly"], ["gaps"], ["bend"], ["prices"], ["quiet"], ["late"], ["ai"], ["wish"], ["accounts", "worth"]];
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
    + `<h1 class="dm-h" id="dm-board-h">What you have today, in your words.</h1><dl class="dm-said">${items}</dl></section>`;
}

// ── 4. Who keeps watch: an engineer inside the business, said plainly (the founder, 2026-12-12: "Explain what an FDE is
// to them on one page"; 2026-12-18: "dumb it down", no word an owner doesn't use) ──
// one product drawn out to many customers, against many things drawn in to one customer
const ONE_TO_MANY = '<svg class="dm-fde-svg" viewBox="0 0 220 90" aria-hidden="true"><rect x="8" y="33" width="34" height="24" rx="4" class="is-one"/>'
  + [0, 1, 2, 3, 4].map((i) => `<path d="M44 45L${150} ${9 + i * 18}" class="is-line"/><circle cx="160" cy="${9 + i * 18}" r="7" class="is-dot"/><circle cx="184" cy="${9 + i * 18}" r="7" class="is-dot"/><circle cx="208" cy="${9 + i * 18}" r="7" class="is-dot"/>`).join("") + "</svg>";
const MANY_TO_ONE = '<svg class="dm-fde-svg" viewBox="0 0 220 90" aria-hidden="true">'
  + [0, 1, 2, 3, 4].map((i) => `<rect x="${8 + (i % 2) * 22}" y="${4 + i * 17}" width="${30 + (i * 7) % 20}" height="12" rx="3" class="is-part"/><path d="M${44 + (i * 7) % 20} ${10 + i * 17}L166 45" class="is-line"/>`).join("")
  + '<circle cx="186" cy="45" r="24" class="is-you"/><text x="186" y="50" class="is-you-t">You</text></svg>';
// what the engineer does, in three steps
export const FDE_STEPS = [
  ["Reads your invoices.", "Your customers, what they buy, what they pay, and when."],
  ["Finds what's slipping.", "Prices behind your costs, customers gone quiet, invoices paid late."],
  ["Does something about it.", "Writes the note in your name, and shows it to you first."],
];
function fdeBeat() {
  return `<section class="dm-fde" aria-labelledby="dm-fde-h"><p class="ow-tag">WHO KEEPS WATCH · A FORWARD-DEPLOYED ENGINEER</p>`
    + `<h1 class="dm-h" id="dm-fde-h">The biggest companies get an engineer sent in. Now <mark class="dm-mark">you</mark> can have one.</h1>`
    + `<div class="dm-fde-vs"><div class="dm-fde-col"><p class="ow-tag">A SOFTWARE COMPANY</p>${ONE_TO_MANY}<p class="dm-fde-big">One program, for thousands of customers.</p><p class="dm-small">You learn its screens, and bend your business to fit them.</p></div>`
    + `<div class="dm-fde-col is-you"><p class="ow-tag">YOUR ENGINEER</p>${MANY_TO_ONE}<p class="dm-fde-big">One customer: you.</p><p class="dm-small">It learns how you run, and fits itself to you.</p></div></div>`
    + `<ol class="dm-fde-steps">${FDE_STEPS.map(([t, w], i) => `<li><span class="dm-n">${i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}</ol>`
    + `<p class="dm-fde-end"><b>Ours is AI, so a business your size can have one.</b> It&#39;s called Hubris.</p></section>`;
}

// ── 3. Keep what you have (the founder, 2026-12-18: the takeover pitch, "talk about what they currently have ... give
// them the reason why ours is better"). We never say their software is bad (docs/foundation/COMPANY.md): it keeps the
// books; what it leaves is the watching, and that is what we take over. Their tool by name when they said it ──
export const KEEP = [
  ["Keeps your books and sends your invoices.", "Reads them, so you don't have to."],
  ["Prices change when somebody remembers.", "Every customer's prices checked against your costs."],
  ["A customer who stops ordering gets noticed late.", "Caught while it's slipping, with the note already written."],
  ["Late invoices get chased when somebody has a minute.", "Chased politely, in your name, inside the rules you set."],
  ["Anything new means a bigger plan, or a consultant.", `Say it in your own words. It's in the ${usd(FEE_CENTS)}.`],
];
function takeoverBeat(view, ctx) {
  const a = ctx.answers ?? {};
  const tool = said(a.tool);
  const theirs = ["gaps", "bend"].map((k) => [byKey.get(k).label, said(a[k])]).filter(([, t]) => t);
  const rows = KEEP.map(([t, u], i) => `<div class="dm-tpl-row" style="--i:${i}"><p class="is-them">${esc(t)}</p><p class="is-us">${esc(u)}</p></div>`).join("");
  const gaps = theirs.length ? `<div class="dm-tpl-gaps"><p class="ow-tag">WHAT YOU TOLD US</p><ul>${theirs.map(([k, t]) => `<li><span>${esc(k)}</span><q>${esc(t)}</q></li>`).join("")}</ul></div>` : "";
  return `<section class="dm-tpl is-keep" aria-labelledby="dm-tpl-h"><p class="ow-tag">KEEP WHAT YOU HAVE</p>`
    + `<h1 class="dm-h" id="dm-tpl-h">${marked(`Keep ${tool || "what you run on"}. We take on what it leaves you doing by hand.`, "what it leaves you doing by hand")}</h1>`
    + `<div class="dm-tpl-grid"><div class="dm-tpl-row is-head"><p class="is-them">${esc(tool || "What you have today")}</p><p class="is-us">What Hubricon adds</p></div>${rows}</div>`
    + gaps
    + `<p class="dm-tpl-free"><mark class="dm-mark">Nothing to switch off.</mark> Nothing to retype. We read the exports you already have.</p></section>`;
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
    return `<figure class="dm-record"><div class="dm-rec-card"><div class="dm-rec-top"><p class="ow-tag">YOUR RESULTS · ONE ENTRY</p>`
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
    const chat = `<div class="dm-win"><p class="dm-win-bar" aria-hidden="true"><span>Your assistant, with Hubricon connected</span></p>`
      + `<div class="dm-chat"><p class="dm-chat-you">${esc(first.asked)}</p>`
      + `<p class="dm-chat-tool">Tried it on your invoices in Hubricon</p>`
      + `<div class="dm-chat-ai"><p class="dm-own-said">${esc(first.said)}</p><p>Today that's ${many}:</p><ul>${rows}</ul><p>Want me to save it?</p></div>`
      + `<p class="dm-chat-you">Yes, save it.</p>`
      + `<p class="dm-chat-tool">Saved in Hubricon</p>`
      + `<div class="dm-chat-ai"><p>Done. It's on your Today every ${esc(first.every)}.</p></div></div></div>`;
    const also = more.length ? `<div class="dm-own-more"><p class="ow-tag">OR WHATEVER YOUR BUSINESS NEEDS</p><ul>`
      + more.map((m) => `<li><q>${esc(m.asked)}</q><span>${m.total ? `${m.total} today` : "None today"}</span></li>`).join("") + `</ul></div>` : "";
    return `<section class="dm-llm dm-own" aria-label="In your own AI app"><p class="ow-tag">IF YOU USE AN AI APP</p>` + chat + also
      + `<p class="dm-src">On the sample file · An invented example</p></section>`;
  },
};

function offerBeat(view, ctx, shows) {
  const at = BUILT.findIndex((r) => r.key === shows);
  const hd = HEAD[shows](view, ctx);
  // the terms, in ink, on a note stuck beside the slide, on the last piece's screen (results, counted) with its lead line
  const terms = hd.band ? `<p class="dm-terms${hd.bandK ? " dm-lead" : ""}">${hd.bandK ? `<span class="dm-band-k">${esc(hd.bandK)}</span>` : ""}${esc(hd.band)}</p>` : "";
  // the thing itself, its parts pinned; beside it, the piece's number and name, what they said, the point, and the pins said
  const { html, guide } = pinned(VISUAL[shows](view, ctx), GUIDE[shows](view, ctx));
  return `<div class="dm-offer" data-at="${at}"><div class="dm-stack-col">`
    + `<p class="dm-kick"><span class="dm-kick-n">${at + 1}${CIRCLE}</span><span class="dm-kick-t">${esc(BUILT[at].title)}</span><span class="dm-kick-of">${at + 1} of ${BUILT.length} things Hubris does for you</span></p>`
    + `<div class="dm-side">${hd.was ? `<p class="dm-was">${hd.was}</p>` : ""}<h2 class="dm-side-t">${marked(hd.h, hd.mark)}</h2>${hd.sub ? `<p class="dm-sub">${esc(hd.sub)}</p>` : ""}${hd.src ? `<p class="dm-src">${esc(hd.src)}</p>` : ""}</div>`
    + guideList(guide, { arrow: true }) + `</div>`
    + `<div class="dm-visual" data-visual="${shows}">${html}</div>`
    // Next names where it goes, the last one too (then why they can trust it); Back beside it, quiet
    + `<div class="dm-go"><button type="button" class="dm-next" data-step-by="1">Next: ${esc(BUILT[at + 1]?.title ?? "Why you can trust it")} <span aria-hidden="true">→</span></button>`
    + `<button type="button" class="dm-back" data-step-by="-1">← Back</button></div>`
    + terms + `</div>`;
}

// each screen's point, said as its headline: the problem first, as research found it (the training manual, section 3,
// with its source under the headline), or as they said it in discovery; then what Hubris does about it, in plain words
export const SOURCES = {
  defense: "Dallas Fed, Texas Business Outlook Surveys, September 2026",
  attack: "Dallas Fed, Texas Manufacturing Outlook Survey, November 2026",
};
const HEAD = {
  defense(v, c) {
    const p = said(c.answers?.prices);
    return { was: p ? `Your prices, in your words: \u201c${esc(p)}.\u201d` : "Costs are up. Texas businesses expect their costs to rise 4.6% over the next twelve months, and their own prices only 3.5%.",
      h: "Hubris checks every customer's prices against your costs, and chases late invoices politely, in your name.", mark: "against your costs", src: p ? "" : SOURCES.defense };
  },
  attack(v, c) {
    const q = said(c.answers?.quiet);
    return { was: q ? `A quiet customer, in your words: \u201c${esc(q)}.\u201d` : "Orders are slowing. New orders at Texas factories turned down in November.",
      h: "Hubris knows how often each customer orders, and writes to the one going quiet, in your name.", mark: "the one going quiet", src: q ? "" : SOURCES.attack };
  },
  ai(v, c) {
    const gap = said(c.answers?.gaps);
    return { was: gap ? `By hand today: \u201c${esc(gap)}.\u201d` : esc("There's nobody spare to do the watching."),
      h: "Creative freedom: tell us what you do by hand, and Hubris builds it from your invoices.", mark: "Creative freedom" };
  },
  proof: (v, c) => ({ was: esc("Burned by software before? Don't take our word for it."),
    h: "Every note and price, and what it brought you, counted on your own invoices.", mark: "on your own invoices",
    src: (`${c.figures?.own ? "In the file you sent" : "In the sample file"}: one entry, worked through to day ${CHECKED_DAYS}.`),
    bandK: "This is how each month is counted.", band: PROMISE }),
};

// ── 4. Their morning, once it runs: the dream, in their own names ──
/** The morning's rows, each [its tag, what happened, the button, what it is said as beside it]; those it has nothing for left out. */
function morningRows(view, ctx) {
  const v = scriptVars(ctx.answers, ctx.figures, ctx.who ?? {});
  // the win-back's own note (its subject, lib/outreach.js's), the price gap from the find's own sentence, the late payer's days
  const wb = findsOf(ctx.figures, KINDS_OF.attack, 1)[0], sp = findsOf(ctx.figures, ["stale_price"], 1)[0], lp = findsOf(ctx.figures, ["slow_payer"], 1)[0];
  const gap = /about (\$[\d,]+) a month/.exec(sp?.detail ?? "")?.[1];
  const mine = view?.demo?.own?.[0];
  const sub = (t) => (t ? `<span class="dm-day-sub">${t}</span>` : "");
  return [
    ["WIN-BACK", esc(v.account ? `${v.account} had gone quiet. Hubris sent them your note.` : "The quiet customers heard from you before they were gone.") + sub(wb ? `Subject: “${esc(subjectFor(wb, whoOf(ctx)))}”` : ""), "Read the note",
      { t: "A quiet customer, written to.", w: "The note you said yes to went out in your name." }],
    ["PRICES", v.priced ? esc(`${v.priced}’s next invoice has this year's prices.`) + sub(gap ? `About ${money(gap)} a month more, from this invoice on.` : "") : null, "See the invoice",
      { t: "This year's prices.", w: "On the next invoice, once you said yes." }],
    ["PAYMENTS", v.late ? esc(`${v.late} got your polite reminder about its late invoice.`) + sub(/pays in/.test(lp?.detail ?? "") ? lateLine(lp) : "") : null, "Read the reminder",
      { t: "A late invoice, chased.", w: "Politely, in your name, once you said yes." }],
    // the one they asked for on the third piece, as Today shows it on its day (lib/owner_page.js ownCard)
    [mine ? `YOURS · ${esc(mine.every.toUpperCase())}` : "YOURS", mine?.total ? esc(`${mine.name}, the one you asked for: ${mine.total} today.`)
      + sub(esc(mine.rows.map((r) => r.who).join(", ").replace(/, ([^,]*)$/, " and $1") + (mine.total > mine.rows.length ? `, and ${mine.total - mine.rows.length} more` : "") + ".")) : null, "Open it",
      { t: "The one you asked for.", w: "The work you do by hand today, done on its day." }],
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
const COUNT_SAID = ["none", "one", "two", "three", "four", "five", "six"];
function priceBeat(view, ctx) {
  const all = `All ${COUNT_SAID[BUILT.length] ?? BUILT.length}`;
  const list = BUILT.map((r) => `<li><span class="dm-n">${r.n}</span><span class="dm-price-i"><b>${esc(r.title)}</b><span>${esc(r.line)}</span></span></li>`).join("");
  // what they said a good account is worth, and what they pay and spend now, in their own words beside the price:
  // their own figures, nothing added up
  const month = monthlyOf(ctx.answers?.worth);
  // the headline sets their own figure against the price only when theirs is the larger
  const less = yearlyOf(ctx.answers?.worth) / 12 > FEE_CENTS / 100;
  return `<section class="dm-price" aria-labelledby="dm-price-h"><h1 class="dm-h dm-price-h" id="dm-price-h">${less ? marked(`${all}, for less than one good account pays you.`, "less than one good account") : "Everything Hubris does, for one price."}</h1>`
    + `<div class="dm-price-col"><p class="ow-tag">EVERYTHING HUBRIS DOES FOR YOU</p><ul class="dm-price-list">${list}</ul></div>`
    + `<div class="dm-price-col is-fee"><p class="ow-tag">YOUR PRICE</p><p class="dm-price-v"><span class="dm-circled">${money(usd(FEE_CENTS))}${CIRCLE}</span></p><p class="dm-price-u">a month, for ${all.toLowerCase()}</p>`
    + `<p class="dm-price-back">${money(PROMISE)} Cancel online.</p>`
    + (month ? `<div class="dm-vs"><p class="ow-tag">YOUR NUMBERS</p><p><span>You said one good account pays you</span><b>${money(month)} a month</b></p>`
      + `<p><span>Hubricon costs</span><b>${money(`${usd(FEE_CENTS)} a month`)}</b></p></div>`
      // their month less the price, said only when theirs is the larger: arithmetic on their own figure, nothing more
      + (less ? `<p class="dm-vs-net">One good account covers Hubricon, with about ${money(usd(yearlyOf(ctx.answers?.worth) * 100 / 12 - FEE_CENTS))} a month over.</p>` : "") : "")
    + `</div></section>`;
}

// ── 6. When they pay, said as the reason to start now: the terms are the incentive, and nothing else is promised (the
// founder, 2026-12-18, on the decision card: "Our terms are the incentive"); earlier (the founder, 2026-12-12: "they don't pay that month unless we do it. We keep working for them no
// matter what ... We don't give them money back ... They will never pay again. If we never made them that money"):
// the first month starts it, and each month after is paid only once it has made them the fee ──
function guaranteeBeat() {
  const fee = usd(FEE_CENTS);
  const stops = [
    ["TODAY", `${fee} starts it`, "It pays for your first month. Your card is saved."],
    ["EVERY MONTH AFTER", "We keep working for you, no matter what", `Notes, prices and payments. Each note is counted on your own invoices, ${CHECKED_DAYS} days after it goes out.`],
  ];
  const ends = [
    [`THAT MONTH BROUGHT YOU ${fee} IN SALES OR SAVINGS`, `You pay ${fee} for it`, "Charged once, the day it's proven."],
    ["IT DIDN'T", "You don't pay for it, ever", `Decided by day ${MONTH_DECIDED_DAY} at the latest. We keep working, and your card isn't charged again until a month brings you ${fee} in sales or savings.`],
  ];
  return `<section class="dm-guarantee" aria-labelledby="dm-g-h"><div class="hb-band dm-promise"><p class="ow-tag">WHY IT&#39;S AN EASY YES</p>`
    + `<h1 class="dm-promise-t" id="dm-g-h">${money(PROMISE)}</h1>`
    + `<p class="dm-small"><mark class="dm-mark">We keep working for you no matter what.</mark> No contract: cancel online any time, and take everything with you.</p></div>`
    + `<div class="dm-g-steps"><ol class="dm-time">${stops.map(([when, what, more], i) => `<li style="--i:${i}"><span class="dm-time-dot" aria-hidden="true"></span><p class="ow-tag">${esc(when)}</p><p class="dm-time-what">${money(what)}</p><p class="dm-small">${money(more)}</p></li>`).join("")}</ol>`
    + `<div class="dm-fork">${ends.map(([when, what, more], i) => `<div style="--i:${stops.length + i}"><p class="ow-tag">${money(when)}</p><p class="dm-time-what">${money(what)}</p><p class="dm-small">${money(more)}</p></div>`).join("")}</div></div></section>`;
}

// ── 8. The close: the button, with their own figure over it, and what happens once it's pressed ──
// setup's panels (lib/owner_page.js setupScreen) as setup marks them: only the invoices are needed at the close, so
// they are the one step shown, with what Hubris does with them; the bank, the bills and the rules wait for setup itself
const AFTER = [
  ["Your invoices, on this call.", "Send your invoice export. It's read in seconds."],
  ["Your first morning.", "The customers going quiet, the prices behind your costs and the late invoices, each note written and waiting for your yes."],
];
function setupBeat(v, c) {
  const worth = shownAnswer(byKey.get("worth"), c.answers?.worth);
  return `<section class="dm-close" aria-labelledby="dm-close-h"><div class="dm-close-copy"><p class="ow-tag">LET'S SET IT UP</p>`
    + `<h1 class="dm-h" id="dm-close-h">Welcome, ${esc(whoOf(c)).replace(/\.$/, "")}.</h1>`
    + `<p class="dm-pay-why">You keep everything you run on today. Nothing to switch off.</p>`
    + `<div class="dm-pay">${worth ? `<p class="dm-pay-worth">One good account is worth ${money(worth)} a year to you.</p>` : ""}<p class="dm-pay-k">On the link I just sent you:</p><span class="dm-pay-btn">Pay ${usd(FEE_CENTS)} and start</span>`
    + `<ul class="dm-terms"><li><b>Today:</b> ${money(usd(FEE_CENTS))}. It starts it, and pays for your first month.</li>`
    + `<li><b>Every month after:</b> ${money(usd(FEE_CENTS))}, only for a month that's brought you ${money(usd(FEE_CENTS))} in sales or savings. We keep working either way.</li>`
    + `<li><b>Cancel online,</b> any time.</li></ul></div></div>`
    + `<div class="dm-after"><p class="ow-tag">WHAT HAPPENS AFTER YOU PRESS</p><p class="dm-after-h">Only your invoices are needed. We do it together, <mark class="dm-mark">on this call</mark>.</p>`
    + `<ol class="dm-close-steps">${AFTER.map(([t, what], i) => `<li><span class="dm-n">${i + 1}</span><div><p><b>${t}</b> ${what}</p></div></li>`).join("")}</ol>`
    + `<p class="dm-after-end">Nothing goes out in your name without showing on your screen first.</p></div></section>`;
}

// ── 5b. Why they can trust it (the founder, 2026-12-18: "They're skeptical of AI, very"). Their own worry, said back
// when they said one in discovery; then the four answers to it, each true today (your-data.html; the owner's rules and the
// stop window, lib/agent.js STOP_WINDOW_HOURS; the notes' own reasons), and the survey that says they are not alone (the training manual, section 3.5) ──
export const TRUST = [
  ["You make the rules.", "Every note shows on your screen first. Outside your rules it waits for your yes; inside them it waits a day, so you can stop it."],
  ["It shows its work.", "Every note says what it saw in your invoices, so you can check it."],
  ["Your information stays yours.", "Never sold, never used to train AI, never used to help anybody else. Take it with you, or have it deleted, any day."],
  ["You always have a person.", "Our team runs your calls and answers when you write."],
];
export const TRUST_SOURCE = "Bluevine small business survey, April 2026";
function trustBeat(view, ctx) {
  const worry = said(ctx.answers?.ai);
  return `<section class="dm-fde dm-trust" aria-labelledby="dm-trust-h"><p class="ow-tag">WHY YOU CAN TRUST IT</p>`
    + `<h1 class="dm-h" id="dm-trust-h">78% of owners don&#39;t trust AI to work on its own. <mark class="dm-mark">Neither do we.</mark></h1>`
    + `<p class="dm-src">${esc(TRUST_SOURCE)}</p>`
    + (worry ? `<div class="dm-tpl-gaps"><p class="ow-tag">WHAT YOU TOLD US</p><ul><li><span>${esc(byKey.get("ai").label)}</span><q>${esc(worry)}</q></li></ul></div>` : "")
    + `<ol class="dm-fde-steps dm-trust-l">${TRUST.map(([t, w], i) => `<li><span class="dm-n">${i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}</ol>`
    + `<p class="dm-fde-end"><b>So it never works on its own.</b> It works for you, inside your rules.</p></section>`;
}

const BEAT = {
  open: coverBeat, listen: listenBeat, takeover: takeoverBeat, fde: fdeBeat,
  defense: (v, c) => offerBeat(v, c, "defense"), attack: (v, c) => offerBeat(v, c, "attack"), ai: (v, c) => offerBeat(v, c, "ai"),
  proof: (v, c) => offerBeat(v, c, "proof"), trust: trustBeat,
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

/** What skeptics say at a screen, each a row that opens to the answer: nothing on a screen with none. */
function heardBlock(pos, ctx) {
  const heard = heardFor(pos, ctx.answers, ctx.figures, ctx.who ?? {});
  return heard.length ? `<p class="ow-tag">IF THEY SAY</p><div class="dm-heard">${heard.map(([they, us]) => `<details><summary>\u201c${esc(they)}\u201d</summary><p>${esc(us)}</p></details>`).join("")}</div>` : "";
}

/** The presenter's window: the steps, the clock, the next line, who it is for, the discovery fields, and the figures' source. */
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
    // what skeptics say at this screen, and the answer to each (lib/demo_script.js HEARD), folded so the line stays first
    + heardBlock(pos, ctx)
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
