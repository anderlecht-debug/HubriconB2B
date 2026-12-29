/**
 * Invented shops for the reader of a pile, written by somebody who had not seen it (the format is book.mjs's). Once the exam; the reader has since been
 * worked on against these too, so the exam is ./exam.mjs.
 *
 *   freshShops(n = 20, seed = 1)               -> [{ name, trade, files, truth }], the same for the same seed
 *   node scripts/trial/pile/fresh.mjs          builds 40 shops from two seeds, sets every truth line beside the cell standing there, and counts
 *
 * The truth comes from the same rows that are laid out, so it is right by construction; check() reads the laid-out cells again by itself.
 * What the format leaves open, as it is stated here:
 *   headings    the headings as written, left to right. A heading over two rows ("Tested" over "Date") is "Tested Date".
 *   cells       a unit or a dollar sign is no part of a figure ("40 hrs" is 40); a percent is as shown (7% is 7); N/A, a dash and an empty box are null;
 *               "TBD", "?" and "call" are { unread }; numbers that only name something ("00417", a phone) are words; a merged box says the same of each of its lines.
 *   section     a name on a line alone has no heading, so it is in no line's cells.
 *   of          the newer file's name.  total: left out for a statement with money out and money in as two columns.
 *   hidden      true on the entry of a hidden tab: a table all the same, which readFile only names (marks.hidden_sheets).
 *   ask         true where a color or a crossing out is explained nowhere on the tab, or a day can be read two ways.
 */
import { bytesOf } from "./book.mjs";

// ------------------------------------------------------------------ chance, from a seed --
function chance(words) {
  let h = 1779033703 ^ words.length;
  for (const ch of words) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 4; i++) r();
  const o = {
    r, int: (x, y) => x + Math.floor(r() * (y - x + 1)), hit: (p) => r() < p, pick: (xs) => xs[Math.floor(r() * xs.length)],
    mix: (xs) => { const out = [...xs]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; },
  };
  return o;
}
const cut = (s, by = ",") => s.split(by).map((x) => x.trim()), to2 = (x) => Math.round(x * 100) / 100;
const plus = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const MONTHS = cut("January,February,March,April,May,June,July,August,September,October,November,December");
const said = (day) => `${MONTHS[+day.slice(5, 7) - 1]} ${+day.slice(8)}, ${day.slice(0, 4)}`;

// ------------------------------------------------------------------ what stands in a column --
// each is { k: words w, number n, money $, percent %, day d, yes/no y; f(shop, row, i) }
const g = (k, f, more) => ({ k, f, ...more });
const I = (a, b, step = 1) => g("n", (s) => a + step * s.c.int(0, Math.floor((b - a) / step)));
const D = (a, b, dp = 1) => g("n", (s) => Number((a + s.c.r() * (b - a)).toFixed(dp)));
const M = (a, b) => g("$", (s) => to2(b > 400 ? Math.round((a + s.c.r() * (b - a)) / 5) * 5 : a + s.c.r() * (b - a)));
const PC = (a, b) => g("%", (s) => s.c.int(a, b));
const P = (list) => g("w", (s) => s.c.pick(cut(list)), { few: cut(list).length < 6 });
const E = (list) => g("w", (s, row, i) => (s.order[list] ??= s.c.mix(cut(list)))[i], { most: cut(list).length });
const S = (before, from, pad = 0) => g("w", (s, row, i) => { const at = (s.from[before + from] ??= from + s.c.int(0, 180)); return before + String(at + i).padStart(pad, "0"); });
const DAY = (a, b) => g("d", (s) => s.days?.length ? s.days.shift() : plus(s.today, s.c.int(a, b)), { a, b });
const AFTER = (head, a, b) => g("d", (s, row) => (row[head] ? plus(row[head], s.c.int(a, b)) : null));
const Y = (p) => g("y", (s) => s.c.hit(p));
const NOTE = (list, p = 0.45) => g("w", (s) => (s.c.hit(p) ? s.c.pick(cut(list)) : null), { sparse: true });
const O = (gen, p = 0.2) => ({ ...gen, f: (s, row, i) => { const v = gen.f(s, row, i); return s.c.hit(p) ? null : v; }, sparse: true });
const Q = (gen, words = "TBD,?,TBD,tbd") => ({ ...gen, open: cut(words) });
const R = (key) => g("w", (s) => s.c.pick(s.rows[key])[0], { link: key });
const C = g("w", (s) => s.c.pick(s.cust), { link: "customer", who: true });
const IT = g("w", (s) => s.c.pick(s.items)[0], { link: "item" });
const SU = g("w", (s) => s.c.pick(s.supp), { link: "supplier" });
const ALL_C = g("w", (s, row, i) => s.cust[i], { link: "customer", who: true, most: 10 });
const ALL_IT = g("w", (s, row, i) => s.items[i][0], { link: "item", most: 9 });
const ALL_SU = g("w", (s, row, i) => s.supp[i], { link: "supplier", most: 6 });
const W = g("w", (s) => s.c.pick(s.people.slice(0, 7)), { link: "crew", person: true });
const ALL_W = g("w", (s, row, i) => s.people[i], { most: 7 });
const TEL = g("w", (s) => `${s.c.pick(["(614)", "(330)", "(503)", "(717)"])} 555-01${s.c.int(10, 99)}`);
const PERSON = g("w", (s) => `${s.c.pick(cut(FIRST))} ${s.c.pick(cut(LAST))}`);
const F = (k, f, more) => g(k, f, more);

const FIRST = "Alma,Bert,Cody,Denise,Earl,Fay,Gus,Hollis,Inez,Jamal,Kirsten,Lyle,Marcy,Ned,Opal,Percy,Quinn,Ruthie,Stan,Tova,Ursula,Vic,Wanda,Xavier,Yolanda,Zeke,Curtis,Bev";
const LAST = "Abbott,Brandvold,Cisneros,Dufresne,Eklund,Farrow,Gutierrez,Hatch,Ivers,Jankowski,Kessler,Lindqvist,Mabry,Nakamura,Ostrander,Pruitt,Quezada,Rasmussen,Stroud,Tillery,Underhill,Vance,Whitlock,Yoder,Zielinski";
const PLACE = "Ashby,Bellwood,Cedar Falls,Dry Creek,Eastgate,Fallbrook,Granite,Harbor,Ironwood,Juniper,Keystone,Lakeshore,Millbrook,Northfield,Oak Hollow,Pioneer,Quarry Hill,Riverbend,Summit,Three Rivers,Union,Valley,Westport";

// L: a list only this business keeps. [heading or its other wordings, what stands there, { u: unit, sum: adds up }]
const L = (key, nouns, files, n, cols, more = {}) => ({ key, what: "own", nouns: cut(nouns), files: cut(files, "|"), n, cols: cols.map(([h, gen, o]) => ({ heads: cut(h, "|"), gen, ...o })), ...more });
const G = (key, nouns, files, corner, sides, tops, base, k = "$", over = "") => ({ key, what: "own", grid: true, nouns: cut(nouns), files: cut(files, "|"), corner, sides: cut(sides), tops: cut(tops), base, k, over });
// B: a small one, kept beside or under another list, or on a hidden tab
const B = (nouns, heads, rows) => ({ nouns: cut(nouns), heads: cut(heads), rows: cut(rows, ";").map((r) => cut(r, "=")) });
const LOG = { log: true };

