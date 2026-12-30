/**
 * What the owner is told after sending papers (lib/owner_papers.js), one file or many: the browser adds up the counts of
 * each request and says it once. Pure, and read by the browser too (assets/owner-app.js).
 *   sentSaid({ read, used, ask, left, notes })   "I read 7 papers. 5 are in use. 2 need a look from you. ..."
 */
/** Said once, wherever a PDF or a picture is sent and nothing here reads one. */
export const NO_PAPERS = "A PDF or a picture can't be read yet. Send the spreadsheet or CSV behind it instead.";
const n = (k, w) => `${k.toLocaleString("en-US")} ${w}${k === 1 ? "" : "s"}`;
export function sentSaid({ read = 0, used = 0, ask = 0, left = 0, notes = [] } = {}) {
  const all = (k, one, many) => (k === read ? (read === 1 ? `It ${one}` : `They ${many}`) : `${k} ${k === 1 ? one : many}`);
  return [read ? `I read ${n(read, "paper")}.` : "", used ? `${all(used, "adds up and is in use", "add up and are in use")}.` : "", ask ? `${all(ask, "needs a look from you", "need a look from you")}.` : "",
    left ? `${n(left, "page")} ${left === 1 ? "was" : "were"} not a bill, an order or a packing slip, so I left ${left === 1 ? "it" : "them"} out.` : "", ...new Set(notes)].filter(Boolean).join(" ");
}
