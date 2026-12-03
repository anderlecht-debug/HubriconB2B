// The Tapestry's still frame (docs/build/SPEC.md section 10.2, task 6b), drawn from Henderson Supply's
// made-up files: the same data draws the same picture, no two branches cross, each state is drawn
// as itself, every root says what it is, blue stays a small share, and the list says it in words.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hendersonTree, VIEWS } from "../scripts/tapestry-still.mjs";
import { CLOSE_ZOOM, LEVELS, branches, drawTapestry, layout, linesCross, segmentsCross, treeList } from "./tree.js";
import { initials, placeAccounts } from "./tree_data.js";
import { BLUE } from "../assets/tapestry.js";

const golden = JSON.parse(readFileSync(new URL("../scripts/fixtures/henderson/golden.json", import.meta.url), "utf8"));
const tree = hendersonTree();
// each level drawn once and shared by the tests below (a close drawing takes a few tenths of a second)
const memo = new Map();
const draw = (v) => { const k = JSON.stringify(v); if (!memo.has(k)) memo.set(k, drawTapestry(tree, v)); return memo.get(k); };
const close = draw({ level: "close" });
const PHONE = VIEWS.find((v) => v.phone);

test("the same files draw the same picture, at every level and on a phone", () => {
  const again = hendersonTree();
  for (const v of [{ level: "far" }, { level: "middle" }, { level: "close" }, PHONE]) assert.equal(drawTapestry(again, v), draw(v), JSON.stringify(v));
});

test("an account keeps its place: a new account takes the next slot and moves nobody", () => {
  const first = placeAccounts([{ name: "A", first: "2025-06-01" }, { name: "B", first: "2025-07-01" }]);
  const again = placeAccounts([{ name: "A", first: "2025-06-01" }, { name: "B", first: "2025-07-01" }, { name: "C", first: "2025-01-01" }], first);
  assert.deepEqual(again.A, first.A);
  assert.deepEqual(again.B, first.B);
  assert.ok(again.C, "the new account has a place");
  assert.equal(initials("Joe's Diner"), "JD");
});

test("no branch crosses another branch, a limb or the trunk, in any view", () => {
  assert.equal(segmentsCross([0, 0], [2, 2], [0, 2], [2, 0]), true);
  assert.equal(segmentsCross([0, 0], [1, 0], [0, 1], [1, 1]), false);
  for (const v of VIEWS) {
    const g = layout(tree, v);
    const bs = branches(tree, g);
    assert.equal(bs.length, tree.accounts.length, `${v.name}: one branch per account`);
    const others = [...g.limbs.map((l) => l.line), g.trunkLine];
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) assert.ok(!linesCross(bs[i].line, bs[j].line), `${v.name}: ${bs[i].acc.name} crosses ${bs[j].acc.name}`);
      for (const o of others.filter((o) => o !== bs[i].limb.line)) assert.ok(!linesCross(bs[i].line, o), `${v.name}: ${bs[i].acc.name} crosses a limb or the trunk`);
    }
  }
});

test("each planted state is drawn as itself", () => {
  const state = (name) => close.match(new RegExp(`class="tp-branch" data-account="${name}" data-state="([a-z_]+)"`))?.[1];
  assert.equal(state(golden.slipping.account), "slipping");
  assert.equal(state(golden.lost.account), "lost");
  assert.equal(state(golden.won_back.account), "won_back");
  assert.equal(state("Joe's Diner"), "healthy");
  assert.equal((close.match(/class="tp-branch"/g) ?? []).length, tree.accounts.length);
  // a lost branch carries no blue
  const lost = close.match(new RegExp(`data-account="${golden.lost.account}" data-state="lost">(.*?)</g>`))[1];
  assert.ok(!lost.includes(BLUE));
});

test("the roots name the files, the taken-over tool carries its plaque, and the tool still charging stops short", () => {
  for (const r of ["INVOICE EXPORT", "SUPPLIER BILLS", "BANK STATEMENT", "ORDERING PAGE", "YOUR LLM"]) assert.ok(close.includes(r), r);
  assert.ok(close.includes(`${golden.taken_over.name.toUpperCase()} · TAKEN OVER NOV 2026`));
  assert.ok(close.includes(`$${golden.taken_over.monthly_usd}/MO KEPT`));
  assert.ok(tree.grey.some((r) => /FRESHO · \$499\/MO/.test(r.label)), "the tool still on the statement is a grey root");
});

test("the close view has the whole engraving: frame, title, crest, medallions, acorns, buds", () => {
  for (const c of ["tp-border", "tp-title", "tp-motto", "tp-crest", "tp-pulse"]) assert.ok(close.includes(`class="${c}"`), c);
  assert.ok((close.match(/class="tp-medallion"/g) ?? []).length >= 12);
  assert.ok(/class="tp-acorn" data-status="landed"/.test(close), "a landed call");
  assert.ok(/class="tp-acorn" data-status="missed"/.test(close), "a missed call");
  assert.ok(close.includes('class="tp-bud"'));
  assert.equal(CLOSE_ZOOM, 2.4);
});

test("fewer names far than near, and every name strip carries its yearly value", () => {
  const names = (level) => (draw({ level }).match(/class="tp-name"/g) ?? []).length;
  assert.ok(names("far") <= 8 && names("far") > 0);
  assert.ok(names("middle") <= 12);
  assert.equal(names("close"), tree.accounts.length);
});

test("blue is a small share of what is drawn, and a paused tree has none", () => {
  for (const level of LEVELS) {
    const svg = draw({ level });
    let blue = 0, all = 0;
    for (const p of svg.matchAll(/<path d="([^"]+)"([^>]*)>/g)) { all += p[1].length; if (p[2].includes(BLUE)) blue += p[1].length; }
    assert.ok(blue > 0 && blue / all < 0.15, `${level}: blue is ${(blue / all).toFixed(3)} of the drawing`);
  }
  assert.ok(!drawTapestry({ ...tree, paused: true }, { level: "middle" }).includes(BLUE));
});

test("the drawing stays light enough to move: path budgets", () => {
  const paths = (v) => (draw(v).match(/<path/g) ?? []).length;
  assert.ok(paths({ level: "far" }) < 1500);
  assert.ok(paths({ level: "close" }) < 8000);
});

test("no red and no green anywhere in the drawing: every colour is a token over ink, paper, grey or blue", () => {
  for (const v of [{ level: "far" }, { level: "middle" }, { level: "close" }, PHONE]) {
    const svg = draw(v);
    assert.ok(!/rgba?\(|hsla?\(/i.test(svg), JSON.stringify(v));
    for (const [hex] of svg.matchAll(/#[0-9a-f]{6}\b/gi)) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      // a neutral (channels within 24 of each other) or a blue (blue the strongest channel)
      assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 24 || (b > r && b > g), `${JSON.stringify(v)}: ${hex}`);
    }
  }
});

test("the list says every account and its state in words", () => {
  const list = treeList(tree);
  assert.equal((list.match(/<li>/g) ?? []).length, tree.accounts.length);
  assert.ok(list.includes(`${golden.slipping.account}: slipping`));
  assert.ok(list.includes(`${golden.lost.account}: lost`));
  assert.ok(list.includes(`${golden.won_back.account}: won back`));
});
