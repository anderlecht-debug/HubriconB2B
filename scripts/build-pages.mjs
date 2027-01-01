// Bakes the shared shell and each page's own blocks into the pages that carry them.
//
//   node scripts/build-pages.mjs                 rewrite every page in PAGES, and sitemap.xml
//   node scripts/build-pages.mjs --check         exit 1 if any page is out of date
//   node scripts/build-pages.mjs --only=a.html   rewrite one page (two people building at once don't cross)
//
// On each page it replaces whatever sits between <!-- build:NAME --> and <!-- /build:NAME --> with the block of that
// name (scripts/site-blocks.mjs: the head's shell, the bar and header, the footer; scripts/pages-v2.mjs: the home
// page, /offer, /how-it-works), fills every element marked data-fill="key" with the figure it names (data/offer.json),
// so no number on a page is typed by hand, writes the FAQPage structured data from the questions as the page shows
// them, and keeps a page's modulepreload hints to exactly the modules its script asks for at once. scripts/build-pages.test.mjs runs the --check path, so a stale page fails CI.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importsOf, resolve } from "./browser-graph.mjs";
import { closeBlocks, siteBlocks } from "./site-blocks.mjs";
import { VALUE, homeBlocks, offerBlocks, howBlocks, startBlocks } from "./pages-v2.mjs";
import { homeBlocks7, hubrisBlocks } from "./pages-home.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

export function figures() {
  const home = homeBlocks();
  return {
    blocks: { ...home.blocks, ...homeBlocks7(), ...hubrisBlocks(), ...offerBlocks(), ...howBlocks(), ...startBlocks(), ...siteBlocks(),
      "close-who": closeBlocks(VALUE, "who"), "close-your-data": closeBlocks(VALUE, "your-data") },
    fill: { ...home.fill },
  };
}

const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
const text = (html) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

