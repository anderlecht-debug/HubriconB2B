#!/usr/bin/env node
// The owner app's Home in each state of section 9.5 (docs/build/SPEC.md, task 7a), and setup on the call
// at its start, midway and finished (section 10.1, task 7b), and The Calls a day after the first file
// (section 10.3, task 7c), one account's page (10.4, task 7d), The Verdict (10.5, task 7e), The Audience (10.6,
// task 7f-2, and a buyer's booking from their ordering link open, task 15a), The Wiring (10.7, task 7f) and its Connect your LLM panel once a key is made (section 15, task 13b),
// and its ordering panel with the buyers' standing orders and the postal address every buyer email carries (task 15b), and Home with a
// buyer's text pasted into "Type an order for me" and read into a draft (lib/text_order.js), drawn from Henderson
// Supply's made-up files by lib/owner_page.js exactly as the browser draws it, and photographed for
// Hagen's look. Pages go to the system's temp folder; the screenshots to docs/review/.
//   node scripts/owner-still.mjs            pages and screenshots (needs Edge or Chrome installed)
//   node scripts/owner-still.mjs --pages    the pages only, and prints where they are
//   node scripts/owner-still.mjs audience-buyer   only the shots whose name holds it
//   node scripts/owner-still.mjs --motion   the tree's motion as frames (task 16a): the pulse up the trunk over one
//                                           6 s cycle, the Hubris pulse's ring, the camera mid-glide into an account
//                                           and back out, and Home with less motion asked for (docs/review/motion-*.png);
//                                           and (task 16b) each event on the tree as it plays: a new order, an account
//                                           slipping, lost and won back, a tool taken over, and Hubris acting
//                                           (motion-order-*, -slip-*, -lost-*, -wonback-*, -takeover-*, -acted-*.png)
// Every still above is a page with no script, so nothing on it moves: the pulse rests off its path, as drawn.
import { importPurchaseOrders, importStockSheet } from "../lib/stock.js";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { devtools } from "./visitor-still.mjs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FOOD, PREFIX, build } from "./fixtures/henderson/make.mjs";
import { historyOf, playHistory } from "./fixtures/henderson/history.mjs";
import { importBills, importInvoices } from "../lib/importer.js";
import { readTextOrder } from "../lib/text_order.js";
import { draftCard } from "../lib/owner_page.js";
import { readStatement } from "../lib/bank.js";
import { handleArrival, runAgent } from "../lib/agent.js";
import { memoryStore } from "../lib/agent_store.js";
import { ownerView } from "../lib/owner.js";
import { askAnswer, mcpMade, ownerPage } from "../lib/owner_page.js";
import { connectSteps } from "../lib/mcp/keys.js";
import { oneLines } from "../lib/owner_mcp.js";
import { askHubris } from "../lib/owner_ask.js";
import { planView } from "../lib/owner_wiring.js";
import { actedLine, eventsBetween, seenOf, stepsOf } from "../lib/tree_events.js";

const PASTED = "Hey it's Maria from Joe's Diner. Need 4 fryer oil, 2 cases of tortillas, some chicken and paper towels. Thanks!";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DAY = 86400000;

/**
 * A sample business's owner app on the fixed day, from its own made-up files after the agent has read them:
 * Henderson Supply's by default, or another trade's (scripts/fixtures/trades.mjs). The demo's screens
 * (scripts/demo-view.mjs) are its live Home and its setup at the start.
 */
export async function sampleOf(P = FOOD) {
  const { files, golden } = build(P);
  const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
  const setup = JSON.parse(files[`${P.prefix}setup.json`]);
  const at = T0.toISOString();
  const store = memoryStore({ clients: { h: {
    setup,
    invoices: { name: `${P.prefix}invoice-lines.csv`, rows: importInvoices(files[`${P.prefix}invoice-lines.csv`]).rows, at },
    bills: { name: `${P.prefix}supplier-bills.csv`, rows: importBills(files[`${P.prefix}supplier-bills.csv`]).rows, at },
    statement: { name: `${P.prefix}bank-statement.csv`, rows: readStatement(files[`${P.prefix}bank-statement.csv`]).rows, at },
    stock_count: { name: `${P.prefix}stock-count.csv`, rows: importStockSheet(files[`${P.prefix}stock-count.csv`]).rows, at },
    purchase_orders: { name: `${P.prefix}purchase-orders.csv`, rows: importPurchaseOrders(files[`${P.prefix}purchase-orders.csv`]).rows, at },
  } } });
  await handleArrival({ store, clientId: "h", kind: "file", now: T0 });
  const owner = { name: P.owner };
  // the three made-up bookings, each the owner's own; a buyer's from their ordering link joins them for The Audience (task 15a)
  const bookings = JSON.parse(files[`${P.prefix}bookings.json`]).map((b, i) => ({ id: `made-up-${i + 1}`, client_id: "h", ...b,
    note: P.bookingNotes?.[b.type] ?? "", by: "owner", state: "booked", made_at: at, updated_at: at }));
  const view = async (now, tweak = (x) => x, st = store) => ownerView({ bookings, ...tweak({ inputs: await st.inputs("h"), calls: await st.calls("h"), record: await st.record("h"), log: await st.recent("h") }), owner, now });
  const live = await view(T0);
  const setupStart = ownerView({ inputs: null, owner: { ...owner, setup: { business: setup.business, steps: {} } }, now: T0 });
  return { files, golden, T0, at, setup, store, owner, bookings, view, live, setupStart };
}

