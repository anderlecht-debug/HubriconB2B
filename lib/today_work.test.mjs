// What an analysis of their files finds is on no screen since 2026-12-31 (docs/build/GAPS.md); its rows are made here from the code that is kept (scripts/trial/old_gaps.mjs).
// Today as a place the owner works (docs/build/HANDS.md): each press, what it changes elsewhere, its undo and who may make it; the lists
// they turned on, on every day of the week; and every figure on a price, worked out again from what the page shows. An invented company.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { oldGaps } from "../scripts/trial/old_gaps.mjs";
import { mayAsk, seatOf } from "./access.js";
import { businessScreen, mapFor } from "./owner_business.js";
import { builtTable } from "./built_table.js";
import { ontologyOf } from "./ontology.js";
import { readOwn } from "./own.js";
import { ownerView } from "./owner.js";
import { withMarks } from "./order_marks.js";
import { ownerPage } from "./owner_page.js";
import { mailOf, pane, priceNow, startOf } from "./today_panes.js";
import { pressAnswer } from "./today_press.js";
import { freshState, rowsOf, settle, todayScreen } from "./today_screen.js";
import { staffView } from "./staff_today.js";

const DAY = "2026-06-10", OWNER = seatOf({ role: "owner" }), ME = { id: "owner", name: "Marcus" };
const app = await appOf({ key: "ashgrove", lists: true, slips: true }), START = await app.store.inputs(app.id);
const shown = (inputs, day = DAY) => ownerView({ inputs: withMarks(inputs), owner: { name: "Marcus", business: "Ashgrove", seat: OWNER }, now: new Date(`${day}T16:00:00Z`) });
/** Today as it is shown, and beside it what the code that is kept finds, which is not on it. */
const see = (inputs, day = DAY) => { const { gaps, rest, away } = oldGaps(inputs, { day, me: ME.id }); return { ...shown(inputs, day), gaps, restGaps: rest, away }; };
const press = (inputs, asked, o = {}) => pressAnswer(withMarks(inputs), asked, { day: DAY, seat: OWNER, me: ME, ...o });
const kept = (inputs, r) => { assert.equal(r.say, undefined, r.say); return { ...inputs, setup: r.setup }; };
const FIRST = see(START), gap = (v, kind) => v.gaps.find((g) => g.kind === kind);
const plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
const figure = (s) => Number(s.replace(/[$,]/g, ""));

test("all seven kinds are found on the invented company, each with its work done, and not one is on Today", () => {
  const v = shown(START); assert.equal(v.gaps, undefined); assert.equal(v.away, undefined);
  assert.deepEqual(rowsOf(v, freshState()).filter((r) => !/^(?:hand:|call-)/.test(r.id)).map((r) => r.id), []);
  assert.deepEqual([...new Set(FIRST.gaps.map((g) => g.kind))].sort(), ["billed_twice", "cost_up", "dropped", "far_off", "not_arrived", "quiet", "unpaid"]);
  for (const g of FIRST.gaps) assert.ok(g.work, g.title);
});

test("gone quiet: what they said waits until its day, shows on that customer, and is not raised again before it", () => {
  const g = gap(FIRST, "quiet"), after = kept(START, press(START, { gap: g.id, do: "heard", said: "coming" })), v = see(after), h = v.away.find((x) => x.id === g.id);
  assert.equal(h.state, "waiting");
  assert.ok(!v.gaps.some((x) => x.id === g.id));
  assert.ok(!see(after, "2026-06-11").gaps.some((x) => x.id === g.id), "the next morning");
  assert.ok(see(after, h.until).gaps.some((x) => x.id === g.id), "on its day");
  const said = ontologyOf(after).things("answer").at(-1);
  assert.equal(said.account, g.on.title); assert.equal(said.said, h.said);
  const slow = see(kept(START, press(START, { gap: g.id, do: "heard", said: "slow" }))).away.find((x) => x.id === g.id);
  assert.deepEqual([slow.state, slow.until], ["handled", "2026-07-08"]);
});

test("cost went up: the new price is on the item, and the row is handled", () => {
  const g = gap(FIRST, "cost_up"), p = g.work.items[0], after = kept(START, press(START, { gap: g.id, do: "price", prices: [{ key: p.key, price: 28.5 }] }));
  assert.equal(ontologyOf(after).get("item", p.key).list_price_usd, 28.5);
  assert.equal(see(after).away.find((x) => x.id === g.id).state, "handled");
});

