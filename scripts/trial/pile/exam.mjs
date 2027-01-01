/**
 * The exam: twenty invented shops, each with everything it keeps in spreadsheets, written by somebody who has not seen the reader (the format is book.mjs's).
 *
 *   examShops(n = 20, seed = 1)               -> [{ name, trade, files, truth }], the same for the same seed
 *   node scripts/trial/pile/exam.mjs          builds 40 shops from two seeds, sets every truth line beside the cell standing there, and counts
 *
 * The truth comes from the same rows that are laid out, so it is right by construction; check() reads the laid-out cells again by itself.
 * It keeps to what fresh.mjs states (two-row headings, units, nulls, { unread }, sections, copies, hidden tabs, ask). What was still open, as chosen here:
 *   names in digits   an asset, ticket or job number is words ("417") even where the box holds a number; a year on its own (1998) is a number.
 *   ticks             "x" is true and its empty box is null; Y and N are true and false. A fraction or a size (3/8, 12x16) is words.
 *   links             given on own tables only. A thing bought (a bill's line) is an "item" as much as a thing sold.
 *   headings          on every table but a "nothing"; a column with no heading is left out. A copy has headings and `of`, and no lines.
 *   copy              the older file, whichever has the plainer name: "bank.csv" is a copy of a later, longer "bank (1).csv". Two the same: the one named as a copy.
 *   crossed out       a crossed-out line is still a line. A colored list with its colors explained on the tab is not asked about.
 *   grid              one line for each box; side and top are words as they stand.
 *   two side by side  two entries in truth with the same file and tab.
 */
import { pathToFileURL } from "node:url";
import { bytesOf } from "./book.mjs";

