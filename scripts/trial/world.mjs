/**
 * The proving ground's world: an invented company that runs on its own, day by day, whether or not Hubris is there.
 *
 * Henderson Supply (scripts/fixtures/henderson/make.mjs) plants one known answer for each rule, so it shows the rules
 * read a file; it cannot show the offer holds, because nothing in it answers back. This world does. Accounts drift to
 * a competitor, leave, pause for a shutdown and come back on their own, drop one item, pay late; suppliers raise
 * costs; prices get left behind, some of them on purpose. Nothing in it is written to match lib/rules.js. When a
 * note, a price or a claim reaches it, it answers at the rates in PHYSICS, and the same world can be run again with
 * some of those left out, so what each one truly brought is known to the cent (scripts/trial/trial.mjs).
 *
 * Every draw is a hash of the seed and of what it is about (the account, the day, the purpose), never a running
 * generator: two runs of one seed differ only where something different reached them. Every company, name and figure
 * is invented. The rates in PHYSICS are assumptions, said to be so wherever a result of them is shown.
 *
 *   new World(company, { seed, physics })
 *     .advanceTo(day)             run the days up to and including this one (day 0 is the day the company signs)
 *     .intervene({ day, type, who, item, codes, id })   something reaches the world on that day (TYPES)
 *     .files(day, format)         what the owner would export that morning: { invoices, bills, statement } as CSV text
 *     .sales(from, to), .saved(from, to)                 the cents invoiced, and the cents truly saved, on those days
 *     .truthOf(who, day)          what the account really was that day: loyal, drifting, gone or paused
 */
const DAY = 86400000;
export const SIGNUP = "2026-06-01"; // a Monday
export const HISTORY_DAYS = 546;
const D0 = Date.parse(`${SIGNUP}T00:00:00Z`) / DAY;
export const dateOf = (d) => new Date((D0 + d) * DAY).toISOString().slice(0, 10);
export const dayOf = (iso) => Math.round(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY - D0);
const weekday = (d) => new Date((D0 + d) * DAY).getUTCDay();

/** What can reach the world, each by the kind of call that asks for it (lib/agent.js moveOf). */
export const TYPES = ["note_late", "note_item", "note_cross", "note_price", "price_applied", "chase", "rebate_claimed", "pushback"];

/**
 * How the world answers [inference: every rate here is an assumption, none is measured on a customer]. `typical` is
 * the base case; `responsive` doubles what a note does; `deaf` is a world where nothing Hubris or the owner does
 * changes anything, so every dollar credited in it is a dollar credited falsely.
 */
const BASE = {
  // what happens with nobody doing anything, a day
  driftStart: 0.0007, driftToGone: 1 / 60, driftToLoyal: 1 / 90, goneToLoyal: 1 / 700,
  pauseStart: 1 / 1100, pauseDays: [21, 50], itemDrop: 1 / 1200, itemBack: 1 / 400,
  crossNeed: 0.4, crossAdopt: 1 / 700, newAccountsAYear: 0.18,
  // a supplier's rise: the share of accounts whose prices get left behind, and of those, the share left on purpose
  forget: 0.02, forgetOwnList: 0.1, onPurpose: 0.3, creditComes: 0.55,
  // what a note, a price or a claim does
  noteLatePull: 0.5, noteDrift: 0.25, noteGone: 0.08, noteItem: 0.2, noteCross: 0.12,
  // a price moved to today's list: priceHolds is the share of accounts that take the new price. One that does needs
  // the units it buys, so it pays the new price on them, buys fewer of them by priceElasticity times the rise, and now
  // and then starts to leave over it (priceQuits). One that does not keeps its old price, and nothing changes
  priceHolds: 1, priceQuits: 0.03, priceElasticity: 0.5, wrongPriceNoteQuits: 0.3,
  chase: 0.5, rebate: 0.8, pushbackCreep: 0.35, pushbackRise: 0.1,
  // goods sent back: the share of orders some of one line comes back from, and how many days after, up to
  sentBack: 0.06, sentBackDays: 40,
};
export const PHYSICS = {
  typical: BASE,
  responsive: { ...BASE, noteDrift: 0.5, noteGone: 0.16, noteItem: 0.4, noteCross: 0.24, chase: 0.8, pushbackCreep: 0.6 },
  deaf: { ...BASE, noteLatePull: 0, noteDrift: 0, noteGone: 0, noteItem: 0, noteCross: 0, priceHolds: 0, priceQuits: 0, priceElasticity: 0, wrongPriceNoteQuits: 0, chase: 0, rebate: 0, pushbackCreep: 0, pushbackRise: 0 },
  // a control for how a moved price is read (worth.mjs): the typical world, but an account moved to today's price
  // keeps buying every unit it bought, and none leaves over it
  units_stay: { ...BASE, priceElasticity: 0, priceQuits: 0 },
};