// ------------------------------------------------------------------ eighteen trades --
const TRADES = [
  { trade: "injection molding", shop: "Molding,Plastics,Precision Plastics", cust: "Lighting,Medical Devices,Outdoor Gear,Appliance,Pet Products,Irrigation", supp: "Resin,Polymers,Colorants,Tool & Die,Packaging",
    items: "28mm flip cap white:0.06,Drip emitter body:0.11,Pet bowl 6in:1.35,Lens cover clear:0.88,Handle grip black:0.42,Junction box lid:0.51,Syringe tray:0.94,Hose guide:0.37,Knob D-shaft:0.29,Battery door:0.33,Clip 3/8 gray:0.08",
    buys: "PP homopolymer:0.92,ABS natural:1.41,PC clear:2.35,Black masterbatch:3.1,Gaylord boxes:14.5", own: [
      L("press", "press,machine", "Press list|Presses|Machines on the floor", [6, 9], [["Press|Press #|Machine", E("Arburg 88,Toyo 200,Engel 300,Nissei 110,Milacron 440,Boy 55,Haitian 250,JSW 180,Sumi 75")], ["Tons|Tonnage|Clamp", I(55, 440, 5), { u: "tons" }], ["Barrel>Shot oz", D(1, 38)], ["Barrel>Screw dia", I(22, 80), { u: "mm" }], ["Robot|Has robot?", Y(0.5)], ["Where|Bay", P("Bay 1,Bay 2,Annex")], ["Last screw pull", Q(DAY(-700, -40))]]),
      L("mold", "mold,tool,tooling", "Mold book|Molds in the rack|TOOLING", [9, 14], [["Mold|Mold No.|Tool #", S("M-", 201)], ["Makes|Part it runs", IT], ["Owner|Belongs to", C], ["Cav.|Cavities", F("n", (s) => s.c.pick([1, 2, 4, 8, 16]))], ["Rack spot", F("w", (s) => `${s.c.pick(["A", "B", "C"])}${s.c.int(1, 6)}-${s.c.int(1, 4)}`)], ["Shots to date", I(4000, 900000, 500)], ["Condition", NOTE("vent flash on cav 3,new gate insert,needs polish,ok")]], { orange: "at the tool shop" }),
      L("setup", "setup,process,sheet", "Setup sheets|process settings", [7, 11], [["Mold", R("mold")], ["Press", R("press")], ["Melt|Melt temp", I(380, 560, 5), { u: "F" }], ["Pack psi", I(4000, 11000, 100)], ["Cycle|Cycle time", D(14, 58), { u: "sec" }], ["Regrind", PC(0, 25)], ["Watch out for", NOTE("sprue sticks,short shots cold,dry 4 hrs first,splay")]]),
      L("scrap", "scrap,reject", "Scrap log|rejects", [14, 24], [["Date|Day", DAY(-110, -2)], ["Press|Machine", R("press")], ["Mold", R("mold")], ["Reason|Why", P("short,flash,burn,splay,color off")], ["Pcs|Bad parts", I(6, 640), { sum: 1 }], ["Lbs", D(0.5, 44), { u: "lb", sum: 1 }], ["Tech|Who", W]], LOG),
      L("dryer", "dryer,resin,drying,material", "Dryer chart|drying temps", [5, 6], [["Resin", E("PP copoly,ABS natural,PC clear,Nylon 6/6,Acetal,PBT")], ["Temp F", I(160, 250, 5)], ["Hours|Dry time", I(2, 6), { u: "hrs" }], ["Max moisture %", D(0.01, 0.2, 2)]]),
      L("crew", "employee,tech,crew,training,people", "Techs and training|floor crew", [5, 7], [["Name|Tech", ALL_W], ["Shift", P("1st,2nd,3rd")], ["Lockout trained|LOTO", Y(0.7)], ["Forklift card expires", Q(DAY(-60, 500))], ["Rate|Hourly", M(18, 36)]]),
      L("toolwork", "repair,mold work,maintenance", "Mold repairs|sent out to tool shop", [6, 10], [["Mold #", R("mold")], ["Sent", DAY(-150, -10)], ["Shop|Who has it", SU], ["What for|Work needed", P("reweld parting line,replace ejector pins,polish cores,new hot tip,water leak")], ["Est.|Quote", Q(M(180, 4200), "TBD,?,waiting")], ["Back in house", O(AFTER("Sent", 5, 40), 0.35)]]),
      G("price", "price,pricing", "Cap pricing|price per M", "Part", "28mm cap,38mm cap,53mm cap,63mm cap,70mm cap", "5000,10000,25000,50000", [48, 9]) ],
    small: [B("color,masterbatch,ratio", "Color,Let-down", "Black=2;Safety red=4;White=3;Forest green=4"), B("shift", "Shift,Lead,Starts", "1st=Marlene=6:00am;2nd=Otis=2:00pm;3rd=Renee=10:00pm")] },
  { trade: "coffee roasting", shop: "Coffee Roasters,Roasting Co.,Coffee Works", cust: "Cafe,Bakery,Diner,Grocery Co-op,Espresso Bar,Inn", supp: "Green Importers,Coffee Traders,Bag & Label,Mill Works,Paper Goods",
    items: "House blend 5lb:46,Decaf 5lb:52,Ethiopia 12oz:13.5,Sumatra 12oz:12.75,Espresso No. 9 5lb:49.5,Cold brew coarse 5lb:44,French roast 2lb:21,Colombia 12oz:12.25,Sampler box:28,Holiday blend 12oz:14",
    buys: "Brazil natural 152lb:3.4,Colombia excelso 154lb:4.15,Sumatra 132lb:4.6,12oz kraft bags:0.31,Valve labels:0.06", own: [
      L("green", "green,lot,bean,coffee", "Green coffee lots|GREEN", [8, 12], [["Lot|Lot code", S("GC", 410)], ["Origin", P("Brazil Cerrado,Huila Colombia,Sidamo Ethiopia,Mandheling Sumatra,Antigua Guatemala")], ["Importer|Bought from", SU], ["Bags>In", I(4, 30), { sum: 1 }], ["Bags>Left", I(0, 4), { sum: 1 }], ["Cost lb|$/lb landed", M(2.9, 6.4)], ["Cup score", Q(D(80, 88), "?,not cupped,TBD")], ["Arrived", DAY(-240, -12)]], { struck: "used up" }),
      L("roast", "roast,batch", "Roast log|roaster log", [18, 30], [["Date|Roasted", DAY(-100, -1)], ["Batch", S("", 88, 5)], ["Green lot|Lot", R("green")], ["In lbs|Charge wt", D(15, 26), { u: "lb", sum: 1 }], ["Out lbs|Drop wt", F("n", (s, row) => to2(Object.values(row)[3] * 0.84)), { u: "lb", sum: 1 }], ["Drop temp", I(415, 455), { u: "F" }], ["Roaster|By", W], ["Taste", NOTE("a little baked,good,bright,smoky,redo")]], LOG),
      L("recipe", "blend,recipe", "Blend recipes|BLENDS dont share", [8, 11], [["Blend", P("House blend,Espresso No. 9,Cold brew,Holiday blend"), { merge: 1 }], ["Component|Bean", P("Brazil,Colombia,Sumatra,Ethiopia,Decaf Colombia")], ["Pct|Share", PC(10, 60)], ["Roast to", P("medium,full city,dark")]]),
      L("wholesale", "wholesale,account,delivery,route,standing", "Standing orders|weekly wholesale", [8, 10], [["Account|Cafe", ALL_C], ["Coffee|What they get", IT], ["Lbs a week|Weekly lbs", I(5, 80, 5), { u: "lb", sum: 1 }], ["Grind", P("whole bean,drip,espresso,coarse")], ["Drop day|Delivers", P("Mon,Tue,Thu,Fri")], ["Has our grinder", Y(0.4)]]),
      L("equip", "grinder,brewer,loaner,equipment", "Loaner equipment|brewers out", [6, 9], [["Serial", S("BR-", 7001)], ["Machine", P("Fetco 2131,Mahlkonig EK43,Bunn ICB,La Marzocco Linea")], ["At|Lent to", C], ["Out since", DAY(-900, -20)], ["Deposit|Deposit held", Q(M(50, 600), "TBD,?")], ["Last serviced", O(DAY(-300, -5), 0.3)]], { orange: "customer says it is broken" }),
      L("cupping", "cupping,sample,score", "Cupping notes|sample table", [6, 10], [["Sample #", S("S-", 30)], ["From", SU], ["Cupped", DAY(-120, -4)], ["Score", Q(D(78, 89), "?,redo")], ["Buy?|Buying", Y(0.35)], ["Notes", NOTE("blueberry,papery,clean and sweet,potato defect", 0.8)]]),
      L("cafes", "contact,customer,account", "Cafe contacts|who to call", [8, 10], [["Cafe|Account", ALL_C], ["Ask for", PERSON], ["Phone|Cell", TEL], ["Pays by", P("check,card,ACH")], ["Door code or note", NOTE("back door,ring twice,closed Mondays")]]),
      G("price", "price,wholesale", "Wholesale price sheet|2-26 pricing", "Coffee", "House,Decaf,Espresso,Single origin", "5 lb,25 lb,50 lb,100 lb", [9.8, 1.1]) ],
    small: [B("grind,setting", "Brew,Grind setting", "Drip=7;French press=9;Espresso=2;Aeropress=5"), B("bag,packaging", "Bag,Tare oz", "12oz kraft=0.6;2lb foil=1.4;5lb foil=2.3")] },
  { trade: "cabinet shop", shop: "Cabinet Co.,Custom Cabinets,Millwork", cust: "Homes,Builders,Kitchens & Baths,Remodeling,Design Studio,Properties", supp: "Hardwoods,Plywood Supply,Hinge & Slide,Finishes,Countertops",
    items: "Shaker base 24:285,Shaker wall 30:210,Vanity 36:640,Pantry tall 24:870,Island panel:195,Crown 8ft:46,Drawer box dovetail:62,Floating shelf 48:118,Lazy susan base:510,Toe kick 8ft:22",
    buys: "Maple ply 3/4:74,Blum slides 21in:28.5,Red oak 4/4 bf:5.2,Clear lacquer 5gal:188,Soft close hinge:3.15", own: [
      L("job", "job,project,kitchen", "Job board|JOBS|kitchens in progress", [9, 14], [["Job|Job No.", S("0", 412)], ["Client|Builder", C], ["What|Scope", P("full kitchen,master vanity,built-ins,mudroom lockers,office wall")], ["Species|Wood", P("maple,white oak,cherry,paint grade,walnut")], ["Stage|Where it's at", P("drawing,cutting,assembly,finishing,ready")], ["Install|Install date", Q(DAY(3, 90), "TBD,?,after drywall")], ["Bid", M(2200, 38000), { sum: 1 }], ["Deposit in", Y(0.7)]], { orange: "waiting on the client", struck: "cancelled" }),
      L("cutlist", "cut,cut list,part", "Cut list|cutlists", [12, 20], [["Job", R("job"), { merge: 1 }], ["Part", P("side,bottom,back,stretcher,shelf,door rail,door stile")], ["Qty", I(1, 24), { sum: 1 }], ["Size>W", D(1.5, 24, 2)], ["Size>L", D(10, 96, 2)], ["Material", P("3/4 maple ply,1/4 ply,4/4 oak,MDF")], ["Banded", Y(0.4)]]),
      L("finish", "finish,stain,color", "Finish recipes|stain book", [6, 8], [["Finish name|Color", E("Barnwood gray,Honey maple,Espresso,Natural oak,Dove white,Navy,Driftwood,Cherry 2")], ["Base", P("lacquer,conversion varnish,waterborne")], ["Mix", F("w", (s) => `${s.c.int(1, 5)} parts ${s.c.pick(["amber", "black", "burnt umber", "white"])}`)], ["Coats", I(2, 4)], ["Dry between|Dry time", I(1, 12), { u: "hrs" }], ["First used for", O(C, 0.3)]]),
      L("machine", "machine,saw,equipment", "Shop machines|MACHINES", [6, 8], [["Machine", E("SawStop 5hp,Altendorf slider,Edgebander,Widebelt 43,CNC router,Shaper 1,Shaper 2,Drum sander")], ["Bought", DAY(-4000, -300)], ["Paid", Q(M(1400, 62000), "?")], ["Volts", F("n", (s) => s.c.pick([208, 230, 460])), { u: "V" }], ["Dust drop", Y(0.8)]]),
      L("blade", "blade,sharpening,tooling", "Blades out for sharpening|sharpening", [7, 11], [["Blade|Tool", P("80T crosscut,24T rip,Dado set,Shaker cutter,Compression bit 3/8")], ["Off of|Machine", R("machine")], ["Went out", DAY(-120, -3)], ["Back", O(AFTER("Went out", 4, 18), 0.4)], ["Cost", O(M(14, 95), 0.3), { sum: 1 }]], LOG),
      L("hours", "hours,time,labor", "Shop hours|time by job", [14, 24], [["Date", DAY(-60, -1)], ["Who|Name", W], ["Job #", R("job")], ["Hrs|Hours", D(1, 9), { u: "hrs", sum: 1 }], ["Doing", P("cutting,assembly,sanding,spraying,install")]], LOG),
      L("crew", "employee,crew,people", "Crew|shop guys", [5, 7], [["Name", ALL_W], ["Role", P("bench,finisher,installer,apprentice")], ["Start date|Started", DAY(-3500, -60)], ["Rate|$/hr", M(19, 41)], ["Respirator fit test", Q(DAY(-300, 200), "?,overdue")]]),
      G("price", "price,pricing,door", "Door pricing|door price grid", "Height", "18,24,30,36,42", "12 wide,15 wide,18 wide,24 wide", [96, 11]) ],
    small: [B("reveal,overlay,standard", "Door style,Overlay in", "Full overlay=0.75;Half overlay=0.375;Inset=0"), B("lumber,rack", "Rack,Holds", "R1=maple;R2=white oak;R3=offcuts;R4=walnut")] },
  { trade: "commercial laundry supply", shop: "Laundry Supply,Wash Systems,Laundry Equipment", cust: "Hotel,Nursing Home,Coin Laundry,Linen Service,Athletic Club,Hospital", supp: "Chemical,Washer Parts,Textiles,Pump,Hanger",
    items: "Alkali builder 5gal:64,Sour/soft 5gal:58,Peristaltic tube #6:14.5,Lint screen 50lb:88,Door gasket HX75:132,Bleach 15gal:71,Laundry cart 12bu:240,Net bags 24x36:6.25,Drive belt B86:27,Steam valve:310",
    buys: "Sodium hydroxide drum:210,Poly pails 5gal:4.4,Washer bearing kit:166,Cart casters:9.25,Dosing pump head:75", own: [
      L("machine", "washer,machine,dryer", "Machines in the field|washers we look after", [9, 14], [["Serial|Serial No.", S("HX", 50210)], ["Site|Location", C], ["Make", P("Milnor,UniMac,Speed Queen,Huebsch,Dexter")], ["Cap.|Pounds", F("n", (s) => s.c.pick([20, 40, 60, 80, 125])), { u: "lb" }], ["Heat", P("steam,gas,electric")], ["Installed", DAY(-3000, -90)], ["Under warranty", Y(0.35)]]),
      L("dosing", "dosing,formula,wash,program", "Wash formulas|dose settings", [8, 12], [["Site", C, { merge: 1 }], ["Load type|Formula", P("white sheets,towels,colors,kitchen rags,gowns")], ["Oz per cwt>Builder", D(2, 9)], ["Oz per cwt>Bleach", D(0, 6)], ["Oz per cwt>Sour", D(0.5, 3)], ["Temp", I(110, 165, 5), { u: "F" }]]),
      L("service", "service,call,ticket,repair", "Service calls|call log", [16, 26], [["Called in|Date", DAY(-120, -1)], ["Ticket", S("SC-", 3300)], ["Customer", C], ["Machine serial", R("machine")], ["Problem|Complaint", P("won't drain,leaking door,no steam,bearing noise,error E11,not dosing")], ["Tech", W], ["Time on site", D(0.5, 6), { u: "hrs", sum: 1 }], ["Billed", O(M(95, 780), 0.3), { sum: 1 }]], { log: true, orange: "parts on order" }),
      L("route", "route,delivery,stop", "Delivery routes|chem routes", [10, 10], [["Stop|Account", ALL_C], ["Truck day", P("Monday,Wednesday,Friday")], ["Every|Weeks between", I(1, 4), { u: "wks" }], ["Usual drop", IT], ["Dock", Y(0.4)], ["Tell the driver", NOTE("use freight elevator,sign in at front,empties behind boiler room")]]),
      L("van", "van,truck,vehicle", "Vans|vehicles", [4, 6], [["Van|Unit", E("Van 1,Van 2,Van 3,Box truck,Old Transit,Sprinter")], ["Driver|Assigned to", W], ["Plate", F("w", (s) => `${s.c.pick(["JKL", "HTR", "GZM"])}-${s.c.int(1000, 9999)}`)], ["Odometer|Miles", I(22000, 210000, 10), { u: "mi" }], ["Oil due at", I(60000, 220000, 500)], ["Tags expire", Q(DAY(-20, 330))]]),
      L("crew", "tech,employee,crew", "Techs|service techs", [4, 7], [["Tech", ALL_W], ["Phone", TEL], ["Boiler license", O(S("BL", 6100), 0.4)], ["Lic. expires", Q(O(DAY(10, 700), 0.4))], ["On call", P("wk 1,wk 2,wk 3")]]),
      L("pumps", "dispenser,pump,loaner", "Dispensers on loan|pump tracker", [7, 10], [["Pump ID", S("P", 610)], ["Where", C], ["Heads", I(2, 8)], ["Squeeze tube changed", Q(DAY(-200, -5), "?,never")], ["Our cost", M(220, 1150), { sum: 1 }]]),
      L("contract", "contract,agreement", "PM contracts|maintenance agreements", [6, 9], [["Agreement #", S("PM-", 70)], ["Account|Customer", C], ["Machines covered", I(1, 14)], ["Per month", M(45, 890), { sum: 1 }], ["Renews", Q(DAY(-15, 340), "TBD,month to month")], ["Auto renew", Y(0.6)]]) ],
    small: [B("error,code", "Error,Means", "E11=door switch;E24=no fill;E30=drain blocked;E41=over temp"), B("rate,labor", "Labor,Per hour", "Shop=85;Field=118;After hours=165")] },
  { trade: "foundry", shop: "Foundry,Castings,Iron Works", cust: "Pump,Tractor Parts,Valve,Rail Supply,Stove Works,Machine", supp: "Alloys,Sand & Binder,Scrap Metals,Refractory,Pattern",
    items: "Pump volute 6in:148,Bearing cap 319:23.5,Gear blank 12in:96,Counterweight 40lb:52,Valve body 2in:41,Stove door:67,Bracket LH:18.75,Bracket RH:18.75,Pulley 8in:39,Manhole ring:122",
    buys: "Pig iron ton:540,Silica sand ton:62,356 ingot lb:1.48,Phenolic binder drum:690,Ceramic sleeves:3.9", own: [
      L("pattern", "pattern,corebox", "Pattern shop index|PATTERNS", [9, 14], [["Pattern|Pattern No.", S("PT-", 1100)], ["Casting", IT], ["Belongs to|Customer", C], ["Made of", P("wood,aluminum,urethane,iron")], ["Cores", I(0, 5)], ["Shelf", F("w", (s) => `${s.c.pick(["N", "S", "Loft"])} ${s.c.int(1, 30)}`)], ["Last poured", Q(DAY(-1400, -5), "?,before 2019")]], { struck: "scrapped or sent back" }),
      L("heat", "heat,melt,pour", "Heat log|melt sheet", [16, 26], [["Heat #|Heat", S("H", 5520)], ["Poured|Date", DAY(-110, -1)], ["Alloy", P("356 alum,class 30 gray,ductile 65-45,silicon bronze")], ["Pattern", R("pattern")], ["Charge lbs", I(180, 1900, 10), { sum: 1, u: "lbs" }], ["Tap temp", I(1320, 2650, 5), { u: "F" }], ["Chemistry %>Si", D(1.6, 7.3, 2)], ["Chemistry %>C", D(0.02, 3.6, 2)], ["Melter", W]], LOG),
      L("defect", "defect,scrap,casting", "Casting defects|scrap castings", [12, 20], [["Date", DAY(-100, -2)], ["Heat", R("heat")], ["Casting|Part", IT], ["Defect", P("porosity,cold shut,misrun,sand inclusion,shift")], ["No. bad|Pcs scrapped", I(1, 36), { sum: 1 }], ["Remelt", Y(0.8)]], LOG),
      L("furnace", "furnace,oven,equipment", "Furnaces and ovens|melt deck equipment", [5, 6], [["Furnace", E("Induction A,Induction B,Crucible 1,Crucible 2,Core oven,Heat treat")], ["Holds", I(150, 3000, 50), { u: "lb" }], ["Lining put in", DAY(-300, -8)], ["Heats on lining", I(8, 210)], ["Next reline", Q(DAY(5, 160), "TBD,?")]]),
      L("certs", "certificate,cert,license,training", "Certs|crane and ladle certs", [7, 11], [["Employee", W], ["Cert|Ticket", P("Overhead crane,Ladle,Forklift,Respirator fit,First aid")], ["Got it", DAY(-900, -100)], ["Good until", Q(AFTER("Got it", 600, 1100), "TBD,?")], ["Paid by us", Y(0.8)]]),
      L("permit", "permit,compliance,filing", "Permits|air and storm water", [5, 6], [["Permit", E("Title V air,Storm water NOI,Hazmat registration,Fire marshal,Used sand disposal,Boiler certificate")], ["Agency", P("State EPA,County,City fire,Federal EPA")], ["Number", S("WX", 90210)], ["Expires", Q(DAY(-30, 900), "TBD,pending")], ["Fee", O(M(60, 2400), 0.2), { sum: 1 }]]),
      L("quote", "quote,rfq,estimate", "RFQs|castings quoted", [8, 13], [["RFQ", S("Q", 860)], ["Who asked|Company", C], ["Casting wt", D(2, 140), { u: "lbs" }], ["EAU|Yearly qty", I(50, 12000, 50)], ["Our price ea", Q(M(9, 380), "TBD,no bid")], ["Won", O(Y(0.4), 0.3)], ["Sent out", DAY(-160, -4)]]),
      G("price", "price,pricing", "Price per lb|gray iron pricing", "Casting weight", "under 5 lb,5 to 20 lb,20 to 75 lb,over 75 lb", "25,100,500,1000", [4.9, 0.55]) ],
    small: [B("sand,test", "Sand test,Target", "Moisture=3.2;Permeability=110;Green strength=22"), B("alloy,surcharge", "Alloy,Surcharge", "356=0.12;Bronze=0.55;Ductile=0.09")] },
  { trade: "label printing", shop: "Label Co.,Label & Tag,Print Works", cust: "Winery,Hot Sauce,Nutrition,Brewing,Soap Co.,Farms", supp: "Film,Inks,Adhesive Papers,Die Cutting,Cores",
    items: "BOPP 3x5 roll:88,Wine front 4x3.5:142,Kraft hang tag M:96,Neck band M:61,UPC 2x1 roll:19,Tamper seal M:44,Beer can wrap M:118,Clear oval 2x3:79,Freezer 4x6 roll:52",
    buys: "White BOPP 13in msi:0.44,Estate paper msi:0.71,Process cyan 5lb:58,3in cores:0.39,Laminate gloss msi:0.21", own: [
      L("die", "die,cutting die", "Die library|DIES", [10, 14], [["Die|Die #", S("D", 340)], ["Shape", P("rectangle,oval,circle,custom,arch")], ["Across", D(0.75, 8, 3), { u: "in" }], ["Around", D(0.75, 11, 3), { u: "in" }], ["Teeth|Gear teeth", I(64, 128, 4)], ["Impressions|Hits so far", I(20000, 2400000, 1000)], ["State", NOTE("dull on corner,resharpened,nick lane 2")]], { orange: "out at the die maker" }),
      L("ticket", "job,ticket,press", "Press schedule|job tickets", [10, 16], [["Ticket|Job", S("00", 7718)], ["Customer|For", C], ["Label", IT], ["Die", R("die")], ["Colors", I(1, 8)], ["Feet|Run ft", I(600, 24000, 100), { sum: 1 }], ["Ship by|Due", Q(DAY(1, 40), "TBD,hold,?")], ["Proof ok'd", Y(0.65)]], { orange: "hot, run first" }),
      L("plate", "plate", "Plates on file|plate storage", [8, 12], [["Plate set", S("PL-", 2050)], ["Whose", C], ["Colors in set", I(1, 6)], ["Made", DAY(-1200, -10)], ["Drawer", F("w", (s) => `Dr ${s.c.int(1, 24)}`)], ["Still good", Y(0.8)]]),
      L("ink", "ink,color,pms", "Ink mixes|PMS formulas", [6, 8], [["PMS|Color", E("PMS 185,PMS 286,PMS 347,PMS 871 gold,Warm red,PMS 021,PMS 7406,Reflex blue")], ["Parts>Yellow", D(0, 12)], ["Parts>Red", D(0, 12)], ["Parts>Blue", D(0, 12)], ["Anilox", I(200, 900, 50), { u: "lpi" }], ["Mixed for", O(C, 0.25)]]),
      L("waste", "waste,spoilage,press", "Press waste|waste log", [14, 22], [["Date", DAY(-95, -1)], ["Ticket", R("ticket")], ["Press", P("Mark Andy,Nilpeter,Digital")], ["Setup ft", I(90, 900, 10), { sum: 1, u: "ft" }], ["Bad ft", I(0, 1500, 10), { sum: 1, u: "ft" }], ["Cause", P("registration,web break,color match,splice")], ["Operator", W]], LOG),
      L("crew", "operator,employee,people", "Press operators|people", [4, 7], [["Operator", ALL_W], ["Runs", P("Mark Andy,Nilpeter,Digital,finishing")], ["Hired", DAY(-3200, -40)], ["Vacation left", D(0, 15), { u: "days" }], ["Can train", Y(0.3)]]),
      L("sample", "sample", "Samples out|sample requests", [7, 11], [["Sent to|Company", C], ["Mailed", DAY(-70, -2)], ["What|Sample of", P("matte BOPP,estate cream,soft touch,foil stamp,clear film")], ["Heard back", Y(0.4)], ["Followed up by", W]]),
      G("price", "price,pricing,label", "Label price grid|price per thousand", "Size", "1x2,2x3,3x5,4x6,6x8", "1M,5M,10M,25M,50M", [130, 21], "$", "Thousands ordered") ],
    small: [B("adhesive", "Adhesive,Lowest temp F", "All temp=20;Freezer=-20;Removable=40"), B("rewind,unwind", "Position,Copy comes off", "1=top first;2=bottom first;3=right side first;4=left side first")] },
  { trade: "nursery wholesale", shop: "Nursery,Growers,Tree Farm", cust: "Garden Center,Landscaping,Parks Dept,Golf Club,Lawn & Tree,Stone & Garden", supp: "Liners,Pots,Bark & Soil,Fertilizer,Irrigation",
    items: "Boxwood 3gal:18.5,Emerald arborvitae 5ft:42,Hydrangea 2gal:14.25,Red maple 2in cal:165,Daylily 1gal:5.75,Knockout rose 3gal:17,Dwarf fountain grass 1gal:6.1,Serviceberry 6ft:78,Hosta 1gal:6.4,Blue spruce 5ft:88",
    buys: "Boxwood liner:1.1,3gal pots:0.62,Pine bark yd:24,Osmocote 50lb:81,Burlap 36in:0.9", own: [
      L("house", "greenhouse,hoop,house,block", "Hoop houses|HOUSES and blocks", [6, 9], [["House|Block", E("Hoop 1,Hoop 2,Hoop 3,Glass house,Field A,Field B,Shade 1,Shade 2,Cold frame")], ["Sq ft|Size", I(1200, 21000, 100), { u: "sq ft" }], ["Heated", Y(0.4)], ["Plastic put on", O(DAY(-1400, -60), 0.3)], ["Zones", I(1, 6)]]),
      L("crop", "crop,plant,production,plan", "Crop plan|what's planted where", [12, 18], [["Plant|Variety", IT], ["House", R("house"), { merge: 1 }], ["Potted", DAY(-260, -20)], ["Count|How many", I(80, 4200, 20), { sum: 1 }], ["Lost", O(I(0, 160), 0.3), { sum: 1 }], ["Ready|Saleable", Q(AFTER("Potted", 200, 420), "TBD,next spring,?")]], { orange: "looks rough, check" }),
      L("spray", "spray,pesticide,chemical", "Spray record|SPRAY LOG", [14, 24], [["Date|Sprayed", DAY(-140, -1)], ["Where", R("house")], ["Product|Used", P("Daconil,Bifenthrin,Neem oil,Subdue Maxx,Round Up")], ["Rate|oz/100", D(1, 32), { u: "oz" }], ["Gal used", I(5, 200, 5), { sum: 1 }], ["REI|Keep out", F("n", (s) => s.c.pick([4, 12, 24, 48])), { u: "hrs" }], ["Applicator|By", W]], LOG),
      L("crew", "applicator,employee,crew,license", "Crew and licenses|crew list", [5, 7], [["Name", ALL_W], ["H-2A", Y(0.5)], ["Applicator lic", O(S("PA-", 4400), 0.5)], ["Lic good to", Q(O(DAY(-20, 800), 0.4))], ["Pay", M(15, 27)], ["Drives truck", Y(0.4)]]),
      L("truck", "truck,delivery,load", "Truck loads|deliveries this season", [10, 16], [["Going out|Date", DAY(-50, 12)], ["Truck", P("24ft box,Flatbed,Landscape trailer,Hired")], ["Drop|Customer", C], ["Carts", I(2, 26), { sum: 1 }], ["Freight $", O(M(75, 900), 0.2), { sum: 1 }], ["Driver", W]], { log: true, struck: "cancelled" }),
      L("avail", "availability,reserve,hold", "Tagged and held|HOLDS", [8, 12], [["Tag", S("T-", 900)], ["Held for", C], ["Plant", IT], ["Qty held", I(5, 240, 5), { sum: 1 }], ["Hold until", Q(DAY(2, 120), "?,their call,TBD")], ["Deposit", Y(0.5)]]),
      L("irrig", "irrigation,water,zone", "Water zones|irrigation timer", [6, 9], [["Zone", S("Z", 10)], ["Waters", R("house")], ["Minutes", I(4, 45), { u: "min" }], ["Start times", P("5am,5am and 2pm,6am,noon")], ["Head", P("drip,mist,impact,boom")], ["Broken?", Y(0.2)]]),
      G("price", "price,discount,pricing", "Spring price list|volume prices", "Pot", "1 gal,2 gal,3 gal,5 gal,7 gal", "1-24,25-99,100-249,250 up", [22, 2.5]) ],
    small: [B("soil,mix", "Mix part,Percent", "Bark=65;Peat=20;Sand=10;Compost=5"), B("frost,date", "Zone,Last frost", "5b=mid May;6a=early May;6b=late April")] },
  { trade: "hydraulic repair", service: true, shop: "Hydraulics,Cylinder Repair,Fluid Power", cust: "Excavating,Farms,Logging,Waste Hauling,Paving,Marine", supp: "Seals,Chrome Rod,Hose & Fitting,Honed Tube,Pumps",
    items: "Cylinder reseal:285,Rod rechrome:640,Hose assembly 1/2:58,Pump rebuild:1450,Bench test:95,Honing:220,Gland nut:74,Hose assembly 1in:131,Valve bank rebuild:980",
    buys: "Seal kit 3in:41,Chrome rod 2in ft:38,JIC fitting -8:4.2,Honed tube 4in ft:62,Hyd oil 55gal:640", own: [
      L("wo", "work order,job,repair", "Work orders|repairs in shop", [11, 17], [["WO|WO #", S("0", 2210)], ["Customer|Whose", C], ["Unit|What came in", P("dump cylinder,boom cylinder,gear pump,outrigger,steering cyl,log loader valve")], ["Came in|Rec'd", DAY(-60, -2)], ["Stage", P("teardown,waiting ok,machining,assembly,done")], ["Quoted", Q(M(180, 5200), "TBD,?,not yet"), { sum: 1 }], ["Promised", Q(AFTER("Came in", 6, 40), "ASAP,TBD")], ["Tag color", P("red,blue,green")]], { orange: "machine is down, rush" }),
      L("teardown", "teardown,inspection,finding", "Teardown findings|inspection sheets", [9, 14], [["WO", R("wo"), { merge: 1 }], ["Part looked at", P("rod,barrel,piston,gland,clevis pin")], ["Found", P("scored,bent,pitted chrome,ok,cracked weld")], ["Measured>Bore", D(1.5, 8, 3)], ["Measured>Rod", D(1, 5, 3)], ["Replace", Y(0.5)]]),
      L("bench", "test,bench,pressure", "Bench tests|test stand log", [12, 20], [["Tested|Date", DAY(-100, -1)], ["WO #", R("wo")], ["PSI|Test psi", I(1500, 5000, 100), { u: "psi" }], ["Held for", I(2, 20), { u: "min" }], ["Drift in.", D(0, 0.4, 2)], ["Result", P("good,weeps,failed")], ["Tester", W]], LOG),
      L("gauge", "gauge,calibration,instrument", "Gauge calibration|mics and gauges", [6, 9], [["Gauge", E("0-3000 psi,0-5000 psi,Bore gauge 2-6,OD mic 0-1,OD mic 1-2,Flow meter,Torque wrench,Snap gauge")], ["Serial", S("G", 330)], ["Last cal", DAY(-420, -20)], ["Due again", Q(AFTER("Last cal", 365, 366), "?,TBD")], ["Off by", D(0, 1.5, 2)], ["In use", Y(0.85)]]),
      L("hose", "hose,crimp,setting", "Crimp chart|hose crimper settings", [6, 8], [["Hose", E("1/4 2-wire,3/8 2-wire,1/2 2-wire,1/2 4-wire,3/4 4-wire,1in 4-wire,5/8 suction,1/4 thermo")], ["Die set", P("16M,19M,23M,31M,39M")], ["Crimp OD", D(0.6, 1.9, 3), { u: "in" }], ["Max psi", I(1250, 6000, 250)]]),
      L("loan", "loaner,rental,rented", "Loaner cylinders|rentals out", [6, 9], [["Unit #", S("LN-", 15)], ["Out to", C], ["Went out", DAY(-80, -3)], ["Due back", Q(AFTER("Went out", 7, 60), "?,TBD")], ["Per week", M(40, 350), { sum: 1 }], ["Returned", Y(0.4)]]),
      L("crew", "mechanic,employee,crew", "Mechanics|who can do what", [4, 7], [["Mechanic", ALL_W], ["Does", P("cylinders,pumps,hoses,machining")], ["Welding cert", Y(0.4)], ["Cert runs out", Q(O(DAY(-40, 600), 0.4))], ["Rate", M(22, 44)]]),
      L("warranty", "warranty,comeback,claim", "Comebacks|warranty", [6, 9], [["Orig WO", R("wo")], ["Customer", C], ["Brought back", DAY(-90, -3)], ["Complaint", P("leaks at gland,slow,drifts,noisy")], ["Our fault", O(Y(0.5), 0.2)], ["Cost us", Q(M(35, 1600), "?,TBD"), { sum: 1 }]]) ],
    small: [B("oil,fluid", "Oil,Tank", "AW32=1;AW46=2;AW68=3;Bio=4"), B("torque", "Gland size,Torque ft lb", "2in=150;3in=250;4in=400;5in=600")] },
  { trade: "trailer building", shop: "Trailer Mfg,Trailers,Trailer Works", cust: "Lawn Service,Equipment Rental,Powersports,Hauling,Fence Co.,Trailer Sales", supp: "Steel,Axle & Hub,Tire,Lumber,Wiring",
    items: "6x12 utility:1850,7x16 tandem:3950,Dump 7x14:9800,Car hauler 18ft:5200,Gooseneck 25ft:13400,Ramp gate:285,Spare tire kit:165,Tool box tongue:220,Tilt deck 20ft:8900",
    buys: "3x2 angle 20ft:46,7k axle:415,ST235 tire:118,2x8 treated 16ft:21.5,LED light kit:39", own: [
      L("build", "build,trailer,unit,production", "Build schedule|trailers on the line", [9, 14], [["VIN last 6|Unit", S("0", 34811)], ["Model", IT], ["Going to|Dealer", C], ["Station", P("frame,paint,wiring,deck,done")], ["Started", DAY(-45, -1)], ["Out the door", Q(DAY(2, 50), "TBD,?")], ["Color", P("black,gray,red,charcoal")], ["Paid for", Y(0.4)]], { orange: "short parts", struck: "order cancelled" }),
      L("weld", "weld,welder,certification", "Welder certs|weld tests", [6, 9], [["Welder", W], ["Process", P("MIG,flux core,TIG")], ["Position", P("2F,3G,4F")], ["Tested", DAY(-600, -20)], ["Good thru", Q(AFTER("Tested", 180, 730), "?,retest")], ["Passed", Y(0.85)]]),
      L("bom", "bill of materials,bom,parts,material", "What goes in each trailer|BOMs", [12, 18], [["Trailer", IT, { merge: 1 }], ["Part", P("3x2 angle,axle,tire,coupler,light kit,2x8 treated,safety chain")], ["How many", I(1, 14)], ["Ft each", O(D(2, 24), 0.4), { u: "ft" }], ["Buy from", SU]]),
      L("steel", "steel,rack,cutoff", "Steel rack map|racks", [7, 10], [["Rack", S("R", 1)], ["Shape", P("angle,channel,tube,flat,I-beam")], ["Dims>Size", P("3x2,4in,2x2,6in")], ["Dims>Wall", P("3/16\",1/4\",11 ga")], ["Sticks", I(0, 60), { sum: 1 }], ["Full length", F("n", (s) => s.c.pick([20, 24, 40])), { u: "ft" }]]),
      L("machine", "equipment,machine,tool", "Shop equipment|EQUIPMENT", [6, 8], [["Item", E("Miller 252,Lincoln 350,Ironworker,Plasma table,Paint booth,Cold saw,Forklift 1,Air compressor")], ["Serial no.", O(S("LX", 88100), 0.2)], ["Owned since", DAY(-3600, -200)], ["Worth", Q(M(900, 68000), "?")], ["Leased", Y(0.2)]]),
      L("maint", "maintenance,service,repair", "Equipment maintenance|fixed what when", [10, 16], [["When|Date", DAY(-200, -2)], ["Machine", R("machine")], ["Did", P("changed liner,new filter,greased,replaced belt,drained tank,new tip")], ["Down for", D(0, 9), { u: "hrs", sum: 1 }], ["Spent", O(M(8, 640), 0.3), { sum: 1 }], ["Who", W]], LOG),
      L("warranty", "warranty,claim", "Warranty claims|WARRANTY", [7, 11], [["Claim", S("W", 118)], ["Dealer", C], ["Trailer", R("build")], ["Problem", P("lights out,cracked weld,bad bearing,paint peel,ramp spring")], ["Opened", DAY(-150, -4)], ["Paid out", Q(M(25, 900), "TBD,?"), { sum: 1 }], ["Closed", Y(0.55)]]),
      L("dealer", "dealer,contact", "Dealers|dealer contacts", [8, 10], [["Dealer", ALL_C], ["Contact", PERSON], ["Phone", TEL], ["Discount", PC(5, 22)], ["Floor plan", Y(0.5)], ["Keeps on lot", I(0, 14), { sum: 1 }]]) ],
    small: [B("tire,pressure", "Tire,PSI", "ST205=65;ST225=80;ST235=80;LT245=95"), B("paint,color", "Paint,Code", "Black=BK-9;Gray=GR-3;Red=RD-1")] },
  { trade: "candle making", shop: "Candle Co.,Wick & Wax,Candle Studio", cust: "Gift Shop,Boutique,Spa,Bookstore,Florist,Mercantile", supp: "Wax,Fragrance,Glass,Wicks,Box",
    items: "Fig & Cedar 8oz:11,Sea Salt 8oz:11,Tobacco Vanilla 12oz:15.5,Lavender tin 4oz:6.5,Balsam 3-wick:21,Wax melts 6pk:4.75,Reed diffuser:16,Tealights 12pk:7.25,Lemongrass tin 4oz:6.5",
    buys: "Soy 464 50lb:92,Fig oil 1lb:27,8oz tumbler:1.32,CD-12 wick 100ct:9.8,Kraft box:0.55", own: [
      L("scent", "scent,fragrance,oil", "Scent library|FRAGRANCES", [8, 10], [["Scent", E("Fig & Cedar,Sea Salt,Tobacco Vanilla,Lavender,Balsam,Lemongrass,Pumpkin Chai,Rain,Clove Orange,Linen")], ["Oil from", SU], ["Flash pt|Flash point", I(140, 210), { u: "F" }], ["Load|Fragrance load", PC(5, 11)], ["Prop 65", Y(0.2)], ["$/lb", M(14, 48)]], { struck: "discontinued" }),
      L("pour", "pour,batch", "Pour log|batches poured", [16, 26], [["Poured on|Date", DAY(-120, -1)], ["Batch #", S("B-", 640)], ["Scent", R("scent")], ["Wax lbs", D(8, 60), { sum: 1, u: "lb" }], ["Pour temp", I(120, 150), { u: "F" }], ["Jars", I(18, 160), { sum: 1 }], ["Rejects", O(I(0, 9), 0.4), { sum: 1 }], ["Poured by", W]], LOG),
      L("burn", "burn,test,wick", "Burn tests|wick testing", [9, 14], [["Vessel|Jar", P("8oz tumbler,12oz tumbler,4oz tin,3-wick bowl"), { merge: 1 }], ["Wick", P("CD-10,CD-12,ECO-8,LX-16,HTP-93")], ["Scent", R("scent")], ["Melt pool", D(1.5, 3.6), { u: "in" }], ["Hours burned", D(2, 48), { u: "hrs" }], ["Soot?", Y(0.3)], ["Verdict", Q(P("use it,wick up,wick down,no"), "?,retest")]]),
      L("fair", "fair,market,show,event", "Craft fairs|shows 2026", [6, 9], [["Show|Market", E("Spring Maker Fest,Riverfront Market,Holiday Bazaar,County Fair,Art Walk,Barn Sale,Harvest Days,Night Market,Winter Village")], ["Date", DAY(-160, 90)], ["Booth fee", M(45, 650), { sum: 1 }], ["Took in|Sales", O(M(180, 4100), 0.35), { sum: 1 }], ["Going back", O(Y(0.6), 0.25)], ["Who worked it", W]]),
      L("stockist", "stockist,shop,store,account", "Stockists|shops that carry us", [8, 10], [["Shop", ALL_C], ["Buyer", PERSON], ["Terms", P("net 30,card up front,consignment")], ["Opening order", M(120, 900)], ["Email or call", P("email,call,text")], ["Reorder check", Q(DAY(2, 80), "?,TBD")]], { orange: "slow payer" }),
      L("mold", "mold,silicone", "Mold shelf|silicone molds", [6, 9], [["Mold", E("Pillar 3x6,Pillar 2x4,Beehive,Taper 10in,Votive tray,Pinecone,Acorn,Clamshell")], ["Cavities", I(1, 24)], ["Bought", DAY(-1100, -30)], ["Pours left|Guess pours left", Q(I(5, 300, 5), "?")], ["Torn", Y(0.2)]]),
      L("label", "label,artwork", "Label versions|label art status", [7, 9], [["Product", ALL_IT], ["Version", F("w", (s) => `v${s.c.int(1, 6)}`)], ["Warning text ok", Y(0.75)], ["UPC", S("85001200", 310)], ["Sent to printer", Q(O(DAY(-90, -2), 0.3))]]),
      G("price", "price,private label,pricing", "Private label prices|PL price sheet", "Vessel", "4oz tin,8oz jar,12oz jar,3-wick", "48,96,250,500", [13.5, 1.6]) ],
    small: [B("cure,wax", "Wax,Cure days", "Soy 464=14;Coconut blend=10;Paraffin=3;Beeswax=2"), B("jar,vessel", "Jar,Fill oz", "8oz tumbler=6.5;12oz tumbler=10;4oz tin=3.4")] },
  { trade: "gasket cutting", shop: "Gasket Co.,Gasket & Seal,Die Cut", cust: "Compressor,HVAC,Boiler,Chemical,Engine Rebuilders,Dairy Equipment", supp: "Rubber,Cork,Graphite Sheet,Steel Rule Die,Foam",
    items: "Flange ring 4in 1/16:3.1,EPDM strip 1in:0.85,Cork pan gasket:6.4,Graphite ring 6in:14.8,Neoprene pad 2x2:0.62,Silicone o-seal 3in:2.2,Manway gasket:27,Foam tape roll:9.9,Head gasket small:18.5",
    buys: "EPDM sheet 36in ft:7.2,Graphite sheet 1/16:88,Cork rubber roll:140,PSA backing yd:1.9,Steel rule ft:3.4", own: [
      L("ruledie", "die,steel rule", "Steel rule dies|DIE RACK", [10, 14], [["Die no.", S("SR", 510)], ["Cuts", IT], ["Up|No. up", F("n", (s) => s.c.pick([1, 2, 4, 6, 12]))], ["Slot", F("w", (s) => `${s.c.pick(["Lower", "Upper"])} ${s.c.int(1, 40)}`)], ["Rule changed", Q(DAY(-900, -10), "?,never")], ["Customer paid for it", Y(0.5)]], { struck: "thrown out" }),
      L("material", "material,compound,sheet", "Material data|sheet stock specs", [7, 9], [["Compound", E("EPDM 60,Neoprene 50,Nitrile 70,Viton 75,Silicone 40,Graphite foil,Cork rubber,PTFE,Red rubber")], ["Temp F>Low", I(-65, 0, 5)], ["Temp F>High", I(180, 900, 10)], ["Duro", O(I(40, 80, 5), 0.2)], ["Oil ok", Y(0.4)], ["Vendor", SU]]),
      L("job", "job,order,shop", "Shop jobs|JOBS", [10, 15], [["Job no.", S("00", 915)], ["For", C], ["Part", IT], ["Material", R("material")], ["Pcs", I(10, 5000, 10), { sum: 1 }], ["Table", P("press 1,press 2,waterjet,flash cutter")], ["Wanted", Q(DAY(1, 35), "TBD,ASAP,?")]], { orange: "waiting on material" }),
      L("yield", "yield,scrap,nesting", "Sheet yield|scrap by job", [12, 20], [["Date", DAY(-100, -1)], ["Job", R("job")], ["Sheets used", D(0.5, 14), { sum: 1 }], ["Good pcs", I(20, 2400, 5), { sum: 1 }], ["Drop", PC(6, 48)], ["Cutter", W]], LOG),
      L("press", "press,machine,cutter", "Clicker presses|machines", [4, 5], [["Machine", E("Hytronic 27T,Schwabe D,Flash cutter,Waterjet,Slitter")], ["Tonnage", O(I(20, 60, 5), 0.3), { u: "tons" }], ["Bed", P("20x36,24x48,60x120")], ["Pad flipped", DAY(-90, -3)], ["Guard checked", Y(0.9)]]),
      L("quote", "quote,estimate", "Quotes sent|QUOTES", [9, 14], [["Quote #", S("GQ-", 2290)], ["Customer", C], ["Sent", DAY(-90, -2)], ["Pcs quoted", I(25, 10000, 25)], ["Each", M(0.2, 38)], ["Tooling chg", O(M(45, 380), 0.3)], ["Got it?", O(Y(0.45), 0.3)]]),
      L("spec", "spec,revision,drawing", "Drawing revs|customer drawings", [7, 10], [["Dwg", S("DW-", 4010)], ["Customer", C], ["Rev", P("A,B,C,D")], ["Rev date", Q(DAY(-1100, -20), "?")], ["Thickness", F("n", (s) => s.c.pick([0.031, 0.062, 0.125, 0.25])), { u: "in" }], ["FDA", Y(0.25)]]),
      G("time", "time,cut,speed", "Waterjet cut times|minutes per ft", "Material", "Rubber,Graphite,Cork,PTFE", "1/16\",1/8\",1/4\",1/2\"", [6, -1.4], "n", "Thickness") ],
    small: [B("tolerance", "Dimension,Plus or minus", "Under 1in=0.015;1 to 6in=0.031;Over 6in=0.062"), B("holiday,closed", "Closed,Why", "July 3=holiday;Nov 27=Thanksgiving;Dec 24=half day")] },
  { trade: "uniform wholesale", shop: "Uniform Supply,Workwear,Uniforms", cust: "Security,Fire District,Schools,Clinic,Restaurant Group,Towing", supp: "Shirt Mills,Embroidery Thread,Boots,Patches,Outerwear",
    items: "Poplin shirt SS:19.5,Cargo pant navy:28,Hi-vis vest:9.25,Chef coat:31,Scrub top:14.5,Softshell jacket:52,Polo wicking:16.75,Duty belt:22,Name patch:3.5,Boot 6in:89",
    buys: "Blank polo:7.9,Thread cone 5000m:6.1,Twill patch blanks:0.8,Navy cargo blank:14.2,Hanger bags:0.12", own: [
      L("program", "program,uniform,account,contract", "Uniform programs|who wears what", [10, 14], [["Account", C, { merge: 1 }], ["Garment", IT], ["Color", P("navy,black,khaki,royal,hunter")], ["Left chest", P("logo,name,badge,blank")], ["Per person|Allowed per yr", I(1, 11)], ["Contract price", M(9, 70)]]),
      L("wearer", "wearer,employee size,size,fitting", "Sizes on file|fittings", [12, 20], [["Wearer|Employee", PERSON], ["Works at", C], ["Shirt", P("S,M,L,XL,2XL,3XLT")], ["Waist", I(28, 48, 2)], ["Inseam", I(28, 36, 2)], ["Measured", Q(DAY(-500, -5), "?")], ["Hem pants", Y(0.5)]]),
      L("logo", "logo,embroidery,design", "Logo files|EMB DESIGNS", [8, 12], [["Design", S("E-", 770)], ["Customer", C], ["Stitches", I(1800, 14500, 100)], ["Colors", I(1, 9)], ["Hoop", P("12cm,15cm,cap")], ["Digitized", DAY(-1500, -15)], ["Notes", NOTE("thin letters fill in,use 60wt,old logo do not use")]], { struck: "old logo" }),
      L("emb", "embroidery,production,order", "Embroidery queue|sew-out board", [9, 14], [["Order", S("00", 6140)], ["Design", R("logo")], ["Pcs", I(4, 260), { sum: 1 }], ["Head|Machine", P("Tajima 1,Tajima 2,Barudan")], ["Needs by", Q(DAY(0, 30), "TBD,?")], ["Blanks here", Y(0.6)]], { orange: "customer has called twice" }),
      L("return", "return,exchange,rma", "Returns|exchanges and returns", [10, 18], [["Date", DAY(-120, -1)], ["RMA", S("RA", 205)], ["From", C], ["Garment", IT], ["Why", P("too small,too big,wrong logo,torn seam,never ordered")], ["Qty", I(1, 12), { sum: 1 }], ["Credit", O(M(9, 310), 0.3), { sum: 1 }], ["Restock", Y(0.6)]], LOG),
      L("rental", "rental,mat,rented", "Rentals out|mats and lockers out", [6, 9], [["Item #", S("RN", 44)], ["What", P("floor mat 3x5,floor mat 4x6,garment locker,soil hamper")], ["Where it is", C], ["Placed", DAY(-800, -12)], ["Weekly", M(3, 28), { sum: 1 }], ["Swapped every", I(1, 4), { u: "wks" }]]),
      L("rep", "rep,territory,commission", "Sales reps|commissions", [4, 6], [["Rep", E("Carla Boone,Ted Moffat,Nadia Reyes,Wes Holt,Joy Pemberton,Al Sorensen")], ["Territory", P("north,south,metro,online")], ["Commission", PC(3, 12)], ["Draw", O(M(400, 1800), 0.3)], ["Car allowance", Y(0.5)]]),
      G("price", "price,embroidery,pricing", "Embroidery pricing|decoration price sheet", "Stitches", "up to 5000,5001-8000,8001-12000,over 12000", "1-11,12-47,48-143,144+", [9.5, 1.3]) ],
    small: [B("thread,color", "Thread,Cone no.", "Navy=1842;Gold=1070;White=1001;Red=1147"), B("upcharge,size", "Size,Upcharge", "2XL=2;3XL=3.5;4XL=5;Tall=4")] },
  { trade: "dental lab", shop: "Dental Lab,Dental Arts,Dental Ceramics", cust: "Family Dental,Dentistry,Prosthodontics,Smiles,Dental Group,Orthodontics", supp: "Zirconia,Alloys,Milling Tools,Dental Stone,Porcelain",
    items: "Zirconia crown:89,PFM crown:105,Emax veneer:132,Full denture:215,Partial flex:240,Night guard hard:62,Implant crown:210,Custom abutment:155,Reline:85,Bleach tray:28",
    buys: "Zirconia puck 98mm:115,Emax ingots 5pk:148,Type IV stone 25lb:39,2mm bur:21.5,Pink acrylic:84", own: [
      L("case", "case", "Case log|cases in lab|CASES", [12, 18], [["Case|Case #", S("0", 8120)], ["Doctor|Office", C], ["Pt initials", F("w", (s) => s.c.pick([..."ABCDEFGH"]) + s.c.pick([..."JKLMNPRS"]))], ["Restoration", IT], ["Tooth|Tooth #", F("w", (s) => `#${s.c.int(2, 31)}`)], ["Shade", Q(P("A1,A2,A3,B1,C2,BL2"), "?,call dr")], ["In", DAY(-20, -1)], ["Due|Seat date", AFTER("In", 7, 21)], ["Rush", Y(0.15)]], { orange: "on hold for the doctor" }),
      L("mill", "mill,furnace,oven,equipment", "Mills and ovens|EQUIPMENT", [5, 7], [["Unit", E("Roland 52D,Roland DWX-4,Sintering oven 1,Press furnace,3D printer,Scanner E3,Casting machine")], ["Serial #", S("KV", 1180)], ["Hours on it", I(200, 9800, 10), { u: "hrs" }], ["Calibrated", DAY(-100, -2)], ["Service plan", Y(0.4)]]),
      L("remake", "remake,redo", "Remakes|REMAKES why", [9, 16], [["Date", DAY(-130, -2)], ["Orig case", R("case")], ["Office", C], ["Reason", P("open margin,shade off,high bite,fracture,bad impression")], ["Lab fault|On us?", Y(0.5)], ["Cost", Q(M(20, 260), "?,TBD"), { sum: 1 }], ["Tech", W]], LOG),
      L("implant", "implant,component,part", "Implant parts drawer|implant components", [8, 12], [["Drawer", S("DR-", 1)], ["System", P("Straumann BLT,Nobel Active,Zimmer TSV,Hiossen")], ["Platform>Dia", F("n", (s) => s.c.pick([3.3, 3.5, 4.1, 4.3, 4.8])), { u: "mm" }], ["Platform>Type", P("internal,external,conical")], ["Analogs", I(0, 15), { sum: 1 }], ["Torque", F("n", (s) => s.c.pick([15, 25, 30, 35])), { u: "Ncm" }]]),
      L("crew", "technician,tech,employee", "Techs|bench techs", [5, 7], [["Tech", ALL_W], ["Bench", P("crown,denture,model,CAD")], ["CDT", Y(0.4)], ["CE due", Q(DAY(-20, 420))], ["Units a day", D(3, 16)]]),
      L("doctor", "doctor,office,contact,preference", "Dr preferences|doctors", [8, 10], [["Office", ALL_C], ["Likes contacts", P("light,tight,normal")], ["Occlusion", P("out of bite,light,full")], ["Scanner", P("iTero,Trios,impressions,Medit")], ["Phone", TEL], ["Pet peeve", NOTE("no phone calls after 4,wants photos,hates bulky margins")]]),
      L("pickup", "pickup,route,driver", "Pickup route|driver stops", [8, 10], [["Stop", ALL_C], ["Order on route", F("n", (s, row, i) => i + 1)], ["Days", P("M W F,Tu Th,daily")], ["Closes at", P("4pm,5pm,noon Fri")], ["Lock box", Y(0.4)]]),
      G("price", "price,fee,pricing", "Fee schedule grid|volume fees", "Unit", "Zirconia,PFM,Emax,Gold", "1-10,11-25,26-50,51+", [128, 9], "$", "Units a month") ],
    small: [B("firing,porcelain,oven", "Program,High temp C", "Opaque=940;Dentin=910;Glaze=890"), B("turnaround,days", "Work,Lab days", "Crown=7;Denture=10;Repair=1;Night guard=4")] },
  { trade: "pallet making", shop: "Pallet Co.,Pallet & Crate,Pallets", cust: "Foods,Distribution,Brick,Bottling,Paper,Cold Storage", supp: "Sawmill,Fastener,Lumber,Heat Treat,Banding",
    items: "48x40 GMA new:14.5,48x40 recycled A:8.25,48x40 recycled B:6.75,42x42 drum:16,Export HT 48x40:18.5,36x36 custom:13,Crate 4x4x4:84,Dunnage 4x4 ft:0.9,Mulch yd:19",
    buys: "Hardwood cants mbf:410,Pallet nails 2-1/4 case:48,Oak deckboards mbf:520,Cores 48x40:3.1,Stencil ink:12", own: [
      L("trailer", "trailer,drop", "Trailers|where the trailers are", [8, 12], [["Trailer|Trailer #", S("T", 48)], ["Length", F("n", (s) => s.c.pick([48, 53])), { u: "ft" }], ["Sitting at", C], ["Dropped", DAY(-60, -1)], ["Full?", Y(0.4)], ["Plate exp", Q(DAY(-30, 400), "?,TBD")]], { orange: "bad floor or lights" }),
      L("tally", "tally,production,count,built", "Nailer tally|daily count", [16, 28], [["Day", DAY(-90, -1)], ["Table|Line", P("Viking,Table 1,Table 2,Repair")], ["Pallet", IT], ["Built", I(80, 960, 10), { sum: 1 }], ["Hands", I(2, 6)], ["Downtime", O(D(0.2, 4), 0.5), { u: "hrs", sum: 1 }], ["Lead", W]], LOG),
      L("cutsize", "size,spec,pallet,lumber", "Pallet specs|cut sizes", [8, 12], [["Pallet", IT, { merge: 1 }], ["Board", P("stringer,top deck,lead board,bottom deck,block")], ["Pcs", I(2, 9)], ["Cut>T", F("w", (s) => s.c.pick(["5/8\"", "3/4\"", "1-1/2\""]))], ["Cut>W", D(3.5, 5.5)], ["Cut>L", D(36, 48)], ["Species", P("oak,SYP,mixed")]]),
      L("kiln", "kiln,heat treat,ht", "Heat treat chamber|HT runs", [9, 15], [["Run", S("HT", 300)], ["Date", DAY(-120, -2)], ["Pallets in", I(120, 560, 10), { sum: 1 }], ["Core temp", I(133, 152), { u: "F" }], ["Mins over 133", I(30, 75)], ["Stamp OK", Y(0.9)], ["For", C]], LOG),
      L("truck", "truck,vehicle,fleet", "Trucks|TRUCKS", [4, 6], [["Truck", E("Mack 07,Freightliner 12,Kenworth,Stake bed,Yard dog,F-450")], ["Driver", W], ["Next DOT|Annual insp", Q(DAY(-10, 340), "?,TBD")], ["Miles", I(80000, 720000, 100)], ["Note", NOTE("burns oil,new clutch,heater out")]]),
      L("core", "core,buyback,pickup", "Core buying|cores bought", [9, 15], [["Bought", DAY(-80, -1)], ["From", C], ["Grade A", I(20, 300, 5), { sum: 1 }], ["Grade B", I(10, 260, 5), { sum: 1 }], ["Junk", I(0, 90, 5), { sum: 1 }], ["Paid", M(60, 990), { sum: 1 }]], LOG),
      L("inspection", "forklift,inspection,safety", "Forklift checks|lift inspections", [8, 13], [["Lift", P("Toyota 5k,Hyster 6k,Cat electric")], ["Checked", DAY(-50, -1)], ["Horn", Y(0.9)], ["Forks", Y(0.95)], ["Leaks", Y(0.2)], ["Checked by", W], ["Meter", I(1200, 14000), { u: "hrs" }]], LOG),
      G("freight", "freight,delivery,haul", "Haul rates|freight by zone", "Miles", "0-25,26-50,51-100,101-150", "Half load,Full load,Two stops", [190, -85]) ],
    small: [B("grade", "Grade,Rule", "A=no plugs;B=one plug ok;C=repair;Junk=grind"), B("nail,fastener", "Joint,Nails", "Lead board=3;Inside deck=2;Butted=6")] },
  { trade: "cheese wholesale", shop: "Cheese Co.,Creamery Distributing,Fine Cheese", cust: "Bistro,Market,Wine Bar,Catering,Pizzeria,Deli", supp: "Dairy,Creamery,Importers,Cave Aged,Cold Pack",
    items: "Aged cheddar 10lb:68,Brie wheel 3kg:54,Fresh mozz 3lb:16.5,Gorgonzola 6lb:51,Manchego half:47,Parm wheel cut lb:13.8,Chevre log 11oz:7.2,Raclette 1/4:62,Curds 5lb:27,Butter 82pct 1lb:6.4",
    buys: "Cheddar block 40lb:131,Brie import case:88,Mozz curd 42lb:119,Vac bags 10x13:0.18,Gel packs:0.44", own: [
      L("wheel", "wheel,aging,cave,cheese", "Aging room|WHEELS in the cave", [10, 15], [["Wheel|Wheel ID", S("C-", 1500)], ["Cheese", IT], ["From", SU], ["Made", DAY(-500, -30)], ["Weight>In", D(6, 24), { u: "lb" }], ["Weight>Now", D(5, 22), { u: "lb" }], ["Board", F("w", (s) => `${s.c.pick(["L", "R"])}${s.c.int(1, 12)}`)], ["Cut on|Ready", Q(DAY(-5, 200), "TBD,?,taste first")]], { orange: "flip and wash", struck: "sold" }),
      L("temp", "temperature,cooler,haccp", "Cooler temps|HACCP temps", [16, 28], [["Date", DAY(-45, -1)], ["Cooler", P("walk-in 1,walk-in 2,cave,reach-in")], ["AM F", D(33, 42)], ["PM F", D(33, 43)], ["Took by|Initials", W], ["Fixed it", NOTE("shut door,called service,moved product,defrosted", 0.2)]], LOG),
      L("cutting", "cutting,yield,trim", "Cut and wrap|cutting yields", [10, 16], [["Cut day", DAY(-60, -1)], ["Wheel", R("wheel")], ["Pieces", I(8, 60), { sum: 1 }], ["Trim", D(0.1, 2.4), { u: "lb", sum: 1 }], ["Cutter", W], ["Vac sealed", Y(0.85)]], LOG),
      L("route", "route,delivery,stop", "Van route|DELIVERY STOPS", [8, 10], [["Stop|Customer", ALL_C], ["Day", P("Tues,Thurs,Sat")], ["Before", P("9am,10am,11am,2pm")], ["Usual $", M(80, 900), { sum: 1 }], ["Key or code", NOTE("key 4,code on file,ring kitchen")], ["Min met", Y(0.8)]]),
      L("sample", "sample,tasting", "Tastings|samples out", [8, 13], [["Left with", C], ["Cheese", IT], ["When", DAY(-75, -1)], ["Oz", I(2, 24), { u: "oz", sum: 1 }], ["Ordered after", O(Y(0.4), 0.3)], ["Rep", E("Paulette,Gino,Mirela,Hank,Suze,Davor,Lottie,Ansel,Bridget,Conor,Dot,Emeka,Frieda")]]),
      L("license", "license,permit,certificate", "Licenses|food permits", [5, 6], [["License", E("Milk dealer,Food warehouse,Scale certificate,Importer reg,Health dept,Weights and measures")], ["No.", S("FL", 7730)], ["Issued by", P("State ag,County,FDA,City")], ["Runs out", Q(DAY(-15, 500), "TBD,applied")], ["Cost", M(35, 700), { sum: 1 }]]),
      L("spec", "allergen,spec,ingredient", "Cheese facts|spec sheet", [7, 9], [["Cheese", ALL_IT], ["Milk", P("cow,goat,sheep,mixed")], ["Raw", Y(0.3)], ["Rennet", P("animal,microbial")], ["Shelf life", I(14, 240), { u: "days" }], ["Fat", PC(20, 82)]]),
      L("recall", "lot,trace,recall", "Lot trace|which lot went where", [10, 16], [["Lot", S("LT", 6600)], ["Vendor", SU], ["Went to", C], ["Lbs", D(2, 60), { u: "lb", sum: 1 }], ["Shipped", DAY(-70, -1)], ["Best by", AFTER("Shipped", 20, 180)]], LOG) ],
    small: [B("humidity,cave", "Room,Humidity", "Cave A=88;Cave B=92;Dry room=75"), B("case,pack", "Pack,Per case", "Log=12;Wedge=8;Tub=6;Wheel=2")] },
  { trade: "glass shop", shop: "Glass,Glass & Mirror,Architectural Glass", cust: "Storefronts,Contracting,Auto Body,Restaurant,Property Mgmt,Interiors", supp: "Float Glass,Tempering,Aluminum,Hardware,Sealants",
    items: "1/4 clear sqft:8.5,3/8 tempered sqft:21,Mirror 1/4 sqft:12,Insulated unit 24x36:98,Shower door kit:640,Storefront door:1180,Table top 48 rd:260,Windshield install:310,Screen repair:35",
    buys: "Float 1/4 96x130:142,Low-E 6mm sheet:310,Spacer bar 100ft:46,Hinge chrome:38,Structural silicone:9.6", own: [
      L("measure", "measure,job,field", "Field measures|MEASURE BOOK", [10, 16], [["Job|Job #", S("0", 3105)], ["Customer", C], ["Opening", P("front door,shower,transom,window 1,window 2,bar mirror")], ["Inches>W", D(12, 96, 3)], ["Inches>H", D(18, 120, 3)], ["Glass", P("1/4 clear,3/8 temp,mirror,IGU low-e")], ["Measured by", W], ["Measured", DAY(-50, -1)]], { orange: "remeasure" }),
      L("temper", "tempering,outsource,sent out", "Out at temperer|tempering batches", [8, 13], [["Batch", S("TB-", 80)], ["Job", R("measure")], ["Lites", I(1, 18), { sum: 1 }], ["Went", DAY(-40, -2)], ["Back by", Q(AFTER("Went", 4, 14), "TBD,?")], ["Broke", O(I(0, 3), 0.4), { sum: 1 }], ["Cost", Q(M(40, 990), "TBD,?"), { sum: 1 }]]),
      L("install", "install,schedule,crew", "Install calendar|INSTALLS", [9, 15], [["Date", DAY(-14, 35)], ["Crew", P("Crew A,Crew B,sub")], ["Job", R("measure")], ["Address", F("w", (s) => `${s.c.int(100, 9900)} ${s.c.pick(["Elm St", "Route 9", "Commerce Dr", "3rd Ave"])}`)], ["Men", I(1, 5)], ["Hrs planned", D(1, 10), { u: "hrs", sum: 1 }], ["Lift needed", Y(0.25)]], { log: true, struck: "called off" }),
      L("breakage", "breakage,scrap,broken", "Breakage|broken glass log", [8, 14], [["Date", DAY(-150, -1)], ["What broke", P("1/4 clear,3/8 temp,mirror,IGU")], ["Sq ft", D(2, 40), { sum: 1, u: "sf" }], ["How", P("on table,in truck,customer site,arrived broken")], ["Who", W], ["Value", O(M(15, 620), 0.2), { sum: 1 }]], LOG),
      L("vehicle", "truck,van,vehicle", "Glass trucks|fleet", [4, 6], [["Unit", E("Rack truck 1,Rack truck 2,Van A,Van B,Boom truck,Trailer")], ["Insp due", Q(DAY(-20, 330), "?,TBD")], ["Tire size", P("245/75R16,225/70R19,LT235")], ["Lease", O(M(280, 1150), 0.5), { sum: 1 }], ["GPS", Y(0.6)]]),
      L("hardware", "hardware,hinge,finish", "Shower hardware|hinge finishes", [8, 10], [["Piece", E("Geneva hinge,Vienna hinge,U-channel,Ladder pull 8,Towel bar 24,Header 98in,Knob back to back,Clamp square,Sweep,Support bar")], ["Chrome", M(6, 90)], ["Matte black", M(8, 110)], ["Brushed", M(7, 100)], ["Made by", SU]]),
      L("quote", "quote,bid,estimate", "Bids|open bids", [8, 13], [["Bid", S("B26-", 100)], ["GC|Customer", C], ["Project", P("dental office,taproom,lobby,bank remodel,school wing")], ["Amount", Q(M(700, 46000), "TBD,?"), { sum: 1 }], ["Bid date", DAY(-70, 20)], ["Chance", PC(10, 90)]]),
      G("price", "price,tempered,pricing", "Table top prices|glass price grid", "Round", "24,30,36,42,48", "1/4\",3/8\",1/2\"", [72, -38], "$", "Thickness") ],
    small: [B("edge,edgework", "Edge,Per inch", "Seamed=0.05;Flat polish=0.18;Bevel 1in=0.4"), B("crew,phone", "Crew,Lead,Phone", "Crew A=Ramiro=(614) 555-0133;Crew B=Shay=(614) 555-0171")] },
  { trade: "rope and rigging", shop: "Rigging,Rope & Chain,Sling Co.", cust: "Crane Service,Shipyard,Tree Care,Theatrical,Steel Erectors,Towing", supp: "Wire Rope,Chain,Shackle,Webbing,Swage",
    items: "Wire sling 1/2x10:64,Chain sling 3/8 2-leg:218,Web sling 2x6:19,Shackle 3/4:14.5,Turnbuckle 5/8:27,Arborist line 150ft:132,Round sling 5k:24,Thimble 1/2:2.4,Load binder:46",
    buys: "Wire rope 1/2 IWRC ft:1.35,Grade 100 chain ft:7.8,Poly web 2in ft:0.62,Alum sleeves 1/2:0.95,Hooks 3/8:16", own: [
      L("proof", "proof,test,certificate", "Proof test certs|pull test log", [14, 22], [["Tested", DAY(-130, -1)], ["Cert no.", S("", 1290, 6)], ["Sling", IT], ["Customer", C], ["WLL|Rated", I(1000, 22000, 100), { u: "lbs" }], ["Pulled to", I(2000, 44000, 200), { u: "lbs" }], ["Pass", Y(0.92)], ["Tester", W]], LOG),
      L("inspect", "inspection,sling,site", "Annual inspections|customer sling inspections", [9, 14], [["Site", C, { merge: 1 }], ["Tag|Sling tag", S("SL", 7000)], ["Type", P("wire,chain,web,round")], ["Looked at", DAY(-360, -5)], ["Next due", Q(AFTER("Looked at", 365, 366), "?,TBD")], ["Pulled from service", Y(0.15)]], { orange: "replace soon" }),
      L("reel", "reel,spool,rope", "Reels on the floor|REELS", [8, 12], [["Reel", S("RL-", 60)], ["Rope", P("1/4 galv,3/8 6x19,1/2 IWRC,5/8 rotation resistant,1/2 poly")], ["Ft left", I(40, 4800, 10), { u: "ft", sum: 1 }], ["Mill cert", Y(0.8)], ["Mill|Supplier", SU], ["Stand", P("front,back wall,yard")]], { struck: "empty" }),
      L("swage", "swage,die,press", "Swage dies|die chart", [6, 7], [["Rope dia", E("1/4\",5/16\",3/8\",7/16\",1/2\",5/8\",3/4\"")], ["Die", S("SD-", 11)], ["After swage", D(0.5, 1.6, 3), { u: "in" }], ["Passes", I(1, 5)], ["Tons", I(60, 600, 10), { u: "tons" }]]),
      L("rent", "rental,hoist,equipment", "Rental hoists|rentals", [7, 11], [["Unit", S("H-", 20)], ["Kind", P("1T chain hoist,3T lever,Beam trolley,Load cell,Spreader bar")], ["With", O(C, 0.3)], ["Out", O(DAY(-40, -1), 0.3)], ["Day rate", M(15, 140)], ["Last load test", Q(DAY(-300, -10), "?,overdue")]]),
      L("crew", "splicer,rigger,employee", "Riggers|crew quals", [5, 7], [["Name", ALL_W], ["Hand splice", Y(0.5)], ["Rigger level", P("I,II,none")], ["Card expires", Q(DAY(-50, 900))], ["Emergency contact", PERSON], ["Their phone", TEL]]),
      L("quote", "quote,rfq", "Quote log|QUOTES 26", [9, 14], [["Quote", S("RQ", 3800)], ["Asked by|Company", C], ["Item", IT], ["Qty", I(1, 80)], ["Total", M(60, 9200), { sum: 1 }], ["Quoted on", DAY(-100, -1)], ["Status", P("open,won,lost")]]),
      G("cap", "capacity,load,wll", "Sling capacity chart|capacities by hitch", "Diameter", "1/4\",3/8\",1/2\",5/8\",3/4\"", "Vertical,Choker,Basket", [1300, -900], "n") ],
    small: [B("angle,factor", "Angle,Factor", "90=1;60=0.866;45=0.707;30=0.5"), B("tag,color", "Year,Tag color", "2024=blue;2025=yellow;2026=orange")] },
  { trade: "sign making", shop: "Sign Co.,Signs & Graphics,Neon & Sign", cust: "Realty,Church,Auto Group,Dental,Brewery,Credit Union", supp: "Vinyl,Acrylic,LED,Aluminum Sheet,Transformers",
    items: "Channel letters set:2850,Banner 3x8:96,Yard sign 18x24:7.5,Vehicle wrap partial:1450,Monument sign:7200,Window vinyl sqft:11,A-frame:165,LED retrofit:890,ADA plaque:42",
    buys: "Cast vinyl 54in roll:410,3mm ACM 4x8:58,LED modules 50ft:74,1/8 acrylic 4x8:96,Coroplast 4x8:14", own: [
      L("signjob", "job,sign,production", "Sign jobs|PRODUCTION BOARD", [10, 15], [["Job", S("00", 2261)], ["Client", C], ["Sign", IT], ["Art", P("approved,with client,not started")], ["Permit needed", Y(0.4)], ["Install by", Q(DAY(2, 70), "TBD,when permit clears,?")], ["Price", M(90, 9800), { sum: 1 }], ["Balance due", O(M(0, 4900), 0.3), { sum: 1 }]], { orange: "waiting on the city", struck: "lost it" }),
      L("permit", "permit", "City permits|sign permits", [7, 11], [["Permit #", O(S("BP-", 5510), 0.2)], ["Job", R("signjob")], ["City", P("Ashby,Union,Lakeshore,county")], ["Filed", DAY(-90, -3)], ["Cleared", Q(O(AFTER("Filed", 10, 60), 0.3), "TBD,?,pending")], ["Fee", M(25, 480), { sum: 1 }]]),
      L("vinyl", "vinyl,roll,color", "Vinyl rolls|VINYL WALL", [8, 12], [["Peg", S("V", 1)], ["Color", P("gloss white,matte black,cardinal red,sapphire,sunflower,frosted")], ["Series", P("751,8500,IJ180,651")], ["Yds left", D(0.5, 48), { u: "yds", sum: 1 }], ["Outdoor yrs", I(3, 10), { u: "yrs" }], ["Brand rep", SU]]),
      L("survey", "survey,site", "Site surveys|surveys", [7, 11], [["Went out|Date", DAY(-80, -1)], ["Client", C], ["Wall", P("brick,EIFS,metal panel,stucco")], ["Height to sign", I(8, 34), { u: "ft" }], ["Power there", Y(0.6)], ["Photos", Y(0.8)], ["By", W]], LOG),
      L("neon", "service,repair,lighting", "Lighting service|sign repairs", [9, 15], [["Date", DAY(-160, -1)], ["Client", C], ["Trouble", P("half the letters out,flicker,transformer hum,broken tube,timer wrong")], ["Fixed with", P("new power supply,new modules,rewired,new tube")], ["Hrs", D(0.5, 7), { u: "hrs", sum: 1 }], ["Charged", O(M(95, 1300), 0.2), { sum: 1 }], ["Tech", W]], LOG),
      L("machine", "printer,machine,equipment", "Printers and cutters|machines", [5, 7], [["Machine", E("Latex 800W,Graphtec FC9000,Laminator,CNC router,Letter bender,Heat press,Bucket truck")], ["Warranty to", Q(DAY(-300, 700), "?")], ["Payment", O(M(110, 1700), 0.4), { sum: 1 }], ["Sq ft an hr", O(I(40, 900, 10), 0.4)], ["Key person", W]]),
      L("crew", "installer,employee,crew", "Installers|crew cards", [4, 7], [["Name", ALL_W], ["Bucket cert", Y(0.5)], ["OSHA 10 date", O(DAY(-1500, -50), 0.3)], ["CDL med card", Q(O(DAY(-20, 600), 0.4))], ["Shirt size", P("M,L,XL,2XL")]]),
      G("price", "price,banner,pricing", "Banner prices|banner price chart", "Size", "2x4,3x6,3x8,4x8,4x12", "1,2-4,5-9,10+", [58, 5], "$", "How many") ],
    small: [B("font,brand", "Client font,File", "Gotham=gotham-bold.otf;Trajan=trajan.ttf;Futura=futura-md.otf"), B("speed,setting,cutter", "Material,Blade speed", "Cast vinyl=40;Reflective=15;Mask=60")] },
];

