"""hubricon — operator CLI.

    hubricon clients
    hubricon golive       [<client>] [--dry]           charge each month whose results cleared the bar
    hubricon call         <client> <move.json> [--dry] seal one move the engineer made
    hubricon dispute      <client> --month YYYY-MM ... take a dollar the proof cannot defend off a month
    hubricon stripe-smoke                              every Stripe call billing makes, in TEST mode
    hubricon promises                                  which promises the machine can keep right now
    hubricon export       <client>                     everything we hold on a client, as one zip
    hubricon seal         [status|verify|sync]         the seal over every sealed move
    hubricon request      ...                          a deletion, access or correction request and its clock
    hubricon operator     [--send] [--dry-run]            the hourly pass: months, billing, proof, clocks, promises
    hubricon leads        [refill|status]              the reps' call list

<client> is a client uuid, uuid prefix, or contact email.
"""

import argparse
import json
import os
import re
import sys
from datetime import date, datetime, timedelta, timezone


from . import db as dbmod
from . import storage
from . import measurement
from . import meter
from . import value as valuemod
from .notify import email_configured, send_email

# One definition of where the client's desk lives, shared with the operator.
PORTAL_URL = os.environ.get("INTAKE_BASE_URL", "https://www.hubricon.com") + "/portal"

# The six canonical tables that carry a `channel`: a run reads only its own
# platform's rows out of them, so a brand selling on both never has its
# Amazon units added to its Shopify ones.
CHANNEL_TABLES = (
    "asin_traffic",
    "sku_economics",
    "ppc_search_terms",
    "ppc_spend",
    "inventory_levels",
    "settlement_transactions",
    "customer_orders",
)
# Amazon's bleed exports. They describe a warehouse holding a seller's units;
# a Shopify store has none, so a Shopify run loads nothing from them rather
# than reading Amazon rows into a Shopify picture.
AMAZON_ONLY_TABLES = ("fba_reimbursements", "fba_returns", "inventory_ledger", "inventory_health")
# The cost sheet is the client's own and belongs to the SKU, not a channel.
SHARED_TABLES = ("cogs_inputs",)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def cmd_clients(_args):
    from . import golive
    db = dbmod.connect()
    rows = (db.table("clients").select("id, company_name, contact_email, status, plan")
            .order("created_at").execute().data)
    if not rows:
        print("No clients yet — run `npm run new-client` first.")
        return
    for r in rows:
        # A card client whose card is saved and not yet charged says so (golive.py).
        waiting = f"  ({golive.WAITING_LABEL})" if golive.is_waiting(r) else ""
        print(f"{r['id'][:8]}  {r['status']:<9} {r['company_name'] or '—':<28} {r['contact_email'] or ''}{waiting}")


def _load_data(db, client_id: str, channel: str = "amazon") -> dict:
    """The canonical tables as one channel sees them. Every model reads this
    dict, so filtering here is what keeps a two-platform client's Amazon and
    Shopify numbers from being added together."""
    data = {t: dbmod.fetch_all(db, t, client_id, filters={"channel": channel}) for t in CHANNEL_TABLES}
    data.update({t: dbmod.fetch_all(db, t, client_id) for t in SHARED_TABLES})
    data.update({t: (dbmod.fetch_all(db, t, client_id) if channel == "amazon" else [])
                 for t in AMAZON_ONLY_TABLES})
    return data


def _load_experiments(db, run_id: str | None) -> list[dict]:
    return ((_load_outputs(db, run_id).get("price_experiments") or {}).get("rows") or []) if run_id else []


def _load_switchbacks(db, client_id: str) -> list[dict]:
    """Every ON/OFF ad test the client has planned, with its analysis when one
    has run. They live in model_outputs under `ad_switchback:<campaign>` on the
    run current when they were planned, so they outlive any single run."""
    rows = (db.table("model_outputs").select("model, payload").eq("client_id", client_id)
            .like("model", "ad_switchback:%").execute().data)
    return [r["payload"] for r in rows if r.get("payload")]


def _load_outputs(db, run_id: str | None) -> dict:
    if not run_id:
        return {}
    rows = db.table("model_outputs").select("model, payload").eq("run_id", run_id).execute().data
    return {r["model"]: r["payload"] for r in rows}


def _fetch_claims(db, client_id: str) -> list[dict]:
    return (db.table("recovery_claims").select("*").eq("client_id", client_id)
            .order("deadline").execute().data)


def _fetch_invoices(db, client_id: str) -> list[dict]:
    """What Stripe says we billed. Degrades to an empty list rather than
    failing a whole run when the invoices migration has not been applied yet —
    the ledger then reports its fee basis as 'assumed' and says so."""
    try:
        return (db.table("invoices").select("*").eq("client_id", client_id)
                .order("period_start").execute().data)
    except Exception as err:
        print(f"  invoices unavailable ({err}); fees fall back to the assumed basis")
        return []


