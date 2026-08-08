// Invoices: EMI schedule view. Installments are created automatically when a
// student registers (see backend src/emi.js). The admin "generates" an invoice
// for an installment once payment is received — that action marks it paid and
// downloads the PDF receipt.

function statusBadge(status) {
  const base = 'inline-flex items-center px-sm py-xs rounded-full font-label-md text-label-md';
  if (status === 'paid')    return `<span class="${base} bg-surface-container-highest text-on-surface-variant">Paid</span>`;
  if (status === 'overdue') return `<span class="${base} bg-error-container text-on-error-container">Overdue</span>`;
  return `<span class="${base} bg-secondary-container text-on-secondary-container">Pending</span>`;
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// jsPDF's built-in fonts don't include the ₹ glyph, so use "Rs." in PDFs.
function fmtMoneyPdf(cents) {
  if (cents == null) return '—';
  return 'Rs. ' + (cents / 100).toFixed(2);
}

let allInvoices = [];      // full set from the API
let academyInfo = null;
const invoiceFilter = { q: '', status: '' };

function emiLabel(i) {
  if (!i.emi_number) return '—';
  return i.emi_total ? `EMI ${i.emi_number} of ${i.emi_total}` : `EMI ${i.emi_number}`;
}

function renderInvoiceTable() {
  const tbody = document.getElementById('invoices-tbody');
  const q = invoiceFilter.q.toLowerCase();
  const rows = allInvoices.filter(i => {
    if (invoiceFilter.status && i.status !== invoiceFilter.status) return false;
    if (!q) return true;
    return (i.invoice_number || '').toLowerCase().includes(q) ||
           (i.student_name || '').toLowerCase().includes(q) ||
           (i.course_name || '').toLowerCase().includes(q);
  });

  tbody.innerHTML = rows.length
    ? rows.map(i => {
        const paid = i.status === 'paid';
        const action = paid
          ? `<div class="inline-flex items-center gap-xs">
               <button data-download="${i.id}" title="Download PDF" class="inline-flex items-center gap-xs px-md py-xs rounded-lg font-label-md text-label-md text-primary border border-primary/40 hover:bg-primary-container/20 transition-colors">
                 <span class="material-symbols-outlined" style="font-size:16px;">download</span>Download</button>
               <button data-email="${i.id}" title="Re-send invoice email" class="inline-flex items-center gap-xs px-sm py-xs rounded-lg font-label-md text-label-md text-on-surface-variant border border-outline-variant hover:bg-surface-container-high transition-colors">
                 <span class="material-symbols-outlined" style="font-size:16px;">mail</span></button>
             </div>`
          : `<button data-generate="${i.id}" class="inline-flex items-center gap-xs px-md py-xs rounded-lg font-label-md text-label-md text-on-primary bg-primary hover:bg-primary-container shadow-sm transition-colors">
               <span class="material-symbols-outlined" style="font-size:16px;">receipt_long</span>Generate &amp; mark paid</button>`;
        return `
        <tr class="border-b border-outline-variant hover:bg-surface-container-low transition-colors" data-invoice-id="${i.id}">
          <td class="py-md px-lg font-body-md text-body-md text-on-surface font-medium">${escapeHtml(i.invoice_number)}</td>
          <td class="py-md px-lg font-body-md text-body-md text-on-surface-variant">${escapeHtml(i.student_name)}</td>
          <td class="py-md px-lg font-body-md text-body-md text-on-surface-variant">${escapeHtml(i.course_name || '—')}<span class="block font-label-md text-label-md text-on-surface-variant/70">${emiLabel(i)}</span></td>
          <td class="py-md px-lg font-body-md text-body-md text-on-surface-variant">${fmtDate(i.due_date)}</td>
          <td class="py-md px-lg font-body-md text-body-md text-on-surface font-medium">${fmtMoney(i.amount_cents)}</td>
          <td class="py-md px-lg">${statusBadge(i.status)}</td>
          <td class="py-md px-lg text-right">${action}</td>
        </tr>`;
      }).join('')
    : `<tr><td colspan="7" class="p-md text-center text-on-surface-variant">${allInvoices.length ? 'No invoices match your search.' : 'No invoices yet. They are created when students register.'}</td></tr>`;

  tbody.querySelectorAll('[data-generate]').forEach(btn => {
    btn.addEventListener('click', () => {
      const inv = allInvoices.find(i => String(i.id) === btn.dataset.generate);
      if (inv) generateAndMarkPaid(inv, btn);
    });
  });
  tbody.querySelectorAll('[data-download]').forEach(btn => {
    btn.addEventListener('click', () => {
      const inv = allInvoices.find(i => String(i.id) === btn.dataset.download);
      if (inv) generateInvoicePdf(inv).catch(err => alert(err.message));
    });
  });
  tbody.querySelectorAll('[data-email]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const inv = allInvoices.find(i => String(i.id) === btn.dataset.email);
      if (!inv) return;
      btn.disabled = true;
      try {
        const res = await emailInvoicePdf(inv);
        showToast(res.sent ? `Invoice re-sent to ${res.to}.` : 'Email NOT sent — SMTP is not configured on the server.', !res.sent);
      } catch (err) {
        showToast('Email failed: ' + err.message, true);
      } finally {
        btn.disabled = false;
      }
    });
  });
}

