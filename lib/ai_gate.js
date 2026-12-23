/**
 * The one place every word an owner's own AI wrote passes on its way out (docs/build/TOGETHER.md). A screen, an answer, a push,
 * an email, a spreadsheet and the connector's own replies all go through here, so a word of the AI's that nobody marked
 * where it was written out still comes out in quotes. Leaving one bare takes going round this file.
 *
 *   heardFrom(store)            { store, heard }: the same store, and what was read from it, so what is marked is known from what was read
 *   aiPhrases(heard)            the words only their AI wrote, as text, and { yours } for a longer one of the owner's that holds one of them: not a word the owner uses too, nor one of ours or of their files
 *   drawn(html, phrases)        a screen with each of them in quotes where it isn't in quotes or under our mark already: in what is
 *                               read, and in what is read aloud. An address, a hidden value and a paper for a customer stay as they are:
 *                               over such a paper, the owner is told which words on it are their AI's; a box with the AI's words says so
 *   freeWords(action, args)     what an action was given in the giver's own words: not a date, a choice, or a thing's own name
 *   asked(tool, args)           what an assistant wrote in one call of the connector's, as something heard
 *   said(text, phrases)         a sentence the same way
 *   out(body, phrases)          an answer of the app's: every sentence and screen in it, and the words themselves for what the browser draws
 *
 * A word is known by what it says, never judged. One plain word ("Late") is also a word of ours: it is quoted where it stands alone, or as
 * the AI wrote it with its capital inside a sentence; everything longer, wherever it stands. Pure. The browser loads this file.
 */
import { wordsIn } from "./ai_words.js";
import { BY_AI } from "./icons.js";
import { ACTIONS, THINGS } from "./ontology.js";
import { propSaid } from "./tool.js";
import { aiWordsOf } from "./worked_out.js";

const objects = (x) => (Array.isArray(x) ? x.filter((y) => y && typeof y === "object") : []);
const key = (s) => String(s).replace(/\s+/g, " ").trim().toLowerCase();
const texts = (x) => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(texts) : []);

/** What was read from the store for one answer, kept beside it. */
const READS = ["inputs", "proposals", "drafts", "logged", "recent"];
export function heardFrom(store) {
  const heard = [];
  return { heard, store: new Proxy(store, { get(it, k) {
    const f = it[k];
    if (typeof f !== "function") return f;
    return READS.includes(k) ? (...a) => { const r = f.apply(it, a); return r?.then ? r.then((v) => { heard.push([k, v]); return v; }) : r; } : f.bind(it);
  } }) };
}

// ── whose words ──
/** A list's words, the AI's and the owner's: its marks say which (lib/worked_out.js). */
function ofList(own, { ai, mine }) {
  const made = aiWordsOf(own);
  for (const w of wordsIn(own)) (made(w.is, w.words) ? ai : mine).push(w.words);
}
function ofRow(row, { ai, mine }) {
  const said = Array.isArray(row?.ai_words) ? row.ai_words : [];
  for (const [k, v] of Object.entries(row ?? {})) if (typeof v === "string" && k !== "ai_words") (said.includes(v) ? ai : mine).push(v);
}
export function freeWords(action, args) {
  const takes = Object.hasOwn(ACTIONS, action ?? "") ? ACTIONS[action].inputs : {};
  return Object.entries(takes).filter(([k, x]) => x.type === "text" && !x.choices && !x.thing && k !== "property" && typeof args?.[k] === "string" && args[k].trim()).map(([k]) => args[k]);
}
export function asked(tool, args) {
  if (tool === "propose") return [["proposals", [{ change: args }]]];
  if (tool === "try_list" || tool === "keep_list") return [["proposals", [{ change: { action: "keep_list", args } }]]];
  return tool === "draft" ? [["drafts", [{ draft: args }]]] : tool === "ask_for_a_part" ? [["drafts", [{ draft: { words: args?.words, asked: args?.tried } }]]] : [];
}
const CHANGE_LISTS = new Set(["keep_list", "drop_list"]);
function ofChange(c, to) {
  if (c?.action === "keep_list") ofList({ ...c.args, proposed: "ai:" }, to);
  else if (!CHANGE_LISTS.has(c?.action)) to.ai.push(...freeWords(c?.action, c?.args));
  if (typeof c?.why === "string") to.ai.push(c.why);
}
function ofInputs(inputs, to) {
  const setup = inputs?.setup ?? {};
  for (const o of objects(inputs?.own)) for (const x of [o, ...objects(o.versions)]) ofList(x, to);
  for (const x of objects(setup.turned_off)) ofList(x.own, to);
  for (const rows of Object.values(setup.entered ?? {})) for (const r of objects(rows)) ofRow(r, to);
  for (const outs of Object.values(setup.taken_out ?? {})) for (const o of objects(outs)) ofRow(o.row, to);
  for (const e of objects(setup.edits)) ofRow({ value: e.value, ai_words: e.ai_words }, to);
  to.ai.push(...objects(setup.ai_answers).filter((a) => a.what === "keep_list").map((a) => a.name));
  to.mine.push(...objects(setup.gaps).map((g) => g.words), ...texts(setup.discovery), ...texts(setup.memory), ...objects(setup.pages).map((p) => p.name));
}
/** Every word of ours the map goes by: its kinds, their columns and their choices. */
const OURS = new Set(Object.entries(THINGS).flatMap(([k, d]) => [k, d.name, d.plural, ...Object.keys(d.fields ?? {}), ...Object.keys(d.fields ?? {}).map(propSaid), ...Object.values(d.choices ?? {}).flat()]).concat("today", "build", "settings", "your business", "every day").filter((x) => typeof x === "string").map(key));
const FILES = ["rows", "bills", "pos", "sheet", "owed"], NAMES = ["who", "what", "code", "supplier", "kind", "category", "maker"];

