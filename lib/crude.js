/**
 * A second opinion on what to order (docs/build/DOCUMENTS.md, "This week's orders"). It shares no code with the way the
 * number is worked out (lib/came.js, lib/units.js, lib/stock.js), so a mistake there is not made here too: the lines are
 * taken as the files give them, and nothing is matched, merged or corrected.
 *
 *   crudeOf({ rows, bills, sheet, pos }, { asOf, today })   -> (p) => what it makes of one item, or null where it can't tell
 *   apart(sees, { qty, have, pace })                              -> null, or { is: "short" | "gone" | "much", ... } where the two are far apart
 *
 * Recent sales a day, the last count, what was bought since and what is on order. A bill can count in boxes, hundreds or
 * ones, so what it brought is read from its money and never from its quantity: an item that sells for $2 in a shop that
 * pays about 60 cents for each dollar it sells costs about $1.20, and a bill for $120 brought about 100, whatever it counts
 * in. That is right to within about a half either way, which is enough to tell 14 from 420 and never enough to order by.
 * Pure.
 */
const DAY = 86400000, once = (work) => { const m = new Map(); return (x) => { let y = m.get(x); if (y === undefined) { if (m.size > 20000) m.clear(); m.set(x, (y = work(x))); } return y; }; };
const no = once((d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY));
const sum = (xs) => xs.reduce((t, x) => t + x, 0), mid = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
const flat = once((s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, ""));
/**
 * times: how many times longer or shorter an item lasts by the one than by the other before it is said. Measured on 2,484
 * right orders and 5,303 made far wrong by one mistake (scripts/trial/crude_bench.mjs, from shop 4100001): at 2 it marks 28
 * right ones nothing else marks, at 3 it marks 12, and 93 in 100 of the wrong ones are marked at 2, 89 at 3, 85 at 4. The
 * rest: recent sales are the last 8 weeks, and 2 at the least; under 3 units is no difference.
 * wide: on a line with an amount already, how many times more or less the order would be by the rough sum before the line
 * is marked. At 2 it marked 29 right lines of 1,774 and stopped nothing; at 5, about 8 (the tester's shops and
 * the ordinary ones). At 10 what lib/stock.test.mjs and crude_bench hold is still caught.
 */
export const FAR = { recent: 56, least: 14, times: 3, wide: 10, look: 7, units: 3, spare: 30, share: [0.2, 1], usual: 0.6 };

/** One file's lines by item: by code, or by name where a line has no code. */
function byItem(lines, name) {
  const at = new Map(), put = (k, x) => (k ? (at.get(k) ?? at.set(k, []).get(k)).push(x) : null);
  for (const x of lines ?? []) put(x.code ? `c${flat(x.code)}` : name(x.what) ?? `n${flat(x.what)}`, x);
  return at;
}

/** Each name's one code in the files, where it has one. */
function namesIn(files) {
  const codes = new Map();
  for (const x of files.flatMap((f) => f ?? [])) if (x.code && x.what) { const n = flat(x.what), c = `c${flat(x.code)}`; codes.set(n, codes.has(n) && codes.get(n) !== c ? null : c); }
  return (what) => codes.get(flat(what));
}

