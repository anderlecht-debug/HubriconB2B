/**
 * The Calls (docs/history/SPEC.md section 10.3, task 7c): what Hubris did and what it plans, as a pure
 * function of one client's own calls, Record and setup. It reads no clock but the `now` handed in.
 *
 *   callsView({ calls, record, setup, roots, now }) -> { feed, cards, coming, empty, acts }
 *
 *   feed    one row a call Hubris made, newest first, grouped by day: what it noticed, what it did and
 *           the dollars that followed, with the call's rosette fingerprint, a badge and its state
 *   cards   Attack, Defense and Infrastructure: a short story this month, and behind "See what it made
 *           you" the dollars proven this month, counted, with each account's share
 *   coming  what Hubris plans next: a move inside the house rules goes ahead unless stopped; a move
 *           outside them waits for a yes. Listed by RANK within each: an item an account stopped buying
 *           first, then a late account, then a quiet one (2026-12-13; before, by when each was made)
 */
import { actsOf } from "./tree_events.js";
import { messageFor } from "./notes.js";
import { NO_RANGE } from "./rules.js";

const DAY = 86400000;
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const usdBand = (band) => (Math.round(band[0]) === Math.round(band[1]) ? usd(Math.round(band[0] * 100)) : `${usd(Math.round(band[0] * 100))} to ${usd(Math.round(band[1] * 100))}`);
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const dayTag = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`.toUpperCase();

/** Which side of the business each kind of call works on (sections 7.1 and 7.2). */
export const SIDE = {
  slipping: "attack", lapsed: "attack", cross_sell: "attack", item_stopped: "attack",
  stale_price: "defense", small_drop: "defense", cost_to_serve: "defense", rebate: "defense", price_creep: "defense", slow_payer: "defense",
  tool: "infrastructure",
};
const BADGE = { attack: "ATTACK", defense: "DEFENSE", infrastructure: "DEFENSE", order: "ORDER" };

/** A call's state in the feed's monospace line (section 7, "The life of a call"). */
export const STATE_WORDS = { called: "CALLED", out: "SENT", due: "BEING MEASURED", landed: "LANDED", missed: "MISSED", stopped: "STOPPED", held_back: "HELD BACK" };

/** How long the feed runs before "Earlier". */
export const FEED_ROWS = 30;

/** The seal fingerprint of a call: the leaf of its "called" entry in the client's Record. */
function fingerprintOf(record, id) {
  return record?.entries?.find((e) => e.entry_key === `called:${id}`)?.leaf ?? null;
}

/**
 * One call as a feed row. parts is the sentence in pieces, so the page can set the dollars in blue:
 * [{ t: "..." }, { money: "$1,240" }, { t: "..." }].
 */
export function feedRow(c, record) {
  const f = c.find ?? {};
  const noticed = f.detail ? `${f.detail} ` : "";
  const did = c.state === "stopped" ? "" : `${c.action_text}`;
  const band = c.band ?? [c.evidence?.delta_p5 ?? 0, c.evidence?.delta_p95 ?? 0];
  let parts;
  if (c.state === "landed") parts = [{ t: `${noticed}${did} It made ` }, { money: usd(c.credited_cents ?? 0) }, { t: "." }];
  else if (c.state === "missed") parts = [{ t: `${noticed}${did} It made less than the low end of its range, so it counts nothing.` }];
  else if (c.state === "stopped") parts = [{ t: `${noticed}You stopped this one, so it went nowhere.` }];
  // held back by the draw (lib/agent.js HOLD_BACK): no note, nothing expected, measured only to compare
  else if (c.state === "held_back") parts = [{ t: `${noticed}${c.action_text}${c.measured?.says ? ` ${c.measured.says}` : ""}` }];
  // a reminder to a late account has no dollar range (lib/rules.js NO_RANGE)
  else if (!c.band) parts = [{ t: `${noticed}${did} ${NO_RANGE}` }];
  else parts = [{ t: `${noticed}${did} I expect ` }, { money: usdBand(band) }, { t: " from it in the next 30 days." }];
  const at = c.updated_at ?? c.issued_at;
  return {
    id: c.id,
    at,
    day: at.slice(0, 10),
    parts,
    side: SIDE[c.kind] ?? "attack",
    badge: BADGE[SIDE[c.kind] ?? "attack"],
    state: c.state,
    stateWords: STATE_WORDS[c.state] ?? c.state.toUpperCase(),
    fingerprint: fingerprintOf(record, c.id),
    landed: c.state === "landed",
    evidence: {
      file: c.evidence?.file ?? null,
      lines: c.evidence?.lines ?? [],
      range: c.band ? usdBand(band) : null,
      rule: f.says ?? null,
      made: c.state === "landed" || c.state === "missed" ? usd(c.credited_cents ?? 0) : null,
      how: c.state === "landed" || c.state === "missed" ? `Measured on your own files over the 30 days after it went out.` : null,
    },
  };
}

/** The feed: every call Hubris acted on or was stopped from, newest first, grouped under its day. */
export function feed(calls, record) {
  const rows = calls.filter((c) => !["coming_up", "needs_yes"].includes(c.state)).map((c) => feedRow(c, record))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const days = [];
  for (const r of rows) {
    if (days.at(-1)?.day !== r.day) days.push({ day: r.day, tag: dayTag(r.day), rows: [] });
    days.at(-1).rows.push(r);
  }
  return { rows: rows.length, days };
}

const STORY_EMPTY = {
  attack: "Accounts that go late or quiet, and products an account could add, show here once I act on them.",
  defense: "Prices left behind, supplier rebates, small drops and slow payers show here once I act on them.",
  infrastructure: "The tools I take over, the hours your team stops spending and the health of every file show here.",
};

/** A side's story this month, in Hubris's voice, two or three sentences. */
function story(side, acted, landed, open, setup, roots) {
  if (side === "infrastructure") {
    const over = (setup.tools ?? []).filter((t) => t.taken_over);
    const s = [];
    if (over.length) s.push(`I do the work of ${over.map((t) => t.name).join(" and ")} now, ${usd(over.reduce((n, t) => n + (t.monthly_usd ?? 0) * 100, 0))} a month you no longer pay.`);
    if (acted.length) s.push(`I'm stopping ${plural(acted.length, "tool")} you still pay for.`);
    const sick = roots.filter((r) => r.health && r.health !== "live");
    if (roots.length) s.push(sick.length ? `${plural(sick.length, "file")} need${sick.length === 1 ? "s" : ""} sending again; Home says which.` : "Every file is coming in on time.");
    return s.length ? s.join(" ") : STORY_EMPTY.infrastructure;
  }
  if (!acted.length) return STORY_EMPTY[side];
  const what = side === "attack" ? `I went after ${plural(acted.length, "account")} this month.` : `I guarded your margin in ${plural(acted.length, "place")} this month.`;
  const won = landed.length ? ` ${landed.length} ${landed.length === 1 ? "has" : "have"} brought money back.` : "";
  const wait = open.length ? ` ${open.length} ${open.length === 1 ? "is" : "are"} still out.` : "";
  return `${what}${won}${wait}`;
}

