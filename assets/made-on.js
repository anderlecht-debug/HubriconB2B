// What the owner reads before a version of their software goes on, and before the one before it is put back (docs/build/BUILDER.md, section 5). Every
// sentence about who could see what comes from the server (lib/built/manifest.js, news.js); what the piece says of itself stands in quotes.
const LOST = "The connection dropped. Try it again.";
const h = (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === "onClick") el.addEventListener("click", v); else if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v); } el.append(...kids.flat(9).filter((x) => x != null && x !== false)); return el; };
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? ""), cap = (x) => x.replace(/^"?[a-z](?![A-Z])/, (c) => c.toUpperCase()), an = (x) => `${/^[aeiou]/i.test(x) ? "an" : "a"} ${x}`;
/** Words a piece gives about itself, or somebody typed: in quotes that no mark in them can end (the same marks as lib/built/remind.js). */
export const quoted = (x) => `\u201c${String(x).replace(/(?![()[\]{}])[\p{Pi}\p{Pf}\p{Ps}\p{Pe}"\u02ba\u02dd\u02ee\u05f4\u2033\u2034\u2036\u2037\u2057\u275b-\u2760\u3003\uff02\u{1f676}-\u{1f678}]|['\u00b4`\u02b9\u02bc\u2032\u2035]{2,}/gu, "'").replace(/'{2,}/g, "'").replace(/\.$/, "")}\u201d`;
const names = (xs) => list(xs.length > 5 ? [...xs.slice(0, 5), `${xs.length - 5} more`] : xs);
const fold_ = (x) => String(x).toLowerCase(), plainly = (x) => String(x).replace(/\W+/g, " ").trim().toLowerCase();
const warn = (x) => h("p", { class: "md-warn" }, x), lines = (title, xs) => (xs?.length ? h("section", { class: "md-news" }, h("h3", {}, title), h("ul", {}, xs.map((x) => h("li", {}, x)))) : null);
const button = (label, press, main = false) => h("button", { type: "button", class: `ws-btn${main ? " ws-btn-1" : ""}`, onClick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await press(); } finally { b.disabled = false; } } }, label);
const tick = (id, on, ...label) => { const box = h("input", { type: "checkbox", id, checked: on }); return { box, el: h("label", { for: id }, box, ...label) }; };
/** A press that was refused is said where it was made, once. */
const refuse = (el, words) => { el.querySelector("[role=alert]")?.remove(); el.append(h("p", { class: "md-warn", role: "alert" }, words ?? LOST)); };

/**
 * What the owner asked for beside their Claude's answer to it (lib/built/asked.js): first what can't be, then what isn't yet, what nothing is said about,
 * and what it does. It stops nobody from turning the piece on. Whose words are whose stays plain: both stand in quotes under their own heading.
 */
export function askedPart(a) {
  if (!a) return null;
  const by = (s) => a.lines.filter((x) => x.state === s), row = (words, says, check = "") => h("tr", {}, h("td", {}, quoted(words)), h("td", {}, says), h("td", {}, check)), no = a.general.filter((g) => g.is === "no" || g.but), rest = a.general.filter((g) => !no.includes(g)), many = a.general.length;
  const HOW = { broke: "Ran, and something in it broke", idle: "Ran, and compares nothing", refused: "Ran, and something was refused in it" }, IS = { yes: "yes", none: "it doesn't apply" }, one = (g) => h("li", {}, g.is === "no" ? `${g.no}. ` : `${g.about}: ${IS[g.is]}, `, quoted(g.say));
  const went = (x) => (x.held === false ? "Hubricon finds nowhere this is kept or shown" : x.ran === true ? "Ran" : x.ran === null ? "Not run yet" : HOW[x.ran] ?? (x.check ? "Failed" : "None")), rows = [
    ...by("cant").map((x) => row(x.words, ["Can't be done. ", quoted(x.say)])), ...by("not_yet").map((x) => row(x.words, ["Not yet. ", quoted(x.say)])), ...a.left.map((x) => row(x, "Your Claude says nothing about this.")),
    ...by("does").map((x) => row(x.words, [quoted(x.say), x.lacks?.length ? ` Nothing in it is called ${list(x.lacks.map(quoted))}.` : ""], went(x))), ...by("about").map((x) => row(x.words, ["Noted. ", quoted(x.say)]))];
  const nos = no.length ? h("ul", {}, no.map(one)) : null;
  return h("section", { class: "md-asked" }, h("h3", {}, "What you asked for"),
    !a.asked.length ? h("p", {}, "Your Claude hasn't handed in what you asked for, so this can't be set beside it.") : [
      h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "You asked"), h("th", {}, "Your Claude's answer"), h("th", {}, "Its check"))), h("tbody", {}, rows)), nos,
      h("details", {}, h("summary", {}, "Read all you asked for"), a.asked.map((x) => h("p", { class: "md-words" }, x.text, h("span", {}, x.from === "build" ? "You typed this in Build." : "As your Claude passed it on.")))),
      rest.length ? h("details", {}, h("summary", {}, "Read its answers to what we ask about every piece"), h("ul", {}, rest.map(one))) : null],
    a.two?.length ? [warn("Your Claude tells you two things about these, and hasn't said which is so. Ask it before you turn this on."), h("ul", {}, a.two.map(([x, y]) => h("li", {}, quoted(x), " and ", quoted(y))))] : null,
    a.unheld?.length ? [warn("Your Claude says these can't happen, and Hubricon holds no rule that stops them."), h("ul", {}, a.unheld.map((x) => h("li", {}, quoted(x))))] : null,
    a.odd?.length ? h("details", {}, h("summary", {}, "How it takes the odd boxes of your sheet"), h("ul", {}, a.odd.map((x) => h("li", {}, quoted(x.words), ": ", x.ask ? ["it asks you ", quoted(x.ask)] : quoted(x.how))))) : null,
    a.asked.length && many < a.questions ? h("p", {}, "Your Claude hasn't answered all of the questions we ask about every piece.") : null,
    a.asked.length ? h("p", { class: "md-none" }, "This is your Claude's own account. Its checks are its own too: Hubricon sees that one ran and what it did, not whether it is a good one.") : null);
}

