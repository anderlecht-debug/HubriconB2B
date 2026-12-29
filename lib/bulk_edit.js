/**
 * Many edits at once: every customer, item or supplier in one sheet with a box for what the files cannot say, saved
 * together (docs/build/ONTOLOGY.md, "Many edits at once"). A list like "machine shops not buying inserts" needs to
 * know which customers are machine shops; one page and one form each is an afternoon, one sheet is minutes.
 *
 *   sheetParams(sp, kind)                 the sheet asked for: { sheet: { blank, from } } or {}
 *   sheetRows(ont, kind, blank)           every row of one view of it, for the screen and for its file (lib/get_out.js)
 *   sheetScreen(ont, kind, sheet, href, out)   its HTML, out the buttons above it; assets/owner-sheet.js counts, fills the ticked rows and saves
 *   fillParts(ont, kind, properties)      the pieces a table with boxes is drawn from, here and in a built tool's own
 *                                         table (lib/tool_page.js): { tickAll, tick(x), box(x, property), around(html) },
 *                                         x a thing of the map, or a tool's row with the thing's key
 *   changesAnswer(inputs, asked, { day, who }) asked: { kind, changes: [{ key, property, value, was }] }. All or nothing:
 *                                         { setup, log, said, undo } (undo's was: what each box shows now) where every change holds, or { say, wrong } with
 *                                         what is wrong with each one and nothing kept. again: the same number typed a second
 *                                         time, where the files say otherwise; once: that second time taken back
 *   keepEdits(edits, more)                the edits kept with more after them, or null when there is no room
 *
 * Each change goes through the one check every edit does (lib/ontology.js checkAction). `was` is what the box showed:
 * a value changed since, on another screen, is never written over unseen. An emptied box takes back what the owner
 * set, so the file's own value shows again; undo is the same kind of change, the other way (exact: spelled as it was). Pure: no clock, no
 * storage, no network.
 */
import { applyAction, ASK_BOX, checkAction, fold, MAX_EDITS, propertiesOf, SHEETS, THINGS } from "./ontology.js";
import { propSaid } from "./tool.js";
import { wordFor } from "./owner_words.js";
import { kindTile } from "./icons.js";
import { toolBar } from "./tool_page.js";

/** Rows on one screen of the sheet, and changes in one save. */
export const SHEET_ROWS = 100;
export const MAX_CHANGES = MAX_EDITS;
export { SHEETS };
/** Beside each name, what helps the owner place it. */
const BESIDE = { customer: ["last_order", "spend_usd"], item: ["code", "sales_usd"], supplier: ["items", "spend_usd"] };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const text = (v) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** A field inside a sentence ("No payment terms: 4"): a word that is itself a phrase has a plain name there. */
const NOUN = { lead_days: "arrival time", box_of: "box size", bill_days: "bill delay" };
const said = (kind, p) => { const w = NOUN[p] ?? wordFor(kind, p); return w ? w.charAt(0).toLowerCase() + w.slice(1) : propSaid(p); };
const n = (x) => x.toLocaleString("en-US");
const count = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;

export function sheetParams(sp, kind) {
  const s = sp.get("sheet");
  if (!s || !Object.hasOwn(SHEETS, kind ?? "")) return {};
  const from = Number(sp.get("from"));
  return { sheet: { blank: SHEETS[kind].includes(s) ? s : null, from: Number.isInteger(from) && from > 0 ? Math.min(from, 1e6) : 0 } };
}

