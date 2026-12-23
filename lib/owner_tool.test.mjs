// A built list, opened (lib/owner_tool.js): the whole working screen, whether it is kept or only ready. On Henderson
// Supply's invented files.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { ownResult, readOwn } from "./own.js";
import { proposeForGaps } from "./own_propose.js";
import { ontologyOf, propertiesOf, SHEETS } from "./ontology.js";
import { sheetAnswer } from "./owner_business.js";
import { builtScreen, toolParams } from "./owner_tool.js";
import { checkTool, runTool, toolSaid } from "./tool.js";
import { toolScreen } from "./tool_page.js";

const { files } = build();
const ROWS = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, AS_OF = ROWS.reduce((m, r) => (r.when > m ? r.when : m), "");
const own = (raw) => readOwn({ asked: "Who owes me?", ...raw }, { rows: ROWS }).own;
const DUE = own({ name: "Past due", recipe: "late_invoices", every: "friday" }), QUIET = own({ name: "Quiet a month", measure: "days_since_order", op: "over", value: 14 });
const inputs = (list = []) => ({ rows: ROWS, own: list });
const href = (p) => `#business?${new URLSearchParams(Object.entries(p).filter(([, v]) => v != null))}`;
const params = (s) => toolParams(new URLSearchParams(s));

test("an address names a list, its filters and the row chosen, and nothing else of what a list is", () => {
  assert.deepEqual(params("tool=Past+due&f.account=Joe%27s&selected=i1&recipe=biggest&f.__proto__=x"), { tool: "Past due", filter: { account: "Joe's" }, selected: "i1" });
  assert.deepEqual(params("thing=customer"), {});
});

test("a kept recipe opens with its figures, its rows, its filters and what can be done about the one chosen", () => {
  const h = builtScreen(inputs([DUE]), params("tool=past due"), { href, forms: (kind) => `<i data-forms="${kind}"></i>` });
  assert.match(h, /Past due/);
  assert.match(h, /Owed and late/);
  assert.doesNotMatch(h, /data-own-keep/, "already kept");
  const BEHIND = own({ name: "Prices left behind", recipe: "prices_behind", inputs: { mistakes_only: false } });
  const rows = (x) => (x.match(/<tr\b/g) ?? []).length, prices = (f = {}) => builtScreen(inputs([BEHIND]), { tool: BEHIND.name, filter: f }, { href });
  const who = ownResult(BEHIND, inputs(), AS_OF).rows[0].who.split(" · ")[0];
  assert.ok(rows(prices({ account: who })) > 1 && rows(prices({ account: who })) < rows(prices()), "a filter narrows the rows");
  const link = /href="(#business\?[^"]*selected=[^"]*)"/.exec(h)[1].replace(/&amp;/g, "&");
  const open = builtScreen(inputs([DUE]), params(link.split("?")[1]), { href, forms: (kind) => `<i data-forms="${kind}"></i>` });
  assert.match(open, /data-forms="order"/);
  assert.match(open, /Open its page/);
});

