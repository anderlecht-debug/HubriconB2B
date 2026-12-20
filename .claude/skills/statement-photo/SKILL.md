---
name: statement-photo
description: Turn a client's photo or PDF of a bank statement (texted or emailed to Hagen) into the three-column file their upload link takes, proven complete against the balances printed on it. Use when Hagen says a client sent a photo, a picture, a PDF or "the statement", or names a client code with files in brands/<code>/inbox/.
---

# A statement from a photo

The owners Hubricon calls often cannot find their bank's CSV download. They can take a photo, or
forward the email the statement came in. This turns that into the file their upload link already
takes, and proves nothing was lost or misread. Why this exists: `docs/offer/NO_FILE.md`.

Client data never goes into git. Everything here lives under `brands/<code>/` (gitignored).

## 1. Get the pages

- **Texted to Hagen's phone:** Hagen saves the photos to `brands/<code>/inbox/<YYYY-MM>/`.
- **Emailed:** search Gmail with the connector (`from:<client's email> has:attachment newer_than:30d`),
  download each attachment into the same folder. Read nothing else in the mailbox.
- Every page of the statement must be there. Page counts are printed ("Page 2 of 4"); if one is
  missing, stop and draft Hagen a one-line text to the client asking for it. Hagen sends it.

## 2. Copy it out

Read each page. For **one account** (a statement can hold checking and savings; take the business
checking unless Hagen says otherwise), write `brands/<code>/statements/<YYYY-MM>.copied.csv`:

```
Date,Description,Amount
10/02/2026,DEPOSIT MOBILE,4200.00
10/03/2026,JOHNSTONE SUPPLY 4417,-1312.40
```

- Every transaction line, in the order printed. Money out below zero, money in above.
- Dates with the year from the statement period (statements often print only MM/DD).
- The description as printed. Leave long numbers as they are; the tool masks them.
- Skip the daily balance column, the check images section (each check is already a line above
  it) and summary boxes. Those are the usual sources of double counting.
- Write down the four printed figures: the period's first and last day, the beginning (opening)
  balance and the ending (closing) balance.

## 3. Prove it

```
node scripts/tie-statement.mjs brands/<code>/statements/<YYYY-MM>.copied.csv \
  --from 2026-10-01 --to 2026-10-31 --opening 8,000.00 --closing 13,178.28 \
  --out brands/<code>/statements/<YYYY-MM>.upload.csv
```

It writes the upload file only when the lines move the opening balance to the closing one to the
cent, every line inside the period. When it does not tie, it says by how much and what kind of
gap it is. Go back to the photo where it points: a line lost at a page break, a digit misread, a
sign the wrong way, a subtotal copied as a line.

Never change a number to make it tie unless the photo shows that number. If it still does not
tie after two full re-reads, stop: the file is marked stuck for Hagen, with the gap, and nothing
is uploaded.

Each `check:` line (two identical lines) is looked at again on the photo before going on.

## 4. Hand it over

- Hagen opens the client's upload link (the `/intake?t=` link from their welcome email) and sends
  `<YYYY-MM>.upload.csv` as their bank statement. The server reads it again on arrival
  (`lib/photo_statement.js` `verifyBankStatement`).
- The call that rests on it follows `docs/agents/INNER_LOOP.md`. Its `rests_on` names the
  statement month and the photo's page, so the owner can find the line on his own paper.

## 5. Keep the promise in the Privacy Policy

The photos show the full account number. They stay in `brands/<code>/inbox/`, Hagen's phone and
his mailbox only, never in git, never in Hubricon's storage. They are deleted with the client's
other bank files (30 days after they cancel, or at once if they ask): delete the folder, trash the
emails through the connector, and tell Hagen to delete the text thread.
