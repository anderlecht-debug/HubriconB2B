/**
 * Forty-odd invented shops, each with everything it keeps in spreadsheets, and what is true of every table (the format: ./book.mjs). The reader of a pile
 * (lib/pile.js) is worked on against these. ./fresh.mjs is the other set, written by somebody who had not seen the reader, and is never tuned on.
 *
 *   pileShops({ seed })   -> [{ name, trade, files, truth }]
 */
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const FIRST = "Maria Dale Rosa Hank Lupe Oscar Trent Wanda Ivan Colleen Marcus Tess Raul Bev Nate Gloria Pete Yolanda Curt Simone".split(" "), LAST = "Ortiz Beck Hollis Nguyen Pruitt Salas Kemp Whitaker Dunn Farrow Quick Lindgren Moss Tate".split(" ");
const CO = "Bluff City|Ridgeline|Harlan|Tri-County|Oakmont|Pioneer|Delmar|Granite State|Summit|Lakeside|Union|Prairie|Cedar Fork|Northgate|Redwing|Copper Basin|Millbrook|Fairview".split("|"), WHAT = "Supply|Builders|Foods|Equipment|Manufacturing|Hardware|Dairy|Fabricators|Farms|Contracting|Marine|Brewing".split("|");
const SUP = "Ryerson Steel|Uline|Grainger|McMaster-Carr|Fastenal|Airgas|Motion Industries|Baker Hughes Paper|Sierra Chemical|Great Lakes Resin|Central Lumber|Alro Metals".split("|");
const iso = (d) => new Date(d).toISOString().slice(0, 10), D0 = Date.UTC(2026, 0, 5);

/** What a list's column gives: { v: the truth, as: how it may be written }. */
const mk = (r) => {
  const int = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (xs) => xs[int(0, xs.length - 1)];
  return { int, pick, chance: (p) => r() < p, day: (a = 0, b = 320) => iso(D0 + int(a, b) * 864e5), money: (a, b) => Math.round((a + r() * (b - a)) * 100) / 100, person: () => `${pick(FIRST)} ${pick(LAST)}`, shuffle: (xs) => { const o = [...xs]; for (let i = o.length - 1; i > 0; i -= 1) { const j = int(0, i); [o[i], o[j]] = [o[j], o[i]]; } return o; } };
};
// column sorts: t words, n number, $ money, d day, y yes or no. Each: (k, x) => value, where k is the line's place and x the shop
const T = (f) => ({ s: "t", f }), N = (f, unit) => ({ s: "n", f, unit }), M = (f) => ({ s: "$", f }), D = (f) => ({ s: "d", f }), Y = (f) => ({ s: "y", f });
const one = (xs) => T((k, x) => x.pick(xs)), num = (a, b, unit) => N((k, x) => x.int(a, b), unit), cash = (a, b) => M((k, x) => x.money(a, b)), day = (a, b) => D((k, x) => x.day(a, b)), yes = Y((k, x) => x.chance(0.6)), who = T((k, x) => x.pick(x.staff)), cust = T((k, x) => x.pick(x.customers)), item = T((k, x) => x.pick(x.items)), sup = T((k, x) => x.pick(x.suppliers));
const code = (pre, from = 1, step = 1, pad = 0) => T((k) => `${pre}${String(from + k * step).padStart(pad, "0")}`), of = (list) => T((k, x) => x.pick(x.keys[list])), note = (xs) => T((k, x) => (x.chance(0.35) ? x.pick(xs) : "")), size = T((k, x) => `${x.int(2, 60)}x${x.int(2, 60)}`);