// ------------------------------------------------------------------ the kinds Hubris reads already --
const K = (what, amount, files, cols, more) => ({ key: what, what, amount, nouns: [], files: cut(files, "|"), cols: cols.map(([h, gen, o]) => ({ heads: [h], gen, ...o })), ...more });
const at = (name) => g("?", (s, row, i) => s.line[name]);
const kind = (k, name, more) => ({ ...at(name), k, ...more });
const SALES = [
  K("invoices", "Amount", "Sales export|sales 2026|invoice lines", [["Invoice #", kind("w", "no")], ["Invoice Date", kind("d", "day")], ["Customer", kind("w", "who", { who: true })], ["Item", kind("w", "item")], ["Qty", kind("n", "qty")], ["Price", kind("$", "each")], ["Amount", kind("$", "amount"), { sum: 1 }]]),
  K("invoices", "Amount", "SalesByCustomerDetail|Sales by Customer Detail", [["Customer", kind("w", "who", { who: true })], ["Date", kind("d", "day")], ["Num", kind("w", "no")], ["Product/Service", kind("w", "item")], ["Qty", kind("n", "qty")], ["Sales Price", kind("$", "each")], ["Amount", kind("$", "amount"), { sum: 1 }]], { byWho: true }),
  K("invoices", "Ext", "INVHIST|inv_history", [["DocNo", kind("w", "no")], ["Posted", kind("d", "day")], ["Sold To", kind("w", "who", { who: true })], ["Description", kind("w", "item")], ["Qty Shipped", kind("n", "qty")], ["Ext", kind("$", "amount"), { sum: 1 }]]),
  K("invoices", "Line Total", "Orders shipped|orders_export", [["Date shipped", kind("d", "day")], ["Invoice", kind("w", "no")], ["Bill To", kind("w", "who", { who: true })], ["Product", kind("w", "item")], ["Units", kind("n", "qty")], ["Unit price", kind("$", "each")], ["Line Total", kind("$", "amount"), { sum: 1 }], ["Rep", kind("w", "rep")]]),
];
const BILLS = [
  K("bills", "Amount", "Vendor bills|bills to pay|AP bills", [["Vendor", kind("w", "who")], ["Bill No.", kind("w", "no")], ["Bill Date", kind("d", "day")], ["Due Date", kind("d", "due")], ["Item", kind("w", "item")], ["Qty", kind("n", "qty")], ["Unit Cost", kind("$", "each")], ["Amount", kind("$", "amount"), { sum: 1 }]]),
  K("bills", "Total", "Supplier invoices|what we bought", [["Date", kind("d", "day")], ["Supplier", kind("w", "who")], ["Supplier Inv #", kind("w", "no")], ["Description", kind("w", "item")], ["Quantity", kind("n", "qty")], ["Cost", kind("$", "each")], ["Total", kind("$", "amount"), { sum: 1 }]]),
];
const POS = [
  K("purchase_orders", "Amount", "Open POs|open purchase orders", [["PO #", kind("w", "no")], ["Vendor", kind("w", "who")], ["Ordered", kind("d", "day")], ["Expected", kind("d", "due", { open: ["TBD", "?", "backordered"] })], ["Item", kind("w", "item")], ["Qty Ordered", kind("n", "qty")], ["Qty Received", kind("n", "got")], ["Unit Cost", kind("$", "each")], ["Amount", kind("$", "amount"), { sum: 1 }]]),
  K("purchase_orders", null, "PO tracker|on order", [["PO Number", kind("w", "no")], ["PO Date", kind("d", "day")], ["Supplier", kind("w", "who")], ["Material", kind("w", "item")], ["Ordered", kind("n", "qty")], ["Rec'd", kind("n", "got")], ["Due In", kind("d", "due", { open: ["TBD", "?"] })]]),
];
const COUNT = K("stock_count", null, "Stock count|inventory count|physical count", [["Item", kind("w", "item")], ["Location", kind("w", "bin")], ["Counted", kind("n", "qty")], ["Counted by", kind("w", "rep")]]);
const BANK = [
  K("statement", "Amount", "Checking activity|bank_export", [["Date", kind("d", "day")], ["Description", kind("w", "text")], ["Amount", kind("$", "amount")], ["Balance", kind("$", "left")]]),
  K("statement", null, "Bank statement|business checking", [["Posted", kind("d", "day")], ["Details", kind("w", "text")], ["Withdrawals", kind("$", "out")], ["Deposits", kind("$", "in")], ["Balance", kind("$", "left")]]),
];
const AGING = K("receivables", "Total", "AR aging|who owes us|A-R Aging Summary", [["Customer", kind("w", "who", { who: true })], ["Current", kind("$", "b0"), { sum: 1 }], ["1 - 30", kind("$", "b1"), { sum: 1 }], ["31 - 60", kind("$", "b2"), { sum: 1 }], ["61 - 90", kind("$", "b3"), { sum: 1 }], ["91 and over", kind("$", "b4"), { sum: 1 }], ["Total", kind("$", "amount"), { sum: 1 }]]);

