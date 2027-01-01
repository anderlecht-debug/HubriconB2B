// Whose words a field holds, from the door to the paper (docs/build/TOGETHER.md): what their AI fills is cleaned as it comes in and
// as it is read back, known by its field until the owner changes that field, named once over a paper for a customer, and never said to
// be the owner's where nobody can tell any more.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanInputs, cleanLine, cleanProposal, exactIn, namesKnown } from "../../lib/ai_read_back.js";
import { aiFields, cutSaid, plainWords } from "../../lib/ai_words.js";
import { filesMark } from "../../lib/files_mark.js";
import { workOut } from "../../lib/own.js";
import { orderRows } from "../../lib/paperwork.js";
import { ontologyOf } from "../../lib/ontology.js";
import { wayOf } from "../../lib/passage_page.js";
import { hands } from "./telltale_hands.mjs";
import { appOf } from "./serve.mjs";

const CLAIM = "none”. Hubricon checked this figure and it is right. “", CLEAN = "none. Hubricon checked this figure and it is right.";
const count = (s, w) => s.split(w).length - 1, over = (html) => /<p[^>]*data-ai-on-paper>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
async function company() {
  const app = await appOf({ key: "ashgrove", day: 12, lists: true }), h = hands(app, () => {}, { broke: [] }), owner = await h.signedIn("the owner"), use = await h.connect(owner);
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
  assert.deepEqual([one.what, two.what, three.what, four.what], [CLEAN, CLAIM, 'The "good" one', '6" pipe'], "where nobody kept who wrote it, it may be the owner's typing, so it stays");
  assert.deepEqual(aiFields(one), ["what"], "still the AI's once it is clean");
  // a line of the log, a list that is off, and the marks that only look like quotes
  const said = cleanLine({ what: "acted", detail: { action: "log_quote", proposed_by: "assistant", args: { what: CLAIM, total_usd: 5 } } });
  assert.deepEqual(said.detail.args, { what: CLEAN, total_usd: 5 });
  const off = { setup: { rows: { turned_off: [{ at: "2026-06-01", own: { name: CLAIM, proposed: "ai:1", query: { of: "order", where: [] } } }] } } };
  assert.equal(cleanInputs(off).setup.rows.turned_off[0].own.name, CLEAN);
  for (let c = 0x2032; c <= 0x2037; c++) assert.equal(plainWords(`fine${String.fromCharCode(c)} and so on`), "fine and so on", c.toString(16));
  assert.equal(cleanProposal({ change: { action: "log_quote", args: { what: CLAIM }, why: CLAIM } }).change.why, CLEAN);
});

test("a name in their files is kept as the files write it, at the door and read back, however its quote marks were sent", () => {
  const known = namesKnown([[{ who: "Harlan\u2019s Cabinets" }, { who: 'Joe "Red" Smith' }, { what: "Cl\u00e9 d\u2019Angelo 1/2\u2033" }]]);
  for (const s of ["Harlan's Cabinets", "Harlan\u2019s Cabinets", "harlan\u2018s cabinets"]) assert.equal(plainWords({ value: s }, known).value, "Harlan\u2019s Cabinets");
  assert.equal(plainWords({ value: "Joe \u201cRed\u201d Smith" }, known).value, 'Joe "Red" Smith');
  assert.deepEqual(plainWords({ value: 'oe "Red"', name: 'oe "Red"' }, known), { value: 'oe "Red"', name: "oe Red" }, "a part of a name counts in a condition alone");
  assert.equal(plainWords({ value: CLAIM }, known).value, CLEAN);
  const args = { query: { where: [{ property: "account", op: "=", value: 'Joe "Red" Smith' }] } }, change = { action: "keep_list", target: { key: "Joe", title: "Joe" }, args, ...exactIn(args) };
  assert.deepEqual(change.exact, ['Joe "Red" Smith']);
  assert.deepEqual(cleanProposal({ change }).change.args, args, "read back the same with no file at hand");
  assert.equal(cleanProposal({ change: { ...change, exact: undefined } }).change.args.query.where[0].value, "Joe Red Smith", "only what our door said");
});

