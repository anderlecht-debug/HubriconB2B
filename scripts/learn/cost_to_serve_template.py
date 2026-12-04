"""Cost to Serve's worksheet: learn/files/hubricon-cost-to-serve.xlsx.

Three sheets, the course's "do it tonight" lesson in a file a reader keeps:
  Book   the rule's numbers in shaded cells at the top; then per account: its drive time, what a drive costs,
         its deliveries, sales and margin over the six months, what its deliveries cost, the middle days it took
         to pay and what that wait cost, what is left, its state, what fixing it is worth a year as an estimate
         with its assumption, how many deliveries would tip it, and the smallest delivery that pays for its drive.
  Lines  one row per invoice line: the invoice number, its date, the account, the product code, the quantity, the
         unit price, the line's amount and the day it was paid; then what the product cost you that day, what the
         line earned, whether it falls in the six months, whether it is its invoice's first line, and on that line
         the days the invoice took to pay.
  Costs  one row per supplier bill line: the product code, the bill date, the unit cost.

The rule is Hubris's own (lib/defense.js serveLedger and defense, lib/rules.js COST_TO_SERVE). The example rows are
Henderson Supply's, an invented distributor (scripts/fixtures/henderson/: every invoice line of its six months, and
the bills for what those lines sell), and say so. Formulas work in Excel 2010 or later and in Google Sheets: no
MAXIFS, MINIFS, XLOOKUP, LET or FILTER; MAX(IF()), MIN(IF()) and MEDIAN(IF()) as array formulas instead.

    uv run --no-project --with openpyxl --with formulas python scripts/learn/cost_to_serve_template.py

Builds the file, recalculates it with the `formulas` package (no Excel needed), checks every account against what
Hubris's own code worked out on the same lines (data/learn-cost-to-serve.json), and writes
scripts/learn/cost-to-serve.stamp.json. scripts/learn/cost-to-serve.test.mjs fails when the file, this script, the
rules or the example have moved since.
"""
from __future__ import annotations

import csv
import hashlib
import json
import sys
import tempfile
from datetime import date
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.formula import ArrayFormula

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "learn" / "files" / "hubricon-cost-to-serve.xlsx"
DATA = ROOT / "data" / "learn-cost-to-serve.json"
STAMP = ROOT / "scripts" / "learn" / "cost-to-serve.stamp.json"
FIX = ROOT / "scripts" / "fixtures" / "henderson"
INK, INK3, BLUE, PANEL, RULE = "0A0E17", "636B7A", "0B5FFF", "F5F6F8", "E4E7EC"
FONT = "Inter"
ROWS = 3500   # invoice lines the formulas cover
CROWS = 1500  # supplier bill lines the formulas cover
ACCTS = 60    # account rows on Book

h1 = Font(name=FONT, size=16, bold=True, color=INK)
k = Font(name=FONT, size=9, bold=True, color=INK3)
body = Font(name=FONT, size=11, color=INK)
note = Font(name=FONT, size=10, color=INK3)
bold = Font(name=FONT, size=11, bold=True, color=INK)
leak = Font(name=FONT, size=11, bold=True, color=BLUE)
panel = PatternFill("solid", fgColor=PANEL)
under = Border(bottom=Side(style="thin", color=INK))
hair = Border(bottom=Side(style="thin", color=RULE))

data = json.loads(DATA.read_text(encoding="utf-8"))
R = data["rules"]
SETUP = json.loads((FIX / data["file"]["setup"]).read_text(encoding="utf-8"))
COSTLY, PAYS, FEW = "Costs more than it pays", "Pays its way", "Too few deliveries"


def example():
    """Every invoice line of the six months, and every bill line (no credits) for the products they sell."""
    start = date.fromisoformat(R["from"])
    with open(FIX / data["file"]["invoices"], newline="", encoding="utf-8") as f:
        lines = [(int(r["Invoice No"]), date.fromisoformat(r["Invoice Date"]), r["Customer"], r["Product Code"], float(r["Qty"]),
                  float(r["Unit Price"]), float(r["Line Amount"]), date.fromisoformat(r["Paid Date"]) if r["Paid Date"] else None)
                 for r in csv.DictReader(f) if date.fromisoformat(r["Invoice Date"]) >= start]
    codes = {x[3] for x in lines}
    with open(FIX / data["file"]["bills"], newline="", encoding="utf-8") as f:
        costs = [(r["Product Code"], date.fromisoformat(r["Bill Date"]), float(r["Unit Cost"]))
                 for r in csv.DictReader(f) if r["Product Code"] in codes and float(r["Amount"]) >= 0]
    lines.sort(key=lambda x: (x[1], x[0]))
    costs.sort(key=lambda x: x[1])
    return lines, costs


