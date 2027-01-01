// Today, as the owner who tested it on 2026-12-23 would try it again: what is chased, what is said of a bill, one day and one
// usual everywhere, a year-old file, a price typed wrong, a press made twice, and both answers to a bill that looks billed
// twice. An invented company.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { seatOf } from "./access.js";
import { listsOf } from "./today_lists.js";
import { ontologyOf } from "./ontology.js";
import { readOwn } from "./own.js";
import { ownerView } from "./owner.js";
import { withMarks } from "./order_marks.js";
import { flowCard, flowOf } from "./flow.js";
import { businessScreen } from "./owner_business.js";
import { pane } from "./today_panes.js";
import { softwareAnswer } from "./software.js";
import { pressAnswer } from "./today_press.js";
import { freshState, rowsOf, settle, todayParts, todayScreen } from "./today_screen.js";
import { oldGaps } from "../scripts/trial/old_gaps.mjs";
import { workOf } from "./gap_work.js";
import { gapsOf } from "./map_gaps.js";

const DAY = "2026-06-13", OWNER = seatOf({ role: "owner" }), ME = { id: "owner", name: "Marcus" };
const app = await appOf({ key: "ashgrove", lists: true, slips: true }), START = await app.store.inputs(app.id);
const see = (inputs, day = DAY) => ownerView({ inputs: withMarks({ ...inputs, today: day }), owner: { name: "Marcus", business: "Ashgrove", seat: OWNER }, now: new Date(`${day}T16:00:00Z`) });
const press = (inputs, asked, o = {}) => pressAnswer(withMarks(inputs), asked, { day: DAY, seat: OWNER, me: ME, ...o });
const kept = (inputs, r) => { assert.equal(r.say, undefined, r.say); return { ...inputs, setup: r.setup }; };
const plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
/** What the kept code still works out of their files, off every screen since 2026-12-31 (docs/build/GAPS.md). */
const found = (inputs, day = DAY) => oldGaps(inputs, { day });
const FIRST = found(START), SEEN = see(START), O = ontologyOf(withMarks({ ...START, today: DAY })), gap = (v, kind) => [...v.gaps, ...v.rest].find((g) => g.kind === kind);
const drawn = (v, id, st = freshState(), o = {}) => pane([...v.gaps, ...v.rest, ...v.away].find((g) => g.id === id), { ...st, open: id, notes: st.notes ?? {}, prices: st.prices ?? {}, off: st.off ?? {} }, { today: DAY, owner: true, ...o });
const noteOf = (html) => /<textarea[^>]*data-td-note[^>]*>([\s\S]*?)<\/textarea>/.exec(html)?.[1] ?? null;

test("none of it is on the owner's Today, in any folder, and no list of theirs carries a note to chase with", () => {
  assert.ok(FIRST.gaps.length > 5, "there is plenty it could say, or this proves nothing"); assert.equal(SEEN.gaps, undefined); assert.equal(SEEN.away, undefined);
  const st = settle(SEEN, freshState()), html = plain(todayScreen(SEEN, st, { cards: {}, names: {}, files: "" }));
  for (const g of [...FIRST.gaps, ...FIRST.rest]) { assert.ok(!html.includes(g.title), g.title); assert.ok(!rowsOf(SEEN, st).some((r) => r.id === g.id), g.id); }
});

