/**
 * Software the owner's own Claude writes (docs/build/BUILDER.md), from the connector's calls to somebody working in it: journeys in the shape
 * journeys.mjs says. The pieces that mean harm are in built_frame.mjs.
 */
import { EXAMPLES } from "../../lib/mcp/build_guide.js";
import { assistant } from "../trial/connector.mjs";
import { readFile } from "../../lib/formats.js";
import { pdfPages } from "./pdf_text.mjs";
import { STOP_FILES, dayBook, nextBook, stopBook } from "./stop_sheet.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Contracts and what is out at customers, with a reminder on each: nothing invented here is anybody's. */
const REMIND_FILES = {
  "manifest.json": JSON.stringify({ name: "Contracts and racks", does: "Keeps when each contract ends, and which racks are out.",
    adds: [{ id: "lease", name: "Contract", plural: "Contracts", means: "a contract we signed", key: "lease", properties: { lease: { type: "text", means: "which one" }, ends: { type: "date", means: "its last day" }, handled: { type: "date", means: "the day it was dealt with" } } },
      { id: "rack", name: "Rack", plural: "Racks", means: "racks sent out", key: "rack", links: { customer: "customer" }, properties: { rack: { type: "text", means: "which" }, customer: { type: "text", means: "who has them" }, pallets: { type: "number", unit: "pallets", means: "how many" } } }],
    reads: { customer: ["account"] }, changes: ["lease", "rack"].map((kind) => ({ kind, may: ["add", "edit"], roles: ["office", "warehouse"] })), open_to: ["office", "warehouse"],
    reminders: [{ kind: "lease", before: 60, date: "ends", done: "handled", says: "Call about {lease}", to: ["owner", "warehouse"] }, { kind: "rack", over: 40, sum: "pallets", by: "customer" }] }),
  "index.html": "<main><div id=\"acts\" class=\"k-acts\"></div><div id=\"all\"></div></main>",
  "app.js": `async function load() { const c = await hub.read({ kind: "lease", sort: "ends" }); kit.table("#all", { rows: c.rows, columns: [{ name: "Contract", of: "lease" }, { name: "Ends", of: "ends", type: "date" }, { name: "Dealt with", of: "handled", type: "date" }], empty: "No contracts yet." }); }
document.querySelector("#acts").replaceChildren(kit.button("Add a contract", () => { const side = kit.open({ title: "A contract", fill: (el) => kit.form(el, { fields: [{ id: "lease", label: "Which one", required: true }, { id: "ends", label: "Its last day", type: "date" }], onSave: async (values) => { await hub.save([{ do: "add", kind: "lease", values }]); side.close(); await load(); } }) }); }, { main: true }));
hub.changed(load); await load();`,
};

