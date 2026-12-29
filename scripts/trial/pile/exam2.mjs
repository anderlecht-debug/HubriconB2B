/**
 * The second exam: twenty more invented shops, in twenty other trades, written by somebody who has not seen the reader (the format is book.mjs's).
 *
 *   exam2Shops(n = 20, seed = 1)              -> [{ name, trade, files, truth }], the same for the same seed
 *   node scripts/trial/pile/exam2.mjs         builds 40 shops from two seeds, sets every truth line beside the cell standing there, and counts
 *
 * The truth comes from the same rows that are laid out; check() reads the laid-out cells again by itself. Every company, person and figure is made up.
 * It keeps to what fresh.mjs and exam.mjs state at their tops. What was still open, as chosen here:
 *   names under a name     a list of customers, items or suppliers is "own", and its name column links to "customer", "item" or "supplier" like any other.
 *   order books, quotes    what a customer has asked for and not been billed for is "own"; "purchase_orders" is only what the shop orders from suppliers.
 *   price lists            "own", ours or a supplier's. A grid's headings are its heading row, the corner box included where it holds a word.
 *   total                  the line amounts, sales tax aside; for a stock count its value column; for who owes us the whole balance, not one age of it.
 *   a tab a month          one entry a tab, each with the lines of its own tab. A tab that only adds the others up is "nothing".
 *   unread                 only in a column of figures or days. A question mark in a column of words does not occur.
 *   ask                    as in fresh.mjs. "TBD" and "call" alone are not asked about, nor a note in the margin.
 *   legend words           a color's meaning, a margin note and a line under the table are in no line's cells.
 */
import { pathToFileURL } from "node:url";
import { bytesOf } from "./book.mjs";

