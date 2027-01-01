/**
 * Whether Hubris says how many to order (lib/order_amounts.js). It ships off: what is running low is listed and every
 * amount is the owner's to type. The same files are read with it on first, so each amount it would say is known, and then
 * none of them may be anywhere with it off: Today, the orders screen, a list, a file taken out, on paper, or what the
 * owner's own Claude is given. The shop is invented; its amounts are big and uneven, so none is there by chance.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AMOUNTS } from "./order_amounts.js";
import { bigApp } from "../scripts/trial/big_bench.mjs";
import { ontologyOf } from "./ontology.js";
import { seatOf } from "./access.js";
import { kindOut } from "./get_out.js";
import { mapFor } from "./owner_business.js";
import { buyingOf } from "./buying.js";
import { buyingCard } from "./buying_card.js";
import { buyingFor } from "./owner_paperwork.js";
import { query } from "./mcp/data.js";
import { readings } from "./mcp/readings.js";
import { stockOf } from "./stock.js";
import { stockView } from "./owner_stock.js";
import { stockCard, todayFolders } from "./owner_page.js";

test("it is off until Hagen says", () => {
  assert.equal(AMOUNTS.on, false);
  assert.match(readFileSync(new URL("./order_amounts.js", import.meta.url), "utf8"), /export const AMOUNTS = \{ on: false \};/);
});

const TODAY = "2026-12-14", now = () => new Date(`${TODAY}T16:00:00Z`), on = (d) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + d * 864e5).toISOString().slice(0, 10), workday = (d) => ![0, 6].includes(new Date(Date.parse(on(d))).getUTCDay());
const csv = (...rows) => rows.map((r) => r.join(",")).join("\n");
// two suppliers with orders on file and one with none, an item in cases of 48, one far from low
const ITEMS = [["CW-7", "Copper washers", "TARN METALS", 613, 700], ["BR-2", "Brass rods", "TARN METALS", 377, 400], ["HX-9", "Hex clips", "OLLER FIXINGS", 1171, 1300], ["ZN-4", "Zinc plates", "OLLER FIXINGS", 211, 90000], ["PK-1", "Packing rings", "VENN SEALS", 439, 500]];
async function shop() {
  const app = await bigApp({ lines: 20, now }), sales = [], bills = [], orders = [];
  for (let d = -110; d <= -1; d++) if (workday(d)) for (const [code, what, , a] of ITEMS) sales.push([["Moss Plumbing", "Reed Boats", "Tern Yard"][-d % 3], on(d), `S${1000 + d}`, code, what, a + (d * d) % 7, 4, (a + (d * d) % 7) * 4]);
  for (const [i, d] of [-100, -86, -72, -58, -44, -30, -16].entries()) for (const [j, [code, what, by, a]] of ITEMS.entries()) { bills.push([by, on(d + 8), `T${i}${by[0]}`, code, what, a * 10, 2, a * 20]); if (by !== "VENN SEALS") orders.push([`P${i}${by[0]}`, by, code, what, a * 10, on(d), on(d + 8)]); void j; }
  const files = { "sales.csv": csv(["Customer", "Invoice Date", "Invoice No", "Product Code", "Product", "Qty", "Unit Price", "Amount"], ...sales), "bills.csv": csv(["Supplier", "Bill Date", "Bill No", "Product Code", "Product", "Qty", "Unit Cost", "Amount"], ...bills),
    "orders.csv": csv(["PO No", "Supplier", "Product Code", "Product", "Qty", "Order Date", "Received Date"], ...orders), "count.csv": csv(["Product Code", "Product", "Supplier", "On Hand", "Count Date", "Case Pack", "Lead Days"], ...ITEMS.map(([code, what, by, , hand]) => [code, what, by, hand, on(-1), code === "HX-9" ? 48 : "", 8])) };
  for (const [name, text] of Object.entries(files)) { const r = await app.ask("POST", "", { file: { name, text } }); assert.equal(r.status, 200, `${name}: ${JSON.stringify(r.data).slice(0, 200)}`); }
  await app.ask("POST", "", { open: true });
  return app;
}
/** Everything that is said of what to order, by where it is said. */
async function saidBy(app) {
  const inputs = { ...(await app.store.inputs(app.id)), today: TODAY }, out = {}, get = async (what, q) => { const r = await app.ask("GET", q); assert.equal(r.status, 200, `${what}: ${JSON.stringify(r.data).slice(0, 200)}`); return (out[what] = JSON.stringify(r.data, null, 1)); };
  app.store.homes = null;
  const home = JSON.parse(await get("Today, as it is sent", ""));
  out["the card of what to order"] = buyingCard(buyingFor(inputs, seatOf({ role: "owner" })));
  out["Today's folders"] = JSON.stringify(todayFolders(home.view ?? home));
  for (const seat of [seatOf({ role: "owner" }), seatOf({ role: "manager" }), seatOf({ role: "warehouse" })]) { const whole = ontologyOf(inputs), ont = mapFor(whole, seat); out[`the map a ${seat.role} reads`] = JSON.stringify((ont.things("stock") ?? []).map((s) => [s.item, s.on_hand, s.running_low, s.order_qty, s]), null, 1); out[`the week's orders as worked out for a ${seat.role}`] = JSON.stringify(buyingOf(inputs, { ont, whole, today: TODAY }), null, 1); }
  await get("the orders screen", `?business=${encodeURIComponent("thing=stock&batch=purchase_order")}`);
  await get("the orders of some items", `?business=${encodeURIComponent("thing=item&batch=purchase_order")}`);
  await get("the orders of one supplier", `?business=${encodeURIComponent("thing=supplier&key=TARN METALS&batch=purchase_order")}`);
  await get("the list of stock", `?business=${encodeURIComponent("thing=stock")}`);
  { const whole = ontologyOf(inputs), taken = kindOut(mapFor(whole, seatOf({ role: "owner" })), "stock"); out["the list of stock taken out as a file"] = JSON.stringify(taken, null, 1); assert.ok(taken); }
  for (const [code] of ITEMS) await get(`the page of ${code}`, `?business=${encodeURIComponent(`thing=item&key=${code}`)}`);
  const stock = stockView({ inputs, business: "Invented Supply" });
  out["the stock card"] = JSON.stringify(stock, null, 1) + stockCard(stock);
  const kept = await app.store.inputs(app.id), ctx = { now, client: { company_name: "Invented Supply" }, hubris: async () => ({ inputs: Object.entries({ invoices: kept.rows, bills: kept.bills, stock_count: kept.sheet, purchase_orders: kept.pos }).map(([kind, rows]) => ({ kind, rows, name: `${kind}.csv` })) }) };
  out["the owner's Claude: the stock reading"] = JSON.stringify(await readings(ctx, { which: ["stock"] }), null, 1);
  out["the owner's Claude: the stock table"] = JSON.stringify(await query(ctx, { table: "stock", limit: 50 }), null, 1);
  return { inputs, out };
}

