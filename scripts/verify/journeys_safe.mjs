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
/** The same shop, two of its molds due back this month. */
const DUE = [FILES[0], ["MADE-UP-molds.csv", [["Mold no", "Customer", "Qty", "Due", "Where"], ["M-101", WHO[0], 4, "2026-12-29", "Rack 1"], ["M-102", WHO[1], 12, "2026-12-31", "Rack 2"]]]];
/** A board on a list of theirs, which it reads whole. */
export const board = (kind, props, open_to = []) => ({
  "manifest.json": JSON.stringify({ name: "Mold board", does: "Shows every mold by the rack it is on.", adds: [{ id: "visit", name: "Visit", plural: "Visits", means: "one look at a mold", key: "visit", properties: { visit: { type: "text", means: "which" } } }], reads: { [kind]: props }, changes: [{ kind: "visit", may: ["add", "edit", "remove"], roles: open_to }], open_to }),
  "index.html": "<main><div id=\"all\"></div></main>",
  "app.js": `const all = await hub.read({ kind: ${JSON.stringify(kind)} }); kit.table("#all", { rows: all.rows, columns: ${JSON.stringify(props.map((p) => ({ name: p.replace(/_/g, " "), of: p })))}, empty: "No molds yet." });`,
});

/** A board whose one press puts in 142 visits, 50 at a time, as their Claude writes it. */
const many = (kind) => ({ ...board(kind, ["qty"]),
  "index.html": '<main><button id="go" type="button">Put them all in</button><p id="n"></p></main>',
  "app.js": 'const say = async () => { $("#n").textContent = `${(await hub.read({ kind: "visit" })).total} visits`; }; const $ = (s) => document.querySelector(s); $("#go").onclick = async () => { const all = Array.from({ length: 142 }, (_, i) => ({ do: "add", kind: "visit", values: { visit: `V${i}` } })); for (let i = 0; i < all.length; i += 50) await hub.save(all.slice(i, i + 50)); await say(); }; hub.changed(say); await say();' });
