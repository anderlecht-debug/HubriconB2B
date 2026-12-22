// Two saves worked out from the same read (lib/agent_store.js carefulStore): the second never undoes the first, on the
// store the tests use and on the one over the database. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Stale, carefulStore, memoryStore, redoIfStale, supabaseStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";

const AT = "2026-11-30T18:00:00.000Z", ID = "11111111-1111-4111-8111-111111111111";
const FILE = { name: "sales.csv", rows: [{ line: 2, who: "Harlow", when: "2026-11-01", what: "Nut", cents: 100, invoice: "1" }] };
const stores = {
  memory: (setup) => memoryStore({ clients: { [ID]: { ...(setup ? { setup } : {}), invoices: { ...FILE, at: AT } } } }),
  database: (setup) => supabaseStore(fakeDb({ hubris_inputs: [{ client_id: ID, kind: "invoices", ...FILE, updated_at: AT }, ...(setup ? [{ client_id: ID, kind: "setup", name: null, rows: setup, updated_at: AT }] : [])] })),
};
const add = (store, kind, x) => redoIfStale(store, async (s) => {
  const { [kind]: was } = await s.inputs(ID);
  const list = kind === "own" ? was : was?.list ?? [];
  await s.putInput(ID, kind, { rows: kind === "own" ? [...list, x] : { list: [...list, x] }, at: AT });
});

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: every one of six saves at once is kept, whether or not the first was there, in the same millisecond`, async () => {
    for (const kind of ["setup", "own"]) for (const had of [null, { list: [] }]) {
      const store = make(had);
      await Promise.all([1, 2, 3, 4, 5, 6].map((x) => add(store, kind, x)));
      const got = await store.inputs(ID);
      assert.deepEqual((kind === "own" ? got.own : got.setup.list).sort(), [1, 2, 3, 4, 5, 6], `${kind}, ${had ? "there" : "not there"}`);
    }
  });

  test(`${name}: a save from a copy since replaced writes nothing and says so; a file sent again still replaces the last`, async () => {
    const store = make({ n: 0 }), a = carefulStore(store), b = carefulStore(store);
    await Promise.all([a.inputs(ID), b.inputs(ID)]);
    await a.putInput(ID, "setup", { rows: { n: 1 }, at: AT });
    await a.putInput(ID, "setup", { rows: { n: 2 }, at: AT });
    await assert.rejects(b.putInput(ID, "setup", { rows: { n: 9 }, at: AT }), Stale);
    await b.putInput(ID, "invoices", { ...FILE, name: "again.csv", at: AT });
    const got = await store.inputs(ID);
    assert.deepEqual([got.setup, got.files.invoices], [{ n: 2 }, "again.csv"]);
  });
}

test("database: a file taken back out leaves the day the file before it came; a setup's time only moves on", async () => {
  const store = stores.database({ n: 0 }), s = carefulStore(store), before = "2026-11-01T09:00:00.000Z";
  await s.inputs(ID);
  assert.equal(await s.putInput(ID, "invoices", { ...FILE, at: before }), before);
  assert.equal((await store.inputs(ID)).received.invoices, before);
  assert.equal(await s.putInput(ID, "setup", { rows: { n: 1 }, at: before }), "2026-11-30T18:00:00.001Z");
});

test("it stops trying in the end, and any other failure is not tried again", async () => {
  let n = 0;
  await assert.rejects(redoIfStale(stores.memory(), async () => { n++; throw new Stale("setup"); }, { tries: 3 }), Stale);
  await assert.rejects(redoIfStale(stores.memory(), async () => { n += 10; throw new Error("down"); }), /down/);
  assert.equal(n, 13);
});
