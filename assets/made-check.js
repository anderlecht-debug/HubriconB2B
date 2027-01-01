// The paper of a piece of the owner's own software, held against the screen it came from (docs/build/BUILDER.md, section 10). The frame sends a list of
// every word it shows and where each stands (assets/built-seen.js). Here the paper has been laid out, and is looked at the way a person would compare
// the two: is each word there, is it still in the same row and under the same heading, does nothing lie over anything else. A part that fails is set
// again word by word where it stood on the screen. Where that would be too small to read it becomes a list that names the row and the column of each
// thing. What still can't be put right is said, in words. All of it is this page's own work: the frame's list is numbers and words, checked here.
/* global clashIn */ // assets/clash.js, brought in below
import "/assets/clash.js";

const list = (v, most = 60000) => (Array.isArray(v) ? v.slice(0, most) : []), fin = (v, min = -1e6, max = 1e6) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : 0);
const rect = (p) => { const [x, y, w, h] = [0, 1, 2, 3].map((i) => fin(p?.[i])); return { x, y, w: Math.max(0, w), h: Math.max(0, h) }; }, NONE = { x: 0, y: 0, w: 0, h: 0 };
const right = (b) => b.x + b.w, foot = (b) => b.y + b.h, over = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1), acrossOf = (a, b) => over(a.x, right(a), b.x, right(b)), downOf = (a, b) => over(a.y, foot(a), b.y, foot(b));
const INLINE = new Set(["span", "b", "strong", "em", "i", "small", "sup", "sub"]), MANY = 12000, SMALL = 4.5, PAGE = 620, SIGN = { w: 326, h: 72, line: 28 };

/** The frame's list, as numbers and words and nothing else. */
export const seenIn = (tree) => new Map(list(tree?.seen).filter((e) => Number.isInteger(e?.i)).map((e) => [e.i, { i: e.i, p: Array.isArray(e.p) ? rect(e.p) : null, z: fin(e.z, 1, 200), b: e.b === true, m: e.m === true, u: e.u === true, a: fin(e.a, -360, 360), t: e.t === true, s: e.s === true, lost: e.lost === true, about: e.about === true, k: ["tick", "picture", "sign", "box"].includes(e.k) ? e.k : null, w: typeof e.w === "string" ? e.w.slice(0, 4000) : null, l: list(e.l, 6000).filter((x) => typeof x?.[0] === "string" && Array.isArray(x[1])).map((x) => [x[0].slice(0, 4000), rect(x[1])]) }]));

