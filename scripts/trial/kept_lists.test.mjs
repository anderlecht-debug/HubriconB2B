// The lists of the invented companies: plain facts of their own files, and never one of the old findings (docs/build/GAPS.md). There are no clients, so nobody
// has an old one; the code that reads one is still here, and one test holds that it opens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appOf } from "./serve.mjs";
import { COMPANIES } from "./companies.mjs";
import { FOUND } from "./old_findings.mjs";

async function shop(setup) {
  const app = await appOf({ day: 12, ...setup }), get = (p, headers = {}) => app.fetch(new Request(`http://127.0.0.1${p}`, { headers })), cookie = (await get("/")).headers.get("set-cookie").split(";")[0];
  const ask = async (q = "") => (await get(`/api/owner${q}`, { cookie })).json();
  return { view: (await ask()).view, open: async (name) => (await ask(`?business=${encodeURIComponent(new URLSearchParams({ tool: name }))}`)).html };
}

for (const key of Object.keys(COMPANIES)) test(`${key}: each list it keeps holds something, and none is an old finding`, async () => {
  const { view } = await shop({ key, lists: true });
  assert.equal(view.yours.lists.length, 5);
  for (const l of view.lists) { assert.ok(l.total > 0 && l.rows.length > 0, l.name); for (const r of FOUND) assert.doesNotMatch([l.name, l.said, ...l.columns.map((c) => c.label)].join("\n"), r, l.name); }
  assert.ok(view.lists.find((l) => l.name === "Jobs to finish").rows.every((r) => r.form), "a row that is work has its press");
});

test("a list kept from before 2026-12-29 still opens, with its rows", async () => {
  const { view, open } = await shop({ key: "ashgrove", lists: "before" });
  for (const name of ["Late on their usual", "Past due"]) { assert.ok(view.lists.find((l) => l.name === name)?.rows.length, name); const h = await open(name); assert.ok(h.includes(name) && /<tr\b/.test(h), name); }
});