/** Home's view for Henderson in each state, from its own files after the agent has read them. */
export async function hendersonViews() {
  const { files, golden, T0, at, setup, store, owner, bookings, view, live, setupStart } = await sampleOf(FOOD);
  const quiet = await view(T0, (x) => ({ ...x, calls: [], inputs: { ...x.inputs, rows: x.inputs.rows.filter((r) => r.who !== golden.slipping.account) } }));
  const stale = await view(new Date(T0.getTime() + 12 * DAY));
  const loading = await view(new Date(T0.getTime() + 3601000), (x) => ({ ...x, inputs: { ...x.inputs, received: { ...x.inputs.received, invoices: new Date(T0.getTime() + 3600000).toISOString() } } }));
  const broken = await view(new Date(T0.getTime() + DAY), (x) => ({
    ...x, inputs: { ...x.inputs, received: { ...x.inputs.received, invoices: new Date(T0.getTime() + DAY).toISOString() } },
    log: [...x.log, { client_id: "h", at: new Date(T0.getTime() + DAY).toISOString(), trigger: "file", what: "broken", detail: {} }],
  }));
  // a business with its tree open and no file now has only its name
  const empty = ownerView({ inputs: null, calls: [], log: [], owner: { ...owner, setup: { business: setup.business, steps: { opened_at: T0.toISOString() } } }, now: T0 });

  // setup on the call: nothing sent; the invoices in; every panel done
  const inputs = await store.inputs("h");
  const begun = { business: setup.business, steps: {} };
  const setupMid = ownerView({ inputs: { ...inputs, setup: begun, statement: null, bills: null }, owner, now: T0 });
  const setupDone = ownerView({ inputs: { ...inputs, setup: { ...begun, tools: setup.tools?.length ? setup.tools : [{ name: "QuickBooks", monthly_usd: 90 }],
    order_entry: { minutes_per_order: 5, hourly_usd: 20 }, house_rules: {}, steps: { bank_at: T0.toISOString(), rules_at: T0.toISOString() } } }, owner, now: T0 });
  // The Calls a day after the first file: the moves inside the house rules have gone out; the rest wait for a yes
  const day2 = memoryStore({ clients: { h: structuredClone(store.inputsOf.h) } });
  await handleArrival({ store: day2, clientId: "h", kind: "file", now: T0 });
  await runAgent({ store: day2, clientId: "h", trigger: "catch_up", now: new Date(T0.getTime() + 25 * 3600000) });
  const calls = await view(new Date(T0.getTime() + 26 * 3600000), (x) => x, day2);
  // an account's page: the slipping account, the tree zoomed in on its branch (task 7d)
  const account = await view(T0, (x) => ({ ...x, account: golden.slipping.account }));
  // The Verdict on December 15: the made-up calls of September to November sealed and graded, then the
  // first file's calls sealed on November 30 and sent the next day, not graded yet (task 7e)
  const vs = memoryStore({ clients: { h: structuredClone(store.inputsOf.h) } });
  const hist = historyOf(JSON.parse(files[`${PREFIX}calls.json`]), { clientId: "h", file: `${PREFIX}invoice-lines.csv`, rows: store.inputsOf.h.invoices.rows });
  await playHistory(vs, "h", hist, { until: T0.toISOString() });
  await handleArrival({ store: vs, clientId: "h", kind: "file", now: T0 });
  await runAgent({ store: vs, clientId: "h", trigger: "catch_up", now: new Date(T0.getTime() + 25 * 3600000) });
  const dec15 = new Date(T0.getTime() + 15 * DAY);
  await playHistory(vs, "h", hist, { after: T0.toISOString(), until: dec15.toISOString() });
  const verdict = await view(dec15, (x) => x, vs);
  // The Wiring twelve days on, when the invoice export is overdue (task 7f); the plan is a made-up one
  const wiring = stale;
  // The Audience early on December 1, before the first delivery: today's stone on its strip (task 7f-2)
  const audience = await view(new Date("2026-12-01T11:00:00Z"));
  // Joe's Diner booked a delivery from its ordering link on Monday morning, with a note for the driver (task 15a)
  const fromBuyer = { id: "made-up-buyer", client_id: "h", date: "2026-12-03", time: "07:30", type: "Delivery", account: "Joe's Diner",
    note: "Back door, please. Kitchen opens at 7.", by: "buyer", state: "booked", made_at: "2026-11-30T12:05:00.000Z", updated_at: "2026-11-30T12:05:00.000Z" };
  const audienceBuyer = await view(new Date("2026-12-01T11:00:00Z"), (x) => ({ ...x, bookings: [...bookings, fromBuyer] }));
  // Ask Hubris on Home: the slipping account asked about by name (task 7g)
  const question = "Why did Acme order less this month?";
  const asked = { question, ...askHubris({ question, inputs: await store.inputs("h"), calls: await store.calls("h"), tree: live.tree, now: T0 }) };
  const ask = { ...live, asked };
  // The Wiring with the postal address given and three standing orders from buyers' links, one skipping Thursday, one paused (task 15b)
  const so = (id, account, every, day, lines, extra = {}) => ({ id, client_id: "h", account, lines, every, day, note: "", state: "active", skip: [], starts: "2026-11-26",
    through: "2026-11-30", reminded: null, history: [{ at: "2026-11-23T15:00:00.000Z", what: "created", by: "buyer", words: "" }], created_at: "2026-11-23T15:00:00.000Z", updated_at: at, ...extra });
  const standing = [
    so("so-made-up-1", "Joe's Diner", "delivery", null, [{ item: "EGG15", name: "Eggs, 15 dozen", qty: 3 }, { item: "POT50", name: "Russet potatoes, 50 lb", qty: 4 }]),
    so("so-made-up-2", "Marigold Café", "week", 4, [{ item: "TOR12", name: "Flour tortillas, 12 in, 120 ct", qty: 2 }], { skip: ["2026-12-03"] }),
    so("so-made-up-3", "Joe's Diner", "week", 1, [{ item: "SAL04", name: "Salsa, 1 gal, 4 ct", qty: 2 }], { state: "paused" })];
  // Home on the first open, before the ordering page is on: the page the biggest account would open (section 11)
  const ready = await view(T0, (x) => { const { ordering: _o, ...rest } = x.inputs.setup; return { ...x, inputs: { ...x.inputs, setup: rest } }; });
  const wiringStanding = await view(T0, (x) => ({ ...x, standing, inputs: { ...x.inputs, setup: { ...x.inputs.setup, postal_address: "1200 Commerce St, Dallas, TX 75202" } } }));
  return { ready, "wiring-standing": wiringStanding, ask, audience, "audience-buyer": audienceBuyer, live, quiet, stale, loading, broken, empty, "setup-start": setupStart, "setup-mid": setupMid, "setup-done": setupDone, calls, account, verdict, wiring };
}

