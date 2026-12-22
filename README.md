# The Invoice That Almost Got Paid: Anukumar Ragula

**Live demo:** https://smartdocs-invoice-challenge-indol.vercel.app
**Demo video:** _TODO (Anukumar): paste the 3–5 minute recording link here (script in `DEMO_SCRIPT.md`)._

A small, privacy-first web tool that reads a supplier invoice, extracts the fields a clerk
needs (vendor, invoice number, dates, line items, subtotal, tax, total), and gives a plain-English
trust verdict — **Safe to approve**, **Needs a human look**, or **Do not approve yet** — with the
reasons listed. It also guards against the failure in the brief: once an invoice is recorded,
submitting the same vendor + invoice number + total again is flagged red as a possible duplicate.

## The problem, in my words

A city council accounts team receives hundreds of supplier invoices a week as PDFs and scans and
retypes them into the payment system. Retyping is slow, and mistakes slip through — last month one
invoice was paid twice.

The real problem is not just “read the invoice automatically”. It is **trust**: a clerk who cannot
tell which extracted values are safe and which are doubtful will either re-check everything (no time
saved) or trust everything (the double payment happens again). So the tool has three jobs:

1. Extract the structured fields so nobody retypes them.
2. Cross-check them against each other (line items vs subtotal, subtotal + tax vs total, dates,
   currency, missing identifiers) and say clearly what is safe, what needs a look, and what must
   not be paid yet — with reasons a non-technical clerk can act on.
3. Remember what has already been recorded, so the same invoice arriving twice is stopped before
   payment, not discovered after it.

The clerk stays in control throughout: every extracted field is editable, the original text read
from the invoice is shown side by side, checks re-run live on every edit, amber verdicts require an
explicit “I have checked the warnings” confirmation, and red verdicts disable the approve button.

## Questions I asked (and the answers), and questions I'd still ask

I did not have a route to the council during the challenge window, so no answers were received;
the full list is in [`QUESTIONS_AND_ASSUMPTIONS.md`](QUESTIONS_AND_ASSUMPTIONS.md), with the
assumption I made instead for each question. The questions that would most change the design:

- **What payment system must this feed, and in what format?** (Assumed: JSON/CSV export is enough
  for a first version; the export shape is deliberately simple and documented in the code.)
- **How far back does duplicate checking need to look, and can the tool see payment history?**
  (Assumed: no access in this demo, so the registry is local to the browser; in production it must
  be the council’s real payment history, checked server-side.)
- **Is there purchase-order matching (2-way/3-way), and approval thresholds by amount or vendor?**
  (Assumed: out of scope for this version; the verdict reasons list is where those checks would slot in.)
- **Which tax regimes, currencies, and languages actually arrive?** (Assumed: VAT/GST-style single
  tax line, GBP/EUR/USD/INR, English, DD/MM/YYYY dates — each assumption is flagged in the UI when
  it is uncertain, e.g. a bare “$” or an ambiguous 03/04/2026.)
- **Data protection: may invoice data leave council devices, and how long is it kept?**
  (Assumed: safest answer — nothing leaves the browser in this version. See design choices below.)

## Assumptions I made

- **One invoice at a time, one clerk, human approves.** The tool advises; it never pays.
- **Dates are DD/MM/YYYY** when written with slashes (UK council context), but any date that could
  be read two ways is flagged amber for the clerk to confirm rather than silently guessed.
- **A bare “$” is probably USD** but could be AUD/CAD/NZD, so it is flagged amber. “£”/“€”/“₹” and
  explicit currency codes are taken at face value; no currency at all is flagged amber.
- **Arithmetic tolerance is 0.02** (two pennies/cents). Suppliers round per line, so subtotal + tax
  may legitimately differ from the total by a penny; anything larger means a misread digit or a
  wrong invoice and blocks approval. Line-item sums use the same tolerance but only warn (amber),
  because a missed line during extraction is common and the clerk can add it.
