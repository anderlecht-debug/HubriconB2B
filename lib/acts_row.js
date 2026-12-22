/**
 * What can be done with a list or a thing, as one row. A wide screen shows every button. A phone shows the first row of
 * them and a More button that opens the rest (assets/owner.css, .act-more), so the list itself starts on the first screen
 * and nothing is hidden off the side. With one or two there is nothing to open.
 *
 *   moreOf(html)   the More button that goes ahead of these buttons, or "" where they are few
 *
 * Pure: strings in, a string out.
 */
export const moreOf = (html) => ((String(html).match(/<(?:a|button|summary|label)\b/g) ?? []).length > 2 ? '<label class="ws-btn act-more"><input type="checkbox"><span>More</span></label>' : "");
