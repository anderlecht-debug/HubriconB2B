/**
 * What an owner of a parts wholesaler, with a mouse alone, found wrong in Hubris, in a sheet brought in, in the checks, and on their staff's screens
 * (2026-12-30), as journeys of the signed-in app in the shape journeys.mjs says. Every business and name is invented.
 */
import { assistant } from "../trial/connector.mjs";

const SIZES = [{ width: 1440, height: 900 }, { width: 1280, height: 800 }];
/** The page at both sizes, each settled: a new width draws it again, once, 150 ms after it (assets/owner-app.js). */
export async function atBoth(page, act) {
  for (const size of SIZES) { await page.setViewportSize(size); await page.waitForTimeout(500); await act(`${size.width}`, size); }
  await page.setViewportSize(SIZES[0]); await page.waitForTimeout(500);
}
const untilOf = (page) => async (fn, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms; await page.waitForTimeout(150)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
const small = (id, name = `Kept ${id}`) => ({ "manifest.json": JSON.stringify({ name, does: "Keeps one thing.", adds: [{ id, name: "Thing", plural: "Things", means: "one thing we keep", key: id, properties: { [id]: { type: "text", means: "which one" } } }], changes: [{ kind: id, may: ["add"], roles: [] }], open_to: [] }), "index.html": "<main><p>One thing.</p></main>", "app.js": "await hub.ready;" });

/** What an owner types in Hubris, each kept by hand today. */
// the latest stands first in the list, so the one asked first here is the one the page meets first
const ASKS = ["which skid is on which bench", "who has which loaner pump and when it is due back", "when each test gauge was last checked", "which special orders came in and nobody called", "who opens the yard on which day", "which truck has which toolbox", "what each well was fitted with", "which quotes are waiting on a drawing", "who is trained on the pipe threader", "which returns wait on the maker", "what is on each shelf of the back room", "which keys are out"].map((x) => `Keep track of ${x}`), ONE = 6, TWO = 5;

// ── a shop with eight sheets of its own, all made up here ──
const WHO = ["Brindle & Daughters Well Drilling", "Oakhollow Water District Number Four", "Fernley Greenhouses", "Marsh End Cattle Company", "Pellham Vineyards", "Saltmarsh Turf Farm"], FROM = ["Corwick Valve & Fitting Supply", "Lindle Pump Manufacturing", "Orrway Controls"];
const THING = Array.from({ length: 9 }, (_, i) => `HX-${100 + i * 7}`), day = (i) => `2026-0${1 + (i % 6)}-${String(1 + (i * 5) % 27).padStart(2, "0")}`, sheet = (name, head, n, row) => ({ name, mimeType: "text/csv", buffer: Buffer.from([head, ...Array.from({ length: n }, (_, i) => row(i))].map((r) => r.map((c) => (/[",]/.test(String(c)) ? `"${c}"` : c)).join(",")).join("\n")) });
const NOTES = ["still at the north pens, ask for Dell at the gate", "came back dirty and one hose short", "", "called twice and left word"];
const SHEETS = [
  sheet("Sales by customer.csv", ["Invoice", "Date", "Customer", "Item", "Qty", "Rate", "Amount"], 90, (i) => [7000 + i, day(i), WHO[i % 6], THING[i % 9], 1 + (i % 4), (20 + (i % 9)).toFixed(2), ((1 + (i % 4)) * (20 + (i % 9))).toFixed(2)]),
  sheet("Purchases by vendor.csv", ["Bill", "Date", "Vendor", "Item", "Qty", "Cost", "Amount"], 27, (i) => [`B-${400 + i}`, day(i), FROM[i % 3], THING[i % 9], 10, (11 + (i % 9)).toFixed(2), (10 * (11 + (i % 9))).toFixed(2)]),
  sheet("Stock list.csv", ["Item", "Bin", "On hand", "Min", "Vendor"], 24, (i) => [THING[i] ?? `HY-${i}`, `A-${i + 1}`, 3 + i, i % 2 ? 2 : 14, FROM[i % 3]]),
  sheet("Loaner pumps.csv", ["Tag", "What", "Who has it", "Went out", "Due back", "Came back", "Where it stands", "Notes"], 8, (i) => [`LN-${i + 1}`, ["3HP trash pump", "4in PTO pump", "Flow meter clamp-on"][i % 3], WHO[i % 6], day(i), day(i + 7), i % 3 ? "" : day(i + 5), `Yard ${i + 1}`, NOTES[i % 4]]),
  sheet("Warranty returns.csv", ["Claim", "Customer", "Item", "Vendor", "Sent", "Status"], 10, (i) => [`W-${i + 1}`, WHO[i % 6], THING[i % 9], FROM[i % 3], day(i), ["Waiting", "Credited"][i % 2]]),
  sheet("Special orders.csv", ["Order no", "Customer", "Item", "Need by", "Came in"], 12, (i) => [`SP-${50 + i}`, WHO[i % 6], THING[i % 9], day(i + 2), i % 2 ? day(i + 1) : ""]),
  sheet("Bench tests.csv", ["Test", "Customer", "Item", "Bench", "Tested on", "Passed"], 11, (i) => [`BT-${i + 1}`, WHO[i % 6], THING[(i * 2) % 9], `Bench ${1 + (i % 3)}`, day(i), i % 4 ? "Yes" : "No"]),
  sheet("Customer wells.csv", ["Well", "Customer", "Pump in it", "Depth ft", "Set on"], 9, (i) => [`Well ${i + 1}`, WHO[i % 6], THING[(i * 4) % 9], 120 + i * 15, day(i)]),
];
/** One more, whose lines are called by what they are: names of two lines on the drawing, every one promised for a day gone by. */
const LONG = ["Job,Customer,Promised,Finished", ...["Twin casing headframe for well four", "Pump house door and lifting frame", "Galvanized intake screen and collar", "Trailer hitch for the big trash pump", "Pipe rack for the north side yard", "Spare drive coupling and key set", "Concrete vault lid with lifting eyes", "Pressure tank stand, painted gray", "Long suction lance with foot valve"].map((t, i) => `"${t}","${WHO[i % 6]}",2026-0${1 + (i % 5)}-12,`)].join("\n");
/** Sent all at once on the first screen, read, and past setup. */
async function shopIn(page, url, check) {
  await page.goto(url, { waitUntil: "load" }); await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
  await page.locator("input[data-upload]:not([webkitdirectory])").first().setInputFiles(SHEETS);
  check("the sheets are on the map", await page.locator(".om-graph").first().waitFor({ timeout: 60000 }).then(() => true, () => false), (await page.locator(".ow-app[data-room]").first().innerText()).slice(0, 600));
}
/** How far the first look at the map goes past the foot of the window, with nothing scrolled: the drawing, and what is missing beside it with its first button. */
const past = (page) => page.evaluate(() => Math.round(Math.max(...[".om-canvas", ".om-graph", ".om-next [data-gap-build]"].map((q) => document.querySelector(q).getBoundingClientRect().bottom)) - innerHeight));
/** Past setup, on the map of later, where the business stands by name too. */
async function byName(page, url) { await page.getByRole("button", { name: "Open Today" }).click(); await page.locator('.ow-app[data-room="home"]').waitFor(); await page.goto(`${url}/?by-name#business`, { waitUntil: "load" }); await page.locator(".mm-w").first().waitFor({ timeout: 60000 }); }
const listOf = (page, name) => page.locator(".om-side a", { hasText: name }).first().getAttribute("href");
/** Every word of the drawing another line runs under, and every mark that stands on something, measured on what the browser drew. */
const crossed = (page) => page.locator(".om-graph").first().evaluate((svg) => {
  const lines = [...svg.querySelectorAll(".om-edge")].map((e) => ({ e, at: Array.from({ length: 201 }, (_, i) => e.getPointAtLength((e.getTotalLength() * i) / 200)) }));
  const marks = [...svg.querySelectorAll(".om-word")], boxes = [...svg.querySelectorAll(".om-node-b")], hit = (p, q) => p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
  // a mark with no word in it is a solid pill on top of the lines: one that passes is hidden behind it, and no pill may stand on a box or on another pill
  const solid = (t) => { const r = t.querySelector("rect"), f = r && getComputedStyle(r).fill; return r && !t.querySelector("text") && /^rgb\(/.test(f) && lines.every(({ e }) => e.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); };
  return marks.flatMap((t, i) => { if (solid(t)) { const r = t.querySelector("rect").getBBox(), on = [...boxes, ...marks.slice(i + 1).map((m) => m.querySelector("rect"))].filter((x) => hit(r, x.getBBox())).length; return on ? [`the mark from ${t.dataset.a} to ${t.dataset.b} stands on ${on}`] : []; } const b = t.getBBox(), n = lines.filter(({ e, at }) => (e.dataset.a !== t.dataset.a || e.dataset.b !== t.dataset.b) && at.some((q) => q.x > b.x && q.x < b.x + b.width && q.y > b.y && q.y < b.y + b.height)).length; return n ? [`${t.textContent}, ${t.dataset.a} to ${t.dataset.b}: ${n}`] : []; });
});
/** Every box of the business as it runs whose words come nearer than 5 px to its edge, and every heading that is cut. */
const tight = (page) => page.locator(".mm-w").first().evaluate((w) => [...[...w.querySelectorAll(".mm-n")].flatMap((n) => { const b = n.getBoundingClientRect(), x = n.querySelector(".mm-n-w").getBoundingClientRect(), k = Math.min(x.top - b.top, b.bottom - x.bottom); return k < 5 ? [`${n.innerText.replace(/\s+/g, " ")}: ${k.toFixed(1)} px`] : []; }),
  ...[...w.querySelectorAll(".mm-h b")].flatMap((b) => (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1 ? [`cut: ${b.textContent}`] : []))]);

export const SIX_B = [
  {
    surface: "app", name: "two-asked", says: "Build it pressed on two gaps, and the LLM answers the second: only that one says so, and the list of gaps stays open where it was being read",
    world: { builder: true },
    async go({ page, url, world, check, shot }) {
      const until = untilOf(page), ai = assistant(await world.app.connect(url)); await ai.start();
      await page.goto(`${url}/#built`, { waitUntil: "load" }); await page.waitForSelector(".ow-app[data-room]");
      // said in the owner's own words, enough of them that the list folds and scrolls
      const ids = await page.evaluate(async (xs) => { const out = []; for (const words of xs) { const r = await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gap: { do: "say", words } }) }); out.push(new URLSearchParams((await r.json()).open.split("?")[1]).get("build").slice(4)); } return out; }, ASKS);
      await page.goto(`${url}/?again#business`, { waitUntil: "load" }); const card = page.locator("[data-missing]"); await card.waitFor(); await page.waitForTimeout(500);
      const more = card.locator(".op-more"); if (await more.count()) await more.locator("summary").click(); const row = (i) => card.locator(`[data-gap-row="${ids[i]}"]`);
      const asked = []; await page.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.copied = t; }; });
      for (const i of [ONE, TWO]) { await row(i).locator("[data-gap-build]").click(); await row(i).locator("[data-give] [data-mcp-copy]").click(); asked.push(/Hubricon request ([\w-]+)\)/.exec(await page.evaluate(() => window.copied))[1]); }
      const place = () => row(ONE).evaluate((x) => Math.round(x.getBoundingClientRect().top - x.closest("[data-missing]").getBoundingClientRect().top)), top = await card.evaluate((x) => x.scrollTop), was = await place(); await shot("both-asked");
      await page.waitForTimeout(7000);   // it has looked once and found nothing
      const wrote = await ai.use("software_write", { files: small("bolt"), asked: "Keep one thing.", request: asked[1] });
      check("the second one's row has the software", wrote.ok && await until(async () => (await row(TWO).locator('a[href*="piece=p1"]').count()) > 0), await row(TWO).innerText());
      await page.waitForTimeout(6000); await shot("second-answered");
      check("the first one's never does", (await row(ONE).locator('a[href*="piece="]').count()) === 0 && !/wrote it/.test(await row(ONE).innerText()), await row(ONE).innerText());
      check("the rest of the gaps are still open, where they were being read", (await more.getAttribute("open")) != null && top > 0 && Math.abs((await place()) - was) < 4, `scrolled ${top}, the first one at ${was}, now ${await place()}, open: ${await more.getAttribute("open")}`);
    },
  },
  {
    surface: "app", name: "sheet-one-press", says: "a newer sheet brought into their software: what is ticked is what the one button does and says, before and after, and what somebody typed there since is shown unticked and stays",
    widths: ["desktop"], world: { builder: true },
    async go({ page, url, world, check, shot }) {
      const until = untilOf(page), ai = assistant(await world.app.connect(url)), T = (means) => ({ type: "text", means }); await ai.start();
      const files = { "manifest.json": JSON.stringify({ name: "Bench board", does: "Every job by the step it is at.", adds: [{ id: "bench_job", name: "Job", plural: "Jobs", means: "one job on a bench", key: "job", properties: { job: T("its number"), step: T("the step it is at"), bench: T("which bench it is on") } }], changes: [{ kind: "bench_job", may: ["add", "edit"], roles: [] }], open_to: [] }),
        "index.html": "<main><div id=list></div></main>", "app.js": `async function load() { const { rows } = await hub.read({ kind: "bench_job", sort: "job" }); kit.table("#list", { rows, columns: [{ name: "Job", of: "job" }, { name: "Step", of: "step" }, { name: "Bench", of: "bench" }], empty: "No jobs yet." }); } hub.changed(load); await load();` };
      const wrote = await ai.use("software_write", { files }); check("the software is written", wrote.ok, wrote.says);
      await page.goto(`${url}/#business`, { waitUntil: "load" }); await page.waitForSelector(".ow-app[data-room]");
      const made = (body) => page.evaluate(async (m) => { const r = await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: m }) }); return r.json(); }, { piece: "p1", n: 1, ...body });
      await made({ do: "on" }); await page.goto(`${url}/#business?piece=p1`, { waitUntil: "load" });
      const text = () => page.frameLocator(".md-box iframe").locator("body").innerText(), panel = page.locator(".md-sheet"), said = () => page.locator(".md-said").innerText();
      const put = async (name, rows) => { await page.locator(".md-top").getByRole("button", { name: "Bring in a spreadsheet" }).click(); await panel.locator("input[type=file]").setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(["Job,Step,Bench", ...rows].join("\n")) }); await panel.locator(".md-look").waitFor(); };
      await until(async () => /No jobs yet/.test(await text())); await put("Board week 1.csv", ["B-1,Cutting,North", "B-2,Welding,South", "B-3,Welding,East", "B-4,Cutting,West"]); await panel.getByRole("button", { name: "Add 4 jobs" }).click(); await until(async () => /B-4/.test(await text()));
      // somebody moves one in the software itself
      const rows = (await made({ do: "read", asks: { kind: "bench_job", limit: 20 } })).read.rows, three = rows.find((r) => r.job === "B-3"); await made({ do: "save", ops: [{ do: "edit", kind: "bench_job", key: three.key, was: { step: "Welding" }, values: { step: "Painting" } }] });
      await put("Board week 2.csv", ["B-1,Shipped,North", "B-2,Painting,South", "B-3,Testing,East", "B-4,Cutting,West", "B-5,Cutting,North"]);
      const line = (job) => panel.locator("li", { hasText: `${job}: ` }).getByRole("checkbox"), main = () => panel.locator(".md-acts .ws-btn-1").first().innerText(); await atBoth(page, (w) => shot(`look-${w}`));
      check("the two that differ are ticked, and the button says them with the new one", (await line("B-1").isChecked()) && (await line("B-2").isChecked()) && (await main()) === "Add 1 job and change 2", await panel.innerText());
      check("the one moved here is shown, unticked, with why", !(await line("B-3").isChecked()) && /from Painting to Testing/.test(await panel.innerText()) && /stays unless you tick it/.test(await panel.innerText()), await panel.innerText());
      await line("B-3").click(); check("ticked, the button counts it", await until(async () => (await main()) === "Add 1 job and change 3"), await main());
      await line("B-3").click(); await until(async () => (await main()) === "Add 1 job and change 2"); await line("B-2").click(); check("one unticked, the button leaves it out", await until(async () => (await main()) === "Add 1 job and change 1"), await main());
      await panel.locator('input[data-line="3"]').click(); await until(async () => (await main()) === "Add 1 job and change 2");
      await panel.locator(".md-acts .ws-btn-1").first().click(); check("one press did all of it, and the note says all of it", await until(async () => /1 job added, 2 jobs changed\./.test(await said())), await said());
      check("what was moved here is as it was left", await until(async () => /B-1\s+Shipped/.test(await text())) && /B-2\s+Painting/.test(await text()) && /B-3\s+Painting/.test(await text()) && /B-5/.test(await text()), await text()); await atBoth(page, (w) => shot(`kept-${w}`));
    },
  },
  {
    surface: "app", name: "even-looks", says: "a shop's own eight sheets: no heading or box of the map cut or crowded, no line through a word, no column lost off the side, and nothing touching at either size",
    widths: ["desktop"], world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      const until = untilOf(page); await shopIn(page, url, check);
      await atBoth(page, async (w) => { await page.locator(".om-graph").first().evaluate((g) => g.closest(".om-canvas").scrollIntoView({ block: "start" })); await shot(`graph-${w}`); const x = await crossed(page); check(`${w}: no line runs through another's word, and no mark stands on a box or another mark`, x.length === 0, x.join(" | ")); });
      // every list kept by hand in, and the whole of the business as it runs is on the screen
      await atBoth(page, async (w) => { await page.evaluate(() => scrollTo(0, 0)); await shot(`whole-${w}`); const foot = await past(page); check(`${w}: the map is whole on the screen`, foot <= 0, `${foot} px past the foot`); });

      const loans = await listOf(page, /Loaner/); await page.goto(`${url}/${loans}`, { waitUntil: "load" }); await page.locator(".om-main .ws-table").first().waitFor();
      await atBoth(page, async (w) => { await shot(`list-${w}`); const cut = await page.locator(".om-main .ws-scroll").first().evaluate((b) => b.scrollWidth - b.clientWidth); check(`${w}: a list of nine columns is all there, its notes on two lines where they need it`, cut <= 1, `${cut} px of it past the edge`); });
      const one = await page.locator(".om-main .ws-table tbody a").first().getAttribute("href");
      await page.goto(`${url}/?again`, { waitUntil: "load" }); await byName(page, url);
      await atBoth(page, async (w) => { await page.locator(".mm-d").scrollIntoViewIfNeeded(); await shot(`map-${w}`); const t = await tight(page); check(`${w}: the map's headings are whole and its boxes have room`, t.length === 0, t.join(" | ")); });

      await page.goto(`${url}/as/sales`, { waitUntil: "load" }); await page.waitForURL(`${url}/app`); await page.goto("about:blank"); await page.goto(`${url}/app${one}`, { waitUntil: "load" }); await page.locator(".om-obj").waitFor();
      await atBoth(page, async (w) => { await shot(`one-${w}`); const gap = await page.evaluate(() => document.querySelector(".om-obj").getBoundingClientRect().top - document.querySelector(".om-thing-h").getBoundingClientRect().bottom); check(`${w}: a page with no buttons keeps its details off its heading`, gap >= 12 && (await page.locator(".om-obj-acts").count()) === 0, `${gap} px, ${await page.locator(".om-obj-acts").count()} rows of buttons`); });

      await page.goto(`${url}/as/manager`, { waitUntil: "load" }); await page.waitForURL(`${url}/app`); await page.goto("about:blank"); await page.goto(`${url}/app#wiring`, { waitUntil: "load" }); const files = page.locator('[data-st="files"]'); await files.waitFor();
      check("a manager reads which files are in and is offered none of the owner's to take out", /Sales by customer\.csv/.test(await files.innerText()) && (await files.locator("[data-file-out]").count()) === 0, await files.innerText());
      await atBoth(page, async (w) => { await files.locator("[data-said]").evaluate((p) => { p.textContent = "Reading Sales by customer.csv, and putting what is new on your map."; }); await shot(`settings-${w}`);
        const r = await files.evaluate((f) => { const b = (q) => f.querySelector(q).getBoundingClientRect(); return { under: b("[data-said]").top - b(".st-h").bottom, lines: [...f.querySelectorAll(".wr-said")].map((x) => x.getBoundingClientRect().height) }; }); check(`${w}: what happened stands under the files and squeezes none of them`, r.under >= 0 && r.lines.every((h) => h < 24), JSON.stringify(r)); });
    },
  },
  {
    surface: "app", name: "long-names", says: "a shop's sales and a list kept by hand whose lines have long names, all past their day: each name and what is wrong under it have room, and the map is whole on the screen",
    widths: ["desktop"], world: { fresh: true },
    async go({ page, url, check, shot }) {
      await page.goto(url, { waitUntil: "load" }); await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
      await page.locator("input[data-upload]:not([webkitdirectory])").first().setInputFiles([SHEETS[0], { name: "Fab shop jobs.csv", mimeType: "text/csv", buffer: Buffer.from(LONG) }]); await page.locator(".om-graph").first().waitFor({ timeout: 60000 });
      await atBoth(page, async (w) => { await page.evaluate(() => scrollTo(0, 0)); await shot(`first-${w}`); const foot = await past(page); check(`${w}: the map is whole on the screen, with what is missing beside it`, foot <= 0, `${foot} px past the foot`); });
      await byName(page, url);
      await atBoth(page, async (w) => { await page.locator(".mm-d").scrollIntoViewIfNeeded(); await shot(`map-${w}`); const t = await tight(page);
        if (w === "1280") { const two = await page.locator(".mm-n.is-wrong .mm-n-t").evaluateAll((l) => l.filter((t) => t.getBoundingClientRect().height > 30).length); check("names of two lines on the drawing have something wrong", two >= 2, String(two)); }
        check(`${w}: every name and what is wrong under it have room`, t.length === 0, t.join(" | ")); });
    },
  },
  {
    surface: "app", name: "made-room", says: "their software with a sheet open beside a table: every row's button is whole and no day runs into the next; and what it will say on Today keeps the day off the words",
    widths: ["desktop"], world: { builder: true, today: "2026-12-29" },
    async go({ page, url, world, check, shot }) {
      const until = untilOf(page), ai = assistant(await world.app.connect(url)), T = (means, type = "text") => ({ type, means }); await ai.start();
      const files = { "manifest.json": JSON.stringify({ name: "Call board", does: "Every order that came in, and who was called.", adds: [{ id: "call_line", name: "Line", plural: "Lines", means: "one order to call about", key: "so", properties: { so: T("its number"), who: T("who it is for"), what: T("what it is"), need_by: T("day needed", "date"), came_in: T("day it came in", "date"), note: T("what to know") } }], changes: [{ kind: "call_line", may: ["add", "edit"], roles: [] }], today: [{ kind: "call_line", when: [{ property: "need_by", op: "<", value: "today" }], title: "{so} for {who} is past the day it was needed", day: "need_by" }], open_to: [] }),
        "index.html": "<main><div id=go></div><div id=list></div></main>", "app.js": `const add = async () => { const me = await hub.me(), on = (n) => new Date(Date.parse(me.today) + n * 864e5).toISOString().slice(0, 10); await hub.save(["Brindle & Daughters Well Drilling", "Oakhollow Water District", "Fernley Greenhouses"].map((who, i) => ({ do: "add", kind: "call_line", values: { so: "SO-90" + i, who, what: "HX-107 seal kit", need_by: on(9 + i * 9), came_in: on(-3 - i), note: "hold for Dag" } }))); await load(); };
document.querySelector("#go").replaceChildren(kit.button("Add three", add));
const call = (r) => kit.open({ title: "Who did you talk to? " + r.so, fill: (el) => kit.form(el, { fields: [{ id: "note", label: "Who you talked to" }], save: "Save the call", onSave: async () => {} }) });
async function load() { const { rows } = await hub.read({ kind: "call_line", sort: "so" }); kit.table("#list", { rows, columns: [{ name: "SO", of: "so" }, { name: "Customer", of: "who", wide: 2 }, { name: "Item", of: "what", wide: 2 }, { name: "Need by", of: "need_by", type: "date" }, { name: "Came in", of: "came_in", type: "date" }, { name: "Who called / talked to", of: () => "", wide: 2 }, { name: "Note", of: "note" }, { name: "Next", of: (r) => kit.button("Called them", () => call(r)) }], empty: "None yet." }); } hub.changed(load); await load();` };
      const wrote = await ai.use("software_write", { files }); check("the software is written", wrote.ok, wrote.says);
      await page.goto(`${url}/#business?piece=p1`, { waitUntil: "load" }); const f = page.frameLocator(".md-box iframe"); await f.getByRole("button", { name: "Add three" }).click(); await f.getByText("SO-902").waitFor();
      const open = f.locator(".k-side"), rows = () => f.locator(".k-table").evaluate((t) => { const box = t.getBoundingClientRect(); return [...t.querySelectorAll("tbody tr")].flatMap((r) => { const b = r.querySelector(".k-btn").getBoundingClientRect(), days = [...r.querySelectorAll(".is-day")]; return [...(b.right > box.right + 0.5 ? [`button ${Math.round(b.right - box.right)} px past the edge`] : []), ...days.filter((d) => d.scrollWidth > d.clientWidth + 1).map((d) => `${d.textContent} runs over`)]; }); });
      await atBoth(page, async (w) => {
        const was = await rows(); check(`${w}: with nothing beside it every button is whole`, was.length === 0, was.join(" | "));
        await f.getByRole("button", { name: "Called them" }).first().click(); await open.waitFor(); await page.waitForTimeout(400); await shot(`beside-${w}`); const now = await rows(); check(`${w}: with the sheet open too`, now.length === 0, now.join(" | "));
        await open.getByRole("button", { name: "Close" }).click(); await open.waitFor({ state: "detached" });
      });
      const says = page.locator(".md-today li:has(b)"); check("three days ahead are told", await until(async () => (await says.count()) === 3), await page.locator(".md-today").innerText().catch(() => "none"));
      await atBoth(page, async (w) => { await says.first().scrollIntoViewIfNeeded(); await shot(`says-${w}`); const gaps = await says.evaluateAll((ls) => ls.map((l) => { const r = document.createRange(); r.selectNodeContents(l.lastChild); return Math.round(r.getBoundingClientRect().left - l.querySelector("b").getBoundingClientRect().right); })); check(`${w}: the day stands off the words`, gaps.every((g) => g >= 8), gaps.join(", ")); });
    },
  },
  {
    surface: "app", name: "line-put-back", says: "a manager writes over the owner's note on a line; the owner sees who, from what and to what, and puts it back; sales and the warehouse read how many are in stock, and nobody on staff is promised what can't be turned on",
    widths: ["desktop"], world: { fresh: true, builder: true },
    async go({ page, url, check, shot }) {
      const until = untilOf(page); await shopIn(page, url, check); const loans = await listOf(page, /Loaner/), stock = await listOf(page, /Stock/);
      await page.goto(`${url}/${loans}`, { waitUntil: "load" }); const line = await page.locator(".om-main .ws-table tbody a", { hasText: "LN-1" }).first().getAttribute("href");
      await page.goto(`${url}/?again`, { waitUntil: "load" }); await page.getByRole("button", { name: "Open Today" }).click(); await until(async () => (await page.locator('.ow-app[data-room="home"]').count()) > 0);
      const as = async (role, hash) => { await page.goto(`${url}/as/${role}`, { waitUntil: "load" }); await page.waitForURL(`${url}/app`); await page.goto("about:blank"); await page.goto(`${url}/app${hash}`, { waitUntil: "load" }); await page.locator(".om-main").waitFor(); }, words = () => page.locator(".om-main").innerText();

      await as("manager", line); await page.locator("summary", { hasText: /^Edit$/ }).click(); const form = page.locator('form[data-act="change"]'); await form.locator('[name="notes"]').fill("moved by Sam"); await form.locator('button[type="submit"]').first().click();
      check("the manager's change is kept", await until(async () => /moved by Sam/.test(await page.locator(".om-facts").innerText())), await words()); await shot("manager");
      check("what was changed, and putting it back, is the owner's to see", (await page.locator("[data-line-changes]").count()) === 0, await words());

      await page.goto(`${url}/`, { waitUntil: "load" }); await page.goto(`${url}/${loans}`, { waitUntil: "load" }); await page.reload({ waitUntil: "load" }); await page.locator("[data-line-changes]").waitFor();
      check("the owner's list says what the team changed", /Changed by your team/.test(await words()) && /Sam/.test(await page.locator("[data-line-changes]").innerText()), await words());
      await page.goto(`${url}/${line}`, { waitUntil: "load" }); const card = page.locator("[data-line-changes]"); await card.waitFor(); const said = await card.innerText();
      check("the line says who, from what, to what and when", /Sam/.test(said) && /still at the north pens/.test(said) && /moved by Sam/.test(said), said); await atBoth(page, (w) => shot(`owner-${w}`));
      await card.getByRole("button", { name: "Put it back" }).first().click(); check("one press puts the owner's words back", await until(async () => /still at the north pens/.test(await page.locator(".om-facts").innerText())), await words()); await shot("back");

      for (const role of ["sales", "warehouse"]) { await as(role, stock); const t = await page.locator(".om-main .ws-table").first().innerText(); check(`${role} reads how many are on hand and the least to keep`, /On hand/.test(t) && !/Hidden/i.test(await words()), (await words()).slice(0, 500)); await shot(`stock-${role}`); }
      for (const role of ["manager", "sales", "office", "warehouse"]) { await as(role, "#business"); const t = await page.locator(".ow-app[data-room]").first().innerText(); check(`${role} is promised nothing the owner can't turn on`, !/open to you|turns on for you|Built on it/i.test(t), t.slice(0, 1200)); if (role === "sales") await shot("staff-map"); }
    },
  },
  {
    surface: "app", name: "team-file", says: "a manager's wrong copy takes no line of the owner's off and says so; the owner's open page has it on Today at the next look, with no reload and nothing asked while nobody moves; a list taken off the map leaves the rest drawn; and sales, searching for what is hidden, is told some lists are",
    widths: ["desktop"], world: { fresh: true, builder: true },
    async go({ page, url, world, context, check, shot }) {
      const until = untilOf(page), ids = (n, from = 10) => Array.from({ length: n }, (_, i) => from + i), poles = (n) => `Pole,Feet\n${ids(n).map((i) => `PL-${i},${i}`).join("\n")}\n`;
      const tents = (list, by) => `Tent,Size,Kept by\n${list.map((i) => `TN-${i},${i % 2 ? "Big" : "Small"},${by}`).join("\n")}\n`, quotes = `Quote,Customer,Total\n${ids(9).map((i) => `QT-${i},Fell Side School,${i}0.00`).join("\n")}\n`;
      const sales = `Invoice,Date,Customer,Item,Qty,Rate,Amount\n${ids(12).map((i) => `${900 + i},2026-05-${i},Fell Side School,Marquee,2,40.00,80.00`).join("\n")}\n`;
      const post = (p, body) => p.evaluate(async (b) => { const r = await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; }, body);
      const send = (p, files) => post(p, { drop: { do: "in", files: Object.entries(files).map(([name, text]) => ({ name, at: null, sheets: [{ name: "", text, marks: {} }] })) } }), rest = () => page.waitForTimeout(30);
      await page.goto(url, { waitUntil: "load" }); await send(page, { "Sales.csv": sales, "Poles.csv": poles(9) }); await rest(); await send(page, { "Poles.csv": poles(10) }); await post(page, { open: true }); await rest(); await send(page, { "Tents.csv": tents(ids(11), "Ada"), "Quotes.csv": quotes });

      await page.goto(`${url}/?again#home`, { waitUntil: "load" }); const card = page.locator("[data-since]"), on = async (re) => re.test(await card.innerText()), open = () => page.getByText("New in your files", { exact: true }).first().click(); await open(); await card.waitFor(); check("Today names the sheet that is new", await on(/Tents: 11 lines/), await card.innerText());
      await page.evaluate(() => { window.sameOne = true; }); const asked = []; page.on("request", (r) => { if (r.url().startsWith(`${url}/api/owner`)) asked.push(r.url().slice(url.length)); });
      const other = await context.browser().newContext({ viewport: SIZES[0], serviceWorkers: "block" });
      try {
        const sam = await other.newPage(); await sam.goto(`${url}/as/manager`, { waitUntil: "load" }); await sam.waitForURL(`${url}/app`);
        await send(sam, { "Tents.csv": tents(ids(9, 13), "Bruno") });
        await sam.goto(`${url}/app?again#business`, { waitUntil: "load" }); const kept = sam.locator("[data-pile-kept]"); await kept.waitFor(); await sam.waitForTimeout(600); check("the manager is told which lines stay, and why", /3 lines on your list aren't in this copy: TN-10, TN-11 and TN-12\. Only the owner can take a line out, so they stay\./.test(await kept.innerText()), await kept.innerText()); await sam.screenshot({ path: await shot.path("manager-told") });
        await page.waitForTimeout(4000); check("nothing is asked while nobody moves", !asked.length && await on(/Tents: 11 lines/), asked.join(", "));
        const go = async (room) => { await page.evaluate((h) => { location.hash = h; }, room); await page.locator(`.ow-app[data-room="${room}"]`).waitFor(); };
        await go("business"); await go("home"); if (!(await card.isVisible())) await open(); check("another screen and back, and Today has the manager's file", await until(() => on(/Tents: 1 new line and 8 changed/)), await card.innerText()); await shot("today");
        await send(sam, { "Tents.csv": tents(ids(13, 13), "Bruno") }); await page.evaluate(() => dispatchEvent(new Event("focus"))); check("back in this window, and Today has the next one", await until(() => on(/Tents: 4 new lines/)), await card.innerText());
        asked.length = 0; await page.evaluate(() => dispatchEvent(new Event("focus"))); await page.waitForTimeout(1200); check("coming back to what has not moved asks one small thing", asked.length === 1 && /stamp=1/.test(asked[0]), asked.join(", "));

        const ai = assistant(await world.app.connect(url)); await ai.start(); const wrote = await ai.use("software_write", { files: small("bolt", "Bolt book") }); await post(page, { made: { do: "on", piece: "p1", n: 1 } }); await post(page, { made: { do: "save", piece: "p1", n: 1, ops: [{ do: "add", kind: "bolt", values: { bolt: "B-1" } }] } }); check("the software is written", wrote.ok, wrote.says);
        await go("business"); const own = async () => (await page.locator(".om-side").innerText()).split(/\nFiles\n/)[0], had = await own(); check("the map has the sheet and the software's list", /Tents/.test(had) && /Things/.test(had), had); await shot("map-before");
        const tent = new URLSearchParams((await listOf(page, /Tents/)).split("?")[1]).get("thing"); page.on("dialog", (d) => d.accept()); await page.evaluate((h) => { location.hash = h; }, `business?define=1&thing=${tent}`); await page.locator("[data-kind-off]").click();
        check("one list off, and the rest of the map stands as it was", await until(async () => { const t = await own(); return !/Tents/.test(t) && /Poles/.test(t) && /Things/.test(t); }), await own()); await page.waitForTimeout(500); await shot("map-after");
        await go("home"); if (!(await card.isVisible())) await open(); check("Today no longer names the list that came off", await until(async () => (await card.count()) > 0 && !(await on(/Tents/))), await page.locator(".ow-app").first().innerText()); await shot("today-after");
        check("and all of it on the page that was open at the start", await page.evaluate(() => window.sameOne === true));

        await sam.goto(`${url}/as/sales`, { waitUntil: "load" }); await sam.waitForURL(`${url}/app`); const told = async (q) => { await sam.goto(`${url}/app?${q}#business?q=${encodeURIComponent(q)}`, { waitUntil: "load" }); const said = sam.getByText("Nothing you can see here matches").first(); await said.waitFor(); return (await sam.locator(".ow-app[data-room]").first().innerText()).replaceAll(q, "X"); };
        const there = await told("QT-12"), not = await told("QT-99"); check("sales is told some lists are hidden, in the same words whether or not it is there", there === not && /Some lists are hidden for your role/.test(there) && !/nothing in your business/i.test(there), `${there} / ${not}`);
        await sam.waitForTimeout(500); await sam.screenshot({ path: await shot.path("sales-search") });
      } finally { await other.close(); }
    },
  },
];
