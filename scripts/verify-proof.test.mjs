// Pins scripts/verify-proof.mjs to values the Python engine produced
// (scripts/proof-seal.golden.json, written by engine/scripts/seal_golden.py;
// engine/tests/test_seal.py pins seal.py to the same file). If a byte
// canonicalises one way in Python and another here, one side fails.
//   node --test scripts/verify-proof.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { deflateRawSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import {
  FORMAT, GENESIS, SealError, canonicalize, sha256, leafOf, link, verifyBundle, readZipEntry, loadBundle, locate, cleanHash,
} from "./verify-proof.mjs";
import * as page from "../assets/verify.js";

const golden = JSON.parse(readFileSync(new URL("./proof-seal.golden.json", import.meta.url)));
const SCRIPT = fileURLToPath(new URL("./verify-proof.mjs", import.meta.url));
const clone = (v) => JSON.parse(JSON.stringify(v));
const coreOf = (src) => src.slice(src.indexOf("// ---- core: begin"), src.indexOf("// ---- core: end ----"));

function mutate(bundle, t) {
  const b = clone(bundle);
  for (const [path, value] of t.set ?? []) {
    let o = b;
    for (const p of path.slice(0, -1)) o = o[p];
    o[path.at(-1)] = value;
  }
  if (t.remove) {
    let o = b;
    for (const p of t.remove.slice(0, -1)) o = o[p];
    o.splice(t.remove.at(-1), 1);
  }
  return b;
}

