/** The digest a browser works out is the one node:crypto gives, so what an owner said is right stays said (lib/odd.js). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { sha256 } from "./sha256.js";

test("every length up to three blocks, and letters that are not plain, give node's own digest", () => {
  for (let n = 0; n < 200; n++) { const s = "Käse № 7 ".repeat(30).slice(0, n); assert.equal(sha256(s), createHash("sha256").update(s).digest("hex"), String(n)); }
});
