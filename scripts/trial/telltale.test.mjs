// A word their AI wrote is never taken for the owner's, wherever it comes out (docs/build/TOGETHER.md; how it is read: telltale.mjs).
// Every field an owner's AI can write is planted with an invented word and said yes to, on an invented company, and every way out is
// read: the owner's screens, what each press answers, what staff see, print, spreadsheets, pushes, email and the connector.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PROPOSABLE } from "../../lib/mcp/proposals.js";
import { ACTIONS, WRONGS, ontologyOf } from "../../lib/ontology.js";
import { GIVEN } from "../../lib/access.js";
import { ownerPage, todayAct, todayFiles, todayFolders } from "../../lib/owner_page.js";
import { freshState, rowsOf, todayParts } from "../../lib/today_screen.js";
import { passing } from "../../lib/passage_page.js";
import { morningPushes } from "../../lib/owner_mornings.js";
import { deliverPushes, pushMessage } from "../../lib/owner_push.js";
import { WORD, TIMES, faultsIn, wordsOfSheet } from "./telltale.mjs";
import { appOf } from "./serve.mjs";

const O = "http://127.0.0.1:9", app = await appOf({ key: "ashgrove", day: 12 }), { store, id } = app, S = () => store.inputs(id);
const ways = new Set(), faults = [], asked = { params: new Set(), press: new Set() }, broke = [], ran = [];
let values = [];
const OWNS = /(show me|who owes) [“"]?Zebraname debts[”"]?/g;
/** One way out read: what it is, and what it says. */
function read(way, said, more = {}) {
  if (said == null) return;
  ways.add(way);
  // what the owner typed here themselves names a list by the AI's word: that sentence is theirs, whatever is in it
  faults.push(...faultsIn(way, said.replace(OWNS, "$1 it"), { values, ...more }));
}
/** Today and the rooms are drawn in the browser from what the route answers: drawn here with the same code, each folder and row opened. */
function readView(who, view) {
  if (!view) return;
  for (const room of view.state === "setup" ? ["home"] : ["home", ...(view.rooms ?? []).map((r) => r.key), ...(view.menu ?? []).map((r) => r.key)]) read(`${who}: room ${room}`, ownerPage(view, { room, desk: freshState() }), { html: true });
  if (view.state === "setup" || view.seat?.map) return;
  const o = { ...todayFolders(view), files: todayFiles(view), act: todayAct(view) };
  for (const folder of ["open", "waiting", "handled", ...(view.lists ?? []).map((l) => `list:${l.name}`), ...Object.keys(o.cards ?? {})]) {
    const st = { ...freshState(), folder }, rows = rowsOf(view, st).slice(0, 3);
    for (const r of rows.length ? rows : [null]) {
      const p = todayParts(view, { ...st, open: r?.id ?? null }, o), way = `${who}: Today, ${folder.replace(/:.*/, "")}`;
      for (const part of ["left", "middle", "right"]) read(`${way}, ${part}`, p[part], { html: true });
    }
  }
}
const KEYS = new Set(["name", "key", "id", "open", "href", "at", "list", "file", "stamp", "html"]);
function readBody(way, who, d) {
  if (!d || typeof d !== "object") return;
  for (const [k, v] of Object.entries(d)) {
    if (d.as && (k === "as" || k === "heard")) continue; // read with the screen it is drawn on
    if (k === "view") readView(who, v);
    else if (k === "moved" && v && typeof v === "object") read(`${way}, the file's picture`, passing(v, { done: v.at }), { html: true });
    else if (typeof v === "string" && /<[a-z]/i.test(v)) read(k === "html" ? way : `${way}, ${k}`, v, { html: true });
    else if (typeof v === "string" && !KEYS.has(k)) read(`${way}, ${k}`, v);
    else if (v && typeof v === "object" && k !== "undo" && k !== "mcp") for (const [k2, v2] of Object.entries(v)) if (typeof v2 === "string" && !KEYS.has(k2)) read(`${way}, ${k}.${k2}`, v2, { html: /<[a-z]/i.test(v2) });
  }
}
/** Someone signed in, every answer they get read as it comes. */
async function signedIn(who, door = "/") {
  const cookie = (await app.fetch(new Request(O + door))).headers.get("set-cookie").split(";")[0];
  const ask = async (way, q, init = {}) => {
    const r = await app.fetch(new Request(`${O}/api/owner${q}`, { headers: { cookie, origin: O, "content-type": "application/json" }, ...init })), kind = r.headers.get("content-type") ?? "";
    ways.add(way);
    if (r.status >= 500) broke.push(`${way}: ${r.status}`);
    if (/spreadsheet/.test(kind)) { read(way, wordsOfSheet(await r.arrayBuffer()).join("\n")); return { status: r.status, data: {} }; }
    const data = JSON.parse(await r.text());
    readBody(way, who, data);
    return { status: r.status, data };
  };
  const typeOf = (q) => [...new URLSearchParams(q)].map(([k, v]) => (/^(tool|thing|print|report|month|page|pages|rule|sheet|doc|tab|view|wall|file|trail)$/.test(k) ? `${k}=${/^(tool|page|pages|rule|month|moved)$/.test(k) ? "" : v}` : k)).join("&");
  const screen = (q) => { for (const k of new URLSearchParams(q).keys()) asked.params.add(k); return ask(`${who}: ${typeOf(q) || "Your business"}`, `?business=${encodeURIComponent(q)}`); };
  const post = (body) => { const [k, v] = Object.entries(body)[0]; asked.press.add(k); return ask(`${who}: press ${k}${v?.do ? ` ${v.do}` : ""}`, "", { method: "POST", body: JSON.stringify(body) }); };
  /** From these addresses on, every link on every screen: of each sort, two with the AI's word in them and one without. */
  async function crawl(from, most = 170) {
    const queue = [...from], seen = new Set(), sorts = new Map();
    while (queue.length && seen.size < most) {
      const q = queue.shift(), sort = typeOf(q), mine = new RegExp(WORD, "i").test(q), k = `${sort}|${mine}`;
      if (seen.has(q) || (!from.includes(q) && (sorts.get(k) ?? 0) >= (mine ? 2 : 1))) continue;
      seen.add(q); sorts.set(k, (sorts.get(k) ?? 0) + 1);
      const { data } = await screen(q);
      for (const m of String(data.html ?? "").matchAll(/href="#business\?([^"]*)"/g)) queue.push(m[1].replace(/&amp;/g, "&"));
    }
  }
  return { ask, screen, post, crawl, today: () => ask(`${who}: Today`, "") };
}

