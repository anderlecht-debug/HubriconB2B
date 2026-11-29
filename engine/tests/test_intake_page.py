"""The upload page, the API behind it and the parsers have to agree.

A report type lives in four places: the parser registry, the report types
`/api/intake` admits, the `uploads.report_type` check constraint, and the
card the client actually sees. Nothing at runtime notices when one of them
falls behind — the client just gets "unknown report_type" after picking
their files, or a card whose file nothing will ever read. These tests read
the JS and the HTML as text and hold the four together.

Two report types have no parser on purpose: the owner-operator's bank
statement and price list (ingest.BY_HAND_KINDS), which the API reads itself
the moment they land (lib/intake.js settleByHand). They are held to the API,
the constraint and the cards like every other type.

The last test is the one that earns its keep: the browser checks a picked
file's header against the same required columns the parser will demand, so
the client learns their export is wrong while the Shopify tab is still open
instead of by email tomorrow. That promise only holds while the signature
in the page stays at least as strict as the parser's SPEC.
"""

import json
import re
from pathlib import Path

import pytest

from hubricon_engine.ingest import BY_HAND_KINDS, PARSERS

ROOT = Path(__file__).resolve().parents[2]
INTAKE_JS = (ROOT / "api" / "intake.js").read_text()
INTAKE_HTML = (ROOT / "intake.html").read_text()
MIGRATIONS = ROOT / "supabase" / "migrations"

# The one card that is not a report type: it offers a choice of two.
CARD_CHOICES = {"ppc": {"ppc_search_terms", "ppc_campaign"}}


def _js_string_set(name: str) -> set[str]:
    """The contents of `const NAME = new Set([...])` in api/intake.js."""
    body = re.search(rf"const {name} = new Set\(\[(.*?)\]\)", INTAKE_JS, re.S).group(1)
    return set(re.findall(r'"([^"]+)"', body))


def _js_signatures() -> dict[str, list[list[str]]]:
    """The SIGNATURES table from intake.html: report type -> groups of
    interchangeable normalized column names."""
    body = re.search(r"const SIGNATURES = \{(.*?)\n\};", INTAKE_HTML, re.S).group(1)
    quoted = re.sub(r"^(\s*)(\w+):", r'\1"\2":', body, flags=re.M)
    return json.loads("{" + quoted.rstrip().rstrip(",") + "}")


def _card_types() -> list[str]:
    return re.findall(r'<div class="card" data-type="([\w]+)"', INTAKE_HTML)


def _card_scope(report_type: str) -> str | None:
    card = re.search(rf'<div class="card" data-type="{report_type}"([^>]*)>', INTAKE_HTML).group(1)
    scope = re.search(r'data-scope="(\w+)"', card)
    return scope.group(1) if scope else None


def _required_synonyms(report_type: str) -> list[list[str]]:
    spec = getattr(PARSERS[report_type], "SPEC", {})
    return [rule["synonyms"] for rule in spec.values() if rule.get("required")]


def test_the_api_admits_exactly_the_report_types_that_have_parsers_and_the_two_read_by_hand():
    assert _js_string_set("REPORT_TYPES") == set(PARSERS) | BY_HAND_KINDS
    assert not BY_HAND_KINDS & set(PARSERS), "a kind read by hand has no engine parser"


def test_the_check_constraint_admits_exactly_those_report_types():
    """The newest migration that rewrites uploads_report_type_check wins."""
    latest = max((p for p in MIGRATIONS.glob("*.sql")
                  if "uploads_report_type_check" in p.read_text()), key=lambda p: p.name)
    body = re.search(r"report_type in \((.*?)\)\)", latest.read_text(), re.S).group(1)
    assert set(re.findall(r"'([^']+)'", body)) == set(PARSERS) | BY_HAND_KINDS


