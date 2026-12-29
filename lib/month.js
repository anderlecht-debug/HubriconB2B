/**
 * What this month came to (docs/build/MONTH.md): one calendar month of a business, from what was recorded as it
 * happened, and nothing worked out about it since. It says what was done and what the files showed. It never says what
 * Hubricon caused or saved, and puts no price on anybody's time.
 *
 *   keepMonth({ store, clientId, inputs, at })   on every file and every hour (lib/agent.js): what came onto each kept
 *                                       list, what left it, and what the files say of each invoice that was on one. One
 *                                       line in the log, month_rows, and only when something moved
 *   changesSince(state, inputs)         the same, worked out: what moved since that state, or null            (pure)
 *   movedBetween(was, now)              what moved from one reading of the files to the next                   (pure)
 *   replay(lines)                       a month's lines read back into where it began, all it held, where it ended (pure)
 *   monthFrom({ month, lines, ... })    the month as lib/month_page.js draws it                               (pure)
 *   readMonth({ store, db, who, inputs, month, now })   the records of one month read, and the month
 *   monthCard({ store, inputs, now })   Today's card, in the first CARD_DAYS days of a month: the one just over, or null
 *
 * A month is read only from lines written in it, and those are never changed. So one that is over says the same thing
 * for good, whatever a later file says, and an invoice is counted in the month whose files first showed it paid: never
 * in two, and never in none. Nothing has to be frozen, and nothing is said of days before the first line.
 */
import { createHash } from "node:crypto";
import { localNow } from "./local_time.js";
import { mapOf, namedLists } from "./own.js";
import { aiSaid } from "./worked_out.js";
import { rowsOnLists } from "./work.js";
import { listPeople, opensOf } from "./people.js";
import { DOCUMENTS } from "./document.js";
import { businessHref } from "./owner_business.js";
import { lastDay } from "./last_day.js";

export const CARD_DAYS = 7;
/** A list longer than this is counted and not followed row by row: its line in the log would be the file over again. */
export const MAX_FOLLOWED = 1000;
/** A list is called unopened only where it was there to be opened this long, with the log of who opened what kept throughout. */
export const FAIR_DAYS = 14;
const DAY = 86400000;
const SAID = ["month_rows", "work_set", "work_settled", "file_in", "file_out", "live_read", "paper_read", "sheet_kept", "own_kept", "own_shaped", "own_dropped", "own_put_back", "gap_said", "kind_added", "kind_changed", "kind_off", "action_taken", "edits_kept"];

const nameKey = (s) => String(s ?? "").trim().toLowerCase();
const zone = (setup) => setup?.time_zone ?? setup?.timezone ?? "America/Chicago";
const cents = (usd) => Math.round((usd ?? 0) * 100);
const dollars = (c) => c / 100;
/** A row of a list, by what it is: "order:harlow machine|101". */
const idOf = (kind, key) => `${kind}:${key}`;
const kindOf = (id) => id.slice(0, id.indexOf(":"));
const keyOf = (id) => id.slice(id.indexOf(":") + 1);
export const isMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s ?? "");
export function monthBy(month, n) {
  const at = +month.slice(0, 4) * 12 + +month.slice(5, 7) - 1 + n;
  return `${String(Math.floor(at / 12)).padStart(4, "0")}-${String((at % 12) + 1).padStart(2, "0")}`;
}
const monthNow = (now, setup) => localNow(new Date(now), zone(setup)).date.slice(0, 7);
/** Every moment a month could hold, wherever the business is: a day more on each side. The lines are then sorted by the business's own day. */
const spanOf = (month) => ({ from: new Date(Date.parse(`${month}-01T00:00:00Z`) - DAY).toISOString(), to: new Date(Date.parse(`${monthBy(month, 1)}-01T00:00:00Z`) + DAY).toISOString() });

// ── what is kept from now on ──
/** What a list asks, in a few letters: a list changed starts its count again, since what leaves it then left by hand. */
const asksOf = ({ id: _i, name: _n, asked: _a, every: _e, made_at: _m, changed_at: _c, put_back_at: _p, proposed: _q, versions: _v, ai: _w, ...o }) => createHash("sha1").update(JSON.stringify(o)).digest("hex").slice(0, 12);