export function crudeOf({ rows = [], bills = null, sheet = null, pos = null } = {}, { asOf, today = asOf, coming = null } = {}) {
  // an amount the file left blank was filled in from the quantity, so there is no money there to go by
  bills = bills?.map((b) => (b.worked ? { ...b, cents: null } : b));
  // worked out for someone who may not see costs or prices (lib/access.js blind): by how many alone
  if ([...rows, ...(bills ?? [])].some((r) => r.veiled)) { const no$ = (r) => ({ ...r, cents: null }); rows = rows.map(no$); bills = bills?.map((b) => ({ ...no$(b), credit: b.credit || b.cents < 0 })); }
  const name = namesIn([rows, bills, sheet, pos]), sold = byItem(rows, name), bought = byItem(bills, name), counted = byItem(sheet, name), asked = byItem(pos, name);
  const end = no(asOf), now = no(today), start = rows.reduce((m, r) => (r.when && (!m || r.when < m) ? r.when : m), "");
  // what the shop pays for each dollar it sells, over everything both bought and sold
  const paid = [];
  for (const [k, xs] of sold) { const bs = (bought.get(k) ?? []).filter((b) => b.cents > 0 && !b.credit); if (bs.length > 2) { const from = bs.reduce((m, b) => (b.when < m ? b.when : m), bs[0].when), out = sum(xs.filter((r) => r.when >= from && r.cents > 0).map((r) => r.cents)); if (out > 0) paid.push(sum(bs.map((b) => b.cents)) / out); } }
  const share = Math.min(FAR.share[1], Math.max(FAR.share[0], paid.length > 2 ? mid(paid) : FAR.usual));
  const waits = new Map();
  for (const p of pos ?? []) if (p.received && p.ordered && p.received >= p.ordered && no(p.received) <= now) { const k = flat(p.supplier); waits.set(k, [...(waits.get(k) ?? []), no(p.received) - no(p.ordered)]); }
  const quoted = new Map((sheet ?? []).filter((s) => s.supplier && s.quotedLead > 0).map((s) => [flat(s.supplier), s.quotedLead]));

  return (p) => {
    const k = sold.has(`c${flat(p.code)}`) || counted.has(`c${flat(p.code)}`) ? `c${flat(p.code)}` : name(p.what) ?? `n${flat(p.what)}`, out = sold.get(k) ?? [], shelf = counted.get(k) ?? [], came = (bought.get(k) ?? []).filter((b) => b.when && no(b.when) <= now), orders = asked.get(k) ?? [];
    if (!shelf.length) return null;
    const last = shelf.reduce((m, s) => (s.counted > m ? s.counted : m), ""), day = no(last), first = out.reduce((m, r) => (!m || r.when < m ? r.when : m), ""), days = Math.min(FAR.recent, end - Math.max(no(start), first ? no(first) : 0) + 1);
    if (!out.length || days < FAR.least || day > now) return null;
    const lines = out.filter((r) => r.qty > 0 && r.cents > 0), price = lines.length ? sum(lines.map((r) => r.cents)) / sum(lines.map((r) => r.qty)) : null, many = (xs) => sum(xs.map((r) => r.qty ?? (price ? (r.cents ?? 0) / price : 0)));
    const aDay = many(out.filter((r) => no(r.when) > end - days && no(r.when) <= end)) / days;
    if (!(aDay > 0)) return null;
    // a material is never sold, so there is no price to read its bills by: they are taken as they stand, times what
    // is in one, and a bill for that many or more counts in ones already
    const each = price ? share * price : null, per = (b) => (!price && p.boxOf > 1 && Math.abs(b.qty ?? 0) < p.boxOf ? p.boxOf : 1), ones = (b) => (b.cents == null || !each ? per(b) * (b.credit ? -Math.abs(b.qty ?? 0) : b.qty ?? 0) : (b.credit ? -Math.abs(b.cents) : b.cents) / each);
    // how many of what, with no money to tell by: nothing to go by at all
    if (came.some((b) => b.worked && b.unit && no(b.when) > day - 2 * FAR.recent)) return null;
    const later = came.filter((b) => no(b.when) > day), since = sum(later.filter((b) => !b.credit).map(ones)), sent = -sum(later.filter((b) => b.credit).map(ones)), gone = many(out.filter((r) => no(r.when) > day && no(r.when) <= end)), left = sum(shelf.filter((s) => s.counted === last).map((s) => s.onHand)) + since - gone - aDay * Math.max(0, now - Math.max(end, day));
    const own = waits.get(flat(p.supplier)) ?? [], lead = own.length > 2 ? mid(own) : quoted.get(flat(p.supplier)) ?? p.leadDays;
    if (!(lead > 0)) return null;
    // an order counts in ones, the way its supplier bills lately, or in the boxes the owner says they come in: any of them
    // could be so, up to about twice the most that was ever bought
    const most = Math.max(0, ...came.map(ones)), billed = Math.max(0, ...came.filter((b) => b.qty > 0 && b.cents > 0).sort((a, b) => (a.when < b.when ? 1 : -1)).slice(0, 3).map((b) => b.cents / b.qty)), open = orders.filter((o) => !o.received && !o.canceled && o.qty > 0 && now - no(o.ordered) <= lead + 21 && now >= no(o.ordered)), priced = (o) => (each && billed ? (o.qty * billed) / each : o.qty), way = sum(open.map((o) => Math.max(o.qty, priced(o), p.boxOf > 1 && o.qty * p.boxOf <= 2 * most ? o.qty * p.boxOf : 0)));
    // at the least: what was billed since the first of them may be what they were for, and a credit may be goods sent back
    const from = open.reduce((m, o) => (!m || o.ordered < m ? o.ordered : m), "");
    // and what the owner said is coming, in the ones it is sold in
    const told = coming?.get(p.code) ?? 0;
    return { aDay, left, way: way + told, least: told + Math.max(0, left - sent) + Math.max(0, sum(open.map((o) => Math.min(o.qty, priced(o)))) - sum(came.filter((b) => from && b.when >= from && !b.credit).map(ones))), lead };
  };
}

/**
 * Whether what is there and an order of qty, as they are worked out (have, and pace a day), is far from what the crude sum
 * makes of the item. short: it runs out before an order placed at the next look would arrive, or lasts FAR.times less than
 * is said; much: FAR.times longer.
 */