/** L(name, noun, n lines, columns, more). links: heading -> what it names. log: lines of what happened, in the order of their days. */
const L = (name, noun, count, cols, more = {}) => ({ name, noun: noun.split(" "), count, cols, ...more });
const MACH = ["down for repair", "belt slipping", "ordered part", "ran fine after", "needs new seal"], sold = (items, more = {}) => ({ items, ...more });
const TRADES = {
  "machine shop": sold(["Shaft collar 1in", "Bearing block B2", "Mount plate 4x6", "Spacer .250", "Hub 3 bolt", "Drive pin"], { lists: [
    L("Machines", "machine", [8, 14], { "Machine": code("CNC-", 1), "Make": one(["Haas", "Mazak", "Okuma", "Doosan"]), "Year": T((k, x) => String(x.int(1998, 2023))), "Bought for": cash(18000, 140000), "Hours run": num(400, 22000), "Last serviced": day(0, 300) }),
    L("Maintenance log", "maintenance", [22, 40], { "Date": D((k, x) => iso(D0 + k * 7 * 864e5 + x.int(0, 5) * 864e5)), "Machine": of("Machines"), "What was done": one(["Changed way oil", "Replaced spindle belt", "Trammed head", "New coolant"]), "By": who, "Hours down": num(1, 30) }, { log: true, links: { Machine: "machine" }, months: true }),
    L("Job board", "job", [14, 26], { "Job #": code("26-", 101), "Customer": cust, "Part": item, "Qty": num(5, 900), "Due": day(200, 360), "Machine": of("Machines"), "Status": one(["Running", "Waiting on material", "Done", "At plating"]) }, { links: { Customer: "customer", Part: "item", Machine: "machine" }, color: "* yellow = rush" }),
    L("Tool crib", "tool crib", [15, 30], { "Tool no": code("T-", 1001), "Description": one(["1/2 end mill", "#7 drill", "3/8-16 tap", "2in face mill"]), "Bin": T((k, x) => `${x.pick(["A", "B", "C"])}${x.int(1, 9)}`), "On hand": num(0, 40), "Cost each": cash(4, 180) }) ] }),
  "bakery wholesaler": sold(["Sourdough boule", "Brioche bun 12pk", "Rye loaf", "Croissant case", "Focaccia half sheet", "Baguette"], { lists: [
    L("Routes", "route", [5, 9], { "Route": T((k) => `Route ${k + 1}`), "Driver": who, "Truck": of("Trucks"), "Leaves at": one(["3:30 AM", "4:00 AM", "4:45 AM"]), "Stops": num(6, 24) }, { links: { Truck: "truck" } }),
    L("Trucks", "truck vehicle", [4, 8], { "Truck": T((k) => `Van ${k + 1}`), "Plate": T((k, x) => `${x.pick(["KLM", "RTZ", "BNV"])} ${x.int(1000, 9999)}`), "Miles": num(20000, 180000), "Insurance expires": day(200, 700), "Reefer": yes }),
    L("Recipes", "recipe", [8, 18], { "Recipe": T((k, x) => x.items[k % x.items.length] + (k >= x.items.length ? ` ${["small", "seeded", "large"][Math.floor(k / x.items.length) - 1]}` : "")), "Flour (lbs)": num(10, 120), "Water (lbs)": num(6, 90), "Bake temp": num(350, 480), "Bake min": num(12, 55) }),
    L("Oven log", "oven", [20, 40], { "Date": D((k) => iso(D0 + k * 864e5)), "Oven": one(["Deck 1", "Deck 2", "Rack oven"]), "Batches": num(4, 22), "Scrap (lbs)": num(0, 30), "Baker": who }, { log: true }),
    L("Standing orders", "standing order", [14, 30], { "Customer": cust, "Item": item, "Weekday": one(["Mon", "Wed", "Fri", "Sat"]), "Cases": num(1, 30) }, { links: { Customer: "customer", Item: "item" } }) ] }),
  plating: sold(["Zinc rack plate", "Black oxide batch", "Nickel barrel", "Passivate SS", "Anodize clear"], { lists: [
    L("Tanks", "tank", [8, 16], { "Tank": T((k) => `Tank ${k + 1}`), "Chemistry": one(["Zinc chloride", "Nickel", "Rinse", "Acid pickle"]), "Gallons": num(150, 1800), "Temp (F)": num(70, 190), "Last dumped": day(0, 280) }),
    L("Titration log", "titration", [24, 48], { "Date": D((k, x) => iso(D0 + Math.floor(k / 2) * 3 * 864e5)), "Tank": of("Tanks"), "pH": N((k, x) => x.int(20, 90) / 10), "Oz per gal": N((k, x) => x.int(10, 60) / 10), "Added": one(["2 gal brightener", "nothing", "5 lb zinc"]), "Tech": who }, { log: true, links: { Tank: "tank" }, months: true }),
    L("Racks", "rack", [10, 20], { "Rack no": code("R", 1, 1, 3), "Holds": num(12, 200), "Customer": cust, "Recoated": day(0, 300) }, { links: { Customer: "customer" } }),
    L("Discharge permits", "permit discharge", [3, 6], { "Permit": code("IW-", 441, 7), "Issued by": one(["City sewer dept", "State DEQ"]), "Expires": day(300, 900), "Fee": cash(200, 4200) }) ] }),
  "sign maker": sold(["Channel letters 18in", "Banner 3x8", "Yard sign 18x24", "Vinyl decal", "ACM panel 4x8"], { lists: [
    L("Install schedule", "install", [12, 24], { "Install date": day(200, 330), "Customer": cust, "Address": T((k, x) => `${x.int(10, 9900)} ${x.pick(["Main St", "Hwy 9", "Oak Ave"])}`), "Crew": one(["Crew A", "Crew B"]), "Permit needed": yes }, { log: true, links: { Customer: "customer" } }),
    L("Vinyl rolls", "vinyl roll", [12, 26], { "Roll": code("V", 201), "Color": one(["Matte black", "White", "Cardinal red", "Reflex blue"]), "Width (in)": num(24, 60), "Feet left": num(3, 150), "Cost": cash(60, 480) }),
    L("Sign prices", "price sign", [5, 8], { "Size": T((k) => ["12x18", "18x24", "24x36", "36x48", "48x96", "3x5 ft", "4x8 ft", "4x10 ft"][k]) }, { grid: ["1", "5", "10", "25", "50"], money: true }),
    L("Permits", "permit", [6, 14], { "Permit no": code("SP-26-", 11), "Customer": cust, "City": one(["Dover", "Lansing", "Ames"]), "Applied": day(0, 200), "Approved": day(210, 330), "Fee": cash(35, 400) }, { links: { Customer: "customer" } }) ] }),
  "bee supplies": sold(["Deep hive body", "Medium super", "Frames 10pk", "Smoker 4x7", "Queen excluder", "Veil hat"], { lists: [
    L("Bee yards", "yard bee", [6, 12], { "Yard": T((k) => ["Hollow Rd", "Miller farm", "Creek bottom", "School lot", "North orchard", "Tower hill", "Dairy", "Ridge", "Quarry", "Church", "Barn 2", "Levee"][k]), "Landowner": T((k, x) => x.person()), "Hives": num(6, 48), "Rent jars": num(2, 24), "Last checked": day(60, 300) }),
    L("Queen orders", "queen", [12, 24], { "Order": code("Q", 300), "Customer": cust, "Breed": one(["Italian", "Carniolan", "Russian"]), "Queens": num(1, 40), "Ship week": day(60, 160), "Paid": yes }, { links: { Customer: "customer" } }),
    L("Extraction log", "extraction", [12, 24], { "Day": D((k) => iso(D0 + (150 + k * 4) * 864e5)), "Yard": of("Bee yards"), "Supers": num(4, 60), "Pounds": num(80, 1900), "Moisture %": N((k, x) => x.int(155, 190) / 10) }, { log: true, links: { Yard: "yard" } }) ] }),
  "scaffolding hire": sold(["Frame 5x5 week", "Plank week", "Base jack week", "Cross brace week", "Delivery"], { lists: [
    L("Rentals out", "rental", [16, 30], { "Ticket": code("", 40211), "Customer": cust, "Job site": T((k, x) => `${x.int(100, 990)} ${x.pick(["River Rd", "5th St", "Depot"])}`), "Out": day(100, 260), "Back": day(270, 360), "Frames": num(10, 300), "Weekly rate": cash(80, 1600) }, { links: { Customer: "customer" }, sections: ["NORTH YARD", "SOUTH YARD"] }),
    L("Yard count", "yard count gear", [8, 14], { "Gear": T((k) => ["Frame 5x5", "Frame 6x4", "Plank 7ft", "Plank 10ft", "Base jack", "Screw jack", "Cross brace 7ft", "Cross brace 10ft", "Guard rail", "Toe board", "Caster", "Ladder", "Side bracket", "Coupling pin"][k]), "Owned": num(100, 2000), "Out": num(20, 100), "Bent": num(0, 30) }),
    L("Inspections", "inspection", [14, 30], { "Date": D((k, x) => iso(D0 + k * 6 * 864e5)), "Job site": T((k, x) => `${x.int(100, 990)} River Rd`), "Inspector": who, "Passed": yes, "Notes": note(["missing toe board", "retied", "plank cracked"]) }, { log: true }),
    L("Trucks", "truck", [3, 7], { "Unit": code("T", 1), "Driver": who, "GVW": num(14000, 33000), "Tag expires": day(200, 600) }) ] }),
  "injection molder": sold(["Cap 38mm", "Clip black", "Housing upper", "Housing lower", "Grommet 1/2"], { lists: [
    L("Molds", "mold", [9, 18], { "Mold no": code("M-", 101), "Part": item, "Cavities": num(1, 16), "Owner": cust, "Shots": num(10000, 900000), "Last PM": day(0, 300) }, { links: { Part: "item", Owner: "customer" } }),
    L("Presses", "press", [5, 10], { "Press": T((k) => `Press ${k + 1}`), "Tons": num(50, 750), "Installed": T((k, x) => String(x.int(1996, 2022))), "Hourly rate": cash(35, 140) }),
    L("Scrap log", "scrap", [25, 60], { "Date": D((k) => iso(D0 + Math.floor(k * 1.5) * 864e5)), "Mold": of("Molds"), "Press": of("Presses"), "Pieces": num(5, 900), "Reason": one(["Short shot", "Flash", "Splay", "Color"]) }, { log: true, links: { Mold: "mold", Press: "press" }, months: true }),
    L("Setup sheet", "setup", [8, 16], { "Setup": code("SU-", 10), "Mold": of("Molds"), "Press": of("Presses"), "Melt temp (F)": num(380, 540), "Cycle (sec)": num(14, 80), "Hold psi": num(400, 1500) }, { links: { Mold: "mold", Press: "press" } }) ] }),
  "coffee roaster": sold(["House blend 5lb", "Decaf 5lb", "Ethiopia 12oz case", "Espresso 5lb", "Cold brew keg"], { lists: [
    L("Green coffee", "green coffee lot", [8, 18], { "Lot": code("GC", 71), "Origin": one(["Huila", "Yirgacheffe", "Cerrado", "Antigua"]), "Bags": num(1, 40), "Cost per lb": cash(2, 7), "Arrived": day(0, 260) }),
    L("Roast log", "roast", [24, 60], { "Date": D((k) => iso(D0 + Math.floor(k / 2) * 864e5)), "Lot": of("Green coffee"), "Lbs in": num(20, 60), "Lbs out": num(16, 50), "Drop temp": num(405, 440), "Roaster": who }, { log: true, links: { Lot: "green" }, months: true }),
    L("Equipment on loan", "equipment loan", [8, 18], { "Serial": T((k, x) => `BW${x.int(10000, 99999)}`), "Machine": one(["Bunn Axiom", "Fetco 2131", "Linea 2gr"]), "At customer": cust, "Placed": day(0, 300), "Value": cash(300, 9000) }, { links: { "At customer": "customer" } }) ] }),
  "cabinet shop": sold(["Shaker door", "Base cabinet 24", "Wall cabinet 30", "Drawer box", "Crown 8ft"], { lists: [
    L("Jobs", "job", [12, 26], { "Job no": code("", 2601), "Customer": cust, "Wood": one(["Maple", "White oak", "Paint grade"]), "Doors": num(4, 90), "Deposit": cash(500, 9000), "Install": day(200, 340), "Finisher": who }, { links: { Customer: "customer" }, color: "Orange - waiting on deposit" }),
    L("Hardware", "hardware", [12, 24], { "Code": code("H", 11), "Description": one(["Soft close hinge", "Undermount slide 21", "Bar pull 5in"]), "Box qty": num(10, 250), "Price": cash(1, 40), "Vendor": sup }, { links: { Vendor: "supplier" } }),
    L("Cut list", "cut", [16, 34], { "Job no": of("Jobs"), "Piece": one(["Stile", "Rail", "Panel", "Kick"]), "Qty": num(1, 40), "Size": size, "Cut": yes }, { links: { "Job no": "job" } }) ] }),
  "commercial laundry": sold(["Bath towel lb", "Sheet lb", "Napkin bundle", "Mat 3x5", "Apron"], { lists: [
    L("Washers", "washer", [4, 9], { "Washer": code("W", 1), "Capacity (lbs)": num(60, 450), "Cycles": num(900, 40000), "Under warranty": yes }),
    L("Routes", "route", [4, 8], { "Route": one(["A"]), "Driver": who, "Stops": num(5, 30) }, { key: (k) => `Route ${"ABCDEFGH"[k]}` }),
    L("Linen losses", "linen loss", [18, 36], { "Week of": D((k) => iso(D0 + k * 7 * 864e5)), "Customer": cust, "Item": item, "Pieces short": num(1, 60), "Billed": cash(5, 300) }, { log: true, links: { Customer: "customer", Item: "item" } }) ] }),
  foundry: sold(["Valve body 4in", "Pump housing", "Counterweight", "Manhole ring", "Gear blank"], { lists: [
    L("Patterns", "pattern", [10, 22], { "Pattern #": code("P", 1040, 3), "Customer": cust, "Casting": item, "Shelf": T((k, x) => `${x.pick(["A", "B"])}-${x.int(1, 20)}`), "Last poured": day(0, 300) }, { links: { Customer: "customer", Casting: "item" } }),
    L("Heat log", "heat", [24, 50], { "Heat": code("H", 5001), "Date": D((k) => iso(D0 + k * 3 * 864e5)), "Alloy": T((k, x) => x.pick(["304", "316", "4140", "8620"])), "Lbs": num(300, 4000), "Pour temp": num(2500, 3000), "Pattern": of("Patterns") }, { log: true, own: "Heat", links: { Pattern: "pattern" } }),
    L("Customer contacts", "contact customer", [8, 16], { "Customer": T((k, x) => x.customers[k % x.customers.length]), "Contact": T((k, x) => x.person()), "Phone": T((k, x) => `555-${x.int(100, 999)}-${x.int(1000, 9999)}`), "Email": T((k, x) => `buyer${k}@example.com`) }, { unique: "customers", links: { Customer: "customer" } }) ] }),
  "label printer": sold(["Roll label 2x3", "Roll label 4x6", "Shrink sleeve", "Wine label", "Tag stock"], { lists: [
    L("Dies", "die", [12, 26], { "Die": code("D-", 220), "Size": size, "Across": num(1, 8), "Teeth": num(48, 160), "Location": T((k, x) => `Drawer ${x.int(1, 12)}`), "Resharpened": day(0, 300) }),
    L("Press schedule", "press schedule", [16, 32], { "Ticket": code("", 88120), "Customer": cust, "Die": of("Dies"), "Press": one(["Mark Andy 2200", "Digital"]), "Feet": num(500, 40000), "Ship by": day(200, 340) }, { links: { Customer: "customer", Die: "die" }, own: "Ticket" }),
    L("Label prices", "price label", [5, 7], { "Size": T((k) => ["2x2", "2x3", "3x4", "4x4", "4x6", "5x7", "6x8"][k]) }, { grid: ["1,000", "2,500", "5,000", "10,000"], money: true }) ] }),
  "nursery wholesale": sold(["Boxwood 3gal", "Hydrangea 5gal", "Red maple 2in", "Arborvitae 6ft", "Daylily flat"], { lists: [
    L("Greenhouses", "greenhouse house", [5, 11], { "House": T((k) => `House ${k + 1}`), "Sq ft": num(2000, 12000), "Heated": yes, "Crop": item }, { links: { Crop: "item" } }),
    L("Spray record", "spray", [18, 40], { "Date": D((k) => iso(D0 + k * 5 * 864e5)), "House": of("Greenhouses"), "Product": one(["Avid", "Heritage", "Neem"]), "Oz used": N((k, x) => x.int(5, 90) / 10), "Applicator": who, "REI hours": num(4, 48) }, { log: true, links: { House: "greenhouse" } }),
    L("Digging list", "digging", [14, 26], { "Order": code("S", 700), "Customer": cust, "Plant": item, "Qty": num(1, 90), "Ship": day(210, 330), "Dug": yes }, { links: { Customer: "customer", Plant: "item" }, own: "Order" }) ] }),
  "hydraulic repair": sold(["Cylinder reseal", "Pump rebuild", "Hose 1/2 2wire", "Valve bench test", "Chrome rod ft"], { lists: [
    L("Work orders", "work order", [16, 34], { "WO #": code("", 7001), "Customer": cust, "Unit": one(["Cat 320 boom cyl", "JD 310 pump", "Skid steer valve"]), "In": day(0, 200), "Tech": who, "Hours": N((k, x) => x.int(2, 60) / 2), "Quoted": cash(150, 4800), "Approved": yes }, { links: { Customer: "customer" } }),
    L("Seal kits", "seal kit", [14, 30], { "Kit no": code("SK", 400, 5), "Fits": one(["Cat 320", "JD 310", "Bobcat S650"]), "Bin": T((k, x) => `${x.int(1, 9)}${x.pick(["A", "B"])}`), "Have": num(0, 14), "Cost": cash(12, 240), "From": sup }, { links: { From: "supplier" } }),
    L("Certifications", "certification", [6, 12], { "Employee": T((k) => `${FIRST[k]} ${LAST[k]}`), "Weld cert": yes, "Forklift expires": day(200, 700), "Hired": day(0, 100) }) ] }),
  "trailer builder": sold(["Utility 6x12", "Dump 7x14", "Car hauler 20ft", "Spare tire", "Ramp kit"], { lists: [
    L("Build sheet", "build", [12, 24], { "Trailer": code("TB26", 1, 1, 3), "Model": item, "Customer": cust, "Color": one(["Black", "Red", "Gray"]), "Started": day(100, 220), "Welder": who, "Done": yes }, { links: { Model: "item", Customer: "customer" }, color: "Yellow = sold" }),
    L("Axles in stock", "axle", [6, 12], { "Axle": code("AX", 35, 5), "Rated lbs": num(2000, 12000), "Count": num(0, 40), "Each": cash(120, 900) }),
    L("Warranty claims", "warranty claim", [8, 18], { "Claim": code("WC", 1, 1, 3), "Trailer": of("Build sheet"), "Problem": one(["Lights out", "Cracked weld", "Bad bearing"]), "Reported": day(200, 330), "Cost": cash(20, 900) }, { links: { Trailer: "build" }, own: "Claim" }) ] }),
  "candle maker": sold(["Pillar 3x6", "Votive 12pk", "Jar 8oz lavender", "Taper pair", "Tin 4oz"], { lists: [
    L("Fragrances", "fragrance", [8, 18], { "Fragrance": T((k) => ["Lavender", "Pine", "Clove", "Linen", "Fig", "Amber", "Sage", "Rose", "Cedar", "Peach", "Mint", "Vanilla", "Birch", "Lemon", "Plum", "Tobacco", "Rain", "Honey"][k]), "Load %": N((k, x) => x.int(4, 11)), "Flash point": num(140, 220), "Supplier": sup, "Oz on shelf": num(0, 320) }, { links: { Supplier: "supplier" } }),
    L("Pour log", "pour", [20, 44], { "Date": D((k) => iso(D0 + k * 2 * 864e5)), "Fragrance": of("Fragrances"), "Candle": item, "Poured": num(24, 480), "Rejects": num(0, 20) }, { log: true, links: { Fragrance: "fragrance", Candle: "item" }, months: true }),
    L("Craft shows", "show craft", [5, 12], { "Show": T((k) => ["Harvest Fair", "Spring Market", "Old Mill Days", "Winterfest", "Apple Fest", "River Walk", "Art on Main", "Founders Day", "Holly Trail", "County Fair", "Lake Days", "Quilt Week"][k]), "Booth fee": cash(40, 600), "Date": day(100, 340), "Sold": cash(200, 6000) }) ] }),
  "gasket cutter": sold(["Neoprene ring 4in", "Cork sheet cut", "EPDM strip", "Silicone washer", "Fiber flange 6in"], { lists: [
    L("Material rolls", "material roll", [10, 24], { "Roll no": code("", 5510), "Material": one(["Neoprene", "EPDM", "Silicone"]), "Durometer": num(40, 80), "Thick (in)": T((k, x) => x.pick(["1/16", "1/8", "3/16"])), "Feet": num(4, 100), "Cost ft": cash(1, 30) }),
    L("Steel rule dies", "die steel rule", [12, 28], { "Die no": code("", 301), "Customer": cust, "Part": item, "Rack": T((k, x) => `R${x.int(1, 6)}`), "Hits": num(100, 90000) }, { links: { Customer: "customer", Part: "item" }, sections: ["CUSTOMER OWNED", "OURS"] }),
    L("Quotes", "quote", [14, 30], { "Quote": code("Q26-", 1, 1, 3), "Customer": cust, "Part": item, "Qty": num(50, 9000), "Quoted": cash(40, 5000), "Sent": day(0, 300), "Won": yes }, { links: { Customer: "customer", Part: "item" } }) ] }),
  "uniform wholesale": sold(["Work shirt LS", "Cargo pant", "Hi-vis vest", "Polo", "Coverall"], { lists: [
    L("Embroidery files", "embroidery file", [10, 22], { "Design": code("EMB", 41), "Customer": cust, "Stitches": num(2000, 22000), "Thread colors": num(1, 9), "Digitized": day(0, 300) }, { links: { Customer: "customer" } }),
    L("Samples out", "sample", [10, 24], { "Sent": day(100, 300), "Customer": cust, "Style": item, "Size": one(["S", "M", "L", "XL"]), "Rep": who, "Returned": yes }, { log: true, links: { Customer: "customer", Style: "item" } }),
    L("Warehouse bins", "bin warehouse", [16, 34], { "Bin": T((k) => `${"ABCD"[k % 4]}-${String(Math.floor(k / 4) + 1).padStart(2, "0")}`), "Style": item, "Cases": num(0, 40), "Counted by": who }, { links: { Style: "item" } }) ] }),
  "dental lab": sold(["Zirconia crown", "PFM crown", "Full denture", "Night guard", "Surgical guide"], { lists: [
    L("Cases", "case", [18, 40], { "Case no": code("C", 9001), "Dentist": cust, "Work": item, "Shade": one(["A1", "A2", "B1", "C2"]), "In": day(150, 260), "Due": day(262, 330), "Tech": who, "Remake": yes }, { links: { Dentist: "customer", Work: "item" } }),
    L("Furnaces", "furnace", [3, 6], { "Furnace": T((k) => ["Programat 1", "Programat 2", "Sinter A", "Sinter B", "Wax burnout", "Press"][k]), "Max temp": num(1000, 1600), "Last calibrated": day(0, 300) }),
    L("Shade prices", "price", [4, 6], { "Unit": T((k) => ["Crown", "Bridge", "Veneer", "Inlay", "Onlay", "Implant"][k]) }, { grid: ["1", "2", "3", "6"], money: true }) ] }),
  "pallet maker": sold(["48x40 GMA new", "48x40 recycled", "42x42 drum", "Heat treat stamp", "Custom skid"], { lists: [
    L("Lumber loads", "lumber load", [12, 26], { "Load": code("L", 610), "Mill": sup, "Board feet": num(4000, 14000), "Paid per MBF": cash(280, 520), "Received": day(0, 300) }, { links: { Mill: "supplier" } }),
    L("Nailers", "nailer", [4, 9], { "Nailer": code("N", 1), "Pallets per hr": num(30, 160), "Operator": who, "Down": yes }),
    L("Trailer spots", "trailer spot", [8, 18], { "Trailer": code("", 5301), "At": cust, "Dropped": day(200, 300), "Empties": num(0, 500) }, { links: { At: "customer" } }) ] }),
  "cheese wholesale": sold(["Cheddar 40lb block", "Gouda wheel", "Brie 2.2lb", "Parm quarter", "Curds 5lb"], { lists: [
    L("Aging room", "aging", [12, 28], { "Wheel": code("AG", 130), "Cheese": item, "Made": day(0, 200), "Ready": day(220, 500), "Shelf": T((k, x) => `${x.int(1, 6)}-${x.pick(["L", "R"])}`), "Lbs": N((k, x) => x.int(40, 400) / 10) }, { links: { Cheese: "item" } }),
    L("Cooler temps", "cooler", [30, 60], { "Date": D((k) => iso(D0 + Math.floor(k / 2) * 864e5)), "Cooler": one(["Walk-in 1", "Walk-in 2"]), "AM": N((k, x) => x.int(330, 400) / 10), "PM": N((k, x) => x.int(330, 410) / 10), "Initials": T((k, x) => x.pick(["RS", "MK", "JT"])) }, { log: true, months: true }),
    L("Distributor pricing", "price distributor", [5, 10], { "Cheese": T((k, x) => x.items[k % 5] + (k > 4 ? " aged" : "")), "Case": cash(40, 200), "5 case": cash(38, 190), "Pallet": cash(30, 170) }) ] }),
  "glass shop": sold(["Tempered 1/4 sf", "Mirror 1/4 sf", "IGU sf", "Edge polish ft", "Shower door"], { lists: [
    L("Remnants", "remnant", [14, 32], { "Tag": code("G", 1, 1, 3), "Glass": one(["1/4 clear", "3/8 clear", "Mirror"]), "W (in)": N((k, x) => x.int(60, 700) / 10), "H (in)": N((k, x) => x.int(60, 700) / 10), "Rack": T((k, x) => `A${x.int(1, 5)}`) }),
    L("Measure appointments", "measure appointment", [12, 24], { "Date": D((k) => iso(D0 + (200 + k * 2) * 864e5)), "Time": one(["9:00 AM", "1:30 PM", "3:00 PM"]), "Customer": cust, "Who goes": who, "Deposit": cash(50, 900) }, { log: true, links: { Customer: "customer" } }),
    L("Breakage", "breakage", [10, 22], { "Day": D((k) => iso(D0 + k * 9 * 864e5)), "Glass": one(["1/4 clear", "Mirror"]), "Lites": num(1, 6), "Cost": cash(12, 700), "Whose fault": one(["Supplier", "Us", "Truck"]) }, { log: true }) ] }),
};

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** How this file writes a day, a number, a yes. */
function pen(r, x, { day = "iso", money = "cell", yes = "Yes" }) {
  const slash = (d, dmy, yy) => { const [y, m, dd] = d.split("-"); return `${+(dmy ? dd : m)}/${+(dmy ? m : dd)}/${yy ? y.slice(2) : y}`; };
  return (c, v, csv) => {
    if (v === "" || v == null) return "";
    if (c.s === "d") return day === "cell" && !csv ? { day: v } : day === "mdy" ? slash(v, false) : day === "dmy" ? slash(v, true) : day === "word" ? `${MON[+v.slice(5, 7) - 1]} ${+v.slice(8)}, ${v.slice(0, 4)}` : v;
    if (c.s === "$") return csv || money === "words" ? `$${v.toLocaleString("en-US", { minimumFractionDigits: 2 })}` : money === "bare" ? v : { money: v };
    if (c.s === "y") return v ? yes : yes === "x" ? "" : yes === "Y" ? "N" : "No";
    return csv ? String(v) : v;
  };
}
const truthOf = (c, v, yes) => (v === "" || v == null ? null : c.s === "y" && !v && yes === "x" ? null : v);

