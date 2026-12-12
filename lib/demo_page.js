/**
 * The demo's two windows (docs/build/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07,
 * Hubris as their forward-deployed engineer), as HTML strings, so hubricon.com/demo (assets/demo-app.js) and the
 * tests draw the same thing:
 *
 *   orderOnDay(order, now)    the sample's last order and delivery, moved on by whole weeks to the week the demo runs
 *   demoStage(pos, ctx)       what the prospect sees at a screen: their name on the sample tree, their own words as
 *                             they say them, what Hubris builds for them one thing at a time (their ordering page,
 *                             the notes it wrote in their name), their morning once it runs, the price, the money
 *                             back, the cost of waiting, and setup
 *   presenterStrip(pos, ctx)  Hagen's window, which he does not share: the steps with the current one marked, the
 *                             minutes left, the line to say, who the demo is for, and the discovery fields
 *   leftSay(pos, startedAt)   the minutes left in a step, as the strip says them
 *
 * ctx: { view (lib/meet.js personalise of assets/demo-henderson.json), answers, figures (lib/demo.js figuresFor),
 *        who (the prospect), width, height, phone, now (the day, for the order's dates), left, saved, canSave (a booked Meet whose answers the Forest
 *        keeps), askWho (no booked Meet: the presenter asks who the demo is for) }
 * Nothing here reads a row of anyone's file: the figures are the totals and finds a site booking or a drop on the
 * Meet's file link kept, or the sample's, and every screen that shows the sample's says so.
 */
import { BEATS, BUILT, DISCOVERY, KINDS_OF, PROSPECT, STEPS, demoTree, fill, findsOf, sayFor, scriptVars } from "./demo.js";
import { SCRIPT } from "./demo_script.js";
import { messageFor, subjectFor } from "./notes.js";
import { FEE_CENTS } from "./forest.js";
import { readTextOrder } from "./text_order.js";
import { usualsOf } from "./ordering.js";
// the days each move is checked over on the owner's invoices: lib/agent.js MEASURE_AFTER_DAYS (lib/demo.test.mjs holds them together)
export const CHECKED_DAYS = 30;
import { ownerPage } from "./owner_page.js";
import { orderScreen, money as orderMoney } from "./order_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
// a dollar figure in the blue, its own commas and not a sentence's: "$1,000," blues "$1,000"
const money = (s) => esc(s).replace(/(\$\d{1,3}(?:,\d{3})*)/g, '<span class="ow-money">$1</span>');
const two = (n) => String(n).padStart(2, "0");

/**
 * The founder's risk reversal, in his words of 2026-12-12: "The only risk reversal we have is after their first $1,000
 * charge, which is their initiation. They will never be charged again until that $1,000 is proven every single month."
 * The first fee starts it; after that a month is paid only once Hubris has made them the fee in it, on their own invoices.
 */
export const PROMISE = `After today, you only pay in a month we've made you ${usd(FEE_CENTS)}.`;
/** The line under the price, the same terms in one line. */
export const CHARGE_LINE = `${usd(FEE_CENTS)} today starts it. After that, ${usd(FEE_CENTS)} only for a month that's made you ${usd(FEE_CENTS)}. Cancel online.`;

const said = (s) => String(s ?? "").trim().replace(/[.!]+$/, "");
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const whoOf = (ctx) => ctx.who?.business ?? ctx.view.sample?.business ?? ctx.view.business;
const sampleTag = (v) => `<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA${v.sample?.city ? ` · ${esc(v.sample.city)}` : ""}</p>`;
// the screens that show the sample's tree, notes, orders or morning; discovery, the price, the risk reversal, the cost of waiting and
// the close show their own words and the terms, so they carry no tag
const SAMPLED = new Set(["open", "foundation", "live", "attack", "defense", "proof", "ai", "morning"]);
const DAY = 86400000;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (iso) => { const d = new Date(`${iso}T12:00:00Z`); return `${WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`; };
// a sample product's photo beside its line (assets/sku/, lib/hero_phone.js withPhotos); none for a line without one
const thumb = (order, item) => (order?.photos?.[item] ? `<img class="dm-thumb" src="${esc(order.photos[item])}" alt="" width="64" height="64" loading="lazy">` : "");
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

