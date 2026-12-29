// npm run part-asks: what owners asked for that no block does yet, read for Hagen with each business's name, newest
// first: the gaps said in the signed-in app (the log's gap_said lines) and the asks sent through the connector; before
// the connector's migration is applied it says so. A fake database; every business and word is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { asks, asksText, gapsSaid, gapsText } from "./part-asks.mjs";

function fakeDb({ rows = [], log = [], missing = false } = {}) {
  const seen = [];
  const query = (table) => {
    const q = { table, filters: [] };
    const chain = {
      select: () => chain, order: () => chain, limit: () => chain,
      in: (col, v) => { q.among = [col, v]; return chain; },
      gte: (col, v) => { q.filters.push([col, v]); return chain; },
      then: (ok) => {
        seen.push(q);
        if (table === "hubris_log") {
          const since = q.filters.find(([c]) => c === "at")?.[1];
          return ok({ data: log.filter((r) => q.among[1].includes(r[q.among[0]]) && (!since || r.at >= since)), error: null });
        }
        if (table === "mcp_part_asks") {
          if (missing) return ok({ data: null, error: { message: 'relation "public.mcp_part_asks" does not exist' } });
          const since = q.filters.find(([c]) => c === "created_at")?.[1];
          return ok({ data: rows.filter((r) => !since || r.created_at >= since), error: null });
        }
        return ok({ data: [{ id: "c-1", company_name: "Made-Up Supply (test)" }, { id: "c-2", company_name: "Other Wholesale (test)" }], error: null });
      },
    };
    return chain;
  };
  return { from: query, seen };
}

const ROWS = [
  { id: "a2", client_id: "c-2", words: "Show my delivery routes on a map", tried: null, created_at: "2026-12-12T09:00:00Z" },
  { id: "a1", client_id: "c-1", words: "Text me when a truck is late", tried: "no delivery table in describe", created_at: "2026-11-20T09:00:00Z" },
];

test("the asks come back newest first with each business's name, and read as the owner said them", async () => {
  const r = await asks(fakeDb({ rows: ROWS }));
  assert.deepEqual(r.asks.map((a) => [a.client, a.words]), [["Other Wholesale (test)", "Show my delivery routes on a map"], ["Made-Up Supply (test)", "Text me when a truck is late"]]);
  const text = asksText(r.asks);
  assert.match(text, /^2 asks from 2 businesses, newest first:/);
  assert.match(text, /2026-11-20 {2}Made-Up Supply \(test\)\n {2}"Text me when a truck is late"\n {2}tried: no delivery table in describe/);
  const recent = await asks(fakeDb({ rows: ROWS }), { days: 7, now: new Date("2026-12-12T12:00:00Z") });
  assert.deepEqual(recent.asks.map((a) => a.id), ["a2"]);
  assert.equal(asksText([]), "No asks in this window.");
});

test("before the migration is applied, it says which file to apply", async () => {
  const r = await asks(fakeDb({ missing: true }));
  assert.match(r.error, /^The asks are not switched on: apply supabase\/migrations\/20261212000002_connector_parts\.sql first\.$/);
});

const LOG = [
  { client_id: "c-2", at: "2026-12-18T15:00:00Z", what: "gap_dropped", detail: { gap: { id: "g2", words: "Which customers have stopped buying my cutting fluid" } } },
  { client_id: "c-1", at: "2026-12-17T10:00:00Z", what: "gap_said", detail: { gap: { id: "g3", words: "I retype every quote from the price book by hand" }, built: null } },
  { client_id: "c-1", at: "2026-12-16T10:00:00Z", what: "done", detail: { moves: 2 } },
  { client_id: "c-2", at: "2026-12-15T10:00:00Z", what: "gap_said", detail: { gap: { id: "g2", words: "Which customers have stopped buying my cutting fluid" }, built: "Cutting fluid watch" } },
  { client_id: "c-2", at: "2026-11-02T10:00:00Z", what: "gap_said", detail: { gap: { id: "g1", words: "My supplier raised prices and nobody told me" }, built: null } },
];

test("the gaps said in the app come back newest first, each with what was built from it and whether the owner took it out", async () => {
  const r = await gapsSaid(fakeDb({ log: LOG }));
  assert.deepEqual(r.gaps.map((g) => [g.client, g.words, g.built, g.dropped]), [
    ["Made-Up Supply (test)", "I retype every quote from the price book by hand", null, false],
    ["Other Wholesale (test)", "Which customers have stopped buying my cutting fluid", "Cutting fluid watch", true],
    ["Other Wholesale (test)", "My supplier raised prices and nobody told me", null, false],
  ]);
  const text = gapsText(r.gaps);
  assert.match(text, /^3 gaps said in the app by 2 businesses, newest first\. Nothing was built from 2 of them:/);
  assert.match(text, /2026-12-17 {2}Made-Up Supply \(test\)\n {2}"I retype every quote from the price book by hand"\n {2}nothing built/);
  assert.match(text, /a list was made ready from it: Cutting fluid watch \(the owner took the gap out since\)/);
  const put = await gapsSaid(fakeDb({ log: [{ ...LOG[0], at: "2026-12-18T15:01:00Z", what: "gap_said", detail: { ...LOG[0].detail, back: true } }, ...LOG] }));
  assert.deepEqual(put.gaps.map((g) => g.dropped), [false, false, false], "one put back is said once, and isn't called taken out");
  const recent = await gapsSaid(fakeDb({ log: LOG }), { days: 7, now: new Date("2026-12-19T12:00:00Z") });
  assert.deepEqual(recent.gaps.map((g) => g.words), ["I retype every quote from the price book by hand", "Which customers have stopped buying my cutting fluid"]);
  assert.equal(gapsText([]), "No gaps said in the app in this window.");
});