function knownLines(what, s) {
  const c = s.c, lines = [], buys = s.buys;
  if (what === "invoices" || what === "bills" || what === "purchase_orders") {
    const sale = what === "invoices", n = sale ? c.int(22, 60) : what === "bills" ? c.int(9, 20) : c.int(6, 12), first = c.int(1100, 48000), before = sale ? c.pick(["", "INV-", "", "0"]) : what === "bills" ? "" : c.pick(["PO-", "P", ""]);
    const days = Array.from({ length: n }, () => plus(s.today, -c.int(sale ? 1 : 3, sale ? 290 : 90))).sort();
    days.forEach((day, i) => {
      const who = c.pick(sale ? s.cust : s.supp), no = what === "bills" ? `${c.pick(["", "A", "IN"])}${c.int(20000, 99000)}` : before + (first + i), k = c.int(1, sale ? 3 : 2), rep = c.pick(["DM", "KT", "house"]), due = plus(day, sale ? 30 : c.int(10, 45));
      for (const [item, price] of c.mix(sale ? s.items : buys).slice(0, k)) {
        const qty = price > 300 ? c.int(1, 4) : price < 2 ? c.int(2, 60) * 50 : c.int(1, 40), each = to2(price * (0.95 + c.r() * 0.1)) || 0.01, back = sale && c.hit(0.03) ? -1 : 1;
        lines.push({ no, day, due, who, item, qty: qty * back, each, amount: to2(qty * back * each), rep, got: c.hit(0.6) ? 0 : Math.floor(qty / 2) });
      }
    });
  } else if (what === "stock_count") for (const [item] of [...(s.trade.service ? [] : s.items), ...buys]) lines.push({ item, bin: `${c.pick(["A", "B", "C"])}-${c.int(1, 9)}`, qty: c.int(0, 480), rep: c.pick(s.people.slice(0, 3)) });
  else if (what === "statement") {
    let left = c.int(9000, 60000);
    for (const day of Array.from({ length: c.int(24, 44) }, () => plus(s.today, -c.int(2, 60))).sort()) {
      const into = c.hit(0.4), amount = to2((into ? 1 : -1) * (40 + c.r() * 2600));
      left = to2(left + amount); lines.push({ day, text: into ? `DEPOSIT ${c.pick(s.cust).toUpperCase()}` : c.pick([`ACH ${c.pick(s.supp).toUpperCase()}`, "PAYROLL SERVICE", "CITY UTILITIES", "CHECK 40" + c.int(10, 99), "FUEL CARD"]), amount, out: into ? null : -amount, in: into ? amount : null, left });
    }
  } else for (const who of s.cust.slice(0, c.int(7, 10))) { const b = [0.8, 0.5, 0.3, 0.2, 0.15].map((p) => (c.hit(p) ? to2(60 + c.r() * 3800) : 0)); if (!b.some(Boolean)) b[0] = 412.5; lines.push({ who, b0: b[0], b1: b[1], b2: b[2], b3: b[3], b4: b[4], amount: to2(b.reduce((x, y) => x + y, 0)) }); }
  return lines;
}

