// Papers in the owner app (lib/owner_papers.js; docs/build/PAPER.md): sent, checked, put right by the owner or used on
// their word, taken out, and read by the rest of the product. Through the signed-in route, with a fake model behind it.
// Every business and paper is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore } from "./agent_store.js";
import { AI } from "./ai_budget.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { handleOwner } from "./owner_route.js";
import { addPapers, answerPaper, contextOf, papersScreen } from "./owner_papers.js";
import { businessParams, businessScreen } from "./owner_business.js";
import { checkPaper, readPaper } from "./paper.js";
import { mayInSitting } from "./sitting.js";
import { OWNER, PAPERS, paperFile } from "../scripts/trial/papers.mjs";

const A = "11111111-1111-4111-8111-111111111111", NOW = new Date("2026-12-21T18:00:00Z"), at = NOW.toISOString();
const copyOf = (id) => structuredClone(PAPERS.find((p) => p.id === id).copy);
const bent = (id, f) => { const c = copyOf(id); f(c[0]); return c; };
const ctx = contextOf(null, {}, { business: OWNER, today: "2026-12-21" });
const read = (docs, c = ctx) => docs.map((d) => { const p = readPaper(d, c); return { ...p, ...checkPaper(p, c), via: null, file: "MADE-UP.pdf" }; });
const add = (setup, docs) => addPapers(setup, read(docs), ctx, at).setup;

test("papers are kept with how each was proven; a page that is none of the kinds is not kept at all", () => {
  const r = addPapers({}, read([...copyOf("bill_per_hundred"), ...copyOf("bill_wrong_total"), { kind: "other", lines: [] }]), ctx, at);
  assert.deepEqual(r.setup.papers.map((p) => [p.n, p.state, p.proof]), [[1, "tied", "total"], [2, "asks", undefined]]);
  assert.equal(r.said, "I read 2 papers. 1 adds up and is in use. 1 needs a look from you. 1 page was not a bill, an order or a packing slip, so I left it out.");
  assert.equal(r.changed, true);
});

test("the same paper again is not kept twice, and one with other figures says so; a better copy of a waiting one replaces it", () => {
  const one = add({}, copyOf("bill_per_hundred"));
  assert.match(addPapers(one, read(copyOf("bill_per_hundred")), ctx, at).said, /already here\.$/);
  const other = addPapers(one, read(bent("bill_per_hundred", (d) => { d.charges = []; d.total = "262.80"; })), ctx, at);
  assert.match(other.said, /already here with other figures/);
  assert.equal(other.setup.papers.length, 1);
  const waiting = add({}, bent("bill_per_hundred", (d) => { d.total = "291.55"; }));
  const better = add(waiting, copyOf("bill_per_hundred"));
  assert.deepEqual(better.papers.map((p) => [p.n, p.state]), [[1, "tied"]]);
});

test("a slip is proven by the bill for its order, and waits again when that bill is taken out", () => {
  const both = add({}, copyOf("bill_and_slip_in_one"));
  assert.deepEqual(both.papers.map((p) => [p.kind, p.state, p.proof, p.by]), [["packing_slip", "tied", "paper", 2], ["supplier_bill", "tied", "total", undefined]]);
  const r = answerPaper(both, { do: "drop", n: 2 }, ctx, at);
  assert.deepEqual(r.setup.papers.map((p) => [p.kind, p.state, p.proof]), [["packing_slip", "asks", undefined]]);
  // a paper taken out never gives its number to the next
  assert.equal(add(r.setup, copyOf("credit_memo")).papers.at(-1).n, 3);
});