export const SHOTS = [
  ...["live", "quiet", "loading", "broken", "stale", "empty"].map((s) => ({ name: `desktop-${s}`, state: s, width: 1440, height: 1100 })),
  { name: "phone-live", state: "live", width: 390, height: 1000, phone: true },
  // the whole of Today on a normal morning, for a grade of everything under the first screen
  { name: "desktop-live-whole", state: "live", width: 1440, height: 2600 },
  { name: "phone-live-whole", state: "live", width: 390, height: 4600, phone: true },
  { name: "desktop-ready", state: "ready", width: 1440, height: 2200 },
  { name: "phone-ready", state: "ready", width: 390, height: 3350, phone: true },
  { name: "desktop-paste", state: "live", width: 1440, height: 3600, paste: PASTED },
  { name: "phone-paste", state: "live", width: 390, height: 5200, phone: true, paste: PASTED },
  ...["setup-start", "setup-mid", "setup-done"].map((s) => ({ name: `desktop-${s}`, state: s, width: 1440, height: 1100 })),
  { name: "phone-setup-mid", state: "setup-mid", width: 390, height: 1700, phone: true },
  { name: "desktop-calls", state: "calls", room: "calls", width: 1440, height: 1500 },
  { name: "phone-calls", state: "calls", room: "calls", width: 390, height: 2400, phone: true },
  { name: "desktop-account", state: "account", room: "account", width: 1440, height: 1250 },
  { name: "phone-account", state: "account", room: "account", width: 390, height: 2200, phone: true },
  { name: "desktop-verdict", state: "verdict", room: "verdict", width: 1440, height: 3500, open: true },
  { name: "phone-verdict", state: "verdict", room: "verdict", width: 390, height: 2600, phone: true },
  { name: "desktop-audience", state: "audience", room: "audience", width: 1440, height: 1000, openBooking: "made-up-1" },
  { name: "phone-audience", state: "audience", room: "audience", width: 390, height: 1450, phone: true },
  { name: "desktop-audience-buyer", state: "audience-buyer", room: "audience", width: 1440, height: 1050, openBooking: "made-up-buyer" },
  { name: "phone-audience-buyer", state: "audience-buyer", room: "audience", width: 390, height: 1750, phone: true, openBooking: "made-up-buyer" },
  { name: "desktop-ask", state: "ask", width: 1440, height: 1100 },
  { name: "phone-ask", state: "ask", width: 390, height: 1000, phone: true },
  { name: "desktop-wiring", state: "wiring", room: "wiring", width: 1440, height: 1600, plan: true },
  { name: "phone-wiring", state: "wiring", room: "wiring", width: 390, height: 2900, phone: true, plan: true },
  { name: "desktop-connect", state: "wiring", room: "wiring", width: 1440, height: 1250, plan: true, connect: true },
  { name: "phone-connect", state: "wiring", room: "wiring", width: 390, height: 1900, phone: true, plan: true, connect: true },
  { name: "desktop-wiring-standing", state: "wiring-standing", room: "wiring", width: 1440, height: 2900, plan: true, settings: true },
  { name: "phone-wiring-standing", state: "wiring-standing", room: "wiring", width: 390, height: 3800, phone: true, plan: true },
];

