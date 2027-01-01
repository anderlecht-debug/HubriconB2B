// The screen where an owner builds or changes a tool by hand (lib/shape.js draws, checks and keeps it). This file moves
// the form's rows, and after every change sends what the boxes say and puts back the boxes and the tool as it would look
// on their own numbers. Nothing is kept until they press the button that says so.

const $ = (s, el = document) => el.querySelector(s);
const LOST = "The connection dropped, so this is as it was before your last change. Change anything to try again.";
const UNSURE = "The connection dropped, so I can't tell if that was kept. Look in Hubris before you try it again.";
const WAIT = 500;   // while words are being typed

/** post(body) -> { status, data }; signin(); kept(data): the tool as it was kept, for the app to show. */
export function mountShape({ post, signin, kept }) {
  let turn = 0, timer = null;

  const form = () => $("[data-shape-form]");
  const said = (words) => { const at = $("[data-sh-said]"); if (at) at.textContent = words ?? ""; };
  /** Every box of one row, by its name; a tick is yes or no. */
  const boxes = (row) => Object.fromEntries([...row.querySelectorAll("[name]")].map((x) => [x.name, x.type === "checkbox" ? x.checked : x.value]));
  const rows = (key) => [...form().querySelectorAll(`[data-sh-rows="${key}"] > [data-sh-row]`)].map((r) => (r.dataset.as != null ? { as: r.dataset.as } : boxes(r)));
  const value = (name) => $(`[name="${name}"]`, form())?.value ?? "";
  const says = () => ({ name: value("name"), asked: value("asked"), every: value("every"), ...($('[name="value"]', form()) ? { value: value("value") } : {}),
    ...(form().dataset.of ? { of: form().dataset.of, where: rows("where"), any: rows("any"), show: rows("show"), calcs: rows("calcs"), charts: rows("charts"), rest: rows("rest"),
      sort: { p: value("sort_p"), dir: value("sort_dir") }, filters: [...form().querySelectorAll("[data-sh-filter]:checked")].map((x) => x.value) } : {}) });
  const ask = (what) => { const { was, seal, from } = form().dataset; return { shape: { do: what, ...(was ? { was, seal } : from ? { from, seal } : {}), form: says() } }; };

  /** The boxes put back as the server drew them, with whoever was typing left where they were. */
  function redraw(html) {
    const f = form(), all = () => [...f.querySelectorAll("input, select, button")], at = all().indexOf(document.activeElement);
    f.innerHTML = html;
    if (at >= 0) all()[at]?.focus({ preventScroll: true });
  }

  async function look() {
    clearTimeout(timer);
    if (!form()) return;
    const mine = ++turn, sent = ask("look"), as = JSON.stringify(sent), see = $("[data-shape-preview]");
    see.setAttribute("aria-busy", "true");
    const { status, data } = await post(sent);
    if (mine !== turn || !form()) return;
    see.removeAttribute("aria-busy");
    if (status === 401) return signin();
    if (status === 0 || status >= 500) return said(data?.say ?? LOST);
    // the boxes moved while this was worked out: what is in them now is what counts
    if (JSON.stringify(ask("look")) !== as) return look();
    if (data?.form) redraw(data.form);
    if (data?.preview) see.innerHTML = data.preview;
    see.classList.toggle("is-old", !data?.preview);
    said(data?.say);
  }

  document.addEventListener("change", (e) => { if (e.target.closest?.("[data-shape-form]")) look(); });
  document.addEventListener("input", (e) => {
    if (!e.target.matches?.("[data-shape-form] input:not([type=checkbox])")) return;
    clearTimeout(timer); timer = setTimeout(look, WAIT);
  });
  addEventListener("hashchange", () => { turn++; clearTimeout(timer); });

  document.addEventListener("click", (e) => {
    const hit = (s) => e.target.closest?.(s);
    // the tool shown beside the form is a look at it: nothing in it leads away from what is half made
    if (hit("[data-shape-preview] a")) return e.preventDefault();
    if (!hit("[data-shape-form]")) return;
    // on a phone the tool is under the form
    if (hit("[data-sh-see]")) { const see = $("[data-shape-preview]"); see.focus({ preventScroll: true }); return see.scrollIntoView({ behavior: "smooth", block: "start" }); }
    const more = hit("[data-sh-more]");
    if (more) {
      const list = $(`[data-sh-rows="${more.dataset.shMore}"]`);
      list.append($(`[data-sh-blank="${more.dataset.shMore}"]`).content.cloneNode(true));
      return $("select, input:not([type=hidden])", list.lastElementChild).focus();
    }
    const row = hit("[data-sh-row]");
    if (!row) return;
    if (hit("[data-sh-less]")) {
      const next = row.nextElementSibling ?? row.previousElementSibling, list = row.parentElement;
      row.remove();
      (next ? $("[data-sh-less]", next) : $(`[data-sh-more="${list.dataset.shRows}"]`))?.focus();
      return look();
    }
    const up = hit("[data-sh-up]"), down = hit("[data-sh-down]"), other = up ? row.previousElementSibling : down ? row.nextElementSibling : null;
    if (!other) return;
    if (up) other.before(row); else other.after(row);
    (up ?? down).focus();
    look();
  });

  document.addEventListener("submit", async (e) => {
    if (!e.target.matches?.("[data-shape-form]")) return;
    e.preventDefault();
    clearTimeout(timer);
    const mine = ++turn, body = ask(e.submitter?.value === "copy" ? "copy" : "keep"), buttons = [...form().querySelectorAll("button[type=submit]")];
    for (const b of buttons) b.disabled = true;
    said("");
    const { status, data } = await post(body);
    if (status === 401) return signin();
    if (mine !== turn && status === 200) return;
    if (status === 200) return kept(data);
    for (const b of buttons) b.disabled = false;
    said(status === 0 ? UNSURE : data?.say ?? "That didn't go through. Try again in a minute.");
  });
}