def _measure_for_run(db, client: dict, run_id: str, channel: str, apply: bool = True) -> list[dict]:
    """Measure every approved directive against the client's own later exports.

    Runs on the same data the models just read, so a sweep's measurements land
    on the same run's value ledger. Returns the verdicts for the digest."""
    directives = (db.table("directives").select("*").eq("client_id", client["id"])
                  .eq("channel", channel).in_("status", list(measurement.MEASURABLE_STATUSES))
                  .is_("measured_at", "null").execute().data)
    if not directives:
        return []
    data = _load_data(db, client["id"], channel)
    margins = db.table("margin_results").select("*").eq("run_id", run_id).execute().data
    ads_rows = db.table("ad_efficiency_results").select("*").eq("run_id", run_id).execute().data
    claims = _fetch_claims(db, client["id"])

    verdicts = measurement.measure(directives, data, margins, ads_rows, claims,
                                   inv_econ=_load_outputs(db, run_id).get("invecon"),
                                   switchbacks=_load_switchbacks(db, client["id"]),
                                   experiments=_load_experiments(db, run_id))
    if not apply:
        return verdicts
    by_id = {d["id"]: d for d in directives}
    settled = []
    for v in verdicts:
        patch = measurement.to_patch(v, run_id)
        if patch is None:
            continue
        evidence = {**(by_id[v["directive_id"]].get("evidence") or {})}
        if v.get("evidence_after"):
            evidence["after"] = v["evidence_after"]
        patch["evidence"] = evidence
        db.table("directives").update(patch).eq("id", v["directive_id"]).execute()
        settled.append({**by_id[v["directive_id"]], **patch})
    if settled:
        # The Seal's second entry (seal.py): what was measured, chained after
        # what was called. Named status in the log; never fails the sweep.
        from . import seal
        res = seal.seal_measured(db, client["id"], settled)
        print(f"  seal: {res['status']}"
              + (f", {res['sealed']} measured entr{'y' if res['sealed'] == 1 else 'ies'}" if res["sealed"] else "")
              + (f" — {res['reason']}" if res.get("reason") else ""))
    return verdicts


def cmd_dispute(args):
    """docs/history/HUBRICON_SPEC.md, disputes: a dollar the client questions is settled by opening
    its record together; if the record does not settle it, it comes off the month,
    removed, not split. This takes it off: record_months.disputed_usd rises (the
    trigger allows nothing else, and never downward), the note is kept, and the
    operator's next pass judges the month again: a billed month the dispute takes
    under the fee is voided if unpaid and refunded if paid."""
    db = dbmod.connect()
    client = dbmod.resolve_client(db, args.client)
    name = client["company_name"] or client["contact_email"]
    rows = (db.table("record_months").select("*").eq("client_id", client["id"])
            .eq("month_index", args.month).eq("channel", args.channel).execute().data)
    if not rows:
        sys.exit(f"{name}: month {args.month} on {args.channel} has not been measured; nothing to dispute yet.")
    row = rows[0]
    room = float(row["attributed_usd"]) - float(row.get("disputed_usd") or 0)
    take = round(min(float(args.usd), max(0.0, room)), 2)
    if take <= 0:
        sys.exit(f"{name}: month {args.month} has nothing left on it to take off.")
    note = f"{date.today().isoformat()}: ${take:,.2f} removed — {args.note}"
    db.table("record_months").update({
        "disputed_usd": round(float(row.get("disputed_usd") or 0) + take, 2),
        "dispute_notes": ((row.get("dispute_notes") or "") + ("\n" if row.get("dispute_notes") else "") + note),
    }).eq("id", row["id"]).execute()
    after = round(room - take, 2)
    print(f"{name}: month {args.month} ({row['month_start']} → {row['month_end']}, {args.channel}) now stands at "
          f"${after:,.2f}; ${take:,.2f} came off. The operator's next pass judges it again.")


# Every table a client's export contains, each read by its client_id and
# nothing else. Ordered so the zip reads like the service does: what you sent
# us, what we computed, what we decided, what it earned, what we billed and
# wrote to you, and the Seal over all of it. record_months is what every invoice
# was judged against; results, the verified dollars; record_seals, the chain's
# rows (record-seal.json beside them is the same chain in the verifier's form).
EXPORT_TABLES = (
    "uploads", "sku_economics", "asin_traffic", "ppc_search_terms", "ppc_spend",
    "inventory_levels", "settlement_transactions", "cogs_inputs",
    "fba_reimbursements", "fba_returns", "inventory_ledger", "inventory_health", "customer_orders",
    "margin_results", "elasticity_results", "inventory_sim_results", "ad_efficiency_results",
    "cash_horizon_results", "recovery_claims", "model_runs", "model_outputs", "chart_packs",
    "directives", "price_tests", "alerts", "briefings", "plans", "initiatives",
    "record_months", "results",
    "invoices", "recovery_invoices", "mandates", "consents", "client_emails",
    "record_seals", "weekly_notes",
)

