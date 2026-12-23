/**
 * Whether the software an owner's Claude writes (docs/build/BUILDER.md) is on for the live site, and where it is kept. One setting decides, and
 * anything but "on" is off: then the connector offers no tool for it, the owner app's door and screen for it aren't there, and the frame's address
 * answers 404 (middleware.js).
 *
 *   liveBuilt({ env, db })     { store, cache, limiter } for lib/owner_route.js and lib/mcp/routes.js, or null: off
 *
 * On needs a store over the database as well, which is written with its migration (docs/build/BUILDER.md, section 7). Until that is here, on is off
 * too: nothing an owner enters is ever left in one server's memory.
 */
import { SlidingWindow } from "../ratelimit.js";
import { RATE } from "./door.js";
import { keptBy } from "./kept.js";

export const SETTING = "OWNER_SOFTWARE";
export const isOn = (env) => env?.[SETTING] === "on";
/** (db) => the store over the database. null: not written yet. */
const overDatabase = null;
let server = null;   // the copies of files and the count of calls one server holds for itself; never anything anybody entered

export function liveBuilt({ env, db, make = overDatabase }) {
  if (!isOn(env) || !db || !make) return null;
  return { store: make(db), ...(server ??= { cache: keptBy(), limiter: new SlidingWindow(RATE) }) };
}
