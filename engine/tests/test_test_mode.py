"""TEST_MODE: nothing reaches a real person or a real card until Hagen turns it off."""
from hubricon_engine import test_mode


def test_on_unless_exactly_off():
    assert test_mode.is_test_mode({})
    assert test_mode.is_test_mode({"TEST_MODE": "false"})
    assert not test_mode.is_test_mode({"TEST_MODE": " Off "})


def test_stripe_takes_a_test_key_only_in_test_mode():
    assert test_mode.stripe_key({"STRIPE_SECRET_KEY": "sk_live_x"}) is None
    assert test_mode.stripe_key({"STRIPE_SECRET_KEY": "sk_live_x", "STRIPE_TEST_SECRET_KEY": "sk_test_y"}) == "sk_test_y"
    assert test_mode.stripe_key({"TEST_MODE": "off", "STRIPE_SECRET_KEY": "sk_live_x"}) == "sk_live_x"


def test_email_goes_to_the_founder_in_test_mode():
    assert test_mode.route_email("o@x.com", "Hi", {"FOUNDER_EMAIL": "f@x.com"}) == ("f@x.com", "[TEST, meant for o@x.com] Hi")
    assert test_mode.route_email("o@x.com", "Hi", {}) == (None, "[TEST, meant for o@x.com] Hi")
    assert test_mode.route_email("o@x.com", "Hi", {"TEST_MODE": "off"}) == ("o@x.com", "Hi")


