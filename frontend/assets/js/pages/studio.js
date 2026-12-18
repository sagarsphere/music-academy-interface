// Studio: client directory, client invoices (draft → sent → paid) and the
// studio's payment details. Separate from the academy's EMI invoices.
//
// Totals shown in the editor are a live preview; the server recomputes them.
// PDFs are built here with jsPDF (same file is downloaded and emailed).

const S = {
  settings: {},
  services: [],
  units: [],
  canEditSettings: false,
  invoices: [],
  totals: null,
  clients: [],
  invFilter: { q: '', status: '' },
  clientQ: '',
  // Invoice editor state
  editing: null,      // invoice row being edited, or null for a new one
  items: [],          // [{service, description, qty, unit, rate}] — rate in rupees (string)
  selected: new Set() // ticked services
};

// ---------- formatting helpers ------------------------------------------------

function rupee(cents) {
  const n = Number(cents || 0) / 100;
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function toCents(v) {
  const n = parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function centsToInput(c) {
  if (!c) return '';
  return (c / 100).toFixed(2).replace(/\.00$/, '');
}

// Parse YYYY-MM-DD as a local date (no time-zone shift).
function parseDay(iso) {
  if (!iso) return null;
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function fmtDay(iso) {
  const d = parseDay(iso);
  return d ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

function isoDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(iso, n) {
  const d = parseDay(iso);
  d.setDate(d.getDate() + (parseInt(n, 10) || 0));
  return isoDay(d);
}

const esc = (s) => escapeHtml(s);

// Indian numbering words, e.g. 125000 → "One Lakh Twenty Five Thousand".
function numberWords(n) {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
    'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''));
  const three = (x) => [x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' : '', x % 100 ? two(x % 100) : ''].filter(Boolean).join(' ');
  if (!n) return 'Zero';
  const parts = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(numberWords(crore) + ' Crore');
  if (lakh) parts.push(two(lakh) + ' Lakh');
  if (thousand) parts.push(two(thousand) + ' Thousand');
  if (n) parts.push(three(n));
  return parts.join(' ');
}

function amountInWords(cents) {
  const r = Math.floor(cents / 100);
  const p = cents % 100;
  return `Rupees ${numberWords(r)}${p ? ' and ' + numberWords(p) + ' Paise' : ''} Only`;
}

const STATUS_META = {
  draft:     { label: 'Draft',     cls: 'bg-surface-container-high text-on-surface-variant border border-outline-variant' },
  sent:      { label: 'Unpaid',    cls: 'bg-secondary-container text-on-secondary-container' },
  partial:   { label: 'Part paid', cls: 'bg-tertiary-fixed text-on-tertiary-fixed-variant' },
  overdue:   { label: 'Overdue',   cls: 'bg-error-container text-on-error-container' },
  paid:      { label: 'Paid',      cls: 'bg-[#d3f0e2] text-[#0f5132]' },
  cancelled: { label: 'Cancelled', cls: 'bg-surface-container-highest text-on-surface-variant line-through' },
};

function statusBadge(status) {
  const m = STATUS_META[status] || STATUS_META.draft;
  return `<span class="inline-flex items-center px-sm py-xs rounded-full font-label-md text-label-md whitespace-nowrap ${m.cls}">${m.label}</span>`;
}

function showToast(message, isError) {
  let el = document.getElementById('studio-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'studio-toast';
    el.setAttribute('role', 'status');
    el.className = 'fixed bottom-6 right-6 z-[70] max-w-sm px-md py-sm rounded-lg shadow-lg font-body-md text-body-md text-white transition-opacity duration-300';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.style.background = isError ? '#ba1a1a' : '#1b6b4f';
  el.style.opacity = '1';
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.style.opacity = '0'; }, 6000);
}

// ---------- modals ------------------------------------------------------------

function openModal(id) {
  document.getElementById(id).hidden = false;
  document.body.classList.add('modal-open');
}

function closeModal(id) {
  document.getElementById(id).hidden = true;
  if (!document.querySelector('#invoice-modal:not([hidden]), #client-modal:not([hidden]), #small-modal:not([hidden])')) {
    document.body.classList.remove('modal-open');
  }
}

let smallSubmit = null;
function openSmallDialog({ title, body, confirmLabel, onConfirm }) {
  document.getElementById('small-modal-title').textContent = title;
  document.getElementById('small-modal-body').innerHTML = body;
  document.getElementById('small-modal-confirm').textContent = confirmLabel;
  smallSubmit = onConfirm;
  openModal('small-modal');
  const first = document.querySelector('#small-modal-body input, #small-modal-body textarea');
  if (first) first.focus();
}

// ---------- data loading ------------------------------------------------------

async function loadSettings() {
  const data = await api.get('/studio/settings');
  S.settings = data.settings || {};
  S.services = data.services || [];
  S.units = data.units || [];
  S.canEditSettings = !!data.can_edit_settings;
}

async function loadData() {
  const [inv, cl] = await Promise.all([api.get('/studio/invoices'), api.get('/studio/clients')]);
  S.invoices = inv.invoices;
  S.totals = inv.totals;
  S.clients = cl.clients;
  renderStats();
  renderInvoices();
  renderClients();
}

function renderStats() {
  const t = S.totals || {};
  const set = (k, v) => { const el = document.querySelector(`[data-stat="${k}"]`); if (el) el.textContent = v; };
  set('billed', rupee(t.billed_cents));
  set('drafts', `${t.draft_count || 0} draft${t.draft_count === 1 ? '' : 's'} not yet sent`);
  set('received', rupee(t.received_cents));
  set('outstanding', rupee(t.outstanding_cents));
  set('overdue', `${t.overdue_count || 0} overdue`);
  set('clients', String(t.client_count || 0));
}

// ---------- tabs --------------------------------------------------------------

function showTab(name) {
  if (!['invoices', 'clients', 'billing'].includes(name)) name = 'invoices';
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
}

// ---------- invoices table ----------------------------------------------------

function matchesStatus(inv, f) {
  if (!f) return true;
  if (f === 'unpaid') return ['sent', 'partial', 'overdue'].includes(inv.status);
  return inv.status === f;
}

function renderInvoices() {
  const tbody = document.getElementById('inv-tbody');
  const q = S.invFilter.q.toLowerCase();
  const rows = S.invoices.filter((i) => {
    if (!matchesStatus(i, S.invFilter.status)) return false;
    if (!q) return true;
    return [i.invoice_number, i.client_name, i.client_organisation, i.project_title, i.client_phone]
      .some((v) => (v || '').toLowerCase().includes(q));
  });

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="p-lg text-center text-on-surface-variant">${
      S.invoices.length ? 'No invoices match your search.'
        : 'No client invoices yet. Click <strong>New Invoice</strong> to draft your first one.'}</td></tr>`;
    return;
  }

  const iconBtn = 'p-xs rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors';
  tbody.innerHTML = rows.map((i) => {
    const balance = i.total_cents - i.amount_paid_cents;
    const services = i.services || [];
    const chips = services.slice(0, 2).map((s) =>
      `<span class="inline-block px-2 py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-label-md text-label-md text-on-surface-variant whitespace-nowrap">${esc(s)}</span>`).join(' ')
      + (services.length > 2 ? ` <span class="font-label-md text-label-md text-on-surface-variant">+${services.length - 2}</span>` : '');
    return `
      <tr class="border-b border-outline-variant hover:bg-surface-container-low transition-colors">
        <td class="py-md px-md align-top">
          <button data-act="edit" data-id="${i.id}" class="font-body-md text-body-md text-on-surface font-medium hover:text-primary text-left whitespace-nowrap">${esc(i.invoice_number)}</button>
          <span class="block font-label-md text-label-md text-on-surface-variant">${fmtDay(i.issue_date)}</span>
        </td>
        <td class="py-md px-md align-top font-body-md text-body-md">
          <span class="text-on-surface">${esc(i.client_name)}</span>
          ${i.client_organisation ? `<span class="block font-label-md text-label-md text-on-surface-variant">${esc(i.client_organisation)}</span>` : ''}
          ${i.project_title ? `<span class="block font-label-md text-label-md text-on-surface-variant/80 italic">${esc(i.project_title)}</span>` : ''}
        </td>
        <td class="py-md px-md align-top"><div class="flex flex-wrap gap-1 max-w-[220px]">${chips || '<span class="text-on-surface-variant">—</span>'}</div></td>
        <td class="py-md px-md align-top font-body-md text-body-md text-on-surface-variant whitespace-nowrap">${fmtDay(i.due_date)}</td>
        <td class="py-md px-md align-top font-body-md text-body-md text-on-surface font-medium text-right whitespace-nowrap">${rupee(i.total_cents)}</td>
        <td class="py-md px-md align-top font-body-md text-body-md text-right whitespace-nowrap ${balance > 0 && i.status !== 'cancelled' ? 'text-on-surface' : 'text-on-surface-variant'}">${i.status === 'cancelled' ? '—' : rupee(balance)}</td>
        <td class="py-md px-md align-top">${statusBadge(i.status)}</td>
        <td class="py-md px-md align-top text-right whitespace-nowrap">
          <button data-act="edit" data-id="${i.id}" title="Edit invoice" aria-label="Edit invoice" class="${iconBtn}"><span class="material-symbols-outlined" style="font-size:20px;">edit</span></button>
          <button data-act="download" data-id="${i.id}" title="Download PDF" aria-label="Download PDF" class="${iconBtn}"><span class="material-symbols-outlined" style="font-size:20px;">download</span></button>
          <button data-act="email" data-id="${i.id}" title="Email to client" aria-label="Email to client" class="${iconBtn}"><span class="material-symbols-outlined" style="font-size:20px;">send</span></button>
          <button data-act="more" data-id="${i.id}" title="More actions" aria-label="More actions" aria-haspopup="menu" class="${iconBtn}"><span class="material-symbols-outlined" style="font-size:20px;">more_vert</span></button>
        </td>
      </tr>`;
  }).join('');
}

function findInvoice(id) {
  return S.invoices.find((i) => String(i.id) === String(id));
}

function onInvoiceAction(act, id, btn) {
  const inv = findInvoice(id);
  if (!inv) return;
  if (act === 'edit') return openInvoiceEditor(inv);
  if (act === 'download') return downloadPdf(inv);
  if (act === 'email') return emailDialog(inv);
  if (act === 'more') return openRowMenu(inv, btn);
}

// Context menu with status actions that depend on the invoice's state.
function openRowMenu(inv, anchor) {
  const menu = document.getElementById('row-menu');
  const items = [];
  const st = inv.status;
  if (st === 'draft') items.push(['mark-sent', 'outgoing_mail', 'Mark as sent']);
  if (['draft', 'sent', 'partial', 'overdue'].includes(st)) {
    items.push(['payment', 'payments', 'Record payment']);
    items.push(['mark-paid', 'task_alt', 'Mark fully paid']);
  }
  items.push(['duplicate', 'content_copy', 'Duplicate as new draft']);
  if (st === 'cancelled') items.push(['restore', 'settings_backup_restore', 'Restore invoice']);
  else if (st !== 'draft') items.push(['cancel', 'block', 'Cancel invoice', true]);
  if (st === 'draft') items.push(['delete', 'delete', 'Delete draft', true]);

  menu.innerHTML = items.map(([key, icon, label, danger]) => `
    <button role="menuitem" data-menu="${key}" class="w-full flex items-center gap-sm px-md py-sm text-left font-body-md text-body-md hover:bg-surface-container-high ${danger ? 'text-error' : 'text-on-surface'}">
      <span class="material-symbols-outlined" style="font-size:18px;">${icon}</span>${label}</button>`).join('');
  menu.hidden = false;
  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.right - mw)) + 'px';
  menu.style.top = (r.bottom + mh + 8 > window.innerHeight ? r.top - mh - 4 : r.bottom + 4) + 'px';
  menu.onclick = (e) => {
    const b = e.target.closest('[data-menu]');
    if (!b) return;
    closeRowMenu();
    runMenuAction(b.dataset.menu, inv);
  };
  const first = menu.querySelector('button');
  if (first) first.focus();
}

function closeRowMenu() {
  const menu = document.getElementById('row-menu');
  if (menu) menu.hidden = true;
}

async function runMenuAction(key, inv) {
  try {
    if (key === 'mark-sent') {
      await api.patch(`/studio/invoices/${inv.id}`, { status: 'sent' });
      showToast(`${inv.invoice_number} marked as sent.`);
    } else if (key === 'mark-paid') {
      if (!confirm(`Mark ${inv.invoice_number} as fully paid (${rupee(inv.total_cents)})?`)) return;
      await api.patch(`/studio/invoices/${inv.id}`, { status: 'paid' });
      showToast(`${inv.invoice_number} marked as paid.`);
    } else if (key === 'payment') {
      return paymentDialog(inv);
    } else if (key === 'duplicate') {
      return openInvoiceEditor(inv, { duplicate: true });
    } else if (key === 'cancel') {
      if (!confirm(`Cancel invoice ${inv.invoice_number}? It stays in your records, marked as cancelled.`)) return;
      await api.patch(`/studio/invoices/${inv.id}`, { status: 'cancelled' });
      showToast(`${inv.invoice_number} cancelled.`);
    } else if (key === 'restore') {
      await api.patch(`/studio/invoices/${inv.id}`, { status: 'sent' });
      showToast(`${inv.invoice_number} restored.`);
    } else if (key === 'delete') {
      if (!confirm(`Delete draft ${inv.invoice_number}? This cannot be undone.`)) return;
      await api.del(`/studio/invoices/${inv.id}`);
      showToast(`Draft ${inv.invoice_number} deleted.`);
    }
    await loadData();
  } catch (err) {
    showToast(err.message, true);
  }
}

function paymentDialog(inv) {
  const balance = inv.total_cents - inv.amount_paid_cents;
  openSmallDialog({
    title: `Record payment — ${inv.invoice_number}`,
    body: `
      <p class="text-on-surface-variant">Total ${rupee(inv.total_cents)} · received so far ${rupee(inv.amount_paid_cents)} · <strong class="text-on-surface">balance ${rupee(balance)}</strong></p>
      <label class="flex flex-col gap-xs"><span class="font-label-md text-label-md text-on-surface-variant">Amount received (₹)</span>
        <input name="amount" type="number" min="0.01" step="0.01" max="${(balance / 100).toFixed(2)}" value="${(balance / 100).toFixed(2)}" required class="sf"></label>`,
    confirmLabel: 'Record payment',
    onConfirm: async (form) => {
      const amount = toCents(form.amount.value);
      await api.post(`/studio/invoices/${inv.id}/payments`, { amount_cents: amount });
      showToast(`Payment of ${rupee(amount)} recorded on ${inv.invoice_number}.`);
      await loadData();
    },
  });
}

function emailDialog(inv) {
  if (!inv.client_email) {
    showToast(`${inv.client_name} has no email address. Edit the invoice to add one.`, true);
    return;
  }
  openSmallDialog({
    title: `Email ${inv.invoice_number}`,
    body: `
      <p class="text-on-surface-variant">The invoice PDF will be sent to <strong class="text-on-surface">${esc(inv.client_email)}</strong>${inv.status === 'draft' ? ' and the invoice will be marked as sent' : ''}.</p>
      <label class="flex flex-col gap-xs"><span class="font-label-md text-label-md text-on-surface-variant">Personal message (optional)</span>
        <textarea name="message" rows="4" class="sf resize-y" placeholder="Hi! Sharing the invoice for this week's sessions…"></textarea></label>`,
    confirmLabel: 'Send email',
    onConfirm: async (form) => {
      await sendInvoiceEmail(inv, form.message.value);
    },
  });
}

async function sendInvoiceEmail(inv, message) {
  const doc = buildStudioPdf(inv, S.settings);
  const pdf_base64 = doc.output('datauristring').split(',')[1];
  const res = await api.post(`/studio/invoices/${inv.id}/email`, { pdf_base64, message: message || '' });
  if (res.sent) showToast(`Invoice ${inv.invoice_number} emailed to ${res.to}.`);
  else showToast('Email NOT sent — SMTP is not configured on the server. Download the PDF and share it instead.', true);
  await loadData();
  return res;
}

function downloadPdf(inv) {
  try {
    buildStudioPdf(inv, S.settings).save(pdfFileName(inv));
  } catch (err) {
    showToast(err.message, true);
  }
}

function pdfFileName(inv) {
  return `${inv.invoice_number.replace(/[\/\\]/g, '-')}-${(inv.client_name || 'client').replace(/[^\w]+/g, '_')}.pdf`;
}

// ---------- clients table -----------------------------------------------------

function renderClients() {
  const tbody = document.getElementById('client-tbody');
  const q = S.clientQ.toLowerCase();
  const rows = S.clients.filter((c) => !q || [c.full_name, c.organisation, c.phone, c.email]
    .some((v) => (v || '').toLowerCase().includes(q)));

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="p-lg text-center text-on-surface-variant">${
      S.clients.length ? 'No clients match your search.' : 'No clients yet. They are added automatically when you save an invoice, or click <strong>New Client</strong>.'}</td></tr>`;
    return;
  }
  const iconBtn = 'p-xs rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors';
  tbody.innerHTML = rows.map((c) => `
    <tr class="border-b border-outline-variant hover:bg-surface-container-low transition-colors">
      <td class="py-md px-md align-top font-body-md text-body-md">
        <span class="text-on-surface font-medium">${esc(c.full_name)}</span>
        ${c.organisation ? `<span class="block font-label-md text-label-md text-on-surface-variant">${esc(c.organisation)}</span>` : ''}
      </td>
      <td class="py-md px-md align-top font-body-md text-body-md text-on-surface-variant">
        ${c.phone ? `<a class="hover:text-primary" href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : '—'}
        ${c.email ? `<span class="block font-label-md text-label-md"><a class="hover:text-primary" href="mailto:${esc(c.email)}">${esc(c.email)}</a></span>` : ''}
      </td>
      <td class="py-md px-md align-top text-right font-body-md text-body-md text-on-surface-variant">${c.invoice_count}</td>
      <td class="py-md px-md align-top text-right font-body-md text-body-md text-on-surface whitespace-nowrap">${rupee(c.billed_cents)}</td>
      <td class="py-md px-md align-top text-right font-body-md text-body-md whitespace-nowrap ${c.outstanding_cents > 0 ? 'text-error font-medium' : 'text-on-surface-variant'}">${rupee(c.outstanding_cents)}</td>
      <td class="py-md px-md align-top font-body-md text-body-md text-on-surface-variant whitespace-nowrap">${fmtDay(c.last_invoice_date)}</td>
      <td class="py-md px-md align-top text-right whitespace-nowrap">
        <button data-cact="invoice" data-id="${c.id}" title="New invoice for this client" class="inline-flex items-center gap-xs px-sm py-xs rounded-lg font-label-md text-label-md text-primary border border-primary/40 hover:bg-primary-container/20 transition-colors mr-xs">
          <span class="material-symbols-outlined" style="font-size:16px;">note_add</span>Invoice</button>
        <button data-cact="edit" data-id="${c.id}" title="Edit client" aria-label="Edit client" class="${iconBtn}"><span class="material-symbols-outlined" style="font-size:20px;">edit</span></button>
        <button data-cact="delete" data-id="${c.id}" title="Delete client" aria-label="Delete client" class="${iconBtn} hover:!text-error"><span class="material-symbols-outlined" style="font-size:20px;">delete</span></button>
      </td>
    </tr>`).join('');
}

function findClient(id) {
  return S.clients.find((c) => String(c.id) === String(id));
}

async function onClientAction(act, id) {
  const c = findClient(id);
  if (!c) return;
  if (act === 'invoice') return openInvoiceEditor(null, { client: c });
  if (act === 'edit') return openClientEditor(c);
  if (act === 'delete') {
    const note = c.invoice_count ? `\n\nTheir ${c.invoice_count} invoice(s) are kept — client details are saved on each invoice.` : '';
    if (!confirm(`Delete client ${c.full_name}?${note}`)) return;
    try {
      await api.del(`/studio/clients/${c.id}`);
      showToast(`${c.full_name} deleted.`);
      await loadData();
    } catch (err) { showToast(err.message, true); }
  }
}

let editingClientId = null;
function openClientEditor(c) {
  const form = document.getElementById('client-form');
  form.reset();
  editingClientId = c ? c.id : null;
  document.getElementById('client-modal-title').textContent = c ? 'Edit Client' : 'New Client';
  document.getElementById('client-form-error').hidden = true;
  if (c) {
    ['full_name', 'phone', 'email', 'organisation', 'address', 'gstin', 'notes'].forEach((k) => { form[k].value = c[k] || ''; });
  }
  openModal('client-modal');
  form.full_name.focus();
}

async function saveClient(e) {
  e.preventDefault();
  const form = e.target;
  const errEl = document.getElementById('client-form-error');
  errEl.hidden = true;
  const body = {};
  ['full_name', 'phone', 'email', 'organisation', 'address', 'gstin', 'notes'].forEach((k) => { body[k] = form[k].value.trim(); });
  try {
    if (editingClientId) await api.patch(`/studio/clients/${editingClientId}`, body);
    else await api.post('/studio/clients', body);
    closeModal('client-modal');
    showToast(`Client ${body.full_name} saved.`);
    await loadData();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  }
}

// ---------- payment details (admin-only edit) ----------------------------------

const BILLING_FIELDS = ['account_holder', 'bank_name', 'account_type', 'account_number', 'ifsc_code', 'branch', 'upi_id',
  'business_name', 'address', 'phone', 'email', 'gstin', 'pan', 'default_tax_percent', 'default_due_days', 'default_terms'];

function fillBillingForm() {
  const form = document.getElementById('billing-form');
  BILLING_FIELDS.forEach((k) => { if (form[k]) form[k].value = S.settings[k] == null ? '' : S.settings[k]; });
  const ro = !S.canEditSettings;
  form.querySelectorAll('input, select, textarea').forEach((el) => { el.disabled = ro; });
  document.getElementById('billing-actions').hidden = ro;
  document.getElementById('billing-readonly-note').hidden = !ro;
  document.getElementById('billing-lock').hidden = !ro;
}

async function saveBilling(e) {
  e.preventDefault();
  const form = e.target;
  const status = document.getElementById('billing-status');
  const body = {};
  BILLING_FIELDS.forEach((k) => { body[k] = form[k].value.trim(); });
  status.textContent = 'Saving…';
  status.className = 'font-body-md text-body-md text-on-surface-variant';
  try {
    const res = await api.patch('/studio/settings', body);
    S.settings = res.settings;
    fillBillingForm();
    status.textContent = 'Saved. New invoices will show these details.';
    status.className = 'font-body-md text-body-md text-[#1b6b4f]';
  } catch (err) {
    status.textContent = err.message;
    status.className = 'font-body-md text-body-md text-error';
  }
}

function bankRows(st) {
  return [
    ['Account Name', st.account_holder],
    ['Bank', st.bank_name],
    ['Account No.', st.account_number],
    ['IFSC', st.ifsc_code],
    ['Branch', st.branch],
    ['Account Type', st.account_type],
    ['UPI ID', st.upi_id],
  ].filter(([, v]) => v);
}

function renderBankPreview() {
  const el = document.getElementById('bank-preview');
  const rows = bankRows(S.settings);
  if (!rows.length) {
    el.innerHTML = `<span class="flex items-center gap-xs text-error"><span class="material-symbols-outlined" style="font-size:18px;">warning</span>
      No bank details yet. ${S.canEditSettings ? 'Add them in the <strong>Payment Details</strong> tab.' : 'Ask an administrator to add them under Payment Details.'}</span>`;
    return;
  }
  el.innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-x-lg gap-y-xs">${rows.map(([k, v]) =>
    `<div class="flex gap-sm"><span class="w-28 shrink-0">${k}</span><span class="text-on-surface font-medium break-all">${esc(v)}</span></div>`).join('')}</div>
    <p class="font-label-md text-label-md mt-sm">Managed by the administrator in the Payment Details tab.</p>`;
}

// ---------- invoice editor ----------------------------------------------------

const SERVICE_DEFAULTS = {
  'Recording':           { unit: 'Hour',    hint: 'e.g. Vocal & guitar tracking, Studio A' },
  'Editing':             { unit: 'Hour',    hint: 'e.g. Vocal tuning & timing edits' },
  'Music Production':    { unit: 'Song',    hint: 'e.g. Full arrangement & programming' },
  'Mixing':              { unit: 'Song',    hint: 'e.g. Stereo mix with 2 revisions' },
  'Film Editing/Mixing': { unit: 'Project', hint: 'e.g. Picture edit + 5.1 re-recording mix' },
};

function invForm() { return document.getElementById('invoice-form'); }

function fillClientSelect(selectedId) {
  const sel = document.getElementById('inv-client-select');
  sel.innerHTML = '<option value="">— New client —</option>' + S.clients.map((c) =>
    `<option value="${c.id}">${esc(c.full_name)}${c.organisation ? ' — ' + esc(c.organisation) : ''}</option>`).join('');
  sel.value = selectedId ? String(selectedId) : '';
  updateClientHint();
}

// Last 10 digits, so "+91 98765 43210" and "9876543210" match.
function phoneKey(p) {
  const d = String(p || '').replace(/\D/g, '');
  return d.length >= 6 ? d.slice(-10) : '';
}

// While drafting for a "new" client, spot an existing client with the same
// phone (or exact same name) so the directory doesn't fill with duplicates.
function findLikelyExistingClient() {
  const f = invForm();
  const pk = phoneKey(f.client_phone.value);
  const name = f.client_full_name.value.trim().toLowerCase();
  return S.clients.find((c) => pk && phoneKey(c.phone) === pk)
    || S.clients.find((c) => name && c.full_name.trim().toLowerCase() === name)
    || null;
}

function updateClientHint() {
  const sel = document.getElementById('inv-client-select');
  const hint = document.getElementById('inv-client-hint');
  if (sel.value) {
    hint.textContent = 'Changes to these details also update the client’s record.';
    return;
  }
  const match = findLikelyExistingClient();
  if (match) {
    hint.innerHTML = `<span class="text-on-surface">Looks like an existing client: <strong>${esc(match.full_name)}</strong>${
      match.organisation ? ' (' + esc(match.organisation) + ')' : ''}${match.phone ? ' · ' + esc(match.phone) : ''}.</span>
      <button type="button" data-use-client="${match.id}" class="ml-xs underline text-primary font-medium">Use this client</button>`;
    return;
  }
  hint.textContent = 'A new client will be added to your directory when you save.';
}

function setClientFields(c) {
  const f = invForm();
  f.client_full_name.value = (c && c.full_name) || '';
  f.client_phone.value = (c && c.phone) || '';
  f.client_email.value = (c && c.email) || '';
  f.client_organisation.value = (c && c.organisation) || '';
  f.client_address.value = (c && c.address) || '';
  f.client_gstin.value = (c && c.gstin) || '';
}

function openInvoiceEditor(inv, opts = {}) {
  const f = invForm();
  f.reset();
  const dup = !!opts.duplicate;
  S.editing = inv && !dup ? inv : null;
  document.getElementById('inv-form-error').hidden = true;

  const title = document.getElementById('inv-modal-title');
  const sub = document.getElementById('inv-modal-sub');
  if (S.editing) {
    title.innerHTML = `Edit ${esc(inv.invoice_number)} ${statusBadge(inv.status)}`;
    sub.textContent = `Created ${fmtDay(inv.created_at && inv.created_at.slice(0, 10))}${inv.sent_at ? ' · last emailed ' + fmtDay(inv.sent_at.slice(0, 10)) : ''}`;
  } else {
    title.textContent = dup ? `New Invoice (copy of ${inv.invoice_number})` : 'New Invoice';
    sub.textContent = 'Invoice number is assigned when you save.';
  }
  document.querySelector('[data-save-label]').textContent =
    S.editing && S.editing.status !== 'draft' ? 'Save changes' : 'Save draft';

  const today = isoDay(new Date());
  if (inv) {
    const clientId = inv.client_id && findClient(inv.client_id) ? inv.client_id : '';
    fillClientSelect(clientId);
    setClientFields({
      full_name: inv.client_name, phone: inv.client_phone, email: inv.client_email,
      organisation: inv.client_organisation, address: inv.client_address, gstin: inv.client_gstin,
    });
    f.project_title.value = inv.project_title || '';
    f.session_dates.value = dup ? '' : (inv.session_dates || '');
    f.issue_date.value = dup ? today : inv.issue_date;
    f.due_date.value = dup ? addDays(today, S.settings.default_due_days) : (inv.due_date || '');
    f.discount.value = centsToInput(inv.discount_cents);
    f.tax_percent.value = inv.tax_percent || '';
    f.amount_paid.value = dup ? '' : centsToInput(inv.amount_paid_cents);
    f.notes.value = inv.notes || '';
    f.terms.value = inv.terms || '';
    S.items = (inv.line_items || []).map((it) => ({
      service: it.service || null, description: it.description || '', qty: it.qty, unit: it.unit, rate: centsToInput(it.rate_cents),
    }));
    S.selected = new Set(inv.services || []);
  } else {
    const c = opts.client || null;
    fillClientSelect(c ? c.id : '');
    setClientFields(c);
    f.issue_date.value = today;
    f.due_date.value = addDays(today, S.settings.default_due_days || 0);
    f.tax_percent.value = S.settings.default_tax_percent || '';
    f.terms.value = S.settings.default_terms || '';
    S.items = [];
    S.selected = new Set();
  }

  renderServicesMenu();
  renderItems();
  renderBankPreview();
  updateClientHint();
  recalc();
  openModal('invoice-modal');
  (f.client_full_name.value ? f.project_title : f.client_full_name).focus();
}

// --- services multi-select dropdown ---

function renderServicesMenu() {
  const menu = document.getElementById('services-menu');
  menu.innerHTML = S.services.map((s) => `
    <label class="flex items-center gap-sm px-sm py-sm rounded-md hover:bg-surface-container-low cursor-pointer font-body-md text-body-md text-on-surface">
      <input type="checkbox" value="${esc(s)}" ${S.selected.has(s) ? 'checked' : ''} class="rounded border-outline-variant text-primary focus:ring-primary">
      <span>${esc(s)}</span>
    </label>`).join('') +
    `<p class="px-sm pt-xs pb-xs font-label-md text-label-md text-on-surface-variant border-t border-outline-variant mt-xs">Ticking a service adds a line for it below.</p>`;
  updateServicesSummary();
}

function updateServicesSummary() {
  const el = document.getElementById('services-summary');
  const list = S.services.filter((s) => S.selected.has(s));
  el.textContent = list.length ? list.join(', ') : 'Select services…';
  el.classList.toggle('text-on-surface-variant', !list.length);
  el.classList.toggle('text-on-surface', !!list.length);
}

function toggleServicesMenu(open) {
  const menu = document.getElementById('services-menu');
  const btn = document.getElementById('services-toggle');
  const show = open == null ? menu.hidden : open;
  menu.hidden = !show;
  btn.setAttribute('aria-expanded', String(show));
}

function onServiceToggle(cb) {
  const s = cb.value;
  if (cb.checked) {
    S.selected.add(s);
    if (!S.items.some((it) => it.service === s)) {
      const d = SERVICE_DEFAULTS[s] || {};
      S.items.push({ service: s, description: '', qty: 1, unit: d.unit || 'Lump sum', rate: '' });
    }
  } else {
    const lines = S.items.filter((it) => it.service === s);
    const filled = lines.some((it) => it.description || toCents(it.rate));
    if (filled && !confirm(`Remove the ${s} line${lines.length > 1 ? 's' : ''} from this invoice?`)) {
      cb.checked = true;
      return;
    }
    S.selected.delete(s);
    S.items = S.items.filter((it) => it.service !== s);
  }
  updateServicesSummary();
  renderItems();
  recalc();
}

// --- line items ---

function renderItems() {
  const wrap = document.getElementById('line-items');
  if (!S.items.length) {
    wrap.innerHTML = `<div class="rounded-lg border border-dashed border-outline-variant p-lg text-center font-body-md text-body-md text-on-surface-variant">
      Choose services from the <strong>Services</strong> dropdown above, or add a custom line.</div>`;
    return;
  }
  const unitOpts = (sel) => S.units.map((u) => `<option ${u === sel ? 'selected' : ''}>${esc(u)}</option>`).join('');
  wrap.innerHTML = S.items.map((it, idx) => {
    const d = SERVICE_DEFAULTS[it.service] || {};
    return `
    <div class="grid grid-cols-6 md:grid-cols-12 gap-sm items-start bg-surface-container-low/60 border border-outline-variant/70 rounded-lg p-sm" data-row="${idx}">
      <div class="col-span-6 md:col-span-4 flex flex-col gap-xs">
        ${it.service
          ? `<span class="inline-flex self-start items-center gap-xs px-2 py-0.5 rounded-full bg-primary/5 border border-primary/30 text-primary font-label-md text-label-md"><span class="material-symbols-outlined" style="font-size:14px;">graphic_eq</span>${esc(it.service)}</span>`
          : `<span class="inline-flex self-start px-2 py-0.5 rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant font-label-md text-label-md">Custom</span>`}
        <input data-f="description" value="${esc(it.description)}" placeholder="${esc(d.hint || 'Description')}" aria-label="Description" class="sf py-1.5">
      </div>
      <label class="col-span-2 md:col-span-1 flex flex-col gap-xs md:pt-6"><span class="md:hidden font-label-md text-label-md text-on-surface-variant">Qty</span>
        <input data-f="qty" type="number" min="0" step="0.25" value="${esc(it.qty)}" aria-label="Quantity" class="sf py-1.5 px-sm text-right"></label>
      <label class="col-span-2 md:col-span-2 flex flex-col gap-xs md:pt-6"><span class="md:hidden font-label-md text-label-md text-on-surface-variant">Unit</span>
        <select data-f="unit" aria-label="Unit" class="sf py-1.5 pl-sm pr-7">${unitOpts(it.unit)}</select></label>
      <label class="col-span-2 md:col-span-2 flex flex-col gap-xs md:pt-6"><span class="md:hidden font-label-md text-label-md text-on-surface-variant">Rate (₹)</span>
        <input data-f="rate" type="number" min="0" step="0.01" value="${esc(it.rate)}" placeholder="0" aria-label="Rate in rupees" class="sf py-1.5 px-sm text-right"></label>
      <div class="col-span-4 md:col-span-2 md:pt-6 flex md:block items-center justify-between">
        <span class="md:hidden font-label-md text-label-md text-on-surface-variant">Amount</span>
        <p data-amount class="py-1.5 text-right font-body-md text-body-md font-medium text-on-surface whitespace-nowrap">${rupee(lineCents(it))}</p>
      </div>
      <div class="col-span-2 md:col-span-1 md:pt-6 flex justify-end">
        <button type="button" data-remove title="Remove line" aria-label="Remove line" class="p-xs rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"><span class="material-symbols-outlined" style="font-size:20px;">delete</span></button>
      </div>
    </div>`;
  }).join('');
}

function lineCents(it) {
  const q = parseFloat(it.qty);
  return Number.isFinite(q) && q > 0 ? Math.round(q * toCents(it.rate)) : 0;
}

function onItemInput(e) {
  const row = e.target.closest('[data-row]');
  const field = e.target.dataset.f;
  if (!row || !field) return;
  const it = S.items[Number(row.dataset.row)];
  it[field] = e.target.value;
  row.querySelector('[data-amount]').textContent = rupee(lineCents(it));
  recalc();
}

function removeItem(idx) {
  const [removed] = S.items.splice(idx, 1);
  // Untick a service once its last line is gone so the two stay in sync.
  if (removed && removed.service && !S.items.some((it) => it.service === removed.service)) {
    S.selected.delete(removed.service);
    renderServicesMenu();
  }
  renderItems();
  recalc();
}

function computeTotals() {
  const f = invForm();
  const subtotal = S.items.reduce((s, it) => s + lineCents(it), 0);
  const discount = Math.min(toCents(f.discount.value), subtotal);
  const taxPct = Math.max(0, Math.min(100, parseFloat(f.tax_percent.value) || 0));
  const tax = Math.round((subtotal - discount) * taxPct / 100);
  const total = subtotal - discount + tax;
  const paid = toCents(f.amount_paid.value);
  return { subtotal, discount, taxPct, tax, total, paid, balance: total - paid };
}

function recalc() {
  const t = computeTotals();
  document.getElementById('t-subtotal').textContent = rupee(t.subtotal);
  document.getElementById('t-tax').textContent = rupee(t.tax);
  document.getElementById('t-total').textContent = rupee(t.total);
  document.getElementById('t-balance').textContent = rupee(Math.max(0, t.balance));
  document.getElementById('t-words').textContent = t.total ? amountInWords(t.total) : '';
}

function collectInvoicePayload() {
  const f = invForm();
  const t = computeTotals();
  const clientId = document.getElementById('inv-client-select').value;
  const v = (name) => f[name].value.trim();

  const errors = [];
  if (!v('client_full_name')) errors.push('Enter the client’s name.');
  if (!v('client_phone')) errors.push('Enter the client’s phone number.');
  if (v('client_email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('client_email'))) errors.push('The client email looks invalid.');
  if (!v('issue_date')) errors.push('Choose an invoice date.');
  if (v('due_date') && v('issue_date') && v('due_date') < v('issue_date')) errors.push('Due date cannot be before the invoice date.');
  if (!S.items.length) errors.push('Select at least one service or add a custom line.');
  S.items.forEach((it, i) => {
    if (!it.service && !String(it.description).trim()) errors.push(`Line ${i + 1}: add a description.`);
    if (!(parseFloat(it.qty) > 0)) errors.push(`Line ${i + 1}: quantity must be more than 0.`);
  });
  if (toCents(f.discount.value) > t.subtotal) errors.push('Discount cannot be more than the subtotal.');
  if (t.paid > t.total) errors.push('Amount received cannot be more than the total.');
  if (errors.length) throw new Error(errors.join(' '));

  return {
    client: {
      id: clientId ? Number(clientId) : null,
      full_name: v('client_full_name'),
      phone: v('client_phone'),
      email: v('client_email'),
      organisation: v('client_organisation'),
      address: v('client_address'),
      gstin: v('client_gstin'),
    },
    project_title: v('project_title'),
    session_dates: v('session_dates'),
    issue_date: v('issue_date'),
    due_date: v('due_date') || null,
    services: S.services.filter((s) => S.selected.has(s)),
    line_items: S.items.map((it) => ({
      service: it.service,
      description: String(it.description || '').trim(),
      qty: parseFloat(it.qty),
      unit: it.unit,
      rate_cents: toCents(it.rate),
    })),
    discount_cents: toCents(f.discount.value),
    tax_percent: t.taxPct,
    amount_paid_cents: t.paid,
    notes: v('notes'),
    terms: v('terms'),
  };
}

async function saveInvoice(mode, btn) {
  const errEl = document.getElementById('inv-form-error');
  errEl.hidden = true;
  let payload;
  try {
    payload = collectInvoicePayload();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
    errEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }
  if (mode === 'email' && !payload.client.email) {
    errEl.textContent = 'Add the client’s email address to send the invoice.';
    errEl.hidden = false;
    invForm().client_email.focus();
    return;
  }

  const buttons = document.querySelectorAll('[data-save]');
  buttons.forEach((b) => { b.disabled = true; b.classList.add('opacity-60'); });
  try {
    const res = S.editing
      ? await api.patch(`/studio/invoices/${S.editing.id}`, payload)
      : await api.post('/studio/invoices', payload);
    const inv = res.invoice;
    closeModal('invoice-modal');
    await loadData();

    if (mode === 'download') {
      downloadPdf(inv);
      showToast(`Invoice ${inv.invoice_number} saved and downloaded.`);
    } else if (mode === 'email') {
      try {
        await sendInvoiceEmail(inv, '');
      } catch (err) {
        showToast(`Invoice saved, but emailing failed: ${err.message}`, true);
      }
    } else {
      showToast(`Invoice ${inv.invoice_number} saved${inv.status === 'draft' ? ' as draft' : ''}.`);
    }
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  } finally {
    buttons.forEach((b) => { b.disabled = false; b.classList.remove('opacity-60'); });
  }
}

// ---------- PDF ---------------------------------------------------------------

// jsPDF's built-in fonts can't draw ₹, so PDFs use "Rs.".
function pdfMoney(cents) {
  return 'Rs. ' + (Number(cents || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function pdfText(s) {
  return String(s == null ? '' : s).replace(/₹/g, 'Rs.').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}

function buildStudioPdf(inv, st) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('The PDF library failed to load. Please refresh the page and try again.');
  }
  st = st || {};
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 44;
  const R = W - M;
  const BROWN = [139, 79, 27];
  const INK = [33, 26, 22];
  const MUTED = [110, 96, 86];
  const LINE = [216, 194, 181];
  const TINT = [249, 235, 228];
  const SOFT = [255, 248, 245];
  const BOTTOM = H - 48; // keep clear of the footer
  const businessName = pdfText(st.business_name || 'Seven Stones Studio');

  const font = (style = 'normal', size = 10, color = INK, face = 'helvetica') => {
    doc.setFont(face, style); doc.setFontSize(size); doc.setTextColor(...color);
  };
  const wrap = (text, width) => doc.splitTextToSize(pdfText(text), width);

  // --- Header band ---
  doc.setFillColor(...BROWN);
  doc.rect(0, 0, W, 86, 'F');
  font('normal', 22, [255, 255, 255], 'times');
  doc.text(businessName.toUpperCase(), M, 42);
  font('normal', 8.5, [255, 228, 205]);
  doc.text('Recording  |  Editing  |  Music Production  |  Mixing  |  Film Editing & Mixing', M, 61);
  font('bold', 18, [255, 255, 255]);
  doc.text(st.gstin && inv.tax_cents > 0 ? 'TAX INVOICE' : 'INVOICE', R, 42, { align: 'right' });
  font('normal', 10, [255, 228, 205]);
  doc.text(pdfText(inv.invoice_number), R, 60, { align: 'right' });

  let y = 114;
  const colW = (R - M - 30) / 2;
  const rightX = M + colW + 30;

  // Block of lines with a small caps title. Returns the y after the block.
  function block(x, top, title, lines) {
    font('bold', 7.5, MUTED);
    doc.text(title.toUpperCase(), x, top, { charSpace: 0.6 });
    let yy = top + 15;
    lines.filter((l) => l && l.text).forEach((l) => {
      font(l.bold ? 'bold' : 'normal', l.bold ? 10.5 : 9.5, l.muted ? MUTED : INK);
      wrap(l.text, colW).forEach((t) => { doc.text(t, x, yy); yy += 13; });
    });
    return yy;
  }

  // Label/value rows (right column).
  function kv(x, top, title, pairs) {
    font('bold', 7.5, MUTED);
    doc.text(title.toUpperCase(), x, top, { charSpace: 0.6 });
    let yy = top + 15;
    pairs.filter(([, v]) => v).forEach(([k, v]) => {
      font('normal', 9.5, MUTED);
      doc.text(k, x, yy);
      font('bold', 9.5, INK);
      const lines = wrap(v, colW - 90);
      lines.forEach((t, i) => doc.text(t, x + 90, yy + i * 13));
      yy += Math.max(1, lines.length) * 13;
    });
    return yy;
  }

  const fromEnd = block(M, y, 'From', [
    { text: businessName, bold: true },
    { text: st.address },
    { text: st.phone ? `Phone: ${st.phone}` : '' },
    { text: st.email ? `Email: ${st.email}` : '' },
    { text: st.gstin ? `GSTIN: ${st.gstin}` : '' },
    { text: st.pan ? `PAN: ${st.pan}` : '' },
  ]);
  const detailsEnd = kv(rightX, y, 'Invoice Details', [
    ['Invoice No.', inv.invoice_number],
    ['Invoice Date', fmtDay(inv.issue_date)],
    ['Due Date', inv.due_date ? fmtDay(inv.due_date) : 'On receipt'],
  ]);
  y = Math.max(fromEnd, detailsEnd) + 14;

  doc.setDrawColor(...LINE);
  doc.line(M, y - 8, R, y - 8);
  y += 8;

  const billEnd = block(M, y, 'Bill To', [
    { text: inv.client_name, bold: true },
    { text: inv.client_organisation },
    { text: inv.client_address },
    { text: inv.client_phone ? `Phone: ${inv.client_phone}` : '' },
    { text: inv.client_email ? `Email: ${inv.client_email}` : '' },
    { text: inv.client_gstin ? `GSTIN: ${inv.client_gstin}` : '' },
  ]);
  const projEnd = kv(rightX, y, 'Project', [
    ['Title', inv.project_title],
    ['Session(s)', inv.session_dates],
    ['Services', (inv.services || []).join(', ')],
  ]);
  y = Math.max(billEnd, projEnd) + 14;

  // --- Line items table ---
  const cols = {
    no: M + 8,
    desc: M + 28,
    descW: 228,
    qtyR: M + 300,
    unit: M + 310,
    rateR: M + 430,
    amtR: R - 8,
  };

  function tableHeader() {
    doc.setFillColor(...TINT);
    doc.rect(M, y, R - M, 22, 'F');
    font('bold', 8.5, INK);
    doc.text('#', cols.no, y + 14);
    doc.text('Description', cols.desc, y + 14);
    doc.text('Qty', cols.qtyR, y + 14, { align: 'right' });
    doc.text('Unit', cols.unit, y + 14);
    doc.text('Rate', cols.rateR, y + 14, { align: 'right' });
    doc.text('Amount', cols.amtR, y + 14, { align: 'right' });
    y += 22;
  }

  function newPage() {
    doc.addPage();
    y = M;
  }

  tableHeader();
  (inv.line_items || []).forEach((it, idx) => {
    const lines = [];
    if (it.service) lines.push({ t: it.service, bold: true });
    font('normal', 9.5, INK); // wrap width depends on the active font
    wrap(it.description || '', cols.descW).forEach((t) => { if (t) lines.push({ t }); });
    if (!lines.length) lines.push({ t: '—' });
    const rowH = Math.max(24, lines.length * 12 + 12);
    if (y + rowH > BOTTOM) { newPage(); tableHeader(); }
    if (idx % 2 === 1) { doc.setFillColor(...SOFT); doc.rect(M, y, R - M, rowH, 'F'); }
    const ty = y + 15;
    font('normal', 9.5, MUTED);
    doc.text(String(idx + 1), cols.no, ty);
    lines.forEach((l, i) => {
      font(l.bold ? 'bold' : 'normal', 9.5, l.bold ? INK : (it.service ? MUTED : INK));
      doc.text(pdfText(l.t), cols.desc, ty + i * 12);
    });
    font('normal', 9.5, INK);
    doc.text(String(it.qty), cols.qtyR, ty, { align: 'right' });
    doc.text(pdfText(it.unit || ''), cols.unit, ty);
    doc.text(pdfMoney(it.rate_cents), cols.rateR, ty, { align: 'right' });
    font('bold', 9.5, INK);
    doc.text(pdfMoney(it.amount_cents), cols.amtR, ty, { align: 'right' });
    y += rowH;
    doc.setDrawColor(...LINE);
    doc.line(M, y, R, y);
  });

  // --- Totals ---
  const balance = inv.total_cents - inv.amount_paid_cents;
  const totals = [['Subtotal', pdfMoney(inv.subtotal_cents)]];
  if (inv.discount_cents) totals.push(['Discount', '- ' + pdfMoney(inv.discount_cents)]);
  if (inv.tax_percent) totals.push([`GST @ ${inv.tax_percent}%`, pdfMoney(inv.tax_cents)]);
  totals.push(['Total', pdfMoney(inv.total_cents), true]);
  if (inv.amount_paid_cents) totals.push(['Amount Received', '- ' + pdfMoney(inv.amount_paid_cents)]);

  const blockH = totals.length * 18 + 40;
  y += 14;
  if (y + blockH > BOTTOM) newPage();
  const tx = R - 230;
  const totalsTop = y;
  totals.forEach(([k, v, strong]) => {
    if (strong) { doc.setDrawColor(...LINE); doc.line(tx, y - 4, R, y - 4); y += 4; }
    font(strong ? 'bold' : 'normal', strong ? 11 : 9.5, strong ? INK : MUTED);
    doc.text(k, tx + 8, y + 8);
    font(strong ? 'bold' : 'normal', strong ? 11 : 9.5, INK);
    doc.text(v, R - 8, y + 8, { align: 'right' });
    y += 18;
  });
  doc.setFillColor(...BROWN);
  doc.rect(tx, y, R - tx, 26, 'F');
  font('bold', 11, [255, 255, 255]);
  doc.text('Balance Due', tx + 8, y + 17);
  doc.text(pdfMoney(Math.max(0, balance)), R - 8, y + 17, { align: 'right' });
  const totalsEnd = y + 26;

  // Amount in words + status stamp, to the left of the totals.
  const leftW = tx - M - 24;
  font('bold', 7.5, MUTED);
  doc.text('AMOUNT IN WORDS', M, totalsTop + 4, { charSpace: 0.6 });
  font('italic', 9.5, INK);
  const words = wrap(amountInWords(inv.total_cents), leftW);
  words.forEach((t, i) => doc.text(t, M, totalsTop + 19 + i * 13));
  const stamp = inv.status === 'paid' ? ['PAID', [27, 107, 79]] : inv.status === 'cancelled' ? ['CANCELLED', [186, 26, 26]] : null;
  if (stamp) {
    const sy = totalsTop + 30 + words.length * 13;
    font('bold', 22, stamp[1]);
    doc.setDrawColor(...stamp[1]);
    doc.setLineWidth(1.5);
    const sw = doc.getTextWidth(stamp[0]) + 20;
    doc.rect(M, sy, sw, 32);
    doc.text(stamp[0], M + 10, sy + 23);
    doc.setLineWidth(0.5);
    if (inv.status === 'paid' && inv.paid_at) {
      font('normal', 8, stamp[1]);
      doc.text(`on ${fmtDay(String(inv.paid_at).slice(0, 10))}`, M + sw + 8, sy + 20);
    }
  }
  y = totalsEnd + 20;

  // --- Notes / terms (side by side when both are present) ---
  const paras = [['Note', inv.notes], ['Terms & Conditions', inv.terms]].filter(([, t]) => t);
  if (paras.length) {
    const gap = 24;
    const pw = paras.length === 2 ? (R - M - gap) / 2 : R - M;
    font('normal', 9, INK);
    const prepared = paras.map(([t, text]) => [t, String(text).split('\n').flatMap((p) => wrap(p || ' ', pw))]);
    const need = 14 + Math.max(...prepared.map(([, l]) => l.length)) * 12;
    if (y + need > BOTTOM) newPage();
    prepared.forEach(([t, lines], i) => {
      const x = M + i * (pw + gap);
      font('bold', 7.5, MUTED);
      doc.text(t.toUpperCase(), x, y, { charSpace: 0.6 });
      font('normal', 9, INK);
      lines.forEach((line, j) => doc.text(line, x, y + 14 + j * 12));
    });
    y += need;
  }

  // --- Bank / payment details: anchored to the bottom of the last page, or
  // at the top of a fresh page when the content leaves no room for it.
  const bank = bankRows(st);
  const half = Math.ceil(bank.length / 2) || 1;
  const boxH = 30 + half * 14 + 6;
  let boxY = BOTTOM - boxH;
  if (y > boxY - 4) { newPage(); boxY = M; }
  doc.setFillColor(...SOFT);
  doc.setDrawColor(...LINE);
  doc.roundedRect(M, boxY, R - M, boxH, 4, 4, 'FD');
  font('bold', 9, BROWN);
  doc.text('PAYMENT DETAILS', M + 12, boxY + 17, { charSpace: 0.6 });
  if (!bank.length) {
    font('normal', 9, MUTED);
    doc.text(`Please contact ${businessName} for payment details.`, M + 12, boxY + 36);
  } else {
    const bx = [M + 12, M + (R - M) / 2 + 6];
    bank.forEach(([k, v], i) => {
      const col = i < half ? 0 : 1;
      const row = i < half ? i : i - half;
      const ry = boxY + 33 + row * 14;
      font('normal', 9, MUTED);
      doc.text(k, bx[col], ry);
      font('bold', 9, INK);
      doc.text(pdfText(v), bx[col] + 78, ry);
    });
  }

  // --- Footer on every page ---
  const pages = doc.getNumberOfPages();
  const contact = [st.phone, st.email].filter(Boolean).map(pdfText).join('   |   ');
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LINE);
    doc.line(M, H - 40, R, H - 40);
    font('italic', 8.5, MUTED);
    doc.text(`Thank you for working with ${businessName}.${contact ? '   ' + contact : ''}`, M, H - 25);
    font('normal', 8.5, MUTED);
    doc.text(`${pdfText(inv.invoice_number)}  ·  Page ${p} of ${pages}`, R, H - 25, { align: 'right' });
  }
  return doc;
}

// ---------- wiring ------------------------------------------------------------

document.addEventListener('DOMContentLoaded', async () => {
  showTab((location.hash || '#invoices').slice(1));
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

  document.getElementById('btn-new-invoice').addEventListener('click', () => openInvoiceEditor(null));
  document.getElementById('btn-new-client').addEventListener('click', () => openClientEditor(null));

  // Filters
  document.getElementById('inv-search').addEventListener('input', (e) => { S.invFilter.q = e.target.value.trim(); renderInvoices(); });
  document.getElementById('inv-status').addEventListener('change', (e) => { S.invFilter.status = e.target.value; renderInvoices(); });
  document.getElementById('client-search').addEventListener('input', (e) => { S.clientQ = e.target.value.trim(); renderClients(); });

  // Table actions (delegated)
  document.getElementById('inv-tbody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.stopPropagation();
    onInvoiceAction(b.dataset.act, b.dataset.id, b);
  });
  document.getElementById('client-tbody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cact]');
    if (b) onClientAction(b.dataset.cact, b.dataset.id);
  });

  // Close floating menus on outside click / scroll / Escape
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#row-menu')) closeRowMenu();
    if (!e.target.closest('#services-dd')) toggleServicesMenu(false);
  });
  window.addEventListener('scroll', closeRowMenu, true);
  window.addEventListener('resize', closeRowMenu);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const menuOpen = !document.getElementById('row-menu').hidden;
    const servicesOpen = !document.getElementById('services-menu').hidden;
    if (menuOpen) return closeRowMenu();
    if (servicesOpen) return toggleServicesMenu(false);
    for (const id of ['small-modal', 'client-modal', 'invoice-modal']) {
      if (!document.getElementById(id).hidden) return closeModal(id);
    }
  });

  // Modal close buttons/backdrops
  document.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', () => closeModal(el.closest('[id$="-modal"]').id));
  });

  // Small dialog submit
  document.getElementById('small-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!smallSubmit) return;
    const btn = document.getElementById('small-modal-confirm');
    btn.disabled = true;
    try {
      await smallSubmit(e.target);
      closeModal('small-modal');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  // Client editor
  document.getElementById('client-form').addEventListener('submit', saveClient);

  // Invoice editor
  document.getElementById('inv-client-select').addEventListener('change', (e) => {
    const c = findClient(e.target.value);
    setClientFields(c || null);
    updateClientHint();
  });
  ['client_full_name', 'client_phone'].forEach((n) => invForm()[n].addEventListener('input', updateClientHint));
  document.getElementById('inv-client-hint').addEventListener('click', (e) => {
    const b = e.target.closest('[data-use-client]');
    if (!b) return;
    const c = findClient(b.dataset.useClient);
    if (!c) return;
    const sel = document.getElementById('inv-client-select');
    sel.value = String(c.id);
    // Keep anything typed that the saved record lacks (e.g. a new email).
    const f = invForm();
    const typed = { email: f.client_email.value.trim(), organisation: f.client_organisation.value.trim(),
      address: f.client_address.value.trim(), gstin: f.client_gstin.value.trim() };
    setClientFields({ ...c, email: c.email || typed.email, organisation: c.organisation || typed.organisation,
      address: c.address || typed.address, gstin: c.gstin || typed.gstin });
    updateClientHint();
  });
  document.getElementById('services-toggle').addEventListener('click', () => toggleServicesMenu());
  document.getElementById('services-menu').addEventListener('change', (e) => {
    if (e.target.matches('input[type=checkbox]')) onServiceToggle(e.target);
  });
  document.getElementById('btn-add-line').addEventListener('click', () => {
    S.items.push({ service: null, description: '', qty: 1, unit: 'Lump sum', rate: '' });
    renderItems();
    recalc();
    const rows = document.querySelectorAll('#line-items [data-row]');
    const last = rows[rows.length - 1];
    if (last) last.querySelector('[data-f="description"]').focus();
  });
  const itemsWrap = document.getElementById('line-items');
  itemsWrap.addEventListener('input', onItemInput);
  itemsWrap.addEventListener('change', onItemInput);
  itemsWrap.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (b) removeItem(Number(b.closest('[data-row]').dataset.row));
  });
  ['discount', 'tax_percent', 'amount_paid'].forEach((n) => invForm()[n].addEventListener('input', recalc));
  invForm().issue_date.addEventListener('change', (e) => {
    // Keep the due date in step with the invoice date for new invoices.
    const f = invForm();
    if (!S.editing && e.target.value) f.due_date.value = addDays(e.target.value, S.settings.default_due_days || 0);
  });
  invForm().addEventListener('submit', (e) => e.preventDefault());
  document.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', () => saveInvoice(b.dataset.save, b)));

  // Payment details
  document.getElementById('billing-form').addEventListener('submit', saveBilling);

  try {
    await loadSettings();
    fillBillingForm();
    await loadData();
  } catch (err) {
    document.getElementById('inv-tbody').innerHTML = `<tr><td colspan="8" class="p-md text-error">${esc(err.message)}</td></tr>`;
    document.getElementById('client-tbody').innerHTML = `<tr><td colspan="7" class="p-md text-error">${esc(err.message)}</td></tr>`;
  }
});