/** page: one page of the frame's tree. on: { words: id -> [first node, last node] or an element, nodes: tree node -> element } as made-paper.js built them. */
export function checker(tree, seen, on) {
  // ── the page as the frame told it ──
  const info = new Map(), at = new Map(), order = [];   // at: id -> { node, text, k }
  (function go(x, up, deep) {
    if (!x || typeof x !== "object" || info.has(x) || deep > 120) return; const me = { up, deep, n: order.length, r: Array.isArray(x.r) ? rect(x.r) : null, rigid: x.t === "svg" || x.real === true, set: null, units: 0 }; info.set(x, me); order.push(x);
    const ids = list(x.i, 70000); list(x.k, 70000).forEach((y, k) => { if (Number.isInteger(ids[k])) at.set(ids[k], { node: x, k, text: typeof y === "string" ? y : Array.isArray(y?.k) ? String(y.k[0] ?? "") : "" }); if (typeof y === "object") go(y, x, deep + 1); });
  })(tree, null, 0);
  // a tick, a box to write in or a picture is itself the thing: no words in it are looked at apart
  for (const [id, x] of at) if (["tick", "box", "img", "sign"].includes(x.node.t)) x.own = true; else if (!seen.has(id)) at.delete(id);
  const chain = (x) => { const out = []; for (; x; x = info.get(x)?.up) out.push(x); return out; };
  const spot = (id) => { const x = on.words.get(id); if (!x) return null; if (x instanceof Element) return x.isConnected ? x.getBoundingClientRect() : null; if (!x[0].isConnected || !x[1].isConnected) return null; const r = document.createRange(); r.setStartBefore(x[0]); r.setEndAfter(x[1]); return r.getBoundingClientRect(); };
  const shown = (r) => r && r.width > 0 && r.height > 0;

  // ── the things that have a place: a run of words, a tick, a box, a picture, a drawing, a table ──
  const units = [], tops = new Map();
  const add = (u) => { units.push(u); for (let x = u.node; x; x = info.get(x).up) info.get(x).units += u.count ?? 1; };
  for (const x of order) if (info.get(x).rigid && info.get(x).r) { let y = info.get(x).up; while (y && !info.get(y).rigid) y = info.get(y).up; if (!y) add({ node: x, box: info.get(x).r, whole: x, count: 2 }); }
  for (const [id, x] of at) { const e = seen.get(id); if (!e?.p || e.about || (e.k === "sign" && e.p.h <= 6) || chain(x.node).some((y) => info.get(y).rigid)) continue; add({ id, node: x.node, item: x, box: e.p }); }
  for (const u of units) {
    if (u.whole) { u.top = u.whole; continue; }
    // its cell: the widest box around it that holds nothing else, as long as it stands in that box
    let top = null, put = false; for (let x = u.node; x && info.get(x).units === 1; x = info.get(x).up) { const r = info.get(x).r; if (r && (acrossOf(r, u.box) < u.box.w * 0.6 || downOf(r, u.box) < u.box.h * 0.6)) break; top = x; if (x.put === true) put = true; }
    u.top = top; u.put = put; const r = top && info.get(top).r; if (r?.w && r.h) u.box = r;
  }
  const cells = []; for (const u of units) if (u.whole?.real === true) list(u.whole.edge, 2).forEach((row, k) => list(row, 400).forEach((p, i) => cells.push({ node: u.whole, top: u.whole, table: u.whole, last: k === 1, cell: i, box: rect(p) })));
  const placeOf = (u) => { let r = null; if (u.table) { const t = on.nodes.get(u.table), rows = t?.rows; r = rows?.[u.last ? rows.length - 1 : 0]?.cells[u.cell]?.getBoundingClientRect(); } else if (u.top || u.whole) r = on.nodes.get(u.top)?.getBoundingClientRect(); // a bar that lost its length is as wide as the paper: then it is its words that stand somewhere
    if (u.id && (!shown(r) || r.width > u.box.w * 1.3 + 20)) r = spot(u.id); return shown(r) ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };

  // ── what each stands under, and what it stands beside, on the screen ──
  const claims = [];
  function claim() {
    if (units.length + cells.length > MANY) return false;
    const lowers = [...units.filter((u) => u.whole?.real !== true), ...cells.filter((u) => !u.last)], uppers = [...units.filter((u) => u.whole?.real !== true), ...cells.filter((u) => u.last)];
    const near = (all, ask, start, end, from, to, put) => {
      const row = new Map(), W = 40, sorted = [...all].sort((a, b) => from(a.box) - from(b.box));
      for (const a of sorted) for (let i = Math.floor(start(a.box) / W); i <= Math.floor(end(a.box) / W) && i - Math.floor(start(a.box) / W) < 400; i += 1) (row.get(i) ?? row.set(i, []).get(i)).push(a);
      for (const b of ask) {
        const could = new Set(); for (let i = Math.floor(start(b.box) / W); i <= Math.floor(end(b.box) / W) && i - Math.floor(start(b.box) / W) < 400; i += 1) { const l = row.get(i) ?? []; let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (from(l[m].box) < from(b.box)) lo = m + 1; else hi = m; } for (let k = lo - 1, n = 0; k >= 0 && n < 12; k -= 1, n += 1) could.add(l[k]); }
        const size = (x) => to(x.box) - from(x.box), fits = [...could].filter((a) => a !== b && a.node !== (b.table ?? null) && to(a.box) <= from(b.box) + Math.min(size(a), size(b)) * 0.4 && over(start(a.box), end(a.box), start(b.box), end(b.box)) > Math.min(3, (end(a.box) - start(a.box)) / 2));
        if (!fits.length) continue; const best = Math.max(...fits.map((a) => to(a.box))), wide = (a) => over(start(a.box), end(a.box), start(b.box), end(b.box)); const line = fits.filter((a) => to(a.box) >= best - 6).sort((a, c) => wide(c) - wide(a));
        for (const a of b.put ? line : line.slice(0, 1)) put(a, b);
      }
    };
    near(uppers, lowers, (b) => b.x, right, (b) => b.y, foot, (a, b) => claims.push({ up: true, a, b }));
    near(units, units, (b) => b.y, foot, (b) => b.x, right, (a, b) => { if (downOf(a.box, b.box) >= Math.min(a.box.h, b.box.h) * 0.5) claims.push({ up: false, a, b }); });
    // which of them say something. Two things in one line of text only follow each other; two cards that wrap onto the next line are still two cards
    const groups = new Map(), same = (up, p, q) => { const [a, b, c, d] = up ? [p.x, right(p), q.x, right(q)] : [p.y, foot(p), q.y, foot(q)]; return Math.abs(a - c) <= 4 || Math.abs(b - d) <= 4 || Math.abs(a + b - c - d) <= 6; };
    for (const c of claims) {
      const pa = chain(c.a.top ?? c.a.node), pb = chain(c.b.top ?? c.b.node), sb = new Set(pb); let i = 0; while (i < pa.length && !sb.has(pa[i])) i += 1; c.in = pa[i]; if (!c.in) continue; const j = pb.indexOf(c.in); c.A = pa[i - 1] ?? c.a; c.B = pb[j - 1] ?? c.b;
      const one = (x) => x === c.a || x === c.b || (info.get(x)?.units ?? 1) === 1, flat = (x, u) => x === u || (INLINE.has(x.t) && !x.s?.show && x.put !== true), row = /flex|grid/.test(c.in.s?.show ?? ""), box = (x, u) => info.get(x)?.r ?? u.box, card = (x) => !one(x) && (x.shade === true || (Array.isArray(x.s?.rule) && x.s.rule.filter(Boolean).length > 2));
      if (!row && flat(c.A, c.a) && flat(c.B, c.b)) continue;
      const [ba, bb] = [box(c.A, c.a), box(c.B, c.b)], pad = c.up ? c.b.box.x - c.a.box.x : c.b.box.y - c.a.box.y; c.lined = same(c.up, c.a.box, c.b.box) || (pad > 0 && pad <= 16) || (one(c.B) && same(c.up, c.a.box, bb)) || (one(c.A) && same(c.up, ba, c.b.box));
      const [oa, ob] = [one(c.A), one(c.B)]; if (c.b.put || (c.a.put && oa && ob)) { c.counts = true; continue; } if (card(c.A) && card(c.B) && row) continue;
      if (oa && ob) { c.counts = c.lined || (c.A.s?.show !== "inline-block" && c.B.s?.show !== "inline-block"); continue; }
      const n = info.get(c.in).n; for (const k of oa !== ob ? [`${n} ${c.up} ${oa}`] : [`${n} ${c.up} a${info.get(c.A)?.n}`, `${n} ${c.up} b${info.get(c.B)?.n}`]) (groups.get(k) ?? groups.set(k, []).get(k)).push(c);
    }
    for (const g of groups.values()) if (new Set(g.map((c) => c.a)).size > 1 && new Set(g.map((c) => c.b)).size > 1 && g.filter((c) => c.lined).length >= g.length * 0.8) for (const c of g) if (c.lined) c.counts = true;
    // every heading in the row its own stands in, those with nothing under them too
    const rows = new Map(), rowOf = (x) => rows.get(x) ?? rows.set(x, uppers.filter((u) => u.node === x || under(u.node, x))).get(x);
    for (const c of claims) if (c.up && c.counts) c.peers = rowOf(info.get(c.A)?.units > 1 ? c.A : c.in).filter((o) => o !== c.a && downOf(o.box, c.a.box) > Math.min(o.box.h, c.a.box.h) * 0.5 && Math.abs(o.box.x - c.b.box.x) < 400);
    return true;
  }


  const under = (x, top) => { for (; x; x = info.get(x).up) if (x === top) return true; return false; };
  const counted = claim();

  // ── the paper beside it ──
  const inSet = (x) => { const y = chain(x).findLast((z) => info.get(z).set); return y ? info.get(y).set : null; };
  /** What of the screen isn't so on the paper: { gone: [id], bad: [{ in, from, to }] } */
  function look() {
    const gone = [], bad = [];
    for (const [id, e] of seen) if (!e.about && (e.lost || !shown(spot(id))) && !(e.k === "tick" && spot(id)) && belongs(id)) gone.push(id);
    const places = new Map(), place = (u) => { if (!places.has(u)) places.set(u, placeOf(u)); return places.get(u); };
    for (const c of claims) {
      const done = inSet(c.a.node); if (!c.counts || inSet(c.in) || (done && done === inSet(c.b.node))) continue; const a = place(c.a), b = place(c.b); if (!a || !b) continue; const less = (k) => Math.min(a[k], b[k]);
      const was = c.up ? acrossOf(c.a.box, c.b.box) / Math.max(1, Math.min(c.a.box.w, c.b.box.w)) : 1;
      // one that lined up with its heading still does, and it reaches under no heading it wasn't under
      const off = (p, q) => Math.min(Math.abs(p.x - q.x), Math.abs(right(p) - right(q)), Math.abs(p.x + p.w / 2 - q.x - q.w / 2)), more = c.up && c.peers?.some((o) => { const p = acrossOf(o.box, c.b.box) < acrossOf(c.a.box, c.b.box) && place(o); return p && acrossOf(p, b) > (acrossOf(o.box, c.b.box) > 0 ? acrossOf(a, b) + 2 : 3); });
      if (c.up ? !more && (off(c.a.box, c.b.box) > 16 || off(a, b) <= 28) && foot(a) <= b.y + less("h") * 0.5 && acrossOf(a, b) >= less("w") * Math.min(0.5, was * 0.7) - 0.5 : right(a) <= b.x + less("w") * 0.4 && downOf(a, b) >= less("h") * 0.4) continue;
      bad.push({ in: c.in, from: c.A, to: c.B, why: c.up ? "under" : "beside", name: called(c.b.id ?? null, c.b.node) });
    }
    // words over words, where the screen had none
    const all = units.filter((u) => u.id && !seen.get(u.id).a).map((u) => ({ u, p: ((r) => shown(r) && { x: r.left, y: r.top, w: r.width, h: r.height })(spot(u.id)) })).filter((x) => x.p).sort((a, b) => a.p.y - b.p.y);
    if (all.length <= MANY) for (let i = 0; i < all.length; i += 1) for (let j = i + 1, k = 0; j < all.length && all[j].p.y < foot(all[i].p) && k < 300; j += 1, k += 1) {
      const [p, q] = [all[i], all[j]], w = acrossOf(p.p, q.p), h = downOf(p.p, q.p); if (w < 3 || h < 4 || w * h < Math.min(p.p.w * p.p.h, q.p.w * q.p.h) * 0.25) continue; const [s, t] = [seen.get(p.u.id).p, seen.get(q.u.id).p]; if (acrossOf(s, t) > 1 && downOf(s, t) > 1) continue;
      const pa = chain(p.u.node), sb = new Set(chain(q.u.node)), top = pa.find((x) => sb.has(x)); if (top && !inSet(top)) bad.push({ in: top, why: "over", name: called(p.u.id) });
    }
    // lines that were lined up with spaces, broken somewhere else
    for (const u of units) if (u.id && u.node.s?.lines === true && / {2}|\t/.test(u.item.text) && !inSet(u.node)) { const r = spot(u.id), e = seen.get(u.id), rows = u.item.text.replace(/^\s*\n|\s+$/g, "").split("\n"), full = rows.filter((x) => x.trim()).length, n = Math.max(full, e.l.length) + rows.length - full, size = parseFloat(getComputedStyle(on.nodes.get(u.node)).lineHeight) || 20; if (r && r.height > (n + 0.6) * size * (r.height / Math.max(1, r.height))) bad.push({ in: u.node, why: "lines", name: called(u.id) }); }
    return { gone, bad };
  }
  const belongs = (id) => at.has(id) || order.some((x) => x.more && list(x.more).includes(id));
  const homeOf = (id) => at.get(id)?.node ?? order.find((x) => list(x.more).includes(id)) ?? tree;

  // ── set again, as it stood ──
  /** Words of this page's own on the paper, which the screen never had. */
  const ours = (words) => { const e = document.createElement("span"); e.dataset.ours = ""; e.textContent = words; return e; };
  const linesOf = (e, text) => (e.l.length && !e.a ? e.l : [[text, e.p]]);
  /** Everything in some of a thing's children, each with its own place. */
  function parts(top, kids) {
    const inIt = (x) => (kids ? kids.some((k) => under(x, k)) : under(x, top)), atoms = [], boxes = [], direct = (id) => { const x = at.get(id); return x && x.node === top; };
    const headed = (x) => chain(x).some((y) => y.head === true);
    for (const [id, x] of at) {
      const e = seen.get(id); if (!e?.p || !(inIt(x.node) || (!kids && direct(id)))) continue; if (chain(x.node).some((y) => info.get(y).rigid && under(y, top))) continue;
      if (x.own) { atoms.push({ ids: [id], ...e.p, keep: on.nodes.get(x.node), z: e.z, box: x.node.t, head: headed(x.node) }); continue; }
      const s = x.node.s ?? {}, head = headed(x.node), rows = linesOf(e, x.text); for (const [w, p] of rows) atoms.push({ ids: [id], ...p, w: p.w, head, run: rows.length === 1 && p.h > e.z * 2.2, lines: s.lines === true, words: s.lines === true ? w : w.replace(/\s+/g, " ").trim(), z: e.z, b: e.b, m: e.m, u: e.u, a: e.a, slant: s.slant === true, caps: ["uppercase", "capitalize"].includes(s.caps) ? s.caps : null });
    }
    for (const x of order) if (inIt(x) || x === top) { const o = info.get(x); if (o.rigid && o.r && on.nodes.get(x) && !chain(o.up).some((y) => info.get(y).rigid && under(y, top))) atoms.push({ ...o.r, keep: on.nodes.get(x), table: x.real === true ? x : null, rigid: true }); else if (o.r && !o.rigid && x !== top && o.r.w > 2 && o.r.h > 2 && !["tick", "box", "img", "sign"].includes(x.t)) { const rule = Array.isArray(x.s?.rule) ? x.s.rule.map((w) => fin(w, 0, 4)) : null; if (rule?.some(Boolean) || (x.shade === true && !x.bar) || x.bar) boxes.push({ ...o.r, rule: rule?.some(Boolean) ? rule : x.bar ? null : [1, 1, 1, 1], full: Boolean(x.bar) }); } }
    for (const x of order) if (inIt(x) || x === top) for (const id of list(x.more)) { const e = seen.get(id); if (e?.p && e.w && !e.lost && !e.t) { const rows = linesOf(e, e.w); for (const [w, p] of rows) atoms.push({ ids: [id], ...p, words: w, run: rows.length === 1 && p.h > e.z * 2.2, lines: true, z: e.z, b: e.b, m: e.m, u: e.u, a: e.a }); } }
    // a place to sign takes no room on the screen and an inch on paper: what stands under it moves down, and two of them stand one under the other
    for (const s of atoms.filter((a) => a.box === "sign" && a.h <= 6).sort((a, b) => a.y - b.y || a.x - b.x)) { const y = s.y; for (const a of [...atoms, ...boxes]) if (a !== s && (a.y > y - 1 || (a.y === y && a.x > s.x)) && !a.signed) a.y += SIGN.h; Object.assign(s, { y: y + SIGN.h - SIGN.line, w: SIGN.w, h: SIGN.line - 4, signed: true }); }
    return { atoms, boxes };
  }
  const div = (css, ...kids) => { const e = document.createElement("div"); e.style.cssText = css; e.append(...kids); return e; };
  function atomOf(a, x0, y0) {
    // the name of a row, said again beside another part of it
    if (a.again) { const { again, ...as } = a, e = atomOf(as.keep ? { ...as, keep: as.keep.cloneNode(true) } : as, x0, y0); e.dataset.ours = ""; return e; }
    const css = `position:absolute;left:${a.x - x0}px;top:${a.y - y0}px;`;
    if (a.keep) {
      if (a.table) { const row = list(a.table.edge, 2).map((r) => list(r, 400).map(rect)).sort((p, q) => q.length - p.length)[0] ?? [], many = Math.max(0, ...[...a.keep.rows].slice(0, 50).map((r) => [...r.cells].reduce((n, c) => n + c.colSpan, 0))); if (row.length === many) { a.keep.querySelector("colgroup")?.remove(); const g = document.createElement("colgroup"); for (const c of row) { const k = document.createElement("col"); k.style.width = `${c.w}px`; g.append(k); } const cap = a.keep.querySelector("caption"); if (cap) cap.after(g); else a.keep.prepend(g); a.keep.style.tableLayout = "fixed"; } }
      const e = div(`${css}width:${a.w}px;${a.table ? "" : `height:${a.h}px;`}`, a.keep); a.keep.style.margin = "0"; if (a.box === "box") a.keep.style.cssText = `display:block;width:${a.w}px;min-width:0;min-height:0;height:${a.h}px;line-height:${a.h - 2}px;font-size:${a.z}px;white-space:nowrap;overflow:visible`; return e;
    }
    const turned = Math.abs(a.a) > 2, e = document.createElement("span"); e.textContent = a.words;
    // several lines in one, measured only as a whole: they break again on paper, as wide as they were
    if (a.run && !turned) { e.style.cssText = `${css}display:block;width:${a.w}px;white-space:${a.lines ? "pre-wrap" : "normal"};font-size:${a.z}px;line-height:1.3;font-weight:${a.b ? 600 : 400};${a.slant ? "font-style:italic;" : ""}${a.u ? "text-decoration:line-through;" : ""}${a.caps ? `text-transform:${a.caps};` : ""}${a.m ? "font-family:monospace;" : ""}`; return e; }
    e.style.cssText = `${css}white-space:pre;font-size:${a.z}px;line-height:${turned ? "1.2" : `${a.h}px`};font-weight:${a.b ? 600 : 400};transform-origin:0 0;${a.slant ? "font-style:italic;" : ""}${a.u ? "text-decoration:line-through;" : ""}${a.caps ? `text-transform:${a.caps};` : ""}${a.m ? "font-family:monospace;" : ""}`;
    if (turned) { e.style.left = `${a.x - x0 + a.w / 2}px`; e.style.top = `${a.y - y0 + a.h / 2}px`; e.style.transform = `translate(-50%, -50%) rotate(${a.a}deg)`; e.style.transformOrigin = "50% 50%"; } else e.dataset.w = String(a.w);
    return e;
  }
  /** Rows of a page: what stands side by side stays together, and a page may end between any two. */
  function bands(atoms) {
    const out = []; for (const a of [...atoms].sort((p, q) => p.y - q.y)) { const last = out.at(-1); if (last && a.y < last.foot - 2) { last.atoms.push(a); last.foot = Math.max(last.foot, foot(a)); } else out.push({ y: a.y, foot: foot(a), atoms: [a] }); }
    return out.flatMap((b) => { if (b.foot - b.y <= PAGE || b.atoms.length < 2) return [b]; const cut = []; for (const a of b.atoms) { const last = cut.at(-1); if (last && a.y < last.y + PAGE) { last.atoms.push(a); last.foot = Math.max(last.foot, foot(a)); } else cut.push({ y: a.y, foot: foot(a), atoms: [a], cut: true }); } return cut; });
  }
  function drawn({ atoms, boxes }, words = null, first = new Set()) {
    const x0 = Math.min(...atoms.map((a) => a.x), ...boxes.map((a) => a.x)), x1 = Math.max(...atoms.map(right), ...boxes.map(right)), all = bands(atoms), t = document.createElement("table"), body = document.createElement("tbody"), wide = Math.ceil(x1 - x0) + 2; t.className = "mdp-stage"; t.style.width = `${wide}px`;
    if (words) { const c = document.createElement("caption"); c.dataset.ours = ""; c.textContent = words; t.append(c); }
    const top = Math.min(all[0].y, ...boxes.map((b) => b.y)), end = Math.max(all.at(-1).foot, ...boxes.map(foot)), rows = all.map((b, i) => ({ ...b, y: i ? b.y : top, next: all[i + 1]?.y ?? end }));
    // a row stands again at the top of each page only where the piece says it is a heading: any other printed twice is one line too many
    const head = rows.length > 1 && rows[0].atoms.every((a) => a.head) && end - top > PAGE && rows[0].foot - rows[0].y < 160 ? document.createElement("thead") : null;
    rows.forEach((b, i) => {
      const high = Math.max(b.foot - b.y, Math.min(b.next - b.y, b.foot - b.y + 60)), in_ = div(`position:relative;width:${wide}px;min-height:${high}px`), td = document.createElement("td"), tr = document.createElement("tr");
      for (const x of boxes) { const a = Math.max(x.y, b.y), z = Math.min(foot(x), b.y + high); if (z - a < 1 && !(x.h < 2)) continue; const e = div(`position:absolute;left:${x.x - x0}px;top:${a - b.y}px;width:${x.w}px;height:${Math.max(1, z - a)}px;${x.full ? "background:gray;print-color-adjust:exact;-webkit-print-color-adjust:exact;" : ""}`); if (x.rule) x.rule.forEach((w, k) => { if (w && (k % 2 || (k === 0 ? a === x.y : z >= foot(x) - 0.5))) e.style[["borderTop", "borderRight", "borderBottom", "borderLeft"][k]] = `${w}px solid #999`; }); in_.append(e); }
      // a table by itself may go over the end of a page, between its own rows
      const lone = b.atoms.length === 1 && (b.atoms[0].table || b.atoms[0].run); for (const a of b.atoms) { const e = atomOf(a, x0, b.y); if (a.table || (lone && a.run)) { e.style.position = "relative"; e.style.top = "0"; } in_.append(e); for (const id of a.ids ?? []) if (!a.keep && !first.has(id)) { first.add(id); on.words.set(id, e); } }
      if (lone) tr.className = "mdp-long"; td.append(in_); tr.append(td); (i === 0 && head ? head : body).append(tr);
    });
    if (head) t.append(head); t.append(body); return t;
  }
  /** One too wide for any paper, side by side in parts, each with the names of its rows. Cut only where no words are. */
  function split(p, room) {
    const x0 = Math.min(...p.atoms.map((a) => a.x)), x1 = Math.max(...p.atoms.map(right)); if (x1 - x0 <= room) return [p]; if (p.atoms.some((a) => a.rigid && a.w > room)) return null;
    const edges = [...new Set(p.atoms.map((a) => a.x))].sort((a, b) => a - b).filter((x) => x > x0 && !p.atoms.some((a) => a.x < x - 0.5 && right(a) > x + 0.5)); if (!edges.length) return null;
    const names = p.atoms.filter((a) => right(a) <= edges[0] + 0.5), wide = Math.max(...names.map(right)) - x0, again = wide < room * 0.35, cuts = [x0]; let from = x0, last = null;
    for (const x of [...edges, x1]) { if (x - from > room - (again && cuts.length > 1 ? wide : 0) && last != null && last > from) { cuts.push(last); from = last; } last = x; } cuts.push(x1 + 1);
    return cuts.slice(0, -1).map((a, i) => { const b = cuts[i + 1], move = i && again ? a - x0 - wide - 12 : 0, mine = p.atoms.filter((q) => q.x >= a - 0.5 && q.x < b - 0.5).map((q) => ({ ...q, x: q.x - move })); return { atoms: i && again ? [...names.map((q) => ({ ...q, again: true })), ...mine] : mine, boxes: p.boxes.filter((q) => over(q.x, right(q), a, b) > 1).map((q) => ({ ...q, x: Math.max(q.x, a) - move, w: Math.min(right(q), b) - Math.max(q.x, a) })) }; });
  }
  /** Each thing with the names of its column and its row: "Press 2, Wed: Job 312". */
  function listed(top, kids) {
    const ul = document.createElement("ul"), mine = units.filter((u) => u.id && (kids ? kids.some((k) => under(u.node, k)) : under(u.node, top))), up = new Map(), left = new Map(), first = Math.min(...mine.map((u) => u.box.y)), side = Math.min(...mine.map((u) => u.box.x)); ul.className = "mdp-list";
    for (const c of claims) (c.up ? up : left).set(c.b, [...((c.up ? up : left).get(c.b) ?? []), c.a]);
    const name = (u) => u.item.text.replace(/\s+/g, " ").trim(), lead = (m, u, ok) => { const seen_ = new Set(); let go = [u], out = []; while (go.length && seen_.size < 500) { const next = []; for (const x of go) for (const a of m.get(x) ?? []) if (!seen_.has(a) && a.id && under(a.node, top)) { seen_.add(a); if (ok(a)) out.push(a); else next.push(a); } if (out.length) return out; go = next; } return out; };
    const isTop = (u) => u.box.y < first + 6, isSide = (u) => u.box.x < side + 6;
    for (const u of mine) { const li = document.createElement("li"), names = isTop(u) || isSide(u) ? [] : [...lead(left, u, isSide), ...((h) => (h.length > 1 ? [h[0], h.at(-1)] : h))(lead(up, u, isTop).sort((a, b) => a.box.x - b.box.x))].map(name); if (isTop(u) || isSide(u)) continue; const b = u.item.own ? on.nodes.get(u.node) : document.createElement("span"); if (!u.item.own) b.textContent = name(u); if (names.length) li.append(ours(`${names.slice(0, 1).join("")}${names.length > 1 ? `, ${names.slice(1).join(" to ")}` : ""}: `)); li.append(b); ul.append(li); on.words.set(u.id, b); }
    const said = document.createElement("p"), told = (us) => us.flatMap((u, i) => { const e = u.item.own ? on.nodes.get(u.node) : document.createElement("span"); if (!u.item.own) e.textContent = name(u); on.words.set(u.id, said); return i ? [ours(", "), e] : [e]; }), across = told(mine.filter(isTop)), down = told(mine.filter((u) => isSide(u) && !isTop(u)));
    said.append(ours("Too small to read on paper, so it is a list here. Across the top it has "), ...across, ours(". Down the side it has "), ...(down.length ? down : [ours("nothing")]), ours("."));
    return [said, ul];
  }
  /** room: how wide a part may stand, before a page makes it smaller to fit. */
  function set(top, kids, room) {
    const home = on.nodes.get(top), me = info.get(top); if (!home) return false;
    // a part of it was set again before: the two are one part now
    if (kids && me.was) { const all = list(top.k, 70000).filter((x) => typeof x === "object"), n = [...kids, ...me.was.kids].map((x) => all.indexOf(x)); kids = all.slice(Math.min(...n), Math.max(...n) + 1); }
    const p = parts(top, kids); if (!p.atoms.length) return false;
    const sizes = p.atoms.filter((a) => a.words).map((a) => a.z).sort((a, b) => a - b), pieces = split(p, room), wide = (x) => Math.max(...x.atoms.map(right)) - Math.min(...x.atoms.map((a) => a.x)), once = new Set();
    const small = (sizes[sizes.length >> 1] ?? 14) * Math.min(1, 941 / Math.max(...(pieces ?? [p]).map(wide))) < SMALL;
    const spare = small && sizes.length > 3 && !p.atoms.some((a) => a.rigid) ? listed(top, kids) : (pieces ?? [p]).map((x, i, all) => drawn(x, all.length > 1 ? `Part ${i + 1} of ${all.length}` : null, once));
    if (pieces?.length > 1) spare.slice(1).forEach((t) => t.classList.add("mdp-next"));
    if (kids) {
      const old = [...(me.was?.els ?? []), ...kids.map((k) => on.nodes.get(k))].filter((e) => e?.parentNode === home); if (!old.length) return false;
      const first = [...home.childNodes].find((e) => old.includes(e)); first.before(...spare); for (const e of old) e.remove();
      for (const x of order) if (kids.some((k) => under(x, k))) info.get(x).set = top; me.was = { kids, els: spare };
    } else { for (const k of ["display", "padding", "border", "gridTemplateColumns", "textIndent"]) home.style[k] = ""; home.style.display = "block"; home.style.whiteSpace = "normal"; home.replaceChildren(...spare); me.set = top; }
    // a column is as wide as it was, and never less than what stands in it: a number on paper isn't broken in two
    for (const x of spare) for (const t of x.querySelectorAll("table")) if (t.style.tableLayout === "fixed" && [...t.rows].some((r) => [...r.cells].some((c) => c.scrollWidth > c.clientWidth + 1))) t.style.tableLayout = "auto";
    // the words as long as they were on the screen, whatever letters they were in there
    const runs = spare.flatMap((x) => [...x.querySelectorAll("span[data-w]")]), size = () => runs.map((e) => e.getBoundingClientRect().width);
    size().forEach((was, i) => { const e = runs[i], w = Number(e.dataset.w); if (was > w * 1.15 && w) e.style.fontSize = `${parseFloat(e.style.fontSize) * Math.max(0.5, w / was)}px`; });
    size().forEach((was, i) => { const e = runs[i], w = Number(e.dataset.w), n = e.textContent.length; delete e.dataset.w; if (was && w && n) e.style.letterSpacing = `${Math.min(4, Math.max(-2, (w - was) / n)).toFixed(3)}px`; });
    return true;
  }
  /** The part to set again: the children between the two that came apart, and any that stand beside those. */
  function range(b) {
    const top = b.in, all = list(top.k, 70000).filter((x) => typeof x === "object" && info.has(x)); if (/flex|grid/.test(top.s?.show ?? "") || !all.includes(b.from) || !all.includes(b.to) || ["ul", "ol", "dl"].includes(top.t) || info.get(top).rigid) return null;
    let [i, j] = [all.indexOf(b.from), all.indexOf(b.to)].sort((p, q) => p - q); const box = (k) => info.get(all[k]).r;
    for (let more = true; more;) { more = false; const y0 = Math.min(...all.slice(i, j + 1).map((x) => info.get(x).r?.y ?? Infinity)), y1 = Math.max(...all.slice(i, j + 1).map((x) => { const r = info.get(x).r; return r ? foot(r) : -Infinity; })); for (let k = 0; k < all.length; k += 1) if ((k < i || k > j) && box(k)?.h && over(box(k).y, foot(box(k)), y0, y1) > 4) { [i, j] = [Math.min(i, k), Math.max(j, k)]; more = true; } }
    return i === 0 && j === all.length - 1 ? null : all.slice(i, j + 1);
  }
  /** Everything that came apart, set again. -> whether anything was */
  function mend(found, room) {
    const jobs = new Map(); for (const b of found.bad) { const kids = range(b), had = jobs.get(b.in); if (!jobs.has(b.in)) jobs.set(b.in, kids); else if (had && kids) { const all = list(b.in.k, 70000).filter((x) => typeof x === "object"), i = Math.min(all.indexOf(had[0]), all.indexOf(kids[0])), j = Math.max(all.indexOf(had.at(-1)), all.indexOf(kids.at(-1))); jobs.set(b.in, all.slice(i, j + 1)); } else jobs.set(b.in, null); }
    for (const id of found.gone) { const e = seen.get(id); if (e?.p && e.w && !e.lost && !e.t && !e.k) { let x = homeOf(id); while (x && !info.get(x).r) x = info.get(x).up; if (x && !inSet(x) && !info.get(x).rigid) jobs.set(x, null); } }
    let any = false; for (const [top, kids] of jobs) { if (inSet(top)) continue; if ([...jobs].some(([o, k]) => o !== top && under(top, o) && (!k || k.some((x) => under(top, x))))) continue; if (set(top, kids, room)) any = true; }
    return any;
  }
  // ── in words ──
  const textOf = (x) => { let s = ""; const go = (y) => { if (typeof y === "string") s += y; else list(y?.k).forEach(go); }; go(x); return s.replace(/\s+/g, " ").trim(); };
  /** The part of the page something is in, by the heading that stands over it. */
  function called(id, node = homeOf(id)) {
    const heads = order.filter((x) => /^(h[1-6]|caption)$/.test(x.t) && textOf(x)), y = seen.get(id)?.p?.y ?? info.get(node).r?.y, over = heads.filter((x) => info.get(x).r && y != null && info.get(x).r.y <= y + 2).sort((a, b) => info.get(b).r.y - info.get(a).r.y)[0];
    const x = over ?? heads.findLast((h) => info.get(h).n <= info.get(node).n); return x ? textOf(x).slice(0, 80) : null;
  }
  return { look, mend, called, counted, seen, text: (id) => at.get(id)?.text || seen.get(id)?.w || "" };
}

