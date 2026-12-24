// Lists as shops keep them, with a few boxes in each that say something the rest of their column doesn't (lib/built/sheet_odd.test.mjs). Every one is
// invented. `odd` is what a person would point at: [line, a word of it]. Every other line is an ordinary one, and some were written to look odd and aren't:
// a customer whose name is in capitals, a brewery called Lost Creek, a bench used once.
import { csv } from "./sheet_messy.sheets.mjs";
const sheet = (id, text, odd, marks = {}) => ({ id, sheets: [{ name: "", text: csv(text), marks }], odd });
/** n lines from a few columns of values taken in turn, so an ordinary list is long enough to have an ordinary column. */
const long = (heads, n, cols, more = {}) => [heads, ...Array.from({ length: n }, (_, k) => (more[k + 2] ?? cols.map((c) => (typeof c === "function" ? c(k) : c[(k * 7 + 3) % c.length])).join("|")))].join("\n");
const day = (k) => `${(k % 12) + 1}/${((k * 5) % 27) + 1}/2026`, two = (k) => String(k + 1).padStart(2, "0");

export const LISTS = [
  sheet("tools and where they hang", long("Tool|What|Serial|Every|Hangs at", 34, [(k) => `T-${two(k)}`, ["torque wrench", "feeler gage", "square, 12 in", "indicator", "level"], (k) => `S${4000 + k * 13}`, ["6 mo", "12 mo", "1 yr"], ["bay 1", "bay 2", "rack 4", "crib", "bench 3"]], {
    7: "T-06|indicator|S4065|6 mo|misplaced??", 13: "T-12|level|S4143|12 mo|WITH Pete until fall", 19: "T-18|square, 12 in|S4221|1 yr|front office", 26: "T-25|indicator|S4312|6 mo|snapped, tossed", 31: "T-30|level|S4377|12 mo|swapped for T-09" }),
  [[7, "misplaced"], [13, "WITH Pete"], [26, "snapped"], [31, "swapped"]]),
  sheet("bars on the rack", long("Heat|Grade|Size|Came in|Pieces|Note", 40, [(k) => `K${7300 + k * 3}`, ["1018", "4140", "304", "A36"], ["1 in rd", "2 in rd", "3 x 1 flat"], day, (k) => (k * 3) % 11 + 1, (k) => (k % 4 ? "" : "on rack")], {
    9: "K7321|4140|2 in rd|3/9/2026|4|STOP, may be the wrong grade", 17: "K7345|304|1 in rd|5/2/2026|6|cert to come", 22: "K7360|A36|2 in rd|6/1/2026|3|no cert, who took this in?", 33: "K7393|1018|1 in rd|8/3/2026|a few|on rack" }),
  [[9, "STOP"], [22, "who took"], [33, "a few"]]),
  sheet("customers and what they owe", long("Customer|City|Terms|Owes|Last paid", 36, [(k) => ["Alder Inn", "Birch Cafe", "Cedar Deli", "Dogwood Grill", "Elm Street Market", "Fir Tavern", "Gum Tree Kitchen", "Hazel Bakery", "Ivy Hotel"][k % 9] + (k > 8 ? ` ${Math.floor(k / 9) + 1}` : ""), ["Dover", "Milford", "Easton"], ["Net 30", "Net 15"], (k) => `$${(k * 137) % 900 + 20}.00`, day], {
    5: "ACME|Dover|Net 30|$410.00|4/2/2026", 11: "Lost Creek Brewing|Easton|Net 30|$95.00|5/6/2026", 15: "Birch Cafe 2|Milford|Net 15|in court|2/8/2026", 21: "Hazel Bakery 3|Dover|CASH ONLY from now|$0.00|1/9/2026", 28: "Dogwood Grill 3|Easton|Net 30|$220.00|says March", 34: "Fir Tavern 4|Dover|Net 15|$61.00|7/7/2026" }),
  [[15, "in court"], [21, "CASH ONLY"], [28, "says March"]]),
  sheet("the week's jobs, one crossed out and one colored", long("Job|Customer|Due|Qty|Press", 30, [(k) => `J-${210 + k}`, ["Orchard Signs", "Bell & Sons", "Tidewater Fit-out", "IBEX Outdoor"], day, (k) => (k * 17) % 90 + 5, ["Press 1", "Press 2", "Press 5"]], {
    12: "J-220|Bell & Sons|when paint is in|40|Press 2", 20: "J-228|Orchard Signs|9/3/2026|60|Press 5 (down)" }),
  [[6, "J-214"], [12, "when paint"], [16, "J-224"], [20, "down"]], { struck: [6], colored: [16] }),
  sheet("nothing odd: a price list", long("Item|Name|Case|Price", 45, [(k) => `P-${300 + k}`, (k) => `${["Lemon", "Peach", "Ginger", "Plum", "Fig"][k % 5]} jam ${["8 oz", "12 oz", "case only"][k % 3]}`, (k) => [6, 12, 24][k % 3], (k) => `$${(4 + (k * 0.35) % 6).toFixed(2)}`]), []),
  sheet("nothing odd: machines, with a place used once", long("Machine|Make|Bought|Hours|Room|Notes", 28, [(k) => `M-${two(k)}`, ["HAAS", "Mazak", "Okuma", "DMG"], day, (k) => (k * 731) % 9000, ["north", "south", "tool room"], (k) => (k % 5 ? "" : "new belts in spring")], { 14: "M-13|Mazak|2/3/2019|4100|back porch|", 23: "M-22|HAAS|6/6/2020|880|south|spindle done by Dale" }), []),
  sheet("nothing odd: a stock count in long words", long("Part|Description|Bin|On hand", 40, [(k) => `B-${two(k)}`, (k) => `${["Hex bolt", "Wing nut", "Lock washer", "Hold-down clamp", "Not-a-knot wire"][k % 5]}, ${["zinc", "black", "plain"][k % 3]}, ${k + 1} mm`, (k) => `${"ABCD"[k % 4]}${(k % 9) + 1}`, (k) => (k * 53) % 700]), []),
  sheet("who called and what they said", long("Caller|Phone|Day|What about|Done", 32, [(k) => ["Lou", "Ann", "Dee", "Gil", "May", "Rae"][k % 6], (k) => `555-01${two(k)}`, day, (k) => ["price on ten signs", "wants a sample of the blue", "asked for a later truck", "paid by card", "thanks for the rush"][k % 5], ["yes", "yes", "no"]], {
    8: "Gil|555-0107|7/4/2026|DO NOT call before noon|yes", 18: "May|555-0117|5/27/2026|wants a sample of the blue|half", 25: "Ann|number bad|1/8/2026|price on ten signs|yes" }),
  [[8, "DO NOT"], [18, "half"], [25, "number bad"]]),
  sheet("prices by size and quantity, one of them to be asked", `
Size|100|250|500|1000|2500
3 x 5|$20|$31|$44|$70|$130
4 x 6|$28|$41|$60|$95|$170
5 x 7|$34|$52|$78|$120|call Rae
6 x 9|$40|$61|$92|$140|$250`, [[4, "call Rae"]]),
  sheet("a price list with remarks beside it", long("Paint|Can|Price", 24, [(k) => `Color ${k + 1}`, ["quart", "gallon"], (k) => `$${18 + (k % 9)}.50`], { 6: "Color 5|gallon|$22.50|gone at the maker", 15: "Color 14|quart|$23.50|same as Color 3?" }), [[6, "gone at the maker"], [15, "same as"]]),
];
// Written after the finder, and scored once before it was touched again.
export const LATER = [
  sheet("vans and who drives them", long("Van|Plate|Driver|Miles|Next service|Kept at", 26, [(k) => `Van ${k + 1}`, (k) => `HK-${100 + k * 7}`, ["Lou", "Ann", "Dee", "Gil", "Rae"], (k) => 40000 + k * 1310, day, ["Dock Rd", "Dock Rd", "Mill St yard"]], {
    4: "Van 3|HK-114|Lou|speedo out|3/11/2026|Dock Rd", 11: "Van 10|HK-163|nobody, no licence|51790|10/19/2026|Mill St yard", 19: "Van 18|HK-219|Ann|62270|6/5/2026|at Trevor's, brakes", 24: "Van 23|HK-254|Marguerite|68820|11/3/2026|Dock Rd" }),
  [[4, "speedo"], [11, "nobody"], [19, "Trevor"]]),
  sheet("beer in the cooler", long("Keg|Beer|Filled|Gallons|Row", 38, [(k) => `KG${500 + k}`, ["Pale", "Porter", "Wheat", "NEIPA"], day, [15.5, 7.75, 5.16], ["A", "B", "C"]], {
    8: "KG506|Porter|7/4/2026|15.5|smells off", 21: "KG519|Wheat|8/15/2026|under half|C", 30: "KG528|Pale|5/6/2026|7.75|B - TAPPED" }), [[8, "smells"], [21, "under half"], [30, "TAPPED"]]),
  sheet("dies and the press they fit", long("Die|Press|Hits|Last ground|State", 31, [(k) => `D-${two(k)}`, ["Press 1", "Press 2", "Press 4"], (k) => (k * 911) % 60000, day, ["ready", "ready", "at the grinder"]], {
    6: "D-05|any but Press 2|3644|5/21/2026|ready", 14: "D-13|Press 4|10932|1/7/2026|ready I think", 27: "D-26|Press 1|22775|2/18/2026|ready", 29: "D-28|Press 2|24597|4/1/2026|cracked, see Bo" }), [[6, "any but"], [14, "I think"], [29, "cracked"]]),
  sheet("nothing odd: orders with ordinary notes", long("Order|Customer|Due|Qty|Notes", 42, [(k) => 8800 + k, (k) => ["Orchard Signs", "Bell & Sons", "Tidewater Fit-out", "KDR Homes", "St. Mark's", "O'Dell (East)"][k % 6], day, (k) => (k * 19) % 120 + 1, (k) => ["", "", "deliver to the back door", "", "gloss finish", "", "two boxes", "call when ready"][k % 8]]), []),
];
