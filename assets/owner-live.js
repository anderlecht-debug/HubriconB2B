// "Connect your business" in the browser (lib/owner_live_page.js draws it, lib/owner_live.js answers): QuickBooks, a
// storage folder and a database, in Settings and on the first day, opened, turned on and turned off. A secret goes from
// its box to the request and nowhere else: it is not kept in this page, and it is typed again if it didn't open. Between
// looking in a database and saying which tables to read, the page holds only what the server sealed, which it can't open.
import { booksPanel, databasePanel, livePanel, splitLine } from "/lib/owner_live_page.js";

const day = (iso) => {
  const at = new Date(iso), today = new Date(), time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return at.toDateString() === today.toDateString() ? `today at ${time}` : `${at.toLocaleDateString("en-US", { month: "short", day: "numeric" })} at ${time}`;
};

/**
 * What Intuit sent the owner back with, taken off the address the moment the page opens: a code is never left where it
 * can be copied, kept in the history or sent on. It is used once the owner is signed in, or not at all.
 */
function cameBack() {
  const q = new URLSearchParams(location.search);
  if (!q.get("state") || !(q.get("code") || q.get("error"))) return null;
  history.replaceState(null, "", location.pathname + location.hash);
  return { state: q.get("state"), ...(q.get("error") ? { error: "no" } : { code: q.get("code"), realmId: q.get("realmId") }) };
}
const INTUIT = "https://appcenter.intuit.com/";

/** The three rows: where each stands, how it is drawn, and the kind of connection it lists. */
const WAYS = {
  books: { kind: "quickbooks", draw: booksPanel }, live: { kind: "folder", draw: livePanel }, db: { kind: "database", draw: databasePanel },
};
const KEYS = Object.keys(WAYS);

/**
 * api: the app's own. seat() -> true in a setup sitting, where these rows are not the reader's. signedOut(), newView(view): the app's.
 * back(): the app is open: finishes what cameBack() found. toSettings(): shows the owner where it is said.
 * reset(): called whenever anyone signs in or out. This page is not loaded again between two people on one computer, so
 * nothing one of them typed or saw may outlive them, and an answer still on its way to the first is dropped.
 */
