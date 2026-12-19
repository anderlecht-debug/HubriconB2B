/**
 * The proving ground's companies (scripts/trial/world.mjs runs them). Each is the kind of business the lead list is
 * made of: a wholesaler of industrial supplies, and a maker of industrial coatings. Every name, product, price and
 * figure is invented, and no place is named. A company says what it sells and to whom; how its accounts behave is
 * the world's, never the company's, so nothing here is shaped to what Hubris looks for.
 *
 *   items     [code, name, cost in cents, supplier, { price, bom, material }]
 *             a maker's products carry their own price and a bill of materials; its materials are bought, never sold
 *   kinds     { kind of customer: the codes it buys from ([] means the whole list) }
 *   heard     what the owner said on the demo, in their words (lib/demo.js DISCOVERY): invented
 */
const names = (firsts, lasts) => firsts.flatMap((f, i) => lasts.map((l, j) => [f, l, (i * 7 + j * 13) % 97])).sort((a, b) => a[2] - b[2]).map(([f, l]) => `${f} ${l}`);

/** Ashgrove Industrial Supply: fasteners, abrasives, cutting tools, hose and safety supplies, to shops and plants. */
export const ASHGROVE = {
  key: "ashgrove", business: "Ashgrove Industrial Supply", owner: "Marcus", is: "an industrial supply wholesaler",
  accounts: 78, size: 950, gaps: [7, 7, 10, 14, 14, 14, 21, 28, 30], accountPrefix: "A", firstInvoice: 41000,
  rent: 6800, payroll: 21500, openingBalance: 140000,
  items: [
    ["HCS-3816", "Hex cap screws, 3/8-16 x 1-1/2, grade 8, box of 100", 1840, "NORDEN FASTENER"],
    ["HCS-1213", "Hex cap screws, 1/2-13 x 2, grade 8, box of 50", 2260, "NORDEN FASTENER"],
    ["NUT-1213", "Hex nuts, 1/2-13, grade 8, box of 100", 1320, "NORDEN FASTENER"],
    ["WSH-12", "Flat washers, 1/2, hardened, box of 100", 890, "NORDEN FASTENER"],
    ["ANC-1245", "Wedge anchors, 1/2 x 4-1/2, box of 25", 2980, "NORDEN FASTENER"],
    ["TRD-3816", "Threaded rod, 3/8-16 x 6 ft, bundle of 10", 3350, "NORDEN FASTENER"],
    ["COW-45", "Cut-off wheels, 4-1/2 x .045, box of 50", 3120, "HALVARD ABRASIVES"],
    ["FLD-4560", "Flap discs, 4-1/2, 60 grit, box of 10", 2440, "HALVARD ABRASIVES"],
    ["GRW-7", "Grinding wheels, 7 x 1/4, box of 10", 2790, "HALVARD ABRASIVES"],
    ["SBD-2", "Surface conditioning discs, 2 in, box of 50", 3460, "HALVARD ABRASIVES"],
    ["DRL-29", "Cobalt drill set, 29 piece", 6480, "TESSON TOOLING"],
    ["EM-12", "Carbide end mills, 1/2, 4 flute, pack of 5", 8920, "TESSON TOOLING"],
    ["INS-CNMG", "Carbide inserts, CNMG 432, box of 10", 7350, "TESSON TOOLING"],
    ["TAP-SET", "Tap and die set, 40 piece", 5240, "TESSON TOOLING"],
    ["CTF-5", "Cutting fluid, semi-synthetic, 5 gal", 6130, "TESSON TOOLING"],
    ["HYH-12", "Hydraulic hose, 1/2 in, 2 wire, 50 ft", 9750, "MERIDIAN FLUID POWER"],
    ["HYF-12", "Hose fittings, 1/2 in JIC, pack of 25", 4380, "MERIDIAN FLUID POWER"],
    ["QDC-38", "Quick couplers, 3/8 in, pack of 10", 3890, "MERIDIAN FLUID POWER"],
    ["AIR-38", "Air hose, 3/8 in x 50 ft", 2650, "MERIDIAN FLUID POWER"],
    ["WWR-035", "Welding wire, ER70S-6, .035, 44 lb spool", 7120, "CALDER WELDING PRODUCTS"],
    ["ROD-7018", "Stick electrodes, 7018, 1/8, 50 lb", 10840, "CALDER WELDING PRODUCTS"],
    ["TIP-035", "Contact tips, .035, pack of 25", 1980, "CALDER WELDING PRODUCTS"],
    ["GLV-CUT", "Cut-resistant gloves, A4, dozen", 3940, "PRESCOTT SAFETY"],
    ["GLS-CLR", "Safety glasses, clear, box of 12", 1760, "PRESCOTT SAFETY"],
    ["EAR-200", "Foam ear plugs, box of 200 pair", 2580, "PRESCOTT SAFETY"],
    ["RSP-N95", "N95 respirators, box of 20", 2240, "PRESCOTT SAFETY"],
    ["RAG-25", "Shop rags, 25 lb box", 3180, "PRESCOTT SAFETY"],
    ["ABS-50", "Absorbent pads, universal, bale of 100", 4470, "PRESCOTT SAFETY"],
  ],
  kinds: {
    "machine shop": ["DRL-29", "EM-12", "INS-CNMG", "TAP-SET", "CTF-5", "HCS-3816", "SBD-2", "GLS-CLR", "RAG-25", "ABS-50", "GLV-CUT"],
    "fabricator": ["COW-45", "FLD-4560", "GRW-7", "WWR-035", "ROD-7018", "TIP-035", "HCS-1213", "NUT-1213", "WSH-12", "GLV-CUT", "GLS-CLR", "EAR-200"],
    "maintenance contractor": ["HCS-3816", "HCS-1213", "NUT-1213", "WSH-12", "ANC-1245", "TRD-3816", "COW-45", "DRL-29", "GLV-CUT", "RSP-N95", "AIR-38"],
    "equipment repair shop": ["HYH-12", "HYF-12", "QDC-38", "AIR-38", "HCS-1213", "NUT-1213", "RAG-25", "ABS-50", "FLD-4560", "GLS-CLR"],
    "plant": [],
  },
  names: names(["Harlow", "Kestrel", "Brightwater", "Tamarack", "Osprey", "Fenwick", "Larkin", "Redfern", "Stonebridge", "Calloway", "Wexford", "Ironvale", "Northgate", "Alder", "Corbin", "Thistle"],
    ["Machine", "Fabrication", "Mechanical", "Equipment Repair", "Manufacturing", "Precision", "Steel Works", "Industrial Services"]),
  tools: [{ name: "QuickBooks", monthly_usd: 90, statement: "INTUIT QUICKBOOKS ONLINE", day: 12 }, { name: "ShipRight", monthly_usd: 149, statement: "SHIPRIGHT SOFTWARE", day: 3 }],
  rebates: [{ supplier: "NORDEN FASTENER", rate: 0.02 }, { supplier: "TESSON TOOLING", rate: 0.015 }],
  heard: {
    tool: "QuickBooks", toolMonthly: "90",
    bend: "QuickBooks gives every customer the same price list, so the contract prices live in my head.",
    gaps: "I keep a spreadsheet of who hasn't ordered lately, and I chase late invoices by phone on Fridays.",
    wish: "Tell me when a shop stops buying cutting fluid before they're gone for good.",
  },
};

