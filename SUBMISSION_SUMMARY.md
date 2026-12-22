# Submission summary draft — SmartDocs Associate Developer (Early Careers)

For the portal’s two required parts: **Repo link** and **Summary**.
Replace the TODO placeholders before submitting. Due Thu 24 Dec 2026, 10:49 PM IST.

## Repo link
https://github.com/anukumarragula7/smartdocs-invoice-challenge

## Live link / demo
- Live demo: https://smartdocs-invoice-challenge-indol.vercel.app
- Demo video (3–5 min): TODO (Anukumar): paste the recording link here.

## Summary (paste into the portal, edit into your own words)

I built **Invoice Checker**, a privacy-first static web app for “The Invoice That Almost Got Paid”.
A clerk uploads an invoice (PDF, image, or text — or uses the built-in samples), and the tool
extracts vendor, invoice number, dates, line items, subtotal, tax and total, then gives a
plain-English trust verdict: **Safe to approve**, **Needs a human look**, or **Do not approve yet**,
with reasons. Checks include line items vs subtotal, subtotal + tax vs total (0.02 rounding
tolerance), missing identifiers, date logic, ambiguous dates/currency, credit notes, OCR
confidence, and a duplicate guard: once an invoice is recorded, resubmitting the same vendor +
invoice number + total is blocked in red — the double-payment failure from the brief.

Extraction runs entirely in the browser (PDF.js text layer; Tesseract.js OCR for scans) with a
deterministic, testable parser and validation layer on top — deliberately not a hosted LLM, because
council supplier data should not go to a third party without agreement, a reviewer should be able to
run it free with no API key, and the validation layer is what makes any extractor trustworthy.
Every field is editable next to the original text, checks re-run live, amber needs explicit
confirmation, and red disables approval. Corrected data exports as JSON/CSV.

Evidence: 8 sample invoices across 7 scenarios (clean, messy OCR, duplicate pair, total mismatch,
missing invoice number, credit note, ambiguous date/currency), 17 automated tests passing against
the shipped parser, and an honest verification log including bugs testing caught and fixed (e.g.
prose initially captured as an invoice number), live-browser checks after deployment (clean
sample, duplicate blocked red, uploaded image OCR extracting vendor and total correctly), and what
was not verified (PDF text-layer path end-to-end in a real browser). Questions for the council and the assumptions made instead are documented in the repo.

AI use: as the brief welcomes, I used my AI assistant (Anu, powered by Muse) openly — I shared the
brief, it proposed the design and wrote the code/tests/docs, and I reviewed, deployed, recorded the
demo and submitted. The full transcript summary is attached as `AI_TRANSCRIPT.md` in the repo.

## Pre-submit checklist (Anukumar)
- [x] Try samples on the live site and test one real image upload (OCR vendor/total correct)
- [x] Push to GitHub (public), deploy on Vercel, paste links into README + above
- [ ] Record 3–5 minute demo (`DEMO_SCRIPT.md`), paste link into README
- [ ] Attach AI transcript / chat share link as the brief requests
- [ ] Submit before Thu 24 Dec 2026, 10:49 PM IST; then complete the ~10-minute AI challenge review
