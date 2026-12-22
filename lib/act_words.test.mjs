// lib/act_words.js: what an owner types into an action's form, read the way they write it. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readDay, readNumber } from "./act_words.js";
import { actAnswer } from "./owner_business.js";
import { seatOf } from "./access.js";

test("a price or a count as people write it, and one that could be two is asked about", () => {
  for (const [said, v] of [["$149.9", 149.9], ["149.90 each", 149.9], ["$ 1,250", 1250], ["1,250.50 ea", 1250.5], ["12 boxes", 12], [".5", 0.5], ["$1.2k", 1200], ["net 30", 30], ["45 days", 45], ["2.50/ft", 2.5], ["0", 0]]) assert.equal(readNumber(said).v, v, said);
  assert.match(readNumber("149,90").say, /could be two numbers/);
  for (const bad of ["a lot", "5%", "3 x 4", "12-15", "$", "-5", "(20)", "1.2.3", "1e9"]) assert.ok(readNumber(bad).say, bad);
});

test("a day as people write it: weekdays, plain dates, and one with no year read the way the box looks", () => {
  const today = "2026-12-22";   // a Tuesday
  const read = (s, ahead = null) => readDay(s, today, { ahead }).v;
  for (const [s, v] of [["today", "2026-12-22"], ["Tomorrow", "2026-12-23"], ["yesterday", "2026-12-21"], ["friday", "2026-12-25"], ["this fri", "2026-12-25"], ["next Friday", "2027-01-01"], ["next monday", "2026-12-28"], ["last friday", "2026-12-18"], ["in 2 weeks", "2027-01-05"],
    ["3 days ago", "2026-12-19"], ["in a month", "2027-01-22"], ["1/15", "2027-01-15"], ["12/1", "2026-12-01"], ["1/15/27", "2027-01-15"], ["Jan 5th", "2027-01-05"], ["5 January 2027", "2027-01-05"], ["March 14, 2027", "2027-03-14"], ["2027-02-28", "2027-02-28"], ["end of the month", "2026-12-31"], ["next month", "2027-01-01"]]) assert.equal(read(s), v, s);
  assert.equal(read("3/14", true), "2027-03-14", "a due day is still to come");
  assert.equal(read("3/14", false), "2026-03-14", "a day something was given has gone");
  assert.equal(read("friday", false), "2026-12-18");
  assert.equal(read("tuesday", false), today);
  assert.equal(readDay("in a month", "2027-01-31").v, "2027-02-28", "never past the month's end");
  for (const bad of ["soon", "2/30", "13/40/2026", "fri the 5th or so", "", "0202-12-21"]) assert.match(readDay(bad, today).say, /couldn't read/, bad);
  assert.equal(readDay("2026-11-01", null).v, "2026-11-01", "a plain day needs no today");
  assert.ok(readDay("tomorrow", null).say);
});

const day = (n) => new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10);
const line = (n, who, what, code, cents) => ({ line: n + 2, who, invoice: `A${n}`, when: day(n), what, code, qty: 2, unitCents: cents, cents: 2 * cents });
const inputs = { rows: [line(0, "Harlow Machine", "Wedge anchors, box of 25", "WA-25", 4300), line(3, "Harlow Machine", "Hex bolts, 1/2", "HB-12", 900), line(4, "Zeller Tool", "Hex bolts, 3/8", "HB-38", 700), line(5, "Zeller Tool", "Hex nuts, 3/8", "HN-38", 300)], bills: [], setup: {} };
const act = (name, args, given = inputs, kind = "customer", key = "harlow machine", seat = seatOf({ role: "owner" })) => actAnswer(given, { name, kind, key, args }, { day: "2026-12-22", at: "2026-12-22T15:00:00Z", seat });

test("an item named by part of its name is this customer's own where only one of theirs fits; two that fit are asked about", () => {
  const r = act("set_agreed_price", { item: "wedge", unit_price_usd: "$149.9 each", from: "next friday" });
  assert.deepEqual([r.setup.entered.agreed_price[0].code, r.setup.entered.agreed_price[0].unit_price_usd, r.setup.entered.agreed_price[0].from], ["WA-25", 149.9, "2027-01-01"]);
  assert.match(r.said, /^Kept: Wedge anchors, box of 25 at \$149\.90 for Harlow Machine, from Fri, Jan 1, 2027\. They last paid \$43\.00\. That is a long way apart, so check the price\.$/);
  assert.equal(act("set_agreed_price", { item: "hex", unit_price_usd: "9.50", from: "today" }).setup.entered.agreed_price[0].code, "HB-12", "the one hex item Harlow buys");
  const two = act("set_agreed_price", { item: "hex", unit_price_usd: "9.50", from: "today" }, inputs, "customer", "zeller tool");
  assert.equal(two.field, "item");
  assert.match(two.say, /could be more than one of your items: .*HB-38.*HN-38/);
  assert.match(act("log_quote", { item: "custom bracket", total_usd: "1,200", date: "today" }).say, /None of your items is called "custom bracket".*say it in your own words/);
});

test("a box left out is named in the form's own words, and terms are read as terms", () => {
  const r = act("set_agreed_price", { item: "wedge", from: "today" });
  assert.deepEqual([r.field, r.say], ["unit_price_usd", 'Fill in "The unit price agreed", then keep it.']);
  assert.equal(act("edit", { property: "terms_days", value: "net 45" }).setup.edits[0].value, 45);
  assert.doesNotMatch(act("set_agreed_price", { item: "wedge", unit_price_usd: "cheap", from: "today" }).say, /unit_price_usd|YYYY/);
});

test("one entered by mistake is taken back out, a quote with its lines, by a role that may enter one; nothing from a file is", () => {
  const kept = { ...inputs, setup: { entered: { quote: [{ quote: "Q-1", account: "Harlow Machine", date: day(9), total_usd: 90, status: "open" }, { quote: "Q-2", account: "Harlow Machine", date: day(9), total_usd: 80, status: "open" }], quote_line: [{ id: "L-1", quote: "Q-1", qty: 1 }, { id: "L-2", quote: "Q-2", qty: 1 }] } } };
  const r = act("take_out", {}, kept, "quote", "Q-1");
  assert.deepEqual([r.setup.entered.quote.map((q) => q.quote), r.setup.entered.quote_line.map((l) => l.id), r.shown], [["Q-2"], ["L-2"], { thing: "customer", key: "harlow machine" }]);
  assert.equal(r.log.detail.args.total_usd, 90, "the log keeps what was taken out");
  assert.match(act("take_out", {}, { ...inputs, setup: r.setup }, "quote", "Q-1").say, /already out/);
  assert.match(act("take_out", {}, kept, "customer", "harlow machine").say, /Only what was entered/);
  assert.match(act("take_out", {}, kept, "quote", "Q-1", seatOf({ role: "warehouse" })).say, /Your role/);
});