/**
 * Each word on the screen is on the paper once. The words on the paper are gone through by themselves, whatever put them there, and a row the browser
 * says again on each page counts each time, unless the piece itself calls it a heading. tree: the frame's; gone: what is said to be missing already;
 * high: how much of a sheet goes on one page. -> { twice: [text], missing: [text] }, the rarest words first, each as it reads on the screen
 */
export function counted(out, tree, seen, gone, high) {
  const most = new Map(), least = new Map(), named = new Set(), from = new Map(), met = new Set(), split = (t) => String(t ?? "").split(/\s+/).filter(Boolean), more = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
  const say = (t, id, head) => { const e = Number.isInteger(id) ? seen.get(id) : null, sure = e && !e.about && !e.lost && !gone.has(id); for (const w of split(t)) { more(most, w); if (sure) more(least, w); if (head) named.add(w); if (!from.has(w)) from.set(w, String(t).replace(/\s+/g, " ").trim()); } };
  const go = (x, head, deep) => {
    if (!x || typeof x !== "object" || met.has(x) || deep > 400) return; met.add(x); const h = head || x.head === true, ids = list(x.i, 70000);
    if (x.t === "tick") { if (x.on === true) say("x", null, h); return; } if (x.t === "img") return;
    list(x.k, 70000).forEach((y, k) => { if (typeof y === "string") say(y, ids[k], h); else if (y?.t === "word") say(list(y.k)[0], ids[k], h); else go(y, h, deep + 1); }); for (const id of list(x.more, 70000)) say(seen.get(id)?.w, id, h);
  };
  for (const p of list(tree.pages, 2000)) go(p, false, 0);
  const paper = new Map(); let run = "", times = 1; const end = () => { for (const w of split(run)) more(paper, w, times > 1 && !named.has(w) ? times : 1); run = ""; };
  const walk = (e) => { for (const x of e.childNodes) { if (x.nodeType === 3) { run += x.data; continue; } if (x.nodeType !== 1 || "ours" in x.dataset || x.classList.contains("mdp-late")) { end(); continue; } if (x.localName === "wbr") continue; if ("run" in x.dataset) { walk(x); continue; } end(); const was = times; if (x.localName === "thead") times = Math.max(1, Math.ceil(x.parentElement.getBoundingClientRect().height / high(x))); walk(x); end(); times = was; } };
  walk(out); end();
  const rare = (all) => [...new Set(all.sort((a, b) => (most.get(a) ?? 0) - (most.get(b) ?? 0)).map((w) => from.get(w) ?? w))];
  return { twice: rare([...paper].filter(([w, n]) => n > (most.get(w) ?? 0)).map(([w]) => w)), missing: rare([...least].filter(([w, n]) => n > (paper.get(w) ?? 0)).map(([w]) => w)) };
}
/** Pages with nothing on them, or far more of them than what stands on them needs. high: how much of a sheet goes on one page. */
export function hollow(page, high) {
  const r = document.createRange(), top = page.getBoundingClientRect().top, spans = [], put = (b) => { if (b.width > 0 && b.height > 0) spans.push([b.top - top, b.bottom - top]); };
  const w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.data.trim()) { r.selectNodeContents(w.currentNode); for (const b of r.getClientRects()) put(b); }
  for (const e of page.querySelectorAll("img, svg, .mdp-bar, .mdp-box, .mdp-tick, .mdp-sign")) put(e.getBoundingClientRect());
  // a form to fill in by hand has lines and boxes where another page has words. What has a line round it or under it, and nothing in it, is room to write in,
  // and so is a finger's breadth over it. A page with neither words nor lines is blank
  for (const e of page.querySelectorAll("*")) if (!e.firstElementChild && !e.textContent.trim() && e.getClientRects().length) { const c = getComputedStyle(e); if (["Top", "Right", "Bottom", "Left"].some((k) => c[`border${k}Style`] !== "none" && parseFloat(c[`border${k}Width`]) > 0)) { const b = e.getBoundingClientRect(); put({ width: b.width, height: 1, top: b.top - 60, bottom: b.bottom }); } }
  let to = 0, full = 0, gap = 0; for (const [a, b] of spans.sort((p, q) => p[0] - q[0])) { gap = Math.max(gap, a - to); full += Math.max(0, b - Math.max(a, to)); to = Math.max(to, b); } const all = page.getBoundingClientRect().height; gap = Math.max(gap, all - to);
  return gap > high * 0.9 || (all > high * 3 && all > full * 8);
}

