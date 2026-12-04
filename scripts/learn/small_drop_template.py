"""The Small Drop's worksheet: learn/files/hubricon-small-drop.xlsx.

Three sheets, the course's "do it tonight" lesson in a file a reader keeps:
  Lines     one row per invoice line: the account, the date, the product code, the quantity, the unit price;
            then what the product cost you that day, what the line earned, and, on the first line of each
            delivery, the days since the account's delivery before it.
  Costs     one row per supplier bill line: the product code, the bill date, the unit cost.
  Accounts  per account: what a drive to it costs, how often it orders, its last six deliveries and what each
            earned, how many fell short of the drive, whether it is a small drop, what fixing it is worth a year
            as an estimate with its assumption, and the smallest order that pays for its stop.

The rule is Hubris's own (lib/defense.js, lib/rules.js), its numbers in shaded cells at the top of Accounts.
The example rows are Henderson Supply's, an invented distributor (scripts/fixtures/henderson/: every invoice
line of the course's accounts, and the bills for what they buy), and say so. Formulas work in Excel 2010 or
later and in Google Sheets: no MAXIFS, MINIFS, XLOOKUP, LET or FILTER; MAX(IF()), MIN(IF()) and MEDIAN(IF())
as array formulas instead.

    uv run --no-project --with openpyxl --with formulas python scripts/learn/small_drop_template.py

Builds the file, recalculates it with the `formulas` package (no Excel needed), checks every example account
against what Hubris's own code worked out on the same lines (data/learn-small-drop.json), and writes
scripts/learn/small-drop.stamp.json. scripts/learn/small-drop.test.mjs fails when the file, this script, the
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
OUT = ROOT / "learn" / "files" / "hubricon-small-drop.xlsx"
DATA = ROOT / "data" / "learn-small-drop.json"
STAMP = ROOT / "scripts" / "learn" / "small-drop.stamp.json"
FIX = ROOT / "scripts" / "fixtures" / "henderson"
INK, INK3, BLUE, PANEL, RULE = "0A0E17", "636B7A", "0B5FFF", "F5F6F8", "E4E7EC"
FONT = "Inter"
ROWS = 3000   # invoice lines the formulas cover
CROWS = 1000  # supplier bill lines the formulas cover
ACCTS = 60    # account rows on Accounts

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
EX = data["example"]
SETUP = json.loads((FIX / data["file"]["setup"]).read_text(encoding="utf-8"))
OF = R["of"]


def example():
    """Every invoice line of the example's accounts, and every bill line for what they buy, as the fixtures hold them."""
    names, codes = set(EX["accounts"]), set(EX["codes"])
    with open(FIX / data["file"]["invoices"], newline="", encoding="utf-8") as f:
        lines = [(r["Customer"], date.fromisoformat(r["Invoice Date"]), r["Product Code"], float(r["Qty"]), float(r["Unit Price"]))
                 for r in csv.DictReader(f) if r["Customer"] in names]
    with open(FIX / data["file"]["bills"], newline="", encoding="utf-8") as f:
        costs = [(r["Product Code"], date.fromisoformat(r["Bill Date"]), float(r["Unit Cost"]))
                 for r in csv.DictReader(f) if r["Product Code"] in codes and float(r["Amount"]) >= 0]
    lines.sort(key=lambda x: x[1])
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
    wb = Workbook()
    last = 6 + ROWS - 1
    clast = 6 + CROWS - 1
    LA, LB, LC, LD, LE, LF, LG, LH, LI = (f"Lines!${c}$6:${c}${last}" for c in "ABCDEFGHI")
    CA, CB, CC = (f"Costs!${c}$6:${c}${clast}" for c in "ABC")

    # ------------------------------------------------------------- Lines ----
    li = wb.active
    li.title = "Lines"
    head(li, "Your invoice lines", [
        "One row per invoice line: the account, the invoice date, the product code, the quantity and the unit price. Paste your own over the example rows; the shaded columns fill in.",
        "The example rows are Henderson Supply's, an invented distributor: every line of the accounts the course follows. Delete them before you paste.",
    ])
    heads(li, 5, ["Account", "Invoice date", "Product code", "Quantity", "Unit price, $", "Cost that day, $", "Margin, $",
                  "First line of its delivery", "Days since its last delivery"], [26, 13, 13, 10, 12, 13, 11, 12, 13])
    li.row_dimensions[5].height = 30
    for i in range(ROWS):
        r = 6 + i
        if i < len(lines):
            for j, v in enumerate(lines[i], start=1):
                li.cell(row=r, column=j, value=v)
        # a product's cost on a day: the latest bill on or before it, or its first bill (lib/defense.js costsFrom)
        li[f"F{r}"] = ArrayFormula(f"F{r}", f'=IF(OR($A{r}="",$C{r}="",COUNTIF({CA},$C{r})=0),"",IF(COUNTIFS({CA},$C{r},{CB},"<="&$B{r})=0,'
                                            f'AVERAGEIFS({CC},{CA},$C{r},{CB},MIN(IF({CA}=$C{r},{CB}))),'
                                            f'AVERAGEIFS({CC},{CA},$C{r},{CB},MAX(IF(({CA}=$C{r})*({CB}<=$B{r}),{CB})))))')
        li[f"G{r}"] = f'=IF(F{r}="",0,D{r}*(E{r}-F{r}))'
        # one delivery is one account's lines on one day: its first line counts it
        li[f"H{r}"] = f'=IF($A{r}="","",IF(COUNTIFS($A$6:$A{r},$A{r},$B$6:$B{r},$B{r})=1,1,0))'
        li[f"I{r}"] = ArrayFormula(f"I{r}", f'=IF(H{r}<>1,"",IF(COUNTIFS({LA},$A{r},{LB},"<"&$B{r})=0,"",$B{r}-MAX(IF(({LA}=$A{r})*({LB}<$B{r}),{LB}))))')
        li.cell(row=r, column=2).number_format = "yyyy-mm-dd"
        for j in (5, 6, 7):
            li.cell(row=r, column=j).number_format = "#,##0.00"
        for j in (6, 7, 8, 9):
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

    # ---------------------------------------------------------- Accounts ----
    a = wb.create_sheet("Accounts", 0)
    head(a, "Your small drops", [
        "Type each account's name exactly as on Lines, and its drive time from your warehouse in minutes, one way. Everything else fills in.",
        "Each rule is Hubricon's, in the shaded cells. Worth is an estimate: what is at stake if half to all of the shortfall is closed with a minimum order or a delivery fee.",
    ])
    rules = [
        ("A minute on the road costs you, $", R["per_minute_usd"], "#,##0.00", "Your trucks' month of costs over their minutes on the road. Lesson 1"),
        ("Each drive counts this many legs", 2 if R["round_trip"] else 1, "0", "2 is there and back. Lesson 1"),
        ("A small drop: short of the drive in at least", R["under"], "0", f"of the last {OF} deliveries, in the columns below. Lesson 3"),
        ("Fixing it is worth, a year, from", R["worth"][0], "0%", "to the next cell, of the shortfall a year. Lesson 5"),
        ("…to", R["worth"][1], "0%", ""),
    ]
    for i, (label, v, fmt, hint) in enumerate(rules):
        r = 5 + i
        a.cell(row=r, column=1, value=label).font = body
        c = a.cell(row=r, column=2, value=v)
        c.font = bold
        c.fill = panel
        c.number_format = fmt
        a.cell(row=r, column=3, value=hint).font = note
    MIN_, LEGS, UNDER, WLO, WHI = (f"Accounts!$B${5 + i}" for i in range(5))

    hr = 11
    dcols = [f"Delivery {n}" for n in range(1, OF + 1)]
    mcols = [f"Delivery {n} earned, $" for n in range(1, OF + 1)]
    heads(a, hr, ["Account", "Drive minutes", "A drive costs, $", "Deliveries", "Orders every, days", "Deliveries a year", *dcols, *mcols,
                  "Short of the drive", "Average shortfall, $", "State", "Worth a year, from $", "to $", "Margin share", "Smallest order that pays, $"],
          [26, 9, 10, 10, 10, 10, *[11] * OF, *[11] * OF, 9, 11, 14, 11, 10, 9, 12])
    a.row_dimensions[hr].height = 42
    names = EX["accounts"]
    D0 = 7                       # column G: the newest of the last six delivery dates
    M0 = D0 + OF                 # the first margin column
    col = lambda j: get_column_letter(j)
    S, T, U, V, W, X, Y = (col(M0 + OF + i) for i in range(7))
    for i in range(ACCTS):
        r = hr + 1 + i
        name = names[i] if i < len(names) else None
        for j, v in ((1, name), (2, drive_minutes(name) if name else None)):
            cell = a.cell(row=r, column=j, value=v)
            cell.font = bold
            cell.fill = panel
        mine = f"({LA}=$A{r})"
        f = {
            3: f'=IF(OR($A{r}="",$B{r}=""),"",ROUND($B{r}*{LEGS}*{MIN_},2))',
            4: f'=IF($A{r}="","",SUMIFS({LH},{LA},$A{r}))',
            # the middle gap between its deliveries; a year is 365 days over it (lib/defense.js)
            5: ArrayFormula(f"E{r}", f'=IF(OR($A{r}="",N(D{r})<2),"",MEDIAN(IF({mine}*({LI}<>""),{LI})))'),
            6: f'=IF(E{r}="","",365/MAX(1,E{r}))',
        }
        # its last six delivery dates, newest first
        f[D0] = ArrayFormula(f"{col(D0)}{r}", f'=IF(OR($A{r}="",COUNTIF({LA},$A{r})=0),"",MAX(IF({mine},{LB})))')
        for n in range(1, OF):
            c, p = col(D0 + n), col(D0 + n - 1)
            f[D0 + n] = ArrayFormula(f"{c}{r}", f'=IF({p}{r}="","",IF(COUNTIFS({LA},$A{r},{LB},"<"&{p}{r})=0,"",MAX(IF({mine}*({LB}<{p}{r}),{LB}))))')
        # what each delivery earned: the margin on all its lines
        for n in range(OF):
            f[M0 + n] = f'=IF({col(D0 + n)}{r}="","",SUMIFS({LG},{LA},$A{r},{LB},{col(D0 + n)}{r}))'
        MS = f"{col(M0)}{r}:{col(M0 + OF - 1)}{r}"
        DS = f"{col(D0)}{r}:{col(D0 + OF - 1)}{r}"
        oldest, newest = f"{col(D0 + OF - 1)}{r}", f"{col(D0)}{r}"
        # how many of the six earned less than the drive, and by how much on average: the drive times the count, less
        # what those short drops earned
        f[M0 + OF] = f'=IF(OR(C{r}="",COUNT({DS})<{OF}),"",COUNTIF({MS},"<"&C{r}))'
        f[M0 + OF + 1] = f'=IF({S}{r}="","",IF({S}{r}=0,0,({S}{r}*C{r}-SUMIF({MS},"<"&C{r}))/{S}{r}))'
        f[M0 + OF + 2] = f'=IF($A{r}="","",IF({S}{r}="","Too few deliveries",IF({S}{r}>={UNDER},"Small drop","Pays its way")))'
        # rounded down to the dollar, as Hubris prints it
        f[M0 + OF + 3] = f'=IF({U}{r}<>"Small drop","",ROUNDDOWN(ROUND({T}{r}*F{r}*{S}{r}/{OF}*{WLO},4),0))'
        f[M0 + OF + 4] = f'=IF({U}{r}<>"Small drop","",ROUNDDOWN(ROUND({T}{r}*F{r}*{S}{r}/{OF}*{WHI},4),0))'
        # the share of its last six deliveries' sales it kept as margin, and the order whose margin covers the drive
        f[M0 + OF + 5] = f'=IF({S}{r}="","",IF(SUMPRODUCT({mine}*({LB}>={oldest})*({LB}<={newest}),{LD},{LE})=0,"",SUM({MS})/SUMPRODUCT({mine}*({LB}>={oldest})*({LB}<={newest}),{LD},{LE})))'
        f[M0 + OF + 6] = f'=IF(OR({X}{r}="",N({X}{r})<=0),"",C{r}/{X}{r})'
        fmts = {3: "#,##0.00", 4: "0", 5: "0", 6: "0.0", M0 + OF: "0", M0 + OF + 1: "#,##0.00", M0 + OF + 3: "#,##0", M0 + OF + 4: "#,##0",
                M0 + OF + 5: "0%", M0 + OF + 6: "#,##0.00"}
        for n in range(OF):
            fmts[D0 + n] = "yyyy-mm-dd"
            fmts[M0 + n] = "#,##0.00"
        for j, v in f.items():
            if isinstance(v, ArrayFormula):
                a[v.ref] = v
            else:
                a.cell(row=r, column=j, value=v)
            cell = a.cell(row=r, column=j)
            cell.number_format = fmts.get(j, "General")
            cell.font = leak if j in (M0 + OF, M0 + OF + 2, M0 + OF + 3, M0 + OF + 4) else body
        for j in range(1, M0 + OF + 7):
            a.cell(row=r, column=j).border = hair
    a.freeze_panes = f"C{hr + 1}"

    header = {"Lines": 5, "Costs": 5, "Accounts": hr}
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
    wb.properties.title = "The Small Drop: worksheet"
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def recalc(path: Path) -> dict:
    """Every example account, as Excel would show it."""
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

    col = lambda j: get_column_letter(j)
    D0, M0 = 7, 7 + OF
    out = {}
    for i, who in enumerate(EX["accounts"]):
        r = 12 + i
        row = {kk: val("Accounts", f"{c}{r}") for c, kk in {"C": "drive", "D": "deliveries", "E": "gap", "F": "per_year"}.items()}
        row["dates"] = [val("Accounts", f"{col(D0 + n)}{r}") for n in range(OF)]
        row["margins"] = [val("Accounts", f"{col(M0 + n)}{r}") for n in range(OF)]
        for n, kk in enumerate(["short", "shortfall", "state", "low", "high", "share", "pays"]):
            row[kk] = val("Accounts", f"{col(M0 + OF + n)}{r}")
        out[who] = row
    return out


