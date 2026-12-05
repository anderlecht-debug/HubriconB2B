// The export read on /start, carried into setup (lib/carry.js): what is kept, for whom, and when the owner app
// sends it, keeps it or drops it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CARRY_MAX_CHARS, CARRY_MS, KEPT, carryAgain, carryOf, carrySaid, carryWhen, keptDo, markOf } from "./carry.js";

const NOW = Date.parse("2026-12-04T18:00:00Z");
const SIT_A = `${"a".repeat(24)}${"x".repeat(60)}`;
const SIT_B = `${"b".repeat(24)}${"x".repeat(60)}`;
const TEXT = "Customer,Invoice Date,Product,Amount\n\"Joe's Diner\",2026-11-02,\"Fryer oil\",120.00\n";
const made = (over = {}) => carryOf({ name: "invoices.csv", text: TEXT, lines: 1, sitting: SIT_A, session: "cs_test_1", now: NOW, ...over });

test("a record names the file, its lines, the card page and the start of the sitting it was made for", () => {
  const rec = made();
  assert.deepEqual(rec, { name: "invoices.csv", text: TEXT, lines: 1, for: "a".repeat(24), session: "cs_test_1", saved_at: NOW });
  // the mark is the token's start, never the token: a record cannot be used as a sitting
  assert.equal(markOf(SIT_A), "a".repeat(24));
  assert.ok(!JSON.stringify(rec).includes(SIT_A));
  assert.equal(markOf("short"), null);
  assert.equal(markOf(null), null);
  assert.equal(markOf(`${SIT_A} `), null);
});

test("nothing is kept that could not be carried", () => {
  assert.equal(made({ sitting: null }), null, "no sitting: the app would ask for a sign-in, and nothing rides on that");
  assert.equal(made({ sitting: "not a sitting" }), null);
  assert.equal(made({ session: null }), null);
  assert.equal(made({ text: null }), null, "rows that could not be put back on their own lines");
  assert.equal(made({ text: "" }), null);
  assert.equal(made({ lines: 0 }), null);
  assert.equal(made({ lines: 1.5 }), null);
  assert.equal(made({ text: "x".repeat(CARRY_MAX_CHARS + 1) }), null, "larger than /api/owner takes as one file");
  assert.ok(made({ text: "x".repeat(CARRY_MAX_CHARS) }));
  // a name is kept to what the route keeps of one
  assert.equal(made({ name: "n".repeat(500) }).name.length, 200);
  assert.equal(made({ name: "" }).name, "invoices.csv");
});

test("the card-saved page opened again: the same record, for the sitting given this time", () => {
  const rec = made();
  const again = carryAgain(rec, { sitting: SIT_B, session: "cs_test_1", now: NOW + 60_000 });
  assert.deepEqual(again, { ...rec, for: "b".repeat(24) });
  assert.equal(again.saved_at, NOW, "its day is counted from when it was first written");
  assert.equal(carryAgain(rec, { sitting: SIT_B, session: "cs_test_2", now: NOW }), null, "another card page's record");
  assert.equal(carryAgain(rec, { sitting: null, session: "cs_test_1", now: NOW }), null);
  assert.equal(carryAgain(rec, { sitting: SIT_B, session: "cs_test_1", now: NOW + CARRY_MS }), null, "a day old");
  assert.equal(carryAgain(null, { sitting: SIT_B, session: "cs_test_1", now: NOW }), null);
  assert.equal(carryAgain({ ...rec, text: 5 }, { sitting: SIT_B, session: "cs_test_1", now: NOW }), null);
});

test("the owner app sends it only into a setup still waiting for its sales file, under the sitting it was made for", () => {
  const rec = made();
  const waiting = { open: true, sales: false };
  assert.equal(carryWhen(rec, { sitting: SIT_A, setup: waiting, now: NOW + 1000 }), "send");
  // another business's sitting on this device, or none: it is left where it is, and never sent
  assert.equal(carryWhen(rec, { sitting: SIT_B, setup: waiting, now: NOW }), "keep");
  assert.equal(carryWhen(rec, { sitting: null, setup: waiting, now: NOW }), "keep");
  assert.equal(carryWhen(rec, { sitting: "junk", setup: waiting, now: NOW }), "keep");
  // its own business already has its sales file, or has opened its tree: never needed
  assert.equal(carryWhen(rec, { sitting: SIT_A, setup: { open: true, sales: true }, now: NOW }), "drop");
  assert.equal(carryWhen(rec, { sitting: SIT_A, setup: { open: false, sales: false }, now: NOW }), "drop");
  // the view not known: nothing is decided
  assert.equal(carryWhen(rec, { sitting: SIT_A, now: NOW }), "keep");
  assert.equal(carryWhen(null, { sitting: SIT_A, setup: waiting, now: NOW }), "keep");
  assert.equal(carryWhen(undefined), "keep");
});

