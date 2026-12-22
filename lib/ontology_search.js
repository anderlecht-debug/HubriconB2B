/**
 * One search box across everything in a business (the guide's and Palantir's Object Explorer: "a search and analysis
 * tool for answering questions about anything in the Ontology", Palantir docs, Object Explorer overview). Words are
 * matched against every thing's name and its words, and against the kinds themselves, so "fryer oil", "Elm Fork" or
 * "suppliers" each find what the owner means. After those come the things meant by another word (lib/trade_words.js:
 * "bolts" finds the hex cap screws), each saying how the word was read. Results come grouped by kind, best first.
 *
 *   searchAll(ont, words, { per, only })   only: one kind, for "See all". { words, kinds: [{ kind, name, total, things: [{ key, title, why }] }], total }
 *   searchScreen(result, { href, told, lists })   the results drawn in the workspace look, under what the owner told Hubris
 *
 * Pure. Nothing here changes anything.
 */
import { fold } from "./ontology.js";
import { meets, names, nameWords, reader } from "./trade_words.js";
import { glyph, kindTile, listTile } from "./icons.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
/** Kinds whose things are many lines of one thing; searched only when the words name the kind. */
const LINES = new Set(["order_line", "quote_line", "supplier_bill", "purchase_order", "price", "payment"]);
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
  const asked = named.length ? rest.join(" ") : said;
  const meant = reader(words.values())(asked);
  const plain = meant?.map((m) => ({ ...m, any: [] }));
  return (kind, x) => {
    const m = meant && words.has(x) ? meets(GOODS.has(kind) ? meant : plain, words.get(x)) : null;
    if (!m) return null;
    return { score: names(m, x._title) ? -1 : -2, how: !m.said ? "the same words, written another way" : m.slipped ? `spelled close to “${m.said}”` : `fits “${m.said}”` };
  };
}

/** Everything in the business that the words find, grouped by kind. */
export function searchAll(ont, words, { per = 6, only = null } = {}) {
  const said = String(words ?? "").slice(0, MAX_WORDS);
  const tokens = fold(said).split(/[^a-z0-9#&'.]+/).filter((t) => t.length > 1 || /\d/.test(t));
  if (!tokens.length) return { words: said, kinds: [], total: 0 };
  const plural = (k) => [fold(ont.kinds[k].name), fold(ont.kinds[k].plural)];
  // a kind named in the words ("suppliers", "jobs") is listed whole, and its own name is left out of the match
  const named = Object.keys(ont.kinds).filter((k) => plural(k).some((p) => fold(said).includes(p)));
  const rest = tokens.filter((t) => !named.some((k) => plural(k).some((p) => p.split(" ").includes(t))));
  // a word is met where a word starts ("rings" is not in "bearings"); a number anywhere in a code ("1213" in "HCS1213")
  const holds = (v, t) => { for (let i = v.indexOf(t); i >= 0; i = v.indexOf(t, i + 1)) if (!i || /\d/.test(t) || !/[a-z0-9]/.test(v[i - 1])) return true; return false; };
  const kinds = [];
  const meaning = rest.length ? byMeaning(ont, rest, said, named) : () => null;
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
      things: hits.slice(0, per).map(({ x, why, how }) => ({ key: x._key, title: x._title, ...(how ? { why: how } : why ? { why: `${why.replace(/_/g, " ")}: ${x[why]}` } : {}) })) });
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

/** The search field, in the white band that runs across the top of every screen of the map. */
export const searchBand = ({ words = "", says = "Search customers, items, suppliers, orders...", hook = "" } = {}) =>
  `<div class="os-band"><form class="os-box${hook ? " ob-search" : ""}" role="search"${hook}><span class="os-i">${glyph("search")}</span><input type="search" name="q" value="${esc(words)}" placeholder="${esc(says)}" aria-label="Search your business"><button type="submit" class="ws-btn">Search</button></form></div>`;

/** The results, grouped by kind, each opening the thing's own page. */
export function searchScreen(r, { href = () => "#", told = "", lists = [] } = {}) {
  const box = searchBand({ words: r.words });
  if (!r.words) return box;
  const groups = r.kinds.map((k) => `<section class="ws-card"><header class="ws-card-h"><h2 class="os-k">${kindTile(k.kind, "s")}${esc(k.name)} <span class="om-count">${n(k.total)}</span></h2>${k.total > k.things.length && !r.only ? `<a class="ws-label ws-count" href="${esc(href({ thing: k.kind, q: r.words }))}">See all ${n(k.total)}</a>` : ""}</header>`
    + `<ul class="os-list">${k.things.map((x) => `<li><a href="${esc(href({ thing: k.kind, key: x.key }))}"><span class="os-t">${esc(x.title)}</span>${x.why ? `<span class="os-why">${esc(x.why)}</span>` : ""}</a></li>`).join("")}</ul></section>`).join("");
  const mine = lists.length ? `<section class="ws-card os-lists"><header class="ws-card-h"><h2 class="os-k">Your lists <span class="om-count">${n(lists.length)}</span></h2></header><ul class="os-list">${lists.map((l) => `<li><a href="${esc(href({ tool: l.name }))}"><span class="os-t">${listTile(l.name, "s")}${esc(l.name)}</span>${l.asked ? `<span class="os-why">“${esc(l.asked)}”</span>` : ""}</a></li>`).join("")}</ul></section>` : "";
  if ((told || mine) && !r.total) return `${box}<div class="os-main">${mine}${told}</div>`;
  return `${box}<div class="os-main">${mine}${told}<p class="ws-label ws-count os-sum">${r.total ? `${n(r.total)} found for “${esc(r.words)}”${r.only && r.kinds[0].total > r.kinds[0].things.length ? `, the first ${n(r.kinds[0].things.length)} shown` : ""}` : `Nothing in your business matches “${esc(r.words)}”. Try part of a name, or an order number.`}</p><div class="os-groups">${groups}</div></div>`;
}