test("never came: the day given is when it is expected, and one marked in is off what is on order", () => {
  const g = gap(FIRST, "not_arrived"), coming = kept(START, press(START, { gap: g.id, do: "coming", day: "2026-06-22" })), v = see(coming);
  const lines = (i) => g.keys == null ? ontologyOf(withMarks(i)).things("purchase_order").filter((l) => l.po === g.work.no) : [];
  assert.ok(lines(coming).length && lines(coming).every((l) => l.expected === "2026-06-22"));
  assert.equal(v.away.find((x) => x.id === g.id).until, "2026-06-23");
  assert.ok(lines(kept(START, press(START, { gap: g.id, do: "came" }))).every((l) => !l.open));
  assert.match(press(START, { gap: g.id, do: "coming", day: "2026-06-01" }).say, /after/);
});

test("billed twice and a wrong price: kept on that supplier or customer until put right, and never raised again after", () => {
  for (const [kind, on, action] of [["billed_twice", "supplier", "dispute_bill"], ["far_off", "customer", "fix_invoice"]]) {
    const g = gap(FIRST, kind), r = press(START, { gap: g.id, do: "wrong" }), after = kept(START, r), row = see(after).away.find((x) => x.id === g.id), ont = ontologyOf(after);
    assert.equal(r.logs[0].detail.action, action);
    assert.deepEqual([row.state, row.until], ["waiting", "2026-06-24"], kind);
    const c = ont.things("correction");
    assert.equal(c.length, 1);
    assert.equal(ont.same(on, c[0][on === "supplier" ? "supplier" : "account"]), g.on.key);
    assert.equal(c[0].amount_usd, Math.round(g.worth * 100) / 100, "what it is off by is what the row says");
    const page = plain(JSON.stringify(businessScreen(after, { thing: on, key: g.on.key }))), title = on === "supplier" ? "Bills to put right" : "Invoices to put right";
    assert.ok(page.includes(title) && page.includes("Not yet"), kind);
    // its day comes and it isn't fixed: it asks if it is put right, and a second no is still one thing to put right
    const back = see(after, row.until), again = back.gaps.find((x) => x.id === g.id);
    assert.equal(again.work.wrong.day, DAY);
    assert.equal(ontologyOf(kept(after, press(after, { gap: g.id, do: "wrong" }, { day: row.until }))).things("correction").length, 1);
    const right = kept(after, press(after, { gap: g.id, do: "right" }, { day: row.until }));
    assert.equal(ontologyOf(right).things("correction")[0].fixed, row.until);
    assert.ok(!see(right, "2026-12-30").gaps.some((x) => x.id === g.id), "long after its rest");
    assert.equal(ontologyOf(kept(right, press(right, { gap: g.id, do: "undo" }, { day: row.until }))).things("correction")[0].fixed ?? null, null);
    // a seat that sees no costs or no prices reads no amount in the raw answer
    for (const seat of [{ role: "office", sees_prices: true }, { role: "sales", sees_prices: true }, { role: "warehouse" }]) for (const x of mapFor(ontologyOf(after), seatOf(seat)).things("correction")) assert.deepEqual([x.amount_usd, x.should_be_usd], [null, null], seat.role);
  }
});

test("someone on staff: their lists are there every day, and no customer is theirs to chase", () => {
  const own = [["Every customer", "Monday"], ["By name", "day"], ["When I want", null]].map(([name, every]) => ({ ...readOwn({ name, asked: name, every: every ?? undefined, tool: { name, of: "customer", where: [], blocks: [{ id: "rows", block: "table", show: ["account", "orders"] }] } }, { rows: START.rows }).own, ...(every ? {} : { every: 0 }) }));
  const staff = (inputs, role, day) => staffView({ seat: seatOf({ role, sees_prices: true }), userId: "u", owner: { id: "u", name: "Sam", business: "Ashgrove" } }, withMarks({ ...inputs, today: day }), new Date(`${day}T16:00:00Z`));
  for (let d = 8; d < 15; d++) {
    const day = `2026-06-${String(d).padStart(2, "0")}`, v = staff({ ...START, own }, "sales", day);
    assert.deepEqual(v.lists.map((x) => x.name).sort(), ["By name", "Every customer"], day);
    assert.ok(v.lists.every((x) => x.total > 0 && x.rows.length > 0), day);
    assert.deepEqual(v.later.map((x) => x.name), ["When I want"], day);
  }
  // what waits for them is a job or a quote of the business's own, never a customer who owes or went quiet
  for (const role of ["office", "sales", "warehouse"]) { const v = staff(START, role, DAY); assert.deepEqual(v.gaps.filter((g) => !["job", "quote"].includes(g.kind)), [], role); assert.equal(v.away, undefined, role); }
});

