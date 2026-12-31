/**
 * The one place every word an owner's own AI wrote passes on its way out (docs/build/TOGETHER.md). A screen, an answer, a push,
 * an email, a spreadsheet and the connector's own replies all go through here.
 *
 * A word is known two ways. What their AI put into a field (a quote, a job, a note, a list's name) carries its mark from that
 * field (lib/ai_words.js aiText), whatever it says: "$48,000", "OK" and "Gone quiet" are the AI's there and nowhere else. The rest,
 * the net, is for sentences: a phrase only the AI wrote, found by what it says, comes out in quotes where nobody marked it. A
 * phrase that is also ours (lib/our_words.js), short, or without a letter in it is known by its field alone.
 *
 *   heardFrom(store)            { store, heard }: the same store, and what was read from it, so what is marked is known from what was read
 *   aiPhrases(heard, { ours })  the words only their AI wrote, as text; { yours } for a longer one of the owner's that holds one of
 *                               them; { named } for a list's name the net leaves to its field. ours(phrase): is it one of our own?
 *   drawn(html, phrases)        a screen with each of them in quotes where it isn't in quotes or under our mark already: in what is
 *                               read, and in what is read aloud. An address, a hidden value and a paper for a customer stay as they are:
 *                               over such a paper, the owner is told which words on it are their AI's; a box with the AI's words says so
 *   freeWords(action, args)     what an action was given in the giver's own words: not a date, a choice, or a thing's own name
 *   freeFields(action, args)    which of its inputs those are
 *   asked(tool, args)           what an assistant wrote in one call of the connector's, as something heard
 *   said(text, phrases)         a sentence the same way
 *   saidData(data, phrases)     an assistant's answer as data, every sentence in it the same way
 *   out(body, phrases)          an answer of the app's: every sentence and screen in it, and the words themselves for what the browser draws
 *
 * Quotes are trusted only where they stand directly round the words: no quote mark can come in with their AI's (lib/ai_words.js).
 * One plain word ("Late") is quoted where it stands alone, or as the AI wrote it with its capital inside a sentence; everything
 * longer, wherever it stands. Pure. The browser loads this file.
 */
import { AI_OPEN, AI_SHUT, OWN_OPEN, OWN_SHUT, aiFields, bare, wordsIn } from "./ai_words.js";
import { BY_AI } from "./icons.js";
import { ACTIONS, THINGS } from "./ontology.js";
import { propSaid } from "./tool.js";
import { aiSaid, aiWordsOf } from "./worked_out.js";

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
  const by = aiFields(row);
  for (const [k, v] of Object.entries(row ?? {})) if (typeof v === "string") (by.includes(k) ? ai : mine).push(v);
}
export function freeFields(action, args) {
  const takes = Object.hasOwn(ACTIONS, action ?? "") ? ACTIONS[action].inputs : {};
  return Object.entries(takes).filter(([k, x]) => x.type === "text" && !x.choices && !x.thing && k !== "property" && typeof args?.[k] === "string" && args[k].trim()).map(([k]) => k);
}
export const freeWords = (action, args) => freeFields(action, args).map((k) => args[k]);
export function asked(tool, args) {
  if (tool === "propose") return [["proposals", [{ change: args }]]];
  if (tool === "try_list" || tool === "keep_list") return [["proposals", [{ change: { action: "keep_list", args } }]]];
  return tool === "draft" ? [["drafts", [{ draft: args }]]] : tool === "ask_for_a_part" ? [["drafts", [{ draft: { words: args?.words, asked: args?.tried } }]]] : [];
}
const CHANGE_LISTS = new Set(["keep_list", "drop_list"]);
function ofChange(c, to) {
  if (c?.action === "keep_list") { ofList({ ...c.args, proposed: "ai:" }, to); if (typeof c.args?.name === "string") to.named.add(c.args.name); }
  else if (!CHANGE_LISTS.has(c?.action)) to.ai.push(...freeWords(c?.action, c?.args));
  if (typeof c?.why === "string") to.ai.push(c.why);
}
function ofInputs(inputs, to) {
  const setup = inputs?.setup ?? {};
  for (const o of [...objects(inputs?.own), ...objects(setup.turned_off).map((x) => x.own)]) if (o && aiSaid(o)) to.named.add(o.name);
  for (const o of objects(inputs?.own)) for (const x of [o, ...objects(o.versions)]) ofList(x, to);
  for (const x of objects(setup.turned_off)) ofList(x.own, to);
  for (const rows of Object.values(setup.entered ?? {})) for (const r of objects(rows)) ofRow(r, to);
  for (const outs of Object.values(setup.taken_out ?? {})) for (const o of objects(outs)) ofRow(o.row, to);
  for (const c of objects(setup.line_changes)) for (const p of c.ai ?? []) if (typeof c.was?.[p] === "string") to.ai.push(c.was[p]);
  for (const e of objects(setup.edits)) ofRow({ value: e.value, ai: e.ai }, to);
  to.ai.push(...objects(setup.ai_answers).filter((a) => a.what === "keep_list").map((a) => a.name));
  to.mine.push(...objects(setup.gaps).map((g) => g.words), ...texts(setup.discovery), ...texts(setup.memory));
}
/** Every word of ours the map goes by: its kinds, their columns and their choices. */
const OURS = new Set(Object.entries(THINGS).flatMap(([k, d]) => [k, d.name, d.plural, ...Object.keys(d.fields ?? {}), ...Object.keys(d.fields ?? {}).map(propSaid), ...Object.values(d.choices ?? {}).flat()]).concat("today", "build", "settings", "your business", "every day").filter((x) => typeof x === "string").map(key));
const FILES = ["rows", "bills", "pos", "sheet", "owed"], NAMES = ["who", "what", "code", "supplier", "kind", "category", "maker"];