# What a client's export may hold of a table that also keeps the founder's
# drafts: a Profit Brief only once published (a row with no status predates the
# approval gate and was published), a weekly note only once sent. Drafts and
# discarded notes are the founder's working papers, not something we told them.
EXPORT_ROW_FILTERS = {
    "briefings": lambda r: (r.get("status") or "published") == "published",
    "weekly_notes": lambda r: r.get("status") == "sent",
}
# Tables a migration may not have created yet (20261001000004): absent, the
# export leaves them out without a line, rather than print a database error.
EXPORT_OPTIONAL_TABLES = ("weekly_notes",)

# Beside record-seal.json and verify-record.mjs in every export: how to run the
# check, in words a client's accountant can follow, and what it does not prove.
VERIFY_INSTRUCTIONS = """How to check your Profit Record yourself

Every move on your Profit Record is sealed. Before the email that announced a
move was sent, its promise (what we would do, the dollars we expected, and a
fingerprint of the evidence behind it) was hashed and chained onto your Record.
When the move was measured, the result was chained after the promise it
answers. record-seal.json holds every one of those entries, and
verify-record.mjs recomputes all of them. It needs Node.js (version 18 or
later) and nothing else: no account, no network, no Hubricon.

1. Keep this export zipped, or unzip it; either works.
2. In a terminal, in the folder that holds the files, run

       node verify-record.mjs record-seal.json

   or point it at the zip itself:

       node verify-record.mjs <this export>.zip

3. It prints "OK" when every entry matches its seal, the chain is unbroken and
   every measurement answers its promise. Otherwise it prints "BROKEN" and
   names the first entry that does not check out.

Make the check stronger with something only you hold. Every email that
announced a move printed its seal, the first twelve characters, beside the
expected dollars. Give it any of them:

       node verify-record.mjs record-seal.json --seal 3f9a1c0b2e7d

Your inbox dated that seal, so a Record rewritten after that email cannot
contain it.

What this does not prove: whoever holds the database could rewrite the whole
chain consistently, and the file alone cannot show that. The seals in your
inbox, and any earlier export you kept, can: a rewritten Record no longer
contains them.

Exit codes: 0 intact (or nothing sealed yet), 1 broken, 2 the file could not
be read.
"""


def _rows_to_csv(rows: list[dict]) -> str:
    import csv
    import io

    if not rows:
        return ""
    cols = sorted({k for r in rows for k in r})
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=cols, extrasaction="ignore")
    w.writeheader()
    for r in rows:
        w.writerow({c: (json.dumps(r[c], default=str) if isinstance(r.get(c), (dict, list)) else r.get(c))
                    for c in cols})
    return buf.getvalue()


def export_filename(client: dict, today: date | None = None) -> str:
    name = client.get("company_name") or client.get("contact_email") or "client"
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "client"
    return f"{slug}-hubricon-export-{(today or date.today()).isoformat()}.zip"


def build_export(db, client_id: str, files: bool = True) -> bytes:
    """Everything we hold on one client, as the bytes of one zip.

    Pure in the sense that matters: it reads (only this client's rows, by
    client_id), writes nothing, sends nothing. `hubricon export` writes the
    bytes to disk; the operator stores them privately and emails a link
    (operator.Pass.data_requests, terms §11: within one working day).

    Raw uploads included: the promise says "raw files, tables, results and your
    whole Profit Record", not a summary. MANIFEST.txt says what is in the zip,
    and what could not be read, line by line."""
    import io
    import zipfile
    from pathlib import Path

    from . import monthly, seal

    client = (db.table("clients").select("*").eq("id", client_id).execute().data or [None])[0]
    if client is None:
        raise ValueError(f"no client {client_id}")
    name = client.get("company_name") or client.get("contact_email")
    manifest = [f"Hubricon export — {name}", f"Generated {datetime.now(timezone.utc).isoformat()}", ""]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for table in EXPORT_TABLES:
            try:
                rows = dbmod.fetch_all(db, table, client_id)
            except Exception as err:
                if table not in EXPORT_OPTIONAL_TABLES:
                    manifest.append(f"  {table}: unavailable ({str(err)[:80]})")
                continue
            keep = EXPORT_ROW_FILTERS.get(table)
            if keep:
                rows = [r for r in rows if keep(r)]
            if not rows:
                manifest.append(f"  {table}: empty")
                continue
            z.writestr(f"tables/{table}.csv", _rows_to_csv(rows))
            manifest.append(f"  tables/{table}.csv — {len(rows)} row(s)")

        # The Profit Record, as its own file, because it is the thing most often asked for.
        directives = db.table("directives").select("*").eq("client_id", client_id).execute().data
        record = valuemod.compute(client, directives, _fetch_claims(db, client_id), _fetch_invoices(db, client_id))
        z.writestr("profit-record.json", json.dumps(record, indent=2, default=str))
        try:
            months = db.table("record_months").select("*").eq("client_id", client_id).execute().data or []
        except Exception:
            months = []
        if months:
            figure = (f"${sum(monthly.standing(r) for r in months):,.0f} proven on your Profit Record since "
                      f"day one")
        else:
            figure = f"${float(record['value_total']):,.0f} measured so far"
        manifest.append(f"  profit-record.json — {figure}, against ${float(record['fees_paid']):,.0f} in fees "
                        f"[{record['fees_basis']}]")

        # The Seal: every entry's canonical document, leaf and heads, the
        # verifier beside them, and how to run it, so anyone can check the
        # Record offline.
        manifest += seal.write_export(z, db, client_id,
                                      Path(__file__).resolve().parents[3] / "scripts" / "verify-record.mjs")
        z.writestr("HOW-TO-VERIFY.txt", VERIFY_INSTRUCTIONS)
        manifest.append("  HOW-TO-VERIFY.txt — how to check your Profit Record yourself, and what that proves")

        if files:
            uploads = db.table("uploads").select("*").eq("client_id", client_id).execute().data
            written = 0
            for u in uploads:
                if not u.get("storage_path") or u["storage_path"] == "pending":
                    continue
                try:
                    blob = storage.download(db, u["storage_path"])
                except Exception as err:
                    manifest.append(f"  raw/{u.get('original_filename')}: unavailable ({str(err)[:60]})")
                    continue
                z.writestr(f"raw/{u['id'][:8]}-{u.get('original_filename') or 'upload.csv'}", blob)
                written += 1
            manifest.append(f"  raw/ — {written} uploaded file(s) exactly as you sent them")

        briefings = [b for b in db.table("briefings").select("*").eq("client_id", client_id).execute().data
                     if EXPORT_ROW_FILTERS["briefings"](b)]
        for path_field, label in (("report_path", "reports"), ("video_path", "videos")):
            for b in briefings:
                target = b.get(path_field)
                if not target:
                    continue
                try:
                    z.writestr(f"{label}/{target.rsplit('/', 1)[-1]}", storage.download(db, target))
                except Exception as err:
                    manifest.append(f"  {label}/{target.rsplit('/', 1)[-1]}: unavailable ({str(err)[:60]})")

        z.writestr("MANIFEST.txt", "\n".join(manifest) + "\n")
    return buf.getvalue()


