// Off on the live site until one setting says on and the database has its tables (lib/built/live.js): no tool, no door, no screen, no frame.
// The same on the production database's own shape is in scripts/trial/first_client.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import middleware, { answer } from "../../middleware.js";
import { NO_TABLES, SETTING, liveBuilt, softwareState } from "./live.js";
import { memoryBuilt } from "./store.js";

const answers = (error, asked = []) => ({ asked, from: (table) => ({ select: () => ({ limit: async () => { asked.push(table); return { data: error ? null : [], error }; } }) }) });
const db = answers(null), make = () => ({ here: true }), on = { [SETTING]: "on" }, MISSING = [{ code: "42P01", message: 'relation "public.built_business" does not exist' }, { code: "PGRST205", message: "Could not find the table 'public.built_business' in the schema cache" }];
test("on without its tables is off, said to Hagen once and in one line, and comes on by itself when they are there", async () => {
  for (const error of MISSING) {
    const lines = [], seen = new Map(), none = answers(error), ask = (db, at) => liveBuilt({ env: on, db, make, seen, now: () => at, tell: (l) => lines.push(l) });
    assert.equal(await ask(none, 0), null); assert.equal(await ask(none, 1000), null); assert.equal(none.asked.length, 1, "not asked at every page"); assert.equal(await ask(none, 61_000), null); assert.deepEqual(lines, [NO_TABLES]); assert.ok(!NO_TABLES.includes("\n"));
    assert.deepEqual((await ask(db, 130_000)).store, { here: true }); assert.deepEqual((await ask(none, 999_000)).store, { here: true }, "there once, there for good"); assert.equal(await softwareState({ env: on, db: none }), "no tables");
  }
  // a database that doesn't answer has not said no: nothing is switched off by a bad minute
  assert.deepEqual((await liveBuilt({ env: on, db: answers({ message: "timeout" }), make, seen: new Map(), tell: assert.fail })).store, { here: true }); await assert.rejects(softwareState({ env: on, db: answers({ message: "timeout" }) }));
  assert.equal(await softwareState({ env: {}, db }), "off"); assert.equal(await softwareState({ env: on, db }), "on");
});
test("only the setting at exactly on, with a database, turns it on", async () => {
  for (const v of [undefined, "", "off", "true", "1", "ON", " on"]) { const none = answers(null); assert.equal(await liveBuilt({ env: { [SETTING]: v }, db: none, make }), null, String(v)); assert.deepEqual(none.asked, [], "off asks the database nothing"); }
  assert.equal(await liveBuilt({ env: on, db: null, make }), null);
  const a = await liveBuilt({ env: on, db, make }), b = await liveBuilt({ env: on, db, make }); assert.deepEqual(a.store, { here: true }); assert.equal(a.cache, b.cache); assert.equal(a.limiter, b.limiter, "one count of calls a server, not one a call");
});
test("the store in memory won't start on the live site, and nothing in api/ asks for it", () => {
  const was = process.env.VERCEL_ENV; process.env.VERCEL_ENV = "production"; try { assert.throws(() => memoryBuilt(), /never the live site/); } finally { if (was === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = was; }
  for (const f of ["owner", "mcp"]) { const s = readFileSync(new URL(`../../api/${f}.js`, import.meta.url), "utf8"); assert.match(s, /liveBuilt\(/); assert.doesNotMatch(s, /memoryBuilt/); }
});
test("the frame's address is not there while it is off, and then only asked for bare", () => {
  const at = (q = "") => new Request(`https://www.hubricon.com/built-frame${q}`), was = process.env[SETTING]; delete process.env[SETTING];
  try { assert.equal(middleware(at(), { a: "context" }).status, 404); process.env[SETTING] = "on"; assert.equal(middleware(at(), {}).headers.get("x-middleware-next"), "1"); assert.equal(middleware(at("?x"), {}).status, 404); } finally { if (was === undefined) delete process.env[SETTING]; else process.env[SETTING] = was; }
  assert.equal(answer(at("?"), true).status, 404);
});
