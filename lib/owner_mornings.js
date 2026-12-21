/**
 * The three pushes no file sets off (docs/build/FDE.md, "Ready on day one", 2026-12-13). The hourly catch-up
 * (scripts/hubris-catchup.mjs) writes them to the outbox, and they go out like every other push (lib/owner_push.js
 * deliverPushes: to the owner's devices, or by email when no device takes it, once the owner has signed in):
 *
 *   the first morning   once, on the first morning after the owner opened Today (MORNING, where they are): the lists
 *                       ready in Built (lib/own_propose.js), the first by name. Nothing when none is ready.
 *   Monday              each Monday morning, what the owner's kept lists show this week, worked out on their latest
 *                       files (lib/own.js ownResult). Nothing when no list is kept, or none shows anybody.
 *   somebody new        any other morning, who came onto a kept list since the last look (lib/own_watch.js). Nothing
 *                       when nobody did: a name already there is not news, and a name that left is on Today only.
 *
 * Neither writes to a buyer, charges or changes anything: each is one notification to the owner, and nothing in either
 * needs the owner's own AI.
 *
 *   firstMorning({ inputs, log, now, discovery })         -> { title, body, kind, day } or null          (pure)
 *   mondayLists({ inputs, log, now })                     -> { title, body, kind, day } or null          (pure)
 *   morningPushes({ store, now })                         -> { first, monday, fresh, failed }
 *   newOnLists({ inputs, now, watched })                  -> { look, push }: the look to keep, or null when nothing
 *                                                         moved, and the push, or null                      (pure)
 */
import { NoFiles } from "./agent_store.js";
import { isList, ownResult } from "./own.js";
import { proposeLists } from "./own_propose.js";
import { lookAt } from "./own_watch.js";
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
  const ready = proposeLists({ inputs, asOf: asOfOf(inputs.rows), discovery: discovery ?? setup.discovery, kept: (inputs.own ?? []).filter(isList) });
  if (!ready.length) return null;
  const [p] = ready;
  const noun = p.noun ?? "account";
  const shows = p.total ? ` ${p.name} shows ${p.total} ${p.total === 1 ? noun : `${noun}s`} today, ${p.rows[0].who} first.` : "";
  return { kind: "first_morning", day, title: "Your lists are ready",
    body: `${WORD[ready.length]} ${ready.length === 1 ? "list is" : "lists are"} ready in Built, from your own invoices.${shows} Keep the ones you want.` };
}

export function mondayLists({ inputs = null, log = [], now = new Date() } = {}) {
  const setup = inputs?.setup ?? {};
  const kept = (inputs?.own ?? []).filter(isList);
  if (!kept.length || !inputs?.rows?.length || !setup.steps?.opened_at) return null;
  const { day, morning } = morningOf(now, setup);
  if (!morning || isoWeekday(day) !== 1) return null;
  if (log.some((l) => l.what === "monday_lists" && l.detail?.day === day)) return null;
  const asOf = asOfOf(inputs.rows);
  const shown = kept.map((o) => ({ name: o.name, ...ownResult(o, inputs, asOf) }));
  if (!shown.some((s) => s.total)) return null;
  const each = shown.map((s) => (s.total ? `${s.name}: ${s.total}, ${s.rows.slice(0, 2).map((r) => r.who).join(" and ")}${s.total > 2 ? " first" : ""}.` : `${s.name}: nobody this week.`));
  return { kind: "monday_lists", day, title: "Your lists this week", body: `${each.join(" ")} From your own invoices. Each is on Today.` };
}

const andMore = (names, most = 2) => (names.length <= most ? names.join(" and ") : `${names.slice(0, most).join(", ")} and ${names.length - most} more`);

/** One look a day, on the owner's morning: a second pass the same morning finds the day already looked at, or no change. */
export function newOnLists({ inputs = null, now = new Date(), watched = null } = {}) {
  const none = { look: null, push: null };
  const setup = inputs?.setup ?? {};
  if (!inputs?.rows?.length || !setup.steps?.opened_at || !(inputs.own ?? []).some(isList)) return none;
  const { day, morning } = morningOf(now, setup);
  if (!morning || watched?.day === day) return none;
  const { look, moved, news } = lookAt(inputs.own, inputs, asOfOf(inputs.rows), { today: day, last: watched });
  const fresh = news.filter((n) => n.came.length);
  const push = fresh.length ? { kind: "new_on_lists", day, title: "New on your lists",
    body: `${fresh.map((n) => `${n.name}: ${andMore(n.came)}.`).join(" ")} From your own invoices. ${fresh.length === 1 ? "It is" : "Each is"} on Today.` } : null;
  return { look: moved ? look : null, push };
}

/** Every client's first morning and Monday, each on its own: one client's failure never stops another's. */
export async function morningPushes({ store, now = new Date() }) {
  const out = { first: 0, monday: 0, fresh: 0, failed: [] };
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
      const seen = newOnLists({ inputs, now, watched: (await store.watched?.(id)) ?? null });
      // Monday's push already names every list, so somebody new that morning is marked on Today and not pushed twice
      if (seen.push && !monday) {
        await store.emit({ client_id: id, at, type: "push", body: { call: null, title: seen.push.title, body: seen.push.body, kind: seen.push.kind } });
        out.fresh++;
      }
      if (seen.look) await store.log({ client_id: id, at, trigger: "catch_up", what: "lists_watched", detail: seen.look });
    } catch (err) {
      out.failed.push({ clientId: id, error: String(err?.message ?? err) });
    }
  }
  return out;
}
