/**
 * The owner's own LLM on the page (docs/build/BUILD.md): "Build it" on a gap, the panel it is connected in, and the moment it is seen.
 *
 * Build it opens the hand-over in the place it was pressed (lib/built_page.js giveClaude). With nothing connected that is "Connect your LLM" with
 * their request kept. The first call their LLM makes turns the same place into handing that same gap over, and the button in the bar into "Your LLM",
 * with nothing else on the screen drawn again. No key is made or shown here: their LLM signs in (lib/connect.js). We never ask for a login of theirs.
 *
 *   mountLlm({ api, view, took, showSignin, gave }) -> { shown(), handed(), give(give) }
 *        view(): the app's view; took(next): it changed; shown(): the panel is open, so it is opened again once the page is drawn
 *        gave(): a hand-over stands on the page, or the connection was seen, so what is written for it is looked for from now on (assets/made.js)
 *        wrote(request, piece): the piece that was written while the hand-over of that request stood open
 *        handed(): a request has been handed over in this page; give(g): the hand-over for something just said, under the box it was said in
 */
import { KEPT, giveClaude } from "/lib/built_page.js";
import { llmButton, mcpInside } from "/lib/owner_page.js";

/** How often the open panel looks for their first call, and for how many looks at most: ten minutes. Every look costs a call. */
const LOOK = 2500, LOOKS = 240, FAIL = "That didn't go through. Try it again.";
const $ = (s, from = document) => from.querySelector(s);
const html = (s) => { const t = document.createElement("template"); t.innerHTML = s; return t.content.firstElementChild; };