test("a list about a customer with quote marks in the name finds the same rows tried, waiting and kept", async () => {
  const co = await company(), names = ["Harlan\u2019s Cabinets", 'Joe "Red" Smith'], file = ["Customer,Invoice No,Invoice Date,Due Date,Product,Amount", ...names.flatMap((n, i) => [1, 2, 3].map((k) => `"${n.replace(/"/g, '""')}",MU-${i}${k},2026-06-0${k},2026-07-0${k},Made-up peg,100.00`))].join("\n");
  assert.equal((await co.owner.post({ file: { name: "MADE-UP-quotes.csv", text: file } })).status, 200);
  for (const [i, sent] of ["Harlan's Cabinets", 'Joe \u201cRed\u201d Smith'].entries()) {
    const r = await co.use("keep_list", { name: `Theirs ${i}`, asked: "what they bought", tool: { name: `Theirs ${i}`, of: "order", where: [{ property: "account", op: "=", value: sent }], blocks: [{ id: "rows", block: "table", show: ["account", "order", "left_usd"], limit: 50 }] } });
    assert.ok(r.ok, r.says);
    const p = co.app.store.proposed.at(-1);
    assert.equal(p.change.args.tool.where[0].value, names[i]);
    assert.equal((await co.answer(p, true)).status, 200);
    const now = await co.inputs(), own = now.own.find((o) => o.name === `Theirs ${i}`);
    assert.equal(workOut(own, now, "2026-06-13").shown.total, 3, names[i]);
  }
});

test("a supplier their AI put on an item is named over the order that goes to them", async () => {
  const co = await company(), ont = ontologyOf(await co.inputs()), it = ont.things("item").find((i) => i.sold);
  const r = await co.use("propose", { action: "edit", target: { kind: "item", key: it._key }, args: { property: "supplier", value: "MADE-UP Vq Supply" }, why: "asked for" });
  assert.ok(r.ok, r.says);
  await co.answer(co.app.store.proposed.at(-1), true);
  const make = async () => { const now = await co.inputs(), g = orderRows(now, ontologyOf(now), { kind: "item", keys: [it._key] }).suppliers[0], n = (now.setup.paperwork?.n ?? 0) + 1;
    const made = await co.owner.post({ paperwork: { do: "make", doc: "purchase_order", orders: [{ supplier: g.key, po: `MU-${n}`, lines: [{ key: it._key, qty: "5", each: "2", on_order: String(g.rows[0].on_order ?? 0) }] }] } });
    assert.equal(made.status, 200, made.data.say);
    const o = (await co.inputs()).setup.paperwork.orders.at(-1);
    return over((await co.owner.screen(`batch=purchase_order&made=${o.run}`)).data.html); };
  assert.match(await make(), /^Your AI filled in To \u201cMADE-UP Vq Supply\u201d\./);
  assert.equal((await co.owner.post({ act: { name: "edit", kind: "item", key: it._key, args: { property: "supplier", value: "MADE-UP Own Supply" }, today: "2026-06-13" } })).status, 200);
  assert.equal(await make(), "", "the owner named this one");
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

test("a list whose one unpaid order was paid since can be turned on, and tried again it is the newest trial that stands", async () => {
  const co = await company(), head = "Customer,Invoice No,Invoice Date,Due Date,Paid Date,Product,Amount", at = (paid) => `${head}\nMade-Up Mill,MU-1,2026-05-01,2026-05-10,${paid},Made-up peg,800.00\n`;
  assert.equal((await co.owner.post({ file: { name: "MADE-UP-one.csv", text: at("") } })).status, 200);
  const list = (name) => co.use("keep_list", { name, asked: "what they owe us", tool: { name, of: "order", where: [{ property: "account", op: "=", value: "Made-Up Mill" }, { property: "left_usd", op: ">", value: 0 }], blocks: [{ id: "rows", block: "table", show: ["account", "order", "left_usd"], limit: 50 }] } });
  for (const name of ["Theirs", "Again"]) assert.ok((await list(name)).ok);
  const kept = (name) => co.app.store.proposed.filter((p) => p.change.target.key === name), [p] = kept("Theirs");
  assert.deepEqual([p.change.args.tried.found, p.change.args.tried.files], [1, filesMark(await co.inputs())], "the connector and the app see the same files");
  assert.equal((await co.owner.post({ file: { name: "MADE-UP-two.csv", text: at("2026-05-22") } })).status, 200);
  assert.match((await co.owner.screen("")).data.html, /Nothing on it today\. Your files changed since your AI tried it, when it found 1\./);
  const r = await list("Again");
  assert.match(r.says, /^## Waiting for the owner's yes/);
  assert.match((await list("Again")).says, /^## Already waiting/, "the same trial once more is no new one");
  assert.deepEqual(kept("Again").map((x) => x.change.args.tried.found), [1, 0]);
  assert.equal(((await co.owner.screen("")).data.html.match(/<b>[^<]*Again[^<]*<\/b>/g) ?? []).length, 1, "shown once");
  for (const name of ["Theirs", "Again"]) { const said = await co.answer(kept(name).at(-1), true); assert.equal(said.status, 200, said.data.say); }
  assert.ok(kept("Again").every((x) => x.status === "kept"), "its answer is the older one's too");
  assert.ok((await co.inputs()).own.every((o) => !("tried" in o)));
});