test("the chase note holds only what is past its day, on every customer: what is still to come stands apart, unticked", () => {
  let some = 0, credited = 0;
  for (const c of O.things("customer")) {
    const inp = { ...START, own: [readOwn({ recipe: "late_invoices", inputs: { by: "customer" }, name: "Who owes", asked: "who owes me", every: "day" }, { rows: START.rows }).own] };
    const open = O.linked(c, "places").filter((o) => o.open && o.total_usd > 0), late = open.filter((o) => o.due && o.due < O.dueTo);
    if (!late.length || some >= 18) continue;
    some += 1;
    const row = (inp.rowsOfList ??= listsOf(inp, { ont: O, seat: OWNER, asOf: O.asOf, today: DAY })[0].rows).find((r) => r.on.key === c._key); assert.ok(row, c._title); assert.equal(row.work, undefined, "their list shows the customer, and no note to chase with");
    const g = gapsOf({ inputs: withMarks({ ...inp, today: DAY }), ont: O, asOf: O.asOf, today: DAY, all: true }).find((x) => x.kind === "unpaid" && x.on.key === c._key); if (!g) continue;
    const w = workOf(g, { inputs: inp, ont: O, person: "Marcus", business: "Ashgrove" });
    assert.deepEqual(w.invoices.map((i) => i.key).sort(), late.map((o) => o._key).sort(), c._title);
    assert.deepEqual((w.later ?? []).map((i) => i.key).sort(), open.filter((o) => !late.includes(o)).map((o) => o._key).sort(), c._title);
    const unused = O.linked(c, "places", { back: true }).filter((o) => o.open && o.left_usd < 0).reduce((t, o) => t - o.left_usd, 0);
    credited += unused > 0 ? 1 : 0;
    assert.equal(Math.round(g.worth * 100), Math.round((late.reduce((t, o) => t + o.left_usd, 0) - unused) * 100), "worth is what is past due, less the credits they have not used");
    for (const i of w.later) assert.ok(!w.note.body.includes(`Invoice ${i.no},`), `${c._title}: ${i.no} is not due yet`);
  }
  assert.ok(some >= 5, `${some} customers with something past due`);
  assert.ok(credited >= 1, "one of them has a credit to come off it");
});

test("with nothing ticked there is no chase note to send, and it never says invoices are open", () => {
  const g = gap(FIRST, "unpaid"), st = { ...freshState(), off: {} };
  st.off[g.id] = g.work.invoices.map((i) => i.key);
  const html = drawn(FIRST, g.id, st);
  assert.equal(noteOf(html), null);
  assert.doesNotMatch(html, /data-td-mail/);
  assert.match(plain(html), /Tick an invoice above to put it in the note/);
});

