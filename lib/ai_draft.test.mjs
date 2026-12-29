// A list the owner's own AI built, waiting for their yes (lib/ai_draft.js, docs/build/TOGETHER.md): what the draft says, what
// Argo checked, and what the yes and the no leave. The whole way, over the real connector: scripts/trial/together.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { filesMark } from "./files_mark.js";
import { ANSWERS, answerDraft, answered, answersSaid, draftLists, draftsOf, listsFirst, olderOf } from "./ai_draft.js";
import { arrivedLine, hereNow } from "./ai_here.js";
import { checksCard, versionsCard } from "./argo_page.js";
import { daySaid, historyOf, lastChange } from "./build_history.js";
import { MAX_OWN } from "./own.js";

const row = (when, who, cents, line, order) => ({ when, who, what: "Widget", code: "W1", qty: 1, unitCents: cents, cents, order, due: when, paid: null, line });
const rows = [row("2026-04-01", "Made-Up One", 10000, 2, "1"), row("2026-05-20", "Made-Up Two", 20000, 3, "2"), row("2026-06-01", "Made-Up Three", 30000, 4, "3")];
const over = (v) => ({ table: "orders", where: [{ field: "total_usd", op: ">", value: v }], group_by: [], measures: [], sort: [] });
const ask = (id, name, v, action = "keep_list") => ({ id, created_at: `2026-06-0${id}T12:00:00Z`, change: { action, target: { kind: "list", key: name }, args: action === "keep_list" ? { asked: "the big ones", query: over(v) } : {} } });
const inputs = (own = []) => ({ rows, bills: [], own, setup: {} });
const AT = "2026-06-10T12:00:00Z";

test("a draft says whose words it is in, what it reads and what is on it today, and Argo's checks passed", () => {
  const [d] = draftsOf([ask(1, "Big ones", 150)], inputs());
  assert.deepEqual([d.key, d.does, d.asked, d.today, d.on, d.why], ["ai:1", "keep", "the big ones", 2, false, null]);
  assert.match(d.said, /^Every morning: orders, where total over 150\.$/);
  assert.ok(d.checks.length >= 4 && d.checks.every((c) => c.ok));
  assert.match(checksCard(d), /Worked out on your own files: 2 on it today/);
});

test("a list its AI saw rows on and that finds none now is held, and never shown as empty", () => {
  const p = ask(1, "Big ones", 900), lost = { ...p, change: { ...p.change, found: 4 } }, [d] = draftsOf([lost], inputs()), says = "Your AI found 4 on it when it tried this, and it finds none now. Ask your AI to try it again.";
  assert.deepEqual([d.why, d.today], [says, 0]);
  assert.ok(!d.checks.some((c) => /nothing on it today/.test(c.says)) && d.checks.some((c) => c.ok === false && /found 4/.test(c.says)));
  assert.deepEqual(answerDraft(inputs(), lost, true, { at: AT }), { say: says });
  // the files it was tried on, and still none: held. Files that have changed since: empty is what the list should say
  const tried = (on) => ({ ...lost, change: { ...p.change, args: { ...p.change.args, tried: { found: 4, files: filesMark(on) } } } }), before = { ...inputs(), rows: rows.slice(0, 2) };
  assert.equal(draftsOf([tried(inputs())], inputs())[0].why, says);
  const [moved] = draftsOf([tried(before)], inputs());
  assert.deepEqual([moved.why, moved.today, moved.emptied, "tried" in moved.own], [null, 0, 4, false]);
  assert.match(checksCard(moved), /nothing on it today\. Your files changed since your AI tried it, when it found 4/);
  assert.equal(answerDraft(inputs(), tried(before), true, { at: AT }).status, "kept");
  assert.equal(draftsOf([p], inputs())[0].why, null, "one that was empty when it was tried is no surprise");
  assert.equal(draftsOf([{ ...p, change: { ...ask(1, "Big ones", 150).change, found: 4 } }], inputs())[0].why, null);
});

test("the newest of one name stands, and the older ones get its answer", () => {
  const waits = [ask(1, "Big ones", 150), ask(2, "big ones", 250), ask(3, "Other", 1)];
  assert.deepEqual(draftsOf(waits, inputs()).map((d) => [d.id, d.today]), [[2, 1], [3, 3]]);
  assert.deepEqual(olderOf(waits[1], waits).map((p) => p.id), [1]);
  const edit = { id: 9, change: { action: "edit", target: { kind: "customer", key: "x" }, args: {} } };
  assert.deepEqual(listsFirst([edit, ...waits]).map((p) => p.id), [3, 2, 1, 9]);
});

test("a yes turns it on with the version before it kept, a second yes changes nothing, and a no leaves every list alone", () => {
  const first = answerDraft(inputs(), ask(1, "Big ones", 150), true, { at: AT });
  assert.deepEqual([first.status, first.own.length, first.own[0].proposed, first.answer.said], ["kept", 1, "ai:1", "yes"]);
  const again = answerDraft(inputs(first.own), ask(2, "Big ones", 250), true, { at: AT });
  assert.equal(again.own.length, 1);
  assert.equal(again.own[0].versions?.length ?? again.own[0].earlier?.length, 1, "the one before is kept");
  assert.match(again.said, /can be put back/);
  assert.equal(answerDraft(inputs(again.own), ask(2, "Big ones", 250), true, { at: AT }).own, undefined, "already on: nothing to write");
  const no = answerDraft(inputs(first.own), ask(2, "Big ones", 250), false, { at: AT });
  assert.deepEqual([no.status, no.own, no.log.what], ["refused", undefined, "proposal_refused"]);
});

