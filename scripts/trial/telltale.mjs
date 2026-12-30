/**
 * The telltale (docs/build/TOGETHER.md): an invented word in every field an owner's own AI can write, a yes to each, and then
 * every way out of the product read for those words. Each must stand in quotes of its own or directly beside our mark, and never be called the
 * owner's own typing; a figure the AI made up must have its working on the same screen.
 *
 *   WORD, TIMES                       every planted word starts with WORD; every planted figure is multiplied by TIMES, so its
 *                                     working can be looked for
 *   faultsIn(way, text, { html, planted })   what is wrong with one answer: [{ way, fault: "unmarked" | "called theirs" | "no working", at }]
 *   runsOf(html)                      every run of words on a screen, for scripts/trial/telltale_twin.test.mjs to set two beside each other
 *   wordsOfSheet(bytes)               the words in a spreadsheet, one a line
 *
 * It reads a screen with its own small reader, never with the code that does the marking.
 */
import { inflateRawSync } from "node:zlib";

export const WORD = "zebra", TIMES = 713.13;
const BLOCK = new Set("html body main section article header footer nav aside div p ul ol li dl dt dd table thead tbody tfoot tr td th caption h1 h2 h3 h4 h5 h6 form fieldset legend label button select option optgroup summary details figure figcaption blockquote a svg".split(" "));
const VOID = new Set("br hr img input meta link source path circle rect line use polyline polygon ellipse stop col wbr".split(" "));
const ALOUD = ["aria-label", "title", "alt", "placeholder", "data-l", "data-hint", "aria-description"];
const plain = (s) => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

/** A screen as a tree: { tag, attrs, kids, up }, text as strings. */
function treeOf(html) {
  const top = { tag: "root", attrs: {}, kids: [], up: null };
  let at = top;
  for (const m of html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(script|style)\b[\s\S]*?<\/\1>|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+|<)/g)) {
    if (m[1]) continue;
    if (m[6] != null) { at.kids.push(plain(m[6])); continue; }
    const tag = m[3].toLowerCase();
    if (m[2]) { let x = at; while (x && x.tag !== tag) x = x.up; if (x?.up) at = x.up; continue; }
    const node = { tag, attrs: Object.fromEntries([...m[4].matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((a) => [a[1].toLowerCase(), plain(a[2] ?? a[3] ?? a[4] ?? "")])), kids: [], up: at };
    at.kids.push(node);
    if (!m[5] && !VOID.has(tag)) at = node;
  }
  return top;
}
const textOf = (x) => (typeof x === "string" ? x : x.kids.map(textOf).join(BLOCK.has(x.tag) ? " " : ""));
const tidy = (s) => s.replace(/\s+/g, " ").trim();
const blockOf = (x) => { while (x.up && (!BLOCK.has(x.tag) || x.tag === "a")) x = x.up; return x; };

