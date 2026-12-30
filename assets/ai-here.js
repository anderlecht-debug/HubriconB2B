/**
 * Watching for the owner's own AI (docs/build/TOGETHER.md; lib/ai_here.js): while the page is in front of them and an AI of theirs is
 * connected, the server is asked every few seconds what it did last and what waits. The "Your LLM" button in the bar carries
 * a mark and how many things are new, and the panel it opens says what they are: nothing on the page moves by itself. Quicker while their AI is at work, slow when it is not, never while
 * the page is hidden, and not at all for an owner with no AI.
 *
 *   mountAiHere({ api, view, arrived })   api("GET", null, "?ai=1"); view(): the app's view; arrived(): Today is asked for again where it is on show
 */
import { arrivedLine } from "../lib/ai_here.js";

const WORKING = 4000, RESTING = 10000, IDLE = 20000, LATELY = 180, A_DAY = 86400;

export function mountAiHere({ api, view, arrived }) {
  let known = null, words = [], came = [], last = null, seen = null, timer = 0, asking = false, first = true;
  const opened = performance.now();
  const mine = () => { const v = view(); return Boolean(v && v.state !== "setup" && !v.seat && v.yours?.ai?.on); };
  const put = (pressed = false) => {
    // on the screen of the very list that came, or the one it is changed on first, the list says it all: the strip would only say it twice
    let at = location.hash; try { at = decodeURIComponent(at); } catch { /* an address cut short is read as it is */ }
    const here = came.filter((c) => !new RegExp(`ai:${c.id}(?![\\w-])`).test(at));
    const html = came.length && !here.length ? "" : arrivedLine({ last: seen, ago: seen?.ago ?? null, came: here, ai_words: words });
    // the button says it in a mark that takes no room, and the panel it opens holds the words. An open panel is left as it is until it is closed
    const button = document.querySelector("[data-llm].is-on"), panel = document.querySelector("[data-mcp-dialog]"), n = html ? here.length : 0;
    if (button) { if (n) button.dataset.waits = String(n); else delete button.dataset.waits; button.classList.toggle("is-busy", Boolean(seen && seen.ago < 60)); const said = button.querySelector("[data-ai-said]") ?? button.appendChild(Object.assign(document.createElement("span"), { className: "sr-only" })); said.setAttribute("data-ai-said", ""); said.setAttribute("role", "status"); const text = n ? `, ${n} new to look at` : ""; if (said.textContent !== text) said.textContent = text; }
    if (!panel || (panel.open && !pressed)) return;
    panel.querySelector("[data-ai-here]")?.remove(); if (html) panel.querySelector(".ask-head")?.insertAdjacentHTML("afterend", html);
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-ai-here] a")) return document.querySelector("[data-mcp-dialog]")?.close();
  });
  document.addEventListener("llm-panel", () => put(true));   // the panel was just drawn (assets/your-llm.js)
  const next = (ms) => { clearTimeout(timer); timer = setTimeout(look, ms); };
  async function look() {
    if (asking) return;
    if (document.hidden || !mine()) return next(IDLE);
    asking = true;
    const { status, data } = await api("GET", null, "?ai=1").catch(() => ({ status: 0, data: {} }));
    asking = false;
    if (status !== 200 || !data.ai?.on) return next(IDLE);
    const { waits, last: l } = data.ai, ids = new Set(waits.map((w) => w.id)), ago = l ? Math.max(0, (Date.parse(data.at) - Date.parse(l.at)) / 1000) : Infinity;
    // what was there before the page was opened is no news. What came since is, even where it beat the first look
    const since = (at) => (Date.parse(data.at) - Date.parse(at)) / 1000 < (performance.now() - opened) / 1000;
    const fresh = waits.filter((w) => (known ? !known.has(w.id) : w.at && since(w.at))), did = l && (known ? l.at !== last : since(l.at));
    known = ids; words = data.ai.ai_words ?? []; last = l?.at ?? null;
    came = [...fresh, ...came.filter((c) => ids.has(c.id))].slice(0, 3);
    if (did || (seen && ago < LATELY)) seen = { ...l, ago }; else if (!came.length) seen = null;
    if (fresh.length) await arrived();
    put();
    // one just connected has asked nothing yet, and its first call is the one they are waiting to see
    next(ago < LATELY ? WORKING : !l || ago < A_DAY ? RESTING : IDLE);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) next(0); });
  // a screen drawn again takes the strip with it, so it is put back
  return { drawn() { if (first && mine()) { first = false; next(1500); } if (came.length || seen) put(true); }, soon: () => next(0) };
}
