/**
 * A day gone by on a shop's own board, driven as an owner would (lib/sheet_gaps.js): three trades used nowhere else here. Two have jobs past their day, one has
 * none. Said under the map with no sales in, then on Today once sales are, with its facts and the one blue Build it. The day here is June 13, 2026.
 */
import { bytesOf } from "../trial/pile/book.mjs";

const d = (day) => ({ day }), hue = (v) => ({ v, red: true });
const SALES = { name: "Sales 2026.csv", mimeType: "text/csv", buffer: Buffer.from("Invoice,Date,Customer,Item,Qty,Rate,Amount\n9001,2026-04-02,Orrin Valley Inn,Shade,4,10.00,40.00\n9002,2026-05-16,Dana Fell,Shade,2,12.00,24.00\n9003,2026-06-11,Orrin Valley Inn,Frame,6,12.00,72.00\n") };
export const DAYS = [
  { trade: "lampshade making", n: 4, past: '4 past the day under "Promised"', says: "202 Tilly Voss (May 28, 2026), 201 Orrin Valley Inn (Jun 1, 2026), 206 Sable Hotel (Jun 3, 2026) and 1 more. Your sheet doesn't say whether they are finished.",
    file: { name: "Shade board.csv", csv: "Ticket,Customer,Piece,Fabric in?,Bench,Promised,Notes\n201,Orrin Valley Inn,Empire shades x4,Yes,2,6/1/2026,deposit paid\n202,Tilly Voss,Drum 16 in,No,1,5/28/2026,waiting on trim\n203,Sable Hotel,Sconce shades x8,Yes,2,6/5/2026,\n204,Orrin Valley Inn,Bell 12 in,Yes,,6/30/2026,\n205,Dana Fell,Pleated 18 in,Yes,3,6/9/2026,picked up 6/9\n206,Sable Hotel,Lobby drum 30 in,No,1,6/3/2026,\n" } },
  { trade: "bagpipe repair", n: 2, past: '2 past the day under "Wanted by"', says: "Drone reeds, Pipe Major Rusk (May 30, 2026); Bag and cords, Clan Dunning Band (Jun 6, 2026). Your sheet doesn't say whether they are finished.",
    file: { name: "bench jobs.xlsx", sheets: [{ name: "Bench", rows: [["PIPES ON THE BENCH"], ["green = gone home"], [], ["Job", "For", "Wanted by", "Notes"], ["Drone reeds", "Pipe Major Rusk", d("2026-05-30"), "blackwood ordered"], [hue("Chanter crack"), hue("Isobel Tarn"), hue(d("2026-06-02")), ""], ["Bag and cords", "Clan Dunning Band", d("2026-06-06"), ""], [hue("Stock ferrules"), hue("Clan Dunning Band"), hue(d("2026-06-08")), hue("silver")], ["Full set refit", "Mora Keel", d("2026-07-10"), "not ready"]] }] } },
  { trade: "fly rod building", n: 0,
    file: { name: "Rod orders.xlsx", sheets: [{ name: "Open", rows: [["Order", "Angler", "Rod", "Due", "Status"], ["R-61", "Hob Merritt", "8'6 5wt", d("2026-06-20"), "Wrapping"], ["R-62", "Lena Quist", "9'0 6wt", d("2026-07-02"), "Blank ordered"], ["R-63", "Twin Forks Outfitters", "7'6 3wt x4", d("2026-07-15"), ""]] }, { name: "Done", rows: [["Order", "Angler", "Rod", "Due", "Status"], ["R-58", "Hob Merritt", "9'0 5wt", d("2026-05-15"), ""], ["R-59", "Ames Pell", "10' 7wt", d("2026-05-29"), ""]] }] } },
];
const BLUE = "[data-tp-right] :is(.ow-yes, .ws-btn-1)";
async function go({ page, url, check, shot }, b) {
  const f = bytesOf(b.file), send = (x) => page.locator("input[data-upload]:not([webkitdirectory])").first().setInputFiles(x), body = () => page.locator(".ow-app[data-room]").first().innerText(), never = /\blate\b|unfinished|not done|overdue/i;
  await page.goto(url, { waitUntil: "load" }); await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
  await send({ name: f.name, mimeType: "application/octet-stream", buffer: Buffer.from(f.bytes) }); await page.locator(".om-graph").first().waitFor(); await page.locator("[data-pile-now]").waitFor({ state: "detached" });
  const map = await body(), slug = b.trade.replace(/\W+/g, "-");
  const build = page.locator(`[data-gap-build^="hand:"]`);
  check("under the map with no sales in: the list kept by hand, by its file, with its one Build it", new RegExp(`tracked by hand on ${b.file.name.replace(".", "\\.")}`).test(map) && (await build.count()) === 1, map.slice(-900));
  if (b.n) { check("how many are past their day, by name, and what the sheet doesn't say", map.includes(b.past) && map.includes(b.says), map.slice(-900)); check("never called late", !never.test(map)); }
  else check("nothing is said to be past its day", !/past the day|past due/.test(map), map.slice(-900));
  if (b.n) await page.locator(`[data-gap-build^="hand:"]`).first().scrollIntoViewIfNeeded(); await shot(`${slug}-map`);
  await page.evaluate(() => scrollTo(0, 0)); await send(SALES); await page.getByRole("button", { name: "Open Today" }).click(); await page.waitForFunction(() => !document.querySelector("[data-open]"));
  await page.goto(`${url}#home`, { waitUntil: "load" }); await page.locator(".td").waitFor();
  const row = page.locator(`[data-td-of^="hand:"]`), title = `tracked by hand on ${b.file.name}`;
  if (!b.n) { check("on Today it is a list kept by hand, and nothing of it is past its day", (await row.count()) === 1 && (await row.innerText()).includes(title) && !/past the day|past due/.test(await row.innerText()), await body()); await shot(`${slug}-today`); return; }
  check("on Today, one row", await row.count() === 1 && (await row.innerText()).includes(title), await body());
  await row.locator("[data-td-row]").click(); await page.locator(`[data-td-pane^="hand:"]`).waitFor(); const said = await page.locator("[data-tp-right]").innerText();
  check("opened, it says the same with its facts", said.includes(b.says) && said.includes(b.file.name) && new RegExp(`${b.n} of \\d`).test(said) && !never.test(said), said);
  check("and one blue button, Build it", await page.locator(BLUE).count() === 1 && (await page.locator(BLUE).innerText()) === "Build it");
  check("nothing on it can be pressed that does nothing", !(await page.locator(`[data-td-pane^="hand:"] :is([data-td-press], [data-td-hand])`).count()) && !(await row.locator("input").count()));
  await shot(`${slug}-today`);
  await page.locator(BLUE).click(); await page.waitForTimeout(1500); const after = await body(); check("Build it hands it over", !/isn't there|try again|went wrong/i.test(after) && after.includes(title), after.slice(0, 900)); await shot(`${slug}-build-it`);
  await page.goto(`${url}#home`, { waitUntil: "load" }); await page.locator(`[data-td-of^="hand:"] [data-td-row]`).click(); await page.locator(`[data-td-pane^="hand:"] a[data-td-open]`).click(); await page.waitForFunction(() => /#business/.test(location.hash)); await page.locator("[data-room=business]").first().waitFor(); check("and the list opens from it", (await body()).includes(b.trade === "bagpipe repair" ? "Drone reeds" : "202"), (await body()).slice(0, 600));
}
export const dayJourneys = DAYS.map((b) => ({ surface: "app", name: `days-${b.trade.split(" ")[0]}`, says: `${b.trade}: ${b.n ? "a day gone by on their own board is said under the map and on Today, as the sheet proves it, with one Build it" : "a board with nothing past its day is a list kept by hand and no more, and neither are its finished jobs said to be late"}`, world: { fresh: true }, go: (x) => go(x, b) }));
