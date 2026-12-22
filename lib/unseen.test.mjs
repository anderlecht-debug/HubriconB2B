// What the owner's books don't say (lib/unseen.js), on lines written here so each answer is known beforehand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unseenOf } from "./unseen.js";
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
  assert.equal(d.act, "Ask Ada Works about it on their next order.");
});

test("an order that never came is said; what is only overdue, sold or biggest never is", () => {
  const rows = [...weekly("Ada Works", "chain", 210, 42), ...weekly("Bo Supply", "chain", 210)].map((r) => ({ ...r, due: r.when }));
  const got = of(rows);
  assert.deepEqual(got.map((u) => u.key), ["p:late"]);
  assert.deepEqual(got[0].rows.map((r) => r.who), ["Ada Works"]);
});

test("a steady business has nothing on it, and one already built is not offered again", () => {
  assert.deepEqual(of([...weekly("Ada Works", "chain", 210), ...weekly("Bo Supply", "chain", 210)]), []);
  const rows = [...weekly("Ada Works", "chain", 210, 42), ...weekly("Bo Supply", "chain", 210)];
  assert.deepEqual(of(rows, { kept: [{ name: "Mine", proposed: "p:late" }] }), []);
  assert.deepEqual(unseenOf({}), []);
});

test("each says why no report shows it and what to do now, in the owner's words", () => {
  for (const u of of([...weekly("Ada Works", "chain", 210), ...weekly("Ada Works", "hooks", 210, 70), ...weekly("Cy Pumps", "chain", 210, 42)])) {
    for (const s of [u.title, u.why, u.act]) assert.ok(s && !NEVER_SAY.test(s) && !/undefined|null|!|—/.test(s), s);
    assert.ok(u.own && u.total > 0 && u.when);
  }
});
