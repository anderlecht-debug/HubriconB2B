"""The Stale Price's worksheet: learn/files/hubricon-stale-price.xlsx.

Four sheets, the course's "do it tonight" lesson in a file a reader keeps:
  Lines     one row per invoice line: the account, the date, the product code, the quantity, the unit price.
  Costs     one row per supplier bill line: the product code, the bill date, the unit cost.
  Prices    per account and product: its price now and the day it was set, what the product cost you then
            and now, what your other accounts pay now and paid a year ago, and whether the price was left
            behind either way, with what it costs you a month.
  Accounts  per account: a month behind, read against your cost or your other accounts, and what moving it is
            worth a year, as an estimate with its assumption.

The rules are Hubris's own (lib/rules.js, lib/firstrun.js, lib/defense.js), each in a shaded cell at the top
of Prices. The example rows are Henderson Supply's, an invented distributor (scripts/fixtures/henderson/:
every invoice line of the products the course's accounts buy, and the bills for them), and say so. Formulas
work in Excel 2010 or later and in Google Sheets: no MAXIFS, MINIFS, XLOOKUP, LET or FILTER; MAX(IF()),
MIN(IF()) and MEDIAN(IF()) as array formulas instead.

    uv run --no-project --with openpyxl --with formulas python scripts/learn/stale_price_template.py

Builds the file, recalculates it with the `formulas` package (no Excel needed), checks every example price
and account against what Hubris's own code worked out on the same lines (data/learn-stale-price.json), and
writes scripts/learn/stale-price.stamp.json. scripts/learn/stale-price.test.mjs fails when the file, this
script, the rules or the example have moved since.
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
from openpyxl.worksheet.formula import ArrayFormula

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "learn" / "files" / "hubricon-stale-price.xlsx"
DATA = ROOT / "data" / "learn-stale-price.json"
STAMP = ROOT / "scripts" / "learn" / "stale-price.stamp.json"
FIX = ROOT / "scripts" / "fixtures" / "henderson"
INK, INK3, BLUE, PANEL, RULE = "0A0E17", "636B7A", "0B5FFF", "F5F6F8", "E4E7EC"
FONT = "Inter"
ROWS = 6000   # invoice lines the formulas cover
CROWS = 1500  # supplier bill lines the formulas cover
PAIRS = 60    # account and product rows on Prices
ACCTS = 30    # account rows on Accounts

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


def example():
    """Every invoice line of the example's products, and every bill line for them, as the fixtures hold them."""
    codes = set(EX["codes"])
    with open(FIX / data["file"]["invoices"], newline="", encoding="utf-8") as f:
        lines = [(r["Customer"], date.fromisoformat(r["Invoice Date"]), r["Product Code"], float(r["Qty"]), float(r["Unit Price"]))
                 for r in csv.DictReader(f) if r["Product Code"] in codes and float(r["Qty"]) != 0]
    with open(FIX / data["file"]["bills"], newline="", encoding="utf-8") as f:
        costs = [(r["Product Code"], date.fromisoformat(r["Bill Date"]), float(r["Unit Cost"]))
                 for r in csv.DictReader(f) if r["Product Code"] in codes and float(r["Amount"]) >= 0]
    lines.sort(key=lambda x: x[1])
    costs.sort(key=lambda x: x[1])
    return lines, costs


def example_pairs():
    """The example's accounts and products on Prices: the three on old prices, and one that kept up, on the example's products."""
    return [(a["name"], x["code"]) for a in data["accounts"] + [data["healthy"]] for x in a["products"] if x["code"] in EX["codes"]]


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
        ws.column_dimensions[chr(64 + j)].width = w