- **Missing invoice number or total blocks approval (red)**, because without an invoice number the
  duplicate check — the headline failure — cannot run, and without a total there is nothing safe to
  pay. Missing vendor is also red. Missing dates, subtotal, currency, or line items warn (amber).
- **Credit notes / negative totals are not payments.** They are flagged amber and routed as credits
  against the original invoice.
- **Duplicate = same vendor + invoice number + total + issue date.** Same vendor and amount with a
  different invoice number (e.g. a monthly retainer) is not flagged.
- **English-language invoices with a recognisable layout** (labelled totals, line-item rows). Highly
  unusual layouts will extract partially and rely on the clerk correcting fields — by design, the
  verdict gets more cautious, not more confident, when extraction is weak.

## What I built and how to run it

A static web app — no build step, no server, no API keys — so any reviewer can run it free and it
deploys to any static host:

| File | What it is |
|---|---|
| `index.html` | Page structure: upload, samples, editable fields, verdict, export |
| `styles.css` | Accessible styling (labels, focus states, colour **and** text for verdicts) |
| `parser.js` | Deterministic invoice parser + trust checks. Runs in the browser **and** in Node, so tests exercise the shipped code |
| `app.js` | UI wiring: upload/drag-drop/paste, PDF + OCR reading, registry, export |
| `sample-invoices/` | 8 sample invoices (7 scenarios) as `.txt`, plus generated PNG/PDF versions |
| `tests/parser.test.js` | 17 automated tests (`node:test`, no dependencies) |
| `VERIFICATION.md` | Honest test log: expected vs got, bugs found and fixed, known limits |
| `QUESTIONS_AND_ASSUMPTIONS.md` | Questions for the council + the assumption made for each |
| `AI_TRANSCRIPT.md` | How AI tools were used, and what I still need to review/decide |
| `DEMO_SCRIPT.md`, `SUBMISSION_SUMMARY.md` | Recording script and portal summary draft |

**Run it:** open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

Built-in samples, paste-text, and `.txt` upload work fully offline. PDF/image reading loads two
libraries from CDN (PDF.js and Tesseract.js), so those paths need an internet connection the first
time; if they cannot load, the app says so and points you to paste-text/samples instead of failing
silently. Try the samples in order — sample 3 is the duplicate scenario: approve 3a, then load 3b.

**Run the tests** (Node 18+):

```sh
node --test "tests/*.test.js"
```

### Design choices and trade-offs

**Privacy-first, in-browser extraction.** PDFs are read via their text layer (PDF.js); images and
scanned PDFs are OCR’d in the browser (Tesseract.js, an AI OCR engine). The invoice never leaves the
clerk’s device, there is no API key to leak or pay for, and a reviewer can run the whole thing free.
On top of the extracted text sits a **deterministic parser + validation rules** (`parser.js`): every
field can be traced to a line of the raw text shown next to it, and every verdict reason is an
explicit, testable rule. I want to be honest about what this is and is not: **it is not LLM
extraction.** A hosted vision-LLM/document-AI service would likely read messy layouts better, but it
would send council supplier data to a third party, need an API key and a data-processing agreement,
cost money per invoice, and could still hallucinate a plausible-but-wrong total — which is why the
validation layer matters more than the extractor. In production I would put a council-approved
document-AI service behind the same parser interface and the same trust checks, and keep the
“show your working, flag uncertainty, human approves” behaviour. The trade-off accepted here:
unusual layouts extract less well, in exchange for privacy, zero running cost, and full inspectability.

**Cautious by default.** Uncertainty becomes an amber/red reason, never a silent guess: OCR letter
garbling inside a number (e.g. `1,2O0.00`) is *not* “corrected” into a total; ambiguous dates and
currencies are flagged; low OCR confidence warns, very low OCR blocks and asks for a clearer copy.

**Duplicate guard where the failure happened.** Recording an invoice stores its fingerprint
(vendor + invoice number + total + date) in `localStorage`; re-submitting it is a red stop with the
date it was recorded. “Record without approving” exists for invoices that must be logged but not yet
paid, and the registry can be cleared for demo purposes. This is a demo-scale registry — production
needs the real payment history (see questions doc).

