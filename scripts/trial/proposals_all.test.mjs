// Every change an owner's own AI can propose, the whole way (docs/build/TOGETHER.md): asked for over the real connector, checked, kept
// waiting, shown on the owner's screen, and taken by their yes, where it is checked again. On an invented company.
import { bare } from "../../lib/ai_words.js";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { PROPOSABLE } from "../../lib/mcp/proposals.js";
import { ACTIONS, WRONGS, ontologyOf } from "../../lib/ontology.js";
import { assistant } from "./connector.mjs";
import { appOf, listen } from "./serve.mjs";

const app = await appOf({ key: "ashgrove", day: 12, lists: true }), { server, url } = await listen(app, 0), base = url.slice(0, -1), { store, id } = app;
after(() => { server.closeAllConnections?.(); server.close(); });
const cookie = (await fetch(base + "/")).headers.get("set-cookie").split(";")[0];
const post = async (body) => { const r = await fetch(`${base}/api/owner`, { method: "POST", headers: { cookie, origin: base, "content-type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
const screen = async () => (await (await fetch(`${base}/api/owner?business=`, { headers: { cookie } })).json()).html;
const { data: { mcp } } = await post({ mcp: { do: "key" } }), ai = assistant(mcp.link);
await ai.start();
const ont = async () => ontologyOf(await store.inputs(id)), first = await ont(), who = first.things("customer")[0], coded = first.things("item").find((i) => i.code && i.sold), its = first.linked(who, "places")[0];

/** One proposed and said yes to: what the owner saw, and what they were told. */
async function through(action, target, args) {
  const r = await ai.use("propose", { action, target, args, why: "You asked for it." });
  assert.equal(r.ok, true, `${action}: ${r.says}`);
  const p = store.proposed.at(-1), html = await screen(), at = html.indexOf(`data-proposal="${p.id}"`), item = html.slice(html.lastIndexOf("<li", at), html.indexOf("</li>", at));
  assert.match(item, /Keep it/, `${action} can be kept`);
  assert.doesNotMatch(item, /can't be kept|[a-z]_[a-z]+ (takes|needs)/, action);
  const yes = await post({ proposal: { id: p.id, yes: true } });
  assert.equal(yes.status, 200, `${action}: ${yes.data.say}`);
  return ont();
}

test("every action the connector can propose is kept by the owner's yes", async () => {
  const on = { kind: "customer", key: who._key }, day = "2026-06-13", tried = new Set(), go = (a, t, x) => { tried.add(a); return through(a, t, x); };
  // every input there is, so none of them is refused the second time
  const full = (action, x) => { assert.deepEqual(Object.keys(x).sort(), Object.keys(ACTIONS[action].inputs).sort(), `${action}: the test fills everything it takes`); return x; };
  let now = await go("set_agreed_price", on, full("set_agreed_price", { item: coded.item, unit_price_usd: 12.345, from: day, note: "for the year" }));
  const agreed = now.things("agreed_price").at(-1);
  assert.deepEqual([agreed.unit_price_usd, agreed.code, agreed.item], [12.345, coded.code, coded.item]);
  now = await go("log_quote", on, full("log_quote", { date: day, total_usd: 1840, item: coded.code, what: "spring order" }));
  const quote = now.things("quote").at(-1);
  await go("mark_quote", { kind: "quote", key: quote._key }, full("mark_quote", { status: "won", decided: day, order: its.order }));
  await go("reopen_quote", { kind: "quote", key: quote._key }, {});
  now = await go("log_job", on, full("log_job", { due: "2026-06-20", item: coded.item, what: "cut plate", qty: 4, price_usd: 300 }));
  const job = now.things("job").at(-1);
  await go("finish_job", { kind: "job", key: job._key }, full("finish_job", { done: day, order: its.order }));
  await go("reopen_job", { kind: "job", key: job._key }, {});
  await go("add_material", { kind: "item", key: coded._key }, full("add_material", { item: "Made-up resin", qty_per: 2, unit_cost_usd: 3.5 }));
  now = await go("edit", on, { property: "kind", value: "Machine shop" });
  assert.equal(bare(now.get("customer", who._key).kind), "Machine shop");
  // the answers Today keeps can come from their AI too
  now = await go("heard_from", on, full("heard_from", { about: "paying", said: "Friday", item: coded.item, until: "2026-06-19" }));
  assert.equal(bare(now.things("answer").at(-1).said), "Friday");
  const wrong = { wrong: Object.values(WRONGS)[0], paper: "M-1001", until: "2026-06-19", item: coded.item, should_be_usd: 10, amount_usd: 25 };
  await go("dispute_bill", { kind: "supplier", key: now.things("supplier")[0]._key }, full("dispute_bill", wrong));
  now = await go("fix_invoice", on, full("fix_invoice", wrong));
  const bad = now.things("correction").at(-1);
  assert.equal(bad.fixed, null, "still to be put right");
  now = await go("mark_fixed", { kind: "correction", key: bad._key }, full("mark_fixed", { fixed: day }));
  assert.equal(now.get("correction", bad._key).fixed, day);
  now = await go("set_price", { kind: "item", key: coded._key }, full("set_price", { unit_price_usd: 41.5 }));
  assert.equal(now.get("item", coded._key).list_price_usd, 41.5);
  // an order they are still waiting on
  const pos = (await store.inputs(id)).pos ?? [], due = { line: pos.length + 2, supplier: now.things("supplier")[0].name, po: "PO-MADE-UP", code: coded.code, what: coded.item, ordered: "2026-05-13", qty: 5, received: null };
  await store.putInput(id, "purchase_orders", { name: "purchase-orders.csv", rows: [...pos, due], at: new Date().toISOString() });
  const order = (await ont()).things("purchase_order").find((o) => o.open || o.expected);
  await go("mark_order", { kind: "purchase_order", key: order._key }, full("mark_order", { did: "still coming", day: "2026-06-30" }));
  assert.deepEqual([...tried].sort(), [...PROPOSABLE].sort(), "none was left out");
});

test("a code beside an item says which item, and one that is nobody's is refused", async () => {
  const r = await ai.use("propose", { action: "set_agreed_price", target: { kind: "customer", key: who._key }, args: { item: coded.item, code: "MADE-UP-NONE", unit_price_usd: 1, from: "2026-06-13" } });
  assert.equal(r.ok, false);
});

test("what an owner is told is never in the words of the code", async () => {
  store.proposed.push({ ...structuredClone(store.proposed[0]), id: "11111111-2222-4333-8444-555555555555", status: "waiting", decided_at: null, change: { ...store.proposed[0].change, args: { nonsense_field: 1 } } });
  assert.doesNotMatch(await screen(), /set_agreed_price|nonsense_field/);
  const r = await post({ proposal: { id: "11111111-2222-4333-8444-555555555555", yes: true } });
  assert.equal(r.status, 409);
  assert.match(r.data.say, /Your AI sent something Hubris can't keep/);
});
