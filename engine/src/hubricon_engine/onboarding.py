"""Who counts, and the one look every letter from the engine wears.

is_internal keeps the founder's own addresses and test workspaces out of every
count and every send. render_html and render_text dress a letter's blocks in
Hubricon's email look (notify.py sends them). The Amazon and Shopify era's
provisioning, call prep, export lists and downsell letters that lived here left
on 2026-12-20, with the offers they served (docs/history/DECISIONS.md).
"""

import re

# A booked event whose name says kickoff is a client's follow-up call, not an
# application; the unit economics count it at the kickoff's length
# (economics.kickoff_dates).
KICKOFF_EVENT = re.compile(r"kick\s*-?\s*off", re.I)

# The founder's own addresses and the dry-run workspace: never a prospect,
# never a client, never counted.
INTERNAL_DOMAINS = ("hubricon.com", "gethubricon.com", "hubricon.internal")
INTERNAL_EMAILS = {"hagen.hds@gmail.com", "hagend.s25@gmail.com", "hagenhds@gmail.com"}
INTERNAL_NAMES = {"john doe", "jane doe", "dry runner", "test"}


def is_internal(email: str | None, name: str | None = None) -> bool:
    e = (email or "").strip().lower()
    if not e or e in INTERNAL_EMAILS:
        return True
    domain = e.rsplit("@", 1)[-1]
    if domain in INTERNAL_DOMAINS or domain.endswith(".internal") or domain in ("example.com", "test.com"):
        return True
    if (name or "").strip().lower() in INTERNAL_NAMES:
        return True
    return False



def _esc(s: str) -> str:
    return (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace('"', "&quot;").replace("'", "&#39;"))


# Hubricon's one email look (BRAND.md's tokens written out, because an email
# cannot read /assets/hubricon.css; supabase/templates/magic-link.html,
# scripts/lib/email.mjs and lib/tool_email.js set the same): one sans, ink
# #0a0e17 on white, #3b4250 for what is secondary, one hairline rule #e4e7ec
# before the sign-off, the button in ink with the one radius. Blue (#0b5fff)
# is for money alone, so a letter of prose carries none.
EMAIL_FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
EMAIL_INK, EMAIL_INK_2, EMAIL_RULE = "#0a0e17", "#3b4250", "#e4e7ec"

_P = f'style="font-size:16px;color:{EMAIL_INK};margin:0 0 20px"'
_SMALL = f'style="font-size:14px;color:{EMAIL_INK_2};margin:0 0 20px"'


def _html_block(b: dict) -> str:
    if "p" in b:
        return f"  <p {_P}>{_esc(b['p'])}</p>"
    if "path" in b:
        return (f'  <p style="font-size:14px;color:{EMAIL_INK};background:#f5f6f8;border-radius:10px;'
                f'padding:10px 14px;margin:0 0 20px">{_esc(b["path"])}</p>')
    if "button" in b:
        return "\n".join([
            '  <p style="margin:0 0 10px">',
            f'    <a href="{_esc(b["url"])}"',
            f'       style="display:inline-block;background:{EMAIL_INK};color:#ffffff;text-decoration:none;'
            'padding:14px 24px;border-radius:10px;font-size:15px;font-weight:600">',
            f"      {_esc(b['button'])}",
            "    </a>",
            "  </p>",
            f'  <p {_SMALL}><a href="{_esc(b["url"])}" style="color:{EMAIL_INK_2};word-break:break-all">'
            f'{_esc(b["url"])}</a></p>',
        ])
    if "ol" in b:
        items = "\n".join(f'    <li style="margin:0 0 10px">{_esc(i)}</li>' for i in b["ol"])
        return f'  <ol style="font-size:15px;color:{EMAIL_INK};padding-left:22px;margin:0 0 20px">\n{items}\n  </ol>'
    raise ValueError(f"unknown block {b}")


def render_html(spec: dict) -> str:
    parts = [
        f'<div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:{EMAIL_FONT};'
        f'color:{EMAIL_INK};font-size:16px;line-height:1.6">',
        f'  <p style="font-size:17px;font-weight:600;letter-spacing:-0.01em;color:{EMAIL_INK};margin:0 0 28px">'
        'Hubricon</p>',
        f"  <p {_P}>{_esc(spec['greeting'])}</p>",
        *[_html_block(b) for b in spec["blocks"]],
        f'  <hr style="border:0;border-top:1px solid {EMAIL_RULE};margin:8px 0 20px">',
        f"  <p {_P}>Best,</p>",
        f'  <p style="font-size:14px;color:{EMAIL_INK};margin:0">Hagen Simmons<br>'
        f'<span style="color:{EMAIL_INK_2}">Hubricon</span></p>',
        "</div>",
    ]
    return "\n".join(parts)


def _text_block(b: dict) -> str:
    if "p" in b:
        return b["p"]
    if "path" in b:
        return f"  {b['path']}"
    if "button" in b:
        return f"  {b['url']}"
    if "ol" in b:
        return "\n".join(f"{n + 1}. {i}" for n, i in enumerate(b["ol"]))
    raise ValueError(f"unknown block {b}")


def render_text(spec: dict) -> str:
    return "\n\n".join([spec["greeting"], *[_text_block(b) for b in spec["blocks"]], "Best,\nHagen — Hubricon"])
