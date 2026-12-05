/**
 * The export a distributor read on /start, carried into setup (the demo walkthrough's third fix, 2026-12-04), so they
 * drop it once. /start reads the invoice export in the browser and keeps that reading there while the owner is on
 * Stripe's card page. Back on "Card saved", the reading is written out again as CSV (lib/importer.js invoicesCsv: every
 * row on the line it had in the owner's own file) and kept as one record beside it. The owner app, opened from that
 * page's button, sends the record to /api/owner the way it sends a dropped file, and setup's 01 Your sales is read.
 *
 *   carryOf({ name, text, lines, sitting, session, now })   -> the record /start keeps, or null when there is nothing
 *                                                              it could carry (no sitting, no rows, too large).
 *                                                              `now` is when the reading it comes from was kept:
 *                                                              the record keeps that clock, so the rows are held
 *                                                              one day in all, as the page says
 *   carryAgain(rec, { sitting, session, now })              -> the same record for the same card page's newer sitting
 *                                                              (the page was opened again), or null: another card
 *                                                              page's, or older than a day
 *   carryWhen(rec, { sitting, setup, now })                 -> what the owner app does with a record it finds:
 *                                                              "send" it, "keep" it where it is, or "drop" it
 *   carrySaid(rec)                                          -> the line under the button, before it is pressed
 *   keptDo(mode, act)                                       -> the browser's own store, opened the one way both pages
 *                                                              open it
 *
 * What holds it to one business: a record names the first characters of the sitting it was made for (lib/sitting.js: the
 * token the card-saved page was given for the business that card page made). The app sends it only while it holds that
 * same sitting, and only as that sitting, never as whoever else is signed in on the device. A day after the reading
 * was kept it is deleted the next time /start opens, as the reading would have been; the app deletes it sooner, once the server
 * has answered it, or when the sitting it was made for ends there (the two hours, or the owner's own sign-in).
 *
 * Nothing here is sent anywhere by this file: pressing "Set up my tree" is the owner sending it, and the line beside
 * the button says so before they press.
 */

export const KEPT = { name: "hubricon-start", version: 1, store: "reading", reading: "current", carry: "carry" };
/** What /api/owner takes as one file (lib/owner_route.js MAX_FILE_CHARS). */
export const CARRY_MAX_CHARS = 4_000_000;
export const CARRY_MS = 24 * 60 * 60 * 1000;

const SITTING = /^[A-Za-z0-9_-]{60,600}$/;
const MARK = 24;   // the token's random start: enough to tell one sitting from another, and not the token
export const markOf = (sitting) => (typeof sitting === "string" && SITTING.test(sitting) ? sitting.slice(0, MARK) : null);

const whole = (rec) => Boolean(rec && typeof rec === "object"
  && typeof rec.name === "string" && rec.name
  && typeof rec.text === "string" && rec.text && rec.text.length <= CARRY_MAX_CHARS
  && Number.isInteger(rec.lines) && rec.lines > 0
  && typeof rec.for === "string" && rec.for.length === MARK
  && typeof rec.session === "string" && rec.session
  && Number.isFinite(rec.saved_at));
const fresh = (rec, now) => now - rec.saved_at < CARRY_MS && now >= rec.saved_at - 60_000;

export function carryOf({ name, text, lines, sitting, session, now = Date.now() }) {
  const rec = { name: String(name || "invoices.csv").slice(0, 200), text, lines, for: markOf(sitting), session: session ? String(session) : null, saved_at: now };
  return whole(rec) ? rec : null;
}

export function carryAgain(rec, { sitting, session, now = Date.now() }) {
  const mark = markOf(sitting);
  if (!whole(rec) || !mark || !session || rec.session !== String(session) || !fresh(rec, now)) return null;
  return { ...rec, for: mark };
}

/**
 * `setup` is the view the app was just given: { open: is the setup screen showing, sales: is 01 Your sales done }.
 * Sent only into a setup that still waits for its sales file, under the sitting it was made for. Kept when this
 * browser holds some other sitting or none (the button may not have been pressed yet). Dropped once it is a day old,
 * is not a record, or the business it was made for has its sales file.
 */
export function carryWhen(rec, { sitting = null, setup = null, now = Date.now() } = {}) {
  if (rec == null) return "keep";
  if (!whole(rec) || !fresh(rec, now)) return "drop";
  if (markOf(sitting) !== rec.for) return "keep";
  if (!setup) return "keep";
  return setup.open && !setup.sales ? "send" : "drop";
}

export function carrySaid(rec) {
  if (!whole(rec)) return "";
  const n = rec.lines.toLocaleString("en-US");
  return `${rec.name} goes with you. Pressing the button sends the ${n} ${rec.lines === 1 ? "line" : "lines"} you read here to your Hubricon account, as 01 Your sales.`;
}

function keptStore(idb) {
  return new Promise((resolve, reject) => {
    const open = idb.open(KEPT.name, KEPT.version);
    open.onupgradeneeded = () => open.result.createObjectStore(KEPT.store);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
    setTimeout(() => reject(new Error("storage timed out")), 2000);
  });
}

/** One transaction on the kept store: `act` is given the store and returns the request whose result is wanted. */
export async function keptDo(mode, act, idb = globalThis.indexedDB) {
  const db = await keptStore(idb);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KEPT.store, mode);
    const req = act(tx.objectStore(KEPT.store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("storage refused it"));
  });
}
