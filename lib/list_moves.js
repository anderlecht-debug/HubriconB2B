/**
 * What moved on the owner's kept lists from one reading of the files to the next: what came on, what left, and what the
 * files say of each invoice that was on one. Shown on the way of a file (lib/passage.js).
 *
 *   movedBetween(was, now)              what moved from one reading of the files to the next, or null          (pure)
 *   changesSince(state, inputs)         the same, from a state already worked out                              (pure)
 *   replay(lines)                       those changes, read back into the state they left                      (pure)
 */
import { createHash } from "node:crypto";
import { mapOf } from "./own.js";
import { rowsOnLists } from "./work.js";

/** A list longer than this is counted and not followed row by row: its line in the log would be the file over again. */
export const MAX_FOLLOWED = 1000;
const nameKey = (s) => String(s ?? "").trim().toLowerCase();
const cents = (usd) => Math.round((usd ?? 0) * 100);
/** A row of a list, by what it is: "order:harlow machine|101". */
const idOf = (kind, key) => `${kind}:${key}`;
const kindOf = (id) => id.slice(0, id.indexOf(":"));
const keyOf = (id) => id.slice(id.indexOf(":") + 1);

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
