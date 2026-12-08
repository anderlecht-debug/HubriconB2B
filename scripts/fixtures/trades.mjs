/**
 * The trades Hubris is shown in (Hagen, 2026-12-07: "making hubris for them. Trained for them and built for them").
 * Each profile tells Henderson Supply's story (scripts/fixtures/henderson/make.mjs) in another trade: the same
 * planted slipping, lost and won-back accounts, prices left behind, a supplier's rise, a slow payer, small drops, a
 * missed rebate and a paid tool, in that trade's own products, suppliers and customers. Every name, product, price
 * and figure is invented, and every screen that shows one says "An invented example" or SAMPLE DATA.
 *
 * A profile may say what its business is (`is`, said in the demo as "an invented ..."); one that doesn't is a
 * distributor. A profile whose customers buy from different lines may say which products each kind buys (`lines`,
 * { [kind]: [code] }); one that doesn't sells every customer from the whole list. Which profile a lead sees is lib/trades.js's tradeOf; this file and that one name the same trades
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
    ["BRG10", "Bearings, 6205-2RS, 10 ct", 2800, "GULF BEARING CO"],
    ["VBT05", "V-belts, B48, 5 ct", 3200, "GULF BEARING CO"],
    ["GRS10", "Grease tubes, 14 oz, 10 ct", 3000, "GULF BEARING CO"],
    ["HYD50", "Hydraulic hose, 1/2 in, 50 ft", 9600, "BAYOU HYDRAULICS"],
    ["FTG25", "Hose fittings, 1/2 in, 25 ct", 4400, "BAYOU HYDRAULICS"],
    ["WLD33", "Welding wire, 33 lb spool", 5800, "RED RIVER WELDING"],
    ["ROD50", "Welding rod, 7018, 50 lb", 11200, "RED RIVER WELDING"],
    ["BLT50", "Grade 8 bolts, 1/2x2, 50 ct", 3300, "LONE STAR FASTENERS"],
    ["NUT10", "Grade 8 nuts, 1/2 in, 100 ct", 2200, "LONE STAR FASTENERS"],
    ["ANC50", "Wedge anchors, 1/2x4, 50 ct", 4100, "LONE STAR FASTENERS"],
    ["CUT50", "Cut-off wheels, 4-1/2, 50 ct", 3600, "TRINITY ABRASIVES"],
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

/** Whitcombe Building Supply of Fort Worth: lumber, drywall, fasteners, plumbing, roofing and HVAC, to contractors. */
export const BUILDING = {
  trade: "building", business: "Whitcombe Building Supply", owner: "Wade", city: "Fort Worth", phone: "817-555-0100",
  prefix: "MADE-UP-whitcombe-", seed: 20261208, address: "3100 Hemphill St, Fort Worth, TX 76110",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["STD10", "2x4 studs, 8 ft, 10 ct", 4200, "PINEY WOODS LUMBER"],
    ["PLY02", "Plywood, 1/2 CDX, 2 sheets", 6400, "PINEY WOODS LUMBER"],
    ["OSB04", "OSB, 7/16 in, 4 sheets", 5600, "PINEY WOODS LUMBER"],
    ["DRY05", "Drywall, 1/2 in, 4x8, 5 sheets", 6000, "GULF DRYWALL"],
    ["MUD02", "Joint compound, 2 pails", 3600, "GULF DRYWALL"],
    ["ADH12", "Construction adhesive, 12 ct", 4800, "GULF DRYWALL"],
    ["NLS50", "Framing nails, 16d, 50 lb", 5400, "HILL COUNTRY JOBSITE SUPPLY"],
    ["SCR05", "Deck screws, 3 in, 5 lb", 2800, "HILL COUNTRY JOBSITE SUPPLY"],
    ["HNG25", "Joist hangers, 2x8, 25 ct", 3900, "HILL COUNTRY JOBSITE SUPPLY"],
    ["BAG50", "Contractor bags, 50 ct", 1800, "HILL COUNTRY JOBSITE SUPPLY"],
    ["PEX03", "PEX pipe, 1/2 in, 300 ft coil", 7200, "BRAZOS PLUMBING SUPPLY"],
    ["FIT25", "PEX fittings, 1/2 in, 25 ct", 3000, "BRAZOS PLUMBING SUPPLY"],
    ["VLV10", "Ball valves, 3/4 in, 10 ct", 6800, "BRAZOS PLUMBING SUPPLY"],
    ["SHG03", "Shingles, architectural, 3 bdl", 10500, "COASTAL ROOFING SUPPLY"],
    ["UND01", "Roof underlayment, 1 roll", 8800, "COASTAL ROOFING SUPPLY"],
    ["DRP10", "Drip edge, 10 ft, 10 ct", 3600, "COASTAL ROOFING SUPPLY"],
    ["FLT12", "AC filters, 16x25x1, 12 ct", 3000, "PANHANDLE HVAC"],
    ["DCT04", "Flex duct, 6 in x 25 ft, 4 ct", 6200, "PANHANDLE HVAC"],
  ],
  cross: "ADH12", crossWord: "construction adhesive", crossKinds: ["home builder", "remodeler", "framing crew"],
  drop: "BAG50",
  rebateSupplier: "PINEY WOODS LUMBER",
  planted: [
    { name: "Summit Homebuilders", no: "C-1001", kind: "home builder", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Remodeling", no: "C-1002", kind: "remodeler", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Red Oak Roofing", no: "C-1003", kind: "roofer", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Larkspur Plumbing", no: "C-1004", kind: "plumber", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Pecan Hollow Homes", no: "C-1005", kind: "home builder", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Stonegate Framing", no: "C-1006", kind: "framing crew", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Cedar Ridge Remodeling", no: "C-1007", kind: "remodeler", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Northgate Property Services", no: "C-1008", kind: "property manager", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Lakeside Handyman", no: "C-1009", kind: "handyman", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Rowan's Fix-It", no: "C-1010", kind: "handyman", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Bell County Homes", "home builder"], ["Prairie Wind Remodeling", "remodeler"], ["Straightline Framing", "framing crew"],
    ["Hailstone Roofing", "roofer"], ["Clearwater Plumbing", "plumber"], ["Polar Air Heating & Cooling", "HVAC contractor"],
    ["Wildflower Custom Homes", "home builder"], ["Old Mill Remodeling", "remodeler"], ["True Square Framing", "framing crew"],
    ["Lone Pine Property Group", "property manager"], ["Sandstone Builders", "home builder"], ["Hearthside Remodeling", "remodeler"],
    ["Plumb Line Framing", "framing crew"], ["Tallgrass Roofing", "roofer"], ["Rio Bravo Plumbing", "plumber"],
    ["Mesa Verde Homes", "home builder"], ["Bluestem Remodeling", "remodeler"], ["Cottonwood Framing", "framing crew"],
    ["Coolbreeze Mechanical", "HVAC contractor"], ["Elm Street Apartments", "property manager"], ["Ranch Road Homes", "home builder"],
    ["Porch Light Remodeling", "remodeler"], ["Westfork Roofing", "roofer"], ["Deep Well Plumbing", "plumber"],
    ["Allsorts Handyman", "handyman"], ["Sundown Builders", "home builder"], ["Nine Mile Framing", "framing crew"],
    ["Comfort Zone Air", "HVAC contractor"], ["Shady Grove Property Co", "property manager"], ["Fieldstone Remodeling", "remodeler"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Contractor Portal", monthly_usd: 300, does: "contractor ordering", statement: "CONTRACTOR PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Larkspur Plumbing", move: "A win-back note to Larkspur Plumbing", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Larkspur Plumbing", move: "A second note to Larkspur Plumbing, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Bell County Homes", move: "Offer Bell County Homes the construction adhesive its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Red Oak Roofing", move: "A win-back note to Red Oak Roofing", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Summit Homebuilders", move: "A reorder reminder to Summit Homebuilders", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Straightline Framing", move: "Reprice Straightline Framing to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Remodeling" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Summit Homebuilders" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Wildflower Custom Homes" },
  ],
  bookingNotes: { "Sales visit": "Bring the window and door catalog for their spring builds." },
};

/** Pemberton Janitorial Supply of San Antonio: paper, liners, chemicals, mops and dispensers, to cleaning crews and buildings. */
export const JANITORIAL = {
  trade: "janitorial", business: "Pemberton Janitorial Supply", owner: "Gail", city: "San Antonio", phone: "210-555-0100",
  prefix: "MADE-UP-pemberton-", seed: 20261209, address: "1500 S Flores St, San Antonio, TX 78204",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["TTP96", "Toilet tissue, 2-ply, 96 rolls", 5200, "ALAMO PAPER CO"],
    ["PTW12", "Roll towels, 800 ft, 12 ct", 4600, "ALAMO PAPER CO"],
    ["MLF40", "Multifold towels, 4,000 ct", 3800, "ALAMO PAPER CO"],
    ["LNR25", "Liners, 40-45 gal, 250 ct", 3400, "GULF POLY BAGS"],
    ["LNR10", "Trash liners, 55 gal, 100 ct", 3000, "GULF POLY BAGS"],
    ["DSF04", "Disinfectant, 1 gal, 4 ct", 4400, "LONGHORN CHEMICAL"],
    ["NCF05", "Neutral floor cleaner, 5 gal", 5200, "LONGHORN CHEMICAL"],
    ["FFN05", "Floor finish, high-gloss, 5 gal", 6800, "LONGHORN CHEMICAL"],
    ["GCL04", "Glass cleaner, 1 gal, 4 ct", 2800, "LONGHORN CHEMICAL"],
    ["DEG05", "Degreaser, 5 gal", 6400, "LONGHORN CHEMICAL"],
    ["NTG10", "Nitrile gloves, 10 boxes", 6200, "BLUEBONNET SAFETY"],
    ["MOP12", "Wet mop heads, 24 oz, 12 ct", 4200, "RIO GRANDE MOPS & BROOMS"],
    ["BRM06", "Push brooms, 24 in, 6 ct", 5400, "RIO GRANDE MOPS & BROOMS"],
    ["MPB01", "Mop bucket, 35 qt", 7800, "RIO GRANDE MOPS & BROOMS"],
    ["SOP04", "Foam soap refills, 1 L, 4 ct", 4800, "HILL COUNTRY DISPENSERS"],
    ["SAN04", "Sanitizer refills, 1 L, 4 ct", 5000, "HILL COUNTRY DISPENSERS"],
    ["AIR12", "Air freshener refills, 12 ct", 3300, "HILL COUNTRY DISPENSERS"],
    ["URS10", "Urinal screens, 10 ct", 1600, "HILL COUNTRY DISPENSERS"],
  ],
  cross: "FFN05", crossWord: "floor finish", crossKinds: ["janitorial company", "cleaning contractor", "building services"],
  drop: "URS10",
  rebateSupplier: "ALAMO PAPER CO",
  planted: [
    { name: "Mission Building Services", no: "C-1001", kind: "building services", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Cleaning Crew", no: "C-1002", kind: "cleaning contractor", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Hillcrest Apartments", no: "C-1003", kind: "apartment complex", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Cypress Hollow Academy", no: "C-1004", kind: "school", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Brightway Janitorial", no: "C-1005", kind: "janitorial company", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Riverside Medical Offices", no: "C-1006", kind: "medical office", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Pearl Street Hotel", no: "C-1007", kind: "hotel", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Northpark Property Management", no: "C-1008", kind: "property manager", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Corner Pocket Barbershop", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Main Street Nail Salon", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Sparkle Janitorial", "janitorial company"], ["Clearview Cleaning", "cleaning contractor"], ["Alamo Building Services", "building services"],
    ["Stone Oak Apartments", "apartment complex"], ["Westside Elementary", "school"], ["Riverbend Inn", "hotel"],
    ["Bright Star Janitorial", "janitorial company"], ["Night Shift Cleaning", "cleaning contractor"], ["Crown Facility Services", "building services"],
    ["Medina Valley Medical", "medical office"], ["Evergreen Janitorial", "janitorial company"], ["Fresh Start Cleaning", "cleaning contractor"],
    ["Sentinel Building Services", "building services"], ["Las Palmas Apartments", "apartment complex"], ["Hilltop Middle School", "school"],
    ["Mission Trail Hotel", "hotel"], ["Pinnacle Janitorial", "janitorial company"], ["Shine Right Cleaning", "cleaning contractor"],
    ["Cornerstone Facility Care", "building services"], ["Oakwell Family Clinic", "medical office"], ["Prairie Rose Apartments", "apartment complex"],
    ["Blue Ribbon Janitorial", "janitorial company"], ["Top Notch Cleaning", "cleaning contractor"], ["Lone Oak Learning Center", "school"],
    ["Gateway Plaza Hotel", "hotel"], ["Ridgeline Property Group", "property manager"], ["Silver Lining Janitorial", "janitorial company"],
    ["Spick & Span Cleaning", "cleaning contractor"], ["Tri-County Building Services", "building services"], ["Valley View Dental", "medical office"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Supply Order Portal", monthly_usd: 250, does: "customer ordering", statement: "SUPPLY ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Cypress Hollow Academy", move: "A win-back note to Cypress Hollow Academy", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Cypress Hollow Academy", move: "A second note to Cypress Hollow Academy, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Sparkle Janitorial", move: "Offer Sparkle Janitorial the floor finish its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Hillcrest Apartments", move: "A win-back note to Hillcrest Apartments", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Mission Building Services", move: "A reorder reminder to Mission Building Services", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Alamo Building Services", move: "Reprice Alamo Building Services to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Cleaning Crew" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Mission Building Services" },
    { date: "2026-12-03", time: "10:00", type: "Equipment demo", account: "Stone Oak Apartments" },
  ],
  bookingNotes: { "Equipment demo": "Bring the walk-behind scrubber for their maintenance crew to try." },
};

/** Ostrander Metals of Garland: steel bar, tube, plate and sheet, aluminum and stainless, cut to order for fabricators. */
export const METALS = {
  trade: "metals", business: "Ostrander Metals", owner: "Glen", city: "Garland", phone: "972-555-0100",
  prefix: "MADE-UP-ostrander-", seed: 20261210, address: "2200 Forest Ln, Garland, TX 75042",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["ANG20", "Steel angle, 2x2x1/4, 20 ft", 4600, "GALVESTON BAY STEEL"],
    ["FLT20", "Flat bar, 1/4 x 2 in, 20 ft", 3800, "GALVESTON BAY STEEL"],
    ["RND20", "Round bar, 1 in, 20 ft", 4200, "GALVESTON BAY STEEL"],
    ["CHN20", "Channel, C4 x 5.4, 20 ft", 6200, "GALVESTON BAY STEEL"],
    ["SQT24", "Square tube, 2x2x11ga, 24 ft", 5200, "TRINITY TUBE CO"],
    ["RCT24", "Rect tube, 2x4x11ga, 24 ft", 7400, "TRINITY TUBE CO"],
    ["PIP21", "Pipe, 2 in sch 40, 21 ft", 6800, "TRINITY TUBE CO"],
    ["PLT24", "Plate, 3/16 x 24 x 48 in", 9800, "PERMIAN PLATE"],
    ["SHT48", "Sheet, 14ga, 4x8 ft", 8800, "PERMIAN PLATE"],
    ["EXP48", "Expanded metal, 4x8 ft", 7600, "PERMIAN PLATE"],
    ["ALS48", "Aluminum sheet, .063, 4x8", 9400, "BAYOU ALUMINUM"],
    ["ALA20", "Aluminum angle, 2x2, 20 ft", 5600, "BAYOU ALUMINUM"],
    ["ALT20", "Aluminum tube, 1x1, 20 ft", 4400, "BAYOU ALUMINUM"],
    ["SSS48", "Stainless sheet, 16ga, 4x8", 11200, "HOUSTON STAINLESS"],
    ["SSF20", "Stainless flat, 1/8x2, 20 ft", 7200, "HOUSTON STAINLESS"],
    ["GRT24", "Bar grating, 24 x 36 in", 6400, "LONGVIEW GRATING"],
    ["STP12", "Stair treads, 36 in, 12 ct", 9600, "LONGVIEW GRATING"],
    ["CAP50", "Tube end caps, 2 in, 50 ct", 2600, "LONGVIEW GRATING"],
  ],
  cross: "ALS48", crossWord: "aluminum sheet", crossKinds: ["fabricator", "fabrication group", "welding shop"],
  drop: "CAP50",
  rebateSupplier: "GALVESTON BAY STEEL",
  planted: [
    { name: "Lone Star Ornamental Iron", no: "C-1001", kind: "fabrication group", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Ironworks", no: "C-1002", kind: "welding shop", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Bluebird Trailers", no: "C-1003", kind: "trailer builder", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Magnolia Fence & Gate", no: "C-1004", kind: "fence contractor", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Westpoint Fabricators", no: "C-1005", kind: "fabricator", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Coastal Tank & Vessel", no: "C-1006", kind: "tank builder", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Briarwood Machine Co", no: "C-1007", kind: "machine shop", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Gulf Freeport Constructors", no: "C-1008", kind: "contractor", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Anvil & Ember Forge", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Back Forty Ag Repair", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Ironhorse Fabrication", "fabricator"], ["Hot Rod Welding", "welding shop"], ["Southfork Steel Works", "fabrication group"],
    ["Pine Island Machine", "machine shop"], ["Longhorn Trailer Mfg", "trailer builder"], ["Stockyard Fence Co", "fence contractor"],
    ["Ballpark Fabricators", "fabricator"], ["Blue Arc Welding", "welding shop"], ["Prairie Iron Works", "fabrication group"],
    ["Twin Rivers Machine", "machine shop"], ["Red Dirt Trailers", "trailer builder"], ["Cross Timbers Construction", "contractor"],
    ["Steelhead Fabrication", "fabricator"], ["Tejas Welding & Repair", "welding shop"], ["Panhandle Structural", "fabrication group"],
    ["Rolling Plains Ag Works", "trailer builder"], ["Sunbelt Railing", "fence contractor"], ["Ironclad Fabricators", "fabricator"],
    ["Mesquite Arc Works", "welding shop"], ["Hondo Tank Co", "tank builder"], ["Granbury Machine Shop", "machine shop"],
    ["Northfield Constructors", "contractor"], ["Gatepost Ironworks", "fabricator"], ["Lazy K Welding", "welding shop"],
    ["Brazos Metal Buildings", "fabrication group"], ["Cypress Gate & Rail", "fence contractor"], ["Big Country Trailers", "trailer builder"],
    ["Riverside Process Plant", "plant"], ["Copperhead Fabrication", "fabricator"], ["High Plains Welding", "welding shop"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Quote Portal", monthly_usd: 275, does: "online quotes", statement: "QUOTE PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Magnolia Fence & Gate", move: "A win-back note to Magnolia Fence & Gate", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Magnolia Fence & Gate", move: "A second note to Magnolia Fence & Gate, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Ironhorse Fabrication", move: "Offer Ironhorse Fabrication the aluminum sheet its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Bluebird Trailers", move: "A win-back note to Bluebird Trailers", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Lone Star Ornamental Iron", move: "A reorder reminder to Lone Star Ornamental Iron", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Southfork Steel Works", move: "Reprice Southfork Steel Works to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Ironworks" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Lone Star Ornamental Iron" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Longhorn Trailer Mfg" },
  ],
  bookingNotes: { "Sales visit": "Bring the price sheet for their spring trailer run." },
};

/** Thibodeaux Paper & Packaging of Stafford: boxes, film, tape and foodservice disposables, to warehouses and kitchens. */
export const PACKAGING = {
  trade: "packaging", business: "Thibodeaux Paper & Packaging", owner: "Renee", city: "Stafford", phone: "281-555-0100",
  prefix: "MADE-UP-thibodeaux-", seed: 20261211, address: "12000 Murphy Rd, Stafford, TX 77477",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["BOX12", "Boxes, 12x12x12, 25 ct", 2400, "BAYOU CORRUGATED"],
    ["BOX18", "Boxes, 18x12x12, 25 ct", 3000, "BAYOU CORRUGATED"],
    ["BOX24", "Boxes, 24x18x18, 20 ct", 4200, "BAYOU CORRUGATED"],
    ["STF18", "Stretch film, 18 in, 4 rolls", 6400, "GULF FILM CO"],
    ["PBG10", "Poly bags, 10x13, 1,000 ct", 3600, "GULF FILM CO"],
    ["BBL12", "Bubble wrap, 12 in x 175 ft", 3200, "GULF FILM CO"],
    ["TAP36", "Packing tape, 2 in, 36 rolls", 4800, "LONE PINE TAPE"],
    ["LBL05", "Shipping labels, 4x6, 500", 2200, "LONE PINE TAPE"],
    ["STR01", "Poly strapping, 1/2 in, coil", 5400, "LONE PINE TAPE"],
    ["CUP10", "Cups, 16 oz, 1,000 ct", 5200, "COASTAL FOODSERVICE"],
    ["LID10", "Cup lids, 16 oz, 1,000 ct", 3400, "COASTAL FOODSERVICE"],
    ["CLM20", "Clamshells, 9x9, 200 ct", 4400, "COASTAL FOODSERVICE"],
    ["NAP30", "Dinner napkins, 3,000 ct", 3800, "COASTAL FOODSERVICE"],
    ["KRF30", "Kraft paper, 30 in roll", 6200, "TEXAS PAPER MILLS"],
    ["TIS48", "Tissue paper, 20x30, 480", 2800, "TEXAS PAPER MILLS"],
    ["CRT25", "Paper carry bags, 250 ct", 4600, "TEXAS PAPER MILLS"],
    ["PAL10", "Pallets, 48x40, 10 ct", 9800, "ALAMO PALLET"],
    ["COR50", "Corner boards, 36 in, 50 ct", 3000, "ALAMO PALLET"],
  ],
  cross: "STF18", crossWord: "stretch film", crossKinds: ["warehouse", "fulfillment center", "distribution center"],
  drop: "TIS48",
  rebateSupplier: "BAYOU CORRUGATED",
  planted: [
    { name: "Gulfgate Distribution Center", no: "C-1001", kind: "distribution center", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Fulfillment", no: "C-1002", kind: "fulfillment center", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Bayou City Bakery", no: "C-1003", kind: "bakery", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Sugar Land Print Shop", no: "C-1004", kind: "print shop", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Northwest Cold Storage", no: "C-1005", kind: "warehouse", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Brookhollow Foods Plant", no: "C-1006", kind: "food plant", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Westheimer Taqueria", no: "C-1007", kind: "restaurant", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Clear Lake Medical Supply", no: "C-1008", kind: "distributor", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Rosewood Florist", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Montrose Gift Shop", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Port City Warehousing", "warehouse"], ["Ship Right Fulfillment", "fulfillment center"], ["Beltway 8 Distribution", "distribution center"],
    ["Kolache Corner Bakery", "bakery"], ["Heights Burger Bar", "restaurant"], ["Greenspoint Plastics", "manufacturer"],
    ["Channelview Storage", "warehouse"], ["Packed & Sent Fulfillment", "fulfillment center"], ["Katy Freeway Distribution", "distribution center"],
    ["Bellaire Print & Copy", "print shop"], ["Fourth Ward Noodle House", "restaurant"], ["Spring Branch Cabinets", "manufacturer"],
    ["Ship Channel Logistics", "warehouse"], ["Order Up Fulfillment", "fulfillment center"], ["Tomball Parkway Distribution", "distribution center"],
    ["Rice Village Bakehouse", "bakery"], ["Gulf Coast Candle Co", "manufacturer"], ["Airline Drive Warehouse", "warehouse"],
    ["Box & Ship Fulfillment", "fulfillment center"], ["Northside Distribution", "distribution center"], ["Memorial Smokehouse", "restaurant"],
    ["Galleria Print Works", "print shop"], ["Cypress Creek Storage", "warehouse"], ["Pick & Pack Fulfillment", "fulfillment center"],
    ["Hardy Toll Road Distribution", "distribution center"], ["Pecan Park Bakery", "bakery"], ["Humble Foods Plant", "food plant"],
    ["Westchase Warehousing", "warehouse"], ["Gulf Freeway Fulfillment", "fulfillment center"], ["Almeda Distribution", "distribution center"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Packaging Portal", monthly_usd: 225, does: "customer ordering", statement: "PACKAGING PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Sugar Land Print Shop", move: "A win-back note to Sugar Land Print Shop", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Sugar Land Print Shop", move: "A second note to Sugar Land Print Shop, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Port City Warehousing", move: "Offer Port City Warehousing the stretch film its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Bayou City Bakery", move: "A win-back note to Bayou City Bakery", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Gulfgate Distribution Center", move: "A reorder reminder to Gulfgate Distribution Center", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Beltway 8 Distribution", move: "Reprice Beltway 8 Distribution to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Fulfillment" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Gulfgate Distribution Center" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Ship Right Fulfillment" },
  ],
  bookingNotes: { "Sales visit": "Bring the custom-printed box samples." },
};

