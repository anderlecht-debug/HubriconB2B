// What the owner's books don't say (lib/unseen.js), on lines written here so each answer is known beforehand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unseenOf } from "./unseen.js";
import { drawPic, picOf } from "./unseen_pic.js";
import { NEVER_SAY } from "./owner.js";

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
