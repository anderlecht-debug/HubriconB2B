/**
 * The two pushes no file sets off (docs/build/FDE.md, "Ready on day one", 2026-12-13). The hourly catch-up
 * (scripts/hubris-catchup.mjs) writes them to the outbox, and they go out like every other push (lib/owner_push.js
 * deliverPushes: to the owner's devices, or by email when no device takes it, once the owner has signed in):
 *
 *   the first morning   once, on the first morning after the owner opened Today (MORNING, where they are): the lists
 *                       ready in Built (lib/own_propose.js), the first by name. Nothing when none is ready.
 *   Monday              each Monday morning, what the owner's kept lists show this week, worked out on their latest
 *                       files (lib/own.js ownResult). Nothing when no list is kept, or none shows anybody.
 *
 * Neither writes to a buyer, charges or changes anything: each is one notification to the owner, and nothing in either
 * needs the owner's own AI.
 *
 *   firstMorning({ inputs, log, now, discovery })         -> { title, body, kind, day } or null          (pure)
 *   mondayLists({ inputs, log, now })                     -> { title, body, kind, day } or null          (pure)
 *   morningPushes({ store, now })                         -> { first, monday, failed }
 */
import { NoFiles } from "./agent_store.js";
import { keptResult, namedLists } from "./own.js";
import { proposeLists } from "./own_propose.js";
import { localNow } from "./local_time.js";

/** The hours that count as the owner's morning, in minutes after midnight where they are: 7:00 to 11:59. */
export const MORNING = [7 * 60, 12 * 60];
const DAY = 86400000;
const nextDay = (iso) => new Date(Date.parse(`${iso}T12:00:00Z`) + DAY).toISOString().slice(0, 10);
const isoWeekday = (iso) => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const zoneOf = (setup = {}) => setup.time_zone ?? setup.timezone ?? "America/Chicago";
const asOfOf = (rows = []) => rows.reduce((m, r) => (r.when > m ? r.when : m), "");
const WORD = ["No", "One", "Two", "Three"];

/** The local day, and whether it is the owner's morning. */
function morningOf(now, setup) {
  const { date, minutes } = localNow(now, zoneOf(setup));
  return { day: date, morning: minutes >= MORNING[0] && minutes < MORNING[1] };
}

export function firstMorning({ inputs = null, log = [], now = new Date(), discovery = null } = {}) {
  const setup = inputs?.setup ?? {};
  const opened = setup.steps?.opened_at;
  if (!opened || !inputs?.rows?.length) return null;
  const { day, morning } = morningOf(now, setup);
  if (!morning || day !== nextDay(localNow(new Date(opened), zoneOf(setup)).date)) return null;
  if (log.some((l) => l.what === "first_morning")) return null;
  const ready = proposeLists({ inputs, asOf: asOfOf(inputs.rows), discovery: discovery ?? setup.discovery, kept: namedLists(inputs.own) });
  if (!ready.length) return null;
  const [p] = ready;
  const noun = p.noun ?? "account";
  const shows = p.total ? ` ${p.name} shows ${p.total} ${p.total === 1 ? noun : `${noun}s`} today, ${p.rows[0].who} first.` : "";
  return { kind: "first_morning", day, title: "Your lists are ready",
    body: `${WORD[ready.length]} ${ready.length === 1 ? "list is" : "lists are"} ready in Built, from your own invoices.${shows} Keep the ones you want.` };
}

export function mondayLists({ inputs = null, log = [], now = new Date() } = {}) {
  const setup = inputs?.setup ?? {};
  const kept = namedLists(inputs?.own);
  if (!kept.length || !inputs?.rows?.length || !setup.steps?.opened_at) return null;
  const { day, morning } = morningOf(now, setup);
  if (!morning || isoWeekday(day) !== 1) return null;
  if (log.some((l) => l.what === "monday_lists" && l.detail?.day === day)) return null;
  const asOf = asOfOf(inputs.rows);
  // one held, or waiting on a file, has nothing true to say this morning: Today says why
  const shown = kept.map((o) => ({ name: o.name, ...keptResult(o, inputs, asOf) })).filter((s) => !s.held && !s.needs);
  if (!shown.some((s) => s.total)) return null;
  const each = shown.map((s) => (s.total ? `${s.name}: ${s.total}, ${s.rows.slice(0, 2).map((r) => r.who).join(" and ")}${s.total > 2 ? " first" : ""}${s.recalled ? " (the version before its last change)" : ""}.` : `${s.name}: nobody this week.`));
  return { kind: "monday_lists", day, title: "Your lists this week", body: `${each.join(" ")} From your own invoices. Each is on Today.` };
}

/** Every client's first morning and Monday, each on its own: one client's failure never stops another's. */
export async function morningPushes({ store, now = new Date() }) {
  const out = { first: 0, monday: 0, failed: [] };
  const at = now.toISOString();
  for (const id of await store.clients()) {
    try {
      let inputs;
      try { inputs = await store.inputs(id); } catch (err) { if (err instanceof NoFiles) continue; throw err; }
      const log = await store.recent(id, 400);
      const discovery = inputs.setup?.discovery ?? (await store.discovery?.(id).catch(() => null)) ?? null;
      const first = firstMorning({ inputs, log, now, discovery });
      if (first) {
        await store.emit({ client_id: id, at, type: "push", body: { call: null, title: first.title, body: first.body, kind: first.kind } });
        await store.log({ client_id: id, at, trigger: "catch_up", what: "first_morning", detail: { day: first.day } });
        out.first++;
      }
      const monday = mondayLists({ inputs, log, now });
      if (monday) {
        await store.emit({ client_id: id, at, type: "push", body: { call: null, title: monday.title, body: monday.body, kind: monday.kind } });
        await store.log({ client_id: id, at, trigger: "catch_up", what: "monday_lists", detail: { day: monday.day } });
        out.monday++;
      }
    } catch (err) {
      out.failed.push({ clientId: id, error: String(err?.message ?? err) });
    }
  }
  return out;
}
