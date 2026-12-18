// Studio client billing: clients, invoices and the studio's business/bank
// details. Separate from the academy (students / EMI invoices).
//
// All routes require a signed-in manager. Studio settings (which include the
// bank account printed on every invoice) can only be changed by an admin.

const express = require('express');
const db = require('../db');
const { authRequired, adminRequired } = require('../middleware/auth');
const { sendStudioInvoiceEmail } = require('../services/mailer');

const router = express.Router();
router.use(authRequired);

const SERVICES = ['Recording', 'Editing', 'Music Production', 'Mixing', 'Film Editing/Mixing'];
const UNITS = ['Hour', 'Session', 'Day', 'Song', 'Track', 'Minute', 'Project', 'Lump sum'];
const MAX_CENTS = 2000000000; // INT column headroom (≈ ₹2 crore per invoice)

// ---------- helpers ----------------------------------------------------------

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function str(v, max = 500) {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}

function cents(v, label) {
  if (v == null || v === '') return 0;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 0) throw httpError(400, `${label} must be a positive amount`);
  if (n > MAX_CENTS) throw httpError(400, `${label} is too large`);
  return n;
}

function isoDate(v, label) {
  if (v == null || v === '') return null;
  const s = String(v).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(new Date(s + 'T00:00:00Z').getTime())) {
    throw httpError(400, `${label} must be a valid date`);
  }
  return s;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeClient(c) {
  if (!c || typeof c !== 'object') throw httpError(400, 'Client details are required');
  const out = {
    full_name: str(c.full_name, 200),
    organisation: str(c.organisation, 200),
    email: str(c.email, 200),
    phone: str(c.phone, 40),
    address: str(c.address, 1000),
    gstin: str(c.gstin, 20),
    notes: str(c.notes, 2000),
  };
  if (!out.full_name) throw httpError(400, 'Client name is required');
  if (!out.phone) throw httpError(400, 'Client phone is required');
  if (out.email && !EMAIL_RE.test(out.email)) throw httpError(400, 'Client email is not valid');
  if (out.gstin) out.gstin = out.gstin.toUpperCase();
  return out;
}

function normalizeItems(raw) {
  if (!Array.isArray(raw) || !raw.length) throw httpError(400, 'Add at least one line item');
  if (raw.length > 100) throw httpError(400, 'Too many line items (max 100)');
  return raw.map((it, idx) => {
    const line = `Line ${idx + 1}`;
    const service = SERVICES.includes(it && it.service) ? it.service : null;
    const description = str(it && it.description, 1000);
    if (!service && !description) throw httpError(400, `${line}: add a description`);
    const qty = Number(it.qty);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100000) throw httpError(400, `${line}: quantity must be greater than 0`);
    const rate_cents = cents(it.rate_cents, `${line} rate`);
    const amount_cents = Math.round(qty * rate_cents);
    if (amount_cents > MAX_CENTS) throw httpError(400, `${line}: amount is too large`);
    return {
      service,
      description,
      qty: Math.round(qty * 100) / 100,
      unit: str(it.unit, 30) || 'Lump sum',
      rate_cents,
      amount_cents,
    };
  });
}

// Server-side totals are authoritative; the browser only previews them.
function computeTotals(items, discountRaw, taxRaw) {
  const subtotal = items.reduce((s, it) => s + it.amount_cents, 0);
  const discount = cents(discountRaw, 'Discount');
  if (discount > subtotal) throw httpError(400, 'Discount cannot be more than the subtotal');
  const taxPct = taxRaw == null || taxRaw === '' ? 0 : Number(taxRaw);
  if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 100) throw httpError(400, 'Tax % must be between 0 and 100');
  const tax_percent = Math.round(taxPct * 100) / 100;
  const tax = Math.round((subtotal - discount) * tax_percent / 100);
  const total = subtotal - discount + tax;
  if (total > MAX_CENTS) throw httpError(400, 'Invoice total is too large');
  return { subtotal_cents: subtotal, discount_cents: discount, tax_percent, tax_cents: tax, total_cents: total };
}