test("the note about a bill there twice doesn't say how many deliveries came until the owner has", () => {
  const g = gap(FIRST, "billed_twice");
  assert.doesNotMatch(g.work.note.body, /We had one delivery/);
  const after = kept(START, press(START, { gap: g.id, do: "wrong" })), h = found(after).away.find((x) => x.id === g.id);
  assert.match(h.work.note.body, /We had one delivery, so we'll pay it once/);
});

test("nobody is told an order was billed for unless bills cover it past what the supplier's other orders account for", () => {
  const g = FIRST.gaps.find((x) => x.title.startsWith("PO-1437"));
  assert.ok(g, "the order that never came is on Today");
  assert.doesNotMatch(g.says, /billed for/, "no bill is for PO-1437");
  // a bill for all that was on it, over what every other order was billed for, and it is said
  const lines = START.pos.filter((p) => p.po === "PO-1437"), at = START.bills.length + 5000;
  const billed = { ...START, bills: [...START.bills, ...lines.map((p, i) => ({ ...START.bills[0], line: at + i, supplier: p.supplier, what: p.what, code: p.code, qty: p.qty * 3, unitCents: 1000, cents: 3000 * p.qty, when: "2026-06-01", bill: "B-9999", credit: false }))] };
  const again = found({ ...billed, pos: billed.pos.map((p) => (p.po === "PO-1437" ? { ...p, qty: p.qty * 50 } : p)) }).gaps.find((x) => /PO-1437/.test(x.title));
  if (again) assert.doesNotMatch(again.says, /billed for all of it/, "a bill for less than what still waits is not all of it");
});

test("one customer has one usual and one day counted from, on Today, on the map, in the list and in the words", () => {
  const g = gap(FIRST, "unpaid"), c = O.get("customer", g.on.key), days = (iso) => Math.round((Date.parse(O.asOf) - Date.parse(iso)) / 864e5);
  assert.equal(g.pic[0][2], c.days_to_pay); assert.equal(g.work.usual, c.days_to_pay);
  const old = g.work.invoices[0];
  assert.equal(old.days, days(old.day)); assert.equal(g.pic[1][2], old.days); assert.equal(old.late, Math.round((Date.parse(O.dueTo) - Date.parse(old.due)) / 864e5));
  assert.equal(O.get("order", old.key).days_past_due, old.late, "the Past due list's own figure");
  const flow = flowOf(O, { thing: "customer", key: c._key }).find((s) => s.step === "paid");
  assert.equal(flow.usual, c.days_to_pay); assert.equal(flow.end, O.asOf); assert.equal(flow.stuck[0].days, old.days);
  assert.match(plain(flowCard(O, { thing: "customer", key: c._key })), new RegExp(`usually ${c.days_to_pay} days`));
  assert.match(plain(businessScreen(START, { thing: "customer", key: c._key })), new RegExp(`${c.days_to_pay} days`));
  const po = gap(FIRST, "not_arrived");
  assert.equal(po.work.waited, days(po.work.ordered)); assert.equal(po.pic[1][2], po.work.waited);
});

test("a file from last year says its year on every day, is said to be old, and offers no note before that is said", () => {
  const seen = see(START, "2027-06-10"), v = found(START, "2027-06-10"), old = { today: "2027-06-10", stale: seen.stale }, st = settle(seen, freshState()), html = todayScreen(seen, st, { cards: {}, names: {}, files: "<button>Send a newer file</button>" });
  assert.match(plain(html), /Your files stop on Jun 5, 2026, 370 days ago/);
  for (const g of v.gaps.filter((x) => x.work?.note)) {
    const pressed = drawn(v, g.id, freshState(), old), any = freshState();
    assert.equal(noteOf(pressed), null, g.title);
    any.anyway = { [g.id]: true };
    assert.ok(noteOf(drawn(v, g.id, any, old)), g.title);
  }
  // every month and day on it carries its year, but the months of a year drawn side by side
  const words = [plain(html), ...v.gaps.map((g) => `${g.says} ${g.before ?? ""} ${g.work?.note?.body ?? ""}`)].join(" ");
  for (const m of words.matchAll(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?) \d{1,2}\b(?!, \d{4})/g)) if (!/\d+ days/.test(words.slice(m.index, m.index + 1))) assert.fail(words.slice(Math.max(0, m.index - 60), m.index + 40));
  // eight days behind is how this business sends files: nothing is said
  assert.equal(SEEN.stale, undefined);
  assert.doesNotMatch(todayScreen(SEEN, settle(SEEN, freshState()), { cards: {}, names: {}, files: "" }), /Your files stop on/);
});

test("a price that isn't one is refused in a plain sentence, by the box and by the press that keeps it", async () => {
  const { readPrice } = await import("./price_box.js"), g = gap(FIRST, "cost_up"), p = g.work.items[0];
  for (const bad of ["0", "-5", "abc", "", "26,50", "$", "1.2.3", 0, -5]) {
    assert.ok(readPrice(bad, p.sell).say, `${bad}`);
    assert.ok(press(START, { gap: g.id, do: "price", prices: [{ key: p.key, price: bad }] }).say, `${bad}`);
  }
  for (const [typed, price] of [["28.5", 28.5], ["$28.50", 28.5], ["28", 28]]) assert.deepEqual(readPrice(typed, p.sell), { price });
  assert.deepEqual(readPrice("1,250.00", 1000), { price: 1250 });
  // ten times away is asked about, and kept only on a yes
  const far = readPrice("2650", 25.75);
  assert.ok(far.far && far.say.includes("$2,650.00") && far.say.includes("$25.75"));
  assert.ok(press(START, { gap: g.id, do: "price", prices: [{ key: p.key, price: p.sell * 100 }] }).say);
  kept(START, press(START, { gap: g.id, do: "price", prices: [{ key: p.key, price: Math.round(p.sell * 100), sure: true }] }));
  // the box keeps what was typed, says what is wrong, and can't be used
  const st = freshState(); st.typed = { [g.id]: { [p.key]: "26,50" } };
  const html = drawn(FIRST, g.id, st);
  assert.match(html, /value="26,50"/); assert.match(plain(html), /Use a point for the cents: 26\.50/); assert.match(html, /data-td-use disabled/);
});

