// The paper of a piece held against its screen, in the real page in real Chrome (docs/build/BUILDER.md, section 10). Each piece here lays its words out
// in a way that paper would lose, and what stands on the paper is measured: which heading a thing is under, which row it is in, and that it is there
// once. A way of laying out that is found to come apart is added here before it is mended. Invented shops.
//   npm run verify:frame
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { checkManifest } from "../../lib/built/manifest.js";
import { ontologyOf } from "../../lib/ontology.js";
import { newStore } from "../trial/built_stores.mjs";
import { appOf, listen } from "../trial/serve.mjs";
import { openBrowser } from "./verify.mjs";
import { pdfPages as drawn } from "./pdf_text.mjs";

/** The words of each page, with two letters a font draws as one (fl) said as two. */
const pdfPages = (pdf) => drawn(pdf).map((x) => ({ ...x, text: x.text.normalize("NFKC") }));

let app, server, url, browser, map, at = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
before(async () => { app = await appOf({ key: "ashgrove", built: newStore() }); ({ server, url } = await listen(app, 0)); url = url.replace(/\/$/, ""); map = ontologyOf(await app.store.inputs(app.id)); browser = await openBrowser({ args: [] }); });
after(async () => { await browser?.close(); server?.closeAllConnections?.(); server?.close(); });

/** A piece open on the screen, with the browser's print window counted and not shown: what would be on paper when it opened is kept in window.printed. */
async function piece({ html, css = "", js = "", settled = 700, spoil = null }) {
  const manifest = { name: "Shop floor", does: "Shows the floor." }, m = checkManifest(manifest, { map });
  const { piece: made } = await app.built.addVersion(app.id, { piece: null, manifest: m.manifest, files: { "manifest.json": JSON.stringify(manifest), "index.html": `<main>${html}</main>`, "style.css": css, "app.js": `${js}\ndocument.body.append("done");` }, at: new Date(Date.now() + (at += 1)).toISOString() });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await ctx.newPage(); await p.addInitScript(() => { window.asked = 0; window.print = () => { window.asked += 1; dispatchEvent(new Event("beforeprint")); window.printed = document.querySelector("body > .mdp")?.textContent; dispatchEvent(new Event("afterprint")); }; });
  // one line of our own made wrong on purpose, to see that the paper finds it out
  if (spoil) await p.route(`**/assets/${spoil[0]}`, async (r) => { const was = await r.fetch(), text = await was.text(); assert.equal(text.split(spoil[1]).length, 2, `${spoil[0]} has no such line`); await r.fulfill({ response: was, body: text.replace(spoil[1], () => spoil[2]) }); });
  await p.goto(`${url}/#business?piece=${made.id}`); let f = null; for (let i = 0; i < 150 && !(f = p.frames().find((x) => x.url().endsWith("/built-frame") && x.parentFrame())); i += 1) await wait(100);
  await f.waitForFunction(() => document.body.innerText.includes("done"), null, { timeout: 15000 }); await wait(settled); return { p, f, close: () => ctx.close() };
}
/** Every run of words on the paper and where it stands, on a sheet as wide as the paper's own. */
const MEASURE = () => {
  dispatchEvent(new Event("beforeprint")); const out = document.querySelector("body > .mdp"); out.style.cssText = "display:block;position:absolute;top:0;left:0";
  for (const q of out.children) q.style.width = `calc(${q.classList.contains("is-wide") ? "9.8in" : "7.3in"} / ${Number(q.style.zoom || 1)})`;
  const all = [], w = document.createTreeWalker(out, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const t = w.currentNode, r = document.createRange(); r.selectNodeContents(t); const b = r.getBoundingClientRect(); const home = t.parentElement.closest(":not(span.mdp-n)"), last = all.at(-1); if (!t.data.trim() || !b.width) continue; if (last?.home === home && (t.parentElement !== home || t.previousSibling?.className === "mdp-n")) { last.t = `${last.t} ${t.data.trim()}`; last.r = b.right; last.b = Math.max(last.b, b.bottom); } else all.push({ home, t: t.data.replace(/\s+/g, " ").trim(), x: b.left, y: b.top, r: b.right, b: b.bottom }); }
  const got = { all, text: all.map((x) => x.t).join(" "), said: [...out.querySelectorAll(".mdp-late p")].map((e) => e.textContent), pages: out.children.length, wide: Math.max(...[...out.children].map((q) => q.scrollWidth - q.clientWidth)) };
  for (const x of all) delete x.home; dispatchEvent(new Event("afterprint")); return got;
}, paper = (p) => p.evaluate(MEASURE);
/** What a button in the piece prints, pressed: the same as paper() of what it handed over. */
async function pressed(w, name) { await w.p.evaluate(`window.print = () => { window.got = (${MEASURE})(); }; window.got = null;`); await w.f.getByRole("button", { name, exact: true }).click(); await w.p.waitForFunction(() => window.got || document.querySelector("dialog.md-paper"), null, { timeout: 8000 }); return w.p.evaluate(() => window.got ?? { asked: document.querySelector("dialog.md-paper").innerText }); }
/** Two pieces of text over each other, measured here and not by the code that is tried. */
const overEachOther = (got) => got.all.flatMap((a, i) => got.all.slice(i + 1).filter((b) => Math.min(a.r, b.r) - Math.max(a.x, b.x) > 3 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 0.45 * Math.min(a.b - a.y, b.b - b.y)).map((b) => `"${a.t}" over "${b.t}"`));
const one = (got, t) => { const all = got.all.filter((x) => x.t === t); assert.equal(all.length, 1, `"${t}" is on the paper ${all.length} times: ${got.text.slice(0, 400)}`); return all[0]; };
/** Under this heading and no other of them, and in this row. */
function stands(got, thing, under, heads, beside = null) {
  const x = one(got, thing), over = heads.map((h) => ({ h, ...one(got, h) })).sort((a, b) => a.x - b.x), mine = over.filter((h) => x.x >= h.x - 14).at(-1);
  assert.equal(mine?.h, under, `${thing} stands under ${mine?.h}, not ${under}`); assert.ok(x.y >= mine.b - 6, `${thing} isn't below ${under}`);
  if (beside) { const row = one(got, beside); assert.ok(Math.min(x.b, row.b) - Math.max(x.y, row.y) > 5, `${thing} isn't in the row of ${beside}`); }
}

