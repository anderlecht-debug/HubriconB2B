"""The Account Rhythm's worksheet: learn/files/hubricon-account-rhythm.xlsx.

Two sheets, the course's "do it tonight" lesson in a file a reader keeps:
  Orders    one row per order (an invoice is an order): the account, the date, the total. The days
            since the account's last order is worked out for every row, in any row order.
  Accounts  per account: its usual gap and usual order, how quiet it is, the day it turns late and the
            day it is lost, its last three orders against the nine before, its state, and what the
            slipping and lost ones are worth a year, as an estimate with its assumption.

The rules are Hubris's own (lib/rules.js), each in a shaded cell at the top of Accounts. The example rows
are Henderson Supply's, an invented distributor (data/learn-account-rhythm.json), and say so. Formulas
work in Excel 2010 or later and in Google Sheets.

    uv run --no-project --with openpyxl --with formulas python scripts/learn/account_rhythm_template.py

Builds the file, recalculates it with the `formulas` package (no Excel needed), checks every account's
gap, quiet days, state and worth against what Hubris's own code worked out on the same orders, and
writes scripts/learn/account-rhythm.stamp.json. scripts/learn/account-rhythm.test.mjs fails when the
file, this script, the rules or the example have moved since.
"""
from __future__ import annotations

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
OUT = ROOT / "learn" / "files" / "hubricon-account-rhythm.xlsx"
DATA = ROOT / "data" / "learn-account-rhythm.json"
STAMP = ROOT / "scripts" / "learn" / "account-rhythm.stamp.json"
INK, INK3, BLUE, PANEL, RULE = "0A0E17", "636B7A", "0B5FFF", "F5F6F8", "E4E7EC"
FONT = "Inter"
ROWS = 1000  # order rows the formulas cover
ACCOUNTS = 40  # account rows on Accounts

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


def head(ws, title, lines):
    ws["A1"] = title
    ws["A1"].font = h1
    for i, t in enumerate(lines):
        ws.cell(row=2 + i, column=1, value=t).font = note
    ws.sheet_view.showGridLines = False


