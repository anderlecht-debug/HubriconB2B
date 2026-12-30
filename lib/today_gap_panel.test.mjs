// The panel of a gap on Today, the owner's: the facts, then one filled button, Build it. The note and what they said are kept under it, closed.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../scripts/trial/serve.mjs";
import { pane } from "./today_panes.js";
import { freshState, rowsOf, todayParts } from "./today_screen.js";

const app = await appOf({ key: "ashgrove", lists: true, slips: true }), { server, url } = await listen(app, 0), base = url.replace(/\/$/, "");
test.after(() => server.close());
const at = async (door = "") => { const cookie = (await fetch(`${base}${door}`, { redirect: "manual" })).headers.get("set-cookie").split(";")[0]; return (await (await fetch(`${base}/api/owner`, { headers: { cookie } })).json()).view; };
const view = await at(), rows = rowsOf(view, { ...freshState(), all: true }), words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const right = (v, st) => todayParts(v, { ...freshState(), ...st }, { cards: {}, names: {}, files: "" }).right;
const BLUE = /class="[^"]*\b(?:ow-yes|ws-btn-1)\b/g;
/** What is under the press, and what is in sight before it. */
const split = (html) => { const i = html.indexOf("<details data-td-hand"); assert.ok(i > 0, "what is there to do by hand is under a press"); const open = html.slice(i, html.indexOf(">", i) + 1); return { sight: html.slice(0, i), hand: html.slice(i), open }; };

test("every gap of the owner's has its facts, then Build it as the one filled button, and the rest closed under it", () => {
  assert.ok(new Set(rows.map((r) => r.kind)).size >= 4, "gaps of several kinds");
  assert.ok(rows.some((r) => !r.built) && rows.some((r) => r.built));
  for (const r of rows) {
    const { sight, hand, open } = split(right(view, { open: r.id, all: true })), said = words(sight);
    assert.equal(sight.match(BLUE)?.length, 1, `${r.kind}: one filled button in sight`);
    assert.ok(sight.includes(`class="ow-yes" type="button" data-gap-build="${r.id}"`) && sight.includes(">Build it</button>"), r.kind);
    if (r.built) assert.ok(words(hand).includes(`You have software watching this: ${r.built}`), "a list that watches it is said under it");
    assert.ok((sight.match(/<dt>/g) ?? []).length >= 1, `${r.kind}: its facts`);
    assert.ok(sight.indexOf("<dt>") < sight.indexOf('class="ow-yes"'), "the facts first");
    if (r.worth) assert.ok(said.includes(`$${Math.round(r.worth).toLocaleString("en-US")}`), r.kind);
    assert.match(sight, /<a href="[^"]+&amp;trail=1">Follow it back to your files<\/a>/, `${r.kind}: the way back to the lines it came from, in sight`);
    assert.doesNotMatch(sight, /<textarea|What did they say|A note, ready/, r.kind);
    assert.doesNotMatch(open, / open/, "closed until pressed");
    assert.equal(hand.match(BLUE), null, `${r.kind}: nothing filled under it`);
  }
});
test("what could be done there still can: the note, what they said, the price, one press away", () => {
  const all = rows.map((r) => right(view, { open: r.id, all: true })).join("");
  for (const kept of ["data-td-copy", "data-td-mail", "data-td-note", 'do&quot;:&quot;heard', "data-td-use"]) assert.ok(all.includes(kept), kept);
  const st = { ...freshState(), open: rows[0].id, hand: { [rows[0].id]: true } }; assert.match(pane(rows[0], st, { owner: true, today: view.calendar }), /<details data-td-hand open>/, "one they opened stays open when the panel is drawn again");
});
test("one their LLM has written for already leads to it, and one on staff keeps the work first", async () => {
  const r = rows[0], v = { ...view, missing: { ...view.missing, gaps: [] }, yours: { ...view.yours, gaps: { ...view.yours.gaps, list: [...view.yours.gaps.list, { id: "g9", of: r.id, words: r.title, state: "heard" }] } }, answers: [{ gap: "g9", id: "p3", name: "Quiet ones", on: true }] };
  const { sight } = split(right(v, { open: r.id })); assert.match(sight, /<a class="ow-yes" href="#business\?piece=p3">Open Quiet ones<\/a>/); assert.doesNotMatch(sight, /data-gap-build/);
  const staff = await at("/as/manager"), first = rowsOf(staff, freshState())[0]; if (first) assert.doesNotMatch(right(staff, { open: first.id }), /data-gap-build|data-td-hand/);
});