async function load() {
  try {
    const invData = await api.get('/invoices');
    document.querySelector('[data-stat="outstanding"]').textContent = fmtMoney(invData.totals.outstanding_cents);
    document.querySelector('[data-stat="collected"]').textContent = fmtMoney(invData.totals.paid_cents);
    document.querySelector('[data-stat="overdue-count"]').textContent =
      invData.totals.overdue_count + ' overdue • ' + invData.invoices.filter(i => i.status === 'pending').length + ' pending';

    allInvoices = invData.invoices;
    renderInvoiceTable();
  } catch (err) {
    document.getElementById('invoices-tbody').innerHTML = `<tr><td colspan="7" class="p-md text-error">${escapeHtml(err.message)}</td></tr>`;
  }
}

// Transient bottom-right notification.
function showToast(message, isError) {
  let el = document.getElementById('invoice-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'invoice-toast';
    el.className = 'fixed bottom-6 right-6 z-50 max-w-sm px-md py-sm rounded-lg shadow-lg font-body-md text-body-md text-white transition-opacity duration-300';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.style.background = isError ? '#ba1a1a' : '#1b6b4f';
  el.style.opacity = '1';
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.style.opacity = '0'; }, 6000);
}

// Generating an invoice means the money was received, so mark the installment
// paid, download the admin's copy, and automatically email it to the student.
async function generateAndMarkPaid(invoice, btn) {
  if (!confirm(`Generate invoice ${invoice.invoice_number} for ${invoice.student_name}?\n\nThis marks the installment as PAID and emails the receipt to the student.`)) return;
  if (btn) { btn.disabled = true; btn.classList.add('opacity-60', 'cursor-not-allowed'); }
  try {
    const { invoice: updated } = await api.patch('/invoices/' + invoice.id, { status: 'paid' });
    // PATCH returns the raw row (no joins); keep the display fields for the PDF.
    const forPdf = { ...invoice, status: 'paid', paid_at: updated.paid_at };
    await load();

    const doc = buildInvoiceDoc(forPdf);
    doc.save(invoiceFileName(forPdf)); // admin keeps a copy

    // Auto-email the same PDF to the student. A failure here must not undo the
    // payment that already succeeded — just inform the admin.
    try {
      const res = await emailInvoicePdf(forPdf, doc);
      if (res.sent) showToast(`Invoice ${forPdf.invoice_number} emailed to ${res.to}.`);
      else showToast(`Invoice generated. Email NOT sent — SMTP is not configured on the server.`, true);
    } catch (err) {
      showToast(`Invoice generated, but emailing failed: ${err.message}`, true);
    }
  } catch (err) {
    alert(err.message);
    if (btn) { btn.disabled = false; btn.classList.remove('opacity-60', 'cursor-not-allowed'); }
  }
}

// ---------- PDF generation ----------

