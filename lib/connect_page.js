/**
 * What an owner reads before their LLM is connected (assets/connect.js draws it at /connect; lib/connect.js answers it). The app is named by its
 * web address, which was checked. What it calls itself is its own word, so it is quoted as that and never stands alone.
 *
 * Pure: strings in, a string out. The page's own: it imports nothing.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function askPage(a) {
  return `<h1 class="si-h">Connect <span class="cn-host">${esc(a.host)}</span> to ${esc(a.business)}</h1>`
    + `<p class="si-p">${a.name ? `It calls itself “${esc(a.name)}”. ` : ""}${a.here ? `Allow sends you back to a program on this computer (${esc(a.back)}). Press it only if you started this yourself just now.` : `Allow sends you back to ${esc(a.back)}.`}</p>`
    + `<dl class="cn-can"><dt>It can</dt><dd>Read your business in Hubricon: your files, customers, items, prices and costs.</dd><dd>Write software, lists and drafts for you. Nothing it makes is on until you say yes.</dd>`
    + `<dt>It can't</dt><dd>Send anything, charge anyone or change your books.</dd></dl>`
    + `<div class="cn-acts"><button type="button" class="si-btn" data-do="allow">Allow</button><button type="button" class="si-btn si-btn-2" data-do="no">No</button></div>`
    + `<p class="si-small">You can turn it off at any time in Hubricon, under Your LLM.</p><p class="si-said" role="status" aria-live="polite" data-said></p>`;
}
export const noPage = (say) => `<h1 class="si-h">Not connected</h1><p class="si-p">${esc(say)}</p><a class="si-btn si-btn-2 cn-home" href="/app">Open Hubricon</a>`;
