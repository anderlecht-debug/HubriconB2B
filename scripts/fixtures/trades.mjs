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
    ["FTG25", "Hose fittings, 1/2 in, 25 ct", 4400, "BAYOU HYDRAULICS"],
    ["WLD33", "Welding wire, ER70S-6, 33 lb", 5800, "RED RIVER WELDING"],
    ["ROD50", "Welding rod, 7018, 50 lb", 11200, "RED RIVER WELDING"],
    ["BLT50", "Grade 8 bolts, 1/2 x 2 in, 50 ct", 3300, "LONE STAR FASTENERS"],
    ["NUT10", "Grade 8 nuts, 1/2 in, 100 ct", 2200, "LONE STAR FASTENERS"],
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

/** Whitcombe Building Supply of Fort Worth: lumber, drywall, fasteners, plumbing, roofing and HVAC, to contractors. */
export const BUILDING = {
  trade: "building", business: "Whitcombe Building Supply", owner: "Wade", city: "Fort Worth", phone: "817-555-0100",
  prefix: "MADE-UP-whitcombe-", seed: 20261208, address: "3100 Hemphill St, Fort Worth, TX 76110",
  // [code, name, cost per unit in cents in 2025, supplier]
  products: [
    ["STD10", "2x4 studs, 8 ft, 10 ct", 4200, "PINEY WOODS LUMBER"],
    ["PLY02", "Plywood, 1/2 in CDX, 2 sheets", 6400, "PINEY WOODS LUMBER"],
    ["OSB04", "OSB sheathing, 7/16 in, 4 sheets", 5600, "PINEY WOODS LUMBER"],
    ["DRY05", "Drywall, 1/2 in, 4x8, 5 sheets", 6000, "GULF DRYWALL"],
    ["MUD02", "Joint compound, 4.5 gal, 2 pails", 3600, "GULF DRYWALL"],
    ["ADH12", "Construction adhesive, 12 tubes", 4800, "GULF DRYWALL"],
    ["NLS50", "Framing nails, 16d, 50 lb", 5400, "HILL COUNTRY JOBSITE SUPPLY"],
    ["SCR05", "Deck screws, 3 in, 5 lb", 2800, "HILL COUNTRY JOBSITE SUPPLY"],
    ["HNG25", "Joist hangers, 2x8, 25 ct", 3900, "HILL COUNTRY JOBSITE SUPPLY"],
    ["BAG50", "Contractor bags, 42 gal, 50 ct", 1800, "HILL COUNTRY JOBSITE SUPPLY"],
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
    ["PTW12", "Roll paper towels, 800 ft, 12 ct", 4600, "ALAMO PAPER CO"],
    ["MLF40", "Multifold paper towels, 4,000 ct", 3800, "ALAMO PAPER CO"],
    ["LNR25", "Trash liners, 40-45 gal, 250 ct", 3400, "GULF POLY BAGS"],
    ["LNR10", "Trash liners, 55 gal, 100 ct", 3000, "GULF POLY BAGS"],
    ["DSF04", "Disinfectant, 1 gal, 4 ct", 4400, "LONGHORN CHEMICAL"],
    ["NCF05", "Neutral floor cleaner, 5 gal", 5200, "LONGHORN CHEMICAL"],
    ["FFN05", "Floor finish, high-gloss, 5 gal", 6800, "LONGHORN CHEMICAL"],
    ["GCL04", "Glass cleaner, 1 gal, 4 ct", 2800, "LONGHORN CHEMICAL"],
    ["DEG05", "Degreaser, 5 gal", 6400, "LONGHORN CHEMICAL"],
    ["NTG10", "Nitrile gloves, 100 ct, 10 boxes", 6200, "BLUEBONNET SAFETY"],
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

export const PROFILES = { food: FOOD, industrial: INDUSTRIAL, building: BUILDING, janitorial: JANITORIAL };
