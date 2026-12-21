// A built list, opened (lib/owner_tool.js): the whole working screen, whether it is kept or only ready. On Henderson
// Supply's invented files.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { ownResult, readOwn } from "./own.js";
import { proposeForGaps } from "./own_propose.js";
import { builtScreen, toolParams } from "./owner_tool.js";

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
  assert.match(builtScreen(inputs(), params("tool=<script>x</script>"), { href }), /isn't in Built any more/);
  assert.doesNotMatch(builtScreen(inputs(), params("tool=<script>x</script>"), { href }), /<script>/);
  assert.doesNotMatch(builtScreen(inputs([{ ...QUIET, name: "<b>q</b>" }]), params("tool=<b>q</b>"), { href }), /<b>q/);
});
