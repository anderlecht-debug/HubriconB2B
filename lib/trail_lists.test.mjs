// "Follow it from your files to Today" names each list of theirs a thing is on, and says none only when none is (lib/together.js listsOn). A brush maker, invented.
import assert from "node:assert/strict";
import test from "node:test";
import { textOf } from "../scripts/fixtures/read_screen.mjs";
import { seatOf } from "./access.js";
import { ontologyOf } from "./ontology.js";
import { trailScreen } from "./passage_page.js";
import { keepLists } from "./pile_keep.js";
import { ownFrom, sortPile } from "./pile.js";
import { trailOf } from "./together.js";

const TODAY = "2026-06-10", owner = seatOf({ role: "owner" });
const rows = ["Ash Mill", "Bay Foundry", "Cy Forge"].flatMap((who, c) => [1, 2, 3].map((n) => ({ line: c * 3 + n + 1, who, when: `2026-0${n}-10`, code: "HND-1", what: "Handle, ash", qty: 4, unitCents: 500, cents: 2000, invoice: `${c}${n}` })));
const sheet = (name, text) => ({ name, at: null, sheets: [{ name: "", text, marks: {} }] });
const base = { rows, bills: [], files: { invoices: "sales.csv" }, setup: {}, own: [], today: TODAY };
const { tables } = sortPile([sheet("Order board.csv", "Order,Customer,Due,Stage\n71,Ash Mill,2026-06-20,Cut\n72,Ash Mill,2026-06-22,Cut\n73,Bay Foundry,2026-06-25,Glue\n"), sheet("Callbacks.csv", "Ticket,Customer,Problem,Who went\nC1,Ash Mill,Loose head,Tom\nC2,Bay Foundry,Split,Ana\n")]);
const inputs = { ...base, setup: keepLists(base.setup, ownFrom(tables, { ont: ontologyOf(base) }).kinds, { at: `${TODAY}T12:00:00.000Z`, day: TODAY }).setup }, ont = ontologyOf(inputs);
const at = (kind, key, soft = null) => { const t = trailOf({ inputs, whole: ont, ont, seat: owner, kind, key, soft }); return { boxes: t.w.builds.map((b) => [b.name, b.says]), words: textOf(trailScreen(t)), t }; };
const own = Object.keys(inputs.setup.kinds), named = (w) => own.map((k) => ont.kinds[k]).find((d) => w.test(d.plural)).plural;

test("a customer on two of their sheets is on both, each with how many of its lines", () => {
  const { boxes, words, t } = at("customer", "ash mill");
  assert.deepEqual(boxes.toSorted(), [[named(/job/i), "2 lines joined to it"], [named(/call/i), "1 line joined to it"]].toSorted());
  assert.doesNotMatch(words, /none of your lists|No list of yours|What we would build|Until then/); assert.match(words, /Your lists/);
  for (let i = 0; i < boxes.length; i++) assert.ok(t.w.wires.some(([, to]) => to === `b:${i}`), "a line is drawn to each");
});
test("one on no list of theirs is said to be on none", () => assert.deepEqual(at("customer", "cy forge").boxes, [["On none of your lists", "No list of yours has it"]]));
test("a line of a list of theirs is on that list", () => { const kind = own.find((k) => /job/i.test(ont.kinds[k].plural)); assert.deepEqual(at(kind, ont.things(kind)[0]._key).boxes[0], [ont.kinds[kind].plural, "It is a line of this"]); });
test("what their software keeps is a list of theirs too", () => {
  const soft = { pieces: [{ id: "p1", name: "Job board" }], kinds: [{ kind: "board_job", plural: "Board jobs", piece: "p1", rows: [{ name: "9", to: [["customer", "Cy Forge"]] }, { name: "8", to: [["customer", "Ash Mill"]] }] }], copies: [] };
  assert.deepEqual(at("customer", "cy forge", soft).boxes, [["Board jobs", "1 line, in Job board"]]);
});
