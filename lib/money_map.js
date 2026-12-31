/**
 * The business as it runs, drawn with its own names (docs/build/ONTOLOGY.md, "The business as it runs"): who it buys from, what it sells, who
 * buys it, and the things only this shop has, each joined to what it touches. A line is as thick as the money that went along it in the last
 * year, and what is wrong now is red where it is wrong: on the name, and on the line that broke.
 *
 *   moneyMap(ont, { gaps })     { lanes, lines, by, from, to } or null where nothing on the map is joined by name.
 *                               lanes: [{ kind, nodes, more }], left to right; a node: { id, kind, key, title, worth, state, gaps, rests, runs, on, left, right }, on being which
 *                               lines its own goods run along, to both ends
 *                               a sheet joined to nothing is read by its own columns: who each line is for stands before it and where it stands after it
 *                               (columns: Map(lane's kind -> { prop, name, plural, of: the sheet, party }))
 *                               lines: [{ a, b, worth, broken, last }], a the node on the left; broken: "stopped", "dearer", "waits" (for a line past its day) or null; by: "usd", or "count" where amounts are
 *                               hidden for this person or there are none
 *   moneyMapHtml(map, ont, { href, next })     the drawing, with next (what is missing) beside it; pressed, a name says what rests on it
 *                               (assets/money-map.js)
 *
 * The year is the 365 days to the last invoice, and a sum has what came back taken off, as the customers' list counts it (lib/firstrun.js).
 * A freight or a fee line is no thing that is sold, so it is on no line here. What a person's role hides is hidden: the map given is theirs.
 * Only what the files say: "only from them" means no bill of the year for it is from anybody else.
 * Pure: no clock, no storage, no network.
 */
import { fold } from "./trade_words.js";
import { dayShort } from "./day_said.js";
import { kindTile } from "./icons.js";
import { PARTY } from "./sheet_gaps.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const DAY = 86400000, no = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const n = (x) => Math.round(x).toLocaleString("en-US"), many = (k, one, more = `${one}s`) => `${n(k)} ${Math.round(k) === 1 ? one : more}`;
const usd = (x) => `$${n(x)}`, cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** How many names a lane has room for, how many of those are there because something is wrong, and how many lanes fit beside what is missing. */
export const ROOM = { names: 7, wrong: 5, lanes: 4, few: 5, lines: 4 };
export const WEEKS = 13;
const MORE = "~more";
/** The kinds that stand in a lane of their own; every other shared kind is what a line is made of (an order, a bill, a price). */
const BASE = ["supplier", "item", "customer"];
/** A column that says how far along a line is, or where. */
const STAGE = /\b(?:status|stage|step|state|action|where|how far|station|bench|press|machine|bay|line|location|department|dept|crew|weekday)\b/;
const idOf = (kind, key) => `${kind}|${key}`;

/** What is wrong with it in a few words, from the gap itself, where there is room for only that. */
const SHORT = {
  quiet: (g) => (g.pic?.[1] ? `Quiet ${g.pic[1][1]}` : "Gone quiet"),
  unpaid: (g) => (g.worth ? `${usd(g.worth)} ${g.stake || "unpaid"}` : "Past due"),
  dropped: (_, same) => `Dropped ${same.length === 1 ? "an item" : many(same.length, "item")}`,
  cost_up: () => "Raised your cost",
};
const stateOf = (gaps, x, asOf) => {
  const g = gaps[0]; if (!g) return "";
  if (SHORT[g.kind]) return SHORT[g.kind](g, gaps.filter((y) => y.kind === g.kind));
  // a line of their own sheet: its own day that has gone by, or its own count
  if (g.short?.says) return g.short.says;
  const v = g.short && x?.[g.short.p]; return v == null || v === false ? "Needs a look" : g.short.date ? `Past ${dayShort(v, g.short.day ?? asOf)}` : "Running low";
};

