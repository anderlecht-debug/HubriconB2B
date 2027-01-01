// The business as it runs (lib/money_map.js), held to the raw lines of invented files: every dollar is on a line, what is lit is what is really joined,
// and nothing a role hides is on it.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { ROLES, seatOf, veil } from "./access.js";
import { gapsNow } from "./gaps_now.js";
import { moneyMap, moneyMapHtml } from "./money_map.js";
import { ontologyOf } from "./ontology.js";
import { fold } from "./ontology.js";

const near = (a, b, why) => assert.ok(Math.abs(a - b) < 0.5, `${why}: ${a} and ${b}`), sum = (xs) => xs.reduce((s, x) => s + x, 0);
const made = async (key) => { const app = await appOf({ key }), inputs = await app.store.inputs(app.id), ont = ontologyOf(inputs), gaps = gapsNow({ inputs, ont, asOf: ont.asOf }); return { inputs, ont, gaps, map: moneyMap(ont, { gaps }) }; };
const ALL = Object.fromEntries(await Promise.all(["ashgrove", "corvale"].map(async (k) => [k, await made(k)])));
const day = (d) => Math.floor(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86400000);

for (const [key, { inputs, ont, gaps, map }] of Object.entries(ALL)) {
  const end = day(ont.asOf), goods = new Set(ont.things("item").filter((x) => !x.charge).map((x) => x._key)), item = (r) => (r.code ? fold(r.code) : ont.itemByName(r.what) ?? fold(r.what));
  // straight from the file's own lines, with none of the map's links
  const year = inputs.rows.filter((r) => end - day(r.when) < 365 && day(r.when) <= end && goods.has(item(r)));
  const lane = (k) => map.lanes.find((l) => l.kind === k), named = (k) => new Map(lane(k).nodes.map((t) => [t.key, t]));

  test(`${key}: what runs from items to customers is every dollar of goods sold in the year, less what came back`, () => {
    const on = map.lines.filter((l) => l.b.startsWith("customer|")), pairs = Map.groupBy(year, (r) => `${item(r)}\n${ont.same("customer", r.who)}`);
    near(sum(on.map((l) => l.worth)), sum([...pairs.values()].map((rs) => Math.max(0, sum(rs.map((r) => r.cents ?? 0)) / 100))), "in all");
    for (const l of on.filter((l) => !/~more/.test(l.a + l.b) && l.worth > 0)) near(l.worth, sum((pairs.get(`${l.a.slice(5)}\n${l.b.slice(9)}`) ?? []).map((r) => r.cents ?? 0)) / 100, `${l.a} to ${l.b}`);
  });

  test(`${key}: what runs from suppliers to items is every dollar billed for goods in the year; a rebate is money back and no goods`, () => {
    const bills = inputs.bills.filter((b) => b.cents > 0 && end - day(b.when) < 365 && day(b.when) <= end && goods.has(item(b)));
    near(sum(map.lines.filter((l) => l.a.startsWith("supplier|")).map((l) => l.worth)), sum(bills.map((b) => b.cents ?? 0)) / 100, "billed");
  });

  test(`${key}: a name lit up lights what it is really joined to, and "only from them" is so`, () => {
    const boxOf = (k, id) => (named(k).has(id) ? `${k}|${id}` : `${k}|~more`);
    for (const [who, t] of named("supplier")) {
      const its = new Set(ont.things("supplier_bill").filter((b) => ont.same("supplier", b.supplier) === who && end - day(b.date) < 365).map((b) => b.code ? fold(b.code) : ont.itemByName(b.item)));
      const lit = new Set(t.on.map((i) => map.lines[i]).filter((l) => l.b.startsWith("customer|")).map((l) => l.b)), should = new Set(year.filter((r) => its.has(item(r)) && r.cents > 0).map((r) => boxOf("customer", ont.same("customer", r.who))));
      for (const c of lit) assert.ok(should.has(c) || map.lines.some((l) => l.b === c && l.broken), `${who} lights ${c}`);
      const only = [...its].filter((i) => goods.has(i) && new Set(ont.things("supplier_bill").filter((b) => (b.code ? fold(b.code) : ont.itemByName(b.item)) === i && end - day(b.date) < 365).map((b) => ont.same("supplier", b.supplier))).size === 1);
      const rests = year.filter((r) => only.includes(item(r)) && r.cents > 0), said = t.rests.join(" ");
      if (rests.length) { assert.match(said, only.length === 1 ? /only from them/ : new RegExp(`You buy ${only.length} items only from them`)); assert.match(said, new RegExp(`to ${new Set(rests.map((r) => ont.same("customer", r.who))).size} customers?`)); }
    }
  });

  test(`${key}: everything missing about somebody on the map is on their name, and red only where something is`, () => {
    for (const l of map.lanes) for (const t of l.nodes) {
      assert.deepEqual(t.gaps.map((g) => g.id), gaps.filter((g) => g.about?.kind === l.kind && g.about.key === t.key).map((g) => g.id), t.title);
      assert.equal(Boolean(t.state), t.gaps.length > 0, t.title);
    }
    for (const l of map.lines.filter((l) => l.broken)) assert.ok(gaps.some((g) => [l.a, l.b].includes(`${g.about?.kind}|${g.about?.key}`) && g.hits?.some((k) => [l.a, l.b].includes(`item|${k}`)
      // or it runs to the box of the rest, and the thing it is about is in there
      || [l.a, l.b].includes("item|~more") && !map.lanes.some((x) => x.nodes.some((t) => t.id === `item|${k}`)))), `${l.a} to ${l.b}`);
  });

  test(`${key}: the bars of a name add up to its year, near enough for the one day in 365 that 13 times 4 weeks leaves out`, () => {
    for (const [who, t] of named("customer")) near(sum(t.runs), sum(year.filter((r) => ont.same("customer", r.who) === who && end - day(r.when) < 364).map((r) => r.cents ?? 0)) / 100, who);
  });

  for (const role of Object.keys(ROLES)) test(`${key}: ${role} sees no figure their role hides`, () => {
    const seat = seatOf({ role }), seen = seat.full ? ont : veil(ont, seat), m = moneyMap(seen, { gaps: [] }), html = m ? moneyMapHtml(m, seen) : "";
    if (!seat.prices) assert.doesNotMatch(html, /\$\d/, "no dollars without prices");
    if (!seat.costs) assert.ok(!m || !m.lines.some((l) => l.a.startsWith("supplier|") && m.by === "usd" && l.worth > 100), "no bill's dollars without costs");
  });
}