function h32(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const usd = (c) => `${c < 0 ? "-" : ""}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;
const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const csv = (rows) => rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
const mdy = (d) => { const [y, m, dd] = dateOf(d).split("-"); return `${m}/${dd}/${y}`; };
const quarterOf = (d) => { const [y, m] = dateOf(d).split("-").map(Number); return `${y}Q${Math.floor((m - 1) / 3) + 1}`; };

export class World {
  constructor(company, { seed = 1, physics = PHYSICS.typical } = {}) {
    this.c = company; this.seed = seed; this.p = physics;
    this.day = -HISTORY_DAYS - 1;
    this.invoices = []; this.credits = []; this.bills = []; this.savedLog = []; this.heard = []; this.queue = new Map();
    this.truth = new Map();   // account -> [[day, state]], each change
    this.accounts = []; this.pending = []; this.tier = {}; this.spend = {}; this.rollback = {};
    this.invNo = company.firstInvoice ?? 20000; this.billNo = 4000;
    const u = this.u.bind(this);
    this.items = new Map(company.items.map(([code, name, cost, supplier, extra = {}]) => [code, { code, name, cost, supplier, markup: 1.25 + 0.2 * u("markup", code), ...extra }]));
    this.sold = [...this.items.values()].filter((i) => !i.material);
    // each supplier raises its costs about once a year; a maker raises its own list once a year ("HOUSE")
    this.events = [];
    const groups = [...new Set([...this.items.values()].map((i) => i.supplier))];
    for (const g of groups) {
      for (let e = -HISTORY_DAYS + 30 + Math.floor(u("rise0", g) * 200), k = 0; e < 400; e += 330 + Math.floor(u("riseN", g, k) * 70), k++) {
        this.events.push({ group: g, day: e, pct: 0.03 + 0.04 * u("risePct", g, k) });
      }
    }
    // a few single products creep up on their own, before and after the company signs
    const creepable = [...this.items.values()].filter((i) => !company.maker || i.material);
    this.creeps = [-45, 30, 95].map((day, k) => ({ code: creepable[Math.floor(u("creepWhich", k) * creepable.length)].code, day: day + Math.floor(u("creepDay", k) * 20), pct: 0.04 + 0.05 * u("creepPct", k) }));
    const n0 = Math.round(company.accounts * 0.75);
    for (let i = 0; i < company.accounts; i++) this.join(i < n0 ? -HISTORY_DAYS + Math.floor(u("join0", i) * 20) : -HISTORY_DAYS + 20 + Math.floor(u("joinH", i) * (HISTORY_DAYS - 60)));
  }

  u(...k) { return h32(`${this.seed}|${k.join("|")}`); }
  /** A standard normal draw, from two of the above. */
  z(...k) { return Math.sqrt(-2 * Math.log(Math.max(1e-12, this.u(...k, "a")))) * Math.cos(2 * Math.PI * this.u(...k, "b")); }

  join(day) {
    const c = this.c, i = this.accounts.length + this.pending.length, u = (...k) => this.u("acct", i, ...k);
    const kinds = Object.keys(c.kinds), kind = kinds[Math.floor(u("kind") * kinds.length)];
    const line = this.sold.filter((it) => !c.kinds[kind].length || c.kinds[kind].includes(it.code));
    const pool = [...line], basket = [];
    for (let n = Math.min(pool.length, 3 + Math.floor(u("n") * 5)); basket.length < n;) basket.push(pool.splice(Math.floor(u("pick", basket.length) * pool.length), 1)[0]);
    const w = basket.map((_, k) => 0.4 + u("w", k)), W = w.reduce((s, x) => s + x, 0);
    const name = c.names[i % c.names.length] + (i >= c.names.length ? ` ${Math.floor(i / c.names.length) + 1}` : "");
    const a = {
      i, name, no: `${c.accountPrefix ?? "C"}-${1000 + i}`, kind, joined: day, state: "loyal",
      gap: c.gaps[Math.floor(u("gap") * c.gaps.length)], sigma: 0.12 + 0.25 * u("sigma"),
      size: Math.round(c.size * Math.exp(0.7 * this.z("acct", i, "size")) * 100),
      basket: basket.map((it, k) => ({ code: it.code, share: w[k] / W, dropped: false, mult: 1 })),
      // what it could buy here and buys elsewhere: the products of its own line it never took, if it uses them at all
      need: line.filter((it) => !basket.includes(it) && u("need", it.code) < this.p.crossNeed).map((it) => it.code),
      payLag: u("slow") < 0.12 ? 50 + 25 * u("lag") : 20 + 18 * u("lag"), paysFaster: false,
      email: u("email") < 0.8, stuck: {}, onPurpose: {}, next: day + 1 + Math.floor(u("first") * 6), pauseUntil: null,
    };
    this.pending.push(a);
  }

  setState(a, state, d) { if (a.state !== state) { a.state = state; this.truth.get(a.name).push([d, state]); } }
  truthOf(who, d) { const t = this.truth.get(who) ?? []; let s = null; for (const [day, st] of t) if (day <= d) s = st; return s; }

  /** What a product costs from its supplier that day: its rises, and a creep unless the supplier took some back. */
  cost(code, d, { creep = true, rolled = true } = {}) {
    const it = this.items.get(code);
    let c = it.cost;
    for (const e of this.events) if (e.group === it.supplier && e.day <= d) c *= 1 + e.pct * (rolled && this.rollback[`rise|${e.group}|${e.day}`] <= d ? 0.5 : 1);
    if (creep) for (const e of this.creeps) if (e.code === code && e.day <= d) c *= 1 + e.pct * (rolled && this.rollback[`creep|${code}`] <= d ? 0.5 : 1);
    return Math.round(c);
  }
  /** The list price that day: cost at the markup, two weeks behind a rise; a maker's own list rises once a year. */
  list(code, d) {
    const it = this.items.get(code);
    if (this.c.maker) { let p = it.price; for (const e of this.events) if (e.group === "HOUSE" && e.day <= d) p *= 1 + e.pct; return Math.round(p / 5) * 5; }
    let c = it.cost;
    for (const e of this.events) if (e.group === it.supplier && e.day + 14 <= d) c *= 1 + e.pct;
    return Math.round((c * it.markup) / 5) * 5;
  }
  group(code) { return this.c.maker ? "HOUSE" : this.items.get(code).supplier; }
  price(a, code, d) { const s = a.stuck[this.group(code)]; return this.list(code, s != null ? Math.min(s, d) : d); }

  intervene(x) {
    if (!TYPES.includes(x.type)) throw new Error(`nothing in the world answers "${x.type}"`);
    const day = Math.max(x.day, this.day + 1);
    this.queue.set(day, [...(this.queue.get(day) ?? []), { ...x, day }]);
  }

  apply(x, d) {
    const p = this.p, a = this.accounts.find((y) => y.name === x.who), u = (...k) => this.u("answer", x.type, x.who, x.id ?? d, ...k);
    this.heard.push({ ...x, state: a ? a.state : null, dropped: Boolean(a?.basket.find((y) => y.code === x.item)?.dropped), behind: Boolean(a && (x.codes ?? []).some((k) => a.stuck[this.group(k)] != null)) });
    switch (x.type) {
      case "note_late": {   // a reminder or a win-back note reaches a buyer
        if (!a) return;
        if (a.state === "drifting" && u() < p.noteDrift) { this.setState(a, "loyal", d); a.next = d + 1 + Math.floor(u("when") * 4); }
        else if (a.state === "gone" && u() < p.noteGone) { this.setState(a, "loyal", d); a.next = d + 2 + Math.floor(u("when") * 6); }
        // a loyal account that is only late orders a little sooner: an order moved, not an order made
        else if (a.state === "loyal" && a.next > d + 3 && u() < p.noteLatePull) a.next = d + 1 + Math.floor(u("when") * 3);
        return;
      }
      case "note_item": { const b = a?.basket.find((y) => y.code === x.item); if (b?.dropped && a.state !== "gone" && u() < p.noteItem) b.dropped = false; return; }
      case "note_cross": {
        if (a && a.state === "loyal" && a.need.includes(x.item) && u() < p.noteCross) {
          a.need = a.need.filter((k) => k !== x.item);
          a.basket.push({ code: x.item, share: 0.12 + 0.1 * u("share"), dropped: false, mult: 1 });
        }
        return;
      }
      case "note_price": {   // the buyer is told its prices will rise; where the price was left on purpose, some walk
        if (!a) return;
        const wrong = (x.codes ?? []).some((k) => a.onPurpose[this.group(k)]);
        if (wrong && a.state === "loyal" && u() < p.wrongPriceNoteQuits) this.setState(a, "drifting", d);
        return;
      }
      case "price_applied": {   // the owner changes the account's prices in their own system
        if (!a) return;
        if (u("holds") >= p.priceHolds) return;   // it refuses the new price, and the owner leaves it where it was
        for (const g of new Set((x.codes ?? []).map((k) => this.group(k)))) {
          if (a.stuck[g] == null) continue;
          const rose = (x.codes ?? []).filter((k) => this.group(k) === g).map((k) => this.list(k, d) / this.list(k, a.stuck[g]) - 1)[0] ?? 0;
          delete a.stuck[g];
          // the units it needs stay its own: the dollars it spends rise with the price, less the units it gives up
          for (const b of a.basket) if (this.group(b.code) === g) b.mult *= (1 + rose) * (1 - p.priceElasticity * rose);
        }
        if (a.state === "loyal" && u() < p.priceQuits) this.setState(a, "drifting", d);
        return;
      }
      case "chase": {   // a note about invoices past their terms
        if (!a || a.paysFaster || u() >= p.chase) return;
        a.paysFaster = true;
        for (const v of this.invoices) if (v.who === a.name && v.paidDay > d + 6) { const was = v.paidDay; v.paidDay = d + 3 + Math.floor(u("open", v.no) * 4); this.savedLog.push({ day: v.paidDay, kind: "cash", cents: Math.round((v.cents * (was - v.paidDay) * 0.05) / 365) }); }
        return;
      }
      case "rebate_claimed": {   // the owner asks the supplier for a credit it owes
        for (const o of this.owed ?? []) if (o.supplier === x.who && !o.asked) {
          o.asked = true;
          if (u(o.q) < p.rebate) this.credit(o, d + 10 + Math.floor(u("when", o.q) * 10), true);
        }
        return;
      }
      case "pushback": {   // the owner asks a supplier to take back a rise on one product
        const creep = this.creeps.find((e) => e.code === x.item && e.day <= d);
        if (creep) { if (this.rollback[`creep|${x.item}`] == null && u() < p.pushbackCreep) this.rollback[`creep|${x.item}`] = d + 7; return; }
        const it = this.items.get(x.item), rise = it && [...this.events].reverse().find((e) => e.group === it.supplier && e.day <= d);
        if (rise && this.rollback[`rise|${rise.group}|${rise.day}`] == null && u() < p.pushbackRise) this.rollback[`rise|${rise.group}|${rise.day}`] = d + 7;
        return;
      }
    }
  }

  credit(o, day, claimed) {
    this.creditsDue = [...(this.creditsDue ?? []), { ...o, day, claimed }];
  }

  step(d) {
    const p = this.p;
    // accounts that open today
    for (const a of this.pending.filter((x) => x.joined <= d)) { this.accounts.push(a); this.truth.set(a.name, [[d, "loyal"]]); }
    this.pending = this.pending.filter((x) => x.joined > d);
    if (d > -HISTORY_DAYS + 60 && this.u("new", d) < (p.newAccountsAYear * this.c.accounts) / 365) this.join(d + 1);
    // a supplier's rise, or the maker's own: most accounts follow the list, some are left behind, some of those on purpose
    for (const e of this.events) if (e.day === d) for (const a of this.accounts) {
      if (a.stuck[e.group] == null && this.u("stuck", a.i, e.group, e.day) < (e.group === "HOUSE" ? p.forgetOwnList : p.forget)) { a.stuck[e.group] = d - 1; a.onPurpose[e.group] = this.u("purpose", a.i, e.group, e.day) < p.onPurpose; }
    }
    for (const x of this.queue.get(d) ?? []) this.apply(x, d);
    this.queue.delete(d);

    for (const a of this.accounts) {
      const u = (...k) => this.u("day", a.i, d, ...k);
      if (a.state === "loyal") {
        if (u("drift") < p.driftStart) this.setState(a, "drifting", d);
        else if (u("pause") < p.pauseStart) { this.setState(a, "paused", d); a.pauseUntil = d + p.pauseDays[0] + Math.floor(u("pauseLen") * (p.pauseDays[1] - p.pauseDays[0])); }
      } else if (a.state === "drifting") {
        if (u("gone") < p.driftToGone) this.setState(a, "gone", d);
        else if (u("back") < p.driftToLoyal) this.setState(a, "loyal", d);
      } else if (a.state === "gone") {
        if (u("return") < p.goneToLoyal) { this.setState(a, "loyal", d); a.next = d + 1 + Math.floor(u("when") * 5); }
      } else if (a.state === "paused" && d >= a.pauseUntil) { this.setState(a, "loyal", d); a.next = d + Math.floor(u("when") * 4); }
      for (const b of a.basket) {
        if (!b.dropped && u("drop", b.code) < p.itemDrop && a.basket.filter((y) => !y.dropped).length > 1) { b.dropped = true; b.since = d; }
        else if (b.dropped && u("undrop", b.code) < p.itemBack) b.dropped = false;
      }
      if (a.state === "loyal" && a.need.length && u("adopt") < p.crossAdopt * a.need.length) {
        const k = a.need.splice(Math.floor(u("adoptWhich") * a.need.length), 1)[0];
        a.basket.push({ code: k, share: 0.12 + 0.1 * u("adoptShare"), dropped: false, mult: 1 });
      }
      if (d < a.next) continue;
      // an order falls due: a weekend's waits for Monday; a paused or gone account places none
      if (weekday(d) === 0 || weekday(d) === 6) { a.next = d + (weekday(d) === 6 ? 2 : 1); continue; }
      const gap = Math.max(2, Math.round(a.gap * (a.state === "drifting" ? 1.8 : 1) * Math.exp(a.sigma * this.z("gap", a.i, d))));
      a.next = d + gap;
      if (a.state === "gone" || a.state === "paused") continue;
      if (a.state === "drifting" && u("elsewhere") < 0.4) continue;
      const target = a.size * (a.state === "drifting" ? 0.6 : 1) * Math.exp(0.18 * this.z("size", a.i, d));
      const lines = [];
      for (const b of a.basket) {
        if (b.dropped || u("skip", b.code) < 0.15) continue;
        const unit = this.price(a, b.code, d);
        const qty = Math.max(1, Math.round((target * b.share * b.mult) / unit));
        lines.push({ code: b.code, qty, unit });
      }
      if (!lines.length) continue;
      const cents = lines.reduce((s, l) => s + l.qty * l.unit, 0);
      const lagWas = Math.max(3, Math.round(a.payLag * Math.exp(0.15 * this.z("lag", a.i, d))));
      const lag = a.paysFaster ? Math.max(3, Math.round(30 + (lagWas - 30) * 0.5)) : lagWas;
      if (lag < lagWas) this.savedLog.push({ day: d + lag, kind: "cash", cents: Math.round((cents * (lagWas - lag) * 0.05) / 365) });
      this.invoices.push({ no: String(++this.invNo), day: d, who: a.name, whoNo: a.no, lines, cents, due: d + 30, paidDay: d + lag });
      // some of one line comes back: a credit under its own number, days after the order it is for, and never an order.
      // Every draw is keyed, so nothing else in the world moves for it
      if (u("sent back") < p.sentBack) {
        const l = lines[Math.floor(u("which back") * lines.length)], qty = -Math.max(1, Math.round(l.qty * 0.5 * u("how much back"))), day = d + 2 + Math.floor(u("when back") * (p.sentBackDays - 1));
        this.credits.push({ no: `CM${700 + this.credits.length}`, of: String(this.invNo), day, who: a.name, whoNo: a.no, lines: [{ code: l.code, qty, unit: l.unit }], cents: qty * l.unit, credit: true });
      }
    }

    // each Monday the company buys what it sold the week before (a maker: the materials that went into it)
    if (weekday(d) === 1) {
      const need = new Map();
      for (const v of this.invoices) if (v.day >= d - 7 && v.day < d) for (const l of v.lines) {
        const bom = this.items.get(l.code).bom;
        if (bom) for (const [m, per] of Object.entries(bom)) need.set(m, (need.get(m) ?? 0) + l.qty * per);
        else need.set(l.code, (need.get(l.code) ?? 0) + l.qty);
      }
      const bySup = new Map();
      for (const [code, q] of need) { const it = this.items.get(code); bySup.set(it.supplier, [...(bySup.get(it.supplier) ?? []), { code, qty: Math.max(1, Math.round(q)) }]); }
      for (const [sup, ls] of [...bySup].sort()) {
        const no = `B-${++this.billNo}`;
        for (const l of ls.sort((x, y) => (x.code < y.code ? -1 : 1))) {
          const unit = this.cost(l.code, d);
          const kept = this.cost(l.code, d, { rolled: false });
          if (kept > unit) this.savedLog.push({ day: d, kind: "cost", cents: (kept - unit) * l.qty });
          this.bills.push({ no, day: d, supplier: sup, code: l.code, what: this.items.get(l.code).name, qty: l.qty, unit, cents: unit * l.qty });
          const q = quarterOf(d);
          this.spend[`${sup}|${q}`] = (this.spend[`${sup}|${q}`] ?? 0) + unit * l.qty;
        }
      }
    }
    // a quarter ends: a supplier with a volume tier owes its credit, and sends it only some of the time
    if (quarterOf(d) !== quarterOf(d + 1)) for (const r of this.c.rebates ?? []) {
      const q = quarterOf(d), spent = this.spend[`${r.supplier}|${q}`] ?? 0;
      if (this.tier[r.supplier] == null) { if (d > -HISTORY_DAYS + 100) this.tier[r.supplier] = Math.floor((spent * 0.7) / 100000) * 100000; continue; }
      if (spent < this.tier[r.supplier] || !this.tier[r.supplier]) continue;
      const o = { supplier: r.supplier, q, cents: Math.round(spent * r.rate), asked: false };
      if (this.u("credit", r.supplier, q) < this.p.creditComes) this.credit(o, d + 20 + Math.floor(this.u("creditDay", r.supplier, q) * 15), false);
      else this.owed = [...(this.owed ?? []), o];
    }
    for (const o of (this.creditsDue ?? []).filter((x) => x.day === d)) {
      this.bills.push({ no: `CR-${o.q}`, day: d, supplier: o.supplier, code: "REBATE", what: `Volume rebate ${o.q}`, qty: 1, unit: -o.cents, cents: -o.cents, credit: true });
      if (o.claimed) this.savedLog.push({ day: d, kind: "rebate", cents: o.cents });
    }
  }

  advanceTo(day) { while (this.day < day) this.step(++this.day); return this; }

  /** The invoices and the credits up to a day, in the order a system writes them out. */
  papers(until) { return [...this.invoices, ...this.credits].filter((v) => v.day <= until).sort((a, b) => a.day - b.day); }

  sales(from, to) { let s = 0; for (const v of [...this.invoices, ...this.credits]) if (v.day >= from && v.day < to) s += v.cents; return s; }
  saved(from, to) { let s = 0; for (const x of this.savedLog) if (x.day >= from && x.day < to) s += x.cents; return s; }

  /** The tiers the owner would tell us about at setup, as the product's setup keeps them. */
  rebateSetup() {
    return (this.c.rebates ?? []).filter((r) => this.tier[r.supplier]).map((r) => ({ supplier: r.supplier, quarter_threshold_usd: this.tier[r.supplier] / 100, rate: r.rate, since: dateOf(-HISTORY_DAYS + 120) }));
  }

  /**
   * The owner's exports on the morning of `day`: everything through the day before. `full` is an invoice register
   * with every column the importer knows; `qbo` is the "Sales by Customer Detail" report an accounting system gives,
   * grouped by customer, with no due date and no paid date.
   */
  files(day, format = "full") {
    const until = day - 1, name = (code) => this.items.get(code).name;
    const vs = this.papers(until);
    let invoices;
    if (format === "qbo") {
      const rows = [[this.c.business], ["Sales by Customer Detail"], [`${mdy(-HISTORY_DAYS)} - ${mdy(until)}`], [],
        ["", "Date", "Transaction Type", "Num", "Product/Service", "Memo/Description", "Qty", "Sales Price", "Amount", "Balance"]];
      const by = new Map();
      for (const v of vs) by.set(v.who, [...(by.get(v.who) ?? []), v]);
      for (const [who, list] of [...by].sort()) {
        rows.push([who]);
        let bal = 0;
        for (const v of list) for (const l of v.lines) { bal += l.qty * l.unit; rows.push(["", mdy(v.day), v.credit ? "Credit Memo" : "Invoice", v.no, `${l.code} ${name(l.code)}`, name(l.code), l.qty, usd(l.unit), usd(l.qty * l.unit), usd(bal)]); }
        rows.push([`Total for ${who}`, "", "", "", "", "", "", "", usd(bal), ""]);
      }
      invoices = csv(rows);
    } else {
      invoices = csv([["Invoice No", "Invoice Date", "Customer", "Customer No", "Product Code", "Product", "Qty", "Unit Price", "Line Amount", "Terms", "Due Date", "Paid Date"],
        ...vs.flatMap((v) => v.lines.map((l) => [v.no, dateOf(v.day), v.who, v.whoNo, l.code, name(l.code), l.qty, usd(l.unit), usd(l.qty * l.unit), v.credit ? "" : "Net 30", v.credit ? "" : dateOf(v.due), v.credit ? dateOf(v.day) : v.paidDay <= until ? dateOf(v.paidDay) : ""]))]);
    }
    const bs = this.bills.filter((b) => b.day <= until);
    const bills = csv([["Bill No", "Bill Date", "Supplier", "Product Code", "Product", "Qty", "Unit Cost", "Amount"],
      ...bs.map((b) => [b.no, dateOf(b.day), b.supplier, b.code, b.what, b.qty, usd(b.unit), usd(b.cents)])]);
    const bank = [];
    for (const v of vs) if (v.paidDay <= until) bank.push([v.paidDay, `ACH CREDIT ${v.who.toUpperCase().replace(/[^A-Z0-9& ]/g, "")} INV ${v.no}`, v.cents]);
    const billTotals = new Map();
    for (const b of bs) billTotals.set(`${b.no}|${b.day}|${b.supplier}`, (billTotals.get(`${b.no}|${b.day}|${b.supplier}`) ?? 0) + b.cents);
    for (const [k, cents] of billTotals) { const [no, d, sup] = k.split("|"); if (+d + 30 <= until && cents > 0) bank.push([+d + 30, `ACH DEBIT ${sup} BILL ${no}`, -cents]); }
    for (let d = -HISTORY_DAYS; d <= until; d++) {
      const dom = +dateOf(d).slice(8);
      for (const t of this.c.tools ?? []) if (dom === t.day) bank.push([d, t.statement, -t.monthly_usd * 100]);
      if (dom === 1) bank.push([d, "COMMERCIAL RENT ACH", -this.c.rent * 100]);
      if (weekday(d) === 5 && Math.floor((d + HISTORY_DAYS) / 7) % 2 === 0) bank.push([d, "PAYROLL SERVICE NET PAY", -this.c.payroll * 100]);
    }
    bank.sort((x, y) => x[0] - y[0] || (x[1] < y[1] ? -1 : 1));
    let bal = this.c.openingBalance * 100;
    const lines = bank.map(([d, desc, cents]) => { bal += cents; return [dateOf(d), desc, usd(cents), usd(bal)]; });
    return { invoices, bills, statement: csv([["Posting Date", "Description", "Amount", "Balance"], ...lines.reverse()]) };
  }
}
