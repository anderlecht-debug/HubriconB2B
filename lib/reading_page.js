/**
 * The owner's page, drawn from a reading snapshot (lib/reading.js): hubricon.com/r/<token>, and the
 * invented example at /reading-example.
 *
 * The designer's spec (council/jobs.md): phone first; one column; body 20px, the move 24px, the dollar
 * figure large in the money blue; every button full width and at least 56px tall; nothing in a new
 * tab, nothing on hover, nothing that moves on its own; every ▸ a <details> that opens in place. Three
 * depths for each finding: the ten-second answer, "Why we say this", and "Show me the lines" (his own
 * statement rows, the arithmetic and the rule).
 *
 * Pure: a snapshot in, a whole HTML document out. Every colour and face is /assets/hubricon.css's.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2026-11-30" -> "November 30, 2026": a date as he would write it. */
const longDate = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(String(iso)) ? `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}` : String(iso));

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const STYLE = `
body { background: var(--paper); color: var(--ink); }
.rd { width: min(36rem, 100% - 2 * var(--gutter)); margin-inline: auto; padding-block: var(--s-5) var(--s-9); font-size: var(--t-20); line-height: 1.5; }
.rd-top { display: flex; align-items: center; justify-content: space-between; gap: var(--s-4); margin-bottom: var(--s-6); }
.rd-top .brand { font-family: var(--font-display); font-size: var(--t-24); color: var(--ink); text-decoration: none; }
.rd-top small { font-size: var(--t-16); color: var(--ink-3); text-align: right; }
.rd h1 { font-family: var(--font-display); font-size: clamp(1.75rem, 6vw, 2.25rem); line-height: 1.2; margin: var(--s-3) 0 var(--s-3); }
.rd h2 { font-family: var(--font-mono); font-size: var(--t-14); letter-spacing: var(--track-label); text-transform: uppercase; color: var(--ink-3); margin: var(--s-8) 0 var(--s-4); }
.rd p { margin: 0 0 var(--s-3); }
.rd .sub { color: var(--ink-2); font-size: var(--t-18); }
.rd-move { border: 2px solid var(--ink); border-radius: var(--radius-l); padding: var(--s-5); background: var(--paper); }
.rd-move .k { font-family: var(--font-mono); font-size: var(--t-14); letter-spacing: var(--track-label); text-transform: uppercase; color: var(--ink-3); margin-bottom: var(--s-3); }
.rd-move .what { font-size: var(--t-24); line-height: 1.3; font-weight: var(--strong); }
.rd-move .worth { font-family: var(--font-display); font-size: clamp(2.75rem, 12vw, 3.25rem); line-height: 1.05; color: var(--blue); margin: var(--s-4) 0 var(--s-1); }
.rd-move .note { color: var(--ink-3); font-size: var(--t-16); margin-bottom: var(--s-4); }
.rd-move .do { font-size: var(--t-20); margin-bottom: var(--s-5); }
.rd-btns { display: grid; gap: var(--s-3); margin-bottom: var(--s-4); }
.rd-btns button { width: 100%; min-height: 56px; font: inherit; font-size: var(--t-20); border-radius: var(--radius); border: 2px solid var(--ink); cursor: pointer; }
.rd-btns .yes { background: var(--ink); color: var(--paper); }
.rd-btns .no { background: var(--paper); color: var(--ink); }
.rd-btns button[disabled] { cursor: default; opacity: 0.55; }
.rd-btns + .sub { margin-top: calc(-1 * var(--s-2)); }
.rd-item { border-top: 1px solid var(--rule); padding-top: var(--s-5); margin-top: var(--s-5); }
.rd-item .what { font-weight: var(--strong); font-size: var(--t-20); }
.rd-item .todo { margin-top: var(--s-3); padding: var(--s-3) var(--s-4); background: var(--blue-wash); border-radius: var(--radius); }
.rd details { margin-top: var(--s-3); }
.rd summary { min-height: 48px; display: flex; align-items: center; cursor: pointer; font-size: var(--t-18); color: var(--ink); text-decoration: underline; text-underline-offset: 4px; }
.rd details[open] > summary { text-decoration: none; font-weight: var(--strong); }
.rd .depth { padding: var(--s-3) 0 var(--s-2) var(--s-4); border-left: 3px solid var(--rule-2); font-size: var(--t-18); }
.rd .rows { list-style: none; margin: 0 0 var(--s-4); padding: 0; }
.rd .rows li { padding: var(--s-2) 0; border-bottom: 1px solid var(--rule); }
.rd .rows .r1 { display: flex; justify-content: space-between; gap: var(--s-3); }
.rd .rows .amt { font-variant-numeric: tabular-nums; white-space: nowrap; }
.rd .rows .r2 { font-size: var(--t-14); color: var(--ink-3); overflow-wrap: anywhere; }
.rd .rows .mark { color: var(--blue); font-weight: var(--strong); }
.rd .math { font-family: var(--font-mono); font-size: var(--t-16); overflow-wrap: anywhere; }
.rd .rule { color: var(--ink-2); font-size: var(--t-16); }
.rd .next li { margin-bottom: var(--s-3); }
.rd .every h3 { font-size: var(--t-18); margin: var(--s-5) 0 var(--s-2); }
.rd-foot { margin-top: var(--s-8); color: var(--ink-3); font-size: var(--t-16); }
.rd-foot a { color: inherit; }
`;

