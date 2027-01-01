/**
 * What Hubris remembers (docs/build/MEMORY.md): what the owner has told it and the documents they gave it, kept word
 * for word and found again with where each came from. Every answer is the owner's own sentence quoted, never one
 * Hubris wrote, so there is nothing to get wrong but which passage was picked. No AI, no cost, no clock, no network.
 *
 * What it holds:
 *   call      the three answers given on the call (setup.discovery, lib/discovery_carry.js)
 *   gap       what the owner said in Your gaps (setup.gaps, lib/owner_gaps.js)
 *   entered   a note typed with an agreed price, a quote or a job (setup.entered)
 *   note      something the owner told Hubris to remember, about the business or about one thing on the map
 *   document  words pasted in or read from a text file, in passages that keep their line numbers and heading
 * The last two are its own, in setup.memory: { notes: [{ id, words, at, about? }], documents: [{ id, name, text, at }] }.
 * They sit in the setup row because it needs no change to the database; the caps below keep that row small.
 *
 *   keepNote(memory, { words, about, at })     -> { memory, note } or { say }
 *   keepDocument(memory, { name, text, at })   -> { memory, document, replaced } or { say }; the same name replaces it
 *   forget(memory, id)                         -> { memory, gone } or { say }
 *   passagesOf({ setup, discovery })           -> [{ id, kind, words, under, about, at, source, lines? }]
 *   recall(passages, question, { limit, names })
 *                                              -> the passages that answer it, best first, or [] when none does
 *   aboutThing(passages, { kind, key, title }) -> what was said about one thing: noted on it, or naming it
 */
import { discoveryOf } from "./own_propose.js";
import { HEARD } from "./own_intents.js";
import { aiFields, aiText } from "./ai_words.js";
import { localNow } from "./local_time.js";