export function aiPhrases(heard) {
  const to = { ai: [], mine: [] }, files = new Set();
  for (const [k, v] of heard ?? []) {
    if (k === "inputs") { ofInputs(v, to); files.clear(); for (const f of FILES) if (Array.isArray(v?.[f])) files.add(v[f]); }
    if (k === "proposals") for (const p of objects(v)) ofChange(p.change, to);
    if (k === "drafts") for (const d of objects(v)) to.ai.push(...[d.draft?.words, d.draft?.asked].filter((x) => typeof x === "string"));
    if (k === "logged" || k === "recent") for (const l of objects(v)) { if (l.detail?.own) ofList(l.detail.own, to); if (l.detail?.proposed_by === "assistant") to.ai.push(...freeWords(l.detail.action, l.detail.args)); }
  }
  const ai = new Map(to.ai.map((w) => [key(w), w.replace(/\s+/g, " ").trim()]));
  for (const k of ai.keys()) if (k.length < 3 || OURS.has(k) || !/\p{L}/u.test(k) || /^\d{4}-\d\d-\d\d$/.test(k)) ai.delete(k);
  if (!ai.size) return [];
  // a word their files hold is theirs, whoever wrote it beside
  const theirs = new Set(to.mine.filter((w) => typeof w === "string"));
  for (const rows of files) for (const r of rows) for (const n of NAMES) if (typeof r?.[n] === "string") theirs.add(r[n]);
  for (const w of theirs) ai.delete(key(w));
  // and a longer name of theirs with one of the AI's inside it ("Late payers, my way") is left whole
  const words = [...ai.keys()], around = [...theirs].filter((w) => { const k = key(w); return words.some((x) => k.length > x.length && k.includes(x)); });
  return [...[...ai.values()].sort((a, b) => b.length - a.length), ...around.map((yours) => ({ yours: yours.replace(/\s+/g, " ").trim() }))];
}

