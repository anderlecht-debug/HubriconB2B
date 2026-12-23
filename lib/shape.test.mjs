// A tool the owner builds or changes by hand (lib/shape.js): its boxes hold every tool Hubris makes, what is shown is
// what is kept, and a change can be put back. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mayAsk, seatOf } from "./access.js";
import { memoryStore } from "./agent_store.js";
import { putBack } from "./argo.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { checkKind, mapShape, ontologyOf } from "./ontology.js";
import { dueOn, ownResult, ownSaid, whenSaid } from "./own.js";
import { cutTool } from "./access_lists.js";
import { joinedList } from "./resolve.js";
import { checkTool, runTool } from "./tool.js";
import { kindAnswer } from "./own_kind.js";
import { businessParams, businessScreen, mapFor } from "./owner_business.js";
import { handleOwner } from "./owner_route.js";
import { shapeAnswer, shapeOf, slugOf } from "./shape.js";
import { mayInSitting } from "./sitting.js";
import { RECIPES } from "./tool_recipes.js";

const row = (line, who, when, what, code, cents, invoice, paid) => ({ line, who, when, what, code, qty: 1, unitCents: cents, cents, invoice, due: when, ...(paid ? { paid } : {}) });
const ROWS = [
  row(2, "Ann's Diner", "2026-09-02", "Valve body 2in", "VB2", 40000, "1001", "2026-09-20"), row(3, "Ann's Diner", "2026-11-02", "Valve body 2in", "VB2", 40000, "1002"),
  row(4, "Bo's Grill", "2026-10-09", "Valve body 3in", "VB3", 600000, "1003"), row(5, "Bo's Grill", "2026-11-19", "Valve body 3in", "VB3", 60000, "1004", "2026-11-28"),
  row(6, "Cy's Cafe", "2026-06-09", "Valve body 3in", "VB3", 5000, "1005", "2026-07-01"), row(7, "Cy's Cafe", "2026-11-30", "Valve body 2in", "VB2", 7000, "1006")];
const at = (own = [], setup = {}) => ({ rows: ROWS, bills: [{ line: 2, when: "2026-08-01", who: "Sup Co", what: "Valve body 2in", code: "VB2", qty: 2, unitCents: 9000, cents: 18000 }], sheet: [{ what: "Valve body 2in", code: "VB2", onHand: 2 }], files: { invoices: "invented.csv" }, setup, own });
const AT = { at: "2026-12-01T10:00:00Z" };
const COL = (p) => ({ p, fill: false });
const NEW = { name: "Big open orders", asked: "Who owes us the most?", every: "1", of: "order", show: ["order", "account", "date", "total_usd"].map(COL), sort: { p: "total_usd", dir: "desc" },
  where: [{ p: "open", op: "yes" }], calcs: [], charts: [], rest: [], filters: ["account"] };
const keep = (inputs, form = NEW, more = {}) => shapeAnswer(inputs, { do: "keep", form, ...more }, AT);
const ok = (r) => { assert.equal(r.say, undefined, r.say); return r; };
const rowsOf = (own, inputs = at([own])) => ownResult(own, inputs, "2026-11-30", { max: 50 }).rows.map((r) => r.who);

test("a tool built from an empty form is kept as one of the owner's lists, and shows what it says", () => {
  const r = ok(keep(at())), own = r.list[0];
  assert.deepEqual([own.name, own.asked, own.every], ["Big open orders", "Who owes us the most?", 1]);
  assert.deepEqual(rowsOf(own), ["Bo's Grill · 1003", "Ann's Diner · 1002", "Cy's Cafe · 1006"]);
  assert.equal(r.said, "Turned on: Big open orders. It shows on Today every Monday.");
  assert.equal(r.log.what, "own_shaped");
});

