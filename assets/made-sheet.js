// The spreadsheet an owner already keeps, around a piece of their software (docs/build/BUILDER.md, section 9). It is chosen, dropped or pasted here,
// outside the piece's closed frame. The server answers with what would be kept, line by line (lib/built/sheet.js), and nothing is kept until they
// press the button that says how many. The same panel stands on the page where new software opens, to put a sheet there for their Claude to fit to.
import { Llm, llm } from "/assets/made-llm.js";
import { readBook } from "/assets/own-sheet.js";
import { NOT_FOUND } from "/assets/made-on.js";
import { dollars, keptSaid } from "/lib/built/amount.js";

const LOST = "That didn't go through. Check your connection and try again.", UNSURE = "The connection dropped, so there is no telling if that went through. Open this page again and look before you try it again.", LISTED = 12;
const h = (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v); else if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v); } el.append(...kids.flat(9).filter((x) => x != null && x !== false)); return el; };
const n = (x) => x.toLocaleString("en-US"), MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], daySaid = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const val = (v, f) => (v == null ? "" : typeof v === "boolean" ? (v ? "Yes" : "No") : f?.type === "date" ? daySaid(v) : f?.type === "time" ? `${daySaid(v.slice(0, 10))}, ${+v.slice(11, 13) % 12 || 12}:${v.slice(14, 16)} ${+v.slice(11, 13) < 12 ? "am" : "pm"}` : typeof v === "number" ? (f?.unit === "$" ? dollars(v) : keptSaid(v)) : String(v));
const button = (label, press, main = false) => h("button", { type: "button", class: `ws-btn${main ? " ws-btn-1" : ""}`, onClick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await press(); } finally { b.disabled = false; } } }, label);

/** Choose, drop or paste. onSheet(name, sheets), once the file is open; tell(words): what is said beside it. */
function taker(onSheet, tell) {
  const take = async (file) => { tell(`Reading ${file.name}.`); const got = await readBook(file, { clocks: true }); if (got.say) return tell(got.say); tell(""); return onSheet(file.name, got.sheets); };
  const file = h("input", { type: "file", class: "md-file", onChange: (e) => { const [f] = e.target.files; e.target.value = ""; if (f) take(f); } });
  const paste = h("textarea", { rows: 2, "aria-label": "Lines copied from your spreadsheet", placeholder: "Paste here", onPaste: (e) => { const text = e.clipboardData?.getData("text/plain") ?? ""; if (!text.trim()) return; e.preventDefault(); onSheet("What you pasted", [{ name: "", text }]); } });
  const el = h("div", { class: "md-take" }, h("label", { class: "ws-btn md-choose" }, "Choose a spreadsheet", file), h("p", {}, "Or drop it here, or copy the lines in your spreadsheet and paste them."), paste);
  return { el, take };
}
/** The panel takes a file dropped anywhere on it. */
function drops(el, take) {
  el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("is-over"); });
  el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove("is-over"); });
  el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("is-over"); const [f] = e.dataTransfer.files; if (f) take(f); });
  return el;
}

const WAYS = { lines: "Each line", boxes: "Each filled box", columns: "Each column" };
/**
 * The tables found in a file, and what the owner says of the one being read: the line its headings are on, what one entry is, and where another table
 * starts. tables: what the server said of each (lib/built/sheet.js tableSaid). at: the one being read. pick(i): read another; say(sheet, areas, j): the tables of that sheet as they
 * now are, and which of them this is.
 */
function tablesView(tables, { at, one = "entry", pick, say }) {
  const now = tables[at] ?? tables[0], mine = tables.filter((t) => t.area && !t.one && t.sheet === now.sheet), row = (t) => h("tr", {},
    tables.length > 1 ? h("td", {}, (() => { const i = h("input", { type: "radio", name: "md-table", "data-table": t.i, "aria-label": `Read ${t.name}`, onChange: () => pick(t.i) }); i.checked = t.i === now.i; return i; })()) : null,
    h("td", { class: "md-of" }, t.name === "This sheet" ? t.title ?? "The whole sheet" : t.name.replace(/^line/, "Line")), h("td", { class: "ws-long" }, t.bare ? h("span", { class: "md-none" }, "None") : `${t.heads.join(", ")}${t.more ? ` and ${n(t.more)} more` : ""}`), h("td", { class: "ws-num" }, t.boxes ? `${n(t.lines)} boxes on ${n(t.boxes)}` : t.way === "columns" ? `${n(t.lines)} columns` : n(t.lines)), tables.length < 2 ? null : h("td", { class: "ws-long" }, t.rest.length ? t.rest.join(", ").replace(/^./, (c) => c.toUpperCase()) : h("span", { class: "md-none" }, "Nothing")));
  const grid = (xs) => h("div", { class: "ws-scroll" }, h("table", { class: "ws-table" }, h("thead", {}, h("tr", {}, tables.length > 1 ? h("th", { scope: "col" }, "Read") : null, h("th", { scope: "col" }, "Table"), h("th", { scope: "col" }, "Headings"), h("th", { scope: "col", class: "ws-num" }, "Lines"), tables.length > 1 ? h("th", { scope: "col" }, "Not counted") : null)), h("tbody", {}, xs.map(row))));
  const sel = (label, id, options, value, onPick) => h("label", { class: "md-choice" }, h("span", {}, label), (() => { const s = h("select", { "data-say": id, onChange: (e) => onPick(e.target.value) }, options.map(([v, t]) => { const o = h("option", { value: v }, t); o.selected = String(v) === String(value); return o; })); return s; })());
  // every table of this sheet goes along as it is, with the one being read changed
  const j = mine.indexOf(now), put = (...areas) => say(now.sheet, mine.flatMap((t) => (t === now ? areas : [t.area])), j), { way, ...plain } = now.area ?? {}, own = now.area && !now.one;
  const cut = (v) => { const x = Number(v.slice(1)), { head, ...a } = plain, [l, r] = a.cols ?? [0, now.columns.at(-1).i]; return v[0] === "l" ? put({ ...a, to: x - 1, ...(head !== undefined && head < x ? { head } : {}) }, { ...a, from: x }) : put({ ...a, cols: [l, x - 1], ...(head === undefined ? {} : { head }) }, { ...a, cols: [x, r] }); };
  return h("section", { class: "md-tables" }, h("h3", {}, tables.length === 1 ? "The table in this sheet" : `The ${n(tables.length)} tables in this file`), grid(tables.slice(0, LISTED)), tables.length > LISTED ? h("details", { "data-more": "tables" }, h("summary", {}, `See the other ${n(tables.length - LISTED)}`), grid(tables.slice(LISTED))) : null,
    own ? h("div", { class: "md-picks" },
      now.way === "columns" ? null : sel("Its headings are on", "head", [...now.rows.map((r) => [r.line, `Line ${n(r.line)}: ${r.words}`]), [0, "No line: it has no headings"]], now.bare ? 0 : now.head, (v) => put({ ...plain, head: Number(v), ...(way ? { way } : {}) })),
      now.can.length > 1 ? sel(`One ${one} is`, "way", now.can.map((w) => [w, WAYS[w]]), now.way, (v) => put({ ...plain, way: v })) : null,
      now.rows.length > 1 || now.columns.length > 1 ? sel("Another table starts at", "cut", [["", "Nowhere in this one"], ...now.rows.slice(1).map((r) => [`l${r.line}`, `Line ${n(r.line)}: ${r.words}`]), ...now.columns.slice(1).map((c) => [`c${c.i}`, `Column ${c.name}`])], "", (v) => v && cut(v)) : null) : null,
    own && (mine.length > 1 || now.said) ? h("div", { class: "md-acts" }, mine.length > 1 ? button("Read the tables on this sheet as one", () => say(now.sheet, [{ from: Math.min(...mine.map((t) => t.area.from)), to: Math.max(...mine.map((t) => t.area.to)), cols: null }], 0)) : null, now.said ? button("Find the tables again", () => say(now.sheet, [], 0)) : null) : null);
}

