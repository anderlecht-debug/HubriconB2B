/**
 * The demo's two windows (docs/history/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07,
 * Hubris as their forward-deployed engineer), as HTML strings, so hubricon.com/demo (assets/demo-app.js) and the
 * tests draw the same thing:
 *
 *   demoStage(pos, ctx)       what the prospect sees at a screen: their own workspace, in the look of an enterprise
 *                             workspace (the founder, 2026-12-18: "that's the type of UI we need to have ... It looks like
 *                             it wasn't made by AI"). A dark bar with the workspace's name and a tab for each thing opened
 *                             so far; under it a grey page of white cards on hairlines. The screens: the workspace, empty
 *                             (what the call covers); the same workspace filling with what they run on and the gaps they
 *                             name, in their words; keep what you have, as a system's own page; what Hubris checks once it
 *                             reads their records; one gap of theirs, as the list it becomes; then five pages of plain
 *                             documentation: what an engineer is, why they can trust it, the price, when they pay, and
 *                             getting started. No sample company on any of them (the founder, 2026-12-18: "if we just give
 *                             them a template ... we are doing exactly what the offer fights against"): a name or a figure
 *                             of an account shows only from the file they sent, and every other place says it fills from
 *                             their file
 *   presenterStrip(pos, ctx)  the presenter's window, not shared: the steps with the current one marked, the minutes
 *                             left, the line to say, what skeptics say here and the answer, who the demo is for, and
 *                             the discovery fields
 *   leftSay(pos, startedAt)   the minutes left in a step, as the strip says them
 *   hindsightStage(pos, ctx)  a screen beside the slides, not one of them (the hindsight test, docs/build/FDE.md): the
 *                             sample's file cut back 90 days, who the rules named then, and what each did after. Hagen
 *                             puts it on the shared window from the presenter when a prospect asks how Hubris knows;
 *                             the next arrow key takes it off. It never changes a slide or the slides' count, and it is
 *                             the one screen that shows the sample, under its SAMPLE DATA tag
 *
 * ctx: { view (lib/meet.js personalise of the trade's sample, for hindsight), answers, figures (lib/demo.js figuresFor),
 *        who (the prospect), left, saved, canSave (a booked Meet whose answers the Forest keeps), askWho (no booked
 *        Meet: the presenter asks who the demo is for) }
 * Nothing here reads a row of anyone's file: the figures are the totals and finds a site booking or a drop on the
 * Meet's file link kept.
 */
import { BEATS, BUILT, DISCOVERY, PROSPECT, STEPS, findsOf, heardFor, payLink, sayFor } from "./demo.js";
import { FEE_CENTS, MONTH_DECIDED_DAY } from "./forest.js";
import { HEARD as HEARD_KEYS, intentsIn } from "./own_intents.js";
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
// the presenter's own label names the sample when nobody is named; the shared window never does
const whoOf = (ctx) => ctx.who?.business ?? ctx.view.sample?.business ?? ctx.view.business;
const bizOf = (ctx) => ctx.who?.business ?? "Your business";
const sampleTag = (v) => `<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA${v.sample?.city ? ` · ${esc(v.sample.city)}` : ""}</p>`;
const byKey = new Map(DISCOVERY.map((d) => [d.key, d]));

// ── The workspace's parts: line icons on a 16 grid, drawn in the ink of where they sit; a square that holds one; a
// tag for a state; a row of a card. One blue, for what is theirs to act on and for money; everything else ink and grey. ──
const svg = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;
const ICON = {
  mark: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="5"/><path d="M22.5 18h6.5v11h6V18h6.5v28H35V35.5h-6V46h-6.5z" fill="currentColor" stroke="none"/></svg>',
  system: svg('<path d="M7 9a3 3 0 0 0 4 0l2-2a3 3 0 0 0-4-4l-1 1M9 7a3 3 0 0 0-4 0L3 9a3 3 0 0 0 4 4l1-1"/>'),
  customers: svg('<rect x="2" y="2" width="5" height="5"/><rect x="9" y="2" width="5" height="5"/><rect x="2" y="9" width="5" height="5"/><rect x="9" y="9" width="5" height="5"/>'),
  invoices: svg('<path d="M4 2h6l3 3v9H4z"/><path d="M6 8h5M6 11h5"/>'),
  items: svg('<path d="M2 5l6-3 6 3v6l-6 3-6-3z"/><path d="M2 5l6 3 6-3M8 8v6"/>'),
  bills: svg('<path d="M8 2v8M5 7l3 3 3-3M3 13h10"/>'),
  words: svg('<path d="M3 3h10v7H7l-3 3v-3H3z"/>'),
  list: svg('<path d="M6 4h8M6 8h8M6 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01"/>'),
  price: svg('<path d="M2 2h6l6 6-6 6-6-6z"/><circle cx="5.5" cy="5.5" r="1"/>'),
  quiet: svg('<circle cx="8" cy="8" r="6"/><path d="M8 5v3l2 1.5"/>'),
  late: svg('<rect x="2.5" y="3.5" width="11" height="10"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3M6 10l1.5 1.5L10.5 9"/>'),
  yours: svg('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>'),
  docs: svg('<path d="M3 2.5h7a3 3 0 0 1 3 3v8H6a3 3 0 0 1-3-3z"/><path d="M6 6h4M6 9h4"/>'),
  search: svg('<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>'),
  plus: svg('<path d="M8 3v10M3 8h10"/>'),
  check: svg('<path d="M3 8.5l3 3 7-7"/>'),
  back: svg('<path d="M10 3L5 8l5 5"/>'),
  next: svg('<path d="M6 3l5 5-5 5"/>'),
  clockback: svg('<path d="M2.5 8a5.5 5.5 0 1 0 1.8-4.1M2.5 3v3h3M8 5v3l2 1.5"/>'),
};
// each kind of thing keeps one colour wherever it shows, as the workspace gives each its own (BRAND.md v9); a place still
// to fill stays an outline
const HUE = { system: "navy", customers: "teal", invoices: "cerulean", items: "lime", bills: "indigo", words: "violet", list: "rose",
  price: "red", quiet: "gold", late: "orange", yours: "green", docs: "cerulean", clockback: "navy", check: "green" };
