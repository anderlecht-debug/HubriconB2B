// The manuals are written from the words on the call list (scripts/manuals.mjs): this fails when one is behind them,
// names a price or a share, or reads as something a contractor has to do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FLOW } from "../lib/caller.js";
import { MANUALS } from "../lib/team_page.js";
import { GOES_WRONG, PAPERS, WEEKS, pageOf, payOf, stampOf } from "./manuals.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), read = (f) => readFileSync(path.join(ROOT, f), "utf8");
const offer = JSON.parse(read("data/offer.json")), papers = PAPERS();
const wordsOn = (doc) => pageOf(doc).replace(/<style>[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/\s+/g, " ");

test("neither the paper nor the PDFs are behind the words: if this fails, run node scripts/manuals.mjs", () => {
  for (const { doc, md, pdf, text } of papers) {
    assert.equal(read(md), text, `${md} is behind`);
    const file = readFileSync(path.join(ROOT, pdf)).toString("latin1");
    assert.ok(file.startsWith("%PDF-") && file.trimEnd().endsWith(stampOf(doc)), `${pdf} is behind`);
    assert.equal((file.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length, doc.pages.length, `${pdf}: a page for each page`);
    assert.match(file, /\/MediaBox \[0 0 612 792\]/, "Letter");
  }
});

test("a page a step, and a week a step, each with room to write", () => {
  const [rep, weekly] = papers.map((p) => p.doc);
  for (const [i, x] of FLOW.entries()) {
    const p = rep.pages.find((y) => y.kicker === `Step ${i + 1} of 5`);
    assert.equal(p.title, x.name);
    assert.ok(p.blocks.some(([k]) => k === "write") && p.blocks.some(([k, t]) => k === "ul" && t === GOES_WRONG[x.key]), x.key);
  }
  assert.deepEqual(WEEKS.map((w) => w.step), FLOW.map((x) => x.key));
  assert.equal(weekly.pages.filter((p) => /^Week/.test(p.kicker ?? "")).length, 5);
});

test("the pay is in dollars from the offer, and no page says the price or a share", () => {
  const fee = offer.monthly_fee_usd, c = { ...offer.commission, ...JSON.parse(readFileSync(new URL("./pay_split.json", import.meta.url), "utf8")) };
  assert.equal(Math.round((c.setter_share + c.closer_share) * 100), Math.round(c.rep_share * 100));
  assert.match(payOf().join(" "), new RegExp(`\\$${(fee * c.setter_share).toLocaleString("en-US")}\\..*\\$${(fee * c.rep_share).toLocaleString("en-US")}\\.`));
  for (const { doc, text } of papers) for (const w of [wordsOn(doc), text]) {
    assert.ok(!w.includes(fee.toLocaleString("en-US")) && !w.includes(String(fee)), "the price");
    assert.doesNotMatch(w, /%|percent|per cent|\bhalf of|a third|a quarter of|a tenth/i, "a share beside dollars gives the price away");
  }
  assert.doesNotMatch(wordsOn(papers[1].doc), /\$/);
});

test("offered, never required: no register, no hours, no quota, and no line to read out", () => {
  const [rep, weekly] = papers.map((p) => wordsOn(p.doc));
  assert.match(weekly, /nobody has to come/);
  assert.match(weekly, /Don't take a register/);
  assert.match(rep, /you don't have to come to any/);
  for (const w of [rep, weekly]) {
    assert.doesNotMatch(w, /\b(?:mandatory|compulsory|quota|attendance|must (?:come|attend)|required)\b/i);
    assert.doesNotMatch(w, /[\u2014!]|\[your|\bSay:/);
  }
});

test("the team's own pages open them, and no public page does", () => {
  for (const { pdf } of papers) assert.ok(Object.values(MANUALS).some(([href]) => href === `/${pdf}`), pdf);
  const pages = readdirSync(ROOT).filter((f) => /\.(?:html|xml|txt)$/.test(f));
  assert.ok(pages.length > 5);
  for (const f of pages) assert.ok(!read(f).includes("/manuals/"), f);
});

test("how a rep's pay is divided is in no file the site serves: /data is public, /scripts is not deployed", () => {
  for (const f of readdirSync(new URL("../data/", import.meta.url)).filter((x) => x.endsWith(".json"))) assert.doesNotMatch(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"), /setter_share|closer_share|"split"/, f);
  assert.match(readFileSync(new URL("../.vercelignore", import.meta.url), "utf8"), /^scripts$/m);
});