// ── marking them ──
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const one = (w) => /^[\p{L}\p{N}'-]+$/u.test(w);
const re = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
/** Cut short with three dots, a long name is known by how it begins. */
const CUT = 14;
/** The phrases that are in this text at all, and where they begin: looked for once, plainly, so a long screen costs next to nothing. */
function hits(text, phrases, html) {
  const low = text.toLowerCase(), at = [], here = [];
  for (const w of phrases) {
    if (typeof w !== "string") { if (here.length && low.includes((html ? esc(w.yours) : w.yours).toLowerCase())) here.push(w); continue; }
    const head = (html ? esc(w) : w).toLowerCase().slice(0, CUT);
    let i = low.indexOf(head);
    if (i < 0) continue;
    here.push(w);
    for (; i >= 0; i = low.indexOf(head, i + 1)) at.push(i);
  }
  return { here, at: at.sort((a, b) => a - b) };
}
function finder(found, html) {
  const phrases = found.filter((w) => typeof w === "string"), yours = found.filter((w) => typeof w !== "string").map((w) => w.yours);
  const f = html ? (w) => re(esc(w)) : re, short = phrases.filter(one), cuts = phrases.filter((w) => w.length > CUT).map((w) => `${f(w.slice(0, CUT))}[^<“”…]{0,120}…`);
  return { all: new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...yours.map(f), ...phrases.map(f), ...cuts].join("|")})(?![\\p{L}\\p{N}_])`, "giu"), short: new Set(short.map(key)), exact: new Set(short), yours: new Set(yours.map(key)) };
}
/** Is this one to be quoted where it stands? A plain word is, alone; in a sentence, only as the AI wrote it and past the first word. */
const counts = (f, hit, before, whole) => {
  const w = hit.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  return !f.yours.has(key(w)) && (!f.short.has(key(w)) || whole || (f.exact.has(w) && w !== w.toLowerCase() && /[^.?!\s]\s*$/.test(before)));
};
/** Do quotes already hold what stands at i? */
const quotedAt = (s, i, straight) => s.lastIndexOf("“", i) > s.lastIndexOf("”", i) || (straight && (s.slice(s.lastIndexOf("\n", i) + 1, i).match(/"/g) ?? []).length % 2 === 1);

function inText(s, f, { before = "", after = "", straight = false, whole = key(s) } = {}) {
  return s.replace(f.all, (hit, ...r) => {
    const i = r.at(-2), pre = before + s.slice(0, i);
    if (quotedAt(pre, pre.length, straight) || !counts(f, hit, pre, key(hit) === whole)) return hit;
    if (/^[^“”<]{0,3}$/.test(s.slice(i + hit.length)) && after) return hit;
    return `“${hit}”`;
  });
}
/** A sentence, or several lines of them. straight: words in "straight" quotes are quoted already (what an assistant reads). */
export function said(text, phrases, { straight = false } = {}) {
  if (typeof text !== "string" || !phrases?.length) return text;
  const { here } = hits(text, phrases, false);
  return here.length ? inText(text, finder(here, false), { straight }) : text;
}

const BLOCK = /^(?:html|body|main|section|article|header|footer|nav|aside|div|p|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|caption|h[1-6]|form|fieldset|legend|label|button|select|option|summary|details|figure|figcaption|blockquote|svg|text)$/;
const ALOUD = /\s(aria-label|aria-description|title|alt|placeholder|data-l|data-hint)="([^"]*)"/g;
/** Our mark, next in the same block. */
const MARKED = /^(?:\s|<\/?(?:a|b|i|em|strong|span)\b(?![^>]*\bby-ai\b)[^>]*>)*<span class="by-ai">/;

export function drawn(html, phrases) {
  if (typeof html !== "string" || !phrases?.length) return html;
  const { here, at: found } = hits(html, phrases, true);
  if (!here.length) return html;
  const f = finder(here, true);
  const parts = html.split(/(<!--[\s\S]*?-->|<(?:script|style|textarea)\b[\s\S]*?<\/(?:script|style|textarea)>|<\/?[a-zA-Z][^\s>]*(?:"[^"]*"|'[^']*'|[^>"'])*>)/), told = /data-ai-boxes/.test(html);
  let run = "", paper = 0, out = "", bare = null, where = 0, from = 0, next = 0;
  const onPaper = new Set();
  for (let i = 0; i < parts.length; i++) {
    let p = parts[i];
    if (!p) continue;
    while (next < found.length && found[next] < from) next++;
    from += p.length;
    const has = found[next] < from;   // one of them begins in this piece
    if (p[0] !== "<" || !/^<[!/a-zA-Z]/.test(p)) {
      if (!has) { run += p; out += p; continue; }
      if (paper) { for (const m of p.matchAll(f.all)) if (counts(f, m[0], p.slice(0, m.index), key(m[0]) === key(p))) onPaper.add(m[0]); run += p; out += p; continue; }
      // a mark that stands beside a name is enough for it, and quotes as well would only say it twice
      let rest = ""; for (let j = i + 1; j < Math.min(i + 12, parts.length); j++) rest += parts[j];
      const now = inText(p, f, { before: run, after: MARKED.test(rest), whole: key(p) });
      if (bare != null && now !== p) out = `${out.slice(0, bare)} value="${p.trim()}"${out.slice(bare)}`;   // a choice is sent as it was, however it reads
      run += now; out += now;
      continue;
    }
    const tag = /^<\/?([a-zA-Z][\w-]*)/.exec(p)?.[1].toLowerCase() ?? "", shut = p[1] === "/";
    if (BLOCK.test(tag)) run = "";
    if (tag === "article" && /\sdata-goes-out\b/.test(p)) { if (!paper) where = out.length; paper++; } else if (tag === "article" && shut && paper) paper--;
    bare = null;
    if (!shut && !paper && has) {
      p = p.replace(ALOUD, (_, k, v) => ` ${k}="${inText(v, f, { whole: key(v) })}"`);
      const v = tag === "input" && !/\stype="(?:hidden|checkbox|radio)"/.test(p) ? /\svalue="([^"]*)"/.exec(p)?.[1] : null;
      if (v && !told && here.some((w) => typeof w === "string" && key(esc(w)) === key(v))) p += BY_AI;
    }
    if (!shut && tag === "option" && !/\svalue=/.test(p)) bare = out.length + p.length - 1;
    out += p;
  }
  if (!onPaper.size) return out;
  return `${out.slice(0, where)}<p class="by-ai-w dc-ai" data-ai-on-paper>Your AI wrote ${[...onPaper].map((w) => `“${w}”`).join(", ")}. Read it before this goes to anyone.</p>${out.slice(where)}`;
}

/** What is a name or an address in an answer, for the page to use and not to show. */
const USED = new Set(["name", "key", "id", "open", "href", "at", "list", "file", "stamp", "undo", "was", "seal", "mcp", "own"]);
export function out(body, phrases) {
  if (!phrases?.length || !body || typeof body !== "object") return body;
  const next = {};
  for (const [k, v] of Object.entries(body)) {
    if (typeof v === "string") next[k] = USED.has(k) ? v : /<[a-z][^>]*>/i.test(v) ? drawn(v, phrases) : said(v, phrases);
    else if (["view", "moved", "ai"].includes(k) && v && typeof v === "object") next[k] = { ...v, ai_words: phrases };
    else next[k] = v;
  }
  return next;
}