def build(path: Path) -> None:
    lines, costs = example()
    if len(lines) > ROWS or len(costs) > CROWS:
        raise SystemExit(f"{len(lines)} lines or {len(costs)} bill lines do not fit {ROWS} and {CROWS} rows")
    wb = Workbook()

    # ------------------------------------------------------------- Lines ----
    li = wb.active
    li.title = "Lines"
    head(li, "Your invoice lines", [
        "One row per invoice line: the account, the invoice date, the product code, the quantity and the unit price. Paste your own over the example rows.",
        "The example rows are Henderson Supply's, an invented distributor: every line of the products the course follows. Delete them before you paste.",
    ])
    heads(li, 5, ["Account", "Invoice date", "Product code", "Quantity", "Unit price, $"], [30, 14, 14, 11, 14])
    for i in range(ROWS):
        r = 6 + i
        if i < len(lines):
            for j, v in enumerate(lines[i], start=1):
                li.cell(row=r, column=j, value=v)
        li.cell(row=r, column=2).number_format = "yyyy-mm-dd"
        li.cell(row=r, column=5).number_format = "#,##0.00"
    li.freeze_panes = "A6"
    last = 6 + ROWS - 1
    LA, LB, LC, LD, LE = (f"Lines!${c}$6:${c}${last}" for c in "ABCDE")

    # ------------------------------------------------------------- Costs ----
    co = wb.create_sheet("Costs")
    head(co, "What your products cost you", [
        "One row per supplier bill line: the product code, the bill date and the unit cost. Leave out credits and returns. Paste your own over the example rows.",
        "The example rows are Henderson Supply's invented bills for the same products. Without your bills, Prices still reads every price against your other accounts.",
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
    clast = 6 + CROWS - 1
    CA, CB, CC = (f"Costs!${c}$6:${c}${clast}" for c in "ABC")

    # ------------------------------------------------------------ Prices ----
    p = wb.create_sheet("Prices")
    head(p, "Your prices, read against your cost and your other accounts", [
        "Type each account and product code you want read, exactly as on Lines. To list them all: copy Lines' first and third columns here, then Data, Remove Duplicates.",
        "Each rule is Hubricon's, in the shaded cells. Everything else fills in.",
    ])
    rules = [
        ("Your file's last day", f"=MAX({LB})", "yyyy-mm-dd", "Days are counted to here. Type a date to override"),
        ("A price is left behind after this many months unchanged", R["months"], "0", "Lessons 2 and 3"),
        ("…while what your other accounts pay rose at least", R["others_rose"], "0%", "Lesson 2"),
        ("…or while what it costs you rose at least", R["cost_rose"], "0%", "Lesson 3"),
        ("Now means the last this many days", R["window_days"], "0", "What they pay now, and what you sold"),
        ("A year ago means at least this many days back", R["year_days"], "0", "What your other accounts paid then"),
        ("An account counts from this much a month, $", R["min_month_cents"] / 100, "#,##0", "Lesson 4"),
        ("Moving it is worth, a year, from", R["worth"][0], "0%", "to the next cell, of what it is behind a year. Lesson 5"),
        ("…to", R["worth"][1], "0%", ""),
    ]
    for i, (label, v, fmt, hint) in enumerate(rules):
        r = 5 + i
        p.cell(row=r, column=1, value=label).font = body
        c = p.cell(row=r, column=2, value=v)
        c.font = bold
        c.fill = panel
        c.number_format = fmt
        p.cell(row=r, column=3, value=hint).font = note
        for j in (1, 2, 3):
            p.cell(row=r, column=j).border = hair
    END, MON, OR_, CR, WIN, YR, MINM, WLO, WHI = (f"Prices!$B${5 + i}" for i in range(9))

    hr = 15
    heads(p, hr, ["Account", "Product code", "Its price now, $", "Price set on", "Days at this price", "Your cost then, $", "Your cost now, $",
                  "Your cost rose", "Its price a year ago, $", "Others pay now, $", "Others paid a year ago, $", "Others' price rose",
                  "Bought in the last 90 days", "Behind its cost", "Behind the others", "A month behind your cost, $", "A month behind the others, $", "State"],
          [26, 12, 11, 12, 10, 11, 11, 10, 11, 11, 11, 10, 11, 9, 9, 12, 12, 16])
    p.row_dimensions[hr].height = 42
    pairs = example_pairs()
    fmts = {3: "#,##0.00", 4: "yyyy-mm-dd", 5: "0", 6: "#,##0.00", 7: "#,##0.00", 8: "0.0%", 9: "#,##0.00", 10: "#,##0.00", 11: "#,##0.00",
            12: "0.0%", 13: "#,##0", 16: "#,##0.00", 17: "#,##0.00"}
    for i in range(PAIRS):
        r = hr + 1 + i
        a, c = pairs[i] if i < len(pairs) else (None, None)
        for j, v in ((1, a), (2, c)):
            cell = p.cell(row=r, column=j, value=v)
            cell.font = bold
            cell.fill = panel
        mine = f"({LA}=$A{r})*({LC}=$B{r})*({LD}<>0)"
        now = f"({LB}>{END}-{WIN})"
        cost_on = lambda d: (f'IF(COUNTIFS({CA},$B{r},{CB},"<="&{d})=0,AVERAGEIFS({CC},{CA},$B{r},{CB},MIN(IF({CA}=$B{r},{CB}))),'
                             f'AVERAGEIFS({CC},{CA},$B{r},{CB},MAX(IF(({CA}=$B{r})*({CB}<={d}),{CB}))))')
        others = f"({LC}=$B{r})*({LA}<>$A{r})*({LD}<>0)"
        f = {
            # the price on its latest line
            3: ArrayFormula(f"C{r}", f'=IF(OR($A{r}="",$B{r}=""),"",IF(COUNTIFS({LA},$A{r},{LC},$B{r},{LD},"<>0")=0,"",AVERAGEIFS({LE},{LA},$A{r},{LC},$B{r},{LB},MAX(IF({mine},{LB})))))'),
            # the first day of its latest run at that price: after the last line at any other price, or its first line
            4: ArrayFormula(f"D{r}", f'=IF(C{r}="","",IF(MAX(IF({mine}*({LE}<>C{r}),{LB}))=0,MIN(IF({mine},{LB})),MIN(IF({mine}*({LB}>MAX(IF({mine}*({LE}<>C{r}),{LB}))),{LB}))))'),
            5: f'=IF(D{r}="","",{END}-D{r})',
            # a product's cost on a day: the latest bill on or before it, or its first bill
            6: ArrayFormula(f"F{r}", f'=IF(OR(D{r}="",COUNTIF({CA},$B{r})=0),"",{cost_on(f"D{r}")})'),
            7: ArrayFormula(f"G{r}", f'=IF(OR(D{r}="",COUNTIF({CA},$B{r})=0),"",{cost_on(END)})'),
            8: f'=IF(OR(F{r}="",G{r}=""),"",G{r}/F{r}-1)',
            9: ArrayFormula(f"I{r}", f'=IF(C{r}="","",IF(COUNTIFS({LA},$A{r},{LC},$B{r},{LB},"<="&({END}-{MON}*30))=0,"",AVERAGEIFS({LE},{LA},$A{r},{LC},$B{r},{LB},MAX(IF({mine}*({LB}<={END}-{MON}*30),{LB})))))'),
            10: ArrayFormula(f"J{r}", f'=IF(C{r}="","",IF(SUM({others}*{now})=0,"",MEDIAN(IF({others}*{now},{LE}))))'),
            11: ArrayFormula(f"K{r}", f'=IF(C{r}="","",IF(SUM({others}*({LB}<={END}-{YR}))=0,"",MEDIAN(IF({others}*({LB}<={END}-{YR}),{LE}))))'),
            12: f'=IF(OR(J{r}="",K{r}=""),"",J{r}/K{r}-1)',
            13: f'=IF(C{r}="","",SUMIFS({LD},{LA},$A{r},{LC},$B{r},{LB},">"&({END}-{WIN})))',
            # behind its cost: the price unchanged for the months, while the cost rose
            14: f'=IF(C{r}="","",IF(AND(E{r}>={MON}*30.4,H{r}<>""),IF(H{r}>={CR},"Yes","No"),"No"))',
            # behind the others: the same price as a year ago on every line since, while what the others pay rose, and above it
            15: ArrayFormula(f"O{r}", f'=IF(C{r}="","",IF(OR(I{r}="",J{r}="",K{r}="",M{r}=0),"No",IF(AND(MAX(IF({mine}*{now},{LE}))=I{r},MIN(IF({mine}*{now},{LE}))=I{r},J{r}>=K{r}*(1+{OR_}),J{r}>I{r}),"Yes","No")))'),
            # a month behind: on what it bought in the last 90 days, its price moved by the share its cost rose, or to what the others pay
            16: f'=IF(C{r}="","",IF(N{r}="Yes",ROUND(C{r}*100*(G{r}/F{r}-1),0)*M{r}/300,0))',
            17: f'=IF(C{r}="","",IF(O{r}="Yes",(J{r}-C{r})*M{r}/3,0))',
            18: f'=IF($A{r}="","",IF(C{r}="","Not on Lines",IF(AND(N{r}="Yes",O{r}="Yes"),"Behind both",IF(N{r}="Yes","Behind its cost",IF(O{r}="Yes","Behind the others","Kept up")))))',
        }
        for j, v in f.items():
            if isinstance(v, ArrayFormula):
                p[v.ref] = v
            else:
                p.cell(row=r, column=j, value=v)
            cell = p.cell(row=r, column=j)
            cell.number_format = fmts.get(j, "General")
            cell.font = leak if j in (16, 17, 18) else body
        for j in range(1, 19):
            p.cell(row=r, column=j).border = hair
    p.freeze_panes = f"C{hr + 1}"
    plast = hr + PAIRS
    PA, PP, PQ = (f"Prices!${c}${hr + 1}:${c}${plast}" for c in "APQ")

    # ---------------------------------------------------------- Accounts ----
    a = wb.create_sheet("Accounts")
    head(a, "Your accounts on stale prices", [
        "Type each account's name exactly as on Prices. Each one is read against your cost when Costs holds its products' costs, and against your other accounts when it does not.",
        "Worth is an estimate: the rule's share of what the account is behind a year, at the low and the high end. It is what is at stake, not what a letter will bring.",
    ])
    hra = 5
    heads(a, hra, ["Account", "Products read", "A month behind your cost, $", "A month behind the others, $", "Read against", "A month behind, $",
                   "Worth a year, from $", "to $"], [30, 10, 14, 14, 20, 12, 13, 11])
    a.row_dimensions[hra].height = 42
    names = list(dict.fromkeys(n for n, _ in pairs))
    for i in range(ACCTS):
        r = hra + 1 + i
        cell = a.cell(row=r, column=1, value=names[i] if i < len(names) else None)
        cell.font = bold
        cell.fill = panel
        f = {
            2: f'=IF($A{r}="","",COUNTIF({PA},$A{r}))',
            3: f'=IF($A{r}="","",SUMIFS({PP},{PA},$A{r}))',
            4: f'=IF($A{r}="","",SUMIFS({PQ},{PA},$A{r}))',
            5: f'=IF($A{r}="","",IF(C{r}>={MINM},"Your cost",IF(D{r}>={MINM},"Your other accounts","Kept up")))',
            6: f'=IF($A{r}="","",IF(E{r}="Your cost",C{r},IF(E{r}="Your other accounts",D{r},0)))',
            # rounded down to the dollar, as Hubris prints it
            7: f'=IF(OR($A{r}="",F{r}=0),"",ROUNDDOWN(ROUND(F{r}*12*{WLO},4),0))',
            8: f'=IF(OR($A{r}="",F{r}=0),"",ROUNDDOWN(ROUND(F{r}*12*{WHI},4),0))',
        }
        for j, v in f.items():
            a.cell(row=r, column=j, value=v)
            cell = a.cell(row=r, column=j)
            cell.number_format = {2: "0", 3: "#,##0.00", 4: "#,##0.00", 6: "#,##0.00", 7: "#,##0", 8: "#,##0"}.get(j, "General")
            cell.font = leak if j in (5, 6, 7, 8) else body
        for j in range(1, 9):
            a.cell(row=r, column=j).border = hair
    a.freeze_panes = f"B{hra + 1}"

    header = {"Lines": 5, "Costs": 5, "Prices": hr, "Accounts": hra}
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for c in row:
                if c.row != header[ws.title]:
                    c.alignment = Alignment(vertical="center", wrap_text=False)

    # openpyxl stores formulas without their values: Excel and Sheets work them out when the file opens
    from openpyxl.workbook.properties import CalcProperties
    wb.calculation = CalcProperties(fullCalcOnLoad=True)
    wb.properties.creator = "Hubricon"
    wb.properties.title = "The Stale Price: worksheet"
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def recalc(path: Path) -> dict:
    """Every example price and account, as Excel would show them."""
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

    pairs = example_pairs()
    out = {"prices": {}, "accounts": {}}
    for i, (who, code) in enumerate(pairs):
        r = 16 + i
        out["prices"][f"{who} | {code}"] = {kk: val("Prices", f"{col}{r}") for col, kk in
                                           {"C": "price", "D": "since", "F": "cost_then", "G": "cost_now", "J": "others_now", "K": "others_then",
                                            "M": "qty", "P": "month_cost", "Q": "month_others", "R": "state"}.items()}
    names = list(dict.fromkeys(n for n, _ in pairs))
    for i, who in enumerate(names):
        r = 6 + i
        out["accounts"][who] = {kk: val("Accounts", f"{col}{r}") for col, kk in
                                {"C": "month_cost", "D": "month_others", "E": "against", "G": "low", "H": "high"}.items()}
    return out


def serial(d: str) -> int:
    return (date.fromisoformat(d) - date(1899, 12, 30)).days


def verify(got: dict) -> list[str]:
    """The sheet against Hubris's own reading of the same lines and bills (data/learn-stale-price.json)."""
    bad = []
    cents = lambda v: round(float(v) * 100, 2)
    for acct in data["accounts"] + [data["healthy"]]:
        for x in (y for y in acct["products"] if y["code"] in EX["codes"]):
            g = got["prices"][f"{acct['name']} | {x['code']}"]
            state = {(True, True): "Behind both", (True, False): "Behind its cost", (False, True): "Behind the others", (False, False): "Kept up"}[(x["behind_cost"], x["behind_others"])]
            checks = [("price", cents(g["price"]), x["price_cents"]), ("since", int(g["since"]), serial(x["since"])),
                      ("cost then", cents(g["cost_then"]), x["cost_then_cents"]), ("cost now", cents(g["cost_now"]), x["cost_now_cents"]),
                      ("others now", cents(g["others_now"]), x["others_now_cents"]), ("others then", cents(g["others_then"]), x["others_then_cents"]),
                      ("bought", int(g["qty"]), x["qty_90"]), ("state", g["state"], state)]
            for what, sheet, hubris in checks:
                if sheet != hubris:
                    bad.append(f"{acct['name']}, {x['code']}: {what} is {sheet!r} on the sheet, {hubris!r} by Hubris")
            for what, sheet, hubris in (("a month behind cost", g["month_cost"], x["gap_cost_cents"] / 3), ("a month behind the others", g["month_others"], x["gap_others_cents"] / 3)):
                if abs(float(sheet) * 100 - hubris) > 0.01:
                    bad.append(f"{acct['name']}, {x['code']}: {what} is {sheet!r} on the sheet, {hubris / 100!r} by Hubris")
    for acct in data["accounts"]:
        g = got["accounts"][acct["name"]]
        if g["against"] != "Your cost":
            bad.append(f"{acct['name']}: read against {g['against']!r}, Hubris reads it against cost")
        for what, sheet, hubris in (("worth from", g["low"], acct["find"]["low_cents"]), ("worth to", g["high"], acct["find"]["high_cents"])):
            if round(float(sheet) * 100) != hubris:
                bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris / 100} by Hubris")
    h = got["accounts"][data["healthy"]["name"]]
    if h["against"] != "Kept up" or h["low"] != "":
        bad.append(f"{data['healthy']['name']}: {h['against']!r} on the sheet, kept up by Hubris")
    return bad


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def sha_text(p: Path) -> str:
    """A text file's hash with its line endings as git stores them, so a Windows checkout and CI agree."""
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        trial = Path(tmp) / "stale-price.xlsx"
        build(trial)
        got = recalc(trial)
    bad = verify(got)
    for line in bad:
        print("MISMATCH", line)
    if bad:
        sys.exit(1)
    build(OUT)
    STAMP.write_text(json.dumps({
        "file": "learn/files/hubricon-stale-price.xlsx",
        "file_sha256": sha(OUT),
        "generator_sha256": sha_text(Path(__file__)),
        "data_sha256": sha_text(DATA),
        "fixtures_sha256": {name: sha_text(FIX / data["file"][name]) for name in ("invoices", "bills")},
        "rules": R,
        "checked": got,
    }, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for who, row in got["accounts"].items():
        print(who, row)
    print(OUT)
