/**
 * Today in the browser (lib/today_screen.js, docs/build/HANDS.md): which folder and row are open, what is ticked, moved and typed and not
 * kept yet, and each press, which the server keeps and answers with Today as it now stands (lib/today_press.js).
 *
 *   mountDesk({ api, view, took, showSignin, reminded })
 *        view()       the view as the app has it; took(next)  the app takes the one an answer brought
 *        reminded()   asks again for what the reminders of software their own Claude wrote hold
 *     -> { state(), ready(phone), drawn() }   the state lib/owner_page.js draws from; ready before a whole drawing, drawn after it
 *
 * What is typed or moved is this page's until it is kept, so a press that didn't go through loses none of it.
 */
import { mailOf, priceNow, startOf } from "/lib/today_panes.js";
import { freshState, rowsOf, settle, todayParts } from "/lib/today_screen.js";
import { todayAct, todayFiles, todayFolders } from "/lib/owner_page.js";
import { closeThing, mountThreePart, onPhone, openThing } from "/assets/three-part.js";

const $ = (s, at = document) => at.querySelector(s);
const FAIL = "That didn't go through. Nothing was changed. Try it again.";

export function mountDesk({ api, view, took, showSignin, reminded = async () => {} }) {
  const st = freshState();
  let busy = false;
  const frame = () => $('[data-tp="today"]'), say = (t) => { for (const p of document.querySelectorAll("[data-td-said]")) p.textContent = t; };
  const row = () => todayParts(view(), st, opts()).row, opts = () => ({ ...todayFolders(view()), files: todayFiles(view()), act: todayAct(view()) });

  /** The parts that changed, drawn in place: where they were scrolled and what they were on stays. */
  function paint(parts = ["left", "middle", "right"], said = null) {
    const f = frame();
    if (!f) return;
    const p = todayParts(view(), st, opts()), on = document.activeElement, key = on?.id ? `#${CSS.escape(on.id)}` : ["data-td-folder", "data-td-kind", "data-td-tick", "data-td-inv"].map((a) => on?.getAttribute?.(a) != null && `[${a}="${CSS.escape(on.getAttribute(a))}"]`).find(Boolean);
    const across = () => f.querySelectorAll("[data-tp-left], [data-tp-left] .tp-f, .td-folds"), wide = [...across()].map((x) => x.scrollLeft);
    for (const k of parts) { const at = $(`[data-tp-${k}]`, f), top = at?.scrollTop ?? 0; if (at) { at.innerHTML = p[k]; at.scrollTop = top; } }
    // on a phone the folders are rows that move sideways: they stay where they were pushed to
    if (parts.includes("left")) [...across()].forEach((x, i) => { x.scrollLeft = wide[i] ?? 0; });
    f.querySelector(".tp").classList.toggle("no-right", !p.right);
    if (key && on !== document.activeElement) $(key, f)?.focus({ preventScroll: true });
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

  /** One press, kept. The row stays open with what was done on it and Undo, and its place in the folders is the new one. */
  async function press(body, { keep = true, soft = null } = {}) {
    if (busy) return;
    busy = true;
    const f = frame(), all = [...f.querySelectorAll("[data-tp-right] button, [data-td-done]")].filter((b) => !b.disabled && !b.matches("[data-tp-back]"));
    for (const b of all) b.disabled = true;
    say("Keeping it.");
    const { status, data } = await api("POST", body).catch(() => ({ status: 0, data: {} }));
    busy = false;
    for (const b of all) b.disabled = false;
    if (status === 401) return showSignin();
    if (!soft && data?.view) took(data.view);
    if (status !== 200) { if (body.made) { await reminded(); settle(view(), st, { phone: onPhone() }); paint(); } say(data?.say ?? FAIL); return false; }
    soft?.(data.said, data.undo);
    if (body.made) await reminded(); else if (soft || !data.view) { const t = await api("GET", null).catch(() => ({})); if (t.data?.view) took(t.data.view); }
    if (!keep) st.open = null;
    settle(view(), st, { phone: onPhone() });
    paint(undefined, data.said ?? "");
    if (onPhone() && !st.open) closeThing(frame());
    return true;
  }
  /** A step in a piece of software of theirs (lib/software_door.js, or a reminder marked done, lib/built/door.js), or that step taken back. */
  async function step(r, body) {
    const back = Boolean(r.done), ok = await press(body.made ? body : { software: { ...body.software, today: view().calendar } }, { soft: (said, undo) => { if (back) delete st.did[r.id]; else st.did[r.id] = { row: r, said, undo: undo ? (body.made ? { made: undo } : { software: undo }) : null }; } });
    return ok;
  }
  const at = (r, more) => ({ press: { ...r.press, ...more } });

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
    const press1 = t.closest("[data-td-press]");
    if (press1) return void press(at(row(), JSON.parse(press1.dataset.tdPress)));
    const act = t.closest("[data-td-act]");
    if (act) { const r = row(); return void step(r, r.acts[Number(act.dataset.tdAct)].body); }
    if (t.closest("[data-td-undo]")) { const r = row(); if (r.pane === "app") return void step(r, r.done.undo); return void press(r.done.undo ?? at(r, { do: "undo" })); }
    if (t.closest("[data-td-use]")) {
      const r = row(), prices = r.work.items.map((p) => ({ key: p.key, price: st.prices[r.id]?.[p.key] ?? startOf(p) }));
      if (await press(at(r, { do: "price", prices }))) delete st.prices[r.id];
      return;
    }
    if (t.closest("[data-td-done]")) { const ids = st.ticked.length ? st.ticked : st.open ? [st.open] : []; if (ids.length) { const ok = await press({ press: { gap: ids, do: "done" } }); if (ok) { st.ticked = []; paint(["left", "middle"]); } } return; }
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
  function move(box, x, from = null) {
    if (!(x > 0)) return;
    const r = row(), p = itemOf(box), slide = $("[data-td-slide]", box), typed = $("[data-td-typed]", box);
    st.prices[r.id] = { ...st.prices[r.id], [p.key]: x };
    if (from !== slide) slide.value = x;
    if (from !== typed) typed.value = x.toFixed(2);
    $("[data-td-pic]", box).innerHTML = priceNow(p, x);
  }
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!t.closest?.('[data-tp="today"]')) return;
    if (t.matches("[data-td-slide]")) return move(t.closest("[data-td-price]"), Number(t.value), t);
    if (t.matches("[data-td-typed]")) return move(t.closest("[data-td-price]"), Math.round(Number(t.value.replace(/[$,\s]/g, "")) * 100) / 100, t);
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
    // the work Build does on a row of a kept list (lib/row_work.js), kept the same way
    if (f.matches("[data-bs-row]")) { e.preventDefault(); e.stopImmediatePropagation(); const r = row(); return void press({ build: { do: "row", list: r.list, kind: r.thing.kind, key: r.thing.key, args: Object.fromEntries(new FormData(f)) } }); }
  }, true);
  mountThreePart((f) => { if (f?.dataset.tp === "today") { st.open = null; paint(["middle"]); } });

  return {
    state: () => st,
    /** Before the whole page is drawn again: the folder and the row that are left standing. */
    ready() { const v = view(); if (v && v.state !== "setup" && !v.seat?.map) settle(v, st, { phone: onPhone() }); return st; },
    drawn() { if (onPhone() && st.open && frame()) openThing(frame()); },
    /** Something it shows changed under it: drawn in place. */
    again() { if (!frame()) return; settle(view(), st, { phone: onPhone() }); paint(); },
    /** A folder opened from elsewhere: a list just turned on. */
    go(folder) { Object.assign(st, { folder, open: null }); },
  };
}