/** One list laid out on one tab, with what its owner did to it. */
function lay(list, lines, x, how) {
  const heads = Object.keys(list.cols), rows = [], truth = { noun: list.noun, headings: heads, lines: [], links: list.links ?? {} }, merges = [], write = pen(null, x, how), csv = how.csv;
  if (how.title) rows.push([x.shop], [how.title]);
  else if (how.over) rows.push([list.name]);
  if (how.gap && rows.length) rows.push([]);
  rows.push(heads);
  const spoil = how.tbd ? heads.find((h) => ["n", "d", "$"].includes(list.cols[h].s)) : null;
  lines.forEach((l, k) => {
    if (how.sections && k % Math.ceil(lines.length / how.sections.length) === 0) rows.push([how.sections[Math.floor(k / Math.ceil(lines.length / how.sections.length))]]);
    if (how.blanks && k && k % 9 === 0) rows.push([]);
    const cells = {}, line = heads.map((h, i) => {
      const c = list.cols[h], v = l[h]; cells[h] = truthOf(c, v, how.yes);
      if (h === spoil && k === 3) { cells[h] = { unread: how.tbd }; return how.tbd; }
      if (how.units && c.unit === undefined && c.s === "n" && h === how.units) return `${v} hrs`;
      return write(c, v, csv);
    });
    if (how.red && k % 6 === 2) line.forEach((c, i) => { line[i] = { v: c, red: true }; });
    if (how.struck && k === 5) line.forEach((c, i) => { line[i] = { v: c, struck: true }; });
    if (how.margin && k === 1) { while (line.length < heads.length + 1) line.push(""); line.push(how.margin); }
    rows.push(line); truth.lines.push({ at: rows.length, cells });
  });
  if (how.total) { const i = heads.findIndex((h) => ["n", "$"].includes(list.cols[h].s)); if (i > 0) { const line = heads.map(() => ""); line[0] = "Total"; line[i] = Math.round(lines.reduce((s, l, k) => s + (heads[i] === spoil && k === 3 ? 0 : l[heads[i]] || 0), 0) * 100) / 100; rows.push(line); } }
  if (how.legend) { rows.push([]); rows.push([how.legend]); }
  return { rows, truth, merges };
}
const csvText = (rows, d = ",") => rows.map((r) => r.map((c) => { const s = String(c ?? ""); return s.includes(d) || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s; }).join(d)).join("\r\n");

