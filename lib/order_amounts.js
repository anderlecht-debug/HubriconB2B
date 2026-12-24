/**
 * Whether Hubris says how many to order. Off: what is running low is listed, by supplier, and how many of each is left for
 * the owner to type. No amount is worked out for them on any surface: Today, the orders screen, the owner's own AI, a
 * printed page or a file taken out (lib/order_amounts.test.mjs holds it). On: this week's orders come filled in
 * (docs/build/DOCUMENTS.md, "This week's orders").
 *
 * It is one setting for everybody and is changed here, on Hagen's word. After changing it, run `node scripts/demo-view.mjs`:
 * the demo's screens are kept as files, and lib/meet.test.mjs fails while they show the other one. Then run
 * `node scripts/argo.mjs --accept`, which records what a kept list of the stock shows (scripts/argo.test.mjs).
 *
 * Read when something is worked out and never when a file is loaded, so a test can turn it on for itself.
 */
export const AMOUNTS = { on: false };
/** What the screen, its folder on Today and the way back to it are called. */
export const ordersName = () => (AMOUNTS.on ? "This week's orders" : "Running low");
