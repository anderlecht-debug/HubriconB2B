// The screen where an owner sets up a kind of thing only their business has (lib/own_kind.js draws and checks it). This
// file moves the form's lines, reads a chosen spreadsheet in the browser, and sends what the form says. Nothing is kept
// until the owner presses the button at its foot; a sheet it was started from is then looked at to fill the new kind.
import { readBook } from "/assets/own-sheet.js";

const $ = (s, el = document) => el.querySelector(s);
const UNSURE = "The connection dropped, so I can't tell if that went through. Open Your business again and look before you try it again.";
const LOST = "That didn't go through. Check your connection and try again.";
const MOST = 40;   // lib/ontology.js MAX_OWN_PROPERTIES

/** post(body) -> { status, data }; signin(); drawn(html, address): a screen of the map; fill(sheet): the sheet looked at on the kind's page. */
export function mountOwnKind({ post, signin, drawn, fill }) {
  let held = null, turn = 0;   // the sheet the form was read from: { name, sheets, which }

  const form = () => $("[data-kind-form]");
  const say = (words, near = "[data-kind-said]") => { const at = $(near); if (at) at.textContent = words; };
  const value = (el, name) => $(`[name="${name}"]`, el)?.value ?? "";
  const top = () => ({ name: value(form(), "kind_name"), plural: value(form(), "kind_plural"), means: value(form(), "kind_means") });
  // what the owner wrote themselves, not what Hubris read off a sheet: it stays when they choose another
  const typed = () => ({ ...(held?.so_far ?? {}), ...Object.fromEntries(["name", "plural", "means"].filter((k) => { const el = $(`[name="kind_${k}"]`, form()); return el && el.value !== el.defaultValue; }).map((k) => [k, value(form(), `kind_${k}`)])) });
  const rows = () => [...form().querySelectorAll("[data-kind-row]")].map((r) => {
    const type = value(r, "type"), key = $('[name="key"]', r);
    return { ...(r.dataset.was ? { was: r.dataset.was } : {}), ...(r.dataset.col ? { col: Number(r.dataset.col) } : {}), name: value(r, "name"), type, means: value(r, "means"),
      ...(type === "number" ? { unit: value(r, "unit") } : {}), ...(type === "choices" ? { choices: value(r, "choices") } : {}), key: key ? key.checked : Boolean($(".om-tag", r)) };
  });
  let was = null;   // where they were, given back when an answer leaves the form up
  const busy = (on) => { if (on) was = document.activeElement; for (const x of document.querySelectorAll(".ok :is(button, select, input, textarea)")) x.disabled = on; if (!on && was?.isConnected) was.focus({ preventScroll: true }); };

  /** next: the sheet to read the form from. Until it is read, the form and the sheet it came from stay as they are. */
  async function look(next) {
    const mine = ++turn, from = location.hash;
    busy(true);
    const { status, data } = await post({ define: { do: "look", file: next.name, sheets: next.sheets, ...(next.which != null ? { which: next.which } : {}), so_far: next.so_far } });
    if (mine !== turn || location.hash !== from) return;
    if (status === 401) return signin();
    if (status !== 200) { busy(false); if ($("[data-kind-tab]") && held) $("[data-kind-tab]").value = String(held.which); return say(data?.say ?? LOST, "[data-kind-line]"); }
    held = { ...next, which: data.which, head: data.head };
    drawn(data.html);
    scrollTo(0, 0);
  }

  document.addEventListener("change", async (e) => {
    const file = e.target.matches?.("[data-kind-sheet]") ? e.target.files?.[0] : null;
    if (file) {
      const mine = ++turn, from = location.hash;
      e.target.value = "";
      say(`Reading ${file.name}.`, "[data-kind-line]");
      const got = await readBook(file);
      if (mine !== turn || location.hash !== from) return;
      if (got.say) return say(got.say, "[data-kind-line]");
      // a name Hubris gave from another sheet goes with that sheet; what the owner typed stays
      return look({ name: file.name, sheets: got.sheets, so_far: typed() });
    }
    if (e.target.matches?.("[data-kind-tab]") && held) return look({ ...held, which: Number(e.target.value), so_far: typed() });
    const row = e.target.closest?.("[data-kind-row]");
    if (!row) return;
    if (e.target.name === "type") for (const x of row.querySelectorAll("[data-for]")) x.hidden = x.dataset.for !== e.target.value;
    // what names each one is words
    if (e.target.name === "key") { const type = $('[name="type"]', row); if (["number", "date", "yes/no"].includes(type.value)) { type.value = "text"; type.dispatchEvent(new Event("change", { bubbles: true })); } }
  });
  addEventListener("hashchange", () => { held = null; turn++; });

  async function send(define, near) {
    const from = location.hash, sheet = held;
    say("", near); busy(true);
    const { status, data } = await post({ define });
    if (status === 401) return signin();
    if (location.hash !== from) return;
    if (status === 200) {
      held = null; turn++;
      drawn(data.html, data.thing ? `#business?thing=${encodeURIComponent(data.thing)}` : "#business");
      scrollTo(0, 0);
      say(data.said, "[data-business-said]");
      if (sheet && define.do === "keep") await fill({ kind: data.thing, name: sheet.name, sheets: sheet.sheets, which: sheet.which, head: sheet.head, picks: data.picks });
      return;
    }
    busy(false);
    if (data?.ask) { if (confirm(data.ask)) await send({ ...define, drops: data.drops }, near); return; }
    say(status === 0 ? UNSURE : data?.say ?? LOST, near);
  }

  document.addEventListener("submit", (e) => {
    if (!e.target.matches?.("[data-kind-form]")) return;
    e.preventDefault();
    const { id, seal } = e.target.dataset;
    send({ do: "keep", ...(id ? { id, seal } : {}), ...top(), rows: rows() }, "[data-kind-said]");
  });

  document.addEventListener("click", (e) => {
    const hit = (s) => e.target.closest?.(s);
    if (hit("[data-kind-more]")) {
      const list = $("[data-kind-rows]");
      if (list.children.length >= MOST) return say(`A kind keeps at most ${MOST} things on each one.`);
      list.append($("[data-kind-blank]").content.cloneNode(true));
      return $('[name="name"]', list.lastElementChild).focus();
    }
    const less = hit("[data-kind-less]");
    if (less) {
      const row = less.closest("[data-kind-row]"), next = row.nextElementSibling ?? row.previousElementSibling;
      row.remove();
      return ($('[name="name"]', next ?? document.createElement("i")) ?? $("[data-kind-more]")).focus();
    }
    const off = hit("[data-kind-off]"), back = hit("[data-kind-back]");
    if (off && confirm(off.dataset.sure)) return send({ do: "off", id: off.dataset.kindOff }, "[data-kind-line]");
    if (back) return send({ do: "back", id: back.dataset.kindBack }, "[data-kind-line]");
  });
}