// Decide the stored status from what was asked for and the money received.
function resolveStatus({ requested, current, total, paid }) {
  if (requested && !['draft', 'sent', 'paid', 'cancelled'].includes(requested)) {
    throw httpError(400, 'Invalid status');
  }
  if (requested === 'cancelled') return { status: 'cancelled', paid };
  if (requested === 'paid') return { status: 'paid', paid: total };
  let status = requested || current || 'draft';
  if (status === 'cancelled') return { status, paid }; // editing a cancelled invoice keeps it cancelled
  if (total > 0 && paid >= total) status = 'paid';
  else if (status === 'paid') status = 'sent';
  return { status, paid };
}

// Indian financial year (Apr–Mar) label for a YYYY-MM-DD date, e.g. "26-27".
function fyLabel(isoDay) {
  const [y, m] = isoDay.split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}

async function nextInvoiceNumber(client, issueDate) {
  // Serialise number allocation so two simultaneous saves can't collide.
  await client.query(`SELECT pg_advisory_xact_lock(hashtext('studio_invoice_number'))`);
  const prefix = `SSS/${fyLabel(issueDate)}/`;
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(NULLIF(split_part(invoice_number, '/', 3), '')::int), 0) + 1 AS n
       FROM studio_invoices WHERE invoice_number LIKE $1`,
    [prefix + '%']
  );
  return prefix + String(rows[0].n).padStart(3, '0');
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Columns returned for an invoice. Dates as plain YYYY-MM-DD text so they don't
// shift across time zones in the browser.
const INVOICE_COLS = `
  i.id, i.invoice_number, i.client_id, i.client_name, i.client_organisation,
  i.client_email, i.client_phone, i.client_address, i.client_gstin,
  i.project_title, i.session_dates, i.services, i.line_items,
  i.subtotal_cents, i.discount_cents, i.tax_percent::float8 AS tax_percent, i.tax_cents,
  i.total_cents, i.amount_paid_cents, i.status AS stored_status,
  to_char(i.issue_date, 'YYYY-MM-DD') AS issue_date,
  to_char(i.due_date, 'YYYY-MM-DD') AS due_date,
  i.notes, i.terms, i.sent_at, i.paid_at, i.created_at, i.updated_at,
  CASE
    WHEN i.status IN ('draft', 'cancelled', 'paid') THEN i.status
    WHEN i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE THEN 'overdue'
    WHEN i.amount_paid_cents > 0 THEN 'partial'
    ELSE 'sent'
  END AS status`;

async function getInvoice(id, q = db) {
  const { rows } = await q.query(`SELECT ${INVOICE_COLS} FROM studio_invoices i WHERE i.id = $1`, [id]);
  return rows[0] || null;
}

async function withTransaction(fn) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Create or update the client record that an invoice is drafted for.
async function upsertClient(q, raw) {
  const c = normalizeClient(raw);
  const id = raw && raw.id ? parseInt(raw.id, 10) : null;
  if (id) {
    const { rows } = await q.query(
      `UPDATE studio_clients SET full_name=$1, organisation=$2, email=$3, phone=$4, address=$5, gstin=$6, updated_at=NOW()
        WHERE id=$7 RETURNING *`,
      [c.full_name, c.organisation, c.email, c.phone, c.address, c.gstin, id]
    );
    if (!rows.length) throw httpError(400, 'The selected client no longer exists');
    return rows[0];
  }
  const { rows } = await q.query(
    `INSERT INTO studio_clients (full_name, organisation, email, phone, address, gstin)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [c.full_name, c.organisation, c.email, c.phone, c.address, c.gstin]
  );
  return rows[0];
}