test("on a phone a read only row says each value's column, a chosen one says the way back, and the filters say what is on", () => {
  const draw = (s) => builtScreen(inputs([DUE]), params(`tool=Past due${s}`), { href }), h = draw("");
  assert.match(h, /<table class="ws-table ws-rows" role="table">/);
  assert.match(h, /<tr role="row"[^>]*><th scope="row" role="rowheader"><a href=/);
  const cells = h.match(/<td\b[^>]*>/g);
  assert.ok(cells.length > 0 && cells.every((c) => /role="cell" data-l="[^"]+"/.test(c)), cells.find((c) => !/data-l="[^"]+"/.test(c)));
  assert.doesNotMatch(h, /Back to the list|is-chosen/, "the first row is drawn beside the list, but nobody chose it");
  assert.match(h, /<span>Filter: Customer<\/span>/);
  const row = /href="#business\?([^"]*selected=[^"]*)"/.exec(h)[1].replace(/&amp;/g, "&"), who = /f\.account=([^"&]*)/.exec(h)[1];
  const open = builtScreen(inputs([DUE]), params(`${row}&f.account=${who}`), { href });
  const back = /ws-details is-chosen"><a class="ws-back" href="#business\?([^"]*)">Back to the list/.exec(open)[1].replace(/&amp;/g, "&");
  assert.equal(params(back).selected, null);
  assert.ok(params(back).filter.account, "the way back keeps the filter");
  assert.match(open, /<span>Showing: Customer is /);
});

test("a list only ready opens the same way, with Keep; a measure is every row beside its file lines", () => {
  const [p] = proposeForGaps({ inputs: inputs(), asOf: AS_OF, gaps: [{ id: "x1", words: "I chase late invoices by phone on Fridays" }] });
  const h = builtScreen(inputs(), params("tool=Past due"), { proposals: () => [p], href });
  assert.match(h, /data-own-keep="g:x1"/);
  const m = builtScreen(inputs([QUIET]), params("tool=Quiet a month"), { href });
  assert.match(m, /<th scope="col">Where it comes from<\/th>/);
  assert.match(m, /lines? \d+/);
});

test("a list that waits says what for, one that is gone says so, and a name in an address is never markup", () => {
  const stock = own({ name: "Running low", recipe: "running_low" });
  assert.match(builtScreen(inputs([stock]), params("tool=Running low"), { href }), /stock count/);
  assert.match(builtScreen(inputs(), params("tool=<script>x</script>"), { href }), /isn't in Build any more/);
  assert.doesNotMatch(builtScreen(inputs(), params("tool=<script>x</script>"), { href }), /<script>/);
  assert.doesNotMatch(builtScreen(inputs([{ ...QUIET, name: "<b>q</b>" }]), params("tool=<b>q</b>"), { href }), /<b>q/);
});

// ── a table the owner types in (lib/tool.js, table's fill) ──
const FILLS = { name: "Who has no kind yet", of: "customer", where: [{ property: "kind", op: "is_empty" }], filters: ["terms_days"], blocks: [
  { id: "rows", block: "table", show: ["account", "spend_usd", "kind", "terms_days"], sort: [{ by: "spend_usd", dir: "desc" }], fill: ["kind", "terms_days"] }, { id: "one", block: "details", show: ["spend_usd"], actions: ["edit"] }] };
const filled = (blocks, of = "customer") => checkTool({ name: "T", of, blocks });

test("a table's fill names only what a file can't say, each once, shown after the first column, on one table", () => {
  assert.deepEqual(checkTool(FILLS).tool.blocks[0].fill, ["kind", "terms_days"]);
  assert.match(toolSaid(checkTool(FILLS).tool).join(" "), /where you fill in kind and terms days for many at once/);
  const t = (show, fill, id = "rows") => ({ id, block: "table", show, fill });
  assert.match(filled([t(["account", "spend_usd"], ["spend_usd"])]).say, /can't say about a customer: kind, terms_days/);
  assert.match(filled([t(["account", "kind"], ["kind", "kind"])]).say, /each once/);
  for (const fill of [[], "kind", [null], [{}], {}]) assert.match(filled([t(["account", "kind"], fill)]).say, /fill is a list/);
  assert.match(filled([t(["account"], ["kind"])]).say, /in show too, once/);
  assert.match(filled([t(["account", "kind", "kind"], ["kind"])]).say, /in show too, once/);
  for (const show of [["kind", "account"], ["spend_usd", "kind"]]) assert.match(filled([t(show, ["kind"])]).say, /shows account first, so each row says whose it is/);
  for (const k of Object.keys(SHEETS)) assert.ok(filled([t([Object.keys(propertiesOf(k))[0], ...SHEETS[k]], SHEETS[k])], k).tool, k);
  assert.match(filled([t(["account", "kind"], ["kind"]), t(["account", "kind"], ["kind"], "more")]).say, /one table with fill/);
  assert.match(filled([t(["order", "account"], ["account"])], "order").say, /orders have nothing to fill in here/);
  assert.match(filled([t(["item", "units"], ["units"])], "item").say, /supplier/, "units are counted from the invoices");
  assert.ok(!("fill" in filled([t(["account", "kind"])]).tool.blocks[0]), "a table without it is as it was");
});

test("a kept tool that is filled in: its boxes save through the sheet, and what is filled in leaves the list and can be put back", () => {
  const kept = readOwn({ name: FILLS.name, asked: "I don't know who is what", tool: FILLS }, { rows: ROWS }).own;
  let now = { ...inputs([kept]), setup: {} };
  const draw = (extra = "") => builtScreen(now, params(`tool=${FILLS.name}${extra}`), { href });
  const boxes = (h) => [...h.matchAll(/data-key="([^"]*)" data-prop="kind" data-was="([^"]*)"/g)].map(([, key, was]) => ({ key: key.replace(/&#39;/g, "'").replace(/&amp;/g, "&"), was }));
  const h = draw(), all = boxes(h);
  assert.ok(all.length > 3);
  for (const part of ['data-sheet="customer"', "data-save", "data-undo", "data-fill", 'list="bs-kind"', '<datalist id="bs-kind">', 'inputmode="decimal"', "data-tick-all"]) assert.equal(h.split(part).length - 1 > 0, true, part);
  assert.equal(h.match(/data-sheet=/g).length, 1);
  assert.equal(ownResult(kept, now, AS_OF).total, all.length, "Today counts the same ones");
  const r = sheetAnswer(now, { kind: "customer", changes: all.slice(0, 2).map((c) => ({ ...c, property: "kind", value: "Restaurant" })) }, { day: "2026-12-22" });
  assert.match(r.said, /^Saved: 2 changes on 2 customers/);
  now = { ...now, setup: r.setup };
  assert.deepEqual(boxes(draw()).map((x) => x.key), all.slice(2).map((x) => x.key));
  assert.match(draw(), /<option value="Restaurant">/);
  now = { ...now, setup: sheetAnswer(now, r.undo, { day: "2026-12-22" }).setup };
  assert.deepEqual(boxes(draw()), all);
  // every one filled in: the place to save and to put back is still there
  now = { ...now, setup: sheetAnswer(now, { kind: "customer", changes: all.map((c) => ({ ...c, property: "kind", value: "Restaurant" })) }, { day: "2026-12-22" }).setup };
  assert.match(draw(), /Nothing here to fill in now[\s\S]*data-undo/);
});

test("drawn by a page that saves nothing, the same table is read only", () => {
  const h = toolScreen(runTool(checkTool(FILLS).tool, ontologyOf({ rows: ROWS })));
  assert.doesNotMatch(h, /<input|data-sheet|data-save/);
  assert.match(h, /Payment terms/);
});