// A zip the way Python's zipfile writes one (local headers, a central
// directory, the end record), stored or deflated. CRCs are left at zero: the
// reader under test trusts the hashes inside the file, not the archive's.
function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const body = f.method === 8 ? deflateRawSync(f.data) : f.data;
    const name = Buffer.from(f.name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(f.method, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(f.method, 10);
    dir.writeUInt32LE(body.length, 20);
    dir.writeUInt32LE(f.data.length, 24);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt32LE(offset, 42);
    parts.push(local, name, body);
    central.push(dir, name);
    offset += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

test("canonical JSON is byte-for-byte what the engine hashed", () => {
  for (const c of golden.canonical) {
    assert.equal(canonicalize(c.value), c.canonical);
    assert.equal(sha256(Buffer.from(c.canonical, "utf8")), c.sha256);
  }
});

test("key order is by UTF-16 code unit, and numbers print as ECMAScript prints them", () => {
  // an astral character (U+1F600, a surrogate pair from 0xD83D) sorts before U+FF01
  assert.equal(canonicalize({ "！": 1, "\u{1F600}": 2, b: 3, A: 4 }), '{"A":4,"b":3,"\u{1F600}":2,"！":1}');
  assert.equal(canonicalize([1e21, 1e-7, 1e-6, -0, 100, 5e-324]), "[1e+21,1e-7,0.000001,0,100,5e-324]");
  assert.throws(() => canonicalize(NaN), SealError);
  assert.throws(() => canonicalize(Infinity), SealError);
  assert.throws(() => canonicalize("\ud800"), SealError, "a lone surrogate has no UTF-8 form");
  assert.throws(() => canonicalize({ a: undefined }), SealError);
});

test("the leaves and heads of the golden chain", () => {
  const { documents, leaves, heads } = golden.chain;
  let h = GENESIS;
  documents.forEach((doc, i) => {
    assert.equal(leafOf(doc), leaves[i]);
    h = link(h, leaves[i]);
    assert.equal(h, heads[i]);
  });
  assert.throws(() => link(GENESIS, "abc"), SealError, "a truncated leaf never chains silently");
});

test("the golden export is intact: every entry, the double entry, the evidence, the global chain", () => {
  const r = verifyBundle(golden.export);
  assert.deepEqual(r.problems, []);
  assert.equal(r.status, "ok");
  assert.equal(r.entries, 6);
  assert.equal(r.called, 3);
  assert.equal(r.measured, 3);
  assert.equal(r.global_head, golden.export.global.head);
  assert.equal(golden.export.format, FORMAT);
});

test("each tampering fails at the entry it touched, with the check that caught it", () => {
  for (const t of golden.tampered) {
    const r = verifyBundle(mutate(golden.export, t));
    assert.equal(r.status, "broken", t.name);
    assert.equal(r.first_broken_seq, t.first_broken_seq, t.name);
    assert.ok(r.problems.some((p) => p.check === t.check && p.seq === t.first_broken_seq),
      `${t.name}: expected ${t.check} at ${t.first_broken_seq}, got ${JSON.stringify(r.problems)}`);
  }
});

test("a consistent rewrite verifies on its own and is caught by any witness it could not rewrite", () => {
  const { bundle, witness_that_catches_it, witness_it_still_has } = golden.rewritten;
  assert.equal(verifyBundle(bundle).status, "ok");
  for (const w of witness_that_catches_it) {
    const r = verifyBundle(bundle, [w]);
    assert.equal(r.status, "broken");
    assert.deepEqual(r.problems.map((p) => p.check), ["witness"]);
  }
  assert.equal(verifyBundle(bundle, witness_it_still_has).status, "ok");
  assert.equal(verifyBundle(golden.export, witness_that_catches_it).status, "ok", "the untouched Record holds them");
});

test("the export zip is read directly, stored or deflated", () => {
  const data = Buffer.from(JSON.stringify(golden.export), "utf8");
  for (const method of [0, 8]) {
    const buf = zip([{ name: "MANIFEST.txt", data: Buffer.from("x"), method }, { name: "proof-seal.json", data, method }]);
    assert.deepEqual(JSON.parse(readZipEntry(buf, "proof-seal.json").toString("utf8")), golden.export);
    assert.equal(readZipEntry(buf, "absent.json"), null);
  }
  assert.throws(() => readZipEntry(Buffer.from("not a zip at all, just text"), "proof-seal.json"));
});

test("the command: exit 0 when intact, 1 at the first broken entry, 2 when unreadable", () => {
  const dir = mkdtempSync(join(tmpdir(), "record-seal-"));
  const ok = join(dir, "export.zip");
  writeFileSync(ok, zip([{ name: "proof-seal.json", data: Buffer.from(JSON.stringify(golden.export)), method: 8 }]));
  assert.deepEqual(loadBundle(ok), golden.export);
  const older = join(dir, "older.zip");
  writeFileSync(older, zip([{ name: "record-seal.json", data: Buffer.from(JSON.stringify(golden.export)), method: 8 }]));
  assert.deepEqual(loadBundle(older), golden.export, "an export downloaded before 2026-12-19 still loads");
  let run = spawnSync(process.execPath, [SCRIPT, ok, "--list"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /OK — every entry matches its seal/);
  assert.match(run.stdout, /6 entries: 3 called, 3 measured/);

  const broken = join(dir, "proof-seal.json");
  writeFileSync(broken, JSON.stringify(mutate(golden.export, golden.tampered[0])));
  run = spawnSync(process.execPath, [SCRIPT, broken], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /BROKEN at entry 2/);

  run = spawnSync(process.execPath, [SCRIPT, ok, "--seal", "deadbeefdead"], { encoding: "utf8" });
  assert.equal(run.status, 1, "a seal the Record does not carry is a failure, not a shrug");

  const junk = join(dir, "junk.json");
  writeFileSync(junk, "{\"format\": \"something-else\"}");
  run = spawnSync(process.execPath, [SCRIPT, junk], { encoding: "utf8" });
  assert.equal(run.status, 2);
});

test("SHA-256 is computed in the core, and it is the same SHA-256 as Node's, at every length", () => {
  for (let n = 0; n <= 300; n++) {
    const b = randomBytes(n);
    assert.equal(sha256(b), createHash("sha256").update(b).digest("hex"), `${n} bytes`);
  }
  const big = randomBytes(1 << 20);
  assert.equal(sha256(big), createHash("sha256").update(big).digest("hex"), "a megabyte");
  assert.equal(sha256("é€😀"), createHash("sha256").update("é€😀", "utf8").digest("hex"), "a string is hashed as its UTF-8");
});

test("hubricon.com/verify runs the same core, byte for byte, and it needs no Node", () => {
  const script = readFileSync(new URL("./verify-proof.mjs", import.meta.url), "utf8");
  const browser = readFileSync(new URL("../assets/verify.js", import.meta.url), "utf8");
  const core = coreOf(script);
  assert.ok(core.length > 1000, "the core is marked in scripts/verify-proof.mjs");
  assert.equal(coreOf(browser), core, "assets/verify.js carries scripts/verify-proof.mjs's core unchanged: copy it across");
  assert.doesNotMatch(core, /\bBuffer\b|\bprocess\.|node:|require\(/, "nothing in the core is Node's");
  assert.doesNotMatch(browser, /^import\s/m, "the page imports nothing");
});

test("the browser's copy checks the golden export as the command does, and reads the zip itself", async () => {
  assert.deepEqual(page.verifyBundle(golden.export), verifyBundle(golden.export));
  for (const t of golden.tampered) assert.deepEqual(page.verifyBundle(mutate(golden.export, t)), verifyBundle(mutate(golden.export, t)), t.name);
  const data = Buffer.from(JSON.stringify(golden.export), "utf8");
  for (const method of [0, 8]) {
    const buf = zip([{ name: "MANIFEST.txt", data: Buffer.from("x"), method }, { name: "proof-seal.json", data, method }]);
    assert.deepEqual(await page.readRecord(new Uint8Array(buf)), golden.export, `zip method ${method}, through DecompressionStream`);
  }
  assert.deepEqual(await page.readRecord(new Uint8Array(data)), golden.export, "a bare proof-seal.json");
  await assert.rejects(page.readRecord(new Uint8Array(zip([{ name: "other.json", data, method: 8 }]))), /no proof-seal\.json/);
  // an export downloaded before 2026-12-19 holds the file under its old name, and still checks
  assert.deepEqual(await page.readRecord(new Uint8Array(zip([{ name: "record-seal.json", data, method: 8 }]))), golden.export, "an older export");
});

test("the browser's own Web Crypto agrees with the core on every leaf and link, and would say if it did not", async () => {
  const ok = await page.crossCheck(golden.export);
  assert.equal(ok.agree, true);
  assert.equal(ok.hashes, golden.export.entries.length * 3 + golden.export.global.leaves.length);
});

test("a head from a printed page: found at its place, grouped or bare, quoted or not; never vouched for alone", () => {
  const b = golden.export;
  const at4 = b.entries[3];
  const grouped = `"${at4.head.match(/.{8}/g).join(" ")}"`;
  assert.equal(cleanHash(grouped), at4.head);
  const hit = locate(b, grouped).hits;
  assert.deepEqual(hit.map((h) => [h.where, h.seq, h.of]), [["head", 4, 6]]);
  assert.equal(hit[0].sealed_at, at4.document.sealed_at);
  assert.deepEqual(locate(b, at4.leaf.slice(0, 12)).hits, [], "a measured entry's leaf is not an email's seal");
  assert.deepEqual(locate(b, b.entries[1].leaf.slice(0, 12)).hits.map((h) => [h.where, h.seq]), [["seal", 2]]);
  assert.deepEqual(locate(b, b.global.head).hits.map((h) => [h.where, h.global_seq]), [["global_chain", 9]]);
  assert.equal(locate(b, "not a hash").readable, false);

  const state = { record: b, result: verifyBundle(b), sample: false };
  assert.match(page.describeFind(state, grouped), /head after entry 4 of 6, sealed Oct 26, 2026\. Every entry up to it is exactly what it was/);
  assert.match(page.describeFind({ record: null }, grouped), /^Load the proof's export first\. A hash on its own proves nothing/);
  const broken = mutate(b, golden.tampered[0]);
  assert.match(page.describeFind({ record: broken, result: verifyBundle(broken) }, grouped), /did not pass the check above, so finding a hash in it would prove nothing/);
  // A Record rewritten consistently checks out on its own; the printed head it could not rewrite is not in it.
  const { bundle, witness_that_catches_it } = golden.rewritten;
  const rewritten = { record: bundle, result: verifyBundle(bundle) };
  assert.equal(rewritten.result.status, "ok");
  for (const w of witness_that_catches_it) assert.match(page.describeFind(rewritten, w), /^Not in this proof\./);
});

test("the published head is compared at the same position, and a gap is said to be a gap", () => {
  const b = golden.export;
  const state = { record: b, result: verifyBundle(b), sample: false };
  assert.match(page.describePublished({ head: b.global.head, entries: b.global.entries }, state), /matches/);
  assert.match(page.describePublished({ head: GENESIS, entries: b.global.entries }, state), /differ/);
  assert.match(page.describePublished({ head: GENESIS, entries: b.global.entries + 5 }, state), /Joining the two needs the fingerprints in between/);
  assert.match(page.describePublished({ head: b.global.head, entries: 9 }, { ...state, sample: true }), /sample is invented/);
});
