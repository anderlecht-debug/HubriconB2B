#!/usr/bin/env node
// The Forest (docs/build/SPEC.md section 12, tasks 8a and 8b) for Hagen's look: an invented book of nine
// clients on a fixed day, drawn by lib/forest_page.js exactly as the browser draws it, on a desktop and a
// phone, one tree opened ("Viewing as"), Money, Learning and the activity log, and the caller (task 9b) on
// a desktop and a laptop, mid-call and with an objection open. Every name, number and figure here is invented. Pages go to the
// system's temp folder; the screenshots to docs/review/.
//   node scripts/forest-still.mjs            pages and screenshots (needs Edge or Chrome installed)
//   node scripts/forest-still.mjs --pages    the pages only, and prints where they are
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { forestView } from "../lib/forest.js";
import { activityLog, columnsView, learningView, moneyView } from "../lib/forest_rooms.js";
import { forestPage, viewingStrip } from "../lib/forest_page.js";
import { ownerPage } from "../lib/owner_page.js";
import { hendersonViews } from "./owner-still.mjs";
import { callerState, memoryCaller, saveCall } from "../lib/caller_data.js";
import { meetTimes, personalise } from "../lib/meet.js";
import { readFileSync } from "node:fs";
import { BEATS, figuresFor } from "../lib/demo.js";
import { demoStage, presenterStrip } from "../lib/demo_page.js";

