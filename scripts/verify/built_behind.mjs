// A check of a draft while Hubricon stands behind another window, in Chrome as an owner has it: no test switches, nobody attached to the page, and the page
// really hidden by another tab in front of it. After five minutes out of sight Chrome lets a chain of timers go once a minute, and that is what this is about.
//   npm run verify:behind                     that rule brought forward to ten seconds by Chrome's own switch: about a minute
//   BEHIND_MINUTES=11 npm run verify:behind   the rule as it comes, with the window left for as long as said
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { newStore } from "../trial/built_stores.mjs";
import { assistant } from "../trial/connector.mjs";
import { appOf, listen } from "../trial/serve.mjs";
import { CHROMES, ONLY_HERE } from "./verify.mjs";

const MINUTES = Number(process.env.BEHIND_MINUTES) || 0, wait = (ms) => new Promise((r) => setTimeout(r, ms)), SHOTS = join(dirname(fileURLToPath(import.meta.url)), "../../.cache/built-behind"); mkdirSync(SHOTS, { recursive: true });
let app, server, url, ai, chrome, port, home;
before(async () => {
  app = await appOf({ key: "ashgrove", built: newStore({ sharing: false }) });
  ({ server, url } = await listen(app, 0)); url = url.replace(/\/$/, ""); ai = assistant(await app.connect(url)); await ai.start();
  home = mkdtempSync(join(tmpdir(), "behind-")); chrome = spawn(CHROMES.find(existsSync), ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${home}`, "--no-first-run", "--no-default-browser-check", "--window-size=1440,900", ONLY_HERE, ...(MINUTES ? [] : ["--enable-features=IntensiveWakeUpThrottling:grace_period_seconds/10"]), ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  port = await new Promise((ok, no) => { let all = ""; chrome.stderr.on("data", (d) => { all += d; const m = /127\.0\.0\.1:(\d+)\//.exec(all); if (m) ok(m[1]); }); chrome.on("exit", () => no(new Error(all.slice(-400)))); });
});
after(async () => { chrome?.kill(); server?.close(); await wait(500); if (home) rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });

/** One thing asked of a page or the browser, and let go of again: a page somebody is attached to may be treated as one in sight. */
async function talk(at, method, params = {}) {
  const ws = new WebSocket(at); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const out = await new Promise((ok) => { ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) ok(d); }; ws.send(JSON.stringify({ id: 1, method, params })); }); ws.close(); assert.ok(!out.error, JSON.stringify(out.error)); return out.result;
}
const browserAt = async () => (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl, pageAt = (id) => `ws://127.0.0.1:${port}/devtools/page/${id}`;
const open = async (to) => (await talk(await browserAt(), "Target.createTarget", { url: to })).targetId, front = async (id) => void (await fetch(`http://127.0.0.1:${port}/json/activate/${id}`)).ok;
const js = async (id, expression) => (await talk(pageAt(id), "Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
const until = async (fn, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(250)) if (await fn()) return true; return false; };
const shot = async (id, name) => writeFileSync(join(SHOTS, `${name}.png`), Buffer.from((await talk(pageAt(id), "Page.captureScreenshot")).data, "base64"));

// a bakery's ovens, each with two checks that wait as a piece does: on hub, on the screen, and on a timer of its own that goes round
const OVENS = { "manifest.json": JSON.stringify({ name: "Oven log", does: "When each oven was last cleaned.", adds: [{ id: "oven", name: "Oven", plural: "Ovens", means: "one of our ovens", key: "oven", properties: { oven: { type: "text", means: "which oven" }, cleaned: { type: "date", means: "the day it was last cleaned" } } }], changes: [{ kind: "oven", may: ["add", "edit"] }], checks: ["three ovens go in", "a note fades by itself"] }),
  "index.html": "<main><div id=form></div><p id=note></p><div id=list></div></main>",
  "app.js": `async function load() { const { rows } = await hub.read({ kind: "oven", sort: "oven" }); kit.table("#list", { rows, columns: [{ name: "Oven", of: "oven" }, { name: "Cleaned", of: "cleaned", type: "date" }], empty: "No ovens yet." }); }
const note = document.querySelector("#note"); function fade(n) { note.textContent = n ? "Put in, " + n : ""; if (n) setTimeout(() => fade(n - 1), 50); }
kit.form("#form", { fields: [{ id: "oven", label: "Oven", required: true }], save: "Put it in", onSave: async (values) => { await hub.save([{ do: "add", kind: "oven", values }]); fade(8); await load(); } });
hub.changed(load); await load();`,
  "checks.js": `check("three ovens go in", async (t) => { for (const v of ["Deck 1", "Deck 2", "Rack"]) { await t.fill("Oven", v); await t.press("Put it in"); } t.is((await hub.read({ kind: "oven" })).rows.length, 3, "ovens"); t.sees("Deck 2"); });
check("a note fades by itself", async (t) => { await t.fill("Oven", "Deck 9"); await t.press("Put it in"); for (let i = 0; i < 40 && document.querySelector("#note").textContent; i += 1) await new Promise((r) => setTimeout(r, 100)); t.is(document.querySelector("#note").textContent, "", "the note"); t.sees("Deck 9"); });` };

test("a check is answered from a window left behind another, and the page says so once they are back", async () => {
  const wrote = await ai.use("software_write", { files: OVENS }), piece = /piece (p\d+)/.exec(wrote.says)[1]; assert.ok(wrote.ok, wrote.says);
  const page = await open(`${url}/#built`); assert.ok(await until(() => js(page, "Boolean(document.querySelector('.ow-main'))"))); await wait(3000);
  const other = await open("data:text/html,<title>Their own LLM</title><h1>Their own LLM, in front</h1>"); await front(other);
  const left = Date.now(); assert.equal(await js(page, "document.visibilityState"), "hidden", "it is really out of sight"); await wait(MINUTES ? MINUTES * 60000 : 20000);
  const from = Date.now(), { says } = await ai.use("software_check", { piece }); console.log(`# left behind for ${Math.round((from - left) / 1000)} s, answered in ${((Date.now() - from) / 1000).toFixed(1)} s`);
  assert.equal(await js(page, "document.visibilityState"), "hidden", "and still is"); assert.match(says, /\nFINISHED, as far as a run can tell: nothing broke and every check ran/, says);
  // back in front: what went on while they were away is said where they stand, with the way to it
  await front(page); assert.ok(await until(() => js(page, "document.visibilityState === 'visible' && Boolean(document.querySelector('.md-back'))")), "the page says so"); const back = await js(page, "document.querySelector('.md-back').innerText");
  await shot(page, "back"); assert.match(back, /While you were away, .*checked Oven log in this window/); console.log(`# ${back.replace(/\s+/g, " ")}`);
});
