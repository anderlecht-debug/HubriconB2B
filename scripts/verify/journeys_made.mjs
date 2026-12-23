/**
 * Software the owner's own Claude writes (docs/build/BUILDER.md), from the connector's calls to somebody working in it: journeys in the shape
 * journeys.mjs says. The pieces that mean harm are in built_frame.mjs.
 */
import { EXAMPLES } from "../../lib/mcp/build_guide.js";
import { assistant } from "../trial/connector.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const MADE = [
  {
    surface: "app", name: "own-software", says: "the owner's own Claude writes a delivery planner; it opens by itself, the owner tries it, turns it on, works in it, undoes, takes it out and puts it back, and the warehouse works in it too",
    widths: ["desktop"],
    async go({ page, url, world, check, shot }) {
      const ai = assistant(await world.app.connect(url)), said = () => page.locator(".md-said").innerText(), frame = page.frameLocator(".md-box iframe"), text = () => frame.locator("body").innerText();
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(120)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
      const press = (name) => page.locator(".md-top").getByRole("button", { name }).click();
      await ai.start();
      await page.goto(`${url}/#business?piece=new`, { waitUntil: "load" });
      await page.getByText("Waiting for your Claude to write it").waitFor(); await wait(2500);
      const wrote = await ai.use("software_write", { files: EXAMPLES.deliveries });
      check("the connector took it as a draft", wrote.ok && /version 1/.test(wrote.says), wrote.says);
      check("it opened by itself on the waiting screen", await until(async () => /Plan a drop/.test(await text())), await page.locator("[data-made]").innerText());
      const ran = await ai.use("software_check", { piece: "p1" });
      check("Claude is told it ran, and that its check passed", ran.ok && /Nothing went wrong/.test(ran.says) && /passed: a drop can be planned/.test(ran.says), ran.says);
      const truck = async (name) => { await frame.getByRole("button", { name: "Add a truck" }).click(); await frame.getByLabel("What you call it").fill(name); await frame.getByRole("button", { name: "Save" }).click(); };
      await truck("Tried truck");
      check("what is entered in a draft is on it, and said to be the draft's", await until(async () => /Tried truck/.test(await text()) && /Kept in this draft/.test(await said())), await said());
      await page.reload({ waitUntil: "load" }); check("and is there after a reload", await until(async () => /Tried truck/.test(await text())), await text());
      await press("Turn it on");
      const asks = await page.locator(".md-ask").innerText(); await shot("ask");
      check("before it goes on, the owner reads what it reads, keeps and changes, and who opens it", ["Reads", "Keeps", "Can change", "Who can open it", "What it doesn't do", "Keep the one thing you entered"].every((w) => asks.includes(w)), asks);
      await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click();
      check("it is on", await until(async () => /Deliveries is on/.test(await said())), await page.locator("[data-made]").innerText());
      check("what they entered while trying is kept, as they left ticked", await until(async () => /Tried truck/.test(await text())), await text());
      await truck("Blue truck");
      check("what is entered now is kept", await until(async () => /Blue truck/.test(await text()) && /Kept/.test(await said())), await said());
      await page.locator(".md-said").getByRole("button", { name: "Undo" }).click();
      check("Undo takes it back, on the screen too", await until(async () => /Undone/.test(await said()) && !/Blue truck/.test(await text())), await text());
      await truck("Blue truck"); await until(async () => /Blue truck/.test(await text()));
      await page.reload({ waitUntil: "load" });
      check("a new visit finds it", await until(async () => /Blue truck/.test(await text())), "");
      await page.setViewportSize({ width: 1280, height: 860 }); await wait(400); await shot("on-1280"); await page.setViewportSize({ width: 1440, height: 900 }); await shot("on");
      // a newer version, on, then the one before put back
      const again = await ai.use("software_write", { piece: "p1", version: 1, edits: [{ file: "app.js", old: "\"Plan a drop\"", new: "\"Put in a drop\"" }, { file: "checks.js", old: "\"Plan a drop\"", new: "\"Put in a drop\"" }] });
      check("Claude writes a second version", again.ok && /version 2/.test(again.says), again.says);
      check("the owner is told, and the one that is on stays as it is", await until(async () => /wrote a newer version/.test(await said())) && /Plan a drop/.test(await text()), await said());
      await page.locator("[data-made]").getByRole("link", { name: /Try/ }).first().click();
      check("the newer one opens beside it", await until(async () => /Put in a drop/.test(await text())), await text());
      await press("Turn it on"); await page.locator(".md-ask").getByRole("button", { name: "Turn it on" }).click(); await until(async () => /is on/.test(await said()));
      check("on, with what was entered still there", await until(async () => /Put in a drop/.test(await text()) && /Blue truck/.test(await text())), await text());
      await press("Put the last version back");
      check("the version before is back, with what was entered", await until(async () => /Plan a drop/.test(await text()) && /Blue truck/.test(await text())), await text());
      await press("Take it out");
      check("taken out", await until(async () => /is out/.test(await page.locator("[data-made]").innerText())), await page.locator("[data-made]").innerText()); await shot("out");
      check("and says what became of what was entered", /What was entered in it is kept/.test(await page.locator("[data-made]").innerText()), "");
      await page.locator("[data-made]").getByRole("button", { name: "Put it back" }).click();
      check("put back, with what was entered", await until(async () => /Blue truck/.test(await text())), await page.locator("[data-made]").innerText());
      // somebody on the team
      await page.goto(`${url}/as/warehouse#business?piece=p1`, { waitUntil: "load" });
      check("the warehouse opens it, with nothing that is the owner's to press", await until(async () => /Blue truck/.test(await text())) && !(await page.locator(".md-top").innerText()).match(/Turn|Take|Put/), await page.locator(".md-top").innerText());
      await shot("warehouse");
      check("and a draft is not theirs to open", (await page.evaluate(() => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ made: { do: "read", piece: "p1", n: 2, asks: [{ kind: "truck" }] } }) }).then((r) => r.status))) === 404, "");
    },
    allow: [/404 \/api\/owner/, /status of 404/],
  },
];
