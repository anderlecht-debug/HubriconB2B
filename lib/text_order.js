/**
 * Orders that arrive as words: a buyer's text, an email, what a voicemail said, read into a clean order at the
 * account's own prices, so nobody types it again (the founder, 2026-12-07: "build out what they need"; the gap
 * distributors name first is re-keying orders that came by text, voicemail or email). Pure: the distributor's
 * own invoice lines and the message in, a draft out. Nothing is guessed silently: a word it cannot place is
 * shown, an item it cannot tell apart is asked, and a line with no number takes the account's usual one and
 * says so.
 *
 *   readTextOrder(text, { rows, account, asOf, hidden, out, sign, delivery })
 *     -> { account, named, candidates, lines, ask, unread, total, reply, sign }
 *   catalogueOf(rows, account, { asOf, hidden, out })  every item as this account can order it, at its price
 *   replyFor(lines, { delivery, sign, link })           the reply again, after the owner changes a count; with the
 *                                                       buyer's ordering link when one is out, so next time they tap
 *   exampleMessage(rows)                                a message as the biggest account might send it, for the box
 *
 *   account     the account the message is from: the one chosen, or the one it names, or null
 *   named       true when the account came from the message itself
 *   candidates  when no account is found, the accounts the owner picks from (most orders first)
 *   lines       [{ item, name, qty, cents, from: "said" | "usual" | "last order", first }]: first is true for an
 *               item this account has never ordered, priced at the last price any account paid
 *   ask         [{ said, qty, options: [{ item, name, cents, usual, first }] }]: words that fit more than one item, with
 *               the count the message gave them (or null)
 *   unread      [words]: the parts of the message it could not place
 *   reply       the confirmation for the owner to send back from their own phone (the software sends no texts)
 */
import { lastOrderOf, lastPaid, usualsOf } from "./ordering.js";

/** The longest message read: a long email thread is cut here, never read whole. */
export const TEXT_MAX = 4000;

const itemOf = (r) => r.code ?? r.what;
const unitOf = (r) => (r.unitCents != null ? r.unitCents : r.qty ? Math.round(r.cents / r.qty) : r.cents);

/** Words that say how much or how it comes, never which item. */
const UNITS = new Set(["case", "cs", "bag", "box", "jug", "can", "pack", "pk", "ct", "count", "lb", "lbs", "pound", "oz", "ounce", "in", "inch",
  "gal", "gallon", "dozen", "doz", "block", "unit", "ea", "each", "x", "#"]);
/** Words that carry no item: greetings, glue, the order's own talk. */
const GLUE = new Set(["a", "an", "the", "of", "and", "or", "for", "to", "me", "my", "we", "us", "our", "i", "im", "it", "its", "is", "be", "this", "that",
  "please", "pls", "plz", "thanks", "thank", "thx", "you", "hi", "hey", "hello", "morning", "good", "need", "needs", "want", "get", "send", "can",
  "could", "would", "will", "with", "on", "at", "by", "from", "also", "too", "plus", "more", "some", "just", "add", "order", "orders", "usual", "same",
  "as", "last", "time", "week", "again", "like", "tomorrow", "today", "thursday", "friday", "monday", "tuesday", "wednesday", "saturday", "sunday",
  "here", "there", "thats", "all", "if", "do", "have", "got", "your", "yall", "y'all", "so", "ok", "okay", "but", "not", "no", "yes", "up", "out",
  "delivery", "deliver", "drop", "next", "this", "it's", "i'm", "let", "know", "see", "much", "appreciate", "hope", "well", "great", "regard", "regards",
  "best", "cheers", "sent", "iphone", "re", "fw", "fwd", "subject", "only", "instead", "extra", "than"]);
const WORD_NO = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15,
  twenty: 20, a: 1, an: 1, couple: 2, pair: 2 };

