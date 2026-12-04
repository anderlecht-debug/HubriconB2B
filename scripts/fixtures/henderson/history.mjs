// Henderson Supply's made-up sealed calls (MADE-UP-henderson-calls.json) played onto a store as the
// agent would have left them: each call sealed on the Record the day it was made, sent the next day,
// and graded thirty days after it went out, on the dollars the file says it made. Played in time
// order, so the Record's chain runs in the order things happened. An invented example, for the
// Verdict's tests and still frame (task 7e); nothing here is a client's.
import { emptyRecord, grade, sealCalled, sealMeasured } from "../../../lib/calls.js";

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const KIND = (move) => (/^Offer /.test(move) ? "cross_sell" : /^Reprice /.test(move) ? "stale_price" : /reorder/.test(move) ? "slipping" : "lapsed");
const GRADE = { cross_sell: "attributable", stale_price: "price_realised", slipping: "attributable", lapsed: "attributable" };

/** What the grader would have said about each, in its own words (lib/agent.js measure). */
function says(kind, who, made, move) {
  if (!made) return `${who} has not ordered since the call.`;
  if (kind === "cross_sell") return `${who} bought ${usd(made)} of ${move.match(/ the (.+?)(?: its neighbours buy)?$/)?.[1] ?? "it"} since the call.`;
  if (kind === "stale_price") return `${who} paid ${usd(made)} more at the new prices since the call.`;
  return `${who} ordered ${usd(made)} in the 30 days after the call.`;
}

/** The calls and the timed steps that seal them; play them with playHistory. */
export function historyOf(madeUp, { clientId, file, rows = [] }) {
  const calls = [], steps = [];
  madeUp.forEach((m, i) => {
    const kind = KIND(m.move), issued = Date.parse(`${m.sealed}T14:00:00Z`);
    const c = {
      id: `h${String(i + 1).padStart(3, "0")}-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, client_id: String(clientId),
      channel: "hubris", module: kind, kind, action_text: `${m.move}.`, expected_impact_usd: (m.low_usd + m.high_usd) / 2,
      band: [m.low_usd, m.high_usd], mandate: "house_rules", issued_at: iso(issued), grade: GRADE[kind], dedupe_key: `${kind}:${m.account}:${m.sealed}`,
      // the lines it rests on: the account's last three invoice lines before the call
      evidence: { rule: kind.toUpperCase(), file, lines: rows.filter((r) => r.who === m.account && r.when < m.sealed).slice(-3).map((r) => r.line), account: m.account, delta_p5: m.low_usd, delta_p95: m.high_usd },
      find: { kind, who: m.account, move: `${m.move}.` }, state: "coming_up", updated_at: iso(issued),
    };
    calls.push(c);
    steps.push({ at: iso(issued), c, seal: "called" });
    steps.push({ at: iso(issued + DAY), c, seal: null, out: true });
    steps.push({ at: iso(issued + 31 * DAY), c, seal: "measured", made: m.made_usd, says: says(kind, m.account, m.made_usd, m.move) });
  });
  steps.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  return { calls, steps };
}

/** Play the steps after `after` and up to `until` onto the store's calls and Record. */
export async function playHistory(store, clientId, { steps }, { until, after = "" }) {
  for (const s of steps.filter((x) => x.at > after && x.at <= until)) {
    const record = (await store.record(clientId)) ?? emptyRecord(clientId);
    const c = (await store.calls(clientId)).find((x) => x.id === s.c.id) ?? { ...s.c };
    let next = record;
    if (s.seal === "called") next = sealCalled(record, c, s.at);
    if (s.out) { c.state = "out"; c.out_at = s.at; }
    if (s.seal === "measured") {
      const g = grade(c, Math.round(s.made * 100));
      next = sealMeasured(record, c, { measuredUsd: g.creditedCents / 100, grade: c.grade, status: g.landed ? "landed" : "missed" }, s.at);
      c.state = g.landed ? "landed" : "missed"; c.credited_cents = g.creditedCents; c.measured = { says: s.says, at: s.at };
    }
    c.updated_at = s.at;
    if (next !== record) await store.putRecord(clientId, next, record.head);
    await store.putCall(c);
  }
}
