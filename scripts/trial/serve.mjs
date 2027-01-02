#!/usr/bin/env node
/**
 * The signed-in product, live, on a proving-ground company: for looking at it and for filming it.
 *
 *   node scripts/trial/serve.mjs [ashgrove|corvale] [--day 12] [--port 4173] [--lists] [--gaps] [--drafts] [--proposals] [--slips] [--papers] [--new] [--mcp-key]
 *
 * Prints one address. Opening it signs that browser in as the invented owner and lands on /app: the real page (app.html,
 * assets/owner-app.js) asking the real route (lib/owner_route.js handleOwner), whose store is the trial's own
 * (scripts/trial/trial.mjs) on that day, held in this process's memory. Tabs switch, Build it keeps a gap and hands it
 * to an LLM, Take it out removes it. Nothing is sent or charged, and
 * nothing outlives the process: stop it and start it again, and the company is as it was.
 *
 * The owner starts as they are after the call: its three answers carried, one piece of software their own LLM wrote turned on (Deliveries), and
 * no list. With --lists they also keep a few plain ones of their own files (scripts/trial/kept_lists.mjs). The lists Hubris made from
 * those answers before 2026-12-29 (who is late, who owes, who is behind on price) are on no invented company; only the tests of the code that still reads one ask for them. With --gaps they have also said each gap round three has them bring in a later month (scripts/trial/gaps.mjs),
 * as the stills show them (scripts/trial/still.mjs). With --drafts their own AI has kept a price change and an order for
 * them, made from the company's own invoices and bills (lib/owner_needs.js). With --proposals their own AI has proposed
 * three changes, which wait for their yes (lib/owner_proposals.js). With --slips three mistakes are typed into the last weeks of their files, a
 * decimal, a zero and a bill entered twice (lib/odd.js shows them). The clock starts on the trial's day and runs on from there.
 *
 * /files/next-invoices.csv and /files/next-bills.csv are the next files they would send: last week again, and this one.
 *
 * With --new nothing has been sent yet: the owner signs in to the first step of onboarding (lib/onboarding.js), and the
 * company's own exports are at /files/invoices.csv, /files/bills.csv and /files/statement.csv to send.
 *
 * It listens on 127.0.0.1 only and serves app.html, /assets, /lib and three files beside them, nothing else of the
 * repo. /signed-out opens the sign-in screen instead, and the sign-in works end to end with a passkey of the
 * browser's (a code "sent" to owner@invented.example is printed, never mailed). A key made under Connect your AI works at
 * /mcp/<the key> on this address, for an MCP client on this machine. Not here: the plan (no Stripe), alerts, the service worker. A person added under Your people signs in at /signed-out;
 * /as/sales, /as/office, /as/warehouse and /as/manager each sign the browser in as someone in that role.
 * With --papers the Papers screen reads the invented papers of scripts/trial/papers.mjs (written to .cache/trial/papers/
 * to be chosen by hand). No model is called: a stand-in knows those papers and answers with what is printed on them.
 * Every company, owner and sentence is invented, and the screens say so.
 *
 *   appOf({ key, day, lists, piece, gaps, drafts, folder, papers, today, fresh })   -> { fetch(request) -> Response, business, mails }   the same, with no socket (tests)
 *     lists: true, a few plain lists of their own files; "before", the ones Hubris made until 2026-12-29, for the tests of the code that reads them; piece: true, Deliveries written through the connector, on, with three drops going out today
 *     quickbooks: true, an invented company's QuickBooks answered here (lib/qbo_fakes.mjs), returned as `intuit`
 *     database: true, an invented shop's database answered here (lib/live_database_fakes.mjs). Its password is "right"
 *     github: a stand-in GitHub (lib/github_fakes.mjs), and the owner's own software may be kept there (lib/owner_github.js)
 *     folder: { "daily/nov.csv": text }, a drop folder made here, and live connections on (docs/build/LIVE.md; off
 *     everywhere else). Its key's secret is "right"; any other is refused
 */