export const MAX_NOTES = 200, MAX_NOTE = 1000, MIN_NOTE = 3;
export const MAX_DOCUMENTS = 20, MAX_DOCUMENT = 40_000, MAX_ALL = 200_000, MAX_NAME = 120;
const PASSAGE = 420;                 // characters a passage grows to before the next begins
const COVERS = 0.5, NEAR_BEST = 0.5; // how much of the question a passage must hold; how close to the best to be shown

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A day as the owner's calendar has it: a moment is read where they are, a plain date as written. */
function daySaid(at, timeZone) {
  let d = String(at ?? "");
  if (/T/.test(d) && !Number.isNaN(Date.parse(d))) d = localNow(new Date(d), timeZone).date;
  return /^\d{4}-\d{2}-\d{2}/.test(d) ? `${MONTH[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}` : "";
}
const tidy = (s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
const plain = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'");
const same = (a, b) => plain(tidy(a)) === plain(tidy(b));
const listOf = (x) => (Array.isArray(x) ? x : []);
/** What is kept, whatever shape the setup row is in: only notes with words and documents with a name and words. */
export const held = (memory) => ({ notes: listOf(memory?.notes).filter((n) => typeof n?.words === "string"), documents: listOf(memory?.documents).filter((d) => typeof d?.text === "string" && typeof d?.name === "string") });
/** The owner's lines as they typed them: only the space at their ends and empty lines past one are taken off. */
const asTyped = (s) => (typeof s === "string" ? s.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim() : "");

function idOf(...parts) {
  let h = 2166136261;
  for (const ch of parts.join("|")) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

// ── keeping ──
export function keepNote(memory, { words, about = null, at } = {}) {
  const m = held(memory), w = asTyped(words);
  if (w.length < MIN_NOTE) return { say: "Say a little more, so it makes sense when you read it back." };
  if (w.length > MAX_NOTE) return { say: `Keep a note to ${MAX_NOTE.toLocaleString("en-US")} characters. Something longer can be kept as a document.` };
  const on = about?.kind && about?.key ? { kind: String(about.kind), key: String(about.key), title: tidy(about.title) } : null;
  if (m.notes.some((n) => same(n.words, w) && n.about?.key === on?.key && n.about?.kind === on?.kind)) return { say: "You've told me that already, and it's kept." };
  if (m.notes.length >= MAX_NOTES) return { say: `I keep ${MAX_NOTES} notes at most. Take one out, then tell me this.` };
  const note = { id: `n${idOf(at, w, on?.key ?? "")}`, words: w, at, ...(on ? { about: on } : {}) };
  return { memory: { ...m, notes: [...m.notes, note] }, note };
}

export function keepDocument(memory, { name, text, at } = {}) {
  const m = held(memory), called = tidy(name).slice(0, MAX_NAME), raw = typeof text === "string" ? text : "";
  // a PDF, a Word file or a picture read as text: its first bytes or its unreadable characters say so
  if (/^(%PDF|PK\u0003\u0004)/.test(raw) || /[\u0000\ufffd]/.test(raw)) return { say: "I read plain text here. Open the document, copy its words and paste them in." };
  const body = raw.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").trimEnd();
  if (!body.trim()) return { say: "There are no words in that document yet. Paste them in, then keep it." };
  if (!called) return { say: "Give the document a name, so you can tell where an answer came from." };
  if (body.length > MAX_DOCUMENT) return { say: `That document is longer than I take in one go, ${MAX_DOCUMENT.toLocaleString("en-US")} characters. Send it as two, each with its own name.` };
  const rest = m.documents.filter((d) => !same(d.name, called)), replaced = rest.length < m.documents.length;
  if (rest.length >= MAX_DOCUMENTS) return { say: `I keep ${MAX_DOCUMENTS} documents at most. Take one out, then keep this one.` };
  if (rest.reduce((s, d) => s + d.text.length, body.length) > MAX_ALL) return { say: "Your documents are at the most I keep. Take one out, then keep this one." };
  const document = { id: `d${idOf(at, called)}`, name: called, text: body, at };
  return { memory: { ...m, documents: [...rest, document] }, document, replaced };
}

/** A note or a document taken out by its id: its words are gone from the setup, and nothing recalls them again. */
export function forget(memory, id) {
  const m = held(memory), note = m.notes.find((n) => n.id === id), document = m.documents.find((d) => d.id === id);
  if (!note && !document) return { say: "That one isn't kept any more." };
  return { memory: { notes: m.notes.filter((n) => n !== note), documents: m.documents.filter((d) => d !== document) }, gone: note ?? document };
}

// ── passages ──
const caps = (s) => /[A-Z]{3}/.test(s) && s === s.toUpperCase();
const short = (s) => s.split(/\s+/).length <= 8 && s.length <= 80 && !/[.!?;,]$/.test(s);
/**
 * The name a line gives to what follows it, or null. Only a line that plainly is one: marked as one, ending in a colon,
 * all capitals over a line that is not, or short, set apart, and right on top of a sentence. A short line with a blank
 * line under it may as well be a line of its own (how Word pastes a list), so it is never taken for one.
 */
function headingOf(line, before, after) {
  const s = line.trim(), next = after?.trim() ?? "";
  if (!next) return null;
  if (/^#{1,6}\s+\S/.test(s)) return s.replace(/^#+\s+/, "");
  if (s.length > 80 || /^[-*\u2022\u00b7\u2013\uf0b7]|^\d+[.)]|\t| {3,}/.test(s)) return null;
  if (/[^:]:$/.test(s)) return s.slice(0, -1);
  if (caps(s)) return caps(next) ? null : s;
  return !before?.trim() && short(s) && !/\d$/.test(s) && (/[.!?]$/.test(next) || next.length > 60) ? s : null;
}

/** One line too long to quote whole, in pieces that end where a sentence does (or a word, where no sentence ends). */
function pieces(line) {
  if (line.length <= PASSAGE * 2) return [line];
  const out = [];
  for (let rest = line; rest;) {
    if (rest.length <= PASSAGE) { out.push(rest); break; }
    const head = rest.slice(0, PASSAGE), stop = Math.max(head.lastIndexOf(". "), head.lastIndexOf("? "), head.lastIndexOf("! ")) + 1, at = stop > PASSAGE / 3 ? stop : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : PASSAGE;
    out.push(rest.slice(0, at).trim()); rest = rest.slice(at).trim();
  }
  return out;
}

/**
 * A document in passages, each knowing its first and last line and the heading it is under. Every line with a word on it
 * is in a passage or is a passage's heading: a heading with nothing under it is a passage of its own, and short lines
 * set apart by blank ones stay together with what follows them, so a list pasted from Word reads as one.
 */
function passagesIn(text) {
  const lines = text.split("\n"), out = [];
  let head = null, open = null;
  const close = () => {
    if (!open) return;
    // the first passage under a heading counts the heading's own line among its lines
    out.push({ words: open.words.join("\n"), lines: [head && !head.used ? head.line : open.from, open.to], under: head?.words ?? null });
    if (head) head.used = true;
    open = null;
  };
  const endHead = () => { close(); if (head && !head.used) out.push({ words: head.words, lines: [head.line, head.line], under: null }); head = null; };
  lines.forEach((raw, i) => {
    const line = raw.trim(), alone = !lines[i - 1]?.trim();
    if (!line) return;
    const h = headingOf(raw, lines[i - 1], lines[i + 1]?.trim() ? lines[i + 1] : /:$/.test(line) || caps(line) || /^#/.test(line) ? lines.slice(i + 1, i + 4).find((x) => x.trim()) : null);
    if (h) { endHead(); head = { words: h, line: i + 1, used: false }; return; }
    const parts = pieces(line);
    if (parts.length > 1) { close(); for (const words of parts) { open = { words: [words], from: i + 1, to: i + 1, size: words.length, loose: false }; close(); } return; }
    // a new block begins a passage, unless what is open so far is only short lines set apart
    if (open && (open.size + line.length > PASSAGE || (alone && !open.loose))) close();
    open ??= { words: [], from: i + 1, size: 0, loose: true };
    if (!(alone && short(line))) open.loose = false;
    open.words.push(line); open.to = i + 1; open.size += line.length;
  });
  endHead();
  return out;
}

const ENTERED = { agreed_price: ["note", "the agreed price", "id"], quote: ["what", "quote", "quote"], job: ["what", "job", "job"] };

/**
 * Who wrote a field of something entered, as far as the entry shows it. Until 2026-12-23 an entry did not say whether it was
 * typed or came from their AI with a yes, so where any proposal of its was ever kept, nobody is said to have typed that one.
 */
export const unknownHand = (r, setup) => r?.by === "action" && !r.ai && (setup?.proposals_kept ?? []).length > 0;
const wroteIt = (r, field, setup) => (aiFields(r).includes(field) ? "From your AI, kept with" : r.by === "proposal" && !(field in (r.ai ?? {})) ? "Added from a proposal you said yes to, with" : unknownHand(r, setup) ? "Kept with" : "You typed this with");

export function passagesOf({ setup = null, discovery = null } = {}) {
  const m = held(setup?.memory), out = [], zone = setup?.time_zone ?? setup?.timezone ?? "America/Chicago", said = new Map(), day = (at) => { if (!said.has(at)) said.set(at, daySaid(at, zone)); return said.get(at); };
  const heard = discoveryOf(setup?.discovery ?? discovery);
  for (const k of HEARD) if (heard[k]) out.push({ id: `call:${k}`, kind: "call", words: heard[k], under: null, about: null, at: null, source: "Said on the call" });
  // a gap read off a sheet (`of`) is asked for in our words, for their AI: nobody said it
  for (const g of listOf(setup?.gaps)) if (typeof g?.words === "string" && typeof g.of !== "string") out.push({ id: `gap:${g.id}`, kind: "gap", words: g.words, under: null, about: null, at: g.at ?? null, source: `Said in Hubris${g.by?.name ? ` by ${g.by.name}` : ""}${g.at ? `, ${day(g.at)}` : ""}` });
  for (const [kind, [field, called, key]] of Object.entries(ENTERED)) for (const r of listOf(setup?.entered?.[kind])) {
    const words = tidy(r?.[field]);
    if (words) out.push({ id: `${kind}:${r[key]}`, kind: "entered", words: aiFields(r).includes(field) ? aiText(words) : words, under: null, about: { kind, key: String(r[key] ?? ""), title: [r.account, r.item].filter(Boolean).join(", ") }, at: r.day ?? null,
      source: `${wroteIt(r, field, setup)} ${called} ${r[key] ?? ""}`.trim() + (r.day ? `, ${day(r.day)}` : "") });
  }
  for (const n of m.notes) out.push({ id: n.id, kind: "note", words: n.words, under: null, about: n.about ?? null, at: n.at, source: `Your note${n.about?.title ? ` on ${n.about.title}` : ""}, ${day(n.at)}` });
  for (const d of m.documents) for (const p of passagesIn(d.text)) {
    const [a, b] = p.lines;
    out.push({ id: d.id, kind: "document", words: p.words, under: p.under, about: null, at: d.at, lines: p.lines, source: `${d.name}, ${a === b ? `line ${a}` : `lines ${a} to ${b}`}, kept ${day(d.at)}` });
  }
  return out;
}

// ── finding ──
const SMALL = new Set(("a an the and or but if of to in on at by for from with without as is are was were be been am do does did done has have had i i'm me my we we're us our ours you your "
  + "they them their it its this that these those there here what what's which who whom whose when where why how much many can could should would will may must shall not no any some all every each "
  // how a question is put, not what it is about
  + "put take taken took happen happened go goes going went come comes came make makes made use used need needs want wants try something anything nothing someone anyone one ones now then again "
  + "long often usually always never extra kind sort first next show showed work works way i'll we'll it'll don't doesn't can't won't isn't aren't when's who's where's how's there's he she his her him "
  + "about tell told say said says know remember remind give gave get gets got let let's please find show so than then just also ever still into out up down over policy policies rule rules thing things").split(" "));
/** Words of a trade that ask for one another: a question about "freight" is answered by a line about "shipping". */
const ALIKE = [
  ["term", "net", "pay", "payment", "paid"], ["deliver", "delivery", "ship", "shipment", "freight", "truck", "dropoff"],
  ["return", "refund", "rma", "restock", "back"], ["price", "cost", "rate", "charge", "fee"], ["discount", "rebate", "break", "off"],
  ["supplier", "vendor"], ["customer", "account", "client", "buyer"], ["order", "po", "purchase"], ["minimum", "min", "least", "moq", "smallest"],
  ["holiday", "close", "closed", "shut", "christmas", "thanksgiving", "vacation"], ["christmas", "december"], ["buy", "order", "purchase", "source"],
  ["backup", "second", "alternate", "fallback"], ["hold", "stop", "freeze"], ["accept", "take"], ["free", "included", "covered"], ["cutoff", "deadline"], ["hour", "open"], ["renew", "expire"], ["late", "overdue", "delinquent"], ["damage", "broke", "broken", "defect", "defective", "crack"], ["warranty", "guarantee"],
  ["rush", "expedite", "urgent", "hurry", "asap"], ["approve", "approval", "permission", "sign"], ["contact", "call", "phone", "reach"], ["allergy", "allergic"], ["box", "carton", "case", "pack", "package"],
];
/** One word cut to its stem, so "orders", "ordered" and "ordering" meet. */
function stem(w) {
  if (w.length < 4 || /\d/.test(w)) return w;
  let s = w.replace(/'s?$/, "");
  s = s.replace(/ies$/, "y").replace(/(ss|sh|ch|x|z)es$/, "$1").replace(/([^s])s$/, "$1");
  const cut = s.replace(/(ing|ed)$/, "");
  if (cut !== s && cut.length >= 3 && /[aeiouy]/.test(cut)) s = cut.replace(/([^aeiouls])\1$/, "$1");
  return s.length > 4 ? s.replace(/e$/, "") : s;
}
const FAMILY = new Map();
ALIKE.forEach((g, i) => g.forEach((w) => FAMILY.set(stem(w), [...(FAMILY.get(stem(w)) ?? []), i])));
const wordsOf = (s) => plain(s).replace(/(\d),(?=\d{3})/g, "$1").split(/[^a-z0-9.%&']+/).map((w) => w.replace(/^[.'&]+|[.'&]+$/g, "")).filter(Boolean);
const stemsOf = (s) => wordsOf(s).filter((w) => !SMALL.has(w)).map(stem);
/** One word grown from another ("renewal" from "renew", "approval" from "approve"): five letters the same, and little after. */
const grown = (a, b) => { const n = Math.min(a.length, b.length); return n >= 5 && Math.abs(a.length - b.length) <= 3 && (a.startsWith(b) || b.startsWith(a)); };
const kin = (a, b) => grown(a, b) || (FAMILY.get(a) ?? []).some((i) => (FAMILY.get(b) ?? []).includes(i));
const ALIKE_WORTH = 0.6;

/**
 * A question that names one of the owner's customers or suppliers in full is about that one: a passage counts only if it
 * names them too, in full or by a first word nobody else on the list has. So "Alder Mechanical" never brings back what
 * was said about Alder Fabrication, and "Calloway takes Tuesdays" is still found for Calloway Precision.
 */
function aboutNamed(question, names) {
  const said = (s) => ` ${wordsOf(s).join(" ")} `, q = said(question);
  const all = [...new Set(names.map((n) => said(n)))].filter((n) => n.trim().length >= 4), asked = all.filter((n) => q.includes(n));
  if (!asked.length) return () => true;
  const firstOf = (n) => n.trim().split(" ")[0], alone = (w) => w.length >= 4 && !SMALL.has(w) && all.filter((n) => n.includes(` ${w} `)).length === 1;
  return (p) => { const t = said(`${p.under ?? ""} ${p.words} ${p.about?.title ?? ""}`); return asked.some((n) => t.includes(n) || (alone(firstOf(n)) && t.includes(` ${firstOf(n)} `))); };
}

/**
 * The passages that answer a question, best first. A word few passages hold counts for more than one many hold, a word
 * nothing holds counts as much as the rarest one held: so a question about something never told finds nothing, rather than the nearest
 * thing to it. Of two passages that answer it as well, the one told last comes first.
 */
export function recall(passages, question, { limit = 5, names = [] } = {}) {
  passages = passages.filter(aboutNamed(String(question ?? ""), names));
  const asked = [...new Set(stemsOf(String(question ?? "").slice(0, 300)))];
  if (!asked.length || !passages.length) return [];
  const read = passages.map((p) => ({ p, body: stemsOf(p.words), near: new Set(stemsOf(`${p.under ?? ""} ${p.about?.title ?? ""} ${p.kind === "document" ? p.source.split(", line")[0] : ""}`)) }))
    .map((r) => ({ ...r, all: new Set([...r.body, ...r.near]) }));
  const worth = (has) => 1 + Math.log((passages.length + 1) / (Math.max(has, 1) + 1));
  const words = asked.map((w) => {
    const hold = read.map((r) => (r.all.has(w) ? 1 : [...r.all].some((x) => kin(w, x)) ? ALIKE_WORTH : 0));
    return { w, hold, worth: worth(hold.filter(Boolean).length) };
  });
  const total = words.reduce((s, x) => s + x.worth, 0);
  const found = read.map((r, i) => {
    const got = words.reduce((s, x) => s + x.worth * x.hold[i], 0);
    // of two that hold the same words, the shorter says less else
    return { p: r.p, covers: got / total, score: (got / total) * (1 + 0.15 / (1 + r.body.length / 20)) };
  }).filter((x) => x.covers >= COVERS).sort((a, b) => b.score - a.score || String(b.p.at ?? "").localeCompare(String(a.p.at ?? "")));
  return found.filter((x) => x.score >= found[0].score * NEAR_BEST).slice(0, limit).map((x) => x.p);
}

/**
 * What was said about one thing on the map: noted on its page, or naming it in full. Newest first. A note kept on
 * another thing of the same name (two customers' orders under one number) is about that one, not this.
 */
export function aboutThing(passages, { kind, key, title } = {}) {
  const name = wordsOf(title).join(" ");
  const names = (p) => name.length >= 4 && ` ${wordsOf(`${p.under ?? ""} ${p.words}`).join(" ")} `.includes(` ${name} `);
  return passages.filter((p) => (p.about?.kind === kind && p.about?.key === key) || (p.kind !== "entered" && !(p.about?.kind === kind && String(p.about.title) === String(title)) && names(p)))
    .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
}
