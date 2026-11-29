// The visual system's motion, loaded once on any page that carries a piece (scripts/visuals.mjs
// bakes the pieces; /assets/hubricon.css draws them). No dependencies, no imports.
//
// The contract, unchanged from BRAND.md: every piece is in the HTML as its finished still frame.
// This script puts a piece back to its start only while it is still below the screen, and plays it
// once as it arrives; what is on screen at load, or what a visitor jumps past, stays as it is.
// The one exception, by the founder's amendment of 2026-11-29, is the hero sequence (.reel): it
// cycles through its screens while it is on screen, pauses when it is not (or when the tab is
// hidden, or when its pause button is pressed), and its steps let a reader pick any screen.
// A visitor who asked for less motion gets every still frame and the controls, and nothing moves
// by itself.
(function () {
  "use strict";
  var root = document.documentElement;
  root.classList.add("v-js");
  var reduce = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)").matches : false;
  var motion = !reduce && "IntersectionObserver" in window;
  if (motion) root.classList.add("v-motion");

  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var NUM = /\d[\d,]*(?:\.\d+)?/;

  /* -- counting a figure from where it started to what the page prints -------------------- */
  function countTo(el, ms) {
    var final = el.dataset.vFinal || el.textContent;
    var m = final.match(NUM);
    if (!m) return;
    var to = Number(m[0].replace(/,/g, "")), from = Number(el.dataset.from || 0);
    var dec = (m[0].split(".")[1] || "").length;
    var fmt = function (v) { return v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
    var t0 = performance.now(), dur = ms || 1500;
    (function tick(t) {
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = final.replace(m[0], fmt(from + (to - from) * e));
      if (p < 1) requestAnimationFrame(tick); else el.textContent = final;
    })(t0);
  }
  function countStart(el) {
    if (!el.dataset.vFinal) el.dataset.vFinal = el.textContent;
    var m = el.dataset.vFinal.match(NUM);
    if (!m) return;
    var dec = (m[0].split(".")[1] || "").length;
    el.setAttribute("aria-label", el.dataset.vFinal);
    el.textContent = el.dataset.vFinal.replace(m[0], Number(el.dataset.from || 0).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }));
  }

  /* -- typing a line once: a screen reader reads the whole line from the start ------------- */
  function typeStart(el) {
    if (!el.dataset.vFull) el.dataset.vFull = el.textContent;
    el.innerHTML = "";
    var sr = document.createElement("span"); sr.className = "sr"; sr.textContent = el.dataset.vFull;
    var vis = document.createElement("span"); vis.setAttribute("aria-hidden", "true");
    el.append(sr, vis);
  }
  function typeRun(el, delay) {
    var full = el.dataset.vFull || el.textContent;
    if (!el.dataset.vFull) typeStart(el);
    var vis = el.lastChild, i = 0;
    var step = function () {
      vis.textContent = full.slice(0, ++i);
      if (i < full.length) setTimeout(step, 22 + Math.random() * 26);
      else setTimeout(function () { el.textContent = full; }, 60);
    };
    setTimeout(step, delay || 0);
  }

  /* -- arrive once: [data-v-play] ---------------------------------------------------------- */
  // .armed is the site's one name for "put back to its start" (assets/site.js uses it too): a
  // rule that hides anything names it, and the script sets it only on what is still below the screen.
  function arm(el) {
    if (el.classList.contains("armed") || el.classList.contains("v-play")) return;
    el.classList.add("armed");
    $$("[data-v-count]", el).concat(el.matches("[data-v-count]") ? [el] : []).forEach(countStart);
    $$("[data-type]", el).concat(el.matches("[data-type]") ? [el] : []).forEach(typeStart);
  }
  function play(el) {
    if (!el.classList.contains("armed")) return;              // never put back: it is already its still frame
    el.classList.remove("armed");
    el.classList.add("v-play");
    $$("[data-v-count]", el).concat(el.matches("[data-v-count]") ? [el] : []).forEach(function (n) { countTo(n, 1600); });
    $$("[data-type]", el).concat(el.matches("[data-type]") ? [el] : []).forEach(function (n) { typeRun(n, 300); });
  }
  if (motion) {
    var arriving = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        arriving.unobserve(e.target); nearing.unobserve(e.target);
        play(e.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    var nearing = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        // within a screen of arriving and still wholly below it: safe to put back to its start
        if (e.isIntersecting && e.boundingClientRect.top > innerHeight) { arm(e.target); nearing.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px 100% 0px" });
    $$("[data-v-play]").forEach(function (el) {
      if (el.closest(".reel")) return;                          // the sequence plays its own screens
      nearing.observe(el); arriving.observe(el);
    });
  }

  /* -- the hero sequence ------------------------------------------------------------------- */
  $$("[data-reel]").forEach(function (reel) {
    var screens = $$(".reel-screen", reel);
    var box = reel.querySelector(".reel-screens");
    var panel = reel.querySelector(".reel-panel");
    var url = reel.querySelector(".wbar-url");
    var steps = $$("[data-reel-go]", reel);
    var pauseBtn = reel.querySelector(".reel-pause");
    var rotor = reel.id ? document.querySelector('[data-rotor-for="' + reel.id + '"]') : null;
    var words = rotor ? $$(".rotor-w", rotor) : [];
    var MS = Number(reel.dataset.reelMs) || 9000;
    var cur = Math.max(0, screens.findIndex(function (s) { return s.classList.contains("is-on"); }));
    var timers = [], userPaused = false, visible = false, running = false;
    reel.style.setProperty("--reel-ms", MS + "ms");

    // Hold the panel at its tallest screen, so the page never moves while the frame resizes.
    function holdPanel() {
      panel.style.removeProperty("--reel-h");
      var tallest = Math.max.apply(null, screens.map(function (s) { return s.offsetHeight; }));
      var now = screens[cur].offsetHeight;
      panel.style.setProperty("--reel-h", Math.ceil(panel.offsetHeight - now + tallest + 24) + "px");
    }

    function clear() { timers.forEach(clearTimeout); timers = []; }
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

    var EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
    var anim = function (el, frames, opts) { return motion && el.animate ? el.animate(frames, opts) : null; };
    function show(k, build) {
      if (k === cur && !build) return;
      var from = screens[cur], to = screens[k];
      var h0 = box.offsetHeight;
      from.classList.remove("is-point", "is-build", "armed");
      reel.classList.remove("is-pointing");
      if (from !== to) {
        from.classList.remove("is-on");
        from.setAttribute("aria-hidden", "true"); from.inert = true;
      }
      if (build && motion) to.classList.add("armed");          // its steps put back to their start
      to.classList.add("is-on"); to.removeAttribute("aria-hidden"); to.inert = false;
      anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease" });
      cur = k;
      // the frame eases to the new screen's height
      if (motion) {
        var h1 = to.offsetHeight;
        box.style.height = h0 + "px"; box.classList.add("is-sizing");
        requestAnimationFrame(function () { box.style.height = h1 + "px"; });
        // not one of the screen's timers: a new schedule must never cancel the frame's release
        clearTimeout(box.__vRelease);
        box.__vRelease = setTimeout(function () { box.style.height = ""; box.classList.remove("is-sizing"); }, 700);
      }
      // the address and the headline word follow the screen
      if (url) {
        anim(url, [{ opacity: 1 }, { opacity: 0, offset: 0.45 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: 520 });
        setTimeout(function () { url.textContent = to.dataset.url || url.textContent; }, motion ? 250 : 0);
      }
      if (words.length) {
        var w = words[k % words.length], w0 = rotor.offsetWidth;
        words.forEach(function (x) {
          if (x === w) return;
          if (x.classList.contains("is-on")) {
            x.classList.add("is-out");
            var out = anim(x, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-0.45em)" }], { duration: 420, easing: EASE, fill: "forwards" });
            var done = function () { x.classList.remove("is-out"); if (out) out.cancel(); };
            if (out) out.onfinish = done; else done();
          }
          x.classList.remove("is-on"); x.setAttribute("aria-hidden", "true");
        });
        w.classList.add("is-on"); w.removeAttribute("aria-hidden");
        anim(rotor, [{ width: w0 + "px" }, { width: rotor.offsetWidth + "px" }], { duration: 650, easing: EASE });   // the box eases to the new word
        anim(w, [{ opacity: 0, transform: "translateY(0.45em)" }, { opacity: 1, transform: "none" }], { duration: 620, delay: 120, easing: EASE, fill: "backwards" });
      }
      steps.forEach(function (b, i) {
        var li = b.parentElement;
        li.classList.toggle("is-cur", i === k);
        if (i === k) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      });
      if (build && motion) {
        $$("[data-v-count]", to).forEach(countStart);
        $$("[data-type]", to).forEach(typeStart);
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          to.classList.remove("armed"); to.classList.add("is-build");
          $$("[data-v-count]", to).forEach(function (n) { countTo(n, 1700); });
          $$("[data-type]", to).forEach(function (n) {
            var i = Number(getComputedStyle(n.closest("[data-step]") || n).getPropertyValue("--i")) || 0;
            typeRun(n, 250 + i * 150);
          });
        }); });
      }
    }

    // One screen's life: built (or already built), then its point, then the next.
    function schedule(fresh) {
      clear();
      if (!running) return;
      var stepsIn = $$("[data-step]", screens[cur]).length;
      // a reader gets the built screen for most of its time, then its point (Hyros holds a screen about this long)
      var built = fresh ? Math.min(MS * 0.62, 700 + stepsIn * 150 + 2600) : MS * 0.55;
      later(function () { screens[cur].classList.add("is-point"); reel.classList.add("is-pointing"); }, built);
      later(function () { show((cur + 1) % screens.length, true); schedule(true); }, MS);
    }
    function start() {
      if (running || userPaused || !visible || document.hidden) return;
      running = true; reel.classList.remove("is-paused");
      // restart the current step's progress line (it lives on the step's ::after)
      var li = steps[cur] && steps[cur].parentElement;
      if (li) { li.classList.remove("is-cur"); void li.offsetWidth; li.classList.add("is-cur"); }
      schedule(false);
    }
    function stop() { running = false; clear(); }

    reel.classList.add("is-ready");
    steps.forEach(function (b, i) {
      b.addEventListener("click", function () {
        if (i === cur) return;
        show(i, true);
        if (running) schedule(true);
      });
    });
    if (!motion) return;                                         // the still frame and the steps, nothing more

    reel.classList.add("is-live");
    if (rotor) rotor.classList.add("is-live");
    if (pauseBtn) {
      pauseBtn.hidden = false;
      pauseBtn.addEventListener("click", function () {
        userPaused = !userPaused;
        pauseBtn.setAttribute("aria-label", userPaused ? "Play the sequence" : "Pause the sequence");
        reel.classList.toggle("is-paused", userPaused);
        if (userPaused) stop(); else start();
      });
    }
    var fit = function () { holdPanel(); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); else fit();
    var rt; addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(fit, 200); });
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start(); else { stop(); reel.classList.add("is-paused"); }
    }, { threshold: 0.3 }).observe(reel);
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
  });

  /* -- the dashboard's toggle: the reader's own -------------------------------------------- */
  $$("[data-dash]").forEach(function (dash) {
    var buttons = $$("[data-seg]", dash), views = $$("[data-seg-view]", dash);
    buttons.forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.seg;
        buttons.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        views.forEach(function (v) {
          var on = v.dataset.segView === k;
          v.hidden = !on;
          v.classList.toggle("is-on", on);
          if (on && motion) {
            v.classList.remove("v-play"); v.classList.add("armed");
            requestAnimationFrame(function () { requestAnimationFrame(function () { v.classList.remove("armed"); v.classList.add("v-play"); }); });
          }
        });
      });
    });
  });

  /* -- copy a command ---------------------------------------------------------------------- */
  $$("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var done = function () { b.classList.add("is-done"); b.setAttribute("aria-label", "Copied"); setTimeout(function () { b.classList.remove("is-done"); b.setAttribute("aria-label", "Copy the command"); }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy).then(done, function () {});
    });
  });

  /* -- the dock: after the hero has gone by, away again at the close ----------------------- */
  var dock = document.querySelector("[data-dock]");
  if (dock && "IntersectionObserver" in window) {
    var after = document.querySelector("[data-dock-after]") || document.querySelector("main > :first-child");
    var hide = $$("[data-dock-hide], .closecard, .site-foot");
    var pastHero = false, atClose = 0;
    var set = function () { dock.classList.toggle("is-away", !pastHero || atClose > 0); };
    dock.classList.add("is-away");
    dock.hidden = false;
    if (after) new IntersectionObserver(function (e) { pastHero = !e[0].isIntersecting && e[0].boundingClientRect.top < 0; set(); }).observe(after);
    var closeObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { atClose += e.isIntersecting ? 1 : (e.target.__vSeen ? -1 : 0); e.target.__vSeen = e.isIntersecting; });
      atClose = Math.max(0, atClose); set();
    });
    hide.forEach(function (h) { closeObs.observe(h); });
  }
})();