/** Lindqvist Electric Supply of Austin: wire, conduit, breakers, boxes and lighting, to electricians and builders. */
export const ELECTRICAL = {
  trade: "electrical", business: "Lindqvist Electric Supply", owner: "Brent", city: "Austin", phone: "512-555-0100",
  prefix: "MADE-UP-lindqvist-", seed: 20261212, address: "6500 Burleson Rd, Austin, TX 78744",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["THN12", "THHN wire, 12 AWG, 500 ft", 6800, "PERMIAN WIRE & CABLE"],
    ["THN10", "THHN wire, 10 AWG, 500 ft", 9800, "PERMIAN WIRE & CABLE"],
    ["ROM14", "NM-B cable, 14/2, 250 ft", 7400, "PERMIAN WIRE & CABLE"],
    ["EMT34", "EMT conduit, 3/4 in, 10 ct", 5600, "GULF CONDUIT CO"],
    ["CPL50", "EMT couplings, 3/4 in, 50", 2400, "GULF CONDUIT CO"],
    ["PVC10", "PVC conduit, 1 in, 10 ct", 4200, "GULF CONDUIT CO"],
    ["BRK20", "Breakers, 20 A, 1-pole, 10", 6400, "LONE STAR BREAKERS"],
    ["GFI10", "GFCI outlets, 20 A, 10 ct", 9000, "LONE STAR BREAKERS"],
    ["PNL40", "Load center, 200 A, 40 sp", 11200, "LONE STAR BREAKERS"],
    ["LED04", "LED troffers, 2x4, 4 ct", 10800, "HILL COUNTRY LIGHTING"],
    ["CAN12", "LED can lights, 6 in, 12", 8400, "HILL COUNTRY LIGHTING"],
    ["LMP24", "LED lamps, A19, 24 ct", 3600, "HILL COUNTRY LIGHTING"],
    ["BOX50", "Outlet boxes, 1-gang, 50", 3000, "BRAZOS BOXES & FITTINGS"],
    ["CVR25", "Cover plates, 1-gang, 25", 1800, "BRAZOS BOXES & FITTINGS"],
    ["STR10", "Strut channel, 10 ft, 10", 6200, "BRAZOS BOXES & FITTINGS"],
    ["TAP10", "Electrical tape, 10 rolls", 1500, "TEXAS TOOL & TAPE"],
    ["WNT05", "Wire nuts, 100 ct, 5 bags", 2000, "TEXAS TOOL & TAPE"],
    ["ZIP10", "Cable ties, 8 in, 1,000", 2200, "TEXAS TOOL & TAPE"],
  ],
  cross: "GFI10", crossWord: "GFCI outlets", crossKinds: ["electrical contractor", "electrician", "electrical service company"],
  drop: "TAP10",
  rebateSupplier: "PERMIAN WIRE & CABLE",
  planted: [
    { name: "Capital City Electric", no: "C-1001", kind: "electrical contractor", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Electric", no: "C-1002", kind: "electrician", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Barton Creek Homes", no: "C-1003", kind: "home builder", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Riverside Sign Co", no: "C-1004", kind: "sign shop", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Southpark Electrical Services", no: "C-1005", kind: "electrical service company", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Mopac Data & Power", no: "C-1006", kind: "low-voltage contractor", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Pflugerville Plant Services", no: "C-1007", kind: "plant", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Northcross Property Group", no: "C-1008", kind: "property manager", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Zilker Handyman", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Westlake Pool Service", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Brightline Electric", "electrical contractor"], ["Spark Electric Co", "electrician"], ["Hill Country Power Services", "electrical service company"],
    ["Onion Creek Homes", "home builder"], ["Congress Ave Signs", "sign shop"], ["Del Valle Plant Services", "plant"],
    ["Live Wire Electric", "electrical contractor"], ["Circuit Pro Electric", "electrician"], ["Pecan Street Power", "electrical service company"],
    ["Mueller Builders", "home builder"], ["Barton Springs Low Voltage", "low-voltage contractor"], ["Round Rock Facilities", "property manager"],
    ["Volt Brothers Electric", "electrical contractor"], ["Ampere Electric", "electrician"], ["Lakeway Electrical Services", "electrical service company"],
    ["Cedar Park Homes", "home builder"], ["Riverside Low Voltage", "low-voltage contractor"], ["Highland Electric Co", "electrical contractor"],
    ["Mesa Electric", "electrician"], ["Domain Power Services", "electrical service company"], ["Buda Plant Services", "plant"],
    ["Kyle Builders", "home builder"], ["Crestview Electric", "electrical contractor"], ["Hot Wire Electric", "electrician"],
    ["Travis Heights Power", "electrical service company"], ["Leander Sign Works", "sign shop"], ["Georgetown Electrical", "electrical contractor"],
    ["Bee Cave Electric", "electrician"], ["Hutto Power Services", "electrical service company"], ["Manor Facilities Group", "property manager"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Job Order Portal", monthly_usd: 295, does: "contractor ordering", statement: "JOB ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Riverside Sign Co", move: "A win-back note to Riverside Sign Co", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Riverside Sign Co", move: "A second note to Riverside Sign Co, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Brightline Electric", move: "Offer Brightline Electric the GFCI outlets its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Barton Creek Homes", move: "A win-back note to Barton Creek Homes", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Capital City Electric", move: "A reorder reminder to Capital City Electric", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Hill Country Power Services", move: "Reprice Hill Country Power Services to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Electric" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Capital City Electric" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Live Wire Electric" },
  ],
  bookingNotes: { "Sales visit": "Bring the new LED fixture samples." },
};

/** Vandermeer Medical Supply of Lubbock: gloves, syringes, dressings and exam-room supplies, to clinics and pharmacies. */
export const MEDICAL = {
  trade: "medical", business: "Vandermeer Medical Supply", owner: "Teresa", city: "Lubbock", phone: "806-555-0100",
  prefix: "MADE-UP-vandermeer-", seed: 20261213, address: "4400 Clovis Rd, Lubbock, TX 79415",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["GLM10", "Exam gloves, M, 1,000 ct", 4800, "PLAINS GLOVE CO"],
    ["GLL10", "Exam gloves, L, 1,000 ct", 4800, "PLAINS GLOVE CO"],
    ["MSK50", "Face masks, ear loop, 500 ct", 2600, "PLAINS GLOVE CO"],
    ["GWN50", "Paper gowns, 50 ct", 3800, "PLAINS GLOVE CO"],
    ["SYR03", "Syringes, 3 mL, 100 ct", 1800, "MESA SYRINGE CO"],
    ["NDL25", "Needles, 25 G x 1 in, 100 ct", 1200, "MESA SYRINGE CO"],
    ["SHP20", "Sharps containers, 2 gal, 20", 5600, "MESA SYRINGE CO"],
    ["GZE44", "Gauze, 4x4, 2,000 ct", 3200, "LLANO DRESSINGS"],
    ["BND12", "Bandages, 1x3, 1,200 ct", 2200, "LLANO DRESSINGS"],
    ["ELB04", "Elastic bandages, 4 in, 10 ct", 1600, "LLANO DRESSINGS"],
    ["ALC40", "Alcohol prep pads, 4,000 ct", 2000, "LLANO DRESSINGS"],
    ["TBL21", "Exam table paper, 21 in, 12", 4200, "SOUTH PLAINS PAPER"],
    ["CUP04", "Specimen cups, 4 oz, 100 ct", 2400, "SOUTH PLAINS PAPER"],
    ["TNG50", "Tongue depressors, 500 ct", 900, "SOUTH PLAINS PAPER"],
    ["VIA13", "Rx vials, 13 dram, 320 ct", 3400, "WEST TEXAS RX SUPPLY"],
    ["RXB10", "Rx bags, 1,000 ct", 2800, "WEST TEXAS RX SUPPLY"],
    ["BPC05", "Blood pressure cuffs, 5 ct", 6800, "HUB CITY DIAGNOSTICS"],
    ["WIP12", "Disinfecting wipes, 160 ct, 12", 7200, "HUB CITY DIAGNOSTICS"],
  ],
  cross: "SHP20", crossWord: "sharps containers", crossKinds: ["family practice", "urgent care", "clinic"],
  drop: "GLM10",
  rebateSupplier: "PLAINS GLOVE CO",
  planted: [
    { name: "Caprock Urgent Care", no: "C-1001", kind: "urgent care", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Idalou Clinic", no: "C-1002", kind: "clinic", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Ransom Canyon Dental", no: "C-1003", kind: "dental office", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Hub City Animal Hospital", no: "C-1004", kind: "vet clinic", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Slide Road Pediatrics", no: "C-1005", kind: "clinic", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Indiana Avenue Physical Therapy", no: "C-1006", kind: "physical therapy", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Kingsgate Pharmacy", no: "C-1007", kind: "pharmacy", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "South Plains Home Health", no: "C-1008", kind: "home health agency", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Depot District Tattoo", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Broadway Nail Studio", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Tech Terrace Family Practice", "family practice"], ["Slaton Road Urgent Care", "urgent care"], ["Erskine Street Clinic", "clinic"],
    ["Canyon Lake Dental", "dental office"], ["Mackenzie Park Animal Clinic", "vet clinic"], ["Quaker Avenue Pharmacy", "pharmacy"],
    ["Levelland Family Practice", "family practice"], ["82nd Street Urgent Care", "urgent care"], ["Milwaukee Avenue Clinic", "clinic"],
    ["Shallowater Care Center", "nursing home"], ["Plainview Dental Group", "dental office"], ["Buffalo Springs Pharmacy", "pharmacy"],
    ["Brownfield Family Practice", "family practice"], ["Frankford Urgent Care", "urgent care"], ["Lakeridge Clinic", "clinic"],
    ["Lamesa Physical Therapy", "physical therapy"], ["Wolfforth Animal Clinic", "vet clinic"], ["Yellowhouse Care Center", "nursing home"],
    ["Littlefield Family Practice", "family practice"], ["University Avenue Urgent Care", "urgent care"], ["Crosbyton Clinic", "clinic"],
    ["Tahoka Dental", "dental office"], ["Abernathy Pharmacy", "pharmacy"], ["Hockley County Home Health", "home health agency"],
    ["Ralls Family Practice", "family practice"], ["Muleshoe Clinic", "clinic"], ["Denver City Animal Clinic", "vet clinic"],
    ["Morton Care Center", "nursing home"], ["New Deal Physical Therapy", "physical therapy"], ["Snyder Urgent Care", "urgent care"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Clinic Order Portal", monthly_usd: 275, does: "clinic ordering", statement: "CLINIC ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Hub City Animal Hospital", move: "A win-back note to Hub City Animal Hospital", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Hub City Animal Hospital", move: "A second note to Hub City Animal Hospital, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Tech Terrace Family Practice", move: "Offer Tech Terrace Family Practice the sharps containers its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Ransom Canyon Dental", move: "A win-back note to Ransom Canyon Dental", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Caprock Urgent Care", move: "A reorder reminder to Caprock Urgent Care", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Slaton Road Urgent Care", move: "Reprice Slaton Road Urgent Care to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Idalou Clinic" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Caprock Urgent Care" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Tech Terrace Family Practice" },
  ],
  bookingNotes: { "Sales visit": "Bring the new exam glove samples." },
};

/** Whitlock Oil & Lube of Odessa: motor and diesel oil, grease, DEF, coolant and shop supplies, to fleets and the oilfield. */
export const PETROLEUM = {
  trade: "petroleum", business: "Whitlock Oil & Lube", owner: "Darrell", city: "Odessa", phone: "432-555-0100",
  prefix: "MADE-UP-whitlock-", seed: 20261214, address: "3100 Kermit Hwy, Odessa, TX 79764",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["DO154", "Diesel oil, 15W-40, 4x1 gal", 4200, "PERMIAN LUBRICANTS"],
    ["DO155", "Diesel oil, 15W-40, 5 gal pail", 5400, "PERMIAN LUBRICANTS"],
    ["MO530", "Motor oil, 5W-30, 12x1 qt", 3000, "PERMIAN LUBRICANTS"],
    ["HYD46", "Hydraulic oil, AW 46, 5 gal", 4600, "PERMIAN LUBRICANTS"],
    ["ATF12", "ATF, multi-vehicle, 12x1 qt", 3400, "PERMIAN LUBRICANTS"],
    ["GRS10", "Grease, EP2, 10 tubes", 3800, "BASIN GREASE WORKS"],
    ["GRS35", "Grease, EP2, 35 lb pail", 7400, "BASIN GREASE WORKS"],
    ["GEA05", "Gear oil, 80W-90, 5 gal", 6200, "BASIN GREASE WORKS"],
    ["DEF25", "DEF, 2.5 gal, 2 ct", 1600, "LONE STAR DEF"],
    ["ADD12", "Diesel fuel additive, 12 ct", 4400, "LONE STAR DEF"],
    ["AFZ06", "Antifreeze, 50/50, 6x1 gal", 3000, "WEST TEXAS COOLANTS"],
    ["ELC05", "Coolant, ELC, 5 gal", 5200, "WEST TEXAS COOLANTS"],
    ["WSH06", "Washer fluid, 6x1 gal", 1400, "WEST TEXAS COOLANTS"],
    ["ABS40", "Oil absorbent, 40 lb bag", 1200, "PECOS SHOP SUPPLY"],
    ["OFL12", "Oil filters, heavy duty, 12 ct", 4800, "PECOS SHOP SUPPLY"],
    ["FFL12", "Fuel filters, 12 ct", 5600, "PECOS SHOP SUPPLY"],
    ["RAG25", "Shop rags, 25 lb box", 2600, "PECOS SHOP SUPPLY"],
    ["ORD55", "Off-road diesel, 55 gal drum", 17600, "BASIN FUEL TERMINAL"],
  ],
  cross: "DEF25", crossWord: "DEF", crossKinds: ["trucking company", "fleet", "hauler"],
  drop: "ABS40",
  rebateSupplier: "PERMIAN LUBRICANTS",
  planted: [
    { name: "Basin Line Trucking", no: "C-1001", kind: "trucking company", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Trucking", no: "C-1002", kind: "trucking company", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Penwell Ranch", no: "C-1003", kind: "ranch", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Kermit Auto & Diesel", no: "C-1004", kind: "auto shop", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Goldsmith Well Service", no: "C-1005", kind: "oilfield service", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Notrees Construction", no: "C-1006", kind: "contractor", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Andrews County Farms", no: "C-1007", kind: "farm", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Ector County Paving", no: "C-1008", kind: "paving contractor", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Westover Lawn Care", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Mesa Small Engine Repair", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Permian Haulers", "hauler"], ["Big Spring Freight Lines", "trucking company"], ["Monahans Fleet Services", "fleet"],
    ["Andrews Auto & Diesel", "auto shop"], ["Wink Well Service", "oilfield service"], ["Stanton Farms", "farm"],
    ["Crane Hot Shot", "hauler"], ["Pecos Valley Freight", "trucking company"], ["Gardendale Fleet", "fleet"],
    ["Seminole Diesel Repair", "auto shop"], ["McCamey Well Service", "oilfield service"], ["Big Lake Dirt Works", "contractor"],
    ["Wickett Hot Shot", "hauler"], ["Interstate 20 Freight", "trucking company"], ["County Line Fleet", "fleet"],
    ["Fort Stockton Tire & Lube", "auto shop"], ["Grandfalls Ranch", "ranch"], ["Rankin Pump Service", "oilfield service"],
    ["Lamesa Grain Haulers", "hauler"], ["Sand Hills Trucking", "trucking company"], ["Llano Fleet Group", "fleet"],
    ["Loop 250 Lube Express", "auto shop"], ["Yukon Road Paving", "contractor"], ["Coahoma Farms", "farm"],
    ["Barstow Hot Shot", "hauler"], ["Southwest Tank Lines", "trucking company"], ["Monument Fleet Services", "fleet"],
    ["Pyote Well Service", "oilfield service"], ["Wink Diesel Works", "auto shop"], ["Ackerly Farms", "farm"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Fleet Order Portal", monthly_usd: 250, does: "fleet ordering", statement: "FLEET ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Kermit Auto & Diesel", move: "A win-back note to Kermit Auto & Diesel", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Kermit Auto & Diesel", move: "A second note to Kermit Auto & Diesel, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Permian Haulers", move: "Offer Permian Haulers the DEF its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Penwell Ranch", move: "A win-back note to Penwell Ranch", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Basin Line Trucking", move: "A reorder reminder to Basin Line Trucking", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Big Spring Freight Lines", move: "Reprice Big Spring Freight Lines to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Trucking" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Basin Line Trucking" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Permian Haulers" },
  ],
  bookingNotes: { "Sales visit": "Bring the synthetic diesel oil spec sheets." },
};

/** Kittredge Electronics Supply of Richardson: cable, connectors, network gear, cameras and power, to installers and offices. */
export const ELECTRONICS = {
  trade: "electronics", business: "Kittredge Electronics Supply", owner: "Nolan", city: "Richardson", phone: "469-555-0100",
  prefix: "MADE-UP-kittredge-", seed: 20261215, address: "1300 E Arapaho Rd, Richardson, TX 75081",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["C6B10", "Cat6 cable, 1,000 ft", 9800, "PRAIRIE CABLE CO"],
    ["PCH50", "Patch cables, Cat6, 7 ft, 50", 4200, "PRAIRIE CABLE CO"],
    ["RG6B5", "Coax, RG6, 500 ft", 6400, "PRAIRIE CABLE CO"],
    ["HDM20", "HDMI cables, 6 ft, 20 ct", 3600, "PRAIRIE CABLE CO"],
    ["RJ45C", "RJ45 connectors, 100 ct", 1400, "METROPLEX CONNECTORS"],
    ["KST24", "Keystone jacks, Cat6, 24 ct", 3000, "METROPLEX CONNECTORS"],
    ["PPN24", "Patch panel, 24 port", 4800, "METROPLEX CONNECTORS"],
    ["RCK12", "Wall rack, 12U", 8800, "METROPLEX CONNECTORS"],
    ["LBL05", "Cable labels, 500 ct", 1800, "METROPLEX CONNECTORS"],
    ["HLT10", "Hook-and-loop ties, 100 ct", 1600, "METROPLEX CONNECTORS"],
    ["SWP24", "PoE switch, 24 port", 11200, "LONE STAR NETWORKS"],
    ["APW02", "Wi-Fi access points, 2 ct", 10800, "LONE STAR NETWORKS"],
    ["MNT02", "Monitors, 24 in, 2 ct", 11600, "LONE STAR NETWORKS"],
    ["CAM04", "IP cameras, 4 MP, 4 ct", 10400, "TRINITY SECURITY"],
    ["NVR08", "NVR, 8 channel", 11800, "TRINITY SECURITY"],
    ["BAT24", "AA batteries, 24 ct", 1200, "BRAZOS BATTERY"],
    ["UPS15", "UPS, 1500 VA", 9600, "BRAZOS BATTERY"],
    ["SRG06", "Surge protectors, 6 ct", 3200, "BRAZOS BATTERY"],
  ],
  cross: "RJ45C", crossWord: "RJ45 connectors", crossKinds: ["network installer", "security installer", "low-voltage installer"],
  drop: "BAT24",
  rebateSupplier: "PRAIRIE CABLE CO",
  planted: [
    { name: "Spring Valley Cabling", no: "C-1001", kind: "network installer", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Low Voltage", no: "C-1002", kind: "low-voltage installer", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Collin Creek Academy", no: "C-1003", kind: "school", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Buckingham AV", no: "C-1004", kind: "AV integrator", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Galatyn Property Group", no: "C-1005", kind: "property manager", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Breckinridge Security", no: "C-1006", kind: "security installer", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Lookout Drive Fellowship", no: "C-1007", kind: "church", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "North Dallas Charter School", no: "C-1008", kind: "school", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Belt Line Phone Repair", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Canyon Creek Hobby Shop", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Coit Road Cabling", "network installer"], ["Prairie Creek Security", "security installer"], ["Duck Creek Low Voltage", "low-voltage installer"],
    ["Plano AV Systems", "AV integrator"], ["Richland Office Park", "office"], ["Sachse Christian Academy", "school"],
    ["Firewheel Network Services", "network installer"], ["Rowlett Security Systems", "security installer"], ["Spring Creek Low Voltage", "low-voltage installer"],
    ["Frisco Sound & Video", "AV integrator"], ["Allen Computer Repair", "repair shop"], ["Murphy Medical Offices", "office"],
    ["Legacy Drive Cabling", "network installer"], ["Lavon Security", "security installer"], ["Garland Low Voltage", "low-voltage installer"],
    ["Addison AV Group", "AV integrator"], ["Mesquite Computer Repair", "repair shop"], ["Cityline Property Group", "property manager"],
    ["Preston Road Cabling", "network installer"], ["Copper Ridge Security", "security installer"], ["Sunnyvale Low Voltage", "low-voltage installer"],
    ["Valley View Fellowship", "church"], ["Forest Lane IT Services", "IT services"], ["Josey Lane Offices", "office"],
    ["Parker Road Cabling", "network installer"], ["Heath Security Pros", "security installer"], ["Fate Low Voltage", "low-voltage installer"],
    ["Lewisville AV Works", "AV integrator"], ["Coppell IT Services", "IT services"], ["Royse City Academy", "school"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Dealer Order Portal", monthly_usd: 325, does: "dealer ordering", statement: "DEALER ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Buckingham AV", move: "A win-back note to Buckingham AV", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Buckingham AV", move: "A second note to Buckingham AV, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Coit Road Cabling", move: "Offer Coit Road Cabling the RJ45 connectors its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Collin Creek Academy", move: "A win-back note to Collin Creek Academy", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Spring Valley Cabling", move: "A reorder reminder to Spring Valley Cabling", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Prairie Creek Security", move: "Reprice Prairie Creek Security to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Low Voltage" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Spring Valley Cabling" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Coit Road Cabling" },
  ],
  bookingNotes: { "Sales visit": "Bring the new PoE camera kit." },
};

/** Hollister Print & Sign of Waco, a maker: printing, signs and shirts, to real estate offices, churches and restaurants. */
export const PRINTING = {
  trade: "printing", business: "Hollister Print & Sign", owner: "Marcy", city: "Waco", phone: "254-555-0100", is: "print shop",
  prefix: "MADE-UP-hollister-", seed: 20261216, address: "1800 Franklin Ave, Waco, TX 76701",
  // [code, name, what it costs the shop to make in cents in 2025, the stock's supplier]
  products: [
    ["BCD05", "Business cards, 500 ct", 1800, "GULF STATES PAPER"],
    ["LTH05", "Letterhead, 500 sheets", 4200, "GULF STATES PAPER"],
    ["ENV05", "Envelopes, #10, 500 ct", 3600, "GULF STATES PAPER"],
    ["NCR02", "NCR forms, 2-part, 500 sets", 6400, "GULF STATES PAPER"],
    ["FLY10", "Flyers, 8.5x11, 1,000 ct", 4800, "GULF STATES PAPER"],
    ["BRC05", "Brochures, tri-fold, 500", 6800, "GULF STATES PAPER"],
    ["PST10", "Postcards, 4x6, 1,000 ct", 3000, "GULF STATES PAPER"],
    ["MNU50", "Menus, laminated, 50 ct", 5200, "TRINITY LABEL STOCK"],
    ["DRH10", "Door hangers, 1,000 ct", 5600, "TRINITY LABEL STOCK"],
    ["LBL10", "Labels, 2x3 in, 1,000 roll", 3200, "TRINITY LABEL STOCK"],
    ["BAN36", "Vinyl banner, 3x6 ft", 3800, "LONE STAR SIGN SUPPLY"],
    ["YSG10", "Yard signs, 18x24, 10 ct", 2400, "LONE STAR SIGN SUPPLY"],
    ["MAG02", "Vehicle magnets, 12x24, 2", 3000, "LONE STAR SIGN SUPPLY"],
    ["DCL25", "Vinyl decals, 25 ct", 2000, "LONE STAR SIGN SUPPLY"],
    ["AFR01", "A-frame sign, 24x36", 7600, "LONE STAR SIGN SUPPLY"],
    ["TSH24", "T-shirts, printed, 24 ct", 9600, "BRAZOS BLANKS"],
    ["PLO12", "Polos, embroidered, 12 ct", 11400, "BRAZOS BLANKS"],
    ["CAP12", "Caps, embroidered, 12 ct", 7200, "BRAZOS BLANKS"],
  ],
  cross: "YSG10", crossWord: "yard signs", crossKinds: ["real estate office", "realty group", "title company"],
  drop: "BCD05",
  rebateSupplier: "GULF STATES PAPER",
  planted: [
    { name: "Brazos Realty Group", no: "C-1001", kind: "realty group", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Realty", no: "C-1002", kind: "real estate office", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Cameron Park Church", no: "C-1003", kind: "church", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Bellmead Auto Group", no: "C-1004", kind: "car dealer", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Hewitt Dental Group", no: "C-1005", kind: "dental office", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Midway Booster Club", no: "C-1006", kind: "booster club", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Elm Avenue Smokehouse", no: "C-1007", kind: "restaurant", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Woodway Homeowners Association", no: "C-1008", kind: "homeowners association", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Austin Avenue Barber", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Dutton Street Florist", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Heart of Texas Realty", "real estate office"], ["Bosque River Title", "title company"], ["Lake Shore Realty Group", "realty group"],
    ["Lacy Lakeview Cafe", "restaurant"], ["China Spring Church", "church"], ["Lorena Family Dentistry", "dental office"],
    ["McGregor Realty", "real estate office"], ["Riverside Title Co", "title company"], ["Ridgewood Realty Group", "realty group"],
    ["Speegleville Smokehouse", "restaurant"], ["Mart Auto Sales", "car dealer"], ["Sanger Avenue Clinic", "clinic"],
    ["Hewitt Realty", "real estate office"], ["Central Texas Title", "title company"], ["Woodway Realty Group", "realty group"],
    ["Elm Mott Taqueria", "restaurant"], ["Robinson Auto Plaza", "car dealer"], ["Crawford Booster Club", "booster club"],
    ["Lorena Realty", "real estate office"], ["Hillsboro Title", "title company"], ["Gholson Realty Group", "realty group"],
    ["Moody Barbecue Co", "restaurant"], ["Axtell Community Church", "church"], ["Riesel Insurance Agency", "insurance agency"],
    ["Valley Mills Realty", "real estate office"], ["Brazos Valley Title", "title company"], ["Bruceville Realty Group", "realty group"],
    ["Riverbend Grill", "restaurant"], ["Mosheim Insurance", "insurance agency"], ["Golinda Motors", "car dealer"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Web-to-Print Storefront", monthly_usd: 299, does: "customer ordering", statement: "WEB-TO-PRINT STOREFRONT SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Bellmead Auto Group", move: "A win-back note to Bellmead Auto Group", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Bellmead Auto Group", move: "A second note to Bellmead Auto Group, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Heart of Texas Realty", move: "Offer Heart of Texas Realty the yard signs its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Cameron Park Church", move: "A win-back note to Cameron Park Church", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Brazos Realty Group", move: "A reorder reminder to Brazos Realty Group", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Bosque River Title", move: "Reprice Bosque River Title to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Realty" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Brazos Realty Group" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Heart of Texas Realty" },
  ],
  bookingNotes: { "Sales visit": "Bring the new yard sign and rider samples." },
};

