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

// Trying the readout: a visitor says what they still do by hand. Nothing is built here and the page says so. Their
// sentence stays in this browser (sessionStorage), is shown back as where their call starts, and is waiting in the
// application on /book when they get there (assets/book.js). Only the fact that someone tried it is counted.
const tryBox = document.querySelector("[data-try]");
if (tryBox) {
  const $ = (k) => tryBox.querySelector(`[data-try-${k}]`);
  const form = $("form"), input = form?.querySelector("input");
  let words = null;
  try { words = JSON.parse($("words").textContent); } catch (e) { /* the readout stays the illustration */ }
  if (form && input && words) {
    form.hidden = false;
    const replay = (el) => { el.style.animation = "none"; void el.offsetHeight; el.style.animation = ""; };
    const run = (text) => {
      const said = String(text).trim().replace(/\s+/g, " ").slice(0, 160);
      if (!said) { input.focus(); return; }
      try { sessionStorage.setItem("hubricon_pain", said); } catch (e) { /* private mode: the call still starts with it said aloud */ }
      $("say").textContent = said;
      $("k").textContent = "Yours";
      [...$("log").children].forEach((li, i) => {
        li.querySelector(".cs-t").textContent = words.log[i][0];
        li.querySelector(".cs-ok").textContent = words.log[i][1];
        replay(li);
      });
      $("built-k").textContent = words.k;
      $("when").textContent = "";
      $("title").textContent = said;
      tryBox.querySelectorAll("[data-try-rows]").forEach((el) => { el.hidden = true; });
      $("next").hidden = false;
      replay($("built"));
      input.value = "";
      input.placeholder = "Say another";
      track("hero_try", { page: location.pathname });
    };
    form.addEventListener("submit", (e) => { e.preventDefault(); run(input.value); });
    $("eg")?.addEventListener("click", () => run($("eg").textContent));
  }
}

// Sections arrive as they are scrolled to: a short rise, once. Only when this script is running and the visitor has
// not asked for less motion; without either, every section is simply there.
if (document.documentElement.classList.contains("motion") && "IntersectionObserver" in window) {
  const bands = [...document.querySelectorAll("main > section.band > .wrap")].filter((el) => el.getBoundingClientRect().top > innerHeight * 0.9);
  for (const el of bands) el.classList.add("will-rise");
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("has-risen"); io.unobserve(e.target); } }, { rootMargin: "0px 0px -12% 0px" });
  for (const el of bands) io.observe(el);
}