test("beside the one they have, each row counts, also where one customer has several orders on it", () => {
  const more = { ...inputs(), rows: [...rows, row("2026-06-02", "Made-Up Three", 26000, 5, "4"), row("2026-06-03", "Made-Up Three", 16000, 6, "5")] };
  const had = answerDraft(more, ask(1, "Big ones", 250), true, { at: AT }).own, [wider] = draftsOf([ask(2, "Big ones", 150)], { ...more, own: had }), [narrower] = draftsOf([ask(3, "Big ones", 280)], { ...more, own: had });
  assert.deepEqual([wider.today, wider.moved], [4, { on: 2, off: 0, was: 2 }]);
  assert.deepEqual([narrower.today, narrower.moved], [1, { on: 0, off: 1, was: 2 }]);
  assert.match(checksCard(wider), /Next to the one you have: 2 more/);
});

test("one that can't be worked out, or is one too many, can't be turned on and says why", () => {
  const bad = { id: 1, change: { action: "keep_list", target: { kind: "list", key: "Bad" }, args: { asked: "x", query: { table: "secrets", where: [] } } } };
  assert.match(answerDraft(inputs(), bad, true).say, /can't be worked out/);
  assert.match(checksCard(draftsOf([bad], inputs())[0]), /Checked, and it can't go on/);
  assert.deepEqual(draftLists([bad], inputs()), [], "and is no start for one made by hand");
  const full = Array.from({ length: MAX_OWN }, (_, i) => ({ name: `L${i}`, asked: "x", every: "day", query: over(i) }));
  assert.match(answerDraft(inputs(full), ask(1, "One more", 150), true).say, new RegExp(`${MAX_OWN} at most`));
  // one that is out already, by an earlier yes that was cut short or by them: either press says it is out, and their AI is told what was pressed
  for (const yes of [true, false]) { const r = answerDraft(inputs(), ask(1, "Gone", 0, "drop_list"), yes); assert.deepEqual([r.status, r.answer.said, r.said, r.own], [yes ? "kept" : "refused", yes ? "yes" : "no", "“Gone” is out already.", undefined]); assert.equal(answersSaid(answered({}, r.answer))[0].says, yes ? "took it out" : "said no, and it was out already"); }
});

test("their AI is told each answer, the newest first, and only so many are kept", () => {
  let setup = { keep: 1 };
  for (let i = 0; i < ANSWERS + 3; i++) setup = answered(setup, { id: `id${i}`, what: "keep_list", name: `L${i}`, said: i % 2 ? "yes" : "no", at: AT });
  setup = answered(setup, { id: "z", what: "keep_list", name: "Mine", as: "Mine 2", said: "changed", at: AT });
  assert.deepEqual([setup.keep, setup.ai_answers.length], [1, ANSWERS]);
  assert.equal(answersSaid(setup)[0].says, "changed it first, then turned it on, as Mine 2");
  assert.deepEqual(answersSaid({ ai_answers: "junk" }), []);
});

test("what happened to a list is read from the log: who, what and in whose words, under the name it had then", () => {
  const v1 = { name: "Big", asked: "a", every: "day", query: over(150), made_at: "2026-06-01T12:00:00Z" }, now = { name: "Bigger", asked: "b", every: "day", query: over(250), proposed: "ai:1", made_at: "2026-06-03T12:00:00Z", versions: [{ ...v1, replaced_at: "2026-06-03T12:00:00Z" }] };
  const log = [{ at: "2026-05-01T12:00:00Z", what: "own_kept", detail: { own: { ...v1, name: "Bigger" } } }, { at: "2026-05-02T12:00:00Z", what: "own_dropped", detail: { own: { name: "Bigger" } } },
    { at: "2026-06-01T12:00:00Z", what: "own_kept", detail: { own: v1, by: "sam@invented.example", role: "manager" } }, { at: "2026-06-03T12:00:00Z", what: "own_kept", detail: { own: now, was: "Big", proposed_by: "assistant" } }, { at: "2026-06-04T12:00:00Z", what: "own_kept", detail: { own: { name: "Another" } } }];
  const h = historyOf(now, { log, inputs: inputs([now]), asOf: "2026-06-10", day: daySaid(null) });
  assert.deepEqual(h.rows.map((r) => [r.day, r.what, r.by, r.ai]), [["Jun 3, 2026", "Changed", "You", true], ["Jun 1, 2026", "Turned on", "sam@invented.example", false]], "one taken out before it was a different list");
  assert.deepEqual([h.state, h.total], ["on", 1]);
  assert.match(versionsCard(now.name, h), /Your AI, with your yes/);
  assert.deepEqual(lastChange(log, ["Bigger"], daySaid(null)), { name: "Bigger", day: "Jun 3, 2026", what: "changed", by: "You", ai: true });
  assert.equal(lastChange([], ["Bigger"]), null);
  const none = { ...v1 }; delete none.made_at;
  assert.match(versionsCard("Big", historyOf(none, { log: [], inputs: inputs([none]), asOf: "2026-06-10" })), /Nothing before it to put back/);
});

test("an owner with no AI is shown nothing of one, and what waits is named without a file being read", () => {
  assert.deepEqual(hereNow({ llm: null, proposals: [ask(1, "Big", 1)] }), { on: false });
  assert.equal(arrivedLine({}), "");
  const h = hereNow({ llm: { on: true, last: { at: AT, tool: "constructor" } }, proposals: [ask(1, "<b>Big</b>", 1)], drafts: [{ id: 5, kind: "order", draft: { to: "Made-Up Supply" } }, { id: 6, kind: "odd", draft: {} }] });
  assert.deepEqual(h.waits.map((w) => [w.what, w.name]), [["A list to look at", "<b>Big</b>"], ["An order to", "Made-Up Supply"]]);
  assert.ok(!arrivedLine({ last: h.last, came: h.waits }).includes("<b>Big</b></b>"));
});
