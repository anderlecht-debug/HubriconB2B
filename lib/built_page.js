/**
 * Build's own parts, beside lib/owner_page.js: the lists nearest to what the owner said (lib/nearest.js), their own Claude beside them with the
 * same words, and the button that gets what a list waits on.
 *
 *   nearList(items, opts)   the lists and boards nearest to their words, each said by what it shows, with "Open this one"
 *   noneOf(gap, opts)       their own AI builds it with them, with their words carried over; or their words are kept
 *   nearBody(gap, items, opts)  both, side by side: neither is said to be what they asked for
 *   giveClaude(gap, opts)   while their Claude may write software here: the one way on, their words to it in one press
 *   nearTitle(items)        the heading over them, true whether or not one of them is it
 *   lastHeard(gaps)         the last thing they said that they have pressed nothing for yet
 *   needAction(needs)       the button for what a list waits on ("a stock count" -> Send a stock count), or ""
 *
 * No sentence here is about their words (docs/build/BUILD.md): not what they meant, not what is missing from a list, not that it is right.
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

/** Only what a list is, without when it shows. */
export const ruleSaid = (s) => String(s ?? "").replace(/ On Today every \w+\.$/, "");
/** A question, since Hubris is not sure: one it is sure of has opened already (lib/nearest.js `sure`). That there is none is said only where nothing is near. */
export const NOT_READY = "There's no ready list for that", IS_IT = "Is it one of these?", IS_THIS = "Is it this one?";
export const nearTitle = (items) => (items.length > 1 ? IS_IT : items.length ? IS_THIS : NOT_READY);
const many = (x) => (x.total === 1 ? x.noun : x.nouns ?? `${x.noun}s`);
/** What it finds today and the first two names on it, or what it waits on. A board has nothing in it before it is tried. */
export function foundToday(x) {
  if (x.kind === "software") return "";
  const w = waitingOn(x.needs);
  if (x.needs) return w ? `It's waiting on ${w.on}. ${w.how}`.trim() : x.needs;
  return x.total ? `${x.total.toLocaleString("en-US")} ${many(x)} today: ${x.first.join(x.first.some((n) => n.includes(",")) ? "; " : ", ")}${x.total > x.first.length ? " and more" : ""}.` : `No ${x.nouns ?? `${x.noun}s`} on it today.`;
}
/** press: null, or a button in place of "Open this one" (a setup sitting signs in first). */
/** What they said that this one does not go by (lib/left_out.js), so nobody opens it thinking it does: "This one doesn't go by March." */
export const leftSaid = (left) => (left?.length ? `This one doesn't go by ${left.length > 1 ? `${left.slice(0, -1).join(", ")} or ` : ""}${left.at(-1)}.` : "");
export const nearList = (items, { id, press = null } = {}) => (items.length ? `<ul class="nr">${items.map((x) => `<li data-near="${esc(x.key)}"><div><h3>${esc(x.name)}</h3><p>${esc(ruleSaid(x.shows))}</p>${leftSaid(x.left) ? `<p class="nr-n">${esc(leftSaid(x.left))}</p>` : ""}${foundToday(x) ? `<p class="nr-n">${esc(foundToday(x))}</p>` : ""}</div>${press ?? `<button class="ws-btn" type="button" data-gap-open="${esc(x.key)}" data-gap-of="${esc(id)}">Open this one</button>`}</li>`).join("")}</ul>` : "");

/** The door to their own Claude while software it writes is switched off (lib/built/live.js): it can still make a list with them, and is said to do no more. With it on there is giveClaude. */
export const LISTS = "Your Claude can make a list for it from your files. Nothing turns on until you say yes. Not connected yet? This shows you how.";
export const KEPT = "Your words are kept here as you said them.";
/** While their Claude may write software here (lib/built/live.js) there is one way on: their words, kept, go to it with the id they are kept under, so what it
 *  writes is known to be the answer to them (lib/built/requests.js). */
export const TO_CLAUDE = "Your Claude builds this";
export const handed = ({ id, words }) => `Build this for me in Hubricon:\n\n${words}\n\n(Hubricon request ${id})`;
export const pieceAt = (id) => `#business?${new URLSearchParams({ piece: id })}`;
/** on: whether their Claude is connected. done: the piece that answers it already, { id, name, on } or null. again: as noneOf's. */
export const giveClaude = (g, { on = false, done = null, again = false } = {}) => `<section class="nr-none nr-give" data-give="${esc(g.id)}">${done
  ? `<p>${done.on ? "Your Claude built it, and it is on." : "Your Claude wrote it. Try it, then turn it on."}</p><a class="ws-btn ws-btn-1" href="${esc(pieceAt(done.id))}">Open ${esc(done.name)}</a>`
  : `<p>Copy your words and paste them to your Claude. It builds the software on your own files, and nothing turns on until you say yes.</p><button class="ws-btn ws-btn-1" type="button" data-mcp-copy="${esc(handed(g))}">Copy for your Claude</button><p class="nr-n" role="status" aria-live="polite" data-give-said></p>`
    + `<p>${on ? "Your Claude is connected." : "Your Claude isn't connected yet."} <button class="hb-link" type="button" data-mcp-open data-words="${esc(handed(g))}" aria-haspopup="dialog">${on ? "See how it is connected" : "Connect it"}</button></p>`
    + `<p>Do you keep it in a spreadsheet now? <a href="${pieceAt("new")}">Start from a spreadsheet</a></p>`}${again ? `<button class="yr-gap-x" type="button" data-gap-again="${esc(g.id)}" data-words="${esc(g.words)}">Say it another way</button>` : ""}</section>`;
/** The one door to their own Claude with their words in hand (lib/owner_page.js mcpDialog: the words to give it, and how to connect it where it isn't). Whatever that door becomes, it is changed here and nowhere else. */
const askClaude = (words, main) => `<button class="ws-btn${main ? " ws-btn-1" : ""}" type="button" data-mcp-open data-words="${esc(words)}" aria-haspopup="dialog">Ask your Claude</button>`;
/** door: whether this person may connect an AI of their own. any: whether something near stands beside it. again: a button that puts their words back in the box. */
export const noneOf = ({ id, words }, { door = true, any = true, again = false } = {}) => `<section class="nr-none">${any && door ? `<h3>${BUILT}</h3>` : ""}<p>${door ? LISTS : KEPT}</p>${door ? askClaude(words, !any) : ""}${again ? `<button class="yr-gap-x" type="button" data-gap-again="${esc(id)}" data-words="${esc(words)}">Say it another way</button>` : ""}</section>`;
export const BUILT = "Or have it built";
/** The nearest for one thing they said and, beside them, their own Claude. answered: the search box's answer stands over them, so the question is asked here. */
export function nearBody(g, items, { door = true, again = false, press = null, answered = false, wrap = (x) => x } = {}) {
  if (!items.length) return noneOf(g, { door, any: answered, again });
  return `${answered ? `<h3 class="nr-is">${nearTitle(items)}</h3>` : ""}<div class="nr-two">${wrap(nearList(items, { id: g.id, press }))}${noneOf(g, { door, again })}</div>`;
}

export const lastHeard = (g) => { const x = (g?.list ?? []).filter((y) => y.mine).at(-1); return x?.state === "heard" ? x : null; };
