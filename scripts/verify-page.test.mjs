// /verify, "Check the proof": the page a client uses to check the proof of what was built without trusting us. The file is
// read in the reader's browser and nothing of theirs leaves it, the example is labelled an invented example
// wherever it shows, a seal is never vouched for on its own, the page says in plain words what the check
// proves and what it rests on, and it is on the shared shell and the one design system.
//   node --test scripts/verify-page.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyBundle, GENESIS } from "./verify-proof.mjs";
import * as page from "../assets/verify.js";
import { exampleSealAnswer, sampleRecord } from "../lib/mcp/proof.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const html = read("verify.html");
const js = read("assets/verify.js");
const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const sample = JSON.parse(html.match(/<script type="application\/json" id="sample-record">([\s\S]*?)<\/script>/)[1]);

test("nothing of the reader's leaves the browser: one request, for the public head, carrying nothing", () => {
  assert.doesNotMatch(html, /_vercel\/insights|googletagmanager|gtag\(/, "no analytics on /verify");
  assert.doesNotMatch(html, /<form\b[^>]*action=/i, "no form posts anywhere");
  assert.doesNotMatch(js, /XMLHttpRequest|sendBeacon|new WebSocket|navigator\.share|FormData/);
  const fetches = [...js.matchAll(/fetch\(([^,)]*)/g)].map(([, a]) => a.trim());
  assert.deepEqual(fetches, ["RPC_URL"], "the only request is the published head");
  assert.match(js, /const RPC_URL = "https:\/\/cgqvdnhgbfxikzdqqaws\.supabase\.co\/rest\/v1\/rpc\/public_proof_seal";/);
  assert.match(js, /fetch\(RPC_URL, \{\s*method: "POST", body: "\{\}",/, "and it carries an empty body");
  assert.match(text(html), /Read in this browser\. Nothing is uploaded\./);
  assert.match(html, /<script type="module" src="\/assets\/verify\.js"><\/script>/);
});

test("on the one design system: no palette of its own, and a fingerprint in Inter, in eights", () => {
  assert.match(html, /href="\/assets\/hubricon\.css"/);
  assert.match(html, /family=Inter:opsz,wght@14\.\.32/);
  assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "colours belong in /assets/hubricon.css");
  for (const src of [html, js]) assert.doesNotMatch(src, /monospace|Menlo|Consolas|Courier|SF Mono|<code\b|<pre\b|<kbd\b|<tt\b/i, "a fingerprint is never set in a fixed-width face or a code tag");
  const rule = style.match(/\.hash \{([^}]*)\}/)[1];
  assert.match(rule, /font-family: var\(--font\)/);
  assert.match(rule, /font-feature-settings: "zero"/);
  assert.match(rule, /font-variant-numeric: tabular-nums/);
  assert.equal(page.groups("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"), "01234567 89abcdef 01234567 89abcdef 01234567 89abcdef 01234567 89abcdef");
  const own = html.replace(/<!-- build:(nav|foot) -->[\s\S]*?<!-- \/build:\1 -->/g, "");
  assert.doesNotMatch(own, /class="btn\b/, "this page books nothing: the only call on it is the site's own, in the bar");
  // since the overhaul of 2026-12-15 the page is on the shared shell and opens on its headline: no built-in picture
  assert.deepEqual([...html.matchAll(/<!-- build:([a-z-]+) -->/g)].map(([, b]) => b), ["head-shell", "nav", "foot"], "the head's shell, the bar and the footer are the site's, built in by scripts/build-pages.mjs; nothing else is");
  assert.match(html, /<title>Hubricon\.com<\/title>/);
  assert.match(html, /<main id="verify">\s*<section class="text-hero"/, "the page's script starts only where it finds #verify");
});

test("it says plainly what the Seal proves and what it rests on", () => {
  // The founder, 2026-11-29: each thing says what it is, never what it isn't, and never claims more.
  // So the limits stay, said as what the Seal rests on: Hubricon's own clock, and what already left.
  const t = text(html);
  assert.match(t, /Two things it rests on:/);
  assert.match(t, /Hubricon's own clock\. Hubricon's own systems date the head today\./);
  assert.match(t, /Whoever owns the database could rewrite the table consistently/);
  assert.match(t, /the seals in your inbox, the heads on pages you printed, and the exports you downloaded/);
  assert.match(t, /So the Seal is evidence: a rewrite shows\./);
  assert.match(t, /is the next step, still to be built\./, "the anchor is future, and labelled so");
  assert.match(t, /The export carries the same checker as a file beside the proof, verify-proof\.mjs/);
  // seal.write_export puts the checker in the zip beside proof-seal.json.
  assert.match(readFileSync(new URL("../engine/src/hubricon_engine/seal.py", import.meta.url), "utf8"), /zf\.writestr\("verify-proof\.mjs"/);
});

test("the example is labelled an invented example wherever it shows, and it checks out until one figure is changed", () => {
  assert.match(sample.sample, /^Invented for hubricon\.com\/verify to show how a check reads\.$/);
  assert.equal(verifyBundle(sample).status, "ok");
  for (const e of sample.entries) assert.ok(Date.parse(e.document.sealed_at) < Date.parse("2026-10-01"), "nothing in the sample is dated in the future");
  const t = text(html);
  assert.match(t, /Try it on an invented example/);
  assert.match(t, /Change one figure in the example, then check again/);
  assert.match(html, /<span class="label" id="sample-tag" hidden><span class="label-box">An invented example<\/span><\/span>/);
  assert.match(js, /\$\("sample-tag"\)\.hidden = !sample;/, "the label shows whenever the sample does");
  assert.match(js, /"Intact \(sample\)\."/);
  const state = { record: sample, result: verifyBundle(sample), sample: true };
  assert.match(page.describeFind(state, sample.head), /^In the sample proof \(invented\): Found\./);
  assert.match(page.describePublished({ head: GENESIS, entries: 0 }, state), /sample is invented/);
  const tampered = structuredClone(sample);
  tampered.entries[1].document.expected_usd = "1490.00";
  const r = verifyBundle(tampered);
  assert.equal(r.first_broken_seq, 2);
  assert.ok(r.problems.some((p) => p.check === "leaf" && p.seq === 2));
  assert.match(js, /b\.entries\[1\]\.document\.expected_usd = "1490\.00";/, "the page's tamper is the one tested here");
});

test("a pasted hash means something only after the export checks out", () => {
  assert.match(page.describeFind({ record: null }, "e70027c2 7e914d6e"), /^Load the proof's export first\./);
  const state = { record: sample, result: verifyBundle(sample), sample: false };
  const grouped = sample.entries[2].head.match(/.{8}/g).join(" ");
  assert.match(page.describeFind(state, `  ${grouped}\n`), /head after entry 3 of 6, sealed Aug 24, 2026/);
  assert.match(page.describeFind(state, "zz"), /not a head or a seal/);
});

test("the published head, read with the public key the app uses", () => {
  assert.match(js, /const PUBLISHABLE = "sb_publishable_byrEWlQDgM9fDW-2bwIA3w_XA0mrg5X";/);
  // assets/site.js carried the key until the overhaul of 2026-12-15 took the public pages' own reads out; the app still signs in with it
  assert.equal(js.match(/sb_publishable_[A-Za-z0-9_-]+/)[0], read("assets/owner-app.js").match(/sb_publishable_[A-Za-z0-9_-]+/)[0], "the same public key the app uses");
  assert.match(js, /Hubricon's chain is at its starting point: a head of 64 zeros, where every chain begins\./, "an empty chain is shown as what it is: its starting point");
  assert.match(js, /could not be read just now/, "and an unreachable one is said to be unreachable");
});

test("the page says in plain words what its answer's words mean, and where a client gets the file", () => {
  const t = text(html);
  assert.match(t, /Download the proof from Built in your app\. It comes as a \.zip file\./);
  // each word the checker's answer uses is explained in the sentence that introduces it
  assert.match(t, /Written down means a row was sealed the day a list first showed it\. The answer calls that entry a promise, though nothing is promised for it\./);
  assert.match(t, /Measured means the row was checked on your own numbers afterwards\./);
  assert.match(t, /A seal is an entry's fingerprint: 64 characters worked out from its exact words\. Change one figure and the fingerprint changes\. The answer also calls it a leaf\./);
  assert.match(t, /The chain joins each seal to the one before it\. The latest link is called the head\./);
  assert.doesNotMatch(t, /\bgraded\b|\bgrade\b/i, "the page says checked and measured");
  assert.match(t, /A seal on its own proves nothing\./);
});

test("the example is of the offer as it is, and the owner's connector still reads it from the page", () => {
  // every word of the example is one a visitor can be shown: no dash, no company, no shop's name, nothing from an old offer
  const said = JSON.stringify(sample);
  assert.doesNotMatch(said, /[\u2012-\u2015]/, "a dash in the example");
  assert.doesNotMatch(said, /Amazon|Shopify|\bSKU|\bASIN|reimburse|Seller Central|campaign/i);
  // what a kept list showed, sealed the day it showed it and read off the files after its month: nothing Hubris sent
  for (const e of sample.entries.filter((x) => x.entry === "called")) {
    assert.equal(e.document.channel, "hubris");
    assert.equal(e.document.kind, "built");
    assert.equal(e.document.mandate, "kept_list");
    assert.equal(e.document.expected_usd, null, "nothing is promised for a list");
    assert.match(e.document.action_text, /^Count what your list "[^"]+" brought from /);
  }
  for (const ev of Object.values(sample.evidence)) for (const r of ev.before.rows) assert.match(r.who, /^(Account|Supplier) \d+/, "a number here, never an invented business's name");
  assert.doesNotMatch(said, /Write to|Remind|win.?back|house_rules/i, "no message of Hubris's own");
  assert.deepEqual(sample.entries.map((e) => e.entry), ["called", "called", "called", "measured", "measured", "measured"]);
  // lib/mcp/proof.js reads this same example for my_proof's example, so the two never differ
  assert.deepEqual(sampleRecord(), sample);
  assert.equal(exampleSealAnswer().data.status, "holds");
  assert.equal(exampleSealAnswer({ changeAFigure: true }).data.status, "broken");
});
