// Attack and outreach (docs/build/SPEC.md sections 7.4, 7.6 and 8, task 4), on Henderson Supply: the
// planted slipping and lapsed accounts are found and ranked, the won-back account is known, the
// cross-sell is the one planted, a win is credited only above the account's own history, email
// routes to Hagen in test mode, the share button opens a prepared message, and every house rule
// holds. Expected answers come from golden.json.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { attack, creditWins, quietComeBackRate } from "./attack.js";
import { allows, DEFAULT_RULES } from "./house_rules.js";
import { messageFor, sendBuyerEmail, shareLinks } from "./outreach.js";

const { files, golden } = build();
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const run = attack({ rows, setup, asOf: golden.fixed_day });

test("the planted accounts are found, ranked, and each has its state for the tree", () => {
  assert.equal(run.states[golden.slipping.account], "slipping");
  assert.equal(run.states[golden.lost.account], "lost");
  assert.equal(run.states[golden.won_back.account], "won back");
  assert.equal(run.states[golden.healthy.account], "healthy");
  const kinds = run.finds.filter((f) => f.kind !== "cross_sell");
  assert.deepEqual(kinds.map((f) => f.who), [golden.slipping.account, golden.lost.account]);
});

test("the cross-sell is the planted one: Joe's Diner and the fryer oil places like it buy", () => {
  const joe = run.finds.filter((f) => f.kind === "cross_sell" && f.who === golden.healthy.account);
  assert.ok(joe.some((f) => /Fryer oil/.test(f.product)), JSON.stringify(joe.map((f) => f.product)));
  // the owner reads the move as a sentence: the product as a person says it, not the catalogue's "Fryer oil, 35 lb"
  assert.ok(joe.some((f) => f.move === `Offer ${golden.healthy.account} fryer oil.`), JSON.stringify(joe.map((f) => f.move)));
  assert.ok(!run.finds.some((f) => f.kind === "cross_sell" && f.who === golden.lost.account), "never to a lost account");
});

test("a win is credited only above the share of quiet spells that came back on their own", () => {
  const history = quietComeBackRate(rows, 14, golden.fixed_day);
  assert.ok(history.spells > 0 && history.rate >= 0 && history.rate < 1);
  const credit = creditWins([{ who: "Acme Foods", cents: 190000 }], history);
  assert.equal(credit.cents, Math.floor((190000 * (1 - history.rate)) / 100) * 100);
  assert.equal(creditWins([{ cents: 190000 }], { rate: 0, spells: 0 }).cents, 0, "no history, no credit");
});

test("email to a buyer routes to Hagen in test mode, with an unsubscribe link; the share button opens a written message", async () => {
  const acme = run.finds.find((f) => f.who === golden.slipping.account);
  const sentTo = [];
  const fetchImpl = async (url, init) => { sentTo.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: "x" }) }; };
  const r = await sendBuyerEmail({ find: acme, to: "orders@acmefoods.example", business: "Henderson Supply", owner: "Mike Henderson", unsubscribeUrl: "https://example.com/u/1",
    fromAddress: "orders@henderson.example", apiKey: "re_x", today: golden.fixed_day, env: { FOUNDER_EMAIL: "hagen@example.com" }, fetchImpl });
  assert.ok(r.ok);
  assert.deepEqual(sentTo[0].to, ["hagen@example.com"]);
  assert.match(sentTo[0].subject, /meant for orders@acmefoods\.example/);
  assert.match(sentTo[0].text, /To stop these emails: https:\/\/example\.com\/u\/1/);
  const text = messageFor(acme, { business: "Henderson Supply", owner: "Mike Henderson" });
  const links = shareLinks(text, { phone: "214-555-1212" });
  assert.ok(links.sms.startsWith("sms:2145551212") && links.sms.includes(encodeURIComponent("Mike, Henderson Supply")));
  assert.ok(links.mail.startsWith("mailto:?subject="));
});

