/**
 * Whether the software an owner's Claude writes (docs/build/BUILDER.md) is on for the live site, and where it is kept. One setting decides, and
 * anything but "on" is off: then the connector offers no tool for it, the owner app's door and screen for it aren't there, and the frame's address
 * answers 404 (middleware.js).
 *
 *   await liveBuilt({ env, db })     { store, cache, limiter } for lib/owner_route.js and lib/mcp/routes.js, or null: off
 *                                  the store opens every piece for the owner alone, unless OWNER_SOFTWARE_SHARING is "on" too (./alone.js)
 *   await softwareState({ env, db }) "on", "off", or "no tables": the setting is on and the database has nowhere to keep it. For Hagen's page
 *
 * On needs its tables in the database as well (supabase/migrations/20261223000002_owner_software.sql). A deploy may come before they do: then on is off
 * too, and Hagen is told in one line, in the site's log and on the check in Argo's room. Nothing is said to an owner, and nothing they enter is ever left
 * in one server's memory.
 */
import { SlidingWindow } from "../ratelimit.js";
import { databaseBuilt, tablesThere } from "./db_store.js";
import { RATE } from "./door.js";
import { keptBy } from "./kept.js";

export const SETTING = "OWNER_SOFTWARE";
/** Whether a piece may be opened to staff at all. Off for the first release (2026-12-29): the owner alone, whatever a manifest says. */
export const SHARING = "OWNER_SOFTWARE_SHARING";
export const isShared = (env) => env?.[SHARING] === "on";
export const isOn = (env) => env?.[SETTING] === "on";
export const NO_TABLES = `${SETTING} is on, but the database has no tables for it, so it stays off. Run supabase/migrations/20261223000002_owner_software.sql, then it comes on by itself within a minute.`;
const AGAIN = 60_000;
let server = null;   // the copies of files and the count of calls one server holds for itself; never anything anybody entered
const known = new Map();   // for each database this server has asked: whether the tables are there, and when it asked

/** Asked once and for all when they are there, and once a minute while they aren't. A database that doesn't answer is no "no": the next call says so itself. */
async function there({ env, db, ready, now, tell, seen }) {
  const at = String(env.SUPABASE_URL ?? ""), had = seen.get(at);
  if (had?.yes || (had && now() - had.at < AGAIN)) return had.yes;
  let yes; try { yes = await ready(db); } catch { return true; }
  seen.set(at, { yes, at: now() });
  if (!yes && !had) tell(NO_TABLES);
  return yes;
}
export async function softwareState({ env, db, ready = tablesThere }) { return !isOn(env) || !db ? "off" : (await ready(db)) ? "on" : "no tables"; }
export async function liveBuilt({ env, db, make = databaseBuilt, ready = tablesThere, now = Date.now, tell = console.error, seen = known }) {
  if (!isOn(env) || !db || !(await there({ env, db, ready, now, tell, seen }))) return null;
  return { store: make(db, { sharing: isShared(env) }), ...(server ??= { cache: keptBy(), limiter: new SlidingWindow(RATE) }) };
}
