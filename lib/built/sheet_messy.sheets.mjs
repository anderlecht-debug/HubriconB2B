// Thirty sheets as shops lay them out, every one invented, each with what is true of it (lib/built/sheet_messy.test.mjs reads them). They were written
// before the reader was changed for them. A line of `text` is a line of the sheet and "|" parts its boxes.
//   kind   what the piece keeps, as their Claude would have written it after being told the shape of the sheet
//   want   the entries that are really there, by property. Nothing else may come in, and nothing of it may come in otherwise
//   help   what the person says where the reader can't know it by itself: the answers that go with the look (lib/built/sheet_door.js)
//   needs  words the look must say: something the owner would need, that is no entry
const T = (means) => ({ type: "text", means }), D = (means) => ({ type: "date", means }), N = (means, unit = "pieces") => ({ type: "number", means, unit }), $ = (means) => ({ type: "number", means, unit: "$" });
const kind = (name, key, properties, sheet) => ({ id: name.toLowerCase().replace(/ /g, "_"), name, plural: /(ch|sh|x|s)$/.test(name) ? `${name}es` : `${name}s`, means: `one ${name.toLowerCase()}`, key: key ?? "known_as", properties: key ? properties : { known_as: T("what Hubricon calls it, since no column of the sheet names each"), ...properties }, ...(sheet ? { sheet } : {}) });
/** Lines of a sheet, as the text of one that was saved with commas. */
export const csv = (text) => text.replace(/^\n/, "").split("\n").map((l) => l.split("|").map((c) => { const x = c.trim(); return /[",]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; }).join(",")).join("\n");
const rows = (k, text) => { const [head, ...lines] = text.trim().split("\n").map((l) => l.split("|").map((c) => c.trim())); return lines.map((cells) => Object.fromEntries(cells.map((c, i) => [head[i], k.properties[head[i]]?.type === "number" && c !== "" ? Number(c) : c]).filter(([, c]) => c !== ""))); };
const sheet = (layout, id, k, text, want, more = {}) => ({ layout, id, kind: k, sheets: [{ name: "", text: csv(text) }], want: rows(k, want), ...more });

const JOB = kind("Shop job", "job", { job: T("the number of the job"), customer: T("who it is for"), due: D("the day it is due"), qty: N("how many pieces") }, { job: "Job", customer: "Customer", due: "Due", qty: "Qty" });
const PRICE = kind("Price step", null, { size: T("the size of the sheet"), quantity: N("the quantity it is priced at"), price: $("what one order of that costs") }, { size: "Size" });
const PART = kind("Stock part", "part", { part: T("the part number"), what: T("what it is"), on_hand: N("how many are here"), bin: T("where it stands") }, { part: "Part", what: "Description", on_hand: "On hand", bin: "Bin" });

export const SHEETS = [
  // ── title lines ──
  sheet("title lines", "a title and a date", JOB, `
Halden Frame Shop
Job board, printed 6/5/2026

Job|Customer|Due|Qty
F-201|Orchard Signs|6/12/2026|40
F-202|Bell & Sons|6/15/2026|12
F-203|Tidewater Fit-out|6/19/2026|150`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-203|Tidewater Fit-out|2026-06-19|150`),
  sheet("title lines", "a title in four boxes, as wide as the headings", JOB, `
Halden Frame Shop|Job board|Rev C|Kept by Bea
Job|Customer|Due|Qty
F-201|Orchard Signs|6/12/2026|40
F-202|Bell & Sons|6/15/2026|12
F-203|Tidewater Fit-out|6/19/2026|150`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-203|Tidewater Fit-out|2026-06-19|150`),
  sheet("title lines", "a title of three boxes over headings nobody's software names", kind("Mold", "mold", { mold: T("the name of the mold"), cavities: N("how many cavities it has"), press: T("the press it runs in"), last_cleaned: D("the day it was last cleaned") }), `
Corliss Plastics|Mold list|Tool room
Mold|Cavities|Press|Last cleaned
Cap 38|8|Press 2|5/4/2026
Tray lid|2|Press 5|4/20/2026
Handle|4|Press 2|5/28/2026`, `
mold|cavities|press|last_cleaned
Cap 38|8|Press 2|2026-05-04
Tray lid|2|Press 5|2026-04-20
Handle|4|Press 2|2026-05-28`),
  // ── one table under another ──
  sheet("two tables stacked", "stock, and under it what is on order", PART, `
STOCK ROOM

Part|Description|On hand|Bin
B-10|Hex bolt|400|A1
B-12|Wing nut|250|A2
K-3|Knob, black|75|C4

ON ORDER

PO|Supplier|Part|Coming
5521|Marlow Fasteners|B-10|6/20/2026
5530|Dunmore Supply|K-3|7/1/2026`, `
part|what|on_hand|bin
B-10|Hex bolt|400|A1
B-12|Wing nut|250|A2
K-3|Knob, black|75|C4`),
  sheet("two tables stacked", "no empty line between, and the second is the one that is wanted", kind("Order out", "po", { po: T("the number of the order"), supplier: T("who it is with"), part: T("what is coming"), coming: D("the day it should be here") }, { po: "PO", supplier: "Supplier", part: "Part", coming: "Coming" }), `
Stock room, kept by Lou
Part|Description|On hand|Bin
B-10|Hex bolt|400|A1
B-12|Wing nut|250|A2
K-3|Knob, black|75|C4
On order
PO|Supplier|Part|Coming
5521|Marlow Fasteners|B-10|6/20/2026
5530|Dunmore Supply|K-3|7/1/2026`, `
po|supplier|part|coming
5521|Marlow Fasteners|B-10|2026-06-20
5530|Dunmore Supply|K-3|2026-07-01`),
  sheet("two tables stacked", "the same headings twice, open jobs over shipped ones", JOB, `
Open
Job|Customer|Due|Qty
F-201|Orchard Signs|6/12/2026|40
F-202|Bell & Sons|6/15/2026|12

Shipped
Job|Customer|Due|Qty
F-188|Orchard Signs|5/2/2026|60
F-190|Tidewater Fit-out|5/9/2026|25`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-188|Orchard Signs|2026-05-02|60
F-190|Tidewater Fit-out|2026-05-09|25`),
  sheet("two tables stacked", "a list of papers, and under it sizes by quantity", { ...PRICE, sheet: { size: "Size", quantity: "The heading across the top", price: "What each box holds" } }, `
Marrow Street Print, paper and prices 2026
Paper|Weight|Sheet cost
Gloss text|100 lb|$0.08
Matte cover|80 lb|$0.12
Kraft|70 lb|$0.09

Flyers, one side
Size|100|250|500|1000
4 x 6|$28|$41|$60|$95
5 x 7|$34|$52|$78|$120
8.5 x 11|$45|$75|$118|$190`, `
size|quantity|price
4 x 6|100|28
4 x 6|250|41
4 x 6|500|60
4 x 6|1000|95
5 x 7|100|34
5 x 7|250|52
5 x 7|500|78
5 x 7|1000|120
8.5 x 11|100|45
8.5 x 11|250|75
8.5 x 11|500|118
8.5 x 11|1000|190`),
  // ── side by side ──
  sheet("side by side", "jobs, and the presses beside them", JOB, `
Job|Customer|Due|Qty||Press|Tons|Who
F-201|Orchard Signs|6/12/2026|40||Press 1|60|Ana
F-202|Bell & Sons|6/15/2026|12||Press 2|110|Cole
F-203|Tidewater Fit-out|6/19/2026|150||||
F-204|Orchard Signs|6/22/2026|35||||`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-203|Tidewater Fit-out|2026-06-19|150
F-204|Orchard Signs|2026-06-22|35`),
  sheet("side by side", "a title over each, and the one on the right is wanted", kind("Press", "press", { press: T("the name of the press"), tons: N("how strong it is", "tons"), who: T("who runs it") }, { press: "Press", tons: "Tons", who: "Runs it" }), `
Jobs this week||||Presses||
Job|Customer|Qty||Press|Tons|Runs it
F-201|Orchard Signs|40||Press 1|60|Ana
F-202|Bell & Sons|12||Press 2|110|Cole
F-203|Tidewater Fit-out|150||Press 3|200|Ana`, `
press|tons|who
Press 1|60|Ana
Press 2|110|Cole
Press 3|200|Ana`),
  sheet("side by side", "a small table of rates that starts lower down", JOB, `
Job|Customer|Due|Qty|||
F-201|Orchard Signs|6/12/2026|40|||
F-202|Bell & Sons|6/15/2026|12||Work|Rate
F-203|Tidewater Fit-out|6/19/2026|150||Cutting|$85
F-204|Orchard Signs|6/22/2026|35||Finishing|$60
F-205|Bell & Sons|6/24/2026|8|||`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-203|Tidewater Fit-out|2026-06-19|150
F-204|Orchard Signs|2026-06-22|35
F-205|Bell & Sons|2026-06-24|8`),
  // ── grids ──
  sheet("grids", "sizes down the side, quantities across the top", PRICE, `
Size|25|50|100|250
3 x 5|$12.00|$18.00|$27.50|$49.00
4 x 6|$14.00|$22.00|$33.00|$61.00
Banner 2 x 4|$30.00||$96.00|`, `
size|quantity|price
3 x 5|25|12
3 x 5|50|18
3 x 5|100|27.5
3 x 5|250|49
4 x 6|25|14
4 x 6|50|22
4 x 6|100|33
4 x 6|250|61
Banner 2 x 4|25|30
Banner 2 x 4|100|96`),
  sheet("grids", "with Quantity over the numbers, and a title on top", { ...PRICE, sheet: { size: "Size", quantity: "Quantity", price: "What each box holds" } }, `
Stickers, die cut
|Quantity||||
Size|100|250|500|1,000
2 in round|$48|$77|$110|$165
3 in round|$58|$96|$140|$215
Setup $35, smallest order 100`, `
size|quantity|price
2 in round|100|48
2 in round|250|77
2 in round|500|110
2 in round|1000|165
3 in round|100|58
3 in round|250|96
3 in round|500|140
3 in round|1000|215`, { needs: /Setup \$35/ }),
  sheet("grids", "who is where, by the day", kind("Shift", null, { person: T("who works"), weekday: T("the day of the week"), place: T("where they work that day") }, { person: "Name", weekday: "The heading across the top", place: "What each box holds" }), `
Week of 6/8/2026
Name|Mon|Tue|Wed|Thu|Fri
Ana|Saw|Saw|Off|Paint|Paint
Cole|Ship|Ship|Ship|Off|Ship
May|Paint|Off|Saw|Saw|Off`, `
person|weekday|place
Ana|Mon|Saw
Ana|Tue|Saw
Ana|Wed|Off
Ana|Thu|Paint
Ana|Fri|Paint
Cole|Mon|Ship
Cole|Tue|Ship
Cole|Wed|Ship
Cole|Thu|Off
Cole|Fri|Ship
May|Mon|Paint
May|Tue|Off
May|Wed|Saw
May|Thu|Saw
May|Fri|Off`),
  sheet("grids", "months across, with a total beside and a total under", kind("Month sold", null, { product: T("what was sold"), month: T("the month"), sold: N("how many were sold", "cases") }, { product: "Product", month: "The heading across the top", sold: "What each box holds" }), `
Cases sold 2026
Product|Jan|Feb|Mar|Apr|Total
Hot sauce|120|95|140|132|487
Salsa verde|60|72|80|91|303
Relish|0|14|22|18|54
Total|180|181|242|241|844`, `
product|month|sold
Hot sauce|Jan|120
Hot sauce|Feb|95
Hot sauce|Mar|140
Hot sauce|Apr|132
Salsa verde|Jan|60
Salsa verde|Feb|72
Salsa verde|Mar|80
Salsa verde|Apr|91
Relish|Jan|0
Relish|Feb|14
Relish|Mar|22
Relish|Apr|18`),
  sheet("grids", "two columns at the side, and quantities written as ranges", kind("Quote step", null, { material: T("what it is made of"), thickness: T("how thick it is"), range: T("the quantities the price holds for"), each: $("the price of one") }, { material: "Material", thickness: "Thick", range: "The heading across the top", each: "What each box holds" }), `
Material|Thick|1-9|10-49|50+
Aluminum|1/8|$14.20|$11.80|$9.95
Aluminum|1/4|$22.00|$18.40|$15.10
Acrylic|1/8|$9.50|$7.75|$6.20`, `
material|thickness|range|each
Aluminum|1/8|1-9|14.2
Aluminum|1/8|10-49|11.8
Aluminum|1/8|50+|9.95
Aluminum|1/4|1-9|22
Aluminum|1/4|10-49|18.4
Aluminum|1/4|50+|15.1
Acrylic|1/8|1-9|9.5
Acrylic|1/8|10-49|7.75
Acrylic|1/8|50+|6.2`),
  // ── the headings again on each page ──
  sheet("headings on every page", "the title, the headings and the page, twice", PART, `
Dunmore Supply|||Page 1
Part|Description|On hand|Bin
B-10|Hex bolt|400|A1
B-12|Wing nut|250|A2
Dunmore Supply|||Page 2
Part|Description|On hand|Bin
K-3|Knob, black|75|C4
K-4|Knob, red|20|C5`, `
part|what|on_hand|bin
B-10|Hex bolt|400|A1
B-12|Wing nut|250|A2
K-3|Knob, black|75|C4
K-4|Knob, red|20|C5`),
  sheet("headings on every page", "carried forward at the foot of one and the head of the next", JOB, `
Job|Customer|Due|Qty
F-201|Orchard Signs|6/12/2026|40
F-202|Bell & Sons|6/15/2026|12
Carried forward|||52

Job|Customer|Due|Qty
Brought forward|||52
F-203|Tidewater Fit-out|6/19/2026|150
F-204|Orchard Signs|6/22/2026|35
Total|||237`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-203|Tidewater Fit-out|2026-06-19|150
F-204|Orchard Signs|2026-06-22|35`),
  // ── subtotals ──
  sheet("subtotals", "a customer's name over their jobs, and a total under each", { ...JOB, sheet: { ...JOB.sheet, customer: "The heading above each line" } }, `
Job|Due|Qty
Orchard Signs||
F-201|6/12/2026|40
F-204|6/22/2026|35
Orchard Signs total||75
Bell & Sons||
F-202|6/15/2026|12
F-205|6/24/2026|8
Bell & Sons total||20
All jobs||95`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-204|Orchard Signs|2026-06-22|35
F-202|Bell & Sons|2026-06-15|12
F-205|Bell & Sons|2026-06-24|8`),
  sheet("subtotals", "the word stands in the third column", JOB, `
Job|Customer|Due|Qty
F-201|Orchard Signs|6/12/2026|40
F-204|Orchard Signs|6/22/2026|35
||Subtotal|75
F-202|Bell & Sons|6/15/2026|12
F-205|Bell & Sons|6/24/2026|8
||Subtotal|20
||Grand total|95`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-204|Orchard Signs|2026-06-22|35
F-202|Bell & Sons|2026-06-15|12
F-205|Bell & Sons|2026-06-24|8`),
  sheet("subtotals", "two sections of one line each, that only the software knows for headings", { ...JOB, sheet: { ...JOB.sheet, customer: "The heading above each line" } }, `
Job|Due|Qty
F-201|6/12/2026|40
Orchard Signs||
F-204|6/22/2026|35
F-206|6/25/2026|5
Bell & Sons||
F-202|6/15/2026|12`, `
job|customer|due|qty
F-201||2026-06-12|40
F-204|Orchard Signs|2026-06-22|35
F-206|Orchard Signs|2026-06-25|5
F-202|Bell & Sons|2026-06-15|12`),
  // ── merged boxes ──
  sheet("merged boxes", "one box for the customer over all their jobs", JOB, `
Job|Customer|Due|Qty
F-201|Orchard Signs|6/12/2026|40
F-204||6/22/2026|35
F-207||6/26/2026|10
F-202|Bell & Sons|6/15/2026|12
F-205||6/24/2026|8`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-204|Orchard Signs|2026-06-22|35
F-207|Orchard Signs|2026-06-26|10
F-202|Bell & Sons|2026-06-15|12
F-205|Bell & Sons|2026-06-24|8`, { marks: { boxes: [{ line: 2, to: 4, col: 1 }, { line: 5, to: 6, col: 1 }] }, help: { each: true } }),
  sheet("merged boxes", "headings in two rows, one box over two of them", kind("Delivery", "order", { order: T("the number of the order"), ordered: D("the day it was ordered"), shipped: D("the day it left"), carrier: T("who took it") }, { order: "Order No", ordered: "Order Date", shipped: "Ship Date", carrier: "Ship Via" }), `
Deliveries, June
Order||Ship|
No|Date|Date|Via
8841|6/1/2026|6/4/2026|Own truck
8842|6/2/2026|6/5/2026|Parcel
8850|6/3/2026||Own truck`, `
order|ordered|shipped|carrier
8841|2026-06-01|2026-06-04|Own truck
8842|2026-06-02|2026-06-05|Parcel
8850|2026-06-03||Own truck`),
  // ── empty lines and columns ──
  sheet("spacers", "an empty line after each, and an empty column between each", JOB, `
Job||Customer||Due||Qty

F-201||Orchard Signs||6/12/2026||40

F-202||Bell & Sons||6/15/2026||12

F-203||Tidewater Fit-out||6/19/2026||150`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-203|Tidewater Fit-out|2026-06-19|150`),
  sheet("spacers", "it starts two columns in, and one day is done", { ...JOB, properties: { ...JOB.properties, done: D("the day it was finished") }, sheet: { ...JOB.sheet, done: "Status" } }, `


||Job|Customer||Due|Qty|Status
||F-201|Orchard Signs||6/12/2026|40|done 6/10/2026
||F-202|Bell & Sons||6/15/2026|12|done 6/11
||F-203|Tidewater Fit-out||6/19/2026|150|`, `
job|customer|due|qty|done
F-201|Orchard Signs|2026-06-12|40|2026-06-10
F-202|Bell & Sons|2026-06-15|12|2026-06-11
F-203|Tidewater Fit-out|2026-06-19|150|`),
  // ── units under the headings ──
  sheet("units under the headings", "a row of units", kind("Cut piece", "piece", { piece: T("the name of the piece"), length: N("how long it is", "in"), weight: N("what it weighs", "lb"), cost: $("what the metal costs") }, { piece: "Piece", length: "Length", weight: "Weight", cost: "Metal" }), `
Piece|Length|Weight|Metal
|in|lb|$
Rail|48|6.5|11.20
Post|36|4.8|8.90
Cap plate|6|0.7|1.35`, `
piece|length|weight|cost
Rail|48|6.5|11.2
Post|36|4.8|8.9
Cap plate|6|0.7|1.35`),
  sheet("units under the headings", "in brackets, with a word under the first too", kind("Bath", "bath", { bath: T("which bath"), heat: N("how hot it is", "F"), time: N("how long the parts stay in", "min") }, { bath: "Bath", heat: "Heat", time: "Time" }), `
Plating line
Bath|Heat|Time
(name)|(F)|(min)
Rinse 1|70|2
Nickel|140|25
Chrome|110|6`, `
bath|heat|time
Rinse 1|70|2
Nickel|140|25
Chrome|110|6`),
  // ── notes at the side ──
  sheet("notes at the side", "remarks beside two of the lines, under no heading", JOB, `
Job|Customer|Due|Qty||
F-201|Orchard Signs|6/12/2026|40||call Dee before you cut this
F-202|Bell & Sons|6/15/2026|12||
F-203|Tidewater Fit-out|6/19/2026|150||wants it in two loads`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-203|Tidewater Fit-out|2026-06-19|150`, { needs: /call Dee before you cut this/ }),
  sheet("notes at the side", "a block of settings beside the list", PART, `
Part|Description|On hand|Bin||Setup|$45
B-10|Hex bolt|400|A1||Smallest order|$100
B-12|Wing nut|250|A2||Rush adds|25%
K-3|Knob, black|75|C4|||
K-4|Knob, red|20|C5|||`, `
part|what|on_hand|bin
B-10|Hex bolt|400|A1
B-12|Wing nut|250|A2
K-3|Knob, black|75|C4
K-4|Knob, red|20|C5`, { needs: /Setup \$45/ }),
  // ── turned, and with no headings ──
  sheet("headings down the side", "each machine is a column", kind("Machine", "machine", { machine: T("the name of the machine"), bought: D("the day it was bought"), hours: N("the hours on it", "hours"), oil: T("the oil it takes") }, { machine: "Machine", bought: "Bought", hours: "Hours", oil: "Oil" }), `
Machine|Lathe 1|Lathe 2|Mill
Bought|3/4/2019|8/15/2021|1/20/2024
Hours|8200|5150|1240
Oil|ISO 68|ISO 68|ISO 46`, `
machine|bought|hours|oil
Lathe 1|2019-03-04|8200|ISO 68
Lathe 2|2021-08-15|5150|ISO 68
Mill|2024-01-20|1240|ISO 46`),
  sheet("no headings", "a list that starts at once", { ...JOB, sheet: { job: "column 1", customer: "column 2", due: "column 3", qty: "column 4" } }, `
F-201|Orchard Signs|6/12/2026|40
F-202|Bell & Sons|6/15/2026|12
F-203|Tidewater Fit-out|6/19/2026|150`, `
job|customer|due|qty
F-201|Orchard Signs|2026-06-12|40
F-202|Bell & Sons|2026-06-15|12
F-203|Tidewater Fit-out|2026-06-19|150`),
].map((s) => (s.marks ? { ...s, sheets: [{ ...s.sheets[0], marks: s.marks }] } : s));

// Written after the reader was changed for the thirty above, and read once before it was touched again: what it does with sheets nobody had in mind.
const BATCH = kind("Batch", "batch", { batch: T("the number of the batch"), flavor: T("what it is"), made: D("the day it was made"), gallons: N("how much came out", "gal") }, { batch: "Batch", flavor: "Flavor", made: "Made", gallons: "Gal" });
export const UNSEEN = [
  sheet("title lines", "an address and a phone number over the list", BATCH, `
Pepper Lane Foods|||
114 Dock Rd|||
555-0142|||
Batch|Flavor|Made|Gal
H-31|Smoked|6/1/2026|40
H-32|Verde|6/3/2026|55
H-33|Smoked|6/4/2026|38`, `
batch|flavor|made|gallons
H-31|Smoked|2026-06-01|40
H-32|Verde|2026-06-03|55
H-33|Smoked|2026-06-04|38`),
  sheet("title lines", "the settings on top, then the list", BATCH, `
Fill rate 12 gal, smallest run 30 gal
Batch|Flavor|Made|Gal
H-31|Smoked|6/1/2026|40
H-32|Verde|6/3/2026|55`, `
batch|flavor|made|gallons
H-31|Smoked|2026-06-01|40
H-32|Verde|2026-06-03|55`, { needs: /smallest run/ }),
  sheet("grids", "two grids, one under the other, for one side and for two", { ...PRICE, properties: { ...PRICE.properties, printed: T("one side or two") }, sheet: { size: "Size", quantity: "The heading across the top", price: "What each box holds" } }, `
One side
Size|100|500|1000
4 x 6|$30|$70|$110
5 x 7|$38|$88|$140

Two sides
Size|100|500|1000
4 x 6|$42|$95|$150
5 x 7|$52|$118|$190`, `
size|quantity|price
4 x 6|100|30
4 x 6|500|70
4 x 6|1000|110
5 x 7|100|38
5 x 7|500|88
5 x 7|1000|140
4 x 6|100|42
4 x 6|500|95
4 x 6|1000|150
5 x 7|100|52
5 x 7|500|118
5 x 7|1000|190`),
  sheet("grids", "quantities down the side, papers across the top", kind("Paper price", null, { qty: N("how many"), paper: T("which paper"), price: $("what they cost") }, { qty: "Qty", paper: "The heading across the top", price: "What each box holds" }), `
Business cards
Qty|Gloss|Matte|Linen
100|$22|$24|$31
250|$34|$37|$48
500|$49|$53|$70`, `
qty|paper|price
100|Gloss|22
100|Matte|24
100|Linen|31
250|Gloss|34
250|Matte|37
250|Linen|48
500|Gloss|49
500|Matte|53
500|Linen|70`),
  sheet("grids", "the corner names both", { ...PRICE, sheet: { size: "Size", quantity: "Qty", price: "What each box holds" } }, `
Size / Qty|50|100|200
Small|$4.10|$3.60|$3.05
Large|$6.80|$5.90|$5.10`, `
size|quantity|price
Small|50|4.1
Small|100|3.6
Small|200|3.05
Large|50|6.8
Large|100|5.9
Large|200|5.1`),
  sheet("two tables stacked", "three of them, and the last is wanted", kind("Driver", "driver", { driver: T("who drives"), phone: T("their number"), truck: T("which truck") }, { driver: "Driver", phone: "Phone", truck: "Truck" }), `
Truck|Plate|Next service
Rig 1|HK-201|7/2/2026
Rig 2|HK-202|8/9/2026

Route|Day|Stops
North|Mon|14
South|Tue|11

Driver|Phone|Truck
Lou|555-0101|Rig 1
Ann|555-0102|Rig 2
Dee|555-0103|Rig 1`, `
driver|phone|truck
Lou|555-0101|Rig 1
Ann|555-0102|Rig 2
Dee|555-0103|Rig 1`),
  sheet("subtotals", "a line of sums with no word on it", BATCH, `
Batch|Flavor|Made|Gal
H-31|Smoked|6/1/2026|40
H-32|Verde|6/3/2026|55
H-33|Smoked|6/4/2026|38
|||133`, `
batch|flavor|made|gallons
H-31|Smoked|2026-06-01|40
H-32|Verde|2026-06-03|55
H-33|Smoked|2026-06-04|38`),
  sheet("spacers", "the list in two halves, side by side, under the same headings", BATCH, `
Batch|Flavor|Made|Gal||Batch|Flavor|Made|Gal
H-31|Smoked|6/1/2026|40||H-34|Verde|6/8/2026|52
H-32|Verde|6/3/2026|55||H-35|Smoked|6/9/2026|41
H-33|Smoked|6/4/2026|38||H-36|Mango|6/11/2026|30`, `
batch|flavor|made|gallons
H-31|Smoked|2026-06-01|40
H-32|Verde|2026-06-03|55
H-33|Smoked|2026-06-04|38
H-34|Verde|2026-06-08|52
H-35|Smoked|2026-06-09|41
H-36|Mango|2026-06-11|30`),
  sheet("units under the headings", "beside an empty box, over a list with a remark at its foot", kind("Coat", "coat", { coat: T("which coat"), bake: N("how hot it is baked", "F"), minutes: N("how long", "min"), thick: N("how thick it goes on", "mil") }, { coat: "Coat", bake: "Bake", minutes: "Time", thick: "Thickness" }), `
Coat|Bake|Time|Thickness
|deg F|min|mil
Primer|350|10|1.5
Black, satin|400|15|2.5
Clear|375|12|2

Check the oven at the start of each shift with the probe`, `
coat|bake|minutes|thick
Primer|350|10|1.5
Black, satin|400|15|2.5
Clear|375|12|2`, { needs: /Check the oven/ }),
  sheet("headings on every page", "a rule of dashes under the headings, and the page number by itself", BATCH, `
Batch|Flavor|Made|Gal
-----|------|----|---
H-31|Smoked|6/1/2026|40
H-32|Verde|6/3/2026|55
1|||
Batch|Flavor|Made|Gal
-----|------|----|---
H-33|Smoked|6/4/2026|38`, `
batch|flavor|made|gallons
H-31|Smoked|2026-06-01|40
H-32|Verde|2026-06-03|55
H-33|Smoked|2026-06-04|38`),
  sheet("headings down the side", "a card for each customer, one beside the other, under a title", kind("Account card", "account", { account: T("the customer"), terms: T("when they pay"), limit: $("the most they may owe"), since: D("the day they started") }, { account: "Customer", terms: "Terms", limit: "Credit limit", since: "Since" }), `
Accounts we carry
Customer|Alder Inn|Birch Cafe|Cedar Deli
Terms|Net 30|Net 15|COD
Credit limit|$5,000|$2,500|$0
Since|3/1/2021|9/15/2023|1/4/2025`, `
account|terms|limit|since
Alder Inn|Net 30|5000|2021-03-01
Birch Cafe|Net 15|2500|2023-09-15
Cedar Deli|COD|0|2025-01-04`),
  sheet("merged boxes", "a weekday over its stops, and the day done said in words", kind("Stop", "stop", { stop: T("who is visited"), weekday: T("the day of the week"), cases: N("how many cases", "cases"), left: D("the day it left") }, { stop: "Stop", weekday: "The heading above each line", cases: "Cases", left: "Left" }), `
Stop|Cases|Left
MONDAY||
Alder Inn|12|shipped 6/8/2026
Birch Cafe|4|not yet
TUESDAY||
Cedar Deli|9|moved to 6/16/2026`, `
stop|weekday|cases|left
Alder Inn|MONDAY|12|2026-06-08
Birch Cafe|MONDAY|4|
Cedar Deli|TUESDAY|9|`),
];
