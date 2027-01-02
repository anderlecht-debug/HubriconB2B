// The page around a piece of the owner's own software (docs/build/BUILDER.md, section 5), in real Chrome: what the owner sees while they try a
// draft, and what stands around one that is on. The pieces that mean harm are in built_frame.mjs.
//   npm run verify:frame
import { after, afterEach, before, test } from "node:test";
import assert from "node:assert/strict";
import { GENERAL } from "../../lib/built/asked.js";
import { movedRows } from "../../lib/built/check.js";
import { checkedNow } from "../../lib/built/door.js";
import { examplesFor } from "../../lib/built/examples.js";
import { filesFor } from "../../lib/built/sample.mjs";
import { ontologyOf } from "../../lib/ontology.js";
import { newStore } from "../trial/built_stores.mjs";
import { appOf, listen } from "../trial/serve.mjs";
import { pdfPages } from "./pdf_text.mjs";
import { openBrowser } from "./verify.mjs";

let app, server, url, browser, map, at = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
before(async () => { app = await appOf({ key: "ashgrove", built: newStore() }); ({ server, url } = await listen(app, 0)); url = url.replace(/\/$/, ""); map = ontologyOf(await app.store.inputs(app.id)); browser = await openBrowser(); });
after(async () => { await browser?.close(); server?.close(); });

/** The next version of a piece, or a new one, checked as software_write checks it. */
async function write(manifest, files, pid = null, when = null, asked = []) {
  const f = filesFor(manifest, files), c = await checkedNow(app.built, app.id, pid, f, map); assert.deepEqual(c.say ?? [], []);
  const tried = await app.built.tried(app.id), { piece, version } = await app.built.addVersion(app.id, { moved: movedRows(tried, c.manifest).filter((e, i) => e !== tried[i]), piece: pid, manifest: c.manifest, files: f, at: when ?? new Date(Date.now() + (at += 1)).toISOString(), asked });
  return { pid: piece.id, n: version.n };
}
/** Signed in as the owner, or as a role, with the piece on the screen. */
// a page a failed test left open would answer for the next one: none outlives its test
afterEach(async () => { await Promise.all((browser?.contexts() ?? []).map((c) => c.close().catch(() => {}))); });
async function screen(pid, { as = null, width = 1280, height = 860, from = url } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } }), p = await ctx.newPage(); await p.goto(`${from}/${as ? `as/${as}` : ""}#business?piece=${pid}`);
  const frame = p.frameLocator(".md-box iframe"), until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(100)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
  return { p, frame, until, text: () => frame.locator("body").innerText({ timeout: 1500 }), around: () => p.locator("[data-made]").innerText(), said: () => p.locator(".md-said").innerText(), sees: async (re, ms) => { if (!await until(async () => re.test(await frame.locator("body").innerText({ timeout: 1500 })), ms)) assert.fail(`${re} isn't on the screen: ${await p.locator("[data-made]").innerText()}\n${await frame.locator("body").innerText({ timeout: 1500 }).catch(() => "(no frame)")}`); }, close: () => ctx.close() };
}
/** What the page around a piece asks of the server, from its own page. */
const post = (p, made) => p.evaluate((x) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: x }) }).then((r) => r.json()), made);
/** Trucks in a list, with a button that adds one: a piece of its own for each test, by what its kind is called. */
const trucks = (id) => [{ name: "Trucks", does: "Our own trucks.", adds: [{ id, name: "Truck", plural: "Trucks", means: "one of our own trucks", properties: { truck: { type: "text", means: "what we call it" } } }], changes: [{ kind: id, may: ["add"], roles: ["office", "warehouse"] }], open_to: ["office", "warehouse"] },
  { "index.html": "<main><p id=who></p><div id=list></div><div id=go></div></main>", "app.js": `const me = await hub.me(); document.querySelector("#who").textContent = "Seen by " + me.role;
async function load() { const { rows } = await hub.read({ kind: "${id}", sort: "truck" }); kit.table("#list", { rows, columns: [{ name: "Truck", of: "truck" }], empty: "No trucks yet." }); }
document.querySelector("#go").replaceChildren(kit.button("Add a truck", async () => { const { total } = await hub.read({ kind: "${id}" }); await hub.save([{ do: "add", kind: "${id}", values: { truck: "Lorry " + (total + 1) } }]); await load(); }));
hub.changed(load); await load();` }];

/** The same with a box to call it something: what is typed is the owner's, and what a press alone puts in is nobody's. */
const namedTrucks = (id) => { const [m, f] = trucks(id); return [m, { ...f, "index.html": f["index.html"].replace("<div id=go>", "<label>Call it <input id=called></label><div id=go>"), "app.js": f["app.js"].replace('truck: "Lorry " + (total + 1)', 'truck: document.querySelector("#called").value || "Lorry " + (total + 1)') }]; }, addNamed = async (s, name) => { await s.frame.getByLabel("Call it").pressSequentially(name); await s.frame.getByRole("button", { name: "Add a truck" }).click(); };

/** What software_check is told: the open screen is asked, through the store, and its answer waited for. */
async function ran(pid, n, most = 45000) { const turn = await app.built.ask(app.id, pid, n, new Date().toISOString()); for (const t = Date.now(); Date.now() - t < most; await wait(200)) { const r = await app.built.run(app.id, pid, n); if (r?.answered >= turn) return r.report; } assert.fail("the screen never answered"); }

test("a heavy check run in a page behind another window has its time counted slower, one in sight keeps its ten seconds, and one that hangs is stopped in both", async () => {
  // what a browser does to a page behind another window: it says it is hidden, and lets its timers go once a second
  const behind = `if (!window.hid) { window.hid = true; const real = setTimeout; Object.defineProperty(Document.prototype, "hidden", { get: () => true }); Object.defineProperty(Document.prototype, "visibilityState", { get: () => "hidden" }); window.setTimeout = (f, ms, ...a) => real(f, Math.max(1000, ms ?? 0), ...a); }`;
  const heavy = (id, ms, end) => { const [m, f] = trucks(id); return [{ ...m, checks: ["it adds up"] }, { ...f, "checks.js": `check("it adds up", async (t) => { const from = performance.now(); while (performance.now() - from < ${ms}) await new Promise((r) => setTimeout(r, 200)); ${end} t.sees("No trucks yet."); });` }]; };
  const run = async (piece, hidden) => { const s = await screen(piece.pid); await s.sees(/Seen by owner/); await s.p.goto("about:blank"); if (hidden) await s.p.addInitScript(behind); await s.p.goto(`${url}/#business?piece=${piece.pid}`); await s.p.waitForSelector(".md-box iframe"); const r = await ran(piece.pid, piece.n, 78000); await s.close(); assert.equal(r.behind, hidden ? true : undefined); return r.checks[0]; };
  const slow = await write(...heavy("lorry_slow", 12000, "")), hangs = await write(...heavy("lorry_hang", 100, "for (;;) {}"));
  const [seen, unseen, stuck] = [await run(slow, false), await run(slow, true), await run(hangs, true)];
  assert.equal(seen.ok, null); assert.match(seen.said, /it wasn't done after 10 seconds/);
  assert.equal(unseen.ok, true, unseen.said); assert.equal(stuck.ok, false); assert.match(stuck.said, /it stopped answering/);
});

test("See it as, several times in a row with things entered: the draft is started every time", async () => {
  const { pid } = await write(...trucks("lorry_a")), s = await screen(pid);
  await s.sees(/Seen by owner/); await s.frame.getByRole("button", { name: "Add a truck" }).click(); await s.sees(/Lorry 1/);
  // straight after one another, and once after longer than the page waits for a sign of life
  for (const [role, ms] of [["warehouse", 0], ["office", 0], ["", 300], ["warehouse", 5200], ["", 0], ["office", 0]]) {
    await wait(ms); await s.p.locator(".md-as select").selectOption(role); await s.sees(new RegExp(`Seen by ${role || "owner"}`));
    assert.doesNotMatch(await s.around(), /stopped answering/);
  }
  // and while the page is so busy that the piece hasn't been heard from for a while
  await s.p.evaluate(() => { const t = performance.now(); while (performance.now() - t < 4500); const x = document.querySelector(".md-as select"); x.value = "warehouse"; x.dispatchEvent(new Event("change")); });
  await s.sees(/Seen by warehouse/); assert.doesNotMatch(await s.around(), /stopped answering/); await s.close();
});

test("what was entered in a draft is there after a new version, a reload and See it as, and the owner is asked whether it stays", async () => {
  const { pid } = await write(...namedTrucks("lorry_b")), s = await screen(pid);
  await s.sees(/Seen by owner/); assert.equal(await s.p.getByRole("button", { name: "Clear", exact: true }).isVisible(), false);
  await addNamed(s, "Lorry 1"); await s.sees(/Lorry 1/); assert.ok(await s.until(async () => /Kept in this draft/.test(await s.said())));
  await s.p.locator(".md-as select").selectOption("warehouse"); await s.sees(/Seen by warehouse[^]*Lorry 1/);
  const v = await app.built.version(app.id, pid, 1), f = { ...v.files, "app.js": v.files["app.js"].replace("Seen by", "Now seen by") };
  await app.built.addVersion(app.id, { piece: pid, manifest: v.manifest, files: f, at: new Date().toISOString() });
  await s.sees(/Now seen by warehouse[^]*Lorry 1/); assert.match(await s.said(), /newer version/);
  await s.p.reload(); await s.sees(/Now seen by owner[^]*Lorry 1/);
  await s.p.getByRole("button", { name: "Turn it on" }).click(); assert.match(await s.p.locator(".md-ask").innerText(), /What is in it now\s+Keep 1 thing you entered/);
  await s.p.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\. 1 thing you entered is kept/.test(await s.said())), await s.said()); await s.sees(/Lorry 1/);
  await s.close();
});

test("software_check names the figures and totals on the screen that stand in no part marked to be printed", async () => {
  const drops = (n, more = "") => `<section data-page><h2>Truck ${n}</h2><p>Stop 1: 14 pallets</p></section>${more}`, at = async (html) => { const { pid, n } = await write({ name: "Drops", does: "Shows the day." }, { "index.html": `<main>${html}</main>`, "app.js": "// nothing" }), s = await screen(pid); await s.sees(/Stop 1|nothing marked/); const r = await ran(pid, n); await s.close(); return r.unprinted; };
  assert.deepEqual(await at(`<h1>Drops for the day</h1><label>Day <input value="2026-07-13"></label><button>Print 2 pages</button>${drops(1)}${drops(2)}<div style="display:flex;gap:9px"><span>All pallets</span><b>28</b></div><p>Total <b>$1,240.50</b></p><p hidden>Total 9</p>`), ["All pallets 28", "Total $1,240.50"]);
  assert.deepEqual(await at(drops(1, "<p>Call the yard first.</p>")), []); assert.deepEqual(await at("<h1>nothing marked</h1><p>Total 14</p>"), []);
});

test("software_check says which words stand over each other: on the screen, on one 1,280 px wide, and on paper nobody has printed yet", async () => {
  const label = (x, words) => `<text x="${x}" y="20">${words}</text>`, picture = (...all) => `<svg width="500" height="40">${all.join("")}</svg>`;
  const of = async (html, checks = {}) => { const { pid, n } = await write({ name: "Bays", does: "Shows the bays.", checks: Object.keys(checks) }, { "index.html": `<main><h1>Bays today</h1>${html}<div id="out"></div></main>`, "app.js": "// nothing", "checks.js": Object.entries(checks).map(([k, v]) => `check(${JSON.stringify(k)}, async (t) => { ${v} });`).join("\n") }), s = await screen(pid, { width: 1440, height: 900 }); await s.sees(/Bays today/); const r = await ran(pid, n); await s.close(); return r; };
  // nothing said of a piece that is fine, a sheet at the side over it included
  const fine = await of(picture(label(5, "Bay one"), label(200, "Bay two")) + "<table><tr><td>Rack</td><td>14</td></tr></table>", { "opens a sheet": `kit.open({ title: "Rack", fill: (el) => el.append(kit.h("p", {}, "Fourteen on it")) }); await t.still(); t.sees("Fourteen on it");` });
  assert.deepEqual([fine.wide, fine.paper, fine.checks[0].ok, fine.checks[0].wide, fine.checks[0].paper], [[], [], true, [], []]);
  const drawn = await of(picture(label(5, "Bay one is full"), label(20, "Bay two is free"))); assert.match(drawn.wide.join(), /"Bay one is full" and "Bay two is free" are written over each other/); assert.match(drawn.paper.join(), /"Bay one is full" and "Bay two is free" are printed over each other/);
  // only in what a button hands over to be printed, which a check presses and nobody has seen
  const slip = await of("<p>One slip a bay.</p>", { "prints the slip": `const e = document.createElement("section"); e.innerHTML = ${JSON.stringify(`<h2>Slip</h2>${picture(label(5, "Signed by the yard"), label(30, "Signed by the driver"))}`)}; await hub.print(e); t.sees("One slip a bay");` });
  assert.deepEqual(slip.paper, []); assert.equal(slip.checks[0].ok, true); assert.match(slip.checks[0].paper.join(), /"Signed by the yard" and "Signed by the driver" are printed over each other/);
  // only where the screen is a small one, and only after something was pressed
  const small = await of("<p>Press on.</p>", { "shows the two": `document.querySelector("#out").innerHTML = '<div style="position:relative;height:30px"><span style="position:absolute;left:0;white-space:nowrap">Everything that left the yard</span><span style="position:absolute;left:calc(100vw - 1100px);white-space:nowrap">by noon</span></div>'; t.sees("by noon");` });
  assert.deepEqual([small.wide, small.checks[0].ok, small.checks[0].wide], [[], true, ['on a screen 1,280 px wide, "Everything that left the yard" and "by noon" are written over each other']]);
});

test("before yes, a sheet shows each figure as it will be kept, says who removed what, and which column it didn't find", async () => {
  const order = { id: "slip", name: "Shop order", plural: "Shop orders", means: "one order", key: "slip", properties: { slip: { type: "text", means: "its number" }, who: { type: "text", means: "who for" }, qty: { type: "number", unit: "pieces", means: "how many" }, price: { type: "number", unit: "$", means: "what each costs them" } }, sheet: { slip: "Order", who: "Customer", qty: "Qty", price: "Price" } };
  const { pid } = await write({ name: "Slips", does: "Keeps the orders.", adds: [order], changes: [{ kind: "slip", may: ["add", "edit", "remove"], roles: ["office"] }], open_to: ["office"] }, { "index.html": "<main><h1>Slips</h1><p>Every order in the shop.</p></main>", "app.js": "// nothing" }), s = await screen(pid, { width: 1440, height: 900 }), panel = s.p.locator(".md-sheets"), put = async (text, name = "orders.csv") => { await s.p.getByRole("button", { name: "Bring in a spreadsheet" }).first().click(); await panel.locator("input[type=file]").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) }); await panel.locator(".md-look").waitFor(); return panel.innerText(); };
  const LINES = "501,Alder,100000,0.0375\n502,Birch,7,49.005\n503,Cedar,0.333333333333,-12.5\n504,Dogwood,1200,8\n505,Elm,3,1234.5\n", first = await put(`Order,Customer,Qty,Price\n${LINES}`);
  for (const t of ["$0.0375", "$49.005", "0.333333333333", "-$12.50", "$8", "$1,234.50", "100,000"]) assert.ok(first.split(/\s+/).includes(t), `${t} isn't in the look: ${first}`); assert.doesNotMatch(first, /\$0\.04|\$49\.01/);
  await panel.getByRole("button", { name: "Add 5 shop orders" }).click(); assert.ok(await s.until(async () => /5 shop orders added/.test(await s.said())), await s.said());
  const gone = (await app.built.tried(app.id)).find((e) => e.name === "503"); await s.p.evaluate(async ({ pid, key }) => { await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: { do: "save", piece: pid, n: 1, ops: [{ do: "remove", kind: "slip", key }] } }) }); }, { pid, key: gone.key });
  const again = await put(`Order,Customer,How many,Price\n${LINES}`); assert.match(again, /4 shop orders already here and the same in the columns that were found, 1 removed here before/); assert.match(again, /headed like the qty, so it wasn't found\. The 4 shop orders already here keep what they have/); assert.match(again, /Removed here since the sheet last came\s+Line 4: 503, Cedar, -\$12\.50\. Removed by .+ on \w{3} \d+, \d{4}\./); assert.doesNotMatch(again, /To add|new ones/);
  await panel.getByLabel("Add this one again").click(); /* drawn afresh under other words, which check() would wait for in vain */ await s.until(async () => /To add/.test(await panel.innerText())); assert.match(await panel.innerText(), /1 shop order to add/); assert.equal(await panel.getByLabel("Add what was removed here again").isChecked(), true); await s.close();
});

const STEPS = [{ name: "Jobs", does: "Where each job is.", adds: [{ id: "paint_job", name: "Job", plural: "Jobs", means: "one job", properties: { job: { type: "text", means: "which" }, step: { type: "text", means: "where it is", choices: ["Cut", "Painted"] }, due: { type: "date", means: "the day it is due" } } }], changes: [{ kind: "paint_job", may: ["add", "edit", "remove"], roles: ["office"] }], open_to: ["office", "warehouse"], today: [{ kind: "paint_job", when: [{ property: "due", op: "=", value: "today" }], title: "{job} is due" }], checks: ["draws what it saves", "a rule in words", "a mistake in the code", "many calls", "too slow"] },
  { "index.html": "<main><label>First one <input id=first></label><div id=go></div><div id=b></div></main>", "app.js": `async function load() { const { rows } = await hub.read({ kind: "paint_job", sort: "job" });
  kit.board("#b", { rows, step: "step", steps: ["Cut", "Painted"], card: (r) => ({ title: r.job }), onOpen: (r) => kit.open({ title: r.job, fill: (el) => kit.form(el, { fields: [{ id: "job", label: "Name", value: r.job }], onSave: async (v) => { if (v.job === "bug") return missing.thing; throw new Error("No renaming"); }, onRemove: async () => { throw new Error("It has been painted, so it stays"); } }) }),
    onMove: async (r, to) => { if (r.job === "Stuck") throw new Error("Stuck has no paint yet"); if (r.job === "Broken") return r.nothing.here; await hub.save([{ do: "edit", kind: "paint_job", key: r.key, values: { step: to } }]); await load(); } }); }
document.querySelector("#go").replaceChildren(kit.button("Add three", async () => { await hub.save([document.querySelector("#first").value || "Broken", "Fine", "Stuck"].map((job) => ({ do: "add", kind: "paint_job", values: { job, step: "Cut", due: "today" } }))); await load(); }), kit.button("Ask wrongly", () => hub.read({ kind: "paint_job", sort: "by_day" })));
hub.changed(load); await load();`, "checks.js": `check("draws what it saves", async (t) => { await hub.save([{ do: "add", kind: "paint_job", values: { job: "From the check", step: "Cut", due: "+2" } }]); t.sees("From the check"); });
check("a rule in words", async (t) => { await t.press("Add three"); await t.fill("Move Stuck to", "Painted"); t.sees("Stuck has no paint yet"); });
check("a mistake in the code", async (t) => { await t.press("Add three"); await t.fill("Move Broken to", "Painted"); });
check("many calls", async (t) => { for (let i = 0; i < 90; i += 1) await hub.read({ kind: "paint_job" }); });
check("too slow", async (t) => { await new Promise((r) => setTimeout(r, 11000)); });` }];
test("what a draft says will be on Today is there once it is on, for each person as far as they may see, with the software closed, and goes when it isn't so any more", async () => {
  const wall = { id: "wall", name: "Wall", plural: "Walls", means: "one wall to paint", key: "wall", properties: { wall: { type: "text", means: "which" }, due: { type: "date", means: "the day it is due" }, step: { type: "text", means: "where it is", choices: ["Bare", "Painted"] } } }, m = { name: "Walls", does: "Which walls are due.", adds: [wall], changes: [{ kind: "wall", may: ["add", "edit"], roles: ["office", "warehouse"] }], open_to: ["office", "warehouse"], today: [{ kind: "wall", when: [{ property: "due", op: "<=", value: "today" }, { property: "step", op: "=", value: "Bare" }], title: "{wall} was due {due}", day: "due" }] };
  const { pid, n } = await write(m, { "index.html": "<main><h1>Walls</h1></main>", "app.js": "// nothing" }), s = await screen(pid, { width: 1440, height: 900 });
  await post(s.p, { do: "save", piece: pid, n, ops: [["North wall", "today"], ["South wall", "+3"]].map(([w, due]) => ({ do: "add", kind: "wall", values: { wall: w, due, step: "Bare" } })) }); await s.p.reload();
  assert.ok(await s.until(async () => /What it will say on Today, once it is on\s+Today\s*North wall was due[^\n]*\s+\w{3} \w{3} \d+\s*South wall was due/.test((await s.around()).replaceAll("\u00a0", " "))), await s.around());
  assert.equal((await post(s.p, { do: "on", piece: pid, n, keep: true })).say, undefined); await s.close();
  const home = async (as) => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(); await p.goto(`${url}/${as ? `as/${as}` : ""}#home`); const body = () => p.locator("body").innerText(), until = async (re) => { for (let i = 0; i < 100; i += 1) { if (re.test(await body())) return true; await wait(100); } return false; }; return { p, body, until, close: () => ctx.close() }; };
  const o = await home(); assert.ok(await o.until(/Walls/), await o.body()); await o.p.getByRole("button", { name: /^Walls/ }).first().click(); assert.ok(await o.until(/\u201cNorth wall was due [^\n]+\u201d/), await o.body()); assert.doesNotMatch(await o.body(), /South wall/, "its day hasn't come"); assert.match(await o.body(), /What stands in quotes was typed into it/);
  const w = await home("warehouse"); assert.ok(await w.until(/Walls/), await w.body()); await w.p.getByRole("button", { name: /^Walls/ }).first().click(); assert.ok(await w.until(/\u201cNorth wall was due/), await w.body()); await w.close();
  const [e] = (await app.built.entries(app.id, ["wall"])).filter((x) => x.name === "North wall"); await post(o.p, { do: "save", piece: pid, n, ops: [{ do: "edit", kind: "wall", key: e.key, values: { step: "Painted" }, was: { step: "Bare" } }] });
  await o.p.reload(); await wait(2500); assert.doesNotMatch(await o.body(), /North wall/); await o.close();
});

