/**
 * Today in the browser (lib/today_screen.js, docs/build/HANDS.md): which folder and row are open, and each press, which the server keeps and answers with Today as it now stands (lib/today_press.js).
 *
 *   mountDesk({ api, view, took, showSignin, reminded })
 *        view()       the view as the app has it; took(next)  the app takes the one an answer brought
 *        reminded()   asks again for what the reminders of software their own Claude wrote hold
 *     -> { state(), ready(phone), drawn() }   the state lib/owner_page.js draws from; ready before a whole drawing, drawn after it
 *
 * No press is ever dropped: made while another is being kept, it waits its turn, and until then its own buttons say they are taken. One
 * whose answer never came back is asked about, so what is said of it is what stands.
 */
import { freshState, settle, todayParts } from "/lib/today_screen.js";
import { todayAct, todayFiles, todayFolders } from "/lib/owner_page.js";
import { closeThing, mountThreePart, onPhone, openThing } from "/assets/three-part.js";

const $ = (s, at = document) => at.querySelector(s);
const FAIL = "That didn't go through, and nothing was changed. Press it again.";
/** With no line to the server nobody can say which it was, and pressing again is safe: the press carries its own id (lib/once.js). */
const UNSURE = "We can't reach Hubricon, so we can't tell yet if that was kept. Press it again when you're back online: it counts once either way.";
const ASK_AFTER = [300, 1500, 4000], wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export function mountDesk({ api, view, took, showSignin, reminded = async () => {} }) {
  const st = freshState();
  // presses on their way, in the order they were made: { key, row, sent }. One made while another is being kept is sent after it
  const going = [], ids = new Map();
  let line = Promise.resolve();
  const frame = () => $('[data-tp="today"]'), say = (t, no = false) => { for (const p of document.querySelectorAll("[data-td-said]")) { p.textContent = t; p.classList.toggle("sr-only", no); } };
  const row = () => todayParts(view(), st, opts()).row, opts = () => ({ ...todayFolders(view()), files: todayFiles(view()), act: todayAct(view()) });

  /** The parts that changed, drawn in place: where they were scrolled and what they were on stays. */
  function paint(parts = ["left", "middle", "right"], said = null) {
    const f = frame();
    if (!f) return;
    const p = todayParts(view(), st, opts()), on = document.activeElement, key = on?.id ? `#${CSS.escape(on.id)}` : on?.getAttribute?.("data-td-folder") != null ? `[data-td-folder="${CSS.escape(on.getAttribute("data-td-folder"))}"]` : null;
    const across = () => f.querySelectorAll("[data-tp-left], [data-tp-left] .tp-f, .td-folds"), wide = [...across()].map((x) => x.scrollLeft);
    for (const k of parts) { const at = $(`[data-tp-${k}]`, f), top = at?.scrollTop ?? 0; if (at) { at.innerHTML = p[k]; at.scrollTop = top; } }
    // on a phone the folders are rows that move sideways: they stay where they were pushed to
    if (parts.includes("left")) [...across()].forEach((x, i) => { x.scrollLeft = wide[i] ?? 0; });
    f.querySelector(".tp").classList.toggle("no-right", !p.right);
    if (key && on !== document.activeElement) { const now = $(key, f); now?.focus({ preventScroll: true }); }
    hold();
    if (said != null) say(said);
  }
  function open(id, from) {
    st.open = id;
    const f = frame();
    paint(["right"]);
    for (const tr of f.querySelectorAll("[data-td-of]")) { if (tr.dataset.tdOf === id) tr.setAttribute("aria-current", "true"); else tr.removeAttribute("aria-current"); }
    say("");
    openThing(f, from);
  }

  /** The buttons of a row whose press is on its way can't be pressed again; every other row's can. */
  function hold() {
    const f = frame(), mine = going.some((g) => g.row === st.open);
    for (const b of f?.querySelectorAll("[data-tp-right] button") ?? []) {
      const on = mine && !b.matches("[data-tp-back]");
      if (on && !b.disabled) { b.disabled = true; b.dataset.held = ""; } else if (!on && b.dataset.held != null) { b.disabled = false; delete b.dataset.held; }
    }
  }
  /** One press, kept in its turn. The row stays open with what was done on it and Undo, and its place in the folders is the new one. */
  function press(body, how = {}) {
    const key = JSON.stringify(body), had = going.find((g) => g.key === key);
    if (had) return had.sent;
    const g = { key, row: st.open, name: row()?.name ?? "", folder: st.folder };
    going.push(g);
    say(going.length > 1 ? "Kept next, after the one before it." : "Keeping it.");
    hold();
    const done = () => { going.splice(going.indexOf(g), 1); hold(); };
    g.sent = line = line.then(() => send(body, key, how, done, g)).catch(() => { done(); failed(g, FAIL); return false; });
    return g.sent;
  }
  /** Said by name at the top of the list, and it stays until it is read or that press goes through (lib/today_screen.js failedList). */
  function failed(g, words) {
    st.failed = [...st.failed.filter((f) => f.key !== g.row + g.name), { key: g.row + g.name, id: g.row, name: g.name, say: words, folder: g.folder }];
    paint(["middle"]);
    say(g.name ? `${g.name}. ${words}` : words, true);
  }
  /** What stands, asked of the server when the answer never came: { status, data } as the press itself would have been answered. */
  async function stands(once, first) {
    say("The answer didn't come back. Checking what was kept.");
    for (const ms of ASK_AFTER) {
      await wait(ms);
      const { status, data } = await api("POST", { stands: once }).catch(() => ({ status: 0, data: {} }));
      if (status === 401) return { status, data };
      if (status === 200) return data.kept ? { status: 200, data: { ...data, said: "The line dropped, but that was kept." } } : { status: 409, data: { say: first?.say ?? FAIL, view: data.view } };
    }
    return { status: 0, data: { say: UNSURE } };
  }
  async function send(body, key, { soft = null } = {}, done, g = {}) {
    const once = ids.get(key) ?? crypto.randomUUID();
    ids.set(key, once);
    let { status, data } = await api("POST", { ...body, once }).catch(() => ({ status: 0, data: {} }));
    // a reminder of software their own Claude wrote is kept beside that software, never in the setup the server asks (lib/once.js): what is
    // drawn after a lost answer is what stands, and pressing it again counts once
    const lost = status === 0 || status >= 500;
    if (lost && body.made) data = { say: data?.say ?? UNSURE };
    else if (lost) ({ status, data } = await stands(once, data));
    // an answer that is one: the same press made again later is a new press. Unanswered, it keeps its id
    if (status && status !== 409) ids.delete(key);
    done();
    if (status === 401) { showSignin(); return false; }
    // the whole of Today, or nothing: a piece of software answers with the view of its own page
    const whole = data?.view?.rooms ? data.view : null;
    if (!soft && whole) took(whole);
    if (status !== 200) { if (body.made) await reminded(); if (whole && soft) took(whole); if (whole || body.made) { settle(view(), st, { phone: onPhone() }); paint(); } failed(g, data?.say ?? FAIL); return false; }
    st.failed = st.failed.filter((f) => f.key !== g.row + g.name);
    soft?.(data.said, data.undo);
    if (body.made) await reminded(); else if (soft || !whole) { const next = whole ?? (await api("GET", null).catch(() => ({}))).data?.view; if (next) took(next); }
    settle(view(), st, { phone: onPhone() });
    paint(undefined, going.length ? "Keeping the next one." : data.said ?? "");
    if (onPhone() && !st.open) closeThing(frame());
    return true;
  }
  /** A step in a piece of software of theirs (lib/software_door.js, or a reminder marked done, lib/built/door.js), or that step taken back. */
  async function step(r, body) {
    const back = Boolean(r.done), ok = await press(body.made ? body : { software: { ...body.software, today: view().calendar } }, { soft: (said, undo) => { if (back) delete st.did[r.id]; else st.did[r.id] = { row: r, said, undo: undo ? (body.made ? { made: undo } : { software: undo }) : null }; } });
    return ok;
  }
  document.addEventListener("click", async (e) => {
    const t = e.target, f = t.closest?.('[data-tp="today"]');
    if (!f) return;
    const folder = t.closest("[data-td-folder]");
    if (folder) {
      Object.assign(st, { folder: folder.dataset.tdFolder, open: null });
      settle(view(), st, { phone: onPhone() });
      paint(undefined, "");
      $("[data-tp-middle]", f).scrollTop = 0;
      return;
    }
    const see = t.closest("[data-td-see]"), read = t.closest("[data-td-read]");
    if (see) { const f1 = st.failed[Number(see.dataset.tdSee)]; Object.assign(st, { folder: f1.folder, open: f1.id }); settle(view(), st, { phone: onPhone() }); paint(undefined, ""); return void openThing(f, see); }
    if (read) { st.failed = st.failed.filter((_, i) => i !== Number(read.dataset.tdRead)); return paint(["middle"], ""); }
    const act = t.closest("[data-td-act]");
    if (act) { const r = row(); return void step(r, r.acts[Number(act.dataset.tdAct)].body); }
    if (t.closest("[data-td-undo]")) { const r = row(); return void step(r, r.done.undo); }
    // Cancel beside a row's boxes puts them back as they were
    if (t.closest("[data-bs-shut]")) return void t.closest("form").reset();
    const tr = t.closest("[data-td-of]");
    if (tr && !t.closest("a, input, label")) open(tr.dataset.tdOf, $("[data-td-row]", tr));
  });

  document.addEventListener("submit", async (e) => {
    const f = e.target;
    if (!f.closest?.('[data-tp="today"]')) return;
    // the work Build does on a row of a kept list (lib/row_work.js), kept the same way
    if (f.matches("[data-bs-row]")) { e.preventDefault(); e.stopImmediatePropagation(); const r = row(); return void press({ build: { do: "row", list: r.list, kind: r.thing.kind, key: r.thing.key, args: Object.fromEntries(new FormData(f)) } }); }
  }, true);
  mountThreePart((f) => { if (f?.dataset.tp === "today") { st.open = null; paint(["middle"]); } });

  return {
    state: () => st,
    /** Before the whole page is drawn again: the folder and the row that are left standing. */
    ready() { const v = view(); if (v && v.state !== "setup") settle(v, st, { phone: onPhone() }); return st; },
    drawn() { if (onPhone() && st.open && frame()) openThing(frame()); },
    /** Something it shows changed under it: drawn in place. */
    again() { if (!frame()) return; settle(view(), st, { phone: onPhone() }); paint(); },
    /** A folder opened from elsewhere: a list just turned on. */
    go(folder) { Object.assign(st, { folder, open: null }); },
  };
}