function faqJsonLd(html) {
  const faq = html.match(/<section[^>]*id="faq"[\s\S]*?<\/section>/);
  if (!faq) throw new Error("no FAQ section");
  const items = [...faq[0].matchAll(/<details[^>]*data-q="[^"]+"[^>]*>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map(([, q, a]) => ({ "@type": "Question", name: text(q), acceptedAnswer: { "@type": "Answer", text: text(a) } }));
  return `<script type="application/ld+json">\n${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items }, null, 2)}\n</script>`;
}

/** The words a visitor sees on load: no head, scripts, styles, hidden sections, closed folds or picture titles. */
export function visibleWords(html) {
  let b = html.slice(html.indexOf("<body"));
  b = b.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ");
  b = b.replace(/<(section|div)\b[^>]*\bhidden\b[^>]*>[\s\S]*?<\/\1>/g, " ");
  b = b.replace(/(<details[^>]*>\s*<summary>[\s\S]*?<\/summary>)[\s\S]*?<\/details>/g, "$1");
  b = b.replace(/<(title|desc)\b[^>]*>[\s\S]*?<\/\1>/g, " ");
  return text(b).split(" ").filter((w) => /[\p{L}\p{N}$]/u.test(w)).length;
}
/** The words a visitor reads in the page's own content: <main>, without the bar, the header or the footer. */
export function mainWords(html) {
  const i = html.indexOf("<main"), j = html.indexOf("</main>");
  return i < 0 || j < 0 ? 0 : visibleWords("<body>" + html.slice(i, j));
}

/** A page's modulepreload hints, where it has any: every module its script asks for before anything is pressed, no more. */
function hinted(html, name) {
  const line = (p) => `<link rel="modulepreload" href="/${p}">`, had = [...html.matchAll(/<link rel="modulepreload" href="\/([^"]+)">/g)].map((m) => m[1]);
  if (!had.length) return html;
  const now = [], walk = (p) => { if (now.includes(p)) return; now.push(p); for (const i of importsOf(read(p))) if (!i.later) walk(resolve(i.spec, p).path); };
  for (const [, src] of html.matchAll(/<script type="module" src="([^"]+)"/g)) walk(resolve(src, name).path);
  const keep = [...had.filter((p) => now.includes(p)), ...now.filter((p) => !had.includes(p))];
  return html.replace(/(?:<link rel="modulepreload" href="[^"]+">\n?)+/, `${keep.map(line).join("\n")}\n`);
}

/** One page, rebuilt. */
export function build(html, built, { name = "page" } = {}) {
  let out = html.replace(/(<!-- build:([a-z0-9-]+) -->)[\s\S]*?(<!-- \/build:\2 -->)/g, (whole, a, block, z) => {
    if (block === "faq-jsonld") return whole;
    if (!(block in built.blocks)) throw new Error(`${name}: build:${block} has no block`);
    return `${a}${built.blocks[block]}${z}`;
  });
  out = out.replace(/(<([a-z0-9]+)\b[^>]*\bdata-fill="([a-z0-9_]+)"[^>]*>)([^<]*)(<\/\2>)/g, (_, open, _tag, key, _old, close) => {
    if (!(key in built.fill)) throw new Error(`${name}: data-fill="${key}" has no figure`);
    return `${open}${built.fill[key]}${close}`;
  });
  out = out.replace(/(<!-- build:faq-jsonld -->)[\s\S]*?(<!-- \/build:faq-jsonld -->)/, (_, a, z) => `${a}\n${faqJsonLd(out)}\n${z}`);
  return hinted(out, name);
}

/** Every page the build writes. `sitemap: false` keeps a page out of the sitemap whatever its robots tag says. */
export const PAGES = [
  { file: "index.html" },
  { file: "how-it-works.html" },
  // the systems underneath, one row each
  { file: "platform.html" },
  { file: "poneglyph.html" },
  { file: "argo.html" },
  { file: "hermes.html" },
  // who we serve, and who we are hiring
  { file: "who-we-serve.html" },
  { file: "careers.html" },
  // the engine's own page
  { file: "hubris.html" },
  { file: "offer.html" },
  { file: "your-data.html" },
  { file: "terms.html" },
  { file: "privacy.html" },
  // the booking funnel: apply and book on one page, then confirmed, or not a fit. All noindex.
  { file: "book.html", sitemap: false },
  { file: "book/confirmed.html", sitemap: false },
  { file: "book/not-a-fit.html", sitemap: false },
  // a booked call's own link for adding an invoice export (/start?meet=<token>); bare /start redirects to /book
  { file: "start.html", sitemap: false },
];

/** The sitemap: every public page the build knows, by its clean URL. The noindex pages stay out. */
export function sitemap(pages = PAGES) {
  const url = (f) => `https://www.hubricon.com/${f.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "").replace(/\/$/, "")}`;
  const urls = pages.filter((p) => p.sitemap !== false).map((p) => p.file).filter((f) => !/<meta name="robots" content="noindex/.test(read(f)))
    .map((f) => `  <url><loc>${url(f)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const built = figures();
  const check = process.argv.includes("--check");
  const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7);
  if (!only) {
    const map = sitemap();
    if (check) { if (read("sitemap.xml") !== map) { console.error("sitemap.xml is out of date: run node scripts/build-pages.mjs"); process.exitCode = 1; } }
    else writeFileSync(new URL("sitemap.xml", root), map);
  }
  let stale = 0;
  for (const page of PAGES.filter((p) => !only || p.file === only)) {
    const before = read(page.file);
    const after = build(before, built, { name: page.file });
    const words = ` · ${mainWords(after)} words`;
    if (check) {
      if (before !== after) { stale++; console.error(`${page.file} is out of date: run node scripts/build-pages.mjs`); }
      else console.log(`${page.file} is current${words}`);
    } else {
      if (before !== after) writeFileSync(new URL(page.file, root), after);
      console.log(`${page.file} ${before === after ? "unchanged" : "rebuilt"}${words}`);
    }
  }
  if (stale) process.exit(1);
}
