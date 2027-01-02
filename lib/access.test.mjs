// People and access (lib/access.js, lib/people.js; docs/build/ACCESS.md): what each role may see and do, asked the way a
// person's browser asks it, through /api/owner. The sweep opens every screen of an invented business as each role and
// looks for any figure that role may not see. Every business, person and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { NEEDS, ROLES, mayAsk, needsOf, seatOf, veil } from "./access.js";
import { ACTIONS, THINGS, WHO, ontologyOf, propertiesOf } from "./ontology.js";
import { businessHref, businessScreen } from "./owner_business.js";
import { peoplePanel, ownerPage } from "./owner_page.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { DOCUMENTS } from "./document.js";
import { TRY_ON } from "./what_if.js";
import { handleOwner } from "./owner_route.js";
import { readOwn } from "./own.js";
import { readFile } from "./formats.js";
import { keptBy } from "./built/kept.js";
import { newStore } from "../scripts/trial/built_stores.mjs";

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const NOW = new Date("2026-11-30T18:00:00Z");
const day = (n) => new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10);
// odd cents, so a figure on a screen can only be the one it is
const ROWS = ["Harlow Machine", "Zeller Tool"].flatMap((who, c) => [0, 7, 14, 21, 28].map((n, i) => ({ line: c * 10 + i + 2, who, invoice: `${"AB"[c]}${i}`, when: day(n + c), what: i % 2 ? "Hex bolt" : "Steel plate",
  code: i % 2 ? "HB-8" : "SP-2", qty: 3, unitCents: 71337 + c * 1111 + i * 97, cents: 3 * (71337 + c * 1111 + i * 97), due: day(n + 30), paid: i < 3 ? day(n + 20) : null })));
const BILLS = [0, 14].map((n, i) => ({ line: i + 2, supplier: "Corvid Steel", when: day(n), what: "Steel plate", code: "SP-2", qty: 5, unitCents: 43219 + i * 131, cents: 5 * (43219 + i * 131) }));
const SETUP = { business: "Marlow Fabrication", steps: { opened_at: "2026-10-01T00:00:00Z" }, entered: {
  agreed_price: [{ id: "A-1", account: "Harlow Machine", item: "Steel plate", unit_price_usd: 688.13, from: day(0) }],
  quote: [{ quote: "Q-1", account: "Harlow Machine", date: day(3), what: "Spring run", total_usd: 9241.57, status: "open" }],
  job: [{ job: "J-1", account: "Zeller Tool", what: "Brackets", due: day(40), price_usd: 5317.91, status: "open" }],
  material: [{ id: "M-1", made: "Hex bolt", item: "Rod", qty_per: 2, unit_cost_usd: 12.37 }] },
  // what the owner told Hubris, in words that carry a cost and a price
  memory: { notes: [{ id: "n1", words: "Corvid Steel wants $417.77 a plate; never tell Harlow Machine.", at: "2026-10-02T09:00:00Z", about: { kind: "customer", key: "harlow machine", title: "Harlow Machine" } }],
    documents: [{ id: "d1", name: "Price list", text: "Steel plate, our cost $409.19", at: "2026-10-02T09:00:00Z" }] },
  gaps: [{ id: "g1", words: "We lose $388.88 on every steel plate rush.", at: "2026-10-02T09:00:00Z" }] };

function rig(people = []) {
  const store = memoryStore({ clients: {
    [A]: { setup: SETUP, proposals: [{ id: "pr1", change: { action: "set_agreed_price", target: { kind: "customer", key: "harlow machine" }, args: { item: "Steel plate", unit_price_usd: 699.03, from: day(2) }, why: "It has crept up." }, created_at: "2026-10-30T08:00:00Z" }], invoices: { name: "sales.csv", rows: ROWS, at: "2026-10-30T08:00:00Z" }, bills: { name: "bills.csv", rows: BILLS, at: "2026-10-30T08:00:00Z" } },
    [B]: { setup: { business: "Other Works", steps: SETUP.steps }, invoices: { name: "other.csv", rows: [{ line: 2, who: "MARKER-B", when: day(1), what: "Nut", cents: 100, invoice: "1" }], at: "2026-10-30T08:00:00Z" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow Fabrication", contact_name: "Ada Marlow" }, { id: B, company_name: "Other Works", contact_name: "Olu" }],
    client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
    business_people: people.map((p, i) => ({ id: `p${i}`, client_id: A, user_id: p.role, email: `${p.role}@marlow.example`, name: `${p.role} person`, sees_costs: ROLES[p.role].costs, sees_prices: ROLES[p.role].prices, removed_at: null, ...p })) },
  { users: [{ id: "ua", email: "ada@marlow.example" }, { id: "ub", email: "olu@other.example" }], sessions: Object.fromEntries(["ua", "ub", ...people.map((p) => p.role)].map((id) => [`tok-${id}`, { id, email: id === "ua" ? "ada@marlow.example" : `${id}@marlow.example` }])) });
  const built = { store: newStore(), cache: keptBy() }, ask = async (who, method = "GET", body = null, query = "") => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method, headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, built, now: () => NOW });
    // a download answers with the file itself
    if (/spreadsheet/.test(r.headers.get("content-type") ?? "")) return { status: r.status, name: decodeURIComponent(r.headers.get("content-disposition").split("''")[1]), parts: Number(r.headers.get("x-parts")), bytes: Buffer.from(await r.arrayBuffer()) };
    return { status: r.status, body: await r.json() };
  };
  return { store, db, built, ask };
}
const screen = (p) => `?business=${encodeURIComponent(businessHref(p).slice(10))}`;
const usd = (v) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const INPUTS = { rows: ROWS, bills: BILLS, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: SETUP };
const FULL = ontologyOf(INPUTS);

test("every dollar and percent on the map is marked a cost, a price or open; one nobody marked is held back", () => {
  for (const kind of Object.keys(THINGS)) for (const [p, f] of Object.entries(propertiesOf(kind))) {
    if (["$", "%"].includes(f.unit) || /_(usd|pct)$/.test(p)) assert.ok(NEEDS[kind]?.[p], `${kind}.${p}: mark it in lib/access.js NEEDS`);
  }
  assert.deepEqual(needsOf("customer", "secret_usd"), ["costs", "prices"]);
  for (const name of Object.keys(WHO)) if (name !== "default") assert.ok(ACTIONS[name], name);
});

test("the sweep: no screen of the business, opened by any role, carries a figure that role may not see", async () => {
  const kinds = Object.keys(THINGS);
  const pages = [{}, ...FULL.things("customer").map((x) => ({ thing: "customer", key: x._key, doc: "write_quote" })), { q: "steel" }, { q: "harlow" }, { q: "prices" }, { q: "supplier bills" }, { q: "steel plate cost", thing: "item" }, ...["who owes us money", "what does Harlow Machine owe", "best customers", "top items", "what did we sell in october", "who buys steel plate", "price of steel plate", "what does steel plate cost", "margin on steel plate", "who raised prices", "what do we owe corvid steel", "invoice A3", "sales by month", "how much did we spend with Corvid Steel"].map((q) => ({ q })), { told: 1 }, ...Object.keys(DOCUMENTS).flatMap((doc) => [{ doc }, ...(DOCUMENTS[doc].of ? FULL.things(DOCUMENTS[doc].of).map((x) => ({ doc, thing: x._kind, key: x._key })) : [])]),
    ...Object.keys(TRY_ON).flatMap((thing) => FULL.things(thing).map((x) => ({ thing, key: x._key, price: 5, cost: 3 }))), ...kinds.map((thing) => ({ thing })), ...kinds.map((thing) => ({ thing, sheet: 1 })), { thing: "job", view: "board", by: "status" }, { thing: "job", view: "calendar", by: "due" }, { thing: "quote", view: "board", by: "status" }, ...kinds.flatMap((thing) => FULL.things(thing).map((x) => ({ thing, key: x._key })))];
  for (const [role, sees] of [["sales", {}], ["office", {}], ["warehouse", {}], ["manager", { sees_costs: false }]]) {
    const { ask } = rig([{ role, ...sees }]);
    const seat = seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, ...sees });
    // each held-back figure as a screen writes it, less any that is also written somewhere this role may read it
    const figures = (want) => new Set(kinds.flatMap((k) => FULL.things(k).flatMap((x) => Object.entries(propertiesOf(k)).filter(([p, f]) => typeof x[p] === "number" && f.unit === "$" && want(needsOf(k, p).some((n) => !seat[n]))).map(([p]) => usd(x[p])))));
    const open = figures((held) => !held), held = [...figures((h) => h)].filter((v) => !open.has(v));
    assert.ok(held.length >= 4, `${role}: the business has figures to hold back`);
    let shown = 0;
    for (const p of pages) {
      const r = await ask(role, "GET", null, screen(p));
      assert.equal(r.status, 200);
      // written out with its commas, or bare as the file has it
      for (const v of held) assert.ok(!r.body.html.includes(v.slice(1)) && !r.body.html.includes(v.slice(1).replace(/,/g, "")), `${role} reads ${v} on ${JSON.stringify(p)}`);
      assert.doesNotMatch(r.body.html, /417\.77|409\.19|388\.88|never tell/, `${role} reads the owner's own words on ${JSON.stringify(p)}`);
      if (role === "warehouse") assert.doesNotMatch(r.body.html, /\$\s?\d/, `warehouse reads dollars on ${JSON.stringify(p)}`);
      if (!seat.costs) for (const x of FULL.things("item")) if (x.margin_pct != null) assert.ok(!r.body.html.includes(`${x.margin_pct}%`), `${role} reads a margin on ${JSON.stringify(p)}`);
      shown += [...open].filter((v) => r.body.html.includes(v)).length;
    }
    if (seat.prices) assert.ok(shown > 5, `${role} still reads prices`);
  }
});

