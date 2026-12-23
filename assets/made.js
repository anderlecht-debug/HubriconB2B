// What stands around a piece of the owner's own software (docs/build/BUILDER.md): its name, whether it is on, what it reads and changes before it
// goes on, Undo, and what to do when it breaks. The piece runs in its closed frame (assets/built-frame.js). Every press here is the person's own:
// nothing the piece says turns anything on, takes it out or undoes it.
import { reportOf, runPiece } from "/assets/built-frame.js";
import { handBox, sheetBox } from "/assets/made-sheet.js";

const LOST = "The connection dropped. Try it again.", LOOK = 2000;
const h = (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === "onClick") el.addEventListener("click", v); else if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v); } el.append(...kids.flat(9).filter((x) => x != null && x !== false)); return el; };
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
const an = (x) => `${/^[aeiou]/i.test(x) ? "an" : "a"} ${x}`;
/** Words a piece's manifest gives about itself: always in quotes, never said as ours. */
const quoted = (x) => `\u201c${String(x).replace(/[\u201c\u201d"]/g, "'").replace(/\.$/, "")}\u201d`;
const hash = (p) => `#business?${new URLSearchParams(p)}`;
const flag = (id) => ({ key: `hub-made-${id}`, get() { try { return sessionStorage.getItem(this.key); } catch { return null; } }, set(v) { try { if (v) sessionStorage.setItem(this.key, v); else sessionStorage.removeItem(this.key); } catch { /* a private window */ } } });

