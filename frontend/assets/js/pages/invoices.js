// Invoices: list, stats, generate new

function statusBadge(status) {
  const base = 'inline-flex items-center px-sm py-xs rounded-full font-label-md text-label-md';
  if (status === 'paid')    return `<span class="${base} bg-surface-container-highest text-on-surface-variant">Paid</span>`;
  if (status === 'overdue') return `<span class="${base} bg-error-container text-on-error-container">Overdue</span>`;
  return `<span class="${base} bg-secondary-container text-on-secondary-container">Pending</span>`;
}

let allInvoices = [];           // full set from the API
const invoiceFilter = { q: '', status: '' };

function renderInvoiceTable() {
  const tbody = document.getElementById('invoices-tbody');
  const q = invoiceFilter.q.toLowerCase();
  const rows = allInvoices.filter(i => {
    if (invoiceFilter.status && i.status !== invoiceFilter.status) return false;
    if (!q) return true;
    return (i.invoice_number || '').toLowerCase().includes(q) ||
           (i.student_name || '').toLowerCase().includes(q);
  });

  tbody.innerHTML = rows.length
    ? rows.map(i => `
        <tr class="border-b border-outline-variant hover:bg-surface-container-low transition-colors group" data-invoice-id="${i.id}">
          <td class="py-md px-lg font-body-md text-body-md text-on-surface font-medium">${escapeHtml(i.invoice_number)}</td>
          <td class="py-md px-lg font-body-md text-body-md text-on-surface-variant">${escapeHtml(i.student_name)}</td>
          <td class="py-md px-lg font-body-md text-body-md text-on-surface-variant">${fmtDate(i.issued_at)}</td>
          <td class="py-md px-lg font-body-md text-body-md text-on-surface font-medium">${fmtMoney(i.amount_cents)}</td>
          <td class="py-md px-lg flex items-center gap-sm">
            ${statusBadge(i.status)}
            ${i.status !== 'paid' ? `<button data-mark-paid="${i.id}" class="text-primary text-xs underline">mark paid</button>` : ''}
          </td>
        </tr>`).join('')
    : `<tr><td colspan="5" class="p-md text-center text-on-surface-variant">${allInvoices.length ? 'No invoices match your search.' : 'No invoices yet.'}</td></tr>`;

  tbody.querySelectorAll('[data-mark-paid]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try { await api.patch('/invoices/' + btn.dataset.markPaid, { status: 'paid' }); await load(); }
      catch (err) { alert(err.message); }
    });
  });
}

async function load() {
  try {
    const [invData, students] = await Promise.all([api.get('/invoices'), api.get('/students')]);

    // Stats
    document.querySelector('[data-stat="outstanding"]').textContent = fmtMoney(invData.totals.outstanding_cents);
    document.querySelector('[data-stat="collected"]').textContent = fmtMoney(invData.totals.paid_cents);
    document.querySelector('[data-stat="overdue-count"]').textContent =
      invData.totals.overdue_count + ' overdue • ' + invData.invoices.filter(i => i.status === 'pending').length + ' pending';

    // Table (filtered client-side)
    allInvoices = invData.invoices;
    renderInvoiceTable();

    // Populate student select in modal
    const sel = document.getElementById('invoice-student-select');
    sel.innerHTML = '<option disabled selected value="">Select a student</option>' +
      students.students.map(s => `<option value="${s.id}">${escapeHtml(s.full_name)}</option>`).join('');
  } catch (err) {
    document.getElementById('invoices-tbody').innerHTML = `<tr><td colspan="5" class="p-md text-error">${escapeHtml(err.message)}</td></tr>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  load();

  const search = document.getElementById('invoice-search');
  if (search) {
    search.addEventListener('input', () => { invoiceFilter.q = search.value.trim(); renderInvoiceTable(); });
  }
  const statusFilter = document.getElementById('invoice-status-filter');
  if (statusFilter) {
    statusFilter.addEventListener('change', () => { invoiceFilter.status = statusFilter.value; renderInvoiceTable(); });
  }

  const form = document.getElementById('new-invoice-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const body = {
      student_id: parseInt(fd.get('student_id'), 10),
      amount_cents: Math.round(parseFloat(fd.get('amount')) * 100),
      due_date: fd.get('due_date') || null,
    };
    try {
      await api.post('/invoices', body);
      document.getElementById('new-invoice-modal').classList.add('hidden');
      form.reset();
      await load();
    } catch (err) { alert(err.message); }
  });
});