function rowsList(rows, more = 0) {
  if (!rows.length) return "";
  // date and amount first, as he would find them on the paper; the bank's own words one tap down
  return `<ul class="rows">${rows.map((r) => `<li><div class="r1"><span>${esc(r.day)} · ${esc(r.payee)}${r.mark ? ` <span class="mark">← ${esc(r.mark)}</span>` : ""}</span><span class="amt">${esc(r.amount)}</span></div><details class="r2"><summary>Line ${r.line} of your statement</summary>${esc(r.words)}</details></li>`).join("")}</ul>${more ? `<p class="sub">And ${more} more lines like these.</p>` : ""}`;
}

/** The two deeper levels under a finding. Long lists show their first 24 rows; the rest are counted. */
function depths(f, snap) {
  const shown = f.lines.slice(0, 12);
  return `
      <details><summary>Why we say this</summary><div class="depth">${f.why.map((t) => `<p>${esc(t)}</p>`).join("")}</div></details>
      <details><summary>Show me the lines</summary><div class="depth">
        <p class="sub">From ${esc(snap.statement.file)}, ${esc(snap.statement.from)} to ${esc(snap.statement.to)}.</p>
        ${rowsList(shown, f.lines.length - shown.length)}
        <p class="k">The arithmetic</p>${f.math.map((t) => `<p class="math">${esc(t)}</p>`).join("")}
        <p class="rule">The rule: ${esc(f.rule)}</p>
        ${snap.statement.photo ? `<p class="rule">Copied from the photos you sent. Every line adds up from the opening balance to the closing balance, to the cent.</p>` : ""}
      </div></details>`;
}

function buttons(f, ctx) {
  if (ctx.example || ctx.preview) {
    return `<div class="rd-btns"><button class="yes" type="button" disabled>I'll do it</button><button class="no" type="button" disabled>Not this one</button></div>
      <p class="sub">${ctx.preview ? "Preview: these work once the page is sent." : "On your own page, these tell Hagen."}</p>`;
  }
  return `<form class="rd-btns" method="post" action="/api/reading">
      <input type="hidden" name="t" value="${esc(ctx.token)}"><input type="hidden" name="finding" value="${esc(f.id)}">
      <button class="yes" name="answer" value="yes">I'll do it</button><button class="no" name="answer" value="no">Not this one</button></form>
      ${ctx.answer ? `<p class="sub">${ctx.answer === "yes" ? "Hagen has it. Send him your next statement and he'll check it." : "Hagen has it. This one is off your list."}</p>` : ""}`;
}

function item(f, snap) {
  return `<div class="rd-item" id="${esc(f.id)}">
      <p class="what">${esc(f.title)}</p>
      ${f.body ? `<p>${esc(f.body)}</p>` : ""}
      ${f.worth ? `<p>${esc(f.worth.text)}, ${esc(f.worth.note ?? "")}.</p>` : ""}
      ${f.ahead ? `<p>${esc(f.ahead)}</p>` : ""}
      ${f.move ? `<p class="todo">${esc(f.move)}</p>` : ""}
      ${f.ask ? `<p class="todo">${esc(f.ask)}.</p>` : ""}
      ${depths(f, snap)}
    </div>`;
}

