// Every public page's behaviour. Everything visible is already in the HTML; this file opens the phone menu,
// plays each section once as it scrolls in, keeps where a visitor first came from for the booking, and counts
// what a visitor reaches for (the button, a question) with the site's own analytics.
"use strict";
window.__hubriconMotion = true;

const root = document.documentElement;
const motion = root.classList.contains("motion");
const calm = root.classList.contains("calm");   // asked for less motion: a dissolve, nothing else

window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
export const track = (name, data) => { try { window.va("event", { name, data }); } catch (e) {} };

/* -- Where a visitor first came from, kept for the booking --------------------------------
   The spec's gate out of phase 2 is booked calls from published content, so every film, clip
   and post links here with ?src=<code> (yt-f02, li-v01, …). The first source a browser arrives
   with is kept for SOURCE_DAYS and rides the booking (/book sends it with the application), so a call can be traced to the piece that earned it. Without a
   src, a utm_source (with its campaign) or another site's referral stands in. Only the code is
   kept: never a person, never a whole address. Storage key and shape are the contract /book
   reads: localStorage "hubricon_src" = {"code": "...", "at": "<ISO date>"}. */
export const SOURCE_KEY = "hubricon_src";
export const SOURCE_DAYS = 90;
export const SOURCE_OK = /^[a-z0-9][a-z0-9._-]{0,47}$/;
export function sourceFrom(search, referrer, ownHost) {
  const clean = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[^a-z0-9]+/, "").slice(0, 48);
  const p = new URLSearchParams(search || "");
  const src = clean(p.get("src"));
  if (src && SOURCE_OK.test(src)) return src;
  const utm = clean([p.get("utm_source"), p.get("utm_campaign") || p.get("utm_content")].filter(Boolean).join("."));
  if (utm && SOURCE_OK.test(utm) && !utm.startsWith("hubricon")) return utm;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    if (host && host !== ownHost && !host.endsWith("." + ownHost)) { const r = clean(`ref.${host}`); if (SOURCE_OK.test(r)) return r; }
  } catch (e) {}
  return "";
}
export function sourceCode() {
  try {
    const kept = JSON.parse(localStorage.getItem(SOURCE_KEY) || "null");
    if (kept && SOURCE_OK.test(kept.code) && (Date.now() - Date.parse(kept.at)) / 864e5 <= SOURCE_DAYS) return kept.code;
  } catch (e) {}
  return "";
}
try {
  if (!sourceCode()) {
    const code = sourceFrom(location.search, document.referrer, location.hostname.replace(/^www\./, ""));
    if (code) localStorage.setItem(SOURCE_KEY, JSON.stringify({ code, at: new Date().toISOString() }));
  }
} catch (e) {}

/* -- The nav ---------------------------------------------------------------------- */
const nav = document.querySelector("[data-nav]");
if (nav) {
  const button = nav.querySelector(".nav-menu");
  const setOpen = (open) => {
    nav.classList.toggle("open", open);
    button?.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("nav-locked", open);
  };
  button?.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
  nav.querySelector(".nav-sheet")?.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  matchMedia("(min-width: 1001px)").addEventListener?.("change", (e) => { if (e.matches) setOpen(false); });

  // A panel opened by hover stays open while the pointer rests on it, so after a click
  // (often a link on this same page) it is put away until the pointer leaves.
  const putAway = () => {
    nav.classList.add("fly-off");
    if (document.activeElement && nav.contains(document.activeElement)) document.activeElement.blur();
  };
  nav.querySelectorAll(".nav-fly a, .nav-tabs > a").forEach((a) => a.addEventListener("click", putAway));
  nav.querySelectorAll(".nav-group").forEach((g) => g.addEventListener("pointerleave", () => nav.classList.remove("fly-off")));
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (nav.classList.contains("open")) { setOpen(false); button?.focus(); }
    else if (nav.contains(document.activeElement)) putAway();
  });

  const scrolled = () => nav.classList.toggle("scrolled", scrollY > 4);
  addEventListener("scroll", scrolled, { passive: true });
  scrolled();
}

