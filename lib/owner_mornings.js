/**
 * The four pushes no file sets off (docs/build/FDE.md, "Ready on day one", 2026-12-13). The hourly catch-up
 * (scripts/hubris-catchup.mjs) writes them to the outbox, and they go out like every other push (lib/owner_push.js
 * deliverPushes: to the owner's devices, or by email when no device takes it, once the owner has signed in):
 *
 *   the first morning   once, on the first morning after the owner opened Today (MORNING, where they are): what the
 *                       map found (lib/gaps_now.js), the most pressing by name. Nothing when it found none.
 *   Monday              each Monday morning, what the owner's kept lists show this week, worked out on their latest
 *                       files (lib/own.js ownResult). Nothing when no list is kept, or none shows anybody.
 *   somebody new        any other morning, who came onto a kept list since the last look (lib/own_watch.js). Nothing
 *                       when nobody did: a name already there is not news, and a name that left is on Today only.
 *
 *   the weekly report   on the morning the owner chose for it (lib/weekly_report.js), that it is ready and what its lists
 *                       show. It is the one push about lists that morning, so it names the others' news too.
 *
 * Neither writes to a buyer, charges or changes anything: each is one notification to the owner, and nothing in either
 * needs the owner's own AI.
 *
 *   firstMorning({ inputs, log, now })                    -> { title, body, kind, day } or null          (pure)
 *   mondayLists({ inputs, log, now, news })               -> { title, body, kind, day } or null          (pure)
 *   weeklyReport({ inputs, log, now, news })              -> { title, body, kind, day } or null          (pure)
 *   morningPushes({ store, now, held })                   -> { first, monday, fresh, report, failed }; held(id): what their software that is on keeps
 *                                                            (lib/built/on_map.js heldIn), so nobody is told a list kept there is still kept by hand
 *   newOnLists({ inputs, now, watched })                  -> { look, push, news }: the look to keep, or null when nothing
 *                                                         moved, and the push, or null                      (pure)
 */
import { NoFiles } from "./agent_store.js";
import { keptResult, namedLists } from "./own.js";
import { gapsNow } from "./gaps_now.js";
import { ontologyOf } from "./ontology.js";
import { waitsSaid } from "./waiting.js";
import { WHOLE, lookAt } from "./own_watch.js";
import { localNow, withDay } from "./local_time.js";
import { reportOf } from "./weekly_report.js";
import { lastDay } from "./last_day.js";
import { aiPhrases, said } from "./ai_gate.js";
import { ourWords } from "./our_words.js";
import { nameIn } from "./worked_out.js";

/** The hours that count as the owner's morning, in minutes after midnight where they are: 7:00 to 11:59. */
export const MORNING = [7 * 60, 12 * 60];
const DAY = 86400000;
const nextDay = (iso) => new Date(Date.parse(`${iso}T12:00:00Z`) + DAY).toISOString().slice(0, 10);
const isoWeekday = (iso) => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const zoneOf = (setup = {}) => setup.time_zone ?? setup.timezone ?? "America/Chicago";

/** The local day, and whether it is the owner's morning. */
function morningOf(now, setup) {
  const { date, minutes } = localNow(now, zoneOf(setup));
  return { day: date, morning: minutes >= MORNING[0] && minutes < MORNING[1] };
}

export function firstMorning({ inputs = null, log = [], now = new Date(), held = [] } = {}) {
  const setup = inputs?.setup ?? {};
  const opened = setup.steps?.opened_at;
  if (!opened || !inputs?.rows?.length) return null;
  const { day, morning } = morningOf(now, setup);
  if (!morning || day !== nextDay(localNow(new Date(opened), zoneOf(setup)).date)) return null;
  if (log.some((l) => l.what === "first_morning")) return null;
  const asOf = lastDay(inputs.rows, inputs.today), gaps = asOf ? gapsNow({ inputs, ont: ontologyOf(inputs), today: day, held }) : [];
  if (!gaps.length) return null;
  const more = gaps.length - 1;
  return { kind: "first_morning", day, title: "Still kept by hand",
    body: `${ended(gaps[0].title)}${more ? ` And ${more === 1 ? "1 more list" : `${more} more lists`} on Today and your map.` : ""} Press Build it on the ones you want software for.${stillOut(inputs)}` };
}

