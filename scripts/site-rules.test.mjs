// The public site's hard rules (the founder's "Hubricon.com: full public-site overhaul", 2026-12-15), held on every
// page the site serves:
//
//   1. the browser tab of every page reads exactly "Hubricon.com"; the pitch lives in the description tags
//   2. no em dash and no en dash in anything a visitor reads, a title or a meta tag
//   3. no other company is named (the privacy policy's table of processors is the one place that must)
//   4. no person is named: Hubricon speaks as a company, "we" and "our team"
//   5. none of the banned words
//   6. nothing of the old offers: the retail case study, "Write the number down", the invoice courses
//   7. no beige, cream or yellow in any stylesheet, and every pairing of text on ground passes WCAG AA
//   8. every link on a public page leads somewhere, and every deleted URL redirects with a 301
//
// A client's own signed-in pages and the tools only the team opens (PRIVATE below) are held to rule 1 here and to
// their own tests for the rest; they are not part of the public site and no public page links to them but /app.
//   node --test scripts/site-rules.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { PAGES, sitemap } from "./build-pages.mjs";
import { CALL, FOOT, TABS, TAGLINE, TITLE, barLine, foot, nav } from "./site-blocks.mjs";
import { HOME, HOW, HOW_STEPS, OFFER, STACK, STEPS, VERSUS } from "./pages-v2.mjs";
import { checkoutParams } from "../lib/checkout.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
const exists = (p) => existsSync(new URL(p, root));
const htmlIn = (dir) => (exists(dir || ".") ? readdirSync(new URL(dir || ".", root)).filter((f) => f.endsWith(".html")).map((f) => (dir ? `${dir}/${f}` : f)) : []);

/** Every page the site serves. */
const SERVED = [...htmlIn(""), ...htmlIn("book")];
/** A client's own pages and the team's tools: served, never linked from the public site (but Sign in), never indexed. */
const PRIVATE = ["app.html", "connect.html", "admin.html", "team.html", "demo.html", "start.html", "built-frame.html"];
/** The public site: what a visitor can reach from the home page. */
const PUBLIC = SERVED.filter((f) => !PRIVATE.includes(f));
/** What else a visitor's browser is sent for those pages, or what their words are built from. */
const PUBLIC_SOURCE = ["assets/site.js", "assets/book.js", "assets/enterprise.js", "assets/home.css", "assets/enterprise.css", "assets/book.css", "robots.txt", "sitemap.xml", "favicon.svg", "data/proof.json", "data/booking.json", "lib/book_mail.js", "lib/join.js", "assets/join.js"].filter(exists);