/**
 * ctx: { example: true } for the invented example (labelled, its buttons inert); else { token } for an
 * owner's own page, and `answer` ('yes' or 'no') once he has tapped one.
 */
export function renderReading(snap, ctx = {}) {
  const st = snap.statement;
  const top = snap.top;
  const name = snap.owner ? `${esc(snap.owner)}, here` : "Here";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${ctx.example ? "An invented example: a reading — Hubricon" : "Your statement, read — Hubricon"}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/hubricon.css">
<style>${STYLE}</style>
</head>
<body>
<main class="rd">
  <div class="rd-top"><a class="brand" href="/">Hubricon</a><small>Questions? Reply to Hagen's text.</small></div>
  ${ctx.preview ? `<p><span class="label label-box">Preview for Hagen · not sent</span></p>` : ""}
  ${ctx.example ? `<p><span class="label label-box">An invented example</span></p><p class="sub">A made-up A/C shop's bank file, read on ${esc(snap.made)}. On a real page every figure is from the owner's own statement.</p>` : ""}
  <h1>${name}'s what your bank statement shows.</h1>
  <p class="sub">Hubricon read all ${st.lines.toLocaleString("en-US")} lines, ${esc(st.from)} to ${esc(st.to)}.${snap.sent ? ` Sent by Hagen, ${esc(longDate(snap.sent))}.` : ""}</p>

  ${top ? `<h2>This week</h2>
  <section class="rd-move" id="${esc(top.id)}">
    <p class="what">${esc(top.title)}</p>
    ${top.worth ? `<p class="worth">${esc(top.worth.text)}</p><p class="note">${esc(top.worth.note ?? "")}</p>` : ""}
    ${top.body ? `<p>${esc(top.body)}</p>` : ""}
    ${top.ahead ? `<p>${esc(top.ahead)}</p>` : ""}
    <p class="do">${esc(top.move)}</p>
    ${buttons(top, ctx)}
    ${depths(top, snap)}
  </section>` : ""}

  ${snap.shows.length ? `<h2>What your statement shows</h2>${snap.shows.map((f) => item(f, snap)).join("")}` : ""}

  ${snap.next.length ? `<h2>Coming next</h2><ul class="next">${snap.next.map((x) => `<li><b>${esc(x.what)}.</b> From ${esc(x.needs)}. A photo by text is enough.</li>`).join("")}</ul>` : ""}

  ${snap.more.length ? `<h2>More from your statement</h2>${snap.more.map((f) => item(f, snap)).join("")}` : ""}

  <h2>Everything we read</h2>
  <details class="every"><summary>Open everything we read</summary><div class="depth">
    ${snap.everything.filter((s) => s.rows.length).map((s) => `<h3>${esc(s.title)}</h3>${s.rows.length ? `<ul class="rows">${s.rows.map((r) => `<li><div class="r1"><span>${esc(r.what)}</span><span class="amt">${esc(r.amount)}</span></div>${r.lines.length ? `<div class="r2">Lines ${esc(r.lines.slice(0, 12).join(", "))}${r.lines.length > 12 ? ` and ${r.lines.length - 12} more` : ""}</div>` : ""}</li>`).join("")}</ul>` : ""}`).join("")}
  </div></details>

  <div class="rd-foot">
    <p>Every dollar here is from your statement. Tap "Show me the lines" under any of them to see where.</p>
    ${ctx.example ? "" : `<p>This page is yours. Anyone you send the link to can see it. If you lose your phone, text Hagen and he'll change the link.</p>`}
    <p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
  </div>
</main>
${ctx.example || ctx.preview ? "" : `<script>try{if(!navigator.webdriver&&document.visibilityState!=="prerender"){fetch("/api/reading",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({t:${JSON.stringify(String(ctx.token ?? ""))},answer:"opened"}),keepalive:true});}}catch(e){}</script>`}
</body>
</html>
`;
}