/** What nobody has seen yet: a role it is open to that it was never drawn as, or that it broke for. */
const staffPart = (s) => (s ? [s.unseen.length ? warn(`This version hasn't been run as ${list(s.unseen)} yet, so nobody knows what ${s.unseen.length > 1 ? "they see" : "that role sees"}. Look yourself first, with See it as.`) : null, s.broke.length ? warn(`Something in it went wrong when it was run as ${list(s.broke)}.`) : null] : null);
const egSaid = (x) => (x.eg ? `, ${x.n === 1 ? "" : "such as "}${quoted(x.eg)}` : "");
/** A number whose unit doesn't say, or money a sheet of theirs brought into something nobody said is money. */
const askSaid = (x) => (x.words ? `${x.of}: what your sheet said where ${x.name} is empty${egSaid(x)}` : x.maybe ? `${x.of}: ${x.name}, the figures from your sheet${egSaid(x)}` : x.boxes ? `${x.of}: ${x.name}, only where it has money in it${egSaid(x)}` : x.sheet ? `${x.of}: ${x.name}, all of it. Your sheet has money there${egSaid(x)}` : `${x.of}: ${x.name}, counted in ${x.unit}${x.word ? ` (your Claude wrote ${quoted(x.word)} beside it)` : ""}`);
/** What no reading of words finds (lib/built/figures.js), said wherever the owner answers. */
export const NOT_FOUND = "Hubricon knows money by its sign, its currency, a rate, a word such as paid beside it, or the heading over it. In a note it doesn't find a number by itself, \u201c45 an hour\u201d, \u201c5k\u201d, \u201c73 pounds\u201d, \u201c73 kr\u201d or a sum written in words. Look for those yourself.";
/** On one that is on: the money sheets brought, whom each is hidden from, and the owner's to change at any time. What nobody was asked about comes first. */
export function cashBox({ data, post, done, say }) {
  const all = data.said?.cash ?? []; if (data.draft || !all.length) return null;
  const press = (x, a, label) => button(label, async () => { const { status, data: d } = await post({ do: "cash", piece: data.piece, answers: { [x.id]: a } }); if (status !== 200) return say(d?.say ?? LOST); done(d.said); });
  const on = (x) => ` on ${x.of.toLowerCase()}`, them = (xs) => (xs.length === 1 ? xs[0] : "them"), what = (x) => (x.words ? `what a sheet said where ${x.name} is empty${on(x)}` : x.maybe ? `${x.n === 1 ? "one figure" : `${some(x.n)} figures`} in ${x.name}${on(x)}` : x.boxes ? `money in ${x.n === 1 ? "one box" : `${some(x.n)} boxes`} of ${x.name}${on(x)}` : `all of ${x.name}${on(x)}`);
  const asked = (x) => h("div", {}, h("p", {}, `${x.words ? `A sheet said something with money in it where ${x.name} is empty` : x.maybe ? `A sheet brought ${x.n === 1 ? "one figure" : `${some(x.n)} figures`} into ${x.name}` : x.boxes ? `A sheet brought money into ${x.n === 1 ? "one box" : `${some(x.n)} boxes`} of ${x.name}` : `A sheet brought money into ${x.name}`}${x.words ? "," : ""}${on(x)}${egSaid(x)}. ${x.maybe ? `${x.n === 1 ? "It" : "They"} may be money, so ${x.n === 1 ? "it" : "they"}` : x.words || x.boxes ? "Only that" : "All of it"} ${x.maybe && x.n > 1 ? "are" : "is"} hidden from ${list(x.from.length ? x.from : x.could)} until you say.`), h("div", { class: "md-acts" }, press(x, "hide", "Keep it hidden"), press(x, "show", `Let ${them(x.could)} see it`)));
  const stands = (x) => h("div", { class: "md-stands" }, h("p", {}, x.state === "shown" ? `${list(x.could)} can see ${what(x)}${egSaid(x)}.` : x.state === "some" ? `Some of this is hidden from ${list(x.from)}: ${what(x)}.` : `Hidden from ${list(x.from)}: ${what(x)}${egSaid(x)}.`), x.state === "shown" ? null : press(x, "show", `Let ${them(x.could)} see it`), x.state === "shown" || x.state === "some" ? press(x, "hide", `Hide it from ${them(x.could)}`) : null);
  const open_ = all.filter((x) => x.state === "open"), rest = all.filter((x) => x.state !== "open"), more = rest.slice(3);
  return h("section", { class: "md-shut", "aria-label": "Money a sheet brought in" }, open_.map(asked), rest.slice(0, 3).map(stands), more.length ? h("details", {}, h("summary", {}, `Money in ${more.length === 1 ? "1 more place" : `${some(more.length)} more places`} `, h("span", {}, "See them")), more.map(stands)) : null, open_.length ? h("p", { class: "md-none" }, NOT_FOUND) : null);
}
/**
 * One question for all that its code writes beside hidden money (lib/built/manifest.js besideIn): a tick for each number and line of words, by what it
 * stands on. of: which of them. -> { el, picked(): { "job.left/made": "show" or "hide" } }
 */