test("each press is taken back exactly", () => {
  const id = (kind) => gap(FIRST, kind).id, item = gap(FIRST, "cost_up").work.items[0].key;
  for (const asked of [{ gap: id("quiet"), do: "heard", said: "slow" }, { gap: id("unpaid"), do: "heard", said: "paying" }, { gap: id("dropped"), do: "heard", said: "elsewhere" }, { gap: id("cost_up"), do: "price", prices: [{ key: item, price: 28.5 }] },
    { gap: id("not_arrived"), do: "came" }, { gap: id("not_arrived"), do: "canceled" }, { gap: id("not_arrived"), do: "coming", day: "2026-06-22" }, { gap: [id("billed_twice"), id("far_off")], do: "done" }, { gap: id("billed_twice"), do: "wrong" }, { gap: id("far_off"), do: "wrong" }]) {
    let now = kept(START, press(START, asked));
    for (const one of [asked.gap].flat()) now = kept(now, press(now, { gap: one, do: "undo" }));
    assert.deepEqual(see(now).gaps, FIRST.gaps, asked.do);
    assert.deepEqual(see(now).away ?? [], FIRST.away ?? [], asked.do);
  }
});

test("who may: only a seat that sees costs and prices, at the door and at the press", () => {
  const g = gap(FIRST, "cost_up");
  for (const role of ["sales", "office", "warehouse"]) {
    const seat = seatOf({ role });
    assert.equal(mayAsk(seat, "POST", new URL("http://x/"), { press: { gap: g.id, do: "done" } }), false, role);
    for (const p of [{ do: "done" }, { do: "price", prices: [{ key: g.work.items[0].key, price: 9 }] }, { do: "until", day: "2026-07-01" }, { do: "fine" }, { do: "wrong" }]) assert.match(press(START, { gap: g.id, ...p }, { seat }).say, /Only the owner/);
    const raw = JSON.stringify(staffView({ seat, userId: "u", owner: { id: "u", name: "Sam", business: "Ashgrove" } }, START, new Date(`${DAY}T16:00:00Z`)));
    assert.ok(!raw.includes('"work":{"items"') && !raw.includes("last_cost_usd"), role);
  }
});

test("a list they turned on is on Today on every day of the week, its rows without a finding's work, and its weekday only brings it to the top", () => {
  const names = ["Suppliers that went up", "Past due", "Late on their usual"], inputs = { ...START, own: [...START.own.filter((o) => !names.includes(o.name)), { name: names[0], asked: "Who went up?", recipe: "supplier_rises", inputs: {}, every: 1 }, { name: names[1], asked: "Who is late?", recipe: "late_invoices", inputs: {}, every: 3 }, { name: names[2], asked: "Who is late on their usual?", recipe: "gone_quiet", inputs: { days: 7 }, every: 5 }] };
  for (let d = 0; d < 7; d++) {
    const day = `2026-06-${String(8 + d).padStart(2, "0")}`, v = see(inputs, day);   // the 8th is a Monday
    for (const name of names) {
      const l = v.lists.find((x) => x.name === name);
      assert.ok(l?.rows.length, `${name} on ${day}`);
      assert.ok(l.rows.every((r) => r.href && !r.work && !r.gap && !r.stake), `${name} on ${day}: each row opens its page, and nothing is at stake on it`);
    }
    const first = v.lists.filter((l) => l.first).map((l) => l.name).filter((n) => names.includes(n));
    assert.deepEqual(first, { 0: [names[0]], 2: [names[1]], 4: [names[2]] }[d] ?? [], day);
    assert.equal(v.lists[0].first, v.lists.some((l) => l.first), "what is due is at the top");
  }
});

