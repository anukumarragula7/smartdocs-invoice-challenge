'use strict';
/*
 * Run from the repo root:  node --test tests/
 * These tests load the same parser.js the browser runs, and the same
 * sample-invoices/*.txt fixtures the demo offers, so a green run is
 * evidence about the shipped tool, not a copy of it.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const parser = require('../parser.js');

const TODAY = '2026-12-22'; // fixed "today" so date checks are deterministic

function sample(name) {
  const text = fs.readFileSync(path.join(__dirname, '..', 'sample-invoices', name), 'utf8');
  return parser.parseInvoiceText(text);
}
function verdictOf(data, options) {
  return parser.validateInvoice(data, Object.assign({ today: TODAY }, options || {}));
}
function codes(result) { return result.reasons.map((r) => r.code); }

test('clean invoice extracts every field and is safe to approve', () => {
  const data = sample('01-clean.txt');
  assert.equal(data.vendor, 'Greenfield Office Supplies Ltd');
  assert.equal(data.invoiceNumber, 'INV-2026-1042');
  assert.equal(data.issueDate, '2026-12-15');
  assert.equal(data.dueDate, '2027-01-14');
  assert.equal(data.currency, 'GBP');
  assert.equal(data.subtotal, 880);
  assert.equal(data.tax, 176);
  assert.equal(data.total, 1056);
  assert.equal(data.lineItems.length, 3);
  assert.deepEqual(data.lineItems[0], {
    description: 'Office chairs', quantity: 4, unitPrice: 125, amount: 500
  });
  assert.equal(verdictOf(data).verdict, 'safe');
});

test('messy OCR-style invoice parses figures but flags the bare $ currency', () => {
  const data = sample('02-messy-ocr.txt');
  assert.equal(data.invoiceNumber, 'BS-8841');
  assert.equal(data.total, 750.6);
  assert.equal(data.lineItems.length, 3);
  // Known limit, asserted so it cannot silently change: OCR garbling in
  // words is preserved for the clerk to correct, not guessed at.
  assert.match(data.vendor, /SERV1CES/);
  const result = verdictOf(data);
  assert.equal(result.verdict, 'review');
  assert.ok(codes(result).includes('ambiguous-currency'));
});

test('duplicate guard blocks a resubmitted invoice once the original is recorded', () => {
  const original = sample('03a-duplicate-original.txt');
  const resubmitted = sample('03b-duplicate-resubmitted.txt');
  assert.equal(verdictOf(original).verdict, 'safe');
  assert.equal(parser.fingerprint(original), parser.fingerprint(resubmitted));

  const registry = [{
    fingerprint: parser.fingerprint(original),
    recordedAt: '22 Dec 2026, 12:00'
  }];
  const result = verdictOf(resubmitted, { registry });
  assert.equal(result.verdict, 'blocked');
  assert.ok(codes(result).includes('duplicate'));
  assert.match(result.reasons[0].message, /already recorded on 22 Dec 2026/);
});

test('a different total from the same vendor is not flagged as a duplicate', () => {
  const original = sample('03a-duplicate-original.txt');
  const other = Object.assign({}, original, { invoiceNumber: 'NG-2211', total: 600 });
  const registry = [{ fingerprint: parser.fingerprint(original), recordedAt: 'x' }];
  assert.ok(!codes(verdictOf(other, { registry })).includes('duplicate'));
});

test('total mismatch is blocked with both figures explained', () => {
  const data = sample('04-total-mismatch.txt');
  const result = verdictOf(data);
  assert.equal(result.verdict, 'blocked');
  assert.ok(codes(result).includes('total-mismatch'));
  assert.match(result.reasons[0].message, /1080\.00/);
  assert.match(result.reasons[0].message, /1180\.00/);
});

test('missing invoice number is blocked (duplicate check cannot run)', () => {
  const data = sample('05-missing-invoice-number.txt');
  assert.equal(data.invoiceNumber, '');
  const result = verdictOf(data);
  assert.equal(result.verdict, 'blocked');
  assert.ok(codes(result).includes('missing-invoice-number'));
});

test('prose mentioning "invoice number" is not captured as a number', () => {
  // Regression test: this exact sentence used to yield invoice number
  // "appears". See VERIFICATION.md.
  const data = parser.parseInvoiceText('Acme Ltd\nNo invoice number appears on this document.\nTotal Due: £10.00');
  assert.equal(data.invoiceNumber, '');
});

test('credit note is routed for review, not treated as a payment', () => {
  const data = sample('06-credit-note.txt');
  assert.equal(data.total, -300);
  assert.equal(data.meta.isCreditNote, true);
  const result = verdictOf(data);
  assert.equal(result.verdict, 'review');
  assert.ok(codes(result).includes('credit-note'));
  // Positive unit price with negative line amount must not also flag maths.
  assert.ok(!codes(result).includes('line-maths'));
});

test('ambiguous slash date and bare $ are both flagged for review', () => {
  const data = sample('07-ambiguous-date-currency.txt');
  assert.equal(data.issueDate, '2026-04-03'); // read as DD/MM/YYYY
  assert.equal(data.meta.ambiguousIssueDate, true);
  const result = verdictOf(data);
  assert.equal(result.verdict, 'review');
  assert.ok(codes(result).includes('ambiguous-date'));
  assert.ok(codes(result).includes('ambiguous-currency'));
});

test('penny rounding within tolerance passes; larger gaps do not', () => {
  const base = sample('01-clean.txt');
  const rounding = Object.assign({}, base, { total: 1056.01 });
  assert.equal(verdictOf(rounding).verdict, 'safe');
  const wrong = Object.assign({}, base, { total: 1056.5 });
  assert.equal(verdictOf(wrong).verdict, 'blocked');
});

test('due date before issue date is blocked', () => {
  const data = Object.assign({}, sample('01-clean.txt'), { dueDate: '2026-12-01' });
  const result = verdictOf(data);
  assert.equal(result.verdict, 'blocked');
  assert.ok(codes(result).includes('due-before-issue'));
});

test('future issue date needs review', () => {
  const data = Object.assign({}, sample('01-clean.txt'), {
    issueDate: '2027-06-01', dueDate: '2027-07-01'
  });
  const result = verdictOf(data);
  assert.equal(result.verdict, 'review');
  assert.ok(codes(result).includes('future-issue-date'));
});

test('missing vendor and missing total are blocked; missing dates need review', () => {
  const noVendor = verdictOf(Object.assign({}, sample('01-clean.txt'), { vendor: '' }));
  assert.equal(noVendor.verdict, 'blocked');
  assert.ok(codes(noVendor).includes('missing-vendor'));

  const noTotal = verdictOf(Object.assign({}, sample('01-clean.txt'), { total: null }));
  assert.equal(noTotal.verdict, 'blocked');
  assert.ok(codes(noTotal).includes('missing-total'));

  const noDates = verdictOf(Object.assign({}, sample('01-clean.txt'), { issueDate: '', dueDate: '' }));
  assert.equal(noDates.verdict, 'review');
  assert.ok(codes(noDates).includes('missing-issue-date'));
  assert.ok(codes(noDates).includes('missing-due-date'));
});

test('line items that do not sum to the subtotal need review', () => {
  const data = sample('01-clean.txt');
  data.lineItems = data.lineItems.slice(0, 2); // drop the toner line
  const result = verdictOf(data);
  assert.equal(result.verdict, 'review');
  assert.ok(codes(result).includes('lines-vs-subtotal'));
});

test('low OCR confidence is flagged; very low OCR is blocked', () => {
  const data = sample('01-clean.txt');
  assert.equal(verdictOf(data, { ocrConfidence: 95 }).verdict, 'safe');
  const low = verdictOf(data, { ocrConfidence: 55 });
  assert.equal(low.verdict, 'review');
  assert.ok(codes(low).includes('low-ocr'));
  const veryLow = verdictOf(data, { ocrConfidence: 30 });
  assert.equal(veryLow.verdict, 'blocked');
  assert.ok(codes(veryLow).includes('very-low-ocr'));
});

test('money parsing handles commas, symbols, and accounting negatives', () => {
  assert.equal(parser.parseMoney('£1,056.00'), 1056);
  assert.equal(parser.parseMoney('(300.00)'), -300);
  assert.equal(parser.parseMoney('-£50.00'), -50);
  assert.equal(parser.parseMoney('Rs. 500'), 500);
  // Letter-O OCR garbling is deliberately NOT guessed at.
  assert.equal(parser.parseMoney('1,2O0.00'), null);
  assert.equal(parser.parseMoney(''), null);
});

test('date parsing covers the formats suppliers actually use', () => {
  assert.deepEqual(parser.parseDateToken('15 Dec 2026'), { iso: '2026-12-15', ambiguous: false });
  assert.deepEqual(parser.parseDateToken('December 15, 2026'), { iso: '2026-12-15', ambiguous: false });
  assert.deepEqual(parser.parseDateToken('2026-12-15'), { iso: '2026-12-15', ambiguous: false });
  assert.deepEqual(parser.parseDateToken('15/12/2026'), { iso: '2026-12-15', ambiguous: false });
  assert.deepEqual(parser.parseDateToken('03/04/2026'), { iso: '2026-04-03', ambiguous: true });
  assert.equal(parser.parseDateToken('31/02/2026').iso, null); // not a real date
});
