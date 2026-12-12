// Every public page's behaviour. Everything visible is already in the HTML; this file
// opens the phone menu, plays each chart and section once as it scrolls in, counts the
// true-today numbers up, opens a course from one email, and keeps the footer's one live
// line true.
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
   with is kept for SOURCE_DAYS and rides the booking (/apply appends it to the booking's
   utm_content as src:<code>), so a call can be traced to the piece that earned it. Without a
   src, a utm_source (with its campaign) or another site's referral stands in. Only the code is
   kept: never a person, never a whole address. Storage key and shape are the contract /apply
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
// HUBRICON_SPEC.md, the Monte Carlo's contract, held for everything that moves: before it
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

/* -- Charts a reader can scrub ------------------------------------------------------ */
// Every chart with data-scrub (assets/charts.mjs) reads out its values where the pointer or a
// finger rests: a hairline, a dot on each line, and the figures beside them. The chart itself
// does not move; the readout is the reader's. Off the chart, or with Escape, it goes away.
const SVGNS = "http://www.w3.org/2000/svg";
const mk = (tag, attrs, parent) => { const n = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent?.append(n); return n; };
for (const svg of document.querySelectorAll("svg.chart[data-scrub]")) {
  let data;
  try { data = JSON.parse(svg.dataset.scrub); } catch (e) { continue; }
  if (!data.p?.length) continue;
  const vb = svg.viewBox.baseVal;
  const g = mk("g", { class: "scrub", "aria-hidden": "true" }, svg);
  const rule = mk("line", { class: "scrub-rule", y1: data.t, y2: data.b }, g);
  const dots = data.p[0][1].map(() => mk("circle", { class: "scrub-dot", r: data.f < 13 ? 3.5 : 4.5 }, g));
  const box = mk("rect", { class: "scrub-box", rx: 6 }, g);
  const lines = Math.max(...data.p.map((p) => p[2].length));
  const texts = Array.from({ length: lines }, (_, i) => mk("text", { class: i ? "scrub-text" : "scrub-text scrub-head", "font-size": data.f }, g));
  g.style.display = "none";
  let shown = -1;
  const show = (i) => {
    if (i === shown) return;
    shown = i;
    const [x, ys, label] = data.p[i];
    rule.setAttribute("x1", x); rule.setAttribute("x2", x);
    dots.forEach((d, k) => { d.setAttribute("cx", x); d.setAttribute("cy", ys[k] ?? -99); });
    const lh = data.f * 1.45, pad = data.f * 0.7;
    texts.forEach((t, k) => { t.textContent = label[k] || ""; });
    g.style.display = "";
    const w = Math.max(...texts.map((t) => t.getComputedTextLength())) + pad * 2;
    const h = label.length * lh + pad * 1.2;
    const right = x + 12 + w <= vb.x + vb.width;
    const bx = right ? x + 12 : x - 12 - w, by = Math.max(data.t, Math.min(data.b - h, Math.min(...ys) - h / 2));
    box.setAttribute("x", bx); box.setAttribute("y", by); box.setAttribute("width", w); box.setAttribute("height", h);
    texts.forEach((t, k) => { t.setAttribute("x", bx + pad); t.setAttribute("y", by + pad + lh * (k + 0.75)); });
  };
  const hide = () => { g.style.display = "none"; shown = -1; };
  const at = (ev) => {
    const m = svg.getScreenCTM();
    if (!m) return;
    const x = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()).x;
    let best = 0;
    for (let i = 1; i < data.p.length; i++) if (Math.abs(data.p[i][0] - x) < Math.abs(data.p[best][0] - x)) best = i;
    show(best);
  };
  svg.classList.add("scrubbable");
  svg.addEventListener("pointermove", at);
  svg.addEventListener("pointerdown", at);
  svg.addEventListener("pointerleave", hide);
  svg.addEventListener("pointercancel", hide);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  let tracked = false;
  svg.addEventListener("pointerenter", () => { if (!tracked) { tracked = true; track("chart_scrub", { chart: svg.classList[1] || "chart", page: location.pathname }); } });
}

