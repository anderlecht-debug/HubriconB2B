/**
 * The hourly pass over every client (docs/history/SPEC.md section 7.8), in one place for the two that run it:
 *
 *   api/hourly.js               on Vercel's own schedule (vercel.json "schedules"), the one that keeps the hour
 *   scripts/hubris-catchup.mjs  in GitHub Actions, the backup, and by hand
 *
 * GitHub starts a scheduled job when it has room. From 6 to 23 December 2026 the "hourly" one ran 47 times, 7.3 hours
 * apart at the median, and on 9 of 16 days not once between 7:00 and noon in Chicago, the only hours the Monday
 * lists and the weekly report go out (lib/owner_mornings.js MORNING).
 *
 * Both may run in the same hour: a push is claimed before it is sent and a morning's push is logged by its day, so the
 * second pass finds nothing left to say. Each step stands alone: one that fails is said, and the rest still run.
 *
 *   hourlyPass({ store, founder, db, env, now, say, wrong, remind, built }) -> { ran, failed: [what failed] }
 *     built: where the software the owners' Claudes wrote is kept, for its reminders. Left out, lib/built/live.js says, and off is null
 */
import { runAll, runSaid } from "./agent.js";
import { deliverPushes } from "./owner_push.js";
import { morningPushes } from "./owner_mornings.js";
import { heldIn } from "./built/on_map.js";
import { deliverToHagen } from "./founder_push.js";
import { readyHomes } from "./home_kept.js";
import { homeReady } from "./owner_route.js";
import { liveBuilt } from "./built/live.js";
import { reminderPushes, reminderWords } from "./built/remind_run.js";

/** The most minutes each step may take. Together, and with the end of a Home begun at the last moment, they fit in the time Vercel gives the pass (api/hourly.js). */
export const MINUTES = { live: 2, runs: 3, mornings: 1, alerts: 2, reminders: 2, hagen: 1.75, home: 1.25 };