const ic = (name, tone = "") => {
  const t = tone === "ghost" ? tone : HUE[name] ?? tone;
  return `<span class="wk-ic${t ? ` is-${t}` : ""}" aria-hidden="true">${ICON[name]}</span>`;
};
const tag = (t, kind = "") => `<span class="wk-tag${kind ? ` is-${kind}` : ""}">${esc(t)}</span>`;
/** A row of a card: its square, a line in ink, a quieter line under it, and what sits at its right edge. */
const row = ({ icon, tone = "", t, sub = "", right = "", cls = "", attr = "" }) => `<li class="wk-row${cls ? ` ${cls}` : ""}"${attr ? ` ${attr}` : ""}>${ic(icon, tone)}<div class="wk-row-b"><p class="wk-row-t">${t}</p>${sub ? `<p class="wk-row-s">${sub}</p>` : ""}</div>${right}</li>`;
const label = (name, count = "", attr = "") => `<p class="wk-lbl"><span>${esc(name)}</span>${count !== "" ? `<span${attr ? ` ${attr}` : ""}>${count}</span>` : ""}</p>`;
const short = (s, n) => { const t = String(s ?? "").trim(); return t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, "")}…`; };
const quote = (s) => `\u201c${esc(said(s))}\u201d`;

// ── What their words become (lib/own_intents.js: plain word rules, no AI; the lists lib/own_propose.js proposes on their
// own file the first morning). Each of the three answers proposals read, with the first list its words ask for. ──
const WHEN = { day: "every morning", 1: "every Monday", 5: "every Friday" };
const HEARD_ORDER = ["gaps", "bend", "wish"];
export function heardLists(a = {}) {
  const taken = new Set();
  return HEARD_ORDER.filter((k) => HEARD_KEYS.includes(k)).map((k) => {
    const words = said(a[k]);
    const hit = words ? intentsIn(words).find((x) => !taken.has(x.intent.key)) : null;
    if (hit) taken.add(hit.intent.key);
    return { key: k, words, list: hit ? { name: hit.intent.list.name, asked: hit.intent.asked, why: hit.intent.why, when: WHEN[hit.intent.list.every] ?? "every week" } : null };
  });
}

// ── The bar along the top of every screen: the workspace, in the one blue, named for their business; a tab for each
// thing opened so far (what they run on, the checks, their list, the documentation), the one on screen marked; and at its
// right the screen's number between Back and Next, which a tap on a tablet presses (no arrow keys there). ──
const DOCS = [["fde", "How an engineer works"], ["trust", "Inside your rules"], ["price", "The price"], ["guarantee", "When you pay"], ["setup", "Getting started"]];
const DOC_KEYS = DOCS.map(([k]) => k);
const posOf = (shows) => BEATS.findIndex((b) => b.shows === shows);
function tabsOf(ctx) {
  const tool = said(ctx.answers?.tool);
  const mine = heardLists(ctx.answers).find((h) => h.list);
  return [
    { key: "systems", shows: ["takeover"], icon: "system", name: tool ? short(tool, 24) : "What you run on" },
    { key: "map", shows: ["map"], icon: "customers", name: "Your business" },
    { key: "checks", shows: ["checks"], icon: "yours", name: "Checks" },
    { key: "yours", shows: ["built"], icon: "list", name: mine ? mine.list.name : "Built your way" },
    { key: "docs", shows: DOC_KEYS, icon: "docs", name: "How it works" },
  ];
}
function barTop(pos, ctx, extra = null) {
  const b = BEATS[pos] ?? BEATS[0];
  const home = !extra && (b.shows === "open" || b.shows === "listen");
  const tabs = tabsOf(ctx).filter((t) => posOf(t.shows[0]) <= pos).map((t) => {
    const here = !extra && t.shows.includes(b.shows);
    return `<li class="wk-tab${here ? " is-here" : ""}"${here ? ' aria-current="page"' : ""}>${ic(t.icon)}<span>${esc(t.name)}</span></li>`;
  }).join("") + (extra ? `<li class="wk-tab is-here" aria-current="page">${ic(extra.icon)}<span>${esc(extra.name)}</span></li>` : "");
  return `<header class="wk-bar"><p class="wk-bar-ws${home ? " is-here" : ""}" data-said="who-bar">${ICON.mark}<b>${esc(bizOf(ctx))}</b><span>Workspace</span></p>`
    + `<ol class="wk-tabs" aria-label="Open in this workspace">${tabs}</ol>`
    + `<p class="wk-bar-n"><button type="button" class="wk-step" data-step-by="-1" aria-label="Back"${pos === 0 ? " disabled" : ""}>${ICON.back}</button>`
    + `<span><b>${two(pos + 1)}</b> / ${two(BEATS.length)}</span>`
    + `<button type="button" class="wk-step" data-step-by="1" aria-label="Next"${pos === BEATS.length - 1 ? " disabled" : ""}>${ICON.next}</button></p></header>`;
}

// ── 1 and 2. The workspace: empty when the call opens, with what the call covers; then filling with what they run on and
// the gaps they name, in their own words, as the presenter types them. Three columns: what it ties into, their gaps, and
// what Hubris checks once it reads their records. ──
const shownAnswer = (d, v) => {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (d.kind === "usd" && /^[\d,.]+$/.test(s)) return `$${Number(s.replace(/,/g, "")).toLocaleString("en-US")}`;
  return s;
};
const PLAN = ["What you run on today", "Where money slips through", "Why you can trust it, and check it", "The price, and your yes or no"];
// the records Hubris reads, as the owner names them (docs/build/FDE.md, the one data model)
const RECORDS = [
  ["customers", "Customers", "Every account, read from your invoices"],
  ["invoices", "Invoices", "Who bought what, at what price, and when it was paid"],
  ["items", "Items", "What you sell"],
  ["bills", "Supplier bills", "What it costs you"],
];
// what Hubris checks once it reads them: the problems research found (the training manual, section 3), then their own
export const CHECKS = [
  { key: "prices", kinds: ["stale_price"], icon: "price", t: "Prices behind your costs", reads: "Invoices, supplier bills",
    catches: "A customer still on old prices after your costs went up.", does: "Puts each one on a list, with this year's price beside it." },
  { key: "quiet", kinds: ["slipping", "lapsed"], icon: "quiet", t: "Customers going quiet", reads: "Invoices",
    catches: "A regular whose next order is late for them.", does: "Puts them on a list while there's time to call." },
  { key: "late", kinds: ["slow_payer"], icon: "late", t: "Late invoices", reads: "Invoices",
    catches: "An invoice past its terms, and what it ties up.", does: "Puts them on one list, oldest first, with what each ties up." },
];
const GAP_KEYS = ["gaps", "bend", "prices", "quiet", "late", "wish"];
const FILE_TAG = "Fills from your file";

function homeBeat(view, ctx, { live }) {
  const a = ctx.answers ?? {};
  const has = (k) => shownAnswer(byKey.get(k), a[k]);
  // the next question to ask: the first, in the talk's order, nobody has typed an answer to
  const next = live ? DISCOVERY.find((d) => !has(d.key))?.key ?? null : null;
  const own = ctx.figures?.own ? ctx.figures : null;
  const biz = bizOf(ctx);
  const ask = (k) => `<span class="wk-q">${esc(byKey.get(k).q)}</span>`;

  // what it ties into: what they run on, kept; their accounts; then the records it reads
  const tool = has("tool"), cost = has("toolMonthly"), accounts = has("accounts"), worth = has("worth");
  const toolRow = row({ icon: "system", tone: tool ? "ink" : "ghost", cls: !tool && next === "tool" ? "is-next" : "", attr: 'data-said="tool"',
    t: tool ? esc(tool) : live && next === "tool" ? ask("tool") : "What you run on today",
    sub: tool ? (cost ? `${money(`${cost} a month`)}. You keep it.` : next === "toolMonthly" ? ask("toolMonthly") : "You keep it. Nothing to switch off.") : "You keep it. Nothing to switch off.",
    right: tool ? tag("You keep it", "ink") : "" });
  const acctRow = live ? row({ icon: "customers", tone: accounts ? "ink" : "ghost", cls: next === "accounts" || (accounts && next === "worth") ? "is-next" : "", attr: 'data-said="accounts"',
    t: accounts ? `${esc(accounts)} active accounts` : next === "accounts" ? ask("accounts") : "Active accounts",
    sub: worth ? `A good account is worth ${money(worth)} a year to you.` : accounts && next === "worth" ? ask("worth") : "",
    right: accounts ? tag("Heard", "blue") : "" }) : "";
  const records = RECORDS.map(([icon, t, sub]) => row({ icon, t: esc(t), sub: esc(sub),
    right: own && icon === "customers" && Number.isInteger(own.accounts) ? tag(`${own.accounts} in your file`, "ink") : tag(own ? "In the file you sent" : FILE_TAG, "line") })).join("");

  // their gaps, in their words: a row each, said back as said; the one being asked marked, the ones to come quiet
  const heard = GAP_KEYS.filter(has).length;
  const gapRows = GAP_KEYS.map((k) => {
    const d = byKey.get(k), v = has(k);
    const state = v ? "is-said" : k === next ? "is-next" : live ? "is-later" : "is-later";
    return row({ icon: "words", tone: v ? "blue" : "ghost", cls: state, attr: `data-said="${k}"`,
      t: v ? quote(v) : k === next ? ask(k) : esc(d.label),
      sub: v || k === next ? esc(d.label) : "",
      right: v ? tag("Heard", "blue") : k === next ? tag("Asking", "line") : "" });
  }).join("");
  const worry = has("ai");
  const worryCard = live ? `<div class="wk-sub">${label("What worries you about AI")}<ul class="wk-card">${row({ icon: "words", tone: worry ? "blue" : "ghost", cls: worry ? "is-said" : next === "ai" ? "is-next" : "is-later", attr: 'data-said="ai"',
    t: worry ? quote(worry) : next === "ai" ? ask("ai") : "We'll ask", sub: worry ? "Answered on this call, before the price." : "", right: worry ? tag("Heard", "blue") : "" })}</ul></div>` : "";

  // what Hubris checks: the three research found, then their own
  const checkRows = CHECKS.map((c) => row({ icon: c.icon, tone: "ink", t: esc(c.t), sub: esc(c.catches) })).join("")
    + row({ icon: "list", tone: "ink", t: esc(BUILT.find((r) => r.key === "ai").title), sub: "Your own lists, from what you tell us and what your customers buy." });

  const plan = live ? "" : `<ol class="wk-plan" aria-label="On this call">${PLAN.map((t, i) => `<li><span class="wk-n">${i + 1}</span>${esc(t)}</li>`).join("")}</ol>`;
  return `<section class="wk-home${live ? " dm-board" : ""}" aria-labelledby="wk-home-h">`
    + `<div class="wk-hero"><h1 class="wk-hero-n" id="wk-home-h" data-said="who-hero"><span class="wk-hero-m" aria-hidden="true">${esc(biz.trim()[0]?.toUpperCase() ?? "")}</span>${esc(biz)}</h1>`
    + `<p class="wk-ask" aria-hidden="true">${ICON.search}<span>Ask in your own words</span></p>`
    + `<p class="wk-hero-s">${live ? "Built around you, from your files and your words." : "Nothing is built yet. It gets built around you, from your files and your words."}</p>${plan}</div>`
    + `<div class="wk-cols">`
    + `<div class="wk-col">${label("What it ties into", own ? "Your file is in" : "Nothing to switch off")}<ul class="wk-card">${toolRow}${acctRow}${records}</ul></div>`
    + `<div class="wk-col">${label("Your gaps, in your words", `${heard} heard`, 'data-said="heard-n"')}<ul class="wk-card">${gapRows}</ul>${worryCard}</div>`
    + `<div class="wk-col">${label("What Hubris checks", own ? "On the file you sent" : "On your file")}<ul class="wk-card">${checkRows}</ul></div>`
    + `</div></section>`;
}

// ── 3. Keep what you have (the founder, 2026-12-18: the takeover pitch, "talk about what they currently have ... give
// them the reason why ours is better"). We never say their software is bad (docs/foundation/COMPANY.md): it keeps the
// books; what it leaves is the watching, and that is what we take over. Drawn as the page of one thing in the workspace:
// what they run on, by name when they said it, kept; beside it what Hubricon adds, and the records it reads. ──
export const KEEP = [
  ["Keeps your books and sends your invoices.", "Reads them, so you don't have to."],
  ["Prices change when somebody remembers.", "Every customer's prices checked against your costs."],
  ["A customer who stops ordering gets noticed late.", "On your list while it's slipping, in time to call."],
  ["Late invoices get chased when somebody has a minute.", "Every late invoice on one list, oldest first."],
  ["Anything new means a bigger plan, or a consultant.", "Say it in your own words, and it's built for you. No add-ons."],
];
const crumbs = (...parts) => `<p class="wk-crumbs">${parts.map((p, i) => (i === parts.length - 1 ? `<b>${esc(p)}</b>` : `<span>${esc(p)}</span>`)).join('<i aria-hidden="true">/</i>')}</p>`;
const pageHead = ({ id, icon, tone = "ink", h, sub = "", state = "" }) => `<div class="wk-oh">${ic(icon, tone)}<div><h1 class="wk-h" id="${id}">${h}</h1>${sub ? `<p class="wk-oh-s">${sub}</p>` : ""}</div>${state}</div>`;
const toldCard = (pairs) => (pairs.length ? `<div class="wk-panel">${label("What you told us")}<ul class="wk-card">${pairs.map(([k, t]) => row({ icon: "words", tone: "blue", t: quote(t), sub: esc(k) })).join("")}</ul></div>` : "");
function takeoverBeat(view, ctx) {
  const a = ctx.answers ?? {};
  const tool = said(a.tool), cost = shownAnswer(byKey.get("toolMonthly"), a.toolMonthly);
  const theirs = ["gaps", "bend"].map((k) => [byKey.get(k).label, said(a[k])]).filter(([, t]) => t);
  const rows = KEEP.map(([t, u]) => `<tr><td>${esc(t)}</td><td>${ic("check", "blue")}<span>${money(u)}</span></td></tr>`).join("");
  return `<section class="wk-page" aria-labelledby="wk-keep-h">${crumbs(bizOf(ctx), "What you run on", tool || "Today")}`
    + pageHead({ id: "wk-keep-h", icon: "system", h: `Keep ${esc(tool || "what you run on")}. We take on what it leaves you doing by hand.`,
      sub: cost ? `${money(`${cost} a month`)} today. That doesn't change.` : "", state: tag("You keep it", "ink") })
    + `<div class="wk-two is-wide"><div class="wk-panel">`
    + `<table class="wk-table is-keep"><thead><tr><th scope="col">${esc(tool || "What you have today")}</th><th scope="col">What Hubricon adds</th></tr></thead><tbody>${rows}</tbody></table></div>`
    + `<div class="wk-stack">${toldCard(theirs)}<div class="wk-panel">${label("What Hubris reads", "The exports you already have")}`
    + `<ul class="wk-card">${RECORDS.map(([icon, t, sub]) => row({ icon, t: esc(t), sub: esc(sub) })).join("")}</ul></div></div></div>`
    + `<p class="wk-foot"><b>Nothing to switch off.</b> Nothing to retype. We read the exports you already have.</p></section>`;
}

