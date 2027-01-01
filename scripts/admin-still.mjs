#!/usr/bin/env node
// Hagen's private page for his look: every room, with an invented team and an invented book of nine clients on a fixed
// day, drawn by lib/admin_page.js exactly as the browser draws it, on a desktop and a phone, with one client opened
// ("Viewing as"), Today before anything has happened, and the calling screen mid-call and with an objection open. Every
// name, number and figure here is invented. Pages go to the system's temp folder; the screenshots to docs/review/.
//   node scripts/admin-still.mjs            pages and screenshots (needs Edge or Chrome installed)
//   node scripts/admin-still.mjs --pages    the pages only, and prints where they are
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { adminView } from "../lib/admin.js";
import { activityLog, argoView, demosView, moneyView, workView } from "../lib/admin_rooms.js";
import { adminPage, viewingStrip } from "../lib/admin_page.js";
import { ownerPage } from "../lib/owner_page.js";
import { hendersonViews } from "./owner-still.mjs";
import { callerState, memoryCaller, saveCall } from "../lib/caller_data.js";
import { meetTimes } from "../lib/meet.js";
import { callsView } from "../lib/calls_room.js";
import { liveCheck } from "../lib/argo_live.js";
import { practiceState } from "../lib/practice.js";
import { todayView } from "../lib/today_room.js";

/** Two invented teams on the fixed day, and the calls they made: the shapes teamsView and callRows give. */
export function inventedTeams() {
  const team = (k, name, lead, who) => ({ id: `t${k}`, name, lead, states: k ? ["TX", "OK"] : [], every: !k, left: k ? 3100 : 11400, link: `https://www.hubricon.com/team#t${k}`,
    people: who.map(([n, called, talked, booked, wc, wt, wb], i) => ({ id: `r${k}${i}`, name: n, numbers: 300, called, talked, booked, week: { called: wc, talked: wt, booked: wb }, link: `https://www.hubricon.com/team#r${k}${i}` })) });
  const all = [team(0, "Dana's team", "Dana Cole", [["Ana Ruiz", 64, 11, 1, 402, 71, 5], ["Marcus Hill", 58, 9, 0, 377, 58, 3], ["Priya Raman", 0, 0, 0, 210, 40, 4]]), team(1, "Sam's team", "Sam Becker", [["Tom Price", 71, 8, 1, 455, 49, 2], ["Linh Tran", 33, 6, 0, 298, 37, 1]])];
  const teams = all.map((t) => ({ ...t, numbers: t.people.length * 300, called: t.people.reduce((n, p) => n + p.called, 0), talked: t.people.reduce((n, p) => n + p.talked, 0), booked: t.people.reduce((n, p) => n + p.booked, 0) }));
  return { day: "2026-12-04", perDay: 300, teams, left: [["TX", "Texas", 3100], ["OH", "Ohio", 5200], ["MI", "Michigan", 3100]].map(([state, name, numbers]) => ({ state, name, numbers })) };
}
/** Two invented closers and the demos they were given, one left for nobody: the shape closersView gives. */
export function inventedClosers(meets) {
  const all = [{ id: "c0", name: "Kim Vale" }, { id: "c1", name: "Lee Moss" }];
  return { closers: all.map((c) => ({ ...c, link: `https://www.hubricon.com/team#${c.id}` })), all, given: Object.fromEntries(meets.map((m, i) => [m.id, i === 1 ? null : all[i % 2].id])), rooms: Object.fromEntries(meets.map((m) => [m.id, "https://meet.google.com/abc-defg-hij"])) };
}
export function inventedCalls() {
  const leads = [["l0", "Bluff Machine Works", "Waco", "TX"], ["l1", "Cedar Metal Forming", "Canton", "OH"], ["l2", "Pike Plating", "Flint", "MI"], ["l3", "Vela Castings", "Tyler", "TX"], ["l4", "Osage Gear", "Dayton", "OH"]].map(([id, business, city, state]) => ({ id, business, city, state }));
  const outcomes = ["meet_booked", "no_answer", "voicemail", "not_interested", "callback", "no_answer", "voicemail", "wrong_number"], reps = inventedTeams().teams.flatMap((t) => t.people);
  const recent = outcomes.map((outcome, i) => ({ lead_id: leads[i % 5].id, rep_id: reps[i % 5].id, at: new Date(NOW.getTime() - (i * 7 + 3) * 60000).toISOString(), outcome, note: outcome === "callback" ? "At a customer's until 2." : null }));
  const days = [[28, 402, 55, 21, 2], [29, 0, 0, 0, 0], [30, 380, 52, 18, 3], [1, 344, 48, 20, 3], [2, 390, 57, 24, 3], [3, 61, 9, 4, 0], [4, 226, 34, 13, 2]].map(([d, dials, pickups, conversations, meets]) => ({ day: `2026-${d > 20 ? 11 : 12}-${String(d).padStart(2, "0")}`, dials, pickups, conversations, meets }));
  return { days, recent, leads, reps, callbacks: [{ business: "Osage Gear", city: "Dayton", state: "OH", rep_id: reps[4].id, callback_at: "2026-12-04T20:00:00Z" }],
    events: [["e", 9], ["a", 6], ["c", 4]].flatMap(([key, n]) => Array.from({ length: n }, () => ({ kind: "call_logged", occurred_at: "2026-12-03T16:00:00Z", payload: { objections: [key] } }))) };
}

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
  return { ...state, attempts, booked: done.booked };
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOW = new Date("2026-12-04T16:00:00Z");
const DAY = 86400000;
const ago = (d) => new Date(NOW.getTime() - d * DAY).toISOString();