export function moneyMap(ont, { gaps = [] } = {}) {
  const hid = (kind, p) => ont.hides?.(kind, p) ?? false, asOf = ont.asOf, end = asOf ? no(asOf) : null;
  const lately = (x) => end != null && x.date && end - no(x.date) < 365 && no(x.date) <= end;
  const things = new Map(), pairs = new Map(), runs = new Map();
  const put = (kind, x) => { const id = idOf(kind, x._key); if (!things.has(id)) things.set(id, { id, kind, key: x._key, title: String(x._title ?? x._key), x, worth: 0 }); return id; };
  const pair = (a, b) => { const k = `${a}\n${b}`; return pairs.get(k) ?? pairs.set(k, { a, b, worth: 0, last: null }).get(k); };
  const run = (id, date, w) => { const i = WEEKS - 1 - Math.floor((end - no(date)) / 28); if (i >= 0) { (runs.get(id) ?? runs.set(id, Array(WEEKS).fill(0)).get(id))[i] += w; } };
  const sold = !hid("order_line") && ont.things("order_line").length > 0, bought = !hid("supplier_bill") && !hid("supplier") && ont.things("supplier_bill").length > 0;
  const by = sold && !hid("order_line", "amount_usd") ? "usd" : "count", costs = by === "usd" && !hid("supplier_bill", "amount_usd");
  // ── what was sold, to whom ──
  if (sold) for (const it of ont.things("item")) {
    if (it.charge) continue;
    for (const l of ont.linked(it, "line_item", { back: by === "usd" })) {
      const who = l.account == null ? null : ont.get("customer", ont.same("customer", l.account)); if (!who) continue;
      const a = put("item", it), b = put("customer", who), p = pair(a, b);
      if (l.date && (!p.last || l.date > p.last)) p.last = l.date;
      if (!lately(l)) continue;
      const w = by === "usd" ? l.amount_usd ?? 0 : 1; p.worth += w; run(a, l.date, w); run(b, l.date, w);
    }
  }
  // ── what was bought, from whom ──
  const from = new Map();   // item key -> the suppliers billed for it this year
  if (bought) for (const it of ont.things("item")) for (const l of ont.linked(it, "bill_item")) {
    const who = l.supplier == null ? null : ont.get("supplier", ont.same("supplier", l.supplier)); if (!who || it.charge) continue;
    const p = pair(put("supplier", who), put("item", it));
    if (l.date && (!p.last || l.date > p.last)) p.last = l.date;
    if (!lately(l)) continue;
    const w = costs ? (l.credit ? -1 : 1) * Math.abs(l.amount_usd ?? 0) : 1; p.worth += w; run(p.a, l.date, w); (from.get(p.b) ?? from.set(p.b, new Set()).get(p.b)).add(p.a);
  }
  const base = BASE.filter((k) => (k === "supplier" ? bought : sold || (k === "item" && bought)) && [...things.values()].some((t) => t.kind === k));
  // ── the kinds only this shop has, beside what they are joined to ──
  const wrong = Map.groupBy(gaps.filter((g) => g.about?.kind), (g) => g.about.kind), own = Object.keys(ont.kinds).filter((k) => (ont.kinds[k].own || ont.kinds[k].piece) && !hid(k) && (ont.kinds[k].piece ? ont.kinds[k].rows.some((r) => r.name) : ont.things(k).length));
  // what a piece of software keeps is on the map by its name (lib/with_built.js); anything else is a thing of the map's own
  const rowsOf = new Map(own.map((k) => [k, ont.kinds[k].piece ? ont.kinds[k].rows.map((r, i) => ({ _key: String(i), _title: r.name, to: r.to })) : ont.things(k)]));
  const ties = (k) => (ont.kinds[k].piece
    ? [...Map.groupBy(rowsOf.get(k).flatMap((x) => x.to.map(([to, name]) => ({ to, x, y: ont.get(to, ont.same(to, name)) }))).filter((t) => t.y), (t) => t.to)].map(([to, ts]) => ({ k, to, on: ts.map((t) => [t.x, t.y]) }))
    : ont.linksOf(k).filter((l) => !l.back && l.to !== k && !ont.kinds[l.to]?.piece).map((l) => ({ k, to: l.to, on: ont.things(k).flatMap((x) => ont.linked(x, l.link).map((y) => [x, y])) })));
  const joins = own.flatMap(ties).filter((j) => j.on.length && !hid(j.to) && (BASE.includes(j.to) || own.includes(j.to)));
  const first = (p, q) => Number(wrong.has(q.k)) - Number(wrong.has(p.k)) || q.on.length - p.on.length, lanes = [...base];
  if (!lanes.length && joins.length) { const j = [...joins].sort(first)[0]; lanes.push(j.k, j.to); }
  // beside suppliers, items and customers, a lane of their own is worth its room from a few names up, or where something in it is wrong
  // nor one that says the names beside it over again (a list with one line for each customer, called by the customer)
  const echo = (k) => joins.some((j) => (j.k === k && j.on.length > 1 && j.on.filter(([x, y]) => fold(x._title) === fold(y._title)).length > j.on.length / 2));
  const thin = (k) => base.length > 1 && own.includes(k) && !wrong.has(k) && (rowsOf.get(k).length < ROOM.few || echo(k));
  const drawn = new Set(lanes.slice(1).map((k, i) => `${lanes[i]}>${k}`));
  for (let more = true; more && lanes.length && lanes.length < ROOM.lanes;) {
    more = false;
    for (const j of [...joins].sort(first)) {
      const [has, adds] = lanes.includes(j.k) ? [j.k, j.to] : [j.to, j.k]; if (!lanes.includes(has) || lanes.includes(adds) || thin(adds)) continue;
      if (lanes.at(-1) === has) lanes.push(adds); else if (lanes[0] === has) lanes.unshift(adds); else continue;
      more = true; break;
    }
  }
  // ── and what a sheet of theirs says of its own lines: who each is for before it, and where it stands after it ──
  if (!lanes.length && own.length) lanes.push([...own].sort((p, q) => Number(wrong.has(q)) - Number(wrong.has(p)) || rowsOf.get(q).length - rowsOf.get(p).length)[0]);
  const columns = new Map(), lead = lanes.find((k) => own.includes(k) && !ont.kinds[k].piece);
  const column = (test, most) => {
    const xs = rowsOf.get(lead), tied = new Set(joins.filter((j) => j.k === lead).map((j) => j.link));
    return Object.entries(ont.propertiesOf(lead)).filter(([p, f]) => f.type === "text" && !hid(lead, p) && p !== ont.kinds[lead].keyProp && p !== ont.kinds[lead].key && p !== ont.kinds[lead].title && !tied.has(`${lead}__${p}`) && ![...columns.values()].some((c) => c.prop === p))
      .map(([p]) => ({ prop: p, words: p.replace(/_/g, " "), vals: xs.map((x) => String(x[p] ?? "").trim()) }))
      .map((c) => ({ ...c, on: c.vals.filter(Boolean).length, of: new Set(c.vals.filter(Boolean).map((v) => v.toLowerCase())).size }))
      .filter((c) => c.on >= 2 && c.on >= xs.length / 2 && c.of <= most(c.on) && test(c)).sort((p, q) => p.of - q.of)[0];
  };
  // a list with no name of its own for each line, under "Name", names who it is for
  const isParty = (words) => PARTY.test(words) || (words === "name" && ont.kinds[lead].keyProp === "entry");
  const beside = (c, right) => {
    if (!c || lanes.length >= ROOM.lanes) return;
    const kind = `${lead}.${c.prop}`; columns.set(kind, { prop: c.prop, name: c.words, plural: cap(c.words).replace(/^Column ([a-z])$/, (_, x) => `Column ${x.toUpperCase()}`), of: lead, party: isParty(c.words) }); if (right) lanes.push(kind); else lanes.unshift(kind);
    rowsOf.get(lead).forEach((x, i) => { const v = c.vals[i], id = put(lead, x); if (!v) return; const y = put(kind, { _key: v.toLowerCase(), _title: v }), p = right ? pair(id, y) : pair(y, id); p.tie = 1; });
  };
  if (lead && lanes[0] === lead) beside(column((c) => isParty(c.words), () => Infinity), false);
  if (lead && lanes.at(-1) === lead) beside(column((c) => c.of > 1 && !isParty(c.words) && STAGE.test(c.words), (n) => Math.max(6, n / 2)) ?? column((c) => c.of > 1 && !isParty(c.words), (n) => Math.min(6, n * 0.7)), true);
  if (lanes.length < 2) return null;
  for (const j of joins) {
    const i = lanes.indexOf(j.k), to = lanes.indexOf(j.to); if (i < 0 || to < 0 || Math.abs(i - to) !== 1 || drawn.has(`${lanes[Math.min(i, to)]}>${lanes[Math.max(i, to)]}`) && base.includes(j.k)) continue;
    for (const [x, y] of j.on) { const a = put(j.k, x), b = put(j.to, y), p = i < to ? pair(a, b) : pair(b, a); p.tie = (p.tie ?? 0) + 1; }
    // one that is joined to nothing still stands in its lane
    for (const x of rowsOf.get(j.k)) put(j.k, x);
  }
  const at = new Map(lanes.map((k, i) => [k, i])), all = [...pairs.values()].map((p) => ({ ...p, worth: Math.max(0, p.worth) })).filter((p) => at.get(things.get(p.b).kind) - at.get(things.get(p.a).kind) === 1);
  // ── what is wrong, and with which ──
  const waits = (kind) => kind === "customer" || Boolean(columns.get(kind)?.party), about = new Map(), broken = new Map(), aside = new Set(), tell = (id, g) => { if (things.has(id)) (about.get(id) ?? about.set(id, []).get(id)).push(g); };
  for (const g of gaps) {
    if (!g.about?.kind || !at.has(g.about.kind)) continue;
    if (g.about.key != null) {
      const id = idOf(g.about.kind, g.about.key); tell(id, g);
      for (const k of g.hits ?? []) { const it = idOf("item", k); if (!things.has(it)) continue; aside.add(it); broken.set(g.about.kind === "customer" ? `${it}\n${id}` : `${id}\n${it}`, g.about.kind === "customer" ? "stopped" : "dearer"); }
    } else for (const k of g.hits ?? []) {
      const id = idOf(g.about.kind, k); tell(id, g);
      // a line of theirs past its day is somebody's: the red runs to who waits for it
      for (const p of all) if ((p.a === id || p.b === id) && things.has(id) && waits(things.get(p.a === id ? p.b : p.a).kind)) broken.set(`${p.a}\n${p.b}`, "waits");
    }
  }
  // a name is worth what left it, or what came to it where nothing leaves
  const leaves = Map.groupBy(all, (p) => p.a), comes = Map.groupBy(all, (p) => p.b), sum = (ps) => (ps ?? []).reduce((t, p) => t + p.worth, 0);
  for (const t of things.values()) t.worth = t.kind === "customer" ? sum(comes.get(t.id)) : sum(leaves.get(t.id));
  const laneOf = (kind) => {
    const xs = [...things.values()].filter((t) => t.kind === kind), tied = (t) => [...(leaves.get(t.id) ?? []), ...(comes.get(t.id) ?? [])].reduce((s, p) => s + (p.tie ?? 0), 0);
    const order = (p, q) => q.worth - p.worth || tied(q) - tied(p) || p.title.localeCompare(q.title);
    const bad = [...about.keys()].map((id) => things.get(id)).filter((t) => t.kind === kind), touched = [...aside].map((id) => things.get(id)).filter((t) => t.kind === kind && !bad.includes(t));
    const named = new Set([...bad.slice(0, ROOM.wrong), ...touched.slice(0, Math.max(0, ROOM.wrong - bad.length))]);
    // one name left over is named: a box that says "1 more" takes the room of its name
    const room = xs.length === ROOM.names + 1 ? xs.length : ROOM.names;
    for (const t of xs.filter((t) => t.worth > 0 || !BASE.includes(kind) || t.kind === "supplier").sort(order)) { if (named.size >= room) break; named.add(t); }
    return { kind, nodes: [...named].sort(order), left: xs.filter((t) => !named.has(t)) };
  };
  const out = lanes.map(laneOf).filter((l) => l.nodes.length);
  // an item stands beside the others from its supplier, so the lines to it do not cross
  for (const [i, l] of out.entries()) if (l.kind === "item" && out[i - 1]?.kind === "supplier") {
    const place = new Map(out[i - 1].nodes.map((t, r) => [t.id, r])), of = new Map(l.nodes.map((t) => [t, place.get([...(comes.get(t.id) ?? [])].sort((p, q) => q.worth - p.worth)[0]?.a) ?? 99]));
    l.nodes.sort((p, q) => of.get(p) - of.get(q) || q.worth - p.worth);
  }
  // and where no money runs, each lane stands beside what it is joined to in the one before
  for (const [i, l] of out.entries()) if (i && !(BASE.includes(l.kind) && l.nodes.some((t) => t.worth > 0))) {
    const row = new Map(out[i - 1].nodes.map((t, r) => [t.id, r])), mid = (t) => { const rs = (comes.get(t.id) ?? []).map((p) => row.get(p.a)).filter((r) => r != null); return rs.length ? rs.reduce((s, r) => s + r, 0) / rs.length : 99; }, of = new Map(l.nodes.map((t) => [t, mid(t)]));
    l.nodes.sort((p, q) => of.get(p) - of.get(q));
  }
  const shown = new Set(out.flatMap((l) => l.nodes.map((t) => t.id)));
  if (out.length < 2) return null;
  // ── the lines as drawn: whatever is not named goes together, so no dollar is left off ──
  const box = (id) => (shown.has(id) ? id : idOf(things.get(id).kind, MORE)), lines = new Map();
  for (const p of all) {
    const a = box(p.a), b = box(p.b), k = `${a}\n${b}`, l = lines.get(k) ?? lines.set(k, { a, b, worth: 0, tie: 0, last: null, broken: null }).get(k);
    l.worth += p.worth; l.tie += p.tie ?? 0; if (p.last && (!l.last || p.last > l.last)) l.last = p.last;
    // what is wrong with a name shown is red as far as the box of the rest, where the other end has no name of its own here
    if (shown.has(p.a) && shown.has(p.b) || [p.a, p.b].some((x) => shown.has(x) && about.has(x))) l.broken ??= broken.get(`${p.a}\n${p.b}`) ?? null;
  }
  const kept = [...lines.values()].filter((l) => l.worth > 0 || l.tie || l.broken), place = new Map(kept.map((l, i) => [`${l.a}\n${l.b}`, i]));
  // at rest: what is wrong, the few biggest between two lanes, and the biggest of each name, so none stands loose. The rest come with a name pointed at
  const big = (p, q) => q.worth - p.worth || q.tie - p.tie, laneAt = (id) => at.get(id.slice(0, id.lastIndexOf("|")));
  for (const ls of Map.groupBy(kept, (l) => laneAt(l.a)).values()) {
    const named = ls.filter((l) => !l.a.endsWith(MORE) && !l.b.endsWith(MORE)).sort(big), all = [...named, ...ls.filter((l) => !named.includes(l)).sort(big)], fits = all.length <= 2 * ROOM.names;
    const rest = new Set([...named.slice(0, ROOM.lines), ...new Set(ls.flatMap((l) => [l.a, l.b]))].map((x) => (typeof x === "string" ? (x.endsWith(MORE) ? null : all.find((l) => l.a === x || l.b === x)) : x)));
    for (const l of ls) l.rest = fits || Boolean(l.broken) || rest.has(l);
  }
  /** The lines one name's own goods run along, to both ends: walked name by name, so a box of many more never joins it to what it has no part in. */
  const reach = (id) => {
    const on = new Set();
    for (const [by, to] of [[leaves, "b"], [comes, "a"]]) for (let now = new Set([id]), seen = new Set(now); now.size;) {
      const next = new Set();
      for (const x of now) for (const p of by.get(x) ?? []) {
        if (!(p.worth > 0 || p.tie || broken.has(`${p.a}\n${p.b}`))) continue;
        const i = place.get(`${box(p.a)}\n${box(p.b)}`); if (i != null) on.add(i);
        if (!seen.has(p[to])) { seen.add(p[to]); next.add(p[to]); }
      }
      now = next;
    }
    return [...on].sort((p, q) => p - q);
  };
  const buyers = (id) => (leaves.get(id) ?? []).filter((p) => p.worth > 0);
  /** What rests on one name, each only what the year's own lines say. */
  const rests = (t) => {
    const of = by === "usd" ? (w) => `sold ${usd(w)} of` : () => "sold", said = [];
    if (t.kind === "supplier") {
      const only = (leaves.get(t.id) ?? []).filter((p) => from.get(p.b)?.size === 1 && from.get(p.b).has(t.id)).map((p) => p.b), who = new Set(only.flatMap((id) => buyers(id).map((p) => p.b)));
      if (only.length && who.size) said.push(`You buy ${only.length === 1 ? things.get(only[0]).title : many(only.length, "item")} only from them. You ${of(only.reduce((s, id) => s + sum(leaves.get(id)), 0))} ${only.length === 1 ? "it" : "those"} to ${many(who.size, "customer")} in the last year.`);
    }
    if (t.kind === "item") {
      const xs = [...buyers(t.id)].sort((p, q) => q.worth - p.worth), src = from.get(t.id);
      if (xs.length) said.push(xs.length > 3 && by === "usd" ? `${many(xs.length, "customer")} bought it in the last year. ${things.get(xs[0].b).title} took ${Math.round((100 * xs[0].worth) / t.worth)}% of it.` : `${many(xs.length, "customer")} bought it in the last year.`);
      if (src?.size === 1) said.push(`You buy it only from ${things.get([...src][0]).title}.`);
    }
    if (t.kind === "customer") {
      const xs = (comes.get(t.id) ?? []).filter((p) => p.worth > 0), only = xs.filter((p) => buyers(p.a).length === 1), whole = sum(all.filter((p) => things.get(p.b).kind === "customer")), part = Math.round((100 * t.worth) / whole);
      if (by === "usd" && part >= 1) said.push(`${part}% of what you sold in the last year went to them.`);
      if (only.length) said.push(`Nobody else bought ${only.length === 1 ? things.get(only[0].a).title : `${many(only.length, "of your items", "of your items")} they buy`} in the last year.`);
      const next = t.x.last_order && t.x.usual_gap_days != null ? no(t.x.last_order) + t.x.usual_gap_days : null;
      if (next != null && next > end) said.push(`Going by how often they order, the next one is due about ${dayShort(new Date(next * DAY).toISOString().slice(0, 10), asOf)}.`);
    }
    return said;
  };
  const near = (ps, end) => [...(ps ?? [])].filter((p) => p.worth > 0 || p.tie).sort((p, q) => q.worth - p.worth || (q.tie ?? 0) - (p.tie ?? 0)).slice(0, 5).map((p) => ({ id: p[end], kind: things.get(p[end]).kind, key: things.get(p[end]).key, title: things.get(p[end]).title, worth: p.worth, shown: shown.has(p[end]) }));
  for (const t of out.flatMap((l) => l.nodes)) {
    t.gaps = about.get(t.id) ?? []; t.state = stateOf(t.gaps, t.x, asOf ?? null); t.rests = rests(t); t.runs = runs.get(t.id) ?? null; t.on = reach(t.id);
    t.left = near(comes.get(t.id), "a"); t.right = near(leaves.get(t.id), "b");
  }
  // a kind is counted as the list of it is, those that sold nothing this year among them
  const countOf = (kind) => (ont.kinds[kind] && !ont.kinds[kind].piece ? ont.things(kind).length : rowsOf.get(kind)?.length ?? 0);
  return { by, asOf, lines: kept, columns, lanes: out.map(({ kind, nodes, left }) => ({ kind, nodes, all: Math.max(countOf(kind), nodes.length), more: left.length || countOf(kind) > nodes.length ? { id: idOf(kind, MORE), n: Math.max(countOf(kind) - nodes.length, left.length), wrong: left.filter((t) => about.has(t.id)).length } : null })) };
}