test("with nothing said to be missing, the room beside the map opens on one name, and with it on none", () => {
  const { map, ont } = ALL.ashgrove, open = (html) => (html.match(/data-mm-panel=/g) ?? []).length - (html.match(/<section class="ws-card mm-p"[^>]* hidden>/g) ?? []).length;
  assert.equal(open(moneyMapHtml(map, ont)), 1); assert.equal(open(moneyMapHtml(map, ont, { next: "<section></section>" })), 0);
});

test("at rest the drawing is quiet: what is wrong, the biggest few, and one line at least to every name that has any", () => {
  const { map } = ALL.ashgrove, rest = map.lines.filter((l) => l.rest), of = (ls) => new Set(ls.flatMap((l) => [l.a, l.b]).filter((x) => !x.endsWith("~more")));
  assert.ok(rest.length < map.lines.length / 2, `${rest.length} of ${map.lines.length}`);
  assert.deepEqual(map.lines.filter((l) => l.broken && !l.rest), []); assert.deepEqual([...of(map.lines)].filter((x) => !of(rest).has(x)), []);
});

test("one scale: between two names twice the money is twice the line, and the box of the rest is off it", () => {
  const { map, ont } = ALL.ashgrove, html = moneyMapHtml(map, ont), wide = map.lines.map((l, i) => ({ ...l, px: Number(html.match(new RegExp(`stroke-width="([\\d.]+)"[^>]*data-i="${i}"`))[1]) }));
  const named = wide.filter((l) => !l.broken && !/~more/.test(l.a + l.b)), top = named.toSorted((p, q) => q.worth - p.worth)[0];
  for (const l of named.filter((l) => l.px > 0.8)) assert.ok(Math.abs(l.px / top.px - l.worth / top.worth) < 0.01, `${l.a} to ${l.b}`);
  assert.deepEqual([...new Set(wide.filter((l) => /~more/.test(l.a + l.b) && !l.broken).map((l) => l.px))], [1.5]);
});

