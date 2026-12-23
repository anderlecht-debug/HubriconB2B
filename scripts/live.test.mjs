// The working pieces on the systems' pages (scripts/platform-art/live.mjs, BRAND.md v12). They are the product's own
// answers written into the pages, so the product is asked again here: a page may not show what it no longer gives.
// Every figure, day, name and row must be the product's own (Hagen, 2026-12-22: "no silly mistakes like that", after a page kept a price
// the product no longer gave). When this is red: node scripts/platform-art/live.mjs, python3 scripts/platform-art/product_pages.py, then
// node scripts/build-pages.mjs, and look at what moved. Words a page keeps until he has seen the new ones are named in WAITS.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { WAITS, answers, answersHtml, built, builtHtml, checked, companyInputs, explore, exploreHtml } from "./platform-art/live.mjs";
import { SAMPLE_BUILT } from "../lib/owner.js";
import { companyOf } from "./argo.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const plain = (h) => h.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&[lr]dquo;/g, '"').replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const piece = (page) => { const h = read(page), a = h.indexOf('<figure class="lv '); assert.ok(a > 0, `${page} has its working piece`); return h.slice(a, h.indexOf("</figure>", a)); };
const inputs = await companyInputs();
/** Every page a visitor can open, and every working piece on it. */
const PAGES = [...readdirSync(new URL("../", import.meta.url)), ...readdirSync(new URL("../book/", import.meta.url)).map((f) => `book/${f}`)].filter((f) => f.endsWith(".html"));
const pieces = (page) => [...read(page).matchAll(/<figure class="lv lv-([a-z]+)"[\s\S]*?<\/figure>/g)].map((m) => ({ page, kind: m[1], html: m[0] }));

test("every example of the product on a page is what the product says today, figure for figure", async () => {
  const now = { map: exploreHtml(explore(inputs)), built: builtHtml(built(inputs)), ask: answersHtml(await answers(inputs)) };
  const all = PAGES.flatMap(pieces), rows = (h) => plain(h.replace(/<\/(?:li|tr|p|h3|div)>/g, "\n$&").replace(/\s*\n\s*/g, " / ")).split(" / ");
  for (const kind of Object.keys(now)) assert.ok(all.some((x) => x.kind === kind), `a page shows the ${kind} piece`);
  for (const { page, kind, html } of all) {
    if (kind === "check") continue;   // Argo's piece has a test of its own below
    assert.ok(now[kind], `${page}: a "${kind}" piece that nothing makes`);
    assert.deepEqual(rows(html), rows(now[kind]), `${page} shows what the product no longer says`);
    assert.equal(html, now[kind], `${page}: the piece is not the one live.mjs makes`);
  }
});

test("no dollar figure, day or percent is typed into a page beside its pieces: an example is made by live.mjs or not shown", () => {
  // the application's own ranges of yearly revenue are choices, not an example; the legal pages hold terms and their dates
  for (const page of PAGES.filter((f) => !["book.html", "privacy.html", "terms.html", "your-data.html", "admin.html", "team.html", "app.html"].includes(f))) {
    const h = read(page), body = h.slice(h.indexOf("<body")).replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<figure class="lv [\s\S]*?<\/figure>|<([a-z0-9]+)\b[^>]*\bdata-fill="[^"]*"[^>]*>[^<]*<\/\1>/g, " ");
    assert.deepEqual(plain(body).match(/\$\s?\d[\d,.]*|\b\d+(?:\.\d+)?%|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}\b/g) ?? [], [], page);
  }
});

test("words a page keeps until Hagen has seen the new ones are still waiting, and hold no figure", () => {
  const says = built(inputs).map((x) => x.how).join(" ");
  for (const [now, was] of WAITS) {
    assert.ok(says.includes(now), `the product no longer says "${now}": take it out of WAITS`);
    assert.doesNotMatch(now + was, /\d/);
  }
});

test("/start: what it says of the sample file is what the file holds", () => {
  const { rows } = companyOf("food").inputs, n = (x) => x.toLocaleString("en-US"), t = plain(read("start.html")), days = rows.map((r) => r.when).sort();
  const months = (+days.at(-1).slice(0, 4) - +days[0].slice(0, 4)) * 12 + (+days.at(-1).slice(5, 7) - +days[0].slice(5, 7)) + 1, count = (f) => n(new Set(rows.map(f)).size);
  for (const s of [`${months} months · ${n(rows.length)} lines`, `${count((r) => r.who)} accounts`, `${count((r) => r.code)} items`, `${count((r) => r.invoice)} orders`]) assert.ok(t.includes(s), s);
  assert.equal(SAMPLE_BUILT.lines, rows.length);
});