test("with it off no amount it would have said is anywhere, and what is running low still is", async () => {
  const app = await shop();
  AMOUNTS.on = true;
  const { inputs, out: was } = await saidBy(app), amounts = new Set(), add = (q) => { if (q >= 100) { amounts.add(String(Math.round(q))); amounts.add(Math.round(q).toLocaleString("en-US")); } };
  for (const p of stockOf(inputs, { asOf: on(-1), now: TODAY }).products) { add(p.orderQty); add(p.need); }
  const whole = ontologyOf(inputs), week = buyingOf(inputs, { ont: mapFor(whole, seatOf({ role: "owner" })), whole, today: TODAY });
  for (const r of week.suppliers.flatMap((g) => g.rows)) add(r.order_qty);
  assert.ok(week.lines >= 3, `${week.lines} lines`);
  const holds = (text) => [...amounts].filter((a) => new RegExp(`(?<![\\d.]|\\d,)${a}(?!\\d|,\\d|\\.\\d)`).test(text));
  // the check can see them: with it on they are on each of these
  for (const k of ["the orders screen", "the map a owner reads", "the owner's Claude: the stock reading", "the owner's Claude: the stock table", "the stock card", "the list of stock taken out as a file"]) assert.ok(holds(was[k]).length, `${k} says no amount even when it is on`);
  AMOUNTS.on = false;
  const { out: is } = await saidBy(app);
  for (const [k, text] of Object.entries(is)) assert.deepEqual(holds(text), [], `${k} says an amount`);
  for (const k of ["the orders screen", "the owner's Claude: the stock reading"]) for (const [code, what, , , hand] of ITEMS) if (hand < 9000) assert.ok(is[k].includes(what) || is[k].includes(code), `${k} leaves out ${what}`);
  assert.match(is["the stock card"], /Running low · 4 items/);
  assert.match(is["the card of what to order"], /Running low/);
  assert.doesNotMatch(is["Today's folders"], /Running low|order/, "no folder of what to order");
  const screen = JSON.parse(is["the orders screen"]), html = JSON.stringify(screen).replace(/\\"/g, '"');
  const boxes = [...html.matchAll(/name="qty"[^>]*value="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(boxes.length >= 3 && boxes.every((v) => v === ""), `boxes: ${boxes.join(", ")}`);
  assert.doesNotMatch(html, /data-pw-tick[^>]* checked/);
});
