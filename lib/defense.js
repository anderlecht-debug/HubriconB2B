/**
 * Three readings of the owner's own files: a price that stood still while its cost rose, who pays slowly, and a supplier's
 * cost that went up. One whose inputs are missing stays silent: it returns no find and says what it needs, never a guess.
 *
 *   defense({ rows, bills, setup, asOf, file })         -> { finds, needs }
 *
 * Every find has the one shape lib/firstrun.js uses. Pure: no DOM, no storage, no network.
 */
import { RULES } from "./rules.js";
import { dayNo, findCopy, firstRun, remembered } from "./firstrun.js";
import { lastDay, linesTo } from "./last_day.js";
import { nameSaid, productSaid } from "./notes.js";
import { itemSaid } from "./attack.js";
import { isBack, papersOf } from "./orders.js";
import { joinedRows } from "./resolve.js";
import { fold } from "./trade_words.js";
import { inOnes } from "./came.js";
import { centsEach, priceSaid, roundedAway } from "./unit_cost.js";

const DAY = 86400000;
const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const usd = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;
const SAYS_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });   // made once: making it is most of the work
const said = (d) => { const t = new Date(`${d}T00:00:00Z`); return Number.isNaN(t.getTime()) ? "Invalid Date" : SAYS_DAY.format(t); };

/** The same with its year where that is not the year the files end in: "Nov 3" of last year reads as this November. */
const dated = (d, end) => `${said(d)}${d.slice(0, 4) === end.slice(0, 4) ? "" : `, ${d.slice(0, 4)}`}`;
const each = (c) => priceSaid(c / 100);

/** One more under its key, in the order they come. */
const add = (m, k, x) => { const xs = m.get(k); if (xs) xs.push(x); else m.set(k, [x]); };

/** A product's cost on a day, in cents: the latest supplier bill's unit cost on or before it (the first one if none). line(): that bill. */
export function costsFrom(bills) {
  const by = new Map();
  for (const b of bills ?? []) if (!b.credit && b.code && b.unitCents != null) add(by, b.code, b);
  const line = (code, when) => {
    const bs = by.get(code);
    if (!bs?.length) return null;
    let on = bs[0];
    for (const b of bs) { if (b.when > when) break; on = b; }
    return on;
  };
  return Object.assign((code, when) => centsEach(line(code, when)), { line });
}

const kept = remembered();
export function defense({ rows = [], bills = null, setup = null, asOf = null, today = null, file = "your invoices", billsFile = "your supplier bills" } = {}) {
  const end = asOf ?? lastDay(rows);
  const d = kept(rows, [end, today, file, billsFile, bills, bills?.length, setup?.aliases?.supplier, setup?.aliases?.item, setup?.edits, setup?.edits?.length],
    () => { const ones = inOnes({ rows, bills, setup, today }, end); return defenseOn(linesTo(ones.rows, end), ones.bills, setup, end, today, file, billsFile); });
  return { finds: d.finds.map((f) => findCopy(f)), needs: [...d.needs] };
}

