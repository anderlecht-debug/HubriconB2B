// What the owner's books don't say (lib/unseen.js), on lines written here so each answer is known beforehand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unseenOf } from "./unseen.js";
import { drawPic, picOf } from "./unseen_pic.js";
import { NEVER_SAY } from "./owner.js";
import { gapsOf } from "./map_gaps.js";

const DAY = 86400000, END = "2026-11-30", back = (n) => new Date(Date.parse(END) - n * DAY).toISOString().slice(0, 10);
let line = 1;
const sold = (who, days, code, qty = 10, unit = 1500, more = {}) => ({ line: ++line, no: `${who}-${days}`, who, when: back(days), code, what: code, qty, unitCents: unit, cents: qty * unit, ...more });
const weekly = (who, code, from, to = 0, ...x) => { const out = []; for (let d = from; d >= to; d -= 7) out.push(sold(who, d, code, ...x)); return out; };
const by = (rows) => [...rows].sort((a, b) => a.when.localeCompare(b.when));
const of = (rows, more = {}) => unseenOf({ inputs: { rows: by(rows), bills: [], setup: {}, ...more }, asOf: END, kept: more.kept ?? [] });

test("a customer who still orders every week but dropped one item is said, with the item; one who buys it still is not", () => {
  const got = of([...weekly("Ada Works", "chain", 210), ...weekly("Ada Works", "hooks", 210, 70), ...weekly("Bo Supply", "chain", 210), ...weekly("Bo Supply", "hooks", 210)]);
  const d = got.find((u) => u.key === "p:dropped");
  assert.deepEqual(d.rows.map((r) => r.who), ["Ada Works"]);
  assert.match(d.rows[0].says, /still orders from you, but hasn't bought hooks since Sep 21/);
  assert.equal(d.title, "Ada Works still orders, but not hooks");
  // its picture: hooks came every 7 days, and it has been 70
  assert.deepEqual(d.pic, { form: "wait", item: "hooks", usual: 7, since: 70 });
});

test("an order that never came is said; what is only overdue, sold or biggest never is", () => {
  const rows = [...weekly("Ada Works", "chain", 210, 42), ...weekly("Bo Supply", "chain", 210)].map((r) => ({ ...r, due: r.when }));
  const got = of(rows);
  assert.deepEqual(got.map((u) => u.key), ["p:late"]);
  assert.deepEqual(got[0].rows.map((r) => r.who), ["Ada Works"]);
  assert.equal(got[0].title, "Ada Works should have ordered by now");
  assert.deepEqual(got[0].pic, { form: "wait", usual: 7, since: 42 });
});

const bill = (days, code, unitCents, at) => ({ line: at, supplier: "ACME METAL", when: back(days), code, what: code, qty: 10, unitCents, cents: unitCents * 10, credit: false, bill: `B${at}` });

test("a supplier's rise is drawn from its own bills, even where the row's line numbers are another item's in the other file", () => {
  // the row points at lines 3 to 5, which are bolts in the bills and hooks in the sales
  const bills = [bill(200, "bolts", 999, 3), bill(150, "bolts", 999, 4), bill(100, "bolts", 999, 5), bill(300, "hooks", 500, 6), bill(200, "hooks", 500, 7), bill(20, "hooks", 560, 8)];
  const row = { who: "Acme Metal · hooks", at: { kind: "supplier", name: "ACME METAL" }, says: "", lines: [3, 4, 5] };
  const pic = picOf("supplier", row, { rows: weekly("Ada Works", "hooks", 210), bills }, END);
  assert.deepEqual(pic, { form: "rise", item: "hooks", then: 500, now: 560 });
  assert.equal(picOf("supplier", { ...row, who: "Acme Metal · nails" }, { rows: weekly("Ada Works", "hooks", 210), bills }, END), null);
});

test("a cost and a price are drawn on one scale, and only where the cost rose and the price stood still", () => {
  const rows = weekly("Ada Works", "hooks", 420), bills = [bill(400, "hooks", 1000, 1), bill(200, "hooks", 1100, 2), bill(20, "hooks", 1100, 3)];
  const row = { who: "Ada Works", says: "", lines: rows.slice(-6).map((r) => r.line) };
  const pic = picOf("price", row, { rows, bills }, END);
  assert.deepEqual(pic, { form: "apart", item: "hooks", cost: 10, price: 0 });
  assert.equal(picOf("price", row, { rows, bills: bills.map((b) => ({ ...b, unitCents: 1000 })) }, END), null);
});

test("a picture is two names, two numbers and two bars, the longer one full", () => {
  const html = drawPic(picOf("late", { who: "Ada Works", says: "" }, { rows: weekly("Ada Works", "hooks", 210, 42) }, END));
  assert.equal(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), "Usually every 7 days This time 42 days");
  assert.deepEqual([...html.matchAll(/width:([\d.]+)%/g)].map((m) => +m[1]), [16.7, 100]);
  assert.equal(picOf("late", { who: "Ada Works", says: "" }, { rows: weekly("Ada Works", "hooks", 210) }, END), null, "nobody on time is drawn as late");
  assert.match(drawPic({ form: "apart", cost: 4.9, price: 0 }), /0%.*width:0%.*\+4\.9%.*width:100%/);
  assert.equal(drawPic(null), "");
});

test("a steady business has nothing on it, and one already built is not offered again", () => {
  assert.deepEqual(of([...weekly("Ada Works", "chain", 210), ...weekly("Bo Supply", "chain", 210)]), []);
  const rows = [...weekly("Ada Works", "chain", 210, 42), ...weekly("Bo Supply", "chain", 210)];
  assert.deepEqual(of(rows, { kept: [{ name: "Mine", proposed: "p:late" }] }), []);
  assert.deepEqual(unseenOf({}), []);
});

