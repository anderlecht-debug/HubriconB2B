/**
 * What was logged here and taken back out (lib/lines_out.js), over the real route on an invented shop: whoever may log one may take one out, the owner is told
 * who did and puts it back, "Who saw what" calls it what it was, and no number is ever given twice. As a mouse-only walk found it on 2026-12-31.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { appOf } from "../scripts/trial/serve.mjs";
import { keepQuote } from "./quote.js";
import { linesOutOf, lineBack, lineOut, nextId } from "./lines_out.js";
import { peoplePanel } from "./owner_page.js";

const SALES = { name: "sales.csv", at: null, sheets: [{ name: "", marks: {}, text: [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + i % 18}`, ["Harrow Pump LLC", "Juniper Valve", "Union Tractor"][i % 3], "Impeller", 2, 40, 80])].map((r) => r.join(",")).join("\n") }] };
async function shop() {
  const app = await appOf({ fresh: true }), cookies = {};
  const door = async (as) => (cookies[as] ??= (await app.fetch(new Request(`http://127.0.0.1/${as ? `as/${as}` : ""}`))).headers.get("set-cookie").split(";")[0]);
  const ask = async (body, { as = "", q = "" } = {}) => { const r = await app.fetch(new Request(`http://127.0.0.1/api/owner${q}`, { method: body ? "POST" : "GET", headers: { cookie: await door(as), origin: "http://127.0.0.1", host: "127.0.0.1", "content-type": "application/json", "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
  assert.equal((await ask({ drop: { do: "in", files: [SALES] } })).status, 200);
  const act = (name, kind, key, args = {}, as = "") => ask({ act: { name, kind, key, args, today: "2026-12-31" } }, { as }), jobs = async () => ((await app.store.inputs(app.id)).setup.entered?.job ?? []).map((j) => j.job);
  const screen = async (q, as = "") => (await ask(null, { as, q: `?business=${encodeURIComponent(q)}` })).html;
  return { app, ask, act, jobs, screen };
}
const at = (html, kind) => html.match(new RegExp(`data-act="put_back" data-kind="${kind}"[^>]*><input type="hidden" name="-at" value="([^"]*)"`))?.[1];

test("a job the owner logged and the office took out: the owner is told who, puts it back, and its number is never another job's", async () => {
  const s = await shop(), job = (what, as) => s.act("log_job", "customer", "harrow pump llc", { what, due: "2027-01-15", price_usd: "450" }, as);
  assert.equal((await job("Awning frame")).status, 200); assert.deepEqual(await s.jobs(), ["J-1"]);
  const out = await s.act("take_out", "job", "J-1", {}, "office"); assert.equal(out.status, 200, out.say); assert.deepEqual(await s.jobs(), []);
  // told on the map, and on the page of the jobs
  for (const q of ["", "thing=job"]) { const page = await s.screen(q); assert.match(page, /took out J-1: Awning frame for Harrow Pump LLC on [A-Z][a-z]{2} \d/, q || "the map"); assert.ok(at(page, "job"), q || "the map"); }
  assert.equal((await job("Side rail")).status, 200); assert.deepEqual(await s.jobs(), ["J-2"], "the number of one taken out is not given again");
  assert.match(peoplePanel(await s.ask(null, { q: "?people=1" })).split('class="pp-log"')[1], /Sam Invented took J-1: Awning frame for Harrow Pump LLC out of Jobs</);
  const back = await s.act("put_back", "job", "J-1", { "-at": at(await s.screen("thing=job"), "job") }); assert.equal(back.status, 200, back.say); assert.deepEqual(await s.jobs(), ["J-2", "J-1"]);
  assert.doesNotMatch(await s.screen("thing=job"), /data-lines-out/);
  assert.match((await s.act("put_back", "job", "J-1", { "-at": "" })).say, /isn't waiting/);
});

test("anybody else puts back only what they took out themselves, and is not told of the rest", async () => {
  const s = await shop(); for (const what of ["One", "Two"]) await s.act("log_job", "customer", "harrow pump llc", { what, due: "2027-01-15" });
  await s.act("take_out", "job", "J-1"); await s.act("take_out", "job", "J-2", {}, "office");
  const page = await s.screen("thing=job", "office"); assert.match(page, /You took out J-2/); assert.doesNotMatch(page, /J-1/);
  const own = (await s.app.store.inputs(s.app.id)).setup.taken_out.job.find((o) => o.row.job === "J-1").at;
  assert.match((await s.act("put_back", "job", "J-1", { "-at": own }, "office")).say, /isn't waiting/);
  assert.doesNotMatch(await s.screen("", ""), /You took out/, "what the owner did is no news to them");
  assert.equal((await s.act("put_back", "job", "J-2", { "-at": at(page, "job") }, "office")).status, 200);
});

test("a quote waits with its lines and comes back with them, and neither number is given again", () => {
  const setup = { entered: { quote: [{ quote: "Q-1", account: "Ann's Diner", total_usd: 90 }], quote_line: [{ id: "L-1", quote: "Q-1" }, { id: "L-2", quote: "Q-1" }] } };
  const out = lineOut(setup, "quote", 0, { at: "2026-12-31T10:00:00Z", by: { id: "u1", name: "Sam", role: "office" } });
  assert.deepEqual(out.entered, { quote: [], quote_line: [] });
  assert.deepEqual([nextId("quote", [], out), nextId("quote_line", [], out)], ["Q-2", "L-3"]);
  const [o] = linesOutOf(out, { role: "owner", me: "owner", day: "2026-12-31" }); assert.deepEqual([o.who, o.said, o.mine, o.lately], ["Sam", "Q-1: quote for Ann's Diner", false, true]);
  assert.equal(linesOutOf(out, { role: "owner", day: "2027-01-20" })[0].lately, false);
  assert.deepEqual(lineBack(out, o).setup.entered, setup.entered); assert.equal(lineBack(out, { ...o, at: "x" }), null);
  const kept = keepQuote({ setup: out }, { customer: { account: "Ann's Diner" }, date: "2026-12-31", total: 5, lines: [{ prints: "Tea", qty: 1, price: 5, amount: 5 }] }, { nextId }); assert.equal(kept.quote, "Q-2");
});