/** The values already in use for a property, the commonest first, so one kind of business is not typed three ways. */
function inUse(ont, kind, p) {
  if (propertiesOf(kind)[p].type !== "text") return [];
  const by = new Map();
  for (const x of ont.things(kind)) if (x[p]) { const k = fold(x[p]), e = by.get(k) ?? by.set(k, { v: x[p], n: 0 }).get(k); e.n += 1; }
  if (p === "supplier") for (const s of ont.things("supplier")) if (!by.has(fold(s.supplier))) by.set(fold(s.supplier), { v: s.supplier, n: 0 });
  return [...by.values()].sort((a, b) => b.n - a.n || (a.v < b.v ? -1 : 1)).slice(0, 200).map((e) => e.v);
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const beside = (v, f) => (v == null || v === "" ? "" : f.type === "date" ? `${MONTH[+v.slice(5, 7) - 1]} ${+v.slice(8, 10)}, ${v.slice(0, 4)}` : f.unit === "$" ? `$${Math.round(v).toLocaleString("en-US")}` : typeof v === "number" ? n(v) : String(v));

export function fillParts(ont, kind, sets) {
  const pf = propertiesOf(kind), words = sets.filter((p) => pf[p].type === "text");
  const thing = (x) => (x._key ? x : ont.get(kind, x.key));
  return {
    tickAll: '<th scope="col" class="bs-tick"><input type="checkbox" data-tick-all aria-label="Tick every one on this screen"></th>',
    tick: (x) => `<td class="bs-tick"><input type="checkbox" data-tick aria-label="${esc(`Tick ${thing(x)._title}`)}"></td>`,
    // asked: what is set is asked about once more, so the box is empty and the same number can be typed again
    box(at, p, asked = false) {
      const x = thing(at), v = text(x[p]), mine = x._edited && p in x._edited;
      if (!ont.editable(kind).includes(p)) return `<td>${esc(v)}</td>`;
      return `<td><input class="bs-in" data-key="${esc(x._key)}" data-prop="${esc(p)}" data-was="${esc(v)}" value="${esc(asked ? "" : v)}"${asked ? " data-again" : ""} aria-label="${esc(`${cap(propSaid(p))} of ${x._title}`)}" autocomplete="off"`
        + `${pf[p].type === "number" ? ' inputmode="decimal" maxlength="20"' : ` list="bs-${esc(p)}" maxlength="120"`}${mine ? ` title="${x._ai?.includes(p) ? "Your AI set this, with your yes," : "You set this"}${x._edited[p] ? ` on ${esc(x._edited[p])}` : ""}. Empty it to take it back."` : ""}></td>`;
    },
    around: (html, one = false) => `<div class="bs" data-sheet="${esc(kind)}"><form class="bs-bar" data-fill${one ? " hidden" : ""}><label>On the ticked ones, set <select name="prop">${sets.map((p) => `<option value="${esc(p)}"${words.includes(p) ? ` data-list="bs-${esc(p)}"` : ""}>${esc(said(kind, p))}</option>`).join("")}</select></label><label>to <input name="value" maxlength="120" autocomplete="off"></label><button type="submit" class="ws-btn">Fill in</button></form>`
      + html + words.map((p) => `<datalist id="bs-${esc(p)}">${inUse(ont, kind, p).map((v) => `<option value="${esc(v)}"></option>`).join("")}</datalist>`).join("")
      + `<div class="bs-save"><button type="button" class="ws-btn ws-btn-1" data-save disabled>Save</button><button type="button" class="ws-btn" data-forget hidden>Drop these changes</button><button type="button" class="ws-btn" data-undo hidden>Put them back</button><p class="ow-note" role="status" aria-live="polite" data-sheet-said></p><ul class="bs-away" data-away hidden></ul></div></div>`,
  };
}

/** What one view of the sheet holds: what names a row, what stands beside it, what is filled in, and every row in order. */
export function sheetRows(ont, kind, blank = null) {
  const pf = propertiesOf(kind), cols = (BESIDE[kind] ?? []).filter((c) => pf[c] && !ont.hides?.(kind, c));
  const all = [...ont.things(kind)].sort((a, b) => (Number(b.spend_usd ?? b.sales_usd) || 0) - (Number(a.spend_usd ?? a.sales_usd) || 0));
  const empty = (p) => all.filter((x) => text(x[p]) === "");
  return { name: Object.keys(pf)[0], cols, sets: SHEETS[kind].filter((p) => ont.editable(kind).includes(p)), all, empty, shown: blank ? empty(blank) : all };
}

export function sheetScreen(ont, kind, { blank = null, from = 0 } = {}, href = () => "#", out = "") {
  const def = THINGS[kind], pf = propertiesOf(kind), { name, cols, sets, all, empty, shown } = sheetRows(ont, kind, blank), many = def.plural.toLowerCase();
  const start = from < shown.length ? from : 0, page = shown.slice(start, start + SHEET_ROWS);
  const link = (label, params, here) => `<a class="ws-btn" href="${esc(href({ thing: kind, ...params }))}"${here ? ' aria-current="true"' : ""}>${esc(label)}</a>`;
  const views = [link(`All ${n(all.length)}`, { sheet: 1 }, !blank), ...sets.map((p) => link(`No ${said(kind, p)}: ${n(empty(p).length)}`, { sheet: p }, blank === p))].join("");
  const fill = fillParts(ont, kind, sets);
  const rows = page.map((x) => `<tr>${fill.tick(x)}<th scope="row"><a href="${esc(href({ thing: kind, key: x._key }))}">${esc(x[name])}</a></th>`
    + `${cols.map((c) => `<td class="bs-beside${pf[c].type === "number" ? " ws-num" : ""}">${esc(beside(x[c], pf[c]))}</td>`).join("")}${sets.map((p) => fill.box(x, p)).join("")}</tr>`).join("");
  const at = blank ? { sheet: blank } : { sheet: 1 };
  const pages = shown.length > SHEET_ROWS ? `<p class="bs-pages">${start ? link("Back", { ...at, from: Math.max(0, start - SHEET_ROWS) || null }) : ""}<span>${n(start + 1)} to ${n(start + page.length)} of ${n(shown.length)}</span>${start + SHEET_ROWS < shown.length ? link("Next", { ...at, from: start + SHEET_ROWS }) : ""}</p>` : "";
  const table = page.length ? `<div class="ws-scroll bs-scroll"><table class="ws-table bs-table"><thead><tr>${fill.tickAll}<th scope="col">${esc(def.name)}</th>${cols.map((c) => `<th scope="col" class="bs-beside${pf[c].type === "number" ? " ws-num" : ""}">${esc(wordFor(kind, c) ?? cap(propSaid(c)))}</th>`).join("")}${sets.map((p) => `<th scope="col" title="${esc(cap(pf[p].means))}">${esc(wordFor(kind, p) ?? cap(propSaid(p)))}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`
    : `<p class="ws-empty">${blank ? `Every one of your ${esc(many)} has its ${esc(said(kind, blank))} filled in.` : `No ${esc(many)} yet.`}</p>`;
  return `<p class="om-back"><a href="${esc(href({ thing: kind }))}">← ${esc(def.plural)}</a></p>`
    + toolBar({ tile: kindTile(kind), name: `Fill in your ${many}`, says: "What your files don't say. Type in any box, or tick several and fill them together. Nothing changes until you save, and it stays in Hubris.", acts: out })
    + `<div class="bs-bar">${views}</div>` + fill.around(`<section class="ws-card">${table}</section>${pages}`);
}

/** A number as people type one: 45, $45, 1,200.50, 45 days. Anything else is asked again, never guessed at ("30 60", "1,5"). */
const NUMBER = /^\$?\s*(\d+|\d{1,3}(?:,\d{3})+)(\.\d+)?(?:\s*days?)?$/i;

/** The edits with more after them. Past the most kept, only ones a later edit replaced are dropped; null: no room. */
export function keepEdits(edits, more) {
  const all = [...(Array.isArray(edits) ? edits : []), ...more];
  if (all.length <= MAX_EDITS) return all;
  const last = new Map(all.map((e, i) => [JSON.stringify([e?.kind, fold(e?.key), e?.property]), i]));
  const live = all.filter((e, i) => last.get(JSON.stringify([e?.kind, fold(e?.key), e?.property])) === i);
  return live.length <= MAX_EDITS ? live : null;
}
export const NO_ROOM = `Hubris keeps ${n(MAX_EDITS)} of your own values, and that is all of them. Write to us to keep more.`;

export function changesAnswer(inputs, asked, { day = null, who = "owner", ontology } = {}) {
  const kind = text(asked?.kind), list = Array.isArray(asked?.changes) ? asked.changes : [];
  if (!Object.hasOwn(SHEETS, kind)) return { say: "Those can't be filled in here." };
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { say: "Send your invoices first." };
  if (!list.length) return { say: "Nothing to save: no box was changed." };
  if (list.length > MAX_CHANGES) return { say: `That is ${n(list.length)} changes. Save up to ${n(MAX_CHANGES)} at a time.` };
  const ont = ontology(inputs), def = THINGS[kind], setup = inputs.setup ?? {};
  const wrong = [], seen = new Set(), found = [], twice = new Set(), unsure = new Set();
  for (const c of list) {
    const property = text(c?.property), key = text(c?.key).slice(0, 300), value = text(c?.value).trim();
    const no = (say) => wrong.push({ key, property, say });
    if (!SHEETS[kind].includes(property)) { no("That can't be filled in here."); continue; }
    // emptied or filled in alike
    if (!ont.editable(kind).includes(property)) { no(property === "box_of" ? ASK_BOX : "That isn't yours to fill in."); continue; }
    const x = ont.get(kind, key);
    if (!x) { no(`No ${def.name.toLowerCase()} by that name any more.`); continue; }
    const id = JSON.stringify([x._key, property]);
    if (seen.has(id)) { no("This one is in the list twice."); continue; }
    seen.add(id);
    const now = text(x[property]);
    if (text(c?.was) !== now) { no(`This has changed since: it is ${now ? `"${now}"` : "empty"} now.`); continue; }
    // taking back a second yes leaves the first one standing
    if (c?.once === true && value === now) { unsure.add(id); continue; }
    if (c?.again === true) twice.add(id);
    found.push({ x, key, property, value, now, no });
  }
  // a value typed in other capitals takes the spelling already in use on the ones not being changed here
  const spelled = Object.fromEntries(SHEETS[kind].map((p) => {
    const by = new Map();
    if (propertiesOf(kind)[p].type === "text") for (const x of ont.things(kind)) if (x[p] && !seen.has(JSON.stringify([x._key, p])) && !by.has(fold(x[p]))) by.set(fold(x[p]), x[p]);
    return [p, by];
  }));
  const respell = (p, v) => (asked.exact === true ? v : spelled[p].get(fold(v)) ?? v);
  const more = [], gone = new Set(), changes = [];
  for (const { x, property, value, now, no } of found) {
    const mine = Boolean(x._edited && property in x._edited);
    if (!value) {
      if (!now) continue;
      if (!mine) { no("This comes from your files, so it can be changed but not emptied."); continue; }
      gone.add(JSON.stringify([kind, x._key, property]));
      changes.push({ key: x._key, title: x._title, property, from: now, to: "", mine });
      continue;
    }
    const num = propertiesOf(kind)[property].type === "number" ? NUMBER.exec(value) : null;
    if (propertiesOf(kind)[property].type === "number" && !num) { no("This is a number, such as 30."); continue; }
    const c = checkAction("edit", { kind, key: x._key }, { property, value: num ? num[1].replace(/,/g, "") + (num[2] ?? "") : respell(property, value) }, ont, { who });
    if (c.say) { no(c.say); continue; }
    const to = c.action.args.value;
    // the same number typed again where the files say otherwise: it stands, and is not asked about any more
    const again = text(to) === now && mine && twice.has(JSON.stringify([x._key, property]));
    if (text(to) === now && !again) continue;
    more.push({ ...applyAction(c.action, { day }).edit, ...(again ? { again: true } : {}) });
    changes.push({ key: x._key, title: x._title, property, from: now, to: text(to), mine, ...(again ? { again } : {}) });
  }
  if (wrong.length) return { say: `Nothing is saved yet. ${wrong.length === 1 ? "One box needs" : `${n(wrong.length)} boxes need`} a look.`, wrong };
  if (!changes.length && !unsure.size) return { say: "Nothing to save: every box says what it said before.", same: true };
  const left = (Array.isArray(setup.edits) ? setup.edits : []).filter((e) => !gone.has(JSON.stringify([e?.kind, fold(e?.key), e?.property])) && !(e?.again && unsure.has(JSON.stringify([fold(e?.key), e?.property]))));
  const edits = keepEdits(left, more);
  if (!edits) return { say: NO_ROOM };
  // an emptied box shows the file's own value again, which is what it is put back from
  if (gone.size) { const o = ontology({ ...inputs, setup: { ...setup, edits } }); for (const c of changes) if (!c.to) c.to = text(o.get(kind, c.key)?.[c.property]); }
  const things = new Set(changes.map((c) => c.key)).size;
  return {
    setup: { ...setup, edits },
    log: { what: "edits_kept", detail: { kind, who, day, changes: changes.map(({ mine, ...c }) => c) } },
    // the other way: what the owner had set before, or an emptied box where the file's own value was
    undo: { kind, exact: true, changes: changes.map((c) => ({ key: c.key, property: c.property, value: c.mine ? c.from : "", was: c.to, ...(c.again ? { once: true } : {}) })) },
    said: `Saved: ${count(changes.length, "change")} on ${count(things, def.name.toLowerCase(), def.plural.toLowerCase())}.`,
  };
}