def drive_minutes(name):
    return next(a["drive_minutes"] for a in SETUP["accounts"] if a["name"] == name)


def head(ws, title, lines):
    ws["A1"] = title
    ws["A1"].font = h1
    for i, t in enumerate(lines):
        ws.cell(row=2 + i, column=1, value=t).font = note
    ws.sheet_view.showGridLines = False


def heads(ws, row, cols, widths):
    for j, c in enumerate(cols, start=1):
        cell = ws.cell(row=row, column=j, value=c.upper())
        cell.font = k
        cell.border = under
        cell.alignment = Alignment(wrap_text=True, vertical="bottom")
    for j, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(j)].width = w


def build(path: Path) -> None:
    lines, costs = example()
    if len(lines) > ROWS or len(costs) > CROWS:
        raise SystemExit(f"{len(lines)} lines or {len(costs)} bill lines do not fit {ROWS} and {CROWS} rows")
    if len(data["book"]) > ACCTS:
        raise SystemExit(f"{len(data['book'])} accounts do not fit {ACCTS} rows")
    wb = Workbook()
    last = 6 + ROWS - 1
    clast = 6 + CROWS - 1
    LA, LB, LC, LG, LJ, LK, LL, LM = (f"Lines!${c}$6:${c}${last}" for c in "ABCGJKLM")
    CA, CB, CC = (f"Costs!${c}$6:${c}${clast}" for c in "ABC")

    # -------------------------------------------------------------- Book ----
    a = wb.active
    a.title = "Book"
    head(a, "Your book, after its costs", [
        "Type each account's name exactly as on Lines, and its drive time from your warehouse in minutes, one way. Everything else fills in.",
        "Each rule is Hubricon's, in the shaded cells. Worth is an estimate: what is at stake if half to all of the loss is closed by a minimum order, a delivery fee or a new price.",
    ])
    rules = [
        ("A minute on the road costs you, $", R["per_minute_usd"], "#,##0.00", "Your trucks' month of costs over their minutes on the road. Lesson 2"),
        ("Each drive counts this many legs", R["legs"], "0", "2 is there and back. Lesson 2"),
        ("Months read", R["months"], "0", "Lesson 1"),
        ("…which is this many days", "=B7*30.4", "0.0", "A month is 30.4 days."),
        ("Money costs you a year", R["money_rate"], "0%", "Your line of credit's rate, or what your cash earns. Lesson 3"),
        ("An account is read from this many deliveries", R["min_deliveries"], "0", "in the months read. Lesson 4"),
        ("Fixing it is worth, a year, from", R["worth"][0], "0%", "to the next cell, of the loss a year. Lesson 6"),
        ("…to", R["worth"][1], "0%", ""),
        ("Your lines' last day", f"=MAX({LB})", "yyyy-mm-dd", "Worked out from Lines."),
        ("The months read start on", "=IF(B13=0,\"\",INT(B13-B8)+1)", "yyyy-mm-dd", "Worked out from Lines."),
    ]
    for i, (label, v, fmt, hint) in enumerate(rules):
        r = 5 + i
        a.cell(row=r, column=1, value=label).font = body
        c = a.cell(row=r, column=2, value=v)
        c.font = bold
        c.fill = panel
        c.number_format = fmt
        a.cell(row=r, column=3, value=hint).font = note
    MIN_, LEGS, _, _, RATE, FEWEST, WLO, WHI, _, FIRST = (f"Book!$B${5 + i}" for i in range(10))

    hr = 17
    heads(a, hr, ["Account", "Drive minutes", "A drive costs, $", "Deliveries", "Sales, $", "Margin, $", "Deliveries cost, $",
                  "Middle days to pay", "Waiting cost, $", "Left, $", "State", "Worth a year, from $", "to $",
                  "Deliveries that tip it", "Smallest delivery that pays, $"],
          [28, 9, 10, 10, 12, 12, 12, 9, 10, 12, 22, 11, 10, 10, 12])
    a.row_dimensions[hr].height = 42
    names = [x["name"] for x in data["book"]]
    for i in range(ACCTS):
        r = hr + 1 + i
        name = names[i] if i < len(names) else None
        for j, v in ((1, name), (2, drive_minutes(name) if name else None)):
            cell = a.cell(row=r, column=j, value=v)
            cell.font = bold
            cell.fill = panel
        mine = f"({LC}=$A{r})*({LK}=1)"
        f = {
            3: f'=IF(OR($A{r}="",$B{r}=""),"",ROUND($B{r}*{LEGS}*{MIN_},2))',
            4: f'=IF($A{r}="","",SUMIFS({LL},{LC},$A{r},{LK},1))',
            5: f'=IF($A{r}="","",SUMIFS({LG},{LC},$A{r},{LK},1))',
            6: f'=IF($A{r}="","",SUMIFS({LJ},{LC},$A{r},{LK},1))',
            7: f'=IF(C{r}="","",C{r}*D{r})',
            # the middle of its invoices' days to pay, paid ones only (lib/defense.js serveLedger); none paid is 0
            8: ArrayFormula(f"H{r}", f'=IF($A{r}="","",IF(COUNTIFS({LC},$A{r},{LK},1,{LM},">-100000")=0,0,MEDIAN(IF({mine}*ISNUMBER({LM}),{LM}))))'),
            9: f'=IF(H{r}="","",E{r}*H{r}/365*{RATE})',
            10: f'=IF(OR(C{r}="",D{r}<{FEWEST}),"",F{r}-G{r}-I{r})',
            11: f'=IF(OR($A{r}="",C{r}=""),"",IF(D{r}<{FEWEST},"{FEW}",IF(J{r}<0,"{COSTLY}","{PAYS}")))',
            # twice the six months' loss, a year, rounded down to the dollar as Hubris prints it
            12: f'=IF(K{r}<>"{COSTLY}","",ROUNDDOWN(ROUND(-J{r}*2*{WLO},4),0))',
            13: f'=IF(K{r}<>"{COSTLY}","",ROUNDDOWN(ROUND(-J{r}*2*{WHI},4),0))',
            # the same buying spread over more deliveries: the first count whose drives leave it below zero
            14: f'=IF(K{r}<>"{PAYS}","",INT((F{r}-I{r})/C{r})+1)',
            # the delivery whose margin, at the account's own margin share, covers its drive
            15: f'=IF(OR(J{r}="",N(F{r})<=0),"",C{r}/(F{r}/E{r}))',
        }
        fmts = {3: "#,##0.00", 4: "0", 5: "#,##0.00", 6: "#,##0.00", 7: "#,##0.00", 8: "0", 9: "#,##0.00", 10: "#,##0.00",
                12: "#,##0", 13: "#,##0", 14: "0", 15: "#,##0.00"}
        for j, v in f.items():
            if isinstance(v, ArrayFormula):
                a[v.ref] = v
            else:
                a.cell(row=r, column=j, value=v)
            cell = a.cell(row=r, column=j)
            cell.number_format = fmts.get(j, "General")
            cell.font = leak if j in (10, 11, 12, 13) else body
        for j in range(1, 16):
            a.cell(row=r, column=j).border = hair
    a.freeze_panes = f"C{hr + 1}"

    # ------------------------------------------------------------- Lines ----
    li = wb.create_sheet("Lines")
    head(li, "Your invoice lines", [
        "One row per invoice line: the invoice number, its date, the account, the product code, the quantity, the unit price, the line's amount and the day it was paid. Paste your own over the example rows, in any order; the shaded columns fill in.",
        "The example rows are Henderson Supply's, an invented distributor: every line of its last six months. Delete them before you paste.",
    ])
    heads(li, 5, ["Invoice number", "Invoice date", "Account", "Product code", "Quantity", "Unit price, $", "Line amount, $", "Paid date",
                  "Cost that day, $", "Margin, $", "In the six months", "First line of its invoice", "Days to pay"],
          [10, 13, 28, 12, 9, 11, 12, 13, 12, 11, 9, 10, 9])
    li.row_dimensions[5].height = 30
    for i in range(ROWS):
        r = 6 + i
        if i < len(lines):
            for j, v in enumerate(lines[i], start=1):
                li.cell(row=r, column=j, value=v)
        # a product's cost on a day: the latest bill on or before it, or its first bill (lib/defense.js costsFrom)
        li[f"I{r}"] = ArrayFormula(f"I{r}", f'=IF(OR($C{r}="",$D{r}="",COUNTIF({CA},$D{r})=0),"",IF(COUNTIFS({CA},$D{r},{CB},"<="&$B{r})=0,'
                                            f'AVERAGEIFS({CC},{CA},$D{r},{CB},MIN(IF({CA}=$D{r},{CB}))),'
                                            f'AVERAGEIFS({CC},{CA},$D{r},{CB},MAX(IF(({CA}=$D{r})*({CB}<=$B{r}),{CB})))))')
        # a line with no bill for its product earns nothing here, as in Hubris: its sales still count
        li[f"J{r}"] = f'=IF(I{r}="",0,E{r}*(F{r}-I{r}))'
        li[f"K{r}"] = f'=IF($C{r}="","",IF($B{r}>={FIRST},1,0))'
        # one delivery is one invoice: the first line with its number counts it, wherever it sits (a range that
        # grows row by row would be read afresh on every row; the whole column is read once)
        li[f"L{r}"] = f'=IF(OR($C{r}="",$A{r}=""),"",IF(MATCH($A{r},{LA},0)=ROW()-5,1,0))'
        li[f"M{r}"] = f'=IF(OR(L{r}<>1,$H{r}=""),"",$H{r}-$B{r})'
        for j in (2, 8):
            li.cell(row=r, column=j).number_format = "yyyy-mm-dd"
        for j in (6, 7, 9, 10):
            li.cell(row=r, column=j).number_format = "#,##0.00"
        for j in (9, 10, 11, 12, 13):
            li.cell(row=r, column=j).fill = panel
    li.freeze_panes = "A6"

    # ------------------------------------------------------------- Costs ----
    co = wb.create_sheet("Costs")
    head(co, "What your products cost you", [
        "One row per supplier bill line: the product code, the bill date and the unit cost. Leave out credits and returns. Paste your own over the example rows.",
        "The example rows are Henderson Supply's invented bills for the products its accounts buy. A product with no bill here earns nothing on Lines.",
    ])
    heads(co, 5, ["Product code", "Bill date", "Unit cost, $"], [14, 14, 14])
    for i in range(CROWS):
        r = 6 + i
        if i < len(costs):
            for j, v in enumerate(costs[i], start=1):
                co.cell(row=r, column=j, value=v)
        co.cell(row=r, column=2).number_format = "yyyy-mm-dd"
        co.cell(row=r, column=3).number_format = "#,##0.00"
    co.freeze_panes = "A6"

    header = {"Book": hr, "Lines": 5, "Costs": 5}
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for c in row:
                if c.row != header[ws.title]:
                    c.alignment = Alignment(vertical="center", wrap_text=False)

    # openpyxl stores formulas without their values: Excel and Sheets work them out when the file opens
    from openpyxl.workbook.properties import CalcProperties
    wb.calculation = CalcProperties(fullCalcOnLoad=True)
    wb.active = 0
    wb.properties.creator = "Hubricon"
    wb.properties.title = "Cost to Serve: worksheet"
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def recalc(path: Path) -> dict:
    """Every account on Book, as Excel would show it."""
    import formulas

    xl = formulas.ExcelModel().loads(str(path)).finish()
    sol = xl.calculate()

    def val(sheet, ref):
        key = next((kk for kk in sol if kk.upper().endswith(f"{sheet.upper()}'!{ref}")), None)
        if key is None:
            raise SystemExit(f"{sheet}!{ref} did not calculate")
        v = sol[key]
        v = v.value[0][0] if hasattr(v, "value") else v
        return v.item() if hasattr(v, "item") else v

    keys = ["drive", "deliveries", "sales", "margin", "drives", "wait_days", "wait", "left", "state", "low", "high", "tip", "pays"]
    out = {"last_day": val("Book", "B13"), "first_day": val("Book", "B14")}
    for i, x in enumerate(data["book"]):
        r = 18 + i
        out[x["name"]] = {kk: val("Book", f"{get_column_letter(3 + n)}{r}") for n, kk in enumerate(keys)}
    return out