// ------------------------------------------------------------------ chance and days, from a seed
const TODAY = "2026-12-14", MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const plus = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10), p2 = (n) => String(n).padStart(2, "0");
const cents = (n) => Math.round(n * 100) / 100, sum = (xs) => cents(xs.reduce((a, b) => a + b, 0));
function dice(words) {
  let a = 0x9e3779b9;
  for (const ch of words) a = Math.imul(a ^ ch.charCodeAt(0), 2654435761) ^ (a >>> 13);
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (x, y) => x + Math.floor(r() * (y - x + 1)), pick = (xs) => xs[int(0, xs.length - 1)];
  const mix = (xs) => { const o = [...xs]; for (let i = o.length - 1; i > 0; i--) { const j = int(0, i); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  return {
    int, pick, mix, hit: (p) => r() < p, some: (n, xs) => mix(xs).slice(0, n), rows: (n, f) => Array.from({ length: n }, (_, i) => f(i)),
    dec: (x, y, d = 1) => Number((x + r() * (y - x)).toFixed(d)), cash: (x, y) => Math.round((x + r() * (y - x)) * 20) / 20,
    ago: (x, y) => plus(TODAY, -int(x, y)), ahead: (x, y) => plus(TODAY, int(x, y)), inMonth: (m, y = 2026) => `${y}-${p2(m)}-${p2(int(1, 28))}`,
  };
}

// ------------------------------------------------------------------ a box: what stands in it (c), and what it says (t)
const commas = (n) => n.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ","), dollars = (n) => (n < 0 ? "-" : "") + "$" + commas(Math.abs(n));
function written(iso, how) {
  const [y, m, d] = iso.split("-").map(Number);
  return { mdy: `${m}/${d}/${y}`, mdyy: `${m}/${d}/${p2(y % 100)}`, mmddyyyy: `${p2(m)}/${p2(d)}/${y}`, dmy: `${p2(d)}/${p2(m)}/${y}`, iso, words: `${MONTHS[m - 1]} ${d}, ${y}`, dwords: `${d} ${MONTHS[m - 1]} ${y}` }[how];
}
const $ = (n) => ({ money: n }), D = (iso) => ({ day: iso }), P = (n) => ({ percent: n });
const W = (iso, how = "mdyy") => ({ c: written(iso, how), t: iso }), U = (n, unit) => ({ c: `${n} ${unit}`, t: n }), T$ = (n) => ({ c: dollars(n), t: n });
const na = (c = "N/A") => ({ c, t: null }), un = (c = "TBD") => ({ c, t: { unread: c } }), id = (n) => ({ c: n, t: String(n) });
const YN = (b) => ({ c: b ? "Y" : "N", t: b }), yes = (b) => ({ c: b ? "Yes" : "No", t: b }), tick = (b) => ({ c: b ? "x" : "", t: b ? true : null });
const twoWays = (iso) => ({ c: written(iso, "dmy"), t: iso.slice(5, 7) === iso.slice(8) ? iso : { either: [iso, `${iso.slice(0, 4)}-${iso.slice(8)}-${iso.slice(5, 7)}`] } });
const box = (x) => (x == null ? { c: "", t: null } : typeof x !== "object" ? { c: x, t: x === "" ? null : x } : "t" in x ? x : { c: x, t: x.day ?? x.money ?? x.percent });
const red = (row) => ({ row, paint: { red: true } }), struck = (row) => ({ row, paint: { struck: true } }), line = (...cells) => ({ line: cells }), RED = { v: "", red: true };

// ------------------------------------------------------------------ blocks: a table, a grid, or words that are no table
/** heads: "Kiln;Customer@customer;Fired|Date;Fired|Cone": @ says what the column names, | stands on two rows. rows: [cells] | red() | struck() | line() | null. */
function own(noun, heads, rows, opts = {}) {
  const cols = heads.split(";").map((h) => { const [name, link] = h.split("@"), [top, low] = name.includes("|") ? name.split("|") : [null, name]; return { top, low, link, full: top ? `${top} ${low}` : low }; });
  return { what: "own", noun, cols, rows, ...opts };
}
const grid = (noun, corner, tops, sides, price, opts = {}) => ({ what: "own", noun, grid: true, cols: [corner, ...tops].map((h) => ({ low: h, full: String(h) })), rows: sides.map((s, i) => [s, ...tops.map((t, j) => price(i, j))]), ...opts });
const plain = (...rows) => ({ what: "nothing", raw: rows.map((r) => (Array.isArray(r) ? r : [r])) });
const adds = (title, recs, key, of, head = ["Row Labels", "Sum of Amount"]) => {
  const keys = [...new Set(recs.map((r) => r[key]))].sort(), all = keys.map((x) => [x, sum(recs.filter((r) => r[key] === x).map((r) => r[of]))]);
  return plain(...(title ? [title, []] : []), head, ...all, ["Grand Total", sum(all.map((x) => x[1]))]);
};
const MONEY = new Set("price amt bal cost value cur d30 d60 d90 old tot out in".split(" ")), AMOUNT = { invoices: "amt", bills: "amt", statement: "amt", stock_count: "value", purchase_orders: "amt", receivables: "tot" };
/** An ordinary export. spec: "Date=day;Sold to=who". by: a line with the name above each group (and its total). df, m: how days and money are written. */
function std(what, spec, recs, { by, total, df, m = "n", every, ...opts } = {}) {
  const cols = spec.split(";").map((s) => s.split("=")), key = AMOUNT[what], has = cols.findIndex((c) => c[1] === key) + (by ? 1 : 0), counted = cols.some((c) => c[1] === key);
  const put = (r, k) => { const v = r[k]; return v == null || v === "" ? "" : k === "day" || k === "due" ? (df ? written(v, df) : D(v)) : MONEY.has(k) ? { n: v, $: $(v), t: dollars(v), c: commas(v) }[m] : v; };
  const row = (r) => [...(by ? [""] : []), ...cols.map((c) => put(r, c[1]))];
  const totals = (label, rs) => { const l = Array(has + 1).fill(""); l[0] = label; l[has] = put({ x: 0, [key]: sum(rs.map((r) => r[key])) }, key); return line(...l); };
  const groups = by ? [...new Set(recs.map((r) => r[by]))].sort().map((g) => [g, recs.filter((r) => r[by] === g)]) : [[null, recs]];
  const rows = groups.flatMap(([g, rs]) => [...(g ? [line(g)] : []), ...rs.flatMap((r, i) => (every && i && i % every === 0 ? [null, row(r)] : [row(r)])), ...(g && counted ? [totals(`Total ${opts.for ?? ""}${g}`, rs)] : [])]);
  if (total) rows.push(totals(total === true ? "TOTAL" : total, recs));
  return { what, cols: [...(by ? [""] : []), ...cols.map((c) => c[0])].map((h) => ({ low: h, full: h })), rows, lines_n: recs.length, ...(counted ? { total: sum(recs.map((r) => r[key])) } : {}), days: recs.map((r) => r.day), ...opts };
}
/** The same table again: exact, or older by its last `drop` lines. */
function again(b, of, drop = 0) {
  if (drop && b.rows.some((r) => r && r.line)) throw new Error("a copy that is short must have no totals");
  return { ...b, what: "copy", of, rows: drop ? b.rows.slice(0, -drop) : b.rows, ...(drop && b.days ? { days: b.days.slice(0, -drop) } : {}) };
}
const tab = (name, ...blocks) => ({ name, blocks }), hidden = (t) => ({ ...t, hidden: true });
const beside = (b, gap = 1) => ({ ...b, beside: true, gap });

function lay(blocks) {
  const rows = [], merges = [], truth = []; let top = 0, right = 0;
  const L = (c) => String.fromCharCode(65 + c), put = (r, c, v) => { while (rows.length <= r) rows.push([]); while (rows[r].length <= c) rows[r].push(""); rows[r][c] = v; };
  for (const b of blocks) {
    let r = b.beside ? top : rows.length ? rows.length + (b.gap ?? 2) : b.down ?? 0; const c0 = b.beside ? right + b.gap : 0;
    top = r;
    if (b.raw) { for (const l of b.raw) { l.forEach((v, i) => put(r, c0 + i, v)); r++; } truth.push({ what: "nothing" }); continue; }
    const width = b.cols.length; right = c0 + width;
    for (const t of b.title ?? []) { (Array.isArray(t) ? t : [t]).forEach((v, i) => put(r, c0 + i, v)); if (b.wide && t) merges.push(`${L(c0)}${r + 1}:${L(c0 + width - 1)}${r + 1}`); r++; }
    if (b.cols.some((c) => c.top)) {
      b.cols.forEach((c, i) => { if (!c.top || b.cols[i - 1]?.top === c.top) return; let j = i; while (b.cols[j + 1]?.top === c.top) j++; put(r, c0 + i, c.top); if (j > i) merges.push(`${L(c0 + i)}${r + 1}:${L(c0 + j)}${r + 1}`); });
      r++;
    }
    b.cols.forEach((c, i) => put(r, c0 + i, c.low)); r++;
    const lines = [], first = r; let n = 0;
    for (const x of b.rows) {
      if (!x) { r++; continue; }
      if (x.line) { x.line.forEach((v, i) => put(r, c0 + i, v)); r++; continue; }
      const cells = (x.row ?? x).map(box);
      cells.forEach((v, i) => put(r, c0 + i, x.paint ? { v: v.c, ...x.paint } : v.c));
      if (b.margin?.[n]) put(r, c0 + width + 1, b.margin[n]);
      if (b.grid) cells.slice(1).forEach((v, i) => lines.push({ at: r + 1, cells: { side: String(cells[0].t), top: b.cols[i + 1].full, box: v.t } }));
      else lines.push({ at: r + 1, cells: Object.fromEntries(b.cols.map((c, i) => [c.full, cells[i]?.t ?? null]).filter(([h]) => h)) });
      r++; n++;
    }
    for (const c of b.merge ?? []) for (let i = first; i < r; i++) { let j = i; while (j + 1 < r && rows[j + 1]?.[c0 + c] === rows[i][c0 + c]) rows[++j][c0 + c] = ""; if (j > i) merges.push(`${L(c0 + c)}${i + 1}:${L(c0 + c)}${j + 1}`); i = j; }
    for (const f of b.foot ?? []) { (Array.isArray(f) ? f : [f]).forEach((v, i) => put(r, c0 + i, v)); r++; }
    const says = { what: b.what, headings: b.cols.map((c) => c.full).filter(Boolean) };
    if (b.what === "copy") says.of = b.of;
    else if (b.what === "own") Object.assign(says, { noun: b.noun, lines, links: Object.fromEntries(b.cols.filter((c) => c.link).map((c) => [c.full, c.link])) }, b.grid ? { grid: true } : {});
    else Object.assign(says, { lines_n: b.lines_n }, b.total != null ? { total: b.total } : {});
    if (b.ask) says.ask = true;
    truth.push(says);
  }
  return { rows, merges, truth };
}

// ------------------------------------------------------------------ a shop, its people and its ordinary records
const csvCell = (c, df) => { const s = c == null ? "" : typeof c !== "object" ? String(c) : c.day ? written(c.day, df) : c.money != null ? dollars(c.money) : c.percent != null ? `${c.percent}%` : ""; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function open(k, name, trade, { cust, sup, items, mats, q = [1, 24], bq = [5, 200] }) {
  const goods = (s) => s.split("|").map((x) => { const [sku, item, unit, price] = x.split("~"); return { sku, item, unit, price: Number(price) }; });
  const s = { cust: cust.split("|"), sup: sup.split("|"), items: goods(items), mats: goods(mats) }, files = [], truth = [];
  const loose = (n) => (!k.hit(0.12) ? n : / (Inc\.|LLC|Co\.)$/.test(n) ? n.replace(/ (Inc\.|LLC|Co\.)$/, "") : n.toUpperCase());
  const lines = (n, whos, things, [lo, hi], tag, back) => {
    const out = []; let num = k.int(1100, 8800), days = k.rows(n, () => k.int(3, back)).sort((a, b) => b - a);
    while (out.length < n) {
      const who = k.pick(whos), day = plus(TODAY, -days[out.length]), no = `${tag}${num += k.int(1, 4)}`;
      for (const g of k.some(Math.min(k.int(1, 3), n - out.length), things)) { const qty = k.int(lo, hi); out.push({ cid: `C0${100 + whos.indexOf(who)}`, day, due: plus(day, 30), num: no, who, ...g, qty, amt: cents(qty * g.price), type: "Invoice", terms: "Net 30" }); }
    }
    let bal = 0; for (const r of out) r.bal = bal = cents(bal + r.amt);
    return out;
  };
  const saved = (back, blocks) => blocks.flatMap((b) => b.days ?? []).filter((d) => d && d <= TODAY).reduce((a, d) => (d > a ? d : a), plus(TODAY, -back)); // no file is older than its newest line
  Object.assign(s, {
    c: () => loose(k.pick(s.cust)), su: () => k.pick(s.sup), it: () => k.pick(s.items).item, sku: () => k.pick(s.items).sku, ma: () => k.pick(s.mats).item,
    sales: (n, back = 320, tag = "") => lines(n, s.cust, s.items, q, tag, back),
    bills: (n, back = 320) => lines(n, s.sup, s.mats, bq, "", back).map((r) => ({ ...r, type: "Bill" })),
    bank: (n, back = 60) => {
      let bal = k.cash(9000, 42000), chk = k.int(3000, 7000);
      return k.rows(n, () => k.int(2, back)).sort((a, b) => b - a).map((d) => {
        const inn = k.hit(0.4), check = !inn && k.hit(0.3), amt = inn ? k.cash(300, 6200) : -k.cash(25, 3100); bal = cents(bal + amt);
        const desc = inn ? k.pick([`DEPOSIT ${k.pick(s.cust).toUpperCase()}`, "MOBILE DEPOSIT", "MERCHANT SERVICES CREDIT"]) : check ? `CHECK ${++chk}` : k.pick([`ACH ${k.pick(s.sup).toUpperCase()}`, "PAYROLL", "CITY UTILITIES", "FUEL CARD PMT"]);
        return { day: plus(TODAY, -d), desc, amt, bal, chk: check ? chk : "", in: inn ? amt : null, out: inn ? null : -amt, kind: inn ? "CREDIT" : check ? "CHECK" : "DEBIT" };
      });
    },
    stock: (which = "items") => s[which].map((g) => { const on = k.int(0, 240), cost = which === "items" ? cents(g.price * 0.6) : g.price; return { ...g, on, cost, value: cents(on * cost), bin: `${k.pick("ABCD")}-${k.int(1, 18)}`, min: k.int(5, 40) }; }),
    pos: (n) => { let po = k.int(400, 2900); return k.rows(n, () => { const g = k.pick(s.mats), qty = k.int(...bq), day = k.ago(4, 70); return { po: po += k.int(1, 3), who: k.pick(s.sup), day, ...g, qty, amt: cents(qty * g.price), due: k.hit(0.85) ? plus(day, k.int(14, 90)) : null, got: k.hit(0.3) ? k.int(1, qty) : 0 }; }); },
    aging: () => s.cust.map((who, i) => { const v = [k.cash(200, 5000), ...[0.5, 0.35, 0.2, 0.15].map((p) => (k.hit(p) ? k.cash(60, 2600) : 0))]; return { i, who, cur: v[0], d30: v[1], d60: v[2], d90: v[3], old: v[4], tot: sum(v) }; }),
    owed: (n) => { let num = k.int(2100, 9000); const all = k.mix(s.cust); return k.rows(n, (i) => { const day = k.ago(5, 130); return { who: all[i] ?? k.pick(s.cust), num: num += k.int(1, 9), day, due: plus(day, 30), tot: k.cash(80, 7400), late: Math.max(0, Math.round((Date.parse(TODAY) - Date.parse(plus(day, 30))) / 86400000)) }; }); },
    x: (file, back, ...tabs) => {
      const laid = tabs.map((t) => ({ t, ...lay(t.blocks) }));
      files.push({ name: file, at: saved(back, tabs.flatMap((t) => t.blocks)), sheets: laid.map(({ t, rows, merges }) => ({ name: t.name, rows, ...(merges.length ? { merges } : {}), ...(t.hidden ? { hidden: true } : {}) })) });
      for (const { t, truth: says } of laid) for (const w of says) truth.push({ file, tab: t.name, ...w, ...(t.hidden ? { hidden: true } : {}) });
    },
    csv: (file, back, b, df = "mdy") => { const { rows, truth: [says] } = lay([b]); files.push({ name: file, at: saved(back, [b]), csv: rows.map((r) => r.map((c) => csvCell(c, df)).join(",")).join("\r\n") + "\r\n" }); truth.push({ file, tab: null, ...says }); },
    done: () => ({ name, trade, files, truth }),
  });
  return s;
}
const EMPTY = plain(), QBD = (name, what, span) => [name, what, span, ""];
const CHECKING = "Details=kind;Posting Date=day;Description=desc;Amount=amt;Balance=bal;Check or Slip #=chk", AGING = "=who;Current=cur;1 - 30=d30;31 - 60=d60;61 - 90=d90;> 90=old;TOTAL=tot";

// ------------------------------------------------------------------ the twenty shops
const SHOPS = [
(k) => {
  const N = "Corbel Lift Components", s = open(k, N, "elevator parts", {
    cust: "Tri-River Elevator Service Inc.|Hallmark Vertical|Pinnacle Hoist & Lift LLC|Dunmore Elevator Co.|Great Bend School District|Lakeshore Conveyance|Apex Shaft Services|Mercy Ridge Hospital",
    sup: "Harlan Tube & Bar|Ostrow Bearing Supply|Vickery Rubber|Copperline Electric|Midstate Fasteners",
    items: "DR-310~Door roller 3in~ea~18.4|DR-312~Door gib set~set~9.75|GV-20~Governor sheave 20in~ea~412|BU-07~Pit buffer spring~ea~236|HB-55~Hall button, brass~ea~31.5|CT-88~Contact kit 88~kit~64.2|RG-14~Roller guide~ea~188|IL-09~Interlock assembly~ea~147.25",
    mats: "~1018 round bar 1in~ft~4.1|~Urethane tire 3in~ea~3.35|~6203 bearing~ea~2.9|~Silver contact tip~ea~1.85|~Brass sheet .060~sht~88" });
  const sales = s.sales(70);
  s.x("Sales by customer detail.xlsx", 12, tab("Sheet1", std("invoices", "Type=type;Date=day;Num=num;Item=sku;Memo=item;Qty=qty;Sales Price=price;Amount=amt;Balance=bal", sales, { by: "who", total: true, title: QBD(N, "Sales by Customer Detail", "January 1 through December 11, 2026") })));
  s.x("Purchases by vendor.xlsx", 12, tab("Sheet1", std("bills", "Type=type;Date=day;Num=num;Memo=item;Qty=qty;Cost Price=price;Amount=amt", s.bills(38), { by: "who", total: true, title: QBD(N, "Purchases by Vendor Detail", "January 1 through December 11, 2026") })));
  s.csv("Checking4471_Activity.csv", 3, std("statement", CHECKING, s.bank(45), { df: "mmddyyyy" }));
  s.x("AR aging 11-30.xlsx", 13, tab("Sheet1", std("receivables", AGING, s.aging(), { total: true, title: QBD(N, "A/R Aging Summary", "As of November 30, 2026") })));
  s.x("Shelf count.xlsx", 20, tab("Count", std("stock_count", "Part=sku;Description=item;Bin=bin;Counted=on;Unit cost=cost;Value=value", s.stock(), { m: "$", total: "Total on the shelf" })), tab("Sheet2", EMPTY));
  let tag = 610; const units = k.rows(9, () => `OP-${tag += k.int(1, 6)}`);
  s.x("Door operator rebuilds.xlsx", 5, tab("In the shop", own(["operator", "rebuild", "unit"], "Tag;Model;Customer@customer;Building;Came in;Tech;Hours so far;Promised", units.map((u) => [u, k.pick(["HD-68", "HD-70", "MO-4"]), s.c(), k.pick(["North tower", "Garage", "Annex", "Main"]), D(k.ago(5, 60)), k.pick(["Lou", "Denise", "Marcus"]), k.dec(0, 18), k.hit(0.8) ? D(k.ahead(2, 30)) : un("call")]), { title: ["Operators in for rebuild"] })),
    tab("Parts used", own(["part", "used", "usage"], "Tag@operator;Part@item;Qty;Date", k.rows(16, () => [k.pick(units), s.sku(), k.int(1, 6), D(k.ago(1, 40))]))));
  s.x("Governor test certs.xlsx", 30, tab("2026", own(["test", "governor", "certificate", "cert"], "Cert No;Customer@customer;Tripping speed|Rated fpm;Tripping speed|Tripped fpm;Pull-through|lbs;Tested by;Date", k.rows(12, (i) => [`C26-${p2(i + 1)}`, s.c(), k.pick([200, 350, 500]), k.int(230, 610), k.int(300, 900), k.pick(["Denise", "Lou"]), D(k.ago(20, 300))]))));
  s.csv("drawing register.csv", 60, own(["drawing"], "Drawing;Rev;Part@item;Drawn by;Released", s.items.map((g, i) => [`D-${1040 + i * 3}`, k.pick(["A", "B", "C"]), g.sku, k.pick(["TK", "RMB"]), D(k.ago(70, 900))])));
  s.x("Core returns.xlsx", 8, tab("Cores", own(["core", "return", "credit"], "Customer@customer;Part@item;Shipped;Core back?;Core charge", k.rows(13, () => { const b = k.hit(0.6), r = [s.c(), s.sku(), D(k.ago(10, 120)), yes(b), $(k.pick([45, 75, 120]))]; return b ? r : red(r); }), { foot: [[], [RED, "yellow = still waiting on the core"]] })));
  s.x("Punch press dies.xlsx", 90, tab("Dies", own(["die", "tool"], "Die #;Makes@item;Hits since sharpening;Sharpen at;Last sharpened;Location", k.rows(8, (i) => [`00${41 + i}`, s.items[i].sku, k.int(500, 48000), 50000, W(k.ago(30, 400)), k.pick(["Rack 1", "Rack 2", "In press"])]), { margin: { 2: "ask Marcus about the chip on this one" } })));
  return s.done();
},
(k) => {
  const s = open(k, "Fellgate Cycles", "bicycle frames", { q: [1, 3], bq: [2, 60],
    cust: "Tom Aldous|Priya Venn|Marsh Lane Cycles|Oskar Lindqvist|Wheelhouse Leeds|Hannah Croft|Peak & Pedal|D. Okafor|Ruth Sandiford",
    sup: "Kestrel Tubing|Benlow Dropouts|Ashby Powder Coat|Northern Braze Supplies",
    items: "FG-RD~Fell road frame~ea~1450|FG-GR~Garth gravel frame~ea~1625|FG-TR~Tarn track frame~ea~1380|FK-01~Lugged fork~ea~340|RP-TT~Top tube replacement~ea~285|RP-DO~Dropout repair~ea~120|PT-1C~Respray, one colour~ea~210",
    mats: "~Down tube 34.9 x 0.8~ea~31|~Seat tube 28.6~ea~27.5|~Lug set, long point~set~46|~Brass rod 2.4mm~kg~22|~Silver solder 56%~ea~38|~Dropout pair, vertical~pr~24" });
  const sales = s.sales(42, 330, "INV-0"), bills = s.bills(26);
  s.csv("Xero - Sales invoices export.csv", 4, std("invoices", "ContactName=who;InvoiceNumber=num;InvoiceDate=day;DueDate=due;Description=item;Quantity=qty;UnitAmount=price;LineAmount=amt", sales, { df: "dmy" }));
  s.csv("Xero - Bills export.csv", 4, std("bills", "ContactName=who;InvoiceNumber=num;InvoiceDate=day;DueDate=due;Description=item;Quantity=qty;UnitAmount=price;LineAmount=amt", bills, { df: "dmy" }));
  s.csv("statement (3).csv", 9, std("statement", "Date=day;Details=desc;Money out=out;Money in=in;Balance=bal", s.bank(34), { df: "dmy" }));
  const names = k.mix(s.cust), builds = names.map((_, i) => `B${p2(26)}-${p2(i + 3)}`);
  s.x("BUILD QUEUE.xlsx", 1, tab("Queue", own(["build", "frame", "queue"], "Build no.;Customer@customer;Frame@item;Deposit paid;Jig date;Paint colour;Due out", names.map((c, i) => [builds[i], c, s.items[k.int(0, 2)].item, yes(k.hit(0.7)), W(k.ahead(1, 60), "dwords"), k.pick(["Moss", "RAL 5002", "Raw lacquer", "Oxblood"]), k.hit(0.75) ? W(k.ahead(62, 150), "dwords") : un()]), { title: ["Fellgate build queue", "Do not promise anything before Easter!"] })),
    tab("Geometry", own(["geometry", "measurement", "fit", "angle"], "Build no.@build;Seat tube mm;Top tube mm;Head angle;Seat angle;BB drop mm;Fork rake mm", builds.map((b) => [b, k.int(500, 610), k.int(520, 595), k.dec(70, 74), k.dec(72, 74.5), k.int(65, 78), k.int(43, 52)]))));
  s.x("Tube stock.xlsx", 15, tab("Tubes", std("stock_count", "Tube / part=item;In the rack=on;Paid each=cost;Worth=value", s.stock("mats"), { total: "Total" })));
  s.x("Repairs book.xlsx", 2, tab("Repairs", own(["repair"], "Ticket;Whose@customer;Make;What's wrong;Quoted;Said yes;Done", k.rows(14, (i) => [id(301 + i), s.c(), k.pick(["ours", "old steel tourer", "track bike", "tandem"]), k.pick(["cracked seat lug", "bent hanger", "rusted BB shell", "dented top tube"]), T$(k.cash(60, 420)), tick(k.hit(0.6)), tick(k.hit(0.4))]))));
  s.csv("tube butting chart.csv", 200, own(["tube", "butting"], "Tube;Outside dia mm;Butted ends mm;Middle mm;Weight g;Supplier@supplier", ["Down tube", "Top tube", "Seat tube", "Chainstay", "Seatstay", "Steerer"].map((t) => [t, k.dec(14, 35), k.dec(0.7, 1.2), k.dec(0.4, 0.6), k.int(120, 420), s.su()])));
  s.x("Paint oven log.xlsx", 6, tab("Oven", own(["paint", "oven", "bake"], "Date;Build no.@build;Coat;Temp C;Minutes;Result", k.rows(17, () => [D(k.ago(2, 90)), k.pick(builds), k.pick(["primer", "colour", "lacquer"]), k.int(140, 185), k.int(20, 45), k.pick(["ok", "ok", "ok", "runs, flat back"])]))));
  s.x("who still owes.xlsx", 3, tab("Sheet1", std("receivables", "Name=who;Invoice=num;Invoiced=day;Owing=tot", s.owed(7), { total: "Altogether" })));
  s.csv("show list.csv", 40, own(["show", "event"], "Show;Town;Starts;Stand cost;Going?", [["Handmade Bike Fair", "Bristol", D("2027-03-19"), 680, yes(true)], ["Northern Frame Day", "Skipton", D("2027-05-08"), 140, yes(true)], ["Steel Is Real", "Cardiff", D("2027-06-26"), 310, yes(false)], ["Velo Winter", "Glasgow", D("2027-01-23"), un("?"), yes(false)]]), "dmy");
  return s.done();
},
(k) => {
  const N = "Brinewell Pickle Company", s = open(k, N, "pickles", { q: [2, 60], bq: [10, 400],
    cust: "Corner Fork Markets LLC|Halvorsen Deli|Greenleaf Co-op|Big Oak BBQ|Sandwich Union|Valley Foodservice Inc.|Tuck & Rye|Saltbox Provisions",
    sup: "Lindgren Farms|Ohio Jar & Lid|Bay Spice Traders|Keller Vinegar Works|Redline Freight",
    items: "~Classic Dill Spears 24oz~case~38.4|~Bread & Butter Chips 16oz~case~31.2|~Hot Garlic Halves 32oz~case~44|~Pickled Okra 16oz~case~39.6|~Sauerkraut 5 gal pail~pail~52|~Dill Relish 1 gal~case~46.5",
    mats: "~Pickling cucumbers #2~bu~21.5|~32oz jar~ea~.62|~24oz jar~ea~.55|~70mm lid gold~ea~.11|~White vinegar 100 grain~gal~2.85|~Dill weed~lb~9.4|~Pickling salt~lb~.34" });
  const sales = s.sales(80);
  s.csv("Brinewell_Sales by Customer Detail.csv", 5, std("invoices", "Transaction date=day;Transaction type=type;Num=num;Product/Service=item;Quantity=qty;Sales price=price;Amount=amt;Balance=bal", sales, { by: "who", for: "for ", total: "TOTAL", df: "mmddyyyy", m: "c", title: ["Sales by Customer Detail", N, "January 1 - December 11, 2026", ""] }));
  s.csv("Expenses by Vendor.csv", 5, std("bills", "Date=day;Transaction type=type;No.=num;Vendor=who;Memo/Description=item;Qty=qty;Rate=price;Amount=amt", s.bills(44), { df: "mmddyyyy", total: "TOTAL" }));
  s.csv("checking.csv", 2, std("statement", "Date=day;Description=desc;Amount=amt;Running Balance=bal", s.bank(40), { df: "mmddyyyy" }));
  s.csv("AR aging summary.csv", 5, std("receivables", "=who;Current=cur;1 - 30=d30;31 - 60=d60;61 - 90=d90;91 and over=old;Total=tot", s.aging(), { m: "c", total: "TOTAL", title: ["A/R Aging Summary", N, "As of December 9, 2026", ""] }));
  const batch = (m, n) => k.rows(n, (i) => `${MONTHS[m - 1][0]}${p2(m)}${p2(i + 1)}`), nums = { 9: batch(9, 9), 10: batch(10, 11), 11: batch(11, 8) };
  s.x("BRINE LOG 2026.xlsx", 4, ...[9, 10, 11].map((m) => tab(MONTHS[m - 1], own(["batch", "brine", "ferment"], "Batch;Product@item;Start pH;Final pH;Salt %;Tank;Packed on;Initials", nums[m].map((b) => [b, s.it(), k.dec(4.4, 5.6, 2), m === 11 && k.hit(0.3) ? un() : k.dec(3.2, 3.9, 2), P(k.dec(3, 6)), id(k.int(1, 6)), D(k.inMonth(m)), k.pick(["JB", "Rosa", "TM"])]), { title: [`${MONTHS[m - 1]} brine log. Final pH must be under 4.0`] }))),
    tab("Summary", plain(["Batches this fall"], [], ["Month", "Batches"], ["Sep", 9], ["Oct", 11], ["Nov", 8], ["Total", 28])));
  s.x("Cucumber receiving.xlsx", 25, tab("Loads", own(["load", "receiving", "cucumber", "delivery"], "Date;Farm@supplier;Bushels;Grade;Temp F;Rejected bu", k.rows(15, () => [D(k.ago(60, 170)), "Lindgren Farms", k.int(40, 180), k.pick(["#1", "#2", "#3"]), k.int(42, 68), k.hit(0.7) ? na("-") : k.int(1, 12)]), { foot: [[], ["Reject anything over 65 on the truck, no exceptions"]] })));
  s.x("Label & nutrition.xlsx", 150, tab("Labels", own(["label", "nutrition", "upc"], "Product@item;UPC;Serving|Size;Serving|Sodium mg;Allergens;Label rev", s.items.map((g, i) => [g.item, `0${85012300410 + i * 17}`, U(k.pick([28, 30, 34]), "g"), k.int(190, 420), k.pick(["mustard", "sulfites", "no allergens"]), `R${k.int(1, 5)}`]))), tab("notes", plain("New nutrition panels go to the printer in January.", "Check font size with the inspector first.")));
  s.x("Packaging on hand.xlsx", 10, tab("Sheet1", std("stock_count", "What=item;Unit=unit;How many=on", s.stock("mats"), { title: ["Walked the floor Friday"] })));
  const farm = own(["store", "stand", "market"], "Market;Day;Booth;Contact;Phone;Avg jars sold", [["Riverside", "Saturday", id(14), "Pam", "555-0142", 96], ["Old Mill", "Sunday", id(3), "Greg H.", "555-0119", 71], ["Depot Street", "Thursday", na("-"), "Alma", "555-0177", 40], ["Union Square", "Saturday", id(22), "Theo", "555-0101", 118]]);
  s.csv("farmers markets.csv", 100, farm); s.csv("Copy of farmers markets.csv", 100, again(farm, "farmers markets.csv"));
  s.x("Co-pack recipes.xlsx", 70, tab("Recipes", own(["recipe", "ingredient", "formula"], "Product@item;Ingredient@item;Per 100 gal;Unit", s.items.slice(0, 4).flatMap((g) => ["White vinegar 100 grain", "Dill weed", "Pickling salt"].map((m, i) => [g.item, m, [k.int(40, 60), k.int(2, 9), k.int(28, 50)][i], ["gal", "lb", "lb"][i]])), { merge: [0] })));
  return s.done();
},
(k) => {
  const s = open(k, "Tack & Welt Upholstery", "upholstery", { q: [1, 6], bq: [2, 60],
    cust: "The Alder Room|Bridget Moran Interiors|Hotel Fenwick|Lowell Booth Seating Co.|St. Brendan Parish|Mrs. Kaplan|Harbor Grill LLC",
    sup: "Danforth Textiles|Foamcraft Supply|Pell Hides|Eastgate Notions",
    items: "~Reupholster wing chair~ea~640|~Booth back, per foot~ft~58|~Dining seat~ea~72|~Sofa, 3 cushion~ea~1850|~Pew cushion~ft~34|~Ottoman~ea~245",
    mats: "~Mohair velvet, moss~yd~68|~Crypton weave, slate~yd~41|~HR foam 4in~sht~54|~Full hide, saddle~sf~7.2|~Welt cord 5/32~roll~19|~Curved needle tack strip~roll~23" });
  const sales = s.sales(36, 300), bills = s.bills(24);
  s.x("Invoices 2026.xlsx", 6, tab("Invoices", std("invoices", "Inv=num;Date=day;Client=who;Work=item;Qty=qty;Rate=price;Total=amt", sales, { m: "$", total: "YEAR TO DATE" })), tab("by client", adds("Who we did the most for", sales, "who", "amt", ["Client", "Total"])));
  s.x("Fabric & foam bought.xlsx", 11, tab("Bills", std("bills", "Date=day;From=who;Their inv #=num;What=item;Yds/ea=qty;Cost=price;Total=amt", bills, { df: "mdyy", m: "$", every: 8 })));
  s.csv("bank-export.csv", 3, std("statement", "Date=day;Payee=desc;Debit=out;Credit=in;Balance=bal", s.bank(30), { df: "mdy" }));
  const jobs = k.rows(13, (i) => id(2611 + i));
  s.x("JOB BOARD.xlsx", 0, tab("Now", own(["job", "piece", "work"], "Job;Client@customer;Piece;Fabric@item;Yards needed;Stage;Pick up", jobs.map((j) => { const r = [j, s.c(), k.pick(["wing chair", "booth, 6 ft", "settee", "10 dining seats", "chaise"]), k.hit(0.8) ? s.mats[k.int(0, 1)].item : "COM", k.dec(2, 24), k.pick(["strip", "frame repair", "cutting", "sewing", "done"]), k.hit(0.7) ? D(k.ahead(1, 45)) : null]; return k.hit(0.25) ? red(r) : r; }), { ask: true, title: ["What's on the benches"] })), tab("Sheet2", EMPTY), tab("Sheet3", EMPTY));
  s.x("COM fabric received.xlsx", 7, tab("COM", own(["fabric", "com", "bolt"], "Bolt tag;Job@job;From client@customer;Pattern;Yards;Flaws?;Shelf", k.rows(9, (i) => [`T-${p2(i + 1)}`, k.pick(jobs), s.c(), k.pick(["Ikat blue", "plain linen", "herringbone", "botanical"]), U(k.dec(3, 22), "yds"), yes(k.hit(0.2)), k.pick(["top", "middle", "cage"])]))));
  s.x("yardage chart.xlsx", 400, tab("Yardage", grid(["yard", "yardage", "fabric"], "Piece", ["Plain", "Small repeat", "Large repeat"], ["Wing chair", "Club chair", "Loveseat", "Sofa 3 cushion", "Ottoman"], (i, j) => k.dec(1.5 + i, 3 + i, 1) + j, { title: ["Yards of 54 inch goods"] })));
  s.x("Remnants for sale.xlsx", 45, tab("Sheet1", own(["remnant", "fabric"], "Fabric@item;Yds left;Asking $/yd;Sold", k.rows(11, () => { const sold = k.hit(0.3), r = [s.mats[k.int(0, 3)].item, k.dec(0.5, 5), $(k.int(8, 40)), tick(sold)]; return sold ? struck(r) : r; }), { foot: [[], ["crossed out means it is gone"]] })));
  s.csv("frame makers.csv", 300, own(["frame", "maker", "contact"], "Name;Phone;Lead time weeks;Good for", [["Old Colony Frames", "555-0163", 6, "wing chairs"], ["R. Pruitt", "555-0128", 3, "repairs"], ["Tenon Brothers", "555-0190", 8, "sofas"]]));
  s.x("Owed to us.xlsx", 5, tab("Sheet1", std("receivables", "Client=who;Invoice #=num;Dated=day;Balance due=tot;Days past due=late", s.owed(9), { m: "$" })));
  s.csv("open orders suppliers.csv", 4, std("purchase_orders", "PO=po;Supplier=who;Ordered=day;Item=item;Qty=qty;Unit=unit;Price=price;Total=amt;ETA=due", s.pos(8), { df: "mdy" }));
  return s.done();
},
(k) => {
  const s = open(k, "Clearfork Water Treatment", "water treatment", { q: [1, 40], bq: [2, 90],
    cust: "City of Ransom|Pine Hollow Apartments|Delmar Dairy LLC|Stonegate Golf Club|Trask Laundry & Linen|Westover Hospital|Beacon Pools Inc.|Union Greenhouses",
    sup: "Gulf Basic Chemical|Tarrant Resin|Pumps & Probes Co.|Ideal Drum",
    items: "CF-101~Boiler inhibitor CF-101~gal~14.2|CF-220~Cooling tower biocide CF-220~gal~22.75|CF-305~Oxygen scavenger CF-305~gal~16.9|SF-10~Softener resin~cf~165|SL-50~Solar salt 50 lb~bag~8.95|FL-20~20in sediment filter~ea~11.4|SV-1~Monthly service visit~ea~145",
    mats: "~Sodium sulfite~lb~.88|~Bromine tabs~lb~3.1|~55 gal drum, closed head~ea~36|~Cation resin~cf~92|~Solar salt pallet~plt~310|~ORP probe~ea~128" });
  const sales = s.sales(90, 340);
  s.csv("SalesJournal.csv", 2, std("invoices", "Customer ID=cid;Customer Name=who;Invoice/CM #=num;Date=day;Item ID=sku;Line Description=item;Quantity=qty;Unit Price=price;Amount=amt", sales, { df: "mdyy" }));
  s.csv("PurchaseJournal.csv", 2, std("bills", "Vendor Name=who;Invoice #=num;Date=day;Line Description=item;Quantity=qty;Unit Price=price;Amount=amt", s.bills(40), { df: "mdyy" }));
  s.csv("AgedReceivables.csv", 2, std("receivables", "Customer=who;0 - 30=cur;31 - 60=d30;61 - 90=d60;91 - 120=d90;Over 120 days=old;Amount Due=tot", s.aging()));
  s.x("First Prairie checking.xlsx", 8, tab("Transactions", std("statement", "Date=day;Description=desc;Check No=chk;Amount=amt;Balance=bal", s.bank(38), { m: "$", title: ["First Prairie Bank", "Account ending 2208", ""] })));
  const sites = s.cust.flatMap((c) => (k.hit(0.4) ? [[c, "Boiler"], [c, "Tower"]] : [[c, k.pick(["Boiler", "Tower", "Softener"])]])).map(([c, w], i) => [`S-${p2(i + 1)}`, c, w]);
  s.x("Site list.xlsx", 50, tab("Sites", own(["site", "system"], "Site;Customer@customer;System;Volume gal;Contact;Cell;Visit every", sites.map(([a, c, w]) => [a, c, w, w === "Softener" ? na() : k.int(3, 90) * 100, k.pick(["Dale", "Ingrid", "Carl M.", "Yolanda"]), `555-01${k.int(10, 99)}`, U(k.pick([2, 4, 8]), "weeks")]), { title: ["Clearfork Water Treatment", "Sites under contract"], wide: true })));
  s.x("Field readings.xlsx", 1, ...[10, 11].map((m) => tab(`${MONTHS[m - 1]} 26`, own(["reading", "test", "visit"], "Date;Site@site;pH;Conductivity|Makeup;Conductivity|System;Hardness ppm;Added gal;Tech", k.rows(18, () => [D(k.inMonth(m)), k.pick(sites)[0], k.dec(6.9, 9.1), k.int(180, 460), k.int(900, 3100), k.hit(0.15) ? na("-") : k.int(0, 220), k.dec(0, 12), k.pick(["Ruben", "Kat"])])))));
  s.x("Drum tracking.xlsx", 9, tab("Drums out", own(["drum", "deposit"], "Drum;At site@site;Product@item;Dropped;Deposit;Back", k.rows(16, (i) => [`00${310 + i * 7}`, k.pick(sites)[0], s.items[k.int(0, 2)].sku, W(k.ago(10, 200)), $(35), k.hit(0.4) ? W(k.ago(1, 9)) : null]))));
  s.csv("chemical count.csv", 14, std("stock_count", "Item ID=sku;Item Description=item;Stocking U/M=unit;Qty on Hand=on;Unit Cost=cost;Item Value=value", s.stock()));
  s.x("Blend sheets.xlsx", 210, tab("CF-101", own(["blend", "formula", "ingredient", "recipe"], "Order of addition;Ingredient;Lbs per 100 gal;Mix minutes", [["City water", 610], ["Sodium sulfite", 84], ["Caustic 50%", 31], ["Polymer", 22]].map(([a, b], i) => [i + 1, a, b, 5 + i * 5]), { title: ["Boiler inhibitor CF-101"], foot: ["Goggles and apron. Caustic goes in LAST but one."] })));
  s.x("SDS index.xlsx", 330, tab("SDS", own(["sds", "safety"], "Product@item;SDS date;Hazard class;Binder page", s.items.slice(0, 5).map((g, i) => [g.sku, D(k.ago(300, 1200)), k.pick(["corrosive", "oxidizer", "not regulated"]), i + 4]))));
  s.csv("pump rebuilds.csv", 35, own(["pump"], "Pump serial;Site@site;Failed;Diaphragm changed;Cost", k.rows(8, () => [String(k.int(70211, 99999)), k.pick(sites)[0], D(k.ago(36, 300)), YN(k.hit(0.7)), T$(k.cash(40, 260))])));
  return s.done();
},
(k) => {
  const N = "Emberline Kilns", s = open(k, N, "kiln builder", { q: [1, 4], bq: [4, 120],
    cust: "Redbud Pottery Studio|Mason County Schools|Clayhouse Collective LLC|Joan Tillery|Ironweed Ceramics|Blue Heron Arts Center|Prairie State College",
    sup: "Thermacast Brick|Nickel Element Works|Sutter Sheet Metal|Dial & Relay Supply",
    items: "EK-18~Emberline 18 kiln~ea~1890|EK-23~Emberline 23 kiln~ea~2640|EK-28~Emberline 28 oval kiln~ea~4150|EL-SET~Element set~set~214|SH-20~Half shelf 20in~ea~38|VT-1~Downdraft vent~ea~465|TC-K~Type K thermocouple~ea~29",
    mats: "~IFB K-23 straight~ea~4.6|~Element wire 14ga~lb~31|~Stainless wrap 24ga~sht~62|~Kiln relay 30A~ea~17.5|~Castable, 55 lb~bag~48|~Lid hinge~ea~22" });
  s.x("sales.xlsx", 7, tab("2026", std("invoices", "When=day;Invoice=num;Who=who;Model=sku;Description=item;How many=qty;Each=price;Comes to=amt", s.sales(34), { m: "$" })), tab("2025", std("invoices", "When=day;Invoice=num;Who=who;Model=sku;Description=item;How many=qty;Each=price;Comes to=amt", s.sales(28).map((r) => ({ ...r, day: r.day.replace("2026", "2025") })), { m: "$" })));
  s.csv("bills to enter.csv", 3, std("bills", "Supplier=who;Invoice=num;Date=day;Item=item;Qty=qty;Price=price;Extended=amt", s.bills(22, 90), { df: "mdy", m: "t" }));
  const serials = k.rows(12, (i) => `EK${k.pick([18, 23, 28])}-${2380 + i}`);
  s.x("Serial numbers.xlsx", 9, tab("Built", own(["kiln", "serial"], "Serial;Voltage;Phase;Built;Sold to@customer;Shipped;Warranty ends", serials.map((x) => { const b = k.ago(40, 330), sold = k.hit(0.75); return [x, k.pick([208, 240, 480]), k.pick([1, 3]), D(b), sold ? s.c() : null, sold ? D(plus(b, 12)) : null, sold ? D(plus(b, 742)) : null]; }), { title: [N + " serial register"], down: 1 })));
  s.x("Test firings.xlsx", 9, tab("Firings", own(["firing", "test"], "Serial@kiln;Fired on;Cone;Hours to temp;Peak F;Amps|L1;Amps|L2;Pass", k.rows(15, () => [k.pick(serials), D(k.ago(10, 320)), k.pick(["04", "6", "10"]), k.dec(4, 11), k.int(1940, 2360), k.dec(28, 48), k.dec(28, 48), YN(k.hit(0.85))]))));
  s.x("Warranty calls.xlsx", 2, tab("Calls", own(["warranty", "call", "claim"], "Date;Serial@kiln;Problem;Sent out;Cost to us;Closed", k.rows(10, () => [W(k.ago(3, 200), "mdy"), k.pick(serials), k.pick(["relay stuck on", "cracked lid", "element out", "E-1 error"]), k.pick(["relay", "lid band", "element set", "nothing"]), k.hit(0.2) ? un() : $(k.cash(10, 240)), tick(k.hit(0.7))]), { margin: { 0: "third one this year, look at the relay supplier" } })));
  s.x("Element winding.xlsx", 160, tab("Winding", own(["element", "winding", "coil"], "Model;Wire ga;Ohms;Feet of wire;Coil OD;Stretch to", [["EK-18", 15, 14.2, 38, "7/16", 61], ["EK-23", 14, 11.6, 46, "1/2", 74], ["EK-28", 13, 8.9, 58, "1/2", 92]].map((r) => [...r.slice(0, 5), U(r[5], "in")])), own(["resistance", "wire", "gauge"], "Gauge;Ohms per ft", [[13, 0.169], [14, 0.212], [15, 0.268]], { gap: 3 })));
  s.x("brick & parts count.xlsx", 12, tab("Sheet1", std("stock_count", "Part=item;Counted=on;Reorder at=min;Cost=cost;Extended=value", s.stock("mats"), { m: "$", total: true })));
  s.csv("bank_activity.csv", 5, std("statement", CHECKING, s.bank(33), { df: "mmddyyyy" }));
  const dealers = own(["dealer"], "Dealer;State;Discount;Contact;Since", [["Heartland Clay", "KS", P(20), "Bev", 2011], ["Tidewater Ceramic", "VA", P(20), "Rob S.", 2016], ["High Desert Kiln", "NM", P(15), "Ana", 2021], ["Lakes Pottery Supply", "MI", P(22), "Hugh", 1998]]);
  s.x("Dealers (1).xlsx", 30, tab("Dealers", dealers)); s.x("Dealers.xlsx", 190, tab("Dealers", again(dealers, "Dealers (1).xlsx", 1)));
  s.x("Freight quotes.xlsx", 55, tab("Crated", grid(["freight", "shipping", "rate"], "Model", ["Zone 1", "Zone 2", "Zone 3", "Zone 4"], ["EK-18", "EK-23", "EK-28"], (i, j) => $(140 + i * 65 + j * 48 + k.int(0, 9)), { title: ["Crated kiln, liftgate included"] })));
  return s.done();
},
(k) => {
  const s = open(k, "Polar Bay Ice", "packaged ice", { q: [10, 160], bq: [1, 30],
    cust: "Stop-N-Gas #4|Stop-N-Gas #9|Marina Bait & Tackle|Rosa's Taqueria|Hargrove Catering LLC|County Fairgrounds|Fishtown Seafood Co.|The Rail Bar",
    sup: "Bagwell Poly|Compressor Doctors|Metro Water Dept|Ames Truck Leasing",
    items: "~7 lb bag~bag~1.15|~20 lb bag~bag~2.6|~10 lb block~blk~2.1|~300 lb block~blk~42|~Dry ice~lb~1.35",
    mats: "~7 lb printed bag, case~cs~61|~20 lb printed bag, case~cs~84|~Drawstring, case~cs~27|~Ammonia oil~gal~33|~Reefer unit service~ea~410" });
  const sales = s.sales(110, 200);
  s.csv("Sales_Export.csv", 1, std("invoices", "Ticket=num;Date=day;Account=who;Item=item;Bags=qty;Price=price;Total=amt", sales, { df: "iso" }));
  s.x("Bills paid.xlsx", 10, tab("2026", std("bills", "Date=day;Paid to=who;Inv=num;For=item;Qty=qty;Each=price;Amount=amt", s.bills(27), { m: "$", total: "Total" })));
  s.csv("Harbor CU.csv", 6, std("statement", "Date=day;Description=desc;Withdrawals=out;Deposits=in;Balance=bal", s.bank(36, 40), { df: "mdy" }));
  let n = 100; const boxes = k.rows(14, () => `M${n += k.int(1, 5)}`), drivers = ["Terrell", "Big Mike", "Joanna"];
  s.x("Merchandisers.xlsx", 14, tab("Freezers", own(["merchandiser", "freezer", "box"], "Box #;Where@customer;Doors;Bought;Paid;Serial;Works?", boxes.map((b, i) => [b, i < 8 ? s.cust[i] : s.c(), k.pick([1, 2]), k.int(2009, 2025), T$(k.int(9, 26) * 100), String(k.int(100200, 988000)), yes(k.hit(0.9))]), { title: ["Ice boxes we own out at stores"] })));
  s.x("Box repairs.xlsx", 3, tab("Log", own(["repair", "service"], "Date;Box #@merchandiser;What;Parts $;Labor;Who", k.rows(12, () => [D(k.ago(3, 260)), k.pick(boxes), k.pick(["compressor", "door gasket", "thermostat", "leaking drain"]), k.hit(0.2) ? na("-") : $(k.cash(8, 290)), U(k.dec(0.5, 6), "hrs"), k.pick(["Doc", "Joanna"])]))));
  s.x("ROUTES.xlsx", 21, tab("Routes", own(["route", "stop"], "Route;Stop;Account@customer;Drop;Key", ["Mon/Thu", "Tue/Fri", "Wed/Sat"].flatMap((r) => k.some(5, s.cust).map((c, i) => [r, i + 1, c, k.pick(["front", "dock", "back door"]), tick(k.hit(0.4))])), { merge: [0], title: ["Summer routes"] })), tab("Drivers", own(["driver"], "Driver;CDL #;CDL expires;Med card expires", drivers.map((d) => [d, `D${k.int(100000, 999999)}`, D(k.ahead(20, 900)), D(k.ahead(5, 600))]))));
  s.x("Truck loads.xlsx", 1, ...[6, 7, 8].map((m) => tab(["June", "July", "August"][m - 6], own(["load", "truck"], "Date;Driver@driver;7s out;20s out;Blocks out;7s back;20s back", k.rows(20, () => [D(k.inMonth(m)), k.pick(drivers), k.int(150, 700), k.int(40, 240), k.int(0, 60), k.int(0, 80), k.int(0, 30)])))));
  s.csv("compressor log.csv", 1, own(["compressor", "log", "reading"], "Date;Shift;Suction psi;Discharge psi;Oil temp F;Tons made;Initials", k.rows(22, () => [D(k.ago(1, 40)), k.pick(["AM", "PM"]), k.int(18, 30), k.int(150, 205), k.int(110, 160), k.dec(8, 31), k.pick(["DW", "TR"])])));
  s.x("Festival orders.xlsx", 130, tab("2027", own(["festival", "event", "order"], "Event;Customer@customer;Date;20 lb bags;Trailer?;Deposit", [["Shrimp Boil", "County Fairgrounds", D("2027-05-15"), 400, yes(true), $(300)], ["Tractor Pull", "County Fairgrounds", D("2027-06-12"), 650, yes(true), un()], ["Hargrove wedding", "Hargrove Catering", D("2027-04-24"), 60, yes(false), na()], ["Bass Classic", "Marina Bait & Tackle", D("2027-03-27"), 220, yes(true), $(150)]])));
  s.csv("open balances.csv", 1, std("receivables", "Account=who;Ticket=num;Date=day;Due=due;Open balance=tot", s.owed(16), { df: "iso" }));
  s.x("bag count.xlsx", 2, tab("Sheet1", std("stock_count", "Item=item;Cases=on;Min=min", s.stock("mats").slice(0, 3))));
  return s.done();
},
(k) => {
  const N = "Tri-County Propane", s = open(k, N, "propane", { q: [40, 480], bq: [500, 9000],
    cust: "Mel Hostetler|Grace Lutheran Church|Yoder Poultry LLC|Kim Bassett|Sunrise RV Park|Don Prewitt|Hilltop Grain Dryer Co.|Lena Voss|Camp Winona|R. Stutzman",
    sup: "Plains Terminal Supply|Tankworks Mfg|Regulator Exchange",
    items: "~Propane, residential~gal~2.49|~Propane, ag~gal~2.05|~Propane, commercial~gal~2.19|~Cylinder fill 20 lb~ea~.95|~Tank rent~yr~.75",
    mats: "~Propane, bulk load~gal~1.12|~Regulator, twin stage~ea~.98|~Copper line 3/8~ft~1.7" });
  const sales = s.sales(95, 340, "D");
  s.x("Deliveries billed.xlsx", 3, tab("Billed", std("invoices", "Ticket=num;Delivered=day;Account=who;Product=item;Gallons=qty;Price=price;Amount=amt", sales)), tab("Pivot", adds(null, sales, "item", "amt")), tab("Pivot2", adds(null, sales, "who", "qty", ["Row Labels", "Sum of Gallons"])));
  s.x("Loads bought.xlsx", 18, tab("Sheet1", std("bills", "BOL=num;Date=day;Terminal=who;Product=item;Gal=qty;Cost=price;Total=amt", s.bills(18), { title: ["Loads and parts bought, 2026"] })));
  s.csv("Account_History.csv", 4, std("statement", "Account Number=acct;Post Date=day;Check=chk;Description=desc;Debit=out;Credit=in;Balance=bal", s.bank(42).map((r) => ({ ...r, acct: "xxxx0917" })), { df: "mdy" }));
  s.x("Past due.xlsx", 6, tab("Aging", std("receivables", "Account=who;Current=cur;Over 30=d30;Over 60=d60;Over 90=d90;Over 120=old;Total owed=tot", s.aging(), { m: "$", total: "Totals" })));
  const tanks = s.cust.flatMap((c) => (k.hit(0.3) ? [c, c] : [c])).map((c, i) => ({ sn: `${k.pick(["TW", "MF"])}${40110 + i * 37}`, c }));
  s.x("TANK LIST.xlsx", 11, tab("Tanks", own(["tank"], "Serial;Account@customer;Size gal;Year;Owned or leased;Last leak check;Set where", tanks.map((t) => { const old = k.hit(0.2), r = [t.sn, t.c, k.pick([120, 250, 500, 1000]), k.int(1971, 2024), k.pick(["ours", "theirs"]), D(old ? k.ago(1900, 2600) : k.ago(30, 1500)), k.pick(["N side of house", "behind barn", "by shop"])]; return old ? red(r) : r; }), { title: [[N], [RED, "leak check over 5 years old"], []] })));
  s.x("Degree day fills.xlsx", 1, tab("K factors", own(["factor", "fill", "degree"], "Tank@tank;K factor;Last fill;Last %;Next fill guess", tanks.map((t) => [t.sn, k.dec(2, 9, 2), W(k.ago(8, 70), "mdy"), P(k.int(70, 82)), k.hit(0.85) ? W(k.ahead(2, 60), "mdy") : un("will call")]))),
    hidden(tab("degree days", own(["degree", "weather"], "Week of;HDD;Last year", k.rows(9, (i) => [D(plus("2026-10-05", i * 7)), k.int(60, 260), k.int(60, 260)])))));
  const prebuy = own(["contract", "prebuy", "pre-buy"], "Contract;Name@customer;Gallons;Price;Signed;Paid in full", k.some(6, s.cust).map((c, i) => [`PB26-${p2(i + 1)}`, c, k.int(4, 14) * 100, T$(k.dec(1.79, 2.09, 2)), D(k.ago(110, 170)), YN(k.hit(0.7))])); s.csv("prebuy contracts.csv", 95, prebuy); s.csv("Copy of prebuy contracts.csv", 95, again(prebuy, "prebuy contracts.csv"));
  s.x("Cylinder exchange cages.xlsx", 28, tab("Cages", own(["cage", "cylinder", "exchange"], "Store;Town;Full;Empty;Last swap", [["Hank's Hardware", "Berlin"], ["Quik Pik", "Mt. Hope"], ["Feed & Seed", "Charm"], ["Lake Store", "Walnut"]].map((r) => [...r, k.int(2, 18), k.int(0, 16), D(k.ago(28, 45))]), { foot: [["Total", "", "count again Monday"]] })));
  s.x("bobtail inspections.xlsx", 2, tab("Truck 3", own(["inspection", "truck", "bobtail"], "Date;Odometer;Hose;Meter seal;Tires;By", k.rows(9, (i) => [D(k.ago(3, 240)), 88000 + i * 1310, k.pick(["ok", "ok", "replaced"]), yes(true), k.pick(["ok", "low"]), k.pick(["Vern", "Al"])]))));
  return s.done();
},
(k) => {
  const N = "Hidebound Glove Works", s = open(k, N, "work gloves", { q: [6, 144], bq: [20, 600],
    cust: "Ranch & Rail Supply|Ironbridge Safety Inc.|Tillman Hardware|Upland Fence Crews|Northfork Utilities Co.|Garrison Welding Supply|Farm Barn Stores LLC",
    sup: "Pecos Tannery|Lacey Thread|Bolt & Selvage Lining|Carton King",
    items: "101-M~Driver, cowhide, M~pr~11.8|101-L~Driver, cowhide, L~pr~11.8|101-XL~Driver, cowhide, XL~pr~12.3|220-L~Lineman gauntlet, L~pr~34.5|305-L~Welder, elk, L~pr~27.9|410-L~Lined chore, L~pr~14.6|410-XL~Lined chore, XL~pr~15.1",
    mats: "~Cowhide side, grain~sf~3.9|~Elk side~sf~5.6|~Fleece lining~yd~4.75|~Kevlar thread~cone~29|~Carton 12 pr~ea~1.05" });
  const shop = s.sales(48, 260, "#H"), first = new Map(); for (const r of shop) { if (!first.has(r.num)) first.set(r.num, r); } for (const r of shop) r.once = first.get(r.num) === r ? sum(shop.filter((x) => x.num === r.num).map((x) => x.amt)) : "";
  const web = std("invoices", "Name=num;Created at=day;Billing Name=who;Total=once;Lineitem quantity=qty;Lineitem name=item;Lineitem price=price;Lineitem sku=sku", shop, { df: "iso" }); web.total = sum(shop.map((r) => r.amt));
  s.csv("orders_export_1.csv", 2, web);
  s.x("Leather & thread bills.xlsx", 9, tab("Bills", std("bills", "Date=day;Vendor=who;Bill no=num;Item=item;Qty=qty;Unit=unit;Cost=price;Total=amt", s.bills(30), { m: "$", total: true })));
  s.csv("business checking.csv", 2, std("statement", "Date=day;Transaction=desc;Amount=amt;Balance=bal", s.bank(28), { df: "mdy", m: "t" }));
  s.x("Cutting tickets.xlsx", 0, tab("Open", own(["ticket", "cutting", "cut"], "Ticket;Style@item;Pairs;Hides pulled;Cutter;Cut date;Sewn;Turned & packed", k.rows(15, (i) => [`00${871 + i}`, s.sku(), k.int(4, 40) * 6, k.int(2, 30), k.pick(["Marta", "Ignacio", "Bea"]), D(k.ago(1, 35)), tick(k.hit(0.6)), tick(k.hit(0.3))]))),
    tab("piece rates", own(["rate", "piece", "operation"], "Operation;Rate per pair;Minutes", [["Cut", 0.62, 2.1], ["Fourchettes", 0.48, 1.9], ["Close", 1.1, 4.4], ["Bind", 0.36, 1.2], ["Turn", 0.2, 0.7]].map(([a, b, c]) => [a, $(b), c]))));
  s.x("Hide grading.xlsx", 16, tab("Hides", own(["hide", "leather", "grade"], "Lot;Tannery@supplier;Sides;Avg sq ft;Grade A;Grade B;Scrap;Thickness oz", k.rows(10, (i) => [`L${60 + i}`, "Pecos Tannery", k.int(20, 80), k.dec(18, 26), P(k.int(40, 70)), P(k.int(20, 28)), P(k.int(1, 10)), k.pick(["2.5-3", "3-3.5"])]))));
  s.x("Wholesale price list 2027.xlsx", 33, tab("Prices", grid(["price"], "Style", ["12 pr", "72 pr", "144 pr", "576 pr"], ["Driver, cowhide", "Lineman gauntlet", "Welder, elk", "Lined chore"], (i, j) => $(cents([11.8, 34.5, 27.9, 14.6][i] * (1 - j * 0.06))), { title: [N, "Wholesale, per pair, effective January 1"], wide: true })), tab("Terms", plain("Net 30 with approved credit. $150 minimum.", "Freight prepaid over $1,500.")));
  s.x("finished pairs.xlsx", 4, tab("Count", std("stock_count", "SKU=sku;Style=item;Pairs=on;Shelf=bin", s.stock(), { title: ["Counted Saturday by Bea"] })));
  s.csv("sales reps.csv", 120, own(["rep"], "Rep;Territory;Commission;Phone;Started", [["Walt Greer", "TX OK", P(7), "555-0110", D("2017-04-20")], ["Nina Sorrel", "CO WY MT", P(7), "555-0122", D("2021-09-13")], ["Fay Dunning", "Midwest", P(5), "555-0135", D("2024-02-26")]]));
  s.csv("po log.csv", 2, std("purchase_orders", "PO #=po;Date=day;Vendor=who;Item=item;Ordered=qty;Received=got;Unit cost=price;Amount=amt;Promised=due", s.pos(9), { df: "mdy" }));
  s.x("Sewing machines.xlsx", 77, tab("Machines", own(["machine", "sewing"], "No.;Kind;Serial;Oiled;Needle;Down?", k.rows(9, (i) => [id(i + 1), k.pick(["flatbed", "cylinder arm", "post bed", "binder"]), String(k.int(11000, 98000)), D(k.ago(78, 120)), k.pick(["135x16", "DPx17"]), YN(k.hit(0.15))]))));
  return s.done();
},
(k) => {
  const s = open(k, "Saffron Gate Spice Co.", "spices", { q: [2, 50], bq: [25, 900],
    cust: "Hearth & Vine|Bodega Lucero|Ninth Ward Smokehouse LLC|Culinary Arts Institute|Pantry Goods Co.|Golden Tandoor|Mill Street Sausage Inc.|Fern Cafe",
    sup: "Malabar Direct|Andes Pepper Traders|Tinline Packaging|Bluegrass Salt",
    items: "SG01~Smoked paprika 1 lb~bag~11.25|SG02~Whole cumin 1 lb~bag~8.4|SG03~Garam masala 1 lb~bag~14.5|SG04~Black pepper, cracked 5 lb~bag~42|SG05~House BBQ rub 5 lb~bag~36.5|SG06~Turmeric 1 lb~bag~7.95|SG07~Pickling spice 1 lb~bag~9.9",
    mats: "R-10~Paprika, smoked, bulk~lb~3.85|R-11~Cumin seed, bulk~lb~2.95|R-12~Black pepper, whole~lb~4.4|R-13~Turmeric fingers~lb~2.1|R-14~Kosher salt~lb~.29|R-15~1 lb kraft pouch~ea~.24|R-16~Coriander seed~lb~1.95" });
  const sales = s.sales(84), sheet = std("invoices", "Invoice No=num;Invoice Date=day;Customer=who;SKU=sku;Product=item;Qty=qty;Unit Price=price;Line Total=amt;Terms=terms", sales, { df: "mdy" });
  s.csv("invoice lines.csv", 2, sheet); s.csv("invoice lines (old).csv", 40, again(sheet, "invoice lines.csv", 12));
  s.csv("vendor bills.csv", 2, std("bills", "Vendor=who;Bill No=num;Bill Date=day;RM Code=sku;Material=item;Qty=qty;Unit Cost=price;Line Total=amt", s.bills(36), { df: "mdy" }));
  s.x("Raw & finished count.xlsx", 14, tab("Raw", std("stock_count", "Code=sku;Material=item;Lbs=on;Cost=cost;Value=value", s.stock("mats"), { m: "$", total: "Raw total" })), tab("Finished", std("stock_count", "SKU=sku;Product=item;Bags=on;Cost=cost;Value=value", s.stock(), { m: "$", total: "Finished total" })));
  let l = 26000; const lots = k.rows(16, () => ({ no: String(l += k.int(3, 40)), m: s.mats[k.int(0, 4)] }));
  s.x("LOT LOG.xlsx", 1, tab("Raw lots", own(["lot"], "Lot;Material@item;Vendor@supplier;Received;Lbs;Origin;COA on file;Best by", lots.map(({ no, m }) => { const d = k.ago(10, 300); return [no, m.item, s.su(), D(d), k.int(2, 40) * 25, k.pick(["India", "Spain", "Peru", "Vietnam", "Turkey"]), yes(k.hit(0.85)), D(plus(d, 730))]; }))),
    tab("Blend batches", own(["batch", "blend"], "Batch;Product@item;Raw lot@lot;Lbs used;Mixed;By", k.rows(6, (i) => [`BB-${p2(i + 1)}`, k.pick([s.items[2], s.items[4], s.items[6]]).item, D(k.ago(5, 90))]).flatMap(([b, p, d]) => k.some(3, lots).map((x) => [b, p, x.no, k.int(5, 90), d, k.pick(["Amir", "Lucy"])])), { merge: [0, 1] })));
  s.x("Mill settings.xlsx", 260, tab("Mill", own(["mill", "grind", "setting"], "Spice;Screen;RPM;Feed;Notes", [["Paprika", 0.027, 3200, "slow", "keep cool, burns"], ["Cumin", 0.040, 2800, "medium", ""], ["Black pepper", 0.094, 1800, "fast", "cracked only"], ["Turmeric", 0.020, 3600, "slow", "wear a mask"]]), beside(own(["screen", "part"], "Screen size;Have;Last bought", [[0.020, 2, W("2026-02-17")], [0.027, 1, W("2025-08-05")], [0.040, 3, W("2024-11-22")], [0.094, 1, na("-")]]), 2)));
  s.csv("open pos.csv", 2, std("purchase_orders", "PO=po;Vendor=who;Order Date=day;Material=item;Qty=qty;Unit Cost=price;Total=amt;ETA=due", s.pos(11), { df: "mdy" }));
  s.x("Private label customers.xlsx", 64, tab("PL", own(["private", "label", "blend"], "Customer@customer;Their name for it;Our product@item;Min bags;Art approved;Price held until", k.some(6, s.cust).map((c) => [c, k.pick(["No. 9 Rub", "Lucero Mix", "Street Dust", "Chef's Pinch"]), s.it(), k.int(2, 20) * 12, YN(k.hit(0.8)), k.hit(0.7) ? D(k.ahead(20, 300)) : na()]))));
  s.csv("bank download.csv", 2, std("statement", "Date=day;Description=desc;Amount=amt", s.bank(40), { df: "mdy" }));
  s.csv("samples sent.csv", 5, own(["sample"], "Sent;Prospect;Product@item;Followed up;Outcome", k.rows(12, () => [D(k.ago(6, 90)), k.pick(["Tasty Thai", "Loma Grill", "Oak & Ember", "Dockside", "The Larder"]), s.it(), YN(k.hit(0.5)), k.pick(["no answer", "ordered", "too hot", "wants price"])])));
  s.x("Readme.xlsx", 14, tab("Sheet1", plain("Lucy: the lot log is the one the inspector wants.", "Never rename the tabs.")));
  s.x("AR.xlsx", 4, tab("AR", std("receivables", "Customer=who;Inv No=num;Inv Date=day;Due Date=due;Balance=tot", s.owed(14), { m: "$", total: "Total open" })));
  return s.done();
},
(k) => {
  const N = "Trueweight Scale Service", s = open(k, N, "scales", { q: [1, 5], bq: [1, 12],
    cust: "Ogden Feed Mill|Parcel Point Shipping LLC|Bautista Produce Co.|Northside Scrap & Metal|Quill Pharmacy|Ferris Meats Inc.|Kettle Creek Quarry|Lawson Truck Stop",
    sup: "Loadstar Cells|Fulcrum Instruments|Weighbridge Parts Depot",
    items: "~Calibration, bench scale~ea~85|~Calibration, floor scale~ea~140|~Calibration, truck scale~ea~690|~Load cell 5K~ea~265|~Indicator, stainless~ea~545|~Trip charge~ea~75|~Bench scale 100 lb~ea~380",
    mats: "~Load cell 5K shear beam~ea~142|~Load cell 50K~ea~318|~Indicator board~ea~96|~Junction box~ea~74|~Homerun cable~ft~1.4" });
  s.x("Register.xlsx", 5, tab("Sales", std("invoices", "Date=day;Num=num;Name=who;Item=item;Qty=qty;Sales Price=price;Amount=amt", s.sales(75), { by: "who", total: true, title: QBD(N, "Sales by Customer Detail", "All Transactions") })), tab("Purchases", std("bills", "Date=day;Num=num;Item=item;Qty=qty;Cost=price;Amount=amt", s.bills(20), { by: "who", total: true, title: QBD(N, "Purchases by Vendor Detail", "All Transactions") })));
  const scales = k.rows(22, (i) => ({ no: `TW${1200 + i * 3}`, c: i < 8 ? s.cust[i] : k.pick(s.cust), kind: k.pick(["bench", "floor", "truck", "counting"]) }));
  s.x("Scales under contract.xlsx", 13, tab("All", own(["scale"], "Scale ID;Customer@customer;Type;Make;Capacity lb;Division;Interval;Next due", scales.map((x) => { const late = k.hit(0.2), r = [x.no, x.c, x.kind, k.pick(["Fulcrum", "Avoir", "Old Mill"]), k.pick([100, 1000, 5000, 100000]), k.pick([0.01, 0.5, 1, 20]), U(k.pick([3, 6, 12]), "mo"), D(late ? k.ago(3, 60) : k.ahead(3, 330))]; return late ? red(r) : r; }), { foot: [[], [RED, "OVERDUE, call them"]] })));
  s.x("Calibration records.xlsx", 2, tab("2026", own(["calibration", "certificate", "cert"], "Cert;Scale ID@scale;Date;As found|Low;As found|High;As left|Low;As left|High;Pass;Tech", k.rows(26, (i) => [String(26001 + i), k.pick(scales).no, D(k.ago(3, 330)), k.dec(-0.4, 0.4, 2), k.dec(-0.9, 0.9, 2), k.dec(-0.05, 0.05, 2), k.dec(-0.1, 0.1, 2), yes(k.hit(0.9)), k.pick(["Gil", "Sam"])]))));
  s.csv("test weights.csv", 180, own(["weight"], "Weight set;Class;Nominal lb;Qty;NIST cert;Cert expires", [["A", "F", 50, 20], ["B", "F", 25, 8], ["C", "F", 1000, 22], ["D", "3", 5, 10]].map((r) => [...r, `0${k.int(41000, 88000)}`, D(k.ahead(30, 600))])));
  s.x("Loaner scales.xlsx", 4, tab("Loaners", own(["loaner", "loan"], "Loaner;What;Out to@customer;Since;Back", [["L1", "bench 100 lb"], ["L2", "bench 100 lb"], ["L3", "floor 5K"], ["L4", "crane scale"], ["L5", "counting"]].map((r) => (k.hit(0.6) ? [...r, s.c(), W(k.ago(5, 80)), k.hit(0.3) ? un("?") : null] : [...r, null, null, null])))));
  s.csv("bank 4408.csv", 6, std("statement", CHECKING, s.bank(31), { df: "mmddyyyy" }));
  s.x("Van stock.xlsx", 22, tab("Van 1 Gil", std("stock_count", "Part=item;On van=on;Cost=cost;Value=value", s.stock("mats"), { m: "$" })), tab("Van 2 Sam", std("stock_count", "Part=item;On van=on;Cost=cost;Value=value", s.stock("mats"), { m: "$" })));
  s.x("Quotes out.xlsx", 3, tab("Quotes", own(["quote"], "Quote;Date;For@customer;What;Amount;Heard back", k.rows(11, (i) => [`Q-${340 + i}`, D(k.ago(3, 100)), s.c(), k.pick(["new truck scale deck", "wash-down bench", "6 floor scales", "conveyor scale"]), k.hit(0.15) ? un() : $(k.int(8, 420) * 100), k.pick(["won", "lost", "waiting"])]))));
  s.csv("who owes.csv", 5, std("receivables", "Customer=who;Invoice=num;Date=day;Open amount=tot;Days late=late", s.owed(12), { df: "mdy" }));
  s.x("state licenses.xlsx", 240, tab("Licenses", own(["license", "registration"], "State;License no;Tech;Fee;Renews", [["OH", "00771", "Gil", $(75)], ["IN", "SR-2210", "Gil", $(50)], ["OH", "00772", "Sam", $(75)], ["KY", "TBA-19", "Sam", $(110)]].map((r) => [...r, D(k.ahead(10, 360))]))));
  return s.done();
},
(k) => {
  const s = open(k, "Louver & Lath Blinds", "window blinds", { q: [1, 20], bq: [10, 300],
    cust: "Crestline Homes LLC|Paula Reyes Design|Oak Terrace Apartments|Dr. Emmett Shaw|Bluebird Inn|Sterling Property Mgmt Inc.|Ngo Residence",
    sup: "Basswood Slat Co.|Ladder Cord Supply|Roller Fabrics Intl|Bracket House",
    items: "~2in wood blind~ea~118|~2in faux wood blind~ea~74|~Roller shade, blackout~ea~96|~Roller shade, solar~ea~104|~Cellular shade~ea~132|~Restring~ea~28|~Install, per window~ea~20",
    mats: "~Basswood slat 2in, white~ea~.72|~Faux slat 2in, white~ea~.38|~Ladder tape 1.5in~ft~.31|~Lift cord~ft~.06|~Blackout fabric~yd~8.6|~Cordless spring~ea~4.9" });
  s.csv("QBO sales detail.csv", 3, std("invoices", "Date=day;Transaction Type=type;Num=num;Customer=who;Product/Service=item;Qty=qty;Sales Price=price;Amount=amt", s.sales(66), { df: "mdy", m: "c", title: ["Louver & Lath Blinds", "Sales Detail", ""] }));
  s.x("Bills 2026.xlsx", 12, tab("Bills", std("bills", "Vendor=who;Date=day;Inv #=num;Description=item;Qty=qty;Each=price;Ext=amt", s.bills(34), { by: "who", total: "GRAND TOTAL" })));
  const orders = k.rows(6, (i) => `W-${4410 + i}`), frac = () => `${k.int(18, 71)} ${k.pick(["1/8", "1/4", "1/2", "3/8", "7/8"])}`;
  s.x("Measure sheets.xlsx", 1, tab("Windows", own(["window", "measure", "blind"], "Order;Room;Product@item;Width;Height;Mount;Control side", orders.flatMap((o) => k.rows(k.int(2, 5), () => [o, k.pick(["Kitchen", "Bed 1", "Bed 2", "Den", "Bath"]), s.items[k.int(0, 4)].item, frac(), frac(), k.pick(["IB", "OB"]), k.pick(["L", "R"])])), { merge: [0] })),
    tab("Orders", own(["order"], "Order;Customer@customer;Measured by;Measured;Install date;Balance due", orders.map((o) => [o, s.c(), k.pick(["Dana", "Cole"]), D(k.ago(4, 40)), k.hit(0.7) ? D(k.ahead(3, 40)) : un(), $(k.cash(0, 1900))]))));
  s.x("Price chart 2in faux.xlsx", 80, tab("Faux", grid(["price"], "W \\ H", [36, 48, 60, 72, 84], ["24", "30", "36", "48", "60", "72"], (i, j) => $(39 + i * 11 + j * 8), { title: ["2in faux wood, white or ivory. Add 15% for stain colors"] })), tab("Roller", grid(["price"], "W \\ H", [36, 48, 60, 72, 84], ["24", "36", "48", "60", "72"], (i, j) => $(52 + i * 14 + j * 10))));
  s.csv("activity.csv", 4, std("statement", "Date=day;Description=desc;Amount=amt;Balance=bal", s.bank(37), { df: "mmddyyyy" }));
  s.x("Remakes.xlsx", 6, tab("Remakes", own(["remake", "mistake"], "Date;Order@order;What happened;Whose fault;Cost", k.rows(9, () => [D(k.ago(6, 160)), k.pick(orders), k.pick(["1/2 too wide", "wrong color", "cord on wrong side", "bent headrail"]), k.pick(["us", "vendor", "customer"]), $(k.cash(22, 140))]), { foot: [["", "", "", "keep under $200 a month!"]] })));
  s.x("Slat & cord inventory.xlsx", 19, tab("Inventory", std("stock_count", "Material=item;U/M=unit;Qty=on;Bin=bin;Min=min", s.stock("mats"), { title: ["Inventory 11/25", ""] })));
  s.csv("installers.csv", 210, own(["installer"], "Installer;Phone;Per window;Insurance expires;Areas", [["Cole", "555-0148", 18, D("2027-02-28"), "north side"], ["J&R Hanging", "555-0151", 22, D("2026-12-31"), "all"], ["Teo", "555-0186", 20, D("2027-07-14"), "south, lake"]]));
  s.csv("aged balances.csv", 3, std("receivables", "Customer=who;Current=cur;1-30=d30;31-60=d60;61-90=d90;90+=old;Total=tot", s.aging(), { m: "c" }));
  const sw = own(["sample", "book", "swatch"], "Book;Line;Lent to@customer;Out;Returned", k.rows(8, (i) => [`Bk ${i + 1}`, k.pick(["Roller solar", "Cellular", "Stains"]), s.c(), W(k.ago(10, 150), "mdy"), yes(k.hit(0.5))]));
  s.x("Sample books.xlsx", 10, tab("Out", sw)); s.x("Sample books (1).xlsx", 10, tab("Out", again(sw, "Sample books.xlsx")));
  return s.done();
},
(k) => { // no sales file: it bills by the job, from a pad
  const s = open(k, "Rackham Truck Bodies", "truck bodies", { bq: [1, 40],
    cust: "Linden Electric Co-op|Moss Tree Service LLC|City of Farrow|Prather Plumbing|Bighorn Rentals Inc.|Stokes Concrete|Judd Farms",
    sup: "Delta Plate & Sheet|Hydra-Pak|Lumen Lights|Tarp Doctor|Weldgas Supply",
    items: "~Flatbed 12ft~ea~6400|~Service body~ea~9800|~Dump body 10ft~ea~13200",
    mats: "~A36 plate 3/16 4x8~sht~168|~C4x5.4 channel 20ft~ea~131|~Hoist kit 10 ton~ea~2250|~LED marker light~ea~6.8|~Tarp kit~ea~690|~MIG wire 44 lb~spl~74|~Headache rack~ea~410" });
  const jobs = k.rows(10, (i) => `26-${p2(31 + i)}`), bills = s.bills(41).map((r) => ({ ...r, job: k.pick([...jobs, "shop"]) }));
  s.x("Steel & parts bills.xlsx", 8, tab("Bills", std("bills", "Date=day;Vendor=who;Inv=num;Job=job;Item=item;Qty=qty;Price=price;Total=amt", bills, { m: "$" })), tab("by job", adds("Material by job", bills, "job", "amt", ["Job", "Material"])));
  s.csv("stmt_download.csv", 11, std("statement", "Date=day;Description=desc;Check #=chk;Amount=amt;Balance=bal", s.bank(35), { df: "mdy" }));
  s.x("Unpaid jobs.xlsx", 2, tab("Sheet1", std("receivables", "Who=who;Job inv=num;Finished=day;Still owes=tot", s.owed(8), { m: "$", total: "Total out there" })));
  s.x("JOBS 2026.xlsx", 0, tab("Jobs", own(["job"], "Job;Customer@customer;Truck;VIN last 8;Body;Quoted;Chassis here;Out the door", jobs.map((j) => [j, s.c(), k.pick(["2024 F-550", "2025 Ram 5500", "2023 Isuzu NPR", "2026 F-450"]), `${k.pick(["GEC", "REA", "MG1"])}${k.int(10000, 99999)}`, k.pick(["Flatbed 12ft", "Service body", "Dump body 10ft"]), $(k.int(58, 190) * 100), D(k.ago(10, 150)), k.hit(0.5) ? D(k.ahead(2, 45)) : un()]), { title: ["RACKHAM TRUCK BODIES", "Job list"], wide: true })),
    tab("Hours", own(["hour", "time", "labor"], "Week ending;Man;Job@job;Weld;Fit;Paint;Wire", k.rows(26, (i) => [D(plus("2026-11-06", 7 * (i % 5))), k.pick(["Cody", "Ernesto", "Pete"]), k.pick(jobs), k.dec(0, 20, 0), k.dec(0, 14, 0), k.dec(0, 8, 0), k.dec(0, 6, 0)]))));
  s.x("Weight & balance.xlsx", 33, tab("Calc", own(["weight", "axle", "balance"], "Job@job;GVWR;Front|Empty;Front|With body;Rear|Empty;Rear|With body;Payload left", jobs.slice(0, 7).map((j) => { const f = k.int(38, 46) * 100, r = k.int(29, 36) * 100, b = k.int(12, 30) * 100; return [j, 19500, f, f + 200, r, r + b, 19500 - f - r - b - 200]; }))));
  s.x("Paint colors.xlsx", 140, tab("Fleet colors", own(["color", "paint"], "Customer@customer;Color;Code;Clear coat", k.some(5, s.cust).map((c) => [c, k.pick(["Safety green", "Fleet white", "Highway yellow", "Federal orange"]), String(k.int(4100, 9900)), yes(k.hit(0.5))]))));
  s.csv("steel on hand.csv", 15, std("stock_count", "Material=item;Qty=on;Unit=unit;Cost=cost;Value=value", s.stock("mats"), { m: "t" }));
  s.x("Punch list.xlsx", 0, tab("Punch", own(["punch", "fix", "item"], "Job@job;Fix;Who;Done", k.rows(13, () => { const d = k.hit(0.4), r = [k.pick(jobs), k.pick(["touch up tailgate", "rear light out", "grease hinges", "mud flap missing", "PTO switch label"]), k.pick(["Cody", "Pete"]), tick(d)]; return d ? struck(r) : r; }), { foot: [["Crossed off = done"]] })));
  s.csv("ordered not here.csv", 1, std("purchase_orders", "PO=po;Vendor=who;Date=day;Part=item;Qty=qty;Each=price;Total=amt;Promised=due", s.pos(9), { df: "mdy" }));
  s.x("Hoist specs.xlsx", 500, tab("Hoists", own(["hoist"], "Hoist;Capacity tons;Body length ft;Angle;PTO hp;Supplier@supplier", [["HP-516", 7, "8-10", 48, 12], ["HP-620", 10, "10-12", 50, 18], ["HP-730", 15, "12-14", 47, 24]].map((r) => [...r, "Hydra-Pak"]))));
  return s.done();
},
(k) => {
  const N = "Larkspur Industrial Coatings", s = open(k, N, "paint maker", { q: [1, 30], bq: [10, 500],
    cust: "Dresden Tank Co.|Parkway Striping LLC|Ballard Boatyard|Hobbs Steel Erectors Inc.|State Line Fabrication|Weller School Paints|Orchard Machine",
    sup: "Pigment House|Solvex Distribution|Continental Resin|Pail & Can Mfg",
    items: "E-400G~Epoxy primer, gray 5 gal~pail~212|E-400R~Epoxy primer, red 5 gal~pail~218|U-650W~Urethane topcoat, white 1 gal~gal~88|U-650B~Urethane topcoat, blue 1 gal~gal~94|TR-10Y~Traffic paint, yellow 5 gal~pail~79|TH-5~Thinner T5 1 gal~gal~21|HD-65~Hardener 650 qt~qt~33",
    mats: "RM102~Titanium dioxide~lb~1.62|RM115~Red iron oxide~lb~1.05|RM201~Epoxy resin 75%~lb~2.38|RM240~Acrylic polyol~lb~2.9|RM310~Xylene~lb~.71|RM500~5 gal lined pail~ea~7.4|RM118~Phthalo blue~lb~11.2" });
  s.x("Sales history.xlsx", 4, tab("Export", std("invoices", "Invoice=num;Inv Date=day;Cust Name=who;Item No=sku;Desc=item;Ship Qty=qty;Price=price;Ext Price=amt", s.sales(88))), hidden(tab("lookups", own(["code", "class"], "Class;Meaning", [["E", "Epoxy"], ["U", "Urethane"], ["TR", "Traffic"], ["TH", "Thinner"], ["HD", "Hardener"]]))));
  s.x("Raw material invoices.xlsx", 10, tab("AP", std("bills", "Vendor=who;Vendor Inv=num;Date=day;RM=sku;Name=item;Lbs=qty;$/lb=price;Total=amt", s.bills(37), { total: "TOTAL", every: 10 })));
  let b = 7300; const batches = k.rows(14, () => ({ no: String(b += k.int(1, 4)), g: k.pick(s.items.slice(0, 5)) }));
  s.x("Batch tickets.xlsx", 1, tab("Batches", own(["batch"], "Batch;Item@item;Gallons;Made;Tank;Viscosity KU;Gloss 60;Delta E;Released", batches.map(({ no, g }) => [no, g.sku, k.int(2, 20) * 25, D(k.ago(2, 120)), k.pick(["T1", "T2", "T4"]), k.int(68, 104), k.int(18, 94), k.hit(0.15) ? un() : k.dec(0.1, 1.4, 2), YN(k.hit(0.85))]))));
  s.x("Formulas CONFIDENTIAL.xlsx", 170, ...["E-400G", "U-650B"].map((f, i) => tab(f, own(["formula", "ingredient", "recipe"], "RM@item;Name@item;% by weight;Lbs per 100 gal", (i ? [["RM240", 58], ["RM118", 6], ["RM310", 36]] : [["RM201", 46], ["RM102", 31], ["RM310", 23]]).map(([m, p]) => [m, s.mats.find((x) => x.sku === m).item, P(p), Math.round(p * (i ? 8.7 : 11.9))]), { title: [`Formula ${f}`, "Grind to 6 Hegman, then let down"], foot: [["", "Total", { percent: 100 }]] }))));
  s.x("Retain samples.xlsx", 26, tab("Retains", own(["retain", "sample"], "Batch@batch;Shelf;Pull date;Can looks OK", batches.map(({ no }) => [no, `${k.pick("AB")}${k.int(1, 9)}`, D(k.ahead(200, 700)), yes(true)]))));
  s.csv("color match requests.csv", 3, own(["color", "match"], "Asked;Customer@customer;Match to;Tries;Approved;Charge", k.rows(10, () => [D(k.ago(4, 140)), s.c(), k.pick(["RAL 7035", "old chip", "tractor part", "FS 595 #16187"]), k.int(1, 6), YN(k.hit(0.6)), k.hit(0.2) ? na() : T$(k.pick([75, 150]))])));
  s.x("Drawdown & weathering.xlsx", 58, tab("Panels", own(["panel", "weathering", "test"], "Panel;Batch@batch;QUV hours;Gloss|Start;Gloss|Now;Chalk", k.rows(9, (i) => [`P${i + 1}`, k.pick(batches).no, k.int(1, 8) * 250, k.int(80, 94), k.int(35, 79), k.pick(["no chalk", "slight", "heavy"])]))));
  s.x("Month end inventory.xlsx", 14, tab("RM", std("stock_count", "RM=sku;Name=item;Lbs=on;Cost=cost;Extended=value", s.stock("mats"), { m: "$", total: "Total RM" })), tab("FG", std("stock_count", "Item=sku;Name=item;Units=on;Cost=cost;Extended=value", s.stock(), { m: "$", total: "Total FG" })), tab("Recap", plain(["Recap for the accountant"], [], ["Raw plus finished, see the two tabs"])));
  s.csv("dl_checking_0614.csv", 2, std("statement", "Date=day;Description=desc;Debit=out;Credit=in", s.bank(33), { df: "mdy" }));
  s.x("AR.xlsx", 4, tab("AR", std("receivables", AGING.replace("=who", "Customer=who"), s.aging(), { total: true })));
  s.csv("po_open.csv", 1, std("purchase_orders", "PO No=po;Vendor=who;RM=sku;Name=item;Qty=qty;Cost=price;Ext=amt;Due=due;Rec'd=got", s.pos(12), { df: "mdy" }));
  return s.done();
},
(k) => { // Canadian: some of its files are day first, some month first
  const s = open(k, "Coteau Heritage Seeds", "seeds", { q: [5, 120], bq: [20, 700],
    cust: "Prairie Bloom Garden Centre|Rural Roots Co-op|Anishka Patel|Lakeview Nursery Inc.|Seedy Saturday Society|Beaudry Farms|Maple Row Greenhouse",
    sup: "Assiniboine Growers|Hutchins Seed Farm|Packet Print Ltd|Okanagan Garlic Growers",
    items: "T-04~Tomato, Manitoba~pkt~3.75|B-11~Bean, Jacob's Cattle~pkt~3.5|S-02~Squash, Sweet Mama~pkt~4|C-07~Carrot, Nantes~pkt~3.25|K-01~Kale, Red Russian~pkt~3.25|G-03~Garlic, Music, bulb~ea~2.9|M-09~Prairie wildflower mix~pkt~4.5",
    mats: "~Tomato, Manitoba, bulk~g~.42|~Bean, Jacob's Cattle, bulk~kg~9.5|~Carrot, Nantes, bulk~g~.08|~Seed packet, printed~ea~.11|~Kale, Red Russian, bulk~g~.05|~Shipping box, small~ea~.58" });
  s.csv("sage_sales_detail.csv", 3, std("invoices", "Customer=who;Invoice No.=num;Date=day;Item No.=sku;Description=item;Qty=qty;Unit Price=price;Amount=amt", s.sales(72, 340), { df: "iso" }));
  const paid = s.bills(23), growers = paid.filter((r) => r.who !== "Packet Print Ltd");
  s.x("Grower payments.xlsx", 18, tab("Bills", std("bills", "Date=day;Grower / supplier=who;Bill=num;Lot of=item;Qty=qty;Price=price;Total=amt", paid, { df: "dwords" })));
  s.csv("chequing.csv", 5, std("statement", "Date=day;Description=desc;Withdrawals ($)=out;Deposits ($)=in;Balance ($)=bal", s.bank(34), { df: "mmddyyyy" }));
  const lots = k.rows(13, (i) => ({ no: `CH26-0${10 + i}`, g: k.pick(s.items) })), low = () => `2026-${p2(k.int(1, 11))}-${p2(k.int(1, 11))}`;
  s.x("Seed lots.xlsx", 12, tab("Lots", own(["lot"], "Lot;Variety@item;Grower@supplier;Harvest year;Kg cleaned;Organic;Where", lots.map((l) => [l.no, l.g.item, k.pick(growers).who, k.pick([2024, 2025, 2026]), k.dec(0.4, 60), YN(k.hit(0.6)), k.pick(["cold room", "bin 4", "bin 7"])]))));
  s.x("Germination tests.xlsx", 9, tab("Germ", own(["germination", "germ", "test"], "Lot@lot;Tested;Count;Up at 7 days;Up at 14 days;Germ", k.rows(9, () => { const a = k.int(50, 80), c = k.int(a, 99); return [k.pick(lots).no, twoWays(low()), 100, a, c, P(c)]; }), { ask: true })));
  s.csv("trial plots 2026.csv", 60, own(["plot", "trial"], "Plot;Variety@item;Seeded;First pick;Yield kg;Rating;Keep growing?", k.rows(14, (i) => [`${"ABC"[i % 3]}${Math.floor(i / 3) + 1}`, s.items[k.int(0, 4)].item, D(`2026-05-${p2(k.int(13, 30))}`), k.hit(0.8) ? D(`2026-08-${p2(k.int(1, 28))}`) : na(), k.dec(1, 28), k.int(1, 5), yes(k.hit(0.6))])), "dmy");
  s.x("Packet run sheet.xlsx", 2, tab("To pack", own(["pack", "packet", "run"], "Variety@item;Lot@lot;Grams per packet;Packets wanted;Packed so far", lots.map((l) => [l.g.item, l.no, k.dec(0.2, 12), k.int(2, 30) * 50, k.int(0, 6) * 50]), { title: ["Get these done before the catalogue drops"], foot: [["Total packets", "", "", "see board"]] })));
  s.x("Seed racks at stores.xlsx", 75, tab("Racks", own(["rack", "display"], "Store@customer;Rack;Placed;Packets sent;Packets back;Commission", k.some(5, s.cust).map((c, i) => [c, `R${i + 1}`, D(k.ago(200, 300)), k.int(4, 16) * 50, k.int(0, 180), P(k.pick([30, 35, 40]))]))));
  s.csv("bulk seed count.csv", 13, std("stock_count", "Item=item;Unit=unit;On hand=on;Cost=cost;Value=value", s.stock("mats")));
  s.csv("receivables dec.csv", 14, std("receivables", "Customer=who;Invoice No.=num;Date=day;Balance=tot", s.owed(9), { df: "iso" }));
  s.x("catalogue notes.xlsx", 20, tab("Notes", plain("Cover: Anna's squash photo.", "Shipping note on page 2 has to change.", "Printer needs it by the 9th.")));
  return s.done();
},
(k) => {
  const N = "Keystone Bearing & Drive", s = open(k, N, "bearings distributor", { q: [1, 40], bq: [5, 150],
    cust: "Amity Paper Mill|Dobbs Conveyor LLC|Granger Pit & Quarry|Mohawk Dairy Co.|Eastfield Lumber Inc.|Tolliver Pumps|Whitlock Packaging|Zane Machine Repair",
    sup: "Rollway Imports|Allied Belt & Chain|Sealtite Products|Polar Lube",
    items: "6205-2RS~Ball bearing 6205 sealed~ea~7.8|6308-ZZ~Ball bearing 6308 shielded~ea~19.4|UCP206-18~Pillow block 1-1/8~ea~24.6|22212-E~Spherical roller 22212~ea~138|B68~V-belt B68~ea~13.9|40-1R~Roller chain #40, 10 ft~box~31|TC-35528~Oil seal 35x52x8~ea~4.7",
    mats: "6205-2RS~Ball bearing 6205 sealed~ea~4.1|6308-ZZ~Ball bearing 6308 shielded~ea~10.9|UCP206-18~Pillow block 1-1/8~ea~13.2|22212-E~Spherical roller 22212~ea~84|B68~V-belt B68~ea~7.1|40-1R~Roller chain #40, 10 ft~box~17.5" });
  s.x("Sales by item.xlsx", 6, tab("Sheet1", std("invoices", "Type=type;Date=day;Num=num;Name=who;Qty=qty;Sales Price=price;Amount=amt", s.sales(100), { by: "sku", total: true, title: QBD(N, "Sales by Item Detail", "January 1 - December 11, 2026") })), tab("Sheet2", EMPTY));
  s.csv("vendor purchases.csv", 6, std("bills", "Date=day;Num=num;Name=who;Item=sku;Description=item;Qty=qty;Cost Price=price;Amount=amt", s.bills(50), { df: "mdy" }));
  s.csv("bank_export.csv", 2, std("statement", "Transaction Date=day;Description=desc;Amount=amt;Balance=bal", s.bank(48), { df: "mdy" }));
  s.x("Cross reference.xlsx", 200, tab("Interchange", own(["cross", "interchange", "reference"], "Our number@item;Brand A;Brand B;Bore mm;OD mm;Width mm", [["6205-2RS", "6205DDU", "205PP", 25, 52, 15], ["6308-ZZ", "6308Z2", "308KDD", 40, 90, 23], ["22212-E", "22212EAE4", "22212VM", 60, 110, 28], ["TC-35528", "355208R", na(), 35, 52, 8]])));
  s.x("Plant surveys.xlsx", 17, tab("Amity Paper", own(["machine", "survey", "position"], "Machine;Position;Bearing@item;Shaft;Condition;Changed", k.rows(12, (i) => [`Dryer ${1 + (i >> 1)}`, i % 2 ? "drive" : "tending", s.items[k.int(0, 3)].sku, k.pick(["7/8", "1-1/8", "2-3/8"]), k.pick(["good", "noisy", "replace soon"]), k.hit(0.7) ? W(k.ago(60, 900), "mdy") : null]), { title: ["Amity Paper Mill, walk through with Russ"], merge: [0] })));
  s.x("Special pricing.xlsx", 44, tab("Contracts", own(["price", "pricing", "contract"], "Customer@customer;Item@item;Net price;Good through", k.some(5, s.cust).flatMap((c) => k.some(k.int(1, 3), s.items).map((g) => [c, g.sku, $(cents(g.price * 0.88)), D(k.ahead(20, 380))])))));
  s.x("Counter count.xlsx", 9, tab("Count", std("stock_count", "Item=sku;Description=item;Bin=bin;On hand=on;Avg cost=cost;Asset value=value", s.stock(), { total: "TOTAL" })));
  s.csv("backorders.csv", 0, own(["backorder"], "Customer@customer;Their PO;Item@item;Short;Expected;Told them", k.rows(9, () => [s.c(), `P${k.int(10000, 99999)}`, s.sku(), k.int(1, 24), k.hit(0.75) ? D(k.ahead(2, 40)) : un("call"), YN(k.hit(0.6))])));
  s.csv("open po report.csv", 6, std("purchase_orders", "Date=day;Num=po;Name=who;Item=sku;Qty=qty;Rcv'd=got;Amount=amt;Deliv Date=due", s.pos(14), { df: "mdy" }));
  s.x("AR 12-08.xlsx", 6, tab("Sheet1", std("receivables", AGING, s.aging(), { total: true, title: QBD(N, "A/R Aging Summary", "As of December 8, 2026") })));
  s.csv("failure reports.csv", 23, own(["failure", "report"], "Report;Customer@customer;Bearing@item;Cause;Hours run;Written up by", k.rows(7, (i) => [`FR-${p2(i + 1)}`, s.c(), s.items[k.int(0, 3)].sku, k.pick(["false brinelling", "no grease", "misaligned", "water"]), k.hit(0.3) ? un("?") : k.int(2, 90) * 100, k.pick(["Hal", "Connie"])])));
  return s.done();
},
(k) => {
  const s = open(k, "Bristle & Block Brush Mfg", "industrial brushes", { q: [2, 60], bq: [5, 300],
    cust: "Sweepmaster Rentals LLC|County Road Dept|Orchard Bagel|Teller Glass Inc.|Airfield Services Co.|Hammond Bottling|Lowry Car Wash",
    sup: "Tampico Fiber Imports|Nylon Filament Co.|Hardwood Turnings|Staple Wire Supply",
    items: "ST-24~Street broom 24in~ea~21.5|TB-36~Tube brush 36in~ea~14.25|RB-48~Roller brush 48in~ea~186|CW-12~Car wash curtain brush~ea~95|BK-05~Bakery bench brush~ea~8.9|ST-36~Strip brush, per foot~ft~6.4",
    mats: "~Tampico, white~lb~4.6|~Nylon 6.12 .018~lb~7.2|~Poly crimped .030~lb~2.95|~Maple block 24in~ea~5.1|~Galv staple wire~lb~1.7|~Steel strip channel~ft~.66" });
  const sales = s.sales(58), log = std("invoices", "Inv #=num;Date=day;Customer=who;Part=sku;Descr=item;Qty=qty;Unit $=price;Ext $=amt", sales, { m: "$" });
  s.x("Invoice log 2026.xlsx", 3, tab("Log", log)); s.x("Copy of Invoice log 2026.xlsx", 48, tab("Log", again(log, "Invoice log 2026.xlsx", 9)));
  s.x("Purchases.xlsx", 7, ...["Q3", "Q4"].map((q, i) => tab(q, std("bills", "Date=day;Bought from=who;Inv=num;Material=item;Qty=qty;Unit=unit;Cost=price;Total=amt", s.bills(16, 70).map((r) => ({ ...r, day: i ? r.day : plus(r.day, -85) })), { m: "$", total: `${q} total` }))));
  s.x("Brush specs.xlsx", 88, tab("Specs", own(["spec", "brush"], "Part@item;Fill@item;Trim in;Holes;Hole dia;Fill lbs each;Block", s.items.map((g) => [g.sku, k.pick(s.mats.slice(0, 3)).item, k.dec(1, 6, 2), k.hit(0.2) ? na("-") : k.int(40, 900), k.pick(["7/32", "1/4", "5/16"]), k.dec(0.1, 4, 2), k.pick(["maple", "poly", "steel strip"])]))));
  s.x("Machine schedule.xlsx", 0, tab("This week", own(["schedule", "machine", "run", "job"], "Machine;Day;Part@item;Run qty;Setup hrs;For@customer", ["Tufter 1", "Tufter 2", "Strip winder"].flatMap((m) => ["Mon", "Tue", "Wed", "Thu"].map((d) => [m, d, s.sku(), k.int(1, 20) * 10, k.dec(0.5, 3), s.c()])), { merge: [0], title: [["Week of 12/14", "", "", "", "Dwight has the keys"]] })));
  s.csv("rebuild cores.csv", 11, own(["core", "rebuild", "refill"], "Core tag;Owner@customer;Length;Shaft;In;Strip & refill price;Shipped", k.rows(9, (i) => [`RC${p2(i + 7)}`, s.c(), U(k.int(24, 96), "in"), k.pick(["1-1/4 hex", "two inch round", "keyed"]), D(k.ago(12, 90)), $(k.cash(70, 420)), k.hit(0.5) ? D(k.ago(1, 11)) : null])));
  s.x("fiber room.xlsx", 13, tab("Sheet1", std("stock_count", "Fiber / part=item;Lbs or each=on;Reorder=min;Cost=cost;$ on hand=value", s.stock("mats"), { m: "$", total: "Total $" })));
  s.csv("export_20261211.csv", 3, std("statement", CHECKING, s.bank(26), { df: "mmddyyyy" }));
  s.x("Collections.xlsx", 1, tab("Late", std("receivables", "Customer=who;Inv #=num;Inv date=day;Owes=tot;Days late=late", s.owed(11), { m: "$" })), tab("Calls", own(["call", "collection"], "Date;Called@customer;Talked to;Said", k.rows(8, () => [D(k.ago(1, 40)), s.c(), k.pick(["AP lady", "Rick", "voicemail"]), k.pick(["check is in the mail", "wants a copy", "next Friday"])]))));
  s.x("Shop safety.xlsx", 70, tab("Training", own(["training", "safety", "employee"], "Employee;Lockout;Forklift;Hearing test", ["Dwight", "Marisol", "Ken", "Abby", "Lonnie"].map((e) => [e, D(k.ago(80, 500)), k.hit(0.6) ? D(k.ago(80, 900)) : na(), D(k.ago(80, 380))]))));
  s.csv("incoming.csv", 1, std("purchase_orders", "Our PO=po;Supplier=who;Material=item;Qty=qty;Unit=unit;Cost=price;Extended=amt;Due in=due", s.pos(7), { df: "mdy" }));
  return s.done();
},
(k) => { // no sales file either: boats pay from the season's settlement
  const s = open(k, "Skerry Net & Twine", "fishing nets", { bq: [2, 90],
    cust: "F/V Laura Ann|F/V Morning Tide|F/V Osprey|Hallett Seafoods LLC|F/V Second Wind|Gull Rock Lobster Co-op|F/V Miss Edie",
    sup: "Oriental Twine Imports|Baylead & Float|Harbor Chain|Dockside Shackle",
    items: "~Trawl body repair~hr~62",
    mats: "~Poly twine 4mm, green~lb~5.1|~Dyneema 8mm~ft~1.9|~Knotless mesh 6in~yd~11.4|~8in deep sea float~ea~17|~Lead line 3/8~ft~.92|~Sweep chain 3/8~ft~3.3|~Bow shackle 1/2~ea~4.4" });
  const nets = k.rows(13, (i) => `N${140 + i * 2}`);
  s.x("NETS.xlsx", 0, tab("In the loft", own(["net"], "Net;Boat@customer;Kind;Mesh in;Came ashore;What's wrong;Hands;Wants it back", nets.map((n) => { const r = [n, s.c(), k.pick(["trawl", "scallop bag", "seine", "gillnet"]), k.pick([3.5, 5.5, 6, 6.5]), W(k.ago(2, 60), "mdyy"), k.pick(["belly torn out", "rotten lacing", "new codend", "hang-up, wing gone"]), k.int(1, 3), k.hit(0.7) ? W(k.ahead(2, 40), "mdyy") : un("next weather")]; return k.hit(0.3) ? red(r) : r; }), { ask: true, title: ["LOFT FLOOR"] })),
    tab("Hours", own(["hour", "time", "labor"], "Net@net;Who;Day;Hrs", k.rows(24, () => [k.pick(nets), k.pick(["Silas", "Maeve", "Duarte"]), D(k.ago(1, 40)), k.dec(1, 9)]))));
  s.x("Twine and gear bought.xlsx", 8, tab("Bought", std("bills", "Day=day;From=who;Slip=num;Gear=item;How much=qty;Price=price;Came to=amt", s.bills(31), { m: "$", total: "All told" })));
  s.csv("creditunion.csv", 4, std("statement", "Date=day;Memo=desc;Amount=amt;Balance=bal", s.bank(27), { df: "mdy" }));
  s.x("Boats owe.xlsx", 3, tab("Owed", std("receivables", "Boat=who;Bill no=num;Billed=day;Owes=tot", s.owed(9), { m: "$", total: "Total" })), tab("Sheet2", EMPTY));
  s.x("Boat gear book.xlsx", 120, tab("Boats", own(["boat", "gear"], "Boat@customer;Skipper;Harbor;Door size;Headrope ft;Footrope ft;Reel", s.cust.filter((c) => /F\/V/.test(c)).map((c) => [c, k.pick(["Eamon", "Lucia", "Capt. Bray", "Walt"]), k.pick(["Stonington", "Port Clyde", "Corea"]), k.pick(["60x42", "66x44"]), k.int(50, 80), k.int(70, 110), YN(k.hit(0.5))]), { title: [["Boat gear book"], ["Ask before you change a skipper's rig"]] })));
  s.x("loft stock.xlsx", 16, tab("Stock", std("stock_count", "Gear=item;Have=on;Unit=unit;Cost=cost;Worth=value", s.stock("mats"), { m: "$" })));
  s.csv("mesh certs.csv", 50, own(["mesh", "measurement", "gauge"], "Net@net;Gauged;Smallest in;Average in;Legal min;Legal?", nets.slice(0, 8).map((n) => { const a = k.dec(5.4, 6.4, 2); return [n, D(k.ago(50, 100)), cents(a - 0.2), a, 5.5, yes(a >= 5.7)]; })));
  s.csv("on order.csv", 2, std("purchase_orders", "PO=po;Ordered=day;From=who;Gear=item;Qty=qty;Cost=price;Total=amt;Coming=due", s.pos(6), { df: "mdy" }));
  s.x("Net loft rent.xlsx", 9, tab("Storage", own(["storage", "rent", "locker"], "Locker;Boat@customer;Per month;Paid through", k.rows(8, (i) => (i === 4 ? [id(i + 1), "empty", null, null] : [id(i + 1), s.cust[i % 7], T$(k.pick([40, 55])), D(k.pick(["2026-12-31", "2026-10-31", "2027-03-31"]))])))));
  return s.done();
},
(k) => {
  const N = "Hollow Oak Cooperage", s = open(k, N, "barrels", { q: [1, 40], bq: [5, 300],
    cust: "Copper Ridge Distilling LLC|Vista Larga Winery|Old Ferry Brewing Co.|Stillhouse 9|Bellweather Cellars|Tanner's Creek Bourbon Inc.|Fig & Barrel",
    sup: "Ozark Stave Mill|Hoop Steel Service|Cooper's Tool Supply|Highland Log",
    items: "~53 gal bourbon barrel, char 4~ea~268|~53 gal bourbon barrel, char 3~ea~262|~30 gal barrel~ea~214|~59 gal wine barrel, medium toast~ea~545|~10 gal barrel~ea~149|~Barrel head, engraved~ea~88|~Used barrel, grade A~ea~95",
    mats: "~White oak stave, 36in~ea~4.35|~Heading, quarter sawn~set~22|~Hoop steel 1-1/2~lb~.98|~Rivets, box~bx~14|~Flagging reed~bdl~19" });
  s.x("Barrel sales.xlsx", 5, ...[9, 10, 11].map((m) => tab(`${MONTHS[m - 1]} 2026`, std("invoices", "Date=day;Invoice=num;Sold to=who;Barrel=item;Qty=qty;Each=price;Total=amt", s.sales(16).map((r) => ({ ...r, day: `2026-${p2(m)}-${r.day.slice(8) > "28" ? "28" : r.day.slice(8)}` })).sort((a, b) => (a.day < b.day ? -1 : 1)), { m: "$", total: "Month total" }))));
  s.csv("AP detail.csv", 5, std("bills", "Vendor=who;Invoice=num;Date=day;Description=item;Quantity=qty;Rate=price;Amount=amt", s.bills(33), { df: "mdy", total: "Total" }));
  let y = 0; const yard = k.rows(11, () => `Stack ${++y}`);
  s.x("Stave yard.xlsx", 15, tab("Yard", own(["stack", "stave", "yard", "wood"], "Stack;From@supplier;Forest;Put up;Pieces;Moisture|At first;Moisture|Now;Ready", yard.map((r) => { const d = k.ago(100, 1100), a = k.int(38, 60), b = k.int(11, 30); return [r, k.pick([s.sup[0], s.sup[3]]), k.pick(["Missouri", "Kentucky", "Minnesota"]), D(d), k.int(8, 60) * 50, P(a), P(b), yes(b < 15)]; }))));
  s.x("Cooper tally.xlsx", 1, tab("Raised", own(["tally", "barrel", "raised"], "Date;Cooper;Size;Raised;Leaked at test;Culls", k.rows(25, () => [D(k.ago(1, 45)), k.pick(["Amos", "Dell", "Ruthie"]), k.pick(["53", "30", "59", "10"]), k.int(6, 31), k.int(0, 3), k.int(0, 2)]), { foot: [[], ["goal is 28 a day on 53s"]] })), tab("Rates", own(["rate", "pay"], "Size;Pay per barrel;Leaker deduct", [["53", $(6.5), $(3)], ["59", $(9.25), $(4.5)], ["30", $(5.75), $(3)], ["10", $(4), na()]])));
  s.x("Char & toast recipes.xlsx", 350, tab("Recipes", own(["char", "toast", "recipe"], "Name;Seconds of fire;Toast minutes;Surface F;For@customer", [["Char 3", 35, 20, 480], ["Char 4", 55, 20, 510], ["Medium toast", na("-"), 45, 390], ["Creek special", 40, 32, 465]].map((r, i) => [...r, i === 3 ? "Tanner's Creek Bourbon" : null]))));
  s.csv("used barrels in.csv", 7, own(["used", "barrel"], "Tag;Came from@customer;Last held;Emptied;Grade;Paid;Resold", k.rows(16, (i) => [`00${512 + i}`, s.c(), k.pick(["bourbon", "rye", "cabernet", "stout"]), D(k.ago(8, 100)), k.pick(["A", "B", "C"]), $(k.pick([35, 45, 60])), YN(k.hit(0.4))])));
  s.csv("oldfieldbank.csv", 3, std("statement", "Date=day;Description=desc;Check=chk;Debit=out;Credit=in;Balance=bal", s.bank(30), { df: "mdy" }));
  s.x("Finished barrel count.xlsx", 2, tab("Count", std("stock_count", "Barrel=item;Count=on;Cost to make=cost;Value=value", s.stock(), { m: "$", total: "Total", title: ["Finished barrels, counted Sunday"], down: 1 })));
  s.x("Allocations 2027.xlsx", 12, tab("2027", own(["allocation", "order", "reserve"], "Customer@customer;Q1;Q2;Q3;Q4;Contract signed", s.cust.map((c) => [c, k.int(0, 12) * 20, k.int(0, 12) * 20, k.hit(0.2) ? un() : k.int(0, 12) * 20, k.int(0, 12) * 20, yes(k.hit(0.6))]), { title: ["Barrels promised for next year"] })));
  s.csv("ar open.csv", 5, std("receivables", "Customer=who;Invoice=num;Date=day;Due=due;Open=tot", s.owed(10), { df: "mdy" }));
  return s.done();
},
(k) => {
  const N = "Jumping Bean Playgrounds", s = open(k, N, "playground equipment", { q: [1, 8], bq: [4, 160],
    cust: "Fairmont Parks & Rec|Little Acorns Daycare LLC|Westbrook Elementary PTA|Heron Pointe HOA|First Methodist Church|City of Tilden|Sunny Days Preschool Inc.",
    sup: "Rotocast Plastics|Galva Tube|Chain & Clevis Co.|Rubber Surfacing Supply|Timber Treaters",
    items: "JB-SW2~Swing set, 2 bay~ea~2380|JB-SL6~Slide, 6 ft~ea~1120|JB-CL1~Climber, arch~ea~1645|JB-BT~Belt seat w/ chain~ea~118|JB-BK~Bucket seat w/ chain~ea~164|JB-MU~Rubber mulch, ton~ton~410|JB-IN~Installation, day~day~1250",
    mats: "~Slide shell, 6 ft, green~ea~388|~Galv tube 2-3/8 x 10~ea~47|~Coated chain~ft~2.6|~Belt seat~ea~21|~Rubber mulch, bulk~ton~235|~S-hook, 5/16~ea~.42" });
  s.x("QuickBooks export.xlsx", 6, tab("Sales", std("invoices", "Date=day;Num=num;Customer=who;Item=sku;Description=item;Qty=qty;Rate=price;Amount=amt", s.sales(46), { total: "Total" })), tab("Bills", std("bills", "Date=day;Num=num;Vendor=who;Description=item;Qty=qty;Rate=price;Amount=amt", s.bills(35), { total: "Total" })), tab("Open invoices", std("receivables", "Customer=who;Num=num;Date=day;Due Date=due;Open Balance=tot", s.owed(9), { total: "Total" })));
  const sites = [["Acorn Lot", 1], ["Tilden Commons", 5], ["Heron Pointe", 3], ["Westbrook yard", 2], ["Mill Park", 0], ["Methodist lawn", 4], ["Sunny back lot", 6], ["Riverside Park", 0]];
  s.x("INSTALLS.xlsx", 1, tab("Installs", own(["install", "site", "playground"], "Site;Customer@customer;Crew;Dig date;Pour concrete;Fall zone sq ft;Surfacing;Signed off", sites.map(([a, c]) => { const d = k.ago(-30, 60); return [a, s.cust[c], k.pick(["Hector", "Lyle"]), D(d), k.hit(0.8) ? D(plus(d, 2)) : un("weather"), k.int(6, 32) * 100, k.pick(["mulch", "tile", "engineered wood"]), YN(d < TODAY && k.hit(0.7))]; }), { title: [N, "Install calendar"], wide: true })));
  s.x("Safety inspections.xlsx", 20, tab("Inspections", own(["inspection", "safety", "audit"], "Site@site;Inspected;Finding;Hazard level;Fixed", k.rows(15, () => [k.pick(sites)[0], W(k.ago(41, 380), "words"), k.pick(["S-hook open", "mulch under 9 in", "loose cap", "head gap", "rust at footing"]), k.pick([1, 2, 3]), k.hit(0.6) ? W(k.ago(20, 40), "words") : null]), { foot: [[], ["Level 1 = close it today. 2 = 30 days. 3 = note it."]] })));
  s.csv("grant deadlines.csv", 40, own(["grant"], "Grant;Who can apply;Max award;Deadline;Helping@customer", [["Healthy Kids Fund", "schools", T$(25000), D("2027-02-15"), "Westbrook Elementary PTA"], ["Parks Match", "cities", T$(80000), D("2027-03-31"), "City of Tilden"], ["Play For All", "nonprofits", T$(15000), D("2027-01-20"), "First Methodist Church"], ["Main Street", "cities", un(), D("2027-05-28"), "Fairmont Parks & Rec"]]));
  s.x("Quote builder.xlsx", 9, tab("Quotes", own(["quote", "bid"], "Quote;Customer@customer;Equipment;Install;Freight;Total;Status", k.rows(9, (i) => { const e = k.int(20, 240) * 100, n = k.int(10, 60) * 100, f = k.int(4, 18) * 100; return [`JQ${220 + i}`, s.c(), $(e), $(n), $(f), $(e + n + f), k.pick(["sent", "won", "board vote", "lost"])]; }))), tab("Powder colors", own(["color", "powder"], "Color;Code;In stock lbs", [["Frog green", "G-114", 55], ["Sky", "B-020", 120], ["Fire truck", "R-301", 0], ["Sunflower", "Y-077", 80]]), beside(own(["post", "cap"], "Post cap;Fits", [["Dome", "2-3/8"], ["Ball", "2-3/8"], ["Flat", "3-1/2"]]))));
  s.csv("operating checking.csv", 4, std("statement", "Date=day;Amount=amt;Check=chk;Description=desc", s.bank(29), { df: "mdy" }));
  s.x("Yard inventory.xlsx", 27, tab("Yard", std("stock_count", "What=item;Qty=on;Where=bin;Cost=cost;Value=value", s.stock("mats"), { total: "Total", every: 3 })));
  s.csv("equipment on order.csv", 2, std("purchase_orders", "PO #=po;Vendor=who;Item=item;Qty=qty;Unit price=price;Line total=amt;Order date=day;Ship date=due", s.pos(8), { df: "mdy", m: "t" }));
  s.x("Crew certifications.xlsx", 65, tab("Certs", own(["certification", "cert", "crew"], "Name;CPSI #;Expires;First aid", [["Hector", "41772-0327"], ["Lyle", "39004-1128"], ["Jo", null]].map(([a, b]) => [a, b, b ? D(k.ahead(60, 800)) : null, yes(k.hit(0.8))]))));
  return s.done();
},
];

export function exam2Shops(n = 20, seed = 1) {
  return Array.from({ length: n }, (_, i) => SHOPS[i % SHOPS.length](dice(`exam2:${seed}:${i}`)));
}

// ------------------------------------------------------------------ the check: the laid-out cells, read again by themselves
const bare = (c) => (c && typeof c === "object" && "v" in c ? c.v : c);
const shown = (c) => { const v = bare(c); return v == null ? "" : typeof v !== "object" ? String(v) : v.day ?? String(v.money ?? v.percent); };
function readCsv(text) {
  return text.replace(/\r\n$/, "").split("\r\n").map((l) => { const out = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; } return [...out, cur]; });
}
const figure = (c) => { const v = bare(c); if (typeof v === "number") return v; if (v && typeof v === "object") return v.money ?? v.percent ?? null; const m = /^(-?)\$?(-?[\d,]*\.?\d+)( [a-z]+|%)?$/i.exec(String(v ?? "")); return m ? Number(m[1] + m[2].replace(/,/g, "")) : null; };
const daysOf = (c) => {
  const v = bare(c); if (v?.day) return [v.day]; const t = String(v ?? ""); let m;
  if (/^\d{4}-\d\d-\d\d$/.test(t)) return [t];
  if ((m = /^(\d+)\/(\d+)\/(\d+)$/.exec(t))) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return [[m[1], m[2]], [m[2], m[1]]].filter(([a]) => a <= 12).map(([a, b]) => `${y}-${p2(+a)}-${p2(+b)}`); }
  if ((m = /^([A-Z][a-z]{2}) (\d+), (\d{4})$/.exec(t))) return [`${m[3]}-${p2(MONTHS.indexOf(m[1]) + 1)}-${p2(+m[2])}`];
  if ((m = /^(\d+) ([A-Z][a-z]{2}) (\d{4})$/.exec(t))) return [`${m[3]}-${p2(MONTHS.indexOf(m[2]) + 1)}-${p2(+m[1])}`];
  return [];
};
function agrees(c, t) {
  const w = shown(c);
  if (t === null) return /^(n\/a|-|none|)$/i.test(w);
  if (typeof t === "boolean") return t ? /^(y|yes|x)$/i.test(w) : /^(n|no)$/i.test(w);
  if (typeof t === "number") return figure(c) === t;
  if (t.unread) return w === t.unread && figure(c) === null && !daysOf(c).length;
  if (t.either) return daysOf(c).sort().join() === [...t.either].sort().join();
  return /^\d{4}-\d\d-\d\d$/.test(t) ? daysOf(c).includes(t) : w === t;
}
export function check(shops) {
  const wrong = [], n = { shops: shops.length, files: 0, xlsx: 0, csv: 0, tables: 0, lines: 0, cells: 0, asks: 0, links: 0, bytes: 0 }, kinds = {};
  const plainName = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/ (inc|llc|co) ?$/, "").trim();
  for (const s of shops) {
    const say = (t, m) => wrong.push(`${s.name} / ${t.file} / ${t.tab ?? "csv"}: ${m}`), sheets = new Map();
    if (s.files.length < 8 || s.files.length > 20) wrong.push(`${s.name}: ${s.files.length} files`);
    if (new Set(s.files.map((f) => f.name)).size !== s.files.length) wrong.push(`${s.name}: two files of one name`);
    for (const f of s.files) {
      n.files++; n[f.csv != null ? "csv" : "xlsx"]++; n.bytes += bytesOf(f).bytes.length;
      for (const x of f.csv != null ? [{ name: null, rows: readCsv(f.csv) }] : f.sheets) { sheets.set(`${f.name}|${x.name}`, x); if (!s.truth.some((t) => t.file === f.name && t.tab === x.name)) wrong.push(`${s.name} / ${f.name} / ${x.name}: no truth`); }
    }
    const words = new Map([...sheets].map(([key, x]) => [key, new Set(x.rows.flat().map((c) => plainName(shown(c))))]));
    for (const t of s.truth) {
      n.tables++; kinds[t.what] = (kinds[t.what] ?? 0) + 1; if (t.ask) n.asks++;
      const x = sheets.get(`${t.file}|${t.tab}`); if (!x) { say(t, "no such tab"); continue; }
      if (t.what === "nothing") continue;
      const has = (r, h) => (x.rows[r] ?? []).flatMap((c, i) => (shown(c) === h || (h.endsWith(` ${shown(c)}`) && shown(c) && (x.rows[r - 1] ?? []).slice(0, i + 1).some((u) => shown(u) && h === `${shown(u)} ${shown(c)}`)) ? [i] : []));
      const top = x.rows.findIndex((_, r) => t.headings.every((h) => has(r, h).length));
      if (top < 0) { say(t, `headings not found: ${t.headings}`); continue; }
      if (t.what === "copy") { const of = s.files.find((f) => f.name === t.of), me = s.files.find((f) => f.name === t.file); if (!of || of.at < me.at) say(t, "copy of nothing newer"); else { const there = new Set((of.csv != null ? readCsv(of.csv) : of.sheets[0].rows).map((r) => r.map(shown).join("|"))); if (!x.rows.every((r) => there.has(r.map(shown).join("|"))) || x.rows.length < 3) say(t, "a line that is not in the newer one"); } continue; }
      if (t.lines_n != null) {
        const body = x.rows.slice(top + 1).filter((r) => r.filter((c) => shown(c) !== "").length >= 3 && !/total|all told|altogether|year to date/i.test(shown(r[0])));
        if (body.length !== t.lines_n) say(t, `${body.length} lines, truth ${t.lines_n}`);
        const width = Math.max(...body.map((r) => r.length));
        const adds = (i) => sum(body.map((r) => figure(r[i]) ?? 0)); if (t.total != null && !Array.from({ length: width }, (_, i) => adds(i)).includes(t.total)) say(t, `no column adds up to ${t.total}`);
        continue;
      }
      if (!t.lines.length || !t.noun.length) say(t, "own, and empty");
      if (new Set(t.headings).size !== t.headings.length) say(t, "a heading twice");
      const at = (r, c) => { const m = (x.merges ?? []).map((g) => /^([A-Z])(\d+):([A-Z])(\d+)$/.exec(g)).find((g) => g[1] === g[3] && g[1].charCodeAt(0) - 65 === c && r + 1 >= +g[2] && r + 1 <= +g[4]); return x.rows[m ? +m[2] - 1 : r]?.[c]; };
      for (const l of t.lines) {
        n.lines++;
        if (l.at <= top + 1) say(t, `line ${l.at} is above the headings`);
        if (t.grid) { n.cells++; const cs = has(top, l.cells.top); if (shown(at(l.at - 1, 0)) !== l.cells.side || !cs.some((c) => agrees(at(l.at - 1, c), l.cells.box))) say(t, `line ${l.at}: ${JSON.stringify(l.cells)}`); continue; }
        if (Object.keys(l.cells).join("|") !== t.headings.join("|")) say(t, `line ${l.at}: other headings`);
        for (const [h, v] of Object.entries(l.cells)) { n.cells++; if (!has(top, h).some((c) => agrees(at(l.at - 1, c), v))) say(t, `line ${l.at} ${h}: ${JSON.stringify(v)} but ${has(top, h).map((c) => shown(at(l.at - 1, c)))}`); }
      }
      const last = Math.max(...t.lines.map((l) => l.at)); if (t.lines.some((l) => Object.values(l.cells).some((v) => /^(grand )?totals?\b/i.test(v ?? "")))) say(t, `a total among the lines, last ${last}`);
      const orders = t.headings.filter((h) => { const c = has(top, h)[0], col = t.lines.map((l) => shown(at(l.at - 1, c))).filter((v) => /^\d+\/\d+\/\d+$/.test(v)); return col.length && !t.grid && col.every((v) => v.split("/").slice(0, 2).every((p) => +p <= 12)) && t.lines.some((l) => typeof l.cells[h] === "string" && l.cells[h].slice(5, 7) !== p2(+shown(at(l.at - 1, c)).split("/")[0])); });
      if (orders.length) say(t, `day first with nothing to show it: ${orders}`);
      for (const [h, to] of Object.entries(t.links)) {
        n.links++; if (!t.headings.includes(h)) say(t, `links a heading that is not there: ${h}`);
        const goal = to === "customer" ? ["invoices", "receivables"] : to === "supplier" ? ["bills", "purchase_orders"] : to === "item" ? ["invoices", "bills", "stock_count", "purchase_orders"] : null;
        const others = s.truth.filter((o) => o !== t && (goal ? goal.includes(o.what) : o.what === "own" && o.noun.includes(to))); if (!others.length) { say(t, `${h} links to no ${to}`); continue; }
        const vals = t.lines.map((l) => l.cells[h]).filter((v) => typeof v === "string"), hit = vals.filter((v) => others.some((o) => words.get(`${o.file}|${o.tab}`).has(plainName(v))));
        if (!vals.length || hit.length < vals.length * 0.6) say(t, `${h}: ${hit.length} of ${vals.length} are a known ${to}`);
      }
    }
  }
  return { ...n, kinds, wrong };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { wrong, ...counts } = check([...exam2Shops(20, 1), ...exam2Shops(20, 2)]);
  console.log(JSON.stringify(counts, null, 1));
  if (JSON.stringify(exam2Shops(20, 1)) !== JSON.stringify(exam2Shops(20, 1))) wrong.push("the same seed gave two answers");
  console.log(wrong.length ? `${wrong.length} wrong\n${wrong.slice(0, 40).join("\n")}` : "every truth line agrees with its cell");
  process.exitCode = wrong.length ? 1 : 0;
}
