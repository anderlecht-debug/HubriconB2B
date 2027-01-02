/**
 * Films the demo's four clips (lib/demo.js CLIPS) from the running software: the real app on an invented shop (shop.mjs), worked with a real pointer,
 * with the software its AI wrote (job_board.mjs) handed in through the real connector. Nothing is drawn for the film but the pointer and, in the
 * first, the files it carries.
 *
 *   node scripts/broll/clips.mjs                  all four, as mp4 and a still, into .cache/verify/clips (needs ffmpeg)
 *   node scripts/broll/clips.mjs --quick          the same path with a few pictures of each and no film: says whether every screen still holds
 *   node scripts/broll/clips.mjs build day        only these are kept (the path before them is walked, unfilmed)
 *
 * It is a check too: a screen that no longer has what a clip shows stops it with the step that failed, and the clip has to be filmed again.
 * 15 to 25 seconds each, silent, the last picture held: whoever is showing it talks over it.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { assistant } from "../trial/connector.mjs";
import { appWorld } from "../verify/world.mjs";
import { JOB_BOARD } from "./job_board.mjs";
import { ASK, BUSINESS, OWNER, TODAY, shopFiles } from "./shop.mjs";

const quick = process.argv.includes("--quick"), only = process.argv.slice(2).filter((a) => !a.startsWith("--")), OUT = ".cache/verify/clips", FPS = 30;
const LONG = [14, 26];   // seconds a clip may run
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });

const world = await appWorld({ fresh: true, builder: true, today: TODAY, business: BUSINESS, owner: OWNER });
// the browser itself is set to 1.5, as on a sharp screen: a zoom put on by the tool instead lays the software's own closed frame out a third too small
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }), args: ["--force-device-scale-factor=1.5", "--window-size=1280,800", "--hide-scrollbars"] });
const page = await (await browser.newContext({ viewport: null })).newPage(), wrong = [];
page.on("pageerror", (e) => wrong.push(e.message)); page.setDefaultTimeout(20000);
{ // the window's own bar takes some of its height, and where it is rounded up a pixel more is left, which is cut off the film
  const cdp = await page.context().newCDPSession(page), { windowId, bounds } = await cdp.send("Browser.getWindowForTarget"), [w, h] = await page.evaluate(() => [innerWidth, innerHeight]);
  await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: bounds.width + 1280 - w, height: bounds.height + 800 - h } }); await new Promise((ok) => setTimeout(ok, 400));
  const is = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]); if (is[0] !== 1280 || is[1] < 800 || is[1] > 801 || is[2] !== 1.5) throw new Error(`the window is ${is.join(" x ")}, and the clips are filmed at 1280 x 800 x 1.5`);
}

/* the pointer, and what it carries: on top of everything, and never in the way of a press */
await page.addInitScript(() => {
  if (window.top !== window) return;
  const at = { x: 640, y: 860, down: false, files: [] };
  window.pointer = (to) => {
    Object.assign(at, to);
    let d = document.getElementById("film-pointer");
    if (!d) { d = document.createElement("div"); d.id = "film-pointer"; d.style.cssText = "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none"; document.documentElement.append(d); }
    d.style.transform = `translate(${at.x}px,${at.y}px)`;
    d.innerHTML = `${at.files.map((f, i) => `<div style="position:absolute;left:${16 + i * 5}px;top:${18 + i * 22}px;padding:4px 10px;border-radius:3px;background:#fff;box-shadow:0 1px 5px rgba(17,20,24,.28);font:600 13px/18px 'Source Sans 3',sans-serif;color:#1c2127;white-space:nowrap">${f}</div>`).join("")}<svg viewBox="0 0 13 15" style="position:absolute;left:-2px;top:-2px;width:30px;height:34.6px;max-width:none;transform-origin:2px 2px;transform:scale(${at.down ? 0.86 : 1})"><path d="M1 1v11l2.8-2.6L5.6 13.6l2-.9-1.8-4.1h3.9z" fill="#111418" stroke="#fff" stroke-width="1"/></svg>`;
  };
});

