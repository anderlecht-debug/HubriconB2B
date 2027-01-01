/**
 * The words and the look of /say/<token> (api/consent.js): the private page
 * where a client gives or withdraws the separate yeses the terms ask for
 * (terms.html, "Confidentiality, and the one consent"). Kept apart from the
 * handler so what it promises is tested without a database
 * (lib/consent_page.test.mjs).
 *
 * The page is on the design system (/assets/hubricon.css): its own style holds
 * layout and tokens, never a colour. The "change your mind" line stays true
 * after the link expires.
 */

export const KINDS = ["anonymised_results", "named_results", "testimonial", "network"];

export const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Layout and tokens only: every colour comes from /assets/hubricon.css.
export const STYLE = `
/* The consent page. Every value is a token from /assets/hubricon.css. */
body { font-size: var(--t-16); }
.wrap { width: min(680px, 100% - 2 * var(--gutter)); margin-inline: auto; padding-block: var(--s-6) var(--s-9); }
.wordmark { display: flex; width: max-content; align-items: center; gap: var(--s-2); color: var(--ink); text-decoration: none; font-weight: var(--strong); font-size: var(--t-20); letter-spacing: -0.02em; margin-bottom: var(--s-6); }
.wordmark svg { width: 26px; height: 26px; }
h1 { font-size: var(--t-display-s); margin: var(--s-2) 0 var(--s-3); }
h2 { font-size: var(--t-20); letter-spacing: -0.015em; line-height: 1.3; margin-bottom: var(--s-2); }
p { max-width: 62ch; }
.sub { color: var(--ink-2); }
.panel { background: var(--paper-2); border-radius: var(--radius); padding: var(--s-5) var(--s-6); margin: var(--s-4) 0; }
label.row { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: var(--s-3); align-items: start; padding: var(--s-3) 0; border-top: 1px solid var(--rule); }
label.row:first-of-type { border-top: 0; }
label.row b { display: block; }
input[type=checkbox] { width: 18px; height: 18px; margin-top: 4px; accent-color: var(--ink); }
textarea { width: 100%; min-height: 96px; margin-top: var(--s-2); padding: var(--s-3); border: 1px solid var(--rule-2); border-radius: 8px; font: inherit; color: var(--ink); background: var(--paper); }
.before { margin-top: var(--s-4); }
.btn { margin-top: var(--s-2); }
.link { display: block; margin-top: var(--s-2); padding: var(--s-3); border: 1px solid var(--rule); border-radius: 8px; background: var(--paper); color: var(--ink); font-size: var(--t-14); word-break: break-all; }
.back { margin-top: var(--s-4); font-size: var(--t-16); }
.back a { color: var(--ink); text-underline-offset: 3px; }
footer { margin-top: var(--s-6); padding-top: var(--s-4); border-top: 1px solid var(--rule); font-size: var(--t-14); color: var(--ink-3); }
@media (max-width: 560px) { .panel { padding: var(--s-4); } }
`;

// True after the link has expired too: the right to change an answer does not expire with it.
export const CHANGE =
  "You can change any answer later: here while this link works, or at any time by replying to any email from us.";

export const MARK = `<a class="wordmark" href="/" aria-label="Hubricon, home"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M5 5L5 37.43L28.05 27.97A9 9 0 0 1 30.99 20.3L23.6 5ZM59 5L29.16 5L35.49 18.13A9 9 0 0 1 44.1 21.47L59 15.51ZM59 59L59 20.89L45.96 26.11A9 9 0 0 1 41.48 34.81L47.37 59ZM5 59L42.22 59L36.62 35.99A9 9 0 0 1 29.95 32.59L5 42.83Z" fill="currentColor"/></svg>Hubricon</a>`;

/** A whole page: the site's fonts and stylesheet, then the body. */
export function page(title, body) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<meta name="robots" content="noindex,nofollow"><title>Hubricon.com</title>` +
      `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>` +
      `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600&display=swap">` +
      `<link rel="stylesheet" href="/assets/hubricon.css">` +
      `<style>${STYLE}</style></head><body><div class="wrap">${MARK}${body}</div></body></html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

/** The form: each separate yes as it stands, and the client's words if they gave any. */
export function form({ identity, existing = [], token }) {
  const has = (k) => existing.find((r) => r.kind === k);
  const on = (k) => (has(k)?.granted ? "checked" : "");
  const testimonial = has("testimonial")?.testimonial || "";
  const named = has("testimonial")?.testimonial_named_ok ? "checked" : "";
  return page(
    `Your permissions, ${identity.company_name || "Hubricon"}`,
    `<span class="label">${esc(identity.company_name || "Your account")} · private</span>
<h1>What you allow, one box at a time.</h1>
<p class="sub">Each box is a separate yes. An unticked box is a no, and either is fine: nothing we do
for you depends on it. ${CHANGE} Withdraw a permission to publish and what was published comes down at once.</p>
<form method="post" action="/api/consent?t=${esc(token)}">
<div class="panel">
  <h2>What we may publish</h2>
  <label class="row"><input type="checkbox" name="anonymised_results" ${on("anonymised_results")}>
    <span><b>Publish my results, anonymised.</b> No company name, customer, supplier or product name.
    Figures rounded and shown by kind of business and size.</span></label>
  <label class="row"><input type="checkbox" name="named_results" ${on("named_results")}>
    <span><b>You may name my business beside those results.</b> Optional, and off unless you tick it.</span></label>
  <label class="row"><input type="checkbox" name="testimonial" ${on("testimonial")}>
    <span><b>You may quote me.</b> Two honest lines are plenty. Attributed by first name and
    kind of business unless you tick the box below.</span></label>
  <textarea name="testimonial_text" placeholder="What changed in how you run the business, in your words.">${esc(testimonial)}</textarea>
  <label class="row"><input type="checkbox" name="testimonial_named_ok" ${named}>
    <span><b>You may put my name and my business beside it.</b></span></label>
  <p class="sub before"><b>Before, in your words.</b> Optional. One or two sentences about what this
  looked like before. If we ever tell your story, it starts here, and only with what you wrote.</p>
  <textarea name="before_text" placeholder="Before Hubricon, I…">${esc(has("testimonial")?.before_text || "")}</textarea>
</div>
<div class="panel">
  <h2>The one exception</h2>
  <label class="row"><input type="checkbox" name="network" ${on("network")}>
    <span><b>Let outcomes from my account help measure what each kind of list brings.</b>
    Only an outcome leaves my account, as a share or a rate, such as how often an account that
    went quiet came back. Never my prices, costs, suppliers, customers, name or any other figure of
    mine. Anything that uses it says how many accounts stand behind it. It ends the day your work
    for me ends.</span></label>
</div>
<button class="btn" type="submit">Save my answers</button>
</form>
<footer>This page is private to ${esc(identity.company_name || "your account")}. Its link is not
indexed and stops working within 90 days of when we sent it; your answers stay as you left them.
Reply to any Hubricon email to reach the founder.</footer>`
  );
}

/** The page after a save. */
export function saved({ identity, token, site, networkNote = "", granted = 0 }) {
  return page(
    "Saved, thank you",
    `<span class="label">${esc(identity.company_name || "Your account")} · private</span>
<h1>Saved. Thank you.</h1>
<p class="sub">Your answers are kept exactly as ticked. Nothing is published that you did not allow. ${CHANGE}</p>
${networkNote}
<p class="back"><a href="/api/consent?t=${esc(token)}">Back to your answers</a> ·
<a href="${esc(site)}/app">Open Hubricon</a></p>
<footer>${granted} of ${KINDS.length} permissions granted.</footer>`
  );
}
