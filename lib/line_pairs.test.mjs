// Which line of a newer sheet is one from before, changed (lib/line_pairs.js). Every number and name is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { likeLines } from "./line_pairs.js";

const ps = ["no", "who", "what", "size", "note"], row = (i) => ({ no: `w-${100 + i}`, who: ["ada", "bo", "cy"][i % 3], what: `part ${i}`, size: ["3 in", "4 in"][i % 2], note: i % 2 ? `n ${i}` : null }), some = (k) => Array.from({ length: k }, (_, i) => row(i));
const pair = (news, olds, all = some(20)) => likeLines(news, olds, { ps, codes: ["no", "what", "size"], lines: { news: [...all.filter((r) => !olds.some((o) => o.no === r.no)), ...news], olds: all } });
test("its own number and most of the rest is sure, its number alone is asked about, and a customer alone is nothing", () => {
  const all = some(20); assert.deepEqual([pair([{ ...all[3], note: "done", size: "5 in" }], [all[3]])].map((x) => [x[0].of, x[0].sure])[0], [[0], true]);
  const weak = pair([{ no: "w-103", who: "cy", what: "other", size: "4 in", note: "n 40" }], [all[3]]); assert.deepEqual([weak[0].of, weak[0].sure], [[0], false]);
  assert.deepEqual(pair([{ no: "w-150", who: "ada", what: "new", size: "4 in", note: null }], [all[3]]), {});
});
test("a number that stands on two lines is never sure", () => {
  const all = [...some(20), { ...row(3), what: "its lid" }], got = pair([{ ...row(3), note: "done", size: "5 in" }], [all[3], all[20]], all); assert.equal(got[0].sure, false); assert.equal(got[0].of[0], 0);
});
test("five thousand new beside five thousand gone take no time to speak of", () => {
  const olds = some(5000), news = olds.map((r) => ({ ...r, note: "moved", size: "9 in" })), t = process.cpuUsage(), got = likeLines(news, olds, { ps, codes: ["no"], lines: { news, olds } }); assert.equal(Object.keys(got).length, 5000); assert.ok(Object.values(got).every((g, i) => g.of[0] === i)); assert.ok(process.cpuUsage(t).user < 5e6);
});
