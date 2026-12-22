/*
 * parser.js — deterministic invoice text parser + trust checks.
 * Works in the browser (window.InvoiceParser) and in Node (module.exports),
 * so the exact code the clerk runs is the code the tests run.
 *
 * Design note: extraction here is rules over text (PDF text layer or OCR
 * output). It is deliberately inspectable: every field can be traced to a
 * line of the raw text shown next to it in the UI. See README.md for why
 * a hosted vision-LLM/document-AI service was not used in this submission.
 */
(function (global) {
  'use strict';

  var TOLERANCE = 0.02; // currency units; allows per-line rounding to pennies

  var MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9,
    oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function toISODate(y, m, d) {
    if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }

  /*
   * Parse one date token. Returns { iso, ambiguous } or null.
   * Slash dates are assumed DD/MM/YYYY (UK council context — see
   * QUESTIONS_AND_ASSUMPTIONS.md) but flagged ambiguous when the swapped
   * reading is also a valid date, because 03/04 could be 3 Apr or 4 Mar.
   */
  function parseDateToken(token) {
    if (!token) return null;
    var t = String(token).trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
    var m;

    // 2026-12-15
    m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return { iso: toISODate(+m[1], +m[2], +m[3]), ambiguous: false };

    // 15 Dec 2026 / 15 December 2026
    m = t.match(/^(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]{3,9}) (\d{4})$/);
    if (m && MONTHS[m[2].toLowerCase()]) {
      return { iso: toISODate(+m[3], MONTHS[m[2].toLowerCase()], +m[1]), ambiguous: false };
    }

    // Dec 15 2026 / December 15 2026
    m = t.match(/^([A-Za-z]{3,9}) (\d{1,2})(?:st|nd|rd|th)? (\d{4})$/);
    if (m && MONTHS[m[1].toLowerCase()]) {
      return { iso: toISODate(+m[3], MONTHS[m[1].toLowerCase()], +m[2]), ambiguous: false };
    }

    // 15/12/2026 or 15-12-2026 or 15.12.2026 (assumed DD/MM/YYYY)
    m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
    if (m) {
      var a = +m[1], b = +m[2], y = +m[3];
      var iso = toISODate(y, b, a);
      if (!iso && a <= 12) {
        // DD/MM reading impossible (e.g. 12/25/2026): fall back to MM/DD,
        // but still flag it — the format on this invoice is not DD/MM.
        return { iso: toISODate(y, a, b), ambiguous: true };
      }
      return { iso: iso, ambiguous: a <= 12 && b <= 12 && a !== b };
    }
    return null;
  }

  var DATE_TOKEN = '(\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}(?:st|nd|rd|th)?\\s+[A-Za-z]{3,9}\\s+\\d{4}|[A-Za-z]{3,9}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}[\\/.\\-]\\d{1,2}[\\/.\\-]\\d{4})';

  function findLabelledDate(text, labels) {
    for (var i = 0; i < labels.length; i++) {
      var re = new RegExp(labels[i] + '\\s*[:#]?\\s*' + DATE_TOKEN, 'i');
      var m = text.match(re);
      if (m) {
        var parsed = parseDateToken(m[1]);
        if (parsed && parsed.iso) return parsed;
      }
    }
    return null;
  }

  /*
   * Parse a money token: "£1,234.56", "(123.45)" (accounting negative),
   * "-123.45", "123.45-", "Rs. 500". Returns a number or null.
   * Deliberately does NOT guess at OCR letter substitutions inside numbers
   * (e.g. "1,2O0.00" with a letter O): a silently "corrected" total is
   * worse than a flagged missing one. See VERIFICATION.md.
   */
  function parseMoney(token) {
    if (token === null || token === undefined || token === '') return null;
    if (typeof token === 'number') return isFinite(token) ? token : null;
    var t = String(token).trim();
    var negative = false;
    if (/^\(.*\)$/.test(t)) { negative = true; t = t.slice(1, -1); }
    t = t.replace(/[£€$₹]/g, '')
         .replace(/\bRs\.?\s*/gi, '')
         .replace(/\b(GBP|USD|EUR|INR)\b/gi, '')
         .replace(/,/g, '')
         .trim();
    if (/-$/.test(t)) { negative = true; t = t.slice(0, -1).trim(); }
    if (/^-/.test(t)) { negative = true; t = t.slice(1).trim(); }
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    var value = parseFloat(t);
    return negative ? -value : value;
  }

  var MONEY_TOKEN = '(\\(?-?[£€$₹]?\\s*[\\d,]+\\.\\d{2}\\)?|\\(?-?[£€$₹]\\s*[\\d,]+\\)?)';

  function findLabelledMoney(lines, labelPatterns) {
    var found = null;
    for (var i = 0; i < lines.length; i++) {
      for (var j = 0; j < labelPatterns.length; j++) {
        var re = new RegExp('^\\s*' + labelPatterns[j] + '\\b[^\\d(£€$₹-]*' + MONEY_TOKEN + '\\s*$', 'i');
        var m = lines[i].match(re);
        if (m) {
          var value = parseMoney(m[1]);
          if (value !== null) found = value; // last match wins (totals sit at the foot)
        }
      }
    }
    return found;
  }

  function detectCurrency(text) {
    var code = text.match(/\b(GBP|USD|EUR|INR)\b/);
    if (code) return { currency: code[1], ambiguous: false };
    if (text.indexOf('£') !== -1) return { currency: 'GBP', ambiguous: false };
    if (text.indexOf('€') !== -1) return { currency: 'EUR', ambiguous: false };
    if (text.indexOf('₹') !== -1 || /\bRs\.?\b/.test(text)) return { currency: 'INR', ambiguous: false };
    // A bare $ could be USD, AUD, CAD, NZD... Assume USD, flag it.
    if (text.indexOf('$') !== -1) return { currency: 'USD', ambiguous: true };
    return { currency: '', ambiguous: false };
  }

  function extractVendor(lines) {
    var labelRe = /^\s*(vendor|supplier|from|billed by|seller|remit to)\s*[:\-]\s*(.+)$/i;
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(labelRe);
      if (m && m[2].trim()) return m[2].trim();
    }
    // Fallback: first plausible letterhead line. Skip document titles,
    // labels, and anything that looks like an address/date/number block.
    var skip = /^(tax\s+)?(invoice|credit note|receipt|statement|bill)\b/i;
    var labelish = /(invoice|date|due|total|subtotal|tax|vat|gst|amount|qty|quantity|description|bill to|ship to|customer|account)/i;
    for (var k = 0; k < Math.min(lines.length, 8); k++) {
      var line = lines[k].trim();
      if (!line || skip.test(line) || labelish.test(line)) continue;
      if (!/[A-Za-z]{3,}/.test(line)) continue;
      if (/^\d/.test(line)) continue;
      return line.replace(/\s+/g, ' ');
    }
    return '';
  }

  function extractInvoiceNumber(text) {
    // The captured value must contain a digit. Without that guard, prose
    // such as "No invoice number appears on this document" was captured as
    // invoice number "appears" during testing (see VERIFICATION.md).
    var patterns = [
      /invoice\s*(?:no\.?|number|num|#)\s*[:#]?\s*(?=[A-Za-z0-9\-\/]*\d)([A-Za-z0-9][A-Za-z0-9\-\/]*)/i,
      /inv(?:oice)?\s*#\s*(?=[A-Za-z0-9\-\/]*\d)([A-Za-z0-9][A-Za-z0-9\-\/]*)/i,
      /\b(INV[-\/][A-Za-z0-9\-\/]*\d[A-Za-z0-9\-\/]*)/i,
      /credit note\s*(?:no\.?|number|#)\s*[:#]?\s*(?=[A-Za-z0-9\-\/]*\d)([A-Za-z0-9][A-Za-z0-9\-\/]*)/i
    ];
    for (var i = 0; i < patterns.length; i++) {
      var m = text.match(patterns[i]);
      if (m && m[1]) return m[1].replace(/[.,;]+$/, '');
    }
    return '';
  }

  var NON_LINE = /(subtotal|sub-total|grand total|total|amount due|balance due|vat|gst|sales tax|^\s*tax\b|invoice|credit note|due date|issue date|payment|bank|sort code|account|iban|thank|description|qty|quantity|unit price|vendor|supplier|bill to|ship to|date\s*:)/i;

  /*
   * Line items. Recognised shapes (amounts may carry a currency symbol):
   *   Office chairs            4     125.00    500.00
   *   Paper A4 (box)           10 x  24.50     245.00
   *   Consulting        10 hrs @ £80.00        £800.00
   *   Delivery charge                          45.00   (amount only)
   */
  function extractLineItems(lines) {
    var items = [];
    var patterns = [
      // description  qty [unit] @ unitPrice [=] amount
      /^(.+?)\s+(\d+(?:\.\d+)?)\s*(?:hrs?|hours?|days?|units?|pcs?|x)?\s*@\s*[£€$₹]?\s*([\d,]+\.\d{2})\s*=?\s*[£€$₹]?\s*(-?[\d,]+\.\d{2})\s*$/,
      // description  qty x unitPrice  amount
      /^(.+?)\s+(\d+(?:\.\d+)?)\s*x\s*[£€$₹]?\s*([\d,]+\.\d{2})\s+[£€$₹]?\s*(-?[\d,]+\.\d{2})\s*$/
    ];
    // description  qty  unitPrice  amount  (plain columns)
    var columnsRe = /^(.+?)\s+(\d+(?:\.\d+)?)\s+[£€$₹]?\s*([\d,]+\.\d{2})\s+[£€$₹]?\s*(-?[\d,]+\.\d{2})\s*$/;
    var amountOnlyRe = /^(.+?)\s{2,}[£€$₹]?\s*(-?[\d,]+\.\d{2})\s*$/;

    lines.forEach(function (rawLine) {
      var line = rawLine.replace(/\t/g, '  ').trim();
      if (!line || NON_LINE.test(line)) return;
      if (!/\d/.test(line)) return;

      var m = null, i;
      for (i = 0; i < patterns.length && !m; i++) m = line.match(patterns[i]);
      if (!m) m = line.match(columnsRe);

      if (m) {
        var description = m[1].trim().replace(/[-–—:]+$/, '').trim();
        if (!/[A-Za-z]{2,}/.test(description)) return;
        items.push({
          description: description,
          quantity: parseFloat(m[2]),
          unitPrice: parseMoney(m[3]),
          amount: parseMoney(m[4])
        });
        return;
      }

      var single = line.match(amountOnlyRe);
      if (single && /[A-Za-z]{3,}/.test(single[1])) {
        items.push({
          description: single[1].trim(),
          quantity: 1,
          unitPrice: parseMoney(single[2]),
          amount: parseMoney(single[2])
        });
      }
    });
    return items;
  }

  function parseInvoiceText(text) {
    var raw = String(text || '');
    var lines = raw.split(/\r?\n/);
    var currencyInfo = detectCurrency(raw);

    var issue = findLabelledDate(raw, ['issue date', 'invoice date', 'date of issue', 'issued', 'date']);
    var due = findLabelledDate(raw, ['due date', 'payment due', 'pay by', 'due']);
    // Guard: a bare "Date:" search can accidentally pick the due date line
    // if it appears first; if both landed on the same token and a labelled
    // issue date exists elsewhere, the labelled search above already won.

    var subtotal = findLabelledMoney(lines, ['subtotal', 'sub-total', 'net total', 'amount before tax', 'total before tax']);
    var tax = findLabelledMoney(lines, ['vat(?:\\s*\\(?\\d+(?:\\.\\d+)?%?\\)?)?', 'gst(?:\\s*\\(?\\d+(?:\\.\\d+)?%?\\)?)?', 'sales tax', 'tax']);
    var total = findLabelledMoney(lines, ['grand total', 'total due', 'amount due', 'balance due', 'total payable', 'total']);
    var isCreditNote = /credit note/i.test(raw) || (total !== null && total < 0);

    return {
      vendor: extractVendor(lines),
      invoiceNumber: extractInvoiceNumber(raw),
      issueDate: issue ? issue.iso : '',
      dueDate: due ? due.iso : '',
      currency: currencyInfo.currency,
      subtotal: subtotal,
      tax: tax,
      total: total,
      lineItems: extractLineItems(lines),
      meta: {
        ambiguousIssueDate: !!(issue && issue.ambiguous),
        ambiguousDueDate: !!(due && due.ambiguous),
        ambiguousCurrency: currencyInfo.ambiguous,
        isCreditNote: isCreditNote
      }
    };
  }

  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function fingerprint(data) {
    var vendor = String(data.vendor || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    var number = String(data.invoiceNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    var total = (data.total === null || data.total === undefined || data.total === '')
      ? '' : Number(data.total).toFixed(2);
    return [vendor, number, total, data.issueDate || ''].join('|');
  }

  /*
   * Trust checks. Returns { verdict, reasons } where verdict is:
   *   'safe'    — no reasons; clerk may approve
   *   'review'  — amber: a human must look, then explicitly confirm
   *   'blocked' — red: do not approve until fixed / investigated
   * options: { registry: [{fingerprint, recordedAt, ...}], ocrConfidence,
   *            today: 'YYYY-MM-DD' }  (today injectable for tests)
   */
  function validateInvoice(data, options) {
    options = options || {};
    var reasons = [];
    function add(level, code, message) { reasons.push({ level: level, code: code, message: message }); }

    var today = options.today || new Date().toISOString().slice(0, 10);
    var meta = data.meta || {};

    // --- Identity: without these, payment / duplicate checks are unsafe.
    if (!data.vendor) add('red', 'missing-vendor', 'Vendor is missing — we do not know who would be paid.');
    if (!data.invoiceNumber) add('red', 'missing-invoice-number', 'Invoice number is missing — the duplicate-payment check cannot run without it.');
    if (data.total === null || data.total === undefined || data.total === '') {
      add('red', 'missing-total', 'Total amount is missing or could not be read.');
    }
    if (!data.issueDate) add('amber', 'missing-issue-date', 'Issue date is missing — check the invoice and add it.');
    if (!data.dueDate) add('amber', 'missing-due-date', 'Due date is missing — payment timing cannot be checked.');

    // --- Credit notes / negatives are not payments.
    if (meta.isCreditNote || (typeof data.total === 'number' && data.total < 0)) {
      add('amber', 'credit-note', 'This looks like a credit note or a negative amount. Route it as a credit against the original invoice, not as a payment.');
    }

    // --- Currency.
    if (!data.currency) add('amber', 'missing-currency', 'No currency was found on the invoice — confirm which currency to pay in.');
    else if (meta.ambiguousCurrency) add('amber', 'ambiguous-currency', 'Currency was shown only as "$", which could be USD, AUD, CAD or another dollar. Assumed USD — please confirm.');

    // --- Dates.
    if (meta.ambiguousIssueDate || meta.ambiguousDueDate) {
      add('amber', 'ambiguous-date', 'A date such as 03/04/2026 could be read two ways (3 April or 4 March). It was read as DD/MM/YYYY — please confirm against the invoice.');
    }
    if (data.issueDate && data.dueDate && data.dueDate < data.issueDate) {
      add('red', 'due-before-issue', 'Due date (' + data.dueDate + ') is before the issue date (' + data.issueDate + '). One of them has been misread or mistyped.');
    }
    if (data.issueDate && data.issueDate > today) {
      add('amber', 'future-issue-date', 'Issue date (' + data.issueDate + ') is in the future. It may be post-dated, or the date may have been misread.');
    }

    // --- Arithmetic. Tolerance of 0.02 covers per-line penny rounding;
    // anything larger means a misread digit or a wrong invoice.
    var items = data.lineItems || [];
    if (!items.length) {
      add('amber', 'no-line-items', 'No line items could be read, so the total cannot be cross-checked against what was supplied.');
    } else {
      var lineSum = round2(items.reduce(function (sum, item) {
        return sum + (typeof item.amount === 'number' ? item.amount : 0);
      }, 0));
      items.forEach(function (item, idx) {
        // Credit-note lines often show a positive unit price with a
        // negative amount; compare magnitudes so that alone is not flagged.
        if (typeof item.quantity === 'number' && typeof item.unitPrice === 'number' &&
            typeof item.amount === 'number' &&
            Math.abs(Math.abs(round2(item.quantity * item.unitPrice)) - Math.abs(item.amount)) > TOLERANCE) {
          add('amber', 'line-maths', 'Line ' + (idx + 1) + ' ("' + item.description + '"): quantity × unit price does not equal the line amount.');
        }
      });
      if (typeof data.subtotal === 'number' && Math.abs(lineSum - data.subtotal) > TOLERANCE) {
        add('amber', 'lines-vs-subtotal', 'Line items add up to ' + lineSum.toFixed(2) + ' but the subtotal says ' + data.subtotal.toFixed(2) + '. A line may have been missed or misread.');
      }
    }

    if (typeof data.subtotal === 'number' && typeof data.tax === 'number' && typeof data.total === 'number') {
      var expected = round2(data.subtotal + data.tax);
      if (Math.abs(expected - data.total) > TOLERANCE) {
        add('red', 'total-mismatch', 'Subtotal + tax = ' + expected.toFixed(2) + ' but the invoice total says ' + data.total.toFixed(2) + '. Do not pay until the correct amount is confirmed with the supplier.');
      }
    } else if (typeof data.total === 'number' && (data.subtotal === null || data.subtotal === undefined)) {
      add('amber', 'missing-subtotal', 'No subtotal was found, so the total cannot be checked against subtotal + tax.');
    }

    // --- OCR quality (only when OCR was used).
    if (typeof options.ocrConfidence === 'number') {
      if (options.ocrConfidence < 40) {
        add('red', 'very-low-ocr', 'Scan quality is very low (OCR confidence ' + Math.round(options.ocrConfidence) + '%). Ask for a clearer copy rather than guessing figures.');
      } else if (options.ocrConfidence < 70) {
        add('amber', 'low-ocr', 'Scan quality is low (OCR confidence ' + Math.round(options.ocrConfidence) + '%). Check every figure against the original.');
      }
    }

    // --- Duplicate guard: the failure that started this project.
    var registry = options.registry || [];
    if (data.vendor && data.invoiceNumber && typeof data.total === 'number') {
      var fp = fingerprint(data);
      for (var i = 0; i < registry.length; i++) {
        if (registry[i].fingerprint === fp) {
          add('red', 'duplicate', 'Possible duplicate: an invoice from this vendor with this invoice number and total was already recorded' +
            (registry[i].recordedAt ? ' on ' + registry[i].recordedAt : '') +
            '. Do not pay again until you have checked the payment history.');
          break;
        }
      }
    }

    var hasRed = reasons.some(function (r) { return r.level === 'red'; });
    var verdict = hasRed ? 'blocked' : (reasons.length ? 'review' : 'safe');
    return { verdict: verdict, reasons: reasons };
  }

  var api = {
    parseInvoiceText: parseInvoiceText,
    validateInvoice: validateInvoice,
    fingerprint: fingerprint,
    parseMoney: parseMoney,
    parseDateToken: parseDateToken,
    TOLERANCE: TOLERANCE
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.InvoiceParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