/** Dunleavy Machine & Fab of Conroe, a maker: machined and fabricated parts by the run, to the oilfield and plants. */
export const FABRICATION = {
  trade: "fabrication", business: "Dunleavy Machine & Fab", owner: "Russ", city: "Conroe", phone: "936-555-0100", is: "machine shop",
  prefix: "MADE-UP-dunleavy-", seed: 20261217, address: "2200 N Frazier St, Conroe, TX 77301",
  // [code, name, what it costs the shop to make in cents in 2025, the stock's supplier]
  products: [
    ["BSH10", "Bronze bushings, 2 in, 10 ct", 4200, "GULF COAST BRONZE"],
    ["SHF04", "Pump shafts, 4140, 4 ct", 9600, "TEXAS BAR STOCK"],
    ["CLV25", "Clevis pins, 1 in, 25 ct", 2400, "TEXAS BAR STOCK"],
    ["SPC50", "Spacers, 1/2 in, 50 ct", 1600, "TEXAS BAR STOCK"],
    ["THR25", "Threaded rods, cut, 25 ct", 2000, "TEXAS BAR STOCK"],
    ["HAD10", "Hydraulic adapters, 10 ct", 2800, "TEXAS BAR STOCK"],
    ["ROL04", "Conveyor rollers, 4 ct", 6200, "TEXAS BAR STOCK"],
    ["FLG06", "Weld flanges, 4 in, 6 ct", 5400, "SAN JACINTO STEEL"],
    ["MBR20", "Mounting brackets, 20 ct", 3800, "SAN JACINTO STEEL"],
    ["GSS10", "Gussets, 3/8 in plate, 10 ct", 2600, "SAN JACINTO STEEL"],
    ["WPL04", "Wear plates, AR400, 4 ct", 8800, "SAN JACINTO STEEL"],
    ["SKD01", "Equipment skid, 4x8 ft", 11800, "SAN JACINTO STEEL"],
    ["HTP02", "Hitch plates, 2 ct", 3200, "SAN JACINTO STEEL"],
    ["GRD06", "Machine guards, 6 ct", 7200, "PINEY WOODS SHEET METAL"],
    ["ENC04", "Sheet metal enclosures, 4 ct", 6800, "PINEY WOODS SHEET METAL"],
    ["ACV10", "Access covers, 10 ct", 3400, "PINEY WOODS SHEET METAL"],
    ["PWC20", "Powder coating, 20 parts", 3000, "MONTGOMERY COATINGS"],
    ["ZNP50", "Zinc plating, 50 parts", 2200, "MONTGOMERY COATINGS"],
  ],
  cross: "BSH10", crossWord: "bronze bushings", crossKinds: ["oilfield service company", "pump company", "well servicing company"],
  drop: "SPC50",
  rebateSupplier: "SAN JACINTO STEEL",
  planted: [
    { name: "San Jacinto Pump Co", no: "C-1001", kind: "pump company", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Well Service", no: "C-1002", kind: "well servicing company", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Willis Trailer Works", no: "C-1003", kind: "trailer builder", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Magnolia Packing Co", no: "C-1004", kind: "food plant", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Spring Creek Compression", no: "C-1005", kind: "compression company", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Huntsville Ag Equipment", no: "C-1006", kind: "ag equipment dealer", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Splendora Plastics", no: "C-1007", kind: "manufacturer", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Woodlands Energy Partners", no: "C-1008", kind: "oil and gas operator", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Panorama Village Garage", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Cut and Shoot Welding", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Montgomery Oilfield Services", "oilfield service company"], ["Porter Pump & Supply", "pump company"], ["New Caney Well Service", "well servicing company"],
    ["Tomball Manufacturing", "manufacturer"], ["Navasota Trailer Co", "trailer builder"], ["Crosby Packing House", "food plant"],
    ["Kingwood Oilfield Services", "oilfield service company"], ["Splendora Pump Co", "pump company"], ["Plantersville Well Service", "well servicing company"],
    ["Shenandoah Controls", "manufacturer"], ["Coldspring Ag Equipment", "ag equipment dealer"], ["Dayton Chemical Works", "chemical plant"],
    ["Grimes County Oilfield Services", "oilfield service company"], ["Anderson Pump Service", "pump company"], ["Dobbin Well Service", "well servicing company"],
    ["Pinehurst Process Equipment", "manufacturer"], ["Richards Trailers", "trailer builder"], ["Hockley Packing Co", "food plant"],
    ["Waller Oilfield Services", "oilfield service company"], ["Stagecoach Pump Co", "pump company"], ["Patton Village Well Service", "well servicing company"],
    ["Oak Ridge Manufacturing", "manufacturer"], ["Bryan Ag Equipment", "ag equipment dealer"], ["Liberty Chemical Works", "chemical plant"],
    ["Hempstead Oilfield Services", "oilfield service company"], ["Roman Forest Pump Co", "pump company"], ["Woodbranch Well Service", "well servicing company"],
    ["Todd Mission Trailers", "trailer builder"], ["Montgomery Ag Supply", "ag equipment dealer"], ["Huffman Manufacturing", "manufacturer"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Job Shop Portal", monthly_usd: 350, does: "customer orders and quotes", statement: "JOB SHOP PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Magnolia Packing Co", move: "A win-back note to Magnolia Packing Co", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Magnolia Packing Co", move: "A second note to Magnolia Packing Co, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Montgomery Oilfield Services", move: "Offer Montgomery Oilfield Services the bronze bushings its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Willis Trailer Works", move: "A win-back note to Willis Trailer Works", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "San Jacinto Pump Co", move: "A reorder reminder to San Jacinto Pump Co", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Porter Pump & Supply", move: "Reprice Porter Pump & Supply to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Well Service" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "San Jacinto Pump Co" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Montgomery Oilfield Services" },
  ],
  bookingNotes: { "Sales visit": "Bring the bronze bushing samples and the new price sheet." },
};

/** Ekstrom Pump & Machine of Abilene, a maker: its pumps' and machines' parts and rebuild kits, to the oilfield and plants. */
export const MACHINERY = {
  trade: "machinery", business: "Ekstrom Pump & Machine", owner: "Lyle", city: "Abilene", phone: "325-555-0100", is: "equipment maker",
  prefix: "MADE-UP-ekstrom-", seed: 20261218, address: "4100 N 1st St, Abilene, TX 79603",
  // [code, name, what it costs the maker in cents in 2025, the part's supplier]
  products: [
    ["SLK10", "Seal kits, PX-40 pump, 10 ct", 6200, "PERMIAN SEALS"],
    ["PLG04", "Plungers, ceramic, 4 ct", 9800, "PERMIAN SEALS"],
    ["VLK06", "Valve kits, 3 in, 6 ct", 7800, "PERMIAN SEALS"],
    ["IMP02", "Impellers, 8 in, 2 ct", 11200, "BIG COUNTRY CASTINGS"],
    ["HSG01", "Pump housing, cast", 11800, "BIG COUNTRY CASTINGS"],
    ["WLN06", "Wear liners, 6 ct", 6600, "BIG COUNTRY CASTINGS"],
    ["GBX01", "Gearbox rebuild kit", 10600, "ABILENE GEAR CO"],
    ["SPR12", "Sprockets, 40 tooth, 12 ct", 5400, "ABILENE GEAR CO"],
    ["CHN10", "Roller chain, #80, 10 ft", 4200, "ABILENE GEAR CO"],
    ["BLT06", "Drive belts, B-section, 6 ct", 2600, "ABILENE GEAR CO"],
    ["BRG08", "Pillow block bearings, 8 ct", 5600, "ABILENE GEAR CO"],
    ["GRS24", "Bearing grease, 24 tubes", 2400, "ABILENE GEAR CO"],
    ["FLE12", "Filter elements, 10 micron, 12", 4800, "WEST TEXAS FILTRATION"],
    ["SCR04", "Shaker screens, 4 ct", 8400, "WEST TEXAS FILTRATION"],
    ["NOZ20", "Spray nozzles, 20 ct", 3000, "WEST TEXAS FILTRATION"],
    ["CTL01", "Control panel, replacement", 11400, "TAYLOR COUNTY CONTROLS"],
    ["SNS06", "Pressure sensors, 6 ct", 7200, "TAYLOR COUNTY CONTROLS"],
    ["HOS04", "Hydraulic hoses, 10 ft, 4 ct", 3800, "TAYLOR COUNTY CONTROLS"],
  ],
  cross: "SLK10", crossWord: "seal kits", crossKinds: ["pipeline company", "saltwater disposal company", "pressure pumping company"],
  drop: "BLT06",
  rebateSupplier: "ABILENE GEAR CO",
  planted: [
    { name: "Clyde Saltwater Disposal", no: "C-1001", kind: "saltwater disposal company", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Pipeline Services", no: "C-1002", kind: "pipeline company", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Sweetwater Gin Co", no: "C-1003", kind: "cotton gin", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Merkel Feed Mill", no: "C-1004", kind: "feed mill", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Baird Aggregates", no: "C-1005", kind: "quarry", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Tuscola Water Supply", no: "C-1006", kind: "water utility", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Albany Frac Sand", no: "C-1007", kind: "sand plant", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Shackelford Operating Co", no: "C-1008", kind: "oil and gas operator", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Tye Lawn & Garden", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Ovalo Feed Store", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Elm Creek Pipeline", "pipeline company"], ["Lytle Lake Saltwater Disposal", "saltwater disposal company"], ["Buffalo Gap Pressure Pumping", "pressure pumping company"],
    ["Lawn Aggregates", "quarry"], ["Hamlin Water Supply", "water utility"], ["Anson Feed Mill", "feed mill"],
    ["Cross Plains Pipeline", "pipeline company"], ["Ranger Saltwater Disposal", "saltwater disposal company"], ["Cisco Pressure Pumping", "pressure pumping company"],
    ["Roscoe Cotton Gin", "cotton gin"], ["Brownwood Sand Co", "sand plant"], ["Coleman Aggregates", "quarry"],
    ["Stamford Pipeline Co", "pipeline company"], ["Haskell Saltwater Disposal", "saltwater disposal company"], ["Rotan Pressure Pumping", "pressure pumping company"],
    ["Winters Water Supply", "water utility"], ["Ballinger Feed Mill", "feed mill"], ["Colorado City Sand", "sand plant"],
    ["Hawley Pipeline", "pipeline company"], ["Trent Saltwater Disposal", "saltwater disposal company"], ["Moran Pressure Pumping", "pressure pumping company"],
    ["Roby Cotton Gin", "cotton gin"], ["Santa Anna Aggregates", "quarry"], ["Potosi Water Supply", "water utility"],
    ["Putnam Pipeline", "pipeline company"], ["Hermleigh Saltwater Disposal", "saltwater disposal company"], ["Novice Pressure Pumping", "pressure pumping company"],
    ["Rule Cotton Gin", "cotton gin"], ["Bangs Sand Co", "sand plant"], ["Blackwell Feed Mill", "feed mill"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Parts Portal", monthly_usd: 275, does: "parts orders", statement: "PARTS PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Merkel Feed Mill", move: "A win-back note to Merkel Feed Mill", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Merkel Feed Mill", move: "A second note to Merkel Feed Mill, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Elm Creek Pipeline", move: "Offer Elm Creek Pipeline the seal kits its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Sweetwater Gin Co", move: "A win-back note to Sweetwater Gin Co", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Clyde Saltwater Disposal", move: "A reorder reminder to Clyde Saltwater Disposal", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Lytle Lake Saltwater Disposal", move: "Reprice Lytle Lake Saltwater Disposal to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Pipeline Services" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Clyde Saltwater Disposal" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Elm Creek Pipeline" },
  ],
  bookingNotes: { "Sales visit": "Bring the PX-40 seal kit and the rebuild price sheet." },
};

/** Prewitt Electronics Co of Denton, a maker: control panels, harnesses and board assemblies, to equipment builders. */
export const CONTROLS = {
  trade: "controls", business: "Prewitt Electronics Co", owner: "Arlen", city: "Denton", phone: "940-555-0100", is: "electronics maker",
  prefix: "MADE-UP-prewitt-", seed: 20261219, address: "2400 Shady Oaks Dr, Denton, TX 76205",
  // [code, name, what it costs the maker in cents in 2025, the parts' supplier]
  products: [
    ["WHR50", "Wire harnesses, 50 ct", 6400, "LONE STAR COMPONENTS"],
    ["CBA25", "Cable assemblies, 25 ct", 4800, "LONE STAR COMPONENTS"],
    ["SNH12", "Sensor harnesses, 12 ct", 3600, "LONE STAR COMPONENTS"],
    ["WMK05", "Wire markers, 500 ct", 1400, "LONE STAR COMPONENTS"],
    ["TRM50", "Terminal blocks, 50 ct", 2200, "LONE STAR COMPONENTS"],
    ["PCB10", "Circuit boards, 10 ct", 9800, "TEXAS BOARD HOUSE"],
    ["RLY20", "Relay boards, 20 ct", 5600, "TEXAS BOARD HOUSE"],
    ["PWS06", "Power supplies, 24 V, 6 ct", 7200, "TEXAS BOARD HOUSE"],
    ["BRP03", "Board repairs, 3 ct", 2600, "TEXAS BOARD HOUSE"],
    ["CTP01", "Control panel, NEMA 4X", 11800, "METROPLEX ENCLOSURES"],
    ["PLC01", "PLC panel, 24 I/O", 11400, "METROPLEX ENCLOSURES"],
    ["MSP01", "Motor starter panel", 9400, "METROPLEX ENCLOSURES"],
    ["JBX10", "Junction boxes, wired, 10 ct", 4400, "METROPLEX ENCLOSURES"],
    ["ENC06", "Enclosures, drilled, 6 ct", 5200, "METROPLEX ENCLOSURES"],
    ["HMI01", "HMI touch panel, 7 in", 10200, "RED RIVER AUTOMATION"],
    ["TRF02", "Control transformers, 2 ct", 4600, "RED RIVER AUTOMATION"],
    ["LBR04", "LED light bars, 4 ct", 3800, "RED RIVER AUTOMATION"],
    ["BPK04", "Battery packs, 12 V, 4 ct", 3000, "RED RIVER AUTOMATION"],
  ],
  cross: "WHR50", crossWord: "wire harnesses", crossKinds: ["equipment builder", "machine builder", "skid builder"],
  drop: "WMK05",
  rebateSupplier: "LONE STAR COMPONENTS",
  planted: [
    { name: "Corinth Skid Builders", no: "C-1001", kind: "skid builder", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Machine Co", no: "C-1002", kind: "machine builder", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Pilot Point Water District", no: "C-1003", kind: "water utility", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Aubrey Sign Co", no: "C-1004", kind: "sign company", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Argyle HVAC Services", no: "C-1005", kind: "HVAC contractor", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Haslet Grain Systems", no: "C-1006", kind: "ag equipment maker", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Roanoke Pump Systems", no: "C-1007", kind: "pump maker", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Lake Dallas Utility District", no: "C-1008", kind: "utility district", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Hickory Creek Car Audio", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Shady Shores TV Repair", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Northlake Equipment Builders", "equipment builder"], ["Bartonville Machine Builders", "machine builder"], ["Copper Canyon Skids", "skid builder"],
    ["Little Elm Sign Co", "sign company"], ["Flower Mound HVAC", "HVAC contractor"], ["Celina Water Supply", "water utility"],
    ["Prosper Equipment Builders", "equipment builder"], ["Hackberry Machine Works", "machine builder"], ["Oak Point Skid Systems", "skid builder"],
    ["Ponder Food Processing", "food plant"], ["Justin Ag Equipment", "ag equipment maker"], ["Krum Sign Works", "sign company"],
    ["Highland Village Equipment", "equipment builder"], ["Trophy Club Machine Co", "machine builder"], ["Hebron Skid Builders", "skid builder"],
    ["Lantana HVAC Services", "HVAC contractor"], ["Valley View Water Supply", "water utility"], ["Decatur Ag Equipment", "ag equipment maker"],
    ["Gainesville Equipment Builders", "equipment builder"], ["Muenster Machine Builders", "machine builder"], ["Sherman Skid Works", "skid builder"],
    ["Bolivar Sign Co", "sign company"], ["Lake Kiowa HVAC", "HVAC contractor"], ["Tioga Food Plant", "food plant"],
    ["Rhome Equipment Builders", "equipment builder"], ["Newark Machine Builders", "machine builder"], ["Boyd Skid Systems", "skid builder"],
    ["Paradise Water Supply", "water utility"], ["Alvord Ag Equipment", "ag equipment maker"], ["Bridgeport Sign Works", "sign company"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Build Order Portal", monthly_usd: 300, does: "build orders", statement: "BUILD ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Aubrey Sign Co", move: "A win-back note to Aubrey Sign Co", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Aubrey Sign Co", move: "A second note to Aubrey Sign Co, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Northlake Equipment Builders", move: "Offer Northlake Equipment Builders the wire harnesses its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Pilot Point Water District", move: "A win-back note to Pilot Point Water District", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Corinth Skid Builders", move: "A reorder reminder to Corinth Skid Builders", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Bartonville Machine Builders", move: "Reprice Bartonville Machine Builders to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Machine Co" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Corinth Skid Builders" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Northlake Equipment Builders" },
  ],
  bookingNotes: { "Sales visit": "Bring the harness samples and the panel lead times." },
};

/** Prochazka Auto Parts of Corpus Christi: brakes, filters, batteries, belts and fluids, to garages, body shops and fleets. */
export const AUTO = {
  trade: "auto", business: "Prochazka Auto Parts", owner: "Duane", city: "Corpus Christi", phone: "361-555-0100",
  prefix: "MADE-UP-prochazka-", seed: 20261220, address: "4600 Ayers St, Corpus Christi, TX 78415",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["BPD10", "Brake pads, ceramic, 10 sets", 9200, "GULF BRAKE CO"],
    ["ROT04", "Brake rotors, 4 ct", 8800, "GULF BRAKE CO"],
    ["BCL12", "Brake cleaner, 12 cans", 3000, "GULF BRAKE CO"],
    ["OFP12", "Oil filters, passenger, 12 ct", 3600, "COASTAL FILTERS"],
    ["AFL06", "Air filters, 6 ct", 4200, "COASTAL FILTERS"],
    ["CAF06", "Cabin air filters, 6 ct", 3600, "COASTAL FILTERS"],
    ["WPB10", "Wiper blades, 20 in, 10 ct", 3800, "COASTAL FILTERS"],
    ["BAT02", "Batteries, group 24, 2 ct", 11200, "NUECES BATTERY"],
    ["SPK24", "Spark plugs, iridium, 24 ct", 7800, "NUECES BATTERY"],
    ["ALT01", "Alternator, reman", 9600, "NUECES BATTERY"],
    ["STA01", "Starter, reman", 8400, "NUECES BATTERY"],
    ["BLB20", "Headlight bulbs, 20 ct", 3200, "NUECES BATTERY"],
    ["SRB06", "Serpentine belts, 6 ct", 4800, "BAYSIDE RUBBER"],
    ["RHS06", "Radiator hoses, 6 ct", 3400, "BAYSIDE RUBBER"],
    ["SHK02", "Shocks, 2 ct", 6800, "BAYSIDE RUBBER"],
    ["SYN65", "Synthetic oil, 0W-20, 6x5 qt", 9800, "COASTAL LUBRICANTS"],
    ["TRF12", "Transmission fluid, 12 qt", 4400, "COASTAL LUBRICANTS"],
    ["CLT06", "Coolant, 50/50, 6 gal", 3000, "COASTAL LUBRICANTS"],
  ],
  cross: "BPD10", crossWord: "brake pads", crossKinds: ["auto repair shop", "brake shop", "transmission shop"],
  drop: "WPB10",
  rebateSupplier: "COASTAL FILTERS",
  planted: [
    { name: "Staples Street Auto Repair", no: "C-1001", kind: "auto repair shop", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Garage", no: "C-1002", kind: "auto repair shop", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Flour Bluff Fleet Services", no: "C-1003", kind: "fleet shop", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Calallen Body Shop", no: "C-1004", kind: "body shop", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Portland Tire & Service", no: "C-1005", kind: "tire shop", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Robstown Quick Lube", no: "C-1006", kind: "quick lube", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Annaville Transmission", no: "C-1007", kind: "transmission shop", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Nueces County Motor Pool", no: "C-1008", kind: "county motor pool", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Saxet Car Wash", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Bluff Detail Shop", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Weber Road Auto Repair", "auto repair shop"], ["Southside Brake & Alignment", "brake shop"], ["Leopard Street Transmission", "transmission shop"],
    ["Airline Road Tire", "tire shop"], ["Kostoryz Body Works", "body shop"], ["Island Fleet Maintenance", "fleet shop"],
    ["Gollihar Auto Repair", "auto repair shop"], ["Everhart Brake Shop", "brake shop"], ["Holly Road Transmission", "transmission shop"],
    ["Sinton Quick Lube", "quick lube"], ["Ingleside Body Shop", "body shop"], ["Aransas Pass Tire", "tire shop"],
    ["Saratoga Auto Repair", "auto repair shop"], ["Rodd Field Brake Co", "brake shop"], ["Kingsville Transmission", "transmission shop"],
    ["Port Aransas Auto Care", "auto repair shop"], ["Rockport Brake & Tire", "brake shop"], ["Alice Transmission Works", "transmission shop"],
    ["Bishop Fleet Services", "fleet shop"], ["Taft Quick Lube", "quick lube"], ["Gregory Body Shop", "body shop"],
    ["Driscoll Auto Repair", "auto repair shop"], ["Banquete Brake Service", "brake shop"], ["Mathis Transmission", "transmission shop"],
    ["Odem Tire Co", "tire shop"], ["Agua Dulce Fleet", "fleet shop"], ["Bayview Motors", "car dealer"],
    ["London Auto Repair", "auto repair shop"], ["Petronila Quick Lube", "quick lube"], ["Tuloso Body Works", "body shop"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Shop Order Portal", monthly_usd: 250, does: "shop ordering", statement: "SHOP ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Calallen Body Shop", move: "A win-back note to Calallen Body Shop", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Calallen Body Shop", move: "A second note to Calallen Body Shop, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Weber Road Auto Repair", move: "Offer Weber Road Auto Repair the brake pads its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Flour Bluff Fleet Services", move: "A win-back note to Flour Bluff Fleet Services", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Staples Street Auto Repair", move: "A reorder reminder to Staples Street Auto Repair", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Southside Brake & Alignment", move: "Reprice Southside Brake & Alignment to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Garage" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Staples Street Auto Repair" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Weber Road Auto Repair" },
  ],
  bookingNotes: { "Sales visit": "Bring the new ceramic pad line card." },
};

/** Tolliver Sporting Goods of Lufkin: tackle, team balls, hunting and golf goods, to bait shops, marinas and schools. */
const TACKLE = ["FLN06", "HKS50", "LUR24", "RRC04", "SNK20", "CLR02", "CMO12"];
const TEAM = ["BSB12", "SFB12", "FTB06", "BKB06", "VBN02", "CNS48"];
const HUNT = ["DCY06", "TRS02", "CMO12", "CLR02", "TGT50"];
export const SPORTING = {
  trade: "sporting", business: "Tolliver Sporting Goods", owner: "Rusty", city: "Lufkin", phone: "936-555-0100",
  prefix: "MADE-UP-tolliver-", seed: 20261221, address: "1800 S Chestnut St, Lufkin, TX 75901",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["FLN06", "Fishing line, 6 spools", 4200, "SABINE TACKLE CO"],
    ["HKS50", "Hooks, assorted, 50 packs", 3000, "SABINE TACKLE CO"],
    ["LUR24", "Soft plastic lures, 24 pk", 3600, "SABINE TACKLE CO"],
    ["RRC04", "Rod and reel combos, 4 ct", 9600, "SABINE TACKLE CO"],
    ["SNK20", "Sinkers and weights, 20 pk", 1400, "SABINE TACKLE CO"],
    ["BSB12", "Baseballs, game, 12 ct", 4800, "BIG THICKET ATHLETIC"],
    ["SFB12", "Softballs, game, 12 ct", 5000, "BIG THICKET ATHLETIC"],
    ["FTB06", "Footballs, 6 ct", 7200, "BIG THICKET ATHLETIC"],
    ["BKB06", "Basketballs, 6 ct", 6600, "BIG THICKET ATHLETIC"],
    ["VBN02", "Volleyball nets, 2 ct", 5400, "BIG THICKET ATHLETIC"],
    ["CNS48", "Field cones, 48 ct", 2400, "BIG THICKET ATHLETIC"],
    ["DCY06", "Duck decoys, 6 ct", 4800, "PINEY WOODS OUTDOORS"],
    ["TRS02", "Tree stands, 2 ct", 11000, "PINEY WOODS OUTDOORS"],
    ["CMO12", "Camo caps, 12 ct", 3600, "PINEY WOODS OUTDOORS"],
    ["CLR02", "Coolers, 45 qt, 2 ct", 8800, "PINEY WOODS OUTDOORS"],
    ["TGT50", "Paper targets, 50 ct", 1800, "PINEY WOODS OUTDOORS"],
    ["GLF12", "Golf balls, 12 dozen", 9800, "FAIRWAY SUPPLY"],
    ["GLV12", "Golf gloves, 12 ct", 4200, "FAIRWAY SUPPLY"],
  ],
  // which goods each kind of customer buys; a sporting goods store buys from the whole list
  lines: {
    "bait shop": TACKLE, "tackle shop": TACKLE, "marina store": TACKLE,
    "athletic department": TEAM, "rec center": TEAM, "parks department": TEAM,
    "outfitter": [...HUNT, "RRC04", "LUR24"], "feed store": [...HUNT, "HKS50", "SNK20"],
    "golf pro shop": ["GLF12", "GLV12", "CLR02"],
  },
  cross: "FLN06", crossWord: "fishing line", crossKinds: ["bait shop", "tackle shop", "marina store"],
  drop: "SNK20",
  rebateSupplier: "SABINE TACKLE CO",
  planted: [
    { name: "Rayburn Marina Store", no: "C-1001", kind: "marina store", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Bait & Tackle", no: "C-1002", kind: "bait shop", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Diboll ISD Athletics", no: "C-1003", kind: "athletic department", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Huntington Outfitters", no: "C-1004", kind: "outfitter", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Pineland Golf Pro Shop", no: "C-1005", kind: "golf pro shop", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Corrigan Feed & Outdoor", no: "C-1006", kind: "feed store", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Jasper Sports Center", no: "C-1007", kind: "sporting goods store", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Angelina County Parks", no: "C-1008", kind: "parks department", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Etoile Bait Stand", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Pollok Archery Range", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Lufkin Bait & Tackle", "bait shop"], ["Nacogdoches Tackle Shop", "tackle shop"], ["Toledo Bend Marina Store", "marina store"],
    ["Crockett Athletic Dept", "athletic department"], ["Livingston Outfitters", "outfitter"], ["Center Golf Pro Shop", "golf pro shop"],
    ["Hemphill Bait House", "bait shop"], ["Brookeland Tackle", "tackle shop"], ["Lake Livingston Marina", "marina store"],
    ["Woodville Sports Center", "sporting goods store"], ["Groveton Feed & Outdoor", "feed store"], ["Onalaska Bait Shop", "bait shop"],
    ["Coldspring Tackle Co", "tackle shop"], ["Twin Dikes Marina Store", "marina store"], ["Trinity Athletic Dept", "athletic department"],
    ["Alto Bait & Tackle", "bait shop"], ["Broaddus Tackle Shop", "tackle shop"], ["Shirley Creek Marina", "marina store"],
    ["Huntsville Outfitters", "outfitter"], ["Kirbyville Sports Center", "sporting goods store"], ["Newton Golf Pro Shop", "golf pro shop"],
    ["Chireno Bait Shop", "bait shop"], ["Garrison Tackle", "tackle shop"], ["Wells Marina Store", "marina store"],
    ["Cushing Feed & Outdoor", "feed store"], ["Burkeville Athletic Dept", "athletic department"], ["San Augustine Outfitters", "outfitter"],
    ["Bronson Bait & Tackle", "bait shop"], ["Zavalla Rec Center", "rec center"], ["Pineywoods Pro Shop", "golf pro shop"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Dealer Order Portal", monthly_usd: 200, does: "dealer orders", statement: "DEALER ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Huntington Outfitters", move: "A win-back note to Huntington Outfitters", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Huntington Outfitters", move: "A second note to Huntington Outfitters, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Lufkin Bait & Tackle", move: "Offer Lufkin Bait & Tackle the fishing line its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Diboll ISD Athletics", move: "A win-back note to Diboll ISD Athletics", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Rayburn Marina Store", move: "A reorder reminder to Rayburn Marina Store", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Nacogdoches Tackle Shop", move: "Reprice Nacogdoches Tackle Shop to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Bait & Tackle" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Rayburn Marina Store" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Lufkin Bait & Tackle" },
  ],
  bookingNotes: { "Sales visit": "Bring the spring tackle line card." },
};