test("a list this release can't work out says so on Today and takes nothing else down; one put back to its earlier version shows that", () => {
  const good = START.own[0], own = [...START.own.slice(1), { ...good, recipe: "no_such", versions: [{ ...good, replaced_at: "2026-06-01T09:00:00.000Z" }] }, { name: "Old one", asked: "Old?", measure: "no_such", op: "over", value: 1, every: "day" }], v = see({ ...START, own });
  const old = v.lists.find((l) => l.name === "Old one"), was = v.lists.find((l) => l.name === good.name);
  assert.ok(old.held && !old.rows.length);
  assert.equal(was.total, FIRST.lists.find((l) => l.name === good.name).total);
  assert.ok(plain(todayScreen(v, { ...freshState(), folder: "list:Old one" }, { cards: {}, names: {}, files: "" })).includes(old.held));
});

test("Today and Build say one count of what is on a list, and an answer kept from before changes neither", () => {
  const same = (v) => { for (const l of v.lists) assert.match(plain(builtTable({ ...v.yours, drafts: [] })), new RegExp(`${l.name}.*?${l.left ? ` ${l.left} ` : `All ${l.total} handled`}`), l.name); };
  same(FIRST);
  const l = FIRST.lists.find((x) => x.name === "Late on their usual"), r = l.rows.find((x) => gap(FIRST, "quiet") && x.on), after = kept(START, press(START, { on: { gap: "quiet", kind: r.on.kind, key: r.on.key }, do: "heard", said: "slow" })), v = see(after), now = v.lists.find((x) => x.name === l.name);
  assert.equal(now.left, l.left);
  assert.equal(now.rows.find((x) => x.key === r.key).done, null);
  same(v);
});

test("every figure on a price panel comes out again from the figures beside it", () => {
  const items = [...FIRST.gaps, ...FIRST.restGaps].filter((g) => g.kind === "cost_up").flatMap((g) => g.work.items.map((p) => [p, g]));
  assert.ok(items.length > 2);
  const M = "(-?\\$[\\d,.]*\\d)";
  for (const [p, g] of items) {
    for (const x of [startOf(p), p.sell + 2.75, p.sell]) {
      const s = plain(priceNow(p, Math.round(x * 100) / 100)), to = Math.round(x * 100) / 100;
      const [, was, up] = s.match(new RegExp(`Cost ${M}, up ${M}`)).map(figure), [, keep, before] = s.match(new RegExp(`You keep ${M} , ${M} before`)).map(figure);
      assert.ok(Math.abs(to - (was + up) - keep) < 0.0101, `${p.name}: what they keep`);
      assert.ok(before > 0);
      const more = s.match(new RegExp(`${M} more a year`));
      if (!more) continue;
      const m = s.match(new RegExp(`(?:([\\d,]+) went to customers|You sold ([\\d,]+) in the last year) at ${M}`));
      assert.equal(figure(more[1]), Math.round((to - figure(m[3])) * figure(m[1] ?? m[2])), `${p.name} at ${to}: ${s}`);
    }
    // the year counted is the customers under it, and what is at stake is that many at the rise
    assert.equal(p.buyers.reduce((t, b) => t + b.qty, 0), p.many > p.buyers.length ? p.buyers.reduce((t, b) => t + b.qty, 0) : p.year);
    if (g?.work.items.length === 1) assert.equal(Math.round(g.worth), Math.round((p.cost - p.was) * p.year), g.title);
  }
});

test("customers on a price agreed with them are not in what a new price brings", () => {
  const g = gap(FIRST, "cost_up"), p = g.work.items[0], b = p.buyers.find((x) => x.pays === p.sell), setup = { ...START.setup, prices: undefined };
  const after = { ...START, setup: { ...START.setup, entered: { ...START.setup.entered, agreed_price: [{ id: "a1", account: b.name, item: p.name, code: p.key, unit_price_usd: p.sell, from: "2026-01-01", day: "2026-01-01" }] } } }, q = gap(see(after), "cost_up").work.items.find((x) => x.key === p.key);
  assert.ok(setup);
  assert.equal(q.at, p.at - b.qty);
  assert.equal(q.year, p.year);
});

