// npm run part-asks: what owners asked for that no block does yet, read for Hagen with each business's name, newest
// first; before the migration is applied it says so. A fake database; every business and word is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { asks, asksText } from "./part-asks.mjs";

function fakeDb({ rows = [], missing = false } = {}) {
  const seen = [];
  const query = (table) => {
    const q = { table, filters: [] };
    const chain = {
      select: () => chain, order: () => chain, limit: () => chain, in: () => chain,
      gte: (col, v) => { q.filters.push([col, v]); return chain; },
      then: (ok) => {
        seen.push(q);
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
