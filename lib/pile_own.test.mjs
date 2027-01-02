import assert from "node:assert/strict";
import test from "node:test";
import { ownFrom, sortPile } from "./pile.js";
import { ontologyOf } from "./ontology.js";
import { readAnyFile } from "./owner_route.js";

/** An invented sheet as one drop reads it: the first list of it. */
const listOf = (file, tab, rows) => ownFrom(sortPile([{ name: file, at: null, sheets: [{ name: tab, text: rows.join("\n"), marks: {} }] }], { read: readAnyFile }).tables, { ont: ontologyOf({ setup: {} }) }).kinds[0];
const parts = ["Spring LH", "Spring RH", "Cable", "Drum", "Roller", "Hinge"];

test("a tab named for its columns does not name the lines, and a count kept in a place is a number", () => {
  const k = listOf("Truck stock - springs & parts.xlsx", "Trucks", ["Part,Truck 1,Truck 2,Service van,Shop shelf,Keep at least", ...parts.map((p, i) => `${p},${i % 3},${i % 2},${i === 5 ? "?" : i % 4},${i % 2 + 4},2`)]), p = k.spec.properties;
  assert.equal(k.spec.plural, "Parts"); assert.equal(k.spec.name, "Part");
  assert.deepEqual(["truck_1", "truck_2", "service_van", "shop_shelf", "keep_at_least"].map((x) => p[x].type), Array(5).fill("number"));
  // a tab that says what stands on its lines still names them, and a truck's own number is a name
  const fleet = listOf("Fleet.xlsx", "Trucks", ["Truck,Driver,Route,Van", "12,Bo,4,7", "14,Cy,5,7", "15,Di,6,8"]);
  assert.equal(fleet.spec.plural, "Trucks"); assert.equal(fleet.spec.properties.van.type, "text");
});

test("a name of two things keeps the word between them, and notes are never a pick list", () => {
  const k = listOf("keys & gate codes.csv", "", ["Customer,Key / code,Notes", ...Array.from({ length: 16 }, (_, i) => `Shop ${String.fromCharCode(65 + i)} Works,key #${400 + i},${["before 7am", "dog", "ask first"][i % 3]}`)]);
  assert.match(k.spec.plural, /^Keys and gate codes/); assert.equal(k.spec.properties.notes.choices, undefined);
});

test("what left the board goes by its own tab, and a word of a few that says it is still to come is one to pick", () => {
  const board = `Tag #,Customer,Roll,Cover,Stage,Due\n${Array.from({ length: 8 }, (_, i) => `${4100 + i},Shop ${i % 3},Idler,NBR,${i % 2 ? "Received" : "In cure"},2026-07-0${i + 1}`).join("\n")}\n`, out = `Tag,Customer,Roll,Cover,Shipped,How\n${Array.from({ length: 6 }, (_, i) => `${4000 + i},Shop ${i % 3},Idler,NBR,2026-05-0${i + 1},truck`).join("\n")}\n`;
  const quotes = `Quote,Customer,Where it stands\n${Array.from({ length: 12 }, (_, i) => `Q-${i},Shop ${i % 3},${["waiting", "yes", "lost - price"][i % 3]}`).join("\n")}\n`;
  const { tables } = sortPile([{ name: "Floor board.xlsx", at: null, sheets: [{ name: "In the shop", text: board, marks: {} }, { name: "Shipped May", text: out, marks: {} }] }, { name: "Quotes waiting.csv", at: null, sheets: [{ name: "", text: quotes, marks: {} }] }], { read: readAnyFile }), { kinds } = ownFrom(tables, { ont: ontologyOf({ rows: [], setup: {} }) });
  assert.deepEqual(kinds.map((k) => k.spec.plural).sort(), ["Jobs", "Quotes waiting", "Shipped"]);
  assert.deepEqual(kinds.find((k) => k.spec.plural === "Quotes waiting").spec.properties.where_it_stands.choices.toSorted(), ["lost - price", "waiting", "yes"]);
});
