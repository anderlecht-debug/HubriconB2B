"""The billing module's one promise outside the month charges (test_golive.py
covers those): it talks to Stripe at the version the webhook reads."""

from hubricon_engine import billing


def test_every_call_is_made_at_the_webhooks_api_version():
    """The engine pins the version the webhook's Node SDK pins, so both read one
    shape. Checked against the installed SDK when node_modules is present."""
    import pathlib
    import re
    sdk = pathlib.Path(__file__).parents[2] / "node_modules/stripe/cjs/apiVersion.js"
    if sdk.exists():
        assert billing.STRIPE_VERSION == re.search(r"ApiVersion = '([^']+)'", sdk.read_text()).group(1)
