/**
 * Who changed a line, from what, and when (lib/line_changes.js), over the real route on an invented shop: a manager changes what a line says, the owner reads
 * it on the line and on the list, and puts it back; nobody else is shown it or may, and a later change is never written over.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { newStore } from "../scripts/trial/built_stores.mjs";
import { appOf } from "../scripts/trial/serve.mjs";
import { MOST, MOST_FILED, changesOn, fileChanged, lineChanged, propsMoved } from "./line_changes.js";
import { changeSaid } from "./owner_business.js";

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

/** A hire yard's list, sent by its owner and then, two of its lines, by somebody on the team. */
const GEAR = (rows) => file("hire gear.csv", [["Gear no", "What", "Depth ft", "Kept at", "Day rate"], ...rows]), YARD = [["G-1", "Trench box", 8, "Bay 1", "$90.00"], ["G-2", "Road plate", 1, "Bay 2", "$35.00"], ["G-3", "Pump", 20, "", "$60.00"], ["G-4", "Light tower", 30, "Bay 4", "$75.00"]];
const yard = async (s) => { assert.equal((await s.ask({ drop: { do: "in", files: [GEAR(YARD)] } })).status, 200); const setup = await s.setup(), kind = setup.drop.kinds[0]; return { kind, rows: async () => (await s.setup()).entered[kind], page: (as, key) => s.screen(`thing=${kind}${key ? `&key=${key}` : ""}`, as), came: (as) => s.screen("moved=1", as) }; };
const sent = (html) => [.../<div data-came-in>.*?<\/table>/s.exec(html)[0].matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => words(m[1])).filter((t) => /hire gear/.test(t));

test("what a file from the team changed on a line is told in all three places, by who, from what and when, and goes back in one press", async () => {
  const s = await shop(), y = await yard(s);
  assert.equal(card(await y.page()), "", "a first file changed nothing");
  assert.equal((await s.ask({ drop: { do: "in", files: [GEAR([["G-1", "Trench box", 99, "Bay 1", "$90.00"], ["G-3", "Pump", 20, "Bay 7", "$60.00"], ["G-9", "Saw", 4, "Bay 1", "$20.00"]])] } }, "manager")).status, 200);
  // a box that stood empty is a change like any other, and a line that is new is none
  assert.match(words(card(await y.page())), /Changed by your team 2 .*G-1 : (?!You)[A-Z]\w*.* changed Depth ft from “8” to “99”, with hire gear\.csv, on [A-Z][a-z]{2} \d+, \d{4}\. Put it back/); assert.doesNotMatch(words(card(await y.page())), /G-9/);
  assert.match(words(card(await y.page("", "g-1"))), /What was changed here 1 .*from “8” to “99”.*Put it back/); assert.match(words(card(await y.page("", "g-3"))), /What was changed here 1 .*filled in Kept at: “Bay 7”, with hire gear\.csv, on .*Put it back/);
  const [last, first] = sent(await y.came()); assert.match(last, /3 lines.* G-1 : Changed Depth ft from “8” to “99”\. Put it back/); assert.doesNotMatch(first, /Changed/);
  // the one who sent it reads it where the files are, with no press; who may not see a price is told none of it
  assert.match(sent(await y.came("manager"))[0], /Changed Depth ft from “8” to “99”/); assert.doesNotMatch(sent(await y.came("manager"))[0], /Put it back/);
  for (const as of ["manager", "sales", "warehouse"]) assert.equal(card(await y.page(as)), "", as);
  const at = /name="-at" value="([^"]+)"/.exec(card(await y.page()))[1], act = (as = "") => s.ask({ act: { name: "change_back", kind: y.kind, key: "g-1", args: { "-at": at } } }, as);
  assert.equal((await act("manager")).status, 403); const back = await act(); assert.equal(back.status, 200, back.say); assert.ok(Object.values((await y.rows())[0]).includes(8));
  assert.doesNotMatch(sent(await y.came())[0].split("G-3")[0], /Put it back/); assert.match(words(card(await y.page("", "g-1"))), /You put it back, and changed Depth ft from “99” to “8”/);
});
test("the file taken back out takes what it changed with it, and put back says it again", async () => {
  const s = await shop(), y = await yard(s), filed = async () => ((await s.setup()).line_changes ?? []).map((c) => [c.key, c.was, c.now, c.file]);
  await s.ask({ drop: { do: "in", files: [GEAR([["G-2", "Road plate", 2, "Bay 2", "$35.00"]])] } }, "manager"); const was = await filed(); assert.equal(was.length, 1); assert.equal(was[0][3], "hire gear.csv");
  // before the press: the list that was there stays, and what will really happen to it is said
  const panel = (await s.screen("")).replace(/&#39;/g, "'"), asks = /data-pile-out data-ask="([^"]+)"/.exec(panel)[1]; assert.doesNotMatch(asks, /stops showing/); assert.match(asks, /Your list .+ stays: 1 line goes back to what it said before\./);
  const out = await s.ask({ drop: { do: "out" } }); assert.equal(out.status, 200, out.say); assert.deepEqual(await filed(), []); assert.equal(card(await y.page()), ""); assert.equal((await y.rows()).length, 4);
  assert.equal((await s.ask({ drop: { do: "back", at: out.back.drop } })).status, 200); assert.deepEqual(await filed(), was);
});
test("a list filled from a spreadsheet on its own page says the same of what it changed", async () => {
  const s = await shop(), y = await yard(s), sheet = { kind: y.kind, name: "counted.csv", sheets: [{ name: "", text: "Gear no,Depth ft\nG-4,31\nG-3,20" }] };
  const look = await s.ask({ sheet: { do: "look", ...sheet } }, "manager"), seal = /data-seal="([^"]+)"/.exec(look.sheet)?.[1]; assert.ok(seal, look.sheet?.slice(0, 400));
  assert.equal((await s.ask({ sheet: { do: "keep", ...sheet, seal } }, "manager")).status, 200);
  assert.match(words(card(await y.page())), /Changed by your team 1 G-4 : .* changed Depth ft from “30” to “31”, with counted\.csv, on/);
  assert.match([...(await y.came()).matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => words(m[1])).find((t) => /counted\.csv/.test(t)), /from “30” to “31”/);
});
test("a long file never takes the place of what was typed, and the veil holds over what a file changed", () => {
  const by = { id: "m1", name: "Sam", role: "manager" }, on = { by, at: "2026-12-30T10:00:00Z", name: "long.csv" }, S = { kinds: { mold: { key: "mold" } }, entered: { mold: [{ mold: "A", where: "1" }] } };
  const typed = lineChanged(S, { ...S, entered: { mold: [{ mold: "A", where: "2" }] } }, { kind: "mold", key: "a", by, at: "2026-12-29T10:00:00Z" });
  const all = fileChanged(typed, "mold", Array.from({ length: MOST_FILED + 50 }, (_, i) => ({ key: `k${i}`, values: [{ p: "where", was: "1", now: "2" }, { p: "note", was: null, now: "new" }] })), on).line_changes;
  assert.equal(all.length, MOST_FILED + 1); assert.equal(all[0].file, undefined); assert.deepEqual(all.at(-1).was, { where: "1", note: null }); assert.deepEqual(all.at(-1).now, { where: "2", note: "new" });
  const ont = { kinds: { mold: { own: true, fields: { mold: { type: "text" }, cost: { type: "number" }, where: { type: "text" } } } }, seat: { role: "manager" }, hides: (_k, p) => p === "cost", get: () => null }, c = { kind: "mold", key: "a", at: "2026-12-30", by, was: { cost: 5, where: "x" }, now: { cost: 9, where: "y" }, file: "a.csv" };
  assert.match(changeSaid(ont, S, c), /Where from “x” to “y”/); assert.doesNotMatch(changeSaid(ont, S, c), /Cost|“5”|“9”/); assert.equal(changeSaid(ont, S, { ...c, was: { cost: 5 }, now: { cost: 9 } }), "");
});

