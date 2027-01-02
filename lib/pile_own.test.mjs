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
