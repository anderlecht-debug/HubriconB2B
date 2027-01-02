/**
 * One search box across everything in a business (the guide's and Palantir's Object Explorer: "a search and analysis
 * tool for answering questions about anything in the Ontology", Palantir docs, Object Explorer overview). Words are
 * matched against every thing's name and its words, and against the kinds themselves, so "fryer oil", "Elm Fork" or
 * "suppliers" each find what the owner means. After those come the things meant by another word (lib/trade_words.js:
 * "bolts" finds the hex cap screws), each saying how the word was read. Results come grouped by kind, best first.
 *
 *   searchAll(ont, words, { per, only })   only: one kind, for "See all". { words, kinds: [{ kind, name, total, things: [{ key, title, why }] }], total }
 *   searchScreen(result, { href, told, answer, answered, chips, lists })   the results drawn in the workspace look, under the
 *                                      answer to what was asked (lib/ask_page.js) and what the owner told Hubris;
 *                                      lists: the owner's lists the words name; unseen: what this person is not shown (unseenIn)
 *   unseenIn(whole, ont, more)         "lists" where a whole list with something on it is hidden from this person, "boxes" where only some of what is on one is, "software" where more, or null where
 *                                      they see all of it. whole: the map before what they may not see is taken out; more: software keeps lists that aren't open to them. It never turns on what
 *                                      was looked for, so the words are the same whether or not it is there
 *
 * Pure. Nothing here changes anything.
 */
import { fold } from "./ontology.js";
import { meets, names, nameWords, reader } from "./trade_words.js";
import { BY_AI, kindTile, listTile } from "./icons.js";
import { spelled } from "./spelled.js";
import { asks, small } from "./ask_own.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
/** Kinds whose things are many lines of one thing; searched only when the words name the kind. */
const LINES = new Set(["order_line", "return", "quote_line", "supplier_bill", "purchase_order", "price", "payment"]);
const MAX_WORDS = 80;
/** Kinds whose words name goods, so the trade's words for goods read them. A slip is read in every kind. */
const GOODS = new Set(["item", "quote", "job", "material", "agreed_price", "stock", ...LINES]);

/** Each item's other names: how its suppliers write it on their bills. */
function billedAs(ont) {
  const by = new Map();
  for (const b of ont.things("supplier_bill")) {
    const k = b.item && ont.itemByName(b.code ?? b.item);
    if (k) (by.get(k) ?? by.set(k, new Set()).get(k)).add(b.item);
  }
  return by;
}

/** (kind, thing) => { score, how } when the words mean it and its letters do not match (how: as the owner reads it), or null. */
function byMeaning(ont, rest, said, named) {
  const kinds = Object.keys(ont.kinds).filter((k) => k !== "order" && (!LINES.has(k) || named.includes(k)));
  const text = Object.fromEntries(kinds.map((k) => [k, Object.entries(ont.propertiesOf(k)).filter(([, f]) => f.type === "text").map(([p]) => p)]));
  const billed = billedAs(ont), words = new Map();
  for (const k of kinds) for (const x of ont.things(k)) words.set(x, nameWords([x._title, ...text[k].map((p) => x[p]), ...(k === "item" ? billed.get(x._key) ?? [] : [])].filter(Boolean).join(" , ")));
  // sizes keep their marks here ("1/2"), which the letters' tokens drop; a kind's own name is still left out
  const asked = named.length || asks(said) ? rest.join(" ") : said;
  const meant = reader(words.values())(asked);
  const plain = meant?.map((m) => ({ ...m, any: [] }));
  return (kind, x) => {
    const m = meant && words.has(x) ? meets(GOODS.has(kind) ? meant : plain, words.get(x)) : null;
    if (!m) return null;
    return { score: names(m, x._title) ? -1 : -2, how: !m.said ? "the same words, written another way" : m.slipped ? `spelled close to “${m.said}”` : `fits “${m.said}”` };
  };
}

/** Of the codes asked for, those something here has: Map(code -> (words) => whether they have it). Written just so by any one thing, only that counts; else what goes on from it does too ("WRS-34" finds "WRS-34-20"). */
function codesHeld(ont, codes) {
  const out = new Map();
  if (!codes.length) return out;
  const starts = (v, c) => { for (let i = v.indexOf(c); i >= 0; i = v.indexOf(c, i + 1)) if (!/[a-z0-9]/.test(v[i - 1] ?? " ") && !/[a-z0-9]/.test(v[i + c.length] ?? " ")) return true; return false; }, just = (v, c) => v.includes(c) && v.split(/[\s,;()]+/).includes(c);
  const texts = Object.keys(ont.kinds).filter((k) => !LINES.has(k)).map((k) => [k, Object.entries(ont.propertiesOf(k)).filter(([, f]) => f.type === "text").map(([p]) => p)]), any = (is) => texts.some(([k, ps]) => ont.things(k).some((x) => is(fold(x._title)) || ps.some((p) => x[p] && is(fold(x[p])))));
  for (const c of new Set(codes)) { const is = [just, starts].find((f) => any((v) => f(v, c))); if (is) out.set(c, (v) => is(v, c)); }
  return out;
}

