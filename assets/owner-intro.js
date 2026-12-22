// The introduction in the browser (lib/intro.js, docs/build/INTRO.md): it starts a job when its button is pressed, puts
// the owner's cursor where the job begins, and marks a job done when the thing itself has happened, whether or not it was
// started from here. The server keeps each person's place, so a second device opens on the same job.
import { introCard, introStrip } from "/lib/intro_page.js";
import { withDone } from "/lib/intro.js";

const $ = (s) => document.querySelector(s);
/** Where the hand goes for a job, on the page it is done on. The list needs none: any name will do. */
const START = {
  gap: () => $("[data-gap-words]"),
  look: () => $("[data-business-search] input"),
  note: () => { const f = $('form[data-act="add_note"]'), d = f?.closest("details"); if (d) d.open = true; return f?.querySelector("textarea, input") ?? null; },
};

export function mountIntro({ api, view, room, draw }) {
  let now = null, begun = false;   // the job on the go, and whether the hand has been put to it
  let from = null;   // the address of the screen before this one

  /** Only the introduction is drawn again, so nothing typed or open on the page is lost. */
  function redraw() {
    const i = view()?.intro, card = $("[data-intro]"), strip = $("[data-intro-strip]");
    if (card) card.outerHTML = introCard(i, { staff: Boolean(view()?.seat?.map) });
    if (strip) strip.outerHTML = introStrip(i, now);
  }

  /** A job was done. Said to the server once; if that is lost, the job is simply still there next time. */
  function did(key) {
    const v = view(), job = v?.intro?.jobs.find((j) => j.key === key);
    if (!job || job.done) return;
    v.intro = withDone(v.intro, key);
    redraw();
    api({ intro: { did: key } });
  }

  /** After each drawing: what the screen itself shows was done, then the hand put to the job on the go. */
  function drawn() {
    const here = location.hash, q = new URLSearchParams(here.replace(/^#business\??/, "")), onMap = here.startsWith("#business?");
    const list = from !== null && from !== here && (/^(#home|#built)?$/.test(from) || /[?&]tool=/.test(from));
    if (onMap && !$("[data-room=business] .ws-empty") && ((q.get("tool") && q.get("selected")) || (list && q.get("thing") && q.get("key")))) did("why");
    // a search that brought something back
    if (onMap && q.get("q") && $(".os-list a")) did("look");
    from = here;
    if (!now || begun || room() === "home") return;
    const at = START[now]?.();
    if (!at) return;
    begun = true;
    // after the page has been put at its top, as every new screen is
    requestAnimationFrame(() => { at.scrollIntoView({ block: "center", behavior: "instant" }); at.focus({ preventScroll: true }); });
  }

  document.addEventListener("click", async (e) => {
    const go = e.target.closest?.("[data-intro-go]");
    if (go) {
      now = go.dataset.introGo; begun = false;
      // already on the page the job is done on: nothing will change the address, so it is drawn here
      if (go.getAttribute("href") === location.hash) { e.preventDefault(); draw(); }
      else if (go.matches(".ow-action, .ws-btn")) go.textContent = "Opening";   // a big business takes a moment, and a press is answered at once
      return;
    }
    const hide = e.target.closest?.("[data-intro-hide]"), again = e.target.closest?.("[data-intro-again]");
    if (!hide && !again) return;
    const v = view(), was = v.intro;
    now = null;
    // put away it is only hidden; from the menu it starts from the first job
    v.intro = hide ? { ...was, on: false } : { ...was, on: true, done: 0, finished: false, now: was.jobs[0].key, jobs: was.jobs.map((j) => ({ ...j, done: false })) };
    const menu = $("[data-menu][open]");
    if (menu) menu.open = false;
    if (again && room() !== "home") location.hash = "home"; else draw();
    const { status } = await api({ intro: { do: hide ? "hide" : "again" } });
    if (status !== 200 && hide && view() === v) { v.intro = was; draw(); }
  });

  return { now: () => now, did, drawn };
}
