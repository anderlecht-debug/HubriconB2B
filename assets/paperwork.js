// Paperwork for a whole list (lib/owner_paperwork.js), in the owner app: the ticks and the boxes of the screen where it is
// looked over, and the press that makes it. What was typed stays on the screen when the answer is no or never comes.
const LOST = "The connection dropped, so these may be made already. Open this page again and look under Made before.";
const LOST_PAGES = "The connection dropped. Try again.";

/** post(body) -> { status, data }, status 0 when it never arrived; signin(); drawn(html): the screen again; today(): the day here. */
export function mountPaperwork({ post, signin, drawn, today }) {
  const form = (el) => el.closest?.("form[data-paperwork]");
  const rows = (el) => [...el.querySelectorAll("[data-pw-row]")], ticked = (el) => rows(el).filter((r) => r.querySelector("[data-pw-tick]").checked);
  let busy = false;

  /** What the button would make, in its own words. */
  function count(f) {
    const orders = f.dataset.paperwork === "purchase_order", many = orders ? [...f.querySelectorAll("[data-pw-order]")].filter((c) => ticked(c).length).length : ticked(f).length;
    const one = f.dataset.one ?? "purchase order", b = f.querySelector("[data-pw-make]");
    b.disabled = busy || !many;
    b.textContent = busy ? "Making them" : many ? `Make ${many.toLocaleString("en-US")} ${one}${many === 1 ? "" : "s"}` : `Tick one to make a ${one}`;
    for (const t of f.querySelectorAll("table")) { const all = t.querySelector("[data-pw-all]"), on = ticked(t).length; all.checked = on > 0 && on === rows(t).length; all.indeterminate = on > 0 && !all.checked; }
  }
  const say = (f, words, el = null) => {
    f.querySelector("[data-pw-said]").textContent = words;
    for (const i of f.querySelectorAll("[aria-invalid]")) i.removeAttribute("aria-invalid");
    if (el) { el.setAttribute("aria-invalid", "true"); el.focus(); }
  };

  // the screen is drawn whole by the server, so the button's words are set when it appears
  new MutationObserver(() => { const f = document.querySelector("form[data-paperwork]:not([data-ready])"); if (f) { f.dataset.ready = "1"; count(f); } }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener("input", (e) => {
    const f = form(e.target);
    if (!f) return;
    // a number typed is an item wanted, and one emptied is not
    if (e.target.name === "qty") e.target.closest("[data-pw-row]").querySelector("[data-pw-tick]").checked = e.target.value.trim() !== "";
    if (e.target.matches("[data-pw-all]")) for (const r of rows(e.target.closest("table"))) r.querySelector("[data-pw-tick]").checked = e.target.checked;
    say(f, "");
    count(f);
  });

  document.addEventListener("submit", async (e) => {
    const f = form(e.target);
    if (!f) return;
    e.preventDefault();
    if (busy) return;
    const doc = f.dataset.paperwork, note = f.elements.note.value, val = (el, name) => el.querySelector(`[name=${name}]`)?.value ?? "";
    const ask = doc === "purchase_order" ? { do: "make", doc, ship: f.elements.ship.value, note, orders: [...f.querySelectorAll("[data-pw-order]")].map((c) => ({ supplier: c.dataset.pwOrder, po: val(c, "po"),
      lines: ticked(c).map((r) => ({ key: r.dataset.pwRow, qty: val(r, "qty"), each: val(r, "each"), on_order: r.dataset.onOrder })) })).filter((o) => o.lines.length) }
      : { do: "make", doc, kind: f.dataset.kind, note, keys: ticked(f).map((r) => r.dataset.pwRow) };
    const from = location.hash;
    busy = true; count(f); say(f, "");
    const { status, data } = await post({ paperwork: { ...ask, today: today() } });
    busy = false;
    if (status === 401) return signin();
    if (status === 200 && data.go) { if (location.hash === from) location.hash = data.go.slice(1); return; }
    if (!f.isConnected) return;
    count(f);
    const box = data?.at?.key != null ? rows(f).find((r) => r.dataset.pwRow === data.at.key)?.querySelector("[name=qty]") : data?.at?.supplier != null ? [...f.querySelectorAll("[data-pw-order]")].find((c) => c.dataset.pwOrder === data.at.supplier)?.querySelector("[name=po]") : null;
    say(f, data?.say ?? (status ? "That didn't go through. Try again in a minute." : doc === "purchase_order" ? LOST : LOST_PAGES), box ?? null);
  });

  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.("[data-pw-back]");
    if (!b || b.disabled) return;
    b.disabled = true;
    const { status, data } = await post({ paperwork: { do: "back", n: Number(b.dataset.pwBack), today: today() } });
    if (status === 401) return signin();
    if (status === 200 && data.html) drawn(data.html);
    else b.disabled = false;
    const said = document.querySelector("[data-business-said]");
    if (said) { said.textContent = data?.said ?? data?.say ?? "That didn't go through. Try it again."; said.tabIndex = -1; said.focus(); }
  });
}
