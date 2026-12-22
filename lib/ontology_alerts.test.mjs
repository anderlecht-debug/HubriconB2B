// lib/ontology_alerts.js: a kept tool's check, watched day to day. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { checkTool, toolSaid } from "./tool.js";
import { alertsOf, alertsScreen } from "./ontology_alerts.js";

const row = (line, who, when, invoice, cents, extra = {}) => ({ line, who, when, what: "Flour 50 lb", code: "FLR50", qty: 1, unitCents: cents, cents, invoice, ...extra });
const WEEK1 = [
  row(2, "Ann's Diner", "2026-11-02", "1001", 2500, { paid: "2026-11-10" }),
  row(3, "Bo's Grill", "2026-11-09", "1002", 2500),
  row(4, "Cy's Cafe", "2026-11-12", "1003", 3000),
];
// a week on: Bo paid, Dee ordered and has not
const WEEK2 = [WEEK1[0], { ...WEEK1[1], paid: "2026-11-18" }, WEEK1[2], row(5, "Dee's Deli", "2026-11-19", "1004", 4000)];

const TOOL = checkTool({
  name: "Open invoices", of: "order", where: [{ property: "open", op: "=", value: true }],
  blocks: [{ id: "all", block: "table", show: ["order", "account", "total_usd"] }, { id: "watch", block: "check", days: "every day", then: "add_note" }],
}).tool;

test("a check is a watch: the first look says what it holds, the next says only what is new and what left", () => {
  assert.ok(TOOL, "the tool checks");
  const first = alertsOf([TOOL], ontologyOf({ rows: WEEK1 }), { day: "2026-11-12" });
  assert.equal(first.alerts.length, 1);
  assert.equal(first.alerts[0].says, "2 orders in it.");
  assert.deepEqual(first.alerts[0].fresh, [], "nothing is news the first time");
  assert.deepEqual(first.seen["Open invoices"].sort(), ["bo's grill|1002", "cy's cafe|1003"]);

  const next = alertsOf([TOOL], ontologyOf({ rows: WEEK2 }), { day: "2026-11-19", seen: first.seen });
  const a = next.alerts[0];
  assert.deepEqual(a.fresh.map((t) => t.key), ["dee's deli|1004"]);
  assert.equal(a.gone, 1, "Bo paid");
  assert.equal(a.says, "1 new since you last looked, 2 in it.");
  assert.deepEqual(a.offers, { action: "add_note", means: "Keep a note on this, for you and Hubris.", writes: "hubricon", on: ["dee's deli|1004"] }, "offered, never done");

  const same = alertsOf([TOOL], ontologyOf({ rows: WEEK2 }), { day: "2026-11-20", seen: next.seen });
  assert.equal(same.alerts[0].says, "2 orders in it, none new.");
  assert.equal(same.alerts[0].offers, undefined);
});

test("a check runs on its days only, stays quiet below its rule, and refuses an action its kind does not have", () => {
  const monday = checkTool({ ...TOOL, blocks: [{ id: "watch", block: "check", days: "Monday", when: { op: ">=", value: 3 } }] }).tool;
  const o = ontologyOf({ rows: WEEK2 });
  assert.equal(alertsOf([monday], o, { day: "2026-11-19" }).alerts.length, 0, "a Thursday");
  const mon = alertsOf([monday], o, { day: "2026-11-23" });
  assert.equal(mon.alerts.length, 0, "2 open, under 3: quiet");
  assert.ok(mon.seen["Open invoices"], "but what it holds is kept, so the next alert knows what is new");
  assert.match(checkTool({ ...TOOL, blocks: [{ id: "w", block: "check", then: "draft_order" }] }).say, /then is one of the actions on an order/);
  assert.match(toolSaid(TOOL).join(" "), /offering to add note each new one/);
  assert.throws(() => alertsOf([TOOL], o, {}), /owner's day/);
});

test("the Today card: each watch, the new things by name with the action offered, and what left", () => {
  const first = alertsOf([TOOL], ontologyOf({ rows: WEEK1 }), { day: "2026-11-12" });
  const { alerts } = alertsOf([TOOL], ontologyOf({ rows: WEEK2 }), { day: "2026-11-19", seen: first.seen });
  const html = alertsScreen(alerts, { href: (p) => `#${new URLSearchParams(p)}` });
  assert.match(html, /<h2 class="ws-label">Watching<\/h2>/);
  assert.match(html, /href="#thing=order&amp;key=dee%27s\+deli%7C1004">1004</);
  assert.match(html, /data-action="add_note" data-kind="order" data-key="dee&#39;s deli\|1004">Add note</);
  assert.match(html, /1 left it since you last looked/);
  assert.equal(alertsScreen([]), "");
  assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b/i);
});
