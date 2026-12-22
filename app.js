/*
 * app.js — browser UI for the Invoice Checker.
 * Extraction: PDF text layer via PDF.js; OCR for images/scanned PDFs via
 * Tesseract.js. Both run locally in the browser; no invoice data is sent
 * to any server. Parsing and trust checks live in parser.js (also tested
 * in Node — see tests/).
 */
(function () {
  'use strict';

  var Parser = window.InvoiceParser;
  var REGISTRY_KEY = 'invoice-checker-registry-v1';

  // Built-in samples mirror sample-invoices/*.txt so a reviewer can demo
  // the tool with no files, including from file:// where fetch() of local
  // files is blocked. Hints describe what each sample is meant to show.
  var SAMPLES = [
  {
    "label": "1. Clean invoice",
    "hint": "Expected: Safe to approve. Everything adds up.",
    "text": "Greenfield Office Supplies Ltd\nTax Invoice\n\nInvoice No: INV-2026-1042\nIssue Date: 15 Dec 2026\nDue Date: 14 Jan 2027\nBill To: City Council Accounts Payable\n\nDescription              Qty   Unit Price   Amount\nOffice chairs            4     125.00       500.00\nA4 paper (box)           10    24.50        245.00\nPrinter toner            2     67.50        135.00\n\nSubtotal: \u00a3880.00\nVAT (20%): \u00a3176.00\nTotal Due: \u00a31,056.00\n\nPayment by bank transfer. Thank you.\n"
  },
  {
    "label": "2. Messy OCR-style scan",
    "hint": "Expected: Needs a human look \u2014 garbled vendor/description text to correct, and a bare $ currency to confirm.",
    "text": "BRIGHTSPARK  ELECTRICAL  SERV1CES\nINVOICE\n\nInvoice No : BS-8841\nIssue Date: 18 Dec 2026\nDue Date: 17 Jan 2027\n\nDescript1on                 Qty    Unit Price    Amount\nEmergency light1ng repair   1      340.00        340.00\nLED panels                  6 x    45.00         270.00\nCall-out fee                1      85.00         85.00\n\nSubtotal: $695.00\nTax: $55.60\nTotal Due: $750.60\n\nPlease pay within 30 days.\n"
  },
  {
    "label": "3a. Duplicate scenario \u2014 original",
    "hint": "Expected: Safe to approve. Approve/record it, then load sample 3b.",
    "text": "Northgate Catering Co\nInvoice\n\nInvoice No: NG-2210\nIssue Date: 10 Dec 2026\nDue Date: 9 Jan 2027\nBill To: City Council\n\nDescription              Qty   Unit Price   Amount\nCouncil meeting catering 1     420.00       420.00\nTea and coffee service   1     60.00        60.00\n\nSubtotal: \u00a3480.00\nVAT: \u00a396.00\nTotal Due: \u00a3576.00\n"
  },
  {
    "label": "3b. Duplicate scenario \u2014 resubmitted copy",
    "hint": "Expected: Do not approve yet (duplicate) once 3a has been recorded. This is the failure from the brief.",
    "text": "Northgate Catering Co\nInvoice  (copy)\n\nInvoice No: NG-2210\nIssue Date: 10 Dec 2026\nDue Date: 9 Jan 2027\nBill To: City Council\n\nDescription              Qty   Unit Price   Amount\nCouncil meeting catering 1     420.00       420.00\nTea and coffee service   1     60.00        60.00\n\nSubtotal: \u00a3480.00\nVAT: \u00a396.00\nTotal Due: \u00a3576.00\n\nResent by supplier after a payment query.\n"
  },
  {
    "label": "4. Total does not add up",
    "hint": "Expected: Do not approve yet \u2014 subtotal + VAT is 1,080.00 but the total says 1,180.00.",
    "text": "Harbour Print Studio\nInvoice\n\nInvoice No: HPS-309\nIssue Date: 12 Dec 2026\nDue Date: 11 Jan 2027\n\nDescription              Qty   Unit Price   Amount\nCommunity leaflets       2000  0.35         700.00\nPoster printing          50    4.00         200.00\n\nSubtotal: \u00a3900.00\nVAT (20%): \u00a3180.00\nTotal Due: \u00a31,180.00\n\nNote: total on the invoice does not equal subtotal plus VAT.\n"
  },
  {
    "label": "5. Missing invoice number",
    "hint": "Expected: Do not approve yet \u2014 without an invoice number the duplicate check cannot run.",
    "text": "Willow Tree Landscaping\nInvoice\n\nIssue Date: 11 Dec 2026\nDue Date: 10 Jan 2027\nBill To: City Council Parks Department\n\nDescription              Qty   Unit Price   Amount\nHedge trimming           8 hrs @ \u00a335.00     \u00a3280.00\nGreen waste removal      1     90.00        90.00\n\nSubtotal: \u00a3370.00\nVAT: \u00a374.00\nTotal Due: \u00a3444.00\n\nNo invoice number appears anywhere on this document.\n"
  },
  {
    "label": "6. Credit note (negative)",
    "hint": "Expected: Needs a human look \u2014 route as a credit, not a payment.",
    "text": "Greenfield Office Supplies Ltd\nCredit Note\n\nCredit Note No: CN-2026-087\nInvoice No: CN-2026-087\nIssue Date: 16 Dec 2026\nDue Date: 16 Dec 2026\nRelated to original invoice INV-2026-1042 (returned chairs)\n\nDescription              Qty   Unit Price   Amount\nOffice chairs returned   2     125.00       -250.00\n\nSubtotal: -\u00a3250.00\nVAT: -\u00a350.00\nTotal Due: -\u00a3300.00\n"
  },
  {
    "label": "7. Ambiguous date and currency",
    "hint": "Expected: Needs a human look \u2014 03/04/2026 and a bare $ both need confirming.",
    "text": "Summit IT Support\nInvoice\n\nInvoice No: SIT-552\nIssue Date: 03/04/2026\nDue Date: 02/05/2026\n\nDescription              Qty   Unit Price   Amount\nHelpdesk support         10 hrs @ $60.00    $600.00\nAntivirus licences       25    12.00        300.00\n\nSubtotal: $900.00\nTax: $72.00\nTotal Due: $972.00\n"
  }
];

  var state = {
    data: null,          // current structured invoice (editable)
    rawText: '',
    ocrConfidence: null, // number 0-100 when OCR was used, else null
    sourceName: '',
    verdict: null
  };

  function $(id) { return document.getElementById(id); }
  var els = {
    dropzone: $('dropzone'), fileInput: $('file-input'),
    sampleSelect: $('sample-select'), sampleHint: $('sample-hint'),
    pasteText: $('paste-text'), status: $('status'),
    resultCard: $('result-card'), decisionCard: $('decision-card'),
    verdict: $('verdict'), reasons: $('reasons'), rawText: $('raw-text'),
    lineBody: document.querySelector('#line-items tbody'),
    reviewed: $('reviewed'), reviewWrap: $('review-check-wrap'),
    approve: $('approve'), recordOnly: $('record-only'),
    exportStatus: $('export-status'), decisionLog: $('decision-log'),
    registryList: $('registry-list')
  };
  var fieldEls = {
    vendor: $('f-vendor'), invoiceNumber: $('f-invoice-number'),
    currency: $('f-currency'), issueDate: $('f-issue-date'),
    dueDate: $('f-due-date'), subtotal: $('f-subtotal'),
    tax: $('f-tax'), total: $('f-total')
  };

  function setStatus(message) { els.status.textContent = message || ''; }

  /* ---------- registry (duplicate guard) ---------- */
  function loadRegistry() {
    try { return JSON.parse(window.localStorage.getItem(REGISTRY_KEY) || '[]'); }
    catch (e) { return []; }
  }
  function saveRegistry(registry) {
    try { window.localStorage.setItem(REGISTRY_KEY, JSON.stringify(registry)); } catch (e) { /* private mode */ }
  }
  function renderRegistry() {
    var registry = loadRegistry();
    els.registryList.innerHTML = '';
    if (!registry.length) {
      els.registryList.innerHTML = '<li class="hint">Nothing recorded yet. Approve or record an invoice, then load it again to see the duplicate guard fire.</li>';
      return;
    }
    registry.forEach(function (entry) {
      var li = document.createElement('li');
      li.textContent = entry.vendor + ' — ' + entry.invoiceNumber + ' — ' +
        entry.currency + ' ' + Number(entry.total).toFixed(2) +
        ' (recorded ' + entry.recordedAt + ', ' + entry.decision + ')';
      els.registryList.appendChild(li);
    });
  }

  /* ---------- samples ---------- */
  SAMPLES.forEach(function (sample, i) {
    var option = document.createElement('option');
    option.value = String(i);
    option.textContent = sample.label;
    els.sampleSelect.appendChild(option);
  });
  function showSampleHint() {
    var sample = SAMPLES[Number(els.sampleSelect.value)];
    els.sampleHint.textContent = sample ? sample.hint : '';
  }
  els.sampleSelect.addEventListener('change', showSampleHint);
  showSampleHint();
  $('load-sample').addEventListener('click', function () {
    var sample = SAMPLES[Number(els.sampleSelect.value)];
    if (sample) processText(sample.text, sample.label, null);
  });

  /* ---------- input handling ---------- */
  els.dropzone.addEventListener('click', function () { els.fileInput.click(); });
  els.dropzone.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); els.fileInput.click(); }
  });
  ['dragover', 'dragenter'].forEach(function (name) {
    els.dropzone.addEventListener(name, function (event) {
      event.preventDefault(); els.dropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach(function (name) {
    els.dropzone.addEventListener(name, function (event) {
      event.preventDefault(); els.dropzone.classList.remove('dragover');
    });
  });
  els.dropzone.addEventListener('drop', function (event) {
    var file = event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) handleFile(file);
  });
  els.fileInput.addEventListener('change', function () {
    if (els.fileInput.files[0]) handleFile(els.fileInput.files[0]);
    els.fileInput.value = '';
  });
  $('read-paste').addEventListener('click', function () {
    var text = els.pasteText.value.trim();
    if (!text) { setStatus('Paste some invoice text first.'); return; }
    processText(text, 'Pasted text', null);
  });

  function handleFile(file) {
    var name = file.name || 'invoice';
    var lower = name.toLowerCase();
    setStatus('Reading ' + name + ' …');
    if (lower.endsWith('.txt') || file.type === 'text/plain') {
      file.text().then(function (text) { processText(text, name, null); })
        .catch(function () { setStatus('Could not read that text file. Try pasting the text instead.'); });
    } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
      readPdf(file).then(function (result) {
        processText(result.text, name, result.ocrConfidence);
      }).catch(function (err) {
        setStatus('Could not read that PDF (' + err.message + '). If you are offline, the PDF/OCR libraries cannot load — paste the invoice text instead, or use a built-in sample.');
      });
    } else if (file.type.indexOf('image/') === 0 || /\.(png|jpe?g)$/.test(lower)) {
      ocrImage(file).then(function (result) {
        processText(result.text, name, result.confidence);
      }).catch(function (err) {
        setStatus('OCR failed (' + err.message + '). Check your connection for the OCR library, or paste the invoice text instead.');
      });
    } else {
      setStatus('That file type is not supported. Use a PDF, PNG, JPG, or .txt invoice.');
    }
  }

  function readPdf(file) {
    if (!window.pdfjsLib) return Promise.reject(new Error('PDF library not loaded'));
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    return file.arrayBuffer().then(function (buffer) {
      return window.pdfjsLib.getDocument({ data: buffer }).promise;
    }).then(function (pdf) {
      var pages = [];
      var chain = Promise.resolve();
      var collect = function (pageNum) {
        return pdf.getPage(pageNum).then(function (page) {
          return page.getTextContent().then(function (content) {
            // Rebuild lines from text items using their y position, so the
            // line-based parser sees something close to the printed layout.
            var linesByY = {};
            content.items.forEach(function (item) {
              var y = Math.round(item.transform[5]);
              if (!linesByY[y]) linesByY[y] = [];
              linesByY[y].push({ x: item.transform[4], str: item.str });
            });
            var ys = Object.keys(linesByY).map(Number).sort(function (a, b) { return b - a; });
            var text = ys.map(function (y) {
              return linesByY[y].sort(function (a, b) { return a.x - b.x; })
                .map(function (part) { return part.str; }).join('  ');
            }).join('\n');
            pages.push(text);
            return page;
          });
        });
      };
      for (var i = 1; i <= pdf.numPages; i++) {
        (function (n) { chain = chain.then(function () { return collect(n); }); })(i);
      }
      return chain.then(function () {
        var text = pages.join('\n');
        if (text.replace(/\s/g, '').length >= 50) return { text: text, ocrConfidence: null };
        // Little or no text layer: this is a scan. Render page 1 and OCR it.
        setStatus('This PDF has no readable text layer, so it looks like a scan. Running OCR in your browser …');
        return pdf.getPage(1).then(function (page) {
          var viewport = page.getViewport({ scale: 2 });
          var canvas = document.createElement('canvas');
          canvas.width = viewport.width; canvas.height = viewport.height;
          return page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise
            .then(function () { return ocrImage(canvas); })
            .then(function (result) { return { text: result.text, ocrConfidence: result.confidence }; });
        });
      });
    });
  }

  function ocrImage(source) {
    if (!window.Tesseract) return Promise.reject(new Error('OCR library not loaded'));
    setStatus('Running OCR in your browser. The first run downloads the OCR engine and can take a few seconds …');
    return window.Tesseract.recognize(source, 'eng').then(function (result) {
      return { text: result.data.text, confidence: result.data.confidence };
    });
  }

  /* ---------- extraction + rendering ---------- */
  function processText(text, sourceName, ocrConfidence) {
    state.rawText = text;
    state.sourceName = sourceName;
    state.ocrConfidence = (typeof ocrConfidence === 'number') ? ocrConfidence : null;
    state.data = Parser.parseInvoiceText(text);
    els.reviewed.checked = false;
    fillForm(state.data);
    els.rawText.textContent = text;
    els.resultCard.hidden = false;
    els.decisionCard.hidden = false;
    setStatus('Read ' + sourceName + '. Check the fields below against the original text.' +
      (state.ocrConfidence !== null ? ' OCR confidence: ' + Math.round(state.ocrConfidence) + '%.' : ''));
    refreshChecks();
    els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function fillForm(data) {
    fieldEls.vendor.value = data.vendor || '';
    fieldEls.invoiceNumber.value = data.invoiceNumber || '';
    fieldEls.currency.value = data.currency || '';
    fieldEls.issueDate.value = data.issueDate || '';
    fieldEls.dueDate.value = data.dueDate || '';
    fieldEls.subtotal.value = (data.subtotal === null || data.subtotal === undefined) ? '' : data.subtotal;
    fieldEls.tax.value = (data.tax === null || data.tax === undefined) ? '' : data.tax;
    fieldEls.total.value = (data.total === null || data.total === undefined) ? '' : data.total;
    renderLineItems(data.lineItems || []);
  }

  function renderLineItems(items) {
    els.lineBody.innerHTML = '';
    items.forEach(function (item) { els.lineBody.appendChild(lineRow(item)); });
  }

  function lineRow(item) {
    var tr = document.createElement('tr');
    tr.innerHTML =
      '<td><input class="desc" type="text" aria-label="Line description"></td>' +
      '<td><input class="qty" type="number" step="any" aria-label="Quantity"></td>' +
      '<td><input class="unit" type="number" step="0.01" aria-label="Unit price"></td>' +
      '<td><input class="amount" type="number" step="0.01" aria-label="Line amount"></td>' +
      '<td><button type="button" class="remove-line">Remove</button></td>';
    tr.querySelector('.desc').value = item.description || '';
    tr.querySelector('.qty').value = (item.quantity === null || item.quantity === undefined) ? '' : item.quantity;
    tr.querySelector('.unit').value = (item.unitPrice === null || item.unitPrice === undefined) ? '' : item.unitPrice;
    tr.querySelector('.amount').value = (item.amount === null || item.amount === undefined) ? '' : item.amount;
    tr.querySelector('.remove-line').addEventListener('click', function () {
      tr.remove(); refreshChecks();
    });
    return tr;
  }

  $('add-line').addEventListener('click', function () {
    els.lineBody.appendChild(lineRow({ description: '', quantity: 1, unitPrice: '', amount: '' }));
    refreshChecks();
  });

  function numberOrNull(value) {
    if (value === '' || value === null || value === undefined) return null;
    var n = Number(value);
    return isFinite(n) ? n : null;
  }

  // Read the (possibly clerk-corrected) form back into structured data.
  // Parser meta flags (ambiguous date/currency, credit note) are kept only
  // while the underlying value is unchanged from extraction; once the clerk
  // edits the field, their value is taken as confirmed.
  function readForm() {
    var extracted = state.data || {};
    var meta = extracted.meta || {};
    var data = {
      vendor: fieldEls.vendor.value.trim(),
      invoiceNumber: fieldEls.invoiceNumber.value.trim(),
      currency: fieldEls.currency.value.trim().toUpperCase(),
      issueDate: fieldEls.issueDate.value,
      dueDate: fieldEls.dueDate.value,
      subtotal: numberOrNull(fieldEls.subtotal.value),
      tax: numberOrNull(fieldEls.tax.value),
      total: numberOrNull(fieldEls.total.value),
      lineItems: [],
      meta: {
        ambiguousIssueDate: !!meta.ambiguousIssueDate && fieldEls.issueDate.value === extracted.issueDate,
        ambiguousDueDate: !!meta.ambiguousDueDate && fieldEls.dueDate.value === extracted.dueDate,
        ambiguousCurrency: !!meta.ambiguousCurrency && fieldEls.currency.value.trim().toUpperCase() === extracted.currency,
        isCreditNote: !!meta.isCreditNote
      }
    };
    els.lineBody.querySelectorAll('tr').forEach(function (tr) {
      var description = tr.querySelector('.desc').value.trim();
      var amount = numberOrNull(tr.querySelector('.amount').value);
      if (!description && amount === null) return;
      data.lineItems.push({
        description: description,
        quantity: numberOrNull(tr.querySelector('.qty').value),
        unitPrice: numberOrNull(tr.querySelector('.unit').value),
        amount: amount
      });
    });
    return data;
  }

  var VERDICT_TEXT = {
    safe: ['Safe to approve', 'All checks passed. Still glance at the original before approving.'],
    review: ['Needs a human look', 'Check each warning below against the original invoice, correct anything wrong, then confirm to approve.'],
    blocked: ['Do not approve yet', 'Fix or investigate each problem below first. The approve button stays disabled while any remain.']
  };

  function refreshChecks() {
    if (!state.data) return;
    var data = readForm();
    var result = Parser.validateInvoice(data, {
      registry: loadRegistry(),
      ocrConfidence: state.ocrConfidence
    });
    state.verdict = result.verdict;
    state.currentData = data;

    var text = VERDICT_TEXT[result.verdict];
    els.verdict.className = 'verdict ' + result.verdict;
    els.verdict.innerHTML = '';
    els.verdict.appendChild(document.createTextNode(text[0]));
    var detail = document.createElement('span');
    detail.className = 'verdict-detail';
    detail.textContent = text[1];
    els.verdict.appendChild(detail);

    els.reasons.innerHTML = '';
    result.reasons.forEach(function (reason) {
      var li = document.createElement('li');
      var tag = document.createElement('span');
      tag.className = 'tag ' + reason.level;
      tag.textContent = reason.level === 'red' ? 'Stop: ' : 'Check: ';
      li.appendChild(tag);
      li.appendChild(document.createTextNode(reason.message));
      els.reasons.appendChild(li);
    });

    els.reviewWrap.hidden = result.verdict !== 'review';
    updateApproveState();
  }

  function updateApproveState() {
    if (state.verdict === 'blocked') els.approve.disabled = true;
    else if (state.verdict === 'review') els.approve.disabled = !els.reviewed.checked;
    else els.approve.disabled = false;
  }
  els.reviewed.addEventListener('change', updateApproveState);

  Object.keys(fieldEls).forEach(function (key) {
    fieldEls[key].addEventListener('input', refreshChecks);
  });
  els.lineBody.addEventListener('input', refreshChecks);

  $('toggle-raw').addEventListener('click', function () {
    var hidden = els.rawText.hidden;
    els.rawText.hidden = !hidden;
    this.textContent = hidden ? 'Hide' : 'Show';
    this.setAttribute('aria-expanded', String(hidden));
  });

  /* ---------- decisions + export ---------- */
  function logDecision(message) {
    if (els.decisionLog.querySelector('.hint')) els.decisionLog.innerHTML = '';
    var li = document.createElement('li');
    li.textContent = new Date().toLocaleString() + ' — ' + message;
    els.decisionLog.prepend(li);
  }

  function record(decision) {
    var data = state.currentData || readForm();
    var registry = loadRegistry();
    registry.push({
      fingerprint: Parser.fingerprint(data),
      vendor: data.vendor, invoiceNumber: data.invoiceNumber,
      currency: data.currency, total: data.total, issueDate: data.issueDate,
      recordedAt: new Date().toLocaleString(), decision: decision
    });
    saveRegistry(registry);
    renderRegistry();
    logDecision(decision === 'approved'
      ? 'Approved and recorded ' + data.vendor + ' ' + data.invoiceNumber + ' (' + data.currency + ' ' + Number(data.total).toFixed(2) + '). Loading it again will now trigger the duplicate guard.'
      : 'Recorded without approving ' + data.vendor + ' ' + data.invoiceNumber + '.');
    refreshChecks();
  }
  els.approve.addEventListener('click', function () { record('approved'); });
  els.recordOnly.addEventListener('click', function () { record('recorded'); });
  $('clear-registry').addEventListener('click', function () {
    saveRegistry([]); renderRegistry(); refreshChecks();
    logDecision('Duplicate registry cleared (demo reset).');
  });

  function exportData() {
    var data = state.currentData || readForm();
    return {
      vendor: data.vendor, invoiceNumber: data.invoiceNumber,
      issueDate: data.issueDate, dueDate: data.dueDate, currency: data.currency,
      subtotal: data.subtotal, tax: data.tax, total: data.total,
      lineItems: data.lineItems,
      verdict: state.verdict, source: state.sourceName,
      ocrConfidence: state.ocrConfidence
    };
  }
  function download(filename, content, type) {
    var url = URL.createObjectURL(new Blob([content], { type: type }));
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }
  function csvCell(value) {
    var text = (value === null || value === undefined) ? '' : String(value);
    return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }
  $('export-json').addEventListener('click', function () {
    var data = exportData();
    download('invoice-' + (data.invoiceNumber || 'export') + '.json', JSON.stringify(data, null, 2), 'application/json');
    els.exportStatus.textContent = 'JSON exported.';
  });
  $('export-csv').addEventListener('click', function () {
    var data = exportData();
    var rows = [
      ['vendor', 'invoice_number', 'issue_date', 'due_date', 'currency', 'subtotal', 'tax', 'total', 'verdict'],
      [data.vendor, data.invoiceNumber, data.issueDate, data.dueDate, data.currency, data.subtotal, data.tax, data.total, data.verdict],
      [],
      ['description', 'quantity', 'unit_price', 'amount']
    ];
    data.lineItems.forEach(function (item) {
      rows.push([item.description, item.quantity, item.unitPrice, item.amount]);
    });
    download('invoice-' + (data.invoiceNumber || 'export') + '.csv',
      rows.map(function (row) { return row.map(csvCell).join(','); }).join('\n'), 'text/csv');
    els.exportStatus.textContent = 'CSV exported.';
  });
  $('copy-summary').addEventListener('click', function () {
    var data = exportData();
    var summary = data.vendor + ' · Invoice ' + data.invoiceNumber + ' · ' +
      data.currency + ' ' + (typeof data.total === 'number' ? data.total.toFixed(2) : '?') +
      ' · Issued ' + (data.issueDate || '?') + ' · Due ' + (data.dueDate || '?') +
      ' · Verdict: ' + VERDICT_TEXT[state.verdict][0];
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(summary).then(function () {
        els.exportStatus.textContent = 'Summary copied: ' + summary;
      }).catch(function () { els.exportStatus.textContent = summary; });
    } else {
      els.exportStatus.textContent = summary;
    }
  });

  renderRegistry();
})();
