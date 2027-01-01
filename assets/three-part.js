/**
 * The three-part frame in the browser (lib/three_part.js): on a phone the thing opens over the list and Back returns to
 * the row it was opened from, with the list where it was left.
 *
 *   openThing(frame, from)   shows the right part. from: the row pressed, which Back returns to
 *   mountThreePart(onBack)   listens for Back, once
 */
const PHONE = "(max-width: 899px)";
export const onPhone = () => matchMedia(PHONE).matches;
let left = null;

export function openThing(frame, from = null) {
  const tp = frame?.querySelector(".tp");
  if (!tp) return;
  if (onPhone() && !tp.classList.contains("is-open")) left = { y: scrollY, id: from?.id ?? null };
  tp.classList.add("is-open");
  const right = tp.querySelector("[data-tp-right]");
  if (right) right.scrollTop = 0;
  if (!onPhone()) return;
  scrollTo({ top: 0, behavior: "instant" });
  tp.querySelector("[data-tp-title]")?.focus({ preventScroll: true });
}
export function closeThing(frame) {
  const tp = frame?.querySelector(".tp");
  if (!tp?.classList.contains("is-open")) return;
  tp.classList.remove("is-open");
  if (!onPhone()) return;
  scrollTo({ top: left?.y ?? 0, behavior: "instant" });
  if (left?.id) document.getElementById(left.id)?.focus({ preventScroll: true });
}
export function mountThreePart(onBack = () => {}) {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-tp-back]");
    if (!b) return;
    const frame = b.closest("[data-tp]");
    closeThing(frame);
    onBack(frame);
  });
}
