/**
 * The sheet that fills in many customers, items or suppliers at once (lib/bulk_edit.js draws it and checks what is
 * saved). What is typed is kept here, by kind, until it is saved or dropped: the screen is drawn again on every move
 * between pages, and nothing typed is lost to one. Nothing is stored on the device.
 */
const words = (n) => `${n.toLocaleString("en-US")} ${n === 1 ? "change" : "changes"}`;

export function mountSheet({ root, api, showSignin, redraw }) {
  const typed = new Map();   // kind -> Map(id -> { key, property, value, was })
  let undo = null, wrong = [], said = "", busy = false, where = "", sending = new Set(), last = null;
  const id = (key, property) => JSON.stringify([key, property]);
  const sheet = () => root.querySelector("[data-sheet]");
  const mine = (kind) => typed.get(kind) ?? typed.set(kind, new Map()).get(kind);
  const boxes = (el) => [...el.querySelectorAll(".bs-in")];

  function show() {
    const el = sheet();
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
    el.querySelector("[data-undo]").hidden = undo?.kind !== kind || Boolean(all.size);
    el.querySelector("[data-sheet-said]").textContent = said;
  }
  function take(b) {
    const all = mine(sheet().dataset.sheet), k = id(b.dataset.key, b.dataset.prop);
    // saved against the value first seen, however often the box is drawn again; a box being saved now stays a change
    if (b.value.trim() === b.dataset.was && !sending.has(k)) all.delete(k);
    else all.set(k, { key: b.dataset.key, property: b.dataset.prop, value: b.value, was: all.get(k)?.was ?? b.dataset.was });
    wrong = wrong.filter((w) => id(w.key, w.property) !== k);
    said = "";
  }
  /**
   * The screen was drawn again: what was typed goes back in its boxes. It is still saved against the value the owner
   * first saw, so a change made elsewhere is refused once, in words; after that the box stands against the new value.
   */
  function refill() {
    const el = sheet();
    if (!el || el.dataset.ready) return;
    el.dataset.ready = "1";
    if (where !== location.hash) { where = location.hash; if (!wrong.length) said = ""; }
    const all = mine(el.dataset.sheet), told = new Set(wrong.map((w) => id(w.key, w.property)));
    for (const b of boxes(el)) {
      const k = id(b.dataset.key, b.dataset.prop), c = all.get(k);
      if (!c) continue;
      b.value = c.value;
      if (told.has(k)) c.was = b.dataset.was;
    }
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
      // a refused box may be on another page or filter of the sheet: named here by what is wrong with it
      const el = sheet(), here = el ? new Set(boxes(el).map((b) => id(b.dataset.key, b.dataset.prop))) : new Set();
      const away = wrong.filter((w) => !here.has(id(w.key, w.property)));
      said = [data?.say ?? (status ? "That didn't save. Try again in a minute." : "That didn't save: no connection. What you typed is still here."), ...away.slice(0, 5).map((w) => `${w.key}: ${w.say}`)].join(" ");
      // every box already says what was typed ("$45" where it was 45): nothing is left to save
      if (data?.same) settle(asked, []);
      if (wrong.length || data?.same) await again();
      show();
      return null;
    }
    settle(asked, data.undo.changes);
    said = data.said;
    return data;
  }

  new MutationObserver(refill).observe(root, { childList: true });
  root.addEventListener("input", (e) => {
    if (e.target.matches?.(".bs-in")) { take(e.target); mark(e.target); show(); }
  });
  const mark = (b) => { last = { id: id(b.dataset.key, b.dataset.prop), at: b.selectionStart ?? b.value.length }; };
  root.addEventListener("focusin", (e) => { if (e.target.matches?.(".bs-in")) mark(e.target); else last = null; });
  root.addEventListener("focusout", (e) => { const b = e.target; setTimeout(() => { if (b.isConnected && document.activeElement !== b && !document.activeElement?.matches?.(".bs-in")) last = null; }); });
  root.addEventListener("change", (e) => {
    const el = sheet();
    if (!el) return;
    if (e.target.matches("[data-tick-all]")) for (const t of el.querySelectorAll("[data-tick]")) t.checked = e.target.checked;
    if (e.target.matches("[data-fill] select")) listFor(el);
  });
  root.addEventListener("submit", (e) => {
    const f = e.target.closest?.("[data-fill]");
    if (!f) return;
    e.preventDefault();
    const rows = [...sheet().querySelectorAll("tr:has([data-tick]:checked)")];
    if (rows.length && !f.elements.value.value.trim()) said = "Type what to set them to first.";
    else {
      for (const r of rows) { const b = r.querySelector(`.bs-in[data-prop="${CSS.escape(f.elements.prop.value)}"]`); b.value = f.elements.value.value; take(b); }
      said = rows.length ? `Filled in ${rows.length.toLocaleString("en-US")}. Look them over, then save.` : "Tick the ones to fill in first.";
    }
    show();
  });
  root.addEventListener("click", async (e) => {
    const el = sheet();
    if (!el || busy) return;
    const kind = el.dataset.sheet;
    if (e.target.closest("[data-forget]")) {
      typed.delete(kind); wrong = []; said = "Dropped. Nothing was saved.";
      for (const b of boxes(el)) b.value = b.dataset.was;
      // drawn again from the server, so a value changed somewhere else shows as it is now
      await again(); show();
    } else if (e.target.closest("[data-save]")) {
      const ok = await send({ kind, changes: [...mine(kind).values()] });
      if (!ok) return;
      undo = ok.undo;
      await again(); show();
    } else if (e.target.closest("[data-undo]") && undo) {
      const ok = await send(undo);
      if (!ok) return;
      undo = null; said = "Put back as it was.";
      await again(); show();
    }
  });
  addEventListener("beforeunload", (e) => { if ([...typed.values()].some((m) => m.size)) e.preventDefault(); });
}
