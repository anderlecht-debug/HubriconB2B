/**
 * The business as it runs (lib/money_map.js), under the mouse. Pointing at a name lights all it touches, one step after another to both ends, and
 * quiets the rest; pointing at something missing lights whoever it is about. Pressed, a name stays lit and what rests on it opens beside the
 * drawing, under what is missing about it. Pressed again, by its cross, by Escape or by a press on the empty drawing, all is as it was.
 */
const $$ = (sel, root) => [...root.querySelectorAll(sel)];
export function mountMoneyMap() {
  let picked = null;
  const map = () => document.querySelector("[data-mm-map]"), q = (v) => CSS.escape(v);
  /** All it touches, as the server walked it name by name (data-on); the box of the rest is only as joined as its own lines. */
  const reach = (root, id) => {
    const on = root.querySelector(`[data-mm="${q(id)}"]`)?.dataset.on?.split(" "), lit = new Set($$("path[data-a]", root).filter((l) => (on ? on.includes(l.dataset.i) : l.dataset.a === id || l.dataset.b === id)));
    return { lit, names: new Set([id, ...[...lit].flatMap((l) => [l.dataset.a, l.dataset.b])]) };
  };
  const light = (id) => {
    const root = map(); if (!root) return;
    const on = id ? reach(root, id) : null; root.classList.toggle("is-lit", Boolean(on));
    for (const l of $$("path[data-a]", root)) l.classList.toggle("is-on", Boolean(on?.lit.has(l)));
    for (const b of $$("[data-mm], [data-mm-more]", root)) b.classList.toggle("is-on", Boolean(on?.names.has(b.dataset.mm ?? b.dataset.mmMore)));
  };
  const pick = (id) => {
    const root = map(); if (!root) return;
    const panel = id && root.querySelector(`[data-mm-panel="${q(id)}"]`); picked = panel ? id : null;
    // with nothing pressed, the one the server opened on, where it opened on one (lib/money_map.js)
    const open = panel || root.querySelector("[data-mm-first]");
    for (const p of $$("[data-mm-panel]", root)) p.hidden = p !== open;
    for (const b of $$("[data-mm]", root)) { const is = b.dataset.mm === open?.dataset.mmPanel; b.classList.toggle("is-picked", is); b.setAttribute("aria-expanded", String(is)); }
    root.classList.toggle("has-pick", Boolean(picked));
    // what is missing about it alone; all of it comes back with the drawing
    const card = root.querySelector("[data-missing]"), of = new Set((panel?.dataset.gaps ?? "").split(" ").filter(Boolean));
    if (card) {
      for (const r of $$("[data-gap-row]", card)) r.hidden = Boolean(panel) && !of.has(r.dataset.gapRow);
      for (const d of $$("details.op-more", card)) { if (panel) { d.dataset.was ??= d.open ? "open" : "shut"; d.open = true; } else if (d.dataset.was) { d.open = d.dataset.was === "open"; delete d.dataset.was; } }
      card.classList.toggle("is-one", Boolean(panel)); card.hidden = Boolean(panel) && !of.size;
    }
    light(picked);
  };
  const over = (e) => {
    const root = map(); if (!root) return;
    if (picked && !root.isConnected) picked = null;
    const t = e.target.closest?.("[data-mm], [data-mm-more], [data-mm-go], [data-gap-row]"), inside = t && root.contains(t);
    const id = !inside ? null : t.dataset.mm ?? t.dataset.mmMore ?? t.dataset.mmGo ?? root.querySelector(`[data-mm-panel][data-gaps~="${q(t.dataset.gapRow)}"]`)?.dataset.mmPanel;
    light(id ?? (picked && root.querySelector(`[data-mm="${q(picked)}"].is-picked`) ? picked : null));
  };
  for (const what of ["pointerover", "focusin"]) document.addEventListener(what, over);
  document.addEventListener("click", (e) => {
    const root = map(), t = e.target; if (!root?.contains(t)) return;
    const box = t.closest("[data-mm]"), go = t.closest("[data-mm-go]"), was = picked;
    if (box) pick(box.dataset.mm === picked ? null : box.dataset.mm);
    else if (go) { pick(go.dataset.mmGo); root.querySelector(`[data-mm="${q(go.dataset.mmGo)}"]`)?.focus({ preventScroll: true }); }
    else if (t.closest("[data-mm-close]")) { pick(null); root.querySelector(`[data-mm="${q(was)}"]`)?.focus({ preventScroll: true }); }
    else if (picked && t.closest(".mm-w") && !t.closest("a")) pick(null);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && picked && !document.querySelector("dialog[open]")) pick(null); });
}
