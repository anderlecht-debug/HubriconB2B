// The owner's own software as it is on the live site, in real Chrome: opened by the owner alone (lib/built/alone.js), checked from whichever page of
// Hubricon they have open, and asked for in Hubris. Pictures: .cache/built-alone/ (out of git). What stands around a piece that staff may open too is in built_screen.mjs.
//   npm run verify:frame
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { newStore } from "../trial/built_stores.mjs";
import { assistant } from "../trial/connector.mjs";
import { appOf, listen } from "../trial/serve.mjs";
import { openBrowser } from "./verify.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
let app, server, url, browser, ai; const wait = (ms) => new Promise((r) => setTimeout(r, ms)), SHOTS = join(root, ".cache/built-alone"); mkdirSync(SHOTS, { recursive: true });
before(async () => { app = await appOf({ key: "ashgrove", built: newStore({ sharing: false }) }); ({ server, url } = await listen(app, 0)); url = url.replace(/\/$/, ""); ai = assistant(await app.connect(url)); await ai.start(); browser = await openBrowser(); });
after(async () => { await browser?.close(); server?.close(); });
const page = async (hash) => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(); await p.goto(`${url}/${hash}`); return { p, frame: p.frameLocator(".md-box iframe"), shot: async (name) => { await wait(400); await p.screenshot({ path: `${SHOTS}/${name}.png` }); }, text: () => p.locator(".ow-main").innerText(), until: async (fn, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(150)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; }, close: () => ctx.close() }; };
const STAFF = /\bstaff\b|who can open|who may|who sees|who hears|anybody|everybody|nobody|office|warehouse|\bsales\b(?! )|manager|see it as|costs or prices|is this money|role\b/i;
const SERVICE = (id) => ({ "manifest.json": JSON.stringify({ name: "Van services", does: "Keeps when each van is serviced, and what it cost.", adds: [{ id, name: "Service", plural: "Services", means: "one service of one van", key: id, properties: { [id]: { type: "text", means: "which van" }, due: { type: "date", means: "the day it is due" }, cost: { type: "number", unit: "$", means: "what it cost us" }, rate: { type: "number", unit: "per visit", means: "the rate" } } }], reads: { item: ["item", "last_cost_usd"] }, changes: [{ kind: id, may: ["add", "edit", "remove"] }],
  reminders: [{ kind: id, before: 7, date: "due", says: "Book it" }], checks: ["a van can be put in"] }),
  "index.html": "<main><div id=form></div><div id=list></div></main>", "app.js": `async function load() { const { rows } = await hub.read({ kind: "${id}", sort: "due" }); kit.table("#list", { rows, columns: [{ name: "Van", of: "${id}" }, { name: "Due", of: "due", type: "date" }, { name: "Cost", of: "cost", type: "money" }], empty: "No vans yet." }); }
kit.form("#form", { fields: [{ id: "${id}", label: "Van", required: true }, { id: "due", label: "Due", type: "date" }, { id: "cost", label: "Cost", type: "money" }], save: "Put it in", onSave: async (values) => { await hub.save([{ do: "add", kind: "${id}", values }]); await load(); } });
hub.changed(load); await load();`, "checks.js": `check("a van can be put in", async (t) => { await t.fill("Van", "Van 1"); await t.press("Put it in"); await t.still(); const { rows } = await hub.read({ kind: "${id}" }); t.is(rows.map((r) => r.${id}), ["Van 1"], "vans"); });` });

