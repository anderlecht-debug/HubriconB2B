"""The CLI's half of the second platform: which rows a run reads, and how
many runs a client gets.

The engine never talks to Supabase in tests, so these use a tiny stand-in
that answers the handful of PostgREST calls `_load_data` makes. What is being
pinned is the contract, not the client library: a Shopify run must not see a
single Amazon row, and a brand on both platforms gets two runs rather than
one blended one.
"""

from types import SimpleNamespace


from hubricon_engine import cli


class _Query:
    """Enough of the PostgREST builder for select/eq/range/limit/execute."""

    def __init__(self, rows):
        self.rows = rows

    def select(self, *_a, **_k):
        return self

    def eq(self, column, value):
        return _Query([r for r in self.rows if r.get(column) == value])

    def range(self, lo, hi):
        return _Query(self.rows[lo : hi + 1])

    def limit(self, n):
        return _Query(self.rows[:n])

    def order(self, *_a, **_k):
        return self

    def execute(self):
        return SimpleNamespace(data=list(self.rows))


class _FakeDB:
    def __init__(self, tables):
        self.tables = tables

    def table(self, name):
        return _Query(self.tables.get(name, []))


AMAZON_SKU = {"client_id": "c1", "channel": "amazon", "sku": "A", "sales": 100}
SHOPIFY_SKU = {"client_id": "c1", "channel": "shopify", "sku": "A", "sales": 40}
COGS = {"client_id": "c1", "sku": "A", "unit_cost_usd": 4.0}
LEDGER = {"client_id": "c1", "event_type": "Adjustments"}


def _db():
    return _FakeDB({
        "sku_economics": [AMAZON_SKU, SHOPIFY_SKU],
        "cogs_inputs": [COGS],
        "inventory_ledger": [LEDGER],
    })


def test_a_shopify_run_loads_none_of_amazons_bleed_exports():
    """The ledger, returns, reimbursements and Inventory Age exports describe
    a warehouse holding a seller's units. A Shopify store has none, so those
    tables come back empty rather than leaking Amazon rows into it."""
    shopify = cli._load_data(_db(), "c1", "shopify")
    for table in cli.AMAZON_ONLY_TABLES:
        assert shopify[table] == []
    assert cli._load_data(_db(), "c1", "amazon")["inventory_ledger"] == [LEDGER]


def _patch_cli(monkeypatch, client, calls):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: _db())
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db_, _ident: client)
    monkeypatch.setattr(
        cli, "_run_models",
        lambda db, c, wanted, sims, seed, channel: (calls.append(channel), f"run-{channel}")[1])