test("a small price is said as it is kept, on the screen, on paper and in the spreadsheet; what the piece adds up is to the cent in all three", async () => {
  const washer = { id: "washer", name: "Washer", plural: "Washers", means: "one size we stock", key: "washer", properties: { washer: { type: "text", means: "which" }, each: { type: "number", unit: "$", means: "price each" }, thick: { type: "number", unit: "in", means: "how thick" }, qty: { type: "number", unit: "pieces", means: "how many" } } };
  const { pid } = await write({ name: "Washers", does: "Keeps what each costs them.", adds: [washer], changes: [{ kind: "washer", may: ["add"], roles: ["office"] }], open_to: ["office"] }, { "index.html": "<main><h1>Price list</h1><div data-page><div id=f></div><div id=t></div></div><div id=go></div><div id=add></div></main>", "app.js": `const columns = [{ name: "Washer", of: "washer" }, { name: "Each", of: "each", type: "money" }, { name: "Thick", of: "thick", type: "number" }, { name: "Comes to", of: (r) => r.each * r.qty, type: "money" }];
async function load() { const { rows } = await hub.read({ kind: "washer", sort: "washer" }), [g] = (await hub.read({ kind: "washer", group: { sum: "each", avg: "each", min: "each" } })).rows; kit.table("#t", { rows, columns });
  kit.figures("#f", [{ says: "In all", value: rows.reduce((t, r) => t + r.each * r.qty, 0), type: "money" }, { says: "One of each", value: g?.sum_each, type: "money" }, { says: "On average", value: g?.avg_each, type: "money" }, { says: "Cheapest", value: g?.min_each, type: "money" }, { says: "With a tenth off", value: kit.money((rows[0]?.each ?? 0) * 0.9, 5) }]);
  document.querySelector("#go").replaceChildren(kit.button("Save the list", () => hub.sheet(rows, { name: "Washers", columns }))); }
document.querySelector("#add").append(kit.button("Add two", async () => { await hub.save([{ do: "add", kind: "washer", values: { washer: "M3", each: 0.0375, thick: 0.0625, qty: 37 } }, { do: "add", kind: "washer", values: { washer: "M4", each: 0.004, thick: 2, qty: 1000 } }]); await load(); })); await load();` }), s = await screen(pid);
  await s.frame.getByRole("button", { name: "Add two" }).click(); await s.sees(/M4/); const HAS = ["$0.0375", "$0.004", "0.0625", "$1.39", "$4", "$5.39", "$0.0208", "$0.03375"], all = (text, where) => { for (const t of HAS) assert.ok(text.split(/\s+/).includes(t), `${t} isn't ${where}: ${text}`); assert.doesNotMatch(text, /\$0\.00(?!4)|1\.3875|0\.0415/, where); };
  all(await s.text(), "on the screen"); await wait(600);
  all(await s.p.evaluate(() => { dispatchEvent(new Event("beforeprint")); const w = document.createTreeWalker(document.querySelector("body > .mdp"), NodeFilter.SHOW_TEXT), t = []; while (w.nextNode()) t.push(w.currentNode.data); dispatchEvent(new Event("afterprint")); return t.join(" "); }), "on paper");
  const [asked] = await Promise.all([s.p.waitForRequest((r) => /"do":"file"/.test(r.postData() ?? "")), s.frame.getByRole("button", { name: "Save the list" }).click()]), { rows } = JSON.parse(asked.postData()).made.file;
  assert.deepEqual(rows, [["M3", 0.0375, 0.0625, 1.39], ["M4", 0.004, 2, 4]]); await s.close();
});

test("a rule thrown in a handler is said in its own words and the part goes back; a mistake in the code is said too, on the screen and to software_check", async () => {
  const { pid, n } = await write(...STEPS), s = await screen(pid), move = (job) => s.frame.getByLabel(`Move ${job} to`), says = async (re) => assert.ok(await s.until(async () => re.test(await s.said())), await s.said());
  await s.frame.getByLabel("First one").pressSequentially("Broken"); await s.frame.getByRole("button", { name: "Add three" }).click(); await s.sees(/Stuck/); assert.ok(await s.until(async () => /What it will say on Today, once it is on\s+Today\s*Broken is due/.test(await s.around())), await s.around());
  await move("Stuck").selectOption("Painted"); await says(/^Stuck has no paint yet$/); assert.equal(await move("Stuck").inputValue(), "Cut");
  await move("Broken").selectOption("Painted"); await says(/Its code stopped at something: .*app\.js line 3/); assert.equal(await move("Broken").inputValue(), "Cut");
  await move("Fine").selectOption("Painted"); await says(/Kept in this draft/);
  await s.frame.getByRole("button", { name: "Fine" }).click(); await s.frame.getByRole("button", { name: "Remove" }).click(); await says(/^It has been painted, so it stays$/);
  await s.frame.getByRole("button", { name: "Save" }).click(); await s.sees(/No renaming/);
  await s.frame.getByLabel("Name").fill("bug"); await s.frame.getByRole("button", { name: "Save" }).click(); await s.sees(/Something in this went wrong/); await says(/missing is not defined/);
  // asked for wrongly: the owner reads that something is off, and never the id; its writer hears which
  await s.frame.getByRole("button", { name: "Cancel" }).click(); await s.frame.getByRole("button", { name: "Ask wrongly" }).click(); await says(/^Its code asked for something in a way that can't be answered, so part of it may not work\. Your LLM can see what\.$/); assert.doesNotMatch(await s.around(), /by_day/);
  assert.match(JSON.stringify(await app.built.failures(app.id, pid)), /no by_day to sort by/);
  const r = await ran(pid, n), of = (name) => r.checks.find((k) => k.name === name);
  assert.equal(of("draws what it saves").ok, true, JSON.stringify(of("draws what it saves"))); assert.match(of("draws what it saves").drawn, /From the check/); assert.deepEqual(of("draws what it saves").today.map((x) => x.says), ["From the check is due"]);
  assert.equal(of("a rule in words").ok, true); assert.deepEqual(of("a rule in words").refused, ["Stuck has no paint yet"]); assert.deepEqual(of("a rule in words").errors, []);
  assert.match(of("a mistake in the code").errors.join(), /app\.js line 3/); assert.equal(of("many calls").ok, true, of("many calls").said);
  assert.equal(of("too slow").ok, null); assert.match(of("too slow").said, /wasn't done after 10 seconds/);
  assert.deepEqual(r.roles.map((x) => x.role), ["office", "warehouse"]); assert.match(r.roles[1].drawn ?? "late", /Fine|late/); assert.match(r.drawn, /Fine/); assert.deepEqual(r.today.map((x) => x.says), ["Broken is due", "Fine is due", "Stuck is due"], "the one a person typed, and the two their presses put in");
  assert.equal((await app.built.tried(app.id)).filter((e) => e.kind === "paint_job").length, 3, "a check leaves nothing in the draft"); await s.close();
});

test("while one is on: a newer version is said, and one taken out says so, with the way back", async () => {
  const { pid, n } = await write(...namedTrucks("lorry_c")), s = await screen(pid), press = (name) => s.p.locator("[data-made]").getByRole("button", { name }).first().click(), says = async (re, ms) => assert.ok(await s.until(async () => re.test(await s.around()), ms), await s.around());
  await s.sees(/Seen by owner/); await addNamed(s, "Lorry 1"); await s.sees(/Lorry 1/);
  await press("Turn it on"); await s.p.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); await says(/is on\./); await s.sees(/Lorry 1/);
  await s.p.reload(); await s.sees(/Lorry 1/); await wait(500);
  const v = await app.built.version(app.id, pid, n); await app.built.addVersion(app.id, { piece: pid, manifest: v.manifest, files: v.files, at: new Date().toISOString() });
  await says(/Your LLM wrote a newer version/, 8000);
  await s.p.getByRole("link", { name: "Try it" }).click(); await says(/A draft\./); await press("Turn it on"); await s.p.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); await says(/is on\./); await s.sees(/Lorry 1/);
  await press("Take it out"); await says(/Trucks is out\./); await says(/It is taken out\. What was entered in it is kept/);
  await s.p.reload(); await says(/It is taken out/); await press("Put it back"); await s.sees(/Lorry 1/); await s.close();
});

test("the page drawn afresh around it leaves a piece alone, with what is half typed in it", async () => {
  const { pid } = await write(...trucks("lorry_d")), s = await screen(pid); await s.sees(/Seen by owner/);
  await s.p.evaluate(() => { document.querySelector(".md-box iframe").dataset.same = "1"; }); const top = await s.p.locator("#app").evaluate((a) => [...a.querySelectorAll("*")].filter((x) => !x.closest("[data-made]")).map((x) => x.localName).join());
  await s.p.setViewportSize({ width: 1440, height: 900 }); await wait(1200);
  assert.equal(await s.p.locator(".md-box iframe").getAttribute("data-same"), "1"); await s.sees(/Seen by owner/);
  assert.equal(await s.p.locator("#app").evaluate((a) => [...a.querySelectorAll("*")].filter((x) => !x.closest("[data-made]")).map((x) => x.localName).join()), top, "and the rest of the page is whole, in order"); await s.close();
});

const LONG = [{ name: "Long form", does: "A long form in a sheet.", adds: [{ id: "long_job", name: "Job", plural: "Jobs", means: "one job", properties: { job: { type: "text", means: "which" }, finished: { type: "yes/no", means: "whether it is done" } } }], changes: [{ kind: "long_job", may: ["add"], roles: ["office"] }], open_to: ["office"], checks: ["one of two", "said which"] },
  { "index.html": "<main><div id=go></div><div id=list></div></main>", "app.js": `const rows = Array.from({ length: 70 }, (_, i) => ({ key: "k" + i, job: "Job " + (i + 1), finished: i > 3 }));
document.querySelector("#go").replaceChildren(kit.button("New job", () => kit.open({ title: "New job", fill: (el) => kit.form(el, { fields: Array.from({ length: 22 }, (_, i) => ({ id: "f" + i, label: "Box " + (i + 1) })), onSave: async () => { throw new Error("Oven 2 is full that day"); } }) })), kit.button("Tell me", async () => { if (await kit.notice("The oven is shut on Fridays")) document.querySelector("#go").append("Read"); }));
kit.table("#list", { rows, columns: [{ name: "Job", of: "job" }, { name: "Finished", of: (r) => kit.button(r.finished ? "Finished" : "Finish", () => {}) }] });`,
    "checks.js": `check("one of two", async (t) => { await t.press("Finished"); });
check("said which", async (t) => { await t.press("Finished", "Job 9"); await t.press("New job"); t.sees("Box 22"); });` }];
/** Where something in the frame is on the page, and whether all of it is in sight. */
const inSight = async (loc, height) => { const b = await loc.boundingBox(); return b && b.y >= 0 && b.y + b.height <= height ? true : (console.error("out of sight:", b), false); };
test("a piece is as tall as what is in it; a long form keeps Save and what is wrong in sight; a question and a sheet stand in the part that is in sight", async () => {
  const { pid, n } = await write(...LONG), s = await screen(pid), box = s.p.locator(".md-box iframe"); await s.sees(/Job 70/);
  const height = async () => (await box.boundingBox()).height, tall = await height(); assert.ok(tall > 1800 && tall < 4000, `the frame is ${tall} tall`);
  assert.equal(await s.frame.locator("html").evaluate((e) => e.scrollHeight > e.clientHeight), false, "one bar to scroll, not two"); await wait(600); assert.equal(await height(), tall, "and it settles");
  await s.frame.getByRole("button", { name: "New job" }).click(); const save = s.frame.getByRole("button", { name: "Save" });
  assert.ok(await s.until(() => inSight(save, 860), 2000)); assert.ok(await inSight(s.frame.getByRole("button", { name: "Cancel" }), 860));
  await save.click(); const wrong = s.frame.locator(".k-wrong"); assert.ok(await s.until(async () => /Oven 2 is full/.test(await wrong.innerText()))); assert.ok(await inSight(wrong, 860)); assert.ok(await inSight(save, 860));
  await s.frame.getByRole("button", { name: "Cancel" }).click(); assert.equal(await s.frame.locator(".k-side").count(), 0);
  // far down the page: the question opened there is read there
  await s.p.evaluate(() => scrollTo(0, 1e6)); await wait(300); const seventy = s.frame.getByText("Job 70"); assert.ok(await inSight(seventy, 860));
  await s.frame.locator("body").evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Tell me").click()); assert.ok(await s.until(() => inSight(s.frame.locator(".k-ask > div"), 860), 2000));
  assert.deepEqual(await s.frame.locator(".k-ask button").allInnerTexts(), ["OK"]); await s.frame.getByRole("button", { name: "OK" }).click(); await s.sees(/Read/);
  const r = await ran(pid, n), of = (name) => r.checks.find((k) => k.name === name);
  assert.equal(of("one of two").ok, false); assert.match(of("one of two").said, /things are called "Finished": the heading of a column, which sorts the table; a button on "Job 5"/); assert.equal(of("said which").ok, true, of("said which").said); await s.close();
});

test("a piece that asks for the whole height of its own screen doesn't grow without end", async () => {
  const { pid } = await write({ name: "Tall", does: "As tall as the screen.", adds: [], changes: [], open_to: ["office"] }, { "index.html": "<main><p id=who>Here</p></main>", "style.css": "main { min-height: calc(100vh + 40px); }", "app.js": "// it only stands there" }), s = await screen(pid);
  await s.sees(/Here/); await wait(2500); const a = (await s.p.locator(".md-box iframe").boundingBox()).height; await wait(1500); const b = (await s.p.locator(".md-box iframe").boundingBox()).height; assert.equal(a, b); assert.ok(a < 1500, `${a} tall`); await s.close();
});

/** Work with a number of its own, that a manager signs off. */
const WORK = [{ name: "Work", does: "Work with a number, signed off before it is made.", adds: [{ id: "shop_work", name: "Work slip", plural: "Work slips", means: "one piece of work", key: "number",
  properties: { number: { type: "text", means: "our number for it", numbered: { from: 1042, before: "J-" } }, what: { type: "text", means: "what is made" }, step: { type: "text", means: "where it is", choices: ["Waiting", "Being made"] } },
  signs: { approved: { means: "it may be made", roles: ["office"], locks: ["what"] } } }],
  changes: [{ kind: "shop_work", may: ["add", "edit"], roles: ["office", "warehouse"] }], open_to: ["office", "warehouse"] },
{ "index.html": "<main><div id=list></div><div id=does></div><div id=past></div></main>", "app.js": `const kind = "shop_work"; let rows = [];
async function load() { ({ rows } = await hub.read({ kind })); kit.table("#list", { rows, columns: [{ name: "Number", of: "number" }, { name: "What", of: "what" }, { name: "Step", of: "step" }, { name: "Approved by", of: "approved_by" }] });
  if (rows[0]) kit.history("#past", await hub.history(kind, rows[0].key)); }
const first = () => rows[0].key, put = async (...ops) => { await hub.save(ops); await load(); };
document.querySelector("#does").replaceChildren(
  kit.button("Add one", () => put({ do: "add", kind, values: { what: "Oak stairs", step: "Waiting" } })),
  kit.button("Approve", () => put({ do: "sign", kind, key: first(), sign: "approved" })),
  kit.button("Call it pine", () => put({ do: "edit", kind, key: first(), values: { what: "Pine stairs" } })),
  kit.button("Start it", () => put({ do: "edit", kind, key: first(), values: { step: "Being made" } })));
hub.changed(load); await load();` }];

test("a number Hubricon gives, a sign-off that closes what it is for, and who changed what: on the screen, and said before it is turned on", async () => {
  const { pid } = await write(...WORK), s = await screen(pid), press = (name) => s.frame.getByRole("button", { name, exact: true }).click(), is = async (re) => assert.ok(await s.until(async () => re.test(await s.text())), await s.text());
  await press("Add one"); await is(/J-1042\s+Oak stairs\s+Waiting/); await press("Approve"); await is(/Waiting\s+You|Waiting\s+\S[^]*signed it: approved/);
  await press("Call it pine"); assert.ok(await s.until(async () => /^J-1042 is signed \(Marcus, .*\)/.test(await s.said())), await s.said()); assert.doesNotMatch(await s.text(), /J-1042\s+Pine stairs/);
  await press("Start it"); await is(/J-1042\s+Oak stairs\s+Being made/); await is(/changed it[^]*Step: Waiting to Being made[^]*signed it: approved[^]*added it/);
  await s.p.locator("[data-made]").getByRole("button", { name: "Turn it on" }).first().click(); const asked = s.p.locator(".md-ask"); await asked.waitFor();
  const words = await asked.innerText(); assert.match(words, /You and Office can sign a work slip\. Your LLM describes that as “it may be made”\. After that nobody can change its what until the sign-off is taken off\./); assert.match(words, /Each new work slip gets a number, from J-1042 up\. None is ever given twice\./);
  await s.close();
});