// Connect your LLM's panel as "Make my key" leaves it, with a key made up for the still: it opens nothing
const STILL_STEPS = connectSteps("hbr_mcp_MADExUPxFORxTHISxSTILLxONLYxxxx");
const MADE_STILL = { link: STILL_STEPS.link, url: STILL_STEPS.url, lines: oneLines(STILL_STEPS),
  keep: STILL_STEPS.keep.replace("reply to any Hubricon email for a new one", "make a new key here (Settings, Ask from ChatGPT or Claude)") };
function connected(html, on) {
  if (!on) return html;
  return html.replace('<dialog class="mcp-dialog" data-mcp-dialog aria-labelledby="mcp-title">',
    '<div style="position:fixed;inset:0;z-index:9;background:color-mix(in srgb, var(--ink) 40%, transparent)"></div><dialog class="mcp-dialog" data-mcp-dialog aria-labelledby="mcp-title" open style="position:fixed;inset:24px 0 auto;margin:0 auto;z-index:10">')
    .replace('data-mcp-make>Make my key</button>', 'data-mcp-make>Make a new key</button>')
    .replace('<div class="mcp-made" data-mcp-made hidden></div>', `<div class="mcp-made" data-mcp-made>${mcpMade(MADE_STILL)}</div>`)
    .replace('<p class="ow-said" role="status" aria-live="polite" data-mcp-said></p>', '<p class="ow-said" role="status" aria-live="polite" data-mcp-said>Your key is made. It shows here once: copy the address or download the setup file now. Making another turns this one off.</p>');
}

// a made-up live plan for the still: a Visa ending 4242, the next charge on January 12, 2027
const PLAN_STILL = planView({ client: { status: "live", stripe_subscription_id: "sub_made_up" }, sub: { status: "active", current_period_end: Date.parse("2027-01-12T12:00:00Z") / 1000 }, card: { brand: "visa", last4: "4242" } });

