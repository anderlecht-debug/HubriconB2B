/**
 * Which trade's sample a lead sees in the demo (Hagen, 2026-12-07: Hubris "trained for them and built for them").
 *
 * Each trade is the same invented story told in that trade's own products and customers
 * (scripts/fixtures/trades.mjs, written to assets/ by scripts/demo-view.mjs). A lead's trade comes from the list
 * engine's category (engine/src/hubricon_engine/leads/criteria.py NAICS and MAKERS, the words a lead's card
 * shows), which every lead carries; a lead whose trade has no sample yet sees Henderson Supply's.
 *
 *   TRADES                 { [trade]: { file, sample, label, categories } }: sample is the invented business it shows
 *   tradeOf({ category })  -> a trade key, or null when no sample fits yet
 *   demoFile(trade)        -> the sample file to fetch: the trade's, else Henderson's
 *
 * Imports nothing, so the browser can load it (scripts/browser-graph.test.mjs).
 */
export const TRADES = {
  food: {
    file: "/assets/demo-henderson.json", sample: "Henderson Supply", label: "food distributor",
    categories: ["groceries", "frozen foods", "dairy", "poultry", "candy and snacks", "seafood", "meat", "produce", "specialty foods",
      "bakery", "coffee", "beverages"],
  },
  industrial: {
    file: "/assets/demo-industrial.json", sample: "Halvorsen Industrial Supply", label: "industrial supplier",
    categories: ["industrial supplies", "industrial machinery"],
  },
  building: {
    file: "/assets/demo-building.json", sample: "Whitcombe Building Supply", label: "building supplier",
    categories: ["lumber", "building materials", "roofing and siding", "hardware", "plumbing supplies", "HVAC supplies",
      "wood windows and doors", "ready-mix concrete", "concrete products", "cut stone"],
  },
  janitorial: {
    file: "/assets/demo-janitorial.json", sample: "Pemberton Janitorial Supply", label: "janitorial supplier",
    categories: ["chemicals and janitorial", "janitorial and restaurant equipment"],
  },
  metals: {
    file: "/assets/demo-metals.json", sample: "Ostrander Metals", label: "metals supplier",
    categories: ["metals"],
  },
  packaging: {
    file: "/assets/demo-packaging.json", sample: "Thibodeaux Paper & Packaging", label: "packaging supplier",
    categories: ["paper and packaging", "pallets and crates"],
  },
  electrical: {
    file: "/assets/demo-electrical.json", sample: "Lindqvist Electric Supply", label: "electrical supplier",
    categories: ["electrical supplies"],
  },
  medical: {
    file: "/assets/demo-medical.json", sample: "Vandermeer Medical Supply", label: "medical supplier",
    categories: ["medical supplies", "pharmacy supplies"],
  },
  petroleum: {
    file: "/assets/demo-petroleum.json", sample: "Whitlock Oil & Lube", label: "oil and lube supplier",
    categories: ["petroleum products", "fuel"],
  },
  electronics: {
    file: "/assets/demo-electronics.json", sample: "Kittredge Electronics Supply", label: "electronics supplier",
    categories: ["electronics", "computer equipment"],
  },
  printing: {
    file: "/assets/demo-printing.json", sample: "Hollister Print & Sign", label: "print and sign shop",
    categories: ["printed goods", "signs", "screen-printed goods"],
  },
  fabrication: {
    file: "/assets/demo-fabrication.json", sample: "Dunleavy Machine & Fab", label: "machine and fab shop",
    categories: ["fabricated metal products", "machined parts", "precision turned parts", "sheet metal parts", "metal stampings",
      "metal products", "structural steel", "coated metal parts", "plated metal parts"],
  },
  machinery: {
    file: "/assets/demo-machinery.json", sample: "Ekstrom Pump & Machine", label: "equipment maker",
    categories: ["machinery", "oilfield machinery", "pumps", "compressors", "construction machinery", "farm machinery"],
  },
  controls: {
    file: "/assets/demo-controls.json", sample: "Prewitt Electronics Co", label: "electronics and controls maker",
    categories: ["electronic products", "electrical equipment", "electrical controls", "control instruments", "electronic assemblies",
      "electronic components", "circuit boards", "switchgear", "transformers", "motors and generators", "test instruments",
      "measuring instruments", "communications equipment"],
  },
  auto: {
    file: "/assets/demo-auto.json", sample: "Prochazka Auto Parts", label: "auto parts supplier",
    categories: ["auto parts", "used auto parts", "tires"],
  },
  sporting: {
    file: "/assets/demo-sporting.json", sample: "Tolliver Sporting Goods", label: "sporting goods supplier",
    categories: ["sporting goods"],
  },
  chemicals: {
    file: "/assets/demo-chemicals.json", sample: "Brannock Chemical Co", label: "chemical maker",
    categories: ["chemical products", "soap and cleaning products"],
  },
  furnishings: {
    file: "/assets/demo-furnishings.json", sample: "Ybarra Home Furnishings", label: "home furnishings and furniture supplier",
    categories: ["home furnishings", "furniture", "furniture and fixtures", "upholstered furniture", "wood furniture"],
  },
  castings: {
    file: "/assets/demo-castings.json", sample: "Kubiak Foundry Co", label: "foundry",
    categories: ["metal castings and mill products"],
  },
  jewelry: {
    file: "/assets/demo-jewelry.json", sample: "Ashby Jewelry Supply", label: "jewelry supplier",
    categories: ["jewelry"],
  },
  plastics: {
    file: "/assets/demo-plastics.json", sample: "Larkin Plastics Supply", label: "plastics supplier",
    categories: ["plastic products", "plastics", "foam products", "plastic and rubber products"],
  },
  commercial: {
    file: "/assets/demo-commercial.json", sample: "Rivas Kitchen & Store Supply", label: "commercial equipment supplier",
    categories: ["commercial equipment"],
  },
  flowers: {
    file: "/assets/demo-flowers.json", sample: "Talley Floral Wholesale", label: "flower wholesaler",
    categories: ["flowers"],
  },
  marine: {
    file: "/assets/demo-marine.json", sample: "Kessler Marine Supply", label: "marine supplier",
    categories: ["transportation equipment"],
  },
  construction: {
    file: "/assets/demo-construction.json", sample: "Holloway Equipment Parts", label: "equipment parts supplier",
    categories: ["construction equipment"],
  },
  apparel: {
    file: "/assets/demo-apparel.json", sample: "Castellano Apparel Wholesale", label: "apparel wholesaler",
    categories: ["apparel", "apparel accessories"],
  },
  foodmakers: {
    file: "/assets/demo-foodmakers.json", sample: "Ocampo Foods", label: "food maker",
    categories: ["coffee and tea", "bread and baked goods", "baked goods", "cookies and crackers", "dough and pasta", "tortillas",
      "snack foods", "roasted nuts", "sauces and dressings", "spices and seasonings", "prepared foods", "food products",
      "canned and preserved foods", "frozen food products", "processed meats", "candy", "chocolate", "chocolate candy"],
  },
  office: {
    file: "/assets/demo-office.json", sample: "Whitfield Office Products", label: "office supplier",
    categories: ["office equipment", "office supplies", "office and art supplies"],
  },
  beverage: {
    file: "/assets/demo-beverage.json", sample: "Vogel Beverage Co", label: "beer, wine and spirits distributor",
    categories: ["beer", "wine and spirits", "wine", "spirits", "craft beer"],
  },
  valves: {
    file: "/assets/demo-valves.json", sample: "Rasmussen Valve & Fitting", label: "valve and fitting maker",
    categories: ["industrial valves", "pipe fittings", "bolts and fasteners"],
  },
  appliances: {
    file: "/assets/demo-appliances.json", sample: "Lindgren Appliance Supply", label: "appliance and parts supplier",
    categories: ["appliances"],
  },
  ironworks: {
    file: "/assets/demo-ironworks.json", sample: "Brandt Iron Works", label: "ironwork and metal building maker",
    categories: ["ornamental metalwork", "metal doors and windows", "metal buildings"],
  },
  labsupply: {
    file: "/assets/demo-labsupply.json", sample: "Stroud Lab & Field Supply", label: "lab and field supplier",
    categories: ["professional equipment"],
  },
  toys: {
    file: "/assets/demo-toys.json", sample: "Saenz Toy & Hobby", label: "toy and hobby wholesaler",
    categories: ["toys"],
  },
};

const BY_CATEGORY = new Map(Object.entries(TRADES).flatMap(([trade, t]) => t.categories.map((c) => [c.toLowerCase(), trade])));

/** The trade whose sample fits a lead, from its category; null when none does yet. */
export function tradeOf(lead = {}) {
  return BY_CATEGORY.get(String(lead?.category ?? "").trim().toLowerCase()) ?? null;
}

/** The sample file the demo fetches for a trade: its own, or Henderson Supply's when it has none. */
export const demoFile = (trade) => (Object.hasOwn(TRADES, trade ?? "") ? TRADES[trade] : TRADES.food).file;
