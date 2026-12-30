// The top of Today (lib/owner_first.js, lib/owner_first_card.js, lib/customers_table.js). Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { firstView } from "./owner_first.js";
import { firstCard } from "./owner_first_card.js";
import { customersTable } from "./customers_table.js";
import { NEVER_SAY, ownerView, todayLine } from "./owner.js";
import { ownerPage } from "./owner_page.js";
import { hubrisState } from "./hubris_state.js";
import { joinAnswer } from "./owner_business.js";

const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
/** One customer, an order every ten days, paid in 20; the last order's quantity ten times the usual when slip is on. */
const rows = (slip) => Array.from({ length: 20 }, (_, i) => { const qty = slip && i === 19 ? 40 : 4;
  return { line: i + 2, no: `INV-${i}`, who: "Harlow <Machine>", when: day(i * 10), what: "Hex bolt", code: "HB-8", qty, unitCents: 2500, cents: qty * 2500, due: day(i * 10 + 30), ...(i < 18 ? { paid: day(i * 10 + 20) } : {}) }; });
const inputs = (slip, setup = {}) => ({ rows: rows(slip), bills: [], files: {}, setup });
const text = (html) => html.replace(/<[^>]+>/g, " ");

test("a line far from its usual is on Today with its answer beside it, and in the sentence with its dollars", () => {
  const i = inputs(true), f = firstView(ontologyOf(i), i.setup);
  assert.deepEqual([f.odd.length, f.total, f.checked], [1, 1, ""]);
  assert.equal(f.line, "1 entry in your files is worth a look, $900.");
  const html = firstCard(f, { files: ".csv" });
  assert.match(html, /Worth a look · 1/);
  assert.match(html, /Harlow &lt;Machine&gt;/);
  assert.match(html, /data-join="odd\|[^"]+" data-join-yes="1">This is right</);
  assert.equal(NEVER_SAY.exec(text(html)), null);
  assert.doesNotMatch(html, /[\u2013\u2014]/);
  // the answer is the one Your business takes, and it leaves both
  const said = joinAnswer(i, { key: f.odd[0].key, yes: true });
  const after = firstView(ontologyOf(i), said.setup);
  assert.deepEqual([after.odd, after.line], [[], ""]);
});

test("nothing wrong says what was checked, no map says nothing, and the headline stays the owner's own lists'", () => {
  const i = inputs(false), f = firstView(ontologyOf(i), i.setup);
  assert.deepEqual([f.total, f.line], [0, ""]);
  assert.match(f.checked, /^Nothing in the last 4 weeks of your files stands out/);
  assert.match(firstCard(f), /stands out/);
  assert.equal(firstView(null), null);
  assert.equal(firstCard(null), "");
  assert.equal(todayLine({ first: f }).line, "Nothing needs you right now.");
});

test("what is wrong leads the sentence, then a list due today; what only waits has its card", () => {
  const first = { line: "1 entry in your files is worth a look, $900.", total: 1 };
  assert.equal(todayLine({ first, own: { due: [{ name: "Gone quiet", total: 2 }] } }).line, "1 entry in your files is worth a look, $900. Your list Gone quiet has 2 today.");
  assert.deepEqual(todayLine({ first, needs: { total: 4 } }), { state: "live", action: null, line: first.line });
  assert.equal(hubrisState({ state: "live", first }).words, "One thing in your files needs a look.");
});

test("the customers: each state a button with what they bought, all of them reachable, and why one has gone quiet", () => {
  const a = (name, state, yearCents, last, gap) => ({ name, state, yearCents, last, gap });
  const many = Array.from({ length: 14 }, (_, i) => a(`On time ${i}`, "healthy", 900000 - i, "2026-06-20", 10));
  const html = customersTable({ asOf: "2026-06-30", accounts: [...many, a("Late one", "slipping", 100000, "2026-05-31", 10), a("Late too", "slipping", 50000, "2026-05-30", 10), a("Two orders", "healthy", 0, "2026-06-29", null), a("Gone", "lost", 20000, "2026-01-01", 10)] });
  assert.match(html, /data-customers-show="slipping"[^>]*><b>2<\/b> gone quiet/);
  assert.match(html, /These 2 bought \$1,500 from you in the last 12 months/);
  assert.match(html, /This customer bought \$200 from you/);
  assert.match(html, /30 days since the last, usually every 10/);
  assert.match(html, /Two orders<\/a><\/th><td><span class="ws-state">Too few orders to say<\/span><\/td><td>Jun 29, 2026<\/td><td><\/td>/, "no usual is made up for one with too few orders");
  assert.equal((html.match(/<tr data-state/g) ?? []).length, 18, "every customer is in the page");
  assert.equal((html.match(/data-past/g) ?? []).length, 6);
  assert.match(html, /See all 18 customers/);
  assert.equal(customersTable({ accounts: [] }), "");
});

test("a sentence stands over Today only when a file is late or could not be read; any other morning opens on the rows", () => {
  const i = inputs(true), v = ownerView({ inputs: i, owner: { name: "Dale" }, now: new Date(`${day(195)}T15:00:00Z`) });
  assert.ok(v.first?.total);
  const top = (state, line) => /<p class="td-line1" data-live>([^<]*)<\/p>/.exec(ownerPage({ ...v, state, line }, { room: "home" }))?.[1] ?? null;
  assert.equal(top("live", v.line), null);
  for (const state of ["broken", "stale"]) assert.equal(top(state, "I couldn't read the invoice export."), "I couldn&#39;t read the invoice export.", state);
});