/**
 * What the files say of an invoice today: paid (with its day, or none where the file gives none), open, credited (its
 * credits took all of it), used (a credit on its own that is no longer waiting), unknown (no paid dates and no balances to tell by), or gone (no longer in the files).
 */
function standing(x) {
  if (!x) return { state: "gone", day: null, usd: 0 };
  const usd = x.total_usd ?? 0;
  if (usd <= 0 && x.open !== true) return { state: usd < 0 ? "used" : "credited", day: null, usd };
  if (x.paid || x.open === false) return { state: "paid", day: x.paid ?? null, usd };
  return { state: x.open === true ? "open" : "unknown", day: null, usd };
}

export const emptyState = () => ({ lists: new Map(), orders: new Map() });

export function changesSince(state, inputs) {
  const found = rowsOnLists(inputs), names = new Set(found.map((f) => nameKey(f.name))), to = found.to;
  if (!to || (!found.length && !state.lists.size)) return null;
  const ont = mapOf(inputs, to), out = { to, lists: [], gone: [], renamed: [], orders: [], keys: [] };
  // two names joined into one thing since: what is held goes by what it is called now
  const now = (id) => { const kind = kindOf(id), x = Object.hasOwn(ont.kinds, kind) ? ont.get(kind, keyOf(id)) : null; return x ? idOf(kind, x._key) : id; };
  for (const id of new Set([...state.orders.keys(), ...[...state.lists.values()].flatMap((l) => [...l.rows.keys()])])) { const is = now(id); if (is !== id) out.keys.push([id, is]); }
  const held = out.keys.length ? moved(state, out.keys) : state;

  const onNow = new Map();
  for (const f of found) {
    let was = held.lists.get(nameKey(f.name));
    if (!was && f.made) {
      // made_at stays with a list through a change of name (lib/work.js)
      const old = [...held.lists.values()].filter((l) => l.made === f.made && !names.has(nameKey(l.name)));
      if (old.length === 1 && found.filter((x) => x.made === f.made).length === 1) { was = old[0]; out.renamed.push([was.name, f.name]); }
    }
    // one that can't be worked out today (short of a file, or shown as an earlier version) stays as it was last read
    if (!f.on?.sure) continue;
    const asks = asksOf(f.kept), head = { name: f.name, ...(f.made ? { made: f.made } : {}), asks, ...(f.on.column ? { column: f.on.column } : {}) };
    if (f.on.rows.length > MAX_FOLLOWED) { if (was?.long !== f.on.rows.length) out.lists.push({ ...head, long: f.on.rows.length }); continue; }
    const rows = new Map([...f.on.rows, ...(f.on.credits ?? [])].map((r) => [idOf(r.kind, r.key), [idOf(r.kind, r.key), r.title, r.usd]]));
    for (const [id, r] of rows) if (kindOf(id) === "order") onNow.set(id, r);
    if (!was || was.asks !== asks || was.long) { out.lists.push({ ...head, start: true, on: [...rows.values()], off: [] }); continue; }
    // came on, went off, or stayed with another amount or name: three different things, each kept as what it is
    const on = [...rows.values()].filter(([id]) => !was.rows.has(id)), off = [...was.rows.keys()].filter((id) => !rows.has(id));
    const changed = [...rows.values()].filter(([id, title, usd]) => { const h = was.rows.get(id); return h && (h.title !== title || cents(h.usd) !== cents(usd)); });
    if (on.length || off.length || changed.length) out.lists.push({ ...head, on, off, ...(changed.length ? { changed } : {}) });
  }
  const left = new Set(out.renamed.map(([was]) => nameKey(was)));
  for (const [key, l] of held.lists) if (!names.has(key) && !left.has(key)) out.gone.push(l.name);

  // a credit note is no order of theirs (lib/orders.js), and is followed until it is used
  const spare = new Map(ont.back("order").map((x) => [x._key, x]));
  // every invoice that was on a list, followed whether or not it is still on one
  for (const id of new Set([...held.orders.keys(), ...onNow.keys()])) {
    const x = ont.get("order", keyOf(id)) ?? spare.get(keyOf(id)), s = standing(x), h = held.orders.get(id);
    // one already paid when it was first seen on a list was never waiting on it
    if (!h && s.state !== "open" && s.state !== "unknown") continue;
    if (h && h.state === s.state && h.day === s.day && cents(h.usd) === cents(s.usd)) continue;
    out.orders.push([id, onNow.get(id)?.[1] ?? h?.title ?? keyOf(id), s.state === "gone" ? h.usd : s.usd, s.state, s.day]);
  }
  for (const k of ["gone", "renamed", "orders", "keys"]) if (!out[k].length) delete out[k];
  return out.lists.length || out.gone || out.renamed || out.orders || out.keys ? out : null;
}