// Validate an invoice body into column values (without number/status).
function buildInvoiceFields(body) {
  const items = normalizeItems(body.line_items);
  const totals = computeTotals(items, body.discount_cents, body.tax_percent);
  const issue_date = isoDate(body.issue_date, 'Issue date') || todayIso();
  const due_date = isoDate(body.due_date, 'Due date');
  if (due_date && due_date < issue_date) throw httpError(400, 'Due date cannot be before the issue date');
  const services = Array.isArray(body.services)
    ? [...new Set(body.services.filter((s) => SERVICES.includes(s)))]
    : [];
  // Services used on line items count as selected too.
  items.forEach((it) => { if (it.service && !services.includes(it.service)) services.push(it.service); });
  const paid = cents(body.amount_paid_cents, 'Amount received');
  if (paid > totals.total_cents) throw httpError(400, 'Amount received cannot be more than the invoice total');
  return {
    items, totals, issue_date, due_date, services, paid,
    project_title: str(body.project_title, 300),
    session_dates: str(body.session_dates, 200),
    notes: str(body.notes, 3000),
    terms: str(body.terms, 3000),
  };
}

// ---------- settings (business + bank details) --------------------------------

const SETTINGS_FIELDS = [
  'business_name', 'address', 'email', 'phone', 'gstin', 'pan',
  'account_holder', 'bank_name', 'account_number', 'ifsc_code', 'branch', 'account_type', 'upi_id',
  'default_tax_percent', 'default_due_days', 'default_terms',
];

async function readSettings() {
  const { rows } = await db.query(
    `SELECT ${SETTINGS_FIELDS.filter((f) => f !== 'default_tax_percent').join(', ')},
            default_tax_percent::float8 AS default_tax_percent, updated_at
       FROM studio_settings WHERE id = 1`
  );
  return rows[0] || { business_name: 'Seven Stones Studio', default_tax_percent: 0, default_due_days: 7 };
}

router.get('/settings', async (req, res, next) => {
  try {
    res.json({
      settings: await readSettings(),
      services: SERVICES,
      units: UNITS,
      can_edit_settings: !!req.user.is_admin,
    });
  } catch (err) { next(err); }
});