test("a sheet printed from the panel at the side is laid out for the paper: days beside their figures, a line for each who signs, and no words over others", async () => {
  const w = await piece({ html: `<div id=go></div>`, js: `const rows = [["2026-06-13T08:00-05:00", 4.2, "", "Rosa"], ["2026-06-13T09:00-05:00", 3.9, "2 qt vinegar", "Rosa"]].map(([at, ph, added, by], i) => ({ key: String(i), at, ph, added, by }));
document.querySelector("#go").append(kit.button("Open it", () => kit.open({ title: "Batch 7", fill: (el) => { const sheet = kit.h("div", {}); el.append(sheet, kit.button("Print it", () => hub.print(sheet))); sheet.append(kit.h("h2", {}, "Batch 7, House Hot"), kit.h("dl", {}, kit.h("dt", {}, "Made"), kit.h("dd", {}, "Sat Jun 13, 2026")));
  for (const name of ["Every test", "Every reading"]) { const t = kit.h("div", {}); sheet.append(kit.h("h3", {}, name), t); kit.table(t, { rows, columns: [{ name: "Taken", of: "at", type: "time" }, { name: "Reading", of: "ph", type: "number" }, { name: "Added since the one before", of: "added", wide: 2 }, { name: "Taken by", of: "by" }, { name: "", of: () => kit.button("Typed wrong", () => {}) }] }); }
  sheet.append(kit.h("p", { "data-sign": "Kettle cook" }), kit.h("p", { "data-sign": "Quality" })); } })));` });
  await w.f.getByRole("button", { name: "Open it" }).click(); await wait(400); const got = await pressed(w, "Print it"); assert.equal(got.asked, undefined, got.asked); assert.deepEqual(got.said, []); assert.deepEqual(overEachOther(got), []); assert.equal(got.pages, 1);
  const cook = one(got, "Kettle cook"), qc = one(got, "Quality"); assert.ok(qc.y - cook.b > 20 || qc.x - cook.r > 20, "each signs on a line of their own"); const by = got.all.filter((x) => x.t === "Taken by")[0]; assert.ok(by.x > 380, `the table is as wide as the paper, not as the panel: ${by.x}`);
  // and nothing was changed on the screen by it
  assert.equal(await w.f.evaluate(() => { const s = document.querySelector(".k-side"); return s.scrollWidth <= s.clientWidth + 1 && !document.querySelector(".k-side [style*=fixed]"); }), true); await w.close();
});

test("whatever a table holds and however narrow its place is, nothing on paper stands over anything else or runs off", async () => {
  let seed = 7, bad = 0; const r = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); }, pick = (xs) => xs[r(xs.length)];
  const CELLS = [() => `Sat Jun ${1 + r(28)}, 2026, ${1 + r(12)}:0${r(9)} ${pick(["am", "pm"])}`, () => `$${1 + r(900)},${100 + r(899)}.${10 + r(89)}`, () => pick(["Rosa", "Northgate Fabrication", "two quarts of cider vinegar", "", "a very long remark that somebody wrote about this one"]), () => `${r(400)} \u00b0F`, () => `LOT-${"X".repeat(r(20))}${r(99999)}`, () => String(r(9999))];
  const table = () => { const many = 2 + r(7), kinds = Array.from({ length: many }, () => pick(CELLS)), set = r(3); return `<table style="border-collapse:collapse;${set === 1 ? "table-layout:fixed;width:100%" : set === 2 ? "width:100%" : ""}"><tr>${kinds.map((_, i) => `<th>${pick(["Taken", "Reading", "Added since the test before", "By"])} ${i}</th>`).join("")}</tr>${Array.from({ length: 1 + r(5) }, () => `<tr>${kinds.map((k) => `<td>${k()}</td>`).join("")}</tr>`).join("")}</table>`; };
  const signs = () => ["", `<div data-sign="Cook"></div><div data-sign="Quality"></div>`, `<div style="display:flex;gap:12px"><div data-sign="Cook"></div><div data-sign="Quality"></div><p>Date</p></div>`, `<span data-sign="Cook"></span> <span data-sign="Quality"></span><p>Keep this sheet two years.</p>`][r(4)];
  for (let i = 0; i < 30; i += 1) {
    const wide = pick([180, 260, 340, 420, 600, 900, 1240]), html = `<div style="width:${wide}px${pick(["", ";overflow:auto"])}"><h2>Sheet ${i}</h2>${pick(["", `<div style="display:flex;justify-content:space-between"><b>Made</b><span>Sat Jun 13, 2026</span></div>`])}${table()}${pick(["", `<div style="display:grid;grid-template-columns:1fr 1fr">${table()}${table()}</div>`])}${signs()}</div>`, w = await piece({ html, settled: 300 }), got = await paper(w.p), torn = await w.f.evaluate(() => [...document.querySelectorAll("td, th")].some((c) => c.scrollWidth > c.clientWidth + 1)); await w.close();
    // where the piece itself lets words run out of their cells on the screen, a word of warning is right; words over each other on paper never are
    const over = overEachOther(got); if (over.length || got.wide > 1 || (got.said.length && !torn)) { bad += 1; console.log(`sheet ${i}, ${wide} px: ${over.slice(0, 3).join("; ")} | wide ${got.wide} | said ${got.said.join(" / ")}`); }
  }
  assert.equal(bad, 0, "none of these has to be printed that way");
});