import http from "node:http";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { COMPANIES } from "./companies.mjs";
import { runTrial } from "./trial.mjs";
import { SIGNUP } from "./world.mjs";
import { GAPS } from "./gaps.mjs";
import { memoryStore } from "../../lib/agent_store.js";
import { answer as bareOnly } from "../../middleware.js";
import { handleOwner, ownerOfSession } from "../../lib/owner_route.js";
import { handleSignIn, startSession } from "../../lib/sign_in_server.js";
import { memorySignInStore } from "../../lib/sign_in_fakes.mjs";
import { fakeDb } from "../../lib/checkout_fakes.mjs";
import { mapShape, ontologyOf } from "../../lib/ontology.js";
import { GIVEN, ROLES } from "../../lib/access.js";
import { sayGap } from "../../lib/owner_gaps.js";
import { memoryLiveStore } from "../../lib/live_store.js";
import { QBO_ENV, fakeIntuit, make } from "../../lib/qbo_fakes.mjs";
import { fakeDatabase, shopTables } from "../../lib/live_database_fakes.mjs";
import { LiveError } from "../../lib/live_net.js";
import { readOwn } from "../../lib/own.js";
import { keepProposal, proposeLists } from "../../lib/own_propose.js";
import { lookAt } from "../../lib/own_watch.js";
import { mcpAnswer } from "../../lib/owner_mcp.js";
import { openJobs, plainLists } from "./kept_lists.mjs";
import { LISTS_BEFORE } from "../../lib/mcp/lists_before.mjs";
import { handleMcp } from "../../lib/mcp/routes.js";
import { handleConnect } from "../../lib/connect.js";
import { knownClient } from "../../lib/client_document.js";
import { RATE as MADE_RATE } from "../../lib/built/door.js";
import { EXAMPLES } from "../../lib/mcp/build_guide.js";
import { keptBy } from "../../lib/built/kept.js";
import { isShared } from "../../lib/built/live.js";
import { memoryBuilt } from "../../lib/built/store.js";
import { SlidingWindow } from "../../lib/ratelimit.js";
import { connectorDb } from "./connector.mjs";
import { nextBills, nextInvoices } from "./next_files.mjs";
import { PAPERS, paperFile, standIn } from "./papers.mjs";

const here = fileURLToPath(import.meta.url), root = path.resolve(path.dirname(here), "../..");
const DAY = 86400000, ID = "trial";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
/** What is served beside /assets and /lib: the page itself and what its head names. */
const ROOT_FILES = { "/app": "app.html", "/connect": "connect.html", "/built-frame": "built-frame.html", "/app.webmanifest": "app.webmanifest", "/favicon.svg": "favicon.svg", "/apple-touch-icon.png": "apple-touch-icon.png" };
const FOLDERS = ["assets", "lib"];
/** The headers production sends with a page, read from the file that sets them, so a policy is tried here as it ships. */
const { headers: HEADERS, rewrites: REWRITES } = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8"));
const headersFor = (p) => Object.fromEntries(HEADERS.filter((h) => h.source === p).flatMap((h) => h.headers.map((x) => [x.key.toLowerCase(), x.value])));