export function mountLlm({ api, view, took, showSignin, gave = () => {} }) {
  let left = 0;            // the looks this opening of the panel still has
  let copied = false, asking = false, placing = false;
  const open = new Map();   // the gaps handed over in this page, by the id on their button
  let under = null;         // the last thing said in a box that has no row of its own yet
  const ai = () => view()?.ai ?? null;
  const setAi = (x) => { const v = view(); if (v) took({ ...v, ai: x, ...(v.yours ? { yours: { ...v.yours, ai: x } } : {}) }); };

  // ── the hand-over, where it was pressed ──
  const doneFor = (g) => { const a = (view()?.answers ?? []).find((x) => x.gap === g.id); return a ? { id: a.id, name: a.name, on: a.on } : (view()?.pieces ?? []).find((p) => p.id === g.wrote) ?? g.done ?? null; };
  const panel = (g) => html(g.can === false ? `<section class="gv" data-give="${CSS.escape(g.id)}"><p>${KEPT}</p></section>` : giveClaude(g, { on: Boolean(ai()?.used), done: doneFor(g) }));
  /** One filled button on the screen: the hand-over's own. */
  const quiet = (at) => { for (const b of document.querySelectorAll("button.ow-yes[data-gap-build], [data-gap-form] button.ow-yes")) if (!at.contains(b)) b.classList.replace("ow-yes", "ow-save"); };
  function place() {
    for (const [id, g] of open) {
      // Build has one gap in two places, what they said last and its row: it opens where it was pressed
      const all = [...document.querySelectorAll("[data-gap-build]")].filter((x) => x.dataset.gapBuild === id || x.dataset.gapBuild === g.id), b = all.find((x) => Boolean(x.closest("tr")) === g.row) ?? all[0];
      // built since: its own row says so, and a later press starts afresh
      if (!b && (view()?.answers ?? []).some((x) => x.gap === g.id)) open.delete(id);
      if (!b || b.hidden) continue;
      b.hidden = true;
      const made = panel(g), row = b.closest("tr");
      if (row) { const tr = document.createElement("tr"), td = document.createElement("td"); tr.className = "gv-tr"; td.colSpan = row.children.length; td.append(made); tr.append(td); row.after(tr); }
      else (b.closest("[data-gap-row]") ?? b.parentElement).append(made);
      quiet(made);
    }
    // one that is built is not handed over again on the next screen with a box to say something in, and where what was said has a screen of its own it stands there already
    if (under && under.at !== location.hash && doneFor(under)) under = null;
    const form = under && $("[data-gap-form]:not([data-instead])");
    if (form && !$(`[data-give="${CSS.escape(under.id)}"]`)) { const made = panel(under); form.after(made); quiet(made); }
  }
  // Today's right side and a whole page are drawn again under them: what was open is put back
  new MutationObserver(() => { if (placing || (!open.size && !under)) return; placing = true; requestAnimationFrame(() => { placing = false; place(); }); }).observe($("#app"), { childList: true, subtree: true });

  /** Each hand-over again, as its own words and the connection now make it. */
  const redraw = () => { for (const at of document.querySelectorAll("[data-give][data-give-words]")) if (!at.hasAttribute("data-give-done")) at.replaceWith(html(giveClaude({ id: at.dataset.give, words: at.dataset.giveWords, title: at.dataset.giveTitle }, { on: Boolean(ai()?.used), again: at.hasAttribute("data-give-again") }))); };
  const bar = () => { const b = $("[data-llm]"), next = b && html(llmButton(view())); if (next) b.replaceWith(next); };

  // ── the panel ──
  const dialog = () => $("[data-mcp-dialog]");
  const state = (words) => { const at = $("[data-mcp-state]"); if (at) at.textContent = words; };
  /** The panel as the connection now makes it. */
  const fill = () => { const d = dialog(); if (d) { d.innerHTML = mcpInside(ai() ?? {}); document.dispatchEvent(new Event("llm-panel")); } };
  function show() {
    const d = dialog();
    if (!d) return;
    if (!d.open) d.showModal();
  }
  /** Their first call, seen: the same place hands the same gap over, and the panel closes if that is what they were waiting for. */
  function seen() {
    setAi({ on: true, used: true, said: "Connected. It was seen just now." });
    bar(); redraw(); fill(); gave();
    const d = dialog(), give = $("[data-give][data-give-on]");
    if (d?.open && give) d.close();
    else state("Connected. Press Build it on anything you want built.");
    if (give) { $("button, a", give)?.focus({ preventScroll: true }); const r = give.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) give.scrollIntoView({ block: "center" }); }
  }
  // asked only while the panel is open and nothing has connected yet, and ten minutes at most: closed, nothing is asked but once on coming back
  // from their LLM's own window, where a request waits for the connection
  setInterval(() => { if (!document.hidden && dialog()?.open) void look(); }, LOOK);
  addEventListener("focus", () => { if ($("[data-give] [data-mcp-open]")) void look(); });
  async function look() {
    if (asking || !ai() || ai().used || left <= 0) return;
    asking = true;
    if (--left === 0) state("Nothing has connected yet. Once it has, close this and open it again.");
    const { status, data } = await api("GET", null, "?ai=1").catch(() => ({ status: 0, data: {} }));
    asking = false;
    if (status === 401) return showSignin();
    if (status === 200 && data.ai?.on && data.ai.seen && ai() && !ai().used) seen();
  }

  document.addEventListener("click", async (e) => {
    const build = e.target.closest?.("[data-gap-build]");
    if (build) {
      build.disabled = true;
      const id = build.dataset.gapBuild, { status, data } = await api("POST", { gap: { do: "build", id } });
      build.disabled = false;
      if (status === 401) return showSignin();
      if (status !== 200) { const said = $("[data-gap-said], [data-yours-said], [data-td-said]"); if (said) said.textContent = data.say ?? FAIL; return; }
      if (data.view) took({ ...data.view, ai: ai() ?? data.view.ai });
      open.set(id, { ...data.give, row: Boolean(build.closest("tr")) });
      place(); gave();
      return $(`[data-give="${CSS.escape(data.give.id)}"] :is(button, a)`)?.focus({ preventScroll: true });
    }
    if (e.target.closest?.("[data-mcp-open]")) {
      left = LOOKS;
      fill(); show();
      return;
    }
    if (e.target.closest?.("[data-mcp-close]")) return dialog()?.close();
    const said = $("[data-mcp-said]");
    const copy = e.target.closest?.("[data-mcp-copy]");
    if (copy) {
      // copied outside the panel: it says so there, with what comes next
      const here = copy.closest("[data-give]")?.querySelector("[data-give-said]"), tell = here ?? said;
      try { await navigator.clipboard.writeText(copy.dataset.mcpCopy); if (here) copied = true; if (tell) tell.textContent = here ? "Copied. Paste it to your LLM. What it builds shows up here." : "Copied."; }
      catch { if (tell) tell.textContent = here ? copy.dataset.mcpCopy : "Select the line and copy it."; }
      return;
    }
    if (e.target.closest?.("[data-mcp-off]")) {
      if (!confirm("Turn it off? Every LLM connected to your business stops reading it now.")) return;
      const { status, data } = await api("POST", { mcp: { do: "off" } });
      if (status === 401) return showSignin();
      if (status === 200) { setAi({ on: false, used: false, said: "Not connected yet." }); bar(); redraw(); left = LOOKS; fill(); }
      const now = $("[data-mcp-said]");
      if (now) now.textContent = status === 200 ? data.mcp.said : (data.say ?? FAIL);
    }
  });
  return { shown: () => Boolean(dialog()?.open), show, handed: () => copied,
    // what was written while this page waited, for a request its writer didn't name: the hand-over goes on saying so when the page is drawn again
    wrote(request, piece) { for (const g of [...open.values(), under]) if (g?.id === request) g.wrote = piece; },
    give(g) { under = { ...g, at: location.hash }; place(); gave(); $(`[data-give="${CSS.escape(g.id)}"]`)?.scrollIntoView({ block: "nearest" }); } };
}