const DAYS = ["Mon", "Tue", "Wed", "Thu"], GRID = "display:grid;grid-template-columns:120px repeat(4,90px);grid-auto-rows:26px";
test("a job stands under the same day and beside the same press on paper, whatever put it there on the screen", async () => {
  const kinds = {
    "a place in a grid": { html: `<h2>Week</h2><div style="${GRID}">${DAYS.map((d, i) => `<b style="grid-column:${i + 2};grid-row:1">${d}</b>`).join("")}<b style="grid-column:1;grid-row:2">Press 1</b><b style="grid-column:1;grid-row:3">Press 2</b><span style="grid-area:3 / 4">Job 12</span><span style="grid-column:2;grid-row:2">Job 11</span></div>`, at: [["Job 12", "Wed", "Press 2"], ["Job 11", "Mon", "Press 1"]] },
    "a named part of a grid": { html: `<h2>Week</h2><div style="display:grid;grid-template:'a b c d' 30px 'e . . f' 30px / 100px 100px 100px 100px">${DAYS.map((d, i) => `<b style="grid-area:${"abcd"[i]}">${d}</b>`).join("")}<span style="grid-area:f">Job 12</span><span style="grid-area:e">Job 11</span></div>`, at: [["Job 12", "Thu", "Job 11"], ["Job 11", "Mon"]] },
    "a place of its own": { html: `<h2>Week</h2><div style="position:relative;height:120px">${DAYS.map((d, i) => `<b style="position:absolute;left:${100 + i * 120}px">${d}</b>`).join("")}<b style="position:absolute;top:40px">Press 1</b><b style="position:absolute;top:80px">Press 2</b><i style="position:absolute;top:80px;left:340px;width:110px;background:#cde">Job 12</i><i style="position:absolute;top:40px;left:460px">Job 11</i></div>`, at: [["Job 12", "Wed", "Press 2"], ["Job 11", "Thu", "Press 1"]] },
    "boxes as wide as each other": { css: ".r{display:flex}.r>*{flex:none;width:110px}", html: `<h2>Week</h2><div class=r><b></b>${DAYS.map((d) => `<b>${d}</b>`).join("")}</div><div class=r><b>Press 1</b><span></span><span></span><span></span><span>Job 11</span></div><div class=r><b>Press 2</b><span></span><span>Job 12</span></div>`, at: [["Job 12", "Tue", "Press 2"], ["Job 11", "Thu", "Press 1"]] },
    "boxes in a line that breaks": { css: ".g{width:500px;font-size:0}.g>*{display:inline-block;width:100px;height:24px;font-size:14px}", html: `<h2>Week</h2><div class=g><b></b>${DAYS.map((d) => `<b>${d}</b>`).join("")}<b>Press 1</b><span></span><span>Job 11</span><span></span><span></span><b>Press 2</b><span></span><span></span><span></span><span>Job 12</span></div>`, at: [["Job 12", "Thu", "Press 2"], ["Job 11", "Tue", "Press 1"]] },
    "a bar moved along": { css: ".h{display:grid;grid-template-columns:repeat(4,160px)}", html: `<h2>Week</h2><div class=h>${DAYS.map((d) => `<b>${d}</b>`).join("")}</div><div style="margin-left:320px;width:150px;background:#dfe">Job 12</div><div style="transform:translateX(480px);width:100px;background:#dfe">Job 11</div>`, at: [["Job 12", "Wed"], ["Job 11", "Thu"]] },
    "headings in a table of their own": { css: "table{table-layout:fixed;border-collapse:collapse}td,th{text-align:left}", html: `<h2>Week</h2><table style="width:760px"><tr><th style="width:360px">Press</th>${DAYS.map((d) => `<th style="width:100px">${d}</th>`).join("")}</tr></table><div style="height:60px;overflow-y:auto;width:775px"><table style="width:760px">${[["Press 1", "", "Job 11", "", ""], ["Press 2", "", "", "", "Job 12"], ["Press 3", "", "", "", ""], ["Press 4", "", "", "", ""]].map((r) => `<tr>${r.map((c, i) => `<td style="width:${i ? 100 : 360}px">${c}</td>`).join("")}</tr>`).join("")}</table></div>`, at: [["Job 12", "Thu", "Press 2"], ["Job 11", "Tue", "Press 1"]] },
    "cards under a row of names": { css: ".r{display:flex;gap:10px;align-items:flex-start}.r>*{width:180px;box-sizing:border-box}.r>div{background:#eee;padding:8px}p{margin:0 0 6px;padding:6px;border:1px solid #999}", html: `<h2>Week</h2><div class=r>${DAYS.map((d) => `<b>${d}</b>`).join("")}</div><div class=r><div><p>Job 11</p></div><div></div><div></div><div><p>Job 12</p></div></div>`, at: [["Job 12", "Thu"], ["Job 11", "Mon"]] },
  };
  for (const [how, x] of Object.entries(kinds)) { const w = await piece(x), got = await paper(w.p); await w.close(); assert.deepEqual(got.said, [], how); for (const [job, day, press] of x.at) try { stands(got, job, day, DAYS, press); } catch (e) { throw new Error(`${how}: ${e.message}`); } }
});

test("what is on the screen is on the paper once: a list that rolls, every choice picked, a pop-up first, the words of a drawing; and nothing folded, covered or slid out of sight", async () => {
  const w = await piece({ css: ".roll{height:80px;overflow:auto}.view{width:200px;overflow:hidden}.view>div{display:flex;width:600px;transform:translateX(-200px)}.view section{flex:none;width:200px}.under{position:relative}.under>div{position:absolute;inset:0;background:white}",
    html: `<h2>Yard</h2><div class=roll id=l></div><select multiple><option selected>Matte</option><option>Gloss</option><option selected>Clear</option></select><div class=view><div><section>Slide one</section><section>Slide two</section><section>Slide three</section></div></div><p style="clip-path:inset(100%)">Clipped off</p><details><summary>More</summary>Folded away</details><div class=under>Painted over<div>In front</div></div><svg width=400 height=120><text x=10 y=20><tspan x=10>Alder</tspan><tspan x=10 dy=18>19 open</tspan></text><foreignObject x=200 y=10 width=150 height=40><div xmlns="http://www.w3.org/1999/xhtml">Limit 85</div></foreignObject><g transform="translate(200 60)"><rect width=30 height=40 fill="#357"></rect><text y=-4>41 bales</text></g></svg><dialog id=d><h2>Slip 9001</h2><p>Pads 14</p></dialog>`,
    js: `for (let i = 1; i <= 40; i += 1) { const p = document.createElement("p"); p.textContent = "Order " + i + " of 40"; document.querySelector("#l").append(p); } document.querySelector("#l").scrollTop = 900; document.querySelector("#d").showModal();` });
  const got = await paper(w.p); await w.close(); assert.deepEqual(got.said, []);
  for (let i = 1; i <= 40; i += 1) assert.equal(got.text.split(`Order ${i} of 40`).length, 2, `Order ${i}`); for (const t of ["Matte, Clear", "Slide two", "In front", "Alder", "19 open", "Limit 85", "41 bales", "Slip 9001", "Pads 14"]) assert.equal(got.text.split(t).length, 2, `${t}: ${got.text.slice(-500)}`);
  assert.doesNotMatch(got.text, /Slide one|Slide three|Clipped off|Folded away|Painted over|Gloss/); assert.ok(got.pages === 2 && got.text.indexOf("Slip 9001") < got.text.indexOf("Yard"), "the pop-up is the first page");
  const [a, b, c, d] = ["Alder", "19 open", "Limit 85", "41 bales"].map((t) => one(got, t)); assert.ok(b.y > a.y + 10, "one label under the other"); assert.ok(c.x > a.x + 150 && d.x > a.x + 150 && d.y > c.y + 10, "each where it was drawn");
});

test("one too wide for paper comes in parts that each name their rows, and one too small to read is a list that names the row and the day of each job", async () => {
  const lay = (n, step, size, up = 0) => `<h2>Year</h2><div style="overflow:auto"><div style="position:relative;height:120px;width:${200 + n * step}px;font-size:${size}px;white-space:nowrap">${Array.from({ length: n }, (_, i) => `<b style="position:absolute;left:${100 + i * step}px">${up ? "" : "Wk "}${i + 1}.</b>`).join("")}<b style="position:absolute;top:40px">Mill 1</b><b style="position:absolute;top:80px">Mill 2</b><i style="position:absolute;top:40px;left:${100 + 4 * step}px">Run 7</i><i style="position:absolute;top:80px;left:${100 + (n - 2) * step}px">Run 8</i></div></div>`;
  const w = await piece({ html: lay(52, 82, 12) }), got = await paper(w.p); await w.close(); assert.deepEqual(got.said, []); assert.ok(got.wide <= 1, `off the edge by ${got.wide}`);
  for (const [run, week, mill] of [["Run 7", "Wk 5.", "Mill 1"], ["Run 8", "Wk 51.", "Mill 2"]]) { const r = one(got, run), h = one(got, week), rows = got.all.filter((x) => x.t === mill); assert.ok(Math.abs(r.x - h.x) < 8 && r.y > h.y, `${run} isn't under ${week}`); assert.ok(rows.length > 1 && rows.some((x) => Math.abs(x.y - r.y) < 6), `${run} isn't beside ${mill}`); }
  const s = await piece({ html: lay(90, 12, 5, 1) }), small = await paper(s.p); await s.close(); assert.match(small.text, /Mill 1, 5\.: Run 7/); assert.match(small.text, /Mill 2, 89\.: Run 8/); assert.match(small.text, /Too small to read on paper, so it is a list here/);
});

