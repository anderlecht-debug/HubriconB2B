/**
 * Everything they have, in one go (docs/build/ONTOLOGY.md, "Everything at once"): a new client drops in twelve spreadsheets of an invented foundry and the next
 * thing on the screen is the map with all of it on it, their own lists beside what Hubris reads itself. Added to scripts/verify/journeys.mjs.
 * Desktop only, at 1440 by 900 and 1280 by 800.
 */
import { freshShops } from "../trial/pile/fresh.mjs";
import { bytesOf } from "../trial/pile/book.mjs";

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
      await page.locator("[data-pile-out]").click();
      await page.locator("input[webkitdirectory]").waitFor({ state: "attached" });
      check("one press takes it all back out", /Taken out: 12 files/.test(await wordsOf(page)), (await wordsOf(page)).slice(0, 500));
      await shot("8-out");
    },
  },
];