def cmd_export(args):
    """Everything we hold on a client, as one zip, written here.

    The client's own "Request your export" is fulfilled by the operator
    (stored privately, a seven-day link emailed); this is the same zip by hand.
    "Your data and your Profit Record export free, any time": terms §11,
    privacy §6, the Hubricon footer."""
    import io
    import zipfile
    from pathlib import Path

    db = dbmod.connect()
    client = dbmod.resolve_client(db, args.client)
    out = Path(args.out or export_filename(client))
    blob = build_export(db, client["id"], files=not args.no_files)
    out.write_bytes(blob)
    print(zipfile.ZipFile(io.BytesIO(blob)).read("MANIFEST.txt").decode().rstrip())
    print(f"\nWrote {out} ({len(blob) / 1_000_000:.1f} MB). It is theirs, free, any time.")


def cmd_seal(args):
    """The Seal (seal.py): `status`, `verify <client>` or `verify --global`
    (exit 1 at the first broken entry), and `sync` to seal, labelled late,
    whatever was issued or measured before the table existed."""
    from . import seal
    sys.exit(seal.run_cli(dbmod.connect(), args, dbmod.resolve_client))


def cmd_request(args):
    """Track a deletion, access or correction request against its promised clock.

    privacy.html makes four dated commitments — deletion within 30 days, breach
    notice within 72 hours, a DSAR answer within 7 days, and 14 days' notice of
    a terms change — with no code behind any of them. A promise with a deadline
    and no timer is a promise kept by luck."""
    db = dbmod.connect()
    if args.action == "open":
        client = dbmod.resolve_client(db, args.client) if args.client else None
        row = db.table("data_requests").insert({
            "client_id": client["id"] if client else None,
            "requester_email": args.email or (client or {}).get("contact_email"),
            "kind": args.kind, "note": args.note,
            "due_at": (datetime.now(timezone.utc)
                       + timedelta(days=DATA_REQUEST_DAYS[args.kind])).isoformat(),
        }).execute().data[0]
        print(f"{args.kind} request {row['id'][:8]} opened — due {str(row['due_at'])[:10]} "
              f"({DATA_REQUEST_DAYS[args.kind]} days, per the privacy policy).")
        return

    if args.action == "close":
        rows = [r for r in db.table("data_requests").select("*").is_("closed_at", "null").execute().data
                if r["id"].startswith(args.id.lower())]
        if len(rows) != 1:
            sys.exit(f"Prefix {args.id!r} matched {len(rows)} open request(s) — need exactly 1.")
        db.table("data_requests").update({"closed_at": _now(), "outcome": args.outcome}).eq(
            "id", rows[0]["id"]).execute()
        print(f"Closed {rows[0]['id'][:8]}.")
        return

    open_rows = db.table("data_requests").select("*").is_("closed_at", "null").order("due_at").execute().data
    if not open_rows:
        print("No open data requests.")
        return
    now = datetime.now(timezone.utc)
    for r in open_rows:
        due = datetime.fromisoformat(str(r["due_at"]))
        left = (due - now).days
        flag = "OVERDUE" if left < 0 else f"{left}d left"
        print(f"  {r['id'][:8]}  {r['kind']:<12} {r.get('requester_email') or '—':<32} {flag}")