test("from Hubris to software that is on: typed, given to their Claude, checked while they stay on that page, tried, turned on and shown as built, with no word of staff or lists", async () => {
  const s = await page("#built"); await s.p.locator("[data-gap-words]").fill("Keep track of when each van is due for a service and what it cost"); await s.shot("01-build-typed"); await s.p.getByRole("button", { name: "Build it", exact: true }).first().click();
  await s.p.locator("[data-give]").waitFor(); assert.doesNotMatch(await s.p.locator("[data-give]").innerText(), /\blist/i); await s.shot("02-give-it-to-your-claude"); await s.p.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.copied = t; }; });
  await s.p.getByRole("button", { name: "Copy your request" }).click(); assert.ok(await s.until(async () => /Copied\. Paste it to your LLM/.test(await s.text()))); const copied = await s.p.evaluate(() => window.copied), id = /request ([0-9a-f]+)\)/.exec(copied)[1]; assert.match(copied, /^Build this for me in Hubricon:\n\nKeep track of when each van/);
  const wrote = await ai.use("software_write", { files: SERVICE("van_service"), asked: "Keep track of when each van is due for a service and what it cost", request: id }), piece = /piece (p\d+)/.exec(wrote.says)[1]; assert.ok(wrote.ok, wrote.says);
  assert.ok(await s.until(async () => /Your LLM wrote it\. Open it/.test(await s.text()), 15000), await s.text()); await s.shot("03-written");
  // the check runs from this page, though no piece is on it, and nothing of it shows
  const checked = await ai.use("software_check", { piece }); assert.match(checked.says, /FINISHED, as far as/, checked.says); assert.match(checked.says, /passed/); assert.doesNotMatch(checked.says, /NOBODY HAS SEEN/); assert.equal(await s.p.locator("[data-give]").count(), 1);
  await s.p.getByRole("link", { name: "Open it" }).click(); await s.frame.getByText("No vans yet.").waitFor(); assert.doesNotMatch(await s.text(), STAFF); await s.shot("04-draft");
  await s.frame.getByLabel("Van").pressSequentially("Van 7"); await s.frame.getByLabel("Due").fill("2027-02-01"); await s.frame.getByRole("button", { name: "Put it in" }).click(); await s.frame.getByRole("cell", { name: "Van 7" }).waitFor();
  await s.p.getByRole("button", { name: "Turn it on" }).click(); const ask = s.p.locator(".md-ask"); await ask.waitFor(); await s.shot("05-turn-it-on"); const said = await ask.innerText(); assert.doesNotMatch(said, STAFF); assert.match(said, /Remind me of this/); await ask.getByRole("button", { name: "Turn it on" }).click();
  assert.ok(await s.until(async () => /Van services is on/.test(await s.text())), await s.text()); assert.doesNotMatch(await s.text(), STAFF); await s.p.locator(".md-reminds summary").click(); await s.p.locator("details.md-by > summary").click(); assert.match(await s.p.locator(".md-req").innerText(), /You asked for this in Hubris:\s+[“"]Keep track of when each van/); const opened = await s.p.locator("details.md-by").innerText(); await s.shot("06-on"); assert.doesNotMatch(opened.replaceAll("sales.csv", ""), STAFF, "a file of theirs is called sales.csv"); await s.p.locator("details.md-by > summary").click(); assert.doesNotMatch(await s.text(), STAFF);
  // what they say next has its own screen, and the one that is built is not handed over beside it
  await s.p.goto(`${url}/#built`); await s.p.locator("[data-gap-words]").fill("Which van went out with whose tools in it"); await s.p.locator("[data-gap-form] button[type=submit]").click(); await s.p.locator("[data-near-screen] [data-give]").waitFor(); await wait(300); await s.shot("07-the-next-one"); assert.equal(await s.p.locator("[data-give]").count(), 1);
  await s.p.goto(`${url}/#built`); await s.p.reload(); const row = s.p.locator("[data-built-row]", { hasText: "Keep track of when each van" }); await row.waitFor(); assert.equal(await row.getAttribute("data-state"), "on"); await s.shot("07-build-shows-it"); await row.getByRole("link").first().click(); await s.frame.getByRole("cell", { name: "Van 7" }).waitFor(); await s.close();
});
test("a check of the next version runs while the one that is on is open, and what is half typed in it stays", async () => {
  const [{ id: piece }] = await app.built.pieces(app.id), s = await page(`#business?piece=${piece}`); await s.frame.getByRole("cell", { name: "Van 7" }).waitFor(); await s.frame.getByLabel("Van").pressSequentially("Half typ");
  assert.ok((await ai.use("software_write", { piece, edits: [{ file: "app.js", old: "Put it in", new: "Add it" }, { file: "checks.js", old: "Put it in", new: "Add it" }] })).ok);
  const checked = await ai.use("software_check", { piece }); assert.match(checked.says, /FINISHED, as far as/, checked.says); assert.equal(await s.frame.getByLabel("Van").inputValue(), "Half typ"); assert.match(await s.text(), /Take it out/); assert.doesNotMatch(await s.text(), /can't run beside/);
  // and with another piece open, and from Today
  const other = /piece (p\d+)/.exec((await ai.use("software_write", { files: SERVICE("lift_service") })).says)[1]; assert.match((await ai.use("software_check", { piece: other })).says, /FINISHED, as far as/); await s.p.goto(`${url}/#home`); await wait(500);
  assert.match((await ai.use("software_check", { piece: other })).says, /FINISHED, as far as/); await s.close();
});
test("Today says a reminder is stopped, never who hears it, and a spreadsheet is a press away from Hubris", async () => {
  const [{ id: piece }] = await app.built.pieces(app.id), s = await page(`#business?piece=${piece}`); await s.p.locator(".md-reminds summary").click(); await s.p.getByLabel("Remind me of this").uncheck(); await s.p.locator(".md-reminds").getByRole("button", { name: "Save" }).click(); assert.ok(await s.until(async () => /Saved\./.test(await s.text())));
  await s.p.goto(`${url}/#built`); await s.p.getByRole("link", { name: /Start from a spreadsheet/ }).click(); assert.ok(await s.until(async () => /Waiting for your LLM to write it/.test(await s.text())));   await s.p.locator(".md-take textarea").evaluate((el) => { const d = new DataTransfer(); d.setData("text/plain", "Job\tCustomer\tHours\nJ-1\tAshby\t40\nJ-2\tBirch\t38.5\nJ-3\tCole\t25\nTotal\t\t116\n"); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); });
  assert.ok(await s.until(async () => /Line 5 says 116 under Hours\. The lines above it come to 103\.5\./.test(await s.text())), await s.text()); assert.match((await ai.use("software_sheets", {})).says, /line 5 says 116 under "Hours", and the lines above it come to 103\.5/);
  await s.p.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.copied = t; }; }); await s.p.getByRole("button", { name: "Copy your request" }).click(); assert.ok(await s.until(async () => /Copied\. Paste it to your LLM/.test(await s.text()))); assert.match(await s.p.evaluate(() => window.copied), /^Build software for me in Hubricon from the spreadsheet I put there: What you pasted\./);
  await s.shot("08-start-from-a-spreadsheet"); await s.close();
});
test("a page rests while nothing is being built, and looks often again once something is", async () => {
  const [{ id: piece }] = await app.built.pieces(app.id), s = await page("#built"); let looks = 0, soon = false;
  await s.p.route("**/api/owner", async (route) => { const made = route.request().method() === "POST" && route.request().postDataJSON()?.made; if (made?.do !== "look") return route.continue(); looks += 1; await route.fulfill({ json: { piece: made.piece || null, draft: null, on: 1, run: null, ran: 0, soon } }); });
  await s.p.goto(`${url}/#business?piece=${piece}`); await s.frame.getByRole("cell", { name: "Van 7" }).waitFor(); await wait(3000); looks = 0; await wait(7000); assert.ok(looks <= 1, `${looks} looks in seven seconds at rest`);
  looks = 0; await s.p.evaluate(() => { dispatchEvent(new Event("focus")); dispatchEvent(new Event("focus")); }); await wait(1500); assert.equal(looks, 1, "back from another window: it looks at once, and once");
  soon = true; await s.p.reload(); await s.frame.getByRole("cell", { name: "Van 7" }).waitFor(); assert.ok(await s.until(async () => looks >= 1, 6000), "a page just opened looks soon after"); looks = 0; await wait(7000); assert.ok(looks >= 3, `${looks} looks in seven seconds while something is built`); await s.close();
});
test("every check runs in Chrome as an owner has it, which slows a frame that stands outside the window", async () => {
  const names = Array.from({ length: 6 }, (_, i) => `van ${i + 1} is put in and seen`), files = SERVICE("crane_service"), theirs = await openBrowser({ slows: true });
  files["manifest.json"] = JSON.stringify({ ...JSON.parse(files["manifest.json"]), checks: names });
  files["checks.js"] = names.map((n, i) => `check("${n}", async (t) => { for (const v of ["A", "B", "C"]) { await t.fill("Van", "Van ${i + 1}" + v); await t.press("Put it in"); } t.is((await hub.read({ kind: "crane_service" })).rows.length, 3, "vans"); t.sees("Van ${i + 1}C"); });`).join("\n");
  try {
    const p = await (await theirs.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await p.goto(`${url}/#built`); await wait(1500);
    const { says } = await ai.use("software_check", { piece: /piece (p\d+)/.exec((await ai.use("software_write", { files })).says)[1] });
    assert.match(says, /\nFINISHED, as far as a run can tell: nothing broke and every check ran/, says); assert.match(says, /6 of 6 passed/); assert.doesNotMatch(says, /What took longest/);
    // it stands within the window and is never seen or pressed
    const at = await p.evaluate(() => { const a = document.querySelector(".md-aside"), r = a.getBoundingClientRect(), c = getComputedStyle(a); return [r.left, r.top, c.visibility, c.pointerEvents, document.elementFromPoint(300, 300).closest(".md-aside") === null, document.documentElement.scrollWidth <= innerWidth]; }); assert.deepEqual(at, [0, 0, "hidden", "none", true, true]);
  } finally { await theirs.close(); }
});