/** What moved on their lists between two readings of the files, a file's own doing and nothing else: what the owner did by hand since the last look is not in it. */
export function movedBetween(was, now) {
  const stood = was ? changesSince(emptyState(), was) : null;
  return changesSince(stood ? replay([{ at: "", detail: stood }]) : emptyState(), now);
}

function moved(state, keys) {
  const to = new Map(keys), map = (m) => new Map([...m].map(([id, v]) => [to.get(id) ?? id, v]));
  return { lists: new Map([...state.lists].map(([k, l]) => [k, { ...l, rows: map(l.rows), began: map(l.began), ever: map(l.ever) }])), orders: map(state.orders) };
}

export function replay(lines) {
  let s = emptyState();
  const dropped = [];
  for (const { at, detail: d } of lines) {
    if (d.keys) s = moved(s, d.keys);
    for (const [was, is] of d.renamed ?? []) { const l = s.lists.get(nameKey(was)); if (l) { s.lists.delete(nameKey(was)); s.lists.set(nameKey(is), { ...l, name: is }); } }
    for (const name of d.gone ?? []) { const l = s.lists.get(nameKey(name)); if (l) { dropped.push({ ...l, at }); s.lists.delete(nameKey(name)); } }
    for (const l of d.lists ?? []) {
      const key = nameKey(l.name), was = s.lists.get(key), row = ([id, title, usd]) => [id, { title, usd }];
      const head = { name: l.name, made: l.made ?? null, asks: l.asks, column: l.column ?? null, long: l.long ?? null };
      if (l.long || l.start || !was) {
        const rows = new Map((l.on ?? []).map(row));
        // began: what it held when the count began; ever: everything that was on it since
        s.lists.set(key, { ...head, rows, began: new Map(rows), ever: new Map(rows), since: at, changed: Boolean(was && was.asks !== l.asks) || Boolean(was?.changed), carried: Boolean(d.open) });
        continue;
      }
      // a line written before 2026-12-22 has the ones that stayed and changed among those that came on
      for (const r of [...(l.on ?? []), ...(l.changed ?? [])]) { const [id, v] = row(r); was.rows.set(id, v); was.ever.set(id, v); }
      for (const id of l.off ?? []) was.rows.delete(id);
      Object.assign(was, { name: l.name, column: l.column ?? was.column });
    }
    for (const [id, title, usd, state, day] of d.orders ?? []) {
      const h = s.orders.get(id), waiting = (x) => x === "open" || x === "unknown";
      s.orders.set(id, { title, usd, state, day, waited: Boolean(h?.waited) || waiting(state), back: Boolean(h?.back) || (h?.state === "paid" && waiting(state)) });
    }
  }
  return { ...s, dropped, to: lines.at(-1)?.detail.to ?? null };
}

/** The first line of a month whose last one Hubris followed: where that month ended, so nothing falls between the two. */
function openingOf(state, to) {
  const orders = [...state.orders].filter(([, o]) => !["gone", "credited", "used"].includes(o.state) && !(o.state === "paid" && !o.waited));
  return { open: true, to, lists: [...state.lists.values()].map((l) => ({ name: l.name, ...(l.made ? { made: l.made } : {}), asks: l.asks, ...(l.column ? { column: l.column } : {}), ...(l.long ? { long: l.long } : { start: true, on: [...l.rows].map(([id, r]) => [id, r.title, r.usd]), off: [] }) })),
    orders: orders.map(([id, o]) => [id, o.title, o.usd, o.state, o.day]) };
}

const linesOf = async (store, clientId, month) => (await store.logged(clientId, { whats: ["month_rows"], ...spanOf(month) })).filter((l) => l.detail?.month === month);