# privacy.html's four dated commitments, in one place so a policy edit is a
# constant change rather than a hunt.
DATA_REQUEST_DAYS = {
    "deletion": 30,       # privacy.html §6: "deletion on request, within thirty days"
    # §7: "it lands with the founder, and you get an answer within seven days".
    # A data-subject request opened by hand answers in seven. The client's own
    # "Request your export" button in Hubricon writes the same kind with a
    # tighter clock — one working day, terms §11 — because that export is the
    # hedge the site sells against a one-person shop. Each row carries its own
    # due date, and the promise audit reads the row, so the two never collide.
    "access": 7,
    "correction": 7,
    "breach_notice": 3,   # §5: "within seventy-two hours of confirming it"
    "terms_notice": 14,   # terms.html §14: "clients get fourteen days' notice by email"
}


# Billing letters carry no Profit Record footer. Each is about one month's own
# number (or, at the exit, each billed month's), and a since-day-one figure
# under it is a second number in the same letter: it moves with every other
# month and every dispute, so it can differ from the figure the letter is
# about, and the reader is left to reconcile them. No footer cannot disagree.
# Any new billing kind is caught by its name as well as by this list.
BILLING_LETTERS = frozenset({"billing_started", "month_cleared", "month_unbilled", "exit_true_up",
                             "recovery_invoice", "referral_credit"})
RECORD_FOOTER_EXEMPT = BILLING_LETTERS


def _carries_record_footer(kind: str) -> bool:
    return (kind not in RECORD_FOOTER_EXEMPT
            and not kind.startswith(("month_", "billing_", "exit_", "guarantee_", "recovery_"))
            and "invoice" not in kind and "refund" not in kind)


@meter.metered("email", timed=False)
def _send_client_email(db, client: dict, kind: str, ref_id: str, subject: str,
                       blocks: list[dict], send: bool, proven: dict | None = None,
                       footer: str | None = None, rendered: tuple | None = None) -> bool:
    """Send a recurring client email exactly once.

    client_touches keys on (client_id, kind) and so can only fire a kind once
    per client for all time; recurring mail is logged in client_emails against
    the thing it is about.

    Every non-billing letter closes on the Profit Record footer, made from the
    one figure (value.proven_since_day_one): pass `proven` when the letter
    states it too, or `footer` when the line was drafted with the letter and
    approved with it. `rendered` is a letter already set, text and html, sent
    exactly as it is (the approved Monday note carries its own footer)."""
    if not send or not email_configured() or not client.get("contact_email"):
        return False
    try:
        already = (db.table("client_emails").select("id").eq("client_id", client["id"])
                   .eq("kind", kind).eq("ref_id", str(ref_id)).limit(1).execute().data)
        if already:
            return False
    except Exception:
        pass    # log table missing (migration not applied): better to send than to go silent
    from .notify import letter
    if rendered is None and _carries_record_footer(kind):
        # The footer never blocks a send.
        try:
            if footer is None:
                directives = db.table("directives").select("*").eq("client_id", client["id"]).execute().data
                ledger = valuemod.compute(client, directives, _fetch_claims(db, client["id"]),
                                          _fetch_invoices(db, client["id"]))
                footer = valuemod.record_footer(db, client, proven, ledger)
            if footer:
                blocks = list(blocks) + [{"p": footer}]
        except Exception as err:
            print(f"  Profit Record footer skipped ({err})")
    if rendered is not None:
        text, html = rendered
    else:
        text, html = letter(client.get("contact_name"), blocks)
    ok = send_email(client["contact_email"], subject, text, html=html,
                    sender=os.environ.get("EMAIL_FROM", "Hagen Simmons <hagen.simmons@hubricon.com>"),
                    reply_to=os.environ.get("EMAIL_REPLY_TO",
                                            os.environ.get("EMAIL_FROM", "hagen.simmons@hubricon.com")))
    if ok:
        try:
            db.table("client_emails").insert({
                "client_id": client["id"], "kind": kind, "ref_id": str(ref_id), "subject": subject,
            }).execute()
        except Exception as err:
            print(f"  email log write failed ({err}) — the mail went out")
    return ok


def cmd_call(args):
    """The referee's delivery path (referee.py): one move, from a JSON file,
    written on the client's Record, sealed, emailed to them and marked
    delivered. For a card client on the plan it then asks for the month
    charges, which charge a month only once its calls have proven $1,000:
    delivering a call charges nothing, and "not proven yet" is a delivery done,
    not a failure. `--dry` checks the file
    and prints the email, writing nothing. Run again with the same file to
    resume."""
    from . import referee
    db = dbmod.connect()
    found = dbmod.resolve_client(db, args.client)
    client = (db.table("clients").select("*").eq("id", found["id"]).execute().data or [found])[0]
    try:
        move = referee.read_move(args.file)
    except referee.MoveError as err:
        sys.exit("The move file cannot be sealed. Nothing was written:\n" + "\n".join(f"  - {p}" for p in err.problems))
    res = referee.deliver(db, client, move, dry=args.dry)
    if res["status"] == "dry":
        from .notify import letter
        text, _ = letter(client.get("contact_name"), res["blocks"])
        print(f"Subject: {res['subject']}\n\n{text}\n")
    print(res["detail"])
    if res["status"] not in ("delivered", "already_delivered", "dry"):
        sys.exit(1)
    gl = (res.get("golive") or {}).get("status")
    if gl and gl not in ("charged", "free", "open", "already_live", "not_waiting"):
        sys.exit(1)