/** The shop as the walks start it: both files in, Today open, and the board on where one is asked for. */
export async function shopOf({ page, url, world }, { built = true, files = FILES, open_to = [], write = board } = {}) {
  const until = async (fn, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
  const post = (body) => page.evaluate((b) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, ...(await r.json()) })), body);
  await page.goto(url, { waitUntil: "load" });
  await page.locator("input[data-upload]").first().setInputFiles(files.map(([name, rows]) => ({ name, mimeType: "text/csv", buffer: Buffer.from(csv(rows)) })));
  await page.getByRole("button", { name: "Open Today" }).click(); await page.locator('.ow-app[data-room="home"]').waitFor();
  const setup = async () => (await world.app.store.inputs(world.app.id)).setup, kind = Object.keys((await setup()).kinds ?? {})[0] ?? null;
  let ai = null;
  if (built) {
    ai = assistant(await world.app.connect(url)); await ai.start();
    const wrote = await ai.use("software_write", { files: write(kind, Object.keys((await setup()).kinds[kind].properties), open_to) }); if (!wrote.ok) throw new Error(wrote.says);
    const on = await post({ made: { do: "on", piece: "p1", n: 1, ...(open_to.length ? { open_to } : {}) } }); if (on.status !== 200) throw new Error(on.say);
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
      check("a manager is shown no press that takes it off", !(await page.locator("[data-kind-off]").count()) && /Only the owner can take/.test(await s.text()), await s.text());
      await atBoth(page, (w) => shot(`manager-${w}`));
      // what would be refused isn't offered: the owner's headings are read there, and one of the manager's own can still be added
      const rows = page.locator("[data-kind-rows] > [data-kind-row]"), held = await rows.count(); check("no heading of the owner's can be taken off or written over there", held > 1 && !(await rows.locator("[data-kind-less]").count()) && await rows.locator('input[name="name"]:not([readonly]), select[name="type"]:enabled').count() === 0, `${held} headings`);
      await page.locator("[data-kind-more]").click(); await rows.last().locator('input[name="name"]').fill("Shelf life"); await page.getByRole("button", { name: "Keep these changes" }).click();
      check("a heading the manager adds is kept", await s.until(async () => Object.hasOwn((await s.setup()).kinds[s.kind].properties, "shelf_life")), await s.text()); await s.as("manager", `business?define=1&thing=${s.kind}`);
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
      // the same from Hubris itself
      await s.post({ define: { do: "off", id: s.kind } }); await s.as("", "built"); await row.locator("[data-list-back]").click();
      check("put back from its row in Hubris", await s.until(async () => (await row.getAttribute("data-state")) === "on"), await row.innerText());
      await s.as("manager", "home"); await s.as("", "wiring"); const log = page.locator(".pp-log"); await log.waitFor(); await log.locator("summary").click();
      check("who saw what is in words", !/<td>(kind|thing|act|did)<\/td>/.test(await log.innerHTML()), await log.innerText()); await log.scrollIntoViewIfNeeded(); await shot("who-saw-what");
    },
  },
  {
    surface: "app", name: "team-answer", says: "a line of the shop's own list is given to sales: only they can answer it, it is handled on their own Today, and the owner still has it, with who said it, what and the day, until the owner settles it",
    widths: ["desktop"], world: { fresh: true, today: "2026-12-30" },
    async go({ page, url, world, check, shot }) {
      const s = await shopOf({ page, url, world }, { built: false, files: DUE }), mine = page.locator('form[data-work="mine"]'), card = page.locator('.bd-card[data-title="M-102"]'), team = page.locator('[data-work-card="team"]'), form = page.locator("[data-work-panel] form");
      const openLine = async () => { await card.hover(); await card.locator("[data-work-open]").click(); await form.waitFor(); };
      // their own list, by the day each is due, kept as one of the owner's lists
      await s.as("sales", "home"); check("nothing is theirs yet", !(await mine.count()), await s.text());
      await s.as("", `business?thing=${s.kind}&view=calendar&by=due`); await page.locator("[data-own-keep]").click(); const list = await (async () => { await s.until(async () => (await world.app.store.inputs(world.app.id)).own?.length); return (await world.app.store.inputs(world.app.id)).own.at(-1).name; })();
      const at = `business?tool=${encodeURIComponent(list)}`; await s.as("", at); await openLine(); await form.locator('[name="who"]').selectOption({ label: "Sam Invented" }); await form.locator("button[type=submit]").click();
      check("the owner gives one line to sales", await s.until(async () => /Sam Invented/.test(await card.innerText())), await s.text());
      // who can answer it
      await s.as("office", "home"); check("nobody else has it to answer", !(await mine.count()), await s.text());
      await s.as("sales", "home"); await mine.first().waitFor(); check("sales has that one, and no other", (await mine.count()) === 1 && (await page.locator(".wo-mine .wo-t a").innerText()) === "M-102", await s.text());
      await atBoth(page, (w) => shot(`theirs-${w}`));
      await mine.locator('[name="note"]').fill("They want it a week later"); await mine.getByRole("button", { name: "Done" }).click();
      check("handled on their own Today", await s.until(async () => (await mine.count()) === 0), await s.text());
      // who sees the answer
      await s.as("", "home"); await page.locator('[data-td-folder="card:work"]').first().click(); await team.waitFor(); const said = await team.innerText();
      check("the owner's Today says who, what and when", /Sam/.test(said) && /M-102/.test(said) && /done/i.test(said) && /Dec 30/.test(said), said);
      await atBoth(page, (w) => shot(`today-${w}`));
      await s.as("", at); check("the owner still has the line, with the answer on it", /Sam Invented/.test(await card.innerText()) && /Done/.test(await card.innerText()), await card.innerText());
      await openLine(); check("and the words sales gave", (await form.locator('[name="note"]').inputValue()) === "They want it a week later", await page.locator("[data-work-panel]").innerText()); await atBoth(page, (w) => shot(`line-${w}`));
      await s.as("office", "home"); check("the office is told none of it", !/M-102|week later/.test(await s.text()), await s.text());
      // and the owner has the last word
      await s.as("", at); await openLine(); await form.locator('[name="state"]').selectOption("todo"); await form.locator("button[type=submit]").click(); check("the owner's own press opens it again", await s.until(async () => !/Done/.test(await card.innerText())), await card.innerText());
      await s.as("sales", "home"); check("and it is back on sales' Today", await s.until(async () => (await mine.count()) === 1), await s.text());
    },
  },
  {
    surface: "app", name: "how-many", says: "the shop floor and sales read how many to make on the owner's own list, and in the software that reads it, with nothing hidden for their role",
    widths: ["desktop"], world: { fresh: true, builder: true, sharing: true },
    async go({ page, url, world, check, shot }) {
      const s = await shopOf({ page, url, world }, { open_to: ["warehouse", "sales"] });
      for (const role of ["warehouse", "sales"]) {
        await s.as(role, `business?thing=${s.kind}`); await page.getByText("M-102").first().waitFor();
        check(`${role} reads the quantity on the list`, /M-102[^\n]*[\s\S]{0,60}\b12\b/.test(await s.text()) && !/Hidden for your role/.test(await s.text()), await s.text());
        if (role === "warehouse") await atBoth(page, (w) => shot(`list-${w}`));
        await s.as(role, "business?piece=p1"); const body = page.frameLocator(".md-box iframe").locator("body");
        check(`and ${role} in the software`, await s.until(async () => /M-102[\s\S]{0,60}\b12\b/.test(await body.innerText())), await body.innerText().catch(() => "no frame"));
      }
    },
  },
  {
    surface: "app", name: "undo-whole", says: "one press in their software saves 142 things 50 at a time, and one Undo takes all of them back and says so",
    widths: ["desktop"], world: { fresh: true, builder: true },
    async go({ page, url, world, check, shot }) {
      const s = await shopOf({ page, url, world }, { write: many }); await s.as("", "business?piece=p1"); const body = page.frameLocator(".md-box iframe").locator("body");
      check("nothing in yet", await s.until(async () => /\b0 visits/.test(await body.innerText())), await body.innerText().catch(() => "no frame"));
      await body.locator("#go").click(); check("142 are in", await s.until(async () => /142 visits/.test(await body.innerText())), await body.innerText());
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      check("all are back out, and it says how many", await s.until(async () => /\b0 visits/.test(await body.innerText()) && /Undone, all 142 of them\./.test(await s.text())), `${await s.text()} ${await body.innerText()}`);
      await atBoth(page, (w) => shot(`undone-${w}`));
    },
  },
  {
    surface: "app", name: "nothing-moves", says: "their LLM asks for something and puts a list in front of them while they are on a page: nothing on the page moves, the button in the bar says one is new, and its panel says what",
    widths: ["desktop"], world: { fresh: true, lists: true },
    async go({ page, url, world, check, shot }) {
      const s = await shopOf({ page, url, world }, { built: false }), ai = assistant((await s.post({ mcp: { do: "key" } })).mcp.link), at = () => page.evaluate(() => [...document.querySelectorAll(".ow-top *, .ow-main, .ow-main *")].filter((e) => !e.closest(".sr-only")).map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName} ${r.x} ${r.y} ${r.width} ${r.height}`; }).join("|"));
      await ai.start(); await ai.use("describe"); await s.as("", `business?thing=${s.kind}`); await page.getByText("M-102").first().waitFor(); await wait(3000); const was = await at();
      await ai.use("map", {}); const kept = await ai.use("keep_list", { name: "Who buys", asked: "who buys from us", query: { table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: 30 }] } });
      const button = page.locator("[data-llm][data-waits]");
      check("it is told on the button", await s.until(async () => (await button.getAttribute("data-waits", { timeout: 500 })) === "1", 20000), `${kept.says} ${await page.locator(".ow-top").innerText()}`);
      check("and nothing on the page moved", (await at()) === was, await s.text()); await atBoth(page, (w) => shot(`bar-${w}`));
      await button.click(); const panel = page.locator("[data-mcp-dialog]"); check("its panel says what", /Who buys/.test(await panel.innerText()), await panel.innerText()); await atBoth(page, (w) => shot(`panel-${w}`));
      await panel.getByRole("link", { name: "Look at it" }).click(); check("and one press opens it", await s.until(async () => /build=ai/.test(page.url()) && !(await panel.evaluate((d) => d.open))), page.url());
    },
  },
  {
    surface: "app", name: "said-truly", says: "a list from a file is said to come from that file and never as typed in, staff who may not open the software are told nothing of it, and where no PDF can be read one line says so with what to send instead",
    widths: ["desktop"], world: { fresh: true, builder: true }, allow: [/^503 /],
    async go({ page, url, world, check, shot }) {
      const s = await shopOf({ page, url, world }), pdf = { name: "MADE-UP-bill.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 made up") };
      await s.as("", "business?piece=p1"); await page.getByText("What it works with").click();
      const works = page.locator(".md-by, .md-top").filter({ hasText: "What it works with" }).first();
      check("what it works with names the file", /MADE-UP-molds\.csv/.test(await works.innerText()) && !/entered in Hubricon/.test(await works.innerText()), await works.innerText()); await atBoth(page, (w) => shot(`works-${w}`));
      for (const who of ["", "sales", "manager"]) {
        await s.as(who, "business?moved=1"); await page.locator(".mv, [data-wiring]").first().waitFor(); const text = await s.text();
        check(`${who || "owner"}: the file by its name, and nothing said of software they may not open`, /MADE-UP-molds\.csv/.test(text) && !/What you enter|Nothing is built yet|Kept in Hubris/.test(text), text); await atBoth(page, (w) => shot(`came-${who || "owner"}-${w}`));
      }
      await s.as("", "business"); await page.locator("input[data-upload]").first().setInputFiles([...["racks", "bins", "carts"].map((x) => ({ name: `MADE-UP-${x}.csv`, mimeType: "text/csv", buffer: Buffer.from(`${x} no,Aisle\n${x[0]}-1,A\n${x[0]}-2,B\n${x[0]}-3,C`) })), pdf]);
      check("in a pile, the PDF is said once to be unread", await s.until(async () => (await s.setup()).files_sent?.some((f) => /bill/.test(f.name))) && await s.as("", "business?moved=1") === undefined && await s.until(async () => { return /MADE-UP-bill\.pdf/.test(await s.text()) && (await s.text()).split("can't be read yet").length === 2; }) && !/reads it as a paper/.test(await s.text()), await s.text());
      await s.as("", "business"); await page.locator("input[data-upload]").first().setInputFiles([pdf]); await page.locator("[data-papers-off]").waitFor(); await wait(800);
      check("by itself, the same, once", (await s.text()).split("can't be read yet").length === 2 && !/switched on|add up/.test(await s.text()), await s.text()); await atBoth(page, (w) => shot(`pdf-${w}`));
    },
  },
  {
    surface: "app", name: "sent-and-made", says: "what was sent to Hubris leaves its box empty for the next, all of a long list ticks as many sheets as one go makes, and the whole map is inside its drawing",
    widths: ["desktop"], world: { fresh: true },
    async go({ page, url, world, check, shot }) {
      const tags = ["MADE-UP-tags.csv", [["Tag", "Customer", "Next due", "Kept at"], ...Array.from({ length: 142 }, (_, i) => [`T${1000 + i}`, WHO[i % 3], `2027-0${1 + i % 9}-1${i % 9}`, `Bay ${i % 4}`])]];
      const s = await shopOf({ page, url, world }, { built: false, files: [FILES[0], tags] }), box = page.locator("[data-gap-words]"), words = "Every mold is tried before it ships and the results live on a clipboard";
      const press = (name) => page.locator(".ow-top").getByRole("link", { name, exact: true }).click();
      await press("Hubris"); await box.fill(words); await page.locator("[data-gap-form] button[type=submit]").click(); await page.locator("[data-near-screen]").waitFor();
      await press("Hubris"); await page.locator("[data-near-screen]").waitFor({ state: "detached" }); check("the box is empty once what was in it is kept", (await box.inputValue()) === "", await box.inputValue());
      const apart = await page.evaluate(() => { const b = [...document.querySelector(".hb-shelf").children].map((e) => e.getBoundingClientRect()).filter((r) => r.height); return b.slice(1).map((r, i) => Math.round(r.top - b[i].bottom)); });
      check("the boxes on Hubris stand the same distance apart", apart.length > 1 && new Set(apart).size === 1, apart.join(", "));
      await atBoth(page, (w) => shot(`build-${w}`));
      await box.fill("Half a thought"); await press("Poneglyph"); await press("Hubris"); await box.waitFor(); check("and what is half typed is still there", (await box.inputValue()) === "Half a thought", await box.inputValue()); await box.fill("");
      await s.as("", `business?thing=${s.kind}&batch=sheet`); const make = page.locator("[data-pw-make]"); await make.waitFor();
      check("each row says what is on it", /T1000[\s\S]{0,20}Customer: Harrow Pump LLC/.test(await s.text()), (await s.text()).slice(0, 700));
      await page.locator("[data-pw-all]").check(); check("all of them ticks as many as one go makes", /Make 100 sheets/.test(await make.innerText()), await make.innerText()); await atBoth(page, (w) => shot(`sheets-${w}`));
      await make.click(); check("and they are made", await s.until(async () => /made=/.test(page.url())), await s.text());
      await s.as("", `business?thing=${s.kind}&batch=sheet`); await make.waitFor(); await page.locator("[data-pw-all]").check(); const first = await page.locator("[data-pw-row]:has([data-pw-tick]:checked)").evaluateAll((xs) => xs.filter((x) => !x.dataset.last).length);
      check("the ones not made yet come first the next time", first === 42, `${first} of 42`);
    },
  },
];
