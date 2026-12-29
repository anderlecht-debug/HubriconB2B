"""hubricon — operator CLI.

    hubricon clients
    hubricon promises                                  which promises the machine can keep right now
    hubricon export       <client>                     everything we hold on a client, as one zip
    hubricon request      ...                          a deletion, access or correction request and its clock
    hubricon operator     [--send] [--dry-run]         the hourly pass: billing, clocks, promises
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
from . import meter
from .notify import email_configured, send_email

# One definition of where the client's desk lives, shared with the operator.
PORTAL_URL = os.environ.get("INTAKE_BASE_URL", "https://www.hubricon.com") + "/portal"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def cmd_clients(_args):
    db = dbmod.connect()
    rows = (db.table("clients").select("id, company_name, contact_email, status, plan")
            .order("created_at").execute().data)
    if not rows:
        print("No clients yet — run `npm run new-client` first.")
        return
    for r in rows:
        print(f"{r['id'][:8]}  {r['status']:<9} {r['company_name'] or '—':<28} {r['contact_email'] or ''}")


# Every table a client's export contains, each read by its client_id and
# nothing else: what you sent us, what we billed and wrote to you. directives
# holds the calls made before 2026-12-21; record_seals went with the sealed proof
# (supabase/migrations/20261221000001_drop_sealed_proof.sql).
EXPORT_TABLES = (
    "uploads", "directives", "invoices", "consents", "client_emails",
)
# The software their own Claude wrote and everything entered in it, taken out or
# not (supabase/migrations/20261223000002_owner_software.sql), each with the
# column it is read in order of. What only runs it (counts, held files) is left out.
SOFTWARE_TABLES = {
    "built_pieces": "seq", "built_versions": "seq", "built_entries": "seq", "built_tried": "seq",
    "built_numbers": None, "built_saves": "n", "built_changes": "seq", "built_sheets": "n", "built_failures": "seq",
    "built_reminded": "seq",
}


def _write_software(z, tables: dict[str, list[dict]], manifest: list[str]) -> None:
    """Their software as they would open it: each version's own files in a folder,
    and each kind of thing entered as one sheet with a column for each property."""
    names = {p["id"]: f"{re.sub(r'[^a-z0-9]+', '-', p['name'].lower()).strip('-') or 'piece'}-{p['id']}"
             for p in tables.get("built_pieces", [])}
    for v in tables.get("built_versions", []):
        folder = f"software/{names.get(v['piece_id'], v['piece_id'])}/version-{v['n']}"
        for name, text in (v.get("files") or {}).items():
            z.writestr(f"{folder}/{re.sub(r'[^A-Za-z0-9._-]', '_', name)}", text)
    kinds: dict[str, list[dict]] = {}
    for e in tables.get("built_entries", []):
        kinds.setdefault(e["kind"], []).append({
            **(e.get("row") or {}), "_name": e["name"], "_entered_by": e.get("made_by"),
            "_entered_at": e.get("made_at"), "_taken_out_at": e.get("gone_at"),
            "_signed": e.get("signed"),
            **({"_as_written": e["wrote"]} if e.get("wrote") else {}),   # what their sheet said where a box is empty
            **({"_came_from": f"{e['came'].get('name')}"} if (e.get("came") or {}).get("way") == "sheet" else {})})
    for kind, rows in sorted(kinds.items()):
        z.writestr(f"software/entered/{re.sub(r'[^A-Za-z0-9_-]', '_', kind)}.csv", _rows_to_csv(rows))
    if names:
        manifest.append(f"  software/ — {len(names)} piece(s) of your own software, every version's files, and "
                        f"{sum(map(len, kinds.values()))} thing(s) entered in them, taken out or not")


def _write_lists(z, held: list[dict], manifest: list[str]) -> None:
    """What they sent through the app: the lines of each kind of file as they were
    read, and every list of their own (docs/build/ONTOLOGY.md, "Everything at
    once"), a sheet each with a column for each thing kept, taken out or not."""
    slug = lambda name: re.sub(r"[^a-z0-9]+", "-", str(name).lower()).strip("-") or "list"
    setup = next((h.get("rows") for h in held if h.get("kind") == "setup"), None) or {}
    for h in held:
        if h.get("kind") != "setup" and isinstance(h.get("rows"), list) and h["rows"]:
            z.writestr(f"sent/{slug(h['kind'])}.csv", _rows_to_csv([r for r in h["rows"] if isinstance(r, dict)]))
            manifest.append(f"  sent/{slug(h['kind'])}.csv — {len(h['rows'])} line(s) read from your files")
    kinds = {**{k: (o or {}).get("spec") or {} for k, o in (setup.get("kinds_off") or {}).items()}, **(setup.get("kinds") or {})}
    used: set[str] = set()
    out = setup.get("taken_out") or {}
    for kind, rows in (setup.get("entered") or {}).items():
        gone = [{**(o.get("row") or {}), "_taken_out": True} for o in out.get(kind) or [] if isinstance(o, dict)]
        rows = [{k: v for k, v in r.items() if k != "_is"} for r in [*(rows or []), *gone] if isinstance(r, dict)]
        if not rows:
            continue
        name = slug((kinds.get(kind) or {}).get("plural") or kind)
        name = f"{name}-{slug(kind)}" if name in used else name
        used.add(name)
        z.writestr(f"lists/{name}.csv", _rows_to_csv(rows))
        manifest.append(f"  lists/{name}.csv — {len(rows)} line(s) of a list kept in Hubricon")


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

    Raw uploads included: the promise says "raw files and tables", not a
    summary. MANIFEST.txt says what is in the zip,
    and what could not be read, line by line."""
    import io
    import zipfile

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
                manifest.append(f"  {table}: unavailable ({str(err)[:80]})")
                continue
            if not rows:
                manifest.append(f"  {table}: empty")
                continue
            z.writestr(f"tables/{table}.csv", _rows_to_csv(rows))
            manifest.append(f"  tables/{table}.csv — {len(rows)} row(s)")

        try:
            _write_lists(z, dbmod.fetch_all(db, "hubris_inputs", client_id, page=20, order="kind"), manifest)
        except Exception as err:
            manifest.append(f"  sent and lists: unavailable ({str(err)[:80]})")

        software: dict[str, list[dict]] = {}
        for table, order in SOFTWARE_TABLES.items():
            try:
                # a version holds its files whole, so few at a time
                software[table] = dbmod.fetch_all(db, table, client_id, page=50 if table == "built_versions" else 1000,
                                                  order=order)
            except Exception as err:
                manifest.append(f"  {table}: unavailable ({str(err)[:80]})")
                continue
            if table == "built_tried":
                # lines their own Claude made up to show a draft at work are nothing of the business's
                made_up = [r for r in software[table] if (r.get("came") or {}).get("way") == "claude" and not r["came"].get("changed")]
                software[table] = [r for r in software[table] if r not in made_up]
                if made_up:
                    manifest.append(f"  {len(made_up)} made-up example(s) in software not turned on yet: left out")
            if software[table]:
                z.writestr(f"tables/{table}.csv", _rows_to_csv(software[table]))
                manifest.append(f"  tables/{table}.csv — {len(software[table])} row(s)")
        _write_software(z, software, manifest)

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

        z.writestr("MANIFEST.txt", "\n".join(manifest) + "\n")
    return buf.getvalue()


def cmd_export(args):
    """Everything we hold on a client, as one zip, written here.

    The client's own "Request your export" is fulfilled by the operator
    (stored privately, a seven-day link emailed); this is the same zip by hand.
    "Your data export free, any time": terms, Your data,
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


# Billing letters carry no footer of figures: a second number in the same
# letter is one the reader is left to reconcile. No footer cannot disagree.
# Any new billing kind is caught by its name as well as by this list.
@meter.metered("email", timed=False)
def _send_client_email(db, client: dict, kind: str, ref_id: str, subject: str,
                       blocks: list[dict], send: bool, footer: str | None = None,
                       rendered: tuple | None = None) -> bool:
    """Send a recurring client email exactly once.

    client_touches keys on (client_id, kind) and so can only fire a kind once
    per client for all time; recurring mail is logged in client_emails against
    the thing it is about.

    `footer` is a closing line drafted and approved with the letter.
    `rendered` is a letter already set, text and html, sent exactly as it is."""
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
    if rendered is None and footer:
        blocks = list(blocks) + [{"p": footer}]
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

    rows = []

    def add(promise, where, ok, detail):
        rows.append((promise, where, ok, detail))

    stripe_ok = billing.stripe_configured() and bool(os.environ.get("STRIPE_CHECKOUT_PRICE_ID"))
    add("The fee is charged every month on the card, and nothing after a cancel", "terms, What you pay", stripe_ok,
        "Checkout makes the subscription and Stripe charges each month itself" if stripe_ok
        else "STRIPE_SECRET_KEY / STRIPE_CHECKOUT_PRICE_ID missing: Checkout cannot make a subscription, so "
             "nobody can sign and nobody is billed.")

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


    p = sub.add_parser("promises", help="which promises the machine can keep right now, and which it cannot")
    p.add_argument("--client", help="just this client")
    p.set_defaults(fn=cmd_promises)

    p = sub.add_parser("export", help="everything we hold on a client, as one zip (Terms §11)")
    p.add_argument("client")
    p.add_argument("--out", help="output path (default: <slug>-hubricon-export-<date>.zip)")
    p.add_argument("--no-files", action="store_true", help="tables and ledger only, skip raw uploads")
    p.set_defaults(fn=cmd_export)

    p = sub.add_parser("request", help="track a deletion / access / correction request against its clock")
    p.add_argument("action", choices=["open", "close", "list"], nargs="?", default="list")
    p.add_argument("--client")
    p.add_argument("--email", help="requester, when they are not a client")
    p.add_argument("--kind", choices=sorted(DATA_REQUEST_DAYS), default="access")
    p.add_argument("--note")
    p.add_argument("--id", help="request id prefix, for close")
    p.add_argument("--outcome")
    p.set_defaults(fn=cmd_request)


    p = sub.add_parser("operator", help="the hourly pass: billing, clocks, promises, digest")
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