/** What the question speaks of: costs its code can read in the owner's books, and prices. */
const money = (b) => list([...new Set([...(b.books ?? []), ...(b.books?.join() === "costs" ? [] : ["prices"])])]);
export function besidePart(b, of = b.ask) {
  const all = of.map((x) => ({ ...tick(`md-b-${x.id}`, x.read, `${cap(x.name)}${x.unit && !fold_(x.name).includes(fold_(x.unit)) ? `, in ${x.unit}` : ""}${x.n ? ` (${some(x.n)} so far${x.eg ? `, ${x.n === 1 ? "" : "such as "}${quoted(x.eg)}` : ""})` : ""}`), x })), kinds = [...new Set(of.map((x) => x.of))];
  const el = h("fieldset", { class: "md-pick md-beside" }, h("legend", {}, `Its code writes these beside ${money(b)}. Which may ${list(b.who)} read?`), kinds.map((k) => h("div", {}, h("b", {}, k), h("div", {}, all.filter((a) => a.x.of === k).map((a) => a.el)))), h("span", {}, `What you leave without a tick stays hidden, and so does any figure that repeats a hidden ${b.books?.includes("costs") ? "cost or price" : "price"}.`));
  return { el, picked: () => Object.fromEntries(all.map((a) => [a.x.id, a.box.checked ? "show" : "hide"])) };
}
/** The way to look at one that is on as somebody would, let in or not yet. go(id) opens it so. */
export function seeAs(b, go) {
  if (!b.as.length) return null; if (b.as.length < 3) return b.as.map((p) => button(`See it as ${p.name}`, () => go(p.id)));
  const s = h("select", {}, h("option", { value: "" }, "You"), b.as.map((p) => h("option", { value: p.id }, p.name))); s.addEventListener("change", () => s.value && go(s.value)); return h("label", { class: "md-as" }, "See it as ", s);
}
/** On one that is on, for whoever is in already: what is asked, or what was answered, to change at any time. held: the question stands with the press that lets somebody in. */
export function besideBox({ data, post, done, say, go, held = false }) {
  const b = data.said?.beside; if (data.draft || !b || held) return null;
  const open_ = b.ask.filter((x) => x.state === "open"), rest = b.ask.filter((x) => x.state !== "open"), ok = rest.filter((x) => x.state === "show"), them = list(b.who);
  const saves = (part) => button("Save", async () => { const { status, data: d } = await post({ do: "cash", piece: data.piece, answers: part.picked() }); if (status !== 200) return say(d?.say ?? LOST); done(d.said); }, true), asked = open_.length ? besidePart(b, open_) : null, old = rest.length ? besidePart(b, rest) : null;
  return h("section", { class: "md-shut", "aria-label": `What its code writes beside ${money(b)}` }, asked ? [asked.el, h("div", { class: "md-acts" }, saves(asked), old ? null : seeAs(b, go))] : null,
    old ? h("details", {}, h("summary", {}, ok.length ? `Of what its code writes beside ${money(b)}, ${them} may read ${names(ok.map((x) => x.name))}. ` : `${them} may read nothing its code writes beside ${money(b)}. `, h("span", {}, "Change it")), old.el, h("div", { class: "md-acts" }, saves(old))) : null, old || !asked ? h("div", { class: "md-acts" }, seeAs(b, go)) : null);
}
/** reminds: { el, picked(), opened() }, what it will remind of and who hears it (assets/made.js), where it has any. */
export function onBox({ data, post, done, close, reminds = null, go = null }) {
  const s = data.said, props = (x) => x.of.map((p) => (p.money ? h("em", {}, p.name) : p.name)).flatMap((p, i, a) => (i ? [i === a.length - 1 ? " and " : ", ", p] : [p]));
  const row = (name, ...what) => h("div", {}, h("dt", {}, name), h("dd", {}, what)), does = { add: "add", edit: "change", remove: "remove" }, live = h("div", { class: "md-warns", "aria-live": "polite" }), keep = h("input", { type: "checkbox", checked: true });
  const roles = (s.typed?.roles ?? []).map((r) => ({ ...tick(`md-m-${r.id}`, r.sees, r.name), id: r.id, name: r.name })), asks = (s.ask ?? []).map((x) => ({ ...tick(`md-a-${x.id}`, x.money, askSaid(x)), id: x.id })), brought = (s.ask ?? []).find((x) => x.could?.length)?.could;
  const again = s.shut.people.filter((p) => p.lost && !p.open).map((p) => ({ ...tick(`md-l-${p.id}`, false, `Open it to ${p.name} again. They could see the ${list(p.fields)} from it`), p })), figs = s.figures ?? [], read = tick("md-figures", false, `I have read ${figs.length === 1 ? "it" : "them"}. Everybody who opens it may see ${figs.length === 1 ? "it" : "them"}`);
  // money that isn't plainly what a customer is charged may be a cost: said beside the ticks, with who doesn't see it as they stand
  const perhaps = h("p", { class: "md-warn", "aria-live": "polite" }), perhaps_ = () => { const of = (s.typed?.maybe ?? []).filter((id) => typed().includes(id)).map((id) => quoted(cap(s.typed.of[s.typed.ids.indexOf(id)]))), shut = roles.filter((r) => !r.box.checked).map((r) => r.name); perhaps.hidden = !of.length || !shut.length; perhaps.textContent = perhaps.hidden ? "" : `${list(of)} may be ${of.length > 1 ? "costs" : "a cost"}. ${list(shut)} can't see ${of.length > 1 ? "them" : "it"} until you tick ${shut.length > 1 ? "them" : shut[0]} here.`; };
  const who = s.typed ? h("fieldset", { class: "md-pick" }, h("legend", {}, `Who sees the money typed into it (${list(s.typed.of)})?`), h("span", {}, "You"), roles.map((r) => r.el), perhaps) : null;
  /** Those a tick taken off would close it to, for nothing but that money: they open it with that left out, if the owner says so: nothing is ticked for them. */
  const apart_ = s.typed && s.changes.length ? s.shut.staff.filter((p) => !s.shut.people.some((x) => x.id === p.id && (!x.typed || x.open || x.lost))).map((p) => ({ ...tick(`md-w-${p.id}`, false, p.name), p })) : [], without = apart_.length ? h("fieldset", { class: "md-pick" }, h("legend", {}, "Who can still open it, with that left out?"), apart_.map((a) => a.el)) : null;
  /** What is typed in and still counts as money, and the roles it is hidden from, as the ticks stand. */
  const typed = () => (s.typed ? s.typed.ids.filter((id) => !asks.some((a) => a.id === id && !a.box.checked)) : []), marks = (role) => typed().map((id) => `role:${role}:${id}`), off = () => (typed().length ? roles.filter((r) => !r.box.checked).map((r) => r.id) : []);
  // what its code could write beside hidden money: asked while something in it is hidden from somebody, as the ticks stand
  const next_ = (s.beside?.ask ?? []).filter((x) => x.state === "open"), beside = next_.length ? besidePart(s.beside, next_) : null, beside_ = beside ? h("div", {}, beside.el, go && data.roles?.length ? h("div", { class: "md-acts" }, data.roles.map((r) => button(`See it as ${r.name}`, () => go(r.id)))) : null) : null, hides = () => off().length > 0 || asks.some((a) => a.box.checked) || Boolean(s.beside?.books) || !(s.typed || asks.length);
  // what its checks said, alone in its box: they may run while this is open, and then it says so (el.ran, assets/made.js)
  const checked = h("div", {}, askedPart(s.asked), staffPart(s.staff)), entered = enteredBox(data.came ?? { typed: 0, sheets: [], examples: 0, began: { n: 0, names: [] }, points: [] }, keep);
  const el = h("section", { class: "md-ask", "aria-label": `Before ${data.name} goes on` }, h("h2", {}, `Turn on ${data.name}?`), checked,
    lines(data.on ? "New since the one that is on" : "New since the last one that was on", s.news),
    s.shut.lost.map(warn), again.length ? h("div", { class: "md-pick" }, again.map((a) => a.el)) : null,
    figs.length ? h("section", { class: "md-news" }, h("h3", {}, figs.length === 1 ? "A figure of money is written into it" : `${figs.length} figures of money are written into it`),
      h("ul", {}, figs.map((f) => h("li", {}, quoted(f.words), f.same.length ? `, which is the ${f.same.join(" or the ")} of something in your books` : f.like ? `, which may be ${f.like} of something in your books` : "", h("span", {}, f.line ? ` (${f.file}, line ${f.line})` : " (what it says of itself)")))), read.el) : null,
    asks.length ? h("fieldset", { class: "md-pick" }, h("legend", {}, "Is this money? Untick what isn't"), asks.map((a) => a.el), brought ? h("span", {}, `What you untick, ${list(brought)} can see. You can change it later.`) : null, (s.ask ?? []).some((x) => x.sheet) ? h("p", { class: "md-none" }, NOT_FOUND) : null) : null,
    h("dl", {},
      row("Reads", s.reads.length ? s.reads.map((x) => h("p", {}, h("b", {}, x.name), ": ", props(x))) : h("p", {}, "Nothing from your files.")),
      row("Keeps", s.keeps.length ? s.keeps.map((x) => h("p", {}, h("b", {}, x.name), ": ", props(x))) : h("p", {}, "Nothing of its own.")),
      row("Can change", s.changes.length ? s.changes.map((c) => h("p", {}, `${list(c.who)} can ${list(c.may.map((d) => does[d]))} `, h("b", {}, c.name.toLowerCase()), c.only.length ? `, but only the ${list(c.only)}` : "", c.new ? "" : ", which another piece keeps", ".")) : h("p", {}, "Nothing. It only shows.")),
      s.signs?.length ? row("Signs off", s.signs.map((x) => h("p", {}, `${list(x.who)} can sign ${an(x.name.toLowerCase())}. Your Claude describes that as ${quoted(x.means)}.${x.locks === true ? " After that nobody can change it until the sign-off is taken off." : x.locks ? ` After that nobody can change its ${list(x.locks)} until the sign-off is taken off.` : ""}`))) : null,
      s.rules?.length ? row("Rules Hubricon holds", s.rules.map((r) => h("p", {}, `${r.how}: `, h("b", {}, r.does), ". Your Claude calls it ", quoted(r.say), ".", r.off ? h("b", {}, ` It can't hold now: ${r.off}.`) : "", r.stand?.length ? ` ${names(r.stand)} ${r.stand.length === 1 ? "doesn't" : "don't"} keep to it now. ${r.stand.length === 1 ? "It stays" : "They stay"} as ${r.stand.length === 1 ? "it is" : "they are"}, and it holds from the next change.` : "", r.out?.length ? h("b", {}, ` ${names(r.out)}, entered here, ${r.out.length === 1 ? "doesn't keep to it and stays" : "don't keep to it and stay"} out unless you change ${r.out.length === 1 ? "it" : "them"} first.`) : ""))) : null,
      s.numbered?.length ? row("Numbers", s.numbered.map((x) => h("p", {}, `Each new ${x.name.toLowerCase()} gets ${an(x.of)}, from ${x.from} up. None is ever given twice.`))) : null,
      reminds ? row("Reminds", reminds.el) : null,
      row("Who can open it", h("p", {}, s.open.length > 1 ? `${list(s.open)}.` : "Only you.")),
      row("How your Claude describes it", [data.does, ...s.not].filter((x) => !(s.asked?.lines ?? []).some((l) => plainly(l.say) === plainly(x))).map((x) => h("p", {}, quoted(x))), h("p", { class: "md-none" }, "Hubricon hasn't checked that."))),
    s.money.length ? h("p", {}, `The marked ones are costs or prices.${s.changes.length ? "" : " Anyone who may not see them opens it without them."}`) : null, who, without, beside_, live, s.loses.map(warn), entered.el,
    h("p", {}, "Your files are never changed. You can take it out again at any time."),
    h("div", { class: "md-acts" }, button("Turn it on", async () => {
      const lets = again.filter((a) => a.box.checked).map(({ p }) => ({ id: p.id, of: [...p.of, ...(off().includes(p.role) ? marks(p.role) : [])] })).concat(apart_.filter((a) => off().includes(a.p.role) && a.box.checked).map(({ p }) => ({ id: p.id, of: [...(s.shut.people.find((x) => x.id === p.id)?.of ?? []), ...marks(p.role)] })));
      const { status, data: d } = await post({ do: "on", piece: data.piece, n: data.n, ...(typed().length ? { hide_money: off() } : {}), ...(asks.length ? { plain: asks.filter((a) => !a.box.checked).map((a) => a.id) } : {}), ...(figs.length && read.box.checked ? { figures: figs.length } : {}), ...(lets.length ? { let: lets } : {}), ...(beside && hides() ? { beside: beside.picked() } : {}), ...entered.picked(), ...(reminds ? { remind_to: reminds.picked(), remind_open: reminds.opened() } : {}) });
      if (status !== 200) { if (d?.points) entered.ask(d.points); return refuse(el, d?.say); } done(d);
    }, true), button("Not yet", close)));
  // whom it is closed to follows the ticks: money hidden from a role could be written into words that role reads
  const closed = () => {
    const { people, apart, opened, closes, roles: names } = s.shut, left = typed(), one = left.length === 1, let_ = new Set(again.filter((a) => a.box.checked).map((a) => a.p.name)), by = people.filter((p) => !p.open && !p.typed && !let_.has(p.name)), hid = s.changes.length ? off().flatMap((r) => names[r] ?? []).filter((n) => !let_.has(n) && !people.some((p) => p.name === n && (!p.typed || p.open))) : [], all = [...by.map((p) => p.name), ...hid];
    if (who) who.hidden = !left.length; if (beside_) beside_.hidden = !hides(); perhaps_(); for (const a of apart_) a.el.hidden = !off().includes(a.p.role); if (without) without.hidden = apart_.every((a) => a.el.hidden);
    const opens = apart_.filter((a) => !a.el.hidden && a.box.checked).map((a) => a.p.name), shut = all.filter((n) => !opens.includes(n)); if (s.typed) reminds?.hides(off());
    live.replaceChildren(...[...apart, hid.length ? `${cap(left.length === s.typed.ids.length ? s.typed.says : `the ${list(left.map((id) => s.typed.of[s.typed.ids.indexOf(id)]))}`)} typed into it ${one ? "is" : "are"} hidden from ${list(hid)}. ${s.beside?.ask.length ? `A box you tick could hold a figure worked out from ${one ? "it" : "them"}.` : `What it saves could tell them of ${one ? "it" : "them"}.`}` : "", opens.length ? `${list(opens)} can open it with ${one ? "that" : "those"} left out.` : "", shut.length ? `So it stays closed to ${list(shut)}. Once it is on, you can open it to ${shut.length === 1 ? "them" : "any of them"} by name.` : "",
      ...opened.map((x) => `${x} You opened it to ${people.filter((p) => p.open).length === 1 ? "them" : "these people"}.`), ...closes.map((c) => `Turning this on also closes ${c.name} to ${list(c.who)}. ${c.says.join(" ")}`)].filter(Boolean).map(warn));
  };
  for (const t of [...roles, ...asks, ...again, ...apart_]) t.box.addEventListener("change", closed); closed();
  el.ran = (said) => { const open_ = [...checked.querySelectorAll("details")].map((d) => d.open); checked.replaceChildren(...[askedPart(said.asked), staffPart(said.staff)].flat(9).filter(Boolean)); checked.querySelectorAll("details").forEach((d, i) => { d.open = open_[i] ?? false; }); };
  return el;
}