/* -- Motion: everything plays once as it arrives, then stays still ------------------- */
// docs/history/HUBRICON_SPEC.md, the Monte Carlo's contract, held for everything that moves: before it
// plays, an element shows its finished still frame, never a blank box. So an element is put
// back to its start (.armed) only while it is still below the screen, within a screen of
// it, and plays as it arrives. What is on screen at load, or what a visitor jumps past,
// stays as it is. The one exception is the hero's chart (data-play="load"), which the
// stylesheet holds at its start from the first paint and which draws as the page opens.
const ms = (name, fallback) => {
  const v = getComputedStyle(root).getPropertyValue(name).trim();
  return v.endsWith("ms") ? parseFloat(v) : v.endsWith("s") ? parseFloat(v) * 1000 : fallback;
};
const DIGITS = /\d[\d,]*/;
function countUp(el, final) {
  const m = final.match(DIGITS);
  if (!m) return;
  const target = Number(m[0].replace(/,/g, ""));
  const show = (v) => { el.textContent = final.replace(m[0], Math.round(v).toLocaleString("en-US")); };
  const t0 = performance.now(), dur = 1600;
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    show(target * (1 - Math.pow(1 - p, 4)));
    if (p < 1) requestAnimationFrame(tick); else el.textContent = final;
  };
  requestAnimationFrame(tick);
}
if (motion || calm) {
  const chartMs = ms("--mc-draw-ms", 2000) + ms("--mc-band-ms", 400) + 1200;   // draw, band, the paths settling
  const playChart = (el) => {
    el.classList.add("playing");
    el.classList.remove("armed");
    setTimeout(() => { el.classList.add("played"); el.classList.remove("playing"); }, chartMs);
  };
  const arm = (el) => {
    if (el.classList.contains("armed")) return;
    if (calm && !el.hasAttribute("data-reveal")) return;   // charts and numbers keep their finished frame
    el.classList.add("armed");
    if (motion && el.hasAttribute("data-count")) {
      el.dataset.final = el.textContent;
      el.setAttribute("aria-label", el.textContent);
      el.textContent = el.textContent.replace(DIGITS, "0");
    }
  };
  const play = (el) => {
    if (!el.classList.contains("armed")) return;          // never put back: it is already its still frame
    if (motion && el.hasAttribute("data-play")) return playChart(el);
    el.classList.remove("armed");
    if (el.hasAttribute("data-reveal")) el.classList.add("in");
    if (motion && el.hasAttribute("data-count")) countUp(el, el.dataset.final);
  };
  const arriving = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      arriving.unobserve(e.target); nearing.unobserve(e.target);
      play(e.target);
    }
  }, { rootMargin: "0px 0px -6% 0px" });
  const nearing = new IntersectionObserver((entries) => {
    for (const e of entries) {
      // Within a screen of arriving, and still wholly below it: safe to put back to its start.
      if (e.isIntersecting && e.boundingClientRect.top > innerHeight) { arm(e.target); nearing.unobserve(e.target); }
    }
  }, { rootMargin: "0px 0px 100% 0px" });
  if (motion) for (const el of document.querySelectorAll('[data-play="load"]')) playChart(el);
  for (const el of document.querySelectorAll('[data-play]:not([data-play="load"]), [data-reveal], [data-count]')) {
    nearing.observe(el);
    arriving.observe(el);
  }
}

/* -- What a visitor reaches for, on every page ------------------------------------------- */
{
  const headline = document.documentElement.getAttribute("data-headline") || null;
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest?.("[data-cta]");
    if (a) track("cta_click", { section: a.dataset.cta || "", page: location.pathname, src: sourceCode() || "direct", ...(headline ? { h: headline } : {}) });
  });
  document.querySelectorAll("details[data-q]").forEach((d) => {
    d.addEventListener("toggle", () => { if (d.open) track("faq_open", { q: d.dataset.q, page: location.pathname }); });
  });
}
