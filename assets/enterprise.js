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
  const want = !paused && shown.has(v) && !v.closest(".x-slide:not(.is-on)") && getComputedStyle(v).opacity !== "0" && v.offsetParent !== null;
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

// the slideshow under the hero: the slides sit side by side in a row that scrolls (a finger swipes it), the tabs and
// the arrows move it, the tab of the slide in view fills while it waits, and it moves on by itself until a visitor
// takes over. Only the slide in view plays its footage.
const deck = document.querySelector("[data-slides]");
if (deck) {
  const track = deck.querySelector("[data-track]");
  const btns = [...deck.querySelectorAll('[role="tab"]')], slides = [...deck.querySelectorAll('[role="tabpanel"]')];
  const row = deck.querySelector(".x-tabs"), prev = deck.querySelector('[data-go="-1"]'), next = deck.querySelector('[data-go="1"]');
  const MS = 7000;
  let at = 0, timer = 0, auto = !calm, onScreen = false, held = false;
  const left = (i) => slides[i].offsetLeft - slides[0].offsetLeft;
  const mark = (i) => {
    if (i === at && slides[i].classList.contains("is-on")) return;
    at = i;
    btns.forEach((b, j) => { b.classList.toggle("is-on", j === i); b.setAttribute("aria-selected", String(j === i)); });
    slides.forEach((s, j) => { s.classList.toggle("is-on", j === i); s.querySelector("a").tabIndex = j === i ? 0 : -1; const v = s.querySelector("video"); if (v) { if (j === i) shown.add(v); sync(v); } });
    const tab = btns[i]; row.scrollTo({ left: tab.offsetLeft - row.offsetLeft - 8, behavior: calm ? "auto" : "smooth" });
    prev.disabled = i === 0; next.disabled = i === slides.length - 1;
    tick();
  };
  const tick = () => {
    clearTimeout(timer);
    row.classList.remove("is-auto"); void row.offsetWidth;
    if (auto && onScreen && !held) { row.classList.add("is-auto"); timer = setTimeout(() => go((at + 1) % slides.length), MS); }
  };
  const go = (i) => { track.scrollTo({ left: left(i), behavior: calm ? "auto" : "smooth" }); mark(i); };
  const stop = () => { auto = false; tick(); };
  row.style.setProperty("--x-tab-ms", `${MS}ms`);
  btns.forEach((b, i) => b.addEventListener("click", () => { stop(); go(i); }));
  [prev, next].forEach((b) => b.addEventListener("click", () => { stop(); go(Math.max(0, Math.min(slides.length - 1, at + Number(b.dataset.go)))); }));
  slides.forEach((s, i) => s.querySelector("a").addEventListener("click", (e) => { if (i !== at) { e.preventDefault(); stop(); go(i); } }));
  row.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    stop(); const i = (at + d + btns.length) % btns.length; go(i); btns[i].focus();
  });
  // a swipe or a trackpad: the slide nearest the start becomes the one in view
  let settle = 0;
  track.addEventListener("scroll", () => { clearTimeout(settle); settle = setTimeout(() => {
    let best = 0; slides.forEach((s, i) => { if (Math.abs(left(i) - track.scrollLeft) < Math.abs(left(best) - track.scrollLeft)) best = i; });
    if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 4) best = slides.length - 1;
    mark(best);
  }, 90); }, { passive: true });
  track.addEventListener("pointerdown", stop, { passive: true });
  deck.addEventListener("pointerenter", () => { held = true; tick(); });
  deck.addEventListener("pointerleave", () => { held = false; tick(); });
  deck.addEventListener("focusin", () => { held = true; tick(); });
  deck.addEventListener("focusout", () => { held = false; tick(); });
  if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; tick(); }, { threshold: 0.35 }).observe(track);
  slides.forEach((s, j) => { s.querySelector("a").tabIndex = j === 0 ? 0 : -1; });
  prev.disabled = true;
}

// the working pieces of the product (BRAND.md v12): tabs over panes, which a click, the arrow keys or a link inside a
// pane moves. On the map the lines and words from the open kind light, and one sale can be followed end to end.
for (const box of document.querySelectorAll("[data-lv]")) {
  const tabs = [...box.querySelectorAll('[role="tab"]')], panes = [...box.querySelectorAll('[role="tabpanel"]')];
  const joins = [...box.querySelectorAll("[data-a]")], walk = box.querySelector("[data-walk]");
  let timer = 0;
  panes.forEach((p) => p.querySelectorAll(".lv-props > div, .lv-rows li, tbody tr").forEach((x, i) => x.style.setProperty("--i", Math.min(i, 14))));
  const open = (i) => {
    tabs.forEach((t, j) => { t.setAttribute("aria-selected", String(j === i)); t.tabIndex = j === i ? 0 : -1; t.classList.remove("is-near"); });
    panes.forEach((p, j) => p.classList.toggle("is-on", j === i));
    for (const x of joins) {
      const a = Number(x.dataset.a), b = Number(x.dataset.b), on = a === i || b === i;
      x.classList.toggle("is-lit", on);
      if (on) { tabs[a === i ? b : a].classList.add("is-near"); if (x.dataset.sa !== undefined) x.textContent = a === i ? x.dataset.sa : x.dataset.sb; }
    }
  };
  const stop = () => { clearTimeout(timer); timer = 0; if (walk) walk.textContent = walk.dataset.says; };
  tabs.forEach((t, i) => t.addEventListener("click", () => { stop(); open(i); }));
  box.addEventListener("keydown", (e) => {
    const i = tabs.indexOf(e.target), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (i < 0 || !d) return;
    e.preventDefault(); stop();
    const to = (i + d + tabs.length) % tabs.length; open(to); tabs[to].focus();
  });
  box.addEventListener("click", (e) => {
    const link = e.target.closest("[data-to]"), keep = e.target.closest("[data-keep]");
    if (link) { stop(); const i = Number(link.dataset.to); open(i); tabs[i].focus({ preventScroll: true }); }
    if (keep) {
      const on = keep.getAttribute("aria-pressed") !== "true", kept = box.querySelector("[data-kept]");
      keep.setAttribute("aria-pressed", String(on)); keep.firstElementChild.textContent = on ? "On your Today" : "Keep it";
      const names = [...box.querySelectorAll('[data-keep][aria-pressed="true"]')].map((k) => Object.assign(document.createElement("em"), { textContent: k.dataset.keep }));
      kept.replaceChildren(...(names.length ? names : [kept.dataset.none]));
    }
  });
  if (walk) {
    const way = walk.dataset.walk.split(",").map(Number);
    walk.dataset.says = walk.textContent;
    const step = (k) => { open(way[k]); timer = k + 1 < way.length ? setTimeout(() => step(k + 1), 1900) : 0; if (!timer) stop(); };
    walk.addEventListener("click", () => { if (timer) return stop(); walk.textContent = "Stop here"; step(0); });
  }
  if (tabs.length) open(0);
}
