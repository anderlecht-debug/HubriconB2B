/**
 * The notes that are the owner's to send (lib/owner.js toSendView, lib/owner_page.js toSend). Nothing delivers a
 * note to a buyer (docs/build/PROVING.md, round one), so Today never says one was sent until the owner sent it.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { toSendView } from "./owner.js";
import { toSend } from "./owner_page.js";
import { feedLineOut } from "./agent.js";

const now = new Date("2026-07-20T15:00:00Z");
const call = (id, who, kind, out_at, more = {}) => ({ id, kind, state: "out", out_at, band: [250, 500],
  evidence: { account: who }, find: { kind, who, product: "Hex cap screws", cents: 50000 }, ...more });
const setup = { business: "Ashgrove Industrial Supply", owner: "Marcus", accounts: [{ name: "Larkin Precision", phone: "555-0100" }] };

test("a move that went out with words for a buyer is the owner's to send, and says sent only once they sent it", () => {
  const calls = [
    call("c1", "Larkin Precision", "slipping", "2026-07-10T12:00:00Z"),
    call("c2", "Wexford Precision", "lapsed", "2026-07-12T12:00:00Z"),
    call("c3", "NORDEN FASTENER", "rebate", "2026-07-12T12:00:00Z"),                       // the owner's to take to a supplier: no buyer's note
    call("c4", "Old Mill Co", "slipping", "2026-05-01T12:00:00Z"),                          // out longer than its thirty days
    call("c5", "Calloway Precision", "slipping", "2026-07-12T12:00:00Z", { state: "coming_up" }), // not out yet
  ];
  const log = [
    { what: "shared", at: "2026-07-01T09:00:00Z", detail: { account: "Larkin Precision" } },   // before the move went out: an older note
    { what: "shared", at: "2026-07-13T09:00:00Z", detail: { account: "Wexford Precision" } },
  ];
  const v = toSendView({ calls, log, setup, now });
  assert.deepEqual(v.rows.map((r) => [r.who, r.sent]), [["Larkin Precision", null], ["Wexford Precision", "2026-07-13"]]);
  assert.equal(v.waiting, 1);
  assert.match(v.rows[0].text, /Marcus/);
  assert.match(v.rows[0].sms, /^sms:/);
  assert.match(v.rows[0].mail, /^mailto:/);

  const html = toSend(v);
  assert.match(html, /1 to send · 1 sent/);
  assert.match(html, /data-shared="Larkin Precision"/);
  assert.match(html, /You sent it Jul 13, 2026/);
  assert.doesNotMatch(html.replace(/You sent it/g, ""), /\bsent to\b|\bSent\b/, "nothing says Hubris sent a note");
  assert.equal(toSend({ rows: [], waiting: 0 }), "");
});

test("the newest move speaks for an account, so a buyer is never offered two notes", () => {
  const v = toSendView({ now, setup, calls: [
    call("a", "Larkin Precision", "slipping", "2026-07-05T12:00:00Z"),
    call("b", "Larkin Precision", "item_stopped", "2026-07-15T12:00:00Z"),
  ] });
  assert.deepEqual(v.rows.map((r) => r.call), ["b"]);
});

test("the feed never says a note was sent", () => {
  assert.match(feedLineOut({ kind: "slipping", evidence: { account: "Larkin Precision" }, action_text: "x" }, "Hi"), /^Yours to send to Larkin Precision: /);
});
