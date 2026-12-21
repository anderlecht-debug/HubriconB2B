/**
 * One search box across everything in a business (the guide's and Palantir's Object Explorer: "a search and analysis
 * tool for answering questions about anything in the Ontology", Palantir docs, Object Explorer overview). Words are
 * matched against every thing's name and its words, and against the kinds themselves, so "fryer oil", "Elm Fork" or
 * "suppliers" each find what the owner means. Results come grouped by kind, best first.
 *
 *   searchAll(ont, words, { per })   { words, kinds: [{ kind, name, total, things: [{ key, title, why }] }], total }
 *   searchScreen(result, { href, told })   the results drawn in the workspace look, under what the owner told Hubris
 *
 * Pure. Nothing here changes anything.
 */
import { fold } from "./ontology.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
/** Kinds whose things are many lines of one thing; searched only when the words name the kind. */
const LINES = new Set(["order_line", "supplier_bill", "purchase_order", "price", "payment"]);
const MAX_WORDS = 80;

/** Everything in the business that the words find, grouped by kind. */
export function searchAll(ont, words, { per = 6 } = {}) {
  const said = String(words ?? "").slice(0, MAX_WORDS);
  const tokens = fold(said).split(/[^a-z0-9#&'.]+/).filter((t) => t.length > 1 || /\d/.test(t));
  if (!tokens.length) return { words: said, kinds: [], total: 0 };
  const plural = (k) => [fold(ont.kinds[k].name), fold(ont.kinds[k].plural)];
  // a kind named in the words ("suppliers", "jobs") is listed whole, and its own name is left out of the match
  const named = Object.keys(ont.kinds).filter((k) => plural(k).some((p) => fold(said).includes(p)));
  const rest = tokens.filter((t) => !named.some((k) => plural(k).some((p) => p.split(" ").includes(t))));
  const kinds = [];
  for (const kind of Object.keys(ont.kinds)) {
    if (LINES.has(kind) && !named.includes(kind)) continue;
    const text = Object.entries(ont.propertiesOf(kind)).filter(([, f]) => f.type === "text").map(([p]) => p);
    const hits = [];
    for (const x of ont.things(kind)) {
      if (!rest.length) { if (named.includes(kind)) hits.push({ x, score: 0, why: null }); continue; }
      const title = fold(x._title);
      const fields = text.map((p) => [p, fold(x[p])]).filter(([, v]) => v);
      if (!rest.every((t) => title.includes(t) || fields.some(([, v]) => v.includes(t)))) continue;
      const inTitle = rest.every((t) => title.includes(t));
      const why = inTitle ? null : fields.find(([, v]) => rest.some((t) => v.includes(t)))?.[0] ?? null;
      hits.push({ x, score: (title.startsWith(rest[0]) ? 3 : 0) + (inTitle ? 2 : 0) + (named.includes(kind) ? 1 : 0), why });
    }
    if (!hits.length) continue;
    hits.sort((a, b) => b.score - a.score || String(a.x._title).localeCompare(String(b.x._title)));
    kinds.push({ kind, name: ont.kinds[kind].plural, total: hits.length, best: hits[0].score,
      things: hits.slice(0, per).map(({ x, why }) => ({ key: x._key, title: x._title, ...(why ? { why: `${why.replace(/_/g, " ")}: ${x[why]}` } : {}) })) });
  }
  // the items found reach who supplies them and who buys them, one link away (prices name who pays for what)
  const items = kinds.find((k) => k.kind === "item");
  if (items && rest.length) {
    const found = items.things.map((t) => ont.get("item", t.key)).filter(Boolean);
    const near = (kind, reach, said) => {
      if (kinds.some((k) => k.kind === kind)) return;
      const seen = new Map();
      for (const it of found) for (const x of reach(it)) if (!seen.has(x._key)) seen.set(x._key, { key: x._key, title: x._title, why: `${said} ${it._title}` });
      if (seen.size) kinds.push({ kind, name: ont.kinds[kind].plural, total: seen.size, best: -1, things: [...seen.values()].slice(0, per) });
    };
    near("supplier", (it) => ont.linked(it, "bought_from"), "supplies");
    near("customer", (it) => ont.linked(it, "price_item").flatMap((p) => ont.linked(p, "pays")), "buys");
  }
  kinds.sort((a, b) => b.best - a.best || b.total - a.total);
  return { words: said, kinds: kinds.map(({ best, ...k }) => k), total: kinds.reduce((s, k) => s + k.total, 0) };
}

/** The results, grouped by kind, each opening the thing's own page. */
export function searchScreen(r, { href = () => "#", told = "" } = {}) {
  const box = `<form class="os-box" role="search"><input type="search" name="q" value="${esc(r.words)}" placeholder="Search customers, items, suppliers, orders..." aria-label="Search your business"><button type="submit" class="ws-btn ws-btn-1">Search</button></form>`;
  if (!r.words) return `<div class="ws-tool-main">${box}</div>`;
  const groups = r.kinds.map((k) => `<section class="ws-card"><header class="ws-card-h"><h2 class="ws-label">${esc(k.name)} <span class="om-count">${n(k.total)}</span></h2>${k.total > k.things.length ? `<a class="ws-label ws-count" href="${esc(href({ thing: k.kind, q: r.words }))}">See all ${n(k.total)}</a>` : ""}</header>`
    + `<ul class="os-list">${k.things.map((x) => `<li><a href="${esc(href({ thing: k.kind, key: x.key }))}"><span class="os-t">${esc(x.title)}</span>${x.why ? `<span class="os-why">${esc(x.why)}</span>` : ""}</a></li>`).join("")}</ul></section>`).join("");
  if (told && !r.total) return `<div class="ws-tool-main">${box}${told}</div>`;
  return `<div class="ws-tool-main">${box}${told}<p class="ws-label ws-count os-sum">${r.total ? `${n(r.total)} found for “${esc(r.words)}”` : `Nothing in your business matches “${esc(r.words)}”.`}</p><div class="os-groups">${groups}</div></div>`;
}
