// The introduction in the browser (lib/intro.js, docs/build/INTRO.md): it starts a job when its button is pressed, puts
// the owner's cursor where the job begins, and marks a job done when the thing itself has happened, whether or not it was
// started from here. The server keeps each person's place, so a second device opens on the same job.
import { introCard, introStrip } from "/lib/intro_page.js";
import { withDone } from "/lib/intro.js";

const $ = (s) => document.querySelector(s);
/** Where the hand goes for a job, on the page it is done on. */
const START = {
  why: () => $(".ob-built tbody a, .bw-who a"),
  gap: () => $("[data-gap-words]"),
  // on a phone the box is behind the glass in the bar (assets/owner-today.js)
  look: () => { const o = $("[data-search-open]"); if (o?.offsetParent) o.click(); return $("[data-business-search] input"); },
  note: () => { const f = $('form[data-act="add_note"]'), d = f?.closest("details"); if (d) d.open = true; return f?.querySelector("textarea, input") ?? null; },
};
/** The pages each job's line is true on. Anywhere else it is not drawn. */
const WHERE = { why: /^#business\?(.*&)?(tool|build)=/, gap: /^#built$/, look: /^#business(\?|$)/, note: /^#business\?(.*&)?thing=/ };
const AT = "hubricon_intro";   // the job on the go, so a reload in the middle of one keeps its line

export function mountIntro({ api, view, room, draw }) {
  let now = null, begun = false;   // the job on the go, and whether the hand has been put to it
  let pressed = null;   // the name on a list that was pressed last, by its address
  const here = new Set(), unsaved = new Set();   // done on this page; and of those, the ones the server has not taken yet
  try { now = sessionStorage.getItem(AT); } catch { /* private mode */ }
  const start = (key) => { now = key; begun = false; try { key ? sessionStorage.setItem(AT, key) : sessionStorage.removeItem(AT); } catch { /* private mode */ } };
  // what they said opens on what was built from it: the line goes with them there once the job is done, to say what comes next
  const followed = () => now === "gap" && /^#business\?(.*&)?build=/.test(location.hash) && Boolean(view()?.intro?.jobs.find((j) => j.key === "gap")?.done);
  const shown = () => (now && (WHERE[now]?.test(location.hash) || followed()) ? now : null);
  const card = () => introCard(view()?.intro, { seat: view()?.seat });

  /** Only the introduction is drawn again, so nothing typed or open on the page is lost. */
  function redraw() {
    const c = $("[data-intro]"), strip = $("[data-intro-strip]");
    if (c) c.outerHTML = card();
    if (strip) strip.outerHTML = introStrip(view()?.intro, shown());
  }

  async function save(key) {
    unsaved.add(key);
    const { status } = await api({ intro: { did: key } });
    if (status > 0 && status < 500 && status !== 409) unsaved.delete(key);   // a lost one goes again with the next screen
  }

  /** A job was done. */
  function did(key) {
    const v = view(), job = v?.intro?.jobs.find((j) => j.key === key);
    if (!job || job.done) return;
    here.add(key);
    v.intro = withDone(v.intro, key);
    redraw();
    // the page was drawn again under a keyboard: it goes on from the line that says what comes next
    if (document.activeElement === document.body) $("[data-intro-strip]")?.focus({ preventScroll: true });
    save(key);
  }

  /** Before each drawing: a view asked for before a job's save landed must not take the job back. */
  function ready() {
    const v = view();
    if (v?.intro) for (const k of here) if (v.intro.jobs.some((j) => j.key === k && !j.done)) v.intro = withDone(v.intro, k);
  }

  function putHand() {
    const at = shown() && !begun ? START[now]?.() : null;
    if (!at) return;
    begun = true;
    // after the page has been put at its top, as every new screen is
    requestAnimationFrame(() => { if (now !== "why") at.scrollIntoView({ block: "center", behavior: "instant" }); at.focus({ preventScroll: true }); });
  }

  /** After each drawing: what the screen itself shows was done, then the hand put to the job on the go. */
  function drawn() {
    for (const k of [...unsaved]) save(k);
    const at = location.hash, q = new URLSearchParams(at.replace(/^#business\??/, ""));
    if (at.startsWith("#business?")) {
      if (!$("[data-room=business] .ws-empty") && ((q.get("tool") && q.get("selected")) || at === pressed)) did("why");
      // a search that brought something back
      if (q.get("q") && $(".os-list a")) did("look");
    }
    putHand();
  }

  // a name on a list, on Today, in Built or on the list's own screen, that opens a page of its own
  document.addEventListener("click", (e) => { const a = e.target.closest?.("a"); if (a) pressed = a.matches(".ow-named, .ob-built a, .bw-who a") ? a.getAttribute("href") : null; }, true);

  document.addEventListener("click", async (e) => {
    const go = e.target.closest?.("[data-intro-go]");
    if (go) {
      start(go.dataset.introGo);
      // already on the page the job is done on: only the line changes, and what they have typed there stays
      if (go.getAttribute("href") === location.hash) { e.preventDefault(); redraw(); putHand(); }
      else if (go.matches(".ow-action, .ws-btn")) go.textContent = "Opening";   // a big business takes a moment, and a press is answered at once
      return;
    }
    const hide = e.target.closest?.("[data-intro-hide]"), again = e.target.closest?.("[data-intro-again]");
    if (!hide && !again) return;
    const menu = $("[data-menu][open]");
    if (menu) menu.open = false;
    const { status } = await api({ intro: { do: hide ? "hide" : "again" } });
    const v = view();
    if (status === 401 || !v?.intro) return;
    if (status !== 200) {
      const said = $("[data-said]");
      if (said) { said.textContent = "That didn't go through. Try it again."; said.scrollIntoView({ block: "nearest" }); }
      return;
    }
    start(null); here.clear(); unsaved.clear();
    // put away it is only hidden; from the menu it starts from the first job
    v.intro = hide ? { ...v.intro, on: false } : { ...v.intro, on: true, done: 0, finished: false, now: v.intro.jobs[0].key, jobs: v.intro.jobs.map((j) => ({ ...j, done: false })) };
    if (again && room() !== "home") { location.hash = "home"; return; }
    draw();
    scrollTo({ top: 0, behavior: "instant" });
    const h = $(again ? "[data-intro] .in-do a" : ".ow-greeting");
    if (h) { if (hide) h.tabIndex = -1; h.focus({ preventScroll: true }); }
  });

  return { now: shown, ready, did, drawn };
}
