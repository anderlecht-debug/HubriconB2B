// The shell every public page shares, built once so no page hand-copies it
// (scripts/build-pages.mjs bakes these in between <!-- build:NAME --> markers):
//
//   head-shell   the tab title, the icons and the fonts: the same on every page
//   nav          the announcement bar (blue), then the header (near-black): logo, tabs, Sign in, Book a demo
//   foot         the footer (white, across the page): the year, sign in, the tagline, the live links
//
// The overhaul of 2026-12-15 (the founder's "Hubricon.com: full public-site overhaul", CLAUDE.md): one offer, the AI
// forward-deployed engineer; the tab says "Hubricon.com" and nothing else; no dash, no other company's name and no
// person's name on a public page; "we" and "our team". The tonal stack runs dark to light so the eye lands on the
// content: a saturated blue bar, a near-black header, then the grey page. Blue is the one accent: the button, the key
// word of a headline, the guarantee. scripts/site-rules.test.mjs holds all of it on every served page.
import { readFileSync } from "node:fs";
import { MARK_D } from "./brand-marks.mjs";

const root = new URL("../", import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const usd = (v) => `$${Math.round(v).toLocaleString("en-US")}`;

/** The tab title of every page: the name, and nothing else. The pitch lives in the description tags. */
export const TITLE = "Hubricon.com";
/** The mark: four roads (scripts/brand.mjs), black or white as its parent sets. */
export const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${MARK_D}" fill="currentColor"/></svg>`;
export const ARROW = '<span class="arrow" aria-hidden="true">→</span>';
/** The logo as the header and the footer set it: the mark in the accent, the name in heavy type beside it. */
export const logo = (cls) => `<a class="${cls}" href="/" aria-label="Hubricon, home">${MARK}<span>Hubricon</span></a>`;

/** The one button, everywhere: "Book a demo" to /book, Hubricon's own booking page (never a third-party calendar). */
export const CALL = { label: "Book a demo", href: "/book" };
/** Where a client signs in: the owner app's magic link. */
export const SIGN_IN = "/app";
/** The tabs: only pages that sell or support the one offer. */
export const TABS = [["Platform", "/platform"], ["Hubris", "/hubris"], ["How it works", "/how-it-works"], ["The offer", "/offer"]];
/** The offer in three steps: the menu's and the footer's first column. There is no menu of problems we fix: the
 *  engineer builds what each business says it is missing (docs/foundation/COMPANY.md). */
export const FIXES = [["You name the gaps", "/#featured"], ["It ties in", "/hubris"], ["It builds", "/how-it-works"]];
/** The footer's links, each a page that exists (scripts/site-rules.test.mjs follows every one). */
export const FOOT = [
  ["How it starts", FIXES],
  ["Hubricon", [["Platform", "/platform"], ["Hubris", "/hubris"], ["How it works", "/how-it-works"], ["Who we serve", "/who-we-serve"], ["The offer", "/offer"], ["Careers", "/careers"], [CALL.label, CALL.href]]],
  ["Legal", [["Terms", "/terms"], ["Privacy", "/privacy"], ["Your data", "/your-data"], ["Sign in", SIGN_IN]]],
];
/** The footer's line: the offer in seven words. */
export const TAGLINE = "An AI engineer inside your business, building what it needs.";

/** The announcement bar's hook, and the way in. No price: it comes at the end of the demo (2026-12-21). */
export function barLine(offer = json("data/offer.json")) {
  return "Tell us what your business is missing. We'll show you what we would build.";
}

/* The motion switch, first thing in the body: .motion only when scripts run and the visitor hasn't asked for less of
   it; if /assets/site.js never arrives, it comes off and every section is simply there. */
const SWITCH = `<script>
(function (d) {
  d.classList.add("js");
  try {
    if (!("IntersectionObserver" in window)) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { d.classList.add("calm"); return; }
    d.classList.add("motion");
    setTimeout(function () { if (!window.__hubriconMotion) d.classList.remove("motion"); }, 3000);
  } catch (e) {}
})(document.documentElement);
</script>`;

/** What every page's <head> shares after its own description tags: the icons, the theme colour and the fonts. */
export function headShell() {
  return `
<meta name="theme-color" content="#0b5fff">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600;14..32,800&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/assets/hubricon.css">
`;
}

/** The bar and the header. `funnel` is the booking pages' quieter header: the logo and nothing to click away to. */
export function nav({ funnel = false, offer = json("data/offer.json") } = {}) {
  const bar = `
<a class="topbar" href="${CALL.href}" data-cta="bar"><span class="topbar-t">${esc(barLine(offer))}</span> <span class="topbar-go"><span class="topbar-label">${esc(CALL.label)}</span> ${ARROW}</span></a>`;
  if (funnel) {
    return `${bar.replace(`<a class="topbar" href="${CALL.href}" data-cta="bar">`, '<div class="topbar">').replace(` <span class="topbar-go"><span class="topbar-label">${esc(CALL.label)}</span> ${ARROW}</span></a>`, "</div>")}
<header class="nav nav-funnel night" data-nav>
${SWITCH}
  <div class="nav-in">
    ${logo("nav-mark")}
    <div class="nav-end"><a class="nav-sign" href="/how-it-works">How it works</a></div>
  </div>
</header>
`;
  }
  return `${bar}
<header class="nav night" data-nav>
${SWITCH}
  <div class="nav-in">
    ${logo("nav-mark")}
    <nav class="nav-tabs" aria-label="Main">
      ${TABS.map(([t, h]) => `<a class="nav-tab" href="${h}">${esc(t)}</a>`).join("\n      ")}
    </nav>
    <div class="nav-end">
      <a class="nav-sign" href="${SIGN_IN}">Sign in</a>
      <a class="btn btn-nav" href="${CALL.href}" data-cta="nav">${CALL.label} ${ARROW}</a>
      <button class="nav-menu" type="button" aria-expanded="false" aria-controls="nav-sheet" aria-label="Menu"><span></span><span></span></button>
    </div>
  </div>
  <div class="nav-sheet" id="nav-sheet">
    <div class="sheet-in">
      <div class="sheet-group"><p class="sheet-k">How it starts</p>${FIXES.map(([t, h]) => `<a class="sheet-big" href="${h}">${esc(t)}</a>`).join("")}</div>
      <div class="sheet-group"><p class="sheet-k">Hubricon</p>${TABS.map(([t, h]) => `<a class="sheet-mid" href="${h}">${esc(t)}</a>`).join("")}</div>
      <div class="sheet-group"><a class="btn btn-lg" href="${CALL.href}" data-cta="sheet">${CALL.label} ${ARROW}</a><a class="sheet-mid" href="${SIGN_IN}">Sign in</a></div>
    </div>
  </div>
</header>
`;
}

/** The footer: white, set across the page. On the left the year, what the screens are, a way to sign in and the line
 *  that sells the offer, each on its own row between hairlines; the live links in four columns beside it. */
export function foot() {
  const col = ([k, links]) => `<div class="foot-col"><p class="foot-k">${esc(k)}</p>${links.map(([t, h]) => `<a href="${h}">${esc(t)}</a>`).join("")}</div>`;
  return `
<footer class="site-foot night">
  <div class="foot-wrap">
    <div class="foot-brand">
      <p class="foot-legal">© 2026 Hubricon.<br>The screens on this site are illustrations of the product.</p>
      <a class="foot-row" href="${SIGN_IN}">Sign in <span aria-hidden="true">↗</span></a>
      <p class="foot-row foot-motto">${esc(TAGLINE)}</p>
      <a class="foot-pill" href="${CALL.href}">${esc(CALL.label)}</a>
    </div>
    <div class="foot-cols">
      ${FOOT.map(col).join("\n      ")}
    </div>
  </div>
</footer>
`;
}

/** Every shared block. */
export function siteBlocks() {
  return { "head-shell": headShell(), nav: nav(), "nav-funnel": nav({ funnel: true }), foot: foot() };
}

/* ---- What several pages show (BRAND.md v13) ---------------------------------------------------------------------- */
/** A looping reel of footage (assets/broll/). Muted, inline, and only played when it is on the screen and motion is
 *  welcome (assets/enterprise.js); the poster stands in otherwise. */
export const reel = (name, alt, cls = "") =>
  `<video class="x-reel${cls ? ` ${cls}` : ""}" data-reel muted loop playsinline preload="none" poster="/assets/broll/${name}.jpg" aria-label="${esc(alt)}"><source src="/assets/broll/${name}.mp4" type="video/mp4"></video>`;
/** What every film of the product says under it: it is the signed-in product itself, filmed on a company we invented
 *  (scripts/broll/clips.mjs, on scripts/broll/shop.mjs), never a customer's screen. */
export const APP_NOTE = "The signed-in product, filmed on an invented company. Not a customer of ours.";
/** The four films of it, and what each shows, for somebody who hears the page. The same four the demo plays. */
export const FILMS = {
  "app-files": "A shop's spreadsheets dropped in together, and the map of the business they make.",
  "app-map": "The map of the business: a customer opened, what it is tied to, and what is missing beside it.",
  "app-build": "The owner says what is missing in their own words, their AI app writes it, and they look it over and turn it on.",
  "app-day": "A morning: what the software says today, a job that will miss its day, and the job moved to one that makes it.",
};
/** One of those films with its note under it. */
export const filmed = (name) => `<figure class="x-soft">${reel(name, FILMS[name])}<figcaption>${esc(APP_NOTE)}</figcaption></figure>`;
/** A drawing or a working piece of the product (scripts/platform-art/). */
export const drawn = (name) => readFileSync(new URL(`platform-art/drawn/${name}`, import.meta.url), "utf8");
/** The end of every page: two blocks side by side. The one ending the site has; no page writes its own. */
export const CLOSE = { a: CALL.label, aLine: "With our team.", b: "Start building", bLine: "Building starts on the call: say what's missing, send the export your books already make, and Hubris gets to work." };
export const closeBlocks = (value, where = "") => `
<section class="x-close" id="close" aria-label="Next step">
  <a class="x-block x-block-go" href="${CALL.href}" data-cta="close${where && `-${where}`}"><span class="x-block-t">${esc(CLOSE.a)}</span><span class="x-block-l">${esc(CLOSE.aLine)} ${esc(value)}</span><span class="x-block-a" aria-hidden="true">→</span></a>
  <a class="x-block" href="${CALL.href}" data-cta="${where ? `build-${where}` : "close-build"}"><span class="x-block-t">${esc(CLOSE.b)}</span><span class="x-block-l">${esc(CLOSE.bLine)}</span><span class="x-block-a" aria-hidden="true">→</span></a>
</section>`;
