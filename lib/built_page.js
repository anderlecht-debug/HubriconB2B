/**
 * Built's own parts, beside lib/owner_page.js: the box the owner says a gap in, first on the page with a few of their
 * own examples under it; what a gap nothing was built from offers next; and the button that gets what a list waits on. A gap is never left at "heard": the owner picks which list they meant, sends the file it needs,
 * or says it another way.
 *
 *   askCard(g, tries)     the box, three examples from their own files, and the question about the last gap they said
 *   checkParts(c, opts)   what is held up beside their words before anything opens: what it shows, what it doesn't cover, and the two buttons
 *   nearOnes(near, id)    the others it could be, each said by what it shows and what of their words it doesn't cover
 *   nextFor(gap)          what one heard gap offers: what was made of it, the file to send, another way to say it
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

/** Only what a list is, without what stands beside each row: for a button that names it. */
const rule = (s) => String(s ?? "").split(" Beside each:")[0].replace(/ On Today every \w+\.$/, "");
export const nearOnes = (near = [], id) => near.map((n) => `<button class="ow-save yr-near-b" type="button" data-gap-mean="${esc(n.key)}" data-gap-of="${esc(id)}"><b>${esc(n.name)}</b><span>${esc(n.shows ? rule(n.shows) : n.asked ?? n.why ?? "")}</span>${n.took?.length ? `<small>${esc(tookSaid(n.took))}</small>` : ""}${n.left?.length ? `<small>It leaves out ${esc(quoted(n.left))}.</small>` : ""}</button>`).join("");

/** Each thing said another way, in the list's own words: `I took “behind on their bills” to mean invoices past their due day.` */
export const byMeaning = (took = []) => [...new Set(took.map((t) => t.as))].map((as) => ({ as, said: took.filter((t) => t.as === as).map((t) => t.said) }));
export const tookSaid = (took = []) => (took.length ? `I took ${byMeaning(took).map((t) => `${quoted(t.said)} to mean ${t.as}`).join(", and ").replace(/, and (?=.*, and )/g, ", ")}.` : "");
export const WIDER = "So this shows more than you asked for: it isn't narrowed to that.";
/** A no, and what comes nearest where it isn't the opposite (lib/owner_gaps.js stop, nearest). */
export const cantSaid = (g) => `I can't make that from words here yet. What I have doesn't show this part: “${g.stop}”.${g.nearest ? ` The nearest I can show is ${g.nearest.name}, which isn't what you asked: ${rule(g.nearest.shows).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : ""}`;

/** Their words with each one that is not in the sentence marked, so what it misses is seen where they said it. */
export const markedWords = (said = []) => said.map((x, i) => { const pre = i ? " " : ""; return x.out ? `${pre}<mark>${esc(x.t)}</mark>` : `${pre}${esc(x.t)}`; }).join("").replace(/<\/mark> <mark>/g, " ");
/**
 * c: lib/owner_gaps.js `check`. Three things side by side (what they said, what it shows, what it doesn't cover) and two buttons; nothing opens
 * and nothing is called working before the first is pressed. words: false where theirs stand right over it already.
 */
export function checkParts(c, { words = true, guess = false, door = true, level = "h3", buttons = null } = {}) {
  const h = (t) => `<${level} class="ck-h">${t}</${level}>`;
  return `<div class="ck" data-check="${esc(c.key)}"><div class="ck-3${words ? "" : " is-2"}">${words ? `<div>${h("You said")}<p class="ck-said">${markedWords(c.said)}</p></div>` : ""}`
    + `<div>${h(`${guess ? "My nearest guess" : c.on ? "You have this on already" : "What I'd open"}: ${esc(c.name)}`)}<p class="ck-shows">${esc(c.shows)}</p>${(c.counts ?? []).map((x) => `<p class="ck-n">I count “${esc(x.said)}” as ${esc(x.as)}.</p>`).join("")}</div>`
    + `<div>${h("How I read your words")}${c.took?.length ? `<ul class="ck-took">${byMeaning(c.took).map((x) => `<li>I took ${esc(quoted(x.said))} to mean <b>${esc(x.as)}</b></li>`).join("")}</ul>` : ""}`
    + `${c.left?.length ? `<p class="ck-n">This leaves out:</p><ul class="ck-left">${c.left.map((x) => `<li>“${esc(x)}”</li>`).join("")}</ul>${c.wide ? `<p class="ck-n">${WIDER}</p>` : ""}` : `<p class="ck-n">${c.took?.length ? "Nothing you said is left out." : "Every word that matters in what you said is in it."}</p>`}</div></div>`
    + `<div class="ow-row">${buttons ?? `<button class="ow-yes" type="button" data-gap-open="${esc(c.key)}">Yes, open it</button><button class="ow-save" type="button" data-gap-not="${esc(c.key)}">That's not it</button>`}</div>`
    + (c.left?.length && door ? `<p class="ow-note">${WHOLE}</p><div class="ow-row">${wholeDoor.replace('class="ow-yes', 'class="ow-save')}</div>` : "") + `</div>`;
}

/** One gap nothing is built from, or only a part of: the lists it could mean, or the file the answer is in, and another way to say it. door: whether this person may connect an AI of their own. */
export function nextFor(x, { door = true } = {}) {
  const again = x.mine ? `<button class="yr-gap-x" type="button" data-gap-again="${esc(x.id)}" data-words="${esc(x.words)}">Say it another way</button>` : "";
  if (x.waits) return `<div class="yr-next"><p class="ow-note">The answer is in ${esc(x.waits)}. Send them and this can be built.</p><div class="ow-row">${needAction(x.waits, { main: false })}</div>${again}</div>`;
  if (x.limit) return `<div class="yr-next"><p class="ow-note">${esc(x.limit.say)}</p>${again}</div>`;
  const others = x.near?.length ? `<div class="yr-near">${nearOnes(x.near, x.id)}</div>` : "";
  // held up beside their words, and opened only on their press
  if (x.check) return `<div class="yr-next" data-part>${checkParts(x.check, { words: false, guess: x.guess, door })}${others ? `<p class="ow-note">Or perhaps ${x.near.length > 1 ? "one of these" : "this"}:</p>${others}` : ""}${again}</div>`;
  // what is left out is the point of it, so nothing is offered in its place
  if (x.stop) return `<div class="yr-next" data-stop><p class="ow-note">${esc(cantSaid(x))}</p>${door ? `<p class="ow-note">${WHOLE}</p><div class="ow-row">${wholeDoor}</div>` : ""}${others ? `<p class="ow-note">What I can make, which isn't the same:</p>${others}` : ""}${again}</div>`;
  if (others) return `<div class="yr-next"><p class="ow-note">${x.near[0].either ? "It could be either of these. Which did you mean?" : `I'm not sure what you meant. Is it ${x.near.length > 1 ? "one of these" : "this"}?`}</p>${others}${again}</div>`;
  return again ? `<div class="yr-next"><p class="ow-note">I don't know enough to build this yet. Say what starts it, what you look at to decide, and what you do next. It stays in your words, and we read it on our side.</p>${again}</div>` : "";
}

/** The last gap the owner said in the app, where nothing was built from it, or only a guess: its question is asked beside the box. A bigger ask has its own screen (lib/build_page.js planScreen). */
export const lastHeard = (g) => { const x = (g?.list ?? []).filter((y) => y.mine).at(-1); return (x?.state === "heard" || x?.guess || x?.check) && !x.missing && !x.plan ? x : null; };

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
