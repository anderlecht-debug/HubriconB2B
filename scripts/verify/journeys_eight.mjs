/**
 * What a shop's owner met who had nothing but the mouse, each walked again on another trade (docs/build/GAPS.md, docs/build/BUILDER.md section 9): an invented
 * awning shop, its sheets and its people made up. Added to journeys.mjs. Desktop only, at 1440 and 1280.
 */
import { assistant } from "../trial/connector.mjs";
import { atBoth } from "./journeys_safe.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), csv = (rows) => rows.map((r) => r.map((c) => (/[",]/.test(c) ? `"${c}"` : c)).join(",")).join("\n");
const WHO = ["Linden Cafe", "Port Row Books", "Bright Deli", "Union Bakery"], STAGE = ["Measured", "Cutting", "Sewing", "Hung"], day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const SALES = ["MADE-UP-sales.csv", [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + i % 18}`, WHO[i % 4], "Awning", 1, 900, 900])]];
/** Sixteen jobs as the shop keeps them. */
const BOARD = ["Job board.csv", [["Job no", "Customer", "Awning", "Feet", "Due", "Stage", "Quoted"], ...Array.from({ length: 16 }, (_, i) => [`A-${201 + i}`, WHO[i % 4], `${["Navy", "Forest", "Striped", "Red"][i % 4]} ${6 + i} ft`, 6 + i, day(i * 3 - 9), STAGE[i % 4], `$${1000 + i * 55}.00`])]];
const KEEPS = (more = {}) => ({
  "manifest.json": JSON.stringify({ name: "Awning jobs", does: "Keeps every awning job by its stage.", adds: [{ id: "awning_job", name: "Job", plural: "Jobs", means: "one awning to make and hang", key: "job", sheet: { job: "Job no", customer: "Customer", what: "Awning", feet: "Feet", due: "Due", stage: "Stage", quoted: "Quoted" }, links: { customer: "customer" }, properties: { job: { type: "text", means: "its number" }, customer: { type: "text", means: "who it is for" }, what: { type: "text", means: "what is made" }, feet: { type: "number", unit: "feet", means: "how wide it is" }, due: { type: "date", means: "the day it goes up" }, stage: { type: "text", means: "how far it is" }, quoted: { type: "number", unit: "$", means: "what was quoted" } } }], reads: { customer: ["account"] }, changes: [{ kind: "awning_job", may: ["add", "edit", "remove"], roles: [] }], open_to: [], ...more }),
  "index.html": '<main><p id="n"></p><div id="all"></div></main>',
  "app.js": 'const draw = async () => { const all = await hub.read({ kind: "awning_job", sort: "job", limit: 200 }); document.querySelector("#n").textContent = `${all.total} jobs`; kit.table("#all", { rows: all.rows, columns: [{ name: "Job", of: "job" }, { name: "Customer", of: "customer" }, { name: "Awning", of: "what" }, { name: "Due", of: "due" }, { name: "Stage", of: "stage" }], empty: "No jobs yet." }); }; hub.changed(draw); await draw();',
});

/** Who goes where each week, called by nothing but the week; and the awnings it washes every year, on a sheet as wide as people let one grow. */
const CREW = ["This week.csv", [["Day", "Truck", "Who", "Where", "Bring"], ["Mon", "Van 1", "Ray", "Linden Cafe", "Ladder"], ["Mon", "Van 2", "Jo", "Union Bakery", "Brackets"], ["Tue", "Van 1", "Ray", "Port Row Books", "Navy roll"], ["Wed", "Van 2", "Jo", "Bright Deli", "Ladder"]]];
const CARE = ["Wash list.csv", [["Awning no", "Customer", "Where it hangs", "Fabric", "Frame", "Last washed", "Next wash due", "Who washes it", "Town", "Notes"], ...Array.from({ length: 8 }, (_, i) => [`W-${31 + i}`, WHO[i % 4], `${10 + i} Main Street, over the front door`, ["Navy acrylic", "Forest vinyl"][i % 2], "Aluminium, welded", day(-360 + i * 9), day(5 + i * 9), ["Ray", "Jo"][i % 2], "Millbrook", "Bring the long ladder and the soft brush"])]];
const MIXED = ["MADE-UP-sales.csv", [["Invoice", "Date", "Customer", "Item", "Product category", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + i % 18}`, WHO[i % 4], ["Steel arm", "Canvas roll", "Oak sign"][i % 3], ["Brackets", "Fabric", "Signs"][i % 3], 1, 90, 90])]];
const PEOPLE = ["Customer list.csv", [["Customer", "Contact", "Phone", "Terms"], ...WHO.map((w, i) => [w, ["Ana", "Ben", "Cal", "Dee"][i], `555-010${i}`, "Net 30"])]];
const WASHES = () => ({
  "manifest.json": JSON.stringify({ name: "Wash board", does: "Keeps when each awning is washed next.", adds: [{ id: "wash_due", name: "Wash", plural: "Washes", means: "one awning to wash", key: "awning", sheet: { awning: "Awning no", customer: "Customer", last: "Last washed", next: "Next wash due" }, links: { customer: "customer" }, properties: { awning: { type: "text", means: "its number" }, customer: { type: "text", means: "whose it is" }, last: { type: "date", means: "the day it was last washed" }, next: { type: "date", means: "the day it is due a wash" } } }], reads: { customer: ["account"] }, changes: [{ kind: "wash_due", may: ["add", "edit", "remove"], roles: [] }], open_to: [], reminders: [{ kind: "wash_due", before: 7, date: "next", done: "last", says: "{awning} is due a wash" }] }),
  "index.html": '<main><p id="n"></p><div id="all"></div></main>',
  // a board that shows only what is near, as most do
  "app.js": 'const draw = async () => { const all = await hub.read({ kind: "wash_due", where: [{ property: "next", op: "<=", value: "+20" }], sort: "next", limit: 200 }); document.querySelector("#n").textContent = `${all.total} due soon`; kit.table("#all", { rows: all.rows, columns: [{ name: "Awning", of: "awning" }, { name: "Customer", of: "customer" }, { name: "Next", of: "next" }], empty: "None due." }); }; hub.changed(draw); await draw();',
});

