// The page around a piece of the owner's own software (docs/build/BUILDER.md, section 5), in real Chrome: what the owner sees while they try a
// draft, and what stands around one that is on. The pieces that mean harm are in built_frame.mjs.
//   npm run verify:frame
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { movedRows } from "../../lib/built/check.js";
import { checkedNow } from "../../lib/built/door.js";
import { filesFor } from "../../lib/built/sample.mjs";
import { ontologyOf } from "../../lib/ontology.js";
import { appOf, listen } from "../trial/serve.mjs";
import { openBrowser } from "./verify.mjs";

let app, server, url, browser, map, at = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
before(async () => { app = await appOf({ key: "ashgrove" }); ({ server, url } = await listen(app, 0)); url = url.replace(/\/$/, ""); map = ontologyOf(await app.store.inputs(app.id)); browser = await openBrowser(); });
after(async () => { await browser?.close(); server?.close(); });

/** The next version of a piece, or a new one, checked as software_write checks it. */
async function write(manifest, files, pid = null) {
  const f = filesFor(manifest, files), c = await checkedNow(app.built, app.id, pid, f, map); assert.deepEqual(c.say ?? [], []);
  const tried = await app.built.tried(app.id), { piece, version } = await app.built.addVersion(app.id, { moved: movedRows(tried, c.manifest).filter((e, i) => e !== tried[i]), piece: pid, manifest: c.manifest, files: f, at: new Date(Date.now() + (at += 1)).toISOString() });
  return { pid: piece.id, n: version.n };
}
/** Signed in as the owner, or as a role, with the piece on the screen. */
async function screen(pid, { as = null, width = 1280, height = 860 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } }), p = await ctx.newPage(); await p.goto(`${url}/${as ? `as/${as}` : ""}#business?piece=${pid}`);
  const frame = p.frameLocator(".md-box iframe"), until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(100)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
  return { p, frame, until, text: () => frame.locator("body").innerText({ timeout: 1500 }), around: () => p.locator("[data-made]").innerText(), said: () => p.locator(".md-said").innerText(), sees: async (re, ms) => { if (!await until(async () => re.test(await frame.locator("body").innerText({ timeout: 1500 })), ms)) assert.fail(`${re} isn't on the screen: ${await p.locator("[data-made]").innerText()}\n${await frame.locator("body").innerText({ timeout: 1500 }).catch(() => "(no frame)")}`); }, close: () => ctx.close() };
}
/** Trucks in a list, with a button that adds one: a piece of its own for each test, by what its kind is called. */
const trucks = (id) => [{ name: "Trucks", does: "Our own trucks.", adds: [{ id, name: "Truck", plural: "Trucks", means: "one of our own trucks", properties: { truck: { type: "text", means: "what we call it" } } }], changes: [{ kind: id, may: ["add"], roles: ["office", "warehouse"] }], open_to: ["office", "warehouse"] },
  { "index.html": "<main><p id=who></p><div id=list></div><div id=go></div></main>", "app.js": `const me = await hub.me(); document.querySelector("#who").textContent = "Seen by " + me.role;
async function load() { const { rows } = await hub.read({ kind: "${id}", sort: "truck" }); kit.table("#list", { rows, columns: [{ name: "Truck", of: "truck" }], empty: "No trucks yet." }); }
document.querySelector("#go").replaceChildren(kit.button("Add a truck", async () => { const { total } = await hub.read({ kind: "${id}" }); await hub.save([{ do: "add", kind: "${id}", values: { truck: "Lorry " + (total + 1) } }]); await load(); }));
hub.changed(load); await load();` }];

