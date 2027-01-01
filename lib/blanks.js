/**
 * The boxes of a document somebody shares or copies as words (lib/document_page.js messageOf), filled with what was typed in
 * them: {{slot 1}} is one whose line is left off while it is empty, {{gap 0}} one the document needs, which shows as a blank to
 * write in. So no mark of ours ever leaves in somebody's message.
 *
 *   filledIn(text, typed)   typed: what is in each box, in the order they stand on the page
 *
 * Browser-safe, pure.
 */
export const filledIn = (text, typed = []) => String(text).split("\n").filter((l) => { const at = l.match(/\{\{slot (\d+)\}\}$/); return !at || typed[at[1]]; })
  .map((l) => l.replace(/\{\{(?:slot|gap) (\d+)\}\}/g, (_, i) => typed[i] || "____")).join("\n");
