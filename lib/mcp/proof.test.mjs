// The proof tools against the engine's own golden export (scripts/proof-seal.golden.json):
// where each call stands, finding a call, and the seal check, which must say "holds" for the
// golden Record and "does NOT hold" for every way the engine's golden file tampers with it.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { REFEREE_CALL, globalA, goldenExport, recordA, tampered } from "./fixtures.mjs";
import { ToolError } from "./protocol.js";
import { bundleOf, checkSealAnswer, findCall, getCallAnswer, gradeWord, money2, myProofAnswer, shapeRecord, usd } from "./proof.js";

const TODAY = "2026-11-30";
const rec = (payload = recordA()) => shapeRecord(payload, TODAY);

test("each call stands where its row says: graded inside its sealed range, closed, open, open with a grade due", () => {
  const r = rec();
  const by = Object.fromEntries(r.calls.map((c) => [c.ref, c]));
  assert.equal(by.d0000001.status, "graded");
  assert.equal(by.d0000001.grade.against_range, "inside");
  assert.deepEqual(by.d0000001.range, { low_usd: 120, high_usd: 690.5, sealed: true }); // the sealed band, from the called entry
  assert.equal(by.d0000001.grade.kind, "direct");
  assert.equal(by.d0000002.status, "closed");
  assert.equal(by.d0000003.status, "open");
  assert.equal(by.e0000004.status, "open");
  assert.equal(by.e0000004.graded_how.kind, "price realised");
  assert.equal(by.e0000004.graded_how.due_by, "2027-01-17");
  assert.equal(by.e0000004.seal, null);
  assert.equal(by.d0000001.seal, goldenExport().entries[0].leaf.slice(0, 12));
  assert.deepEqual(r.summary.next_grade_due, { ref: "e0000004", move: REFEREE_CALL.action_text, by: "2027-01-17" });
});

test("a grade below or above its range is called that, and an overdue grade says it is not in yet", () => {
  const p = recordA();
  const ref = p.calls.find((c) => c.id === REFEREE_CALL.id);
  Object.assign(ref, { measured_impact_usd: 600, measured_at: "2027-01-18T00:00:00Z", attribution: "price_realised", status: "done" });
  let c = rec(p).calls.find((x) => x.ref === "e0000004");
  assert.equal(c.grade.against_range, "below");
  assert.match(c.standing, /Graded price realised on Jan 18, 2027: \$600 a month, below its range \(not sealed\) of \$900 to \$1,200\./);
  ref.measured_impact_usd = 1300;
  assert.equal(rec(p).calls.find((x) => x.ref === "e0000004").grade.against_range, "above");
  const late = recordA();
  late.calls.find((x) => x.id === REFEREE_CALL.id).evidence.grade.by = "2026-11-01";
  c = shapeRecord(late, TODAY).calls.find((x) => x.ref === "e0000004");
  assert.match(c.standing, /was due by Nov 1, 2026 and is not in yet/);
});

test("declined and lapsed calls are not made, and are told apart", () => {
  const p = recordA();
  p.calls.push({ ...REFEREE_CALL, id: "f0000005-0000-4000-8000-000000000005", status: "declined" });
  p.calls.push({ ...REFEREE_CALL, id: "f0000006-0000-4000-8000-000000000006", status: "lapsed" });
  const r = rec(p);
  assert.equal(r.summary.not_made, 2);
  assert.match(r.calls.find((c) => c.ref === "f0000005").standing, /declined/);
  assert.match(r.calls.find((c) => c.ref === "f0000006").standing, /Nobody answered/);
});

test("a call is found by its reference or its seal; too short, unknown or shared is named", () => {
  const r = rec();
  assert.equal(findCall(r, "d0000001").ref, "d0000001");
  assert.equal(findCall(r, goldenExport().entries[1].leaf.slice(0, 12)).ref, "d0000002");
  assert.throws(() => findCall(r, "d0"), { message: /4 or more characters/ });
  assert.throws(() => findCall(r, "ffff"), { message: /No call on this proof starts with "ffff"\. The calls are: d0000001/ });
  assert.throws(() => findCall(r, "d000"), { message: /3 calls start with "d000"/ });
  assert.throws(() => findCall(r, "d000"), ToolError);
});

test("figures from the proof are never rounded: $690.50 is $690.50", () => {
  assert.equal(usd(690.5), "$690.50");
  assert.equal(usd(1050), "$1,050");
  assert.equal(usd(-12.5), "−$12.50");
  const text = getCallAnswer(findCall(rec(), "d0000001")).text;
  assert.match(text, /\$412\.37, in a sealed range of \$120 to \$690\.50/);
});