test("both deliveries are right, and a price is right: each is under Handled and every one can be undone", () => {
  for (const [kind, said] of [["billed_twice", /Both are right/], ["far_off", /\$6\.10 is right/]]) {
    const g = gap(FIRST, kind), r = press(START, { gap: g.id, do: "fine" }), after = kept(START, r), v = found(after), h = v.away.find((x) => x.id === g.id);
    assert.ok(h, `${kind} is under Handled`); assert.match(h.said, said); assert.equal(h.state, "handled");
    assert.ok(![...v.gaps, ...v.rest].some((x) => x.id === g.id));
    assert.match(drawn(v, g.id), /data-td-undo/);
    const back = kept(after, press(after, { gap: g.id, do: "undo" }));
    assert.deepEqual(back.setup.right ?? [], START.setup.right ?? []);
    assert.ok([...found(back).gaps, ...found(back).rest].some((x) => x.id === g.id), "open again");
  }
});

test("a new price is kept, and no price sheet is offered to print", () => {
  const g = gap(FIRST, "cost_up"), done = kept(START, press(START, { gap: g.id, do: "done" })), set = kept(START, press(START, { gap: g.id, do: "price", prices: [{ key: g.work.items[0].key, price: 28.5 }] }));
  assert.doesNotMatch(drawn(found(done), g.id), /Print your new prices/);
  assert.match(plain(drawn(found(set), g.id)), /28\.50/);
  assert.doesNotMatch(drawn(found(set), g.id), /Print your new prices|price sheet/i);
});

test("Today says how many stand on it, and every one of them is there", () => {
  const st = settle(SEEN, freshState()), parts = todayParts(SEEN, st, { cards: {}, names: {}, files: "" }), n = Number(/data-td-folder="open"[^>]*><span>Today<\/span>(?:<b>([\d,]+)<\/b>)?/.exec(parts.left)[1] ?? 0);
  assert.equal(n, rowsOf(SEEN, st).length + (SEEN.needs?.total ?? 0));
  assert.doesNotMatch(plain(parts.middle), /Show all/);
});

test("an empty Today says nothing about pressing a row that isn't there", () => {
  const v = { ...SEEN, missing: { ...SEEN.missing, gaps: [], said: [] } };
  assert.doesNotMatch(plain(todayParts(v, settle(v, freshState()), { cards: {}, names: {}, files: "" }).right), /Press a row/);
});

test("a list the owner built opens on Today: a customer, an item, a supplier and an order each with its own figures and the way to its page, and no chasing", () => {
  const lists = [["customer", ["account", "last_order"]], ["item", ["item", "last_price_usd"]], ["supplier", ["supplier", "spend_usd"]], ["order", ["order", "account", "total_usd"]]];
  for (const [kind, show] of lists) {
    const own = { name: `My ${kind}s`, asked: kind, every: "day", tool: { name: `My ${kind}s`, of: kind, blocks: [{ id: "t", block: "table", show }] } };
    const { own: read, say } = readOwn(own, { rows: START.rows });
    assert.ok(read, `${kind}: ${say}`);
    const v = see({ ...START, own: [read] }), l = v.lists.find((x) => x.name === read.name), r = l.rows[0], page = todayParts(v, { ...freshState(), folder: `list:${read.name}`, open: `${read.name}|${r.key}` }, { cards: {}, names: {}, files: "" });
    assert.ok(l.rows.length > 0 && l.rows.every((x) => x.work === undefined && x.gap === undefined), kind);
    assert.ok(page.right.includes(r.href.replace(/&/g, "&amp;")), `${kind}: the way to its page`); assert.match(page.right, /<dl class="td-dl">/, `${kind}: its figures`);
    assert.doesNotMatch(page.right, /data-td-note|data-td-later|data-td-mail|What did they say/, kind);
  }
});

