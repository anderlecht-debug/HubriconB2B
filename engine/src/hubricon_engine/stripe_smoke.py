"""`hubricon stripe-smoke`: every Stripe call the billing path makes, run once
against a TEST-mode account, then cleaned up.

The billing tests run against fakes, which prove the logic and nothing about
Stripe. This runs the real functions against Stripe itself with a throwaway
customer and says PASS or FAIL for each: ensure_customer, saved_card,
charge_month charging a proven month at once and never twice, a declined card
that charges nothing, and detach_cards for a cancel, with test cards standing
in for the buyer's. It refuses a live key.
"""

from __future__ import annotations

import time
import urllib.parse

from . import billing


def run(key: str) -> int:
    if not key.startswith(("sk_test_", "rk_test_")):
        print("Refused: stripe-smoke runs only on a TEST-mode key (sk_test_… or rk_test_…). "
              "It creates and deletes customers and charges.")
        return 2
    call = billing._stripe
    stamp = int(time.time())
    failures = 0
    made: dict = {}

    def step(name: str, fn):
        nonlocal failures
        try:
            out = fn()
            print(f"  PASS  {name}")
            return out
        except Exception as err:  # every step reports; one failure does not hide the rest
            failures += 1
            print(f"  FAIL  {name}: {str(err)[:300]}")
            return None

    def expect(cond: bool, what: str):
        if not cond:
            raise AssertionError(what)

    client = {"id": f"smoke-{stamp}", "contact_email": f"smoke+{stamp}@example.com",
              "company_name": "Hubricon smoke test"}
    print(f"Stripe smoke test at API {billing.STRIPE_VERSION}, test mode.\n")

    made["customer"] = step("a customer, created once and found again by email",
                            lambda: billing.ensure_customer(client))
    if not made["customer"]:
        print("\nCannot continue without a customer.")
        return 1
    client["stripe_customer_id"] = made["customer"]
    # The month charges (golive.py). Checkout saves a card and makes
    # no subscription; a test card stands in for it. A proven month is charged on
    # it at once, and never twice; a declined card charges nothing; a cancel
    # removes the card.
    card = step("a $1,000/month card price (throwaway)", lambda: call("prices", {
        "unit_amount": 100000, "currency": "usd", "recurring[interval]": "month",
        "product_data[name]": f"Hubricon smoke card {stamp}"}))
    if card:
        made["card_price"], made["card_product"] = card["id"], card["product"]
        buyer = {**client, "id": f"{client['id']}-card"}

        def saved() -> str:
            pm = call("payment_methods/pm_card_visa/attach", {"customer": made["customer"]})
            call(f"customers/{made['customer']}", {"invoice_settings[default_payment_method]": pm["id"]})
            found = billing.saved_card(made["customer"])
            expect(found == pm["id"], f"saved_card found {found}, not {pm['id']}")
            return found

        pm = step("saved_card: the card the buyer saved, and no subscription yet", saved)
        if pm:
            def proven_month():
                paid = billing.charge_month(buyer, pm, 2, 1000)
                expect(paid.get("status") == "succeeded" and paid.get("amount_received") == 100000,
                       f"month 2 {paid.get('status')}, {paid.get('amount_received')}")
                return paid
            paid = step("charge_month: a proven month 2, $1,000 charged at once, off session", proven_month)
            if paid:
                again = lambda: billing.charge_month(buyer, pm, 2, 1000, day="2099-01-01")
                step("charge_month again, another day, returns the same charge, never a second",
                     lambda: expect(again()["id"] == paid["id"], "a second charge for the same month"))

        def declined():
            bad = call("payment_methods/pm_card_chargeCustomerFail/attach", {"customer": made["customer"]})
            refused = {**client, "id": f"{client['id']}-declined"}
            try:
                billing.charge_month(refused, bad["id"], 2, 1000)
            except RuntimeError as err:
                expect("HTTP 402" in str(err), f"refused, but not as a decline: {str(err)[:120]}")
            else:
                raise AssertionError("a card that fails was charged")
            listed = call(f"payment_intents?{urllib.parse.urlencode({'customer': made['customer']})}")
            took = [p for p in listed.get("data") or [] if (p.get("metadata") or {}).get("hubricon_client_id")
                    == refused["id"] and p.get("status") == "succeeded"]
            expect(not took, f"{len(took)} charge(s) taken")
        step("a declined month's charge: HTTP 402, nothing charged", declined)

        def removed():
            n = billing.detach_cards(made["customer"])
            expect(n >= 1, "no card removed")
            expect(billing.saved_card(made["customer"]) is None, "a card is still saved")
        step("detach_cards (a cancel): every saved card removed", removed)

    print()
    step("cleanup: delete the test customer", lambda: call(f"customers/{made['customer']}", method="DELETE"))
    for price_key, product_key in (("card_price", "card_product"),):
        if made.get(price_key):
            step(f"cleanup: archive the test {price_key.replace('_', ' ')} and its product", lambda p=price_key, q=product_key: (
                call(f"prices/{made[p]}", {"active": "false"}), call(f"products/{made[q]}", {"active": "false"})))

    print(f"\n{'Every Stripe call the billing path makes worked.' if not failures else f'{failures} step(s) FAILED.'}")
    return 1 if failures else 0