test("the boxes hold every tool in the recipe book: opened and kept untouched, nothing changes", () => {
  for (const id of Object.keys(RECIPES)) {
    const inputs = { item_lapsed: { item: "VB2", days: 30 }, never_bought: { item: "VB2" } }[id] ?? {}, setup = { entered: { quote: [{ quote: "Q-1", account: "Ann's Diner", date: "2026-11-01", total_usd: 90, status: "open" }], material: [{ id: "M-1", made: "Valve body 3in", item: "Valve body 2in", qty_per: 1 }] } };
    const have = { ...at([{ name: "T", asked: "q", recipe: id, inputs, every: "day" }], setup), pos: [{ line: 2, po: "P-1", supplier: "Sup Co", what: "Valve body 2in", code: "VB2", qty: 4, ordered: "2026-10-01", received: null }] }, open = shapeOf(have, "T");
    assert.equal(shapeAnswer(have, { do: "keep", ...open }, AT).say, "Nothing here is different yet.", id);
    // and a new name alone leaves it the recipe it was
    const r = ok(shapeAnswer(have, { do: "keep", ...open, form: { ...open.form, name: "Mine" } }, AT));
    assert.deepEqual([r.list.length, r.list[0].name, r.list[0].recipe], [1, "Mine", id]);
  }
});

test("a tool changed by hand keeps the version before it, and one tap puts that back", () => {
  const have = at([{ name: "Paying late", asked: "Who pays late?", recipe: "late_invoices", inputs: {}, every: "day", made_at: "2026-11-01T00:00:00Z", proposed: "p:late" }]), open = shapeOf(have, "Paying late");
  const form = { ...open.form, name: "Over $1,000 and late", where: [...open.form.where, { p: "total_usd", op: ">", v: "$1,000" }], show: open.form.show.slice(0, 3) };
  const r = ok(shapeAnswer(have, { do: "keep", ...open, form }, AT)), own = r.list[0];
  assert.equal(own.recipe, undefined);
  assert.deepEqual(own.tool.where.at(-1), { property: "total_usd", op: ">", value: 1000 });
  assert.deepEqual([own.proposed, own.made_at, own.versions.length], ["p:late", "2026-11-01T00:00:00Z", 1], "what it started as is not offered again");
  assert.deepEqual(rowsOf(own), ["Bo's Grill · 1003"]);
  const back = putBack(r.list, "Over $1,000 and late", AT.at, mapShape({}));
  assert.equal(back.back.recipe, "late_invoices");
});