export async function keepMonth({ store, clientId, inputs, at }) {
  if (!store.logged || (!namedLists(inputs?.own).length && !inputs?.setup)) return null;
  const month = monthNow(at, inputs.setup), log = (detail, ms = 0) => store.log({ client_id: clientId, at: new Date(Date.parse(at) + ms).toISOString(), trigger: "catch_up", what: "month_rows", detail: { month, ...detail } });
  let lines = await linesOf(store, clientId, month), after = 0;
  if (!lines.length) {
    const last = replay(await linesOf(store, clientId, monthBy(month, -1)));
    if (last.lists.size || last.orders.size) {
      const open = openingOf(last, last.to);
      await log(open);
      lines = [{ at, detail: { month, ...open } }]; after = 1;
    }
  }
  const did = changesSince(lines.length ? replay(lines) : emptyState(), inputs);
  if (did) await log(did, after);
  return did;
}

// ── the month ──
const sum = (rows) => dollars(rows.reduce((t, r) => t + cents(r.usd), 0));
const biggest = (a, b) => (b.usd ?? 0) - (a.usd ?? 0) || a.title.localeCompare(b.title);
const hrefOf = (id) => businessHref({ thing: kindOf(id), key: keyOf(id) });
/** Each action on the map as it reads when it is counted, one and more. */
const MADE = { write_quote: ["quote written", "quotes written"], log_quote: ["quote logged", "quotes logged"], mark_quote: ["quote marked won or lost", "quotes marked won or lost"], log_job: ["job logged", "jobs logged"], finish_job: ["job marked done", "jobs marked done"], set_price: ["new price set", "new prices set"], heard_from: ["customer's answer kept", "customers' answers kept"], mark_order: ["order to a supplier marked", "orders to suppliers marked"], mark_fixed: ["bill or invoice put right", "bills and invoices put right"] };
const FILE = { invoices: "Invoices", bills: "Supplier bills", statement: "Bank statement", stock_count: "Stock count", purchase_orders: "Purchase orders", receivables: "What customers owe" };

/**
 * lines: the log's, oldest first. opened: { lines, since } of who opened what, or null where that can't be read. people:
 * the business's, or null. Everything is kept to the month by the business's own day.
 */