// ------------------------------------------------------------------ a shop's own facts --
function makeShop(trade, seed) {
  const c = chance(`${seed}:${trade.trade}`), s = { c, trade, rows: {}, order: {}, from: {}, line: null, days: null };
  s.today = plus("2026-11-20", -c.int(0, 420));
  const names = c.mix(cut(LAST)), places = c.mix(cut(PLACE));
  s.name = `${c.hit(0.5) ? names.pop() : places.pop()} ${c.pick(cut(trade.shop))}`;
  s.people = c.mix(cut(FIRST)).slice(0, 9).map((f, i) => `${f} ${names[i]}`);
  const many = c.int(10, 14), sorts = cut(trade.cust);
  s.cust = Array.from({ length: many }, (_, i) => { const sort = sorts[i % sorts.length]; return i % 3 === 0 ? `${names[i + 9] ?? places[i]} & Sons ${sort}` : `${places[i]} ${sort}${c.pick(["", "", " Inc", " LLC"])}`; });
  s.supp = cut(trade.supp).concat("Freight Lines", "Industrial Supply").map((x, i) => `${places[places.length - 1 - i] ?? "Apex"} ${x}`);
  const priced = (list) => c.mix(cut(list)).map((x) => { const i = x.lastIndexOf(":"); return [x.slice(0, i), to2(Number(x.slice(i + 1)) * (0.9 + c.r() * 0.25))]; });
  s.items = priced(trade.items).slice(0, 9); s.buys = priced(trade.buys);
  s.tables = trade.own.map((spec) => (spec.grid ? gridRows(s, spec) : ownRows(s, spec)));
  return s;
}
function ownRows(s, spec) {
  const c = s.c, heads = spec.cols.map((x) => c.pick(x.heads).replace(/^([^>]+)>/, "$1>")), most = Math.min(...spec.cols.map((x) => x.gen.most ?? 99)), n = Math.min(c.int(...spec.n), most);
  const dayCol = spec.cols.find((x) => x.gen.k === "d" && x.gen.a != null);
  s.days = spec.log && dayCol ? Array.from({ length: n }, () => plus(s.today, c.int(dayCol.gen.a, dayCol.gen.b))).sort() : null;
  const rows = [];
  for (let i = 0; i < n; i++) {
    const row = {}; // by the first wording of each heading, for a column worked out from another
    rows.push(spec.cols.map((x) => (row[x.heads[0]] = x.gen.f(s, row, i))));
  }
  s.days = null; s.rows[spec.key] = rows;
  return { spec, heads, cols: spec.cols, rows };
}
function gridRows(s, spec) {
  const [base, step] = spec.base, up = 1 + s.c.r() * 0.3;
  const rows = spec.sides.map((side, i) => [side, ...spec.tops.map((_, j) => { const v = base * up * (1 + i * 0.35) - step * j * (1 + i * 0.25); return spec.k === "n" && base > 100 ? Math.round(v / 10) * 10 : to2(Math.max(v, 0.25)); })]);
  return { spec, grid: true, rows };
}
const known = (s, spec) => ({ spec, heads: spec.cols.map((x) => x.heads[0]), cols: spec.cols, rows: knownLines(spec.what, s).map((line) => { s.line = line; return spec.cols.map((x) => x.gen.f(s) ?? null); }) });