const notHere = () => new Response("Not here.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
function file(rel, more = {}) {
  const full = path.resolve(root, rel);
  try { if (!statSync(full).isFile()) return notHere(); } catch { return notHere(); }
  return new Response(readFileSync(full), { status: 200, headers: { "content-type": TYPES[path.extname(full)] ?? "application/octet-stream", "cache-control": "no-store", ...more } });
}

/**
 * Three mistakes typed into the last weeks of the invented files: a price's decimal, a quantity's zero, a bill twice. And
 * two stalls: a customer who has paid nothing for 11 weeks, and a purchase order that never came among ones that did.
 */
async function slipInto(store, at) {
  const { rows, bills } = await store.inputs(ID), copy = rows.map((l) => ({ ...l })), pairs = new Map(), regular = [];
  // typed wrong on something sold, never on a credit
  for (const l of copy) if (l.cents > 0) { const k = `${l.who}|${l.code}`; pairs.set(k, (pairs.get(k) ?? 0) + 1); if (pairs.get(k) > 6) regular.push(l); }
  const [price, qty] = [regular.at(-3), regular.findLast((l) => l.who !== regular.at(-3).who && l.code !== regular.at(-3).code)];
  price.unitCents = Math.round(price.unitCents / 10); price.cents = price.unitCents * price.qty;
  qty.qty *= 10; qty.cents = qty.unitCents * qty.qty;
  const last = bills.findLast((b) => !b.credit), again = bills.filter((b) => b.when === last.when && b.supplier === last.supplier).map((b, i) => ({ ...b, line: bills.length + 100 + i }));
  const end = Date.parse(rows.reduce((m, r) => (r.when > m ? r.when : m), "")), back = (iso, n) => new Date(Date.parse(iso) - n * DAY).toISOString().slice(0, 10), since = new Date(end - 77 * DAY).toISOString().slice(0, 10);
  const counts = new Map();
  for (const l of copy) if (l.paid >= since && l.who !== price.who && l.who !== qty.who) counts.set(l.who, (counts.get(l.who) ?? 0) + 1);
  const stops = [...counts].sort((a, b) => b[1] - a[1])[0][0];
  for (const l of copy) if (l.who === stops && l.paid >= since) delete l.paid;
  const lost = bills.findLast((b) => !b.credit && b.when < back(last.when, 28)), nos = [...new Set(bills.filter((b) => !b.credit).map((b) => b.bill))];
  const pos = bills.filter((b) => !b.credit).map((b, i) => ({ line: i + 2, po: `PO-${1000 + nos.indexOf(b.bill)}`, supplier: b.supplier, what: b.what, code: b.code, qty: b.qty, ordered: back(b.when, 7 + (nos.indexOf(b.bill) % 5)), received: b.bill === lost.bill ? null : b.when }));
  await store.putInput(ID, "invoices", { name: "sales.csv", rows: copy, at });
  await store.putInput(ID, "bills", { name: "bills.csv", rows: [...bills.filter((b) => b.bill !== lost.bill), ...again], at });
  await store.putInput(ID, "purchase_orders", { name: "purchase-orders.csv", rows: pos, at });
}

/** Three changes an owner's AI might propose on their biggest customers' own things (every word invented). */
function proposalsFor(inputs, today) {
  const ont = ontologyOf(inputs), [a, b] = [...ont.things("customer")].sort((x, y) => y.spend_usd - x.spend_usd);
  const on = (x) => ({ kind: "customer", key: x._key, title: x._title }), pays = ont.linked(a, "pays").find((p) => p.current && p.unit_price_usd > 0);
  return [
    { action: "set_agreed_price", target: on(a), args: { item: pays.item, unit_price_usd: Math.round(pays.unit_price_usd * 104) / 100, from: today }, why: "You told me you agreed a 4% rise with them on the phone." },
    { action: "log_quote", target: on(b), args: { date: today, total_usd: 1840, what: "The spring order, delivered in two drops" }, why: "You asked me to write up this quote for them." },
    { action: "edit", target: on(b), args: { property: "kind", value: "Machine shop" }, why: "You described them this way while we wrote the quote." },
  ];
}

/** The books of an invented company that keeps them in QuickBooks: a year of orders from three customers, up to today. */
function invented(today) {
  const { item, ref, sale, payment, bought } = make, back = (n) => new Date(Date.parse(today) - n * DAY).toISOString().slice(0, 10);
  const things = [["Bracket, 4 inch", "QB-104", 1.85], ["Hinge pin", "QB-220", 0.62], ["Mounting plate", "QB-310", 7.4]].map(([name, Sku, price], i) => ({ it: item(i + 1, name, { Sku, QtyOnHand: 400 - i * 120, PrefVendorRef: ref(9, "Quickstep Metals") }), of: ref(i + 1, name), price }));
  const Invoice = [], Payment = [], who = ["QuickBooks Test Fabrication", "Juniper Test Millwork", "Harrow Test Racking"];
  for (let n = 0; n < 36; n++) {
    const days = 5 + (35 - n) * 10, owed = n >= 32, a = things[n % 3], b = things[(n + 1) % 3];
    Invoice.push(sale(n + 1, who[n % 3], back(days), [[a.of, 40 + (n % 5) * 10, a.price], [b.of, 20, b.price]], { DueDate: back(days - 30), ...(owed ? {} : { Balance: 0 }) }));
    if (!owed) Payment.push(payment(100 + n, back(Math.max(1, days - 24)), n + 1));
  }
  return { Item: things.map((t) => t.it), Invoice, Payment, Bill: [bought(200, "Quickstep Metals", back(40), [[things[0].of, 500, 0.9]])], PurchaseOrder: [bought(210, "Quickstep Metals", back(6), [[things[1].of, 900, 0.3]], { DocNumber: "QB-PO-7", POStatus: "Open" })] };
}

export async function appOf({ key = "ashgrove", day = 12, lists = false, piece = false, gaps = false, drafts = false, folder = null, quickbooks = false, database = false, github = null, proposals: proposing = false, slips = false, papers = false, today = null, fresh = false, built = memoryBuilt(undefined, { sharing: isShared(process.env) }) } = {}) {
  const company = COMPANIES[key];
  if (!company) throw new Error(`no company "${key}": one of ${Object.keys(COMPANIES).join(", ")}`);
  const trial = await runTrial({ company, months: 0, days: day });
  const { startedAt, setup } = trial.live;
  const store = fresh ? memoryStore({ clients: { [ID]: {} } }) : trial.live.store;
  // the trial's day, an hour after its last run, and on from there at the wall clock's pace
  // (or a day it is told is today, with no morning run between: the files are then as old as that makes them)
  const base = today ? Date.parse(`${today}T16:00:00Z`) : Date.parse(`${SIGNUP}T15:00:00Z`) + day * DAY + 3600000, began = Date.now(), at = new Date(base).toISOString();
  let ahead = 0;   // app.later(ms): the same business on another day
  const now = () => new Date(base + ahead + (Date.now() - began));

  if (github) github.now = now;
  if (slips && !fresh) await slipInto(store, at);

  // the owner after the call: the three answers carried, and, where asked for, each list the product used to build from them kept
  if (!fresh) {
    const inputs = await store.inputs(ID), asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
    const discovery = { bend: company.heard.bend, gaps: company.heard.gaps, wish: company.heard.wish };
    const proposals = lists === "before" ? proposeLists({ inputs, asOf, discovery, kept: [] }) : [];
    let kept = [], said = [];
    if (lists === true) kept = plainLists(key, at, inputs);
    if (lists === "before") for (const p of proposals.filter((x) => x.from === "discovery")) kept = keepProposal(kept, p.key, proposals, at).list ?? kept;
    if (gaps) for (const g of GAPS[key].filter((x) => typeof x.when === "number")) said = sayGap(said, g.said, new Date(base - (7 - g.when) * DAY).toISOString()).list ?? said;
    await store.putInput(ID, "setup", { rows: { ...inputs.setup, discovery, gaps: said, ...(lists === true ? { entered: { ...inputs.setup.entered, job: openJobs(inputs, at) } } : {}) }, at });
    await store.putInput(ID, "own", { name: "Your own", rows: kept, at });
    // the morning pass's last look at those lists (lib/own_watch.js), as it was a week ago on the files as they then
    // stood, so Today marks who has come onto one since, as it would for an owner with the hourly pass running
    const weekAgo = new Date(Date.parse(`${asOf}T12:00:00Z`) - 7 * DAY).toISOString().slice(0, 10);
    const { look } = lookAt(kept, { ...inputs, rows: inputs.rows.filter((r) => r.when <= weekAgo) }, weekAgo, { today: weekAgo });
    await store.log({ client_id: ID, at: `${weekAgo}T14:00:00Z`, trigger: "catch_up", what: "lists_watched", detail: look });
  }

  if (drafts && !fresh) {
    const inputs = await store.inputs(ID);
    const sold = inputs.rows.findLast((r) => r.code && r.unitCents > 0 && r.cents > 0), bought = (inputs.bills ?? []).findLast((r) => r.code && r.supplier);
    const item = (r) => ({ code: r.code, item: r.what });
    if (sold) store.draftsKept.push({ id: randomUUID(), client_id: ID, status: "waiting", created_at: at, kind: "price", draft: { kind: "price", to: sold.who, asked: `Put ${sold.what} up 4% for ${sold.who}`, words: "Our cost on this went up. The new price starts with your next order.", items: [{ ...item(sold), unit_price_usd: Math.round(sold.unitCents * 1.04) / 100, was_usd: sold.unitCents / 100 }] } });
    if (bought) store.draftsKept.push({ id: randomUUID(), client_id: ID, status: "waiting", created_at: at, kind: "order", draft: { kind: "order", to: bought.supplier, asked: `Order more ${bought.what}`, words: null, items: [{ ...item(bought), qty: 24 }] } });
  }
  if (proposing && !fresh) proposalsFor(await store.inputs(ID), at.slice(0, 10)).forEach((change, i) => store.proposed.push({ id: `invented-${i + 1}`, client_id: ID, change, status: "waiting", created_at: at }));

  // one sign-in, made here and good for this run only (Hubricon's own sign-in, lib/sign_in_server.js): the door opens a
  // session for the invented owner and sets its cookie, as a passkey would; the route asks whose it is and which
  // business is theirs. The sign-in screen works too: signed out, a code "sent" to the owner's address is printed here
  const owner = { id: "0f6d5a7e-1c2b-4d3e-8f90-a1b2c3d4e5f6", email: "owner@invented.example" };
  const mails = [];
  const signInEnv = { SIGN_IN_SECRET: randomUUID() };
  const mail = async (to, m) => { mails.push({ to, ...m }); console.error(`(nothing sent) to ${to}: ${m.text.split("\n")[0]}`); return { ok: true }; };
  // the same tables the route asks in production, in memory: a person the owner adds in Settings signs in here too
  // (lib/people.js). A Supabase token is no session here: only the cookie is
  const db = fakeDb({ clients: [{ id: ID, company_name: setup.business, contact_name: setup.owner, retainer_started_at: startedAt }], client_users: [{ user_id: owner.id, client_id: ID, role: "owner" }] }, { users: [owner] });
  const signIn = memorySignInStore({ users: db.users });
  const env = { SUPABASE_URL: "in-memory", SUPABASE_SERVICE_ROLE_KEY: "in-memory", ...(quickbooks ? QBO_ENV : {}), ...(folder || quickbooks || database ? { HUBRIS_LIVE: "on", LIVE_KEY: Buffer.alloc(32, 7).toString("base64url") } : {}), ...(folder || database ? { HUBRIS_LIVE_OTHER: "on" } : {}), ...(github?.env ?? {}) };
  const intuit = quickbooks ? fakeIntuit({ now, books: invented(at.slice(0, 10)), company: "Ledger Test Works" }) : null;
  const live = memoryLiveStore(), reach = { ...(github ? { github: github.fetch } : {}), ...(intuit ? { fetch: intuit.fetch } : {}), ...(database ? { openDatabase: fakeDatabase({ tables: shopTables() }).openDatabase } : {}), ...(folder ? {
    listFolder: async (s) => {
      if (s.secretAccessKey !== "right") throw new LiveError("The drop folder's key was refused. It needs to be allowed to list the folder and read its files.");
      return Object.entries(folder).filter(([k]) => k.startsWith(s.prefix)).map(([k, t]) => ({ key: k, tag: `${t.length}`, at, bytes: t.length }));
    },
    getFile: async (_s, k) => folder[k],
  } : {}) };

  /** Someone the owner added, with a role's own defaults (lib/access.js): made the first time their door is opened. */
  function staffOf(role) {
    const id = `staff-${role}`, email = `${role}@invented.example`;
    if (!db.users.some((u) => u.id === id)) {
      db.users.push({ id, email });
      db.store.business_people = [...(db.store.business_people ?? []), { id, client_id: ID, user_id: id, email, name: "Sam Invented", role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, added_at: now().toISOString(), removed_at: null }];
    }
    return id;
  }

  // the software the owner's own Claude writes (docs/build/BUILDER.md): held in memory, one store for the app and the connector
  const madeWith = built && { store: built, cache: keptBy(), limiter: new SlidingWindow(MADE_RATE) };

  const app = { client: (id) => knownClient(id), later: (ms) => { ahead += ms; } };
  const door = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Hubricon.com</title></head><body><script>
localStorage.removeItem("hubricon_sitting");
location.replace("/app" + location.hash);
</script></body></html>`;

  async function fetchApp(request) {
    const url = new URL(request.url);
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { return notHere(); }
    env.INTAKE_BASE_URL ??= url.origin;
    if (p === "/api/owner") return handleOwner(request, { env, db, makeStore: () => store, makeLive: () => live, reach, makeStripe: null, makeAnthropic: papers ? () => standIn() : null, hagen: null, signIn: () => signIn, built: madeWith, now });
    // the owner's own AI, with the key they made in the app: the real connector over this company's store (scripts/trial/connector.mjs), so
    // any AI on this machine can be connected to the invented business with the link the app gives
    if (p === "/mcp" || p.startsWith("/mcp/")) return handleMcp(p === "/mcp" ? request : new Request(`${url.origin}/api/mcp?k=${encodeURIComponent(p.slice(5))}`, { method: request.method, headers: request.headers, body: request.method === "POST" ? await request.text() : undefined }), { env, makeDb: () => connectorDb({ db, store, id: ID, business: setup.business, now }), built: madeWith, more: lists ? LISTS_BEFORE : [], now });
    // the owner's LLM signing in (lib/connect.js), at the addresses vercel.json gives it. client: a stand-in for reading an app's own file
    const to = REWRITES.find((r) => r.source === p && r.destination.startsWith("/api/connect?"))?.destination ?? (p === "/api/connect" ? p + url.search : null);
    if (to) return handleConnect(new Request(url.origin + to, { method: request.method, headers: request.headers, body: request.method === "POST" ? await request.text() : undefined }),
      { env: { ...env, ...signInEnv }, db, signIn, store, who: (r, at) => ownerOfSession(db, signIn, r, at), client: (id) => app.client(id), now });
    if (p === "/api/signin") return handleSignIn(request, { env: signInEnv, store: signIn, now, mail });
    if (request.method !== "GET") return notHere();
    const role = p.match(/^\/as\/([a-z]+)$/)?.[1];
    if (p === "/" || GIVEN.includes(role)) {
      const { cookie } = await startSession(signIn, { userId: role ? staffOf(role) : owner.id, now: now() });
      return new Response(door, { status: 200, headers: { "content-type": TYPES[".html"], "cache-control": "no-store", "set-cookie": cookie } });
    }
    if (p === "/signed-out") return new Response(door.replace('location.replace("/app" + location.hash);', 'location.replace("/app");'), { status: 200, headers: { "content-type": TYPES[".html"], "cache-control": "no-store", "set-cookie": "__Host-hubricon_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict" } });
    const sent = fresh && p.match(/^\/files\/(invoices|bills|statement)\.csv$/)?.[1];
    if (sent) return new Response(trial.live.world.files(day)[sent], { status: 200, headers: { "content-type": "text/csv; charset=utf-8" } });
    // the next file this owner would send, overlapping the last (scripts/trial/next_files.mjs)
    const next = p.match(/^\/files\/next-(invoices|bills)\.csv$/)?.[1];
    if (next) { const i = await store.inputs(ID); return new Response(next === "invoices" ? nextInvoices(i.rows) : nextBills(i.bills), { status: 200, headers: { "content-type": "text/csv; charset=utf-8" } }); }
    if (p === "/built-frame") { const said = bareOnly(request, true); if (!said.headers.has("x-middleware-next")) return said; }
    if (ROOT_FILES[p]) return file(ROOT_FILES[p], headersFor(p));
    // only what lies inside /assets and /lib: a path that climbs out of them is not here
    const folder = FOLDERS.find((f) => p.startsWith(`/${f}/`));
    if (!folder || p.includes("\0")) return notHere();
    const full = path.resolve(root, `.${p}`);
    return full.startsWith(path.join(root, folder) + path.sep) ? file(path.relative(root, full)) : notHere();
  }
  // a list composed for this owner, kept as Hubris's builder keeps one (lib/own.js readOwn checks it)
  const keep = async (raw) => {
    const had = await store.inputs(ID), r = readOwn(raw, { ...had, map: mapShape(had.setup) });
    if (r.say) throw new Error(r.say);
    await store.putInput(ID, "own", { name: "Your own", rows: [...(had.own ?? []), r.own], at });
  };
  // a line of who opened what (lib/people.js logSeen), for a day before this run began
  const saw = (l) => (db.store.access_log ??= []).push({ client_id: ID, user_id: owner.id, email: owner.email, role: "owner", kind: null, key: null, hidden: [], ...l });
  /** The connector's link, as the owner copies it from Settings: made with the owner's own yes, here by whoever runs this. */
  const connect = async (origin) => {
    const r = await mcpAnswer({ db, store, clientId: ID, body: { do: "key" }, now: now() });
    const key = /hbr_mcp_[\w-]+/.exec(r.body?.mcp?.link ?? "")?.[0];
    return key ? `${origin}/mcp/${key}` : null;
  };
  // a piece their own LLM wrote and they turned on, through the same two doors: the connector, then the owner's own press
  if (piece && madeWith && !fresh) {
    const at_ = "http://127.0.0.1", link = await connect(at_), cookie = (await fetchApp(new Request(`${at_}/`))).headers.get("set-cookie").split(";")[0];
    const post = async (to, body, more = {}) => { const r = await fetchApp(new Request(to, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...more }, body: JSON.stringify(body) })), said = await r.text(); if (!r.ok || /"isError":true/.test(said)) throw new Error(`the piece didn't go on: ${said.slice(0, 300)}`); return said; };
    const made = (body) => post(`${at_}/api/owner`, { made: body }, { cookie, origin: at_, "sec-fetch-site": "same-origin" });
    const wrote = await post(link, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "software_write", arguments: { files: EXAMPLES.deliveries } } }, { "mcp-protocol-version": "2025-06-18" });
    const id = /piece (p\d+)/.exec(wrote)[1], who = ontologyOf(await store.inputs(ID)).things("customer").slice(0, 3).map((c) => c._title);
    await made({ do: "on", piece: id, n: 1 });
    await made({ do: "save", piece: id, n: 1, ops: [{ do: "add", kind: "truck", values: { truck: "Blue truck", pallets: 12 } }, ...who.map((customer, i) => ({ do: "add", kind: "drop", values: { drop: `Drop ${i + 1}`, customer, truck: "Blue truck", goes: at.slice(0, 10), pallets: 2 + i, step: "Planned" } }))] });
  }
  Object.assign(app, { fetch: fetchApp, connect, built, saw, business: setup.business, owner: setup.owner, day, mails, signIn, store, db, id: ID, keep, live, intuit, now });
  return app;
}

