// Pages (lib/pages.js draws, checks and keeps them). This file does two things. On the screen where a page is made or
// changed it moves the parts, and after every change sends what the boxes say and puts back the boxes and the page as
// it would look. On a page left open on a wall it sizes the type to the screen, asks for the page again every five
// minutes while it can be seen, and says so plainly when it can't, so old numbers never pass for today's.

const $ = (s, el = document) => el.querySelector(s);
const LOST = "The connection dropped, so this is as it was before your last change. Change anything to try again.";
const UNSURE = "The connection dropped, so I can't tell if that was kept. Look in Hubris before you try it again.";
const WAIT = 500;   // while words are being typed
const CHECK = 5 * 60000, RETRY = 30000, QUIET = 3000;   // how often a wall asks, asks again when it got no answer, and how long its buttons stay

/** api(method, body, query) -> { status, data }; address(): the map screen's own address; html(html): the wall as it now stands; shown(data, at): the app after a save, at that address. */
export function mountPages({ api, today, signin, address, html, shown }) {
  // ── making one ──
  let turn = 0, timer = null, took = null;   // took: the part last taken off, and where it was
  const form = () => $("[data-page-form]");
  const said = (words) => { const at = $("[data-page-form] [data-sh-said]"); if (at) at.textContent = words ?? ""; };
  const boxes = (row) => Object.fromEntries([...row.querySelectorAll("[name]")].map((x) => [x.name, x.value]));
  const parts = () => [...form().querySelectorAll("[data-pg-row]")].map(boxes);
  const says = () => ({ name: $('[name="name"]', form())?.value ?? "", people: [...form().querySelectorAll("[data-pg-person]:checked")].map((x) => x.value), parts: parts() });
  const ask = (what, given = says()) => { const { id, seal } = form().dataset; return { page: { do: what, ...(id ? { id, seal } : {}), form: given } }; };

  function undoLine() {
    const at = $("[data-pg-undo]");
    if (!at) return;
    at.hidden = !took;
    at.innerHTML = "";
    if (!took) return;
    const b = Object.assign(document.createElement("button"), { type: "button", className: "ws-btn", textContent: "Put it back" });
    b.dataset.pgBack = "";
    at.append(`Taken off: ${took.called}. `, b);
  }
  /** The boxes put back as the server drew them, with whoever was typing left where they were, or at the box asked for. */
  function redraw(inside, focus) {
    const f = form(), all = () => [...f.querySelectorAll("input, select, button")], at = all().indexOf(document.activeElement);
    f.innerHTML = inside;
    undoLine();
    (focus ? focus(f) : at >= 0 ? all()[at] : null)?.focus({ preventScroll: !focus });
  }
  /** Draw what the boxes say; given: what they would say after a move, for one the server has to draw first. */
  async function look(given = null, focus = null) {
    clearTimeout(timer);
    if (!form()) return;
    const mine = ++turn, had = JSON.stringify(says()), see = $("[data-page-preview]");
    see.setAttribute("aria-busy", "true");
    const { status, data } = await api("POST", ask("look", given ?? says()));
    if (mine !== turn || !form()) return;
    see.removeAttribute("aria-busy");
    if (status === 401) return signin();
    if (status === 0 || status >= 500) return said(data?.say ?? LOST);
    // the boxes moved while this was worked out: what is in them now is what counts
    if (!given && JSON.stringify(says()) !== had) return look();
    if (data?.form) redraw(data.form, focus);
    if (data?.preview) see.innerHTML = data.preview;
    said(data?.say);
  }

  document.addEventListener("change", (e) => { if (e.target.closest?.("[data-page-form]")) look(); });
  document.addEventListener("input", (e) => {
    if (!e.target.matches?.("[data-page-form] input:not([type=checkbox])")) return;
    clearTimeout(timer); timer = setTimeout(look, WAIT);
  });
  addEventListener("hashchange", () => { turn++; clearTimeout(timer); took = null; });

  async function put(what, id, button) {
    button.disabled = true;
    const { status, data } = await api("POST", { page: { do: what, id } });
    if (status === 401) return signin();
    if (status === 200) return shown(data, "#built");
    button.disabled = false;
    const at = $("[data-pages-said]");
    if (at) at.textContent = status === 0 ? UNSURE : data?.say ?? "That didn't go through. Try again in a minute.";
  }

  document.addEventListener("click", (e) => {
    const hit = (s) => e.target.closest?.(s);
    const off = hit("[data-page-off]"), back = hit("[data-page-back]");
    if (off) return put("off", off.dataset.pageOff, off);
    if (back) return put("back", back.dataset.pageBack, back);
    // the page shown beside the form is a look at it: nothing in it leads away from what is half made
    if (hit("[data-page-preview] a")) return e.preventDefault();
    if (!hit("[data-page-form]")) return;
    if (hit("[data-pg-see]")) { const see = $("[data-page-preview]"); see.focus({ preventScroll: true }); return see.scrollIntoView({ behavior: "smooth", block: "start" }); }
    const now = says(), nth = (i, s) => (f) => $(s, f.querySelectorAll("[data-pg-row]")[i]) ?? $("[data-pg-more]", f);
    if (hit("[data-pg-more]")) {
      // the next list that isn't on the page yet, so a page fills with a press each
      const lists = [...form().querySelectorAll('[data-pg-row] select[name="from"]')].flatMap((s) => [...s.options].map((o) => o.value)), on = new Set(now.parts.map((p) => p.from));
      const next = lists.find((x) => x && !x.includes("|") && !on.has(x)) ?? "";
      return look({ ...now, parts: [...now.parts, { as: "rows", from: next, n: "5", width: "half" }] }, nth(now.parts.length, "select"));
    }
    if (hit("[data-pg-back]")) {
      const { part, i } = took; took = null;
      return look({ ...now, parts: now.parts.toSpliced(i, 0, part) }, nth(i, "select"));
    }
    const row = hit("[data-pg-row]");
    if (!row) return;
    const i = [...form().querySelectorAll("[data-pg-row]")].indexOf(row);
    if (hit("[data-pg-less]")) {
      const p = now.parts[i], from = row.querySelector('[name="from"]');
      took = { part: p, i, called: p.as === "note" ? "your note" : from?.selectedOptions[0]?.textContent || "that part" };
      return look({ ...now, parts: now.parts.toSpliced(i, 1) }, () => $("[data-pg-back]"));
    }
    const to = hit("[data-pg-up]") ? i - 1 : hit("[data-pg-down]") ? i + 1 : -1;
    if (to < 0 || to >= now.parts.length) return;
    const moved = [...now.parts], key = to < i ? "[data-pg-up]" : "[data-pg-down]";
    [moved[i], moved[to]] = [moved[to], moved[i]];
    if (took) took.i = Math.min(took.i, moved.length);
    // at the end of the line that arrow is off, so the other one is where the next press can go
    look({ ...now, parts: moved }, (f) => { const r = f.querySelectorAll("[data-pg-row]")[to]; return $(`${key}:not(:disabled)`, r) ?? $(".sh-mv:not(:disabled)", r); });
  });

  document.addEventListener("submit", async (e) => {
    if (!e.target.matches?.("[data-page-form]")) return;
    e.preventDefault();
    clearTimeout(timer);
    const mine = ++turn, button = $("button[type=submit]", form());
    button.disabled = true;
    said("");
    const { status, data } = await api("POST", ask("keep"));
    if (status === 401) return signin();
    if (mine !== turn && status === 200) return;
    if (status === 200) { took = null; return shown(data, `#business?page=${encodeURIComponent(data.id)}`); }
    button.disabled = false;
    said(status === 0 ? UNSURE : data?.say ?? "That didn't go through. Try again in a minute.");
  });

  // ── left open on a screen ──
  const wall = () => $("[data-wall]");
  let checkedAt = null, lost = false, next = null, asking = false, quiet = null, wallAt = null;
  const clock = (at) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(at);

  /** The largest type each part's own box holds, and fewer rows before it gets too small to read across a room. */
  function fit() {
    const w = wall();
    if (!w || innerWidth < 900) return;
    const least = Math.max(15, innerHeight / 50), tables = Math.min(innerHeight / 27, innerWidth / 48);
    for (const b of w.querySelectorAll(".pg-b")) {
      const part = b.closest(".pg-part"), rows = [...b.querySelectorAll("tbody tr")], count = $("[data-total]", part), table = Boolean(rows.length);
      const holds = (size) => { b.style.fontSize = `${size}px`; return b.scrollHeight <= b.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1; };
      for (const r of rows) r.hidden = false;
      let low = least, high = part.querySelector(".ws-hbar") ? innerHeight / 36 : table ? tables : part.matches(".is-figures") ? innerHeight / 14 : innerHeight / 22;
      if (table && !holds(low)) for (const r of rows.slice(1).reverse()) { r.hidden = true; if (b.scrollHeight <= b.clientHeight + 1) break; }
      if (!holds(high)) { for (let k = 0; k < 8; k++) { const mid = (low + high) / 2; if (holds(mid)) low = mid; else high = mid; } holds(low); }
      const on = rows.filter((r) => !r.hidden).length, all = Number(count?.dataset.total);
      if (count) count.textContent = on < all ? `${on.toLocaleString("en-US")} of ${all.toLocaleString("en-US")}` : all.toLocaleString("en-US");
    }
  }
  function say() {
    const w = wall();
    if (!w) return;
    const at = $("[data-wall-checked]", w), bar = $("[data-wall-lost]", w);
    if (at) at.textContent = checkedAt ? `Checked ${clock(checkedAt)}` : "";
    bar.hidden = !lost;
    bar.textContent = lost ? `No connection. These numbers are from ${clock(checkedAt)}, not from now. Trying again.` : "";
    w.classList.toggle("is-lost", lost);
  }
  const later = (ms) => { clearTimeout(next); next = setTimeout(check, ms); };
  /** Ask for the page again. Hidden, it waits: coming back asks at once. */
  async function check() {
    if (!wall() || asking) return;
    if (document.hidden) return later(CHECK);
    asking = true;
    const from = address();
    const { status, data } = await api("GET", null, `?business=${encodeURIComponent(from ?? "")}&today=${today()}`);
    asking = false;
    if (!wall() || address() !== from) return;
    if (status === 401) return signin();
    lost = status !== 200;
    if (!lost) { checkedAt = new Date(); html(data.html); } else { say(); fit(); }
    later(lost ? RETRY : CHECK);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && wall() && (lost || Date.now() - checkedAt > 60000)) check(); });
  addEventListener("offline", () => { if (wall()) check(); });
  addEventListener("online", () => { if (wall()) check(); });
  addEventListener("resize", () => { if (wall()) requestAnimationFrame(fit); });
  // its two buttons show while somebody is at the screen, and go when they leave
  const near = () => { const w = wall(); if (!w) return; w.classList.add("is-near"); clearTimeout(quiet); quiet = setTimeout(() => wall()?.classList.remove("is-near"), QUIET); };
  for (const on of ["pointermove", "pointerdown", "keydown"]) document.addEventListener(on, near, { passive: true });
  const out = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-wall-full]")) document.documentElement.requestFullscreen?.().catch(() => {});
    if (e.target.closest?.("[data-wall-close]")) out();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && wall() && !document.fullscreenElement) { const a = $("[data-wall-close]"); if (a) location.hash = a.getAttribute("href"); } });

  return {
    /** The app has just drawn its page: a wall is sized and timed, and a form says what it opened with. */
    drawn() {
      const w = wall();
      if (!w) { clearTimeout(next); wallAt = null; lost = false; if (!$("[data-page-form]")) took = null; else if (form().dataset.first) said(form().dataset.first); return; }
      if (wallAt !== address()) { wallAt = address(); checkedAt = new Date(); lost = false; near(); later(CHECK); }
      say(); fit();
      document.fonts?.ready.then(() => { if (w === wall()) fit(); });
    },
  };
}
