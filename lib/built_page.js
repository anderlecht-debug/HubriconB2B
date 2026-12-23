/**
 * Built's own parts, beside lib/owner_page.js: the box the owner says a gap in, first on the page with a few of their
 * own examples under it; what a gap nothing was built from offers next; and the button that gets what a list waits on. A gap is never left at "heard": the owner picks which list they meant, sends the file it needs,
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

/** What a list waits on, in the few words every place on its screen says it in, and what brings it. null for a reason, which is no thing to wait for. */
const WAITS = [[/\bquote logged\b/, "your first quote", "Write one from a customer's page and it fills in."], [/\bmade of\b/, "what an item is made of", "Say it on the item's page and it fills in."],
  [/\bstock count of your materials\b/, "a count of your materials", "Send it and this fills in."], [/\bstock count\b/, "a stock count", "Send it and this fills in."], [/\bsupplier bills\b.*\bsell\b/, "supplier bills for what you sell", "Send them and this fills in."],
  [/\bsupplier bills\b/, "your supplier bills", "Send them and this fills in."], [/\bpurchase orders\b.*\barrived\b/, "purchase orders with the day each arrived", "Send them and this fills in."], [/\bpurchase orders\b/, "your purchase orders", "Send them and this fills in."], [/\binvoice/, "", "Send it and this fills in."]];
export function waitingOn(needs) {
  const s = String(needs ?? "");
  if (!s || /\.$/.test(s)) return null;
  const [, what = "", how = ""] = WAITS.find(([re]) => re.test(s)) ?? [];
  return { on: what || s, how };
}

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

/** Their own AI, connected here, builds the whole of what they said with them (lib/owner_page.js mcpDialog): the way on where what we built is only part. */
export const wholeDoor = `<button class="ow-yes yr-need" type="button" data-mcp-open aria-haspopup="dialog">Have it built whole</button>`;
export const WHOLE = "Your own AI builds the whole of it with you, from your files, and puts it here for your yes.";
const quoted = (xs) => xs.map((s) => `“${s}”`).join(xs.length > 2 ? ", " : " and ").replace(/, (?=[^,]*$)/, " and ");

/** One gap nothing is built from, or only a part of: the lists it could mean, or the file the answer is in, and another way to say it. door: whether this person may connect an AI of their own. */
export function nextFor(x, { door = true } = {}) {
  const again = x.mine ? `<button class="yr-gap-x" type="button" data-gap-again="${esc(x.id)}" data-words="${esc(x.words)}">Say it another way</button>` : "";
  if (x.waits) return `<div class="yr-next"><p class="ow-note">The answer is in ${esc(x.waits)}. Send them and this can be built.</p><div class="ow-row">${needAction(x.waits, { main: false })}</div>${again}</div>`;
  if (x.limit) return `<div class="yr-next"><p class="ow-note">${esc(x.limit.say)}</p>${again}</div>`;
  // some of what they said is in no part of what was built: it is said, and never opened as the answer
  if (x.part) return `<div class="yr-next" data-part><p class="ow-note">I understood this much: ${esc(x.says)}.</p><p class="ow-note is-left"><b>Left out:</b> ${esc(quoted(x.left))}. That part I can't build from here yet.</p>${door ? `<p class="ow-note">${WHOLE}</p>` : ""}`
    + `<div class="ow-row">${door ? wholeDoor : ""}<a class="ow-save yr-need" href="#business?${esc(new URLSearchParams({ build: x.name }))}">Look at the part I understood</a></div>${again}</div>`;
  const guess = x.guess ? `<div class="ow-row"><a class="ow-save yr-need" href="#business?${esc(new URLSearchParams({ build: x.name }))}">Look at ${esc(x.name)}</a></div>` : "";
  const leaves = x.guess && x.left?.length ? `<p class="ow-note is-left"><b>It leaves out:</b> ${esc(quoted(x.left))}.</p>` : "";
  if (x.near?.length) return `<div class="yr-next"><p class="ow-note">${x.guess ? `My nearest guess:` : `I'm not sure what you meant. Is it ${x.near.length > 1 ? "one of these" : "this"}?`}</p>${guess ? `${guess}${leaves}<p class="ow-note">Or perhaps ${x.near.length > 1 ? "one of these" : "this"}:</p>` : ""}<div class="yr-near">`
    + x.near.map((n) => `<button class="ow-save yr-near-b" type="button" data-gap-mean="${esc(n.key)}" data-gap-of="${esc(x.id)}"><b>${esc(n.name)}</b><span>${esc(n.asked)}</span></button>`).join("") + `</div>${again}</div>`;
  if (x.guess) return `<div class="yr-next"><p class="ow-note">My nearest guess is ${esc(x.name)}. Not it? Say it another way.</p>${guess}${leaves}${again}</div>`;
  return again ? `<div class="yr-next"><p class="ow-note">I don't know enough to build this yet. Say what starts it, what you look at to decide, and what you do next. It stays in your words, and we read it on our side.</p>${again}</div>` : "";
}

/** The last gap the owner said in the app, where nothing was built from it, or only a guess: its question is asked beside the box. A bigger ask has its own screen (lib/build_page.js planScreen). */
export const lastHeard = (g) => { const x = (g?.list ?? []).filter((y) => y.mine).at(-1); return (x?.state === "heard" || x?.guess) && !x.missing && !x.plan ? x : null; };

export function askCard(g, tries = []) {
  const last = lastHeard(g);
  return `<section class="ws-card yr-ask" aria-label="Tell Hubris what is missing"><form class="yr-say" data-gap-form><label class="yr-say-l" for="yr-say-t">What do you still do by hand, or wish your software did?</label>`
    + `<textarea class="yr-say-t" id="yr-say-t" name="words" rows="2" maxlength="300" data-gap-words placeholder="Say it the way you would say it to us."></textarea>`
    + `<div class="ow-row"><button class="ow-yes" type="submit">Tell Hubris</button><span class="ow-note">I build what I can from your own files, and you see it before you turn it on.</span></div>`
    + `<p class="ow-said" role="status" aria-live="polite" data-gap-said></p></form>`
    + (last ? `<div class="yr-last"><p class="yr-asked">You said: “${esc(last.words)}”</p>${nextFor(last)}</div>` : "")
    + (tries.length ? `<div class="yr-tries"><p class="ws-label">Or start from one of these, about your own business</p><div class="yr-try-l">${tries.map((t) => `<button class="ow-save" type="button" data-gap-try="${esc(t)}">${esc(t)}</button>`).join("")}</div></div>` : "")
    + `</section>`;
}