def test_the_kinds_read_by_hand_are_the_same_two_everywhere():
    lib = (ROOT / "lib" / "intake.js").read_text()
    by_hand = re.search(r'export const BY_HAND = \{ platform: "any", kinds: \[(.*?)\] \};', lib).group(1)
    assert set(re.findall(r'"(\w+)"', by_hand)) == BY_HAND_KINDS
    assert {"bank_statement"} <= _js_string_set("RANGE_SCOPED") and {"price_list"} <= _js_string_set("SNAPSHOT_SCOPED")
    on_page = set(_card_types())
    assert BY_HAND_KINDS <= on_page, "an owner-operator can send both from the upload page"
    for kind in BY_HAND_KINDS:
        assert f'data-type="{kind}" data-platform="any"' in INTAKE_HTML, f"the {kind} card is the owner-operator's alone"


def test_every_card_on_the_page_is_a_report_type_the_api_takes():
    admitted = _js_string_set("REPORT_TYPES")
    for card in _card_types():
        for report_type in CARD_CHOICES.get(card, {card}):
            assert report_type in admitted, f"the {card} card sends a type the API rejects"


def test_every_shopify_report_type_has_a_card():
    on_page = {t for card in _card_types() for t in CARD_CHOICES.get(card, {card})}
    shopify = {t for t in PARSERS if t.startswith("shopify_")}
    assert shopify <= on_page, "a Shopify export nobody can send is an export nobody sends"


@pytest.mark.parametrize("report_type", sorted(t for t in PARSERS if t.startswith("shopify_")))
def test_a_shopify_card_asks_for_the_dates_its_report_type_is_scoped_by(report_type):
    scope = _card_scope(report_type)
    if report_type in _js_string_set("RANGE_SCOPED"):
        assert scope == "range"
    elif report_type in _js_string_set("SNAPSHOT_SCOPED"):
        assert scope == "snapshot"
    else:
        assert scope is None


def test_the_pages_signature_is_at_least_as_strict_as_the_parser():
    """A file the browser calls right cannot fail the server for a missing
    column: every column the parser requires has a signature group made only
    of that column's own synonyms, so satisfying the group resolves it."""
    signatures = _js_signatures()
    for report_type, groups in signatures.items():
        assert report_type in PARSERS, f"{report_type} has a signature but no parser"
        for synonyms in _required_synonyms(report_type):
            assert any(set(group) <= set(synonyms) for group in groups), (
                f"{report_type}: the page can pass a file with no {synonyms[0]!r} column, "
                "which the parser then rejects"
            )


def test_every_shopify_report_type_has_a_signature_to_check_against():
    signatures = _js_signatures()
    for report_type in PARSERS:
        if report_type.startswith("shopify_"):
            assert report_type in signatures


# The page remembers (2026-10-01): a checklist row per card, each saying what the
# file gives the models, a state that says Read only once the parser has run, and
# a plain sentence for every file that failed (lib/intake.js).
INTAKE_LIB = (ROOT / "lib" / "intake.js").read_text()


def _js_object_keys(source: str, name: str) -> set[str]:
    """The keys of `const NAME = { key: "…", … };` (one or several per line)."""
    body = re.search(rf"const {name} = \{{(.*?)\n\}};", source, re.S).group(1)
    return set(re.findall(r'(?:^|,)\s*(\w+):\s*"', body, re.M))


def test_every_card_says_what_it_gives_the_models():
    gives = _js_object_keys(INTAKE_HTML, "GIVES")
    assert set(_card_types()) <= gives, set(_card_types()) - gives


def test_every_report_type_has_a_name_the_client_reads():
    names = _js_object_keys(INTAKE_LIB, "CARD_NAME")
    for report_type in [*PARSERS, *BY_HAND_KINDS]:
        card = "ppc" if report_type.startswith("ppc_") else report_type
        assert card in names, f"{report_type} failing to parse would be described without its card's name"


def test_read_means_parsed():
    """The upload landing is 'received'; only the parser's success is 'Read' (for the two kinds
    read by hand, the server's own read of every row, lib/intake.js settleByHand)."""
    status = re.search(r"const STATUS = \{(.*?)\};", INTAKE_LIB, re.S).group(1)
    assert 'uploaded: "received"' in status and 'parsed: "parsed"' in status and 'failed: "failed"' in status
    words = re.search(r"const STATE_WORD = \{(.*?)\};", INTAKE_HTML, re.S).group(1)
    assert re.findall(r'(\w+): "Read"', words) == ["parsed"]