/* film: every frame is a picture of the page, with how long it stands */
let roll = null, x = 640, y = 860;
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const put = async (to = {}) => { if (!(await page.evaluate((a) => { window.pointer(a); return document.querySelector("#film-pointer svg").getBoundingClientRect().width > 20; }, { x, y, ...to }))) throw new Error("the pointer can't be seen"); };
async function frame(sec = 1 / FPS) {
  if (!roll) return;
  const f = `${roll.dir}/${String(roll.frames.length).padStart(4, "0")}.jpg`;
  await page.screenshot({ path: f, type: "jpeg", quality: 92 }); roll.frames.push({ f, sec });
}
/** Stand still this long. */
const hold = async (sec) => { await put(); await frame(sec); };
/** What moves by itself, for as long as it takes to be there, and no longer than `most` seconds of film. */
async function live(there, most = 6) {
  const t0 = Date.now(); let was = t0, kept = 0;
  while (!(await there().catch(() => false))) { assertIn(t0, there); await put().catch(() => {}); await frame(0); const now = Date.now(); if (roll) { const sec = Math.min((now - was) / 1000, Math.max(0, most - kept)); roll.frames.at(-1).sec = sec; kept += sec; } was = now; await nap(quick ? 200 : 20); }
  await nap(350); await put();
}
function assertIn(t0, there) { if (Date.now() - t0 > 30000) throw new Error(`never came: ${there}`); }
const mid = async (to) => { const at = typeof to === "string" ? page.locator(to).first() : to; await at.scrollIntoViewIfNeeded(); const b = await at.boundingBox(); if (!b) throw new Error(`not on the screen: ${to}`); return [b.x + b.width / 2, b.y + b.height / 2]; };
/** The pointer goes there, at the pace of a hand: farther takes longer. */
async function go(to, { sec = null, carry = null } = {}) {
  const [x1, y1] = Array.isArray(to) ? to : await mid(to), [x0, y0] = [x, y], far = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round((quick || !roll ? 3 : FPS) * (sec ?? 0.45 + far / 1100)));
  for (let k = 1; k <= n; k += 1) { const t = ease(k / n); x = x0 + (x1 - x0) * t; y = y0 + (y1 - y0) * t; await page.mouse.move(x, y); await put(carry ? { files: carry } : {}); await frame((quick ? FPS / 3 : 1) / FPS); }
}
async function press(to, o) { await go(to, o); await hold(0.25); await put({ down: true }); await frame(0.1); await page.mouse.down(); await page.mouse.up(); await put({ down: false }).catch(() => {}); await frame(0.1); }
/** Said the way somebody types who knows what they want to say. */
async function type(words, a = 2) { for (let i = 0; i < words.length; i += quick ? 40 : a) { await page.keyboard.type(words.slice(i, i + (quick ? 40 : a))); await frame((quick ? 40 / a : 1) / FPS); } }

/** The film as a page paints it beside its own last picture: one whose colours are labelled half one way and half another turns its greys white on some machines. */
async function sameColours(name) {
  const f = `${OUT}/${name}.html`, p = await browser.newPage({ viewport: { width: 600, height: 750 } }); writeFileSync(f, `<body style="margin:0"><video muted preload="auto" style="width:600px;display:block" src="${name}.mp4"></video><img style="width:600px;display:block" src="${name}.jpg">`);
  await p.goto(pathToFileURL(resolve(f)).href); await p.evaluate(() => new Promise((ok, no) => { const v = document.querySelector("video"), go = () => { v.onseeked = () => setTimeout(ok, 500); v.currentTime = v.duration - 0.05; }; v.onerror = () => no(new Error("the film can't be played")); if (v.readyState > 1) go(); else v.onloadeddata = go; }));
  const shot = (await p.screenshot({ clip: { x: 0, y: 0, width: 600, height: 750 } })).toString("base64");
  const off = await p.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement("canvas"); c.width = 600; c.height = 750; const x = c.getContext("2d"); x.drawImage(i, 0, 0, 600, 750);
    // in patches of 25, so the edge of a letter that falls a hair aside is no colour
    const mean = (l, t) => { const q = x.getImageData(l, t, 25, 25).data, m = [0, 0, 0]; for (let k = 0; k < q.length; k += 1) if (k % 4 < 3) m[k % 4] += q[k] / 625; return m; }; let t = 0, n = 0;
    for (let l = 0; l < 600; l += 25) for (let y = 0; y < 375; y += 25) { const a = mean(l, y), b = mean(l, y + 375); for (const k of [0, 1, 2]) { t += Math.abs(a[k] - b[k]); n += 1; } } return t / n;
  }, shot);
  await p.close(); rmSync(f); console.log(`${name}: painted ${off.toFixed(1)} shades from its picture`); if (off > 3) throw new Error(`${name} is painted ${off.toFixed(1)} shades from its own last picture`);
}

