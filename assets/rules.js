// The rules an owner sets (lib/rule_book.js, lib/rule_page.js): the form, looked at on their own files after every change,
// and the buttons on a rule's page. Nothing is kept until they press the button that says so.

const $ = (s, el = document) => el.querySelector(s);
const LOST = "The connection dropped, so this is as it was before your last change. Change anything to try again.";
const UNSURE = "The connection dropped, so I can't tell if that was kept. Look in Hubris before you try it again.";
const WAIT = 500;

/** post(body) -> { status, data }; signin(); kept(data): the screen after something was kept, for the app to show. */
export function mountRules({ post, signin, kept }) {
  let turn = 0, timer = null;
  const form = () => $("[data-rule-form]");
  const said = (words) => { const at = $("[data-rule-said]"); if (at) at.textContent = words ?? ""; };
  const boxes = (el) => Object.fromEntries([...el.querySelectorAll("[name]")].map((x) => [x.name, x.type === "checkbox" ? x.checked : x.value]));
  const says = () => {
    const out = {};
    for (const x of form().querySelectorAll("[name]")) if (!x.closest("[data-sh-row], [data-rule-fill]")) out[x.name] = x.type === "checkbox" ? x.checked : x.value;
    return { ...out, where: [...form().querySelectorAll("[data-sh-rows] > [data-sh-row]")].map(boxes), fill: Object.fromEntries([...form().querySelectorAll("[data-rule-fill]")].map((x) => [x.dataset.ruleFill, boxes(x)])) };
  };
  const ask = (what) => { const { id, seal } = form().dataset; return { rule: { do: what, ...(id ? { id, seal } : {}), form: says() } }; };

  async function look() {
    clearTimeout(timer);
    if (!form()) return;
    const mine = ++turn, sent = ask("look"), as = JSON.stringify(sent), see = $("[data-rule-preview]");
    see.setAttribute("aria-busy", "true");
    const { status, data } = await post(sent);
    if (mine !== turn || !form()) return;
    see.removeAttribute("aria-busy");
    if (status === 401) return signin();
    if (status === 0 || status >= 500) return said(data?.say ?? LOST);
    if (JSON.stringify(ask("look")) !== as) return look();
    if (data?.form) {
      const all = () => [...form().querySelectorAll("input, select, button")], at = all().indexOf(document.activeElement);
      form().innerHTML = data.form;
      if (at >= 0) all()[at]?.focus({ preventScroll: true });
    }
    if (data?.preview) see.innerHTML = data.preview;
    see.classList.toggle("is-old", !data?.preview);
    said(data?.say);
  }
  document.addEventListener("change", (e) => { if (e.target.closest?.("[data-rule-form]")) look(); });
  document.addEventListener("input", (e) => {
    if (!e.target.matches?.("[data-rule-form] input:not([type=checkbox])")) return;
    clearTimeout(timer); timer = setTimeout(look, WAIT);
  });
  addEventListener("hashchange", () => { turn++; clearTimeout(timer); });

  /** Something kept: the buttons wait, and what comes back is shown, or said. */
  async function send(body, buttons) {
    const mine = ++turn;
    for (const b of buttons) b.disabled = true;
    said("");
    const { status, data } = await post(body);
    if (status === 401) return signin();
    if (status === 200) return mine === turn ? kept(data) : undefined;
    for (const b of buttons) b.disabled = false;
    said(status === 0 ? UNSURE : data?.say ?? "That didn't go through. Try again in a minute.");
  }
  document.addEventListener("click", (e) => {
    const hit = (s) => e.target.closest?.(s);
    if (hit("[data-rule-preview] a")) return e.preventDefault();
    const page = hit("[data-rule]"), b = hit("[data-rule-do], [data-rule-undo], [data-rule-run]");
    if (page && b) {
      const d = b.dataset, id = page.dataset.rule;
      // gone for good, where Switch it off keeps it: asked first, as taking anything else out is
      if (d.ruleDo === "drop" && !confirm("Take this rule out? It can't be put back. What it did stays. Switch it off to keep it and stop it.")) return;
      return send({ rule: { id, ...(d.ruleDo ? { do: d.ruleDo } : d.ruleUndo ? { do: "undo", no: Number(d.ruleUndo) } : { do: "undo", run: d.ruleRun }) } }, page.querySelectorAll("button"));
    }
    if (!hit("[data-rule-form]")) return;
    if (hit("[data-sh-see]")) { const see = $("[data-rule-preview]"); see.focus({ preventScroll: true }); return see.scrollIntoView({ behavior: "smooth", block: "start" }); }
    if (hit("[data-sh-more]")) {
      const list = $("[data-sh-rows]", form());
      list.append($("[data-sh-blank]", form()).content.cloneNode(true));
      return $("select", list.lastElementChild).focus();
    }
    const less = hit("[data-sh-less]"), row = less && hit("[data-sh-row]");
    if (!row) return;
    const next = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    (next ? $("[data-sh-less]", next) : $("[data-sh-more]", form()))?.focus();
    look();
  });
  document.addEventListener("submit", (e) => {
    if (!e.target.matches?.("[data-rule-form]")) return;
    e.preventDefault();
    clearTimeout(timer);
    send(ask("keep"), form().querySelectorAll("button[type=submit]"));
  });
}
