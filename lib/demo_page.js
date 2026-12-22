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
 *                             name, in their words; keep what you have, as a system's own page; then the value in
 *                             three acts (Hagen, 2026-12-21): their business mapped into the ontology, and one kind of
 *                             thing in it opened as an object page; what they asked for, built on that map, by our
 *                             engineers or through the connector to their own AI app; and every business making Hubris
 *                             better; then plain documentation: what an engineer is, why they can trust it, what they
 *                             get, and getting started. No dollar finding and no leak list on any of them (the old
 *                             offer, Hagen, 2026-12-21), and no sample company (the founder, 2026-12-18): a count on the
 *                             map shows only from the file they sent, and every other place says it fills from it
 *   presenterStrip(pos, ctx)  the presenter's window, not shared: the steps with the current one marked, the minutes
 *                             left, the line to say, what skeptics say here and the answer, who the demo is for, and
 *                             the discovery fields
 *   leftSay(pos, startedAt)   the minutes left in a step, as the strip says them
 *
 * ctx: { view (lib/meet.js personalise of the trade's sample), answers, figures (lib/demo.js figuresFor),
 *        who (the prospect), left, saved, canSave (a booked Meet whose answers the private page keeps), askWho (no booked
 *        Meet: the presenter asks who the demo is for), practice (a rehearsal, lib/rehearse.js: both windows say so, the
 *        saving is acted out, and one tap fills in what an owner might say) }
 * Nothing here reads a row of anyone's file: the figures are the map's counts a site booking or a drop on the Meet's
 * file link kept.
 */
import { BEATS, DISCOVERY, GETS, PROSPECT, STEPS, codeOf, heardFor, payLink, sayFor } from "./demo.js";
import { HEARD as HEARD_KEYS, intentsIn } from "./own_intents.js";
import { daySaid } from "./hindsight_words.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// a dollar figure in the blue, its own commas and not a sentence's: "$1,000," blues "$1,000"
const money = (s) => esc(s).replace(/(\$\d{1,3}(?:,\d{3})*)/g, '<span class="ow-money">$1</span>');
const two = (n) => String(n).padStart(2, "0");


const said = (s) => String(s ?? "").trim().replace(/[.!]+$/, "");
// the presenter's own label names the sample when nobody is named; the shared window never does
const whoOf = (ctx) => ctx.who?.business ?? ctx.view.sample?.business ?? ctx.view.business;
const bizOf = (ctx) => ctx.who?.business ?? "Your business";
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
    return { key: k, words, list: hit ? { intent: hit.intent.key, name: hit.intent.list.name, asked: hit.intent.asked, why: hit.intent.why, when: WHEN[hit.intent.list.every] ?? "every week" } : null };
  });
}

