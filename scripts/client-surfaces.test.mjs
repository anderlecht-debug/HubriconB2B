// The pages and emails a client meets after booking, held to what is true (docs/history/HUBRICON.md, "What is true
// today") and to the retired vocabulary. The audit of 2026-10-01 found each of these on a client surface.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const words = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, " ")
  .replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").replace(/ ([,.;:)])/g, "$1");
const RETIRED = [/\bdesk\b/i, /\bledger\b/i, /\bretainer\b/i, /\bengagement\b/i, /\bdirective/i, /teardown/i, /quantitative/i];

test("the sign-in email: no retired word, no serif, one purpose", () => {
  const html = read("supabase/templates/magic-link.html");
  for (const w of RETIRED) assert.doesNotMatch(words(html), w);
  assert.doesNotMatch(html, /Georgia|Times New Roman|[^-]serif/);
  assert.match(html, /font-family:Inter,/);
  assert.equal((html.match(/<hr /g) || []).length, 1, "one rule");
  assert.match(html, /\{\{ \.ConfirmationURL \}\}/);
});

test("the old page after the yes is gone: /welcome leads to the app", () => {
  // welcome.html was the Amazon and Shopify era's (store seats, a free Proving Month, $6,000); taken out 2026-12-19
  assert.throws(() => read("welcome.html"));
  const v = JSON.parse(read("vercel.json"));
  assert.ok((v.redirects ?? []).some((r) => r.source === "/welcome" && r.destination === "/app"), "an old link lands somewhere true");
});

test("every client email is set in the one look, whichever sender writes it", async () => {
  const { renderHtml: scriptsHtml } = await import("./lib/email.mjs");
  const tool = await import("../lib/tool_email.js");
  const spec = { greeting: "Hi Sam,", blocks: [{ p: "A line." }, { button: "Open Hubricon", url: "https://x/portal" }] };
  const font = "font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  for (const html of [scriptsHtml({ ...spec, blocks: [...spec.blocks, { path: "Settings → User Permissions" }, { ol: ["one"] }] }),
                      tool.renderHtml({ ...spec, blocks: [...spec.blocks, { li: ["one"] }, { small: "Small print." }] })]) {
    assert.ok(html.includes(font), "Inter first, then the system's sans");
    assert.doesNotMatch(html, /Georgia|Times New Roman|[^-]serif|Menlo|#1a1a1a|#555|#8a8a8a/);
    assert.doesNotMatch(html, /#0b5fff/i, "blue is for money; a letter of prose carries none");
    assert.match(html, /color:#0a0e17/);
    assert.match(html, /color:#3b4250/);
    assert.equal((html.match(/<hr /g) || []).length, 1, "one rule");
    assert.match(html, /border-top:1px solid #e4e7ec/);
    assert.match(html, /background:#0a0e17;color:#ffffff/);
  }
  // the engine's letters (onboarding.render_html) write the same font and inks
  const engine = read("engine/src/hubricon_engine/onboarding.py");
  assert.ok(engine.includes(`EMAIL_FONT = "${tool.EMAIL_FONT}"`), "the engine sets the same font stack");
  assert.ok(engine.includes(`"${tool.EMAIL_INK}", "${tool.EMAIL_INK_2}", "${tool.EMAIL_RULE}"`), "and the same inks");
  assert.doesNotMatch(engine, /Georgia/);
});
