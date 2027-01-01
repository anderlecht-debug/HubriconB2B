/**
 * Everything they have, in one go (docs/build/ONTOLOGY.md, "Everything at once"): a new client drops in twelve spreadsheets of an invented foundry and the next
 * thing on the screen is the map with all of it on it, their own lists beside what Hubris reads itself. Added to scripts/verify/journeys.mjs.
 * Desktop only, at 1440 by 900 and 1280 by 800.
 */
import { freshShops } from "../trial/pile/fresh.mjs";
import { bytesOf } from "../trial/pile/book.mjs";
import { EXAMPLES } from "../../lib/mcp/build_guide.js";
import { assistant } from "../trial/connector.mjs";

const SIZES = [{ width: 1440, height: 900 }, { width: 1280, height: 800 }], RULES = /[–—!]|\brecords?\b/i;
async function atBoth(page, act) { for (const size of SIZES) { await page.setViewportSize(size); await page.waitForTimeout(500); await act(`${size.width}`, size); } await page.setViewportSize(SIZES[0]); await page.waitForTimeout(500); }
const graph = (page) => page.locator(".om-graph").first(), wordsOf = (page) => page.locator(".ow-app[data-room]").innerText();
const filled = (page) => page.evaluate(() => [...document.querySelectorAll(".ow-main :is(.ow-yes, .ow-file.is-main, .ws-btn-1)")].filter((b) => b.offsetParent && b.getClientRects().length).map((b) => b.textContent.trim()));
/** The files of one invented shop, as a person's folder holds them. */
export const shopFiles = (name) => freshShops(20, 1).find((s) => s.name === name).files.map(bytesOf).map((f) => ({ name: f.name, mimeType: "application/octet-stream", buffer: Buffer.from(f.bytes) }));
/** Files let go of over the page, the way a mouse does it. */
async function drop(page, files) {
  const data = await page.evaluateHandle((list) => { const t = new DataTransfer(); for (const f of list) t.items.add(new File([Uint8Array.from(atob(f.b), (c) => c.charCodeAt(0))], f.name)); return t; }, files.map((f) => ({ name: f.name, b: f.buffer.toString("base64") })));
  const at = page.locator(".ow-drop").first();
  await at.dispatchEvent("dragover", { dataTransfer: data }); await at.dispatchEvent("drop", { dataTransfer: data });
}

/** An invented drapery shop's own sheets, as its people keep them. */
const SHEETS = {
  "Job board.csv": "Job,For,What,Bolt,Panels,Yds needed,Due,Stage,Who is sewing,Hours\nJ-610,Larkmoor High School,Main traveler,B-201,4,48,2026-07-08,Sewing,Ines,22\nJ-611,Orrin Valley Schools,Navy valance,B-203,3,40,2026-07-06,Cutting,Marcus,18\nJ-612,Tollgate Playhouse,Legs x6,B-208,6,54,2026-06-28,Not started,Dolores,12\nJ-613,Orrin Valley Schools,Border,B-201,2,20,2026-07-20,Not started,Ines,6\n",
  "Sales by invoice.csv": "Inv #,Inv Date,Sold To,Item,Description,Qty,Rate,Amount\n4146,4/2/2026,Orrin Valley Schools,CY-30,Cyclorama 30 ft,1,1420.00,1420.00\n4147,4/6/2026,Tollgate Playhouse,LG-06,Leg 6 ft,4,265.00,1060.00\n4148,4/10/2026,Larkmoor H.S.,BD-20,Border 20 ft,2,310.00,620.00\n4148,4/10/2026,Larkmoor High School,LG-06,Leg 6 ft,2,265.00,530.00\n4149,4/14/2026,Larkmoor High School,BD-20,Border 20 ft,1,310.00,310.00\n",
  "Fabric rack.csv": "Bolt,Fabric,Color,Dye lot,Yds left,Cert good until\nB-201,Velour 16oz,Burgundy,7741,62,2027-02-01\nB-203,Velour 16oz,Navy,7802,38,2026-05-30\nB-208,Commando,Black,1190,120,2027-06-11\n",
  "Sewing machines.csv": "Machine,Make,Bought,Last serviced,Who runs it\nM-1,Juki,2019-03-04,2026-02-11,Ines\nM-2,Consew,2021-08-19,2026-01-20,Marcus\n",
  "Vendor bills.csv": "Vendor,Bill no.,Bill date,Item no,What we bought,Qty,Unit cost,Total\nVandermeer Mills,V7007,03/18/26,VEL16,Velour 16oz,95,11.20,1064.00\nVandermeer Mills,V7007,03/18/26,VEL22,Velour 22oz,93,16.40,1525.20\nOxbow Textile,881,03/22/26,MUS,Muslin wide,90,4.10,369.00\n",
  "POs open.csv": "PO,Vendor,Item no,What,Qty,Ordered,Promised,Came in\nPO-551,Vandermeer Mills,VEL16,Velour 16oz navy,60,4/1/2026,4/15/2026,\nPO-552,Oxbow Textile,MUS,Muslin wide,200,4/3/2026,4/18/2026,\n",
};