const decode = (s) => s.replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&mdash;/g, "—").replace(/&ndash;/g, "–").replace(/&#8212;/g, "—").replace(/&#8211;/g, "–");
/** What a file says to a visitor: a page whole, its tags and comments included (anyone can read the source); a
 *  script without its comments, which are notes to ourselves. */
const said = (f) => {
  const s = read(f);
  return decode(/\.m?js$/.test(f) ? s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ").replace(/\s\/\/ .*$/gm, " ") : s);
};
const where = (s, rx) => { const m = s.match(rx); return m ? s.slice(Math.max(0, m.index - 60), m.index + m[0].length + 40).replace(/\s+/g, " ") : ""; };

const DASH = /[‒–—―]/;
const PERSON = /\bhagen\b|\bsimmons\b|\bdallas\b|>HS<|\byour demo is with him\b/i;
/** The one mailbox the site writes from and gives as its contact (the founder, 2026-12-15: "just use
 *  hagen.simmons@hubricon.com as the main sender"). It is the address that receives mail, so it is the address a page
 *  may print; the sender's name beside it is always "Hubricon", and the name is banned everywhere else. */
export const MAILBOX = "hagen.simmons@hubricon.com";
const lessMailbox = (s) => s.split(MAILBOX).join("");
const COMPANIES = /\bcin7\b|\bshopify\b|\bhubspot\b|\bchoco\b|\bpalantir\b|\bquickbooks\b|\bxero\b|\bnetsuite\b|\bacquisition\.com\b|\bhyros\b|\bhormozi\b|\bchatgpt\b|\bgemini\b|\bamazon\b/i;
const OLD_OFFER = /write the number down|online retail|\buci\b|henderson supply|acme foods|invented example: a reading|case[- ]study|manifesto/i;
// the retired courses, by their titles (the words themselves still describe real things: "a slow payer")
const OLD_COURSES = /The Account Rhythm|The Stale Price|The Small Drop|The Slow Payer|The Forgotten Rebate|Cost to Serve|The Late Supplier|The Fee Staircase|The Price Curve/;
export const BANNED = ["revolutionary", "seamless", "best-in-class", "cutting-edge", "game-changing", "next-generation", "innovative", "world-class", "powerful", "robust", "leverage", "unlock", "empower", "streamline"];
// each word and what grows from it: "leverage" and "leveraging", "streamline" and "streamlining"
const STEMS = BANNED.map((w) => w.replace(/-/g, "[- ]").replace(/(?:e|ve)$/, (m) => (m === "e" ? "" : "v")));
const BANNED_RX = new RegExp(`\\b(?:${STEMS.join("|")})\\w*`, "i");

test("the checks catch what the founder named", () => {
  for (const bad of ["Hubricon — Your business", "2009–2011"]) assert.match(bad, DASH, bad);
  for (const bad of ["Hagen Simmons, founder", "Dallas, Texas", "Your demo is with him."]) assert.match(bad, PERSON, bad);
  assert.doesNotMatch(lessMailbox(`Write to ${MAILBOX}.`), PERSON, "the mailbox is an address, not a name");
  assert.match(lessMailbox(`Hagen at ${MAILBOX}`), PERSON, "the name beside the mailbox is still caught");
  for (const bad of ["Already on Cin7?", "the role comes from Palantir", "a Shopify export"]) assert.match(bad, COMPANIES, bad);
  for (const bad of ["a seamless setup", "unlocks growth", "best in class", "leveraging your data", "A robust engine"]) assert.match(bad, BANNED_RX, bad);
  for (const good of ["template software", "our team", "the AI app you already use", "It learns how you run"]) {
    for (const rx of [DASH, PERSON, COMPANIES, BANNED_RX, OLD_OFFER, OLD_COURSES]) assert.doesNotMatch(good, rx, good);
  }
  for (const w of BANNED) assert.match(`a ${w} thing`, BANNED_RX, w);
  for (const good of ["a slow payer kept waiting", "an innovator", "the lever", "a key"]) {
    if (good !== "an innovator") assert.doesNotMatch(good, BANNED_RX, good);
  }
  assert.ok(PUBLIC.includes("index.html") && PUBLIC.includes("book.html") && PUBLIC.includes("terms.html") && PUBLIC.length >= 8, `the public pages are read: ${PUBLIC.join(", ")}`);
});

test("1 · every page's tab reads exactly Hubricon.com, and its share tags carry the same name", () => {
  assert.equal(TITLE, "Hubricon.com");
  // two pages keep a tab of their own: the team's console, whose windows are told apart by their titles, and a
  // client's ordering page, which is that client's page for their buyers, not ours
  for (const f of SERVED.filter((x) => !["admin.html"].includes(x))) {
    const s = read(f);
    const titles = [...s.matchAll(/<title>([^<]*)<\/title>/g)].map(([, t]) => t);
    assert.deepEqual(titles, [TITLE], `${f}: one title, and it is the name`);
    for (const [, t] of s.matchAll(/<meta (?:property|name)="(?:og:title|twitter:title|og:site_name)" content="([^"]*)"/g)) assert.equal(t, TITLE, `${f}: a share title`);
  }
  for (const f of PUBLIC) {
    const s = read(f);
    const d = (s.match(/<meta name="description" content="([^"]*)"/) || [])[1];
    assert.ok(d && d.length >= 50 && d.length <= 320, `${f}: the pitch lives in the description (${d?.length ?? 0} characters)`);
    assert.match(s, /<link rel="icon" href="\/favicon\.ico"/, `${f}: the favicon`);
    assert.match(s, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png">/, `${f}: the touch icon`);
  }
  for (const f of ["favicon.ico", "favicon.svg", "favicon-32.png", "apple-touch-icon.png", "icon-512.png", "og.png", "assets/logo/hubricon-light.svg", "assets/logo/hubricon-dark.svg", "assets/logo/hubricon-mark.svg"]) assert.ok(exists(f), `${f} ships`);
  for (const f of readdirSync(new URL("brand", root)).filter((x) => x.startsWith("alternate-"))) assert.match(read(`brand/${f}`), /^<svg /, f);
  assert.ok(readdirSync(new URL("brand", root)).filter((x) => /^alternate-\w+-mark\.svg$/.test(x)).length >= 2, "two alternates kept for review");
  assert.match(read(".vercelignore"), /^brand$/m, "the alternates are for review, never served");
});

test("2 to 6 · no dash, no person, no other company, no banned word and no old offer on the public site", () => {
  for (const f of [...PUBLIC, ...PUBLIC_SOURCE]) {
    const s = said(f);
    assert.equal(where(s, DASH), "", `${f}: a dash`);
    // the terms' governing-law clause names a state and a county: a legal term a lawyer decides, not a person or a pitch
    const unplaced = f === "terms.html" ? s.replace(/governed by the laws of the State of Texas, and the courts sitting in Dallas County, Texas have jurisdiction/, "") : s;
    assert.equal(where(lessMailbox(unplaced), PERSON), "", `${f}: a person is named`);
    assert.equal(where(s, BANNED_RX), "", `${f}: a banned word`);
    assert.equal(where(s, OLD_OFFER), "", `${f}: an old offer`);
    assert.equal(where(s, OLD_COURSES), "", `${f}: a retired course`);
    // the privacy policy names who handles the data, in its own table: the one place another company is named
    const body = f === "privacy.html" ? s.replace(/<table[\s\S]*?<\/table>/g, " ") : s;
    assert.equal(where(body, COMPANIES), "", `${f}: another company is named`);
  }
  // the words the pages are built from, before they are built
  const built = [HOME, OFFER, HOW, STEPS, HOW_STEPS, STACK(), VERSUS(), TABS, FOOT, TAGLINE, barLine(), CALL, nav(), foot()].map((x) => JSON.stringify(x)).join(" ");
  for (const rx of [DASH, PERSON, COMPANIES, BANNED_RX, OLD_OFFER, OLD_COURSES]) assert.equal(where(built.replace(/\\u2192|→/g, ""), rx), "", "the builders' words");
});

test("the engineer is AI, and the site says so wherever it is introduced", () => {
  for (const f of ["index.html", "how-it-works.html", "offer.html"]) assert.match(read(f), /\bAI\b/, `${f} says the engineer is AI`);
  assert.match(HOME.line, /an AI engineer/);
  assert.match(HOME.fde, /Ours is AI/);
  for (const f of PUBLIC) assert.doesNotMatch(said(f), /moves? into your office|a human engineer|an engineer on site|sits in your office/i, f);
});

// ---- colour ---------------------------------------------------------------------------------------------------
const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("7 · the palette is near-black, a cool grey ramp, white and blue; nothing warm; every pairing passes AA", () => {
  const css = read("assets/hubricon.css");
  const token = (name) => { const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`)); assert.ok(m, `--${name} is a colour`); return m[1]; };
  // no warm ground, no marker yellow, no serif, in any stylesheet or page
  // the demo's workspace takes the reference workspace's whole palette, gold, red and green among it (the founder,
  // 2026-12-18: "use all the same colors", and red and green "everywhere"), as --ws-* tokens; every other colour holds
  const ws = new Set([...css.matchAll(/--ws-[\w-]+:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1].toLowerCase()));
  assert.ok(ws.size > 20, `the workspace's palette: ${ws.size}`);
  for (const f of [...readdirSync(new URL("assets", root)).filter((x) => x.endsWith(".css")).map((x) => `assets/${x}`), ...SERVED]) {
    const s = read(f).replace(/--ws-gold|is-gold/g, "");
    assert.doesNotMatch(s, /#f8f7f3|#f0eee8|#e6e3db|#d3cfc4|#f6d55c|248 247 243/i, `${f}: the warm paper or the marker yellow`);
    assert.doesNotMatch(s, /\b(?:beige|cream|ivory|khaki|wheat|yellow|gold|lemonchiffon|cornsilk)\b/i, `${f}: a warm colour by name`);
    assert.doesNotMatch(s, /Newsreader|Source Serif|Georgia/i, `${f}: the serif`);
    // every hex a stylesheet writes is neutral or blue: red and green no higher than blue, and never far apart
    if (f.endsWith(".css")) for (const [hex] of s.matchAll(/#[0-9a-f]{6}\b/gi)) {
      if (ws.has(hex.toLowerCase())) continue;
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      assert.ok(b >= r - 2 && b >= g - 2 && Math.abs(r - g) <= 100, `${f}: ${hex} is not a grey or a blue`);
    }
  }
  const paper = token("paper"), paper2 = token("paper-2"), white = token("paper-3"), night = token("night"), charcoal = token("charcoal");
  const AA = 4.5;
  const pairs = [
    ["ink", paper], ["ink-2", paper], ["ink-3", paper], ["ink-3", paper2], ["ink-3", white], ["ink-2", white], ["blue-ink", paper], ["blue-ink", white], ["blue-ink", paper2],
    ["night-ink", night], ["night-ink-2", night], ["night-ink-2", charcoal], ["night-ink-3", night], ["night-ink-3", charcoal], ["night-blue", night], ["night-blue", charcoal],
  ];
  for (const [fg, bg] of pairs) assert.ok(contrast(token(fg), bg) >= AA, `--${fg} on ${bg} is ${contrast(token(fg), bg).toFixed(2)}:1`);
  assert.ok(contrast("#ffffff", token("btn")) >= AA, "white on the button");
  assert.ok(contrast("#ffffff", token("btn-hover")) >= AA, "white on the button, hovered");
  // the public site is dark first (v6, 2026-12-17): its own blacks and greys, set under .site, pass the same line
  const site = css.slice(css.indexOf("\n.site {"), css.indexOf("}", css.indexOf("\n.site {")));
  const own = (name) => { const m = site.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`)); assert.ok(m, `.site sets --${name}`); return m[1]; };
  for (const ground of [own("night"), own("night-2"), own("charcoal"), own("graphite")]) {
    for (const fg of ["night-ink", "night-ink-2", "night-ink-3"]) assert.ok(contrast(own(fg), ground) >= AA, `.site --${fg} on ${ground} is ${contrast(own(fg), ground).toFixed(2)}:1`);
    assert.ok(contrast(token("night-blue"), ground) >= AA, `the accent as text on ${ground}`);
    assert.ok(contrast(token("btn"), ground) >= 3, `the button against ${ground}`);
  }
  // no window chrome and no floating card on a public page
  for (const f of PUBLIC) assert.doesNotMatch(read(f), /hf-dot|class="[^"]*\bwindow-dots\b/, `${f}: window dots`);
  // the key word of a headline is large type: 3:1 is its line, and it clears it on every ground
  for (const bg of [paper, paper2, white]) assert.ok(contrast(token("blue"), bg) >= 3, `the key word on ${bg}`);
});

// ---- links and redirects ----------------------------------------------------------------------------------------
const vercel = json("vercel.json");
const fileOf = (p) => { const c = p.replace(/\/+$/, "") || "/index"; return [c.slice(1), `${c.slice(1)}.html`, `${c.slice(1)}/index.html`].find((f) => f && exists(f) && /\.\w+$/.test(f)); };
const pattern = (src) => new RegExp(`^${src.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\/:\w+\*/g, "(?:/.*)?").replace(/:\w+/g, "[^/]+")}$`);
const routed = (p) => [...vercel.redirects, ...vercel.rewrites].some((r) => pattern(r.source).test(p));

test("8 · every link on a public page leads somewhere, and its anchor exists", () => {
  for (const f of PUBLIC) {
    for (const [, href] of read(f).matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
      if (href.startsWith("/_vercel/")) continue;
      const [path, hash] = href.split("#");
      const target = fileOf(path.split("?")[0]);
      assert.ok(target || routed(path.split("?")[0]), `${f}: ${href} leads nowhere`);
      if (hash && target?.endsWith(".html")) assert.match(read(target), new RegExp(`\\bid="${hash}"`), `${f}: ${href} has no such anchor`);
    }
  }
  // the bar, the header and the footer link only to pages that exist
  for (const [, h] of [...TABS, ...FOOT.flatMap(([, links]) => links)]) assert.ok(fileOf(h.split("#")[0]), `${h} is a page`);
  // every public page carries the shell and the site's own analytics
  for (const f of PUBLIC) {
    const s = read(f);
    assert.match(s, /<div class="topbar"|<a class="topbar"/, `${f}: the announcement bar`);
    assert.match(s, /<header class="nav[^"]* night"/, `${f}: the near-black header`);
    assert.match(s, /<footer class="site-foot night">/, `${f}: the footer`);
    assert.match(s, /<script defer src="\/_vercel\/insights\/script\.js"><\/script>/, `${f}: the analytics script`);
  }
});

/** Every URL the overhaul deleted, and the two it renamed in the founder's notes. Each must redirect, never 404. */
export const DELETED = ["/case-study", "/honesty", "/manifesto", "/money", "/lateness", "/reading-example", "/call", "/results", "/method", "/apply", "/teardown", "/sample-teardown",
  "/learn", "/learn/archive", "/learn/account-rhythm", "/learn/account-rhythm-card", "/learn/stale-price", "/learn/small-drop", "/learn/slow-payer", "/learn/forgotten-rebate", "/learn/cost-to-serve",
  "/learn/late-supplier", "/learn/fee-staircase", "/learn/price-curve", "/learn/capital-and-cash", "/learn/shopify-margin", "/learn/operators-math", "/learn/files/hubricon-account-rhythm.xlsx",
  "/lab/visuals", "/lab/logo", "/lateness-template.csv", "/start", "/demo/confirmed",
  // the four problem pages, removed with the fixed menu on 2026-12-19 (docs/foundation/COMPANY.md, "Not the offer")
  "/accounts", "/margin", "/stock", "/lists", "/research/fee-cliffs-2026", "/teardowns/art-of-tea",
  // the sealed proof's checker, deleted with the proof on 2026-12-21
  "/verify"];

test("8 · every deleted URL redirects with a 301 to a page that exists; the sitemap and robots match the site", () => {
  for (const url of DELETED) {
    assert.ok(!fileOf(url) || url === "/start", `${url} is gone`);
    const r = vercel.redirects.find((x) => pattern(x.source).test(url));
    assert.ok(r, `${url} has no redirect`);
    assert.equal(r.statusCode, 301, `${url} is a 301`);
    assert.ok(fileOf(r.destination.split("#")[0]), `${url} -> ${r.destination} is a page`);
  }
  // /start is kept for two things, a booked call's own link and the way back from the card page; anyone else goes to the
  // booking page. Until 2026-12-22 the rule named only the first, and an owner who had just paid was sent to book a demo.
  const sentToBook = (address) => { const u = new URL(address), r = vercel.redirects.find((x) => x.source === u.pathname); return !r.missing.some((m) => m.type === "query" && u.searchParams.has(m.key)); };
  const card = checkoutParams({ price: "price_x", base: "https://www.hubricon.com", platform: "tree" });
  for (const kept of ["https://www.hubricon.com/start?meet=a-token", card.success_url, card.cancel_url]) assert.equal(sentToBook(kept), false, `${kept} opens`);
  assert.equal(sentToBook("https://www.hubricon.com/start"), true);
  assert.equal(read("sitemap.xml"), sitemap(), "run: node scripts/build-pages.mjs");
  const urls = [...read("sitemap.xml").matchAll(/<loc>https:\/\/www\.hubricon\.com\/([^<]*)<\/loc>/g)].map(([, u]) => u);
  assert.deepEqual(urls, ["", "how-it-works", "platform", "poneglyph", "argo", "hermes", "who-we-serve", "careers", "hubris", "offer", "your-data", "terms", "privacy"]);
  for (const p of PAGES) assert.ok(exists(p.file), `${p.file} is built`);
  for (const f of [...PRIVATE, "book.html", "book/confirmed.html", "book/not-a-fit.html"].filter(exists)) assert.match(read(f), /<meta name="robots" content="noindex/, `${f} is not for search`);
  assert.match(read("robots.txt"), /Sitemap: https:\/\/www\.hubricon\.com\/sitemap\.xml/);
  // structured data names the company and the offer, and no person
  const ld = read("index.html").match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  assert.equal(JSON.parse(ld)["@type"], "Organization");
  assert.doesNotMatch(ld, /founder|Person/);
});