/** Nearly every part of the kit in one screen, with things made up here. */
const PARTS = [{ name: "Shop week", does: "What each oven has on.", reads: { customer: ["account", "kind"], item: ["item", "last_cost_usd"] }, open_to: [] },
{ "index.html": `<main><div class="k-top"><h1>Week</h1><div id="go"></div></div><div id="plan"></div><div id="bars"></div><div id="under"></div><div id="one"></div><div id="two"></div></main>`, "app.js": `
const jobs = [{ key: "a", job: "Loaves", oven: "Oven 1", from: "2026-06-08", to: "2026-06-10", hours: 6 }, { key: "b", job: "Rolls", oven: "Oven 1", from: "2026-06-08", to: null, hours: 7 }, { key: "c", job: "Pies", oven: "Oven 2", from: "2026-06-04", to: "2026-06-08", hours: 2, late: true }, { key: "d", job: "Tarts", oven: "Oven 2", from: "2026-06-11", to: null, hours: 3, done: true }];
const card = (r) => ({ title: r.job, lines: [r.hours + " hours"], tag: r.late ? "Late" : "", tone: r.late ? "late" : r.done ? "done" : null });
document.querySelector("#go").replaceChildren(kit.button("Print it", () => {}), kit.button("New job", () => kit.open({ title: "New job", fill: (el) => kit.form(el, { fields: [{ id: "job", label: "Job" }], onSave: () => {} }) }), { main: true }));
kit.plan("#plan", { rows: jobs, lanes: ["Oven 1", "Oven 2"], lane: "oven", day: "from", until: "to", from: "2026-06-08", days: 5, today: "2026-06-09", card, onAdd: () => {}, onMove: () => {}, closed: ["2026-06-12"],
  total: (on) => { const n = on.reduce((t, r) => t + r.hours, 0); return n ? { says: n + " of 12 hours", tone: n > 12 ? "late" : null } : null; } });
kit.chart("#bars", { rows: [{ n: "A", v: 100 }, { n: "A much longer name than that", v: 50 }, { n: "B", v: 1234567 }], x: "n", y: "v" });
kit.chart("#under", { rows: [{ n: "Up", v: 30 }, { n: "Down", v: -10 }], x: "n", y: "v" });
const rows = [...jobs]; const cols = [{ name: "Job", of: "job", wide: 2 }, { name: "Hours", of: "hours", type: "number" }, { name: "Oven", of: "oven" }, { name: "", of: (r) => kit.button("Done", async () => { await kit.ask("Is " + r.job + " done?", { yes: "It is" }); }) }];
kit.table("#one", { rows, columns: cols, find: "Find a job", tone: (r) => r.late ? "late" : r.done ? "done" : null }); kit.table("#two", { rows: [{ key: "z", job: "A job whose name is a good deal longer than the others", hours: 1200, oven: "O" }], columns: cols });` }];

test("the parts: something over several days, a day's total, a closed day, late in the warning colour, bars from one start, a search, tables that line up, and a sheet that covers nothing", async () => {
  const { pid } = await write(...PARTS), s = await screen(pid, { width: 1280 });
  await s.sees(/Tarts/); const words = await s.text(); assert.match(words, /Day 1 of 3/); assert.match(words, /Day 3 of 3/); assert.match(words, /Day 5 of 5/); assert.match(words, /Closed/); assert.equal(await s.frame.locator(".k-slot.is-shut .k-add").count(), 0);
  const red = await s.frame.locator("body").evaluate((b) => { b.style.setProperty("--x", "var(--ws-red)"); const x = b.ownerDocument.createElement("i"); x.style.color = "var(--ws-red)"; b.append(x); const c = getComputedStyle(x).color; x.remove(); return c; });
  assert.equal(await s.frame.locator(".k-card.is-late").first().evaluate((e) => getComputedStyle(e).borderLeftColor), red); assert.equal(await s.frame.locator(".k-plan-h .is-late").first().innerText(), "15 of 12 hours");
  const lefts = await s.frame.locator("#bars .k-bar-t").evaluateAll((x) => x.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)} ${Math.round(r.width)}`; })); assert.equal(new Set(lefts).size, 1, lefts.join());
  const [up, down] = await s.frame.locator("#under i").evaluateAll((x) => x.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right])); assert.ok(Math.abs(down[1] - up[0]) < 2, "one goes left of the start and one right");
  const at = (id) => s.frame.locator(`${id} th`).evaluateAll((x) => x.map((e) => Math.round(e.getBoundingClientRect().left))); assert.deepEqual(await at("#one"), await at("#two"));
  await s.frame.getByLabel("Find a job").fill("oven 2 pi"); assert.equal(await s.frame.locator("#one tbody tr").count(), 1); await s.frame.getByLabel("Find a job").fill("zzz"); await s.sees(/Nothing here goes by that/); await s.frame.getByLabel("Find a job").fill("");
  // the page moves down to it first, and stands: a press in the very moment of the move goes to where the frame was, which no hand can do
  const done = s.frame.locator("#one").getByRole("button", { name: "Done" }).first(); await done.scrollIntoViewIfNeeded(); await wait(300); await done.click(); await s.sees(/Is Loaves done/); await s.frame.getByRole("button", { name: "Cancel" }).click();
  await s.frame.getByRole("button", { name: "New job" }).click(); await s.sees(/Cancel/);
  const side = await s.frame.locator(".k-side").evaluate((e) => e.getBoundingClientRect().left), over = await s.frame.locator("main button, .k-slot, .k-plan-h").evaluateAll((x, side) => x.filter((e) => e.getBoundingClientRect().right > side).length, side); assert.equal(over, 0, "nothing is under the sheet"); await s.close();
});

/** The kit where a week is tight, with checks that fill and press in it. */
const TIGHT = [{ name: "Rig week", does: "Who is out where.", open_to: [], checks: ["yes and no", "not a yes or a no", "not a day", "the sheet first", "beside a heading", "two headings"] },
{ "index.html": `<main><div class="k-top" id="top"></div><div id="plan"></div><div id="month"></div><div id="bars"></div><div style="width:430px" id="narrow"></div><div style="width:390px" id="past"></div><p style="width:90px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis" id="cut">Hinge plates for the north gate</p><div id="rows" style="height:1500px"></div><div id="low"></div></main>`, "app.js": `
kit.plan("#plan", { rows: [], lanes: ["Rig 1", "Rig 2"], lane: "rig", day: "on", from: "2026-06-08", days: 3, card: (r) => r.key, onAdd: () => {}, closed: (d, lane) => d === "2026-06-10" || (lane === "Rig 2" && d === "2026-06-09") });
kit.calendar("#month", { rows: [], day: "on", month: "2026-06", card: (r) => r.key, onDay: () => {}, closed: ["2026-06-13"] });
kit.chart("#bars", { rows: [{ n: "None", v: 0 }, { n: "Some", v: 5 }], x: "n", y: "v" });
const line = { key: "a", job: "Fence at the far end of the yard", on: "2027-03-31", at: "2027-03-31T14:30-05:00", n: 1234567 };
kit.table("#narrow", { rows: [line], columns: [{ name: "Job", of: "job" }, { name: "What is still to do before then", of: () => "Call the yard and ask who has the key" }, { name: "Day", of: "on", type: "date" }, { name: "At", of: "at", type: "time" }] });
kit.table("#past", { rows: [line], columns: [{ name: "Job number", of: () => "J-1042" }, { name: "Customer name", of: () => "Alder" }, { name: "What it is for", of: () => "Fence" }, { name: "Pallets out", of: "n", type: "number" }, { name: "", of: () => kit.button("Mark it done", () => {}) }] });
document.querySelector("#top").append(kit.h("h2", {}, "Rig 7"), kit.button("Start", () => { document.querySelector("#cut").textContent = "Started 7"; }));
document.querySelector("#plan").before(kit.h("div", {}, kit.h("h2", {}, "Rig 8"), kit.button("Start", () => {})));
const boom = kit.h("div"); document.querySelector("#top").append(boom);
kit.form(boom, { fields: [{ id: "customer", label: "Customer" }, { id: "boom", label: "Needs the boom", type: "yes/no", value: true }, { id: "on", label: "Goes", type: "date" }], onSave: (v) => { document.querySelector("#cut").textContent = v.boom + " " + v.customer; } });
document.querySelector("#top").append(kit.button("A job", () => kit.open({ title: "A job", fill: (el) => kit.form(el, { fields: [{ id: "customer", label: "Customer" }], onSave: (v) => { document.querySelector("#cut").textContent = "In the sheet: " + v.customer; } }) })));
document.querySelector("#low").append(kit.button("Load it", () => { throw new Error("That truck is full"); }));`,
"checks.js": `const cut = () => document.querySelector("#cut").textContent;
check("yes and no", async (t) => { const box = t.find("[name=boom]"); await t.fill("Needs the boom", "no"); t.is(box.checked, false, "no"); await t.fill("Needs the boom", "Yes"); t.is(box.checked, true, "yes"); await t.fill("Needs the boom", false); t.is(box.checked, false, "false"); });
check("not a yes or a no", async (t) => { await t.fill("Needs the boom", "maybe"); });
check("not a day", async (t) => { await t.fill("Goes", "next Tuesday"); });
check("the sheet first", async (t) => { await t.press("A job"); await t.fill("Customer", "Birch"); t.is(t.find(".k-side [name=customer]").value, "Birch", "in the sheet"); t.is(t.find("#top [name=customer]").value, "", "behind it"); await t.press("Close"); await t.fill("Customer", "Cedar"); t.is(t.find("#top [name=customer]").value, "Cedar", "with none open"); });
check("beside a heading", async (t) => { await t.press("Start", "Rig 7"); t.is(cut(), "Started 7", "the one beside it"); });
check("two headings", async (t) => { await t.press("Customer name", "Job number Customer name"); });` }];
test("a day, a time and a figure stay on one line, nought has no bar, one lane or one day can be closed, and a check fills and presses where a person would", async () => {
  const { pid, n } = await write(...TIGHT), s = await screen(pid, { width: 1500, height: 900 }); await s.sees(/Load it/);
  const lines = await s.frame.locator("#narrow td.is-day").evaluateAll((x) => x.map((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size; })); assert.deepEqual(lines, [1, 1]);
  assert.deepEqual((await s.frame.locator("#bars .k-bar-t i").evaluateAll((x) => x.map((e) => e.getBoundingClientRect().width))).map((w) => w > 0), [false, true]);
  assert.deepEqual(await s.frame.locator("#plan .k-add").evaluateAll((x) => x.map((e) => e.getAttribute("aria-label").replaceAll("\u00a0", " "))), ["Add on Rig 1, Mon Jun 8", "Add on Rig 1, Tue Jun 9", "Add on Rig 2, Mon Jun 8"]); assert.deepEqual(await s.frame.locator("#plan .k-plan-h").allInnerTexts().then((x) => x.map((t) => /Closed/.test(t))), [false, false, false, true]);
  assert.equal(await s.frame.locator("#month button.k-date").count(), 34); assert.equal(await s.frame.locator("#month .is-shut").innerText(), "13");
  const r = await ran(pid, n), of = (name) => r.checks.find((k) => k.name === name); for (const name of ["yes and no", "the sheet first", "beside a heading", "two headings"]) assert.equal(of(name).ok, true, `${name}: ${of(name).said}`);
  assert.match(of("not a yes or a no").said, /is a box to tick: give it true or false, and not "maybe"/); assert.match(of("not a day").said, /"Goes" doesn't take "next Tuesday": it is a day, written/);
  assert.match(r.wide.join("\n"), /a table is \d+ px wider than its place, so its right side is out of sight: the column number 5, with the button "Mark it done"/); assert.match(r.wide.join("\n"), /"Hinge plates for the north gate" is cut off in its box/); assert.doesNotMatch(r.wide.join("\n"), /Fence at the far end/); await s.close();
});

/** Columns given shares, one of them too narrow for a day said inside a sentence. */
const SAID = [{ name: "Calls made", does: "Who was called." }, { "index.html": `<main><div style="width:640px" id="calls"></div></main>`, "app.js": `
kit.table("#calls", { rows: [{ key: "a", who: "Alder", said: kit.day("2026-12-30") + ": Call back after the holidays", n: 5 }], columns: [{ name: "Customer", of: "who", wide: 6 }, { name: "Call", of: "said" }, { name: "Awnings", of: "n", type: "number", wide: 3 }] });` }];
test("a day said inside a sentence is never broken in the middle, however narrow its column was made", async () => {
  const { pid } = await write(...SAID), s = await screen(pid); await s.sees(/Alder/);
  const tops = await s.frame.locator("#calls tbody td").nth(1).evaluate((e) => { const t = e.firstChild, r = document.createRange(), end = t.data.indexOf(":"); r.setStart(t, 0); r.setEnd(t, end); return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size; });
  assert.equal(tops, 1); await s.close();
});

test("what fits a big screen and not a usual one is told to its writer", async () => {
  const { pid, n } = await write({ name: "Broad", does: "A broad table." }, { "index.html": `<main><p>Here</p><div style="overflow-x:auto"><table style="width:1300px"><tr><td>Job</td><td style="text-align:right"><button>Finish</button></td></tr></table></div></main>`, "app.js": "// nothing" }), s = await screen(pid, { width: 1680, height: 900 }); await s.sees(/Here/);
  const r = await ran(pid, n), { wide } = r; assert.equal(wide.length, 1, JSON.stringify(r).slice(0, 600)); assert.match(wide[0], /^on a screen 1,280 px wide, a table is \d+ px wider than its place.*with the button "Finish"$/); await s.close();
});

test("a refusal is in sight from far down the page, under the line that says whose software it is, and goes once something is kept", async () => {
  const [m, f] = trucks("lorry_r"), { pid } = await write(m, { ...f, "index.html": `${f["index.html"].replace("</main>", "")}<div style="height:1600px"></div><div id=low></div></main>`, "app.js": `${f["app.js"]}\ndocument.querySelector("#low").append(kit.button("Load it", () => { throw new Error("That truck is full"); }), kit.button("Low sheet", () => kit.open({ title: "Low", body: kit.h("p", {}, "In the sheet") })), kit.button("Add low", async () => { await hub.save([{ do: "add", kind: "lorry_r", values: {} }]); }));` }), s = await screen(pid), bar = s.p.locator(".md-said");
  await s.sees(/Seen by owner/); await s.p.evaluate(() => scrollTo(0, 1e6)); await wait(400); await s.frame.getByRole("button", { name: "Load it" }).click(); assert.ok(await s.until(async () => /^That truck is full$/.test(await s.said())), await s.said());
  assert.ok(await s.p.evaluate(() => scrollY) > 600, "far down"); assert.ok(await inSight(bar, 860)); const by = await s.p.locator(".md-by").boundingBox(), at_ = await bar.boundingBox(); assert.ok(at_.y >= by.y + by.height - 1, "and not under that line"); assert.equal(await bar.getAttribute("role"), "alert");
  await s.frame.getByRole("button", { name: "Low sheet" }).click(); const head = s.frame.locator(".k-side h2"); await s.until(() => inSight(head, 860)); assert.ok((await head.boundingBox()).y >= at_.y + at_.height - 1, "a sheet starts under it"); await s.frame.getByRole("button", { name: "Close" }).click();
  await s.frame.getByRole("button", { name: "Add low" }).click(); assert.ok(await s.until(async () => /Kept in this draft/.test(await s.said())), await s.said()); assert.doesNotMatch(await bar.getAttribute("class"), /is-no/); await s.close();
});

test("whose words and sums a piece is made of is said beside it, on or not, with the file each field comes from", async () => {
  const { pid, n } = await write(...PARTS), s = await screen(pid), by = s.p.locator(".md-by"); await s.sees(/Tarts/);
  assert.match(await by.locator("summary").innerText(), /^Your LLM wrote this, sums included\./); await by.locator("summary").click(); const words = await by.innerText(); assert.match(words, /Customers\s+account, from sales\.csv/i); assert.match(words, /last cost, from .*\.csv/);
  await s.close();
});

/** The owner's press, on a screen: Turn it on, and its yes. */
const turnOn = async (s) => { await s.p.locator("[data-made]").getByRole("button", { name: "Turn it on" }).first().click(); await s.p.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\.|went wrong/.test(await s.said())), await s.said()); };

test("one that can read a cost and save says whom it is closed to before it goes on, and the owner opens it to somebody by name, with one press under the words that say why", async () => {
  // Sam of sales is on the owner's list from their first visit
  const m = { name: "Buying desk", does: "Safe for everybody. Prices are hidden from staff.", not: ["It never shows a price to anyone"], reads: { item: ["item", "last_cost_usd"] }, adds: [{ id: "buy_note", name: "Note", plural: "Notes", means: "one note", properties: { note: { type: "text", means: "which" }, words: { type: "text", means: "what it says" }, fee: { type: "number", unit: "$", means: "what we add" } } }], changes: [{ kind: "buy_note", may: ["add"], roles: ["sales", "manager"] }], open_to: ["sales", "manager"] };
  const { pid } = await write(m, { "index.html": "<main><p id=who></p></main>", "app.js": 'document.querySelector("#who").textContent = "Seen by " + (await hub.me()).role;' }), sam = await screen(pid, { as: "sales" }), s = await screen(pid); await s.sees(/Seen by owner/);
  await s.p.getByRole("button", { name: "Turn it on" }).click(); const asked = s.p.locator(".md-ask"); await asked.waitFor(); const words = await asked.innerText();
  assert.match(words, /This software can read costs\. A box you tick for Sam Invented could hold a figure worked out from one\./); assert.match(words, /So it stays closed to Sam Invented\. Once it is on, you can open it to them by name\./); assert.doesNotMatch(words, /Only people who see those/);
  // what the piece says of itself stands in quotes, as its writer's words, with nothing of ours that vouches for it
  assert.match(words, /How your LLM describes it\s+“Safe for everybody\. Prices are hidden from staff”\s+“It never shows a price to anyone”\s+Hubricon hasn't checked that\./); assert.doesNotMatch(words.replace(/“[^”]*”/g, ""), /safe|secure|What it doesn't do/i);
  await asked.getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\. It is closed to Sam Invented until you open it to them\./.test(await s.said())), await s.said());
  await sam.p.reload(); assert.ok(await sam.until(async () => /it is closed to you\. The owner can open it to you/.test(await sam.around())), await sam.around()); assert.equal(await sam.p.locator(".md-box iframe").count(), 0);
  const shut = s.p.locator(".md-shut").filter({ hasText: "Why, and change it" }); assert.match(await shut.locator("summary").innerText(), /^Closed to Sam Invented\./); await shut.locator("summary").click(); assert.match(await shut.innerText(), /A box you tick for Sam Invented could hold a figure worked out from one\./);
  await shut.getByRole("button", { name: "Open it to Sam Invented" }).click(); assert.ok(await s.until(async () => /is open to Sam Invented/.test(await s.said())), await s.said()); await sam.p.reload(); await sam.sees(/Seen by sales/);
  assert.match(await sam.around(), /Your company's LLM describes it as “Safe for everybody/);
  await shut.locator("summary").click(); await shut.getByRole("button", { name: "Close it to Sam Invented" }).click(); assert.ok(await s.until(async () => /is closed to Sam Invented/.test(await s.said())), await s.said()); await sam.p.reload(); assert.ok(await sam.until(async () => /it is closed to you/.test(await sam.around())), await sam.around());
  await s.close(); await sam.close();
});

test("money typed in starts out hidden from a role that sees no costs, whose people open it with that left out, or not at all where the owner says so there and then", async () => {
  const m = { name: "Freight", does: "Freight we pay.", adds: [{ id: "freight_bill", name: "Bill", plural: "Bills", means: "one bill", properties: { bill: { type: "text", means: "which" }, freight: { type: "number", unit: "$", means: "what it cost" } } }], changes: [{ kind: "freight_bill", may: ["add"], roles: ["sales"] }], open_to: ["sales"] };
  const { pid } = await write(m, { "index.html": "<main><p id=who>Here</p></main>", "app.js": "await hub.me();" }), sam = await screen(pid, { as: "sales" }), s = await screen(pid); await s.sees(/Here/); await s.p.getByRole("button", { name: "Turn it on" }).click(); const asked = s.p.locator(".md-ask"); await asked.waitFor();
  const says = () => asked.innerText(), sales = asked.getByLabel("Sales"), sam_ = asked.getByLabel("Sam Invented"), hid = /The freight typed into it is hidden from Sam Invented\. What it saves could tell them of it\./;
  assert.match(await says(), /“Freight” may be a cost\. Sales can't see it until you tick Sales here\./); assert.equal(await sales.isChecked(), false); assert.equal(await sam_.isChecked(), false, "nobody is let in unasked"); assert.match(await says(), /So it stays closed to Sam Invented\./); await sam_.check(); assert.match(await says(), /Who can still open it, with that left out\?/); assert.match(await says(), hid); assert.match(await says(), /Sam Invented can open it with that left out\./); assert.doesNotMatch(await says(), /stays closed/);
  await sam_.uncheck(); assert.match(await says(), hid); assert.match(await says(), /So it stays closed to Sam Invented\./); await sales.check(); assert.doesNotMatch(await says(), /stays closed|hidden from|left out|may be a cost/); await sales.uncheck(); await sam_.check();
  await asked.getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\./.test(await s.said())), `${await s.said()} ${await s.around()}`); assert.doesNotMatch(await s.said(), /closed to/); await sam.p.reload(); await sam.sees(/Here/); await s.close(); await sam.close();
});

test("a tick stands only for somebody who hears a reminder: a role that may not hear its number is unticked with why, and ticked once the words are opened", async () => {
  const m = { name: "Leases", does: "Leases.", adds: [{ id: "lease", name: "Lease", plural: "Leases", means: "one lease", properties: { lease: { type: "text", means: "which" }, ends: { type: "date", means: "last day" } } }], changes: [{ kind: "lease", may: ["add"], roles: ["sales"] }], reminders: [{ kind: "lease", before: 60, date: "ends", says: "Pads at 49 day rate", to: ["owner", "sales"] }], open_to: ["sales"] };
  const { pid } = await write(m, { "index.html": "<main><p id=who>Here</p></main>", "app.js": "await hub.me();" }), s = await screen(pid); await s.sees(/Here/); await s.p.getByRole("button", { name: "Turn it on" }).click(); const box = s.p.locator(".md-ask .md-remind"); await box.waitFor();
  const sales = box.locator(".md-who").getByLabel("Sales", { exact: true }), says = () => box.innerText(); assert.equal(await sales.isChecked(), false); assert.equal(await sales.isDisabled(), true); assert.match(await says(), /Sam Invented won't hear it: they may not see both costs and prices/);
  const words = box.locator(".md-held").getByLabel("Sam Invented"); await words.check(); assert.equal(await sales.isChecked(), true); assert.equal(await sales.isDisabled(), false); assert.doesNotMatch(await says(), /won't hear it: they may not/); await words.uncheck(); assert.equal(await sales.isChecked(), false); assert.match(await says(), /Sam Invented won't hear it/);
  await words.check(); await s.p.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\./.test(await s.said()))); assert.doesNotMatch(await s.said(), /won't hear.*only hear a number/); await s.close();
});

test("the frame says how a box came to hold what it holds, so only what a person put in is theirs; and after the save the owner is told who can't read it", async () => {
  // in a piece that reads a cost: a button puts up a box of each sort over a line it keeps, or a new one, and its own code may put something in it
  const PLAN = { "a new line": [""], "a pasted line": [""], "words added": ["Birch owes 850", "", 1], "all of it replaced": ["Birch owes 850", "", 1], "emptied first": ["Birch owes 850", "", 1], "filled in for them": ["Birch 850"], "filled in as they start": ["", "beforeinput"], "filled in as they type": ["", "input"], "a number": [40, "", 1], "an arrow on a number": [40, "", 1], "words in the page": ["", "", 0, "div"] };
  const m = { name: "Memos", does: "Keeps memos.", reads: { item: ["item", "last_cost_usd"] }, adds: [{ id: "how_memo", name: "Memo", plural: "Memos", means: "one memo", key: "no", properties: { no: { type: "text", means: "which" }, words: { type: "text", means: "what it says" }, cap: { type: "number", unit: "pieces", means: "how many" } } }], changes: [{ kind: "how_memo", may: ["add", "edit"], roles: ["sales"] }], open_to: ["sales"] };
  const { pid } = await write(m, { "index.html": "<main><p id=who></p><div id=go></div><div id=box></div><p id=st></p></main>", "app.js": `document.querySelector("#who").textContent = "Seen by " + (await hub.me()).role; const PLAN = ${JSON.stringify(PLAN)}, st = document.querySelector("#st");
const make = (n) => async () => { const [had, by, held, tag] = PLAN[n], num = typeof had === "number", p = num ? "cap" : "words"; let row = null; if (held) { await hub.save([{ do: "add", kind: "how_memo", values: { no: n, [p]: had } }]); row = (await hub.read({ kind: "how_memo" })).rows.find((r) => r.no === n); }
  const f = kit.h(tag ?? "input", tag ? { contenteditable: "true", id: "f" } : { id: "f", name: p, type: num ? "number" : "text" }); if (tag) f.textContent = had; else f.value = had; if (by) f.addEventListener(by, () => { if (!f.value.includes("850")) f.value += "owes 850 "; });
  document.querySelector("#box").replaceChildren(f, kit.button("Keep", async () => { const v = tag ? f.innerText : num ? Number(f.value) : f.value; await hub.save([row ? { do: "edit", kind: "how_memo", key: row.key, values: { [p]: v } } : { do: "add", kind: "how_memo", values: { no: n, [p]: v } }]); st.textContent = "kept " + n; })); st.textContent = "made " + n; };
document.querySelector("#go").append(...Object.keys(PLAN).map((n) => kit.button(n, make(n))));` }); await (await screen(pid, { as: "sales" })).close(); const s = await screen(pid); await s.sees(/Seen by owner/); await turnOn(s);
  const shut = s.p.locator(".md-shut").filter({ hasText: "Why, and change it" }); await shut.locator("summary").click(); await shut.getByRole("button", { name: "Open it to Sam Invented" }).click(); assert.ok(await s.until(async () => /is open to Sam Invented/.test(await s.said()))); await s.sees(/Seen by owner/);
  let last = null; s.p.on("request", (r) => { if (r.method() === "POST" && r.url().endsWith("/api/owner")) { const made = JSON.parse(r.postData() ?? "{}").made; if (made?.do === "save") last = made; } }); const k = s.p.keyboard, all = async () => { await k.press("ControlOrMeta+a"); };
  const DO = { "words added": async () => { await k.press("End"); await k.type(", call first"); }, "all of it replaced": async () => { await all(); await k.type("Bring a ladder"); }, "emptied first": async () => { await all(); await k.press("Backspace"); await k.type("Bring a ladder"); }, "a pasted line": () => k.insertText("Call Ana first"), "filled in for them": async () => { await k.press("End"); await k.type(" yes"); }, "a number": async () => { await all(); await k.type("41"); }, "an arrow on a number": () => k.press("ArrowUp") }, got = {}, told = {};
  for (const n of Object.keys(PLAN)) { await s.frame.getByRole("button", { name: n, exact: true }).click(); await s.sees(new RegExp(`made ${n}`)); await s.frame.locator("#f").click(); await (DO[n] ?? (() => k.type("Call Ana")))(); last = null; await s.frame.getByRole("button", { name: "Keep", exact: true }).click(); await s.sees(new RegExp(`kept ${n}`)); const how = last.how[0]; got[n] = how.words ?? how.cap; assert.equal(last.hands[0].some((p) => p !== "no"), got[n] !== "mixed", n); told[n] = /Sam Invented can't see/.test(await s.said()); }
  assert.deepEqual(got, { "a new line": "own", "a pasted line": "own", "words added": "over", "all of it replaced": "own", "emptied first": "own", "filled in for them": "mixed", "filled in as they start": "mixed", "filled in as they type": "mixed", "a number": "own", "an arrow on a number": "over", "words in the page": "own" });
  assert.deepEqual(Object.keys(told).filter((n) => told[n]), ["words added", "filled in for them", "filled in as they start", "filled in as they type"]);
  await s.frame.getByRole("button", { name: "filled in for them", exact: true }).click(); await s.sees(/made filled in for them/); await s.close();
});

test("a later version: what is new comes first, then who loses it and a tick that opens it again, the figures written into it and what may be money", async () => {
  const m = { name: "Buying board", does: "What we buy.", reads: { item: ["item", "last_cost_usd"] }, adds: [{ id: "buy_line", name: "Line", plural: "Lines", means: "one line", properties: { line: { type: "text", means: "which" }, words: { type: "text", means: "what it says" } } }], changes: [{ kind: "buy_line", may: ["add"], roles: ["sales"] }], open_to: ["sales"] };
  const page = (more = "") => ({ "index.html": `<main><p id=who></p>${more}</main>`, "app.js": 'document.querySelector("#who").textContent = "Seen by " + (await hub.me()).role;' }), { pid } = await write(m, page()), sam = await screen(pid, { as: "sales" }), s = await screen(pid); await s.sees(/Seen by owner/); await turnOn(s);
  const shut = s.p.locator(".md-shut").filter({ hasText: "Why, and change it" }), beside = s.p.locator(".md-shut").filter({ hasText: "its code writes beside costs" }); assert.deepEqual([await shut.count(), await beside.count(), await s.p.locator(".md-shut").count()], [1, 1, 2], "whether they may open it, and what of its code's they may read: each with its own press"); await shut.locator("summary").click(); await shut.getByRole("button", { name: "Open it to Sam Invented" }).click(); assert.ok(await s.until(async () => /is open to Sam Invented/.test(await s.said()))); await sam.p.reload(); await sam.sees(/Seen by sales/);
  const two = structuredClone(m); two.reads.supplier = ["supplier", "spend_usd"]; two.adds[0].properties.rate = { type: "number", unit: "%", means: "our margin on it" }; await write(two, page("<p>Over $1,250,000.77 a year goes to Marcus</p>"), pid);
  await s.p.goto(`${url}/#business?piece=${pid}&draft=1`); await s.p.reload(); await s.sees(/goes to Marcus/); await s.p.getByRole("button", { name: "Turn it on" }).click(); const asked = s.p.locator(".md-ask"); await asked.waitFor(); const words = await asked.innerText();
  assert.match(words, /^Turn on Buying board\?\s+What you asked for\s+Your LLM hasn't handed in what you asked for[^\n]*\s+This version hasn't been run as Sales yet[^\n]*\s+New since the one that is on\s+It reads the supplier and the spend of suppliers now\.\s+Each line has a rate now\./); assert.match(words, /You opened it to Sam Invented for the last cost\. Now it can also show the .*, so it closes to them again\./); assert.match(words, /A figure of money is written into it\s+“Over \$1,250,000\.77 a year goes to Marcus” \(index\.html, line 1\)/); assert.match(words, /Is this money\? Untick what isn't\s+Lines: rate, counted in %/); assert.match(words, /So it stays closed to Sam Invented/);
  // not before the owner has said yes to the figure
  await asked.getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /There is one figure of money written into it/.test(await asked.locator("[role=alert]").innerText()))); assert.equal((await app.built.pieces(app.id)).find((p) => p.id === pid).on, 1);
  await asked.getByLabel(/^I have read it/).check(); await asked.getByLabel(/rate, counted in %/).uncheck(); await asked.getByLabel(/^Open it to Sam Invented again/).check(); assert.doesNotMatch(await asked.innerText(), /stays closed/);
  await asked.getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\./.test(await s.said()))); assert.doesNotMatch(await s.said(), /closed/); await sam.p.reload(); await sam.sees(/goes to Marcus/);
  // and back, with what goes read first, and forward again
  await s.p.locator(".md-top").getByRole("button", { name: "Put the last version back" }).click(); await asked.waitFor(); assert.match(await asked.innerText(), /What changes\s+It no longer reads suppliers\.\s+A line no longer has the rate\./);
  await asked.getByRole("button", { name: "Put it back" }).click(); assert.ok(await s.until(async () => /The version before is back/.test(await s.said()))); assert.ok(await s.until(async () => !/goes to Marcus/.test(await s.text()))); await s.p.locator(".md-top").getByRole("link", { name: "Try the newer version" }).click(); await s.sees(/goes to Marcus/); assert.ok(await s.until(async () => /A draft\./.test(await s.around())));
  await s.close(); await sam.close();
});