/** Brannock Chemical Co of Baytown, a maker: wash soaps, water treatment and shop chemicals, each to its own customers. */
const WASH = ["CWS05", "WHC05", "TRW05", "PSK05", "TDR05", "RIN05"];
const WATER = ["CTT05", "BWT05", "SCL05", "BIO05", "CRI05", "TST50"];
const SHOP = ["SVC05", "PWF05", "RSR05", "MCL05", "RPV05", "TAP04"];
export const CHEMICALS = {
  trade: "chemicals", business: "Brannock Chemical Co", owner: "Glenn", city: "Baytown", phone: "281-555-0100", is: "chemical maker",
  prefix: "MADE-UP-brannock-", seed: 20261222, address: "3100 Decker Dr, Baytown, TX 77520",
  // [code, name, what it costs the maker in cents in 2025, the raw materials' supplier]
  products: [
    ["CWS05", "Car wash soap, 5 gal", 3200, "GULF SURFACTANTS"],
    ["WHC05", "Wheel cleaner, 5 gal", 3400, "GULF SURFACTANTS"],
    ["TRW05", "Truck wash, 5 gal", 3000, "GULF SURFACTANTS"],
    ["PSK05", "Presoak, 5 gal", 2800, "GULF SURFACTANTS"],
    ["TDR05", "Tire dressing, 5 gal", 3600, "GULF SURFACTANTS"],
    ["RIN05", "Spot-free rinse aid, 5 gal", 3800, "GULF SURFACTANTS"],
    ["CTT05", "Tower treatment, 5 gal", 6800, "BAYTOWN BASE CHEMICALS"],
    ["BWT05", "Boiler water treatment, 5 gal", 6200, "BAYTOWN BASE CHEMICALS"],
    ["SCL05", "Scale remover, 5 gal", 3800, "BAYTOWN BASE CHEMICALS"],
    ["BIO05", "Biocide, 5 gal", 7400, "BAYTOWN BASE CHEMICALS"],
    ["CRI05", "Corrosion inhibitor, 5 gal", 5600, "BAYTOWN BASE CHEMICALS"],
    ["TST50", "Test strips, 50 ct", 1400, "BAYTOWN BASE CHEMICALS"],
    ["SVC05", "Solvent cleaner, 5 gal", 4200, "CHANNEL SOLVENTS"],
    ["PWF05", "Parts washer fluid, 5 gal", 3600, "CHANNEL SOLVENTS"],
    ["RSR05", "Rust remover, 5 gal", 4400, "CHANNEL SOLVENTS"],
    ["MCL05", "Machining coolant, 5 gal", 5200, "CHANNEL SOLVENTS"],
    ["RPV05", "Rust preventive, 5 gal", 4800, "CHANNEL SOLVENTS"],
    ["TAP04", "Tapping fluid, 1 gal, 4 ct", 2600, "CHANNEL SOLVENTS"],
  ],
  // which line each kind of customer buys: washes the wash line, water systems the treatment line, shops the shop line
  lines: {
    "car wash": WASH, "truck wash": WASH, "fleet wash": WASH,
    "cooling tower service": WATER, "boiler service": WATER, "utility district": WATER,
    "machine shop": SHOP, "manufacturing plant": [...SHOP, ...WATER],
  },
  cross: "WHC05", crossWord: "wheel cleaner", crossKinds: ["car wash", "truck wash", "fleet wash"],
  drop: "TST50",
  rebateSupplier: "GULF SURFACTANTS",
  planted: [
    { name: "Cedar Bayou Truck Wash", no: "C-1001", kind: "truck wash", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Car Wash", no: "C-1002", kind: "car wash", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Highlands Cooling Tower Co", no: "C-1003", kind: "cooling tower service", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "La Porte Machine Shop", no: "C-1004", kind: "machine shop", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Crosby Molding Plant", no: "C-1005", kind: "manufacturing plant", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Dayton Fleet Wash", no: "C-1006", kind: "fleet wash", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Channelview Boiler Works", no: "C-1007", kind: "boiler service", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Cove Municipal Utility District", no: "C-1008", kind: "utility district", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Beach City Pool Service", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Highlands Pool & Spa", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Garth Road Car Wash", "car wash"], ["Wallisville Truck Wash", "truck wash"], ["Baytown Fleet Wash", "fleet wash"],
    ["Pasadena Machine Shop", "machine shop"], ["Deer Park Cooling Tower Co", "cooling tower service"], ["Seabrook Molding Plant", "manufacturing plant"],
    ["Texas Ave Car Wash", "car wash"], ["Sheldon Truck Wash", "truck wash"], ["Humble Fleet Wash", "fleet wash"],
    ["Liberty Gasket Plant", "manufacturing plant"], ["Anahuac Boiler Service", "boiler service"], ["Kemah Car Wash", "car wash"],
    ["Huffman Truck Wash", "truck wash"], ["Atascocita Fleet Wash", "fleet wash"], ["Galena Park Machine Works", "machine shop"],
    ["League City Car Wash", "car wash"], ["Hankamer Truck Wash", "truck wash"], ["Dickinson Fleet Wash", "fleet wash"],
    ["Webster Water District", "utility district"], ["Clear Lake Cooling Towers", "cooling tower service"], ["Pearland Car Wash", "car wash"],
    ["Winnie Truck Wash", "truck wash"], ["Friendswood Fleet Wash", "fleet wash"], ["Old River Valve Plant", "manufacturing plant"],
    ["Shoreacres Boiler Co", "boiler service"], ["Baycliff Car Wash", "car wash"], ["Mont Belvieu Truck Wash", "truck wash"],
    ["Kingwood Fleet Wash", "fleet wash"], ["Jacinto City Machine Co", "machine shop"], ["Morgan's Point Tank Plant", "manufacturing plant"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Chemical Order Portal", monthly_usd: 250, does: "chemical orders", statement: "CHEMICAL ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "La Porte Machine Shop", move: "A win-back note to La Porte Machine Shop", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "La Porte Machine Shop", move: "A second note to La Porte Machine Shop, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Garth Road Car Wash", move: "Offer Garth Road Car Wash the wheel cleaner its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Highlands Cooling Tower Co", move: "A win-back note to Highlands Cooling Tower Co", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Cedar Bayou Truck Wash", move: "A reorder reminder to Cedar Bayou Truck Wash", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Wallisville Truck Wash", move: "Reprice Wallisville Truck Wash to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Car Wash" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Cedar Bayou Truck Wash" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Garth Road Car Wash" },
  ],
  bookingNotes: { "Sales visit": "Bring the wheel cleaner samples and the safety data sheets." },
};

/** Ybarra Home Furnishings of San Antonio: blinds, linens, rugs, lamps and casegoods, to apartments, hotels and stores. */
const MAKE_READY = ["MBL12", "VBL06", "CRT12", "CRD24", "MAT10", "MIR04", "HNG10"];
const GUEST_ROOM = ["SHT12", "TWL48", "PIL12", "BLK06", "CRT12", "LMP06", "MIR04", "ART06", "NST02"];
const SHOWROOM = ["RUG04", "LMP06", "FLP04", "MIR04", "ART06", "NST02", "ACH02", "BST04"];
const DESIGN = ["RUG04", "LMP06", "FLP04", "MIR04", "ART06", "ACH02", "CRT12", "BST04"];
const CARE = ["SHT12", "TWL48", "PIL12", "BLK06", "MBL12", "VBL06", "CRT12"];
export const FURNISHINGS = {
  trade: "furnishings", business: "Ybarra Home Furnishings", owner: "Martin", city: "San Antonio", phone: "210-555-0100",
  prefix: "MADE-UP-ybarra-", seed: 20261223, address: "5200 Rittiman Rd, San Antonio, TX 78218",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["MBL12", "Mini blinds, 23 x 64, 12 ct", 4800, "ALAMO WINDOW CO"],
    ["VBL06", "Vertical blinds, 6 ct", 7200, "ALAMO WINDOW CO"],
    ["CRT12", "Curtain panels, 12 ct", 5400, "ALAMO WINDOW CO"],
    ["CRD24", "Curtain rods, 24 ct", 3600, "ALAMO WINDOW CO"],
    ["SHT12", "Bed sheets, queen, 12 sets", 9600, "HILL COUNTRY LINENS"],
    ["TWL48", "Bath towels, 48 ct", 7800, "HILL COUNTRY LINENS"],
    ["PIL12", "Pillows, standard, 12 ct", 5400, "HILL COUNTRY LINENS"],
    ["BLK06", "Blankets, queen, 6 ct", 6600, "HILL COUNTRY LINENS"],
    ["RUG04", "Area rugs, 5 x 8, 4 ct", 11200, "MISSION RUG CO"],
    ["MAT10", "Entry mats, 3 x 5, 10 ct", 4200, "MISSION RUG CO"],
    ["LMP06", "Table lamps, 6 ct", 7200, "RIVERWALK DECOR"],
    ["FLP04", "Floor lamps, 4 ct", 6800, "RIVERWALK DECOR"],
    ["MIR04", "Wall mirrors, 4 ct", 5600, "RIVERWALK DECOR"],
    ["ART06", "Framed wall art, 6 ct", 6000, "RIVERWALK DECOR"],
    ["HNG10", "Picture hangers, 100 ct", 1200, "RIVERWALK DECOR"],
    ["NST02", "Nightstands, 2 ct", 9800, "TEXAS CASEGOODS"],
    ["ACH02", "Accent chairs, 2 ct", 11600, "TEXAS CASEGOODS"],
    ["BST04", "Barstools, 4 ct", 8800, "TEXAS CASEGOODS"],
  ],
  // which goods each kind of customer buys: make-ready to apartments, guest-room goods to hotels, the showroom to stores
  lines: {
    "apartment community": MAKE_READY, "property manager": MAKE_READY, "student housing": MAKE_READY,
    "make-ready contractor": MAKE_READY, "housing authority": MAKE_READY,
    "hotel": GUEST_ROOM, "motel": GUEST_ROOM, "furniture store": SHOWROOM,
    "interior designer": DESIGN, "home stager": DESIGN, "senior living": CARE,
  },
  cross: "MBL12", crossWord: "mini blinds", crossKinds: ["apartment community", "property manager", "student housing"],
  drop: "HNG10",
  rebateSupplier: "ALAMO WINDOW CO",
  planted: [
    { name: "Wurzbach Apartments", no: "C-1001", kind: "apartment community", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Rentals", no: "C-1002", kind: "property manager", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Nacogdoches Road Inn", no: "C-1003", kind: "hotel", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Shavano Furniture", no: "C-1004", kind: "furniture store", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Tobin Hill Design Studio", no: "C-1005", kind: "interior designer", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Helotes Senior Living", no: "C-1006", kind: "senior living", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Leon Valley Make-Ready", no: "C-1007", kind: "make-ready contractor", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Bexar County Housing", no: "C-1008", kind: "housing authority", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Olmos Park Gift Shop", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Monte Vista Frame Shop", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Babcock Apartments", "apartment community"], ["Northside Property Management", "property manager"], ["Hausman Student Housing", "student housing"],
    ["Castle Hills Furniture", "furniture store"], ["Alamo Heights Design", "interior designer"], ["Fredericksburg Road Motel", "motel"],
    ["Bandera Road Apartments", "apartment community"], ["Hill Country Property Group", "property manager"], ["Callaghan Student Housing", "student housing"],
    ["Boerne Furniture Co", "furniture store"], ["King William Interiors", "interior designer"], ["Schertz Inn & Suites", "hotel"],
    ["Marbach Apartments", "apartment community"], ["Westover Hills Property Co", "property manager"], ["Prue Road Student Housing", "student housing"],
    ["Converse Make-Ready", "make-ready contractor"], ["New Braunfels Home Staging", "home stager"], ["Seguin Motor Lodge", "motel"],
    ["Ingram Road Apartments", "apartment community"], ["Live Oak Property Management", "property manager"], ["Medical Drive Student Housing", "student housing"],
    ["Kerrville Furniture", "furniture store"], ["Terrell Hills Design", "interior designer"], ["Universal City Suites", "hotel"],
    ["Culebra Apartments", "apartment community"], ["Windcrest Property Co", "property manager"], ["Floresville Senior Living", "senior living"],
    ["Cibolo Make-Ready", "make-ready contractor"], ["Castroville Motel", "motel"], ["Selma Home Staging", "home stager"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Showroom Order Portal", monthly_usd: 225, does: "showroom orders", statement: "SHOWROOM ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Shavano Furniture", move: "A win-back note to Shavano Furniture", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Shavano Furniture", move: "A second note to Shavano Furniture, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Babcock Apartments", move: "Offer Babcock Apartments the mini blinds its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Nacogdoches Road Inn", move: "A win-back note to Nacogdoches Road Inn", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Wurzbach Apartments", move: "A reorder reminder to Wurzbach Apartments", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Northside Property Management", move: "Reprice Northside Property Management to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "07:00", type: "Delivery", account: "Joe's Rentals" },
    { date: "2026-12-02", time: "07:30", type: "Delivery", account: "Wurzbach Apartments" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Babcock Apartments" },
  ],
  bookingNotes: { "Sales visit": "Bring the blind samples and the make-ready price sheet." },
};

/** Kubiak Foundry Co of Beaumont, a maker: castings poured to each customer's pattern, reordered by the run. */
const PUMPS = ["PHS04", "IMP06", "BBL10", "GRH04", "BRK10"];
const VALVES = ["VBD06", "BBL10", "BRK10", "GRH04", "HWL10"];
const COMPRESSORS = ["CMP04", "IMP06", "BBL10", "GRH04", "BRK10"];
const FIELD = ["CWT02", "WRP06", "BRK10", "VBD06", "GRH04"];
const FARM = ["PLT06", "HUB04", "BRK10", "WRP06", "GRH04"];
const TRAILERS = ["HUB04", "BRK10", "GRH04", "HWL10"];
const CITY = ["MHF02", "SGR04", "MTB06", "VBX06", "TRD10", "CLP10"];
export const CASTINGS = {
  trade: "castings", business: "Kubiak Foundry Co", owner: "Walt", city: "Beaumont", phone: "409-555-0100", is: "foundry",
  prefix: "MADE-UP-kubiak-", seed: 20261224, address: "2900 Pine St, Beaumont, TX 77703",
  // [code, name, what it costs the maker in cents in 2025, the metal's supplier]
  products: [
    ["PHS04", "Pump housings, 4 ct", 10800, "GULF PIG IRON CO"],
    ["IMP06", "Impellers, bronze, 6 ct", 9400, "SABINE BRASS & BRONZE"],
    ["VBD06", "Valve bodies, 2 in, 6 ct", 8800, "GULF PIG IRON CO"],
    ["BBL10", "Bushing blanks, 10 ct", 5200, "SABINE BRASS & BRONZE"],
    ["GRH04", "Gear housings, 4 ct", 7600, "TEXAS ALUMINUM INGOT"],
    ["CMP04", "Compressor heads, 4 ct", 9800, "GULF PIG IRON CO"],
    ["HWL10", "Handwheels, cast iron, 10 ct", 3600, "GULF PIG IRON CO"],
    ["CWT02", "Counterweights, 2 ct", 11400, "GULF PIG IRON CO"],
    ["WRP06", "Wear castings, Ni-hard, 6 ct", 8200, "ORANGE ALLOY SUPPLY"],
    ["BRK10", "Brackets, ductile iron, 10 ct", 4600, "GULF PIG IRON CO"],
    ["HUB04", "Wheel hubs, ductile, 4 ct", 7200, "GULF PIG IRON CO"],
    ["PLT06", "Plow points, 6 ct", 3800, "ORANGE ALLOY SUPPLY"],
    ["MHF02", "Manhole covers, 2 ct", 11800, "GULF PIG IRON CO"],
    ["SGR04", "Storm grates, 4 ct", 8400, "GULF PIG IRON CO"],
    ["MTB06", "Meter boxes, cast iron, 6 ct", 6800, "GULF PIG IRON CO"],
    ["VBX06", "Valve boxes, 6 ct", 5600, "GULF PIG IRON CO"],
    ["TRD10", "Trench drain grates, 10 ct", 7400, "GULF PIG IRON CO"],
    ["CLP10", "Cleanout plugs, 10 ct", 1200, "GULF PIG IRON CO"],
  ],
  // which castings each kind of customer buys: its own patterns
  lines: {
    "pump manufacturer": PUMPS, "valve manufacturer": VALVES, "compressor manufacturer": COMPRESSORS,
    "oilfield equipment maker": FIELD, "farm equipment maker": FARM, "trailer maker": TRAILERS,
    "public works department": CITY, "utility contractor": CITY, "site contractor": CITY, "drainage district": CITY,
  },
  cross: "BBL10", crossWord: "bushing blanks", crossKinds: ["pump manufacturer", "valve manufacturer", "compressor manufacturer"],
  drop: "CLP10",
  rebateSupplier: "GULF PIG IRON CO",
  planted: [
    { name: "Neches Pump Works", no: "C-1001", kind: "pump manufacturer", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Pump Co", no: "C-1002", kind: "pump manufacturer", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Port Arthur Public Works", no: "C-1003", kind: "public works department", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Lumberton Trailer Co", no: "C-1004", kind: "trailer maker", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Nederland Valve Co", no: "C-1005", kind: "valve manufacturer", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Silsbee Oilfield Equipment", no: "C-1006", kind: "oilfield equipment maker", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Kountze Ag Equipment", no: "C-1007", kind: "farm equipment maker", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Jefferson County Drainage", no: "C-1008", kind: "drainage district", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Vidor Plumbing", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Sour Lake Repair Shop", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Beaumont Pump Manufacturing", "pump manufacturer"], ["Orange Valve Works", "valve manufacturer"], ["Groves Compressor Co", "compressor manufacturer"],
    ["Port Neches Oilfield Equipment", "oilfield equipment maker"], ["Hamshire Ag Equipment", "farm equipment maker"], ["Bridge City Public Works", "public works department"],
    ["Mauriceville Pump Co", "pump manufacturer"], ["Hardin Valve Co", "valve manufacturer"], ["Pinehurst Compressor Works", "compressor manufacturer"],
    ["Evadale Oilfield Equipment", "oilfield equipment maker"], ["Fannett Trailer Co", "trailer maker"], ["Sabine Pass Utility Contractors", "utility contractor"],
    ["Rose City Pump Works", "pump manufacturer"], ["Pine Forest Valve Co", "valve manufacturer"], ["Buna Compressor Co", "compressor manufacturer"],
    ["Deweyville Oilfield Equipment", "oilfield equipment maker"], ["Batson Ag Equipment", "farm equipment maker"], ["Nome Site Contractors", "site contractor"],
    ["Taylor Landing Pump Co", "pump manufacturer"], ["Bevil Oaks Valve Co", "valve manufacturer"], ["Spurger Compressor Co", "compressor manufacturer"],
    ["Hull Trailer Works", "trailer maker"], ["Daisetta Oilfield Equipment", "oilfield equipment maker"], ["Groves Public Works", "public works department"],
    ["Labelle Pump Co", "pump manufacturer"], ["Cheek Valve Works", "valve manufacturer"], ["Voth Compressor Co", "compressor manufacturer"],
    ["Devers Ag Equipment", "farm equipment maker"], ["Stowell Utility Contractors", "utility contractor"], ["Liberty Site Works", "site contractor"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Pattern Order Portal", monthly_usd: 300, does: "pattern orders", statement: "PATTERN ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Lumberton Trailer Co", move: "A win-back note to Lumberton Trailer Co", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Lumberton Trailer Co", move: "A second note to Lumberton Trailer Co, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Beaumont Pump Manufacturing", move: "Offer Beaumont Pump Manufacturing the bushing blanks its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Port Arthur Public Works", move: "A win-back note to Port Arthur Public Works", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Neches Pump Works", move: "A reorder reminder to Neches Pump Works", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Orange Valve Works", move: "Reprice Orange Valve Works to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "07:00", type: "Delivery", account: "Joe's Pump Co" },
    { date: "2026-12-02", time: "07:30", type: "Delivery", account: "Neches Pump Works" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Beaumont Pump Manufacturing" },
  ],
  bookingNotes: { "Sales visit": "Bring the bushing blank samples and their pattern list." },
};

/** Ashby Jewelry Supply of Fort Worth: chains and sterling to jewelers and pawn shops, watch parts to repair shops,
 * fashion jewelry and boxes to boutiques, gift shops and western wear stores, findings to bead shops. */
const JEWELERS = ["SCH12", "GFC06", "SST24", "SRG12", "SBR12", "WBT10", "WBN12", "PLC24", "JCL12", "GBX10", "PCH10"];
const REPAIR = ["WBT10", "WBN12", "LCL50", "JRN10", "PLC24", "JCL12"];
const FASHION = ["FER36", "FNK24", "FBR24", "CHM50", "GBX10", "PCH10", "DSP04", "SST24"];
const BEADS = ["LCL50", "JRN10", "CHM50", "PCH10", "SCH12", "PLC24"];
export const JEWELRY = {
  trade: "jewelry", business: "Ashby Jewelry Supply", owner: "Linh", city: "Fort Worth", phone: "817-555-0100",
  prefix: "MADE-UP-ashby-", seed: 20261236, address: "3300 W 7th St, Fort Worth, TX 76107",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["SCH12", "Silver chains, 18 in, 12 ct", 9600, "GULF COAST CHAIN CO"],
    ["GFC06", "Gold-filled chains, 6 ct", 10800, "GULF COAST CHAIN CO"],
    ["SST24", "Sterling studs, 24 pair", 7200, "GULF COAST CHAIN CO"],
    ["SRG12", "Sterling rings, 12 ct", 8400, "GULF COAST CHAIN CO"],
    ["SBR12", "Sterling bracelets, 12 ct", 9000, "GULF COAST CHAIN CO"],
    ["WBT10", "Watch batteries, 100 ct", 6500, "LONE STAR FINDINGS"],
    ["WBN12", "Watch bands, 12 ct", 4800, "LONE STAR FINDINGS"],
    ["LCL50", "Lobster clasps, 50 ct", 2500, "LONE STAR FINDINGS"],
    ["JRN10", "Jump rings, 1,000 ct", 1800, "LONE STAR FINDINGS"],
    ["PLC24", "Polishing cloths, 24 ct", 1500, "LONE STAR FINDINGS"],
    ["JCL12", "Jewelry cleaner, 12 ct", 3000, "LONE STAR FINDINGS"],
    ["FER36", "Fashion earrings, 36 pair", 5400, "TRINITY FASHION IMPORTS"],
    ["FNK24", "Fashion necklaces, 24 ct", 6000, "TRINITY FASHION IMPORTS"],
    ["FBR24", "Fashion bracelets, 24 ct", 4800, "TRINITY FASHION IMPORTS"],
    ["CHM50", "Charms, assorted, 50 ct", 3500, "TRINITY FASHION IMPORTS"],
    ["GBX10", "Gift boxes, 100 ct", 4500, "PRESIDIO DISPLAY & BOX"],
    ["PCH10", "Velvet pouches, 100 ct", 3000, "PRESIDIO DISPLAY & BOX"],
    ["DSP04", "Necklace displays, 4 ct", 5600, "PRESIDIO DISPLAY & BOX"],
  ],
  // which goods each kind of customer buys: a boutique never buys watch batteries, a repair shop never buys earrings
  lines: {
    "jewelry store": JEWELERS, "pawn shop": JEWELERS, "watch repair shop": REPAIR,
    "boutique": FASHION, "gift shop": FASHION, "western wear store": FASHION, "bead shop": BEADS,
  },
  cross: "WBT10", crossWord: "watch batteries", crossKinds: ["jewelry store", "pawn shop", "watch repair shop"],
  drop: "PLC24",
  rebateSupplier: "GULF COAST CHAIN CO",
  planted: [
    { name: "Camp Bowie Jewelers", no: "C-1001", kind: "jewelry store", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Jewelers", no: "C-1002", kind: "jewelry store", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Stockyards Western Wear", no: "C-1003", kind: "western wear store", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Hulen Pawn & Gold", no: "C-1004", kind: "pawn shop", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Sundance Boutique", no: "C-1005", kind: "boutique", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Benbrook Gift Shop", no: "C-1006", kind: "gift shop", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Ridgmar Watch Repair", no: "C-1007", kind: "watch repair shop", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Keller Pawn & Loan", no: "C-1008", kind: "pawn shop", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Azle Watch Stand", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Lake Worth Bead Cart", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Weatherford Jewelers", "jewelry store"], ["Tolar Pawn", "pawn shop"], ["Cleburne Watch Repair", "watch repair shop"],
    ["Godley Boutique", "boutique"], ["Mansfield Jewelry Co", "jewelry store"], ["Pantego Gold & Pawn", "pawn shop"],
    ["Grapevine Gift Shop", "gift shop"], ["Ponder Watch & Clock", "watch repair shop"], ["Mineral Wells Western Wear", "western wear store"],
    ["Stephenville Jewelers", "jewelry store"], ["Peaster Pawn & Loan", "pawn shop"], ["Hurst Bead Shop", "bead shop"],
    ["Bedford Jewelry Box", "jewelry store"], ["Euless Boutique", "boutique"], ["Southlake Watch Repair", "watch repair shop"],
    ["Saginaw Pawn", "pawn shop"], ["Crowley Gift Shop", "gift shop"], ["Aledo Jewelers", "jewelry store"],
    ["Dublin Western Wear", "western wear store"], ["Joshua Pawn & Gold", "pawn shop"], ["Alvarado Boutique", "boutique"],
    ["Springtown Jewelers", "jewelry store"], ["Chico Watch Repair", "watch repair shop"], ["Jacksboro Gift Shop", "gift shop"],
    ["Itasca Pawn", "pawn shop"], ["Waxahachie Bead Co", "bead shop"], ["Midlothian Jewelers", "jewelry store"],
    ["Keene Western Wear", "western wear store"], ["Hudson Oaks Boutique", "boutique"], ["Lipan Jewelry & Repair", "jewelry store"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Retailer Order Portal", monthly_usd: 180, does: "retailer orders", statement: "RETAILER ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Hulen Pawn & Gold", move: "A win-back note to Hulen Pawn & Gold", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Hulen Pawn & Gold", move: "A second note to Hulen Pawn & Gold, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Weatherford Jewelers", move: "Offer Weatherford Jewelers the watch batteries its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Stockyards Western Wear", move: "A win-back note to Stockyards Western Wear", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Camp Bowie Jewelers", move: "A reorder reminder to Camp Bowie Jewelers", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Tolar Pawn", move: "Reprice Tolar Pawn to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "09:30", type: "Delivery", account: "Joe's Jewelers" },
    { date: "2026-12-02", time: "10:00", type: "Delivery", account: "Camp Bowie Jewelers" },
    { date: "2026-12-03", time: "11:00", type: "Sales visit", account: "Weatherford Jewelers" },
  ],
  bookingNotes: { "Sales visit": "Bring the Valentine's line sheet." },
};

/** Larkin Plastics Supply of Tyler, a plastics supplier: sheet and sign stock to sign makers, rod, sheet and cut parts
 * to machine shops and equipment builders, pads and wear parts to cranes and the oilfield, food-safe goods and panels
 * to restaurants, food plants, builders and schools. */
const SIGN_STOCK = ["ACR10", "PCB10", "PVC10", "SGB10", "CPL10", "STD25", "VNL01"];
const SHOP_STOCK = ["HDP10", "UHM10", "NYR04", "WSP20", "GRD04", "BSH25", "PCB10"];
const RIG_PARTS = ["OPD02", "UHM10", "WSP20", "HDP10", "BSH25"];
const FOODSAFE = ["CUT06", "SNZ04", "FRP04", "HDP10", "ACR10", "PRT02"];
const PANELS = ["FRP04", "PRT02", "PVC10", "PCB10", "ACR10", "SNZ04"];
export const PLASTICS = {
  trade: "plastics", business: "Larkin Plastics Supply", owner: "Corinne", city: "Tyler", phone: "903-555-0100", is: "plastics supplier",
  prefix: "MADE-UP-larkin-", seed: 20261254, address: "2100 W Front St, Tyler, TX 75702",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["ACR10", "Acrylic sheet, 1/4 in, 4x8", 11800, "GULF STATES POLYMERS"],
    ["PCB10", "Polycarbonate, 1/4 in, 4x8", 16800, "GULF STATES POLYMERS"],
    ["HDP10", "HDPE sheet, 1/2 in, 4x8", 14200, "GULF STATES POLYMERS"],
    ["UHM10", "UHMW sheet, 1/2 in, 4x8", 18600, "GULF STATES POLYMERS"],
    ["PVC10", "PVC sheet, 1/4 in, 4x8", 8800, "GULF STATES POLYMERS"],
    ["NYR04", "Nylon rod, 2 in, 4 ft", 6200, "GULF STATES POLYMERS"],
    ["FRP04", "FRP wall panels, 4 ct", 8400, "GULF STATES POLYMERS"],
    ["SGB10", "Sign blanks, 18x24, 10 ct", 4400, "PINEY WOODS SIGN SUPPLY"],
    ["CPL10", "Coroplast, 4x8, 10 sheets", 9200, "PINEY WOODS SIGN SUPPLY"],
    ["STD25", "Standoffs, 25 ct", 3400, "PINEY WOODS SIGN SUPPLY"],
    ["VNL01", "Sign vinyl, 24 in x 50 yd", 9800, "PINEY WOODS SIGN SUPPLY"],
    ["WSP20", "Wear strips, UHMW, 20 ct", 7400, "ATLAS MOLDED PARTS"],
    ["GRD04", "Machine guards, 4 ct", 9600, "ATLAS MOLDED PARTS"],
    ["BSH25", "Nylon bushings, 25 ct", 3800, "ATLAS MOLDED PARTS"],
    ["OPD02", "Outrigger pads, 2 ct", 12400, "ATLAS MOLDED PARTS"],
    ["CUT06", "Cutting boards, 18x24, 6 ct", 6900, "ATLAS MOLDED PARTS"],
    ["SNZ04", "Sneeze guards, 4 ct", 10400, "ATLAS MOLDED PARTS"],
    ["PRT02", "Partition panels, 2 ct", 15800, "ATLAS MOLDED PARTS"],
  ],
  // which goods each kind of customer buys: a sign maker never buys outrigger pads, a grill never buys nylon rod
  lines: {
    "sign maker": SIGN_STOCK, "graphics shop": SIGN_STOCK, "exhibit builder": [...SIGN_STOCK, "FRP04"],
    "machine shop": SHOP_STOCK, "fabricator": SHOP_STOCK, "equipment builder": SHOP_STOCK,
    "crane company": RIG_PARTS, "oilfield service": RIG_PARTS,
    "restaurant": FOODSAFE, "food plant": FOODSAFE,
    "general contractor": PANELS, "school district": PANELS,
  },
  cross: "STD25", crossWord: "standoffs", crossKinds: ["sign maker", "graphics shop", "exhibit builder"],
  drop: "BSH25",
  rebateSupplier: "GULF STATES POLYMERS",
  planted: [
    { name: "Broadway Sign Works", no: "C-1001", kind: "sign maker", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Graphics", no: "C-1002", kind: "graphics shop", gap: 7, size: 640, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Azalea Machine Co", no: "C-1003", kind: "machine shop", gap: 14, size: 1450, drive: 25, pay: 26, plant: "lost" },
    { name: "Lindale Fab Works", no: "C-1004", kind: "fabricator", gap: 10, size: 720, drive: 15, pay: 19, plant: "won back" },
    { name: "Kilgore Grill", no: "C-1005", kind: "restaurant", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Whitehouse ISD Maintenance", no: "C-1006", kind: "school district", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Longview Crane Service", no: "C-1007", kind: "crane company", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Pine Hill Builders", no: "C-1008", kind: "general contractor", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Chandler Trophy Shop", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Arp Sign Stand", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Tyler Sign Co", "sign maker"], ["Marshall Graphics", "graphics shop"], ["Kilgore Exhibits", "exhibit builder"],
    ["Gilmer Machine Shop", "machine shop"], ["Mineola Sign Works", "sign maker"], ["Palestine Graphics", "graphics shop"],
    ["Athens Fabrication", "fabricator"], ["Gladewater Signs", "sign maker"], ["Carthage Crane & Rigging", "crane company"],
    ["Jacksonville Graphics", "graphics shop"], ["Troup Machine Works", "machine shop"], ["Overton Sign Co", "sign maker"],
    ["Winnsboro Grill", "restaurant"], ["Quitman Graphics", "graphics shop"], ["Canton Display Co", "exhibit builder"],
    ["Hawkins Oilfield Services", "oilfield service"], ["Big Sandy Signs", "sign maker"], ["Hallsville Equipment Co", "equipment builder"],
    ["White Oak Graphics", "graphics shop"], ["Frankston ISD Maintenance", "school district"], ["Edgewood Sign Works", "sign maker"],
    ["Grand Saline Food Co", "food plant"], ["Mount Pleasant Graphics", "graphics shop"], ["Pittsburg Builders", "general contractor"],
    ["Daingerfield Machine", "machine shop"], ["Bullard Sign Co", "sign maker"], ["Van Fabricators", "fabricator"],
    ["Hideaway Graphics", "graphics shop"], ["Lake Palestine Exhibits", "exhibit builder"], ["Rusk Builders", "general contractor"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Material Order Portal", monthly_usd: 220, does: "material orders", statement: "MATERIAL ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Lindale Fab Works", move: "A win-back note to Lindale Fab Works", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Lindale Fab Works", move: "A second note to Lindale Fab Works, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Tyler Sign Co", move: "Offer Tyler Sign Co the standoffs its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Azalea Machine Co", move: "A win-back note to Azalea Machine Co", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Broadway Sign Works", move: "A reorder reminder to Broadway Sign Works", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Marshall Graphics", move: "Reprice Marshall Graphics to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "08:00", type: "Delivery", account: "Joe's Graphics" },
    { date: "2026-12-02", time: "08:30", type: "Delivery", account: "Broadway Sign Works" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Tyler Sign Co" },
  ],
  bookingNotes: { "Sales visit": "Bring the new acrylic color chart." },
};

/** Rivas Kitchen & Store Supply of San Antonio, a commercial equipment supplier: foil pans, liners, filters and
 * kitchen parts to restaurants, grills, taquerias and diners, smallwares to coffee shops, bakeries and school and
 * hospital kitchens,
 * fixtures, shelving and labels to corner stores and grocers. */
const KITCHEN = ["FSP50", "PNL10", "FFP10", "GRF06", "WFC02", "THM06", "TNG12", "FSB12", "CNB02", "DGK02", "RCP50"];
const CAFE_WARES = ["PNL10", "SHP12", "FSB12", "THM06", "WFC02", "RCP50", "DGK02", "TNG12"];
const STORE_FIXTURES = ["PGH50", "LBL10", "SHT10", "WSH04", "BSK12", "RCP50", "DGK02"];
const BIG_KITCHEN = ["FSP50", "PNL10", "HTP06", "SHP12", "FSB12", "THM06", "CNB02", "DGK02"];
export const COMMERCIAL = {
  trade: "commercial", business: "Rivas Kitchen & Store Supply", owner: "Marisol", city: "San Antonio", phone: "210-555-0100",
  is: "commercial equipment supplier", prefix: "MADE-UP-rivas-", seed: 20261271, address: "1800 S Zarzamora St, San Antonio, TX 78207",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["FSP50", "Foil steam pans, 50 ct", 5200, "LONE STAR SMALLWARES"],
    ["PNL10", "Pan liners, 1000 ct", 4600, "LONE STAR SMALLWARES"],
    ["SHP12", "Sheet pans, full size, 12 ct", 6800, "LONE STAR SMALLWARES"],
    ["HTP06", "Hotel pans, 4 in, 6 ct", 7400, "LONE STAR SMALLWARES"],
    ["FSB12", "Food storage boxes, 12 ct", 5600, "LONE STAR SMALLWARES"],
    ["TNG12", "Tongs, 12 in, 12 ct", 2400, "LONE STAR SMALLWARES"],
    ["THM06", "Probe thermometers, 6 ct", 4800, "LONE STAR SMALLWARES"],
    ["FFP10", "Fryer filter paper, 100 ct", 3900, "GULF KITCHEN PARTS"],
    ["GRF06", "Hood grease filters, 6 ct", 8600, "GULF KITCHEN PARTS"],
    ["DGK02", "Cooler door gaskets, 2 ct", 9800, "GULF KITCHEN PARTS"],
    ["WFC02", "Ice machine filters, 2 ct", 11200, "GULF KITCHEN PARTS"],
    ["CNB02", "Can opener blades, 2 ct", 1900, "GULF KITCHEN PARTS"],
    ["PGH50", "Peg hooks, 6 in, 50 ct", 3200, "TEXAS STORE FIXTURES"],
    ["LBL10", "Price label rolls, 10 ct", 2600, "TEXAS STORE FIXTURES"],
    ["SHT10", "Shelf tag strips, 10 ct", 3600, "TEXAS STORE FIXTURES"],
    ["WSH04", "Wire shelves, 48 in, 4 ct", 15800, "TEXAS STORE FIXTURES"],
    ["BSK12", "Shopping baskets, 12 ct", 9600, "TEXAS STORE FIXTURES"],
    ["RCP50", "Receipt paper, 50 rolls", 4200, "TEXAS STORE FIXTURES"],
  ],
  // which goods each kind of customer buys: a corner store never buys fryer filter paper, a bakery never buys peg hooks
  lines: {
    "restaurant": KITCHEN, "grill": KITCHEN, "taqueria": KITCHEN, "diner": KITCHEN,
    "coffee shop": CAFE_WARES, "bakery": CAFE_WARES,
    "convenience store": STORE_FIXTURES, "grocery store": STORE_FIXTURES,
    "school cafeteria": BIG_KITCHEN, "hospital": BIG_KITCHEN,
  },
  cross: "FFP10", crossWord: "fryer filter paper", crossKinds: ["restaurant", "grill", "taqueria", "diner"],
  drop: "RCP50",
  rebateSupplier: "LONE STAR SMALLWARES",
  planted: [
    { name: "Mission Road Grill", no: "C-1001", kind: "grill", gap: 9, size: 1900, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Taqueria", no: "C-1002", kind: "taqueria", gap: 7, size: 620, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Southtown Diner", no: "C-1003", kind: "diner", gap: 14, size: 1300, drive: 25, pay: 26, plant: "lost" },
    { name: "Pearl Bakery", no: "C-1004", kind: "bakery", gap: 10, size: 700, drive: 15, pay: 19, plant: "won back" },
    { name: "Culebra Corner Store", no: "C-1005", kind: "convenience store", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Westside Grocery", no: "C-1006", kind: "grocery store", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Harlandale ISD Cafeteria", no: "C-1007", kind: "school cafeteria", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Alamo Heights Coffee House", no: "C-1008", kind: "coffee shop", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Helotes Snack Stand", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Castroville Coffee Cart", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Bandera Road Grill", "grill"], ["Leon Valley Taqueria", "taqueria"], ["Converse Diner", "diner"],
    ["Olmos Park Coffee", "coffee shop"], ["Elmendorf Corner Store", "convenience store"], ["Schertz Grill", "grill"],
    ["Seguin Taqueria", "taqueria"], ["Judson ISD Cafeteria", "school cafeteria"], ["Boerne Restaurant Co", "restaurant"],
    ["Medina Bakery", "bakery"], ["Poteet Grocery", "grocery store"], ["New Braunfels Diner", "diner"],
    ["Pleasanton Grill", "grill"], ["Cibolo Coffee House", "coffee shop"], ["Floresville Taqueria", "taqueria"],
    ["Stone Oak Hospital Kitchen", "hospital"], ["Von Ormy Stop & Shop", "convenience store"], ["Hondo Restaurant", "restaurant"],
    ["Universal City Grill", "grill"], ["Southwest ISD Cafeteria", "school cafeteria"], ["Kirby Taqueria", "taqueria"],
    ["La Vernia Grocery", "grocery store"], ["Somerset Diner", "diner"], ["Lytle Bakery", "bakery"],
    ["Marion Corner Store", "convenience store"], ["Castle Hills Grill", "grill"], ["Comal ISD Cafeteria", "school cafeteria"],
    ["Windcrest Taqueria", "taqueria"], ["St Hedwig Market", "grocery store"], ["Garden Ridge Bakery", "bakery"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Kitchen Order Portal", monthly_usd: 190, does: "parts and smallwares orders", statement: "KITCHEN ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Pearl Bakery", move: "A win-back note to Pearl Bakery", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Pearl Bakery", move: "A second note to Pearl Bakery, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Bandera Road Grill", move: "Offer Bandera Road Grill the fryer filter paper its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Southtown Diner", move: "A win-back note to Southtown Diner", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Mission Road Grill", move: "A reorder reminder to Mission Road Grill", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Poteet Grocery", move: "Reprice Poteet Grocery to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "08:00", type: "Delivery", account: "Joe's Taqueria" },
    { date: "2026-12-02", time: "08:30", type: "Delivery", account: "Mission Road Grill" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Bandera Road Grill" },
  ],
  bookingNotes: { "Sales visit": "Bring the new smallwares catalog." },
};

/** Talley Floral Wholesale of Waco, a flower wholesaler: fresh cut flowers, greens and supplies to florists, flowers
 * and sleeves to grocery floral departments, flowers and vases to event planners and wedding venues, plants and
 * nursery stock to garden centers. */
const FLORIST_LINE = ["RSR25", "RSW25", "CRN25", "MUM10", "ALS10", "LLY10", "BBY10", "EUC10", "LTH10", "FOM48", "VAS12", "RBN10", "CRD50", "SLV50"];
const GROCERY_FLORAL = ["RSR25", "CRN25", "MUM10", "ALS10", "BBY10", "SLV50", "VAS12", "PTH06"];
const EVENT_FLOWERS = ["RSW25", "EUC10", "BBY10", "LLY10", "VAS12", "FOM48", "RBN10"];
const NURSERY = ["PTH06", "PNS18", "BXW04", "SLV50", "VAS12"];
export const FLOWERS = {
  trade: "flowers", business: "Talley Floral Wholesale", owner: "Gwen", city: "Waco", phone: "254-555-0100",
  prefix: "MADE-UP-talley-", seed: 20261303, address: "1200 Franklin Ave, Waco, TX 76701",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["RSR25", "Red roses, 25 stems", 2400, "ANDES FLOWER IMPORTS"],
    ["RSW25", "White roses, 25 stems", 2400, "ANDES FLOWER IMPORTS"],
    ["CRN25", "Carnations, 25 stems", 1100, "ANDES FLOWER IMPORTS"],
    ["MUM10", "Spray mums, 10 bunches", 3200, "ANDES FLOWER IMPORTS"],
    ["ALS10", "Alstroemeria, 10 bunches", 3600, "ANDES FLOWER IMPORTS"],
    ["LLY10", "Lilies, 10 stems", 1900, "ANDES FLOWER IMPORTS"],
    ["BBY10", "Baby's breath, 10 bunches", 3400, "ANDES FLOWER IMPORTS"],
    ["EUC10", "Eucalyptus, 10 bunches", 2600, "FLORIDA GREENS CO"],
    ["LTH10", "Leatherleaf, 10 bunches", 1500, "FLORIDA GREENS CO"],
    ["FOM48", "Floral foam, 48 bricks", 3800, "LONE STAR FLORAL SUPPLY"],
    ["VAS12", "Glass vases, 12 ct", 2900, "LONE STAR FLORAL SUPPLY"],
    ["RBN10", "Ribbon, 10 rolls", 2200, "LONE STAR FLORAL SUPPLY"],
    ["CRD50", "Enclosure cards, 500 ct", 1300, "LONE STAR FLORAL SUPPLY"],
    ["SLV50", "Flower sleeves, 50 ct", 1600, "LONE STAR FLORAL SUPPLY"],
    ["PTH06", "Pothos, 6 in, 6 ct", 3000, "BRAZOS VALLEY GROWERS"],
    ["PNS18", "Pansies, 18 ct flat", 1800, "BRAZOS VALLEY GROWERS"],
    ["BXW04", "Boxwood, 3 gal, 4 ct", 6400, "BRAZOS VALLEY GROWERS"],
    ["MSS10", "Sheet moss, 10 bags", 1700, "FLORIDA GREENS CO"],
  ],
  // which goods each kind of customer buys: a garden center never buys enclosure cards, a grocer never buys boxwood
  lines: {
    "florist": FLORIST_LINE, "flower shop": FLORIST_LINE, "floral designer": [...FLORIST_LINE, "MSS10"],
    "grocery store": GROCERY_FLORAL,
    "event planner": EVENT_FLOWERS, "wedding venue": EVENT_FLOWERS,
    "garden center": NURSERY,
  },
  cross: "EUC10", crossWord: "eucalyptus", crossKinds: ["florist", "flower shop", "floral designer"],
  drop: "CRN25",
  rebateSupplier: "ANDES FLOWER IMPORTS",
  planted: [
    { name: "Austin Avenue Florist", no: "C-1001", kind: "florist", gap: 9, size: 1500, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Flowers", no: "C-1002", kind: "flower shop", gap: 7, size: 520, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Bellmead Grocery", no: "C-1003", kind: "grocery store", gap: 14, size: 900, drive: 25, pay: 26, plant: "lost" },
    { name: "Cameron Park Events", no: "C-1004", kind: "event planner", gap: 10, size: 800, drive: 15, pay: 19, plant: "won back" },
    { name: "Hewitt Florist", no: "C-1005", kind: "florist", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Robinson Market", no: "C-1006", kind: "grocery store", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Lake Waco Wedding Barn", no: "C-1007", kind: "wedding venue", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Woodway Floral Design", no: "C-1008", kind: "floral designer", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "McGregor Gift Stand", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Lorena Flower Cart", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Temple Florist", "florist"], ["Killeen Flower Shop", "flower shop"], ["Belton Floral Design", "floral designer"],
    ["Temple Fresh Market", "grocery store"], ["Hillsboro Florist", "florist"], ["Belton Event Co", "event planner"],
    ["Marlin Flower Shop", "flower shop"], ["Waco Garden Center", "garden center"], ["Gatesville Florist", "florist"],
    ["Clifton Floral Design", "floral designer"], ["Killeen Grocery", "grocery store"], ["Mexia Florist", "florist"],
    ["Salado Wedding Barn", "wedding venue"], ["Groesbeck Flower Shop", "flower shop"], ["Lacy Lakeview Nursery", "garden center"],
    ["Copperas Cove Florist", "florist"], ["Harker Heights Flowers", "flower shop"], ["Mart Grocery", "grocery store"],
    ["Salado Floral Design", "floral designer"], ["Temple Weddings", "event planner"], ["Mart Florist", "florist"],
    ["Moody Garden Center", "garden center"], ["Valley Mills Flower Shop", "flower shop"], ["China Spring Market", "grocery store"],
    ["Elm Mott Florist", "florist"], ["Crawford Ranch Venue", "wedding venue"], ["Troy Flower Shop", "flower shop"],
    ["Riesel Nursery", "garden center"], ["Rosebud Floral Design", "floral designer"], ["Axtell Grocery", "grocery store"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Florist Order Portal", monthly_usd: 160, does: "standing flower orders", statement: "FLORIST ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Cameron Park Events", move: "A win-back note to Cameron Park Events", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Cameron Park Events", move: "A second note to Cameron Park Events, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Temple Florist", move: "Offer Temple Florist the eucalyptus its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Bellmead Grocery", move: "A win-back note to Bellmead Grocery", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Austin Avenue Florist", move: "A reorder reminder to Austin Avenue Florist", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Killeen Flower Shop", move: "Reprice Killeen Flower Shop to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:30", type: "Delivery", account: "Joe's Flowers" },
    { date: "2026-12-02", time: "07:00", type: "Delivery", account: "Austin Avenue Florist" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Temple Florist" },
  ],
  bookingNotes: { "Sales visit": "Bring the Valentine's preorder sheet." },
};

/** Kessler Marine Supply of Corpus Christi, a marine supply house: engine parts to boatyards, boat repair shops and
 * marine mechanics, paint and epoxy to boat builders and shipyards, oil, filters, line and safety gear to tug
 * operators, shrimpers, marinas and charter captains. */
const ENGINE_SHOP = ["ZNC12", "OIL04", "FLT06", "IMP04", "HSC50", "BLP02", "BTR02", "SLT12", "NVL24"];
const YARD = ["BTP01", "EPX02", "SLT12", "SND50", "ZNC12", "HSC50", "SHK12"];
const VESSEL = ["OIL04", "FLT06", "IMP04", "RPE60", "SHK12", "FND06", "ZNC12", "FLR12", "FXT04"];
const MARINA = ["RPE60", "FND06", "ZNC12", "LFJ06", "FLR12", "NVL24", "OIL04"];
const CHARTER = ["OIL04", "FLT06", "LFJ06", "FLR12", "NVL24", "BTR02"];
export const MARINE = {
  trade: "marine", business: "Kessler Marine Supply", owner: "Dolores", city: "Corpus Christi", phone: "361-555-0100",
  prefix: "MADE-UP-kessler-", seed: 20261321, address: "4100 Port Ave, Corpus Christi, TX 78408",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["ZNC12", "Hull zincs, 12 ct", 4800, "GULF MARINE PARTS"],
    ["OIL04", "Marine engine oil, 4 gal", 6200, "GULF MARINE PARTS"],
    ["FLT06", "Fuel filters, 6 ct", 5400, "GULF MARINE PARTS"],
    ["IMP04", "Water pump impellers, 4 ct", 7200, "GULF MARINE PARTS"],
    ["HSC50", "Hose clamps, 50 ct", 2800, "GULF MARINE PARTS"],
    ["BLP02", "Bilge pumps, 2 ct", 9800, "GULF MARINE PARTS"],
    ["BTR02", "Marine batteries, 2 ct", 21800, "GULF MARINE PARTS"],
    ["NVL24", "Nav light bulbs, 24 ct", 3100, "GULF MARINE PARTS"],
    ["RPE60", "Dock line, 5/8 in, 600 ft", 18800, "BAYSHORE ROPE & RIGGING"],
    ["SHK12", "Shackles, 12 ct", 3600, "BAYSHORE ROPE & RIGGING"],
    ["FND06", "Boat fenders, 6 ct", 9400, "BAYSHORE ROPE & RIGGING"],
    ["BTP01", "Bottom paint, 1 gal", 24000, "GULF COATINGS"],
    ["EPX02", "Marine epoxy, 2 qt kit", 6800, "GULF COATINGS"],
    ["SLT12", "Marine sealant, 12 tubes", 4200, "GULF COATINGS"],
    ["SND50", "Sanding discs, 50 ct", 2600, "GULF COATINGS"],
    ["LFJ06", "Life jackets, 6 ct", 14400, "SAFE HARBOR SAFETY"],
    ["FLR12", "Flares, 12 ct", 5600, "SAFE HARBOR SAFETY"],
    ["FXT04", "Fire extinguishers, 4 ct", 11200, "SAFE HARBOR SAFETY"],
  ],
  // which goods each kind of customer buys: a marina never buys bottom paint by the gallon, a charter never buys epoxy
  lines: {
    "boatyard": ENGINE_SHOP, "boat repair shop": ENGINE_SHOP, "marine mechanic": ENGINE_SHOP,
    "boat builder": YARD, "shipyard": YARD,
    "tug operator": VESSEL, "commercial fishing": VESSEL,
    "marina": MARINA, "charter": CHARTER,
  },
  cross: "ZNC12", crossWord: "hull zincs", crossKinds: ["boatyard", "boat repair shop", "marine mechanic"],
  drop: "SHK12",
  rebateSupplier: "GULF MARINE PARTS",
  planted: [
    { name: "Laguna Madre Boatyard", no: "C-1001", kind: "boatyard", gap: 9, size: 1700, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Boat Repair", no: "C-1002", kind: "boat repair shop", gap: 7, size: 600, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Port Aransas Charters", no: "C-1003", kind: "charter", gap: 14, size: 1100, drive: 25, pay: 26, plant: "lost" },
    { name: "Ingleside Towing", no: "C-1004", kind: "tug operator", gap: 10, size: 900, drive: 15, pay: 19, plant: "won back" },
    { name: "Rockport Marina", no: "C-1005", kind: "marina", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Aransas Pass Shrimp Co", no: "C-1006", kind: "commercial fishing", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Flour Bluff Marine", no: "C-1007", kind: "marine mechanic", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Gulf Coast Boat Works", no: "C-1008", kind: "boat builder", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Padre Island Kayak Rental", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Portland Bait Shack", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Corpus Boatyard", "boatyard"], ["Rockport Boat Repair", "boat repair shop"], ["Seadrift Marine Service", "marine mechanic"],
    ["Harbor Island Towing", "tug operator"], ["Port Lavaca Boatyard", "boatyard"], ["Fulton Harbor Marina", "marina"],
    ["Kingsville Boat Repair", "boat repair shop"], ["Mustang Island Charters", "charter"], ["Fulton Marine Mechanic", "marine mechanic"],
    ["Port Lavaca Shrimp Co", "commercial fishing"], ["Bayside Boatyard", "boatyard"], ["Aransas Boat Builders", "boat builder"],
    ["Portland Boat Repair", "boat repair shop"], ["Seadrift Marina", "marina"], ["Riviera Marine Service", "marine mechanic"],
    ["Coastal Bend Shipyard", "shipyard"], ["Palacios Boatyard", "boatyard"], ["Rockport Fishing Guides", "charter"],
    ["Taft Boat Repair", "boat repair shop"], ["Palacios Shrimp Co", "commercial fishing"], ["Baffin Bay Marina", "marina"],
    ["Indianola Boat Repair", "boat repair shop"], ["Freeport Towing", "tug operator"], ["Matagorda Marine Service", "marine mechanic"],
    ["Ingleside Shipyard", "shipyard"], ["Bay Flats Charters", "charter"], ["Sargent Boatyard", "boatyard"],
    ["Port O'Connor Marina", "marina"], ["Copano Bay Charters", "charter"], ["Tivoli Boat Repair", "boat repair shop"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Marine Parts Portal", monthly_usd: 170, does: "parts orders", statement: "MARINE PARTS PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Ingleside Towing", move: "A win-back note to Ingleside Towing", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Ingleside Towing", move: "A second note to Ingleside Towing, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Corpus Boatyard", move: "Offer Corpus Boatyard the hull zincs its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Port Aransas Charters", move: "A win-back note to Port Aransas Charters", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Laguna Madre Boatyard", move: "A reorder reminder to Laguna Madre Boatyard", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Rockport Boat Repair", move: "Reprice Rockport Boat Repair to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "07:30", type: "Delivery", account: "Joe's Boat Repair" },
    { date: "2026-12-02", time: "08:00", type: "Delivery", account: "Laguna Madre Boatyard" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Corpus Boatyard" },
  ],
  bookingNotes: { "Sales visit": "Bring the spring bottom paint prices." },
};

/** Holloway Equipment Parts of Abilene, a construction equipment parts house: teeth, edges, pins, filters, hose and
 * grease to excavation, site prep and utility contractors, filters and edges to pavers, filters, couplers, tires and
 * lights to rental yards, wear parts to quarries, and parts to landscapers and county road departments. */
const DIRTWORK = ["BKT10", "ADP04", "CED02", "PIN10", "HYF06", "AIR04", "OLF12", "FWS06", "HYO05", "EPG40", "HHA04"];
const PAVING = ["CED02", "HYF06", "AIR04", "OLF12", "HYO05", "EPG40", "HHA04", "BAL06"];
const RENTAL = ["HYF06", "AIR04", "OLF12", "EPG40", "QDC06", "SST04", "LGT04", "BAL06", "FIT25"];
const QUARRY = ["BKT10", "ADP04", "CED02", "PIN10", "AIR04", "HYO05", "EPG40"];
const LANDSCAPE = ["BKT10", "HYF06", "OLF12", "EPG40", "QDC06", "SST04", "RST12"];
const COUNTY = ["CED02", "HYF06", "AIR04", "OLF12", "HHA04", "FIT25", "CSK04", "LGT04"];
export const CONSTRUCTION = {
  trade: "construction", business: "Holloway Equipment Parts", owner: "Darlene", city: "Abilene", phone: "325-555-0100",
  prefix: "MADE-UP-holloway-", seed: 20261331, address: "2400 S 1st St, Abilene, TX 79605",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["BKT10", "Bucket teeth, 10 ct", 9800, "PLAINS WEAR PARTS"],
    ["ADP04", "Tooth adapters, 4 ct", 11600, "PLAINS WEAR PARTS"],
    ["CED02", "Cutting edges, 2 ct", 28400, "PLAINS WEAR PARTS"],
    ["PIN10", "Pin and bushing kits, 10 ct", 14800, "PLAINS WEAR PARTS"],
    ["HYF06", "Hydraulic filters, 6 ct", 8400, "WEST TEXAS FILTER CO"],
    ["AIR04", "Air filters, 4 ct", 7600, "WEST TEXAS FILTER CO"],
    ["OLF12", "Oil filters, 12 ct", 6600, "WEST TEXAS FILTER CO"],
    ["FWS06", "Fuel water separators, 6 ct", 5800, "WEST TEXAS FILTER CO"],
    ["HYO05", "Hydraulic oil, 5 gal", 6400, "WEST TEXAS FILTER CO"],
    ["EPG40", "EP2 grease, 40 tubes", 7200, "WEST TEXAS FILTER CO"],
    ["HHA04", "Hydraulic hoses, 4 ct", 9600, "ALAMO HOSE & FITTING"],
    ["FIT25", "Hydraulic fittings, 25 ct", 4800, "ALAMO HOSE & FITTING"],
    ["QDC06", "Quick couplers, 6 ct", 7400, "ALAMO HOSE & FITTING"],
    ["CSK04", "Cylinder seal kits, 4 ct", 6800, "ALAMO HOSE & FITTING"],
    ["SST04", "Skid steer tires, 4 ct", 52000, "PLAINS WEAR PARTS"],
    ["LGT04", "LED work lights, 4 ct", 8800, "ALAMO HOSE & FITTING"],
    ["BAL06", "Backup alarms, 6 ct", 5400, "ALAMO HOSE & FITTING"],
    ["RST12", "Ratchet straps, 12 ct", 4200, "ALAMO HOSE & FITTING"],
  ],
  // which goods each kind of customer buys: a rental yard never buys bucket teeth by the box, a paver never buys couplers
  lines: {
    "excavation contractor": DIRTWORK, "site prep contractor": DIRTWORK, "utility contractor": DIRTWORK,
    "paving company": PAVING, "rental yard": RENTAL, "quarry": QUARRY, "landscaper": LANDSCAPE,
    "county road department": COUNTY,
  },
  cross: "BKT10", crossWord: "bucket teeth", crossKinds: ["excavation contractor", "site prep contractor", "utility contractor"],
  drop: "RST12",
  rebateSupplier: "WEST TEXAS FILTER CO",
  planted: [
    { name: "Big Country Excavation", no: "C-1001", kind: "excavation contractor", gap: 9, size: 2200, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Dirt Work", no: "C-1002", kind: "site prep contractor", gap: 7, size: 680, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Taylor County Paving", no: "C-1003", kind: "paving company", gap: 14, size: 1500, drive: 25, pay: 26, plant: "lost" },
    { name: "Key City Rentals", no: "C-1004", kind: "rental yard", gap: 10, size: 900, drive: 15, pay: 19, plant: "won back" },
    { name: "Merkel Utility Co", no: "C-1005", kind: "utility contractor", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Clyde Caliche Pit", no: "C-1006", kind: "quarry", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Tye Landscaping", no: "C-1007", kind: "landscaper", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Callahan County Road Dept", no: "C-1008", kind: "county road department", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Buffalo Gap Mower Shop", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Ovalo Tractor Repair", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Abilene Excavation", "excavation contractor"], ["Anson Site Prep", "site prep contractor"], ["Baird Utility Contractors", "utility contractor"],
    ["Abilene Paving", "paving company"], ["Sweetwater Excavating", "excavation contractor"], ["Big Country Rentals", "rental yard"],
    ["Coleman Site Work", "site prep contractor"], ["Hawley Quarry", "quarry"], ["Ballinger Utility Co", "utility contractor"],
    ["Cisco Excavation", "excavation contractor"], ["Wylie Landscaping", "landscaper"], ["Roby Site Prep", "site prep contractor"],
    ["Jones County Road Dept", "county road department"], ["Stamford Utility Services", "utility contractor"], ["Sweetwater Asphalt", "paving company"],
    ["Hamlin Excavating", "excavation contractor"], ["Snyder Equipment Rental", "rental yard"], ["Winters Site Work", "site prep contractor"],
    ["Albany Underground", "utility contractor"], ["Lueders Stone Pit", "quarry"], ["Haskell Excavation", "excavation contractor"],
    ["Potosi Lawn & Land", "landscaper"], ["Fisher County Road Dept", "county road department"], ["Rotan Excavating", "excavation contractor"],
    ["Cisco Paving", "paving company"], ["Lawn Site Prep", "site prep contractor"], ["Brownwood Rental Yard", "rental yard"],
    ["Elmdale Landscape Co", "landscaper"], ["Shackelford County Roads", "county road department"], ["Rule Utility Co", "utility contractor"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Parts Counter Portal", monthly_usd: 210, does: "parts orders", statement: "PARTS COUNTER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Key City Rentals", move: "A win-back note to Key City Rentals", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Key City Rentals", move: "A second note to Key City Rentals, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Abilene Excavation", move: "Offer Abilene Excavation the bucket teeth its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Taylor County Paving", move: "A win-back note to Taylor County Paving", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Big Country Excavation", move: "A reorder reminder to Big Country Excavation", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Sweetwater Excavating", move: "Reprice Sweetwater Excavating to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "07:00", type: "Delivery", account: "Joe's Dirt Work" },
    { date: "2026-12-02", time: "07:30", type: "Delivery", account: "Big Country Excavation" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Abilene Excavation" },
  ],
  bookingNotes: { "Sales visit": "Bring the new cutting edge prices." },
};

/** Castellano Apparel Wholesale of El Paso, an apparel wholesaler: dresses, tops, jeans and basics to boutiques,
 * clothing stores and dress shops, shirts, belts and buckles to western wear stores, blanks to screen printers and
 * embroidery shops, workwear and scrubs to uniform shops, and tees, hoodies and caps to school spirit shops. */
const CLOTHING = ["DRS06", "TOP12", "JNS06", "LEG12", "CRD06", "TSH12", "BCP12"];
const WESTERN_WEAR = ["PSN06", "BLT12", "BKL12", "BND12", "JNS06", "BCP12", "SCK12"];
const PRINT_BLANKS = ["TSH12", "HDY06", "PLO12", "BCP12", "APR12"];
const UNIFORMS = ["WRK06", "SCR06", "APR12", "HIV12", "PLO12", "SCK12"];
const SPIRIT_WEAR = ["TSH12", "HDY06", "BCP12", "SCK12", "LEG12"];
export const APPAREL = {
  trade: "apparel", business: "Castellano Apparel Wholesale", owner: "Lorraine", city: "El Paso", phone: "915-555-0100",
  prefix: "MADE-UP-castellano-", seed: 20261351, address: "301 S Oregon St, El Paso, TX 79901",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["TSH12", "Blank tees, 12 ct", 4200, "BORDER KNIT MILLS"],
    ["HDY06", "Hoodies, 6 ct", 7800, "BORDER KNIT MILLS"],
    ["PLO12", "Polo shirts, 12 ct", 9600, "BORDER KNIT MILLS"],
    ["SCK12", "Crew socks, 12 pairs", 1800, "BORDER KNIT MILLS"],
    ["BCP12", "Ball caps, 12 ct", 4800, "BORDER KNIT MILLS"],
    ["DRS06", "Dresses, 6 ct", 10800, "LONE STAR FASHION HOUSE"],
    ["TOP12", "Knit tops, 12 ct", 7200, "LONE STAR FASHION HOUSE"],
    ["JNS06", "Jeans, 6 ct", 9000, "LONE STAR FASHION HOUSE"],
    ["LEG12", "Leggings, 12 ct", 4800, "LONE STAR FASHION HOUSE"],
    ["CRD06", "Cardigans, 6 ct", 6600, "LONE STAR FASHION HOUSE"],
    ["PSN06", "Pearl snap shirts, 6 ct", 9000, "RIO GRANDE WESTERN"],
    ["BLT12", "Leather belts, 12 ct", 7200, "RIO GRANDE WESTERN"],
    ["BKL12", "Belt buckles, 12 ct", 4200, "RIO GRANDE WESTERN"],
    ["BND12", "Bandanas, 12 ct", 1200, "RIO GRANDE WESTERN"],
    ["WRK06", "Work shirts, 6 ct", 8400, "BORDER KNIT MILLS"],
    ["SCR06", "Scrub sets, 6 ct", 7800, "BORDER KNIT MILLS"],
    ["APR12", "Bib aprons, 12 ct", 4200, "BORDER KNIT MILLS"],
    ["HIV12", "Hi-vis shirts, 12 ct", 6000, "BORDER KNIT MILLS"],
  ],
  // which goods each kind of customer buys: a dress shop never buys hi-vis shirts, a uniform shop never buys dresses
  lines: {
    "boutique": CLOTHING, "clothing store": CLOTHING, "dress shop": CLOTHING,
    "western wear store": WESTERN_WEAR,
    "screen printer": PRINT_BLANKS, "embroidery shop": PRINT_BLANKS,
    "uniform shop": UNIFORMS, "spirit shop": SPIRIT_WEAR,
  },
  cross: "LEG12", crossWord: "leggings", crossKinds: ["boutique", "clothing store", "dress shop"],
  drop: "SCK12",
  rebateSupplier: "LONE STAR FASHION HOUSE",
  planted: [
    { name: "Cielo Vista Boutique", no: "C-1001", kind: "boutique", gap: 9, size: 1600, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Closet", no: "C-1002", kind: "clothing store", gap: 7, size: 560, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Socorro Western Wear", no: "C-1003", kind: "western wear store", gap: 14, size: 1200, drive: 25, pay: 26, plant: "lost" },
    { name: "Kern Place Screen Print", no: "C-1004", kind: "screen printer", gap: 10, size: 850, drive: 15, pay: 19, plant: "won back" },
    { name: "Mission Valley Uniforms", no: "C-1005", kind: "uniform shop", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Five Points Dress Shop", no: "C-1006", kind: "dress shop", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Mesa Street Spirit Shop", no: "C-1007", kind: "spirit shop", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Northeast Embroidery Co", no: "C-1008", kind: "embroidery shop", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Fabens Gift Corner", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Anthony Flea Market Stall", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Montwood Boutique", "boutique"], ["Horizon City Clothing", "clothing store"], ["Upper Valley Dress Shop", "dress shop"],
    ["Ysleta Western Wear", "western wear store"], ["Canutillo Boutique", "boutique"], ["Lower Valley Screen Print", "screen printer"],
    ["Westside Clothing Co", "clothing store"], ["Sun City Uniforms", "uniform shop"], ["Eastlake Dress Shop", "dress shop"],
    ["Coronado Spirit Shop", "spirit shop"], ["Rim Road Boutique", "boutique"], ["Fort Bliss Embroidery", "embroidery shop"],
    ["Clint Clothing", "clothing store"], ["Alpine Western Wear", "western wear store"], ["San Elizario Boutique", "boutique"],
    ["Northgate Uniforms", "uniform shop"], ["Las Cruces Dress Shop", "dress shop"], ["Pebble Hills Print Co", "screen printer"],
    ["Tornillo Clothing", "clothing store"], ["Franklin Spirit Store", "spirit shop"], ["Vinton Boutique", "boutique"],
    ["Van Horn Western Store", "western wear store"], ["Transmountain Workwear", "uniform shop"], ["Sparks Boutique", "boutique"],
    ["Homestead Clothing", "clothing store"], ["Socorro ISD Spirit Shop", "spirit shop"], ["Dell City Dress Shop", "dress shop"],
    ["Marfa Western Wear", "western wear store"], ["Chaparral Screen Print", "screen printer"], ["Mission Trail Uniforms", "uniform shop"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Wholesale Showroom App", monthly_usd: 175, does: "boutique orders", statement: "SHOWROOM APP SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Kern Place Screen Print", move: "A win-back note to Kern Place Screen Print", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Kern Place Screen Print", move: "A second note to Kern Place Screen Print, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Montwood Boutique", move: "Offer Montwood Boutique the leggings its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Socorro Western Wear", move: "A win-back note to Socorro Western Wear", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Cielo Vista Boutique", move: "A reorder reminder to Cielo Vista Boutique", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Horizon City Clothing", move: "Reprice Horizon City Clothing to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "09:00", type: "Delivery", account: "Joe's Closet" },
    { date: "2026-12-02", time: "09:30", type: "Delivery", account: "Cielo Vista Boutique" },
    { date: "2026-12-03", time: "11:00", type: "Sales visit", account: "Montwood Boutique" },
  ],
  bookingNotes: { "Sales visit": "Bring the spring line samples." },
};

/** Ocampo Foods of Lockhart, a food maker: it roasts coffee, bakes kolaches, buns and bread, blends rubs and
 * seasonings, cooks sauces and candies pecans, and sells them to barbecue joints, smokehouses and meat markets, coffee
 * houses, taquerias, grocers, caterers, gift shops and office coffee rooms. */
const COFFEE_BAR = ["HSB05", "ESP05", "DCF05", "CBR24", "KOL48", "PDL48", "PRL24"];
const PIT = ["BRK05", "BUN96", "TXT12", "CHP05", "BBQ4G", "ITB48", "HOT12"];
const MEAT_COUNTER = ["BRK05", "FAJ05", "CHP05", "BBQ4G", "HOT12", "BUN96"];
const TAQ_LINE = ["FAJ05", "CHP05", "HOT12", "TCH06", "ITB48", "PDL48"];
const GROCER_SHELF = ["HSB05", "DCF05", "BRD12", "BRK05", "FAJ05", "BBQ4G", "HOT12", "TCH06", "PRL24", "PCN05"];
const GIFT_SHELF = ["PRL24", "PCN05", "HOT12", "BBQ4G", "BRK05", "HSB05"];
const BREAK_ROOM = ["HSB05", "DCF05", "ITB48", "KOL48", "PRL24"];
const CATER_LINE = ["BUN96", "BRD12", "KOL48", "BRK05", "FAJ05", "ITB48", "HSB05"];
export const FOODMAKERS = {
  trade: "foodmakers", business: "Ocampo Foods", owner: "Yolanda", city: "Lockhart", phone: "512-555-0140", is: "food maker",
  prefix: "MADE-UP-ocampo-", seed: 20261361, address: "200 S Main St, Lockhart, TX 78644",
  // [code, name, what it costs the maker in cents in 2025, the raw materials' supplier]
  products: [
    ["HSB05", "House blend coffee, 5 lb", 3400, "BAYOU GREEN COFFEE"],
    ["ESP05", "Espresso roast, 5 lb", 3800, "BAYOU GREEN COFFEE"],
    ["DCF05", "Decaf coffee, 5 lb", 3900, "BAYOU GREEN COFFEE"],
    ["CBR24", "Cold brew packs, 24 ct", 4200, "BAYOU GREEN COFFEE"],
    ["ITB48", "Iced tea bags, 1 gal, 48 ct", 1600, "BAYOU GREEN COFFEE"],
    ["KOL48", "Kolaches, 4 dozen", 2600, "CENTEX FLOUR MILLS"],
    ["BUN96", "Hamburger buns, 8 dozen", 2200, "CENTEX FLOUR MILLS"],
    ["BRD12", "Sandwich bread, 12 loaves", 2400, "CENTEX FLOUR MILLS"],
    ["PDL48", "Pan dulce, 4 dozen", 2300, "CENTEX FLOUR MILLS"],
    ["TXT12", "Texas toast, 12 loaves", 2600, "CENTEX FLOUR MILLS"],
    ["TCH06", "Tortilla chips, 6 bags", 2100, "CENTEX FLOUR MILLS"],
    ["BRK05", "Brisket rub, 5 lb", 2800, "LAREDO SPICE IMPORTS"],
    ["FAJ05", "Fajita seasoning, 5 lb", 2400, "LAREDO SPICE IMPORTS"],
    ["CHP05", "Chili powder, 5 lb", 2200, "LAREDO SPICE IMPORTS"],
    ["BBQ4G", "BBQ sauce, 1 gal, 4 ct", 3000, "WINTER GARDEN PRODUCE"],
    ["HOT12", "Hot sauce, 12 bottles", 1800, "WINTER GARDEN PRODUCE"],
    ["PRL24", "Pecan pralines, 24 ct", 2400, "SAN SABA PECAN CO"],
    ["PCN05", "Spiced pecans, 5 lb", 3600, "SAN SABA PECAN CO"],
  ],
  // which goods each kind of customer buys: a coffee house never buys brisket rub, a smokehouse never buys espresso
  lines: {
    "coffee house": COFFEE_BAR,
    "barbecue joint": PIT, "smokehouse": PIT, "meat market": MEAT_COUNTER,
    "taqueria": TAQ_LINE, "grocery store": GROCER_SHELF, "gift shop": GIFT_SHELF,
    "office": BREAK_ROOM, "caterer": CATER_LINE,
  },
  cross: "BRK05", crossWord: "brisket rub", crossKinds: ["barbecue joint", "smokehouse", "meat market"],
  drop: "HOT12",
  rebateSupplier: "BAYOU GREEN COFFEE",
  planted: [
    { name: "Luling Smokehouse", no: "C-1001", kind: "smokehouse", gap: 9, size: 1500, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Barbecue", no: "C-1002", kind: "barbecue joint", gap: 7, size: 560, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Bastrop Coffee House", no: "C-1003", kind: "coffee house", gap: 14, size: 1200, drive: 25, pay: 26, plant: "lost" },
    { name: "Smithville Caterers", no: "C-1004", kind: "caterer", gap: 10, size: 850, drive: 15, pay: 19, plant: "won back" },
    { name: "Gonzales Meat Market", no: "C-1005", kind: "meat market", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Giddings Grocery", no: "C-1006", kind: "grocery store", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "La Grange Gift Shop", no: "C-1007", kind: "gift shop", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Elgin Taqueria", no: "C-1008", kind: "taqueria", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Waelder Corner Store", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Nixon Country Store", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Lockhart Barbecue Co", "barbecue joint"], ["Lockhart Square Coffee", "coffee house"], ["Flatonia Smokehouse", "smokehouse"],
    ["Luling Grocery", "grocery store"], ["Schulenburg Meat Market", "meat market"], ["Lockhart Taqueria", "taqueria"],
    ["Yoakum BBQ", "barbecue joint"], ["Bastrop Main Street Coffee", "coffee house"], ["Luling Catering Co", "caterer"],
    ["Hallettsville Smokehouse", "smokehouse"], ["Gonzales Gift Shop", "gift shop"], ["McDade Meat Market", "meat market"],
    ["Luling Taqueria", "taqueria"], ["Paige Barbecue", "barbecue joint"], ["Bastrop Insurance Office", "office"],
    ["Smithville Coffee House", "coffee house"], ["Rosanky Smokehouse", "smokehouse"], ["Stockdale Grocery", "grocery store"],
    ["Maxwell Meat Market", "meat market"], ["Bastrop Taqueria", "taqueria"], ["Elgin Caterers", "caterer"],
    ["Red Rock Barbecue", "barbecue joint"], ["Elgin Depot Coffee", "coffee house"], ["Schulenburg Gift Shop", "gift shop"],
    ["Gonzales Taqueria", "taqueria"], ["Harwood Market", "grocery store"], ["Lockhart Title Office", "office"],
    ["La Grange Coffee House", "coffee house"], ["Giddings Catering", "caterer"], ["Prairie Lea Taqueria", "taqueria"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Standing Order App", monthly_usd: 145, does: "standing orders", statement: "STANDING ORDER APP SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Smithville Caterers", move: "A win-back note to Smithville Caterers", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Smithville Caterers", move: "A second note to Smithville Caterers, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Lockhart Barbecue Co", move: "Offer Lockhart Barbecue Co the brisket rub its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Bastrop Coffee House", move: "A win-back note to Bastrop Coffee House", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Luling Smokehouse", move: "A reorder reminder to Luling Smokehouse", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 1900 },
    { sealed: "2026-11-09", account: "Luling Grocery", move: "Reprice Luling Grocery to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "06:00", type: "Delivery", account: "Joe's Barbecue" },
    { date: "2026-12-02", time: "06:30", type: "Delivery", account: "Luling Smokehouse" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Lockhart Barbecue Co" },
  ],
  bookingNotes: { "Sales visit": "Bring the new rub samples." },
};

/** Whitfield Office Products of Wichita Falls, an office supplier: paper, folders, toner and shredder bags to law
 * firms, accountants and insurance agencies, labels and toner to dental offices, color toner and ink to churches,
 * schools and real estate offices, and folders and binders to title companies. */
const LAW_DESK = ["CPY10", "LGP12", "FLD10", "ENV50", "TNB01", "BDR06", "SHB10", "PEN12"];
const TAX_DESK = ["CPY10", "FLD10", "ENV50", "TNB01", "CAL12", "SHB10", "STN12", "HLT12"];
const AGENCY_DESK = ["CPY10", "FLD10", "ENV50", "TNB01", "LBL30", "SHB10", "STN12", "PEN12"];
const FRONT_DESK = ["CPY10", "FLD10", "LBL30", "TNB01", "STN12", "PEN12", "KCP96"];
const CHURCH_OFFICE = ["CPY10", "ENV50", "TNC04", "INK04", "STN12", "PEN12", "KCP96", "LBL30"];
const CAMPUS = ["CPY10", "TNC04", "INK04", "DRM01", "STP05", "HLT12", "PEN12", "CLP10"];
const AGENT_DESK = ["CPY10", "TNC04", "ENV50", "LBL30", "PEN12", "STN12", "KCP96"];
const CLOSING_DESK = ["CPY10", "FLD10", "ENV50", "TNB01", "BDR06", "STP05", "CLP10"];
export const OFFICE = {
  trade: "office", business: "Whitfield Office Products", owner: "Doreen", city: "Wichita Falls", phone: "940-555-0170", is: "office supplier",
  prefix: "MADE-UP-whitfield-", seed: 20261386, address: "800 Scott Ave, Wichita Falls, TX 76301",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["CPY10", "Copy paper, 10 reams", 4200, "EAST TEXAS PAPER CO"],
    ["LGP12", "Legal pads, 12 ct", 1400, "EAST TEXAS PAPER CO"],
    ["FLD10", "File folders, 100 ct", 1500, "EAST TEXAS PAPER CO"],
    ["ENV50", "Envelopes, 500 ct", 2200, "EAST TEXAS PAPER CO"],
    ["STN12", "Sticky notes, 12 pads", 900, "EAST TEXAS PAPER CO"],
    ["LBL30", "Mailing labels, 3,000 ct", 2400, "EAST TEXAS PAPER CO"],
    ["CAL12", "Calculator rolls, 12 ct", 1300, "EAST TEXAS PAPER CO"],
    ["TNB01", "Black toner cartridge", 8600, "METROPLEX IMAGING SUPPLY"],
    ["TNC04", "Color toner, 4 ct", 24000, "METROPLEX IMAGING SUPPLY"],
    ["INK04", "Ink cartridges, 4 ct", 4800, "METROPLEX IMAGING SUPPLY"],
    ["DRM01", "Drum unit", 9800, "METROPLEX IMAGING SUPPLY"],
    ["PEN12", "Ballpoint pens, 12 ct", 600, "GALVESTON BAY STATIONERS"],
    ["BDR06", "Binders, 2 in, 6 ct", 2100, "GALVESTON BAY STATIONERS"],
    ["STP05", "Staples, 5,000 ct", 500, "GALVESTON BAY STATIONERS"],
    ["HLT12", "Highlighters, 12 ct", 800, "GALVESTON BAY STATIONERS"],
    ["CLP10", "Paper clips, 10 boxes", 500, "GALVESTON BAY STATIONERS"],
    ["SHB10", "Shredder bags, 100 ct", 3200, "GALVESTON BAY STATIONERS"],
    ["KCP96", "Coffee pods, 96 ct", 4400, "GALVESTON BAY STATIONERS"],
  ],
  // which goods each kind of customer buys: a church never buys calculator rolls, a law firm never buys a drum unit
  lines: {
    "law firm": LAW_DESK, "accounting firm": TAX_DESK, "insurance agency": AGENCY_DESK,
    "dental office": FRONT_DESK, "church": CHURCH_OFFICE, "school": CAMPUS,
    "real estate office": AGENT_DESK, "title company": CLOSING_DESK,
  },
  cross: "SHB10", crossWord: "shredder bags", crossKinds: ["law firm", "accounting firm", "insurance agency"],
  drop: "PEN12",
  rebateSupplier: "METROPLEX IMAGING SUPPLY",
  planted: [
    { name: "Electra Law Office", no: "C-1001", kind: "law firm", gap: 9, size: 900, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Tax Service", no: "C-1002", kind: "accounting firm", gap: 7, size: 260, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Vernon ISD Admin", no: "C-1003", kind: "school", gap: 14, size: 1200, drive: 25, pay: 26, plant: "lost" },
    { name: "Graham Title Co", no: "C-1004", kind: "title company", gap: 10, size: 600, drive: 15, pay: 19, plant: "won back" },
    { name: "Saint Jo Dental Office", no: "C-1005", kind: "dental office", gap: 7, size: 430, drive: 20, pay: 22, plant: "old prices" },
    { name: "Seymour Community Church", no: "C-1006", kind: "church", gap: 7, size: 420, drive: 14, pay: 20, plant: "old prices" },
    { name: "Henrietta Realty", no: "C-1007", kind: "real estate office", gap: 7, size: 450, drive: 22, pay: 25, plant: "old prices" },
    { name: "Archer City Insurance Agency", no: "C-1008", kind: "insurance agency", gap: 8, size: 580, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Quanah Barber Shop", no: "C-1009", kind: "small shop", gap: 7, size: 34, drive: 40, pay: 18, plant: "small drop" },
    { name: "Childress Nail Salon", no: "C-1010", kind: "small shop", gap: 7, size: 38, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Wichita Falls Law Group", "law firm"], ["Burkburnett CPA", "accounting firm"], ["Iowa Park Insurance Agency", "insurance agency"],
    ["Burkburnett Dental", "dental office"], ["Holliday Community Church", "church"], ["Burkburnett ISD", "school"],
    ["Kemp Street Law Firm", "law firm"], ["Parker Square CPA", "accounting firm"], ["Sikes Lake Insurance", "insurance agency"],
    ["Wichita Falls Realty", "real estate office"], ["Wichita County Title", "title company"], ["Kell Boulevard Dental", "dental office"],
    ["Graham Law Office", "law firm"], ["Saint Jo Tax & Bookkeeping", "accounting firm"], ["Vernon Insurance Agency", "insurance agency"],
    ["Lake Wichita Church", "church"], ["Iowa Park ISD", "school"], ["Vernon Real Estate", "real estate office"],
    ["Henrietta Law Office", "law firm"], ["Iowa Park Dental", "dental office"], ["Clay County Title", "title company"],
    ["Olney Community Church", "church"], ["Holliday ISD", "school"], ["Electra Realty", "real estate office"],
    ["Nocona Dental Office", "dental office"], ["Windthorst Church", "church"], ["City View ISD", "school"],
    ["Graham Realty", "real estate office"], ["Young County Title", "title company"], ["Seymour CPA", "accounting firm"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Supply Reorder Portal", monthly_usd: 165, does: "supply reorders", statement: "SUPPLY REORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Graham Title Co", move: "A win-back note to Graham Title Co", low_usd: 1200, high_usd: 2400, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Graham Title Co", move: "A second note to Graham Title Co, with its usual order attached", low_usd: 1200, high_usd: 2400, outcome: "landed", made_usd: 1740 },
    { sealed: "2026-10-14", account: "Burkburnett CPA", move: "Offer Burkburnett CPA the shredder bags its neighbours buy", low_usd: 150, high_usd: 400, outcome: "landed", made_usd: 280 },
    { sealed: "2026-10-27", account: "Vernon ISD Admin", move: "A win-back note to Vernon ISD Admin", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Electra Law Office", move: "A reorder reminder to Electra Law Office", low_usd: 700, high_usd: 1100, outcome: "landed", made_usd: 880 },
    { sealed: "2026-11-09", account: "Wichita Falls Realty", move: "Reprice Wichita Falls Realty to current cost", low_usd: 40, high_usd: 100, outcome: "landed", made_usd: 64 },
  ],
  bookings: [
    { date: "2026-12-01", time: "09:00", type: "Delivery", account: "Joe's Tax Service" },
    { date: "2026-12-02", time: "09:30", type: "Delivery", account: "Electra Law Office" },
    { date: "2026-12-03", time: "11:00", type: "Sales visit", account: "Burkburnett CPA" },
  ],
  bookingNotes: { "Sales visit": "Bring the new toner price sheet." },
};

/** Vogel Beverage Co of Fredericksburg, a beer, wine and spirits distributor: kegs, cans, spirits and mixers to bars,
 * icehouses and dance halls, wine and spirits to liquor stores, cans and box wine to corner stores and grocers, wine and
 * margarita mix to restaurants, wine and kegs to event venues, and cans and spirits to golf clubs. */
const TAP_ROOM = ["LGK01", "IPK01", "LGR24", "SLT24", "VOD06", "WHS06", "TEQ06", "MRG04", "TNC24", "LIM12"];
const PACKAGE_STORE = ["CAB12", "CHD12", "ROS12", "SPK12", "VOD06", "WHS06", "TEQ06", "RUM06", "BIB03"];
const CORNER_COOLER = ["LGR24", "IPA24", "SLT24", "WHT24", "BIB03"];
const GROCER_AISLE = ["LGR24", "IPA24", "WHT24", "SLT24", "CAB12", "CHD12", "ROS12", "BIB03"];
const DINING_ROOM = ["LGR24", "IPA24", "CAB12", "CHD12", "ROS12", "MRG04", "TEQ06", "LIM12"];
const VENUE_BAR = ["SPK12", "CAB12", "CHD12", "ROS12", "LGK01", "VOD06", "TNC24"];
const CLUBHOUSE = ["LGR24", "SLT24", "WHS06", "VOD06", "TNC24", "LIM12"];
export const BEVERAGE = {
  trade: "beverage", business: "Vogel Beverage Co", owner: "Marlene", city: "Fredericksburg", phone: "830-555-0100", is: "beer, wine and spirits distributor",
  prefix: "MADE-UP-vogel-", seed: 20261398, address: "300 E Main St, Fredericksburg, TX 78624",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["LGR24", "Lager, 24 cans", 2200, "GUADALUPE RIVER BREWING"],
    ["IPA24", "IPA, 24 cans", 2600, "GUADALUPE RIVER BREWING"],
    ["WHT24", "Wheat beer, 24 cans", 2400, "GUADALUPE RIVER BREWING"],
    ["LGK01", "Lager keg, 1/2 bbl", 14500, "GUADALUPE RIVER BREWING"],
    ["IPK01", "IPA keg, 1/2 bbl", 17500, "GUADALUPE RIVER BREWING"],
    ["SLT24", "Hard seltzer, 24 cans", 2500, "GUADALUPE RIVER BREWING"],
    ["CAB12", "Cabernet, 12 bottles", 9600, "BLANCO RIVER CELLARS"],
    ["CHD12", "Chardonnay, 12 bottles", 8400, "BLANCO RIVER CELLARS"],
    ["ROS12", "Rose, 12 bottles", 7800, "BLANCO RIVER CELLARS"],
    ["SPK12", "Sparkling wine, 12 bottles", 9000, "BLANCO RIVER CELLARS"],
    ["BIB03", "Box wine, 3 L, 4 ct", 4400, "BLANCO RIVER CELLARS"],
    ["VOD06", "Vodka, 1.75 L, 6 ct", 9000, "HILL COUNTRY DISTILLING"],
    ["WHS06", "Whiskey, 750 ml, 6 ct", 12600, "HILL COUNTRY DISTILLING"],
    ["TEQ06", "Tequila, 750 ml, 6 ct", 11400, "HILL COUNTRY DISTILLING"],
    ["RUM06", "Rum, 750 ml, 6 ct", 7800, "HILL COUNTRY DISTILLING"],
    ["MRG04", "Margarita mix, 1 gal, 4 ct", 2400, "CENTRAL TEXAS MIXERS"],
    ["TNC24", "Tonic water, 24 ct", 1600, "CENTRAL TEXAS MIXERS"],
    ["LIM12", "Lime juice, 1 L, 12 ct", 3000, "CENTRAL TEXAS MIXERS"],
  ],
  // which goods each kind of customer buys: a corner store never buys kegs, a golf club never buys box wine
  lines: {
    "bar": TAP_ROOM, "icehouse": TAP_ROOM, "dance hall": TAP_ROOM,
    "liquor store": PACKAGE_STORE, "corner store": CORNER_COOLER, "grocery store": GROCER_AISLE,
    "restaurant": DINING_ROOM, "event venue": VENUE_BAR, "golf club": CLUBHOUSE,
  },
  cross: "SLT24", crossWord: "hard seltzer", crossKinds: ["bar", "icehouse", "dance hall"],
  drop: "TNC24",
  rebateSupplier: "GUADALUPE RIVER BREWING",
  planted: [
    { name: "Kerrville Dance Hall", no: "C-1001", kind: "dance hall", gap: 9, size: 1500, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Icehouse", no: "C-1002", kind: "icehouse", gap: 7, size: 620, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Boerne Package Store", no: "C-1003", kind: "liquor store", gap: 14, size: 1400, drive: 25, pay: 26, plant: "lost" },
    { name: "Johnson City Grill", no: "C-1004", kind: "restaurant", gap: 10, size: 800, drive: 15, pay: 19, plant: "won back" },
    { name: "Ingram Grocery", no: "C-1005", kind: "grocery store", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Willow City Corner Store", no: "C-1006", kind: "corner store", gap: 7, size: 520, drive: 14, pay: 20, plant: "old prices" },
    { name: "Stonewall Wedding Barn", no: "C-1007", kind: "event venue", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Marble Falls Golf Club", no: "C-1008", kind: "golf club", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Mason Bait & Tackle", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Harper Feed Store", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Fredericksburg Icehouse", "icehouse"], ["Kerrville Package Store", "liquor store"], ["Main Street Taproom", "bar"],
    ["Doss Corner Store", "corner store"], ["Comfort Grill", "restaurant"], ["Luckett Dance Hall", "dance hall"],
    ["Center Point Icehouse", "icehouse"], ["Llano Grocery", "grocery store"], ["Hill Country Event Barn", "event venue"],
    ["Kerrville Golf Club", "golf club"], ["Sisterdale Bar", "bar"], ["Burnet Package Store", "liquor store"],
    ["Wimberley Icehouse", "icehouse"], ["Hye Corner Store", "corner store"], ["Fredericksburg Biergarten", "restaurant"],
    ["Pipe Creek Dance Hall", "dance hall"], ["Bandera Grocery", "grocery store"], ["Blanco Event Center", "event venue"],
    ["Medina Lake Bar", "bar"], ["Marble Falls Package Store", "liquor store"], ["Kendalia Icehouse", "icehouse"],
    ["Boerne Steakhouse", "restaurant"], ["Tarpley Corner Store", "corner store"], ["Fredericksburg Golf Club", "golf club"],
    ["Cherry Spring Dance Hall", "dance hall"], ["Kerrville Grocery", "grocery store"], ["Albert Icehouse", "icehouse"],
    ["Llano Package Store", "liquor store"], ["Johnson City Event Hall", "event venue"], ["Burnet Steakhouse", "restaurant"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Route Ordering App", monthly_usd: 210, does: "route orders", statement: "ROUTE ORDERING APP SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Johnson City Grill", move: "A win-back note to Johnson City Grill", low_usd: 1500, high_usd: 3000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Johnson City Grill", move: "A second note to Johnson City Grill, with its usual order attached", low_usd: 1500, high_usd: 3000, outcome: "landed", made_usd: 2160 },
    { sealed: "2026-10-14", account: "Fredericksburg Icehouse", move: "Offer Fredericksburg Icehouse the hard seltzer its neighbours buy", low_usd: 200, high_usd: 600, outcome: "landed", made_usd: 420 },
    { sealed: "2026-10-27", account: "Boerne Package Store", move: "A win-back note to Boerne Package Store", low_usd: 1200, high_usd: 2900, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Kerrville Dance Hall", move: "A reorder reminder to Kerrville Dance Hall", low_usd: 1300, high_usd: 1700, outcome: "landed", made_usd: 1480 },
    { sealed: "2026-11-09", account: "Kerrville Package Store", move: "Reprice Kerrville Package Store to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "10:00", type: "Delivery", account: "Joe's Icehouse" },
    { date: "2026-12-02", time: "10:30", type: "Delivery", account: "Kerrville Dance Hall" },
    { date: "2026-12-03", time: "14:00", type: "Sales visit", account: "Fredericksburg Icehouse" },
  ],
  bookingNotes: { "Sales visit": "Bring the new seltzer flavors." },
};

/** Rasmussen Valve & Fitting of Victoria, a valve and fitting maker: valves, flanges, studs, gaskets and repair kits
 * to pipeline, saltwater disposal and pressure pumping companies, needle and plug valves, hammer unions and nipples to
 * well service and pump companies, butterfly and gate valves to water utilities, and its whole range to plants,
 * refineries and supply houses. */
const MIDSTREAM_LINE = ["BLV04", "GTV02", "CKV02", "WNF04", "STB50", "HXN99", "FLG25", "VRK05", "HMU04"];
const WELLSITE_LINE = ["NDV10", "PLV04", "HMU04", "NPL25", "UNI10", "SWG10", "CKV02"];
const WATER_LINE = ["BFV02", "GTV02", "CKV02", "FLG25", "STB50", "HXN99", "ANB25"];
const PLANT_LINE = ["BLV04", "NDV10", "WNF04", "ELB10", "STB50", "HXN99", "FLG25", "VRK05"];
const SUPPLY_LINE = ["BLV04", "NDV10", "NPL25", "UNI10", "ELB10", "UBT25", "ANB25", "SWG10"];
export const VALVEMAKERS = {
  trade: "valves", business: "Rasmussen Valve & Fitting", owner: "Ingrid", city: "Victoria", phone: "361-555-0150", is: "valve and fitting maker",
  prefix: "MADE-UP-rasmussen-", seed: 20261401, address: "1500 E Rio Grande St, Victoria, TX 77901",
  // [code, name, what it costs the maker in cents in 2025, the raw materials' supplier]
  products: [
    ["BLV04", "Ball valves, 2 in, 4 ct", 18400, "GULF COAST CASTINGS"],
    ["GTV02", "Gate valves, 4 in, 2 ct", 52000, "GULF COAST CASTINGS"],
    ["CKV02", "Check valves, 3 in, 2 ct", 28000, "GULF COAST CASTINGS"],
    ["BFV02", "Butterfly valves, 6 in, 2 ct", 36000, "GULF COAST CASTINGS"],
    ["NDV10", "Needle valves, 1/2 in, 10 ct", 9800, "GULF COAST CASTINGS"],
    ["PLV04", "Plug valves, 2 in, 4 ct", 48000, "GULF COAST CASTINGS"],
    ["VRK05", "Valve repair kits, 5 ct", 7200, "GULF COAST CASTINGS"],
    ["WNF04", "Weld neck flanges, 4 in, 4 ct", 12800, "GUADALUPE FORGE"],
    ["ELB10", "Elbows, 2 in, 10 ct", 6400, "GUADALUPE FORGE"],
    ["NPL25", "Pipe nipples, 1 in, 25 ct", 5200, "GUADALUPE FORGE"],
    ["UNI10", "Unions, 1 in, 10 ct", 5600, "GUADALUPE FORGE"],
    ["SWG10", "Swage nipples, 2 in, 10 ct", 7800, "GUADALUPE FORGE"],
    ["HMU04", "Hammer unions, 2 in, 4 ct", 11600, "GUADALUPE FORGE"],
    ["STB50", "Stud bolts, 7/8 in, 50 ct", 8200, "VICTORIA BAR & WIRE"],
    ["HXN99", "Hex nuts, 7/8 in, 100 ct", 4600, "VICTORIA BAR & WIRE"],
    ["FLG25", "Flange gaskets, 4 in, 25 ct", 6800, "VICTORIA BAR & WIRE"],
    ["UBT25", "U-bolts, 2 in, 25 ct", 3900, "VICTORIA BAR & WIRE"],
    ["ANB25", "Anchor bolts, 3/4 in, 25 ct", 5400, "VICTORIA BAR & WIRE"],
  ],
  // which goods each kind of customer buys: a water utility never buys hammer unions, a well service never buys butterfly valves
  lines: {
    "pipeline company": MIDSTREAM_LINE, "saltwater disposal company": MIDSTREAM_LINE, "pressure pumping company": MIDSTREAM_LINE,
    "oilfield service company": WELLSITE_LINE, "well servicing company": WELLSITE_LINE, "pump company": WELLSITE_LINE,
    "water utility": WATER_LINE, "chemical plant": PLANT_LINE, "refinery": PLANT_LINE, "supply house": SUPPLY_LINE,
  },
  cross: "VRK05", crossWord: "valve repair kits", crossKinds: ["pipeline company", "saltwater disposal company", "pressure pumping company"],
  drop: "UBT25",
  rebateSupplier: "GULF COAST CASTINGS",
  planted: [
    { name: "Karnes City Pipeline Co", no: "C-1001", kind: "pipeline company", gap: 9, size: 2400, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Saltwater Disposal", no: "C-1002", kind: "saltwater disposal company", gap: 7, size: 900, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Cuero Well Service", no: "C-1003", kind: "well servicing company", gap: 14, size: 1600, drive: 25, pay: 26, plant: "lost" },
    { name: "Goliad Pressure Pumping", no: "C-1004", kind: "pressure pumping company", gap: 10, size: 1300, drive: 15, pay: 19, plant: "won back" },
    { name: "Calhoun County Water Utility", no: "C-1005", kind: "water utility", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Point Comfort Chemical Plant", no: "C-1006", kind: "chemical plant", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Refugio Pipe Supply", no: "C-1007", kind: "supply house", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Kenedy Oilfield Services", no: "C-1008", kind: "oilfield service company", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Fannin Welding Shop", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Inez Ranch Supply", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Victoria Pipeline Co", "pipeline company"], ["Karnes City Well Service", "well servicing company"], ["Victoria Water Utility", "water utility"],
    ["Runge Saltwater Disposal", "saltwater disposal company"], ["Victoria Chemical Plant", "chemical plant"], ["Victoria Supply House", "supply house"],
    ["Nordheim Pressure Pumping", "pressure pumping company"], ["Runge Oilfield Services", "oilfield service company"], ["Edna Water Utility", "water utility"],
    ["Three Rivers Pipeline", "pipeline company"], ["Cuero Pump Company", "pump company"], ["Cuero Supply House", "supply house"],
    ["Beeville SWD", "saltwater disposal company"], ["Coastal Bend Refinery", "refinery"], ["Refugio Water Utility", "water utility"],
    ["George West Pipeline", "pipeline company"], ["Beeville Well Service", "well servicing company"], ["Beeville Pipe & Supply", "supply house"],
    ["Yorktown Saltwater Disposal", "saltwater disposal company"], ["Bloomington Chemical Plant", "chemical plant"], ["Woodsboro Supply", "supply house"],
    ["Kenedy Frac Services", "pressure pumping company"], ["Ganado Oilfield Services", "oilfield service company"], ["Bloomington Water Utility", "water utility"],
    ["Edna Pipeline Co", "pipeline company"], ["Goliad Pump Co", "pump company"], ["Inez Supply House", "supply house"],
    ["Three Rivers Refinery", "refinery"], ["Calhoun Chemical Works", "chemical plant"], ["Yorktown Supply", "supply house"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Distributor Order Portal", monthly_usd: 240, does: "distributor orders", statement: "DISTRIBUTOR ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Goliad Pressure Pumping", move: "A win-back note to Goliad Pressure Pumping", low_usd: 2000, high_usd: 4000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Goliad Pressure Pumping", move: "A second note to Goliad Pressure Pumping, with its usual order attached", low_usd: 2000, high_usd: 4000, outcome: "landed", made_usd: 2900 },
    { sealed: "2026-10-14", account: "Victoria Pipeline Co", move: "Offer Victoria Pipeline Co the valve repair kits its neighbours buy", low_usd: 300, high_usd: 800, outcome: "landed", made_usd: 560 },
    { sealed: "2026-10-27", account: "Cuero Well Service", move: "A win-back note to Cuero Well Service", low_usd: 1500, high_usd: 3400, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Karnes City Pipeline Co", move: "A reorder reminder to Karnes City Pipeline Co", low_usd: 2000, high_usd: 2800, outcome: "landed", made_usd: 2400 },
    { sealed: "2026-11-09", account: "Victoria Supply House", move: "Reprice Victoria Supply House to current cost", low_usd: 80, high_usd: 180, outcome: "landed", made_usd: 120 },
  ],
  bookings: [
    { date: "2026-12-01", time: "07:00", type: "Delivery", account: "Joe's Saltwater Disposal" },
    { date: "2026-12-02", time: "07:30", type: "Delivery", account: "Karnes City Pipeline Co" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Victoria Pipeline Co" },
  ],
  bookingNotes: { "Sales visit": "Bring the new valve spec sheets." },
};

/** Lindgren Appliance Supply of Amarillo, an appliance and parts supplier: ranges, refrigerators, dishwashers and
 * make-ready parts to apartment communities and property managers, kitchen packages to builders and remodelers, parts
 * to repair shops, appliances to stores, and washers, dryers and parts to laundromats. */
const UNIT_TURN = ["RNG01", "REF01", "DSW01", "RHD01", "DPN10", "CBR04", "BKE05", "WFL06", "DGS05"];
const KITCHEN_PACKAGE = ["RNG01", "REF01", "DSW01", "MCW01", "RHD01", "DVK06"];
const REPAIR_BENCH = ["DRB10", "IGN05", "BKE05", "DGS05", "DPM05", "ICM05", "WFL06", "FHS10"];
const SALES_FLOOR = ["RNG01", "REF01", "DSW01", "MCW01", "WSH01", "DRY01", "FHS10", "DVK06"];
const WASH_HOUSE = ["WSH01", "DRY01", "DRB10", "DPM05", "FHS10", "DVK06"];
export const APPLIANCEPARTS = {
  trade: "appliances", business: "Lindgren Appliance Supply", owner: "Bonnie", city: "Amarillo", phone: "806-555-0160", is: "appliance and parts supplier",
  prefix: "MADE-UP-lindgren-", seed: 20261413, address: "700 S Polk St, Amarillo, TX 79101",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["RNG01", "Electric ranges, 30 in", 42000, "PRAIRIE APPLIANCE WORKS"],
    ["REF01", "Top-freezer refrigerators", 52000, "PRAIRIE APPLIANCE WORKS"],
    ["DSW01", "Dishwashers, 24 in", 31000, "PRAIRIE APPLIANCE WORKS"],
    ["MCW01", "Over-range microwaves", 18000, "PRAIRIE APPLIANCE WORKS"],
    ["WSH01", "Top-load washers", 46000, "PRAIRIE APPLIANCE WORKS"],
    ["DRY01", "Electric dryers", 41000, "PRAIRIE APPLIANCE WORKS"],
    ["RHD01", "Range hoods, 30 in", 8900, "PRAIRIE APPLIANCE WORKS"],
    ["WFL06", "Fridge water filters, 6 ct", 9000, "GULF STATES APPLIANCE PARTS"],
    ["DRB10", "Dryer belts, 10 ct", 4500, "GULF STATES APPLIANCE PARTS"],
    ["IGN05", "Oven igniters, 5 ct", 6000, "GULF STATES APPLIANCE PARTS"],
    ["BKE05", "Bake elements, 5 ct", 5500, "GULF STATES APPLIANCE PARTS"],
    ["DGS05", "Fridge door gaskets, 5 ct", 7500, "GULF STATES APPLIANCE PARTS"],
    ["DPM05", "Drain pumps, 5 ct", 8000, "GULF STATES APPLIANCE PARTS"],
    ["CBR04", "Coil burners, 8 in, 4 ct", 4800, "GULF STATES APPLIANCE PARTS"],
    ["DPN10", "Drip pans, 10 ct", 1800, "GULF STATES APPLIANCE PARTS"],
    ["DVK06", "Dryer vent kits, 6 ct", 4200, "GULF STATES APPLIANCE PARTS"],
    ["FHS10", "Washer fill hoses, 10 pair", 3800, "GULF STATES APPLIANCE PARTS"],
    ["ICM05", "Ice makers, 5 ct", 11000, "GULF STATES APPLIANCE PARTS"],
  ],
  // which goods each kind of customer buys: a laundromat never buys ranges, a builder never buys drain pumps
  lines: {
    "apartment community": UNIT_TURN, "property manager": UNIT_TURN, "student housing": UNIT_TURN,
    "home builder": KITCHEN_PACKAGE, "remodeler": KITCHEN_PACKAGE,
    "appliance repair shop": REPAIR_BENCH, "appliance store": SALES_FLOOR, "laundromat": WASH_HOUSE,
  },
  cross: "DPN10", crossWord: "drip pans", crossKinds: ["apartment community", "property manager", "student housing"],
  drop: "DRB10",
  rebateSupplier: "PRAIRIE APPLIANCE WORKS",
  planted: [
    { name: "Soncy Road Apartments", no: "C-1001", kind: "apartment community", gap: 9, size: 2100, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Rent Houses", no: "C-1002", kind: "property manager", gap: 7, size: 520, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Pampa Appliance Repair", no: "C-1003", kind: "appliance repair shop", gap: 14, size: 900, drive: 25, pay: 26, plant: "lost" },
    { name: "Hereford Home Builders", no: "C-1004", kind: "home builder", gap: 10, size: 1800, drive: 15, pay: 19, plant: "won back" },
    { name: "Borger Appliance Store", no: "C-1005", kind: "appliance store", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Dumas Laundromat", no: "C-1006", kind: "laundromat", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Bell Street Student Housing", no: "C-1007", kind: "student housing", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Dalhart Remodeling", no: "C-1008", kind: "remodeler", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Vega Fix-It Shop", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Claude Repair Counter", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Amarillo Apartments", "apartment community"], ["Amarillo Appliance Repair", "appliance repair shop"], ["Amarillo Home Builders", "home builder"],
    ["Wolflin Rentals", "property manager"], ["Amarillo Appliance Center", "appliance store"], ["Amarillo Coin Laundry", "laundromat"],
    ["Westgate Apartments", "apartment community"], ["Hereford Appliance Service", "appliance repair shop"], ["Pampa Builders", "home builder"],
    ["Amarillo Property Management", "property manager"], ["Pampa Appliances", "appliance store"], ["Georgia Street Laundromat", "laundromat"],
    ["Hereford Apartments", "apartment community"], ["Borger Appliance Repair", "appliance repair shop"], ["Wolflin Remodeling", "remodeler"],
    ["Panhandle Rentals", "property manager"], ["Hereford Appliance Store", "appliance store"], ["Borger Wash House", "laundromat"],
    ["Dumas Apartments", "apartment community"], ["Dumas Appliance Repair", "appliance repair shop"], ["Borger Homes", "home builder"],
    ["Pampa Property Co", "property manager"], ["Perryton Appliance Mart", "appliance store"], ["Dalhart Laundromat", "laundromat"],
    ["Sixth Street Student Housing", "student housing"], ["Perryton Appliance Repair", "appliance repair shop"], ["Amarillo Kitchen Remodel", "remodeler"],
    ["Tulia Furniture & Appliance", "appliance store"], ["Friona Builders", "home builder"], ["Spearman Laundromat", "laundromat"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Parts Lookup Portal", monthly_usd: 185, does: "parts orders", statement: "PARTS LOOKUP PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Hereford Home Builders", move: "A win-back note to Hereford Home Builders", low_usd: 2500, high_usd: 5000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Hereford Home Builders", move: "A second note to Hereford Home Builders, with its usual order attached", low_usd: 2500, high_usd: 5000, outcome: "landed", made_usd: 3600 },
    { sealed: "2026-10-14", account: "Amarillo Apartments", move: "Offer Amarillo Apartments the drip pans its neighbours buy", low_usd: 100, high_usd: 300, outcome: "landed", made_usd: 180 },
    { sealed: "2026-10-27", account: "Pampa Appliance Repair", move: "A win-back note to Pampa Appliance Repair", low_usd: 1000, high_usd: 2400, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Soncy Road Apartments", move: "A reorder reminder to Soncy Road Apartments", low_usd: 1800, high_usd: 2400, outcome: "landed", made_usd: 2100 },
    { sealed: "2026-11-09", account: "Amarillo Appliance Center", move: "Reprice Amarillo Appliance Center to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "08:00", type: "Delivery", account: "Joe's Rent Houses" },
    { date: "2026-12-02", time: "08:30", type: "Delivery", account: "Soncy Road Apartments" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Amarillo Apartments" },
  ],
  bookingNotes: { "Sales visit": "Bring the make-ready price sheet." },
};

/** Brandt Iron Works of Texarkana, an ironwork and metal building maker: gate panels, pickets, posts, caps,
 * hinges and latches to fence companies, gate installers and ranch supply stores, handrails, security doors and window
 * guards to builders and remodelers, hollow metal doors and frames to contractors, gates and roof panels to ranches,
 * and carport kits, panels, purlins and trim to carport dealers. */
const FENCE_STOCK = ["GTP02", "PKT50", "PST10", "PCP25", "HNG10", "LCH10"];
const HOME_IRON = ["RLK04", "SCD02", "WGD04", "DFR04", "WFR04"];
const COMMERCIAL_DOORS = ["HMD02", "DFR04", "WFR04", "RLK04", "SCW99"];
const RANCH_IRON = ["GTP02", "PST10", "HNG10", "LCH10", "RPN20", "PRL10", "TRM20", "SCW99"];
const CARPORT_LOT = ["CPK01", "RPN20", "PRL10", "TRM20", "ANC12", "SCW99"];
export const IRONWORKS_MAKER = {
  trade: "ironworks", business: "Brandt Iron Works", owner: "Hazel", city: "Texarkana", phone: "903-555-0180", is: "ironwork and metal building maker",
  prefix: "MADE-UP-brandt-", seed: 20261421, address: "400 State Line Ave, Texarkana, TX 75501",
  // [code, name, what it costs the maker in cents in 2025, the raw materials' supplier]
  products: [
    ["GTP02", "Iron gate panels, 2 ct", 26000, "ARKLATEX STEEL"],
    ["RLK04", "Handrail kits, 6 ft, 4 ct", 18000, "ARKLATEX STEEL"],
    ["PKT50", "Steel pickets, 50 ct", 9500, "ARKLATEX STEEL"],
    ["PST10", "Square posts, 8 ft, 10 ct", 14000, "ARKLATEX STEEL"],
    ["PCP25", "Post caps, 25 ct", 3200, "ARKLATEX STEEL"],
    ["HNG10", "Gate hinges, 10 pair", 6500, "ARKLATEX STEEL"],
    ["LCH10", "Gate latches, 10 ct", 4800, "ARKLATEX STEEL"],
    ["WGD04", "Window guards, 4 ct", 12000, "ARKLATEX STEEL"],
    ["SCD02", "Security doors, 36 in, 2 ct", 32000, "PINE BLUFF COIL CO"],
    ["HMD02", "Hollow metal doors, 2 ct", 38000, "PINE BLUFF COIL CO"],
    ["DFR04", "Steel door frames, 4 ct", 28000, "PINE BLUFF COIL CO"],
    ["WFR04", "Steel window frames, 4 ct", 22000, "PINE BLUFF COIL CO"],
    ["CPK01", "Carport kits, 18x21 ft", 98000, "PINE BLUFF COIL CO"],
    ["RPN20", "Roof panels, 12 ft, 20 ct", 36000, "PINE BLUFF COIL CO"],
    ["PRL10", "Purlins, 20 ft, 10 ct", 24000, "PINE BLUFF COIL CO"],
    ["TRM20", "Trim pieces, 10 ft, 20 ct", 9000, "PINE BLUFF COIL CO"],
    ["ANC12", "Ground anchors, 12 ct", 5400, "ARKLATEX STEEL"],
    ["SCW99", "Panel screws, 250 ct", 3500, "ARKLATEX STEEL"],
  ],
  // which goods each kind of customer buys: a carport dealer never buys security doors, a fence company never buys purlins
  lines: {
    "fence company": FENCE_STOCK, "gate installer": FENCE_STOCK, "ranch supply store": FENCE_STOCK,
    "home builder": HOME_IRON, "remodeler": HOME_IRON, "general contractor": COMMERCIAL_DOORS,
    "ranch": RANCH_IRON, "carport dealer": CARPORT_LOT,
  },
  cross: "PCP25", crossWord: "post caps", crossKinds: ["fence company", "gate installer", "ranch supply store"],
  drop: "LCH10",
  rebateSupplier: "PINE BLUFF COIL CO",
  planted: [
    { name: "Texarkana Fence Co", no: "C-1001", kind: "fence company", gap: 9, size: 1800, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Fence Co", no: "C-1002", kind: "fence company", gap: 7, size: 600, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "New Boston Builders", no: "C-1003", kind: "home builder", gap: 14, size: 2200, drive: 25, pay: 26, plant: "lost" },
    { name: "Wake Village Carports", no: "C-1004", kind: "carport dealer", gap: 10, size: 2500, drive: 15, pay: 19, plant: "won back" },
    { name: "Leary Gate & Welding", no: "C-1005", kind: "gate installer", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "De Kalb Ranch Supply", no: "C-1006", kind: "ranch supply store", gap: 7, size: 820, drive: 14, pay: 20, plant: "old prices" },
    { name: "Atlanta General Contractors", no: "C-1007", kind: "general contractor", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Linden Remodeling", no: "C-1008", kind: "remodeler", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Maud Welding Shop", no: "C-1009", kind: "small shop", gap: 7, size: 64, drive: 40, pay: 18, plant: "small drop" },
    { name: "Queen City Fix-It", no: "C-1010", kind: "small shop", gap: 7, size: 70, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Nash Fence Co", "fence company"], ["Texarkana Home Builders", "home builder"], ["Texarkana Construction", "general contractor"],
    ["Cass County Ranch", "ranch"], ["Texarkana Carports", "carport dealer"], ["Texarkana Gate Co", "gate installer"],
    ["Nash Homes", "home builder"], ["ArkLaTex Contractors", "general contractor"], ["Sulphur River Ranch", "ranch"],
    ["ArkLaTex Ranch Supply", "ranch supply store"], ["Nash Metal Carports", "carport dealer"], ["Clarksville Fence", "fence company"],
    ["Wake Village Remodeling", "remodeler"], ["Paris General Contractors", "general contractor"], ["Bogata Cattle Co", "ranch"],
    ["Leary Fence Co", "fence company"], ["Paris Carport Sales", "carport dealer"], ["Paris Builders", "home builder"],
    ["Atlanta Gate Works", "gate installer"], ["Atlanta Construction Co", "general contractor"], ["Maud Ranch", "ranch"],
    ["Paris Ranch Supply", "ranch supply store"], ["Clarksville Remodeling", "remodeler"], ["Atlanta Carports", "carport dealer"],
    ["Linden Fence Co", "fence company"], ["Redwater Homes", "home builder"], ["Simms Ranch", "ranch"],
    ["New Boston Contractors", "general contractor"], ["Clarksville Metal Buildings", "carport dealer"], ["Douglassville Ranch", "ranch"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Job Quote App", monthly_usd: 120, does: "job quotes and orders", statement: "JOB QUOTE APP SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Wake Village Carports", move: "A win-back note to Wake Village Carports", low_usd: 3000, high_usd: 6000, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Wake Village Carports", move: "A second note to Wake Village Carports, with its usual order attached", low_usd: 3000, high_usd: 6000, outcome: "landed", made_usd: 4300 },
    { sealed: "2026-10-14", account: "Nash Fence Co", move: "Offer Nash Fence Co the post caps its neighbours buy", low_usd: 100, high_usd: 300, outcome: "landed", made_usd: 180 },
    { sealed: "2026-10-27", account: "New Boston Builders", move: "A win-back note to New Boston Builders", low_usd: 2000, high_usd: 4500, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Texarkana Fence Co", move: "A reorder reminder to Texarkana Fence Co", low_usd: 1500, high_usd: 2100, outcome: "landed", made_usd: 1800 },
    { sealed: "2026-11-09", account: "Texarkana Home Builders", move: "Reprice Texarkana Home Builders to current cost", low_usd: 80, high_usd: 180, outcome: "landed", made_usd: 120 },
  ],
  bookings: [
    { date: "2026-12-01", time: "07:30", type: "Delivery", account: "Joe's Fence Co" },
    { date: "2026-12-02", time: "08:00", type: "Delivery", account: "Texarkana Fence Co" },
    { date: "2026-12-03", time: "10:00", type: "Sales visit", account: "Nash Fence Co" },
  ],
  bookingNotes: { "Sales visit": "Bring the new gate styles." },
};

/** Stroud Lab & Field Supply of San Angelo, a lab and field supplier: pipette tips, sample bottles, glassware and
 * gloves to environmental, water and testing labs, glassware, slides and goggles to school science rooms, bottles and
 * buffers to water utilities, lath, paint and flagging to land surveyors, and evidence bags and tape to police. */
const LAB_BENCH = ["PPT96", "SBT24", "BKR12", "BUF03", "FLP10", "LBW12", "LGV10", "LBC06", "DWT06"];
const SCIENCE_ROOM = ["BKR12", "TST72", "SLD72", "GOG12", "LBC06", "FLP10", "LGV10", "DWT06"];
const PLANT_LAB = ["SBT24", "BUF03", "FLP10", "LGV10", "DWT06", "LBW12"];
const FIELD_KIT = ["LTH50", "MKP12", "FLG12", "SVN10", "GOG12"];
const EVIDENCE_ROOM = ["EVB10", "EVT12", "LGV10", "LBW12"];
export const LABSUPPLY = {
  trade: "labsupply", business: "Stroud Lab & Field Supply", owner: "Gretchen", city: "San Angelo", phone: "325-555-0150", is: "lab and field supplier",
  prefix: "MADE-UP-stroud-", seed: 20261440, address: "100 N Chadbourne St, San Angelo, TX 76903",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["PPT96", "Pipette tips, 960 ct", 4200, "BAYOU SCIENTIFIC"],
    ["SBT24", "Sample bottles, 24 ct", 3600, "BAYOU SCIENTIFIC"],
    ["BKR12", "Glass beakers, 250 ml, 12 ct", 4800, "BAYOU SCIENTIFIC"],
    ["TST72", "Test tubes, 72 ct", 2800, "BAYOU SCIENTIFIC"],
    ["BUF03", "Buffer solution, pH 7, 3 ct", 3900, "BAYOU SCIENTIFIC"],
    ["FLP10", "Filter paper, 11 cm, 100 ct", 1900, "BAYOU SCIENTIFIC"],
    ["LBW12", "Lab wipes, 12 boxes", 3300, "BAYOU SCIENTIFIC"],
    ["SLD72", "Microscope slides, 72 ct", 1600, "BAYOU SCIENTIFIC"],
    ["DWT06", "Distilled water, 1 gal, 6 ct", 1500, "BAYOU SCIENTIFIC"],
    ["GOG12", "Safety goggles, 12 ct", 4200, "CONCHO SAFETY CO"],
    ["LBC06", "Lab coats, 6 ct", 9000, "CONCHO SAFETY CO"],
    ["LGV10", "Lab gloves, 10 boxes", 6500, "CONCHO SAFETY CO"],
    ["EVB10", "Evidence bags, 100 ct", 2900, "CONCHO SAFETY CO"],
    ["EVT12", "Evidence tape, 12 rolls", 3100, "CONCHO SAFETY CO"],
    ["LTH50", "Survey lath, 4 ft, 50 ct", 2600, "PERMIAN SURVEY SUPPLY"],
    ["MKP12", "Marking paint, 12 cans", 5400, "PERMIAN SURVEY SUPPLY"],
    ["FLG12", "Flagging tape, 12 rolls", 2200, "PERMIAN SURVEY SUPPLY"],
    ["SVN10", "Survey nails, 100 ct", 1800, "PERMIAN SURVEY SUPPLY"],
  ],
  // which goods each kind of customer buys: a surveyor never buys pipette tips, a police department never buys slides
  lines: {
    "environmental lab": LAB_BENCH, "water lab": LAB_BENCH, "testing lab": LAB_BENCH,
    "school district": SCIENCE_ROOM, "water utility": PLANT_LAB, "land surveyor": FIELD_KIT, "police department": EVIDENCE_ROOM,
  },
  cross: "PPT96", crossWord: "pipette tips", crossKinds: ["environmental lab", "water lab", "testing lab"],
  drop: "DWT06",
  rebateSupplier: "BAYOU SCIENTIFIC",
  planted: [
    { name: "San Angelo Water Lab", no: "C-1001", kind: "water lab", gap: 9, size: 1400, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Testing Lab", no: "C-1002", kind: "testing lab", gap: 7, size: 480, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Sonora ISD", no: "C-1003", kind: "school district", gap: 14, size: 1100, drive: 25, pay: 26, plant: "lost" },
    { name: "Concho Valley Surveyors", no: "C-1004", kind: "land surveyor", gap: 10, size: 700, drive: 15, pay: 19, plant: "won back" },
    { name: "Ozona Water Utility", no: "C-1005", kind: "water utility", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "Eden Police Department", no: "C-1006", kind: "police department", gap: 7, size: 420, drive: 14, pay: 20, plant: "old prices" },
    { name: "Christoval ISD", no: "C-1007", kind: "school district", gap: 7, size: 850, drive: 22, pay: 25, plant: "old prices" },
    { name: "Mertzon Environmental Lab", no: "C-1008", kind: "environmental lab", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Eldorado Vet Clinic", no: "C-1009", kind: "small shop", gap: 7, size: 54, drive: 40, pay: 18, plant: "small drop" },
    { name: "Menard Pharmacy", no: "C-1010", kind: "small shop", gap: 7, size: 60, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Concho Environmental Lab", "environmental lab"], ["San Angelo ISD", "school district"], ["San Angelo Water Utility", "water utility"],
    ["West Texas Water Lab", "water lab"], ["San Angelo Land Surveying", "land surveyor"], ["San Angelo Police Department", "police department"],
    ["San Angelo Testing Lab", "testing lab"], ["Ozona ISD", "school district"], ["Sonora Water Utility", "water utility"],
    ["Sonora Environmental Lab", "environmental lab"], ["Ozona Surveying", "land surveyor"], ["Sonora Police Department", "police department"],
    ["Robert Lee Water Lab", "water lab"], ["Eden ISD", "school district"], ["Eldorado Water Utility", "water utility"],
    ["Permian Testing Lab", "testing lab"], ["Paint Rock Surveyors", "land surveyor"], ["Crockett County Sheriff", "police department"],
    ["Christoval Environmental", "environmental lab"], ["Menard ISD", "school district"], ["Robert Lee Water Utility", "water utility"],
    ["Bronte Water Lab", "water lab"], ["Menard Land Surveying", "land surveyor"], ["Menard Police Department", "police department"],
    ["Miles Testing Lab", "testing lab"], ["Miles ISD", "school district"], ["Sterling City Water Utility", "water utility"],
    ["Sterling City Surveying", "land surveyor"], ["Bronte ISD", "school district"], ["Tom Green County Sheriff", "police department"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Lab Order Portal", monthly_usd: 150, does: "lab supply orders", statement: "LAB ORDER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "Concho Valley Surveyors", move: "A win-back note to Concho Valley Surveyors", low_usd: 800, high_usd: 1600, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "Concho Valley Surveyors", move: "A second note to Concho Valley Surveyors, with its usual order attached", low_usd: 800, high_usd: 1600, outcome: "landed", made_usd: 1150 },
    { sealed: "2026-10-14", account: "Concho Environmental Lab", move: "Offer Concho Environmental Lab the pipette tips its neighbours buy", low_usd: 100, high_usd: 300, outcome: "landed", made_usd: 190 },
    { sealed: "2026-10-27", account: "Sonora ISD", move: "A win-back note to Sonora ISD", low_usd: 1000, high_usd: 2400, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "San Angelo Water Lab", move: "A reorder reminder to San Angelo Water Lab", low_usd: 1200, high_usd: 1600, outcome: "landed", made_usd: 1400 },
    { sealed: "2026-11-09", account: "San Angelo ISD", move: "Reprice San Angelo ISD to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 96 },
  ],
  bookings: [
    { date: "2026-12-01", time: "09:00", type: "Delivery", account: "Joe's Testing Lab" },
    { date: "2026-12-02", time: "09:30", type: "Delivery", account: "San Angelo Water Lab" },
    { date: "2026-12-03", time: "11:00", type: "Sales visit", account: "Concho Environmental Lab" },
  ],
  bookingNotes: { "Sales visit": "Bring the new sample bottle price sheet." },
};

/** Saenz Toy & Hobby of Harlingen, a toy and hobby wholesaler: plush, blocks, puzzles, games and science kits to toy
 * stores, model kits, paints and glue to hobby shops, card and board games to game stores, sand buckets, kites and plush
 * to souvenir shops on the coast, puzzles and crayons to bookstores, checkout toys to pharmacies, and prize-box toys and
 * stickers to children's dentists. */
const TOY_SHELF = ["PLS12", "BLK06", "DIN24", "BUB48", "PZL12", "BGM06", "CRD24", "KIT12", "RCC04", "KTE12"];
const HOBBY_BENCH = ["MDL06", "PNT24", "GLU12", "KIT12", "RCC04", "PZL12", "CRD24", "DCE50"];
const GAME_TABLE = ["BGM06", "CRD24", "DCE50", "PZL12", "PNT24"];
const SOUVENIR_RACK = ["PLS12", "SND12", "KTE12", "BUB48", "DIN24", "STK50", "SQT24"];
const BOOK_NOOK = ["PZL12", "BGM06", "CRY48", "STK50", "PLS12", "KIT12"];
const CHECKOUT_PEG = ["BUB48", "CRY48", "STK50", "SQT24", "PLS12"];
const PRIZE_BOX = ["STK50", "SQT24", "DIN24", "BUB48"];
export const TOY_HOBBY = {
  trade: "toys", business: "Saenz Toy & Hobby", owner: "Beatriz", city: "Harlingen", phone: "956-555-0170", is: "toy and hobby wholesaler",
  prefix: "MADE-UP-saenz-", seed: 20261458, address: "200 W Jackson Ave, Harlingen, TX 78550",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["PLS12", "Plush animals, 12 ct", 4800, "BOCA TOY IMPORTS"],
    ["BLK06", "Wooden block sets, 6 ct", 5400, "BOCA TOY IMPORTS"],
    ["DIN24", "Toy dinosaurs, 24 ct", 3800, "BOCA TOY IMPORTS"],
    ["BUB48", "Bubble wands, 48 ct", 2900, "BOCA TOY IMPORTS"],
    ["SQT24", "Squishy toys, 24 ct", 3600, "BOCA TOY IMPORTS"],
    ["KTE12", "Kites, 12 ct", 3900, "BOCA TOY IMPORTS"],
    ["SND12", "Sand bucket sets, 12 ct", 4200, "BOCA TOY IMPORTS"],
    ["RCC04", "Remote control cars, 4 ct", 9600, "BOCA TOY IMPORTS"],
    ["PZL12", "Jigsaw puzzles, 12 ct", 6000, "RESACA GAMES CO"],
    ["BGM06", "Board games, 6 ct", 7200, "RESACA GAMES CO"],
    ["CRD24", "Card games, 24 ct", 4300, "RESACA GAMES CO"],
    ["DCE50", "Dice sets, 50 ct", 2500, "RESACA GAMES CO"],
    ["KIT12", "Science kits, 12 ct", 8400, "VALLEY HOBBY SUPPLY"],
    ["MDL06", "Model car kits, 6 ct", 6600, "VALLEY HOBBY SUPPLY"],
    ["PNT24", "Hobby paints, 24 ct", 3000, "VALLEY HOBBY SUPPLY"],
    ["GLU12", "Model glue, 12 ct", 1800, "VALLEY HOBBY SUPPLY"],
    ["CRY48", "Crayon packs, 48 ct", 2400, "VALLEY HOBBY SUPPLY"],
    ["STK50", "Sticker sheets, 50 ct", 1500, "VALLEY HOBBY SUPPLY"],
  ],
  // which goods each kind of customer buys: a dentist never buys model kits, a game store never buys sand buckets
  lines: {
    "toy store": TOY_SHELF, "hobby shop": HOBBY_BENCH, "game store": GAME_TABLE,
    "souvenir shop": SOUVENIR_RACK, "bookstore": BOOK_NOOK, "pharmacy": CHECKOUT_PEG, "children's dentist": PRIZE_BOX,
  },
  cross: "CRD24", crossWord: "card games", crossKinds: ["toy store", "hobby shop", "game store"],
  drop: "BUB48",
  rebateSupplier: "RESACA GAMES CO",
  planted: [
    { name: "Harlingen Toy Box", no: "C-1001", kind: "toy store", gap: 9, size: 1400, drive: 18, pay: 24, plant: "slipping" },
    { name: "Joe's Toy Shop", no: "C-1002", kind: "toy store", gap: 7, size: 480, drive: 12, pay: 21, plant: "healthy", noCross: true, steady: true },
    { name: "Brownsville Hobby Shop", no: "C-1003", kind: "hobby shop", gap: 14, size: 1100, drive: 25, pay: 26, plant: "lost" },
    { name: "South Padre Souvenirs", no: "C-1004", kind: "souvenir shop", gap: 10, size: 900, drive: 15, pay: 19, plant: "won back" },
    { name: "Weslaco Book Nook", no: "C-1005", kind: "bookstore", gap: 7, size: 830, drive: 20, pay: 22, plant: "old prices" },
    { name: "San Benito Pharmacy", no: "C-1006", kind: "pharmacy", gap: 7, size: 420, drive: 14, pay: 20, plant: "old prices" },
    { name: "Edinburg Kids Dentistry", no: "C-1007", kind: "children's dentist", gap: 7, size: 380, drive: 22, pay: 25, plant: "old prices" },
    { name: "McAllen Game Den", no: "C-1008", kind: "game store", gap: 8, size: 980, drive: 16, pay: 58, plant: "slow payer" },
    { name: "Raymondville Feed Store", no: "C-1009", kind: "small shop", gap: 7, size: 54, drive: 40, pay: 18, plant: "small drop" },
    { name: "Port Isabel Snow Cones", no: "C-1010", kind: "small shop", gap: 7, size: 60, drive: 41, pay: 20, plant: "small drop" },
  ],
  healthy: [
    ["Brownsville Toy Store", "toy store"], ["Harlingen Hobby Shop", "hobby shop"], ["Harlingen Game Store", "game store"],
    ["Port Isabel Souvenirs", "souvenir shop"], ["Harlingen Book Shop", "bookstore"], ["Harlingen Pharmacy", "pharmacy"],
    ["Harlingen Kids Dental", "children's dentist"], ["McAllen Toy Chest", "toy store"], ["Pharr Hobby Shop", "hobby shop"],
    ["Edinburg Card & Game", "game store"], ["Laguna Vista Souvenirs", "souvenir shop"], ["McAllen Bookstore", "bookstore"],
    ["Mercedes Pharmacy", "pharmacy"], ["Brownsville Kids Dental", "children's dentist"], ["Edinburg Toy Co", "toy store"],
    ["Weslaco Hobbies", "hobby shop"], ["Brownsville Game Room", "game store"], ["Padre Beach Shop", "souvenir shop"],
    ["Brownsville Books", "bookstore"], ["Los Fresnos Pharmacy", "pharmacy"], ["McAllen Kids Dentistry", "children's dentist"],
    ["Mercedes Toy Shop", "toy store"], ["Rio Hondo Hobbies", "hobby shop"], ["Pharr Game Store", "game store"],
    ["Island Shell Shop", "souvenir shop"], ["Weslaco Bookstore", "bookstore"], ["Donna Pharmacy", "pharmacy"],
    ["La Feria Toys", "toy store"], ["San Benito Toy Store", "toy store"], ["Raymondville Pharmacy", "pharmacy"],
  ].map(([name, kind]) => ({ name, kind })),
  tool: { name: "Toy Buyer Portal", monthly_usd: 110, does: "toy and game orders", statement: "TOY BUYER PORTAL SUBSCRIPTION" },
  calls: [
    { sealed: "2026-09-08", account: "South Padre Souvenirs", move: "A win-back note to South Padre Souvenirs", low_usd: 800, high_usd: 1600, outcome: "missed", made_usd: 0 },
    { sealed: "2026-10-02", account: "South Padre Souvenirs", move: "A second note to South Padre Souvenirs, with its usual order attached", low_usd: 800, high_usd: 1600, outcome: "landed", made_usd: 1100 },
    { sealed: "2026-10-14", account: "Brownsville Toy Store", move: "Offer Brownsville Toy Store the card games its neighbours buy", low_usd: 100, high_usd: 300, outcome: "landed", made_usd: 170 },
    { sealed: "2026-10-27", account: "Brownsville Hobby Shop", move: "A win-back note to Brownsville Hobby Shop", low_usd: 1000, high_usd: 2400, outcome: "missed", made_usd: 0 },
    { sealed: "2026-11-04", account: "Harlingen Toy Box", move: "A reorder reminder to Harlingen Toy Box", low_usd: 1200, high_usd: 1600, outcome: "landed", made_usd: 1400 },
    { sealed: "2026-11-09", account: "Harlingen Pharmacy", move: "Reprice Harlingen Pharmacy to current cost", low_usd: 60, high_usd: 140, outcome: "landed", made_usd: 90 },
  ],
  bookings: [
    { date: "2026-12-01", time: "09:00", type: "Delivery", account: "Joe's Toy Shop" },
    { date: "2026-12-02", time: "09:30", type: "Delivery", account: "Harlingen Toy Box" },
    { date: "2026-12-03", time: "11:00", type: "Sales visit", account: "Brownsville Toy Store" },
  ],
  bookingNotes: { "Sales visit": "Bring the spring game samples." },
};

export const PROFILES = { food: FOOD, industrial: INDUSTRIAL, building: BUILDING, janitorial: JANITORIAL, metals: METALS, packaging: PACKAGING,
  electrical: ELECTRICAL, medical: MEDICAL, petroleum: PETROLEUM, electronics: ELECTRONICS,
  printing: PRINTING, fabrication: FABRICATION, machinery: MACHINERY,
  controls: CONTROLS, auto: AUTO, sporting: SPORTING, chemicals: CHEMICALS,
  furnishings: FURNISHINGS, castings: CASTINGS, jewelry: JEWELRY, plastics: PLASTICS, commercial: COMMERCIAL, flowers: FLOWERS, marine: MARINE, construction: CONSTRUCTION, apparel: APPAREL, foodmakers: FOODMAKERS, office: OFFICE, beverage: BEVERAGE, valves: VALVEMAKERS, appliances: APPLIANCEPARTS, ironworks: IRONWORKS_MAKER, labsupply: LABSUPPLY, toys: TOY_HOBBY };