test("a column is worked out from two numbers, from days, from a place in line and from what a thing is linked to", () => {
  const calc = (c) => ({ was: "", from: "", name: "", ...c });
  const form = { ...NEW, of: "customer", where: [], filters: [], show: ["account"].map(COL), sort: { p: "", dir: "desc" }, calcs: [
    calc({ name: "Open over $100", how: "linked", agg: "sum", over: "places|total_usd", cp: "open", cop: "yes" }),
    calc({ name: "Share open", how: "math", a: "p:open_over_100", op: "share", b: "p:spend_usd" }),
    calc({ name: "Days quiet", how: "since", by: "last_order" }), calc({ name: "Place", how: "rank", by: "spend_usd", dir: "desc" }),
    calc({ name: "Orders lately", how: "linked", agg: "count", over: "places|", cp: "date", cop: ">=", cv: "30", cwhen: "ago" })] };
  // each new column can be shown once it has a name
  const shown = { ...form, show: ["account", "open_over_100", "share_open", "days_quiet", "place", "orders_lately"].map(COL) };
  const own = ok(keep(at(), shown)).list[0], calcs = Object.fromEntries(own.tool.blocks.filter((b) => b.block === "calculation").map((b) => [b.name, b.unit]));
  assert.deepEqual(calcs, { open_over_100: "$", share_open: "%", days_quiet: "days", place: "count", orders_lately: "count" });
  const r = shapeAnswer(at([own]), { do: "look", ...shapeOf(at([own]), own.name) });
  const bo = r.preview.match(/<tr[^>]*><th scope="row"[^>]*><a[^>]*>Bo&#39;s Grill<\/a><\/th>(.*?)<\/tr>/)[1].replace(/<\/td>/g, "|").replace(/<[^>]+>/g, "");
  assert.equal(bo, "$6,000|90.9%|11 days|1|1|");
});

test("a column is worked out through two links, and nothing is counted twice when two ways lead to it", () => {
  // one order with both of Sup Co's items on it, another with one, and an item somebody else supplies
  const two = (line, code, cents, invoice) => ({ ...row(line, "Ann's Diner", "2026-11-02", `Valve ${code}`, code, cents, invoice) });
  const rows = [two(2, "A", 1000, "1"), two(3, "B", 2000, "1"), two(4, "A", 4000, "2"), two(5, "C", 8000, "2")];
  const bill = (line, who, code) => ({ line, when: "2026-08-01", supplier: who, what: `Valve ${code}`, code, qty: 2, unitCents: 100, cents: 200, bill: `b${line}` });
  const have = { ...at(), rows, bills: [bill(2, "Sup Co", "A"), bill(3, "Sup Co", "B"), bill(4, "Other Co", "C"), bill(5, "Sup Co", "A")] };
  const calc = (name, agg, over, more = {}) => ({ was: "", from: "", name, how: "linked", agg, over, ...more });
  const form = { ...NEW, every: "0", of: "supplier", where: [], filters: [], sort: { p: "", dir: "desc" }, calcs: [calc("Sold of theirs", "sum", "bought_from.line_item|amount_usd"), calc("Lines", "count", "bought_from.line_item|"), calc("Big ones", "count", "bought_from.line_item|", { cp: "amount_usd", cop: ">", cv: "15" })], show: ["supplier", "sold_of_theirs", "lines", "big_ones"].map(COL) };
  const kept = ok(keep(have, form)).list[0], t = (tool) => runTool(tool, ontologyOf(have)).blocks.find((b) => b.block === "table").rows.map((r) => r.values);
  assert.deepEqual(t(kept.tool).sort((a, b) => b[1] - a[1]), [["Other Co", 80, 1, 1], ["Sup Co", 70, 3, 2]]);
  assert.deepEqual(kept.tool.blocks[0].formula.sum.path, ["bought_from", "line_item"]);
  // both of their items are on order 1: three links reach it twice, and it is one order
  const orders = checkTool({ name: "x", of: "supplier", blocks: [{ id: "n", block: "calculation", name: "orders_n", formula: { count: { path: ["bought_from", "line_item", "has_line"] } } }, { id: "s", block: "calculation", name: "orders_usd", formula: { sum: { path: ["bought_from", "line_item", "has_line"], property: "total_usd" } } }, { id: "r", block: "table", show: ["supplier", "orders_n", "orders_usd"] }] }).tool;
  assert.deepEqual(t(orders).find((r) => r[0] === "Sup Co"), ["Sup Co", 2, 150]);
  // it opens in its boxes and comes back the same
  const open = shapeOf({ ...have, own: [kept] }, kept.name);
  assert.equal(open.form.calcs[0].over, "bought_from.line_item|amount_usd");
  assert.equal(shapeAnswer({ ...have, own: [kept] }, { do: "keep", ...open }, AT).say, "Nothing here is different yet.");
  const drawn = shapeAnswer(have, { do: "look", form }).form;
  assert.match(drawn, /Order lines, through its items/);
  assert.doesNotMatch(drawn, /through its [^<]*jobs/, "nothing through what this business has none of");
  for (const over of ["bought_from.nope|", "__proto__.constructor|", "a.b.c.d|x", ".|", "bought_from.bought_from.bought_from|"]) assert.match(shapeAnswer(have, { do: "look", form: { ...form, calcs: [calc("Lines", "count", over)], show: [COL("supplier")] } }).say, /choose what it is worked out from/);
});

test("a column given a new name takes it everywhere, in the parts kept as they were too", () => {
  const have = at([{ name: "Biggest", asked: "q", recipe: "biggest", inputs: {}, every: "day" }]), open = shapeOf(have, "Biggest");
  const c = open.form.calcs.find((x) => x.name), was = c.was;
  const sent = { ...open, form: { ...open.form, name: "Mine", calcs: open.form.calcs.map((x) => (x === c ? { ...x, name: "Renamed one" } : x)) } };
  const own = ok(shapeAnswer(have, { do: "keep", ...sent }, AT)).list[0], text = JSON.stringify(own.tool);
  assert.ok(text.includes('"renamed_one"') && !text.includes(`"${was}"`), text);
  assert.equal(ownResult(own, have, "2026-11-30", {}).total, ownResult(have.own[0], have, "2026-11-30", {}).total);
  // the next look sends the new name back, and it still holds
  const now = (x) => JSON.parse(JSON.stringify(x).replaceAll(`"${was}"`, '"renamed_one"').replaceAll(`:${was}"`, ':renamed_one"')), next = now(sent.form);
  for (const x of next.calcs) if (x.was === "renamed_one") x.from = was;
  const again = { ...sent, form: next };
  assert.deepEqual(ok(shapeAnswer(have, { do: "keep", ...again }, AT)).list[0].tool, own.tool);
});

test("charts, a grid and a big number are drawn on their numbers, and Today still reads the table", () => {
  const charts = [{ kind: "figure", label: "Still open", agg: "sum", mp: "total_usd" }, { kind: "bar", by: "date", bucket: "month", agg: "sum", mp: "total_usd" }, { kind: "pie", by: "open", agg: "count" }, { kind: "pivot", by: "account", split: "date|month", agg: "sum", mp: "total_usd" }];
  const r = ok(shapeAnswer(at(), { do: "look", form: { ...NEW, where: [], charts } }));
  assert.match(r.preview, /Still open/); assert.match(r.preview, /ws-pivot/); assert.match(r.preview, /<svg/);
  const own = ok(keep(at(), { ...NEW, charts })).list[0];
  assert.equal(own.tool.blocks.find((b) => ["table", "pivot"].includes(b.block)).block, "table");
  assert.deepEqual(shapeOf(at([own]), own.name).form.charts.map((c) => c.kind), ["figure", "bar", "pie", "pivot"]);
});

test("any one of some conditions is enough, beside the ones that all hold, and it is said, reopened and hidden as they are", () => {
  const any = [{ p: "total_usd", op: ">", v: "5000" }, { p: "date", op: "<", v: "2026-07-01", when: "day" }];
  const own = ok(keep(at(), { ...NEW, where: [], any })).list[0];
  assert.deepEqual(rowsOf(own), ["Bo's Grill · 1003", "Cy's Cafe · 1005"]);
  assert.match(ownSaid(own), /your orders where either total over \$5,000 or date before Jul 1, 2026, filtered by account\./);
  const both = ok(keep(at(), { ...NEW, any })).list[0];
  assert.deepEqual(rowsOf(both), ["Bo's Grill · 1003"], "open, and one of the two");
  assert.match(ownSaid(both), /your orders still open where either total over \$5,000 or date before/);
  const open = shapeOf(at([own]), own.name);
  assert.deepEqual(open.form.any.map((c) => [c.p, c.op, c.v]), [["total_usd", ">", "5000"], ["date", "<", "2026-07-01"]]);
  assert.equal(shapeAnswer(at([own]), { do: "keep", ...open }, AT).say, "Nothing here is different yet.");
  assert.match(shapeAnswer(at(), { do: "look", form: { ...NEW, any } }).form, /And any one of these:/);
  // a spec without one is the spec it always was
  assert.equal("any" in ok(keep(at())).list[0].tool, false);
  assert.match(checkTool({ ...own.tool, any: [{ property: "nope", op: "=", value: 1 }] }).say, /any: an order has no "nope"/);
  // a price hidden from a role hides the tool that sorts by it into the group, as a condition does
  const seat = seatOf({ role: "warehouse" }), have = at([own]), ont = mapFor(ontologyOf(have), seat);
  assert.equal(cutTool(own.tool, ont, seat, have), null);
  // and a name the owner joined to another is still found
  const joined = joinedList({ tool: { ...own.tool, any: [{ property: "account", op: "=", value: "Bo Grill" }] } }, { rows: ROWS, setup: { aliases: { customer: { "Bo Grill": "Bo's Grill" } } } }, { rows: ROWS });
  assert.equal(joined.tool.any[0].value, "Bo's Grill");
});

test("what is missing is asked for in plain words, and what was typed stays in its box", () => {
  const no = (more, says) => { const r = shapeAnswer(at(), { do: "look", form: { ...NEW, ...more } }); assert.match(r.say, says); assert.ok(r.form && !r.preview); return r.form; };
  assert.match(no({ where: [{ p: "total_usd", op: ">", v: "lots" }] }, /“Total is over” needs a number/), /value="lots"/);
  no({ where: [{ p: "" }] }, /Choose what each condition reads/);
  no({ show: [] }, /at least one column/);
  no({ show: [COL("order"), COL("order")] }, /Order is a column twice/);
  no({ show: Array.from({ length: 9 }, () => COL("order")) }, /at most 8 columns/);
  no({ calcs: [{ name: "", how: "math" }] }, /Name the column/);
  no({ calcs: [{ name: "Total", how: "rank", by: "total_usd" }, { name: "Total", how: "rank", by: "total_usd" }] }, /already a column called total/);
  no({ calcs: [{ was: "aa", name: "Aa", how: "math", a: "p:bb", op: "+", b: "n", bn: "1" }, { was: "bb", name: "Bb", how: "math", a: "p:aa", op: "+", b: "n", bn: "1" }] }, /worked out from itself/);
  no({ charts: [{ kind: "pie", by: "", agg: "count" }] }, /Choose what the pie chart goes by/);
  assert.match(keep(at(), { ...NEW, name: " " }).say, /Give it a name/);
  assert.match(keep(at([{ name: "big OPEN orders", asked: "q", measure: "days_since_order", op: "over", value: 30, every: "day" }])).say, /already have one called big OPEN orders/);
});

test("a new one starts from the book, from one only ready, or from a kept one, which stays as it was", () => {
  const seenOn = (html) => ({ from: html.match(/data-from="([^"]*)"/)[1].replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&") });
  const have = at([{ name: "Biggest", asked: "q", recipe: "biggest", inputs: {}, every: 1, group: "Money", made_at: "2026-11-01", proposed: "p:x" }]);
  const list = businessScreen(have, businessParams("shape=1"));
  assert.match(list, /Or start from one of these/); assert.match(list, /from=book%3Alate_invoices/);
  assert.doesNotMatch(list, /book%3A(quotes|running_low|item_lapsed)/, "only those that show somebody and need nothing first");
  // from the book, untouched but for its name: it is that recipe, so what is made better there reaches it
  const book = businessScreen(have, businessParams("shape=1&from=book:late_invoices"));
  assert.match(book, /Start from /); assert.match(book, /kept as a new one/);
  const from = seenOn(book).from, form = { ...shapeOf(at([{ name: "T", asked: "q", recipe: "late_invoices", inputs: {}, every: "day" }]), "T").form, name: "Mine" };
  assert.equal(ok(shapeAnswer(have, { do: "keep", from, form }, AT)).list[1].recipe, "late_invoices");
  // changed, it is their own; a part the boxes don't hold comes along
  const made = ok(shapeAnswer(have, { do: "keep", from, form: { ...form, where: [...form.where, { p: "total_usd", op: ">", v: "1000" }] } }, AT));
  assert.equal(made.list[1].recipe, undefined); assert.deepEqual(made.list[0], have.own[0]);
  // one only ready: not offered again once kept, and its inputs come with it
  const ready = [{ key: "p:item:VB2", name: "Valve watch", own: { name: "Valve watch", asked: "Who stopped?", recipe: "item_lapsed", inputs: { item: "VB2", days: 5 }, every: 3 } }], on = { proposals: () => ready };
  assert.match(businessScreen(have, businessParams("shape=1"), on), /from=ready%3Ap%3Aitem%3AVB2/);
  const r = seenOn(businessScreen(have, businessParams("shape=1&from=ready:p:item:VB2"), on)), open = shapeOf(at([ready[0].own]), "Valve watch").form;
  const own = ok(shapeAnswer(have, { do: "keep", ...r, form: open }, AT)).list[1];
  assert.deepEqual([own.proposed, own.recipe, own.inputs, own.every], ["p:item:VB2", "item_lapsed", { item: "VB2", days: 5 }, 3]);
  // a copy goes in the same group, under a name of its own, with no past
  const copy = businessScreen(have, businessParams("shape=1&from=copy:Biggest"));
  assert.match(copy, /value="Biggest copy"/);
  const two = ok(shapeAnswer(have, { do: "keep", ...seenOn(copy), form: { ...shapeOf(have, "Biggest").form, name: "Biggest copy" } }, AT)).list;
  assert.deepEqual([two.length, two[1].name, two[1].group, two[1].proposed, two[1].versions], [2, "Biggest copy", "Money", undefined, undefined]);
  // a list that is one measure is copied with its line
  const quiet = at([{ name: "Quiet", asked: "Who's quiet?", measure: "days_since_order", op: "over", value: 5, every: "day" }]);
  const line = shapeAnswer(quiet, { do: "keep", from: "copy:Quiet", form: { name: "Quieter", asked: "", every: "day", value: "60" } }, AT);
  assert.deepEqual(ok(line).list.map((o) => o.value), [5, 60]);
  for (const bad of ["copy:Nope", "book:item_lapsed", "book:__proto__", "ready:zz", "{", '{"recipe":"constructor"}', "null", "x"]) {
    assert.match(shapeAnswer(have, { do: "look", from: bad, form: {} }).say, /isn't there any more/, bad);
    assert.match(businessScreen(have, businessParams(new URLSearchParams({ shape: 1, from: bad }).toString())), /What is it about/, bad);
  }
});