test("each kind of find has its own note to a buyer, and a kind without one sends nothing, never another find's words", async () => {
  const say = (kind) => messageFor({ kind, who: "X", product: "Fryer oil, 35 lb jug" }, { business: "Henderson Supply", owner: "Mike Henderson" });
  const reminder = /usual order hasn't come in/;
  assert.match(say("slipping"), reminder);
  for (const kind of ["stale_price", "small_drop", "cost_to_serve", "slow_payer", "lapsed", "cross_sell"]) {
    const words = say(kind);
    assert.ok(words && words.startsWith("Hi, it's Mike, Henderson Supply."), kind);
    assert.doesNotMatch(words, reminder, `${kind} is not a reorder reminder`);
  }
  assert.match(say("stale_price"), /costs went up/);
  assert.match(say("small_drop"), /fewer, bigger deliveries/);
  assert.doesNotMatch(say("small_drop"), /\$|fee/, "the note asks and names no fee: the owner sets any minimum");
  assert.match(say("slow_payer"), /past their terms/);
  for (const kind of ["rebate", "price_creep", "tool", "something_new"]) assert.equal(say(kind), null, `${kind}: no buyer is written to`);
  const held = await sendBuyerEmail({ find: { kind: "rebate", who: "X" }, to: "x@example.com", business: "Henderson Supply", owner: "Mike", unsubscribeUrl: "https://example.com/u/1",
    fromAddress: "o@example.com", apiKey: "re_x", today: golden.fixed_day, env: {}, fetchImpl: async () => { throw new Error("must not send"); } });
  assert.ok(!held.ok && held.held, "nothing is emailed without a note of its own");
});

test("an email to a buyer meets the house rules of its own move, and its subject says what it is about", async () => {
  const sent = [];
  const fetchImpl = async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: "x" }) }; };
  const base = { to: "x@example.com", business: "Henderson Supply", owner: "Mike", unsubscribeUrl: "https://example.com/u/1",
    fromAddress: "o@example.com", apiKey: "re_x", today: golden.fixed_day, env: { FOUNDER_EMAIL: "hagen@example.com" }, fetchImpl };
  // a price note over the raise cap waits for a yes, as the call itself does
  const big = await sendBuyerEmail({ ...base, find: { kind: "stale_price", who: "Cedar Creek Café", raisePct: 6 } });
  assert.ok(big.held && big.needsYes, "a 6% rise waits for the owner's yes");
  // a price note to a top account needs the heads-up
  const top = await sendBuyerEmail({ ...base, find: { kind: "small_drop", who: "Acme Foods" }, topAccounts: ["Acme Foods"] });
  assert.ok(top.held && top.needsYes);
  // and a price note still counts against one message a week
  const again = await sendBuyerEmail({ ...base, find: { kind: "stale_price", who: "Pecan Street Kitchen", raisePct: 3 }, sent: [{ who: "Pecan Street Kitchen", date: "2026-11-27" }] });
  assert.ok(again.held && !again.needsYes, "one message a week, whatever it is about");
  for (const [kind, subject] of [["stale_price", "your prices"], ["small_drop", "your deliveries"], ["slow_payer", "your account"], ["slipping", "your next order"]]) {
    const r = await sendBuyerEmail({ ...base, find: { kind, who: "Pecan Street Kitchen", raisePct: 3 } });
    assert.ok(r.ok, kind);
    assert.match(sent.at(-1).subject, new RegExp(`Henderson Supply: ${subject}`), kind);
  }
});

test("each house rule holds: a big raise waits for a yes, a top account needs a heads-up, a discount never passes the cap, one message a week", () => {
  const today = golden.fixed_day;
  assert.deepEqual(allows({ kind: "price", who: "X", raisePct: 4 }, { today }), { go: true, needsYes: false, why: null });
  const raise = allows({ kind: "price", who: "X", raisePct: 6 }, { today });
  assert.ok(!raise.go && raise.needsYes);
  const top = allows({ kind: "message", who: "Acme Foods" }, { topAccounts: ["Acme Foods"], today });
  assert.ok(!top.go && top.needsYes);
  const discount = allows({ kind: "win_back", who: "X", discountPct: DEFAULT_RULES.win_back_discount_cap_pct + 1 }, { today });
  assert.ok(!discount.go && !discount.needsYes, "no yes can lift the cap");
  const twice = allows({ kind: "message", who: "X" }, { sent: [{ who: "X", date: "2026-11-27" }], today });
  assert.ok(!twice.go && !twice.needsYes);
  assert.ok(allows({ kind: "message", who: "X" }, { sent: [{ who: "X", date: "2026-11-20" }], today }).go, "a week later is fine");
});

test("a held move is not sent", async () => {
  let called = 0;
  const r = await sendBuyerEmail({ find: { kind: "slipping", who: "Acme Foods" }, to: "a@b.c", business: "H", owner: "M", unsubscribeUrl: "https://u", fromAddress: "f@h",
    apiKey: "re_x", topAccounts: ["Acme Foods"], today: golden.fixed_day, env: {}, fetchImpl: async () => { called++; return { ok: true, status: 200, json: async () => ({}) }; } });
  assert.ok(r.held && r.needsYes);
  assert.equal(called, 0);
});