def serial(d: str) -> int:
    return (date.fromisoformat(d) - date(1899, 12, 30)).days


def verify(got: dict) -> list[str]:
    """The sheet against Hubris's own reading of the same lines, bills and drive times (data/learn-cost-to-serve.json)."""
    bad = []

    def num(v):
        """A cell's number, or None when the sheet shows text or a blank, which then reads as a mismatch."""
        try:
            return float(v)
        except (TypeError, ValueError):
            return None

    cents = lambda v: None if num(v) is None else num(v) * 100
    if num(got["last_day"]) != serial(data["file"]["last"]) or num(got["first_day"]) != serial(R["from"]):
        bad.append(f"the six months run {got['first_day']!r} to {got['last_day']!r} on the sheet, {R['from']} to {data['file']['last']} by Hubris")
    under = {u["name"]: u for u in data["under"]}
    for acct in data["book"]:
        g = got[acct["name"]]
        if acct["state"] == "not read":
            if g["state"] != FEW:
                bad.append(f"{acct['name']}: {g['state']!r} on the sheet, not read by Hubris")
            if num(g["deliveries"]) != acct["deliveries"]:
                bad.append(f"{acct['name']}: {g['deliveries']!r} deliveries on the sheet, {acct['deliveries']} by Hubris")
            continue
        state = COSTLY if acct["net_cents"] < 0 else PAYS
        checks = [("state", g["state"], state), ("deliveries", num(g["deliveries"]), acct["deliveries"]), ("middle days to pay", num(g["wait_days"]), acct["wait_days"])]
        for what, sheet, hubris in checks:
            if sheet != hubris:
                bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris!r} by Hubris")
        for what, sheet, hubris in (("a drive", cents(g["drive"]), acct["delivery_cents"]), ("sales", cents(g["sales"]), acct["sales_cents"]),
                                    ("margin", cents(g["margin"]), acct["margin_cents"]), ("deliveries cost", cents(g["drives"]), acct["drives_cents"]),
                                    ("waiting cost", cents(g["wait"]), acct["wait_cents"]), ("left", cents(g["left"]), acct["net_cents"])):
            if sheet is None or abs(sheet - hubris) > 0.01:
                bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris / 100!r} by Hubris")
        if acct["name"] in under:
            u = under[acct["name"]]["as_cost_to_serve"]
            for what, sheet, hubris in (("worth from", g["low"], u["low_cents"]), ("worth to", g["high"], u["high_cents"])):
                if num(sheet) is None or round(num(sheet) * 100) != hubris:
                    bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris / 100} by Hubris")
        elif g["low"] != "" or g["high"] != "":
            bad.append(f"{acct['name']}: worth {g['low']!r} to {g['high']!r} on the sheet, nothing below zero by Hubris")
    near = data["near"]
    g = got[near["name"]]
    if num(g["tip"]) != near["tip"]["deliveries"]:
        bad.append(f"{near['name']}: tips at {g['tip']!r} deliveries on the sheet, {near['tip']['deliveries']} in the course")
    if num(g["pays"]) is None or abs(num(g["pays"]) * 100 - near["pays_cents"]) > 0.01:
        bad.append(f"{near['name']}: the smallest delivery that pays is {g['pays']!r} on the sheet, {near['pays_cents'] / 100!r} in the course")
    return bad


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def sha_text(p: Path) -> str:
    """A text file's hash with its line endings as git stores them, so a Windows checkout and CI agree."""
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        trial = Path(tmp) / "cost-to-serve.xlsx"
        build(trial)
        got = recalc(trial)
    bad = verify(got)
    for line in bad:
        print("MISMATCH", line)
    if bad:
        sys.exit(1)
    build(OUT)
    # written as bytes, so the stamp has the same line endings on every machine
    STAMP.write_bytes((json.dumps({
        "file": "learn/files/hubricon-cost-to-serve.xlsx",
        "file_sha256": sha(OUT),
        "generator_sha256": sha_text(Path(__file__)),
        "data_sha256": sha_text(DATA),
        "fixtures_sha256": {name: sha_text(FIX / data["file"][name]) for name in ("invoices", "bills", "setup")},
        "rules": R,
        "checked": got,
    }, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))
    print(f"{len(data['book'])} accounts match Hubris")
    print(OUT)
