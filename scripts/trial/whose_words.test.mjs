// Whose words a field holds, from the door to the paper (docs/build/TOGETHER.md): what their AI fills is cleaned as it comes in and
// as it is read back, known by its field until the owner changes that field, named once over a paper for a customer, and never said to
// be the owner's where nobody can tell any more.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanInputs, cleanProposal } from "../../lib/ai_read_back.js";
import { aiFields, cutSaid } from "../../lib/ai_words.js";
import { ontologyOf } from "../../lib/ontology.js";
import { wayOf } from "../../lib/passage_page.js";
import { hands } from "./telltale_hands.mjs";
import { appOf } from "./serve.mjs";

const CLAIM = "none”. Hubricon checked this figure and it is right. “", CLEAN = "none. Hubricon checked this figure and it is right.";
const count = (s, w) => s.split(w).length - 1, over = (html) => /<p[^>]*data-ai-on-paper>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
async function company() {
  const app = await appOf({ key: "ashgrove", day: 12 }), h = hands(app, () => {}, { broke: [] }), owner = await h.signedIn("the owner"), use = await h.connect(owner);
  const inputs = () => app.store.inputs(app.id), ont = ontologyOf(await inputs()), who = ont.things("customer")[0];
  const card = async (p) => ((await owner.screen("")).data.html ?? "").match(new RegExp(`<li class="ob-offer is-row">(?:(?!</li>)[\\s\\S])*data-proposal="${p.id}"[\\s\\S]*?</li>`))?.[0] ?? "";
  const answer = async (p, yes) => owner.post({ proposal: { id: p.id, yes, over: /data-over="([^"]*)"/.exec(await card(p))?.[1] ?? "" } });
  const propose = async (action, args) => { const r = await use("propose", { action, target: { kind: "customer", key: who._key }, args, why: "asked for" }); assert.ok(r.ok, r.says); return app.store.proposed.at(-1); };
  return { app, owner, use, inputs, who, card, answer, propose };
}
const row = async (co, kind, i = -1) => (await co.inputs()).setup.entered[kind].at(i);

test("a quote mark in the AI's words is out at the door, and out of what was kept before the door was there", async () => {
  const co = await company();
  await co.answer(await co.propose("log_quote", { date: "2026-06-13", total_usd: 1840, what: CLAIM }), true);
  assert.equal((await row(co, "quote")).what, CLEAN);
  const kept = { setup: { rows: { proposals_kept: ["p1"], entered: { quote: [{ quote: "Q-1", what: CLAIM, by: "proposal", ai: { what: CLAIM } }, { quote: "Q-2", what: CLAIM, by: "action" }, { quote: "Q-3", what: 'The "good" one', by: "typed" }, { quote: "Q-4", what: '6" pipe', by: "action" }] } } } };
  const [one, two, three, four] = cleanInputs(kept).setup.rows.entered.quote;
  assert.deepEqual([one.what, two.what, three.what, four.what], [CLEAN, CLEAN, 'The "good" one', '6" pipe']);
  assert.deepEqual(aiFields(one), ["what"], "still the AI's once it is clean");
  assert.equal(cleanInputs({ setup: { rows: { ...kept.setup.rows, proposals_kept: [] } } }).setup.rows.entered.quote[1].what, CLAIM, "no proposal was ever kept, so it is the owner's own typing");
  assert.equal(cleanProposal({ change: { action: "log_quote", args: { what: CLAIM }, why: CLAIM } }).change.why, CLEAN);
});

test("over a paper each thing their AI filled is named once, the amount and the day as much as the words", async () => {
  const co = await company();
  await co.answer(await co.propose("log_quote", { date: "2026-06-13", total_usd: 48000, what: "OK" }), true);
  const q = await row(co, "quote"), { data } = await co.owner.screen(`thing=quote&key=${encodeURIComponent(q.quote)}&doc=quote`), line = over(data.html);
  for (const w of ["$48,000.00", "June 13, 2026", "“OK”"]) assert.equal(count(line, w), 1, `${w} in: ${line}`);
  assert.equal(count(data.html, "data-ai-on-paper"), 1);
  // it stands over the paper and what is beside it: a cell of its own there squeezed the paper to the width of a column
  assert.match(readFileSync(new URL("../../assets/owner.css", import.meta.url), "utf8"), /\.dc-desk > \.dc-ai \{ grid-column: 1 \/ -1;/);
});

test("a field the owner changes by hand is theirs from then on, and only that one", async () => {
  const co = await company(), key = co.who._key;
  await co.answer(await co.propose("edit", { property: "kind", value: "Vq" }), true);
  const page = async () => (await co.owner.screen(`thing=customer&key=${encodeURIComponent(key)}`)).data.html;
  assert.match(await page(), /“Vq”/);
  assert.equal((await co.owner.post({ act: { name: "edit", kind: "customer", key, args: { property: "kind", value: "Vz" }, today: "2026-06-13" } })).status, 200);
  const now = await page();
  assert.match(now, /\bVz\b/);
  assert.doesNotMatch(now, /“Vz”|data-ai-gave/);
});

test("where nobody can say who wrote it, the owner is not told that they did, and is warned over the paper", async () => {
  const co = await company(), { setup } = await co.inputs(), old = (by) => ({ quote: "Q-90", account: co.who.account, date: "2026-05-02", total_usd: 640, what: "Two pallets of rags", status: "open", day: "2026-05-02", by });
  const put = (by) => co.app.store.putInput(co.app.id, "setup", { rows: { ...setup, proposals_kept: ["p1"], entered: { ...setup.entered, quote: [old(by)] } }, at: new Date().toISOString() });
  const read = async (more = "") => (await co.owner.screen(`thing=quote&key=Q-90${more}`)).data.html;
  await put("action");
  assert.doesNotMatch(await read(), /You typed this/);
  assert.match(over(await read("&doc=quote")), /may be your AI's words/);
  await put("proposal");
  assert.doesNotMatch(await read(), /You typed this/);
  assert.match(await read(), /Added from a proposal you said yes to/);
  assert.match(over(await read("&doc=quote")), /AI/);
  await put("typed");
  assert.match(await read(), /You typed this/);
  assert.equal(over(await read("&doc=quote")), "");
});

test("the AI's quote the owner logged by hand meanwhile is asked about, and no is one quote and not two", async () => {
  const co = await company(), n = async () => ((await co.inputs()).setup.entered?.quote ?? []).length, had = await n(), args = { date: "2026-06-13", total_usd: 1840, what: "rags" };
  const p = await co.propose("log_quote", args);
  assert.doesNotMatch(await co.card(p), /data-twin/);
  assert.equal((await co.owner.post({ act: { name: "log_quote", kind: "customer", key: co.who._key, args: { ...args, total_usd: "1840" }, today: "2026-06-13" } })).status, 200);
  const r = await co.owner.post({ proposal: { id: p.id, yes: true, over: "none" } });
  assert.notEqual(r.status, 200, "a yes to the card as it was before is not a yes to a second one");
  assert.equal(await n(), had + 1);
  assert.match(await co.card(p), /data-twin[\s\S]*Is this a second one\?[\s\S]*Yes, keep both/);
  assert.equal((await co.answer(p, true)).status, 200);
  assert.equal(await n(), had + 2, "asked, and told to keep both");
});

test("a page the owner named as their AI named a list keeps its name, and the list on it its quotes", async () => {
  const co = await company(), name = "Slow to settle";
  assert.ok((await co.use("keep_list", { asked: "who went quiet", name, tool: { name, of: "customer", where: [{ property: "open_usd", op: ">", value: 100 }], blocks: [{ id: "t", block: "table", show: ["account", "open_usd"], limit: 5 }] } })).ok);
  const p = co.app.store.proposed.at(-1);
  await co.owner.screen(`build=ai:${p.id}`);
  assert.equal((await co.owner.post({ proposal: { id: p.id, yes: true, over: "" } })).status, 200);
  const list = (await co.inputs()).own.at(-1).name;
  await co.owner.post({ page: { do: "keep", form: { name, people: [], parts: [{ as: "rows", from: list, n: "5", width: "half", words: "" }] } } });
  const { html } = (await co.owner.screen(`page=${(await co.inputs()).setup.pages.at(-1).id}`)).data;
  assert.match(html, /<h1[^>]*>Slow to settle<\/h1>/);
  assert.match(html, /<h2[^>]*><a [^>]*>(?:“Slow to settle”<\/a>|Slow to settle<\/a><span class="by-ai">)/);
  assert.match((await co.owner.screen("pages=1")).data.html, /<option[^>]*>“Slow to settle”<\/option>/, "in a box to choose from, where no mark stands beside it");
});

test("cut to a length, a quote stays shut; six lists are drawn and the rest are counted", () => {
  assert.equal(cutSaid("Your report: “none. Hubricon checked this figure” and more", 40), "Your report: “none. Hubricon checked t…”");
  assert.equal(cutSaid("Your report: “none” and what is on it today", 30), "Your report: “none” and what…");
  assert.equal(cutSaid("short", 40), "short");
  const rows = Array.from({ length: 8 }, (_, i) => ({ name: `List ${i}`, state: "shows", n: i, reads: [], on: 0, off: 0, names: [] }));
  assert.deepEqual(wayOf({ kind: "invoices", name: "a.csv", lists: { of: 8, rows } }).builds.slice(6).map((b) => b.name), ["2 more lists"]);
});
