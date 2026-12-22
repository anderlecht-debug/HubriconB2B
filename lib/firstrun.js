/**
 * First-run mode (docs/history/SPEC.md section 7.1): what Hubris finds in a first invoice file, in seconds, in the
 * browser, by the simple rhythm rule (the scheduled runs use the engine). Contract rows from lib/importer.js in:
 *   firstRun(rows, { file, asOf }) -> { finds, asOf, accounts }
 * A find (section 7): kind, who, evidence { file, lines }, stakeCents (the money at stake a year, read off the
 * files, never a share of it guessed at; it only orders the finds), move,
 * grade, rule (its name in lib/rules.js), says. Every figure is from the rows; estimates are ranges, rounded down.
 */
import { RULES } from "./rules.js";

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const usd = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`;
const said = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** One order per account and invoice (or per account and day when the file names no invoice). */
export function ordersOf(rows) {
  const by = new Map();
  for (const r of rows) {
    const k = `${r.whoNo ?? r.who}|${r.invoice ?? r.when}`;
    const o = by.get(k) ?? { who: r.who, when: r.when, cents: 0, lines: [], paid: r.paid ?? null, due: r.due ?? null };
    o.cents += r.cents; o.lines.push(r.line);
    by.set(k, o);
  }
  const accounts = new Map();
  for (const o of by.values()) accounts.set(o.who, [...(accounts.get(o.who) ?? []), o]);
  for (const os of accounts.values()) os.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
  return accounts;
}

/** What a file under the bar is told: the honest note, and no walkthrough (section 7.1). */


export function firstRun(rows, { file = "your invoices", asOf = null } = {}) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const accounts = ordersOf(rows);
  const finds = [];
  const evidence = (lines) => ({ file, lines: lines.slice(-12) });

  for (const [who, all] of accounts) {
    // a credit is not an order
    const os = all.filter((o) => o.cents > 0);
    if (os.length < 3) continue;
    const gaps = os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when));
    const gap = median(gaps);
    const last = os[os.length - 1];
    const since = dayNo(end) - dayNo(last.when);
    const year = os.filter((o) => dayNo(end) - dayNo(o.when) < 365);
    const yearCents = Math.max(0, all.filter((o) => dayNo(end) - dayNo(o.when) < 365).reduce((s, o) => s + o.cents, 0));
    const usual = median(os.slice(-12).map((o) => o.cents));
    if (!gap) continue;

    // lapsed first: an account gone that long is lost, not late
    const L = RULES.LAPSED;
    if (since >= L.timesGap * gap && since >= L.minDays && since > Math.max(...gaps)) {
      const before = os.filter((o) => dayNo(last.when) - dayNo(o.when) < 365).reduce((s, o) => s + o.cents, 0);
      finds.push({ kind: "lapsed", who, evidence: evidence(os.flatMap((o) => o.lines)), stakeCents: Math.round(before),
        move: `A win-back note to ${who}, from your own phone or email.`, rule: "LAPSED", says: L.says,
        detail: `${who} ordered every ${gap} days. Nothing since ${said(last.when)}, ${since} days.` });
      continue;
    }
    const S = RULES.SLIPPING_LATE;
    const late = year.length >= S.minOrdersInYear && since > S.lateTimesGap * gap;
    const Q = RULES.SLIPPING_LESS;
    const recent = os.slice(-Q.recent), prior = os.slice(-(Q.recent + Q.before), -Q.recent);
    const avg = (xs) => xs.reduce((s, o) => s + o.cents, 0) / Math.max(1, xs.length);
    const less = prior.length >= Q.before && avg(recent) < Q.under * avg(prior);
    if (late || less) {
      const atStake = late ? yearCents : (avg(prior) - avg(recent)) * (365 / gap);
      finds.push({ kind: "slipping", who, evidence: evidence(os.flatMap((o) => o.lines)), stakeCents: Math.round(atStake),
        move: `A reorder reminder to ${who}, with its usual order attached.`, rule: late ? "SLIPPING_LATE" : "SLIPPING_LESS", says: late ? S.says : Q.says,
        detail: late
          ? `${who} orders every ${gap} days, about ${usd(usual)} each time. Its last order came ${since} days ago.${less ? ` Its last three orders averaged ${usd(avg(recent))}, against ${usd(avg(prior))} before.` : ""}`
          : `${who}'s last three orders averaged ${usd(avg(recent))}, against ${usd(avg(prior))} before.` });
    }

    // slow payer: over the last six paid invoices, the middle days from invoice to payment against terms
    const P = RULES.SLOW_PAYER;
    const paid = os.filter((o) => o.paid).slice(-P.invoices);
    if (paid.length >= P.invoices) {
      const terms = median(paid.map((o) => (o.due ? dayNo(o.due) - dayNo(o.when) : P.defaultTerms)));
      const toPay = median(paid.map((o) => dayNo(o.paid) - dayNo(o.when)));
      if (toPay - terms >= P.daysPastTerms) {
        const tied = (yearCents / 365) * (toPay - terms);
        // the middle of six invoices can fall on a half day; nobody says "58.5 days", so it reads "about 59 days"
        const paysIn = Number.isInteger(toPay) ? `${toPay}` : `about ${Math.round(toPay)}`;
        finds.push({ kind: "slow_payer", who, evidence: evidence(paid.flatMap((o) => o.lines)), stakeCents: Math.round(tied),
          move: `Ask ${who} to pay on its terms, or take a card on file.`, rule: "SLOW_PAYER", says: P.says,
          detail: `${who} pays in ${paysIn} days on ${Math.round(terms)}-day terms. That ties up about ${usd(tied)}.` });
      }
    }
  }

  // prices left behind: an account paying the same price for 12 months while the others' price rose
  const T = RULES.STALE_PRICE;
  const withPrices = rows.filter((r) => r.unitCents != null && r.qty);
  if (withPrices.length) {
    const byWhat = new Map();
    for (const r of withPrices) byWhat.set(r.code ?? r.what, [...(byWhat.get(r.code ?? r.what) ?? []), r]);
    const gapBy = new Map();
    for (const [code, rs] of byWhat) {
      const recentRows = rs.filter((r) => dayNo(end) - dayNo(r.when) < 90);
      const oldRows = rs.filter((r) => dayNo(end) - dayNo(r.when) >= 365);
      for (const who of new Set(recentRows.map((r) => r.who))) {
        const mineNow = recentRows.filter((r) => r.who === who), mineThen = rs.filter((r) => r.who === who && dayNo(end) - dayNo(r.when) >= T.months * 30);
        if (!mineThen.length) continue;
        const unchanged = mineNow.every((r) => r.unitCents === mineThen[mineThen.length - 1].unitCents);
        const othersNow = median(recentRows.filter((r) => r.who !== who).map((r) => r.unitCents));
        const othersThen = median(oldRows.filter((r) => r.who !== who).map((r) => r.unitCents));
        if (!unchanged || !othersNow || !othersThen || othersNow < othersThen * (1 + T.othersRose) || othersNow <= mineNow[0].unitCents) continue;
        const g = mineNow.reduce((s, r) => s + (othersNow - r.unitCents) * r.qty, 0);
        const cur = gapBy.get(who) ?? { cents: 0, lines: [], codes: [] };
        cur.cents += g; cur.lines.push(...mineNow.map((r) => r.line)); cur.codes.push(code);
        gapBy.set(who, cur);
      }
    }
    for (const [who, x] of gapBy) {
      const perMonth = x.cents / 3;
      if (perMonth < 2500) continue;
      finds.push({ kind: "stale_price", who, codes: x.codes, evidence: evidence(x.lines), stakeCents: Math.round(perMonth * 12),
        move: `Move ${who} to the prices your other accounts pay.`, rule: "STALE_PRICE", says: T.says,
        detail: `${who} still pays last year's prices while your other accounts pay more: about ${usd(perMonth)} a month.` });
    }
  }

  finds.sort((a, b) => b.stakeCents - a.stakeCents);
  return {
    asOf: end, accounts: accounts.size, finds,
  };
}