/** A still with one certificate open, as a tap on its row leaves it: the newest call that landed. */
function opened(html, open) {
  if (!open) return html;
  const id = /<li class="vd-row" data-vd-row="([^"]+)" data-state="landed">/.exec(html)?.[1];
  if (!id) return html;
  return html.replace(`<div class="vd-cert" id="cert-${id}" hidden>`, `<div class="vd-cert" id="cert-${id}">`)
    .replace(`aria-expanded="false" aria-controls="cert-${id}"`, `aria-expanded="true" aria-controls="cert-${id}"`)
    .replace(`<li class="vd-row" data-vd-row="${id}"`, `<li class="vd-row is-lit" data-vd-row="${id}"`)
    .replace(`class="vd-ros" data-vd-call="${id}"`, `class="vd-ros is-lit" data-vd-call="${id}"`);
}

/** A still with one booking open, as a tap on its stone leaves it. */
function openedBooking(html, id) {
  if (!id) return html;
  return html.replace(`data-booking-card="${id}" hidden>`, `data-booking-card="${id}">`)
    .replace(`data-booking-open="${id}" aria-controls="booking-${id}" aria-expanded="false"`, `data-booking-open="${id}" aria-controls="booking-${id}" aria-expanded="true"`)
    .replace(`class="au-stone" data-booking="${id}"`, `class="au-stone is-lit" data-booking="${id}"`);
}

/** A still with Ask Hubris's panel open on an answer, as asking leaves it. */
function withAnswer(html, asked) {
  if (!asked) return html;
  return html.replace('<section class="ask-panel" data-ask-panel hidden aria-live="polite"></section>', `<section class="ask-panel" data-ask-panel aria-live="polite">${askAnswer(asked)}</section>`)
    .replace('placeholder="Ask Hubris about your business">', `placeholder="Ask Hubris about your business" value="${asked.question}">`);
}

/** A still with a buyer's text pasted into "Type an order for me" and read, as "Type it up" leaves it (an invented message). */
function pasted(html, text) {
  if (!text) return html;
  const rows = importInvoices(readFileSync(path.join(root, "scripts", "fixtures", "henderson", `${PREFIX}invoice-lines.csv`), "utf8")).rows;
  const draft = { ...readTextOrder(text, { rows, sign: "Dale, Henderson Supply", delivery: "Tuesday 1 December" }), delivery: "Tuesday 1 December" };
  const accounts = [...new Set(rows.map((r) => r.who))].sort((a, b) => a.localeCompare(b));
  return html.replace(/(<form class="ow-form" data-paste-read>[\s\S]*?<textarea [^>]*>)(<\/textarea>)/, (_, a, b) => `${a}${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}${b}`)
    .replace('<div class="ow-draft" data-paste-draft aria-live="polite"></div>', `<div class="ow-draft" data-paste-draft aria-live="polite">${draftCard(draft, accounts)}</div>`);
}

/** A still with the ordering page's settings open, as a tap on their heading leaves them: the postal address among them. */
const settingsOpen = (html, on) => (on ? html.replace('<details class="op-sec"><summary>Days, cut-off, postal address and hidden items</summary>',
  '<details class="op-sec" open><summary>Days, cut-off, postal address and hidden items</summary>') : html);

