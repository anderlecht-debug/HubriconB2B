/** The introduction (lib/intro.js, lib/intro_page.js; docs/build/INTRO.md): whose place it is, what counts as done, and what each role is offered. */
import test from "node:test";
import assert from "node:assert/strict";
import { canOf, introAnswer, introOf, JOBS, MAX_PEOPLE, withDone } from "./intro.js";
import { introCard, introStrip } from "./intro_page.js";
import { NEVER_SAY } from "./owner.js";
import { mayAsk, seatOf } from "./access.js";
import { mayInSitting } from "./sitting.js";
import { appOf } from "../scripts/trial/serve.mjs";

const AT = "2026-12-22T09:00:00.000Z";
const CUSTOMER = { name: "Big & <b>One", href: "#business?thing=customer&key=big" };
const of = (setup = {}, more = {}) => introOf({ setup, id: "u1", customer: CUSTOMER, ...more });

test("three jobs, one at a time, starting with a gap for their LLM to build, and none about a list", () => {
  const i = of();
  assert.deepEqual(i.jobs.map((j) => j.key), JOBS);
  assert.equal(i.now, "gap");
  assert.doesNotMatch(JSON.stringify(i.jobs), /\blists?\b(?! you go through)/);
  const html = introCard(i);
  assert.match(html, /Big &amp; &lt;b&gt;One/);
  assert.equal(html.match(/class="ow-action"/g).length, 1, "one filled button");
});

test("a job there is nothing for is left out, never shown empty", () => {
  assert.deepEqual(of({}, { customer: null }).jobs.map((j) => j.key), ["gap", "look"]);
  assert.equal(introOf({ setup: {} }), null, "a setup sitting has no person, so no introduction");
});

test("done is kept once each, for that person alone, in any order", () => {
  let setup = { business: "X", gaps: [{ id: "g" }] };
  setup = introAnswer(setup, "u1", { did: "look" }, AT).setup;
  setup = introAnswer(setup, "u1", { did: "look" }, "2027-01-01T00:00:00.000Z").setup;
  assert.deepEqual(setup, { business: "X", gaps: [{ id: "g" }], intro: { u1: { did: { look: AT } } } });
  assert.equal(of(setup).now, "gap");
  assert.equal(of(setup).done, 1);
  assert.equal(introOf({ setup, id: "u2", customer: CUSTOMER }).done, 0);
  for (const did of JOBS) setup = introAnswer(setup, "u1", { did }, AT).setup;
  assert.ok(of(setup).finished);
  assert.match(introCard(of(setup)), /That's how it works/);
  assert.match(introCard(of(setup)), /Your people/);
  // a manager and staff have no Your people to add anyone under; staff have no Build
  for (const seat of [{ role: "manager" }, { role: "sales", map: true }]) assert.doesNotMatch(introCard(of(setup), { seat }), /Your people/);
  assert.doesNotMatch(introCard(of(setup), { seat: { role: "sales", map: true } }), /Buil[dt]\b/);
});

test("put away it is not drawn, and from the menu it starts again", () => {
  let { setup } = introAnswer(introAnswer({}, "u1", { did: "look" }, AT).setup, "u1", { do: "hide" }, AT);
  assert.equal(introCard(of(setup)), "");
  assert.equal(introStrip(of(setup), "look"), "");
  setup = introAnswer(setup, "u1", { do: "again" }, AT).setup;
  assert.equal(of(setup).done, 0);
  assert.ok(of(setup).on);
});

test("anything else asked is refused, and a name from outside never reaches the object's own", () => {
  for (const asked of [{ did: "constructor" }, { did: ["gap"] }, { did: "why" }, { do: "x" }, {}, null]) assert.ok(introAnswer({}, "u1", asked, AT).say);
  assert.equal(introOf({ setup: { intro: { u1: { did: "x" } } }, id: "u1", customer: CUSTOMER }).done, 0);
});

test("places are bounded: whoever put theirs away first is forgotten first", () => {
  const intro = Object.fromEntries(Array.from({ length: MAX_PEOPLE }, (_, i) => [`p${i}`, { did: {}, ...(i < 2 ? { hidden: `2026-01-0${2 - i}` } : {}) }]));
  const after = introAnswer({ intro }, "new", { did: "look" }, AT).setup.intro;
  assert.equal(Object.keys(after).length, MAX_PEOPLE);
  assert.ok(after.new && after.p0 && !after.p1);
});

test("the strip says what to press, then what they learned and the next job", () => {
  assert.equal(introStrip(of(), null), "");
  assert.match(introStrip(of(), "gap"), /press Build it/);
  const after = introStrip(withDone(of(), "gap"), "gap");
  assert.match(after, /is-done/);
  assert.match(after, /data-intro-go="look"/);
});

test("no word the owner must never meet, on any piece", () => {
  let i = of(), html = introCard(i);
  for (const k of JOBS) { html += introStrip(i, k); i = withDone(i, k); html += introStrip(i, k) + introCard(i); }
  assert.doesNotMatch(html.replace(/<[^>]+>/g, " "), NEVER_SAY);
});

test("each role may keep its own place and is offered only what it may do; a sitting may not", () => {
  const sales = seatOf({ role: "sales", sees_prices: true }), manager = seatOf({ role: "manager", sees_costs: true, sees_prices: true });
  for (const seat of [sales, manager]) assert.ok(mayAsk(seat, "POST", "https://x/api/owner", { intro: { did: "look" } }));
  assert.deepEqual(canOf(sales), ["look"]);
  assert.deepEqual(canOf(manager), JOBS);
  assert.equal(mayInSitting("POST", "https://x/api/owner", { intro: { did: "look" } }), false);
});

test("on the real route: kept for the owner, and someone they added starts at their own beginning", async () => {
  const app = await appOf();
  const cookie = async (path) => (await app.fetch(new Request(`http://127.0.0.1${path}`, { redirect: "manual" }))).headers.get("set-cookie").split(";")[0];
  const owner = await cookie("/");
  const ask = async (who, body) => { const r = await app.fetch(new Request("http://127.0.0.1/api/owner", { method: body ? "POST" : "GET", headers: { cookie: who, origin: "http://127.0.0.1", ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body) })); return { status: r.status, data: await r.json() }; };
  assert.equal((await ask(owner)).data.view.intro.now, "gap");
  assert.equal((await ask(owner, { intro: { did: "gap" } })).status, 200);
  assert.equal((await ask(owner)).data.view.intro.now, "look");
  assert.equal((await ask(owner, { intro: { did: "nope" } })).status, 400);
  const sales = await cookie("/as/sales"), theirs = (await ask(sales)).data.view.intro;
  assert.equal(theirs.done, 0);
  assert.ok(theirs.jobs.every((j) => canOf(seatOf({ role: "sales" })).includes(j.key)));
  assert.equal((await ask(sales, { intro: { did: "look" } })).status, 200);
  assert.equal((await ask(sales)).data.view.intro.done, 1);
  assert.equal((await ask(owner)).data.view.intro.done, 1, "the owner's place is their own");
});

test("with nothing on their Today the line is put away where it stands, and never sends them back to an empty one", () => {
  const i = introOf({ id: "sam", can: ["look"] }), h = introStrip(i, "look", { away: true });
  assert.match(h, /Type a customer's name|Type a customer&#39;s name/); assert.match(h, /data-intro-hide>Put this away/); assert.doesNotMatch(h, /Back to Today/);
  assert.match(introStrip(i, "look"), /Back to Today/);
});