/** Turn it on is in sight at both sizes without scrolling, however much there is to read over it: that scrolls in its own part. */
async function onInSight(page, check, shot, name) {
  for (const [width, height] of [[1280, 800], [1440, 900]]) {
    await page.setViewportSize({ width, height }); await wait(300);
    const is = await page.evaluate(() => { const ask = document.querySelector(".md-ask"), b = [...ask.querySelectorAll(":scope > .md-acts button")].find((x) => x.textContent === "Turn it on"), r = b.getBoundingClientRect(), on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), h = ask.querySelector("h2").getBoundingClientRect(), long = ask.querySelector(".md-in"); return { seen: r.top >= 0 && r.bottom <= innerHeight && (on === b || b.contains(on)), title: h.top >= 40 && h.bottom <= innerHeight, reads: long.scrollHeight <= long.clientHeight + 1 || getComputedStyle(long).overflowY === "auto" }; });
    check(`Turn it on is in sight at ${width}x${height}, with what it is for over it`, is.seen && is.title && is.reads, JSON.stringify(is)); await shot(`${name}-${width}`);
  }
}
export const MADE = [
  {
    surface: "app", name: "own-software", says: "the owner's own Claude writes a delivery planner; it opens by itself, the owner tries it, turns it on, works in it, undoes, takes it out and puts it back, and the warehouse works in it too",
    widths: ["desktop"], world: { builder: true, sharing: true },
    async go({ page, url, world, check, shot }) {
      const ai = assistant(await world.app.connect(url)), said = () => page.locator(".md-said").innerText(), frame = page.frameLocator(".md-box iframe"), text = () => frame.locator("body").innerText();
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const press = (name) => page.locator(".md-top").getByRole("button", { name }).click();
      await ai.start();
      await page.goto(`${url}/#business?piece=new`, { waitUntil: "load" });
      await page.getByText("Waiting for your LLM to write it").waitFor(); await wait(2500);
      const wrote = await ai.use("software_write", { files: EXAMPLES.deliveries });
      check("the connector took it as a draft", wrote.ok && /version 1/.test(wrote.says), wrote.says);
      check("it opened by itself on the waiting screen", await until(async () => /Plan a drop/.test(await text())), await page.locator("[data-made]").innerText());
      const ran = await ai.use("software_check", { piece: "p1" });
      check("Claude is told it ran, and that its check passed", ran.ok && /Nothing went wrong/.test(ran.says) && /passed: a drop can be planned/.test(ran.says), ran.says);
      const truck = async (name) => { await frame.getByRole("button", { name: "Add a truck" }).click(); await frame.getByLabel("What you call it").fill(name); await frame.getByRole("button", { name: "Save" }).click(); };
      await truck("Tried truck");
      check("what is entered in a draft is on it, and said to be the draft's", await until(async () => /Tried truck/.test(await text()) && /Kept in this draft/.test(await said())), await said());
      await page.reload({ waitUntil: "load" }); check("and is there after a reload", await until(async () => /Tried truck/.test(await text())), await text());
      await press("Turn it on");
      const asks = await page.locator(".md-ask").innerText(); await shot("ask");
      await onInSight(page, check, shot, "ask");
      check("before it goes on, the owner reads what it reads, keeps and changes, and who opens it", ["Reads", "Keeps", "Can change", "Who can open it", "How your LLM describes it", "Hubricon hasn't checked that.", "Keep 1 thing you entered"].every((w) => asks.includes(w)), asks);
      await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click();
      check("it is on", await until(async () => /Deliveries is on/.test(await said())), await page.locator("[data-made]").innerText());
      check("what they entered while trying is kept, as they left ticked", await until(async () => /Tried truck/.test(await text())), await text());
      await truck("Blue truck");
      check("what is entered now is kept", await until(async () => /Blue truck/.test(await text()) && /Kept/.test(await said())), await said());
      await page.locator(".md-said").getByRole("button", { name: "Undo" }).click();
      check("Undo takes it back, on the screen too", await until(async () => /Undone/.test(await said()) && !/Blue truck/.test(await text())), await text());
      await truck("Blue truck"); await until(async () => /Blue truck/.test(await text()));
      await page.reload({ waitUntil: "load" });
      // nothing is said yet on a page just opened: when something is kept, what they work in stays where it was
      { const top = () => page.locator(".md-box").evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY)); await until(async () => /Blue truck/.test(await text())); const before = await top(), quiet = (await said()).trim(); await truck("Green truck"); await until(async () => /Kept/.test(await said())); check("the software stays where it is when something is kept", quiet === "" && (await top()) === before, `${quiet} ${before} ${await top()}`); await page.locator(".md-said").getByRole("button", { name: "Undo" }).click(); await until(async () => /Undone/.test(await said())); await page.reload({ waitUntil: "load" }); }
      check("a new visit finds it", await until(async () => /Blue truck/.test(await text())), "");
      await page.setViewportSize({ width: 1280, height: 860 }); await wait(400); await shot("on-1280"); await page.setViewportSize({ width: 1440, height: 900 }); await shot("on");
      // a change of it, asked for on its own screen: every word goes to their LLM, and the piece is not drawn again under it
      const WANT = `The button should say Put in a drop. ${"The drivers read it from the yard, so keep it plain. ".repeat(12)}Never show a drop that was called off`;
      await press("Ask for a change"); await page.getByLabel("What should change in Deliveries?").fill(WANT); await shot("change");
      await page.locator(".md-change").getByRole("button", { name: "Build it" }).click();
      const copy = page.locator(".md-change [data-mcp-copy]"); await copy.waitFor(); const given = await copy.getAttribute("data-mcp-copy"), request = /Hubricon request ([^)]+)\)/.exec(given)?.[1]; await shot("change-given");
      check("what should change goes to their LLM whole, with the name of what it is a change of", given.includes(`Change Deliveries: ${WANT}`) && Boolean(request), given);
      check("and what is running stays as it was", /Blue truck/.test(await text()), await text());
      await page.locator(".md-change").getByRole("button", { name: "Done" }).click();
      check("the box closes", (await page.locator(".md-change").count()) === 0, "still there");
      // a newer version, on, then the one before put back
      const again = await ai.use("software_write", { piece: "p1", version: 1, request, edits: [{ file: "app.js", old: "\"Plan a drop\"", new: "\"Put in a drop\"" }, { file: "checks.js", old: "\"Plan a drop\"", new: "\"Put in a drop\"" }] });
      check("Claude writes a second version", again.ok && /version 2/.test(again.says), again.says);
      check("the owner is told, and the one that is on stays as it is", await until(async () => /wrote a newer version/.test(await said())) && /Plan a drop/.test(await text()), await said());
      await page.locator("[data-made]").getByRole("link", { name: /Try/ }).first().click();
      check("the newer one opens beside it", await until(async () => /Put in a drop/.test(await text())), await text());
      await press("Turn it on"); await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); await until(async () => /is on/.test(await said()));
      check("on, with what was entered still there", await until(async () => /Put in a drop/.test(await text()) && /Blue truck/.test(await text())), await text());
      await press("Put the last version back"); const back = page.locator(".md-ask"); await back.waitFor();
      check("what goes with it is said first, and nothing has changed yet", /Put the last version back\?/.test(await back.innerText()) && /What was entered is kept/.test(await back.innerText()) && /Put in a drop/.test(await text()), await back.innerText());
      await back.getByRole("button", { name: "Put it back" }).click();
      check("the version before is back, with what was entered", await until(async () => /Plan a drop/.test(await text()) && /Blue truck/.test(await text())), await text());
      await press("Take it out");
      check("taken out", await until(async () => /is out/.test(await page.locator("[data-made]").innerText())), await page.locator("[data-made]").innerText()); await shot("out");
      check("and says what became of what was entered", /What was entered in it is kept/.test(await page.locator("[data-made]").innerText()), "");
      await page.locator("[data-made]").getByRole("button", { name: "Put it back" }).click();
      check("put back, with what was entered", await until(async () => /Blue truck/.test(await text())), await page.locator("[data-made]").innerText());
      // taken out while it was still asking for its lines: what it is refused then is no news to the owner, who sees only what they did
      await page.route("**/api/owner", async (r) => { const b = r.request().postData() ?? ""; if (/"do":"read"/.test(b)) { await wait(400); return r.continue(); } if (/"do":"out"/.test(b)) { const res = await r.fetch(); await wait(900); return r.fulfill({ response: res }); } return r.continue(); });
      await page.reload({ waitUntil: "load" }); await page.evaluate(() => { window.saw = []; new MutationObserver(() => { const t = document.querySelector(".md-said")?.innerText ?? ""; if (t && window.saw.at(-1) !== t) window.saw.push(t); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
      const refused = page.waitForResponse((r) => r.status() === 409, { timeout: 5000 }).then(() => true, () => false); await press("Take it out"); await until(async () => /is out/.test(await page.locator("[data-made]").innerText())); const saw = await page.evaluate(() => window.saw);
      check("taken out while it was still opening, nothing speaks of a newer version or of a fault", await refused && !saw.some((t) => /There is a newer version|Another version|went wrong/.test(t)), `refused ${await refused}: ${saw.join(" / ")}`);
      await page.unroute("**/api/owner"); await page.locator("[data-made]").getByRole("button", { name: "Put it back" }).click(); await until(async () => /Blue truck/.test(await text()));
      // somebody on the team
      await page.goto(`${url}/as/warehouse#business?piece=p1`, { waitUntil: "load" });
      check("the warehouse opens it, with nothing that is the owner's to press", await until(async () => /Blue truck/.test(await text())) && !(await page.locator(".md-top").innerText()).match(/Turn|Take|Put/), await page.locator(".md-top").innerText());
      await shot("warehouse");
      check("and a draft is not theirs to open", (await page.evaluate(() => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: { do: "read", piece: "p1", n: 2, asks: [{ kind: "truck" }] } }) }).then(async (r) => [r.status, Object.keys(await r.json()).sort().join()]))).join(" ") === "409 code,say", "");
    },
    allow: [/40[49] \/api\/owner/, /status of 40[49]/, /^uncaught: There is a newer version\. It opens in a moment\.$/],   // the last: its own code, refused as it was taken out
  },
  {
    surface: "app", name: "own-request-out-and-back", says: "the owner takes a request out of Hubris with the mouse, is asked first, undoes it at once, and after a reload; a manager is shown none of the owner's and can't take one out by any way; and who wrote a piece goes by the name it signed in with",
    widths: ["desktop"], world: { builder: true },
    async go({ page, url, world, check, shot }) {
      const WORDS = "Write down when each truck was washed and by whom", row = page.locator("[data-missing] [data-gap-row], [data-built-row]").filter({ hasText: WORDS }), told = () => page.locator("[data-yours-said]").first().innerText(), asked = []; let yes = false;
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      page.on("dialog", async (d) => { asked.push(d.message()); await (yes ? d.accept() : d.dismiss()); });
      const stands = () => until(async () => (await row.count()) === 1 && /You said it on/.test(await row.innerText()) && (await row.locator("[data-gap-build]").count()) === 1 && (await row.getByRole("button", { name: "Take it out" }).count()) === 1), post = (gap) => page.evaluate((g) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gap: g }) }).then(async (r) => ({ status: r.status, ...(await r.json()) })), gap);
      await page.goto(`${url}/#built`, { waitUntil: "load" }); const { open } = await post({ do: "say", words: WORDS }), id = new URLSearchParams(open.split("?")[1]).get("build").slice(4);
      await page.reload(); check("what they asked for stands under what is missing, with Build it", await stands(), await page.locator(".ow-main").innerText());
      await row.getByRole("button", { name: "Take it out" }).click(); await wait(400); check("asked first, and a no leaves it", asked.length === 1 && await stands(), asked.join(" "));
      yes = true; await row.getByRole("button", { name: "Take it out" }).click();
      check("gone, with Undo beside what is said", await until(async () => /Taken out of Hubris\./.test(await told()) && (await page.getByRole("button", { name: "Undo" }).count()) === 1), await told()); await shot("taken-out");
      await page.getByRole("button", { name: "Undo" }).click(); check("Undo puts it back at once", await until(async () => /back in Hubris/.test(await told())) && await stands(), await told());
      await row.getByRole("button", { name: "Take it out" }).click(); await until(async () => /Taken out/.test(await told())); await page.reload();
      check("after a reload it waits as taken out", await until(async () => /You took it out on/.test(await row.innerText()) && /Taken out/.test(await row.innerText())), await row.innerText()); await shot("after-a-reload");
      await row.getByRole("button", { name: "Put it back" }).click(); check("and one press puts it back", await stands(), await row.innerText());
      const ai = assistant(await world.app.connect(url)); await ai.start(); await ai.use("software_write", { files: STOP_FILES });
      const by = () => page.locator(".md-by").first().innerText(); await page.goto(`${url}/#business?piece=p1`, { waitUntil: "load" }); check("a key made by hand says nothing of who wrote it", await until(async () => /^Your LLM wrote this/.test(await by())), await by());
      const real = world.app.store.llmApp; world.app.store.llmApp = async () => "Claude"; await page.reload(); check("one that signed in is called by its name", await until(async () => /^Claude wrote this/.test(await by())), await by()); await shot("claude-wrote-this"); world.app.store.llmApp = real;
      await page.goto(`${url}/as/manager`, { waitUntil: "load" }); await page.evaluate(() => { location.hash = "built"; }); await wait(1500);
      check("a manager is shown none of it", !(await page.locator(".ow-main").innerText()).includes(WORDS) && (await page.locator("[data-gap-drop], [data-gap-back]").count()) === 0, await page.locator(".ow-main").innerText()); await shot("manager");
      const r = await page.context().request.post(`${url}/api/owner`, { headers: { origin: url, "sec-fetch-site": "same-origin" }, data: { gap: { do: "drop", id } } }), no = { status: r.status(), ...(await r.json()) }; check("and can't take it out by asking the server", no.status === 403 && /only they can take it out/.test(no.say), JSON.stringify(no));
      await page.goto(`${url}/#built`, { waitUntil: "load" }); check("it still stands", await stands(), await page.locator(".ow-main").innerText());
    },
  },
  {
    surface: "app", name: "own-software-sheet", says: "the messy spreadsheet a dispatcher already keeps: put here first, the software written to fit it, brought into the draft, kept when it goes on, sent again without doubling, and taken back out",
    widths: ["desktop"], world: { builder: true, sharing: true },
    async go({ page, url, world, check, shot }) {
      const ai = assistant(await world.app.connect(url)), said = () => page.locator(".md-said").innerText(), frame = page.frameLocator(".md-box iframe"), text = () => frame.locator("body").innerText(), panel = page.locator(".md-sheet");
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const both = async (name) => { await shot(name); await page.setViewportSize({ width: 1280, height: 860 }); await wait(300); await shot(`${name}-1280`); await page.setViewportSize({ width: 1440, height: 900 }); };
      const xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", put = (name, buffer) => panel.locator("input[type=file]").setInputFiles({ name, mimeType: xlsx, buffer: Buffer.from(buffer) });
      const press = (name) => page.locator(".md-top").getByRole("button", { name }).click(), wide = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      await ai.start();
      await page.goto(`${url}/#business?piece=new`, { waitUntil: "load" });
      await page.getByRole("heading", { name: "A spreadsheet you already keep" }).waitFor(); await wait(2500);
      await put("Stops week 24.xlsx", stopBook());
      check("the sheet is there, with its lines counted", await until(async () => /Stops week 24\.xlsx/.test(await panel.locator(".md-handed").innerText())), await panel.innerText()); await both("handed");
      const shape = await ai.use("software_sheets");
      const odd = shape.says.split("\n").filter((l) => /^- line \d+, "/.test(l)), rest = shape.says.split("\n").filter((l) => !odd.includes(l)).join("\n");
      check("their Claude is told its headings, and of its lines only the boxes that say something odd", /Cust\./.test(rest) && /Ship date/.test(rest) && !/lot \d|Dock|Thistle|Corbin|when ready|a few/.test(rest) && odd.length === 9 && !/lot \d|Thistle|Corbin/.test(odd.join("\n")) && ["when ready", "a few", "Dock 4, ring first"].every((x) => odd.some((l) => l.includes(`"${x}"`))), shape.says);
      const wrote = await ai.use("software_write", { files: STOP_FILES }); check("the software is written", wrote.ok, wrote.says);
      check("the draft opens and says the sheet is waiting", await until(async () => /Stops week 24\.xlsx is here/.test(await page.locator(".md-sheets").innerText())), await page.locator("[data-made]").innerText());
      await until(async () => /No stops yet/.test(await text())); await both("waiting");
      await page.getByRole("button", { name: "Look at it" }).click();
      check("it says how many it would add, and that nothing is kept yet", await until(async () => /40 stops to add/.test(await panel.innerText()) && /Nothing is kept until you say so/.test(await panel.innerText())), await panel.innerText());
      const seen = await panel.innerText(); await both("look");
      for (const [what, re] of [["the day that can't be read", /"when ready"/], ["the count that can't be read", /"a few"/], ["the name nearly on the map", /"Corbin Machne"[^\n]*\n?[^]*Corbin Machine/], ["the total", /[Tt]otal/], ["the second table", /truck/i], ["the column with no heading, in its own words", /"Dock 4, ring first"/]]) check(`it says ${what}`, re.test(seen), seen.slice(-1500));
      check("nothing runs off the side", !(await wide()));
      await panel.getByLabel("Use the nearest name on my map for these").check(); await until(async () => !/Corbin Machne/.test(await panel.locator(".ws-table").first().innerText()));
      await panel.getByRole("button", { name: "Add 40 stops" }).click();
      check("they are in the draft, and said to be there only", await until(async () => /40 stops,/.test(await text()) && /in this draft only/.test(await said())), await said()); await both("tried");
      await press("Turn it on"); await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); await until(async () => /is on/.test(await said()));
      check("on, with what the sheet brought into the draft kept", await until(async () => /40 stops,/.test(await text())) && !(await page.locator(".md-sheets").innerText().catch(() => "")), await page.locator("[data-made]").innerText()); await both("kept");
      await page.reload({ waitUntil: "load" }); check("a new visit finds them", await until(async () => /40 stops,/.test(await text())), "");
      // the same sheet, then the sheet a day later
      await press("Bring in a spreadsheet"); await both("open"); await put("Stops week 24.xlsx", stopBook());
      check("the same sheet again has nothing to keep", await until(async () => /40 stops already here and the same/.test(await panel.innerText()) && /nothing here to keep/.test(await panel.innerText())), await panel.innerText());
      await panel.getByRole("button", { name: "Close" }).click(); await press("Bring in a spreadsheet"); await put("Stops week 24.xlsx", stopBook({ moved: true }));
      check("a day later: one more and one changed", await until(async () => /1 stop to add/.test(await panel.innerText()) && /1 stop already here with something different/.test(await panel.innerText())), await panel.innerText()); await both("again");
      check("what differs is shown ticked, and the one button says all that is ticked", (await panel.locator("li", { hasText: / from / }).getByRole("checkbox").first().isChecked()) && (await panel.getByRole("button", { name: "Add 1 stop and change 1", exact: true }).count()) === 1, await panel.innerText());
      await panel.getByRole("button", { name: "Add 1 stop and change 1" }).click(); check("both are in, and it says both", await until(async () => /41 stops,/.test(await text())) && /1 stop added, 1 stop changed\./.test(await said()), await said());
      await page.locator(".md-said").getByRole("button", { name: "Take it back out" }).click(); check("one press takes that sheet back out", await until(async () => /40 stops,/.test(await text())), await page.locator("[data-made]").innerText());
      await press("Bring in a spreadsheet"); await panel.getByRole("button", { name: "Take it back out" }).first().click();
      check("and the one before it", await until(async () => /No stops yet/.test(await text())), await page.locator("[data-made]").innerText()); await both("out");
      // pasted, with no headings
      await press("Bring in a spreadsheet"); await panel.locator("textarea").evaluate((el) => { const d = new DataTransfer(); d.setData("text/plain", "Thistle Machine\t6/8/2026\tShaft blanks\t4\nCorbin Machine\t6/9/2026\tSpacer plates\t6\n"); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); });
      check("lines pasted with no headings are read too", await until(async () => /2 stops to add|Which column is which/.test(await panel.innerText())), await panel.innerText()); await both("pasted");
      await page.goto(`${url}/as/warehouse#business?piece=p1`, { waitUntil: "load" }); await until(async () => /No stops yet/.test(await text()));
      check("somebody who may not add has no button for it", !/spreadsheet/i.test(await page.locator(".md-top").innerText()), await page.locator(".md-top").innerText());
    },
  },
  {
    surface: "app", name: "own-software-sheet-changed", says: "the sheet a day later, changed the way people change them: a line moved to another day is asked about, what was emptied, hidden, struck through or taken out is said, and only what the owner says is kept",
    widths: ["desktop"], world: { builder: true },
    async go({ page, url, world, check, shot }) {
      const ai = assistant(await world.app.connect(url)), frame = page.frameLocator(".md-box iframe"), text = () => frame.locator("body").innerText(), panel = page.locator(".md-sheet");
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const both = async (name) => { await shot(name); await page.setViewportSize({ width: 1280, height: 860 }); await wait(300); await shot(`${name}-1280`); await page.setViewportSize({ width: 1440, height: 900 }); }, wide = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      const put = async (buffer) => { await page.locator(".md-top").getByRole("button", { name: "Bring in a spreadsheet" }).click(); await panel.locator("input[type=file]").setInputFiles({ name: "Stops.xlsx", mimeType: "application/zip", buffer: Buffer.from(buffer) }); }, says = async (re) => until(async () => re.test(await panel.innerText())), tick = (label) => panel.getByLabel(label).click(); // some are drawn afresh under other words once ticked, which check() would wait for in vain
      await ai.start(); await ai.use("software_write", { files: STOP_FILES });
      await page.goto(`${url}/#business?piece=p1`, { waitUntil: "load" }); await until(async () => /No stops yet/.test(await text()));
      await put(dayBook()); await panel.getByRole("button", { name: "Add 6 stops" }).click(); check("the first day is in", await until(async () => /6 stops, 32 pieces/.test(await text())), await text());
      await put(nextBook());
      check("the line moved to another day and the one whose note is gone are asked about", await says(/Is this the same one, changed\?/) && (await panel.locator("[data-pair]").count()) === 2, await panel.innerText());
      const seen = await panel.innerText(); await both("asks");
      for (const [what, re] of [["the stop that is gone", /not in this one\s+Stop 6: Larkin Machine/], ["the hidden line", /Hidden in your spreadsheet\s+Line 9: Larkin Machine/], ["the line struck through", /Struck through in your spreadsheet\s+Line 8: Thistle Machine/], ["the box over two lines", /"12" is one box over lines 10 to 11/], ["the formula that broke", /Line 12, pcs: "#REF!" is an error/], ["the color", /Line 6 is colored in your spreadsheet/], ["how many lines there were", /The sheet has 11 lines\. Not counted: the headings\./]]) check(`it says ${what}`, re.test(seen), seen);
      check("nothing runs off the side", !(await wide()));
      const mine = (line) => panel.locator(`[data-pair="${line}"]`), first = await mine(4).locator("option").allInnerTexts(); check("the question says what differs", /Yes, it is Stop 1: ship date was Jun 8, 2026/.test(first.join("|")), first.join("|"));
      await mine(4).selectOption({ index: 1 }); await until(async () => (await panel.locator("[data-pair]").count()) === 1); await mine(3).selectOption({ index: 1 }); check("answered, the day is a change and the note is said to be emptied, by name", await says(/ship date from Jun 8, 2026 to Jun 11, 2026/) && await says(/Emptied in the sheet\s+Stop 3: note was Call Lou/), await panel.innerText());
      await says(/change 3/); /* an emptied box is ticked from the start, like any other change */ await tick("Take this one out here too"); await says(/take out/); await tick("Read the line that is hidden like the others"); await tick(/^Where one box covers/); await wait(600);
      for (const l of ["Empty these here too", "Take this one out here too", "Read what is hidden like the other lines", /^Where one box covers/]) check(`ticked and kept: ${l}`, await until(() => panel.getByLabel(l).isChecked()), await panel.innerText());
      await both("answered");
      await panel.locator(".md-acts .ws-btn-1").click();
      check("only what was said is kept: moved once, emptied, taken out, added", await until(async () => { const x = await text(); return /Jun\s11/.test(x) && !/Call Lou/.test(x) && !/Dock 2, ring first[^]*Dock 2, ring first/.test(x) && /Not agreed yet/.test(x); }), await text()); await both("kept");
      await page.locator(".md-said").getByRole("button", { name: "Take it back out" }).click(); check("and one press puts it all back as it was", await until(async () => /6 stops, 32 pieces/.test(await text()) && /Call Lou/.test(await text())), await text());
    },
  },
  {
    surface: "app", name: "own-software-reminders", says: "a reminder their Claude wrote: read before it goes on, with who hears it; then it waits on Today, prints as a list with nobody in the software, is marked done there, undone, and changed",
    widths: ["desktop"], world: { builder: true, sharing: true },
    async go({ page, url, world, check, shot }) {
      const ai = assistant(await world.app.connect(url)), said = () => page.locator(".md-said").innerText(), frame = page.frameLocator(".md-box iframe"), ask = page.locator(".md-ask"), desk = () => page.locator("body").innerText();
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const both = async (name) => { await shot(name); await page.setViewportSize({ width: 1280, height: 860 }); await wait(300); const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); await shot(`${name}-1280`); await page.setViewportSize({ width: 1440, height: 900 }); check(`${name}: nothing runs off the side at 1280`, !wide, ""); };
      const post = (made) => page.evaluate((m) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: m }) }).then((r) => r.json()), made);
      await ai.start(); const wrote = await ai.use("software_write", { files: REMIND_FILES }); check("the software is written", wrote.ok, wrote.says);
      await page.goto(`${url}/#business?piece=p1&draft=1`, { waitUntil: "load" }); await until(async () => /No contracts yet/.test(await frame.locator("body").innerText()));
      const from = (await post({ do: "open", piece: "p1", draft: true })).reminders[0].first, plus = (n) => new Date(Date.parse(from) + n * 864e5).toISOString().slice(0, 10);
      await post({ do: "save", piece: "p1", n: 1, ops: [["Dock 4 lease", plus(30)], ["Forklift service", plus(45)], ["Yard lease", plus(200)], ["Shed lease", null]].map(([lease, ends]) => ({ do: "add", kind: "lease", values: { lease, ends } })) });
      await page.reload({ waitUntil: "load" }); await until(async () => /Dock 4 lease/.test(await frame.locator("body").innerText()));
      check("a draft puts nothing on Today", !(await post({ do: "reminders" })).reminders?.on.length, "");
      await page.locator(".md-top").getByRole("button", { name: "Turn it on" }).click(); await ask.waitFor(); const words = await ask.innerText(); await onInSight(page, check, shot, "reminds-ask-button"); await ask.locator(".md-remind").first().scrollIntoViewIfNeeded(); await both("reminds-ask");
      for (const [what, re] of [["what each rule says, in our words", /60 days before the "last day" of each contract\./], ["how many go the first morning", /2 to say on [^\n]*in one alert: “Dock 4 lease” and “Forklift service”/], ["the next", /Then “Yard lease”, /], ["the limit", /When racks come to more than 40 pallets for one customer/], ["whose words they are", /Your LLM's words with it/], ["what has no day", /No "last day" on 1 contract[^\n]*Shed lease/], ["when they go out", /once, in the morning/]]) check(`before it goes on it says ${what}`, re.test(words), words);
      const you = ask.locator(".md-remind").nth(1).getByLabel("You"); await you.uncheck(); check("with nobody ticked it says so", await until(async () => /Nobody hears this one/.test(await ask.innerText())), await ask.innerText()); await you.check();
      await ask.getByRole("button", { name: "Turn it on" }).click(); check("it is on", await until(async () => /is on/.test(await said())), await page.locator("[data-made]").innerText());
      // Today, with the software closed
      await page.goto(`${url}/#home`, { waitUntil: "load" }); await page.reload({ waitUntil: "load" }); const folder = page.getByRole("button", { name: /Contracts and racks/ }).first(); check("Today has a folder for it", await until(async () => folder.isVisible()), await desk()); await folder.click();
      check("with what waits, the day, and what can't be reminded of", await until(async () => /Dock 4 lease/.test(await desk()) && /in 30 days/.test(await desk()) && /Shed lease/.test(await desk()) && /What stands in quotes was typed into it/.test(await desk())), await desk()); await both("reminds-today");
      const apart = await page.locator(".td-tb.is-list tbody tr").evaluateAll((rows) => rows.map((r) => { const say = r.querySelector(".td-o > span:last-child").getBoundingClientRect(), why = document.createRange(); why.selectNodeContents(r.querySelector(".is-why")); const w = why.getBoundingClientRect(); return { name: r.querySelector(".td-o > span:last-child").innerText, wide: Math.round(say.width), over: Math.round(say.right - w.left), out: Math.round(w.right - r.getBoundingClientRect().right) }; }));
      check("the name and why it is here stand side by side, each with room", apart.length === 2 && apart.every((x) => x.wide >= 120 && x.over <= 0 && x.out <= 0), JSON.stringify(apart));
      // the same list on paper: as many as the folder holds, whole, and none of our screen round it
      const OURS = /Set “|Open it|Next to try|Ask a question|Ashgrove|Your software|Waiting on them|Press a row/, onPaper = async () => (await pdfPages(await page.pdf({ preferCSSPageSize: true }))).map((x) => x.text);
      const listed = await onPaper(); check("printed, the folder is its name, its headings and each line with its day", /^Contracts and racks\b/.test(listed.join(" ").trim()) && /Name\s+Why it's here\s+Day/.test(listed[0]) && ["Dock 4 lease", "Forklift service", "Shed lease"].every((n) => listed.join(" ").includes(n)), listed.join(" | ").slice(0, 500)); check("and nothing of our screen", !OURS.test(listed.join(" ")), listed.join(" | ").slice(0, 500));
      // Today draws itself again once the software is seen to be on (madeMoved in assets/owner-app.js), and takes these pasted lines with it: only a print they were still on after is judged
      const pasted = () => page.locator(".td-tb.is-list tbody tr").count(), paste = async () => { await page.locator(".td-tb.is-list tbody").evaluate((b) => { const [row] = b.rows; for (let i = 1; i <= 48; i += 1) { const r = row.cloneNode(true); r.querySelector(".td-o > span:last-child").textContent = `Lease no ${i}.`; b.append(r); } }); };
      let many = []; for (let k = 0; k < 5; k += 1) { if (await pasted() !== 50) await paste(); many = await onPaper(); if (await pasted() === 50) break; }
      check("the 50 lines stood while they were printed", await pasted() === 50, `${await pasted()} lines`);
      check("50 lines go over pages, each once, with the headings on every page of them", many.length > 1 && Array.from({ length: 48 }, (_, i) => many.join(" ").split(`Lease no ${i + 1}.`).length - 1).every((n) => n === 1) && many.filter((x) => /Lease no/.test(x)).every((x) => /Name\s+Why it's here\s+Day/.test(x)), many.map((x) => x.slice(0, 160)).join(" | "));
      await page.reload({ waitUntil: "load" }); await until(async () => folder.isVisible()); await folder.click(); await until(async () => /Dock 4 lease/.test(await desk()));
      const sets = page.getByRole("button", { name: /^Set “/ }).first(); await page.locator("[data-td-of]").filter({ hasText: "Dock 4 lease" }).locator("[data-td-row]").click(); check("before it is pressed, the button and the line by it say what it changes and what stands there", /^Set “[^”]+” to \w{3} \w{3} \d+$/.test(await sets.innerText()) && /This changes “Dock 4 lease” in “Contracts and racks”\. Its “[^”]+” is empty now\./.test(await desk()) && !/Mark done/.test(await desk()), await desk()); await both("reminds-press");
      await sets.click(); check("one press, and it says what changed", await until(async () => /“Dock 4 lease”: “[^”]+” is now \w{3} \w{3} \d+\. It was empty before\./.test(await desk())), await desk()); await both("reminds-done");
      await page.getByRole("button", { name: "Undo" }).first().click(); check("Undo brings it back", await until(async () => (await post({ do: "reminders" })).reminders.today[0].rows.length === 2), await desk());
      // who hears it, changed later on its own page
      await page.goto(`${url}/#business?piece=p1`, { waitUntil: "load" }); const box = page.locator(".md-reminds"); await box.locator("summary").first().click(); await box.locator(".md-remind").first().getByLabel("Office").check(); await both("reminds-page"); await box.getByRole("button", { name: "Save who hears" }).click();
      check("who hears it is kept", await until(async () => (await post({ do: "open", piece: "p1" })).reminders[0].to.includes("office")), await page.locator("[data-made]").innerText());
      // the limit its writer typed: held from the office until the owner opens those very words to somebody there
      await page.goto(`${url}/as/office`, { waitUntil: "load" }); await page.goto(`${url}/#business?piece=p1`, { waitUntil: "load" }); await page.reload({ waitUntil: "load" }); await box.locator("summary").first().click(); const limit = box.locator(".md-remind").nth(1), held = limit.locator(".md-held");
      const office = limit.locator(".md-who").getByLabel("Office", { exact: true });
      check("the office can't be ticked while nobody in it may hear the number", (await office.isDisabled()) && !(await office.isChecked()), await limit.innerText());
      check("and it quotes the words beside who could hear them", await until(async () => /Who may hear these very words\?/.test(await held.innerText()) && /more than 40 pallets/.test(await held.innerText()) && /Sam Invented won't hear it/.test(await limit.innerText())), await limit.innerText()); await both("reminds-held");
      await held.getByLabel("Sam Invented").check(); check("and ticking them ends that", !/won't hear it: they may not/.test(await limit.innerText()) && !(await office.isDisabled()) && await limit.locator(".md-who").getByLabel("Sam Invented").isChecked(), await limit.innerText()); await box.getByRole("button", { name: "Save who hears" }).click();
      check("the words are opened to that person", await until(async () => (await post({ do: "open", piece: "p1" })).reminders[1].held.people.some((p) => p.id === "staff-office" && p.open)), await page.locator("[data-made]").innerText());
      // somebody it was chosen for, on their own Today
      await page.goto(`${url}/as/warehouse`, { waitUntil: "load" }); await until(async () => folder.isVisible()); await folder.click(); check("the warehouse finds theirs on their Today, and not the owner's", await until(async () => /Dock 4 lease/.test(await desk())) && !/racks come to/.test(await desk()), await desk()); await both("reminds-warehouse");
      const theirs = (await onPaper()).join(" "); check("theirs prints too, without the buttons", /Dock 4 lease/.test(theirs) && /Forklift service/.test(theirs) && !/Set “|Ask a question|Your business/.test(theirs), theirs.slice(0, 500));
      await page.getByRole("button", { name: /^Set “/ }).first().click(); check("and can fill it in", await until(async () => /is now \w{3} \w{3} \d+\. It was empty before/.test(await desk())), await desk());
    },
  },
  {
    surface: "app", name: "own-software-paper", says: "a 40-line stop sheet prints whole on letter paper from its own button and from the browser's Print, with none of Hubricon's screen on it, and is saved as a spreadsheet",
    widths: ["desktop"], world: { builder: true },
    async go({ page, url, world, check, shot }) {
      const ai = assistant(await world.app.connect(url)), frame = page.frameLocator(".md-box iframe"), text = () => frame.locator("body").innerText(), panel = page.locator(".md-sheet");
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const lots = Array.from({ length: 40 }, (_, i) => `lot ${i + 1}`), lost = (pages) => { const all = pages.map((p) => p.text).join(" "); return lots.filter((l) => !new RegExp(`${l}\\b`).test(all)); };
      const paper = async () => pdfPages(await page.pdf({ preferCSSPageSize: true })), OURS = /Turn it on|Take it out|Bring in a spreadsheet|Ashgrove|Ask a question|Your business|Add a stop|Save as/;
      // Chrome run by a script shows no print window: that it was asked for is counted, and what it would print is taken as a PDF
      await page.addInitScript(() => { window.asked = 0; window.print = () => { window.asked += 1; }; });
      await ai.start(); await ai.use("software_write", { files: STOP_FILES });
      await page.goto(`${url}/#business?piece=p1`, { waitUntil: "load" }); await until(async () => /No stops yet/.test(await text()));
      await page.locator(".md-top").getByRole("button", { name: "Bring in a spreadsheet" }).click(); await panel.locator("input[type=file]").setInputFiles({ name: "Stops.xlsx", mimeType: "application/zip", buffer: Buffer.from(stopBook()) });
      await panel.getByRole("button", { name: "Add 40 stops" }).click(); await until(async () => /40 stops,/.test(await text())); await wait(1200);
      const own = await paper(), words = own.map((p) => p.text).join(" ");
      check("the browser's own Print has all 40 lines", lost(own).length === 0, lost(own).join(", "));
      check("on letter paper, with the headings on every page and the piece's name at the top", own.length > 1 && own.every((p) => p.width === 612 && p.height === 792 && /Customer Day What Pieces/.test(p.text)) && /^Stop sheet/.test(own[0].text), JSON.stringify(own.map((p) => [p.width, p.height, p.text.slice(0, 80)])));
      check("and nothing of Hubricon's screen", !OURS.test(words), words.slice(0, 300));
      await frame.getByRole("button", { name: "Print the stop sheet" }).click();
      check("its own button asks the browser to print, once", await until(() => page.evaluate(() => window.asked === 1)), "");
      const made = await paper(), said = made.map((p) => p.text).join(" ");
      check("the page it made has all 40 lines", lost(made).length === 0, lost(made).join(", "));
      check("its own heading, the headings on every page and a place to sign", /^Stops for the driver/.test(made[0].text) && made.every((p) => /Customer Day What Pieces/.test(p.text)) && /Driver$/.test(said) && !OURS.test(said), said.slice(-200));
      check("the screen is as it was", /40 stops,/.test(await text()) && !(await page.locator(".mdp").count()) && !/Stops for the driver/.test(await text()), await text());
      const after = await paper(); check("the browser's Print is the whole piece again", /^Stop sheet/.test(after[0].text) && lost(after).length === 0, after[0].text.slice(0, 100));
      const [file] = await Promise.all([page.waitForEvent("download"), frame.getByRole("button", { name: "Save as a spreadsheet" }).click()]), chunks = []; for await (const c of await file.createReadStream()) chunks.push(c);
      const { sheets } = await readFile(new Uint8Array(Buffer.concat(chunks)), { apart: true });
      check("the spreadsheet is named for what it is", /^Ashgrove.*Stops \d{4}-\d\d-\d\d\.xlsx$/.test(file.suggestedFilename()), file.suggestedFilename());
      check("and holds every line", lots.every((l) => new RegExp(`${l}["\\s,]`).test(sheets[0].text)), sheets[0].text.slice(0, 400));
      await page.setViewportSize({ width: 1280, height: 860 }); await wait(500); await shot("screen-1280"); await page.setViewportSize({ width: 1440, height: 900 }); await wait(500); await shot("screen");
    },
  },
];
