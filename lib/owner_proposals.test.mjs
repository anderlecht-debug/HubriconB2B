// Changes the owner's own AI proposed (lib/owner_proposals.js, lib/owner_business.js proposalAnswer): drawn in plain
// words, and kept only by the owner's own yes through the signed-in route. On Henderson Supply's invented files.
import { freshState } from "./today_screen.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { memoryStore, supabaseStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { handleOwner } from "./owner_route.js";
import { ownerPage } from "./owner_page.js";
import { mayInSitting } from "./sitting.js";
import { ontologyOf } from "./ontology.js";
import { actAnswer, proposalAnswer } from "./owner_business.js";
import { checkProposed, proposalsCard, standsNow } from "./owner_proposals.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`), at = T0.toISOString(), DAY = at.slice(0, 10);
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), steps: { opened_at: at } };
const ROWS = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const JOE = { kind: "customer", key: ontologyOf({ rows: ROWS, bills: [], files: {}, setup }).get("customer", "Joe's Diner")._key, title: "Joe's Diner" };
const quote = (id = "p1", over = {}) => ({ id, created_at: at, change: { action: "log_quote", target: JOE, args: { date: DAY, total_usd: 1200 }, why: "You quoted Joe's this morning.", ...over } });
const world = (proposals) => {
  const client = (extra) => ({ setup, invoices: { name: "sales.csv", rows: ROWS, at }, ...extra });
  const store = memoryStore({ clients: { [A]: client({ proposals }), [B]: client() } });
  const call = async (token, body, query = "") => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: ENV, db, makeStore: () => store, now: () => T0 });
    return { status: r.status, ...(await r.json()) };
  };
  return { store, call };
};
const waits = (view) => view.needs?.changes.length;
const entered = async (store, id = A) => (await store.inputs(id)).setup.entered ?? {};

