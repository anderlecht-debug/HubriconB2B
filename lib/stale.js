/**
 * How long each kind of file may go unsent before it is called stale: invoices weekly, the rest monthly.
 *
 * Read by the owner's Home (lib/owner.js) and by the private page (lib/admin.js, lib/admin_rooms.js). It lives here,
 * alone, because the private page's page runs in a browser and takes it through lib/admin.js, while lib/owner.js builds
 * the owner's view on the server and imports modules a browser cannot load. scripts/browser-graph.test.mjs holds
 * that for every page.
 */
export const STALE_AFTER_DAYS = { invoices: 10, bills: 45, statement: 45 };
