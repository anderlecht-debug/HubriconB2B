/**
 * What changed on the tree since the owner last saw it (docs/history/SPEC.md section 10.2's motion table, task 16b),
 * as pure functions of two views. The owner app keeps a small snapshot of Home's tree on the owner's device each
 * time Home is drawn, and plays each change once, the first time the owner sees it.
 *
 *   seenOf(view)               -> the snapshot: each account's state and newest order, the roots taken over, and
 *                                 the calls Hubris has sent
 *   eventsBetween(seen, view)  -> [{ kind, account | root | id, ... }]: nothing on the first visit (no snapshot),
 *                                 nothing when the snapshot is the view's own (a refresh)
 *   stepsOf(events)            -> the order they play in, one step at a time
 *   actedLine(acts)            -> the short line beside the Hubris pulse: "Reminded Acme Foods"
 *
 * The kinds and their seconds are the motion table's: a new order engraves a leaf (1 s), an account that slips
 * frays (2 s), one lost soots from the tip (3 s), one won back is stitched (1.5 s), a tool taken over inks its
 * root in (2 s); and when Hubris sends a call the pulse gives one brighter ring.
 */

/** Each event's length in milliseconds, as the stylesheet plays it. */
export const EVENT_MS = { order: 1000, slip: 2000, lost: 3000, won_back: 1500, takeover: 2000, acted: 1200 };
/** The class each event sets on what it moves, inside the reduced-motion "no-preference" rule. */
export const EVENT_CLASS = { order: "is-engraving", slip: "is-fraying", lost: "is-sooting", won_back: "is-knitting", takeover: "is-inking", acted: "is-acting" };
/** The calls the owner sends to a supplier themselves, and the tool takeovers, which are not Hubris writing to a buyer. */
export const NOT_SENT_BY_HUBRIS = ["rebate", "price_creep", "tool"];
/** The snapshot's shape; a snapshot of another shape is read as none (and plays nothing). */
export const SEEN_V = 1;
// at most this many sent calls are remembered, newest first; anything older is never news again
const ACTS_KEPT = 60;
// at most this many changes of state play one after another; the rest simply show in their new state
const STATES_PLAYED = 4;
// at most this many new orders engrave at once
const ORDERS_PLAYED = 8;

const newestOf = (orders = []) => orders.reduce((m, o) => (o.when > m ? o.when : m), "");
const onDay = (orders = [], day) => orders.filter((o) => o.when === day).length;

/** The calls Hubris itself sent (they went out), newest first: id, when, account and kind. */
export function actsOf(calls = []) {
  return calls
    .filter((c) => ["out", "due", "landed", "missed"].includes(c.state) && !NOT_SENT_BY_HUBRIS.includes(c.kind) && (c.evidence?.account ?? c.find?.who))
    .map((c) => ({ id: c.id, at: c.out_at ?? c.issued_at, account: c.evidence?.account ?? c.find?.who, kind: c.kind }))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1));
}

/** What the owner has now seen of Home: small enough to keep on the device. */
export function seenOf(view) {
  const tree = view?.tree ?? { accounts: [], roots: [] };
  const accounts = {};
  for (const a of tree.accounts ?? []) {
    const o = newestOf(a.orders);
    accounts[a.name] = { s: a.state, o, n: onDay(a.orders, o) };
  }
  const acts = (view?.calls?.acts ?? []).slice(0, ACTS_KEPT);
  return {
    v: SEEN_V,
    accounts,
    roots: (tree.roots ?? []).filter((r) => r.plaque).map((r) => r.key).sort(),
    acts: acts.map((x) => x.id),
    actsFrom: acts.length ? acts[acts.length - 1].at : null,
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
  const sent = new Set(seen.acts ?? []);
  for (const x of view.calls?.acts ?? []) {
    if (sent.has(x.id)) continue;
    // older than anything remembered: it was seen long ago
    if (seen.actsFrom && x.at < seen.actsFrom) continue;
    out.push({ kind: "acted", id: x.id, account: x.account, act: x.kind, at: x.at });
  }
  return out;
}

/**
 * The order the changes play in, calm and from the ground up: a root taken over first, then the accounts that
 * changed state, won back before slipping before lost, the larger account first and one at a time; then the new
 * orders, together, since a leaf is small. The ring beside the pulse plays with the first step.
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

// what each kind of call Hubris sends to a buyer does, in a word or two
const DID = { slipping: "Reminded", lapsed: "Wrote to", cross_sell: "Wrote to", item_stopped: "Wrote to", stale_price: "Wrote to", small_drop: "Wrote to", cost_to_serve: "Wrote to", slow_payer: "Reminded" };

/** The short line beside the pulse for the calls just sent, newest first: "Reminded Acme Foods", "…, and 2 more". */
export function actedLine(acted = []) {
  if (!acted.length) return "";
  const [first] = [...acted].sort((a, b) => (a.at < b.at ? 1 : -1));
  const line = `${DID[first.act] ?? "Wrote to"} ${first.account}`;
  return acted.length > 1 ? `${line}, and ${acted.length - 1} more` : line;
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