/** Names in a sentence: two, or the first two and how many more. An item's name can hold a comma, so then a semicolon parts them. */
const andMore = (names, most = 2) => (names.length <= most ? names.join(" and ") : `${names.slice(0, most).join(names.some((x) => x.includes(",")) ? "; " : ", ")} and ${names.length - most} more`);
/** A sentence's full stop, unless a name ("Ann Foods Inc.") brought its own. */
const ended = (s) => (/[.?!]$/.test(s) ? s : `${s}.`);

/** What none of it counts yet: a file that waits on their answer (lib/waiting.js). */
const stillOut = (inputs) => { const out = waitsSaid(inputs); return out && ` ${out}`; };

/** The most lists one alert names. */
const IN_A_PUSH = 12;

export function mondayLists({ inputs = null, log = [], now = new Date(), news = [] } = {}) {
  const setup = inputs?.setup ?? {};
  // one the owner only opens when they want it is not among the week's lists
  const kept = namedLists(inputs?.own).filter((o) => o.every !== 0);
  if (!kept.length || !inputs?.rows?.length || !setup.steps?.opened_at) return null;
  const { day, morning } = morningOf(now, setup);
  if (!morning || isoWeekday(day) !== 1) return null;
  if (log.some((l) => ["monday_lists", "weekly_report"].includes(l.what) && l.detail?.day === day)) return null;
  const { shown, said } = listsSaid(kept, inputs, news);
  if (!shown.some((s) => s.total)) return null;
  return { kind: "monday_lists", day, title: "Your lists this week", body: `${said} From your own invoices. Each is on Today.${stillOut(inputs)}` };
}

/** Each list's name, how many are on it and who comes first, in one line a list. */
function listsSaid(kept, inputs, news) {
  const asOf = lastDay(inputs.rows, inputs.today);
  // one held, or waiting on a file, has nothing true to say this morning: Today says why
  const shown = kept.map((o) => ({ name: o.name, says: nameIn(o), ...keptResult(o, inputs, asOf) })).filter((s) => !s.held && !s.needs);
  // who came onto a list since its last look is named first: this push is the only one that morning
  const cameOn = (s) => (news.find((n) => n.name === s.name)?.came ?? []).filter((who) => who !== WHOLE);
  // an alert says a few lists and no more: those someone new is on first, then those with anyone on them
  const lead = (s) => (cameOn(s).length ? 2 : s.total ? 1 : 0), told = shown.length > IN_A_PUSH ? [...shown].sort((a, b) => lead(b) - lead(a)).slice(0, IN_A_PUSH) : shown, more = shown.length - told.length;
  const each = told.map((s) => (s.total && cameOn(s).length ? `${s.says}: ${s.total}, ${cameOn(s).length} new: ${ended(andMore(cameOn(s)))}` : s.total ? `${s.says}: ${s.total}, ${s.rows.slice(0, 2).map((r) => r.who).join(" and ")}${s.total > 2 ? " first" : ""}${s.recalled ? " (the version before its last change)" : ""}.` : `${s.says}: nobody this week.`));
  return { shown, said: `${each.join(" ")}${more ? ` And ${more} more.` : ""}` };
}

export function weeklyReport({ inputs = null, log = [], now = new Date(), news = [] } = {}) {
  const setup = inputs?.setup ?? {}, r = reportOf(inputs);
  if (!r || !inputs.rows?.length || !setup.steps?.opened_at) return null;
  const { day, morning } = morningOf(now, setup);
  if (!morning || isoWeekday(day) !== r.day) return null;
  // set up this same morning: they have it open, and the first one to be told of is next week's
  if (r.at && localNow(new Date(r.at), zoneOf(setup)).date === day) return null;
  // one push about lists a morning, whichever went first
  if (log.some((l) => ["monday_lists", "weekly_report"].includes(l.what) && l.detail?.day === day)) return null;
  // the lists in it first; then, as this is the morning's one push about lists, every other on a Monday, and one with news any day
  const kept = namedLists(inputs.own), inIt = kept.filter((o) => r.lists.includes(o.name));
  const others = kept.filter((o) => !inIt.includes(o) && (isoWeekday(day) === 1 || news.some((x) => x.name === o.name && x.came?.length)));
  const { said } = listsSaid([...inIt, ...others], inputs, news);
  return { kind: "weekly_report", day, title: "Your weekly report is ready", body: `${said ? `${said} ` : ""}From your own files, to print or download.${stillOut(inputs)}` };
}

