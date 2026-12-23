/**
 * The telltale (docs/build/TOGETHER.md): an invented word in every field an owner's own AI can write, a yes to each, and then
 * every way out of the product read for those words. Each must stand in quotes or under our mark, and never be called the
 * owner's own typing; a figure the AI made up must have its working on the same screen.
 *
 *   WORD, TIMES                       every planted word starts with WORD; every planted figure is multiplied by TIMES, so its
 *                                     working can be looked for
 *   faultsIn(way, text, { html })     what is wrong with one answer: [{ way, fault: "unmarked" | "called theirs" | "no working", at }]
 *   wordsOfSheet(bytes)               the words in a spreadsheet, one a line
 *
 * It reads a screen with its own small reader, never with the code that does the marking.
 */
import { inflateRawSync } from "node:zlib";

export const WORD = "zebra", TIMES = 7.13;
const BLOCK = new Set("html body main section article header footer nav aside div p ul ol li dl dt dd table thead tbody tfoot tr td th caption h1 h2 h3 h4 h5 h6 form fieldset legend label button select option optgroup summary details figure figcaption blockquote a svg".split(" "));
const VOID = new Set("br hr img input meta link source path circle rect line use polyline polygon ellipse stop col wbr".split(" "));
const ALOUD = ["aria-label", "title", "alt", "placeholder", "data-l", "aria-description"];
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
/** What their AI is answered says "you" to the AI: there the owner's typing is what "the owner" wrote. */
const OWNERS = /\bthe owner('s (own )?(words|note|typing|name for)| typed| wrote| named| called| entered)\b/i;
/** Is what stands at i inside a pair of quotes? */
function inQuotes(s, i, straight = false) {
  const open = s.lastIndexOf("“", i), shut = s.lastIndexOf("”", i);
  if (open > shut && s.indexOf("”", i) > 0) return true;
  return straight && (s.slice(0, i).match(/"/g) ?? []).length % 2 === 1 && s.indexOf('"', i) > 0;
}
const each = (s) => [...s.matchAll(new RegExp(`${WORD}[a-z]*`, "gi"))];
const near = (s, i) => tidy(s.slice(Math.max(0, i - 70), i + 70));

/** One run of words, from a screen, a cell, a push or an answer. mark: whether a mark near it counts. */
function inRun(way, s, { straight = false, after = "", paper = () => false } = {}) {
  const out = [];
  for (const m of each(s)) {
    const i = m.index, by = s.slice(Math.max(0, i - 90), i) + " " + s.slice(i, i + 110) + (i + 110 >= s.length ? ` ${after}` : "");
    const marked = inQuotes(s, i, straight) || /(?:From|These are) your AI/.test(s.slice(i, i + 110) + (i + 110 >= s.length ? ` ${after}` : "")) || /(?:From your AI|Your AI)[^“”]{0,40}$/.test(s.slice(Math.max(0, i - 90), i));
    if (!marked && !paper(m[0])) out.push({ way, fault: "unmarked", word: m[0], at: near(s, i) });
    if ((straight ? OWNERS : THEIRS).test(by) && (straight || !MARK.test(by))) out.push({ way, fault: "called theirs", word: m[0], at: near(s, i) });
  }
  return out;
}

export function faultsIn(way, said, { html = false, values = [], straight = false } = {}) {
  const out = [];
  let all = String(said ?? "");
  if (html) {
    const top = treeOf(all);
    all = tidy(textOf(top));
    // a paper for a customer carries the words bare, so the screen it is read on says first which are their AI's
    const told = all.match(/Your AI wrote [^.]*\. Read it before this goes to anyone\./)?.[0] ?? "";
    const onPaper = (x, w) => { while (x && x.attrs["data-goes-out"] == null) x = x.up; return Boolean(x) && told.includes(w); };
    const seen = new Set();
    const walk = (x) => {
      for (const [k, v] of Object.entries(x.attrs)) {
        if (!new RegExp(WORD, "i").test(v)) continue;
        if (ALOUD.includes(k)) out.push(...inRun(`${way} [${k}]`, v));
        // a box with their AI's words in it, to be changed: the form says whose they are
        if (k === "value" && x.tag === "input" && !["hidden", "checkbox", "radio"].includes(x.attrs.type)) {
          let f = x; while (f.up && f.tag !== "form") f = f.up;
          if (!MARK.test(textOf(f))) out.push({ way: `${way} [box]`, fault: "unmarked", word: v, at: near(textOf(f), 0) });
        }
      }
      for (const kid of x.kids) {
        if (typeof kid !== "string") { walk(kid); continue; }
        if (!new RegExp(WORD, "i").test(kid)) continue;
        const b = blockOf(x);
        if (seen.has(b)) continue;
        seen.add(b);
        // the mark may stand in the next block along: a note's words, then whose they are
        const kin = b.up?.kids ?? [], next = kin.slice(kin.indexOf(b) + 1).find((y) => typeof y !== "string" || y.trim());
        const own = x.tag === "textarea" ? (() => { let f = x; while (f.up && f.tag !== "form") f = f.up; return MARK.test(textOf(f)) ? "From your AI" : ""; })() : "";
        // only what is said in this block itself, less the blocks inside it
        const flat = (y) => y.kids.map((k) => (typeof k === "string" ? k : BLOCK.has(k.tag) && k.tag !== "a" ? " | " : flat(k))).join("");
        out.push(...inRun(way, tidy(flat(b)), { paper: (w) => onPaper(b, w), after: `${next ? tidy(textOf(next)).slice(0, 60) : ""} ${own}` }));
      }
    };
    walk(top);
  } else out.push(...inRun(way, all, { straight }));
  const shows = new RegExp(`${WORD}(fig|col)`, "i").test(all) || values.some((v) => { const i = all.indexOf(v); return i >= 0 && !/^[\d.,]*\d/.test(all.slice(i + v.length)); });
  if (shows && !all.includes(String(TIMES))) out.push({ way, fault: "no working", word: "", at: near(all, Math.max(0, all.search(new RegExp(`${WORD}(fig|col)`, "i")))) });
  if (/[\uE000-\uF8FF]/.test(all)) out.push({ way, fault: "a mark of ours left in", word: "", at: "" });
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