const made = [];
async function clip(name, script, still = null) {
  const keep = !only.length || only.includes(name); roll = keep ? { dir: `${OUT}/${name}-frames`, frames: [] } : null;
  if (roll) mkdirSync(roll.dir, { recursive: true });
  try { await script(); } catch (e) { await page.screenshot({ path: `${OUT}/${name}-stopped.png` }).catch(() => {}); throw new Error(`${name}: ${e.message}`); }
  if (!roll) return;
  const { dir, frames } = roll, sec = frames.reduce((t, f) => t + f.sec, 0), mp4 = `${OUT}/${name}.mp4`, last = frames.at(still ?? -1).f; roll = null;
  if (!quick) {
    if (sec < LONG[0] || sec > LONG[1]) throw new Error(`${name} runs ${sec.toFixed(1)} s, and a clip is ${LONG.join(" to ")}`);
    writeFileSync(`${dir}/list.txt`, `${frames.map((f) => `file '${f.f.split("/").at(-1)}'\nduration ${f.sec.toFixed(4)}`).join("\n")}\nfile '${frames.at(-1).f.split("/").at(-1)}'\n`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", `${dir}/list.txt`, "-vf", `fps=${FPS},crop=1920:1200:0:0,scale=1600:-2:flags=lanczos:in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709`, "-c:v", "libx264", "-preset", "slow", "-tune", "animation", "-crf", "20", "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", "-an", "-t", sec.toFixed(2), mp4]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", last, "-vf", "crop=1920:1200:0:0,scale=1600:-2:flags=lanczos", "-q:v", "3", `${OUT}/${name}.jpg`]);
    await sameColours(name);
  }
  made.push({ name, sec: Number(sec.toFixed(1)), frames: frames.length }); console.log(`${name}: ${sec.toFixed(1)} s, ${frames.length} pictures`);
  await sheet(name, frames);
  if (!quick) rmSync(dir, { recursive: true, force: true });
}
/** Sixteen pictures of it on one page, evenly through its time. */
async function sheet(name, frames) {
  const all = frames.reduce((t, f) => t + f.sec, 0), at = (s) => { let t = 0; for (const f of frames) { t += f.sec; if (t >= s) return f.f; } return frames.at(-1).f; }, p = await browser.newPage({ viewport: { width: 1640, height: 1060 } });
  const { readFileSync } = await import("node:fs"), pics = Array.from({ length: 16 }, (_, i) => (all * (i + 0.5)) / 16).map((s) => `<figure><img src="data:image/jpeg;base64,${readFileSync(at(s)).toString("base64")}"><figcaption>${s.toFixed(1)} s</figcaption></figure>`);
  await p.setContent(`<style>body{margin:8px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font:12px sans-serif}figure{margin:0}img{width:100%;display:block;border:1px solid #999}</style>${pics.join("")}`); await p.screenshot({ path: `${OUT}/${name}-sheet.png`, fullPage: true }); await p.close();
}

