/**
 * Which reading of how often a customer orders, and of who has stopped, is the truer? (docs/build/ONTOLOGY.md, "How often somebody
 * orders"). Each invented company runs on its own; on six mornings a month apart its files go through the importer, and
 * lib/rhythm.js is set beside what the world knows and no file says: the gap each customer was made with, and whether it is loyal,
 * leaving, gone or shut for a while that day. The readings it replaced on 2026-12-30 are kept here, so the choice can be checked.
 *
 *   node scripts/trial/rhythm_bench.mjs [--seeds 101,202,303,404,505]     about 30 seconds
 *
 * A second world, where half the customers change their pace once in the year before, shows what a longer memory costs. That share is
 * an assumption, not a measure of any business. Everything here is invented.
 */
import { fileURLToPath } from "node:url";
import { importInvoices } from "../../lib/importer.js";
import { lastDay } from "../../lib/last_day.js";
import { papersOf } from "../../lib/orders.js";
import { LAST, LEAST, STEADY, rhythmsOf, steady } from "../../lib/rhythm.js";
import { COMPANIES } from "./companies.mjs";
import { World, dateOf, dayOf } from "./world.mjs";

const median = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const off = (a, b) => Math.abs(Math.log(a / b)), said = (xs) => `${(100 * (Math.exp(xs.reduce((t, x) => t + x, 0) / xs.length) - 1)).toFixed(1)}%`;
/** What the customers table went by until 2026-12-30: the middle of every gap there is, and "won back" for good after one long one. */
const before = (gaps, since, year) => { const g = median(gaps); return { late: since >= 3 * g && since >= 60 && since > Math.max(...gaps) ? true : year >= 5 && since > 1.5 * g, back: gaps.some((x) => x >= 3 * g && x >= 60) }; };

export function runRhythm({ seeds = [101, 202, 303, 404, 505] } = {}) {
  const usual = { [`last ${LAST}`]: [], "last 12": [], all: [] }, quiet = { now: [], before: [] }, back = { now: [], before: [] };
  for (const company of Object.values(COMPANIES)) for (const seed of seeds) {
    const world = new World(company, { seed });
    for (const d of [0, 28, 56, 84, 112, 140]) {
      world.advanceTo(d - 1);
      const rows = importInvoices(world.files(d, "full").invoices).rows, asOf = lastDay(rows), { orders } = papersOf(rows), read = rhythmsOf(orders, asOf);
      for (const a of world.accounts) {
        const days = [...new Set((orders.get(a.name) ?? []).map((o) => dayOf(o.when)))], r = read.get(a.name);
        if (r?.longest == null) continue;
        const gaps = days.slice(1).map((x, i) => x - days[i]), loyal = world.truthOf(a.name, d - 1) === "loyal", was = before(gaps, r.since, days.filter((x) => dayOf(asOf) - x < 365).length);
        if (loyal) for (const [k, n] of [[`last ${LAST}`, LAST], ["last 12", 12], ["all", gaps.length]]) usual[k].push(off(median(gaps.slice(-n)), a.gap));
        quiet.now.push([r.quiet, !loyal]); quiet.before.push([was.late, !loyal]);
        // a real break: away, for whatever reason, on some day of the 60 it is said for (and the week an order then takes to come)
        const really = world.truth.get(a.name).some(([day, state], i, all) => state !== "loyal" && (all[i + 1]?.[0] ?? Infinity) > d - 61 - 7);
        back.now.push([r.stands === "back", really]); back.before.push([!was.late && was.back, really]);
      }
    }
  }
  return { usual, quiet, back };
}

/** The same customers, half of them with a new pace once in the year before: how far each memory is from the pace they keep now. */
export function runChanged({ seeds = [101, 202, 303, 404, 505], share = 0.5 } = {}) {
  const usual = { [`last ${LAST}`]: [], "last 12": [], all: [] };
  for (const company of Object.values(COMPANIES)) for (const seed of seeds) {
    const world = new World(company, { seed }), done = new Set();
    for (let d = -360; d <= 140; d++) {
      world.advanceTo(d);
      for (const a of world.accounts) if (!done.has(a.i) && d >= -360 + Math.floor(world.u("paceDay", a.i) * 400)) { done.add(a.i); if (world.u("pace", a.i) < share) a.gap = Math.max(3, Math.round(a.gap * (world.u("paceWay", a.i) < 0.5 ? 1.6 : 1 / 1.6))); }
      if (d < 0 || d % 28) continue;
      const by = Map.groupBy(world.invoices, (v) => v.who);
      for (const a of world.accounts) { const days = [...new Set((by.get(a.name) ?? []).map((v) => v.day))]; if (days.length < 4 || world.truthOf(a.name, d) !== "loyal") continue; const gaps = days.slice(1).map((x, i) => x - days[i]); for (const [k, n] of [[`last ${LAST}`, LAST], ["last 12", 12], ["all", gaps.length]]) usual[k].push(off(median(gaps.slice(-n)), a.gap)); }
    }
  }
  return { usual };
}

