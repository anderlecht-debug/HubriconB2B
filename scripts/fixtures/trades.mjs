/**
 * The trades Hubris is shown in (Hagen, 2026-12-07: "making hubris for them. Trained for them and built for them").
 * Each profile tells Henderson Supply's story (scripts/fixtures/henderson/make.mjs) in another trade: the same
 * planted slipping, lost and won-back accounts, prices left behind, a supplier's rise, a slow payer, small drops, a
 * missed rebate and a paid tool, in that trade's own products, suppliers and customers. Every name, product, price
 * and figure is invented, and every screen that shows one says "An invented example" or SAMPLE DATA.
 *
 * Which profile a lead sees is lib/trades.js's tradeOf; this file and that one name the same trades
 * (scripts/trades.test.mjs holds them together).
 *
 *   PROFILES   { [trade]: profile }, FOOD first
 */
import { FOOD } from "./henderson/make.mjs";

/** Halvorsen Industrial Supply of Houston: bearings, hose, fasteners, abrasives, welding and safety supplies. */
export const INDUSTRIAL = {
  trade: "industrial", business: "Halvorsen Industrial Supply", owner: "Curtis", city: "Houston", phone: "713-555-0100",
  prefix: "MADE-UP-halvorsen-", seed: 20261207, address: "4800 Clinton Dr, Houston, TX 77020",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["BRG10", "Ball bearings, 6205-2RS, 10 ct", 2800, "GULF BEARING CO"],
    ["VBT05", "V-belts, B48, 5 ct", 3200, "GULF BEARING CO"],
    ["GRS10", "Grease cartridges, 14 oz, 10 ct", 3000, "GULF BEARING CO"],
    ["HYD50", "Hydraulic hose, 1/2 in, 50 ft", 9600, "BAYOU HYDRAULICS"],
    ["FTG25", "Hydraulic fittings, 1/2 in, 25 ct", 4400, "BAYOU HYDRAULICS"],
    ["WLD33", "Welding wire, ER70S-6, 33 lb spool", 5800, "RED RIVER WELDING"],
    ["ROD50", "Welding rod, 7018, 50 lb", 11200, "RED RIVER WELDING"],
    ["BLT50", "Hex bolts, grade 8, 1/2 x 2 in, 50 ct", 3300, "LONE STAR FASTENERS"],
    ["NUT10", "Hex nuts, grade 8, 1/2 in, 100 ct", 2200, "LONE STAR FASTENERS"],
    ["ANC50", "Wedge anchors, 1/2 x 4 in, 50 ct", 4100, "LONE STAR FASTENERS"],
    ["CUT50", "Cut-off wheels, 4-1/2 in, 50 ct", 3600, "TRINITY ABRASIVES"],
    ["FLP10", "Flap discs, 60 grit, 10 ct", 2400, "TRINITY ABRASIVES"],
    ["DRL29", "Cobalt drill bit set, 29 pc", 6400, "PECOS CUTTING TOOLS"],
    ["CTF05", "Cutting fluid, 5 gal pail", 6200, "PECOS CUTTING TOOLS"],
    ["GLV12", "Cut-resistant gloves, 12 pair", 3900, "METRO SAFETY"],
    ["GLS12", "Safety glasses, 12 ct", 1800, "METRO SAFETY"],
    ["EAR20", "Foam ear plugs, 200 pair", 2600, "METRO SAFETY"],
    ["TWL20", "Shop towels, 200 ct", 2100, "METRO SAFETY"],
  ],
  cross: "WLD33", crossWord: "welding wire", crossKinds: ["fabricator", "fabrication group", "welding shop"],
  drop: "TWL20",
  rebateSupplier: "BAYOU HYDRAULICS",
  planted: [
    { name: "Acme Fabrication", no: "C-1001", kind: "fabrication group", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Welding", no: "C-1002", kind: "welding shop", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Blue Door Mechanical", no: "C-1003", kind: "contractor", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Marigold Machine Works", no: "C-1004", kind: "machine shop", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Pecan Street Fabricators", no: "C-1005", kind: "fabricator", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Trinity Pipe Services", no: "C-1006", kind: "contractor", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Cedar Creek Machining", no: "C-1007", kind: "machine shop", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Northside Oilfield Services", no: "C-1008", kind: "oilfield service", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Lakeview Marine Repair", no: "C-1009", kind: "repair shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Rowlett Small Engine", no: "C-1010", kind: "repair shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Elm Fork Fabrication", "fabricator"], ["Redline Machine Works", "machine shop"], ["Ironwood Welding", "welding shop"],
    ["Twin Oaks Mechanical", "contractor"], ["Prairie Steel Erectors", "fabricator"], ["Bluebonnet Machining", "machine shop"],
    ["Lone Oak Well Service", "oilfield service"], ["Granite Ridge Builders", "contractor"], ["Riverbend Plant Services", "plant"],
    ["Cypress Creek Fabricators", "fabricator"], ["Mesquite Maintenance Co", "repair shop"], ["Eagle Pass Welding", "welding shop"],
    ["Hill Country Millwrights", "plant"], ["Caddo Trailer Works", "fabricator"], ["Brazos Valley Machine", "machine shop"],
    ["Sabine Pump & Compressor", "oilfield service"], ["Kessler Park Mechanical", "contractor"], ["Frio Gate & Rail", "welding shop"],
    ["Live Oak Molding", "plant"], ["Pedernales Steel", "fabricator"], ["Comal Precision", "machine shop"],
    ["Big Thicket Pipeline", "oilfield service"], ["Llano Electric Motors", "repair shop"], ["Guadalupe Tank Works", "fabricator"],
    ["Palo Duro Packaging", "plant"], ["Lampasas Welding & Repair", "welding shop"], ["Nueces Industrial Coatings", "contractor"],
    ["San Saba Ag Equipment", "repair shop"], ["Chisholm Trail Fabrication", "fabricator"], ["Medina Machine & Tool", "machine shop"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "B2B Portal", monthly_usd: 350, does: "buyer ordering", statement: "B2B PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Marigold Machine Works", move: "A win-back note to Marigold Machine Works", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Marigold Machine Works", move: "A second note to Marigold Machine Works, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Elm Fork Fabrication", move: "Offer Elm Fork Fabrication the welding wire its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Blue Door Mechanical", move: "A win-back note to Blue Door Mechanical", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Acme Fabrication", move: "A reorder reminder to Acme Fabrication", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Ironwood Welding", move: "Reprice Ironwood Welding to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Welding" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Acme Fabrication" },
    { date: "2026-12-03", time: "10:00", type: "Equipment demo", account: "Riverbend Plant Services" },
  ],
  bookingNotes: { "Equipment demo": "Bring the cordless band saw for their crew to try." },
};

export const PROFILES = { food: FOOD, industrial: INDUSTRIAL };