test("each piece says it is invented, and joins every tab to its pane", () => {
  for (const page of ["poneglyph.html", "hubris.html", "argo.html", "hermes.html"]) {
    const h = piece(page);
    assert.match(plain(h), /invented (company|businesses)/, page);
    const tabs = [...h.matchAll(/role="tab" id="([^"]+)" aria-controls="([^"]+)"/g)];
    assert.ok(tabs.length > 1, page);
    for (const [, tab, pane] of tabs) assert.ok(h.includes(`role="tabpanel" id="${pane}" aria-labelledby="${tab}"`), `${page}: ${tab}`);
  }
});

test("/poneglyph shows things the model still holds, each with its file", () => {
  const t = plain(piece("poneglyph.html"));
  for (const x of explore(inputs)) for (const s of [x.title, x.plural, x.file]) assert.ok(t.includes(s), `${x.kind}: ${s}`);
});

test("/hubris: each sentence on the page still gives the list under it", () => {
  const h = piece("hubris.html"), panes = h.split('role="tabpanel"').slice(1);
  built(inputs).forEach((x, i) => {
    assert.ok(plain(h).includes(x.words));
    assert.ok(x.rows.length, `"${x.words}" gives a list`);
    const shown = [...panes[i].matchAll(/<li><b>([^<]+)<\/b>/g)].map((m) => plain(m[1]));
    assert.ok(shown.length);
    for (const who of shown) assert.ok(x.rows.some((r) => r.who === who), `${x.name}: ${who} is on the page and not on the list`);
  });
});

test("/hermes: each question on the page still reads the rows under it", async () => {
  const panes = piece("hermes.html").split('role="tabpanel"').slice(1).map(plain);
  (await answers(inputs)).forEach((x, i) => {
    assert.ok(panes[i].includes(x.words));
    assert.ok(x.rows.length);
    for (const r of x.rows) for (const v of r) assert.ok(panes[i].includes(v), `${x.words}: ${v}`);
  });
});

test("/argo: the change that says the same thing passes, and the one that moves a number is held", () => {
  const [same, moves] = checked(), t = plain(piece("argo.html"));
  assert.equal(same.moved, 0);
  assert.ok(moves.moved > 0);
  assert.ok(moves.lists.find((l) => l.name === "Late invoices").held.every(Boolean));
  for (const f of moves.first) assert.ok(t.includes(`${f.trade}, ${f.order}`), f.trade);
  for (const c of [same, moves]) assert.ok(t.includes(c.change));
  // The saved set has grown by these since the page was made. Hagen has not said yes to a new /argo yet, so the page is held to
  // what it shows: every list on it as the product has it, its runs counted from its own rows, and nothing missing but these.
  const NOT_YET = ["Cost went up more than price", "Ordered and never came", "Billed twice", "Charged far from their usual price"];
  const panes = piece("argo.html").split('role="tabpanel"').slice(1), trades = same.first.length;
  [same, moves].forEach((x, i) => {
    const shown = [...panes[i].matchAll(/<tr><td>([^<]+)<\/td>((?:<td>(?:<i>Same<\/i>|<b class="is-moved">Moved<\/b>)<\/td>)+)<\/tr>/g)].map((m) => ({ name: plain(m[1]), held: [...m[2].matchAll(/<td><(b|i)/g)].map((c) => c[1] === "b") }));
    assert.deepEqual(shown, x.lists.filter((l) => !NOT_YET.includes(l.name)), `${x.change}: each list on the page as the product has it`);
    assert.deepEqual(x.lists.map((l) => l.name).filter((name) => !shown.some((l) => l.name === name)), NOT_YET, "lists run again that the page does not show");
    assert.ok(plain(panes[i]).includes(`${shown.length * trades} runs`));
    assert.equal(x.lists.length * trades, x.ran);
    if (x.moved) {
      assert.ok(plain(panes[i]).includes(`Held. ${shown.flatMap((l) => l.held).filter(Boolean).length} lists would show something else.`));
      x.first.forEach((f, j) => assert.ok(plain(panes[i]).includes(`${f.trade}, ${f.order} ${same.first[j].days} days ${f.days} days`), `${f.trade}: the days before and after`));
    }
  });
});

test("every film the pages name is there", () => {
  for (const [, f] of read("hubris.html").matchAll(/\/assets\/broll\/([\w-]+\.(?:mp4|jpg))/g)) assert.ok(existsSync(new URL(`../assets/broll/${f}`, import.meta.url)), f);
});
