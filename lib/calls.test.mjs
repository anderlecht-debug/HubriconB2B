// Seal, act, grade (docs/history/SPEC.md section 7.5, task 5b): a find from Henderson becomes a call
// sealed before its action, the Record passes the verifier /verify runs, every grading rule holds,
// and a call's state only moves forward.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyBundle } from "../assets/verify.js";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { firstRun } from "./firstrun.js";
import { advance, callFromFind, emptyRecord, grade, sealCalled, sealMeasured } from "./calls.js";

const { files, golden } = build();
const find = firstRun(importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows).finds.find((f) => f.who === golden.slipping.account);
const d = callFromFind(find, { clientId: "henderson", directiveId: "d-1", issuedAt: "2026-11-30T09:02:00Z" });

test("a find becomes a call sealed before its action, and the Record passes the verifier", () => {
  let record = sealCalled(emptyRecord("henderson"), d, "2026-11-30T09:02:00Z");
  assert.equal(record.entries[0].entry, "called");
  assert.equal(record.entries[0].document.action_text, find.move);
  const g = grade(d, 190000);
  record = sealMeasured(record, d, { measuredUsd: g.creditedCents / 100, grade: "attributable", status: g.landed ? "landed" : "missed" }, "2026-12-30T10:00:00Z");
  const v = verifyBundle(record);
  assert.equal(v.status, "ok", JSON.stringify(v.problems));
  assert.deepEqual([v.called, v.measured], [1, 1]);
  // anything changed afterwards breaks it
  const edited = structuredClone(record);
  edited.entries[0].document.expected_usd = "99999.00";
  assert.equal(verifyBundle(edited).status, "broken");
});

test("a measurement cannot come before its call, and a call is sealed once", () => {
  assert.throws(() => sealMeasured(emptyRecord("henderson"), d, { measuredUsd: 10, grade: "direct", status: "landed" }, "2026-12-01T00:00:00Z"));
  const once = sealCalled(emptyRecord("henderson"), d, "2026-11-30T09:02:00Z");
  assert.throws(() => sealCalled(once, d, "2026-11-30T09:03:00Z"));
});

test("each grading rule: never above the promise, nothing under $25, credited once, and it has to last", () => {
  const promise = Math.round(d.band[1] * 100);
  assert.equal(grade(d, promise * 3).creditedCents, promise, "never above the promise");
  assert.equal(grade(d, 2499).creditedCents, 0, "under $25 counts nothing");
  const first = grade(d, promise);
  const again = grade(d, promise, { previousCreditedCents: first.creditedCents });
  assert.equal(again.deltaCents, 0, "credited once: the same dollars again add nothing");
  const later = grade(d, Math.round(promise / 2), { previousCreditedCents: first.creditedCents });
  assert.ok(later.deltaCents < 0, "it has to last: a later measurement that finds less takes credit back");
  assert.equal(grade(d, null, { measurable: false }).creditedCents, 0, "unmeasurable counts nothing");
  assert.equal(grade(d, Math.round(d.band[0] * 100)).landed, true);
  assert.equal(grade(d, Math.round(d.band[0] * 100) - 1).landed, false);
});

test("a call's state only moves forward", () => {
  assert.equal(advance("coming_up", "called"), "called");
  assert.equal(advance("coming_up", "stopped"), "stopped");
  assert.throws(() => advance("landed", "missed"));
  assert.throws(() => advance("called", "coming_up"));
  assert.throws(() => advance("out", "landed"), "a call is graded only once it is due");
});

test("the engine and the browser seal the same call to the same leaf (lib/calls.golden.json, written by the engine)", async () => {
  const { readFileSync } = await import("node:fs");
  const { leafOf } = await import("../assets/verify.js");
  const { calledDocument } = await import("./calls.js");
  const g = JSON.parse(readFileSync(new URL("./calls.golden.json", import.meta.url), "utf8"));
  const doc = calledDocument(g.directive, g.sealed_at);
  assert.deepEqual(doc, g.document);
  assert.equal(leafOf(doc), g.leaf);
});

test("a one-off find, a rebate's credit, is expected whole; a yearly worth is expected a twelfth at a time", () => {
  const f = { kind: "rebate", who: "S", move: "m", grade: "direct", rule: "REBATE", evidence: { file: "b", lines: [1] }, worth: { low: 92400, high: 92400 } };
  const opts = { clientId: "c", directiveId: "r-1", issuedAt: "2026-11-30T09:00:00Z" };
  assert.deepEqual(callFromFind({ ...f, once: true }, opts).band, [924, 924]);
  assert.deepEqual(callFromFind(f, opts).band, [77, 77]);
  assert.equal(grade(callFromFind({ ...f, once: true }, opts), 92400).creditedCents, 92400, "the whole credit, not capped at a month's twelfth");
});