const SUMS = "A total that doesn't add up";
const sumSaid = (x) => h("li", {}, `Line ${n(x.line)}${x.tab ? ` of ${x.tab}` : ""} says ${x.says}${x.column ? ` under ${x.column}` : ""}. The lines above it come to ${x.adds}.`);

/** On the page where new software opens: the sheets their Claude is told the shape of. */
export function handBox({ post }) {
  const said = h("p", { class: "md-line", role: "status" }), list = h("ul", { class: "md-handed" }), give = h("div", { "data-give": "" });
  const at = new Map();   // the table being looked at on each, by the name of its file
  const tables = (s, all) => (s.tables.length ? h("details", { "data-of": s.name, open: all.length === 1 || at.has(s.name) }, h("summary", {}, `See the ${s.tables.length === 1 ? "table" : `${n(s.tables.length)} tables`} in it`), h("p", { class: "md-line" }, `If one isn't read the way you keep it, say so here. ${Llm()} is told the same.`),
    tablesView(s.tables, { at: at.get(s.name) ?? 0, pick: (i) => { at.set(s.name, i); draw(all); }, say: async (sheet, areas, j) => { at.set(s.name, -1); await ask({ do: "hand_say", id: s.id, sheet, areas }, "", (now) => { const t = now.find((x) => x.name === s.name)?.tables ?? [], mine = t.filter((x) => x.area && !x.one && x.sheet === sheet); at.set(s.name, (mine[j] ?? mine[0])?.i ?? 0); }); } })) : null);
  // one press from the sheet to their Claude, as in Hubris (lib/built_page.js giveClaude). The copying itself is the page's (assets/owner-app.js)
  const toClaude = (all) => give.replaceChildren(...(all.length ? [h("div", { class: "md-acts" }, h("button", { class: "ws-btn ws-btn-1", type: "button", "data-mcp-copy": `Build software for me in Hubricon from the spreadsheet${all.length === 1 ? "" : "s"} I put there: ${all.map((s) => s.name).join(", ")}. Read software_sheets first.` }, "Copy your request")), h("p", { class: "md-line", role: "status", "aria-live": "polite", "data-give-said": "" })] : []));
  const draw = (all) => toClaude(all) ?? list.replaceChildren(...all.map((s) => h("li", {}, h("b", {}, s.name), h("span", {}, `${n(s.lines)} ${s.lines === 1 ? "line" : "lines"}, put here ${daySaid(s.at)}`), button("Take it away", () => ask({ do: "hand_out", id: s.id }, "It's gone from here.")), s.tables.some((t) => t.sums?.length) ? h("section", { class: "md-sums" }, h("h3", {}, SUMS), h("ul", {}, s.tables.flatMap((t) => t.sums ?? []).slice(0, LISTED).map(sumSaid))) : null, tables(s, all))));
  async function ask(body, words = "", first = () => {}) { const { status, data } = await post(body); if (status !== 200) return said.replaceChildren(data?.say ?? (status === 0 ? LOST : LOST)); first(data.handed); draw(data.handed); return said.replaceChildren(words); }
  const { el, take } = taker((name, sheets) => ask({ do: "hand", name, sheets }, `${name} is here. Give it to ${llm()} below, and it writes the software from it.`), (w) => said.replaceChildren(w));
  ask({ do: "handed" });
  return drops(h("section", { class: "md-sheet", "aria-label": "A spreadsheet you already keep" }, h("h2", {}, "A spreadsheet you already keep"),
    h("p", { class: "md-line" }, `Put it here and what ${llm()} writes will fit it. ${Llm()} is told the headings, what each column holds, how many lines there are, and the words of a column that is a short list. It isn't shown the lines, only the boxes that say something the rest of their column doesn't, and a total that its lines don't add up to, so it can ask you about them.`), el, said, list, give), take);
}

/** What stands above the lines of a list, and the rest one press away: nothing is kept that can't be read here first. */
const listed = (title, items, more = null, why = null) => (items.length ? h("section", {}, h("h3", {}, title), why ? h("p", { class: "md-line" }, why) : null, h("ul", {}, items.slice(0, LISTED)), items.length > LISTED ? h("details", { "data-more": title }, h("summary", {}, `See the other ${n(items.length - LISTED)}`), h("ul", {}, items.slice(LISTED))) : null, more) : null);