const LISTS = [
  ["Every customer", { of: "customer", blocks: [{ id: "t", block: "table", show: ["account", "last_order", "spend_usd"], sort: [{ by: "spend_usd", dir: "desc" }], limit: 1 }] }],
  ["What we buy", { of: "supplier_bill", blocks: [{ id: "t", block: "table", show: ["supplier", "date", "unit_cost_usd"], limit: 1 }] }],
  ["Sold by month", { of: "order_line", blocks: [{ id: "p", block: "pivot", rows: [{ property: "account" }], column: { property: "date", bucket: "month" }, measures: [{ op: "sum", property: "amount_usd" }] }] }],
].map(([name, tool]) => { const r = readOwn({ name, asked: "What they typed", tool: { name, ...tool } }, { rows: ROWS, map: FULL }); assert.ok(r.own, `${name}: ${r.say}`); return r.own; });
const wordsOf = async (r) => (await readFile(r.bytes, { apart: true })).sheets.map((s) => `${s.name}\n${s.text}`).join("\n");
const down = (p) => `?business=${encodeURIComponent(new URLSearchParams({ ...p, file: 1 }).toString())}`;

test("the sweep, on files: nothing any role downloads carries a figure that role may not see, and the owner's carries them", async () => {
  const kinds = Object.keys(THINGS), files = [...kinds.map((thing) => ({ thing })), ...kinds.map((thing) => ({ thing, sheet: 1 })), ...LISTS.map((o) => ({ tool: o.name })), { report: 1 }];
  const withLists = (r) => { r.store.inputsOf[A].own = { name: "Your own", rows: LISTS, at: NOW.toISOString() }; r.store.inputsOf[A].setup = { ...r.store.inputsOf[A].setup, report: { lists: LISTS.map((o) => o.name), day: 1, at: NOW.toISOString() } }; return r; };
  const bare = (v) => String(v);
  const figures = (seat, held) => new Set(kinds.flatMap((k) => FULL.things(k).flatMap((x) => Object.entries(propertiesOf(k)).filter(([p, f]) => typeof x[p] === "number" && f.unit === "$" && needsOf(k, p).some((n) => !seat[n]) === held).map(([p]) => bare(x[p])))));
  const all = []; { const { ask } = withLists(rig()); for (const p of files) { const r = await ask("ua", "GET", null, down(p)); if (r.bytes) all.push(await wordsOf(r)); else assert.ok([404, 422].includes(r.status)); } }
  assert.ok(all.length > 12, `${all.length} files for the owner`);
  for (const [role, sees] of [["sales", {}], ["office", {}], ["warehouse", {}], ["manager", { sees_costs: false }]]) {
    const { ask } = withLists(rig([{ role, ...sees }])), seat = seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, ...sees });
    const open = figures(seat, false), held = [...figures(seat, true)].filter((v) => !open.has(v) && v.includes("."));
    assert.ok(held.length >= 4 && held.some((v) => all.some((t) => t.includes(v))), `${role}: the owner's files carry what is held back`);
    let got = 0;
    for (const p of files) {
      const r = await ask(role, "GET", null, down(p));
      if (!r.bytes) { assert.ok([404, 422].includes(r.status), `${role} ${JSON.stringify(p)}: ${r.status}`); continue; }
      got++; const text = await wordsOf(r);
      for (const v of held) assert.ok(!new RegExp(`(^|[^\\d.])${v.replace(".", "\\.")}(?!\\d)`).test(text), `${role} downloads ${v} in ${JSON.stringify(p)}`);
      if (role === "warehouse") assert.doesNotMatch(text, /usd|\$/i, `warehouse downloads dollars in ${JSON.stringify(p)}`);
    }
    assert.ok(got >= 6, `${role} has ${got} files`);
    assert.equal((await ask(role, "GET", null, down({ report: 1 }))).status, seat.full ? 200 : 404, `${role} and the weekly report`);
  }
});

test("a spreadsheet saved off their own software's screen is said in who saw what; one refused is not", async () => {
  const { ask, db, built } = rig([{ role: "warehouse" }, { role: "sales" }]), manifest = { name: "Stop sheet", does: "Holds the stops.", adds: [], reads: { customer: ["account"] }, changes: [], open_to: ["warehouse"], checks: [] };
  const { piece } = await built.store.addVersion(A, { manifest, files: { "manifest.json": JSON.stringify(manifest), "app.js": "await hub.me();" }, at: NOW.toISOString() }), v = { piece: piece.id, n: 1 };
  assert.equal((await ask("ua", "POST", { made: { do: "on", ...v } })).status, 200); db.store.access_log = [];
  const file = (who) => ask(who, "POST", { made: { do: "file", ...v, file: { name: "Stops", columns: [{ name: "Customer", of: "account" }], rows: [["Harlow Machine"]] } } });
  const got = await file("warehouse"); assert.equal(got.status, 200, JSON.stringify(got.body)); assert.notEqual((await file("sales")).status, 200);
  assert.deepEqual(db.store.access_log.map(({ role, what, kind, key }) => [role, what, kind, key]), [["warehouse", "download", "software", got.body.name]]);
  assert.match(peoplePanel((await ask("ua", "GET", null, "?people=1")).body), /Downloaded from your own software: Marlow Fabrication Stops 2026-11-30\.xlsx</);
});

test("a download, a print and the weekly report are said in who saw what; the report is the owner's and a full manager's to set", async () => {
  const { ask, db, store } = rig([{ role: "sales" }, { role: "manager" }]);
  store.inputsOf[A].own = { name: "Your own", rows: LISTS, at: NOW.toISOString() };
  const r = await ask("sales", "GET", null, down({ thing: "customer" }));
  assert.match(r.name, /^Marlow Fabrication Customers 2026-\d\d-\d\d\.xlsx$/); assert.equal(r.parts, 1);
  await ask("sales", "GET", null, down({ tool: "Every customer" }));
  await ask("sales", "GET", null, screen({ tool: "Every customer", print: 1 }));
  assert.equal((await ask("sales", "GET", null, down({ tool: "What we buy" }))).status, 404, "a list shut to them has no file");
  assert.deepEqual(db.store.access_log.map(({ what, kind, key }) => [what, kind, key]), [["download", "customer", null], ["download", "list", "Every customer"], ["print", "list", "Every customer"]]);
  const panel = peoplePanel((await ask("ua", "GET", null, "?people=1")).body);
  assert.match(panel, /Downloaded every customer</); assert.match(panel, /Downloaded the list Every customer</); assert.match(panel, /To print, list: Every customer</);
  const set = (who, report) => ask(who, "POST", { report: { do: "save", day: 1, ...report } });
  assert.equal((await set("sales", { lists: ["Every customer"] })).status, 403);
  assert.equal(store.inputsOf[A].setup.report, undefined);
  // two saves in the same moment, and a change to the setup beside them: nothing of either is lost
  const both = await Promise.all([set("manager", { lists: ["Every customer"] }), ask("ua", "POST", { act: { name: "log_quote", kind: "customer", key: "Harlow Machine", args: { date: day(2), total_usd: 111 } } })]);
  assert.deepEqual(both.map((x) => x.status), [200, 200]);
  assert.deepEqual(store.inputsOf[A].setup.report.lists, ["Every customer"]);
  assert.ok(store.inputsOf[A].setup.entered.quote.some((q) => q.total_usd === 111));
  assert.deepEqual(store.logs.filter((l) => l.what === "report_set").map((l) => l.detail), [{ lists: ["Every customer"], day: 1, by: "manager@marlow.example", role: "manager" }]);
  assert.equal((await ask("ua", "GET", null, down({ report: 1 }))).status, 200);
  assert.equal((await set("ua", { lists: ["No such list"] })).status, 422);
  assert.equal((await ask("ua", "POST", { report: { do: "stop" } })).status, 200);
  assert.equal(store.inputsOf[A].setup.report, undefined);
  assert.equal((await ask("ua", "GET", null, down({ report: 1 }))).status, 404);
});

