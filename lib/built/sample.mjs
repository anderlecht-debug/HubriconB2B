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