**Export, not integration.** Corrected data exports as JSON or CSV, plus a one-line copyable summary.
That is the honest scope for a few hours without knowing the council’s payment system.

### Deploying (free static hosting)

- **Vercel:** import the GitHub repo, framework preset “Other”, no build command, output directory
  `.` (the repo root). Every push then deploys automatically.
- **GitHub Pages:** repo Settings → Pages → deploy from branch `main`, folder `/ (root)`.
- Either way there are no environment variables or secrets to configure.

### Known limits

- Layouts far from the samples (multi-column tables, tax broken into several lines, totals split
  across pages) will extract partially; the clerk corrects fields and the verdict reflects the gaps.
- Multi-page scanned PDFs: only page 1 is OCR’d in this version (text-layer PDFs read all pages).
- The duplicate registry is per-browser (`localStorage`): clearing site data or switching machines
  loses it. It proves the interaction, not production duplicate protection.
- OCR quality depends on scan quality and the Tesseract.js English model; handwriting is out of scope.
- No purchase-order matching, bank-detail checks, approval thresholds, or user accounts/audit trail
  beyond the on-screen decision log — all listed as questions/next steps rather than half-built.

## How I checked it works

Full detail in [`VERIFICATION.md`](VERIFICATION.md). In short: 17 automated tests cover every sample
invoice and every verdict rule (clean, messy OCR-style, duplicate pair, total mismatch, missing
invoice number, credit note, ambiguous date/currency, rounding tolerance, date logic, OCR-confidence
thresholds, money/date parsing). Testing found and fixed real bugs — e.g. the prose “No invoice
number appears…” was initially captured as invoice number “appears” — each now has a regression test.
The sample invoices are also built into the app so a reviewer can reproduce every verdict by hand.
After deploying, I tested the live site in a real browser: the clean sample, the duplicate
scenario (3a recorded, 3b blocked red), and an uploaded invoice image whose vendor and total OCR
extracted correctly. The PDF text-layer path is implemented against the PDF.js CDN and
syntax-checked but not yet end-to-end verified in a browser; that is stated plainly in
`VERIFICATION.md` rather than claimed.

## How I used AI tools

AI use was explicitly welcomed by the brief, and I used it openly. I (Anukumar) shared the challenge
brief with my AI assistant (Anu, powered by Muse) on 22 Dec 2026 and asked for it to be completed;
the assistant proposed the privacy-first static design, wrote the code, samples, tests and docs, ran
the tests, and fixed the bugs they exposed. I am responsible for reviewing the result, connecting
GitHub/Vercel, deploying, recording the demo, and submitting. The full, honest account — including
what the AI decided, what it got wrong during development, and what remains my decision — is in
[`AI_TRANSCRIPT.md`](AI_TRANSCRIPT.md), which I will attach with the submission as requested.

## What I'd do next with more time

1. **Real duplicate protection:** check against the council’s payment history server-side, including
   near-duplicates (same amount/vendor, invoice number differing by one character — a classic
   fraud/error pattern), with a defined look-back window.
2. **Better extraction behind the same trust layer:** a council-approved document-AI/vision model for
   layout-heavy invoices, keeping deterministic validation and uncertainty flags on top; measure
   field-level accuracy on a labelled set of real (anonymised) invoices before trusting it.
3. **Purchase-order matching and approval rules:** 2/3-way match, amount thresholds, new-vendor and
   changed-bank-details warnings (a major payment-fraud vector this version does not touch).
4. **Batch queue for hundreds of invoices:** bulk upload, sort by verdict so clerks clear greens
   fast and spend time on ambers/reds, with an audit log of who approved what and why.
5. **Feedback loop:** when a clerk corrects a field, log the correction (with permission) to learn
   each supplier’s layout and improve extraction where it actually fails.

## Demo: <link to a 3–5 minute video>

_TODO (Anukumar): record using `DEMO_SCRIPT.md` and paste the link here, replacing this line’s
placeholder. If deployment is not possible in time, this recording is the fallback the brief allows._