export function mountMade({ api, signin }) {
  let asked = null, running = null, data = null, seen = null, timer = null, since, turn = 0, reporting = false, parts = {};
  const root = () => document.querySelector("[data-made]");
  const post = async (made) => { const r = await api("POST", { made }); if (r.status === 401) signin(); return r; };
  const button = (label, press, main = false) => h("button", { type: "button", class: `ws-btn${main ? " ws-btn-1" : ""}`, onClick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await press(); } finally { b.disabled = false; } } }, label);
  // The mark says "started, and never seen to run". The tab closed while it was answering: somebody going elsewhere, so it starts by itself next time.
  addEventListener("pagehide", () => { if (running && running.silent() < 4000) running.held.set(null); });
  /** Taken down by this page, for a press or another screen: never one that stopped answering, however long ago it was last heard. */
  function halt() { turn += 1; running?.held.set(null); running?.stop(); running = null; clearTimeout(timer); timer = null; }

  // ── what is said over and under the piece ──
  function say(words, ...acts) { const el = parts.said; if (el) el.replaceChildren(...(words ? [h("span", {}, words), ...acts.filter(Boolean)] : [])); }
  const shape = (...kids) => { const el = root(); el.replaceChildren(...kids.flat().filter(Boolean)); return el; };
  function plain(title, words, ...more) { shape(h("header", { class: "md-top" }, h("h1", {}, title)), h("p", { class: "md-line" }, words), ...more); }

  async function all() {
    const { status, data: d } = await post({ do: "list" });
    if (!root() || status === 401) return;
    if (status !== 200) return plain("Your software", d?.say ?? LOST);
    if (!d.pieces.length) return plain("Your software", "Nothing has been written yet.", handBox({ post }));
    plain("Your software", "Written by your own Claude, on your own business. What stands in quotes is its own description.", h("ul", { class: "md-list" }, d.pieces.map((p) => h("li", {}, h("a", { href: hash({ piece: p.id }) }, p.name), h("span", {}, quoted(p.does)), h("b", {}, p.on ? (p.draft ? "On, with a newer version to try" : "On") : p.out ? "Taken out" : "Not on yet")))));
  }

  // ── its reminders: what each says, who hears it, and when it next goes ──
  const dated = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC", ...(iso.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: "numeric" }) });
  const WHEN = "Each goes out once, in the morning between 7 and noon where the business is: to you as an alert or an email, to anybody else by email. It is on Today as well.";
  /** picked(): who hears each now, where that was changed here. */
  function remindBox() {
    const { roles, people } = data.team, changed = new Map();
    const one = (r, i) => {
      const box = (id, name) => { const i_ = h("input", { type: "checkbox", id: `md-r-${i}-${id}`, value: id, checked: r.to.includes(id) }); i_.addEventListener("change", () => { const to = [...el.querySelectorAll("input:checked")].map((x) => x.value); changed.set(r.key, to); told(to); }); return h("label", { for: i_.id }, i_, name); };
      const soon = r.next.filter((x) => x.on > r.first).map((x) => `${x.name}, ${dated(x.on)}`), near = r.near.map((x) => `${x.name}, ${x.total.toLocaleString("en-US")}`), why = h("div", { class: "md-warns", "aria-live": "polite" });
      const told = (to) => why.replaceChildren(...(to.length ? r.cant.filter((x) => to.includes(x.id) || to.includes(x.role)).map((x) => `${x.name} won't hear it: they ${x.why}.`) : ["Nobody hears this one."]).map((x) => h("p", { class: "md-warn" }, x))); told(r.to);
      const el = h("div", { class: "md-remind" }, h("p", {}, h("b", {}, r.said)), r.words ? h("p", {}, `Your Claude's words with it: ${quoted(r.words)}`) : null,
        h("p", {}, `${r.now ? `${r.now.toLocaleString("en-US")} to say on ${dated(r.first)}, in one alert${r.next.length ? `: ${list([...r.next.filter((x) => x.on === r.first).map((x) => x.name).slice(0, 3), ...(r.now > 3 ? [`${(r.now - 3).toLocaleString("en-US")} more`] : [])])}` : ""}.` : `Nothing to say on ${dated(r.first)}.`}${soon.length ? ` Then ${soon.slice(0, 3).join("; ")}.` : ""}${near.length ? ` Now: ${near.slice(0, 3).join("; ")}.` : ""}`),
        h("fieldset", { class: "md-pick" }, h("legend", {}, "Who hears it?"), box("owner", "You"), roles.map((x) => box(x.id, x.name)), people.length ? h("details", { open: people.some((p) => r.to.includes(p.id)) }, h("summary", {}, "Somebody by name"), people.map((p) => box(p.id, p.name))) : null), why,
        r.empty.length ? h("p", { class: "md-none" }, `Nobody of yours is in ${list(r.empty)} yet.`) : null, r.notes.map((x) => h("p", { class: "md-none" }, x)));
      return el;
    };
    return { el: [h("p", {}, WHEN), data.reminders.map(one)], picked: () => Object.fromEntries(changed) };
  }
  /** On one that is on: its reminders, and who hears each. */
  function remindsBox() {
    if (data.draft || !data.reminders?.length) return null;
    const b = remindBox(), n = data.reminders.length;
    return h("details", { class: "md-shut md-reminds" }, h("summary", {}, `${n === 1 ? "It has a reminder." : `It has ${n} reminders.`} `, h("span", {}, "Who hears, and when")), b.el,
      h("div", { class: "md-acts" }, button("Save who hears", async () => { const { status, data: d } = await post({ do: "remind_to", piece: data.piece, to: b.picked() }); if (status !== 200) return say(d?.say ?? LOST); went(d.said); }, true)));
  }

  /** What it reads, what it can change, whom it is closed to and what is lost: asked for afresh, and read before the press that turns it on. */
  async function consent() {
    const mine = turn, got = await post({ do: "open", piece: data.piece, draft: true }); if (mine !== turn || !root()) return;
    if (got.status !== 200) return say(got.data?.say ?? LOST);
    if (got.data.n !== data.n) { after = "Your Claude wrote a newer version. This is it."; return open(); }
    data.said = got.data.said; data.tried = got.data.tried; data.reminders = got.data.reminders; data.team = got.data.team;
    const s = data.said, props = (x) => x.of.map((p) => (p.money ? h("em", {}, p.name) : p.name)).flatMap((p, i, a) => (i ? [i === a.length - 1 ? " and " : ", ", p] : [p]));
    const row = (name, ...what) => h("div", {}, h("dt", {}, name), h("dd", {}, what)), does = { add: "add", edit: "change", remove: "remove" }, picks = [], live = h("div", { class: "md-warns", "aria-live": "polite" }), keep = h("input", { type: "checkbox", checked: true }), reminds = data.reminders?.length ? remindBox() : null;
    const el = h("section", { class: "md-ask", "aria-label": `Before ${data.name} goes on` }, h("h2", {}, `Turn on ${data.name}?`), h("dl", {},
      row("Reads", s.reads.length ? s.reads.map((x) => h("p", {}, h("b", {}, x.name), ": ", props(x))) : h("p", {}, "Nothing from your files.")),
      row("Keeps", s.keeps.length ? s.keeps.map((x) => h("p", {}, h("b", {}, x.name), ": ", props(x))) : h("p", {}, "Nothing of its own.")),
      row("Can change", s.changes.length ? s.changes.map((c) => h("p", {}, `${list(c.who)} can ${list(c.may.map((d) => does[d]))} `, h("b", {}, c.name.toLowerCase()), c.only.length ? `, but only the ${list(c.only)}` : "", c.new ? "" : ", which another piece keeps", ".")) : h("p", {}, "Nothing. It only shows.")),
      s.signs?.length ? row("Signs off", s.signs.map((x) => h("p", {}, `${list(x.who)} can sign ${an(x.name.toLowerCase())}. Your Claude describes that as ${quoted(x.means)}.${x.locks === true ? " After that nobody can change it until the sign-off is taken off." : x.locks ? ` After that nobody can change its ${list(x.locks)} until the sign-off is taken off.` : ""}`))) : null,
      s.numbered?.length ? row("Numbers", s.numbered.map((x) => h("p", {}, `Each new ${x.name.toLowerCase()} gets ${an(x.of)}, from ${x.from} up. None is ever given twice.`))) : null,
      reminds ? row("Reminds", reminds.el) : null,
      row("Who can open it", h("p", {}, s.open.length > 1 ? `${list(s.open)}.` : "Only you.")),
      row("How your Claude describes it", [data.does, ...s.not].map((x) => h("p", {}, quoted(x))), h("p", { class: "md-none" }, "Hubricon hasn't checked that."))),
    s.money.length ? h("p", {}, `The marked ones are costs or prices.${s.changes.length ? "" : " Anyone who may not see them opens it without them."}`) : null,
    s.typed ? h("fieldset", { class: "md-pick" }, h("legend", {}, `Who sees the money typed into it (${list(s.typed.of)})?`), h("span", {}, "You"), s.typed.roles.map((r) => { const id = `md-m-${r.id}`, i = h("input", { type: "checkbox", id, value: r.id, checked: r.sees }); picks.push(i); return h("label", { for: id }, i, r.name); })) : null,
    live, s.loses.map((x) => h("p", { class: "md-warn" }, x)),
    data.tried ? h("label", { class: "md-keep" }, keep, data.tried === 1 ? "Keep the one thing you entered while trying it" : `Keep the ${data.tried} things you entered while trying it`) : null,
    h("p", {}, "Your files are never changed. You can take it out again at any time."),
    h("div", { class: "md-acts" }, button("Turn it on", async () => {
      const { status, data: d } = await post({ do: "on", piece: data.piece, n: data.n, ...(picks.length ? { hide_money: picks.filter((i) => !i.checked).map((i) => i.value) } : {}), ...(data.tried ? { keep: keep.checked } : {}), ...(reminds ? { remind_to: reminds.picked() } : {}) });
      if (status !== 200) return el.append(h("p", { class: "md-warn", role: "alert" }, d?.say ?? LOST));
      went(d.said, { piece: data.piece });
    }, true), button("Not yet", () => { el.remove(); parts.on?.focus(); })));
    // whom it is closed to follows the ticks: money hidden from a role could be written into words that role reads
    const closed = () => {
      const { people, apart, opened, closes, roles } = s.shut, off = picks.filter((i) => !i.checked).map((i) => i.value), by_ = people.filter((p) => !p.open && !p.typed), typed = s.changes.length ? off.flatMap((r) => roles[r] ?? []).filter((n) => !people.some((p) => p.name === n && (!p.typed || p.open))) : [], who = [...by_.map((p) => p.name), ...typed];
      live.replaceChildren(...[...apart, typed.length ? `The ${list(s.typed.of)} typed into it ${s.typed.of.length === 1 ? "is" : "are"} hidden from ${list(typed)}, and it could write ${s.typed.of.length === 1 ? "it" : "them"} into a note they can read.` : "", who.length ? `So it stays closed to ${list(who)}. Once it is on, you can open it to ${who.length === 1 ? "them" : "any of them"} by name.` : "",
        ...opened.map((x) => `${x} You opened it to ${people.filter((p) => p.open).length === 1 ? "them" : "these people"}.`), ...closes.map((c) => `Turning this on also closes ${c.name} to ${list(c.who)}. ${c.says.join(" ")}`)].filter(Boolean).map((x) => h("p", { class: "md-warn" }, x)));
    };
    for (const i of picks) i.addEventListener("change", closed); closed();
    parts.ask.replaceChildren(el); el.querySelector("button").focus(); el.scrollIntoView({ block: "nearest" });
  }
  /** Always under its name: whose words and sums these are, and what they stand on. Said of the piece by us, so nothing here vouches for it. */
  function by() {
    const s = data.said; if (!s) return h("p", { class: "md-by", "data-over": "" }, "Your company's own Claude wrote this, sums included.");
    const row = (name, ...what) => h("div", {}, h("dt", {}, name), h("dd", {}, what));
    const files = (x) => { const m = new Map(); for (const p of x.of) m.set(p.from, [...(m.get(p.from) ?? []), p.name]); return [...m].map(([f, ps]) => h("p", {}, `${list(ps)}${f ? `, ${/^(entered|set) in/.test(f) ? "" : "from "}${f}` : ""}`)); };
    return h("details", { class: "md-by", "data-over": "" }, h("summary", {}, "Your own Claude wrote this, sums included. ", h("span", {}, "What it works with")), h("dl", {},
      s.reads.map((x) => row(x.name, files(x))), s.keeps.map((x) => row(x.name, h("p", {}, `${list(x.of.map((p) => p.name))}, entered here`))), !s.reads.length && !s.keeps.length ? row("Reads", h("p", {}, "Nothing of yours.")) : null));
  }
  /** On one that is on: whom it is closed to and why, and the owner's press that opens it to one of them, under the words that say what could happen. */
  function shutBox() {
    const s = data.said?.shut; if (data.draft || !s?.people.length) return null;
    const to = (open) => s.people.filter((p) => p.open === open), names = (xs) => (xs.length > 6 ? `${xs.slice(0, 5).map((p) => p.name).join(", ")} and ${xs.length - 5} more` : list(xs.map((p) => p.name))), shut = to(false), opened = to(true);
    const press = (p, what, label) => button(label, async () => { const { status, data: d } = await post({ do: what, piece: data.piece, people: [{ id: p.id, of: p.of }] }); if (status !== 200) return say(d?.say ?? LOST); went(d.said); });
    return h("details", { class: "md-shut" }, h("summary", {}, [shut.length ? `Closed to ${names(shut)}.` : "", opened.length ? `You opened it to ${names(opened)}.` : ""].filter(Boolean).join(" "), " ", h("span", {}, "Why, and change it")),
      shut.length ? [s.says.map((x) => h("p", {}, x)), h("div", { class: "md-acts" }, shut.map((p) => press(p, "let", `Open it to ${p.name}`)))] : null,
      opened.length ? [s.opened.map((x) => h("p", {}, x)), h("div", { class: "md-acts" }, opened.map((p) => press(p, "unlet", `Close it to ${p.name}`)))] : null);
  }
  let after = null, act_ = null;
  /** Something changed what runs: the screen is opened again, with what was done said on it. */
  function went(said, to = null, way = null) { after = said; act_ = way; if (to && location.hash !== hash(to)) { location.hash = hash(to).slice(1); return; } open(); }
  const act = (what) => async () => { const { status, data: d } = await post({ do: what, piece: data.piece }); if (status !== 200) return say(d?.say ?? LOST); went(d.said, what === "clear" ? null : { piece: data.piece }); };

  async function open(as = null) {
    const el = root(); if (!el) return;
    halt();
    const mine = turn, id = el.dataset.made;
    if (id === "all") { await all(); return look(); }
    if (id === "new") {
      // from when it waits is settled before it says so: one written a moment after is then never missed
      if (since === undefined) { const { status, data: d } = await post({ do: "look", piece: id }).catch(() => ({ status: 0 })); if (mine !== turn || !root()) return; if (status === 200) since = d.since; }
      plain("New software", "Waiting for your Claude to write it. It opens here by itself, on your own business.", handBox({ post }));
      return look();
    }
    const got = await post({ do: "open", piece: id, draft: el.hasAttribute("data-made-draft"), ...(as ? { as } : {}) });
    if (mine !== turn || !root()) return;
    if (got.status !== 200 && as) { await open(); return say(got.data?.say ?? LOST); }
    if (got.status !== 200) { if (got.status !== 401) plain("Your software", got.data?.say ?? LOST); return; }
    if (got.data.out) { data = got.data; parts = { said: h("p", { class: "md-said", role: "status" }) }; plain(data.name, "It is taken out. What was entered in it is kept, and comes back with it.", h("div", { class: "md-acts" }, data.can.back ? button("Put it back", act("back"), true) : null), parts.said); say(after); after = null; return look(); }
    data = got.data; seen = as; parts = { said: h("p", { class: "md-said", role: "status" }), ask: h("div"), box: h("div", { class: "md-box" }), today: h("section", { class: "md-today" }), aside: h("div", { class: "md-aside", "aria-hidden": "true", inert: true }) };
    const can = data.can ?? {};
    // a sheet they keep, brought in around the piece, with a way back: into the draft like anything else entered in it, or into the one that is on
    if (data.sheet && !as) parts.sheet = sheetBox({ post, data, out: went, kept: (d) => went(d.said, null, button("Take it back out", async () => { const r = await post({ do: "sheet_out", piece: data.piece, n: data.n, save: d.save }); if (r.status === 200) went(r.data.said); else say(r.data?.say ?? LOST); })) });
    shape(h("header", { class: "md-top" }, h("div", {}, h("h1", {}, data.name), h("p", { class: "md-line" }, data.draft ? "A draft. What you enter stays in it, through new versions too. Only you see it until you turn it on." : `${data.said ? "Your Claude" : "Your company's own Claude"} describes it as ${quoted(data.does)}.`)),
      h("div", { class: "md-acts" },
        data.roles?.length ? h("label", { class: "md-as" }, "See it as ", (() => { const s = h("select", {}, h("option", { value: "" }, "You"), data.roles.map((r) => h("option", { value: r.id, selected: r.id === as }, r.name))); s.addEventListener("change", () => open(s.value || null)); return s; })()) : null,
        data.sheet && !as ? button("Bring in a spreadsheet", () => parts.sheet.open()) : null,
        data.draft ? (parts.clear = button("Clear what I entered", act("clear"))) : null,
        data.waiting ? h("a", { class: "ws-btn", href: hash({ piece: data.piece, draft: 1 }) }, "Try the newer version") : null,
        data.draft && data.on ? h("a", { class: "ws-btn", href: hash({ piece: data.piece }) }, "Open the one that's on") : null,
        !data.draft && can.back ? button("Put the last version back", act("back")) : null, !data.draft && can.out ? button("Take it out", act("out")) : null,
        data.draft && can.back && !data.on ? button("Put the last version back", act("back")) : null,
        data.draft && can.on ? (parts.on = button("Turn it on", consent, true)) : null)),
    by(), shutBox(), remindsBox(), data.missing.length ? h("p", { class: "md-warn" }, `Something this reads is gone: ${list(data.missing)}. What stands on it may be empty or wrong.`) : null,
    parts.ask, parts.said, parts.sheet?.el, parts.box, parts.today, parts.aside);
    say(after ?? (data.waiting ? "Your Claude wrote a newer version. It waits for you to try it." : null), act_); after = act_ = null; cleared();
    const held = flag(data.piece), key = `${data.n}`;
    // started and never seen to run: the last time took the page down with it
    if (held.get() === key) stopped("It stopped answering last time, so it wasn't started again."); else await start(as);
    if (mine === turn) look();
  }

  /** There is something to clear only once something was entered. */
  const cleared = () => { if (parts.clear) parts.clear.hidden = !data.tried; };
  /** A draft with lines for Today: what they would say of what is entered in it now. */
  async function today() {
    const mine = turn; if (!data?.draft || !data.today || !data.said) return;
    const { status, data: d } = await post({ do: "today", piece: data.piece, n: data.n }).catch(() => ({ status: 0 })); if (status !== 200 || mine !== turn) return;
    parts.today.replaceChildren(h("h2", {}, "What it will say on Today, once it is on"), d.today.length ? h("ul", {}, d.today.slice(0, 6).map((x) => h("li", {}, h("b", {}, x.on), x.says)), d.more ? h("li", {}, `and ${d.more} more in the next 30 days`) : null) : h("p", {}, "Nothing in the next 30 days, from what is entered so far."));
  }
  const backOffer = () => (data.can?.back && !data.draft ? button("Put the last version back", act("back")) : null);
  function stopped(words) { running?.stop(); running = null; parts.box.replaceChildren(h("p", { class: "md-stopped" }, words)); say("", null); parts.box.append(h("div", { class: "md-acts" }, button("Start it again", () => { flag(data.piece).set(null); parts.box.replaceChildren(); return start(); }), backOffer())); }
  const failed = (what, said) => { post({ do: "failed", piece: data.piece, n: data.n, what, said }).catch(() => {}); };
  async function start(as = null) {
    const mine = turn, held = flag(data.piece), told = new Set(), key = `${data.n}`;
    if (!window.trustedTypes) return stopped("This browser can't keep your software closed in. Open it in a current Chrome, Edge or Safari.");
    // before 152 Chrome, and Edge with it, knocks at an address a frame sends itself to before it refuses it, and the name alone can carry words out
    const chromium = navigator.userAgentData?.brands?.find((b) => b.brand === "Chromium"); if (chromium && Number(chromium.version) < 152) return stopped("This browser is too old to keep your software closed in. Update it, then open this again.");
    const p = await runPiece({ box: parts.box, data, post, as, on: {
      error(words) { if (told.has(words)) return; told.add(words); if (told.size <= 5) failed("error", words); say(data.draft ? `Its code stopped at something: ${words}` : "Something in this one went wrong, so part of it may not work.", backOffer()); },
      refused(words) { say(words); },
      saved(got) { if (data.draft) { data.tried = got.tried ?? data.tried; cleared(); } today(); if (got.save) say(data.draft ? "Kept in this draft." : "Kept.", undoes(got.save)); },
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
  const undoes = (save) => button("Undo", async () => { const { status, data: d } = await post({ do: "undo", piece: data.piece, n: data.n, save }); say(status === 200 ? d.said : d?.say ?? LOST); if (status === 200) { if (data.draft) { data.tried = d.tried; cleared(); today(); } running?.changed(); } });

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
        if (data.draft && d.draft && d.draft !== data.n) { after = "Your Claude wrote a newer version. This is it."; return open(seen); }
        if (!data.draft && d.draft && d.draft !== data.waiting) { data.waiting = d.draft; say("Your Claude wrote a newer version.", h("a", { class: "ws-btn", href: hash({ piece: id, draft: 1 }) }, "Try it")); }
      }
      if (d.run && running && !(data?.draft && data.piece === d.run.piece)) beside(d.run);
      else if (d.run && !reporting) { reporting = true; report(d.run).catch(() => {}).finally(() => { reporting = false; }); }
    }
    look();
  }
  /** A draft is never run on a page where something else runs: not beside a piece that is on, nor beside another draft. Another tab has a moment to do it. */
  function beside(run) {
    const id = `${run.piece}/${run.turn}`; if (asked?.id !== id) asked = { id, at: performance.now(), told: false };
    if (asked.told || performance.now() - asked.at < 8000) return;
    asked.told = true; say(`Your Claude wants to try ${run.name}. That can't run beside this one.`, h("a", { class: "ws-btn", href: hash({ piece: run.piece, draft: 1 }) }, `Open ${run.name}`));
    post({ do: "report", piece: run.piece, n: run.n, turn: run.turn, report: { beside: data?.name ?? "another piece" } }).catch(() => {});
  }
  async function report(run) {
    let aside = parts.aside; if (!aside?.isConnected) root().append((aside = parts.aside = h("div", { class: "md-aside", "aria-hidden": "true", inert: true })));
    const width = Math.round(root().clientWidth), got = await post({ do: "open", piece: run.piece, draft: true }); if (got.status !== 200 || got.data.n !== run.n) return;
    if (running && !(data?.draft && data.piece === run.piece)) return;   // something was opened meanwhile
    // never in the one on the screen: somebody may be halfway through something in it
    const found = await reportOf({ data: got.data, post, aside, width }); if (found) await post({ do: "report", piece: run.piece, n: run.n, turn: run.turn, report: found });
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

  return { around, drawn() { if (root()) { if (!running?.frame.isConnected) { data = null; open(); } } else if (running || timer) halt(); } };
}
