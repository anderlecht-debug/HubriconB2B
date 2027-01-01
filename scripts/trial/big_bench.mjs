#!/usr/bin/env node
/**
 * The signed-in product on the files of a mid-size business, timed step by step.
 *
 *   node scripts/trial/big_bench.mjs [--lines 120000] [--json] [--keep folder]
 *
 * --keep writes each answer to a file in that folder. Two runs kept before and after a change made only for speed must
 * be the same, byte for byte: diff -r before after
 *
 * An invented wholesaler (every name and figure made up): 1,200 customers, 6,000 items, three years of invoice lines and
 * a seventh as many bill lines. Its exports go through the app's one door (lib/owner_route.js handleOwner) as a
 * browser sends them, then each screen an owner opens is asked for, over a store that writes and reads its rows as JSON,
 * as the database does. What is not here: the network, and the database's own time.
 *
 * A stock count of every item and three years of purchase orders, some of them still to come, are sent last, so this
 * week's orders (lib/buying.js) are timed at that size and the screens before them stay comparable with older runs.
 *
 * Last come the two pieces of software the build guide shows (lib/built/), as their screens ask for them: once on a server that has
 * read nothing of this business yet, then again on one that has. --built times those alone, after the files.
 *
 *   bigFiles({ lines }) -> { invoices, bills, count, orders }      the same text every time
 *   bigApp({ lines, now }) -> { ask(method, query, body), files, store, id, built }      now: a clock of the caller's own
 */
import { gzipSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { memoryStore } from "../../lib/agent_store.js";
import { fakeDb } from "../../lib/checkout_fakes.mjs";
import { handleOwner } from "../../lib/owner_route.js";
import { memorySignInStore } from "../../lib/sign_in_fakes.mjs";
import { startSession } from "../../lib/sign_in_server.js";
import { checkedNow } from "../../lib/built/door.js";
import { keptBy } from "../../lib/built/kept.js";
import { memoryBuilt } from "../../lib/built/store.js";
import { EXAMPLES } from "../../lib/mcp/build_guide.js";
import { ontologyOf } from "../../lib/ontology.js";

/** The day it is for this company, whatever the clock says. */
export const TODAY = "2026-12-14";
const DAY = 86400000, FROM = Date.parse("2023-12-15T12:00:00Z"), DAYS = 1094;
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const FIRST = "Harlow Kestrel Brightwater Tamarack Osprey Fenwick Larkin Redfern Stonebridge Calloway Wexford Ironvale Northgate Alder Corbin Thistle Marlow Pinecrest Dunmore Eastlake Fairmont Granger Hollis Ingram Jasper Kirkwood Linden Millbrook Norwood Oakhurst Prescott Quarry Ridgeway Sheffield Tilden Underwood Vantage Westbrook Yarrow Zephyr".split(" ");
const LAST = ["Machine", "Fabrication", "Mechanical", "Equipment Repair", "Manufacturing", "Precision", "Steel Works", "Industrial Services", "Tool & Die", "Welding", "Plumbing Supply", "Contractors", "Hydraulics", "Millwork", "Plastics", "Foundry", "Electric", "Marine", "Packaging", "Foods", "Conveyor", "Pump & Valve", "Sheet Metal", "Castings", "Builders", "Restoration", "Truck Parts", "Farm Supply", "Coatings", "Sign Co"];
const FAMILY = [["Hex cap screws", "HCS"], ["Hex nuts", "NUT"], ["Flat washers", "WSH"], ["Wedge anchors", "ANC"], ["Threaded rod", "TRD"], ["Cut-off wheels", "COW"], ["Flap discs", "FLD"], ["Grinding wheels", "GRW"], ["Carbide end mills", "EM"], ["Carbide inserts", "INS"], ["Drill bits", "DRL"], ["Cutting fluid", "CTF"], ["Hydraulic hose", "HYH"], ["Hose fittings", "HYF"], ["Quick couplers", "QDC"], ["Welding wire", "WWR"], ["Stick electrodes", "ROD"], ["Contact tips", "TIP"], ["Cut-resistant gloves", "GLV"], ["Safety glasses", "GLS"], ["Ear plugs", "EAR"], ["Absorbent pads", "ABS"], ["Ball valves", "BLV"], ["Pipe nipples", "PIP"], ["Roller chain", "RCH"], ["V-belts", "VBT"], ["Pillow block bearings", "PBB"], ["Cable ties", "CBT"], ["Shop rags", "RAG"], ["Epoxy adhesive", "EPX"]];
const SIZES = ["1/4", "5/16", "3/8", "7/16", "1/2", "9/16", "5/8", "3/4", "7/8", "1", "1-1/8", "1-1/4", "1-1/2", "1-3/4", "2", "2-1/2", "3", "4", "5", "6"];
const GRADES = ["zinc", "stainless", "grade 5", "grade 8", "black oxide", "brass", "galvanized", "plain", "316 stainless", "nylon"];
const MAKERS = "NORDEN FASTENER|HALVARD ABRASIVES|TESSON TOOLING|MERIDIAN FLUID POWER|CALDER WELDING PRODUCTS|PRESCOTT SAFETY|OSTLER VALVE|VANTREY BEARING|DELMONT CHAIN|KIRBY CHEMICAL".split("|");
const q = (s) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s), usd = (c) => (c / 100).toFixed(2), iso = (t) => new Date(t).toISOString().slice(0, 10);

