/**
 * Hagen's view of one client's reading: the black box, opened. Written to brands/<code>/black-box.html
 * on his own machine by scripts/reading.mjs; never served, never in git.
 *
 * It answers, for this client: what came in; what was read; what each finding rests on, and the rule
 * that let it show; every sentence, and whether the code wrote it or wording laid over it (and by
 * whom); what the code held back and why; whether the guard passes; what was approved and sent, its
 * fingerprint and link; and what the owner did on the page.
 */
import { audit, sentences } from "./reading.js";

/** An open in the first 10 minutes after Hagen sent the link is most likely Hagen checking it. */
const yours = (e, published) => e.kind === "opened" && published?.at
  && new Date(e.at) - new Date(published.at) >= 0 && new Date(e.at) - new Date(published.at) < 600000;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function blackBox(snap, { sha = null, published = null, events = null } = {}) {
  const st = snap.statement;
  const problems = audit(snap);
  const worded = new Map((snap.worded ?? []).map((w) => [`${w.id}.${w.key}`, w]));
  const all = [snap.top, ...snap.shows, ...snap.more].filter(Boolean);
  const place = (f) => (f === snap.top ? "This week (top)" : snap.shows.includes(f) ? "What your statement shows" : "More from your statement");
  const lines = sentences(snap);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Black box — ${esc(st.file)}</title>
<style>
body { font: 15px/1.5 system-ui, sans-serif; margin: 0; background: #f6f4ef; color: #111; }
main { max-width: 72rem; margin: 0 auto; padding: 24px 16px 64px; }
h1 { font-size: 22px; } h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: #555; margin-top: 32px; }
table { border-collapse: collapse; width: 100%; background: #fff; } td, th { border: 1px solid #ddd; padding: 6px 8px; vertical-align: top; text-align: left; }
th { background: #eee; font-weight: 600; } .ok { color: #1a7f37; font-weight: 600; } .bad { color: #c62828; font-weight: 600; }
code { font-size: 13px; } .grid { display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 1000px) { .grid { grid-template-columns: minmax(0, 1fr) 420px; } }
iframe { width: 100%; height: 1400px; border: 1px solid #ccc; background: #fff; }
</style></head><body><main>
<h1>Black box: ${esc(snap.owner ?? "client")} · reading of ${esc(st.from)} to ${esc(st.to)}</h1>
<div class="grid"><div>

<h2>What came in</h2>
<table><tr><th>Statement</th><td>${esc(st.file)}: ${st.lines} lines, ${esc(st.from)} to ${esc(st.to)}, ${st.months} whole month(s)</td></tr>
<tr><th>How</th><td>${st.photo ? "Copied from photos; tied to the printed opening and closing balances to the cent (scripts/tie-statement.mjs)" : "The bank's own CSV"}</td></tr>
<tr><th>Read on</th><td>${esc(snap.made)} (the day "next" is counted from)</td></tr></table>

<h2>The guard</h2>
<p>${problems.length ? `<span class="bad">FAILS: ${problems.length} problem(s). The page will not be served.</span>` : `<span class="ok">Passes.</span> Every number and number word in every sentence (${lines.length}) is one the code computed; no banned word; no season under 13 months.`}</p>
${problems.length ? `<ul>${problems.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}

<h2>Shown to the owner (${all.length})</h2>
<table><tr><th>Where</th><th>Finding</th><th>Rule that let it show</th><th>What the file showed</th><th>Lines</th></tr>
${all.map((f) => `<tr><td>${esc(place(f))}</td><td><b>${esc(f.title)}</b><br><code>${esc(f.id)}</code></td><td>${esc(f.rule)}</td><td>${esc(f.shown)}</td><td>${f.lines.length}${f.lines.length ? `: ${esc(f.lines.slice(0, 10).map((r) => r.line).join(", "))}${f.lines.length > 10 ? "…" : ""}` : ""}</td></tr>`).join("")}
</table>

<h2>Every sentence, and who wrote it</h2>
<table><tr><th>Where</th><th>Sentence</th><th>Written by</th></tr>
${lines.map((s) => { const w = worded.get(s.where.split(".").slice(0, 2).join(".")); return `<tr><td><code>${esc(s.where)}</code></td><td>${esc(s.text)}</td><td>${w ? `${esc(w.by)}, checked by the guard (the code had: ${esc(w.code ?? "nothing")})` : "the code's own sentence"}</td></tr>`; }).join("")}
</table>

<h2>Held back, and why (never shown to the owner)</h2>
<table><tr><th>What</th><th>Why</th></tr>${snap.held.map((h) => `<tr><td>${esc(h.what)}</td><td>${esc(h.why)}</td></tr>`).join("")}</table>

<h2>Approved and sent</h2>
<table><tr><th>Fingerprint (sha256 of the snapshot)</th><td><code>${esc(sha ?? "not computed")}</code></td></tr>
<tr><th>Sent</th><td>${published ? esc(published.at ?? published.sent) : "not yet: a draft on this machine"}</td></tr>
<tr><th>Link</th><td>${published?.url ? `<code>${esc(published.url)}</code> (his key: never share it)` : "none yet"}</td></tr></table>

<h2>What he did on the page</h2>
${events == null ? "<p>Run <code>node scripts/reading.mjs box &lt;code&gt;</code> with the Supabase env set to load it.</p>"
    : events.length ? `<table><tr><th>When</th><th>What</th><th>On</th></tr>${events.map((e) => `<tr><td>${esc(e.at)}</td><td>${esc(e.kind)}${yours(e, published) ? " (within 10 minutes of sending: likely you checking the link)" : ""}</td><td>${esc(e.finding ?? "")}</td></tr>`).join("")}</table>`
      : "<p>Not opened yet.</p>"}

</div><div>
<h2>His page, as he sees it</h2>
<iframe src="reading.html" title="His page"></iframe>
</div></div>
</main></body></html>
`;
}