const files = shopFiles(), seen = (s) => () => page.locator(s).first().isVisible(), said = (re) => async () => re.test(await page.locator("body").innerText());
try {
  await page.goto(world.url, { waitUntil: "load" }); await page.locator("input[data-upload]").first().waitFor({ state: "attached" }); await nap(600); await put();

  await clip("files", async () => {
    await hold(1.5);
    const names = files.map((f) => f.name), zone = page.locator("[data-drop]").first(); await put({ files: names });
    await go(zone, { sec: 2.2, carry: names });
    // the drop a desktop makes, with the files themselves in it
    const held = await page.evaluateHandle((list) => { const t = new DataTransfer(); for (const f of list) t.items.add(new File([Uint8Array.from(atob(f.b), (c) => c.charCodeAt(0))], f.name, { type: f.type })); return t; }, files.map((f) => ({ name: f.name, type: f.mimeType, b: f.buffer.toString("base64") })));
    await zone.dispatchEvent("dragover", { dataTransfer: held }); await nap(150); await hold(0.6);
    await zone.dispatchEvent("drop", { dataTransfer: held }); await put({ files: [] });
    await live(seen(".om-graph"), 5); await hold(4);
    await press(page.locator("summary", { hasText: "What each file became" })); await nap(300); await hold(6);
  });

  await clip("map", async () => {
    const open = page.locator("details[open] > summary", { hasText: "What each file became" }); if (await open.count()) await open.click();
    await page.evaluate(() => scrollTo(0, 0)); await hold(2);
    const box = (name) => page.locator(".om-node", { hasText: name }).first();
    await go(box("Customers")); await nap(250); await hold(1); await press(box("Customers")); await nap(400); await hold(3.5);
    await press(page.locator(".om-pick:visible .om-pick-x").first()); await nap(300);
    await go(box("Jobs")); await nap(250); await hold(1.2);
    await go(page.locator(".om-next [data-gap-row]", { hasText: /Job/ }).first()); await hold(1); await go(page.locator(".om-next [data-gap-build]").first()); await nap(200); await hold(3);
  });

  await clip("build", async () => {
    // their AI is connected already, as it is on the call: nothing of that is filmed
    const cut = roll; roll = null; const ai = assistant(await world.app.connect(world.url)); await ai.start(); await ai.tools();
    await page.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.copied = t; }; });
    await page.getByRole("button", { name: "Open Today" }).click(); await page.locator('.ow-app[data-room="home"]').waitFor(); await page.locator('a[href="#built"]').first().click(); await page.locator("[data-gap-words]").waitFor(); await nap(500); roll = cut;
    await hold(1); await press("[data-gap-words]"); await type(ASK, 3); await hold(0.8); await press(page.locator("[data-gap-form] button[type=submit]")); await nap(900); await hold(1.5);
    await press(page.locator("[data-give] [data-mcp-copy]:visible").first()); await nap(300); await hold(1.5);
    // its AI writes it, through the connector: the wait is cut, and the page that plays this says so
    roll = null; const request = /Hubricon request ([\w-]+)\)/.exec(await page.evaluate(() => window.copied))[1], wrote = await ai.use("software_write", { files: JOB_BOARD, request }); if (!wrote.ok) throw new Error(wrote.says);
    const tryIt = page.locator('.ow-main a[href*="piece="]:visible', { hasText: /Open it|Try it/ }).first(); await live(async () => tryIt.isVisible()); roll = cut;
    await hold(1.2); await press(tryIt); await live(seen("[data-made] iframe"), 1.5); await nap(1500); await hold(3);
    await press(page.locator(".md-top").getByRole("button", { name: "Turn it on" })); await nap(400); await hold(1.4); await press(page.locator(".md-ask").getByRole("button", { name: "Turn it on" })); await live(said(/is on/), 1.5); await nap(1200); await hold(3);
  });

  await clip("day", async () => {
    const was = roll; roll = null; await page.goto(`${world.url}/app#home`); await page.reload({ waitUntil: "load" }); await page.locator('.ow-app[data-room="home"]').waitFor(); await nap(1200); roll = was;
    await hold(2); const line = page.locator("[data-td-row]", { hasText: "5186" }).first(); await press(line); await nap(400); await hold(2.2);
    await press(page.locator('[data-tp-right] a[href*="piece="]:visible').first()); await live(seen("[data-made] iframe"), 1.5); await nap(1500); await hold(2);
    const frame_ = page.frameLocator("[data-made] iframe"), card = frame_.locator("[draggable=true]", { hasText: "5186" }).first(), to = frame_.locator("body");
    await go(card); await nap(200); await hold(0.8);
    const [px, py] = [x, y], lane = await card.boundingBox(), day = frame_.locator(".k-plan-h", { hasText: "Jan 12" }).first(), col = await day.boundingBox();
    await put({ down: true }); await page.mouse.down(); // a browser draws the card under the pointer while it is dragged, and a picture of the page leaves that out
    const held = [(await card.locator("b, strong, h3, h4").first().innerText().catch(() => "")) || "5186 Hitch plate, 1/2 in"];
    await go([px - 8, py], { sec: 0.15, carry: held }); await go([col.x + col.width / 2, lane.y + 30], { sec: 1.5, carry: held }); await nap(200); await hold(0.5); await page.mouse.up(); await put({ down: false, files: [] }); await nap(900); await hold(1.5);
    await page.evaluate(() => scrollTo({ top: 0 })); await nap(300); if (!/Every one makes its due date/.test(await to.innerText())) throw new Error("the job was dragged, and the board doesn't say every job makes its date"); await hold(3.5);
  });
  if (wrong.length) throw new Error(`the page threw: ${wrong[0]}`);
} catch (e) { console.error(`FAIL ${e.message}`); process.exitCode = 1; }
writeFileSync(`${OUT}/result.json`, JSON.stringify({ made, wrong }, null, 1));
await browser.close(); await world.close(); process.exit();
