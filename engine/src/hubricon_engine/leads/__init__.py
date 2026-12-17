"""The list engine (docs/history/SPEC.md section 13.1, task 9a): Hagen's call list, built every night.

Hagen calls 300 new businesses a day; if the list runs dry, his day stops. This keeps a buffer of
qualified wholesale distributors, one metro at a time, starting in Dallas-Fort Worth, and refills it
every night. It reuses the sourcing pipeline's stages and rules (engine/.../sourcing/): discover,
qualify, contact, promote; published contact details only; nothing sent by the pipeline. What
changes is where the businesses come from and how they qualify.

    sources.py   where businesses come from: the Texas Comptroller's sales-tax permit holders
                 (data.texas.gov, free, with each outlet's NAICS code), a trade or chamber directory
                 saved as a CSV, and the Google Places API inside a daily cap set below its free allowance
    website.py   finding a business's own website and reading it: the published phone, the owner's
                 name, what it sells and to whom, an ordering app, the signals that qualify it
    criteria.py  who qualifies, every threshold in one table so it is easy to tune
    metros.py    the metros, their counties and their time zone
    refill.py    the nightly pass: read, qualify, de-duplicate, find each lead's biggest local
                 competitor and one true fact about it, write, and count the buffer in days
    store.py     the database (call_leads, lead_cursors, suppressions) and a memory twin for tests

Run: `hubricon leads refill --metro dfw` (nightly, .github/workflows/leads.yml) and
`hubricon leads status`.
"""
