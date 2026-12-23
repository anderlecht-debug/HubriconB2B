/**
 * The words and the one press for a column that may be the invoice's, the bill's or the order's number (lib/number_said.js),
 * where the file's columns are shown and beside a live connection. Apart, so a page that draws them loads no reader. Pure.
 *   calledNumber(kind) -> "the invoice number"      numberPress({ kind, heading, is }) -> the button that says it is, or isn't
 */
const CALLED = { invoices: "invoice", bills: "bill", purchase_orders: "order" };
export const calledNumber = (kind) => `the ${CALLED[kind]} number`;
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const numberPress = ({ kind, heading, is }) => `<button type="button" class="ow-save" data-number-is="${is ? "yes" : "no"}" data-kind="${esc(kind)}" data-heading="${esc(heading)}">${is ? "It is" : "It isn't"} ${calledNumber(kind)}</button>`;