test("a quote is written by a role that logs quotes and sees prices, on what that person may see; anyone else is refused", async () => {
  const lines = (price = "") => [{ item: "SP-2", qty: "2", price }], quote = (price, extra = {}) => ({ quote: { do: "price", customer: "harlow machine", date: "2026-11-30", lines: lines(price), ...extra } });
  const page = screen({ thing: "customer", key: "harlow machine", doc: "write_quote" }), customer = screen({ thing: "customer", key: "harlow machine" });
  const { ask, store, db } = rig([{ role: "sales" }, { role: "office", sees_costs: true }, { role: "warehouse", sees_prices: true }, { role: "manager", sees_prices: false }]);
  for (const role of ["sales", "office", "ua"]) {
    assert.doesNotMatch((await ask(role, "GET", null, customer)).body.html, /Write a quote/, `${role}: no customer's page offers one since 2026-12-31`);
    assert.match((await ask(role, "GET", null, `${page}&today=2026-11-30`)).body.html, /Quote for Harlow Machine/, role);
    const priced = await ask(role, "POST", quote());
    assert.match(priced.body.html, /value="688\.13"/, role);
    // 1.00 is far below the last bill: said only to someone who may see costs
    const low = (await ask(role, "POST", quote("1.00"))).body.html;
    (role === "sales" ? assert.doesNotMatch : assert.match).call(assert, low, /Below your last cost/, role);
    if (role === "sales") assert.doesNotMatch(low, /433\.50|432\.19/);
  }
  // may log no quote, though it sees prices; or logs them, and may not see prices
  for (const role of ["warehouse", "manager"]) {
    assert.doesNotMatch((await ask(role, "GET", null, customer)).body.html, /Write a quote/, role);
    assert.match((await ask(role, "GET", null, page)).body.html, /Writing a quote is hidden for your role/, role);
    const r = await ask(role, "POST", quote("5", { do: "keep" }));
    assert.equal(r.status, 400, role);
    assert.match(r.body.say, /Your role doesn't include/);
    assert.doesNotMatch(JSON.stringify(r.body), /688/);
  }
  assert.equal((await store.inputs(A)).setup.entered.quote.length, 1, "nothing kept yet");
  // two people keep at once: both are kept, each with its own number, under who kept it
  const seen = (await ask("sales", "POST", quote("690"))).body.html, was = /name="was" value="([^"]+)"/.exec(seen)[1];
  const keep = { quote: { ...quote("690", { do: "keep" }).quote, lines: [{ ...lines("690")[0], was }] } };
  const [one, two] = await Promise.all([ask("sales", "POST", keep), ask("office", "POST", keep)]);
  assert.deepEqual([one, two].map((r) => r.body.go).sort(), ["#business?thing=quote&key=Q-2&doc=quote", "#business?thing=quote&key=Q-3&doc=quote"]);
  const { entered } = (await store.inputs(A)).setup;
  assert.deepEqual(entered.quote.map((q) => q.quote), ["Q-1", "Q-2", "Q-3"]);
  assert.equal(new Set(entered.quote_line.map((l) => l.id)).size, 2);
  assert.deepEqual(store.logs.filter((l) => l.detail?.action === "write_quote").map((l) => l.detail.who).sort(), ["office", "sales"]);
  assert.ok(db.store.access_log.some((l) => l.role === "sales" && l.what === "act" && l.key === "harlow machine"));
});

test("sales or the office, given both costs and prices, opens every screen and prints what the owner prints", async () => {
  const { ask } = rig(["sales", "office", "warehouse"].map((role) => ({ role, sees_costs: true, sees_prices: true })));
  const quote = { quote: { do: "price", customer: "harlow machine", date: "2026-11-30", lines: [{ item: "SP-2", qty: "2", price: "" }] } };
  const order = { thing: "order", key: FULL.things("order")[0]._key };
  for (const role of ["sales", "office", "warehouse"]) for (const p of [order, { ...order, doc: "packing_list" }, { thing: "quote", key: "Q-1" }, { thing: "quote", key: "Q-1", doc: "quote" }]) {
    const r = await ask(role, "GET", null, screen(p));
    assert.equal(r.status, 200, `${role} ${JSON.stringify(p)}: ${JSON.stringify(r.body).slice(0, 200)}`);
  }
  assert.equal((await ask("sales", "POST", quote)).status, 200);
});

test("a quote and an action kept in the same moment are both kept", async () => {
  const { ask, store } = rig([{ role: "sales" }, { role: "office" }]), page = { do: "keep", customer: "harlow machine", date: "2026-11-30" };
  const seen = (await ask("sales", "POST", { quote: { ...page, lines: [{ item: "Cut to length", qty: "2", price: "5" }], do: "price" } })).body.html;
  const was = /name="was" value="([^"]*)"/.exec(seen)[1];
  const both = await Promise.all([ask("sales", "POST", { quote: { ...page, lines: [{ item: "Cut to length", qty: "2", price: "5", was }] } }),
    ask("office", "POST", { act: { name: "log_quote", kind: "customer", key: "harlow machine", args: { what: "Rush job", total_usd: "90", date: "2026-11-30" } } })]);
  assert.deepEqual(both.map((r) => r.status), [200, 200], JSON.stringify(both.map((r) => r.body.say)));
  assert.equal((await store.inputs(A)).setup.entered.quote.length, 3);
});

test("the order things come in gives nothing away, and a page says what is hidden rather than that there is none", () => {
  const seat = seatOf({ role: "warehouse" }), v = veil(FULL, seat);
  assert.deepEqual(v.things("customer").map((x) => x._title), ["Harlow Machine", "Zeller Tool"], "by name, though the second spends more");
  assert.ok(FULL.get("customer", "Zeller Tool").spend_usd > FULL.get("customer", "Harlow Machine").spend_usd);
  const html = businessScreen(INPUTS, { thing: "customer", key: "Harlow Machine" }, { seat });
  assert.match(html, /<dt>Bought, all time<\/dt><dd><span class="ws-none">Hidden for your role/);
  assert.match(businessScreen(INPUTS, { thing: "price" }, { seat }), /Prices are hidden for your role/);
  assert.equal(FULL.get("customer", "Harlow Machine").spend_usd > 0, true, "the business's own map is untouched");
  assert.equal(veil(FULL, seatOf({ role: "owner" })), FULL);
  // a walk and a link reach the same things, still held back
  assert.ok(v.walk({ kind: "customer", keys: ["Harlow Machine"] }, ["places", "has_line"]).every((x) => x.amount_usd === null));
  assert.deepEqual(v.walk({ kind: "customer" }, ["pays"]), []);
});

test("printing and what the owner told Hubris follow the role, and nobody is offered a change to try", () => {
  const as = (role, p) => businessScreen(INPUTS, p, { seat: seatOf({ role, sees_costs: ROLES[role]?.costs, sees_prices: ROLES[role]?.prices }), business: "Marlow Fabrication" });
  const order = { thing: "order", key: FULL.things("order")[0]._key }, quote = { thing: "quote", key: "Q-1" }, customer = { thing: "customer", key: "Harlow Machine" };
  // a packing list carries no dollar, so the warehouse prints it; a quote is a price
  for (const [role, packs, quotes] of [["owner", 1, 1], ["manager", 1, 1], ["sales", 1, 1], ["office", 1, 1], ["warehouse", 1, 0]]) {
    for (const [ok, p, home] of [[packs, { ...order, doc: "packing_list" }, order], [quotes, { ...quote, doc: "quote" }, quote]]) {
      assert.equal(as(role, p).includes("data-doc-print"), Boolean(ok), `${role} ${p.doc}`);
      assert.equal(as(role, home).includes(`doc=${p.doc}`), Boolean(ok), `${role} is offered ${p.doc}`);
      if (!ok) assert.match(as(role, p), /hidden for your role/);
    }
    const full = role === "owner" || role === "manager";
    assert.ok(!/data-try/.test(as(role, customer)), `${role}: Try a change first is off every screen since 2026-12-31`);
    assert.equal(/never tell/.test(as(role, customer)), full, role);
    assert.equal(/told=1/.test(as(role, {})), full, role);
  }
  // a credit is left off the packing list by its dollars, which the one packing it does not see
  const rows = ROWS.map((r, i) => (i === 0 ? r : i === 1 ? { ...r, invoice: "A0", when: ROWS[0].when, cents: -r.cents } : r));
  const list = businessScreen({ ...INPUTS, rows }, { ...order, doc: "packing_list" }, { seat: seatOf({ role: "warehouse" }) });
  assert.match(list, /1 credit is left off/);
  assert.doesNotMatch(list, /\$\s?\d/);
});