router.patch('/settings', adminRequired, async (req, res, next) => {
  try {
    const body = req.body || {};
    const vals = {};
    for (const f of SETTINGS_FIELDS) {
      if (!(f in body)) continue;
      vals[f] = str(body[f], f === 'default_terms' || f === 'address' ? 3000 : 200);
    }
    if ('business_name' in vals && !vals.business_name) throw httpError(400, 'Business name is required');
    if (vals.email && !EMAIL_RE.test(vals.email)) throw httpError(400, 'Studio email is not valid');
    if (vals.ifsc_code) {
      vals.ifsc_code = vals.ifsc_code.toUpperCase();
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(vals.ifsc_code)) throw httpError(400, 'IFSC code should look like ABCD0123456');
    }
    if (vals.account_number) {
      vals.account_number = vals.account_number.replace(/\s+/g, '');
      if (!/^[0-9A-Za-z]{6,24}$/.test(vals.account_number)) throw httpError(400, 'Account number looks invalid');
    }
    if (vals.upi_id && !/^[\w.\-]{2,}@[A-Za-z][\w]{1,}$/.test(vals.upi_id)) throw httpError(400, 'UPI ID should look like name@bank');
    if (vals.pan) {
      vals.pan = vals.pan.toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(vals.pan)) throw httpError(400, 'PAN should look like ABCDE1234F');
    }
    if (vals.gstin) vals.gstin = vals.gstin.toUpperCase();
    if ('default_tax_percent' in vals) {
      const n = vals.default_tax_percent == null ? 0 : Number(vals.default_tax_percent);
      if (!Number.isFinite(n) || n < 0 || n > 100) throw httpError(400, 'Default tax % must be between 0 and 100');
      vals.default_tax_percent = n;
    }
    if ('default_due_days' in vals) {
      const n = vals.default_due_days == null ? 0 : parseInt(vals.default_due_days, 10);
      if (!Number.isFinite(n) || n < 0 || n > 365) throw httpError(400, 'Default due days must be between 0 and 365');
      vals.default_due_days = n;
    }

    const keys = Object.keys(vals);
    if (keys.length) {
      const params = keys.map((k) => vals[k]);
      const sets = keys.map((k, i) => `${k} = $${i + 1}`);
      params.push(req.user.id);
      await db.query(`INSERT INTO studio_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);
      await db.query(
        `UPDATE studio_settings SET ${sets.join(', ')}, updated_at = NOW(), updated_by = $${params.length} WHERE id = 1`,
        params
      );
    }
    res.json({ settings: await readSettings(), can_edit_settings: true });
  } catch (err) { next(err); }
});

// ---------- clients ----------------------------------------------------------

const CLIENT_LIST_SQL = `
  SELECT c.id, c.full_name, c.organisation, c.email, c.phone, c.address, c.gstin, c.notes, c.created_at,
         COUNT(i.id) FILTER (WHERE i.status <> 'cancelled')::int AS invoice_count,
         COALESCE(SUM(i.total_cents) FILTER (WHERE i.status IN ('sent', 'paid')), 0)::float8 AS billed_cents,
         COALESCE(SUM(i.total_cents - i.amount_paid_cents) FILTER (WHERE i.status = 'sent'), 0)::float8 AS outstanding_cents,
         to_char(MAX(i.issue_date), 'YYYY-MM-DD') AS last_invoice_date
    FROM studio_clients c
    LEFT JOIN studio_invoices i ON i.client_id = c.id
   GROUP BY c.id`;

router.get('/clients', async (req, res, next) => {
  try {
    const { rows } = await db.query(`${CLIENT_LIST_SQL} ORDER BY lower(c.full_name)`);
    res.json({ clients: rows });
  } catch (err) { next(err); }
});

router.post('/clients', async (req, res, next) => {
  try {
    const c = normalizeClient(req.body);
    const { rows } = await db.query(
      `INSERT INTO studio_clients (full_name, organisation, email, phone, address, gstin, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [c.full_name, c.organisation, c.email, c.phone, c.address, c.gstin, c.notes]
    );
    res.status(201).json({ client: rows[0] });
  } catch (err) { next(err); }
});

router.patch('/clients/:id', async (req, res, next) => {
  try {
    const c = normalizeClient(req.body);
    const { rows } = await db.query(
      `UPDATE studio_clients SET full_name=$1, organisation=$2, email=$3, phone=$4, address=$5, gstin=$6, notes=$7, updated_at=NOW()
        WHERE id=$8 RETURNING *`,
      [c.full_name, c.organisation, c.email, c.phone, c.address, c.gstin, c.notes, parseInt(req.params.id, 10)]
    );
    if (!rows.length) return res.status(404).json({ error: 'Client not found' });
    res.json({ client: rows[0] });
  } catch (err) { next(err); }
});