def test_the_core_set_names_report_types_the_parsers_read():
    core = re.search(r"export const CORE = \{(.*?)\};", INTAKE_LIB, re.S).group(1)
    for report_type in re.findall(r'"(\w+)"', core):
        assert report_type in PARSERS


# Shopify, told the truth (2026-10-01). The Orders card used to say "ten columns" and that no
# email is ever kept, then invited the client to delete the Email column, which silently turns
# repeat-customer value off; the primer said two files unblock everything, which is false for
# a seller on both.
def _card(report_type: str) -> str:
    return re.search(rf'<div class="card" data-type="{report_type}".*?\n    </div>\n', INTAKE_HTML, re.S).group(0)


def _words(html: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html))


def test_the_orders_card_names_every_column_the_parser_reads():
    from hubricon_engine.ingest import shopify_orders

    card = _words(_card("shopify_orders"))
    numbers = {10: "Ten", 11: "Eleven", 12: "Twelve"}
    assert f"{numbers[len(shopify_orders.SPEC)]} columns" in card
    for header in ("Name", "Email", "Financial Status", "Created at", "Cancelled at", "Refunded Amount"):
        assert header in card, header
    assert "each line's sku, name, quantity, price and discount" in card
    # each named header is one the parser maps
    for header in ("Email", "Financial Status", "Created at", "Cancelled at", "Refunded Amount"):
        norm = re.sub(r"[^a-z0-9]", "", header.lower())
        assert any(norm in rule["synonyms"] for rule in shopify_orders.SPEC.values()), header


def test_the_orders_card_says_what_the_email_becomes_and_what_deleting_it_turns_off():
    from hubricon_engine.ingest import shopify_orders

    card = _words(_card("shopify_orders"))
    assert "one-way code" in card and "SHA-256" in card and "keyed to your account" in card
    # the code is what the parser writes: the address hashed with the client id, never the address
    k = shopify_orders.customer_key("Pat@Example.com ", "client-a")
    assert k == shopify_orders.customer_key("pat@example.com", "client-a") != shopify_orders.customer_key("pat@example.com", "client-b")
    assert "pat" not in k
    assert "raises what an ad can afford" in card
    # no invitation to delete the Email column without what that costs, in the same sentence
    for sentence in re.split(r"(?<=[.!?])\s+", card):
        if re.search(r"delete the Email column", sentence, re.I):
            assert "repeat-customer value is then off" in sentence, sentence
    assert "the file itself is kept as you sent it" in card.lower()
    assert "never written to our database" not in card and "ten columns" not in card.lower()


def test_the_payouts_card_promises_the_fees_actually_paid_and_where_the_file_comes_from():
    card = _words(_card("shopify_payouts"))
    assert "The processing fees you actually paid, in place of the 2.9% + 30¢ estimate." in card
    assert "always comes from you" in card, "the seat has no Finances access, so later payouts come by upload"
    assert '"the processing fees you actually paid, in place of the 2.9% + 30¢ estimate"' in INTAKE_HTML


def test_what_starts_the_first_read_is_named_from_the_core_set_for_every_platform():
    assert "unblock everything" not in INTAKE_HTML
    assert 'id="core-note"' in INTAKE_HTML
    core = re.search(r"export const CORE = \{(.*?)\};", INTAKE_LIB, re.S).group(1)
    named = re.search(r"const CORE_NAMES = \{(.*?)\};", INTAKE_HTML, re.S).group(1)
    for report_type in re.findall(r'"(\w+)"', core):
        assert f"{report_type}:" in named, f"{report_type} is in the core set but the page cannot name it"
    # The core set comes from the API; the third argument is the card plan, which is promised no time.
    assert "renderCore(data.status?.files?.core, PLATFORM, Boolean(data.status?.card_plan))" in INTAKE_HTML
    assert "CORE_DEFAULT.both = [...CORE_DEFAULT.amazon, ...CORE_DEFAULT.shopify]" in INTAKE_HTML