test("a list that is one measure changes its line, its days and its name, and nothing else is offered", () => {
  const own = { name: "Quiet", asked: "Who's quiet?", measure: "days_since_order", op: "over", value: 5, every: "day" }, have = at([own]), open = shapeOf(have, "Quiet");
  const look = ok(shapeAnswer(have, { do: "look", ...open }));
  assert.match(look.form, /Its line: over how many days/); assert.doesNotMatch(look.form, /data-sh-more/);
  const r = ok(shapeAnswer(have, { do: "keep", ...open, form: { ...open.form, value: "20", every: "0" } }, AT));
  assert.deepEqual([r.list[0].value, r.list[0].every, rowsOf(r.list[0]).join()], [20, 0, "Ann's Diner"]);
  assert.match(shapeAnswer(have, { do: "keep", ...open, form: { ...open.form, value: "-4" } }, AT).say, /whole number from 0 to 730/);
});

test("one kept for when they open it never shows on Today by itself", () => {
  const own = ok(keep(at(), { ...NEW, every: "0" })).list[0];
  assert.equal(own.every, 0);
  assert.ok([1, 2, 3, 4, 5, 6, 7].every((d) => !dueOn(own, `2026-12-0${d}`)));
  assert.equal(whenSaid(0), "Only when you open it");
});