/** Words written over each other, or past the edge of the paper, on any page of it as it lies there. */
export function clashOf(out) {
  const got = { over: [], off: [] }; for (const p of out.children) { const b = p.getBoundingClientRect(), one = clashIn(p, { edge: { left: b.left, right: b.left + p.clientWidth } }); got.over.push(...one.over); got.off.push(...one.off); } return got;
}
/** What still isn't as on the screen, for the person who is about to print it. found: [{ check, gone, bad }] */
export function inWords(found, { twice = [], missing = [], empty = false, clash = null } = {}) {
  const say = [], once = (all, one, many) => { if (all.length) say.push(all.length > 1 ? `${many} The first is "${all[0].slice(0, 60)}".` : `"${all[0].slice(0, 60)}" ${one}`); }, near = (c, id) => { const h = c.called(id); return h ? ` under "${h}"` : ""; };
  const over = clash?.over ?? [], off = clash?.off ?? []; if (over.length) say.push(`${over.slice(0, 3).map(([a, b]) => `"${a.slice(0, 40)}" and "${b.slice(0, 40)}"`).join(", ")}${over.length > 3 ? `, and ${over.length - 3} more pairs,` : ""} are printed over each other.`);
  once(off, "runs off the edge of the paper.", `${off.length} pieces of text run off the edge of the paper.`);
  once(twice, "is on the paper more often than on the screen.", `${twice.length} pieces of text are on the paper more often than on the screen.`);
  once(missing, "is on the screen and not on the paper.", `${missing.length} pieces of text are on the screen and not on the paper.`);
  if (empty) say.push("It comes out with empty pages.");
  for (const { check: c, gone, bad } of found) {
    if (!c.counted) say.push("This is so long that Hubricon couldn't compare the paper with the screen. Look it over before you use it.");
    const by = new Map(); for (const id of gone) { const e = c.seen.get(id), k = `${e.k === "picture" ? "picture" : "words"}|${near(c, id)}`; by.set(k, [...(by.get(k) ?? []), id]); }
    for (const [k, ids] of by) { const [what, where] = [k.slice(0, k.indexOf("|")), k.slice(k.indexOf("|") + 1)], t = c.text(ids[0]).replace(/\s+/g, " ").trim().slice(0, 60); say.push(what === "picture" ? `${ids.length > 1 ? `${ids.length} pictures` : "A picture"}${where} couldn't be put on the paper.` : ids.length > 1 ? `${ids.length} pieces of text${where} are on the screen and not on the paper${t ? `. The first is "${t}"` : ""}.` : t ? `"${t}"${where} is on the screen and not on the paper.` : `A box${where} is on the screen and not on the paper.`); }
    const parts = new Set(bad.map((b) => b.name)); for (const n of parts) say.push(`${n ? `The part under "${n}"` : "Part of this"} doesn't stand on the paper as it does on the screen. Check its rows and columns on the screen.`);
  }
  return [...new Set(say)].slice(0, 8);
}
