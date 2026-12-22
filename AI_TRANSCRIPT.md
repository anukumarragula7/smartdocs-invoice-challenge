# AI transcript / how AI was used — The Invoice That Almost Got Paid

The brief says: “Use AI. Attach your transcripts. ChatGPT, Claude, Gemini: all welcome. Share the
chat (a share link or a file) with your submission so we can see how you worked with it. Your
thinking matters more than what the AI wrote.”

This file is that account, written honestly. Where a share link to the original chat is available,
Anukumar can attach it alongside this file; this summary exists so the submission is complete either
way. Nothing below invents decisions Anukumar did not make.

## What happened

- **22 Dec 2026:** Anukumar received the SmartDocs Associate Developer — Early Careers challenge
  “The Invoice That Almost Got Paid” (Level 1, ~4–6 hours, due Thu 24 Dec 2026, 10:49 PM IST) and
  shared the full brief with his AI assistant, **Anu** (powered by Muse, a Muse model), saying the
  challenge needed to be completed. The assistant first checked whether it was a different pending
  assessment; Anukumar confirmed it was a new challenge and pasted the brief.
- **Design decision (proposed by the AI, to be reviewed by Anukumar):** a privacy-first static web
  app with no build step and no API keys — PDF text layer via PDF.js, OCR for images/scans via
  Tesseract.js in the browser, and a deterministic parser + validation rules on top. The reasoning,
  stated in the README: council invoice data should not be sent to a third-party LLM without a
  data-processing agreement; a reviewer must be able to run it free; and the trust/validation layer
  matters more than the extractor, because even a good model can produce a plausible wrong total.
  The submission explicitly does **not** claim LLM extraction.
- **What the AI built:** `index.html`, `styles.css`, `app.js`, `parser.js` (shared between browser
  and Node tests), 8 sample invoices across 7 scenarios, a Pillow script generating PNG/PDF upload
  samples, 17 automated tests, and the documentation set (README following the brief’s template,
  `QUESTIONS_AND_ASSUMPTIONS.md`, `VERIFICATION.md`, `DEMO_SCRIPT.md`, `SUBMISSION_SUMMARY.md`).
- **What the AI ran and fixed:** the test suite and sample runs exposed real bugs, which were fixed
  with regression tests — most importantly, prose (“No invoice number appears…”) being captured as
  invoice number “appears”, which would have defeated the duplicate guard. Others: credit-note line
  maths false alarm, `Rs. 500` money parsing, and the correct `node --test` invocation. Details are
  in `VERIFICATION.md`.
- **What the AI did not do:** it did not publish anything to GitHub or Vercel, create accounts, or
  submit the challenge. It also did not verify the PDF/OCR paths end-to-end in a real browser, and
  says so in `VERIFICATION.md` rather than claiming otherwise.

## What remains Anukumar’s to review and decide

1. Read the README, questions/assumptions, and verification log; change anything that does not
   reflect his thinking — he is responsible for every line submitted.
2. Run the app locally, try the samples (especially the duplicate scenario, 3a → 3b), and test a
   real PDF/image upload in his browser; note any OCR surprises honestly in `VERIFICATION.md`.
3. Connect GitHub, push the repo, and connect Vercel (or GitHub Pages) to deploy; paste the live
   link into the README where marked TODO.
4. Record the 3–5 minute demo using `DEMO_SCRIPT.md` and paste the link into the README.
5. Attach this transcript (and a chat share link if available), then submit before
   **Thu 24 Dec 2026, 10:49 PM IST** and complete the short AI challenge review afterwards.

## My thinking, in brief (for Anukumar to edit into his own words)

The interesting problem in this brief is not extraction, it is trust: a clerk needs to know what is
safe to approve, what needs a look, and what must not be paid — especially the duplicate that caused
the original double payment. So the tool spends as much effort on cross-checks, plain-English
reasons, and the duplicate guard as on reading the invoice, and it gets more cautious — never more
confident — when extraction is uncertain.
