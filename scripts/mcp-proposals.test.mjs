// npm run mcp-proposals: Hagen reads what clients' AIs proposed, writes the move file
// `hubricon call --file` takes, and marks each called, declined (with a word for the owner) or withdrawn.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { describe, mark, moveFile, waiting } from "./mcp-proposals.mjs";
import { check } from "../lib/mcp/move.js";

const MOVE = check({
  kind: "cost", move: "Drop the answering service.", expected_usd: 240, low_usd: 200, high_usd: 260, per: "month",
  grade: { kind: "direct", on: "the next statement", by: "2027-01-15" }, rests_on: [{ file: "bank statement", lines: [12], says: "AnswerFirst, $240" }],
}, "2026-12-01");

function fakeDb(rows) {
  const updates = [];
  return {
    updates,
    from(table) {
      const filters = [];
      const q = {
        select() { return q; }, order() { return q; }, limit() { return q; },
        eq(k, v) { filters.push((r) => r[k] === v); return q; },
        in(k, vs) { filters.push((r) => vs.includes(r[k])); return q; },
        update(patch) { q.patch = patch; return q; },
        then(resolve) {
          if (q.patch) { updates.push({ table, patch: q.patch, filters: filters.length }); return Promise.resolve({ error: null }).then(resolve); }
          const src = table === "clients" ? [{ id: "c1", company_name: "Acme HVAC (test)" }] : rows;
          return Promise.resolve({ data: src.filter((r) => filters.every((f) => f(r))), error: null }).then(resolve);
        },
      };
      return q;
    },
  };
}
const ROWS = [
  { id: "aaaa1111-0000-4000-8000-000000000001", client_id: "c1", move: MOVE, source: "my accountant", status: "waiting", created_at: "2026-12-01T10:00:00Z" },
  { id: "bbbb2222-0000-4000-8000-000000000002", client_id: "c1", move: MOVE, source: null, status: "called", created_at: "2026-11-30T10:00:00Z" },
];

test("only waiting proposals are listed, each with its client and every field Hagen decides on", async () => {
  const r = await waiting(fakeDb(ROWS));
  assert.equal(r.proposals.length, 1);
  const text = describe(r.proposals[0]);
  assert.match(text, /^aaaa1111  Acme HVAC \(test\)  \(sent 2026-12-01, advised by my accountant\)/);
  assert.match(text, /expected \$240 a month, range \$200 to \$260 a month/);
  assert.match(text, /graded direct on the next statement, by 2027-01-15/);
  assert.match(text, /rests on bank statement lines 12: AnswerFirst, \$240/);
});

test("the move file is the checked move, and the referee's own check takes it back unchanged", () => {
  const file = JSON.parse(moveFile(ROWS[0]));
  assert.deepEqual(check(file, "2026-12-01"), file);
});

test("a decline needs a word for the owner; a decided proposal is not decided again", async () => {
  const db = fakeDb(ROWS);
  assert.match((await mark(db, "aaaa", "declined")).error, /needs --note/);
  const ok = await mark(db, "aaaa", "declined", { note: "Keep it through the summer: calls double in July.", now: new Date("2026-12-02T09:00:00Z") });
  assert.equal(ok.proposal.status, "declined");
  assert.equal(db.updates[0].patch.note, "Keep it through the summer: calls double in July.");
  assert.match((await mark(db, "bbbb", "called")).error, /0 waiting proposals start with "bbbb"/);
  assert.match((await mark(db, "aaaa", "maybe")).error, /called, declined, withdrawn/);
});
