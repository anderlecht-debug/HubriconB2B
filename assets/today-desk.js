/**
 * Today in the browser (lib/today_screen.js, docs/build/HANDS.md): which folder and row are open, what is ticked, moved and typed and not
 * kept yet, and each press, which the server keeps and answers with Today as it now stands (lib/today_press.js).
 *
 *   mountDesk({ api, view, took, showSignin, reminded })
 *        view()       the view as the app has it; took(next)  the app takes the one an answer brought
 *        reminded()   asks again for what the reminders of software their own Claude wrote hold
 *     -> { state(), ready(phone), drawn() }   the state lib/owner_page.js draws from; ready before a whole drawing, drawn after it
 *
 * What is typed or moved is this page's until it is kept, so a press that didn't go through loses none of it. No press is
 * ever dropped: made while another is being kept, it waits its turn, and until then its own buttons say they are taken. One
 * whose answer never came back is asked about, so what is said of it is what stands.
 */
import { mailOf, priceIn, priceNow, priceSaid, startOf } from "/lib/today_panes.js";
import { freshState, rowsOf, settle, todayParts } from "/lib/today_screen.js";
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
    const p = todayParts(view(), st, opts()), on = document.activeElement, key = on?.id ? `#${CSS.escape(on.id)}` : ["data-td-folder", "data-td-kind", "data-td-tick", "data-td-inv", "data-td-note"].map((a) => on?.getAttribute?.(a) != null && `[${a}="${CSS.escape(on.getAttribute(a))}"]`).find(Boolean);
    const caret = on?.matches?.("[data-td-note]") ? [on.selectionStart, on.selectionEnd] : null;
    const across = () => f.querySelectorAll("[data-tp-left], [data-tp-left] .tp-f, .td-folds"), wide = [...across()].map((x) => x.scrollLeft);
    for (const k of parts) { const at = $(`[data-tp-${k}]`, f), top = at?.scrollTop ?? 0; if (at) { at.innerHTML = p[k]; at.scrollTop = top; } }
    // on a phone the folders are rows that move sideways: they stay where they were pushed to
    if (parts.includes("left")) [...across()].forEach((x, i) => { x.scrollLeft = wide[i] ?? 0; });
    f.querySelector(".tp").classList.toggle("no-right", !p.right);
    if (key && on !== document.activeElement) { const now = $(key, f); now?.focus({ preventScroll: true }); if (caret) now?.setSelectionRange?.(...caret); }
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
    const f = frame(), mine = going.some((g) => g.row === st.open), many = going.some((g) => g.many);
    for (const b of f?.querySelectorAll("[data-tp-right] :is(button, summary, input[type=date]), [data-td-done]") ?? []) {
      const on = b.matches("[data-td-done]") ? many : mine && !b.matches("[data-tp-back]");
      if (on && !b.disabled) { b.disabled = true; b.dataset.held = ""; } else if (!on && b.dataset.held != null) { b.disabled = false; delete b.dataset.held; }
    }
  }
  /** One press, kept in its turn. The row stays open with what was done on it and Undo, and its place in the folders is the new one. */
  function press(body, how = {}) {
    const key = JSON.stringify(body), had = going.find((g) => g.key === key);
    if (had) return had.sent;
    const many = Array.isArray(body.press?.gap), g = { key, row: st.open, many, name: many ? namesOf(body.press.gap) : row()?.name ?? "", folder: st.folder };
    going.push(g);
    say(going.length > 1 ? "Kept next, after the one before it." : "Keeping it.");
    hold();
    const done = () => { going.splice(going.indexOf(g), 1); hold(); };
    g.sent = line = line.then(() => send(body, key, how, done, g)).catch(() => { done(); failed(g, FAIL); return false; });
    return g.sent;
  }
  const namesOf = (ids) => { const all = [...(view().gaps ?? []), ...(view().restGaps ?? [])].filter((x) => ids.includes(x.id)).map((x) => x.on.title); return `${all.slice(0, 2).join(" and ")}${all.length > 2 ? ` and ${all.length - 2} more` : ""}`; };
  /** Said by name at the top of the list, and it stays until it is read or that press goes through (lib/today_screen.js failedList). */
  function failed(g, words) {
    st.failed = [...st.failed.filter((f) => f.key !== g.row + g.name), { key: g.row + g.name, id: g.many ? null : g.row, name: g.name, say: words, folder: g.folder }];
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
  const at = (r, more) => ({ press: { ...r.press, ...more } });

  // what they can do by hand stays open where they opened it, however often the panel is drawn again
  document.addEventListener("toggle", (e) => { if (e.target.matches?.("[data-td-hand]") && st.open) (st.hand ??= {})[st.open] = e.target.open; }, true);
  document.addEventListener("click", async (e) => {
    const t = e.target, f = t.closest?.('[data-tp="today"]');
    if (!f) return;
    const folder = t.closest("[data-td-folder]");
    if (folder) {
      Object.assign(st, { folder: folder.dataset.tdFolder, open: null, ticked: [], kinds: [] });
      settle(view(), st, { phone: onPhone() });
      paint(undefined, "");
      $("[data-tp-middle]", f).scrollTop = 0;
      return;
    }
    if (t.closest("[data-td-tick]")) return;
    const see = t.closest("[data-td-see]"), read = t.closest("[data-td-read]");
    if (see) { const f1 = st.failed[Number(see.dataset.tdSee)]; Object.assign(st, { folder: f1.folder, open: f1.id, kinds: [] }); settle(view(), st, { phone: onPhone() }); paint(undefined, ""); return void openThing(f, see); }
    if (read) { st.failed = st.failed.filter((_, i) => i !== Number(read.dataset.tdRead)); return paint(["middle"], ""); }
    const press1 = t.closest("[data-td-press]");
    if (press1) return void press(at(row(), JSON.parse(press1.dataset.tdPress)));
    const act = t.closest("[data-td-act]");
    if (act) { const r = row(); return void step(r, r.acts[Number(act.dataset.tdAct)].body); }
    if (t.closest("[data-td-undo]")) { const r = row(); if (r.pane === "app") return void step(r, r.done.undo); return void press(r.done.undo ?? at(r, { do: "undo" })); }
    if (t.closest("[data-td-use]")) {
      const r = row(), read = r.work.items.map((p) => ({ key: p.key, ...priceIn(r, st, p), sure: Boolean(st.sure?.[r.id]?.includes(p.key)) }));
      // nothing is kept while one of the boxes holds no price: it says which, and what to type
      if (read.some((p) => p.say)) return void $("[data-td-typed][aria-invalid]", f)?.focus();
      if (await press(at(r, { do: "price", prices: read.map(({ key, price, sure }) => ({ key, price, ...(sure ? { sure } : {}) })) }))) { delete st.prices[r.id]; delete st.typed[r.id]; delete st.sure?.[r.id]; }
      return;
    }
    if (t.closest("[data-td-done]")) { const ids = st.ticked.length ? st.ticked : st.open ? [st.open] : []; if (ids.length) { const ok = await press({ press: { gap: ids, do: "done" } }); if (ok) { st.ticked = []; paint(["left", "middle"]); } } return; }
    if (t.closest("[data-td-sure]")) { const box = t.closest("[data-td-price]"), r = row(), p = itemOf(box), x = priceIn(r, st, p).price; st.sure = { ...st.sure, [r.id]: [...(st.sure?.[r.id] ?? []), p.key] }; return move(box, x); }
    if (t.closest("[data-td-all]")) { st.all = true; return paint(["left", "middle"]); }
    if (t.closest("[data-td-anyway]")) { st.anyway[row().id] = true; return paint(["right"]); }
    const nudge = t.closest("[data-td-step]");
    if (nudge) { const box = nudge.closest("[data-td-price]"), now = priceAt(box); return move(box, Math.round((now + Number(nudge.dataset.tdStep)) * 100) / 100); }
    if (t.closest("[data-td-copy]")) return void copy($("[data-td-note]", f).value);
    const mail = t.closest("[data-td-mail]");
    if (mail && !mailNow().whole) return void copy($("[data-td-note]", f).value);
    const tr = t.closest("[data-td-of]");
    if (tr && !t.closest("a, input, label")) open(tr.dataset.tdOf, $("[data-td-row]", tr));
  });

  // ── the note ──
  const mailNow = () => { const r = row(); return mailOf(r.work.to, { subject: r.work.note.subject, body: $("[data-td-note]").value }); };
  const noteSaid = (t) => { const p = $("[data-td-note-said]"); if (p) p.textContent = t; };
  async function copy(words) {
    try { await navigator.clipboard.writeText(words); noteSaid("Copied."); } catch { $("[data-td-note]").select(); noteSaid("Press Copy on your keyboard: the words are picked."); }
  }

  // ── a price, moved ──
  const itemOf = (box) => row().work.items.find((p) => p.key === box.dataset.tdPrice), priceAt = (box) => { const r = row(), p = itemOf(box); return st.prices[r.id]?.[p.key] ?? startOf(p); };
  /** Is every price on this row one that can be kept? The button says so, and each box says what is wrong with its own. */
  function check(box) {
    const r = row(), p = itemOf(box), got = priceIn(r, st, p), typed = $("[data-td-typed]", box);
    $("[data-td-bad]", box).innerHTML = priceSaid(got);
    $("[data-td-pic]", box).hidden = Boolean(got.say);
    if (got.say) typed.setAttribute("aria-invalid", "true"); else typed.removeAttribute("aria-invalid");
    const use = $("[data-td-use]");
    if (use && use.dataset.held == null) use.disabled = r.work.items.some((x) => priceIn(r, st, x).say);
    return got;
  }
  function move(box, x, from = null) {
    const r = row(), p = itemOf(box), slide = $("[data-td-slide]", box), typed = $("[data-td-typed]", box);
    // under a cent is no price: the buttons stop there
    x = Math.max(0.01, x);
    if (st.typed[r.id]) delete st.typed[r.id][p.key];
    st.prices[r.id] = { ...st.prices[r.id], [p.key]: x };
    if (from !== slide) slide.value = x;
    if (from !== typed) typed.value = x.toFixed(2);
    $("[data-td-pic]", box).innerHTML = priceNow(p, x);
    check(box);
  }
  /** What is typed stays as it was typed, and is a price only once it reads as one. */
  function type(box, t) {
    const r = row(), p = itemOf(box);
    st.typed[r.id] = { ...st.typed[r.id], [p.key]: t.value };
    if (st.sure?.[r.id]) st.sure[r.id] = st.sure[r.id].filter((k) => k !== p.key);
    const got = check(box);
    if (!got.say) move(box, got.price, t);
  }
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!t.closest?.('[data-tp="today"]')) return;
    if (t.matches("[data-td-slide]")) return move(t.closest("[data-td-price]"), Number(t.value), t);
    if (t.matches("[data-td-typed]")) return type(t.closest("[data-td-price]"), t);
    if (t.matches("[data-td-note]")) { st.notes[row().id] = t.value; const m = mailNow(); $("[data-td-mail]").href = m.href; noteSaid(m.whole ? "" : "This note is too long to open in an email. Copy it, then paste it in."); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (!t.closest?.('[data-tp="today"]')) return;
    if (t.matches("[data-td-tick]")) { st.ticked = t.checked ? [...st.ticked, t.dataset.tdTick] : st.ticked.filter((x) => x !== t.dataset.tdTick); return paint(["middle"]); }
    if (t.matches("[data-td-kind]")) { st.kinds = t.checked ? [...st.kinds, t.dataset.tdKind] : st.kinds.filter((x) => x !== t.dataset.tdKind); if (!rowsOf(view(), st).some((r) => r.id === st.open)) st.open = onPhone() ? null : rowsOf(view(), st)[0]?.id ?? null; return paint(); }
    if (t.matches("[data-td-inv]")) { const id = row().id, off = st.off[id] ?? []; st.off[id] = t.checked ? off.filter((x) => x !== t.dataset.tdInv) : [...off, t.dataset.tdInv]; paint(["right"]); if (st.notes[id] != null) noteSaid("You changed this note by hand, so it stays as you left it."); return; }
    if (t.matches("[data-td-until]") && t.value) return void press(at(row(), { do: "until", day: t.value }));
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target;
    if (!f.closest?.('[data-tp="today"]')) return;
    if (f.matches("[data-td-day]")) { e.preventDefault(); return void press(at(row(), { do: "coming", day: f.elements.day.value })); }
    if (f.matches("[data-td-later]")) { e.preventDefault(); return void press(at(row(), { do: "until", day: f.elements.day.value })); }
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