export function bigFiles({ lines = 120_000 } = {}) {
  const r = dice(20261214), pick = (xs) => xs[Math.floor(r() * xs.length)];
  const customers = FIRST.flatMap((f) => LAST.map((l) => `${f} ${l}`)).map((name, i) => ({ name, no: `C${String(10001 + i)}`, at: r() })).sort((a, b) => a.at - b.at)
    .map((c, i) => ({ ...c, weight: 1 / (i + 12), leaves: r() < 0.12 ? 500 + r() * 500 : Infinity, terms: pick([15, 30, 30, 45]), slow: r() < 0.15 }));
  const items = FAMILY.flatMap(([words, code], f) => SIZES.flatMap((s, i) => GRADES.map((g, j) => ({ code: `${code}-${String(i + 1).padStart(2, "0")}${String(j + 1).padStart(2, "0")}`, name: `${words}, ${s} in, ${g}`, cost: 300 + Math.floor(r() * 9000), maker: MAKERS[f % MAKERS.length], at: r() }))))
    .sort((a, b) => a.at - b.at);
  for (const c of customers) c.buys = Array.from({ length: 12 + Math.floor(r() * 40) }, () => items[Math.floor(r() ** 2 * items.length)]);
  const sum = customers.reduce((s, c) => s + c.weight, 0), ladder = []; let run = 0;
  for (const c of customers) ladder.push(run += c.weight / sum);
  const who = () => { const x = r(); let lo = 0, hi = ladder.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (ladder[m] < x) lo = m + 1; else hi = m; } return customers[lo]; };
  const costAt = (it, day) => Math.round(it.cost * (1 + 0.04 * Math.floor(day / 365)));
  const out = ["Invoice No,Invoice Date,Customer No,Customer,Item Code,Item Description,Qty,Unit Price,Amount,Due Date,Paid Date"];
  for (let no = 100001; out.length <= lines; no++) {
    const day = Math.floor(((out.length - 1) / lines) * DAYS), c = who();
    if (day > c.leaves) continue;
    const t = FROM + day * DAY, due = t + c.terms * DAY, paid = due + (c.slow ? 10 + r() * 40 : r() * 14 - 7) * DAY, n = 1 + Math.floor(r() * 7);
    for (const it of new Set(Array.from({ length: n }, () => pick(c.buys)))) {
      const qty = 1 + Math.floor(r() ** 2 * 40), price = Math.round(costAt(it, day) * 1.35);
      out.push([no, iso(t), c.no, q(c.name), it.code, q(it.name), qty, usd(price), usd(price * qty), iso(due), paid < Date.parse(`${TODAY}T12:00:00Z`) ? iso(paid) : ""].join(","));
    }
  }
  // one invoice line in forty has some sent back, on a credit of its own, drawn apart so the other lines stay as they were
  const b = dice(20261223), at = new Map(), back = [];
  for (const row of out.slice(1)) {
    const [, no, on, cNo, name, code, what, qty, price] = /^(\d+),([^,]+),([^,]+),(".*?"|[^,]*),([^,]+),(".*?"|[^,]*),(\d+),([\d.]+),/.exec(row);
    if (b() >= 0.025) continue;
    const when = iso(Date.parse(`${on}T12:00:00Z`) + (2 + Math.floor(b() * 30)) * DAY), some = -Math.max(1, Math.round(+qty / 2));
    if (when <= iso(FROM + (DAYS - 1) * DAY)) back.push([when, [`CM${no}`, when, cNo, name, code, what, some, price, (some * price).toFixed(2), "", when].join(",")]);
  }
  for (const [when, row] of back) at.set(when, [...(at.get(when) ?? []), row]);
  const said = out.splice(1);
  for (const [i, row] of said.entries()) { out.push(row); const on = row.split(",")[1], next = said[i + 1]?.split(",")[1]; if (on !== next) for (const [d, rows] of at) if (d <= on) { out.push(...rows); at.delete(d); } }
  for (const rows of at.values()) out.push(...rows);
  const bills = ["Bill No,Bill Date,Supplier,Item Code,Item Description,Qty,Unit Cost,Amount"], many = Math.round(lines / 7);
  for (let no = 5001; bills.length <= many; no++) {
    const day = Math.floor(((bills.length - 1) / many) * DAYS), maker = pick(MAKERS), its = items.filter((x) => x.maker === maker);
    for (const it of new Set(Array.from({ length: 1 + Math.floor(r() * 12) }, () => its[Math.floor(r() ** 2 * its.length)]))) {
      const qty = 10 + Math.floor(r() * 200), cost = costAt(it, day);
      bills.push([`B${no}`, iso(FROM + day * DAY), maker, it.code, q(it.name), qty, usd(cost), usd(cost * qty)].join(","));
    }
  }
  // drawn apart, so the two files above stay as they were
  const d = dice(20261215), took = new Map(MAKERS.map((m) => [m, 5 + Math.floor(d() * 16)])), sheet = ["Item Code,Item Description,Supplier,On Hand,Count Date"], orders = ["PO No,Supplier,Item Code,Item Description,Qty,Order Date,Received Date"];
  for (const it of items) sheet.push([it.code, q(it.name), it.maker, Math.floor(d() ** 2 * 120), iso(FROM + (DAYS - 4) * DAY)].join(","));
  for (const line of bills.slice(1)) {
    const [, no, on, maker, rest] = /^(B\d+),([^,]+),([^,]+),(.*)$/.exec(line), at = Date.parse(`${on}T12:00:00Z`) - (took.get(maker) + Math.floor(d() * 3)) * DAY, [, code, name, qty] = /^([^,]+),(".*"|[^,]*),(\d+),/.exec(rest);
    if (d() < 0.9) orders.push([no.replace("B", "PO"), maker, code, name, qty, iso(at), d() < 0.85 ? on : ""].join(","));
  }
  for (let no = 1; no <= 40; no++) { const maker = pick(MAKERS), its = items.filter((x) => x.maker === maker), at = FROM + (DAYS - Math.floor(d() * 12)) * DAY; for (let i = 0; i < 8; i++) { const it = its[Math.floor(d() ** 2 * its.length)]; orders.push([`PO9${100 + no}`, maker, it.code, q(it.name), 20 + Math.floor(d() * 200), iso(at), ""].join(",")); } }
  return { invoices: `${out.join("\n")}\n`, bills: `${bills.join("\n")}\n`, count: `${sheet.join("\n")}\n`, orders: `${orders.join("\n")}\n` };
}

