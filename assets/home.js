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

// The floating demo button: shown once the hero's own button has scrolled away, and hidden whenever one of the page's
// own demo buttons is on the screen, so there is always one way to book in view and never two.
const float = document.querySelector("[data-float]");
const heroBtn = document.querySelector('[data-cta="hero"]');
const own = [...document.querySelectorAll("main a.btn[data-cta]")];
if (float && heroBtn && "IntersectionObserver" in window) {
  let pastHero = false;
  const seen = new Set();
  const draw = () => { float.hidden = !(pastHero && seen.size === 0); };
  new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting && e.boundingClientRect.top < 0; draw(); }).observe(heroBtn);
  const watch = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); } draw(); });
  for (const b of own) watch.observe(b);
}
