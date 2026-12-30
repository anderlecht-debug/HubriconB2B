/**
 * Who may change what, and what the software an owner's LLM built says of it, with the mouse alone (docs/build/ACCESS.md, docs/build/BUILDER.md): an invented
 * shop that sends its sales and its tool list, has a board written on it, and shares the business with a manager and the office. Added to journeys.mjs.
 *
 * Desktop only, at 1440 and 1280.
 */
import { assistant } from "../trial/connector.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), csv = (rows) => rows.map((r) => r.join(",")).join("\n");
const WHO = ["Harrow Pump LLC", "Juniper Valve", "Union Tractor"];
export const FILES = [
  ["MADE-UP-sales.csv", [["Invoice", "Date", "Customer", "Item", "Qty", "Unit price", "Amount"], ...Array.from({ length: 24 }, (_, i) => [`INV-${100 + i}`, `2026-0${1 + (i % 5)}-${10 + i % 18}`, WHO[i % 3], "Impeller", 2, 40, 80])]],
  ["MADE-UP-molds.csv", [["Mold no", "Customer", "Qty", "Due", "Where"], ["M-101", WHO[0], 4, "2027-01-08", "Rack 1"], ["M-102", WHO[1], 12, "2027-01-15", "Rack 2"], ["M-103", WHO[2], 8, "2027-02-02", "Rack 1"]]],
];
/** A board on a list of theirs, which it reads whole. */
export const board = (kind, props) => ({
  "manifest.json": JSON.stringify({ name: "Mold board", does: "Shows every mold by the rack it is on.", adds: [{ id: "visit", name: "Visit", plural: "Visits", means: "one look at a mold", key: "visit", properties: { visit: { type: "text", means: "which" } } }], reads: { [kind]: props }, changes: [], open_to: [] }),
  "index.html": "<main><div id=\"all\"></div></main>",
  "app.js": `const all = await hub.read({ kind: ${JSON.stringify(kind)} }); kit.table("#all", { rows: all.rows, columns: ${JSON.stringify(props.map((p) => ({ name: p.replace(/_/g, " "), of: p })))}, empty: "No molds yet." });`,
});

/** The shop as the walks start it: both files in, Today open, and the board on where one is asked for. */
export async function shopOf({ page, url, world }, { built = true, files = FILES } = {}) {
  const until = async (fn, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
  const post = (body) => page.evaluate((b) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, ...(await r.json()) })), body);
  await page.goto(url, { waitUntil: "load" });
  await page.locator("input[data-upload]").first().setInputFiles(files.map(([name, rows]) => ({ name, mimeType: "text/csv", buffer: Buffer.from(csv(rows)) })));
  await page.getByRole("button", { name: "Open Today" }).click(); await page.locator('.ow-app[data-room="home"]').waitFor();
  const setup = async () => (await world.app.store.inputs(world.app.id)).setup, kind = Object.keys((await setup()).kinds ?? {})[0] ?? null;
  let ai = null;
  if (built) {
    ai = assistant(await world.app.connect(url)); await ai.start();
    const wrote = await ai.use("software_write", { files: board(kind, Object.keys((await setup()).kinds[kind].properties)) }); if (!wrote.ok) throw new Error(wrote.says);
    const on = await post({ made: { do: "on", piece: "p1", n: 1 } }); if (on.status !== 200) throw new Error(on.say);
  }
  /** A room or an address, as the owner or somebody on the team. */
  const as = async (who, hash) => { await page.goto(`${url}/${who ? `as/${who}` : ""}`, { waitUntil: "load" }); await page.evaluate((h) => { location.hash = h; }, hash); await wait(1200); };
  const text = () => page.locator(".ow-app[data-room]").first().innerText();
  return { until, post, setup, kind, ai, as, text };
}
export const atBoth = async (page, act) => { for (const [width, height] of [[1280, 800], [1440, 900]]) { await page.setViewportSize({ width, height }); await wait(500); await act(width); } };

export const SAFE = [
  {
    surface: "app", name: "whose-list", says: "a list from the owner's file that their software reads: a manager has no press that takes it off, the owner reads which software stands on it first, Build says what is gone and never that it runs, and one press puts it back",
    widths: ["desktop"], world: { fresh: true, builder: true },
    // the press sent by hand is refused, and the board's own code asks for the list while it is gone
    allow: [/^40[39] |^422 |status of (?:403|422)|it was asked .*"define"|is no longer on the map/],
    async go({ page, url, world, check, shot }) {
      const s = await shopOf({ page, url, world }), row = page.locator("[data-built-row]", { hasText: "Mold board" });
      await s.as("manager", `business?define=1&thing=${s.kind}`); await page.locator("[data-kind-form], .ok").first().waitFor();
      check("a manager is shown no press that takes it off", !(await page.locator("[data-kind-off]").count()) && /only the owner can take/.test(await s.text()), await s.text());
      await atBoth(page, (w) => shot(`manager-${w}`));
      const no = await s.post({ define: { do: "off", id: s.kind } }); check("and one sent by hand is refused", no.status === 403 && Boolean((await s.setup()).kinds[s.kind]), JSON.stringify(no));
      let asked = ""; page.on("dialog", (d) => { asked = d.message(); d.accept().catch(() => {}); });
      await s.as("", `business?define=1&thing=${s.kind}`); await page.locator("[data-kind-off]").click();
      check("the owner reads what stands on it", await s.until(async () => /Your software Mold board stands on it/.test(asked) && Boolean((await s.setup()).kinds_off?.[s.kind])), asked);
      await s.as("", "built"); await row.waitFor();
      check("Build says what is gone, and not that it runs", (await row.getAttribute("data-state")) === "lacks" && /took .+ off your map on/.test(await row.innerText()) && !/Running|Nothing today/.test(await row.innerText()), await row.innerText());
      await atBoth(page, (w) => shot(`gone-${w}`));
      await row.locator('a[href*="piece=p1"]').first().click(); await page.locator(".md-warn").waitFor();
      check("its own page says the same, with the press beside it", /off your map/.test(await page.locator(".md-warn").innerText()) && (await page.locator(".md-warn button").count()) === 1 && !/went wrong/.test(await s.text()), await s.text());
      await atBoth(page, (w) => shot(`piece-${w}`));
      await page.locator(".md-warn button").click(); const frame = page.frameLocator(".md-box iframe");
      check("one press, and it shows them again", await s.until(async () => /M-102/.test(await frame.locator("body").innerText()) && !(await page.locator(".md-warn").count())), await s.text());
      await s.as("", "built"); await row.waitFor(); check("and Build says it runs", (await row.getAttribute("data-state")) === "on", await row.innerText());
      // the same from Build itself
      await s.post({ define: { do: "off", id: s.kind } }); await s.as("", "built"); await row.locator("[data-list-back]").click();
      check("put back from its row in Build", await s.until(async () => (await row.getAttribute("data-state")) === "on"), await row.innerText());
      await s.as("manager", "home"); await s.as("", "wiring"); const log = page.locator(".pp-log"); await log.waitFor(); await log.locator("summary").click();
      check("who saw what is in words", !/<td>(kind|thing|act|did)<\/td>/.test(await log.innerHTML()), await log.innerText()); await log.scrollIntoViewIfNeeded(); await shot("who-saw-what");
    },
  },
];
