/**
 * What a shop's owner met who had nothing but the mouse, each walked again on another trade (docs/build/GAPS.md, docs/build/BUILDER.md section 9): an invented
 * awning shop, its sheets and its people made up. Added to journeys.mjs. Desktop only, at 1440 and 1280.
 */
import { assistant } from "../trial/connector.mjs";
import { atBoth } from "./journeys_safe.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), csv = (rows) => rows.map((r) => r.join(",")).join("\n");
const WHO = ["Linden Cafe", "Port Row Books", "Bright Deli", "Union Bakery"], STAGE = ["Measured", "Cutting", "Sewing", "Hung"], day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const SALES = ["MADE-UP-sales.csv", [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + i % 18}`, WHO[i % 4], "Awning", 1, 900, 900])]];
/** Sixteen jobs as the shop keeps them. */
const BOARD = ["Job board.csv", [["Job no", "Customer", "Awning", "Feet", "Due", "Stage", "Quoted"], ...Array.from({ length: 16 }, (_, i) => [`A-${201 + i}`, WHO[i % 4], `${["Navy", "Forest", "Striped", "Red"][i % 4]} ${6 + i} ft`, 6 + i, day(i * 3 - 9), STAGE[i % 4], `$${1000 + i * 55}.00`])]];
const KEEPS = (more = {}) => ({
  "manifest.json": JSON.stringify({ name: "Awning jobs", does: "Keeps every awning job by its stage.", adds: [{ id: "awning_job", name: "Job", plural: "Jobs", means: "one awning to make and hang", key: "job", sheet: { job: "Job no", customer: "Customer", what: "Awning", feet: "Feet", due: "Due", stage: "Stage", quoted: "Quoted" }, links: { customer: "customer" }, properties: { job: { type: "text", means: "its number" }, customer: { type: "text", means: "who it is for" }, what: { type: "text", means: "what is made" }, feet: { type: "number", unit: "feet", means: "how wide it is" }, due: { type: "date", means: "the day it goes up" }, stage: { type: "text", means: "how far it is" }, quoted: { type: "number", unit: "$", means: "what was quoted" } } }], reads: { customer: ["account"] }, changes: [{ kind: "awning_job", may: ["add", "edit", "remove"], roles: [] }], open_to: [], ...more }),
  "index.html": '<main><p id="n"></p><div id="all"></div></main>',
  "app.js": 'const draw = async () => { const all = await hub.read({ kind: "awning_job", sort: "job", limit: 200 }); document.querySelector("#n").textContent = `${all.total} jobs`; kit.table("#all", { rows: all.rows, columns: [{ name: "Job", of: "job" }, { name: "Customer", of: "customer" }, { name: "Awning", of: "what" }, { name: "Due", of: "due" }, { name: "Stage", of: "stage" }], empty: "No jobs yet." }); }; hub.changed(draw); await draw();',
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
      await ai.start(); await s.to("business?view=map"); check("the list is on the map", /Job/.test(await s.text()), (await s.text()).slice(0, 600)); await shot("map");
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
];