/** What software_check is told: the open screen is asked, through the store, and its answer waited for. */
async function ran(pid, n) { const turn = await app.built.ask(app.id, pid, n, new Date().toISOString()); for (const t = Date.now(); Date.now() - t < 45000; await wait(200)) { const r = await app.built.run(app.id, pid, n); if (r?.answered >= turn) return r.report; } assert.fail("the screen never answered"); }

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
  const { pid } = await write(...trucks("lorry_b")), s = await screen(pid);
  await s.sees(/Seen by owner/); assert.equal(await s.p.getByRole("button", { name: "Clear what I entered" }).isVisible(), false);
  await s.frame.getByRole("button", { name: "Add a truck" }).click(); await s.sees(/Lorry 1/); assert.ok(await s.until(async () => /Kept in this draft/.test(await s.said())));
  await s.p.locator(".md-as select").selectOption("warehouse"); await s.sees(/Seen by warehouse[^]*Lorry 1/);
  const v = await app.built.version(app.id, pid, 1), f = { ...v.files, "app.js": v.files["app.js"].replace("Seen by", "Now seen by") };
  await app.built.addVersion(app.id, { piece: pid, manifest: v.manifest, files: f, at: new Date().toISOString() });
  await s.sees(/Now seen by warehouse[^]*Lorry 1/); assert.match(await s.said(), /newer version/);
  await s.p.reload(); await s.sees(/Now seen by owner[^]*Lorry 1/);
  await s.p.getByRole("button", { name: "Turn it on" }).click(); assert.match(await s.p.locator(".md-ask").innerText(), /Keep the one thing you entered while trying it/);
  await s.p.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); assert.ok(await s.until(async () => /is on\. 1 thing you entered is kept/.test(await s.said())), await s.said()); await s.sees(/Lorry 1/);
  await s.close();
});