export function monthFrom({ month, lines = [], opened = null, people = null, inputs, now, began = null }) {
  const setup = inputs?.setup ?? {}, dayAt = (iso) => localNow(new Date(iso), zone(setup)).date, today = dayAt(now), inMonth = (l) => dayAt(l.at).slice(0, 7) === month;
  const of = (...whats) => lines.filter((l) => whats.includes(l.what) && (l.what === "month_rows" ? l.detail?.month === month : inMonth(l)));
  const over = today.slice(0, 7) > month, rowLines = of("month_rows"), end = rowLines.length ? replay(rowLines) : null;
  const ont = inputs?.rows?.length || inputs?.bills?.length ? mapOf(inputs, lastDay(inputs.rows, inputs.today) || null) : null;
  const titled = new Map();
  for (const l of end ? [...end.dropped, ...end.lists.values()] : []) for (const [id, r] of l.ever) titled.set(id, r.title);
  const titleOf = (id) => titled.get(id) ?? (ont && Object.hasOwn(ont.kinds, kindOf(id)) ? ont.get(kindOf(id), keyOf(id))?._title : null) ?? keyOf(id);
  const row = (id, more = {}) => ({ title: titleOf(id), href: hrefOf(id), ...more });

  // who did it: the owner's lines carry no name, anyone else's their email (lib/owner_route.js)
  const byEmail = new Map((people ?? []).map((p) => [p.email, p])), byId = new Map((people ?? []).map((p) => [p.id, p]));
  const hand = (d) => (!d?.by ? { id: "owner", name: "The owner" } : byEmail.has(d.by) ? { id: byEmail.get(d.by).id, name: byEmail.get(d.by).name } : { id: d.by, name: "Someone no longer on your people" });
  const personOf = (id) => (id === "owner" ? { id, name: "The owner" } : byId.has(id) ? { id, name: byId.get(id).name } : { id: "left", name: "Someone no longer on your people" });

  // ── what was worked: each row once, by where it stood last ──
  const worked = new Map(), at = (list, r) => { const id = idOf(r.kind, r.key), k = JSON.stringify([nameKey(list), id]); return worked.get(k) ?? worked.set(k, { list, id, had: new Map(), done: null, closed: false, back: false }).get(k); };
  const listNow = new Map();   // a list renamed in the month goes by its last name
  for (const l of rowLines) for (const [was, is] of l.detail.renamed ?? []) listNow.set(nameKey(was), is);
  const called = (name) => { let n = name; for (let i = 0; i < 12 && listNow.has(nameKey(n)); i++) n = listNow.get(nameKey(n)); return n; };
  for (const l of of("work_set", "work_settled")) {
    const d = l.detail ?? {};
    if (l.what === "work_settled") {
      for (const r of d.closed ?? []) at(called(r.list), r).closed = true;
      for (const r of d.reopened ?? []) Object.assign(at(called(r.list), r), { closed: false, back: true, done: null });
      continue;
    }
    for (const r of d.rows ?? []) {
      const w = at(called(d.list), r), did = r.did ?? d;
      if (did.who) { const p = personOf(did.who); w.had.set(p.id, p); }
      if (did.state) w.done = did.state === "done" ? hand(d) : null;
    }
  }
  const all = [...worked.values()].map((w) => ({ ...w, ...row(w.id), list: w.list })), given = all.filter((w) => w.had.size), done = all.filter((w) => w.done), closed = all.filter((w) => w.closed);
  const byName = (a, b) => a.name.localeCompare(b.name), per = new Map();
  const person = (p) => per.get(p.id) ?? per.set(p.id, { name: p.name, had: [], done: [] }).get(p.id);
  for (const w of all) { for (const p of w.had.values()) person(p).had.push(w); if (w.done) person(w.done).done.push(w); }
  const lists = [...new Set(all.map((w) => nameKey(w.list)))].map((k) => { const mine = all.filter((w) => nameKey(w.list) === k); return { name: mine[0].list, given: mine.filter((w) => w.had.size), done: mine.filter((w) => w.done), closed: mine.filter((w) => w.closed) }; }).filter((l) => l.given.length || l.done.length || l.closed.length).sort(byName);
  const work = all.length ? { given, done, closed, both: done.filter((w) => w.closed).length, back: all.filter((w) => w.back), lists, people: [...per.values()].filter((p) => p.had.length || p.done.length).sort(byName) } : null;

  // ── the invoices that were on a list: each once, however many lists it was on ──
  let money = null;
  if (end?.orders.size) {
    const orders = [...end.orders].map(([id, o]) => row(id, { ...o, title: o.title, usd: o.usd })), waited = orders.filter((o) => o.waited);
    const paid = waited.filter((o) => o.state === "paid" && o.usd > 0).sort(biggest), back = orders.filter((o) => o.back).sort(biggest);
    const known = orders.some((o) => ["paid", "open"].includes(o.state));
    const from = [...new Set([...end.dropped, ...end.lists.values()].filter((l) => [...l.ever.keys()].some((id) => end.orders.has(id))).map((l) => l.name))].sort();
    if (waited.length || back.length) money = { known, lists: from, paid, paidUsd: sum(paid), back, backUsd: sum(back), credited: waited.filter((o) => o.state === "credited") };
  }

  // ── each list, from where it began to where it ended ──
  const kept = new Set(namedLists(inputs?.own).map((o) => nameKey(o.name)));
  const table = end ? [...end.lists.values()].map((l) => {
    if (l.long) return { name: l.name, long: l.long, href: kept.has(nameKey(l.name)) ? businessHref({ tool: l.name }) : null };
    const rows = (m) => [...m].map(([id, r]) => row(id, { title: r.title, usd: l.column ? r.usd ?? 0 : null })).sort(biggest), pick = (m, no) => new Map([...m].filter(([id]) => !no.has(id)));
    const still = rows(l.rows);
    return { name: l.name, href: kept.has(nameKey(l.name)) ? businessHref({ tool: l.name }) : null, column: l.column, began: rows(l.began), came: rows(pick(l.ever, l.began)), left: rows(pick(l.ever, l.rows)), still, usd: l.column ? sum(still) : null, since: l.carried ? null : dayAt(l.since), changed: l.changed };
  }).sort(byName) : [];
  // what is owed on them, together: an invoice on two lists once, a credit on its own taken off
  const owed = new Map();
  let twice = false;
  for (const l of end?.lists.values() ?? []) for (const id of l.rows.keys()) { const o = end.orders.get(id); if (o && ["open", "unknown"].includes(o.state)) { twice ||= owed.has(id); owed.set(id, row(id, { title: o.title, usd: o.usd })); } }
  const due = [...owed.values()], inv = due.filter((o) => o.usd > 0).sort(biggest), off = due.filter((o) => o.usd < 0);
  const owing = inv.length || off.length ? { rows: [...inv, ...off], n: inv.length, credits: off.length, usd: sum(due), twice } : null;

  // ── what was built, by whose hand ──
  const built = [], ownName = (o) => (typeof o === "string" ? o : o?.name ?? "A list"), did = (l, words, name) => built.push({ day: dayAt(l.at), by: hand(l.detail).name, words, name });
  for (const l of of("own_kept", "own_shaped", "own_dropped", "own_put_back", "gap_said", "kind_added", "kind_changed", "kind_off")) {
    const d = l.detail ?? {};
    if (l.what === "own_kept") did(l, d.proposed_by === "assistant" ? "said yes to a list their own AI app built with them:" : "kept the list", ownName(d.own));
    else if (l.what === "own_shaped") did(l, d.was ? "changed the tool" : "built the tool", ownName(d.own));
    else if (l.what === "own_dropped") did(l, "took out the list", ownName(d.own));
    else if (l.what === "own_put_back") did(l, "put back the earlier version of", ownName(d.own));
    else if (l.what === "gap_said") did(l, d.built ? "told Hubris a gap, and a list was ready from it:" : "told Hubris a gap, kept in their words", d.built ?? "");
    else did(l, { kind_added: "added a kind of their own:", kind_changed: "changed a kind of their own:", kind_off: "took a kind off the map:" }[l.what], d.spec?.plural ?? d.kind ?? "");
  }
  // a list that came with no line of the app's own was kept by the owner's own assistant, as it could be until 2026-12-22 (lib/mcp/lists.js)
  const inApp = new Set(of("own_kept", "own_shaped").map((l) => nameKey(ownName(l.detail?.own))));
  for (const l of end ? [...end.dropped, ...end.lists.values()] : []) if (l.made && dayAt(l.made).slice(0, 7) === month && !inApp.has(nameKey(l.name)) && ![...listNow.values()].some((n) => nameKey(n) === nameKey(l.name))) built.push({ day: dayAt(l.made), by: "Your own AI app", words: "kept the list", name: l.name });
  built.sort((a, b) => a.day.localeCompare(b.day));

  // ── what came in and what was made ──
  const files = of("file_in").map((l) => ({ day: dayAt(l.at), kind: FILE[l.detail.kind] ?? "A file", name: String(l.detail.name ?? ""), lines: l.detail.lines ?? 0, by: hand(l.detail).name }));
  for (const l of of("sheet_kept")) files.push({ day: dayAt(l.at), kind: "A sheet of your own", name: String(l.detail.name ?? ""), lines: null, by: hand(l.detail).name });
  files.sort((a, b) => a.day.localeCompare(b.day));
  const papers = of("paper_read").reduce((t, l) => t + (l.detail?.papers?.length ?? 0), 0), out = of("file_out").length, live = of("live_read").length;
  const counts = new Map();
  for (const l of of("action_taken")) { const a = l.detail?.action; if (Object.hasOwn(MADE, a ?? "")) counts.set(a, (counts.get(a) ?? 0) + 1); }
  const seen = (opened?.lines ?? []).filter(inMonth);
  const prints = new Map();
  for (const l of seen) if (l.what === "print" && Object.hasOwn(DOCUMENTS, l.kind ?? "")) (prints.get(l.kind) ?? prints.set(l.kind, new Set()).get(l.kind)).add(l.key ?? "");
  const made = { actions: Object.keys(MADE).filter((a) => counts.has(a)).map((a) => ({ n: counts.get(a), words: MADE[a][counts.get(a) === 1 ? 0 : 1] })), prints: [...prints].map(([doc, keys]) => ({ name: DOCUMENTS[doc].name, n: keys.size })).sort(byName) };

  // ── what nobody opened, where the log can say so ──
  let unopened = null;
  if (end && opened?.since) {
    const last = over ? `${monthBy(month, 1)}-01` : today, used = new Set([...seen.filter((l) => l.key && ["list", "work"].includes(l.what)).map((l) => nameKey(called(l.key))), ...all.filter((w) => w.had.size || w.done).map((w) => nameKey(w.list)), ...of("own_shaped", "own_put_back").map((l) => nameKey(ownName(l.detail?.own)))]);
    const fair = [...end.lists.values()].filter((l) => { const from = [`${month}-01`, dayAt(opened.since), l.made ? dayAt(l.made) : "", began ? dayAt(began) : ""].sort().at(-1); return (Date.parse(last) - Date.parse(from)) / DAY >= FAIR_DAYS; });
    if (fair.length) unopened = { of: fair.length, lists: fair.filter((l) => !used.has(nameKey(l.name))).map((l) => ({ name: l.name, kept: kept.has(nameKey(l.name)), on: l.long ?? l.rows.size, change: businessHref({ shape: l.name }), href: businessHref({ tool: l.name }) })).sort(byName) };
  }

  const firstRow = rowLines[0], followed = !firstRow ? null : firstRow.detail.open ? null : dayAt(firstRow.at);
  return { month, over, today, to: end?.to ?? null, followed, work, money, lists: table, owing, built, by_ai: namedLists(inputs?.own).filter((o) => aiSaid(o)).map((o) => o.name), files, papers, out, live, made, unopened,
    empty: !work && !end && !built.length && !files.length && !papers && !live && !made.actions.length && !made.prints.length };
}

