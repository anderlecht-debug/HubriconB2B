// What stands around a piece of the owner's own software (docs/build/BUILDER.md): its name, whether it is on, what it reads and changes before it
// goes on, Undo, and what to do when it breaks. The piece runs in its closed frame (assets/built-frame.js). Every press here is the person's own:
// nothing the piece says turns anything on, takes it out or undoes it.
import { reportOf, runPiece } from "/assets/built-frame.js";
import { backBox, besideBox, besidePart, cashBox, clearBox, leftBox, onBox, quoted, seeAs } from "/assets/made-on.js";
import { Llm, llm, named, theirLlm } from "/assets/made-llm.js";
import { handBox, sheetBox } from "/assets/made-sheet.js";
import { markPaper, saidYes } from "/assets/made-paper.js";
import { githubRow } from "/assets/own-github.js";
import { BUILD_IT, giveClaude } from "/lib/built_page.js";
import { MOST_SAID } from "/lib/said_most.js";

/** A call the piece's own code made wrongly (lib/built/bridge.js): its writer's to put right. */
const ITS = ["asked", "undeclared"];
const LOST = "The connection dropped. Try it again.", NEWER = "On, with a newer version to try", LOOK = 2000, AWAY = 5000;
/** How often a page looks when nothing was written or checked for ten minutes: every look costs a call, and a page may stay open all day (lib/built/door.js, soon). */
const REST = 30000, BUSY = 10 * 60000;
// how soon after the last save was answered the next is still of the same press, and how soon where they pressed something else in between: nobody answers a screen in that [inference]
const SOON = 5000, AT_ONCE = 150;
const h = (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === "onClick") el.addEventListener("click", v); else if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v); } el.append(...kids.flat(9).filter((x) => x != null && x !== false)); return el; };
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
const hash = (p) => `#business?${new URLSearchParams(p)}`;
const flag = (id) => ({ key: `hub-made-${id}`, get() { try { return sessionStorage.getItem(this.key); } catch { return null; } }, set(v) { try { if (v) sessionStorage.setItem(this.key, v); else sessionStorage.removeItem(this.key); } catch { /* a private window */ } } });

/** Why this browser can't keep a piece closed in, or null. Before 152 Chrome, and Edge with it, knocks at an address a frame sends itself to before it refuses it, and the name alone can carry words out. */
function loose() {
  if (!window.trustedTypes) return "This browser can't keep your software closed in. Open it in a current Chrome, Edge or Safari.";
  const chromium = navigator.userAgentData?.brands?.find((b) => b.brand === "Chromium"); return chromium && Number(chromium.version) < 152 ? "This browser is too old to keep your software closed in. Update it, then open this again." : null;
}

/**
 * builds(): whether their own Claude may write software here and is connected, so a check of it may be asked for on any page they have open.
 * stands(): what is on, waiting and taken out, as the page was drawn from it (lib/built/requests.js standsAs). Another answer to a look means the page is out
 * of date: moved(true) draws it again where it stands and resolves to whether it did, moved() only marks it, for the next screen that shows software.
 */