GOLIVE_HELP = (
    "Card plan: the first $1,000 was paid at signing and is kept. Charge $1,000 for every month after it whose "
    "calls have proven $1,000 on the client's own files, once, on the card saved at checkout; mark free a month not "
    "proven by day 75 after it began; leave an open month alone, saying how much it has proven so far. The "
    "operator's hourly pass asks the same each pass. This command charges on the day it is run, which can be later "
    "than the day the month reached $1,000: the event keeps charged_on, proven_on and days_after_proven, and the "
    "line printed names both days."
)


def cmd_golive(args):
    """The card plan's month charges (golive.py): the first $1,000 was paid at
    signing and is kept; every month after it whose calls have proven $1,000 on
    the client's own files is charged $1,000 now on the card saved at checkout,
    once; a month not proven by day 75 after it began is marked free; a month
    still open waits, and this says how much it has proven so far. Delivering a
    call charges nothing.

    It refuses, charging nothing, unless the client is on the card plan and the
    saved card is still there. When it charges: on the day it is run, which can
    be later than the day the month's total reached $1,000; the event records
    the charge day, the day of proof and the days between, and the line printed
    here says both."""
    from . import billing, golive
    db = dbmod.connect()
    found = dbmod.resolve_client(db, args.client)
    client = (db.table("clients").select("*").eq("id", found["id"]).execute().data or [found])[0]
    if not args.dry and not billing.stripe_configured():
        sys.exit("STRIPE_SECRET_KEY is not set, so Stripe cannot be asked. Nothing was charged.")
    res = golive.go_live(db, client, dry=args.dry, via="cli")
    print(res["detail"])
    if res["status"] not in ("charged", "free", "open", "already_live", "dry"):
        sys.exit(1)


def cmd_stripe_smoke(args):
    """Every Stripe call the billing path makes, against a TEST-mode key.

    The test key sits beside the live one in .env as STRIPE_TEST_SECRET_KEY and
    stands in for STRIPE_SECRET_KEY in this process only."""
    from . import stripe_smoke
    if os.environ.get("STRIPE_TEST_SECRET_KEY"):
        os.environ["STRIPE_SECRET_KEY"] = os.environ["STRIPE_TEST_SECRET_KEY"]
    sys.exit(stripe_smoke.run(os.environ.get("STRIPE_SECRET_KEY", "")))


def cmd_operator(args):
    from . import operator

    operator.run(send=args.send, dry=args.dry_run, digest=args.digest)


def promise_rows(db, one_client: str | None = None) -> list[tuple]:
    """Which of the terms' promises the machine can keep right now.

    A job with a missing secret is a promise that fails quietly. Read-only.
    Shared by `hubricon promises` and the operator's daily digest, so a gap
    reaches the founder without anyone remembering to look. `one_client` is
    kept for the command line; every promise here is the same for every client."""
    from . import billing
    from . import seal as sealmod

    rows = []

    def add(promise, where, ok, detail):
        rows.append((promise, where, ok, detail))

    sealed = sealmod.table_status(db)
    add("Every row a list shows is written down and sealed the day it shows it", "terms, What counts",
        sealed["status"] == "ready",
        "each row is fingerprinted and chained; `hubricon seal verify`"
        if sealed["status"] == "ready" else sealed["reason"])

    stripe_ok = billing.stripe_configured() and bool(os.environ.get("STRIPE_CHECKOUT_PRICE_ID"))
    add("A month is charged only once its results show", "terms, The first payment and A month", stripe_ok,
        "the operator charges a month on the saved card once its proof clears it (golive.py), and marks it "
        "free once it is decided unproven" if stripe_ok
        else "STRIPE_SECRET_KEY / STRIPE_CHECKOUT_PRICE_ID missing: no month is charged. Every month is still "
             "measured. Nobody is billed.")

    # An export a client asks for is delivered within one working day.
    now_utc = datetime.now(timezone.utc)
    try:
        open_reqs = (db.table("data_requests").select("id, kind, due_at, opened_at, client_id")
                     .is_("closed_at", "null").execute().data) or []
        reqs_err = None
    except Exception as err:
        open_reqs, reqs_err = [], str(err)[:60]

    def _late(r) -> bool:
        return datetime.fromisoformat(str(r["due_at"]).replace("Z", "+00:00")) < now_utc

    auto, auto_why = storage.exports_ready(db)
    how = ("the operator builds each zip, stores it privately and emails the client a seven-day link" if auto
           else f"{auto_why}: until then each request waits for `hubricon export <client>` by hand")
    if reqs_err:
        add("Your export within one working day", "terms, Your data; privacy §6", False,
            f"data_requests unreadable: {reqs_err}")
    else:
        asked = [r for r in open_reqs if r.get("kind") == "access"]
        late = [r for r in asked if _late(r)]
        add("Your export within one working day", "terms, Your data; privacy §6", not late,
            (f"{len(late)} export request(s) PAST the one working day; " if late
             else f"{len(asked)} open, none late; " if asked else "no export waiting; ") + how)

    # The privacy policy's clocks. An exit's clock is not a privacy request.
    try:
        overdue = [r for r in open_reqs if r.get("kind") != "exit" and _late(r)]
        if reqs_err:
            raise RuntimeError(reqs_err)
        add("Deletion in 30d · DSAR in 7d · breach in 72h", "privacy §5–7", not overdue,
            "no open request is past its deadline" if not overdue
            else f"{len(overdue)} request(s) PAST the deadline the privacy policy states")
    except Exception as err:
        add("Deletion in 30d · DSAR in 7d · breach in 72h", "privacy §5–7", False,
            f"data_requests unreadable: {str(err)[:60]}")

    return rows


