/**
 * What someone may not see is not in anything they are sent (lib/access.js, blind and veil): not a figure, and not a line,
 * a mark, a question or a place in a list that turns on one. The same invented shop is kept several times over with nothing
 * changed but what it pays, or what it charges, and every screen each person can reach from their own Today is asked for the
 * way their browser asks. All of it has to be the same, word for word. A manager who may not see costs still makes orders,
 * and once could read a cost to within a few cents off the amount at which a sentence appeared.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleOwner } from "./owner_route.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { ROLES } from "./access.js";
import { AMOUNTS } from "./order_amounts.js";

AMOUNTS.on = true;

const A = "11111111-1111-4111-8111-111111111111", NOW = new Date("2026-06-01T18:00:00Z"), TODAY = "2026-06-01";
const on = (d) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + d * 864e5).toISOString().slice(0, 10), workday = (d) => ![0, 6].includes(new Date(Date.parse(on(d))).getUTCDay());
/** What it sells: what one costs and is sold at in cents, how it is billed, and how many are in one of those. Each is a way money could decide something: a size nobody says, a price that looks like a box, a count in cases. */
const ITEMS = [
  { code: "G-1", what: "Work gloves", by: "Norden", each: 400, price: 900, n: 24, unit: "CS", pack: 24, hand: 3, day: 10 },
  { code: "C-2", what: "Glue sticks", by: "Norden", each: 150, price: 420, n: 12, unit: "CS", hand: 30, day: 9 },
  { code: "P-3", what: "Paint pens", by: "Norden", each: 310, price: 650, n: 1, unit: null, hand: 14, day: 6 },
  { code: "T-4", what: "Tape rolls", by: "Aldine", each: 220, price: 500, n: 36, unit: null, hand: 50, day: 12 },
  { code: "S-5", what: "Shop towels", by: "Aldine", each: 90, price: 260, n: 1, unit: null, hand: 20, day: 15 },
  { code: "B-6", what: "Bench brushes", by: "Aldine", each: 700, price: 1500, n: 1, unit: null, hand: 500, day: 4 },
];
/** The shop, where each item costs `cost(i)` times and sells at `price(i)` times what it did. */
function shop({ cost = () => 1, price = () => 1 } = {}) {
  let line = 1;
  const rows = [], bills = [], pos = [];
  ITEMS.forEach((x, i) => {
    const sells = Math.round(x.price * price(i)), pays = Math.max(1, Math.round(x.each * x.n * cost(i)));
    for (let d = -130; d < 0; d++) if (workday(d)) { line++; const k = d === -9 && x.code === "S-5"; rows.push({ line, invoice: `I${line}`, when: on(d), who: ["Fenwick Steel", "Harlow Machine", "Zeller Tool"][line % 3], code: x.code, what: x.what, qty: k ? null : x.day, unitCents: k ? null : sells, cents: sells * x.day }); }
    for (let d = -123, k = 0; d < -2; d += 14, k++) {
      const qty = Math.round((x.day * 10) / x.n) || 1;
      bills.push({ line: ++line, supplier: x.by, when: on(d), bill: `B${x.by[0]}${k}`, code: x.code, what: x.what, qty, unitCents: pays, cents: pays * qty, ...(x.unit ? { unit: x.unit } : {}), ...(x.pack ? { pack: x.pack } : {}) });
      if (x.by === "Norden") pos.push({ line: ++line, po: `PO-${k}`, supplier: x.by, code: x.code, what: x.what, qty, ordered: on(d - 8), received: on(d), ...(x.unit ? { unit: x.unit } : {}) });
    }
  });
  // money back with no quantity on it, some goods back, and a bill that gives its amount alone
  const pens = Math.round(310 * cost(2)), towels = Math.round(90 * cost(4));
  bills.push({ line: ++line, supplier: "Norden", when: on(-2), bill: "BN-C", code: "P-3", what: "Paint pens", qty: null, unitCents: null, cents: -pens * 12, credit: true });
  bills.push({ line: ++line, supplier: "Aldine", when: on(-1), bill: "BA-C", code: "S-5", what: "Shop towels", qty: 40, unitCents: -towels, cents: -towels * 40, credit: true });
  bills.push({ line: ++line, supplier: "Aldine", when: on(-1), bill: "BA-9", code: "S-5", what: "Shop towels", qty: null, unitCents: null, cents: towels * 60 });
  return { rows, bills, pos, sheet: ITEMS.map((x, i) => ({ line: i + 2, code: x.code, what: x.what, onHand: x.hand, counted: on(-3), supplier: x.by, quotedLead: 9, casePack: null, minOrder: null })) };
}
const NAMES = { rows: ["invoices", "sales.csv"], bills: ["bills", "bills.csv"], pos: ["purchase_orders", "orders.csv"], sheet: ["stock_count", "count.csv"] };