test("a day after it was written it is dropped, whoever looks", () => {
  const rec = made();
  const waiting = { open: true, sales: false };
  assert.equal(carryWhen(rec, { sitting: SIT_A, setup: waiting, now: NOW + CARRY_MS - 1 }), "send");
  for (const sitting of [SIT_A, SIT_B, null]) {
    assert.equal(carryWhen(rec, { sitting, setup: waiting, now: NOW + CARRY_MS }), "drop");
    assert.equal(carryWhen(rec, { sitting, now: NOW + CARRY_MS }), "drop");
  }
  // a clock set back does not make it last longer than its day, and what is not a record is not kept
  assert.equal(carryWhen(rec, { sitting: SIT_A, setup: waiting, now: NOW - 3600_000 }), "drop");
  for (const junk of [{}, "text", 7, { ...rec, for: "short" }, { ...rec, lines: "many" }, { ...rec, text: "x".repeat(CARRY_MAX_CHARS + 1) }]) {
    assert.equal(carryWhen(junk, { sitting: SIT_A, setup: waiting, now: NOW }), "drop");
  }
  assert.equal(CARRY_MS, 24 * 60 * 60 * 1000);
  // the record keeps the clock of the reading it came from (carryOf's `now` is when that reading was kept): a
  // reading kept 23 hours before the card was saved leaves a record with one hour, not another day
  const late = made({ now: NOW - 23 * 3600_000 });
  assert.equal(carryWhen(late, { sitting: SIT_A, setup: waiting, now: NOW }), "send");
  assert.equal(carryWhen(late, { sitting: SIT_A, setup: waiting, now: NOW + 3600_000 }), "drop");
  assert.equal(carryAgain(late, { sitting: SIT_B, session: "cs_test_1", now: NOW + 1800_000 }).saved_at, NOW - 23 * 3600_000, "opened again, it is no younger");
  // and what /api/owner takes as one file is what a record may hold
  assert.match(readFileSync(new URL("./owner_route.js", import.meta.url), "utf8"), new RegExp(`const MAX_FILE_CHARS = ${CARRY_MAX_CHARS.toLocaleString("en-US").replace(/,/g, "_")};`));
});

test("the line under the button says what pressing it sends, before it is pressed", () => {
  assert.equal(carrySaid(made({ lines: 7195 })),
    "invoices.csv goes with you. Pressing the button sends the 7,195 lines you read here to your Hubricon account, as 01 Your sales.");
  assert.match(carrySaid(made()), /sends the 1 line you read here/);
  assert.equal(carrySaid(null), "");
  assert.equal(carrySaid({}), "");
  // it says what it is, and announces no absence
  assert.doesNotMatch(carrySaid(made()), /\bnew\b|no clients?|results yet|\byet\b|\bnot\b/i);
});

// A store that behaves as the browser's does for what the two pages ask of it: opened by name and version, its one
// object store made on the first open, a request's result read when its transaction completes.
function fakeIdb() {
  const dbs = new Map();
  const later = (fn) => setTimeout(fn, 0);
  return {
    opened: [],
    open(name, version) {
      this.opened.push([name, version]);
      const req = {};
      later(() => {
        let stores = dbs.get(name);
        const db = {
          createObjectStore: (s) => { stores.set(s, new Map()); },
          transaction: (s, mode) => {
            if (!stores.has(s)) throw new Error(`no object store ${s}`);
            const tx = {};
            const kept = stores.get(s);
            tx.objectStore = () => ({
              get: (k) => ({ result: structuredClone(kept.get(k)) }),
              put: (v, k) => { if (mode !== "readwrite") throw new Error("read only"); kept.set(k, structuredClone(v)); return { result: k }; },
              delete: (k) => { if (mode !== "readwrite") throw new Error("read only"); kept.delete(k); return { result: undefined }; },
            });
            later(() => tx.oncomplete?.());
            return tx;
          },
        };
        req.result = db;
        if (!stores) { stores = new Map(); dbs.set(name, stores); req.onupgradeneeded?.(); }
        req.onsuccess?.();
      });
      return req;
    },
  };
}

test("both pages open the one store the same way, whichever opens it first", async () => {
  assert.deepEqual(KEPT, { name: "hubricon-start", version: 1, store: "reading", reading: "current", carry: "carry" });
  const idb = fakeIdb();
  // the owner app looks before /start ever kept anything: the store is made, and there is nothing in it
  assert.equal(await keptDo("readonly", (s) => s.get(KEPT.carry), idb), undefined);
  const rec = made();
  await keptDo("readwrite", (s) => s.put(rec, KEPT.carry), idb);
  await keptDo("readwrite", (s) => s.put({ files: [] }, KEPT.reading), idb);
  assert.deepEqual(await keptDo("readonly", (s) => s.get(KEPT.carry), idb), rec);
  await keptDo("readwrite", (s) => s.delete(KEPT.carry), idb);
  assert.equal(await keptDo("readonly", (s) => s.get(KEPT.carry), idb), undefined);
  // the reading beside it is its own key, untouched
  assert.deepEqual(await keptDo("readonly", (s) => s.get(KEPT.reading), idb), { files: [] });
  assert.ok(idb.opened.every(([name, version]) => name === "hubricon-start" && version === 1));
});