export function apart(sees, { qty, have, pace }) {
  if (!sees || !(pace > 0)) return null;
  const { aDay, left, way, least, lead } = sees, there = Math.max(0, left) + way, lasts = (there + qty) / aDay, said = (have + qty) / pace, must = lead + FAR.look;
  if (said > FAR.times * lasts && have - (there * pace) / aDay >= FAR.units) return { ...sees, is: "short", there, lasts };
  if (lasts < must && aDay * must - there - qty >= FAR.units) return { ...sees, is: "gone", there, lasts };
  // enough by the one sum until an order placed at the next look, and by the other a third of it
  if (qty >= FAR.units && least / aDay > must && least / aDay > FAR.times * (have / pace) && least - (have * aDay) / pace >= FAR.units) return { ...sees, is: "much", there: least, lasts };
  if (qty >= FAR.units && (least + qty) / aDay > FAR.times * said && (least + qty) / aDay > lead + FAR.spare) return { ...sees, is: "much", there: least, lasts };
  return null;
}

/**
 * The last guard on an order, and blunt on purpose: what was ever bought at once, off the bills and orders as they stand, in
 * whatever they count in. It knows nothing of boxes, paces or counts.
 *
 *   pastOf({ rows, bills, sheet, pos }, { today })   -> (p) => { lots, qty, month, cents, theirs }: how many times it was billed,
 *                                                the most of it on one bill or order and in any 4 weeks, the most it came to
 *                                                on one bill, and the supplier's largest bill
 *   muchMore(past, { qty, cents })                -> null, or the two figures: { most, asks } in what the bills count in,
 *                                                { paid, cents, whose } in money ("its" or "theirs")
 */
export function pastOf({ rows = [], bills = null, sheet = null, pos = null } = {}, { today } = {}) {
  const name = namesIn([rows, bills, sheet, pos]), was = (bills ?? []).filter((b) => !b.credit && !(b.qty < 0) && !(b.cents < 0) && b.when && b.when <= today), asked = (pos ?? []).filter((o) => !o.canceled && !o.made && o.qty > 0 && o.ordered && o.ordered <= today);
  const paper = (b) => `${flat(b.supplier)}|${b.bill ?? b.when}`, bought = byItem(was, name), ordered = byItem(asked, name), most = (xs) => xs.reduce((m, x) => Math.max(m, x), 0);
  // an amount filled in from the quantity and the price is no second witness
  const money = (b) => (b.worked || b.veiled ? 0 : b.cents ?? 0), whole = new Map(), by = new Map();
  for (const b of was) whole.set(paper(b), (whole.get(paper(b)) ?? 0) + money(b));
  for (const b of was) { const k = flat(b.supplier); by.set(k, Math.max(by.get(k) ?? 0, whole.get(paper(b)))); }
  const weeks = (xs, dayOf) => { const l = xs.map((x) => [no(dayOf(x)), x.qty ?? 0]).sort((a, b) => a[0] - b[0]); return most(l.map(([d], i) => sum(l.slice(i).filter((x) => x[0] < d + 28).map((x) => x[1])))); };
  return (p) => {
    const k = bought.has(`c${flat(p.code)}`) || ordered.has(`c${flat(p.code)}`) ? `c${flat(p.code)}` : name(p.what) ?? `n${flat(p.what)}`, bs = bought.get(k) ?? [], os = ordered.get(k) ?? [], lots = [...Map.groupBy(bs, paper).values()], asks = [...Map.groupBy(os, (o) => `${flat(o.supplier)}|${o.po ?? o.ordered}`).values()], many = (xs) => sum(xs.map((x) => x.qty ?? 0));
    return { lots: lots.length, qty: most([...lots, ...asks].map(many)), month: Math.max(weeks(bs, (b) => b.when), weeks(os, (o) => o.ordered)), cents: most(lots.map((xs) => sum(xs.map(money)))), theirs: by.get(flat(p.supplier)) ?? 0 };
  };
}

/**
 * An order this many times the most ever bought at once (far), or the most it ever came to on one bill (money, which is more
 * since one order can be billed in parts), is never shown as sure. So is one of several times that, where it was billed often enough to know (often), comes to as many times the
 * supplier's largest bill too, and is more than was ever bought in any 4 weeks by half (month). Measured (docs/build/PROVING.md).
 * One single bill counts as the most; with none, the supplier's largest does.
 */
export const GUARD = { far: 8, money: 10, several: 3, often: 5, month: 1.5 };
export function muchMore(past, { qty, cents = null }) {
  const times = (a, b) => (a > 0 && b > 0 ? a / b + 1e-9 : null), many = times(qty, past.qty), item = times(cents, past.cents), theirs = times(cents, past.theirs);
  const { far, money, several, often, month } = GUARD;
  if (!(many >= far || item >= money || (!many && !item && theirs >= far) || (many >= several && theirs >= several && past.lots >= often && times(qty, past.month) >= month))) return null;
  return { ...(many >= several ? { most: past.qty, asks: qty } : {}), ...((item ?? theirs) >= several ? { paid: item == null ? past.theirs : past.cents, cents, whose: item == null ? "theirs" : "its" } : {}) };
}