export async function hourlyPass({ store, founder = null, db = null, env = {}, now = new Date(), say = () => {}, wrong = () => {}, remind = null, minute = 60000, built }) {
  const failed = [];
  // a step that hangs is left behind after its minutes, so what comes after it still runs.
  // One that sends starts no new message in its last minute and a quarter: each is marked before it goes, so none may be cut off half way (lib/send_limit.js)
  const until = (most) => Date.now() + (most - 1.25) * minute;
  const within = (run, most) => { let t; return Promise.race([run(), new Promise((_, no) => { t = setTimeout(() => no(new Error(`not finished in ${most} minutes`)), most * minute); })]).finally(() => clearTimeout(t)); };
  const step = async (name, run, most) => {
    try { await within(run, most); } catch (err) { failed.push(name); wrong(`${name}: ${err?.message ?? err}`); }
  };
  // the live connections first, so the pass below runs on what they brought (docs/build/LIVE.md); off unless Hagen says yes.
  // One that can't be read has never failed the pass: it says so on the client's own page.
  if (env.HUBRIS_LIVE === "on") {
    try {
      const [{ readLive }, { supabaseLiveStore }, { readAnyFile }] = await Promise.all([import("./live_run.js"), import("./live_store.js"), import("./owner_route.js")]);
      const read = await within(() => readLive({ store, live: supabaseLiveStore(db), key: env.LIVE_KEY, env, read: readAnyFile }), MINUTES.live);
      say(`Live connections: ${read.length} read, ${read.filter((r) => Object.keys(r.changed).length).length} with something new, ${read.filter((r) => !r.ok).length} failed.`);
    } catch (err) { wrong(`The live connections weren't read: ${err?.message ?? err}`); }
  }
  // asked once a pass, and only when something needs it
  let kept = null; const software = () => (kept ??= built !== undefined ? Promise.resolve(built) : liveBuilt({ env, db }));
  let ran = 0;
  await step("The clients' runs", async () => {
    const res = await runAll({ store, trigger: "catch_up", now });
    ran = res.ran;
    for (const r of res.results) say(runSaid(r));
    say(`${res.ran} client(s) run, ${res.failed.length} failed.`);
    for (const f of res.failed) failed.push(f.clientId);
  }, MINUTES.runs);
  // the first morning after Today opens, each Monday's kept lists, and who is new on one: written to the outbox here, sent just below
  await step("The mornings", async () => {
    // side by side, so neither waits on the other's minute, and one that fails takes nothing from the other
    const [lists, reminders] = await Promise.allSettled([morningPushes({ store, now, held: async (id) => { const b = await software(); return b ? heldIn(b.store, id) : []; } }), software().then((b) => reminderPushes({ store, built: b, now, until: until(MINUTES.mornings + 1) }))]);
    if (reminders.status === "rejected") { failed.push("The reminders"); wrong(`The reminders: ${reminders.reason?.message ?? reminders.reason}`); }
    else { const r = reminders.value; if (r.told || r.left) say(`Reminders: ${r.told} written${r.left ? `, ${r.left} business(es) left for the next pass` : ""}.`); for (const f of r.failed) { failed.push(f.clientId); wrong(`${f.clientId}: reminders FAILED: ${f.error}`); } }
    if (lists.status === "rejected") throw lists.reason;
    const m = lists.value;
    say(`Mornings: ${m.first} first-morning, ${m.monday} Monday, ${m.report} weekly report, ${m.fresh} with somebody new${m.failed.length ? `, ${m.failed.length} client(s) failed` : ""}.`);
    for (const f of m.failed) { failed.push(f.clientId); wrong(`${f.clientId}: mornings FAILED: ${f.error}`); }
  }, MINUTES.mornings);
  // every push nobody has had yet, from these runs or ones that couldn't go out before (lib/owner_push.js)
  await step("The owners' alerts", async () => {
    const sent = await deliverPushes({ store, env, now, until: until(MINUTES.alerts), reminder: async (event) => reminderWords({ store, built: await software(), event, now }) });
    say(`Alerts: ${sent.pushed} pushed, ${sent.emailed} by email, ${sent.waiting} still waiting.`);
  }, MINUTES.alerts);
  if (remind) await step("The booking reminders", async () => {
    const r = await remind({ until: until(MINUTES.reminders) });
    say(`Bookings: ${r.checked ?? 0} call(s) checked, ${(r.sent ?? []).length} message(s) sent.`);
    if (r.status !== 200) throw new Error(`status ${r.status}: ${r.say ?? ""}`);
  }, MINUTES.reminders);
  // Hagen's own (lib/founder_push.js): a Meet booked, a card saved, a broken run, a pause or a cancel, from the last two days, each sent once
  if (founder) {
    try {
      const mine = await within(() => deliverToHagen({ store: founder, env, now, until: until(MINUTES.hagen) }), MINUTES.hagen);
      say(`Hagen's alerts: ${mine.pushed} pushed, ${mine.emailed} by email, ${mine.waiting} still waiting.`);
    } catch (err) { wrong(`Hagen's alerts didn't go out: ${err?.message ?? err}`); }
  }
  // last, Home made ready for whoever opened it lately, so the first look of the day waits on nothing (lib/home_kept.js). One that
  // isn't ready is only worked out when they open it, so it never fails the pass
  try {
    const began = Date.now(), clock = () => new Date(now.getTime() + Date.now() - began);   // it moves, so the pass stops in time
    const homes = await readyHomes({ store, open: homeReady({ store, now: clock }), now: clock, minutes: MINUTES.home });
    say(`Home: ${homes.ready} ready${homes.failed.length ? `, ${homes.failed.length} not` : ""}.`);
    for (const f of homes.failed) wrong(`${f.clientId}: Home not made ready: ${f.error}`);
  } catch (err) { wrong(`Home not made ready: ${err?.message ?? err}`); }
  return { ran, failed };
}