test("the owner's fix is checked and used once it adds up; their yes uses it as it is; what is missing is asked for", () => {
  const s = add({}, copyOf("bill_line_wrong"));
  const still = answerPaper(s, { do: "fix", n: 1, fix: { lines: [{ at: 1, amount: "388.00" }] } }, ctx, at);
  assert.equal(still.setup.papers[0].state, "asks");
  const ok = answerPaper(still.setup, { do: "fix", n: 1, fix: { total: "388.00" } }, ctx, at);
  assert.deepEqual([ok.setup.papers[0].state, ok.setup.papers[0].proof, ok.log.what], ["tied", "total", "paper_fixed"]);
  const yes = answerPaper(s, { do: "keep", n: 1 }, ctx, at);
  assert.deepEqual([yes.setup.papers[0].state, yes.setup.papers[0].proof, yes.log.what, yes.log.detail.over.length], ["kept", "you", "paper_kept", 1]);
  const undated = add({}, bent("bill_line_wrong", (d) => { d.date = ""; }));
  assert.match(answerPaper(undated, { do: "keep", n: 1 }, ctx, at).say, /its date/);
  assert.equal(answerPaper(undated, { do: "keep", n: 1, fix: { date: "12/9/2026" } }, ctx, at).setup.papers[0].date, "2026-12-09", "a fix goes in with the yes");
  assert.match(answerPaper(s, { do: "keep", n: 9 }, ctx, at).say, /isn't here/);
  assert.match(answerPaper(ok.setup, { do: "fix", n: 1 }, ctx, at).say, /already in use/);
});

test("saying once which side the owner is on settles every paper to that name, and the ones after", () => {
  const shop = (id) => bent(id, (d) => { d.buyer = "J. Ash, shop 2"; });
  const s = add({}, [...shop("bill_no_codes"), ...shop("bill_line_wrong")]);
  assert.deepEqual(s.papers.map((p) => p.way), [null, null]);
  assert.match(answerPaper(s, { do: "keep", n: 1 }, ctx, at).say, /bought or sold/);
  const r = answerPaper(s, { do: "fix", n: 1, fix: { way: "bought" } }, ctx, at);
  assert.deepEqual(r.setup.known_as, ["J. Ash, shop 2"]);
  assert.deepEqual(r.setup.papers.map((p) => [p.way, p.state]), [["bought", "tied"], ["bought", "asks"]]);
  assert.ok(contextOf(null, r.setup, { business: OWNER }).names.includes("J. Ash, shop 2"));
});

test("the screen: what does not add up as a form, papers side by side, what is in use; every word off a paper is escaped", () => {
  const s = add({}, [...copyOf("purchase_order"), ...copyOf("bill_per_hundred"), ...bent("bill_line_wrong", (d) => { d.lines[0].description = '<img src=x onerror="1">'; })]);
  const html = businessScreen(null, businessParams("papers=1"), { setup: s, reads: true });
  assert.match(html, /Needs you · 1/);
  assert.match(html, /name="line\.1\.amount" value="428\.00"/);
  assert.match(html, /Side by side · 1 order/);
  assert.match(html, /\$3\.00 more on 1,200/);
  assert.match(html, /In use · 2/);
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /[–—]|\brecords?\b/i);
  assert.match(html, /data-papers/);
  const off = papersScreen({ setup: {}, reads: false });
  assert.doesNotMatch(off, /data-papers /);
  assert.match(off, /isn't switched on/);
  assert.doesNotMatch(businessScreen(null, {}, { setup: {}, reads: false }), /papers=1/, "no way in to what is not on");
});

test("one in use can be taken back, changed and used again; one the owner says is another bill is counted too", () => {
  const s = add({}, copyOf("bill_per_hundred")), back = answerPaper(s, { do: "reopen", n: 1 }, ctx, at);
  assert.deepEqual([back.setup.papers[0].state, back.setup.papers[0].proof, back.setup.papers[0].problems, back.changed], ["asks", undefined, ["You took this back to change it."], true]);
  const again = answerPaper(back.setup, { do: "fix", n: 1, fix: { date: "11/19/2026" } }, ctx, at);
  assert.deepEqual([again.setup.papers[0].state, again.setup.papers[0].date], ["tied", "2026-11-19"]);
  const apart = answerPaper(s, { do: "apart", n: 1 }, ctx, at);
  assert.deepEqual([apart.setup.papers[0].apart, apart.changed, answerPaper(apart.setup, { do: "apart", n: 1 }, ctx, at).setup.papers[0].apart], [true, true, undefined]);
  // a slip proven by its bill can be taken back too, and is not proven again behind the owner's back
  const both = add({}, copyOf("bill_and_slip_in_one"));
  assert.equal(answerPaper(both, { do: "reopen", n: 1 }, ctx, at).setup.papers[0].state, "asks");
});

test("a paper put right into one already here is said to be that, and not used twice", () => {
  const s = add({}, [...copyOf("bill_per_hundred"), ...bent("bill_per_hundred", (d) => { d.number = "88Z13"; d.total = "291.55"; })]);
  assert.deepEqual(s.papers.map((p) => p.state), ["tied", "asks"]);
  assert.equal(answerPaper(s, { do: "fix", n: 2, fix: { number: "88213", total: "281.55" } }, ctx, at).say, "Supplier bill 88213 from Norden Fastener Co. is already here. Take one of the two out.");
});

test("a wrong pick of which side the owner is on can be undone: the name is forgotten, and what it settled is asked again", () => {
  const as = (id, buyer) => bent(id, (d) => { d.buyer = buyer; });
  const s = add({}, [...as("bill_no_codes", "Somebody Else LLC"), ...as("bill_line_wrong", "Somebody Else LLC")]);
  const taught = answerPaper(s, { do: "fix", n: 1, fix: { way: "bought" } }, ctx, at).setup, known = contextOf(null, taught, { business: OWNER, today: "2026-12-21" });
  assert.match(papersScreen({ setup: taught }), /Names I read as you[\s\S]*Somebody Else LLC/);
  const f = answerPaper(taught, { do: "forget", name: "Somebody Else LLC" }, known, at);
  assert.deepEqual([f.setup.known_as, f.setup.papers.map((p) => [p.way, p.state])], [[], [[null, "asks"], [null, "asks"]]]);
  const kept = answerPaper(taught, { do: "drop", n: 1 }, known, at).setup;
  assert.deepEqual(kept.known_as, ["Somebody Else LLC"], "another paper still carries it");
  assert.deepEqual(answerPaper(kept, { do: "drop", n: 2 }, known, at).setup.known_as, []);
});

test("the screen says where each paper went: on the map, already in the files, waiting for an export", () => {
  const s = add({}, [...copyOf("bill_per_hundred"), ...copyOf("own_invoice"), ...copyOf("packing_slip_short")]);
  const html = papersScreen({ setup: { ...s, papers: s.papers.map((p) => ({ ...p, state: p.state === "asks" ? "kept" : p.state })) }, inputs: { placed: { 1: { at: "there", day: "2026-11-20" }, 2: { at: "waits", day: "2026-11-30" } } } });
  assert.match(html, /Already in your files, Nov 20, 2026, so counted once/);
  assert.match(html, /data-paper-do="apart" data-n="1">Count it too/);
  assert.match(html, /Waits for your next sales export: your files end Nov 30, 2026/);
  assert.match(html, /Side by side with its order/);
  assert.match(html, /Your map carries the lines, not these/);
  assert.match(papersScreen({ setup: add({}, bent("bill_no_codes", (d) => { d.seller = ""; })) }), /name="who"/);
});

// ── through the signed-in route ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const make = (replies, clients = { [A]: { setup: { business: OWNER, steps: { opened_at: at } } } }) => {
  const db = fakeDb({ clients: [{ id: A, company_name: OWNER, contact_name: "Rae Ash" }], client_users: [{ user_id: "ua", client_id: A }], usage_events: [] }, { sessions: { "tok-a": { id: "ua" } } });
  const store = memoryStore({ clients });
  const ai = replies && { messages: { countTokens: async () => ({ input_tokens: 3000 }), create: async () => { const d = replies.shift(); if (d instanceof Error) throw d; return { model: AI.paper.model, stop_reason: "end_turn", usage: { input_tokens: 3000, output_tokens: 900 }, content: [{ type: "text", text: JSON.stringify({ documents: d }) }] }; } } };
  const deps = { env: ENV, db, makeStore: () => store, makeAnthropic: ai ? () => ai : null, now: () => NOW };
  const go = async (method, body, query = "") => { const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method, headers: { authorization: "Bearer tok-a", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }), deps); return { status: r.status, ...(await r.json()) }; };
  return { db, store, go };
};
const send = (id) => ({ paper: { do: "send", pages: [paperFile(PAPERS.find((p) => p.id === id))] } });

