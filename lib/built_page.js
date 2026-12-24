/**
 * Build's own parts, beside lib/owner_page.js: "The nearest I have ready" for what the owner said (lib/nearest.js), the way to have it built
 * whole where none of those is it, and the button that gets what a list waits on.
 *
 *   nearList(items, opts)   the lists and boards nearest to their words, each said by what it shows, with "Open this one"
 *   noneOf(gap, opts)       "None of these is it": their own AI builds it with them, with their words carried over; or their words are kept
 *   nearBody(gap, items, opts)  both, in the order that is true: the lists first where one is ready for it, their Claude first where none is
 *   nearTitle(items)        the heading over them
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
/** Whether the first of them goes by what they said (lib/nearest.js `well`): where it does not, that is said first and the lists come after it. */
export const isReady = (items) => Boolean(items[0]?.well);
export const NOT_READY = "There's no ready list for that", CLOSE = "Close to it";
export const nearTitle = (items) => (isReady(items) ? "The nearest I have ready" : NOT_READY);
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

export const WHOLE = "Your Claude builds it from your files. Nothing turns on until you say yes. Not connected yet? This shows you how.";
export const KEPT = "Your words are kept here as you said them.";
/** The one door to their own Claude with their words in hand (lib/owner_page.js mcpDialog: the words to give it, and how to connect it where it isn't). Whatever that door becomes, it is changed here and nowhere else. */
const askClaude = (words, main) => `<button class="ws-btn${main ? " ws-btn-1" : ""}" type="button" data-mcp-open data-words="${esc(words)}" aria-haspopup="dialog">Ask your Claude</button>`;
/** door: whether this person may connect an AI of their own. any: how many lists stand over it. again: a button that puts their words back in the box. */
export const noneOf = ({ id, words }, { door = true, any = 2, again = false } = {}) => `<section class="nr-none">${any ? `<h3>${any > 1 ? "None of these is it" : "This isn't it"}</h3>` : ""}<p>${door ? WHOLE : KEPT}</p>${door ? askClaude(words, !any) : ""}${again ? `<button class="yr-gap-x" type="button" data-gap-again="${esc(id)}" data-words="${esc(words)}">Say it another way</button>` : ""}</section>`;
/** The lists for one thing they said, and the way on: after them where one is ready for it, and before them where none is. */
export function nearBody(g, items, { door = true, again = false, press = null, over = 0, wrap = (x) => x } = {}) {
  const list = items.length ? wrap(nearList(items, { id: g.id, press })) : "", ready = over > 0 || isReady(items);
  return ready ? list + noneOf(g, { door, any: items.length + over, again }) : noneOf(g, { door, any: 0, again }) + (list ? `<h3 class="nr-close">${CLOSE}</h3>${list}` : "");
}

export const lastHeard = (g) => { const x = (g?.list ?? []).filter((y) => y.mine).at(-1); return x?.state === "heard" ? x : null; };