// ── 1. Frame: their name on the sample tree, the owner app as a client sees it ──
function treeBeat(view, ctx) {
  const page = ownerPage({ ...view, tree: demoTree(view.tree, ctx.answers) }, { room: "home", width: ctx.width, height: ctx.height, phone: ctx.phone })
    // what this screen is, over the greeting; and the app's own words made plain for someone who has never seen it
    .replace('<h1 class="ow-greeting">', '<p class="ow-tag dm-open-cap">Your morning, once Hubris is built</p><h1 class="ow-greeting">')
    .replace(/(\d+) moves? waits? for your yes/, (m, n) => `${n} draft${n === "1" ? "" : "s"} wait${n === "1" ? "s" : ""} for your yes`);
  return `<div class="dm-app">${page}</div>`;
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
// the board's cards, one per subject: how orders come in with how that's working and what it costs, the tool with its
// price, who takes the orders with the hours
const CARDS = [["accounts"], ["worth"], ["lost"], ["how", "working", "costing"], ["tool", "toolMonthly"], ["who", "hours"]];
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
  return `<section class="dm-board" aria-labelledby="dm-board-h"><p class="ow-tag">Discovery · ${esc(whoOf(ctx))}</p>`
    + `<h1 class="dm-h" id="dm-board-h">Your business, in your words.</h1><dl class="dm-said">${items}</dl></section>`;
}

// ── 3. What Hubris builds: one thing per screen, built for them, and the thing itself beside it ──
// the five pieces as a progress list: the ones shown, the one on screen, the ones to come
const builtRow = (r, state) => `<li class="dm-row is-${state}" data-row="${r.key}"><span class="dm-n">${two(r.n)}</span><p class="dm-row-t">${esc(r.title)}</p></li>`;

const LABEL = { slipping: "slipping", lapsed: "gone quiet", stale_price: "on old prices", slow_payer: "pays late" };
// the owner app's Yes and No (lib/owner_page.js), drawn, with what a yes does beside them; nothing to click here
const yesNo = (line = "Your yes sends it from your email.") => `<div class="dm-yes"><div class="ow-row" aria-hidden="true"><span class="ow-yes">Yes</span><span class="ow-save">No</span></div>${line ? `<p class="dm-yes-k">${esc(line)}</p>` : ""}</div>`;
const WAITING_YES = "Waiting for your yes";
const fromOf = (f) => (f?.own ? "In the file you sent" : "In the sample file · An\u00a0invented\u00a0example");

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
  return `<article class="dm-note${solo ? " dm-acct" : ""}"><div class="dm-note-top"><p class="ow-tag">${esc(String(x.who))} · ${esc(LABEL[x.kind] ?? "")}</p><p class="dm-rec-st">${WAITING_YES}</p></div>`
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
const foldCard = (x, c) => `<details class="dm-fold"><summary><span class="ow-tag">${esc(String(x.who))} · ${esc(LABEL[x.kind] ?? "")}</span>`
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
      + `<ul class="dm-arrive-l">${last.lines.map((l) => `<li>${thumb(order, l.item)}<span>${esc(String(l.qty))}</span><span>${esc(l.name)}</span></li>`).join("")}</ul>`
      + `<p class="dm-arrive-t"><span>${esc(order.account)}</span><span class="ow-money">${orderMoney(last.total)}</span></p>`
      + `<p class="dm-arrive-n">${arriveLine(v, c)}</p></div>` : "";
    // the suggestion drawn inside the order, between its arrival day and its button, as one card reads on a phone (the
    // real page keeps it under the order)
    const screen = orderScreen(order, { items: {} }, { rows: 3 });
    const sug = screen.match(/<p class="or-suggest">[\s\S]*?<\/p>/)?.[0];
    const go = '<button type="button" class="or-go" data-repeat>';
    const drawn = sug && screen.includes(go) ? screen.replace(sug, "").replace(go, sug + go) : screen;
    // whose screen it is, over it, as the order's own side says where it lands
    const whose = `<p class="ow-tag dm-phone-k">What ${esc(String(order.account ?? "your customer"))} sees</p>`;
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
    const cert = certs.find((x) => x.fingerprint && x.state === "needs_yes") ?? certs.find((x) => x.fingerprint) ?? null;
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
    const unit = (UNIT[cert.grade] ?? UNIT.Direct)(cert);
    // its path on one scale, from $0: the forecast locked before it's sent (a band, in the blue wash), the owner's $1,000
    // (an ink tick), and what the invoices show on day 30 after a yes (the blue, filled to it, inside the band); then what
    // of it counts toward the $1,000 (lib/calls.js: inside the range, all of it), and how "anyway" is counted
    // one flat track from $0 to the estimate's top: the estimate a band in the blue wash, the owner's $1,000 an ink tick,
    // and day 30 a blue line inside the band
    const lo = num(low), hi = num(high), feeUsd = FEE_CENTS / 100, top = hi;
    const pc = (n) => Math.round((n / top) * 1000) / 10;
    const bar = `<div class="dm-scale-bar" role="img" aria-label="${esc(`Day ${CHECKED_DAYS}: ${$made}, inside the estimate of ${low} to ${high}, past the ${usd(FEE_CENTS)}`)}">`
      + `<i class="dm-scale-band" style="left:${pc(lo)}%;right:0"></i>`
      + `<i class="dm-scale-fee" style="left:${pc(feeUsd)}%"></i><span class="dm-scale-feek" style="left:${pc(feeUsd)}%">${fee}</span>`
      + `<i class="dm-scale-at" style="left:${pc(made)}%"></i>`
      + `<span class="dm-scale-end is-0">$0</span><span class="dm-scale-end is-hi">${esc(high)}</span></div>`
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
        + `<div><dt>3 · Against your ${fee}</dt><dd>Covered: this one entry, ${money($made)}, is more than your ${fee}.</dd>`
        + `<div class="dm-rec-fig">${bar}</div></div></dl>`
      : low ? `<p class="dm-rec-w">${esc(cert.words)}</p><p class="dm-rec-l">It counts once your invoices show ${esc(low)} or more of it.</p>` : `<p class="dm-rec-w">${esc(cert.words)}</p>`;
    return `<figure class="dm-record"><div class="dm-rec-card"><div class="dm-rec-top"><p class="ow-tag">Your Record · one entry</p>`
      + (cert.verdict && !steps.startsWith('<p class="dm-rec-if">') ? `<p class="dm-rec-st">${esc(cert.verdict)}</p>` : "") + `</div>` + steps
      + `<p class="dm-rec-k dm-rec-src">An invented example</p></div></figure>`;
  },
  ai(v, c) {
    // the question, and the answer the connector's slipping_accounts gives from the file (slipping, or gone quiet);
    // propose_move only proposes
    const accts = findsOf(c.figures, KINDS_OF.attack, 2);
    const STATE = { slipping: "slipping", lapsed: "gone quiet" };
    const quiet = (h) => h.replace(/(\d+ days)(?= ago)/, '<span class="money">$1</span>').replace(/Nothing in (\d+ days)/, 'Nothing in <span class="money">$1</span>');
    const rest = (x) => { const d = (x.detail ?? "").replace(/Nothing since [A-Z][a-z]{2} \d{1,2}, \d{4}, (\d+) days\./, "Nothing in $1 days."); return d.startsWith(x.who) ? `It${d.slice(x.who.length)}` : d; };
    // drawn as an assistant's window, no one product's: its bar, the question, what it checked, the answer, the box to ask
    const chat = accts.length ? `<div class="dm-win"><p class="dm-win-bar" aria-hidden="true"><i></i><i></i><i></i><span>Your assistant, with Hubricon connected</span></p>`
      + `<div class="dm-chat"><p class="dm-chat-you">Which of my accounts are slipping or gone quiet?</p>`
      + `<p class="dm-chat-tool">Checked your invoices in Hubricon</p>`
      + `<div class="dm-chat-ai"><p>${accts.length === 1 ? "One, in your invoices:" : `${accts.length === 2 ? "Two" : accts.length}, in your invoices:`}</p>`
      + `<ul>${accts.map((x) => `<li><b>${esc(x.who)}</b>, ${STATE[x.kind] ?? "slipping"}. ${quiet(money(rest(x)))}</li>`).join("")}</ul>`
      + `<p>Want me to draft a note to each? Nothing goes out until you say yes.</p></div></div>`
      + `<p class="dm-win-ask" aria-hidden="true"><span>Ask about your accounts…</span><b>↑</b></p></div>`
      + `<p class="dm-src">${c.figures?.own ? "From the file you sent" : "An invented example"}</p>` : "";
    return `<section class="dm-llm" aria-label="In Claude or ChatGPT"><p class="ow-tag">In Claude or ChatGPT, once you're set up</p>` + chat + `</section>`;
  },
};

