/**
 * Moving a card on a board or a calendar (lib/board_page.js draws them; lib/owner_business.js moveAnswer keeps the
 * move). Three ways, one result: dragged with a mouse, or from the card's Move button by keyboard or by a tap, which
 * opens a list of where it may go. The card is put there at once, saved in the order the moves were made, and the page is
 * drawn again from what was kept; a move that was refused goes back and says why. The last one can be put back.
 *
 * While a board is open and looked at, it asks once a minute whether anything was saved since it was drawn, and draws
 * itself again only when something was, so two people moving cards see each other's. It is never drawn again under a
 * hand: with a card held, a move on its way, a box open or something half typed, it waits until that is over.
 *
 *   redraw(still)   fetches the screen, and draws it if still() says so once it has come: true when it was drawn
 *   drawnAt()       which save the screen on the page was drawn from, or null
 *   writing()       is something half typed on the page
 * Nothing is stored on the device.
 */
const EVERY = 60_000;
/** The screen an address is of, wherever its calendar is turned. */
const placeOf = () => { const [room, q = ""] = location.hash.split("?"), sp = new URLSearchParams(q); for (const k of ["at", "span", "selected"]) sp.delete(k); return `${room}?${sp}`; };
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function mountBoard({ root, api, showSignin, redraw, today, drawnAt = () => null, writing = () => false }) {
  let line = Promise.resolve(), waiting = 0, dragged = null, owed = null, undo = null, stamp = null, placeSaid = "", moves = 0;
  const refused = new Map();   // a card's own moves, up to the one that was refused: none of them is sent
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

  // what was done, and its way back: beside the page and not in it, so it outlives the page being drawn again. Always there
  // to a screen reader, which only hears a change in what it already knows of
  const button = (cls, words) => make("button", { type: "button", className: cls, textContent: words, hidden: true });
  const says = make("p", { className: "bd-said-t" }), back = button("bd-do bd-back", "Put it back"), see = button("bd-do", "See it"), shut = button("bd-do", "Close");
  says.setAttribute("role", "status"); says.setAttribute("aria-live", "polite");
  const toast = make("div", { className: "bd-said ow-app is-off" }, says, see, back, shut);
  const dialog = make("dialog", { className: "bd-dialog ow-app" });
  document.body.append(toast, dialog);
  function tell(words, way = null, day = null) {
    undo = way; back.hidden = !way; see.hidden = !day; see.dataset.day = day ?? ""; shut.hidden = !words;
    toast.classList.toggle("is-off", !words); says.textContent = words; placeSaid = placeOf();
  }
  shut.addEventListener("click", () => { tell(""); });
  see.addEventListener("click", () => { const [room, q = ""] = location.hash.split("?"), sp = new URLSearchParams(q); sp.set("at", see.dataset.day); see.hidden = true; location.hash = `${room}?${sp}`; });

  const held = () => { if (dragged && !dragged.isConnected) dragged = null; return dragged; };
  const busy = () => Boolean(waiting || held() || dialog.open || writing());
  /** The keyboard on the card just moved, on the board it was moved on; one that is not drawn there leaves it on the column or day it went to. */
  function rest({ key, at, to }) {
    if (document.activeElement && document.activeElement !== document.body) return;
    const b = boards()[at] ?? boards()[0], c = [b, ...boards()].map((x) => [...(x?.querySelectorAll("[data-card]") ?? [])].find((el) => el.dataset.card === key)).find(Boolean);
    const slot = c ? null : [...(b?.querySelectorAll("[data-day], .bd-col") ?? [])].find((s) => valueOf(s) === to);
    if (slot) slot.tabIndex = -1;
    const el = c?.querySelector("[data-move]") ?? c?.querySelector(".bd-t") ?? slot;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  /** The page again, as it was kept, each board scrolled to where it was; put off while a hand is on it. */
  async function again(on = null) {
    if (busy()) { owed = on ?? owed ?? {}; return; }
    const focus = on ?? owed ?? {}, now = document.activeElement?.closest?.("[data-card]");
    if (!focus.key && now) Object.assign(focus, { key: now.dataset.card, at: boards().indexOf(boardOf(now)) });
    owed = null;
    let at = [];
    // asked once it has come: a card picked up or a word typed meanwhile is not drawn over
    const drew = await Promise.resolve(redraw(() => { if (busy()) { owed = focus; return false; } at = boards().map((b) => { const c = b.querySelector(".bd-cols"); return c && [c.scrollLeft, c.scrollTop]; }); return true; })).catch(() => false);
    if (!drew) return;
    boards().forEach((b, i) => { const c = b.querySelector(".bd-cols"); if (c && at[i]) [c.scrollLeft, c.scrollTop] = at[i]; });
    if (focus.key) rest(focus);
    stamp = null;
  }
  const settle = () => { if (owed) again(); };

  async function send({ move, title, nth, home, place, at, isUndo }) {
    const id = `${move.kind} ${move.property} ${move.key}`;
    if (nth <= (refused.get(id) ?? 0)) { waiting--; return; }
    const { status, data } = await api("POST", { move: { ...move, today: today() } }).catch(() => ({ status: 0, data: null }));
    waiting--;
    if (status === 200) {
      for (const c of cards(move.key)) c.classList.remove("is-moving");
      const seen = !move.to || !boards().some((b) => b.hasAttribute("data-calendar")) || root.querySelector(`[data-day="${CSS.escape(move.to)}"]`);
      tell(data.said, data.undo, place === placeOf() && !seen ? move.to : null);
    } else {
      // it goes back where it was, and what was asked of it after this is not sent either: it was asked of a card that is not there
      refused.set(id, moves);
      home?.();
      if (status === 401) { tell(""); showSignin(`${title} wasn't moved. Sign in and move it again.`); return; }
      tell(data?.say ?? (status ? `${title} wasn't moved. Try again in a minute.` : `${title} wasn't moved: no connection.`), isUndo && (!status || status >= 500) ? move : null);
    }
    // on another screen by now: that one was fetched for itself, and is looked at again in a minute
    if (!waiting && place === placeOf()) await again({ key: move.key, at, to: status === 200 ? move.to : move.was });
    // the answer was lost and not the move: the page as it now stands says so, and an Undo already done is not offered again
    if (place === placeOf() && (!status || status >= 500) && cards(move.key)[0]?.dataset.was === move.to) tell(isUndo ? `${title} is back where it was. The line dropped, but that was kept.` : `${title} was moved. The line dropped, but that was kept.`);
  }
  const queue = (job) => { waiting++; job.nth = ++moves; job.place = placeOf(); line = line.then(() => send(job)); };

  function put(card, to, slot = null) {
    const b = boardOf(card), { was, title } = card.dataset, list = card.parentElement, next = card.nextElementSibling;
    const there = slot ?? [...b.querySelectorAll("[data-day], .bd-col")].find((s) => valueOf(s) === to);
    // on the page at once; the page is drawn from what was kept as soon as the answer is in
    if (there) there.querySelector(".bd-l").prepend(card);
    card.dataset.was = to;
    card.classList.add("is-moving");
    const home = () => { card.dataset.was = was; card.classList.remove("is-moving"); if (list.isConnected) list.insertBefore(card, next?.parentElement === list ? next : null); };
    queue({ move: { kind: b.dataset.kind, key: card.dataset.card, property: b.dataset.prop, to, was }, title, home, at: boards().indexOf(b) });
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
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener("close", settle);
  // a box typed in and left as it was, or sent
  root.addEventListener("focusout", () => setTimeout(settle, 0));
  root.addEventListener("click", (e) => { const m = e.target.closest?.("[data-move]"); if (m) choose(m.closest("[data-card]")); });
  back.addEventListener("click", () => { const way = undo; if (!way) return; tell("Putting it back."); const card = cards(way.key)[0]; queue({ move: way, title: card?.dataset.title ?? "It", at: card ? boards().indexOf(boardOf(card)) : 0, isUndo: true }); });

  // ── dragged with a mouse ──
  const lit = (slot) => { for (const s of root.querySelectorAll(".is-over")) if (s !== slot) s.classList.remove("is-over"); slot?.classList.add("is-over"); };
  root.addEventListener("dragstart", (e) => {
    const card = e.target.closest?.("[data-card][draggable]");
    if (!card) return;
    dragged = card;
    // told on the card itself, which hears it even if the page was drawn again under it
    card.addEventListener("dragend", dropped, { once: true });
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
  function dropped() {
    dragged?.classList.remove("is-dragged");
    dragged = null; lit(null);
    for (const s of root.querySelectorAll(".is-shut")) s.classList.remove("is-shut");
    settle();
  }

  // ── somebody else's moves ──
  async function look() {
    if (!boards().length || document.hidden || busy()) return;
    if (owed) return again();
    const { status, data } = await api("GET", null, "?stamp=1").catch(() => ({ status: 0 }));
    if (status !== 200 || !data?.stamp) return;
    const was = drawnAt() ?? stamp;
    stamp = data.stamp;
    if (was && was !== data.stamp) await again();
  }
  setInterval(look, EVERY);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
  // what was said about one screen goes when another opens
  addEventListener("hashchange", () => { if (placeSaid !== placeOf()) tell(""); owed = null; dialog.close(); stamp = null; });
}