/** The app behind a socket on this machine only. Port 0 takes any free one. -> { server, url } */
export async function listen(app, port = 4173) {
  const server = http.createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      const r = await app.fetch(new Request(`http://127.0.0.1:${server.address().port}${req.url.startsWith("/") ? req.url : "/"}`, { method: req.method, headers, body }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      // sent on as it comes, so a file watched on its way through (lib/watched.js) is seen here as it is in production
      if (r.body) for await (const part of r.body) res.write(part);
      res.end();
    } catch (err) {
      res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      res.end(`The trial's server broke: ${String(err?.message ?? err)}`);
    }
  });
  // a test busy working out the truth holds this process up for seconds: an idle connection closed in that time was the
  // one its next request went out on, and the test failed with "fetch failed"
  server.keepAliveTimeout = 0;
  await new Promise((done, failed) => { server.once("error", failed); server.listen(port, "127.0.0.1", done); });
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
  const key = args.find((a, i) => !a.startsWith("--") && !String(args[i - 1]).startsWith("--")) ?? "ashgrove";
  const app = await appOf({ key, day: Number(opt("--day", 12)), lists: args.includes("--lists"), piece: true, gaps: args.includes("--gaps"), drafts: args.includes("--drafts"), proposals: args.includes("--proposals"), slips: args.includes("--slips"), papers: args.includes("--papers"), fresh: args.includes("--new") });
  if (args.includes("--papers")) {
    const dir = path.join(root, ".cache/trial/papers");
    mkdirSync(dir, { recursive: true });
    for (const p of PAPERS) { const f = paperFile(p); writeFileSync(path.join(dir, f.name), Buffer.from(f.data, "base64")); }
    console.error(`Invented papers to send: ${dir}`);
  }
  const { url } = await listen(app, Number(opt("--port", 4173)));
  console.error(`${app.business}, an invented company, on day ${app.day} after signing, signed in as ${app.owner}. Rooms: ${url}#home, ${url}#built, ${url}#wiring. Ctrl-C stops it and forgets everything done here.`);
  console.log(url);
  if (args.includes("--mcp-key")) console.log(await app.connect(url.replace(/\/$/, "")));
}