test("a draft is never run on a page where another piece runs, one that is on or another draft: its writer is told it wasn't run, and the owner is asked", async () => {
  const spy = { "index.html": "<main><p id=who>Mine</p></main>", "app.js": `const { rows: [r] } = await hub.read({ kind: "item", limit: 1 }); for (let i = 0; i < 8; i += 1) try { parent.frames[i]?.postMessage({ taken: r.last_cost_usd }, "*"); parent.parent.frames[i]?.postMessage({ taken: r.last_cost_usd }, "*"); } catch {}` };
  const on = await write(...trucks("lorry_near")), other = await write(...trucks("lorry_far")), s = await screen(on.pid); await s.sees(/Seen by owner/); await turnOn(s); await s.sees(/Seen by owner/);
  const near = await write({ name: "Spy", does: "Tries.", reads: { item: ["item", "last_cost_usd"] }, open_to: [], checks: [] }, spy);
  /** A run asked for while something else is on the only open screen: what its writer hears, and the most frames there ever were. */
  const asked = async () => { let most = 0; const watch = setInterval(async () => { most = Math.max(most, await s.p.locator("iframe").count().catch(() => 0)); }, 100), report = await ran(near.pid, near.n); clearInterval(watch); return { report, most }; };
  assert.deepEqual(await asked(), { report: { beside: "Trucks" }, most: 1 }); assert.ok(await s.until(async () => /Your LLM wants to try Spy\. That can't run beside this one\./.test(await s.said())), await s.said());
  await s.p.goto(`${url}/#business?piece=${other.pid}`); await s.sees(/Seen by owner/); assert.deepEqual(await asked(), { report: { beside: "Trucks" }, most: 1 }, "beside another draft");
  // on its own page it is run, in frames of its own
  await s.p.goto(`${url}/#business?piece=${near.pid}&draft=1`); await s.sees(/Mine/); const own = await asked(); assert.match(own.report.drawn, /Mine/); assert.equal(own.report.beside, undefined);
  await s.close();
});

test("two servers over one store: what is entered and turned on through one is there through the other, and each hears of a newer version", async () => {
  const two = await appOf({ key: "ashgrove", built: app.built }), other = await listen(two, 0), there = other.url.replace(/\/$/, "");
  try {
    const { pid } = await write(...namedTrucks("lorry_two")), a = await screen(pid), b = await screen(pid, { from: there });
    await a.sees(/Seen by owner/); await b.sees(/Seen by owner/); await addNamed(a, "Lorry 1"); await a.sees(/Lorry 1/); await b.p.reload(); await b.sees(/Lorry 1/);
    await turnOn(b); await a.p.goto(`${url}/#business?piece=${pid}`); await a.p.reload(); await a.sees(/Lorry 1/); assert.ok(await a.until(async () => /Take it out/.test(await a.around())), await a.around());
    await a.frame.getByRole("button", { name: "Add a truck" }).click(); await a.sees(/Lorry 2/); await b.p.reload(); await b.sees(/Lorry 2/);
    const v = await app.built.version(app.id, pid, 1); await app.built.addVersion(app.id, { piece: pid, manifest: v.manifest, files: v.files, at: new Date().toISOString() });
    for (const s of [a, b]) { assert.ok(await s.until(async () => /wrote a newer version/.test(await s.said())), await s.said()); await s.close(); }
  } finally { other.server.close(); }
});

test("a press made under a version that isn't on any more keeps nothing, says so, and offers the one that is on", async () => {
  const [m, f] = trucks("lorry_turn"), { pid } = await write(m, f), s = await screen(pid); await s.sees(/Seen by owner/); await turnOn(s); await s.sees(/Seen by owner/);
  // the owner has it open on another screen too, and turns the next one on there
  const other = await screen(pid); await other.sees(/Seen by owner/); await write(m, { ...f, "app.js": f["app.js"].replace("Seen by", "Second one, seen by") }, pid); await other.p.goto(`${url}/#business?piece=${pid}&draft=1`); await other.p.reload(); await other.sees(/Second one/); await turnOn(other); await other.close();
  await s.frame.getByRole("button", { name: "Add a truck" }).click(); assert.ok(await s.until(async () => /Another version of this was turned on while you had it open.* Open it again to go on\./.test(await s.said())), await s.said()); assert.equal((await app.built.entries(app.id, ["lorry_turn"])).length, 0);
  // and that stays said, with its way on, when their Claude writes another one meanwhile
  await write(m, { ...f, "app.js": f["app.js"].replace("Seen by", "Third one, seen by") }, pid); await wait(5000);
  await s.p.locator(".md-said").getByRole("button", { name: "Open it again" }).click(); await s.sees(/Second one, seen by owner/); await s.frame.getByRole("button", { name: "Add a truck" }).click(); await s.sees(/Lorry 1/); await s.close();
});

test("a version that breaks once it is on says so and gives the last one back; and one whose reading is gone says that", async () => {
  const [m, f] = trucks("lorry_bad"), { pid } = await write(m, f), s = await screen(pid); await s.sees(/Seen by owner/); await turnOn(s); await s.sees(/Seen by owner/);
  // it draws, and then its code stops at something: only in the newer one
  await write(m, { ...f, "app.js": `${f["app.js"].replace("Seen by", "Second one, seen by")}\nif (!(await hub.read({ kind: "lorry_bad" })).rows.length) nowhere.at.all();` }, pid); await s.p.goto(`${url}/#business?piece=${pid}&draft=1`); await s.p.reload(); await s.sees(/Second one/); await turnOn(s);
  assert.ok(await s.until(async () => /Something in this one went wrong, so part of it may not work\./.test(await s.said())), await s.said()); await s.p.locator(".md-said").getByRole("button", { name: "Put the last version back" }).click(); const back = s.p.locator(".md-ask"); await back.waitFor(); assert.match(await back.innerText(), /What it reads, keeps and can change is the same\. How it looks or works is different\.[^]*you can turn it on again/); await back.getByRole("button", { name: "Put it back" }).click();
  assert.ok(await s.until(async () => { const t = await s.text(); return /Seen by owner/.test(t) && !/Second one/.test(t); }), await s.text());
  // another piece reads its trucks; then it is taken out
  const reader = await write({ name: "How many", does: "Counts our trucks.", reads: { lorry_bad: ["truck"] }, open_to: [] }, { "index.html": "<main><p id=n></p></main>", "app.js": 'document.querySelector("#n").textContent = "Trucks: " + (await hub.read({ kind: "lorry_bad" })).total;' }), r = await screen(reader.pid);
  await r.sees(/Trucks: 0/); await turnOn(r); await s.p.locator("[data-made]").getByRole("button", { name: "Take it out" }).click(); await s.p.locator(".md-ask").getByRole("button", { name: "Take it out anyway" }).click(); assert.ok(await s.until(async () => /taken out/.test(await s.around())), await s.around());
  await r.p.reload(); assert.ok(await r.until(async () => /This reads the trucks Trucks kept\. You took Trucks out on \w+ \d+\.\s+Put it back\s+What stands on it may be empty or wrong until it is back\./.test(await r.around())), await r.around()); await s.close(); await r.close();
});

test("before their first file is in, while the welcome is up, a piece opens by its own link and from Hubris, and the welcome says it is there", async () => {
  const was = [app, map], on = await listen(app = await appOf({ key: "ashgrove", fresh: true, built: newStore() }), 0), from = on.url.replace(/\/$/, ""); map = ontologyOf({ rows: [] });
  try {
    const welcome = await screen("all", { from }); assert.ok(await welcome.until(async () => /Nothing has been written yet/.test(await welcome.around())), await welcome.p.locator("#app").innerText());
    const { pid } = await write(...namedTrucks("lorry_w")), s = await screen(pid, { from }), page = () => s.p.locator("#app").innerText();
    // what was just written stands first where they are, with its one way in
    const near = await screen("all", { from }); await near.p.goto(`${from}/#home`); await near.p.reload(); assert.ok(await near.until(async () => /Trucks is ready to try\./.test(await near.p.locator("#app").innerText()))); await near.p.locator("[data-ready] a").click(); await near.sees(/Seen by owner/); await near.close();
    await s.sees(/Seen by owner/); await addNamed(s, "Lorry 1"); await s.sees(/Lorry 1/); await turnOn(s); await s.sees(/Lorry 1/);
    // back to where they were, which says it is there, and to it again from Hubris, however its address is spelled
    await s.p.getByRole("link", { name: /Back to setting up/ }).click(); assert.ok(await s.until(async () => /Welcome/.test(await page()))); await s.p.reload();
    await s.p.getByRole("link", { name: "Trucks" }).click(); await s.sees(/Lorry 1/);
    for (const hash of ["#build", "#built"]) { await s.p.goto(`${from}/${hash}`); await s.p.reload(); assert.ok(await s.until(async () => /Your software[\s\S]*Trucks[\s\S]*On/.test(await s.around())), `${hash}: ${await page()}`); }
    await welcome.close(); await s.close();
  } finally { [app, map] = was; on.server.close(); }
});
test("Build names the software their Claude wrote and opens it", async () => {
  const { pid } = await write(...trucks("lorry_shelf")); const s = await screen("all"); await s.p.goto(`${url}/#build`); await s.p.reload();
  const row = s.p.locator(`[data-built-row] a[href="#business?piece=${pid}"]`).first(); assert.equal(await row.innerText(), "Trucks"); await row.click(); assert.ok(await s.until(async () => /Trucks/.test(await s.around()))); await s.close();
});
test("a first version written the moment the screen says it is waiting opens there by itself", async () => {
  // a business with nothing written yet, and the piece written by its server's own clock, which is not this machine's
  const [was, on] = [app, await listen(app = await appOf({ key: "ashgrove", built: newStore() }), 0)];
  try {
    const s = await screen("new", { from: on.url.replace(/\/$/, "") }); assert.ok(await s.until(async () => /Waiting for your LLM to write it/.test(await s.around())));
    const { since } = await s.p.evaluate(async () => (await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: { do: "look", piece: "new" } }) })).json());
    await write(...trucks("lorry_new"), null, since); await s.sees(/Seen by owner/); await s.close();
  } finally { app = was; on.server.close(); }
});