test("my_proof: the summary, a row per call, and an empty proof says what it holds", () => {
  const out = myProofAnswer(rec());
  assert.match(out.text, /4 calls: 2 open, 1 graded, 1 closed without a grade\./);
  assert.match(out.text, /1 inside, 0 above, 0 below/);
  assert.equal(out.data.calls.length, 4);
  const empty = myProofAnswer(shapeRecord({ client: { company_name: "X" }, calls: [], seals: [], public_head: null }, TODAY));
  assert.match(empty.text, /It holds no calls yet\. A list you keep is written here the day it first shows somebody/);
});

test("the export file built here is the engine's export, entry for entry", () => {
  const golden = goldenExport();
  const built = bundleOf(rec(), globalA(), golden.generated_at);
  const { algorithm, ...want } = golden;
  assert.ok(algorithm);
  assert.deepEqual(built, want);
});

test("the golden Record holds, all of it and call by call", () => {
  const all = checkSealAnswer(rec(), globalA());
  assert.equal(all.data.status, "holds");
  assert.match(all.text, /## The seal check: it holds/);
  assert.match(all.text, /9 leaves from your first entry lead to the public head/);
  const one = checkSealAnswer(rec(), globalA(), { call: "d0000001" });
  assert.equal(one.data.status, "holds");
  assert.deepEqual(one.data.matches_now.map((m) => m.same), [true, true, true]);
  assert.equal(checkSealAnswer(rec(), globalA(), { call: "e0000004" }).data.status, "not_sealed");
});

/** The golden tamper cases, applied to what the database would return instead of to the export. */
function applyTamper(t) {
  const p = recordA();
  const g = globalA();
  if (t.remove) {
    if (t.remove[0] !== "entries") return null;
    p.seals.splice(t.remove[1], 1);
    return { p, g };
  }
  for (const [path, value] of t.set) {
    let target;
    let rest;
    if (path[0] === "entries") { target = p.seals[path[1]]; rest = path.slice(2); }
    else if (path[0] === "evidence") {
      const ev = p.calls.find((c) => c.id === path[1]).evidence;
      if (path[2] === "before") { target = ev; rest = path.slice(3); } else { target = ev.after; rest = path.slice(3); }
    } else if (path[0] === "global") { target = g; rest = path.slice(1); }
    else return null;
    for (const k of rest.slice(0, -1)) target = target[k];
    target[rest[rest.length - 1]] = value;
  }
  return { p, g };
}

test("every way the engine's golden file tampers with a Record, the check says it does NOT hold", () => {
  let ran = 0;
  for (const t of tampered()) {
    const applied = applyTamper(t);
    if (!applied) continue;
    ran += 1;
    const out = checkSealAnswer(shapeRecord(applied.p, TODAY), applied.g);
    assert.equal(out.data.status, "broken", t.name);
    assert.ok(out.data.problems.some((x) => x.check === t.check), `${t.name}: wanted ${t.check}, got ${JSON.stringify(out.data.problems)}`);
    assert.match(out.text, /it does NOT hold/, t.name);
  }
  assert.equal(ran, tampered().length, "every golden tamper case maps onto what the database returns");
});

test("a call edited on the proof after it was sealed is caught, though every hash still adds up", () => {
  const p = recordA();
  p.calls.find((c) => c.id.startsWith("d0000001")).action_text = "Raise the tune-up by 40%.";
  const out = checkSealAnswer(rec(p), globalA(), { call: "d0000001" });
  assert.equal(out.data.status, "broken");
  assert.match(out.text, /the move's words on your proof now differ from what was sealed/);
});

test("a value the owner kept is found, or named as missing", () => {
  const head = globalA().head;
  assert.match(checkSealAnswer(rec(), globalA(), { witness: head }).text, /is in this proof/);
  const out = checkSealAnswer(rec(), globalA(), { witness: "f".repeat(64) });
  // a value the proof lacks is its own finding: never "does NOT hold" when every hash adds up
  assert.equal(out.data.status, "witness_not_found");
  assert.match(out.text, /## The seal check: your proof holds; the value you kept is not in it/);
  assert.match(out.text, /is NOT in this proof/);
  assert.match(out.text, /First check the value was copied exactly/);
  assert.doesNotMatch(out.text, /it does NOT hold/);
});

test("on a Record with nothing sealed, a kept value is not a false alarm and the chain is not 'unreadable'", () => {
  const empty = shapeRecord({ client: { company_name: "X" }, calls: [], seals: [], public_head: { head: "0".repeat(64), entries: 0 } }, TODAY);
  const out = checkSealAnswer(empty, null, { witness: "abcdef123456" });
  assert.equal(out.data.status, "empty");
  assert.match(out.text, /holds no sealed entries yet.*\n\nSo the value you kept cannot be in it yet\. Check it was copied/s);
  assert.doesNotMatch(out.text, /does NOT hold|could not be read|most serious/);
});

test("a problem elsewhere is mentioned when one call is checked", () => {
  const { p, g } = applyTamper(tampered().find((t) => t.check === "leaf"));
  const out = checkSealAnswer(shapeRecord(p, TODAY), g, { call: "d0000001" });
  assert.equal(out.data.problems_elsewhere, 1);
  assert.match(out.text, /1 other entry does not check/);
});

test("a range that was never sealed is never called sealed, and is left out of the sealed counts", () => {
  const p = recordA();
  Object.assign(p.calls.find((c) => c.id === REFEREE_CALL.id), { measured_impact_usd: 1000, measured_at: "2027-01-18T00:00:00Z", attribution: "price_realised", status: "done" });
  const r = rec(p);
  const c = r.calls.find((x) => x.ref === "e0000004");
  assert.equal(c.range.sealed, false);
  const all = `${getCallAnswer(c).text}\n${myProofAnswer(r).text}`;
  assert.doesNotMatch(getCallAnswer(c).text, /sealed range/);
  assert.match(getCallAnswer(c).text, /in a range of \$900 to \$1,200 a month \(not sealed\)/);
  assert.match(c.standing, /inside its range \(not sealed\) of \$900 to \$1,200/);
  assert.match(all, /\$900 to \$1,200 a month \(not sealed\)/);
  // d0000001 is the only graded call with a sealed range
  assert.deepEqual(r.summary.graded_against_sealed_range, { inside: 1, above: 0, below: 0 });
});

test("the full leaf a call prints, passed back as a witness, is found: never a false alarm", () => {
  const r = rec();
  const leaf = findCall(r, "d0000001").sealed.leaf;
  assert.ok(getCallAnswer(findCall(r, "d0000001")).text.includes(leaf));
  const out = checkSealAnswer(r, globalA(), { call: "d0000001", witness: leaf });
  assert.equal(out.data.status, "holds");
  assert.deepEqual(out.data.witness, { value: leaf, found: true, leaf_of_entry: 1 });
  assert.match(out.text, /is in this proof \(the leaf of entry 1\)/);
  // the 12-character seal from the email works too
  assert.equal(checkSealAnswer(r, globalA(), { witness: leaf.slice(0, 12) }).data.witness.found, true);
});

test("when the public chain cannot be read, the check says so and never says it holds outright", () => {
  const out = checkSealAnswer(rec(), null);
  assert.equal(out.data.status, "holds_own_chain_only");
  assert.match(out.text, /## The seal check: your own chain holds; the public chain was not checked/);
  assert.doesNotMatch(out.text, /## The seal check: it holds/);
});

test("without a witness the check says what it compared against, and how to do better", () => {
  assert.match(checkSealAnswer(rec(), globalA()).text, /pass the seal printed in the call's email, or a head you saved earlier, as witness/);
  assert.doesNotMatch(checkSealAnswer(rec(), globalA(), { witness: globalA().head }).text, /pass the seal printed/);
});

test("dollars compare the way the engine's money() rounds: half away from zero on the decimal", () => {
  assert.equal(money2(2.675), "2.68");
  assert.equal(money2(1.005), "1.01");
  assert.equal(money2(120.004), "120.00");
  assert.equal(money2(690.5), "690.50");
  assert.equal(money2(1050), "1050.00");
  assert.equal(money2(-0.005), "-0.01");
  assert.equal(money2(0), "0.00");
  assert.equal(money2("412.37"), "412.37");
  assert.equal(money2(null), null);
});

test("an older grade whose kind was never recorded says so, never 'Graded unrecorded'", () => {
  const p = recordA();
  Object.assign(p.calls.find((c) => c.id === REFEREE_CALL.id), { measured_impact_usd: 92, measured_at: "2026-08-27T00:00:00Z", attribution: null, status: "done" });
  const c = rec(p).calls.find((x) => x.ref === "e0000004");
  assert.doesNotMatch(c.standing, /Graded unrecorded/);
  assert.match(c.standing, /^Graded on Aug 27, 2026: \$92 a month, .*What kind of grade it is was not written down\.$/);
});

test("a Record with nothing sealed says so plainly", () => {
  const p = recordA();
  p.seals = [];
  const text = myProofAnswer(rec(p)).text;
  assert.match(text, /None of these calls is on the Seal yet/);
  assert.doesNotMatch(text, /0 entries/);
});

test("grade words come from the engine's one list", () => {
  assert.equal(gradeWord("price_realised"), "price realised");
  assert.equal(gradeWord("none"), "unmeasurable");
  assert.equal(gradeWord(null), "not written down");
});