const STEPS = [{ name: "Jobs", does: "Where each job is.", adds: [{ id: "paint_job", name: "Job", plural: "Jobs", means: "one job", properties: { job: { type: "text", means: "which" }, step: { type: "text", means: "where it is", choices: ["Cut", "Painted"] }, due: { type: "date", means: "the day it is due" } } }], changes: [{ kind: "paint_job", may: ["add", "edit", "remove"], roles: ["office"] }], open_to: ["office", "warehouse"], today: [{ kind: "paint_job", when: [{ property: "due", op: "=", value: "today" }], title: "{job} is due" }], checks: ["draws what it saves", "a rule in words", "a mistake in the code", "many calls", "too slow"] },
  { "index.html": "<main><div id=go></div><div id=b></div></main>", "app.js": `async function load() { const { rows } = await hub.read({ kind: "paint_job", sort: "job" });
  kit.board("#b", { rows, step: "step", steps: ["Cut", "Painted"], card: (r) => ({ title: r.job }), onOpen: (r) => kit.open({ title: r.job, fill: (el) => kit.form(el, { fields: [{ id: "job", label: "Name", value: r.job }], onSave: async (v) => { if (v.job === "bug") return missing.thing; throw new Error("No renaming"); }, onRemove: async () => { throw new Error("It has been painted, so it stays"); } }) }),
    onMove: async (r, to) => { if (r.job === "Stuck") throw new Error("Stuck has no paint yet"); if (r.job === "Broken") return r.nothing.here; await hub.save([{ do: "edit", kind: "paint_job", key: r.key, values: { step: to } }]); await load(); } }); }
document.querySelector("#go").replaceChildren(kit.button("Add three", async () => { await hub.save(["Broken", "Fine", "Stuck"].map((job) => ({ do: "add", kind: "paint_job", values: { job, step: "Cut", due: "today" } }))); await load(); }));
hub.changed(load); await load();`, "checks.js": `check("draws what it saves", async (t) => { await hub.save([{ do: "add", kind: "paint_job", values: { job: "From the check", step: "Cut", due: "+2" } }]); t.sees("From the check"); });
check("a rule in words", async (t) => { await t.press("Add three"); await t.fill("Move Stuck to", "Painted"); t.sees("Stuck has no paint yet"); });
check("a mistake in the code", async (t) => { await t.press("Add three"); await t.fill("Move Broken to", "Painted"); });
check("many calls", async (t) => { for (let i = 0; i < 90; i += 1) await hub.read({ kind: "paint_job" }); });
check("too slow", async (t) => { await new Promise((r) => setTimeout(r, 11000)); });` }];
test("a rule thrown in a handler is said in its own words and the part goes back; a mistake in the code is said too, on the screen and to software_check", async () => {
  const { pid, n } = await write(...STEPS), s = await screen(pid), move = (job) => s.frame.getByLabel(`Move ${job} to`), says = async (re) => assert.ok(await s.until(async () => re.test(await s.said())), await s.said());
  await s.frame.getByRole("button", { name: "Add three" }).click(); await s.sees(/Stuck/); assert.ok(await s.until(async () => /What it will say on Today\s+Today\s*Broken is due/.test(await s.around())), await s.around());
  await move("Stuck").selectOption("Painted"); await says(/^Stuck has no paint yet$/); assert.equal(await move("Stuck").inputValue(), "Cut");
  await move("Broken").selectOption("Painted"); await says(/Its code stopped at something: .*app\.js line 3/); assert.equal(await move("Broken").inputValue(), "Cut");
  await move("Fine").selectOption("Painted"); await says(/Kept in this draft/);
  await s.frame.getByRole("button", { name: "Fine" }).click(); await s.frame.getByRole("button", { name: "Remove" }).click(); await says(/^It has been painted, so it stays$/);
  await s.frame.getByRole("button", { name: "Save" }).click(); await s.sees(/No renaming/);
  await s.frame.getByLabel("Name").fill("bug"); await s.frame.getByRole("button", { name: "Save" }).click(); await s.sees(/Something in this went wrong/); await says(/missing is not defined/);
  const r = await ran(pid, n), of = (name) => r.checks.find((k) => k.name === name);
  assert.equal(of("draws what it saves").ok, true, JSON.stringify(of("draws what it saves"))); assert.match(of("draws what it saves").drawn, /From the check/); assert.deepEqual(of("draws what it saves").today.map((x) => x.says), ["From the check is due"]);
  assert.equal(of("a rule in words").ok, true); assert.deepEqual(of("a rule in words").refused, ["Stuck has no paint yet"]); assert.deepEqual(of("a rule in words").errors, []);
  assert.match(of("a mistake in the code").errors.join(), /app\.js line 3/); assert.equal(of("many calls").ok, true, of("many calls").said);
  assert.equal(of("too slow").ok, null); assert.match(of("too slow").said, /wasn't done after 10 seconds/);
  assert.deepEqual(r.roles.map((x) => x.role), ["office", "warehouse"]); assert.match(r.roles[1].drawn ?? "late", /Fine|late/); assert.match(r.drawn, /Fine/); assert.equal(r.today.length, 3);
  assert.equal((await app.built.tried(app.id)).filter((e) => e.kind === "paint_job").length, 3, "a check leaves nothing in the draft"); await s.close();
});

test("while one is on: a newer version is said, and one taken out says so, with the way back", async () => {
  const { pid, n } = await write(...trucks("lorry_c")), s = await screen(pid), press = (name) => s.p.locator("[data-made]").getByRole("button", { name }).first().click(), says = async (re, ms) => assert.ok(await s.until(async () => re.test(await s.around()), ms), await s.around());
  await s.sees(/Seen by owner/); await s.frame.getByRole("button", { name: "Add a truck" }).click(); await s.sees(/Lorry 1/);
  await press("Turn it on"); await s.p.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); await says(/is on\./); await s.sees(/Lorry 1/);
  await s.p.reload(); await s.sees(/Lorry 1/); await wait(500);
  const v = await app.built.version(app.id, pid, n); await app.built.addVersion(app.id, { piece: pid, manifest: v.manifest, files: v.files, at: new Date().toISOString() });
  await says(/Your Claude wrote a newer version/, 8000);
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
