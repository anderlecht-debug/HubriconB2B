/**
 * What is missing, as a shop's own people meet it, with the mouse alone (docs/build/GAPS.md): a list kept by hand on a spreadsheet is one gap, the same on the
 * map, on Hubris and on Today, and software that keeps it closes it everywhere. Nothing about a customer, a payment or a price. Added to journeys.mjs.
 *
 * Desktop only, at 1440 and 1280.
 */
import { FILES, atBoth, shopOf } from "./journeys_safe.mjs";
import { FOUND } from "../trial/old_findings.mjs";

/** The same shop's own list of loaned gauges, with two past the day they were due back. */
const GAUGES = ["MADE-UP-gauges.csv", [["Gauge no", "Customer", "Went out", "Due back", "Came back"], ["G-1", "Harrow Pump LLC", "2026-03-02", "2026-03-16", "2026-03-15"], ["G-2", "Juniper Valve", "2026-04-06", "2026-04-20", ""], ["G-3", "Union Tractor", "2026-04-09", "2026-04-23", ""], ["G-4", "Harrow Pump LLC", "2026-05-01", "2026-05-08", "2026-05-08"]]];
const TITLE = /tracked by hand on MADE-UP-gauges\.csv/;
const none = (t) => { const hit = FOUND.map((r) => t.match(r)?.[0]).find(Boolean); return hit ? `“${hit}” in ${t.slice(Math.max(0, t.indexOf(hit) - 80), t.indexOf(hit) + 80)}` : ""; };
/** Software that keeps the same gauges, put in by one press as their LLM would write it. */
const keeps = () => ({
  "manifest.json": JSON.stringify({ name: "Gauge loans", does: "Keeps who has each gauge.", adds: [{ id: "gauge_out", name: "Gauge out", plural: "Gauges out", means: "one gauge lent out", key: "gauge", properties: { gauge: { type: "text", means: "its number" } } }], reads: {}, changes: [{ kind: "gauge_out", may: ["add", "edit", "remove"], roles: [] }], open_to: [] }),
  "index.html": '<main><button id="go" type="button">Put them in</button><p id="n"></p></main>',
  "app.js": 'const $ = (s) => document.querySelector(s), say = async () => { $("#n").textContent = `${(await hub.read({ kind: "gauge_out" })).total} gauges out`; }; $("#go").onclick = async () => { await hub.save(["G-1", "G-2", "G-3", "G-4"].map((gauge) => ({ do: "add", kind: "gauge_out", values: { gauge } }))); await say(); }; hub.changed(say); await say();',
});

export const SIX_A = [
  {
    surface: "app", name: "kept-by-hand", says: "a list kept by hand is one gap with one Build it, the same on the map, on Hubris and on Today, nobody's screen says a customer is quiet or late, and software that keeps the list closes the gap everywhere",
    widths: ["desktop"], world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      const s = await shopOf({ page, url, world }, { built: true, files: [FILES[0], GAUGES], write: keeps });
      for (const [room, hash] of [["today", "today"], ["build", "built"], ["map", "business"]]) {
        await s.as("", hash); const t = await s.text(), said = t.split(TITLE).length - 1;
        check(`${room}: the list is said, by its file`, TITLE.test(t), t.slice(0, 900)); check(`${room}: once as a gap, beside the row that is open`, said <= 2, `${said} times`); check(`${room}: with what the sheet proves`, (room === "map" ? /4 lines, 2 past "Due back"/ : /2 past the day under "Due back"/).test(t), t.slice(0, 900));
        check(`${room}: nothing an analysis of their files would find`, !none(t), none(t)); await atBoth(page, (w) => shot(`${room}-${w}`));
      }
      for (const who of ["sales", "office", "warehouse"]) { await s.as(who, "today"); const t = await s.text(); check(`${who}: nothing of it on their Today`, !TITLE.test(t) && !none(t), t); await atBoth(page, (w) => shot(`${who}-${w}`)); }
      await s.as("", "business?piece=p1"); await page.frameLocator("iframe").first().getByRole("button", { name: "Put them in" }).click(); await page.frameLocator("iframe").first().getByText("4 gauges out").waitFor();
      for (const [room, hash] of [["today", "today"], ["build", "built"], ["map", "business"]]) { await s.as("", hash); const t = await s.text(); check(`${room}: gone once software keeps them`, !TITLE.test(t), t.slice(0, 900)); await shot(`${room}-kept`); }
    },
  },
  {
    surface: "app", name: "staff-start", says: "somebody on sales, in the office or in the warehouse with nothing on Today starts on Your business, with their one job said there and Today still in the bar; once a job is theirs to finish they start on Today",
    widths: ["desktop"], world: {},
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, main = page.locator(".ow-main"), start = async (role) => { await page.goto(`${url}/as/${role}`, { waitUntil: "load" }); await page.locator(".ow-app[data-room]").waitFor(); await page.waitForLoadState("networkidle"); };
      for (const role of ["sales", "office", "warehouse"]) {
        await start(role); const t = await main.innerText(), strip = page.locator("[data-intro-strip]");
        check(`${role}: on Your business, drawn`, await page.locator('.ow-app[data-room="business"]').count() === 1 && /Your business, mapped/.test(t), t.slice(0, 200));
        check(`${role}: one line says what to try here, and doesn't send them back to an empty Today`, /Type a customer's name/.test(await strip.innerText()) && !/Back to Today/.test(await strip.innerText()), await strip.innerText());
        await atBoth(page, (w) => shot(`${role}-${w}`));
        await page.getByRole("link", { name: "Today", exact: true }).first().click(); await page.locator('.ow-app[data-room="home"]').waitFor(); await page.reload({ waitUntil: "load" }); await page.locator('.ow-app[data-room="home"]').waitFor();
        check(`${role}: Today pressed is Today, and stays it`, /Nothing is waiting on you today/.test(await main.innerText()), page.url());
      }
      const had = await store.inputs(id);
      await store.putInput(id, "setup", { rows: { ...had.setup, entered: { ...had.setup.entered, job: [{ id: "j1", job: "J-1", account: had.rows.at(-1).who, what: "Brackets", due: "2026-06-20", status: "open" }] } }, at: new Date().toISOString() });
      await start("warehouse");
      check("with a job to finish the warehouse starts on Today", await page.locator('.ow-app[data-room="home"]').count() === 1 && /Brackets|J-1/.test(await main.innerText()), (await main.innerText()).slice(0, 300)); await shot("with-a-job");
    },
  },
];