// ------------------------------------------------------------------ writing one file down --
const ALIAS = [(n) => n.replace(" & ", " and "), (n) => n.replace(/ (Inc|LLC)$/, ""), (n) => n.toUpperCase(), (n) => `${n.replace(/ (Inc|LLC)$/, "")}, Inc.`, (n) => n.replace(/([a-z])\1/, "$1"), (n) => n];
const isWords = (d) => ["m/d/yy", "mm/dd/yyyy", "d/m/yy", "dd/mm/yyyy"].includes(d);
function dayWords(day, how) {
  const [y, m, d] = day.split("-"), M3 = MONTHS[+m - 1].slice(0, 3);
  return { "m/d/yy": `${+m}/${+d}/${y.slice(2)}`, "mm/dd/yyyy": `${m}/${d}/${y}`, "d/m/yy": `${+d}/${+m}/${y.slice(2)}`, "dd/mm/yyyy": `${d}/${m}/${y}`, iso: day, long: `${M3} ${+d}, ${y}`, dmon: `${+d}-${M3}-${y.slice(2)}` }[how];
}
const commas = (v, dp) => { const [a, b] = (dp == null ? String(Math.abs(v)) : Math.abs(v).toFixed(dp)).split("."); return (v < 0 ? "-" : "") + a.replace(/\B(?=(\d{3})+$)/g, ",") + (b ? `.${b}` : ""); };