export function aiPhrases(heard, { ours = () => false } = {}) {
  const to = { ai: [], mine: [], named: new Set() }, files = new Set();
  for (const [k, v] of heard ?? []) {
    if (k === "inputs") { ofInputs(v, to); files.clear(); for (const f of FILES) if (Array.isArray(v?.[f])) files.add(v[f]); }
    if (k === "proposals") for (const p of objects(v)) ofChange(p.change, to);
    if (k === "drafts") for (const d of objects(v)) to.ai.push(...[d.draft?.words, d.draft?.asked].filter((x) => typeof x === "string"));
    if (k === "logged" || k === "recent") for (const l of objects(v)) { if (l.detail?.own) ofList(l.detail.own, to); if (l.detail?.proposed_by === "assistant") to.ai.push(...freeWords(l.detail.action, l.detail.args)); }
  }
  const ai = new Map(to.ai.map((w) => [key(bare(w)), bare(w).replace(/\s+/g, " ").trim()]));
  for (const k of ai.keys()) if (k.length < 3 || OURS.has(k) || !/\p{L}/u.test(k) || /^\d{4}-\d\d-\d\d$/.test(k)) ai.delete(k);
  // a word their files hold is theirs, whoever wrote it beside
  const theirs = new Set(to.mine.filter((w) => typeof w === "string"));
  for (const rows of ai.size ? files : []) for (const r of rows) for (const n of NAMES) if (typeof r?.[n] === "string") theirs.add(r[n]);
  for (const w of theirs) ai.delete(key(w));
  for (const k of ai.keys()) if (ours(k)) ai.delete(k);
  const named = [...to.named].filter((w) => typeof w === "string" && w && !ai.has(key(w))).map((w) => ({ named: w.replace(/\s+/g, " ").trim() }));
  // and a longer name of theirs with one of the AI's inside it ("Late payers, my way") is left whole
  const words = [...ai.keys()], around = words.length ? [...theirs].filter((w) => { const k = key(w); return words.some((x) => k.length > x.length && k.includes(x)); }) : [];
  return [...[...ai.values()].sort((a, b) => b.length - a.length), ...around.map((yours) => ({ yours: yours.replace(/\s+/g, " ").trim() })), ...named];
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
    if (typeof w !== "string" && !w.yours) continue;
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
/** Do quotes of ours stand directly round it? Not somewhere before it: that would trust a mark for words it was never put round. */
const QUOTED = [/“$/, /^[.,;:!?…]{0,2}”/], STRAIGHT = [/"$/, /^[.,;:!?…]{0,2}"/];
const quotedAt = (pre, post, straight) => (QUOTED[0].test(pre) && QUOTED[1].test(post)) || (straight && STRAIGHT[0].test(pre) && STRAIGHT[1].test(post));

/** The net, over words no field marked. after: is our mark beside it? rest: what is read next in the same block. */
function net(s, f, { before = "", after = false, straight = false, whole = key(s), rest = "" } = {}) {
  return s.replace(f.all, (hit, ...r) => {
    const i = r.at(-2), pre = before + s.slice(0, i), post = s.slice(i + hit.length) + rest;
    if (quotedAt(pre, post, straight) || !counts(f, hit, pre, key(hit) === whole)) return hit;
    if (after && /^[^“”<]{0,3}$/.test(s.slice(i + hit.length))) return hit;
    return `“${hit}”`;
  });
}
const PART = new RegExp(`(${AI_OPEN}[^${AI_SHUT}]*${AI_SHUT}?|${OWN_OPEN}[^${OWN_SHUT}]*${OWN_SHUT}?)`), hasMark = (s) => /[\uFDD0-\uFDD3]|%EF%B7%9/i.test(s);
/** A run of words: what a field marked in quotes, what is marked the owner's as it is, and the net over what is left. */
function inText(s, f, how = {}) {
  if (!hasMark(s)) return f ? net(s, f, how) : s;
  const parts = s.split(PART), whole = how.whole ?? key(bare(s));
  let out = "";
  parts.forEach((p, i) => {
    if (!p) return;
    const pre = (how.before ?? "") + out, left = parts.slice(i + 1).join("");
    if (p[0] === OWN_OPEN) { out += bare(p); return; }
    if (p[0] !== AI_OPEN) { out += f ? bare(net(p, f, { ...how, before: pre, after: how.after && !left, whole, rest: bare(left) + (how.rest ?? "") })) : bare(p); return; }
    // cut short, it ends where it was cut
    const [, held, more] = p.endsWith(AI_SHUT) ? [p, bare(p), ""] : /^([^…]*…?)([\s\S]*)$/.exec(bare(p)), post = more + bare(left) + (how.rest ?? "");
    out += quotedAt(pre, post, how.straight) || (how.after && !bare(left).trim() && !more.trim()) || !held.trim() ? held + more : `“${held}”${more}`;
  });
  return out;
}
/** A sentence, or several lines of them. straight: words in "straight" quotes are quoted already (what an assistant reads). */
export function said(text, phrases, { straight = false } = {}) {
  if (typeof text !== "string" || (!phrases?.length && !hasMark(text))) return text;
  const { here } = hits(text, phrases ?? [], false);
  return here.length || hasMark(text) ? inText(text, here.length ? finder(here, false) : null, { straight }) : text;
}

/**
 * An assistant's answer as data: every sentence in it the same way. A value that is one of the words and nothing else stands in the
 * data's own quotes already, and pieces are sent back to us as they are.
 */
const AN_ADDRESS = new Set(["key", "id", "page", "href", "proposal", "file"]);
export function saidData(x, phrases) {
  const whole = new Set((phrases ?? []).filter((w) => typeof w === "string").map(key));
  const go = (v, k) => (typeof v === "string" ? (AN_ADDRESS.has(k) || whole.has(key(v)) || (k === "name" && new RegExp(`^${AI_OPEN}[^${AI_SHUT}]*${AI_SHUT}$`).test(v)) ? bare(v) : said(v, phrases, { straight: true })) : Array.isArray(v) ? v.map((y) => go(y, k)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k2, y]) => [k2, k2 === "pieces" ? bare(y) : go(y, k2)])) : v);
  return go(x, "");
}