/* -- The opt-in: the course in your inbox ----------------------------------------- */
// Every lesson is open to anyone (the founder's call, 2026-10-01). This form is the extra:
// it posts the address, the course and the link's campaign tag to /api/learn, which keeps
// the address and sends the link and the spreadsheet. The reader stays where they are.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
document.querySelectorAll("form[data-join]").forEach((form) => {
  const err = form.querySelector(".join-err");
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    err.hidden = true;
    const email = form.email.value.trim();
    if (!EMAIL.test(email)) {
      err.textContent = "That doesn't look like an email address. Check it and try again.";
      err.hidden = false;
      form.email.focus();
      return;
    }
    const button = form.querySelector("button");
    button.disabled = true;
    let res = null;
    let body = {};
    try {
      const params = new URLSearchParams(location.search);
      res = await fetch("/api/learn", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, course: form.dataset.join, website: form.website.value, source: params.get("utm_source") || params.get("ref") || sourceCode() || "" }),
      });
      body = await res.json().catch(() => ({}));
    } catch (e) { res = null; }
    button.disabled = false;
    if (res && res.status === 400) {
      err.textContent = body.error || "That address was not accepted. Check it and try again.";
      err.hidden = false;
      return;
    }
    // Say exactly what happened: nothing here may claim an email that was not sent.
    let said;
    if (!res || !res.ok) said = "That didn't go through on our side. Nothing is lost: every lesson and the spreadsheet are open right here. Try again later if you want the email.";
    else if (body.new === false) said = "You're already on the list for this course. Nothing more to do.";
    else if (body.emailed) said = `Sent to ${email}: the link and the spreadsheet. Nothing else arrives unless a fee card the courses use changes or a new course opens.`;
    else said = "Your address is saved, but the email didn't go out just now; we'll send it once it can. Every lesson and the spreadsheet are open right here.";
    track("learn_registered", { course: form.dataset.join, from: location.pathname, emailed: Boolean(body.emailed) });
    const done = document.createElement("p");
    done.className = "join-done";
    done.setAttribute("role", "status");
    done.textContent = said;
    form.replaceChildren(done);
  });
});

/* -- A page meant for paper: the one-page course cards ------------------------------- */
/* The hero's phone (scripts/pages-v2.mjs homePhone): left alone it turns through the samples the page holds, and stays
   still for a visitor who asks for less motion. A visitor who finds a product they sell stops the turning and sees the
   page with that product first, drawn by /lib/hero_phone.js from /assets/phone-orders.json, both fetched once. */
for (const fig of document.querySelectorAll("[data-turn]")) {
  // the one path can be walked on any page it shows: Repeat last order, Confirm order, placed, and back a few seconds later
  const win = fig.querySelector(".dm-phone-screen"), pick = fig.querySelector("[data-sku-pick]");
  const held = () => [...win.querySelectorAll(".or")];
  const on = () => win.querySelector(".or.is-on");
  let all = null, draw = null, back = 0;
  const pages = new WeakMap();
  const step = (s, name) => {
    const pane = s.querySelector(".hp-step");
    if (!pages.has(s)) pages.set(s, pane.innerHTML);
    pane.innerHTML = name === "order" ? pages.get(s) : s.querySelector(`template[data-step="${name}"]`).innerHTML;
    s.dataset.step = name;
  };
  const card = fig.querySelector(".hp-in");
  const show = (trade) => {
    clearTimeout(back);
    const t = held().find((s) => s.dataset.trade === trade)?.querySelector('template[data-step="in"]');
    if (card && t) card.innerHTML = t.innerHTML;
    held().forEach((s) => { const it = s.dataset.trade === trade; if (!it && s.dataset.step && s.dataset.step !== "order") step(s, "order"); s.classList.toggle("is-on", it); s.inert = !it; });
  };
  const turns = held().map((s) => s.dataset.trade);
  let turning = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0
    : setInterval(() => show(turns[(turns.indexOf(on().dataset.trade) + 1) % turns.length]), 3600);
  const hold = () => { clearInterval(turning); turning = 0; };
  fig.classList.add("is-live");
  on().inert = false;
  fig.addEventListener("pointerenter", hold);
  fig.addEventListener("focusin", hold);
  win.addEventListener("click", (e) => {
    const b = e.target.closest("button"), s = on();
    if (!b || !s || b.disabled) return;
    hold(); clearTimeout(back);
    const go = (name) => { step(s, name); track("phone_try", { trade: s.dataset.trade, step: name }); };
    if (b.hasAttribute("data-repeat")) go("review");
    else if (b.hasAttribute("data-back")) go("order");
    else if (b.hasAttribute("data-confirm")) {
      b.disabled = true; b.textContent = "Sending…";
      back = setTimeout(() => { go("done"); card?.classList.remove("is-new"); card?.offsetWidth; card?.classList.add("is-new"); back = setTimeout(() => s.classList.contains("is-on") && step(s, "order"), 6000); }, 500);
    }
  });
  // a product the visitor names: the one with that exact name, or, once they press Enter or leave the box, the first
  // whose name holds what they typed
  const choose = async (exact) => {
    const q = pick.value.trim().toLowerCase();
    if (q.length < 2) return;
    try { all ??= await (await fetch("/assets/phone-orders.json")).json(); draw ??= await import("/lib/hero_phone.js"); } catch { return; }
    const every = Object.entries(all).flatMap(([trade, o]) => [...(o.usuals ?? []), ...(o.suggestion ? [o.suggestion] : [])].map((u) => ({ trade, item: u.item, name: u.name.toLowerCase() })));
    const hit = every.find((k) => k.name === q) ?? (exact ? null : every.find((k) => k.name.includes(q)));
    if (!hit) return;
    hold();
    track("phone_sku", { trade: hit.trade, item: hit.item });
    win.querySelector('.or[data-trade="pick"]')?.remove();
    const s = document.createElement("div");
    s.className = "or"; s.dataset.trade = "pick"; s.inert = true; s.innerHTML = draw.phoneScreen(draw.firstIn(all[hit.trade], hit.item));
    win.append(s); s.offsetWidth;
    show("pick");
  };
  pick?.addEventListener("input", () => choose(true));
  pick?.addEventListener("change", () => choose(false));
}