/**
 * One look a day, on the owner's morning: a second pass the same morning finds the day already looked at, or no change.
 * news is who came on and who left, for Monday's push to name.
 */
export function newOnLists({ inputs = null, now = new Date(), watched = null } = {}) {
  const none = { look: null, push: null, news: [] };
  const setup = inputs?.setup ?? {};
  if (!inputs?.rows?.length || !setup.steps?.opened_at || !namedLists(inputs.own).length) return none;
  const { day, morning } = morningOf(now, setup);
  if (!morning || watched?.day === day) return none;
  const { look, moved, news } = lookAt(inputs.own, inputs, lastDay(inputs.rows, inputs.today), { today: day, last: watched });
  const fresh = news.filter((n) => n.came.length);
  const named = (n) => nameIn(namedLists(inputs.own).find((o) => o.name === n.name) ?? n);
  const push = fresh.length ? { kind: "new_on_lists", day, title: "New on your lists",
    body: `${fresh.slice(0, IN_A_PUSH).map((n) => (n.came[0] === WHOLE ? `${named(n)} shows today.` : `${named(n)}: ${ended(andMore(n.came))}`)).join(" ")}${fresh.length > IN_A_PUSH ? ` And ${fresh.length - IN_A_PUSH} more lists.` : ""} From your own files. ${fresh.length === 1 ? "It is" : "Each is"} on Today.${stillOut(inputs)}` } : null;
  return { look: moved ? look : null, push, news };
}

/** Every client's first morning and Monday, each on its own: one client's failure never stops another's. */
export async function morningPushes({ store, now = new Date(), held = null }) {
  const out = { first: 0, monday: 0, fresh: 0, report: 0, failed: [] };
  const at = now.toISOString();
  // said once a morning however many passes run at that moment, or if the line in the log that says it went was lost
  const once = (id, p, about, ours) => { const e = { client_id: id, at, type: "push", body: { call: null, title: p.title, body: ours(p.body), kind: p.kind } }; return store.emitOnce(e, `${about} ${p.day}`); };
  for (const id of await store.clients()) {
    try {
      let inputs;
      try { inputs = withDay(await store.inputs(id), now); } catch (err) { if (err instanceof NoFiles) continue; throw err; }
      const log = await store.recent(id, 400), words = aiPhrases([["inputs", inputs]], { ours: ourWords }), ours = (s) => said(s, words);   // a word only their AI wrote goes out in quotes
      // what their software keeps is read only where there is something to say; where it can't be, this pass says nothing and the next one asks again
      let first = firstMorning({ inputs, log, now });
      if (first && held) first = firstMorning({ inputs, log, now, held: await held(id) });
      if (first) {
        const went = await once(id, first, "first_morning", ours);
        await store.log({ client_id: id, at, trigger: "catch_up", what: "first_morning", detail: { day: first.day } });
        if (went) out.first++;
      }
      const seen = newOnLists({ inputs, now, watched: (await store.watched?.(id)) ?? null });
      const report = weeklyReport({ inputs, log, now, news: seen.news });
      const monday = report ? null : mondayLists({ inputs, log, now, news: seen.news });
      if (report) {
        const went = await once(id, report, "lists", ours);
        await store.log({ client_id: id, at, trigger: "catch_up", what: "weekly_report", detail: { day: report.day } });
        if (went) out.report++;
      }
      if (monday) {
        const went = await once(id, monday, "lists", ours);
        await store.log({ client_id: id, at, trigger: "catch_up", what: "monday_lists", detail: { day: monday.day } });
        if (went) out.monday++;
      }
      // one push a morning about the lists: Monday's and the report's name who is new, and a file later that morning is marked on Today
      const told = Boolean(monday || report) || log.some((l) => ["monday_lists", "weekly_report"].includes(l.what) && l.detail?.day === seen.push?.day);
      if (seen.push && !told) {
        if (await once(id, seen.push, "lists", ours)) out.fresh++;
      }
      // kept last: a pass that dies before this says the same names in an hour, and what was already said is refused
      if (seen.look) await store.log({ client_id: id, at, trigger: "catch_up", what: "lists_watched", detail: seen.look });
    } catch (err) {
      out.failed.push({ clientId: id, error: String(err?.message ?? err) });
    }
  }
  return out;
}
