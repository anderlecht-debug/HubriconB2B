/**
 * Watching a file go through, on the page (docs/build/TOGETHER.md): the stages the server tells as it does them
 * (lib/watched.js), drawn as they arrive by lib/passage_page.js, and the finished picture left standing where the file
 * was sent. Nothing here waits, times or makes up a stage: what is on the page is what the server said last.
 *
 *   stagesIn(res, on)           the lines of an answer still being given: on(event) for each, then { status, data }
 *   watching(name)              -> { on, stand(moved, { open }), stop() }, one file's picture under the line that says what was read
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

export function watching(name) {
  let rec = { name };
  const put = (html) => {
    const said = document.querySelector("[data-said]"), old = document.querySelector("[data-passing]");
    if (old) old.outerHTML = html; // under Today's greeting, or over a new client's steps: as wide as the page, since it is what they are there to see
    else (said?.closest(".ow-home > .ow-head") ?? document.querySelector(".ow-setup > .ow-setup-grid")?.previousElementSibling ?? said)?.insertAdjacentHTML("afterend", html);
  };
  return {
    on(x) {
      // told first, and again when a save by someone else had this one worked out afresh
      const { stage, ...is } = x;
      rec = stage === "start" ? { name: is.name ?? name } : { ...rec, kind: is.kind, first: is.first, ...(is.began == null ? {} : { began: is.began }), [stage]: is };
      put(passing(rec));
    },
    stand(moved, { open = true } = {}) { if (moved) put(passing(moved, { done: moved.at, open })); else this.stop(); },
    stop() { document.querySelector("[data-passing]")?.remove(); },
  };
}