document.querySelectorAll("[data-print]").forEach((b) => b.addEventListener("click", () => { track("card_print", { page: location.pathname }); window.print(); }));

/* -- What a visitor reaches for, on every page ------------------------------------------- */
// Moved here from the home page's own script when the home page went short (2026-10-01): the
// call buttons, the questions and the method folds now live on the pages behind the tabs.
{
  const headline = document.documentElement.getAttribute("data-headline") || null;
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest?.("[data-cta]");
    if (a) track("cta_click", { section: a.dataset.cta || "", page: location.pathname, src: sourceCode() || "direct", ...(headline ? { h: headline } : {}) });
    const course = ev.target.closest?.('a[href^="/learn"]');
    if (course) track("learn_click", { href: course.getAttribute("href"), page: location.pathname });
  });
  document.querySelectorAll("details[data-q]").forEach((d) => {
    d.addEventListener("toggle", () => { if (d.open) track("faq_open", { q: d.dataset.q, page: location.pathname }); });
  });
  document.querySelectorAll("#case-study details, #method details").forEach((d) => {
    d.addEventListener("toggle", () => { if (d.open) track("method_open", { page: location.pathname }); });
  });
  const receipts = document.querySelector(".receipts");
  receipts?.addEventListener("toggle", () => { if (receipts.open) track("receipts_open", { page: location.pathname }); });
  // The aging strip: the calendar date each day falls on, for whoever is reading.
  const today = new Date();
  const fmt = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  document.querySelectorAll(".strip-date[data-days]").forEach((t) => {
    const d = new Date(today); d.setDate(d.getDate() + Number(t.dataset.days));
    t.textContent = Number(t.dataset.days) === 0 ? fmt(today) : fmt(d);
  });
}

/* -- Videos: counted when someone presses play ------------------------------------ */
document.querySelectorAll("video[data-track]").forEach((v) => {
  v.addEventListener("play", () => track("video_play", { v: v.dataset.track }), { once: true });
});

/* -- Published results, for a page that carries the wall ------------------------- */
// The two anon-callable functions in the schema; both re-check consent on every read.
// The footer says what each kind of figure is and nothing more (the founder, 2026-11-29:
// each thing says what it is, never what it isn't), so only a wall asks for results.
const PUBLISHABLE = "sb_publishable_byrEWlQDgM9fDW-2bwIA3w_XA0mrg5X";
export async function rpc(name) {
  try {
    const res = await fetch(`https://cgqvdnhgbfxikzdqqaws.supabase.co/rest/v1/rpc/${name}`, {
      method: "POST", body: "{}",
      headers: { apikey: PUBLISHABLE, Authorization: `Bearer ${PUBLISHABLE}`, "content-type": "application/json" },
    });
    return res.ok ? await res.json() : null;
  } catch (e) { return null; }
}
export const results = document.querySelector("[data-wall]") ? rpc("public_results") : Promise.resolve(null);
