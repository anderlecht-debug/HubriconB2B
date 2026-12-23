// Off on the live site until one setting says on and there is a store over the database (lib/built/live.js): no tool, no door, no screen, no frame.
// The same on the production database's own shape is in scripts/trial/first_client.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import middleware, { answer } from "../../middleware.js";
import { SETTING, liveBuilt } from "./live.js";
import { memoryBuilt } from "./store.js";

const db = {}, make = () => ({ here: true });
test("only the setting at exactly on, with a database and a store over it, turns it on", () => {
  for (const v of [undefined, "", "off", "true", "1", "ON", " on"]) assert.equal(liveBuilt({ env: { [SETTING]: v }, db, make }), null, String(v));
  assert.equal(liveBuilt({ env: { [SETTING]: "on" }, db: null, make }), null); assert.equal(liveBuilt({ env: { [SETTING]: "on" }, db }), null, "no store over the database is written yet, so on is off too");
  const a = liveBuilt({ env: { [SETTING]: "on" }, db, make }), b = liveBuilt({ env: { [SETTING]: "on" }, db, make }); assert.deepEqual(a.store, { here: true }); assert.equal(a.cache, b.cache); assert.equal(a.limiter, b.limiter, "one count of calls a server, not one a call");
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
