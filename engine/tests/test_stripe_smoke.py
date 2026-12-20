"""The smoke harness, run end to end against a stateful fake Stripe. The real
run needs a test-mode key; this proves the harness itself walks every step,
cleans up, and fails loudly when Stripe answers wrong."""

import itertools

from hubricon_engine import billing, stripe_smoke


class FakeStripe:
    def __init__(self, golive_charges=True):
        self.calls = []
        self.ids = itertools.count(1)
        self.golive_charges = golive_charges
        self.cards, self.default = [], None        # the customer's saved cards
        self.pis, self.keys = [], {}               # the month charges, and the idempotency keys that made them

    def __call__(self, path, data=None, idempotency_key=None, method=None):
        self.calls.append((method or ("POST" if data is not None else "GET"), path))
        data = data or {}
        if path.startswith("customers?"):
            return {"data": []}
        if path == "customers":
            return {"id": "cus_t"}
        if path.startswith("customers/cus_t/payment_methods"):
            return {"data": [{"id": c} for c in self.cards]}
        if path == "customers/cus_t" and method != "DELETE":
            if "invoice_settings[default_payment_method]" in data:
                self.default = data["invoice_settings[default_payment_method]"]
            return {"id": "cus_t", "invoice_settings": {"default_payment_method": self.default}}
        if path == "prices":
            return {"id": "price_t", "product": "prod_t"}
        if path.startswith("payment_methods/pm_card_") and path.endswith("/attach"):
            pm = "pm_fail" if "chargeCustomerFail" in path else "pm_t"
            self.cards.append(pm)
            return {"id": pm}
        if path.startswith("payment_methods/") and path.endswith("/detach"):
            pm = path.split("/")[1]
            self.cards.remove(pm)
            self.default = None if self.default == pm else self.default
            return {"id": pm}
        if path.startswith("payment_intents?"):
            return {"data": [dict(p) for p in self.pis]}
        if path == "payment_intents":
            # A proven month's charge: made now on the saved card, off session, once per idempotency key.
            assert data["off_session"] == "true" and data["confirm"] == "true"
            assert idempotency_key.startswith("hubricon-month-")
            if idempotency_key in self.keys:
                return dict(self.keys[idempotency_key])
            if data["payment_method"] == "pm_fail":
                raise RuntimeError('Stripe payment_intents: HTTP 402 {"error": {"code": "card_declined"}}')
            took = data["amount"] if self.golive_charges else 0
            pi = {"id": f"pi_{next(self.ids)}", "status": "succeeded" if took else "requires_payment_method",
                  "amount": data["amount"], "amount_received": took,
                  "metadata": {k[9:-1]: v for k, v in data.items() if k.startswith("metadata[")}}
            self.pis.append(pi)
            self.keys[idempotency_key] = pi
            return dict(pi)
        return {}


def test_the_smoke_run_walks_every_step_and_cleans_up(monkeypatch, capsys):
    fake = FakeStripe()
    monkeypatch.setattr(billing, "_stripe", fake)
    assert stripe_smoke.run("sk_test_x") == 0
    out = capsys.readouterr().out
    assert "FAIL" not in out and "Every Stripe call the billing path makes worked." in out
    assert ("DELETE", "customers/cus_t") in fake.calls
    # The card plan makes no subscription and no invoice.
    assert not [c for c in fake.calls if c[1].startswith(("subscriptions", "invoices"))]
    assert "PASS  saved_card: the card the buyer saved, and no subscription yet" in out
    assert "PASS  charge_month: a proven month 2, $1,000 charged at once, off session" in out
    assert "PASS  charge_month again, another day, returns the same charge, never a second" in out
    assert "PASS  a declined month's charge: HTTP 402, nothing charged" in out
    assert "PASS  detach_cards (a cancel): every saved card removed" in out
    assert [p["metadata"]["hubricon_month"] for p in fake.pis] == ["2"], "one charge, for month 2"
    assert fake.cards == []


def test_a_month_charge_that_takes_nothing_is_a_named_failure(monkeypatch, capsys):
    monkeypatch.setattr(billing, "_stripe", FakeStripe(golive_charges=False))
    assert stripe_smoke.run("sk_test_x") == 1
    assert "FAIL  charge_month: a proven month 2" in capsys.readouterr().out


def test_a_live_key_is_refused_before_any_call(monkeypatch):
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: (_ for _ in ()).throw(AssertionError("called Stripe")))
    assert stripe_smoke.run("sk_live_x") == 2 and stripe_smoke.run("") == 2
