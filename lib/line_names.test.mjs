// The one short list of names on their invoices an owner is asked about (lib/line_names.js): who is asked, what the figures
// that rest on a name say until then, what an answer changes, and money owed with credits off it (lib/past_due.js). On the
// invented shop with discounts by the unit, money down, and credits bigger than what is owed (lib/charges_company.mjs).
import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryStore } from "./agent_store.js";
import { ask } from "./ask.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { importBills } from "./bill_import.js";
import { chargesCompany } from "./charges_company.mjs";
import { dayLong } from "./day_said.js";
import { handleOwner } from "./owner_route.js";
import { workOf } from "./gap_work.js";
import { importInvoices } from "./importer.js";
import { daysWait, doubtNotes, MOST_ASKED, namesAnswer, namesAsked, namesForm, namesOn, namesScreen, readsIn } from "./line_names.js";
import { doubted, everyGap } from "./map_gaps.js";
import { saysTheirDay } from "./mcp/drafts.js";
import { ontologyOf } from "./ontology.js";
import { businessParams, businessScreen } from "./owner_business.js";
import { creditsOff, owedBy } from "./past_due.js";
import { thingTop } from "./thing_top.js";
import { gapOn } from "./today_press.js";
import { fold } from "./trade_words.js";

const C = chargesCompany({ shop: "terms", bills: false }), ROWS = importInvoices(C.csv).rows, AT = "2026-10-30T12:00:00.000Z", SEAT = { full: true, costs: true, prices: true };
const inputs = (line_names) => ({ rows: ROWS, setup: { steps: { opened_at: AT }, ...(line_names ? { line_names } : {}) } });
const BEFORE = ontologyOf(inputs(), C.asOf), key = (ont, who) => ont.things("customer").find((c) => c.account === who)._key;
const plain = (html) => String(html).replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
const page = (ont, who, how = {}) => thingTop(ont, ont, "customer", key(ont, who), how), said = (words, ont, x = inputs()) => { const a = ask(words, { inputs: x, ont, today: C.asOf, seat: SEAT }); return { ...a, text: [a.say ?? []].flat().map((p) => (typeof p === "string" ? p : p.t)).join("") }; };

test("credits come off what is past due, the oldest first, and past due is never more than what they owe", () => {
  const a = { due: "2026-01-02", left: 5000 }, b = { due: "2026-01-01", left: 3000 };
  assert.deepEqual([...creditsOff([a, b], 4000).entries()].map(([x, left]) => [x.due, left]), [["2026-01-01", 0], ["2026-01-02", 4000]]);
  assert.deepEqual([...creditsOff([a, b], 0).values()], [3000, 5000]);
  for (const c of BEFORE.things("customer")) {
    const o = owedBy(BEFORE, c._key), late = o.late.reduce((t, x) => t + x.left_usd, 0);
    assert.ok(late <= Math.max(0, o.owes) + 0.001, `${c.account}: ${late} past due of ${o.owes}`);
  }
});