/** Everything in the business that the words find, grouped by kind. */
export function searchAll(ont, words, { per = 6, only = null } = {}) {
  const said = String(words ?? "").slice(0, MAX_WORDS);
  // a code is one word ("WRS-34-20"), once something in the business has it: its parts alone are in too much else ("T1020", "3320")
  const parts = (s) => s.split(/[^a-z0-9#&'.]+/).filter((t) => t.length > 1 || /\d/.test(t)), whole = codesHeld(ont, fold(said).split(/[\s,;()]+/).filter((w) => /[a-z]/.test(w) && /\d/.test(w) && /[a-z0-9][-/._][a-z0-9]/.test(w)));
  const tokens = fold(said).split(/[\s,;()]+/).flatMap((w) => (whole.has(w) ? [w] : parts(w)));
  if (!tokens.length) return { words: said, kinds: [], total: 0 };
  const plural = (k) => [fold(ont.kinds[k].name), fold(ont.kinds[k].plural)];
  // a kind named in the words ("suppliers", "jobs") is listed whole, and its own name is left out of the match
  const named = Object.keys(ont.kinds).filter((k) => plural(k).some((p) => fold(said).includes(p)));
  // a question is looked for by what it asks about: "is" and "on" stand in any note
  const big = asks(said) ? tokens.filter((t) => !small(t)) : tokens, left = big.filter((t) => !named.some((k) => plural(k).some((p) => p.split(" ").includes(t)))), rest = left.length || big.length ? left : tokens;
  // a word is met where a word starts ("rings" is not in "bearings"); a number anywhere in a code ("1213" in "HCS1213")
  const holds = (v, t) => { if (whole.has(t)) return whole.get(t)(v); for (let i = v.indexOf(t); i >= 0; i = v.indexOf(t, i + 1)) if (!i || /\d/.test(t) || !/[a-z0-9]/.test(v[i - 1])) return true; return false; };
  const kinds = [];
  const meaning = rest.length && !rest.some((t) => whole.has(t)) ? byMeaning(ont, rest, said, named) : () => null;
  for (const kind of Object.keys(ont.kinds)) {
    if (LINES.has(kind) && !named.includes(kind)) continue;
    const text = Object.entries(ont.propertiesOf(kind)).filter(([, f]) => f.type === "text").map(([p]) => p);
    const hits = [];
    for (const x of ont.things(kind)) {
      if (!rest.length) { if (named.includes(kind)) hits.push({ x, score: 0, why: null }); continue; }
      const title = fold(x._title);
      const fields = text.map((p) => [p, fold(x[p])]).filter(([, v]) => v);
      if (!rest.every((t) => holds(title, t) || fields.some(([, v]) => holds(v, t)))) {
        const how = meaning(kind, x);
        if (how) hits.push({ x, ...how });
        continue;
      }
      const inTitle = rest.every((t) => holds(title, t));
      const why = inTitle ? null : fields.find(([, v]) => rest.some((t) => holds(v, t)))?.[0] ?? null;
      hits.push({ x, score: (title.startsWith(rest[0]) ? 3 : 0) + (inTitle ? 2 : 0) + (named.includes(kind) ? 1 : 0), why });
    }
    if (!hits.length) continue;
    hits.sort((a, b) => b.score - a.score || String(a.x._title).localeCompare(String(b.x._title)));
    kinds.push({ kind, name: ont.kinds[kind].plural, total: hits.length, best: hits[0].score, all: hits,
      things: hits.slice(0, per).map(({ x, why, how }) => ({ key: x._key, title: x._title, ...(how ? { why: how } : why ? { why: `${spelled(why)}: ${x[why]}` } : {}) })) });
  }
  // the items found reach who supplies them and who buys them, one link away (prices name who pays for what)
  const items = kinds.find((k) => k.kind === "item");
  if (items && rest.length) {
    const found = items.all.map((h) => h.x);
    const near = (kind, reach, said) => {
      if (kinds.some((k) => k.kind === kind)) return;
      const seen = new Map();
      for (const it of found) for (const x of reach(it)) if (!seen.has(x._key)) seen.set(x._key, { key: x._key, title: x._title, why: `${said} ${it._title}` });
      if (seen.size) kinds.push({ kind, name: ont.kinds[kind].plural, total: seen.size, best: -3, things: [...seen.values()].slice(0, per) });
    };
    near("supplier", (it) => ont.linked(it, "bought_from"), "supplies");
    near("customer", (it) => ont.linked(it, "price_item").flatMap((p) => ont.linked(p, "pays")), "buys");
  }
  kinds.sort((a, b) => b.best - a.best || b.total - a.total);
  const shown = kinds.filter((k) => !only || k.kind === only).map(({ best, all, ...k }) => k);
  return { words: said, ...(only ? { only } : {}), kinds: shown, total: shown.reduce((s, k) => s + k.total, 0) };
}

export function unseenIn(whole, ont, more = false) {
  const on = ont.hides ? Object.keys(whole.kinds).filter((k) => whole.things(k).length) : [];
  if (on.some((k) => ont.hides(k))) return "lists"; if (more) return "software";
  return on.some((k) => Object.keys(ont.propertiesOf(k)).some((p) => ont.hides(k, p) && whole.things(k).some((x) => x[p] != null && x[p] !== ""))) ? "boxes" : null;
}
/** Said to somebody who doesn't see all of it, where nothing they may see matches. */
const SETTINGS = "The owner can change that in Settings, under Your people.";
const UNSEEN = { lists: `Some lists are hidden for your role, and it may be on one of them. ${SETTINGS}`, boxes: `Some of what is kept here is hidden for your role, and it may be there. ${SETTINGS}`, software: "Some lists are kept in the owner's software, which isn't open to you, and it may be on one of them. The owner can open it to you." };
const unseenSaid = (unseen) => (unseen ? `<p class="ow-note os-sum" data-unseen>${esc(UNSEEN[unseen])}</p>` : "");

/** What their own software keeps (lib/built/on_map.js find, about), each opening that software. */
export const softCard = (soft, { href = () => "#" } = {}) => soft.map((k) => `<section class="ws-card os-soft"><header class="ws-card-h"><h2 class="os-k">${listTile(k.name, "s")}${esc(k.plural)} in ${esc(k.name)} <span class="om-count">${n(k.total)}</span></h2><a class="ws-label ws-count" href="${esc(href({ piece: k.piece }))}">Open ${esc(k.name)}</a></header>`
  + `<ul class="os-list">${k.lines.map((x) => `<li><a href="${esc(href({ piece: k.piece, ...(x.key ? { at: `${k.kind}/${x.key}` } : {}) }))}"><span class="os-t">${esc(x.title)}</span>${x.why ? `<span class="os-why">${esc(x.why)}</span>` : ""}</a></li>`).join("")}</ul></section>`).join("");

/** The results, grouped by kind, each opening the thing's own page. soft: what the words find in their own software, first. older: the kinds that software keeps now. */
export function searchScreen(r, { href = () => "#", told = "", answer = "", answered = false, chips = "", lists = [], soft = [], older = new Set(), unseen = null } = {}) {
  // the box itself is in the top bar of every screen, with what was asked still in it (lib/owner_page.js FIND)
  if (!r.words) return `<div class="ws-tool-main"></div>`;
  const inSoft = softCard(soft, { href }), total = r.total + soft.reduce((t, k) => t + k.total, 0);
  const groups = inSoft + r.kinds.map((k) => `<section class="ws-card"><header class="ws-card-h"><h2 class="os-k">${kindTile(k.kind, "s")}${esc(k.name)}${older.has(k.kind) ? ", the older list" : ""} <span class="om-count">${n(k.total)}</span></h2>${k.total > k.things.length && !r.only ? `<a class="ws-label ws-count" href="${esc(href({ thing: k.kind, q: r.words }))}">See all ${n(k.total)}</a>` : ""}</header>`
    + `<ul class="os-list">${k.things.map((x) => `<li><a href="${esc(href({ thing: k.kind, key: x.key }))}"><span class="os-t">${esc(x.title)}</span>${x.why ? `<span class="os-why">${esc(x.why)}</span>` : ""}</a></li>`).join("")}</ul></section>`).join("");
  const mine = lists.length ? `<section class="ws-card os-lists"><header class="ws-card-h"><h2 class="os-k">Your lists <span class="om-count">${n(lists.length)}</span></h2></header><ul class="os-list">${lists.map((l) => `<li><a href="${esc(href({ tool: l.name }))}"><span class="os-t">${listTile(l.name, "s")}${esc(l.name)}${l.ai ? BY_AI : ""}</span>${l.asked ? `<span class="os-why">“${esc(l.asked)}”</span>` : ""}</a></li>`).join("")}</ul></section>` : "";
  if ((told || answer || mine) && !total) return `<div class="ws-tool-main">${answer}${mine}${told}${answered ? "" : unseenSaid(unseen)}${answer ? "" : chips}</div>`;
  // names that match come before why there is no answer
  return `<div class="ws-tool-main">${answered ? answer : ""}${mine}${told}<p class="ws-label ws-count os-sum">${total ? `${n(total)} found for “${esc(r.words)}”${r.only && r.kinds[0]?.total > r.kinds[0].things.length ? `, the first ${n(r.kinds[0].things.length)} shown` : ""}` : `Nothing ${unseen ? "you can see here" : "in your business"} matches “${esc(r.words)}”.`}</p>${total ? "" : unseenSaid(unseen) + chips}<div class="os-groups">${groups}</div>${answered ? "" : answer}</div>`;
}