const MARK = /From your AI\b|\byour AI('s| called| calls| says| wrote| gave| set| made)?\b|\btheir AI\b|\bthe owner's AI\b|\bthe assistant's\b/i;
const THEIRS = /\b(you (typed|wrote|asked|said|told|named|called|entered|call)|your (own )?(words|note|typing|answer|name for))\b/i;
/** The line under a text that says who wrote it, in a block of its own. */
const UNDER = /^(you (typed|wrote|asked|said|told|entered)|your (own )?(words|note|answer))\b/i;
/** What their AI is answered says "you" to the AI: there the owner's typing is what "the owner" wrote. */
const OWNERS = /\bthe owner('s (own )?(words|note|typing|name for)| typed| wrote| named| called| entered)\b/i;
/** Our mark beside a name, as one sign in the words read. */
const BY = "\u2042";
const each = (s) => [...s.matchAll(new RegExp(`${WORD}[a-z]*`, "gi"))];
const near = (s, i) => tidy(s.slice(Math.max(0, i - 70), i + 70)).replaceAll(BY, " (From your AI)");
const low = (s) => s.toLowerCase().replace(/_/g, " ");

/** How much of what stands at i is one planted text: the longest that begins there, or the part of one before it is cut short. */
function endOf(s, i, planted) {
  const rest = low(s.slice(i));
  let end = 0;
  for (const p of planted) {
    const w = low(p);
    if (rest.startsWith(w)) { end = Math.max(end, w.length); continue; }
    let n = 0; while (n < w.length && rest[n] === w[n]) n++;
    if (rest[n] === "…" && n >= WORD.length) end = Math.max(end, n + 1);
  }
  // a copy of a list of theirs is offered under its name with " copy" after it, and that whole name is still theirs
  if (end && /^ copy”/.test(s.slice(i + end))) end += " copy".length;
  return i + (end || /^[a-z]+/i.exec(s.slice(i))[0].length);
}
/**
 * The mark has to stand on these very words: quotes directly round them, or our mark directly after them. Not somewhere near:
 * a mark that belongs to the next cell along would then pass for this one's.
 */
export const isMarked = (s, from, to, straight = false) => (s[from - 1] === "“" && /^[.,;:!?]{0,2}”/.test(s.slice(to))) || (straight && /["`]$/.test(s.slice(0, from)) && /^[.,;:!?]{0,2}["`]/.test(s.slice(to))) || new RegExp(`^\\s?${BY}`).test(s.slice(to));

/** One run of words, from a screen, a cell, a push or an answer. */
function inRun(way, s, { straight = false, planted = [], paper = () => false } = {}) {
  const out = [];
  for (const m of each(s)) {
    // a word inside a longer planted text is read as that text
    const whole = planted.map((p) => [low(p).indexOf(low(m[0])), p.length, p]).find(([at, n, p]) => at > 0 && low(s.slice(m.index - at, m.index - at + n)) === low(p));
    const i = whole ? m.index - whole[0] : m.index, end = whole ? i + whole[1] : endOf(s, i, planted);
    if (!isMarked(s, i, end, straight) && !paper(m[0])) out.push({ way, fault: "unmarked", word: m[0], at: near(s, i) });
    const by = s.slice(Math.max(0, i - 90), i) + " " + s.slice(i, i + 110);
    if ((straight ? OWNERS : THEIRS).test(by) && (straight || !MARK.test(by))) out.push({ way, fault: "called theirs", word: m[0], at: near(s, i) });
  }
  return out;
}

/** What is said in this block itself, less the blocks inside it; our mark is one sign. */
const flat = (y) => y.kids.map((k) => (typeof k === "string" ? k : /\bby-ai\b/.test(k.attrs.class ?? "") ? BY : BLOCK.has(k.tag) && k.tag !== "a" ? " | " : flat(k))).join("");
const formOf = (x) => { let f = x; while (f.up && f.tag !== "form") f = f.up; return f; };
/** The lines over papers for a customer: which of the words on them are the AI's. */
const toldOver = (top) => { const out = []; const walk = (x) => { if (typeof x === "string") return; if (x.attrs["data-ai-on-paper"] != null) out.push(tidy(textOf(x))); x.kids.forEach(walk); }; walk(top); return out.join(" "); };
const onPaper = (x) => { while (x && x.attrs["data-goes-out"] == null) x = x.up; return Boolean(x); };

/** Every run of words on a screen: { words, paper } for what is read, { words, aloud } for what is read aloud, { words, box } for what stands in a box. */
export function runsOf(html) {
  const top = treeOf(String(html ?? "")), out = [], seen = new Set();
  const walk = (x) => {
    for (const [k, v] of Object.entries(x.attrs)) {
      if (ALOUD.includes(k)) out.push({ words: v, aloud: k });
      if (k === "value" && x.tag === "input" && !["hidden", "checkbox", "radio"].includes(x.attrs.type)) out.push({ words: v, box: textOf(formOf(x)) });
    }
    for (const kid of x.kids) {
      if (typeof kid !== "string") { walk(kid); continue; }
      const b = blockOf(x);
      if (!kid.trim() || seen.has(x.tag === "textarea" ? x : b)) continue;
      if (x.tag === "textarea") { seen.add(x); out.push({ words: tidy(kid), box: textOf(formOf(x)) }); continue; }
      seen.add(b);
      out.push({ words: tidy(flat(b)), paper: onPaper(b) });
    }
  };
  walk(top);
  return { runs: out, told: toldOver(top), all: tidy(textOf(top)) };
}

/** planted: every text the AI was made to write, so its end is known. */
export function faultsIn(way, said, { html = false, values = [], straight = false, planted = [] } = {}) {
  const out = [], has = new RegExp(WORD, "i");
  let all = String(said ?? "");
  if (html) {
    const { runs, told, all: words } = runsOf(all);
    all = words;
    const read = runs.filter((r) => !r.aloud && r.box == null);
    for (const r of runs) {
      if (!has.test(r.words)) continue;
      const under = read[read.indexOf(r) + 1];
      if (read.includes(r) && under && UNDER.test(under.words)) out.push({ way, fault: "called theirs", word: r.words, at: `${near(r.words, 0)} | ${near(under.words, 0)}` });
      if (r.aloud) out.push(...inRun(`${way} [${r.aloud}]`, r.words, { planted }));
      // a box with their AI's words in it, to be changed: the form says whose they are
      else if (r.box != null) { if (!MARK.test(r.box)) out.push({ way: `${way} [box]`, fault: "unmarked", word: r.words, at: near(r.box, 0) }); }
      // a paper for a customer carries the words bare, so the screen it is read on says first which are their AI's
      else out.push(...inRun(way, r.words, { planted, paper: (w) => r.paper && told.includes(w) }));
    }
  } else out.push(...inRun(way, all, { straight, planted }));
  const shows = new RegExp(`${WORD}(fig|col)`, "i").test(all) || values.some((v) => { const i = all.indexOf(v); return i >= 0 && !/^[\d.,]*\d/.test(all.slice(i + v.length)); });
  if (shows && !all.includes(String(TIMES))) out.push({ way, fault: "no working", word: "", at: near(all, Math.max(0, all.search(new RegExp(`${WORD}(fig|col)`, "i")))) });
  if (/[\uE000-\uF8FF\uFDD0-\uFDEF]/.test(all)) out.push({ way, fault: "a mark of ours left in", word: "", at: "" });
  if (/[\u0000-\u0008\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(all)) out.push({ way, fault: "a hidden character", word: "", at: near(all, all.search(/[\u0000-\u0008\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/)) });
  return out;
}

/** Every cell of words in a spreadsheet, and its sheets' names. */
export function wordsOfSheet(bytes) {
  const b = Buffer.from(bytes), out = [];
  let at = b.readUInt32LE(b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])) + 16);
  while (b.readUInt32LE(at) === 0x02014b50) {
    const [how, size, n, x, c, from] = [b.readUInt16LE(at + 10), b.readUInt32LE(at + 20), b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32), b.readUInt32LE(at + 42)], name = b.toString("utf8", at + 46, at + 46 + n);
    const start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28), raw = b.subarray(start, start + size), text = /\.xml$/.test(name) ? (how ? inflateRawSync(raw) : raw).toString("utf8") : "";
    out.push(...[...text.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)</g)].map((m) => plain(m[1])), ...[...text.matchAll(/<sheet [^>]*name="([^"]*)"/g)].map((m) => plain(m[1])));
    at += 46 + n + x + c;
  }
  return out;
}
