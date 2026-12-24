// A piece of software at work in the browser (lib/software_page.js draws it, lib/software_door.js answers). A press sends what the button
// carries and the screen comes back as it stands, with what was done in one line and Undo beside it. A draft being tried keeps nothing on
// the server: its answers, its changes and every press on it are held here and sent again each time, until it is turned on.
import { closeThing, onPhone, openThing } from "/assets/three-part.js";

const LOST = "The connection dropped, so that wasn't kept. Try it again.";
const UNSURE = "The connection dropped, so I can't tell if that was kept. It shows as it was before.";
const $ = (s, el = document) => el.querySelector(s);

/** api(method, body, query) -> { status, data }; signin(); today(); html(html): what the open screen now holds; went(): Today is no longer as it was;
 *  fresh(): the open room drawn again as it stands. */
export function mountSoftware({ api, signin, today, address, html, went, fresh }) {
  const root = () => $("[data-software]"), drafting = () => root()?.hasAttribute("data-sw-draft"), view = () => root()?.dataset.view ?? "";
  let turn = 0, undo = null, draft = null, dragged = null, file = null;

  // ── the draft, held here ──
  const saved = "hub-draft";
  function draftNow() {
    const sp = new URLSearchParams(address() ?? ""), words = sp.get("words") ?? "";
    if (draft?.words === words) return draft;
    let kept = null; try { kept = JSON.parse(sessionStorage.getItem(saved)); } catch { /* nothing held */ }
    return (draft = kept?.words === words ? kept : { words, gap: sp.get("gap"), answers: {}, changes: [], presses: [] });
  }
  const hold = () => { try { sessionStorage.setItem(saved, JSON.stringify(draft)); } catch { /* a private window */ } };

  // ── drawing ──
  function say(words, back = null, bad = false) {
    const el = $("[data-sw-said]"); if (!el) return;
    undo = back; el.textContent = words ?? ""; el.classList.toggle("is-bad", bad); el.classList.toggle("is-on", Boolean(words));
    if (back) { const b = Object.assign(document.createElement("button"), { type: "button", className: "ws-btn", textContent: "Undo" }); b.dataset.swUndo = ""; el.append(" ", b); }
  }
  /** The screen as it now stands, with each part scrolled where it was and whoever was typing left there. */
  function put(next, { open = null, focus = null, went = false } = {}) {
    const was = root()?.closest("[data-room-body]"); if (!was) return;
    const at0 = (p) => (p === "left" ? ".hb-l" : `[data-tp="software"] [data-tp-${p}]`), parts = ["left", "middle", "right"], at = parts.map((p) => $(at0(p), was)?.scrollTop ?? 0), board = $(".sw-board", was)?.scrollLeft ?? 0, y = scrollY, up = $('[data-tp="software"] > .tp', was)?.classList.contains("is-open"), key = new URLSearchParams(view()).get("key"), on = document.activeElement?.id;
    const box = document.createElement("template"); box.innerHTML = next; const now = box.content.firstElementChild; if (!now) return;
    if ($(".tp-m.is-week", was)) { $(".tp-m", now)?.classList.add("is-week"); $("[data-sw-week]", now)?.setAttribute("aria-expanded", "true"); }
    if (was.classList.contains("is-talk")) { now.classList.add("is-talk"); const b = $("[data-bs-unfold]", now); if (b) { b.setAttribute("aria-expanded", "true"); b.textContent = "Done changing"; } }
    // somebody on "How it's built" stays there while they change it
    const map = $('[data-bs-tab="map"][aria-selected="true"]', was) && !went;
    was.replaceWith(now); html(next);
    if (map) $('[data-bs-tab="map"]', now)?.click();
    const same = new URLSearchParams(view()).get("key") === key;
    parts.forEach((p, i) => { const el = $(at0(p), now); if (el && (p !== "right" || same) && !(p === "middle" && $("[data-sw-five]", was) && !$("[data-sw-five]", now))) el.scrollTop = at[i]; });
    if ($(".sw-board", now)) $(".sw-board", now).scrollLeft = board;
    const tp = $('[data-tp="software"] > .tp', now);
    if (open === true && !up) { tp?.classList.remove("is-open"); openThing($('[data-tp="software"]', now)); }
    else if (tp) { tp.classList.toggle("is-open", open ?? up); if (same) scrollTo({ top: y, behavior: "instant" }); }
    (focus ? $(focus, now) : on ? document.getElementById(on) : null)?.focus({ preventScroll: true });
  }
  const settled = (r) => (r.status === 401 ? (signin(), true) : false);

  /** Open something: a screen, a group, a thing, a day. */
  async function go(query, from) {
    const mine = ++turn, thing = /(^|&)(key|place|add)=/.test(query), frame = root();
    from?.closest(".sw-card, .sw-stop, tr, li")?.classList.add("is-open");
    if (drafting()) { const r = await api("POST", { software: { do: "look", ...draftNow(), view: query, today: today() } }); if (mine !== turn || settled(r)) return; if (!r.data.html) return say(r.data.say ?? LOST, null, true); return put(r.data.html, { open: thing, went: true }); }
    const at = `app=${encodeURIComponent(frame.dataset.software)}${query ? `&${query}` : ""}`, r = await api("GET", null, `?business=${encodeURIComponent(at)}&today=${today()}`);
    if (mine !== turn || settled(r)) return;
    if (r.status !== 200) return say("That didn't open. Check your connection and try again.", null, true);
    history.pushState(null, "", `#business?${at}`);
    put(r.data.html, { open: thing });
  }

  /** One press, sent. tell: where a refusal is said, when it is a form's. */
  async function press(body, { tell = null, busy = null, open = null } = {}) {
    if (busy) busy.setAttribute("aria-busy", "true");
    const wrong = (words) => (tell ? (tell.textContent = words) : say(words, null, true));
    try {
      if (drafting()) return await tryIt({ ...draftNow(), presses: [...draftNow().presses, body], last: "presses" }, { wrong, open });
      const r = await api("POST", { software: { ...body, id: root().dataset.software || body.id, view: view(), today: today() } });
      if (settled(r)) return null;
      if (r.status === 0 || r.status >= 500) { wrong(r.status ? r.data.say ?? LOST : UNSURE); return null; }
      if (r.status !== 200) { if (r.data.html) { put(r.data.html); say(r.data.say, null, true); } else wrong(r.data.say ?? LOST); return { no: r.data }; }
      went();
      if (r.data.card) return r.data;
      if (r.data.open && r.data.open !== location.hash) history[body.do === "off" ? "pushState" : "replaceState"](null, "", r.data.open);
      if (r.data.html) put(r.data.html, { open }); else if (body.do === "off") { const el = root().querySelector(".hb-sw") ?? root().querySelector(".tp-w"); el.innerHTML = '<p class="ws-empty">It is out, and everything entered in it is kept.</p>'; }
      say(r.data.said, r.data.undo);
      return r.data;
    } finally { busy?.removeAttribute("aria-busy"); }
  }
  /** The draft worked out again with something more in it. What it could not take is let go. */
  async function tryIt(next, { wrong = (w) => say(w, null, true), open = null } = {}) {
    const mine = ++turn, r = await api("POST", { software: { do: "look", ...next, view: view(), today: today() } });
    if (settled(r)) return null;
    if (!r.data.html) { wrong(r.data.say ?? LOST); return null; }
    if (r.data.refused) { wrong(r.data.said); return { no: r.data }; }
    if (mine !== turn) return null;
    draft = next; hold(); put(r.data.html, { open }); say(r.data.said, next.presses.length || next.changes.length ? { draft: true } : null);
    return r.data;
  }
  async function turnOn(b) {
    b.setAttribute("aria-busy", "true");
    const d = draftNow(), r = await api("POST", { software: { do: "on", ...d, today: today() } });
    b.removeAttribute("aria-busy");
    if (settled(r)) return;
    if (r.status !== 200) return say(r.status ? r.data.say ?? LOST : UNSURE, null, true);
    draft = null; try { sessionStorage.removeItem(saved); } catch { /* nothing held */ }
    history.replaceState(null, "", r.data.open); went(); put(r.data.html, { open: false }); say(r.data.said, r.data.undo); scrollTo({ top: 0, behavior: "instant" });
  }

  /** A press on Today or Built: done there, and the row goes. */
  async function pressHere(body, b) {
    b.setAttribute("aria-busy", "true");
    const { app, made, ...rest } = body, r = await api("POST", made ? { made } : { software: { id: app, ...rest, today: today() } });
    b.removeAttribute("aria-busy");
    if (settled(r)) return;
    if (r.status === 200) await fresh();
    let el = $("[data-sw-said]"); if (!el) { el = Object.assign(document.createElement("div"), { className: "sw-said" }); el.dataset.swSaid = ""; el.setAttribute("role", "status"); document.body.append(el); }
    if (r.status !== 200) return say(r.status ? r.data.say ?? LOST : UNSURE, null, true);
    say(r.data.said); const back = made && r.data.undo ? { made: r.data.undo } : r.data.undo;
    if (back) { const u = Object.assign(document.createElement("button"), { type: "button", className: "ws-btn", textContent: "Undo" }); u.dataset.swNow = JSON.stringify(back); el.append(" ", u); }
  }
  document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-sw-now]"); if (b) pressHere(JSON.parse(b.dataset.swNow), b); });
  addEventListener("hashchange", () => document.querySelector("body > [data-sw-said]")?.remove());

  // ── what is pressed ──
  const of = (el) => el.closest("[data-of]"), boxes = (form) => Object.fromEntries([...form.querySelectorAll("[name]")].filter((x) => x.value.trim()).map((x) => [x.name, x.value]));
  document.addEventListener("click", async (e) => {
    const at = e.target.closest?.("[data-software]"), b = e.target.closest?.("button, a[data-sw-go]");
    if (!at || !b) return;
    if (b.dataset.swGo != null) return go(b.dataset.swGo, b);
    if (b.dataset.sw) return press(JSON.parse(b.dataset.sw), { busy: b, open: JSON.parse(b.dataset.sw).do === "gone" ? false : null });
    if (b.dataset.swOn != null) return turnOn(b);
    if (b.dataset.swUndo != null) {
      if (undo?.draft) { const d = draftNow(), last = d.last === "changes" && d.changes.length ? "changes" : d.presses.length ? "presses" : "changes"; const ok = await tryIt({ ...d, [last]: d[last].slice(0, -1) }); if (ok && !ok.no) say("Undone.", draftNow().presses.length ? { draft: true } : null); return; }
      const back = undo; if (!back) return;
      return press(back, { busy: b });
    }
    if (b.dataset.swKeep != null) { const words = $("[data-sw-change] [name=words]").value; if (drafting()) return; return press({ do: "change", words }, { busy: b }); }
    if (b.dataset.swLeave != null) { $("[data-sw-look]").innerHTML = ""; $("[data-sw-change] [name=words]").focus(); return; }
    if (b.dataset.swPasted != null) return press({ do: "paste", text: file ?? $("[data-sw-paste] [name=text]").value }, { busy: b, tell: $("[data-sw-paste] .sw-err") });
    if (b.dataset.swPrint != null) return print();
    if (b.dataset.swWeek != null) { const m = b.closest(".tp-m"), on = m.classList.toggle("is-week"); b.setAttribute("aria-expanded", String(on)); return; }
    if (b.dataset.swEdit != null) { const w = b.closest("[data-sw-w]"); b.hidden = true; b.nextElementSibling.hidden = false; const i = w.querySelector("[data-sw-field]"); i.focus(); if (i.select) i.select(); return; }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest?.("[data-software] [data-tp-back]")) return;
    closeThing($('[data-tp="software"]'));
    // the address goes back to the list too, so opening it again opens the list
    const sp = new URLSearchParams(view()); for (const k of ["key", "place", "add"]) sp.delete(k);
    root().dataset.view = sp.toString(); if (!drafting()) history.replaceState(null, "", `#business?app=${encodeURIComponent(root().dataset.software)}${sp.size ? `&${sp}` : ""}`);
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target, tell = f.querySelector?.(".sw-err"), b = f.querySelector?.("button:not([type=button])");
    if (!f.closest?.("[data-software]")) return;
    e.preventDefault(); if (tell) tell.textContent = "";
    if (f.matches("[data-sw-add]")) { const r = await press({ do: "add", values: boxes(f) }, { tell, busy: b, open: true }); if (r?.no?.field) f.querySelector(`[name="${r.no.field}"]`)?.focus(); return; }
    if (f.matches("[data-sw-place]")) return press({ do: "add", of: f.dataset.swPlace, values: { [f.dataset.keyname]: f.querySelector("input").value } }, { tell, busy: b });
    if (f.matches("[data-sw-form]")) { const body = JSON.parse(f.dataset.swForm), i = f.querySelector("input"); if (i.value.trim()) { body.values[i.name] = i.value.trim(); body.was[i.name] = null; } return press(body, { busy: b }); }
    if (f.matches("[data-sw-rate]")) { const v = Number(f.querySelector("input").value.replace(/[$,\s]/g, "")); return v > 0 ? press({ do: "change", words: `$${v} an hour` }, { busy: b }) : f.querySelector("input").focus(); }
    if (f.matches("[data-sw-more]")) { const by = f.querySelector("input").value; return press({ do: "set", key: f.dataset.key, values: {}, more: { p: f.dataset.swMore, by } }, { busy: b }); }
    if (f.matches("[data-sw-five]")) {
      const rows = [...f.querySelectorAll("[data-sw-line]")], full = rows.filter((r) => Object.keys(boxes(r)).length), r = await press({ do: "rows", lines: full.map(boxes) }, { tell, busy: b });
      if (r?.no?.line != null) full[r.no.line]?.querySelector(r.no.field ? `[name="${r.no.field}"]` : "input")?.focus();
      return;
    }
    if (f.matches("[data-sw-paste]")) return readIt(f.querySelector("textarea").value, tell, b);
    if (f.matches("[data-sw-change]")) {
      const words = f.querySelector("textarea").value.trim(), out = $("[data-sw-look]", f); if (!words) return f.querySelector("textarea").focus();
      if (drafting()) { const d = draftNow(); return tryIt({ ...d, changes: [...d.changes, words], last: "changes" }, { wrong: (w) => (out.textContent = w) }); }
      b.setAttribute("aria-busy", "true"); const r = await api("POST", { software: { do: "change", id: root().dataset.software, words, look: true, today: today() } }); b.removeAttribute("aria-busy");
      if (settled(r)) return; if (r.data.card) out.innerHTML = r.data.card; else { out.textContent = r.data.say ?? LOST; if (r.status === 422) api("POST", { software: { do: "change", id: root().dataset.software, words, today: today() } }); }
    }
  });
  async function readIt(text, tell, b) {
    if (!text.trim()) return $("[data-sw-paste] textarea")?.focus();
    if (drafting()) return press({ do: "paste", text }, { tell, busy: b });
    const r = await api("POST", { software: { do: "paste", id: root().dataset.software, text, look: true, today: today() } });
    if (settled(r)) return; if (r.data.card) $("[data-sw-read]").innerHTML = r.data.card; else tell.textContent = r.data.say ?? LOST;
  }
  document.addEventListener("change", async (e) => {
    const x = e.target; if (!x.closest?.("[data-software]")) return;
    if (x.dataset.swAsk) { const d = draftNow(); return tryIt({ ...d, answers: { ...d.answers, [x.dataset.swAsk]: x.value } }); }
    if (x.dataset.swField) {
      const p = x.dataset.swField, was = x.dataset.was || null, thing = of(x), value = x.value === "" ? null : x.value;
      const r = await press({ do: "set", of: thing.dataset.of, key: thing.dataset.key, values: { [p]: value }, was: { [p]: was } });
      if (!r || r.no) x.focus();
      return;
    }
    if (x.dataset.swFile != null && x.files[0]) {
      const tell = $("[data-sw-paste] .sw-err"); tell.textContent = "";
      try { const { readFile } = await import("/lib/formats.js"); const got = await readFile(await x.files[0].arrayBuffer(), { apart: true }); if (got.ask) { tell.textContent = got.ask; return; } file = (got.sheets ?? []).map((q) => q.text).sort((a, b) => b.length - a.length)[0] ?? ""; }
      catch { tell.textContent = "I couldn't read that file. Save it as Excel or CSV and send it again."; return; }
      return readIt(file, tell);
    }
  });
  // opened to change and left as it was: it reads as words again
  document.addEventListener("focusout", (e) => { const x = e.target, w = x.closest?.("[data-sw-w]"); if (!w || !x.dataset.swField || x.value !== (x.dataset.was ?? "")) return; w.querySelector("[data-sw-edit]").hidden = false; x.parentElement.hidden = true; });
  document.addEventListener("keydown", (e) => { const x = e.target; if (e.key === "Escape" && x.closest?.("[data-sw-w]") && x.dataset.swField) { x.value = x.dataset.was ?? ""; x.blur(); } });
  document.addEventListener("input", (e) => { if (e.target.matches?.("[data-sw-paste] textarea")) file = null; });
  // ── moved by hand: a press on the thing does the same without a mouse ──
  document.addEventListener("dragstart", (e) => { const c = e.target.closest?.(".sw-card[draggable]"); if (!c) return; dragged = c.dataset.key; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragged); c.classList.add("is-lifted"); });
  document.addEventListener("dragend", (e) => { e.target.closest?.(".sw-card")?.classList.remove("is-lifted"); document.querySelectorAll(".is-over-drop").forEach((x) => x.classList.remove("is-over-drop")); dragged = null; });
  document.addEventListener("dragover", (e) => { const d = dragged && e.target.closest?.("[data-drop]"); document.querySelectorAll(".is-over-drop").forEach((x) => x !== d && x.classList.remove("is-over-drop")); if (d) { e.preventDefault(); d.classList.add("is-over-drop"); } });
  document.addEventListener("drop", (e) => {
    const d = dragged && e.target.closest?.("[data-drop]"); if (!d) return;
    e.preventDefault(); const card = document.querySelector(`.sw-card[data-key="${CSS.escape(dragged)}"]`), key = dragged;
    (d.querySelector("ul") ?? d).append(card);   // it lands at once; the screen that comes back says where it stands
    press({ do: "set", key, values: JSON.parse(d.dataset.drop) }).then((r) => { if (!r || r.no) go(view()); });
  });
  /** After the page is drawn: a draft with answers or presses held here is shown as it was left. */
  return { drawn() { if (!drafting()) return; const d = draftNow(); if (d.presses.length || d.changes.length || Object.keys(d.answers).length) tryIt(d); } };
}