// ── 4. What Hubris checks, once it reads their records: the problems research found (prices behind costs, a customer
// going quiet, invoices paid late), each a check with what it reads, what it catches and what Hubris does about it; never
// a ready-made app with a sample company in it. What they said about each sits under its name. What it found shows only
// from the file they sent; without one the place for it says so. ──
const LABEL = { slipping: "Slipping", lapsed: "Gone quiet", stale_price: "On old prices", slow_payer: "Pays late" };
// the founder, 2026-12-19, on the decision card: "Only what owners name or keep". Hubris makes no move of its own: what a
// check catches becomes a list the owner keeps, and what is done about it is theirs
export const CATCH = [
  ["It goes on a list.", "With what it saw in your invoices, so you can check it."],
  ["You keep the list with a tap.", "Or take it out. Keeping it sends nothing."],
  ["You decide what to do.", "Call them, change the price, or leave it. Hubris doesn't write to your customers on its own."],
];
function checksBeat(view, ctx) {
  const a = ctx.answers ?? {};
  const own = ctx.figures?.own ? ctx.figures : null;
  const found = (c) => (own ? findsOf(own, c.kinds, 9) : []);
  const rows = CHECKS.map((c) => {
    const n = found(c).length, words = said(a[c.key]);
    return `<tr><th scope="row"><div class="wk-th">${ic(c.icon, "ink")}<span><b>${esc(c.t)}</b>${words ? `<span class="wk-table-s">You said: ${quote(words)}</span>` : ""}</span></div></th>`
      + `<td data-k="It reads">${esc(c.reads)}</td><td data-k="It catches">${esc(c.catches)}</td><td data-k="You get">${esc(c.does)}</td>`
      + `<td class="is-state">${own ? tag(n ? `${n} found` : "None found", n ? "blue" : "line") : tag("Runs on your file", "line")}</td></tr>`;
  }).join("");
  const all = own ? CHECKS.flatMap((c) => found(c).slice(0, 2)) : [];
  const finds = all.length
    ? `<div class="wk-panel">${label("Found in the file you sent", `${all.length} shown`)}<div class="wk-card"><ul>${all.map((x) => row({ icon: CHECKS.find((c) => c.kinds.includes(x.kind)).icon, tone: "blue", t: `${esc(x.who)} ${tag(LABEL[x.kind] ?? "", "line")}`, sub: money(x.detail ?? "") })).join("")}</ul>`
      + `<p class="wk-acts" aria-hidden="true"><span class="wk-btn is-go">Keep this list</span><span class="wk-btn">Take it out</span><span class="wk-acts-k">Keeping it sends nothing.</span></p></div></div>`
    : `<div class="wk-panel">${label("What it finds", own ? "In the file you sent" : "From your file")}<div class="wk-card wk-empty">${ic("invoices", "ghost")}<p><b>${own ? "Nothing caught in the file you sent." : "Nothing to show yet."}</b> ${own ? "The checks run again on every file you send." : "This fills from your own invoices, never from a sample."}</p></div></div>`;
  return `<section class="wk-page" aria-labelledby="wk-checks-h">${crumbs(bizOf(ctx), "Checks")}`
    + pageHead({ id: "wk-checks-h", icon: "yours", h: "Where money slips, and what Hubris checks for.",
      sub: "Costs went up. Orders slowed. Nobody has time to watch every customer, so Hubris does, on your own files.", state: tag(own ? "Run on the file you sent" : "Runs on your file", own ? "blue" : "line") })
    + `<div class="wk-panel"><table class="wk-table is-checks"><thead><tr><th scope="col">Check</th><th scope="col">It reads</th><th scope="col">It catches</th><th scope="col">What you get</th><th scope="col"><span class="wk-vh">State</span></th></tr></thead><tbody>${rows}</tbody></table></div>`
    + `<div class="wk-two"><div class="wk-panel">${label("When a check catches one")}${steps(CATCH)}</div>`
    + `<div class="wk-stack">${finds}</div></div></section>`;
}