test("a customer you owe is never chased: not on their page, not on Today, not in who owes you, but said apart there", () => {
  for (const who of ["Over Credit Farm", "Even Credit Farm"]) {
    assert.deepEqual(owedBy(BEFORE, key(BEFORE, who)).late, [], who);
    assert.doesNotMatch(plain(page(BEFORE, who)), /behind on paying/i, who);
    assert.ok(!everyGap({ inputs: inputs(), ont: BEFORE }).list.some((g) => g.on?.key === key(BEFORE, who) && /late|owe/.test(g.kind)), who);
  }
  for (const words of ["who owes me money", "who owes us past due"]) {
    const a = said(words, BEFORE);
    assert.equal(a.state, "answer", words);
    assert.ok(!a.rows.some((r) => /^(Over|Even) Credit Farm$/.test(r.title)), words);
    assert.ok(a.rows.some((r) => r.title === "Part Credit Farm"), words);
  }
  assert.match(JSON.stringify(said("who owes me money", BEFORE)), /Not in it: you owe [^"]*Over Credit Farm/);
});

test("a figure that rests on a name in doubt says so where it shows, with a way to answer only for who may", () => {
  const html = page(BEFORE, "Wired Late Motel", { may: true });
  assert.match(plain(html), /“Bank wire” is read as something you sell, so an invoice for it alone counts as an order\./);
  assert.match(html, /data-doubt.*#business\?names=wir"/s);
  assert.doesNotMatch(page(BEFORE, "Wired Late Motel", { may: false }), /names=/, "nobody else is sent to answer it");
  assert.doesNotMatch(page(BEFORE, "Garth Gym", { may: true }), /data-doubt/, "and a customer it does not touch says nothing");
  assert.ok(said("when did Wired Late Motel last order", BEFORE).doubts.length > 0);
  assert.ok(!said("when did Garth Gym last order", BEFORE).doubts?.length);
  assert.ok(doubtNotes(BEFORE, { orders: true, back: true, sold: true }).length <= 3, "a list says a few, not all");
});

test("a list of what is owed rests on no name, and one of who ordered does", () => {
  assert.equal(readsIn({ where: [{ property: "past_due_usd", op: ">", value: 0 }], of: "customer" }).orders, false);
  assert.equal(readsIn({ of: "customer", columns: [{ property: "last_order" }] }).last, true, "by the day of the last order");
  assert.equal(readsIn({ of: "customer", where: [{ property: "orders", op: ">=", value: 2 }] }).orders, true, "or by how many there are");
  assert.equal(readsIn({ of: "return" }).back, true);
});

test("the list is short, the most money first, our reading chosen, and one press sends every row", () => {
  const names = BEFORE.doubts.names, html = namesForm(names), money = names.map((g) => Math.abs(g.cents));
  assert.ok(names.length > 0 && names.length <= MOST_ASKED);
  assert.deepEqual(money, [...money].sort((a, b) => b - a));
  assert.equal((html.match(/<select /g) ?? []).length, names.length);
  assert.equal((html.match(/<button/g) ?? []).length, 1);
  for (const g of names) assert.match(html, new RegExp(`name="${g.key.replace(/[^\w ]/g, ".")}"[^]*?value="${g.as}" selected`), g.what);
  assert.match(html, /Something we sell[^]*A fee or freight[^]*Money off[^]*A deposit/);
  assert.deepEqual(namesAsked([{ key: "a", what: "A", as: "fee", on: 1, cents: 5, sure: true, asks: false }]), []);
});

test("an answer decides everywhere, is not asked again, and is changed later from the item's own page", () => {
  const names = BEFORE.doubts.names, wire = names.find((g) => g.what === "Bank wire");
  const r = namesAnswer(inputs(), BEFORE, { [wire.key]: "fee" }, AT), x = { ...inputs(), setup: r.setup(inputs().setup) }, after = ontologyOf(x, C.asOf);
  assert.match(r.said, /^Kept\. Bank wire counts as a fee or freight everywhere now\.$/);
  assert.deepEqual(after.doubts.names.map((g) => g.key), names.filter((g) => g !== wire).map((g) => g.key), "the others still wait");
  const last = (ont) => ont.get("customer", key(ont, "Wired Late Motel")).last_order;
  assert.ok(last(after) < last(BEFORE));
  assert.doesNotMatch(page(after, "Wired Late Motel", { may: true }), /data-doubt/);
  // the item's page still has it, with the answer chosen
  assert.match(namesScreen(after, wire.key), /What is Bank wire\?[^]*value="fee" selected/);
  // a new name on a later file is the only one asked about
  const all = Object.fromEntries(names.map((g) => [g.key, { as: g.as, at: AT }])), last1 = ROWS.at(-1);
  const more = { rows: [...ROWS, { ...last1, line: last1.line + 1, who: "Wired Late Motel", what: "Wire return charge", code: "WRC", invoice: "9901", qty: 1, unitCents: 3500, cents: 3500, when: C.asOf, due: C.asOf, paid: null }], setup: { line_names: all } };
  assert.ok(ontologyOf({ rows: ROWS, setup: { line_names: all } }, C.asOf).doubts.names.length === 0);
  assert.ok(ontologyOf(more, C.asOf).doubts.names.every((g) => /wire return/i.test(g.what)));
});

test("a name billed in numbers is asked about for what it changes, not for how many: crates, kegs and miles", () => {
  const plainShop = importInvoices(chargesCompany({ shop: "goods", bills: false }).csv).rows, at = plainShop.at(-1), day = (n) => new Date(Date.parse(at.when) - n * 864e5).toISOString().slice(0, 10);
  const who = at.who, lines = [["Milk crates, returnable", 24, 300, 3], ["Milk crates, returnable", -24, 300, 1], ["Extra miles", 17, 150, 2]];
  const rows = [...plainShop, ...lines.map(([what, qty, unitCents, ago], i) => ({ ...at, line: at.line + 1 + i, who, what, code: null, invoice: `N-${i}`, qty, unitCents, cents: qty * unitCents, when: day(ago), due: day(ago), paid: null }))];
  const read = (line_names) => ontologyOf({ rows, setup: { steps: { opened_at: AT }, ...(line_names ? { line_names } : {}) } }, C.asOf), one = (ont) => ont.things("customer").find((c) => c.account === who), was = ontologyOf({ rows: plainShop, setup: {} }, C.asOf);
  const before = read(), names = before.doubts.names;
  for (const what of ["Milk crates, returnable", "Extra miles"]) assert.ok(names.some((g) => g.what === what), `${what} is asked about`);
  assert.ok(was.doubts.names.length <= MOST_ASKED, "the same shop without them, with no supplier's bills to prove its goods, is asked five at most");
  assert.deepEqual(ontologyOf({ rows: plainShop, bills: importBills(chargesCompany({ shop: "goods" }).billsCsv).rows, setup: {} }, C.asOf).doubts.names, [], "and nothing once a supplier bills it for them");
  // answered as what they are, every figure is what it was without them
  const said = Object.fromEntries(names.map((g) => [g.key, { as: g.what === "Extra miles" ? "fee" : "deposit", at: AT }])), after = one(read(said)), want = one(was);
  assert.deepEqual([after.last_order, after.orders, after.returned_usd ?? 0], [want.last_order, want.orders, want.returned_usd ?? 0]);
});

test("a screen has one note with one way to answer, says how many more wait and no more than that, and none on past due", () => {
  const html = page(BEFORE, "Wired Late Motel", { may: true });
  assert.equal((html.match(/data-doubt/g) ?? []).length, 1);
  assert.equal((html.match(/#business\?names=/g) ?? []).length, 1);
  const notes = doubtNotes(BEFORE, { orders: true, back: true, sold: true }), more = /^(\d+) more names? here waits? for you to say what (?:it is|they are)\.$/.exec(notes.at(-1)?.text ?? "");
  assert.doesNotMatch(notes.map((x) => x.text).join(" "), /read the same way/);
  if (more) assert.ok(Number(more[1]) + notes.length - 1 <= BEFORE.doubts.names.length, "never more than there are");
  assert.equal(doubtNotes(BEFORE, readsIn({ where: [{ property: "past_due_usd", op: ">", value: 0 }], of: "customer" })).length, 0);
});

test("a fee or a deposit that several customers pay at one price is asked about, and its note is on every day it could move", () => {
  const plainShop = importInvoices(chargesCompany({ shop: "goods" }).csv).rows, bills = importBills(chargesCompany({ shop: "goods" }).billsCsv).rows, end = plainShop.reduce((d, r) => (r.when > d ? r.when : d), "");
  const papers = [...Map.groupBy(plainShop.filter((r) => r.invoice && r.cents > 0 && /slide|hinge|pull/i.test(r.what)), (r) => `${r.who}|${r.invoice}`).values()], firms = [...new Set(papers.map((p) => p[0].who))].slice(0, 5), quiet = "Kestrel Quarry";
  const made = (at, what, qty, unitCents, i, more = {}) => ({ ...at, line: 90000 + i, what, code: null, qty, unitCents, cents: qty * unitCents, ...more });
  for (const [what, unitCents, is, by] of [["Airpots out", 4500, "deposit", (i) => 1 + (i % 2)], ["Edges rounded", 125, "fee", (i) => 9 + i], ["Box and tape", 400, "fee", () => 1]]) {
    // it rides on two bills of each of five customers, and is once all that a sixth was billed for, long after they last ordered
    const rides = firms.flatMap((who) => papers.filter((p) => p[0].who === who).slice(0, 2)).map((p, i) => made(p[0], what, by(i), unitCents, i)), day = (ago) => new Date(Date.parse(end) - ago * 864e5).toISOString().slice(0, 10), good = papers[0][0];
    const own = [...[...Array(8)].map((_, i) => made(good, good.what, 4, good.unitCents, 100 + i, { code: good.code, who: quiet, invoice: `K-${i}`, when: day(100 + i * 25), due: day(70 + i * 25), paid: day(75 + i * 25) })), made(good, what, by(1), unitCents, 200, { who: quiet, invoice: "K-90", when: day(3), due: day(3), paid: null })];
    const ont = (line_names) => ontologyOf({ rows: [...plainShop, ...rides, ...own], bills, setup: line_names ? { line_names } : {} }, end), before = ont(), asked = before.doubts.names;
    assert.deepEqual(asked.map((g) => g.what), [what], "it is asked about, and nothing else is");
    assert.match(page(before, quiet, { may: true }), /data-doubt/, `${what}: their page says what the day rests on`);
    const after = ont({ [asked[0].key]: { as: is, at: AT } }), c = after.things("customer").find((x) => x.account === quiet);
    assert.deepEqual([c.last_order, c.orders], [day(100), 8], `${what}: once it is said, the day and the count are so`);
    assert.doesNotMatch(page(after, quiet, { may: true }), /data-doubt/);
  }
});

test("a row on Today says what their page does, and nothing written for a customer names a day that may be another", () => {
  const shop = chargesCompany({ shop: "riders" }), before = { rows: importInvoices(shop.csv).rows, bills: importBills(shop.billsCsv).rows, setup: {} }, ont = ontologyOf(before, shop.asOf);
  let inDoubt = 0;
  for (const c of ont.things("customer")) {
    const noted = /data-doubt/.test(thingTop(ont, ont, "customer", c._key, { may: true })), day = dayLong(c.last_order, shop.asOf);
    for (const g of ["quiet", "talk"].map((k) => gapOn(ont, k, { kind: "customer", key: c._key })).filter(Boolean)) {
      if (noted) assert.ok(g.doubts?.length, `${c.account}: Today's row has the note too`);
      assert.equal(workOf(g, { inputs: before, ont, person: "Sam", business: "A business" })?.note, undefined, "and we write them none");
    }
    if (daysWait(ont, c._key)) { inDoubt++; assert.ok(noted && saysTheirDay(`Hi, you last ordered on ${day}.`, c.account, before), "nor may their own LLM keep one that names the day"); }
  }
  assert.ok(inDoubt > 0, `${inDoubt} in doubt`);
});

test("two small things on a bill of their own, unlike anything sold before, are an order until the owner says not", () => {
  const plainShop = importInvoices(chargesCompany({ shop: "goods", bills: false }).csv).rows, at = plainShop.at(-1);
  const rows = [...plainShop, ...[["Oil", 1000], ["Salt", 400]].map(([what, cents], i) => ({ ...at, line: at.line + 1 + i, who: "New Corner Cafe", what, code: null, invoice: "W-1", qty: 1, unitCents: cents, cents, paid: null }))], ont = ontologyOf({ rows, setup: {} }, at.when);
  assert.equal(ont.things("order").filter((o) => o.account === "New Corner Cafe").length, 1);
  assert.deepEqual(ont.doubts.names.filter((g) => ["Oil", "Salt"].includes(g.what)).map((g) => [g.what, g.as]), [["Oil", "sold"], ["Salt", "sold"]], "and both are asked about");
});

test("nothing is kept for a name that is not on their invoices, or an answer that is not one of the four", () => {
  const [g] = BEFORE.doubts.names;
  for (const set of [null, {}, { "no such name": "fee" }, { [g.key]: "freight" }, { [g.key]: "constructor" }, [g.key]]) assert.ok(namesAnswer(inputs(), BEFORE, set, AT).say, JSON.stringify(set));
});

test("the map says how many names wait and holds nothing back, and only the owner or a manager is asked", () => {
  const x = inputs(), at = (q, seat) => businessScreen(x, businessParams(q), { setup: x.setup, seat });
  assert.match(at("", SEAT), /data-waits="names"/);
  assert.match(at("names=1", SEAT), /data-names-form/);
  assert.doesNotMatch(at("names=1", { full: false, costs: false, prices: true, role: "floor" }), /data-names-form/);
});

test("through the app's one door: kept, logged by name and never by figure, and the screen comes back answered", async () => {
  const people = [{ token: "tok-a", id: "user-a", client_id: "client-a" }];
  const db = { ...fakeDb({ clients: [{ id: "client-a", company_name: "client-a" }], client_users: [{ client_id: "client-a", user_id: "user-a" }] }),
    auth: { async getUser(t) { const p = people.find((y) => y.token === t); return p ? { data: { user: { id: p.id, email: "owner@invented.example" } }, error: null } : { data: { user: null }, error: { message: "bad jwt" } }; } } };
  const store = memoryStore({ clients: { "client-a": { setup: { gaps: [], steps: { opened_at: AT } }, invoices: { name: "sales.csv", rows: ROWS, at: AT } } } });
  const send = async (body, token = "tok-a") => {
    const r = await handleOwner(new Request("https://hubricon.com/api/owner", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) }),
      { env: { SUPABASE_URL: "https://db.invented.example", SUPABASE_SERVICE_ROLE_KEY: "invented" }, db, makeStore: () => store, now: () => new Date(AT) });
    return { status: r.status, ...(await r.json()) };
  };
  const set = Object.fromEntries(BEFORE.doubts.names.map((g) => [g.key, g.what === "Bank wire" ? "fee" : g.as])), r = await send({ names: { set, on: "names=1" } });
  assert.equal(r.status, 200);
  assert.match(r.html, /Nothing waits/);
  assert.equal((await store.inputs("client-a")).setup.line_names[Object.keys(set)[0]].as, Object.values(set)[0]);
  assert.equal(store.logs.filter((l) => l.what === "names_said").length, 1);
  assert.equal((await send({ names: { set: { nope: "fee" } } })).status, 422);
  assert.equal((await send({ names: { set } }, "nobody")).status, 401);
});

// A belt shop whose item names differ only by their sizes, and one whose deposits differ only by the order they are for.
const BELTS = (rows, setup = {}) => ({ rows: rows.map((r, i) => ({ line: i + 2, qty: 1, unitCents: r.cents, ...r })), setup });
const everyWeek = (n, one) => Array.from({ length: n }, (_, i) => one(i, new Date(Date.UTC(2026, 0, 5) + i * 5 * 864e5).toISOString().slice(0, 10)));
const beltShop = (name, code = () => undefined) => ["2 x 20 ft", "3 x 20 ft", "3 x 35 ft"].flatMap((size, k) => everyWeek(20 - k * 4, (i, when) => ({ who: `Mill ${i % 3}`, when, invoice: `${k + 1}${100 + i}`, what: name(size, k), code: code(size, k), cents: 10_000 * (k + 1), qty: 1 + (i % 3) })));

test("names that differ by a size or a code are asked one by one, each with its own invoices and its own money", () => {
  for (const [name, code] of [[(s) => `Conveyor belt ${s}`], [(_, k) => `CVB-${20 + k}-15`], [() => "Conveyor belt", (_, k) => `CVB-${20 + k}-15`]]) {
    const rows = beltShop(name, code), ont = ontologyOf(BELTS(rows), "2026-05-01"), sums = Object.values(Object.groupBy(rows, (r) => r.code ?? r.what)).map((xs) => [xs.length, xs.reduce((t, r) => t + r.cents, 0)]);
    const all = [...ont.doubts.all.values()];
    assert.equal(new Set(all.map((x) => x.key)).size, 3, `${rows[0].code ?? rows[0].what}: three things`);
    for (const x of namesAsked(ont.doubts.all)) assert.ok(sums.some(([n, c]) => n === x.bills && c === x.cents), `${x.what}: ${x.bills}, ${x.cents}`);
  }
  // money down for one order and for the next is one name still
  const deposits = everyWeek(4, (i, when) => ({ who: `Mill ${i}`, when, invoice: `9${i}00`, what: `Deposit on order 48${100 + i}`, cents: 5000 }));
  assert.equal(new Set([...ontologyOf(BELTS([...beltShop((s) => `Conveyor belt ${s}`), ...deposits]), "2026-05-01").doubts.all.values()].filter((x) => /Deposit/.test(x.what)).map((x) => x.key)).size, 1);
});

test("an answer holds when a newer file gives the item its code or its words, and one kept by the shorter name still counts", () => {
  const as = (rows, line_names) => [...ontologyOf(BELTS(rows, { line_names }), "2026-05-01").doubts.all.values()].map((x) => x.answered);
  // kept while the item went by its code alone; then a file gives it a name
  const bare = namesAsked(ontologyOf(BELTS(beltShop((_, k) => `CVB-${20 + k}-15`)), "2026-05-01").doubts.all).map((x) => x.key), all = ["cvb-20-15", "cvb-21-15", "cvb-22-15"];
  for (const k of bare) assert.ok(all.includes(k), k);
  const kept = Object.fromEntries(all.map((k) => [k, { as: "sold", at: AT }]));
  assert.deepEqual(as(beltShop((s) => `Conveyor belt ${s}`, (_, k) => `CVB-${20 + k}-15`), kept), ["sold", "sold", "sold"]);
  // kept while it went by its words; then a file gives it a code
  const words = Object.fromEntries(["2 x 20 ft", "3 x 20 ft", "3 x 35 ft"].map((s) => [`conveyor belt ${s}`, { as: "sold", at: AT }]));
  assert.deepEqual(as(beltShop((s) => `Conveyor belt ${s}`, (_, k) => `CVB-${20 + k}-15`), words), ["sold", "sold", "sold"]);
  // an answer kept before names were told apart by size
  assert.deepEqual(as(beltShop((s) => `Conveyor belt 3/4 ${s}`), { "conveyor belt 2 x 20 ft": { as: "sold", at: AT } }), ["sold", null, null]);
});

test("what they sell is on invoices, never on bills", () => {
  const html = namesForm([{ key: "x", what: "Conveyor belt", as: "sold", bills: 44, cents: 100 }, { key: "y", what: "Pulley", as: "sold", bills: 1, cents: 100 }]);
  assert.match(html, />44 invoices</); assert.match(html, />1 invoice</); assert.doesNotMatch(html, /\bbills?\b/);
});

test("a note stands only by what rests on that name: not by another item they stopped buying, money owed, or an invoice it is not on", () => {
  const who = [...BEFORE.doubts.orders.keys()].find((k) => BEFORE.things("order").some((o) => BEFORE.same("customer", o.account) === k)), wire = [...BEFORE.doubts.orders.get(who)][0], on = { thing: "customer", key: who };
  assert.ok(doubted(BEFORE, { kind: "quiet", on }).doubts.length, "how often they order does");
  assert.deepEqual(doubted(BEFORE, { kind: "dropped", on, keys: ["nothing of the sort"] }), {});
  assert.ok(doubted(BEFORE, { kind: "dropped", on, keys: [wire.id] }).doubts.some((x) => x.text.includes(wire.what)), "an item whose own name is in doubt does");
  for (const kind of ["unpaid", "far_off", "invoiced_twice", "job_late"]) assert.deepEqual(doubted(BEFORE, { kind, on }), {}, kind);
  // and so on Today itself, row by row
  const rows = everyGap({ inputs: inputs(), ont: BEFORE }).list; assert.ok(rows.some((g) => g.kind === "unpaid" && BEFORE.doubts.orders.has(g.on.key)));
  for (const g of rows) assert.deepEqual(g.doubts, doubted(BEFORE, g).doubts, g.title);
  // an invoice: the page and the search box, with the name on it and without
  let had = 0, none = 0;
  for (const o of BEFORE.things("order").filter((x) => BEFORE.same("customer", x.account) === who)) {
    const it = namesOn(BEFORE, [o]).has(fold(wire.what)), html = thingTop(BEFORE, BEFORE, "order", o._key, { may: true }), told = (said(`invoice ${o.order}`, BEFORE).doubts ?? []).some((x) => x.text.includes(wire.what));
    assert.deepEqual([html.includes(`“${wire.what}” is read as`), told], [it, it], o.order); if (it) had += 1; else none += 1;
  }
  assert.ok(had && none, `${had} with it, ${none} without`);
});

test("what the shop's own price list or order board names is something it sells, and nobody is asked: a fee on one still is", () => {
  const rows = beltShop((s) => `Conveyor belt ${s}`, (_, k) => `CVB-${20 + k}-15`), asked = (entered, more = []) => namesAsked(ontologyOf(BELTS([...rows, ...more], { entered }), "2026-05-01").doubts.all).map((x) => x.what);
  const all = asked({}); assert.ok(all.length > 1, "with nothing but the invoices it asks");
  const list = (what) => ({ own_price_on_your_list: [{ item: what, price: 100 }] });
  assert.deepEqual(asked(list("CVB-20-15")), all.filter((w) => w !== "Conveyor belt 2 x 20 ft"), "by its code");
  assert.deepEqual(asked(list("conveyor belt 3 x 20 ft")), all.filter((w) => w !== "Conveyor belt 3 x 20 ft"), "by its words");
  // delivery billed by itself time and again is still asked about, on their list or not
  const trips = everyWeek(20, (i, when) => ({ who: `Mill ${i % 3}`, when, invoice: `9${100 + i}`, what: "Delivery", cents: 9_000, qty: 1 }));
  assert.deepEqual(asked(list("Delivery"), trips), asked({}, trips));
});

test("what is bought by the number and is one of their best sellers is theirs to sell, however few buy it, and one of a thing riding along is still asked about", () => {
  const who = ["Brightwater Pump", "Osprey Lift", "Thistle Marine"], parts = [["LM-1040", "Pump shaft, 1-1/4 x 14", 86], ["LM-1066", "Seal plate, 304 stainless", 58], ["LM-3005", "Pivot pin, 2 x 9", 31], ["LM-3012", "Lift arm bushing", 22], ["LM-1071", "Impeller spacer", 27], ["LM-2031", "Take-up bracket", 39]];
  const rowsOf = (qty) => Array.from({ length: 60 }, (_, i) => { const when = new Date(Date.parse("2026-01-02T00:00:00Z") + i * 4 * 86400000).toISOString().slice(0, 10), head = { who: who[i % 3], when, invoice: `7${400 + i}` }, [code, what, price] = parts[i % parts.length], n = 10 + (i % 8) * 5;
    return [{ ...head, code, what, qty: n, cents: n * price * 100 }, ...(i % 2 && i !== 31 ? [] : [{ ...head, code: "LM-1052", what: "Bearing housing, 6 in", qty: qty(i), cents: qty(i) * 14_200 }])].slice(i === 31 ? 1 : 0); }).flat();
  const asked = (rows) => namesAsked(ontologyOf({ rows, setup: { steps: { opened_at: AT } } }, "2026-09-01").doubts.all).map((x) => x.what);
  assert.ok(!asked(rowsOf((i) => 10 + (i % 7) * 10)).includes("Bearing housing, 6 in"), "bought by the number");
  assert.ok(asked(rowsOf(() => 1)).includes("Bearing housing, 6 in"), "one at a time, with other lines, it is asked");
});
