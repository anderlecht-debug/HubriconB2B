// The composer against its own set of asks: the floor holds, and what is not ours to do is said rather than guessed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, FLOOR, SURE, company, run } from "../scripts/trial/software_bench.mjs";
import { compose, softwareFor } from "./compose.js";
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

test("it is sure only when every word that names a part is used, and it asks which when a thing and what happens to it are both named", () => {
  const map = ontologyOf(company), of = (words, how = {}) => compose(words, { inputs: company, map, today: DAY, ...how });
  for (const [words, part] of [["our molds, who has each one and the zinc coating on it", "zinc"], ["which van each tech has and when the oil is due", "van"], ["trade show leads and whether anybody called them", "called"]]) {
    const s = of(words); assert.ok(s.sure < SURE, `${words}: ${s.sure}`);
    assert.ok(s.missed.some((m) => m.includes(part)), `${words}: ${s.missed}`); assert.ok(!(s.cannot ?? []).some((c) => /follow|understand/.test(c.what)), "and nothing is said of how the sentence was read");
  }
  const kept = of("a list of our dies with who has it, where it sits and the day it's ready"), props = Object.keys(kept.kinds[0].def.properties);
  assert.ok(kept.has.holder && kept.has.where && props.includes("ready"), props.join());
  const s = of("inspection reports for our trucks"); if (s) { assert.ok(s.sure < SURE); assert.equal(s.asks[0].id, "about"); assert.equal(s.asks[0].choices.length, 2); assert.equal(of("inspection reports for our trucks", { answers: { about: s.asks[0].choices[1].key } }).one, s.asks[0].choices[1].key); }
  // each time it is done, said as each time, is what is kept
  assert.deepEqual([of("every oil change on the trucks, who did it and the mileage").one, of("log every repair we do on the molds and who fixed it").one], ["oil change", "repair"]);
});

test("words that want software never come back as nothing, and what we don't do still does", () => {
  const map = ontologyOf(company), how = { inputs: company, map, today: DAY };
  for (const words of ["I want to know which quotes I never heard back on", "which bids did we win", "track our quotes"]) assert.ok(softwareFor(words, how).screens.some((x) => x.draws === "board"), words);
  for (const words of ["a log of phone messages with who called and what they wanted", "the apprentices, what they can do on their own and who's teaching them"]) { const s = softwareFor(words, how); assert.ok(s && s.sure < SURE && s.asks[0].id === "about", words); }
  for (const words of ["our customers want to log in and pay online", "zorp the blim"]) assert.equal(softwareFor(words, how), null, words);
});

test("a company they name is no kind of thing to keep: nothing is called Fastenals", () => {
  for (const words of ["Fastenal is undercutting me on bolts, who am I about to lose", "fastenal is undercutting me on bolts, who am I about to lose", "keep Grainger on a board with who has it", "keep track of Norden"]) assert.equal(softwareFor(words, { inputs: { rows: [] } }), null, words);
  assert.equal(softwareFor("keep track of norden", { inputs: { rows: [], bills: [{ supplier: "Norden Fastener" }] } }), null, "one in their files, however it is typed");
  // a thing they do keep, with a capital only because it starts the sentence, and their own short words, still are
  for (const [words, name] of [["Kilns are full and I want a board", "Kilns"], ["a board of our RMAs", "RMAs"]]) assert.equal(softwareFor(words, { inputs: { rows: [] } }).name, name);
});