test("a bill sent to a business with no files yet: read, counted, logged, in use, and on the map", async () => {
  const { db, store, go } = make([copyOf("bill_per_hundred")]);
  const r = await go("POST", send("bill_per_hundred"));
  assert.deepEqual([r.status, r.said], [200, "I read 1 paper. It adds up and is in use."]);
  assert.match(r.html, /On your map/);
  assert.equal(db.store.usage_events.length, 2);
  assert.ok(db.store.usage_events.every((e) => e.component === "paper"));
  const log = store.logs.find((l) => l.what === "paper_read");
  assert.deepEqual([log.detail.papers[0].state, log.detail.usd > 0], ["tied", true]);
  const inputs = await store.inputs(A);
  assert.equal(inputs.bills.length, 3);
  assert.equal(JSON.stringify(inputs.setup).includes("JVBER"), false, "the file itself is not kept");
  const map = await go("GET", null, `?business=${encodeURIComponent("thing=supplier")}`);
  assert.match(map.html, /Norden Fastener/i);
  assert.match((await go("GET", null, "?business=")).html, /1 paper in use/);
  assert.equal((await go("GET")).status, 200, "Today opens on a business whose only file is a paper");
});

test("two saves at the same moment: the paper is read and paid for once, and both are kept", async () => {
  const { db, store, go } = make([copyOf("bill_per_hundred")]), put = store.putInput;
  let cut = 0;
  store.putInput = async (id, kind, file) => {
    if (kind === "setup" && !cut++) await put.call(store, id, "setup", { rows: { ...store.inputsOf[A].setup, known_as: ["Ashgrove Supply"] }, at });
    return put.call(store, id, kind, file);
  };
  const r = await go("POST", send("bill_per_hundred"));
  assert.deepEqual([r.status, r.said], [200, "I read 1 paper. It adds up and is in use."]);
  assert.equal(cut, 2, "worked out again on what the other save left");
  assert.equal(db.store.usage_events.length, 2, "one reading's tokens, in and out");
  const { setup } = store.inputsOf[A];
  assert.deepEqual([setup.papers.length, setup.known_as], [1, ["Ashgrove Supply"]]);
});