// Deleting a client keeps their invoices (client details are snapshotted on each invoice).
router.delete('/clients/:id', async (req, res, next) => {
  try {
    const { rowCount } = await db.query('DELETE FROM studio_clients WHERE id = $1', [parseInt(req.params.id, 10)]);
    if (!rowCount) return res.status(404).json({ error: 'Client not found' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ---------- invoices ---------------------------------------------------------

router.get('/invoices', async (req, res, next) => {
  try {
    const listRes = await db.query(
      `SELECT ${INVOICE_COLS} FROM studio_invoices i ORDER BY i.issue_date DESC, i.id DESC`
    );
    const totalsRes = await db.query(
      `SELECT
         COALESCE(SUM(total_cents) FILTER (WHERE status IN ('sent', 'paid')), 0)::float8 AS billed_cents,
         COALESCE(SUM(amount_paid_cents) FILTER (WHERE status <> 'cancelled'), 0)::float8 AS received_cents,
         COALESCE(SUM(total_cents - amount_paid_cents) FILTER (WHERE status = 'sent'), 0)::float8 AS outstanding_cents,
         COUNT(*) FILTER (WHERE status = 'sent' AND due_date IS NOT NULL AND due_date < CURRENT_DATE)::int AS overdue_count,
         COUNT(*) FILTER (WHERE status = 'draft')::int AS draft_count,
         (SELECT COUNT(*)::int FROM studio_clients) AS client_count
       FROM studio_invoices`
    );
    res.json({ invoices: listRes.rows, totals: totalsRes.rows[0] });
  } catch (err) { next(err); }
});

router.get('/invoices/:id', async (req, res, next) => {
  try {
    const inv = await getInvoice(parseInt(req.params.id, 10));
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    res.json({ invoice: inv });
  } catch (err) { next(err); }
});

router.post('/invoices', async (req, res, next) => {
  try {
    const body = req.body || {};
    const f = buildInvoiceFields(body);
    const { status, paid } = resolveStatus({
      requested: body.status === 'sent' ? 'sent' : 'draft',
      current: null,
      total: f.totals.total_cents,
      paid: f.paid,
    });

    const id = await withTransaction(async (q) => {
      const client = await upsertClient(q, body.client);
      const number = await nextInvoiceNumber(q, f.issue_date);
      const { rows } = await q.query(
        `INSERT INTO studio_invoices (
           invoice_number, client_id, client_name, client_organisation, client_email, client_phone,
           client_address, client_gstin, project_title, session_dates, services, line_items,
           subtotal_cents, discount_cents, tax_percent, tax_cents, total_cents, amount_paid_cents,
           status, issue_date, due_date, notes, terms, paid_at, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,
                 CASE WHEN $19 = 'paid' THEN NOW() END, $24)
         RETURNING id`,
        [
          number, client.id, client.full_name, client.organisation, client.email, client.phone,
          client.address, client.gstin, f.project_title, f.session_dates, f.services, JSON.stringify(f.items),
          f.totals.subtotal_cents, f.totals.discount_cents, f.totals.tax_percent, f.totals.tax_cents,
          f.totals.total_cents, paid, status, f.issue_date, f.due_date, f.notes, f.terms, req.user.id,
        ]
      );
      return rows[0].id;
    });

    res.status(201).json({ invoice: await getInvoice(id) });
  } catch (err) { next(err); }
});

router.patch('/invoices/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const body = req.body || {};
    const existing = await getInvoice(id);
    if (!existing) return res.status(404).json({ error: 'Invoice not found' });

    // Status-only change (mark paid / sent / cancelled / reopen as draft).
    if (!('line_items' in body)) {
      if (!body.status) return res.status(400).json({ error: 'Nothing to update' });
      const { status, paid } = resolveStatus({
        requested: body.status,
        current: existing.stored_status,
        total: existing.total_cents,
        paid: existing.amount_paid_cents,
      });
      await db.query(
        `UPDATE studio_invoices
            SET status = $1, amount_paid_cents = $2,
                paid_at = CASE WHEN $1 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE NULL END,
                updated_at = NOW()
          WHERE id = $3`,
        [status, paid, id]
      );
      return res.json({ invoice: await getInvoice(id) });
    }

    // Full edit from the invoice editor.
    const f = buildInvoiceFields(body);
    const { status, paid } = resolveStatus({
      requested: body.status || null,
      current: existing.stored_status,
      total: f.totals.total_cents,
      paid: f.paid,
    });

    await withTransaction(async (q) => {
      const client = await upsertClient(q, body.client);
      await q.query(
        `UPDATE studio_invoices SET
           client_id=$1, client_name=$2, client_organisation=$3, client_email=$4, client_phone=$5,
           client_address=$6, client_gstin=$7, project_title=$8, session_dates=$9, services=$10, line_items=$11,
           subtotal_cents=$12, discount_cents=$13, tax_percent=$14, tax_cents=$15, total_cents=$16,
           amount_paid_cents=$17, status=$18, issue_date=$19, due_date=$20, notes=$21, terms=$22,
           paid_at = CASE WHEN $18 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE NULL END,
           updated_at = NOW()
         WHERE id = $23`,
        [
          client.id, client.full_name, client.organisation, client.email, client.phone,
          client.address, client.gstin, f.project_title, f.session_dates, f.services, JSON.stringify(f.items),
          f.totals.subtotal_cents, f.totals.discount_cents, f.totals.tax_percent, f.totals.tax_cents,
          f.totals.total_cents, paid, status, f.issue_date, f.due_date, f.notes, f.terms, id,
        ]
      );
    });

    res.json({ invoice: await getInvoice(id) });
  } catch (err) { next(err); }
});

// Record a payment (advance, part or full) against an invoice.
router.post('/invoices/:id/payments', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const inv = await getInvoice(id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    if (inv.stored_status === 'cancelled') return res.status(400).json({ error: 'This invoice is cancelled' });
    const amount = cents((req.body || {}).amount_cents, 'Payment amount');
    if (!amount) return res.status(400).json({ error: 'Enter the amount received' });
    const balance = inv.total_cents - inv.amount_paid_cents;
    if (amount > balance) return res.status(400).json({ error: 'Payment is more than the balance due' });

    const newPaid = inv.amount_paid_cents + amount;
    const { status } = resolveStatus({
      requested: null,
      current: inv.stored_status === 'draft' ? 'sent' : inv.stored_status,
      total: inv.total_cents,
      paid: newPaid,
    });
    await db.query(
      `UPDATE studio_invoices
          SET amount_paid_cents = $1, status = $2,
              paid_at = CASE WHEN $2 = 'paid' THEN NOW() ELSE NULL END, updated_at = NOW()
        WHERE id = $3`,
      [newPaid, status, id]
    );
    res.json({ invoice: await getInvoice(id) });
  } catch (err) { next(err); }
});

// Only drafts can be deleted; issued invoices should be cancelled instead so
// the numbering series stays intact.
router.delete('/invoices/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const inv = await getInvoice(id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    if (inv.stored_status !== 'draft') {
      return res.status(400).json({ error: 'Only draft invoices can be deleted. Cancel it instead.' });
    }
    await db.query('DELETE FROM studio_invoices WHERE id = $1', [id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// Email the invoice PDF (generated in the browser, same file as the download)
// to the client. A draft becomes 'sent' once it has been emailed.
router.post('/invoices/:id/email', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { pdf_base64, message } = req.body || {};
    if (!pdf_base64) return res.status(400).json({ error: 'pdf_base64 is required' });
    const inv = await getInvoice(id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    if (!inv.client_email) return res.status(422).json({ error: 'This client has no email address. Edit the invoice to add one.' });

    const settings = await readSettings();
    const result = await sendStudioInvoiceEmail({
      to: inv.client_email,
      clientName: inv.client_name,
      invoiceNumber: inv.invoice_number,
      projectTitle: inv.project_title,
      totalCents: inv.total_cents,
      balanceCents: inv.total_cents - inv.amount_paid_cents,
      dueDate: inv.due_date,
      message: str(message, 2000),
      businessName: settings.business_name,
      businessEmail: settings.email,
      businessPhone: settings.phone,
      pdfBase64: pdf_base64,
    });

    if (result.sent) {
      await db.query(
        `UPDATE studio_invoices
            SET status = CASE WHEN status = 'draft' THEN 'sent' ELSE status END,
                sent_at = NOW(), updated_at = NOW()
          WHERE id = $1`,
        [id]
      );
    }
    res.json({ ok: true, to: inv.client_email, sent: result.sent, invoice: await getInvoice(id) });
  } catch (err) { next(err); }
});

module.exports = router;