/** Which months can be opened: from the first line in the log to this one. */
export async function readMonth({ store, db, clientId, inputs, month, now }) {
  const here = monthNow(now, inputs?.setup), first = (await store.logged(clientId, { whats: SAID, first: 1 }))[0]?.at ?? null, from = first ? monthNow(first, inputs?.setup) : here;
  const asked = isMonth(month) ? month : from < here ? monthBy(here, -1) : here, m = asked > here ? here : asked < from ? from : asked, span = spanOf(m);
  const [lines, opened, people, rows] = await Promise.all([store.logged(clientId, { whats: SAID, ...span }),
    // who opened what is said where it can be read, and left out where it can't
    opensOf(db, clientId, span).catch((err) => { console.error(`month: who opened what not read: ${err?.message ?? err}`); return null; }), listPeople(db, clientId), store.logged(clientId, { whats: ["month_rows"], first: 1 })]);
  return { ...monthFrom({ month: m, lines, opened, people, inputs, now, began: rows[0]?.at ?? null }), earlier: m > from ? monthBy(m, -1) : null, later: m < here ? monthBy(m, 1) : null };
}

/** The log's lines Today's card is made from, or null on a day that has no card. zone: where the business is. */
export async function cardLines({ store, clientId, zone: at, now }) {
  const { date } = localNow(new Date(now), at);
  return !store.logged || +date.slice(8, 10) > CARD_DAYS ? null : store.logged(clientId, { whats: SAID, ...spanOf(monthBy(date.slice(0, 7), -1)) });
}
/** lines: cardLines, where they have been read already. */
export async function monthCard({ store, clientId, inputs, now, lines = undefined }) {
  const { date } = localNow(new Date(now), zone(inputs?.setup));
  if (!store.logged || !inputs?.rows?.length || +date.slice(8, 10) > CARD_DAYS) return null;
  const month = monthBy(date.slice(0, 7), -1), m = monthFrom({ month, lines: lines ?? await cardLines({ store, clientId, zone: zone(inputs?.setup), now }), inputs, now });
  if (m.empty) return null;
  return { month, href: businessHref({ month }), paid: m.money?.known && m.money.paid.length ? { n: m.money.paid.length, usd: m.money.paidUsd } : null, closed: m.work?.closed.length ?? 0, done: m.work?.done.length ?? 0, owing: m.owing ? { n: m.owing.n, usd: m.owing.usd } : null };
}
