# Demo script (3–5 minutes) — The Invoice That Almost Got Paid

Record your screen with the deployed site (or `python3 -m http.server 8000` locally).
Clear the duplicate registry first (“Clear registry (demo reset)”) so the duplicate demo works.
Speak to the problem, not just the features. Timings are guides.

## 0:00–0:40 — The problem
- “A council accounts team retypes hundreds of supplier invoices a week, and one was paid twice.
  My tool reads the invoice, extracts the fields, and — the important part — tells the clerk what
  is safe to approve, what needs a human look, and what must not be paid yet.”
- Point out the privacy note: “The invoice is read in the browser. Nothing is uploaded.”

## 0:40–1:30 — Clean invoice (sample 1)
- Load sample **1. Clean invoice**. Show extracted vendor, invoice number, dates, line items, totals.
- Show the green **Safe to approve** verdict and the original text side by side.
- Edit a figure slightly to show checks re-running live, then change it back.

## 1:30–2:30 — The duplicate that almost got paid (samples 3a → 3b)
- Load **3a**, approve and record it. Show the decision log and registry entry.
- Load **3b** (the same invoice resent as a copy): red **Do not approve yet**, duplicate reason with
  the recorded date, approve button disabled.
- “This is the failure from the brief, stopped before payment.”

## 2:30–3:30 — When the numbers don’t add up (sample 4, then 5 or 7)
- Load **4. Total does not add up**: red verdict explaining subtotal + tax = 1,080 vs total 1,180.
- Load **7. Ambiguous date and currency**: amber verdict — 03/04/2026 and a bare $ need confirming;
  show that amber requires the explicit “I have checked the warnings” tick before approving.
- Optionally load **2. Messy OCR** and correct the garbled vendor name by hand.

## 3:30–4:15 — Upload and export
- Upload a real file: `sample-invoices/generated/01-clean.png` (OCR path) or any PDF you have.
  Mention PDF text layer vs OCR for scans, and the OCR confidence check.
- Export JSON/CSV and copy the summary. “This is what would feed the payment system.”

## 4:15–5:00 — Honesty and next steps
- “Extraction is PDF text/OCR plus deterministic checks — not an LLM — because council data should
  not go to a third party without agreement, and the validation layer is what makes it trustworthy.
  Known limits and test evidence are in `VERIFICATION.md`, including a bug testing caught where
  prose was read as an invoice number.”
- “With more time: check duplicates against real payment history, PO matching, and a batch queue
  sorted by verdict. Questions I’d ask the council are in the repo.”
