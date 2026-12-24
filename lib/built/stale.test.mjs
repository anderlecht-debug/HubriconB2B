// software_check says when no check of a piece would notice a figure going stale (lib/built/stale.js). What the frame counts is in scripts/verify/built_screen.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { endsOf, staleSaid } from "./stale.js";
import { ranSaid } from "../mcp/software.js";

const T = (means) => ({ type: "text", means }), D = (means) => ({ type: "date", means }), kind = (id, properties) => ({ id, name: id, plural: `${id}s`, means: `one ${id}`, key: id, properties: { [id]: T("which"), ...properties } });
const HIRE = { name: "Hires", does: "What is out.", today: [], checks: ["one"], adds: [kind("hire", { out: D("the day it went"), ends: D("its last day"), rate: { type: "number", unit: "$", means: "a day" } }), kind("return", { hire: T("which one"), back: D("the day it came") })], changes: [{ kind: "hire", may: ["add", "edit"], roles: [] }, { kind: "return", may: ["add"], roles: [] }] };
const ok = (more = {}) => ({ name: "one", ok: true, ...more });

test("checks that only ever look once are told so, whatever the piece is", () => {
  assert.deepEqual(endsOf(HIRE), ["hire.ends"]); const [first, second, ...more] = staleSaid(HIRE, [ok()]); assert.deepEqual(more, []);
  assert.match(first, /^No check changes anything and then reads a figure again/); assert.match(second, /^It keeps hire\.ends, and no check looks at one whose day has passed\. Enter one with "-1" there/);
});
test("a kind that nothing changes a second time is named, and so is each end no check goes past", () => {
  assert.deepEqual(staleSaid(HIRE, [ok({ again: ["hire"], past: ["hire.ends"] })]).map((x) => x.slice(0, 29)), ["No check changes return once "]);
  assert.deepEqual(staleSaid(HIRE, [ok({ again: ["hire"] }), ok({ again: ["return"], past: ["hire.ends", "hire.out"] })]), []);
  // one that failed or ran out of time has shown nothing
  assert.match(staleSaid(HIRE, [ok(), { ...ok({ again: ["hire", "return"], past: ["hire.ends"] }), ok: false }])[0], /^No check changes anything/); assert.deepEqual(staleSaid(HIRE, []), [], "and with no check there is another line for that");
  // a piece that keeps nothing has nothing of its own to go stale
  assert.deepEqual(staleSaid({ ...HIRE, adds: [], changes: [] }, [ok()]), []);
});
test("it is a plain line in the answer of software_check, and nothing to put right", () => {
  const r = { width: 1200, drawn: "x", checks: [ok()], roles: [] }, says = ranSaid(r, HIRE); assert.match(says, /Nothing went wrong\./); assert.match(says, /What could go stale unseen:\n- No check changes anything/); assert.doesNotMatch(says, /To put right/);
  // a page made for a button that nothing pressed is said to be unseen; one that was pressed, or a plain print of the screen, isn't
  const button = { "app.js": 'kit.button("Print it", () => hub.print(slip))' }; assert.match(ranSaid({ ...r, pressed_paper: false }, HIRE, button), /no check or look presses one, so nobody has seen that page/); assert.doesNotMatch(ranSaid(r, HIRE, button), /has seen that page/); assert.doesNotMatch(ranSaid({ ...r, pressed_paper: false }, HIRE, { "app.js": "hub.print()" }), /has seen that page/);
  assert.doesNotMatch(ranSaid({ ...r, checks: [ok({ again: ["hire", "return"], past: ["hire.ends"] })] }, HIRE), /go stale/);
});