test("what can't be on the paper is said before the print window, from a button in the piece and from the keyboard in it or around it, and at the top of the paper", async () => {
  const w = await piece({ html: `<h2>Bays</h2><button id=b>Print the plan</button><input id=q><svg width=300 height=80><defs><g id=g><text x=8 y=24>Bay of 40</text></g></defs><use href="#g" x=10 y=10></use></svg>`, js: `document.querySelector("#b").onclick = () => hub.print().catch((e) => document.body.append(e.message));` }), { p, f } = w, box = p.getByRole("dialog"), asked = () => p.evaluate(() => window.asked);
  const says = async () => { await box.waitFor({ timeout: 8000 }).catch(async () => assert.fail(`no question came up; the piece says ${await f.evaluate(() => document.body.innerText)}, asked ${await asked()}`)); assert.match(await box.innerText(), /"Bay of 40" under "Bays" is on the screen and not on the paper/); assert.equal(await asked(), 0); };
  await f.locator("#b").click(); await says(); await box.getByRole("button", { name: "Don't print" }).click(); await box.waitFor({ state: "detached" }); assert.equal(await asked(), 0);
  await f.locator("#q").click(); await p.keyboard.press("Control+p"); await says(); await p.keyboard.press("Escape"); await box.waitFor({ state: "detached" }); assert.equal(await asked(), 0);
  await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press("Meta+p"); await says(); await box.getByRole("button", { name: "Print it anyway" }).click(); await wait(300); assert.equal(await asked(), 1); assert.match(await p.evaluate(() => window.printed), /^"Bay of 40" under "Bays" is on the screen and not on the paper/); await w.close();
  // one with nothing to say of asks nothing: the keys go to the browser, and from inside the piece straight to the print window
  const plain = await piece({ html: `<h2>Bays</h2><input id=q>` }); await plain.f.locator("#q").click(); await plain.p.keyboard.press("Control+p"); await wait(400); assert.equal(await plain.p.evaluate(() => window.asked), 1); assert.equal(await plain.p.getByRole("dialog").count(), 0); await plain.close();
});