def cmd_promises(args):
    db = dbmod.connect()
    rows = promise_rows(db, args.client)
    width = max(len(r[0]) for r in rows)
    kept = sum(1 for r in rows if r[2])
    print(f"Promises the machine can keep right now: {kept}/{len(rows)}\n")
    for promise, where, ok, detail in rows:
        print(f"  {'OK  ' if ok else 'GAP '} {promise:<{width}}  {where}")
        print(f"  {'':<4} {'':<{width}}  {detail}")
    if kept < len(rows):
        print("\nA GAP is a promise on the site that nothing is currently keeping. "
              "None of them bill a client wrongly; they under-deliver quietly, which is why "
              "this command exists.")


def cmd_leads(args):
    """Hagen's call list (docs/history/SPEC.md section 13.1): the nightly refill and the buffer in days.

    Sources, in order: the Texas Comptroller's sales-tax permit holders, wholesalers and makers (free, no key); directory CSVs
    in LEADS_DIRECTORY_DIR; the Google Places API when GOOGLE_PLACES_API_KEY is set, at most
    PLACES_DAILY_CALLS searches a night (default 30, inside Google's free monthly allowance). Nothing
    here contacts anyone: it reads public listings and the businesses' own websites.
    """
    import os

    from .leads import refill as refillmod
    from .leads.metros import metros as metros_of
    from .leads.website import online
    from .leads.store import MemoryStore, SupabaseStore
    from .leads.fetch import Fetcher

    ms = metros_of(args.metro)
    store = MemoryStore() if args.dry_run else SupabaseStore(dbmod.connect())
    if args.action == "status":
        for m in ms:
            print(f"{m['name']}: {store.buffer(m['key'])} new leads, {refillmod.buffer_days(store, m['key'])} days at "
                  f"{refillmod.PER_DAY} a day.")
        if len(ms) > 1:
            total = sum(store.buffer(m["key"]) for m in ms)
            print(f"All: {total} new leads, {round(total / refillmod.PER_DAY, 1)} days.")
        return
    # each host keeps its own pace, and nearly every business is a different host: many at once, short waits
    fetcher = Fetcher(min_interval=1.0, jitter=0.5, timeout=10)
    places_key = os.environ.get("GOOGLE_PLACES_API_KEY")
    places_calls = int(os.environ.get("PLACES_DAILY_CALLS") or "30")
    reports = refillmod.refill_metros(
        store, ms, lambda m: _lead_sources(m, places_key, places_calls), fetcher.get,
        want=args.want, deadline_s=args.minutes * 60, workers=32, online=online)
    print(json.dumps(reports[0] if len(reports) == 1 else reports, indent=2))
    total = sum(store.buffer(m["key"]) for m in ms)
    days = round(total / refillmod.PER_DAY, 1)
    if days < 5:
        where = ms[0]["name"] if len(ms) == 1 else f"{len(ms)} metros'"
        print(f"Warning: the {where} list holds {days} days; the plan wants five or more.")


def _lead_sources(m: dict, places_key: str | None, places_calls: int) -> list:
    """One metro's sources, in the order the night reads them: saved directories, the state's permits
    (wholesalers, then makers), Places."""
    from .leads import sources as src

    try:
        chains = src.texas_chains(m)
    except Exception as err:  # noqa: BLE001 - without the count, chains are read like anyone else
        print(f"The chain count for {m['name']} failed ({type(err).__name__}); its chains are screened by name only.")
        chains = {}
    # the wholesalers first, then the makers, each with its own place in the state's list
    out = [("tx_permits", lambda cur: src.texas_permits(m, int(cur or 0), limit=500, chains=chains)),
           ("tx_makers", lambda cur: src.texas_permits(m, int(cur or 0), limit=500, chains=chains, ranges=src.MAKERS))]
    folder_rows = src.directories(m)
    if folder_rows:
        out.insert(0, ("directory", lambda cur: (folder_rows, None, True)))
    if places_key:
        out.append(("places", lambda cur: src.places(m, places_key, cur, calls=places_calls)))
    return out


