/**
 * A form on one thing's page (lib/owner_business.js actionForms), half filled: kept in this page's memory by the action
 * and the thing it is on, and put back whenever the page is drawn again or the owner comes back to it, so a phone call
 * in the middle of a note never loses it. Forgotten once it is kept, on signing out, and when the tab closes.
 *
 *   const half = mountHalf();   half.back() after each drawing; half.done(form) once kept; half.clear() on signing out
 */
const FORM = "form[data-act]";
const idOf = (f) => JSON.stringify([f.dataset.act, f.dataset.kind, f.dataset.key]);
const boxes = (f) => [...f.elements].filter((el) => el.name);
const asDrawn = (el) => (el.tagName === "SELECT" ? el.selectedIndex === Math.max(0, [...el.options].findIndex((o) => o.defaultSelected)) : el.value === el.defaultValue);

export function mountHalf() {
  const kept = new Map();
  const note = (e) => {
    const f = e.target.closest?.(FORM);
    if (!f) return;
    if (boxes(f).every(asDrawn)) kept.delete(idOf(f));
    else kept.set(idOf(f), boxes(f).map((el) => [el.name, el.value]));
  };
  document.addEventListener("input", note);
  document.addEventListener("change", (e) => {
    // a day picked from the calendar goes into the box beside it, as it would be typed
    const pick = e.target.closest?.("[data-day-pick]"), box = pick?.parentElement.querySelector("input[name]");
    if (box && pick.value) { const [y, m, d] = pick.value.split("-"); box.value = `${+m}/${+d}/${y}`; box.dispatchEvent(new Event("input", { bubbles: true })); }
    note(e);
  });
  return {
    back() {
      if (!kept.size) return;
      for (const f of document.querySelectorAll(FORM)) {
        const had = kept.get(idOf(f));
        if (!had) continue;
        for (const [name, value] of had) { const el = boxes(f).find((b) => b.name === name); if (el) el.value = value; }
        const act = f.closest("details");
        if (act) act.open = true;
      }
    },
    done: (f) => kept.delete(idOf(f)),
    clear: () => kept.clear(),
  };
}
