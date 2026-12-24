import { crc32, deflateSync } from "node:zlib";

/** A plain picture of this size, as a browser hands one over. room: about how many more bytes it weighs. dots: what is packed in it instead of its own. */
export function pngOf(width, height, room = 0, dots = null) {
  const part = (type, d) => { const b = Buffer.concat([Buffer.from(type), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); }, head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 2, 0, 0, 0], 8);
  return `data:image/png;base64,${Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), part("IHDR", head), ...(room ? [part("tEXt", Buffer.alloc(room, 65))] : []), part("IDAT", dots ?? deflateSync(Buffer.alloc((width * 3 + 1) * height))), part("IEND", Buffer.alloc(0))]).toString("base64")}`;
}
/**
 * An invented delivery planner, as the owner's Claude would write it, for the tests of lib/built. No business's data.
 */
export const DELIVERIES = {
  name: "Deliveries", does: "Plans which truck takes which order, and what has gone out.",
  adds: [
    { id: "truck", name: "Truck", plural: "Trucks", means: "one of our own trucks", key: "truck", properties: { truck: { type: "text", means: "what we call it" }, holds: { type: "number", unit: "pallets", means: "how many pallets fit" } } },
    { id: "delivery", name: "Delivery", plural: "Deliveries", means: "one drop on one truck", key: "delivery", links: { customer: "customer", truck: "truck" },
      properties: { delivery: { type: "text", means: "which drop" }, customer: { type: "text", means: "who it goes to" }, truck: { type: "text", means: "the truck it goes on" }, on_day: { type: "date", means: "the day it goes" }, step: { type: "text", means: "where it stands", choices: ["Planned", "Loaded", "Delivered"] } } },
  ],
  reads: { customer: ["account", "last_order"], order: ["order", "account", "date"] },
  changes: [{ kind: "truck", may: ["add", "edit", "remove"], roles: [] }, { kind: "delivery", may: ["add", "edit", "remove"], roles: ["office"] }, { kind: "delivery", may: ["edit"], roles: ["warehouse"], only: ["step"] }],
  open_to: ["office", "warehouse"], today: [{ kind: "delivery", when: [{ property: "on_day", op: "=", value: "today" }], title: "{delivery} goes to {customer}", day: "on_day" }],
  not: ["It doesn't tell the customer anything."], checks: ["a new delivery starts as planned"],
};
export const filesFor = (manifest, more = {}) => ({ "manifest.json": JSON.stringify(manifest), "index.html": "<main id=\"app\"></main>", "style.css": "", "app.js": "document.getElementById('app').textContent = 'here';", ...(manifest.checks?.length ? { "checks.js": manifest.checks.map((c) => `check(${JSON.stringify(c)}, async () => true);`).join("\n") } : {}), ...more });
/** An invented stop sheet, filled from the one a dispatcher keeps in a spreadsheet: a kind whose lines have no name of their own, and one whose lines do. */
export const STOPS = {
  name: "Stop sheet", does: "Holds every stop, and prints the sheet for the driver.",
  adds: [
    { id: "stop", name: "Stop", plural: "Stops", means: "one drop at one customer", key: "stop", links: { customer: "customer", brings: "item" },
      sheet: { goes: "Ship date", customer: "Cust.", brings: "What" },
      properties: { stop: { type: "text", means: "which stop" }, customer: { type: "text", means: "who it goes to" }, brings: { type: "text", means: "what is on it" }, goes: { type: "date", means: "the day it goes" }, pieces: { type: "number", unit: "pieces", means: "how many pieces" }, step: { type: "text", means: "where it stands", choices: ["Planned", "Loaded", "Delivered"] }, note: { type: "text", means: "what the driver should know" } } },
    { id: "truck", name: "Truck", plural: "Trucks", means: "one of our own trucks", key: "truck", properties: { truck: { type: "text", means: "what we call it" }, pallets: { type: "number", unit: "pallets", means: "how many it holds" }, serviced: { type: "date", means: "the last day it was serviced" }, leased: { type: "yes/no", means: "whether it is leased" } } },
  ],
  changes: [{ kind: "stop", may: ["add", "edit", "remove"], roles: ["office"] }, { kind: "truck", may: ["add", "edit", "remove"], roles: [] }],
  open_to: ["office", "warehouse"],
};