test("Today holds a change that waits, with its yes and no; the map shows it in plain words with its reason; no one else's business does", async () => {
  const { call } = world([quote()]);
  const { view } = await call("tok-a");
  assert.equal(waits(view), 1);
  assert.match(ownerPage(view, { room: "home" }), /data-td-folder="card:yes"[^>]*>.*?Waiting for your yes.*?1/s, "a folder on Today, with how many");
  assert.match(ownerPage(view, { room: "home", desk: { ...freshState(), folder: "card:yes" } }), /data-proposal="p1" data-proposal-yes="1"/);
  const { html } = await call("tok-a", null, "?business=");
  assert.match(html, /Waiting for your yes · 1/);
  assert.match(html, /<b>Joe&#39;s Diner<\/b>.*<dt>Total<\/dt><dd>\$1,200\.00<\/dd>.*Your AI's words: “You quoted Joe&#39;s this morning\.”/s);
  assert.equal(waits((await call("tok-b")).view), undefined);
  assert.doesNotMatch((await call("tok-b", null, "?business=")).html, /Waiting for your yes/);
});

test("the owner's yes keeps it once, on their own map, and the log says who proposed it and whose yes it was", async () => {
  const { store, call } = world([quote(), quote("p2", { args: { date: DAY, total_usd: 50 } })]);
  assert.deepEqual(await entered(store), {}, "nothing before the yes");
  // the request names the proposal and nothing else: a change sent along with it is not read
  const r = await call("tok-a", { proposal: { id: "p1", yes: true, change: { args: { total_usd: 9 } } } });
  assert.equal(r.status, 200);
  assert.equal(r.said, "Kept: a quote for Joe's Diner, $1,200.00, given Mon, Nov 30, 2026.");
  assert.match(r.html, /Waiting for your yes · 1/, "the other still waits");
  const [q] = (await entered(store)).quote;
  assert.deepEqual([q.quote, q.account, q.total_usd, q.status], ["Q-1", "Joe's Diner", 1200, "open"]);
  const log = store.logs.at(-1);
  assert.deepEqual([log.what, log.trigger, log.detail.who, log.detail.proposed_by, log.detail.proposal], ["action_taken", "owner", "owner", "assistant", "p1"]);
  const twice = await call("tok-a", { proposal: { id: "p1", yes: true } });
  assert.equal(twice.status, 404);
  assert.equal((await entered(store)).quote.length, 1, "a second tap keeps nothing more");
});

test("a no keeps it out and is logged; another business's owner, a setup sitting and a half-formed answer change nothing", async () => {
  const { store, call } = world([quote()]);
  assert.equal((await call("tok-b", { proposal: { id: "p1", yes: true } })).status, 404);
  assert.equal((await call("tok-a", { proposal: { id: "p1" } })).status, 400, "no answer is not a no");
  assert.equal(mayInSitting("POST", "https://x/api/owner", { proposal: { id: "p1", yes: true } }), false);
  assert.equal((await store.proposals(A)).length, 1);
  const r = await call("tok-a", { proposal: { id: "p1", yes: false } });
  assert.equal(r.status, 200);
  assert.deepEqual(await entered(store), {});
  assert.equal(store.logs.at(-1).what, "proposal_refused");
  assert.equal((await store.proposals(A)).length, 0);
});

test("the files moved on: it says why, can't be kept, and can be cleared", async () => {
  const { store, call } = world([quote("p1", { action: "mark_quote", target: { kind: "quote", key: "Q-9", title: "Q-9" }, args: { status: "won", decided: DAY } })]);
  const { html } = await call("tok-a", null, "?business=");
  assert.match(html, /This can't be kept any more\. No quote &quot;Q-9&quot; in your business\./);
  assert.doesNotMatch(html, /data-proposal-yes="1"/);
  assert.equal((await call("tok-a", { proposal: { id: "p1", yes: true } })).status, 409);
  assert.equal((await store.proposals(A)).length, 1, "it still waits");
  assert.equal((await call("tok-a", { proposal: { id: "p1", yes: false } })).status, 200);
});

test("a save that fails leaves it waiting; one that saved is never kept twice, whatever happened after", async () => {
  const { store, call } = world([quote()]);
  const { swapInput, moveProposal } = store;
  store.swapInput = async () => { throw new Error("connection reset"); };
  assert.equal((await call("tok-a", { proposal: { id: "p1", yes: true } })).status, 500);
  assert.equal(waits((await call("tok-a")).view), 1);
  // the save goes through and its answer is lost on the way back
  store.swapInput = async (...a) => { await swapInput.apply(store, a); throw new Error("connection reset"); };
  assert.equal((await call("tok-a", { proposal: { id: "p1", yes: true } })).status, 500);
  store.swapInput = swapInput;
  assert.equal(waits((await call("tok-a")).view), undefined, "it is on the map, so it no longer waits");
  assert.equal((await call("tok-a", { proposal: { id: "p1", yes: true } })).status, 404);
  assert.equal((await entered(store)).quote.length, 1);
  // the row's own mark fails after the save: still kept, still once
  const w = world([quote()]);
  w.store.moveProposal = async () => { throw new Error("connection reset"); };
  assert.equal((await w.call("tok-a", { proposal: { id: "p1", yes: true } })).status, 200);
  w.store.moveProposal = moveProposal;
  assert.equal(waits((await w.call("tok-a")).view), undefined);
});

test("two changes said yes to at the same moment are both kept; one change tapped twice at once is kept once", async () => {
  const { store, call } = world([quote(), quote("p2", { args: { date: DAY, total_usd: 50 } })]);
  const rs = await Promise.all(["p1", "p2", "p1"].map((id) => call("tok-a", { proposal: { id, yes: true } })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 200, 404]);
  const kept = (await entered(store)).quote;
  assert.deepEqual(kept.map((q) => q.total_usd).sort((a, b) => a - b), [50, 1200]);
  assert.deepEqual(kept.map((q) => q.quote).sort(), ["Q-1", "Q-2"]);
});

test("a figure shows to its last decimal, and an item two share the name of can't be proposed or kept", async () => {
  const day = (n) => new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10);
  const rows = ["GL-S", "GL-L", "NUT"].flatMap((code, c) => [0, 7, 14].map((n) => ({ line: c * 3 + n, who: "Harlow", invoice: `${code}${n}`, when: day(n), what: code === "NUT" ? "Nut" : "Gloves", code, qty: 1, unitCents: 500 + c * 400, cents: 500 + c * 400 })));
  const inputs = { rows, bills: [], files: { invoices: "sales.csv" }, setup: {} }, ont = ontologyOf(inputs);
  const nut = { action: "add_material", target: { kind: "item", key: ont.itemByName("NUT") }, args: { item: "Brass", qty_per: 0.0004, unit_cost_usd: 0.00001 } };
  const card = proposalsCard(ont, [{ id: "p1", change: nut }]);
  assert.match(card, /<dd>0\.0004<\/dd>/);
  assert.match(card, /<dd>\$0\.00001<\/dd>/);
  const gloves = { action: "set_agreed_price", target: { kind: "customer", key: "Harlow" }, args: { item: "GL-S", unit_price_usd: 9.5, from: day(20) } };
  assert.match(checkProposed(gloves, ont).say, /More than one of your items is called "Gloves"/);
  assert.match(proposalAnswer(inputs, { id: "p2", change: gloves }, true).say, /More than one/);
  assert.ok(checkProposed({ ...gloves, args: { ...gloves.args, item: "NUT" } }, ont).action);
});

test("a yes to a card that no longer shows what stands there does nothing, and the card drawn again can be kept", async () => {
  const kind = (value) => ({ id: "p1", created_at: "2026-10-10T00:00:00Z", change: { action: "edit", target: { kind: "customer", key: "joe's diner" }, args: { property: "kind", value } } });
  const base = { rows: ROWS, bills: [], files: { invoices: "sales.csv" }, setup }, over = (i, p) => /data-over="([^"]+)"/.exec(proposalsCard(ontologyOf(i), [p]))[1];
  const p = kind("Bakery"), first = over(base, p), theirs = { ...base, setup: actAnswer(base, { name: "edit", kind: "customer", key: "joe's diner", args: { property: "kind", value: "Aerospace" } }, { day: DAY }).setup };
  assert.equal(proposalAnswer(base, p, true, { day: DAY, seen: first }).status, "kept");
  assert.match(proposalAnswer(theirs, p, true, { day: DAY, seen: first }).say, /changed after this was shown to you, so nothing was done/);
  assert.equal(proposalAnswer(theirs, p, true, { day: DAY, seen: over(theirs, p) }).status, "kept", "said yes to beside what stands there now");
  // a yes that says nothing of what it was shown is held to what stood there when it was proposed
  const was = { ...p, change: { ...p.change, was: standsNow(ontologyOf(base), checkProposed(p.change, ontologyOf(base)).action) } };
  assert.equal(proposalAnswer(base, was, true, { day: DAY, seen: null }).status, "kept");
  assert.ok(proposalAnswer(theirs, was, true, { day: DAY, seen: null }).say);
  assert.ok(proposalAnswer(theirs, p, true, { day: DAY, seen: null }).say, "and to nothing being there, where that was never kept");
  assert.equal(proposalAnswer(theirs, p, false, { day: DAY, seen: first }).status, "refused", "a no takes nothing away");
});

