/**
 * Watching a file go through, on the page (docs/build/TOGETHER.md): the stages the server tells as it does them
 * (lib/watched.js), drawn as they arrive by lib/passage_page.js, and the finished picture left standing where the file
 * was sent. Nothing here waits, times or makes up a stage: what is on the page is what the server said last.
 *
 *   stagesIn(res, on)           the lines of an answer still being given: on(event) for each, then { status, data }
 *   heardAgain(ask, { reached, wait, tell })   the answer to a file whose connection dropped: asked for until it is known. ask() looks up what
 *                               the server has of it (lib/arrived.js); reached: had the server said anything of the file; wait(ms)
 *   watching(name)              -> { on, stand(moved, { open }), reached(), stop() }, one file's picture under the line that says what was read
 *   keepPicture(draw)           draws the page again at another width with that picture still on it
 */
import { passing } from "../lib/passage_page.js";

export const isWatched = (res) => (res.headers.get("content-type") ?? "").startsWith("application/x-ndjson");

export async function stagesIn(res, on) {
  let held = "", end = { status: 0, data: {} };
  const words = new TextDecoder(), take = (line) => {
    if (!line.trim()) return;
    const x = JSON.parse(line);
    if (x.done) end = { status: x.done.status, data: x.done.body }; else on?.(x);
  };
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    held += done ? words.decode() : words.decode(value, { stream: true });
    const lines = held.split("\n");
    held = lines.pop();
    lines.forEach(take);
    if (done) { take(held); return end; }
  }
}

/** How long a file may still be going through on the server, and how long one is looked for that it never spoke of (seconds). */
const LONGEST = 130, UNSEEN = 20, EACH = 2;
const NOT_HERE = "The connection dropped and I can't find that file here. Send it again. If it does turn up, no line counts twice.";
const CANT_TELL = "The connection is down, so I can't tell yet whether your file arrived. When you are back online, open this page again to see.";
export async function heardAgain(ask, { reached = false, wait = (ms) => new Promise((go) => setTimeout(go, ms)), tell = () => {} } = {}) {
  let saved = null, up = 0;
  tell("The connection dropped. Checking whether your file arrived.");
  for (let s = 0; s < LONGEST && (reached || saved || up < UNSEEN); s += EACH) {
    const r = await ask();
    if (r.status === 401 || r.data?.arrived === "done") return r;
    if (r.status === 200) up += EACH;
    if (r.data?.arrived === "saved") { if (!saved) tell("Your file arrived and its lines are saved. Working out what changed."); saved = r; }
    await wait(EACH * 1000);
  }
  return saved ?? { status: 0, data: { say: up ? NOT_HERE : CANT_TELL } };
}

const put = (html) => {
  const said = document.querySelector("[data-said]"), old = document.querySelector("[data-passing]");
  if (old) old.outerHTML = html; // under Today's greeting, or over a new client's steps: as wide as the page, since it is what they are there to see
  else (document.querySelector("[data-bills-read]") ?? said?.closest(".ow-home > .ow-head") ?? document.querySelector(".ow-setup > .ow-setup-grid")?.previousElementSibling ?? said)?.insertAdjacentHTML("afterend", html);
};
/** Draws the page again at another width with the file's picture still on it: only the owner puts it away. */
export function keepPicture(draw) {
  const html = document.querySelector("[data-passing]")?.outerHTML, said = () => document.querySelector("[data-said]"), words = said()?.textContent;
  draw();
  if (words && said() && !said().textContent) said().textContent = words;
  if (html) put(html);
}
export function watching(name) {
  let rec = { name };
  return {
    on(x) {
      // told first, and again when a save by someone else had this one worked out afresh
      const { stage, ...is } = x;
      rec = stage === "start" ? { name: is.name ?? name } : { ...rec, kind: is.kind, first: is.first, ...(is.began == null ? {} : { began: is.began }), [stage]: is };
      if (is.ai_words) rec.ai_words = is.ai_words;
      put(passing(rec));
    },
    stand(moved, { open = true } = {}) { if (moved) put(passing(moved, { done: moved.at, open })); else this.stop(); },
    /** Had the server said anything of this file yet? */
    reached: () => Object.keys(rec).length > 1,
    stop() { document.querySelector("[data-passing]")?.remove(); },
  };
}
