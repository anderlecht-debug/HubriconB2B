// The parts kit: what a piece of the owner's own software can draw with (docs/build/BUILDER.md; lib/mcp/build_guide.js says how each is
// used). It runs inside the closed frame, before the piece's own code, and reaches nothing outside it. Text is always put in as text.
/**
 * A handler the piece gave, run for a press or a drop. Words it throws are for the person: they are said over the piece, alone, and the part goes
 * back to how it was (back). A mistake in its code is said as that, with where it is, on the screen and to software_check.
 */
const isBug = (e) => !(e instanceof Error) || [TypeError, ReferenceError, RangeError, SyntaxError].some((c) => e instanceof c) || (typeof DOMException === "function" && e instanceof DOMException);
const tell = (e) => { const x = typeof e === "string" ? new Error(e) : e; if (!isBug(x) && !x.code) x.code = "said"; Promise.reject(x); };
const guard = (fn, back = null) => async (...given) => { try { return await fn(...given); } catch (e) { back?.(); tell(e); } };
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), guard(v));
    else if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false).map((x) => { if (typeof x === "object" && !(x instanceof Node)) throw new Error(`kit: ${JSON.stringify(x).slice(0, 80)} was given where words or an element go`); return x instanceof Node ? x : String(x); }));
  return el;
};
const s = (tag, props = {}, ...kids) => { const el = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(props)) if (v != null) el.setAttribute(k, v); el.append(...kids); return el; };
const at = (el) => { const e = typeof el === "string" ? document.querySelector(el) : el; if (!(e instanceof Element)) throw new Error(`kit: there is no element ${typeof el === "string" ? el : ""} to draw in`); return e; };
/** Only as part of somebody's own press: a check pressing by itself takes the keyboard from nobody. */
const focus = (el) => { if (navigator.userActivation?.isActive !== false) el?.focus?.({ preventScroll: true }); };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const date = (iso) => new Date(`${iso}T00:00:00Z`), plus = (iso, n) => new Date(date(iso).getTime() + n * 86400000).toISOString().slice(0, 10);
const number = (n, places = null) => (n == null ? "" : Number(n).toLocaleString("en-US", places == null ? { maximumFractionDigits: 2 } : { minimumFractionDigits: places, maximumFractionDigits: places }));
const money = (n) => (n == null ? "" : `${n < 0 ? "-" : ""}$${number(Math.abs(n), Number.isInteger(n) ? 0 : 2)}`);
/** "Fri Jun 5", with the year whenever it isn't this one: the one way a day is said, here and on Today. Its spaces don't break over two lines. */
const day = (iso) => { if (!iso) return ""; if (/^\d{4}-\d\d$/.test(iso)) return `${MONTHS[+iso.slice(5) - 1].slice(0, 3)}\u00a0${iso.slice(0, 4)}`; const d = date(iso.slice(0, 10)); return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}${iso.slice(0, 4) === TODAY.slice(0, 4) ? "" : `, ${d.getUTCFullYear()}`}`.replaceAll(" ", "\u00a0"); };
/** "2:30 pm" of a time as kept; with its day before it when asked. */
const time = (at, { day: too = false } = {}) => { const m = /T(\d\d):(\d\d)/.exec(at ?? ""); return m ? `${too ? `${day(at)}, ` : ""}${+m[1] % 12 || 12}:${m[2]}\u00a0${+m[1] < 12 ? "am" : "pm"}` : ""; };
/** Hours from one time to another, whatever midnight or change of the clocks is between them. null when either isn't there. */
const hours = (from, to) => (from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 36000) / 100 : null);
const said = (v, type) => (v == null || v === "" ? "" : type === "money" ? money(v) : type === "number" ? number(v) : type === "date" ? day(v) : type === "time" ? time(v, { day: v.slice(0, 10) !== TODAY }) : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v));
const button = (label, onPress, { main = false, quiet = false, off = false } = {}) => h("button", { type: "button", class: `k-btn${main ? " is-main" : ""}${quiet ? " is-quiet" : ""}`, disabled: off, onClick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await onPress?.(e); } finally { b.disabled = off; } } }, label);
const nothing = (words) => h("p", { class: "k-none" }, words ?? "Nothing here yet.");

/** One card, on a board, a plan or a calendar. what: { title, lines: [words], tag, tone: "late" | "done" }. */
function cardOf(row, what, { onOpen, moves = null, grab = null }) {
  const w = typeof what === "string" ? { title: what } : what, tone = ["late", "done"].includes(w.tone) ? ` is-${w.tone}` : "";
  const el = h("article", { class: `k-card${tone}`, "data-key": row.key, draggable: grab ? "true" : null },
    onOpen ? h("button", { type: "button", class: "k-card-t", onClick: () => onOpen(row) }, w.title || "No name") : h("p", { class: "k-card-t" }, w.title || "No name"),
    (w.lines ?? []).filter(Boolean).map((l) => h("p", { class: "k-card-l" }, l)), w.tag ? h("p", { class: "k-tag" }, w.tag) : null, moves);
  if (grab) { el.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", row.key); e.dataTransfer.effectAllowed = "move"; el.classList.add("is-held"); grab(row); }); el.addEventListener("dragend", () => el.classList.remove("is-held")); }
  return el;
}
const takes = (el, drop) => { el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("is-over"); }); el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove("is-over"); }); el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("is-over"); drop(); }); return el; };
const pick = (label, options, value, onPick) => h("select", { class: "k-move", "aria-label": label, onChange: (e) => onPick(e.target.value, e.target) }, options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; const x = h("option", { value: v }, t); x.selected = v === value; return x; }));

/** Columns of cards, moved from one to the next by dragging or with the pick on each. */
function board(el, { rows, step, steps, card, onMove, onOpen, empty }) {
  let held = null;
  at(el).replaceChildren(h("div", { class: "k-board" }, steps.map((name) => {
    const mine = rows.filter((r) => (r[step] ?? steps[0]) === name);
    return takes(h("section", { class: "k-col" }, h("h3", { class: "k-col-h" }, name, h("span", { class: "k-n" }, mine.length)), h("div", { class: "k-col-in" },
      mine.map((r) => cardOf(r, card(r), { onOpen, grab: onMove ? (x) => { held = x; } : null, moves: onMove ? pick(`Move ${card(r)?.title ?? "this"} to`, steps, name, (to, box) => guard(onMove, () => { box.value = name; })(r, to)) : null })), mine.length ? null : h("p", { class: "k-col-0" }, empty ?? "Nothing here"))), () => { if (held && onMove && held[step] !== name) guard(onMove)(held, name); held = null; });
  })));
}
/** Rows of what does the work, days across: a truck, a press, a person. */
function plan(el, { rows, lanes, lane, day: by, from, days = 5, card, onMove, onOpen, onAdd, today = null, none = "Not planned" }) {
  let held = null; const cols = Array.from({ length: days }, (_, i) => plus(from, i)), names = lanes.map((l) => (typeof l === "string" ? { name: l } : l));
  const cell = (l, d) => takes(h("div", { class: `k-slot${d === today ? " is-today" : ""}` }, rows.filter((r) => (r[lane] ?? "") === l && r[by] === d).map((r) => cardOf(r, card(r), { onOpen, grab: onMove ? (x) => { held = x; } : null })),
    onAdd ? h("button", { type: "button", class: "k-add", "aria-label": `Add on ${l}, ${day(d)}`, onClick: () => onAdd({ lane: l, day: d }) }, "+") : null), () => { if (held && onMove) guard(onMove)(held, { lane: l, day: d }); held = null; });
  const loose = rows.filter((r) => !r[lane] || !r[by] || !names.some((l) => l.name === r[lane]));
  at(el).replaceChildren(h("div", { class: "k-plan", style: { gridTemplateColumns: `minmax(120px, 0.8fr) repeat(${days}, minmax(0, 1fr))` } }, h("div", { class: "k-plan-h" }), cols.map((d) => h("div", { class: `k-plan-h${d === today ? " is-today" : ""}` }, day(d))),
    names.map((l) => [h("div", { class: "k-lane" }, h("b", {}, l.name), l.says ? h("span", {}, l.says) : null), cols.map((d) => cell(l.name, d))])),
  loose.length ? h("section", { class: "k-loose" }, h("h3", { class: "k-col-h" }, none, h("span", { class: "k-n" }, loose.length)), h("div", { class: "k-loose-in" }, loose.map((r) => cardOf(r, card(r), { onOpen, grab: onMove ? (x) => { held = x; } : null })))) : "");
}
/** A month. */
function calendar(el, { rows, day: by, month, card, onOpen, onMove, onDay, today = null, onMonth }) {
  let held = null; const first = `${month.slice(0, 7)}-01`, start = plus(first, -date(first).getUTCDay()), next = plus(`${month.slice(0, 7)}-28`, 5).slice(0, 7), weeks = Math.ceil((date(`${next}-01`) - date(start)) / 604800000);
  at(el).replaceChildren(h("div", { class: "k-cal-h" }, h("h3", {}, `${MONTHS[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}`), onMonth ? [button("Earlier", () => onMonth(plus(first, -1).slice(0, 7))), button("Later", () => onMonth(next))] : null),
    h("div", { class: "k-cal" }, DAYS.map((d) => h("div", { class: "k-plan-h" }, d)), Array.from({ length: weeks * 7 }, (_, i) => { const d = plus(start, i); return takes(h("div", { class: `k-slot${d.slice(0, 7) === first.slice(0, 7) ? "" : " is-out"}${d === today ? " is-today" : ""}` },
      onDay ? h("button", { type: "button", class: "k-date", "aria-label": day(d), onClick: () => onDay(d) }, +d.slice(8)) : h("span", { class: "k-date" }, +d.slice(8)), rows.filter((r) => r[by] === d).map((r) => cardOf(r, card(r), { onOpen, grab: onMove ? (x) => { held = x; } : null }))), () => { if (held && onMove) guard(onMove)(held, d); held = null; }); })));
}
/** Rows and columns. columns: [{ name, of: "property" or (row) => value, type }]. Pressing a heading sorts by it. */
function table(el, { rows, columns, onOpen, empty, most = 200 }) {
  const box = at(el); let by = null, down = false, shown = most;
  const val = (r, c) => (typeof c.of === "function" ? c.of(r) : r[c.of]), num = (c) => ["money", "number"].includes(c.type);
  const draw = () => {
    if (!rows.length) return box.replaceChildren(nothing(empty));
    const list = by == null ? rows : [...rows].sort((a, b) => { const [x, y] = [val(a, columns[by]), val(b, columns[by])]; if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1; const c = typeof x === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true }); return down ? -c : c; });
    box.replaceChildren(h("div", { class: "k-table" }, h("table", {}, h("thead", {}, h("tr", {}, columns.map((c, i) => h("th", { class: num(c) ? "is-num" : null, "aria-sort": by === i ? (down ? "descending" : "ascending") : null }, h("button", { type: "button", onClick: () => { down = by === i ? !down : num(c); by = i; draw(); } }, c.name))))),
      h("tbody", {}, list.slice(0, shown).map((r) => { const tr = h("tr", { "data-key": r.key, class: onOpen ? "is-press" : null }, columns.map((c, i) => { const v = val(r, c), in_ = v instanceof Node ? v : said(v, c.type); return h("td", { class: num(c) ? "is-num" : null }, i === 0 && onOpen ? h("button", { type: "button", class: "k-row", onClick: (e) => { e.stopPropagation(); onOpen(r); } }, in_ || "No name") : in_); })); if (onOpen) tr.addEventListener("click", (e) => { if (!e.target.closest("button, a, input, select")) guard(onOpen)(r); }); return tr; })))),
    rows.length > shown ? h("p", { class: "k-more" }, `Showing ${number(shown)} of ${number(rows.length)}. `, button("Show more", () => { shown += most; draw(); })) : "");
  };
  draw();
}
/** Boxes to fill in. fields: [{ id, label, type: "text" | "long" | "number" | "money" | "date" | "time" | "yes/no" | "pick", choices, options, value, required, hint }]. onSave gets { id: value }. */
function form(el, { fields, save = "Save", onSave, onCancel, onRemove, remove = "Remove" }) {
  const box = at(el), wrong = h("p", { class: "k-wrong", role: "alert" }), boxes = new Map();   // by id here: a form's own list has names of its own, such as item
  const input = (f) => {
    const id = `f-${f.id}-${Math.random().toString(36).slice(2, 7)}`, common = { id, name: f.id, required: Boolean(f.required) };
    let i;
    if (f.choices) i = h("select", common, f.required && f.value != null ? null : h("option", { value: "" }, f.required ? "Pick one" : "None"), f.choices.map((c) => { const [v, t] = Array.isArray(c) ? c : [c, c], o = h("option", { value: v }, t); o.selected = v === f.value; return o; }));
    else if (f.type === "long") i = h("textarea", { ...common, rows: 3, value: f.value ?? "" });
    else if (f.type === "yes/no") { i = h("input", { ...common, type: "checkbox", required: false }); i.checked = f.value === true; }
    else i = h("input", { ...common, type: f.type === "date" ? "date" : f.type === "time" ? "datetime-local" : "text", inputmode: ["number", "money"].includes(f.type) ? "decimal" : null, value: f.type === "time" ? (f.value ?? "").slice(0, 16) : f.value ?? "", list: f.options ? `${id}-l` : null, autocomplete: "off" });
    boxes.set(f.id, i);
    return h("div", { class: `k-field${f.type === "yes/no" ? " is-check" : ""}` }, h("label", { for: id }, f.label), i, f.options ? h("datalist", { id: `${id}-l` }, f.options.slice(0, 2000).map((o) => h("option", { value: o }))) : null, f.hint ? h("p", { class: "k-hint" }, f.hint) : null);
  };
  const go = h("button", { type: "submit", class: "k-btn is-main" }, save), el2 = h("form", { class: "k-form", novalidate: true, onSubmit: async (e) => {
    e.preventDefault(); wrong.textContent = "";
    const out = {};
    for (const f of fields) { const i = boxes.get(f.id); if (f.type === "yes/no") { out[f.id] = i.checked; continue; } const v = i.value.trim(); if (i.validity.badInput || (f.required && !v)) { wrong.textContent = i.validity.badInput ? `${f.label} isn't a ${f.type === "time" ? "day and a time" : "day"}.` : `${f.label} is needed.`; focus(i); return; } if (["number", "money"].includes(f.type) && v) { const n = Number(v.replace(/[$,\s]/g, "")); if (!Number.isFinite(n)) { wrong.textContent = `${f.label} is a number.`; focus(i); return; } out[f.id] = n; } else out[f.id] = f.type === "time" && v && v === f.value?.slice(0, 16) ? f.value : v || null; }
    go.disabled = true;
    try { await onSave(out); } catch (err) { const bug = isBug(err) && typeof err !== "string"; wrong.textContent = bug ? "Something in this went wrong, so it may not have been kept." : err.message ?? err; if (bug) tell(err); } finally { go.disabled = false; }
  } }, fields.map(input), h("div", { class: "k-form-end" }, wrong, h("div", { class: "k-acts" }, go, onCancel ? button("Cancel", onCancel) : box.closest(".k-side") ? button("Cancel", () => box.closest(".k-side").querySelector("[data-close]").click()) : null, onRemove ? button(remove, onRemove, { quiet: true }) : null)));
  box.replaceChildren(el2);
  return el2;
}
/** Bars, or a line over time. rows: [{ x, y }] by the names given in x and y. */
function chart(el, { rows, x, y, type = "bar", unit = "", says }) {
  const box = at(el), data = rows.filter((r) => typeof r[y] === "number"), show = (v) => (unit === "$" ? money(v) : `${number(v)}${unit ? ` ${unit}` : ""}`), name = (v) => (/^\d{4}-\d\d(-\d\d)?$/.test(v) ? day(v) : String(v ?? "Not said"));
  if (!data.length) return box.replaceChildren(nothing("Nothing to draw yet."));
  if (type === "bar") { const top = Math.max(...data.map((r) => Math.abs(r[y])), 1e-9); return box.replaceChildren(h("div", { class: "k-bars", role: "img", "aria-label": says ?? `${data.length} bars, the longest ${show(top)}` }, data.map((r) => h("div", { class: "k-bar" }, h("span", { class: "k-bar-n" }, name(r[x])), h("span", { class: "k-bar-t" }, h("i", { style: { width: `${Math.max(0.5, Math.abs(r[y]) / top * 100)}%` } })), h("span", { class: "k-bar-v" }, show(r[y])))))); }
  // round steps on the side, no more of them than read easily
  const hi0 = Math.max(...data.map((r) => r[y]), 0), lo0 = Math.min(...data.map((r) => r[y]), 0), raw = ((hi0 - lo0) || 1) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) ?? raw;
  const lo = Math.floor(lo0 / step) * step, hi = Math.ceil(hi0 / step) * step, marks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step), H = 240, L = 78, B = 26;
  const label = (t, xx, yy, a) => { const e = s("text", { x: xx, y: yy, "text-anchor": a, class: "k-axis" }); e.textContent = t; return e; };
  const draw = () => {
    const W = Math.max(280, box.clientWidth || 720), X = (i) => L + (data.length === 1 ? 0 : (i / (data.length - 1)) * (W - L - 12)), Y = (v) => 10 + (1 - (v - lo) / ((hi - lo) || 1)) * (H - B - 14);
    box.replaceChildren(h("div", { class: "k-line" }, s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": says ?? `From ${show(data[0][y])} to ${show(data.at(-1)[y])}, ${data.length} points` }, ...marks.flatMap((v) => [s("line", { x1: L, x2: W - 12, y1: Y(v), y2: Y(v), class: "k-grid" }), label(show(Math.round(v * 1e6) / 1e6), L - 10, Y(v) + 4, "end")]), s("polyline", { points: data.map((r, i) => `${X(i)},${Y(r[y])}`).join(" "), class: "k-path" }), ...data.map((r, i) => { const t = s("title", {}); t.textContent = `${name(r[x])}: ${show(r[y])}`; return s("circle", { cx: X(i), cy: Y(r[y]), r: data.length > 40 ? 2 : 3.5, class: "k-dot" }, t); }), label(name(data[0][x]), L, H - 6, "start"), data.length > 1 ? label(name(data.at(-1)[x]), W - 12, H - 6, "end") : "")));
  };
  draw();
  let at0 = box.clientWidth; box._k?.disconnect(); box._k = new ResizeObserver(() => { if (Math.abs(box.clientWidth - at0) > 8) { at0 = box.clientWidth; draw(); } }); box._k.observe(box);
}
const shut = (el, back, done) => { el.remove(); removeEventListener("keydown", back); done?.(); };
/** A sheet at the side. fill(el) draws in it, or body: [nodes]. -> { close, el } */
function open({ title, body, fill, onClose }) {
  document.querySelector(".k-side")?.remove();
  const inside = h("div", { class: "k-side-in" }), was = document.activeElement, el = h("aside", { class: "k-side", role: "dialog", "aria-label": title }, h("header", {}, h("h2", {}, title), h("button", { type: "button", class: "k-btn is-quiet", "data-close": true, onClick: () => close() }, "Close")), inside);
  const back = (e) => { if (e.key === "Escape") close(); }, close = () => { if (el.isConnected) shut(el, back, () => { focus(was); if (onClose) guard(onClose)(); }); };
  document.body.append(el); addEventListener("keydown", back);
  if (fill) fill(inside); else inside.append(...[body].flat().filter((x) => x != null));
  focus(inside.querySelector("input, select, textarea") ?? el.querySelector("button"));
  return { close, el: inside };
}
/** A yes or no before something that matters. -> true or false */
const ask = (question, { yes = "Yes", no = "Cancel" } = {}) => new Promise((r) => {
  const el = h("div", { class: "k-ask" }, h("div", { role: "alertdialog", "aria-label": question }, h("p", {}, question), h("div", { class: "k-acts" }, button(yes, () => end(true), { main: true }), no ? button(no, () => end(false)) : null))), back = (e) => { if (e.key === "Escape") end(false); };
  const end = (v) => { if (el.isConnected) shut(el, back); r(v); };
  document.body.append(el); addEventListener("keydown", back); focus(el.querySelector("button"));
});
/** Something to know, with one button: true once it is read. */
const notice = (words, { ok = "OK" } = {}) => ask(words, { yes: ok, no: null });
/** Who changed what, as hub.history gives it: a line for each, newest first. */
const history = (el, list, { empty = "Nothing has changed yet.", names = false } = {}) => at(el).replaceChildren(list.length ? h("ol", { class: "k-hist" }, list.map((x) => {
  const did = { added: "added it", removed: "took it out", signed: `signed it: ${String(x.sign ?? "").replaceAll("_", " ")}`, unsigned: `took off the sign-off: ${String(x.sign ?? "").replaceAll("_", " ")}`, changed: "changed it" }[x.did];
  return h("li", {}, h("p", {}, h("b", {}, x.by ?? "Somebody"), ` ${did}${names ? `, ${x.title}` : ""}${x.undo ? " (an undo)" : ""}`, h("span", {}, time(x.at, { day: true }))), x.what.map((c) => h("p", { class: "k-hist-w" }, `${String(c.name).replace(/^./, (x) => x.toUpperCase())}: ${said(c.was, c.type) || "empty"} to ${said(c.now, c.type) || "empty"}`)));
})) : nothing(empty));
/** Tabs across the top. tabs: names, or { id, name }. onPick(name or id). */
const tabs = (el, { tabs: names, on, onPick }) => at(el).replaceChildren(h("div", { class: "k-tabs", role: "tablist" }, names.map((t) => (typeof t === "object" ? t : { id: t, name: t })).map(({ id, name }) => h("button", { type: "button", role: "tab", "aria-selected": String(id === on), onClick: () => onPick(id) }, name))));
/** The big figures over a screen: [{ says, value, type }], each with what it was worked out from. */
const figures = (el, list) => at(el).replaceChildren(h("dl", { class: "k-figs" }, list.map((f) => h("div", {}, h("dt", {}, f.says), h("dd", {}, said(f.value, f.type) || "Not said"), f.from ? h("p", {}, f.from) : null))));

Object.defineProperty(window, "kit", { value: Object.freeze({ h, board, plan, calendar, table, form, chart, open, ask, notice, history, tabs, figures, button, money, number, day, time, hours, plus, nothing }), writable: false, configurable: false });