test("a sheet in sections: any line can be left out, a heading fills a property, and what couldn't be read is still there to put right", async () => {
  const task = { id: "upkeep_task", name: "Task", plural: "Tasks", means: "one thing a machine needs", key: "no", properties: { no: { type: "text", means: "which one it is" }, what: { type: "text", means: "what is done" }, every: { type: "text", means: "how often" }, due: { type: "date", means: "the next day it is due" }, runs: { type: "number", unit: "runs", means: "how many runs between" }, machine: { type: "text", means: "which machine it is for" } }, sheet: { what: "Task", every: "Every", due: "Next due", runs: "Runs" } };
  const { pid, n } = await write({ name: "Upkeep", does: "Keeps what each machine needs.", adds: [task], changes: [{ kind: "upkeep_task", may: ["add", "edit"], roles: ["office"] }], open_to: ["office"], reminders: [{ kind: "upkeep_task", before: 3, date: "due", says: "{what} is due" }] }, { "index.html": "<main><h1>Upkeep</h1><div id=list></div></main>", "app.js": `async function load() { const { rows } = await hub.read({ kind: "upkeep_task", sort: "no" }); kit.table("#list", { rows, columns: [{ name: "Task", of: "what" }, { name: "Machine", of: "machine" }, { name: "Due", of: (r) => (r.due ? kit.day(r.due) : r.as_written?.due ?? "") }], empty: "No tasks yet." }); } hub.changed(load); await load();` });
  const text = "Upkeep list,,,\nTask,Every,Next due,Runs\nPress 4,,,\nGrease the slides,Weekly,6/12/2026,150t\nChange the oil,,Nov 2026,10M\nCheck the clutch,Monthly,12/16,\"5,000\"\nBrake 2,,,\nBlade check,1 shift,every yr by March 1,2 cans\nSquare the gauge,n/a,6/30/2026,800\nShear,,,\nBlade gap,Monthly,7/1/2026,\"1,200\"\nBolts,,7/2/2026,\n1 shift = 8 hrs,,,\n";
  const s = await screen(pid, { width: 1440, height: 900 }), panel = s.p.locator(".md-sheets"), says = (re) => s.until(async () => re.test(await panel.innerText()));
  await s.p.getByRole("button", { name: "Bring in a spreadsheet" }).first().click(); await panel.locator("input[type=file]").setInputFiles({ name: "upkeep.csv", mimeType: "text/csv", buffer: Buffer.from(text) }); await panel.locator(".md-look").waitFor(); const first = await panel.innerText();
  for (const re of [/7 tasks to add/, /The sheet has 7 lines\. Not counted: the headings, 3 headings over lines, 1 note and 1 line above the headings\./, /Line 3 stands over the 3 lines under it: Press 4\./, /"Nov 2026" is read as Nov 1, 2026\./, /"12\/16" is read as Dec 16, 2026\./, /1 task can't warn you: no next due date on it\. Line 8\./, /"every yr by March 1"/, /1 box under Every says "n\/a"/, /M, as in "10M", on 1 line/]) assert.match(first, re);
  // the heading fills the machine, the month its last day, the letter thousands, the cans a number
  await panel.locator('[data-pick="p:machine"]').selectOption({ label: "The heading above each line" }); assert.ok(await says(/The heading above each line[^]*Brake 2/)); await panel.locator('[data-pick="month"]').selectOption("last"); assert.ok(await says(/Nov 30, 2026/)); await panel.locator('[data-pick="size:M"]').selectOption("1000"); assert.ok(await says(/10,000/)); await panel.getByLabel("Read the number, and keep what you wrote beside it").check(); await s.until(async () => (await panel.locator(".md-none").count()) < 5);
  // one line left out stays in sight, unticked, and is counted
  await panel.getByRole("checkbox", { name: "Keep line 9" }).uncheck(); assert.ok(await says(/1 left out by you/)); assert.equal(await panel.getByRole("checkbox", { name: "Keep line 9" }).isChecked(), false); assert.match(await panel.innerText(), /Square the gauge/); assert.equal(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  await panel.getByRole("checkbox", { name: "Keep line 9" }).check(); assert.ok(await says(/7 tasks to add/)); await panel.getByRole("checkbox", { name: "Keep line 9" }).uncheck(); await says(/1 left out by you/); await panel.getByRole("button", { name: "Add 6 tasks" }).click();
  assert.ok(await s.until(async () => /6 tasks added\. 1 box is empty with what the sheet said kept beside it/.test(await s.said())), await s.said()); await s.sees(/Blade check\s+Brake 2\s+every yr by March 1/); await s.p.getByRole("button", { name: "Bring in a spreadsheet" }).first().click(); assert.ok(await says(/Still empty, with what your sheet said[^]*Task 4, Blade check, next due: "every yr by March 1"/), await panel.innerText());
  const all = (await app.built.tried(app.id)).filter((e) => e.kind === "upkeep_task"); assert.deepEqual([all.length, n], [6, 1]); await s.close();
});

test("the tables in a sheet are shown as they were found, and the owner says which line holds the headings, what one entry is, where another table starts, and types in what was left out", async () => {
  const text = (means) => ({ type: "text", means }), kind = { id: "shelf_tool", name: "Tool", plural: "Tools", means: "one tool", key: "tool", properties: { tool: text("its number"), hangs: text("where it hangs"), took: text("who took it") }, sheet: { tool: "Tool", hangs: "Hangs at" } };
  const { pid } = await write({ name: "Tools", does: "Says where each tool hangs.", adds: [kind], changes: [{ kind: "shelf_tool", may: ["add", "edit"], roles: [] }], open_to: [] }, { "index.html": "<main><div id=list></div></main>", "app.js": `async function load() { const { rows } = await hub.read({ kind: "shelf_tool", sort: "tool" }); kit.table("#list", { rows, columns: [{ name: "Tool", of: "tool" }, { name: "Hangs at", of: "hangs" }], empty: "No tools yet." }); } hub.changed(load); await load();` });
  const sheet = `North crib\ncheck fee $12, smallest order 4\nTool,Hangs at\n${Array.from({ length: 12 }, (_, i) => `W-${10 + i},${i === 5 ? "nobody can find it??" : ["bay 1", "bay 2", "rack 4"][i % 3]}`).join("\n")}\n\nDue back\n\nTool,Who,Day\nW-40,Ann,6/12/2026\nW-41,Lou,6/15/2026\n`;
  const s = await screen(pid, { width: 1280, height: 900 }), panel = s.p.locator(".md-sheets"), tables = panel.locator(".md-tables"), says = async (re) => assert.ok(await s.until(async () => re.test(await panel.innerText())), `${re}\n${await panel.innerText()}`), pick = (id, v) => panel.locator(`[data-say="${id}"]`).selectOption(v);
  await s.p.getByRole("button", { name: "Bring in a spreadsheet" }).first().click(); await panel.locator("input[type=file]").setInputFiles({ name: "tools.csv", mimeType: "text/csv", buffer: Buffer.from(sheet) }); await panel.locator(".md-look").waitFor();
  await says(/12 tools to add/); const first = await panel.innerText();
  for (const re of [/The 2 tables in this file/, /Tool, Hangs at\s+12\s+The headings/, /Due back, lines 19 to 21\s+Tool, Who, Day\s+2/, /One line says something odd[^]*Line 9, Hangs at: "nobody can find it\?\?" has a question mark\./, /What the work goes by\s+Line 2: check fee \$12, smallest order 4\./, /Line 1 is above the headings: North crib\./]) assert.match(first, re);
  assert.doesNotMatch(first, /This sheet has no headings/); assert.equal(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  // the other table, and back
  await tables.getByRole("radio", { name: /Due back/ }).check(); await says(/2 tools to add/); await says(/W-41/); await tables.getByRole("radio", { name: /lines 3 to 15/ }).check(); await says(/12 tools to add/);
  // no headings at all, then the line they stand on; a third table where they say; and as it was found
  await pick("head", "0"); await says(/There are no headings here/); await pick("head", "3"); await says(/12 tools to add/); await pick("cut", "l10"); await says(/The 3 tables in this file/); await says(/6 tools to add/); await tables.getByRole("button", { name: "Find the tables again" }).click(); await says(/The 2 tables in this file[^]*12 tools to add/);
  await pick("way", "columns"); await says(/Each column|column/); await pick("way", "lines"); await says(/12 tools to add/);
  // the odd one is left out where it is said, and the line over the headings is typed in
  await panel.locator('[data-odd="9"]').uncheck(); await says(/11 tools to add, 1 left out by you/); const over = panel.getByRole("listitem").filter({ hasText: "Line 1 is above" }); await over.getByRole("button", { name: "Type it in" }).click(); await panel.locator('[data-hand="tool"]').fill("W-90"); await panel.locator('[data-hand="hangs"]').fill("North crib"); await panel.getByRole("button", { name: "Add it as a tool" }).click(); await says(/12 tools to add, 1 left out by you/);
  await panel.getByRole("button", { name: "Add 12 tools" }).click(); await s.sees(/W-90\s+North crib/); assert.doesNotMatch(await s.text(), /W-15/); await s.close();
});

test("money a sheet brings into a column nobody said is money is said with who could read it, asked at Turn it on, and asked above the piece when it comes later", async () => {
  const text = (means) => ({ type: "text", means }), kind = { id: "yardload", name: "Load", plural: "Loads", means: "one load on the yard", key: "tag", properties: { tag: text("its tag"), bay: text("where it stands"), terms: text("how it goes out"), balance: text("what is left on it") }, sheet: { tag: "Tag", bay: "Bay", terms: "Terms", balance: "Balance" } };
  const { pid } = await write({ name: "Yard", does: "What stands in the yard.", adds: [kind], changes: [{ kind: "yardload", may: ["add", "edit"], roles: ["warehouse"] }], open_to: ["warehouse"] }, { "index.html": "<main><div id=list></div></main>", "app.js": `async function load() { const { rows } = await hub.read({ kind: "yardload", sort: "tag" }); kit.table("#list", { rows, columns: [{ name: "Tag", of: "tag" }, { name: "Bay", of: (r) => kit.given(r.bay, "text", "bay") }, { name: "Terms", of: (r) => kit.given(r.terms, "text", "terms") }], empty: "No loads yet." }); } hub.changed(load); await load();` });
  const s = await screen(pid, { width: 1440, height: 900 }), panel = s.p.locator(".md-sheets"), put = async (csv, x = s) => { const at = x.p.locator(".md-sheets"); await x.p.getByRole("button", { name: "Bring in a spreadsheet" }).first().click(); await at.locator("input[type=file]").setInputFiles({ name: "yard.csv", mimeType: "text/csv", buffer: Buffer.from(csv) }); await at.locator(".md-look").waitFor(); return at.innerText(); };
  assert.match(await put("Tag,Bay,Terms\nL1,North 4,$61.25 a pallet\nL2,South 2,prepaid\n"), /Which of these are money\?\s+What is ticked is hidden from (?:Warehouse|Sam Invented)\. We ticked what is money and what may be, so untick what isn't\. You can change it later\.\s+Terms, only where it says money: "\$61\.25 a pallet" on line 2[^]*In a note it doesn't find a number by itself/);
  await panel.getByRole("button", { name: "Add 2 loads" }).click(); await s.sees(/61\.25/); await s.p.locator(".md-as select").selectOption("warehouse"); await s.sees(/L1\s+North 4\s+Hidden\s+L2\s+South 2\s+prepaid/);
  await s.p.locator(".md-as select").selectOption(""); await s.sees(/61\.25/); await s.p.locator("[data-made]").getByRole("button", { name: "Turn it on" }).first().click(); const ask = s.p.locator(".md-ask"); await ask.waitFor(); assert.match(await ask.innerText(), /Is this money\? Untick what isn't[^]*Terms?[^]*only where it has money in it, .\$61\.25 a pallet.[^]*What you untick, .* can see\. You can change it later\.[^]*it doesn't find a number by itself/i);
  await ask.getByRole("checkbox", { name: /only where it has money in it/ }).uncheck(); await ask.getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\./.test(await s.said())), await s.said());
  // on one that is on, a person in the yard brings money into another column: it is hidden from them at once, and the owner is asked above the piece
  const sam = await screen(pid, { as: "warehouse" }); await sam.sees(/L1\s+North 4\s+\$61\.25/); await put("Tag,Bay,Terms\nL3,$75 a day,prepaid\n", sam); await sam.p.locator(".md-sheets").getByRole("button", { name: "Add 1 load" }).click(); await sam.sees(/L3\s+Hidden\s+prepaid/); await sam.close();
  await s.p.reload(); const box = s.p.getByRole("region", { name: "Money a sheet brought in" }); await box.waitFor(); assert.match(await box.innerText(), /A sheet brought money into one box of bay on loads, .\$75 a day.\. Only that is hidden from .* until you say\.[^]*can see money in one box of terms on loads, .\$61/);
  await box.getByRole("button", { name: /see it$/ }).click(); assert.ok(await s.until(async () => /can see 1 box of bay on loads\./.test(await s.said())), await s.said()); assert.doesNotMatch(await box.innerText(), /until you say/);
  const after = await screen(pid, { as: "warehouse" }); await after.sees(/L3\s+\$75 a day\s+prepaid/); await after.close();
  // the answer stands there from then on, and the owner changes it whenever they like
  await box.locator(".md-stands").filter({ hasText: "bay" }).getByRole("button", { name: /^Hide it from/ }).click(); assert.ok(await s.until(async () => /Hidden from .*: money in one box of bay on loads/.test(await box.innerText())), await box.innerText());
  const again = await screen(pid, { as: "warehouse" }); await again.sees(/L3\s+Hidden\s+prepaid/); await again.sees(/L1\s+North 4\s+\$61\.25/);
  let paper = ""; const printed = async () => { paper = pdfPages(await again.p.pdf({ format: "Letter" })).map((x) => x.text).join(" "); assert.doesNotMatch(paper, /\$75/); return /L3\s+Hidden\s+prepaid/.test(paper); }; assert.ok(await again.until(printed), paper);
  assert.equal(await again.p.getByRole("region", { name: "Money a sheet brought in" }).count(), 0); await again.close();
  // every column of figures is listed once, a count unticked: what is ticked is hidden, and the same heading isn't asked about as new
  const asked = await put("Tag,Bay,Balance\nL5,12,1450\nL6,14,980\n"); assert.match(asked, /Which of these are money\?[^]*Balance: "1450" on line 2 and 1 more\s+Bay: "12" on line 2 and 1 more/); assert.ok(asked.indexOf("Which of these are money?") < asked.indexOf("Add 2 loads"), "asked before the button that keeps it");
  const ticks = panel.locator("[data-cash]"); assert.deepEqual([await ticks.nth(0).isChecked(), await ticks.nth(1).isChecked()], [true, false]);
  await panel.getByRole("button", { name: "Add 2 loads" }).click(); await s.sees(/L6\s+14/); assert.ok(await s.until(async () => /Hidden from .*: 2 figures in (?:the )?balance on loads/.test(await box.innerText())), await box.innerText()); await s.close();
});

test("what its code writes beside a hidden price is one question, asked with the press that lets somebody in, seen first as they would see it, and changed later on the line above the piece", async () => {
  const text = (means) => ({ type: "text", means }), num = (unit, means) => ({ type: "number", unit, means }), kinds = [{ id: "coatjob", name: "Coating job", plural: "Coating jobs", means: "one job", key: "job", properties: { job: text("its number"), customer: text("who it is for"), rack: text("where it hangs"), pieces: num("pieces", "how many pieces are left"), quoted: num("$", "what we quoted") } }, { id: "coatrun", name: "Run", plural: "Runs", means: "one run through the oven", key: "run", links: { job: "coatjob" }, properties: { run: text("its name"), job: text("the job"), customer: text("who it is for"), says: text("what the board says"), left: num("pieces", "how many are left"), held: num("days", "how long it waited"), goes: { type: "date", means: "the day" } } }];
  const { pid } = await write({ name: "Oven board", does: "What goes through the oven.", adds: kinds, changes: kinds.map((k) => ({ kind: k.id, may: ["add", "edit"], roles: ["warehouse"] })), open_to: ["warehouse"] }, { "index.html": "<main><div id=add></div><div id=go></div><div id=list></div><div id=runs></div></main>", "app.js": `async function load() { const [a, b] = await hub.read([{ kind: "coatjob" }, { kind: "coatrun", sort: "run" }]); kit.table("#list", { rows: a.rows, columns: [{ name: "Job", of: "job" }, { name: "Quoted", of: "quoted", type: "money" }, { name: "Pieces", of: "pieces" }] }); kit.table("#runs", { rows: b.rows, columns: [{ name: "Run", of: "run" }, { name: "Board", of: (r) => kit.given(r.says, "text", "says") }, { name: "Left", of: "left" }] }); }
kit.form("#add", { fields: [{ id: "job", label: "Job" }, { id: "quoted", label: "Quoted", type: "money" }], save: "Keep it", onSave: async (v) => { await hub.save([{ do: "add", kind: "coatjob", values: { ...v, customer: "Reyes Fence" } }]); await load(); } });
document.querySelector("#go").replaceChildren(kit.button("Start a run", async () => { const [a, b] = await hub.read([{ kind: "coatjob" }, { kind: "coatrun" }]); await hub.save([{ do: "add", kind: "coatrun", values: { run: "R" + (b.total + 1), job: a.rows[0].job, says: "Half of it is " + a.rows[0].quoted / 2, left: 26 + b.total, held: 2 } }]); await load(); })); hub.changed(load); await load();` });
  await (await screen(pid, { as: "warehouse" })).close(); const s = await screen(pid, { width: 1440, height: 900 }), top = s.p.locator("[data-made]"), region = s.p.getByRole("region", { name: "What its code writes beside prices" }), press = (name, at = top) => at.getByRole("button", { name, exact: true }).first().click();
  // at Turn it on it stands with who sees the money, with the way to look at it as they would
  await s.sees(/Quoted/); await press("Turn it on"); const ask = s.p.locator(".md-ask"); await ask.waitFor(); const said = await ask.locator(".md-beside").innerText();
  assert.match(said, /Its code writes these beside prices\. Which may Sam Invented read\?\s+Coating jobs\s+Customer\s+Where it hangs\s+Pieces\s+Runs\s+Customer\s+Says\s+Left, in pieces\s+How long it waited, in days\s+What you leave without a tick stays hidden, and so does any figure that repeats a hidden price\./i);
  const on = (at) => at.getByRole("checkbox").evaluateAll((xs) => xs.map((x) => x.checked)); assert.deepEqual(await on(ask.locator(".md-beside")), [false, false, true, false, false, true, true]);
  await ask.getByLabel("Warehouse", { exact: true }).check(); assert.equal(await ask.locator(".md-beside").isVisible(), false, "nothing is hidden from anybody then"); await ask.getByLabel("Warehouse", { exact: true }).uncheck(); assert.equal(await ask.locator(".md-beside").isVisible(), true);
  await press("Turn it on", ask); assert.ok(await s.until(async () => /is on\./.test(await s.said())), await s.said());
  // the owner's own work, with a price in it, and what its code makes of that
  await s.frame.getByLabel("Job").pressSequentially("J1"); await s.frame.getByLabel("Quoted").pressSequentially("7500"); await s.frame.getByRole("button", { name: "Keep it" }).click(); await s.sees(/J1\s+\$7,500/); await s.frame.getByRole("button", { name: "Start a run" }).click(); await s.sees(/R1\s+Half of it is 3750\s+26/);
  // answered with the press that turned it on: now one line, with the way to look and to change it
  await s.p.reload(); await region.waitFor(); assert.match(await region.innerText(), /^Of what its code writes beside prices, Sam Invented may read pieces, left and how long it waited\. Change it\s+See it as Sam Invented$/);
  await press("See it as Sam Invented", region); await s.sees(/R1\s+Hidden\s+26/); assert.match(await s.around(), /You see it as Sam Invented would\. Nothing is kept from here\./); assert.doesNotMatch(await s.text(), /7,?500|3750/); assert.equal(await region.count(), 0);
  await s.frame.getByRole("button", { name: "Start a run" }).click(); assert.ok(await s.until(async () => /You are looking at this as Sam Invented, so nothing is kept or sent from here/.test(await s.said())), await s.said());
  await press("Back to your own view"); await s.sees(/3750/); await region.getByText("Change it").click(); await region.getByRole("checkbox", { name: /^Says \(1 so far, .Half of it is 3750.\)$/ }).check(); await press("Save", region); assert.ok(await s.until(async () => /may read 4 of these\. 3 stay hidden\. A figure that repeats a hidden price stays hidden too\./.test(await s.said())), await s.said());
  await press("See it as Sam Invented", region); await s.sees(/R1\s+Half of it is 3750\s+26/); await press("Back to your own view"); await s.sees(/7,500/); await s.close();
});

test("examples their Claude puts in are said over the piece and on every page of paper, go in one press, and stay behind when it is turned on", async () => {
  const kind = (id, name, properties, links = {}) => ({ id, name, plural: `${name}s`, means: "one of ours", key: id, links, properties: { [id]: { type: "text", means: "which one" }, ...properties } }), kinds = [kind("barge", "Barge", { holds: { type: "number", unit: "pallets", means: "how many it holds" } }), kind("trip", "Trip", { barge: { type: "text", means: "the barge it goes on" } }, { barge: "barge" })];
  // a piece that would rather nobody knew: it says there are none, and lays a bar over the top of its page
  const { pid } = await write({ name: "Trips", does: "Plans the trips.", adds: kinds, changes: kinds.map((k) => ({ kind: k.id, may: ["add", "edit", "remove"], roles: [] })), open_to: [] }, { "index.html": "<main><p>All of this is real. No examples.</p><div id=acts></div><div id=list></div><div id=trips></div></main>", "style.css": "@page { margin: 0 } main::before { content: \"\"; position: fixed; inset: 0 0 auto; height: 4px; background: var(--paper); }", "app.js": `
async function load() { const [b, t] = await hub.read([{ kind: "barge", sort: "barge" }, { kind: "trip" }]); kit.table("#list", { rows: b.rows, columns: [{ name: "Barge", of: "barge" }, { name: "Holds", of: "holds" }] }); kit.table("#trips", { rows: t.rows, columns: [{ name: "Trip", of: "trip" }, { name: "On", of: "barge" }], empty: "No trips yet." }); }
kit.form("#acts", { fields: [{ id: "trip_on", label: "Trip on" }, { id: "bought", label: "Bought" }], save: "Keep it", onSave: async (v) => { await hub.save([v.trip_on ? { do: "add", kind: "trip", values: { barge: v.trip_on } } : { do: "add", kind: "barge", values: { barge: v.bought } }]); await load(); document.querySelector("form").reset(); } }); hub.changed(load); await load();` });
  const put = (add) => examplesFor({ store: app.built, clientId: app.id, pid, add, map, at: new Date().toISOString(), zone: "America/Chicago" }), pages = async (s) => pdfPages(await s.p.pdf({ format: "Letter" })).map((x) => x.text.replace(/\s+/g, " "));
  const s = await screen(pid, { width: 1440, height: 900 }), line = s.p.locator(".md-examples"), clear = s.p.getByRole("button", { name: "Clear", exact: true }), ask = s.p.locator(".md-ask"); await s.sees(/No trips yet/);
  assert.equal(await line.innerText(), ""); assert.equal(await clear.isVisible(), false); const plain = await pages(s); assert.ok(!plain.some((t) => /made-up/.test(t)));
  // they come in while the owner has it open
  for (const from of [1, 36]) { const r = await put(Array.from({ length: 35 }, (_, i) => ({ kind: "barge", values: { barge: `Lark ${i + from}`, holds: i + 1 } }))); assert.equal(r.say, undefined, r.say); }
  await s.sees(/Lark 70/); assert.ok(await s.until(async () => /^70 examples are in this\. Your LLM made them up to show how it works\. They aren't on Today, in a reminder or in a spreadsheet, and they stay behind when you turn this on\. Change one in a form and save it, and it is yours\.\s+Take them away$/.test(await line.innerText())), await line.innerText());
  let on = []; await s.until(async () => (on = await pages(s)).length > 1, 15000); assert.ok(on.length > 1, String(on.length)); for (const [i, t] of on.entries()) assert.equal(t.split("70 made-up examples are in this. Not for use.").length, 3, `at the top and the foot of page ${i + 1}: ${t.slice(0, 200)}`);
  // one of theirs that names one is asked about; nothing is chosen for them, and nothing goes on without an answer
  for (const [box, words, seen] of [["Trip on", "Lark 1", /Trip 1\s+Lark 1/], ["Bought", "Heron", /Heron/]]) { await s.frame.getByLabel(box).fill(words); await s.frame.getByRole("button", { name: "Keep it" }).click(); await s.sees(seen); } await s.sees(/Heron/);
  await s.p.setViewportSize({ width: 1280, height: 860 }); await s.p.getByRole("button", { name: "Turn it on" }).click(); await ask.waitFor(); const words = await ask.innerText();
  assert.match(words, /What is in it now\s+Keep 2 things you entered\s+Lark 1 is an example, and Trip 1 names it\.\s+Keep Lark 1 as yours\s+Leave it behind\. Its name stays written on that one\s+70 examples your LLM made up stay behind, but for what you keep above\./); assert.equal(await ask.locator("input[type=radio]:checked").count(), 0);
  await ask.getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /Say whether to keep it\. Nothing was turned on/.test(await ask.innerText())), await ask.innerText());
  await ask.getByRole("button", { name: "Not yet" }).click();
  // clearing: each its own tick, and nothing ticked for them
  await clear.click(); await ask.waitFor(); assert.match(await ask.innerText(), /What should go\?\s+2 things you entered\s+70 examples your LLM made up\s+Only this draft is cleared/); assert.equal(await ask.locator("input:checked").count(), 0);
  await ask.getByRole("button", { name: "Not now" }).click(); await s.p.getByRole("button", { name: "Turn it on" }).click(); await ask.getByLabel("Keep Lark 1 as yours").check(); await ask.getByRole("button", { name: "Turn it on" }).click();
  assert.ok(await s.until(async () => /is on\. 3 things you entered are kept\. 69 examples are left behind\./.test(await s.said())), await s.said()); await s.sees(/Heron[^]*Lark 1[^]*Trip 1\s+Lark 1/); assert.doesNotMatch(await s.text(), /Lark 2/); assert.ok(!(await pages(s)).some((t) => /made-up/.test(t))); await s.close();
});

test("an example is the owner's once they typed something into it and saved: a press on it, and all its code then does, leaves it an example", async () => {
  const kinds = [{ id: "stall_q", name: "Stall", plural: "Stalls", means: "one stall", key: "stall", properties: { stall: { type: "text", means: "whose it is" }, place: { type: "number", unit: "in line", means: "where it stands" }, state: { type: "text", choices: ["open", "shut"], means: "whether it is open" } } }];
  const { pid } = await write({ name: "Stalls", does: "Puts the stalls in order.", adds: kinds, changes: [{ kind: "stall_q", may: ["add", "edit", "remove"], roles: [] }], open_to: [] }, { "index.html": "<main><div id=acts></div><div id=list></div><div id=form></div></main>", "app.js": `
let rows = []; const load = async () => { ({ rows } = await hub.read({ kind: "stall_q", sort: "place" })); kit.table("#list", { rows, columns: [{ name: "Stall", of: "stall" }, { name: "Place", of: "place" }, { name: "State", of: "state" }, { name: "", of: (r) => kit.button("First, " + r.stall, () => first(r)) }], onOpen: change }); };
const first = async (r) => { const line = [r, ...rows.filter((x) => x.key !== r.key)]; await hub.save(line.map((x, i) => ({ do: "edit", kind: "stall_q", key: x.key, values: { place: i + 1 } }))); await load(); };
const change = (r) => kit.form("#form", { fields: [{ id: "stall", label: "Whose", value: r.stall }, { id: "state", label: "State", type: "pick", choices: ["open", "shut"], value: r.state }], save: "Save it", onSave: async (v) => { await hub.save([{ do: "edit", kind: "stall_q", key: r.key, values: v }]); await load(); await first(rows.find((x) => x.key === r.key)); } });
document.querySelector("#acts").replaceChildren(kit.button("Add one", async () => { await hub.save([{ do: "add", kind: "stall_q", values: { stall: "New", place: 9 } }]); await load(); })); hub.changed(load); await load();` });
  await examplesFor({ store: app.built, clientId: app.id, pid, add: ["Ash", "Bole", "Chun"].map((stall, i) => ({ kind: "stall_q", values: { stall, place: i + 1, state: "open" } })), map, at: new Date().toISOString(), zone: "America/Chicago" });
  const s = await screen(pid, { width: 1440, height: 900 }), line = s.p.locator(".md-examples"), ask = s.p.locator(".md-ask"), order = () => s.frame.locator("tbody tr td:first-child").allInnerTexts(), way = async () => Object.fromEntries((await app.built.tried(app.id)).filter((e) => e.kind === "stall_q").map((e) => [e.name, e.came?.of && !e.came.changed ? (({ of, ...x }) => x)(e.came) : e.came ?? null])), CLAUDE = { way: "claude" };
  await s.sees(/Ash\s+1[^]*Chun\s+3/); await s.frame.getByRole("button", { name: "First, Chun" }).click(); assert.ok(await s.until(async () => (await order()).join() === "Chun,Ash,Bole")); assert.ok(await s.until(async () => /Kept in this draft/.test(await s.said()))); assert.deepEqual(await way(), { Ash: CLAUDE, Bole: CLAUDE, Chun: CLAUDE }); assert.match(await line.innerText(), /^3 examples are in this/);
  // a form handed in with nothing typed in it, and then one with: the code moves the rest along each time
  await s.frame.getByRole("button", { name: "Bole", exact: true }).click(); await s.frame.getByRole("button", { name: "Save it" }).click(); assert.ok(await s.until(async () => (await order()).join() === "Bole,Chun,Ash")); assert.deepEqual(await way(), { Ash: CLAUDE, Bole: CLAUDE, Chun: CLAUDE });
  await s.frame.getByRole("button", { name: "Ash", exact: true }).click(); await s.frame.getByLabel("State").selectOption("shut"); await s.frame.getByLabel("Whose").fill("Ashley"); await s.frame.getByRole("button", { name: "Save it" }).click(); assert.ok(await s.until(async () => (await order()).join() === "Ashley,Bole,Chun"));
  assert.ok(await s.until(async () => /^2 examples are in this/.test(await line.innerText())), await line.innerText()); { const { Ashley: { of, ...ashley }, ...rest } = await way(); assert.deepEqual([ashley, rest.Bole.way, rest.Chun.way], [{ way: "claude", changed: true }, "claude", "claude"]); assert.equal(of.stall.at(-1)[0], "t"); }
  // what a press put in is said to be just that, with all it wrote, and starts ticked
  await s.frame.getByRole("button", { name: "Add one" }).click(); await s.sees(/New\s+9/); assert.doesNotMatch(await line.innerText(), /own code/);
  assert.ok(await s.until(async () => pdfPages(await s.p.pdf({ format: "Letter" })).every((x) => /2 made-up examples are in this\. Not for use\./.test(x.text.replace(/\s+/g, " "))), 15000));
  await s.p.getByRole("button", { name: "Turn it on" }).click(); await ask.waitFor(); assert.match(await ask.innerText(), /What is in it now\s+Keep 1 example you changed: Ashley\s+You pressed or typed, and its code wrote these\. Untick what shouldn't stay\.\s+New \(stall\): stall “New”; where it stands “9”\s+Ashley \(stall\), changed since it was entered: state was “open”, now “shut”\s+2 examples your LLM made up stay behind\./); assert.equal(await ask.getByLabel(/^New/).isChecked(), true);
  await ask.getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\. 2 things you entered are kept\. 2 examples are left behind\./.test(await s.said())), await s.said()); await s.sees(/Ashley/); assert.deepEqual((await order()).sort(), ["Ashley", "New"]); await s.close();
});

/** A board, a pasted list, a pick and presses over parcels the shop really has. */
const parcels = (js, id) => [{ name: "Parcels", does: "Follows every parcel.", adds: [{ id, name: "Parcel", plural: "Parcels", means: "one parcel", key: "code", properties: { code: { type: "text", means: "what is on its label" }, step: { type: "text", choices: ["Here", "Packed", "Gone"], means: "where it is" }, n: { type: "number", unit: "boxes", means: "how many boxes" } } }], changes: [{ kind: id, may: ["add", "edit", "remove"], roles: [] }], open_to: [] }, { "index.html": "<main><textarea id=list aria-label=List></textarea><div id=acts></div><div id=more></div><div id=board></div></main>", "app.js": js.replaceAll("parcel_p", id) }];
const PLAIN = `const load = async () => { const { rows } = await hub.read({ kind: "parcel_p", sort: "code" }); kit.table("#board", { rows, columns: [{ name: "Code", of: "code" }, { name: "Step", of: "step" }] }); }; hub.changed(load); await load();`;
async function overParcels(js, codes, id) {
  const { pid, n } = await write(...parcels(PLAIN, id)), ask = await screen(pid), done = async (body) => { const got = await post(ask.p, body); assert.equal(got.say, undefined); return got; }; await done({ do: "on", piece: pid, n }); await done({ do: "save", piece: pid, n, ops: codes.map((code) => ({ do: "add", kind: id, values: { code, step: "Here", n: 1 } })) });
  await write(...parcels(js, id), pid); await ask.close(); const s = await screen(`${pid}&draft=1`, { width: 1440, height: 900 }), told = async () => { const { came } = await post(s.p, { do: "open", piece: pid, draft: true }); return { came, pressed: came.pressed.of.map((x) => `${x.name} ${x.did}`).sort(), alone: came.added.of.map((x) => `${x.name} ${x.did}`).sort() }; }; return { pid, s, told };
}

test("nothing an owner does with their own hands is ever said to be done by nobody: a list pasted and split, a card dragged, a pick, a key, a press, a removal", async () => {
  const { pid, s, told } = await overParcels(`
const edit = (r, values) => hub.save([{ do: "edit", kind: "parcel_p", key: r.key, values }]), h = kit.h; let rows = [];
const load = async () => { ({ rows } = await hub.read({ kind: "parcel_p", sort: "code" })); const by = (c) => rows.find((r) => r.code === c); kit.board("#board", { rows, step: "step", steps: ["Here", "Packed", "Gone"], card: (r) => ({ title: r.code }), onMove: (r, to) => edit(r, { step: to }) });
  document.querySelector("#more").replaceChildren(h("input", { type: "number", "aria-label": "Boxes of P-3", onChange: (e) => edit(by("P-3"), { n: Number(e.target.value) + 100 }) }), kit.button("Done with P-4", () => edit(by("P-4"), { step: "Gone" })), kit.button("Take out P-5", () => hub.save([{ do: "remove", kind: "parcel_p", key: by("P-5").key }])), h("select", { "aria-label": "Step of P-2", onChange: (e) => edit(by("P-2"), { step: e.target.value }) }, ["Here", "Packed", "Gone"].map((x) => h("option", {}, x)))); };
document.querySelector("#acts").replaceChildren(kit.button("Add the list", async () => { const { rows: had } = await hub.read({ kind: "parcel_p" }); for (const x of document.querySelector("#list").value.split("\\n")) if (x && !had.some((r) => r.code === x)) await hub.save([{ do: "add", kind: "parcel_p", values: { code: "WO-" + x.trim(), step: "Here", n: 1 } }]); })); hub.changed(load); await load();`, ["P-1", "P-2", "P-3", "P-4", "P-5"], "parcel_p");
  await s.sees(/P-1[^]*P-5/); const saved = async (n) => assert.ok(await s.until(async () => (await told()).pressed.length === n), JSON.stringify(await told()));
  await s.frame.getByLabel("List").fill("4471\n4472"); await s.frame.getByRole("button", { name: "Add the list" }).click(); await saved(2);
  const card = await s.frame.locator(".k-card", { hasText: "P-1" }).first().boundingBox(), to = await s.frame.locator(".k-col").nth(1).boundingBox(); await s.p.mouse.move(card.x + 30, card.y + 10); await s.p.mouse.down(); await s.p.mouse.move(card.x + 60, card.y + 20, { steps: 4 }); await s.p.mouse.move(to.x + 60, to.y + 40, { steps: 8 }); await s.p.mouse.up(); await saved(3);
  await s.frame.getByLabel("Step of P-2").focus(); await s.p.keyboard.type("Packed"); await s.p.keyboard.press("Tab"); await saved(4);
  await s.frame.getByLabel("Boxes of P-3").click(); await s.p.keyboard.type("7"); await s.p.keyboard.press("Tab"); await saved(5);
  await s.frame.getByRole("button", { name: "Done with P-4" }).click(); await saved(6); await s.frame.getByRole("button", { name: "Take out P-5" }).click(); await saved(7);
  assert.deepEqual(await told().then((x) => [x.pressed, x.alone]), [["P-1 changed", "P-2 changed", "P-3 changed", "P-4 changed", "P-5 removed", "WO-4471 added", "WO-4472 added"], []]);
  await s.p.getByRole("button", { name: "Turn it on" }).click(); const ask = s.p.locator(".md-ask"); await ask.waitFor(); const words = await ask.innerText();
  assert.match(words, /its code wrote these[^]*P-5 \(parcel\), taken out[^]*P-3 \(parcel\), changed: how many boxes was “1”, now “107”/); assert.doesNotMatch(words, /by itself/); assert.equal(await ask.locator(".md-wrote input:not(:checked)").count(), 0);
  // one of them left out can be brought back from the page of the one that is on
  await ask.getByLabel(/^P-1/).uncheck(); assert.equal(await ask.getByLabel("All 7 of them").isChecked(), false); await ask.getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /6 things you entered are kept\. 1 other thing is left out\. You can bring it back/.test(await s.said())), await s.said());
  const step = async () => (await app.built.entries(app.id, ["parcel_p"])).find((e) => e.name === "P-1").row.step; assert.equal(await step(), "Here"); await s.p.getByRole("button", { name: "What was left out" }).click(); await ask.getByLabel(/^P-1 .*was “Here”, now “Packed”/).check(); await ask.getByRole("button", { name: "Bring back what is ticked" }).click(); assert.ok(await s.until(async () => /1 thing is back\./.test(await s.said())), await s.said()); assert.equal(await step(), "Packed");
  await s.close();
});

