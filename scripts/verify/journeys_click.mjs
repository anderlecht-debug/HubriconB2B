/**
 * One press to Poneglyph (docs/build/FDE.md): a new client connects QuickBooks or drops one file, and the very next thing on the screen is
 * the map of their own business with what is missing under it; Build it hands one to their own LLM, connected right there. Added to
 * scripts/verify/journeys.mjs.
 *
 * Desktop only, at the two sizes the map has to be seen whole without a scroll: 1440 by 900 and 1280 by 800.
 */
import { BACK, DOCS, appOf as llmApp, standIn } from "../../lib/connect_fakes.mjs";
import { EXAMPLES } from "../../lib/mcp/build_guide.js";
import { assistant } from "../trial/connector.mjs";
import { handKept } from "../trial/hand_kept.mjs";

const SIZES = [{ width: 1440, height: 900 }, { width: 1280, height: 800 }];
/** What a screen that offered a list of ours used to say. */
export const READY_MADE = /ready to turn on|ready for you|I have ready|Is it (?:one of these|this one)\?|ready list|recipe book|"recipes?"|nearest Hub|Or start from one of these|Catch the next one for me|Build it with/i;
const RULES = /[–—!]|\brecords?\b/i;

/** The page at both sizes, each settled: a new width draws it again, once, 150 ms after it (assets/owner-app.js). */
async function atBoth(page, act) {
  for (const size of SIZES) { await page.setViewportSize(size); await page.waitForTimeout(500); await act(`${size.width}`, size); }
  await page.setViewportSize(SIZES[0]); await page.waitForTimeout(500);
}
/** The first drawing on the map: by name where names are joined (lib/money_map.js), else of the kinds. */
const graph = (page) => page.locator('[data-stage="map"] :is(.mm-w, .om-graph)').first();
/** One name of the map pressed: only what its own goods run along stays lit, and beside it is what rests on it with only what is wrong with it. */
async function namePicked(page, { check, shot, name }) {
  const at = page.locator(".mm-n.is-wrong").first(), id = await at.getAttribute("data-mm"), panel = page.locator(`[data-mm-panel="${id}"]`), rows = page.locator("[data-missing] [data-gap-row]:visible"), before = await rows.count();
  await at.click(); await panel.waitFor(); await page.mouse.move(2, 300); await page.waitForTimeout(200);
  const is = await page.evaluate((k) => { const on = document.querySelector(`[data-mm="${k}"]`).dataset.on.split(" "), ls = [...document.querySelectorAll(".mm-w path[data-i]")]; return { right: ls.every((l) => l.classList.contains("is-on") === on.includes(l.dataset.i)), lit: on.length, all: ls.length }; }, id);
  check("a name pressed lights the lines its own goods run along, and no other", is.right && is.lit > 0 && is.lit < is.all, JSON.stringify(is));
  const of = (await panel.getAttribute("data-gaps")).split(" "), seen = await rows.evaluateAll((l) => l.map((r) => r.dataset.gapRow));
  check("beside it is only what is wrong with it, with Build it", seen.length > 0 && seen.every((g) => of.includes(g)) && (await rows.first().locator("[data-gap-build]").count()) === 1, `${seen} of ${of}`);
  await atBoth(page, (w) => shot(`${name}-${w}`));
  await page.keyboard.press("Escape");
  check("Escape puts all of it back", !(await panel.isVisible()) && (await rows.count()) === before && !(await page.locator(".mm.is-lit").count()), `${await rows.count()} of ${before}`);
}
/** The map, their name on it, whole on the screen with nothing scrolled, and the first thing missing under it with its button. */
async function mapSeen(page, { check, shot, name }) {
  await atBoth(page, async (w, size) => {
    await page.evaluate(() => scrollTo(0, 0));
    const at = await graph(page).evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, wide: e.parentElement.scrollWidth - e.parentElement.clientWidth }; });
    check(`at ${w} the whole map is on the screen without a scroll`, at.top >= 0 && at.bottom <= size.height && at.right <= size.width && at.wide <= 1, JSON.stringify(at));
    await shot(`${name}-${w}`);
  });
}
/** Is it whole in the window, with nothing over it? */
const inSight = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && (e === t || e.contains(t)); });
/** One box of the map pressed: it stays lit with its links, the rest is quiet, and what it is stands under the drawing. */
async function boxPicked(page, kind, { check, shot, name }) {
  const box = page.locator(`.om-node[data-k="${kind}"]`), panel = page.locator(`.om-pick[data-pick="${kind}"]`);
  await box.click(); await panel.waitFor(); await page.mouse.move(2, 300); await page.waitForTimeout(200);
  const is = await page.evaluate((k) => { const g = document.querySelector(".om-graph"), lines = [...g.querySelectorAll("[data-a]")], lit = lines.filter((l) => l.classList.contains("om-on")), dim = lines.filter((l) => !l.classList.contains("om-on")); return { lit: lit.length, right: lit.every((l) => l.dataset.a === k || l.dataset.b === k), dim: dim.length, on: g.classList.contains("om-on") && document.querySelector(`.om-node[data-k="${k}"]`).classList.contains("is-picked") }; }, kind);
  check("a box pressed stays lit with its links, and the rest is quiet", is.on && is.lit > 0 && is.right && is.dim > 0, JSON.stringify(is));
  const said = await panel.innerText();
  check("it says what it is: some of them by name, its links in words", /Some of them/.test(said) && (await panel.locator("[data-pick-go]").count()) > 0 && (await panel.locator("li a, li").count()) > 0, said);
  const gaps = await panel.locator("[data-pick-gap]").count(), mark = await box.locator(".om-node-g").count();
  check("its mark says how many gaps are about it, and they are named", mark === (gaps ? 1 : 0) && (!gaps || Number(await box.locator(".om-node-g text").textContent()) === gaps), `${gaps} named, ${mark} marks`);
  if (mark) { await box.hover(); check("and the number is read with the mouse still on the box", await box.evaluate((b) => getComputedStyle(b.querySelector(".om-node-g rect")).fill !== getComputedStyle(b.querySelector(".om-node-b")).fill), "the mark has the box's own color"); await page.mouse.move(2, 300); await page.waitForTimeout(200); }
  // pressed at each size, the panel comes whole into the window
  await atBoth(page, async (w, size) => {
    await page.keyboard.press("Escape"); await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await box.click(); await panel.waitFor(); await page.mouse.move(2, 300); await page.waitForTimeout(900);
    const at = await panel.evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; });
    check(`at ${w} what it is stands whole in the window`, at[0] >= 0 && at[1] <= size.height, at.join(" to "));
    await shot(`${name}-${w}`);
  });
  return { panel, gaps };
}
const wordsOf = (page) => page.locator(".ow-app[data-room]").innerText();
/** How many buttons in sight are filled: a screen has one. */
const filled = (page) => page.evaluate(() => [...document.querySelectorAll(".ow-main :is(.ow-yes, .ow-file.is-main, .ws-btn-1)")].filter((b) => b.offsetParent && b.getClientRects().length).map((b) => b.textContent.trim()));