test("a file sent after a paper joins the lines sent before it, and never keeps the paper's lines as its own", async () => {
  const { store, go } = make([copyOf("bill_per_hundred")]);
  const bills = (day, no, what) => ({ file: { name: `bills-${day}.csv`, text: `Vendor,Bill Date,Bill Number,Item,Quantity,Unit Cost,Amount\nPell Abrasives,${day},${no},${what},10,4.00,40.00\n` } });
  assert.equal((await go("POST", bills("2026-11-02", "PA-1", "Flap disc"))).status, 200);
  assert.equal((await go("POST", send("bill_per_hundred"))).status, 200);
  assert.equal((await store.inputs(A)).bills.length, 4);
  assert.equal((await go("POST", bills("2026-11-09", "PA-2", "Cutoff wheel"))).status, 200);
  const kept = await store.input(A, "bills");
  assert.deepEqual([kept.rows.length, kept.rows.some((r) => r.paper)], [2, false]);
  assert.equal((await store.inputs(A)).bills.length, 5, "the paper's three lines are still read beside them");
  assert.equal((await go("POST", { take_out: { kind: "bills" } })).status, 200);
  assert.equal((await store.input(A, "bills")).rows.length, 1);
  assert.equal((await store.inputs(A)).bills.length, 4);
});