test("a price the owner agreed since stands: an old yes to another is not taken", async () => {
  const base = { rows: ROWS, bills: [], files: { invoices: "sales.csv" }, setup }, ont = ontologyOf(base), joe = ont.get("customer", "Joe's Diner"), pays = ont.linked(joe, "pays").find((x) => x.current);
  const price = (unit_price_usd) => ({ action: "set_agreed_price", target: { kind: "customer", key: joe._key }, args: { item: pays.item, unit_price_usd, from: DAY } }), p = { id: "p1", change: price(99) };
  const seen = standsNow(ont, checkProposed(p.change, ont).action), mine = price(120), theirs = { ...base, setup: actAnswer(base, { name: mine.action, ...mine.target, args: mine.args }, { day: DAY }).setup };
  assert.ok(proposalAnswer(theirs, p, true, { day: DAY, seen }).say);
  assert.match(proposalsCard(ontologyOf(theirs), [p]), /\$120\.00 agreed/);
});

test("a price is shown beside what the customer pays now, and the assistant's words are text, never markup", () => {
  const ont = ontologyOf({ rows: ROWS, bills: [], files: { invoices: "sales.csv" }, setup });
  const joe = ont.get("customer", "Joe's Diner"), pays = ont.linked(joe, "pays").find((p) => p.current);
  const card = proposalsCard(ont, [{ id: "p1", change: { action: "set_agreed_price", target: { kind: "customer", key: joe._key }, args: { item: pays.item, unit_price_usd: 99, from: DAY }, why: "<img src=x onerror=alert(1)>" } }]);
  assert.ok(card.includes(`$99.00 <span class="ob-now">now $${pays.unit_price_usd.toFixed(2)}</span>`), card);
  assert.ok(!card.includes("<img"));
  assert.equal(proposalsCard(ont, []), "");
});

test("before the table is there nothing waits and the app still opens; an answer is taken only while it waits, for its own business", async () => {
  const asked = [];
  const q = (result) => { const p = new Proxy({}, { get: (_, k) => (k === "then" ? (ok) => ok(result) : (...a) => { asked.push([k, ...a]); return p; }) }); return p; };
  assert.deepEqual(await supabaseStore({ from: () => q({ data: null, error: { code: "PGRST205", message: "no table" } }) }).proposals(A), []);
  asked.length = 0;
  // the setup is saved only over the one it was worked out from
  assert.equal(await supabaseStore({ from: () => q({ data: [], error: null }) }).swapInput(A, "setup", { rows: {}, at, was: "2026-12-01T00:00:00.123456+00:00" }), false);
  assert.deepEqual(asked.filter(([k]) => k === "eq"), [["eq", "client_id", A], ["eq", "kind", "setup"], ["eq", "updated_at", "2026-12-01T00:00:00.123456+00:00"]]);
  asked.length = 0;
  assert.equal(await supabaseStore({ from: () => q({ data: [], error: null }) }).moveProposal("p1", A, { to: "kept", at }), false);
  assert.deepEqual(asked.filter(([k]) => k === "eq"), [["eq", "id", "p1"], ["eq", "client_id", A], ["eq", "status", "waiting"]]);
});

test("one that couldn't be taken brings both screens back as they stand, so no card is left with nothing behind its buttons", async () => {
  const { call } = world([quote()]);
  await call("tok-a", { proposal: { id: "p1", yes: false } });
  const gone = await call("tok-a", { proposal: { id: "p1", yes: true, today: true } });
  assert.equal(gone.status, 404);
  assert.equal(waits(gone.view), undefined);
  assert.doesNotMatch(gone.html, /data-proposal/);
});
