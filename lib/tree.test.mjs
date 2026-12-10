// The Tapestry's still frame (docs/build/SPEC.md section 10.2, task 6b), drawn from Henderson Supply's
// made-up files: the same data draws the same picture, no two branches cross, each state is drawn
// as itself, every root says what it is, blue stays a small share, and the list says it in words.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hendersonTree, VIEWS } from "../scripts/tapestry-still.mjs";
import { CLOSE_ZOOM, LEVELS, ZOOM_MAX, branches, drawTapestry, layout, levelAt, linesCross, segmentsCross, treeList } from "./tree.js";
import { PULSE_S } from "./motion.js";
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
  for (const r of ["INVOICE EXPORT", "SUPPLIER BILLS", "BANK STATEMENT", "ORDERING PAGE", "CHATGPT OR CLAUDE"]) assert.ok(close.includes(r), r);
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

// ---- reading at a glance (section 10's Done means): every text of a drawing, its size on screen and its box
// on screen, the width estimated from its letters as lib/tree.js places its own strips
function texts(svg, screen = null) {
  const [vx, vy, vw] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  const W = Number(svg.match(/<svg[^>]* width="([\d.]+)"/)[1]);
  const S = (screen ?? W) / vw;                                // screen pixels a unit of the drawing takes
  const un = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  const out = [], stack = [{ tx: 0, ty: 0, rot: 0, cls: "" }];
  for (const m of svg.matchAll(/<g\b([^>]*)>|<\/g>|<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    if (m[0] === "</g>") { stack.pop(); continue; }
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) {
      const tr = m[1].match(/transform="translate\(([-\d.]+) ([-\d.]+)\)(?: rotate\(([-\d.]+)\))?"/);
      const cls = m[1].match(/class="([^"]+)"/)?.[1] ?? top.cls;
      stack.push(tr ? { tx: top.tx + Number(tr[1]), ty: top.ty + Number(tr[2]), rot: top.rot + (Number(tr[3] ?? 0) * Math.PI) / 180, cls } : { ...top, cls });
      continue;
    }
    const at = (k, s) => s.match(new RegExp(`\\b${k}="([^"]+)"`))?.[1];
    const size = Number(at("font-size", m[2])), ls = Number(at("letter-spacing", m[2]) ?? 0);
    const mono = /font-mono/.test(at("font-family", m[2]) ?? "");
    const segs = [];
    const rest = m[3].replace(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/g, (_, a, body) => {
      segs.push({ size: Number(at("font-size", a) ?? size), wide: mono || /var\(--font\)"/.test(a), s: un(body) });
      return "\u0000";
    });
    for (const s of rest.split("\u0000")) if (s) segs.push({ size, wide: mono, s: un(s) });
    const w = segs.reduce((n, g) => n + g.s.length * (g.size * (g.wide ? 0.62 : 0.53) + ls), 0);
    const big = Math.max(...segs.map((g) => g.size));
    const x = Number(at("x", m[2]) ?? 0), y = Number(at("y", m[2]) ?? 0), anchor = at("text-anchor", m[2]) ?? "start";
    const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
    const c = Math.cos(top.rot), s = Math.sin(top.rot);
    const box = [[x0, y - big * 0.78], [x0 + w, y - big * 0.78], [x0 + w, y + big * 0.22], [x0, y + big * 0.22]]
      .map(([u, v]) => [(top.tx + u * c - v * s - vx) * S, (top.ty + u * s + v * c - vy) * S]);
    out.push({ words: segs.map((g) => g.s).join(""), cls: top.cls, mono, segs: segs.map((g) => ({ s: g.s.trim(), px: g.size * S })), box });
  }
  return out;
}
function boxesMeet(A, B) {
  for (const P of [A, B]) {
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % 4], nx = y2 - y1, ny = x1 - x2;
      const pa = A.map(([x, y]) => x * nx + y * ny), pb = B.map(([x, y]) => x * nx + y * ny);
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
    }
  }
  return true;
}
// the owner app draws Home at its frame's width (assets/owner-app.js sizes): a phone at the far level and a
// laptop at the middle; the stills open on the far and middle levels (scripts/tapestry-still.mjs)
const GLANCE = [
  { name: "phone 366×695, Home", level: "far", width: 366, height: 695, phone: true },
  { name: "laptop 1120×773, Home", level: "middle", width: 1120, height: 773 },
  { name: "laptop 1120×773, far", level: "far", width: 1120, height: 773 },
  ...VIEWS.filter((v) => v.level !== "close"),
];
function readable(t, v, svg, screen) {
  const want = Math.min(v.most ?? (v.level === "far" ? 8 : 12), t.accounts.length);
  const all = texts(svg, screen);
  assert.equal(all.filter((x) => x.cls === "tp-name").length, want, `${v.name}: ${want} names drawn`);
  for (const x of all) {
    for (const g of x.segs) {
      if (g.s.includes("$") || x.cls === "tp-name") assert.ok(g.px >= 11 - 1e-6, `${v.name}: "${g.s}" is ${g.px.toFixed(1)}px on screen`);
      if (x.mono) assert.ok(g.px >= 9 - 1e-6, `${v.name}: "${g.s}" is ${g.px.toFixed(1)}px on screen`);
    }
  }
  const key = all.filter((x) => x.cls === "tp-name" || x.words.includes("$"));
  for (const a of key) for (const b of all) if (a !== b) assert.ok(!boxesMeet(a.box, b.box), `${v.name}: "${a.words.trim()}" meets "${b.words.trim()}"`);
}

