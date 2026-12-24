"""Email delivery for the always-on layer, via Resend's REST API.

Env-gated: without RESEND_API_KEY every send is a silent no-op, so the
operator runs fine before email is set up.
ALERT_FROM must be a sender on a domain verified in Resend.
"""

from . import test_mode
import json
import os
import sys
import urllib.error
import urllib.request

from . import meter


USER_AGENT = "Hubricon-engine/1.0 (+https://www.hubricon.com)"


def email_configured() -> bool:
    return bool(os.environ.get("RESEND_API_KEY"))


def public_log() -> bool:
    """The hourly job runs on GitHub, where anyone can open its log. Nothing that names a client is printed there: the
    whole digest goes to the founder's email and to the operator_pass event, which are private."""
    return os.environ.get("GITHUB_ACTIONS") == "true"


def send_email(to: str, subject: str, text: str, html: str | None = None,
               sender: str | None = None, reply_to: str | None = None) -> bool:
    key = os.environ.get("RESEND_API_KEY")
    if not key or not to:
        return False
    # TEST_MODE: to FOUNDER_EMAIL, naming who it was meant for; with none set, nothing is sent
    to, subject = test_mode.route_email(to, subject)
    if not to:
        return False
    payload = {
        "from": sender or os.environ.get("ALERT_FROM", "Hubricon <alerts@hubricon.com>"),
        "to": [to],
        "subject": subject,
        "text": text,
    }
    if html:
        payload["html"] = html
    if reply_to:
        payload["reply_to"] = reply_to
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=json.dumps(payload).encode(),
        headers={"authorization": f"Bearer {key}", "content-type": "application/json",
                 # Cloudflare in front of api.resend.com answers "error 1010"
                 # (HTTP 403) to Python's default user agent, which made every
                 # engine email fail silently. A named client passes.
                 "user-agent": USER_AGENT},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            ok = 200 <= res.status < 300
        if ok:
            meter.email()  # a count for the unit economics; never raises, never holds the mail
        return ok
    except urllib.error.HTTPError as err:
        # Say why in the log (wrong team's key, unverified sender domain…)
        # instead of failing silently; the sweep itself keeps going.
        body = err.read().decode(errors="replace")[:300]
        said = f"an email failed: HTTP {err.code}" if public_log() else f"email to {to} failed: HTTP {err.code} {body}"
        print(f"  {said}", file=sys.stderr)
        return False
    except (urllib.error.URLError, TimeoutError) as err:
        print(f"  {'an email' if public_log() else f'email to {to}'} failed: {err}", file=sys.stderr)
        return False


def letter(first_name: str | None, blocks: list[dict]) -> tuple[str, str]:
    """Every client-facing email is the same typeset letter from the founder's
    desk. The onboarding mail always was; the watch report and the decision
    notice used to be plain-text machine output from a different address, which
    is what the client's recurring experience of Hubricon actually looked like."""
    from .onboarding import render_html, render_text
    spec = {"greeting": f"Hi {(first_name or '').strip().split(' ')[0] or 'there'},", "blocks": blocks}
    return render_text(spec), render_html(spec)