def serial(d: str) -> int:
    return (date.fromisoformat(d) - date(1899, 12, 30)).days


def verify(got: dict) -> list[str]:
    """The sheet against Hubris's own reading of the same lines, bills and drive times (data/learn-small-drop.json)."""
    bad = []

    def num(v):
        """A cell's number, or None when the sheet shows text or a blank, which then reads as a mismatch."""
        try:
            return float(v)
        except (TypeError, ValueError):
            return None

    cents = lambda v: None if num(v) is None else round(num(v) * 100, 2)
    for acct in data["accounts"] + [data["contrast"]]:
        g = got[acct["name"]]
        small = acct["find"] is not None
        checks = [("drive", cents(g["drive"]), acct["delivery_cents"]), ("deliveries", num(g["deliveries"]), acct["orders"]),
                  ("orders every", num(g["gap"]), float(acct["gap_days"])), ("short", num(g["short"]), acct["short"]),
                  ("state", g["state"], "Small drop" if small else "Pays its way")]
        checks += [(f"delivery {n + 1}", num(g["dates"][n]), serial(x["when"])) for n, x in enumerate(reversed(acct["last6"]))]
        checks += [(f"delivery {n + 1} earned", cents(g["margins"][n]), float(x["margin_cents"])) for n, x in enumerate(reversed(acct["last6"]))]
        for what, sheet, hubris in checks:
            if sheet != hubris:
                bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris!r} by Hubris")
        for what, sheet, hubris, tol in (("deliveries a year", num(g["per_year"]), acct["per_year"], 1e-9), ("average shortfall", cents(g["shortfall"]), acct["shortfall_cents"], 0.01),
                                        ("margin share", num(g["share"]), acct["margin_share"], 1e-9)):
            if sheet is None or abs(sheet - hubris) > tol:
                bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris!r} by Hubris")
        if small:
            for what, sheet, hubris in (("worth from", g["low"], acct["find"]["low_cents"]), ("worth to", g["high"], acct["find"]["high_cents"])):
                if num(sheet) is None or round(num(sheet) * 100) != hubris:
                    bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris / 100} by Hubris")
        elif g["low"] != "" or g["high"] != "":
            bad.append(f"{acct['name']}: worth {g['low']!r} to {g['high']!r} on the sheet, no find by Hubris")
    lake = got["Lakeview Snack Bar"]
    if num(lake["pays"]) is None or abs(num(lake["pays"]) * 100 - data["pays"]["dollars_cents"]) > 0.01:
        bad.append(f"Lakeview Snack Bar: the smallest order that pays is {lake['pays']!r} on the sheet, {data['pays']['dollars_cents'] / 100!r} in the course")
    return bad


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def sha_text(p: Path) -> str:
    """A text file's hash with its line endings as git stores them, so a Windows checkout and CI agree."""
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        trial = Path(tmp) / "small-drop.xlsx"
        build(trial)
        got = recalc(trial)
    bad = verify(got)
    for line in bad:
        print("MISMATCH", line)
    if bad:
        for who, row in got.items():
            print(who, row)
        sys.exit(1)
    build(OUT)
    # written as bytes, so the stamp has the same line endings on every machine
    STAMP.write_bytes((json.dumps({
        "file": "learn/files/hubricon-small-drop.xlsx",
        "file_sha256": sha(OUT),
        "generator_sha256": sha_text(Path(__file__)),
        "data_sha256": sha_text(DATA),
        "fixtures_sha256": {name: sha_text(FIX / data["file"][name]) for name in ("invoices", "bills", "setup")},
        "rules": R,
        "checked": got,
    }, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))
    for who, row in got.items():
        print(who, {kk: v for kk, v in row.items() if kk not in ("dates", "margins")})
    print(OUT)
