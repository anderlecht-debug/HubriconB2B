// Henderson Supply's made-up sealed lists (MADE-UP-henderson-calls.json) played onto a store as the agent would have
// left them: each one what a kept list showed for a month, sealed on the Record the day it was sealed as a call of kind
// BUILT (lib/own_proof.js builtCall), and read off the files thirty-one days later, at the dollars the file says it
// brought. Played in time order, so the Record's chain runs in the order things happened. An invented example, for the
// Verdict's tests and still frame (task 7e); nothing here is a client's.
import { GRADING, emptyRecord, sealCalled, sealMeasured } from "../../../lib/calls.js";
import { builtCall } from "../../../lib/own_proof.js";
import { RESULTS } from "../../../lib/results.js";

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
/** The first day of the month after `day`: a sealed list's month runs to it. */
const nextMonth = (day) => { const [y, m] = day.split("-").map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`; };

/** What the reading said about each, in its own words (lib/own_proof.js readBuilt). */
const says = (m) => (m.made_usd ? `The rows this list had shown brought ${usd(m.made_usd)}, on your files.` : `None of the rows this list had shown brought ${RESULTS[m.reads]?.said ?? "its result"}.`);

/** The calls and the timed steps that seal them; play them with playHistory. */
export function historyOf(madeUp, { clientId, file }) {
  const calls = [], steps = [];
  madeUp.forEach((m, i) => {
    const issued = Date.parse(`${m.sealed}T14:00:00Z`);
    const id = `h${String(i + 1).padStart(3, "0")}-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
    const c = { ...builtCall({ list: m.list, reads: m.reads, window: { from: m.sealed, to: nextMonth(m.sealed) }, rows: [] },
      { clientId, id, at: iso(issued), key: `built:${m.list}:${m.sealed}`, file }), state: "called", updated_at: iso(issued) };
    calls.push(c);
    steps.push({ at: iso(issued), c, seal: "called" });
    steps.push({ at: iso(issued + 31 * DAY), c, seal: "measured", made: m.made_usd, says: says(m) });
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
    if (s.seal === "called") { next = sealCalled(record, c, s.at); c.state = "out"; c.out_at = s.at; }
    if (s.seal === "measured") {
      // as the agent grades a BUILT call (lib/agent.js): what the list's rows brought, counted whole above the floor
      const cents = Math.round(s.made * 100), credited = cents >= GRADING.floorCents ? cents : 0;
      next = sealMeasured(record, c, { measuredUsd: credited / 100, grade: c.grade, status: credited > 0 ? "landed" : "missed" }, s.at);
      c.state = credited > 0 ? "landed" : "missed"; c.credited_cents = credited; c.measured = { says: s.says, at: s.at };
    }
    c.updated_at = s.at;
    if (next !== record) await store.putRecord(clientId, next, record.head);
    await store.putCall(c);
  }
}