// ── 5. One gap of theirs, built their way: what they said they do by hand, and the list it becomes, by the same word
// rules that propose it on their own file the first morning (lib/own_intents.js, lib/own_propose.js). Its rows are
// theirs, so they fill from their file. Kept with a tap; a list sends nothing (docs/build/FDE.md). ──
export const BUILD_STEPS = [
  ["You say it.", "In your own words, the way you'd tell a person."],
  ["Hubris builds the list.", "From your own invoices. You never have to touch AI yourself."],
  ["You keep it with a tap.", "Ready your first morning. Change it or take it out any time."],
];
function builtBeat(view, ctx) {
  const lists = heardLists(ctx.answers);
  const at = lists.find((h) => h.list) ?? lists.find((h) => h.words) ?? null;
  const mine = at?.list ?? null;
  const title = mine?.name ?? BUILT.find((r) => r.key === "ai").title;
  const side = lists.map((h) => `<li class="wk-side-i${h === at ? " is-here" : ""}"${h === at ? ' aria-current="true"' : ""}>${ic(h.list ? "list" : "words", h.list ? "blue" : "ghost")}<div><p class="wk-side-t">${h.words ? quote(short(h.words, 64)) : esc(byKey.get(h.key).label)}</p>`
    + `<p class="wk-side-s">${h.list ? `Becomes: ${esc(h.list.name)}` : h.words ? "Heard" : "Not asked yet"}</p></div></li>`).join("");
  const kv = [
    ["You said", at?.words ? quote(at.words) : "Whatever you do by hand today."],
    ["It becomes", mine ? `<b>${esc(mine.name)}.</b> ${esc(mine.asked)}` : "A list of your own, named in your words."],
    ["It reads", mine ? esc(mine.why) : "Your own invoices, and what your customers buy."],
    ["It shows", mine ? `On your screen ${esc(mine.when)}.` : "On your screen, on the day you pick."],
    ["It sends", "Nothing. A list sends nothing and charges nothing."],
  ];
  const blank = Array.from({ length: 4 }, () => `<tr><td>${esc(FILE_TAG)}</td><td aria-hidden="true">·</td></tr>`).join("");
  return `<section class="wk-split" aria-labelledby="wk-built-h"><aside class="wk-side">${label("Your words", `${lists.filter((h) => h.words).length} heard`)}<ul>${side}</ul>`
    + `<p class="wk-side-more">Need more? Ask in your own words.</p></aside>`
    + `<div class="wk-page">${crumbs(bizOf(ctx), "Yours", title)}`
    + pageHead({ id: "wk-built-h", icon: "list", tone: "blue", h: esc(title), sub: mine ? `A list, from what you said. It's yours to keep, change or take out.` : "Whatever you do by hand today, Hubris turns into a list, from your own invoices.", state: tag("Ready your first morning", "blue") })
    + `<ol class="wk-cells is-steps">${BUILD_STEPS.map(([t, w], i) => `<li${i === 0 && at?.words ? ' class="is-done"' : ""}><span class="wk-n">${i === 0 && at?.words ? ICON.check : i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}</ol>`
    + `<div class="wk-two"><div class="wk-panel">${label("How it works", "In plain words")}<dl class="wk-card wk-kv">${kv.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl></div>`
    + `<div class="wk-panel">${label("The list", FILE_TAG)}<div class="wk-card"><table class="wk-table is-blank"><thead><tr><th scope="col">Customer</th><th scope="col">What it found</th></tr></thead><tbody>${blank}</tbody></table>`
    + `<p class="wk-acts" aria-hidden="true"><span class="wk-btn is-go">Keep</span><span class="wk-btn">Take it out</span><span class="wk-acts-k">Keeping it sends nothing.</span></p></div></div></div></div></section>`;
}

// ── 4. Their business, mapped: the black box opened (the founder, 2026-12-20: "a look into the black box for the
// customer. It's going to be them seeing the ontology"). The kinds of thing Hubris maps a business into and how they
// connect, as lib/ontology.js has them (THINGS, LINKS; lib/demo.test.mjs holds the two together), each with its count
// from their own file, or what file fills it. Then what gets built on it (they say it, no menu), and why every
// business Hubris reads makes it better for the next ("how our alpha helps them with their alpha"). Counts only from
// their file (lib/book.js mapOf), never a sample's. ──
export const MAP_NODES = [
  { kind: "customer", name: "Customers", icon: "customers", x: 90, y: 112, from: "invoices" },
  { kind: "order", name: "Orders", icon: "invoices", x: 270, y: 38, from: "invoices" },
  { kind: "price", name: "Prices", icon: "price", x: 270, y: 112, from: "invoices" },
  { kind: "payment", name: "Payments", icon: "late", x: 270, y: 186, from: "paid dates" },
  { kind: "order_line", name: "Invoice lines", icon: "list", x: 450, y: 38, from: "invoices" },
  { kind: "item", name: "Items", icon: "items", x: 630, y: 112, from: "invoices" },
  { kind: "supplier_bill", name: "Supplier bills", icon: "bills", x: 450, y: 186, from: "supplier bills" },
  { kind: "supplier", name: "Suppliers", icon: "system", x: 630, y: 186, from: "supplier bills" },
];
// each a link of lib/ontology.js LINKS, by its name there, read from its first end
export const MAP_LINKS = [
  ["places", "customer", "order"], ["pays", "customer", "price"], ["paid", "customer", "payment"], ["has_line", "order", "order_line"],
  ["line_item", "order_line", "item"], ["price_item", "price", "item"], ["bill_item", "supplier_bill", "item"],
  ["sent", "supplier", "supplier_bill"],
];
export const MAP_BUILT = [
  ["You say what you want.", "In your own words, the way you'd tell a person. There's no menu of features to pick from."],
  ["It's built on your map.", "A list, a screen, a form: around your own customers, items and prices."],
  ["You keep it with a tap.", "Change it or take it out any time."],
];
export const MAP_BETTER = "Hubris learns how each business's files are laid out, so it reads the next one with fewer questions. What it learns is the layout, never what's in your files: your data is never sold, and no other business ever sees it.";
function mapDrawing(m) {
  const at = Object.fromEntries(MAP_NODES.map((x) => [x.kind, x]));
  const lines = MAP_LINKS.map(([, a, b]) => { const p = at[a], q = at[b], live = Boolean(m?.[a] && m?.[b]); return `<path d="M${p.x} ${p.y}L${q.x} ${q.y}" class="wk-map-l${live ? " is-live" : ""}"/>`; }).join("");
  const nodes = MAP_NODES.map((x) => {
    const n = m?.[x.kind];
    return `<g class="wk-map-n${n ? " is-live" : ""}" transform="translate(${x.x - 72} ${x.y - 24})"><rect class="wk-map-b" width="144" height="48" rx="6"/><rect width="144" height="48" rx="6"/>`
      + `<text x="72" y="${n ? 21 : 29}" class="wk-map-t">${esc(x.name)}</text>${n ? `<text x="72" y="38" class="wk-map-c">${esc(Number(n).toLocaleString("en-US"))}</text>` : ""}</g>`;
  }).join("");
  return `<svg class="wk-map" viewBox="0 0 720 224" role="img" aria-label="How your business connects: customers, orders, prices, payments, invoice lines, items, supplier bills and suppliers">${lines}${nodes}</svg>`;
}
function mapBeat(view, ctx) {
  const m = ctx.figures?.own && ctx.figures?.map?.customer ? ctx.figures.map : null;
  const gap = said(ctx.answers?.gaps);
  const kinds = MAP_NODES.map((x) => row({ icon: x.icon, tone: m?.[x.kind] ? "" : "ghost", t: esc(x.name),
    sub: m?.[x.kind] ? `From the file you sent` : x.from === "invoices" ? esc(FILE_TAG) : `Fills from your ${esc(x.from)}`,
    right: m?.[x.kind] ? `<span class="wk-num">${esc(Number(m[x.kind]).toLocaleString("en-US"))}</span>` : "" })).join("");
  const span = m?.first && m?.last ? ` · ${esc(daySaid(m.first))} to ${esc(daySaid(m.last))}` : "";
  return `<section class="wk-page" aria-labelledby="wk-map-h">${crumbs(bizOf(ctx), "Your business")}`
    + pageHead({ id: "wk-map-h", icon: "customers", h: "Your business, mapped.",
      sub: "Your files, laid out the way your business really works: who buys what, at what price, and when they pay. Everything Hubris builds for you is built on this.",
      state: tag(m ? "From the file you sent" : FILE_TAG, m ? "blue" : "line") })
    + `<div class="wk-panel">${label("How it connects", m ? `Your file${span}` : "Fills from your file")}<div class="wk-card wk-map-card">${mapDrawing(m)}</div></div>`
    + `<div class="wk-two is-wide"><div class="wk-panel">${label("What gets built on it")}${steps(MAP_BUILT)}`
    + (gap ? `<div class="wk-told">${label("You said")}<p>${quote(gap)}</p></div>` : "")
    + `<p class="wk-callout"><b>Every business makes it better.</b> ${esc(MAP_BETTER)}</p></div>`
    + `<div class="wk-panel">${label("What's in it", m ? "Counted in your file" : "")}<ul class="wk-card">${kinds}</ul></div></div></section>`;
}

// ── 6 to 10. Plain documentation, as a product's own: the pages down the left, the one on screen marked; a title, one
// line under it, and the page. What an engineer is; why they can trust it; the price; when they pay; getting started. ──
function docPage(shows, ctx, { h, lede, body, src = "" }) {
  const groups = [["How it works", DOCS.slice(0, 2)], ["The offer", DOCS.slice(2)]];
  const nav = groups.map(([g, items]) => `<p class="wk-lbl"><span>${esc(g)}</span></p><ul>${items.map(([k, t]) => `<li class="wk-doc-i${k === shows ? " is-here" : ""}"${k === shows ? ' aria-current="page"' : ""}>${esc(t)}</li>`).join("")}</ul>`).join("");
  const name = DOCS.find(([k]) => k === shows)[1];
  return `<section class="wk-split is-doc" aria-labelledby="wk-doc-h"><nav class="wk-side wk-doc-nav" aria-label="Documentation">${nav}</nav>`
    + `<article class="wk-doc">${crumbs("How it works", name)}<h1 class="wk-doc-h" id="wk-doc-h">${h}</h1><p class="wk-doc-lede">${lede}</p>${src ? `<p class="wk-doc-src">${esc(src)}</p>` : ""}${body}</article></section>`;
}

// what an engineer is, said plainly (the founder, 2026-12-12: "Explain what an FDE is to them on one page"; 2026-12-18:
// the model the biggest companies buy, with an AI engineer in place of a person). One product drawn out to many
// customers, against many things drawn in to one customer.
const ONE_TO_MANY = '<svg class="wk-fde-svg" viewBox="0 0 220 90" aria-hidden="true"><rect x="8" y="33" width="34" height="24" rx="2" class="is-one"/>'
  + [0, 1, 2, 3, 4].map((i) => `<path d="M44 45L${150} ${9 + i * 18}" class="is-line"/><circle cx="160" cy="${9 + i * 18}" r="6" class="is-dot"/><circle cx="184" cy="${9 + i * 18}" r="6" class="is-dot"/><circle cx="208" cy="${9 + i * 18}" r="6" class="is-dot"/>`).join("") + "</svg>";
const MANY_TO_ONE = '<svg class="wk-fde-svg" viewBox="0 0 220 90" aria-hidden="true">'
  + [0, 1, 2, 3, 4].map((i) => `<rect x="${8 + (i % 2) * 22}" y="${4 + i * 17}" width="${30 + (i * 7) % 20}" height="12" rx="2" class="is-part"/><path d="M${44 + (i * 7) % 20} ${10 + i * 17}L166 45" class="is-line"/>`).join("")
  + '<circle cx="186" cy="45" r="24" class="is-you"/><text x="186" y="50" class="is-you-t">You</text></svg>';
// what the engineer does, in three steps
export const FDE_STEPS = [
  ["Reads your invoices.", "Your customers, what they buy, what they pay, and when."],
  ["Finds what's slipping.", "Prices behind your costs, customers gone quiet, invoices paid late."],
  ["Puts it on a list for you.", "Ready on your screen, yours to keep. What to do about it is your call."],
];
const steps = (list) => `<ol class="wk-rows">${list.map(([t, w], i) => `<li><span class="wk-n">${i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}</ol>`;
function fdeBeat(view, ctx) {
  return docPage("fde", ctx, { h: "How a forward-deployed engineer works",
    lede: "The biggest companies get an engineer sent in, to work inside the business and build what it needs. Now you can have one.",
    body: `<div class="wk-cells is-vs"><div><p class="wk-lbl"><span>A software company</span></p>${ONE_TO_MANY}<p class="wk-vs-t">One program, for thousands of customers.</p><p class="wk-vs-s">You learn its screens, and bend your business to fit them.</p></div>`
      + `<div class="is-you"><p class="wk-lbl"><span>Your engineer</span></p>${MANY_TO_ONE}<p class="wk-vs-t">One customer: you.</p><p class="wk-vs-s">It learns how you run, and fits itself to you.</p></div></div>`
      + `<h2 class="wk-doc-h2">What your engineer does</h2>${steps(FDE_STEPS)}`
      + `<p class="wk-callout"><b>Ours is AI, so a business your size can have one.</b> It&#39;s called Hubris.</p>` });
}

// why they can trust it (the founder, 2026-12-18: "They're skeptical of AI, very"). Their own worry, said back when they
// said one in discovery; then the four answers to it, each true today (your-data.html; lists kept or taken out by the
// owner, the founder's card of 2026-12-19; each row's own reason), and the survey that says they are not alone (the
// training manual, section 3.5)
export const TRUST = [
  ["You decide.", "What it finds comes to you as a list to keep or take out. It doesn't write to your customers on its own."],
  ["It shows its work.", "Every row says what it saw in your invoices, so you can check it."],
  ["Your information stays yours.", "Never sold, and no other business ever sees it. It makes Hubris better for everyone. Take it with you, or have it deleted, any day."],
  ["You always have a person.", "Our team runs your calls and answers when you write."],
];
export const TRUST_SOURCE = "Bluevine small business survey, April 2026";
function trustBeat(view, ctx) {
  const worry = said(ctx.answers?.ai);
  return docPage("trust", ctx, { h: "How Hubris works inside your rules",
    lede: "78% of owners don&#39;t trust AI to work on its own. <b>Neither do we.</b>", src: TRUST_SOURCE,
    body: (worry ? `<div class="wk-told">${label("What you told us")}<p>${quote(worry)}</p></div>` : "")
      + `<h2 class="wk-doc-h2">Four rules it never breaks</h2>${steps(TRUST)}`
      + `<p class="wk-callout"><b>So it never works on its own.</b> It works for you, inside your rules.</p>` });
}

// what they said a good account is worth a year, by the month: their number over twelve, and nothing more
const yearlyOf = (w) => (/^[\d,.]+$/.test(String(w ?? "").trim()) ? Number(String(w).replace(/,/g, "")) : 0);
const monthlyOf = (w) => (yearlyOf(w) >= 12 ? usd(yearlyOf(w) * 100 / 12) : "");
const COUNT_SAID = ["none", "one", "two", "three", "four", "five", "six"];
function priceBeat(view, ctx) {
  const all = `All ${COUNT_SAID[BUILT.length] ?? BUILT.length}`;
  const list = BUILT.map((r) => `<li><span class="wk-n">${r.n}</span><p><b>${esc(r.title)}.</b> ${esc(r.line)}</p></li>`).join("");
  // what they said a good account is worth, beside the price: their own figures, nothing added up
  const month = monthlyOf(ctx.answers?.worth);
  // their own figure is set against the price only when theirs is the larger
  const less = yearlyOf(ctx.answers?.worth) / 12 > FEE_CENTS / 100;
  return docPage("price", ctx, { h: "The price",
    lede: less ? `${all}, for less than one good account pays you.` : "Everything Hubris does, for one price.",
    body: `<div class="wk-two is-price"><div><h2 class="wk-doc-h2">Everything Hubris does for you</h2><ol class="wk-rows">${list}</ol></div>`
      + `<div class="wk-panel wk-fee">${label("Your price")}<div class="wk-card"><p class="wk-fee-v">${money(usd(FEE_CENTS))}<span>a month, for ${all.toLowerCase()}</span></p>`
      + `<p class="wk-fee-back">${money(PROMISE)} Cancel online.</p>`
      + (month ? `<dl class="wk-kv is-nums"><div><dt>You said one good account pays you</dt><dd>${money(month)} a month</dd></div><div><dt>Hubricon costs</dt><dd>${money(`${usd(FEE_CENTS)} a month`)}</dd></div></dl>`
        // their month less the price, said only when theirs is the larger: arithmetic on their own figure, nothing more
        + (less ? `<p class="wk-fee-net">One good account covers Hubricon, with about ${money(usd(yearlyOf(ctx.answers?.worth) * 100 / 12 - FEE_CENTS))} a month over.</p>` : "") : "")
      + `</div></div></div>` });
}

// when they pay, said as the reason to start now: the terms are the incentive, and nothing else is promised (the founder,
// 2026-12-18, on the decision card: "Our terms are the incentive"; 2026-12-12: "they don't pay that month unless we do it.
// We keep working for them no matter what ... We don't give them money back ... They will never pay again. If we never
// made them that money"): the first month starts it, and each month after is paid only once it is proven
function guaranteeBeat(view, ctx) {
  const fee = usd(FEE_CENTS);
  const rows = [
    ["Today", `${fee} starts it`, "It pays for your first month. Your card is saved."],
    ["Every month after", "We keep working for you, no matter what", "Your lists, and whatever you ask for. What they bring you is counted on your own invoices, bills and bank statement."],
    [`That month brought you ${fee} in sales or savings`, `You pay ${fee} for it`, "Charged once, the day it's proven."],
    ["It didn't", "You don't pay for it, ever", `Decided by day ${MONTH_DECIDED_DAY} at the latest. We keep working, and your card isn't charged again until a month brings you ${fee} in sales or savings.`],
  ];
  return docPage("guarantee", ctx, { h: "When you pay",
    lede: "The terms are why it&#39;s an easy yes.",
    body: `<p class="wk-callout is-promise">${money(PROMISE)}</p>`
      + `<table class="wk-table is-terms"><thead><tr><th scope="col">When</th><th scope="col">What happens</th><th scope="col">In full</th></tr></thead><tbody>${rows.map(([when, what, more]) => `<tr><th scope="row">${money(when)}</th><td><b>${money(what)}</b></td><td>${money(more)}</td></tr>`).join("")}</tbody></table>`
      + `<p class="wk-doc-p"><b>We keep working for you no matter what.</b> No contract: cancel online any time, and take everything with you.</p>` });
}

// the close: the button, with their own figure over it, and what happens once it's pressed. Only the invoices are needed
// at the close, so they are the one step shown, with what Hubris does with them
const AFTER = [
  ["Your invoices, on this call.", "Send your invoice export. It's read in seconds."],
  ["Your first morning.", "The customers going quiet, the prices behind your costs and the late invoices, each on a list, ready to keep."],
];
function setupBeat(view, ctx) {
  const worth = shownAnswer(byKey.get("worth"), ctx.answers?.worth);
  const fee = money(usd(FEE_CENTS));
  return docPage("setup", ctx, { h: `Welcome, ${esc(bizOf(ctx)).replace(/\.$/, "")}.`,
    lede: "You keep everything you run on today. Nothing to switch off.",
    body: `<div class="wk-two is-price"><div class="wk-panel wk-pay">${label("Start")}<div class="wk-card">${worth ? `<p class="wk-pay-worth">One good account is worth ${money(worth)} a year to you.</p>` : ""}`
      + `<p class="wk-pay-k">On the link I just sent you:</p><p aria-hidden="true"><span class="wk-btn is-go is-big">Pay ${usd(FEE_CENTS)} and start</span></p>`
      + `<ul class="wk-terms"><li><b>Today:</b> ${fee}. It starts it, and pays for your first month.</li>`
      + `<li><b>Every month after:</b> ${fee}, only for a month that's brought you ${fee} in sales or savings. We keep working either way.</li>`
      + `<li><b>Cancel online,</b> any time.</li></ul></div></div>`
      + `<div><h2 class="wk-doc-h2">What happens after you press</h2><p class="wk-doc-p">Only your invoices are needed. We do it together, on this call.</p>${steps(AFTER)}`
      + `<p class="wk-callout">What Hubris finds comes to you as a list. You decide what&#39;s done.</p></div></div>` });
}

const BEAT = {
  open: (v, c) => homeBeat(v, c, { live: false }), listen: (v, c) => homeBeat(v, c, { live: true }),
  takeover: takeoverBeat, map: mapBeat, checks: checksBeat, built: builtBeat,
  fde: fdeBeat, trust: trustBeat, price: priceBeat, guarantee: guaranteeBeat, setup: setupBeat,
};

/** What the prospect sees at a screen: their workspace's bar, and the screen under it. */
export function demoStage(pos, ctx) {
  if (!BEATS[pos]) pos = 0;
  const b = BEATS[pos];
  const step = STEPS[b.step];
  return `<div class="is-viewing is-demo dm-stage wk" data-shows="${b.shows}" data-step="${step.key}" data-pos="${pos}">${barTop(pos, ctx)}<main class="wk-main">${BEAT[b.shows](ctx.view, ctx)}</main></div>`;
}

// ── Beside the slides: hindsight on the sample's file (the hindsight test, 2026-12-13, docs/build/FDE.md). The file as it
// stood 90 days before its last day, the rules run on it, and what the file shows after: who stopped, who came back.
// Worked out once on the sample (scripts/demo-view.mjs, lib/hindsight.js demoHindsight); counts, days and dates only,
// never a dollar. A booked prospect's own file reaches the demo as totals and finds, never rows, so this is always the
// sample's, and says so. ──
export const HINDSIGHT_TAG = "HINDSIGHT ON THE SAMPLE FILE · AN INVENTED EXAMPLE";
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const shortSaid = (iso) => daySaid(iso).replace(/, \d{4}$/, "");
function hindsightBeat(view, ctx) {
  const x = view.demo?.hindsight;
  if (!x) return "";
  const days = x.days_after;
  const rows = x.accounts.map((a) => {
    const kind = a.named === "lapsed" ? "lapsed" : `slipping, ${a.named_as.replace(/^slipping: /, "")},`;
    const then = `Named ${kind} on ${shortSaid(x.as_of)}: ${a.quiet_days} days quiet, on a usual ${a.usual_gap_days}.`;
    const after = a.stopped ? `<span class="money">No order by ${esc(shortSaid(x.through))}.</span>`
      : esc(`Ordered again ${a.days_to_next} day${a.days_to_next === 1 ? "" : "s"} later: ${a.orders_after} order${a.orders_after === 1 ? "" : "s"} by ${shortSaid(x.through)}.`);
    return `<tr class="${a.stopped ? "is-stopped" : "is-back"}"><th scope="row">${esc(a.account)}</th><td>${esc(then)}</td><td>${after}</td></tr>`;
  }).join("");
  const more = x.more ? `<p class="wk-doc-p">And ${x.more} more the rules named that day.</p>` : "";
  return `<section class="wk-page" aria-labelledby="dm-hs-h">${crumbs(bizOf(ctx), "Checks", "Hindsight")}`
    + pageHead({ id: "dm-hs-h", icon: "clockback", h: esc(`Cut the file back ${days <= 10 ? NUMBER_WORDS[days] : days} days. The rules name who is slipping. Then the file shows what happened.`),
      sub: esc(x.summary), state: tag("Sample file", "line") })
    + `<p class="wk-doc-p">${esc(HINDSIGHT_SAYS)}</p>`
    + (rows ? `<div class="wk-panel">${label(HINDSIGHT_TAG)}<table class="wk-table is-hs"><thead><tr><th scope="col">Account</th><th scope="col">Named then</th><th scope="col">What the file shows after</th></tr></thead><tbody>${rows}</tbody></table></div>${more}` : "")
    + `</section>`;
}

/** The hindsight screen on the shared window, as a tab of the workspace, under the SAMPLE DATA tag. */
export function hindsightStage(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  return `<div class="is-viewing is-demo dm-stage wk" data-shows="hindsight" data-step="${STEPS[b.step].key}" data-pos="${pos}">${barTop(pos, ctx, { icon: "clockback", name: "Hindsight" })}${sampleTag(ctx.view)}<main class="wk-main">${hindsightBeat(ctx.view, ctx)}</main></div>`;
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
  const source = f?.own ? "Their own file: the accounts on screen are theirs."
    : "No file from them: the checks and their list say they fill from their file. No sample company is on screen.";
  return `<aside class="dm-strip" aria-label="Presenter">`
    + `<p class="ow-tag">DEMO · ${esc(whoOf(ctx))}${ctx.view.sample?.city ? ` · ${esc(ctx.view.sample.city)}` : ""}</p>`
    + `<ol class="dm-steps">${steps}</ol>`
    + `<p class="dm-left" data-left>${esc(ctx.left ?? "")}</p>`
    + `<p class="ow-tag">SAY</p><p class="dm-say" data-say>${esc(sayFor(pos, ctx.answers, f, ctx.who ?? {}))}</p>`
    // what skeptics say at this screen, and the answer to each (lib/demo_script.js HEARD), folded so the line stays first
    + heardBlock(pos, ctx)
    + `<div class="dm-nav"><button type="button" data-step-by="-1"${pos === 0 ? " disabled" : ""}>← Back</button><button type="button" data-step-by="1"${pos === BEATS.length - 1 ? " disabled" : ""}>Next →</button></div>`
    + (ctx.askWho ? `<form class="dm-form" data-prospect autocomplete="off"><p class="ow-tag">WHO IT'S FOR</p>${PROSPECT.map((p) => whoField(p, ctx.who?.[p.key])).join("")}</form>` : "")
    + payBlock(pos, ctx)
    + (ctx.view.demo?.hindsight ? `<div class="dm-form dm-aside"><p class="ow-tag">IF THEY ASK HOW HUBRIS KNOWS</p>`
      + (ctx.aside === "hindsight" ? `<button type="button" data-aside="">Back to the slide</button>` : `<button type="button" data-aside="hindsight">Show hindsight on the sample file</button>`)
      + `<p class="dm-small">The sample file cut back 90 days, and what happened after. On the shared window until the next arrow key.</p></div>` : "")
    + `<form class="dm-form" data-discovery autocomplete="off"><p class="ow-tag">DISCOVERY</p>${DISCOVERY.map((d) => field(d, ctx.answers?.[d.key])).join("")}`
    + (ctx.canSave ? `<button type="button" data-save-answers>Save the answers</button><p class="dm-small" role="status" aria-live="polite" data-saved>${esc(ctx.saved ?? "")}</p>` : "")
    + `<button type="button" data-clear>Start over</button></form>`
    + `<p class="dm-small">${esc(source)}</p><p class="dm-small dm-keys">→ next · ← back · F full screen, in the demo window. On a tablet, tap the arrows in its top bar.</p></aside>`;
}

/** The minutes left in a step, as the strip says them. */
export function leftSay(pos, startedAt, now = Date.now()) {
  const s = STEPS[(BEATS[pos] ?? BEATS[0]).step];
  if (s.minutes == null) return "One line.";
  const ms = s.minutes * 60000 - (now - (startedAt ?? now));
  return ms > 0 ? `${Math.ceil(ms / 60000)} min left` : `${Math.ceil(-ms / 60000) || 1} min over`;
}