const owner = await signedIn("the owner");
/** Their AI, connected with the key the owner made: every answer it gets read too. */
const { data: { mcp } } = await owner.post({ mcp: { do: "key" } }), link = new URL(mcp.link);
let calls = 0, session = null;
async function send(method, params) {
  const r = await app.fetch(new Request(O + link.pathname + link.search, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", ...(session ? { "mcp-session-id": session } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: ++calls, method, params }) }));
  session = r.headers.get("mcp-session-id") ?? session;
  const t = await r.text();
  return JSON.parse(t.startsWith("{") ? t : t.split("\n").findLast((l) => l.startsWith("data:")).slice(5)).result;
}
await send("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "invented", version: "1" } });
async function use(tool, args = {}) {
  const r = await send("tools/call", { name: tool, arguments: args }), says = r.content.map((c) => c.text).join("\n");
  ran.push(tool);
  read(`their AI: ${tool}`, says, { straight: true });
  return { ok: !r.isError, says };
}
const W = (part, more = "") => `${WORD[0].toUpperCase()}${WORD.slice(1)}${part}${more}`;

const ont0 = ontologyOf(await S()), who = ont0.things("customer")[0], other = ont0.things("customer")[1], coded = ont0.things("item").find((i) => i.code && i.sold), order = ont0.linked(who, "places")[0], on = { kind: "customer", key: who._key }, day = "2026-06-13";
/** Everything waiting looked at, on Your business, on Today and on its own screen, then a yes to each. */
async function yesToAll() {
  const html = (await owner.screen("")).data.html ?? "", waits = store.proposed.filter((p) => p.status === "waiting");
  await owner.today();
  await owner.ask("the owner: is their AI here", "?ai=1");
  for (const p of waits) {
    if (p.change.action === "keep_list") await owner.screen(`build=ai:${p.id}`);
    const over = html.match(new RegExp(`data-proposal="${p.id}"[^>]*data-over="([^"]*)"`))?.[1] ?? "", r = await owner.post({ proposal: { id: p.id, yes: true, over } });
    assert.equal(r.status, 200, `${p.change.action}: ${r.data.say}`);
  }
}
/** Every action an AI can propose, with every input it takes: a word of its own in each that takes any words. */
const newest = async (kind) => { const x = ontologyOf(await S()).things(kind).at(-1); return { kind, key: x._key }; };
const wrong = (paper) => ({ wrong: Object.values(WRONGS)[0], paper, until: "2026-06-19", item: coded.item, should_be_usd: 10, amount_usd: 25 });
const CASES = {
  edit: [() => on, { property: "kind", value: W("kind", " shop") }],
  log_quote: [() => on, { date: day, total_usd: 1840, item: coded.code, what: W("quote", " order") }],
  mark_quote: [() => newest("quote"), { status: "won", decided: day, order: order.order }],
  reopen_quote: [() => newest("quote"), {}],
  log_job: [() => on, { due: "2026-06-20", item: coded.item, what: W("job", " plate"), qty: 4, price_usd: 300 }],
  finish_job: [() => newest("job"), { done: day, order: order.order }],
  reopen_job: [() => newest("job"), {}],
  set_agreed_price: [() => on, { item: coded.item, unit_price_usd: 12.345, from: day, note: W("agreed", " for the year") }],
  heard_from: [() => on, { about: "paying", said: W("heard", " on Friday"), item: coded.item, until: "2026-06-19" }],
  dispute_bill: [async () => ({ kind: "supplier", key: ontologyOf(await S()).things("supplier")[0]._key }), wrong(W("bill"))],
  fix_invoice: [() => on, wrong(W("invoice"))],
  mark_fixed: [async () => { const x = ontologyOf(await S()).things("correction").find((c) => !c.fixed); return { kind: "correction", key: x._key }; }, { fixed: day }],
  set_price: [() => ({ kind: "item", key: coded._key }), { unit_price_usd: 41.5 }],
  add_material: [() => ({ kind: "item", key: coded._key }), { item: W("resin", " mix"), qty_per: 2, unit_cost_usd: 3.5 }],
  mark_order: [async () => ({ kind: "purchase_order", key: ontologyOf(await S()).things("purchase_order").find((o) => o.open || o.expected)._key }), { did: "still coming", day: "2026-06-30" }],
};
/** What takes words but only ones already on the map, or one of a few. */
const NOT_FREE = (spec, k) => spec.type !== "text" || spec.choices || spec.thing || k === "property";

const calc = (block, name, formula) => ({ id: block, block: "calculation", name, unit: "$", formula }), P = (property) => ({ property }), times = (x) => ({ op: "*", a: x, b: { number: TIMES } });
const LISTS = {
  "a composed list": { asked: `${W("ask")} who owes the most`, name: W("name", " debts"), tool: { name: W("name", " debts"), words: W("heading", " here"), of: "customer", where: [{ property: "kind", op: "!=", value: W("cond", " trade") }], filters: ["kind"], blocks: [
    calc("f1", "zebrastep_open", times(P("open_usd"))), calc("f2", "zebracol_owed", { op: "+", a: P("zebrastep_open"), b: P("open_usd") }),
    { id: "f3", block: "calculation", name: "zebracolinner_quotes", unit: "$", formula: times({ sum: { path: ["quoted"], property: "total_usd", where: [{ property: "what", op: "!=", value: W("inner", " words") }] } }) },
    { id: "g", block: "figures", figures: [{ label: W("fig", " in all"), measure: { op: "sum", property: "zebracol_owed" }, where: [{ property: "kind", op: "!=", value: W("figcond", " trade") }] }] },
    { id: "b", block: "bar", x: "account", measure: { op: "sum", property: "zebracol_owed" } }, { id: "p", block: "pie", by: "kind", measure: { op: "sum", property: "zebracol_owed" } },
    { id: "pv", block: "pivot", rows: ["kind"], measures: [{ op: "sum", property: "zebracol_owed" }] },
    { id: "rows", block: "table", show: ["account", "kind", "zebracol_owed", "zebracolinner_quotes"], sort: [{ by: "zebracol_owed", dir: "desc" }], limit: 8 }, { id: "d", block: "details", show: ["account", "zebracol_owed"] }] } },
  "a board": { asked: `${W("askboard")} by kind`, name: W("board", " wall"), tool: { name: W("board", " wall"), of: "customer", blocks: [calc("f1", "zebracol_board", times(P("open_usd"))), { id: "bd", block: "board", by: "kind", show: ["account", "zebracol_board"], measure: { op: "sum", property: "zebracol_board" } }] } },
  "a table alone": { asked: `${W("asktable")} by balance`, name: W("table", " owing"), tool: { name: W("table", " owing"), of: "customer", blocks: [calc("f1", "zebracol_table", times(P("open_usd"))), { id: "rows", block: "table", show: ["account", "zebracol_table"], sort: [{ by: "zebracol_table", dir: "desc" }], limit: 8 }] } },
  "a query": { asked: `${W("askquery")} what sold`, name: W("query", " sales"), query: { table: "invoice_lines", where: [{ field: "item", op: "!=", value: W("qval", " thing") }], measures: [{ op: "sum", field: "amount_usd" }], group_by: ["account"], limit: 10 } },
  "a recipe": { asked: `${W("askrecipe")} who slipped`, name: W("recipe", " list"), recipe: "ordering_less" },
};
const NAME = LISTS["a composed list"].name, STARTS = ["", `build=${NAME}`, `tool=${NAME}`, `tool=${NAME}&print=1`, `tool=${NAME}&file=1`, `q=${WORD}`, `q=${NAME}`, "q=who owes", "report=1", "month=1", "pages=1", "pages=new", "rule=1", "rule=new", "shape=1", `shape=1&from=copy:${NAME}`, `shape=${NAME}`, `pages=new&add=${NAME}`, "moved=1", "papers=1",
  ...["customer", "supplier", "item", "quote", "job", "correction", "answer", "agreed_price", "material", "purchase_order"].flatMap((k) => [`thing=${k}`, `thing=${k}&file=1`]), "thing=quote&view=board&by=status", "thing=job&view=calendar&by=due", "thing=customer&sheet=1", "define=1&name=x", "app=new&words=who owes&gap=none", "app=none&place=none&lane=none", "tool=Past due&batch=statement&made=1&one=1",
  `build=${NAME}&tab=map&row=none`, `build=${NAME}&as=${encodeURIComponent('{"every":"1"}')}`, `tool=${NAME}&price=5&cost=5`, `thing=item&key=${encodeURIComponent(coded._key)}&price=5&cost=5`];

test("their AI's words are read back to it as its own, and wait for the owner marked as the AI's", async () => {
  assert.deepEqual(Object.keys(CASES).sort(), [...PROPOSABLE].sort(), "every action an AI can propose has a case here: a new one needs its own");
  // an order they are still waiting on
  const pos = (await S()).pos ?? [];
  await store.putInput(id, "purchase_orders", { name: "purchase-orders.csv", rows: [...pos, { line: pos.length + 2, supplier: ont0.things("supplier")[0].name, po: "PO-MADE-UP", code: coded.code, what: coded.item, ordered: "2026-05-13", qty: 5, received: null }], at: new Date().toISOString() });
  // what is said of a quote, a job or a correction comes once there is one
  const AFTER = [["mark_quote", "finish_job", "mark_fixed"], ["reopen_quote", "reopen_job"]], first = Object.keys(CASES).filter((a) => !AFTER.flat().includes(a));
  for (const wave of [first, ...AFTER]) {
    for (const action of wave) {
      const [target, args] = CASES[action];
      assert.deepEqual(Object.keys(args).sort(), Object.keys(ACTIONS[action].inputs).sort(), `${action}: every input it takes is filled`);
      for (const [k, spec] of Object.entries(ACTIONS[action].inputs)) assert.ok(NOT_FREE(spec, k) || new RegExp(WORD, "i").test(args[k]), `${action}: ${k} takes any words, so it is planted`);
      const r = await use("propose", { action, target: await target(), args, why: `${W("reason")} because ${action}` });
      assert.ok(r.ok, `${action}: ${r.says}`);
    }
    await yesToAll();
  }
  for (const [what, list] of Object.entries(LISTS)) {
    await use("try_list", list);
    const r = await use("keep_list", list);
    assert.ok(r.ok, `${what}: ${r.says}`);
  }
  await yesToAll();
  const opens = ontologyOf(await S()).things("customer").map((c) => c.open_usd).filter((v) => v > 100), show = (v) => [`$${Math.round(v).toLocaleString("en-US")}`, `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`];
  values = [...opens, opens.reduce((a, b) => a + b, 0)].flatMap((v) => show(v * (TIMES + 1))).filter((v) => v.length > 5);
  for (const d of [{ kind: "note", to: who.account, words: `${W("note")} please pay`, asked: W("noteask") }, { kind: "price", to: who.account, items: [{ item: coded.item, unit_price_usd: 14 }], words: `${W("price")} words` }]) assert.ok((await use("draft", d)).ok, d.kind);
  await owner.today();
});

test("every screen the owner can open", () => owner.crawl(STARTS));

test("what every press answers", async () => {
  let heard = 0;
  const at = async (n = NAME) => (await S()).own.find((o) => o.name === n), form = { name: "Morning wall", people: [], parts: [["rows"], ["figures"], ["chart"]].map(([as]) => ({ as, from: NAME, n: "5", width: "half", words: "" })) };
  await owner.post({ page: { do: "look", form } }); await owner.post({ page: { do: "keep", form } });
  const page = (await S()).setup.pages?.[0]?.id;
  if (page) for (const q of [`page=${page}`, `page=${page}&wall=1`, `pages=${page}`]) await owner.screen(q);
  await owner.post({ report: { do: "save", lists: [NAME, LISTS["a query"].name], day: 1 } });
  for (const q of ["report=1", "report=1&print=1", "report=1&file=1"]) await owner.screen(q);
  for (const [name, what] of [["New on it", "tell"], ["Give it", "give"]]) { const f = { name, about: `l:${NAME}`, what, who: "owner", now: true }; await owner.post({ rule: { do: "look", form: f } }); await owner.post({ rule: { do: "keep", form: f } }); }
  await owner.crawl(["rule=1", "rule=r1", "rule=r1&edit=1", `rule=new&list=${NAME}`], 20);
  const { data: { html = "" } } = await owner.screen(`build=${NAME}`);
  // what was heard stands on the list as it was then drawn, at the address the answer gives (assets/build.js)
  for (const n of [NAME, LISTS["a table alone"].name]) {
    const { data: d } = await owner.post({ build: { at: n, do: "say", words: "show the smallest first" } });
    if (d.as) { const { data } = await owner.screen(`build=${n}&as=${encodeURIComponent(JSON.stringify(d.as))}`); read("the owner: press build say, heard", `<p>${d.heard}</p>${data.html}`, { html: true }); heard += 1; }
  }
  assert.ok(heard, "a sentence that sorts one of theirs was heard");
  await owner.post({ build: { at: NAME, do: "say", words: "zzz not a change" } });
  await owner.post({ build: { at: NAME, do: "on", as: { every: "1" } } });
  await owner.screen(`build=${NAME}`);
  await owner.post({ build: { at: NAME, do: "on", as: {} } });
  await owner.post({ own: { do: "put_back", name: NAME, ver: html.match(/data-own-ver="([^"]*)"/)?.[1] } });
  await owner.post({ own: { do: "put_back", name: NAME, ver: (await owner.screen(`build=${NAME}`)).data.html?.match(/data-own-ver="([^"]*)"/)?.[1] } });
  await owner.post({ shape: { do: "look", from: `copy:${NAME}`, form: {} } });
  await owner.post({ shape: { do: "copy", from: `copy:${NAME}`, form: { name: "" } } });
  await owner.post({ shape: { do: "group", names: [NAME], group: "Money" } });
  await owner.post({ own: { do: "keep", words: `who owes ${NAME}` } });
  await owner.post({ gap: { do: "say", words: `show me ${NAME}` } });
  // off, seen while it is off, and on again
  await owner.post({ build: { at: LISTS["a board"].name, do: "off" } });
  for (const q of [`build=${LISTS["a board"].name}`, `tool=${LISTS["a board"].name}`, "pages=1", ""]) await owner.screen(q);
  await owner.post({ build: { at: LISTS["a board"].name, do: "on", as: {} } });
  await owner.post({ own: { do: "drop", name: LISTS["a recipe"].name } });
  // a new version of a list they have, and one asked to be taken out: seen waiting, then no
  const list = LISTS["a composed list"], next = { ...list, asked: `${W("asknext")} again`, tool: { ...list.tool, words: W("nextheading") } };
  assert.ok((await use("keep_list", next)).ok);
  const p = store.proposed.at(-1);
  await owner.today(); await owner.crawl(["", `build=ai:${p.id}`, `shape=1&from=ai:${p.id}`], 6);
  await owner.post({ proposal: { id: p.id, yes: false } });
  await use("keep_list", next); await use("drop_list", { name: NAME }); await use("drop_list", { name: "nothing" });
  await owner.today(); await owner.screen("");
  assert.ok(await at(), "the list is still on");
  // the next file, and what it moved
  const file = await (await app.fetch(new Request(`${O}/files/next-invoices.csv`, { headers: {} }))).text();
  await owner.post({ file: { name: "next.csv", text: file } });
  await owner.crawl(["moved=1", `thing=customer&key=${encodeURIComponent(who._key)}&trail=1`, `thing=customer&key=${encodeURIComponent(who._key)}`, "month=1"], 12);
  const quote = ontologyOf(await S()).things("quote").at(-1)._key;
  for (const doc of ["quote", "write"]) await owner.screen(`thing=quote&key=${encodeURIComponent(quote)}&doc=${doc}`);
  await owner.today();
});

test("what each of their staff sees", async () => {
  for (const role of GIVEN) {
    const s = await signedIn(role, `/as/${role}`);
    await s.today();
    // the owner's own screens and a manager's are the same code: the others are walked as far as their own differ
    await s.crawl(["", `tool=${NAME}`, `build=${NAME}`, `tool=${NAME}&print=1`, `tool=${NAME}&file=1`, `q=${WORD}`, "thing=quote", "thing=job", `thing=customer&key=${encodeURIComponent(who._key)}`], role === "sales" ? 30 : 9);
  }
});

test("what their AI is answered, and what goes out by itself", async () => {
  for (const [t, a] of [["describe", {}], ["map", {}], ["map", { build: true }], ["recall", { question: `what is ${WORD}` }], ["recall", { question: `${W("agreed")} for the year` }], ["recall", { question: "what was quoted" }], ["objects", { kind: "customer", key: who._key }], ["objects", { kind: "quote" }], ["objects", { kind: "job" }], ["objects", { kind: "customer", q: "a" }], ["query", { table: "invoice_lines", limit: 2 }], ["readings", { which: ["slipping"] }], ["act", { action: "log_quote", target: on, args: CASES.log_quote[1] }], ["ask_for_a_part", { words: W("part"), tried: W("tried") }]]) await use(t, a);
  const had = (await S()).setup;
  await store.putInput(id, "setup", { rows: { ...had, steps: { ...had.steps, opened_at: "2026-06-13T15:00:00Z" } }, at: new Date().toISOString() });
  for (const [d, h] of [["2026-06-15", 15], ["2026-06-16", 15], ["2026-06-22", 15]]) assert.deepEqual((await morningPushes({ store, now: new Date(`${d}T${h}:00:00Z`) })).failed, []);
  const { setup } = await S(), rest = { ...setup }; delete rest.report;
  await store.putInput(id, "setup", { rows: rest, at: new Date().toISOString() });
  await morningPushes({ store, now: new Date("2026-06-29T15:00:00Z") });
  const pushes = store.outbox.filter((e) => e.type === "push");
  assert.ok(pushes.some((e) => new RegExp(WORD, "i").test(e.body.body)), "a push names a list of theirs");
  for (const e of pushes) { const m = pushMessage(e); read(`a push: ${e.body.kind}`, `${m.title}\n${m.body}`); }
  const mails = [];
  await deliverPushes({ store, env: { RESEND_API_KEY: "invented", FOUNDER_EMAIL: "founder@invented.example" }, clientId: id, fetchFn: async (_u, o) => { mails.push(JSON.parse(o.body)); return new Response("{}", { status: 200 }); }, now: new Date("2026-06-29T15:05:00Z") }).catch(() => {});
  for (const m of [...mails, ...app.mails]) { read("an email", `${m.subject}\n${m.text}`); if (m.html) read("an email, drawn", m.html, { html: true }); }
});

test("no word their AI wrote came out unmarked, no figure of its without its working, and nothing broke", () => {
  const by = Map.groupBy(faults, (f) => `${f.way} · ${f.fault}`);
  if (process.env.TELL) for (const [k, xs] of by) console.log(`${k} (${xs.length})\n    ${[...new Set(xs.map((x) => x.at))].slice(0, 3).join("\n    ")}`);
  console.log(`${ways.size} ways out read; ${new Set(faults.map((f) => f.way.replace(/ \[[\w-]+\]$/, ""))).size} of them with a word or a figure not marked, ${faults.length} places; ${broke.length} broke`);
  assert.deepEqual(broke, []);
  assert.deepEqual([...by.keys()], []);
});

test("a new way out has to be read here too", () => {
  const lib = readdirSync(new URL("../../lib/", import.meta.url)).filter((f) => f.endsWith(".js") && !f.endsWith(".test.js")).map((f) => readFileSync(new URL(`../../lib/${f}`, import.meta.url), "utf8"));
  const takes = new Set(lib.flatMap((t) => [...t.matchAll(/\bsp\.(?:get|has)\("([a-z_]+)"\)/g)].map((m) => m[1])));
  assert.deepEqual([...takes].filter((k) => !asked.params.has(k)).sort(), [], "an address no screen here was opened at");
});
