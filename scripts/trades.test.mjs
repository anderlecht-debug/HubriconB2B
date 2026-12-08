// Hubris shown in each lead's own trade (Hagen, 2026-12-07: "making hubris for them. Trained for them and built for
// them"): scripts/fixtures/trades.mjs tells Henderson Supply's invented story in other trades, scripts/demo-view.mjs
// writes each to assets/, and lib/trades.js says which one a lead sees.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PROFILES } from "./fixtures/trades.mjs";
import { build } from "./fixtures/henderson/make.mjs";
import { TRADES, demoFile, tradeOf } from "../lib/trades.js";
import { personalise } from "../lib/meet.js";
import { memoryCaller } from "../lib/caller_data.js";
import { bookedPanel } from "../lib/caller_page.js";
import { handleForest } from "../lib/forest_route.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const sampleOf = (trade) => read(TRADES[trade].file.slice(1));

test("a lead's trade comes from its category; a trade with no sample yet shows Henderson Supply's", () => {
  assert.equal(tradeOf({ category: "industrial supplies" }), "industrial");
  assert.equal(tradeOf({ category: " Industrial Machinery " }), "industrial");
  assert.equal(tradeOf({ category: "meat" }), "food");
  assert.equal(tradeOf({ category: "lumber" }), "building");
  assert.equal(tradeOf({ category: "HVAC supplies" }), "building", "the engine writes it in capitals");
  assert.equal(tradeOf({ category: "hvac supplies" }), "building");
  assert.equal(tradeOf({ category: "durable goods" }), null);
  assert.equal(tradeOf({}), null);
  assert.equal(tradeOf(null), null);
  assert.equal(demoFile("industrial"), "/assets/demo-industrial.json");
  for (const none of [null, undefined, "", "durable goods", "__proto__", "constructor", "toString"]) assert.equal(demoFile(none), "/assets/demo-henderson.json", String(none));
});

test("each trade names the sample business its file shows", () => {
  assert.deepEqual(Object.keys(TRADES), Object.keys(PROFILES));
  for (const [trade, t] of Object.entries(TRADES)) assert.equal(t.sample, PROFILES[trade].business, trade);
});

// The demo's phone shows the buyer's last order one line per item (assets/hubricon.css .dm-stage .dm-phone-screen):
// a longer name ends in an ellipsis there. Counting letters is only a first guard: a 29-letter name of wide letters
// was cut short. `node scripts/demo-still.mjs --names` measures each name in the browser beside a two-digit quantity.
test("every sample product's name is short enough to have a chance on the demo's phone", () => {
  for (const [trade, P] of Object.entries(PROFILES)) {
    for (const [, name] of P.products) assert.ok(name.length <= 32, `${trade}: "${name}" is ${name.length} characters; the phone shows 32`);
  }
});