const BLOCK = /^(?:html|body|main|section|article|header|footer|nav|aside|div|p|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|caption|h[1-6]|form|fieldset|legend|label|button|select|option|summary|details|figure|figcaption|blockquote|svg|text)$/;
const ALOUD = /\s(aria-label|aria-description|title|alt|placeholder|data-l|data-hint)="([^"]*)"/g;
/** How the line over a paper ends (lib/document_page.js). */
export const READ_IT = "Read it before this goes to anyone.";
/** Our mark, next in the same block. */
const MARKED = /^(?:\s|<\/?(?:a|b|i|em|strong|span)\b(?![^>]*\bby-ai\b)[^>]*>)*<span class="by-ai">/;

/**
 * Words a field marked can be cut in two: by a tag within them (what was searched for, in bold), or short, with their end gone.
 * The first are put in one pair of quotes here; the second end where they were cut, before anything of ours is read.
 */
function shutMarks(html) {
  const parts = html.split(/(<[^>]*>)/), isTag = (p) => /^<[!/a-zA-Z]/.test(p ?? ""), breaks = (p) => isTag(p) && BLOCK.test(/^<\/?([a-zA-Z][\w-]*)/.exec(p)?.[1].toLowerCase() ?? "");
  for (const [a, z] of [[AI_OPEN, AI_SHUT], [OWN_OPEN, OWN_SHUT]]) for (let i = 0; i < parts.length; i++) {
    const p = parts[i] ?? "";
    if (isTag(p) || p.lastIndexOf(a) <= p.lastIndexOf(z)) continue;
    let end = i + 1;
    while (end < parts.length && !breaks(parts[end]) && (isTag(parts[end]) || !parts[end].includes(z))) end++;
    const at = p.lastIndexOf(a), held = p.slice(at + 1);
    if (end >= parts.length || breaks(parts[end])) { const cut = held.indexOf("…") + 1 || held.length; parts[i] = p.slice(0, at) + a + held.slice(0, cut) + z + held.slice(cut); continue; }
    const own = (s) => (s ? OWN_OPEN + s + OWN_SHUT : ""), [q1, q2] = a === AI_OPEN ? ["“", "”"] : ["", ""];
    parts[i] = p.slice(0, at) + q1 + own(held);
    for (let j = i + 1; j < end; j++) if (!isTag(parts[j])) parts[j] = own(parts[j]);
    const stop = parts[end].indexOf(z);
    parts[end] = own(parts[end].slice(0, stop)) + q2 + parts[end].slice(stop + 1);
    i = end - 1;
  }
  return parts.join("");
}
const LIST_AT = /[?&;](?:amp;)?(?:tool|build|shape|add)=([^&"]*)/;
const listAt = (tag) => { const at = LIST_AT.exec(/\shref="([^"]*)"/.exec(tag)?.[1] ?? ""); try { return at ? key(decodeURIComponent(at[1].replace(/\+/g, " "))) : ""; } catch { return ""; } };

export function drawn(html, phrases = []) {
  if (typeof html !== "string") return html;
  const named = new Set((phrases ?? []).filter((w) => w?.named).map((w) => key(w.named))), marks = hasMark(html);
  if (!phrases?.length && !marks) return html;
  const { here, at: found } = hits(html, phrases ?? [], true);
  if (!here.length && !marks && ![...named].some((w) => html.toLowerCase().includes(esc(w)))) return marks ? bare(html) : html;
  const f = here.length ? finder(here, true) : null;
  const parts = (marks ? shutMarks(html) : html).split(/(<!--[\s\S]*?-->|<(?:script|style|textarea)\b[\s\S]*?<\/(?:script|style|textarea)>|<\/?[a-zA-Z][^\s>]*(?:"[^"]*"|'[^']*'|[^>"'])*>)/), told = /data-ai-boxes/.test(html);
  if (marks) found.splice(0, found.length);
  let run = "", paper = 0, out = "", unsaid = null, where = 0, from = 0, next = 0, about = "";
  const onPaper = new Set();
  /** What is read next in this block, and whether our mark is the next thing in it. */
  const ahead = (i) => { let rest = "", words = ""; for (let j = i + 1; j < Math.min(i + 12, parts.length); j++) { rest += parts[j] ?? ""; if (words !== null && !words.done) { const q = parts[j] ?? ""; if (q[0] === "<" && BLOCK.test(/^<\/?([a-zA-Z][\w-]*)/.exec(q)?.[1].toLowerCase() ?? "")) break; if (q[0] !== "<") words += q; } } return { after: MARKED.test(rest), rest: bare(words) }; };
  for (let i = 0; i < parts.length; i++) {
    let p = parts[i];
    if (!p) continue;
    while (next < found.length && found[next] < from) next++;
    from += p.length;
    const has = marks || found[next] < from;   // one of them begins in this piece
    if (p[0] !== "<" || !/^<[!/a-zA-Z]/.test(p)) {
      const list = about && about === key(p.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"')) && named.has(about);
      if (!has && !list) { run += p; out += p; continue; }
      if (paper) {
        const words = bare(p);
        if (f) for (const m of words.matchAll(f.all)) if (counts(f, m[0], words.slice(0, m.index), key(m[0]) === key(words))) onPaper.add(m[0]);
        run += words; out += words; continue;
      }
      // a mark that stands beside a name is enough for it, and quotes as well would only say it twice
      const now = inText(list && !hasMark(p) ? `${AI_OPEN}${p}${AI_SHUT}` : p, f, { before: run, ...ahead(i), whole: key(bare(p)) });
      if (unsaid != null && now !== bare(p)) out = `${out.slice(0, unsaid)} value="${bare(p).trim()}"${out.slice(unsaid)}`;   // a choice is sent as it was, however it reads
      run += now; out += now;
      continue;
    }
    const tag = /^<\/?([a-zA-Z][\w-]*)/.exec(p)?.[1].toLowerCase() ?? "", shut = p[1] === "/";
    if (BLOCK.test(tag)) run = "";
    if (tag === "a") about = shut || !named.size ? "" : listAt(bare(p));
    if (tag === "article" && /\sdata-goes-out\b/.test(p)) { if (!paper) where = out.length; paper++; } else if (tag === "article" && shut && paper) paper--;
    unsaid = null;
    if (!shut && !paper && has) {
      p = p.replace(ALOUD, (_, k, v) => ` ${k}="${inText(v, f, { whole: key(bare(v)) })}"`);
      const v = tag === "input" && !/\stype="(?:hidden|checkbox|radio)"/.test(p) ? /\svalue="([^"]*)"/.exec(p)?.[1] : null;
      if (v && !told && (v.includes(AI_OPEN) || here.some((w) => typeof w === "string" && key(esc(w)) === key(v)))) p += BY_AI;
    }
    if (marks) p = bare(p);
    if (!shut && tag === "option" && !/\svalue=/.test(p)) unsaid = out.length + p.length - 1;
    out += p;
  }
  if (!onPaper.size) return out;
  // the paper already names the fields their AI filled (lib/document_page.js): only what it doesn't is added, in the same line
  const line = /<p class="by-ai-w dc-ai" data-ai-on-paper>([\s\S]*?)<\/p>$/.exec(out.slice(0, where)), had = line ? key(line[1]) : "", more = [...onPaper].filter((w) => !had.includes(key(w))), quotes = more.map((w) => `“${w}”`).join(", ");
  if (!more.length) return out;
  if (line) return `${out.slice(0, line.index)}<p class="by-ai-w dc-ai" data-ai-on-paper>${line[1].replace(READ_IT, `It also wrote ${quotes}. ${READ_IT}`)}</p>${out.slice(where)}`;
  return `${out.slice(0, where)}<p class="by-ai-w dc-ai" data-ai-on-paper>Your AI wrote ${quotes}. ${READ_IT}</p>${out.slice(where)}`;
}

/** What is a name or an address in an answer, for the page to use and not to show. */
const USED = new Set(["name", "key", "id", "open", "href", "at", "list", "file", "stamp", "undo", "was", "seal", "mcp", "own"]);
const FOR_THE_PAGE = new Set(["view", "moved", "ai"]);
/** Inside an answer's own parts a field's mark is turned as anywhere; the net is for what is said to the owner, at the top. */
const each = (v, k, phrases, deep = false) => (USED.has(k) ? bare(v) : typeof v === "string" ? (/<[a-z][^>]*>/i.test(v) ? drawn(v, deep ? [] : phrases) : said(v, deep ? [] : phrases))
  : Array.isArray(v) ? v.map((x) => each(x, k, phrases, true)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k2, x]) => [k2, each(x, k2, phrases, true)])) : v);
export function out(body, phrases = []) {
  if (!body || typeof body !== "object") return body;
  return Object.fromEntries(Object.entries(body).map(([k, v]) => [k, FOR_THE_PAGE.has(k) && v && typeof v === "object" ? (phrases.length ? { ...v, ai_words: phrases } : v) : each(v, k, phrases)]));
}
