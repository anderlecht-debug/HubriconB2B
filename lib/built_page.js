/**
 * Built's own parts, beside lib/owner_page.js: the box the owner says a gap in, first on the page with a few of their
 * own examples under it; what a gap nothing was built from offers next; and what a list that waits on something offers
 * instead of Keep. A gap is never left at "heard": the owner picks which list they meant, sends the file it needs,
 * or says it another way.
 *
 *   askCard(g, tries)     the box, three examples from their own files, and the question about the last gap they said
 *   nextFor(gap)          what one heard gap offers: "Did you mean", the file to send, another way to say it
 *   needAction(needs)     the button for what a list waits on ("a stock count" -> Send a stock count), or ""
 *
 * Pure: strings in, a string out. The page's own (scripts/browser-graph.test.mjs): it imports no server module.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const FILES = ".csv,.xlsx,.xls,.xlsm,.tsv,.txt,.json,.xml,text/csv,application/pdf,image/*";
const upload = (label, main) => `<label class="${main ? "ow-yes" : "ow-save"} yr-need"><input type="file" accept="${FILES}" data-upload hidden><span>${esc(label)}</span></label>`;
const way = (href, label, main) => `<a class="${main ? "ow-yes" : "ow-save"} yr-need" href="${esc(href)}">${esc(label)}</a>`;

/** What a list waits on, as the button that gets it. */
export function needAction(needs, { main = true } = {}) {
  const s = String(needs ?? "");
  if (!s || /\.$/.test(s)) return "";   // a whole sentence is a reason, not a thing to send (lib/own.js TOO_MUCH)
  if (/\bquote logged\b/.test(s)) return way("#business?thing=customer", "Write a quote from a customer's page", main);
  if (/\bmade of\b/.test(s)) return way("#business?thing=item", "Say what an item is made of", main);
  if (/\bstock count of your materials\b/.test(s)) return upload("Send a count of your materials", main);
  if (/\bstock count\b/.test(s)) return upload("Send a stock count", main);
  if (/\bsupplier bills\b/.test(s)) return upload("Send your supplier bills", main);
  if (/\bpurchase orders\b/.test(s)) return upload("Send your purchase orders", main);
  if (/\binvoice/.test(s)) return upload("Send that invoice export", main);
  return "";
}

/** What a bigger ask would do, what it takes from each side, and the piece they can start on today (lib/takes.js). */
function planPart(p, again) {
  const mine = p.yours.map((y) => `<li${y.have ? ' class="is-in"' : ""}>${esc(y.what)}${y.have ? " <span>Already in</span>" : ""}</li>`).join("");
  return `<div class="yr-next yr-plan" data-plan="${esc(p.id)}"><p class="ow-note">This is bigger than a list from your files, so here is what it takes.</p>`
    + `<dl><dt>What it would do</dt><dd>${esc(p.would)}</dd><dt>From you</dt><dd><ul>${mine}</ul></dd><dt>From us</dt><dd><ul>${p.ours.map((o) => `<li>${esc(o)}</li>`).join("")}</ul></dd></dl>`
    + (p.start ? `<p class="ow-note">You can start today:</p><div class="ow-row">${way(p.start.href, p.start.say, false)}</div>` : "") + `${again}</div>`;
}

/** One gap nothing is built from: the lists it could mean, or the file the answer is in, and another way to say it. */
export function nextFor(x) {
  const again = x.mine ? `<button class="yr-gap-x" type="button" data-gap-again="${esc(x.id)}" data-words="${esc(x.words)}">Say it another way</button>` : "";
  if (x.waits) return `<div class="yr-next"><p class="ow-note">The answer is in ${esc(x.waits)}. Send them and this can be built.</p><div class="ow-row">${needAction(x.waits, { main: false })}</div>${again}</div>`;
  if (x.plan) return planPart(x.plan, again);
  if (x.near?.length) return `<div class="yr-next"><p class="ow-note">${x.guess ? `My nearest guess is ${esc(x.name)}, ready below. Not it? Perhaps ${x.near.length > 1 ? "one of these" : "this"}:` : `I'm not sure what you meant. Is it ${x.near.length > 1 ? "one of these" : "this"}?`}</p><div class="yr-near">`
    + x.near.map((n) => `<button class="ow-save yr-near-b" type="button" data-gap-mean="${esc(n.key)}" data-gap-of="${esc(x.id)}"><b>${esc(n.name)}</b><span>${esc(n.asked)}</span></button>`).join("") + `</div>${again}</div>`;
  if (x.guess) return `<div class="yr-next"><p class="ow-note">My nearest guess is ${esc(x.name)}, ready below. Not it? Say it another way.</p>${again}</div>`;
  return again ? `<div class="yr-next"><p class="ow-note">I don't know enough to build this yet. Say what starts it, what you look at to decide, and what you do next. It stays in your words, and we read it on our side.</p>${again}</div>` : "";
}

/** The last gap the owner said in the app, where nothing was built from it, or only a guess: its question is asked beside the box. */
export const lastHeard = (g) => { const x = (g?.list ?? []).filter((y) => y.mine).at(-1); return (x?.state === "heard" || x?.guess) && !x.missing ? x : null; };

export function askCard(g, tries = []) {
  const last = lastHeard(g);
  return `<section class="ws-card yr-ask" aria-label="Tell Hubris what is missing"><form class="yr-say" data-gap-form><label class="yr-say-l" for="yr-say-t">What do you still do by hand, or wish your software did?</label>`
    + `<textarea class="yr-say-t" id="yr-say-t" name="words" rows="2" maxlength="300" data-gap-words placeholder="Say it the way you would say it to us."></textarea>`
    + `<div class="ow-row"><button class="ow-yes" type="submit">Tell Hubris</button><span class="ow-note">I build what I can from your own files, as a list you can keep.</span></div>`
    + `<p class="ow-said" role="status" aria-live="polite" data-gap-said></p></form>`
    + (last ? `<div class="yr-last"><p class="yr-asked">You said: “${esc(last.words)}”</p>${nextFor(last)}</div>` : "")
    + (tries.length ? `<div class="yr-tries"><p class="ws-label">Or start from one of these, about your own business</p><div class="yr-try-l">${tries.map((t) => `<button class="ow-save" type="button" data-gap-try="${esc(t)}">${esc(t)}</button>`).join("")}</div></div>` : "")
    + `</section>`;
}
