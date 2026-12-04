"""The Slow Payer's worksheet: learn/files/hubricon-slow-payer.xlsx.

Two sheets, the course's "do it tonight" lesson in a file a reader keeps:
  Invoices  one row per invoice: its number, the account, the invoice date, the amount, the due date and the
            date it was paid; then its terms in days, the days it took to pay, whether it is among the
            account's six newest paid invoices, and, while it is open, the days it is past due on the file's
            last day.
  Accounts  per account: how many invoices and how many paid, the middle days to pay over its last six paid
            invoices against the middle of their terms, a year of its invoices, the money its lateness keeps
            waiting, whether it is a slow payer, what the wait costs a year as an estimate with its assumption,
            and its open invoices, the ones past due and what they come to.

The rule is Hubris's own (lib/firstrun.js, lib/rules.js), its numbers in shaded cells at the top of Accounts.
The example rows are Henderson Supply's, an invented distributor (scripts/fixtures/henderson/: every invoice of
the accounts the course follows, added up from its lines), and say so. Formulas work in Excel 2010 or later
and in Google Sheets: no MAXIFS, MINIFS, XLOOKUP, LET or FILTER; MEDIAN(IF()) as an array formula instead, and
COUNTIFS and SUMIFS rather than SUMPRODUCT over a comparison.

    uv run --no-project --with openpyxl --with formulas python scripts/learn/slow_payer_template.py

Builds the file, recalculates it with the `formulas` package (no Excel needed), checks every example account
against what Hubris's own code worked out on the same invoices (data/learn-slow-payer.json), and writes
scripts/learn/slow-payer.stamp.json. scripts/learn/slow-payer.test.mjs fails when the file, this script, the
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
OUT = ROOT / "learn" / "files" / "hubricon-slow-payer.xlsx"
DATA = ROOT / "data" / "learn-slow-payer.json"
STAMP = ROOT / "scripts" / "learn" / "slow-payer.stamp.json"
FIX = ROOT / "scripts" / "fixtures" / "henderson"
INK, INK3, BLUE, PANEL, RULE = "0A0E17", "636B7A", "0B5FFF", "F5F6F8", "E4E7EC"
FONT = "Inter"
ROWS = 1000   # invoices the formulas cover
ACCTS = 60    # account rows on Accounts

h1 = Font(name=FONT, size=16, bold=True, color=INK)
k = Font(name=FONT, size=9, bold=True, color=INK3)
body = Font(name=FONT, size=11, color=INK)
note = Font(name=FONT, size=10, color=INK3)
bold = Font(name=FONT, size=11, bold=True, color=INK)
panel = PatternFill("solid", fgColor=PANEL)
under = Border(bottom=Side(style="thin", color=INK))

data = json.loads(DATA.read_text(encoding="utf-8"))
R = data["rules"]
EX = data["example"]
OF = R["invoices"]
COLS = ["invoices", "paid", "to_pay", "terms", "past", "year", "waiting", "state", "low", "high", "open", "past_due", "past_due_amount"]


def example():
    """Every invoice of the example's accounts, added up from its lines, as the fixtures hold them."""
    names = set(EX["accounts"])
    by = {}
    with open(FIX / data["file"]["invoices"], newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["Customer"] not in names:
                continue
            no = r["Invoice No"]
            x = by.setdefault(no, [no, r["Customer"], date.fromisoformat(r["Invoice Date"]), 0,
                                   date.fromisoformat(r["Due Date"]) if r["Due Date"] else None,
                                   date.fromisoformat(r["Paid Date"]) if r["Paid Date"] else None])
            x[3] = round(x[3] + float(r["Line Amount"]), 2)
    return sorted(by.values(), key=lambda x: (x[2], x[0]))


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
    invoices = example()
    if len(invoices) > ROWS:
        raise SystemExit(f"{len(invoices)} invoices do not fit {ROWS} rows")
    wb = Workbook()
    last = 6 + ROWS - 1
    IA, IB, IC, ID, IE, IF_, IG, IH, II, IJ, IK, IL = (f"Invoices!${c}$6:${c}${last}" for c in "ABCDEFGHIJKL")

    # ---------------------------------------------------------- Accounts ----
    a = wb.active
    a.title = "Accounts"
    head(a, "Your slow payers", [
        "Type each account's name exactly as on Invoices. Everything else fills in.",
        "Each rule is Hubricon's, in the shaded cells. Worth is an estimate: " + R["assumption"] + ".",
    ])
    rules = [
        ("Terms when an invoice names no due date, days", R["default_terms"], "0", "Lesson 1"),
        ("A slow payer: past its terms by at least, days", R["days_past_terms"], "0", f"the middle of its last {OF} paid invoices. Lesson 3"),
        ("The wait costs you, a year, from", R["worth"][0], "0%", "to the next cell, of the money waiting. Lesson 5"),
        ("…to", R["worth"][1], "0%", ""),
        ("The file's last day", f"=MAX({IC})", "yyyy-mm-dd", "the newest invoice date on Invoices: the day the file is read to"),
    ]
    for i, (label, v, fmt, hint) in enumerate(rules):
        r = 5 + i
        a.cell(row=r, column=1, value=label).font = body
        c = a.cell(row=r, column=2, value=v)
        c.font = bold
        c.fill = panel
        c.number_format = fmt
        a.cell(row=r, column=3, value=hint).font = note
    TERMS, LINE, WLO, WHI, END = (f"Accounts!$B${5 + i}" for i in range(5))

    # ---------------------------------------------------------- Invoices ----
    iv = wb.create_sheet("Invoices")
    head(iv, "Your invoices", [
        "One row per invoice: its number, the account, the invoice date, the amount, the due date and the date it was paid (blank while it is open). Paste your own over the example rows; the shaded columns fill in.",
        "The example rows are Henderson Supply's, an invented distributor: every invoice of the accounts the course follows. Delete them before you paste.",
    ])
    heads(iv, 5, ["Invoice", "Account", "Invoice date", "Amount, $", "Due date", "Paid date", "Terms, days", "Days to pay",
                  "Paid", "Newest paid, 1 is the latest", "In the last year", "Days past due, if open"], [11, 26, 13, 12, 13, 13, 9, 9, 7, 11, 9, 11])
    iv.row_dimensions[5].height = 42
    for i in range(ROWS):
        r = 6 + i
        if i < len(invoices):
            for j, v in enumerate(invoices[i], start=1):
                if v is not None:
                    iv.cell(row=r, column=j, value=v)
        # its terms: the due date less the invoice date, or the default when it names none (lib/firstrun.js)
        iv[f"G{r}"] = f'=IF($B{r}="","",IF($E{r}="",{TERMS},$E{r}-$C{r}))'
        iv[f"H{r}"] = f'=IF(OR($B{r}="",$F{r}=""),"",$F{r}-$C{r})'
        iv[f"I{r}"] = f'=IF($B{r}="","",IF($F{r}="",0,1))'
        # among the account's paid invoices, how many are as new or newer: 1 to 6 are the ones the rule reads
        iv[f"J{r}"] = f'=IF(I{r}<>1,999,COUNTIFS({IB},$B{r},{II},1,{IC},">"&$C{r})+1)'
        # a year back from the file's last day, as Hubris counts it: fewer than 365 days before it
        iv[f"K{r}"] = f'=IF($B{r}="","",IF($C{r}>{END}-365,1,0))'
        iv[f"L{r}"] = f'=IF(I{r}<>0,"",MAX(0,{END}-($C{r}+G{r})))'
        for j in (3, 5, 6):
            iv.cell(row=r, column=j).number_format = "yyyy-mm-dd"
        iv.cell(row=r, column=4).number_format = "#,##0.00"
        for j in range(7, 13):
            iv.cell(row=r, column=j).fill = panel
    iv.freeze_panes = "A6"

    hr = 11
    heads(a, hr, ["Account", "Invoices", "Paid invoices", f"Days to pay, middle of the last {OF} paid", "Terms, days", "Days past terms",
                  "A year of invoices, $", "Money waiting, $", "State", "Worth a year, from $", "to $", "Open invoices", "Past due",
                  "Past due, $"], [28, 9, 9, 12, 9, 9, 13, 12, 16, 11, 10, 9, 9, 11])
    a.row_dimensions[hr].height = 54
    for i in range(ACCTS):
        r = hr + 1 + i
        name = EX["accounts"][i] if i < len(EX["accounts"]) else None
        cell = a.cell(row=r, column=1, value=name)
        cell.font = bold
        cell.fill = panel
        mine = f"({IB}=$A{r})*({IJ}<={OF})"
        f = {
            2: f'=IF($A{r}="","",COUNTIF({IB},$A{r}))',
            3: f'=IF($A{r}="","",SUMIFS({II},{IB},$A{r}))',
            # the middle of its last six paid invoices' days to pay, and of their terms (lib/firstrun.js)
            4: ArrayFormula(f"D{r}", f'=IF(OR($A{r}="",N(C{r})<{OF}),"",MEDIAN(IF({mine},{IH})))'),
            5: ArrayFormula(f"E{r}", f'=IF(D{r}="","",MEDIAN(IF({mine},{IG})))'),
            6: f'=IF(D{r}="","",D{r}-E{r})',
            7: f'=IF($A{r}="","",SUMIFS({ID},{IB},$A{r},{IK},1))',
            # a day of its invoices, times the days past its terms; an account inside its terms keeps none waiting
            8: f'=IF(F{r}="","",G{r}/365*MAX(0,F{r}))',
            9: f'=IF($A{r}="","",IF(D{r}="","Too few paid invoices",IF(F{r}>={LINE},"Slow payer","Pays near its terms")))',
            # rounded down to the dollar, as Hubris prints it
            10: f'=IF(I{r}<>"Slow payer","",ROUNDDOWN(ROUND(H{r}*{WLO},4),0))',
            11: f'=IF(I{r}<>"Slow payer","",ROUNDDOWN(ROUND(H{r}*{WHI},4),0))',
            12: f'=IF($A{r}="","",COUNTIFS({IB},$A{r},{II},0))',
            13: f'=IF($A{r}="","",COUNTIFS({IB},$A{r},{IL},">0"))',
            14: f'=IF($A{r}="","",SUMIFS({ID},{IB},$A{r},{IL},">0"))',
        }
        for j, v in f.items():
            c = a.cell(row=r, column=j, value=v)
            c.fill = panel
            if j in (7, 8, 14):
                c.number_format = "#,##0.00"
            elif j in (10, 11):
                c.number_format = "#,##0"
            elif j in (4, 5, 6):
                c.number_format = "0.0"
    a.freeze_panes = f"B{hr + 1}"

    from openpyxl.workbook.properties import CalcProperties
    wb.calculation = CalcProperties(fullCalcOnLoad=True)
    wb.active = 0
    wb.properties.creator = "Hubricon"
    wb.properties.title = "The Slow Payer: worksheet"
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

    out = {}
    for i, who in enumerate(EX["accounts"]):
        r = 12 + i
        out[who] = {kk: val("Accounts", f"{get_column_letter(2 + n)}{r}") for n, kk in enumerate(COLS)}
    return out


def verify(got: dict) -> list[str]:
    """The sheet against Hubris's own reading of the same invoices (data/learn-slow-payer.json)."""
    bad = []

    def num(v):
        """A cell's number, or None when the sheet shows text or a blank, which then reads as a mismatch."""
        try:
            return float(v)
        except (TypeError, ValueError):
            return None

    for acct in [data["account"], data["contrast"]]:
        g = got[acct["name"]]
        slow = acct["find"] is not None
        checks = [("invoices", num(g["invoices"]), acct["invoices"]), ("paid invoices", num(g["paid"]), acct["paid_invoices"]),
                  ("days to pay", num(g["to_pay"]), acct["to_pay"]), ("terms", num(g["terms"]), acct["terms"]),
                  ("days past terms", num(g["past"]), acct["past"]),
                  ("a year of invoices", None if num(g["year"]) is None else round(num(g["year"]) * 100), acct["year"]["cents"]),
                  ("state", g["state"], "Slow payer" if slow else "Pays near its terms"),
                  ("open invoices", num(g["open"]), len(acct["open"])), ("past due", num(g["past_due"]), len(acct["past_due"])),
                  ("past due, $", None if num(g["past_due_amount"]) is None else round(num(g["past_due_amount"]) * 100), acct["past_due_cents"])]
        for what, sheet, hubris in checks:
            if sheet != hubris:
                bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris!r} by Hubris")
        waiting = max(0, acct["tied_cents"])
        if num(g["waiting"]) is None or abs(num(g["waiting"]) * 100 - waiting) > 0.01:
            bad.append(f"{acct['name']}: money waiting is {g['waiting']!r} on the sheet, {waiting / 100!r} by Hubris")
        if slow:
            for what, sheet, hubris in (("worth from", g["low"], acct["find"]["low_cents"]), ("worth to", g["high"], acct["find"]["high_cents"])):
                if num(sheet) is None or round(num(sheet) * 100) != hubris:
                    bad.append(f"{acct['name']}: {what} is {sheet!r} on the sheet, {hubris / 100} by Hubris")
        elif g["low"] != "" or g["high"] != "":
            bad.append(f"{acct['name']}: worth {g['low']!r} to {g['high']!r} on the sheet, no find by Hubris")
    return bad


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def sha_text(p: Path) -> str:
    """A text file's hash with its line endings as git stores them, so a Windows checkout and CI agree."""
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        trial = Path(tmp) / "slow-payer.xlsx"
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
        "file": "learn/files/hubricon-slow-payer.xlsx",
        "file_sha256": sha(OUT),
        "generator_sha256": sha_text(Path(__file__)),
        "data_sha256": sha_text(DATA),
        "fixtures_sha256": {name: sha_text(FIX / data["file"][name]) for name in ("invoices", "setup")},
        "rules": R,
        "checked": got,
    }, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))
    for who, row in got.items():
        print(who, row)
    print(OUT)
