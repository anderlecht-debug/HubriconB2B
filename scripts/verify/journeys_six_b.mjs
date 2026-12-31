/**
 * What an owner of a parts wholesaler, with a mouse alone, found wrong in Build, in a sheet brought in, in the checks, and on their staff's screens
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

/** What an owner types in Build, each kept by hand today. */
// the latest stands first in the list, so the one asked first here is the one the page meets first
const ASKS = ["which skid is on which bench", "who has which loaner pump and when it is due back", "when each test gauge was last checked", "which special orders came in and nobody called", "who opens the yard on which day", "which truck has which toolbox", "what each well was fitted with", "which quotes are waiting on a drawing", "who is trained on the pipe threader", "which returns wait on the maker", "what is on each shelf of the back room", "which keys are out"].map((x) => `Keep track of ${x}`), ONE = 6, TWO = 5;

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
];