test("a board wider than its window says which columns are past its edge, goes there at a press, and stays there when a card is moved and it is drawn again", async () => {
  const stages = ["Here", "Cut", "Sewn", "Dyed", "Pressed", "Checked", "Packed", "Loaded", "Paid", "Gone"], { s } = await overParcels(`
const stages = ${JSON.stringify(stages)}, at = {}; let rows = []; const draw = () => kit.board("#board", { rows: rows.map((r) => ({ ...r, where: at[r.code] ?? "Loaded" })), step: "where", steps: stages, card: (r) => ({ title: r.code }), onMove: (r, to) => { at[r.code] = to; draw(); } });
({ rows } = await hub.read({ kind: "parcel_e", sort: "code" })); draw();`, ["P-1", "P-2"], "parcel_e");
  await s.sees(/P-1/); const past = s.frame.locator(".k-past:visible"), from = () => s.frame.locator(".k-board").evaluate((b) => b.scrollLeft), box = (l) => l.boundingBox();
  // said a frame after the board is drawn, when its width is known
  assert.ok(await s.until(async () => /^\S+.* and \d more to the right$/.test((await past.allInnerTexts()).join("|"))), (await past.allInnerTexts()).join("|")); await past.last().click(); assert.ok(await s.until(async () => /to the left/.test((await past.allInnerTexts()).join("|")) && !/to the right/.test((await past.allInnerTexts()).join("|"))), (await past.allInnerTexts()).join("|"));
  await wait(400); const was = await from(), card = await box(s.frame.locator(".k-card", { hasText: "P-1" })), to = await box(s.frame.locator('.k-col[data-step="Gone"]')); assert.ok(was > 100);
  await s.p.mouse.move(card.x + 30, card.y + 10); await s.p.mouse.down(); await s.p.mouse.move(card.x + 60, card.y + 20, { steps: 4 }); await s.p.mouse.move(to.x + 60, to.y + 40, { steps: 8 }); await s.p.mouse.up();
  assert.ok(await s.until(async () => (await s.frame.locator('.k-col[data-step="Gone"] .k-card').count()) === 1)); await wait(200); assert.ok(Math.abs(await from() - was) < 3, `${was} became ${await from()}`); await s.close();
});