/** Corvale Coatings: a maker. It blends industrial coatings from resin, solvent and pigment and sells them in pails and drums. */
export const CORVALE = {
  key: "corvale", business: "Corvale Coatings", owner: "Renee", is: "a maker of industrial coatings", maker: true,
  accounts: 46, size: 3400, gaps: [14, 14, 21, 21, 28, 30, 30, 45], accountPrefix: "K", firstInvoice: 8800,
  rent: 11500, payroll: 38000, openingBalance: 220000,
  items: [
    ["EPX-5G", "Epoxy primer, grey, 5 gal pail", 0, "HOUSE", { price: 21400, bom: { "RES-EPX": 3.1, "SOL-XYL": 1.2, "PIG-TIO": 0.5, "PAIL-5": 1 } }],
    ["EPX-55", "Epoxy primer, grey, 55 gal drum", 0, "HOUSE", { price: 212000, bom: { "RES-EPX": 34, "SOL-XYL": 13, "PIG-TIO": 5.5, "DRUM-55": 1 } }],
    ["PUT-5G", "Polyurethane topcoat, safety yellow, 5 gal pail", 0, "HOUSE", { price: 28900, bom: { "RES-PU": 3.3, "SOL-MEK": 1.0, "PIG-YEL": 0.6, "PAIL-5": 1 } }],
    ["PUT-BLK", "Polyurethane topcoat, black, 5 gal pail", 0, "HOUSE", { price: 27600, bom: { "RES-PU": 3.3, "SOL-MEK": 1.0, "PIG-BLK": 0.5, "PAIL-5": 1 } }],
    ["ZRP-5G", "Zinc-rich primer, 5 gal pail", 0, "HOUSE", { price: 38700, bom: { "RES-EPX": 2.2, "ZN-DUST": 9, "SOL-XYL": 0.9, "PAIL-5": 1 } }],
    ["ALK-5G", "Alkyd enamel, machinery grey, 5 gal pail", 0, "HOUSE", { price: 15800, bom: { "RES-ALK": 3.4, "SOL-MIN": 1.3, "PIG-TIO": 0.4, "PAIL-5": 1 } }],
    ["ALK-55", "Alkyd enamel, machinery grey, 55 gal drum", 0, "HOUSE", { price: 154000, bom: { "RES-ALK": 37, "SOL-MIN": 14, "PIG-TIO": 4.4, "DRUM-55": 1 } }],
    ["HTA-1G", "High-temperature aluminium, 1 gal, case of 4", 0, "HOUSE", { price: 24300, bom: { "RES-SIL": 2.6, "PIG-ALU": 1.1, "SOL-XYL": 0.8 } }],
    ["THN-5G", "Reducer, 5 gal pail", 0, "HOUSE", { price: 9800, bom: { "SOL-XYL": 2.5, "SOL-MEK": 2.5, "PAIL-5": 1 } }],
    ["CLR-5G", "Clear sealer, 5 gal pail", 0, "HOUSE", { price: 19200, bom: { "RES-PU": 3.0, "SOL-MEK": 1.4, "PAIL-5": 1 } }],
    ["FLR-KIT", "Floor coating kit, 3 gal", 0, "HOUSE", { price: 23600, bom: { "RES-EPX": 2.4, "PIG-TIO": 0.3, "SOL-XYL": 0.3 } }],
    ["RES-EPX", "Epoxy resin, per gal", 2850, "VANTREY RESINS", { material: true }],
    ["RES-PU", "Polyurethane resin, per gal", 3640, "VANTREY RESINS", { material: true }],
    ["RES-ALK", "Alkyd resin, per gal", 1720, "VANTREY RESINS", { material: true }],
    ["RES-SIL", "Silicone resin, per gal", 4980, "VANTREY RESINS", { material: true }],
    ["SOL-XYL", "Xylene, per gal", 610, "OSTLER SOLVENTS", { material: true }],
    ["SOL-MEK", "MEK, per gal", 740, "OSTLER SOLVENTS", { material: true }],
    ["SOL-MIN", "Mineral spirits, per gal", 480, "OSTLER SOLVENTS", { material: true }],
    ["PIG-TIO", "Titanium dioxide, per lb", 265, "BELLAMY PIGMENTS", { material: true }],
    ["PIG-YEL", "Yellow oxide pigment, per lb", 310, "BELLAMY PIGMENTS", { material: true }],
    ["PIG-BLK", "Carbon black, per lb", 240, "BELLAMY PIGMENTS", { material: true }],
    ["PIG-ALU", "Aluminium paste, per lb", 690, "BELLAMY PIGMENTS", { material: true }],
    ["ZN-DUST", "Zinc dust, per lb", 215, "BELLAMY PIGMENTS", { material: true }],
    ["PAIL-5", "Steel pail, 5 gal, with lid", 640, "DRAYCOTT CONTAINER", { material: true }],
    ["DRUM-55", "Steel drum, 55 gal", 5900, "DRAYCOTT CONTAINER", { material: true }],
  ],
  kinds: {
    "equipment manufacturer": ["EPX-5G", "EPX-55", "PUT-5G", "PUT-BLK", "ALK-5G", "ALK-55", "THN-5G", "HTA-1G"],
    "steel fabricator": ["EPX-5G", "ZRP-5G", "ALK-5G", "PUT-BLK", "THN-5G", "EPX-55"],
    "painting contractor": ["EPX-5G", "PUT-5G", "PUT-BLK", "FLR-KIT", "CLR-5G", "THN-5G", "ZRP-5G"],
    "tank builder": ["ZRP-5G", "EPX-5G", "EPX-55", "PUT-5G", "HTA-1G", "THN-5G"],
    "distributor": [],
  },
  names: names(["Ravensworth", "Pellam", "Dunmore", "Ashby", "Trewin", "Halcyon", "Marlowe", "Sefton", "Quillan", "Bexley", "Orrin", "Castell"],
    ["Equipment", "Steel", "Painting", "Tank & Vessel", "Coatings Supply", "Trailer Works"]),
  tools: [{ name: "QuickBooks", monthly_usd: 235, statement: "INTUIT QUICKBOOKS ENTERPRISE", day: 9 }, { name: "BatchLog", monthly_usd: 320, statement: "BATCHLOG INC", day: 20 }],
  rebates: [{ supplier: "VANTREY RESINS", rate: 0.02 }],
  heard: {
    tool: "QuickBooks", toolMonthly: "235",
    bend: "Our batch software tracks what we make, not who has stopped buying it.",
    gaps: "Sales keeps the price sheets in a shared folder and nobody knows which customer is on which year's sheet.",
    wish: "Show me which fabricators have gone quiet on zinc primer.",
  },
};

export const COMPANIES = { ashgrove: ASHGROVE, corvale: CORVALE };
