// The page around a piece of the owner's own software (docs/build/BUILDER.md, section 5), in real Chrome: what the owner sees while they try a
// draft, and what stands around one that is on. The pieces that mean harm are in built_frame.mjs.
//   npm run verify:frame
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { checkedNow } from "../../lib/built/door.js";
import { DELIVERIES, filesFor } from "../../lib/built/sample.mjs";
import { ontologyOf } from "../../lib/ontology.js";
import { appOf, listen } from "../trial/serve.mjs";
import { openBrowser } from "./verify.mjs";

let app, server, url, browser, map, at = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
before(async () => { app = await appOf({ key: "ashgrove" }); ({ server, url } = await listen(app, 0)); url = url.replace(/\/$/, ""); map = ontologyOf(await app.store.inputs(app.id)); browser = await openBrowser(); });
after(async () => { await browser?.close(); server?.close(); });

/** The next version of a piece, or a new one, checked as software_write checks it. */
async function write(manifest, files, pid = null) {
  const f = filesFor(manifest, files), c = await checkedNow(app.built, app.id, pid, f, map); assert.deepEqual(c.say ?? [], []);
  const { piece, version } = await app.built.addVersion(app.id, { piece: pid, manifest: c.manifest, files: f, at: new Date(Date.now() + (at += 1)).toISOString() });
  return { pid: piece.id, n: version.n };
}
/** Signed in as the owner, or as a role, with the piece on the screen. */
async function screen(pid, { as = null, width = 1280, height = 860 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } }), p = await ctx.newPage(); await p.goto(`${url}/${as ? `as/${as}` : ""}#business?piece=${pid}`);
  const frame = p.frameLocator(".md-box iframe"), until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(100)) if (await Promise.resolve().then(fn).catch(() => false)) return true; return false; };
  return { p, frame, until, text: () => frame.locator("body").innerText({ timeout: 1500 }), around: () => p.locator("[data-made]").innerText(), said: () => p.locator(".md-said").innerText(), sees: async (re, ms) => { if (!await until(async () => re.test(await frame.locator("body").innerText({ timeout: 1500 })), ms)) assert.fail(`${re} isn't on the screen: ${await p.locator("[data-made]").innerText()}\n${await frame.locator("body").innerText({ timeout: 1500 }).catch(() => "(no frame)")}`); }, close: () => ctx.close() };
}
/** Trucks in a list, with a button that adds one. */
const TRUCKS = { "index.html": "<main><p id=who></p><div id=list></div><div id=go></div></main>", "app.js": `const me = await hub.me(); document.querySelector("#who").textContent = "Seen by " + me.role;
async function load() { const { rows } = await hub.read({ kind: "truck", sort: "truck" }); kit.table("#list", { rows, columns: [{ name: "Truck", of: "truck" }], empty: "No trucks yet." }); }
document.querySelector("#go").replaceChildren(kit.button("Add a truck", async () => { const { total } = await hub.read({ kind: "truck" }); await hub.save([{ do: "add", kind: "truck", values: { truck: "Lorry " + (total + 1) } }]); await load(); }));
hub.changed(load); await load();` };

test("See it as, several times in a row with things entered: the draft is started every time", async () => {
  const { pid } = await write(DELIVERIES, TRUCKS), s = await screen(pid);
  await s.sees(/Seen by owner/); await s.frame.getByRole("button", { name: "Add a truck" }).click(); await s.sees(/Lorry 1/);
  // straight after one another, and once after longer than the page waits for a sign of life
  for (const [role, ms] of [["warehouse", 0], ["office", 0], ["", 300], ["warehouse", 5200], ["", 0], ["office", 0]]) {
    await wait(ms); await s.p.locator(".md-as select").selectOption(role); await s.sees(new RegExp(`Seen by ${role || "owner"}`));
    assert.doesNotMatch(await s.around(), /stopped answering/);
  }
  // and while the page is so busy that the piece hasn't been heard from for a while
  await s.p.evaluate(() => { const t = performance.now(); while (performance.now() - t < 4500); const x = document.querySelector(".md-as select"); x.value = "warehouse"; x.dispatchEvent(new Event("change")); });
  await s.sees(/Seen by warehouse/); assert.doesNotMatch(await s.around(), /stopped answering/); await s.close();
});
