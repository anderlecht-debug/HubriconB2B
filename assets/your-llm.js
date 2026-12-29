/**
 * The owner's own LLM on the page (docs/build/BUILD.md): "Build it" on a gap, the panel it is connected in, and the moment it is seen.
 *
 * Build it opens the hand-over in the place it was pressed (lib/built_page.js giveClaude). With nothing connected that is "Connect your LLM" with
 * their request kept. The first call from their key turns the same place into handing that same gap over, and the button in the bar into "Your LLM",
 * with nothing else on the screen drawn again. The key is shown once and kept only in this page. We never ask for a login of theirs.
 *
 *   mountLlm({ api, view, took, showSignin }) -> { shown(), handed(), give(give) }
 *        view(): the app's view; took(next): it changed; shown(): the panel is open, so it is opened again once the page is drawn
 *        handed(): a request has been handed over in this page; give(g): the hand-over for something just said, under the box it was said in
 */
import { KEPT, giveClaude } from "/lib/built_page.js";
import { llmButton, mcpMade } from "/lib/owner_page.js";

/** How often the open panel looks for their first call, and for how many looks at most: ten minutes. Every look costs a call. */
const LOOK = 2500, LOOKS = 240, FAIL = "That didn't go through. Try it again.";
const $ = (s, from = document) => from.querySelector(s);
const html = (s) => { const t = document.createElement("template"); t.innerHTML = s; return t.content.firstElementChild; };