/** A tent maker's poles on loan: what is back has a day under "Came home" and a Yes, and nothing until then. */
const LOANS = (rows) => file("poles on loan.csv", [["Loan", "Pole set", "Lent to", "Went", "Came home", "Checked", "Bent", "Fee", "Remark"], ...rows]);
const OUT = [["P-1", "Ridge", "Ash Mill", "2026-05-02", "", "", "", "", "blue bag"], ["P-2", "Wall", "Bay Dairy", "2026-05-04", "2026-05-20", "Yes", 1, "$15.00", ""], ["P-3", "Ridge", "Cy Farms", "2026-05-06", "", "", "", "", ""], ["P-4", "Wall", "Dell Inn", "2026-05-08", "2026-05-30", "No", 2, "$20.00", ""]];
test("a file from the team that fills empty boxes on a line is told like any change, and Put it back empties every box it filled", async () => {
  const s = await shop(); assert.equal((await s.ask({ drop: { do: "in", files: [LOANS(OUT)] } })).status, 200); const kind = (await s.setup()).drop.kinds[0], page = (key, as) => s.screen(`thing=${kind}${key ? `&key=${encodeURIComponent(key)}` : ""}`, as), rows = async () => (await s.setup()).entered[kind];
  const was = structuredClone(await rows()), bare = (r) => Object.fromEntries(Object.entries(r).filter(([p]) => p !== "_is" && p !== "by" && p !== "line")), key = (n) => Object.values(was[n])[0].toLowerCase();
  assert.equal((await s.ask({ drop: { do: "in", files: [LOANS([["P-1", "Ridge", "Ash Mill", "2026-05-02", "2026-06-01", "Yes", 3, "$30.00", "red bag"], ["P-3", "Ridge", "Cy Farms", "2026-05-06", "2026-06-02", "", "", "", ""]])] } }, "manager")).status, 200);
  const one = words(card(await page(key(0)))); for (const t of [/filled in Came home: “Jun 1, 2026”/, /filled in Checked: “yes”/, /filled in Bent: “3”/, /filled in Fee: “30”/, /changed Remark from “blue bag” to “red bag”/, /with poles on loan\.csv, on/, /Put it back/]) assert.match(one, t);
  assert.match(words(card(await page(key(2)))), /What was changed here 1 (?!You).* filled in Came home: “Jun 2, 2026”/); assert.match(words(card(await page())), /Changed by your team 2 /); assert.equal(card(await page(key(1))), "");
  const came = async (as) => [...(await s.screen("moved=1", as)).matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => words(m[1])).filter((t) => /poles on loan/.test(t))[0];
  assert.match(await came(), /filled in Came home: “Jun 1, 2026”.*Filled in Came home: “Jun 2, 2026”/i); assert.match(await came("manager"), /Filled in Came home/); assert.doesNotMatch(await came("manager"), /Put it back/);
  for (const n of [0, 2]) {
    const form = /<form class="ob-why ob-changed".*?<\/form>/s.exec(card(await page(key(n))))[0], args = Object.fromEntries([...form.matchAll(/name="([^"]+)" value="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const back = await s.ask({ act: { name: "change_back", kind, key: key(n), args } }); assert.equal(back.status, 200, back.say); assert.deepEqual(bare((await rows())[n]), bare(was[n]));
  }
  assert.match(words(card(await page(key(2)))), /You put it back, and emptied Came home, which said “Jun 2, 2026”/);
});
