/**
 * The picture beside each thing the owner's books don't say (lib/unseen.js), made of their own lines and nothing else.
 *
 * Hagen, 2026-12-22, of that screen in words alone: "it's still missing imagery. It's just all words, I can imagine being a
 * manufacturing founder and reading this stuff after spending $2,500 and be like, what the hell is this?" So a picture
 * carries the point and the words only name it. No stock photo and no drawing of a factory: the picture is the evidence.
 *
 *   picOf(key, row, inputs, asOf)   -> the picture's figures, or null where the lines can't carry one:
 *     { form: "wait", usual, since, item }     how many days they usually go between orders, and how many it has been this time
 *     { form: "lines", from, to, unit: "%" | "$", series: [{ name, tone, at: [[day, value]] }] }   a price or a cost, held until it moved
 * A wait is two bars and no more. A dot for every order, with a ring for each that didn't come, was drawn first, and Hagen
 * said the same day: "The dots. That's just not, it's too much."
 *
 *   drawPic(pic)                    -> its HTML: places in percent, so it fits a phone with its words at full size
 *
 * Pure: no clock, no storage, no network.
 */
import { productSaid } from "./notes.js";

const DAY = 86400000;
const no = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY), iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d) => `${MONTH[+d.slice(5, 7) - 1]} ${+d.slice(8)}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const days = (rows) => [...new Set(rows.filter((r) => r.cents > 0).map((r) => r.when))].sort();
const gapOf = (ds) => middle(ds.slice(-10).slice(1).map((d, i, a) => no(d) - no(i ? a[i - 1] : ds.slice(-10)[0])));

/** The usual gap the row's own words say, so the picture and the words never differ by a day; else worked out from the days. */
const usual = (row, ds) => Number(String(row.says).match(/every (\d+(?:\.\d+)?) days/)?.[1]) || gapOf(ds);

function wait(row, inputs, asOf, item) {
  let mine = inputs.rows.filter((r) => r.who === row.who && r.when <= asOf), said = null;
  if (item) {
    const at = new Set(row.lines ?? []), one = mine.find((r) => at.has(r.line));
    if (!one) return null;
    mine = mine.filter((r) => (r.code ?? r.what) === (one.code ?? one.what)); said = productSaid(one.what);
  }
  const ds = days(mine), gap = Math.round(usual(row, ds)), since = ds.length ? no(asOf) - no(ds.at(-1)) : 0;
  // drawn only where it shows what the words say: longer than they ever usually go
  return ds.length >= 3 && gap > 0 && since > gap ? { form: "wait", ...(said ? { item: said } : {}), usual: gap, since } : null;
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
  return key === "dropped" ? wait(row, inputs, asOf, true) : key === "late" ? wait(row, inputs, asOf, false) : key === "price" ? apart(row, inputs, asOf) : key === "supplier" ? rise(row, inputs, asOf) : null;
}

const place = (p, d) => Math.round(((no(d) - no(p.from)) / Math.max(1, no(p.to) - no(p.from))) * 1000) / 10;
/** The first of each month the picture covers, thinned to four or so, and the day the books end. */
function axis(p) {
  const firsts = [];
  for (let d = no(p.from); d < no(p.to); d++) if (iso(d).endsWith("-01")) firsts.push(iso(d));
  const step = Math.ceil(firsts.length / 4), ticks = firsts.filter((_, i) => i % step === 0).filter((d) => place(p, d) > 2 && place(p, d) < 70);
  return `<div class="up-x">${ticks.map((d) => `<span style="left:${place(p, d)}%">${MONTH[+d.slice(5, 7) - 1]}</span>`).join("")}<span class="is-end">${day(p.to)}</span></div>`;
}

const count = (n) => `${n} ${n === 1 ? "day" : "days"}`;
function drawWait(p) {
  const bar = (name, n, tone) => `<div class="up-bar"><span class="up-n">${name}</span><span class="up-b"><i class="is-${tone}" style="width:${Math.max(1.5, Math.round((n / p.since) * 1000) / 10)}%"></i></span><b>${count(n)}</b></div>`;
  return `<div class="up is-wait" role="img" aria-label="${esc(`Usually every ${count(p.usual)}. This time, ${count(p.since)} so far.`)}">${bar("Usually every", p.usual, "usual")}${bar("This time", p.since, "since")}</div>`;
}

const value = (p, v) => (p.unit === "%" ? `${v > 0 ? "+" : ""}${v}%` : `$${v.toFixed(2)}`);
function drawLines(p) {
  const all = p.series.flatMap((s) => s.at.map(([, v]) => v)), lo = Math.min(...all), hi = Math.max(...all), room = (hi - lo) * 0.18 || 1;
  const y = (v) => Math.round((1 - (v - lo + room) / (hi - lo + 2 * room)) * 1000) / 10;
  // held until the next one was seen, then a step: nobody pays a price between two prices
  const path = (s) => s.at.map(([d, v], i) => (i ? `H${place(p, d)}V${y(v)}` : `M${place(p, d)} ${y(v)}`)).join("") + "H100";
  const ends = p.series.map((s) => `<span class="up-end" style="top:${y(s.at.at(-1)[1])}%"><b>${value(p, s.at.at(-1)[1])}</b> ${esc(s.name.toLowerCase())}</span>`).join("");
  // the day it moved and the figure, said when a pointer rests on the step; nothing more is drawn there
  const moved = p.series.flatMap((s) => s.at.filter(([, v], i) => i && v !== s.at[i - 1][1]).map(([d, v]) => `<i class="up-m" style="left:${place(p, d)}%;top:${y(v)}%" title="${esc(s.name)}: ${value(p, v)} from ${day(d)}"></i>`)).join("");
  const first = p.unit === "$" ? `<span class="up-first" style="top:${y(p.series[0].at[0][1])}%">${value(p, p.series[0].at[0][1])}</span>` : "";
  const said = p.series.map((s) => `${s.name}: ${value(p, s.at[0][1])} on ${day(s.at[0][0])}, ${value(p, s.at.at(-1)[1])} on ${day(p.to)}`).join(". ");
  return `<div class="up is-lines" role="img" aria-label="${esc(`${p.item}. ${said}.`)}"><div class="up-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${p.series.map((s) => `<path class="is-${s.tone}" d="${path(s)}" vector-effect="non-scaling-stroke"/>`).join("")}</svg>${moved}${first}</div><div class="up-ends">${ends}</div>${axis(p)}</div>`
    + `<p class="up-k"><span>${esc(p.item[0].toUpperCase() + p.item.slice(1))}, ${p.unit === "%" ? "change over the last 12 months" : "the price on each bill"}</span></p>`;
}
export const drawPic = (p) => (!p ? "" : p.form === "wait" ? drawWait(p) : drawLines(p));