/** An invented call list: five Dallas distributors and the calls already made today. */
export async function inventedCaller() {
  const lead = (n, owner, business, city, sells, app, competitor, cfact, extra = {}) => ({
    id: `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`, tz: "America/Chicago", business, owner_name: owner, owner_first: owner.split(" ")[0],
    phone: `21455501${String(n).padStart(2, "0")}`, city, sells, ordering_app: app, competitor, competitor_fact: cfact, qualified: true, status: "new",
    priority: 10 - n, attempts: 0, pickups: 0, why: "a wholesale distributor with its own delivery trucks, about 20 people", ...extra });
  const leads = [
    lead(1, "Rosa Delgado", "Trinity Produce Co.", "Dallas", "fresh produce to restaurants and school kitchens", "Fresho", "Prairie Provisions", "takes orders online through Choco",
      { attempts: 1, notes: "2026-12-03: Front desk said she's in after 10." }),
    lead(2, "Ben Okafor", "Okafor Paper & Janitorial", "Garland", "paper goods and cleaning supplies to offices and clinics", null, "Metro Jan-San", "lets new accounts apply on its website"),
    lead(3, "Linh Tran", "Saigon Wholesale Foods", "Richardson", "Asian groceries to restaurants", "Pepper", "Golden Gate Foods", "delivers to its customers"),
  ];
  const at = (m) => new Date(Date.UTC(2026, 11, 4, 14, m)).toISOString();
  const attempts = [
    { lead_id: leads[0].id, at: "2026-12-03T16:10:00Z", outcome: "no_answer", picked_up: false, block: 2 },
    ...Array.from({ length: 41 }, (_, k) => ({ lead_id: `x${k}`, at: at(k), outcome: k % 9 === 4 ? "not_interested" : k % 13 === 7 ? "meet_booked" : "no_answer",
      picked_up: k % 9 === 4 || k % 13 === 7, step: k % 9 === 4 ? 2 : k % 13 === 7 ? 8 : null, block: 1, first_dial: true })),
  ];
  const store = memoryCaller({ leads, attempts, settings: { callbackNumber: "2145550100", meetLink: "https://meet.google.com/abc-defg-hij" } });
  store.waiting = async () => 1340;
  const state = await callerState(store, { now: NOW });
  // Rosa says yes: Meet booked at 2 this afternoon, OK to text ticked
  const done = await saveCall(store, leads[0].id, { outcome: "meet_booked", step: 8, okToText: true, meet: { at: "2026-12-04T20:00:00.000Z", email: "rosa@example.com" } }, { now: NOW });
  return { ...state, booked: done.booked };
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOW = new Date("2026-12-04T16:00:00Z");
const DAY = 86400000;
const ago = (d) => new Date(NOW.getTime() - d * DAY).toISOString();

/** An invented book of clients: who joined when, what each has proven, and how its calls went. */
export function inventedRows() {
  const book = [
    ["Henderson Supply", 95, [457_600, 210_000, 300_000], 0, true],
    ["Brazos Restaurant Supply", 80, [128_000, 260_000], 0, true],
    ["Cedar Creek Provisions", 64, [81_200, 150_000], 2, false],
    ["Pecan Valley Foods", 52, [212_000, 90_000], 0, true],
    ["Lone Star Paper", 47, [0, 120_000], 0, false, "paused"],
    ["Hill Country Linen", 33, [96_000, 40_000], 0, false],
    ["Gulf Coast Ice", 21, [52_000], 0, false],
    ["Knox Street Café", 14, [20_000], 0, false],
    ["Trinity Janitorial", 6, [], 0, false],
  ];
  const clients = [], calls = [], invoices = [], events = [], inputs = [], runs = [], log = [];
  book.forEach(([name, joined, landed, missed, paid, state], i) => {
    const id = `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
    clients.push({ id, company_name: name, created_at: ago(joined), status: "active", stripe_customer_id: `cus_invented_${i}` });
    // the first figure landed this month, the rest earlier
    const KINDS = ["slipping", "cross_sell", "stale_price", "lapsed", "rebate", "tool", "price_creep"];
    landed.forEach((cents, k) => { if (cents) calls.push({ client_id: id, kind: KINDS[(i + k) % KINDS.length], state: "landed", credited_cents: cents, issued_at: ago(20 + k * 9), measured: { at: ago(k === 0 ? 1 + i % 3 : 10 + k * 9) } }); });
    for (let k = 0; k < missed; k++) calls.push({ client_id: id, kind: "slipping", state: "missed", credited_cents: 0, issued_at: ago(30), measured: { at: ago(0.5 + k) } });
    calls.push({ client_id: id, kind: i % 2 ? "stale_price" : "small_drop", state: "coming_up", issued_at: ago(1 + i % 3) });
    // earlier months, so Money has a shape: what each proved and was billed, back to when it joined
    for (let k = 1; k <= 5; k++) if (joined > 30 * k) {
      calls.push({ client_id: id, kind: "cross_sell", state: "landed", credited_cents: 60_000 + 25_000 * ((i + k) % 4), issued_at: ago(30 * k + 12), measured: { at: ago(30 * k + 4) } });
      if (paid) invoices.push({ client_id: id, status: "paid", amount_due: 1000, issued_at: ago(30 * k + 2) });
    }
    if (paid) invoices.push({ client_id: id, status: "paid", amount_due: 1000, issued_at: ago(2 + i) });
    if (state === "paused") events.push({ id: 100 + i, kind: "self_serve_paused", client_id: id, payload: { resumes_at: new Date(NOW.getTime() + 16 * DAY).toISOString() }, occurred_at: ago(14) });
    inputs.push({ client_id: id, kind: "invoices", updated_at: ago(name === "Hill Country Linen" ? 13 : 2) });
  });
  for (let k = 0; k < 7; k++) events.push({ id: 200 + k, kind: "meet_booked", prospect_id: `p${k}`, occurred_at: ago(k + 1) });
  events.push(
    { id: 400, kind: "self_serve_cancel_requested", client_id: clients[5].id, payload: {}, occurred_at: ago(3) },
    { id: 401, kind: "exit_answer", client_id: clients[5].id, note: "Our busy season is over; we'll come back in March.", payload: {}, occurred_at: ago(3) },
    { id: 402, kind: "demo_done", prospect_id: "p0", payload: { business: "Blackland Produce", answers: [
      { question: "How do your buyers order today?", answer: "Texts and voicemails, mostly after nine at night." },
      { question: "What happens when a regular goes quiet?", answer: "Honestly, I notice a month later." }] }, occurred_at: ago(1.2) },
    { id: 403, kind: "call_logged", prospect_id: "p5", payload: { business: "Comal Bakery Supply", objection: "We tried an ordering app and our chefs hated it." }, occurred_at: ago(0.8) },
    { id: 404, kind: "call_logged", prospect_id: "p6", payload: { business: "Llano Feed & Seed", objection: "Send me something in writing first." }, occurred_at: ago(1.8) },
    { id: 405, kind: "ordering_stuck", client_id: clients[0].id, payload: { step: "Choosing a delivery day" }, occurred_at: ago(2) },
    { id: 406, kind: "ordering_stuck", client_id: clients[1].id, payload: { step: "Choosing a delivery day" }, occurred_at: ago(2.5) },
    { id: 407, kind: "ordering_stuck", client_id: clients[3].id, payload: { step: "Signing in" }, occurred_at: ago(4) },
  );
  for (let k = 0; k < 3; k++) events.push({ id: 300 + k, kind: "demo_done", prospect_id: `p${k}`, occurred_at: ago(k + 0.5) });
  const ids = clients.map((c) => c.id);
  runs.push({ client_id: ids[6], at: ago(0.2), what: "broken" });
  log.push(
    { client_id: ids[0], at: ago(0.05), what: "graded", detail: { state: "landed", credited_cents: 457_600 } },
    { client_id: ids[6], at: ago(0.2), what: "broken", detail: {} },
    { client_id: ids[3], at: ago(0.3), what: "found", detail: { finds: 3, worth_high_cents: 184_000 } },
    { client_id: ids[3], at: ago(0.31), what: "read", detail: { invoice_lines: 2140 } },
    { client_id: ids[1], at: ago(0.4), what: "sealed", detail: {} },
    { client_id: ids[2], at: ago(0.5), what: "graded", detail: { state: "missed" } },
    { client_id: ids[7], at: ago(0.6), what: "asked", detail: {} },
    { client_id: ids[5], at: ago(0.7), what: "done", detail: { sealed: 2 } },
    { client_id: ids[0], at: ago(0.8), what: "pushed", detail: {} },
    { client_id: ids[4], at: ago(0.9), what: "tap", detail: {} },
  );
  const mcp = [0, 0, 0, 3, 3, 1].map((c, k) => ({ client_id: ids[c], at: ago(0.3 + k), method: "tools/call", tool: ["what_changed", "explain_a_call", "list_calls"][k % 3] }));
  const usage = ids.slice(0, 8).flatMap((id, k) => [
    { client_id: id, occurred_at: ago(2), service: "anthropic", unit: "input_tokens", quantity: 400_000 + 90_000 * k, item: "claude-opus-5" },
    { client_id: id, occurred_at: ago(2), service: "anthropic", unit: "output_tokens", quantity: 60_000 + 15_000 * k, item: "claude-opus-5" }]);
  const time = [[0, 45], [1, 30], [2, 90], [6, 25], [7, 60], [8, 75]].map(([c, m]) => ({ client_id: ids[c], occurred_on: ago(2).slice(0, 10), minutes: m }));
  const config = { "founder.hourly_rate_usd": { value: 150, basis: "placeholder" }, "rate.anthropic.claude-opus-5.input_usd_per_mtok": { value: 5, basis: "placeholder" },
    "rate.anthropic.claude-opus-5.output_usd_per_mtok": { value: 25, basis: "placeholder" } };
  return { clients, calls, invoices, events, inputs, runs, log, mcp, usage, time, config, cash: 1_862_400 };
}

const SHOTS = [
  { name: "desktop", width: 1440, height: 1500 },
  { name: "phone", width: 390, height: 2900, phone: true },
  { name: "desktop-viewing", width: 1440, height: 1000, viewing: true },
  { name: "desktop-money", width: 1440, height: 1250, room: "money" },
  { name: "desktop-learning", width: 1440, height: 900, room: "learning" },
  { name: "desktop-activity", width: 1440, height: 1000, room: "activity" },
  { name: "phone-money", width: 390, height: 2000, phone: true, room: "money" },
  { name: "desktop-caller", width: 1440, height: 900, room: "caller", ui: { step: 2, hit: [], timer: { mode: "on", label: "37:12", block: 2 } } },
  { name: "laptop-caller", width: 1280, height: 720, room: "caller", ui: { step: 6, hit: ["c"], timer: { mode: "on", label: "12:40", block: 2 } } },
  { name: "desktop-caller-objection", width: 1440, height: 900, room: "caller", ui: { step: 4, view: "objection", objection: "e", hit: ["e"], timer: { mode: "on", label: "08:03", block: 3 } } },
  { name: "desktop-caller-meet", width: 1440, height: 900, room: "caller", ui: { step: 8, panel: "meet", timer: { mode: "on", label: "21:40", block: 2 } }, meetTimes: true },
  { name: "desktop-caller-booked", width: 1440, height: 900, room: "caller", ui: { timer: { mode: "on", label: "19:02", block: 2 } }, booked: true },
  { name: "desktop-demo", width: 1440, height: 1000, demo: true },
  // demo mode (task 10d): the beats that put something new on the shared screen, and Hagen's strip beside them
  ...["replace", "found", "llm", "waiting", "rosette", "setup"].map((beat) => ({ name: `desktop-demo-${beat}`, width: 1440, height: 1000, demo: true, beat })),
  { name: "presenter", width: 300, height: 1500, demo: true, beat: "replace", presenter: true },
];
// what Hagen typed in discovery for the demo stills: the spec's own example (section 14.4), an invented prospect
const DEMO_SAID = { accounts: "60", worth: "24000", how: "Texts to my cell, mostly after 9pm.", tool: "Fresho", toolMonthly: "499", who: "Maria", hours: "3" };

function page(html, s) {
  const css = pathToFileURL(path.join(root, "assets", "hubricon.css")).href;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Forest · ${s.name}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600&display=swap">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="${css}"><style>body{margin:0;width:${s.width}px}${s.phone ? `.ow-rail{right:auto;width:${s.width}px}` : ""}.ow-pulse i{animation:none!important}</style></head><body>
${html}
</body></html>`;
}

function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = inventedRows();
  const view = { ...forestView(rows, { now: NOW }), columns: columnsView(rows, { now: NOW }) };
  const money = moneyView(rows, { now: NOW }), learning = learningView(rows), log = activityLog(rows);
  const henderson = (await hendersonViews()).live;
  const caller = await inventedCaller();
  const dir = path.join(tmpdir(), "hubricon-forest");
  mkdirSync(dir, { recursive: true });
  const out = path.join(root, "docs", "review");
  mkdirSync(out, { recursive: true });
  const only = process.argv.includes("--pages");
  const exe = only ? null : browser();
  if (!only && !exe) { console.error("forest-still: no Chrome or Edge found; run with --pages for the pages only."); process.exit(1); }
  for (const s of SHOTS) {
    const w = s.phone ? s.width - 24 : Math.min(1120, s.width - 72 - 64);
    const demo = s.demo ? personalise(JSON.parse(readFileSync(path.join(root, "assets", "demo-henderson.json"), "utf8")), { business: "Trinity Produce Co.", first: "Rosa", city: "Plano" }) : null;
    const ui = { ...s.ui, ...(s.meetTimes ? { times: meetTimes(NOW, "America/Chicago") } : {}), ...(s.booked ? { booked: caller.booked } : {}) };
    const pos = s.beat ? BEATS.findIndex((b) => b.shows === s.beat) : -1;
    const dctx = demo ? { view: demo, answers: DEMO_SAID, figures: figuresFor({}, demo.demo.found), left: "6 min left", width: w, height: Math.round(w * 0.69), phone: false } : null;
    const html = s.presenter ? presenterStrip(pos, dctx)
      : s.beat ? demoStage(pos, dctx)
      : s.viewing
      ? `<div class="is-viewing">${viewingStrip(henderson.business)}${ownerPage(henderson, { room: "home", width: w, height: Math.round(w * 0.69) })}</div>`
      : s.demo ? `<div class="is-viewing is-demo"><p class="fo-demo-tag">SAMPLE DATA · ${demo.sample.city}</p>${ownerPage(demo, { room: "home", width: w, height: Math.round(w * 0.69) })}</div>`
      : forestPage(view, { width: w, phone: s.phone, room: s.room ?? "forest", money, learning, log, push: "off", caller, callerUi: ui });
    const file = path.join(dir, `${s.name}.html`);
    writeFileSync(file, page(html, s));
    if (only) { console.log(file); continue; }
    const shot = path.join(out, `forest-${s.name}.png`);
    execFileSync(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${s.width},${s.height}`,
      "--force-device-scale-factor=2", "--virtual-time-budget=6000", `--screenshot=${shot}`, pathToFileURL(file).href], { stdio: "ignore" });
    console.log(`${s.name}: ${path.relative(root, shot)}`);
  }
}
