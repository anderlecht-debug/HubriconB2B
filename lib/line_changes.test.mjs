/**
 * Who changed a line, from what, and when (lib/line_changes.js), over the real route on an invented shop: a manager changes what a line says, the owner reads
 * it on the line and on the list, and puts it back; nobody else is shown it or may, and a later change is never written over.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { newStore } from "../scripts/trial/built_stores.mjs";
import { appOf } from "../scripts/trial/serve.mjs";
import { MOST, changesOn, lineChanged, propsMoved } from "./line_changes.js";

const file = (name, rows) => ({ name, at: null, sheets: [{ name: "", text: rows.map((r) => r.join(",")).join("\n"), marks: {} }] });
const SALES = file("sales.csv", [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + i % 18}`, ["Harrow Pump LLC", "Juniper Valve", "Union Tractor"][i % 3], "Impeller", 2, 40, 80])]);
const MOLDS = file("molds.csv", [["Mold no", "Customer", "Cavities", "Where"], ["M-101", "Harrow Pump LLC", 4, "Rack 1"], ["M-102", "Juniper Valve", 2, "Rack 2"], ["M-103", "Union Tractor", 8, "Rack 1"]]);
async function shop() {
  const app = await appOf({ fresh: true, built: newStore() }), cookies = {}, door = async (as) => (cookies[as] ??= (await app.fetch(new Request(`http://127.0.0.1/${as ? `as/${as}` : ""}`))).headers.get("set-cookie").split(";")[0]);
  const ask = async (body, as = "", q = "") => { const r = await app.fetch(new Request(`http://127.0.0.1/api/owner${q}`, { method: body ? "POST" : "GET", headers: { cookie: await door(as), origin: "http://127.0.0.1", host: "127.0.0.1", "content-type": "application/json", "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
  assert.equal((await ask({ drop: { do: "in", files: [SALES, MOLDS] } })).status, 200); const setup = async () => (await app.store.inputs(app.id)).setup, [kind] = Object.keys((await setup()).kinds);
  const screen = async (q, as) => (await ask(null, as, `?business=${encodeURIComponent(q)}`)).html, line = (as, key = "m-101") => screen(`thing=${kind}&key=${key}`, as), row = async (key = "M-101") => (await setup()).entered[kind].find((r) => Object.values(r).includes(key));
  const act = (name, args, as = "", key = "m-101") => ask({ act: { name, kind, key, args } }, as), change = async (args, as, key) => act("change", { "-seen": /name="-seen" value="([^"]+)"/.exec(await line(as, key))[1], ...args }, as, key);
  return { kind, ask, screen, line, row, act, change, setup };
}
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " "), card = (html) => /<section class="ws-card fs" data-line-changes>.*?<\/section>/s.exec(html)?.[0] ?? "";

test("what a manager changes on a line is told to the owner with who, from what and when, and goes back in one press", async () => {
  const s = await shop(), was = await s.row(); assert.equal(card(await s.line()), "", "nothing was changed yet");
  assert.equal((await s.change({ where: "Moved by me" }, "manager")).status, 200); assert.equal((await s.row()).where, "Moved by me");
  const told = card(await s.line()); assert.match(words(told), /What was changed here 1 (?!You)[A-Z]\w*.* changed Where from “Rack 1” to “Moved by me” on [A-Z][a-z]{2} \d+, \d{4}\. Put it back/);
  assert.match(words(card(await s.screen(`thing=${s.kind}`))), /Changed by your team 1 M-101 : .*changed Where from “Rack 1”/);
  for (const as of ["manager", "sales", "warehouse"]) for (const html of [await s.line(as), await s.screen(`thing=${s.kind}`, as)]) assert.equal(card(html), "", as);
  const at = /name="-at" value="([^"]+)"/.exec(told)[1], no = await s.act("change_back", { "-at": at }, "manager"); assert.equal(no.status, 403); assert.equal((await s.row()).where, "Moved by me");
  const back = await s.act("change_back", { "-at": at }); assert.equal(back.status, 200, back.say); assert.deepEqual(await s.row(), was);
  assert.match(words(card(await s.line())), /What was changed here 2 You put it back, and changed Where from “Moved by me” to “Rack 1”/); assert.doesNotMatch(card(await s.line()), /Put it back</, "there is nothing left to put back");
});
test("a value filled in or emptied is said as that, and a change made since is never written over", async () => {
  const s = await shop(); await s.change({ cavities: "" }, "manager", "m-102"); assert.match(words(card(await s.line("", "m-102"))), /emptied Cavities, which said “2”/);
  const at = /name="-at" value="([^"]+)"/.exec(card(await s.line("", "m-102")))[1]; await s.change({ cavities: "6" }, "", "m-102");
  const now = card(await s.line("", "m-102")); assert.match(words(now), /You filled in Cavities: “6”/); assert.doesNotMatch(now, /Put it back</);
  const no = await s.act("change_back", { "-at": at }, "", "m-102"); assert.equal(no.status, 400); assert.match(no.say, /changed again since, so nothing was put back/); assert.equal((await s.row("M-102")).cavities, 6);
  // the owner's own changes are on the line, and not in what the team did
  assert.match(words(card(await s.screen(`thing=${s.kind}`))), /Changed by your team 1 /);
});
test("a line that takes another name keeps what was changed on it, and both go back", async () => {
  const s = await shop(), [key] = Object.keys(await s.row("M-103")); await s.change({ where: "Bench" }, "manager", "m-103"); assert.equal((await s.change({ [key]: "M-300" }, "manager", "m-103")).status, 200);
  const told = card(await s.line("", "m-300")); assert.match(words(told), /What was changed here 2 .*from “M-103” to “M-300”.*Put it back .*Where from “Rack 1” to “Bench”.*Put it back/);
  const ats = [...told.matchAll(/name="-at" value="([^"]+)"/g)].map((m) => m[1]); assert.equal((await s.act("change_back", { "-at": ats[0] }, "", "m-300")).status, 200);
  const again = card(await s.line("", "m-103")), at = [...again.matchAll(/name="-at" value="([^"]+)"/g)].map((m) => m[1]).at(-1); assert.equal((await s.act("change_back", { "-at": at }, "", "m-103")).status, 200); assert.equal((await s.row("M-103")).where, "Rack 1");
});
test("the words a manager reads say what they may do: change a line and add, and not take away or change the headings", async () => {
  const s = await shop(), page = words(await s.screen(`define=1&thing=${s.kind}`, "manager")); assert.doesNotMatch(page, /only the owner can .* or change what is here/);
  assert.match(page, /The owner sent this in molds\.csv\. You can change what any of its lines says, and add to it\. Only the owner can take .* off the map, take out a line of that file, or change the headings here\. Each change you make to a line is kept with your name, and the owner can put it back\./);
});
test("only what differs is kept, never how a row came to be, and the oldest make room", () => {
  const S = (row, more = {}) => ({ kinds: { mold: { key: "mold" } }, entered: { mold: [{ mold: "A", ...row }] }, ...more }), at = "2026-12-30T10:00:00Z", by = { id: "m1", name: "Sam", role: "manager" }, on = { kind: "mold", key: "a", by, at };
  assert.equal(lineChanged(S({ where: "1", by: "typed" }), S({ where: "1" }), on).line_changes, undefined);
  const one = lineChanged(S({ where: "1", ai: { where: "1" } }), S({ where: "2" }), on); assert.deepEqual(one.line_changes, [{ ...on, was: { where: "1" }, now: { where: "2" }, ai: ["where"] }]);
  assert.deepEqual(changesOn(propsMoved(one, "mold", { where: "shelf" }), "mold", "a")[0].now, { shelf: "2" }); assert.equal(changesOn(one, "other").length, 0);
  let s = S({ where: 0 }); for (let i = 1; i <= MOST + 5; i += 1) s = lineChanged(s, { ...s, entered: { mold: [{ mold: "A", where: i }] } }, on); assert.equal(s.line_changes.length, MOST); assert.equal(changesOn(s, "mold")[0].now.where, MOST + 5);
});