// ------------------------------------------------------------------ chance, from a seed
function kit(words) {
  let h = 2166136261;
  for (const ch of words) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (a) => a[int(0, a.length - 1)], yes = (p) => r() < p;
  const p2 = (n) => String(n).padStart(2, "0");
  return {
    r, int, pick, yes,
    cash: (a, b) => Math.round((a + r() * (b - a)) * 20) / 20,
    dec: (a, b, k = 1) => Number((a + r() * (b - a)).toFixed(k)),
    day: (m1, m2, y = 2026) => `${y}-${p2(int(m1, m2))}-${p2(int(1, 28))}`,
    mix: (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    near: (n) => (yes(0.25) ? (yes(0.6) ? n.replace(/,? (Inc\.?|LLC|Co\.)$/, "") : n.toUpperCase()) : n),
  };
}

// ------------------------------------------------------------------ boxes: what stands there, and what it says
const say = (show, is) => ({ say: true, show, is });
const d = (day) => ({ day }), usd = (money) => ({ money }), pc = (percent) => ({ percent });
const parts = (s) => s.split("-").map(Number), two = (n) => String(n).padStart(2, "0");
const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const DATE = {
  cell: d,
  mdy: (s) => { const [y, m, n] = parts(s); return say(`${m}/${n}/${y % 100}`, s); },
  mdY: (s) => { const [y, m, n] = parts(s); return say(`${two(m)}/${two(n)}/${y}`, s); },
  dmy: (s) => { const [y, m, n] = parts(s); return say(`${two(n)}/${two(m)}/${y}`, s); },
  long: (s) => { const [y, m, n] = parts(s); return say(`${MON[m - 1]} ${n}, ${y}`, s); },
  mon: (s) => { const [y, m, n] = parts(s); return say(`${n}-${MON[m - 1]}-${y % 100}`, s); },
  iso: (s) => say(s, s),
};
const { mdy, dmy, long, mon } = DATE;
const either = (s) => { const [y, m, n] = parts(s); return say(`${two(n)}/${two(m)}/${y}`, { either: [s, `${y}-${two(n)}-${two(m)}`] }); };
const u = (n, unit) => say(`${n.toLocaleString("en-US")} ${unit}`, n), id = (n) => say(n, String(n));
const yn = (b) => say(b ? "Y" : "N", b), yesno = (b) => say(b ? "Yes" : "No", b), tick = (b) => say(b ? "x" : "", b ? true : null);
const red = (c) => ({ v: c, red: true }), struck = (c) => ({ v: c, struck: true });
const redIf = (b, row) => (b ? row.map(red) : row), struckIf = (b, row) => (b ? row.map(struck) : row);
const bare = (c) => (c && typeof c === "object" && "v" in c ? c.v : c);
const shown = (c) => { const v = bare(c), s = v?.say ? v.show : v; return c && typeof c === "object" && "v" in c ? { ...c, v: s } : s; };
const NOTHING = /^(|n\/?a|-+|—)$/i, UNREAD = /^(tbd|\?+|call)$/i;
function meant(c) {
  const v = bare(c);
  if (v == null) return null;
  if (v.say) return v.is;
  if (typeof v === "object") return v.day ?? v.money ?? v.percent;
  return typeof v === "number" ? v : NOTHING.test(v) ? null : UNREAD.test(v) ? { unread: v } : v;
}
const cents = (n) => Math.round(n * 100) / 100;

// ------------------------------------------------------------------ a list, and how it is laid out
const L = (noun, head, rows, o = {}) => ({ what: "own", noun: noun.split(" "), head: head.split("|"), rows, ...o });
const G = (noun, corner, tops, sides, box, o = {}) => ({ what: "own", grid: true, noun: noun.split(" "), head: [corner, ...tops], rows: sides.map((s, i) => [s, ...tops.map((t, j) => box(i, j))]), ...o });
const N = (...raw) => ({ what: "nothing", raw: raw.map((r) => (Array.isArray(r) ? r : [r])) });
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** rows as { field: value } under the headings a system or a person gave them: "Inv Date:date|Sold To:who" */
function flat(what, rows, heads, o = {}) {
  const cols = heads.split("|").map((h) => h.split(":")), cash = o.money ? usd : (n) => n, day = DATE[o.date ?? "cell"];
  const box = (r, f) => { const v = r[f]; return v == null || v === "" ? "" : /^(date|due)$/.test(f) ? day(v) : /^(price|amt|bal|out|in|b\d)$/.test(f) ? cash(v) : f === "num" ? id(v) : v; };
  const at = (f) => cols.findIndex((c) => c[1] === f), list = o.sect ? [...rows].sort((a, b) => (a[o.sect] < b[o.sect] ? -1 : a[o.sect] > b[o.sect] ? 1 : 0)) : rows;
  return { what, head: cols.map((c) => c[0]), rows: list.map((r) => cols.map((c) => box(r, c[1]))), amt: at("amt"), sum: [at("amt")].filter((i) => i >= 0), ...o, keys: o.sect ? list.map((r) => r[o.sect]) : null };
}
/** the sums somebody made of another list: { label: sum } laid out as a pivot */
function pivot(o, by, sum, labels = ["Row Labels", `Sum of ${o.head[sum]}`]) {
  const m = new Map();
  for (const r of o.rows) { const k = String(meant(r[by]) ?? "(blank)"); m.set(k, (m.get(k) ?? 0) + (Number(meant(r[sum])) || 0)); }
  const all = [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return N([], [], labels, ...all.map(([k, v]) => [k, cents(v)]), ["Grand Total", cents(all.reduce((t, x) => t + x[1], 0))]);
}
/**
 * One tab. above: lines over the headings; top: a first heading row ("^" goes on from the box to its left); left: empty columns; by: column to group on (or keys);
 * section: the group's name on a line alone; sub: a total under each group; total: the word on the last total; sum: columns added up; gap: a blank line after every so many;
 * again: headings printed again after every so many; merge: columns whose repeats are one box; notes: { row: words in the margin }; under: lines below; beside: another list.
 */
const EXTRA = new WeakMap();
function lay(name, o) {
  if (o.raw) return { name, rows: o.raw.map((r) => r.map(shown)), merges: [], hidden: o.hidden, truth: [{ what: "nothing", headings: [], lines: [], links: {}, ask: false }] };
  const out = [], merges = [], at = [], pad = o.left ?? 0, W = o.head.length, A = (i) => String.fromCharCode(65 + i);
  const put = (r) => out.push([...Array(pad).fill(""), ...r]);
  for (const a of o.above ?? []) out.push(a === "" ? [] : Array.isArray(a) ? a : [a]);
  let names = o.head.map(String);
  if (o.top) {
    const top = o.top.split("|"); let from = 0;
    const full = top.map((t, i) => { if (t !== "^") from = i; return top[from]; });
    put(top.map((t) => (t === "^" ? "" : t)));
    top.forEach((t, i) => { if (t && t !== "^" && top[i + 1] === "^") { let e = i + 1; while (top[e + 1] === "^") e++; merges.push(`${A(pad + i)}${out.length}:${A(pad + e)}${out.length}`); } });
    names = names.map((h, i) => `${full[i] ?? ""} ${h}`.trim());
  }
  put(o.head);
  const headAt = out.length, key = o.keys ? (i) => o.keys[i] : o.by != null ? (i) => String(meant(o.rows[i][o.by])) : null;
  const totals = (label, idx) => {
    const r = Array(W).fill(""), money = (c) => bare(o.rows[0]?.[c])?.money != null;
    for (const c of o.sum ?? []) { const t = cents(idx.reduce((s, i) => s + (Number(meant(o.rows[i][c])) || 0), 0)); r[c] = money(c) ? usd(t) : t; }
    r[r[0] === "" ? 0 : 1] = label; put(r);
  };
  let group = [];
  o.rows.forEach((row, i) => {
    if (key && o.section && (i === 0 || key(i) !== key(i - 1))) put([key(i)]);
    put(row); at.push(out.length); group.push(i);
    if (key && (i === o.rows.length - 1 || key(i) !== key(i + 1))) { if (o.sub) totals(`${o.sub} ${key(i)}`, group); if (o.gap === "group") out.push([]); group = []; }
    if (o.gap > 0 && (i + 1) % o.gap === 0) out.push([]);
    if (o.again && (i + 1) % o.again === 0 && i < o.rows.length - 1) put(o.head);
  });
  if (o.total) totals(o.total, o.rows.map((_, i) => i));
  for (const c of o.merge ?? []) for (let i = 0; i < at.length;) {
    let e = i; while (e + 1 < at.length && at[e + 1] === at[e] + 1 && meant(o.rows[e + 1][c]) === meant(o.rows[i][c])) e++;
    if (e > i) { merges.push(`${A(pad + c)}${at[i]}:${A(pad + c)}${at[e]}`); for (let k = i + 1; k <= e; k++) out[at[k] - 1][pad + c] = ""; }
    i = e + 1;
  }
  const to = (line, c, v) => { while (out.length < line) out.push([]); const r = out[line - 1]; while (r.length < c) r.push(""); r[c] = v; };
  for (const [i, words] of Object.entries(o.notes ?? {})) to(at[i], pad + W + 1, words);
  const headings = names.filter(Boolean), t = { what: o.what, headings, links: {}, ask: false }, truth = [t];
  if (o.what === "own") {
    Object.assign(t, { noun: o.noun, links: o.links ?? {}, ask: !!o.ask });
    if (o.grid) { t.grid = true; t.lines = o.rows.flatMap((r, i) => r.slice(1).map((b, j) => ({ at: at[i], cells: { side: String(meant(r[0])), top: String(o.head[j + 1]), box: meant(b) } }))); }
    else t.lines = o.rows.map((r, i) => ({ at: at[i], cells: Object.fromEntries(names.map((h, c) => [h, meant(r[c])]).filter(([h]) => h)) }));
  } else {
    t.lines_n = o.rows.length;
    if (o.amt >= 0) t.total = cents(o.rows.reduce((s, r) => s + (Number(meant(r[o.amt])) || 0), 0));
    EXTRA.set(t, { at, amount: o.amt >= 0 ? pad + o.amt : null });
  }
  if (o.hidden) t.hidden = true;
  if (o.beside) {
    const b = lay(name, { ...o.beside, above: [], left: 0 }), c0 = pad + W + 1, up = headAt - 1;
    b.rows.forEach((r, y) => r.forEach((v, x) => { if (v !== "") to(up + y + 1, c0 + x, v); }));
    for (const l of b.truth[0].lines) l.at += up;
    truth.push(b.truth[0]);
  }
  if (o.under) { out.push([]); for (const x of o.under) out.push(Array.isArray(x) ? x : [x]); }
  return { name, rows: out.map((r) => r.map(shown)), merges, hidden: o.hidden, truth };
}
function csvText(rows, { eol = "\n", date = "mdY" } = {}) {
  const W = Math.max(...rows.map((r) => r.length));
  const word = (c) => { const v = bare(c); if (v == null || v === "") return ""; if (v.day) return DATE[date](v.day).show; if (v.money != null) return `${v.money < 0 ? "-" : ""}$${Math.abs(v.money).toLocaleString("en-US", { minimumFractionDigits: 2 })}`; return v.percent != null ? `${v.percent}%` : String(v); };
  return rows.map((r) => many(W, (i) => { const s = word(r[i]); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join(eol) + eol;
}

// ------------------------------------------------------------------ one shop's people, things and books
function build([name, trade, who, sells, from, buys, people, make], seed, office) {
  const $ = kit(`${name}/${seed}`), files = [], truth = [], specs = {};
  const things = (s, pre) => s.split("|").map((x, i) => { const [n, p] = x.split(":"); return { n, p: Number(p), sku: `${pre}${1010 + i * 15}` }; });
  const of = (list) => (i) => (i == null ? $.pick(list) : list[i % list.length]);
  const cs = $.mix(who.split("|")), is = things(sells, name[0] + trade[0].toUpperCase() + "-"), ss = from.split("|"), ms = things(buys, "0");
  const add = (file, at, laid, csv) => {
    files.push(csv ? { name: file, at, csv: csvText(laid[0].rows, csv) } : { name: file, at, sheets: laid.map(({ truth: _, hidden, merges, ...s }) => ({ ...s, ...(merges.length ? { merges } : {}), ...(hidden ? { hidden } : {}) })) });
    for (const s of laid) for (const t of s.truth) { const e = { file, tab: csv ? null : s.name, ...t }; if (EXTRA.has(t)) EXTRA.set(e, EXTRA.get(t)); truth.push(e); }
  };
  const F = (file, at, tabs) => { if (tabs.what) tabs = { Sheet1: tabs }; specs[file] = { tabs }; add(file, at, Object.entries(tabs).map(([n, o]) => lay(n, o))); };
  const V = (file, at, o, csv = {}) => { specs[file] = { tabs: { csv: o }, csv }; add(file, at, [lay("csv", o)], csv); };
  const copy = (file, at, src, drop = 0) => {
    const { tabs, csv } = specs[src];
    add(file, at, Object.entries(tabs).map(([n, o]) => {
      const cut = drop && o.rows ? { ...o, rows: o.rows.slice(0, -drop), keys: o.keys?.slice(0, -drop), notes: {} } : o, s = lay(n, cut);
      return { ...s, truth: s.truth.map((t) => (t.what === "nothing" ? t : { what: "copy", of: src, headings: t.headings, links: {}, ask: false })) };
    }), csv);
  };
  const papers = (names, list, n, num, m1 = 1, m2 = 10) => {
    const rows = [], days = many(n, () => $.day(m1, m2)).sort(); let k = 0, left = 0, cur;
    days.forEach((date, i) => {
      if (!left) { left = $.int(1, 3); cur = { num: num++, date, who: k < names.length ? names[k] : $.pick(names), po: $.yes(0.5) ? `PO ${$.int(400, 990)}` : "" }; const [y, m, dd] = parts(date); cur.due = new Date(Date.UTC(y, m - 1, dd + 30)).toISOString().slice(0, 10); k++; }
      left--; const x = list[i % list.length], qty = $.int(1, 24), price = cents(x.p * (1 + $.int(-2, 4) / 100));
      rows.push({ ...cur, item: x.n, sku: x.sku, qty, price, amt: cents(qty * price), type: "Invoice", got: $.int(0, qty) });
    });
    return rows;
  };
  const w = {
    $, F, V, copy, C: of(cs), I: of(is), S: of(ss), M: of(ms), P: of(people.split("|")), name,
    sales: (n, num = 10231, a, b) => papers(cs, is, n, num, a, b), bills: (n, num = 88120) => papers(ss, ms, n, num).map((r) => ({ ...r, type: "Bill" })), pos: (n, num = 2204) => papers(ss, ms, n, num, 8, 10),
    stock: (list = is) => list.map((x) => { const qty = $.int(0, 140), price = cents(x.p * 0.6); return { item: x.n, sku: x.sku, qty, price, amt: cents(qty * price), loc: `${$.pick(["A", "B", "C"])}${$.int(1, 9)}`, by: $.pick(people.split("|")) }; }),
    owed: () => cs.map((c) => { const b = many(5, (i) => ($.yes(i ? 0.3 : 0.8) ? $.cash(60, 2400) : 0)); if (!b.some(Boolean)) b[0] = 310; return { who: c, ...Object.fromEntries(b.map((x, i) => [`b${i}`, x])), amt: cents(b.reduce((s, x) => s + x, 0)) }; }),
    bank: (n, m1 = 7, m2 = 10) => { let bal = 18400; return many(n, () => $.day(m1, m2)).sort().map((date, i) => { const inn = i % 3 === 0, v = $.cash(90, inn ? 5200 : 2100); bal = cents(bal + (inn ? v : -v)); return { date, what: inn ? `DEPOSIT ${$.pick(cs).toUpperCase()}` : $.pick([`ACH ${$.pick(ss).toUpperCase()}`, `CHECK ${1040 + i}`, "PAYROLL", "CARD FEE", "RENT", "ELECTRIC CO AUTOPAY"]), amt: inn ? v : -v, out: inn ? "" : v, in: inn ? v : "", bal }; }); },
  };
  make(w);
  for (const k of office) OFFICE[k](w);
  return { name, trade, files, truth };
}
const qbTop = (w, title, span) => [w.name, title, span, ""];
const QBO = "Customer:none|Transaction date:date|Transaction type:type|Num:num|Product/Service full name:item|Quantity:qty|Sales price:price|Amount:amt";
const QBD = ":none|Type:type|Date:date|Num:num|P. O. #:po|Item:item|Qty:qty|Sales Price:price|Amount:amt";
const AGING = "Customer:who|Current:b0|1 - 30:b1|31 - 60:b2|61 - 90:b3|91 and over:b4|Total:amt";
const cust = { Customer: "customer" };

// ------------------------------------------------------------------ what lies on any owner's desktop beside the trade's own lists; ALSO says whose
const plate = ({ $ }) => `${$.pick(["KD", "PV", "RT"])}${$.int(1000, 9999)}`;
const OFFICE = [
  (w) => { for (const [m, k] of [["jul", 7], ["aug", 8], ["sep", 9], ["oct", 10]]) w.V(`stmt ${m}.csv`, `2026-${two(k + 1)}-02`, flat("statement", w.bank(16, k, k), "Date:date|Description:what|Amount:amt|Balance:bal", { date: "mdY" })); },
  ({ $, F, P }) => F("Trucks & vans.xlsx", "2026-08-30", L("truck van vehicle", "Vehicle|Plate|Miles|Oil changed|Insured thru|Driver", many(4, (i) => [`${$.int(2009, 2024)} ${["cargo van", "pickup", "box truck", "flatbed"][i]}`, plate({ $ }), $.int(18, 210) * 1000 + 40, mdy($.day(3, 8)), d($.day(1, 6, 2027)), i === 2 ? "-" : P(i)]))),
  ({ $, F, S }) => F("vendor phone list.xlsx", "2025-12-12", L("vendor supplier contact phone", "Vendor|Rep|Cell|Our acct #|Min order", many(3, (i) => [S(i), $.pick(["Barb", "Ed Quill", "Sunita", "Marv"]), `555-01${$.int(10, 99)}`, `00${$.int(1000, 9999)}`, i === 1 ? "?" : usd($.int(1, 10) * 100)]), { links: { Vendor: "supplier" }, under: ["if Marv is out ask for the desk"] })),
  ({ $, F, P }) => F("Vacation 2026.xlsx", "2026-10-12", { "2026 time off": L("vacation time off employee", "Employee|Started|Days allowed|Used|Left", many(2, (i) => { const a = $.int(5, 20), k = $.int(0, a); return [P(i), $.int(2004, 2024), a, k, a - k]; }), { above: ["TIME OFF 2026", ""] }), Holidays: L("holiday closed day", "Closed for|Day", [["New Year", "2026-01-01"], ["Memorial Day", "2026-05-25"], ["Labor Day", "2026-09-07"], ["Thanksgiving", "2026-11-26"], ["Christmas", "2026-12-25"]].map(([a, b]) => [a, d(b)])) }),
  ({ $, F }) => F("insurance + permits.xlsx", "2026-06-15", L("insurance permit policy license", "What|With|Number|Costs a year|Renews", many(6, (i) => [["General liability", "Workers comp", "Building", "Fire permit", "Business license", "Umbrella"][i], i > 2 && i < 5 ? "City hall" : $.pick(["Fenwick Mutual", "Orchard Casualty"]), `0${$.int(100000, 999999)}`, i === 3 ? "TBD" : usd($.int(1, 90) * 100), long($.day(1, 12, 2027))]), { total: "Total", sum: [3] })),
  (w) => w.F("2025 sales.xlsx", "2026-01-08", flat("invoices", w.sales(40, 1200).map((r) => ({ ...r, date: r.date.replace("2026", "2025") })), "Date:date|Invoice:num|Customer:who|Item:item|Qty:qty|Price:price|Amount:amt", { total: "2025 total", money: true, gap: 20 })),
  ({ $, F, P }) => F("keys.xlsx", "2025-02-03", { Keys: L("key", "Key|Opens|Who has it|Given", many(7, (i) => [`K-${i + 1}`, $.pick(["front door", "back gate", "office", "truck box"]), i === 5 ? "?" : P(i), mdy($.day(1, 12, 2024))])), alarm: { ...N("Alarm company number is on the panel."), hidden: true } }),
  ({ $, F, C }) => F("complaints & callbacks.xlsx", "2026-10-29", L("complaint callback call", "Called|Customer|About|Call back by|Settled", many(9, (i) => [d($.day(8, 10)), $.near(C()), $.pick(["late", "short count", "billed twice", "wants a price", "damaged"]), i % 4 === 1 ? "TBD" : d($.day(11, 11)), tick($.yes(0.5))]), { links: cust })),
  ({ $, F, C }) => F("tax exempt certs.xlsx", "2026-05-20", L("exempt certificate cert tax", "Customer|On file|Cert #|State|Runs out", many(6, (i) => { const y = i % 3 !== 2; return [C(i), yesno(y), y ? `0${$.int(10, 99)}-${$.int(1000, 9999)}` : "", $.pick(["OH", "NE", "ME"]), y ? d($.day(1, 12, 2028)) : ""]; }), { links: cust })),
  ({ $, F, P }) => F("small tools.xlsx", "2026-04-30", L("tool", "Tool|Tag|Bought|Cost|Signed out to|Back", many(10, (i) => [$.pick(["impact driver", "heat gun", "label printer", "pallet jack", "shop vac", "laser level"]), id(20 + i), mdy($.day(1, 12, 2024)), usd($.cash(30, 700)), i % 3 ? "" : P(), i % 6 ? "" : tick(true)]), { total: "Total", sum: [3] })),
];
const ALSO = [[0], [2, 4], [6], [1, 3, 5], [7], [2], [0, 1, 3, 4, 5], [9, 8], [], [6, 7], [1], [4, 1, 9], [8, 2], [3], [5, 7, 0], [], [1, 4], [0, 9, 1, 8, 6, 3], [], [2, 9]];

// ------------------------------------------------------------------ the twenty shops: name, trade, customers, what it sells, suppliers, what it buys, people, files
const SHOPS = [
  ["Harrow Point Rigging Loft", "rope and rigging loft", "Tidewrack Marine Inc.|Oxbow Tree Care LLC|Corliss Crane & Hoist|Fennimore Theater Guild|Bright Harbor Schooners|Lund Tower Service, Inc.|Pell Island Ferry|Stagg Bridge Works",
    '3/8 wire rope sling:48|1/2 wire rope sling:66|2 in web sling:31|Double braid dock line:54|Arborist climbing line:138|Eye splice, labor:35|Shackle 5/8:14.5|Lifeline kit:212', "Merrow Cordage Co.|Ironbark Wire Rope|Gantlet Hardware LLC", "3/8 6x19 wire rope reel:610|1/2 6x19 wire rope reel:890|Polyester braid spool:275|Thimbles, box:44|Swage sleeves, box:58", "Dell|Marguerite|Tomas",
    (w) => {
      const { $, F, V, C, I, M, S, P } = w;
      F("Sales by Customer Detail 2026.xlsx", "2026-11-03", flat("invoices", w.sales(64), QBO, { sect: "who", section: true, sub: "Total for", total: "TOTAL", above: qbTop(w, "Sales by Customer Detail", "January - October, 2026") }));
      V("bills-export.csv", "2026-11-03", flat("bills", w.bills(30), "Vendor:who|Bill No.:num|Bill Date:date|Due Date:due|Item:item|Qty:qty|Cost:price|Amount:amt", { date: "mdY" }));
      F("Splice log.xlsx", "2026-10-30", L("splice job", "Date|Who|Rope|Kind|Minutes|Load (lb)|Held?", many(18, () => [d($.day(3, 10)), P(), $.near(M().n), $.pick(["eye", "long", "short", "back"]), $.int(12, 75), $.int(20, 90) * 100, yn($.yes(0.9))]), { top: "||||Bench time|Pull test|^", links: { Rope: "item" } }));
      F("Sling inspections.xlsx", "2026-11-01", Object.fromEntries(["Aug", "Sep", "Oct"].map((m, k) => [m, L("sling inspection", "Tag|Customer|Sling|Inspected|Result|Next due", many(9, (i) => [id(5100 + k * 9 + i), C(i + k), I(i % 3).n, d($.day(8 + k, 8 + k)), $.pick(["pass", "pass", "retire"]), d($.day(8 + k, 8 + k, 2027))]), { above: [`${m} 2026 sling inspections`, ""], links: { ...cust, Sling: "item" } })])));
      F("Reels on the wall.xlsx", "2026-10-21", L("reel spool", "Reel|Rope|Supplier|Feet left|Rack", many(9, (i) => redIf(i % 4 === 1, [`R-${i + 11}`, M(i % 3).n, S(i), u($.int(40, 900), "ft"), `W${$.int(1, 6)}`])), { above: [[red("orange = under 100 ft or cut end needs whipping")], ""], links: { Rope: "item", Supplier: "supplier" } }));
      F("WLL chart.xlsx", "2025-04-12", G("load strength capacity wll limit", "Dia", ["Vertical", "Choker", "Basket"], ["1/4", "5/16", "3/8", "1/2", "5/8"], (i, j) => Math.round((1200 + i * 1150) * [1, 0.75, 2][j]), { above: ["Working load limits, 6x19 IWRC, lb", ""] }));
      F("Loaner gear out.xlsx", "2026-10-28", L("loaner loan gear tool", "Gear|Out to|Left|Due back|Back", many(8, (i) => [$.pick(["come-along 2T", "chain fall", "dynamometer", "swage press"]), $.near(C()), mdy($.day(7, 9)), i === 3 ? "?" : mdy($.day(10, 11)), tick(i % 3 === 0)]), { links: { "Out to": "customer" }, under: ["ask Pell about the chain fall, second time"] }));
      F("Count Sept.xlsx", "2026-09-30", flat("stock_count", w.stock(), "Item:item|Bin:loc|Counted:qty|Unit cost:price|Value:amt", { total: "Total", money: true, above: ["Shelf count 9/30"] }));
      w.copy("Copy of Splice log.xlsx", "2026-08-14", "Splice log.xlsx", 5);
      F("crew cards.xlsx", "2026-06-02", { Cards: L("card certification cert crew", "Name|Card|Number|Expires", many(6, (i) => [P(i), i < 3 ? "Rigger L1" : "Forklift", `00${$.int(410, 990)}${i}`, d($.day(1, 12, 2027))])), Sheet2: N() });
    }],
  ["Blue Kettle Linen Service", "commercial laundry", "Hotel Marlipin|Ferndown Care Home|The Copper Ladle|Quarry Lane Dental, Inc.|Sato Grill LLC|Birchmere Spa|Alder Street Clinic|Ravine Golf Club|Tolliver's Steakhouse",
    "Bath towel:0.62|King sheet:1.15|Pillowcase:0.38|Table linen 72x72:1.4|Napkin:0.12|Chef coat:1.85|Scrub set:1.6|Bar mop:0.18", "Delmont Chemical LLC|Westerfield Textile|Kiln Road Gas", "Alkali builder 55 gal:412|Sour softener 15 gal:138|Oxygen bleach 50 lb:96|Bath towel dozen:41|Cart liners, case:63", "Rosa|Kip|Anselm|Joy",
    (w) => {
      const { $, F, V, C, I, M, P } = w, mach = many(7, (i) => [`${["Washer", "Dryer", "Ironer"][i % 3]} ${i + 1}`, $.pick(["Northgate", "Halvorsen", "Belmar"]), u([450, 275, 120][i % 3], "lb"), $.int(1998, 2021), usd($.cash(0, 3000)), i === 4 ? "TBD" : d($.day(1, 6, 2027))]);
      V("invoice_lines.csv", "2026-11-02", flat("invoices", w.sales(80, 55012), "InvoiceNo:num|InvoiceDate:date|Account:who|Linen:item|Pieces:qty|Rate:price|LineTotal:amt", { date: "iso" }), { eol: "\r\n" });
      F("Vendor bills.xlsx", "2026-10-31", flat("bills", w.bills(24), "Date:date|Vendor:who|Ref No.:num|Product:item|Qty:qty|Unit cost:price|Total:amt", { money: true, total: "Total", gap: 8 }));
      F("Routes.xlsx", "2026-10-12", { "Mon-Thu": L("route stop", "Truck|Stop|Customer|Dock time|Carts|Gate code", many(9, (i) => [`Truck ${1 + Math.floor(i / 3)}`, i % 3 + 1, C(i), `${6 + i % 3}:${$.pick(["00", "15", "30"])} am`, $.int(1, 9), $.yes(0.4) ? `0${$.int(100, 999)}#` : ""]), { merge: [0], links: cust }), "old routes": N("moved to Mon-Thu tab, do not use") });
      F("Par levels.xlsx", "2026-09-18", L("par level linen", "Customer|Linen|Par|On site|Short", many(16, (i) => { const p = $.int(4, 30) * 10, o = p - $.int(0, 3) * 10; return [C(Math.floor(i / 2)), I(i).n, p, o, p - o]; }), { by: 0, gap: "group", links: { ...cust, Linen: "item" } }));
      F("machines.xlsx", "2026-08-08", { Machines: L("machine washer equipment", "Machine|Make|Capacity|Year|Spent on repairs|Next service", mach, { total: "Total", sum: [4] }), Repairs: L("repair fix", "Date|Machine|What broke|Fixed by|Hours down", many(11, () => [d($.day(1, 8)), $.pick(mach)[0], $.pick(["door boot", "drive belt", "drain valve", "igniter", "bearing"]), $.pick(["Kip", "outside tech"]), $.dec(0.5, 16)]), { links: { Machine: "machine" } }) });
      F("Wash formulas.xlsx", "2025-11-20", L("formula recipe wash", "Formula|Step|Minutes|Temp|Chemical|Oz per cwt", many(12, (i) => [["Whites", "Food & bev", "Healthcare"][Math.floor(i / 4)], ["flush", "wash", "bleach", "sour"][i % 4], $.int(2, 14), u($.int(90, 165), "F"), i % 4 ? M(i % 4 - 1).n : "-", i % 4 ? $.dec(1, 9) : "-"]), { merge: [0], links: { Chemical: "item" } }));
      F("Pounds 2026.xlsx", "2026-10-31", (() => { const t = Object.fromEntries(["July", "August", "September", "October"].map((m, k) => [m, L("pound production day shift", "Day|Shift lead|Lb clean|Lb rewash|Notes", many(10, (i) => [d(`2026-${two(7 + k)}-${two(i * 2 + 1)}`), P(), $.int(38, 72) * 100, $.int(1, 9) * 20, $.yes(0.2) ? "boiler down 1 hr" : ""]), { total: "Month", sum: [2, 3], above: [`${m} pounds`] })])); return { ...t, Summary: N(["Month", "Lb clean", "Lb rewash"], ...Object.entries(t).map(([m, o]) => [m, ...[2, 3].map((c) => o.rows.reduce((a, x) => a + x[c], 0))])) }; })());
      F("lost and damaged.xlsx", "2026-10-05", L("lost damaged loss claim", "Reported|Customer|Linen|Pcs|Charged?|Amount", many(9, () => { const b = $.yes(0.6); return [mdy($.day(4, 9)), $.near(C()), I().n, $.int(1, 40), yesno(b), b ? usd($.cash(8, 160)) : "N/A"]; }), { links: { ...cust, Linen: "item" } }));
      F("AR aging.xlsx", "2026-11-02", flat("receivables", w.owed(), AGING, { total: "TOTAL", above: qbTop(w, "A/R Aging Summary", "As of November 2, 2026") }));
      V("checking (1).csv", "2026-11-04", flat("statement", w.bank(44), "Date:date|Description:what|Debit:out|Credit:in|Balance:bal", { date: "mdY" }));
      w.copy("checking.csv", "2026-10-20", "checking (1).csv", 9);
    }],
  ["Ostrander Piano Works", "piano restorer", "Mireille Fontane|Halsey Conservatory|First Covenant Church|Dov Lindqvist|Prudence Achterberg|Wexcombe School|Ruben Ikeda|The Larkspur Room", "Restringing:3400|Hammer set, hung:1450|Refinish case:5200|Pitch raise:180|Tuning:165|Key tops:640",
    "Steinhauer Felt & Wire|Old Mill Spruce Co.|Cartwright Action Parts", "Hammer set:385|Bass strings set:520|Music wire, 5 lb coil:62|Spruce shim stock:18|Tuning pins 2/0, set:74|Damper felt set:96", "Ostrander|Nell|Piet",
    (w) => {
      const { $, F, V, C, M, S, P } = w, makes = ["Bellweather", "Krantz & Sohn", "Everhart", "Marchetti", "Lowenthal"], pianos = many(11, (i) => ({ n: `${$.pick(makes)} ${$.pick(["upright", "5'7\" grand", "7' grand", "console"])}`, s: String($.int(20000, 240000)), c: C(i) }));
      F("In the shop.xlsx", "2026-11-01", L("piano instrument", "Ser. No.|Piano|Built|Owner|Came in|Stage|Promised", pianos.map((p, i) => redIf(i % 4 === 2, [id(Number(p.s)), p.n, $.int(1888, 1974), p.c, d($.day(1, 9)), $.pick(["teardown", "belly", "stringing", "action", "regulating"]), i === 5 ? "TBD" : d($.day(1, 8, 2027))])), { ask: true, links: { Owner: "customer" }, above: ["OSTRANDER - pianos on the floor"] }));
      F("Estimates.xlsx", "2026-10-24", L("estimate quote", "Est #|For|Piano|Work|Labor hrs|Parts|Estimate|Accepted", many(12, (i) => { const p = $.pick(pianos), a = $.cash(80, 1200), h = $.int(4, 120); return [id(610 + i), p.c, p.n, $.pick(["restring", "refinish", "action rebuild", "bridge cap"]), h, usd(a), usd(cents(a + h * 85)), yn($.yes(0.6))]; }), { links: { For: "customer", Piano: "piano" } }));
      F("tuning calendar.xlsx", "2026-09-29", L("tuning appointment visit", "When|Client|Where|Pitch was|Fee|Paid", many(14, () => [long($.day(9, 12)), C(), $.pick(["home", "sanctuary", "practice room 3", "hall"]), $.dec(432, 441), usd(165), tick($.yes(0.6))]), { links: { Client: "customer" }, notes: { 2: "bring the humidity thing" } }));
      F("String scale Krantz.xlsx", "2024-02-17", L("string note wire", "Note|Speaking length|Wire size|Tension", many(15, (i) => [id(i * 6 + 1), u($.dec(50, 1300), "mm"), $.dec(13, 22), u($.int(140, 195), "lb")]), { above: ["Scale for the Krantz 7', measured with bridge off", ""] }));
      F("Wood rack.xlsx", "2026-03-15", L("wood board plank lumber", "Board|Species|From|T x W x L|Moisture|Since", many(8, (i) => [`B${i + 1}`, $.pick(["Sitka spruce", "hard maple", "beech"]), S(1), `${$.pick(["3/8", "1", "2"])}x${$.int(5, 10)}x${$.int(48, 96)}`, pc($.int(6, 11)), $.int(2009, 2025)]), { links: { From: "supplier" } }));
      F("storage & loaners.xlsx", "2026-10-02", L("storage", "Client|Piano|Month rate|Paid thru", many(5, (i) => [pianos[i].c, pianos[i].n, usd(85), d($.day(8, 12))]), { above: ["STORAGE and loaners"], links: { Client: "customer", Piano: "piano" }, beside: L("loaner loan", "Loaner|Out to|Since", many(4, (i) => [`console no. ${i + 1}`, i === 2 ? "-" : C(i + 3), i === 2 ? "-" : d($.day(2, 9))]), { links: { "Out to": "customer" } }) }));
      V("parts bills.csv", "2026-10-30", flat("bills", w.bills(22, 7011), "Supplier:who|Invoice:num|Date:date|Part:item|Qty:qty|Each:price|Total:amt", { date: "mdy", money: true }));
      F("on order.xlsx", "2026-11-01", flat("purchase_orders", w.pos(7), "PO:num|Ordered:date|Supplier:who|Part:item|Qty ordered:qty|Qty received:got|Unit cost:price|Amount:amt"));
      V("bank oct.csv", "2026-11-01", flat("statement", w.bank(26, 10, 10), "Posted:date|Payee:what|Amount:amt", { date: "mdy" }));
      F("READ ME nell.xlsx", "2026-01-04", N("Nell - tuning calendar is the one to trust, not the paper book."), {});
    }],
  ["Keen Edge Saw & Tool", "saw sharpening service", "Dunmore Cabinet Co.|Rusk Pallet LLC|Trillium Millwork, Inc.|Paxton Truss|Wayside Framing|Hoyt Veneer|Granger Signs|Beck & Daughter Joinery", "Sharpen 10in carbide:18|Sharpen 12in carbide:22|Sharpen 14in cold saw:29|Replace tip:4.5|Hammer & level:26|Band blade weld:12|Router bit grind:9|Planer knives, set:42",
    "Falkirk Abrasives|Tipton Carbide Co.|Osier Industrial Inc", "Diamond wheel 400 grit:188|Diamond wheel 220 grit:164|Carbide tips C4, 100:71|Silver solder, coil:39|Grinding oil, pail:92", "Walt|Inez|Curtis",
    (w) => {
      const { $, F, V, C, I, M, P } = w, mach = ["Face grinder", "Top grinder", "Side grinder", "Band welder", "Knife grinder"];
      F("sales detail.xlsx", "2026-11-05", flat("invoices", w.sales(70, 4410), QBD, { sect: "who", section: true, sub: "Total", total: "TOTAL", sum: [6, 8], above: [["", "Keen Edge Saw & Tool"], ["", "Sales by Customer Detail"], ["", "All Transactions"]] }));
      V("OpenInvoices.csv", "2026-11-05", flat("receivables", w.sales(24, 4600, 8, 10).filter((r, i, all) => all[i - 1]?.num !== r.num), "Customer:who|Invoice:num|Invoice Date:date|Due Date:due|Open Balance:amt"));
      F("Pickup routes.xlsx", "2026-07-20", L("pickup route stop", "Day|Customer|Address|Contact|Phone|Every", many(8, (i) => [["Mon", "Tue", "Thu"][Math.floor(i / 3)], C(i), `${$.int(100, 9800)} ${$.pick(["Mill Rd", "Depot St", "Rt 9"])}`, $.pick(["Gail", "Ron", "Mickey", "front desk"]), `555-01${$.int(10, 99)}`, $.pick(["week", "2 weeks", "month"])]), { by: 0, section: true, links: cust }));
      F("Blade tags.xlsx", "2026-11-04", L("blade saw", "Tag|Customer|Dia|Teeth|Grind|Times sharpened|Tips replaced|Status", many(22, (i) => [`K${3001 + i}`, C(), u($.pick([10, 12, 14, 16]), "in"), $.pick([24, 40, 60, 80, 100]), $.pick(["ATB", "TCG", "FT"]), $.int(1, 14), $.int(0, 6), $.pick(["in rack", "on bench", "delivered", "scrap"])]), { links: cust, again: 11 }));
      F("Price sheet 2026.xlsx", "2026-01-06", { "Sharpen price": G("price sharpening", "Dia", [24, 40, 60, 80, 100], ["8", "10", "12", "14", "16"], (i, j) => (i === 4 && j === 4 ? "call" : usd(cents(9 + i * 2.25 + j * 3.5))), { above: ["Carbide sharpening, by diameter (in) and teeth", ""] }), Terms: N("Net 30.", "Broken plates returned as is.") });
      F("wheels.xlsx", "2026-10-11", L("wheel", "Wheel|On machine|Mounted|Blades cut|Thickness left", many(9, (i) => [M(i % 2).n, $.pick(mach), d($.day(2, 10)), $.int(80, 2400), u($.dec(0.4, 5), "mm")]), { links: { Wheel: "item", "On machine": "machine" } }));
      F("Machines.xlsx", "2026-05-02", L("machine grinder", "Machine|Bought|Paid|Coolant changed|Belt size", mach.map((m, i) => [m, $.int(1994, 2020), usd($.int(12, 90) * 100), d($.day(1, 4)), i === 3 ? "N/A" : `4L${$.int(20, 60)}0`]), {}));
      F("redos.xlsx", "2026-10-19", L("redo rework warranty", "Date|Tag|Customer|Complaint|Whose fault|Credit", many(8, () => [mdy($.day(3, 10)), `K${$.int(3001, 3022)}`, $.near(C()), $.pick(["burning", "wanders", "missing tip", "chips melamine"]), $.pick(["ours", "theirs", "?"]), usd($.cash(0, 60))]), { links: { Tag: "blade", ...cust }, total: "Total credits", sum: [5] }));
      V("Falkirk etc bills.csv", "2026-10-31", flat("bills", w.bills(20), "Vendor Name:who|Invoice #:num|Invoice Date:date|Description:item|Quantity:qty|Unit Price:price|Extended:amt"));
    }],
  ["Three Crows Coffee", "coffee roaster", "Maple & Main Cafe|Quill Books|Osprey Inn|Hearthside Bakery LLC|Nordby Market, Inc.|The Daily Rind|Campus Commons Dining|Juniper Room", "House blend 5 lb:52|Dark Crow 5 lb:54|Decaf 5 lb:58|Huila single origin 12 oz:11.5|Sidamo 12 oz:12.25|Cold brew grind 5 lb:50|Espresso 5 lb:56",
    "Cordillera Green Importers|Sackcloth Trading LLC|Pinfold Packaging", "Huila washed, bag 70 kg:498|Sidamo natural, bag 60 kg:545|Cerrado pulped, bag 60 kg:402|Decaf MWP, bag 60 kg:560|12 oz valve bags, case:118", "Imani|Jonas|Bea",
    (w) => {
      const { $, F, V, C, I, M, S, P } = w, lots = many(9, (i) => `L26-${two(i + 1)}`), roasts = (m) => L("roast batch", "Date|Batch|Green lot|Lb in|Lb out|Loss|Drop temp|Roaster", many(12, (i) => { const g = $.pick([15, 25, 30]), o = $.dec(g * 0.82, g * 0.88); return [d(`2026-${two(m)}-${two(i * 2 + 2)}`), id(m * 100 + i + 1), $.pick(lots), g, o, pc($.int(12, 18)), u($.int(405, 446), "F"), P()]; }), { links: { "Green lot": "lot" }, total: "Total", sum: [3, 4] });
      V("orders_export_2026.csv", "2026-11-01", flat("invoices", w.sales(90, 1180), "Order:num|Created at:date|Customer:who|SKU:sku|Product:item|Quantity:qty|Price:price|Line total:amt", { date: "iso" }));
      F("Green coffee.xlsx", "2026-10-26", L("lot green", "Lot|Coffee|Importer|Landed|Bags|$/lb|Bags left", lots.map((l, i) => [l, M(i % 4).n, S(i % 2), dmy(i ? $.day(1, 9) : "2026-02-25"), $.int(3, 20), usd($.dec(3, 5.6, 2)), $.int(0, 3)]), { above: ["Green on hand", "dates are day/month like the importers write them", ""], links: { Coffee: "item", Importer: "supplier" } }));
      F("Roast log.xlsx", "2026-10-31", { "Aug 26": roasts(8), "Sep 26": roasts(9), "Oct 26": roasts(10) });
      F("Blends.xlsx", "2026-04-09", L("blend recipe", "Blend|Coffee|Share|Why", [["House blend 5 lb", 0, 40], ["House blend 5 lb", 2, 60], ["Dark Crow 5 lb", 2, 70], ["Dark Crow 5 lb", 1, 30], ["Espresso 5 lb", 0, 25], ["Espresso 5 lb", 1, 25], ["Espresso 5 lb", 2, 50]].map(([b, m, s]) => [b, M(m).n, pc(s), $.pick(["body", "fruit", "sweet", ""])]), { merge: [0], links: { Blend: "item", Coffee: "item" } }));
      F("cupping scores.xlsx", "2026-10-03", L("cupping score cup", "Lot|Cupped|Aroma|Acidity|Body|Total|Buy again", lots.map((l) => { const a = many(3, () => $.dec(6, 9)); return [l, d($.day(2, 9)), ...a, cents(a[0] + a[1] + a[2]), $.pick([yesno(true), yesno(false), "?"])]; }), { top: "||Scores|^|^|^|", links: { Lot: "lot" } }));
      F("Loaned equipment.xlsx", "2026-09-09", L("grinder loan equipment brewer", "Equipment|Serial|At|Since|Value|Agreement signed", many(9, (i) => [$.pick(["airpot brewer", "bulk grinder", "espresso grinder"]), `00${$.int(1000, 9999)}`, $.near(C(i)), mdy($.day(1, 12, 2025)), usd($.int(3, 19) * 100), tick(i % 4 !== 1)]), { links: { At: "customer" }, total: "Total out", sum: [4] }));
      F("wholesale prices.xlsx", "2026-02-01", L("price", "Coffee|Under 50 lb|50 lb up|200 lb up", many(7, (i) => { const p = I(i).p; return [I(i).n, usd(p), usd(cents(p * 0.95)), i === 4 ? "call" : usd(cents(p * 0.9))]; }), { links: { Coffee: "item" } }));
      F("PO open.xlsx", "2026-11-01", flat("purchase_orders", w.pos(9), "PO Number:num|Vendor:who|Order Date:date|Expected:due|Item:item|Ordered:qty|Received:got|Rate:price|Amount:amt", { money: true }));
      F("Bills.xlsx", "2026-10-29", { Bills: flat("bills", w.bills(24), "Vendor:who|Bill #:num|Date:date|Item:item|Qty:qty|Rate:price|Amount:amt"), Sheet2: N(), Sheet3: N() });
      w.copy("wholesale prices (1).xlsx", "2026-02-01", "wholesale prices.xlsx");
    }],
  ["Laurel & Cup Awards", "trophy shop", "Eastgate Youth Soccer|Marrow County 4-H|Benning Realty Inc.|St. Odile School|Tri-Lakes Bass Club|Vantage Insurance LLC|Rotunda Toastmasters|Ironwood Bowling", "Column trophy 14in:16.5|Resin figure 6in:7.25|Walnut plaque 8x10:28|Acrylic star 7in:39|Medal, 2in gold:3.1|Name badge:9|Perpetual plaque plate:6.5|Glass bowl:58", "Pinnacle Figure Supply|Vell Acrylics LLC|Engravers Mart", "Column stock, 45in:5.2|Marble base:2.1|Plastic figure:0.95|Walnut blank 8x10:9.8|Brass sheet 12x24:14.6|Ribbon, roll:6.3", "Connie|Darius",
    (w) => {
      const { $, F, V, C, I, M, S, P, name } = w, jobs = (m) => L("job engraving order", "Job|Customer|What|Pieces|Due|Proof ok|Done", many(10, (i) => [id(m * 100 + i), C(), I().n, $.int(1, 120), mdy($.day(m, m)), yn($.yes(0.8)), tick($.yes(0.6))]), { links: { ...cust, What: "item" } });
      F("Sales 2026.xlsx", "2026-10-31", (() => { const o = flat("invoices", w.sales(56, 7702), "Date:date|Inv:num|Sold to:who|Item:item|Qty:qty|Each:price|Total:amt", { money: true, total: "Total" }); return { Sales: o, Pivot: pivot(o, 2, 6) }; })());
      F("ENGRAVING JOBS.xlsx", "2026-10-31", { SEPT: jobs(9), OCT: jobs(10), NOV: L("job engraving order", "Job|Customer|What|Pieces|Due|Proof ok|Done", many(4, (i) => [id(1100 + i), C(), I().n, $.int(1, 60), i === 1 ? "TBD" : mdy($.day(11, 11)), yn(false), ""]), { links: { ...cust, What: "item" } }) });
      F("season dates.xlsx", "2026-08-15", L("season event banquet date league", "League|Season ends|Banquet|Head count|Last year spent", many(8, (i) => [$.near(C(i)), d($.day(10, 12)), $.pick(["Elks hall", "gym", "TBD", "church"]), $.int(20, 260), usd($.cash(150, 2600))]), { links: { League: "customer" }, under: ["call 6 weeks before the banquet, not 3!!"] }));
      F("artwork.xlsx", "2026-07-07", L("artwork logo file art", "Logo for|File|Colors|Vector?|Redrawn", many(10, (i) => [C(i), `${C(i).split(" ")[0].toLowerCase()}_${i}.${$.pick(["ai", "cdr", "png"])}`, $.int(1, 4), yesno($.yes(0.7)), $.yes(0.4) ? d($.day(1, 7)) : ""]), { links: { "Logo for": "customer" } }));
      F("Plaque prices.xlsx", "2026-01-15", G("price plaque", "Size", ["1-5", "6-24", "25-99", "100+"], ["5x7", "7x9", "8x10", "9x12", "12x15"], (i, j) => usd(cents((17 + i * 5.5) * (1 - j * 0.08))), { above: [name, "Plaque prices, each, engraving included", ""] }));
      F("Perpetual plaques.xlsx", "2026-05-11", L("perpetual plate plaque", "Plaque|Owner|Hangs at|Plates used|Plates total|Next plate due", many(6, (i) => [`${$.pick(["Sportsmanship", "Employee of the Month", "Big Fish", "High Score"])} ${i + 1}`, C(i), $.pick(["lobby", "clubhouse", "our shop"]), $.int(3, 20), 24, d($.day(1, 6, 2027))]), { links: { Owner: "customer" } }));
      F("mistakes.xlsx", "2026-10-15", L("mistake error remake", "Date|Job|What went wrong|Who|Cost us", many(7, () => [mdy($.day(9, 10)), id($.pick([900, 1000]) + $.int(0, 9)), $.pick(["name misspelled", "wrong figure", "crooked plate"]), P(), usd($.cash(4, 90))]), { links: { Job: "job" }, total: "ouch", sum: [4] }));
      V("vendor_invoices.csv", "2026-10-31", flat("bills", w.bills(26), "vendor:who|invoice:num|date:date|sku:sku|description:item|qty:qty|unit_cost:price|ext_cost:amt", { date: "iso" }));
      F("inventory jan.xlsx", "2026-01-03", flat("stock_count", w.stock(), "Item:item|Shelf:loc|Count:qty|Counted by:by"));
    }],
  ["Millrace Container", "box plant", "Sundry Foods Inc.|Alcott Candle Co.|Greaves Hardware|Peregrine Parts LLC|Owlswick Toys|Tamsin Teas|Dray & Sons Movers|Bluestem Seed", "RSC 12x12x12 32ECT:0.94|RSC 18x12x10 32ECT:1.22|Die cut mailer 9x6x3:0.71|RSC 24x18x18 44ECT:2.85|Partition set 12 cell:0.58|Pad 11x8:0.11|Bulk bin 48x40x36:14.2", "Kestrel Linerboard|Sable Ink & Plate|Fontaine Adhesives LLC", "32ECT C sheet 48x96:1.62|44ECT BC sheet 48x96:2.4|Flexo ink black, pail:84|Starch adhesive, tote:410|Strapping, coil:58", "Lonnie|Priya|Gus|Marta",
    (w) => {
      const { $, F, V, C, I, M, P } = w, dies = many(14, (i) => [`D-0${412 + i * 3}`, C(), I(i).n, d($.day(1, 12, 2022)), $.int(3, 220) * 1000, `rack ${$.int(1, 12)}${$.pick(["A", "B"])}`, $.pick(["good", "good", "reknife", "worn"])]);
      F("Sales Register.xlsx", "2026-11-02", flat("invoices", w.sales(100, 60310), "Cust Name:who|Invoice No:num|Inv Date:date|Item No:sku|Item Description:item|Qty M:qty|Price:price|Ext Amt:amt", { total: "Report total", again: 40, above: ["MILLRACE CONTAINER", "SALES REGISTER 01/01/26 - 10/31/26", ""] }));
      F("Cutting dies.xlsx", "2026-10-22", L("die", "Die #|Customer|Box|Made|Hits|Where|Condition", dies, { links: { ...cust, Box: "item" } }));
      w.copy("Cutting dies - Copy.xlsx", "2026-06-30", "Cutting dies.xlsx", 3);
      F("print plates.xlsx", "2026-10-22", L("plate", "Plate|Customer|Colors|Last run|Mounted", many(9, (i) => redIf(i % 4 === 0, [`P${200 + i}`, C(i), $.int(1, 3), mdy($.day(2, 10)), yn($.yes(0.5))])), { links: cust, ask: true }));
      F("Schedule wk 45.xlsx", "2026-11-02", Object.fromEntries(["Flexo 1", "Flexo 2", "Die cutter"].map((m, k) => [m, L("job run schedule order", "Seq|Job|Customer|Box|Qty|Die|Start|Hrs", many(6, (i) => [i + 1, id(9100 + k * 10 + i), C(), I().n, u($.int(2, 40) * 250, "ea"), k === 2 ? $.pick(dies)[0] : "N/A", d(`2026-11-0${2 + (i % 5)}`), $.dec(0.5, 7)]), { above: [`${m} - week 45`], links: { ...cust, Box: "item", ...(k === 2 ? { Die: "die" } : {}) }, total: "Hours", sum: [7] })])));
      F("board grades.xlsx", "2025-09-01", L("board grade", "Grade|Flute|Caliper|ECT|Max box weight", [["32C", "C", 0.16, 32, 65], ["44BC", "BC", 0.25, 44, 95], ["48BC", "BC", 0.26, 48, 120], ["23B", "B", 0.12, 23, 20]].map((r) => [r[0], r[1], u(r[2], "in"), r[3], u(r[4], "lb")]), {}));
      F("Waste by shift.xlsx", "2026-10-31", L("waste scrap shift", "Date|Shift|Lead|Sheets fed|Sheets scrapped|Scrap %", many(20, (i) => { const f = $.int(20, 90) * 100, s = $.int(2, 9); return [d(`2026-10-${two(1 + Math.floor(i / 2))}`), i % 2 ? "2nd" : "1st", P(), f, Math.round(f * s / 100), pc(s)]; }), { merge: [0], total: "Total", sum: [3, 4] }));
      V("forklift checks.csv", "2026-10-30", L("forklift check inspection", "date|truck|hours|forks|horn|leaks|by", many(15, () => [d($.day(10, 10)), `LT-${$.int(1, 3)}`, $.int(4100, 9900), $.pick(["ok", "ok", "bent"]), "ok", yesno($.yes(0.2)), P()])));
      F("Samples out.xlsx", "2026-10-13", L("sample", "Sent|To|Style|Size|Heard back|Next step", many(8, () => [mdy($.day(8, 10)), $.near(C()), $.pick(["mailer", "RSC", "tray"]), `${$.int(6, 20)}x${$.int(6, 14)}x${$.int(3, 9)}`, yn($.yes(0.5)), $.pick(["quote 5M", "resize", "", "call"].slice(0, 3))]), { links: { To: "customer" } }));
      V("open_po.csv", "2026-11-02", flat("purchase_orders", w.pos(11), "PO No:num|PO Date:date|Vendor:who|Material:item|Qty Ord:qty|Qty Rcvd:got|Due:due|Unit Cost:price|Ext Cost:amt", { date: "mdY" }));
      F("Mill bills.xlsx", "2026-10-31", flat("bills", w.bills(28), "Mill / vendor:who|Invoice no:num|Invoice date:date|Material:item|Qty:qty|Cost:price|Amount:amt", { sect: "who", sub: "Subtotal", total: "Total", money: true }));
    }],
  ["Cape Forge Valve Repair", "valve rebuilder", "Lowmoor Paper Co.|Stanhope Water District|Zephyr Ethanol LLC|Orrin Chemical, Inc.|City of Marsh Landing|Tallgrass Pipeline|Vickery Dairy|Northbank Steam", "Rebuild gate valve 4in:640|Rebuild gate valve 6in:910|Rebuild globe valve 2in:385|Relief valve reset & seal:215|Lap seat:120|New stem:260|Hydro test:95", "Garnet Alloys|Trask Packing & Seal Inc|Corbel Fasteners", "Graphite packing, box:88|Stellite rod, lb:64|Spiral wound gasket 4in:11.2|B7 stud 5/8:3.4|316 bar 1in, ft:19", "Hollis|Beto|Frances",
    (w) => {
      const { $, F, V, C, I, M, S, P } = w, valves = many(15, (i) => ({ tag: `CF-${2201 + i}`, c: C(i), k: $.pick(["gate", "globe", "check", "relief"]), z: $.pick(["2", "3", "4", "6", "8"]) }));
      F("Valves in house.xlsx", "2026-11-04", L("valve", "Shop tag|Customer|Kind|Size|Class|Received|Teardown finding|Promise", valves.map((v, i) => redIf(i % 5 === 1, [v.tag, v.c, v.k, u(Number(v.z), "in"), id($.pick([150, 300, 600])), d($.day(8, 10)), $.pick(["seat cut", "stem bent", "packing gone", "body ok"]), i === 7 ? "?" : d($.day(11, 12))])), { links: cust, under: [[red("this color = customer is down, jump the line")]] }));
      F("Test bench.xlsx", "2026-10-30", L("test", "Tag|Date|Shell psi|Seat psi|Leak|Tested|Witness", valves.slice(0, 11).map((v) => { const c = $.pick([425, 1100, 2175]); return [v.tag, d($.day(9, 10)), c, Math.round(c * 0.73), $.pick(["none", "2 drops", "none"]), P(), $.yes(0.3) ? "customer" : "-"]; }), { top: "||Pressure|^|Result|By|^", links: { Tag: "valve" } }));
      F("Gauge calibration.xlsx", "2026-06-18", L("gauge calibration", "Gauge|Range|Last cal|Next cal|Cert no|Error", many(8, (i) => [`G${i + 1}`, u($.pick([600, 1000, 3000, 5000]), "psi"), d($.day(1, 6)), d($.day(1, 6, 2027)), `0${$.int(70000, 79999)}`, pc($.dec(0, 1.5))])));
      F("Torque.xlsx", "2023-03-03", G("torque", "Stud", ["Dry", "Moly", "Graphite"], ["1/2", "5/8", "3/4", "7/8", "1"], (i, j) => Math.round((60 + i * 72) * [1, 0.72, 0.8][j]), { above: ["Bonnet stud torque ft-lb (B7)", ""] }));
      F("welder quals.xlsx", "2026-08-01", { Quals: L("welder qualification", "Welder|Process|Position|Qualified|Last welded|Good until", many(6, (i) => [P(i), $.pick(["SMAW", "GTAW"]), $.pick(["6G", "2G", "3G"]), d($.day(1, 12, 2024)), d($.day(3, 7)), d($.day(9, 12))])), "pay (private)": L("pay wage rate", "Name|Rate|Since", many(3, (i) => [P(i), usd($.dec(24, 41, 2)), d($.day(1, 3))]), { hidden: true }) });
      F("Seal kits.xlsx", "2026-07-27", L("kit seal", "Kit|Fits|Packing|Gasket|Studs|On shelf", many(7, (i) => [`SK-${i + 1}`, `${$.pick(["gate", "globe"])} ${2 + i}in`, M(0).n, M(2).n, $.pick([4, 8, 12]), $.int(0, 9)]), { links: { Packing: "item", Gasket: "item" }, notes: { 1: "min 3 on the shelf" } }));
      F("Invoices thru Oct.xlsx", "2026-11-04", flat("invoices", w.sales(52, 3108), "Invoice:num|Date:date|Bill To:who|Work done:item|Qty:qty|Rate:price|Amount:amt", { money: true, gap: 13, total: "TOTAL" }));
      V("AP_detail.csv", "2026-11-04", flat("bills", w.bills(24), "Vendor ID:none|Vendor Name:who|Invoice/CM #:num|Date:date|Line Description:item|Quantity:qty|Unit Cost:price|Amount:amt", { date: "mdy" }));
      F("po.xlsx", "2026-11-03", flat("purchase_orders", w.pos(8), "PO#:num|Date:date|Vendor:who|Item:item|Ordered:qty|Rec'd:got|Need by:due", { above: ["Open POs", ""] }));
    }],
  ["Antler & Ash Supply", "taxidermy supplier", "Buckhorn Studio|Wild Ridge Taxidermy LLC|Hanley's Mounts|Feather & Fin Art|Prairie Museum of Nature|Coldwater Wildlife Studio|Lyle Tibbs|Big Timber Mounts, Inc.", "Whitetail shoulder form 18in:34|Whitetail shoulder form 20in:37|Duck body, mallard:9.5|Glass eyes 30mm, pair:8.75|Glass eyes 12mm, pair:5.25|Hide paste, quart:14|Panel, oak shield:26|Ear liners, pair:3.9", "Rheinbach Glass Eyes|Foamcraft Chemical Inc.|Tansy Oak Panels", "Urethane foam A side, drum:940|Urethane foam B side, drum:1010|Glass eye blanks, gross:310|Oak panel blank:9.5|Dextrin, 50 lb:61", "Mabel|Otis|Renny",
    (w) => {
      const { $, F, V, C, I, M, P } = w, molds = many(12, (i) => `${$.pick(["WT", "MD", "ELK", "DK"])}-${18 + i}`);
      F("Molds.xlsx", "2026-09-22", L("mold", "Mold|Pose|Sculpted by|Pulls|Retire at|Status", molds.map((m, i) => struckIf(i === 4 || i === 9, [m, $.pick(["semi-sneak", "upright", "wall pedestal", "full sneak"]), P(), $.int(20, 900), 1000, $.pick(["good", "patch seam", "good"])])), { ask: true }));
      F("Foam pours.xlsx", "2026-10-31", L("pour foam", "Date|Mold|A lb|B lb|Room temp|Good|Voids", many(20, () => { const a = $.dec(1.5, 6); return [mdy($.day(10, 10)), $.pick(molds), a, a, u($.int(61, 78), "F"), $.int(3, 9), $.int(0, 2)]; }), { links: { Mold: "mold" }, total: "Totals", sum: [2, 3, 5, 6] }));
      F("Eye chart.xlsx", "2025-01-20", L("eye", "Animal|Eye size|Pupil|Color|Our SKU", ["Whitetail", "Mule deer", "Elk", "Mallard", "Bobcat", "Red fox"].map((a, i) => [a, u([30, 32, 36, 10, 20, 16][i], "mm"), $.pick(["oblong", "round", "slit"]), $.pick(["dark brown", "hazel", "amber"]), I(3 + (i % 2)).sku]), { links: { "Our SKU": "item" } }));
      F("dealers.xlsx", "2026-03-30", L("dealer", "Dealer|State|Discount|Resale cert|Cert expires|Notes", many(8, (i) => [C(i), $.pick(["WI", "PA", "TX", "MI", "MN"]), pc($.pick([10, 15, 20])), i === 5 ? "N/A" : `00-${$.int(10000, 99999)}`, i === 5 ? "N/A" : d($.day(1, 12, 2027)), i === 2 ? "COD only" : ""]), { links: { Dealer: "customer" } }));
      F("Tannery lots.xlsx", "2026-10-08", L("hide tannery lot skin", "Lot|Sent|Hides|For|Back|Slipped", many(8, (i) => [id(70 + i), d($.day(1, 6)), $.int(4, 40), $.near(C()), i > 5 ? "" : d($.day(7, 10)), i > 5 ? "" : $.int(0, 3)]), { links: { For: "customer" } }));
      F("show season.xlsx", "2026-02-10", { Shows: L("show booth", "Show|Town|Dates start|Booth|Fee|Paid|Sold there 2025", many(6, (i) => [`${$.pick(["Lakes", "Tri-State", "Heartland", "Gulf"])} Taxidermy Show ${i + 1}`, $.pick(["Edgewater", "Salem Forks", "Pine Bluff Jct"]), long($.day(2, 8)), String($.int(100, 340)), usd($.int(2, 6) * 100), yesno($.yes(0.6)), usd($.int(8, 60) * 100)]), { total: "Total", sum: [4, 6] }), "Packing list": N("bring: cash box, tablecloth, 40 forms, eyes case, card reader") });
      F("Item Sales.xlsx", "2026-11-01", flat("invoices", w.sales(75, 23110), "SKU:sku|Item:item|Invoice:num|Date:date|Customer:who|Qty:qty|Unit:price|Total:amt", { sect: "item", section: true, sub: "Total", total: "Grand total" }));
      V("count_2026-10-31.csv", "2026-10-31", flat("stock_count", w.stock(), "sku:sku|description:item|bin:loc|on_hand:qty|avg_cost:price|value:amt"));
      F("Bank statement oct.xlsx", "2026-11-02", flat("statement", w.bank(30, 10, 10), "Date:date|Details:what|Amount:amt|Running balance:bal", { above: ["Business checking ...4471", "October 2026", ""] }));
      F("vendor bills 26.xlsx", "2026-10-30", flat("bills", w.bills(21), "Date:date|From:who|Their inv:num|What:item|Qty:qty|Each:price|Total:amt", { money: true }));
    }],
  ["Slack Tide Canvas", "boat canvas shop", "Marlin Cove Marina|Eloise Brandt|Garrity Yacht Sales LLC|Ned Fairweather|Sunset Pontoon Rentals|Harborview Boat Club|Ines Caldeira|Two Oars Livery, Inc.", "Bimini top:980|Cockpit cover:1240|Dodger:1875|Sail cover:410|Zipper replacement:95|Isinglass panel:165|Cushion, bench:220", "Lantern Bay Fabrics|Stainless Bend Co.|Threadneedle Marine", "Acrylic canvas 60in, yd:21.5|Clear vinyl 40ga, sheet:96|1in stainless tube, 20 ft:58|#10 zipper, yd:2.9|PTFE thread, cone:104|Snap fasteners, 100:27", "Rae|Lucho",
    (w) => {
      const { $, F, V, C, I, M, S, P } = w, boats = many(12, (i) => [$.pick(["Grebe 24", "Osterman 31", "Pelican Bay 19", "Tern 38"]), `${$.pick(["Second Wind", "Knot Working", "Miss Adele", "Lazy Eight", "Blue Heron"])} ${i + 1}`, C(i)]);
      F("Patterns.xlsx", "2026-10-10", L("pattern boat", "Boat|Name|Owner|Year|Pattern tube|Fits others?", boats.map((b, i) => [...b, $.int(1986, 2024), `T-${i + 1}`, $.pick([yn(true), yn(false), "?"])]), { links: { Owner: "customer" } }));
      F("Work board.xlsx", "2026-11-03", L("job work", "Owner|Boat|Job|Deposit|Balance|Haul out|Promised|Stage", many(13, (i) => { const b = $.pick(boats); return redIf(i % 5 === 3, [b[2], b[1], I().n, usd($.int(1, 9) * 100), usd($.int(2, 14) * 100), i % 6 === 2 ? "TBD" : mdy($.day(10, 11)), mdy($.day(12, 12)), $.pick(["measure", "cut", "sew", "fit", "hold"])]); }), { ask: true, links: { Owner: "customer", Boat: "boat", Job: "item" }, total: "Total", sum: [3, 4] }));
      F("Fabric rolls.xlsx", "2026-08-28", L("roll fabric", "Roll|Color|Maker|Yards left|Dye lot", many(10, (i) => [id(i + 1), $.pick(["Pacific blue", "Toast", "Forest", "Charcoal", "Burgundy"]), S(0), u($.dec(1, 58), "yd"), `0${$.int(100, 999)}-${$.pick(["A", "C"])}`]), { links: { Maker: "supplier" } }));
      F("Installs.xlsx", "2026-10-29", Object.fromEntries(["Sept", "Oct", "Nov"].map((m, k) => [m, L("install appointment", "Day|Time|Owner|Dock|What|Crew", many(6, () => [d($.day(9 + k, 9 + k)), `${$.int(8, 11)}:00`, C(), `${$.pick(["A", "B", "C"])}-${$.int(1, 40)}`, I().n, P()]), { links: { Owner: "customer", What: "item" } })])));
      F("bows.xlsx", "2026-04-22", L("bow frame", "Frame|For boat|Bows|Tube|Width|Height", many(8, () => ["bimini", $.pick(boats)[1], $.int(2, 4), $.pick(["7/8", "1"]), u($.int(60, 102), "in"), u($.int(42, 58), "in")]), { links: { "For boat": "boat" }, under: ["add 2 in to width for the jack plates"] }));
      F("comebacks.xlsx", "2026-10-01", L("comeback warranty claim", "Date|Owner|Problem|Months old|Free?|Hours", many(7, () => [mdy($.day(4, 9)), $.near(C()), $.pick(["seam let go", "zipper stuck", "vinyl fogged", "chafe at bow"]), $.int(1, 40), yn($.yes(0.6)), $.dec(0.5, 5)]), { links: { Owner: "customer" } }));
      F("machines (sewing).xlsx", "2026-02-02", L("machine sewing", "Machine|Needle|Serviced|Use for", ["Walking foot 1", "Walking foot 2", "Zigzag", "Grommet press"].map((m, i) => [m, i === 3 ? "N/A" : `${$.pick([18, 20, 22])}/${$.pick([110, 125])}`, d($.day(1, 2)), $.pick(["covers", "binding", "sails"])])));
      V("sales_detail_ytd.csv", "2026-11-03", flat("invoices", w.sales(48, 902), "Date:date|Doc No:num|Client:who|Service:item|Qty:qty|Rate:price|Amount:amt", { above: ["Slack Tide Canvas", "Sales detail YTD", ""], date: "mdY", total: "Total" }));
      V("purchases.csv", "2026-11-03", flat("bills", w.bills(26), "Supplier:who|Supplier Invoice:num|Date:date|Material:item|Qty:qty|Price:price|Total:amt", { date: "mdY" }));
      w.copy("Copy of Patterns.xlsx", "2026-10-10", "Patterns.xlsx");
    }],
  ["La Paloma Blanca Tortillas", "tortilla factory", "Mercado Ibarra|Tacos El Farol LLC|Green Fork Grocers Inc.|Rancho Verde Cantina|Unified Schools Kitchen|Super Ochoa|Cafe Tecolote|Hotel San Telmo", "Corn 6in, 60 ct:2.35|Corn 6in, 12 ct:0.72|Flour 8in, 24 ct:2.6|Flour 12in burrito, 12 ct:3.4|Chips, 2 lb bag:4.1|Masa fresca, 5 lb:5.25|Tostada, 30 ct:2.05", "Molino Del Rey|Sunfield Oils|Clearwrap Film LLC", "White corn, 50 lb:17.8|Hydrated lime, 50 lb:13.4|Bread flour, 50 lb:19.6|Shortening, 50 lb:52|Printed bags, 1000:71", "Chuy|Amparo|Lety|Mundo",
    (w) => {
      const { $, F, V, C, I, M, S, P } = w, lines = ["Linea 1 maiz", "Linea 2 harina", "Freidora"];
      V("ventas_2026.csv", "2026-11-01", flat("invoices", w.sales(95, 30411), "Factura:num|Fecha:date|Cliente:who|Producto:item|Cantidad:qty|Precio:price|Importe:amt", { date: "dmy" }));
      F("Batches October.xlsx", "2026-10-31", L("batch masa", "Date|Batch|Corn lot|Lb corn|Cook min|Steep hrs|pH|OK", many(22, (i) => [d(`2026-10-${two(1 + i)}`), `M10${two(i + 1)}`, `C-0${$.int(31, 36)}`, $.int(6, 16) * 50, $.int(28, 46), $.int(10, 16), $.dec(10.6, 12.2), yn($.yes(0.92))]), { total: "Total", sum: [3] }));
      F("Recetas.xlsx", "2026-01-30", L("recipe ingredient", "Product|Ingredient|Lb per batch|Baker %", [[0, 0, 100, 100], [0, 1, 1, 1], [2, 2, 100, 100], [2, 3, 11, 11], [3, 2, 100, 100], [3, 3, 13, 13]].map(([i, m, lb, p]) => [I(i).n, M(m).n, u(lb, "lb"), pc(p)]), { merge: [0], links: { Product: "item", Ingredient: "item" } }));
      F("Rutas.xlsx", "2026-09-14", { Ruta_Norte: L("route stop", "Stop|Store|Days|Usual order|Shelf", many(5, (i) => [i + 1, C(i), $.pick(["L-M-V", "diario", "M-J"]), u($.int(10, 90), "cs"), $.pick(["dairy end", "bread aisle", "back door"])]), { links: { Store: "customer" } }), Ruta_Sur: L("route stop", "Stop|Store|Days|Usual order|Shelf", many(4, (i) => [i + 1, $.near(C(i + 5)), $.pick(["L-M-V", "M-J"]), u($.int(10, 90), "cs"), "-"]), { links: { Store: "customer" } }) });
      F("Returns stale.xlsx", "2026-10-27", L("return stale credit", "Date|Store|Product|Packs back|Credit", many(15, () => { const x = I(), n = $.int(2, 40); return [mdy($.day(9, 10)), C(), x.n, n, usd(cents(n * x.p))]; }), { links: { Store: "customer", Product: "item" }, total: "Total", sum: [3, 4] }));
      F("downtime.xlsx", "2026-10-30", { Downtime: L("downtime stop", "Date|Line|Minutes|Cause|Fixed", many(14, () => [d($.day(8, 10)), $.pick(lines), $.int(5, 180), $.pick(["burner out", "belt tracking", "sheeter wire", "no masa"]), P()]), { links: { Line: "line" } }), Lines: L("line equipment", "Line|Dozens per hour|Oven temp|Burners", lines.map((l) => [l, $.int(4, 18) * 100, u($.int(380, 620), "F"), $.int(3, 12)])) });
      F("Sanitation Oct.xlsx", "2026-10-31", L("sanitation cleaning check", "Date|Area|Cleaned|Swab|Retest|Initials", many(16, (i) => { const f = i % 7 === 3; return [d(`2026-10-${two(i + 5)}`), $.pick(["cooler", "sheeter", "mill", "pack table"]), tick(true), f ? "fail" : "pass", f ? d(`2026-10-${two(i + 6)}`) : "N/A", P().slice(0, 2).toUpperCase()]; }), { above: ["Pre-op sanitation", ["Month:", "October"], ""] }));
      F("bills 2026.xlsx", "2026-10-31", flat("bills", w.bills(30), "Proveedor:who|Factura:num|Fecha:date|Material:item|Cant.:qty|Precio:price|Total:amt", { money: true }));
      V("stmt_0926.csv", "2026-10-02", flat("statement", w.bank(28, 9, 9), "Date:date|Type:none|Description:what|Withdrawals:out|Deposits:in|Balance:bal", { date: "mdy" }));
      V("stmt_1026.csv", "2026-11-02", flat("statement", w.bank(31, 10, 10), "Date:date|Type:none|Description:what|Withdrawals:out|Deposits:in|Balance:bal", { date: "mdy" }));
    }],
  ["Sentry Hill Fire Equipment", "fire extinguisher service", "Ballard Warehouse Inc.|Pinecrest Apartments|Mt. Olive Baptist|Kettering Auto Body LLC|Lakeshore Schools|Rosewood Kitchen Bar|Hadley Machine Co.|Vista Storage", "Annual inspection:9.5|6 year maintenance:24|Hydro test, water:22|Recharge 10 lb ABC:31|New 5 lb ABC:62|New 10 lb ABC:94|Hood system inspection:145|Exit light battery:28", "Bastion Extinguisher Supply|Redline Powder Co.", "ABC powder, 50 lb:74|5 lb ABC unit:36|10 lb ABC unit:55|Valve stem kit:2.8|Tags, 500:41|O-rings, bag:9", "Sherrill|Dwayne|Pat",
    (w) => {
      const { $, F, V, C, I, M, P } = w, units = many(26, (i) => ({ s: `0${$.int(100000, 999999)}`, c: C(Math.floor(i / 4)), t: $.pick(["5 ABC", "10 ABC", "2.5 gal water", "K class"]) }));
      F("Extinguishers by site.xlsx", "2026-10-31", L("extinguisher unit", "Site|Location|Serial|Type|Mfg|Last annual|6 yr due|Hydro due", units.map((x) => { const y = $.int(2012, 2025); return [x.c, $.pick(["lobby", "boiler rm", "hall 2", "kitchen", "dock", "office"]), x.s, x.t, y, d($.day(1, 10)), y + 6, y + 12]; }), { links: { Site: "customer" }, merge: [0] }));
      F("Hydro log.xlsx", "2026-10-17", L("hydro test", "Tested|Serial|Test psi|Expansion ok|Tech|Scrapped", many(12, (i) => [mdy($.day(3, 10)), units[i * 2].s, $.pick([500, 585, 300]), yn($.yes(0.9)), P(), tick(i % 6 === 5)]), { links: { Serial: "extinguisher" } }));
      F("licenses.xlsx", "2026-05-05", L("license tech certification", "Tech|License|No.|State|Expires|CEU hrs", many(7, (i) => [P(i), $.pick(["Portable", "Hood", "DOT requal"]), `000${$.int(100, 999)}`, $.pick(["OH", "KY", "IN"]), d($.day(1, 12, 2027)), i === 4 ? "n/a" : $.int(2, 16)])));
      F("Due list NOV.xlsx", "2026-10-31", L("due visit inspection", "Customer|Units|Last done|Contact|Phone|Booked", many(8, (i) => [C(i), $.int(3, 60), d($.day(11, 11, 2025)), $.pick(["Ms. Yoder", "facilities", "Deacon Ray", "Trish"]), `(555) 555-01${$.int(10, 99)}`, i % 3 === 0 ? d($.day(11, 11)) : i % 3 === 1 ? "call" : ""]), { links: cust }));
      F("Truck stock.xlsx", "2026-10-04", { "Truck 1": L("truck stock van", "Part|Should have|Has", many(6, (i) => [M(i).n, $.int(4, 20), $.int(0, 20)]), { links: { Part: "item" } }), "Truck 2": L("truck stock van", "Part|Should have|Has", many(6, (i) => [$.near(M(i).n), $.int(4, 20), $.int(0, 20)]), { links: { Part: "item" } }) });
      F("Hoods.xlsx", "2026-08-19", L("hood system", "Customer|System|Nozzles|Links temp|Cylinder dated|Semi due", many(6, (i) => [C(i + 2), $.pick(["wet 3 gal", "wet 6 gal"]), $.int(4, 16), u($.pick([360, 450]), "F"), $.int(2009, 2023), i === 2 ? "TBD" : mon($.day(9, 12))]), { links: cust }));
      F("QB sales detail.xlsx", "2026-11-02", flat("invoices", w.sales(72, 15120), QBD, { sect: "who", section: true, sub: "Total", total: "TOTAL", sum: [8], above: [["", "Sentry Hill Fire Equipment"], ["", "Sales by Customer Detail"], ["", "January through October 2026"], ""] }));
      V("AR Aging.csv", "2026-11-02", flat("receivables", w.owed(), "Customer:who|Current:b0|1-30:b1|31-60:b2|61-90:b3|>90:b4|TOTAL:amt", { total: "TOTAL" }));
      V("bills.csv", "2026-11-02", flat("bills", w.bills(18), "Date:date|Num:num|Vendor:who|Item:item|Qty:qty|Cost Price:price|Amount:amt", { date: "mdY" }));
    }],
  ["Rootstock Hydro Supply", "hydroponics wholesaler", "Green Thumb Garden Co.|Basement Botanics LLC|Fallow Creek Farms|Indoor Acres, Inc.|Lettuce Works|The Grow Room Akers|Tomlin Nursery|Urban Sprout Co-op", "Nutrient A, 5 gal:84|Nutrient B, 5 gal:84|pH down, gal:19|Rockwool cube 4in, case:71|LED bar 320W:210|Net pot 3in, 100:16|Air pump 60L:48|Coco coir block 5kg:11", "Van Loon Substrates BV|Lumen Harbor Lighting|Ashgrove Chemical Inc.", "Rockwool pallet:1480|LED bar, case of 4:560|Nutrient concentrate tote:1890|Coir pallet:620|Net pots, gaylord:340", "Teo|Winnie|Abel",
    (w) => {
      const { $, F, V, C, I, M, S, P } = w, cans = many(8, (i) => `${$.pick(["QXRU", "ZVNU", "KWJU"])}${$.int(1000000, 9999999)}`);
      F("Containers.xlsx", "2026-11-01", L("container shipment", "Container|Supplier|What|Left port|ETA|Duty|Landed", cans.map((c, i) => [c, S(i % 2), M(i).n, mon($.day(8, 10)), i === 6 ? "TBD" : mon($.day(11, 12)), pc($.pick([0, 3.9, 25])), tick(i < 3)]), { links: { Supplier: "supplier", What: "item" } }));
      F("Van Loon sailing dates.xlsx", "2026-04-02", L("sailing ship vessel voyage", "Vessel|Sails|Arrives|Pallets", [["Noordster", "2026-05-04", "2026-06-05"], ["Waddenzee", "2026-06-05", "2026-07-06"], ["Zilvermeeuw", "2026-07-06", "2026-08-07"]].map((r) => [r[0], either(r[1]), either(r[2]), $.int(10, 22)]), { ask: true }));
      F("Expiry dates.xlsx", "2026-10-15", L("expiry batch lot", "Product|Batch|Made|Best by|Jugs|Pull?", many(11, (i) => redIf(i % 4 === 0, [I(i % 3).n, `${$.int(100, 999)}B`, d($.day(1, 9, 2025)), d($.day(1, 9, 2027)), $.int(3, 90), yn(i % 4 === 0)])), { links: { Product: "item" }, above: [["", "", "", "", "", red("colored = mark down now")]] }));
      F("Dealer list.xlsx", "2026-07-01", { Dealers: L("dealer account", "Acct|Dealer|Tier|Terms|Credit limit|Rep", many(8, (i) => [`00${310 + i}`, C(i), $.pick(["A", "B", "C"]), $.pick(["Net 30", "COD", "Net 15"]), usd($.int(1, 25) * 1000), P()]), { links: { Dealer: "customer", Tier: "tier" } }), Tiers: L("tier discount", "Tier|Discount|Buys per year at least", [["A", pc(30), usd(50000)], ["B", pc(22), usd(15000)], ["C", pc(15), "-"]]) });
      F("Pallet spots.xlsx", "2026-10-28", L("pallet location rack", "Spot|Product|Cases|Put away|By", many(18, (i) => [`${"ABC"[Math.floor(i / 6)]}-${i % 6 + 1}`, i % 7 === 6 ? "" : $.near(I().n), i % 7 === 6 ? "" : $.int(4, 60), i % 7 === 6 ? "" : d($.day(8, 10)), i % 7 === 6 ? "" : P()]), { links: { Product: "item" } }));
      F("RMAs.xlsx", "2026-10-30", L("rma return", "RMA|Date|Dealer|Product|Serial|Reason|Outcome", many(12, (i) => [id(501 + i), d($.day(5, 10)), $.near(C()), $.pick([I(4), I(6)]).n, `0${$.int(20000, 99999)}`, $.pick(["driver dead", "DOA", "noisy", "wrong item"]), $.pick(["credit", "swap", "?"])]), { links: { Dealer: "customer", Product: "item" } }));
      V("SalesOrders.csv", "2026-11-02", flat("invoices", w.sales(110, 70551), "InvoiceNumber:num|InvoiceDate:date|CustomerName:who|ItemCode:sku|ItemDescription:item|QuantityShipped:qty|UnitPrice:price|ExtensionAmt:amt", { date: "mdY" }));
      w.copy("SalesOrders (1).csv", "2026-11-02", "SalesOrders.csv");
      F("on hand.xlsx", "2026-10-31", flat("stock_count", w.stock(), "Item Code:sku|Description:item|Loc:loc|Qty On Hand:qty|Std Cost:price|Ext Value:amt", { total: "Total", above: ["ON HAND 10/31/26"] }));
      V("PO_open.csv", "2026-11-02", flat("purchase_orders", w.pos(12, 8800), "PONumber:num|Vendor:who|OrderDate:date|RequiredDate:due|ItemDescription:item|QtyOrdered:qty|QtyReceived:got|UnitCost:price|Extension:amt", { date: "mdY" }));
      F("AP invoices.xlsx", "2026-11-02", flat("bills", w.bills(24), "Vendor:who|Invoice Number:num|Invoice Date:date|Description:item|Qty:qty|Unit Cost:price|Total:amt"));
    }],
  ["Brackett Gasket & Die", "gasket cutter", "Halloran Pump Inc.|Mosswood Brewing|Eckhart Compressors LLC|Tri-County Transit|Dunsany Boiler Works|Pike Engine Rebuild|Ostara Foods|Calloway Hydraulics", "Flange ring 4in EPDM:1.85|Flange ring 6in EPDM:2.6|Full face 4in neoprene:3.4|Manway gasket 12x16:14|Head gasket, custom:22|Shim .010 brass:4.2|Cork cover gasket:2.15", "Umber Rubber Co.|Fibrelite Sheet LLC|Steelrule Die Works", "EPDM 1/8 sheet 36x36:41|Neoprene 1/8 sheet 36x36:33|Cork-nitrile 1/16 roll:118|Brass shim .010 coil:86|Steel rule die:140", "Verna|Kofi|Dale",
    (w) => {
      const { $, F, V, C, I, M, P } = w, dies = many(16, (i) => `${1400 + i * 7}`);
      F("DIE LIST.xlsx", "2026-10-19", L("die", "Die|Part|Customer|Cavities|Shelf|Last cut", dies.map((x, i) => [id(Number(x)), I(i).n, C(), $.pick([1, 1, 2, 4]), `${$.pick(["L", "R"])}${$.int(1, 20)}`, i % 6 === 5 ? "?" : mdy($.day(1, 10))]), { links: { Part: "item", ...cust } }));
      w.copy("DIE LIST old.xlsx", "2025-12-15", "DIE LIST.xlsx", 4);
      F("Material chart.xlsx", "2024-10-10", L("material", "Material|Durometer|Low temp|High temp|Oil|Steam|Potable", ["EPDM", "Neoprene", "Nitrile", "Silicone", "Cork-nitrile"].map((m) => [m, $.int(50, 75), u(-$.int(20, 60), "F"), u($.int(200, 450), "F"), yn($.yes(0.5)), yn($.yes(0.4)), yn($.yes(0.5))]), { top: "|Shore A|Range|^|Good with|^|^" }));
      F("Quote log.xlsx", "2026-11-03", L("quote", "Quote|Date|Customer|Part|Qty|Each|Won", many(20, (i) => [`Q${880 + i}`, d($.day(8, 10)), $.near(C()), I().n, $.pick([25, 100, 250, 1000]), usd($.dec(0.8, 24, 2)), i > 15 ? "" : yn($.yes(0.45))]), { links: { ...cust, Part: "item" }, gap: 10 }));
      F("Ring prices.xlsx", "2026-03-01", G("price ring", "Pipe size", ["10", "50", "100", "500"], ["1", "1-1/2", "2", "3", "4", "6"], (i, j) => cents((0.9 + i * 0.55) * (1 - j * 0.11)), { above: ["Flange rings 1/8 EPDM, price each", ["", "Quantity"]] }));
      F("Press log.xlsx", "2026-10-31", { ...Object.fromEntries(["Clicker", "Flatbed"].map((m) => [m, L("press run log", "Date|Die|Material|Hits|Scrap|Operator", many(12, () => [d($.day(10, 10)), id(Number($.pick(dies))), M($.int(0, 3)).n, $.int(20, 900), $.int(0, 30), P()]), { links: { Die: "die", Material: "item" }, total: "Total", sum: [3, 4] })])), notes: N("Flatbed: 40 ton. Clicker: 25 ton.", "Write the die number, not the part!") });
      F("drawings.xlsx", "2026-09-06", L("drawing print", "Drawing|Rev|Customer|Got it|Signed copy", many(9, (i) => [`BG-${two(i + 1)}`, $.pick(["A", "B", "C"]), C(i), long($.day(1, 9)), yesno($.yes(0.7))]), { links: cust }));
      F("Invoice detail.xlsx", "2026-11-03", flat("invoices", w.sales(66, 41200), "Customer:who|Inv #:num|Inv Date:date|Part:item|Qty:qty|Price Ea:price|Ext:amt", { sect: "who", sub: "Total", gap: "group", total: "Grand Total" }));
      V("bills_q1_q3.csv", "2026-10-06", flat("bills", w.bills(25), "Vendor:who|Bill:num|Dated:date|Item:item|Qty:qty|Each:price|Amount:amt", { date: "mon" }));
      V("count.csv", "2026-10-31", flat("stock_count", w.stock(), "Part:item|Bin:loc|Count:qty"));
    }],
  ["Stitchery Row Uniforms", "uniform embroiderer", "Delacroix Plumbing LLC|Northside EMS|Bistro Vert|Kane Roofing Co.|Hollybrook Vet Clinic|Summit Security, Inc.|Pomona High Band|Arbor Lawn Care", "Polo, left chest logo:24|Work shirt, name & logo:31|Cap, front logo:17.5|Jacket, full back:78|Apron, logo:19|Digitizing:45|Name patch:6", "Threadbare Wholesale|Capline Imports LLC|Bobbin & Backing", "Polo blank:9.4|Work shirt blank:13.2|Cap blank:4.1|Cutaway backing, roll:36|Poly thread, cone:5.6|Apron blank:6.8", "Yolanda|Sam|Trudy",
    (w) => {
      const { $, F, V, C, I, M, P } = w, designs = many(12, (i) => [`${C(i).split(" ")[0].toLowerCase()}${i + 1}.dst`, C(i), $.int(28, 480) * 100, $.int(1, 7), $.pick(["left chest", "cap", "full back"]), d($.day(1, 9))]), heads = ["Tajiri 6-head", "Barrow single", "Old Faithful 4-head"];
      F("Designs.xlsx", "2026-10-23", L("design logo", "File|Customer|Stitches|Colors|Goes on|Approved", designs, { links: cust }));
      F("thread chart.xlsx", "2025-08-08", L("thread color", "No.|Color|Cones|Reorder at", ["Navy", "Royal", "Scarlet", "Gold", "White", "Black", "Kelly"].map((c, i) => [`0${117 + i * 14}`, c, $.int(0, 14), 3]), {}));
      F("JOB BOARD.xlsx", "2026-11-04", L("job order", "Customer|Design|Garment|Pcs|Machine|Due|Status", many(15, (i) => { const g = $.pick(designs); return redIf(i % 5 === 2, [g[1], g[0], $.pick(["polo", "cap", "jacket", "apron"]), $.int(4, 144), i % 7 === 6 ? "TBD" : $.pick(heads), d($.day(11, 11)), $.pick(["waiting on blanks", "hooping", "running", "trim", "ready"])]); }), { links: { ...cust, Design: "design", Machine: "machine" }, notes: { 0: red("orange = rush") } }));
      F("Machines.xlsx", "2026-07-11", L("machine embroidery", "Machine|Heads|Needles|Oiled|Hours", heads.map((h, i) => [h, [6, 1, 4][i], [15, 12, 9][i], d($.day(6, 7)), $.int(900, 14000)])));
      F("Kane Roofing sizes.xlsx", "2026-09-02", L("employee size name", "Employee|Shirt|Cap|Name on patch|Qty", ["R. Dabney", "Luis Ocampo", "T. Wirth", "Mo Haddad", "J. Pruitt", "Cy Lang"].map((n, i) => [n, $.pick(["M", "L", "XL", "2XL"]), $.pick(["S/M", "L/XL"]), n.split(" ")[1], $.int(2, 5)]), { above: ["Kane Roofing Co. - crew sizes", "from Barb, 9/2", ""], total: "Total", sum: [4] }));
      F("price breaks.xlsx", "2026-01-10", G("price", "Stitches", ["12", "24", "72", "144"], ["5000", "8000", "12000", "20000"], (i, j) => (i === 3 && j === 3 ? "call" : usd(cents(5.5 + i * 2.1 - j * 0.85)))));
      F("spoiled.xlsx", "2026-10-20", L("spoiled damage garment", "Date|Customer|Garment|Pcs|Why|Replaced by us", many(8, () => [mdy($.day(6, 10)), $.near(C()), M($.int(0, 2)).n, $.int(1, 4), $.pick(["needle hole", "wrong thread", "puckered"]), yn($.yes(0.8))]), { links: { ...cust, Garment: "item" } }));
      F("Sales by Customer Detail.xlsx", "2026-11-04", { Sheet1: flat("invoices", w.sales(60, 5210), QBO, { sect: "who", section: true, sub: "Total for", total: "TOTAL", money: true, above: qbTop(w, "Sales by Customer Detail", "January 1 - October 31, 2026") }) });
      V("Transactions.csv", "2026-11-04", flat("statement", w.bank(40), "Transaction Date:date|Description:what|Amount:amt|Balance:bal", { date: "mdY" }));
      V("blanks bills.csv", "2026-10-31", flat("bills", w.bills(28), "Vendor:who|Invoice:num|Date:date|Style:item|Pcs:qty|Each:price|Total:amt", { money: true }));
    }],
  ["Goodnight Bedding Works", "mattress maker", "Lowell Furniture Inc.|Camp Tamarack|The Quiet Inn|Sleep Barn LLC|Harcourt College Housing|Fjord Home|Alma & Reed Interiors|Seabright Rentals", "Twin firm:310|Full plush:420|Queen plush:510|Queen latex:890|King firm:640|Box foundation queen:165|Camp bunk pad:88|RV short queen:465", "Coilworks Spring Co.|Pontoon Foam LLC|Marl Mills Ticking", "Queen coil unit:71|Twin coil unit:42|HR foam 2in, sheet:19.5|Latex core queen:240|Damask ticking, yd:6.4|FR barrier, yd:2.2|Tape edge, roll:15", "Hester|Bram|Oneida",
    (w) => {
      const { $, F, V, C, I, M, S, P } = w, layers = [[2, 0, 1], [2, 2, 2], [2, 5, 4], [3, 3, 1], [3, 5, 4], [0, 1, 1], [0, 2, 1], [0, 5, 3]];
      F("Build specs.xlsx", "2026-06-25", L("spec build layer material", "Model|Layer|Material|Qty|Unit", layers.map(([i, m, q], k) => [I(i).n, layers.slice(0, k).filter((x) => x[0] === i).length + 1, M(m).n, q, m > 3 ? "yd" : "ea"]), { merge: [0], links: { Model: "item", Material: "item" } }));
      F("Trial returns.xlsx", "2026-10-30", L("return trial", "Returned|Store|Model|Nights|Reason|Refund|Resold as", many(13, (i) => redIf(i % 6 === 4, [d($.day(4, 10)), $.near(C()), I().n, $.int(9, 100), $.pick(["too firm", "too soft", "smell", "sag"]), usd($.cash(80, 640)), $.pick(["donated", "scrap", "refurb"])])), { ask: true, links: { Store: "customer", Model: "item" }, total: "Total", sum: [5] }));
      F("burn tests.xlsx", "2026-02-27", L("burn test flammability", "Prototype|Lab|Test date|Peak kW|Total MJ|Passed|Report", many(7, (i) => [`GN-${two(i + 1)}`, $.pick(["Cinder Labs", "Westmark Testing"]), dmy(i ? $.day(1, 12, 2025) : "2025-06-19"), $.int(40, 210), $.dec(3, 16), yn($.yes(0.85)), `0${$.int(3000, 9000)}`]), { under: ["Labs write the day first"] }));
      F("Deliveries Nov.xlsx", "2026-11-01", L("delivery", "Date|Truck|Deliver to|Pieces|Old set out?|Window", many(10, (i) => [d(`2026-11-${two(3 + Math.floor(i / 3))}`), $.pick(["box truck", "van"]), C(i), $.int(1, 40), yesno($.yes(0.4)), $.pick(["8-10", "10-12", "1-4"])]), { by: 0, gap: "group", links: { "Deliver to": "customer" } }));
      F("panel cuts.xlsx", "2025-10-14", L("cut panel size", "Size|Panel W|Panel L|Border|Zip", [["Twin", 38, 75], ["Full", 53, 75], ["Queen", 60, 80], ["King", 76, 80], ["Short queen", 60, 75]].map((r) => [r[0], u(r[1] + 2, "in"), u(r[2] + 2, "in"), u(2 * (r[1] + r[2]) + 4, "in"), tick($.yes(0.5))]), { above: ["finished + 2 for seam"] }));
      F("Daily build.xlsx", "2026-10-31", (() => { const t = { Sept: 9, Oct: 10 }, o = {}; for (const m in t) o[m] = L("production built daily", "Date|Model|Built|Seconds|Closer", many(14, (i) => [d(`2026-${two(t[m])}-${two(i + 1)}`), I().n, $.int(4, 30), $.int(0, 2), P()]), { links: { Model: "item" }, total: "Total", sum: [2, 3] }); o["By model"] = pivot(o.Oct, 1, 2); return o; })());
      F("Sales Journal.xlsx", "2026-11-02", flat("invoices", w.sales(58, 12020), "Date:date|Invoice/CM #:num|Customer Name:who|Item ID:sku|Line Description:item|Qty:qty|Unit Price:price|Amount:amt", { above: [w.name, "Sales Journal", "For the Period From Jan 1, 2026 to Oct 31, 2026", ""], total: "Total" }));
      V("purchase journal.csv", "2026-11-02", flat("bills", w.bills(27), "Date:date|Vendor Name:who|Invoice #:num|Line Description:item|Qty:qty|Unit Price:price|Amount:amt", { date: "mdy" }));
      F("Count.xlsx", "2026-09-30", flat("stock_count", w.stock(), "Model:item|Where:loc|Floor count:qty|Cost:price|Value:amt", { money: true }));
      w.copy("Copy of Build specs.xlsx", "2026-06-25", "Build specs.xlsx");
    }],
  ["Prairie Junction Grain", "grain elevator", "Voss Farms|K & L Haugen|Dry Fork Ranch LLC|Rudy Stensland|Four Mile Colony|Petra Oyen Farms|Badger Hill Ag Inc.|Milo Tran", "Yellow corn:4.1|Soybeans:10.2|Hard red wheat:5.6|Oats:3.3", "Lakehead Propane|Bin Doctor Service|Agristeel Parts Inc", "Propane, 1000 gal:1720|Fumigant tablets, flask:64|Aeration fan belt:38|Bucket elevator cups, 50:212|Moisture tester service:145", "Arlen|Jody|Skip",
    (w) => {
      const { $, F, V, C, I, M, P } = w, bins = many(9, (i) => `Bin ${i + 1}`), grain = ["Corn", "Beans", "Wheat"], tix = (m) => L("ticket load scale", "Ticket|Date|Grower|Grain|Gross|Tare|Net lb|Moist|Test wt|To bin", many(18, (i) => { const g = $.int(700, 800) * 100, t = $.int(260, 290) * 100; return [`0${m}${two(i + 1)}7`, d($.day(m, m)), $.yes(0.9) ? C() : $.near(C()), $.pick(grain), g, t, g - t, pc($.dec(12, 21)), $.dec(52, 61), $.pick(bins)]; }), { links: { Grower: "customer", "To bin": "bin" }, total: "Total", sum: [6] });
      F("Scale tickets.xlsx", "2026-10-31", { Sep: tix(9), Oct: tix(10) });
      F("BINS.xlsx", "2026-10-30", L("bin", "Bin|Holds|Grain|Bushels in|Fan|Last checked", bins.map((b, i) => redIf(i === 2 || i === 6, [b, u($.int(4, 60) * 1000, "bu"), i === 7 ? "" : $.pick(grain), i === 7 ? 0 : $.int(2, 50) * 1000, $.pick(["on", "off"]), mdy($.day(10, 10))])), { total: "Total", sum: [3], under: [[red("hot spot, turn it")]] }));
      F("Moisture discounts.xlsx", "2026-08-30", G("discount moisture", "Moisture", ["Corn", "Beans", "Wheat"], ["14", "15", "16", "17", "18"], (i, j) => cents(0.02 + i * 0.045 + j * 0.03), { above: ["Discount per bushel, 2026 crop", ""] }));
      F("Contracts.xlsx", "2026-10-22", L("contract", "Contract|Grower|Grain|Bushels|Price|Basis|Deliver by|Delivered", many(13, (i) => { const b = $.int(1, 20) * 1000; return [`C-26${two(i + 1)}`, C(i), $.pick(grain), b, i === 8 ? "TBD" : usd($.dec(3.8, 11, 2)), $.dec(-0.6, 0.1, 2), d($.day(11, 12)), Math.min(b, $.int(0, 18) * 1000)]; }), { links: { Grower: "customer" } }));
      F("temp cables.xlsx", "2026-10-28", L("temperature cable reading", "Bin|Read|Top|Middle|Bottom", many(12, (i) => [bins[i % 9], mdy($.day(10, 10)), u($.int(48, 88), "F"), u($.int(48, 78), "F"), u($.int(46, 70), "F")]), { top: "||Cable|^|^", links: { Bin: "bin" } }));
      F("Fumigation.xlsx", "2026-07-19", L("fumigation", "Bin|Sealed|Aired|Tablets|Applicator|Lic no", many(6, () => [$.pick(bins), d($.day(5, 6)), d($.day(7, 7)), $.int(40, 400), P(), `00${$.int(4000, 4999)}`]), { links: { Bin: "bin" } }));
      F("railcars.xlsx", "2026-10-25", L("railcar car", "Car|Spotted|Loaded|Grain|Bushels|Seal|Grade", many(9, (i) => [`PJGX ${$.int(100000, 999999)}`, d($.day(9, 9)), i > 6 ? "" : d($.day(10, 10)), $.pick(grain), i > 6 ? "" : $.int(3300, 3700), i > 6 ? "" : `0${$.int(88000, 88999)}`, $.pick(["US 1", "US 2", "?"])]), { above: ["Cars, fall 2026"] }));
      V("who owes storage.csv", "2026-11-01", flat("receivables", w.owed(), "Account:who|Current:b0|Over 30:b1|Over 60:b2|Over 90:b3|Over 120:b4|Balance Due:amt", { total: "Total" }));
      V("elevator checking.csv", "2026-11-02", flat("statement", w.bank(36, 9, 10), "Date:date|Memo:what|Amount:amt|Balance:bal", { date: "iso" }));
      F("Bills to pay.xlsx", "2026-10-31", flat("bills", w.bills(18), "From:who|Inv:num|Dated:date|Due:due|For:item|Qty:qty|Each:price|Amount:amt", { money: true, total: "Total" }));
    }],
  ["Longline Fence Supply", "chain-link fence supplier", "Metro Parks Dept.|Bixby Builders LLC|Ajax Self Storage|Sorrel Kennels|Newell Contracting, Inc.|Eastfield Little League|Tri-Point Solar|Hank Mobley Fence Co.", "Fabric 6ft 9ga galv, 50 ft roll:148|Fabric 4ft 11ga galv, 50 ft roll:82|Line post 2in x 8ft:16.4|Terminal post 2-1/2 x 8ft:27|Top rail 1-3/8 x 21ft:21|Walk gate 4x6:118|Drive gate 12x6:365|Tension band 2-1/2:0.62", "Tri-Rivers Wire Mill|Galvan Tube & Pipe Co.|Latchworks LLC", "9ga wire, coil:890|11ga wire, coil:760|2in SS20 tube, bundle:645|Gate hinges, box:52|Fork latches, box:47|Concrete mix, pallet:268", "Boyd|Celia|Ty",
    (w) => {
      const { $, F, V, C, I, M, P } = w;
      V("sales lines.csv", "2026-11-03", flat("invoices", w.sales(85, 20655), "Inv No:num|Date:date|Customer:who|Item:item|Qty:qty|Price:price|Ext Price:amt", { date: "mdy", money: true }));
      F("Gate builds.xlsx", "2026-10-31", L("gate", "Gate|Customer|W x H|Swing|Frame|Weld by|Need|Galv back", many(12, (i) => [`G${640 + i}`, C(), `${$.pick([4, 5, 12, 16])}x${$.pick([4, 6, 8])}`, $.pick(["in", "out", "slide"]), $.pick(["1-5/8", "2"]), P(), i === 4 ? "?" : mdy($.day(11, 11)), tick($.yes(0.5))]), { links: cust }));
      F("rental panels.xlsx", "2026-10-28", L("rental panel", "Site|Customer|Panels|Stands|Out|Back|Monthly", many(9, (i) => { const n = $.int(8, 120); return [`${$.int(100, 999)} ${$.pick(["Quarry", "Union", "Fifth"])} St`, $.near(C(i)), n, n + 1, d($.day(3, 9)), i % 3 === 0 ? d($.day(10, 10)) : "", usd(cents(n * 4.5))]; }), { links: cust, total: "Total", sum: [2, 3, 6] }));
      F("Install crews.xlsx", "2026-11-02", L("crew install schedule", "Crew|Day|Job|Customer|Feet|Holes dug", many(12, (i) => [["Crew 1", "Crew 2", "Crew 3"][Math.floor(i / 4)], ["Mon", "Tue", "Wed", "Thu"][i % 4], `J${$.int(300, 390)}`, C(), u($.int(6, 60) * 10, "ft"), yn($.yes(0.5))]), { merge: [0], links: cust, above: ["Week of Nov 2", ""] }));
      F("Fence price per foot.xlsx", "2026-04-01", { Installed: G("price", "Height", ["under 100 ft", "100-499 ft", "500 ft up"], ["4 ft", "5 ft", "6 ft", "8 ft"], (i, j) => usd(cents(17 + i * 4.25 - j * 1.6))), "Material only": G("price", "Height", ["under 100 ft", "100-499 ft", "500 ft up"], ["4 ft", "5 ft", "6 ft", "8 ft"], (i, j) => usd(cents(8 + i * 2.1 - j * 0.7))) });
      F("Estimates 2026.xlsx", "2026-11-01", L("estimate bid", "No.|Date|Customer|Feet|Gates|Bid|Status", many(18, (i) => [id(1400 + i), d($.day(6, 10)), $.near(C()), $.int(5, 90) * 10, $.int(0, 4), usd($.int(12, 260) * 100), $.pick(["won", "lost", "open"])]), { links: cust, by: null }));
      F("weaver settings.xlsx", "2025-05-19", L("weaver machine setting", "Fabric|Mesh|Gauge|Blade|Speed", many(4, (i) => [["6ft 9ga", "4ft 11ga", "5ft 11ga", "8ft 9ga"][i], $.pick(["2", "2-1/4"]), [9, 11, 11, 9][i], `B${$.int(1, 5)}`, u($.int(30, 70), "rpm")]), { notes: { 0: "slow it down when the coil is cold" } }));
      F("AR 11-3.xlsx", "2026-11-03", flat("receivables", w.owed(), AGING, { money: true, total: "TOTAL" }));
      F("Yard count.xlsx", "2026-09-30", flat("stock_count", w.stock(), "Item:item|Yard spot:loc|Count:qty|Cost:price|Value:amt", { total: "Total" }));
      V("mill_bills.csv", "2026-10-31", flat("bills", w.bills(23), "Vendor:who|Inv No:num|Inv Date:date|Item:item|Qty:qty|Cost:price|Ext Cost:amt", { date: "mdy" }));
      w.copy("Estimates 2026 (backup).xlsx", "2026-09-15", "Estimates 2026.xlsx", 6);
    }],
  ["Clearwater Lens Lab", "lens lab", "Dr. Amara Eye Care|Spectacle Shoppe LLC|Visionary Optical Inc.|Old Town Opticians|Hillcrest Eye Group|Pupil & Frame|Bayou Family Eyecare|Lumiere Optique", "SV poly, pair:24|SV 1.67, pair:58|Progressive poly, pair:92|Bifocal FT28, pair:46|AR coat:28|Tint, solid:9|Edge & mount:12", "Norrland Lens Blanks|Coatech Supply LLC|Polish & Pad Co.", "Poly blank, base 4:3.9|Poly blank, base 6:3.9|1.67 blank:11.8|AR slug, tray:260|Fining pads, 500:48|Alloy, 10 lb:135", "Ling|Everett|Noor",
    (w) => {
      const { $, F, V, C, I, M, P } = w, trays = many(24, (i) => `${4000 + i * 3}`);
      F("Jobs today.xlsx", "2026-11-04", L("job tray", "Tray|Account|Lens|R sph|L sph|PD|In|Due|At", trays.slice(0, 16).map((t, i) => [id(Number(t)), C(i), I(i % 4).n, $.int(-24, 12) / 4, $.int(-24, 12) / 4, u($.int(56, 70), "mm"), d("2026-11-03"), i === 6 ? "TBD" : d($.pick(["2026-11-05", "2026-11-06"])), $.pick(["generator", "polish", "coating", "edging", "hold"])]), { links: { Account: "customer", Lens: "item" }, notes: { 3: "frame is scratched already, told them" } }));
      F("Remakes.xlsx", "2026-10-31", { Remakes: L("remake redo", "Date|Tray|Account|Lens|Reason|Our fault|Cost", many(14, () => [mdy($.day(9, 10)), id(Number($.pick(trays))), C(), I($.int(0, 3)).n, $.pick(["wrong PD", "scratch", "Rx change", "AR crazing"]), yn($.yes(0.5)), usd($.dec(4, 40, 2))]), { links: { Tray: "job", Account: "customer", Lens: "item" }, total: "Total", sum: [6] }), Totals: N(["Our fault", "about half"], ["Goal", "under 3%"]) });
      F("lap tools.xlsx", "2026-04-04", L("tool lap", "Tool|Base|Cross|Checked|True", many(12, (i) => struckIf(i === 7, [`T${i + 1}`, $.int(2, 9), $.int(2, 11), d($.day(1, 4)), yn($.yes(0.85))])), { under: ["crossed out = thrown away"] }));
      F("AR chamber runs.xlsx", "2026-10-30", L("coating run chamber", "Run|Date|Pairs|Vacuum|Minutes|Crosshatch|Operator", many(15, (i) => [id(770 + i), d($.day(10, 10)), $.int(12, 48), $.pick(["2.0E-5", "3.1E-5"]), $.int(38, 61), $.pick(["pass", "pass", "fail"]), P()])));
      V("frame_trace.csv", "2026-10-12", L("frame", "frame,A,B,DBL,ED,brand,tray".replaceAll(",", "|"), many(10, (i) => [`FT${two(i + 1)}`, $.int(44, 58), $.int(28, 46), $.int(14, 21), $.int(46, 62), $.pick(["Arlo", "Zinnia", "Mono"]), id(Number(trays[i]))]), { links: { tray: "job" } }));
      F("Accounts.xlsx", "2026-08-21", L("account", "Acct|Practice|Ships by|Tracing|Discount|Since", many(8, (i) => [`0${501 + i}`, C(i), $.pick(["courier", "ground"]), yesno($.yes(0.6)), i % 4 === 3 ? "-" : pc($.pick([5, 8, 12])), $.int(1999, 2025)]), { links: { Practice: "customer" } }));
      F("Equipment.xlsx", "2026-03-12", L("equipment machine", "Machine|Bought|Lease per month|Lease ends|Serviced by", ["Generator", "Cylinder polisher", "Edger 1", "Edger 2", "AR chamber"].map((m, i) => [m, $.int(2008, 2024), i % 2 ? usd($.int(3, 19) * 100) : "N/A", i % 2 ? d($.day(1, 12, 2028)) : "N/A", $.pick(["factory", "Everett"])]), { total: "Total", sum: [2] }));
      F("SalesByCustomerDetail.xlsx", "2026-11-04", { "Sales by Customer Detail": flat("invoices", w.sales(88, 90120), QBO, { sect: "who", section: true, sub: "Total for", total: "TOTAL", above: qbTop(w, "Sales by Customer Detail", "Year to date") }) });
      V("lab_bills.csv", "2026-10-31", flat("bills", w.bills(26), "Supplier Name:who|Document:num|Doc Date:date|Product:item|Qty:qty|Net Price:price|Line Net:amt", { date: "iso" }));
      F("blanks count.xlsx", "2026-10-31", flat("stock_count", w.stock(), "Code:sku|Product:item|Drawer:loc|Counted:qty", { gap: 4 }));
    }],
  ["Rosewindow Glass Studio", "stained glass studio", "Church of the Good Shepherd|Trinity Lutheran|Hask & Morrow Architects LLC|Temple Beth Ora|Gwendolyn Pruett|Marigold House Museum|Vane Brewing Co.|Holy Cross Abbey", "Releading, sq ft:145|New window, sq ft:310|Painted replacement piece:85|Storm glazing, sq ft:42|Support bar:38|Site survey:350|Lamp repair:120", "Ansbach Antique Glass|Leadline Came Co.|Kilnhouse Supply Inc", "Antique ruby, sheet:96|Cathedral amber, sheet:31|Lead came 3/16, box:118|Solder 60/40, lb:17|Trace paint, jar:22|Kiln paper, roll:29", "Agnes|Rufus|Dmitri",
    (w) => {
      const { $, F, V, C, I, M, S, P } = w, wins = many(13, (i) => ({ n: `W${i + 1}`, c: C(Math.floor(i / 2)), s: $.pick(["Nativity", "Good Samaritan", "Lily", "St. Francis", "Geometric", "Vine border"]) }));
      F("Windows.xlsx", "2026-10-27", L("window panel", "Window|Belongs to|Subject|Size in|Sq ft|Removed|Bench|Goes back", wins.map((x, i) => { const a = $.int(18, 40), b = $.int(40, 96); return [x.n, x.c, x.s, `${a}x${b}`, Math.round(a * b / 14.4) / 10, mon($.day(2, 8)), $.pick(["1", "2", "crate"]), i % 5 === 4 ? "TBD" : mon($.day(1, 6, 2027))]; }), { links: { "Belongs to": "customer" }, above: ["Windows in our care", "insured through 12/31/26", ""] }));
      F("Glass rack.xlsx", "2026-09-12", L("glass sheet", "Slot|Glass|From|Color|Sheets|Match for", many(14, (i) => [id(i + 1), M(i % 2).n, S(0), $.pick(["ruby", "amber", "cobalt", "moss", "opal"]), $.dec(0.5, 8), $.yes(0.3) ? $.pick(wins).n : ""]), { links: { Glass: "item", From: "supplier", "Match for": "window" } }));
      F("Kiln log.xlsx", "2026-10-30", L("kiln firing", "Fired|Kiln|Window|Pieces|Cone temp|Hold|Cracked", many(16, () => [d($.day(8, 10)), $.pick(["big", "test"]), $.pick(wins).n, $.int(1, 24), u($.int(1180, 1260), "F"), u($.int(5, 20), "min"), $.int(0, 2)]), { top: "|||Load|Firing|^|After", links: { Window: "window" }, total: "Total", sum: [3, 6] }));
      F("Hours by window.xlsx", "2026-10-31", (() => { const h = L("hours time", "Date|Who|Window|Task|Hours", many(26, () => [mdy($.day(9, 10)), P(), $.pick(wins).n, $.pick(["dismantle", "clean", "paint", "lead up", "putty"]), $.dec(0.5, 8)]), { links: { Window: "window" }, total: "Total", sum: [4] }); return { Hours: h, "By window": pivot(h, 2, 4) }; })());
      F("scaffold & ladders.xlsx", "2026-06-06", L("scaffold ladder", "Gear|Checked|Good|Where now", many(7, (i) => [`${$.pick(["frame", "plank", "ladder 24 ft"])} ${i + 1}`, d($.day(4, 6)), yn(i !== 4), i % 3 === 0 ? $.near(C()) : "shop"])));
      F("Proposals.xlsx", "2026-10-09", L("proposal", "Proposal|Client|Scope|Amount|Sent|Vestry votes|Odds", many(9, (i) => [`26-0${i + 1}`, C(i), $.pick(["relead 4 windows", "survey only", "storm glazing", "new east window"]), usd($.int(3, 480) * 100), long($.day(3, 9)), i % 3 === 1 ? "N/A" : long($.day(11, 12)), pc($.pick([25, 50, 75, 90]))]), { links: { Client: "customer" }, total: "Total", sum: [3] }));
      F("lead tests.xlsx", "2026-07-30", L("lead blood test", "Name|Drawn|ug/dL|Limit|Retest", many(6, (i) => [P(i), d(i < 3 ? "2026-01-20" : "2026-07-21"), $.dec(2, 14), 20, d($.day(1, 7, 2027))])));
      V("invoices to date.csv", "2026-11-01", flat("invoices", w.sales(42, 2610), "Invoice #:num|Issued:date|Client:who|Line:item|Qty:qty|Rate:price|Amount:amt", { date: "long" }));
      F("supplier bills.xlsx", "2026-10-31", flat("bills", w.bills(20), "Supplier:who|Bill no:num|Date:date|What:item|Qty:qty|Each:price|Amount:amt", { by: null, total: "Total" }));
    }],
];

export function examShops(n = 20, seed = 1) {
  return many(n, (i) => build(SHOPS[i % SHOPS.length], `${seed}.${Math.floor(i / SHOPS.length)}`, ALSO[i % SHOPS.length]));
}

// ------------------------------------------------------------------ the check: reads the laid-out boxes again, knowing only the truth
function csvRows(text) {
  const rows = [[]]; let s = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { s += '"'; i++; } else if (c === '"') q = false; else s += c; }
    else if (c === '"') q = true; else if (c === ",") { rows.at(-1).push(s); s = ""; } else if (c === "\n") { rows.at(-1).push(s); s = ""; rows.push([]); } else if (c !== "\r") s += c;
  }
  rows.pop();
  return rows;
}
const figure = (c) => { const v = bare(c); if (typeof v === "number") return v; if (v && typeof v === "object") return v.money ?? v.percent ?? NaN; const m = String(v ?? "").replace(/[$,]/g, "").match(/^-?\d*\.?\d+/); return m ? Number(m[0]) : NaN; };
function days(c) {
  const v = bare(c); if (v?.day) return [v.day];
  const s = String(v ?? ""), iso = (y, m, n) => `${y < 100 ? 2000 + Number(y) : y}-${two(m)}-${two(n)}`; let m;
  if (/^\d{4}-\d\d-\d\d$/.test(s)) return [s];
  if ((m = s.match(/^(\d+)\/(\d+)\/(\d+)$/))) return [iso(m[3], m[1], m[2]), iso(m[3], m[2], m[1])];
  if ((m = s.match(/^([A-Z][a-z]{2}) (\d+), (\d{4})$/))) return [iso(m[3], MON.indexOf(m[1]) + 1, m[2])];
  if ((m = s.match(/^(\d+)-([A-Z][a-z]{2})-(\d+)$/))) return [iso(m[3], MON.indexOf(m[2]) + 1, m[1])];
  return [];
}
function stands(cell, is) {
  const v = bare(cell), s = v == null ? "" : typeof v === "object" ? null : String(v);
  if (is === null) return s !== null && NOTHING.test(s);
  if (is === true) return /^(x|y|yes)$/i.test(s); if (is === false) return /^(n|no)$/i.test(s);
  if (typeof is === "number") return figure(cell) === is;
  if (is.unread) return s === is.unread;
  if (is.either) return days(cell).sort().join() === [...is.either].sort().join();
  return s === is || (/^\d{4}-\d\d-\d\d$/.test(is) && days(cell).includes(is));
}
export function check(shop) {
  const wrong = [], n = { files: shop.files.length, tables: shop.truth.length, lines: 0, boxes: 0 }, bad = (t, words) => wrong.push(`${shop.name} / ${t.file} / ${t.tab ?? "csv"}: ${words}`);
  const nouns = new Map();
  for (const t of shop.truth) if (t.what === "own") for (const x of t.noun) nouns.set(x, [...(nouns.get(x) ?? []), t]);
  for (const f of shop.files) for (const s of f.sheets ?? [{ name: null }]) if (!shop.truth.some((t) => t.file === f.name && t.tab === s.name)) bad({ file: f.name, tab: s.name }, "no truth for it");
  if (new Set(shop.files.map((f) => f.name)).size !== shop.files.length) bad({ file: "-" }, "two files of one name");
  for (const t of shop.truth) {
    const f = shop.files.find((x) => x.name === t.file), sheet = f?.csv != null ? { rows: csvRows(f.csv) } : f?.sheets.find((s) => s.name === t.tab);
    if (!sheet) { bad(t, "no such file or tab"); continue; }
    if (t.what === "nothing") continue;
    if (t.what === "copy" && !shop.files.some((x) => x.name === t.of && x.at >= f.at)) bad(t, `no newer ${t.of}`);
    const at = (l, c) => { for (const m of sheet.merges ?? []) { const [, a, b, x, y] = m.match(/^([A-Z])(\d+):([A-Z])(\d+)$/), k = c + 65; if (l >= +b && l <= +y && k >= a.charCodeAt(0) && k <= x.charCodeAt(0)) return sheet.rows[+b - 1]?.[a.charCodeAt(0) - 65]; } return sheet.rows[l - 1]?.[c]; };
    // the line where the headings stand, on one row or on two
    let cols = null, line = 0;
    for (let l = 1; l <= sheet.rows.length && !cols; l++) for (const both of [false, true]) {
      if (cols) break;
      const row = many(26, (c) => c).map((c) => [c, `${both ? at(l - 1, c) ?? "" : ""} ${bare(at(l, c)) ?? ""}`.trim()]).filter(([, w]) => w);
      for (let k = 0; k + t.headings.length <= row.length && !cols; k++) if (t.headings.every((h, j) => row[k + j][1] === h)) { cols = Object.fromEntries(t.headings.map((h, j) => [h, row[k + j][0]])); line = l; }
    }
    if (!cols) { bad(t, `headings not found: ${t.headings.join(" | ")}`); continue; }
    if (new Set(t.headings).size !== t.headings.length) bad(t, "a heading twice");
    if (t.what === "own") {
      for (const l of t.lines) {
        n.lines++;
        if (l.at <= line) bad(t, `line ${l.at} is above the headings`);
        if (t.grid) { n.boxes++; if (String(bare(at(l.at, cols[t.headings[0]]))) !== l.cells.side || !(l.cells.top in cols) || !stands(at(l.at, cols[l.cells.top]), l.cells.box)) bad(t, `line ${l.at} grid ${JSON.stringify(l.cells)}`); continue; }
        if (Object.keys(l.cells).join("|") !== t.headings.join("|")) bad(t, `line ${l.at} has other headings`);
        for (const [h, is] of Object.entries(l.cells)) { n.boxes++; if (!stands(at(l.at, cols[h]), is)) bad(t, `line ${l.at} ${h}: ${JSON.stringify(is)} but ${JSON.stringify(at(l.at, cols[h]))}`); }
      }
      for (const [h, to] of Object.entries(t.links)) {
        if (!t.headings.includes(h)) bad(t, `link from no heading ${h}`);
        if (/^(customer|item|supplier)$/.test(to)) continue;
        const mine = new Set(t.lines.map((l) => l.cells[h]).filter((x) => typeof x === "string")), there = (nouns.get(to) ?? []).filter((o) => o !== t).flatMap((o) => (o.lines ?? []).flatMap((l) => Object.values(l.cells)));
        if (![...mine].some((x) => there.includes(x))) bad(t, `link ${h} names no ${to}`);
      }
    } else if (t.what !== "copy") {
      const x = EXTRA.get(t);
      n.lines += t.lines_n; n.boxes++;
      if (x.at.length !== t.lines_n) bad(t, "lines_n");
      if (t.total != null && Math.abs(x.at.reduce((s, l) => s + figure(at(l, x.amount)), 0) - t.total) > 0.005) bad(t, "total");
    }
  }
  for (const f of shop.files) if (!bytesOf(f).bytes.length) bad({ file: f.name }, "no bytes");
  return { wrong, n };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const shops = [...examShops(20, 1), ...examShops(20, 2)], sum = {}, what = {}, wrong = [];
  for (const s of shops) { const r = check(s); wrong.push(...r.wrong); for (const k in r.n) sum[k] = (sum[k] ?? 0) + r.n[k]; for (const t of s.truth) { what[t.what] = (what[t.what] ?? 0) + 1; for (const k of ["grid", "ask", "hidden"]) if (t[k]) what[k] = (what[k] ?? 0) + 1; } }
  const same = JSON.stringify(examShops(20, 1)) === JSON.stringify(shops.slice(0, 20)), sizes = shops.map((s) => s.files.length);
  console.log(`${shops.length} shops, ${Math.min(...sizes)} to ${Math.max(...sizes)} files each; the same again from the same seed: ${same}`);
  console.log(sum); console.log(what);
  console.log(wrong.length ? `${wrong.length} WRONG\n${wrong.slice(0, 40).join("\n")}` : "every truth line stands in its file");
  if (wrong.length || !same) process.exitCode = 1;
}