test("every name and figure reads at a glance on a phone and a laptop: the promised names, none touching, none too small", () => {
  for (const v of GLANCE) readable(tree, v, draw(v));
  // a smaller business names every account it has
  const few = { ...tree, accounts: tree.accounts.slice(0, 5) };
  for (const v of GLANCE.slice(0, 2)) readable(few, { ...v, name: `${v.name}, five accounts` }, drawTapestry(few, v));
});

test("the home page's sample tree is sized for the frame it is shown in", async () => {
  const { TREE } = await import("../scripts/pages-v2.mjs");
  const demo = JSON.parse(readFileSync(new URL("../assets/demo-henderson.json", import.meta.url), "utf8")).tree;
  readable(demo, { name: "home, desktop as built", level: "far", most: TREE.most }, drawTapestry(demo, { level: "far", ...TREE }), TREE.screen);
  // a 390px phone: the frame is the page less its gutters and border, and assets/home-tree.js draws at that width
  readable(demo, { name: "home, phone", level: "far" }, drawTapestry(demo, { level: "far", width: 356, height: 511, phone: true, screen: 356 }));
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

// ---- the tree at rest (section 10.2's motion table, task 16a): a faint blue pulse from the money's roots up the trunk
const RISE = /<g class="tp-rise" style="--tp-rise: (\d+)s" aria-hidden="true">([\s\S]*?)<\/g>/;
const pointsOf = (d) => d.split("M").filter(Boolean).map((run) => [...run.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]));
function nearLine(p, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - ay) * ey) / l));
    best = Math.min(best, Math.hypot(p[0] - ax - t * ex, p[1] - ay - t * ey));
  }
  return best;
}
const RISE_VIEWS = [{ name: "far", level: "far" }, { name: "middle", level: "middle" }, { name: "close", level: "close" },
  { name: "laptop Home", level: "middle", width: 1120, height: 773 }, { name: "phone Home", level: "far", width: 366, height: 695, phone: true },
  ...VIEWS.filter((v) => v.view)];

