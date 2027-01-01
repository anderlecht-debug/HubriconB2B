// A gap their own sheet shows, on Today: its facts and the one Build it, and nothing to press that does nothing (lib/owner.js, lib/today_panes.js).
import assert from "node:assert/strict";
import test from "node:test";
import { gapNamed } from "./gaps_now.js";
import { ontologyOf } from "./ontology.js";
import { ownerView } from "./owner.js";
import { keepLists } from "./pile_keep.js";
import { missingCard } from "./onboarding_page.js";
import { ownFrom, sortPile } from "./pile.js";
import { freshState, todayParts } from "./today_screen.js";
import { GIVEN, seatOf } from "./access.js";

const text = "Job,For,Promised,Notes\nJ-1,Ash,2026-06-01,\nJ-2,Bay,2026-06-02,picked up\nJ-3,Cy,2026-06-05,Welding\n", { tables } = sortPile([{ name: "Jobs.csv", at: null, sheets: [{ name: "", text, marks: {} }] }]);
const { setup } = keepLists({ steps: { opened_at: "2026-06-01T00:00:00Z" } }, ownFrom(tables, { ont: ontologyOf({ setup: {} }) }).kinds, { at: "2026-06-10T12:00:00.000Z", day: "2026-06-10" });
const rows = [["2026-05-02", "Ash", "Hinge"], ["2026-06-08", "Bay", "Hinge"]].map(([when, account, item], i) => ({ when, account, item, qty: 2, unit_price: 10, total: 20, invoice: String(900 + i) }));
const inputs = { rows, bills: [], statement: [], received: {}, files: {}, setup, own: [], today: "2026-06-10" };
const at = (seat) => ownerView({ inputs, log: [], owner: { seat, name: "Kit" }, now: new Date("2026-06-10T15:00:00Z") });
const parts = (view) => todayParts(view, { ...freshState(), open: view.missing?.gaps?.[0]?.id ?? null }, { cards: {}, names: {}, files: "" });

test("a day gone by on their own board is on Today, with its facts and one Build it", () => {
  const view = { ...at(seatOf({ role: "owner" })), ai: { on: true } }, g = view.missing.gaps[0]; assert.equal(view.missing.gaps.length, 1, "one gap for the sheet"); assert.equal(g.title, "Jobs are tracked by hand on Jobs.csv");
  const p = parts(view); assert.match(p.middle, /Jobs are tracked by hand on Jobs\.csv/); assert.match(p.middle, /is-why">3 lines, 2 past &quot;Promised&quot;<\/td>/); assert.doesNotMatch(p.middle, /J-1/, "the lines by name stand at the right, once"); assert.match(p.right, /J-1/);
  const beside = (box) => missingCard(view.missing, { box }); assert.match(beside(true), /<p>3 lines, 2 past &quot;Promised&quot;<\/p>/, "on the map"); assert.match(beside(false), /J-1/, "Hubris has the room for it"); assert.doesNotMatch(p.middle, /data-td-tick|data-td-done|At stake/);
  assert.equal(p.right.match(/data-gap-build=/g).length, 1); assert.match(p.right, /<dt>Past &quot;Promised&quot;<\/dt><dd>2 of 3<\/dd>/); assert.match(p.right, /Jobs\.csv/); assert.doesNotMatch(p.right, /data-td-press|data-td-hand/);
  assert.ok(gapNamed(g.id, { inputs, ont: ontologyOf(inputs), today: "2026-06-10" }), "Build it finds it again");
});
test("staff who don't see all of it are told nothing of it", () => { for (const role of GIVEN.filter((r) => !seatOf({ role: r }).full)) assert.doesNotMatch(JSON.stringify(at(seatOf({ role })) ?? {}), /tracked by hand|"hand:/, role); });