/**
 * Of whom may "about every N days" be said? Five kinds of customer with the same paces: those of the invented companies (loyal, their
 * own gaps), the same with one gap in nine five times as long (a holiday, a job that ran over), the same with two in ten three times as long, those who order on any day at all, and
 * those who order a few times for one job and then rest. The last two have a middle gap and no habit. The share of each a habit is said
 * of, at each line.
 */
export function runSteady({ seeds = [101, 202, 303, 404, 505], lines = [0.3, 0.35, 0.4, 0.45, 0.5] } = {}) {
  const paced = [];
  for (const company of Object.values(COMPANIES)) for (const seed of seeds) {
    const world = new World(company, { seed });
    world.advanceTo(140);
    const { orders } = papersOf(importInvoices(world.files(141, "full").invoices).rows);
    for (const a of world.accounts) {
      const away = world.truth.get(a.name).find(([, s]) => s !== "loyal")?.[0] ?? Infinity, days = [...new Set((orders.get(a.name) ?? []).map((o) => dayOf(o.when)))].filter((d) => d < away);
      paced.push({ gap: a.gap, gaps: days.slice(1).map((x, i) => x - days[i]) });
    }
  }
  let n = 12345;
  const u = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const until = (add) => paced.map(({ gap }) => { const gaps = []; let t = 0; const put = (g) => { gaps.push(g); t += g; }; while (t < 500) add(gap, put); return { gap, gaps }; });
  const kinds = { "keeps a pace": paced, "and misses one now and then": paced.map(({ gap, gaps }) => ({ gap, gaps: gaps.map((g, i) => (i % 9 === 6 ? g * 5 : g)) })),
    "slows at the end": paced.map(({ gap, gaps }) => ({ gap, gaps: gaps.map((g, i) => (i % 10 >= 8 ? g * 3 : g)) })),
    "orders on any day": until((gap, put) => put(Math.max(1, Math.round(-gap * Math.log(1 - u()))))),
    "a few for a job, then none": until((gap, put) => { for (let k = 2 + Math.floor(u() * 4); k; k--) put(1 + Math.floor(u() * Math.max(3, gap * 0.8))); put(Math.round(gap * (2 + u() * 3))); }) };
  return lines.map((sd) => ({ sd, of: Object.fromEntries(Object.entries(kinds).map(([kind, all]) => {
    let read = 0, said = 0;
    for (const { gaps } of all) for (let i = LEAST - 1; i < gaps.length; i++) { read++; if (steady(gaps.slice(0, i), undefined, sd)) said++; }
    return [kind, { read, said: said / read }];
  })) }));
}

export const scored = (xs) => { const yes = xs.filter(([s]) => s), away = xs.filter(([, t]) => t); return { said: yes.length, right: yes.filter(([, t]) => t).length / yes.length, caught: away.filter(([s]) => s).length / away.length, wrong: xs.filter(([s, t]) => s && !t).length / (xs.length - away.length) }; };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--seeds"), seeds = i > 0 ? process.argv[i + 1].split(",").map(Number) : undefined, r = runRhythm({ seeds }), c = runChanged({ seeds }), pct = (x) => `${(100 * x).toFixed(1)}%`;
  console.log(`how far a usual gap is from the one they were made with, over ${r.usual.all.length.toLocaleString("en-US")} readings to ${dateOf(139)}`);
  for (const k of Object.keys(r.usual)) console.log(`  ${k.padEnd(8)} ${said(r.usual[k])}; where half change their pace once, ${said(c.usual[k])}`);
  for (const when of ["now", "before"]) { const s = scored(r.quiet[when]); console.log(`gone quiet or stopped, ${when}: said ${s.said}, true ${pct(s.right)}, caught ${pct(s.caught)}, said of ${pct(s.wrong)} of the loyal`); }
  for (const when of ["now", "before"]) { const s = scored(r.back[when]); console.log(`came back, ${when}: said ${s.said}, true ${pct(s.right)}`); }
  console.log("\"about every N days\" is said of, by how far the gaps may spread (lib/rhythm.js, STEADY)");
  for (const { sd, of } of runSteady({ seeds })) console.log(`  ${sd.toFixed(2)}${sd === STEADY.sd ? " (ours)" : "       "} ${Object.entries(of).map(([k, x]) => `${k} ${pct(x.said)}`).join("; ")}`);
}