/** What a page copies, kept where the test can read it. */
const noted = (page) => page.addInitScript(() => { navigator.clipboard.writeText = async (t) => { window.copied = t; }; });
/** One request to the real connector here, as an LLM's app sends it. */
const ask = async (url, key, method, params) => { const r = await fetch(`${url}/mcp/${key}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), t = await r.text(); return JSON.parse(t.startsWith("{") ? t : t.split("\n").find((l) => l.startsWith("data:")).slice(5)); };
/** claude.ai, stood in for: this machine never reaches it. The page its button opens, and the address our page sends the owner back to. */
async function claudePage(page, world) {
  world.app.client = standIn(DOCS);
  const back = [];
  await page.context().route("https://claude.ai/**", (r) => { if (r.request().url().startsWith(BACK)) back.push(new URL(r.request().url())); return r.fulfill({ contentType: "text/html", body: "<!doctype html><html lang=en><title>A stand-in</title><p>A stand-in for Claude's page.</p></html>" }); });
  return back;
}
/** A list the shop keeps by hand, naming customers of theirs, two of its lines past the day they were due back: what is missing once it is in (docs/build/GAPS.md). */
const GAUGES = "Gauge no,Customer,Went out,Due back,Came back\nG-1,Calloway Precision,2026-03-02,2026-03-16,2026-03-15\nG-2,Thistle Precision,2026-04-06,2026-04-20,\nG-3,Calloway Precision,2026-04-09,2026-04-23,\nG-4,Thistle Precision,2026-05-01,2026-05-08,2026-05-08\n";
const GAP = "tracked by hand on MADE-UP-gauges.csv";
/** Three more lists kept by hand, so each place that has Build it has one of its own to press. */
const MORE = [
  ["MADE-UP-skids.csv", "Skid no,Customer,Started,Promised,Finished\nK-1,Calloway Precision,2026-03-02,2026-03-16,2026-03-15\nK-2,Thistle Precision,2026-04-06,2026-04-20,\nK-3,Calloway Precision,2026-04-09,2026-04-23,\n"],
  ["MADE-UP-permits.csv", "Permit no,Customer,Asked for,Due by,Granted\nP-1,Calloway Precision,2026-03-02,2026-03-16,2026-03-15\nP-2,Thistle Precision,2026-04-06,2026-04-20,\nP-3,Calloway Precision,2026-04-09,2026-04-23,\n"],
  ["MADE-UP-molds.csv", "Mold no,Customer,Sent out,Due back,Came back\nM-1,Calloway Precision,2026-03-02,2026-03-16,2026-03-15\nM-2,Thistle Precision,2026-04-06,2026-04-20,\nM-3,Calloway Precision,2026-04-09,2026-04-23,\n"],
];
async function listIn(page, name, text) {
  await page.locator("input[data-upload]:not([webkitdirectory])").first().setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
  await page.locator("[data-missing] [data-gap-row]", { hasText: `by hand on ${name}` }).first().waitFor({ state: "attached" });
}
const gaugesIn = (page) => listIn(page, "MADE-UP-gauges.csv", GAUGES);
async function firstFile(page, url) {
  await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
  await page.locator("input[data-upload]").first().setInputFiles({ name: "MADE-UP-invoices.csv", mimeType: "text/csv", buffer: Buffer.from(await (await fetch(`${url}/files/invoices.csv`)).text()) });
  await graph(page).waitFor(); await gaugesIn(page);
}

export const clickJourneys = ({ intuitPage }) => [
  {
    surface: "app", name: "click-quickbooks", says: "a new client presses Connect QuickBooks, says yes, and the map of their own business is the next thing on the screen, with what is missing under it",
    world: { quickbooks: true, fresh: true },
    async go({ page, url, world, check, shot }) {
      await intuitPage(page, url, world.app);
      await page.goto(url, { waitUntil: "load" });
      await page.locator("[data-books-go]").waitFor();
      const first = await wordsOf(page);
      check("Connect QuickBooks is the page's one filled button", (await filled(page)).join("|") === "Connect QuickBooks", (await filled(page)).join("|"));
      check("the file box stands under it, and storage and a database are not offered", await page.evaluate(() => { const a = document.querySelector("[data-books-go]").getBoundingClientRect(), b = document.querySelector(".ow-drop").getBoundingClientRect(); return b.top >= a.bottom && b.bottom <= innerHeight; }) && !/S3|Postgres|Other ways/.test(first), first);
      check("nothing to connect an LLM with before there is a map", (await page.locator("[data-llm]").count()) === 0, first);
      check("no dash, no exclamation mark", !RULES.test(first), first.match(RULES)?.[0]);
      await atBoth(page, (w) => shot(`first-${w}`));
      await page.click("[data-books-go]");
      await page.locator("text=Yes, connect").waitFor();
      const from = Date.now();
      await page.click("text=Yes, connect");
      await graph(page).waitFor();
      const took = ((Date.now() - from) / 1000).toFixed(1);
      console.log(`     from the yes at Intuit to the map: ${took} s`);
      const said = await wordsOf(page);
      check("their own customers are on the screen, with no other press", /QuickBooks Test|Juniper Test|Harrow Test/.test(said), said.slice(0, 600));
      check("no list is offered", !READY_MADE.test(said), said.match(READY_MADE)?.[0]);
      check("no dash, no exclamation mark", !RULES.test(said), said.match(RULES)?.[0]);
      await mapSeen(page, { check, shot, name: "map" });
    },
  },
  {
    surface: "app", name: "click-file", says: "a new client drops one file, and the map of their own business is the next thing on the screen; a sales export alone claims nothing is missing and asks, and a list kept by hand is what is missing once it is in",
    world: { fresh: true },
    async go({ page, url, check, shot }) {
      await page.goto(url, { waitUntil: "load" });
      await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
      check("where QuickBooks is not on offer the file button is the filled one", (await page.locator(".ow-file.is-main").count()) === 1 && (await page.locator("[data-books-go]:visible").count()) === 0, (await filled(page)).join("|"));
      const start = await wordsOf(page);
      check("with no live connection on, a file is the one way in: no QuickBooks button, no line about other ways", !/Connect QuickBooks|Other ways to connect|Postgres|storage/i.test(start) && (await filled(page)).length === 1, start);
      await atBoth(page, (w) => shot(`first-${w}`));
      const text = await (await fetch(`${url}/files/invoices.csv`)).text(), from = Date.now();
      await page.locator("input[data-upload]").first().setInputFiles({ name: "MADE-UP-invoices.csv", mimeType: "text/csv", buffer: Buffer.from(text) });
      await graph(page).waitFor();
      const took = ((Date.now() - from) / 1000).toFixed(1);
      console.log(`     from the file dropped to the map: ${took} s`);
      const alone = await wordsOf(page), rows = page.locator("[data-missing] [data-gap-row]");
      check("from a sales export alone nothing is claimed, and it asks what they still do by hand", (await rows.count()) === 0 && /by hand/i.test(await page.locator("[data-missing]").innerText()), alone);
      await mapSeen(page, { check, shot, name: "map" });
      await gaugesIn(page);
      await mapSeen(page, { check, shot, name: "map-with-a-list" });
      const said = await wordsOf(page);
      check("what is missing is under the map, each with Build it", (await rows.count()) > 0 && (await page.locator("[data-missing] [data-gap-build]").allInnerTexts()).filter(Boolean).every((t) => t === "Build it"), said);
      check("each button says which it is, to somebody who hears the page", (await page.locator("[data-missing] [data-gap-build]").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label")))).every((t) => /^Build it: .{5,}/.test(t)), "no name");
      check("one button on the screen is filled", (await filled(page)).length === 1, (await filled(page)).join("|"));
      check("no list is offered", !READY_MADE.test(said), said.match(READY_MADE)?.[0]);
      check("no dash, no exclamation mark", !RULES.test(said), said.match(RULES)?.[0]);
      await shot("whole", { fullPage: true });
      // the map is theirs to open before anything else is: a box on it, one customer, and back
      const own = await page.locator(".om-node", { has: page.locator(".om-node-g") }).first().getAttribute("data-k");
      const { panel, gaps } = await boxPicked(page, own, { check, shot, name: "picked" });
      check("what is missing is about the list they keep by hand, and no mark stands on their customers", gaps === 1 && own !== "customer" && !(await page.locator('.om-node[data-k="customer"] .om-node-g').count()), await panel.innerText());
      await panel.locator("[data-pick-gap]").first().click();
      await page.waitForTimeout(900); // the page glides there
      check("one of them pressed leads to its Build it", await page.evaluate(() => document.activeElement.matches("[data-gap-build]")) && await inSight(page.locator("[data-gap-build]:focus")), "not there");
      await page.keyboard.press("Escape");
      check("Escape puts it away", !(await panel.isVisible()) && !(await page.locator(".om-graph.om-on").count()), "still lit");
      await page.locator('.om-node[data-k="customer"]').click();
      await page.locator('.om-pick[data-pick="customer"]').getByRole("link", { name: /^Open/ }).click();
      await page.locator("[data-room=business] .ws-table tbody a").first().click();
      await page.waitForFunction(() => /key=/.test(location.hash) && document.querySelector(".om-thing-h"));
      check("a box on the map opens, and a customer in it", /Order/.test(await wordsOf(page)), (await wordsOf(page)).slice(0, 400));
      const someone = (await page.locator(".om-thing-h h1").innerText()).trim();
      await page.getByRole("link", { name: "← Back to your map" }).click();
      await graph(page).waitFor();
      // the first map can be searched, like every one after it
      check("the search is in the bar", await inSight(page.locator(".ow-top input[type=search]").first()), await page.locator(".ow-top").innerText());
      await page.locator(".ow-top input[type=search]").first().fill(someone); await page.keyboard.press("Enter");
      await page.waitForFunction((n) => /q=/.test(location.hash) && document.querySelector(".ow-main").innerText.includes(n), someone);
      await shot("found");
      await page.getByRole("link", { name: "← Back to your map" }).click();
      await graph(page).waitFor();
      for (const [name, text] of MORE) await listIn(page, name, text);
      await mapSeen(page, { check, shot, name: "map-with-four-lists" });
    },
  },
  {
    surface: "app", name: "click-build", says: "Build it pressed with no LLM connected opens the connection in that place; its first call hands the same gap over by itself, with nothing pressed or typed again",
    world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      await noted(page);
      await page.goto(url, { waitUntil: "load" });
      check("before there is a map, nothing in the bar about an LLM", (await page.locator("[data-llm]").count()) === 0, "there");
      await firstFile(page, url);
      const bar = page.locator("[data-llm]"), row = page.locator("[data-missing] [data-gap-row]").first(), give = row.locator("[data-give]"), dialog = page.locator("[data-mcp-dialog]");
      check("from the map on, the bar offers it, as an outline", (await bar.innerText()) === "Connect your LLM" && !(await bar.evaluate((b) => b.matches(".ow-yes, .ws-btn-1"))), await bar.innerText());
      const title = await row.locator("h3").first().innerText();
      let presses = 0;
      const press = async (at) => { presses += 1; await at.click(); };
      await press(row.locator("[data-gap-build]"));
      await give.waitFor();
      const before = await give.innerText();
      check("in that gap's own place: connect, with the one line under it", /Connect your LLM\s+Works with the Claude you already use\. The building uses your own plan\./.test(before), before);
      check("it is the one filled button on the screen", (await filled(page)).join("|") === "Connect your LLM", (await filled(page)).join("|"));
      await atBoth(page, async (w) => { await give.waitFor(); await give.scrollIntoViewIfNeeded(); await shot(`pressed-${w}`); });
      const back = await claudePage(page, world);
      await press(give.locator("[data-mcp-open]"));
      const code = dialog.locator(".mcp-step:visible .mcp-code").first();
      await code.waitFor();
      const panel = await dialog.innerText();
      check("Claude is chosen, with one address and no key in it", (await dialog.locator("input[name=mcp-app]:checked + span").innerText()) === "Claude" && (await code.innerText()) === `${url}/mcp` && !/hbr_|Bearer|terminal/.test(panel), panel);
      check("it asks for no login, and has one filled button", !/log in|your password/i.test(panel) && (await dialog.locator("input[type=password], input[type=email]").count()) === 0 && (await dialog.locator(".ow-yes:visible").count()) === 1, panel);
      check("no dash, no exclamation mark", !RULES.test(panel), panel.match(RULES)?.[0]);
      await atBoth(page, async (w, size) => { const r = await dialog.boundingBox(); check(`at ${w} the panel is whole`, r.y >= 0 && r.y + r.height <= size.height && (await dialog.evaluate((d) => d.scrollHeight <= d.clientHeight + 1)), JSON.stringify(r)); await shot(`connect-${w}`); });
      await dialog.locator("text=Claude Code").first().click(); await shot("connect-claude-code");
      const inTerminal = await dialog.locator(".mcp-step:visible").innerText();
      check("Claude Code's command has no key in it", /claude mcp login hubricon/.test(inTerminal) && !/hbr_|Bearer/.test(inTerminal), inTerminal);
      await dialog.locator("input[name=mcp-app] + span").first().click();
      await press(dialog.locator(".mcp-step:visible [data-mcp-copy]").first());
      check("what was copied is the address", (await page.evaluate(() => window.copied)) === `${url}/mcp`, await page.evaluate(() => window.copied));
      const [claude] = await Promise.all([page.context().waitForEvent("page"), press(dialog.locator(".mcp-go"))]);
      check("Claude's own page opens beside this one", /^https:\/\/claude\.ai\/customize\/connectors/.test(claude.url()), claude.url());
      // pasted there: their Claude finds its way from the address, and opens our page, coming from another site
      const llm = llmApp(url); await llm.begin();
      await claude.setViewportSize(SIZES[0]);
      await claude.evaluate((to) => { location.href = to; }, `${url}/connect?${llm.asked}`);
      const allow = claude.locator('[data-do="allow"]');
      await allow.waitFor();
      const asks = await claude.locator("#connect").innerText();
      check("signed in already, the page says who asks, by its address, and what it may do", /Connect claude\.ai to /.test(asks) && /It calls itself “Claude”/.test(asks) && /Nothing it makes is on until you say yes/.test(asks) && /Send anything, charge anyone or change your books/.test(asks), asks);
      check("no dash, no exclamation mark on it", !RULES.test(asks), asks.match(RULES)?.[0]);
      for (const size of SIZES) { await claude.setViewportSize(size); await claude.waitForTimeout(200); await claude.screenshot({ path: await shot.path(`allow-${size.width}`) }); }
      await claude.waitForTimeout(700);
      await press(allow);
      await claude.waitForURL(`${BACK}?**`);
      check("Allow goes back to Claude with its own state", back.length === 1 && back[0].searchParams.get("state") === llm.state && Boolean(back[0].searchParams.get("code")), String(back[0]?.pathname));
      const got = await llm.swap(back[0].searchParams.get("code")), hello = await (await llm.call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "A stand-in", version: "1" } }, got.access_token)).json();
      check("their LLM reaches Hubricon", Boolean(hello.result), JSON.stringify(hello).slice(0, 300));
      await claude.close(); await page.bringToFront();
      const from = Date.now();
      await give.locator("[data-mcp-copy]").waitFor();
      console.log(`     from its first call to the gap handed over: ${((Date.now() - from) / 1000).toFixed(1)} s; Build it to connected: ${presses} presses of ours, one of them a copy`);
      check("the panel closed by itself and the same place hands the same gap over", !(await dialog.evaluate((d) => d.open)) && (await row.locator("h3").first().innerText()) === title && (await give.locator("[data-mcp-copy]").getAttribute("data-mcp-copy")).includes(title), await give.innerText());
      check("it says plainly that their LLM builds it", /Paste this to your LLM\. It builds it on your files/.test(await give.innerText()), await give.innerText());
      check("the bar says it is connected, in plain words", /^Your LLM/.test(await bar.innerText()) && (await bar.evaluate((b) => b.matches(".is-on:not(.is-quiet)"))), await bar.innerText());
      await atBoth(page, async (w) => { await give.locator("[data-mcp-copy]").waitFor(); await give.scrollIntoViewIfNeeded(); await shot(`handed-${w}`); });
      await give.locator("[data-mcp-copy]").click();
      const request = await page.evaluate(() => window.copied);
      check("the request is the gap's own words with the number it is kept under", request.includes(title) && /\(Hubricon request [\w-]+\)/.test(request), request);
      await give.getByText("Copied.").waitFor();
      check("and it says what happens next", /Copied\. Paste it to your LLM\. What it builds shows up here\./.test(await give.innerText()), await give.innerText());
      await bar.click();
      check("the bar opens the same panel, with its state and how to add another or turn it off", /Connected\./.test(await dialog.innerText()) && (await dialog.locator("summary", { hasText: "Connect another" }).isVisible()) && (await dialog.locator("[data-mcp-off]").isVisible()), await dialog.innerText());
      await atBoth(page, (w) => shot(`connected-${w}`));
      page.on("dialog", (d) => d.accept());
      await dialog.locator("[data-mcp-off]").click();
      await page.waitForFunction(() => document.querySelector("[data-llm]")?.textContent.trim() === "Connect your LLM");
      await dialog.locator("[data-mcp-close]").click();
      check("turned off, it is offered again", (await bar.innerText()) === "Connect your LLM", await bar.innerText());
      // said in their own words, the same way on
      await page.locator("[data-gap-words]").fill("I keep who is allowed on which press on a whiteboard");
      await page.locator("[data-gap-form] button[type=submit]").click();
      await page.locator("[data-give]", { hasText: "whiteboard" }).first().waitFor();
      await shot("said");
      const { gaps } = (await world.app.store.inputs(world.app.id)).setup;
      check("both are kept in their words", gaps.length === 2 && gaps.some((g) => /whiteboard/.test(g.words)), JSON.stringify(gaps));
    },
  },
  {
    surface: "app", name: "click-first-build", says: "the first build, with the mouse alone: Build it on the map during setup, the LLM connected there, and the screen left open shows what it wrote by itself and runs its check; then every place that has Build it says the same after Turn it on, Take it out and Put it back, with no reload",
    world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      await noted(page);
      const until = async (fn, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms; await page.waitForTimeout(150)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      await page.goto(url, { waitUntil: "load" }); await firstFile(page, url);
      for (const [name, text] of MORE) await listIn(page, name, text);
      let loads = 0; page.on("load", () => { loads += 1; });
      const row = page.locator("[data-missing] [data-gap-row]").first(), title = await row.locator("h3").first().innerText(), mine = page.locator("[data-gap-row]", { hasText: title }).first();
      await row.locator("[data-gap-build]").click(); await row.locator("[data-mcp-open]").click();
      const ai = assistant(await world.app.connect(url)); await ai.start();
      await row.locator("[data-give] [data-mcp-copy]").click();
      const request = /Hubricon request ([\w-]+)\)/.exec(await page.evaluate(() => window.copied))[1];
      await shot("waiting");
      const wrote = await ai.use("software_write", { files: EXAMPLES.deliveries, request });
      check("their LLM wrote it, for that gap", wrote.ok, wrote.says);
      check("the open map shows it by itself: Try it where Build it was", await until(async () => (await mine.getByRole("link", { name: "Try it" }).count()) === 1 && (await mine.locator("[data-gap-build]").count()) === 0), await mine.innerText());
      await atBoth(page, (w) => shot(`written-${w}`));
      const ran = await ai.use("software_check", { piece: "p1" });
      check("its check runs in the screen that is open", ran.ok && !/No Hubricon screen is open/.test(ran.says) && /Nothing went wrong/.test(ran.says), ran.says);
      const top = page.locator(".md-top"), ask = page.locator(".md-ask"), said = () => page.locator("[data-made]").innerText(), press = (name) => top.getByRole("button", { name }).click();
      await mine.getByRole("link", { name: "Try it" }).click(); await top.getByRole("button", { name: "Turn it on" }).click(); await ask.getByRole("button", { name: "Turn it on" }).click();
      check("it is on", await until(async () => /is on/.test(await said())), await said());
      const back = async () => { await page.locator("a[data-back]").first().click(); await mine.waitFor({ state: "attached" });
        // what is built and on stands after what is still missing: under Show more where there is a lot of that
        if (!(await mine.isVisible())) await page.locator("[data-missing] .op-more > summary").click(); await mine.waitFor(); };
      await back(); check("back on the map, the gap says Open it", await until(async () => (await mine.getByRole("link", { name: "Open it" }).count()) === 1), await mine.innerText()); await shot("on");
      // Today opens, and with it Build and the map of later
      await page.getByRole("button", { name: "Open Today" }).click(); await page.locator('.ow-app[data-room="home"]').waitFor();
      await page.locator('a[href="#built"]').first().click();
      const built = page.locator('[data-built-row="made-p1"], [data-built-row]', { hasText: /./ }).filter({ has: page.locator('a[href*="piece=p1"]') }).first();
      check("Build says it is running", await until(async () => (await built.getAttribute("data-state")) === "on"), await page.locator(".ow-main").innerText()); await shot("build-on");
      await built.locator('a[href*="piece=p1"]').first().click(); await top.getByRole("button", { name: "Take it out" }).waitFor(); await page.waitForLoadState("networkidle");   // taken out while it still opens is app/own-software's to check
      await press("Take it out"); await until(async () => /It is taken out/.test(await said()));
      await page.locator('a[href="#built"]').first().click();
      check("taken out, Build no longer says it is running", await until(async () => (await page.locator('[data-built-row][data-state="on"] a[href*="piece=p1"]').count()) === 0 && (await page.locator(".ow-main").innerText()).length > 200), await page.locator(".ow-main").innerText()); await shot("build-out");
      await page.goBack(); await page.getByRole("button", { name: "Put it back" }).click(); await until(async () => /Take it out/.test(await said()));
      await page.locator('a[href="#built"]').first().click();
      check("put back, it is running again", await until(async () => (await built.getAttribute("data-state")) === "on"), await page.locator(".ow-main").innerText()); await shot("build-back");
      // the other places that have Build it: each follows what is written for its own request, left open
      const small = (id) => ({ "manifest.json": JSON.stringify({ name: `Kept ${id}`, does: "Keeps one thing.", adds: [{ id, name: "Thing", plural: "Things", means: "one thing we keep", key: id, properties: { [id]: { type: "text", means: "which one" } } }], changes: [{ kind: id, may: ["add"], roles: [] }], open_to: [] }), "index.html": "<main><p>One thing.</p></main>", "app.js": "await hub.ready;" });
      const places = [["Build", "built", page.locator("[data-gap-row]")], ["the map", "business", page.locator("[data-gap-row]")], ["Today", "home", page.locator("[data-tp-right]")]];
      for (const [i, [where, room, holder]] of places.entries()) {
        await page.locator(`a[href="#${room}"]`).first().click(); await page.locator(`.ow-app[data-room="${room}"]`).waitFor(); await page.waitForTimeout(600);
        if (room === "home") for (const r of await page.locator("[data-td-row]").all()) { await r.click(); await page.waitForTimeout(150); if (await holder.locator("[data-gap-build]").count()) break; }
        const at = holder.filter({ has: page.locator("[data-gap-build]") }).first(), id = await at.locator("[data-gap-build]").getAttribute("data-gap-build");
        await at.locator("[data-gap-build]").click(); await page.locator(`[data-give] [data-mcp-copy]:visible`).first().click();
        const asked = /Hubricon request ([\w-]+)\)/.exec(await page.evaluate(() => window.copied))[1], next = await ai.use("software_write", { files: small(`thing_${"abc"[i]}`), request: asked }), n = /piece (p\d+)/.exec(next.says)?.[1];
        check(`from ${where}, what was written shows where it was asked for`, next.ok && await until(async () => (await page.locator(`.ow-main a.ow-save[href*="piece=${n}"]:visible, .ow-main a.ow-yes[href*="piece=${n}"]:visible, [data-built-row] a[href*="piece=${n}"]:visible`).count()) > 0 && (await page.locator(`[data-gap-build="${id}"]:visible`).count()) === 0, 35000), `${next.says} ${await page.locator(".ow-main").innerText()}`);
        await shot(`from-${room}`);
      }
      check("nothing was loaded again", loads === 0, `${loads} loads`);
    },
  },
  {
    surface: "app", name: "click-allow", says: "the page an LLM opens: signed out, the owner signs in there and is back on the same question; staff are told no, a bad link says so, No goes back as a no, and no other site can frame it",
    world: { fresh: true },
    // the answers it asks for on purpose: signed out, staff, and a link that is refused
    allow: [/^40[0134] \/api\/(?:connect|sign-in|owner)/, /Failed to load resource.*40[0134].*\/api\/(?:connect|sign-in|owner)/],
    async go({ page, url, world, check, shot }) {
      const back = await claudePage(page, world), llm = llmApp(url), at = `${url}/connect?`; await llm.begin();
      await page.context().route(`${url.replace("127.0.0.1", "localhost")}/**`, (r) => r.continue());   // this machine too, by its name
      const device = await page.context().newCDPSession(page);
      await device.send("WebAuthn.enable");
      await device.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
      const local = at.replace("127.0.0.1", "localhost");   // a passkey needs a name, not a number
      await page.goto(local + llm.asked, { waitUntil: "load" });
      await page.locator("#signin-passkey").waitFor();
      check("signed out, it is the sign-in screen, and says nothing of who asks", !/claude/i.test(await page.locator("body").innerText()), await page.locator("body").innerText());
      await shot("signed-out");
      await page.fill("#email", "owner@invented.example"); await page.click("#signin-form button"); await page.locator("#code").waitFor();
      await page.fill("#code", world.mails.at(-1).text.match(/\b(\d{6})\b/)[1]); await page.click("#signin-code-form button"); await page.click("#signin-make");
      await page.locator('[data-do="allow"]').waitFor();
      check("signed in, the same question, at the same address", page.url() === local + llm.asked && !(await page.locator("#signin").isVisible()), page.url());
      await page.locator('[data-do="no"]').click(); await page.waitForURL(`${BACK}?**`);
      check("No goes back as a no, with no code", back[0].searchParams.get("error") === "access_denied" && !back[0].searchParams.has("code"), back[0].search);
      const says = async (asked, name) => { await page.goto(at + asked, { waitUntil: "load" }); await page.locator(".cn-panel h1").waitFor(); if (name) await shot(name); return page.locator("#connect").innerText(); };
      await page.goto(`${url}/as/manager`, { waitUntil: "load" }); await page.waitForURL(`${url}/app`);
      check("staff are told who can", /Only the owner can connect an LLM/.test(await says(llm.asked, "staff")) && (await page.locator('[data-do="allow"]').count()) === 0, "");
      await page.goto(url, { waitUntil: "load" }); await page.waitForURL(`${url}/app`);
      const elsewhere = new URLSearchParams(llm.asked); elsewhere.set("redirect_uri", "https://evil.example/");
      check("a link that would send them elsewhere is refused, and sends them nowhere", /isn't allowed to be/.test(await says(elsewhere, "refused")) && page.url().startsWith(at), page.url());
      const headers = (await page.goto(at + llm.asked)).headers();
      check("no other site can put it in a frame", /frame-ancestors 'none'/.test(headers["content-security-policy"]) && headers["x-frame-options"] === "DENY", JSON.stringify(headers));
      const here = llmApp(url, { id: "https://claude.ai/oauth/claude-code-client-metadata", back: "http://localhost:51234/callback" }); await here.begin();
      check("an app on this computer is said to be one", /a program on this computer \(localhost\)\. Press it only if you started this yourself just now/.test(await says(here.asked, "this-computer")), "");
    },
  },
  {
    surface: "app", name: "click-nothing-ready", says: "no screen of the app and no answer of the connector offers a ready-made list; Today, Build and a gap's own screen each have Build it, to the owner's own LLM",
    world: { builder: true, piece: true },
    async go({ page, url, world, check, shot }) {
      const text = async (hash) => { await page.goto(`${url}/?${encodeURIComponent(hash)}#${hash}`, { waitUntil: "load" }); await page.waitForSelector(".ow-app[data-room]"); await page.waitForTimeout(400); return wordsOf(page); };
      const none = (what, said) => check(`${what} offers no list`, !READY_MADE.test(said), said.match(READY_MADE)?.[0]);
      none("Today", await text("home"));
      const today = page.locator("[data-tp-right] [data-gap-build]");
      { const { store, id } = world.app, had = await store.inputs(id); await store.putInput(id, "setup", { rows: handKept(had.setup, { rows: had.rows, bills: had.bills, name: "MADE-UP-gauges.csv", text: GAUGES }), at: new Date().toISOString() }); await text("home"); }
      await page.locator("[data-td-row]", { hasText: GAP }).click();
      await today.waitFor();
      check("a gap on Today has Build it, and says which", (await today.innerText()) === "Build it" && /^Build it: ./.test(await today.getAttribute("aria-label")), await today.innerText());
      await atBoth(page, (w) => shot(`today-${w}`));
      for (const [width, height] of [[1280, 800], [1440, 900]]) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(500); // a new width draws it again 150 ms after
        const at = await page.evaluate(() => { const p = document.querySelector("[data-tp-right]"), b = [...p.querySelectorAll(".ow-yes, .ws-btn-1")].filter((x) => x.checkVisibility()), f = p.querySelector(".td-facts"); return { filled: b.map((x) => x.textContent), top: p.scrollTop, cut: p.scrollWidth > p.clientWidth + 1, facts: f.getBoundingClientRect().bottom <= b[0].getBoundingClientRect().top }; });
        check(`at ${width}x${height} the facts, then Build it, the one filled button, with no scroll and nothing cut off`, at.filled.join() === "Build it" && at.top === 0 && !at.cut && at.facts && await inSight(today), JSON.stringify(at));
      }
      check("no note to write, no customer to chase beside it", !(await page.locator("[data-tp-right] :is([data-td-hand], [data-td-press], textarea)").count()), await page.locator("[data-tp-right]").innerText());
      await today.click();
      await page.locator("[data-tp-right] [data-give]").waitFor();
      await shot("today-pressed");
      const words = "It takes me two days to quote from a customer's drawings";
      none("Build", await text("built"));
      await page.locator("[data-gap-words]").fill(words);
      await page.locator("[data-gap-form] button[type=submit]").click();
      await page.locator("[data-near-screen] [data-give]").waitFor();
      const near = await wordsOf(page);
      none("what they said, on its own screen", near);
      check("it holds their words and one way on", near.includes(words) && (await page.locator("[data-near-screen] .ow-yes:visible").count()) === 1, near);
      await atBoth(page, (w) => shot(`said-${w}`));
      none("Build with it in", await text("built"));
      const row = page.locator("[data-missing] [data-gap-row]", { hasText: words });
      const order = await page.evaluate(() => ["[data-missing]", "[data-gap-form]", "[data-shelf]"].map((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [Math.round(r.top), Math.round(r.left)] : null; }));
      check("Hubris has the box for their own words first, what is missing under it, then their software", order.every(Boolean) && order[1][0] < order[0][0] && order[0][1] === order[2][1] && order[2][0] > order[0][0], JSON.stringify(order));
      check("Build has one filled button, the first gap's", (await filled(page)).length === 1 && (await page.locator("[data-gap-form] .ow-yes").count()) === 0, (await filled(page)).join("|"));
      const on = page.locator("[data-built-row]", { hasText: "Deliveries" });
      check("and what is on says what it holds today", /\d/.test(await on.locator("td").first().innerText()), await on.innerText());
      const count = async () => (await on.locator("td").first().innerText()).match(/\d+/)[0], here = await count();
      check("their words in Hubris have Build it", (await row.locator("[data-gap-build]").innerText()) === "Build it", await row.innerText());
      await atBoth(page, (w) => shot(`build-${w}`));
      await row.locator("[data-gap-build]").click();
      await row.locator("[data-give]").waitFor();
      await shot("build-pressed");
      none("Your business", await text("business"));
      check("what is missing stays beside the map after setup", (await page.locator("[data-missing] [data-gap-build]").count()) > 0 && (await page.evaluate(() => { const [m, x] = [".mm-d", "[data-missing]"].map((q) => document.querySelector(q).getBoundingClientRect()); return m.right <= x.left && Math.abs(m.top - x.top) < 2; })), "");
      await namePicked(page, { check, shot, name: "business-name" });
      check("what is built says so on the map, with where it opens", await page.locator('.om a[href="#business?piece=p1"]').first().isVisible(), "no Deliveries");
      const { panel } = await boxPicked(page, await page.evaluate(() => [...document.querySelectorAll(".om-node")].find((x) => /^Drops/.test(x.querySelector(".om-node-t").textContent)).dataset.k), { check, shot, name: "business-picked" });
      check("a kind the software keeps opens in that software", (await panel.getByRole("link", { name: /^Open/ }).getAttribute("href")) === "#business?piece=p1", await panel.innerText());
      await page.keyboard.press("Escape"); await page.evaluate(() => scrollTo(0, 0));
      await atBoth(page, (w) => shot(`business-${w}`));
      await text("home");
      check("Today shows the same count", (await page.locator("[data-td-folder]", { hasText: "Deliveries" }).innerText()).includes(here), here);
      for (const at of ["business", "business?q=running+low", "business?q=who+has+gone+quiet", "business?build=Running+low", "business?tool=Past+due+invoices", "business?app=new&words=Which+machines+are+down", "wiring"]) none(at, await text(at));
      // the same through the connector, as an owner's LLM asks
      const { key } = await page.evaluate(async () => { const r = await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mcp: { do: "key" } }) }); return { key: JSON.stringify(await r.json()).match(/mcp\/([\w-]+)/)[1] }; });
      const hello = await ask(url, key, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "A stand-in", version: "1" } }), tools = await ask(url, key, "tools/list", {}), use = async (name, args) => JSON.stringify(await ask(url, key, "tools/call", { name, arguments: args }));
      for (const [what, said] of [["the connector's own rules", JSON.stringify(hello)], ["its tools", JSON.stringify(tools)], ["describe", await use("describe", {})], ["map", await use("map", {})]]) check(`${what} offers no list`, !READY_MADE.test(said), said.match(READY_MADE)?.[0]);
      for (const name of ["try_list", "keep_list"]) for (const args of [{ asked: "what is running low" }, { asked: "who went quiet", recipe: "gone_quiet" }, { asked: "who went quiet", name: "Gone quiet" }]) {
        const said = await use(name, args);
        check(`${name} is gone, by ${args.recipe ? "a recipe" : "words alone"}`, /"isError":true|"error"/.test(said) && !READY_MADE.test(said.replace(/no ready-made lists/g, "")), said.slice(0, 300));
      }
      check("nothing waits for a yes and nothing was turned on", (await world.app.store.proposals(world.app.id)).length === 0, "something waits");
    },
  },
];
