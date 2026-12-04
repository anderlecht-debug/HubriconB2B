"""The Forgotten Rebate's worksheet: learn/files/hubricon-forgotten-rebate.xlsx.

Three sheets, the course's "do it tonight" lesson in a file a reader keeps:
  Quarters  one row per supplier and quarter: what the bills say was bought, the supplier's tier and rate, how
            far past the tier the quarter went, the credit that came from that supplier within the days the
            rule waits after the quarter ended, whether the rebate is credited or forgotten, what the tier owes,
            and, for a forgotten quarter, what it is worth.
  Tiers     each supplier's volume rebate as its agreement sets it: the tier a quarter, the rate, and the day
            it starts.
  Bills     one row per supplier bill line: a credit (a rebate, a return) is a line below zero.

The rule is Hubris's own (lib/defense.js, lib/rules.js), its number in a shaded cell at the top of Quarters.
The example rows are Henderson Supply's, an invented distributor (scripts/fixtures/henderson/: every supplier
bill line, and the one tier its owner told Hubris about), and say so. Formulas work in Excel 2010 or later and
in Google Sheets: no MAXIFS, XLOOKUP, LET or FILTER, and SUMIFS rather than SUMPRODUCT over a comparison.

    uv run --no-project --with openpyxl --with formulas python scripts/learn/forgotten_rebate_template.py

Builds the file, recalculates it with the `formulas` package (no Excel needed), checks every example quarter
against what Hubris's own code worked out on the same bills (data/learn-forgotten-rebate.json), and writes
scripts/learn/forgotten-rebate.stamp.json. scripts/learn/forgotten-rebate.test.mjs fails when the file, this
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
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "learn" / "files" / "hubricon-forgotten-rebate.xlsx"
DATA = ROOT / "data" / "learn-forgotten-rebate.json"
STAMP = ROOT / "scripts" / "learn" / "forgotten-rebate.stamp.json"
FIX = ROOT / "scripts" / "fixtures" / "henderson"
INK, INK3, PANEL = "0A0E17", "636B7A", "F5F6F8"
FONT = "Inter"
ROWS = 3000   # bill lines the formulas cover
QROWS = 40    # quarter rows on Quarters
TROWS = 20    # tier rows on Tiers

h1 = Font(name=FONT, size=16, bold=True, color=INK)
k = Font(name=FONT, size=9, bold=True, color=INK3)
body = Font(name=FONT, size=11, color=INK)
note = Font(name=FONT, size=10, color=INK3)
bold = Font(name=FONT, size=11, bold=True, color=INK)
panel = PatternFill("solid", fgColor=PANEL)
under = Border(bottom=Side(style="thin", color=INK))

data = json.loads(DATA.read_text(encoding="utf-8"))
R = data["rules"]
TIER = data["tier"]
COLS = ["ends", "bought", "tier", "rate", "from", "past", "credit", "days_since", "state", "owed", "worth"]
STATE = {"before the tier": "Before the tier", "under the tier": "Under the tier", "credited": "Credited", "unclaimed": "No credit",
         "still open": "Still open", "not read yet": "Not read yet"}


def bills():
    """Every supplier bill line, as the fixtures hold it."""
    out = []
    with open(FIX / data["file"]["bills"], newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            out.append([r["Bill No"], date.fromisoformat(r["Bill Date"]), r["Supplier"], r["Product Code"], r["Product"],
                        float(r["Qty"]), float(r["Unit Cost"]), float(r["Amount"])])
    return out


def example_quarters():
    """The tier's supplier, every quarter since its first bill; then every other supplier's last full quarter."""
    rows = [(TIER["supplier"], date.fromisoformat(q["start"])) for q in data["quarters"]]
    last = next(q for q in data["quarters"] if q["name"] == data["forgotten"])
    rows += [(s["name"], date.fromisoformat(last["start"])) for s in data["suppliers"] if not s["tier"]]
    return rows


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
    lines = bills()
    if len(lines) > ROWS:
        raise SystemExit(f"{len(lines)} bill lines do not fit {ROWS} rows")
    wb = Workbook()
    last = 6 + ROWS - 1
    BB, BC, BH = (f"Bills!${c}$6:${c}${last}" for c in "BCH")
    tl = 6 + TROWS - 1
    TA, TB, TC, TD = (f"Tiers!${c}$6:${c}${tl}" for c in "ABCD")

    # ---------------------------------------------------------- Quarters ----
    q = wb.active
    q.title = "Quarters"
    head(q, "Your supplier rebates", [
        "Type a supplier's name and the first day of a quarter on each row, the name as on Bills. Everything else fills in.",
        "The rule is Hubricon's, in the shaded cell. Worth is " + R["assumption"] + ".",
    ])
    rules = [
        ("Days to wait for the credit after a quarter ends", R["days"], "0", "Lesson 3"),
        ("The file's last day", f"=MAX({BB})", "yyyy-mm-dd", "the newest bill date on Bills: the day the file is read to"),
    ]
    for i, (label, v, fmt, hint) in enumerate(rules):
        r = 5 + i
        q.cell(row=r, column=1, value=label).font = body
        c = q.cell(row=r, column=2, value=v)
        c.font = bold
        c.fill = panel
        c.number_format = fmt
        q.cell(row=r, column=3, value=hint).font = note
    DAYS, END = "Quarters!$B$5", "Quarters!$B$6"

    hr = 9
    heads(q, hr, ["Supplier", "Quarter starts", "Quarter ends", "Bought, $", "Tier a quarter, $", "Rate", "Tier from",
                  "Past the tier, $", "Credit that came, $", "Days since it ended", "State", "The tier owes, $", "Worth, $"],
          [26, 13, 13, 13, 12, 8, 13, 13, 12, 10, 16, 12, 10])
    q.row_dimensions[hr].height = 42
    ex = example_quarters()
    for i in range(QROWS):
        r = hr + 1 + i
        sup, start = ex[i] if i < len(ex) else (None, None)
        for j, v in ((1, sup), (2, start)):
            c = q.cell(row=r, column=j, value=v)
            c.font = bold
            c.fill = panel
        q.cell(row=r, column=2).number_format = "yyyy-mm-dd"
        look = lambda col: f'IFERROR(INDEX({col},MATCH($A{r},{TA},0)),"")'
        f = {
            3: f'=IF($B{r}="","",DATE(YEAR($B{r}),MONTH($B{r})+3,1)-1)',
            # what the bills say was bought from the supplier in the quarter: credits are left out
            4: f'=IF($A{r}="","",SUMIFS({BH},{BC},$A{r},{BB},">="&$B{r},{BB},"<="&C{r},{BH},">0"))',
            5: f'=IF($A{r}="","",{look(TB)})',
            6: f'=IF($A{r}="","",{look(TC)})',
            7: f'=IF($A{r}="","",{look(TD)})',
            8: f'=IF(OR($A{r}="",E{r}=""),"",D{r}-E{r})',
            # a credit from the supplier after the quarter ended, within the days the rule waits (lib/defense.js)
            9: f'=IF($A{r}="","",-SUMIFS({BH},{BC},$A{r},{BB},">"&C{r},{BB},"<="&(C{r}+{DAYS}),{BH},"<0"))',
            10: f'=IF($A{r}="","",{END}-C{r})',
            11: (f'=IF($A{r}="","",IF(E{r}="","No tier told",IF($B{r}<DATE(YEAR(G{r}),INT((MONTH(G{r})-1)/3)*3+1,1),"Before the tier",'
                 f'IF(C{r}>{END},"Still open",IF(D{r}<E{r},"Under the tier",IF(I{r}>0,"Credited",IF(J{r}<{DAYS},"Not read yet","No credit")))))))'),
            # the rate on the whole quarter, to the cent, as Hubris works it
            12: f'=IF(OR(K{r}="Credited",K{r}="No credit",K{r}="Not read yet"),ROUND(D{r}*F{r},2),"")',
            # a forgotten quarter is worth the credit, rounded down to the dollar, as Hubris prints it
            13: f'=IF(K{r}="No credit",ROUNDDOWN(ROUND(L{r},4),0),"")',
        }
        for j, v in f.items():
            c = q.cell(row=r, column=j, value=v)
            c.fill = panel
            if j in (3, 7):
                c.number_format = "yyyy-mm-dd"
            elif j in (4, 5, 8, 9, 12):
                c.number_format = "#,##0.00"
            elif j == 6:
                c.number_format = "0.0%"
            elif j in (10, 13):
                c.number_format = "#,##0"
    q.freeze_panes = f"C{hr + 1}"

    # ------------------------------------------------------------ Tiers ----
    t = wb.create_sheet("Tiers")
    head(t, "Your suppliers' rebate tiers", [
        "One row per supplier with a volume rebate: the name as on Bills, the tier a quarter, the rate it pays on the quarter's purchases, and the day it starts.",
        "The example row is Henderson Supply's, an invented distributor: the one tier its owner told Hubricon about. Delete it before you type your own.",
    ])
    heads(t, 5, ["Supplier", "Tier a quarter, $", "Rate", "From"], [26, 14, 9, 13])
    t.row_dimensions[5].height = 30
    for i in range(TROWS):
        r = 6 + i
        if i == 0:
            for j, v in enumerate([TIER["supplier"], TIER["threshold_cents"] / 100, TIER["rate"], date.fromisoformat(TIER["since"])], start=1):
                t.cell(row=r, column=j, value=v)
        t.cell(row=r, column=2).number_format = "#,##0"
        t.cell(row=r, column=3).number_format = "0.0%"
        t.cell(row=r, column=4).number_format = "yyyy-mm-dd"

    # ------------------------------------------------------------ Bills ----
    b = wb.create_sheet("Bills")
    head(b, "Your supplier bills", [
        "One row per bill line: the bill's number, its date, the supplier, the product and the amount. A credit (a rebate, a return) is a line below zero. Paste your own over the example rows.",
        "The example rows are Henderson Supply's, an invented distributor: every supplier bill line in its file. Delete them before you paste.",
    ])
    heads(b, 5, ["Bill", "Date", "Supplier", "Product code", "Product", "Qty", "Unit cost, $", "Amount, $"], [11, 12, 24, 11, 30, 7, 11, 12])
    b.row_dimensions[5].height = 30
    for i, row in enumerate(lines):
        r = 6 + i
        for j, v in enumerate(row, start=1):
            b.cell(row=r, column=j, value=v)
        b.cell(row=r, column=2).number_format = "yyyy-mm-dd"
        for j in (7, 8):
            b.cell(row=r, column=j).number_format = "#,##0.00"
    b.freeze_panes = "A6"

    from openpyxl.workbook.properties import CalcProperties
    wb.calculation = CalcProperties(fullCalcOnLoad=True)
    wb.active = 0
    wb.properties.creator = "Hubricon"
    wb.properties.title = "The Forgotten Rebate: worksheet"
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def recalc(path: Path) -> list[dict]:
    """Every example quarter row, as Excel would show it."""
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

    out = []
    for i, (sup, start) in enumerate(example_quarters()):
        r = 10 + i
        row = {"supplier": sup, "starts": start.isoformat()}
        row.update({kk: val("Quarters", f"{get_column_letter(3 + n)}{r}") for n, kk in enumerate(COLS)})
        out.append(row)
    return out


def verify(got: list[dict]) -> list[str]:
    """The sheet against Hubris's own reading of the same bills (data/learn-forgotten-rebate.json)."""
    bad = []

    def num(v):
        """A cell's number, or None when the sheet shows text or a blank, which then reads as a mismatch."""
        try:
            return float(v)
        except (TypeError, ValueError):
            return None

    def cents(v):
        return None if num(v) is None else round(num(v) * 100)

    tiered = [g for g in got if g["supplier"] == TIER["supplier"]]
    for g, q in zip(tiered, data["quarters"]):
        who = f"{q['name']}"
        checks = [("bought", cents(g["bought"]), q["spent_cents"]), ("state", g["state"], STATE[q["state"]]),
                  ("tier", cents(g["tier"]), TIER["threshold_cents"])]
        if q["state"] in ("credited", "unclaimed"):
            checks += [("the tier owes", cents(g["owed"]), q["owed_cents"]), ("past the tier", cents(g["past"]), q["past_tier_cents"])]
        checks += [("credit that came", cents(g["credit"]), q["credit"]["cents"] if q["credit"] else 0)]
        if q["find"]:
            checks += [("worth", cents(g["worth"]), q["find"]["low_cents"])]
        elif g["worth"] != "":
            bad.append(f"{who}: worth {g['worth']!r} on the sheet, no find by Hubris")
        for what, sheet, hubris in checks:
            if sheet != hubris:
                bad.append(f"{who}: {what} is {sheet!r} on the sheet, {hubris!r} by Hubris")
    if len(tiered) != len(data["quarters"]):
        bad.append("the sheet's tier quarters are not the course's")
    for s in data["suppliers"]:
        if s["tier"]:
            continue
        g = next((x for x in got if x["supplier"] == s["name"]), None)
        if g is None or cents(g["bought"]) != s["spent_cents"] or g["state"] != "No tier told":
            bad.append(f"{s['name']}: {g!r} on the sheet, {s['spent_cents'] / 100} bought and no tier by the course")
    return bad


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def sha_text(p: Path) -> str:
    """A text file's hash with its line endings as git stores them, so a Windows checkout and CI agree."""
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        trial = Path(tmp) / "forgotten-rebate.xlsx"
        build(trial)
        got = recalc(trial)
    bad = verify(got)
    for line in bad:
        print("MISMATCH", line)
    if bad:
        for row in got:
            print(row)
        sys.exit(1)
    build(OUT)
    # written as bytes, so the stamp has the same line endings on every machine
    STAMP.write_bytes((json.dumps({
        "file": "learn/files/hubricon-forgotten-rebate.xlsx",
        "file_sha256": sha(OUT),
        "generator_sha256": sha_text(Path(__file__)),
        "data_sha256": sha_text(DATA),
        "fixtures_sha256": {name: sha_text(FIX / data["file"][name]) for name in ("bills", "setup")},
        "rules": R,
        "tier": TIER,
        "checked": got,
    }, indent=2, ensure_ascii=False, default=str) + "\n").encode("utf-8"))
    for row in got:
        print(row)
    print(OUT)
