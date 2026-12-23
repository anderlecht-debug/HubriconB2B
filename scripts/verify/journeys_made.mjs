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

export const MADE = [
  {
    surface: "app", name: "own-software", says: "the owner's own Claude writes a delivery planner; it opens by itself, the owner tries it, turns it on, works in it, undoes, takes it out and puts it back, and the warehouse works in it too",
    widths: ["desktop"],
    async go({ page, url, world, check, shot }) {
      const ai = assistant(await world.app.connect(url)), said = () => page.locator(".md-said").innerText(), frame = page.frameLocator(".md-box iframe"), text = () => frame.locator("body").innerText();
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const press = (name) => page.locator(".md-top").getByRole("button", { name }).click();
      await ai.start();
      await page.goto(`${url}/#business?piece=new`, { waitUntil: "load" });
      await page.getByText("Waiting for your Claude to write it").waitFor(); await wait(2500);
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
      check("before it goes on, the owner reads what it reads, keeps and changes, and who opens it", ["Reads", "Keeps", "Can change", "Who can open it", "How your Claude describes it", "Hubricon hasn't checked that.", "Keep the one thing you entered"].every((w) => asks.includes(w)), asks);
      await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click();
      check("it is on", await until(async () => /Deliveries is on/.test(await said())), await page.locator("[data-made]").innerText());
      check("what they entered while trying is kept, as they left ticked", await until(async () => /Tried truck/.test(await text())), await text());
      await truck("Blue truck");
      check("what is entered now is kept", await until(async () => /Blue truck/.test(await text()) && /Kept/.test(await said())), await said());
      await page.locator(".md-said").getByRole("button", { name: "Undo" }).click();
      check("Undo takes it back, on the screen too", await until(async () => /Undone/.test(await said()) && !/Blue truck/.test(await text())), await text());
      await truck("Blue truck"); await until(async () => /Blue truck/.test(await text()));
      await page.reload({ waitUntil: "load" });
      check("a new visit finds it", await until(async () => /Blue truck/.test(await text())), "");
      await page.setViewportSize({ width: 1280, height: 860 }); await wait(400); await shot("on-1280"); await page.setViewportSize({ width: 1440, height: 900 }); await shot("on");
      // a newer version, on, then the one before put back
      const again = await ai.use("software_write", { piece: "p1", version: 1, edits: [{ file: "app.js", old: "\"Plan a drop\"", new: "\"Put in a drop\"" }, { file: "checks.js", old: "\"Plan a drop\"", new: "\"Put in a drop\"" }] });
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
      // somebody on the team
      await page.goto(`${url}/as/warehouse#business?piece=p1`, { waitUntil: "load" });
      check("the warehouse opens it, with nothing that is the owner's to press", await until(async () => /Blue truck/.test(await text())) && !(await page.locator(".md-top").innerText()).match(/Turn|Take|Put/), await page.locator(".md-top").innerText());
      await shot("warehouse");
      check("and a draft is not theirs to open", (await page.evaluate(() => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: { do: "read", piece: "p1", n: 2, asks: [{ kind: "truck" }] } }) }).then(async (r) => [r.status, Object.keys(await r.json()).sort().join()]))).join(" ") === "409 code,say", "");
    },
    allow: [/40[49] \/api\/owner/, /status of 40[49]/],
  },
  {
    surface: "app", name: "own-software-sheet", says: "the messy spreadsheet a dispatcher already keeps: put here first, the software written to fit it, brought into the draft, kept when it goes on, sent again without doubling, and taken back out",
    widths: ["desktop"],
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
      check("their Claude is told its headings and none of its lines", /Cust\./.test(shape.says) && /Ship date/.test(shape.says) && !/lot 1\b|Dock/.test(shape.says), shape.says);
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
      await panel.getByRole("button", { name: "Add 1 stop and change 1" }).click(); check("both are in", await until(async () => /41 stops,/.test(await text())), await text());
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
    widths: ["desktop"],
    async go({ page, url, world, check, shot }) {
      const ai = assistant(await world.app.connect(url)), frame = page.frameLocator(".md-box iframe"), text = () => frame.locator("body").innerText(), panel = page.locator(".md-sheet");
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const both = async (name) => { await shot(name); await page.setViewportSize({ width: 1280, height: 860 }); await wait(300); await shot(`${name}-1280`); await page.setViewportSize({ width: 1440, height: 900 }); }, wide = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      const put = async (buffer) => { await page.locator(".md-top").getByRole("button", { name: "Bring in a spreadsheet" }).click(); await panel.locator("input[type=file]").setInputFiles({ name: "Stops.xlsx", mimeType: "application/zip", buffer: Buffer.from(buffer) }); }, says = async (re) => until(async () => re.test(await panel.innerText())), tick = (label) => panel.getByLabel(label).check();
      await ai.start(); await ai.use("software_write", { files: STOP_FILES });
      await page.goto(`${url}/#business?piece=p1`, { waitUntil: "load" }); await until(async () => /No stops yet/.test(await text()));
      await put(dayBook()); await panel.getByRole("button", { name: "Add 6 stops" }).click(); check("the first day is in", await until(async () => /6 stops, 32 pieces/.test(await text())), await text());
      await put(nextBook());
      check("the line moved to another day and the one whose note is gone are asked about", await says(/Is this the same one, changed\?/) && (await panel.locator("[data-pair]").count()) === 2, await panel.innerText());
      const seen = await panel.innerText(); await both("asks");
      for (const [what, re] of [["the stop that is gone", /not in this one\s+Stop 6: Larkin Machine/], ["the hidden line", /Hidden in your spreadsheet\s+Line 9: Larkin Machine/], ["the line struck through", /Struck through in your spreadsheet\s+Line 8: Thistle Machine/], ["the box over two lines", /"12" is one box over lines 10 to 11/], ["the formula that broke", /Line 12, pcs: "#REF!" is an error/], ["the color", /Line 6 is colored in your spreadsheet/], ["how many lines there were", /The sheet has 12 lines: 11 are stops, and 1 is its headings or is left out/]]) check(`it says ${what}`, re.test(seen), seen);
      check("nothing runs off the side", !(await wide()));
      const mine = (line) => panel.locator(`[data-pair="${line}"]`), first = await mine(4).locator("option").allInnerTexts(); check("the question says what differs", /Yes, it is Stop 1: ship date was Jun 8, 2026/.test(first.join("|")), first.join("|"));
      await mine(4).selectOption({ index: 1 }); await until(async () => (await panel.locator("[data-pair]").count()) === 1); await mine(3).selectOption({ index: 1 }); check("answered, the day is a change and the note is said to be emptied, by name", await says(/ship date from Jun 8, 2026 to Jun 11, 2026/) && await says(/Emptied in the sheet\s+Stop 3: note was Call Lou/), await panel.innerText());
      await tick("Empty these here too"); await says(/change 3/); await tick("Take this one out here too"); await says(/take out/); await tick("Read the line that is hidden like the others"); await tick(/^Where one box covers/); await wait(600); await both("answered");
      await panel.locator(".md-acts .ws-btn-1").click();
      check("only what was said is kept: moved once, emptied, taken out, added", await until(async () => { const x = await text(); return /Jun\s11/.test(x) && !/Call Lou/.test(x) && !/Dock 2, ring first[^]*Dock 2, ring first/.test(x) && /Not agreed yet/.test(x); }), await text()); await both("kept");
      await page.locator(".md-said").getByRole("button", { name: "Take it back out" }).click(); check("and one press puts it all back as it was", await until(async () => /6 stops, 32 pieces/.test(await text()) && /Call Lou/.test(await text())), await text());
    },
  },
  {
    surface: "app", name: "own-software-paper", says: "a 40-line stop sheet prints whole on letter paper from its own button and from the browser's Print, with none of Hubricon's screen on it, and is saved as a spreadsheet",
    widths: ["desktop"],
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