test("New is said of the few that came, never of most of a list", () => {
  // the last look told: one name nobody had seen, then all of them
  const inputs = { ...START, own: [readOwn({ recipe: "late_invoices", inputs: { by: "customer" }, name: "Who owes", asked: "who owes me", every: "day" }, { rows: START.rows }).own] };
  const said = (isNew) => listsOf(inputs, { ont: O, seat: OWNER, asOf: O.asOf, today: DAY, news: () => isNew })[0].rows, all = said(() => false), one = all[1].who;
  assert.ok(all.length > 3);
  assert.deepEqual(said((who) => who === one).filter((r) => r.fresh).map((r) => r.who), [one]);
  assert.equal(said(() => true).filter((r) => r.fresh).length, 0, "all of them new says nothing");
  for (const l of SEEN.lists) { const n = l.rows.filter((r) => r.fresh).length; assert.ok(n * 2 <= l.rows.length, `${l.name}: ${n} of ${l.rows.length}`); }
});

test("the same press sent twice is kept once, and one whose answer was lost can be asked about", async () => {
  const live = await appOf({ key: "ashgrove", lists: true, slips: true }), cookie = ((await live.fetch(new Request("http://127.0.0.1/"))).headers.get("set-cookie") ?? "").split(";")[0];
  const post = async (body) => { const r = await live.fetch(new Request("http://127.0.0.1/api/owner", { method: "POST", headers: { cookie, "content-type": "application/json", origin: "http://127.0.0.1", "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) })); return { status: r.status, data: await r.json() }; };
  // one still open on a screen drawn before 2026-12-31: the press is kept once all the same
  const g = gap(found(await live.store.inputs(live.id)), "quiet"), body = { press: { gap: g.id, do: "heard", said: "slow" }, once: "press-0001-aaaa" };
  assert.equal((await post({ stands: "press-0001-aaaa" })).data.kept, false);
  const one = await post(body); assert.equal(one.status, 200, JSON.stringify(one.data).slice(0, 200));
  assert.equal((await post({ stands: "press-0001-aaaa" })).data.kept, true);
  const two = await post(body); assert.equal(two.status, 200); assert.match(two.data.said, /kept the first time/);
  const setup = (await live.store.inputs(live.id)).setup;
  assert.equal(setup.handled.length, 1); assert.equal(setup.handled[0].prev, undefined, "one press, one answer");
  assert.equal(setup.entered.answer.length, 1);
});
test("a step in their software whose answer was lost can still be taken back: what stands brings the way back with it", async () => {
  const live = await appOf({ key: "ashgrove", lists: true, slips: true }), cookie = ((await live.fetch(new Request("http://127.0.0.1/"))).headers.get("set-cookie") ?? "").split(";")[0];
  const post = async (body) => { const r = await live.fetch(new Request("http://127.0.0.1/api/owner", { method: "POST", headers: { cookie, "content-type": "application/json", origin: "http://127.0.0.1", "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) })); return { status: r.status, data: await r.json() }; };
  const view = (await (await live.fetch(new Request("http://127.0.0.1/api/owner", { headers: { cookie } }))).json()).view, today = view.calendar, day = (n) => new Date(Date.parse(today) + n * 864e5).toISOString().slice(0, 10);
  // software kept from before their own LLM built it: it still works, and its presses are still taken back
  const was = await live.store.inputs(live.id), on = softwareAnswer(was, { do: "on", words: "I want to see which job runs on which press and when", answers: { start: "none", places: "Press 1, Press 2" } }, { at: `${today}T16:00:00Z`, day: today, seat: OWNER, me: ME }); assert.equal(on.say, undefined, on.say);
  await live.store.putInput(live.id, "setup", { rows: on.setup, at: `${today}T16:00:00Z` });
  const id = (await live.store.inputs(live.id)).setup.apps[0].id;
  assert.equal((await post({ software: { do: "rows", id, lines: [{ shop_job: "1046", customer: "Kestrel Machine", press: "Press 2", run_day: day(-3), hours: "5", due: day(-1) }], today } })).status, 200);
  const now = (await post({ stands: "nothing-0001" })).data.view, row = rowsOf(now, { ...freshState(), folder: `app:${id}` })[0], once = "press-0009-aaaa";
  const where = async () => JSON.stringify(((await live.store.inputs(live.id)).setup.entered ?? {}).shop_job?.map(({ log: _l, ...x }) => x));
  const before = await where();
  const step = await post({ software: { ...row.acts[0].body.software, today }, once });
  assert.equal(step.status, 200); assert.ok(step.data.undo); assert.notEqual(await where(), before);
  const lost = (await post({ stands: once })).data;
  assert.equal(lost.kept, true); assert.deepEqual(lost.undo, step.data.undo);
  assert.equal((await post({ software: { ...lost.undo, today } })).status, 200); assert.equal(await where(), before);
  // and where there is no way back, no Undo is drawn
  const did = (undo) => pane({ ...row, done: { said: "Kept", state: "handled", undo } }, freshState(), { today });
  assert.match(did({ software: {} }), /data-td-undo/); assert.doesNotMatch(did(null), /data-td-undo/);
});
test("one said to be right, in or canceled isn't raised again, so it shows no day it comes back; every other shows its day", () => {
  const all = (v) => [...v.gaps, ...v.rest], after = (kind, asked) => { const g = all(FIRST).find((x) => x.kind === kind), j = kept(START, press(START, { gap: g.id, ...asked })); return { g, j, html: drawn(found(j), g.id) }; };
  for (const [kind, asked] of [["billed_twice", { do: "fine" }], ["not_arrived", { do: "came" }], ["not_arrived", { do: "canceled" }]]) {
    const { g, j, html } = after(kind, asked);
    assert.doesNotMatch(html, /Back here/, `${kind} ${asked.do}`); assert.match(html, /data-td-undo/);
    // and that is true: with its rest over it still isn't there
    assert.ok(!all(found({ ...j, setup: { ...j.setup, handled: [] } })).some((x) => x.id === g.id), `${kind} is raised again`);
  }
  assert.match(after("quiet", { do: "heard", said: "slow" }).html, /Back here/);
  assert.match(after("quiet", { do: "done" }).html, /Back here/);
});

test("what is not past due in the files is said up to the day they reach, never as not due yet today", () => {
  const some = FIRST.gaps.concat(FIRST.rest).filter((g) => g.kind === "unpaid" && g.work?.later?.length);
  assert.ok(some.length);
  for (const g of some) { const html = drawn(FIRST, g.id); assert.doesNotMatch(html, /Not due yet/); assert.match(html, /Not past due yet, and not in the note/); }
});

test("a row says what it is about before what Hubris was unsure of on the way to it", () => {
  const row = FIRST.gaps.find((g) => g.kind === "quiet"), html = pane({ ...row, pane: row.kind, name: row.on.title, doubts: [{ key: "wire", text: "Wire fee is read as something you sell." }] }, freshState(), { owner: true });
  assert.ok(html.indexOf(row.says.slice(0, 20)) > 0 && html.indexOf(row.says.slice(0, 20)) < html.indexOf("Wire fee is read"));
});