/** The three cards for the month `now` falls in. */
export function cards(calls, { setup = {}, roots = [], now }) {
  const month = now.toISOString().slice(0, 7);
  const label = `${MONTH[+month.slice(5, 7) - 1]}`;
  return ["attack", "defense", "infrastructure"].map((side) => {
    const mine = calls.filter((c) => (SIDE[c.kind] ?? "attack") === side);
    const acted = mine.filter((c) => ["called", "out", "due", "landed", "missed"].includes(c.state) && [c.out_at, c.updated_at].some((t) => String(t ?? "").slice(0, 7) === month));
    const landedNow = mine.filter((c) => c.state === "landed" && (c.updated_at ?? "").slice(0, 7) === month);
    const open = acted.filter((c) => ["called", "out", "due"].includes(c.state));
    const by = new Map();
    for (const c of landedNow) {
      const who = c.evidence?.account ?? c.find?.who ?? "Other";
      by.set(who, (by.get(who) ?? 0) + (c.credited_cents ?? 0));
    }
    const cents = [...by.values()].reduce((s, n) => s + n, 0);
    return {
      side,
      tag: side.toUpperCase(),
      story: story(side, acted, landedNow, open, setup, roots),
      proven: { cents, money: usd(cents), says: `brought in or saved in ${label}`, how: "Counted on your own invoices and statements.",
        shares: [...by].sort((a, b) => b[1] - a[1]).map(([who, c]) => ({ who, money: usd(c) })) },
    };
  });
}