test("each kind is counted on the map as its own list counts it, for every role", () => {
  for (const { map, ont } of Object.values(ALL)) for (const l of map.lanes.filter((l) => ont.kinds[l.kind] && !ont.kinds[l.kind].piece)) { assert.equal(l.all, ont.things(l.kind).length, l.kind); assert.equal(l.nodes.length + (l.more?.n ?? 0), l.all); }
});

test("a shop with nothing joined by name keeps the drawing of its kinds alone", () => {
  assert.equal(moneyMap(ontologyOf({ rows: [], bills: [], setup: {} }), { gaps: [] }), null);
});

// ── a shop whose sheet is all it has ──
const { BOARDS, MORE_BOARDS } = await import("../scripts/trial/pile/boards.mjs"), { filesOf } = await import("../scripts/trial/pile/judge.mjs"), { ownFrom, sortPile } = await import("./pile.js"), { keepLists } = await import("./pile_keep.js"), { readAnyFile } = await import("./owner_route.js");
const board = async (b, today = "2026-08-20") => {
  const [f] = await filesOf({ files: [b.file] }), { tables } = sortPile([f], { read: readAnyFile }), { setup } = keepLists({}, ownFrom(tables, { ont: ontologyOf({ setup: {} }) }).kinds, { at: `${today}T12:00:00.000Z`, day: today }), inputs = { setup, today }, ont = ontologyOf(inputs), gaps = gapsNow({ inputs, ont, asOf: null, today });
  return { ont, gaps, map: moneyMap(ont, { gaps }) };
};
test("a job board alone is drawn by name: who each job is for, every job, and never a figure", async () => {
  let drawn = 0;
  for (const b of [...BOARDS, ...MORE_BOARDS]) {
    const { ont, map } = await board(b); if (!map) continue;
    drawn += 1; const kind = map.lanes.find((l) => ont.kinds[l.kind]?.own).kind, xs = ont.things(kind), jobs = map.lanes.find((l) => l.kind === kind), html = moneyMapHtml(map, ont);
    assert.equal(jobs.all, xs.length, b.trade); assert.doesNotMatch(html, /\$\d|undefined|NaN|\bnull\b/, b.trade);
    for (const l of map.lines) for (const [id, other] of [[l.a, l.b], [l.b, l.a]]) if (id.startsWith(`${kind}|`) && !/~more/.test(id + other)) {
      const { prop } = map.columns.get(other.split("|")[0]), x = xs.find((y) => `${kind}|${y._key}` === id); assert.equal(String(x[prop]).trim().toLowerCase(), other.slice(other.indexOf("|") + 1), `${b.trade}: ${id} to ${other}`);
    }
  }
  assert.ok(drawn >= 20, `${drawn} of ${BOARDS.length + MORE_BOARDS.length}`);
});
test("a job past its day says the day, and the red runs to who waits for it and to nobody else", async () => {
  const { gaps, map } = await board({ file: { name: "Jobs.csv", csv: "Job,For,Due,Stage\nGate,Ash Farm,2026-08-01,Welding\nRail,Bay Inn,2026-09-20,Welding\nStair,Cy Dunn,2026-09-22,Cutting\nFence,Ash Farm,2026-09-24,Cutting\n" } });
  const at = (k) => map.lanes.flatMap((l) => l.nodes).filter((t) => t.title.startsWith(k))[0];
  assert.equal(gaps.length, 1); assert.equal(at("Gate").state, "Past Aug 1"); assert.equal(at("Rail").state, "");
  const red = map.lines.filter((l) => l.broken); assert.deepEqual(red.map((l) => [l.a, l.broken]), [[at("Ash Farm").id, "waits"]]); assert.equal(red[0].b, at("Gate").id);
});