// A maker with lines (Brannock Chemical Co: wash soaps, water treatment, shop chemicals) sells each kind of customer
// only its own: a car wash's order with oilfield or boiler chemicals in it would tell the prospect it isn't real.
test("a trade that sells by line sells each kind of customer only its own line", () => {
  const rowsOf = (text) => text.trim().split("\n").slice(1).map((l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"')));
  let lined = 0;
  for (const [trade, P] of Object.entries(PROFILES)) {
    if (!P.lines) continue;
    lined++;
    const codes = new Set(P.products.map(([code]) => code));
    for (const [kind, line] of Object.entries(P.lines)) for (const code of line) assert.ok(codes.has(code), `${trade}: ${kind}'s ${code} is not a product`);
    for (const kind of P.crossKinds) if (P.lines[kind]) assert.ok(P.lines[kind].includes(P.cross), `${trade}: ${kind} can't buy the ${P.crossWord} it's offered`);
    const kindOf = new Map([...P.planted, ...P.healthy].map((a) => [a.name, a.kind]));
    const { files } = build(P);
    const rows = rowsOf(files[`${P.prefix}invoice-lines.csv`]);
    assert.ok(rows.length > 100, trade);
    for (const [, , customer, , code] of rows) {
      const line = P.lines[kindOf.get(customer)];
      if (line) assert.ok(line.includes(code), `${trade}: ${customer} (${kindOf.get(customer)}) bought ${code}`);
    }
  }
  assert.ok(lined >= 1, "the chemical maker sells by line");
});

test("every category a trade claims is one the list engine writes", () => {
  const engine = read("engine/src/hubricon_engine/leads/criteria.py");
  const seen = new Map();
  for (const [trade, t] of Object.entries(TRADES)) {
    for (const c of t.categories) {
      assert.ok(engine.includes(`"${c}"`), `${trade}: "${c}" is not a category criteria.py writes`);
      assert.ok(!seen.has(c), `"${c}" is claimed by ${seen.get(c)} and ${trade}`);
      seen.set(c, trade);
    }
  }
});

test("each trade's sample tells the whole story, in its own products and customers", () => {
  for (const [trade, P] of Object.entries(PROFILES)) {
    const { golden } = build(P);
    const v = JSON.parse(sampleOf(trade));
    assert.equal(v.business, P.business, trade);
    assert.equal(golden.label, "An invented example", trade);
    assert.deepEqual(v.demo.made, { trade, business: P.business, owner: P.owner, is: P.is ?? "distributor" });
    // what Hubris finds in the sample's invoices before it has any other file: the planted story, by name
    const found = v.demo.found.finds.map((f) => `${f.kind}:${f.who}`);
    assert.ok(found.includes(`slipping:${golden.slipping.account}`), `${trade}: ${found}`);
    assert.ok(found.includes(`lapsed:${golden.lost.account}`), `${trade}: ${found}`);
    assert.ok(found.includes(`slow_payer:${golden.slow_payer.account}`), `${trade}: ${found}`);
    for (const a of golden.old_prices.accounts) assert.ok(found.includes(`stale_price:${a.account}`), `${trade}: ${a.account} ${found}`);
    // the ordering page is the healthy buyer's, and suggests what its neighbours buy and it never has
    assert.equal(v.demo.order.account, golden.healthy.account);
    assert.equal(v.demo.order.suggestion?.item, P.cross, `${trade}: ${JSON.stringify(v.demo.order.suggestion)}`);
    assert.equal(v.demo.order.suggestion.says, `Places like yours also order ${P.crossWord}.`);
    assert.equal(golden.healthy[`buys_${P.crossWord.replace(/ /g, "_")}`], false);
  }
});

test("no trade's sample carries another trade's business, owner or products", () => {
  for (const [trade] of Object.entries(PROFILES)) {
    const text = sampleOf(trade);
    for (const [other, Q] of Object.entries(PROFILES)) {
      if (other === trade) continue;
      assert.ok(!text.includes(Q.business), `${trade} names ${Q.business}`);
      assert.ok(!new RegExp(`\\b${Q.owner}\\b`).test(text), `${trade} names ${Q.owner}`);
      for (const [, name] of Q.products) assert.ok(!text.includes(name), `${trade} sells ${other}'s ${name}`);
      for (const a of Q.planted) assert.ok(!text.includes(a.name), `${trade} has ${other}'s ${a.name}`);
    }
  }
});

test("the prospect's names replace each trade's own sample names, all the way down", () => {
  for (const [trade, P] of Object.entries(PROFILES)) {
    const view = personalise(JSON.parse(sampleOf(trade)), { business: "Trinity Ceramic Supply", first: "Sherry", city: "Dallas" });
    const text = JSON.stringify(view);
    assert.ok(!text.includes(P.business), `${trade}: ${P.business} is left`);
    assert.ok(!new RegExp(`\\b${P.owner}\\b`).test(text), `${trade}: ${P.owner} is left`);
    assert.ok(text.includes("Trinity Ceramic Supply") && /\bSherry\b/.test(text), trade);
    assert.deepEqual(view.sample, { city: "Dallas", business: "Trinity Ceramic Supply" });
  }
});

// The Caller (task 9c): a Meet booked with a lead carries the lead's trade to the demo, read from the lead's category
// when the demo opens, so a booked industrial supplier sees the industrial sample without Hagen typing anything.
// Every lead here is invented.
test("a Meet booked on the Caller opens the demo in the lead's own trade", async () => {
  const NOW = new Date("2026-12-04T16:00:00Z");
  const lead = (n, business, category) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, tz: "America/Chicago", business, owner_first: "Mike",
    phone: `713555010${n}`, city: "Pasadena", category, qualified: true, status: "new", priority: 10 - n, attempts: 0, pickups: 0 });
  const store = memoryCaller({ leads: [lead(1, "Ridgeway Industrial Co.", "industrial supplies"), lead(2, "Bayou Trading Co", "durable goods")],
    meets: [{ id: "00000000-0000-4000-a000-000000000099", business: "Site Booked Supply", first_name: "Ana", city: "Austin", starts_at: "2026-12-05T16:00:00.000Z", source: "site" }],
    settings: { meetLink: "https://meet.google.com/abc-defg-hij" } });
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const post = (body) => handleForest(new Request("https://www.hubricon.com/api/forest", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify(body) }), deps);
  const get = async (q) => (await handleForest(new Request(`https://www.hubricon.com/api/forest${q}`, { headers: { authorization: "Bearer t" } }), deps)).json();
  const book = async (id) => (await (await post({ call: { lead: id, outcome: "meet_booked", step: 8, meet: { at: "2026-12-04T20:00:00.000Z" } } })).json()).booked;

  // an industrial supplier: the industrial sample, on the panel, from Hagen's alert and in the demo
  const ridgeway = await book(lead(1).id);
  assert.equal(ridgeway.trade, "industrial");
  assert.match(bookedPanel(ridgeway), /Halvorsen Industrial Supply's sample screens, in their trade \(industrial supplier\), with Ridgeway Industrial Co\.'s name and Pasadena on them/);
  assert.equal((await get(`?meet=${ridgeway.meet.id}`)).booked.trade, "industrial");
  const { demo } = await get(`?demo=${ridgeway.meet.id}`);
  assert.equal(demo.trade, "industrial");
  assert.equal(demoFile(demo.trade), "/assets/demo-industrial.json");
  const text = JSON.stringify(personalise(JSON.parse(sampleOf(demo.trade)), demo));
  assert.ok(text.includes("Ridgeway Industrial Co.") && !text.includes("Halvorsen Industrial Supply"));

  // a trade with no sample yet: Henderson Supply's, said as it is
  const gem = await book(lead(2).id);
  assert.equal(gem.trade, null);
  assert.match(bookedPanel(gem), /Henderson Supply's sample screens with Bayou Trading Co's name/);
  assert.doesNotMatch(bookedPanel(gem), /in their trade/);
  assert.equal((await get(`?demo=${gem.meet.id}`)).demo.trade, null);

  // a Meet booked on the site has no lead to read a trade from
  assert.equal((await get("?demo=00000000-0000-4000-a000-000000000099")).demo.trade, null);
});