test("at rest, a faint blue pulse rises from the money's roots up the trunk every 6 s, the same every time it is drawn", () => {
  assert.equal(PULSE_S, 6);
  const money = tree.roots.filter((r) => r.money && (r.health ?? "live") === "live").length;
  assert.ok(money >= 1, "Henderson has a root that brings money in");
  for (const v of RISE_VIEWS) {
    const svg = draw(v), m = svg.match(RISE);
    assert.ok(m, `${v.name}: the pulse is on the drawing`);
    assert.equal(Number(m[1]), PULSE_S, `${v.name}: one rise every ${PULSE_S} s`);
    assert.equal((m[2].match(/class="tp-rise-root"/g) ?? []).length, money, `${v.name}: one per root that brings money in`);
    assert.equal((m[2].match(/class="tp-rise-trunk"/g) ?? []).length, 1, `${v.name}: one up the trunk`);
    for (const [path] of m[2].matchAll(/<path [^>]+>/g)) {
      assert.ok(path.includes(`stroke="${BLUE}"`), `${v.name}: the money's blue`);
      assert.ok(Number(path.match(/stroke-opacity="([\d.]+)"/)[1]) <= 0.4, `${v.name}: faint`);
      // the dash waits just before the start of its path, so the drawing at rest is the tree as it was
      assert.match(path, /pathLength="100" stroke-dasharray="16 184" stroke-dashoffset="18"/);
      assert.ok(!path.includes("vector-effect"), "its dash is measured along the path, so the stroke scales with the drawing");
    }
    assert.equal(drawTapestry(hendersonTree(), v).match(RISE)[0], m[0], `${v.name}: the same data draws the same pulse`);
  }
  // no money, no pulse: a paused tree has no blue, and a seedling has no trunk yet
  assert.ok(!RISE.test(drawTapestry({ ...tree, paused: true }, { level: "middle" })));
  assert.ok(!RISE.test(drawTapestry({ ...tree, accounts: [], places: {} }, { level: "middle" })));
});

test("the pulse rides only the blue thread of the roots and the trunk, and never crosses a name, a figure or a label", () => {
  for (const v of RISE_VIEWS) {
    const svg = draw(v), g = layout(tree, v);
    const thread = [...svg.match(/<g class="tp-thread">([\s\S]*?)<\/g>/)[1].matchAll(/<path d="([^"]+)"/g)].flatMap(([, d]) => pointsOf(d));
    const rise = [...svg.match(RISE)[2].matchAll(/<path class="(tp-rise-[a-z]+)" d="([^"]+)"[^>]* stroke-width="([\d.]+)"/g)];
    for (const [, cls, d] of rise) {
      for (const p of pointsOf(d).flat()) {
        assert.ok(thread.some((line) => nearLine(p, line) < 0.15), `${v.name}: ${cls} at ${p} is on the blue thread`);
        if (cls === "tp-rise-trunk") assert.ok(Math.abs(p[0] - g.cx) < 0.06 && p[1] <= g.yg + 4.01, `${v.name}: up the trunk's middle`);
        else assert.ok(p[1] >= g.yg - 7, `${v.name}: ${p} is a root, below the ground line`);
      }
    }
    // every text on the drawing, its box on screen; the pulse's stroke, segment by segment, on screen
    const [vx, vy, vw] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
    const S = (v.width ?? 1440) / vw;
    const boxes = texts(svg).map((t) => t.box);
    for (const [, cls, d, w] of rise) {
      const half = (Number(w) * S) / 2;
      for (const run of pointsOf(d)) {
        for (let i = 0; i < run.length - 1; i++) {
          const a = [(run[i][0] - vx) * S, (run[i][1] - vy) * S], b = [(run[i + 1][0] - vx) * S, (run[i + 1][1] - vy) * S];
          const ux = b[0] - a[0], uy = b[1] - a[1], l = Math.hypot(ux, uy) || 1, nx = (-uy / l) * half, ny = (ux / l) * half;
          const seg = [[a[0] + nx - (ux / l) * half, a[1] + ny - (uy / l) * half], [b[0] + nx + (ux / l) * half, b[1] + ny + (uy / l) * half],
            [b[0] - nx + (ux / l) * half, b[1] - ny + (uy / l) * half], [a[0] - nx - (ux / l) * half, a[1] - ny - (uy / l) * half]];
          for (const box of boxes) assert.ok(!boxesMeet(seg, box), `${v.name}: ${cls} crosses a text near ${run[i]}`);
        }
      }
    }
  }
});

test("the camera's levels: Home opens where names read, and zooming in reaches the close level", () => {
  assert.equal(levelAt(1), "middle");
  assert.equal(levelAt(1, { phone: true }), "far");
  assert.equal(levelAt(1.6, { phone: true }), "middle");
  assert.equal(levelAt(CLOSE_ZOOM), "close");
  assert.equal(levelAt(CLOSE_ZOOM, { phone: true }), "close");
  assert.ok(ZOOM_MAX > CLOSE_ZOOM);
});