function buildInvoiceDoc(invoice) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('The PDF library failed to load. Please refresh the page and try again.');
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;

  // Header band
  doc.setFillColor(139, 79, 27); // brand primary
  doc.rect(0, 0, pageWidth, 90, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'normal');
  doc.setFontSize(22);
  doc.text('SEVEN STONES STUDIO', margin, 45);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Music Academy — Invoice / Payment Receipt', margin, 65);

  doc.setTextColor(33, 26, 22);

  // Invoice meta
  let y = 130;
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Invoice', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Invoice No: ${invoice.invoice_number}`, pageWidth - margin, y - 14, { align: 'right' });
  doc.text(`Date: ${fmtDate(invoice.paid_at || invoice.issued_at)}`, pageWidth - margin, y, { align: 'right' });
  if (invoice.due_date) doc.text(`Due Date: ${fmtDate(invoice.due_date)}`, pageWidth - margin, y + 14, { align: 'right' });

  // Divider
  y += 30;
  doc.setDrawColor(216, 194, 181);
  doc.line(margin, y, pageWidth - margin, y);

  // Student details
  y += 28;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Billed To', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  y += 18;
  doc.text(`Name: ${invoice.student_name || '—'}`, margin, y);
  y += 16;
  doc.text(`Email: ${invoice.student_email || '—'}`, margin, y);
  y += 16;
  doc.text(`Phone: ${invoice.student_phone || '—'}`, margin, y);

  // Details table
  y += 36;
  const tableTop = y;
  const rowH = 26;
  const installment = invoice.emi_number
    ? (invoice.emi_total ? `${ordinal(invoice.emi_number)} of ${invoice.emi_total}` : ordinal(invoice.emi_number))
    : '—';
  const rows = [
    ['Course', invoice.course_name || '—'],
    ['EMI Installment', installment],
    ['Amount Paid', fmtMoneyPdf(invoice.amount_cents)],
    ['Status', invoice.status === 'paid' ? 'Paid' : (invoice.status === 'overdue' ? 'Overdue' : 'Pending')],
  ];

  doc.setFillColor(249, 235, 228);
  doc.rect(margin, y, pageWidth - margin * 2, 28, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Description', margin + 10, y + 18);
  doc.text('Details', pageWidth - margin - 10, y + 18, { align: 'right' });
  y += 28;

  doc.setFont('helvetica', 'normal');
  rows.forEach(([label, value], idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(255, 248, 245);
      doc.rect(margin, y, pageWidth - margin * 2, rowH, 'F');
    }
    doc.text(label, margin + 10, y + 17);
    doc.text(String(value), pageWidth - margin - 10, y + 17, { align: 'right' });
    y += rowH;
  });

  doc.setDrawColor(216, 194, 181);
  doc.rect(margin, tableTop + 28, pageWidth - margin * 2, rows.length * rowH);

  // Note
  y += 36;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(10);
  doc.text('Thank you for your payment. This receipt has been generated for your records.', margin, y);

  // Footer
  doc.setDrawColor(216, 194, 181);
  doc.line(margin, pageHeight - 70, pageWidth - margin, pageHeight - 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Seven Stones Studio', margin, pageHeight - 50);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const contactLine = [
    academyInfo && academyInfo.support_email ? `Email: ${academyInfo.support_email}` : null,
    academyInfo && academyInfo.support_phone ? `Phone: ${academyInfo.support_phone}` : null,
  ].filter(Boolean).join('   |   ');
  doc.text(contactLine || 'Contact your academy administrator for support.', margin, pageHeight - 36);

  return doc;
}

function invoiceFileName(invoice) {
  return `${invoice.invoice_number}-${(invoice.student_name || 'student').replace(/\s+/g, '_')}.pdf`;
}

// Download the PDF (admin's copy).
async function generateInvoicePdf(invoice) {
  buildInvoiceDoc(invoice).save(invoiceFileName(invoice));
}

// Email the PDF to the student via the backend (Zoho SMTP).
async function emailInvoicePdf(invoice, doc) {
  const d = doc || buildInvoiceDoc(invoice);
  const pdfBase64 = d.output('datauristring').split(',')[1];
  return api.post('/invoices/' + invoice.id + '/email', { pdf_base64: pdfBase64 });
}

document.addEventListener('DOMContentLoaded', () => {
  load();

  // Pre-fetch academy contact details for the PDF footer.
  api.get('/settings').then(data => { academyInfo = data.academy; }).catch(() => {});

  const search = document.getElementById('invoice-search');
  if (search) {
    search.addEventListener('input', () => { invoiceFilter.q = search.value.trim(); renderInvoiceTable(); });
  }
  const statusFilter = document.getElementById('invoice-status-filter');
  if (statusFilter) {
    statusFilter.addEventListener('change', () => { invoiceFilter.status = statusFilter.value; renderInvoiceTable(); });
  }
});
