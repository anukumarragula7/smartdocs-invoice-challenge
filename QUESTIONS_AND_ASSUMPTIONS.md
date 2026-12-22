# Questions & Assumptions — The Invoice That Almost Got Paid

I did not have a route to ask the council during the challenge window, so none of these questions
have answers yet. For each one I state the assumption I built on instead, and what would change if
the real answer differs. They are ordered roughly by how much they would change the design.

## 1. Payment system and integration
- **Ask:** What system do clerks retype invoices into today? Is there an API, a CSV/import format,
  or a required field set (cost codes, PO numbers, payment terms)? Who owns that integration?
- **Assumed:** No integration in v1; export corrected data as JSON/CSV plus a copyable summary.
- **If different:** The export shape would be replaced by the real import format/API, and field
  validation would mirror that system’s rules (e.g. mandatory cost code would become a red check).

## 2. Duplicate definition and payment history
- **Ask:** What counts as a duplicate — exact vendor + invoice number + total, or also
  near-duplicates (same amount, invoice number off by one character, same invoice re-sent as a
  “copy”)? How far back must we check? Can the tool query payment history, or only invoices it has
  seen itself? What happened in last month’s double payment — resubmission, retyping error, or
  two systems?
- **Assumed:** Exact fingerprint (vendor + invoice number + total + issue date), checked against a
  local registry of invoices recorded in this browser.
- **If different:** Production must check the real payment history server-side with an agreed
  look-back window; near-duplicate matching would be added as an amber warning.

## 3. Purchase orders and approval rules
- **Ask:** Are invoices matched to purchase orders (2-way/3-way match with goods receipt)? Are there
  approval thresholds by amount, vendor, or department? Who may approve, and is a second approver
  needed above a limit?
- **Assumed:** No PO matching or thresholds; a single clerk approves, with amber requiring explicit
  confirmation and red blocking approval.
- **If different:** PO mismatch and over-threshold would become verdict reasons; approval would need
  user accounts and roles.

## 4. Tax, currency, language, and date conventions
- **Ask:** Which tax regimes appear (VAT rates, GST, reverse charge, zero-rated lines, tax split
  across lines)? Which currencies, and are exchange rates needed? Which languages? Are dates always
  DD/MM/YYYY?
- **Assumed:** One tax line (VAT/GST/sales tax), GBP/EUR/USD/INR, English, DD/MM/YYYY with ambiguity
  flagged. A bare “$” is assumed USD but flagged.
- **If different:** Multi-rate tax needs per-line tax handling; other languages need OCR language
  packs and label dictionaries; currency conversion needs a rate source and a policy date.

## 5. Data protection, retention, and hosting
- **Ask:** May invoice data (supplier bank details, personal data) leave council devices or be
  processed by a third-party AI service? What data-processing agreement, retention period, and
  audit requirements apply? Where must the tool be hosted?
- **Assumed:** The safest position — extraction runs entirely in the browser, nothing is uploaded,
  and the only stored data is the local duplicate fingerprint.
- **If different:** A council-approved document-AI service could improve extraction on messy layouts,
  behind the same validation layer; retention/audit would be designed to policy.

## 6. Volume, turnaround, and who corrects
- **Ask:** “Hundreds a week” — peak days? Same-day payment deadlines or early-payment discounts?
  Who corrects extraction errors, and how much correction time is acceptable before it is faster to
  retype? What accuracy would make clerks trust a green verdict?
- **Assumed:** One invoice at a time, clerk corrects inline, verdicts are cautious so greens are
  trustworthy.
- **If different:** At real volume this needs a batch queue sorted by verdict, bulk actions for
  greens, and measured field-level accuracy targets agreed with the team.

## 7. Supplier and bank-detail fraud checks
- **Ask:** Should the tool verify supplier bank details against a master list and warn when they
  change (a common invoice-fraud pattern)? Is there an approved-supplier list?
- **Assumed:** Out of scope for v1; vendor is extracted and shown, not verified.
- **If different:** Changed bank details / unknown vendor would become red/amber checks — arguably
  as important as the duplicate guard.

## 8. Credit notes, part-payments, and exceptions
- **Ask:** How are credit notes, part-payments, disputed invoices, and invoices without PO numbers
  handled today? Who can override a red verdict, and how is that recorded?
- **Assumed:** Credit notes/negatives are flagged amber and routed as credits, not payments; red
  cannot be overridden in the tool.
- **If different:** Exception workflows and an override-with-reason audit trail would be needed.

## 9. Accessibility and devices
- **Ask:** What devices/browsers do clerks use? Any specific accessibility standard (e.g. WCAG 2.2 AA)
  or assistive technology to support?
- **Assumed:** Modern browser, responsive layout, labelled controls, visible focus, verdicts conveyed
  by text as well as colour.
- **If different:** Formal accessibility audit and testing with the actual assistive tech in use.