test("a kept list opens for whoever may see what decides who is on it, without its hidden columns, and is logged when shown", async () => {
  const { store, db, ask } = rig([{ role: "sales" }, { role: "warehouse" }, { role: "manager" }, { role: "office", sees_costs: true, sees_prices: false }]);
  const table = (name, show, where = []) => { const made = readOwn({ name, asked: "Who owes me the $612.44?", tool: { name, of: "customer", where, blocks: [{ id: "rows", block: "table", show, sort: [{ by: "spend_usd", dir: "desc" }] }] } }, { rows: ROWS }); assert.ok(made.own, made.say); return made.own; };
  await store.putInput(A, "own", { rows: [table("Every customer", ["account", "orders", "spend_usd"]), table("Big customers", ["account"], [{ property: "spend_usd", op: ">", value: 10 }]), table("Over $5,000 a month", ["account"])], at: "2026-10-30T08:00:00Z" });
  const list = async (who, tool) => (await ask(who, "GET", null, screen({ tool }))).body.html;
  const today = async (who) => { const { view } = (await ask(who)).body; return [...view.lists, ...(view.later ?? [])].map((l) => l.name); };
  assert.match(await list("ua", "Every customer"), /612\.44/, "the owner's own words are the owner's");
  assert.match(await list("manager", "Big customers"), /Harlow Machine/);
  const sales = await list("sales", "Every customer");
  assert.match(sales, /Harlow Machine/); assert.match(sales, /\$\s?\d/); assert.doesNotMatch(sales, /612\.44/);
  assert.match(await list("sales", "Big customers"), /Harlow Machine/, "sales see the price it turns on");
  for (const who of ["warehouse", "office"]) {
    const html = await list(who, "Every customer");
    assert.match(html, /Harlow Machine/, who); assert.doesNotMatch(html, /\$\s?\d|Spend|Bought, all time|Average order|Usual 4 weeks/i, who);
    const [shut, none] = [await list(who, "Big customers"), await list(who, "No such list")];
    assert.match(shut, /hidden for your role/); assert.equal(shut, none, "which lists the owner keeps is not said");
    assert.deepEqual(await today(who), ["Every customer"], who);
  }
  assert.deepEqual(await today("sales"), ["Every customer", "Big customers"], "a list named by a figure is for those who see both");
  assert.match(await list("sales", "Over $5,000 a month"), /hidden for your role/);
  const lists = db.store.access_log.filter((l) => l.what === "list").map((l) => [l.role, l.key]);
  assert.deepEqual(lists, [["owner", "Every customer"], ["manager", "Big customers"], ["sales", "Every customer"], ["sales", "Big customers"], ["warehouse", "Every customer"], ["office", "Every customer"]], "one that is hidden showed nothing, so it is not a line");
});

test("staff's Today: only what their role can answer waits for them, and it is logged as opened", async () => {
  const { ask, db } = rig([{ role: "sales" }, { role: "office" }, { role: "warehouse" }]);
  const waits = async (role) => { const { gaps, rooms } = (await ask(role)).body.view, of = (kind) => gaps.filter((g) => g.kind === kind).map((g) => g.title); assert.deepEqual(rooms.map((r) => r.key), ["home", "business"]); assert.ok(of("job").length < 2 && of("quote").length < 2); return [of("job")[0] ?? null, of("quote")[0] ?? null]; };
  assert.deepEqual(await waits("sales"), [null, "Q-1: Spring run for Harlow Machine"]);
  assert.deepEqual(await waits("office"), ["J-1: Brackets for Zeller Tool", "Q-1: Spring run for Harlow Machine"]);
  assert.deepEqual(await waits("warehouse"), ["J-1: Brackets for Zeller Tool", null]);
  assert.deepEqual(db.store.access_log.map((l) => [l.role, l.what]), [["sales", "today"], ["office", "today"], ["warehouse", "today"]]);
  const page = ownerPage((await ask("warehouse")).body.view, {});
  assert.match(page, /data-room="home"/); assert.match(page, /J-1: Brackets for Zeller Tool/); assert.match(page, /Job to finish/); assert.doesNotMatch(page, /\$\s?\d|data-room="built"|#built/);
});

test("a trend is shown to nobody, whatever they may see (off every screen since 2026-12-31)", () => {
  // 40 weeks, one credit, and one item whose lines carry no quantity, so its trend is counted in dollars
  const rows = Array.from({ length: 40 }, (_, w) => ["Steel plate", "Labor"].map((what, i) => ({ line: 2 * w + i + 2, who: "Harlow Machine", invoice: `A${w}`, when: day(7 * w - 260), what, code: i ? "LB" : "SP-2",
    qty: i ? null : 10, unitCents: i ? null : 71337, cents: i ? 5311 : w === 38 ? -713370 : 713370 }))).flat();
  const bills = Array.from({ length: 40 }, (_, w) => ({ line: w + 2, supplier: "Corvid Steel", when: day(7 * w - 260), what: "Steel plate", code: "SP-2", qty: 5, unitCents: 43219, cents: 216095 }));
  const as = (role, thing, key) => businessScreen({ ...INPUTS, rows, bills }, { thing, key }, { seat: seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }) });
  for (const role of Object.keys(ROLES)) for (const [thing, key] of [["customer", "Harlow Machine"], ["item", "SP-2"], ["item", "LB"], ["supplier", "Corvid Steel"]]) {
    const html = as(role, thing, key);
    assert.ok(html.length > 500, `${role}: ${thing} ${key} opens`); assert.doesNotMatch(html, /ob-tr\b|next 4 weeks|\bTrend\b/i, `${role}: ${thing} ${key}`);
  }
  assert.doesNotMatch(as("warehouse", "item", "SP-2"), /\$\s?\d/);
});

test("a price or a cost that looks wrong is raised to nobody, whatever they may see (off every screen since 2026-12-31)", () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({ line: i + 2, who: "Harlow Machine", invoice: `H${i}`, when: day(i * 7), what: "Hex bolt", code: "HB-1", qty: 10 + i, unitCents: i === 7 ? 410 : 4100, cents: (10 + i) * (i === 7 ? 410 : 4100) }));
  const bills = Array.from({ length: 8 }, (_, i) => ({ line: i + 2, supplier: "Corvid Steel", bill: `C${i}`, when: day(i * 7), what: "Steel plate", code: "SP-2", qty: 5 + i, unitCents: i === 7 ? 93000 : 9300, cents: (5 + i) * (i === 7 ? 93000 : 9300) }));
  for (const role of Object.keys(ROLES)) for (const sees of [{}, { sees_costs: true }]) for (const p of [{}, { thing: "customer", key: "harlow machine" }, { thing: "supplier", key: "corvid steel" }]) {
    const html = businessScreen({ rows, bills, setup: {} }, p, { seat: seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, ...sees }) });
    assert.ok(html.length > 500, role); assert.doesNotMatch(html, /ob-odd|worth a look|looks wrong/i, `${role} ${JSON.stringify(p)}`);
  }
});

test("who pays late, and where work waits on them, is said to nobody (off every screen since 2026-12-31)", () => {
  const rows = ["Harlow Machine", "Zeller Tool"].flatMap((who, c) => Array.from({ length: 20 }, (_, i) => ({ line: c * 40 + i + 2, who, invoice: `${c}${i}`, when: day(i * 7), what: "Hex bolt", qty: 1, unitCents: 43210 * (c + 1), cents: 43210 * (c + 1), ...(i < 10 ? { paid: day(i * 7 + 20) } : {}) })))
    .concat(Array.from({ length: 20 }, (_, i) => ({ line: 100 + i, who: "Marl Co", invoice: `M${i}`, when: day(i * 7), what: "Hex bolt", qty: 1, unitCents: 100, cents: 100, paid: day(i * 7 + 5) })));
  for (const role of Object.keys(ROLES)) {
    const html = businessScreen({ rows, bills: [], setup: {} }, {}, { seat: seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }) });
    assert.match(html, /Harlow Machine/, role); assert.doesNotMatch(html, /ob-flow|past due|days late/i, role);
    if (role === "warehouse") assert.doesNotMatch(html, /\$\s?\d/);
  }
});