def build(path: Path) -> None:
    wb = Workbook()

    # ------------------------------------------------------------ Orders ----
    o = wb.active
    o.title = "Orders"
    head(o, "Your orders", [
        "One row per order: an invoice is an order. Paste your own over the example rows, in any order.",
        "The example rows are four accounts of Henderson Supply, an invented distributor. Delete them before you paste.",
    ])
    cols = ["Account", "Order date", "Order total, $", "Days since its last order"]
    for j, c in enumerate(cols, start=1):
        cell = o.cell(row=5, column=j, value=c.upper())
        cell.font = k
        cell.border = under
    for j, w in enumerate([30, 14, 16, 26], start=1):
        o.column_dimensions[chr(64 + j)].width = w
    last = 6 + ROWS - 1
    A, B, C, D = (f"Orders!${c}$6:${c}${last}" for c in "ABCD")
    oa, ob = f"$A$6:$A${last}", f"$B$6:$B${last}"
    ex = data["example_orders"]
    if len(ex) > ROWS:
        raise SystemExit(f"{len(ex)} example orders do not fit {ROWS} rows")
    for i in range(ROWS):
        r = 6 + i
        if i < len(ex):
            o.cell(row=r, column=1, value=ex[i]["account"])
            o.cell(row=r, column=2, value=date.fromisoformat(ex[i]["when"]))
            o.cell(row=r, column=3, value=ex[i]["cents"] / 100)
        o.cell(row=r, column=2).number_format = "yyyy-mm-dd"
        o.cell(row=r, column=3).number_format = "#,##0.00"
        # the gap to the same account's order before this one, whatever order the rows are in
        # MAX(IF()) as an array formula rather than MAXIFS, which older Excel lacks
        o[f"D{r}"] = ArrayFormula(f"D{r}", f'=IF(OR(A{r}="",B{r}=""),"",IF(COUNTIFS({oa},A{r},{ob},"<"&B{r})=0,"",B{r}-MAX(IF(({oa}=A{r})*({ob}<B{r}),{ob}))))')
        o.cell(row=r, column=4).number_format = "0"
        for j in range(1, 5):
            o.cell(row=r, column=j).font = body
            o.cell(row=r, column=j).border = hair
    o.freeze_panes = "A6"

    # ---------------------------------------------------------- Accounts ----
    a = wb.create_sheet("Accounts")
    head(a, "Your accounts, read by their own rhythm", [
        "Type each account's name exactly as it appears on Orders. Everything else fills in.",
        "An account's usual gap is the middle of the gaps between its orders. Each state below is Hubricon's rule, in the shaded cells.",
    ])
    rules = [
        ("Your file's last day", "=MAX(Orders!$B$6:$B$%d)" % last, "yyyy-mm-dd", "Quiet days count to here. Type a date to override"),
        ("Late after this many usual gaps", R["late_times_gap"], "0.0", "Lesson 2"),
        ("…if it ordered at least this often in the last year", R["late_min_orders"], "0", "Lesson 2"),
        ("Slipping when its last 3 orders average under", R["less_under"], "0%", "of the 9 before them. Lesson 3"),
        ("Lost after this many usual gaps", R["lost_times_gap"], "0", "Lesson 4"),
        ("…and at least this many days", R["lost_min_days"], "0", "Lesson 4"),
        ("A slipping account is worth, a year, from", R["worth_slipping"][0], "0%", "to the next cell, of its last year. Lesson 6"),
        ("…to", R["worth_slipping"][1], "0%", ""),
        ("A lost account is worth, a year, from", R["worth_lost"][0], "0%", "to the next cell, of its last year before it went quiet. Lesson 6"),
        ("…to", R["worth_lost"][1], "0%", ""),
    ]
    for i, (label, v, fmt, hint) in enumerate(rules):
        r = 5 + i
        a.cell(row=r, column=1, value=label).font = body
        c = a.cell(row=r, column=2, value=v)
        c.font = bold
        c.fill = panel
        c.number_format = fmt
        a.cell(row=r, column=3, value=hint).font = note
        for j in (1, 2, 3):
            a.cell(row=r, column=j).border = hair
    END, LATE, MINY, UNDER, LOSTX, LOSTD, SLO, SHI, LLO, LHI = (f"$B${5 + i}" for i in range(10))

    hr = 17
    cols = ["Account", "Orders", "In the last year", "Usual gap, days", "Usual order, $", "Last order", "Days quiet",
            "Late after, days", "Lost after, days", "Longest gap before", "Last 3, average $", "9 before, average $",
            "State", "Worth a year, from $", "to $"]
    for j, c in enumerate(cols, start=1):
        cell = a.cell(row=hr, column=j, value=c.upper())
        cell.font = k
        cell.border = under
        cell.alignment = Alignment(wrap_text=True, vertical="bottom")
    a.row_dimensions[hr].height = 30
    for j, w in enumerate([30, 9, 11, 11, 13, 13, 10, 11, 11, 12, 13, 13, 16, 13, 11], start=1):
        a.column_dimensions[chr(64 + j)].width = w
    names = list(dict.fromkeys(x["account"] for x in ex))
    for i in range(ACCOUNTS):
        r = hr + 1 + i
        n = names[i] if i < len(names) else None
        a.cell(row=r, column=1, value=n).font = bold
        a.cell(row=r, column=1).fill = panel
        mine = f"({A}=$A{r})"
        f = {
            2: f'=IF($A{r}="","",COUNTIFS({A},$A{r}))',
            3: f'=IF($A{r}="","",COUNTIFS({A},$A{r},{B},">"&({END}-365)))',
            4: ArrayFormula(f"D{r}", f'=IF(OR($A{r}="",B{r}<3),"",MEDIAN(IF({mine}*ISNUMBER({D}),{D})))'),
            # the middle of its last 12 orders: the orders on or after its 12th latest date
            5: ArrayFormula(f"E{r}", f'=IF(OR($A{r}="",B{r}=0),"",MEDIAN(IF({mine}*({B}>=LARGE(IF({mine},{B}),MIN(12,B{r}))),{C})))'),
            6: ArrayFormula(f"F{r}", f'=IF(OR($A{r}="",B{r}=0),"",MAX(IF({mine},{B})))'),
            7: f'=IF(F{r}="","",{END}-F{r})',
            8: f'=IF(D{r}="","",{LATE}*D{r})',
            9: f'=IF(D{r}="","",MAX({LOSTX}*D{r},{LOSTD}))',
            10: ArrayFormula(f"J{r}", f'=IF(D{r}="","",MAX(IF({mine}*ISNUMBER({D}),{D})))'),
            11: ArrayFormula(f"K{r}", f'=IF(OR($A{r}="",B{r}<3),"",AVERAGEIFS({C},{A},$A{r},{B},">="&LARGE(IF({mine},{B}),3)))'),
            12: ArrayFormula(f"L{r}", f'=IF(OR($A{r}="",B{r}<12),"",AVERAGEIFS({C},{A},$A{r},{B},">="&LARGE(IF({mine},{B}),12),{B},"<"&LARGE(IF({mine},{B}),3)))'),
            13: (f'=IF($A{r}="","",IF(D{r}="","Too few orders",IF(AND(G{r}>={LOSTX}*D{r},G{r}>={LOSTD},G{r}>J{r}),"Lost",'
                 f'IF(OR(AND(C{r}>={MINY},G{r}>{LATE}*D{r}),AND(L{r}<>"",K{r}<{UNDER}*L{r})),"Slipping","On its rhythm"))))'),
            # worth: a slipping account late on its gap, a share of its last year; one only ordering less, a share of
            # what it stopped buying a year; a lost one, a share of its year before it went quiet. Whole dollars, rounded down.
            14: (f'=IF(M{r}="Slipping",ROUNDDOWN(IF(AND(C{r}>={MINY},G{r}>{LATE}*D{r}),SUMIFS({C},{A},$A{r},{B},">"&({END}-365)),(L{r}-K{r})*365/D{r})*{SLO},0),'
                 f'IF(M{r}="Lost",ROUNDDOWN(SUMIFS({C},{A},$A{r},{B},">"&(F{r}-365))*{LLO},0),""))'),
            15: (f'=IF(M{r}="Slipping",ROUNDDOWN(IF(AND(C{r}>={MINY},G{r}>{LATE}*D{r}),SUMIFS({C},{A},$A{r},{B},">"&({END}-365)),(L{r}-K{r})*365/D{r})*{SHI},0),'
                 f'IF(M{r}="Lost",ROUNDDOWN(SUMIFS({C},{A},$A{r},{B},">"&(F{r}-365))*{LHI},0),""))'),
        }
        fmts = {2: "0", 3: "0", 4: "0", 5: "#,##0", 6: "yyyy-mm-dd", 7: "0", 8: "0", 9: "0", 10: "0", 11: "#,##0", 12: "#,##0", 14: "#,##0", 15: "#,##0"}
        for j, v in f.items():
            if isinstance(v, ArrayFormula):
                a[v.ref] = v
            else:
                a.cell(row=r, column=j, value=v)
            c = a.cell(row=r, column=j)
            c.number_format = fmts.get(j, "General")
            c.font = leak if j in (13, 14, 15) else body
        for j in range(1, 16):
            a.cell(row=r, column=j).border = hair
    a.freeze_panes = f"B{hr + 1}"
    foot = hr + ACCOUNTS + 2
    a.cell(row=foot, column=1, value="Worth is an estimate: the rule's share of the account's own last year, at the low and the high end. It is what is at stake, not what a call will bring back.").font = note

    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for c in row:
                if c.row != hr or ws.title != "Accounts":
                    c.alignment = Alignment(vertical="center", wrap_text=False)

    # openpyxl stores formulas without their values: Excel and Sheets work them out when the file opens
    from openpyxl.workbook.properties import CalcProperties
    wb.calculation = CalcProperties(fullCalcOnLoad=True)
    wb.properties.creator = "Hubricon"
    wb.properties.title = "The Account Rhythm: worksheet"
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def recalc(path: Path) -> dict:
    """Every value on Accounts for the example's four accounts, as Excel would show them."""
    import formulas

    xl = formulas.ExcelModel().loads(str(path)).finish()
    sol = xl.calculate()
    out = {}
    hr = 17
    want = {"B": "orders", "D": "gap", "G": "quiet", "K": "last3", "L": "before9", "M": "state", "N": "low", "O": "high"}
    names = list(dict.fromkeys(x["account"] for x in data["example_orders"]))
    for i, name in enumerate(names):
        r = hr + 1 + i
        row = {}
        for col, key in want.items():
            ref = next((v for kk, v in sol.items() if kk.upper().endswith(f"ACCOUNTS'!{col}{r}")), None)
            if ref is None:
                raise SystemExit(f"Accounts!{col}{r} did not calculate")
            val = ref.value[0][0] if hasattr(ref, "value") else ref
            row[key] = val.item() if hasattr(val, "item") else val
        out[name] = row
    return out


