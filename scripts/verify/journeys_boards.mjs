/**
 * Twenty job boards of twenty trades (scripts/trial/pile/boards.mjs), each sent by itself with a mouse's file box at every place a file goes in: the first screen,
 * the map after setup, Your business and Settings. Each is on the map with every job on it, and is never asked for an invoice's date. Added to scripts/verify/journeys.mjs.
 */
import { BOARDS, MORE_BOARDS } from "../trial/pile/boards.mjs";
import { bytesOf } from "../trial/pile/book.mjs";

const SALES = { name: "Sales 2026.csv", mimeType: "text/csv", buffer: Buffer.from("Invoice,Date,Customer,Item,Qty,Rate,Amount\n9001,2026-04-02,Orrin Valley Schools,Hinge,4,10.00,40.00\n9002,2026-04-16,Marrow Funeral Home,Bolt,2,12.00,24.00\n9003,2026-05-11,Orrin Valley Schools,Bolt,6,12.00,72.00\n") };
const BASE = { name: "Suppliers we call.csv", mimeType: "text/csv", buffer: Buffer.from("Supplier,Phone,Who we ask for\nOrrin Tool,555-0100,Bea\nPell Steel,555-0101,Lou\n") };
const asked = /Which column is|invoice date|wrong file|Leave it out|can't read|try again/i;
async function sendAll({ page, url, check, shot }, where, boards) {
  const place = where === "business" ? "business" : where === "settings" ? "wiring" : null, box = () => page.locator(`${place ? `[data-room=${place}] ` : ""}input[data-upload]:not([webkitdirectory])`).first();
  const side = (name) => page.locator(".om-side li", { has: page.locator(".om-side-n", { hasText: new RegExp(`^${name}$`) }) }).first();
  await page.goto(url, { waitUntil: "load" }); await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
  if (where !== "first") { await page.locator("input[data-upload]:not([webkitdirectory])").first().setInputFiles(place ? SALES : BASE); await page.locator(".om-graph").first().waitFor(); }
  if (place) { await page.getByRole("button", { name: "Open Today" }).click(); await page.waitForFunction(() => !document.querySelector("[data-open]")); }
  for (const [i, b] of boards.entries()) {
    if (place) { await page.goto(`${url}#${place}`, { waitUntil: "load" }); }
    await box().waitFor({ state: "attached" });
    if (place === "business") await page.locator(".om-graph").first().waitFor();   // the bar's own button is there before the map is
    const f = bytesOf(b.file); await box().setInputFiles({ name: f.name, mimeType: "application/octet-stream", buffer: Buffer.from(f.bytes) });
    const ok = await side(b.called).waitFor({ timeout: 15000 }).then(() => true, () => false), said = await page.locator(".ow-app[data-room]").first().innerText(), n = ok ? await side(b.called).locator(".ws-num").innerText() : "none";
    if (i < 3) check(`${b.trade}: the reading is gone once the map is up`, await page.locator("[data-pile-now]").waitFor({ state: "detached", timeout: 3000 }).then(() => true, () => false), "Putting it all on your map stays");
    check(`${b.trade}: ${b.jobs} ${b.called.toLowerCase()}, nothing asked`, n === String(b.jobs) && !asked.test(said), `${n} on the map. ${said.slice(0, 500)}`);
    if (i < 3 || !ok) { await page.evaluate(() => scrollTo(0, 0)); await shot(`${where}-${b.trade.replace(/\W+/g, "-")}`); }
    if (!ok) { await page.reload({ waitUntil: "load" }); continue; }
    page.once("dialog", (d) => d.accept());   // it asks first
    await page.locator("[data-pile-out]").first().click(); await side(b.called).waitFor({ state: "hidden", timeout: 15000 });
  }
}
const at = (name, where, says, boards) => ({ surface: "app", name, says, world: { fresh: true }, go: (x) => sendAll(x, where, boards) });
export const boardJourneys = [
  at("boards-first", "first", "twenty job boards of twenty trades, each the first file a new client sends: every job is on the map and nothing is asked", [...BOARDS, ...MORE_BOARDS]),
  at("boards-map", "map", "the same boards sent from the map after setup", [...BOARDS, ...MORE_BOARDS]),
  at("boards-business", "business", "the same boards sent from Your business", [...BOARDS, ...MORE_BOARDS]),
  at("boards-settings", "settings", "the same boards sent from Settings", [...BOARDS, ...MORE_BOARDS]),
];