const some = (n) => n.toLocaleString("en-US"), things = (n) => (n === 1 ? "1 thing you entered" : `${some(n)} things you entered`), lines_ = (n, name) => `${n === 1 ? "1 line" : `${some(n)} lines`} from ${name}`;
/** One thing its code wrote, with every value of it: what it was and what it is now. */
const said_ = (v) => (v === null ? "empty" : quoted(v));
const wrote = (x) => `${x.name} (${x.one.toLowerCase()})${{ added: "", changed: x.since ? ", changed since it was entered" : ", changed", filled: ", filled in beside what you typed", removed: ", taken out" }[x.did]}${x.values.length ? `: ${x.values.map((v) => ("was" in v ? `${v.of} was ${said_(v.was)}, now ${said_(v.now)}` : `${v.of} ${said_(v.now)}`)).join("; ")}` : ""}`;
/** Many that all became the same, on one line: "58 shop orders: state was Open, now Done". */
const alikeSaid = (a) => (typeof a.says === "string" ? a.says : `${a.says.n} ${a.says.what}${a.says.did === "filled" ? ", filled in beside what you typed" : ""}: ${a.says.values.map((v) => (v.was !== undefined ? `${v.of} was ${said_(v.was)}, now ${said_(v.now)}` : `${v.of} ${v.varied ? "now " : ""}${said_(v.now)}`)).join("; ")}`);
const whichOnes = (a) => h("details", {}, h("summary", {}, "See which"), h("ul", {}, a.of.map((x) => h("li", {}, wrote(x)))), a.ids.length > a.of.length ? h("p", {}, `And ${some(a.ids.length - a.of.length)} more like these.`) : null);
/** All of them, each with its tick: money and what is unlike the rest first, and always in sight; then those that are alike, a line for all of them; and of what was added the first forty, the others a press away. */
function pickList(id, { n, of, alike = [] }, on, title) {
  const ones = of.map((x, i) => ({ ...tick(`${id}-${i}`, on, wrote(x)), ids: [x.id], fold: x.fold })), many = alike.map((a, i) => ({ ...tick(`${id}-a${i}`, on, alikeSaid(a)), ids: a.ids, more: whichOnes(a) })), ticks = [...ones, ...many], every = n > 3 ? tick(`${id}-all`, on, `All ${some(n)} of them`) : null, rest = ones.filter((t) => t.fold), known = of.length + alike.reduce((k, a) => k + a.ids.length, 0);
  every?.box.addEventListener("change", () => { for (const t of ticks) t.box.checked = every.box.checked; }); for (const t of ticks) t.box.addEventListener("change", () => { if (every) every.box.checked = ticks.every((x) => x.box.checked); });
  const el = n ? h("fieldset", { class: "md-pick md-wrote" }, h("legend", {}, title), every?.el, ones.filter((t) => !t.fold).map((t) => t.el), many.map((t) => [t.el, t.more]), rest.length ? h("details", {}, h("summary", {}, `See the other ${some(rest.length)}`), rest.map((t) => t.el)) : null, n > known ? h("span", {}, `${some(n - known)} more are too many to list here. They stay only with the tick for all of them.`) : null) : null;
  return { el, picked: () => (every?.box.checked ? "all" : ticks.filter((t) => t.box.checked).flatMap((t) => t.ids)) };
}
/** What was put into the draft, by whom, and which of it stays: theirs and what was written after a press of theirs unless they say not, and no example but one they answer for. */
function enteredBox(came, keep) {
  const added = came.added ?? { n: 0, of: [] }, pressed = came.pressed ?? { n: 0, of: [] }, real = came.real ?? { n: 0, of: [] };
  const own = came.typed - came.began.n, mine = [own ? things(own) : "", ...came.sheets.map((x) => lines_(x.n, x.name))].filter(Boolean), began = h("input", { type: "checkbox", checked: true }), n = came.began.n;
  // an example that something of theirs names: asked, and nothing chosen for them
  const box = h("div"), picks = new Map(), ask = (points) => { for (const x of points) if (!picks.has(x.id)) {
    const radio = (value, label) => h("label", {}, h("input", { type: "radio", name: `md-x-${x.id}`, value }), label), el = h("fieldset", { class: "md-pick" }, h("legend", {}, `${x.name} is ${x.added ? "something its own code saved by itself" : "an example"}, and ${x.n === 1 ? `${x.by[0]} names` : `${some(x.n)} things of yours name`} it${x.n > 1 ? `: ${list([...x.by, ...(x.n > x.by.length ? [`${some(x.n - x.by.length)} more`] : [])])}` : ""}.`),
      radio("keep", `Keep ${x.name} as yours${x.and.length ? `, with ${list(x.and)}, which it names` : ""}`), radio("leave", `Leave it behind. Its name stays written on ${x.n === 1 ? "that one" : "those"}`)); picks.set(x.id, el); box.append(el);
  } };
  // what the code put in has its own tick, below: it is asked about here only where that was left off
  ask(came.points.filter((x) => !x.added)); const shown = () => { box.hidden = !((mine.length && keep.checked) || (n && began.checked)); }; for (const t of [keep, began]) t.addEventListener("change", shown); shown();
  const after = pickList("md-p", pressed, true, `You pressed or typed, and its code wrote ${pressed.n === 1 ? "this" : "these"}. Untick what shouldn't stay.`), alone = pickList("md-n", added, false, `Its own code saved ${added.n === 1 ? "this" : "these"} by itself, with nobody pressing or typing just before. Tick what should stay.`);
  const over = real.n ? [h("p", {}, `${real.n === 1 ? "This is" : "These are"} changed in what your business really has:`), h("ul", {}, real.of.filter((x) => !x.fold).map((x) => h("li", {}, wrote(x))), (real.alike ?? []).map((a) => h("li", {}, alikeSaid(a), whichOnes(a)))), real.n > real.of.filter((x) => !x.fold).length + (real.alike ?? []).reduce((k, a) => k + a.ids.length, 0) ? h("details", {}, h("summary", {}, `See the other ${some(real.of.filter((x) => x.fold).length)}`), h("ul", {}, real.of.filter((x) => x.fold).map((x) => h("li", {}, wrote(x))))) : null] : null;
  const el = mine.length || n || came.examples || added.n || pressed.n ? h("section", { class: "md-news" }, h("h3", {}, "What is in it now"),
    mine.length ? h("label", {}, keep, `Keep ${list(mine)}`) : null, over,
    n ? h("label", {}, began, `Keep ${n === 1 ? "1 example" : `${some(n)} examples`} you changed: ${list([...came.began.names, ...(n > came.began.names.length ? [`${some(n - came.began.names.length)} more`] : [])])}`) : null,
    after.el, alone.el, box, came.examples ? h("p", {}, `${came.examples === 1 ? "1 example" : `${some(came.examples)} examples`} your Claude made up ${came.examples === 1 ? "stays" : "stay"} behind${ came.points.some((x) => !x.added) ? ", but for what you keep above" : ""}.`) : null) : null;
  return { el, ask, picked: () => (mine.length || n || added.n || pressed.n ? { ...(came.stamp ? { came: came.stamp } : {}), ...(added.n ? { added: alone.picked() } : {}), ...(pressed.n ? { pressed: after.picked() } : {}), keep: mine.length > 0 && keep.checked, began: n && began.checked ? "keep" : "leave", examples: Object.fromEntries([...picks].map(([id, e]) => [id, e.querySelector("input:checked")?.value]).filter(([, v]) => v)) } : {}) };
}
/** Clearing a draft: what they typed, a sheet by its name, and the examples, each its own tick. */
export function clearBox({ came, piece, post, done, close }) {
  const all = [came.typed ? ["typed", things(came.typed)] : null, ...came.sheets.map((x) => [`sheet:${x.name}`, lines_(x.n, x.name)]), came.examples ? ["examples", came.examples === 1 ? "1 example your Claude made up" : `${some(came.examples)} examples your Claude made up`] : null, came.of?.pressed ? ["pressed", came.of.pressed === 1 ? "1 thing its code wrote after you pressed" : `${some(came.of.pressed)} things its code wrote after you pressed`] : null, came.of?.added ? ["added", came.of.added === 1 ? "1 thing its own code saved by itself" : `${some(came.of.added)} things its own code saved by itself`] : null].filter(Boolean).map(([id, words], i) => ({ id, ...tick(`md-c-${i}`, false, words) }));
  const go = button("Clear what is ticked", async () => { const what = all.filter((x) => x.box.checked).map((x) => x.id); if (!what.length) return refuse(el, "Tick what should go."); const { status, data: d } = await post({ do: "clear", piece, what }); if (status !== 200) return refuse(el, d?.say); done(d); }, true);
  const el = h("section", { class: "md-ask", "aria-label": "Before anything is cleared" }, h("h2", {}, "What should go?"), h("div", { class: "md-pick" }, all.map((x) => x.el)), came.typed && came.sheets.length ? h("p", {}, "A line of a sheet that you changed by hand counts as entered by you.") : null, h("p", {}, "Only this draft is cleared. It can't be brought back."), h("div", { class: "md-acts" }, go, button("Not now", close)));
  return el;
}