test("a kind of the business's own: money in it, or a number nobody gave a unit, is held back; only the owner and a manager add one", async () => {
  const P = (type, means, unit) => ({ type, means, ...(unit ? { unit } : {}) });
  const kinds = {
    machine: { name: "Machine", plural: "Machines", means: "What the shop runs.", key: "name", properties: { name: P("text", "what it is called"), hours: P("number", "hours it runs a week", "hours"), shop_rate: P("number", "what an hour of it comes to", "dollars an hour"), bought_for: P("number", "when it was new"), terms: P("text", "what the lease costs"), item: P("text", "what it makes") }, links: [{ by: "item", to: "item" }] },
    lease: { name: "Lease", plural: "Leases", means: "What is leased.", key: "name", title: "cost", properties: { name: P("text", "its name"), cost: P("text", "what it costs a month") } } };
  const setup = { ...SETUP, kinds, entered: { ...SETUP.entered, machine: [{ name: "Haas VF-2", hours: 41, shop_rate: 87.13, bought_for: 61277, terms: "$913.44 a month", item: "Steel plate" }], lease: [{ name: "Shop floor", cost: "$2,713.55" }] } };
  const inputs = { ...INPUTS, setup }, secret = /87\.13|61,?277|913\.44|2,713\.55/;
  const as = (role, p) => businessScreen(inputs, p, { seat: seatOf({ role, sees_costs: ROLES[role]?.costs, sees_prices: ROLES[role]?.prices }) });
  const machine = { thing: "machine", key: "haas vf-2" };
  for (const role of ["owner", "manager"]) assert.ok(["87.13", "913.44"].every((v) => as(role, machine).includes(v)), role);
  for (const role of ["sales", "office", "warehouse"]) {
    for (const p of [{}, { thing: "machine" }, machine, { thing: "lease" }, { thing: "lease", key: "shop floor" }, { thing: "item", key: "SP-2" }, { q: "haas" }, { q: "shop floor" }]) assert.doesNotMatch(as(role, p), secret, `${role} ${JSON.stringify(p)}`);
    assert.match(as(role, machine), /Haas VF-2/); assert.match(as(role, machine), /41/); assert.match(as(role, machine), /Hidden for your role/);
    assert.match(as(role, { q: "2,713.55" }), /Nothing you can see here matches “2,713\.55”\..*Some lists are hidden for your role/, "nor does a search for the figure find it");
    assert.doesNotMatch(as(role, { thing: "machine" }), /data-act="add"/);
  }
  assert.match(as("manager", { thing: "machine" }), /data-act="add"/);
  const { ask, store } = rig([{ role: "sales" }, { role: "manager" }]);
  store.inputsOf[A].setup = structuredClone(setup);
  const add = (who, name) => ask(who, "POST", { act: { name: "add", kind: "machine", args: { name, hours: 12 } } });
  assert.equal((await add("sales", "Mazak")).status, 400);
  assert.equal((await add("manager", "Mazak")).status, 200);
  assert.deepEqual(store.inputsOf[A].setup.entered.machine.map((m) => m.name), ["Haas VF-2", "Mazak"]);
  // a manager who sees no costs changes what they see and is not offered, or let change, what they do not
  const partly = seatOf({ role: "manager", sees_prices: true }), page = businessScreen(inputs, machine, { seat: partly });
  assert.match(page, /name="hours" value="41"/); assert.doesNotMatch(page, /name="(shop_rate|bought_for|terms)"/);
});

test("how many to make is no cost and no price: a quantity shows to every role, and what might be money under such a word does not", () => {
  const F = (type, means, unit) => ({ type, means, ...(unit ? { unit } : {}) }), spec = { name: "Sling order", plural: "Sling orders", means: "what the shop makes", key: "job", properties: { job: F("text", "the job"), qty: F("number", "Qty in Jobs.csv"), qty_to_make: F("number", "Qty to make"), pieces_left: F("number", "Pieces left") } };
  const open = ["qty", "qty_to_make", "pieces_left", "how_many", "number_of_legs"], shut = ["qty_100", "pcs", "qty_break", "qty_price", "qty_amount", "price_per_qty", "each", "legs", "total", "count", "qty_billed", "commission_qty", "qty_credit"];
  const shape = ontologyOf({ setup: { kinds: { sling: { ...spec, properties: Object.fromEntries([["job", spec.properties.job], ...[...open, ...shut].map((p) => [p, F("number", "a column of their sheet")])]) } } } });
  assert.deepEqual([...open, ...shut].filter((p) => !needsOf("sling", p, shape).length), open);
  const paid = ontologyOf({ setup: { kinds: { sling: { ...spec, properties: { job: spec.properties.job, qty: F("number", "what we charge for that many") } } } } }); assert.equal(needsOf("sling", "qty", paid).length, 2);
  const inputs = { ...INPUTS, setup: { ...SETUP, kinds: { sling: spec }, entered: { ...SETUP.entered, sling: [{ job: "J-1", qty: 37, qty_to_make: 21, pieces_left: 13 }] } } };
  for (const role of ["sales", "office", "warehouse"]) for (const p of [{ thing: "sling" }, { thing: "sling", key: "j-1" }]) { const seen = businessScreen(inputs, p, { seat: seatOf({ role, sees_costs: false, sees_prices: false }) }); assert.match(seen, /37/, role); assert.doesNotMatch(seen, /Hidden for your role/, role); }
});

test("a count of what is on the shelf is no price: On hand and Min show to every role, and what could be money under such words does not", () => {
  const T = { type: "text", means: "the item" }, F = (means = "a column of their sheet") => ({ type: "number", means }), list = (props) => ontologyOf({ setup: { kinds: { part: { name: "Part", plural: "Parts", means: "what we stock", key: "item", properties: { item: T, ...Object.fromEntries(props.map((p) => [p, F()])) } } } } });
  const open = (props) => props.filter((p) => !needsOf("part", p, list(props)).length);
  // as headings come over: the words of any shop's stock list, beside its cost and its price
  const shelf = ["on_hand", "in_stock", "reorder_at", "reorder_point", "re_order_level", "safety_stock", "min_stock", "max_on_hand", "stock", "stock_level", "on_hand_dock"]; assert.deepEqual(open([...shelf, "cost", "our_price"]), shelf);
  const short = ["min", "max", "par", "on_order", "available", "backordered"]; assert.deepEqual(open(["on_hand", ...short, "cost"]), ["on_hand", ...short]);
  // alone, or beside the least and the most a price may be, a short word may be money
  assert.deepEqual(open(short), []); assert.deepEqual(open(["min", "max", "list"]), []); assert.deepEqual(open(["on_hand", "min_price", "max"]), ["on_hand"]);
  const shut = ["value_on_hand", "cash_on_hand", "on_hand_total", "total_in_stock", "on_hand_cost", "in_stock_price", "on_hand_ext", "balance_on_hand", "stock_100", "stock_sales", "stock_list", "min_sell", "max_low", "credit_on_hand", "dollars_in_stock"]; assert.deepEqual(open([...shut, "on_hand"]), ["on_hand"]);
  // and where its meaning speaks of money, whatever its heading is
  const said = ontologyOf({ setup: { kinds: { part: { name: "Part", plural: "Parts", means: "what we stock", key: "item", properties: { item: T, on_hand: F("what the shelf is worth"), min: F("the lowest price we take") } } } } }); for (const p of ["on_hand", "min"]) assert.equal(needsOf("part", p, said).length, 2, p);
});

test("stock: a pace counted in dollars, because the invoices carry no quantity, is a price; the list never comes by what sells most", () => {
  const seat = seatOf({ role: "warehouse" });
  const sheet = ["SP-2", "HB-8"].map((code, i) => ({ line: i + 2, code, what: code === "SP-2" ? "Steel plate" : "Hex bolt", onHand: 60, counted: day(1), supplier: "Corvid Steel", quotedLead: 7 }));
  const of = (rows, seat) => veil(ontologyOf({ ...INPUTS, rows, sheet, files: { ...INPUTS.files, sheet: "count.csv" } }), seat);
  const counted = of(ROWS, seat).things("stock");
  assert.deepEqual(counted.map((x) => x.item), ["Hex bolt", "Steel plate"]);
  assert.ok(counted.every((x) => x.a_week > 0 && x.days_left > 0), "in units it is the warehouse's to read");
  // one plate line with no quantity is enough to put its dollars into the pace
  const some = ROWS.map((r, i) => (i === 0 ? { ...r, qty: null } : r));
  const plate = of(some, seat).get("stock", "SP-2"), bolt = of(some, seat).get("stock", "HB-8");
  assert.deepEqual([plate.a_week, plate.days_left, plate.running_low, plate.on_hand > 0], [null, null, null, true]);
  assert.ok(bolt.a_week > 0);
  assert.ok(of(some, seatOf({ role: "sales", sees_prices: true })).get("stock", "SP-2").a_week > 0);
  const html = businessScreen({ ...INPUTS, rows: some, sheet, files: { ...INPUTS.files, sheet: "count.csv" } }, { thing: "stock" }, { seat });
  assert.match(html, /Hidden for your role/);
});