/** The shop with these files in, Today open, and the means to walk it. */
async function shop({ page, url, world }, files) {
  const until = async (fn, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
  await page.goto(url, { waitUntil: "load" });
  await page.locator("input[data-upload]").first().setInputFiles(files.map(([name, rows]) => ({ name, mimeType: "text/csv", buffer: Buffer.from(csv(rows)) })));
  await page.getByRole("button", { name: "Open Today" }).click(); await page.locator('.ow-app[data-room="home"]').waitFor();
  const setup = async () => (await world.app.store.inputs(world.app.id)).setup, to = async (hash, who = "") => { await page.goto(`${url}/${who ? `as/${who}` : ""}`, { waitUntil: "load" }); await page.evaluate((h) => { location.hash = h; }, hash); await wait(1200); };
  return { until, setup, to, text: () => page.locator(".ow-app[data-room]").first().innerText() };
}

export const EIGHT = [
  {
    surface: "app", name: "list-fills-draft", says: "a shop drops its job board, presses Build it on the gap, and the software its LLM writes opens with the sixteen jobs already in it, said where they came from; they go on with it, a newer version brings none twice, and the same file sent later changes them",
    widths: ["desktop"], world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      const s = await shop({ page, url, world }, [SALES, BOARD]), ai = assistant(await world.app.connect(url)), frame = page.frameLocator(".md-box iframe"), body = () => frame.locator("body").innerText(), around = () => page.locator(".md-sheets").innerText();
      await ai.start(); await s.to("business"); check("the list is on the map", /Job/.test(await s.text()), (await s.text()).slice(0, 600)); await shot("map");
      await s.to("built"); const row = page.locator("[data-gap-build]").first(); check("it is offered, by its file", /tracked by hand on Job board\.csv/.test(await s.text()), (await s.text()).slice(0, 600)); await atBoth(page, (w) => shot(`gap-${w}`));
      await row.click(); check("the press is kept as what they asked for", await s.until(async () => ((await s.setup()).gaps ?? []).some((g) => /^hand:/.test(g.of ?? ""))), JSON.stringify((await s.setup()).gaps)); await wait(800); await shot("handed");
      const guide = (await ai.use("build_guide")).says; check("their LLM is told the list by the headings of its file", /Job board\.csv, 16 lines: Job no \| Customer \| Awning \| Feet \| Due \| Stage \| Quoted/.test(guide), guide.slice(-1500));
      const request = (await s.setup()).gaps.find((g) => /^hand:/.test(g.of ?? "")).id, wrote = await ai.use("software_write", { files: KEEPS(), request });
      check("it is told the lines are in, and not to ask for the file", wrote.ok && /In already, from Job board\.csv: 16 jobs/.test(wrote.says) && /don't ask for the spreadsheet/.test(wrote.says), wrote.says);
      if (!(await s.until(() => page.locator(".md-box iframe").count(), 9000))) await s.to("business?piece=p1&draft=1");
      check("the draft opens with the jobs in it", await s.until(async () => /^16 jobs/.test(await body()) && /A-216/.test(await body())), await body());
      check("the page says so plainly, with the way back", /16 jobs came in from Job board\.csv\./.test(await around()) && (await page.locator(".md-sheets").getByRole("button", { name: "Take it back out" }).count()) === 1 && !/nothing from it is in/.test(await around()), await around()); await atBoth(page, (w) => shot(`filled-${w}`));
      await page.locator(".md-sheets").getByRole("button", { name: "Take it back out" }).click(); check("one press takes them out", await s.until(async () => /^0 jobs/.test(await body())), await body()); await shot("taken-out");
      await page.locator(".md-top").getByRole("button", { name: "Bring in a spreadsheet" }).click(); await page.getByRole("button", { name: "Use your list from Job board.csv" }).click(); await page.locator(".md-look").waitFor(); await atBoth(page, (w) => shot(`look-${w}`));
      await page.getByRole("button", { name: "Add 16 jobs" }).click(); check("and it can be asked for again", await s.until(async () => /^16 jobs/.test(await body())), await body());
      const two = await ai.use("software_write", { piece: "p1", files: KEEPS({ does: "Keeps every awning job, by stage." }) }); check("a newer version brings none twice", two.ok && !/In already/.test(two.says), two.says); await s.to("business?piece=p1&draft=1"); check("and still has the sixteen", await s.until(async () => /^16 jobs/.test(await body())), await body());
      await page.locator(".md-top").getByRole("button", { name: "Turn it on" }).click(); await page.locator(".md-ask").waitFor(); check("Turn it on lists them by their file", /Job board\.csv/.test(await page.locator(".md-ask").innerText()), await page.locator(".md-ask").innerText()); await atBoth(page, (w) => shot(`turn-on-${w}`));
      await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); check("on, with the jobs kept", await s.until(async () => /is on/.test(await page.locator(".md-said").innerText())) && await s.until(async () => /^16 jobs/.test(await body())), await page.locator("[data-made]").innerText()); await atBoth(page, (w) => shot(`on-${w}`));
      const later = [BOARD[1][0], ...BOARD[1].slice(1).map((r, i) => (i === 2 ? [...r.slice(0, 5), "Hung", r[6]] : r)), ["A-217", WHO[0], "Navy 30 ft", 30, day(60), "Measured", "$2000.00"]];
      await page.locator(".md-top").getByRole("button", { name: "Bring in a spreadsheet" }).click(); await page.locator(".md-sheet input[type=file]").setInputFiles({ name: "Job board.csv", mimeType: "text/csv", buffer: Buffer.from(csv(later)) });
      check("the same file later: one new, one changed", await s.until(async () => /1 job to add/.test(await page.locator(".md-look").innerText()) && /1 job already here with something different/.test(await page.locator(".md-look").innerText())), await page.locator(".md-sheet").innerText()); await shot("sent-again");
      await s.to("built"); check("the gap is gone once software keeps the list", !/Job board/.test((await s.text()).split("What's missing")[1].split("Your software")[0]), (await s.text()).slice(0, 900)); await shot("gap-gone");
    },
  },
  {
    surface: "app", name: "two-lists-fit", says: "two lists on the map fit the software the same: neither is guessed, and each is one press",
    widths: ["desktop"], world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      const yard = (name, mark) => [name, [["Frame no", "Customer", "Due"], ...[1, 2, 3, 4].map((i) => [`${mark}-${i}`, WHO[i % 4], day(i * 2)])]], s = await shop({ page, url, world }, [SALES, yard("North yard.csv", "N"), yard("South yard.csv", "S")]), ai = assistant(await world.app.connect(url)), body = () => page.frameLocator(".md-box iframe").locator("body").innerText(), around = page.locator(".md-sheets");
      await ai.start(); const kinds = Object.keys((await s.setup()).kinds); check("they are two lists", kinds.length === 2, JSON.stringify((await s.setup()).pile));
      const wrote = await ai.use("software_write", { files: { ...KEEPS(), "manifest.json": JSON.stringify({ ...JSON.parse(KEEPS()["manifest.json"]), adds: [{ id: "awning_job", name: "Frame", plural: "Frames", means: "one frame", key: "job", sheet: { job: "Frame no", customer: "Customer", due: "Due" }, properties: { job: { type: "text", means: "its number" }, customer: { type: "text", means: "who it is for" }, what: { type: "text", means: "what is made" }, stage: { type: "text", means: "how far it is" }, due: { type: "date", means: "the day it goes up" } } }], reads: {} }) } });
      check("their LLM hears that the owner is asked", /Not in yet: frames/.test(wrote.says) && /asks the owner which/.test(wrote.says), wrote.says);
      await s.to("business?piece=p1&draft=1"); check("neither is guessed", await s.until(async () => /^0 jobs/.test(await body()) && /2 of your lists fit this one/.test(await around.innerText())), await around.innerText()); await atBoth(page, (w) => shot(`asked-${w}`));
      await around.getByRole("button", { name: "Bring in 4 lines from South yard.csv" }).click(); check("one press brings the one they pick", await s.until(async () => /^4 jobs/.test(await body()) && /S-4/.test(await body()) && !/N-1/.test(await body()) && /4 frames came in from South yard\.csv\./.test(await around.innerText())), `${await body()} ${await around.innerText()}`); await atBoth(page, (w) => shot(`picked-${w}`));
    },
  },
  {
    surface: "app", name: "mouse-faults", says: "the faults a mouse-only tester met, gone on another trade: every list kept by hand is offered, nothing is sorted by a guess, a customer's page says which list is the older, all of a wide list is there, a question reads their own lists and then the software that keeps them, a search opens the very thing, a newer file of a list is said until it is brought in, and what a manager's file changed is told like a typed change",
    widths: ["desktop"], world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      const s = await shop({ page, url, world }, [MIXED, CREW, CARE, PEOPLE]), ai = assistant(await world.app.connect(url)), looked = (name) => atBoth(page, (w) => shot(`${name}-${w}`)); await ai.start();
      // 1: a list with nothing on it but days and trucks is offered like any other, by its file, wherever what is missing is said
      for (const [name, hash] of [["today", "today"], ["hubris", "built"], ["poneglyph", "business"]]) { await s.to(hash); const t = await s.text(); for (const f of ["This week.csv", "Wash list.csv"]) check(`${name}: ${f} is offered`, t.includes(`tracked by hand on ${f}`), t.slice(0, 900)); await looked(name); }
      await s.to("business?files=1"); check("each list's name is whole on Files", /Customers on your list/.test(await page.locator(".om-graph").textContent()), await page.locator(".om-graph").textContent()); await looked("files");
      // 4: their sales file says what each item is, so nothing of ours is put beside it to keep
      await s.to("business?thing=item"); { const t = await s.text(); check("items go by their own category and no guess waits for a yes", !/Keep all|Lumber|Pantry|Furniture|Machine shop/.test(t), t.slice(0, 900)); } await looked("items");
      await s.to("business?thing=customer"); { const t = await s.text(); check("nor are customers sorted by the sound of their names", !/Keep all|Machine shop|City or government|Property manager/.test(t), t.slice(0, 900)); }
      // 8: ten columns, and every one can be read: five beside the details, the rest one press away
      const cut = () => page.evaluate(() => [...document.querySelectorAll(".om-main .ws-card .ws-scroll")].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.closest(".ws-card").querySelector("h2")?.innerText));
      await s.to("business?thing=customer&key=Linden%20Cafe"); await atBoth(page, async (w) => { await page.locator(".om-cols").first().scrollIntoViewIfNeeded(); await shot(`customer-${w}`); check(`at ${w} no table on a customer's page runs off its card`, !(await cut()).length, JSON.stringify(await cut())); });
      await page.getByRole("link", { name: /more columns?$/ }).first().click(); check("the rest of the columns are one press away", await s.until(async () => /Bring the long ladder/.test(await s.text()) && /Who washes it/i.test(await s.text())), (await s.text()).slice(0, 900)); await looked("columns");
      // 6: a question about their own list is answered from it
      const ask = async (words) => { await s.to(`business?q=${encodeURIComponent(words)}`); return s.text(); };
      { const t = await ask("how many washes does Ray have"); check("how many of their own list", /\b4\b/.test(t) && !/can't place|couldn't/i.test(t), t.slice(0, 1200)); await looked("asked"); }
      { const t = await ask("which washes are at Linden Cafe"); check("which of their own list", /W-31/.test(t) && !/W-32/.test(t) && !/can't place/i.test(t), t.slice(0, 1200)); }
      // their LLM writes software for the washes, and it goes on with the eight in it
      const made = (body) => page.evaluate((m) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: m }) }).then((r) => r.json()), body);
      const wrote = await ai.use("software_write", { files: WASHES() }); check("the piece is written and filled", /8 washes/i.test(wrote.says ?? ""), wrote.says); await s.to("business?piece=p1&draft=1"); await page.getByRole("button", { name: "Turn it on" }).first().click(); const panel = page.locator(".md-ask, .md-on, .ws-card").filter({ hasText: /Turn on/ }).first(); await panel.waitFor();
      { const t = await s.text(); check("no name in braces on the panel that turns it on", !/[{}]/.test(t) && /is due a wash/.test(t), t.slice(0, 1800)); } await looked("turn-on");
      const on = await made({ do: "on", piece: "p1", n: 1, keep: true }); check("it is on", !on.say, JSON.stringify(on));
      // 3: the same things on two lists now: a customer's page says which is the older, and so does the form of a rule
      await s.to("business?thing=customer&key=Linden%20Cafe"); { const t = await s.text(); check("a customer's page says which list is the older one, and where the newest is", /Wash board keeps these now, so what stands here is how the sheet had it/.test(t) && await page.locator("details.om-older-d:not([open])").count() === 1, t.slice(0, 1500)); } await atBoth(page, async (w) => { await page.locator("details.om-older-d").scrollIntoViewIfNeeded(); await shot(`older-${w}`); });
      await s.to("business?rule=new"); { const names = await page.locator('select[name="about"] option').allInnerTexts(); check("so does Add a rule, which says where the newest is kept", names.includes("Washes, the older list") && !names.includes("Washes") && /kept in Wash board, which sets its own reminders and rules/.test(await s.text()), JSON.stringify(names)); } await looked("rule");
      // 7: a thing found by search opens that very thing, though the board opens on what is near and it is far off
      await ask("W-38"); await looked("found"); await page.locator('a[href*="at="]').filter({ hasText: "W-38" }).first().click(); const one = page.locator(".md-one"); await one.waitFor();
      check("what search found stands over the software, with what it says now", /W-38/.test(await one.innerText()) && /Union Bakery/.test(await one.innerText()) && /Next wash due/.test(await one.innerText()), await one.innerText()); await wait(800); await looked("one"); await one.getByRole("button", { name: "Close" }).click(); check("and is put away in one press", await s.until(async () => !(await one.count())), `${page.url()} ${await page.locator("[data-made]").evaluate((e) => e.outerHTML.slice(0, 200))}`);
      // 9: what is asked about the washes is answered from the software, and moves with it
      const wash = async (job, more) => { const one = (await world.app.built.entries(world.app.id, ["wash_due"])).find((e) => e.name === job); return made({ do: "save", piece: "p1", n: 1, ops: [{ do: "edit", kind: "wash_due", key: one.key, was: Object.fromEntries(Object.keys(more).map((p) => [p, one.row[p] ?? null])), values: more }] }); };
      { const t = await ask("which washes are at Linden Cafe"); check("the software answers", /From: Wash board, as it stands now/.test(t) && /W-31/.test(t), t.slice(0, 900)); } { const r = await wash("W-31", { customer: "Union Bakery" }); check("a change made in the software is kept", !r.say, JSON.stringify(r)); }
      { const t = await ask("which washes are at Linden Cafe"); check("and the answer moves with it", /W-35/.test(t) && !/W-31/.test(t.split("found for")[0]), t.slice(0, 900)); await looked("asked-software"); }
      // 10: one line over the map for what software keeps. Somebody on the team sends a newer file of it: what isn't in the software is said, and never called the older
      const over = async () => (await page.locator(".ow-reach").allInnerTexts()).map((x) => x.trim()).filter(Boolean); await s.to("business"); check("the map has one line for what software keeps", (await over()).length === 1 && /^Kept in your software now: .+ in Wash board\.$/.test((await over())[0]), JSON.stringify(await over())); { const boxes = (await page.locator(".om-graph .om-node-t").allTextContents()).filter((t) => t === "Washes"); check("and one box for that list, the live one", boxes.length === 1 && (await page.locator(".om-graph .om-node", { hasText: "Washes" }).getAttribute("aria-label")).startsWith("8 "), boxes.join("|")); }
      const two = CARE[1].map((r) => r.map(String)); two[3][3] = "Canvas, red"; two[3][6] = day(90); two.push(["W-39", WHO[1], "40 Main Street", "Navy acrylic", "Steel", day(-3), day(200), "Jo", "Millbrook", ""]);
      await s.to("business", "manager"); await page.locator(".ow-add input[data-upload]").setInputFiles({ name: "Wash list.csv", mimeType: "text/csv", buffer: Buffer.from(csv(two)) }); const list = Object.entries((await s.setup()).pile).find(([, x]) => x.files.includes("Wash list.csv"))[0];
      check("the manager's file is in", await s.until(async () => (await s.setup()).entered[list].length === 9), JSON.stringify((await s.setup()).own_sheets?.[list])); await wait(800); await looked("sent-by-manager"); check("the manager is offered nothing that is the owner's", !/bring it in/i.test(await s.text()), JSON.stringify(await over()));
      await s.to("business"); check("the map says the newer file isn't in the software, with the press", (await over()).length === 2 && /^Wash list\.csv came in .+ from .+\. 1 new line and 1 changed one aren't in Wash board yet\. See it and bring it in$/.test((await over())[1]), JSON.stringify(await over())); await looked("newer-map");
      await s.to(`business?thing=${list}`); check("so does the list, in one line, and it isn't called the older", (await over()).length === 1 && /aren't in Wash board yet/.test((await over())[0]) && !/older list/i.test(await s.text()), JSON.stringify(await over())); await looked("newer-list");
      // 11: what that file changed is said as a typed change is, in all three places, and can be put back
      const was = (t) => /Ray|Jo|Sam|manager/i.test(t) && /Forest vinyl|Navy acrylic/.test(t) && /Canvas, red/.test(t); { const t = await page.locator("[data-line-changes]").first().innerText(); check("Changed by your team says what the file changed, was and is", was(t) && /Wash list\.csv/.test(t), t); } await page.locator("[data-line-changes]").first().scrollIntoViewIfNeeded(); await looked("changed-by-team");
      await s.to(`business?thing=${list}&key=W-33`); { const t = await page.locator("[data-line-changes]").first().innerText(); check("so does the thing's own page", was(t) && /Put it back/.test(t), t); } await page.locator("[data-line-changes]").first().scrollIntoViewIfNeeded(); await looked("changed-here");
      await s.to("business?moved=1"); { const t = await s.text(); check("and What came in", /Canvas, red/.test(t), t.slice(0, 1800)); } await looked("what-came-in");
      // the press: the software opens on that very file, line by line, and Add keeps it, with the way back out
      await s.to("business"); await page.getByRole("link", { name: "See it and bring it in" }).click(); await page.locator(".md-look").waitFor(); { const t = await page.locator(".md-look").innerText(); check("the press shows the file line by line in the software", /1 wash to add/.test(t) && /1 wash already here with something different/.test(t), t.slice(0, 900)); } await looked("bring-in"); check("nothing is in yet", (await world.app.built.entries(world.app.id, ["wash_due"])).length === 8);
      await page.locator(".md-look").getByRole("button", { name: /^Add 1 wash/ }).click(); check("one press brings it in, with the way back out", await s.until(async () => (await world.app.built.entries(world.app.id, ["wash_due"])).length === 9) && await s.until(async () => /Take it back out/.test(await page.locator("[data-made]").innerText())), await page.locator("[data-made]").innerText()); await wait(600); await looked("brought-in");
      check("what was changed in the software stands", (await world.app.built.entries(world.app.id, ["wash_due"])).find((e) => e.name === "W-31").row.customer === "Union Bakery"); await s.to("business"); check("and the map has its one line again", (await over()).length === 1, JSON.stringify(await over()));
      // 12: taking the manager's file back out says what will really happen
      { const say = await page.locator("[data-pile-out]").first().getAttribute("data-ask"); check("taking it out says what stays", /stay/i.test(say) && !/stops showing/.test(say), say); await page.locator("[data-pile-out]").first().click(); await looked("take-out"); }
    },
  },
];