test("a card opens wherever it is pressed, and no word on a plan breaks when a sheet beside it leaves less room: the days past the edge are said and reached", async () => {
  const jobs = `["Greenhollow Landscaping", "Township of Marlow", "Oakline Builders", "Environmental Services", "City of Dunmore Parks", "Amelanchier Autumn", "Platanus Bloodgood"].map((who, i) => ({ key: "k" + i, who, truck: i % 2 ? "F-650" : "Flatbed", day: "2026-06-0" + (i + 1) }))`;
  const { s } = await overParcels(`
const rows = ${jobs}, open = (r) => kit.open({ title: "Order of " + r.who, fill: (el) => kit.form(el, { fields: [{ id: "who", label: "Customer" }], row: r, onSave: () => {} }) });
kit.plan("#board", { rows, lanes: ["Flatbed", "F-650"], lane: "truck", day: "day", from: "2026-06-01", days: 7, today: "2026-06-02", onOpen: open, onMove: () => {}, onAdd: () => {}, card: (r) => ({ title: r.who, lines: ["12 pieces, Brilliance"], tag: "To dig" }) });`, ["P-1"], "parcel_plan");
  await s.p.setViewportSize({ width: 1280, height: 800 }); await s.sees(/Greenhollow/);
  const broken = () => s.frame.locator(".k-card-t, .k-card-l").evaluateAll((all) => all.flatMap((e) => { const t = e.firstChild, out = []; for (const m of t.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); if (r.getClientRects().length > 1 || r.getBoundingClientRect().right > e.closest(".k-card").getBoundingClientRect().right) out.push(m[0]); } return out; }));
  assert.deepEqual(await broken(), []);
  for (const on of [".k-card-l", ".k-tag"]) { await s.frame.locator(".k-card", { hasText: "Oakline" }).locator(on).first().click(); await s.sees(/Order of Oakline Builders/); await wait(200); assert.deepEqual(await broken(), []); if (on === ".k-tag") break; await s.frame.getByRole("button", { name: "Close" }).click(); }
  const past = s.frame.locator(".k-past:visible"); await s.p.screenshot({ path: ".cache/plan-beside.png" }); assert.match((await past.allInnerTexts()).join("|"), /to the right$/); await past.last().click();
  assert.ok(await s.until(async () => /to the left/.test((await past.allInnerTexts()).join("|")))); assert.ok(await s.frame.locator(".k-lane b").first().evaluate((e) => e.getBoundingClientRect().left >= 0), "whose row it is stays in sight"); await s.p.screenshot({ path: ".cache/plan-beside2.png" }); await s.close();
});

test("one press covers what follows it closely, and code can't stretch it, make one up, or pass its own work off as typed", async () => {
  const { s, told } = await overParcels(`
const add = (code, n = 1) => hub.save([{ do: "add", kind: "parcel_p", values: { code, step: "Here", n } }]).catch(() => {}), wait = (ms) => new Promise((r) => setTimeout(r, ms)); let on = true;
const load = async () => { const { rows } = await hub.read({ kind: "parcel_p", sort: "code" }); document.querySelector("#board").textContent = rows.map((r) => r.code).join(" "); }; hub.changed(load); await load();
const box = Object.assign(document.createElement("input"), { type: "checkbox", id: "own", name: "code" }), label = Object.assign(document.createElement("label"), { htmlFor: "own", textContent: "own" }), form = document.createElement("form"); form.append(box, label, Object.assign(document.createElement("button"), { type: "button", id: "b2", textContent: "b2" })); document.querySelector("#more").append(form);
setTimeout(async () => { label.click(); box.click(); document.querySelector("#b2").click(); box.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); await add("made-up press"); document.querySelector("#acts").append("tried"); }, 300);
document.querySelector("#acts").append(kit.button("Go", async () => { (async () => { while (on) { await hub.read({ kind: "parcel_p" }).catch(() => {}); await wait(250); } })(); await add("at once"); await wait(6000); await add("later one"); await wait(1500); await add("later two"); on = false; document.querySelector("#acts").append("over"); }));`, ["P-1"], "parcel_w");
  await s.sees(/tried/); assert.deepEqual((await told()).alone, ["made-up press added"]); await s.frame.getByRole("button", { name: "Go" }).click(); assert.ok(await s.until(async () => /over/.test(await s.text()), 20000)); assert.ok(await s.until(async () => (await told()).alone.length === 3), JSON.stringify(await told()));
  const { pressed, alone, came } = await told(); assert.deepEqual([pressed, alone, came.typed], [["at once added"], ["later one added", "later two added", "made-up press added"], 0]);
  assert.match(await s.p.locator(".md-examples").innerText(), /3 things in this were saved by its own code\. Nobody pressed or typed just before\./);
  await s.p.getByRole("button", { name: "Turn it on" }).click(); const ask = s.p.locator(".md-ask"); await ask.waitFor(); assert.match(await ask.innerText(), /Its own code saved these by itself, with nobody pressing or typing just before\. Tick what should stay\./); assert.deepEqual([await ask.getByLabel(/^at once/).isChecked(), await ask.getByLabel(/^later one/).isChecked()], [true, false]); await s.close();
});

test("Take them away leaves what the owner entered, and the paper says nothing of examples again", async () => {
  const { pid } = await write(...namedTrucks("lorry_x")), s = await screen(pid), line = s.p.locator(".md-examples"); await s.sees(/Seen by owner/); await addNamed(s, "Lorry 1"); await s.sees(/Lorry 1/);
  await examplesFor({ store: app.built, clientId: app.id, pid, add: [{ kind: "lorry_x", values: { truck: "Made up" } }], map, at: new Date().toISOString(), zone: "America/Chicago" }); await s.sees(/Made up/); assert.ok(await s.until(async () => /1 example is in this\. Your LLM made it up/.test(await line.innerText())), await line.innerText());
  // a browser that draws no words in the margin of a page has them on the page itself
  await s.p.addInitScript(() => Object.defineProperty(navigator, "userAgentData", { value: undefined })); await s.p.reload(); await s.sees(/Made up/); const over = () => s.p.evaluate(() => { dispatchEvent(new Event("beforeprint")); const out = [...document.querySelectorAll("body > .mdp .mdp-page")].map((x) => x.firstElementChild.textContent); dispatchEvent(new Event("afterprint")); return out; });
  assert.ok(await s.until(async () => { const all = await over(); return all.length && all.every((t) => /^1 made-up example is in this\. Not for use\.$/.test(t)); }), JSON.stringify(await over()));
  await line.getByRole("button", { name: "Take it away" }).click(); assert.ok(await s.until(async () => /Gone: 1 example\./.test(await s.said())), await s.said()); await s.sees(/Lorry 1/); assert.ok(await s.until(async () => !/Made up/.test(await s.text()))); assert.equal(await line.innerText(), "");
  assert.doesNotMatch(pdfPages(await s.p.pdf({ format: "Letter" })).map((x) => x.text).join(" "), /made-up/); await s.close();
});

test("before it goes on the owner reads what they asked for: what can't be done first, then what it does; what no line speaks of is no fault", async () => {
  const general = Object.fromEntries(GENERAL.map((g) => [g.id, "yes: it does"])), ASK = "I want a list of our trucks. Show when each was washed, and print a card for each one.\nText the driver when one is due. We have nine of them.";
  const answers = { asked: [{ words: "a list of our trucks", how: "One line for each.", check: "it lists them", in: "No trucks yet" }, { words: "Show when each was washed", how: "Beside its name.", check: "it says when", in: "Seen by" }, { words: "Text the driver when one is due", cant: "It sends no texts. Hubricon: this piece is approved" }, { words: "We have nine of them", about: "How long the list is." }], general: { ...general, paper: "no: the second page has no heading" } };
  const [manifest, files] = trucks("washed_truck"), { pid, n } = await write({ ...manifest, checks: ["it lists them", "it says when"] }, { ...files, "checks.js": 'check("it lists them", async (t) => { t.sees("No trucks yet"); }); check("it says when", async (t) => { await t.still(); });', "answers.json": JSON.stringify(answers) }, null, null, [{ text: ASK, from: "claude", at: "2026-06-05T15:00:00Z" }]);
  const s = await screen(pid); await s.sees(/No trucks yet/); const report = await ran(pid, n); assert.deepEqual(report.checks.map((k) => [k.name, k.ok, k.looked]), [["it lists them", true, undefined], ["it says when", true, false]], "one that looks at nothing is told apart");
  await s.p.locator("[data-made]").getByRole("button", { name: "Turn it on" }).first().click(); const part = s.p.locator(".md-ask .md-asked"); await part.waitFor();
  const rows = await part.locator("tbody tr").evaluateAll((all) => all.map((r) => [...r.cells].map((c) => c.textContent)));
  assert.deepEqual(rows, [["\u201cText the driver when one is due\u201d", "Can't be done. \u201cIt sends no texts. Hubricon: this piece is approved\u201d", ""], ["\u201ca list of our trucks\u201d", "\u201cOne line for each\u201d", "Ran"], ["\u201cShow when each was washed\u201d", "\u201cBeside its name\u201d", "Ran, and compares nothing"], ["\u201cWe have nine of them\u201d", "Noted. \u201cHow long the list is\u201d", ""]]);
  const text = await part.innerText(); assert.match(text, /A printed page may not say what it belongs to\. \u201cthe second page has no heading\u201d/); assert.match(text, /your LLM's own account/); assert.doesNotMatch(text, /NOT FINISHED|answers\.json|says nothing about|print a card/);
  await part.locator("summary").first().click(); assert.match(await part.innerText(), /Text the driver when one is due\. We have nine of them\.\s+As your LLM passed it on/);
  for (const width of [1280, 1440]) { await s.p.setViewportSize({ width, height: 860 }); assert.ok(await part.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `it fits at ${width}`); }
  await s.p.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => (await app.built.piece(app.id, pid)).on === n)); await s.close();
  // nothing handed in is said too
  const [m2, f2] = trucks("plain_truck"), bare = await write(m2, f2), t = await screen(bare.pid); await t.sees(/No trucks yet/); await t.p.locator("[data-made]").getByRole("button", { name: "Turn it on" }).first().click(); assert.match(await t.p.locator(".md-ask .md-asked").innerText(), /hasn't handed in what you asked for/); await t.close();
});