export const pileJourneys = [
  {
    surface: "app", name: "pile", says: "a new client drops in twelve spreadsheets at once: the map comes up with their own lists on it, one opens, a line of it leads to a customer, a question is answered with one press, and one press takes it all back out",
    world: { fresh: true },
    async go({ page, url, check, shot }) {
      await page.goto(url, { waitUntil: "load" });
      await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
      const start = await wordsOf(page);
      check("the one filled way in takes everything", (await filled(page)).join("|") === "Drop in everything you have", (await filled(page)).join("|"));
      check("a whole folder can be chosen", (await page.locator("input[webkitdirectory]").count()) === 1, start);
      check("no dash, no exclamation mark", !RULES.test(start), start.match(RULES)?.[0]);
      await atBoth(page, (w) => shot(`1-drop-${w}`));
      const files = shopFiles("Farrow Foundry"), from = Date.now();
      // held at the last moment, so the reading can be looked at
      let go; const held = new Promise((ok) => { go = ok; });
      await page.route("**/api/owner*", async (r) => { if (r.request().method() === "POST") await held; await r.continue(); });
      await drop(page, files);
      await page.locator("[data-pile-now]", { hasText: "Putting it all on your map" }).waitFor();
      const reading = await page.locator("[data-pile-read]").innerText();
      check("each file is named as it is read, with what it holds", files.every((f) => reading.includes(f.name)) && (reading.match(/\d+ rows?/g) ?? []).length === files.length, reading);
      await atBoth(page, (w) => shot(`2-reading-${w}`));
      go(); await graph(page).waitFor(); await page.unroute("**/api/owner*");
      console.log(`     twelve files, from the drop to the map, with two looks at the reading: ${((Date.now() - from) / 1000).toFixed(1)} s`);
      const card = page.locator("[data-pile]"), said = await wordsOf(page);
      check("what went in is counted", /12 files in/.test(said) && /7 lists of your own/.test(said), said.slice(0, 900));
      check("their own lists are on the map beside customers", /Furnaces and ovens/.test(await graph(page).innerHTML()) && /Customers/.test(await graph(page).innerHTML()), "not on it");
      check("no dash, no exclamation mark", !RULES.test(said), said.match(RULES)?.[0]);
      check("one button is filled", (await filled(page)).length === 1, (await filled(page)).join("|"));
      await atBoth(page, async (w) => { await page.evaluate(() => scrollTo(0, 0)); await shot(`3-map-${w}`); });
      await card.locator("summary").click();
      const table = await card.locator("table").innerText();
      check("every file is listed with its lines", files.every((f) => table.includes(f.name)), table);
      await atBoth(page, (w) => shot(`4-files-${w}`));
      await card.locator("summary").click();
      const asked = await card.locator("[data-pile-row]").count();
      check("at most five questions, each with Leave it out", asked >= 1 && asked <= 5 && (await card.getByRole("button", { name: "Leave it out" }).count()) === asked, String(asked));
      await card.locator("[data-pile-ask]").first().click();
      await page.waitForFunction((n) => document.querySelectorAll("[data-pile-row]").length < n, asked);
      check("one press answers it", /on your map that way/.test(await card.innerText()), await card.innerText());
      // a list of their own, and from a line of it to the customer it names
      await card.locator("summary").click(); await card.getByRole("link", { name: "Castings quoted" }).first().click();
      await page.waitForFunction(() => /thing=/.test(location.hash) && document.querySelector("[data-room=business] .ws-table tbody a"));
      await atBoth(page, (w) => shot(`5-list-${w}`));
      await page.locator("[data-room=business] .ws-table tbody a").first().click();
      await page.waitForFunction(() => /key=/.test(location.hash) && document.querySelector(".om-thing-h"));
      await shot("6-line");
      const to = page.locator("[data-room=business] a[href*='thing=customer&key=']").first();
      check("a line of it names a customer on the map", (await to.count()) === 1, await wordsOf(page));
      if (await to.count()) { await to.click(); await page.waitForFunction(() => /thing=customer/.test(location.hash) && document.querySelector(".om-thing-h")); await shot("7-customer"); }
      await page.goto(url, { waitUntil: "load" }); await graph(page).waitFor();
      // the press says what goes first, and is asked before anything leaves
      let asks = ""; page.once("dialog", (d) => { asks = d.message(); d.accept(); });
      await page.locator("[data-pile-out]").click();
      await page.locator("input[webkitdirectory]").waitFor({ state: "attached" });
      check("it asks first, in plain words", /Take 12 files back out\?/.test(asks) && /stops showing/.test(asks) && /You can put them back/.test(asks), asks);
      check("one press takes it all back out", /Taken out: 12 files/.test(await wordsOf(page)), (await wordsOf(page)).slice(0, 500));
      await shot("8-out");
    },
  },
  {
    surface: "app", name: "pile-out-and-back", says: "taking the business's files out, with the mouse: it says what goes and asks, No keeps them, Undo beside it puts them back, and so does a press after the page is opened again; software that is on stays in Hubris and says it has no data; a manager is offered no press and refused by the server",
    world: { fresh: true, builder: true },
    allow: [/^403 \/api\/owner/, /Failed to load resource.*403.*\/api\/owner/],
    async go({ page, url, world, check, shot }) {
      const until = async (fn, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms; await page.waitForTimeout(150)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const asked = []; let yes = true; page.on("dialog", (d) => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); });
      const said = () => wordsOf(page), pressOut = () => page.locator("[data-pile-out]").click(), start = page.locator("input[webkitdirectory]");
      await page.goto(url, { waitUntil: "load" }); await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
      await drop(page, shopFiles("Farrow Foundry")); await graph(page).waitFor();
      const ai = assistant(await world.app.connect(url)); await ai.start();
      check("software is written", (await ai.use("software_write", { files: EXAMPLES.deliveries })).ok);
      await page.goto(`${url}#business?piece=p1`, { waitUntil: "load" }); await page.locator(".md-top").getByRole("button", { name: "Turn it on" }).click(); await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click();
      check("and is on", await until(async () => /is on/.test(await page.locator("[data-made]").innerText())), await said());
      await page.goto(url, { waitUntil: "load" }); await graph(page).waitFor();
      yes = false; await pressOut(); await page.waitForTimeout(600);
      check("it says what goes, and that software is kept", /^Take 12 files back out\?/.test(asked[0]) && /stops showing on the map and on Today/.test(asked[0]) && /The software you built stays, with everything typed into it/.test(asked[0]), asked[0]);
      check("No keeps them all", (await graph(page).count()) === 1 && /12 files in/.test(await said()), (await said()).slice(0, 400));
      yes = true; await pressOut(); await start.waitFor({ state: "attached" });
      const undo = page.getByRole("button", { name: "Undo" });
      check("Undo stands beside it, and who took them out and when", (await undo.count()) === 1 && /You took out 12 files on /.test(await said()), await said());
      await shot("1-out");
      await undo.click(); await graph(page).waitFor();
      check("Undo puts them back", /12 files in/.test(await said()) && /Furnaces and ovens/.test(await graph(page).innerHTML()), (await said()).slice(0, 500));
      await atBoth(page, (w) => shot(`2-undone-${w}`));
      // with Today open, out from the map of later, and Build meanwhile
      await page.getByRole("button", { name: "Open Today" }).click(); await page.locator('.ow-app[data-room="home"]').waitFor();
      await page.locator('a[href="#business"]').first().click(); await page.locator("[data-pile-out]").waitFor(); await pressOut();
      check("out from Your business too", await until(async () => /You took out 12 files on /.test(await said())), await said()); await atBoth(page, (w) => shot(`3-business-out-${w}`));
      await page.locator('a[href="#built"]').first().click(); await page.locator('.ow-app[data-room="built"]').waitFor();
      check("software that is on is still in Hubris, and it says it has no data", await until(async () => (await page.locator('[data-built-row] a[href*="piece=p1"]').count()) > 0 && /none to work on/.test(await said())), await said());
      await atBoth(page, (w) => shot(`4-build-no-data-${w}`));
      // another day, the page opened again
      await page.reload({ waitUntil: "load" }); const back = page.locator("[data-files-back]").first(); await back.waitFor(); await back.click();
      await page.locator('a[href="#business"]').first().click(); await graph(page).waitFor();
      check("after the page is opened again, Put them back still does", await until(async () => /12 files in/.test(await said())), (await said()).slice(0, 500)); await shot("5-back");
      // a manager
      await page.goto(`${url}/as/manager`, { waitUntil: "load" }); await page.locator('a[href="#business"]').first().click(); await graph(page).waitFor();
      check("a manager is offered no press for the owner's files", (await page.locator("[data-pile-out]").count()) === 0 && /12 files in/.test(await said()), (await said()).slice(0, 500)); await shot("6-manager");
      const status = await page.evaluate(async () => (await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ drop: { do: "out" } }) })).status);
      check("and the server refuses it", status === 403, String(status));
    },
  },
  {
    surface: "app", name: "came-in", says: "What came in, pressed with the mouse: every file of a pile is there, a file sent after it stands first and opens to what it changed, a list of their own after that stands first, and software that is on is what is built",
    world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      const until = async (fn, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms; await page.waitForTimeout(150)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const said = () => wordsOf(page), files = shopFiles("Farrow Foundry"), names = () => page.locator("[data-came-in] tbody td:first-child").allInnerTexts();
      const send = (name, text) => page.locator("input[data-upload]:not([webkitdirectory])").first().setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
      const open = async () => { await page.locator('a[href="#business"]').first().click(); await page.getByRole("link", { name: "What came in" }).click(); await page.locator(".ob-moved").waitFor(); };
      await page.goto(url, { waitUntil: "load" }); await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
      await drop(page, files); await graph(page).waitFor(); await page.getByRole("button", { name: "Open Today" }).click(); await page.locator('.ow-app[data-room="home"]').waitFor();
      const ai = assistant(await world.app.connect(url)); await ai.start(); await ai.use("software_write", { files: EXAMPLES.deliveries });
      await page.goto(`${url}#business?piece=p1`, { waitUntil: "load" }); await page.locator(".md-top").getByRole("button", { name: "Turn it on" }).click(); await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); await until(async () => /is on/.test(await page.locator("[data-made]").innerText()));
      await open();
      const text = await said(), first = await page.locator("[data-came-in]").count() ? await names() : [];
      check("every file of the pile is there", files.every((f) => first.includes(f.name)) && !/Nothing has come in/.test(text), text.slice(0, 700));
      check("the software that is on is what is built", !/Nothing is built yet/.test(text) && (await page.locator('[data-wiring] a[href*="piece=p1"]').count()) === 1, text.slice(-700));
      await atBoth(page, (w) => shot(`1-came-${w}`));
      await page.locator('a[href="#business"]').first().click(); await graph(page).waitFor(); await send("MADE-UP-new-sales.csv", SHEETS["Sales by invoice.csv"]);
      check("a file after it is counted with them", await until(async () => /13 files in/.test(await said())), (await said()).slice(0, 500));
      await open(); check("and stands first", (await names())[0] === "MADE-UP-new-sales.csv", (await names()).join("|")); await atBoth(page, (w) => shot(`2-next-${w}`));
      await page.locator("[data-came-in] tbody a", { hasText: "MADE-UP-new-sales.csv" }).click(); await page.locator("details.mv-s").first().waitFor();
      check("it opens to what it changed", /MADE-UP-new-sales\.csv/.test(await said()) && /Your software works on it/.test(await said()), (await said()).slice(0, 900)); await shot("3-one", { fullPage: true });
      await page.locator('a[href="#business"]').first().click(); await graph(page).waitFor(); await send("Sewing machines.csv", SHEETS["Sewing machines.csv"]);
      check("a list of their own is counted too", await until(async () => /14 files in/.test(await said())), (await said()).slice(0, 500));
      await open(); check("and stands first", (await names())[0] === "Sewing machines.csv", (await names()).join("|")); await shot("4-list");
    },
  },
  {
    surface: "app", name: "pile-one", says: "the shop's own sheets sent one at a time, at each place a file goes in: a job board is its Jobs and never asked for an invoice date, one customer under two names is asked about once, a purchase order file goes in from Settings, and bills are counted as bills",
    world: { fresh: true },
    async go({ page, url, check, shot }) {
      await page.goto(url, { waitUntil: "load" });
      await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
      const send = (name) => page.locator("input[data-upload]:not([webkitdirectory])").first().setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(SHEETS[name]) });
      const count = (kind) => page.locator(".om-side li", { has: page.locator(".om-side-n", { hasText: new RegExp(`^${kind}$`) }) }).first().locator(".ws-num").innerText();
      const asked = () => page.getByText("Which column is the customer?").count();
      // the first screen
      await send("Job board.csv"); await graph(page).waitFor();
      check("a job board alone is the shop's Jobs, with nothing asked", (await count("Jobs")) === "4" && !(await asked()), await wordsOf(page));
      check("no second kind called Jobs", (await page.locator(".om-side section:not(.om-side-f) .om-side-n", { hasText: "Jobs" }).count()) === 1, await page.locator(".om-side").innerText());
      // the map after setup: what is wrong on a sheet by its own words is a gap, with no sales in yet
      await send("Fabric rack.csv"); await page.locator(".om-side section:not(.om-side-f) .om-side-n", { hasText: /^Fabric racks$/ }).waitFor();
      check("a certificate past its own day is said, from the sheet", /tracked by hand on Fabric rack\.csv/.test(await wordsOf(page)) && /1 past its .cert good until. day/i.test(await wordsOf(page)) && !(await asked()), await wordsOf(page));
      await shot("0-gap");
      await send("Sales by invoice.csv"); await page.locator("[data-join]").first().waitFor();
      const offer = await page.locator(".pl-ask", { has: page.locator("[data-join]") }).innerText();
      check("both names are said, with why", /Larkmoor H\.S\./.test(offer) && /Larkmoor High School/.test(offer) && /invoice 4148/.test(offer), offer);
      check("asked once", (await page.locator("[data-join-yes='1']").count()) === 1, offer);
      check("the invoice number was not asked about", (await page.locator(".ow-nums").count()) === 0, await wordsOf(page));
      const before = [await count("Customers"), await count("Orders")];
      await atBoth(page, async (w) => { await page.evaluate(() => scrollTo(0, 0)); await shot(`1-same-${w}`); });
      await page.locator("[data-join-yes='1']").click(); await page.waitForFunction(() => !document.querySelector("[data-join]"));
      check("one yes makes them one, and the invoice one order", before.join() === "4,5" && (await count("Customers")) === "3" && (await count("Orders")) === "4", `${before} then ${await count("Customers")}, ${await count("Orders")}`);
      const drawn = await graph(page).innerHTML();
      check("a job's link says the word its column does", /<title>[^<]* for [^<]*<\/title>/.test(drawn) && /<title>[^<]* bolt [^<]*<\/title>/.test(drawn) && !/goes with/.test(drawn), drawn.match(/<title>[^<]*/g)?.join("|"));
      // Poneglyph
      await page.getByRole("button", { name: "Open Today" }).click(); await page.waitForFunction(() => !document.querySelector("[data-open]"));
      await page.goto(`${url}#home`, { waitUntil: "load" }); await page.locator("[data-td-of]", { hasText: "Fabric rack.csv" }).locator("[data-td-row]").click(); await page.locator("[data-tp-right]", { hasText: "Fabric rack.csv" }).waitFor();
      check("opened on Today, the certificate past its day is named with its date", /B-203 \(May 30, 2026\)/.test(await page.locator("[data-tp-right]").innerText()), await page.locator("[data-tp-right]").innerText());
      await page.goto(`${url}#business`, { waitUntil: "load" }); await graph(page).waitFor();
      await send("Sewing machines.csv"); await page.locator(".om-side section:not(.om-side-f) .om-side-n", { hasText: /^Sewing machines$/ }).waitFor();
      check("a machine list goes in from Poneglyph", !(await asked()), await wordsOf(page));
      await send("Vendor bills.csv"); await page.locator(".om-side section:not(.om-side-f) .om-side-n", { hasText: "Supplier bills" }).waitFor();
      check("two bills of three lines are two bills", (await count("Supplier bills")) === "2", await count("Supplier bills"));
      await atBoth(page, async (w) => { await page.evaluate(() => scrollTo(0, 0)); await shot(`2-business-${w}`); });
      // Settings
      await page.goto(`${url}#wiring`, { waitUntil: "load" }); await page.locator("[data-room=wiring] input[data-upload]").first().waitFor({ state: "attached" });
      await send("POs open.csv"); await page.locator(".om-side section:not(.om-side-f) .om-side-n", { hasText: "Purchase orders" }).waitFor();
      check("purchase orders go in from Settings", (await count("Purchase orders")) === "2" && !(await asked()), await page.locator(".om-side").innerText());
      await shot("3-orders");
    },
  },
];