/** Every screen this person can reach from their Today, by its address, as their browser is sent it. */
async function sent(files, person, setup) {
  const held = Object.fromEntries(Object.entries(files).map(([k, rows]) => [NAMES[k][0], { name: NAMES[k][1], rows, at: "2026-06-01T08:00:00Z" }]));
  const store = memoryStore({ clients: { [A]: { setup: { business: "Marlow Fabrication", steps: { opened_at: "2026-05-01T00:00:00Z" }, ...setup }, ...held } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow Fabrication", contact_name: "Ada" }], client_users: [], business_people: [{ id: "p1", client_id: A, user_id: "u1", email: "u1@marlow.example", name: "Sam", removed_at: null, ...person }] },
    { users: [{ id: "u1", email: "u1@marlow.example" }], sessions: { tok: { id: "u1", email: "u1@marlow.example" } } });
  const ask = async (query, body) => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: "Bearer tok", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }), { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => NOW });
    return `${r.status} ${/json/.test(r.headers.get("content-type") ?? "") ? JSON.stringify(await r.json()) : "a file"}`;
  };
  const got = new Map([["today", await ask("")]]), left = ["", "thing=stock&batch=purchase_order", "thing=item", "thing=supplier", "thing=stock"], seen = new Set(left);
  // two of the sales orders and their lines are as good as a thousand
  const many = new Map(), enough = (at) => { const k = /^thing=(order|order_line)&key=/.exec(at)?.[1]; if (!k) return false; many.set(k, (many.get(k) ?? 0) + 1); return many.get(k) > 2; };
  while (left.length && got.size < 160) {
    const at = left.shift();
    if (enough(at)) continue;
    const said = await ask(`?business=${encodeURIComponent(at)}`);
    got.set(at, said);
    for (const [, to] of said.matchAll(/#business\?([^"\\]*)/g)) { const next = to.replace(/&amp;/g, "&"); if (!seen.has(next)) { seen.add(next); left.push(next); } }
  }
  // and what a press answers
  got.set("make", await ask("", { paperwork: { do: "make", doc: "purchase_order", mode: "week", at: "", ship: "", note: "", orders: [{ supplier: "norden", po: "HB-1", lines: [{ key: "g-1", qty: "24", each: "", on_order: "0", worked: "1" }] }], today: TODAY } }));
  return got;
}
const same = (a, b, who) => {
  assert.deepEqual([...b.keys()], [...a.keys()], `${who}: the same screens can be reached`);
  for (const [at, said] of a) if (b.get(at) !== said) { const i = [...said].findIndex((c, k) => c !== b.get(at)[k]); assert.fail(`${who}, on ${at || "Your business"}: "${said.slice(Math.max(0, i - 90), i + 90)}" became "${b.get(at).slice(Math.max(0, i - 90), i + 90)}"`); }
};
const WORLDS = [(i) => [24, 1, 12, 0.03, 40, 3][i], (i) => [1 / 24, 1 / 12, 0.1, 36, 1, 0.5][i], () => 6], EITHER = { cost: "pays", price: "charges" };
const PEOPLE = [["a manager who sees neither", { role: "manager", sees_costs: false, sees_prices: false }], ["a manager who sees prices", { role: "manager", sees_costs: false, sees_prices: true }], ["a manager who sees costs", { role: "manager", sees_costs: true, sees_prices: false }],
  ...["sales", "office", "warehouse"].map((role) => [role, { role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }])];
for (const [name, person] of PEOPLE) {
  const hides = [...(person.sees_costs ? [] : ["cost"]), ...(person.sees_prices ? [] : ["price"])], maker = person.role === "manager";
  test(`${name} is sent the same, whatever it ${hides.map((h) => EITHER[h]).join(" and ")}`, async () => {
    // with nothing answered, and for whoever makes the orders with everything answered, so there are amounts to look at
    for (const setup of [{}, ...(maker ? [{ paperwork: { coming: [{ supplier: "Aldine", day: TODAY, lines: [] }], count: { day: TODAY, in: "singles", items: [] } }, edits: [{ kind: "item", key: "c-2", property: "box_of", value: 12, day: TODAY }, { kind: "item", key: "t-4", property: "box_of", value: 1, day: TODAY }] }] : [])]) {
      const as = await sent(shop(), person, setup);
      assert.ok(as.size > 30, `${as.size} screens were reached`);
      if (maker) assert.match(as.get("thing=stock&batch=purchase_order"), setup.edits ? /data-worked=\\"[1-9]/ : /data-pw-row/, "there is something to order");
      for (const w of maker ? WORLDS : WORLDS.slice(0, 2)) same(as, await sent(shop(Object.fromEntries(hides.map((h, k) => [h, (i) => w((i + k) % 6)]))), person, setup), name);
    }
  });
}
test("the owner is told what money says, so the test above could have failed", async () => {
  const see = async (w) => (await sent(shop(w), { role: "manager", sees_costs: true, sees_prices: true }, {})).get("thing=stock&batch=purchase_order");
  assert.notEqual(await see({}), await see({ cost: (i) => [1, 1 / 12, 1, 1, 1, 1][i] }));
});