test("a piece that lies about where its words stand gets out nothing but words, and holds nothing up", async () => {
  const w = await piece({ html: "<h2>Bays</h2>" }), got = await w.p.evaluate(async () => {
    const { hold } = await import("/assets/made-paper.js"), bad = `<img src=x onerror="window.taken=1">`, big = 1e308, f = document.querySelector(".md-box iframe"), loop = { t: "div", k: ["a"], i: [1] }; loop.k.push(loop); let sets = 0; const all = [], t0 = performance.now();
    const at_ = [[0, 0], [300, 0], [300, 40]].map(([x, y]) => [x, y, 60, 20]);   // words that have to be set again, one by one
    for (const [seen, tree] of [
      [at_.map((p, i) => ({ i: i + 1, p, z: 14, l: i ? [] : [[bad, p], [bad, [0, 20, 60, 20]]] })), { t: "div", k: at_.map((r, i) => ({ t: "div", k: [bad + i], i: [i + 1], r, put: true })) }],
      [at_.map((p, i) => ({ i: i + 1, p, z: 14 })), { t: "div", k: at_.map((r, i) => ({ t: "div", k: [bad + i], i: [i + 1], r, put: true })) }],   // the same, and true to its words
      [[{ i: 1, w: bad, p: [0, 0, big, big], z: big, l: [[bad, [NaN, "x", {}, null]]] }, { i: 2, w: bad, p: [bad, 0, -5, 9] }, { i: "x" }, null, 7, { i: 1e9, w: bad, p: [0, 0, 9, 9], k: bad }], { t: "div", k: ["a", { t: "p", k: [bad], i: [2], r: [big, -big, NaN, 0], put: true }], i: [1], r: "x", more: [2, 1e9, bad], edge: bad, real: true }],
      [Array.from({ length: 5000 }, (_, i) => ({ i: i + 1, p: [i % 7, i % 5, 500, 500], z: 9 })), { t: "div", k: Array.from({ length: 5000 }, (_, i) => ({ t: "span", k: ["w" + i], i: [i + 1], put: true, r: [i % 7, i % 5, 500, 500] })) }],
      [[{ i: 1, p: [0, 0, 5, 5] }], loop], [{ length: 1e9 }, { t: "svg", box: [big, bad], r: [bad], k: [{ t: "word", k: [bad] }, { t: "path", a: { d: bad, transform: "url(x)" } }, { t: "script" }], i: [1] }], "x", null].map((x) => (Array.isArray(x) ? x : [x, { t: "p", k: ["ok"] }]))) {
      hold(f, "Bad", { pages: [tree], seen, cells: seen }); dispatchEvent(new Event("beforeprint")); const out = document.querySelector("body > .mdp"); sets += out.querySelectorAll(".mdp-stage").length; all.push([out.querySelectorAll("img, script, iframe, a, link").length, /url\(/.test(out.outerHTML)]); dispatchEvent(new Event("afterprint"));
    }
    return { all, sets, taken: window.taken ?? null, ms: performance.now() - t0 };
  }); await w.close();
  assert.ok(got.all.length === 8 && got.all.every(([n, u]) => n === 0 && !u), JSON.stringify(got.all)); assert.ok(got.sets > 0, "some of it was set again"); assert.equal(got.taken, null); assert.ok(got.ms < 20000, `${Math.round(got.ms)} ms`);
});

test("printed the moment after a change, a long piece has the change or says it was still catching up, and leaving a box somebody typed in is no change", async () => {
  const lines = (n) => `for (let i = 0; i < ${n}; i += 1) { const p = document.createElement("p"); p.textContent = "line " + i; document.querySelector("#l").append(p); }`;
  const w = await piece({ html: `<button id=b>Go</button><p id=t>Total 100</p><div id=l></div>`, settled: 0, js: `${lines(4000)} let n = 100; document.querySelector("#b").onclick = () => { document.querySelector("#t").textContent = "Total " + (n += 1); };` });
  // printed as soon as it opened, and pressed the moment the print window is gone: while it prints nothing in it is drawn, and it catches up afterwards
  await w.p.evaluate(() => dispatchEvent(new Event("beforeprint"))); await w.p.emulateMedia({ media: "print" }); await wait(2500); await w.p.emulateMedia({ media: "screen" }); await w.p.evaluate(() => dispatchEvent(new Event("afterprint")));
  for (let i = 0; i < 25; i += 1) { const now = await w.f.evaluate(() => { document.querySelector("#b").click(); return document.querySelector("#t").textContent; }); await wait(30); const got = await paper(w.p); assert.ok(got.text.includes(now) || (/still catching up/.test(got.said.join()) || /hadn't finished opening/.test(got.text)), `press ${i + 1}: the screen says ${now}, the paper ${/Total \d+/.exec(got.text)}, and nothing says it is late`); }
  await wait(4000); const then = await paper(w.p); assert.deepEqual(then.said, []); assert.match(then.text, /Total 125/); await w.close();
  const box = await piece({ html: `<input id=q value=10><input id=t readonly value=45><div id=l></div>`, js: `${lines(1000)} document.querySelector("#q").oninput = (e) => { document.querySelector("#t").value = e.target.value * 4.5; };` });
  await box.f.locator("#q").fill("20"); await wait(3000); await box.f.locator("#q").evaluate((e) => e.blur()); await wait(60); const got = await paper(box.p); assert.deepEqual(got.said, []); assert.match(got.text, /20 90/); await box.close();
  // printing a page it made is no change to the piece, and neither is its button going grey for a moment
  const own = await piece({ html: `<div id=l></div>`, js: `${lines(3000)} const go = kit.button("Print one", async () => { const e = document.createElement("section"); e.textContent = "Only this"; await hub.print(e); await new Promise((r) => setTimeout(r, 400)); }); document.body.prepend(go);`, settled: 5000 });
  for (let i = 0; i < 3; i += 1) { await wait(5200); await own.f.getByRole("button", { name: "Print one" }).click(); for (let j = 0; j < 50 && (await own.p.evaluate(() => window.asked)) <= i; j += 1) await wait(10); assert.match(await own.p.evaluate(() => window.printed), /^Only this$/); const whole = await paper(own.p); assert.deepEqual(whole.said, [], `print ${i + 1}`); assert.match(whole.text, /line 2999/); } await own.close();
});

// ── long lists, through the browser's own printer ──
/** The pages that come out of the printer: their words, and how many have none. */
/** What stands in the edge of each page of a sheet that runs over several: its own heading, taken off here so a page with nothing else on it still counts as blank. */
const topsOf = (p) => p.evaluate(() => { dispatchEvent(new Event("beforeprint")); const got = [...document.querySelectorAll("body > .mdp [data-top]")].map((e) => e.dataset.top.normalize("NFKC")); dispatchEvent(new Event("afterprint")); return got; });
const printed = async (p) => { const tops = await topsOf(p), pages = pdfPages(await p.pdf({ format: "Letter" })).map((x) => { const t = tops.find((y) => x.text.startsWith(y)); const nth = /\bPage (\d+) of (\d+)\b/.exec(x.text), bare = nth ? x.text.replace(nth[0], "").trim() : x.text; return { ...x, top: t ?? null, text: t ? bare.slice(t.length).trim() : bare }; }); return { tops: pages.map((x) => x.top), pages: pages.length, blank: pages.filter((x) => !x.text).length, text: pages.map((x) => x.text).join(" ") }; };
/** A slow machine takes a while to describe a long piece, and paper printed before that says so. Printed again it has to be right: one that never catches up is still found out. */
const caughtUp = async (p) => { for (const until = Date.now() + 15000; Date.now() < until; await wait(200)) { const got = await paper(p); if (!/still catching up|hadn't finished opening/.test(`${got.said.join(" ")} ${got.text}`)) return; } };
const count = (text, t) => text.split(t).length - 1, PARTS = (n) => Array.from({ length: n }, (_, i) => ({ key: `ZQ${String(i + 1).padStart(4, "0")}X`, do: `Cut ${i + 1}`, many: 1 + (i % 13), price: i ? `$${(i + 10) * 3}.25` : "$701.37" }));
const LISTS = {
  "lines laid out with flex": (all) => `<ul style="list-style:none;padding:0">${all.map((r) => `<li style="display:flex;gap:8px"><span style="width:140px">${r.key}</span><span style="width:140px">${r.do}</span><span style="width:140px">${r.many}</span><span style="width:140px">${r.price}</span></li>`).join("")}</ul>`,
  "lines laid out with grid": (all) => `<ul style="list-style:none;padding:0">${all.map((r) => `<li style="display:grid;grid-template-columns:120px 1fr 60px 90px;padding:4px 0;border-bottom:1px solid #ccc"><span>${r.key}</span><span>${r.do}</span><span>${r.many}</span><span>${r.price}</span></li>`).join("")}</ul>`,
  "one grid around them all": (all) => `<div style="display:grid;grid-template-columns:1fr 80px 120px;row-gap:8px">${all.map((r) => `<b>${r.key}</b><span>4</span><span>${r.price}</span>`).join("")}</div>`,
  "a table with no headings": (all) => `<table>${all.map((r) => `<tr><td>${r.key}</td><td>4</td><td>${r.price}</td></tr>`).join("")}</table>`,
  cards: (all) => `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">${all.map((r) => `<article style="border:1px solid #999;padding:10px"><h3>${r.key}</h3><p>4 pieces</p><p>${r.price}</p></article>`).join("")}</div>`,
  "lines in a pre": (all) => `<pre>${all.map((r) => `${r.key}  4  ${r.price}`).join("\n")}</pre>`,
  "notes that keep their lines": (all) => `<p style="white-space:pre-line">${all.map((r) => `${r.key} 4 ${r.price}`).join("\n")}</p>`,
};
test("a list of 1, 40, 100 and 400 lines comes out of the printer with each line once, no page with nothing on it, and no more pages than it needs", async () => {
  const wrong = [];
  for (const [how, html] of Object.entries(LISTS)) for (const n of [1, 40, 100, 400]) {
    const all = PARTS(n), w = await piece({ html: `<h2>Packing list</h2>${html(all)}<p>Total for ${n} ZT77</p>`, settled: 0 }), got = (await caughtUp(w.p), await printed(w.p)), said = (await paper(w.p)).said; await w.close();
    const off = all.filter((r) => count(got.text, r.key) !== 1).map((r) => `${r.key} ${count(got.text, r.key)} times`), most = Math.ceil(n / (how === "cards" ? 6 : 18)) + 1, price = count(got.text, "$701.37"), total = count(got.text, "ZT77");
    if (off.length || got.blank || got.pages > most || price !== 1 || total !== 1 || said.length) wrong.push(`${how}, ${n}: ${got.pages} pages, ${got.blank} blank, first price ${price} times, total ${total} times, ${off.length} lines not once (${off.slice(0, 2)}), said ${said.slice(0, 2).join(" / ")}`);
  }
  assert.deepEqual(wrong, []);
});

test("a row stands again at the top of each page only where the piece itself says it is a heading", async () => {
  const cells = (r) => `<span>${r.key}</span><span>${r.do}</span><span>${r.many}</span><span>${r.price}</span>`, row = "display:grid;grid-template-columns:120px 1fr 60px 90px;padding:4px 0", rows = (all, head) => `${head}<ul style="list-style:none;padding:0;margin:0">${all.map((r) => `<li style="${row}">${cells(r)}</li>`).join("")}</ul>`, names = "<span>Part</span><span>Job</span><span>Pieces</span><span>Price each</span>", all = PARTS(100);
  const flex = (head) => { const wide = (x) => x.replaceAll("<span", '<span style="width:140px"'); return `<ul style="list-style:none;padding:0">${[head, ...all.map(cells)].map((x) => `<li style="display:flex;gap:8px">${wide(x)}</li>`).join("")}</ul>`; };
  const kinds = {
    "a table with a heading row": [`<table><thead><tr><th>Part</th><th>Pieces</th><th>Price each</th></tr></thead><tbody>${all.map((r) => `<tr><td>${r.key}</td><td>4</td><td>${r.price}</td></tr>`).join("")}</tbody></table>`, true],
    "rows with the parts of a table by name": [`<div role=table><div role=row style="${row}">${names.replaceAll("<span>", "<span role=columnheader>")}</div>${all.map((r) => `<div role=row style="${row}">${cells(r)}</div>`).join("")}</div>`, true],
    "a header over the list": [`<div>${rows(all, `<header style="${row}">${names}</header>`)}</div>`, true],
    "a first row in bold that nothing says is a heading": [`<div>${rows(all, `<div style="${row};font-weight:700">${names}</div>`)}</div>`, false],
    // these are set again on paper, line by line
    "a row of names in the list itself": [flex(names), false],
    "a row of names in the list, each named as a heading": [flex(names.replaceAll("<span>", "<span role=columnheader>")), true],
    "a header in every line of the list": [`<ul style="list-style:none;padding:0">${all.map((r) => `<li><header style="${row}">${cells(r)}</header></li>`).join("")}</ul>`, false],
  };
  const wrong = [];
  for (const [how, [html, again]] of Object.entries(kinds)) { const w = await piece({ html: `<h2>Packing list</h2>${html}` }), got = await printed(w.p); await w.close(); const heads = count(got.text, "Price each"), first = count(got.text, all[0].key); if (first !== 1 || (again ? heads < 1 || heads > got.pages : heads > 1)) wrong.push(`${how}: the heading ${heads} times on ${got.pages} pages, the first line ${first} times`); }
  assert.deepEqual(wrong, []);
});

test("paper that would say a line twice, lose one or leave pages empty is laid out plainly, and what is still wrong is said before the print window", async () => {
  const flex = LISTS["lines laid out with flex"], all = PARTS(100), html = `<h2>Packing list</h2>${flex(all)}`;
  // each a mistake in how a part is set again: the plain paper has none of it
  for (const [how, ...spoil] of [["the first line on every page", "made-check.js", "rows[0].atoms.every((a) => a.head)", "true"], ["a page of nothing after each line", "made-check.js", "min-height:${high}px", "min-height:${high + 1500}px"], ["a line left out", "made-check.js", "for (const a of b.atoms) { const e", "for (const a of b.atoms) { if (a.words === \"Cut 7\") a.words = \"Cut\"; const e"]]) {
    const w = await piece({ html, spoil }), got = await printed(w.p); await w.close();
    assert.deepEqual([got.blank, got.pages <= 7, ...all.filter((r) => count(got.text, r.key) !== 1 || !got.text.includes(r.do)).map((r) => r.key)], [0, true], how);
  }
  // and where the plain paper has it too, nothing is printed before somebody has read it
  const line = "const w = words(y);";
  for (const [how, to, says] of [["twice", "const w = words(y === \"ZQ0005X\" ? \"ZQ0005X ZQ0005X\" : y);", /"ZQ0005X" is on the paper more often than on the screen/], ["lost", "const w = words(y === \"Cut 5\" ? \"Cut\" : y);", /"Cut 5" is on the screen and not on the paper/]]) {
    const { p, close } = await piece({ html: `<h2>Packing list</h2>${all.slice(0, 9).map((r) => `<p>${r.key}</p><p>${r.do}</p>`).join("")}`, spoil: ["made-paper.js", line, to] }), box = p.getByRole("dialog"); await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press("Meta+p"); await box.waitFor({ timeout: 8000 }); assert.match(await box.innerText(), says, how); assert.equal(await p.evaluate(() => window.asked), 0, how); await close();
  }
});

test("words that stand against each other in the piece are no lost words on paper", async () => {
  const w = await piece({ html: `<h2>Bin</h2><p>1<span hidden>of</span>5 pieces</p><p><b>$</b>12<i>.50</i> each</p><p>Averyveryverylongpartnumberwithnospacesinit-00417-B and 3 more</p>` }), got = await paper(w.p); await w.close(); assert.deepEqual(got.said, []); assert.match(got.text, /15? ?5? pieces/);
});

test("a table too wide for any paper keeps its name and says each box once", async () => {
  const many = 40, w = await piece({ html: `<h2>Year</h2><table><caption>Runs by week</caption><thead><tr><th>Press</th>${Array.from({ length: many }, (_, i) => `<th>Week number ${i + 1}</th>`).join("")}</tr></thead><tbody>${[1, 2, 3].map((r) => `<tr><td>Mill ${r}</td>${Array.from({ length: many }, (_, i) => `<td style="white-space:nowrap">Run R${r}C${i + 1}Z today</td>`).join("")}</tr>`).join("")}</tbody></table>` }), got = await paper(w.p); await w.close();
  assert.deepEqual(got.said, []); assert.equal(count(got.text, "Runs by week"), 1); assert.match(got.text, /Part 1 of \d.*Part 2 of \d/); for (const r of [1, 2, 3]) for (let i = 1; i <= many; i += 1) assert.equal(count(got.text, `R${r}C${i}Z`), 1, `run ${i} of mill ${r}`); assert.ok(count(got.text, "Mill 2") > 1, "each part names its rows");
});

test("figures, a list, a board, a week plan, a calendar and a chart of our own kit print in their ordinary form, on one upright sheet where they fit", async () => {
  const parts = { table: `kit.figures(box("Short"), [{ says: "Open", is: "12" }, { says: "Late", is: "7" }, { says: "Worth", is: "$420" }]); kit.table(box("Orders"), { rows: rows.map((r) => ({ ...r, qty: 5 })), columns: [{ name: "Order", of: "title" }, { name: "Press", of: "lane" }, { name: "Pieces", of: "qty", type: "number" }, { name: "Day", of: "day", type: "date" }] });`, board: `kit.board(box("Board"), { rows, step: "lane", steps: ["Press 1", "Press 2", "Press 3"], card: (r) => ({ title: r.title }), onMove() {}, onOpen() {} });`, plan: `kit.plan(box("Plan"), { rows, lanes: ["Press 1", "Press 2"], lane: "lane", day: "day", from: "2026-06-08", days: 5, card: (r) => ({ title: r.title }), onMove() {}, onOpen() {} });`, calendar: `kit.calendar(box("Month"), { rows, day: "day", month: "2026-06", card: (r) => ({ title: r.title }), onOpen() {} });`, chart: `kit.chart(box("Chart"), { rows: [{ d: "Mon", v: 12 }, { d: "Tue", v: 30 }], x: "d", y: "v", unit: "pallets", says: "Pallets a day" });` };
  for (const [name, js] of Object.entries(parts)) {
    const w = await piece({ html: "<div id=out></div>", js: `const rows = [["Job 11", "Press 1", "2026-06-09"], ["Job 12", "Press 2", "2026-06-12"]].map(([title, lane, day]) => ({ key: title, title, lane, day })), box = (t) => { const e = kit.h("div"); document.querySelector("#out").append(kit.h("h2", {}, t), e); return e; }; ${js}` });
    const got = await w.p.evaluate(() => { dispatchEvent(new Event("beforeprint")); const o = document.querySelector("body > .mdp"), x = [o.querySelectorAll(".mdp-stage, .mdp-list").length, o.querySelectorAll(".is-wide").length, [...o.children].map((e) => e.style.zoom).join(""), o.querySelectorAll(".mdp-late").length, o.querySelectorAll(".mdp-bar").length > 0]; dispatchEvent(new Event("afterprint")); return x; });
    assert.deepEqual(got, [0, 0, "", 0, name === "chart"], name); if (name !== "chart") { const p = await paper(w.p); one(p, "Job 11"); one(p, "Job 12"); if (name === "plan") stands(p, "Job 12", "Fri Jun 12", ["Mon Jun 8", "Tue Jun 9", "Wed Jun 10", "Thu Jun 11", "Fri Jun 12"]); } await w.close();
  }
});

test("a long list with a column nobody has filled in yet is still a list: each row as high as its words, and no higher for how it stood on the screen", async () => {
  const w = await piece({ html: '<div id="acts"></div>', js: `const rows = Array.from({ length: 96 }, (_, i) => ({ tag: "ZQ" + (i + 100), came: "Wed Dec 31, 2025", days: i, whose: ["Ash Mill", "Village of Lower Marlow", "Harlan Stone"][i % 3], size: 36, step: "Shipped", state: "ok", by: "", went: "Fri Jan 16", why: null }));
    const page = () => { const t = kit.h("div", {}); kit.table(t, { rows, columns: ["tag", "came", "days", "whose", "size", "step", "state", "by", "went", "why"].map((of) => ({ name: of, of })) }); return t; };
    document.querySelector("#acts").replaceChildren(kit.button("Print every one", () => hub.print(page())));` });
  const got = await pressed(w, "Print every one"); await w.close();
  const at = got.all.filter((x) => /^ZQ\d+$/.test(x.t)).map((x) => x.y).sort((a, b) => a - b), steps = at.slice(1).map((y, i) => y - at[i]).sort((a, b) => a - b), usual = steps[48];
  assert.equal(at.length, 96); assert.ok(usual >= 27 && usual <= 32, `a row of one line is ${Math.round(usual)}px high`);
});

test("a form to fill in by hand prints as one, on one page and on three: rows high enough to write in, boxes and lines the size they are; and a blank page is still called blank", async () => {
  const A = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1)).join(""), line = '<div style="border-bottom:1px solid #000;height:34px"></div>', cell = '<td style="border:1px solid #888"></td>', wrong = [];
  // [html, what on the paper, how many of it, the least each is high, and how wide, pages]
  const table = (n) => `<table style="width:100%"><thead><tr><th>Part</th><th>Counted</th></tr></thead><tbody>${A(n, () => `<tr>${cell}${cell}</tr>`)}</tbody></table>`, forms = {
    "ruled lines": [(n) => A(n, () => line), 'div[style*="min-height"]', [12, 40], 34, 600], "lines by hr": [(n) => A(n, () => '<hr style="margin:34px 0">'), "hr", [12, 60], 1, 600],
    "lines drawn as a pattern": [(n) => A(n / 10, () => '<div style="height:320px;background:repeating-linear-gradient(#fff,#fff 31px,#bbb 31px,#bbb 32px)"></div>'), ".mdp-line", [20, 70], 31, 600],
    "an empty table": [table, "tbody tr", [20, 80], 28, 600], "a count sheet with one column to fill in": [(n) => `<table><thead><tr><th>Part</th><th>Counted</th></tr></thead><tbody>${A(n, (i) => `<tr><td>ZQ${i}X</td><td></td></tr>`)}</tbody></table>`, "tbody tr", [20, 80], 28, 100],
    "boxes with a name in them": [(n) => `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${A(n, (i) => `<div style="border:1px solid #000;height:120px">Check ${i}</div>`)}</div>`, ".mdp-keep", [8, 36], 120, 300],
    "boxes to type in": [(n) => A(n, () => '<p><input style="width:400px;height:34px"></p>'), ".mdp-box", [12, 40], 34, 400], "a box for notes": [(n) => A(n, () => '<textarea style="width:600px;height:700px"></textarea>'), ".mdp-box", [1, 3], 700, 600],
  };
  const sized = (p, what) => p.evaluate((sel) => { dispatchEvent(new Event("beforeprint")); const out = document.querySelector("body > .mdp"); out.style.cssText = "display:block;position:absolute;top:0;left:0;width:7.3in"; const all = [...out.querySelectorAll(sel)].map((e) => { const b = e.getBoundingClientRect(), z = Number(e.closest(".mdp-page").style.zoom || 1), c = [e, ...e.children].map((x) => getComputedStyle(x)); return { h: b.height / z, w: b.width / z, line: c.some((x) => ["Top", "Bottom"].some((k) => parseFloat(x[`border${k}Width`]) > 0)) }; }), say = [...out.querySelectorAll(".mdp-late p")].map((e) => e.textContent); dispatchEvent(new Event("afterprint")); return { all, say }; }, what);
  for (const [how, [html, what, many, high, wide]] of Object.entries(forms)) for (const [k, n] of many.entries()) {
    const w = await piece({ html: `<h2>Form</h2>${html(n)}<p>Signed ZT77</p>` }), { all, say } = await sized(w.p, what), got = await printed(w.p); await w.close();
    const off = all.filter((x) => x.h < high - 1 || x.w < wide - 1 || (how !== "a count sheet with one column to fill in" && !x.line)); if (say.length || all.length !== n || off.length || (k ? got.pages < 2 || got.pages > 4 : got.pages > 1) || count(got.text, "ZT77") !== 1) wrong.push(`${how}, ${n}: ${all.length} on ${got.pages} pages, ${off.length} off (${JSON.stringify(off[0] ?? null)}), said ${say.join(" / ")}`);
  }
  // a line after a word and a box to tick are as long and as wide as they are drawn
  const w = await piece({ html: '<h2>Form</h2><p><span style="display:inline-block;width:14px;height:14px;border:1px solid #000"></span> Guards on</p><div style="display:flex;gap:8px"><span>Name</span><span style="width:260px;border-bottom:1px solid #000"></span></div>' }), { all } = await sized(w.p, 'span[style*=" width: 14px"], div[style*=" width: 260px"]'); await w.close(); assert.deepEqual(all.map((x) => [Math.round(x.w), x.line]), [[14, true], [260, true]]);
  // the same empty rows with no line anywhere to write on: that is a page of nothing
  const bare = await piece({ html: `<h2>Form</h2>${A(30, () => '<table><tr style="height:100px"><td></td><td></td></tr></table>')}<p>Signed</p>` }), none = await paper(bare.p); await bare.close(); assert.match(none.said.join(), /It comes out with empty pages/);
  assert.deepEqual(wrong, []);
});

test("the name of a piece is on its paper once, whether its own page says it first or not", async () => {
  for (const [html, n] of [["<h2>Parts</h2><p>Bolt</p>", 1], ["<h1>Shop  Floor</h1><p>Bolt</p>", 1], ['<div><div style="font-size:22px">Shop floor</div><p>Bolt</p></div>', 1], ["<p>Bolt</p><h2>Parts of the shop floor</h2>", 2]]) {
    const w = await piece({ html }), got = await paper(w.p); await w.close(); assert.equal(count(got.text.toLowerCase(), "shop floor"), n, html);
  }
});

test("type keeps the size the piece asks for, up to what fits on the paper, and columns with a share of the width have it on paper too", async () => {
  const w = await piece({ css: ".a{font-size:60px}.b{font-size:92px}.c{font-size:170px}", html: "<div id=l data-page><div class=a>Bin 7</div><div class=b>A-14</div></div><div id=m data-page><div class=c>WAREHOUSE-9</div></div><div id=t data-page><div id=one></div><div id=two></div></div>", js: `const columns = [{ name: "Job", of: "job", wide: 3 }, { name: "Yard", of: "yard" }, { name: "Truck", of: "truck", wide: 2 }];
kit.table("#one", { rows: [{ key: "a", job: "J-1", yard: "North", truck: "Blue" }], columns }); kit.table("#two", { rows: [{ key: "b", job: "A fence at the far end of the yard, with a gate", yard: "S", truck: "The red one with the long bed" }], columns });` });
  const size = await w.p.evaluate(() => { dispatchEvent(new Event("beforeprint")); const out = document.querySelector("body > .mdp"); out.style.cssText = "display:block;position:absolute;top:0;left:0"; const got = [...out.children].map((q) => { q.style.width = `calc(${q.classList.contains("is-wide") ? "9.8in" : "7.3in"} / ${Number(q.style.zoom || 1)})`; return { over: q.scrollWidth - q.clientWidth, z: Number(q.style.zoom || 1), of: Object.fromEntries([...q.querySelectorAll("*")].map((e) => [e.textContent, parseFloat(getComputedStyle(e).fontSize)])) }; }); dispatchEvent(new Event("afterprint")); return got; });
  assert.equal(size[0].of["Bin 7"], 60); assert.equal(size[0].of["A-14"], 92); assert.ok(size[1].over <= 1, "nothing runs off the paper"); assert.ok(size[1].of["WAREHOUSE-9"] * size[1].z > 92, JSON.stringify(size[1]));
  const got = await paper(w.p); await w.close(); assert.deepEqual(got.said, []); for (const [a, b] of [["North", "S"], ["Blue", "The red one with the long bed"]]) assert.ok(Math.abs(one(got, a).x - one(got, b).x) < 3, `${a} at ${one(got, a).x} and ${b} at ${one(got, b).x}`);
  const [l, t] = [one(got, "Bin 7"), one(got, "A-14")]; assert.ok(t.y >= l.b - 14, "big words don't stand over each other");
});

test("a sheet that runs over several pages says on each what it belongs to, and one that fits on a page says it once", async () => {
  const rows = (t, n) => `<table><thead><tr><th>Order</th><th>Pallets</th></tr></thead><tbody>${Array.from({ length: n }, (_, i) => `<tr><td>${t}${i + 1}</td><td>14</td></tr>`).join("")}</tbody></table>`;
  const evil = '"} body{display:none} @page x{ \\'; const w = await piece({ html: `<section data-page><h1>Truck 3</h1><p>Friday, June 5</p>${rows("A", 90)}</section><section data-page><h1>Truck 4</h1>${rows("B", 5)}</section><section data-page><h2>${evil.replaceAll('"', "&quot;")}</h2>${rows("C", 60)}</section><section data-page>${rows("D", 60)}</section>` });
  const pages = pdfPages(await w.p.pdf({ format: "Letter" })), of = (t) => pages.filter((x) => new RegExp(`\\b${t}\\d`).test(x.text)), squeeze = (t) => t.replace(/\s+/g, "");
  assert.ok(of("A").length > 1 && of("C").length > 1 && of("D").length > 1, `${pages.length} pages`); assert.equal(of("B").length, 1);
  for (const x of of("A")) assert.ok(squeeze(x.text).startsWith("Truck3\u00b7Friday,June5"), x.text.slice(0, 80)); assert.equal(count(of("B")[0].text, "Truck 4"), 1); assert.doesNotMatch(of("B")[0].text, /Truck 3/);
  for (const x of of("C")) assert.ok(squeeze(x.text).startsWith(squeeze(evil)), x.text.slice(0, 80));
  // with no words of its own over its list, the piece's name; and nothing is left behind in the page
  for (const x of of("D")) assert.ok(squeeze(x.text).startsWith("Shopfloor"), x.text.slice(0, 80)); assert.equal(await w.p.evaluate(() => document.adoptedStyleSheets.length), 0); await w.close();
  // one list alone says which of its sheets each is; several papers in one print may go to several people, and no count joins them
  for (const x of pages) assert.doesNotMatch(x.text, /Page \d+ of/); const one = await piece({ html: `<h1>Truck 3</h1>${rows("A", 90)}` }), its = pdfPages(await one.p.pdf({ format: "Letter" })); await one.close();
  assert.ok(its.length > 1); its.forEach((x, i) => assert.match(x.text, new RegExp(`Page ${i + 1} of ${its.length}\\b`)));
});