def main():
    parser = argparse.ArgumentParser(prog="hubricon", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("clients", help="list clients").set_defaults(fn=cmd_clients)


    p = sub.add_parser("golive", help="card plan: charge $1,000 for each month after the first whose calls have "
                                      "proven $1,000, once; mark free a month not proven by day 75 after it began. "
                                      "It charges the day it is run",
                       description=GOLIVE_HELP)
    p.add_argument("client")
    p.add_argument("--dry", action="store_true",
                   help="check every rule against the Record, and charge nothing")
    p.set_defaults(fn=cmd_golive)

    p = sub.add_parser("call", help="the referee's delivery path: seal one move from a JSON file on the client's "
                                    "Record, email it, mark it delivered, then any month charge a card client owes")
    p.add_argument("client")
    p.add_argument("--file", required=True, metavar="MOVE.json",
                   help="the move: kind, move, expected_usd, low_usd, high_usd, per, grade {kind, on, by}, "
                        "rests_on [{file, lines, says}] (engine referee.py)")
    p.add_argument("--dry", action="store_true", help="check the file and print the email; write nothing")
    p.set_defaults(fn=cmd_call)

    p = sub.add_parser("dispute", help="take a disputed dollar the proof cannot defend off a measured month; "
                                       "the next operator pass judges the month again")
    p.add_argument("client")
    p.add_argument("--month", type=int, required=True, help="the retainer month's index (0 is the Proving Month)")
    p.add_argument("--usd", type=float, required=True, help="dollars to take off; never more than the month has")
    p.add_argument("--note", required=True, help="what was disputed and why the record did not settle it")
    p.add_argument("--channel", default="amazon", choices=["amazon", "shopify"])
    p.set_defaults(fn=cmd_dispute)

    p = sub.add_parser("stripe-smoke", help="run every Stripe call the billing path makes against a TEST-mode "
                                            "key (STRIPE_SECRET_KEY=sk_test_…), then clean up")
    p.set_defaults(fn=cmd_stripe_smoke)


    p = sub.add_parser("promises", help="which promises the machine can keep right now, and which it cannot")
    p.add_argument("--client", help="just this client")
    p.set_defaults(fn=cmd_promises)

    p = sub.add_parser("export", help="everything we hold on a client, as one zip (Terms §11)")
    p.add_argument("client")
    p.add_argument("--out", help="output path (default: <slug>-hubricon-export-<date>.zip)")
    p.add_argument("--no-files", action="store_true", help="tables and ledger only, skip raw uploads")
    p.set_defaults(fn=cmd_export)

    p = sub.add_parser("seal", help="the Seal: status, verify a client's proof (or --global), sync late entries")
    p.add_argument("action", choices=["status", "verify", "sync"])
    p.add_argument("client", nargs="?", help="verify/sync: this client (verify with none checks the global chain)")
    p.add_argument("--global", dest="global_chain", action="store_true", help="verify the chain across every client")
    p.add_argument("--witness", action="append", default=[],
                   help="a short seal from an email, or a head captured earlier, that must be in the chain")
    p.add_argument("--no-live", dest="no_live", action="store_true",
                   help="verify the chain only, without comparing today's directive rows")
    p.set_defaults(fn=cmd_seal)

    p = sub.add_parser("request", help="track a deletion / access / correction request against its clock")
    p.add_argument("action", choices=["open", "close", "list"], nargs="?", default="list")
    p.add_argument("--client")
    p.add_argument("--email", help="requester, when they are not a client")
    p.add_argument("--kind", choices=sorted(DATA_REQUEST_DAYS), default="access")
    p.add_argument("--note")
    p.add_argument("--id", help="request id prefix, for close")
    p.add_argument("--outcome")
    p.set_defaults(fn=cmd_request)


    p = sub.add_parser("operator", help="the hourly pass: months, billing, proof, clocks, promises, digest")
    p.add_argument("--send", action="store_true", help="actually send emails")
    p.add_argument("--dry-run", action="store_true", help="read everything, change nothing")
    p.add_argument("--digest", action="store_true", help="email the founder the digest (with --send)")
    p.set_defaults(fn=cmd_operator)


    p = sub.add_parser("leads", help="Hagen's call list: the nightly refill of qualified distributors, and its buffer in days")
    p.add_argument("action", choices=["refill", "status"])
    p.add_argument("--metro", default="dfw", help="a metro, a comma list worked in order, or texas for every Texas metro (default dfw; see leads/metros.py)")
    p.add_argument("--want", type=int, default=300, help="refill: leads to add tonight (default 300)")
    p.add_argument("--minutes", type=float, default=300, help="refill: stop after this long (default 300)")
    p.add_argument("--dry-run", dest="dry_run", action="store_true", help="read and qualify, write nothing")
    p.set_defaults(fn=cmd_leads)


    from . import economics
    economics.register(sub)  # `hubricon economics` and `hubricon log`

    args = parser.parse_args()
    with meter.job(args.command):  # a scheduled command's wall time is a cost of its own (meter.py)
        args.fn(args)


if __name__ == "__main__":
    main()