test("papers are the owner's and a full manager's: a bill or an order is costs or prices all through", async () => {
  const line = { at: 1, code: "SP-2", what: "Steel plate", qty: 4, unit: "EA", price: "431.19", cents: 172476 };
  const paper = { n: 1, kind: "supplier_bill", number: "CS-771", seller: "Corvid Steel", buyer: "Marlow Fabrication", date: day(20), lines: [line], charges: [], total: 172476, state: "tied", proof: "total", file: "MADE-UP.pdf", at: "2026-10-22T09:00:00Z" };
  const setup = () => ({ ...structuredClone(SETUP), papers: [paper] }), secret = /431\.19|1,?724\.76/;
  const { ask, store, db } = rig([{ role: "sales" }, { role: "office" }, { role: "warehouse" }, { role: "manager" }]);
  store.inputsOf[A].setup = setup();
  for (const who of ["ua", "manager"]) {
    assert.match((await ask(who, "GET", null, screen({ papers: 1 }))).body.html, /CS-771/, who);
    assert.match((await ask(who, "GET", null, screen({}))).body.html, /papers=1/, who);
  }
  for (const role of ["sales", "office", "warehouse"]) {
    const r = await ask(role, "GET", null, screen({ papers: 1 }));
    assert.match(r.body.html, /Papers are hidden for your role/, role);
    assert.doesNotMatch(r.body.html, /CS-771|Corvid/, role);
    assert.doesNotMatch((await ask(role, "GET", null, screen({}))).body.html, /papers=1/, role);
    for (const p of [{ thing: "item", key: "SP-2" }, { thing: "supplier", key: "Corvid Steel" }, { q: "steel" }]) assert.doesNotMatch((await ask(role, "GET", null, screen(p))).body.html, secret, `${role} ${JSON.stringify(p)}`);
    for (const paper of [{ do: "send", pages: [{ name: "a.pdf", data: "JVBERi0=" }] }, { do: "drop", n: 1 }]) assert.equal((await ask(role, "POST", { paper })).status, 403, role);
  }
  // a manager who does not see costs is not shown one either, and nothing refused changed anything
  assert.match(businessScreen({ ...INPUTS, setup: setup() }, { papers: true }, { seat: seatOf({ role: "manager", sees_prices: true }) }), /Papers are hidden for your role/);
  assert.equal(store.inputsOf[A].setup.papers[0].state, "tied");
  assert.equal((await ask("manager", "POST", { paper: { do: "drop", n: 1 } })).status, 200);
  assert.deepEqual(db.store.access_log.filter((l) => /^papers?$/.test(l.what)).map((l) => [l.role, l.what]), [["owner", "papers"], ["manager", "papers"], ["manager", "paper"]]);
  assert.equal(store.logs.filter((l) => l.what.startsWith("paper")).at(-1).detail.role, "manager", "kept under their own name");
});

test("each seat may ask only what it is listed for: Today, the plan, the people, the AI's key and the files are refused", async () => {
  const { ask, store } = rig([{ role: "sales" }, { role: "warehouse" }, { role: "manager" }]);
  for (const role of ["sales", "warehouse"]) {
    const home = await ask(role);
    assert.equal(home.status, 200);
    // the one dollar sales have on it is what they quoted, which their role sees; the warehouse has none
    const quoted = { by: "total_usd", label: "Total", type: "number", unit: "$" }, q = home.body.view.gaps.find((g) => g.kind === "quote");
    assert.deepEqual(q ? [q.columns.at(-1), q.cells.at(-1)] : null, role === "sales" ? [quoted, 9241.57] : null, role);
    assert.doesNotMatch(JSON.stringify(home.body).replace(JSON.stringify(quoted), "").replace("9241.57", ""), /\$|_usd|_pct|9241|388\.88|417\.77|409\.19/, "no other figure, and none of the owner's own words");
    assert.deepEqual(Object.keys(home.body.view).sort(), ["business", "calendar", "from", "gaps", "greeting", "intro", "line", "lists", "menu", "person", "rooms", "seat", "stale", "state"]);
    for (const q of ["?plan=1", "?people=1", "?push=1", "?account=Harlow%20Machine", `${screen({})}&plan=1`]) assert.equal((await ask(role, "GET", null, q)).status, 403, `${role} ${q}`);
    for (const b of [{ mcp: { do: "key" } }, { people: { do: "add" } }, { plan: { do: "cancel" } }, { push: { off: "x" } }, { file: { name: "a.csv", text: "a" } }, { gap: { do: "say", words: "x" } }, { own: { do: "drop", name: "x" } }, { join: { key: "x" } }, { memory: { do: "forget", id: "n1" } }, { act: {}, file: { text: "x" } }, {}, []]) assert.equal((await ask(role, "POST", b)).status, 403, `${role} ${JSON.stringify(b)}`);
  }
  assert.equal((await ask("manager")).body.view.wiring != null, true, "a manager opens Today");
  assert.equal((await ask("manager")).body.view.person, "manager", "greeted by their own name");
  // what the owner's own AI proposed is the owner's alone to see and answer
  const about = async (who) => [(await ask(who)).body.view.needs?.changes.length ?? 0, /699\.03/.test((await ask(who, "GET", null, screen({}))).body.html)];
  assert.deepEqual(await about("ua"), [1, true]);
  for (const role of ["manager", "sales", "warehouse"]) {
    assert.deepEqual(await about(role), [0, false], role);
    assert.equal((await ask(role, "POST", { proposal: { id: "pr1", yes: true } })).status, 403, role);
  }
  for (const b of [{ mcp: { do: "key" } }, { people: { do: "add" } }, { plan: { do: "cancel" } }]) assert.equal((await ask("manager", "POST", b)).status, 403);
  assert.equal((await ask("manager", "GET", null, "?people=1")).status, 403);
  assert.equal((await ask("manager", "POST", { act: { kind: "order", key: "A0" }, gap: { do: "say", words: "I retype every order by hand" } })).status, 403, "two asks in one would log one and do the other");
  assert.equal(store.logs.length, 0);
  assert.equal(mayAsk(seatOf({ role: "nonsense", sees_costs: true, sees_prices: true }), "GET", "https://x/api/owner?plan=1"), false);
});

test("Today's yes card: a manager answers the names that may be one, under their name; the AI's drafts and changes stay the owner's", async () => {
  const { ask, store } = rig([{ role: "manager" }, { role: "sales" }]);
  const last = ROWS.at(-1), typed = { ...last, line: 99, who: "Zeler Tool", invoice: "B9" };
  await store.putInput(A, "invoices", { name: "sales.csv", rows: [...ROWS, typed], at: NOW.toISOString() });
  store.drafts = async (id) => (id === A && !store.dropped ? [{ id: "d1", kind: "note", draft: { to: "Harlow Machine", words: "Plates at $402.55 for you." }, created_at: NOW.toISOString() }] : []);
  store.moveDraft = async () => (store.dropped = true);
  const has = async (who) => { const n = (await ask(who)).body.view.needs; return [n?.drafts.length ?? 0, n?.changes.length ?? 0, n?.joins.length ?? 0, n?.total ?? 0]; };
  assert.deepEqual(await has("ua"), [1, 1, 1, 3]);
  assert.deepEqual(await has("manager"), [0, 0, 1, 1]);
  assert.doesNotMatch(JSON.stringify((await ask("manager")).body), /402\.55/);
  assert.deepEqual(await has("sales"), [0, 0, 0, 0]);
  // a map role's request may say the day (a quote is written on it), and that opens nothing of Today
  const dated = await ask("sales", "GET", null, "?today=2026-11-30");
  assert.deepEqual([dated.status, dated.body.view.needs, dated.body.view.seat.map], [200, undefined, true]);
  assert.doesNotMatch(JSON.stringify((await ask("sales", "GET", null, `${screen({})}&today=2026-11-30`)).body), /402\.55|699\.03|data-(draft|proposal|join)=/);
  for (const role of ["manager", "sales"]) assert.equal((await ask(role, "POST", { draft: { id: "d1", do: "dropped" } })).status, 403, role);
  assert.equal(store.dropped, undefined);
  const { key } = (await ask("manager")).body.view.needs.joins[0];
  assert.equal((await ask("sales", "POST", { join: { key, yes: true, today: true } })).status, 403);
  const kept = await ask("manager", "POST", { join: { key, yes: true, today: true } });
  assert.equal(kept.status, 200);
  // what comes back is the manager's own Today and map: none of what is the owner's alone rides along
  assert.equal(kept.body.view.needs, undefined);
  assert.equal(kept.body.view.seat.role, "manager");
  assert.doesNotMatch(JSON.stringify(kept.body), /402\.55|699\.03/);
  assert.equal(store.logs.at(-1).detail.role, "manager");
  // a group that isn't there leaves the page it was pressed on as it is: only Today comes back
  const group = await ask("manager", "POST", { join: { key: "group|item|No such line", yes: true, today: true } });
  assert.deepEqual([group.status, group.body.html, group.body.view.seat.role], [404, undefined, "manager"]);
  const again = await ask("manager", "POST", { join: { key, yes: true, today: true } });
  assert.equal(again.status, 404);
  assert.doesNotMatch(JSON.stringify(again.body), /402\.55|699\.03/);
});

