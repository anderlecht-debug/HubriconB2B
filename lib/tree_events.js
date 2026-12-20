/**
 * What changed on the tree since the owner last saw it (docs/history/SPEC.md section 10.2's motion table, task 16b),
 * as pure functions of two views. The owner app keeps a small snapshot of Home's tree on the owner's device each
 * time Home is drawn, and plays each change once, the first time the owner sees it.
 *
 *   seenOf(view)               -> the snapshot: each account's state and newest order, and the roots taken over
 *   eventsBetween(seen, view)  -> [{ kind, account | root | id, ... }]: nothing on the first visit (no snapshot),
 *                                 nothing when the snapshot is the view's own (a refresh)
 *   stepsOf(events)            -> the order they play in, one step at a time
 *
 * The kinds and their seconds are the motion table's: a new order engraves a leaf (1 s), an account that slips
 * frays (2 s), one lost soots from the tip (3 s), one won back is stitched (1.5 s), a tool taken over inks its
 * root in (2 s).
 */

/** Each event's length in milliseconds, as the stylesheet plays it. */
export const EVENT_MS = { order: 1000, slip: 2000, lost: 3000, won_back: 1500, takeover: 2000 };
/** The class each event sets on what it moves, inside the reduced-motion "no-preference" rule. */
export const EVENT_CLASS = { order: "is-engraving", slip: "is-fraying", lost: "is-sooting", won_back: "is-knitting", takeover: "is-inking" };
/** The snapshot's shape; a snapshot of another shape is read as none (and plays nothing). */
export const SEEN_V = 1;
// at most this many changes of state play one after another; the rest simply show in their new state
const STATES_PLAYED = 4;
// at most this many new orders engrave at once
const ORDERS_PLAYED = 8;

const newestOf = (orders = []) => orders.reduce((m, o) => (o.when > m ? o.when : m), "");
const onDay = (orders = [], day) => orders.filter((o) => o.when === day).length;

/** What the owner has now seen of Home: small enough to keep on the device. */
export function seenOf(view) {
  const tree = view?.tree ?? { accounts: [], roots: [] };
  const accounts = {};
  for (const a of tree.accounts ?? []) {
    const o = newestOf(a.orders);
    accounts[a.name] = { s: a.state, o, n: onDay(a.orders, o) };
  }
  return {
    v: SEEN_V,
    accounts,
    roots: (tree.roots ?? []).filter((r) => r.plaque).map((r) => r.key).sort(),
  };
}

/** The change of state an account went through, as an event kind, or null. */
function stateChange(from, to) {
  if (from === to) return null;
  if (to === "lost") return "lost";
  if (to === "slipping") return "slip";
  if (to === "won_back") return "won_back";
  return null;
}

/**
 * Every change since `seen`. No snapshot (the first visit, or a device that never saw Home) means nothing plays:
 * the tree is simply the tree.
 */
export function eventsBetween(seen, view) {
  if (!seen || seen.v !== SEEN_V || !view?.tree) return [];
  const out = [];
  for (const a of view.tree.accounts ?? []) {
    const was = seen.accounts?.[a.name];
    const newest = newestOf(a.orders);
    if (!was) {
      // an account new to the tree: its first leaf engraves, unless it is already lost
      if (newest && a.state !== "lost") out.push({ kind: "order", account: a.name, when: newest, worth: a.yearCents ?? 0 });
      continue;
    }
    const change = stateChange(was.s, a.state);
    if (change) out.push({ kind: change, account: a.name, from: was.s, worth: a.yearCents ?? 0 });
    if (newest && a.state !== "lost" && (newest > was.o || (newest === was.o && onDay(a.orders, newest) > was.n))) {
      out.push({ kind: "order", account: a.name, when: newest, worth: a.yearCents ?? 0 });
    }
  }
  const had = new Set(seen.roots ?? []);
  for (const r of view.tree.roots ?? []) if (r.plaque && !had.has(r.key)) out.push({ kind: "takeover", root: r.key });
  return out;
}

/**
 * The order the changes play in, calm and from the ground up: a root taken over first, then the accounts that
 * changed state, won back before slipping before lost, the larger account first and one at a time; then the new
 * orders, together, since a leaf is small.
 */
export function stepsOf(events = []) {
  const RANK = { won_back: 0, slip: 1, lost: 2 };
  const steps = [];
  const takeovers = events.filter((e) => e.kind === "takeover");
  if (takeovers.length) steps.push(takeovers);
  const states = events.filter((e) => e.kind in RANK)
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.worth - a.worth || (a.account < b.account ? -1 : 1))
    .slice(0, STATES_PLAYED);
  for (const e of states) steps.push([e]);
  const orders = events.filter((e) => e.kind === "order").sort((a, b) => b.worth - a.worth || (a.account < b.account ? -1 : 1)).slice(0, ORDERS_PLAYED);
  if (orders.length) steps.push(orders);
  return steps;
}

/**
 * The tree as it stood before an account's change, for the moment it changes: the same tree with that one account
 * in its old state. The browser draws it with lib/tree.js and lets the old lines give way to the new.
 */
export function treeBefore(tree, e) {
  if (!e?.account || !e.from) return tree;
  return {
    ...tree,
    accounts: tree.accounts.map((a) => (a.name !== e.account ? a : {
      ...a,
      state: e.from,
      missed: e.from === "slipping" ? Math.max(1, a.missed || 1) : 0,
      back: e.from === "won_back" ? a.back : null,
    })),
  };
}