function shopOf(trade, def, seed) {
  const r = rng(seed), x = mk(r), files = [], truth = [], add = (file, ...ts) => { files.push(file); truth.push(...ts); };
  const shop = `${x.pick(LAST)} ${trade.split(" ").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ")}`;
  Object.assign(x, { shop, items: def.items, staff: Array.from({ length: 6 }, () => x.pick(FIRST)), customers: x.shuffle(CO).slice(0, 12).map((c) => `${c} ${x.pick(WHAT)}`), suppliers: x.shuffle(SUP).slice(0, 6), keys: {} });
  const nosales = x.chance(0.18), order = ["mdy", "cell", "word", "cell", "mdy", "dmy"], dayWay = () => x.pick(order);
  // ── what Hubris reads ──
  if (!nosales) {
    const heads = x.pick([["Invoice #", "Date", "Customer", "Item", "Qty", "Unit Price", "Amount"], ["Date", "Num", "Customer", "Product/Service", "Qty", "Sales Price", "Amount"], ["Invoice Date", "Invoice No", "Customer Name", "Description", "Quantity", "Rate", "Total"]]);
    let total = 0; const w = x.pick(["mdy", "iso"]), body = []; let inv = x.int(1000, 9000); const N_ = x.int(120, 260);
    const start = D0; for (let k = 0; k < N_; k += 1) { if (k % 3 === 0) inv += 1; const d = iso(start + Math.floor(k / 3) * 3 * 864e5), q = x.int(1, 60), p = x.money(3, 240), a = Math.round(q * p * 100) / 100; total += a; const [y, m, dd] = d.split("-"), ds = w === "mdy" ? `${m}/${dd}/${y}` : d, c = x.customers[(inv * 7) % x.customers.length]; const by = { i: String(inv), d: ds, c, t: def.items[k % def.items.length], q: String(q), p: p.toFixed(2), a: a.toFixed(2) }; body.push(heads.map((h) => (/^(Invoice #|Num|Invoice No)$/.test(h) ? by.i : /Date/.test(h) ? by.d : /Customer/.test(h) ? by.c : /Item|Product|Description/.test(h) ? by.t : /Qty|Quantity/.test(h) ? by.q : /Price|Rate/.test(h) ? by.p : by.a))); }
    const name = x.pick(["Sales 2026.csv", "invoices export.csv", "Sales by customer.csv", "QB sales detail.csv"]);
    add({ name, at: "2026-11-20", csv: csvText([heads, ...body]) }, { file: name, tab: null, what: "invoices", lines_n: N_, total: Math.round(total * 100) / 100 });
    if (x.chance(0.4)) add({ name: name.replace(".csv", " (1).csv"), at: "2026-11-20", csv: csvText([heads, ...body]) }, { file: name.replace(".csv", " (1).csv"), tab: null, what: "copy", of: name });
  }
  if (x.chance(0.55)) { const K = x.int(20, 50); let total = 0; const rows = [["Vendor", "Bill No", "Bill Date", "Item", "Qty", "Unit Cost", "Amount"], ...Array.from({ length: K }, (_, k) => { const q = x.int(1, 40), p = x.money(4, 90), a = Math.round(q * p * 100) / 100; total += a; return [x.suppliers[k % 6], `B${4000 + k}`, iso(D0 + k * 5 * 864e5), x.pick(["Bar stock", "Boxes", "Gloves", "Solvent"]), String(q), p.toFixed(2), a.toFixed(2)]; })]; add({ name: "Vendor bills.csv", at: "2026-11-18", csv: csvText(rows) }, { file: "Vendor bills.csv", tab: null, what: "bills", lines_n: K, total: Math.round(total * 100) / 100 }); }
  if (x.chance(0.35)) { const K = x.int(6, 16), rows = [["PO Number", "Supplier", "Order Date", "Item", "Qty Ordered", "Expected"], ...Array.from({ length: K }, (_, k) => [`PO-${800 + k}`, x.suppliers[k % 6], iso(D0 + (200 + k * 3) * 864e5), x.pick(["Bar stock", "Boxes", "Gloves"]), String(x.int(5, 900)), iso(D0 + (240 + k * 3) * 864e5)])]; add({ name: "Open purchase orders.csv", at: "2026-11-18", csv: csvText(rows) }, { file: "Open purchase orders.csv", tab: null, what: "purchase_orders", lines_n: K }); }
  // ── their own lists ──
  const lists = def.lists.map((list) => {
    const K = x.int(...list.count), heads = Object.keys(list.cols), lines = Array.from({ length: list.unique === "customers" ? Math.min(K, 12) : K }, (_, k) => Object.fromEntries(heads.map((h, i) => [h, i === 0 && list.key ? list.key(k) : { list, h, k }])));
    x.keys[list.name] = lines.map((l, k) => (typeof l[heads[0]] === "string" ? l[heads[0]] : list.cols[heads[0]].s === "t" && !["Customer"].includes(heads[0]) && !list.log ? (l[heads[0]] = list.cols[heads[0]].f(k, x)) : null)).filter(Boolean);
    return { list, lines };
  });
  for (const { list, lines } of lists) for (const l of lines) for (const h of Object.keys(l)) if (typeof l[h] === "object") l[h] = list.cols[h].f(l[h].k, x);
  const together = x.chance(0.45) ? x.int(2, 3) : 0, book = { name: x.pick(["Shop stuff.xlsx", `${shop}.xlsx`, "MASTER.xlsx", "Everything shop.xlsx"]), at: "2026-11-10", sheets: [] };
  lists.forEach(({ list, lines }, li) => {
    const heads = Object.keys(list.cols), dated = heads.filter((h) => list.cols[h].s === "d"), how = { day: dayWay(), money: x.pick(["cell", "cell", "words", "bare"]), yes: x.pick(["Yes", "Y", "x"]), title: x.chance(0.3) ? `${list.name} ${x.chance(0.4) ? "2026" : ""}`.trim() : null, over: x.chance(0.2), gap: x.chance(0.4), blanks: x.chance(0.25), total: x.chance(0.25), sections: list.sections ?? null, legend: list.color ?? null, red: Boolean(list.color), struck: x.chance(0.15), margin: x.chance(0.15) ? "ask Dale" : null, tbd: x.chance(0.25) ? x.pick(["TBD", "?", "call"]) : null };
    if (list.grid) {
      const rows = [], ts = []; if (how.title) rows.push([how.title]); rows.push([heads[0], ...list.grid]);
      for (const l of lines) { const line = [l[heads[0]]]; for (const top of list.grid) { const v = x.money(4, 300); line.push({ money: v }); ts.push({ at: rows.length + 1, cells: { side: l[heads[0]], top, box: v } }); } rows.push(line); }
      const file = `${list.name}.xlsx`; add({ name: file, at: "2026-06-01", sheets: [{ name: "Sheet1", rows }] }, { file, tab: "Sheet1", what: "own", noun: list.noun, grid: true, headings: [heads[0], ...list.grid], lines: ts, links: {} }); return;
    }
    if (list.months && x.chance(0.6)) {
      const day = dated[0], by = new Map(); for (const l of lines) { const m = MON[+l[day].slice(5, 7) - 1]; by.set(m, [...(by.get(m) ?? []), l]); }
      const file = `${list.name}${x.chance(0.5) ? " 2026" : ""}.xlsx`, sheets = [], ts = []; how.tbd = how.margin = null; how.title = null; how.day = x.pick(["cell", "mdy"]);
      // a month whose days are all under 13 proves nothing by itself; the file does where another month's do
      for (const [m, ls] of by) { const got = lay(list, ls, x, how); sheets.push({ name: m, rows: got.rows }); ts.push({ file, tab: m, what: "own", ...got.truth }); }
      if (x.chance(0.4)) { const side = heads[1], sums = new Map(); for (const l of lines) sums.set(l[side], (sums.get(l[side]) ?? 0) + 1); if (sums.size > 1) { sheets.push({ name: "Summary", rows: [["Row Labels", `Count of ${side}`], ...[...sums].map(([a, b]) => [a, b]), ["Grand Total", lines.length]] }); ts.push({ file, tab: "Summary", what: "nothing" }); } }
      settle(list, ts, how, lines); add({ name: file, at: "2026-11-12", sheets }, ...ts); return;
    }
    const got = lay(list, lines, x, how), tabbed = li < together;
    if (tabbed) { const t = { file: book.name, tab: list.name, what: "own", ...got.truth }; settle(list, [t], how, lines); book.sheets.push({ name: list.name, rows: got.rows }); truth.push(t); return; }
    if (x.chance(0.22) && !how.title) {
      const c = lay(list, lines, x, { ...how, csv: true, red: false, struck: false, legend: null, day: how.day === "cell" ? "iso" : how.day }), file = `${list.name.toLowerCase().replace(/ /g, "_")}.csv`, t = { file, tab: null, what: "own", ...c.truth };
      settle(list, [t], { ...how, day: how.day === "cell" ? "iso" : how.day }, lines); add({ name: file, at: "2026-11-02", csv: csvText(c.rows, x.chance(0.3) ? ";" : ",") }, t); return;
    }
    const file = `${list.name}${x.pick(["", "", " 2026", " - current", " updated"])}.xlsx`, sheets = [{ name: x.pick(["Sheet1", list.name.slice(0, 30)]), rows: got.rows }], tab = sheets[0].name, t = { file, tab, what: "own", ...got.truth }, more = [];
    // a second small table beside it, an empty column between
    if (x.chance(0.14) && !how.sections && !how.margin) {
      const w = Math.max(...got.rows.map((r_) => r_.length)) + 1, top = got.rows.findIndex((r_) => r_[0] === heads[0]), small = [["Shift", "Starts", "Lead"], ["Day", "6:00 AM", x.pick(x.staff)], ["Swing", "2:30 PM", x.pick(x.staff)], ["Night", "11:00 PM", x.pick(x.staff)]], ls = [];
      small.forEach((s, k) => { const row = got.rows[top + k] ??= []; while (row.length < w) row.push(""); row.push(...s); if (k) ls.push({ at: top + k + 1, cells: { Shift: s[0], Starts: s[1], Lead: s[2] } }); });
      more.push({ file, tab, what: "own", noun: ["shift", "lead", "start"], headings: small[0], lines: ls, links: {} });
    }
    if (x.chance(0.3)) { sheets.push({ name: "Sheet2", rows: [] }); more.push({ file, tab: "Sheet2", what: "nothing" }); }
    if (x.chance(0.12)) { sheets.push({ name: "Read me", rows: [[`${list.name} for ${shop}`], ["Keep this updated every Friday."], ["Ask the office before you delete a line."]] }); more.push({ file, tab: "Read me", what: "nothing" }); }
    settle(list, [t], how, lines); add({ name: file, at: "2026-11-05", sheets }, t, ...more);
    // the same file saved again, or an older one with fewer lines
    if (x.chance(0.3)) { const older = x.chance(0.5), cut = older ? got.rows.slice(0, got.truth.lines.at(-Math.max(2, Math.floor(lines.length / 5))).at) : got.rows, name = `Copy of ${file}`; if (!more.some((m) => m.noun)) add({ name, at: "2026-08-01", sheets: [{ name: tab, rows: cut }] }, { file: name, tab, what: "copy", of: file }); }
  });
  if (book.sheets.length) files.push(book);
  // enough to be a pile
  const fill = [["Employee list", ["employee", "staff"], ["Name", "Started", "Position", "Pay rate"], (k) => [`${FIRST[k]} ${LAST[k % 14]}`, { day: x.day(0, 300) }, x.pick(["Shop", "Office", "Driver"]), { money: x.money(17, 44) }]], ["Keys and alarm codes", ["key", "alarm"], ["Door", "Key no", "Who has one"], (k) => [["Front", "Back", "Office", "Yard gate", "Tool room", "Dock"][k % 6] + (k > 5 ? ` ${k}` : ""), `K${k + 1}`, x.pick(FIRST)]], ["Insurance and licenses", ["insurance", "license"], ["Policy", "With", "Renews", "Cost"], (k) => [["General liability", "Workers comp", "Auto", "Umbrella", "Business license", "Fire inspection", "Property", "Bond"][k], x.pick(["Erie", "Travelers", "City hall"]), { day: x.day(100, 400) }, { money: x.money(100, 9000) }]]];
  for (const [name, noun, heads, f] of fill) { if (files.length >= 8 && x.chance(0.5)) continue; const rows = [heads], ls = [], K = x.int(6, 8); for (let k = 0; k < K; k += 1) { const row = f(k); rows.push(row); ls.push({ at: rows.length, cells: Object.fromEntries(heads.map((h, i) => [h, row[i].day ?? row[i].money ?? row[i]])) }); } add({ name: `${name}.xlsx`, at: "2026-10-01", sheets: [{ name: "Sheet1", rows }] }, { file: `${name}.xlsx`, tab: "Sheet1", what: "own", noun, headings: heads, lines: ls, links: {} }); }
  while (files.length < 8) { const k = files.length; add({ name: `Book${k}.xlsx`, at: "2026-01-01", sheets: [{ name: "Sheet1", rows: [["call Dave back"]] }] }, { file: `Book${k}.xlsx`, tab: "Sheet1", what: "nothing" }); }
  return { name: shop, trade, files, truth };
}
/** A file whose days are all under 13 both ways proves no order: a careful person asks. */
function settle(list, ts, how) {
  if (how.day !== "mdy" && how.day !== "dmy") return;
  const cols = Object.entries(list.cols).filter(([, c]) => c.s === "d").map(([h]) => h), all = ts.flatMap((t) => t.lines ?? []).flatMap((l) => cols.map((h) => l.cells[h])).filter((v) => typeof v === "string"); if (all.some((d) => +d.slice(8) > 12) || !all.some((d) => +d.slice(8) !== +d.slice(5, 7))) return;
  for (const t of ts) { if (!t.lines) continue; t.ask = true; for (const l of t.lines) for (const h of cols) { const d = l.cells[h]; if (typeof d === "string" && d.slice(8) !== d.slice(5, 7)) { const swap = `${d.slice(0, 4)}-${d.slice(8)}-${d.slice(5, 7)}`; l.cells[h] = { either: [d, swap] }; } } }
}
export const pileShops = ({ seed = 1 } = {}) => Object.entries(TRADES).flatMap(([trade, def], i) => [0, 1].map((k) => shopOf(trade, def, seed * 1000 + i * 10 + k)));
