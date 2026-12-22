/**
 * Work on a list, sent (lib/work_page.js draws the forms, lib/work.js checks and keeps what they say): the bar that
 * changes every ticked row at once, one row's own form, and Today's rows with their buttons. Only what the person
 * changed is sent, with the moment each row was last changed, so a change they have not seen is never written over.
 */
export function mountWork({ root, api, showSignin, address, shown }) {
  const ticked = () => [...root.querySelectorAll("[data-work-tick]:checked")];
  const rowOf = ({ dataset: d }) => ({ kind: d.kind, key: d.key, at: d.at });
  const count = () => {
    const out = root.querySelector("[data-work-count]"), all = root.querySelectorAll("[data-work-tick]").length, now = ticked().length;
    if (out) out.textContent = now ? `${now.toLocaleString("en-US")} ticked` : "Tick the ones to change";
    const every = root.querySelector("[data-work-all]");
    if (every) { every.checked = all > 0 && now === all; every.indeterminate = now > 0 && now < all; }
  };
  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-work-all]")) for (const t of root.querySelectorAll("[data-work-tick]")) t.checked = e.target.checked;
    if (!e.target.matches("[data-work-all], [data-work-tick]")) return;
    count();
    // "Tick the ones it is for first" is answered
    const said = root.querySelector('form[data-work="many"] [data-work-said]');
    if (said) said.textContent = "";
  });

  /** The boxes that no longer hold what the page drew in them. */
  const changed = (f) => Object.fromEntries([...f.elements].filter((el) => el.name && el.type !== "submit" && (el.tagName === "SELECT" ? !el.options[el.selectedIndex].defaultSelected && el.value !== el.dataset.was : el.value !== el.defaultValue)).map((el) => [el.name, el.value]));
  const idOf = (f) => JSON.stringify([f.dataset.list, f.dataset.kind, f.dataset.key]);
  /** The screen drawn again, with a note half written on another row still in its box. */
  function redraw(data, sent) {
    const half = [...root.querySelectorAll('form[data-work="mine"]')].filter((f) => f !== sent && "note" in changed(f)).map((f) => [idOf(f), f.elements.note.value]);
    shown(data);
    for (const [id, note] of half) { const f = [...root.querySelectorAll('form[data-work="mine"]')].find((x) => idOf(x) === id); if (f) f.elements.note.value = note; }
  }

  root.addEventListener("submit", async (e) => {
    const f = e.target.closest("form[data-work]");
    if (!f) return;
    e.preventDefault();
    const what = f.dataset.work, said = f.querySelector("[data-work-said]"), buttons = [...f.querySelectorAll("button")];
    if (buttons[0].disabled) return;
    const rows = what === "many" ? ticked().map(rowOf) : [rowOf(f)], set = changed(f);
    if (e.submitter?.name === "state") set.state = e.submitter.value;
    if (!rows.length) { said.textContent = "Tick the ones it is for first."; return; }
    if (!Object.keys(set).length) { said.textContent = what === "many" ? "Choose who has them, or what changes." : "Nothing changed yet."; return; }
    for (const b of buttons) b.disabled = true;
    const from = location.hash;
    const { status, data } = await api("POST", { work: { list: f.dataset.list, rows, set, ...(what === "mine" ? { today: true } : { at: address() }) } });
    if (status === 401) return showSignin();
    for (const b of buttons) b.disabled = false;
    // moved to another screen while it was kept: it is kept, and that screen stays
    if (location.hash !== from) return;
    if (data.view || data.html) redraw(data, f);
    const words = data.said ?? data.say ?? "That didn't go through. Try again.";
    // said where the tap was; on Today that row may have gone, so its card says it, and a card that has gone too leaves it to the page
    const out = !data.view && !data.html ? said
      : what === "mine" ? root.querySelector('[data-work-card="mine"] [data-work-said]') ?? root.querySelector("[data-said]")
        : root.querySelector(`form[data-work="${what}"] [data-work-said]`) ?? root.querySelector("[data-work-said], [data-yours-said]");
    if (!out) return;
    out.textContent = words;
    out.tabIndex = -1;
    out.focus({ preventScroll: true });
  });
}
