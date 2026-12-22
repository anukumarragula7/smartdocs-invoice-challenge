# Verification log — The Invoice That Almost Got Paid

How this was checked, what each test invoice did, and — honestly — what the tool gets wrong.
Only checks that were actually run are claimed.

## How I checked

1. **Automated tests** against the shipped parser: `node --test "tests/*.test.js"`
   (Node 24; the same `parser.js` file the browser loads, and the same
   `sample-invoices/*.txt` fixtures the demo offers).
   **Result: 17 tests, 17 pass, 0 fail.**
2. **Manual sample runs:** each sample invoice was run through `parseInvoiceText` +
   `validateInvoice` and the extracted fields and verdict inspected against the invoice text
   (the outcomes below; the automated tests now lock them in).
3. **Syntax checks:** `node --check parser.js` and `node --check app.js` — both clean.
4. **Local serving:** the folder was served with `python3 -m http.server` and `index.html`
   fetched with `curl` — HTTP 200 (see “Not yet verified” for the limits of this).
5b. **Live browser test after deployment (22 Dec 2026):** on the deployed site I loaded the
   clean sample, approved/recorded sample 3a then loaded 3b and saw the red duplicate warning,
   and uploaded the generated `01-clean.png` image — OCR extracted the vendor
   "Greenfield Office Supplies Ltd" and total 1056 correctly, matching the source invoice.
5. **Generated upload samples:** `python3 tools/generate_samples.py` (Pillow) produced PNG and
   image-based PDF versions of samples 01 and 04 in `sample-invoices/generated/`; the PNG was
   visually inspected and is legible and correctly laid out.

### Not yet verified (stated plainly)

- The **Tesseract.js OCR path has now been run end-to-end in a real browser** on the deployed
  site (generated PNG, vendor and total extracted correctly — see above). The **PDF.js
  text-layer path and scanned-PDF OCR path have not yet been run end-to-end in a real browser**;
  they follow those libraries' documented APIs, handle load failure with a clear message and a
  paste-text fallback, and are syntax-checked. OCR accuracy on poor-quality real scans is
  still unmeasured.
- No real council invoices were available; all samples are synthetic and written by me, so they
  inevitably resemble layouts the parser handles. Real supplier variety will be wider.

## Test invoices: expected vs got

All verdicts below are with “today” fixed at 22 Dec 2026 in tests, so date checks are deterministic.

| # | Sample | Expected | Got | Verdict |
|---|---|---|---|---|
| 1 | `01-clean.txt` — Greenfield Office Supplies, INV-2026-1042, £1,056.00 | All fields + 3 line items extracted; safe | Exactly that; vendor, number, dates, GBP, 880.00 + 176.00 = 1,056.00, 3 lines | **Safe to approve** |
| 2 | `02-messy-ocr.txt` — OCR-style garbling, bare `$` | Figures parse; garbled words preserved for clerk; currency flagged | Total 750.60 and 3 lines correct; vendor read as “BRIGHTSPARK ELECTRICAL SERV1CES”, description “Emergency light1ng repair” (not guessed/corrected) | **Needs a human look** (ambiguous currency) |
| 3a | `03a-duplicate-original.txt` — Northgate Catering NG-2210, £576.00 | Safe; recording it arms the duplicate guard | Safe; fingerprint stored on approve/record | **Safe to approve** |
| 3b | `03b-duplicate-resubmitted.txt` — same invoice resent as a copy | Blocked as duplicate once 3a is recorded | Blocked, reason names the recorded date; before recording 3a it is (correctly) safe | **Do not approve yet** (duplicate) |
| 4 | `04-total-mismatch.txt` — subtotal 900 + VAT 180, total says 1,180 | Blocked with both figures explained | Blocked: “Subtotal + tax = 1080.00 but the invoice total says 1180.00” | **Do not approve yet** |
| 5 | `05-missing-invoice-number.txt` — no invoice number anywhere | Blocked; duplicate check cannot run | Blocked (after the bug fix below; originally failed — see “Bugs found”) | **Do not approve yet** |
| 6 | `06-credit-note.txt` — credit note, −£300.00 | Routed as credit, not payment | Negative total extracted; flagged as credit note | **Needs a human look** |
| 7 | `07-ambiguous-date-currency.txt` — 03/04/2026, bare `$` | Both ambiguities flagged; date read as DD/MM | Issue date read as 2026-04-03 and flagged; currency assumed USD and flagged | **Needs a human look** |

Additional rule tests (not tied to a sample file): penny rounding within the 0.02 tolerance passes
while a 0.50 gap blocks; due-before-issue blocks; future issue date warns; missing vendor/total
block while missing dates warn; line items not summing to the subtotal warn; OCR confidence
95% = safe, 55% = review, 30% = blocked; money parsing (commas, symbols, accounting negatives);
date parsing across formats including rejecting 31/02/2026.

## Bugs found during development (and fixed, with regression tests)

1. **Prose captured as an invoice number.** Sample 05 contains the sentence “No invoice number
   appears anywhere on this document”, and the parser initially extracted invoice number
   **“appears”** — turning a should-be-blocked invoice green. Fix: a captured invoice number must
   contain a digit. Regression test added. This was the most important bug found: it defeated the
   duplicate guard, the exact failure in the brief.
2. **Credit-note line maths false alarm.** A credit line with positive unit price and negative
   amount was flagged “quantity × unit price ≠ amount”. Fix: compare magnitudes for line maths.
3. **`Rs. 500` money parsing returned null** (the currency-strip regex left a stray full stop).
   Fix: strip `Rs.` before generic currency codes. Found by the money-parsing test.
4. **Test command:** `node --test tests/` does not discover tests on this Node version; the
   documented command is `node --test "tests/*.test.js"`.

## Known limits found / accepted

- **OCR garbling in words is preserved, not corrected** (sample 02 vendor/description). Deliberate:
  the clerk sees what was read and fixes it; silently “correcting” a vendor name could pay the
  wrong supplier. The same applies inside numbers: `1,2O0.00` (letter O) parses as *missing*, which
  blocks approval, rather than being guessed as 1,200.00.
- **Vendor detection is heuristic** (labelled “Vendor:/Supplier:/From:” first, else first plausible
  letterhead line). A letterhead with a slogan or address first may pick the wrong line; it is
  editable and a missing vendor blocks approval.
- **Line-item shapes recognised:** `description qty unit amount`, `qty x unit amount`,
  `qty hrs @ unit amount`, and amount-only rows. Exotic tables (multi-line descriptions, discounts
  per line, tax per line) will extract partially and warn via the line-sum check.
- **One tax line assumed.** Invoices splitting tax by rate will need clerk correction.
- **Scanned multi-page PDFs:** only page 1 is OCR’d; text-layer PDFs read all pages.
- **Duplicate registry is per-browser** (`localStorage`) — a demo of the interaction, not production
  duplicate protection against real payment history.
- **Related-invoice references** (e.g. a credit note citing the original invoice number) could in
  principle be mistaken for the document’s own number if no labelled number exists; the labelled
  number wins when present, and the raw text is shown for the clerk to check.