test("filling in many at once is for whoever may edit: the owner and a manager, even one who sees no costs", async () => {
  const { ask, store } = rig([{ role: "sales" }, { role: "office" }, { role: "warehouse" }, { role: "manager", sees_costs: false, sees_prices: false }]);
  const page = async (who, p) => (await ask(who, "GET", null, screen(p))).body.html, sheet = { thing: "customer", sheet: 1 };
  const set = (value, was = "") => ({ changes: { kind: "customer", changes: [{ key: "Harlow Machine", property: "kind", value, was }] } });
  for (const role of ["sales", "office", "warehouse"]) {
    assert.equal((await ask(role, "POST", set("machine shop"))).status, 403, role);
    assert.doesNotMatch(await page(role, sheet), /data-sheet|data-save/, role);
    assert.doesNotMatch(await page(role, { thing: "customer" }), /Fill in many at once/, role);
  }
  assert.equal(store.logs.length, 0);
  assert.match(await page("manager", { thing: "customer" }), /Fill in many at once/);
  const html = await page("manager", sheet);
  assert.match(html, /data-sheet="customer"/);
  assert.doesNotMatch(html, /\$\s?\d|>Spend<|>Bought, all time</, "the spend beside each name is a price");
  assert.equal((await ask("manager", "POST", set("machine shop"))).status, 200);
  const line = store.logs.at(-1);
  assert.deepEqual([line.what, line.detail.who, line.detail.by], ["edits_kept", "manager", "manager@marlow.example"]);
  assert.match(await page("ua", sheet), /value="machine shop"/);
  assert.match(await page("ua", sheet), />Bought, all time</);
});

test("two people filling in at the same moment: neither save is lost, and the same box is refused to the second", async () => {
  const { ask, store } = rig([{ role: "manager" }]);
  const set = (key, value) => ({ changes: { kind: "customer", changes: [{ key, property: "kind", value, was: "" }] } });
  const swap = store.swapInput;
  const during = (other) => { store.swapInput = async function (...a) { store.swapInput = swap; assert.equal((await ask("manager", "POST", other)).status, 200); return swap.apply(store, a); }; };
  during(set("Zeller Tool", "fabricator"));
  assert.equal((await ask("ua", "POST", set("Harlow Machine", "machine shop"))).status, 200);
  const html = (await ask("ua", "GET", null, screen({ thing: "customer", sheet: 1 }))).body.html;
  assert.match(html, /value="fabricator" aria-label/); assert.match(html, /value="machine shop" aria-label/);
  const days = (value) => ({ changes: { kind: "customer", changes: [{ key: "Harlow Machine", property: "terms_days", value, was: "" }] } });
  during(days("45"));
  const late = await ask("ua", "POST", days("30"));
  assert.equal(late.status, 400);
  assert.match(late.body.wrong[0].say, /it is "45" now/);
});

test("actions follow the role, and what is done is kept under the person's name", async () => {
  const { ask, store } = rig([{ role: "sales" }, { role: "warehouse" }]);
  const done = { act: { name: "finish_job", kind: "job", key: "J-1", args: { done: day(41) } } };
  assert.equal((await ask("sales", "POST", done)).status, 400);
  assert.equal((await ask("warehouse", "POST", { act: { name: "log_quote", kind: "customer", key: "Harlow Machine", args: { date: day(1), total_usd: 5 } } })).status, 400);
  assert.equal((await ask("sales", "POST", { act: { name: "set_agreed_price", kind: "customer", key: "Harlow Machine", args: { item: "Steel plate", unit_price_usd: 1, from: day(1) } } })).status, 400);
  assert.equal((await ask("sales", "POST", { act: { name: "add_note", kind: "customer", key: "Harlow Machine", args: { words: "Pays late" } } })).status, 400);
  const r = await ask("warehouse", "POST", done);
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.body.html, /\$\s?\d/);
  const line = store.logs.at(-1);
  assert.deepEqual([line.what, line.detail.who, line.detail.by, line.detail.role], ["action_taken", "warehouse", "warehouse@marlow.example", "warehouse"]);
});

test("the owner adds, changes and removes a person; each holds from the next thing they open; nobody else can", async () => {
  const { ask, db, store } = rig();
  const add = (o) => ask("ua", "POST", { people: { do: "add", name: "Sam Reyes", email: "Sam@Marlow.example", role: "sales", ...o } });
  assert.match((await add({ name: " " })).body.say, /name/);
  assert.match((await add({ email: "sam" })).body.say, /email/);
  assert.match((await add({ role: "owner" })).body.say, /Choose/, "nobody is made an owner here");
  const r = await add({});
  assert.equal(r.status, 200);
  assert.match(r.body.said, /sign in with sam@marlow\.example/);
  const sam = db.store.business_people[0];
  assert.deepEqual([sam.sees_costs, sam.sees_prices, sam.added_by], [false, true, "ada@marlow.example"]);
  assert.equal(db.store.client_users.length, 2, "never a seat the database itself would honour");
  assert.equal((await add({})).status, 409);
  assert.match((await add({ email: "olu@other.example" })).body.say, /already signs in/, "another business's owner is not pulled in");
  db.sessions["tok-sam"] = { id: sam.user_id, email: sam.email };
  assert.match((await ask("sam", "GET", null, screen({ thing: "order" }))).body.html, /\$/);
  await ask("ua", "POST", { people: { do: "change", id: sam.id, role: "sales", prices: false, costs: false } });
  assert.doesNotMatch((await ask("sam", "GET", null, screen({ thing: "order" }))).body.html, /\$\s?\d/);
  assert.equal((await ask("ub", "POST", { people: { do: "remove", id: sam.id } })).status, 404, "another owner cannot reach them");
  assert.equal((await ask("ua", "POST", { people: { do: "remove", id: sam.id } })).status, 200);
  assert.equal((await ask("sam", "GET", null, screen({}))).status, 403);
  assert.deepEqual(store.logs.map((l) => l.what), ["person_added", "person_changed", "person_removed"]);
});

test("what the owner opened to somebody by hand ends when their role, their sight or their place changes, and giving it back opens nothing", async () => {
  const { ask, built, db } = rig([{ role: "warehouse" }]), s = built.store, WAS = { role: "warehouse", prices: false, costs: false };
  const { piece: { id } } = await s.addVersion(A, { piece: null, was: null, manifest: { name: "Desk", does: "x", adds: [], reads: {}, changes: [], open_to: [], today: [], not: [], checks: [] }, files: {}, notes: [], at: NOW.toISOString() });
  const mine = async () => (await s.pieces(A)).find((p) => p.id === id), kept = async () => (await mine()).let_in.map((l) => l.id);
  const give = async () => s.commit(A, { stamp: await s.stamp(A), piece: { id, rev: (await mine()).rev, set: { let_in: [{ id: "p0", of: ["costs:item.last_cost_usd"] }, { id: "someone", of: [] }] } } });
  const change = (o) => ask("ua", "POST", { people: { do: "change", id: "p0", ...WAS, ...o } });
  await give(); assert.equal((await change({})).status, 200); assert.deepEqual(await kept(), ["p0", "someone"], "nothing about them changed");
  for (const o of [{ role: "sales" }, { prices: true }, { costs: true }]) { await change({}); await give(); assert.equal((await change(o)).status, 200); assert.deepEqual(await kept(), ["someone"], JSON.stringify(o)); await change({}); assert.deepEqual(await kept(), ["someone"]); }
  // when it can't be ended, nothing about them is changed
  await give(); const commit = s.commit; s.commit = async () => { throw new Error("the connection dropped"); }; assert.equal((await change({ role: "sales" })).status, 500); assert.equal(db.store.business_people[0].role, "warehouse"); s.commit = commit;
  assert.equal((await ask("ua", "POST", { people: { do: "remove", id: "p0" } })).status, 200); assert.deepEqual(await kept(), ["someone"]);
});