/** Every column of figures, ours ticked where it is money or may be, and money in the words of others: the owner's to say, once. Whoever else brings a sheet is told. */
function cashPart(l, put) {
  const counts = l.counts ?? []; if (l.asks || !(l.cash.length || counts.length) || !(l.could?.length || l.cash.some((x) => x.staff))) return null;
  const who = l.could.length > 1 ? `${l.could.slice(0, -1).join(", ")} and ${l.could.at(-1)}` : l.could[0], where = (x) => `"${x.eg}" ${(l.where?.[x.line] ?? `Line ${n(x.line)}`).replace(/^/, "on ").replace("on Line", "on line")}${x.n > 1 ? ` and ${n(x.n - 1)} more` : ""}`, up = (w) => `${w.charAt(0).toUpperCase()}${w.slice(1)}`;
  const name = (x) => (x.words ? `What it says where ${x.word} stays empty` : `${x.of ?? up(x.word)}${x.col || x.maybe || x.count ? "" : ", only where it says money"}`);
  const one = (x) => { if (x.hide === undefined) return h("li", {}, h("b", {}, name(x)), `: ${where(x)}.`); const i = h("input", { type: "checkbox", "data-cash": x.id, onChange: (e) => put(x.id, e.target.checked) }); i.checked = x.hide; return h("li", {}, h("label", { class: "md-tick" }, i, h("span", {}, h("b", {}, name(x)), `: ${where(x)}`))); };
  if (l.cash[0]?.staff) return listed("Money in this sheet", l.cash.map(one), null, "This is money, or may be. It is hidden from whoever may not see costs and prices until the owner says.");
  return listed("Which of these are money?", [...l.cash, ...counts].map(one), h("p", { class: "md-line" }, NOT_FOUND), `What is ticked is hidden from ${who}. We ticked what is money and what may be, so untick what isn't. You can change it later.`);
}

/**
 * Around a piece. data: what "open" answered (data.sheet); kept(answer): it is in; out(words): one came back out.
 * -> { el, open(), say() }: el stands empty until there is something to say.
 */
