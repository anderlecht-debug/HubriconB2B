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
];
