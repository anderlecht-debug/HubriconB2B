/**
 * Work on a list, sent (lib/work_page.js draws the forms, lib/work.js checks and keeps what they say): the bar that
 * changes every ticked row at once, one row's own form, and Today's rows with their buttons. Only what the person
 * changed is sent, with the moment each row was last changed, so a change they have not seen is never written over. mountWork returns half() and put(), which carry what is
 * half done across a screen drawn again (assets/owner-app.js draw).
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
  const forms = () => [...root.querySelectorAll("form[data-work]")];
  const idOf = ({ dataset: d }) => JSON.stringify([d.work, d.list, d.kind, d.key]);
  /** What is half done on the screen: boxes changed and not saved, and the ticked rows. put() sets it back after the screen is drawn again. */
  function half() {
    const list = root.querySelector('form[data-work="many"]')?.dataset.list;
    return { list, ticks: ticked().map((t) => t.dataset.key), boxes: forms().map((f) => [idOf(f), changed(f)]).filter(([, set]) => Object.keys(set).length) };
  }
  function put({ list, ticks, boxes }) {
    const now = forms();
    for (const [id, set] of boxes) {
      const f = now.find((x) => idOf(x) === id);
      if (f) for (const [name, value] of Object.entries(set)) f.elements[name].value = value;
    }
    if (!ticks.length || root.querySelector('form[data-work="many"]')?.dataset.list !== list) return;
    for (const t of root.querySelectorAll("[data-work-tick]")) t.checked = ticks.includes(t.dataset.key);
    count();
  }
  /** Kept, so the form that was sent and its ticks are done with. */
  const sent = (f) => { f.reset(); if (f.dataset.work === "many") for (const t of ticked()) t.checked = false; };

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
    if (status === 200) sent(f);
    if (data.view || data.html) shown(data);
    // refused because someone else was first: what was put in stands on the screen as it is now, where the row is still on it
    const kept = status === 409 && forms().some((x) => idOf(x) === idOf(f) && (what === "many" ? ticked().length : true));
    const words = data.said ?? (data.say ? `${data.say}${kept ? " What you put in is still here: save again to keep it." : ""}` : "That didn't go through. Try again.");
    // said where the tap was; on Today that row may have gone, so its card says it, and a card that has gone too leaves it to the page
    const out = !data.view && !data.html ? said
      : what === "mine" ? root.querySelector('[data-work-card="mine"] [data-work-said]') ?? root.querySelector("[data-said]")
        : root.querySelector(`form[data-work="${what}"] [data-work-said]`) ?? root.querySelector("[data-work-said], [data-yours-said]");
    if (!out) return;
    out.textContent = words;
    out.tabIndex = -1;
    out.focus({ preventScroll: true });
  });
  return { half, put };
}
