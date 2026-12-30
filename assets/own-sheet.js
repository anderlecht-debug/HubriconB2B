// A kind of the business's own filled from a spreadsheet (lib/own_sheet.js), on that kind's page in the owner app. The
// file becomes plain rows in this browser (lib/formats.js); the server answers with what would be kept, drawn under the
// buttons; nothing is kept until the owner presses the button that says how many. The sheet is held here meanwhile and
// forgotten when they leave the page or say no.
const $ = (s, el = document) => el.querySelector(s);
const UNSURE = "The connection dropped, so I can't tell if that went through. Open this page again and look before you try it again.";
const BIG = "That file is larger than I take in one go. Save the one sheet as its own file, or send it as two.";
const MAX_BYTES = 30_000_000;   // what /api/owner reads at once (lib/owner_route.js MAX_FILE_CHARS); post() squeezes it and says so if it is still too large
const LOST = "That didn't go through. Check your connection and try again.";

/** A chosen file as its sheets: { sheets: [{ name, text }] }, or { say }, why it can't be read. clocks: with the time a cell shows beside its day. */
export async function readBook(file, { clocks = false } = {}) {
  let got = null;
  try { got = await (await import("/lib/formats.js")).readFile(await file.arrayBuffer(), { apart: true, clocks }); } catch { /* it could not be opened */ }
  if (!got || got.ask) return { say: got?.ask ?? "I couldn't open that file. Try it again." };
  return new Blob([JSON.stringify(got.sheets)]).size > MAX_BYTES ? { say: BIG } : { sheets: got.sheets };
}

/** post(body) -> { status, data }, status 0 when it never arrived; signin(); drawn(html): the kind's page again; undo(data, at): the press that puts a sheet taken out back, beside what is said. -> { open(sheet) } */
export function mountOwnSheet({ post, signin, drawn, undo = () => {} }) {
  let held = null, turn = 0;   // the sheet being looked at, and which ask is the newest: an older answer is not drawn

  const say = (words) => {
    const at = $("[data-own-sheet-said]") ?? $("[data-own-sheet-line]");
    if (at) { at.textContent = words; return; }
    const p = document.createElement("p");
    p.className = "ow-note"; p.dataset.ownSheetLine = ""; p.setAttribute("role", "status"); p.textContent = words;
    $(".om-obj-acts")?.after(p);
  };
  const clear = () => { $("[data-own-sheet-view]")?.remove(); $("[data-own-sheet-line]")?.remove(); };
  const show = (html, words = "") => {
    const open = $("[data-own-sheet-picks]")?.closest("details").open;
    clear();
    $(".om-obj-acts")?.insertAdjacentHTML("afterend", html);
    const card = $("[data-own-sheet-view]");
    const picks = $("[data-own-sheet-picks]")?.closest("details");
    if (open && picks) picks.open = true;
    if (words) say(words);
    return card;
  };
  const busy = (on) => { for (const x of document.querySelectorAll("[data-own-sheet-view] :is(button, select, input)")) x.disabled = on; };

  async function look() {
    const mine = ++turn, from = location.hash, sheet = held;
    busy(true);
    const { status, data } = await post({ sheet: { do: "look", ...sheet } });
    // another sheet or another screen since: this answer is for neither
    if (mine !== turn || location.hash !== from) return null;
    if (status === 401) { signin(); return null; }
    if (status === 200) return show(data.sheet);
    busy(false);
    say(data.say ?? LOST);
    return null;
  }

  async function open(sheet) {
    held = sheet;
    const card = await look();
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  }

  document.addEventListener("change", async (e) => {
    const input = e.target.closest?.("[data-own-sheet]"), file = input?.files?.[0];
    if (file) {
      const kind = input.dataset.ownSheet, mine = ++turn, from = location.hash;
      input.value = "";   // the same file again, once it is fixed, is a new choice
      clear(); held = null;
      say(`Reading ${file.name}.`);
      const got = await readBook(file);
      if (mine !== turn || location.hash !== from) return;
      if (got.say) return say(got.say);
      return open({ kind, name: file.name, sheets: got.sheets });
    }
    if (!held) return;
    // another sheet of the same file has columns of its own
    if (e.target.matches?.("[data-own-sheet-tab]")) { held = { ...held, which: Number(e.target.value), picks: null, head: null }; await look(); $("[data-own-sheet-tab]")?.focus(); return; }
    // a tick is kept with the sheet, so it stays as the owner left it when the card is drawn again
    for (const [what, tick] of [["change", "[data-own-sheet-change]"], ["maybe", "[data-own-sheet-maybe]"], ["grow", "[data-own-sheet-grow]"]]) if (e.target.matches?.(tick)) { held = { ...held, [what]: e.target.checked }; await look(); $(tick)?.focus(); return; }
    const picks = e.target.closest?.("[data-own-sheet-picks]");
    if (picks) {
      const name = e.target.name;
      // a column names one thing: said again for another, the one that had it lets go
      for (const s of picks.elements) if (s !== e.target && s.value && s.value === e.target.value) s.value = "";
      held = { ...held, picks: Object.fromEntries(new FormData(picks)) };
      await look();
      $(`[data-own-sheet-picks] [name="${CSS.escape(name)}"]`)?.focus();
    }
  });

  document.addEventListener("submit", (e) => { if (e.target.matches?.("[data-own-sheet-picks]")) e.preventDefault(); });
  addEventListener("hashchange", () => { held = null; turn++; });

  document.addEventListener("click", async (e) => {
    if (e.target.closest?.("[data-own-sheet-stop]")) { held = null; turn++; return clear(); }
    const keep = e.target.closest?.("[data-own-sheet-keep]"), out = e.target.closest?.("[data-own-sheet-out]");
    if (keep ? !held : !out) return;
    if (out && !confirm("Take that sheet back out? What it added goes, and what it changed is as it was. You can put it back.")) return;
    const from = location.hash, card = $("[data-own-sheet-view]");
    const sheet = keep ? { do: "keep", ...held, seal: card.dataset.seal } : { do: "out", kind: out.dataset.ownSheetOut, at: out.dataset.at };
    busy(true);
    if (out) out.disabled = true;
    const { status, data } = await post({ sheet });
    if (status === 401) return signin();
    if (location.hash !== from) return;   // kept, and the screen they moved to stays
    if (status === 200) { held = null; turn++; drawn(data.html); say(data.said); return undo(data, $("[data-own-sheet-said]") ?? $("[data-own-sheet-line]")); }
    if (status === 409 && data.sheet) return show(data.sheet, data.say);
    busy(false);
    if (out) out.disabled = false;
    say(status === 0 ? UNSURE : data.say ?? LOST);
  });
  // a kind just set up from a sheet (assets/own-kind.js): the same sheet, looked at to fill it
  return { open };
}