export function mountLlm({ api, view, took, showSignin }) {
  let left = 0;            // the looks this opening of the panel still has
  let last = null, making = false, copied = false, asking = false, placing = false;
  const open = new Map();   // the gaps handed over in this page, by the id on their button
  let under = null;         // the last thing said in a box that has no row of its own yet
  const ai = () => view()?.ai ?? null;
  const setAi = (x) => { const v = view(); if (v) took({ ...v, ai: x, ...(v.yours ? { yours: { ...v.yours, ai: x } } : {}) }); };

  // ── the hand-over, where it was pressed ──
  const doneFor = (g) => { const a = (view()?.answers ?? []).find((x) => x.gap === g.id); return a ? { id: a.id, name: a.name, on: a.on } : g.done ?? null; };
  const panel = (g) => html(g.can === false ? `<section class="gv" data-give="${CSS.escape(g.id)}"><p>${KEPT}</p></section>` : giveClaude(g, { on: Boolean(ai()?.used), done: doneFor(g) }));
  /** One filled button on the screen: the hand-over's own. */
  const quiet = (at) => { for (const b of document.querySelectorAll("button.ow-yes[data-gap-build], [data-gap-form] button.ow-yes")) if (!at.contains(b)) b.classList.replace("ow-yes", "ow-save"); };
  function place() {
    for (const [id, g] of open) {
      // Build has one gap in two places, what they said last and its row: it opens where it was pressed
      const all = [...document.querySelectorAll("[data-gap-build]")].filter((x) => x.dataset.gapBuild === id || x.dataset.gapBuild === g.id), b = all.find((x) => Boolean(x.closest("tr")) === g.row) ?? all[0];
      if (!b || b.hidden) continue;
      b.hidden = true;
      const made = panel(g), row = b.closest("tr");
      if (row) { const tr = document.createElement("tr"), td = document.createElement("td"); tr.className = "gv-tr"; td.colSpan = row.children.length; td.append(made); tr.append(td); row.after(tr); }
      else (b.closest("[data-gap-row]") ?? b.parentElement).append(made);
      quiet(made);
    }
    const form = under && $("[data-gap-form]");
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
  function show() {
    const d = dialog();
    if (!d) return;
    if (last) {
      const m = $("[data-mcp-made]", d); m.innerHTML = mcpMade(last); m.hidden = false;
      state("Your key is made. It shows only here, so copy it now.");
      for (const b of d.querySelectorAll("[data-mcp-make], [data-mcp-off]")) b.hidden = false;
    }
    if (!d.open) d.showModal();
  }
  async function key() {
    making = true;
    const { status, data } = await api("POST", { mcp: { do: "key" } });
    making = false;
    if (status === 401) return showSignin();
    const said = $("[data-mcp-said]");
    if (status !== 200) { state("No key was made."); if (said) said.textContent = data.say ?? "No key was made. Try again in a minute."; return; }
    last = data.mcp;
    setAi({ on: true, used: false, said: "Your key is made. No LLM has used it yet." }); bar(); redraw();
    show();
    if (said) said.textContent = data.mcp.said;
  }
  /** Their first call, seen: the same place hands the same gap over, and the panel closes if that is what they were waiting for. */
  function seen() {
    setAi({ on: true, used: true, said: "Connected. It was seen just now." });
    bar(); redraw();
    const d = dialog(), give = $("[data-give][data-give-on]");
    if (d?.open && give) d.close();
    else if (d?.open) { const m = $("[data-mcp-made]", d); m.innerHTML = ""; m.hidden = true; state("Connected. Press Build it on anything you want built."); const said = $("[data-mcp-said]"); if (said) said.textContent = ""; }
    last = null;
    if (give) { $("button, a", give)?.focus({ preventScroll: true }); const r = give.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) give.scrollIntoView({ block: "center" }); }
  }
  // asked only while the panel is open, for a key nothing has used yet, and ten minutes at most: closed, nothing is asked
  setInterval(async () => {
    const a = ai();
    if (asking || document.hidden || !a?.on || a.used || !dialog()?.open || left <= 0) return;
    asking = true;
    if (--left === 0) state("Nothing has connected yet. Once it has, close this and open it again.");
    const { status, data } = await api("GET", null, "?ai=1").catch(() => ({ status: 0, data: {} }));
    asking = false;
    if (status === 200 && data.ai?.on && data.ai.seen && ai()?.on && !ai().used) seen();
  }, LOOK);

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
      place();
      return $(`[data-give="${CSS.escape(data.give.id)}"] :is(button, a)`)?.focus({ preventScroll: true });
    }
    if (e.target.closest?.("[data-mcp-open]")) {
      left = LOOKS;
      show();
      // no key on: made now, so there is no step of its own for it. One made and not used yet, on a page opened since: its words can't be shown again
      if (!last && !making && !ai()?.on) await key();
      return;
    }
    if (e.target.closest?.("[data-mcp-close]")) return dialog()?.close();
    const said = $("[data-mcp-said]");
    if (e.target.closest?.("[data-mcp-make]")) { if (confirm("Make a new key? The one your LLM uses now stops working.")) await key(); return; }
    const copy = e.target.closest?.("[data-mcp-copy]");
    if (copy) {
      // copied outside the panel: it says so there, with what comes next
      const here = copy.closest("[data-give]")?.querySelector("[data-give-said]"), tell = here ?? said;
      try { await navigator.clipboard.writeText(copy.dataset.mcpCopy); if (here) copied = true; if (tell) tell.textContent = here ? "Copied. Paste it to your LLM. What it builds shows up here." : "Copied. This page changes by itself once your LLM connects."; }
      catch { if (tell) tell.textContent = here ? copy.dataset.mcpCopy : "Select the line and copy it."; }
      return;
    }
    if (e.target.closest?.("[data-mcp-download]") && last) {
      const url = URL.createObjectURL(new Blob([last.setup.text], { type: "text/markdown" }));
      const link = Object.assign(document.createElement("a"), { href: url, download: last.setup.name });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (said) said.textContent = `Saved as ${last.setup.name}. Give it to your LLM.`;
      return;
    }
    if (e.target.closest?.("[data-mcp-off]")) {
      if (!confirm("Turn the key off? Your LLM stops reading your business until you make a new key.")) return;
      const { status, data } = await api("POST", { mcp: { do: "off" } });
      if (status === 401) return showSignin();
      if (status === 200) {
        last = null;
        const m = $("[data-mcp-made]"); if (m) { m.innerHTML = ""; m.hidden = true; }
        state("Not connected. Close this and press Connect your LLM for a new key.");
        for (const b of document.querySelectorAll("[data-mcp-make], [data-mcp-off]")) b.hidden = true;
        setAi({ on: false, used: false, said: "Not connected yet." }); bar(); redraw();
      }
      if (said) said.textContent = status === 200 ? data.mcp.said : (data.say ?? FAIL);
    }
  });
  return { shown: () => Boolean(dialog()?.open), show, handed: () => copied, give(g) { under = g; place(); $(`[data-give="${CSS.escape(g.id)}"]`)?.scrollIntoView({ block: "nearest" }); } };
}
