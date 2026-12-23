/**
 * Build in the browser (lib/build_stage.js, docs/build/BUILD.md): what an owner moves on a piece of their software changes its rows at
 * once, and the server says the same a moment later. What is being tried is kept in the address, so a page left and opened again
 * is where it was.
 *
 *   mountBuild({ api, load, taken, showSignin })
 *        load(hash)        the screen of an address from the server, and the address becomes it: { status, html }
 *        taken(data, line) an answer that changed what is kept: the app draws it as it now stands and says so
 */
import { lineSaid, passes, priceSaid, workForm } from "/lib/build_stage.js";

const $ = (s, at = document) => at.querySelector(s);
const FAIL = "That didn't go through. Try it again.";

export function mountBuild({ api, load, taken, showSignin }) {
  let asked = 0, held = false, late = null, open = false, talk = { at: null, lines: [] };
  const stage = () => $("[data-bs][data-at]"), said = (t) => { const p = $("[data-yours-said]"); if (p) p.textContent = t; };
  const tries = () => { try { return JSON.parse(stage()?.dataset.as || "{}"); } catch { return {}; } };
  const tabNow = () => $('[data-bs-tab][aria-selected="true"]')?.dataset.bsTab ?? "app";
  const hashOf = (as, more = {}) => `#business?${new URLSearchParams({ build: stage().dataset.at, ...(Object.keys(as).length ? { as: JSON.stringify(as) } : {}), ...more })}`;

  /** The screen as the server now has it, in place: where they were typing, scrolled and pressing stays. */
  function put(html) {
    const old = $("[data-bs]"), box = document.createElement("template");
    box.innerHTML = html;
    const next = box.content.querySelector("[data-bs]");
    if (!old || !next) return;
    const on = document.activeElement, words = $("textarea", old), at = [".hb-l", "[data-tp-middle]", ".hb-map"].map((s) => [s, $(s, old)?.scrollTop ?? 0, $(s, old)?.scrollLeft ?? 0]);
    const where = !old.contains(on) ? null : on.id ? `#${CSS.escape(on.id)}` : on.dataset.knob ? `[data-knob="${on.dataset.knob}"]:checked` : null;
    const caret = words && on === words ? words.selectionStart : 0, typed = words?.value ?? "", y = scrollY;
    old.replaceWith(next);
    dress();
    if (typed && $("textarea", next)) $("textarea", next).value = typed;
    for (const [s, top, left] of at) { const el = $(s, next); if (el) { el.scrollTop = top; el.scrollLeft = left; } }
    if (where) { const el = $(where, next); el?.focus({ preventScroll: true }); if (el?.matches("textarea")) el.setSelectionRange(caret, caret); }
    if (scrollY !== y) scrollTo({ top: y, behavior: "instant" });
  }
  /** What only this page knows: what was said and done since it opened, and whether the controls are folded out on a phone. */
  function dress() {
    const box = $("[data-bs-talk]:not([data-own-talk])"), fold = $("[data-bs-fold]");
    if (fold) { fold.setAttribute("aria-expanded", String(open)); fold.textContent = open ? "Less" : "More"; }
    if (!box || talk.at !== stage()?.dataset.at) return;
    box.dataset.ownTalk = "";
    for (const [mine, theirs, missed] of talk.lines) {
      const a = document.createElement("p"), b = document.createElement("p");
      a.className = "hb-said"; a.textContent = mine; b.className = "hb-line"; b.textContent = theirs;
      box.append(a, b);
      if (missed) { const c = document.createElement("p"); c.className = "hb-line hb-missed"; c.textContent = missed; box.append(c); }
    }
    if (talk.lines.length) box.scrollIntoView({ block: "nearest" });
  }
  const nowOn = () => Number(($("[data-bs-live]")?.textContent ?? "").replace(/\D/g, "") || NaN);

  /** Asked again with what is now tried; the newest answer wins, and one that comes while a thumb is held waits for it. */
  async function ask(hash) {
    const mine = ++asked;
    $("[data-bs]")?.classList.add("is-working");
    const r = await load(hash);
    if (mine !== asked) return false;
    $("[data-bs]")?.classList.remove("is-working");
    if (r.status === 401) { showSignin(); return false; }
    if (r.status !== 200) { said("That didn't reach us, so what you see may not be worked out yet. Move it again."); return false; }
    if (held) late = r.html; else put(r.html);
    return true;
  }
  const move = (id, v) => { const as = { ...tries(), [id]: v }; stage().dataset.as = JSON.stringify(as); return ask(hashOf(as, tabNow() === "map" ? { tab: "map" } : {})); };

  const valueOf = (el) => (el.type !== "range" ? el.value : el.dataset.stops ? Number(el.dataset.stops.split(",")[Number(el.value)]) : Number(el.value));
  /** While the thumb moves: the figure beside it, and the rows it takes off and puts back, where every row is here to move. */
  function slid(el) {
    const t = lineSaid(valueOf(el), el.dataset.unit), out = $(`output[for="${el.id}"]`);
    if (out) out.textContent = t;
    el.setAttribute("aria-valuetext", t);
    const table = $("[data-bs-table]");
    if (table?.dataset.whole !== "1") return;
    const lines = [...document.querySelectorAll("[data-bs-knobs] input[type=range][data-op]")].map((x) => ({ id: x.dataset.knob, op: x.dataset.op, line: "flip" in x.dataset ? -valueOf(x) : valueOf(x) }));
    let n = 0;
    shut();
    for (const row of table.tBodies[0].rows) { const k = JSON.parse(row.dataset.k || "{}"), on = lines.every((l) => !Object.hasOwn(k, l.id) || passes(k[l.id], l.op, l.line)); row.hidden = !on; n += on; }
    const none = $("[data-bs-none]"), live = $("[data-bs-live]");
    if (none) none.hidden = n > 0;
    if (live) live.textContent = `${n.toLocaleString("en-US")} now`;
  }
  document.addEventListener("input", (e) => { if (e.target.matches?.("[data-bs] input[type=range][data-knob]")) slid(e.target); });
  document.addEventListener("change", (e) => { if (e.target.matches?.("[data-bs] [data-knob]")) move(e.target.dataset.knob, valueOf(e.target)); });
  document.addEventListener("pointerdown", (e) => { if (e.target.matches?.("[data-bs] input[type=range]")) held = true; });
  for (const up of ["pointerup", "pointercancel"]) document.addEventListener(up, () => { if (!held) return; held = false; if (late) { put(late); late = null; } });

  function show(tab) {
    for (const b of document.querySelectorAll("[data-bs-tab]")) { const on = b.dataset.bsTab === tab; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; $(`#bs-p-${b.dataset.bsTab}`).hidden = !on; }
  }
  document.addEventListener("keydown", (e) => {
    const b = e.target.closest?.("[data-bs-tab]");
    if (!b || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const all = [...document.querySelectorAll("[data-bs-tab]")], to = all[(all.indexOf(b) + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    show(to.dataset.bsTab); to.focus();
  });

  /** One ask that changes what is kept, and what came of it, or null with the reason said. */
  async function send(build, button, line = null) {
    if (button) button.disabled = true;
    const { status, data } = await api("POST", { build });
    if (button?.isConnected) button.disabled = false;
    if (status === 401) { showSignin(); return null; }
    if (status !== 200) { if (line) line.textContent = data.say ?? FAIL; else said(data.say ?? FAIL); return null; }
    return data;
  }
  const PRESS = [["data-bs-on", () => ({ do: "on", at: stage().dataset.at, as: tries() })], ["data-bs-rename", (b) => ({ do: "rename", at: b.dataset.bsRename })], ["data-bs-off", (b) => ({ do: "off", name: b.dataset.bsOff })], ["data-bs-back-on", (b) => ({ do: "back_on", name: b.dataset.bsBackOn })], ["data-bs-unask", (b) => ({ do: "unask", id: b.dataset.bsUnask })]];
  document.addEventListener("click", async (e) => {
    const at = (s) => e.target.closest?.(s), tab = at("[data-bs-tab]");
    if (tab) return show(tab.dataset.bsTab);
    // a box on the drawing, or a row followed back: its rows come in under it, and the page stays where it is
    const box = at("[data-bs][data-at] .hb-map a.bw-n, [data-bs-go]");
    if (box && /[?&]build=/.test(box.getAttribute("href")) && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      const to = box.hasAttribute("data-bs-go") ? "[data-trace]" : "[data-bs-box]";
      if (await ask(box.getAttribute("href"))) $(to)?.scrollIntoView({ block: "nearest" });
      return;
    }
    const off = at("button[data-knob]");
    if (off) return void move(off.dataset.knob, off.dataset.v);
    const talkNow = at("[data-bs-unfold]");
    if (talkNow) { const on = $(".is-soft").classList.toggle("is-talk"); talkNow.setAttribute("aria-expanded", String(on)); talkNow.textContent = on ? "Done changing" : "Change it"; if (on) $("#sw-change")?.focus(); return; }
    // a box on a whole piece's drawing shows its rows under it; one of its screens opens on the other tab (assets/software.js)
    const node = at(".is-soft .hb-map a.bw-n");
    if (node) {
      e.preventDefault();
      if (node.dataset.swGo != null) return show("app");
      const id = decodeURIComponent(node.hash.replace("#box:", ""));
      for (const b of document.querySelectorAll("[data-soft-box]")) b.hidden = b.dataset.softBox !== id;
      for (const a of document.querySelectorAll(".is-soft .hb-map .bw-n")) { a.classList.toggle("is-here", a === node); if (a === node) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }
      return;
    }
    // the part of their sentence it left out, asked for as a change to it
    const part = at("[data-bs-part]");
    if (part) { const box = $("[data-bs-words]"); if (box) { box.value = part.dataset.bsPart; box.form.requestSubmit(); } return; }
    if (at("[data-bs-fold]")) { open = !open; return dress(); }
    if (at("[data-bs-undo]")) { talk.lines = []; stage().dataset.as = ""; return void ask(hashOf({})); }
    for (const [attr, what] of PRESS) { const b = at(`[${attr}]`); if (b) { const d = await send(what(b), b); if (d) { talk.lines = []; taken(d); } return; } }
    // the work on a row: its boxes open under it, one row at a time
    const work = at("[data-bs-work]");
    if (work) {
      const open = work.getAttribute("aria-expanded") === "true";
      shut();
      if (open) return;
      const tr = work.closest("tr"), w = JSON.parse(work.dataset.bsWork), line = document.createElement("tr");
      line.className = "hb-wr";
      line.innerHTML = `<td colspan="${tr.cells.length}">${workForm(w, $("th", tr).textContent)}</td>`;
      tr.after(line);
      work.setAttribute("aria-expanded", "true");
      const first = $("input, select, button", line);
      warn(line, w); line.addEventListener("input", () => warn(line, w));
      first.focus(); first.select?.();
      return;
    }
    if (at("[data-bs-shut]")) { const b = $('[data-bs-work][aria-expanded="true"]'); shut(); return b?.focus(); }
    const back = at("[data-bs-unrow]");
    if (back) { const d = await send({ do: "unrow", id: back.dataset.bsUnrow }, back); if (d) { await ask(location.hash); said(d.said); } }
  });
  const warn = (line, w) => { const p = $("[data-bs-price]", line), t = $("input[name=unit_price_usd]", line) ? priceSaid($("input[name=unit_price_usd]", line).value, w) : ""; p.textContent = t; p.hidden = !t; };
  function shut() { $(".hb-wr")?.remove(); $('[data-bs-work][aria-expanded="true"]')?.setAttribute("aria-expanded", "false"); }
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest?.("[data-bs-row]");
    if (!form) return;
    e.preventDefault();
    const tr = form.closest("tr").previousElementSibling, line = $("[data-bs-row-said]", form), args = Object.fromEntries(new FormData(form));
    // tried before it is on: it shows on the row as it would, and says it isn't kept
    if ($("[data-build]").dataset.buildState !== "on" || $("[data-bs-on]")) {
      const v = $("select", form)?.selectedOptions[0].text ?? Object.values(args)[0] ?? "", who = $(".hb-who > span", tr);
      $(".hb-did", who)?.remove();
      who.insertAdjacentHTML("beforeend", '<b class="hb-did"></b>');
      $(".hb-did", who).textContent = `${v ? `${$(".hb-money", form) ? "$" : ""}${v}. ` : ""}Not kept yet. Turn it on first.`;
      return shut();
    }
    const d = await send({ do: "row", list: $("[data-build]").dataset.build, kind: tr.dataset.kind, key: tr.dataset.key, args }, $("button[type=submit]", form), line);
    if (d) { await ask(location.hash); said(d.said); }
  });
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest?.("[data-bs-form]");
    if (!form) return;
    e.preventDefault();
    const box = $("[data-bs-words]", form), words = box.value.trim();
    if (!words) return box.focus();
    const d = await send({ do: "say", at: stage().dataset.at, as: tries(), words }, $("button[type=submit]", form), $("[data-bs-said]", form));
    if (!d) return;
    box.value = "";
    if (d.press) { const b = $(`[data-bs-${d.press}]`) ?? (d.press === "undo" ? $("[data-own-back]") : null); return b ? b.click() : void ($("[data-bs-said]").textContent = { undo: "Nothing has been changed yet.", on: "It's on already.", off: "It isn't on yet." }[d.press]); }
    if (d.view) return taken(d);
    const was = nowOn();
    if (!await ask(hashOf(d.as))) return;
    const now = nowOn();
    if (talk.at !== stage().dataset.at) talk = { at: stage().dataset.at, lines: [] };
    const line = [words, `${d.heard}${now !== was && !Number.isNaN(now) && !Number.isNaN(was) ? ` ${now} on it now, ${was} before.` : ""}`, d.missed ?? ""];
    talk.lines.push(line);
    const box2 = $("[data-bs-talk]"); if (box2) { delete box2.dataset.ownTalk; const n = talk.lines; talk.lines = [line]; dress(); talk.lines = n; }
  });
  return { drawn: dress };
}
