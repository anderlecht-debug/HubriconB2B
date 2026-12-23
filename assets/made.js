// What stands around a piece of the owner's own software (docs/build/BUILDER.md): its name, whether it is on, what it reads and changes before it
// goes on, Undo, and what to do when it breaks. The piece runs in its closed frame (assets/built-frame.js). Every press here is the person's own:
// nothing the piece says turns anything on, takes it out or undoes it.
import { reportOf, runPiece } from "/assets/built-frame.js";
import { handBox, sheetBox } from "/assets/made-sheet.js";

const LOST = "The connection dropped. Try it again.", LOOK = 2000;
const h = (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === "onClick") el.addEventListener("click", v); else if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v); } el.append(...kids.flat(9).filter((x) => x != null && x !== false)); return el; };
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
const hash = (p) => `#business?${new URLSearchParams(p)}`;
const flag = (id) => ({ key: `hub-made-${id}`, get() { try { return sessionStorage.getItem(this.key); } catch { return null; } }, set(v) { try { if (v) sessionStorage.setItem(this.key, v); else sessionStorage.removeItem(this.key); } catch { /* a private window */ } } });

export function mountMade({ api, signin }) {
  let running = null, data = null, timer = null, since, turn = 0, reporting = false, parts = {};
  const root = () => document.querySelector("[data-made]");
  const post = async (made) => { const r = await api("POST", { made }); if (r.status === 401) signin(); return r; };
  const button = (label, press, main = false) => h("button", { type: "button", class: `ws-btn${main ? " ws-btn-1" : ""}`, onClick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await press(); } finally { b.disabled = false; } } }, label);
  /** Left while it was answering: that is somebody going elsewhere, not a piece that stopped, so it starts by itself next time. */
  const leave = () => { if (running && running.silent() < 4000) running.held.set(null); };
  addEventListener("pagehide", leave);
  function halt() { turn += 1; leave(); running?.stop(); running = null; clearTimeout(timer); timer = null; }

  // ── what is said over and under the piece ──
  function say(words, ...acts) { const el = parts.said; if (el) el.replaceChildren(...(words ? [h("span", {}, words), ...acts.filter(Boolean)] : [])); }
  const shape = (...kids) => { const el = root(); el.replaceChildren(...kids.flat().filter(Boolean)); return el; };
  function plain(title, words, ...more) { shape(h("header", { class: "md-top" }, h("h1", {}, title)), h("p", { class: "md-line" }, words), ...more); }

  async function all() {
    const { status, data: d } = await post({ do: "list" });
    if (!root() || status === 401) return;
    if (status !== 200) return plain("Your software", d?.say ?? LOST);
    if (!d.pieces.length) return plain("Your software", "Nothing has been written yet.", handBox({ post }));
    plain("Your software", "Written by your own Claude, on your own business.", h("ul", { class: "md-list" }, d.pieces.map((p) => h("li", {}, h("a", { href: hash({ piece: p.id }) }, p.name), h("span", {}, p.does), h("b", {}, p.on ? (p.draft ? "On, with a newer version to try" : "On") : p.out ? "Taken out" : "Not on yet")))));
  }

  /** What it reads, what it can change and who can open it: read before the press that turns it on. */
  function consent() {
    const s = data.said, props = (x) => x.of.map((p) => (p.money ? h("em", {}, p.name) : p.name)).flatMap((p, i, a) => (i ? [i === a.length - 1 ? " and " : ", ", p] : [p]));
    const row = (name, ...what) => h("div", {}, h("dt", {}, name), h("dd", {}, what)), does = { add: "add", edit: "change", remove: "remove" };
    const el = h("section", { class: "md-ask", "aria-label": `Before ${data.name} goes on` }, h("h2", {}, `Turn on ${data.name}?`), h("dl", {},
      row("Reads", s.reads.length ? s.reads.map((x) => h("p", {}, h("b", {}, x.name), ": ", props(x))) : h("p", {}, "Nothing from your files.")),
      row("Keeps", s.keeps.length ? s.keeps.map((x) => h("p", {}, h("b", {}, x.name), ": ", props(x))) : h("p", {}, "Nothing of its own.")),
      row("Can change", s.changes.length ? s.changes.map((c) => h("p", {}, `${list(c.who)} can ${list(c.may.map((d) => does[d]))} `, h("b", {}, c.name.toLowerCase()), c.only.length ? `, but only the ${list(c.only)}` : "", c.new ? "" : ", which another piece keeps", ".")) : h("p", {}, "Nothing. It only shows.")),
      row("Who can open it", h("p", {}, s.open.length > 1 ? `${list(s.open)}.` : "Only you.")),
      s.not.length ? row("What it doesn't do", s.not.map((n) => h("p", {}, n))) : null),
    s.money.length ? h("p", {}, `The marked ones are costs or prices.${s.changes.length ? " Only people who see those can open this." : " Anyone who may not see them opens it without them."}`) : null,
    s.pairs.map((p) => h("p", { class: "md-warn" }, `${p.sees} shows prices and can write into something ${p.shown} shows. A person working in ${p.sees} could type a price where ${list(p.who)} would read it.`)),
    h("p", {}, "Your files are never changed. You can take it out again at any time."),
    h("div", { class: "md-acts" }, button("Turn it on", async () => {
      const { status, data: d } = await post({ do: "on", piece: data.piece, n: data.n });
      if (status !== 200) return el.append(h("p", { class: "md-warn", role: "alert" }, d?.say ?? LOST));
      went(d.said, { piece: data.piece });
    }, true), button("Not yet", () => { el.remove(); parts.on?.focus(); })));
    parts.ask.replaceChildren(el); el.querySelector("button").focus(); el.scrollIntoView({ block: "nearest" });
  }
  let after = null, act_ = null;
  /** Something changed what runs: the screen is opened again, with what was done said on it. */
  function went(said, to = null, way = null) { after = said; act_ = way; if (to && location.hash !== hash(to)) { location.hash = hash(to).slice(1); return; } open(); }
  const act = (what) => async () => { const { status, data: d } = await post({ do: what, piece: data.piece }); if (status !== 200) return say(d?.say ?? LOST); went(d.said, { piece: data.piece }); };

  async function open(as = null) {
    const el = root(); if (!el) return;
    halt();
    const mine = turn, id = el.dataset.made;
    if (id === "all") { await all(); return look(); }
    if (id === "new") { plain("New software", "Waiting for your Claude to write it. It opens here by itself, on your own business.", handBox({ post })); return look(); }
    const got = await post({ do: "open", piece: id, draft: el.hasAttribute("data-made-draft"), ...(as ? { as } : {}) });
    if (mine !== turn || !root()) return;
    if (got.status !== 200 && as) { await open(); return say(got.data?.say ?? LOST); }
    if (got.status !== 200) { if (got.status !== 401) plain("Your software", got.data?.say ?? LOST); return; }
    data = got.data; parts = { said: h("p", { class: "md-said", role: "status" }), ask: h("div"), box: h("div", { class: "md-box" }), aside: h("div", { class: "md-aside", "aria-hidden": "true", inert: true }) };
    const can = data.can ?? {};
    // a sheet they keep, brought in around the piece: tried on a draft like any other press, kept with a way back on one that is on
    if (data.sheet && !as) parts.sheet = sheetBox({ post, data, trial: () => running?.trial ?? [], out: went,
      kept(d) { if (d.tried) { running?.trial.push(...d.tried); say(d.said); return running?.changed(); } if (d.save) went(d.said, null, button("Take it back out", async () => { const r = await post({ do: "sheet_out", piece: data.piece, n: data.n, save: d.save }); if (r.status === 200) went(r.data.said); else say(r.data?.say ?? LOST); })); } });
    shape(h("header", { class: "md-top" }, h("div", {}, h("h1", {}, data.name), h("p", { class: "md-line" }, data.draft ? "A draft. Try anything: nothing is kept until you turn it on." : data.does)),
      h("div", { class: "md-acts" },
        data.roles?.length ? h("label", { class: "md-as" }, "See it as ", (() => { const s = h("select", {}, h("option", { value: "" }, "You"), data.roles.map((r) => h("option", { value: r.id, selected: r.id === as }, r.name))); s.addEventListener("change", () => open(s.value || null)); return s; })()) : null,
        data.sheet && !as ? button("Bring in a spreadsheet", () => parts.sheet.open()) : null,
        data.waiting ? h("a", { class: "ws-btn", href: hash({ piece: data.piece, draft: 1 }) }, "Try the newer version") : null,
        data.draft && data.on ? h("a", { class: "ws-btn", href: hash({ piece: data.piece }) }, "Open the one that's on") : null,
        !data.draft && can.back ? button("Put the last version back", act("back")) : null, !data.draft && can.out ? button("Take it out", act("out")) : null,
        data.draft && can.back && !data.on ? button("Put the last version back", act("back")) : null,
        data.draft && can.on ? (parts.on = button("Turn it on", consent, true)) : null)),
    data.missing.length ? h("p", { class: "md-warn" }, `Something this reads is gone: ${list(data.missing)}. What stands on it may be empty or wrong.`) : null,
    parts.ask, parts.said, parts.sheet?.el, parts.box, parts.aside);
    say(after, act_); after = act_ = null;
    const held = flag(data.piece), key = `${data.n}`;
    // started and never seen to run: the last time took the page down with it
    if (held.get() === key) stopped("It stopped answering last time, so it wasn't started again."); else await start(as);
    if (mine === turn) look();
  }

  const backOffer = () => (data.can?.back && !data.draft ? button("Put the last version back", act("back")) : null);
  function stopped(words) { running?.stop(); running = null; parts.box.replaceChildren(h("p", { class: "md-stopped" }, words)); say("", null); parts.box.append(h("div", { class: "md-acts" }, button("Start it again", () => { flag(data.piece).set(null); parts.box.replaceChildren(); return start(); }), backOffer())); }
  const failed = (what, said) => { post({ do: "failed", piece: data.piece, n: data.n, what, said }).catch(() => {}); };
  async function start(as = null, trial = []) {
    const mine = turn, held = flag(data.piece), told = new Set(), key = `${data.n}`;
    if (!window.trustedTypes) return stopped("This browser can't keep your software closed in. Open it in a current Chrome, Edge or Safari.");
    const p = await runPiece({ box: parts.box, data, post, as, trial, on: {
      error(words) { if (told.has(words)) return; told.add(words); if (told.size <= 5) failed("error", words); say(data.draft ? `Its code stopped at something: ${words}` : "Something in this one went wrong, so part of it may not work.", backOffer()); },
      refused(words) { say(words); },
      saved(got) { if (got.tried) say("Tried. Nothing is kept in a draft."); else if (got.save) say("Kept.", undoes(got.save)); },
      open(kind, k) { location.hash = hash({ thing: kind, key: k }).slice(1); },
      hung() { failed("hung", "It stopped answering for 5 seconds."); running = null; stopped("It stopped answering, so I took it off the screen. What was kept before that is safe."); },
      left() { failed("left", "It tried to leave its frame."); running = null; stopped("It tried to open something outside Hubricon, so I stopped it."); },
      redrawn(did) { if (!did) { const tried = running?.trial; running?.stop(); start(as, tried); } },
    } });
    if (mine !== turn) return p.stop();
    held.set(key); running = Object.assign(p, { held });
    // it has drawn and still answers after a moment: it can be started by itself next time
    setTimeout(() => { if (p.frame.isConnected) held.set(null); }, 7000);
  }
  const undoes = (save) => button("Undo", async () => { const { status, data: d } = await post({ do: "undo", piece: data.piece, n: data.n, save }); say(status === 200 ? d.said : d?.say ?? LOST); if (status === 200) running?.changed(); });

  // ── an open screen looks for a newer version, and runs one when Claude asks how it went ──
  function look() { clearTimeout(timer); timer = setTimeout(looked, LOOK); }
  async function looked() {
    const el = root(), mine = turn; if (!el) return;
    // a member of the team has nothing to look for: a draft is the owner's
    if (data && !data.said && !["all", "new"].includes(el.dataset.made)) return;
    const id = el.dataset.made, { status, data: d } = await post({ do: "look", piece: id, ...(id === "new" ? { since } : {}) }).catch(() => ({ status: 0 }));
    if (mine !== turn || root() !== el) return;
    if (status === 401 || status === 403) return;
    if (status === 200) {
      if (id === "new") { since = d.since; if (d.piece) { since = undefined; location.hash = hash({ piece: d.piece }).slice(1); return; } }
      else if (id !== "all" && data) {
        if (data.draft && d.draft && d.draft !== data.n) { after = "Your Claude wrote a newer version. This is it."; return open(); }
        if (!data.draft && d.draft && d.draft !== data.waiting) { data.waiting = d.draft; say("Your Claude wrote a newer version.", h("a", { class: "ws-btn", href: hash({ piece: id, draft: 1 }) }, "Try it")); }
      }
      if (d.run && !reporting) { reporting = true; report(d.run).catch(() => {}).finally(() => { reporting = false; }); }
    }
    look();
  }
  async function report(run) {
    let aside = parts.aside; if (!aside?.isConnected) root().append((aside = parts.aside = h("div", { class: "md-aside", "aria-hidden": "true", inert: true })));
    const here = data?.draft && data.piece === run.piece && data.n === run.n && running ? running : null, width = Math.round(root().clientWidth);
    let of = data, p = here;
    if (!here) { const got = await post({ do: "open", piece: run.piece, draft: true }); if (got.status !== 200 || got.data.n !== run.n) return; of = got.data; }
    // always on what it opens with: what somebody pressed on the open one is theirs
    if (!here || here.trial.length) p = await runPiece({ box: aside, data: of, post, width });
    try { await post({ do: "report", piece: run.piece, n: run.n, turn: run.turn, report: await reportOf({ running: p, data: of, post, aside, width }) }); } finally { if (p !== here) p.stop(); }
  }

  return { drawn() { if (root()) { if (!running?.frame.isConnected) { data = null; open(); } } else if (running || timer) halt(); } };
}