test("one that does not add up waits, changes nothing, and is used once the owner puts it right", async () => {
  const { store, go } = make([copyOf("bill_line_wrong"), copyOf("bill_line_wrong")]);
  const r = await go("POST", send("bill_line_wrong"));
  assert.match(r.said, /It needs a look from you/);
  assert.match(r.html, /I read it twice and got the same figures/);
  await assert.rejects(store.inputs(A), /./, "nothing in use, so there is still no file");
  const bad = await go("POST", { paper: { do: "fix", n: 1, fix: { total: "lots" } } });
  assert.deepEqual([bad.status, /can't be read/.test(bad.say)], [422, true]);
  const ok = await go("POST", { paper: { do: "fix", n: 1, fix: { lines: [{ at: 1, amount: "388.00" }], total: "388.00" } } });
  assert.match(ok.said, /It adds up now/);
  assert.equal((await store.inputs(A)).bills[0].cents, 38800);
  const gone = await go("POST", { paper: { do: "drop", n: 1 } });
  assert.match(gone.said, /Taken out: Supplier bill PA-20988/);
  assert.deepEqual(store.logs.filter((l) => l.what.startsWith("paper_")).map((l) => l.what), ["paper_read", "paper_fixed", "paper_dropped"]);
});

test("a file with no paper on it is said to be that, and nothing of it is kept", async () => {
  const { store, go } = make([[]]);
  const r = await go("POST", send("bank_statement"));
  assert.deepEqual([r.status, r.said], [200, "1 page was not a bill, an order or a packing slip, so I left it out."]);
  await assert.rejects(store.inputs(A), (err) => (assert.deepEqual(err.setup.papers, []), true));
});

test("off, a file that is no paper, too large, or the model down: said plainly, and nothing kept", async () => {
  assert.deepEqual(await make(null).go("POST", send("credit_memo")).then((r) => [r.status, /isn't switched on/.test(r.say)]), [503, true]);
  const { store, go } = make([new Error("overloaded")]);
  assert.equal((await go("POST", { paper: { do: "send", pages: [{ name: "a.pdf", data: Buffer.from("hello").toString("base64") }] } })).status, 422);
  assert.equal((await go("POST", { paper: { do: "send", pages: [] } })).status, 422);
  assert.equal((await go("POST", { paper: { do: "send", pages: [{ name: "a.pdf", data: "A".repeat(4_300_001) }] } })).status, 413);
  assert.match((await go("POST", send("credit_memo"))).say, /Try it again/);
  assert.equal(store.logs.find((l) => l.what === "paper_unread").detail.state, "down");
  assert.equal((await go("POST", { paper: { do: "burn", n: 1 } })).status, 422);
  assert.equal(mayInSitting("POST", "https://x/api/owner", send("credit_memo")), false, "a setup sitting sends no paper");
});

test("a figure box brings up a phone's number keys only where they can type what belongs in it", () => {
  const paper = (over) => ({ n: 1, kind: "supplier_bill", state: "asks", way: "bought", seller: "Pell", buyer: "Us", number: "P-1", date: "2026-06-01", total: 500, charges: [{ what: "Discount", cents: 100 }], problems: ["Off."], lines: [{ at: 1, what: "Disc", code: "FD-1", qty: "2", price: "12.50/C", cents: 500 }], ...over });
  const keys = (p, name) => /inputmode="decimal"/.test(papersScreen({ setup: { papers: [p] }, reads: true }).match(new RegExp(`<input name="${name.replaceAll(".", "\\.")}"[^>]*>`))[0]);
  const names = ["total", "line.1.qty", "line.1.amount", "add.1.price", "line.1.price", "charge.1.amount", "add.1.amount", "date", "line.1.code"];
  assert.deepEqual(names.filter((x) => keys(paper(), x)), ["total", "line.1.qty", "line.1.amount", "add.1.price"], "no number keys for a price per hundred, a discount or a date");
  assert.deepEqual(names.filter((x) => keys(paper({ total: -500 }), x)), [], "the number keys have no minus");
});
