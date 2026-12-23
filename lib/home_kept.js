/**
 * Home as it was last worked out for one person, kept so that opening it reads one saved screen and not every invoice line
 * the business has (120,000 lines took 5 to 8 seconds, scripts/trial/big_bench.mjs). It is only ever a copy: it is
 * shown when everything Home is made from is the same as when it was made, and otherwise Home is worked out again.
 *
 * What Home is made from, all of it in the key (homeKey): which save of every file this is, the day where the business is
 * and the day the server counts files from, who is looking and what they may see, this release, what the log says of the
 * files, and the few small things read beside the files. The greeting goes by the hour, so it and the last file's
 * passage are said afresh.
 *
 *   homeFor({ store, clientId, who, owner, now, small, make, opened })   -> the view: the kept one, or make(small)'s
 *     small(basis) -> what is read beside the files, before either; make(read) -> { view, inputs, setup, zone } (zone: the one its greeting goes by)
 *   readyHomes({ store, now, open, minutes })   -> { ready, failed }: the hourly pass, so the first look of a day is ready too
 *
 * A small business is worked out faster than a copy is saved, so nothing is kept under WORTH lines. A copy that can't be
 * read or saved never stops the screen. The store keeps it (lib/agent_store.js: homes, keepHome, homeOpened; homesFrom, a smaller WORTH for a test).
 */
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { lastPassed, PASSED } from "./passage.js";
import { localNow } from "./local_time.js";
import { fileHealth, greeting, readingNow } from "./owner.js";

/** Lines of invoices and bills from which a copy is kept. */
export const WORTH = 3000;
const DAY = 86400000, LATELY = 14 * DAY;
/** This release's own code as one word, where nothing says which commit it is: a screen an older release drew is never this one's. */
let code = null;
const codeHere = () => code ??= (() => {
  try {
    const here = new URL("./", import.meta.url), h = createHash("sha256");
    for (const f of readdirSync(here).filter((x) => /\.js$/.test(x)).sort()) h.update(f).update(readFileSync(new URL(f, here)));
    return h.digest("hex");
  } catch { return randomUUID(); }   // a server that can't say keeps to its own copies
})();
export const release = (env = process.env) => String(env.VERCEL_GIT_COMMIT_SHA || env.GITHUB_SHA || codeHere()).slice(0, 12);
/** The same thing said the same way whatever order its parts come in: the database hands a kept basis back in an order of its own. */
export const steady = (x) => JSON.stringify(x, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v));
/** What the hourly pass writes whether or not anything changed: read here only for what Home says of it. */
const PASS = new Set(["read", "found", "done", "argo", "broken", "stopped", PASSED]);

/** What must be known of the files before they are read, to tell whether a copy still holds. */
const basisOf = ({ inputs, setup, zone }, view, owner) => ({ zone: setup?.time_zone ?? setup?.timezone ?? "America/Chicago", greets: { name: view.person ?? null, zone: zone ?? null }, received: inputs.received ?? {}, told: Boolean(setup?.discovery), owner, seat: owner.seat ?? null });
const hello = (basis, now) => greeting({ name: basis.greets.name, now, timeZone: basis.greets.zone ?? undefined });

/** What a kept screen says of the moment: the greeting, and the newest file followed on its way, which is written down just after the screen that file makes (lib/owner_route.js viewMade). */
function afresh(view, basis, now, read) {
  const moved = lastPassed(read.log), { moved: _, ...rest } = view, out = { ...rest, greeting: hello(basis, now), ...(moved ? { moved } : {}) };
  if (out.since) { const { moved: __, ...since } = out.since; out.since = { ...since, ...(moved ? { moved: moved.at } : {}) }; }
  return out;
}

/** Everything the screen rests on, as one short word. */
export function homeKey({ stamp, basis, owner, now, read, env = process.env }) {
  // in one order, so of two files that came the same second the newest is the same one each time
  const received = JSON.parse(steady(basis.received ?? {})), { log = [], ...rest } = read ?? {}, health = fileHealth({ received, log, now });
  const files = Object.entries(health).map(([k, h]) => [k, h.health, h.health === "stale" ? h.age : null, h.brokenAt ?? null]).sort(([a], [b]) => (a < b ? -1 : 1));
  const on = [release(env), stamp, localNow(now, basis.zone).date, now.toISOString().slice(0, 10), owner, files,
    readingNow({ received, log }), log.filter((l) => !PASS.has(l.what)), rest];
  return createHash("sha256").update(steady(on)).digest("hex");
}

/** opened: when the person last looked, where it is the hourly pass that asks and not them. */
export async function homeFor({ store, clientId, who, owner, now, small, make, opened = null }) {
  if (!store.homes || !store.stampRead) return (await make(await small(null))).view;
  const quietly = async (what, f) => { try { return await f(); } catch (err) { console.error(`home: ${what}: ${err?.message ?? err}`); return null; } };
  // files this request has read already were read to change them, so there is no kept screen to look for
  if (store.stampRead(clientId) == null) {
    const found = await quietly("the kept one not read", async () => {
      const [stamp, copies] = await Promise.all([store.stamp(clientId), store.homes(clientId, who)]);
      let read = null;
      for (const c of stamp == null ? [] : copies) {
        read ??= await small(c.basis);
        if (homeKey({ stamp, basis: c.basis, owner, now, read }) !== c.key) continue;
        const text = await c.view();
        if (text == null) continue;
        const kept = JSON.parse(text);
        // half a screen is no screen: every one kept says what state it is in
        if (typeof kept?.state !== "string") continue;
        if (!opened && !(now.getTime() - Date.parse(c.opened) < DAY)) await quietly("not marked as opened", () => store.homeOpened(clientId, who, now.toISOString()));
        return afresh(kept, c.basis, now, read);
      }
      return null;
    });
    if (found) return found;
  }
  const read = await small(null), made = await make(read), { view, inputs, setup } = made, stamp = store.stampRead(clientId);
  if (stamp != null && inputs && (inputs.rows?.length ?? 0) + (inputs.bills?.length ?? 0) >= (store.homesFrom ?? WORTH) && typeof view.state === "string" && !["setup", "empty", "loading"].includes(view.state)) {
    const basis = basisOf(made, view, owner);
    // files read on one side of midnight and a clock read on the other make a screen of neither day
    if (inputs.today === localNow(now, basis.zone).date && hello(basis, now) === view.greeting) {
      await quietly("not kept", () => store.keepHome(clientId, who, { key: homeKey({ stamp, basis, owner, now, read }), basis, view: JSON.stringify(view), at: now.toISOString(), opened: opened ?? now.toISOString() }));
    }
  }
  return view;
}

/**
 * The Homes opened in the last two weeks, each opened again as that person would, so one the night or a new file left out of
 * date is made before they look. open(clientId, who, basis): lib/owner_route.js homeReady.
 */
export async function readyHomes({ store, open, now = () => new Date(), minutes = 8 }) {
  const out = { ready: 0, failed: [] }, until = now().getTime() + minutes * 60000;
  for (const h of (await store.homesOpened?.(new Date(now().getTime() - LATELY).toISOString())) ?? []) {
    if (now().getTime() > until) { out.failed.push({ clientId: h.client_id, error: "no time left in this pass" }); continue; }
    try { if (await open(h.client_id, h.who, h.basis, h.opened)) out.ready += 1; } catch (err) { out.failed.push({ clientId: h.client_id, error: String(err?.message ?? err) }); }
  }
  return out;
}