test("a kind only this business has is built on, filled in its own words", () => {
  const R = (name, type = "text", more = {}) => ({ name, type, means: "", ...more });
  const k = kindAnswer(at(), { do: "keep", name: "Machine", plural: "", means: "Each machine.", rows: [R("Machine", "text", { key: true }), R("Hours", "number", { unit: "hours" }), R("State", "choices", { choices: "Running\nDown" })] }, { ...AT, day: "2026-12-01", seat: seatOf({ role: "owner" }) });
  const setup = { ...k.setup, entered: { machine: [{ machine: "Press 1", hours: 310, state: "Running" }, { machine: "Press 2", hours: 90, state: "Down" }] } }, have = at([], setup);
  assert.match(businessScreen(have, businessParams("shape=1")), /shape=1&amp;on=machine/);
  const html = businessScreen(have, businessParams("shape=1&on=machine"));
  assert.match(html, /Build a tool on your machines/); assert.match(html, /Press 1/);
  const own = ok(keep(have, { ...NEW, of: "machine", show: [COL("machine"), COL("hours")], sort: { p: "hours", dir: "desc" }, where: [{ p: "state", op: "=", v: "down" }], filters: [] })).list[0];
  assert.deepEqual(rowsOf(own, at([own], setup)), ["Press 2"]);
});

