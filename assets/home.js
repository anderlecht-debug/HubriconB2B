// The home page's one piece of arithmetic (scripts/pages-v2.mjs homeCost): what a visitor's current setup costs a year,
// from three figures of their own. Done here, in their browser; nothing is sent but the fact that someone used it.
import { track } from "./site.js";

const box = document.querySelector("[data-calc]");
if (box) {
  const usd = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
  const num = (name) => { const v = Number(box.querySelector(`[name="${name}"]`)?.value); return Number.isFinite(v) && v > 0 ? v : 0; };
  let told = false;
  const draw = () => {
    const year = num("software") * 12 + num("hours") * 52 * num("rate");
    box.querySelector("[data-calc-year]").textContent = usd(year);
    box.querySelector("[data-calc-month]").textContent = usd(year / 12);
  };
  box.addEventListener("input", () => {
    draw();
    const note = box.querySelector("[data-calc-note]");
    if (note) note.textContent = "Your figures. Nothing is sent.";
    if (!told) { told = true; track("cost_calc", { page: location.pathname }); }
  });
  box.querySelector("form")?.addEventListener("submit", (e) => e.preventDefault());
}