export function sheetBox({ post, data, kept, out }) {
  const el = h("div", { class: "md-sheets" }), at = { piece: data.piece, n: data.n }, S = data.sheet;
  let held = null, turn = 0;
  const send = (body) => post({ ...at, ...body });
  const waiting = S.handed.filter((s) => s.waits), lists = S.lists ?? [];
  const takeOut = (k, tell) => button("Take it back out", async () => { const { status, data: d } = await send({ do: "sheet_out", save: k.save }); if (status === 200) out(d.said); else tell(d?.say ?? (status === 0 ? UNSURE : LOST)); });
  /** A list of theirs that is on the map already came in by itself: how many lines and off which file, what of it did not, and the press that takes it out again. */
  const came = (k) => { const said = h("p", { class: "md-line", role: "status" }); return h("section", { class: "md-came" }, h("p", { class: "md-wait" }, h("span", {}, `${n(k.added)} ${k.added === 1 ? k.one : k.what} came in from ${k.name}.`), takeOut(k, (w) => said.replaceChildren(w))), k.left.length ? h("details", { "data-more": "left" }, h("summary", {}, "See what didn't come in"), h("ul", {}, k.left.map((x) => h("li", {}, x)))) : null, said); };
  /** One that fits and isn't in yet; where two fit the same, which of them is theirs to say. Each is one press. */
  const offer = (k) => { const said = h("p", { class: "md-line", role: "status" }), bring = async (l) => {
    const asked = { list: l.list, kind: k.kind }, one = await send({ do: "sheet", ...asked }); if (one.status !== 200) return said.replaceChildren(one.data?.say ?? LOST);
    if (one.data.look.asks) { held = { name: l.name, ...asked }; return draw(one.data.look); }
    const { status, data: d } = await send({ do: "sheet_keep", ...asked, seal: one.data.look.seal }); return status === 200 ? kept(d) : said.replaceChildren(d?.say ?? (status === 0 ? UNSURE : LOST));
  };
    return h("section", { class: "md-came" }, h("p", { class: "md-wait" }, h("span", {}, k.lists.length > 1 ? `${n(k.lists.length)} of your lists fit this one, and nothing from them is in yet. Which are your ${k.many}?` : `${k.lists[0].name} is on your map, and nothing from it is in here yet.`)), h("div", { class: "md-acts" }, k.lists.map((l) => button(`Bring in ${n(l.lines)} ${l.lines === 1 ? "line" : "lines"} from ${l.name}`, () => bring(l)))), said); };
  /** A newer file of a list this was filled from: asked what it would change, and where that is nothing, nothing is said. */
  const newerOne = (x) => { const s = h("section", { class: "md-came" }), mine = turn; send({ do: "sheet", list: x.list, kind: x.kind }).then(({ status, data: d }) => {
    if (status !== 200 || mine !== turn || !s.isConnected) return; const l = d.look, moved = new Set([...l.change, ...l.clear].map((c) => c.key)).size + l.ask.length, gone = l.missing.filter((m) => !m.why).length; if (!l.asks && !l.add.length && !moved && !gone) return;
    const many = [l.add.length ? `${n(l.add.length)} new` : "", moved ? `${n(moved)} changed` : "", gone ? `${n(gone)} no longer in it` : ""].filter(Boolean).join(", ").replace(/, (?=[^,]*$)/, " and ");
    s.replaceChildren(h("p", { class: "md-wait" }, h("span", {}, `${x.file} came in ${daySaid(x.at)}${x.by ? ` from ${x.by}` : ""}, and isn't in here yet${l.asks ? "" : `: ${many}`}.`), button("See it and bring it in", () => look({ name: x.file, list: x.list, kind: x.kind }))));
  }); return s; };
  /** Closed: a sheet put here that is for this one, and is nowhere yet, says so. */
  function rest() { held = null; turn += 1; el.replaceChildren(...(data.draft ? S.kept.filter((k) => k.list && k.added) : []).map(came), ...lists.filter((k) => !k.before).map(offer), ...(S.newer ?? []).map(newerOne), ...waiting.map((s) => h("p", { class: "md-wait" }, h("span", {}, s.again ? `${s.name} was put here again since it last came in.` : `${s.name} is here, and nothing from it is in yet.`), button("Look at it", () => look({ name: s.name, from: s.id }))))); }
  function shell(title, ...kids) { const s = h("section", { class: "md-sheet", tabindex: "-1", "aria-label": title }, h("h2", {}, title), ...kids); el.replaceChildren(s); return s; }

  async function open() {
    held = null; turn += 1;
    const said = h("p", { class: "md-line", role: "status" }), { el: box, take } = taker((name, sheets) => look({ name, sheets: sheets.filter((x) => x.text.trim()) }), (w) => said.replaceChildren(w));
    const s = drops(shell("Bring in a spreadsheet", h("p", { class: "md-line" }, `${S.kinds.length > 1 ? `Your ${S.kinds.map((k) => k.name.toLowerCase()).join(" or ")}` : `Your ${S.kinds[0].name.toLowerCase()}`}, from the sheet you already keep. You see every line before anything is kept.`), box, said,
      S.handed.some((x) => x.fits) || lists.length ? h("div", { class: "md-acts" }, S.handed.filter((x) => x.fits).map((x) => button(`Use ${x.name}`, () => look({ name: x.name, from: x.id }))), lists.flatMap((k) => k.lists.map((l) => button(`Use your list from ${l.name}`, () => look({ name: l.name, list: l.list, kind: k.kind }))))) : null,
      listed("Brought in before", S.kept.map((k) => h("li", { class: "md-was" }, h("span", {}, h("b", {}, k.name), ` ${daySaid(k.at)}${k.by ? `, by ${k.by}` : ""}: ${[k.added ? `${n(k.added)} added` : "", k.changed ? `${n(k.changed)} changed` : "", k.dropped ? `${n(k.dropped)} taken out` : ""].filter(Boolean).join(", ")}`), takeOut(k, (w) => said.replaceChildren(w))))),
      h("div", { class: "md-acts" }, button("Close", rest))), take);
    s.focus({ preventScroll: true }); s.scrollIntoView({ block: "nearest" });
    // words of a sheet that couldn't be read, and still stand beside an empty box
    const mine = turn, { status, data: d } = await send({ do: "sheet_words" }), left = status === 200 ? listed("Still empty, with what your sheet said", d.words.map((w) => h("li", {}, h("b", {}, w.of ? `${w.title}, ${w.of}` : w.title), `, ${w.p}: "${w.words}"`)), null, "It couldn't be read, so it was kept as you wrote it. Fill the box in the software and it goes from here.") : null;
    if (left && mine === turn && s.isConnected) s.lastElementChild.before(left);
  }

  async function look(next, { focus = null, still = false } = {}) {
    const mine = (turn += 1); held = next;
    const { status, data: d } = await send({ do: "sheet", ...next });
    if (mine !== turn || !el.isConnected) return;
    if (status !== 200) { if (!el.querySelector(".md-look")) open(); held = next; (el.querySelector("[role=status]") ?? el).replaceChildren(d?.say ?? LOST); return; }
    draw(d.look, "", still); if (focus) el.querySelector(focus)?.focus({ preventScroll: still }); else el.firstElementChild.focus({ preventScroll: true });
  }
  const file = () => (held.from ? { from: held.from } : held.list ? { list: held.list } : { sheets: held.sheets });
  /** What they say of the tables goes with the sheet. One put in Hubris keeps it there, so their Claude is told the same tables. */
  async function sayOf(l, sheet, areas, j) {
    const next = { name: held.name, kind: l.kind, which: areas.length ? [sheet, j] : null }, to = { focus: "[data-say]", still: true };
    if (!held.from) return look({ ...next, sheets: held.sheets.map(({ areas: before, ...s }, i) => ({ ...s, ...(i === sheet ? (areas.length ? { areas } : {}) : before ? { areas: before } : {}) })) }, to);
    const mine = turn, was = held.from, { status, data: d } = await post({ do: "hand_say", id: was, sheet, areas }); if (mine !== turn || !el.isConnected) return undefined;
    if (status !== 200) return void el.querySelector("[role=status]").replaceChildren(d?.say ?? LOST);
    for (const s of [...S.handed, ...waiting]) if (s.id === was) s.id = d.id;
    return look({ ...next, from: d.id }, to);
  }
  async function keep(l, more = {}) {
    const mine = turn, { status, data: d } = await send({ do: "sheet_keep", ...held, ...more, seal: l.seal });
    if (mine !== turn || !el.isConnected) return;
    if (status === 409 && d.look) return draw(d.look, d.say);
    if (status !== 200) return void el.querySelector("[role=status]").replaceChildren(d?.say ?? (status === 0 ? UNSURE : LOST));
    const w = waiting.findIndex((x) => x.id === held.from); if (w >= 0) waiting.splice(w, 1);
    rest(); kept(d);
  }
  const f_ = (xs, one, many) => (xs.length === 1 ? one : many);
  function draw(l, words = "", still = false) {
    const were = new Set(still ? [...el.querySelectorAll("details[data-more]")].filter((x) => x.open).map((x) => x.dataset.more) : []);
    const F = Object.fromEntries(l.props.map((p) => [p.id, p])), used = l.props.filter((p) => l.cols[p.id] != null), many = (x) => `${n(x)} ${x === 1 ? l.one : l.many}`, again = (more, focus, still = false) => look({ ...held, which: l.which, kind: l.kind, ...more }, { focus, still });
    const ons = l.maybe.filter((m) => m.on).length, adds = l.add.length + ons, changed = new Set([...l.change.filter((c) => c.on), ...(l.on.clear ? l.clear : [])].map((c) => c.key)), changes = changed.size, going = l.missing.filter((m) => !m.why), drops = l.on.drop ? going.length : 0, unused = l.headings.filter((x, i) => (!x.bare || x.eg) && !Object.values(l.cols).includes(i)).map((x) => (x.bare ? `a column with no heading ("${x.eg}")` : x.name)), names = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
    const tick = (id, on, label) => { const i = h("input", { type: "checkbox", "data-tick": id, onChange: (e) => again({ [id]: e.target.checked }, `[data-tick="${id}"]`) }); i.checked = on; return h("label", { class: "md-tick" }, i, label); };
    const pick = (label, id, options, value, onPick) => h("label", { class: "md-choice" }, h("span", {}, label), (() => { const s = h("select", { "data-pick": id, onChange: (e) => onPick(e.target.value) }, options.map(([v, t]) => { const o = h("option", { value: v }, t); o.selected = String(v) === String(value); return o; })); return s; })());
    const at = (x) => l.where?.[x] ?? `Line ${n(x)}`, line = (x) => at(x.line), says = (row) => used.map((p) => val(row[p.id], p)).filter(Boolean).join(", "), asides = (w) => l.aside.filter((a) => a.why === w);
    // any line can be left out: it stays in sight, unticked
    const skipped = new Set(l.skipped.map((x) => x.line)), keepIt = (x, label = null, key = "data-line") => { const i = h("input", { type: "checkbox", [key]: x.line, "aria-label": label ? null : `Keep ${at(x.line).replace(/^Line/, "line")}`, onChange: (e) => { const to = new Set(held.skip ?? []); if (e.target.checked) to.delete(x.line); else to.add(x.line); again({ skip: [...to] }, `[${key}="${x.line}"]`, true); } }); i.checked = !skipped.has(x.line); return label ? h("label", { class: "md-tick" }, i, label) : i; };
    const mayBe = (m) => { const i = h("input", { type: "checkbox", "data-line": m.line, onChange: (e) => { const no = new Set(held.skip ?? []), yes = new Set(held.also ?? []); if (e.target.checked) { no.delete(m.line); yes.add(m.line); } else { no.add(m.line); yes.delete(m.line); } again({ skip: [...no], also: [...yes] }, `[data-line="${m.line}"]`, true); } }); i.checked = m.on; return h("label", { class: "md-tick" }, i, `${line(m)}: ${says(m.row)}`); };
    /** What stands here, and what the sheet would make of it. What somebody typed here gives way only on its own tick. */
    const moved = (c) => h("span", {}, h("b", {}, c.title), ": ", c.values.map((v) => (v.time ? `${F[v.p].word} from ${v.time[0] ?? "empty"} to ${v.time[1]}` : v.only ? `${F[v.p].word} stays empty, with "${v.words}" beside it` : `${F[v.p].word} from ${val(v.was, F[v.p]) || "empty"} to ${val(v.now, F[v.p])}`)).join("; ")), over_ = (is) => l.change.filter((c) => Boolean(c.waits && !c.said) === is);
    const typedOver = (c) => { const i = h("input", { type: "checkbox", "data-line": c.line, onChange: (e) => { const yes = new Set(held.also ?? []); for (const x of l.on.change ? over_(true) : []) yes.add(x.line); if (e.target.checked) yes.add(c.line); else yes.delete(c.line); again({ also: [...yes], change: false }, `[data-line="${c.line}"]`, true); } }); i.checked = c.on; return h("label", { class: "md-tick" }, i, moved(c)); };
    /** A line read as a heading or a note is one of theirs on one tick. */
    const asEntry = (x) => h("label", { class: "md-tick" }, h("input", { type: "checkbox", "data-as": x.line, onChange: () => again({ as: { ...held.as, [x.line]: "entry" } }, `[data-line="${x.line}"]`, true) }), `It is ${l.a}`);
    /** What isn't one of theirs, in its own words, and the two ways to bring it in: as it stands, or with each part typed where it goes. */
    const leftOut = (x) => {
      const said = x.words && !x.say.includes(x.words) ? h("span", { class: "md-none" }, ` ${x.words}`) : null, li = h("li", { class: "md-each" }); if (x.to || !x.words || l.where?.[x.line]) return h("li", {}, `${spans(x)} ${x.say}.`, said);
      const rest = () => li.replaceChildren(h("span", {}, `${line(x)} ${x.say}.`, said), held.as?.[x.line] === "entry" || x.sort === "heads" ? "" : asEntry(x), l.way === "lines" ? button("Type it in", form) : "");
      const form = () => { const boxes = l.props.map((p) => h("label", { class: "md-choice" }, h("span", {}, p.name), h("input", { type: "text", "data-hand": p.id, autocomplete: "off" }))); li.replaceChildren(h("p", { class: "md-line" }, `${line(x)} says: ${x.words}`), h("div", { class: "md-picks" }, boxes), h("div", { class: "md-acts" }, button(`Add it as ${l.a}`, () => again({ hand: { ...held.hand, [x.line]: Object.fromEntries([...li.querySelectorAll("[data-hand]")].map((i) => [i.dataset.hand, i.value])) } }, `[data-line="${x.line}"]`, true)), button("Leave it out", rest))); li.querySelector("input")?.focus(); };
      rest(); return li;
    };
    const box = (r, p) => { const v = r.row[p.id], w = r.wrote?.[p.id]; return [v == null ? h("span", { class: "md-none" }, "Empty") : val(v, p), w ? h("span", { class: "md-wrote" }, `"${w}"`) : null]; };
    const cells = (rows) => h("div", { class: "ws-scroll" }, h("table", { class: "ws-table" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Keep"), h("th", { scope: "col" }, "Line"), used.map((p) => h("th", { scope: "col", class: p.type === "number" ? "ws-num" : null }, p.says)))), h("tbody", {}, rows.map((r) => h("tr", { class: skipped.has(r.line) ? "md-off" : null }, h("td", {}, keepIt(r)), h("td", { class: l.where ? "md-at" : null }, l.where?.[r.line] ?? n(r.line)), used.map((p) => h("td", { class: [p.type === "number" ? "ws-num" : "", p.type === "text" ? "ws-long" : ""].join(" ").trim() || null }, box(r, p))))))));
    const rows = [...l.add, ...l.skipped.filter((x) => !x.title)].sort((a, b) => a.line - b.line), stay = l.skipped.filter((x) => x.title), out_ = l.skipped.length, outSaid = out_ ? `${n(out_)} left out by you` : "";
    const table = rows.length ? h("section", {}, h("h3", {}, "To add"), h("p", { class: "md-line" }, `Untick a line to leave it out.${outSaid ? ` ${outSaid}.` : ""}`), cells(rows.slice(0, LISTED)), rows.length > LISTED ? h("details", { "data-more": "To add" }, h("summary", {}, `See the other ${n(rows.length - LISTED)}`), cells(rows.slice(LISTED))) : null) : null;
    const picks = () => Object.fromEntries([...el.querySelectorAll("[data-pick^='p:']")].map((s) => [s.dataset.pick.slice(2), s.value]));
    const columns = h("details", { open: Boolean(l.asks || l.unfilled) }, h("summary", {}, "Which column is which"), h("div", { class: "md-picks" }, l.props.map((p) => pick(p.key ? `${p.name} (names each one)` : p.name, `p:${p.id}`, [["", p.given ? "None: Hubricon gives each its number" : p.key ? "None: Hubricon names each one" : "Not in this sheet"], ...l.headings.flatMap((x, i) => (x.typed ? [] : [[i, x.bare && x.eg ? `${x.name} (${x.eg})` : x.aka ? `${x.name} (${x.aka})` : x.name]]))], l.cols[p.id] ?? "", (v) => {
      again({ picks: { ...picks(), [p.id]: v }, pairs: {}, way: l.way }, `[data-pick="p:${p.id}"]`);
    }))));
    const emptied = l.clear.filter((c) => !l.change.some((x) => x.line === c.line)).length, parts = [adds || l.add.length ? `${many(adds)} to add` : "", l.change.length ? `${many(l.change.length)} already here with something different` : "", l.same ? `${many(l.same)} already here and the same${l.partly ? " in the columns that were found" : ""}` : "", l.ask.length ? `${n(l.ask.length)} to ask you about` : "", l.removed.length ? `${n(l.removed.length)} removed here before` : "", l.far.length ? `${n(l.far.length)} with a number far above the rest` : "", emptied ? `${n(emptied)} with a box emptied` : "", l.aside.length ? `${n(l.aside.length)} hidden or struck through` : "", l.missing.length ? `${n(l.missing.length)} no longer in the sheet` : "", l.maybe.length > ons ? `${n(l.maybe.length - ons)} that may be ${l.maybe.length - ons === 1 ? "a note" : "notes"}` : "", l.unusable ? `${n(l.unusable)} that can't be used` : "", outSaid].filter(Boolean), off = [...Map.groupBy ? Map.groupBy(l.off, (o) => `${o.p} ${o.given}`).values() : l.off.map((o) => [o])];
    const doing = (out) => names([adds ? ["add", adds] : null, changes ? ["change", changes] : null, out ? ["take out", out] : null].filter(Boolean).map(([w, x], i) => `${w} ${i ? n(x) : many(x)}`)).replace(/^./, (c) => c.toUpperCase()), go = doing(drops) ? button(doing(drops), () => keep(l), true) : null;
    // what left the sheet stays until they say so, and the one press that says so stands beside the one that doesn't
    const goOut = going.length && !drops ? button(doing(going.length), () => keep(l, { drop: true })) : null;
    // a line that may be one from before, changed: theirs to say, one at a time or all together
    const pairs = held.pairs ?? {}, answer = (more) => again({ pairs: { ...pairs, ...more } }, "[data-pair]");
    const which = (a) => { const told = (w) => w.values.filter((v) => !a.way || !F[v.p].key).map((v) => `${F[v.p].word} was ${val(v.was, F[v.p]) || "empty"}`).join(", "), s = h("select", { "data-pair": a.line, "aria-label": `${line(a)}: is this the same one?`, onChange: (e) => { if (e.target.value) answer({ [a.line]: e.target.value }); } }, h("option", { value: "" }, "Choose"), a.was.map((w) => h("option", { value: w.key }, `Yes, it is ${w.title}${told(w) ? `: ${told(w)}` : ""}`)), h("option", { value: "new" }, "No, it is a new one")); return h("li", { class: "md-same" }, h("span", {}, h("b", {}, line(a)), `: ${says(a.row)}`), s); };
    const HOW = { zeros: "00417 turns into 417", day: "3-4 turns into 4-Mar", short: "12300000001 turns into 1.23E+10" };
    /** Those of one sort together: a number written another way, or a line that differs in one thing. */
    const asked = (all, title, why, yes) => { const say = (same) => again({ pairs: all.length === l.ask.length ? { ...pairs, all: same ? "same" : "new" } : { ...pairs, ...Object.fromEntries(all.filter((a) => !same || a.was.length === 1).map((a) => [a.line, same ? a.was[0].key : "new"])) } }); return all.length ? h("section", { class: "md-sames" }, h("h3", {}, title), h("p", { class: "md-line" }, why), h("ul", {}, all.slice(0, LISTED).map(which)), all.length > LISTED ? h("details", {}, h("summary", {}, `See the other ${n(all.length - LISTED)}`), h("ul", {}, all.slice(LISTED).map(which))) : null, all.length > 1 ? h("div", { class: "md-acts" }, button(yes, () => say(true)), button("They are all new", () => say(false))) : null) : null; };
    const again_ = l.ask.filter((a) => !a.way), ways = l.ask.filter((a) => a.way), hows = [...new Set(ways.map((a) => a.way))], spoils = names(hows.filter((w) => HOW[w]).map((w) => HOW[w])), until = (xs) => (xs.length === 1 ? "Until you answer, it isn't kept." : "One you don't answer isn't kept.");
    const count = `${l.mixed ? "The list on your map" : `The ${l.tables.length > 1 ? "table" : "sheet"}`} has ${l.count.boxes ? `${n(l.count.lines)} filled ${l.count.lines === 1 ? "box" : "boxes"} on ${n(l.count.boxes)}` : n(l.count.lines)} ${l.count.columns ? (l.count.lines === 1 ? "column" : "columns") : (l.count.boxes ?? l.count.lines) === 1 ? "line" : "lines"}.${l.count.rest.length ? ` Not counted: ${names(l.count.rest)}.` : ""}`;
    // half said: a month with no day, a day with no year, a letter for a size. What was taken is shown, and theirs to change
    const kept = new Set([...l.add, ...l.skipped, ...l.change].map((x) => x.line)), odd = l.odd.filter((o) => o.i != null && !l.remarks.some((r) => r.line === o.line && r.i === o.i)), goes = l.settings, dayed = l.half.filter((x) => x.how === "month" || x.how === "year"), months = dayed.some((x) => x.how === "month"), yearless = dayed.some((x) => x.how === "year"), taken = (x) => h("li", {}, `${line(x)}, ${x.p}: "${x.given}" ${x.v == null ? "is left empty" : `is read as ${val(x.v, x)}`}.`), over = l.left.filter((x) => x.sort === "over"), spans = (x) => (x.to && x.to !== x.line ? (l.where ? `${line(x)} to ${at(x.to)}` : `Lines ${n(x.line)} to ${n(x.to)}`) : line(x)), ofSize = (x) => (x === 1000 ? "thousands" : "millions");
    shell(held.name, h("div", { class: "md-look" },
      held.list ? null : tablesView(l.tables, { at: l.which, one: l.one, pick: (i) => look({ name: held.name, ...file(), which: i }, { focus: `[data-table="${i}"]`, still: true }), say: (sheet, areas, j) => sayOf(l, sheet, areas, j) }),
      l.kinds.length > 1 ? h("div", { class: "md-picks" }, l.kinds.length > 1 ? pick("What each line is", "kind", l.kinds.map((k) => [k.id, k.name]), l.kind, (v) => look({ name: held.name, ...file(), which: l.which, kind: v }, { focus: '[data-pick="kind"]' })) : null) : null,
      h("p", { class: "md-sum" }, l.asks ? (l.on.bare || l.bare ? "There are no headings here. Say which column is which, and every line is shown before anything is kept." : "None of its columns could be matched by their headings. Say which column is which.") : `${parts.join(", ") || "Nothing to add"}. ${go ? "Nothing is kept until you say so." : l.ask.length ? "Answer below first." : l.change.length || l.clear.length || going.length ? "What is here already stays as it is, unless you tick it below." : "There is nothing here to keep."}`), !l.asks ? h("p", { class: "md-line" }, count) : null,
      l.notes.length ? h("ul", { class: "md-notes" }, l.notes.map((x) => h("li", {}, x))) : null,
      l.like ? h("div", {}, h("p", { class: "md-line" }, `${n(l.like)} of these lines ${l.like === 1 ? "is" : "are"} like one already here but for one thing. If this is the same list again, changed, tick this and you are asked about each. If not, ${l.like === 1 ? "it is" : "they are"} added.`), tick("again", false, "This is a list from before, changed")) : l.on.again ? tick("again", true, "This is a list from before, changed") : null,
      cashPart(l, (id, hide) => again({ cash: { ...held.cash, [id]: hide ? "hide" : "show" } }, `[data-cash="${id}"]`, true)),
      h("div", { class: "md-acts" }, go, goOut, button(go ? "Don't keep it" : "Close", rest)), h("p", { class: "md-line", role: "status" }, words),
      listed("In the sheet before, and not in this one", l.missing.map((m) => h("li", {}, h("b", {}, m.title), `: ${says(m.row) || "nothing else said of it"}${m.why ? `. It ${m.why}` : ""}.`)), going.length ? tick("drop", l.on.drop, going.length === 1 ? "Take this one out here too" : `Take these ${n(going.length)} out here too`) : null),
      l.asks ? columns : null,
      asked(ways, "Is this the same number, written another way?", `${ways.length === 1 ? "This one looks" : "These look"} like ${ways.length === 1 ? "one" : "ones"} already here. ${spoils ? `A spreadsheet program can change a number as it saves it: ${spoils}. ` : ""}${hows.includes("front") ? "Some have letters in front here and none in the sheet, or the other way round. " : ""}${until(ways)}`, "They are all the same ones"),
      asked(again_, "Is this the same one, changed?", `${again_.length === 1 ? "This line is new in the sheet, and much like one that is gone from it" : "Each of these lines is new in the sheet, and much like one that is gone from it"}. ${until(again_)}`, "They are all the same ones, changed"),
      Object.keys(pairs).length ? h("div", { class: "md-acts" }, h("p", { class: "md-line" }, "You have said which lines are the same ones and which are new."), button("Ask me again", () => again({ pairs: {} }))) : null,
      l.far.length ? listed("A number far above the rest", l.far.map((f) => h("li", {}, `${line(f)} says ${f.given}${f.top ? `, and the highest before it is ${f.top}` : ""}: ${says(Object.fromEntries(Object.entries(f.row).filter(([p]) => !F[p].given))) || "nothing else said of it"}.`)), [h("p", { class: "md-line" }, `If ${f_(l.far, "it is", "they are")} a slip, put ${f_(l.far, "it", "them")} right in your spreadsheet and choose it again. Once kept, Hubricon numbers on from there.`), tick("far", false, f_(l.far, "The number is right: add it too", "The numbers are right: add them too"))]) : l.on.far ? h("section", {}, h("h3", {}, "A number far above the rest"), tick("far", true, "Numbers far above the rest are right")) : null,
      l.removed.length ? listed("Removed here since the sheet last came", l.removed.map((x) => h("li", {}, `${line(x)}: ${says(x.row)}. Removed${x.by ? ` by ${x.by}` : ""} on ${daySaid(x.at)}.`)), tick("removed", false, l.removed.length === 1 ? "Add this one again" : `Add these ${n(l.removed.length)} again`)) : l.on.removed ? h("section", {}, h("h3", {}, "Removed here since the sheet last came"), tick("removed", true, "Add what was removed here again")) : null,
      over.length || l.on.flat ? h("section", {}, h("h3", {}, "Headings over lines"), h("ul", {}, over.map((x) => h("li", { class: "md-each" }, h("span", {}, `${line(x)} ${x.say}.`), asEntry(x)))), tick("flat", l.on.flat, `None of these is a heading: each is ${l.a}`)) : null,
      l.unsure.length && !l.on.flat ? listed("These may be headings", l.unsure.map((x) => h("li", {}, `${line(x)}: ${x.words}, with ${n(x.n)} ${x.n === 1 ? "line" : "lines"} under it.`)), tick("heads", false, `These are headings, not ${l.many}`), `Each has a name and nothing beside it. ${l.unsure.length === 1 ? "It is" : "They are"} read as ${l.many} until you say so.`) : l.on.heads ? h("section", {}, h("h3", {}, "These may be headings"), tick("heads", true, `These are headings, not ${l.many}`)) : null,
      listed(`${odd.length === 1 ? "One line says" : `${n(new Set(odd.map((o) => o.line)).size)} lines say`} something odd`, odd.map((o, i) => h("li", { class: "md-each" }, h("span", {}, `${line(o)}${o.heading ? `, ${o.heading}` : ""}: "${o.words}" ${o.why}.`), kept.has(o.line) && odd.findIndex((x) => x.line === o.line) === i ? keepIt(o, "Keep the line", "data-odd") : null)), null, `${odd.length === 1 ? "It comes" : "Each comes"} in as it is written. If it means the ${l.one} isn't what the rest of its line says, leave the line out, or tell ${llm()} what should happen with it.`),
      goes.length ? h("section", {}, h("h3", {}, "What the work goes by"), h("ul", {}, goes.map((g) => h("li", { class: "md-each" }, h("span", {}, `${line(g)}: ${g.words}.`), l.left.some((x) => x.line === g.line) ? asEntry(g) : null))), h("p", { class: "md-line" }, `${goes.length === 1 ? `This isn't ${l.a}` : `These aren't ${l.many}`}, so ${goes.length === 1 ? "it doesn't" : "they don't"} come in. If the software needs ${goes.length === 1 ? "it, type it" : "them, type them"} there, or ask ${llm()} to give ${goes.length === 1 ? "it" : "them"} a place.`)) : null,
      listed("Written beside a line, under no heading", l.remarks.map((x) => h("li", {}, `${line(x)}: ${x.words}`)), null, "This isn't kept unless something takes it: under Which column is which, pick the column with no heading."),
      listed("Days with a word beside them", l.half.filter((x) => x.how === "word" || x.word).map(taken), null, "The word is kept beside the day."),
      listed("Dates with a part missing", dayed.map(taken), [months ? pick("A month with no day", "month", [["first", "Take its first day"], ["last", "Take its last day"], ["none", "Leave it empty"]], l.month, (v) => again({ month: v }, '[data-pick="month"]')) : null, yearless ? tick("year", l.on.year, "Take the year the other dates have") : null], "Your own words are kept beside each."),
      l.units.length ? h("section", {}, h("h3", {}, "Numbers with a word beside them"), h("p", { class: "md-line" }, `${names([...new Set(l.units.map((x) => `"${x.given}"`))].slice(0, 5))}${new Set(l.units.map((x) => x.given)).size > 5 ? " and more" : ""}, on ${n(l.units.length)} ${l.units.length === 1 ? "line" : "lines"}.`), tick("units", l.on.units, "Read the number, and keep what you wrote beside it")) : null,
      l.sizes.length ? h("section", {}, h("h3", {}, "Numbers with a letter for the size"), l.sizes.map((x) => pick(`${x.letter}, as in "${x.eg}", on ${n(x.n)} ${x.n === 1 ? "line" : "lines"}`, `size:${x.letter}`, [["", "Leave it empty"], ...x.sizes.map((s) => [s, `Read it in ${ofSize(s)}`])], x.now ?? "", (v) => again({ letters: { ...held.letters, [x.letter]: Number(v) || null } }, `[data-pick="size:${x.letter}"]`)))) : null,
      listed("Already here, and different", over_(false).map((c) => h("li", {}, keepIt(c, moved(c)))), null, "Each one ticked is changed to what the sheet says."),
      listed("Already here from somewhere else, and different", over_(true).map((c) => h("li", {}, typedOver(c))), over_(true).length > 1 ? tick("change", l.on.change, `Change all ${n(over_(true).length)} to what the sheet says`) : null, "What stands here was typed here, or came in from another list. It stays unless you tick it."),
      listed("Left out by you, so they stay as they are", stay.map((x) => h("li", {}, keepIt(x, h("span", {}, h("b", {}, x.title), `, ${at(x.line).replace(/^Line/, "line")}: ${says(x.row)}`))))),
      listed("Emptied in the sheet", l.clear.map((c) => h("li", {}, h("b", {}, c.title), ": ", c.values.map((v) => `${F[v.p].word} was ${val(v.was, F[v.p])}`).join("; "))), tick("clear", l.on.clear, "Empty these here too")),
      [["hidden", "Hidden in your spreadsheet", "hidden"], ["struck", "Struck through in your spreadsheet", "struck through"]].map(([w, title, is]) => { const xs = asides(w); return xs.length ? listed(title, xs.map((a) => h("li", {}, `${line(a)}: ${says(a.row)}${a.title ? `. ${a.title} is already here, and stays as it is` : ""}.`)), tick(w, false, xs.length === 1 ? `Read the line that is ${is} like the others` : `Read the ${n(xs.length)} lines that are ${is} like the others`)) : l.on[w] ? h("section", {}, h("h3", {}, title), tick(w, true, `Read what is ${is} like the other lines`)) : null; }),
      listed("Changed here since the sheet last came, so they stay", l.stays.map((s) => h("li", {}, h("b", {}, s.title), `: ${s.p} stays ${val(s.now, s) || "empty"}`))),
      listed("Names that aren't on your map", off.map((os) => h("li", {}, `"${os[0].given}", ${os.length === 1 ? at(os[0].line).replace(/^Line/, "line") : `on ${n(os.length)} lines`}, isn't a ${os[0].of} on your map. ${os[0].near ? `The nearest is ${os[0].near}.` : "It is kept as written."}`)), l.off.some((o) => o.near) ? tick("near", l.on.near, "Use the nearest name on my map for these") : null),
      listed(SUMS, (l.sums ?? []).map(sumSaid), null, "The total itself isn't brought in."),
      listed("Left empty, because it can't be read", l.blank.map((b) => h("li", {}, `${line(b)}, ${b.p}: "${b.given}" ${b.say}.${b.stays != null ? ` What is here stays: ${val(b.stays, b)}.` : ""}`)), l.boxed && !l.on.each ? tick("each", false, "Where one box covers several lines, use what it says on each of them") : null, l.blank.some((b) => !b.lost && b.stays == null) ? "What you wrote is kept beside each empty box." : null), l.on.each ? tick("each", true, "Where one box covers several lines, use what it says on each of them") : null,
      listed("Only a name, or it reads like a note", l.maybe.map((m) => h("li", { class: "md-each" }, mayBe(m), m.over ? h("label", { class: "md-tick" }, (() => { const i = h("input", { type: "checkbox", "data-as": m.line, onChange: () => again({ as: { ...held.as, [m.line]: "heading" } }, `[data-as="${m.line}"]`, true) }); return i; })(), `It is a heading over the ${m.over === 1 ? "line" : `${n(m.over)} lines`} under it`) : null)), l.maybe.length > 3 ? tick("maybe", l.on.maybe, `Keep all ${n(l.maybe.length)}`) : null, `Each one ticked is kept as ${l.a}.`),
      listed("Left out", l.left.filter((x) => !["over", "setting"].includes(x.sort) && !goes.some((g) => g.line === x.line)).map(leftOut), null, l.left.some((x) => x.words) ? `If one of these is ${l.a}, say so and it comes in.` : null),
      unused.length && !l.asks ? h("p", { class: "md-line" }, `Not used: ${names(unused.slice(0, 20))}${unused.length > 20 ? ` and ${n(unused.length - 20)} more` : ""}.`) : null,
      table, l.asks ? null : columns));
    for (const x of el.querySelectorAll("details[data-more]")) if (were.has(x.dataset.more)) x.open = true;
  }
  rest();
  return { el, open, look };
}
