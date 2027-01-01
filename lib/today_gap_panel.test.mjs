// The panel of what is missing on the owner's Today: what their sheet proves, then one filled button, Build it, and nothing to do by hand under it (docs/build/GAPS.md).
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../scripts/trial/serve.mjs";
import { LOANED, handKept } from "../scripts/trial/hand_kept.mjs";
import { oldGaps } from "../scripts/trial/old_gaps.mjs";
import { pane } from "./today_panes.js";
import { freshState, rowsOf, todayParts } from "./today_screen.js";

const app = await appOf({ key: "ashgrove", lists: true, slips: true }), FILES = await app.store.inputs(app.id);
await app.store.putInput(app.id, "setup", { rows: handKept(FILES.setup, { rows: FILES.rows, bills: FILES.bills }), at: "2026-06-13T12:00:00.000Z" });
const { server, url } = await listen(app, 0), base = url.replace(/\/$/, "");
test.after(() => server.close());
const signed = {}, at = async (door = "", body = null) => { const cookie = (signed[door] ??= (await fetch(`${base}${door}`, { redirect: "manual" })).headers.get("set-cookie").split(";")[0]); return (await (await fetch(`${base}/api/owner`, { method: body ? "POST" : "GET", headers: { cookie, ...(body ? { "content-type": "application/json", origin: base, "sec-fetch-site": "same-origin" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })).json()).view; };
const said = "We never know which van a skid went out on.";
const view = await at("", { gap: { do: "say", words: said } }), rows = rowsOf(view, freshState()).filter((r) => r.pane === "gap"), words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const right = (v, st) => todayParts(v, { ...freshState(), ...st }, { cards: {}, names: {}, files: "" }).right;
const BLUE = /class="[^"]*\b(?:ow-yes|ws-btn-1)\b/g;

test("each thing missing has its facts, then Build it as the one filled button, and what they said stands first", () => {
  const said3 = view.missing.said.map((g) => g.words); assert.ok(said3.includes(said)); assert.deepEqual(rows.slice(0, -1).map((r) => r.all ?? r.title), said3, "all they said, in their own words"); assert.equal(rows.at(-1).title, LOANED, "then the sheet, and nothing else");
  for (const r of rows) {
    const html = right(view, { open: r.id });
    assert.equal(html.match(BLUE)?.length, 1, `${r.title}: one filled button`);
    assert.ok(html.includes(`class="ow-yes" type="button" data-gap-build="${r.id}"`) && html.includes(">Build it</button>"), r.title);
  }
  const html = right(view, { open: rows.at(-1).id });
  assert.ok((html.match(/<dt>/g) ?? []).length >= 1 && html.indexOf("<dt>") < html.indexOf('class="ow-yes"'), "the facts first");
  assert.match(html, /data-td-open href="#business\?thing=/, "and the way to the list itself");
});
test("no note, no answer, no price and nothing put off is offered there: none of it is about a customer", () => {
  const all = rows.map((r) => right(view, { open: r.id })).join("");
  for (const gone of ["data-td-copy", "data-td-mail", "data-td-note", 'do&quot;:&quot;heard', "data-td-use", "data-td-hand", "data-td-later", "At stake"]) assert.ok(!all.includes(gone), gone);
  assert.ok(oldGaps({ ...FILES }, { day: view.calendar }).gaps.length >= 4, "though their files hold plenty it could have said");
  // the panel kept in the code for those still stays open once opened, and fills nothing but Build it
  const [old] = oldGaps({ ...FILES }, { day: view.calendar }).gaps; assert.match(pane(old, { ...freshState(), notes: {}, prices: {}, off: {}, hand: { [old.id]: true } }, { owner: true, today: view.calendar }), /<details data-td-hand open>/);
});
test("one their LLM has written for already leads to it, and staff build nothing: one who sees all of it is shown it, the rest are told nothing", async () => {
  const r = rows.at(-1), v = { ...view, yours: { ...view.yours, gaps: { ...view.yours.gaps, list: [...view.yours.gaps.list, { id: "g9", of: r.id, words: r.title, state: "heard" }] } }, missing: { ...view.missing, gaps: view.missing.gaps.map((g) => (g.id === r.id ? { ...g, asked: "g9" } : g)) }, answers: [{ gap: "g9", id: "p3", name: "Gauges out", on: true }] };
  const html = right(v, { open: rowsOf(v, freshState()).find((x) => x.title === LOANED)?.id }); assert.match(html, /<a class="ow-yes" href="#business\?piece=p3">Open Gauges out<\/a>/); assert.doesNotMatch(html, /data-gap-build/);
  const staff = await at("/as/manager"); assert.ok(!JSON.stringify(await at("/as/sales")).includes(LOANED)); for (const x of rowsOf(staff, freshState())) assert.doesNotMatch(right(staff, { open: x.id }), /data-gap-build|data-td-hand/);
});