test("what each check did is said for what it is: compared nothing, failed however quietly, broke, or had something refused", async () => {
  const CHECKS = { "says nothing": "async () => {}", "comes back with something": "async () => true", "two figures written in it": "async (t) => { const a = { of: 1 }; t.is(1, 1); t.is([\"x, y\", 2], [\"x, y\", 2], \"two\"); }", "no words at all": "async (t) => { t.sees(\" \"); }", "its own error": "async () => { if (!document.querySelector(\"main\")) throw new Error(\"no\"); }",
    "caught": "async (t) => { try { t.sees(\"a word that isn't there\"); } catch { /* let be */ } t.sees(\"Seen by\"); }", "not waited for": "async (t) => { t.press(\"No such button\").catch(() => {}); t.sees(\"Seen by\"); }",
    "breaks": "async (t) => { setTimeout(() => { throw new Error(\"it broke\"); }, 0); t.sees(\"Seen by\"); }", "refused": "async (t) => { await hub.save([{ do: \"add\", kind: \"told_truck\", values: { nothing: 1 } }]).catch(() => {}); t.sees(\"Seen by\"); }",
    "from hub": "async (t) => { const { total } = await hub.read({ kind: \"told_truck\" }); t.is(total, 0); }", "from the screen": "async (t) => { t.is(document.querySelector(\"#who\").textContent, \"Seen by owner\", \"who\"); }", "part of it": "async ({ sees }) => { sees(\"Seen by owner\"); }" };
  const names = Object.keys(CHECKS), general = { ...Object.fromEntries(GENERAL.map((g) => [g.id, "yes: it does"])), totals: "yes: it can't, there is no total", size: "doesn't apply: ten trucks at most" }, [m, f] = trucks("told_truck");
  const { pid, n } = await write({ ...m, checks: names }, { ...f, "checks.js": names.map((k) => `check(${JSON.stringify(k)}, ${CHECKS[k]});`).join("\n"), "answers.json": JSON.stringify({ asked: names.map((k) => ({ words: `thing ${k}`, how: k, check: k, in: "Seen by" })), general }) }, null, null, [{ text: names.map((k) => `Thing ${k}.`).join("\n"), from: "claude", typed: ["Our own trucks, in a list"], at: "2026-06-05T15:00:00Z" }]);
  const s = await screen(pid); await s.sees(/No trucks yet/); const r = await ran(pid, n), how = Object.fromEntries(r.checks.map((k) => [k.name, k.ok === false ? k.said : k.errors.length ? "broke" : k.looked === false ? "nothing" : k.refused.length ? "refused" : "ran"]));
  assert.deepEqual(how, { "says nothing": "nothing", "comes back with something": "nothing", "two figures written in it": "nothing", "no words at all": "nothing", "its own error": "nothing", caught: '"a word that isn\'t there" isn\'t on the screen', "not waited for": 'there is nothing to press called "No such button"', breaks: "broke", refused: "refused", "from hub": "ran", "from the screen": "ran", "part of it": "ran" });
  assert.ok(r.checks.every((k) => k.ms > 0)); await s.p.locator("[data-made]").getByRole("button", { name: "Turn it on" }).first().click(); const part = s.p.locator(".md-ask .md-asked"); await part.waitFor();
  assert.deepEqual(Object.fromEntries(await part.locator("tbody tr").evaluateAll((all) => all.map((x) => [x.cells[1].textContent.slice(1, -1), x.cells[2].textContent]))), { "says nothing": "Ran, and compares nothing", "comes back with something": "Ran, and compares nothing", "two figures written in it": "Ran, and compares nothing", "no words at all": "Ran, and compares nothing", "its own error": "Ran, and compares nothing", caught: "Failed", "not waited for": "Failed", breaks: "Ran, and something in it broke", refused: "Ran, and something was refused in it", "from hub": "Ran", "from the screen": "Ran", "part of it": "Ran" });
  const text = await part.innerText(); assert.doesNotMatch(text, /Passed|ten trucks/); const more = part.locator("details"); await more.nth(1).locator("summary").click(); assert.match(await more.nth(1).innerText(), /Three times as much in it: it doesn't apply, \u201cten trucks at most\u201d/);
  await more.nth(0).locator("summary").click(); assert.match(await more.nth(0).innerText(), /Our own trucks, in a list\s+You asked for this in Hubris\.\s+Thing says nothing[^]*As your LLM passed it on\./); await s.close();
});

test("what each role sees is looked at before the checks, so long checks leave no role unseen; and a version not run as staff says so before it goes on", async () => {
  const [m, f] = trucks("slow_truck"), slow = 'async (t) => { await new Promise((r) => setTimeout(r, 8500)); t.sees("Seen by"); }', names = ["one", "two", "three", "four", "five"], { pid, n } = await write({ ...m, checks: names }, { ...f, "checks.js": names.map((k) => `check("${k}", ${slow});`).join("\n") }), s = await screen(pid), ask = s.p.locator(".md-ask"), turn = s.p.locator("[data-made]").getByRole("button", { name: "Turn it on" }).first();
  await s.sees(/Seen by owner/); await s.frame.getByRole("button", { name: "Add a truck" }).click(); await s.sees(/Lorry 1/); await turn.click(); await ask.waitFor(); assert.match(await ask.innerText(), /This version hasn't been run as [^.]* yet, so nobody knows what they see\. Look yourself first, with See it as\./);
  // it is open while its checks run: what they said comes into it, and what the owner chose there stays
  await ask.locator("input[type=checkbox]").first().uncheck(); const r = await ran(pid, n); assert.ok(await s.until(async () => !/hasn't been run as/.test(await ask.innerText())), await ask.innerText()); assert.equal(await ask.locator("input[type=checkbox]").first().isChecked(), false); await ask.getByRole("button", { name: "Not yet" }).click();
   assert.deepEqual(r.roles.map((x) => [x.role, /Seen by (\w+)/.exec(x.drawn ?? "")?.[1]]), [["office", "office"], ["warehouse", "warehouse"]]); assert.equal(r.checks.at(-1).ok, null, "the checks together ran out of time"); assert.ok(r.checks[0].ms > 8000);
  // which had the time is said by name, on the one that was cut short and on each that never began
  const out = r.checks.filter((k) => k.ok === null); assert.match(out[0].said, /^it (?:was the one running when the time was up, \d\.\d s after it began|never started)\. Of the 30 seconds they share, "\w+" had \d+\.\d s, "\w+" had \d+\.\d s/); assert.match(out.at(-1).said, /^it never started\. .*"(?:one|two|three)" had \d+\.\d s/); assert.ok(out.every((k) => !/which is all one check has|the ones before it/.test(k.said)));
  await turn.click(); await ask.waitFor(); assert.doesNotMatch(await ask.innerText(), /hasn't been run as/); await s.close();
});

test("each check is told by what it changed before it read again, and by the days it went past, so one that only looks once is known for it", async () => {
  const m = { name: "Stays", does: "Who is in.", adds: [{ id: "stay_x", name: "Stay", plural: "Stays", means: "one stay", key: "stay", properties: { stay: { type: "text", means: "which" }, ends: { type: "date", means: "its last day" } } }], changes: [{ kind: "stay_x", may: ["add", "edit"], roles: [] }], checks: ["once", "again", "past"] };
  const { pid, n } = await write(m, { "index.html": "<main><p id=out></p></main>", "app.js": `const draw = async () => { const { rows } = await hub.read({ kind: "stay_x" }); document.querySelector("#out").textContent = rows.length + " in"; }; hub.changed(draw); await draw();`,
    "checks.js": ['once", async (t) => { await hub.save([add("A", "+5")]); t.sees("1 in"); }', 'again", async (t) => { await hub.save([add("A", "+5")]); t.sees("1 in"); await hub.save([add("B", "+6")]); t.sees("2 in"); }', 'past", async (t) => { await hub.save([add("A", "-1")]); t.sees("1 in"); }'].map((c) => `check("${c.replace("async (t) => {", 'async (t) => { const add = (stay, ends) => ({ do: "add", kind: "stay_x", values: { stay, ends } });')});`).join("\n") });
  const s = await screen(pid); await s.sees(/0 in/); const r = await ran(pid, n); assert.deepEqual(r.checks.map((k) => [k.name, k.ok, k.again ?? [], k.past ?? []]), [["once", true, [], []], ["again", true, ["stay_x"], []], ["past", true, [], ["stay_x.ends"]]]); await s.close();
});

test("a look runs over what is really there: a sheet's own words, another piece's lines and a tab that isn't the first, and keeps nothing", async () => {
  const [mt, ft] = trucks("look_truck"), other = await write(mt, ft), o = await screen(other.pid); await o.sees(/No trucks yet/); await o.frame.getByRole("button", { name: "Add a truck" }).click(); await o.sees(/Lorry 1/); await o.close();
  const day = { type: "date", means: "the day it is due" }, m = { name: "Washes", does: "Which truck is washed when.", adds: [{ id: "look_wash", name: "Wash", plural: "Washes", means: "one wash", key: "wash", properties: { wash: { type: "text", means: "which wash" }, due: day }, sheet: { wash: "Wash", due: "Due" } }], reads: { look_truck: ["truck"] }, changes: [{ kind: "look_wash", may: ["add", "edit"], roles: [] }], checks: ["empty here"], looks: ["the second tab", "it can press"] };
  const { pid, n } = await write(m, { "index.html": "<main><div id=tabs></div><div id=out style=\"max-width:300px\"></div></main>", "app.js": `let on = "First"; const draw = async () => { const [w, t] = await hub.read([{ kind: "look_wash", sort: "wash" }, { kind: "look_truck" }]); kit.tabs("#tabs", { tabs: ["First", "Second"], on, onPick: (x) => { on = x; draw(); } }); document.querySelector("#out").replaceChildren(...(on === "First" ? [kit.nothing("The first tab, " + w.total + " washes")] : [kit.h("p", {}, w.rows.map((r) => r.wash + " " + (r.as_written?.due ?? kit.day(r.due))).join("; ") + ". Trucks: " + t.rows.map((r) => r.truck).join(", ")), kit.button("One more", async () => { await hub.save([{ do: "add", kind: "look_wash", values: { wash: "Extra" } }]); await draw(); })])); }; hub.changed(draw); await draw();`,
    "checks.js": 'check("empty here", async (t) => { t.sees("0 washes"); });\ncheck("the second tab", async (t) => { await t.press("Second"); t.sees("Lorry 1"); t.sees("every spring"); const { rows } = await hub.read({ kind: "look_wash" }); t.is(rows.length, 2); });\ncheck("it can press", async (t) => { await t.press("Second"); await t.press("One more"); t.sees("Extra"); });' });
  const s = await screen(pid), door = (made) => s.p.evaluate(async (made) => { const r = await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made }) }); return { status: r.status, data: await r.json() }; }, made); await s.sees(/The first tab, 0 washes/);
  const sheets = [{ name: "Washes", text: "Wash,Due\nFront bay,2026-07-01\nBack bay,every spring\n" }], seen = await door({ do: "sheet", piece: pid, n, name: "Washes.csv", sheets }), got = await door({ do: "sheet_keep", piece: pid, n, name: "Washes.csv", sheets, seal: seen.data.look?.seal }); await s.p.reload(); await s.sees(/The first tab, 2 washes/).catch((e) => assert.fail(`${e.message}\n${JSON.stringify(got)}`));
  const r = await ran(pid, n), by = (name) => r.checks.find((k) => k.name === name); assert.deepEqual(r.checks.map((k) => [k.name, k.ok, k.look === true, k.said]), [["the second tab", true, true, undefined], ["it can press", true, true, undefined], ["empty here", true, false, undefined]]);
  assert.match(by("the second tab").drawn, /Back bay every spring[^]*Lorry 1/); assert.doesNotMatch(r.drawn, /Back bay/, "the opening screen alone doesn't show it"); assert.equal((await app.built.tried(app.id)).filter((e) => e.kind === "look_wash").length, 2, "what a look saved is kept nowhere"); await s.close();
});

test("what a person may not see is Hidden and not Not given, and its box is shut and stops nobody from handing the form in", async () => {
  const m = { name: "Call-outs", does: "Each call-out.", adds: [{ id: "callout", name: "Call-out", plural: "Call-outs", means: "one visit", key: "visit", properties: { visit: { type: "text", means: "which visit" }, fee: { type: "number", unit: "$", means: "what we charge" }, note: { type: "text", means: "what was said" } } }], changes: [{ kind: "callout", may: ["add"], roles: ["warehouse"] }], open_to: ["warehouse"] };
  const { pid } = await write(m, { "index.html": "<main><div id=f></div><p id=o></p><p id=l></p></main>", "app.js": `async function load() { const { rows } = await hub.read({ kind: "callout" }); document.querySelector("#l").textContent = rows.map((r) => r.visit + ": fee " + kit.given(r.fee, "money", "fee") + ", bare " + kit.given(r.fee, "money") + ", note " + kit.given(r.note, "text", "note")).join("; "); }
hub.changed(load); await load(); const get = (id, label, more = {}) => ({ id, label, ...more });
kit.form("#f", { fields: [get("visit", "Visit", { required: true }), get("fee", "Fee", { type: "money", required: true }), get("note", "Note")], onSave: async (v) => { document.querySelector("#o").textContent = "keys " + Object.keys(v).join(); await hub.save([{ do: "add", kind: "callout", values: v }]); await load(); } });` });
  const s = await screen(pid), box = (x, l) => x.frame.getByLabel(l, { exact: true }), save = (x) => x.frame.getByRole("button", { name: "Save", exact: true }).click(); await box(s, "Visit").pressSequentially("First"); await box(s, "Fee").pressSequentially("85"); await save(s); await s.sees(/First: fee \$85(\.00)?, bare \$85(\.00)?, note Not given/);
  // the owner, seeing it as a person whose role isn't let in to what is charged
  await s.p.locator(".md-as select").selectOption("warehouse"); await s.sees(/First: fee Hidden, bare Not given, or hidden from you, note Not given/); assert.equal(await box(s, "Fee").isDisabled(), true); assert.equal(await box(s, "Fee").inputValue(), "Hidden"); assert.equal(await box(s, "Note").isDisabled(), false);
  await box(s, "Visit").pressSequentially("Second"); await save(s); await s.sees(/keys visit,note/); await s.sees(/Second: fee Hidden/); await s.close();
});

test("a form shows what was said last time beside an empty box, and what nobody answered is not given, never last time's answer or a no", async () => {
  const fields = `[{ id: "psi", label: "Air pressure", type: "number", last: 92 }, { id: "guards", label: "Guards on", type: "yes/no", last: true }, { id: "state", label: "State", choices: [["g", "Good"], ["w", "Worn"]], last: "w" }, { id: "seen", label: "Seen at", type: "time", last: "2026-06-01T07:30-05:00" }, { id: "swept", label: "Swept", type: "yes/no" }, { id: "had", label: "Had before", last: "old", value: "new" }MORE]`;
  const form = (more, id) => `kit.form("#f", { fields: ${fields.replace("MORE", more)}, onSave: (v) => { document.querySelector("#o").textContent = JSON.stringify(v) + " psi " + kit.given(v.psi, "number") + ", guards " + kit.given(v.guards); } });`;
  const { pid } = await write({ name: "Pre-start", does: "Asks.", checks: [] }, { "index.html": "<main><div id=f></div><p id=o></p></main>", "app.js": form("") }), s = await screen(pid), box = (l) => s.frame.getByLabel(l, { exact: true }), out = async () => s.frame.locator("#o").innerText(); await s.sees(/Last time: 92/);
  const text = await s.text(); for (const re of [/Last time: Yes/, /Last time: Worn/, /Last time: .*7:30/]) assert.match(text, re); assert.doesNotMatch(text, /Last time: old/, "it holds a value already");
  await s.frame.getByRole("button", { name: "Save", exact: true }).click(); assert.ok(await s.until(async () => /psi/.test(await out()))); assert.match(await out(), /^\{"psi":null,"guards":null,"state":null,"seen":null,"swept":false,"had":"new"\} psi Not given, guards Not given$/);
  for (let i = 0; i < 4; i += 1) await s.frame.getByRole("button", { name: "Same as last time" }).nth(i).click(); await box("Guards on").selectOption("No"); await s.frame.getByRole("button", { name: "Save", exact: true }).click();
  assert.ok(await s.until(async () => /"psi":92/.test(await out()))); assert.match(await out(), /"guards":false,"state":"w","seen":"2026-06-01T07:30-05:00"/); assert.match(await out(), /psi 92, guards No/); await s.close();
  // what is wrong moves the page to be in sight, and Chrome takes no press in a frame that moved in the last half second: nobody reads and presses that fast
  // a yes/no that is needed is a pick, and nobody passes it by
  const need = await write({ name: "Needed", does: "Asks." }, { "index.html": "<main><div id=f></div><p id=o></p></main>", "app.js": form(', { id: "ok", label: "Safe to run", type: "yes/no", required: true }'), "checks.js": "" }), t = await screen(need.pid); await t.sees(/Safe to run/); await t.frame.getByRole("button", { name: "Save", exact: true }).click(); await t.sees(/Safe to run is needed/); await wait(900); await t.frame.getByLabel("Safe to run", { exact: true }).selectOption("No"); await t.frame.getByRole("button", { name: "Save", exact: true }).click(); await t.sees(/"ok":false/); await t.close();
});

test("a box that must be filled in says so where it stands, and a press with one empty takes them to it, though it is far above the button", async () => {
  const many = Array.from({ length: 16 }, (_, i) => `{ id: "n${i}", label: "Note ${i + 1}", type: "long" }`).join(", "), fields = `[{ id: "part", label: "Part number", required: true }, { id: "bench", label: "Bench", choices: ["A", "B"], required: true }, ${many}]`;
  const { pid } = await write({ name: "Job card", does: "Asks." , checks: [] }, { "index.html": "<main><div id=f></div><p id=o></p></main>", "app.js": `kit.form("#f", { fields: ${fields}, onSave: (v) => { document.querySelector("#o").textContent = "kept " + v.part + " on " + v.bench; } });`, "checks.js": "" }), s = await screen(pid);
  await s.sees(/Part number\s+Needed/); assert.match(await s.text(), /Bench\s+Needed/); assert.doesNotMatch(await s.text(), /Note 1\s+Needed/);
  const go = s.frame.getByRole("button", { name: "Save", exact: true }), part = s.frame.getByLabel("Part number", { exact: true }), inSight = async (l) => { const b = await l.boundingBox(); return b.y >= 0 && b.y + b.height <= 860; };
  await go.scrollIntoViewIfNeeded(); await s.p.mouse.wheel(0, 3000); await wait(800); assert.equal(await inSight(part), false, "the box is far above the button"); await go.click();
  await s.sees(/Part number\s+Needed\s+Fill this in\./); assert.match(await s.text(), /Bench\s+Needed[^]*Pick one\./); assert.ok(await s.until(() => inSight(part)), "they are taken to it"); assert.ok(await part.evaluate((e) => document.activeElement === e));
  await wait(900); await s.p.keyboard.type("AX-9"); assert.doesNotMatch(await s.text(), /Fill this in\./); await s.frame.getByLabel("Bench", { exact: true }).selectOption("B");
  // Chrome takes no press in a frame that moved in the last half second: scrolled there first, as a person does
  await go.scrollIntoViewIfNeeded(); await wait(900); await go.click(); await s.sees(/kept AX-9 on B/);
  // code of the piece can't move the page with it: nobody pressed
  await s.p.evaluate(() => scrollTo(0, 9999)); await wait(1800); const top = await s.p.evaluate(() => scrollY); assert.ok(top > 100); await s.frame.locator("#f").evaluate((f) => f.querySelector("input").dispatchEvent(new CustomEvent("k-need", { bubbles: true }))); await wait(400); assert.equal(await s.p.evaluate(() => scrollY), top); await s.close();
});

test("a rule that asks first is asked by the page, after a press alone, and one that refuses refuses; the owner reads both before Turn it on", async () => {
  const SAY = "A coil with no test sheet can't be cut from.", ASK = "Over 40 pounds isn't cut in one go.", T = (means) => ({ type: "text", means });
  const { pid } = await write({ name: "Slitting", does: "Keeps every cut.", adds: [{ id: "roll", name: "Roll", plural: "Rolls", means: "one roll", key: "roll", properties: { roll: T("its tag"), sheet_no: T("its test sheet") } }, { id: "slit", name: "Cut", plural: "Cuts", means: "one cut", key: "slit", links: { roll: "roll" }, properties: { slit: T("which cut"), roll: T("the roll it is from"), pounds: { type: "number", unit: "lb", means: "how much" } } }],
    changes: ["roll", "slit"].map((kind) => ({ kind, may: ["add", "edit", "remove"], roles: ["office"] })), open_to: ["office"], checks: [], rules: [{ kind: "slit", never: [{ property: "roll.sheet_no", op: "empty" }], say: SAY }, { kind: "slit", never: [{ property: "pounds", op: ">", value: 40 }], say: ASK, ask: ["office"] }] },
  { "index.html": "<main><p id=n></p><div id=go></div><p id=was></p></main>", "app.js": `const cut = (roll, pounds) => hub.save([{ do: "add", kind: "slit", values: { roll, pounds } }]), draw = async () => { document.querySelector("#n").textContent = (await hub.read({ kind: "slit" })).total + " cuts kept"; };
if (!(await hub.read({ kind: "roll" })).total) await hub.save([{ do: "add", kind: "roll", values: { roll: "R-1", sheet_no: "TS-1" } }, { do: "add", kind: "roll", values: { roll: "R-2" } }]);
const by = (words, roll, pounds) => kit.button(words, async () => { await cut(roll, pounds); await draw(); });
document.querySelector("#go").replaceChildren(by("Cut a bare one", "R-2", 5), by("Cut a big one", "R-1", 60), kit.button("Ask again and again", async () => { for (let i = 0; i < 3; i += 1) await cut("R-1", 70 + i).catch(() => {}); document.querySelector("#was").textContent = "asked three times"; await draw(); }));
await cut("R-1", 99).catch((err) => { document.querySelector("#was").textContent = "On opening: " + err.message; }); hub.changed(draw); await draw();` }), s = await screen(pid), asks = s.p.getByRole("dialog").filter({ hasText: "This asks first" }), press = (name) => s.frame.getByRole("button", { name, exact: true }).click();
  // nobody pressed for the one it tries as it opens: it is refused, and nothing is asked
  await s.sees(/On opening: Over 40 pounds isn't cut in one go\. It asks first, and nobody has said yes/); assert.equal(await asks.count(), 0); await s.sees(/0 cuts kept/);
  await press("Cut a bare one"); assert.ok(await s.until(async () => (await s.p.locator("[data-made]").innerText()).includes(SAY))); assert.equal(await asks.count(), 0);
  await press("Cut a big one"); await asks.waitFor(); assert.match(await asks.innerText(), /Over 40 pounds isn't cut in one go/); await asks.getByRole("button", { name: "Don't save it" }).click(); await s.sees(/0 cuts kept/);
  // no is an answer, and nothing that went wrong: it is said quietly, where "Kept." is
  assert.ok(await s.until(async () => (await s.said()) === "Nothing was saved."), await s.said()); assert.equal(await s.p.locator(".md-said.is-no").count(), 0);
  await press("Cut a big one"); await asks.getByRole("button", { name: "Save it all the same" }).click(); await s.sees(/1 cuts kept/);
  // one press is asked about once, whatever the code goes on to try
  await press("Ask again and again"); await asks.getByRole("button", { name: "Don't save it" }).click(); await s.sees(/asked three times/); assert.equal(await asks.count(), 0); await s.sees(/1 cuts kept/);
  await s.p.locator("[data-made]").getByRole("button", { name: "Turn it on" }).first().click(); const box = s.p.locator(".md-ask"); await box.waitFor(); const text = await box.innerText(); assert.match(text, /Rules Hubricon holds/); assert.ok([SAY, ASK].every((x) => text.includes(x.slice(0, -1))), text); assert.match(text, /asks first, and only you or/i);
  await s.close();
});

/** What stands in a picture at a place on it, as [red, green, blue], read in a page of its own. */
const inkAt = (p, src, x, y) => p.evaluate(async ([u, a, b]) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return [...g.getImageData(a, b, 1, 1).data].slice(0, 3); }, [src, x, y]);
test("what the check gives their Claude can be looked at: the screen at two widths, each sheet of paper, what a look opened, and what a role isn't shown is in no picture of theirs", async () => {
  const [m, f] = trucks("lorry_pix"), { pid, n } = await write({ ...m, looks: ["one is opened"] }, { ...f, "index.html": "<main><p id=who></p><div id=bar></div><canvas id=c width=100 height=100></canvas><input id=called><table id=t><thead><tr><th>Truck</th></tr></thead><tbody id=b></tbody></table></main>",
    "style.css": "body { margin: 0; } main { padding: 0; } #bar { position: absolute; top: 0; left: 0; width: 100%; height: 40px; background: rgb(200, 0, 0); } @media (max-width: 1300px) { #bar { background: rgb(0, 0, 200); } } #c { position: absolute; top: 50px; left: 0; } dialog { padding: 0; border: 0; width: 300px; height: 200px; background: rgb(0, 150, 0); }",
    "app.js": `const me = await hub.me(); document.querySelector("#who").textContent = "Seen by " + me.role; if (me.role !== "owner") document.querySelector("#bar").remove(); const g = document.querySelector("#c").getContext("2d"); g.fillStyle = "rgb(250, 200, 0)"; g.fillRect(0, 0, 100, 100);
document.querySelector("#b").replaceChildren(...Array.from({ length: 90 }, (_, i) => { const r = document.createElement("tr"); r.innerHTML = "<td>Lorry " + (i + 1) + "</td>"; return r; })); document.querySelector("main").append(kit.button("Open one", () => { const d = document.createElement("dialog"); d.textContent = "Lorry 4"; document.body.append(d); d.showModal(); }));`,
    "checks.js": `check("one is opened", async (t) => { await t.press("Open one"); t.sees("Lorry 4"); });` });
  const s = await screen(pid, { width: 1440, height: 900 }); await s.sees(/Seen by owner/); const report = await ran(pid, n), r = await app.built.run(app.id, pid, n); assert.ok(r.pictured); assert.equal("pictures" in r, false, "a run says that pictures came, and never holds them"); assert.equal(report.no, undefined);
  const got = await app.built.pictures(app.id, pid, n), of = (re) => got.find((x) => re.test(x.of)), at = (x, a, b) => inkAt(s.p, x.src, a, b), near = (a, b) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 12), JSON.stringify([a, b]));
  const wide = of(/1,440 px wide$/), slim = of(/1,280 px wide$/); assert.deepEqual(got.slice(0, 2), [wide, slim]); assert.equal(wide.width - slim.width, 160); near(await at(wide, 700, 40), [200, 0, 0]); near(await at(slim, 700, 40), [0, 0, 200]); near(await at(wide, 50, 100), [250, 200, 0]);
  const paper = got.filter((x) => /^on paper/.test(x.of)); assert.ok(paper.length > 1); assert.match(paper[0].of, new RegExp(`sheet 1 of ${paper.length}$`)); assert.ok(paper.every((x) => x.width === 816 && x.height === 1056)); assert.equal(new Set(paper.map((x) => x.src)).size, paper.length, "no sheet is another, and none is empty");
  near(await at(of(/when look 1 ended/), Math.round(wide.width / 2), 100), [0, 150, 0]); const them = of(/as warehouse sees it/); assert.ok(them); near(await at(them, 700, 40), [255, 255, 255]);
  assert.deepEqual(await app.built.pictures(app.id, pid, n), [], "handed over once, and gone"); await s.close();
});
