// Settings' drop folder in the browser (lib/owner_live_page.js draws it, lib/owner_live.js answers): opened, turned on and
// turned off. The key's secret goes from its box to the request and nowhere else: it is not kept in this page, and it is
// typed again if the folder can't be opened.
import { livePanel } from "/lib/owner_live_page.js";

const day = (iso) => {
  const at = new Date(iso), today = new Date(), time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return at.toDateString() === today.toDateString() ? `today at ${time}` : `${at.toLocaleDateString("en-US", { month: "short", day: "numeric" })} at ${time}`;
};

/**
 * api: the app's own. seat() -> true in a setup sitting, where this row is not the reader's. signedOut(), newView(view): the app's.
 * reset(): called whenever anyone signs in or out. This page is not loaded again between two people on one computer, so
 * nothing one of them typed or saw may outlive them, and an answer still on its way to the first is dropped.
 */
export function mountLive({ api, seat, signedOut, newView }) {
  const fresh = () => ({ list: null, open: false, armed: null, drawn: null, said: "", wrong: null, typed: {} });
  let s = fresh();   // drawn: the row last drawn in; said, wrong: what the last press did, kept through a redraw; typed: never the secret
  const box = () => document.querySelector("[data-live-row]");
  function say(t) { s.said = t; const out = document.querySelector("[data-live-said]"); if (out) out.textContent = t; }
  function draw() {
    const el = box();
    // the owner is on another screen: what happened is drawn fresh when they come back
    if (!el) s.drawn = null;
    if (!el || !s.list) return;
    s.armed = null;   // the button is drawn unpressed, so it is
    el.innerHTML = livePanel(s.list, { open: s.open, typed: s.typed, wrong: s.wrong, day });
    el.hidden = false;
    s.drawn = el;
    if (s.said) say(s.said);
  }
  /** One request, or null when the person who made it has signed out since. */
  async function ask(...a) {
    const mine = s, r = await api(...a).catch(() => ({ status: 0, data: {} }));
    if (mine !== s) return null;
    if (r.status === 401) { signedOut(); return null; }
    return r;
  }
  async function load() {
    if (!box() || seat()) return;
    // the page was drawn again under a half-typed form (a phone turned on its side): the row goes back in as it was
    if (s.open && s.drawn && s.drawn !== box() && s.drawn.querySelector("[data-live-form]")) box().replaceWith(s.drawn);
    else if (s.list) draw();
    const r = await ask("GET", null, "?live=1");
    if (!r) return;
    // switched off, or not answering: the row stays hidden, as if it were not there
    if (r.status !== 200 || !r.data.live) { s.list = null; if (box()) box().hidden = true; return; }
    // nothing new: a button being pressed is not swapped for its twin, which would lose the press
    const known = s.drawn === box() && JSON.stringify(s.list) === JSON.stringify(r.data.live.list);
    s.list = r.data.live.list;
    // what is being typed is never drawn over
    if (!known && !(s.open && document.querySelector("[data-live-form]"))) draw();
  }
  /** No answer that says what happened: what is on is asked for again, so the screen never guesses. */
  async function unsure() {
    s.wrong = null; s.open = false; s.said = "I couldn't tell whether that went through. This is what is on now.";
    const r = await ask("GET", null, "?live=1");
    if (!r) return;
    if (r.data?.live) s.list = r.data.live.list; else s.said = "I couldn't tell whether that went through. Open this page again in a minute to see.";
    draw();
  }
  async function on(form) {
    const { secret, ...typed } = Object.fromEntries(new FormData(form)), button = form.querySelector("[type=submit]");
    button.disabled = true; button.textContent = "Opening the folder"; s.typed = typed; s.wrong = null; say("");
    const r = await ask("POST", { live: { do: "on", folder: { ...typed, secret } } });
    if (!r) return;
    if (r.status === 200) {
      Object.assign(s, { open: false, typed: {}, list: r.data.live.list, said: r.data.said });
      draw();
      if (r.data.view) newView(r.data.view);
      return;
    }
    if (r.status !== 422) return unsure();
    s.wrong = { field: r.data.field, say: r.data.say };
    draw();
    document.querySelector(r.data.field ? `#lv-${r.data.field}` : "#lv-secret")?.focus();
  }
  async function off(button) {
    const id = button.dataset.liveOff;
    // its key is gone for good, so the button asks once in place, and the second half of a double click is no answer
    if (s.armed?.id !== id) {
      const armed = s.armed = { id, at: Date.now() };
      button.textContent = "Press again to turn it off";
      setTimeout(() => { if (s.armed === armed) s.armed = null; if (button.isConnected && !button.disabled) button.textContent = "Turn it off"; }, 5000);
      return;
    }
    if (Date.now() - s.armed.at < 500) return;
    s.armed = null; button.disabled = true;
    const r = await ask("POST", { live: { do: "off", id } });
    if (!r) return;
    if (!r.data.live) return unsure();
    s.list = r.data.live.list; s.said = r.data.said ?? r.data.say;
    draw();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-live-open]")) { Object.assign(s, { open: true, said: "", wrong: null }); draw(); document.querySelector("#lv-address")?.focus(); }
    else if (e.target.closest?.("[data-live-close]")) { Object.assign(s, { open: false, said: "", wrong: null, typed: {} }); draw(); }
    else { const b = e.target.closest?.("[data-live-off]"); if (b) off(b); }
  });
  document.addEventListener("submit", (e) => {
    if (!e.target.matches("[data-live-form]")) return;
    e.preventDefault();
    on(e.target);
  });
  return { load, reset() { s = fresh(); box()?.replaceChildren(); } };
}
