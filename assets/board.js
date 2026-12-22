/**
 * Moving a card on a board or a calendar (lib/board_page.js draws them; lib/owner_business.js moveAnswer keeps the
 * move). Three ways, one result: dragged with a mouse, or from the card's Move button by keyboard or by a tap, which
 * opens a list of where it may go. The card is put there at once, saved in the order the moves were made, and the page is
 * drawn again from what was kept; a move that was refused goes back and says why. The last one can be put back.
 *
 * While a board is open and looked at, it asks once a minute whether anything was saved since, and draws itself again
 * only when something was, so two people moving cards see each other's. Nothing is stored on the device.
 */
const EVERY = 60_000;
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function mountBoard({ root, api, showSignin, redraw, today }) {
  let line = Promise.resolve(), waiting = 0, dragged = null, owed = false, undo = null, stamp = null, placeSaid = "";
  const boards = () => [...root.querySelectorAll("[data-board], [data-calendar]")];
  const boardOf = (el) => el.closest("[data-board], [data-calendar]");
  const cards = (key) => boards().flatMap((b) => [...b.querySelectorAll("[data-card]")]).filter((c) => c.dataset.card === key);
  /** A column or a day: what a card put in it is given, and whether this one may go there. */
  const slotOf = (el) => el?.closest?.("[data-day], .bd-col") ?? null;
  const valueOf = (slot) => slot.dataset.day ?? slot.dataset.at ?? null;
  const reach = (card) => { const col = card.closest(".bd-col"); return col ? JSON.parse(col.dataset.to) : null; };
  const takes = (slot, card) => {
    const to = slot && valueOf(slot), may = reach(card);
    return slot != null && boardOf(slot) === boardOf(card) && to != null && to !== card.dataset.was && (may ? may.includes(to) : true);
  };

  // what was done, and its way back: beside the page and not in it, so it outlives the page being drawn again
  const says = make("p", { className: "bd-said-t" }), back = make("button", { type: "button", className: "bd-back", textContent: "Put it back", hidden: true });
  says.setAttribute("role", "status"); says.setAttribute("aria-live", "polite");
  const toast = make("div", { className: "bd-said ow-app", hidden: true }, says, back);
  const dialog = make("dialog", { className: "bd-dialog ow-app" });
  document.body.append(toast, dialog);
  function tell(words, way = null) { undo = way; back.hidden = !way; toast.hidden = !words; says.textContent = words; placeSaid = location.hash; }

  /** The page again, as it was kept: each board scrolled to where it was, and the keyboard left on the card just moved. */
  async function again(focus = null) {
    if (dragged || dialog.open) { owed = true; return; }
    owed = false;
    const at = boards().map((b) => b.querySelector(".bd-cols")?.scrollLeft ?? 0), held = focus ?? document.activeElement?.closest?.("[data-card]")?.dataset.card ?? null;
    await Promise.resolve(redraw()).catch(() => {});
    boards().forEach((b, i) => { const cols = b.querySelector(".bd-cols"); if (cols) cols.scrollLeft = at[i] ?? 0; });
    if (held && (document.activeElement === document.body || !document.activeElement)) { const c = cards(held)[0]; (c?.querySelector("[data-move]") ?? c?.querySelector(".bd-t"))?.focus({ preventScroll: true }); }
    stamp = null;
  }

  async function send(move, title) {
    const { status, data } = await api("POST", { move: { ...move, today: today() } }).catch(() => ({ status: 0, data: null }));
    waiting--;
    if (status === 401) { showSignin(); return; }
    if (status === 200) tell(data.said, data.undo);
    else tell(data?.say ?? (status ? `${title} wasn't moved. Try again in a minute.` : `${title} wasn't moved: no connection.`));
    if (!waiting) await again(move.key);
  }
  const queue = (move, title) => { waiting++; line = line.then(() => send(move, title)); };

  function put(card, to, slot = null) {
    const b = boardOf(card), { was, title } = card.dataset;
    const there = slot ?? [...b.querySelectorAll("[data-day], .bd-col")].find((s) => valueOf(s) === to);
    // on the page at once; the page is drawn from what was kept as soon as the answer is in
    if (there) there.querySelector(".bd-l").prepend(card);
    card.dataset.was = to;
    card.classList.add("is-moving");
    queue({ kind: b.dataset.kind, key: card.dataset.card, property: b.dataset.prop, to, was }, title);
  }

  // ── from the Move button: by keyboard, or a tap ──
  function choose(card) {
    const b = boardOf(card), { was, title } = card.dataset, may = reach(card);
    const go = (to) => { dialog.close(); if (to !== was) put(card, to); };
    const h = make("h2", { className: "ws-details-t", textContent: `Move ${title}`, id: "bd-dialog-t" }), shut = make("button", { type: "button", className: "ws-btn", textContent: "Cancel", onclick: () => dialog.close() });
    if (may) {
      const heads = new Map([...b.querySelectorAll(".bd-col[data-at]")].map((c) => [c.dataset.at, c.querySelector("h3").textContent]));
      const here = heads.get(was);
      dialog.replaceChildren(h, ...(here ? [make("p", { className: "bd-now", textContent: `Now: ${here}` })] : []),
        make("div", { className: "bd-choices" }, ...may.map((to) => make("button", { type: "button", className: "ws-btn", textContent: heads.get(to) ?? to, onclick: () => go(to) }))), shut);
    } else {
      const from = was || today(), day = make("input", { type: "date", value: from, required: true, name: "day" });
      const f = make("form", { method: "dialog", onsubmit: (e) => { e.preventDefault(); if (day.value) go(day.value); } },
        make("label", { className: "ob-in" }, make("span", { className: "ob-in-l", textContent: `New day (${b.dataset.propSaid})` }), day),
        make("div", { className: "bd-choices is-row" }, ...(was ? [["A day later", 1], ["A week later", 7]].map(([words, n]) => make("button", { type: "button", className: "ws-btn", textContent: words, onclick: () => go(addDays(was, n)) })) : []),
          ...(was && b.hasAttribute("data-clear") ? [make("button", { type: "button", className: "ws-btn", textContent: "No day", onclick: () => go("") })] : [])),
        make("div", { className: "bd-choices is-row" }, make("button", { type: "submit", className: "ws-btn ws-btn-1", textContent: "Move" }), shut));
      dialog.replaceChildren(h, f);
    }
    dialog.setAttribute("aria-labelledby", "bd-dialog-t");
    dialog.showModal();
  }
  // a press outside the box closes it, as Escape does; what was put off while it was open is done now
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { if (owed && !waiting) again(); });
  root.addEventListener("click", (e) => { const m = e.target.closest?.("[data-move]"); if (m) choose(m.closest("[data-card]")); });
  back.addEventListener("click", () => { const way = undo; if (!way) return; tell("Putting it back."); queue(way, cards(way.key)[0]?.dataset.title ?? "It"); });

  // ── dragged with a mouse ──
  const lit = (slot) => { for (const s of root.querySelectorAll(".is-over")) if (s !== slot) s.classList.remove("is-over"); slot?.classList.add("is-over"); };
  root.addEventListener("dragstart", (e) => {
    const card = e.target.closest?.("[data-card][draggable]");
    if (!card) return;
    dragged = card;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", card.dataset.title);
    card.classList.add("is-dragged");
    for (const s of boardOf(card).querySelectorAll("[data-day], .bd-col")) s.classList.toggle("is-shut", s !== slotOf(card) && !takes(s, card));
  });
  root.addEventListener("dragover", (e) => {
    const slot = dragged && slotOf(e.target);
    if (slot && takes(slot, dragged)) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; lit(slot); } else lit(null);
  });
  root.addEventListener("drop", (e) => {
    const slot = dragged && slotOf(e.target);
    if (!slot || !takes(slot, dragged)) return;
    e.preventDefault();
    put(dragged, valueOf(slot), slot);
  });
  root.addEventListener("dragend", () => {
    dragged?.classList.remove("is-dragged");
    dragged = null; lit(null);
    for (const s of root.querySelectorAll(".is-shut")) s.classList.remove("is-shut");
    if (owed && !waiting) again();
  });

  // ── somebody else's moves ──
  async function look() {
    if (!boards().length || document.hidden || waiting || dragged || dialog.open) return;
    const { status, data } = await api("GET", null, "?stamp=1").catch(() => ({ status: 0 }));
    if (status !== 200 || !data?.stamp || waiting) return;
    if (stamp && stamp !== data.stamp) { await again(); stamp = data.stamp; } else stamp = data.stamp;
  }
  setInterval(look, EVERY);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
  // what was said about one screen goes when another opens
  addEventListener("hashchange", () => { if (placeSaid !== location.hash) tell(""); dialog.close(); stamp = null; });
}