/** An invented book of clients: who joined when, and who is paying. */
export function inventedRows() {
  const book = [
    ["Henderson Supply", 95, true],
    ["Brazos Restaurant Supply", 80, true],
    ["Cedar Creek Provisions", 64, true],
    ["Pecan Valley Foods", 52, true],
    ["Lone Star Paper", 47, true, "paused"],
    ["Hill Country Linen", 33, true],
    ["Gulf Coast Ice", 21, true],
    ["Knox Street Café", 14, false],
    ["Trinity Janitorial", 6, false],
  ];
  const clients = [], invoices = [], events = [], inputs = [], runs = [], log = [];
  book.forEach(([name, joined, paid, state], i) => {
    const id = `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
    clients.push({ id, company_name: name, created_at: ago(joined), status: "active", stripe_customer_id: `cus_invented_${i}` });
    // earlier months, so Money has a shape: what each was billed, back to when it joined
    for (let k = 1; k <= 5; k++) if (paid && joined > 30 * k) invoices.push({ client_id: id, status: "paid", amount_due: 2500, issued_at: ago(30 * k + 2) });
    if (paid) invoices.push({ client_id: id, status: "paid", amount_due: 2500, issued_at: ago(2 + i) });
    if (state === "paused") events.push({ id: 100 + i, kind: "self_serve_paused", client_id: id, payload: { resumes_at: new Date(NOW.getTime() + 16 * DAY).toISOString() }, occurred_at: ago(14) });
    inputs.push({ client_id: id, kind: "invoices", updated_at: ago(name === "Hill Country Linen" ? 13 : 2) });
  });
  for (let k = 0; k < 7; k++) events.push({ id: 200 + k, kind: "meet_booked", prospect_id: `p${k}`, occurred_at: ago(k + 1) });
  events.push(
    { id: 400, kind: "self_serve_cancel_requested", client_id: clients[5].id, payload: {}, occurred_at: ago(3) },
    { id: 401, kind: "exit_answer", client_id: clients[5].id, note: "Our busy season is over; we'll come back in March.", payload: {}, occurred_at: ago(3) },
    { id: 402, kind: "demo_done", prospect_id: "p0", payload: { business: "Blackland Produce", meet: "m3", answers: [
      { question: "How do your buyers order today?", answer: "Texts and voicemails, mostly after nine at night." },
      { question: "What happens when a regular goes quiet?", answer: "Honestly, I notice a month later." }] }, occurred_at: ago(1.2) },
    { id: 403, kind: "call_logged", prospect_id: "p5", payload: { business: "Comal Bakery Supply", objection: "We tried an ordering app and our chefs hated it." }, occurred_at: ago(0.8) },
    { id: 404, kind: "call_logged", prospect_id: "p6", payload: { business: "Llano Feed & Seed", objection: "Send me something in writing first." }, occurred_at: ago(1.8) },
  );
  for (let k = 0; k < 3; k++) events.push({ id: 300 + k, kind: "demo_done", prospect_id: `p${k}`, occurred_at: ago(k + 0.5) });
  const ids = clients.map((c) => c.id);
  runs.push({ client_id: ids[6], at: ago(0.2), what: "broken" });
  log.push(
    { client_id: ids[6], at: ago(0.2), what: "broken", detail: {} },
    { client_id: ids[3], at: ago(0.3), what: "found", detail: { finds: 3 } },
    { client_id: ids[3], at: ago(0.31), what: "read", detail: { invoice_lines: 2140 } },
    { client_id: ids[7], at: ago(0.6), what: "asked", detail: {} },
    { client_id: ids[5], at: ago(0.7), what: "done", detail: {} },
    { client_id: ids[0], at: ago(0.8), what: "pushed", detail: {} },
    { client_id: ids[4], at: ago(0.9), what: "tap", detail: {} },
  );
  const mcp = [0, 0, 0, 3, 3, 1].map((c, k) => ({ client_id: ids[c], at: ago(0.3 + k), method: "tools/call", tool: ["readings", "query", "try_list"][k % 3] }));
  const usage = ids.slice(0, 8).flatMap((id, k) => [
    { client_id: id, occurred_at: ago(2), service: "anthropic", unit: "input_tokens", quantity: 400_000 + 90_000 * k, item: "claude-opus-5" },
    { client_id: id, occurred_at: ago(2), service: "anthropic", unit: "output_tokens", quantity: 60_000 + 15_000 * k, item: "claude-opus-5" }]);
  const time = [[0, 45], [1, 30], [2, 90], [6, 25], [7, 60], [8, 75]].map(([c, m]) => ({ client_id: ids[c], occurred_on: ago(2).slice(0, 10), minutes: m }));
  const config = { "founder.hourly_rate_usd": { value: 150, basis: "placeholder" }, "rate.anthropic.claude-opus-5.input_usd_per_mtok": { value: 5, basis: "placeholder" },
    "rate.anthropic.claude-opus-5.output_usd_per_mtok": { value: 25, basis: "placeholder" } };
  const meets = [
    { id: "m1", business: "Trinity Machine Works", first_name: "Rosa", city: "Dallas", tz: "America/Chicago", starts_at: ago(-0.17), source: "call" },
    { id: "m2", business: "Bluff Dale Cabinets", first_name: "Wes", city: "Stephenville", tz: "America/Chicago", starts_at: ago(-3.05), source: "site" },
    { id: "m3", business: "Blackland Produce", first_name: "Ana", city: "Waco", tz: "America/Chicago", starts_at: ago(1.2), source: "call" },
    { id: "m4", business: "Comal Bakery Supply", first_name: "Joe", city: "New Braunfels", tz: "America/Chicago", starts_at: ago(3.1), source: "call", no_show_at: ago(3) },
    { id: "m5", business: "Llano Feed & Seed", first_name: null, city: "Llano", tz: "America/Chicago", starts_at: ago(4.1), source: "site" },
  ];
  // what each client's agent last reported: names, states and counts
  const argo = ids.slice(0, 6).map((client_id, k) => ({ client_id, what: "argo", at: ago(k === 5 ? 3 : 0.04), detail: { release: k === 4 ? "f27d6f1b" : "70427e1c", files_to: "2026-12-02",
    lists: [{ name: "Customers past their usual week", state: "shows", total: 4 + k }, ...(k === 1 ? [{ name: "Prices under what we agreed", state: "held", total: 0, why: "this release does not know its kind" }] : []),
      ...(k === 2 ? [{ name: "Late to pay", state: "needs", total: 0, why: "an invoice export with paid dates" }] : [])] } }));
  return { clients, invoices, events, inputs, runs, log, mcp, usage, time, config, meets, argo, cash: 1_862_400 };
}

const SHOTS = [
  { name: "desktop", width: 1440, height: 1060 },
  { name: "phone", width: 390, height: 2300, phone: true },
  { name: "desktop-today-empty", width: 1440, height: 900, empty: true },
  { name: "desktop-team", width: 1440, height: 1150, room: "teams" },
  { name: "phone-team", width: 390, height: 2000, phone: true, room: "teams" },
  { name: "desktop-calls", width: 1440, height: 1500, room: "calls" },
  { name: "desktop-practice", width: 1440, height: 900, room: "practice", ui: { step: 2, view: "thrown", objection: "e", hit: ["e"] } },
  { name: "desktop-clients", width: 1440, height: 1200, room: "clients" },
  { name: "desktop-viewing", width: 1440, height: 1000, viewing: true },
  { name: "desktop-money", width: 1440, height: 1150, room: "money" },
  { name: "desktop-demos", width: 1440, height: 900, room: "demos" },
  { name: "desktop-demos-open", width: 1440, height: 1000, room: "demos", open: true },
  { name: "phone-demos", width: 390, height: 1300, phone: true, room: "demos" },
  { name: "desktop-argo", width: 1440, height: 1200, room: "argo" },
  { name: "desktop-activity", width: 1440, height: 900, room: "activity" },
  { name: "desktop-caller", width: 1440, height: 900, room: "caller", ui: { step: 2, hit: [], timer: { mode: "on", label: "37:12", block: 2 } } },
  { name: "laptop-caller", width: 1280, height: 720, room: "caller", ui: { step: 3, hit: ["c"], timer: { mode: "on", label: "12:40", block: 2 } } },
  { name: "desktop-caller-objection", width: 1440, height: 900, room: "caller", ui: { step: 2, view: "objection", objection: "e", hit: ["e"], timer: { mode: "on", label: "08:03", block: 3 } } },
  { name: "desktop-caller-meet", width: 1440, height: 900, room: "caller", ui: { step: 4, panel: "meet", timer: { mode: "on", label: "21:40", block: 2 } }, meetTimes: true },
  { name: "desktop-caller-booked", width: 1440, height: 900, room: "caller", ui: { timer: { mode: "on", label: "19:02", block: 2 } }, booked: true },
  // the demo at hubricon.com/demo has stills of its own: node scripts/demo-still.mjs
];

function page(html, s) {
  const css = pathToFileURL(path.join(root, "assets", "hubricon.css")).href;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Private page · ${s.name}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600;14..32,800&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="${css}"><link rel="stylesheet" href="${css.replace("hubricon.css", "owner.css")}"><link rel="stylesheet" href="${css.replace("hubricon.css", "admin.css")}"><link rel="stylesheet" href="${css.replace("hubricon.css", "team.css")}"><style>body{margin:0;width:${s.width}px}</style></head><body>
${html}
</body></html>`;
}

function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/opt/pw-browsers/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = inventedRows();
  const caller = await inventedCaller();
  const view = { ...adminView(rows, { now: NOW }), work: workView(rows, { now: NOW }) };
  const money = moneyView(rows, { now: NOW }), demos = demosView({ ...rows, closers: inventedClosers(rows.meets) }, { now: NOW }), argo = argoView(rows, { now: NOW }), log = activityLog(rows);
  const teams = inventedTeams(), calls = callsView(inventedCalls(), teams, { now: NOW });
  const today = todayView({ view, demos, calls, teams }, { now: NOW }), empty = todayView({ view: adminView({}, { now: NOW }), demos: demosView({}, { now: NOW }), calls: callsView(), teams: { teams: [], left: [] } }, { now: NOW });
  const check = { ...await liveCheck({ env: { VERCEL_GIT_COMMIT_SHA: "70427e1c", VERCEL_GIT_COMMIT_MESSAGE: "The private page says what to do next", SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x", CHECKOUT_TOKEN_SECRET: "x", RESEND_API_KEY: "x", STRIPE_TEST_SECRET_KEY: "sk_test_x", STRIPE_CHECKOUT_PRICE_ID: "x" }, reach: { database: async () => {} }, now: NOW, clock: () => 0 }) };
  const henderson = (await hendersonViews()).live;
  const dir = path.join(tmpdir(), "hubricon-admin");
  mkdirSync(dir, { recursive: true });
  const out = path.join(root, "docs", "review");
  mkdirSync(out, { recursive: true });
  const only = process.argv.includes("--pages");
  const exe = only ? null : browser();
  if (!only && !exe) { console.error("admin-still: no Chrome or Edge found; run with --pages for the pages only."); process.exit(1); }
  for (const s of SHOTS) {
    const w = s.phone ? s.width - 24 : Math.min(1280, s.width - 40);
    const ui = { ...s.ui, ...(s.meetTimes ? { times: meetTimes(NOW, "America/Chicago") } : {}), ...(s.booked ? { booked: caller.booked } : {}) };
    const html = s.viewing
      ? `<div class="is-viewing">${viewingStrip(henderson.business)}${ownerPage(henderson, { room: "home", width: w, height: Math.round(w * 0.69) })}</div>`
      : adminPage(view, { width: w, phone: s.phone, room: s.room ?? "today", today: s.empty ? empty : today, teams, calls, check, practice: practiceState(), money, demos, argo, log, push: "off", caller, callerUi: ui, booked: s.open ? caller.booked : null });
    const file = path.join(dir, `${s.name}.html`);
    writeFileSync(file, page(html, s));
    if (only) { console.log(file); continue; }
    const shot = path.join(out, `admin-${s.name}.png`);
    execFileSync(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${s.width},${s.height}`,
      "--force-device-scale-factor=2", "--virtual-time-budget=6000", `--screenshot=${shot}`, pathToFileURL(file).href], { stdio: "ignore" });
    console.log(`${s.name}: ${path.relative(root, shot)}`);
  }
}
