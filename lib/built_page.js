/**
 * Build's own parts, beside lib/owner_page.js: the one way on for anything that is missing, handing it to the owner's own LLM, and the
 * button that gets what a list waits on.
 *
 *   buildButton({ id, title, main })   "Build it", on every gap, wherever it stands. Pressed, the hand-over opens in that place
 *   giveClaude(gap, opts)   the hand-over. Nothing connected: "Connect your LLM", with their request kept. Connected: the request, to paste to it
 *   lastHeard(gaps)         the last thing they said that nothing is built for yet
 *   needAction(needs)       the button for what a list waits on ("a stock count" -> Send a stock count), or ""
 *
 * No sentence here is about their words (docs/build/BUILD.md): not what they meant, not that it is right.
 *
 * Pure: strings in, a string out. The page's own (scripts/browser-graph.test.mjs): it imports no server module but words.
 */
import { LABEL, UNDER } from "./owner_mcp_words.js";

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

/** For someone who can't have it built: only the owner connects an LLM. */
export const KEPT = "Your words are kept here as you said them.";
export const BUILD_IT = "Build it";
export const buildButton = ({ id, title }, { main = false } = {}) => `<button class="${main ? "ow-yes" : "ow-save"}" type="button" data-gap-build="${esc(id)}" aria-label="${esc(`${BUILD_IT}: ${title}`)}">${BUILD_IT}</button>`;
/** Their words go to their own LLM with the id they are kept under, so what it writes is known to be the answer to them (lib/built/requests.js). */
export const TO_CLAUDE = "Your LLM builds this";
export const handed = ({ id, words }) => `Build this for me in Hubricon:\n\n${words}\n\n(Hubricon request ${id})`;
export const pieceAt = (id) => `#business?${new URLSearchParams({ piece: id })}`;
/**
 * on: whether their LLM is connected, seen by its first call. done: the piece that answers it already, { id, name, on } or null. again: a button that puts
 * their words back in the box. The element carries all it is drawn from, so the page can draw it again where it stands the moment the connection is seen.
 */
export function giveClaude({ id, words, title = "" }, { on = false, done = null, again = false } = {}) {
  const said = title && !words.startsWith(title) ? `<p class="gv-w">${esc(words)}</p>` : title ? `<p class="gv-w">${esc(words.slice(title.length).replace(/^[.\s]+/, ""))}</p>` : `<p class="gv-w">${esc(words)}</p>`;
  const body = done
    ? `<p>${done.on ? "Your LLM built it, and it is on." : "Your LLM wrote it. Try it, then turn it on."}</p><a class="ow-yes" href="${esc(pieceAt(done.id))}">Open ${esc(done.name)}</a>`
    : on ? `<p>Paste this to your LLM. It builds it on your files, and nothing turns on until you say yes.</p><button class="ow-yes" type="button" data-mcp-copy="${esc(handed({ id, words }))}">Copy your request</button><p class="gv-n" role="status" aria-live="polite" data-give-said></p>`
      : `<button class="ow-yes" type="button" data-mcp-open aria-haspopup="dialog">${LABEL}</button><p>${UNDER}</p>`;
  return `<section class="gv" data-give="${esc(id)}" data-give-words="${esc(words)}" data-give-title="${esc(title)}"${on ? " data-give-on" : ""}${done ? " data-give-done" : ""}${again ? " data-give-again" : ""}>`
    + `${title ? `<h3>${esc(title)}</h3>` : ""}${said}${body}${again ? `<button class="yr-gap-x" type="button" data-gap-again="${esc(id)}" data-words="${esc(words)}">Say it another way</button>` : ""}</section>`;
}

export const lastHeard = (g) => { const x = (g?.list ?? []).filter((y) => y.mine && y.when !== "On the call").at(-1); return x?.state === "heard" ? x : null; };
