/**
 * The sheet that fills in many customers, items or suppliers at once (lib/bulk_edit.js draws it and checks what is
 * saved). What is typed is kept here, by kind, until it is saved or dropped: the screen is drawn again on every move
 * between pages, and nothing typed is lost to one. A change whose box is not on this screen (another page or tool, or
 * a row that has left a tool's list) is named by the Save button and can be let go by itself, so it never holds the
 * rest back. Nothing is stored on the device.
 */
const words = (n) => `${n.toLocaleString("en-US")} ${n === 1 ? "change" : "changes"}`;

export function mountSheet({ root, api, showSignin, redraw }) {
  const typed = new Map();   // kind -> Map(id -> { key, property, value, was })
  let undo = null, wrong = [], said = "", busy = false, where = "", sending = new Set(), last = null, held = null;
  const id = (key, property) => JSON.stringify([key, property]);
  const sheet = () => root.querySelector("[data-sheet]");
  const mine = (kind) => typed.get(kind) ?? typed.set(kind, new Map()).get(kind);
  const boxes = (el) => [...el.querySelectorAll(".bs-in")];

  // the screen itself, whichever row's details are open beside it
  const place = () => { const [page, q] = location.hash.split("?"), sp = new URLSearchParams(q); sp.delete("selected"); return `${page}?${sp}`; };
  const holding = () => (held?.place === place() ? held : (held = { place: place(), ticks: new Set(), prop: null, value: "", top: 0 }));
  const keyOf = (row) => row.querySelector(".bs-in")?.dataset.key;
  const ticked = (el) => [...el.querySelectorAll("tr:has([data-tick]:checked)")];

  /** What is typed and has no box here, what is wrong with one first: each with a button that lets go of it alone. */
  function showAway(el, all, bad) {
    const here = new Set(boxes(el).map((b) => id(b.dataset.key, b.dataset.prop)));
    const away = [...all].filter(([k]) => !here.has(k)).sort(([a], [b]) => bad.has(b) - bad.has(a)), MOST = 3;
    const line = ([k, c]) => {
      const li = document.createElement("li"), b = Object.assign(document.createElement("button"), { type: "button", className: "ws-btn", textContent: "Drop it" });
      b.dataset.dropOne = k; b.disabled = busy; b.setAttribute("aria-label", `Drop ${c.title}`);
      li.append(Object.assign(document.createElement("span"), { textContent: `${c.title}: ${c.value.trim() || "emptied"}` }), b);
      if (bad.has(k)) li.append(Object.assign(document.createElement("p"), { className: "bs-wrong", textContent: bad.get(k) }));
      return li;
    };
    const list = el.querySelector("[data-away]");
    list.hidden = !away.length;
    list.replaceChildren(...(away.length ? [Object.assign(document.createElement("li"), { textContent: "Also typed, not on this screen:" }), ...away.slice(0, MOST).map(line)] : []),
      ...(away.length > MOST ? [Object.assign(document.createElement("li"), { textContent: `and ${(away.length - MOST).toLocaleString("en-US")} more` })] : []));
  }

  function show() {
    const el = sheet();
    const here = Boolean(undo) && undo.at === location.hash;
    offer(el, here);
    if (!el) return;
    const kind = el.dataset.sheet, all = mine(kind), bad = new Map(wrong.map((w) => [id(w.key, w.property), w.say]));
    for (const b of boxes(el)) {
      const k = id(b.dataset.key, b.dataset.prop), say = bad.get(k);
      b.classList.toggle("is-changed", all.has(k));
      if (say) b.setAttribute("aria-invalid", "true"); else b.removeAttribute("aria-invalid");
      const td = b.closest("td"), note = td.querySelector(".bs-wrong");
      if (say) { const p = note ?? td.appendChild(Object.assign(document.createElement("p"), { className: "bs-wrong" })); p.textContent = say; }
      else note?.remove();
    }
    const save = el.querySelector("[data-save]");
    save.disabled = busy || !all.size;
    save.textContent = busy ? "Saving" : all.size ? `Save ${words(all.size)}` : "Save";
    el.querySelector("[data-forget]").hidden = !all.size;
    el.querySelector("[data-undo]").hidden = !(here || undo?.kind === kind) || Boolean(all.size);
    el.querySelector("[data-sheet-said]").textContent = said;
    showAway(el, all, bad);
  }
  /** The last question answered, its sheet is gone from the screen: what was saved can still be put back, in the line above. */
  function offer(el, here) {
    const was = root.querySelector("[data-sheet-after]"), at = root.querySelector("[data-business-said]");
    if (el || !here || !at) { was?.remove(); return; }
    const p = was ?? Object.assign(document.createElement("p"), { className: "bs-save" });
    if (!was) {
      p.dataset.sheetAfter = "";
      const b = Object.assign(document.createElement("button"), { type: "button", className: "ws-btn", textContent: "Put them back" }), s = document.createElement("span");
      b.dataset.undo = ""; s.setAttribute("role", "status"); p.append(b, s); at.after(p);
    }
    p.querySelector("button").disabled = busy; p.querySelector("span").textContent = said;
  }
  function take(b) {
    const all = mine(sheet().dataset.sheet), k = id(b.dataset.key, b.dataset.prop);
    // saved against the value first seen, however often the box is drawn again; a box being saved now stays a change
    // a number asked about once more stands empty: left so it is no change, and the same number typed again is one
    const again = "again" in b.dataset;
    if (b.value.trim() === (again ? "" : b.dataset.was) && !sending.has(k)) all.delete(k);
    else all.set(k, { key: b.dataset.key, property: b.dataset.prop, value: b.value, was: all.get(k)?.was ?? b.dataset.was, title: b.getAttribute("aria-label"), ...(again ? { again: true } : {}) });
    wrong = wrong.filter((w) => id(w.key, w.property) !== k);
    said = "";
  }
  /**
   * The screen was drawn again: what was typed goes back in its boxes. It is still saved against the value the owner
   * first saw, so a change made elsewhere is refused once, in words; after that the box stands against the new value.
   */
  function refill() {
    const el = sheet();
    if (!el) { if (undo?.at === location.hash && !root.querySelector("[data-sheet-after]")) show(); return; }
    if (el.dataset.ready) return;
    el.dataset.ready = "1";
    if (where !== location.hash) { where = location.hash; if (!wrong.length) said = ""; }
    const all = mine(el.dataset.sheet), told = new Set(wrong.map((w) => id(w.key, w.property)));
    for (const b of boxes(el)) {
      const k = id(b.dataset.key, b.dataset.prop), c = all.get(k);
      if (!c) continue;
      b.value = c.value;
      if (told.has(k)) c.was = b.dataset.was;
    }
    // choosing a row to see its details draws the screen again: the ticks, the word to set and the place stay
    const h = holding(), f = el.querySelector("[data-fill]"), scroll = el.querySelector(".ws-scroll");
    for (const t of el.querySelectorAll("[data-tick]")) t.checked = h.ticks.has(keyOf(t.closest("tr")));
    if (h.prop) f.elements.prop.value = h.prop;
    f.elements.value.value = h.value;
    if (scroll) scroll.scrollTop = h.top;
    listFor(el);
    show();
    // drawn again under the owner's hands: the box they were typing in is theirs again, the cursor where it was
    if (last && document.activeElement === document.body) {
      const b = boxes(el).find((x) => id(x.dataset.key, x.dataset.prop) === last.id);
      if (b) { const at = last.at; b.focus({ preventScroll: true }); b.setSelectionRange(at, at); }
    }
  }
  const listFor = (el) => {
    const f = el.querySelector("[data-fill]"), list = f.elements.prop.selectedOptions[0]?.dataset.list;
    if (list) f.elements.value.setAttribute("list", list); else f.elements.value.removeAttribute("list");
  };
  const again = () => Promise.resolve(redraw()).catch(() => {});
  /** What was sent is saved: `now` says what each box holds. Anything typed since stays typed, against that value. */
  function settle(asked, now) {
    const all = mine(asked.kind), holds = new Map(now.map((c) => [id(c.key, c.property), c.was]));
    for (const c of asked.changes) if (all.get(id(c.key, c.property)) === c) all.delete(id(c.key, c.property));
    for (const [k, v] of holds) { const c = all.get(k); if (c) { c.was = v; if (c.value.trim() === v) all.delete(k); } }
    const el = sheet();
    if (el?.dataset.sheet === asked.kind) for (const b of boxes(el)) {
      const k = id(b.dataset.key, b.dataset.prop);
      if (holds.has(k)) b.dataset.was = holds.get(k);
      if (!all.has(k)) b.value = b.dataset.was;
    }
  }
  async function send(asked) {
    busy = true; said = ""; sending = new Set(asked.changes.map((c) => id(c.key, c.property))); show();
    const { status, data } = await api("POST", { changes: asked }).catch(() => ({ status: 0, data: null }));
    busy = false; sending = new Set();
    if (status === 401) { showSignin(); return null; }
    wrong = data?.wrong ?? [];
    if (status !== 200) {
      said = data?.say ?? (status ? "That didn't save. Try again in a minute." : "That didn't save: no connection. What you typed is still here.");
      // every box already says what was typed ("$45" where it was 45): nothing is left to save
      if (data?.same) settle(asked, []);
      if (wrong.length || data?.same) await again();
      show();
      return null;
    }
    settle(asked, data.undo.changes);
    holding().ticks.clear(); holding().value = "";
    said = data.said;
    return data;
  }

  new MutationObserver(refill).observe(root, { childList: true });
  root.addEventListener("input", (e) => {
    if (e.target.matches?.(".bs-in")) { take(e.target); mark(e.target); show(); }
    if (e.target.closest?.("[data-fill]")) keepFill(e.target.form);
  });
  const keepFill = (f) => { holding().prop = f.elements.prop.value; holding().value = f.elements.value.value; };
  root.addEventListener("scroll", (e) => { if (e.target.matches?.(".bs .ws-scroll")) holding().top = e.target.scrollTop; }, true);
  const mark = (b) => { last = { id: id(b.dataset.key, b.dataset.prop), at: b.selectionStart ?? b.value.length }; };
  root.addEventListener("focusin", (e) => { if (e.target.matches?.(".bs-in")) mark(e.target); else last = null; });
  root.addEventListener("focusout", (e) => { const b = e.target; setTimeout(() => { if (b.isConnected && document.activeElement !== b && !document.activeElement?.matches?.(".bs-in")) last = null; }); });
  root.addEventListener("change", (e) => {
    const el = sheet();
    if (!el) return;
    if (e.target.matches("[data-tick-all]")) for (const t of el.querySelectorAll("[data-tick]")) t.checked = e.target.checked;
    if (e.target.matches("[data-tick-all], [data-tick]")) holding().ticks = new Set(ticked(el).map(keyOf));
    if (e.target.matches("[data-fill] select")) { listFor(el); keepFill(e.target.form); }
  });
  root.addEventListener("submit", (e) => {
    const f = e.target.closest?.("[data-fill]");
    if (!f) return;
    e.preventDefault();
    const rows = ticked(sheet());
    if (rows.length && !f.elements.value.value.trim()) said = "Type what to set them to first.";
    else {
      for (const r of rows) { const b = r.querySelector(`.bs-in[data-prop="${CSS.escape(f.elements.prop.value)}"]`); b.value = f.elements.value.value; take(b); }
      said = rows.length ? `Filled in ${rows.length.toLocaleString("en-US")}. Look them over, then save.` : "Tick the ones to fill in first.";
    }
    show();
  });
  root.addEventListener("click", async (e) => {
    const el = sheet(), back = undo && e.target.closest("[data-undo]");
    if (busy || !(el || back)) return;
    const kind = el?.dataset.sheet;
    const one = e.target.closest("[data-drop-one]");
    if (one) {
      const k = one.dataset.dropOne;
      mine(kind).delete(k); wrong = wrong.filter((w) => id(w.key, w.property) !== k); said = "Dropped that one. The rest is still here.";
      show();
    } else if (e.target.closest("[data-forget]")) {
      typed.delete(kind); wrong = []; said = "Dropped. Nothing was saved.";
      for (const b of boxes(el)) b.value = "again" in b.dataset ? "" : b.dataset.was;
      // drawn again from the server, so a value changed somewhere else shows as it is now
      await again(); show();
    } else if (e.target.closest("[data-save]")) {
      const ok = await send({ kind, changes: [...mine(kind).values()] });
      if (!ok) return;
      undo = { ...ok.undo, at: location.hash };
      await again(); show();
    } else if (back) {
      const { at: _at, ...asked } = undo, ok = await send(asked);
      if (!ok) return;
      undo = null; said = "Put back as it was.";
      await again(); show();
    }
  });
  addEventListener("beforeunload", (e) => { if ([...typed.values()].some((m) => m.size)) e.preventDefault(); });
}
