// The working pieces on the systems' pages (scripts/platform-art/live.mjs, BRAND.md v12). They are the product's own
// answers written into the pages, so the product is asked again here: a page may not show what it no longer gives.
// It asks for what a visitor reads (the names, the kinds, the held change), not for every figure, so a better sentence in the product
// does not turn this red; run live.mjs again to take it up.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { answers, built, checked, companyInputs, explore } from "./platform-art/live.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const plain = (h) => h.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&[lr]dquo;/g, '"').replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const piece = (page) => { const h = read(page), a = h.indexOf('<figure class="lv '); assert.ok(a > 0, `${page} has its working piece`); return h.slice(a, h.indexOf("</figure>", a)); };
const inputs = await companyInputs();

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
});

test("every film the pages name is there", () => {
  for (const [, f] of read("hubris.html").matchAll(/\/assets\/broll\/([\w-]+\.(?:mp4|jpg))/g)) assert.ok(existsSync(new URL(`../assets/broll/${f}`, import.meta.url)), f);
});