test("each names who and says what to do now and what is built, in the owner's words", () => {
  for (const u of of([...weekly("Ada Works", "chain", 210), ...weekly("Ada Works", "hooks", 210, 70), ...weekly("Cy Pumps", "chain", 210, 42)])) {
    for (const s of [u.title, u.fact, u.act]) assert.ok(s && !NEVER_SAY.test(s) && !/undefined|null|!|—/.test(s), s);
    assert.ok(u.own && u.total > 0 && u.when);
  }
});

// ── every figure on it is one the files hold (2026-12-22: four of its lines were not) ──
const billed = (days, code, unitCents, qty = 10, supplier = "ACME METAL") => ({ line: ++line, bill: `B${line}`, supplier, when: back(days), code, what: code, qty, unitCents, cents: unitCents * qty, credit: false });
const every7 = (code, from, to, unitCents, qty) => { const out = []; for (let d = from; d >= to; d -= 7) out.push(billed(d, code, unitCents, qty)); return out; };

test("a supplier's rise says what was really paid above the old price, never the new price on a whole year's units", () => {
  // 10 a week at $5.00 for a year, then five bills at $5.60: $0.60 on 50 of them is $30, and a year of it would be $312
  const inputs = { rows: by(weekly("Ada Works", "hooks", 364)), bills: by([...every7("hooks", 364, 35, 500), ...every7("hooks", 28, 0, 560)]), setup: {} };
  const s = unseenOf({ inputs, asOf: END }).find((u) => u.key === "p:supplier");
  assert.equal(s.fact, "You've paid $30 more for it since Nov 2.");
  assert.equal(s.rows[0].says, "$5.00 then, $5.60 now (up 12%). You've paid $30 more for it since Nov 2.");
  assert.deepEqual(s.pic, { form: "rise", item: "hooks", then: 500, now: 560 }, "the picture has the words' own two prices");
});

test("a supplier's old price is one a bill had, in the words and in the picture, where it went up in steps", () => {
  const inputs = { rows: by(weekly("Ada Works", "hooks", 364)), bills: by([...every7("hooks", 364, 126, 500), ...every7("hooks", 119, 63, 530), ...every7("hooks", 56, 0, 560)]), setup: {} };
  const s = unseenOf({ inputs, asOf: END }).find((u) => u.key === "p:supplier");
  assert.match(s.rows[0].says, /^\$5\.30 then, \$5\.60 now/);
  assert.deepEqual([s.pic.then, s.pic.now], [530, 560]);
  assert.equal(s.fact, "You've paid $27 more for it since Oct 5.", "$0.30 on the 90 bought since");
});

test("a price that stood still is said of the one item it is true of, with one percent in the words and the picture", () => {
  // Ada has paid $15.00 for hooks all along while they cost 10% more; chain went up with its cost, by 20%
  const rows = [...weekly("Ada Works", "hooks", 420), ...weekly("Ada Works", "chain", 420, 210, 10, 2000), ...weekly("Ada Works", "chain", 203, 0, 10, 2400)];
  const bills = [...every7("hooks", 420, 210, 1000), ...every7("hooks", 203, 0, 1100), ...every7("chain", 420, 210, 1500), ...every7("chain", 203, 0, 1800)];
  const p = unseenOf({ inputs: { rows: by(rows), bills: by(bills), setup: {} }, asOf: END }).find((u) => u.key === "p:price");
  assert.equal(p.title, "Your cost of hooks went up. Ada Works's price didn't");
  assert.match(p.rows[0].says, /^Ada Works has paid \$15\.00 for hooks since Oct 6, 2025, and your cost of it rose 10% since then\./);
  assert.deepEqual(p.pic, { form: "apart", item: "hooks", cost: 10, price: 0 });
  // 13 weeks of 10 in the last 90 days, each $1.50 short
  assert.equal(p.fact, "If it had, they'd have paid you $195 more in the last 90 days.");
});

test("an item dropped is said at what they really bought of it, never a few weeks stretched to a year", () => {
  // six weeks of hooks, $150 a time: $900 in all, and at that pace a year would be $7,821
  const inputs = { rows: by([...weekly("Ada Works", "chain", 210), ...weekly("Ada Works", "hooks", 105, 70), ...weekly("Bo Supply", "chain", 210)]), bills: [], setup: {} };
  const d = unseenOf({ inputs, asOf: END }).find((u) => u.key === "p:dropped"), g = gapsOf({ inputs }).find((x) => x.kind === "dropped");
  assert.equal(d.fact, "They bought $900 of it in the last year.");
  assert.match(d.rows[0].says, /\$900 of it in the last year\.$/);
  assert.deepEqual([g.worth, g.stake], [900, "of it in their last year of buying it"], "Today never stretches it either");
});

test("an item is called by its whole name where they still buy another with the same first words", () => {
  const size = (n, from, to = 0) => weekly("Ada Works", `P${n}`, from, to).map((r) => ({ ...r, what: `Epoxy primer, grey, ${n} gal` }));
  const inputs = { rows: by([...size(5, 210, 70), ...size(55, 210), ...weekly("Bo Supply", "chain", 210)]), bills: [], setup: {} };
  const d = unseenOf({ inputs, asOf: END }).find((u) => u.key === "p:dropped"), g = gapsOf({ inputs }).find((x) => x.kind === "dropped");
  assert.equal(d.title, "Ada Works still orders, but not epoxy primer, grey, 5 gal");
  assert.match(d.rows[0].says, /hasn't bought epoxy primer, grey, 5 gal since Sep 21/);
  assert.equal(g.title, "Ada Works stopped buying epoxy primer, grey, 5 gal from you");
});