def verify(got: dict) -> list[str]:
    """The sheet against Hubris's own reading of the same orders (data/learn-account-rhythm.json)."""
    bad = []
    by = {data[k]["name"]: data[k] for k in ("joe", "acme", "blue", "marigold")}
    state = {"healthy": "On its rhythm", "won back": "On its rhythm", "slipping": "Slipping", "lost": "Lost"}
    for name, h in by.items():
        g = got[name]
        checks = [("orders", g["orders"], h["orders"]), ("gap", g["gap"], h["gap"]), ("quiet", g["quiet"], h["since"]),
                  ("state", g["state"], state[h["state"]]),
                  ("last3", round(float(g["last3"]) * 100), h["recent_avg_cents"])]
        if h["prior_avg_cents"] is not None:
            checks.append(("before9", round(float(g["before9"]) * 100), h["prior_avg_cents"]))
        if h["find"]:
            checks += [("low", round(float(g["low"]) * 100), h["find"]["low_cents"]), ("high", round(float(g["high"]) * 100), h["find"]["high_cents"])]
        else:
            checks.append(("no worth", g["low"], ""))
        for what, sheet, hubris in checks:
            if sheet != hubris:
                bad.append(f"{name}: {what} is {sheet!r} on the sheet, {hubris!r} by Hubris")
    return bad


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def sha_text(p: Path) -> str:
    """A text file's hash with its line endings as git stores them, so a Windows checkout and CI agree."""
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        trial = Path(tmp) / "account-rhythm.xlsx"
        build(trial)
        got = recalc(trial)
    bad = verify(got)
    for line in bad:
        print("MISMATCH", line)
    if bad:
        sys.exit(1)
    build(OUT)
    STAMP.write_text(json.dumps({
        "file": "learn/files/hubricon-account-rhythm.xlsx",
        "file_sha256": sha(OUT),
        "generator_sha256": sha_text(Path(__file__)),
        "data_sha256": sha_text(DATA),
        "rules": R,
        "checked": {name: {k: v for k, v in row.items()} for name, row in got.items()},
    }, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for name, row in got.items():
        print(name, row)
    print(OUT)
