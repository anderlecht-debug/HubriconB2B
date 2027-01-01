// Paperwork for a whole list (lib/owner_paperwork.js), in the owner app: the ticks and the boxes of the screen where it is
// looked over, and the press that makes it. What was typed stays on the screen when the answer is no or never comes.
const LOST = "The connection dropped, so these may be made already. Open this page again and look under Made before.";
const LOST_PAGES = "The connection dropped. Try again.";

/** post(body) -> { status, data }, status 0 when it never arrived; signin(); drawn(html): the screen again; today(): the day here. */
export function mountPaperwork({ post, signin, drawn, today }) {
  const form = (el) => el.closest?.("form[data-paperwork]");
  const rows = (el) => [...el.querySelectorAll("[data-pw-row]")], ticked = (el) => rows(el).filter((r) => r.querySelector("[data-pw-tick]").checked);
  const num = (v) => Number(String(v).replace(/[$,\s]/g, "") || NaN), usd = (v) => v.toLocaleString("en-US", { style: "currency", currency: "USD" });
  /** Its number waits for an answer and nobody has typed one: there is nothing to tick. */
  const waits = (r) => "wait" in r.dataset && r.querySelector("[name=qty]").value.trim() === "";
  let busy = false;

  /** What the button would make, in its own words. */
  function count(f) {
    const orders = f.dataset.paperwork === "purchase_order", many = orders ? [...f.querySelectorAll("[data-pw-order]")].filter((c) => ticked(c).length).length : ticked(f).length;
    const one = f.dataset.one ?? "purchase order", b = f.querySelector("[data-pw-make]");
    // what it comes to, before the press: a supplier's under its card, all of them beside the button
    let all = 0;
    if (orders && f.querySelector("[name=each]")) {
      for (const c of f.querySelectorAll("[data-pw-order]")) {
        const on = ticked(c), worth = on.map((r) => num(r.querySelector("[name=qty]").value) * num(r.querySelector("[name=each]").value)), bare = worth.filter((x) => !(x > 0)).length;
        const sum = worth.reduce((t, x) => t + (x > 0 ? Math.round(x * 100) / 100 : 0), 0);
        all += sum;
        c.querySelector("[data-pw-sum]").textContent = on.length ? `${on.length} ${on.length === 1 ? "item" : "items"}, ${usd(sum)}${bare ? `, ${bare} with no price or number` : ""}` : "None ticked";
      }
    }
    f.querySelector("[data-pw-total]").textContent = all > 0 ? `${usd(all)} in all` : "";
    b.disabled = busy || !many;
    b.textContent = busy ? "Making them" : many ? `Make ${many.toLocaleString("en-US")} ${one}${many === 1 ? "" : "s"}` : `Tick one to make a ${one}`;
    for (const t of f.querySelectorAll("table")) { const all = t.querySelector("[data-pw-all]"), on = ticked(t).length; all.checked = on > 0 && on === Math.min(Number(f.dataset.most) || Infinity, rows(t).filter((r) => !waits(r) || r.querySelector("[data-pw-tick]").checked).length); all.indeterminate = on > 0 && !all.checked; }
  }
  const say = (f, words, el = null) => {
    f.querySelector("[data-pw-said]").textContent = words;
    for (const i of f.querySelectorAll("[aria-invalid]")) i.removeAttribute("aria-invalid");
    if (el) { el.setAttribute("aria-invalid", "true"); el.focus(); }
  };

  const tell = (words) => { const said = document.querySelector("[data-business-said]"); if (said) { said.textContent = words; said.tabIndex = -1; said.focus(); } };

  // the screen is drawn whole by the server, so the button's words are set when it appears
  new MutationObserver(() => { const f = document.querySelector("form[data-paperwork]:not([data-ready])"); if (f) { f.dataset.ready = "1"; count(f); } }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener("input", (e) => {
    const f = form(e.target);
    if (!f) return;
    // a number typed is an item wanted, and one emptied is not
    if (e.target.name === "qty") e.target.closest("[data-pw-row]").querySelector("[data-pw-tick]").checked = e.target.value.trim() !== "";
    // all of them, as far as one go takes: first the ones never made, then the ones made longest ago
    if (e.target.matches("[data-pw-all]")) { const all = rows(e.target.closest("table")), some = new Set(all.filter((r) => !waits(r)).sort((a, b) => (a.dataset.last ?? "").localeCompare(b.dataset.last ?? "")).slice(0, Number(f.dataset.most) || Infinity)); for (const r of all) r.querySelector("[data-pw-tick]").checked = e.target.checked && some.has(r); }
    say(f, "");
    count(f);
  });

  // Enter in a box goes to the same box of the next row, as in a spreadsheet: it never makes the orders
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches?.("[data-way-item]")) { e.preventDefault(); e.target.closest("[data-way]").querySelector("[data-way-save]").click(); return; }
    if (e.key === "Enter" && e.target.matches?.("[data-lag-days]")) { e.preventDefault(); e.target.closest("[data-lag]").querySelector("[data-lag-save]").click(); return; }
    if (e.key !== "Enter" || !e.target.matches?.("form[data-paperwork] input")) return;
    e.preventDefault();
    const all = [...form(e.target).querySelectorAll(e.target.name ? `input[name=${e.target.name}]` : "[data-pw-tick]")], next = all[all.indexOf(e.target) + 1];
    if (next) { next.focus(); next.select?.(); }
  });

  document.addEventListener("submit", async (e) => {
    const f = form(e.target);
    if (!f) return;
    e.preventDefault();
    if (busy) return;
    const doc = f.dataset.paperwork, note = f.elements.note.value, from = f.elements.from?.value, val = (el, name) => el.querySelector(`[name=${name}]`)?.value ?? "";
    const ask = doc === "purchase_order" ? { do: "make", doc, mode: f.dataset.mode, at: location.hash.replace(/^#business\??/, ""), from, ship: f.elements.ship.value, note, orders: [...f.querySelectorAll("[data-pw-order]")].map((c) => ({ supplier: c.dataset.pwOrder, po: val(c, "po"),
      lines: ticked(c).map((r) => ({ key: r.dataset.pwRow, qty: val(r, "qty"), each: val(r, "each"), on_order: r.dataset.onOrder, worked: r.dataset.worked })) })).filter((o) => o.lines.length) }
      : { do: "make", doc, kind: f.dataset.kind, from, note, keys: ticked(f).map((r) => r.dataset.pwRow) };
    const here = location.hash;
    busy = true; count(f); say(f, "");
    const { status, data } = await post({ paperwork: { ...ask, today: today() } });
    busy = false;
    if (status === 401) return signin();
    if (status === 200 && data.go) { if (location.hash === here) location.hash = data.go.slice(1); return; }
    if (!f.isConnected) return;
    // the files changed while this was open: the screen again as it is now, with what changed said on it
    if (data?.stale && data.html) { drawn(data.html); return tell(data.say); }
    count(f);
    const box = data?.at?.key != null ? rows(f).find((r) => r.dataset.pwRow === data.at.key)?.querySelector("[name=qty]") : data?.at?.supplier != null ? [...f.querySelectorAll("[data-pw-order]")].find((c) => c.dataset.pwOrder === data.at.supplier)?.querySelector("[name=po]") : null;
    say(f, data?.say ?? (status ? "That didn't go through. Try again in a minute." : doc === "purchase_order" ? LOST : LOST_PAGES), box ?? null);
  });

  // only the lines to check, or all of them: what is out of sight is still ticked and still ordered
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-pw-show]"), f = b && form(b);
    if (!f) return;
    f.toggleAttribute("data-only-odd", b.dataset.pwShow === "odd");
    for (const x of f.querySelectorAll("[data-pw-show]")) x.setAttribute("aria-pressed", String(x === b));
  });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.("[data-pw-copy]");
    if (!b) return;
    const said = document.querySelector("[data-pw-copied]");
    try { await navigator.clipboard.writeText(b.dataset.pwCopy); said.textContent = "Copied. Paste it into an email to them."; } catch { said.textContent = "Select the order on the page and copy it."; }
  });

  /** The screen again with an answer in it. What was typed or unticked before it was given stays, on the lines whose number did not change. */
  function redrawn(html) {
    const was = new Map();
    for (const r of document.querySelectorAll("form[data-paperwork] [data-pw-row]")) { const t = r.querySelector("[data-pw-tick]"), boxes = [...r.querySelectorAll("input.mk-in")].filter((x) => x.value !== x.defaultValue); if (boxes.length || t.checked !== t.defaultChecked) was.set(r.dataset.pwRow, { worked: r.dataset.worked, on: t.checked, boxes: boxes.map((x) => [x.name, x.value]) }); }
    drawn(html);
    for (const r of document.querySelectorAll("form[data-paperwork] [data-pw-row]")) { const w = was.get(r.dataset.pwRow); if (!w || w.worked !== r.dataset.worked) continue; for (const [name, value] of w.boxes) { const x = r.querySelector(`[name=${name}]`); if (x) x.value = value; } r.querySelector("[data-pw-tick]").checked = w.on; }
    const f = document.querySelector("form[data-paperwork]");
    if (f) count(f);
  }
  /** One answer sent from beside its question: the screen again when it is kept, else what is wrong beside it. */
  async function answered(b, at, body, wrong = () => null) {
    b.disabled = true;
    const { status, data } = await post({ paperwork: { ...body, today: today() } });
    if (status === 401) return signin();
    if (status === 200 && data.html) { redrawn(data.html); return tell(data.said); }
    b.disabled = false;
    const words = data?.say ?? "That didn't go through. Try it again.", note = at?.querySelector("[data-way-said]");
    if (!note) return tell(words);
    note.textContent = words;
    for (const x of at.querySelectorAll("[aria-invalid]")) x.removeAttribute("aria-invalid");
    const box = wrong(data);
    if (box) { box.setAttribute("aria-invalid", "true"); box.focus(); }
  }
  // what is already on its way from a supplier whose orders are on no file: nothing, how many of what, or asked again
  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.("[data-way-none], [data-way-save], [data-way-clear]");
    if (!b || b.disabled) return;
    const at = b.closest("[data-way]"), clear = "wayClear" in b.dataset, boxes = at && !("wayNone" in b.dataset) ? [...at.querySelectorAll("[data-way-item]")] : [];
    await answered(b, at, { do: "coming", supplier: clear ? b.dataset.wayClear : at.dataset.way, ...(clear ? { clear: true } : { lines: boxes.map((x) => ({ key: x.dataset.wayItem, qty: x.value })) }) }, (data) => boxes.find((x) => x.dataset.wayItem === data?.at?.way));
  });
  // what the count is in: all of it, or each item where it is mixed
  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.("[data-count-in]");
    if (!b || b.disabled) return;
    const at = b.closest("[data-count]");
    await answered(b, at, { do: "count", in: b.dataset.countIn, items: b.dataset.countIn === "mixed" ? [...at.querySelectorAll("[data-count-item]:checked")].map((x) => ({ key: x.dataset.countItem, in: x.value })) : [...at.querySelectorAll("[data-count-item][value=singles]")].map((x) => ({ key: x.dataset.countItem })) });
  });
  // how many days after the goods they bill
  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.("[data-lag-save]");
    if (!b || b.disabled) return;
    const at = b.closest("[data-lag]"), days = at.querySelector("[data-lag-days]");
    await answered(b, at, { do: "bill_days", supplier: at.dataset.lag, days: days.value }, () => days);
  });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.("[data-pw-back]");
    if (!b || b.disabled) return;
    b.disabled = true;
    const { status, data } = await post({ paperwork: { do: "back", n: Number(b.dataset.pwBack), today: today() } });
    if (status === 401) return signin();
    if (status === 200 && data.html) drawn(data.html);
    else b.disabled = false;
    tell(data?.said ?? data?.say ?? "That didn't go through. Try it again.");
  });
}
