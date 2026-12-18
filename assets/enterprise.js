// The enterprise layer's motion (BRAND.md v7): the reels play only while they are on the screen, the hero's can be
// paused, the statement fills in as it is read, the chapters hold their footage beside them, and the index of problems
// shows a reel at the pointer. All of it is extra: without this file every word is on the page and every reel shows
// its poster.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const reels = [...document.querySelectorAll("video[data-reel]")];
let paused = calm;

// load and play a reel only while it is on the screen (and not hidden behind another one)
const shown = new Set();
const sync = (v) => {
  const want = !paused && shown.has(v) && getComputedStyle(v).opacity !== "0" && v.offsetParent !== null;
  if (want) { if (v.preload === "none") { v.preload = "auto"; v.load(); } v.play().catch(() => {}); }
  else v.pause();
};
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) shown.add(e.target); else shown.delete(e.target); sync(e.target); } }, { rootMargin: "120px 0px" });
  reels.forEach((v) => io.observe(v));
}

// the hero's pause button: stops every reel on the page, and starts them again
const pause = document.querySelector("[data-pause]");
if (pause) {
  const draw = () => { pause.setAttribute("aria-pressed", String(paused)); pause.querySelector("[data-pause-t]").textContent = paused ? "Play" : "Pause"; };
  pause.addEventListener("click", () => { paused = !paused; draw(); reels.forEach(sync); });
  draw();
}

// sections rise once as they arrive
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }, { rootMargin: "0px 0px -12% 0px" });
  document.querySelectorAll(".x-band").forEach((s) => io.observe(s));
}

// the statement: each word lights as the reading line passes it
const words = [...document.querySelectorAll("[data-fill-words] .x-w")];
// the chapters: the one nearest the middle of the screen is on, and its footage shows
const items = [...document.querySelectorAll("[data-chapter]")];
const stage = new Map([...document.querySelectorAll("[data-stage]")].map((v) => [v.dataset.stage, v]));
// a problem page's sub-nav: the section being read is marked
const subLinks = [...document.querySelectorAll(".x-sub a")];
let ticking = false;
const onScroll = () => {
  ticking = false;
  const h = innerHeight;
  if (words.length) {
    const line = h * 0.72;
    for (const w of words) w.classList.toggle("is-lit", w.getBoundingClientRect().top < line);
  }
  if (items.length) {
    let best = items[0], dist = Infinity;
    for (const it of items) { const r = it.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - h / 2); if (d < dist) { dist = d; best = it; } }
    for (const it of items) it.classList.toggle("is-on", it === best);
    for (const [k, v] of stage) { const on = k === best.dataset.chapter; if (on !== v.classList.contains("is-on")) { v.classList.toggle("is-on", on); setTimeout(() => sync(v), 50); } }
  }
  if (subLinks.length) {
    let cur = null;
    for (const a of subLinks) { const s = document.querySelector(a.getAttribute("href")); if (s && s.getBoundingClientRect().top < h * 0.4) cur = a; }
    subLinks.forEach((a) => a.classList.toggle("is-on", a === cur));
  }
};
addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener("resize", onScroll);
onScroll();

// the index of problems: a reel of that problem follows the pointer
const list = document.querySelector("[data-peek]");
const peek = document.querySelector(".x-peek");
if (list && peek && matchMedia("(hover: hover) and (min-width: 901px)").matches && !calm) {
  const v = peek.querySelector("video");
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
  const move = () => { x += (tx - x) * 0.18; y += (ty - y) * 0.18; peek.style.left = `${x}px`; peek.style.top = `${y}px`; raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(move) : 0; };
  list.addEventListener("pointermove", (e) => { tx = e.clientX + 200; ty = e.clientY; if (!raf) raf = requestAnimationFrame(move); });
  list.querySelectorAll("a[data-reel-name]").forEach((a) => a.addEventListener("pointerenter", (e) => {
    const name = a.dataset.reelName;
    if (!v.src.endsWith(`/${name}.mp4`)) { v.poster = `/assets/broll/${name}.jpg`; v.src = `/assets/broll/${name}.mp4`; }
    if (!peek.classList.contains("is-on")) { x = tx = e.clientX + 200; y = ty = e.clientY; }
    peek.classList.add("is-on");
    if (!paused) v.play().catch(() => {});
  }));
  list.addEventListener("pointerleave", () => { peek.classList.remove("is-on"); v.pause(); });
}

// the featured tabs: they turn on their own until a visitor picks one, then stay where the visitor put them
const tabs = document.querySelector("[data-tabs]");
if (tabs) {
  const btns = [...tabs.querySelectorAll('[role="tab"]')], panes = [...tabs.querySelectorAll('[role="tabpanel"]')];
  const row = tabs.querySelector(".x-tabs");
  const MS = 8000;
  let at = 0, timer = 0, auto = !calm;
  const show = (i) => {
    at = i;
    btns.forEach((b, j) => { b.classList.toggle("is-on", j === i); b.setAttribute("aria-selected", String(j === i)); });
    panes.forEach((p, j) => { p.hidden = j !== i; p.classList.toggle("is-on", j === i); const v = p.querySelector("video"); if (v) { if (j === i) shown.add(v); else shown.delete(v); sync(v); } });
    // restart the bar's fill
    const bar = btns[i].querySelector(".x-tab-bar i"); if (bar) { bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = ""; }
    clearTimeout(timer);
    if (auto) timer = setTimeout(() => show((at + 1) % btns.length), MS);
  };
  row.style.setProperty("--x-tab-ms", `${MS}ms`);
  if (auto) row.classList.add("is-auto");
  btns.forEach((b, i) => b.addEventListener("click", () => { auto = false; row.classList.remove("is-auto"); show(i); }));
  row.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    auto = false; row.classList.remove("is-auto");
    const i = (at + d + btns.length) % btns.length; show(i); btns[i].focus();
  });
  // only turn while the tabs are on screen
  if ("IntersectionObserver" in window && auto) new IntersectionObserver(([e]) => { if (!auto) return; clearTimeout(timer); if (e.isIntersecting) show(at); }).observe(tabs);
}

// the annotated screen: a beacon and its line in the list light together
const anno = document.querySelector("[data-anno]");
if (anno) {
  const pick = (k) => {
    anno.querySelectorAll(".x-beacon").forEach((b) => b.classList.toggle("is-on", b.dataset.beacon === k));
    anno.querySelectorAll("[data-part]").forEach((li) => li.classList.toggle("is-on", li.dataset.part === k));
  };
  anno.querySelectorAll("[data-beacon]").forEach((b) => { b.addEventListener("click", () => pick(b.dataset.beacon)); b.addEventListener("pointerenter", () => pick(b.dataset.beacon)); });
}

// a chapter's Video and Details: one pane at a time
document.querySelectorAll("[data-vd]").forEach((ch) => {
  const btns = [...ch.querySelectorAll("[data-show]")];
  btns.forEach((b) => b.addEventListener("click", () => {
    btns.forEach((x) => { x.classList.toggle("is-on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    ch.querySelectorAll("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== b.dataset.show; const v = p.querySelector("video"); if (v) sync(v); });
  }));
});

// a name set across the page rises letter by letter
document.querySelectorAll("[data-stagger]").forEach((h) => {
  const word = h.textContent;
  h.setAttribute("aria-label", word);
  h.innerHTML = [...word].map((c, i) => `<span class="x-l" aria-hidden="true" style="--i:${i}">${c}</span>`).join("");
});
