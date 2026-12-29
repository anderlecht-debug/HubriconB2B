// Which rows came on, left or changed on each list the owner keeps (lib/list_moves.js), and the log those are read from,
// on invented orders. Kept from the month page's tests when that page went (2026-12-29): what moved on a list is still said to a connected LLM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { supabaseStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { MAX_FOLLOWED, changesSince, emptyState, replay } from "./list_moves.js";

const A = "11111111-1111-4111-8111-111111111111";
const line = (no, who, when, due, cents) => ({ line: no * 10, who, invoice: String(no), when, due, what: "Steel plate", code: "SP-2", qty: 1, unitCents: cents, cents });
const LATE = { id: "o1", name: "Late invoices", asked: "Who owes me?", recipe: "late_invoices", inputs: {}, every: "day", made_at: "2026-10-05T09:00:00.000Z" };
/** 101 to 105 are late; the last line says one was paid, so their files do say it. */
const ROWS = [line(101, "Harlow Machine", "2026-09-10", "2026-10-10", 71337), line(103, "Zeller Tool", "2026-09-14", "2026-10-14", 12345), line(105, "Zeller Tool", "2026-09-16", "2026-10-16", 150000), { ...line(1, "Harlow Machine", "2026-10-30", "2027-01-30", 100), paid: "2026-10-31" }];
const inputs = (rows) => ({ rows, files: {}, setup: {}, own: [LATE] });
const ids = (xs) => (xs ?? []).map((x) => (Array.isArray(x) ? x[0] : x).split("|").at(-1)).sort();

test("a list too long to follow is counted and never written out row by row", () => {
  const rows = Array.from({ length: MAX_FOLLOWED + 1 }, (_, i) => line(1000 + i, `Shop ${i % 40}`, "2026-09-10", "2026-10-10", 1000)).concat(ROWS.at(-1));
  const did = changesSince(emptyState(), inputs(rows));
  assert.deepEqual([did.lists[0].long, did.lists[0].on, did.orders], [MAX_FOLLOWED + 1, undefined, undefined]);
  assert.equal(replay([{ at: "2026-11-02T00:00:00Z", detail: { month: "2026-11", ...did } }]).lists.get("late invoices").long, MAX_FOLLOWED + 1);
});

test("a row that stayed with another amount is said to have changed, never to have come on, and its new amount is held", () => {
  const first = changesSince(emptyState(), inputs(ROWS)), state = replay([{ at: "1", detail: first }]);
  assert.deepEqual(ids(first.lists[0].on), ["101", "103", "105"]);
  const did = changesSince(state, inputs(ROWS.filter((x) => x.invoice !== "103").map((x) => (x.invoice === "105" ? { ...x, cents: 160000, unitCents: 160000, left: 160000 } : x))));
  const late = did.lists.find((l) => l.name === "Late invoices");
  assert.deepEqual([ids(late.on), ids(late.off), ids(late.changed)], [[], ["103"], ["105"]]);
  const held = replay([{ at: "1", detail: first }, { at: "2", detail: did }]).lists.get("late invoices"), old = replay([{ at: "1", detail: first }, { at: "2", detail: { ...did, lists: did.lists.map(({ changed, on, ...l }) => ({ ...l, on: [...on, ...(changed ?? [])] })) } }]).lists.get("late invoices");
  assert.equal([...held.rows].find(([id]) => id.endsWith("105"))[1].usd, 1600);
  assert.deepEqual([[...held.rows], [...held.ever]], [[...old.rows], [...old.ever]], "a line kept before the two were told apart reads the same");
});

test("a long log is read whole, for one client", async () => {
  const logs = Array.from({ length: 2300 }, (_, i) => ({ id: String(i).padStart(5, "0"), client_id: A, at: new Date(Date.parse("2026-11-01T00:00:00Z") + i * 1000).toISOString(), trigger: "owner", what: i % 2 ? "work_set" : "read", detail: { i } }));
  const store = supabaseStore(fakeDb({ hubris_log: [...logs, { ...logs[1], id: "x", client_id: "other" }] }));
  assert.equal((await store.logged(A, { whats: ["work_set", "read"], from: "2026-11-01T00:00:00.000Z", to: "2026-12-01T00:00:00.000Z" })).length, 2300);
  assert.deepEqual((await store.logged(A, { whats: ["work_set"], first: 1 })).map((l) => l.detail.i), [1]);
});