/**
 * What the owner can't see from their chair comes first (docs/build/FDE.md, "Ready on day one", 2026-12-13): an
 * account still ordering but no longer buying an item it bought again and again (lib/attack.js item_stopped), then an
 * account late on its usual order, then one gone quiet; then everything else. Lower is first.
 */
export const RANK = { item_stopped: 0, slipping: 1, lapsed: 2 };
const rankOf = (c) => RANK[c.kind] ?? 3;
/** The order Today lists planned moves in: a yes waiting first, then by RANK, then the oldest, then the most expected. */
export const byRank = (a, b) => (a.state === "needs_yes" ? 0 : 1) - (b.state === "needs_yes" ? 0 : 1)
  || rankOf(a) - rankOf(b)
  || (a.issued_at < b.issued_at ? -1 : a.issued_at > b.issued_at ? 1 : 0)
  || (b.band?.[1] ?? 0) - (a.band?.[1] ?? 0);

/** What Hubris plans next: inside the house rules it goes ahead unless stopped; outside them it waits. */
export function coming(calls, { now, setup = {} } = {}) {
  return calls.filter((c) => c.state === "coming_up" || (c.state === "needs_yes" && !c.approved_at))
    .sort(byRank)
    .map((c) => {
      const band = c.band ?? [0, 0];
      const goes = c.state === "coming_up" && now ? Math.max(0, Math.ceil((Date.parse(c.issued_at) + DAY - now.getTime()) / 3600000)) : null;
      return {
        id: c.id,
        move: c.action_text,
        range: c.band ? usdBand(band) : null,
        side: SIDE[c.kind] ?? "attack",
        kind: c.kind ?? null,
        // first on Today, whatever its state: an item an account stopped buying, which nobody sees from their chair
        lead: c.kind === "item_stopped",
        needsYes: c.state === "needs_yes",
        why: c.state === "needs_yes" ? c.why ?? null : null,
        // what Hubris saw in the owner's own invoices, in one sentence: for a late account, its usual gap and how late it is
        noticed: c.find?.detail ?? null,
        // the note a yes sends, word for word as lib/agent.js sends it; null for a move that writes to nobody
        words: c.find ? messageFor(c.find, { business: setup.business, owner: setup.owner }) : null,
        who: c.evidence?.account ?? c.find?.who ?? null,
        when: c.state === "needs_yes" ? "Waits for your yes." : goes ? `Goes ahead in ${plural(goes, "hour")} unless you stop it.` : "Goes ahead on my next pass unless you stop it.",
      };
    });
}

export function callsView({ calls = [], record = null, setup = {}, roots = [], now = new Date() }) {
  const f = feed(calls, record);
  return {
    feed: f,
    cards: cards(calls, { setup, roots, now }),
    coming: coming(calls, { now, setup }),
    empty: f.rows === 0 ? "Nothing called yet. Your first call follows your first file." : null,
    // the calls Hubris itself sent, newest first: what the pulse beside the business name tells (task 16b)
    acts: actsOf(calls),
  };
}

/** The owner's answer to a planned move: "stop" or "no" ends it; "yes" lets it go on Hubris's next run. */
export function answerCall(call, answer, at) {
  if (answer === "stop" && call.state === "coming_up") return { ...call, state: "stopped", stopped_by: "owner", updated_at: at };
  if (answer === "no" && call.state === "needs_yes") return { ...call, state: "stopped", stopped_by: "owner", updated_at: at };
  if (answer === "yes" && call.state === "needs_yes") return { ...call, approved_at: at, updated_at: at };
  return null;
}