test("the log says who saw what and what was hidden; a person's screen does not open unless it is kept", async () => {
  const { ask, db } = rig([{ role: "sales" }]);
  await ask("sales", "GET", null, screen({ thing: "customer", key: "harlow machine" }));
  await ask("sales", "GET", null, "?plan=1");
  await ask("ua");
  const log = db.store.access_log.map(({ email, role, what, kind, key, hidden }) => ({ email, role, what, kind, key, hidden }));
  assert.deepEqual(log, [
    { email: "sales@marlow.example", role: "sales", what: "thing", kind: "customer", key: "harlow machine", hidden: ["costs"] },
    { email: "ada@marlow.example", role: "owner", what: "today", kind: null, key: null, hidden: [] }], "a refused ask showed nothing, so it is not a line");
  db.store.access_log.push({ client_id: A, at: NOW.toISOString(), user_id: null, email: null, role: "owner", what: "today", kind: null, key: null, hidden: [] });
  const read = (await ask("ua", "GET", null, "?people=1")).body.log;
  assert.deepEqual(read.map((l) => l.email).sort(), [null, "sales@marlow.example"], "everyone's but the reader's own, a setup sitting's too");
  const panel = peoplePanel((await ask("ua", "GET", null, "?people=1")).body);
  assert.match(panel, /Customer: harlow machine<\/td><td>Costs</);
  db.fail["access_log.insert"] = "the connection dropped";
  assert.equal((await ask("sales", "GET", null, screen({}))).status, 500);
  assert.equal((await ask("ua")).status, 200, "the owner's own business always opens");
});

test("before the migration is applied the owner's app works as it did, and the people row stays away", async () => {
  const { ask, db } = rig();
  const from = db.from;
  db.from = (name) => {
    if (!["business_people", "access_log"].includes(name)) return from(name);
    const q = new Proxy({}, { get: (_, k) => (k === "then" ? (ok) => ok({ data: null, error: { code: "PGRST205", message: "no such table" } }) : () => q) });
    return q;
  };
  assert.equal((await ask("ua")).status, 200);
  assert.deepEqual((await ask("ua", "GET", null, "?people=1")).body, { people: null, log: [] });
  assert.equal((await ask("ua", "POST", { people: { do: "add", name: "S", email: "s@x.example", role: "sales" } })).status, 503);
});

test("a role's app shows its own rooms: the map and their sign-in, no key, no plan, no people", async () => {
  const { ask } = rig([{ role: "warehouse" }, { role: "manager" }]);
  for (const role of ["warehouse", "manager"]) {
    const { view } = (await ask(role)).body;
    for (const room of ["home", "built", "wiring", "business"]) assert.doesNotMatch(ownerPage(view, { room, width: 1120, height: 700 }), /data-mcp-|data-plan|data-people|data-alerts/, `${role} ${room}`);
    assert.match(ownerPage(view, { room: "wiring" }), /data-passkeys/);
  }
});

test("setup by role: a manager works the path; opening Today stays the owner's; nobody else is shown it", async () => {
  const { ask, store } = rig([{ role: "sales" }, { role: "manager" }, { role: "warehouse" }]);
  await store.putInput(A, "setup", { rows: { ...SETUP, steps: {}, gaps: [] }, at: NOW.toISOString() });
  for (const role of ["sales", "warehouse"]) {
    const home = await ask(role);
    assert.equal(home.body.view.path, undefined, `${role}: no map, count or name of it is sent`);
    assert.equal((await ask(role, "POST", { open: true })).status, 403, role);
  }
  const m = await ask("manager"), page = ownerPage(m.body.view, { width: 1120 });
  assert.equal(m.body.view.path.stage, "map");
  assert.ok(!page.includes("data-open"), "no button the server would refuse");
  assert.equal((await ask("manager", "POST", { open: true })).status, 403);
  // then the manager says a gap and it is kept under their name
  const said = await ask("manager", "POST", { gap: { do: "say", words: "Tell me when a customer stops buying steel plate." } });
  assert.equal(said.status, 200);
  assert.equal(store.logs.filter((l) => l.what === "gap_said").at(-1).detail.role, "manager");
});

test("two people saving at the same moment: both are kept, and each is told the truth", async () => {
  const { ask, store } = rig([{ role: "sales" }, { role: "manager" }, { role: "office" }]);
  const quote = (who, n) => ask(who, "POST", { act: { name: "log_quote", kind: "customer", key: "Harlow Machine", args: { date: day(n), total_usd: 100 + n } } });
  const made = await Promise.all([quote("sales", 1), quote("ua", 2), quote("manager", 3), quote("office", 4), quote("sales", 5)]);
  assert.deepEqual(made.map((r) => r.status), [200, 200, 200, 200, 200]);
  const quotes = store.inputsOf[A].setup.entered.quote;
  assert.deepEqual(quotes.map((q) => q.total_usd).filter((v) => v < 200).sort((a, b) => a - b), [101, 102, 103, 104, 105]);
  assert.equal(new Set(quotes.map((q) => q.quote)).size, 6, "each with its own number");
  assert.equal(store.logs.filter((l) => l.what === "action_taken").length, 5, "logged once each");
});

test("two files sent at the same moment both join, beside a quote logged with them, and the last can still be taken out", async () => {
  const { ask, store } = rig([{ role: "sales" }, { role: "manager" }]);
  const file = (who, code) => ask(who, "POST", { file: { name: `${code}.csv`, text: `Invoice,Customer,Date,Product,Qty,Amount\n${code},Harlow Machine,2026-11-29,Washer,1,3.00\n` } });
  const quote = ask("sales", "POST", { act: { name: "log_quote", kind: "customer", key: "Harlow Machine", args: { date: day(1), total_usd: 101 } } });
  const got = await Promise.all([file("ua", "W1"), file("ua", "W2"), quote]);
  assert.deepEqual(got.map((r) => r.status), [200, 200, 200], JSON.stringify(got.map((r) => r.body.say)));
  const invoices = () => store.inputsOf[A].invoices.rows.map((r) => r.invoice).filter((n) => /^W/.test(n)).sort();
  assert.deepEqual(invoices(), ["W1", "W2"]);
  assert.ok(store.inputsOf[A].setup.entered.quote.some((q) => q.total_usd === 101));
  assert.equal((await ask("manager", "POST", { take_out: { kind: "invoices" } })).status, 403, "the owner sent it, so a manager may not take it out");
  assert.equal(invoices().length, 2);
  const out = await ask("ua", "POST", { take_out: { kind: "invoices" } });
  assert.equal(out.status, 200, out.body.say);
  assert.deepEqual([invoices().length, store.inputsOf[A].invoices.rows.length], [1, ROWS.length + 1]);
  assert.equal(store.logs.filter((l) => l.what === "file_out").length, 1);
});

test("a list of quotes sent to customers opens for whoever sees prices, its amounts are kept from who doesn't, and what was paid or costs stays shut", () => {
  const T = (means) => ({ type: "text", means }), N = (means, unit) => ({ type: "number", means, ...(unit ? { unit } : {}) });
  const list = (name, plural, key, props) => ontologyOf({ setup: { kinds: { it: { name, plural, means: "a line of it", key, properties: { [key]: T(`its ${key.replace(/_/g, " ")}`), ...props } } } } });
  const q = list("Quote out", "Quotes out", "quote_number", { customer: T("who it is for"), amount: N("its amount"), quoted: N("its quoted", "$"), margin: N("its margin", "%"), cost: N("its cost", "$") });
  const clean = list("Quote out", "Quotes out", "quote_number", { customer: T("who it is for"), amount: N("its amount"), quoted: N("its quoted", "$"), freight: N("its freight") });
  assert.deepEqual(needsOf("it", null, clean), [], "a quote's number is no figure: the list itself opens"); for (const p of ["amount", "quoted"]) assert.deepEqual(needsOf("it", p, clean), ["prices"], p); assert.equal(needsOf("it", "freight", clean).length, 2, "a number nobody gave a unit is held back as before");
  // with what it costs beside it, a price gives the margin away
  for (const p of ["amount", "quoted", "margin", "cost"]) assert.equal(needsOf("it", p, q).length, 2, p);
  // quotes a supplier sent are what the shop pays, and a bill list's dollars stay shut while its bills are named
  const buys = list("Vendor quote", "Vendor quotes", "quote_number", { vendor: T("who sent it"), customer: T("the job it is for"), amount: N("its amount", "$") }); assert.equal(needsOf("it", "amount", buys).length, 2);
  const bills = list("Bill", "Bills", "bill_number", { amount: N("its amount", "$") }); assert.deepEqual(needsOf("it", null, bills), []); assert.equal(needsOf("it", "amount", bills).length, 2);
  // a name that is itself a figure still shuts the list
  for (const [key, f] of [["quoted", T("its quoted")], ["quote_number", T("what we quoted, our price in dollars")], ["price", T("its price")]]) { const o = ontologyOf({ setup: { kinds: { it: { name: "Quote", plural: "Quotes", means: "a quote", key, properties: { [key]: f, customer: T("who") } } } } }); assert.equal(needsOf("it", null, o).length, 2, key); }
});