export function mountMade({ api, signin, builds = () => false, stands = () => undefined, moved = () => false, wrote = () => {}, kept = () => {}, connected = () => false }) {
  let stamp = null, asked = null, running = null, data = null, seen = null, timer = null, since, turn = 0, reporting = false, parts = {}, soon = false, waitedFrom = 0, first = true, last = -Infinity, due = false;
  const root = () => document.querySelector("[data-made]");
  const post = async (made) => { const r = await api("POST", { made }); if (r.status === 401) signin(); if (r.status === 200 && ["open", "list"].includes(made.do)) named(r.data?.llm ?? null); return r; };
  const button = (label, press, main = false) => h("button", { type: "button", class: `ws-btn${main ? " ws-btn-1" : ""}`, onClick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await press(); } finally { b.disabled = false; } } }, label);
  // The mark says "started, and never seen to run". The tab closed while it was answering: somebody going elsewhere, so it starts by itself next time.
  addEventListener("pagehide", () => { if (running && running.silent() < 4000) running.held.set(null); });
  /** Taken down by this page, for a press or another screen: never one that stopped answering, however long ago it was last heard. */
  function halt() { turn += 1; running?.held.set(null); running?.stop(); running = null; clearTimeout(timer); timer = null; }

  // ── what is said over and under the piece ──
  function say(words, ...acts) { const el = parts.said; if (!el) return; el.classList.remove("is-no"); el.setAttribute("role", "status"); el.replaceChildren(...(words ? [h("span", {}, words), ...acts.filter(Boolean)] : [])); running?.sight(); }
  /** What was refused or went wrong is said where they are, however far down that is, and until something is kept. */
  function no(words, ...acts) { say(words, ...acts); const el = parts.said; if (!el) return; el.classList.add("is-no"); el.setAttribute("role", "alert"); const by_ = root()?.querySelector(".md-by"); if (by_) el.style.top = `${by_.offsetHeight + (parseFloat(getComputedStyle(by_).top) || 0)}px`; running?.sight(); }
  const shape = (...kids) => { const el = root(); el.replaceChildren(...kids.flat().filter(Boolean)); return el; };
  function plain(title, words, ...more) { shape(h("header", { class: "md-top" }, h("h1", {}, title)), h("p", { class: "md-line" }, words), ...more); }

  async function all() {
    const { status, data: d } = await post({ do: "list" });
    if (!root() || status === 401) return;
    if (status !== 200) return plain("Your software", d?.say ?? LOST);
    if (!d.pieces.length) return plain("Your software", "Nothing has been written yet.", handBox({ post }));
    plain("Your software", `Written by ${llm()}, on your own business. What stands in quotes is its own description.`, h("ul", { class: "md-list" }, d.pieces.map((p) => h("li", {}, h("a", { href: hash({ piece: p.id }) }, p.name), h("span", {}, quoted(p.does)), h("b", { "data-stands": p.id }, p.on ? (p.draft ? NEWER : "On") : p.out ? "Taken out" : "Not on yet")))), d.github ? githubRow({ shown: d.github, h, api, signin, drafted: (pids) => { for (const b of document.querySelectorAll("[data-stands]")) if (pids.includes(b.dataset.stands)) b.textContent = NEWER; } }) : null);
  }

  // ── its reminders: what each says, who hears it, and when it next goes ──
  const dated = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC", ...(iso.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: "numeric" }) });
  const WHEN = () => `Each goes out once, in the morning between 7 and noon where the business is: ${data.alone ? "as an alert or an email" : "to you as an alert or an email, to anybody else by email"}. It is on Today as well.`;
  /** picked(): who hears each now, and opened(): to whom the words of one with a number in it are opened, both only where that was changed here. hides(roles): the roles
   *  the money typed into it is hidden from, as the ticks beside this stand. */
  function remindBox() {
    const { roles, people } = data.team, changed = new Map(), open = new Map(), again = []; let hid = null;
    const one = (r, i) => {
      // want: whom the owner chose. A tick stands only for somebody who hears it: one who can't is shown unticked, with why, and is ticked again once they can
      const want = new Set(r.to), boxes = [], chose = () => { changed.set(r.key, [...want]); told(); };
      const box = (id, name) => { const i_ = h("input", { type: "checkbox", id: `md-r-${i}-${id}`, value: id }); i_.addEventListener("change", () => { if (i_.checked) want.add(id); else want.delete(id); chose(); }); boxes.push({ id, i_ }); return h("label", { for: i_.id }, i_, name); };
      const soon = r.next.filter((x) => x.on > r.first).map((x) => `${quoted(x.name)}, ${dated(x.on)}`), near = r.near.map((x) => `${quoted(x.name)}, ${x.total}`), why = h("div", { class: "md-warns", "aria-live": "polite" });
      // a number written into it: the very words, beside whom they would be opened to
      const lets = (r.held?.people ?? []).map((p) => { const box = h("input", { type: "checkbox", id: `md-o-${i}-${p.id}`, checked: p.open }); box.addEventListener("change", () => { open.set(r.key, { words: r.held.words, people: lets.filter((x) => x.box.checked).map((x) => x.p.id) }); if (box.checked && !chosen(p)) { want.add(p.id); return chose(); } told(); }); return { p, box, el: h("label", { for: box.id }, box, p.name) }; });
      const held = lets.length ? h("fieldset", { class: "md-pick md-held" }, h("legend", {}, "There is a number written into it. Who may hear these very words?"), h("p", {}, (r.held.shown ?? r.held.words).map(quoted).join(" ")), lets.map((x) => x.el)) : null;
      const chosen = (x) => want.has(x.id) || want.has(x.role);
      const told = () => {
        const ticks = hid ? r.ticks ?? [] : [], cant = [...[...r.cant.filter((x) => !ticks.some((t) => t.id === x.id)), ...ticks.map((t) => ({ ...t, why: hid.has(t.role) ? t.hid : t.seen }))].filter((x) => !lets.some((l) => l.p.id === x.id)), ...lets.map(({ p, box }) => ({ ...p, why: box.checked ? p.waits : "may not see both costs and prices, and you haven't opened its number to them" }))].filter((x) => x.why), never = new Set(cant.filter((x) => x.why !== r.waits).map((x) => x.id));
        const shut = (id) => { const of = people.filter((p) => p.id === id || p.role === id); return of.length > 0 && of.every((p) => never.has(p.id)); };
        for (const { id, i_ } of boxes) { i_.disabled = shut(id); i_.checked = want.has(id) && !i_.disabled; }
        why.replaceChildren(...[...(data.alone || boxes.some((x) => x.i_.checked) ? [] : ["Nobody hears this one."]), ...cant.filter((x) => chosen(x) || shut(x.role)).map((x) => `${x.name} won't hear it: they ${x.why}.`)].map((x) => h("p", { class: "md-warn" }, x)));
      };
      const el = h("div", { class: "md-remind" }, h("p", {}, h("b", {}, r.said)), r.words ? h("p", {}, `${Llm()}'s words with it: ${quoted(r.words)}`) : null, r.unsure ? h("p", { class: "md-warn" }, `This may be a reminder you had before, changed, or a new one.${data.alone ? "" : " Only you hear it until you choose who does."}`) : null,
        h("p", {}, `${r.now ? `${r.now.toLocaleString("en-US")} to say on ${dated(r.first)}, in one alert${r.next.length ? `: ${list([...r.next.filter((x) => x.on === r.first).map((x) => quoted(x.name)).slice(0, 3), ...(r.now > 3 ? [`${(r.now - 3).toLocaleString("en-US")} more`] : [])])}` : ""}.` : `Nothing to say on ${dated(r.first)}.`}${soon.length ? ` Then ${soon.slice(0, 3).join("; ")}.` : ""}${near.length ? ` Now: ${near.slice(0, 3).join("; ")}.` : ""}`),
        data.alone ? h("div", { class: "md-pick" }, box("owner", "Remind me of this")) : h("fieldset", { class: "md-pick md-who" }, h("legend", {}, "Who hears it?"), box("owner", "You"), roles.map((x) => box(x.id, x.name)), people.length ? h("details", { open: people.some((p) => r.to.includes(p.id)) }, h("summary", {}, "Somebody by name"), people.map((p) => box(p.id, p.name))) : null), held, why,
        r.empty.length ? h("p", { class: "md-none" }, `Nobody of yours is in ${list(r.empty)} yet.`) : null, r.notes.map((x) => h("p", { class: "md-none" }, x)));
      told(); again.push(told); return el;
    };
    return { el: [h("p", {}, WHEN()), data.reminders.map(one)], picked: () => Object.fromEntries(changed), opened: () => Object.fromEntries(open), hides: (roles) => { hid = new Set(roles); for (const f of again) f(); } };
  }
  /** On one that is on: its reminders, and who hears each. */
  function remindsBox() {
    if (data.draft || !data.reminders?.length) return null;
    const b = remindBox(), n = data.reminders.length;
    return h("details", { class: "md-shut md-reminds" }, h("summary", {}, `${n === 1 ? "It has a reminder." : `It has ${n} reminders.`} `, h("span", {}, data.alone ? "When it goes, or stop it" : "Who hears, and when")), b.el,
      h("div", { class: "md-acts" }, button(data.alone ? "Save" : "Save who hears", async () => { const { status, data: d } = await post({ do: "remind_to", piece: data.piece, to: b.picked(), open: b.opened() }); if (status !== 200) return say(d?.say ?? LOST); went(d.said); }, true)));
  }

  /** What is new in it, what it reads and can change, whom it is closed to and what is lost: asked for afresh, and read before the press. */
  async function consent() {
    const mine = turn, got = await post({ do: "open", piece: data.piece, draft: true }); if (mine !== turn || !root()) return;
    if (got.status !== 200) return say(got.data?.say ?? LOST);
    if (got.data.n !== data.n) { after = `${Llm()} wrote a newer version. This is it.`; return open(); }
    data.said = got.data.said; data.ran = got.data.ran; data.tried = got.data.tried; data.came = got.data.came; examples(); data.reminders = got.data.reminders; data.team = got.data.team;
    ask(onBox({ data, post, go: (r) => open(r), reminds: data.reminders?.length ? remindBox() : null, done: (d) => went(d.said, { piece: data.piece }), close: () => { parts.ask.replaceChildren(); parts.on?.focus(); } }));
  }
  /** Taken out at the press, unless other software of theirs reads what this one keeps: then it says which first. */
  async function outAsk() {
    const mine = turn, out = async (sure) => { doing = true; return post({ do: "out", piece: data.piece, ...(sure ? { sure: true } : {}) }).finally(() => { doing = false; }); }, { status, data: d } = await out(false); if (mine !== turn || !root()) return;
    if (status === 200) return went(d.said, { piece: data.piece }); if (!d?.ask) return say(d?.say ?? LOST);
    ask(h("section", { class: "md-ask", "aria-label": "Before it is taken out" }, h("h2", {}, `Take out ${data.name}?`), h("p", {}, d.ask), h("div", { class: "md-acts" }, button("Leave it on", () => parts.ask.replaceChildren()), button("Take it out anyway", async () => { const r = await out(true); if (r.status !== 200) return say(r.data?.say ?? LOST); went(r.data.said, { piece: data.piece }); }))));
  }
  /** The version before: what that would change, read before the press, and the way forward again after it. One that was taken out comes back as it was. */
  async function backAsk() {
    const mine = turn, { status, data: d } = await post({ do: "back", piece: data.piece, look: true }); if (mine !== turn || !root()) return;
    if (status !== 200) return say(d?.say ?? LOST); if (d.now == null) return act("back")();
    ask(backBox({ look: d, piece: data.piece, post, done: (r) => went(r.said, { piece: data.piece }), close: () => parts.ask.replaceChildren() }));
  }
  /** What the last run of it said, in what stands open to be read before Turn it on. */
  async function freshly() {
    const box = parts.ask?.firstElementChild, mine = turn; if (!box?.ran) return;
    const got = await post({ do: "open", piece: data.piece, draft: true }).catch(() => null); if (mine === turn && got?.status === 200 && got.data.n === data.n && box.isConnected) { data.ran = got.data.ran; box.ran(got.data.said); }
  }
  /** What should be different about it, in their words: kept as a request and handed to their LLM where they said it, as in Hubris. */
  function changeAsk() {
    const words = h("textarea", { class: "yr-say-t", id: "md-change", rows: 4, "data-most": MOST_SAID, placeholder: "Say it the way you would say it to us." }), said_ = h("p", { class: "ow-said", role: "status", "aria-live": "polite", "data-gap-said": "" });
    const send = h("button", { class: "ws-btn ws-btn-1", type: "submit" }, BUILD_IT), shut = () => { parts.ask.replaceChildren(); parts.change?.focus(); };
    const form = h("form", { class: "md-change" }, h("label", { class: "yr-say-l", for: "md-change" }, `What should change in ${data.name}?`), words, h("div", { class: "md-acts" }, send, button("Not now", shut)), said_);
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); const mine = turn; if (!words.value.trim()) return words.focus();
      send.disabled = true; const { status, data: d } = await api("POST", { gap: { do: "say", words: words.value.trim(), change: data.piece } }).catch(() => ({ status: 0 })); send.disabled = false;
      if (status === 401) return signin(); if (mine !== turn || !form.isConnected) return; if (!d?.give) { said_.textContent = d?.say ?? LOST; return; }
      if (d.view) kept(d.view); const t = document.createElement("template"); t.innerHTML = giveClaude(d.give, { on: connected(), done: null });
      const box = h("div", { class: "md-change" }, t.content.firstElementChild, h("div", { class: "md-acts" }, button("Done", shut))); parts.ask.replaceChildren(box); box.querySelector("[data-give] button")?.focus(); look(true);
    });
    parts.ask.replaceChildren(form); words.focus(); form.scrollIntoView({ block: "nearest" });
  }
  /**
   * One thing opened from a search or from another thing's page (&at= in the address): what it says now stands over the piece, whatever screen the piece opens
   * on, and the piece is told, so it can show it too (hub.opened). Only what this person may see: the server answers.
   */
  async function one() {
    const at = root()?.dataset.madeAt, mine = turn; if (!parts.one) return; if (!at || !data || data.draft) return parts.one.replaceChildren();
    const [kind, key] = at.split("/"), { status, data: d } = await post({ do: "one", piece: data.piece, n: data.n, kind, key }).catch(() => ({ status: 0 })); if (mine !== turn || !root() || root().dataset.madeAt !== at) return;
    const shut = () => { location.hash = hash({ piece: data.piece }).slice(1); };
    if (status !== 200) return parts.one.replaceChildren(h("div", { class: "md-warn" }, h("p", {}, d?.say ?? LOST), button("OK", shut)));
    const x = d.one; parts.one.replaceChildren(h("section", { class: "ws-card md-one", "aria-label": x.name }, h("header", { class: "ws-card-h" }, h("h2", {}, x.name, h("span", {}, x.of)), button("Close", shut)), x.facts.length ? h("dl", {}, x.facts.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))) : h("p", { class: "md-none" }, "Nothing else is filled in on it yet.")));
    parts.one.scrollIntoView({ block: "nearest" }); running?.show(kind, key);
  }
  /** A newer file of a list, from the press on the map (&bring= in the address): what it would change, line by line, once. */
  function bring() {
    const at = root()?.dataset.madeBring; if (!at || !parts.sheet || data.draft || seen) return;
    delete root().dataset.madeBring; const [kind, list] = at.split("/"); parts.sheet.look({ name: data.sheet.newer?.find((x) => x.list === list)?.file ?? "", list, kind });
  }
  const ask = (el) => { parts.ask.replaceChildren(el); (el.querySelector(":scope > .md-acts button") ?? el.querySelector(".md-acts button")).focus(); el.scrollIntoView({ block: "nearest" }); };
  /** Always under its name: whose words and sums these are, and what they stand on. Said of the piece by us, so nothing here vouches for it. */
  function by() {
    const s = data.said; if (!s) return h("p", { class: "md-by", "data-over": "" }, `${theirLlm()} wrote this, sums included. Never type a password or a card number into it.`);
    const row = (name, ...what) => h("div", {}, h("dt", {}, name), h("dd", {}, what));
    const files = (x) => { const m = new Map(); for (const p of x.of) m.set(p.from, [...(m.get(p.from) ?? []), p.name]); return [...m].map(([f, ps]) => h("p", {}, `${list(ps)}${f ? `, ${/^(entered|set) in/.test(f) ? "" : "from "}${f}` : ""}`)); };
    return h("details", { class: "md-by", "data-over": "" }, h("summary", {}, `${Llm()} wrote this, sums included. Never type a password or a card number into it. `, h("span", {}, "What it works with")),
      // one that is on is there to be worked in: what its LLM says of it, and what the owner typed, are read here and take no room over it
      data.draft ? null : h("p", {}, `${Llm()} describes it as ${quoted(data.does)}.`), !data.draft && data.on && data.requests?.answers.length ? h("div", { class: "md-req" }, h("p", {}, "You asked for this in Hubris:"), h("ul", {}, data.requests.answers.map((x) => askRow(x, "Not this one", true)))) : null, h("dl", {},
      s.reads.map((x) => row(x.name, files(x))), s.keeps.map((x) => row(x.name, h("p", {}, `${list(x.of.map((p) => p.name))}, entered here`))), !s.reads.length && !s.keeps.length ? row("Reads", h("p", {}, "Nothing of yours.")) : null));
  }
  /** On one that is on: whom it is closed to and why, and the owner's press that opens it to one of them, under the words that say what could happen. */
  function shutBox() {
    const s = data.said?.shut; if (data.draft || !s?.people.length) return null;
    const to = (open) => s.people.filter((p) => p.open === open), names = (xs) => (xs.length > 6 ? `${xs.slice(0, 5).map((p) => p.name).join(", ")} and ${xs.length - 5} more` : list(xs.map((p) => p.name))), shut = to(false), opened = to(true);
    const b = data.said.beside, q = shut.length && asksHere() ? besidePart(b, b.ask.filter((x) => x.state === "open")) : null;
    const press = (p, what, label) => button(label, async () => { const { status, data: d } = await post({ do: what, piece: data.piece, people: [{ id: p.id, of: p.of }], ...(q && what === "let" ? { beside: q.picked() } : {}) }); if (status !== 200) return say(d?.say ?? LOST); went(d.said); });
    return h("details", { class: "md-shut" }, h("summary", {}, [shut.length ? `Closed to ${names(shut)}.` : "", opened.length ? `You opened it to ${names(opened)}.` : ""].filter(Boolean).join(" "), " ", h("span", {}, "Why, and change it")),
      shut.length ? [s.says.map((x) => h("p", {}, x)), q?.el, h("div", { class: "md-acts" }, shut.map((p) => press(p, "let", `Open it to ${p.name}`)), q ? seeAs(b, open) : null)] : null,
      opened.length ? [s.opened.map((x) => h("p", {}, x)), h("div", { class: "md-acts" }, opened.map((p) => press(p, "unlet", `Close it to ${p.name}`)))] : null);
  }
  const askRow = (x, label, no) => h("li", {}, h("span", {}, quoted(x.words)), button(label, async () => { const { status, data: d } = await post({ do: "answers", piece: data.piece, request: x.id, ...(no ? { no } : {}) }); if (status !== 200) return say(d?.say ?? LOST); went(d.said); }));
  /** Which of what they typed in Hubris this piece is: said where it is known, asked where it isn't, one press either way. */
  function asksBox() {
    const r = data.requests; if (data.draft || !data.on || !r) return null;
    if (r.answers.length) return data.said ? null : h("details", { class: "md-shut md-req" }, h("summary", {}, "You asked for this in Hubris. ", h("span", {}, "See what you typed")), h("ul", {}, r.answers.map((x) => askRow(x, "Not this one", true))));
    return r.open.length ? h("details", { class: "md-shut md-req" }, h("summary", {}, "Did you ask for this in Hubris? ", h("span", {}, "Pick what you typed")), h("ul", {}, r.open.map((x) => askRow(x, "This one", false)))) : null;
  }
  /** The question of what its code writes beside prices stands with the press that lets somebody in, while nobody it is asked about is in yet. */
  const asksHere = () => { const b = data.said?.beside; return Boolean(b?.ask.some((x) => x.state === "open") && b.as.length && b.as.every((p) => !p.open)); };
  let after = null, act_ = null, over = false, doing = false;   // over: another version is on than the one on this screen, which stays said until it is opened again
  /** Something changed what runs: the screen is opened again, with what was done said on it. */
  function went(said, to = null, way = null) { moved(); after = said; act_ = way; if (to && location.hash !== hash(to)) { location.hash = hash(to).slice(1); return; } open(); }
  // while it is taken out or put back, what the piece on screen is refused is no news: the screen is about to be another
  const act = (what) => async () => { doing = true; const { status, data: d } = await post({ do: what, piece: data.piece }).finally(() => { doing = false; }); if (status !== 200) return say(d?.say ?? LOST); went(d.said, what === "clear" ? null : { piece: data.piece }); };

  async function open(as = null) {
    const el = root(); if (!el) return;
    halt(); over = false;
    const mine = turn, id = el.dataset.made;
    if (id === "all") { await all(); return look(true); }
    if (id === "new") {
      // from when it waits is settled before it says so: one written a moment after is then never missed
      if (since === undefined) { const { status, data: d } = await post({ do: "look", piece: id }).catch(() => ({ status: 0 })); if (mine !== turn || !root()) return; if (status === 200) since = d.since; }
      plain("New software", `Waiting for ${llm()} to write it. It opens here by itself, on your own business.`, handBox({ post }));
      return look(true);
    }
    const got = await post({ do: "open", piece: id, draft: el.hasAttribute("data-made-draft"), ...(as ? { as } : {}) });
    if (mine !== turn || !root()) return;
    if (got.status !== 200 && as) { await open(); return say(got.data?.say ?? LOST); }
    if (got.status !== 200) { if (got.status !== 401) plain("Your software", got.data?.say ?? LOST); return; }
    if (got.data.out) { data = got.data; parts = { said: h("p", { class: "md-said", role: "status" }) }; plain(data.name, "It is taken out. What was entered in it is kept, and comes back with it.", h("div", { class: "md-acts" }, data.can.back ? button("Put it back", act("back"), true) : null, data.waiting ? h("a", { class: "ws-btn", href: hash({ piece: data.piece, draft: 1 }) }, "Try the newer version") : null), parts.said); say(after); after = null; return look(); }
    data = got.data; seen = as; stamp = null; parts = { one: h("div", { class: "md-one-w" }), made: h("div", { class: "md-examples", "aria-live": "polite" }), said: h("p", { class: "md-said", role: "status" }), ask: h("div"), box: h("div", { class: "md-box" }), today: h("section", { class: "md-today" }), aside: h("div", { class: "md-aside", "aria-hidden": "true", inert: true }) };
    const can = data.can ?? {};
    // a sheet they keep, brought in around the piece, with a way back: into the draft like anything else entered in it, or into the one that is on
    if (data.sheet && !as) parts.sheet = sheetBox({ post, data, out: went, kept: (d) => went(d.said, null, button("Take it back out", async () => { const r = await post({ do: "sheet_out", piece: data.piece, n: data.n, save: d.save }); if (r.status === 200) went(r.data.said); else say(r.data?.say ?? LOST); })) });
    shape(h("header", { class: "md-top" }, h("div", {}, h("h1", {}, data.name), !data.draft && data.said ? null : h("p", { class: "md-line" }, data.draft ? `A draft. What you enter stays in it, through new versions too.${data.alone ? "" : " Only you see it until you turn it on."}` : `${theirLlm()} describes it as ${quoted(data.does)}.`), data.as ? h("p", { class: "md-line" }, `You see it as ${data.as.name} would. Nothing is kept from here.`) : null),
      h("div", { class: "md-acts" },
        data.as ? button("Back to your own view", () => open(), true) : null,
        data.roles?.length ? h("label", { class: "md-as" }, "See it as ", (() => { const s = h("select", {}, h("option", { value: "" }, "You"), data.roles.map((r) => h("option", { value: r.id, selected: r.id === as }, r.name))); s.addEventListener("change", () => open(s.value || null)); return s; })()) : null,
        data.sheet && !as ? button("Bring in a spreadsheet", () => parts.sheet.open()) : null,
        !as && (can.on || can.out) ? (parts.change = button("Ask for a change", changeAsk)) : null,
        data.draft ? (parts.clear = button("Clear", clearAsk)) : null,
        data.waiting ? h("a", { class: "ws-btn", href: hash({ piece: data.piece, draft: 1 }) }, "Try the newer version") : null,
        data.draft && data.on ? h("a", { class: "ws-btn", href: hash({ piece: data.piece }) }, "Open the one that's on") : null,
        data.left ? button("What was left out", () => ask(leftBox({ left: data.left, piece: data.piece, post, done: (d) => went(d.said), close: () => parts.ask.replaceChildren() }))) : null,
        !data.draft && can.back ? button("Put the last version back", backAsk) : null, !data.draft && can.out ? button("Take it out", outAsk) : null,
        data.draft && can.back && !data.on ? button("Put the last version back", backAsk) : null,
        data.draft && can.on ? (parts.on = button("Turn it on", consent, true)) : null)),
    shutBox(), asksBox(), by(), cashBox({ data, post, done: (x) => went(x), say }), besideBox({ data, post, done: (x) => went(x), say, go: open, held: asksHere() }), remindsBox(), goneBox(), olderBox(),
    parts.one, parts.made, parts.ask, parts.said, parts.sheet?.el, parts.box, parts.today, parts.aside);
    say(after ?? (data.waiting ? `${Llm()} wrote a newer version. It waits for you to try it.` : null), act_); after = act_ = null; cleared();
    const held = flag(data.piece), key = `${data.n}`;
    // started and never seen to run: the last time took the page down with it
    if (held.get() === key) stopped("It stopped answering last time, so it wasn't started again."); else await start(as);
    if (mine === turn) { look(true); one(); bring(); }
  }

  /** There is something to clear only once something was entered. */
  const cleared = () => { if (parts.clear) parts.clear.hidden = !data.came || !(data.came.typed || data.came.sheets.length || data.came.examples || data.came.of?.pressed || data.came.of?.added); examples(); };
  /** Made-up lines their Claude put into the draft: said over the piece by us, however the piece draws them, and on every page printed from it. */
  function examples() {
    const n = data?.draft ? data.came?.examples ?? 0 : 0, m = data?.draft ? data.came?.added?.made ?? 0 : 0, one = n === 1, some = (x) => x.toLocaleString("en-US");
    const marks = [n ? `${one ? "1 made-up example is" : `${some(n)} made-up examples are`} in this.` : "", m ? `${m === 1 ? "1 thing its own code saved by itself is" : `${some(m)} things its own code saved by itself are`} in this.` : ""].filter(Boolean); markPaper(marks.length ? `${marks.join(" ")} Not for use.` : ""); if (!parts.made) return;
    parts.made.replaceChildren(...(n ? [h("p", {}, h("b", {}, one ? "1 example is in this." : `${n.toLocaleString("en-US")} examples are in this.`), ` ${Llm()} made ${one ? "it" : "them"} up to show how it works. ${one ? "It isn't" : "They aren't"} on Today, in a reminder or in a spreadsheet, and ${one ? "it stays" : "they stay"} behind when you turn this on. Change one in a form and save it, and it is yours.`),
      button(one ? "Take it away" : "Take them away", async () => { const { status, data: d } = await post({ do: "clear", piece: data.piece, what: ["examples"] }); if (status !== 200) return say(d?.say ?? LOST); went(d.said); })] : []), ...(m ? [h("p", {}, h("b", {}, m === 1 ? "1 thing in this was saved by its own code." : `${some(m)} things in this were saved by its own code.`), ` Nobody pressed or typed just before. When you turn this on you say ${m === 1 ? "whether it stays" : "which of them stay"}.`)] : []));
  }
  /** What they typed, each sheet by its name, and the examples: any of them, and nothing until it is ticked. */
  async function clearAsk() {
    const mine = turn, got = await post({ do: "open", piece: data.piece, draft: true }); if (mine !== turn || !root()) return; if (got.status !== 200) return say(got.data?.say ?? LOST); data.came = got.data.came; data.tried = got.data.tried; cleared();
    ask(clearBox({ came: data.came, piece: data.piece, post, done: (d) => went(d.said), close: () => { parts.ask.replaceChildren(); parts.clear?.focus(); } }));
  }
  /** A draft with lines for Today: what they would say of what is entered in it now. */
  async function today() {
    const mine = turn; if (!data?.draft || !data.today || !data.said) return;
    const { status, data: d } = await post({ do: "today", piece: data.piece, n: data.n, ...(seen ? { as: seen } : {}) }).catch(() => ({ status: 0 })); if (status !== 200 || mine !== turn) return;
    parts.today.replaceChildren(h("h2", {}, `What it will say on ${seen ? `Today for ${data.roles.find((r) => r.id === seen)?.name ?? seen}` : "Today"}, once it is on`), (d.cant ?? []).map((c) => h("p", { class: "md-warn" }, `${quoted(c.title)} can't be on Today: ${c.why}.`)), d.today.length ? h("ul", {}, d.today.slice(0, 6).map((x) => h("li", {}, h("b", {}, x.on), x.says)), d.more ? h("li", { class: "is-more" }, `and ${d.more} more in the next 30 days`) : null) : h("p", {}, "Nothing in the next 30 days, from what is entered so far."));
  }
  /** What it reads that is off their map, over the piece: who took it off and when, with the press that puts it back. Whoever it is shared with is told and has none. */
  function goneBox() {
    if (!data.missing.length) return null;
    const put = (g) => button(data.gone.length > 1 ? `Put ${g.what} back` : "Put it back", async () => {
      const { status, data: d } = await api("POST", g.back.kind ? { define: { do: "back", id: g.back.kind } } : g.back.piece ? { made: { do: "back", piece: g.back.piece } } : { drop: { do: "back", at: g.back.files } }).catch(() => ({ status: 0 }));
      if (status !== 200) return say(d?.say ?? LOST);
      moved(); after = d.said; open(seen);
    });
    return h("div", { class: "md-warn" }, data.gone ? data.gone.map((g) => h("p", {}, `${g.says} `, g.back ? put(g) : null)) : h("p", {}, `Something this reads is gone: ${list(data.missing)}.`), h("p", {}, "What stands on it may be empty or wrong until it is back."));
  }
  /** A list it reads that software this person can't open keeps now: its file is what shows, and nobody works from that unaware. */
  const olderBox = () => (data.older?.length ? h("div", { class: "md-warn" }, data.older.map((x) => h("p", {}, x))) : null);
  const backOffer = () => (data.can?.back && !data.draft ? button("Put the last version back", backAsk) : null);
  function stopped(words) { running?.stop(); running = null; parts.box.replaceChildren(h("p", { class: "md-stopped" }, words)); say("", null); parts.box.append(h("div", { class: "md-acts" }, button("Start it again", () => { flag(data.piece).set(null); parts.box.replaceChildren(); return start(); }), backOffer())); }
  const failed = (what, said) => { post({ do: "failed", piece: data.piece, n: data.n, what, said }).catch(() => {}); };
  async function start(as = null) {
    const mine = turn, held = flag(data.piece), told = new Set(), key = `${data.n}`;
    const no_ = loose(); if (no_) return stopped(no_);
    const p = await runPiece({ box: parts.box, data, post, as, on: {
      error(words) { if (doing || told.has(words)) return; told.add(words); if (told.size <= 5) failed("error", words); no(data.draft ? `Its code stopped at something: ${words}` : data.missing.length ? "Part of it can't be shown until what it reads is back." : "Something in this one went wrong, so part of it may not work.", data.missing.length ? null : backOffer()); },
      // asked for wrongly by its own code: its writer reads what, ids and all, and the owner that something is off
      refused(words, code) { if (ITS.includes(code)) { if (told.has(words)) return; told.add(words); if (told.size <= 5) failed("error", words); return no(data.draft ? `Its code asked for something in a way that can't be answered, so part of it may not work. ${Llm()} can see what.` : data.missing.length ? "Part of it can't be shown until what it reads is back." : "Something in this one went wrong, so part of it may not work.", data.missing.length ? null : backOffer()); }
        // it asked first and they said no: that is what they wanted, and nothing went wrong
        if (code === "ask" && /the answer was no/.test(words)) return say("Nothing was saved.");
        if (doing && code === "newer" || over && code !== "newer") return; over = code === "newer"; no(words, code === "newer" ? button("Open it again", () => open()) : null); },
      saved(got, by) { if (data.draft) { data.tried = got.tried ?? data.tried; data.came = got.came ?? data.came; cleared(); } today(); if (got.save) say(data.draft ? "Kept in this draft." : `Kept.${got.unseen ? ` ${got.unseen}` : ""}`, undoes(inOnePress(got.save, by))); else if (!over && parts.said.classList.contains("is-no")) say(""); },
      open(kind, k) { location.hash = hash({ thing: kind, key: k }).slice(1); },
      hung() { failed("hung", "It stopped answering for 5 seconds."); running = null; stopped("It stopped answering, so I took it off the screen. What was kept before that is safe."); },
      left() { failed("left", "It tried to leave its frame."); running = null; stopped("It tried to open something outside Hubricon, so I stopped it."); },
      filled() { failed("left", "It tried to fill up the Back button."); running = null; stopped("It tried to fill up the Back button, so I stopped it."); },
      redrawn(did) { if (!did) { running?.stop(); start(as); } },
    } });
    if (mine !== turn) return p.stop();
    held.set(key); running = Object.assign(p, { held }); today();
    // it has drawn and still answers after a moment: it can be started by itself next time
    setTimeout(() => { if (p.frame.isConnected) held.set(null); }, 7000);
  }
  // a piece saves 50 at a time: what one press put in over several saves goes back in one Undo. The next save is of the same press where nobody pressed again, or it came at once after the last answer
  let same = null;
  function inOnePress(save, by) {
    const now = performance.now(), one = same && by && ((by.turn === same.turn && by.began - same.at < SOON) || (by.began >= same.at && by.began - same.at < AT_ONCE));
    same = { turn: by?.turn, at: now, saves: [...(one ? same.saves : []), save] }; return same.saves;
  }
  const undoes = (saves) => button("Undo", async () => { same = null; const send = (yes) => post({ do: "undo", piece: data.piece, n: data.n, save: saves.at(-1), ...(saves.length > 1 ? { with: saves.slice(0, -1) } : {}), ...(yes ? { yes } : {}) }); let { status, data: d } = await send(); if (status !== 200 && d?.code === "ask" && (await saidYes(d.asks))) ({ status, data: d } = await send(d.asks.map((x) => x.say))); say(status === 200 ? d.said : d?.say ?? LOST); if (status === 200) { if (data.draft) { data.tried = d.tried; data.came = d.came; cleared(); today(); } running?.changed(); } });

  // ── an open screen looks for a newer version, and runs one when Claude asks how it went ──
  // often while their own Claude is at work, or while they wait for something it has not written yet; else at rest
  const waited = (is) => { if (!is) { waitedFrom = 0; return false; } waitedFrom ||= performance.now(); return performance.now() - waitedFrom < BUSY; };
  // a page just opened looks soon after, whatever was known before: only an answer says that nothing is being built
  function look(opened = false) { clearTimeout(timer); const often = waited(root()?.dataset.made === "new") || soon || opened; timer = setTimeout(looked, often ? LOOK : REST); due = true; }
  async function looked() {
    last = performance.now(); due = false;
    const el = root(), mine = turn; if (!el) return;
    // a member of the team has nothing to look for: a draft is the owner's
    if (data && !data.said && !["all", "new"].includes(el.dataset.made)) return;
    const id = el.dataset.made, { status, data: d } = await post({ do: "look", piece: id, ...(id === "new" ? { since } : {}), ...(stamp ? { stamp } : {}) }).catch(() => ({ status: 0 }));
    if (mine !== turn || root() !== el) return;
    if (status === 401 || status === 403) return;
    if (status === 200) {
      soon = d.soon === true; unanswered(d.missed); if (d.stands !== undefined && d.stands !== stands()) moved();
      if (id === "new") { since = d.since; if (d.piece) { since = undefined; location.hash = hash({ piece: d.piece }).slice(1); return; } }
      else if (id !== "all" && data && !over) {
        // examples came in, or went, through the connector: the piece draws again and the line over it says how many
        if (data.draft && d.stamp) { stamp = d.stamp; if (d.draft === data.n && d.examples !== data.came?.examples) { data.came = { ...data.came, examples: d.examples }; cleared(); running?.changed(); } }
        // its checks came in while the owner reads what it does: what they said is put in its place, and every tick stays as it is
        if (data.draft && d.draft === data.n && d.ran !== data.ran) { await freshly(); if (mine !== turn || root() !== el) return; }
        if (data.draft && d.draft && d.draft !== data.n) { after = `${Llm()} wrote a newer version. This is it.`; return open(seen); }
        if (!data.draft && d.draft && d.draft !== data.waiting) { data.waiting = d.draft; say(`${Llm()} wrote a newer version.`, h("a", { class: "ws-btn", href: hash({ piece: id, draft: 1 }) }, "Try it")); }
      }
      if (d.run && running && !(data?.draft && data.piece === d.run.piece) && !data?.alone) beside(d.run); else take(d.run);
    }
    look();
  }
  const take = (run) => { if (run && !reporting && !loose()) { reporting = true; const unseen = document.hidden; report(run).then((ran) => { if (ran && unseen) { tries.set(run.piece, run.name); back_(); } }).catch(() => {}).finally(() => { reporting = false; }); } };
  // ── what their own Claude asked of this window while another was in front of it: said once they are back, over whatever page they left, until they have read it ──
  const tries = new Map(), told = new Set(), openedAt = Date.now(); let missed = null;
  function back_() {
    document.querySelector(".md-back")?.remove(); const main = document.querySelector(".ow-main"); if (document.hidden || !main || (!missed && !tries.size)) return;
    const names_ = [...tries.values()], at = missed ? new Date(missed.heard - missed.ago).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
    main.before(h("div", { class: "md-back", role: "status" }, h("p", {}, missed ? `${Llm()} asked to check ${missed.name} at ${at} and this window didn't answer in time. Ask it to check again.` : `While you were away, ${llm()} checked ${list(names_)} in this window.`),
      h("a", { class: "ws-btn", href: hash({ piece: missed ? missed.piece : [...tries.keys()].at(-1), draft: 1 }), onClick: () => setTimeout(() => { missed = null; tries.clear(); back_(); }, 0) }, "Open it"), h("button", { type: "button", class: "ws-btn", onClick: () => { missed = null; tries.clear(); back_(); } }, "OK")));
  }
  /** A check that got no answer, once each, and only one that was asked while this page was open. */
  function unanswered(m) { const id = m && `${m.piece}/${m.turn}`; if (!m || told.has(id) || m.ago > Date.now() - openedAt) return; told.add(id); missed = { ...m, heard: Date.now() }; back_(); }
  // ── on any other page of theirs: a check their Claude asks for runs there too, out of sight, and what they wait for in Hubris is said when it is written ──
  let shelf = null, waits = null;
  const away = () => { clearTimeout(timer); timer = null; if (root() || !builds()) return; const often = waited(Boolean(document.querySelector("[data-give-said]"))) || soon || first; timer = setTimeout(awayLook, often ? AWAY : REST); due = true; };
  // back from their own Claude's window: look now, and not at the end of a rest. A press inside a piece's frame and out again counts as coming back too, so never twice in five seconds
  const back = () => { if (document.hidden || !timer || !due || performance.now() - last < AWAY) return; clearTimeout(timer); timer = setTimeout(root() ? looked : awayLook, 0); };
  addEventListener("focus", back); document.addEventListener("visibilitychange", () => { back(); back_(); });
  async function awayLook() {
    last = performance.now(); due = false; first = false;   // drawn again before its first look, it still looks soon after it opened
    if (root() || !builds()) return away();
    // each hand-over that stands open waits for its own request, and is told only of what was written for that one
    const gives = [...document.querySelectorAll("[data-give]")].filter((x) => x.querySelector("[data-give-said]")), { status, data: d } = await api("POST", { made: { do: "look", piece: gives.length ? "new" : "", ...(gives.length ? { requests: gives.map((x) => x.dataset.give), ...(waits ? { since: waits } : {}) } : {}) } }).catch(() => ({ status: 0 }));
    if (root() || status === 401 || status === 403 || status === 404) return;   // signed out, or it is not theirs: nothing here asks again
    if (status === 200) {
      soon = d.soon === true; unanswered(d.missed); waits = gives.length ? waits ?? d.since : null;
      for (const { request, piece } of d.wrote ?? []) for (const give of gives) if (give.isConnected && give.dataset.give === request) {
        wrote(request, piece); const said = give.querySelector("[data-give-said]"); said.replaceChildren("Your LLM wrote it. ", h("a", { href: hash({ piece }) }, "Open it")); for (const x of [...said.parentNode.children]) if (x !== said) x.remove(); said.removeAttribute("data-give-said");
      }
      take(d.run); if (d.stands !== undefined && d.stands !== stands() && await moved(true)) return;
    }
    away();
  }
  /**
   * While software may be shared with staff, a draft is never run on a page where something else runs: not beside a piece that is on, nor beside another draft.
   * Another tab has a moment to do it. While all of it is the owner's alone there is nobody to keep one piece's figures from, and it runs beside what is open.
   */
  function beside(run) {
    const id = `${run.piece}/${run.turn}`; if (asked?.id !== id) asked = { id, at: performance.now(), told: false };
    if (asked.told || performance.now() - asked.at < 8000) return;
    asked.told = true; if (!over) say(`${Llm()} wants to try ${run.name}. That can't run beside this one.`, h("a", { class: "ws-btn", href: hash({ piece: run.piece, draft: 1 }) }, `Open ${run.name}`));
    post({ do: "report", piece: run.piece, n: run.n, turn: run.turn, report: { beside: data?.name ?? "another piece" } }).catch(() => {});
  }
  async function report(run) {
    const box = () => h("div", { class: "md-aside", "aria-hidden": "true", inert: true }), here = root(), main = here ? null : document.querySelector(".ow-main"); let aside = here ? parts.aside : shelf; if (!here && !main) return;
    if (!aside?.isConnected) (here ?? document.body).append((aside = box())); if (here) parts.aside = aside; else shelf = aside;
    // on a page of ours with no piece on it, as wide as a piece's own page would be (assets/owner.css .ow-wide)
    const width = Math.round(here ? here.clientWidth : Math.min(document.documentElement.clientWidth, 1440) - 2 * parseFloat(getComputedStyle(main).paddingLeft)), got = await post({ do: "open", piece: run.piece, draft: true }); if (got.status !== 200 || got.data.n !== run.n) return;
    if (running && !got.data.alone && !(data?.draft && data.piece === run.piece)) return;   // something was opened meanwhile
    // never in the one on the screen: somebody may be halfway through something in it
    const found = await reportOf({ data: got.data, post, aside, width }); if (found) return (await post({ do: "report", piece: run.piece, n: run.n, turn: run.turn, ...found })).status === 200;
  }

  /**
   * The app draws its page again (a new width, a file that came in). A frame taken off the page starts over, and what was half typed in it is gone:
   * so while a piece runs, everything around it is swapped and it stays where it is. page: the new page, in words. -> whether that was done
   */
  function around(page) {
    const here = root(), app = document.querySelector("#app"), t = document.createElement("template");
    if (!here || !app || !running?.frame.isConnected) return false;
    t.innerHTML = page;
    const next = t.content.querySelector("[data-made]"), up = (el, top) => { const out = []; for (let x = el; x && x !== top; x = x.parentNode) out.push(x); return out; };
    if (!next || next.dataset.made !== here.dataset.made || next.hasAttribute("data-made-draft") !== here.hasAttribute("data-made-draft")) return false;
    const a = up(here, app), b = up(next, t.content);
    if (a.length !== b.length || a.some((x, i) => x.localName !== b[i].localName)) return false;
    // which one thing the address asks for now, or none: Close, or another found by search, while the software stays up
    if (next.dataset.madeAt) here.dataset.madeAt = next.dataset.madeAt; else delete here.dataset.madeAt;
    for (const [i, old] of a.entries()) {
      const fresh = b[i];
      if (i) { for (const { name } of [...old.attributes]) if (!fresh.hasAttribute(name)) old.removeAttribute(name); for (const { name, value } of fresh.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value); }
      while (old.previousSibling) old.previousSibling.remove();
      while (old.nextSibling) old.nextSibling.remove();
      const kin = [...fresh.parentNode.childNodes], at = kin.indexOf(fresh);
      old.before(...kin.slice(0, at)); old.after(...kin.slice(at + 1));
    }
    return true;
  }

  return { around, wake() { if (!root()) away(); }, drawn() { back_(); if (root()) { if (!running?.frame.isConnected) { data = null; open(); } else one(); } else { if (running || timer) halt(); away(); } } };
}
