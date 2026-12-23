// The composer against its own set of asks: the floor holds, and what is not ours to do is said rather than guessed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FLOOR, company, run } from "../scripts/trial/software_bench.mjs";
import { compose } from "./compose.js";
import { ontologyOf } from "./ontology.js";

const spec = (words) => compose(words, { inputs: company, map: ontologyOf(company), today: company.today });

test("the asks in the set come back right, and almost none come back wrong and sure", () => {
  const got = run(), right = got.filter((r) => r.score === "right").length, wrong = got.filter((r) => r.score === "wrong").map((r) => r.ask.words);
  assert.ok(right >= FLOOR.right, `${right} right, under ${FLOOR.right}`);
  assert.ok(wrong.length <= FLOOR.confident, `wrong and sure: ${wrong.join(" / ")}`);
});

test("the first thing named is what is kept", () => {
  for (const [words, of] of [["track our permits and which job each is for", "permit"], ["keep track of molds, whose they are and when they were last cleaned", "mold"], ["which tank each batch of beer is in", "batch"]]) assert.match(JSON.stringify(spec(words)?.name ?? "").toLowerCase(), new RegExp(of), words);
});

test("a complaint is not a thing, capitals stay capitals, and a question their files answer is not software", () => {
  const cnc = spec("Scheduling the CNC machines is a nightmare");
  assert.equal(cnc.name, "Jobs by CNC machine"); assert.ok(cnc.has.lane && cnc.asks.some((a) => /CNC machines/.test(a.ask))); assert.ok(!/nightmare/i.test(JSON.stringify(cnc.kinds)));
  assert.equal(spec("the guys on the floor never know what job is next").screens[0].draws, "lanes");
  assert.equal(spec("credit limits, nobody checks before we ship").many, "credit limits");
  assert.equal(spec("keep up with the maintenance on the trucks").many, "trucks");
  for (const w of ["our sales went down and i dont know why", "which of my machines makes the most money", "which warehouse is more profitable", "stop showing me who is past due, i know that already"]) { const s = spec(w); assert.ok(!s || s.sure < 0.6, w); }
});

test("sending, charging and writing into the books are said, never offered", () => {
  for (const words of ["text every customer when their order ships", "software that writes our bills into quickbooks", "a website where customers order online"]) { const s = spec(words); assert.ok(!s?.sure || s.sure < 0.6 || s.cannot?.length, words); }
});
