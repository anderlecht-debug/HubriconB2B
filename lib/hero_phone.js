/**
 * The hero's phone (scripts/pages-v2.mjs homePhone): a sample's ordering page as the code draws it, on a phone, with a
 * photo of every item (the founder, 2026-12-11: "add some more color and fix the images up ... I would rather go by
 * SKUs"). The page builds the samples it holds with it, and /assets/site.js builds the one a visitor picks with it,
 * that product first in the last order, from /assets/phone-orders.json.
 *
 *   firstIn(order, item)   -> the sample with that product first in its last order: moved up if it was in it, else
 *                             added at its usual count (one, for the suggestion), the total summed again
 *   phoneScreen(order)     -> the page, then Review and Placed in templates the script swaps in, and the owner's card
 *   phoneIn(order)         -> the same order as it lands in the seller's own list
 *   photoOf(trade, item)   -> where a sample product's photo is served (assets/sku/)
 *   withPhotos(order, trade) -> a sample's order with every product's photo, for the home page's phone and the
 *                             demo's (assets/demo-app.js). Never a client's own: their page draws its packs.
 *
 * Imports only ./order_page.js, so the browser can load it (scripts/browser-graph.test.mjs).
 */
import { catalogOf, doneScreen, esc, money, orderScreen, reviewScreen } from "./order_page.js";

export const photoOf = (trade, item) => `/assets/sku/${trade}-${String(item).toLowerCase()}.webp`;
export const withPhotos = (order, trade) => (order?.last ? { ...order, photos: Object.fromEntries([...catalogOf(order).keys()].map((item) => [item, photoOf(trade, item)])) } : order);

export function firstIn(order, item) {
  const cat = catalogOf(order), u = cat.get(item);
  if (!u) return order;
  const had = order.last.lines.find((l) => l.item === item);
  const lines = [had ?? { item, name: u.name, qty: u.usual ?? 1, cents: u.cents }, ...order.last.lines.filter((l) => l.item !== item)];
  return { ...order, last: { ...order.last, lines, total: lines.reduce((s, l) => s + l.qty * cat.get(l.item).cents, 0) } };
}

// the page as the code draws it, its landmarks and ids taken out (several sit on one page); the one path a visitor can
// walk is Repeat last order, Confirm order, placed, so what is off that path is held still (inert)
const flat = (html) => html
  .replace(/<(\/?)(h1|h2|main|header|footer|section)\b/g, (_, slash, tag) => `<${slash}${tag === "h1" || tag === "h2" ? "p" : "div"}`)
  .replace(/\s(?:id|aria-labelledby)="[^"]*"/g, "")
  .replace(/<p class="or-suggest"/g, '<p class="or-suggest" inert').replace(/<button type="button" class="or-more"/g, '<button type="button" class="or-more" inert')
  .replace(/<label class="or-note">[\s\S]*?<\/label>/g, "");

export const phoneIn = (order) => `<p class="hp-in-k">In your orders, a moment later</p>`
  + `<p class="hp-in-h"><span>${esc(order.account)}</span><b class="ow-money">${money(order.last.total)}</b></p>`
  + `<p class="hp-in-n">${order.last.lines.length} lines, typed and priced.</p>`;

export function phoneScreen(order) {
  if (!order?.last?.lines?.length) throw new Error("the hero's phone: a sample with no last order");
  const cart = { items: Object.fromEntries(order.last.lines.map((l) => [l.item, l.qty])) };
  // placed, without an order number: none was placed
  const done = doneScreen({ delivery: order.delivery }).replace(/<p class="or-number">[\s\S]*?<\/p>/, "");
  return `<div class="hp-step">${flat(orderScreen(order, { items: {} }, { rows: 3 }))}</div>`
    + `<template data-step="review">${flat(reviewScreen(order, cart))}</template><template data-step="done">${flat(done)}</template>`
    + `<template data-step="in">${phoneIn(order)}</template>`;
}