const NEXT = { foundation: "Try it with an order", ai: "The price, all five" };
function offerBeat(view, ctx, shows) {
  const at = BUILT.findIndex((r) => r.key === shows);
  const hd = HEAD[shows](view, ctx);
  // the terms, in ink, under the button (above it on a phone), on the Record's screen with its lead line, and the last
  // piece's
  const terms = hd.band ? `<p class="dm-terms${hd.bandK ? " dm-lead" : ""}">${hd.bandK ? `<span class="dm-band-k">${esc(hd.bandK)}</span>` : ""}${esc(hd.band)}</p>` : "";
  return `<div class="dm-offer" data-at="${at}"><div class="dm-stack-col"><p class="ow-tag">${at + 1} of ${BUILT.length} · Built by Hubris for ${esc(whoOf(ctx))}</p>`
    + `<div class="dm-side">${hd.was ? `<p class="dm-was">${hd.was}</p>` : ""}<h2 class="dm-side-t">${esc(hd.h)}</h2>${hd.sub ? `<p class="dm-sub">${esc(hd.sub)}</p>` : ""}${hd.src ? `<p class="dm-src">${esc(hd.src)}</p>` : ""}</div>`
    + `<ol class="dm-stack" aria-label="What Hubris builds">${BUILT.map((r, i) => builtRow(r, i < at ? "done" : i === at ? "new" : "next")).join("")}</ol></div>`
    + `<div class="dm-visual" data-visual="${shows}">${VISUAL[shows](view, ctx)}</div>`
    // Next names where it goes: the ordering page to an order they type themselves, the last of five to the price; Back
    // beside it, quiet
    + `<div class="dm-go"><button type="button" class="dm-next" data-step-by="1">Next: ${esc(NEXT[shows] ?? BUILT[at + 1]?.title)} <span aria-hidden="true">→</span></button>`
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

// each screen's point, said as its headline: what they told you first, where it fits; the rest from BUILT's own lines
const lineOf = (key) => BUILT.find((r) => r.key === key).line;
const HEAD = {
  foundation(v, c) {
    if (!v.demo?.order) return { h: lineOf("foundation") };
    const how = String(c.answers?.how ?? "").trim().replace(/[.!]+$/, "");
    const n = ordersAWeek(v);
    const many = n ? `${c.figures?.own ? "Your file" : "The sample file"} has about <b>${n.toLocaleString("en-US")} orders a week</b>.` : "";
    const was = [how ? `Today, in your words: “${esc(how)}${many ? "." : ""}”` : "", many].filter(Boolean).join(" ");
    return { was, h: "Tomorrow: every order reaches you already typed and priced.", src: "An invented example, with your name on it" };
  },
  attack(v, c) {
    const lost = said(c.answers?.lost);
    return { was: lost ? `Last time, in your words: \u201c${esc(lost)}.\u201d` : "", h: "Next time: the account that's slipping hears from you while it's still yours." };
  },
  defense(v, c) {
    // what the file shows, in words: the cards carry the figures (lib/found.js sentences), so none is said twice
    const [a] = findsOf(c.figures, ["stale_price"], 1), [b] = findsOf(c.figures, ["slow_payer"], 1);
    const where = c.figures?.own ? "In the file you sent" : "In the sample file";
    const was = a && b ? esc(`${where}: one account still on last year's prices, and one paying late.`) : "";
    return { was, h: "From now on: this year's prices, and every late invoice chased." };
  },
  proof: (v, c) => ({ was: esc(`${c.figures?.own ? "In the file you sent" : "In the sample file"}: one reorder reminder, worked through to day 30.`),
    h: "You'll see what every note and price made you, on your own invoices.", bandK: "This is how every month is counted.", band: CHARGE_LINE }),
  ai: () => ({ h: "Ask \u201cwho's slipping?\u201d and get the answer from your own invoices.", bandK: "All five, on these terms.", band: CHARGE_LINE }),
};

// ── 3b. Try it: an order the prospect types, the way their customers text one, typed up and priced as they watch ──
// (2026-12-12, Hagen: "make my demo 100 times better ... deliver the wow factor"). lib/text_order.js reads it against the
// sample buyer's own invoice lines (scripts/demo-view.mjs sayOf). Before anything is typed, an example in that buyer's
// own usual items stands in the box's place and is read the same way, so the screen is never blank before it plays.
const headOf = (name) => String(name).split(",")[0].toLowerCase();
/** A text as the sample buyer might send one: two usuals with their counts and a third with none ("some"). */
export function liveExample(say) {
  // its most ordered items, one per first word ("boxes" once), the two with a count of two or more said with it
  // and only words that read back as that one item on their own ("boxes" alone is a pack word, not an item)
  const reads = (u) => { const r = readTextOrder(`need 2 ${headOf(u.name)}`, { rows: say.rows, account: say.account, asOf: say.asOf });
    return r.lines.length === 1 && r.lines[0].item === u.item && !r.ask.length && !r.unread.length; };
  const seen = new Set(), all = usualsOf(say?.rows ?? [], say?.account).filter((u) => !seen.has(headOf(u.name)) && seen.add(headOf(u.name))).slice(0, 10).filter(reads);
  const counted = all.filter((u) => u.usual >= 2).slice(0, 2);
  const [a, b] = counted.length === 2 ? counted : all.slice(0, 2), c = all.find((u) => u !== a && u !== b);
  if (!a || !b) return "";
  return `hey it's ${say.account}. need ${a.usual} ${headOf(a.name)}, ${b.usual} ${headOf(b.name)}${c ? ` and some ${headOf(c.name)}` : ""}. thx`;
}
const FROM = { usual: "Their usual count", "last order": "As last time" };
/** The order as Hubris typed it, and the reply: what the box redraws as the words change. */
export function liveOut(view, ctx) {
  const say = view?.demo?.say;
  if (!say?.rows?.length) return "";
  const typed = String(ctx.live ?? "").trim();
  const text = typed || liveExample(say);
  const order = orderOnDay(view.demo?.order, ctx.now);
  const r = readTextOrder(text, { rows: say.rows, account: say.account, asOf: say.asOf, sign: say.sign, delivery: order?.delivery?.words ?? say.delivery });
  if (!r.lines.length && !r.ask.length) {
    return `<div class="dm-live-card is-empty"><p class="dm-arrive-k">${esc(r.account ?? say.account)}</p><p class="dm-arrive-h">Name an item they buy, and it lands here, priced.</p></div>`;
  }
  const lines = r.lines.map((l) => `<li>${thumb(order, l.item)}<span class="dm-live-q">${esc(String(l.qty))}</span><span class="dm-live-n">${esc(l.name)}`
    + `${l.first ? "<small>New for them</small>" : FROM[l.from] ? `<small>${FROM[l.from]}</small>` : ""}</span><span class="ow-money">${esc(orderMoney(l.qty * l.cents))}</span></li>`).join("");
  const asks = r.ask.map((x) => `<p class="dm-live-ask">Which ${esc(x.said)}? ${x.options.slice(0, 3).map((o) => `<span>${esc(headOf(o.name))}</span>`).join("")}</p>`).join("");
  const unread = r.unread.length ? `<p class="dm-live-un">Couldn't place \u201c${esc(r.unread.join("\u201d, \u201c"))}\u201d. Your reply says you'll check.</p>` : "";
  return `<div class="dm-live-card"><p class="dm-arrive-k">${esc(r.account)} · ${typed ? "just now" : "an example"}</p>`
    + `<p class="dm-arrive-h">Typed and priced. Ready to pick.</p>`
    + (lines ? `<ul class="dm-live-l">${lines}</ul>` : "") + asks + unread
    + `<p class="dm-arrive-t"><span>Total</span><span class="ow-money">${esc(orderMoney(r.total))}</span></p></div>`
    + (r.reply ? `<div class="dm-live-reply"><p class="ow-tag">Your reply, written for you</p><p class="dm-live-bubble">${esc(r.reply).replace(/\n/g, "<br>")}</p><p class="dm-small">You send it from your own phone.</p></div>` : "");
}
function liveBeat(view, ctx) {
  const say = view?.demo?.say;
  const buyer = say?.account ?? "your customer";
  const typed = String(ctx.live ?? "");
  return `<section class="dm-live" aria-labelledby="dm-live-h"><div class="dm-live-copy"><p class="ow-tag">Try it · ${esc(whoOf(ctx))}</p>`
    + `<h1 class="dm-h" id="dm-live-h">Text an order the way ${esc(buyer)} would.</h1>`
    + `<p class="dm-sub">Hubris types it up at their prices, and writes your reply.</p>`
    + `<label class="dm-live-box"><span class="dm-live-k">The text, from ${esc(buyer)}</span>`
    + `<textarea data-live rows="4" maxlength="600" spellcheck="false" placeholder="${esc(liveExample(say))}">${esc(typed)}</textarea></label>`
    + `<p class="dm-src">Read against the sample file · An invented example</p>`
    + `<div class="dm-go"><button type="button" class="dm-next" data-step-by="1">Next: ${esc(BUILT[1].title)} <span aria-hidden="true">→</span></button><button type="button" class="dm-back" data-step-by="-1">← Back</button></div></div>`
    + `<div class="dm-live-out" aria-live="polite">${liveOut(view, ctx)}</div></section>`;
}

// ── 4. Their morning, once it runs: the dream, in their own names ──
function morningBeat(view, ctx) {
  const v = scriptVars(ctx.answers, ctx.figures, ctx.who ?? {});
  // the sample's own last order, its account and its total, as the night's order that came in typed
  const order = orderOnDay(view?.demo?.order, ctx.now), total = order?.last?.total;
  // the win-back's own note (its subject, lib/outreach.js's) and the price gap from the find's own sentence
  const wb = findsOf(ctx.figures, KINDS_OF.attack, 1)[0], sp = findsOf(ctx.figures, ["stale_price"], 1)[0];
  const gap = /about (\$[\d,]+) a month/.exec(sp?.detail ?? "")?.[1];
  const sub = (t) => (t ? `<span class="dm-day-sub">${t}</span>` : "");
  // the order's own first lines, as it landed
  const lines = (order?.last?.lines ?? []).slice(0, 3).map((l) => `<span>${thumb(order, l.item)}<b>${esc(String(l.qty))}</b> ${esc(l.name)}</span>`).join("");
  const items = [
    ["Orders", order?.account && total ? `${esc(order.account)} tapped in its order overnight: <span class="ow-money">${esc(orderMoney(total))}</span>, typed and priced.${lines ? `<span class="dm-day-lines">${lines}</span>` : ""}` : esc("Orders came in overnight. Your customers tapped them in, on their phones."), "Ready to pick"],
    ["Win-back", esc(v.account ? `${v.account} had gone quiet. Hubris sent them your note.` : "The quiet accounts heard from you before they were gone.") + sub(wb ? `Subject: \u201c${esc(subjectFor(wb, whoOf(ctx)))}\u201d` : ""), "Read the note"],
    ["Prices", v.priced ? esc(`${v.priced}\u2019s next invoice has this year's prices.`) + sub(gap ? `About ${money(gap)} a month more, from this invoice on.` : "") : null, "See the invoice"],
    ["Your time", v.who && v.hours ? esc(`${cap(v.who)} ${v.many ? "get" : "gets"} ${v.hours} a day back.`) : null, "See the orders it typed"],
  ].filter(([, t]) => t);
  const biz = whoOf(ctx);
  return `<section class="dm-morning" aria-labelledby="dm-morning-h"><div class="dm-morning-copy"><p class="ow-tag">Your morning · ${esc(biz)}</p>`
    + `<h1 class="dm-h" id="dm-morning-h">${esc(v.first ? `${v.first}, here's your morning.` : "Here's your morning.")}</h1>`
    + `<p class="dm-morning-end">You check one screen with your coffee. Hubris did the rest.</p>`
    + `<p class="dm-src">${ctx.figures?.own ? "From the file you sent" : "On the sample file · An invented example"}</p></div>`
    + `<figure class="dm-today"><p class="dm-today-bar"><span class="dm-today-dots" aria-hidden="true"><i></i><i></i><i></i></span>Today · ${esc(biz)}</p>`
    + `<ol class="dm-day">${items.map(([k, t, go], i) => `<li style="--i:${i}"><p class="dm-day-k"><span class="ow-tag">${k}</span>${go ? `<span class="dm-day-go">${go} \u203a</span>` : ""}</p><p>${t}</p></li>`).join("")}</ol></figure></section>`;
}

// what they said a good account is worth a year, by the month: their number over twelve, and nothing more
const yearlyOf = (w) => (/^[\d,.]+$/.test(String(w ?? "").trim()) ? Number(String(w).replace(/,/g, "")) : 0);
const monthlyOf = (w) => (yearlyOf(w) >= 12 ? usd(yearlyOf(w) * 100 / 12) : "");
// ── 5. The price: all of it, for one figure ──
function priceBeat(view, ctx) {
  const list = BUILT.map((r) => `<li><span class="dm-n">${two(r.n)}</span><span class="dm-price-i"><b>${esc(r.title)}</b><span>${esc(r.line)}</span></span></li>`).join("");
  // what they said a good account is worth, and what they pay and spend now, in their own words beside the price:
  // their own figures, nothing added up
  const month = monthlyOf(ctx.answers?.worth);
  // the headline sets their own figure against the price only when theirs is the larger
  const less = yearlyOf(ctx.answers?.worth) / 12 > FEE_CENTS / 100;
  return `<section class="dm-price" aria-labelledby="dm-price-h"><h1 class="dm-h dm-price-h" id="dm-price-h">${less ? "All five, for less than one good account pays you." : "Everything Hubris builds, for one price."}</h1>`
    + `<div class="dm-price-col"><p class="ow-tag">Everything Hubris builds for you</p><ul class="dm-price-list">${list}</ul></div>`
    + `<div class="dm-price-col is-fee"><p class="ow-tag">Your price</p><p class="dm-price-v">${money(usd(FEE_CENTS))}</p><p class="dm-price-u">a month, for all five</p>`
    + `<p class="dm-price-back">${money(CHARGE_LINE)}</p>`
    + (month ? `<div class="dm-vs"><p class="ow-tag">Your numbers</p><p><span>You said one good account pays you</span><b>${money(month)} a month</b></p>`
      + `<p><span>Hubricon costs</span><b>${money(`${usd(FEE_CENTS)} a month`)}</b></p></div>`
      // their month less the price, said only when theirs is the larger: arithmetic on their own figure, nothing more
      + (less ? `<p class="dm-vs-net">One good account covers Hubricon, with about ${money(usd(yearlyOf(ctx.answers?.worth) * 100 / 12 - FEE_CENTS))} a month over.</p>` : "") : "")
    + `</div></section>`;
}

// ── 6. Only when it pays: the founder's risk reversal (2026-12-12), and when each part of it happens ──
function guaranteeBeat() {
  const fee = usd(FEE_CENTS);
  const stops = [
    ["Today", `${fee} starts it`, "Set up on this call. Your card is saved."],
    ["Every day after", "Notes, offers and new prices go out", "Each one written down before it goes out."],
    [`${CHECKED_DAYS} days after each`, "Each one checked on your own invoices", "Every one stays on your Record, whether it made you money or not."],
  ];
  const ends = [
    ["Each month it made you " + fee, `${fee} for that month`, "Charged once it's proven, never before."],
    ["Each month it didn't", "You don't pay for that month", "Hubris keeps working. Leave any time."],
  ];
  return `<section class="dm-guarantee" aria-labelledby="dm-g-h"><div class="hb-band dm-promise"><p class="ow-tag">Only when it pays</p>`
    + `<h1 class="dm-promise-t" id="dm-g-h">${money(PROMISE)}</h1>`
    + `<p class="dm-small">${money(`Your first ${fee} starts it. After that, a month that doesn't make you ${fee} on your own invoices costs you nothing.`)}</p></div>`
    + `<div class="dm-g-steps"><ol class="dm-time">${stops.map(([when, what, more], i) => `<li style="--i:${i}"><span class="dm-time-dot" aria-hidden="true"></span><p class="ow-tag">${esc(when)}</p><p class="dm-time-what">${money(what)}</p><p class="dm-small">${money(more)}</p></li>`).join("")}</ol>`
    + `<div class="dm-fork">${ends.map(([when, what, more], i) => `<div style="--i:${stops.length + i}"><p class="ow-tag">${money(when)}</p><p class="dm-time-what">${money(what)}</p><p class="dm-small">${money(more)}</p></div>`).join("")}</div></div></section>`;
}

// ── 7. The cost of waiting, from what they said: their own figure for a good account, by the week one sits quiet ──
function waitingBeat(view, ctx) {
  const line = fill(SCRIPT.waiting, scriptVars(ctx.answers, ctx.figures, ctx.who ?? {}));
  const a = ctx.answers ?? {};
  const worth = shownAnswer(byKey.get("worth"), a.worth), lost = said(a.lost);
  // their number divided by the weeks, and by the months, in a year, and nothing more
  const yearly = yearlyOf(a.worth);
  const week = yearly >= 52 ? usd(yearly * 100 / 52) : "", month = monthlyOf(a.worth);
  const first = ctx.who?.first ? `${ctx.who.first}, a` : "A";
  const told = [worth ? `You said a good account is worth ${worth} a year${week ? `: about ${month} a month, ${week} a week` : ""}.` : null, lost ? `The last one you lost without noticing: \u201c${lost}.\u201d` : null].filter(Boolean);
  const toldHtml = told.length ? `<div class="dm-told"><p class="ow-tag">You told us</p>${told.map((t) => `<p>${money(t)}</p>`).join("")}</div>` : "";
  // the two bars to one scale: the larger of their month and the fee is the full width
  const acct = yearly / 12, fee = FEE_CENTS / 100, top = Math.max(acct, fee), pct = (n) => `${Math.round(n / top * 1000) / 10}%`;
  // both bars drawn in one block, a week of one quiet account (12/52 of its month), so the blocks are counted alike
  const wk = (n) => `${Math.round(acct * 12 / 52 / n * 1000) / 10}%`;
  const bar = (k, label, value, n) => `<div class="dm-bar"><div class="dm-bar-k"><span>${label}</span><b>${value}</b></div><i class="is-${k}" style="width:${pct(n)};--wk:${wk(n)}"></i></div>`;
  return `<div class="dm-alone${week ? " is-wait" : ""}">`
    + (week ? `<p>${esc(first)} good account that sits quiet costs you about ${money(week)} a week.</p>${toldHtml}`
      + `<div class="dm-bars"><p class="dm-bar-note">Each block is about ${money(week)}: a week of one quiet account.</p>`
      + `${bar("acct", "One quiet account", money(`about ${month} a month`), acct)}${bar("fee", "Hubricon", `${usd(FEE_CENTS)} a month`, fee)}</div>`
      + (acct > fee ? `<p class="dm-wait-so">One quiet account costs you more than Hubricon does.</p>` : "")
      + (line ? `<p class="dm-alone-then">${esc(line)}</p>` : "") : (line ? `<p>${esc(line)}</p>` : "") + toldHtml)
    + `</div>`;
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
  const pic = order?.account && last?.lines?.length ? `<figure class="dm-after-pic" inert><figcaption class="dm-src"><span>What ${esc(order.account)} sees</span><span>On the sample file</span><span>An invented example</span></figcaption><div class="dm-after-or"><p class="dm-after-or-k">Your last order</p>`
    + `<ul>${last.lines.slice(0, 3).map((l) => `<li><span>${thumb(order, l.item)}${esc(l.name)}</span><span>${esc(String(l.qty))}</span></li>`).join("")}</ul>`
    + `<p class="dm-after-or-t"><span>Total</span><span class="ow-money">${esc(orderMoney(last.total))}</span></p><span class="dm-after-or-go">Repeat last order</span></div></figure>` : "";
  return `<section class="dm-close" aria-labelledby="dm-close-h"><div class="dm-close-copy"><p class="ow-tag">Let's set it up</p>`
    + `<h1 class="dm-h" id="dm-close-h">Welcome, ${esc(whoOf(c)).replace(/\.$/, "")}.</h1>`
    + `<p class="dm-pay-why">Your ordering page is ready the first time you sign in.</p>`
    + `<div class="dm-pay">${worth ? `<p class="dm-pay-worth">One good account is worth ${money(worth)} a year to you.</p>` : ""}<p class="dm-pay-k">On the link I texted you:</p><span class="dm-pay-btn">Pay ${usd(FEE_CENTS)} and start</span>`
    + `<ul class="dm-terms"><li><b>Today:</b> ${money(usd(FEE_CENTS))}. It starts everything.</li>`
    + `<li><b>After that:</b> ${money(usd(FEE_CENTS))} only for a month Hubris has made you ${money(usd(FEE_CENTS))}, on your own invoices.</li>`
    + `<li><b>A month it doesn't:</b> you don't pay for it. Cancel online.</li></ul></div></div>`
    + `<div class="dm-after"><p class="ow-tag">What happens after you press</p><p class="dm-after-h">Only your invoices are needed. We do it together, on this call.</p>`
    + `<ol class="dm-close-steps">${AFTER.map(([t, what], i) => `<li><span class="dm-n">${two(i + 1)}</span><div><p><b>${t}</b> ${what}</p>${i === 1 ? pic : ""}</div></li>`).join("")}</ol>`
    + `<p class="dm-after-end">Once your invoices are in, Hubris starts work, inside your rules.</p></div></section>`;
}

const BEAT = {
  open: treeBeat, listen: listenBeat,
  foundation: (v, c) => offerBeat(v, c, "foundation"), attack: (v, c) => offerBeat(v, c, "attack"), defense: (v, c) => offerBeat(v, c, "defense"),
  proof: (v, c) => offerBeat(v, c, "proof"), ai: (v, c) => offerBeat(v, c, "ai"),
  live: liveBeat, morning: morningBeat, price: priceBeat, guarantee: guaranteeBeat, waiting: waitingBeat, setup: setupBeat,
};

/** What the prospect sees at a screen; the ones that show the sample under the SAMPLE DATA tag. */
export function demoStage(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const v = ctx.view;
  const step = STEPS[b.step];
  return `<div class="is-viewing is-demo dm-stage" data-shows="${b.shows}" data-step="${step.key}" data-pos="${pos}">${SAMPLED.has(b.shows) ? sampleTag(v) : ""}${BEAT[b.shows](v, ctx)}</div>`;
}

const field = (d, v) => {
  const val = v == null ? "" : String(v);
  const kind = d.kind === "text" ? `type="text" maxlength="300"` : `type="text" inputmode="decimal" maxlength="12"`;
  return `<label class="dm-field"><span>${esc(d.label)}</span><input ${kind} name="${d.key}" value="${esc(val)}" data-answer title="${esc(d.q)}"></label>`;
};
const whoField = (p, v) => `<label class="dm-field"><span>${esc(p.label)}</span><input type="text" maxlength="${p.max}" name="${p.key}" value="${esc(v ?? "")}" data-who></label>`;

/** Hagen's window: the steps, the clock, the next line, who it is for, the discovery fields, and the figures' source. */
export function presenterStrip(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const steps = STEPS.map((s, i) => `<li class="dm-step${i === b.step ? " is-here" : ""}${i < b.step ? " is-done" : ""}"${i === b.step ? ' aria-current="step"' : ""}>`
    + `<span class="mono-n">${i + 1}</span>${esc(s.title)}${s.beats.length > 1 && i === b.step ? ` <span class="dm-beat">${b.beat + 1} of ${s.beats.length}</span>` : ""}</li>`).join("");
  const f = ctx.figures;
  const source = f ? (f.own ? "Their own file: the accounts on screen are theirs."
    : `No file from them: the accounts on screen are the sample's, an invented ${f.is ?? "distributor"}.`) : "No file yet.";
  return `<aside class="dm-strip" aria-label="Presenter">`
    + `<p class="ow-tag">DEMO · ${esc(whoOf(ctx))}${ctx.view.sample?.city ? ` · ${esc(ctx.view.sample.city)}` : ""}</p>`
    + `<ol class="dm-steps">${steps}</ol>`
    + `<p class="dm-left" data-left>${esc(ctx.left ?? "")}</p>`
    + `<p class="ow-tag">SAY</p><p class="dm-say" data-say>${esc(sayFor(pos, ctx.answers, f, ctx.who ?? {}))}</p>`
    // on the live order, a box for what they typed in the Meet's chat: paste it here and the shared window types it up
    + (b.shows === "live" ? `<label class="dm-field"><span>Their order, pasted from the chat</span><textarea data-live rows="4" maxlength="600">${esc(ctx.live ?? "")}</textarea></label>` : "")
    + `<div class="dm-nav"><button type="button" data-step-by="-1"${pos === 0 ? " disabled" : ""}>← Back</button><button type="button" data-step-by="1"${pos === BEATS.length - 1 ? " disabled" : ""}>Next →</button></div>`
    + (ctx.askWho ? `<form class="dm-form" data-prospect autocomplete="off"><p class="ow-tag">Who it's for</p>${PROSPECT.map((p) => whoField(p, ctx.who?.[p.key])).join("")}</form>` : "")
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
