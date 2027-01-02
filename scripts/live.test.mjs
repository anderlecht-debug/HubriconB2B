// The working pieces on the systems' pages (scripts/platform-art/live.mjs, BRAND.md v12). They are the product's own
// answers written into the pages, so the product is asked again here: a page may not show what it no longer gives.
// Every figure, day, name and row must be the product's own (Hagen, 2026-12-22: "no silly mistakes like that", after a page kept a price
// the product no longer gave). When this is red: node scripts/platform-art/live.mjs, python3 scripts/platform-art/product_pages.py, then
// node scripts/build-pages.mjs, and look at what moved.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { answers, answersHtml, companyInputs, explore, exploreHtml } from "./platform-art/live.mjs";
import { SAMPLE_BUILT } from "../lib/owner.js";
import { companyOf } from "./argo.mjs";
import { APP_NOTE, FILMS } from "./site-blocks.mjs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const plain = (h) => h.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&[lr]dquo;/g, '"').replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const piece = (page) => { const h = read(page), a = h.indexOf('<figure class="lv '); assert.ok(a > 0, `${page} has its working piece`); return h.slice(a, h.indexOf("</figure>", a)); };
const inputs = await companyInputs();
/** Every page a visitor can open, and every working piece on it. */
const PAGES = [...readdirSync(new URL("../", import.meta.url)), ...readdirSync(new URL("../book/", import.meta.url)).map((f) => `book/${f}`)].filter((f) => f.endsWith(".html"));
const pieces = (page) => [...read(page).matchAll(/<figure class="lv lv-([a-z]+)"[\s\S]*?<\/figure>/g)].map((m) => ({ page, kind: m[1], html: m[0] }));

test("every example of the product on a page is what the product says today, figure for figure", async () => {
  const now = { map: exploreHtml(explore(inputs)), ask: answersHtml(await answers(inputs)) };
  const all = PAGES.flatMap(pieces), rows = (h) => plain(h.replace(/<\/(?:li|tr|p|h3|div)>/g, "\n$&").replace(/\s*\n\s*/g, " / ")).split(" / ");
  for (const kind of Object.keys(now)) assert.ok(all.some((x) => x.kind === kind), `a page shows the ${kind} piece`);
  for (const { page, kind, html } of all) {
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

test("/start: what it says of the sample file is what the file holds", () => {
  const { rows } = companyOf("food").inputs, n = (x) => x.toLocaleString("en-US"), t = plain(read("start.html")), days = rows.map((r) => r.when).sort();
  const months = (+days.at(-1).slice(0, 4) - +days[0].slice(0, 4)) * 12 + (+days.at(-1).slice(5, 7) - +days[0].slice(5, 7)) + 1, count = (f) => n(new Set(rows.map(f)).size);
  for (const s of [`${months} months · ${n(rows.length)} lines`, `${count((r) => r.who)} accounts`, `${count((r) => r.code)} items`, `${count((r) => r.invoice)} orders`]) assert.ok(t.includes(s), s);
  assert.equal(SAMPLE_BUILT.lines, rows.length);
});

test("each piece says it is invented, and joins every tab to its pane", () => {
  for (const page of ["poneglyph.html", "hermes.html"]) {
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

test("/hermes: each question on the page still reads the rows under it", async () => {
  const panes = piece("hermes.html").split('role="tabpanel"').slice(1).map(plain);
  (await answers(inputs)).forEach((x, i) => {
    assert.ok(panes[i].includes(x.words));
    assert.ok(x.rows.length);
    for (const r of x.rows) for (const v of r) assert.ok(panes[i].includes(v), `${x.words}: ${v}`);
  });
});

/** What we no longer sell (docs/foundation/COMPANY.md, "Not the offer"), as the old pages put it. The founder, 2026-12-31: "if anything is not our offer, then just sack it." */
test("no public page shows what is not the offer: ready-made lists about quiet customers, late payers, prices or costs", () => {
  const OLD = /late on their usual|gone quiet|went quiet|stopped (?:buying|ordering)|hasn't ordered|aren't buying|paid late|paying late|late(?:-| )invoice|slow payer|past due|prices left behind|old prices|suppl(?:y|ier) rises|suppliers that went up|costs up|ready-made/i;
  // terms.html and your-data.html name what files teach Hubris: legal wording, which only Hagen changes
  for (const page of PAGES.filter((f) => !["terms.html", "your-data.html"].includes(f))) assert.doesNotMatch(plain(read(page)), OLD, page);
  // the only films of the software are the four of the offer, each with the note that the company is invented on the same page
  for (const page of PAGES) { const html = read(page), films = [...html.matchAll(/\/assets\/broll\/(app-[\w-]+)\./g)].map(([, n]) => n); for (const n of films) assert.ok(Object.hasOwn(FILMS, n), `${page}: ${n} is a film of screens the software no longer has`); if (films.length) assert.ok(plain(html).includes(APP_NOTE), page); }
});

test("every film the pages name is there", () => {
  for (const [, f] of PAGES.map(read).join("").matchAll(/\/assets\/broll\/([\w-]+\.(?:mp4|jpg))/g)) assert.ok(existsSync(new URL(`../assets/broll/${f}`, import.meta.url)), f);
});