/** "Tomatoes" and "tomato", "gloves" and "glove", "boxes" and "box" read as one word. */
export function stem(w) {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(?:oes|xes|ches|shes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/**
 * The message as words, each with its place, possessives dropped ("Joe's" reads "joe"). brk marks a word that
 * follows a comma, a full stop or a new line: a count never reaches back across one.
 */
function wordsOf(text) {
  const out = [];
  const re = /#?\d+(?:\.\d+)?|[a-z]+(?:['’][a-z]+)?/g;
  const s = String(text ?? "").toLowerCase().replace(/[‐-―]/g, "-").replace(/-/g, " ");
  let m, end = 0;
  while ((m = re.exec(s))) {
    const raw = m[0].replace(/['’]s$/, "").replace(/['’]/g, "");
    out.push({ raw, w: /^#?\d/.test(raw) ? raw : stem(raw), at: m.index, brk: /[,;.!?\n]/.test(s.slice(end, m.index)) });
    end = m.index + m[0].length;
  }
  return out;
}

/** An item's naming words: the part of its name before the first comma, units and numbers left out ("Fryer oil, 35 lb jug" -> fryer, oil). */
function headOf(name) {
  const head = String(name).split(",")[0];
  return [...new Set(wordsOf(head).map((t) => t.w).filter((w) => !/^#?\d/.test(w) && !UNITS.has(w) && !GLUE.has(w)))];
}

const nameWords = (name) => wordsOf(name).map((t) => t.w).filter((w) => !/^#?\d/.test(w) && !["the", "and", "co", "inc", "llc", "ltd", "company", "of"].includes(w));

/**
 * The account a message names: the one most of whose name words it uses, if it is the only one at that mark and
 * at least one of those words is in no other account's name.
 */
export function accountNamed(text, accounts) {
  const said = new Set(wordsOf(text).map((t) => t.w));
  // a word in more than one account's name ("diner", "cafe") never names one on its own
  const seen = new Map();
  for (const a of accounts) for (const w of new Set(nameWords(a))) seen.set(w, (seen.get(w) ?? 0) + 1);
  let best = [], top = 0;
  for (const a of accounts) {
    const ws = nameWords(a);
    if (!ws.length || !ws.some((w) => said.has(w) && seen.get(w) === 1)) continue;
    const hit = ws.filter((w) => said.has(w)).length / ws.length;
    if (hit > top) { top = hit; best = [a]; } else if (hit === top && hit > 0) best.push(a);
  }
  return top >= 0.5 && best.length === 1 ? best[0] : null;
}

/** A number the message says, or null: digits, "two", "a couple", "x4". A number that names a size ("50 lb", "#10") is not a count. */
function countAt(words, i) {
  const t = words[i];
  if (!t) return null;
  const next = words[i + 1]?.w;
  if (/^\d+$/.test(t.raw) && !UNITS.has(next ?? "")) return Number(t.raw);
  if (/^\d+$/.test(t.raw) && ["case", "cs", "bag", "box", "jug", "can", "pack", "pk", "block", "unit", "ea", "each"].includes(next)) return Number(t.raw);
  if (t.raw in WORD_NO && t.raw !== "a" && t.raw !== "an") return WORD_NO[t.raw];
  if ((t.raw === "a" || t.raw === "an") && next && next !== "lot" && next !== "few") return 1;
  return null;
}

/**
 * Where each item is named: runs of the item's naming words next to each other. Each word goes to the item
 * that claims the most of its own naming words there; a tie between items this account orders and items it
 * doesn't goes to its own; any other tie is asked.
 */
function mentionsOf(words, catalogue) {
  const claims = [];
  for (const it of catalogue) {
    const head = new Set(it.head);
    for (let i = 0; i < words.length; i++) {
      if (!head.has(words[i].w)) continue;
      let j = i;
      const got = new Set([words[i].w]);
      while (j + 1 < words.length && head.has(words[j + 1].w) && !got.has(words[j + 1].w)) { j++; got.add(words[j].w); }
      claims.push({ it, from: i, to: j, n: got.size, share: got.size / head.size });
      i = j;
    }
  }
  // the strongest claim on each span wins; a word claimed by a stronger span elsewhere is not claimed twice
  claims.sort((a, b) => b.n - a.n || b.share - a.share || (b.it.own - a.it.own) || a.from - b.from);
  const taken = new Map();
  const mentions = [];
  for (const c of claims) {
    let clash = null;
    for (let k = c.from; k <= c.to; k++) if (taken.has(k)) { clash = taken.get(k); break; }
    if (clash) {
      // an equal claim on the same words by another item: a question, unless one is this account's own
      if (clash.from === c.from && clash.to === c.to && clash.n === c.n && clash.share === c.share && clash.it.own === c.it.own) clash.also.push(c.it);
      continue;
    }
    const m = { ...c, also: [] };
    for (let k = c.from; k <= c.to; k++) taken.set(k, m);
    mentions.push(m);
  }
  return mentions.sort((a, b) => a.from - b.from);
}

/**
 * Every item the distributor sells, as one account can order it: at the price that account last paid, or, for an
 * item it never ordered, the last price any account paid. Hidden and sold-out items are left out. The draft and the
 * placed order are both priced from this, so the browser never sets a price.
 */
export function catalogueOf(rows, account, { asOf = null, hidden = [], out = [] } = {}) {
  const no = new Set([...hidden, ...out]);
  const own = new Map(usualsOf(rows, account, { asOf, hidden, out }).map((u) => [u.item, u]));
  const last = [...lastPaid(rows)].filter(([k]) => !no.has(k)).map(([k, r]) => ({ item: k, name: r.what, cents: unitOf(r) }));
  return last.map((x) => {
    const u = own.get(x.item);
    return { item: x.item, name: u?.name ?? x.name, cents: u ? u.cents : x.cents, usual: u?.usual ?? null, own: u ? 1 : 0, head: headOf(u?.name ?? x.name) };
  });
}

const SAME = /\b(?:same as (?:last|usual|before|always)|the usual|my usual|our usual|usual order|same order|same thing|repeat)\b/i;

export function readTextOrder(text, { rows = [], account = null, asOf = null, hidden = [], out = [], sign = "", delivery = null, linkFor = () => null } = {}) {
  const counts = new Map();
  for (const r of rows) counts.set(r.who, (counts.get(r.who) ?? 0) + 1);
  const accounts = [...counts.keys()];
  const chosen = account && counts.has(account) ? account : null;
  const named = chosen ? null : accountNamed(text, accounts);
  const who = chosen ?? named;
  if (!who) {
    return { account: null, named: false, candidates: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([a]) => a),
      lines: [], ask: [], unread: [], total: 0, reply: null };
  }

  const catalogue = catalogueOf(rows, who, { asOf, hidden, out }).filter((x) => x.head.length);

  const words = wordsOf(text);
  const nameW = new Set(nameWords(who));
  // the person who wrote it ("it's Maria from Joe's") is no item
  for (const [, n] of String(text ?? "").matchAll(/(?:^|[^a-z])(?:it['’]?s|this is|it is)\s+([a-z]+)/gi)) nameW.add(stem(n.toLowerCase()));
  // the account's own name where the message says it ("it's Joe's Welding Co."): its words are no item and nothing unread,
  // even a word an item shares ("welding")
  for (const t of wordsOf(who)) nameW.add(t.w);
  const own = wordsOf(who).map((t) => t.w), inName = new Set();
  for (let i = 0; own.length && i + own.length <= words.length; i++) {
    if (own.every((w, j) => words[i + j].w === w)) for (let j = 0; j < own.length; j++) inName.add(i + j);
  }
  const mentions = mentionsOf(words, catalogue).filter((m) => { for (let k = m.from; k <= m.to; k++) if (!inName.has(k)) return true; return false; });
  const used = new Set();
  for (const m of mentions) for (let k = m.from; k <= m.to; k++) used.add(k);

  const lines = new Map();
  const add = (it, qty, from) => {
    const l = lines.get(it.item);
    if (l) { l.qty += qty; if (from === "said") l.from = "said"; return; }
    lines.set(it.item, { item: it.item, name: it.name, qty, cents: it.cents, from, first: !it.own });
  };
  const ask = [];

  // "same as last time": the last order, then anything said on top of it
  const same = SAME.test(text) ? lastOrderOf(rows, who, { asOf, hidden, out }) : null;
  if (same) for (const l of same.lines) add({ ...l, own: 1 }, l.qty, "last order");

  // the counts, in two passes: first the nearest number before each item, back to the item before it; then, for an
  // item still without one, a number right after it ("oil x4", "salsa: 2") that no item took
  const qtys = mentions.map(() => null);
  mentions.forEach((m, n) => {
    const floor = n ? mentions[n - 1].to + 1 : 0;
    for (let k = m.from - 1; k >= floor && qtys[n] == null && !words[k + 1].brk; k--) if (!used.has(k)) { const q = countAt(words, k); if (q != null) { qtys[n] = q; used.add(k); } }
  });
  mentions.forEach((m, n) => {
    if (qtys[n] != null) return;
    const ceil = n + 1 < mentions.length ? mentions[n + 1].from : words.length;
    for (let k = m.to + 1; k < Math.min(ceil, m.to + 4) && qtys[n] == null && !words[k].brk; k++) {
      if (used.has(k)) continue;
      const t = words[k];
      if (t.w === "x" && /^\d+$/.test(words[k + 1]?.raw ?? "") && !used.has(k + 1)) { qtys[n] = Number(words[k + 1].raw); used.add(k); used.add(k + 1); }
      else if (/^\d+$/.test(t.raw) && !UNITS.has(words[k + 1]?.w ?? "")) { qtys[n] = Number(t.raw); used.add(k); }
    }
  });

  mentions.forEach((m, n) => {
    if (m.also.length) {
      ask.push({ said: words.slice(m.from, m.to + 1).map((t) => t.raw).join(" "), qty: qtys[n] >= 1 && qtys[n] <= 999 ? qtys[n] : null,
        options: [m.it, ...m.also].map((x) => ({ item: x.item, name: x.name, cents: x.cents, usual: x.usual ?? 1, first: !x.own })).sort((a, b) => a.name.localeCompare(b.name)) });
      return;
    }
    const qty = qtys[n] != null && qtys[n] >= 1 && qtys[n] <= 999 ? qtys[n] : null;
    if (qty != null) {
      // a count said on top of "the same as last time" replaces that line's count, it doesn't add to it
      if (same && lines.get(m.it.item)?.from === "last order") lines.delete(m.it.item);
      add(m.it, qty, "said");
    } else if (!lines.has(m.it.item)) add(m.it, m.it.usual ?? 1, "usual");
  });

  // what it could not place: runs of words that are no item, no count, no glue, and not the account's own name
  const unread = [];
  let run = [];
  const flush = () => { if (run.length) unread.push(run.join(" ")); run = []; };
  words.forEach((t, k) => {
    const skip = used.has(k) || GLUE.has(t.w) || GLUE.has(t.raw) || UNITS.has(t.w) || nameW.has(t.w) || /^#?\d/.test(t.raw) || t.raw.length < 2;
    if (skip) flush(); else run.push(t.raw);
  });
  flush();

  const list = [...lines.values()];
  const link = linkFor(who) ?? null;
  return { account: who, named: Boolean(named), candidates: [], lines: list, ask, unread, total: totalOf(list), reply: replyFor(list, { delivery, sign, link, ask, unread }), sign, link };
}

export const totalOf = (lines = []) => lines.reduce((s, l) => s + l.qty * l.cents, 0);

/**
 * The reply the owner sends back from their own phone: what is in the order, the day it comes, a question for each
 * word that fits two items, and the owner's word to check on what it couldn't place, so the reply never says an order
 * is complete when it isn't. Then the buyer's link, when theirs is out, and the sign-off.
 */
export function replyFor(lines = [], { delivery = null, sign = "", link = null, ask = [], unread = [] } = {}) {
  if (!lines.length && !ask.length) return null;
  const head = (n) => String(n).split(",")[0].toLowerCase();
  const join = (xs, word) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${word} ${xs.at(-1)}`);
  const parts = [lines.length
    ? `Got it, thanks: ${lines.map((l) => `${l.qty} × ${head(l.name)}`).join(", ")}.${delivery ? ` It comes ${delivery}.` : ""}`
    : "Thanks."];
  for (const a of ask) parts.push(`Which ${a.said} did you mean: ${join(a.options.map((o) => head(o.name)), "or")}?`);
  if (unread.length) {
    const what = join(unread, "and");
    parts.push(`${what[0].toUpperCase()}${what.slice(1)}: I'll check on ${unread.length === 1 ? "that" : "those"} and come back to you.`);
  }
  if (link) parts.push(`Next time you can order here in two taps: ${link}`);
  return `${parts.join(" ")}${sign ? `\n${sign}` : ""}`;
}

/** A message as the business's biggest account might send it: the box's example, in the owner's own items. */
export function exampleMessage(rows = []) {
  const counts = new Map();
  for (const r of rows) counts.set(r.who, (counts.get(r.who) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  if (!top) return null;
  const us = usualsOf(rows, top).slice(0, 2);
  if (!us.length) return null;
  return `Hi, this is ${top}. Can I get ${us.map((u) => `${u.usual} ${String(u.name).split(",")[0].toLowerCase()}`).join(" and ")}?`;
}