/** What was left out when it was turned on, for as long as it is kept: any of it can come back, and nothing is ticked for them. */
export function leftBox({ left, piece, post, done, close }) {
  const all = pickList("md-l", left, false, "What should come back?"), el = h("section", { class: "md-ask", "aria-label": "What was left out" }, h("h2", {}, "Left out when you turned this on"), all.el, h("p", {}, `It is kept here until ${left.on}.`),
    h("div", { class: "md-acts" }, button("Bring back what is ticked", async () => { const what = all.picked(); if (!what.length) return refuse(el, "Tick what should come back."); const { status, data: d } = await post({ do: "behind", piece, what }); if (status !== 200) return refuse(el, d?.say); done(d); }, true), button("Not now", close)));
  return el;
}
export function backBox({ look, piece, post, done, close }) {
  const el = h("section", { class: "md-ask", "aria-label": "Before the last version is put back" }, h("h2", {}, "Put the last version back?"), lines("What changes", look.news), [...look.left, ...look.loses].map(warn), look.shuts.length ? warn(`It is closed to ${list(look.shuts)} until you open it to them.`) : null,
    h("p", {}, look.waits ? "What was entered is kept. The newest version your Claude wrote still waits for you to turn it on." : "What was entered is kept, and so is the version that is on now: it waits, and you can turn it on again."),
    h("div", { class: "md-acts" }, button("Put it back", async () => { const { status, data: d } = await post({ do: "back", piece, n: look.n, now: look.now }); if (status !== 200) return refuse(el, d?.say); done(d); }, true), button("Not now", close)));
  return el;
}