export function mountLive({ api, seat, signedOut, newView, toSettings }) {
  let carried = cameBack();
  // drawn: the row last drawn in. said, wrong: what the last press did, kept through a redraw. typed: never a secret.
  // found: what a look in a database found, with its ticket
  const way = () => ({ open: false, typed: {}, wrong: null, found: null, said: "", drawn: null });
  const fresh = () => ({ list: null, books: false, others: false, armed: null, books_: way(), live_: way(), db_: way() });
  let s = fresh();
  const box = (k) => document.querySelector(`[data-${k}-row]`), at = (k) => s[`${k}_`];
  const typing = (k) => Boolean(box(k)?.querySelector("form"));
  function say(k, t) { at(k).said = t; const out = document.querySelector(`[data-${k}-said]`); if (out) out.textContent = t; }
  const take = (live) => { s.list = live.list; s.books = Boolean(live.quickbooks); s.others = Boolean(live.others); };
  /** Is this way offered here? One that is on is always shown, so it can be turned off. */
  const shows = (k) => (k === "books" ? s.books : s.others) || s.list.some((c) => c.kind === WAYS[k].kind);
  function draw(k) {
    const el = box(k), w = at(k);
    // the owner is on another screen: what happened is drawn fresh when they come back
    w.drawn = el;
    if (!el || !s.list) return;
    el.hidden = !shows(k);
    const more = document.querySelector("[data-ways-others]");
    if (more) { more.hidden = !["live", "db"].some(shows); if (s.list.some((c) => c.kind !== "quickbooks")) more.open = true; }
    if (el.hidden) return el.replaceChildren();
    s.armed = null;   // the button is drawn unpressed, so it is
    el.innerHTML = WAYS[k].draw(s.list, { ...w, day, main: el.hasAttribute("data-main") });
    if (w.said) say(k, w.said);
  }
  /** All three, but never over what is being typed in one of them. */
  const drawAll = () => { for (const k of KEYS) if (!(at(k).drawn === box(k) && typing(k))) draw(k); };
  /** One request, or null when the person who made it has signed out since. */
  async function ask(...a) {
    const mine = s, r = await api(...a).catch(() => ({ status: 0, data: {} }));
    if (mine !== s) return null;
    if (r.status === 401) { signedOut(); return null; }
    return r;
  }
  async function load() {
    if (!box("live") || seat()) return;
    // the page was drawn again under a half-typed form (a phone turned on its side): the row goes back in as it was
    for (const k of KEYS) { const { drawn } = at(k); if (drawn && drawn !== box(k) && drawn.querySelector("form")) box(k).replaceWith(drawn); }
    if (s.list) drawAll();
    const r = await ask("GET", null, "?live=1");
    if (!r) return;
    // switched off, or not answering: the rows stay hidden, as if they were not there
    if (r.status !== 200 || !r.data.live) { s.list = null; for (const el of [...KEYS.map(box), document.querySelector("[data-ways-others]")]) if (el) el.hidden = true; return; }
    // nothing new: a button being pressed is not swapped for its twin, which would lose the press
    const known = KEYS.every((k) => at(k).drawn && at(k).drawn === box(k)) && s.books === Boolean(r.data.live.quickbooks) && s.others === Boolean(r.data.live.others) && JSON.stringify(s.list) === JSON.stringify(r.data.live.list);
    take(r.data.live);
    if (!known) drawAll();
  }
  /** No answer that says what happened: what is on is asked for again, so the screen never guesses. */
  async function unsure(k) {
    Object.assign(at(k), way(), { said: "I couldn't tell whether that went through. This is what is on now." });
    const r = await ask("GET", null, "?live=1");
    if (!r) return;
    if (r.data?.live) take(r.data.live); else at(k).said = "I couldn't tell whether that went through. Open this page again in a minute to see.";
    draw(k);
  }
  /** What a press on a form's button came to: turned on, something to put right, or no telling. */
  function turnedOn(k, r) {
    if (r.status !== 200) return unsure(k);
    Object.assign(at(k), way(), { said: r.data.said });
    take(r.data.live);
    draw(k);
    if (r.data.view) newView(r.data.view);
  }
  const pressed = (form, words) => { const b = form.querySelector("[type=submit]"); b.disabled = true; b.textContent = words; };
  function putRight(k, id, r, secret) {
    at(k).wrong = { field: r.data.field, say: r.data.say };
    at(k).said = "";
    draw(k);
    document.querySelector(`#${id}-${r.data.field ?? secret}`)?.focus();
  }
  async function folderOn(form) {
    const { secret, ...typed } = Object.fromEntries(new FormData(form));
    pressed(form, "Opening the folder"); Object.assign(at("live"), { typed, wrong: null }); say("live", "");
    const r = await ask("POST", { live: { do: "on", folder: { ...typed, secret } } });
    if (!r) return;
    return r.status === 422 ? putRight("live", "lv", r, "secret") : turnedOn("live", r);
  }
  async function look(form) {
    const { password, ...typed } = Object.fromEntries(new FormData(form));
    pressed(form, "Looking"); Object.assign(at("db"), { typed, wrong: null }); say("db", "Opening the database and looking for your tables. This can take a minute.");
    // what day a sale fell on is the business's own: this computer knows its time zone, so nobody is asked
    const r = await ask("POST", { live: { do: "look", database: { ...typed, password, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } } });
    if (!r) return;
    if (r.status === 422) return putRight("db", "db", r, "password");
    if (r.status !== 200) return unsure("db");
    Object.assign(at("db"), { found: r.data, said: "", wrong: null });
    draw("db");
    document.querySelector("[data-db-tables] input")?.focus();
  }
  async function tablesOn(form) {
    const tables = new FormData(form).getAll("table"), button = form.querySelector("[type=submit]"), was = button.textContent;
    pressed(form, "Reading them"); say("db", "");
    const r = await ask("POST", { live: { do: "database", ticket: at("db").found.ticket, tables } });
    if (!r) return;
    if (r.status !== 422) return turnedOn("db", r);
    if (!r.data.again) { button.disabled = false; button.textContent = was; return say("db", r.data.say); }
    // the login is let go of: the boxes come back as they were, but for the password
    Object.assign(at("db"), { found: null, open: true, wrong: null, said: r.data.say });
    draw("db");
    document.querySelector("#db-password")?.focus();
  }
  async function off(button) {
    const id = button.dataset.liveOff, kind = s.list?.find((c) => c.id === id)?.kind, k = KEYS.find((x) => WAYS[x].kind === kind) ?? "live";
    // its key is gone for good, so the button asks once in place, and the second half of a double click is no answer
    if (s.armed?.id !== id) {
      const armed = s.armed = { id, at: Date.now() };
      button.textContent = "Press again to turn it off";
      setTimeout(() => { if (s.armed === armed) s.armed = null; if (button.isConnected && !button.disabled) button.textContent = "Turn it off"; }, 5000);
      return;
    }
    if (Date.now() - s.armed.at < 500) return;
    s.armed = null; button.disabled = true;
    const r = await ask("POST", { live: { do: "off", id } });
    if (!r) return;
    if (!r.data.live) return unsure(k);
    take(r.data.live); at(k).said = r.data.said ?? r.data.say;
    draw(k);
  }
  /** Is that column the invoice's number? Asked beside the connection whose files have it (lib/number_said.js). */
  async function numberIs(button) {
    const id = button.closest("[data-live-id]").dataset.liveId, kind = s.list?.find((c) => c.id === id)?.kind, k = KEYS.find((x) => WAYS[x].kind === kind) ?? "live";
    button.disabled = true;
    const { kind: of, heading, key, numberIs: number, pairIs } = button.dataset;
    const r = await ask("POST", pairIs ? { pair: { kind: of, key, is: pairIs === "yes" } } : { number: { kind: of, heading, is: number === "yes" } });
    if (!r) return;
    if (!r.data.live) { button.disabled = false; return say(k, r.data.say ?? "That didn't go through. Try it again."); }
    take(r.data.live); at(k).said = r.data.said;
    draw(k);
    if (r.data.view) newView(r.data.view);
  }
  /** To Intuit's own page, and only there. */
  async function booksGo(button) {
    button.disabled = true; say("books", "Opening QuickBooks.");
    const r = await ask("POST", { live: { do: "quickbooks" } });
    if (!r) return;
    if (r.status === 200 && String(r.data.go).startsWith(INTUIT)) return location.assign(r.data.go);
    button.disabled = false;
    say("books", r.data.say ?? "QuickBooks didn't open. Try again in a minute.");
  }
  async function back() {
    if (!carried || seat()) return;
    const mine = carried;
    carried = null;
    toSettings();
    await load();
    say("books", mine.error ? "" : "Reading your QuickBooks. This can take a minute.");
    const r = await ask("POST", { live: { do: "quickbooks_back", ...mine } });
    if (!r) return;
    at("books").said = r.data.said ?? r.data.say ?? "I couldn't tell whether that went through. This is what is on now.";
    if (r.data.live) take(r.data.live);
    draw("books");
    if (r.data.view) newView(r.data.view); else if (!r.data.say) await load();
  }
  const opened = (k, open, focus) => { Object.assign(at(k), way(), { open }); draw(k); if (focus) document.querySelector(focus)?.focus(); };
  document.addEventListener("click", (e) => {
    const hit = (sel) => e.target.closest?.(sel), go = hit("[data-books-go]:not([disabled])"), b = hit("[data-live-off]");
    if (go) booksGo(go);
    else if (hit("[data-live-open]")) opened("live", true, "#lv-address");
    else if (hit("[data-live-close]")) opened("live", false, "[data-live-open]");
    else if (hit("[data-db-open]")) opened("db", true, "#db-address");
    else if (hit("[data-db-close]")) opened("db", false, "[data-db-open]");
    else if (b) off(b);
    else if (hit(".lv-one [data-number-is], .lv-one [data-pair-is]")) numberIs(hit(".lv-one [data-number-is], .lv-one [data-pair-is]"));
  });
  // a whole connection line, pasted into the first box, is put where each part of it goes, its password out of sight
  document.addEventListener("input", (e) => {
    const parts = e.target.matches?.("#db-address") && splitLine(e.target.value);
    if (parts) for (const [k, v] of Object.entries(parts)) { const el = document.querySelector(`#db-${k}`); if (el && v) el.value = v; }
  });
  document.addEventListener("submit", (e) => {
    const does = [["[data-live-form]", folderOn], ["[data-db-form]", look], ["[data-db-tables]", tablesOn]].find(([sel]) => e.target.matches(sel))?.[1];
    if (!does) return;
    e.preventDefault();
    does(e.target);
  });
  return { load, back, reset() { s = fresh(); for (const k of KEYS) box(k)?.replaceChildren(); } };
}