/** One table on a tab, from line r0 and column c0 (both from 0). Gives back its truth, and the line after it. */
function lay(sheet, table, m, r0, c0, file) {
  const { spec } = table, c = chance(`${file.seed}:${spec.key}:${m.tab ?? ""}`), put = (r, col, v) => { while (sheet.rows.length <= r) sheet.rows.push([]); const row = sheet.rows[r]; while (row.length <= c0 + col) row.push(""); row[c0 + col] = v; };
  const tag = (x) => file.mess.add(x);
  let r = r0;
  if (table.grid) {
    const over = spec.over && m.over; if (over) { put(r, 1, spec.over); r++; tag("line over a grid"); }
    const tops = spec.tops.map((t) => (/^\d+$/.test(t) && !file.csv ? Number(t) : t)); put(r, 0, spec.corner); tops.forEach((t, j) => put(r, j + 1, t)); r++;
    const lines = [];
    table.rows.forEach(([side, ...boxes], i) => { put(r, 0, side); boxes.forEach((v, j) => { const ask = m.tbd && i > 1 && j === boxes.length - 1 && c.hit(0.4); put(r, j + 1, ask ? "call" : spec.k === "$" ? money(v, m, file) : v); lines.push({ at: r + 1, cells: { side, top: spec.tops[j], box: ask ? { unread: "call" } : v } }); if (ask) tag("TBD, ? or call where a figure belongs"); }); r++; });
    tag("grid");
    return { next: r, truth: { what: "own", noun: spec.nouns, grid: true, lines, headings: [spec.corner, ...spec.tops], links: {}, ask: false } };
  }
  let cols = table.cols.map((x, i) => ({ ...x, head: table.heads[i], i })), rows = table.rows.map((v, i) => ({ v, i }));
  const adds = cols.some((x) => x.sum), byWho = m.sections && spec.byWho;
  // a column said once above its lines, and not on each
  let section = null;
  if (m.sections) section = byWho ? cols[0] : cols.find((x) => x.i > 0 && x.gen.few && !x.gen.link && !x.gen.open && x.gen.k === "w" && !x.head.includes(">")) ?? null;
  if (spec.what !== "own" && !byWho) section = null;
  if (m.merges && cols.some((x) => x.merge) && !byWho) section = null;
  if (section) { cols = cols.filter((x) => x !== section); rows = group(rows, section.i); tag("section names on a line alone"); }
  const merged = m.merges && !section ? cols.find((x) => x.merge) : null;
  if (merged) { rows = group(rows, merged.i); tag("merged boxes"); }
  // the looks of each column
  const style = cols.map((x) => { const units = m.units && x.u, words = m.numwords && !units; return { units, words, yes: c.pick([["Y", "N"], ["Yes", "No"], ["yes", "no"], ["Y", "N"], ["x", ""]]), nil: x.gen.sparse && x.gen.k === "w" ? "" : m.nil }; });
  const head = cols.map((x) => x.head.replace(">", " ")), two = m.twohead && cols.some((x) => x.head.includes(">"));
  const legend = m.orange && (spec.orange ?? "look at this one"), gone = m.struck && (spec.struck ?? "done with"), told = [];
  if (m.orange && m.explain) told.push({ v: `orange = ${legend}`, red: true });
  if (m.struck && m.explain) told.push(`crossed out = ${gone}`);
  if (told.length && m.legend === "above") { told.forEach((t, i) => put(r, i * 2, t)); r++; tag("legend"); }
  const headAt = () => {
    if (two) { let last = null; cols.forEach((x, j) => { const [a, b] = x.head.split(">"); if (b) { if (a !== last) { put(r, j, a); const n = cols.filter((z) => z.head.startsWith(`${a}>`)).length; if (n > 1 && !file.csv) sheet.merges.push(`${letter(c0 + j)}${r + 1}:${letter(c0 + j + n - 1)}${r + 1}`); } last = a; } put(r + 1, j, b ?? a); }); r += 2; tag("headings over two rows"); }
    else { head.forEach((h, j) => put(r, j, h)); r++; }
  };
  const top = r; headAt();
  const alias = {}, lines = [], sums = new Map(), part = new Map(); let held = null, any = false, slashed = false;
  const write = (name) => { if (!m.alias) return name; if (!(name in alias)) alias[name] = c.pick(ALIAS)(name); if (alias[name] !== name) tag("names spelled differently"); return alias[name]; };
  const total = (label, of) => { put(r, 0, label); cols.forEach((x, j) => { if (x.sum && j > 0) put(r, j, x.gen.k === "$" ? money(to2(of.get(j) ?? 0), m, file) : to2(of.get(j) ?? 0)); }); r++; };
  let was, start = r;
  const closeMerge = () => { if (merged && r - start > 1 && !file.csv) { sheet.merges.push(`${letter(c0 + cols.indexOf(merged))}${start + 1}:${letter(c0 + cols.indexOf(merged))}${r}`); } };
  rows.forEach(({ v, i: id }, n) => {
    const own = chance(`${file.seed}:${spec.key}:${id}`);
    if (section && v[section.i] !== was) {
      if (n && m.subtotals && adds) { total(byWho ? `Total for ${was}` : "Subtotal", part); part.clear(); tag("subtotals"); }
      if (n && m.blanks) r++;
      was = v[section.i]; put(r, 0, byWho ? was : m.shout ? was.toUpperCase() : was); r++;
      if (n && m.again) { headAt(); tag("headings written again"); }
    } else if (merged) { if (n && v[merged.i] !== was) { closeMerge(); start = r; } was = v[merged.i]; }
    else if (m.blanks && n && own.hit(0.12)) { r++; tag("blank rows"); }
    const cells = {}, orange = m.orange && own.hit(0.22), struck = m.struck && !orange && own.hit(0.18);
    any ||= orange || struck; if (orange) tag("colored lines"); if (struck) tag("crossed out lines");
    cols.forEach((x, j) => {
      let raw = v[x.i], box, tru; const st = style[j], k = x.gen.k;
      if (m.older && k === "n" && typeof raw === "number" && own.hit(0.2)) raw = raw + 1;
      const add = (to) => typeof raw === "number" && to.set(j, (to.get(j) ?? 0) + raw);
      if (m.tbd && x.gen.open && own.hit(0.22)) { box = own.pick(x.gen.open); tru = { unread: box }; tag("TBD, ? or call where a figure belongs"); }
      else if (raw == null) { box = st.nil; tru = null; if (box) tag("N/A and dashes"); }
      else if (k === "n") { box = st.units ? `${commas(raw)} ${x.u}` : st.words ? commas(raw) : raw; tru = raw; if (st.units) tag("units in the box"); if (st.words) tag("numbers kept as words"); add(sums); add(part); }
      else if (k === "$") { box = money(raw, m, file); tru = raw; add(sums); add(part); }
      else if (k === "%") { box = m.pctWords || file.csv ? `${raw}%` : { percent: raw }; tru = raw; tag("percents"); }
      else if (k === "y") { box = raw ? st.yes[0] : st.yes[1]; tru = box === "" ? null : raw; }
      else if (k === "d") {
        const how = file.days; if (file.either) { raw = nearer(file.seed, id, file.at); }
        if (how === "real") { box = { day: raw }; tru = raw; tag("real date cells"); }
        else { box = dayWords(raw, how); tru = raw; if (isWords(how)) { slashed = true; file.slashed.push(raw); tag(how.startsWith("d") ? "dates day first" : "dates month first"); if (file.either && raw.slice(5, 7) !== raw.slice(8)) { const [y, a, b] = raw.split("-"); tru = { either: [`${y}-${a}-${b}`, `${y}-${b}-${a}`].sort() }; } } else tag("dates in words"); }
      } else { box = x.gen.who ? write(raw) : x.gen.person && m.alias ? raw.split(" ")[0] : raw; tru = box; if (/^0\d/.test(raw)) tag("numbers with leading zeros"); }
      cells[head[j]] = tru;
      if (merged === x && n && !file.csv && r !== start) box = "";
      put(r, j, orange ? { v: box, red: true } : struck && box !== "" ? { v: box, struck: true } : box);
    });
    if (m.margin && own.hit(0.13)) { put(r, cols.length + 1, own.pick(["ask Bev about this", "see email", "called twice", "<-- check this", "new", "per phone call"])); tag("notes in the margin"); }
    lines.push({ at: r + 1, cells }); r++;
  });
  closeMerge();
  if (section && m.subtotals && adds) total(byWho ? `Total for ${was}` : "Subtotal", part);
  if (m.total && cols.some((x, j) => x.sum && j > 0)) { if (m.blanks) r++; total(m.total, sums); tag("total line"); }
  if (told.length && m.legend !== "above") { r++; told.forEach((t) => { put(r, 0, t); r++; }); tag("legend"); }
  const links = {};
  for (const x of cols) if (x.gen.link) links[x.head.replace(">", " ")] = x.gen.link;
  const either = lines.some((l) => Object.values(l.cells).some((v) => v?.either)), ask = (any && !m.explain) || either;
  if (either) tag("days nobody can tell");
  if (spec.what === "own") return { next: r, wide: cols.length, top, slashed, truth: { what: "own", noun: spec.nouns, lines, headings: head, links, ask } };
  const amount = spec.amount && cols.findIndex((x) => x.head === spec.amount), sum = to2(rows.reduce((t, { v }) => t + (spec.amount ? v[cols[amount].i] : 0), 0));
  const truth = { what: spec.what, noun: [], lines_n: lines.length, ...(spec.amount ? { total: sum } : {}), headings: head, links: {}, ask };
  Object.defineProperty(truth, "proof", { value: { lines, amount: spec.amount } });
  return { next: r, wide: cols.length, top, truth };
}
const letter = (i) => (i >= 26 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const group = (rows, i) => { const by = new Map(); for (const x of rows) by.set(x.v[i], [...(by.get(x.v[i]) ?? []), x]); return [...by.values()].flat(); };
function money(v, m, file) {
  if (m.money === "words") { file.mess.add("dollar signs typed in"); return v < 0 ? `($${commas(-v, 2)})` : `$${commas(v, 2)}`; }
  if (m.money === "look" && !file.csv) { file.mess.add("shown as dollars"); return { money: v }; }
  return v;
}
/** A day whose two readings are both real days before the file was saved, so that nothing gives the order away. */
function nearer(seed, id, saved) {
  // month and day are drawn the same way, so neither place looks more like the month; the file is saved after December 12
  const c = chance(`${seed}:day:${id}`), two = (n) => String(n).padStart(2, "0");
  return `${saved.slice(0, 4)}-${two(c.int(1, 12))}-${two(c.int(1, 12))}`;
}
const quoted = (v, sep) => { const t = String(v); return t.includes(sep) || /["\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };

/** Mess for one tab: a few of these, never all. */
function messFor(c, table, plain) {
  const pool = c.mix(["title", "blanks", "sections", "merges", "orange", "struck", "margin", "tbd", "units", "numwords", "twohead", "alias", "total", "tbd"]).slice(0, plain ? 2 : c.int(3, 6)), has = (x) => pool.includes(x);
  return { title: has("title"), blanks: has("blanks"), sections: has("sections"), subtotals: c.hit(0.6), again: c.hit(0.15), shout: c.hit(0.4), merges: has("merges") || (table.cols?.some((x) => x.merge) && c.hit(0.85)), orange: has("orange") || (!!table.spec.orange && c.hit(0.3)), struck: has("struck") || (!!table.spec.struck && c.hit(0.35)), explain: c.hit(0.7), legend: c.pick(["above", "below"]),
    margin: has("margin"), tbd: has("tbd") || c.hit(0.4), units: has("units"), numwords: has("numwords") && c.hit(0.6), twohead: has("twohead") || c.hit(0.45), alias: has("alias"), total: has("total") ? c.pick(["Total", "TOTAL", "Totals", "Grand total"]) : null, over: c.hit(0.6),
    nil: c.pick(["", "", "-", "N/A", "n/a", "--"]), money: c.pick(["plain", "look", "look", "words"]), pctWords: c.hit(0.3) };
}

/** A plan of a file -> the file as book.mjs wants it, and its truth. */
function write(plan, shop) {
  const file = { seed: plan.seed, csv: plan.csv, days: plan.days, either: plan.either, at: plan.at, slashed: [], mess: new Set(plan.tags ?? []) }, sheets = [], truth = [];
  for (const tab of plan.tabs) {
    const sheet = { name: tab.name, rows: [], merges: [] }; if (tab.hidden) { sheet.hidden = true; file.mess.add("hidden tab"); }
    const say = (t) => { truth.push({ file: plan.name, tab: plan.csv ? null : tab.name, ...t, ...(tab.hidden ? { hidden: true } : {}) }); if (t.proof) Object.defineProperty(truth.at(-1), "proof", { value: t.proof }); }, nothing = () => say({ what: "nothing", noun: [], lines: [], headings: [], links: {}, ask: false });
    if (tab.words) { sheet.rows = tab.words.map((w) => (Array.isArray(w) ? w : w ? [w] : [])); nothing(); file.mess.add(tab.tag); }
    else {
      let r = 0; const { table, m } = tab;
      if (m.title) { sheet.rows.push([shop.name]); sheet.rows.push([tab.title]); r = 2; if (m.blanks) { sheet.rows.push([]); r = 3; } file.mess.add("title above the headings"); if (!plan.csv && m.over) sheet.merges.push("A1:D1"); }
      else if (tab.counted) { sheet.rows.push([tab.title]); r = 1; }
      const got = lay(sheet, table, { ...m, margin: m.margin && !tab.side, tab: tab.name }, r, 0, file); say(got.truth);
      if (tab.side) {
        const below = tab.below || table.grid, small = lay(sheet, tab.side, { nil: "", money: "plain", yes: 0 }, below ? got.next + 2 : got.top, below ? 0 : got.wide + 2, { ...file, seed: file.seed + "s" });
        say(small.truth); file.mess.add(below ? "second table below" : "second table beside");
      }
    }
    if (!sheet.merges.length) delete sheet.merges;
    sheets.push(sheet);
  }
  // a file whose slash dates prove nothing and was not meant to: its days are kept another way
  if (file.slashed.length && !plan.either && !file.slashed.some((d) => +d.slice(8) > 12)) return write({ ...plan, days: plan.csv ? "iso" : "real" }, shop);
  let out;
  if (plan.csv) {
    const wide = Math.max(...sheets[0].rows.map((r) => r.length));
    out = { name: plan.name, at: plan.at, csv: sheets[0].rows.map((r) => Array.from({ length: wide }, (_, i) => quoted(r[i] ?? "", plan.csv)).join(plan.csv)).join(plan.crlf ? "\r\n" : "\n") + "\n" };
    file.mess.add(plan.csv === ";" ? "csv with semicolons" : "csv"); if (out.csv.includes('"')) file.mess.add("csv with quotes");
  } else out = { name: plan.name, at: plan.at, sheets };
  Object.defineProperty(out, "mess", { value: [...file.mess] });
  return { file: out, truth };
}

// ------------------------------------------------------------------ a shop's pile --
function pileOf(trade, seed, sells) {
  const s = makeShop(trade, seed), c = chance(`${seed}:${trade.trade}:pile`), plans = [], used = new Set();
  const nameOf = (base, ext) => { let n = `${base}${ext}`, k = 2; while (used.has(n.toLowerCase())) n = `${base} ${k++}${ext}`; used.add(n.toLowerCase()); return n; };
  const saved = () => plus(s.today, c.int(3, 14)), dayStyle = (csv) => (c.hit(0.22) ? c.pick(["d/m/yy", "dd/mm/yyyy"]) : c.pick(csv ? ["m/d/yy", "mm/dd/yyyy", "iso", "mm/dd/yyyy"] : ["real", "real", "m/d/yy", "mm/dd/yyyy", "long", "dmon", "iso"]));
  const smalls = trade.small.map((b, i) => {
    const cols = b.heads.map((h, j) => { const all = b.rows.map((r) => r[j]), num = (j > 0 || /^(Angle|Year)$/.test(h)) && !/no\.$/.test(h) && all.every((x) => /^-?\d+(\.\d+)?$/.test(x)); return { heads: [h], gen: { k: num ? "n" : "w" }, num }; });
    return { spec: { key: `small${i}`, what: "own", nouns: b.nouns }, heads: b.heads, cols, rows: b.rows.map((r) => r.map((x, j) => (cols[j].num ? Number(x) : x))) };
  });
  const tabName = (t) => { const n = c.pick(t.spec.files).replace(/[\\/?*[\]:]/g, "-").slice(0, 31); return c.hit(0.3) ? "Sheet1" : n; };
  const plan = (table, extra = {}) => {
    const csv = extra.csv ?? (!table.grid && c.hit(0.2) ? c.pick([",", ",", ";"]) : false), base = c.pick(table.spec.files), m = { ...messFor(c, table, csv), ...extra.m };
    if (csv) Object.assign(m, { orange: false, struck: false, merges: false, twohead: false, money: m.money === "look" ? "words" : m.money });
    return { name: nameOf(csv && c.hit(0.5) ? base.toLowerCase().replace(/\W+/g, "_") : base, csv ? ".csv" : ".xlsx"), at: saved(), csv, crlf: c.hit(0.4), days: dayStyle(csv), seed: `${seed}:${trade.trade}:${table.spec.key}`, tabs: [{ name: tabName(table), title: base, table, m }], ...extra.plan };
  };
  // the shop's own lists: most by themselves, a few together in one workbook, a log on a tab a month
  const full = c.hit(0.3), mine = c.mix(s.tables).slice(0, full ? 8 : c.int(5, s.tables.length)); let either = c.hit(0.3);
  const together = !full && c.hit(0.6) ? mine.filter((t) => !t.spec.log).slice(0, c.int(2, 3)) : [];
  for (const table of mine) {
    if (together.length > 1 && together.includes(table)) continue;
    const dayCols = table.cols?.filter((x) => x.gen.k === "d") ?? [], first = table.cols?.findIndex((x) => x.gen.k === "d");
    if (table.spec.log && c.hit(0.35)) {
      const p = plan(table, { csv: false, m: { sections: false } }), by = new Map(), long = c.hit(0.5); for (const row of table.rows) { const k = row[first].slice(0, 7); by.set(k, [...(by.get(k) ?? []), row]); }
      if (by.size > 1) { p.tabs = [...by].map(([k, rows]) => { const name = long ? MONTHS[+k.slice(5) - 1] : `${MONTHS[+k.slice(5) - 1].slice(0, 3)} ${k.slice(2, 4)}`; return { name, title: `${table.spec.files[0]} ${MONTHS[+k.slice(5) - 1]} ${k.slice(0, 4)}`, table: { ...table, rows }, m: p.tabs[0].m }; }); p.tags = ["a tab for each month"]; }
      if (new Set(p.tabs.map((t) => t.name)).size === p.tabs.length) { plans.push(p); continue; }
      used.delete(p.name.toLowerCase());
    }
    const p = plan(table);
    if (either && dayCols.length === 1 && dayCols[0].gen.b <= 0) { either = false; p.either = true; p.days = c.pick(["m/d/yy", "mm/dd/yyyy"]); p.at = `${s.today.slice(0, 4)}-12-${c.int(14, 30)}`; }
    if (!p.csv && smalls.length && c.hit(0.3)) { p.tabs[0].side = smalls.pop(); p.tabs[0].below = c.hit(0.5); }
    else if (!p.csv && !p.either && smalls.length && c.hit(0.12)) p.tabs.push({ name: "Lists", hidden: true, title: "", table: smalls.pop(), m: { nil: "", money: "plain" } });
    plans.push(p);
  }
  if (together.length > 1) {
    const p = plan(together[0], { csv: false }); used.delete(p.name.toLowerCase()); p.name = nameOf(c.pick(["Shop book", "MASTER", `${s.name} lists`, "Office stuff"]), ".xlsx");
    p.tabs = together.map((table) => ({ name: c.pick(table.spec.files).slice(0, 31), title: c.pick(table.spec.files), table, m: messFor(c, table) })); plans.push(p);
  }
  // what the office exports
  const calm = { sections: false, orange: false, struck: false, margin: false, units: false, merges: false, twohead: false }, office = (spec, m) => plans.push(plan(known(s, spec), { csv: c.hit(0.4) ? c.pick([",", ",", ";"]) : false, m: { ...calm, ...m } }));
  if (sells) {
    const spec = c.pick(SALES), table = known(s, spec), months = c.hit(0.2), p = plan(table, { csv: months ? false : c.hit(0.5) ? c.pick([",", ",", ";"]) : false, m: { ...calm, sections: !months && !!spec.byWho && c.hit(0.6) } });
    if (months) { const by = new Map(), k = table.cols.findIndex((x) => x.gen.k === "d"); for (const row of table.rows) { const mo = row[k].slice(0, 7); by.set(mo, [...(by.get(mo) ?? []), row]); } p.tabs = [...by].map(([mo, rows]) => ({ name: `${MONTHS[+mo.slice(5) - 1].slice(0, 3)} ${mo.slice(0, 4)}`, title: `Sales ${MONTHS[+mo.slice(5) - 1]} ${mo.slice(0, 4)}`, table: { ...table, rows }, m: p.tabs[0].m })); p.tags = ["a tab for each month"]; }
    else if (!p.csv && c.hit(0.45)) { // a pivot of the same lines, on its own tab
      const who = spec.cols.findIndex((x) => x.gen.who), amt = spec.cols.findIndex((x) => x.heads[0] === spec.amount), sums = new Map(); for (const row of table.rows) sums.set(row[who], to2((sums.get(row[who]) ?? 0) + row[amt]));
      p.tabs.push({ name: c.pick(["Pivot", "Summary", "Sheet2"]), tag: "pivot or summary tab", words: [["Row Labels", `Sum of ${spec.amount}`], ...[...sums].sort(), ["Grand Total", to2([...sums.values()].reduce((a, b) => a + b, 0))]] });
    }
    plans.push(p);
  }
  if ((full && c.hit(0.85) || c.hit(0.75))) office(c.pick(BILLS));
  if ((full && c.hit(0.85) || c.hit(0.6))) office(c.pick(POS), { tbd: c.hit(0.6) });
  if ((full && c.hit(0.85) || c.hit(0.3))) office(c.pick(BANK), { numwords: false, total: null, alias: false });
  if ((full && c.hit(0.85) || c.hit(0.35))) { office(COUNT, { title: false, total: null }); const p = plans.at(-1); p.tabs[0].counted = true; p.tabs[0].title = `Counted ${said(plus(s.today, -c.int(2, 60)))}`; }
  if (sells && (full && c.hit(0.85) || c.hit(0.35))) office(AGING, { total: "TOTAL" });
  // what gathers in any workbook
  for (const p of plans) if (!p.csv) {
    if (c.hit(0.06)) p.tabs.unshift({ name: c.pick(["READ ME", "Notes", "About"]), tag: "cover note tab", words: [`${s.name}`, "", ...c.mix([`Last cleaned up by ${c.pick(s.people).split(" ")[0]}.`, "Please don't sort this.", "Ask before you delete anything.", "Old years are on the other computer.", `${c.pick(s.people).split(" ")[0]} keeps this one, tell them if something is off.`, "Print on the big paper.", `Started ${said(plus(s.today, -c.int(200, 900)))}`]).slice(0, c.int(2, 4))] });
    if (c.hit(0.16)) for (const n of c.pick([["Sheet2"], ["Sheet2", "Sheet3"], ["Sheet3"]])) if (!p.tabs.some((t) => t.name === n)) p.tabs.push({ name: n, tag: "empty tab", words: [] });
    const t = p.tabs.find((x) => x.table && !x.table.grid && x.table.spec.what === "own"), by = t?.table.cols.findIndex((x) => x.gen.few) ?? -1;
    if (p.tabs.length === 1 && by >= 0 && !t.side && c.hit(0.12)) { const n = new Map(); for (const row of t.table.rows) n.set(row[by], (n.get(row[by]) ?? 0) + 1); p.tabs.push({ name: "Summary", tag: "pivot or summary tab", words: [["Row Labels", `Count of ${t.table.heads[0].replace(">", " ")}`], ...[...n].sort(), ["Grand Total", t.table.rows.length]] }); }
  }
  if (c.hit(0.15)) plans.push({ name: nameOf("Book1", ".xlsx"), at: saved(), days: "real", seed: "0", tabs: [{ name: "Sheet1", tag: "a file with one stray word", words: [c.pick(["test", "asdf", "do not delete"])] }] });
  const made = plans.map((p) => ({ p, ...write(p, s) }));
  // a second file of the same thing: the same bytes again, or as it stood some days ago
  const twice = c.mix(made.filter(({ p }) => p.tabs.every((t) => t.table) && !p.either)).slice(0, full ? c.int(2, 4) : c.pick([0, 1, 1, 2]));
  for (const { p, file, truth } of twice) {
    const dot = p.name.lastIndexOf("."), base = p.name.slice(0, dot), ext = p.name.slice(dot), one = p.tabs.length === 1 && !p.tabs[0].table.grid && p.tabs[0].table.rows.length > 7, old = one && c.hit(0.55);
    const name = nameOf(old ? c.pick([`Copy of ${base}`, `${base} OLD`, `${base} - backup`]) : c.pick([`${base} (1)`, `Copy of ${base}`]), ext); let f = { ...file, name };
    if (old) { const t = p.tabs[0]; f = write({ ...p, name, at: s.today, tabs: [{ ...t, m: { ...t.m, older: true, tbd: false }, table: { ...t.table, rows: t.table.rows.slice(0, -c.int(2, 4)) } }] }, s).file; f = { ...f }; }
    Object.defineProperty(f, "mess", { value: [old ? "older copy" : "same file twice"] });
    made.push({ p, file: f, truth: truth.map((t) => ({ file: name, tab: t.tab, what: "copy", of: p.name, noun: t.noun, lines: [], headings: t.headings, links: {}, ask: false })) });
  }
  const truth = made.flatMap((m) => m.truth), nouns = new Map(mine.map((t) => [t.spec.key, t.spec.nouns[0]])), itemsKept = truth.some((t) => t.what !== "copy" && ["invoices", "stock_count"].includes(t.what));
  // a link stands only where what it names is in the pile
  for (const t of truth) for (const [h, to] of Object.entries(t.links)) if (to === "item") { if (!itemsKept) delete t.links[h]; } else if (!["customer", "supplier"].includes(to)) { if (nouns.has(to)) t.links[h] = nouns.get(to); else delete t.links[h]; }
  const shop = { name: s.name, trade: trade.trade, files: c.mix(made.map((m) => m.file)), truth };
  Object.defineProperty(shop, "aliased", { value: true });
  return shop;
}

export function freshShops(n = 20, seed = 1) {
  const c = chance(`fresh:${seed}`), trades = c.mix(TRADES), quiet = new Set(c.mix(Array.from({ length: n }, (_, i) => i)).slice(0, Math.round(n / 5)));
  return Array.from({ length: n }, (_, i) => {
    for (let go = 0; ; go++) { const shop = pileOf(trades[i % trades.length], `${seed}:${i}:${go}`, !quiet.has(i)); if (shop.files.length >= 8 && shop.files.length <= 20) return shop; }
  });
}

// ------------------------------------------------------------------ the check: the truth beside the cells, read again --
function csvRows(text) {
  const sep = [";", ","].sort((a, b) => text.split("\n").filter((l) => l.includes(b)).length * 100 + text.split(b).length - (text.split("\n").filter((l) => l.includes(a)).length * 100 + text.split(a).length))[0], rows = [[]]; let cell = "", q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === '"' && text[i + 1] === '"') { cell += ch; i++; } else if (ch === '"') q = false; else cell += ch; } else if (ch === '"') q = true; else if (ch === sep) { rows.at(-1).push(cell); cell = ""; } else if (ch === "\n") { rows.at(-1).push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); } else cell += ch; }
  return rows;
}
const bare = (x) => (x && typeof x === "object" && "v" in x ? x.v : x ?? ""), show = (x) => { const v = bare(x); return typeof v === "object" ? v.day ?? v.money ?? v.percent : v; };
function figure(v) { v = bare(v); if (typeof v === "number") return v; if (typeof v === "object") return v.money ?? v.percent ?? NaN; const m = String(v).match(/^(\()?\$?(-?[\d,]*\.?\d+)\)?(%| [A-Za-z ]+)?$/); return m ? Number(m[2].replace(/,/g, "")) * (m[1] ? -1 : 1) : NaN; }
function daysSaid(v) {
  v = bare(v); if (v.day) return [v.day]; const t = String(v), two = (n) => String(n).padStart(2, "0"); if (/^\d{4}-\d\d-\d\d$/.test(t)) return [t];
  let m = t.match(/^(\d+)\/(\d+)\/(\d+)$/); if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3], [a, b] = [+m[1], +m[2]]; return [...new Set([a <= 12 && `${y}-${two(a)}-${two(b)}`, b <= 12 && `${y}-${two(b)}-${two(a)}`].filter(Boolean))].sort(); }
  const mon = (x) => two(MONTHS.findIndex((n) => n.startsWith(x)) + 1); m = t.match(/^([A-Z][a-z]{2}) (\d+), (\d{4})$/); if (m) return [`${m[3]}-${mon(m[1])}-${two(m[2])}`];
  m = t.match(/^(\d+)-([A-Z][a-z]{2})-(\d\d)$/); return m ? [`20${m[3]}-${mon(m[2])}-${two(m[1])}`] : [];
}
export function check(shop) {
  const wrong = [], say = (t, x) => wrong.push(`${shop.name} / ${t.file} / ${t.tab}: ${x}`), names = shop.files.map((f) => f.name.toLowerCase());
  if (new Set(names).size !== names.length) wrong.push(`${shop.name}: two files of one name`);
  if (!(shop.files.length >= 8 && shop.files.length <= 20)) wrong.push(`${shop.name}: ${shop.files.length} files`);
  for (const f of shop.files) for (const s of f.sheets ?? [{ name: null }]) if (!shop.truth.some((t) => t.file === f.name && t.tab === s.name)) wrong.push(`${shop.name} / ${f.name} / ${s.name}: no truth`);
  for (const f of shop.files) if (f.sheets && new Set(f.sheets.map((s) => s.name.toLowerCase())).size !== f.sheets.length) wrong.push(`${shop.name} / ${f.name}: two tabs of one name`);
  const slashes = new Map(shop.files.map((f) => [f.name, (f.csv != null ? csvRows(f.csv) : f.sheets.flatMap((s) => s.rows)).flat().map((x) => String(show(x) ?? "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/)).filter(Boolean)]));
  for (const t of shop.truth) {
    const f = shop.files.find((x) => x.name === t.file), sheet = f?.sheets?.find((x) => x.name === t.tab), rows = f?.csv != null ? csvRows(f.csv) : sheet?.rows;
    if (!rows) { say(t, "no such tab"); continue; }
    if (t.what === "copy") { if (!shop.files.some((x) => x.name === t.of)) say(t, "copy of nothing"); else if (f.at > shop.files.find((x) => x.name === t.of).at) say(t, "a copy newer than its original"); continue; }
    if (t.what === "nothing") continue;
    const lines = t.lines ?? t.proof.lines, merged = (r, c) => { for (const m of sheet?.merges ?? []) { const [, a, x, b, y] = m.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/); if (a === b && a === letter(c) && r + 1 >= +x && r + 1 <= +y) return +x - 1; } return r; };
    if (!lines.length) { say(t, "no lines"); continue; }
    if (new Set(t.headings).size !== t.headings.length) say(t, "one heading twice");
    const first = lines[0].at - 1; let col = null;
    const text = (r, c) => String(show(rows[r]?.[c]) ?? "").trim();
    // the headings stand together on a line above the first of its lines, or on two
    for (let r = first - 1; r >= 0 && !col; r--) for (let c0 = 0; c0 < (rows[r].length || 0) && !col; c0++) {
      let over = ""; const ok = t.headings.every((h, j) => { const low = text(r, c0 + j), up = r ? text(r - 1, c0 + j) : ""; if (up) over = up; return low === h || (over && `${over} ${low}` === h); }); if (ok) col = c0;
    }
    if (col == null) { say(t, `headings not found: ${t.headings.join(" | ")}`); continue; }
    const seen = slashes.get(t.file), sure = seen.some((m) => +m[1] > 12) ? "d" : seen.some((m) => +m[2] > 12) ? "m" : null;
    if (seen.some((m) => +m[1] > 12) && seen.some((m) => +m[2] > 12)) say(t, "both day orders in one file");
    const same = (tru, box, r) => {
      const v = show(box), txt = String(v ?? "").trim();
      if (tru === null) return ["", "-", "--", "N/A", "n/a"].includes(txt);
      if (tru === true) return /^(y|yes|x)$/i.test(txt); if (tru === false) return /^(n|no)$/i.test(txt);
      if (tru.unread) return txt === tru.unread && Number.isNaN(figure(box)) && !daysSaid(box).length;
      if (tru.either) return !sure && String(daysSaid(box)) === String(tru.either);
      if (typeof tru === "number") return Math.abs(figure(box) - tru) < 1e-9;
      const ds = daysSaid(box);
      if (/^\d{4}-\d\d-\d\d$/.test(tru)) return ds.length === 1 ? ds[0] === tru : ds.length === 2 && !!sure && ds.includes(tru) && (sure === "d") === (+txt.split("/")[0] === +tru.slice(8));
      return txt === tru && !ds.length;
    };
    if (t.grid) {
      for (const l of lines) { const j = t.headings.indexOf(l.cells.top, 1); if (text(l.at - 1, col) !== l.cells.side || !same(l.cells.box, rows[l.at - 1][col + j])) say(t, `line ${l.at} ${JSON.stringify(l.cells)}`); }
      if (lines.length !== new Set(lines.map((l) => l.at)).size * (t.headings.length - 1)) say(t, "boxes missing");
    } else {
      if (new Set(lines.map((l) => l.at)).size !== lines.length) say(t, "a line twice");
      for (const l of lines) t.headings.forEach((h, j) => { const r = merged(l.at - 1, col + j); if (!(h in l.cells) || !same(l.cells[h], rows[r]?.[col + j], r)) say(t, `line ${l.at} ${h}: ${JSON.stringify(l.cells[h])} but ${JSON.stringify(rows[r]?.[col + j])}`); });
      // between its first line and its last, whatever is not in the truth is a total, a name alone, or the headings again
      const mine = new Set(lines.map((l) => l.at - 1));
      for (let r = first; r < lines.at(-1).at; r++) { if (mine.has(r)) continue; const said = t.headings.map((_, j) => text(r, col + j)).filter(Boolean); if (said.length > 1 && !/total/i.test(said[0]) && !said.every((x) => t.headings.some((h) => h.includes(x)))) say(t, `line ${r + 1} is in no truth: ${said.join(" | ")}`); }
      const over = rows[lines.at(-1).at]; if (over && t.headings.filter((_, j) => text(lines.at(-1).at, col + j)).length > 1 && !/total/i.test(text(lines.at(-1).at, col))) say(t, "a line under the last one");
    }
    if (t.what !== "own") { if (t.lines_n !== lines.length) say(t, "lines_n"); if (t.proof.amount) { const j = t.headings.indexOf(t.proof.amount), sum = lines.reduce((x, l) => x + figure(rows[l.at - 1][col + j]), 0); if (Math.abs(sum - t.total) > 0.005) say(t, `total ${t.total}, its lines ${sum}`); } }
    for (const [h, to] of Object.entries(t.links)) { if (!t.headings.includes(h)) say(t, `link of no heading ${h}`); if (!["customer", "item", "supplier"].includes(to) && !shop.truth.some((x) => x.what === "own" && x.noun[0] === to)) say(t, `link to nothing: ${to}`); }
    const colors = lines.some((l) => rows[l.at - 1].some((x) => x?.red || x?.struck)), told = rows.some((r) => r.some((x) => /^(orange|crossed out) = /.test(String(show(x) ?? "")))), open = lines.some((l) => Object.values(l.cells).some((v) => v?.either));
    if (t.what === "own" && !t.grid && t.ask !== ((colors && !told) || open) && !shop.truth.some((x) => x !== t && x.file === t.file && x.tab === t.tab)) say(t, `ask is ${t.ask}`);
  }
  return wrong;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { readFile } = await import("../../../lib/formats.js"), began = Date.now(), wrong = [], count = {}, add = (k, x) => { (count[k] ??= new Map()).set(x, (count[k].get(x) ?? 0) + 1); };
  const sets = [1, 2].map((seed) => freshShops(20, seed)), shops = sets.flat();
  if (JSON.stringify(sets[0]) !== JSON.stringify(freshShops(20, 1))) wrong.push("the same seed gave other shops");
  if (sets[0].some((a) => sets[1].some((b) => a.name === b.name && a.trade === b.trade))) wrong.push("two seeds gave one shop");
  let files = 0, lines = 0, asks = 0;
  for (const shop of shops) {
    wrong.push(...check(shop)); add("trade", shop.trade); add("files in a pile", shop.files.length); add("sales file", shop.truth.some((t) => t.what === "invoices") ? "has one" : "none");
    for (const t of shop.truth) { add("what", t.what); lines += t.lines?.length || t.lines_n || 0; if (t.ask) asks++; }
    for (const f of shop.files) {
      files++; for (const m of f.mess) add("mess (files)", m);
      const b = bytesOf(f); if (!b.bytes?.length) { wrong.push(`${shop.name} / ${f.name}: no bytes`); continue; }
      try {
        const got = await readFile(b.bytes, { apart: true, clocks: true }), all = got.sheets.map((x) => x.text).join("\n").replace(/""/g, '"');
        for (const t of shop.truth) if (t.file === f.name && t.what === "own" && !t.grid && !t.hidden) for (const l of t.lines) for (const v of Object.values(l.cells)) if (typeof v === "string" && !/^\d{4}-/.test(v) && !all.includes(v)) wrong.push(`${shop.name} / ${f.name}: read back without "${v}"`);
        const full = f.csv != null ? 1 : f.sheets.filter((x) => x.rows.length && !x.hidden).length; for (const x of f.sheets?.filter((x) => x.hidden) ?? []) if (!got.sheets[0].marks?.hidden_sheets?.some((h) => h.name === x.name)) wrong.push(`${shop.name} / ${f.name}: the hidden tab ${x.name} is not named`); if (got.sheets.filter((x) => x.text.trim()).length !== full) wrong.push(`${shop.name} / ${f.name}: ${got.sheets.length} tabs read back of ${full}`);
      } catch (e) { wrong.push(`${shop.name} / ${f.name}: ${e.message}`); }
    }
  }
  for (const [k, m] of Object.entries(count)) console.log(`${k}: ${[...m].sort((a, b) => (typeof a[0] === "number" ? a[0] - b[0] : b[1] - a[1])).map(([x, n]) => `${x} ${n}`).join(", ")}`);
  console.log(`${shops.length} shops, ${files} files, ${lines} truth lines, ${asks} tables to ask about, ${Date.now() - began} ms`);
  console.log(wrong.length ? `WRONG ${wrong.length}\n${wrong.slice(0, 40).join("\n")}` : "every truth line stands in its cell, and every file is read back");
  if (wrong.length) process.exitCode = 1;
}