test("the month the files stop inside says its last day, and is never drawn as a month they bought nothing", () => {
  const g = gap(FIRST, "quiet"), last = g.work.months.at(-1), row = g, html = pane(row, freshState(), { today: DAY });
  assert.deepEqual([last.m, last.to], ["2026-06", 5]);
  assert.ok(g.work.months.slice(0, -1).every((m) => !m.to));
  const part = html.match(/<span class="td-m is-part">.*?<\/em>/)[0];
  assert.match(part, /Jun<br>to 5/); assert.doesNotMatch(part, /is-none|\$0/);
});

test("a note goes into their email whole: line breaks, quotes, an ampersand, letters of any language; one too long is copied instead", () => {
  const body = "Hi, it's \"Marcus\" & Zoë.\n\n50% off? 1 + 1 = 2 #3 – ½ 漢字 \u{1F600}\ud800", m = mailOf("sam+1@example.com", { subject: "Q & A?", body }), u = new URL(m.href);
  assert.ok(m.whole);
  assert.equal(u.protocol, "mailto:");
  assert.equal(decodeURIComponent(u.pathname), "sam+1@example.com");
  const got = Object.fromEntries(u.search.slice(1).split("&").map((x) => x.split("=").map(decodeURIComponent)));
  assert.equal(got.subject, "Q & A?");
  assert.equal(got.body, body.replace("\ud800", "\ufffd").replace(/\n/g, "\r\n"));
  const long = mailOf(null, { subject: "Long", body: "word ".repeat(900) });
  assert.equal(long.whole, false);
  assert.ok(!long.href.includes("body=") && long.href.length < 2000);
});

test("a piece of software of theirs is a folder, its rows carry the step that moves them on, and one done here stays with Undo", () => {
  const rows = [{ key: "a1|7", title: "Job 7", why: "Late", day: "2026-06-08", late: true, past: true, href: "#business?app=a1&key=7", acts: [{ name: "Start it", body: { software: { do: "set", id: "a1" } } }] }];
  const v = { ...FIRST, software: { on: [{ id: "a1", name: "Jobs by press", href: "#business?app=a1", sort: "WORK", needs: 1 }], out: [], today: [{ app: "a1", name: "Jobs by press", href: "#business?app=a1", n: 1, rows }] } };
  const st = settle(v, { ...freshState(), folder: "app:a1" }), html = plain(todayScreen(v, st, { cards: {}, names: {}, files: "" }));
  assert.match(html, /Jobs by press 1/); assert.match(html, /Start it/); assert.match(html, /Its day has passed: Jun 8/);
  const ahead = { ...v, software: { ...v.software, today: [{ ...v.software.today[0], rows: [{ ...rows[0], day: "2026-06-20", past: false }] }] } };
  assert.match(plain(todayScreen(ahead, settle(ahead, { ...freshState(), folder: "app:a1" }), { cards: {}, names: {}, files: "" })), /Due Jun 20\. The work ends after that/, "late, and its day still ahead");
  const row = rowsOf(v, st)[0];
  st.did[row.id] = { row, said: "Job 7 is running.", undo: { software: { do: "set" } } };
  assert.equal(rowsOf(v, st)[0].done.said, "Job 7 is running.");
  assert.match(plain(todayScreen(v, st, { cards: {}, names: {}, files: "" })), /Job 7 is running\..*Undo/);
});

test("Today opens in few words, and every folder and every row of it can be drawn", () => {
  const html = ownerPage(FIRST, { room: "home" }), words = plain(html).trim().split(" ").length;
  assert.ok(words < 600, String(words));
  for (const folder of ["open", "handled", ...FIRST.lists.map((l) => `list:${l.name}`)]) for (const r of rowsOf(FIRST, { ...freshState(), folder })) assert.doesNotMatch(pane(r, freshState(), { today: DAY }), /undefined|NaN|null/, r.title);
});

test("a handled row does not come back as the money it had already named", () => {
  const owing = FIRST.gaps.concat(FIRST.restGaps ?? []).filter((g) => ["quiet", "dropped"].includes(g.kind) && /They also owe you \$[\d,]+ past due\./.test(g.says));
  assert.ok(owing.length > 0);
  for (const g of owing.slice(0, 3)) {
    const v = see(kept(START, press(START, { gap: g.id, do: "done" }))), back = v.gaps.concat(v.restGaps ?? []).filter((x) => x.on.key === g.on.key && x.kind === "unpaid");
    assert.ok(back.every((x) => !/is past due$/.test(x.title)), `${g.title}: ${back.map((x) => x.title)}`);
  }
});
