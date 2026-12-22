/**
 * The picture beside each thing the owner's books don't say (lib/unseen.js), made of their own lines and nothing else.
 *
 * Hagen, 2026-12-22, of that screen in words alone: "it's still missing imagery. It's just all words, I can imagine being a
 * manufacturing founder and reading this stuff after spending $2,500 and be like, what the hell is this?" So a picture
 * carries the point and the words only name it. No stock photo and no drawing of a factory: the picture is the evidence.
 *
 *   picOf(key, row, inputs, asOf)   -> the picture's figures, or null where the lines can't carry one:
 *     { form: "beats", from, to, lanes: [{ name, on: [day], missing: [day] }] }    a dot for each order that came, an empty
 *         ring for each day one was due by their own usual gap and none did
 *     { form: "lines", from, to, unit: "%" | "$", series: [{ name, tone, at: [[day, value]] }] }   a price or a cost, held until it moved
 *   drawPic(pic)                    -> its HTML: places in percent, so it fits a phone with its words at full size
 *
 * Pure: no clock, no storage, no network.
 */
import { productSaid } from "./notes.js";

const DAY = 86400000, WEEKS = 26, MOST = 52 * 7;
const no = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY), iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d) => `${MONTH[+d.slice(5, 7) - 1]} ${+d.slice(8)}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const days = (rows) => [...new Set(rows.filter((r) => r.cents > 0).map((r) => r.when))].sort();
const gapOf = (ds) => middle(ds.slice(-10).slice(1).map((d, i, a) => no(d) - no(i ? a[i - 1] : ds.slice(-10)[0])));

/** The days one was due after the last that came, by the usual gap, and not yet the day the books end. */
function missed(last, gap, to) {
  const out = [];
  if (gap > 0) for (let d = no(last) + gap; d <= no(to) && out.length < 40; d += gap) out.push(iso(Math.round(d)));
  return out;
}
/** The usual gap the row's own words say, so the picture and the words never differ by a day; else worked out from the days. */
const usual = (row, ds) => Number(String(row.says).match(/every (\d+(?:\.\d+)?) days/)?.[1]) || gapOf(ds);
const lane = (name, ds, from, to, gap = null) => ({ name, on: ds.filter((d) => d >= from), missing: gap ? missed(ds.at(-1), gap, to) : [] });

function beats(row, inputs, asOf, item) {
  const mine = inputs.rows.filter((r) => r.who === row.who && r.when <= asOf), all = days(mine);
  if (!item) {
    const gap = usual(row, all);
    if (all.length < 3 || !gap) return null;
    const from = iso(Math.max(no(asOf) - MOST, Math.min(no(asOf) - WEEKS * 7, no(all.at(-1)) - gap * 4)));
    return { form: "beats", from, to: asOf, lanes: [lane("Their orders", all, from, asOf, gap)] };
  }
  const at = new Set(row.lines ?? []), one = mine.find((r) => at.has(r.line));
  const code = one && (one.code ?? one.what), its = days(mine.filter((r) => (r.code ?? r.what) === code)), gap = usual(row, its);
  if (!one || its.length < 3 || !gap) return null;
  const from = iso(Math.max(no(asOf) - MOST, Math.min(no(asOf) - WEEKS * 7, no(its.at(-1)) - gap * 4)));
  const said = productSaid(one.what);
  return { form: "beats", item: said, from, to: asOf, lanes: [lane("All their orders", all, from, asOf), lane(said[0].toUpperCase() + said.slice(1), its, from, asOf, gap)] };
}

/** Where a price or a cost stood on each day it was seen, one a day, the last of the day. */
const seen = (rows) => [...new Map(rows.filter((r) => r.unitCents > 0 && !r.credit).sort((a, b) => a.when.localeCompare(b.when)).map((r) => [r.when, r.unitCents]))];

function apart(row, inputs, asOf) {
  const at = new Set(row.lines ?? []), from = iso(no(asOf) - 365), spent = new Map();
  for (const r of inputs.rows) if (r.who === row.who && at.has(r.line) && r.code) spent.set(r.code, (spent.get(r.code) ?? 0) + r.cents);
  for (const [code] of [...spent].sort((a, b) => b[1] - a[1])) {
    const both = [inputs.bills ?? [], inputs.rows.filter((r) => r.who === row.who)].map((rows) => {
      const pts = seen(rows.filter((r) => r.code === code && r.when <= asOf)), before = pts.findLast(([d]) => d <= from), base = before?.[1] ?? pts[0]?.[1];
      return base ? [[from, 0], ...pts.filter(([d]) => d > from).map(([d, c]) => [d, Math.round((c / base - 1) * 1000) / 10])] : null;
    });
    // drawn only where it shows what the words say: the cost up, and their price where it was
    if (both.every(Boolean) && both[0].at(-1)[1] >= 1 && both[1].at(-1)[1] <= 0.5) {
      const what = productSaid(inputs.rows.find((r) => r.code === code).what);
      return { form: "lines", unit: "%", item: what, from, to: asOf, series: [{ name: "What you pay", tone: "cost", at: both[0] }, { name: "What they pay", tone: "price", at: both[1] }] };
    }
  }
  return null;
}

function rise(row, inputs, asOf) {
  // by the supplier and the item it names, never by line number: this row's lines are now in the bills and now in the
  // sales, and the same number is another item's in the other file
  const from = iso(no(asOf) - 365), [, what] = String(row.who).split(" · "), whose = row.at?.name;
  const one = whose && what && (inputs.bills ?? []).find((b) => b.supplier === whose && b.what === what && b.code);
  if (!one) return null;
  const pts = seen(inputs.bills.filter((b) => b.code === one.code && b.supplier === one.supplier && b.when <= asOf && b.when >= from)).map(([d, c]) => [d, c / 100]);
  return pts.length >= 3 && pts.at(-1)[1] > pts[0][1] ? { form: "lines", unit: "$", item: productSaid(one.what), from: pts[0][0], to: asOf, series: [{ name: "What you pay", tone: "cost", at: pts }] } : null;
}

export function picOf(key, row, inputs, asOf) {
  if (!row || !inputs?.rows?.length || !asOf) return null;
  return key === "dropped" ? beats(row, inputs, asOf, true) : key === "late" ? beats(row, inputs, asOf, false) : key === "price" ? apart(row, inputs, asOf) : key === "supplier" ? rise(row, inputs, asOf) : null;
}

const place = (p, d) => Math.round(((no(d) - no(p.from)) / Math.max(1, no(p.to) - no(p.from))) * 1000) / 10;
/** The first of each month the picture covers, thinned to four or so, and the day the books end. */
function axis(p) {
  const firsts = [];
  for (let d = no(p.from); d < no(p.to); d++) if (iso(d).endsWith("-01")) firsts.push(iso(d));
  const step = Math.ceil(firsts.length / 4), ticks = firsts.filter((_, i) => i % step === 0).filter((d) => place(p, d) > 2 && place(p, d) < (p.form === "lines" ? 70 : 82));
  return `<div class="up-x">${ticks.map((d) => `<span style="left:${place(p, d)}%">${MONTH[+d.slice(5, 7) - 1]}</span>`).join("")}<span class="is-end">${day(p.to)}</span></div>`;
}

function drawBeats(p, key) {
  const lanes = p.lanes.map((l) => {
    const last = l.on.at(-1), hole = l.missing.length > 0;
    return `<div class="up-lane"><span class="up-n">${esc(l.name)}</span><div class="up-t">`
      + (hole ? `<i class="up-gap" style="left:${last ? place(p, last) : 0}%"></i>` : "")
      + l.on.map((d) => `<i class="up-d" style="left:${place(p, d)}%" title="${day(d)}"></i>`).join("")
      + l.missing.map((d) => `<i class="up-d is-none" style="left:${place(p, d)}%" title="Due about ${day(d)}, and it didn't come"></i>`).join("") + `</div></div>`;
  }).join("");
  const l = p.lanes.at(-1), last = l.on.at(-1);
  const said = `${p.lanes.map((x) => `${x.name}: ${x.on.length} from ${day(p.from)}`).join(". ")}.${last ? ` The last one was ${day(last)}.` : ""} ${l.missing.length ? `${l.missing.length} due since then and none came.` : ""}`.trim();
  return `<div class="up is-beats${p.lanes.some((x) => x.on.length + x.missing.length > 20) ? " is-many" : ""}" role="img" aria-label="${esc(said)}">${lanes}<div class="up-lane"><span class="up-n"></span>${axis(p)}</div></div>`
    + (!key ? "" : `<p class="up-k"><span><i class="up-d"></i>Ordered</span>${l.missing.length ? `<span><i class="up-d is-none"></i>Due by their usual, didn't come</span>` : ""}</p>`);
}

const value = (p, v) => (p.unit === "%" ? `${v > 0 ? "+" : ""}${v}%` : `$${v.toFixed(2)}`);
function drawLines(p) {
  const all = p.series.flatMap((s) => s.at.map(([, v]) => v)), lo = Math.min(...all), hi = Math.max(...all), room = (hi - lo) * 0.18 || 1;
  const y = (v) => Math.round((1 - (v - lo + room) / (hi - lo + 2 * room)) * 1000) / 10;
  // held until the next one was seen, then a step: nobody pays a price between two prices
  const path = (s) => s.at.map(([d, v], i) => (i ? `H${place(p, d)}V${y(v)}` : `M${place(p, d)} ${y(v)}`)).join("") + "H100";
  const ends = p.series.map((s) => `<span class="up-end" style="top:${y(s.at.at(-1)[1])}%"><b>${value(p, s.at.at(-1)[1])}</b> ${esc(s.name.toLowerCase())}</span>`).join("");
  // a mark on each day it moved, which says the day and the figure when a pointer rests on it
  const moved = p.series.flatMap((s) => s.at.filter(([, v], i) => i && v !== s.at[i - 1][1]).map(([d, v]) => `<i class="up-m is-${s.tone}" style="left:${place(p, d)}%;top:${y(v)}%" title="${esc(s.name)}: ${value(p, v)} from ${day(d)}"></i>`)).join("");
  const first = p.unit === "$" ? `<span class="up-first" style="top:${y(p.series[0].at[0][1])}%">${value(p, p.series[0].at[0][1])}</span>` : "";
  const said = p.series.map((s) => `${s.name}: ${value(p, s.at[0][1])} on ${day(s.at[0][0])}, ${value(p, s.at.at(-1)[1])} on ${day(p.to)}`).join(". ");
  return `<div class="up is-lines" role="img" aria-label="${esc(`${p.item}. ${said}.`)}"><div class="up-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${p.series.map((s) => `<path class="is-${s.tone}" d="${path(s)}" vector-effect="non-scaling-stroke"/>`).join("")}</svg>${moved}${first}</div><div class="up-ends">${ends}</div>${axis(p)}</div>`
    + `<p class="up-k"><span>${esc(p.item[0].toUpperCase() + p.item.slice(1))}, ${p.unit === "%" ? "change over the last 12 months" : "the price on each bill"}</span></p>`;
}
/** `key: false` leaves out what a dot and a ring mean, for the second picture of a list that has said it once. */
export const drawPic = (p, { key = true } = {}) => (!p ? "" : p.form === "beats" ? drawBeats(p, key) : drawLines(p));