function page(view, s) {
  const css = pathToFileURL(path.join(root, "assets", "hubricon.css")).href;
  const rail = view.state === "setup" ? 0 : 72;   // setup has no rail yet
  const w = s.phone ? s.width - 24 : Math.min(1120, s.width - rail - 64);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Owner app · ${s.name}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600&display=swap">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="${css}"><style>body{margin:0;width:${s.width}px}${s.phone ? `.ow-rail,.ask{right:auto;width:${s.width}px}.mcp-dialog[open]{width:${s.width - 24}px!important;left:12px!important;right:auto!important}` : ""}.ow-pulse i{animation:none!important}</style></head><body>
${pasted(settingsOpen(connected(withAnswer(openedBooking(opened(ownerPage(view, { room: s.room ?? "home", width: w, height: Math.round(w * (s.phone ? 1.9 : 0.69)), phone: s.phone, plan: s.plan ? PLAN_STILL : undefined, alerts: s.plan ? "off" : null }), s.open), s.openBooking), view.asked), s.connect), s.settings), s.paste)}
</body></html>`;
}

/**
 * The motion, frame by frame, in a real browser over the DevTools protocol (task 16a). The page is Home as
 * lib/owner_page.js draws it, with the owner app's own camera (assets/owner-tree.js) and pulse (lib/motion.js)
 * running on it, served from the repo. The pulse is CSS, so each frame stops every animation at one time in its
 * cycle; the glide runs on a clock the page turns by hand, 125 ms a frame, so each frame is the one the owner
 * sees at that moment. Then the same page with less motion asked for (prefers-reduced-motion: reduce).
 */
async function motion(views, exe) {
  const view = views.live;
  const W = 1440, H = 1100, w = Math.min(1120, W - 72 - 64);
  const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
  const css = "/assets/hubricon.css";
  const htmlOf = (v, module) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Owner app · motion</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600&display=swap">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="${css}"><style>body{margin:0;width:${W}px}</style>
<script>
// ?clock=hand: the glide's frames come when the capture turns the clock, not when the screen refreshes
window.__paint = window.requestAnimationFrame.bind(window);
if (location.search.includes("clock=hand")) {
  let T = 0, q = [];
  window.requestAnimationFrame = (f) => (q.push(f), q.length);
  window.cancelAnimationFrame = () => { q = []; };
  performance.now = () => T;
  window.__turn = (ms) => { T += ms; const fs = q; q = []; for (const f of fs) f(T); };
}
</script></head><body>
${ownerPage(v, { room: "home", width: w, height: Math.round(w * 0.69), phone: false })}
<script type="module">${module}</script></body></html>`;
  const mount = (json) => `
import { treeCamera } from "/assets/owner-tree.js";
import { breathe } from "/lib/motion.js";
const tree = await (await fetch("/${json}")).json();
breathe(document.querySelector(".ow-pulse"));
window.cam = treeCamera(document.querySelector("[data-tree]"), tree, { onWalk: () => {} });`;
  const html = htmlOf(view, `${mount("motion-tree.json")}
await document.fonts.ready;
window.ready = true;`);
  // the events (task 16b): Home the day after the first file, against what the owner saw the day before. The day
  // before's snapshot is edited so every kind of event is in it: an account that was on rhythm now slipping, one
  // slipping now lost, one lost now won back, the tool taken over not yet seen, and the largest account's newest
  // order not yet seen. The calls Hubris sent overnight are real: nothing was edited for them.
  const after = views.calls;
  const golden = JSON.parse(readFileSync(path.join(root, "scripts", "fixtures", "henderson", "golden.json"), "utf8"));
  const seen = seenOf(views.live);
  const largest = [...after.tree.accounts].filter((a) => a.state === "healthy").sort((a, b) => b.yearCents - a.yearCents)[0];
  const whens = [...new Set(largest.orders.map((o) => o.when))].sort();
  seen.accounts[golden.slipping.account].s = "healthy";
  seen.accounts[golden.lost.account].s = "slipping";
  seen.accounts[golden.won_back.account].s = "lost";
  seen.accounts[largest.name] = { s: "healthy", o: whens.at(-2), n: 1 };
  seen.roots = seen.roots.filter((k) => k !== `tool:${golden.taken_over.name}`);
  const events = eventsBetween(seen, after);
  const steps = stepsOf(events);
  const acted = events.filter((e) => e.kind === "acted");
  const eventsHtml = htmlOf(after, `${mount("events-tree.json")}
window.steps = ${JSON.stringify(steps)};
window.acted = ${JSON.stringify(actedLine(acted))};
window.stage = (i) => { window.still = document.querySelector("[data-tree] svg").outerHTML; window.over = false; window.done = cam.play([steps[i]]).then(() => { window.over = true; }); };
await document.fonts.ready;
window.ready = true;`);
  const server = createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (u === "/motion.html") { res.writeHead(200, { "content-type": "text/html" }); return res.end(html); }
    if (u === "/motion-tree.json") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(view.tree)); }
    if (u === "/events.html") { res.writeHead(200, { "content-type": "text/html" }); return res.end(eventsHtml); }
    if (u === "/events-tree.json") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(after.tree)); }
    const file = path.join(root, u);
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const chrome = spawn(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--remote-debugging-port=0", `--window-size=${W},${H}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const out = path.join(root, "docs", "review");
  const saved = [];
  try {
    const ws = await new Promise((ok, no) => {
      let err = "";
      chrome.stderr.on("data", (d) => { err += d; const m = err.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]); });
      chrome.on("exit", () => no(new Error(`the browser stopped: ${err.slice(0, 300)}`)));
    });
    const port = new URL(ws).port;
    const page = devtools((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page").webSocketDebuggerUrl);
    await page.open;
    await page.send("Page.enable");
    await page.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
    const run = async (expression) => (await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
    const open = async (q = "", reduce = false, file = "motion.html") => {
      await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }] });
      const loaded = page.once("Page.loadEventFired");
      await page.send("Page.navigate", { url: `${base}/${file}${q}` });
      await loaded;
      await run("new Promise((ok) => { const t = () => (window.ready ? ok() : setTimeout(t, 20)); t(); })");
    };
    // every animation on the page stopped at one moment of its cycle, then a frame painted
    const at = (ms) => run(`(async () => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = ${ms}; } await new Promise((ok) => __paint(() => __paint(ok))); })()`);
    const box = (sel, pad) => run(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: Math.max(0, r.left - ${pad}), y: Math.max(0, r.top - ${pad}), width: r.width + 2 * ${pad}, height: r.height + 2 * ${pad}, scale: 1 }; })()`);
    const shot = async (name, clip = null) => {
      const { data } = await page.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip } : {}) });
      const file = path.join(out, `motion-${name}.png`);
      writeFileSync(file, Buffer.from(data, "base64"));
      saved.push(path.relative(root, file));
    };

    // 1. the pulse up the trunk, six moments of one 6 s cycle: the roots' dash first, then the trunk's
    await open();
    const trunk = await box(".tp-rise", 70);
    for (const [i, s] of [0.6, 1.5, 2.6, 3.4, 4.3, 5.2].entries()) { await at(s * 1000); await shot(`pulse-${i + 1}`, trunk); }
    // the Hubris pulse in the top bar: its ring breathes out and fades every 4 s
    const ring = await box(".ow-pulse", 26);
    for (const [i, s] of [0, 0.7, 1.5].entries()) { await at(s * 1000); await shot(`ring-${i + 1}`, { ...ring, scale: 3 }); }

    // 2. the camera, on a clock turned by hand: "Go to an account" flies to Acme Foods, then back to the whole tree
    await open("?clock=hand");
    const fig = await box("[data-tree]", 0);
    await at(0);
    await run(`cam.find("Acme Foods")`);
    for (let i = 1; i <= 4; i++) { await run("__turn(125)"); await at(0); await shot(`glide-in-${i}`, fig); }
    const landed = await run(`document.querySelector("[data-tree] svg").dataset.level`);
    await run("cam.whole()");
    for (let i = 1; i <= 2; i++) { await run("__turn(250)"); await at(0); await shot(`glide-out-${i}`, fig); }

    // 3. less motion asked for: nothing is made live, nothing plays, and a jump is one cut
    await open("", true);
    const calm = await run(`({ animations: document.getAnimations().length, live: document.querySelectorAll(".is-live").length })`);
    await shot("calm");
    const cut = await run(`(() => { cam.find("Acme Foods"); const svg = document.querySelector("[data-tree] svg"); return { level: svg.dataset.level, viewBox: svg.getAttribute("viewBox") }; })()`);
    await at(0);
    await shot("calm-cut", fig);
    console.log(`the glide landed on the ${landed} level; with less motion: ${calm.animations} animations, ${calm.live} live, and the jump cut at once to the ${cut.level} level (${cut.viewBox})`);

    // 4. the events (task 16b), each step on its own: frames at moments of the event's own animations (the pulse at
    // rest held off its path), then the event run to its end, where the tree is again exactly its still frame
    await open("", false, "events.html");
    const evAt = (ms) => run(`(async () => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = /^(tp-ev-|ow-act)/.test(a.animationName) ? ${ms} : 0; } await new Promise((ok) => __paint(() => __paint(ok))); })()`);
    const finish = () => run(`(async () => { for (const a of document.getAnimations()) if (/^tp-ev-/.test(a.animationName)) a.finish(); await window.done; return { marks: document.querySelectorAll("[data-ev], .tp-was").length, whole: document.querySelector("[data-tree] svg").outerHTML === window.still }; })()`);
    const NAME = { order: "order", slip: "slip", lost: "lost", won_back: "wonback", takeover: "takeover" };
    const MOMENTS = { order: [0.15, 0.35, 0.6, 0.85], slip: [0.3, 0.8, 1.3, 1.8], lost: [0.5, 1.2, 2, 2.7], won_back: [0.25, 0.6, 1, 1.35], takeover: [0.3, 0.7, 1.2, 1.8] };
    const steps2 = await run("window.steps");
    const ends = [];
    for (const [i, step] of steps2.entries()) {
      const e = step[0], name = NAME[e.kind];
      // a leaf is a few pixels long on the whole tree, and a branch frays in its fine lines, so those frames are taken
      // with the camera on the branch, as "Go to an account" leaves it (and it goes back to the whole tree after);
      // the others on the whole tree, as Home opens
      const near = e.kind === "order" || e.kind === "slip";
      if (near) { await run(`cam.find(${JSON.stringify(e.account)})`); await run("new Promise((ok) => setTimeout(ok, 900))"); }
      const target = e.kind === "order" ? `.tp-leafs[data-account="${e.account}"] .tp-leaf-new` : e.kind === "takeover" ? `.tp-root[data-root="${e.root}"]` : `.tp-branch[data-account="${e.account}"]`;
      const clip = await box(target, e.kind === "order" ? 22 : 46);
      clip.scale = e.kind === "order" ? 4 : 2;
      if (e.kind === "slip") {
        // the branch at the close level runs past the figure: the frame is the part of it the owner sees
        const fig2 = await box("[data-tree]", 0);
        const x0 = Math.max(clip.x, fig2.x), y0 = Math.max(clip.y, fig2.y);
        Object.assign(clip, { x: x0, y: y0, width: Math.min(clip.x + clip.width, fig2.x + fig2.width) - x0, height: Math.min(clip.y + clip.height, fig2.y + fig2.height) - y0, scale: 1.5 });
      }
      await run(`stage(${i})`);
      await run("new Promise((ok) => setTimeout(ok, 40))");
      for (const [k, s2] of MOMENTS[e.kind].entries()) { await evAt(s2 * 1000); await shot(`${name}-${k + 1}`, clip); }
      const end = await finish();
      await run("new Promise((ok) => __paint(() => __paint(ok)))");
      await shot(`${name}-${MOMENTS[e.kind].length + 1}`, clip);
      if (near) { await run("cam.whole()"); await run("new Promise((ok) => setTimeout(ok, 900))"); }
      ends.push(`${name}: ${end.marks} marks left, ${end.whole ? "the still frame exactly" : "NOT the still frame"}`);
    }
    // Hubris acting: the line beside the pulse and its one brighter ring
    await run(`(() => { document.querySelector("[data-acted]").textContent = window.acted; document.querySelector(".ow-pulse").classList.add("is-acting"); })()`);
    await run("new Promise((ok) => setTimeout(ok, 40))");
    const top = { x: W - 620, y: 0, width: 620, height: 56, scale: 2 };
    for (const [k, s2] of [0.05, 0.35, 0.7].entries()) { await evAt(s2 * 1000); await shot(`acted-${k + 1}`, top); }
    console.log(`events played, in order: ${steps2.map((st) => st.map((x) => x.kind).join("+")).join(", ")}; the line: "${await run("window.acted")}"`);
    for (const l of ends) console.log(l);

    // 5. the same events with less motion asked for: nothing plays, and the tree is its still frame at once
    await open("", true, "events.html");
    const calmEv = await run(`(async () => { stage(0); await window.done; return { animations: document.getAnimations().length, marks: document.querySelectorAll("[data-ev], .tp-was").length, whole: document.querySelector("[data-tree] svg").outerHTML === window.still }; })()`);
    console.log(`with less motion: ${calmEv.animations} animations, ${calmEv.marks} marks, ${calmEv.whole ? "the still frame at once" : "NOT the still frame"}`);
    page.close();
  } finally {
    chrome.kill();
    server.close();
  }
  for (const f of saved) console.log(f);
}

function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const views = await hendersonViews();
  const dir = path.join(tmpdir(), "hubricon-owner");
  mkdirSync(dir, { recursive: true });
  const out = path.join(root, "docs", "review");
  mkdirSync(out, { recursive: true });
  const only = process.argv.includes("--pages");
  const exe = only ? null : browser();
  if (!only && !exe) { console.error("owner-still: no Chrome or Edge found; run with --pages for the pages only."); process.exit(1); }
  if (process.argv.includes("--motion")) { await motion(views, exe); process.exit(0); }
  const pick = process.argv.slice(2).find((a) => !a.startsWith("--"));   // a name, or part of one, takes those shots alone
  for (const s of SHOTS.filter((x) => !pick || x.name.includes(pick))) {
    const file = path.join(dir, `${s.name}.html`);
    writeFileSync(file, page(views[s.state], s));
    if (only) { console.log(file); continue; }
    const shot = path.join(out, `owner-${s.name}.png`);
    execFileSync(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${s.width},${s.height}`,
      "--force-device-scale-factor=2", "--virtual-time-budget=6000", `--screenshot=${shot}`, pathToFileURL(file).href], { stdio: "ignore" });
    console.log(`${s.name}: ${path.relative(root, shot)}`);
  }
}