// ── The bar along the top of every screen: the workspace, in the one blue, named for their business; a tab for each
// thing opened so far (what they run on, the checks, their list, the documentation), the one on screen marked; and at its
// right the screen's number between Back and Next, which a tap on a tablet presses (no arrow keys there). ──
const DOCS = [["fde", "How an engineer works"], ["trust", "Inside your rules"], ["setup", "Getting started"]];
const posOf = (shows) => BEATS.findIndex((b) => b.shows === shows);
function tabsOf(ctx) {
  const tool = said(ctx.answers?.tool);
  const mine = heardLists(ctx.answers).find((h) => h.list);
  return [
    { key: "systems", shows: ["takeover"], icon: "system", name: tool ? short(tool, 24) : "What you run on" },
    { key: "map", shows: ["map", "object"], icon: "customers", name: "Your business" },
    { key: "yours", shows: ["built"], icon: "list", name: mine ? mine.list.name : "Built for you" },
    { key: "better", shows: ["better"], icon: "clockback", name: "How it gets better" },
    { key: "docs", shows: ["fde", "trust"], icon: "docs", name: "How it works" },
    { key: "gets", shows: ["gets", "setup"], icon: "check", name: "What you get" },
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
// what each gap becomes, built on their map, as they say it. ──
const shownAnswer = (d, v) => {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (d.kind === "usd" && /^[\d,.]+$/.test(s)) return `$${Number(s.replace(/,/g, "")).toLocaleString("en-US")}`;
  return s;
};
// the call, in the order the value is built (Hagen, 2026-12-21): their business mapped, what they ask for built on it, and
// every business making it better; then their yes or no
export const PLAN = ["What you run on today", "Your business, mapped", "Built for what you ask", "How every business makes it better", "What you get, and your yes or no"];
// the exports Hubris reads, as the owner names them (docs/build/FDE.md, the one data model)
const RECORDS = [
  ["customers", "Customers", "Every account, read from your invoices"],
  ["invoices", "Invoices", "Who bought what, at what price, and when it was paid"],
  ["items", "Items", "What you sell"],
  ["bills", "Supplier bills", "What it costs you"],
];
const GAP_KEYS = ["gaps", "bend", "wish"];
const FILE_TAG = "Fills from your file";

function homeBeat(view, ctx, { live }) {
  const a = ctx.answers ?? {};
  const has = (k) => shownAnswer(byKey.get(k), a[k]);
  // the next question to ask: the first, in the talk's order, nobody has typed an answer to
  const next = live ? DISCOVERY.find((d) => !has(d.key))?.key ?? null : null;
  const own = ctx.figures?.own ? ctx.figures : null;
  const biz = bizOf(ctx);
  const ask = (k) => `<span class="wk-q">${esc(byKey.get(k).q)}</span>`;

  // what it ties into: what they run on, kept; then the exports it reads
  const tool = has("tool"), cost = has("toolMonthly");
  const toolRow = row({ icon: "system", tone: tool ? "ink" : "ghost", cls: !tool && next === "tool" ? "is-next" : "", attr: 'data-said="tool"',
    t: tool ? esc(tool) : live && next === "tool" ? ask("tool") : "What you run on today",
    sub: tool ? (cost ? `${money(`${cost} a month`)}. You keep it.` : next === "toolMonthly" ? ask("toolMonthly") : "You keep it. Nothing to switch off.") : "You keep it. Nothing to switch off.",
    right: tool ? tag("You keep it", "ink") : "" });
  const records = RECORDS.map(([icon, t, sub]) => row({ icon, t: esc(t), sub: esc(sub),
    right: own && icon === "customers" && own.map?.customer ? tag(`${Number(own.map.customer).toLocaleString("en-US")} in your file`, "ink") : tag(own ? "In the file you sent" : FILE_TAG, "line") })).join("");

  // their gaps, in their words: a row each, said back as said; the one being asked marked, the ones to come quiet
  const heard = GAP_KEYS.filter(has).length;
  const gapRows = GAP_KEYS.map((k) => {
    const d = byKey.get(k), v = has(k);
    const state = v ? "is-said" : k === next ? "is-next" : "is-later";
    return row({ icon: "words", tone: v ? "blue" : "ghost", cls: state, attr: `data-said="${k}"`,
      t: v ? quote(v) : k === next ? ask(k) : esc(d.label),
      sub: v || k === next ? esc(d.label) : "",
      right: v ? tag("Heard", "blue") : k === next ? tag("Asking", "line") : "" });
  }).join("");
  const worry = has("ai");
  const worryCard = live ? `<div class="wk-sub">${label("What worries you about AI")}<ul class="wk-card">${row({ icon: "words", tone: worry ? "blue" : "ghost", cls: worry ? "is-said" : next === "ai" ? "is-next" : "is-later", attr: 'data-said="ai"',
    t: worry ? quote(worry) : next === "ai" ? ask("ai") : "We'll ask", sub: worry ? "Answered on this call." : "", right: worry ? tag("Heard", "blue") : "" })}</ul></div>` : "";

  // what each gap becomes, built on their map, as they say it (lib/own_intents.js, the same rules that propose it on
  // their own file the first morning); a gap the rules have no list for is still built, by our engineers
  const lists = heardLists(a);
  const builtRows = lists.map((h) => row({ icon: h.list ? "list" : h.words ? "words" : "list", tone: h.list ? "blue" : "ghost", cls: h.words ? "is-said" : "is-later",
    t: h.list ? esc(h.list.name) : h.words ? "Built with our engineers" : esc(byKey.get(h.key).label),
    sub: h.list ? `From ${quote(short(h.words, 48))}` : h.words ? `From ${quote(short(h.words, 48))}` : "Built from what you say",
    right: h.list ? tag("Ready your first morning", "blue") : "" })).join("");

  const plan = live ? "" : `<ol class="wk-plan" aria-label="On this call">${PLAN.map((t, i) => `<li><span class="wk-n">${i + 1}</span>${esc(t)}</li>`).join("")}</ol>`;
  return `<section class="wk-home${live ? " dm-board" : ""}" aria-labelledby="wk-home-h">`
    + `<div class="wk-hero"><h1 class="wk-hero-n" id="wk-home-h" data-said="who-hero"><span class="wk-hero-m" aria-hidden="true">${esc(biz.trim()[0]?.toUpperCase() ?? "")}</span>${esc(biz)}</h1>`
    + `<p class="wk-ask" aria-hidden="true">${ICON.search}<span>Ask in your own words</span></p>`
    + `<p class="wk-hero-s">${live ? "Built around you, from your files and your words." : "Nothing is built yet. It gets built around you, from your files and your words."}</p>`
    + `${plan}</div>`
    + `<div class="wk-cols">`
    + `<div class="wk-col">${label("What it ties into", own ? "Your file is in" : "Nothing to switch off")}<ul class="wk-card">${toolRow}${records}</ul></div>`
    + `<div class="wk-col">${label("Your gaps, in your words", `${heard} heard`, 'data-said="heard-n"')}<ul class="wk-card">${gapRows}</ul>${worryCard}</div>`
    + `<div class="wk-col">${label("What gets built for you", "On your map")}<ul class="wk-card" data-said="built">${builtRows}</ul></div>`
    + `</div></section>`;
}
// ── 3. Keep what you have (the founder, 2026-12-18: the takeover pitch, "talk about what they currently have ... give
// them the reason why ours is better"). We never say their software is bad (docs/foundation/COMPANY.md): it keeps the
// books; what it leaves is the watching, and that is what we take over. Drawn as the page of one thing in the workspace:
// what they run on, by name when they said it, kept; beside it what Hubricon adds, and the records it reads. ──
export const KEEP = [
  ["Keeps your books and sends your invoices.", "Reads them, and maps your whole business from them."],
  ["Customers, items, prices and bills sit in separate screens.", "All of it connected, the way you really run."],
  ["Works the way it was built, for everyone.", "Built around the way you work."],
  ["Anything new means a bigger plan, or a consultant.", "Say it in your own words, and it's built for you. No add-ons."],
  ["The same program next year.", "Better every month, with every business Hubris reads."],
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

// ── 6. Act two: what they asked for, built on their map (Hagen, 2026-12-21: "they say what they want, and the demo shows
// software built on that ontology for it, by our engineers or through the MCP"). Their words down the left; the one on
// screen as what it becomes, the kinds of thing on their map it reads, what they can do on it, and the two ways it gets
// built: with our engineers, or by the AI app they already use, through the connector (lib/mcp/, docs/build/SYSTEMS.md).
// The list a sentence becomes is the one lib/own_intents.js proposes on their own file the first morning; a gap those
// rules have no list for is still built, with our engineers. Its rows are theirs, so nothing on it is a sample. ──
export const BUILD_STEPS = [
  ["You say it.", "In your own words, the way you'd tell a person. There's no menu of features to pick from."],
  ["It's built on your map.", "Around your own customers, items, orders and prices."],
  ["You keep it with a tap.", "Change it or take it out any time. Ask for the next one the same way."],
];
// the kinds of thing on the map each list reads (lib/own.js LIST_READINGS and MEASURES, by the intent that asks for it)
export const BUILT_READS = {
  stock: ["item", "supplier"], pay: ["customer", "order", "payment"], supplier: ["supplier", "supplier_bill", "item"],
  price: ["price", "item", "supplier_bill"], spend: ["customer", "order"], reorder: ["customer", "order"],
  material: ["item", "supplier_bill", "order_line"], late: ["order", "customer", "payment"], agreed: ["price", "customer", "item"],
  opened: ["customer", "order"], quotes: ["customer", "order"], biggest: ["customer", "order"],
  monthly: ["order_line", "customer", "item"],
};
const ANY_READS = ["customer", "order", "item"];
// the two ways a thing gets built, each true today: our engineers (Hubris and our team), or the owner's own AI app reading
// their map through the connector, which asks before anything changes (lib/mcp/objects.js act checks, writes nothing)
export const BUILD_WAYS = [
  ["system", "With our engineers", "Tell us in your own words. Hubris and our team build it on your map, and it's yours to keep."],
  ["words", "From the AI app you already use", "Connect it to your map. Ask about your business in plain words. It asks you before anything changes."],
];
// what an owner can do on what is built, each an action of lib/ontology.js ACTIONS (lib/demo.test.mjs holds them together)
export const BUILT_ACTS = [
  ["keep_watch", "Keep watch", "Show it on your screen on the days you pick."],
  ["add_note", "Keep a note", "On any customer, item or order, for you and Hubris."],
  ["draft_note", "Draft a note to a customer", "Nothing goes until you tap it."],
];
const KIND_AT = () => Object.fromEntries(MAP_NODES.map((x) => [x.kind, x]));
const chip = (kind, m) => { const x = KIND_AT()[kind]; return `<li class="wk-chip">${ic(x.icon)}<span>${esc(x.name)}</span>${m?.[kind] ? `<b>${esc(Number(m[kind]).toLocaleString("en-US"))}</b>` : ""}</li>`; };
function builtBeat(view, ctx) {
  const lists = heardLists(ctx.answers);
  const at = lists.find((h) => h.list) ?? lists.find((h) => h.words) ?? null;
  const mine = at?.list ?? null;
  const m = ctx.figures?.own && ctx.figures?.map?.customer ? ctx.figures.map : null;
  const title = mine?.name ?? "Built for what you ask";
  const reads = BUILT_READS[mine?.intent] ?? ANY_READS;
  const side = lists.map((h) => `<li class="wk-side-i${h === at ? " is-here" : ""}"${h === at ? ' aria-current="true"' : ""}>${ic(h.list ? "list" : "words", h.list ? "blue" : "ghost")}<div><p class="wk-side-t">${h.words ? quote(short(h.words, 64)) : esc(byKey.get(h.key).label)}</p>`
    + `<p class="wk-side-s">${h.list ? `Becomes: ${esc(h.list.name)}` : h.words ? "Built with our engineers" : "Not asked yet"}</p></div></li>`).join("");
  const kv = [
    ["You said", at?.words ? quote(at.words) : "Whatever you do by hand today."],
    ["It becomes", mine ? `<b>${esc(mine.name)}.</b> ${esc(mine.asked)}` : "Something of your own, named in your words."],
    ["It reads", mine ? esc(mine.why) : "Your own map: your customers, orders and items."],
    ["It shows", mine ? `On your screen ${esc(mine.when)}.` : "On your screen, on the days you pick."],
    ["It sends", "Nothing on its own. A note to a customer goes only when you tap it."],
  ];
  return `<section class="wk-split" aria-labelledby="wk-built-h"><aside class="wk-side">${label("Your words", `${lists.filter((h) => h.words).length} heard`)}<ul>${side}</ul>`
    + `<p class="wk-side-more">Need more? Ask in your own words.</p></aside>`
    + `<div class="wk-page">${crumbs(bizOf(ctx), "Built for you", title)}`
    + pageHead({ id: "wk-built-h", icon: "list", tone: "blue", h: esc(title), sub: mine ? "Built on your map, from what you said. It's yours to keep, change or take out." : "Say what you want, in your own words, and it's built on your map.", state: tag("Built on your map", "blue") })
    + `<ol class="wk-cells is-steps">${BUILD_STEPS.map(([t, w], i) => `<li${i === 0 && at?.words ? ' class="is-done"' : ""}><span class="wk-n">${i === 0 && at?.words ? ICON.check : i + 1}</span><p><b>${esc(t)}</b> ${esc(w)}</p></li>`).join("")}</ol>`
    + `<div class="wk-two"><div class="wk-panel">${label("What it is", "In plain words")}<dl class="wk-card wk-kv">${kv.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>`
    + `${label("What it reads on your map", m ? "Counted in your file" : FILE_TAG)}<ul class="wk-chips">${reads.map((k) => chip(k, m)).join("")}</ul></div>`
    + `<div class="wk-stack"><div class="wk-panel">${label("Two ways it gets built")}<ul class="wk-card">${BUILD_WAYS.map(([icon, t, sub]) => row({ icon, t: `<b>${esc(t)}</b>`, sub: esc(sub) })).join("")}</ul></div>`
    + `<div class="wk-panel">${label("What you can do on it")}<ul class="wk-card">${BUILT_ACTS.map(([, t, sub]) => row({ icon: "check", t: esc(t), sub: esc(sub) })).join("")}</ul></div></div></div></div></section>`;
}
// ── 4 and 5. Act one: their business, mapped: the black box opened (the founder, 2026-12-20: "a look into the black box
// for the customer. It's going to be them seeing the ontology"). The kinds of thing Hubris maps a business into and how
// they connect, as lib/ontology.js has them (THINGS, LINKS; lib/demo.test.mjs holds the two together), each with its
// count from their own file, or what file fills it; then one kind opened, as the reference opens an object type: what it
// is, its properties, what it links to and what can be done with it. Counts only from their file (lib/book.js mapOf),
// never a sample's, and never a row. ──
export const MAP_NODES = [
  { kind: "customer", name: "Customers", icon: "customers", x: 92, y: 196, from: "invoices" },
  { kind: "order", name: "Orders", icon: "invoices", x: 312, y: 68, from: "invoices" },
  { kind: "price", name: "Prices", icon: "price", x: 312, y: 196, from: "invoices" },
  { kind: "payment", name: "Payments", icon: "late", x: 312, y: 324, from: "paid dates" },
  { kind: "order_line", name: "Invoice lines", icon: "list", x: 532, y: 68, from: "invoices" },
  { kind: "item", name: "Items", icon: "items", x: 752, y: 196, from: "invoices" },
  { kind: "supplier_bill", name: "Supplier bills", icon: "bills", x: 532, y: 324, from: "supplier bills" },
  { kind: "supplier", name: "Suppliers", icon: "system", x: 752, y: 324, from: "supplier bills" },
];
// each a link of lib/ontology.js LINKS, by its name there, read from its first end, with the words it reads in there
export const MAP_LINKS = [
  ["places", "customer", "order", "places"], ["pays", "customer", "price", "pays"], ["paid", "customer", "payment", "made"],
  ["has_line", "order", "order_line", "has"], ["line_item", "order_line", "item", "is for"], ["price_item", "price", "item", "is for"],
  ["bill_item", "supplier_bill", "item", "is for"], ["sent", "supplier", "supplier_bill", "sent"],
];
// what the map is, in plain words, each true of lib/ontology.js today
export const MAP_IS = [
  ["Every kind of thing in your business.", "Customers, orders, items, prices, payments, suppliers and their bills."],
  ["Every link between them.", "Who buys what, at what price, from which supplier, and when they pay."],
  ["Every value checkable.", "Each one points back to the line in your file it came from."],
  ["Kept up to date.", "Every file you send updates it. Nothing to retype."],
];
const NODE = { w: 168, h: 56 };
function mapDrawing(m) {
  const at = KIND_AT(), both = (a, b) => Boolean(m?.[a] && m?.[b]);
  const lines = MAP_LINKS.map(([, a, b]) => { const p = at[a], q = at[b]; return `<path d="M${p.x} ${p.y}L${q.x} ${q.y}" class="wk-map-l${both(a, b) ? " is-live" : ""}"/>`; }).join("");
  // each link's own word, halfway along it, on the paper so the line stops either side
  const words = MAP_LINKS.map(([, a, b, says]) => { const p = at[a], q = at[b]; return `<text x="${(p.x + q.x) / 2}" y="${(p.y + q.y) / 2 + 4}" class="wk-map-w">${esc(says)}</text>`; }).join("");
  const nodes = MAP_NODES.map((x) => {
    const n = m?.[x.kind];
    return `<g class="wk-map-n${n ? " is-live" : ""}" transform="translate(${x.x - NODE.w / 2} ${x.y - NODE.h / 2})"><rect width="${NODE.w}" height="${NODE.h}" rx="2"/>`
      + `<foreignObject x="13" y="13" width="30" height="30">${ic(x.icon, n ? "" : "ghost")}</foreignObject><text x="54" y="25" class="wk-map-t">${esc(x.name)}</text>`
      + `<text x="54" y="43" class="wk-map-c">${n ? esc(Number(n).toLocaleString("en-US")) : `from ${esc(x.from)}`}</text></g>`;
  }).join("");
  return `<svg class="wk-map" viewBox="0 24 844 344" role="img" aria-label="How your business connects: customers, orders, prices, payments, invoice lines, items, supplier bills and suppliers">${lines}${words}${nodes}</svg>`;
}
const mapOf = (ctx) => (ctx.figures?.own && ctx.figures?.map?.customer ? ctx.figures.map : null);
// the counts along the top, as the reference's workspace heads a page: four kinds, from their own file only
const KPIS = ["customer", "item", "order", "supplier"];
function mapBeat(view, ctx) {
  const m = mapOf(ctx);
  const span = m?.first && m?.last ? ` · ${esc(daySaid(m.first))} to ${esc(daySaid(m.last))}` : "";
  const kpis = m ? `<ul class="wk-kpis">${KPIS.filter((k) => m[k]).map((k) => `<li><span>${esc(KIND_AT()[k].name)}</span><b>${esc(Number(m[k]).toLocaleString("en-US"))}</b></li>`).join("")}</ul>` : "";
  return `<section class="wk-page" aria-labelledby="wk-map-h">${crumbs(bizOf(ctx), "Your business")}`
    + pageHead({ id: "wk-map-h", icon: "customers", h: "Your business, mapped.",
      sub: "Your files, laid out the way your business really works. Everything Hubris builds for you is built on this.",
      state: tag(m ? "From the file you sent" : FILE_TAG, m ? "blue" : "line") })
    + kpis
    + `<div class="wk-two is-map"><div class="wk-panel">${label("How it connects", m ? `Counted in your file${span}` : "")}<div class="wk-card wk-map-card">${mapDrawing(m)}</div></div>`
    + `<div class="wk-panel">${label("What it is")}${steps(MAP_IS)}</div></div></section>`;
}

// one kind opened: a customer, as lib/ontology.js keeps one. Its properties (lib/model.js TABLES.accounts fields, by
// name there), what it links to (LINKS from a customer) and what can be done with it (ACTIONS on a customer or on
// anything); lib/demo.test.mjs holds each to the ontology. The values are theirs, so none is drawn: each says where it
// comes from.
export const OBJECT_KIND = "customer";
export const OBJECT_MEANS = "Each account you invoice: how often it orders, what it spends, how it pays.";
export const OBJECT_PROPS = [
  ["account", "Name", "As your invoices write it"], ["number", "Customer number", "Where your invoices carry one"],
  ["kind", "Kind of business", "You set it, once"], ["terms_days", "Payment terms", "From your setup"],
  ["first_order", "First order", "Your invoices"], ["last_order", "Last order", "Your invoices"],
  ["usual_gap_days", "Usual days between orders", "Worked out from its orders"], ["avg_order_usd", "Average order", "Worked out from its orders"],
];
export const OBJECT_LINKS = [
  ["places", "Places", "order", "orders"], ["pays", "Pays", "price", "prices"], ["paid", "Made", "payment", "payments"],
  ["quoted", "Was given", "quote", "quotes"], ["commissioned", "Has", "job", "jobs made to order"], ["agreed", "Has", "agreed_price", "agreed prices"],
];
export const OBJECT_ACTS = [
  ["edit", "Set what your files can't say", "Like what kind of business it is."],
  ["log_quote", "Log a quote", "Then mark it won or lost."],
  ["log_job", "Log a job made to order", "With the day it's due."],
  ["draft_note", "Draft a note to them", "Nothing goes until you tap it."],
];
const LINK_ICON = { order: "invoices", price: "price", payment: "late", quote: "words", job: "items", agreed_price: "check" };
function objectBeat(view, ctx) {
  const m = mapOf(ctx);
  const props = OBJECT_PROPS.map(([, name, from]) => `<tr><th scope="row">${esc(name)}</th><td>${esc(from)}</td></tr>`).join("");
  const links = OBJECT_LINKS.map(([, says, kind, name]) => row({ icon: LINK_ICON[kind], t: `${esc(says)} <b>${esc(name)}</b>`,
    right: m?.[kind] ? `<span class="wk-num">${esc(Number(m[kind]).toLocaleString("en-US"))}</span>` : "" })).join("");
  return `<section class="wk-page" aria-labelledby="wk-obj-h">${crumbs(bizOf(ctx), "Your business", "Customers")}`
    + pageHead({ id: "wk-obj-h", icon: "customers", h: "Customers", sub: esc(OBJECT_MEANS),
      state: tag(m ? `${Number(m.customer).toLocaleString("en-US")} in your file` : FILE_TAG, m ? "blue" : "line") })
    + `<div class="wk-two is-wide"><div class="wk-panel">${label("What Hubris keeps on each one", "Properties")}`
    + `<table class="wk-table is-props"><thead><tr><th scope="col">Property</th><th scope="col">Where it comes from</th></tr></thead><tbody>${props}</tbody></table>`
    + `<p class="wk-callout"><b>Every value checkable.</b> Each one points back to the line in your file it came from.</p></div>`
    + `<div class="wk-stack"><div class="wk-panel">${label("Linked to", m ? "Counted in your file" : "")}<ul class="wk-card">${links}</ul></div>`
    + `<div class="wk-panel">${label("What you can do with it", "Right here")}<ul class="wk-card">${OBJECT_ACTS.map(([, t, sub]) => row({ icon: "check", t: esc(t), sub: esc(sub) })).join("")}</ul></div></div></div></section>`;
}

// ── 7. Act three: every business makes Hubris better (the founder, 2026-12-20: "how our alpha helps them with their
// alpha"; the terms: "we do use your data to improve Hubris, and what it learns improves it for every client"). What it
// learns is how files are laid out (lib/layouts.js, the layout book) and how things get built (lib/tool_recipes.js, the
// recipe book); what it never shares is what's in anyone's files. Each line true today (docs/build/ONTOLOGY.md). ──
export const BETTER = [
  ["It learns how files are laid out.", "When Hubris meets a system it hasn't seen, it asks once which column is which. After that it knows, for you and every business after you."],
  ["It learns how things get built.", "What's built for one business goes into Hubris's book of how to build it, so the next owner who asks for it starts further along."],
  ["It never shares what's in your files.", "Your customers, prices and numbers stay yours. Never sold, and no other business ever sees them."],
];
const RING = (() => {
  const n = 8, cx = 160, cy = 110, r = 86;
  const dots = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  return `<svg class="wk-ring" viewBox="0 0 320 220" role="img" aria-label="Every business Hubris reads teaches it, and every business gets what it learns">`
    + dots.map(([x, y]) => `<path d="M${(cx + (x - cx) * (r - 17) / r).toFixed(1)} ${(cy + (y - cy) * (r - 17) / r).toFixed(1)}L${cx} ${cy}" class="wk-ring-l"/>`).join("")
    + `<circle cx="${cx}" cy="${cy}" r="${r}" class="wk-ring-o"/>`
    + dots.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" class="wk-ring-d${i === 0 ? " is-you" : ""}"/>`).join("")
    + `<text x="${dots[0][0].toFixed(1)}" y="${(dots[0][1] + 4).toFixed(1)}" class="wk-ring-you">You</text>`
    + `<circle cx="${cx}" cy="${cy}" r="34" class="wk-ring-c"/><text x="${cx}" y="${cy + 5}" class="wk-ring-t">Hubris</text></svg>`;
})();
function betterBeat(view, ctx) {
  return `<section class="wk-page" aria-labelledby="wk-better-h">${crumbs(bizOf(ctx), "How it gets better")}`
    + pageHead({ id: "wk-better-h", icon: "clockback", h: "Every business makes Hubris better.",
      sub: "What it learns from one business, it uses for the next: how files are laid out and how things get built. Never what's in your files.", state: tag("Better every month", "blue") })
    + `<div class="wk-two"><div class="wk-panel"><div class="wk-card wk-ring-card">${RING}</div></div>`
    + `<div class="wk-panel">${label("What it learns, and what it never shares")}${steps(BETTER)}</div></div>`
    + `<p class="wk-callout is-promise"><b>You start where the businesses before you left off.</b> And what you teach it helps the ones after you.</p></section>`;
}
// ── 6 to 10. Plain documentation, as a product's own: the pages down the left, the one on screen marked; a title, one
// line under it, and the page. What an engineer is; why they can trust it; what it is worth to them; getting started. ──
function docPage(shows, ctx, { h, lede, body, src = "" }) {
  const groups = [["How it works", DOCS.slice(0, 2)], ["Start", DOCS.slice(2)]];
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
  ["Ties into what you run on.", "Reads the exports you already have. Nothing to switch off."],
  ["Maps your business.", "Your customers, items, orders, prices and bills, connected the way you really work."],
  ["Builds what you ask for.", "On your map, in your own words. Yours to keep, change or take out."],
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
  ["You decide.", "What it builds comes to you to keep or take out. It doesn't write to your customers on its own."],
  ["It shows its work.", "Every value points back to the line in your files it came from, so you can check it."],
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

// ── 10. What you get, one thing a screen, stacked (Hagen, 2026-12-21: the close he learned at Vivint, walking through
// everything the owner gets, one thing at a time, each with what it does, until the price lands small; "our options for
// the demo aren't options. They're just what they're going to get no matter what"). Down the left the stack so far, each
// marked included; on the right the one being said, with what it does and what that means for them, in their words or
// from their file where it can be. The last screen shows all of it. No price and no finding (lib/demo.js GETS). ──
const GET_ICON = { map: "customers", engineer: "system", built: "list", ai: "words", better: "clockback", yours: "check" };
function getPoints(g, ctx) {
  const m = mapOf(ctx);
  if (g.key === "map" && m) return [`${[["customer", "customers"], ["item", "items"], ["order", "orders"]].filter(([k]) => m[k]).map(([k, n]) => `${Number(m[k]).toLocaleString("en-US")} ${n}`).join(", ")}, from the file you sent.`, ...g.points.slice(1)];
  if (g.key === "built") {
    const heard = heardLists(ctx.answers).filter((h) => h.words);
    if (heard.length) return heard.map((h) => `${h.list ? h.list.name : "Built with our engineers"}, from \u201c${short(said(h.words), 48)}\u201d`);
  }
  return g.points;
}
function getsBeat(view, ctx, at = 0) {
  const n = Math.max(0, Math.min(GETS.length - 1, at));
  const g = GETS[n], last = n === GETS.length - 1;
  const stack = GETS.slice(0, n + 1).map((x, i) => `<li class="wk-side-i${i === n ? " is-here" : ""}"${i === n ? ' aria-current="true"' : ""}>${ic(GET_ICON[x.key], i === n ? "" : "ink")}<div><p class="wk-side-t">${esc(x.title)}</p><p class="wk-side-s">Included</p></div></li>`).join("");
  const more = last ? "" : `<p class="wk-side-more">And there's more.</p>`;
  const card = `<div class="wk-get"><p class="wk-get-n">${two(n + 1)} <span>of ${two(GETS.length)}</span></p>`
    + `<div class="wk-oh">${ic(GET_ICON[g.key])}<div><h1 class="wk-h" id="wk-gets-h">${esc(g.title)}</h1><p class="wk-oh-s">${esc(g.does)}</p></div>${tag("Included", "blue")}</div>`
    + `<ul class="wk-card">${getPoints(g, ctx).map((t) => row({ icon: "check", t: esc(t) })).join("")}</ul></div>`;
  const all = last ? `<p class="wk-callout is-promise"><b>All of it, included.</b> Not options to pick from. No add-ons, and no contract.</p>` : "";
  return `<section class="wk-split" aria-labelledby="wk-gets-h"><aside class="wk-side">${label("What you get", `${n + 1} of ${GETS.length}`)}<ul>${stack}</ul>${more}</aside>`
    + `<div class="wk-page">${crumbs(bizOf(ctx), "What you get", g.title.replace(/\.$/, ""))}${card}${all}</div></section>`;
}

// the close: the button, and what happens once it's pressed. Only the invoices are needed at the close, so they are the
// one step shown, with what Hubris does with them
const AFTER = [
  ["Your invoices, on this call.", "Send your invoice export. Hubris starts mapping your business in seconds."],
  ["Your first morning.", "Your business, mapped, and what you asked for on this call built on it, ready to keep."],
];
function setupBeat(view, ctx) {
  return docPage("setup", ctx, { h: `Welcome, ${esc(bizOf(ctx)).replace(/\.$/, "")}.`,
    lede: "You keep everything you run on today. Nothing to switch off.",
    body: `<div class="wk-two is-price"><div class="wk-panel wk-pay">${label("Start")}<div class="wk-card">`
      + `<p class="wk-pay-k">On the link I just sent you:</p><p aria-hidden="true"><span class="wk-btn is-go is-big">Start</span></p>`
      + `<ul class="wk-terms"><li><b>One monthly fee,</b> shown on the payment page before you pay.</li>`
      + `<li><b>No contract.</b> Cancel online, any time.</li>`
      + `<li><b>Your data is yours.</b> Take all of it with you, any day.</li></ul></div></div>`
      + `<div><h2 class="wk-doc-h2">What happens after you press</h2><p class="wk-doc-p">Only your invoices are needed. We do it together, on this call.</p>${steps(AFTER)}`
      + `<p class="wk-callout">What Hubris builds comes to you to keep. You decide what&#39;s done.</p></div></div>`
      // the risk reversal (Hagen, 2026-12-21: "No contract. People don't like that word, so it's a good idea.")
      + `<p class="wk-callout is-promise"><b>No contract.</b> Month to month. Cancel online any time, and take everything with you.</p>` });
}

const BEAT = {
  open: (v, c) => homeBeat(v, c, { live: false }), listen: (v, c) => homeBeat(v, c, { live: true }),
  takeover: takeoverBeat, map: mapBeat, object: objectBeat, built: builtBeat, better: betterBeat,
  fde: fdeBeat, trust: trustBeat, gets: getsBeat, setup: setupBeat,
};

/** What the prospect sees at a screen: their workspace's bar, and the screen under it. */
export function demoStage(pos, ctx) {
  if (!BEATS[pos]) pos = 0;
  const b = BEATS[pos];
  const step = STEPS[b.step];
  return `<div class="is-viewing is-demo dm-stage wk" data-shows="${b.shows}" data-step="${step.key}" data-pos="${pos}">${barTop(pos, ctx)}<main class="wk-main">${BEAT[b.shows](ctx.view, ctx, b.beat)}</main></div>`;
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
  const code = codeOf(ctx.code), link = payLink(ctx.who ?? {}, ctx.payBase, code);
  const close = STEPS[(BEATS[pos] ?? BEATS[0]).step]?.key === "close";
  return `<div class="dm-form dm-paylink${close ? " is-now" : ""}" data-paylink><p class="ow-tag">PAY LINK · FOR THE MEET CHAT</p>`
    + `<p class="dm-small dm-paylink-url" data-paylink-url>${esc(link)}</p>`
    + `<label class="dm-field"><span>Code</span><input type="text" maxlength="6" name="code" value="${esc(code)}" data-pay-code autocomplete="off" autocapitalize="off" spellcheck="false"></label>`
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
  const source = ctx.practice ? (f?.own ? "A made-up file, so the map fills as it does for an owner who sent theirs." : "As if they sent no file: the map says it fills from their file.") : f?.own ? "Their own file: the counts on their map are theirs."
    : "No file from them: their map says it fills from their file. No sample company is on screen.";
  return `<aside class="dm-strip" aria-label="Presenter">`
    + `${ctx.practice ? `<p class="dm-practice">PRACTICE. Nothing is saved, and nobody else can see it.</p>` : ""}<p class="ow-tag">DEMO · ${esc(whoOf(ctx))}${ctx.view.sample?.city ? ` · ${esc(ctx.view.sample.city)}` : ""}</p>`
    + `<ol class="dm-steps">${steps}</ol>`
    + `<p class="dm-left" data-left>${esc(ctx.left ?? "")}</p>`
    + `<p class="ow-tag">SAY</p><p class="dm-say" data-say>${esc(sayFor(pos, ctx.answers, f, ctx.who ?? {}))}</p>`
    // what skeptics say at this screen, and the answer to each (lib/demo_script.js HEARD), folded so the line stays first
    + heardBlock(pos, ctx)
    + `<div class="dm-nav"><button type="button" data-step-by="-1"${pos === 0 ? " disabled" : ""}>← Back</button><button type="button" data-step-by="1"${pos === BEATS.length - 1 ? " disabled" : ""}>Next →</button></div>`
    + (ctx.askWho ? `<form class="dm-form" data-prospect autocomplete="off"><p class="ow-tag">WHO IT'S FOR</p>${PROSPECT.map((p) => whoField(p, ctx.who?.[p.key])).join("")}</form>` : "")
    + payBlock(pos, ctx)
    + `<form class="dm-form" data-discovery autocomplete="off"><p class="ow-tag">DISCOVERY</p>${DISCOVERY.map((d) => field(d, ctx.answers?.[d.key])).join("")}`
    + (ctx.practice ? `<button type="button" data-fill-answers>Fill in what an owner might say</button>` : "")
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
