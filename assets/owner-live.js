// Settings' drop folder in the browser (lib/owner_live_page.js draws it, lib/owner_live.js answers): opened, turned on and
// turned off. The key's secret goes from its box to the request and nowhere else: it is not kept in this page, and it is
// typed again if the folder can't be opened.
import { livePanel } from "/lib/owner_live_page.js";

const day = (iso) => {
  const at = new Date(iso), today = new Date(), time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return at.toDateString() === today.toDateString() ? `today at ${time}` : `${at.toLocaleDateString("en-US", { month: "short", day: "numeric" })} at ${time}`;
};

/** api: the app's own. seat() -> true in a setup sitting, where this row is not the reader's. signedOut(), newView(view): the app's. */
export function mountLive({ api, seat, signedOut, newView }) {
  let list = null, open = false, armed = null, drawn = null, told = "";   // drawn: the row last drawn in; told: what the last press did, kept through a redraw
  const box = () => document.querySelector("[data-live-row]");
  const say = (t) => { told = t; const out = document.querySelector("[data-live-said]"); if (out) out.textContent = t; };
  function draw({ typed, wrong } = {}) {
    const el = box();
    if (!el || !list) return;
    el.innerHTML = livePanel(list, { open, typed, wrong, day });
    el.hidden = false;
    drawn = el;
    if (told) say(told);
  }
  async function load() {
    if (!box() || seat()) return;
    // the page was drawn again under a half-typed form (a phone turned on its side): the row goes back in as it was
    if (open && drawn && drawn !== box() && drawn.querySelector("[data-live-form]")) box().replaceWith(drawn);
    else if (list) draw();
    const { status, data } = await api("GET", null, "?live=1");
    // switched off, or not answering: the row stays hidden, as if it were not there
    if (status !== 200 || !data.live) { list = null; if (box()) box().hidden = true; return; }
    // what is being typed is never drawn over
    const typing = open && document.querySelector("[data-live-form]");
    list = data.live.list;
    if (!typing) draw();
  }
  async function on(form) {
    const typed = Object.fromEntries(new FormData(form)), button = form.querySelector("[type=submit]"), was = button.textContent;
    button.disabled = true; button.textContent = "Opening the folder"; say("");
    const { status, data } = await api("POST", { live: { do: "on", folder: typed } }).catch(() => ({ status: 0, data: {} }));
    if (status === 401) return signedOut();
    if (status === 200) {
      open = false; list = data.live.list;
      say(data.said);
      if (data.view) newView(data.view); else draw();
      return;
    }
    button.disabled = false; button.textContent = was;
    draw({ typed, wrong: { field: data.field, say: data.say ?? "That didn't go through. Nothing was kept. Try it again." } });
    document.querySelector(data.field ? `#lv-${data.field}` : "#lv-secret")?.focus();
  }
  async function off(button) {
    const id = button.dataset.liveOff;
    // its key is gone for good, so the button asks once in place, as removing a passkey does
    if (armed !== id) {
      armed = id; button.textContent = "Press again to turn it off";
      setTimeout(() => { if (armed === id) armed = null; if (button.isConnected && !button.disabled) button.textContent = "Turn it off"; }, 5000);
      return;
    }
    armed = null; button.disabled = true;
    const { status, data } = await api("POST", { live: { do: "off", id } }).catch(() => ({ status: 0, data: {} }));
    if (status === 401) return signedOut();
    if (data.live) { list = data.live.list; draw(); } else { button.disabled = false; button.textContent = "Turn it off"; }
    say(data.said ?? data.say ?? "That didn't go through. It is still on. Try it again.");
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-live-open]")) { open = true; told = ""; draw(); document.querySelector("#lv-address")?.focus(); }
    else if (e.target.closest?.("[data-live-close]")) { open = false; told = ""; draw(); }
    else { const b = e.target.closest?.("[data-live-off]"); if (b) off(b); }
  });
  document.addEventListener("submit", (e) => {
    if (!e.target.matches("[data-live-form]")) return;
    e.preventDefault();
    on(e.target);
  });
  return { load };
}