// ── the drawing ──
const GAP = 10, TALL = 56, HEAD = 44, FOOT = 0, WIDE = 1000;
/** A box's height where its name takes two lines and what is wrong stands under it: three lines, with room over and under them. */
const TALLER = 68;
/** How much of the width a name's box takes, by how many lanes there are; the lines have the rest. */
const PART = { 2: 0.3, 3: 0.27, 4: 0.2 };
/** A line of a name, in px, in the narrowest window the app is made for (1280 wide), by how many lanes there are. */
const LINE = { 2: 220, 3: 200, 4: 140 };
/** How wide words are drawn at 14px semibold Inter, near enough and never under (lib/ontology_page.js measures the same way). */
const drawn = (t) => [...t].reduce((sum, c) => sum + (/[mwMW]/.test(c) ? 0.9 : /[iljI'.,|]/.test(c) ? 0.3 : /[tfr ]/.test(c) ? 0.4 : /[A-Z]/.test(c) ? 0.71 : 0.61), 0) * 14;
const rowsIn = (t, room) => { let k = 1, now = 0; for (const w of t.split(/\s+/)) { const x = drawn(w); if (now && now + drawn(" ") + x > room) { k += 1; now = x; } else now += (now ? drawn(" ") : 0) + x; if (x > room) return Infinity; } return k; };
/** A name as its box holds it, in two lines: whole, or without its last parts after a comma, or its first words. The whole of it is on the box's title and its panel. */
export function shortName(title, room, others = []) {
  const fits = (t) => rowsIn(t, room) <= 2, taken = (t) => others.some((o) => o !== title && o.toLowerCase().startsWith(t.toLowerCase()));
  if (fits(title)) return title;
  const parts = title.split(/,\s+/); for (let k = parts.length - 1; k > 0; k -= 1) { const t = parts.slice(0, k).join(", "); if (fits(t) && !taken(t)) return t; }
  const words = title.split(/\s+/); for (let k = words.length - 1; k > 0; k -= 1) { const t = `${words.slice(0, k).join(" ").replace(/[,;:]$/, "")}\u2026`; if (fits(t)) return t; }
  let k = title.length; while (k > 1 && drawn(`${title.slice(0, k)}\u2026`) > room) k -= 1; return `${title.slice(0, k)}\u2026`;
}
const WORDS = { "supplier>item": ["Sells you", "Bought from"], "item>customer": ["Bought by", "Buys"] };

export function moneyMapHtml(map, ont, { href = () => "#", next = "" } = {}) {
  const { lanes, lines, by, asOf } = map, wide = PART[lanes.length] * WIDE, step = lanes.length > 1 ? (WIDE - wide) / (lanes.length - 1) : 0;
  const said = new Map(lanes.flatMap((l) => l.nodes.map((t) => [t.id, shortName(t.title, LINE[lanes.length], l.nodes.map((x) => x.title))])));
  // every box is one height, so the lanes stay level
  const tall = lanes.some((l) => l.nodes.some((t) => t.state && rowsIn(said.get(t.id), LINE[lanes.length]) > 1)) ? TALLER : TALL, row = tall + GAP;
  const rows = Math.max(...lanes.map((l) => l.nodes.length + (l.more ? 1 : 0))), H = HEAD + rows * row + FOOT, at = new Map();
  // the names stand biggest first, and each lane from the top; what is not named is the last box of its lane
  lanes.forEach((l, c) => [...l.nodes, ...(l.more ? [l.more] : [])].forEach((t, r) => at.set(t.id, { x: c * step, y: HEAD + r * row + tall / 2 })));
  const most = Math.max(...lines.filter((l) => !l.a.endsWith(MORE) && !l.b.endsWith(MORE)).map((l) => l.worth), 1), loose = (l) => l.a.endsWith(MORE) || l.b.endsWith(MORE);
  // one scale for every line between two names; what runs to the box of the rest is many lines in one, so it is drawn thin and says so
  const thick = (l) => (loose(l) || !l.worth ? 1.5 : Math.max(0.75, (l.worth / most) * (by === "usd" ? 14 : 7)));
  // where nothing is said to be missing (a role that isn't told), the room beside the drawing opens on the name most goes to
  const first = next ? null : (lanes.find((l) => l.kind === "customer") ?? lanes[0]).nodes[0]?.id;
  const name = new Map(lanes.flatMap((l) => [...l.nodes.map((t) => [t.id, t.title]), ...(l.more ? [[l.more.id, `${n(l.more.n)} more`]] : [])]));
  const carried = (l) => (l.broken === "stopped" && !(l.worth > 0) ? "" : by === "usd" && l.worth ? `, ${usd(l.worth)}` : l.worth ? `, ${many(l.worth, "line")}` : "");
  const edges = lines.map((l, i) => ({ ...l, i })).sort((p, q) => Number(Boolean(p.broken)) - Number(Boolean(q.broken)) || p.worth - q.worth).map((l) => {
    const p = at.get(l.a), q = at.get(l.b), x0 = p.x + wide, x1 = q.x, mid = (x0 + x1) / 2, r = (v) => Math.round(v * 10) / 10;
    return `<path d="M${r(x0)} ${r(p.y)}C${r(mid)} ${r(p.y)} ${r(mid)} ${r(q.y)} ${r(x1)} ${r(q.y)}" stroke-width="${r(l.broken ? Math.max(2, thick(l)) : thick(l))}"${` class="${[l.broken && `is-${l.broken}`, !l.rest && "is-more", loose(l) && "is-loose"].filter(Boolean).join(" ")}"`.replace(' class=""', "")} data-i="${l.i}" data-a="${esc(l.a)}" data-b="${esc(l.b)}"><title>${esc(`${name.get(l.a)} to ${name.get(l.b)}${carried(l)}${l.broken === "stopped" && l.last ? `, last ${dayShort(l.last, asOf)}` : ""}`)}</title></path>`;
  }).join("");
  const place = (id) => { const p = at.get(id); return `style="left:${Math.round(p.x) / 10}%;top:${p.y - tall / 2}px;width:${wide / 10}%${tall === TALL ? "" : `;height:${tall}px`}"`; };
  const kindOf = (k) => ont.kinds[k] ?? map.columns.get(k), tileOf = (k) => kindTile(map.columns.has(k) ? (map.columns.get(k).party ? "customer" : map.columns.get(k).name) : k, "s"), all = (k) => (kindOf(k).piece ? href({ piece: kindOf(k).piece }) : href({ thing: kindOf(k).of ?? k }));
  const opens = (t) => (map.columns.has(t.kind) ? all(t.kind) : kindOf(t.kind).piece ? href({ piece: kindOf(t.kind).piece }) : href({ thing: t.kind, key: t.key }));
  // what a red name is worth in the year, so it is plain which to call first: only where it fits whole, and not twice where its state is dollars already
  const stakeOf = (t) => { const short = t.worth >= 9950 ? `$${n(t.worth / 1000)}k a year` : `${usd(t.worth)} a year`; return by === "usd" && t.worth > 0 && !/\$/.test(t.state) && (drawn(`${t.state}  ${short}`) * 12) / 14 <= LINE[lanes.length] ? `<b>${short}</b>` : ""; };
  const nodes = lanes.map((l, c) => `<a class="mm-h" href="${esc(all(l.kind))}" title="${esc(cap(kindOf(l.kind).plural))}" style="left:${Math.round(c * step) / 10}%;width:${(c < lanes.length - 1 ? step - 10 : wide) / 10}%">${tileOf(l.kind)}<b>${esc(cap(kindOf(l.kind).plural))}</b> <span>${n(l.all)}</span></a>`
    + l.nodes.map((t) => `<button type="button" class="mm-n${t.gaps.length ? " is-wrong" : ""}${t.id === first ? " is-picked" : ""}" data-mm="${esc(t.id)}" data-on="${t.on.join(" ")}" aria-expanded="${t.id === first}" title="${esc(t.title)}" ${place(t.id)}><span class="mm-n-w"><span class="mm-n-t">${esc(said.get(t.id))}</span>${t.state ? `<span class="mm-n-s"><span>${esc(t.state)}</span>${stakeOf(t)}</span>` : ""}</span>${t.gaps.length > 1 ? `<span class="mm-n-g" aria-label="${t.gaps.length} things missing">${t.gaps.length}</span>` : ""}</button>`).join("")
    + (l.more ? `<a class="mm-n mm-more" href="${esc(all(l.kind))}" data-mm-more="${esc(l.more.id)}" ${place(l.more.id)}><span class="mm-n-w"><span class="mm-n-t">${n(l.more.n)} more</span></span></a>` : "")).join("");
  const word = (kind, to, side) => WORDS[side === "right" ? `${kind}>${to}` : `${to}>${kind}`]?.[side === "right" ? 0 : 1] ?? cap(kindOf(to).plural);
  const list = (t, xs, side) => (xs.length ? `<h3>${esc(word(t.kind, xs[0].kind, side))}</h3><ul class="mm-l">${xs.map((x) => `<li>${x.shown ? `<button type="button" data-mm-go="${esc(x.id)}">${esc(x.title)}</button>` : `<a href="${esc(opens(x))}">${esc(x.title)}</a>`}${x.worth > 0 ? `<span>${by === "usd" ? usd(x.worth) : many(x.worth, "time")}</span>` : ""}</li>`).join("")}</ul>` : "");
  const chart = (t) => {
    if (!t.runs || !t.runs.some((v) => v > 0)) return "";
    const top = Math.max(...t.runs), w = 300 / WEEKS, first = (i) => new Date((no(asOf) - 28 * (WEEKS - i) + 1) * DAY).toISOString().slice(0, 10);
    return `<h3>${t.kind === "supplier" ? "What you bought" : "What you sold"}, every 4 weeks</h3><svg class="mm-c" viewBox="0 0 300 56" preserveAspectRatio="none" role="img" aria-label="${esc(`${t.kind === "supplier" ? "Bought from" : t.kind === "customer" ? "Sold to" : "Sold of"} ${t.title} in each 4 weeks of the last year`)}">${t.runs.map((v, i) => { const h = Math.max(1, (54 * Math.max(0, v)) / top); return `<rect x="${(i * w + 1.5).toFixed(1)}" y="${(56 - h).toFixed(1)}" width="${(w - 3).toFixed(1)}" height="${h.toFixed(1)}"><title>${esc(`4 weeks from ${dayShort(first(i), asOf)}: ${by === "usd" ? usd(v) : many(v, "line")}`)}</title></rect>`; }).join("")}</svg><p class="mm-c-x"><span>${esc(dayShort(first(0), asOf))}</span><span>${esc(dayShort(asOf, asOf))}</span></p>`;
  };
  const panels = lanes.flatMap((l) => l.nodes).map((t) => `<section class="ws-card mm-p" data-mm-panel="${esc(t.id)}" data-gaps="${esc(t.gaps.map((g) => g.id).join(" "))}" aria-label="${esc(t.title)}"${t.id === first ? " data-mm-first" : " hidden"}><header>${tileOf(t.kind)}<h2>${esc(t.title)}</h2><button class="om-pick-x" type="button" data-mm-close aria-label="Close">×</button></header>`
    + (t.rests.length ? `<div class="mm-r">${t.rests.map((s) => `<p>${esc(s)}</p>`).join("")}</div>` : "") + chart(t) + list(t, t.left, "left") + list(t, t.right, "right") + `<p class="mm-o"><a class="ws-btn" href="${esc(opens(t))}">Open ${esc(kindOf(map.columns.get(t.kind)?.of ?? t.kind)[map.columns.has(t.kind) ? "plural" : "name"].toLowerCase())}</a></p></section>`).join("");
  const wrong = lines.some((l) => l.broken) || lanes.some((l) => l.nodes.some((t) => t.gaps.length)), money = lines.some((l) => l.worth > 0);
  const key = [money ? `Between two names, a thicker line carries more ${by === "usd" ? "money" : "sales"}, in the year to ${dayShort(asOf, asOf)}.` : "", wrong ? "Red needs you." : "", "Point at a name to see every line of it."].filter(Boolean).join(" ");
  return `<div class="mm" data-mm-map><section class="ws-card mm-d"><div class="mm-w" style="height:${H}px"><svg viewBox="0 0 ${WIDE} ${H}" preserveAspectRatio="none" aria-hidden="true">${edges}</svg>${nodes}</div><p class="mm-k">${esc(key)}</p></section><div class="mm-s">${panels}${next}</div></div>`;
}