function defenseOn(rows, bills, setup, end, today, file, billsFile) {
  const endDay = dayNo(end);
  const finds = [], needs = [];
  const cost = bills ? costsFrom(bills) : null;
  const ev = (f, lines) => ({ file: f, lines: lines.slice(-12) });

  // 1. prices left behind, against cost
  if (cost && rows.some((r) => r.unitCents != null && r.code)) {
    const T = RULES.STALE_PRICE_COST;
    const gap = new Map();
    // each account's lines for each item, and the pairs in the order the file first shows them
    const byPair = new Map(), pairs = [];
    for (const r of papersOf(rows).bought) if (r.unitCents != null && r.code && r.qty) {
      let mine = byPair.get(r.who);
      if (!mine) byPair.set(r.who, mine = new Map());
      const rs = mine.get(r.code);
      if (rs) rs.push(r); else { const first = [r]; mine.set(r.code, first); pairs.push(first); }
    }
    const sentBack = new Map();
    for (const r of papersOf(rows).others) if (r.unitCents != null && r.code && isBack(r)) add(sentBack, `${r.who}|${r.code}`, r);
    // what each item sells for now: the middle of every account's latest price for it in the last 90 days. An account
    // already paying that is on today's price, however long its own has stood (the proving ground, 2026-12-19: 6 of 14
    // rows of "Prices behind cost" at the invented wholesaler were accounts already on today's prices; 4 of 11 with
    // this, over seeds 101, 202, 303. The newest price anyone was moved to, tried instead, left 4.7 of 12)
    const latest = new Map();
    for (const rs of pairs) {
      const last = rs.reduce((a, r) => (r.when >= a.when ? r : a), rs[0]);
      if (endDay - dayNo(last.when) < 90) add(latest, last.code, centsEach(last));
    }
    const priceNow = new Map([...latest].map(([code, ps]) => [code, median(ps)]));
    // every rise in an account's own price for an item, by item: { who, when, to }
    const rises = new Map();
    for (const rs of pairs) for (let i = 1; i < rs.length; i++) if (centsEach(rs[i]) > centsEach(rs[i - 1]))
      add(rises, rs[i].code, { who: rs[i].who, when: rs[i].when, to: centsEach(rs[i]) });
    for (const rs of pairs) {
      const [who, code] = `${rs[0].who}|${rs[0].code}`.split("|");
      const lastChange = rs.reduce((d, r, i) => (i && centsEach(r) !== centsEach(rs[i - 1]) ? r.when : d), rs[0].when);
      if (endDay - dayNo(lastChange) < T.months * 30.4) continue;
      const mine = centsEach(rs.reduce((a, r) => (r.when >= a.when ? r : a), rs[0]));
      if ((latest.get(code)?.length ?? 0) >= 3 && mine >= priceNow.get(code)) continue;
      // stuck on an old list, and not simply quiet since the others moved: where another account's price for the item
      // rose past this one's, this account must have bought it after that, still at its old price. One that has not
      // ordered since looks the same on its last invoice (the proving ground, 2026-12-19: rows already on today's prices
      // went from 4.0 of 11 a run to none of 6, seeds 101, 202, 303, with the same 4 rows acted on)
      const movedAt = (rises.get(code) ?? []).filter((m) => m.who !== who && m.when > lastChange && m.to > mine).reduce((d, m) => (!d || m.when < d ? m.when : d), null);
      if (movedAt && !rs.some((r) => r.when > movedAt)) continue;
      const then = cost(code, lastChange), now = cost(code, end);
      if (!then || !now || now < then * (1 + T.costRose)) continue;
      // how far a cost kept only to the cent has risen, nobody knows (lib/unit_cost.js)
      if (roundedAway(cost.line(code, lastChange)) || roundedAway(cost.line(code, end))) continue;
      // what they bought of it lately less what they sent back: no price would have been paid for goods returned
      const recent = [...rs, ...(sentBack.get(`${who}|${code}`) ?? [])].filter((r) => endDay - dayNo(r.when) < 90);
      const g = recent.reduce((s, r) => s + (r.unitExact != null ? centsEach(r) * (now / then - 1) : Math.round(r.unitCents * (now / then - 1))) * r.qty, 0);
      // what they'd have paid had their price moved with your cost day by day: a cost that rose last week counts from then
      const short = recent.reduce((s, r) => s + (centsEach(r) * cost(code, r.when) / then - centsEach(r)) * r.qty, 0);
      const x = gap.get(who) ?? { cents: 0, short: 0, lines: [], codes: [], best: null };
      x.cents += g; x.short += short; x.codes.push(code); gap.set(who, x);
      // the one it is said of: the item that comes to the most, with its own price, day and percent
      if (!x.best || g > x.best.cents) {
        if (x.best) x.lines.push(...x.best.lines);
        x.best = { cents: g, short, what: rs.at(-1).what, unit: mine, since: lastChange, rose: Math.round((now / then - 1) * 100), lines: recent.map((r) => r.line) };
      } else x.lines.push(...recent.map((r) => r.line));
    }
    for (const [who, x] of gap) {
      const perMonth = x.cents / 3;
      if (perMonth < 2500) continue;
      const b = x.best, more = x.codes.length - 1;
      // codes: the products whose price fell behind, the only ones the call's grade reads (lib/agent.js measure). The lines
      // of the one it names come last, so they are always among those it opens to
      finds.push({ kind: "stale_price", who, raisePct: b.rose, codes: x.codes, evidence: ev(file, [...x.lines, ...b.lines]), stakeCents: Math.round(perMonth * 12),
        move: `Reprice ${who} to current cost.`, rule: "STALE_PRICE_COST", says: T.says,
        // said of one item, by name, with the price, the day and the percent that are its own: the others may differ
        detail: `${who} has paid ${each(b.unit)} for ${itemSaid(rows)(b.what)} since ${dated(b.since, end)}, and your cost of it rose ${b.rose}% since then.${b.short >= 100 ? ` Had their price kept up, they'd have paid you ${usd(b.short)} more in the last 90 days${more && x.short - b.short >= 100 ? `, and ${usd(x.short)} with ${more} more ${more === 1 ? "item" : "items"} like it` : ""}.` : ""}` });
    }
  } else needs.push("prices left behind against cost: supplier bills with a product code and a unit cost, and invoices with a code and a unit price");

  // 2. slow payers: the first run's rule, on the paid dates
  if (rows.some((r) => r.paid)) finds.push(...firstRun(rows, { file, asOf: end }).finds.filter((f) => f.kind === "slow_payer"));
  else needs.push("slow payers: a paid date on each invoice");

  // 3. a supplier's price creep: a unit cost up 3% or more in the last 90 days, and held. A supplier is set beside its
  // own bills only, and only while the last bill for the item is its own: what a dearer supplier charges is no rise of
  // anybody's (as the supplier_rises recipe reads it). Names the owner joined are one supplier
  if (bills) {
    const S = RULES.SUPPLIER_CREEP, { supplier, item } = setup?.aliases ?? {};
    const mine = supplier || item ? joinedRows({ bills, setup: { aliases: { supplier, item } } }).bills : bills, saidOf = itemSaid(mine);
    const byCode = new Map(), to = lastDay(mine, today);
    for (const b of mine) if (!b.credit && b.code && centsEach(b) > 0 && b.when <= to) add(byCode, fold(b.code), b);
    for (const all of byCode.values()) {
      const from = fold(all.reduce((m, b) => (b.when >= m.when ? b : m)).supplier), bs = all.filter((b) => fold(b.supplier) === from);
      for (let i = bs.length - 1; i > 0; i--) {
        if (endDay - dayNo(bs[i].when) > S.withinDays) break;
        const was = centsEach(bs[i - 1]), now = centsEach(bs[i]);
        if (bs[i - 1].when < bs[i].when && now >= was * (1 + S.rose) && bs.slice(i).every((b) => centsEach(b) >= now) && !bs.slice(i - 1).some(roundedAway)) {
          const monthlyQty = bs.filter((b) => endDay - dayNo(b.when) < 90).reduce((s, b) => s + (b.qty ?? 0), 0) / 3;
          const pct = Math.round((now / was - 1) * 100);
          finds.push({ kind: "price_creep", who: bs[i].supplier, code: bs[i].code, product: bs[i].what, wasCents: was, nowCents: now, evidence: ev(billsFile, bs.slice(i - 1).map((b) => b.line)), stakeCents: Math.round((now - was) * monthlyQty * 12),
            move: `Ask ${nameSaid(bs[i].supplier)} to hold the old price on ${productSaid(bs[i].what)}, or get one other quote.`, rule: "SUPPLIER_CREEP", says: S.says,
            detail: `${nameSaid(bs[i].supplier)} raised ${saidOf(bs[i].what)} ${pct}% on ${dated(bs[i].when, end)}.` });
          break;
        }
      }
    }
  } else needs.push("a supplier's price creep: supplier bills");

  finds.sort((a, b) => b.stakeCents - a.stakeCents);
  return { finds, needs };
}