test("a new tool opens with columns, one chart and examples of this business's own, each of which shows something", () => {
  const count = (inputs, on, ex) => { const html = businessScreen(inputs, businessParams(new URLSearchParams({ shape: 1, on, ex }).toString())); assert.doesNotMatch(html, /data-shape-preview tabindex="-1"><p class="ws-empty"/, `${on} ${ex}`); return +html.match(/<p class="ws-label ws-count">([\d,]+)</)[1].replace(",", ""); };
  const first = businessScreen(at(), businessParams("shape=1&on=order"));
  assert.match(first, /data-sh-rows="charts"><li/); assert.match(first, /<svg/);
  const seen = (html) => [...html.matchAll(/ex=([a-z0-9-]+)"[^>]*>([^<]*) <span class="ws-num">(\d+)/g)].map((m) => [m[1], m[2], +m[3]]);
  assert.deepEqual(seen(first).map((x) => x[1]), ["Past due", "Not paid yet", "In the last 7 days", "Total over $600"]);
  for (const on of ["customer", "item", "order", "order_line", "payment", "supplier_bill", "price"]) for (const [key, , n] of seen(businessScreen(at(), businessParams(`shape=1&on=${on}`)))) assert.equal(count(at(), on, key), n, `${on} ${key}`);
  // one chosen has a name already, so it can be kept as it stands
  assert.match(businessScreen(at(), businessParams("shape=1&on=order&ex=past-due")), /name="name" value="Orders: past due"/);
  assert.doesNotMatch(businessScreen(at(), businessParams("shape=1&on=order&ex=nope")), /name="name" value="Orders/);
  // a kind only this business keeps: read off what is on it
  const own = checkKind({ name: "Machine", means: "Each machine.", properties: { machine: { type: "text", means: "its name" }, state: { type: "text", means: "how it is", choices: ["running", "down"] }, service_due: { type: "date", means: "its next service" }, hours: { type: "number", unit: "hours", means: "hours run" } } }).kind;
  const machine = ["running", "running", "down", "running", "running"].map((state, i) => ({ machine: `Press ${i}`, state, service_due: `2026-12-${10 + i * 8}`, hours: 100 * (i + 1) }));
  const have = at([], { kinds: { machine: own.spec }, entered: { machine } }), html = businessScreen(have, businessParams("shape=1&on=machine"));
  assert.match(html, /State: down <span class="ws-num">1</);
  for (const [key, , n] of seen(html)) assert.equal(count(have, "machine", key), n, key);
  assert.ok(seen(html).length >= 3, JSON.stringify(seen(html)));
});

test("nothing typed into the form runs as a page", () => {
  const bad = '"><img src=x onerror=alert(1)>', r = shapeAnswer(at(), { do: "look", form: { ...NEW, name: bad, asked: bad, where: [{ p: "account", op: "=", v: bad }], charts: [{ kind: "figure", agg: "count", label: bad }] } });
  assert.doesNotMatch(r.form + r.preview, /<img/);
  assert.equal(slugOf("2nd try, %"), "n_2nd_try_pct");
  // nor does a hand-made ask name anything the map doesn't have
  for (const form of [null, 7, { of: "__proto__" }, { of: "order", show: "x", where: [null, 4], calcs: [{ was: "constructor", name: "constructor", how: "math", a: "p:__proto__" }] }]) assert.equal(typeof shapeAnswer(at(), { do: "keep", form }).say, "string");
});

const A = "c0000000-0000-4000-8000-00000000000a";
test("the whole way through the owner's page: looked at, kept, changed, and never over somebody else's save", async () => {
  const store = memoryStore({ clients: { [A]: { setup: {}, invoices: { name: "invented.csv", rows: ROWS, at: "2026-12-01T09:00:00Z" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow", contact_name: "Ada" }], client_users: [{ user_id: "ua", client_id: A }], business_people: [] },
    { users: [{ id: "ua", email: "ada@marlow.example" }], sessions: { "tok-ua": { id: "ua", email: "ada@marlow.example" } } });
  let clock = 0;
  const post = async (body) => {
    const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-ua", "content-type": "application/json" }, body: JSON.stringify(body) }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => new Date(Date.parse("2026-12-01T10:00:00Z") + 1000 * clock++) });
    return { status: r.status, data: await r.json() };
  };
  const look = await post({ shape: { do: "look", form: NEW } });
  assert.deepEqual([look.status, (await store.inputs(A)).own?.length ?? 0], [200, 0], "looking keeps nothing");
  const done = await post({ shape: { do: "keep", form: NEW } });
  assert.deepEqual([done.status, done.data.name], [200, "Big open orders"], done.data.say);
  assert.match(done.data.html, /shape=Big\+open\+orders/);
  const open = shapeOf(await store.inputs(A), "Big open orders");
  const change = { shape: { do: "keep", ...open, form: { ...open.form, name: "Open orders" } } };
  assert.equal((await post(change)).status, 200);
  const late = await post(change);
  assert.deepEqual([late.status, late.data.say], [422, "That one isn't in Build any more."]);
  const now = shapeOf(await store.inputs(A), "Open orders");
  assert.match((await post({ shape: { do: "keep", ...now, seal: "x", form: { ...now.form, every: "2" } } })).data.say, /was changed since you opened this/);
  const copy = await post({ shape: { do: "copy", ...now, form: { ...now.form, name: "A copy" } } });
  assert.equal(copy.status, 200, copy.data.say);
  assert.deepEqual((await store.inputs(A)).own.map((o) => o.name), ["Open orders", "A copy"]);
  assert.equal((await store.recent(A)).filter((l) => l.what === "own_shaped").length, 3);
});

test("the owner and a manager may build; nobody else, and nobody before signing in", () => {
  const url = "https://www.hubricon.com/api/owner", ask = { shape: { do: "look", form: NEW } };
  assert.ok(mayAsk(seatOf({ role: "owner" }), "POST", url, ask) && mayAsk(seatOf({ role: "manager", sees_costs: true, sees_prices: true }), "POST", url, ask));
  for (const role of ["sales", "office", "warehouse"]) assert.ok(!mayAsk(seatOf({ role }), "POST", url, ask), role);
  assert.ok(!mayInSitting("POST", url, ask));
  assert.match(businessScreen(at(), businessParams("shape=1"), { seat: seatOf({ role: "sales" }) }), /Your role doesn(&#39;|')t include/);
});

test("a kept board or calendar opens in the builder and keeps its board when its name is changed", () => {
  const spec = { name: "Jobs", of: "order", where: [], blocks: [{ id: "cal", block: "calendar", date: "date", span: "month", show: ["total_usd"] }] };
  const kept = { name: "Jobs", asked: "Show my orders on a calendar.", every: "day", tool: spec }, inputs = at([kept]);
  const open = shapeOf(inputs, "Jobs");
  assert.ok(open?.form, "it opens");
  const { list } = ok(shapeAnswer(inputs, { do: "keep", ...open, form: { ...open.form, name: "The jobs" } }, AT));
  const now = list.find((o) => o.name === "The jobs");
  assert.ok(now.tool.blocks.some((b) => b.block === "calendar" && b.date === "date"), JSON.stringify(now.tool.blocks));
});