const ID = "big";
/** A body as the owner's browser sends it (assets/owner-app.js packed): a large one squeezed. */
export function asSent(body) {
  const text = JSON.stringify(body);
  return text.length > 1_000_000 ? { type: "application/gzip", body: gzipSync(text) } : { type: "application/json", body: text };
}
/** builder: whether the owner's own Claude may write software here (lib/built/live.js). */
export async function bigApp({ lines = 120_000, builder = true, now = () => new Date(`${TODAY}T16:00:00Z`) } = {}) {
  const files = bigFiles({ lines });
  const user = { id: "0f6d5a7e-1c2b-4d3e-8f90-a1b2c3d4e5f6", email: "owner@invented.example" };
  const db = fakeDb({ clients: [{ id: ID, company_name: "Invented Supply", contact_name: "Marcus", retainer_started_at: `${TODAY}T10:00:00Z` }], client_users: [{ user_id: user.id, client_id: ID, role: "owner" }] }, { users: [user] });
  const signIn = memorySignInStore({ users: db.users }), store = memoryStore({ clients: { [ID]: {} } });
  const cookie = (await startSession(signIn, { userId: user.id, now: now() })).cookie.split(";")[0];
  const env = { SUPABASE_URL: "in-memory", SUPABASE_SERVICE_ROLE_KEY: "in-memory" }, built = builder ? { store: memoryBuilt(), cache: keptBy(), limiter: null } : null;
  const ask = async (method, query = "", body = null) => {
    const sent = body && asSent(body);
    const r = await handleOwner(new Request(`https://hubricon.com/api/owner${query}`, { method, headers: { cookie, origin: "https://hubricon.com", "sec-fetch-site": "same-origin", ...(sent ? { "content-type": sent.type } : {}) }, ...(sent ? { body: sent.body } : {}) }),
      { env, db, makeStore: () => store, signIn: () => signIn, built, now });
    return { status: r.status, data: await r.json() };
  };
  return { ask, files, store, id: ID, built };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), lines = Number(args.includes("--lines") ? args[args.indexOf("--lines") + 1] : 120_000);
  const app = await bigApp({ lines }), mb = (s) => `${(s.length / 1e6).toFixed(1)} MB`;
  console.log(`invoices ${mb(app.files.invoices)} (${mb(gzipSync(app.files.invoices))} squeezed), bills ${mb(app.files.bills)}`);
  const said = [], keep = args.includes("--keep") ? args[args.indexOf("--keep") + 1] : null;
  if (keep) mkdirSync(keep, { recursive: true });
  // an id made at random is the one thing that differs between two runs
  const plain = (x) => { const ids = new Map(); return JSON.stringify(x, null, 1).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (id) => ids.get(id) ?? ids.set(id, `id-${ids.size + 1}`).get(id)); };
  const time = async (what, fn) => {
    const t = performance.now(), r = await fn(), ms = Math.round(performance.now() - t);
    said.push({ what, ms, status: r.status, kb: Math.round(JSON.stringify(r.data).length / 1024), peak_mb: Math.round(process.memoryUsage().rss / 1e6) });
    if (keep) writeFileSync(path.join(keep, `${String(said.length).padStart(2, "0")}-${what.replace(/\W+/g, "-").slice(0, 60)}.json`), plain(r.data));
    if (r.status !== 200) said.at(-1).say = r.data.say;
    if (!args.includes("--json")) { const s = said.at(-1); console.log(`${String(s.ms).padStart(7)} ms  ${String(s.kb).padStart(6)} KB  ${String(s.peak_mb).padStart(5)} MB  ${s.status}  ${s.what}${s.say ? `: ${s.say}` : ""}`); }
    return r;
  };
  /** The guide's two pieces, turned on, then each asked for what its own screen asks. */
  async function software() {
    const { store, cache } = app.built, map = ontologyOf(await app.store.inputs(app.id)), on = {}, at = `${TODAY}T15:00:00Z`, made = (x) => app.ask("POST", "", { made: x });
    for (const [name, files] of Object.entries(EXAMPLES)) {
      const c = await checkedNow(store, app.id, null, files, map); if (c.say) throw new Error(c.say.join(" "));
      const { piece } = await store.addVersion(app.id, { piece: null, was: null, manifest: c.manifest, files, at });
      const r = await made({ do: "on", piece: piece.id, n: 1 }); if (r.status !== 200) throw new Error(r.data.say);
      on[name] = piece.id;
    }
    const month = { kind: "order", group: { by: "date:month", sum: "total_usd" }, sort: "date:month", limit: 24 }, who = { kind: "order", group: { by: "account", sum: "total_usd", max: "date" }, sort: "-sum_total_usd", limit: 20 };
    const plan = [{ kind: "truck", sort: "truck", limit: 100 }, { kind: "drop", sort: "goes", limit: 1000 }, { kind: "customer", fields: ["account"], sort: "account", limit: 2000 }];
    const read = (piece, asks) => made({ do: "read", piece, n: 1, asks }), screen = async (piece, asks) => { const o = await made({ do: "open", piece }); return o.status === 200 ? read(piece, asks) : o; };
    for (const [where, before] of [["a server new to it", () => cache.held.clear()], ["a server that has it", () => {}]]) {
      before(); await time(`software, ${where}: one read, orders by month`, () => read(on.orders, [month]));
      before(); await time(`software, ${where}: open Orders by month, two reads`, () => screen(on.orders, [month, who]));
      before(); await time(`software, ${where}: open Deliveries, three reads`, () => screen(on.deliveries, plan));
      before(); await time(`software, ${where}: save a drop`, () => made({ do: "save", piece: on.deliveries, n: 1, ops: [{ do: "add", kind: "drop", values: { customer: "Harlow Machine", goes: "today", pallets: 2, step: "Planned" } }] }));
    }
    await time("software: a page of 200 orders, newest first", () => read(on.orders, [{ kind: "order", sort: "-date" }]));
  }
  const b = (q) => `?business=${encodeURIComponent(q)}`;
  await time("send three years of invoices", () => app.ask("POST", "", { file: { name: "invoices.csv", text: app.files.invoices } }));
  await time("send three years of bills", () => app.ask("POST", "", { file: { name: "bills.csv", text: app.files.bills } }));
  if (args.includes("--built")) {
    await time("send a stock count of every item", () => app.ask("POST", "", { file: { name: "count.csv", text: app.files.count } }));
    await time("send three years of purchase orders", () => app.ask("POST", "", { file: { name: "orders.csv", text: app.files.orders } }));
    await software(); if (args.includes("--json")) console.log(JSON.stringify(said)); process.exit(0);
  }
  await time("open Today", () => app.ask("POST", "", { open: true }));
  await time("Home, and Build", () => app.ask("GET"));
  await time("the map", () => app.ask("GET", b("")));
  await time("customers", () => app.ask("GET", b("thing=customer")));
  await time("items", () => app.ask("GET", b("thing=item")));
  await time("orders", () => app.ask("GET", b("thing=order")));
  const cust = app.files.invoices.split("\n")[1].split(",")[3];
  const found = await time("search a customer", () => app.ask("GET", b(`q=${cust}`)));
  const key = /thing=customer&amp;key=([^"&]+)/.exec(found.data.html ?? "")?.[1];
  if (key) await time("one customer", () => app.ask("GET", b(`thing=customer&key=${key}`)));
  await time("search an item", () => app.ask("GET", b("q=stainless ball valves")));
  await time("search a question", () => app.ask("GET", b("q=who has not ordered lately")));
  for (const words of ["Tell me who hasn't ordered in 60 days", "Late invoices, who owes me money past due", "Tell me when a customer stops buying one item", "Which items cost me more than they did"]) {
    const r = await time(`tell Hubris: ${words}`, () => app.ask("POST", "", { gap: { do: "say", words } }));
    if (r.data.open) await time(`land on what was built: ${decodeURIComponent(r.data.open.split("build=")[1].replace(/\+/g, " "))}`, () => app.ask("GET", b(r.data.open.split("?")[1])));
    const ready = r.data.view?.yours?.proposed?.find((p) => p.from === "gap");
    if (ready) await time(`turn it on: ${ready.name}`, () => app.ask("POST", "", { own: { do: "keep", key: ready.key } }));
  }
  await time("Home, and Build, with those lists on", () => app.ask("GET"));
  const kept = (await app.store.inputs(app.id)).own[0]?.name;
  if (kept) await time(`open its build screen: ${kept}`, () => app.ask("GET", b(`build=${encodeURIComponent(kept)}`)));
  if (kept) await time(`open a list: ${kept}`, () => app.ask("GET", b(`tool=${encodeURIComponent(kept)}`)));
  await time("one item", () => app.ask("GET", b(`thing=item&key=${app.files.invoices.split("\n")[1].split(",")[4]}`)));
  await time("fill in many customers", () => app.ask("GET", b("thing=customer&sheet=1")));
  const newer = app.files.invoices.split("\n"), week = [newer[0], ...newer.slice(-800)].join("\n");
  await time("send this week's invoices", () => app.ask("POST", "", { file: { name: "week.csv", text: week } }));
  await time("send a stock count of every item", () => app.ask("POST", "", { file: { name: "count.csv", text: app.files.count } }));
  await time("send three years of purchase orders", () => app.ask("POST", "", { file: { name: "orders.csv", text: app.files.orders } }));
  await time("Home, with this week's orders on it, kept since the last save", () => app.ask("GET"));
  const kept_ = app.store.homes; app.store.homes = null;
  await time("Home worked out again", () => app.ask("GET"));
  app.store.homes = kept_;
  await time("look over this week's orders", () => app.ask("GET", b("thing=stock&batch=purchase_order")));
  await software();
  if (args.includes("--json")) console.log(JSON.stringify(said));
}
